import assert from 'node:assert/strict';
import { init, Sim } from './sim.js';
import { runCase, courses } from './suite.js';
import { base, checkPolicy } from './nav.js';
await init();
assert.throws(() => checkPolicy({ format: 'roam-v1', layers: [] }));
for (let i = 0; i < courses.length; i++) {
  const r = runCase(i);
  console.log(r.course, r.status, r.duration, r.collisions, r.goalError);
  assert.equal(r.status, 'success');
  assert.equal(r.collisions, 0);
  assert(r.goalError <= 0.72);
  if (i === 4) assert(r.reroutes > 0);
}
for (const mode of ['bike', 'walk', 'humanoid']) {
  const r = runCase(0, base, 890, mode);
  console.log(mode, r.status, r.duration);
  assert.equal(r.status, 'success');
}
const sim = new Sim('factory');
sim.crowd(0);
assert(sim.place('crate', 0, 9));
assert(sim.place('barrier', 0, 2));
const start = sim.items[0].body.translation().y;
for (let i = 0; i < 180; i++) sim.step();
assert(start > 2 && Math.abs(sim.items[0].y - 0.475) < 0.03);
const sample = sim.sample();
assert.equal(sample.scan.length, 120);
assert(Math.abs(sample.scan[0] - 4.525) < 0.05);
assert.equal(sample.gps, null);
sim.clear();
sim.place('barrier', 0, 7);
for (let i = 0; i < 240; i++) sim.step(1, 0);
assert(sim.hits > 0);
assert(sim.pos.z > 7.8);
console.log('gravity, 120-ray scan, barrier contact passed');
sim.world.free();
await import('./export-support/test.mjs');
await import('./software/test.mjs');
await import('./fleet-test.mjs');
await import('./rig-test.mjs');
await import('./policy/demo-test.mjs');
await import('./splats/test.mjs');
await import('./ant-test.mjs');
await import('./policy/test10.mjs');
await import('./policy/test11.mjs');
await import('./policy/vision-test.mjs');

const downtown = new Sim('seoul', 890);
downtown.crowd(100);
assert.equal(downtown.people.length, 100);
assert.equal(downtown.place('person', 6, -15), false);
downtown.setTraffic(27);
assert.equal(downtown.traffic.length, 27);
for (let i = 0; i < 240; i++) downtown.step();
for (const a of downtown.traffic)
  for (const b of downtown.traffic)
    if (a !== b && a.lane === b.lane && a.direction === b.direction)
      assert(Math.abs(a.z - b.z) > (a.d + b.d) / 2);
downtown.setTraffic(0);
assert.equal(downtown.traffic.length, 0);
downtown.world.free();
await import('./policy/testFusion12.mjs');
await import('./policy/test12.mjs');

await import('./locale-test.mjs');
await import('./walking-test.mjs');
