// Offline deterministic input replay used to compare ROAM v0.2 and v0.3.
// Requires Node 24 and package dependencies. See reports/drivecheck.md.
import fs from 'node:fs';
import { demNotice } from './elevation/attribution.js';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const root = path.dirname(fileURLToPath(import.meta.url));
const dir = path.join(root, 'reports');
const read = (name) => fs.readFileSync(path.join(root, name));
const write = (name, contents) => fs.writeFileSync(path.join(dir, name), contents);
const flags = new Set(process.argv.slice(2));
const seed = 890;
const labels = { walk: '걷기', bike: '자전거', rover: '로버', humanoid: '휴머노이드' };
const scenarios = [
  { id: 'east', title: '세종대로 동쪽', x: 7, z: -15, yaw: -Math.PI / 2, goal: 40, seconds: 25 },
  { id: 'north', title: '광장 북쪽', x: 0, z: -5, yaw: 0, goal: 30, seconds: 25 },
];
const round = (x, n = 4) => (Number.isFinite(x) ? Number(x.toFixed(n)) : null);
const avg = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : 0);
function run(Sim, version, mode, scenario, district = null) {
  const extra = district ? { x: district.x, z: district.z } : undefined;
  const s = new Sim('seoul', seed, extra);
  try {
    s.crowd(0);
    if (district) s.spawn(mode);
    else s.spawn(mode, scenario.x, scenario.z, scenario.yaw);
    const start = { ...s.pos },
      { x, z, yaw } = start;
    const vx = -Math.sin(yaw),
      vz = -Math.cos(yaw);
    const surfaces = [],
      grades = [],
      counts = {};
    let valid = true,
      progress = 0,
      lateral = 0,
      peak = 0,
      maxStep = 0,
      maxDZ = 0,
      n = 0,
      contact = 0,
      startY = null,
      minY = Infinity,
      maxY = -Infinity;
    let nearest = Infinity,
      nearForward = Infinity,
      startTouch = null,
      firstBelow = null,
      minScene = Infinity;
    let last = { ...start };
    function sensor() {
      const a = s.sample();
      if (version === 'v0.3' && (!Number.isFinite(a.gradePct) || a.surface == null))
        throw Error('Expected v0.3 gradePct and surface in Sim.sample()');
      if (Number.isFinite(a.gradePct)) grades.push(a.gradePct);
      if (a.surface != null) {
        const key = String(a.surface);
        counts[key] = (counts[key] || 0) + 1;
        if (key !== surfaces.at(-1)) surfaces.push(key);
      }
      if (a.scan?.length !== 120 || !a.scan.every((t) => Number.isFinite(t) && t >= 0)) valid = false;
      else {
        nearest = Math.min(nearest, ...a.scan);
        nearForward = Math.min(nearForward, a.scan[0]);
      }
    }
    sensor();
    const dt = s.world.timestep || 1 / 60;
    const count = Math.round(scenario.seconds / dt);
    for (let i = 1; i <= count; i++) {
      s.step(1, 0, false);
      n++;
      const p = s.pos;
      if (![p.x, p.y, p.z, p.yaw, s.speed, s.distance].every(Number.isFinite)) {
        valid = false;
        break;
      }
      if (startY === null) startY = p.y;
      minY = Math.min(minY, p.y);
      maxY = Math.max(maxY, p.y);
      progress = (p.x - x) * vx + (p.z - z) * vz;
      lateral = Math.max(lateral, Math.abs((p.x - x) * vz - (p.z - z) * vx));
      peak = Math.max(peak, s.speed);
      maxStep = Math.max(maxStep, Math.hypot(p.x - last.x, p.z - last.z));
      maxDZ = Math.max(maxDZ, Math.abs(p.y - last.y));
      if (s.touch) {
        contact++;
        startTouch ??= s.t;
      }
      if (typeof s.scene.height === 'function') {
        const clearance = s.body.translation().y - s.height / 2 - s.scene.height(p.x, p.z);
        minScene = Math.min(minScene, clearance);
        if (clearance < -0.2) firstBelow ??= s.t;
      }
      last = { ...p };
      if (i % 6 === 0) sensor();
      if (scenario.goal && progress >= scenario.goal) break;
    }
    if (n % 6 !== 0) sensor();
    const dur = s.t;
    const status = !valid
      ? 'invalid'
      : scenario.goal
        ? progress >= scenario.goal
          ? 'reached'
          : 'timeout'
        : progress >= 1
          ? 'moving'
          : 'under_1m';
    return {
      version,
      case: scenario.id,
      district: district?.n || '종로구',
      location: district?.station || scenario.title,
      mode,
      seed,
      status,
      valid,
      spawnX: round(x),
      spawnZ: round(z),
      yawRad: round(yaw, 6),
      requestX: district?.x ?? scenario.x,
      requestZ: district?.z ?? scenario.z,
      spawnOffsetM: round(Math.hypot(x - (district?.x ?? scenario.x), z - (district?.z ?? scenario.z))),
      targetM: scenario.goal ?? null,
      seconds: round(dur),
      frames: n,
      progressM: round(progress),
      pathM: round(s.distance),
      maxLateralM: round(lateral),
      meanSpeedMps: round(s.distance / dur),
      peakSpeedMps: round(peak),
      maxHorizontalStepM: round(maxStep),
      maxVerticalStepM: round(maxDZ),
      endX: round(s.pos.x),
      endZ: round(s.pos.z),
      startY: round(startY),
      endY: round(s.pos.y),
      verticalChangeM: round(s.pos.y - startY),
      minY: round(minY),
      maxY: round(maxY),
      minClearanceM: round(minScene),
      firstBelow20cmS: round(firstBelow),
      elevationStartM: typeof s.H === 'function' ? round(s.H(x, z)) : null,
      elevationEndM: typeof s.H === 'function' ? round(s.H(s.pos.x, s.pos.z)) : null,
      ascentM: round(s.ascent),
      descentM: round(s.descent),
      crossingCount: s.crossed ?? null,
      contactEvents: s.hits,
      contactSeconds: round(contact * dt),
      firstContactS: round(startTouch),
      minRayM: round(nearest),
      minForwardRayM: round(nearForward),
      maxAbsGradePct: grades.length ? round(Math.max(...grades.map(Math.abs))) : null,
      meanAbsGradePct: grades.length ? round(avg(grades.map(Math.abs))) : null,
      surfaceOrder: surfaces.join(' > '),
      surfaceSamples: JSON.stringify(counts),
      people: s.people.length,
      vehicles: s.traffic.length,
    };
  } finally {
    s.world.free();
  }
}
function compare(Sim, version) {
  const rows = [];
  for (const sc of scenarios)
    for (const mode in labels) {
      const r = run(Sim, version, mode, sc);
      rows.push(r);
      console.log(r.version, r.case, r.mode, r.status, r.progressM, r.seconds, r.contactEvents, r.surfaceOrder);
    }
  return rows;
}
function csv(rows) {
  const keys = Object.keys(rows[0]);
  const esc = (v) => (v == null ? '' : typeof v === 'string' ? '"' + v.replaceAll('"', '""') + '"' : String(v));
  return (
    '\ufeff' +
    keys.join(',') +
    '\r\n' +
    rows.map((r) => keys.map((k) => esc(r[k])).join(',')).join('\r\n') +
    '\r\n'
  );
}
async function baseline() {
  const candidates = [
    process.env.ROAM_V02,
    path.join(root, 'v2site/.sites-checkout/src'),
    path.join(root, '../v2site/.sites-checkout/src'),
  ].filter(Boolean);
  const found = candidates.find((d) => fs.existsSync(path.join(d, 'sim.js')));
  if (!found || flags.has('--cached-v02')) {
    const filename = path.join(dir, 'v02-baseline.json');
    if (!fs.existsSync(filename)) throw Error('Set ROAM_V02 to the v0.2 source directory.');
    console.log('Using saved v0.2 measurements:', filename);
    return JSON.parse(fs.readFileSync(filename, 'utf8'));
  }
  const mod = await import(pathToFileURL(path.resolve(found, 'sim.js')));
  const city = await import(pathToFileURL(path.resolve(found, 'city.js')));
  city.installCity(fs.readFileSync(path.resolve(found, 'citydata/seoul.bin')));
  await mod.init();
  const rows = compare(mod.Sim, 'v0.2');
  write('v02-baseline.json', JSON.stringify(rows, null, 2) + '\n');
  return rows;
}
async function main() {
  fs.mkdirSync(dir, { recursive: true });
  const before = await baseline();
  if (flags.has('--baseline-only')) return;
  const { installCity } = await import('./city.js');
  installCity(read('citydata/seoul.bin'));
  const { Sim, init } = await import('./sim.js');
  await init();
  const after = compare(Sim, 'v0.3');
  if (flags.has('--plaza-only')) return;
  const districts = JSON.parse(read('citydata/districts.json'));
  if (districts.length !== 25) throw Error('Expected 25 district spawns.');
  const local = [];
  for (const d of districts) {
    const cases = [];
    for (const mode in labels) cases.push(run(Sim, 'v0.3', mode, { id: 'district', seconds: 3 }, d));
    local.push(...cases);
    console.log(d.n, ...cases.map((r) => r.mode + ' ' + r.progressM + 'm/' + r.contactEvents));
  }
  write('driving.csv', csv([...before, ...after, ...local]));
  if (!flags.has('--raw')) write('drivecheck.md', report(before, after, districts, local));
  console.log('Wrote', before.length + after.length + local.length, 'runs to reports/driving.csv');
  if ([...after, ...local].some((r) => !r.valid)) process.exitCode = 1;
}
await main();

function report(before, after, districts, local) {
  const reached = (rows) => rows.filter((r) => r.status === 'reached').length;
  const hits = (rows) => rows.reduce((n, r) => n + r.contactEvents, 0);
  const ready = (rows) => rows.filter((r) => r.status === 'moving').length;
  const count = (rows) => rows.filter((r) => r.valid).length;
  const fmt = (x, digits = 2) => (x == null ? '—' : x.toFixed(digits));
  const max = (rows, key) => Math.max(...rows.map((r) => r[key]));
  const min = (rows, key) => Math.min(...rows.map((r) => r[key]));
  const lines = [];
  const para = (s) => lines.push(s, '');
  const table = (keys, rows) => {
    const line = (row) => '| ' + row.join(' | ') + ' |';
    lines.push(line(keys), line(keys.map(() => '---')), ...rows.map(line), '');
  };
  const eastern = after.filter((r) => r.case === 'east');
  const earlier = before.filter((r) => r.case === 'east');
  const newContacts = hits(after),
    oldContacts = hits(before);
  const blocked = local.filter((r) => r.status !== 'moving' || r.contactEvents || r.firstBelow20cmS !== null);
  const steep = local.reduce((a, r) => (r.maxAbsGradePct > a.maxAbsGradePct ? r : a));
  const join = (rows) => rows.map((r) => r.district + ' ' + labels[r.mode]).join(', ');
  para('# 서울 주행 시험 결과');
  para(
    '광화문광장 두 구간에서 동일한 전진 입력을 주었을 때 제한 시간 안에 목표선을 통과한 횟수가 **v0.2 ' +
      reached(before) +
      '/8회에서 v0.3 ' +
      reached(after) +
      '/8회**였습니다. 접촉은 총 ' +
      oldContacts +
      '회와 ' +
      newContacts +
      '회였습니다. 25개 자치구에서는 ' +
      ready(local) +
      '개 조합이 3초 동안 시작 방향으로 1 m 이상 이동했습니다.',
  );
  para('## 광화문광장 두 구간 비교');
  para(
    '동쪽 구간은 (7, −15)에서 동쪽으로 40 m, 북쪽 구간은 (0, −5)에서 북쪽으로 30 m입니다. 출발부터 조향 없이 전진하고 지정한 선에 닿거나 25초가 지나면 멈춥니다. 각 구간과 이동 방식마다 같은 초기 조건에서 한 번씩 실행했습니다. 두 버전에서 차량은 기본 설정을 유지했습니다. ' +
      (before[0].vehicles === after[0].vehicles
        ? '각 구간에 차량 ' + after[0].vehicles + '대가 있었습니다.'
        : '차량 수는 v0.2에서 ' + before[0].vehicles + '대, v0.3에서 ' + after[0].vehicles + '대였습니다.'),
  );
  const time = (r) =>
    r.status === 'reached' ? fmt(r.seconds) + '초' : r.status === 'timeout' ? '시간 초과' : '계산 오류';
  table(
    ['구간', '방식', 'v0.2 전진', 'v0.3 전진', 'v0.2 도달', 'v0.3 도달', '접촉 전 → 후', 'v0.3 최대 경사'],
    after.map((r) => {
      const old = before.find((q) => q.case === r.case && q.mode === r.mode);
      return [
        r.case === 'east' ? '동쪽 40 m' : '북쪽 30 m',
        labels[r.mode],
        fmt(old.progressM) + ' m',
        fmt(r.progressM) + ' m',
        time(old),
        time(r),
        old.contactEvents + ' → ' + r.contactEvents,
        fmt(r.maxAbsGradePct) + '%',
      ];
    }),
  );
  if (!reached(earlier) && reached(eastern) === 4) {
    para(
      '기존 동쪽 경로에는 화단의 서쪽 면이 x=10.771 m에 있었습니다. 이동체가 화단 앞에서 멈춰 전진 거리가 ' +
        fmt(min(earlier, 'progressM')) +
        '~' +
        fmt(max(earlier, 'progressM')) +
        ' m에 그쳤습니다. 변경 후에는 같은 좌표에서 출발한 네 방식 모두 맞은편 목표선을 통과했습니다.',
    );
  }
  para(
    '동쪽 주행 4건 중 ' +
      eastern.filter((r) => r.crossingCount > 0).length +
      '건에서 횡단보도 진입을 기록했습니다. 걷기 기준으로 시작 지면의 근사 표고는 ' +
      fmt(eastern[0].elevationStartM) +
      ' m, 끝점은 ' +
      fmt(eastern[0].elevationEndM) +
      ' m입니다. 차도에 인접한 일부 보도는 도로 위치에서 추정했고, 이 구간의 횡단보도 연결은 시뮬레이션에서 보완했습니다. 현장 횡단 신호와 실제 통행 가능 여부는 검증하지 않았습니다.',
  );
  para('## 자치구별 출발 시험');
  para(
    '자치구당 대표 지점 한 곳을 선택하고 장면이 정한 초기 위치와 방향을 사용했습니다. 네 방식은 각각 새 장면에서 3초간 직진했습니다. 시뮬레이터가 주변 공간을 검사해 출발 위치와 방향을 정하므로 결과는 각 지점의 출발 동작을 평가합니다. 자치구 전체의 자율주행 성공률로 해석할 수 없습니다.',
  );
  table(
    ['방식', '1 m 이상 전진', '평균 전진', '최소', '최대', '접촉 합계', '최대 절대 경사'],
    Object.entries(labels).map(([key, label]) => {
      const group = local.filter((r) => r.mode === key);
      return [
        label,
        ready(group) + ' / ' + group.length,
        fmt(avg(group.map((r) => r.progressM))) + ' m',
        fmt(min(group, 'progressM')) + ' m',
        fmt(max(group, 'progressM')) + ' m',
        hits(group) + '회',
        fmt(max(group, 'maxAbsGradePct')) + '%',
      ];
    }),
  );
  para(
    '거리와 센서값이 유효한 실행은 ' +
      count(local) +
      '/' +
      local.length +
      '회였습니다. 대표 좌표에서 실제 출발 위치까지의 최대 이동은 ' +
      fmt(max(local, 'spawnOffsetM')) +
      ' m입니다. 전진 방향의 최대 절대 경사는 ' +
      steep.district +
      ' ' +
      steep.location +
      ' 부근에서 ' +
      fmt(steep.maxAbsGradePct) +
      '%로 기록됐습니다. 이 경사는 가공한 표면모델에서 계산한 값입니다.',
  );
  if (blocked.length)
    para(
      '출발 1 m 미만, 접촉, 계산 오류 또는 지면 아래 20 cm 초과 기록이 있어 다시 살펴볼 항목은 ' +
        join(blocked) +
        '입니다.',
    );
  else
    para('출발 1 m 미만, 접촉, 계산 오류 또는 이동체 하단이 지면 아래로 20 cm 넘게 들어간 사례는 없었습니다.');
  para('표의 거리는 시작 방향으로 전진한 수평 거리입니다. 표고와 거리 단위는 m입니다.');
  table(
    ['자치구', '대표 지점', '출발 표고', '걷기', '자전거', '로버', '휴머노이드', '접촉 합계'],
    districts.map((d) => {
      const rows = local.filter((r) => r.district === d.n);
      return [
        d.n,
        d.station,
        fmt(rows[0].elevationStartM),
        ...Object.keys(labels).map((k) => fmt(rows.find((r) => r.mode === k).progressM)),
        hits(rows),
      ];
    }),
  );
  para('## 해석과 재현');
  para(
    '모든 시험은 난수 시드 ' +
      seed +
      ', 물리 연산 60 Hz, 수동 전진 명령 step(1, 0, false)로 수행했습니다. 모든 장면에서 보행자를 제거했습니다. ' +
      (max(local, 'vehicles') === 0
        ? '자치구 출발 장면에는 차량이 없습니다.'
        : '자치구 출발 장면마다 최대 ' + max(local, 'vehicles') + '대의 차량이 있었습니다.') +
      ' 자동 경로 탐색과 학습 정책은 사용하지 않았습니다. 휴머노이드는 원통형 충돌체로 이동하며 관절 균형을 평가하지 않습니다.',
  );
  para(
    'driving.csv에 총 ' +
      (before.length + after.length + local.length) +
      '건을 기록했습니다. progressM은 시작 방향으로의 투영 거리, pathM은 시뮬레이터가 누적한 이동 거리입니다. contactEvents는 앱이 계수한 접촉 횟수이며 지속 접촉은 여러 프레임에 걸쳐도 한 번으로 기록될 수 있습니다. minClearanceM은 물리 충돌체 하단과 지면의 최소 수직 차이입니다. 경사와 노면, 가상 거리 센서는 처음과 마지막 및 0.1초 간격으로 확인했습니다. 이전 버전에서 제공하지 않는 값은 비워 두었습니다.',
  );
  para(
    'Node 24 환경에서 각 버전의 의존성을 설치한 뒤 v0.3 소스 폴더에서 실행합니다. v0.2을 별도로 지정하지 않으면 v2site/.sites-checkout/src 또는 ../v2site/.sites-checkout/src를 찾고, 찾지 못하면 동봉한 이전 측정값을 사용합니다.',
  );
  para(
    [
      '```sh',
      'npm ci',
      'node drivecheck.mjs --cached-v02',
      '# 원래 버전도 새로 측정할 경우 다음 줄에서 실제 소스 경로를 지정합니다.',
      'ROAM_V02=/path/to/v02/source node drivecheck.mjs',
      '```',
    ].join('\n'),
  );
  para(
    '다음 시험에서는 같은 횡단 구간에서 차량 출발 시점과 보행자 수를 바꾸고 양방향 주행을 반복하는 것이 좋습니다. 출발 검사에서 경사가 컸던 ' +
      steep.district +
      '에서는 오르막·내리막의 정지 거리와 제동 후 밀림을 따로 측정할 수 있습니다.',
  );
  para('## 자료 출처');
  para(
    '[© OpenStreetMap contributors](https://www.openstreetmap.org/copyright) · [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/) · [Copernicus GLO-30](https://doi.org/10.5270/ESA-c5d3d65)',
  );
  para(demNotice);
  return lines.join('\n');
}
