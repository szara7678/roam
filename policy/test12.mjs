import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { installCity } from '../city.js';
import { areas12, cases12, policies12, route12, scenario12, run12 } from './scenarios12.js';
import { readRows, aggregate } from './benchmark12-data.mjs';
import fusion from './fusion12.js';
import sensor from '../reports/v12-sensor.json' with { type: 'json' };
import report from '../reports/v12.json' with { type: 'json' };

installCity(readFileSync('citydata/seoul.bin'));
const rows = readRows(), summary = aggregate(rows);
assert.equal(rows.length, 10_000);
for (const k of Object.keys(summary)) assert.deepEqual(summary[k], report[k], k);
assert(sensor.traces.every(t => t.seed < report.firstSeed || t.seed > report.lastSeed));
assert.equal(sensor.area, 'gwanghwamun');
for (const f of report.failures) {
  const p = report.policies.find(x => x.policy === f.policy);
  assert.equal(f.person, p.personContact);
  assert.equal(f.aboveOne, p.speedAboveOne);
  assert(f.movingVsSlow <= p.speedBelowPointOne);
  assert.equal(f.timeouts.length, p.timeout);
}

assert.throws(() => scenario12('unknown', 'blind', 12100, 'P'));
assert.throws(() => scenario12(areas12[0], 'blind', 12100, 'ROAM-Fusion'), /sensor/);
for (const [i, area] of areas12.entries()) {
  const local = route12(area);
  assert.equal(Object.values(local.surfaces).reduce((a, b) => a + b, 0), 33);
  assert.deepEqual(local.midpoint, report.routes[i].midpoint);
  assert.equal(local.grade, report.routes[i].grade);
  assert(local.lanes.length >= 90);
  for (const [j, course] of cases12.entries()) {
    const seed = 12100 + i * 10 + j;
    const run = p => scenario12(area, course, seed, p, { fusion });
    const a = run('ROAM-RL'), b = run('ROAM-Fusion');
    assert.deepEqual(a.sim.people, b.sim.people);
    assert.equal(a.sim.people.length, [30,60,100,45,60][j]);
    assert.deepEqual(a.sim.pos, b.sim.pos);
    assert.deepEqual(a.sim.route, b.sim.route);
    assert.deepEqual(a.sim.antConfig, b.sim.antConfig);
    assert.deepEqual(a.sim.scan, b.sim.scan);
    assert.equal(b.sim.sensor12.rgb.length, 48*24*3);
    assert.equal(b.sim.sensor12.depth.length, 48*24);
    assert.equal(b.sim.scan.length, 120);
    assert(b.sim.scan.every(d => Number.isFinite(d) && d > 0 && d <= 30));
    const initial = b.sim.sensor12, start = b.sim.people.at(-1);
    const x = start.x, z = start.z;
    for (let frame = 1; frame <= 12; ++frame) assert(b.step());
    assert(x !== start.x || z !== start.z);
    assert.equal(initial, b.sim.sensor12);
    assert(b.step());
    assert.notEqual(initial, b.sim.sensor12);
    // Recompute a cross-section of archived results using all policies.
    const policy = policies12[j];
    const expected = rows.find(r => r.area === area && r.course === course && r.seed === seed && r.policy === policy);
    const result = run12(area, course, seed, policy, { fusion });
    for (const [k, v] of Object.entries(expected)) {
      if (typeof v === 'number') assert(Math.abs(result[k] - v) < 1e-6, k);
      else assert.equal(result[k], v);
    }
  }
}
const args = ['gwanghwamun','detour',12142,'ROAM-Fusion',{ fusion }];
const replay = run12(...args);
assert.equal(replay.status, 'timeout');
assert.deepEqual(run12(...args), replay);
console.log('v1.2 routes, matched traffic, sensor clock and 10,000 archived trial records verified');
