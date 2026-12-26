// node benchmark11-report.mjs reports/v11 100 out/shard*.csv --legacy reports/v11-legacy.csv
// Reuse v1.0's complete-block validation and seed-cluster bootstrap verbatim.
// The version comparison adds a second check against every archived start.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const [prefix, n, ...shards] = process.argv.slice(2);
const legacyIndex = shards.indexOf('--legacy');
const legacyFile = legacyIndex >= 0 ? shards.splice(legacyIndex, 2)[1] : null;
if (legacyIndex >= 0) assert(legacyFile, 'Missing input after --legacy');
assert(+n > 0 && +n <= 100 && shards.length, 'Output prefix, seed count (1–100) and shards required');
const local = (path) => fileURLToPath(new URL(path, import.meta.url));
const read = (path) => fs.readFileSync(path, 'utf8');
const folder = fs.mkdtempSync(join(tmpdir(), 'roam11-'));
let raw, markdown, summary;
try {
  const temp = join(folder, 'table');
  execFileSync(process.execPath, [local('./benchmark10-report.mjs'), temp, n, ...shards]);
  raw = read(temp + '.csv');
  markdown = read(temp + '.md');
  summary = JSON.parse(read(temp + '.json'));
} finally {
  fs.rmSync(folder, { recursive: true, force: true });
}

const key = (r) => [r.course, r.seed, r.policy].join('/');
const table = (text) => {
  const [head, ...lines] = text.trim().split(/\r?\n/);
  const fields = head.split(',');
  const rows = lines.map((line) => {
    const a = line.split(',');
    return Object.fromEntries(
      fields.map((field, i) => [field, [0, 2, 3].includes(i) ? a[i] : a[i] === '' ? null : +a[i]]),
    );
  });
  return { head, rows };
};
const old = table(read(local('./reports/v10.csv')));
const current = table(raw);
assert.equal(current.head, old.head);
const baseline = new Map(old.rows.map((r) => [key(r), r]));
const pairs = current.rows.map((b) => {
  const a = baseline.get(key(b));
  assert(a, 'Missing v1.0 ' + key(b));
  for (const k of ['start_x', 'start_z', 'start_yaw', 'goal_x', 'goal_z', 'people', 'wet', 'payload_kg'])
    assert.equal(a[k], b[k], 'Changed trial condition ' + k + ' in ' + key(b));
  return [a, b];
});
const round = (x, d = 3) => (Number.isFinite(x) ? +x.toFixed(d) : null);
const mean = (xs, d) => round(xs.reduce((a, b) => a + b, 0) / xs.length, d);
const success = (r) => r.status === 'success';
const clean = (r) => success(r) && !r.contacts;
const time = (r) => (success(r) ? r.seconds : 35);
const percentile = (xs, q) => {
  if (!xs.length) return null;
  return xs.sort((a, b) => a - b)[Math.ceil(xs.length * q) - 1];
};
function summarize(rows) {
  const gaps = rows.filter((r) => r.people).map((r) => r.min_human_gap_m);
  return {
    trials: rows.length,
    arrived: rows.filter(success).length,
    clean: rows.filter(clean).length,
    timeouts: rows.filter((r) => r.status === 'timeout').length,
    blocked: rows.filter((r) => r.status === 'blocked').length,
    contacts: rows.reduce((a, r) => a + r.contacts, 0),
    peopleContacts: rows.filter((r) => r.pedestrian_contact).length,
    cappedS: mean(rows.map(time), 5),
    p95CappedS: percentile(rows.map(time), 0.95),
    meanM: mean(rows.map((r) => r.metres)),
    meanWh: mean(
      rows.map((r) => r.energy_Wh),
      5,
    ),
    meanBrakes: mean(rows.map((r) => r.braking_events)),
    minimumGapM: gaps.length ? Math.min(...gaps) : null,
    p05GapM: percentile(gaps, 0.05),
  };
}
function comparison(selected) {
  const before = summarize(selected.map((p) => p[0]));
  const after = summarize(selected.map((p) => p[1]));
  return {
    before,
    after,
    recovered: selected.filter(([a, b]) => !clean(a) && clean(b)).length,
    regressed: selected.filter(([a, b]) => clean(a) && !clean(b)).length,
    faster: selected.filter(([a, b]) => time(b) < time(a)).length,
    slower: selected.filter(([a, b]) => time(b) > time(a)).length,
    timeChangePct: round(100 * (after.cappedS / before.cappedS - 1), 2),
  };
}
summary.vs10 = {
  all: comparison(pairs),
  crowd: comparison(pairs.filter(([a]) => a.course === 'crowd')),
  policies: summary.stats.map(({ policy }) => {
    const selected = pairs.filter(([a]) => a.policy === policy);
    return {
      policy,
      all: comparison(selected),
      crowd: comparison(selected.filter(([a]) => a.course === 'crowd')),
    };
  }),
};
const compare = summary.vs10;
const delta =
  [
    'course,seed,policy,status10,status11,contacts10,contacts11,pedestrian_contact10,pedestrian_contact11,cap_s10,cap_s11,delta_cap_s,metres10,metres11,gap_m10,gap_m11,wh10,wh11',
    ...pairs.map(([a, b]) =>
      [
        a.course,
        a.seed,
        a.policy,
        a.status,
        b.status,
        a.contacts,
        b.contacts,
        a.pedestrian_contact,
        b.pedestrian_contact,
        time(a),
        time(b),
        round(time(b) - time(a), 2),
        a.metres,
        b.metres,
        a.min_human_gap_m,
        b.min_human_gap_m,
        a.energy_Wh,
        b.energy_Wh,
      ].join(','),
    ),
  ].join('\n') + '\n';
const row = (...s) => '| ' + s.join(' | ') + ' |';
const show = ({ before, after }, key, d = 3) =>
  [before, after].map((r) => round(r[key], d) ?? '—').join(' → ');
const weightDetail = [];
if (legacyFile) {
  const legacy = table(read(legacyFile));
  assert.equal(legacy.head, old.head);
  const index = new Map(legacy.rows.map((r) => [key(r), r]));
  assert.equal(index.size, legacy.rows.length);
  assert.equal(index.size, 2 * +n, 'Expected matched old weights only');
  const runs = [];
  for (const [, b] of pairs) {
    if (b.course !== 'crowd' || !['ROAM-DAgger', 'ROAM-RL'].includes(b.policy)) continue;
    const a = index.get(key(b));
    assert(a, 'Missing legacy control ' + key(b));
    for (const k of ['start_x', 'start_z', 'start_yaw', 'goal_x', 'goal_z', 'people', 'wet', 'payload_kg'])
      assert.equal(a[k], b[k], 'Mismatched legacy control ' + k);
    assert(['success', 'timeout', 'blocked'].includes(a.status));
    assert(a.seconds > 0 && a.seconds <= 35 && a.energy_Wh > 0 && Number.isFinite(a.min_human_gap_m));
    runs.push([a, b]);
  }
  assert.equal(runs.length, index.size);
  summary.retraining = ['ROAM-DAgger', 'ROAM-RL'].map((policy) => {
    const selected = runs.filter(([a]) => a.policy === policy);
    const deltas = selected.map(([a, b]) => time(b) - time(a));
    let state = 35019;
    const samples = Array.from({ length: 2000 }, () => {
      let total = 0;
      for (let i = 0; i < deltas.length; i++) {
        state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
        total += deltas[Math.floor((state / 4294967296) * deltas.length)];
      }
      return total / deltas.length;
    }).sort((a, b) => a - b);
    return {
      policy,
      ...comparison(selected),
      deltaS: mean(deltas, 4),
      percentile95: [round(samples[49], 4), round(samples[1949], 4)],
    };
  });
  weightDetail.push(
    '## 재학습 효과만 분리한 보행자 구간 실험',
    '',
    'v1.1 물성·경로 탐색·제동을 고정하고 [이전 가중치](v11-legacy.csv)로 ' +
      runs.length +
      '회 추가 주행했습니다. 아래 화살표는 이전 가중치 → 재학습 가중치 순서입니다. 대응 시드별 시간 차이의 평균에 대해 2,000회 복원 추출한 95% 구간을 제시합니다. 구간이 0을 포함하면 이 표본으로 속도 우위를 단정하기 어렵습니다.',
    '',
    row(
      '정책',
      '무접촉 도착',
      '평균 시간(초)',
      '차이(초)',
      '95% 구간(초)',
      '최소 간격(m)',
      '평균 에너지(Wh)',
    ),
    '|---|---:|---:|---:|---:|---:|---:|',
    ...summary.retraining.map((r) =>
      row(
        r.policy,
        show(r, 'clean'),
        show(r, 'cappedS'),
        r.deltaS,
        r.percentile95.join(' ~ '),
        show(r, 'minimumGapM', 5),
        show(r, 'meanWh', 5),
      ),
    ),
    '',
  );
}
const detail = [
  '## 같은 조건에서 v1.0과 v1.1 비교',
  '',
  '출발 위치와 방향, 목표, 보행자 수, 적재 및 노면 조건을 이전 CSV와 대조했습니다. 아래 시간은 실패를 35초로 계산하며 에너지와 거리는 실패도 포함합니다. 물성과 공통 제어기가 바뀌었고 DAgger와 RL은 재학습했습니다. 전체 차이를 학습 효과로만 해석할 수 없습니다.',
  '',
  row('정책', '무접촉 도착', '평균 시간(초)', '평균 에너지(Wh)', '더 빠름', '더 느림'),
  '|---|---:|---:|---:|---:|---:|',
  ...compare.policies.map(({ policy, all }) =>
    row(policy, show(all, 'clean'), show(all, 'cappedS'), show(all, 'meanWh', 5), all.faster, all.slower),
  ),
  '',
  '## 광화문 보행자 12명 구간',
  '',
  row(
    '정책',
    '시간 초과',
    '사람 접촉 시행',
    '평균 시간(초)',
    '95백분위 시간(초)',
    '평균 주행 거리(m)',
    '최소 간격(m)',
  ),
  '|---|---:|---:|---:|---:|---:|---:|',
  ...compare.policies.map(({ policy, crowd }) =>
    row(
      policy,
      show(crowd, 'timeouts'),
      show(crowd, 'peopleContacts'),
      show(crowd, 'cappedS'),
      show(crowd, 'p95CappedS'),
      show(crowd, 'meanM'),
      show(crowd, 'minimumGapM', 5),
    ),
  ),
  row(
    '전체',
    ...['timeouts', 'peopleContacts', 'cappedS', 'p95CappedS', 'meanM', 'minimumGapM'].map((k) =>
      show(compare.crowd, k, 5),
    ),
  ),
  '',
  '보행자 구간에서 이전 실패 또는 접촉 중 ' +
    compare.crowd.recovered +
    '건이 무접촉 도착으로 바뀌었고, 반대로 바뀐 시행은 ' +
    compare.crowd.regressed +
    '건입니다. 최소 간격은 두 충돌 원통의 수평 외곽 간격입니다. 접촉은 물리 엔진이 판정합니다.',
  '',
  '[시행별 버전 비교](v11-pairs.csv) · [이전 예외 재현](v11-replay.json) · [단일 변경 실험](v11-ablation.json)',
  '',
];
markdown = markdown
  .replace('ROAM v1.0', 'ROAM v1.1')
  .replaceAll('(v10', '(v11')
  .replace('../policy/ANTBOT.md', '../policy/ANTBOT11.md')
  .replace('## 전체 결과', [...detail, ...weightDetail].join('\n') + '\n## 전체 결과');
for (const [suffix, body] of [
  ['.csv', raw],
  ['-pairs.csv', delta],
  ['.json', JSON.stringify(summary, null, 2) + '\n'],
  ['.md', markdown],
])
  fs.writeFileSync(prefix + suffix, body, { flag: 'wx' });
console.log(markdown);
