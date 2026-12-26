"""Check both pinned URDFs with MuJoCo, independent of Three.js rendering."""
from pathlib import Path
import argparse
import json
import xml.etree.ElementTree as ET

import mujoco as mj
import numpy as np

from build import ACTIVE, HEIGHT, POSE, SOURCES, acquire, read_model, HERE


def verify(name, cache, refs):
    acquire(cache, name, offline=True)
    doc = read_model(cache, name)
    ext = doc.find('mujoco')
    if ext is None:
        ext = ET.SubElement(doc, 'mujoco')
    compiler = ext.find('compiler')
    if compiler is None:
        compiler = ET.SubElement(ext, 'compiler')
    compiler.attrib.update(fusestatic='false', discardvisual='false')
    compiler.attrib.pop('meshdir', None)
    # The AntBot chassis visual has 297,092 triangles. MuJoCo 3.3.7 allows
    # only 200,000 triangles per STL. Omit that single visual in this test.
    # The original masses, wheel collisions, joints and sensors stay in place.
    if name == 'antbot':
        body = doc.find('link[@name="base_link"]')
        body.remove(body.find('visual'))
    # Supply verified mesh bytes in memory. MuJoCo resolves by basename.
    assets = {}
    for mesh in doc.iter('mesh'):
        path = cache / mesh.attrib['filename']
        filename = path.name
        assets[filename] = path.read_bytes()
        mesh.set('filename', filename)
    model = mj.MjModel.from_xml_string(ET.tostring(doc, encoding='unicode'), assets=assets)
    if model.njnt != ACTIVE[name]:
        raise ValueError(f'{name} has {model.njnt} mobile joints')
    data = mj.MjData(model)
    if name == 'g1':
        for joint, angle in POSE.items():
            data.joint(joint).qpos[0] = angle
    mj.mj_forward(model, data)
    err = []
    for node, ref in refs[name].items():
        expected = data.body(node).xpos + np.array([0., 0., HEIGHT[name]])
        err.append(np.linalg.norm(expected - np.asarray(ref)))
    if max(err) > 2e-6 or len(err) != len(doc.findall('link')):
        raise ValueError(f'{name} mismatch at initial posture: {max(err)} m')
    # A brief fixed-base integration smoke test, not a task or balance trial.
    data.qvel[:] = 0.1
    mj.mj_step(model, data, nstep=20)
    if not np.isfinite(data.qpos).all() or not np.isclose(data.time, model.opt.timestep * 20):
        raise ValueError('Integration failed')
    print(name, len(assets), 'meshes', model.njnt, 'joints', len(err), 'links',
          'maximum origin error', max(err), 'm, simulation time', round(data.time, 6), 's')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--cache', type=Path, default=Path('out/large'))
    args = parser.parse_args()
    refs = json.loads((HERE / 'origins.json').read_text())
    for key in SOURCES:
        verify(key, args.cache.resolve() / key, refs)
