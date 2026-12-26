// Reproduce historical exceptions with the exact unmodified v1.0 checkout.
// node policy/replay11.mjs ../v1.0 reports/v11-replay.json
import fs from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
import { yieldLimit } from '../nav.js';
const [root, out, mode = 'historical'] = process.argv.slice(2);
assert(['historical', 'ablation'].includes(mode));
const read = (f) => fs.readFileSync(resolve(root, f), 'utf8');
const load = (f) => import(pathToFileURL(resolve(root, f)));
const { init, Sim } = await load('sim.js');
const { installCity } = await load('city.js');
const { len } = await load('layout.js');
const { run10 } = await load('policy/scenarios10.js');
await init();
installCity(fs.readFileSync(resolve(root, 'citydata/seoul.bin')));
const policies = new Map(
  ['local', 'demo', 'dagger', 'rl'].map((name) => {
    const p = JSON.parse(read('policy/' + name + '.json'));
    return [p.name, p];
  }),
);
policies.set('P', null);
const [header, ...rows] = read('reports/v10.csv').trim().split(/\r?\n/);
const findings = [];
for (const row of rows) {
  const [course, seed, policy, status, seconds, hits] = row.split(',');
  if (status === 'success' && +hits === 0) continue;
  if (mode === 'ablation') {
    // Change only the list of obstacles sent to A*. Physics, walkers,
    // collision scoring and lidar use the untouched historical implementation.
    const { replan, think } = Sim.prototype;
    try {
      Sim.prototype.replan = function () {
        const people = this.people;
        try {
          this.people = [];
          return replan.call(this);
        } finally {
          this.people = people;
        }
      };
      const routeOnly = run10(course, +seed, policies.get(policy));
      Sim.prototype.replan = replan;
      // Independently apply just the new speed limit to the original route.
      Sim.prototype.think = function () {
        think.call(this);
        if (this.job && this.ant)
          this.auto.v = Math.min(this.auto.v, yieldLimit(this.scan, this.radius, this.ant.decelMps2, this.w));
      };
      const brakeOnly = run10(course, +seed, policies.get(policy));
      console.log(seed, policy, routeOnly.status, routeOnly.contacts, brakeOnly.status, brakeOnly.contacts);
      findings.push({ policy, seed: +seed, course, routeOnly, brakeOnly });
    } finally {
      Sim.prototype.replan = replan;
      Sim.prototype.think = think;
    }
    continue;
  }
  let stopped = 0,
    turning = 0,
    behind = 0,
    lastPlan = 0,
    path = [],
    trace = [],
    closest = Infinity,
    closestTick;
  const t = run10(course, +seed, policies.get(policy), (s) => {
    const goal = s.job.stops.at(-1);
    const t = s.frame / 60,
      pos = s.pos;
    const d = len(pos, goal);
    const num = (n) => +n.toFixed(4);
    if (Math.abs(s.v) < 0.1) stopped++;
    if (Math.abs(s.w) > 1) turning++;
    if (s.job.reroutes > lastPlan || !t) {
      lastPlan = s.job.reroutes;
      const via = s.route[0],
        head = (via.x - pos.x) * (goal.x - pos.x) + (via.z - pos.z) * (goal.z - pos.z);
      if (head < 0) behind++;
      path.push({
        t,
        x: num(pos.x),
        z: num(pos.z),
        remaining: num(d),
        via: [num(via.x), num(via.z)],
        backwards: head < 0,
      });
    }
    if (+hits) {
      const p = s.people.reduce((a, b) => (len(pos, a) < len(pos, b) ? a : b));
      const gap = len(pos, p) - s.radius - 0.32;
      if (gap < closest) {
        closest = gap;
        closestTick = t;
      }
      trace.push({
        t,
        x: num(pos.x),
        z: num(pos.z),
        v: num(s.v),
        target: num(s.auto.v),
        front: s.auto.inputSI?.[2],
        nearest: s.near,
        person: s.people.indexOf(p),
        gap: num(gap),
        hits: s.hits,
      });
    }
  });
  assert.equal(Object.keys(t).join(','), header);
  assert.equal(Object.values(t).join(','), row);
  const f = {
    ...t,
    stoppedSec: stopped / 10,
    turningSec: turning / 10,
    behind,
    path,
    approach: trace.filter((r) => Math.abs(r.t - closestTick) < 1.01),
  };
  console.log(
    seed,
    policy,
    t.metres,
    t.goal_error_m,
    f.stoppedSec,
    f.turningSec,
    f.behind,
    closest,
    closestTick,
  );
  findings.push(f);
}
fs.writeFileSync(out, JSON.stringify(findings, null, 2) + '\n', { flag: 'wx' });
