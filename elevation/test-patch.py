"""Synthetic metric DEM integration test. Leaves the user's override.js untouched."""
import json
from pathlib import Path
import subprocess
import sys
import tempfile

import numpy as np
import rasterio as rio
from rasterio.transform import from_origin

root = Path(__file__).resolve().parent.parent
converter = root / 'elevation' / 'patch.py'
with tempfile.TemporaryDirectory() as tmp:
    # A tilted plane with one NoData gap. Pixels centre at even metre coordinates.
    source = Path(tmp) / 'synthetic.tif'
    transform = from_origin(126.97688-61/88342, 37.57245+61/110993, 2/88342, 2/110993)
    z, x = np.mgrid[-60:61:2, -60:61:2]
    plane = (32 + 0.02*x + 0.03*z).astype('float32')
    plane[40, 40] = -9999
    with rio.open(source, 'w', driver='GTiff', dtype='float32', crs='EPSG:4326',
                  transform=transform, count=1, width=61, height=61, nodata=-9999) as ds:
        ds.write(plane, 1)
    output = Path(tmp) / 'override.mjs'
    command = [sys.executable, str(converter), str(source), '--bounds', '-60', '-60', '60', '60',
               '--datum', 'EGM2008', '--step', '2', '--credit', 'Synthetic plane',
               '--license', 'test only', '--output', str(output)]
    result = json.loads(subprocess.check_output(command))
    assert result['usedNodes'] < result['validNodes'] < 61*61
    script = """
import assert from 'node:assert/strict';
import {topography} from './city.js';

import {exportWorld} from './exporter2.js';
import {strFromU8, unzipSync} from 'fflate';
const data=(await import(process.argv[1])).default;
const t=topography([-80,-80,80,80],data);
const base=topography([-80,-80,80,80],null).height;
const eq=(x,y)=>assert(Math.abs(x-y)<.00001, x+' vs '+y);
assert.equal(t.mesh.step,2);
eq(t.height(0,0),32);
eq(t.height(2,4),32.16);
eq(t.height(1.5,3.5),32.135);
eq(t.grade(0,0,-Math.PI/2),.02);
eq(t.grade(0,0,Math.PI),.03);
eq(t.height(20,20),base(20,20)); // NoData
eq(t.height(60,0),base(60,0)); // feather border
eq(t.height(-58,0),.2*(32-.02*58)+.8*base(-58,0));
eq(t.height(73.2,4.61),base(73.2,4.61));
assert.equal(topography([80,80,100,100],data).mesh.step,10);
const zip=unzipSync(exportWorld({name:'seoul',...t,rect:{x0:-20,z0:-20,x1:20,z1:20}}));
const m=JSON.parse(strFromU8(zip['scene.json']));
assert.equal(m.terrain.elevationPatch.credit,'Synthetic plane');
assert.equal(m.terrain.dxM,2);
eq(m.terrain.centerZ,32);
console.log('PASS: GeoTIFF, patch, fallbacks, grade, terrain export.');
"""
    subprocess.run(['node', '--input-type=module', '-e', script, output.as_uri()],
                   cwd=root, check=True)
