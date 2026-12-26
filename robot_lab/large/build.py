"""Fetch pinned official models, validate all references, and bake ROAM geometry.

Run `python robot_lab/large/build.py --help`. Only the checked-in AntBot
description is expanded. The web app never executes uploaded Xacro files.
"""
import argparse
import base64
from concurrent.futures import ThreadPoolExecutor
import hashlib
import json
from pathlib import Path
import urllib.request
import xml.etree.ElementTree as ET
import zlib

import numpy as np
from scipy.spatial.transform import Rotation
import trimesh
import xacro

HERE = Path(__file__).resolve().parent
SOURCES = json.loads((HERE / "sources.json").read_text(encoding="utf-8"))
DESCRIPTION = Path("robots/g1_description")
G1 = DESCRIPTION / "g1_29dof_mode_11.urdf"
ACTIVE = {"g1": 29, "antbot": 8}
# Ground mounting offsets. The G1 sole in its straight stance is 792.273 mm
# below its pelvis. AntBot's 103 mm wheel is centred 120 mm above base_link.
HEIGHT = {"g1": 0.792273, "antbot": -0.017}
POSE = {
    "left_shoulder_roll_joint": 0.118,
    "right_shoulder_roll_joint": -0.118,
    "left_elbow_joint": 1.363,
    "right_elbow_joint": 1.363,
}


def acquire(base, name, offline):
    src = SOURCES[name]

    def one(item):
        path, digest = item
        target = base / path
        if target.exists() or offline:
            raw = target.read_bytes()
        else:
            url = f'https://raw.githubusercontent.com/{src["repository"]}/{src["commit"]}/{path}'
            with urllib.request.urlopen(url, timeout=100) as response:
                raw = response.read()
        if hashlib.sha256(raw).hexdigest() != digest:
            raise ValueError(f"Unexpected SHA-256 for {target}")
        if not target.exists():
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_bytes(raw)

    with ThreadPoolExecutor(max_workers=4) as pool:
        list(pool.map(one, src["sha256"].items()))


def read_model(base, name):
    if name == "g1":
        root = ET.parse(base / G1).getroot()
    else:
        package = base / "antbot_description"
        main = (package / "urdf/antbot.xacro").read_text(encoding="utf-8")
        doc = xacro.parse(main.replace("$(find antbot_description)", str(package)))
        xacro.process_doc(doc)
        root = ET.fromstring(doc.toxml())
    for mesh in root.iter("mesh"):
        raw = mesh.attrib["filename"]
        path = DESCRIPTION / raw if name == "g1" else Path(raw.removeprefix("package://"))
        if path.as_posix() not in SOURCES[name]["sha256"]:
            raise ValueError(f"Unpinned mesh {path}")
        mesh.set("filename", path.as_posix())
    # A portable URDF with paths relative to the package-specific cache.
    # MuJoCo's compiler tag in G1 expects the original directory layout.
    compiler = root.find("mujoco/compiler")
    if compiler is not None:
        compiler.set("meshdir", (DESCRIPTION / "meshes").as_posix())
    ET.ElementTree(root).write(base / "relative.urdf", encoding="utf-8")
    return root


def numbers(raw):
    return [float(v) for v in raw.split()]


def origin(node):
    at = node.find("origin")
    if at is None:
        return [0, 0, 0], Rotation.identity()
    return (numbers(at.get("xyz", "0 0 0")),
            Rotation.from_euler("xyz", numbers(at.get("rpy", "0 0 0"))))


def quat(r):
    return r.as_quat().round(10).tolist()


def geometry(path, scale):
    # The original STL coordinates use metres for G1 and mm for AntBot.
    # Simplify near a common millimetre scale to preserve sharp features.
    geo = trimesh.load_mesh(path, process=False)
    geo.apply_scale(np.asarray(scale) * 1000)
    geo.merge_vertices(merge_tex=True, merge_norm=True)
    budgets = {"base_link": 22700, "steering_link_r": 1200, "wheel_link_r": 2690,
               "head_link": 2570, "torso_link_rev_1_0": 3350,
               "logo_link": 750, "pelvis_ver0529": 1570}
    limit = budgets.get(path.stem, 1350 if "rubber_hand" in path.stem else 765)
    # Protect AntBot's very thin flag pole and its banner from collapsing.
    if path.stem == "base_link":
        flag = np.max(geo.triangles[:, :, 2], axis=1) > 660
        cap = geo.submesh([flag], append=True, repair=False)
        geo = geo.submesh([~flag], append=True, repair=False)
        return [encode(geo, limit), encode(cap, len(cap.faces))]
    return [encode(geo, limit, wheel=path.stem == "wheel_link_r")]


def encode(geo, limit, wheel=False):
    bounds = geo.bounds.copy()
    if len(geo.faces) > limit:
        geo = geo.simplify_quadric_decimation(face_count=limit, aggression=7)
    v = np.clip(geo.vertices, *bounds) / 1000
    if wheel:
        # Constrain the radial error of the tread after edge collapse.
        radius = np.linalg.norm(v[:, [0, 2]], axis=1)
        v[:, [0, 2]] *= np.minimum(1., 0.103 / np.maximum(radius[:, None], 1e-8))
    unit = 0.00005 if np.max(np.abs(v)) > 0.32766 else 0.00001
    xyz = np.round(v / unit)
    if not (0 < len(xyz) < 65536 and np.max(np.abs(xyz)) < 32768):
        raise ValueError("Geometry out of range")
    raw = xyz.astype("<i2").tobytes() + np.asarray(geo.faces, dtype="<u2").tobytes()
    return [len(xyz), None, base64.b64encode(zlib.compress(raw, 9)).decode("ascii"), unit]


def convert(name, root, cache, dest):
    links = {l.attrib["name"]: l for l in root.findall("link")}
    joints = {j.find("child").attrib["link"]: j for j in root.findall("joint")}
    [start] = set(links) - set(joints)
    nodes, assets, refs = [], {}, {}
    # Visual tints only. These do not encode physical materials.
    colors = {"white": [198, 204, 213], "dark": [36, 39, 46],
              "gray": [77, 81, 89], "black": [26, 28, 33]}

    def visit(key, parent, frame):
        index = len(nodes)
        node = dict(name=key, parent=parent, meshes=[])
        nodes.append(node)
        local = np.eye(4)
        if key == start:
            node["p"] = [0, 0, HEIGHT[name]]
            local[2, 3] = HEIGHT[name]
        else:
            j = joints[key]
            pos, rotation = origin(j)
            node.update(p=pos, q=quat(rotation), joint=j.attrib["name"])
            if j.attrib["type"] in {"continuous", "revolute"}:
                home = POSE.get(node["joint"], 0)
                axis = numbers(j.find("axis").attrib["xyz"])
                node.update(axis=axis, home=home)
                rotation *= Rotation.from_rotvec(np.asarray(axis) * home)
                if j.attrib["type"] == "continuous":
                    node["radius"] = 0.103
                else:
                    limits = j.find("limit")
                    node["limits"] = [float(limits.attrib[k]) for k in ("lower", "upper")]
                    if not node["limits"][0] <= home <= node["limits"][1]:
                        raise ValueError(node["joint"])
            elif j.attrib["type"] != "fixed":
                raise ValueError(j.attrib["type"])
            local[:3, :3] = rotation.as_matrix()
            local[:3, 3] = pos
        world = frame @ local
        refs[key] = world[:3, 3].round(9).tolist()
        for visual in links[key].findall("visual"):
            shape = visual.find("geometry/mesh")
            path = cache / shape.attrib["filename"]
            if path.stem not in assets:
                assets[path.stem] = geometry(path, numbers(shape.get("scale", "1 1 1")))
            pos, rot = origin(visual)
            tint = colors[visual.find("material").attrib["name"]]
            node["meshes"].append([path.stem, pos, quat(rot), tint])
        for child, joint in joints.items():
            if joint.find("parent").attrib["link"] == key:
                visit(child, index, world)

    visit(start, -1, np.eye(4))
    if len(nodes) != len(links) or sum("axis" in n for n in nodes) != ACTIVE[name]:
        raise ValueError(f"Unexpected joint graph for {name}")
    model = dict(source="URDF", links=nodes, assets=assets)
    out = dest / f"{name}.json"
    out.write_text(json.dumps(model, separators=(",", ":")) + "\n", encoding="utf-8")
    print(name, len(nodes), "links,", len(assets), "meshes,", out.stat().st_size, "bytes")
    return refs


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--cache", type=Path, default=Path("out/large"))
    parser.add_argument("--compiled", type=Path, default=HERE.parent / "compiled")
    parser.add_argument("--offline", action="store_true", help="Require an existing verified cache")
    parser.add_argument("--check-only", action="store_true", help="Fetch and validate without baking geometry")
    args = parser.parse_args()
    refs = {}
    for name in SOURCES:
        cache = args.cache.resolve() / name
        acquire(cache, name, args.offline)
        root = read_model(cache, name)
        print(name, len(SOURCES[name]["sha256"]), "verified source files,", len(root.findall("link")), "links")
        if not args.check_only:
            args.compiled.mkdir(parents=True, exist_ok=True)
            refs[name] = convert(name, root, cache, args.compiled)
    if refs:
        (HERE / "origins.json").write_text(json.dumps(refs, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
