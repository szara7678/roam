// Post-hoc verification, never a policy input. Reproduce the contact
// trajectory and identify the first actor intersecting AntBot's footprint.
import assert from 'node:assert/strict';
import { scenario12 } from './scenarios12.js';
import fusion from './fusion12.js';
import { yieldLimit } from '../nav.js';

export function diagnose12(rows, policy) {
  const result = { policy, person: 0, movingVsSlow: 0, movingVsStopped: 0, outside45: 0,
    aboveOneOutside45: 0, aboveOne: 0, stoppedPerson: 0, timeouts: [] };
  for (const r of rows) {
    if (r.policy !== policy || r.status === 'success') continue;
    const { sim: s, step } = scenario12(r.area, r.course, r.seed, policy, { fusion });
    // Keep only the last five 100 ms control observations before impact.
    let preceding = null;
    const window = Array(5);
    while (step()) {
      if (s.frame % 6 !== 0) continue;
      const index = (s.frame / 6) % window.length;
      preceding = window[(index + 1) % window.length];
      const pose = window[index] ?? { x: new Float64Array(s.people.length), z: new Float64Array(s.people.length) };
      for (let i = 0; i < s.people.length; ++i) {
        pose.x[i] = s.people[i].x - s.pos.x;
        pose.z[i] = s.people[i].z - s.pos.z;
      }
      pose.yaw = s.pos.yaw;
      pose.t = s.t;
      window[index] = pose;
    }
    assert.equal(s.result.status, r.status);
    assert.equal(+s.result.t.toFixed(6), r.t);
    assert.equal(+s.result.minGap.toFixed(6), r.minGap);
    if (r.status === 'timeout') {
      const cap = yieldLimit(s.scan, .48, s.ant.decelMps2, s.w);
      result.timeouts.push({ area: r.area, course: r.course, seed: r.seed, stopTime: r.stopTime,
        remaining: r.remaining, waypoint: s.waypoint, lastCmd: +s.cmd.v.toFixed(3),
        yieldCap: Number.isFinite(cap) ? +cap.toFixed(3) : null, cameraCap: +s.cap.toFixed(3) });
      continue;
    }
    if (r.hit !== 'person') continue;
    ++result.person;
    const p = s.people.find(a => Math.hypot(a.x - s.pos.x, a.z - s.pos.z) <= .48 + a.r);
    assert(p);
    const moving = Math.hypot(p.vx, p.vz) > .1;
    if (r.endSpeed < .1 && moving) ++result.movingVsSlow;
    if (r.endSpeed < .04 && moving) ++result.movingVsStopped;
    if (!moving) ++result.stoppedPerson;
    assert(preceding && s.t - preceding.t >= .399 && s.t - preceding.t <= .501);
    const x = preceding.x[p.id], z = preceding.z[p.id], yaw = preceding.yaw;
    const forward = -x * Math.sin(yaw) - z * Math.cos(yaw);
    const side = -x * Math.cos(yaw) + z * Math.sin(yaw);
    const outside = Math.abs(side) > forward;
    if (outside) ++result.outside45;
    if (r.endSpeed > 1) {
      ++result.aboveOne;
      if (outside) ++result.aboveOneOutside45;
    }
  }
  return result;
}
