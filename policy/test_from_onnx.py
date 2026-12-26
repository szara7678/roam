"""Build ONNX fixtures from the trained local policy, then test the real JS runtime."""
import json
from pathlib import Path
import subprocess

import numpy as np
from onnx import helper as h, numpy_helper, TensorProto as T
from onnx.reference import ReferenceEvaluator

from from_onnx import convert

root = Path(__file__).resolve().parents[1]
trained = json.loads((root / "policy/local.json").read_text())["layers"]


def fixture(gemm):
    nodes, tensors, prev = [], [], "obs"
    for i, layer in enumerate(trained):
        w, b, y = f"w{i}", f"b{i}", f"y{i}"
        weight = np.asarray(layer["w"], np.float32)
        if not gemm and i:
            weight = weight.T.copy()
        tensors += [numpy_helper.from_array(weight, w),
                    numpy_helper.from_array(np.asarray(layer["b"], np.float32), b)]
        if gemm:
            nodes.append(h.make_node("Gemm", [prev, w, b], [y], transB=1))
        else:
            if i == 0:
                nodes.append(h.make_node("Transpose", [w], ["wt"], perm=[1, 0]))
                w = "wt"
            nodes.append(h.make_node("MatMul", [prev, w], [y+"m"]))
            nodes.append(h.make_node("Add", [b, y+"m"], [y]))
        prev = y
        if i < 2 or not gemm:
            nodes.append(h.make_node("Relu" if i < 2 else "Tanh", [y], [y+"a"]))
            prev = y+"a"
    graph = h.make_graph(nodes, "local", [h.make_tensor_value_info("obs", T.FLOAT, ["N", 5])],
                         [h.make_tensor_value_info(prev, T.FLOAT, ["N", 2])], tensors)
    return h.make_model(graph, opset_imports=[h.make_opsetid("", 18)])


def rejected(model):
    try:
        convert(model.SerializeToString())
    except ValueError:
        return
    raise AssertionError("Unsupported graph accepted")


if __name__ == "__main__":
    x = np.random.default_rng(2026).uniform([-1, 0, 0, 0, 0], 1., size=(256, 5)).astype("float32")
    for variant in (True, False):
        model = fixture(variant)
        policy = convert(model.SerializeToString(), "test")
        ref = ReferenceEvaluator(model).run(None, {"obs": x})[0]
        # Compare raw outputs before action clipping, then call nav.js itself.
        v = x.astype("float64")
        for layer in policy["layers"]:
            v = v @ np.array(layer["w"]).T + layer["b"]
            v = dict(relu=lambda a: np.maximum(a, 0), tanh=np.tanh, linear=lambda a: a)[layer["act"]](v)
        np.testing.assert_allclose(v, ref, atol=2e-6)
        js = """
          import {readFileSync} from 'node:fs';
          import {checkPolicy,infer} from './nav.js';
          const [p,samples] = JSON.parse(readFileSync(0,'utf8'));
          checkPolicy(p);
          console.log(JSON.stringify(samples.map(sample=>infer(p,sample))));
        """
        raw = subprocess.check_output(["node", "--input-type=module", "-e", js], cwd=root,
                                      input=json.dumps([policy, x.tolist()]), text=True)
        np.testing.assert_allclose(json.loads(raw), np.clip(ref, [0, -1], [1, 1]), atol=2e-6)
        print("Gemm" if variant else "MatMul + Add + Tanh", len(x), "samples, max raw error", abs(v-ref).max())
    m = fixture(True)
    m.graph.node[1].op_type = "Sigmoid"
    rejected(m)
    m = fixture(True)
    m.graph.initializer[0].data_location = T.EXTERNAL
    m.graph.initializer[0].external_data.add(key="location", value="weights.bin")
    rejected(m)
    m = fixture(True)
    m.graph.node.append(h.make_node("Relu", ["obs"], ["unused"]))
    rejected(m)
    print("PASS • supported layouts, actual nav.js, unsupported op, external data, branch")
