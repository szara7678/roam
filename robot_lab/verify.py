"""Validate the robot source files using MuJoCo, without a graphics device."""
import json
from pathlib import Path
import sys
import xml.etree.ElementTree as ET
import mujoco as mj
import numpy as np

base = Path(sys.argv[1] if len(sys.argv) > 1 else 'out/descriptions').resolve()


def from_urdf(name):
    # MuJoCo does not consume DAE or ROS package URIs. Only omit the visuals.
    xml = ET.parse(base/(name+'.urdf')).getroot()
    for link in xml.findall('link'):
        for visual in link.findall('visual'):
            link.remove(visual)
    files = {}
    for mesh in xml.findall('.//collision/geometry/mesh'):
        path = base/mesh.get('filename').removeprefix('package://')
        files[path.name] = path.read_bytes()
        mesh.set('filename',path.name)
    return mj.MjModel.from_xml_string(ET.tostring(xml,encoding='unicode'),assets=files)


for name in ['burger','waffle','leo','toddler']:
    biped = name == 'toddler'
    model = (mj.MjModel.from_xml_path(str(base/'toddlerbot/descriptions/toddlerbot_2xc/scene.xml'))
             if biped else from_urdf(name))
    d = mj.MjData(model)
    if biped:
        mj.mj_resetDataKeyframe(model, d, 0)
        d.ctrl[:] = 0
        assert model.nu == 30 and model.njnt == 45
    else:
        assert model.njnt == (4 if name == 'leo' else 2)
        d.qvel[:] = 1
    mj.mj_forward(model,d)
    start = d.qpos.copy()
    mj.mj_step(model,d, nstep=20)
    delta = np.linalg.norm(start - d.qpos)
    print(name, 'bodies', model.nbody, 'joints',model.njnt,'actuators',model.nu,'elapsed',round(d.time,5),'qpos change',round(delta,7))
    assert np.all(np.isfinite(d.qpos)) and delta > 0 and not any(w.number for w in d.warning)
