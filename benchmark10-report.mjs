// Merge complete, paired blocks only. Refuse mixed starts and duplicate trials.
// node benchmark10-report.mjs out/result 100 out/worker*.csv
import fs from 'node:fs';
import assert from 'node:assert/strict';
const [prefix, howMany, ...paths] = process.argv.slice(2),
  n = Number(howMany);
if (!(Number.isInteger(n) && n > 0 && paths.length))
  throw Error('Output prefix, seeds per course, one or more CSV shards required');
const ctl = ['P', 'ROAM-BC', 'ROAM-Demo', 'ROAM-DAgger', 'ROAM-RL'];
const courses = ['plaza', 'crowd', 'crossing', 'barrier', 'wet', 'hill', 'loaded', 'indoor'];
const labels = [
  '일반 광장',
  '보행자 12명',
  '횡단보도 통과',
  '방호벽 출현',
  '젖은 노면',
  '남산 오르막',
  '20 kg 적재',
  '실내 우회',
];
let header;
const matrix = new Map();
for (const path of paths) {
  const [h, ...lines] = fs.readFileSync(path, 'utf8').trim().split(/\r?\n/);
  if (!header) header = h;
  assert.equal(header, h, 'CSV schema mismatch');
  const fields = h.split(',');
  for (const line of lines) {
    const values = line.split(',');
    assert.equal(fields.length, values.length, 'Incomplete CSV line');
    const row = Object.fromEntries(fields.map((k, j) => [k, values[j]]));
    assert(courses.includes(row.course) && ctl.includes(row.policy));
    assert(['success', 'blocked', 'timeout'].includes(row.status));
    assert(Number.isInteger(+row.seed) && +row.seed >= 10100);
    if (+row.seed >= 10100 + n) continue;
    const key = [row.course, row.seed, row.policy].join('/');
    assert(!matrix.has(key), 'Duplicate ' + key);
    for (const [k, x] of Object.entries(row)) {
      if (['course', 'policy', 'status'].includes(k)) continue;
      if (k === 'min_human_gap_m' && row.course !== 'crowd') {
        assert.equal(x, '');
        continue;
      }
      assert(x !== '' && Number.isFinite(+x), 'Non-finite ' + k);
      row[k] = +x;
    }
    assert(row.energy_Wh > 0 && row.seconds > 0 && row.seconds <= 35);
    assert(row.status !== 'success' || row.goal_error_m <= 0.25, 'Goal outside tolerance');
    assert.equal(row.people, row.course === 'crowd' ? 12 : 0);
    assert.equal(row.payload_kg, row.course === 'loaded' ? 20 : 0);
    assert.equal(row.wet, +(row.course === 'wet'));
    matrix.set(key, { row, line });
  }
}
const all = [],
  csv = [header];
for (let j = 0; j < n; j++)
  for (const c of courses) {
    const pair = ctl.map((k) => {
      const key = [c, 10100 + j, k].join('/');
      const record = matrix.get(key);
      assert(record, 'Missing ' + key);
      csv.push(record.line);
      return record.row;
    });
    for (const k of ['start_x', 'start_z', 'start_yaw', 'goal_x', 'goal_z', 'payload_kg', 'wet', 'people'])
      assert.equal(new Set(pair.map((r) => r[k])).size, 1, 'Unpaired ' + k);
    all.push(pair);
  }
assert.equal(matrix.size, n * ctl.length * courses.length);
const mean = (x) => x.reduce((s, t) => s + t, 0) / x.length;
const success = (r) => r.status === 'success';
const capped = (r) => (success(r) ? r.seconds : 35);
const common = all.filter((pair) => pair.every(success));
const round = (x, d = 3) => (Number.isFinite(x) ? +x.toFixed(d) : null);
function summarize(rows) {
  const ok = rows.filter(success),
    human = rows.filter((r) => r.people);
  return {
    n: rows.length,
    arrivals: ok.length,
    clean: ok.filter((r) => !r.contacts).length,
    contacts: rows.reduce((s, r) => s + r.contacts, 0),
    humanContactTrials: rows.filter((r) => r.pedestrian_contact).length,
    timeout: rows.filter((r) => r.status === 'timeout').length,
    blocked: rows.filter((r) => r.status === 'blocked').length,
    meanSuccessS: round(mean(ok.map((r) => r.seconds))),
    penalizedS: round(mean(rows.map(capped))),
    minPedGapM: human.length ? round(Math.min(...human.map((r) => r.min_human_gap_m))) : null,
    meanEnergyWh: round(mean(rows.map((r) => r.energy_Wh)), 5),
    meanGoalErrorM: round(mean(ok.map((r) => r.goal_error_m)), 4),
    meanBrakeEntries: round(mean(rows.map((r) => r.braking_events))),
  };
}
// Resample entire seed blocks to preserve the correlation between paired courses
// (e.g. identical plaza, payload and rain starts). Descriptive, not a deployment bound.
function uncertainty(i) {
  const width = courses.length;
  const bySeed = Array.from({ length: n }, (_, j) =>
    mean(all.slice(j * width, j * width + width).map((pair) => capped(pair[i]) - capped(pair[0]))),
  );
  let state = 9512;
  const draws = Array.from({ length: 2000 }, () => {
    let total = 0;
    for (let j = 0; j < n; j++) {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
      total += bySeed[Math.floor((state / 4294967296) * n)];
    }
    return total / n;
  }).sort((a, b) => a - b);
  return { deltaS: round(mean(bySeed)), percentile95: [round(draws[49]), round(draws[1949])] };
}
const stats = ctl.map((policy, i) => {
  const rows = all.map((r) => r[i]);
  const vs = ctl.map((other, j) => {
    const paired = all.filter((a) => success(a[i]) && success(a[j]));
    const d = paired.map((a) => a[i].seconds - a[j].seconds);
    return {
      other,
      both: d.length,
      faster: d.filter((x) => x < 0).length,
      tied: d.filter((x) => x === 0).length,
      slower: d.filter((x) => x > 0).length,
      deltaS: round(mean(d)),
      deltaPct: round((100 * mean(d)) / mean(paired.map((a) => a[j].seconds)), 2),
    };
  });
  return {
    policy,
    ...summarize(rows),
    penalizedVsP: uncertainty(i),
    commonSuccessS: round(mean(common.map((r) => r[i].seconds))),
    commonSuccessWh: round(mean(common.map((r) => r[i].energy_Wh)), 5),
    byCourse: Object.fromEntries(courses.map((c) => [c, summarize(rows.filter((r) => r.course === c))])),
    vs,
  };
});
const summary = {
  seedsPerCourse: n,
  first: 10100,
  last: 10100 + n - 1,
  common: common.length,
  trials: matrix.size,
  stats,
};
const cases = all.flat().filter((r) => !success(r) || r.contacts);
const lines = [
  '# ROAM v1.0 · AntBot 정책 비교',
  '',
  '각 정책을 광화문·남산·실내에서 같은 초기 조건으로 비교했습니다. 시드 ' +
    summary.first +
    '–' +
    summary.last +
    ' 범위를 8개 코스에 각각 적용해 정책당 ' +
    all.length +
    '회, 총 ' +
    summary.trials +
    '회 실행했습니다.',
  '',
  '[대시보드 HTML](v10.html) · [개별 결과](v10.csv) · [집계 JSON](v10.json) · [학습 결과](v10-training.json) · [실험 방법](../policy/ANTBOT.md)',
  '',
  '## 전체 결과',
  '',
  '공통 시간과 에너지는 다섯 정책이 모두 도착한 ' +
    common.length +
    '개 조건으로 비교합니다. 실패를 제외하면 느린 실패가 가려지므로 모든 실패를 35초로 계산한 시간도 함께 제시합니다. 에너지는 시뮬레이션 추정치입니다.',
  '',
  '| 정책 | 도착 | 무접촉 도착 | 접촉 수 | 사람 접촉 시행 | 공통 초 | 공통 Wh | 실패 포함 초 |',
  '|---|---:|---:|---:|---:|---:|---:|---:|',
  ...stats.map(
    (r) =>
      '| ' +
      [
        r.policy,
        r.arrivals,
        r.clean,
        r.contacts,
        r.humanContactTrials,
        r.commonSuccessS,
        r.commonSuccessWh,
        r.penalizedS,
      ].join(' | ') +
      ' |',
  ),
  '',
  '## 코스별 도착과 시간',
  '',
  '각 칸은 ' +
    n +
    '회 중 도착 횟수와 도착한 회차의 평균 시간(초)입니다. 같은 코스라도 실패한 시드가 다를 수 있습니다.',
  '',
  '| 코스 | ' + ctl.join(' | ') + ' |',
  '|---|---:|---:|---:|---:|---:|',
  ...courses.map(
    (c, j) =>
      '| ' +
      labels[j] +
      ' | ' +
      stats
        .map((r) => {
          const a = r.byCourse[c];
          return a.arrivals + ' / ' + (a.meanSuccessS ?? '—');
        })
        .join(' | ') +
      ' |',
  ),
  '',
  '## 기본 추종과 같은 시드끼리 비교',
  '',
  '비교 대상 두 정책이 모두 도착한 경우만 세었습니다. 음의 시간 차이는 P보다 빨랐음을 뜻합니다.',
  '',
  '| 정책 | 양쪽 도착 | 더 빠름 | 동일 | 더 느림 | 평균 차이(초) | 평균 시간 증감 |',
  '|---|---:|---:|---:|---:|---:|---:|',
  ...stats.slice(1).map((r) => {
    const a = r.vs[0];
    return (
      '| ' + [r.policy, a.both, a.faster, a.tied, a.slower, a.deltaS, a.deltaPct + '%'].join(' | ') + ' |'
    );
  }),
  '',
  '## 실패를 포함한 평균 시간 차이',
  '',
  '각 시드의 8개 코스를 한 묶음으로 2,000회 복원 추출했습니다. P와 차이의 부트스트랩 95% 구간이 0을 포함하면 이 표본에서 우열을 단정하기 어렵습니다.',
  '',
  '| 정책 | 평균 차이(초) | 하한 | 상한 |',
  '|---|---:|---:|---:|',
  ...stats
    .slice(1)
    .map(({ policy, penalizedVsP: a }) => '| ' + [policy, a.deltaS, ...a.percentile95].join(' | ') + ' |'),
  '',
  '## 실패와 접촉을 따로 확인하기',
  '',
  '다음은 시간 초과, 정체 또는 접촉이 관찰된 전체 기록입니다. 도착해도 접촉이 있으면 여기에 남습니다. 목표 반경 안에 들어온 직후 감속 중이라면 다음 제어 주기에 정지 조건이 확인되기 전까지는 도착으로 처리하지 않습니다.',
  '',
  '| 코스 | 시드 | 정책 | 상태 | 접촉 건수 | 사람 접촉 | 재탐색 | 최종 목표 오차(m) |',
  '|---|---:|---|---|---:|---:|---:|---:|',
  ...cases.map(
    (r) =>
      '| ' +
      [
        labels[courses.indexOf(r.course)],
        r.seed,
        r.policy,
        { timeout: '시간 초과', blocked: '정체', success: '도착' }[r.status],
        r.contacts,
        r.pedestrian_contact,
        r.reroutes,
        r.goal_error_m,
      ].join(' | ') +
      ' |',
  ),
  ...(!cases.length ? ['| 해당 없음 | | | | | | | |'] : []),
  '',
  '## 해석 범위',
  '',
  '여섯 코스는 같은 광화문 구역을 공유합니다. 새 모델의 학습에 남산과 실내 지도를 사용하지 않았습니다. 기존 Demo는 과거 실내 시범을 포함합니다. 독립적인 도시 ' +
    n +
    '개에 대한 평가로 해석할 수 없습니다. 동일한 시드에서도 로봇의 움직임에 따라 보행자와 차량의 대응은 달라집니다.',
  '',
  '인식 평가와 실물 검증은 포함되지 않았습니다. 같은 경로 계획·재탐색·제동 장치를 이용한 시스템 시험입니다. 실제 보행자 안전성, 실기체 제동거리, 배터리 지속 시간의 근거로 사용할 수 없습니다.',
  '',
];
for (const [suffix, body] of [
  ['csv', csv.join('\n') + '\n'],
  ['md', lines.join('\n')],
  ['json', JSON.stringify(summary, null, 2) + '\n'],
])
  fs.writeFileSync(prefix + '.' + suffix, body, { flag: 'wx' });
console.log(lines.join('\n'));
