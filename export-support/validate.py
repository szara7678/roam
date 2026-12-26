"""Cross-check a ZIP in memory. Optional dependency usd-core enables native USD validation."""
import io
import json
import sys
import xml.etree.ElementTree as ET
from zipfile import ZipFile
try:
    from pxr import Usd, UsdGeom, UsdPhysics, Sdf, UsdValidation
except ImportError:
    Usd = None


def validate(path):
    with ZipFile(path) as z:
        assert z.testzip() is None
        m = json.loads(z.read("scene.json"))
        objects = {p["id"]: p for p in m["boxes"] + m["meshes"]}
        fixed = sum(p["collision"] and not p["dynamic"] for p in objects.values())
        dynamic = sum(p["dynamic"] for p in objects.values())
        world = ET.fromstring(z.read("world.sdf")).find("world")
        assert tuple(map(float, world.findtext("gravity").split())) == (0, 0, -9.81)
        assert len(world.findall("model")) == 1 + dynamic
        assert len(world.findall(".//collision")) == fixed + dynamic
        assert len(world.findall(".//visual")) == len(objects)
        for uri in world.findall(".//mesh/uri"):
            assert uri.text in z.namelist(), uri.text
        grid = io.BytesIO(z.read("map.pgm"))
        assert grid.readline() == b"P5\n"
        w, h = map(int, grid.readline().split())
        assert (w, h) == (m["nav2"]["width"],m["nav2"]["height"])
        assert grid.readline() == b"255\n"
        assert len(grid.read()) == w*h
        print(path, "XML / ZIP / PGM", w, "×", h, "fixed", fixed, "dynamic", dynamic)
        if Usd is None:
            print("OpenUSD checks skipped. Install usd-core 26.11 to enable them.")
            return
        layer = Sdf.Layer.CreateAnonymous("world.usda")
        assert layer.ImportFromString(z.read("world.usda").decode())
        stage = Usd.Stage.Open(layer)
        assert stage.GetDefaultPrim().GetName() == "World"
        assert UsdGeom.GetStageUpAxis(stage) == "Z" and UsdGeom.GetStageMetersPerUnit(stage) == 1
        for name, spec in objects.items():
            p = stage.GetPrimAtPath("/World/" + name)
            assert p, name
            assert p.HasAPI(UsdPhysics.CollisionAPI) == spec["collision"], name
            assert p.HasAPI(UsdPhysics.RigidBodyAPI) == spec["dynamic"], name
            if p.IsA(UsdGeom.Mesh):
                mesh = UsdGeom.Mesh(p)
                ok, why = mesh.ValidateTopology(mesh.GetFaceVertexIndicesAttr().Get(),
                    mesh.GetFaceVertexCountsAttr().Get(),len(mesh.GetPointsAttr().Get()))
                assert ok, why
            else:
                assert p.IsA(UsdGeom.Cube)
                pos = p.GetAttribute("xformOp:translate").Get()
                assert max(abs(a-b) for a,b in zip(pos,spec["center"])) < 1e-5
        validators = UsdValidation.ValidationRegistry().GetOrLoadAllValidators()
        issues = UsdValidation.ValidationContext(validators).Validate(stage)
        assert not issues, [e.GetMessage() for e in issues]
        print("OpenUSD", Usd.GetVersion(), "passed", len(validators), "validators")


if __name__ == "__main__":
    if len(sys.argv) < 2:
        raise SystemExit("python3 export-support/validate.py one.zip [other.zip ...]")
    for arg in sys.argv[1:]:
        validate(arg)
