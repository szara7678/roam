import { strict as assert } from 'node:assert';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { unzipSync, strFromU8 } from 'fflate';
import { absolute, atLatLon, demNotice } from './elevation.js';
import { exportWorld } from '../exporter2.js';

const near = (a, b, tol = 1e-5) => assert(Math.abs(a - b) < tol, a + ' vs ' + b);
near(absolute(0, 0), 30.763);
near(atLatLon(37.57245, 126.97688), absolute(0, 0));
near(atLatLon(37.53, 126.947), 3);
near(atLatLon(37.535, 127.04), 3.5);
assert(atLatLon(37.55, 126.987) > 200);
for (const lat of [37.2, 37.39, 37.61, 37.9])
  for (const lon of [126.6, 127, 127.2, 127.4])
    near(absolute((lon - 126.97688) * 88342, (37.57245 - lat) * 110993), atLatLon(lat, lon));

const rect = { x0: -70, x1: 90, z0: -40, z1: 80 };
const test = {
  name: 'seoul',
  rect,
  boxes: [
    { kind: 'box', x: 10, y: 0.5, z: 20, w: 1, d: 1, h: 1 },
    { kind: 'crate', x: 4, y: 2, z: 8, w: 1, d: 1, h: 1, dynamic: true, mass: 8 },
  ],
  polygons: [
    {
      kind: 'building',
      points: [
        [15, 10],
        [30, 10],
        [30, 20],
        [15, 20],
      ],
      top: 10,
      bottom: 0,
    },
    {
      kind: 'road',
      points: [
        [-150, -60],
        [15, -60],
        [100, 80],
        [-50, 100],
      ],
      top: 0.035,
    },
  ],
  markers: [
    { x: 10, z: 20 },
    { x: -12, z: 15, y: 1.5 },
    { x: -4, z: 3, y: 13, absoluteY: true },
  ],
};
function verify(name, source) {
  const zip = exportWorld(source);
  if (process.argv[2]) writeFileSync(join(process.argv[2], name + '.zip'), zip);
  const files = unzipSync(zip),
    read = (f) => strFromU8(files[f]);
  const m = JSON.parse(read('scene.json'));
  assert.equal(m.statistics.invalid, 0);
  assert(read('world.sdf').includes('<collision name="c_Ground"><geometry><mesh><uri>meshes/Ground.obj'));
  assert(read('world.usda').includes('def Mesh "Ground"'));
  assert(read('README.md').includes(demNotice));
  assert(m.terrain.maxSurfaceZ > m.terrain.minSurfaceZ);
  assert(!read('world.obj').match(/\b(?:Infinity|NaN|undefined)\b/));
  const vertices = [],
    edges = new Map();
  let tris = 0;
  for (const line of read('meshes/Ground.obj').split('\n')) {
    if (line.startsWith('v ')) vertices.push(line.split(' ').slice(1).map(Number));
    if (!line.startsWith('f ')) continue;
    const ids = line
      .split(' ')
      .slice(1)
      .map((q) => parseInt(q) - 1);
    if (tris++ < m.terrain.surfaceTriangles) {
      const [a, b, c] = ids.map((i) => vertices[i]);
      assert((b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]) > 0);
    }
    for (let i = 0; i < 3; i++) {
      const a = ids[i],
        b = ids[(i + 1) % 3];
      const s = a + ' ' + b;
      assert(!edges.has(s));
      edges.set(s, 1);
    }
  }
  for (const k of edges.keys()) assert(edges.has(k.split(' ').reverse().join(' ')));
  console.log(
    name,
    zip.length + ' bytes',
    tris + ' ground triangles',
    m.terrain.minSurfaceZ,
    m.terrain.maxSurfaceZ,
  );
  return { m, read };
}
const plane = (x, z) => 10 + 0.035 * x - 0.06 * z;
const { m, read } = verify('slope', { ...test, height: plane });
near(m.markersENU[0].xyz[2], plane(10, 20));
near(m.markersENU[1].xyz[2], plane(-12, 15) + 1.5);
near(m.markersENU[2].xyz[2], 13);
near(m.boxes[0].center[2], plane(10, 20) + 0.5);
near(m.boxes[1].center[2], plane(4, 8) + 2);
for (const line of read(m.meshes.find((v) => v.kind === 'road').path).split('\n'))
  if (line.startsWith('v ')) {
    const [, x, y, z] = line.split(' ').map(Number);
    near(z, plane(x + 10, 20 - y) + 0.035);
  }
verify('seoulDEM', { ...test, height: (x, z) => absolute(x, z) - 24, elevationBase: 24 });
const flat = unzipSync(exportWorld({ ...test, name: 'factory' }));
assert(!flat['meshes/Ground.obj']);
assert(strFromU8(flat['world.usda']).includes('def Cube "Ground"'));
console.log('PASS • DEM, watertight terrain, UV-free draping, ENU markers, obstacles and flat fallback');
