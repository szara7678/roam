import { decode, metadata } from './decode.js';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const load = (name) => readFileSync(new URL(name, import.meta.url));
const bytes = load('seoul.bin'),
  districts = JSON.parse(load('districts.json')),
  overview = JSON.parse(load('overview.json'));
function contains(pts, x, z) {
  let result = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [a, b] = pts[i],
      [c, d] = pts[j];
    if (b > z !== d > z && x < ((c - a) * (z - b)) / (d - b) + a) result = !result;
  }
  return result;
}
const meta = metadata(bytes);
console.log(meta);
assert.equal(districts.length, 25);
let windows = 0,
  slowest = 0,
  total = 0;
function inspect(x, z, r = 500, d = 620) {
  const rect = [x - r, z - d, x + r, z + d],
    start = performance.now();
  const g = decode(bytes, rect),
    t = performance.now() - start;
  windows++;
  slowest = Math.max(slowest, t);
  total += t;
  function check([u, v]) {
    assert(u >= x - r - 0.000001 && u <= x + r + 0.000001 && v >= z - d - 0.000001 && v <= z + d + 0.000001);
  }
  for (const p of [...g.crossings, ...g.trees]) check(p);
  for (const [name, n] of [
    ['buildings', 3],
    ['roads', 2],
    ['areas', 3],
    ['walls', 2],
  ]) {
    for (const feature of g[name]) {
      assert(feature.p.length >= n);
      feature.p.forEach(check);
      if (feature.holes) for (const ring of feature.holes) ring.forEach(check);
    }
  }
  return g;
}
for (const { n, x, z, p, lat, lon, station } of districts) {
  assert(Math.abs((lon - 126.97688) * 88342 - x) < 0.01);
  assert(Math.abs((37.57245 - lat) * 110993 - z) < 0.01);
  assert(contains(p, x, z), n + ' seed outside district');
  assert(contains(overview.p, x, z), n + ' seed outside city');
  const g = inspect(x, z);
  const crossings = g.roads.filter((r) => r.crossing);
  const foot = g.roads.filter((r) => r.t === 'footway');
  console.log(
    n,
    station,
    x,
    z,
    g.buildings.length,
    'buildings',
    g.roads.length,
    'ways',
    foot.length,
    'footways',
    crossings.length,
    g.crossings.length,
    'crossing lines/nodes',
  );
  assert(g.roads.length > 0 && g.buildings.length > 0);
}
const center = inspect(0, 0);
assert(center.areas.some((a) => a.n === '광화문광장'));
assert(center.buildings.some((a) => a.n === '광화문'));
const han = inspect(-100, 5200, 1250, 1200);
assert(han.areas.some((a) => a.n === '한강'));
assert(han.roads.some((r) => r.bridge));
if (process.argv.includes('--all')) {
  const [x0, z0, x1, z1] = meta.bounds;
  for (let x = Math.floor(x0 / meta.tile) * meta.tile; x <= x1; x += meta.tile) {
    for (let z = Math.floor(z0 / meta.tile) * meta.tile; z <= z1; z += meta.tile) {
      inspect(x + 500, z + 500, 499.99, 499.99);
    }
  }
}
console.log(
  'Verified',
  windows,
  'crops, avg',
  Math.round(total / windows),
  'ms, slowest',
  Math.round(slowest),
  'ms',
);
