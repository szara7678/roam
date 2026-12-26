import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { infer } from '../nav.js';
import { examples, fit } from './fit.js';
import release from './demo.json' with { type: 'json' };
import assert from 'node:assert/strict';
const frames = gunzipSync(readFileSync(new URL('../examples/training/leo-teleop.ndjson.gz', import.meta.url)))
  .toString()
  .trim()
  .split('\n')
  .map((s) => JSON.parse(s));
assert(
  frames.every(
    (f) => !f.policy && !f.controller && f.source === 'stick' && f.scan.length === 120 && f.hits === 0,
  ),
);
const rows = examples(frames);
assert.equal(rows.length, 1305);
const trained = fit(rows);
assert.deepEqual(trained, release);
assert.equal(examples(frames.map((f) => ({ ...f, policy: 'automatic' }))).length, 0);
assert.equal(examples(frames.map((f) => ({ ...f, collision: true }))).length, 0);
assert.throws(() => fit(rows.slice(0, 10)));
const manual = examples(frames.map((f) => ({ ...f, obs: undefined, goal: undefined })));
assert(manual.length > 900);
assert(fit(manual).samples === manual.length);
const cmd = (angle, dist = 1) => infer(trained, [angle, dist, 1, 1, 1]);
assert(cmd(0.1)[1] > 0 && cmd(-0.1)[1] < 0);
assert(cmd(0, 0.09)[0] < cmd(0)[0]);
console.log('PASS: exact demonstration weights, label filters and manual lookahead', manual.length);
