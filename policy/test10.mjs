// Run after init(). No clock dependence, no images, no web APIs.
import assert from 'node:assert/strict';
import { checkPolicy } from '../nav.js';
import { run10 } from './scenarios10.js';
import d from './dagger.json' with { type: 'json' };
import rl from './rl.json' with { type: 'json' };
import trace from '../reports/v10-training.json' with { type: 'json' };
assert.equal(trace.dagger.length, 3);
assert.equal(trace.dagger.at(-1).total, d.samples);
assert.equal(trace.rl.length, 4);
assert.equal(rl.rollouts, trace.rl.flatMap((x) => x.trials.flatMap((t) => t.episodes)).length);
const [v, w] = rl.layers[1].w;
assert.deepEqual([v[0], v[1], v[3], v[4], v[5], w[1]], trace.rl.at(-1).mean);
for (const row of [
  ...trace.dagger.flatMap((x) => x.episodes),
  ...trace.rl.flatMap((x) => x.trials.flatMap((t) => t.episodes)),
]) {
  assert(row.seed < 10100);
  assert(!['indoor', 'hill', 'crossing'].includes(row.course));
}
const a = run10('barrier', 10100, checkPolicy(d)),
  b = run10('barrier', 10100, checkPolicy(rl));
for (const t of [a, b]) {
  assert.equal(t.status, 'success');
  assert(t.reroutes > 0 && t.goal_error_m <= 0.25 && t.energy_Wh > 0);
}
assert.equal(a.start_yaw, b.start_yaw);
assert.deepEqual(b, run10('barrier', 10100, rl));
console.log('v1.0 · training provenance, paired policy starts, repeatable AntBot barrier course passed');
