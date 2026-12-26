"""Convert a narrow subset of ONNX MLPs to the local planner in nav.js.

No graph execution or loading of external tensor data. See ONNX.md for the
observation and action contract. Only sequential, fully connected nets fit it.
"""
import argparse
import json
from pathlib import Path
import re

import numpy as np
import onnx
from onnx import AttributeProto as A, TensorProto as T

MAX_BYTES = 8 * 1024 * 1024
ATTRS = {
    "Gemm": {"transA": A.INT, "transB": A.INT, "alpha": A.FLOAT, "beta": A.FLOAT},
    "Transpose": {"perm": A.INTS},
    "MatMul": {}, "Add": {}, "Relu": {}, "Tanh": {},
}


def require(condition, message):
    if not condition:
        raise ValueError(message)


def check_io(info, width):
    t = info.type.tensor_type
    dims = t.shape.dim
    require(t.elem_type == T.FLOAT and len(dims) == 2 and dims[1].dim_value == width,
            f"Expected float32 [batch, {width}] for {info.name!r}.")
    require(not dims[0].HasField("dim_value") or dims[0].dim_value > 0, "Invalid batch size.")


def preflight(model):
    g = model.graph
    require(not model.functions and not model.training_info and not g.sparse_initializer
            and not g.quantization_annotation, "Only dense inference graphs are supported.")
    ops = model.opset_import
    require(len(ops) == 1 and ops[0].domain == ""
            and 13 <= ops[0].version <= onnx.defs.onnx_opset_version(),
            "Expected a single standard ONNX opset, version 13 or later.")
    require(len(g.input) == len(g.output) == 1, "One observation and one action tensor required.")
    check_io(g.input[0], 5)
    check_io(g.output[0], 2)
    require(1 <= len(g.node) <= 48 and len(g.initializer) <= 24, "Model exceeds policy limits.")
    # Reject external data before both the checker and numpy_helper. Subgraphs
    # and tensor-valued attributes cannot pass the allowlist below.
    for t in g.initializer:
        require(t.data_location == T.DEFAULT and not t.external_data and not t.HasField("segment"),
                "External, split or segmented tensors are unsupported. Embed the weights.")
        require(t.data_type == T.FLOAT and len(t.dims) in (1, 2)
                and all(1 <= d <= 256 for d in t.dims), "Expected small float32 weights or biases.")
        require(t.name != g.input[0].name, "Overridable initializers are unsupported.")
    for n in g.node:
        require(n.domain == "" and not getattr(n, "overload", "") and n.op_type in ATTRS,
                f"Unsupported operator {n.domain!r} {n.op_type!r}.")
        require(len(n.output) == 1 and n.output[0], "Expected one output per node.")
        for a in n.attribute:
            require(not a.ref_attr_name and ATTRS[n.op_type].get(a.name) == a.type,
                    f"Unsupported attribute {a.name!r} on {n.op_type}.")
    onnx.checker.check_model(model, full_check=True)


def convert(blob, name="ONNX"):
    """Return a JSON-serializable roam-v1 dictionary given ONNX protobuf bytes."""
    require(0 < len(blob) <= MAX_BYTES, "Expected a nonempty ONNX file up to 8 MiB.")
    require(re.fullmatch(r"[\w .()-]{1,64}", name) and name.strip(),
            "Choose a short policy name with letters, digits, spaces or ._()-")
    model = onnx.load_model_from_string(blob)
    preflight(model)
    g = model.graph
    constants = {t.name: onnx.numpy_helper.to_array(t) for t in g.initializer}
    require(all(np.isfinite(v).all() for v in constants.values()), "Non-finite parameters.")
    used = set()

    def take(key):
        require(key in constants, f"Expected a fixed parameter at {key!r}.")
        used.add(key)
        return constants[key]

    def bias(key, width):
        b = take(key)
        require(b.shape in ((width,), (1, width)), "Expected one bias per output channel.")
        return b.reshape(-1).tolist()

    current, width, last, layers = g.input[0].name, 5, "", []
    for n in g.node:
        op, ins, out = n.op_type, list(n.input), n.output[0]
        a = {v.name: onnx.helper.get_attribute_value(v) for v in n.attribute}
        if op == "Transpose":
            # Some exporters do not fold a constant weight transpose.
            w = take(ins[0])
            require(w.ndim == 2 and list(a.get("perm", [1, 0])) == [1, 0],
                    "Only a constant matrix transpose is supported.")
            constants[out] = w.T
            continue
        if op == "Add" and ins[-1] == current:
            ins.reverse()
        require(ins[0] == current, "Branched, residual or disconnected graph.")
        if op in ("MatMul", "Gemm"):
            require(len(layers) < 12, "At most 12 affine layers.")
            require(a.get("transA", 0) == 0 and a.get("transB", 0) in (0, 1)
                    and a.get("alpha", 1.) == a.get("beta", 1.) == 1.,
                    "Gemm requires untransposed observations and unit scales.")
            matrix = take(ins[1])
            # ONNX Y = X @ B + C. nav.js stores one row per output neuron.
            w = matrix if a.get("transB", 0) else matrix.T
            require(w.ndim == 2 and w.shape[1] == width, "Incompatible linear layer width.")
            width = w.shape[0]
            b = bias(ins[2], width) if len(ins) == 3 and ins[2] else [0.0] * width
            layers.append(dict(w=w.tolist(), b=b, act="linear"))
        elif op == "Add":
            require(last == "MatMul", "Add may only supply the bias of a MatMul.")
            layers[-1]["b"] = bias(ins[1], width)
        else:
            require(op in ("Relu", "Tanh") and last in ("MatMul", "Add", "Gemm"),
                    "Expected at most one activation after each affine layer.")
            layers[-1]["act"] = op.lower()
        current, last = out, op
    require(current == g.output[0].name and width == 2 and layers, "Expected two action outputs.")
    require(used == set(constants), "Unused weights or disconnected constant transforms.")
    return dict(format="roam-v1", name=name, layers=layers)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument("--name", default="ONNX")
    args = parser.parse_args()
    try:
        with args.source.open("rb") as stream:
            policy = convert(stream.read(MAX_BYTES + 1), args.name)
        data = json.dumps(policy, ensure_ascii=False, allow_nan=False, separators=(",", ":"))
        with args.output.open("x", encoding="utf-8") as stream:
            stream.write(data)
    except Exception as exc:
        parser.error(str(exc))
    print(f"{args.output}  •  {len(policy['layers'])} layers  •  5 → 2")


if __name__ == "__main__":
    main()
