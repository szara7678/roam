// Independent regression: no network, browser or accelerator required.
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { unzipSync, strFromU8 } from 'fflate';
import { init, Sim, robots } from '../sim.js';
import { layout } from '../layout.js';
import { installCity } from '../city.js';
import { exportWorld } from '../exporter2.js';
import districts from '../citydata/districts.json' with { type: 'json' };
import { brakeLimit } from '../nav.js';

const scan = Array(120).fill(30);
assert.equal(brakeLimit(scan, 1.09, 0.56), Infinity);
scan[11] = 0.826;
assert(brakeLimit(scan, 1.09, 0.56) < 1);

const plaza = layout('seoul');
const cuts = plaza.curbCuts.filter((p) => Math.abs(p.z + 15.1) < 0.01);
assert.equal(cuts.length, 2);
assert(cuts.every((p) => p.w >= 5.5));
const boxes = plaza.boxes.filter((b) => b.kind === 'curb');
const tapered = boxes.filter((b) => Math.abs(b.z + 15.1) < 4.3);
assert(tapered.length >= 10);
assert(tapered.some((b) => b.y + b.h / 2 < 0.08));
assert(boxes.every((b) => b.y + b.h / 2 <= 0.16001 && b.y - b.h / 2 < 0));
assert(!layout('factory').boxes.some((b) => b.kind === 'curb'));
const rect = { x0: 10, z0: -25, x1: 48, z1: -5 };
const files = unzipSync(exportWorld({ ...plaza, rect }));
const read = (name) => strFromU8(files[name]);
const m = JSON.parse(read('scene.json'));
assert.equal(m.curbs.cutsENU.length, 2);
assert.equal(m.curbs.source, 'synthetic');
const {
  width: w,
  height: h,
  resolution: r,
  origin: [ox, oy],
} = m.nav2;
const pgm = files['map.pgm'].slice(-w * h);
const blocked = (x, y) => pgm[(h - 1 - Math.floor((y - oy) / r)) * w + Math.floor((x - ox) / r)] === 0;
assert(m.curbs.cutsENU.every((p) => !blocked(p.x, p.y)));
const kerbs = m.boxes.filter((b) => b.kind === 'curb');
assert(kerbs.length > 6);
for (const b of kerbs) {
  assert(b.collision && blocked(...b.center));
  assert(read('world.sdf').includes('c_' + b.id));
  assert(read('world.usda').includes(b.id));
}
console.log('PASS: curb taper, openings, occupancy, SDF and USDA.');
installCity(readFileSync(new URL('../citydata/seoul.bin', import.meta.url)));
let covered = 0,
  total = 0;
for (const d of districts) {
  const l = layout('seoul', d);
  const curbs = l.boxes.filter((b) => b.kind === 'curb');
  if (curbs.length) ++covered;
  total += curbs.length;
  assert(curbs.every((b) => [b.x, b.y, b.z, b.yaw, b.h, b.w, b.d].every(Number.isFinite) && b.d > 0));
}
console.log('District start patches with curbs:', covered, '/', districts.length, 'boxes:', total);
await init();
for (const mode of Object.keys(robots)) {
  for (const open of [true, false]) {
    const s = new Sim('seoul');
    try {
      s.crowd(0);
      s.spawn(mode, open ? 7 : 11, open ? -15 : -9, -Math.PI / 2);
      // Give slow platforms time to reach the same crossing or curb at their specified speed.
      const seconds = Math.max(open ? 25 : 4, Math.ceil((open ? 40 : 6) / robots[mode][2]) + 2);
      for (let i = 0; i < seconds * 60 && s.pos.x < (open ? 47 : 17); i++) s.step(1);
      console.log(mode, open ? 'crossing' : 'kerb', s.pos.x.toFixed(3), 'm, contacts', s.hits);
      if (open) assert(s.pos.x >= 47 && s.hits === 0 && s.crossed >= 1);
      else assert(s.pos.x > 14 && s.pos.x < 15.2 && s.hits >= 1);
    } finally {
      s.world.free();
    }
  }
}
