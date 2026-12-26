// Deterministically aggregate the archived matched trials. No scenario
// outcomes or denominators are hard-coded, including the failure breakdown.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { areas12, cases12, policies12 } from './scenarios12.js';

export const header = 'area,course,seed,policy,status,hit,t,distance,minGap,hardBrakes,energyWh,remaining,wet,payloadKg,endSpeed,stopTime';
export const round = n => +n.toFixed(6);
export const mean = (list, k) => list.length ? round(list.reduce((acc, r) => acc + r[k], 0) / list.length) : null;
const passed = r => r.status === 'success';

export function readRows() {
  const keys = header.split(',');
  const rows = [], matched = new Map();
  for (const area of areas12) {
    const [head, ...lines] = readFileSync('reports/v12-' + area + '.csv', 'utf8').trim().split('\n');
    assert.equal(head, header);
    assert.equal(lines.length, cases12.length * policies12.length * 100);
    for (const line of lines) {
      const a = line.split(',');
      assert.equal(a.length, keys.length);
      const r = Object.fromEntries(keys.map((k, i) => [k, i === 2 || i > 5 ? Number(a[i]) : a[i]]));
      assert.equal(r.area, area);
      assert(cases12.includes(r.course) && policies12.includes(r.policy));
      assert(['success', 'contact', 'timeout'].includes(r.status));
      assert(Number.isInteger(r.seed) && r.seed >= 12100 && r.seed < 12200);
      assert(keys.slice(6).every(k => Number.isFinite(r[k])));
      assert(r.t > 0 && r.t <= 35 && r.stopTime <= r.t && r.distance >= 0 && r.energyWh > 0);
      assert(Number.isInteger(r.hardBrakes) && r.hardBrakes >= 0);
      assert.equal(Boolean(r.hit), r.status === 'contact');
      if (r.hit) assert(r.minGap <= 0 && ['person', 'item', 'map'].includes(r.hit));
      else assert(r.minGap >= 0);
      if (passed(r)) assert(r.remaining <= .25 && r.endSpeed <= .04);
      if (r.status === 'timeout') assert.equal(r.t, 35);
      const key = [r.area, r.course, r.seed].join('/');
      if (!matched.has(key)) matched.set(key, new Map());
      const peers = matched.get(key);
      assert(!peers.has(r.policy));
      peers.set(r.policy, r);
      rows.push(r);
    }
  }
  for (const peers of matched.values()) {
    assert.equal(peers.size, policies12.length);
    assert.equal(new Set([...peers.values()].map(r => [r.wet, r.payloadKg].join('/'))).size, 1);
  }
  return rows;
}

export function summary(list) {
  return policies12.map(policy => {
    const group = list.filter(r => r.policy === policy), n = group.length;
    const done = group.filter(passed), success = done.length;
    const hits = group.filter(r => r.status === 'contact'), contact = hits.length;
    const late = group.filter(r => r.status === 'timeout'), timeout = late.length;
    assert.equal(n, success + contact + timeout);
    return { policy, n, success, contact, timeout, successRate: round(100 * success / n),
      meanTime: mean(done, 't'), meanGap: mean(group, 'minGap'), meanBrakes: mean(group, 'hardBrakes'),
      meanEnergyWh: mean(group, 'energyWh'), successEnergyWh: mean(done, 'energyWh'),
      successGap: mean(done, 'minGap'), successBrakes: mean(done, 'hardBrakes'),
      personContact: hits.filter(r => r.hit === 'person').length,
      speedBelowPointOne: hits.filter(r => r.endSpeed < .1).length,
      speedAboveOne: hits.filter(r => r.endSpeed > 1).length,
      timeoutStopped: mean(late, 'stopTime'), timeoutRemaining: mean(late, 'remaining') };
  });
}

export function paired(list) {
  const key = r => [r.area, r.course, r.seed].join('/');
  const ref = new Map(list.filter(r => r.policy === 'ROAM-RL').map(r => [key(r), r]));
  const a = [], b = [];
  let rlOnly = 0, fusionOnly = 0;
  for (const r of list.filter(t => t.policy === 'ROAM-Fusion')) {
    const baseline = ref.get(key(r));
    if (passed(baseline) && passed(r)) { a.push(baseline); b.push(r); }
    else if (passed(baseline)) ++rlOnly;
    else if (passed(r)) ++fusionOnly;
  }
  const n = ref.size, both = a.length, neither = n - both - rlOnly - fusionOnly;
  const delta = fusionOnly - rlOnly, deltaPP = 100 * delta / n;
  const se = 100 * Math.sqrt((fusionOnly + rlOnly - delta ** 2 / n) / (n * (n - 1)));
  const times = l => ({ meanTime: mean(l, 't'), meanEnergyWh: mean(l, 'energyWh'),
    meanGap: mean(l, 'minGap'), meanBrakes: mean(l, 'hardBrakes') });
  return { n, both, neither, rlOnly, fusionOnly, deltaPP: round(deltaPP),
    normal95PP: [round(deltaPP - 1.96 * se), round(deltaPP + 1.96 * se)],
    rl: times(a), fusion: times(b) };
}

export function aggregate(rows) {
  const heldOut = rows.filter(r => r.area !== 'gwanghwamun');
  const by = (field, keys) => keys.flatMap(key =>
    summary(rows.filter(r => r[field] === key)).map(g => ({ [field]: key, ...g })));
  return {
    runs: rows.length, firstSeed: 12100, lastSeed: 12199,
    policies: summary(rows), heldOut: summary(heldOut), areas: by('area', areas12), cases: by('course', cases12),
    comparison: { all: paired(rows), heldOut: paired(heldOut) },
  };
}
