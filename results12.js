import { loadCity } from './city.js';
import { areas12, cases12, policies12 } from './policy/scenarios12.js';
import {
  trace12,
  atTime,
  drawRoute,
  drawSensor,
  areaNames,
  caseNames,
  statusNames,
} from './telemetry12.js';

const $ = (id) => document.getElementById(id);
const [header, ...lines] = $('csv').textContent.trim().split('\n'),
  names = header.split(',');
const data = lines.map((line) => {
  const vals = line.split(',');
  return Object.fromEntries(names.map((key, i) => [key, vals[i]]));
});
const query = new URLSearchParams(location.search);
const controls = ['area', 'course', 'seed', 'policy'];
function choices(id, opts, labels, def) {
  for (const k of opts) $(id).add(new Option(labels?.[k] || String(k), String(k)));
  $(id).value = opts.map(String).includes(query.get(id)) ? query.get(id) : def || opts[0];
}
choices('area', areas12, areaNames);
choices('course', cases12, caseNames, 'crowd60');
choices(
  'seed',
  Array.from({ length: 100 }, (_, i) => i + 12100),
);
choices('policy', policies12, null, 'ROAM-Fusion');
const params = () => Object.fromEntries(controls.map((k) => [k, $(k).value]));
let trace,
  k = 0,
  playing = false,
  t = 0,
  last = 0,
  subset;
function table() {
  const { area, course, policy } = params(),
    scope = $('scope').value;
  subset = data.filter(
    (r) =>
      scope === 'all' ||
      (scope === 'held'
        ? r.area !== 'gwanghwamun'
        : r.area === area && (scope === 'city' || r.course === course)),
  );
  $('rows').innerHTML = policies12
    .map((p) => {
      const a = subset.filter((r) => r.policy === p);
      const done = a.filter((r) => r.status === 'success'),
        n = done.length;
      const rate = ((100 * n) / a.length).toFixed(2);
      const hits = a.filter((r) => r.status === 'contact').length;
      const avg = (field, dec = 2) =>
        n ? (done.reduce((sum, r) => sum + Number(r[field]), 0) / n).toFixed(dec) : '—';
      return (
        '<tr class="' +
        (policy === p ? 'active' : '') +
        '"><td><button data-policy="' +
        p +
        '">' +
        p +
        '</button></td><td><span class="track"><i style="width:' +
        rate +
        '%"></i></span>' +
        rate +
        '%</td>' +
        [n, hits, a.length - hits - n, avg('t'), avg('minGap', 3), avg('hardBrakes'), avg('energyWh', 3)]
          .map((x) => '<td>' + x + '</td>')
          .join('') +
        '</tr>'
      );
    })
    .join('');
}
function show(i) {
  k = i;
  const f = trace.frames[i],
    r = trace.result;
  drawRoute($('map').getContext('2d'), trace, k);
  drawSensor($('rgb'), f);
  drawSensor($('depth'), f, true);
  $('time').value = k;
  $('clock').textContent = f.t.toFixed(2) + ' / ' + r.t.toFixed(2) + ' s';
  $('stats').innerHTML = [
    ['속도', f.v.toFixed(2) + ' m/s'],
    ['최소 간격', isFinite(f.gap) ? Math.max(0, f.gap).toFixed(2) + ' m' : '—'],
    ['급제동', f.brakes + '회'],
    ['에너지', f.wh.toFixed(3) + ' Wh'],
  ]
    .map(([l, v]) => '<div><small>' + l + '</small><strong>' + v + '</strong></div>')
    .join('');
  $('note').textContent =
    f.obs.cap == null
      ? '이 정책에서 RGB와 깊이는 관찰용입니다.'
      : '위험 점수 ' + f.obs.risk.toFixed(2) + ' · Fusion 제한 ' + f.obs.cap.toFixed(2) + ' m/s';
}
function play(on) {
  playing = on;
  last = performance.now();
  $('play').textContent = on ? '정지' : k === trace.frames.length - 1 ? '다시' : '재생';
}
function loop(now) {
  if (playing) {
    t += Math.max(0, Math.min(0.1, (now - last) / 1000)) * Number($('speed').value);
    const next = atTime(trace, t);
    if (next !== k) show(next);
    if (t >= trace.result.t) play(false);
  }
  last = now;
  requestAnimationFrame(loop);
}
function reset(auto = false) {
  const args = params(),
    { area, course, policy, seed } = args;
  const csv = data.find((r) => controls.every((key) => r[key] === args[key]));
  trace = trace12(area, course, +seed, policy);
  const r = trace.result;
  const same = data.filter((row) => row.area === area && row.course === course && row.seed === seed);
  $('same').innerHTML =
    '<strong>동일 시드</strong>' +
    same
      .map(
        (row) =>
          '<span style="margin:0" class="' +
          (row.status === 'success' ? '' : 'bad') +
          '">' +
          row.policy +
          ' · ' +
          statusNames[row.status] +
          ' ' +
          Number(row.t).toFixed(2) +
          '초</span>',
      )
      .join('');
  const match = r.status === csv.status && Math.abs(+csv.t - r.t) < 0.00001;
  $('notice').textContent =
    (match ? '저장된 결과와 주행 시간 일치' : '원자료와 재현 결과 차이 발생') +
    ' · ' +
    (r.wet ? '젖은 노면' : '마른 노면') +
    ' · 적재 ' +
    r.payloadKg +
    ' kg · 정지 ' +
    r.stopTime.toFixed(1) +
    '초' +
    (r.hit === 'person' ? ' · 접촉 속도 ' + Math.abs(r.endSpeed).toFixed(2) + ' m/s' : '');
  $('notice').className = match ? '' : 'bad';
  $('coords').textContent =
    '구간 중심 ' +
    trace.local.midpoint.join(', ') +
    '　/　진행 방향 경사 ' +
    (trace.local.grade * 100).toFixed(2) +
    '%';
  $('time').max = trace.frames.length - 1;
  $('final').textContent = '최종 결과　' + statusNames[r.status] + ' · ' + r.t.toFixed(2) + '초';
  $('final').className = r.status === 'success' ? '' : 'bad';
  $('replay').href = './replay12.html?' + new URLSearchParams(args);
  table();
  t = 0;
  show(0);
  play(auto);
}
function pick(which) {
  const indexes = data.filter((r, i) => {
    if (which === 'pair')
      return r.policy === 'ROAM-Fusion' && (r.status === 'success') !== (data[i - 1].status === 'success');
    return r.policy === $('policy').value && r.status === which;
  });
  if (!indexes.length) indexes.push(...data.filter((r) => r.status === which));
  const row =
    indexes[(1 + indexes.findIndex((r) => controls.every((id) => $(id).value === r[id]))) % indexes.length];
  if (!row) return;
  controls.forEach((id) => ($(id).value = row[id]));
  reset();
  if (which === 'contact') {
    t = Math.max(0, trace.result.t - 3);
    show(atTime(trace, t));
  }
  play(true);
}
async function start() {
  table();
  await loadCity();
  reset(!matchMedia('(prefers-reduced-motion: reduce)').matches);
  requestAnimationFrame(loop);
  $('play').onclick = () => {
    if (k === trace.frames.length - 1) {
      t = 0;
      show(0);
    }
    play(!playing);
  };
  $('time').oninput = (e) => {
    show(+e.target.value);
    t = trace.frames[k].t;
    play(false);
  };
  controls.forEach((id) => ($(id).onchange = () => reset()));
  $('hit').onclick = () => pick('contact');
  $('miss').onclick = () => pick('timeout');
  $('pair').onclick = () => pick('pair');
  $('rows').onclick = (e) => {
    if (e.target.dataset.policy) {
      $('policy').value = e.target.dataset.policy;
      reset(true);
    }
  };
  $('scope').onchange = table;
  $('export').onclick = () => {
    const csv = [header, ...subset.map((r) => names.map((name) => r[name]).join(','))].join('\n') + '\n';
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    a.download = 'roam-v12-' + $('scope').value + '-' + subset.length + '.csv';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  };
}
start().catch((e) => {
  $('notice').textContent = '재생 불가 · ' + e.message;
  console.error(e);
});
