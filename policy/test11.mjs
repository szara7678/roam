// Imported by tests.mjs after Rapier init().
import assert from 'node:assert/strict';
import { brakeLimit, checkPolicy, yieldLimit } from '../nav.js';
import { run11, scenario11 } from './scenarios11.js';
import dagger from './dagger11.json' with { type: 'json' };
import rl from './rl11.json' with { type: 'json' };
import trace from '../reports/v11-training.json' with { type: 'json' };

assert.equal(trace.dagger.length, 3);
assert.equal(trace.dagger.at(-1).total, dagger.samples);
const teaching = trace.dagger.flatMap((p) => p.episodes);
assert.equal(teaching.length, 24);
assert.equal(teaching.filter((r) => r.course === 'crowd').length, 12);
const search = trace.rl.flatMap((p) => p.trials.flatMap((t) => t.episodes));
assert.equal(trace.rl.length, 4);
assert.equal(search.length, 112);
assert.equal(search.length, rl.rollouts);
const [v, w] = checkPolicy(rl).layers[1].w;
assert.deepEqual([v[0], v[1], v[3], v[4], v[5], w[1]], trace.rl.at(-1).mean);
for (const row of [...teaching, ...search]) {
  assert(row.seed >= 26100 && row.seed < 27200);
  assert(!['indoor', 'hill', 'crossing'].includes(row.course));
}
for (const generation of trace.rl) {
  const conditions = generation.trials.map((trial) => trial.episodes.map((r) => [r.course, r.seed]));
  assert.equal(conditions.length, 7);
  for (const c of conditions) assert.deepEqual(c, conditions[0]);
}

// A 45 degree ray grazes the old narrow cone. Braking must also begin
// at the side, and a lower deceleration budget must not raise the cap.
const beam = Array(120).fill(30);
assert.equal(yieldLimit(beam, 0.48, 3, 0), Infinity);
beam[60] = 0.6;
assert.equal(yieldLimit(beam, 0.48, 3, 0), Infinity);
beam[15] = 1.2;
const speed = yieldLimit(beam, 0.48, 3, 0);
assert(speed > 0 && speed < 1.2 && speed < brakeLimit(beam, 0, 0.48));
assert(yieldLimit(beam, 0.48, 1.4, 0) < speed);

const { sim } = scenario11('crowd', 28100, null);
try {
  assert.equal(sim.people.length, 12);
  const staticPlan = sim.nav.plan(sim.pos, sim.job.stops[0], sim.items);
  sim.replan();
  assert.deepEqual(sim.route, staticPlan);
} finally {
  sim.world.free();
}
const a = run11('crowd', 10111, checkPolicy(dagger));
assert.equal(a.status, 'success');
assert.equal(a.pedestrian_contact, 0);
assert.equal(a.contacts, 0);
assert.equal(a.people, 12);
assert(a.min_human_gap_m > 0);
assert.deepEqual(a, run11('crowd', 10111, dagger));
const b = run11('crowd', 10100, null);
assert.equal(b.status, 'success');
assert.equal(b.contacts, 0);
console.log('v1.1 · paired training, lateral braking, stable A*, reproducible crowd replay passed');
