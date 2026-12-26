"""Convert pinned upstream robot descriptions into compact browser geometry.

Run only against the verified source snapshots in sources.json. No model
supplied through the public app is ever expanded as xacro.
"""
import base64
import concurrent.futures as futures
import hashlib
import json
from pathlib import Path
import sys
import urllib.request
import xml.etree.ElementTree as ET
import zlib
import numpy as np
import trimesh
import xacro
from scipy.spatial.transform import Rotation

HERE = Path(__file__).parent.resolve()
BASE = Path(sys.argv[1] if len(sys.argv) > 1 else 'out/descriptions').resolve()
OUT = HERE / 'compiled'
TODDLER = 'toddlerbot/descriptions/toddlerbot_2xc'


def acquire(item):
    path, repo, rev, digest = item
    dest = BASE / path
    dest.parent.mkdir(exist_ok=True, parents=True)
    content = dest.read_bytes() if dest.exists() else urllib.request.urlopen(
        f'https://raw.githubusercontent.com/{repo}/{rev}/{path}', timeout=80).read()
    if hashlib.sha256(content).hexdigest() != digest:
        raise ValueError(f'Unexpected data for {path}')
    if not dest.exists():
        dest.write_bytes(content)


def urdf(name):
    if name == 'leo':
        root = BASE / 'leo_description'
        text = (root / 'urdf/leo.urdf.xacro').read_text().replace('$(find leo_description)', str(root))
        s = xacro.parse(text)
        xacro.process_doc(s)
        robot = ET.fromstring(s.toxml())
    else:
        variant = 'waffle_pi' if name == 'waffle' else 'burger'
        path = BASE / f'turtlebot3_description/urdf/turtlebot3_{variant}.urdf'
        robot = ET.fromstring(path.read_text().replace('${namespace}', ''))
        for child in list(robot):
            if child.tag.startswith('{'):
                robot.remove(child)
    ET.ElementTree(robot).write(BASE / (name + '.urdf'), encoding='utf-8')
    return robot


def vec(s='0 0 0'):
    return [float(x) for x in s.split()]


def pose(node):
    at = node.find('origin')
    a = at.attrib if at is not None else {}
    return vec(a.get('xyz', '0 0 0')), Rotation.from_euler('xyz', vec(a.get('rpy', '0 0 0'))).as_quat().round(9).tolist()


def mesh_parts(p, scale):
    if p.suffix == '.dae':
        parts = trimesh.load_scene(p).dump()
        for g in parts:
            yield g, g.visual.material.main_color[:3].tolist()
    else:
        g = trimesh.load_mesh(p)
        g.apply_scale(scale)
        yield g, None


def compact(shape, count, color, factor):
    shape.merge_vertices(merge_norm=True, merge_tex=True)
    if len(shape.faces) > count:
        # Absolute error cut-offs are sensitive to units at centimetre scale.
        # Keep plate edges and wheel curvature intact during simplification.
        shape.apply_scale(factor)
        shape = shape.simplify_quadric_decimation(face_count=count, aggression=6 if factor==1 else 7)
        shape.apply_scale(1/factor)
    pts = np.round(np.asarray(shape.vertices) * 100000)
    assert abs(pts).max() < 32768 and len(pts) < 65535
    tri = np.asarray(shape.faces)
    raw = pts.astype('<i2').tobytes() + tri.astype('<u2').tobytes()
    return [len(pts), color, base64.b64encode(zlib.compress(raw, 9)).decode()]


def bake(name):
    nodes, assets = [], {}
    def register(p, scale, budget):
        key = p.stem
        if key in assets:
            return key
        print("preparing",key,flush=True)
        parts = list(mesh_parts(p, scale))
        total = sum(len(g.faces)**.75 for g, _ in parts)
        assets[key] = [compact(g, max(26, int(budget * len(g.faces)**.75 / total)), c, 1 if name=='toddler' else 1000) for g, c in parts]
        return key

    if name != 'toddler':
        model = urdf(name)
        links = {link.get('name'):link for link in model.findall('link')}
        joints = {j.find('child').get('link'):j for j in model.findall('joint')}
        def visit(link, parent=-1):
            node = dict(name=link, parent=parent, meshes=[])
            i = len(nodes)
            nodes.append(node)
            j = joints.get(link)
            if j is not None:
                node['p'], node['q'] = pose(j)
                node['joint'] = j.get('name')
                if j.get('type') == 'continuous':
                    node['axis'] = vec(j.find('axis').get('xyz'))
                    node['radius'] = 0.065 if name == 'leo' else 0.033
            for geo in links[link].findall('visual'):
                mesh = geo.find('geometry/mesh')
                if mesh is None:
                    continue
                path = BASE / mesh.get('filename').removeprefix('package://')
                target = {'burger_base':32100, 'waffle_pi_base':37300, 'Chassis':10900,
                          'Rocker':2250, 'WheelA':4450,'WheelB':4450,'Antenna':500,
                          'left_tire':3300,'right_tire':3300,'lds':4300}[path.stem]
                key = register(path, vec(mesh.get('scale','1 1 1')), target)
                tint = [36,40,46] if 'tire' in key else [59,66,77] if key=='lds' else [68,75,85]
                node['meshes'].append([key, *pose(geo), tint])
            for child, j in joints.items():
                if j.find('parent').get('link') == link:
                    visit(child, i)
        visit(next(iter(set(links)-set(joints))))
        assert len(nodes)==len(links)
    else:
        folder = BASE / TODDLER
        doc = ET.parse(folder/'toddlerbot_2xc.xml')
        home = vec(doc.find('keyframe/key[@name="home"]').get('qpos'))
        rest = iter(home[7:])
        colors = {m.get('name'): [round(v*255) for v in vec(m.get('rgba'))[:3]] for m in doc.findall('asset/material')}
        def visit(body,parent=-1):
            # MuJoCo conventions: local body frame, wxyz to xyzw.
            q = vec(body.get('quat','1 0 0 0'))
            node = dict(parent=parent,name=body.get('name'),meshes=[],p=vec(body.get('pos','0 0 0')),q=q[1:]+q[:1])
            i = len(nodes)
            nodes.append(node)
            if parent < 0:
                node.update(p=home[:3],q=home[4:7]+home[3:4])
            j = body.find('joint')
            if j is not None:
                assert not any(vec(j.get('pos', '0 0 0')))
                node.update(joint=j.get('name'), axis=vec(j.get('axis')),
                            home=next(rest), limits=vec(j.get('range','-6.283185 6.283185')))
            for geo in body.findall('geom[@class="visual"]'):
                m = geo.get('mesh')
                if not m:
                    continue
                budget=3150 if m=='torso_visual' else 2350 if m=='head_visual' else 640 if ('ankle' in m or 'hand' in m) else 390
                key=register(folder/'assets'/(m+'.stl'),[1,1,1],budget)
                q=vec(geo.get('quat','1 0 0 0'))
                node['meshes'].append([key,vec(geo.get('pos','0 0 0')),q[1:]+q[:1],colors[geo.get('material')]])
            for child in body.findall('body'):
                visit(child,i)
        visit(doc.find('worldbody/body'))
        assert next(rest,None) is None
    if name=='toddler':
        from lod import compress
        assets={k:[compress(p,k) for p in parts] for k,parts in assets.items()}
    result = dict(source='MJCF' if name=='toddler' else 'URDF',links=nodes,assets=assets)
    path=OUT/(name+'.json')
    path.write_text(json.dumps(result,separators=(',',':'))+'\n')
    print(name,len(nodes),'links',path.stat().st_size,'bytes',flush=True)


if __name__=='__main__':
    with futures.ThreadPoolExecutor(5) as pool:
        list(pool.map(acquire,json.loads((HERE/'sources.json').read_text())))
    OUT.mkdir(exist_ok=True)
    for k in sys.argv[2:] or ['burger','waffle','leo','toddler']:
        bake(k)
