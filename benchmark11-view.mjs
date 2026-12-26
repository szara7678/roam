// Offline version comparison. node benchmark11-view.mjs reports/v11.csv reports/v11.html
import assert from 'node:assert/strict';
import fs from 'node:fs';
const [src = 'reports/v11.csv', dest = 'out/paired11.html'] = process.argv.slice(2);
const read = (fn) => fs.readFileSync(fn, 'utf8').trim();
const archived = read(new URL('./reports/v10.csv', import.meta.url));
const training = JSON.parse(read(new URL('./reports/v11-training.json', import.meta.url)));
const models = ['P', 'ROAM-BC', 'ROAM-Demo', 'ROAM-DAgger', 'ROAM-RL'];
const courses = {
  plaza: '일반 광장',
  crowd: '보행자 12명',
  crossing: '횡단보도',
  barrier: '방호벽 출현',
  wet: '젖은 노면',
  hill: '남산 오르막',
  loaded: '20 kg 적재',
  indoor: '실내 우회',
};
const [header, ...before] = archived.split(/\r?\n/);
const [newHeader, ...after] = read(src).split(/\r?\n/);
assert.equal(header, newHeader);
assert(after.length > 0 && after.length % 40 === 0);
const index = new Map(before.map((line) => [line.split(',').slice(0, 3).join('/'), line]));
const lines = after.map((line) => {
  const fields = line.split(',');
  const key = fields.slice(0, 3).join('/');
  const a = index.get(key);
  assert(a, 'Missing or duplicate ' + key);
  index.delete(key);
  const old = a.split(',');
  assert.equal(fields.length, old.length);
  assert.deepEqual(old.slice(15), fields.slice(15));
  assert(['timeout', 'success', 'blocked'].includes(fields[3]));
  assert(fields.every((v, i) => [0, 2, 3].includes(i) || /^-?\d*(?:\.\d*)?(?:e[+-]?\d+)?$/i.test(v)));
  return [...fields.slice(0, 3), ...old.slice(3, 15), ...fields.slice(3, 15)].join(',');
});
const cols = header.split(',').slice(3, 15);
const source = [
  ['course', 'seed', 'policy', ...cols.map((c) => c + '_v10'), ...cols.map((c) => c + '_v11')].join(','),
  ...lines,
].join('\n');

const paths = JSON.parse(read(new URL('./reports/v11-paths.json', import.meta.url))).views;
for (const p of paths) {
  const run = (p.version === '1.0' ? before : after).find((l) =>
    l.startsWith('crowd,' + p.seed + ',' + p.policy + ','),
  );
  if (!run) continue;
  const fields = run.split(',');
  assert.deepEqual(
    [p.status, p.seconds, p.contacts, p.metres],
    [fields[3], +fields[4], +fields[5], +fields[7]],
    'Trajectory mismatch',
  );
}
function dashboard(csv, models, courses, paths) {
  const el = (id) => document.getElementById(id);
  const [header, ...lines] = csv.split('\n');
  function item(a, i) {
    const [status, sec, hits, ped, m, error, plans, gap, brakes, wh] = a.slice(i, i + 10);
    return {
      status,
      sec: +sec,
      time: status === 'success' ? +sec : 35,
      hits: +hits,
      ped: +ped,
      m: +m,
      error: +error,
      plans: +plans,
      gap: gap === '' ? null : +gap,
      brakes: +brakes,
      wh: +wh,
      ok: status === 'success',
      clean: status === 'success' && +hits === 0,
    };
  }
  const all = lines.map((line) => {
    const a = line.split(',');
    return { course: a[0], seed: a[1], model: a[2], a: item(a, 3), b: item(a, 15), line };
  });
  const seeds = [...new Set(all.map((r) => r.seed))].sort();
  const choose = (id, v) => (el(id).value = v);
  const current = (id) => el(id).value;
  const count = (n) => n.toLocaleString('ko-KR');
  const digits = (v, d = 2) => (v == null ? '—' : v.toFixed(d));
  const add = (id, pairs) =>
    (el(id).innerHTML += pairs
      .map(([v, name]) => '<option value="' + v + '">' + name + '</option>')
      .join(''));
  add('course', Object.entries(courses));
  add(
    'policy',
    models.map((m) => [m, m]),
  );
  add(
    'seed',
    seeds.map((s) => [s, '#' + s]),
  );
  el('meta').textContent = seeds.length + '개 시드 · ' + count(all.length) + '쌍';
  const mean = (xs, f) => (xs.length ? xs.reduce((s, r) => s + f(r), 0) / xs.length : null);
  const kpi = (title, a, b, unit = '') =>
    '<article><span>' +
    title +
    '</span><strong>' +
    b +
    unit +
    '</strong><small>v1.0 &nbsp;' +
    a +
    unit +
    '</small></article>';
  const diff = (v) => (v === 0 ? '0' : (v > 0 ? '+' : '−') + digits(Math.abs(v)));
  const matches = (id, x) => !current(id) || x === current(id);
  const severity = (x) =>
    x.ped ? '보행자 접촉' : x.hits ? '접촉' : x.ok ? '도착' : x.status === 'blocked' ? '정체' : '시간 초과';
  const conditions = {
    old: (r) => !r.a.clean,
    new: (r) => !r.b.clean,
    ped: (r) => r.a.ped || r.b.ped,
    slower: (r) => r.b.time > r.a.time,
    fast: (r) => r.b.time < r.a.time,
  };
  const size = 12;
  let list = [],
    page = 0;
  function render() {
    const paired = all.filter((r) => matches('course', r.course) && matches('seed', r.seed));
    const scope = paired.filter((r) => matches('policy', r.model));
    const k = (title, fn, u) => kpi(title, fn(scope.map((r) => r.a)), fn(scope.map((r) => r.b)), u);
    el('metrics').innerHTML =
      k('무접촉 도착', (a) => count(a.filter((r) => r.clean).length) + ' / ' + count(a.length)) +
      k('시간 초과', (a) => count(a.filter((r) => r.status === 'timeout').length), '회') +
      k('사람 접촉 시행', (a) => count(a.filter((r) => r.ped).length), '회') +
      k('평균 시간', (a) => digits(mean(a, (r) => r.time)), '초');
    const metric = current('metric');
    const read = (r) => r[metric];
    const rows = models.map((model) => {
      const items = paired.filter((r) => r.model === model);
      return {
        model,
        a: mean(items, (r) => read(r.a)),
        b: mean(items, (r) => read(r.b)),
        clean: items.filter((r) => r.b.clean).length,
        total: items.length,
      };
    });
    const max = Math.max(0.00001, ...rows.flatMap((r) => [r.a, r.b]));
    const precision = metric === 'wh' ? 4 : 2;
    const bar = (v, c) => '<i class="' + c + '" style="width:' + (100 * v) / max + '%"></i>';
    el('bars').innerHTML = rows
      .map(
        (r) =>
          '<button data-key="' +
          r.model +
          '" aria-pressed="' +
          (current('policy') === r.model) +
          '"><b>' +
          r.model +
          '</b>' +
          '<span class="bar">' +
          bar(r.a, 'old') +
          bar(r.b, 'new') +
          '</span><span>' +
          digits(r.a, precision) +
          '</span><strong>' +
          digits(r.b, precision) +
          '</strong><span>' +
          r.clean +
          ' / ' +
          r.total +
          '</span></button>',
      )
      .join('');
    const vals = scope.filter((r) => r.course === 'crowd');
    const summary = (xs) => xs.filter((r) => r.b.time < r.a.time).length;
    el('scatterTitle').textContent = '보행자 구간 · ' + vals.length + '회';
    el('scatter').hidden = !vals.length;
    el('plotNote').textContent = vals.length
      ? '대각선 아래 ' + summary(vals) + '회가 더 빨랐습니다. 점을 누르면 해당 조건을 조회합니다.'
      : '보행자 구간을 선택하면 같은 조건의 주행 시간을 볼 수 있습니다.';
    // Keep equal axis scales. One plotted point represents one matched run.
    const px = (n) => 36 + 6 * n,
      py = (n) => 228 - 6 * n;
    const labels = [0, 10, 20, 30, 35]
      .map(
        (n) =>
          '<text x="' +
          px(n) +
          '" y="244" text-anchor="middle">' +
          n +
          '</text><text x="29" y="' +
          (py(n) + 4) +
          '" text-anchor="end">' +
          n +
          '</text>',
      )
      .join('');
    const marks = vals
      .map(
        (r) =>
          '<circle data-model="' +
          r.model +
          '" data-seed="' +
          r.seed +
          '" cx="' +
          px(r.a.time) +
          '" cy="' +
          py(r.b.time) +
          '" r="' +
          (!r.a.clean || !r.b.clean ? 4 : 2.7) +
          '" fill="' +
          (!r.a.clean || !r.b.clean ? '#ce6619' : '#137f70') +
          '"><title>' +
          r.model +
          ' · ' +
          r.seed +
          ' · ' +
          r.a.time +
          ' → ' +
          r.b.time +
          '초</title></circle>',
      )
      .join('');
    el('plot').innerHTML = labels + marks;
    const filter = current('outcome');
    list = scope.filter(conditions[filter] || (() => true));
    el('detail').textContent = current('policy') || '전체 정책';
    page = 0;
    drawTable();
  }
  function drawTable() {
    const pages = Math.max(1, Math.ceil(list.length / size));
    page = Math.min(pages - 1, Math.max(0, page));
    el('pages').textContent = page + 1 + ' / ' + pages + ' 쪽 · ' + count(list.length) + '회';
    el('prev').disabled = page === 0;
    el('next').disabled = page === pages - 1;
    el('download').disabled = !list.length;
    const tag = (x) => '<span class="tag ' + (x.clean ? '' : 'warn') + '">' + severity(x) + '</span>';
    const compare = (r, key, d) => digits(r.a[key], d) + ' → ' + digits(r.b[key], d);
    el('body').innerHTML =
      list
        .slice(page * size, (page + 1) * size)
        .map(
          (r) =>
            '<tr><td><button class="link" data-seed="' +
            r.seed +
            '" data-course="' +
            r.course +
            '">' +
            courses[r.course] +
            ' · ' +
            r.seed +
            '</button></td><td>' +
            r.model +
            '</td><td>' +
            tag(r.a) +
            '</td><td>' +
            tag(r.b) +
            '</td><td>' +
            compare(r, 'time', 1) +
            '</td><td>' +
            diff(+(r.b.time - r.a.time).toFixed(2)) +
            '</td><td>' +
            compare(r, 'm', 1) +
            '</td><td>' +
            compare(r, 'gap', 3) +
            '</td><td>' +
            compare(r, 'wh', 4) +
            '</td></tr>',
        )
        .join('') || '<tr><td colspan="9">이 조건에 맞는 기록이 없습니다.</td></tr>';
  }
  const reset = () => {
    for (const id of ['course', 'policy', 'seed', 'outcome']) choose(id, '');
    choose('metric', 'time');
  };
  el('reset').onclick = () => {
    reset();
    render();
  };
  el('crowd').onclick = () => {
    reset();
    choose('course', 'crowd');
    render();
  };
  el('historical').onclick = () => {
    reset();
    choose('course', 'crowd');
    choose('outcome', 'old');
    render();
    el('records').scrollIntoView({ block: 'start' });
  };
  el('plot').onclick = (e) => {
    const t = e.target.closest('[data-seed]');
    if (!t) return;
    choose('course', 'crowd');
    choose('seed', t.dataset.seed);
    choose('policy', t.dataset.model);
    choose('outcome', '');
    render();
  };
  el('bars').onclick = (e) => {
    const t = e.target.closest('[data-key]');
    if (!t) return;
    choose('policy', current('policy') === t.dataset.key ? '' : t.dataset.key);
    render();
  };
  el('body').onclick = (e) => {
    const t = e.target.closest('[data-seed]');
    if (!t) return;
    choose('course', t.dataset.course);
    choose('seed', t.dataset.seed);
    choose('policy', '');
    choose('outcome', '');
    render();
  };
  for (const id of ['course', 'policy', 'seed', 'metric', 'outcome']) el(id).onchange = render;
  el('prev').onclick = () => {
    page--;
    drawTable();
  };
  el('next').onclick = () => {
    page++;
    drawTable();
  };
  el('download').onclick = () => {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(
      new Blob([[header, ...list.map((r) => r.line)].join('\n') + '\n'], { type: 'text/csv;charset=utf-8' }),
    );
    link.download = 'ROAM-v10-v11-' + list.length + '.csv';
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 2000);
  };
  // The two replay panels use independent clocks clamped to each episode's
  // final frame, identical scales, and logged positions only (10 Hz).
  function drawPaths(reset = false) {
    const data = paths.filter((p) => p.seed === Number(current('example')));
    const maxTick = Math.max(...data.map((p) => p.frames.length - 1));
    const cursor = el('cursor');
    cursor.max = String(maxTick);
    if (reset) cursor.value = data[0].contacts ? '239' : String(maxTick);
    const tick = Number(cursor.value);
    el('moment').textContent = (tick / 10).toFixed(1) + '초 / ' + (maxTick / 10).toFixed(1) + '초';
    const xs = data.flatMap((p) => [p.goal[0], ...p.frames.map((f) => f[1])]);
    const zs = data.flatMap((p) => [p.goal[1], ...p.frames.map((f) => f[2])]);
    const span = (arr) => Math.max(...arr) - Math.min(...arr);
    const scale = Math.min(390 / (span(xs) + 5), 232 / (span(zs) + 4.5));
    const mid = (a) => (Math.max(...a) + Math.min(...a)) / 2;
    const cx = mid(xs),
      cz = mid(zs);
    const x = (v) => +(207 + (v - cx) * scale).toFixed(2),
      z = (v) => +(127 + (v - cz) * scale).toFixed(2);
    const circle = (a, b, r, color) =>
      '<circle cx="' + x(a) + '" cy="' + z(b) + '" r="' + r * scale + '" fill="' + color + '"/>';
    const line = (frames, color, width) =>
      '<polyline fill="none" stroke="' +
      color +
      '" stroke-width="' +
      width +
      '" stroke-linejoin="round" points="' +
      frames.map((f) => x(f[1]) + ',' + z(f[2])).join(' ') +
      '"/>';
    el('paths').innerHTML = data
      .map((p) => {
        const i = Math.min(tick, p.frames.length - 1),
          f = p.frames[i],
          done = i === p.frames.length - 1;
        const goal = p.goal;
        const color = f[5] ? '#ce5b19' : p.version === '1.0' ? '#4c6d8c' : '#0b7b66';
        const contacts = f[5] ? ' · 접촉 기록' : '';
        const status = done ? (p.status === 'success' ? '도착' : '시간 초과') : '주행 중';
        const start = p.frames[0];
        let people = '';
        for (let k = 6; k < f.length; k += 2) people += circle(f[k], f[k + 1], 0.32, '#7b8891');
        const endpoint =
          circle(goal[0], goal[1], 0.55, '#f6bb4b') +
          '<text x="' +
          x(goal[0]) +
          '" y="' +
          (z(goal[1]) - 10) +
          '" text-anchor="middle">목표</text>';
        const origin =
          '<text x="' + x(start[1]) + '" y="' + (z(start[2]) + 17) + '" text-anchor="middle">출발</text>';
        const path = line(p.frames, '#c7d7da', 1.8) + line(p.frames.slice(0, i + 1), color, 3);
        const robot = circle(f[1], f[2], p.radius, color) + circle(f[1], f[2], 0.18, '#fff');
        const ruler =
          '<path stroke="#435f6c" stroke-width="1.3" d="M12 238v4h' +
          5 * scale +
          'v-4" fill="none"/><text x="12" y="234">5 m</text>';
        return (
          '<div><div class="row"><b>v' +
          p.version +
          ' · ' +
          p.metres.toFixed(2) +
          ' m / ' +
          p.seconds.toFixed(1) +
          '초</b><span>' +
          status +
          contacts +
          '</span></div>' +
          '<svg viewBox="0 0 414 254" role="img" aria-label="v' +
          p.version +
          ' 주행 경로">' +
          ruler +
          path +
          endpoint +
          origin +
          people +
          robot +
          '</svg>' +
          '<small>' +
          f[0].toFixed(1) +
          '초 · 속력 ' +
          Math.abs(f[3]).toFixed(2) +
          ' m/s · 사람과 최소 간격 ' +
          f[4].toFixed(3) +
          ' m</small></div>'
        );
      })
      .join('');
  }
  el('example').onchange = () => drawPaths(true);
  el('cursor').oninput = () => drawPaths();
  choose('example', '10111');
  drawPaths(true);
  render();
}
const html = `<!doctype html>
<html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>ROAM · AntBot v1.0 / v1.1</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#f3f5f5;color:#183448;font:14px/1.55 "Pretendard","Noto Sans KR",Arial,sans-serif;word-break:keep-all;font-variant-numeric:tabular-nums}
header{background:#102c39;color:#fff;border-top:4px solid #5ae2bc;padding:25px 0}
main,.frame{max-width:1230px;margin:auto;padding:0 24px}main{padding-bottom:36px}.row,.controls,.tags{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}
header .row{color:#9ee0cc;font-size:12px;letter-spacing:.04em;font-weight:650}
h1{font-size:clamp(23px,3.5vw,34px);letter-spacing:-.04em;margin:15px 0 2px;line-height:1.25}
p{margin:6px 0;color:#536e7a;font-size:13px}header p{color:#c5d9e4}
h2{font-size:18px;letter-spacing:-.03em;margin:0}
.controls{justify-content:flex-start;margin:18px 0;align-items:flex-end}
label{display:flex;flex-direction:column;gap:3px;font-size:12px;color:#49606e;font-weight:bold}
select,button{cursor:pointer;background:#fff;border:1px solid #c9d4d9;border-radius:7px;color:#19394a;min-height:38px;padding:5px 12px;font:inherit;font-size:14px}
.controls select{min-width:130px}button:hover{background:#e5f4f1}button:disabled{opacity:.5;cursor:default}
button:focus-visible,select:focus-visible{outline:3px solid #16ae97}
#crowd{margin-left:auto}.primary{background:#0a6559;color:white;border-color:#0a6559}.primary:hover{background:#08463e}
#metrics{display:grid;grid-template-columns:repeat(4,1fr);gap:12px}
article,.panel{background:#fff;border:1px solid #dce4e7;border-radius:12px;padding:19px 21px}
article{display:grid;gap:4px}article span,small{color:#506a78}
article strong{font-size:clamp(21px,2vw,29px);letter-spacing:-.03em}
.split{margin:16px 0;display:grid;grid-template-columns:minmax(0,1.95fr) minmax(0,1fr);gap:15px;align-items:stretch}
.split .panel{min-width:0}.cols,#bars button{width:100%;display:grid;grid-template-columns:110px 1fr 76px 76px 77px;align-items:center;gap:8px;text-align:right;padding:12px 8px;border:none;border-bottom:1px solid #ecf0f1}
.cols{font-size:12px;color:#56707c;padding-top:18px;padding-bottom:6px}.cols span:first-child,#bars b{text-align:left}
#bars button{min-height:48px}#bars button[aria-pressed=true]{background:#eaf8f3}#bars strong{color:#087663}.bar{display:grid;gap:3px}.bar i{display:block;height:7px;border-radius:2px}
.old{background:#96aab8}.new{background:#178370}.keys{display:flex;gap:15px;color:#455e6f;font-size:12px;margin-top:12px}.keys i{display:inline-block;width:11px;height:8px;border-radius:2px;margin-right:4px}
#scatter{max-width:315px;width:100%;display:block;margin:0 auto}#scatter[hidden]{display:none}
#plot circle{opacity:.55;cursor:pointer}#plot circle:hover{opacity:1;stroke:#102c39;stroke-width:1.5px}svg text{fill:#536875;font-size:10px}
.table{overflow-x:auto;margin:12px 0}table{min-width:960px;width:100%;font-size:13px;text-align:right;border-collapse:collapse}
th,td{padding:9px;border-bottom:1px solid #e4ebef;white-space:nowrap}th{background:#f4f7f8;color:#456071;font-size:12px}td:nth-child(-n+4),th:nth-child(-n+4){text-align:left}
.link{border:0;font-size:13px;text-decoration:underline;text-underline-offset:3px;background:none;color:#126c61;padding:0;min-height:24px}
.tag,#detail{display:inline-block;font-size:12px;border-radius:6px;background:#e6f6ef;color:#0b654f;padding:3px 8px}.tag.warn{background:#ffeedf;color:#923c0d}
details{margin:20px 0}summary{font-weight:650;cursor:pointer}footer{color:#526d78;font-size:12px}
@media(max-width:1000px){.split{grid-template-columns:1fr}#crowd{margin-left:0}.split .panel:nth-child(2){display:grid;grid-template-columns:1fr 1fr;align-items:center}#scatter{grid-row:1/3;grid-column:1/2}.split .panel:nth-child(2) h2,.split .panel:nth-child(2) p{grid-column:2}}
@media(max-width:760px){#metrics{grid-template-columns:repeat(2,1fr)}main,.frame{padding-left:14px;padding-right:14px}article,.panel{padding:14px}.controls label{flex:1 1 44%}.controls select{min-width:0}.controls button{flex:1 1 auto}.split .panel:nth-child(2){display:block}.cols,#bars button{font-size:12px;grid-template-columns:95px 1fr 58px 58px 65px;gap:5px;padding:9px 4px}}
@media(max-width:560px){.cols,#bars button{grid-template-columns:1fr 58px 58px 65px}.bar{grid-column:1/5;grid-row:2;gap:2px}.bar i{height:5px}.cols span:nth-child(2){display:none}article{padding:12px}article span{font-size:12px}article strong{font-size:19px}.tags select{max-width:100%;flex:1}.table{margin-right:-12px}}
.replay{margin-bottom:16px}#paths{display:grid;grid-template-columns:1fr 1fr;gap:16px;margin:12px 0}#paths>div{background:#f2f7f7;border-radius:8px;padding:12px}#paths svg{width:100%;max-height:286px;display:block}
#paths .row{font-size:13px}#cursor{flex:1;accent-color:#117e6c;height:30px;cursor:pointer}#moment{min-width:102px;text-align:right;font-weight:bold}
@media(max-width:640px){#paths{grid-template-columns:1fr;gap:8px}#paths svg{max-height:186px}#example{width:100%}}
</style>
<header><div class="frame"><div class="row"><span>ROAM &nbsp; / &nbsp; ANTBOT &nbsp; / &nbsp; v1.1</span><span id="meta"></span></div>
<h1>같은 출발점에서 본 주행 정책의 변화</h1><p>광화문 · 남산 · 물류 실습장 &nbsp; / &nbsp; v1.0에서 v1.1까지 같은 조건으로 비교했습니다.</p></div></header>
<main>
<div class="controls"><label>시험 코스<select id="course"><option value="">전체 코스</option></select></label>
<label>시작 조건<select id="seed"><option value="">전체 시드</option></select></label>
<label>상세 조회 정책<select id="policy"><option value="">전체 정책</option></select></label>
<button id="crowd" class="primary">보행자 구간</button><button id="historical">이전 실패·접촉 보기</button><button id="reset">초기화</button></div>
<div id="metrics" aria-live="polite"></div>
<div class="split">
<section class="panel"><div class="row"><h2>정책별 평균과 무접촉 도착</h2>
<select id="metric" aria-label="막대 지표"><option value="time">실패 포함 시간 (초)</option><option value="m">주행 거리 (m)</option><option value="wh">추정 에너지 (Wh)</option><option value="brakes">급감속 진입 횟수</option></select></div>
<div class="cols"><span>정책</span><span></span><span>v1.0</span><span>v1.1</span><span>v1.1 도착¹</span></div>
<div id="bars"></div><div class="keys"><span><i class="old"></i>v1.0</span><span><i class="new"></i>v1.1</span><span>¹ 무접촉 도착 / 전체</span></div>
<p>막대를 눌러 위 집계와 세부 기록의 정책을 선택하세요. 막대는 0에서 시작하고 다섯 정책의 최댓값을 기준으로 합니다.</p>
</section>
<section class="panel"><h2 id="scatterTitle"></h2>
<svg id="scatter" viewBox="0 0 280 272" role="img" aria-label="가로축은 v1.0, 세로축은 v1.1 주행 시간입니다">
<path d="M36 18V228H246" fill="none" stroke="#617681"/><path d="M36 228L246 18" stroke="#a2b4bd" stroke-dasharray="3 3"/>
<g id="plot"></g><text x="140" y="264" text-anchor="middle">v1.0 (초)</text><text transform="translate(11 122) rotate(-90)" text-anchor="middle">v1.1 (초)</text></svg>
<p id="plotNote"></p><p>주황색 점은 한 버전 이상에서 실패 또는 접촉이 있었던 시행입니다.</p></section>
</div>
<section class="panel replay">
<div class="row"><h2>이전 문제 구간의 주행 궤적</h2><select id="example" aria-label="재현할 시행">
<option value="10111">보행자 접촉 · DAgger #10111</option><option value="10177">시간 초과 · BC #10177</option></select></div>
<p>이 두 예시는 위 필터와 독립적입니다. 아래 시간을 움직여 같은 시점의 차체와 보행자를 비교하세요. 회색 점은 보행자, 옅은 선은 남은 경로입니다. 먼저 종료한 주행은 마지막 위치에 멈춥니다.</p>
<div id="paths"></div><div class="row"><input type="range" aria-label="재현 시각" min="0" step="1" id="cursor"><output id="moment" for="cursor"></output></div>
<p>두 그림은 같은 축척으로 0.1초마다 기록한 위치를 표시합니다. 표시 범위를 벗어난 보행자는 보이지 않습니다. 사람과의 간격은 해당 시점에 가장 가까운 사람을 기준으로 합니다.</p>
</section>
<section class="panel" id="records"><div class="row"><div class="tags"><h2>시행별 기록</h2><span id="detail"></span></div>
<div class="tags"><select id="outcome" aria-label="시행별 기록 필터"><option value="">모든 결과</option><option value="old">v1.0 실패 또는 접촉</option><option value="new">v1.1 실패 또는 접촉</option><option value="ped">사람과 접촉</option><option value="slower">v1.1에서 느려짐</option><option value="fast">v1.1에서 빨라짐</option></select>
<button id="download" class="primary">CSV 저장</button></div></div>
<p>표의 값은 v1.0 → v1.1 순서입니다. 코스와 시드를 누르면 같은 조건의 다섯 정책을 볼 수 있습니다. 이 표의 필터는 위 집계에 영향을 주지 않습니다.</p>
<div class="table"><table><thead><tr><th>코스 · 시드</th><th>정책</th><th>v1.0</th><th>v1.1</th><th>시간 (초)</th><th>증감 (초)</th><th>거리 (m)</th><th>사람과 최소 간격 (m)</th><th>에너지 (Wh)</th></tr></thead><tbody id="body"></tbody></table></div>
<footer class="row"><span id="pages"></span><div><button id="prev">이전</button> <button id="next">다음</button></div></footer>
</section>
<details open><summary>측정 기준과 해석 범위</summary>
<p>목표까지 0.25 m 이내에서 속도가 0.05 m/s 이하가 되면 도착으로 기록합니다. 실패는 35초로 계산하며 접촉과 도착은 별도로 셉니다. 최소 간격은 보행자와 로봇의 수평 충돌 반지름을 뺀 거리입니다. 접촉은 물리 엔진에서 판정합니다.</p>
<p>공통 제어기는 보행자를 고정 장애물로 처리하던 재탐색을 바꾸고, 측면 라이다 관측과 감속 한계를 반영합니다. 실험은 물성과 제어기를 함께 바꾼 시스템 비교입니다. 시각 인식과 실기체 안전을 검증하지 않습니다.</p>
<p>P는 비례 제어이며 BC와 Demo는 기존 모방학습 정책입니다. DAgger는 교사 명령 ${training.dagger.at(-1).total.toLocaleString('ko-KR')}개로 재학습했습니다. RL은 이 모델에서 출발해 ${training.rl.flatMap((g) => g.trials.flatMap((t) => t.episodes)).length}회 주행의 보상으로 출력 계수를 탐색했습니다.</p>
</details>
<footer class="row"><span>ROAM v1.1 · 60 Hz 물리 계산 · 10 Hz 제어</span><span>지도 © OpenStreetMap contributors</span></footer>
</main>
<script>(${dashboard.toString()})(${JSON.stringify(source)},${JSON.stringify(models)},${JSON.stringify(courses)},${JSON.stringify(paths).replaceAll('<', '\\u003c')})</script></html>`;
fs.writeFileSync(dest, html, { flag: 'wx' });
