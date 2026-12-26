// Fast regression checks for the public sensor-to-cap path.
import assert from 'node:assert/strict';
import sensorGuard, { render12, features12, fusion12, fullGuard12 } from './fusion12.js';
import weights from './fusion12.json' with { type: 'json' };
import report from '../reports/v12-sensor.json' with { type: 'json' };

const pose = { x: 0, z: 0, yaw: 0 };
const scan = new Float32Array(120).fill(30);
const walker = { x: 0, z: -1.85, r: 0.32, h: 1.65, color: 0x423167 };
const hidden = { ...walker, z: -2.3, h: 0.95 };
const near = render12(pose, [walker], scan);
const at = 48 * 8 + 24;
assert.ok(Math.abs(near.depth[at] - 1.17) < 0.01, 'cylinder front depth in optical metres');
assert.equal(near.depth[0], 0);
assert.ok(near.depth[48 * 23 + 1] > 0.7 && near.depth[48 * 23 + 1] < 1);
const farFirst = render12(pose, [hidden, walker], scan);
const nearFirst = render12(pose, [walker, hidden], scan);
assert.deepEqual(farFirst, nearFirst, 'nearest surface must win');
assert.equal(nearFirst.depth[at], near.depth[at]);
assert.equal(render12(pose, [{ ...walker, z: 1 }], scan).depth[at], 0);
const east = render12({ ...pose, yaw: -Math.PI / 2 }, [{ ...walker, x: -walker.z, z: 0 }], scan);
assert.deepEqual(east, near);
const prev = render12(pose, [{ ...walker, x: 0.75, z: -2.16 }], scan);
scan[0] = 1.53;
assert.equal(prev.scan[0], 30, 'a scan retained for motion must be a copy');
const frame = render12(pose, [{ ...walker, x: 0.6 }], scan);
const estimate = (observation) => fusion12(observation, prev, 1.3);
const result = estimate(frame);
assert.ok(result.risk > 0 && result.risk < 1 && result.cap >= 0.28 && result.cap <= 2);
const f = features12(frame, prev, 1.3);
assert.ok(f.every(Number.isFinite));
assert.equal(f.length, 28);
for (const band of ['rgb', 'depth', 'scan']) {
  const ablated = estimate({ ...frame, [band]: prev[band] });
  assert.ok(Math.abs(result.risk - ablated.risk) > 1e-5, band + ' must participate in the estimate');
}
assert.deepEqual(
  estimate({
    ...frame,
    get semantic() {
      throw Error('semantic leak');
    },
  }),
  result,
);
const state = { pos: pose, discs: [walker], scan, v: 1.3 };
const cap = sensorGuard(state, { v: 1.5, w: 0 });
assert.equal(cap, state.sensor12.cap);
assert.deepEqual(state.previousFusion.depth, near.depth);
assert.equal(state.previousFusion, state.sensor12);
assert.throws(() => render12(pose, [], scan.slice(1)), /120/);
const rgba = new Uint8ClampedArray(320 * 180 * 4).fill(90);
const depth = new Uint16Array(320 * 180).fill(1500);
const full = fullGuard12(rgba, depth, scan, 1.3);
assert.ok(Number.isFinite(full.cap) && Number.isFinite(full.risk));
assert.ok(Math.abs(full.frame.depth[10 * 48 + 24] - 1.5) < 0.02);
assert.equal(full.frame.rgb[at * 3], 90);
assert.throws(() => fullGuard12(rgba, depth.slice(1), scan), /aligned/);
assert.equal(weights.trainFrames, report.train.frames);
assert.equal(weights.site, 'gwanghwamun');
assert.equal(new Set(report.traces.map((t) => t.seed)).size, report.traces.length);
for (const split of ['train', 'validation']) {
  const rows = report.traces.filter((t) => t.split === split);
  assert.equal(
    rows.reduce((a, t) => a + t.frames, 0),
    report[split].frames,
  );
}
console.log('v1.2 fusion sensors, trained signal paths, software-camera bridge and split checks passed');
