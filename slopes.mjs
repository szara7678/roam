// Reproduce the same 40 m projection test in both directions on Namsan
// and at the eastbound plaza crossing. No autoplay, steering or boost.
import fs from 'node:fs';
import { installCity } from './city.js';
import { init, Sim } from './sim.js';
import { demNotice } from './elevation/attribution.js';
const url = (p) => new URL(p, import.meta.url);
const seed = 890,
  distance = 40,
  timeout = 25;
const names = { walk: '걷기', bike: '자전거', rover: '로버', humanoid: '휴머노이드' };
const hill = { x: 435.4, z: 2069.4, yaw: -1.97270715424 };
const goal = ({ x, z, yaw }) => ({ x: x - distance * Math.sin(yaw), z: z - distance * Math.cos(yaw) });
const summit = goal(hill);
const routes = {
  reference: { title: '광화문 동쪽', x: 7, z: -15, yaw: -Math.PI / 2 },
  uphill: { title: '남산 오르막', ...hill },
  downhill: { title: '남산 내리막', ...summit, yaw: hill.yaw + Math.PI },
};
const round = (n, d = 5) => (Number.isFinite(n) ? Number(n.toFixed(d)) : null);
const fmt = (n, d = 2) => (n === null ? '—' : Number(n).toFixed(d));
const signed = (n) => (n > 0 ? '+' : '') + fmt(n);
function run(key, mode) {
  const { x, z, yaw } = routes[key],
    gx = -Math.sin(yaw),
    gz = -Math.cos(yaw);
  const target = goal(routes[key]);
  // Keep the same patch for the two directions and rotate the control axis.
  const center = key === 'reference' ? null : { x: hill.x, z: hill.z };
  const s = new Sim('seoul', seed, center);
  try {
    s.crowd(0);
    s.spawn(mode, x, z, yaw);
    const start = s.sample(),
      surface = [],
      begin = s.H(x, z);
    let reached = false,
      progress = 0,
      maxDeviation = 0,
      gradeAcc = 0,
      minGrade = Infinity,
      maxGrade = -Infinity;
    let minGap = Infinity,
      peakSpeed = 0,
      firstContact = null,
      ncontact = 0,
      minY = begin,
      maxY = begin;
    function sampleSurface() {
      const v = s.nav.surface(s.pos);
      if (v !== surface.at(-1)) surface.push(v);
    }
    sampleSurface();
    const dt = s.world.timestep;
    const ticks = Math.round(timeout / dt);
    for (let i = 0; i < ticks; i++) {
      s.step(1, 0, false);
      const p = s.pos,
        h = s.H(p.x, p.z),
        grade = 100 * s.scene.grade(p.x, p.z, p.yaw);
      progress = (p.x - x) * gx + (p.z - z) * gz;
      const sideways = (p.x - x) * gz - (p.z - z) * gx;
      if (![h, grade, progress, sideways, s.distance].every(Number.isFinite))
        throw Error('Invalid motion state');
      maxDeviation = Math.max(maxDeviation, Math.abs(sideways));
      minGap = Math.min(minGap, s.body.translation().y - s.height / 2 - h);
      peakSpeed = Math.max(peakSpeed, s.speed);
      minY = Math.min(minY, h);
      maxY = Math.max(maxY, h);
      minGrade = Math.min(minGrade, grade);
      maxGrade = Math.max(maxGrade, grade);
      gradeAcc += grade;
      if (s.touch) {
        firstContact ??= s.t;
        ncontact++;
      }
      sampleSurface();
      if (progress >= distance) {
        reached = true;
        break;
      }
    }
    const end = s.sample(),
      finish = s.H(s.pos.x, s.pos.z);
    return {
      route: key,
      mode,
      seed,
      people: s.people.length,
      vehicles: s.traffic.length,
      status: reached ? 'reached' : 'timeout',
      targetM: distance,
      seconds: round(s.t),
      frames: s.frame,
      startX: round(x, 9),
      startZ: round(z, 9),
      yawRad: round(yaw, 12),
      goalX: round(target.x, 9),
      goalZ: round(target.z, 9),
      endX: end.x,
      endZ: end.z,
      forwardM: round(progress),
      pathM: round(s.distance),
      maxLateralM: round(maxDeviation),
      meanForwardMps: round(progress / s.t),
      peakHorizontalMps: round(peakSpeed),
      startElevationM: round(begin),
      endElevationM: round(finish),
      netRiseM: round(finish - begin),
      minElevationM: round(minY),
      maxElevationM: round(maxY),
      ascentM: round(s.ascent),
      descentM: round(s.descent),
      startGradePct: start.gradePct,
      endGradePct: end.gradePct,
      netGradePct: progress > 0.01 ? round(((finish - begin) * 100) / progress) : null,
      timeMeanGradePct: round(gradeAcc / s.frame),
      minGradePct: round(Math.min(minGrade, start.gradePct)),
      maxGradePct: round(Math.max(maxGrade, start.gradePct)),
      peakAbsGradePct: round(Math.max(s.maxGrade, Math.abs(end.gradePct))),
      minClearanceM: round(minGap),
      contacts: s.hits,
      contactSeconds: round(ncontact * dt),
      firstContactS: round(firstContact),
      crossings: s.crossed,
      surfaceSequence: surface.join(' > '),
    };
  } finally {
    s.world.free();
  }
}
function markdown(rows) {
  const out = [],
    paragraph = (s) => out.push(s, '');
  const table = (heads, body) => {
    const row = (cols) => '| ' + cols.join(' | ') + ' |';
    out.push(row(heads), row(heads.map(() => '---')), ...body.map(row), '');
  };
  const find = (mode, key) => rows.find((r) => r.mode === mode && r.route === key);
  const pass = rows.filter((r) => r.status === 'reached').length;
  const hits = rows.reduce((n, r) => n + r.contacts, 0);
  const elapsed = (r) => (r.status === 'reached' ? fmt(r.seconds) + '초' : '시간 초과');
  const change = (r, b) =>
    r.status === 'reached' && b.status === 'reached' ? signed((r.frames / b.frames - 1) * 100) + '%' : '—';
  const start = find('walk', 'uphill').startElevationM,
    finish = find('walk', 'downhill').startElevationM;
  paragraph('# 40 m 직진 시험 · 남산 경사와 광화문 횡단 구간');
  paragraph(
    '남산 구간은 수평 거리 40 m에서 지면 표고가 ' +
      fmt(start) +
      ' m에서 ' +
      fmt(finish) +
      ' m로 ' +
      fmt(finish - start) +
      ' m 높아집니다. 두 지점을 잇는 평균 경사는 ' +
      fmt(((finish - start) / distance) * 100) +
      '%입니다. 같은 선을 오르막과 내리막으로 각각 주행하고 광화문광장 동쪽 횡단 구간과 비교했습니다.',
  );
  paragraph('## 주행 시간');
  table(
    ['방식', '광화문', '남산 오르막', '광화문 대비', '남산 내리막', '광화문 대비'],
    Object.entries(names).map(([id, label]) => {
      const b = find(id, 'reference'),
        up = find(id, 'uphill'),
        down = find(id, 'downhill');
      return [label, elapsed(b), elapsed(up), change(up, b), elapsed(down), change(down, b)];
    }),
  );
  paragraph(
    '12회 중 ' +
      pass +
      '회가 목표선을 통과했습니다. 지면을 제외한 접촉은 총 ' +
      hits +
      '회였습니다. 증감률은 같은 이동 방식의 광화문 주행 시간을 기준으로 계산했습니다. 양수는 더 오래 걸린 경우입니다.',
  );
  paragraph('## 주행별 기록');
  table(
    [
      '구간',
      '방식',
      '전진 거리',
      '출발 표고',
      '도착 표고',
      '순고도차',
      '평균 경사',
      '최대 절대 경사',
      '접촉',
    ],
    rows.map((r) => [
      routes[r.route].title,
      names[r.mode],
      fmt(r.forwardM) + ' m',
      fmt(r.startElevationM) + ' m',
      fmt(r.endElevationM) + ' m',
      signed(r.netRiseM) + ' m',
      r.netGradePct === null ? '—' : signed(r.netGradePct) + '%',
      fmt(r.peakAbsGradePct) + '%',
      r.contacts + '회',
    ]),
  );
  paragraph(
    '평균 경사는 실제 순고도차를 시작 방향의 수평 전진 거리로 나눠 계산했습니다. 최대 절대 경사는 진행 방향 앞뒤 1.5 m의 표고 차이를 이용한 국소 경사 중 절댓값이 가장 큰 값입니다. 표고는 이동체 중심이 아닌 지면을 기준으로 측정했습니다.',
  );
  paragraph('## 조건과 해석');
  paragraph(
    '앱 좌표의 x축은 동쪽, z축은 남쪽입니다. 남산 오르막은 (' +
      fmt(hill.x, 4) +
      ', ' +
      fmt(hill.z, 4) +
      ')에서 yaw ' +
      fmt(hill.yaw, 11) +
      ' rad로 출발했습니다. 내리막은 이론상 40 m 뒤의 지점 (' +
      fmt(summit.x, 4) +
      ', ' +
      fmt(summit.z, 4) +
      ')에서 방향을 π rad 돌려 전진했습니다. 이 방법으로 첫 주행의 미세한 횡방향 편차나 목표선 초과가 복귀 주행에 영향을 주지 않게 했습니다.',
  );
  paragraph(
    '광화문 기준 구간은 (7, −15)에서 동쪽으로 갑니다. 걷기 기준 경사는 ' +
      signed(find('walk', 'reference').netGradePct) +
      '%로 약한 내리막입니다. 보행자를 모두 제거했고 광화문에는 기본 차량 ' +
      find('walk', 'reference').vehicles +
      '대를 유지했습니다. 남산 장면에는 차량이 없습니다.',
  );
  paragraph(
    '난수 시드 ' +
      seed +
      ', 물리 연산 60 Hz, 전진 입력 1, 조향 0, 가속 버튼 해제 조건으로 조합마다 한 번씩 실행했습니다. 시작 방향으로 40 m를 통과한 첫 프레임 또는 ' +
      timeout +
      '초에 멈췄습니다. 마지막 한 프레임의 이동량만큼 목표 거리를 초과할 수 있습니다.',
  );
  paragraph(
    '이동 방식별 속도는 진행 방향의 경사에 따라 앱이 조절합니다. 원통형 충돌체와 근사 표고를 사용하므로 실제 타이어 접지력, 모터 토크, 휴머노이드 보행 균형이나 장비의 등판 한계를 판단하는 데 사용할 수 없습니다. 자동 경로 탐색과 학습 정책은 끄고 직진 입력만 사용했습니다.',
  );
  paragraph(
    '프로젝트 루트에서 node slopes.mjs를 실행하면 reports/slopes.csv와 이 문서를 다시 만듭니다. CSV에는 실제 이동 경로 길이와 전진 거리, 시작점과 끝점 좌표, 고도·경사 범위, 이동 속도, 접촉 시간과 노면 순서가 들어 있습니다.',
  );
  paragraph(
    '[© OpenStreetMap contributors](https://www.openstreetmap.org/copyright) · [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/) · [Copernicus GLO-30](https://doi.org/10.5270/ESA-c5d3d65)',
  );
  paragraph(demNotice);
  return out.join('\n');
}

installCity(fs.readFileSync(url('./citydata/seoul.bin')));
await init();
const rows = [];
for (const key of Object.keys(routes))
  for (const mode of Object.keys(names)) {
    const r = run(key, mode);
    rows.push(r);
    console.log(
      key,
      mode,
      r.status,
      r.seconds,
      r.forwardM,
      r.netRiseM,
      r.netGradePct,
      r.contacts,
      r.surfaceSequence,
    );
  }
const keys = Object.keys(rows[0]);
const csvField = (v) =>
  v == null ? '' : typeof v === 'string' ? '"' + v.replaceAll('"', '""') + '"' : String(v);
const csv =
  '\ufeff' +
  keys.join(',') +
  '\r\n' +
  rows.map((r) => keys.map((k) => csvField(r[k])).join(',')).join('\r\n') +
  '\r\n';
fs.mkdirSync(url('./reports/'), { recursive: true });
fs.writeFileSync(url('./reports/slopes.csv'), csv);
fs.writeFileSync(url('./reports/slopes.md'), markdown(rows));
