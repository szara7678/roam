"""Generate the independent, metre-scale link-origin fixtures for fleet-test."""
from pathlib import Path
import json
import sys
import xml.etree.ElementTree as ET
import numpy as np
from scipy.spatial.transform import Rotation
import mujoco as mj

base = Path(sys.argv[1] if len(sys.argv) > 1 else "out/descriptions").resolve()
refs = {}
for name in ("leo","burger","waffle"):
    # URDF fixed-frame convention, independently of the web quaternion path.
    doc=ET.parse(base/(name+'.urdf'))
    world={'base_footprint':np.eye(4)}
    for j in doc.findall('joint'):
        p=j.find('origin')
        local=np.eye(4)
        local[:3,:3]=Rotation.from_euler('xyz',np.fromstring(p.get('rpy','0 0 0'),sep=' ')).as_matrix()
        local[:3,3]=np.fromstring(p.get('xyz','0 0 0'),sep=' ')
        world[j.find('child').get('link')]=world[j.find('parent').get('link')]@local
    refs[name]={k:m[:3,3].round(9).tolist() for k,m in world.items()}

folder=base/'toddlerbot/descriptions/toddlerbot_2xc'
# Visuals have no inertia. Exclude them to reduce memory for this pose check.
doc=ET.parse(folder/'toddlerbot_2xc.xml')
for b in doc.iter('body'):
    for g in b.findall('geom[@class="visual"]'):
        b.remove(g)
for g in doc.findall('asset/mesh'):
    if 'visual' in g.get('file'):
        doc.find('asset').remove(g)
doc.find('compiler').set('meshdir',str(folder/'assets'))
model=mj.MjModel.from_xml_string(ET.tostring(doc.getroot(),encoding='unicode'))
data=mj.MjData(model)
mj.mj_resetDataKeyframe(model,data,0)
mj.mj_forward(model,data)
refs['toddler']={model.body(i).name:data.xpos[i].round(9).tolist() for i in range(1,model.nbody)}
Path(__file__).with_name('origins.json').write_text(json.dumps(refs,indent=2)+'\n')
print('Link origins', {k:len(v) for k,v in refs.items()})
