// node benchmark10-view.mjs reports/v10.csv out/AntBot.html
// The generated document is self-contained (no network or storage API).
import fs from 'node:fs';
import assert from 'node:assert/strict';
const [source = 'reports/v10.csv', dest = 'out/AntBot.html'] = process.argv.slice(2);
const csv = fs.readFileSync(source, 'utf8').trim();
const [header, ...samples] = csv.split(/\r?\n/);
const names = ['P', 'ROAM-BC', 'ROAM-Demo', 'ROAM-DAgger', 'ROAM-RL'];
const places = {
  plaza: '일반 광장',
  crowd: '보행자 12명',
  crossing: '횡단보도 통과',
  barrier: '방호벽 출현',
  wet: '젖은 노면',
  hill: '남산 오르막',
  loaded: '20 kg 적재',
  indoor: '실내 우회',
};
assert.match(header, /^[A-Za-z0-9_,]+$/);
assert(samples.length && samples.length % 40 === 0);
for (const line of samples) {
  const x = line.split(',');
  assert.equal(x.length, header.split(',').length);
  assert(
    Object.hasOwn(places, x[0]) && names.includes(x[2]) && ['timeout', 'blocked', 'success'].includes(x[3]),
  );
  assert(x.every((s, i) => i === 0 || i === 2 || i === 3 || /^-?\d*(?:\.\d*)?(?:e[+-]?\d+)?$/i.test(s)));
}

function dashboard(csv, names, places) {
  const el = (id) => document.getElementById(id);
  const [head, ...lines] = csv.split(/\r?\n/);
  const fields = head.split(',');
  const rows = lines.map((line) => {
    const a = line.split(',');
    const r = Object.fromEntries(
      fields.map((f, j) => [f, j === 0 || j === 2 || j === 3 ? a[j] : a[j] === '' ? null : +a[j]]),
    );
    return { ...r, line, ok: r.status === 'success', time: r.status === 'success' ? r.seconds : 35 };
  });
  const seeds = [...new Set(rows.map((r) => r.seed))].sort((a, b) => a - b);
  const opt = (id, pairs) =>
    (el(id).innerHTML += pairs.map(([v, t]) => '<option value="' + v + '">' + t + '</option>').join(''));
  opt('course', Object.entries(places));
  opt(
    'seed',
    seeds.map((s) => [s, '#' + s]),
  );
  opt(
    'policy',
    names.map((s) => [s, s]),
  );
  const count = (v) => v.toLocaleString('ko-KR');
  const mean = (a, f) => (a.length ? a.reduce((b, x) => b + f(x), 0) / a.length : null);
  const number = (n, j = 2) => (n === null ? '—' : n.toFixed(j));
  const nOk = (a) => a.filter((r) => r.ok).length;
  const format = (a) => count(nOk(a)) + ' / ' + count(a.length);
  const ratio = (a) => (a.length ? number((100 * nOk(a)) / a.length, 1) + '%' : '—');
  const maps = { timeout: '시간 초과', blocked: '정체', success: '도착' };
  const selected = (id) => el(id).value;
  const matches = (id, value) => !selected(id) || selected(id) === String(value);
  const pick = (id, v) => (el(id).value = v);
  const card = (title, val, msg) =>
    '<div><span>' + title + '</span><b>' + val + '</b><small>' + msg + '</small></div>';
  el('meta').textContent = '8개 코스   /   ' + seeds.length + '개 시드   /   ' + count(rows.length) + '회';
  let page = 0,
    list = [];
  function render() {
    const paired = rows.filter((r) => matches('course', r.course) && matches('seed', r.seed));
    const scope = paired.filter((r) => matches('policy', r.policy));
    const common = new Set(paired.filter((r) => !r.ok).map((r) => r.course + '/' + r.seed));
    const shared = paired.length / names.length - common.size;
    const human = scope.filter((r) => r.people > 0);
    const nc = scope.filter((r) => r.ok && !r.contacts).length;
    const h = human.filter((r) => r.pedestrian_contact).length;
    el('metrics').innerHTML =
      card('도착률', ratio(scope), format(scope) + '회') +
      card('무접촉 도착', count(nc) + '회', '전체 접촉 ' + scope.reduce((s, r) => s + r.contacts, 0) + '건') +
      card(
        '사람과 접촉',
        human.length ? h + '회' : '—',
        human.length ? '보행자 코스 ' + human.length + '회 중' : '보행자 코스 선택 시 표시',
      ) +
      card('공통 도착 조건', shared + '개', paired.length / names.length + '개 중 다섯 정책 모두 도착');
    const measure = selected('metric');
    const scores = names.map((k) => {
      const r = paired.filter((x) => x.policy === k),
        c = r.filter((x) => !common.has(x.course + '/' + x.seed));
      const t = mean(r, (x) => x.time),
        wh = mean(c, (x) => x.energy_Wh),
        seconds = mean(c, (x) => x.seconds);
      const value = measure === 'time' ? t : measure === 'energy' ? wh : seconds;
      const digits = measure === 'energy' ? 4 : 2,
        unit = measure === 'energy' ? ' Wh' : '초';
      return {
        k,
        value,
        text: value === null ? '—' : number(value, digits) + unit,
        final: format(r),
        safe: r.filter((x) => x.ok && !x.contacts).length,
      };
    });
    const max = Math.max(...scores.map((s) => s.value ?? 0), 1e-9);
    el('bars').innerHTML = scores
      .map(
        ({ k, value, text, final, safe }) =>
          '<button data-key="' +
          k +
          '" aria-pressed="' +
          (selected('policy') === k) +
          '">' +
          '<b>' +
          k +
          '</b><span class="track"><i style="width:' +
          (100 * (value ?? 0)) / max +
          '%"></i></span><strong>' +
          text +
          '</strong>' +
          '<span class="success">' +
          final +
          '</span><span class="clean">' +
          safe +
          '</span></button>',
      )
      .join('');
    el('method').textContent =
      measure === 'time'
        ? '실패는 모두 35초로 계산합니다. 막대 길이는 선택한 범위에서 가장 큰 값을 기준으로 합니다.'
        : '다섯 정책이 모두 도착한 ' +
          shared +
          '개 조건만 비교합니다. 빈칸은 공통 도착 조건이 없는 경우입니다.';
    const total = scope.filter((r) => !r.ok || r.contacts > 0);
    el('tag').textContent = selected('policy') || '전체 정책';
    el('flagCount').textContent = total.length + '건';
    const filter = selected('outcome');
    list = scope.filter((r) =>
      filter === 'issue'
        ? !r.ok || r.contacts
        : filter === 'touch'
          ? r.contacts > 0
          : filter === 'fail'
            ? !r.ok
            : filter === 'clean'
              ? r.ok && !r.contacts
              : true,
    );
    drawTable();
  }
  const size = 12;
  function drawTable() {
    const n = Math.max(1, Math.ceil(list.length / size));
    page = Math.min(n - 1, Math.max(0, page));
    el('prev').disabled = !page;
    el('next').disabled = page >= n - 1;
    el('download').disabled = !list.length;
    el('pages').textContent = page + 1 + ' / ' + n + ' 쪽 · ' + count(list.length) + '회';
    el('body').innerHTML =
      list
        .slice(page * size, page * size + size)
        .map(
          (r) =>
            '<tr><td><button class="drill" data-seed="' +
            r.seed +
            '" data-course="' +
            r.course +
            '">' +
            places[r.course] +
            ' · ' +
            r.seed +
            '</button></td><td>' +
            r.policy +
            '</td><td><span class="pill ' +
            (r.contacts || !r.ok ? 'alert' : '') +
            '">' +
            maps[r.status] +
            (r.contacts ? ' · 접촉' : '') +
            '</span></td><td>' +
            number(r.seconds, 1) +
            '</td><td>' +
            number(r.energy_Wh, 4) +
            '</td><td>' +
            number(r.goal_error_m) +
            '</td><td>' +
            r.contacts +
            '</td><td>' +
            r.pedestrian_contact +
            '</td><td>' +
            number(r.min_human_gap_m, 3) +
            '</td></tr>',
        )
        .join('') || '<tr><td colspan="9" class="empty">해당하는 기록이 없습니다.</td></tr>';
  }
  for (const id of ['course', 'seed', 'policy', 'outcome', 'metric'])
    el(id).onchange = () => {
      page = 0;
      render();
    };
  el('reset').onclick = () => {
    for (const id of ['course', 'seed', 'policy', 'outcome', 'metric']) el(id).selectedIndex = 0;
    page = 0;
    render();
  };
  el('bars').onclick = (e) => {
    const b = e.target.closest('[data-key]');
    if (!b) return;
    const p = b.dataset.key;
    pick('policy', selected('policy') === p ? '' : p);
    page = 0;
    render();
  };
  el('body').onclick = (e) => {
    const b = e.target.closest('[data-seed]');
    if (!b) return;
    pick('course', b.dataset.course);
    pick('seed', b.dataset.seed);
    pick('outcome', '');
    pick('policy', '');
    page = 0;
    render();
    el('overview').scrollIntoView({ block: 'start' });
  };
  el('prev').onclick = () => {
    page--;
    drawTable();
  };
  el('next').onclick = () => {
    page++;
    drawTable();
  };
  el('download').onclick = () => {
    const body = [head, ...list.map((r) => r.line)].join('\n') + '\n';
    const a = document.createElement('a');
    a.download = 'ROAM-AntBot-' + list.length + '.csv';
    a.href = URL.createObjectURL(new Blob([body], { type: 'text/csv;charset=utf-8' }));
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  };
  render();
}

const styles = `
*{box-sizing:border-box}body{margin:0;background:#f1f3f4;color:#142738;font:14px/1.6 "Pretendard","Noto Sans KR","Apple SD Gothic Neo",Arial,sans-serif;word-break:keep-all;font-variant-numeric:tabular-nums}
header{background:#102938;color:white;border-top:4px solid #49d5b4}
.wrap,main{max-width:1120px;margin:auto;padding:0 26px}header .wrap{padding-top:28px;padding-bottom:27px}
.brand,.row,.tagrow,.controls,.legend,footer{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}
.brand{color:#9de4d9;font-size:12px;font-weight:700;letter-spacing:.07em}
.brand span{font-weight:500;color:#cddee5;letter-spacing:.04em}
h1{font-size:clamp(24px,3.5vw,36px);margin:14px 0 5px;letter-spacing:-.04em;line-height:1.25}header p{color:#c9d9df;margin:0}
main{padding-bottom:50px}.controls{justify-content:flex-start;padding:20px 0;align-items:flex-end}
label{display:flex;flex-direction:column;font-weight:650;font-size:12px;gap:4px;color:#3f5867}
select,button{font:inherit;cursor:pointer;min-height:38px;background:white;color:#173648;border-radius:7px;border:1px solid #c9d5d9;padding:6px 12px;transition:background .1s}button:hover{background:#e9f5f3}button[disabled]{cursor:default;opacity:.46}
button:focus-visible,select:focus-visible{outline:3px solid #21977c}
select{font-size:14px;font-weight:500}.controls select{min-width:138px}#reset{margin-left:auto;background:none}
.panel,.metrics>div{background:#fff;border:1px solid #dae2e5;border-radius:12px}
.metrics{display:grid;grid-template-columns:repeat(4,1fr);gap:12px;scroll-margin:16px}
.metrics>div{padding:17px 19px;display:flex;flex-direction:column}
.metrics span,.metrics small,.muted,p,footer{color:#506a76}.metrics span{font-size:13px;font-weight:650}
.metrics b{font-size:26px;margin:2px 0;letter-spacing:-.02em}
small,.muted,footer,p{font-size:12px}.panel{padding:22px 24px;margin-top:18px}
h2{font-size:18px;margin:0;letter-spacing:-.02em}.row{margin-bottom:14px}
p{margin:8px 0 0}.legend,#bars button{display:grid;grid-template-columns:130px 1fr 110px 97px 85px;gap:12px;align-items:center;text-align:right;width:100%;border:none;padding:12px 10px;border-radius:6px}
.legend{font-size:12px;color:#516571;background:#f5f7f8;padding:8px 10px}
.legend span:first-child,#bars b{text-align:left}#bars button{border-bottom:1px solid #ecf1f3}
#bars button[aria-pressed=true]{background:#e6f7f2;color:#08624e}
.track{background:#edf1f3;height:12px;border-radius:3px;overflow:hidden}.track i{display:block;background:#49697f;height:100%;border-radius:3px}
#bars button:nth-child(4) i{background:#198f80}#bars button:nth-child(5) i{background:#19776a}
#bars .success,#bars .clean{font-size:13px}.tagrow{justify-content:flex-start}#tag,.pill{display:inline-block;font-size:12px;padding:3px 9px;background:#e5f5f0;color:#066552;border-radius:6px}.pill.alert{background:#ffeedf;color:#90420f}
#download{background:#0e594d;color:#fff;border-color:#0e594d}
.table{overflow-x:auto;margin:12px 0}table{min-width:860px;border-collapse:collapse;width:100%;font-size:13px;text-align:right}
th,td{padding:9px;border-bottom:1px solid #e7edef;white-space:nowrap}th{font-size:12px;background:#f4f7f8;color:#49626f}td:nth-child(-n+3),th:nth-child(-n+3){text-align:left}
.drill{font-size:13px;border:0;padding:0;min-height:24px;color:#075d62;text-decoration:underline;text-underline-offset:3px}.empty{text-align:center!important;padding:24px}.controls.mini{padding:0;gap:7px}
details{padding:15px 1px;color:#4b626f;font-size:13px}
summary{font-weight:650;cursor:pointer}details p{font-size:13px}footer{margin-top:12px}
@media(max-width:780px){.metrics{grid-template-columns:repeat(2,1fr)}.wrap,main{padding-left:16px;padding-right:16px}
.legend,#bars button{grid-template-columns:100px 1fr 84px 75px;gap:8px}.clean{display:none}.panel{padding:16px 12px}.controls select{min-width:104px}.controls{gap:8px}
.metrics>div{padding:13px}.metrics b{font-size:23px}.brand{align-items:flex-start}.row{margin-bottom:9px}.metrics{gap:8px}}
@media(max-width:560px){.wrap,main{padding-left:12px;padding-right:12px}.controls label{flex:1 1 43%}#reset{flex:1 1 43%;max-width:50%}
.legend,#bars button{grid-template-columns:96px 1fr 67px;gap:6px;padding:11px 5px}
#bars b{font-size:12px}#bars strong{font-size:13px}.track{grid-column:1/4;grid-row:2;height:7px}.legend .ghost{display:none}
.legend{font-size:11px}.metrics small{font-size:11px}.controls.mini{width:100%}.controls.mini select{flex:1}.panel>.row>select{width:100%}#bars .success{font-size:12px}.table{margin-right:-12px}}
`;
const html = `<!doctype html>
<html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>ROAM v1.0 · AntBot 정책 비교</title>
<style>${styles}</style>
<header><div class="wrap">
<div class="brand">ROAM &nbsp;/&nbsp; ROBOTICS LAB &nbsp; 1.0 <span id="meta"></span></div>
<h1>AntBot 주행 정책 비교</h1>
<p>광화문 · 남산 · 물류 실습장 &nbsp; / &nbsp; 시뮬레이션 시간 기준 &nbsp; / &nbsp; 시드 하나가 다섯 정책에 같은 시작 조건을 지정합니다.</p>
</div></header>
<main>
<div class="controls">
<label>시험 코스<select id="course"><option value="">전체 코스</option></select></label>
<label>시작 조건<select id="seed"><option value="">전체 시드</option></select></label>
<label>상세 조회 정책<select id="policy"><option value="">전체 정책</option></select></label>
<button id="reset">선택 초기화</button>
</div>
<div id="overview"><div id="metrics" class="metrics" aria-live="polite"></div></div>
<section class="panel">
<div class="row"><h2>같은 조건에서의 비교</h2>
<select id="metric" aria-label="정책 비교 지표"><option value="time">실패 포함 평균 시간</option><option value="common">공통 도착 평균 시간</option><option value="energy">공통 도착 평균 에너지</option></select></div>
<div class="legend"><span>정책</span><span class="ghost"></span><span>평균</span><span>도착 / 시행</span><span class="clean">무접촉 도착</span></div>
<div id="bars"></div><p id="method"></p>
<p>막대를 누르면 위의 집계와 아래 기록에 해당 정책만 표시됩니다. 이 그래프는 항상 다섯 정책을 함께 보여줍니다.</p>
</section>
<section class="panel">
<div class="row"><div class="tagrow"><h2>주행 기록</h2><span id="tag"></span></div>
<div class="controls mini"><select id="outcome" aria-label="주행 기록 필터">
<option value="">모든 결과</option><option value="issue">실패 또는 접촉</option><option value="fail">실패</option><option value="touch">접촉</option><option value="clean">무접촉 도착</option>
</select><button id="download">CSV 저장</button></div></div>
<p>실패 또는 접촉 <b id="flagCount"></b> · 코스와 시드를 누르면 그 조건에서 다섯 정책을 비교합니다. 표의 시간은 실제 시뮬레이션 경과입니다.</p>
<div class="table"><table><thead><tr><th>코스 · 시드</th><th>정책</th><th>결과</th><th>초</th><th>Wh</th><th>목표 오차 m</th><th>접촉 수</th><th>사람 접촉 0/1</th><th>최소 간격 m</th></tr></thead><tbody id="body"></tbody></table></div>
<footer><span id="pages"></span><div><button id="prev">이전</button> <button id="next">다음</button></div></footer>
</section>
<details open><summary>측정 기준과 해석 범위</summary>
<p>도착은 목표 반경 0.25 m 이내이면서 속도 0.05 m/s 이하입니다. 제한은 35초입니다. 접촉과 도착은 별도 집계합니다. 최소 간격은 보행자와 로봇의 수평 충돌 반지름을 뺀 값입니다. 사람 접촉 여부는 물리 엔진의 접촉 판정으로 기록합니다.</p>
<p>공통 도착 지표는 다섯 정책이 모두 성공한 조건만 포함합니다. 정책별 도착률과 함께 읽어 주세요. 경로 계획과 제동 규칙은 동일합니다. 정책은 방향·거리·라이다를 사용합니다. 새 두 정책은 남산과 실내를 학습에 사용하지 않았습니다.</p>
<p>P는 비례 제어, BC와 Demo는 기존 모방학습입니다. DAgger는 교사 명령 1,668개를 모아 학습했습니다. RL은 이 모델에서 출발해 84회 주행 보상으로 출력 가중치를 탐색했습니다. 추정 에너지와 가상 접촉 결과는 실기체 검증을 대신할 수 없습니다.</p>
</details>
<footer><span>ROAM v1.0 · 60 Hz 물리 계산 · 10 Hz 제어</span><span>지도 © OpenStreetMap contributors</span></footer>
</main>
<script>(${dashboard.toString()})(${JSON.stringify(csv)},${JSON.stringify(names)},${JSON.stringify(places)})</script>
</html>`;
fs.writeFileSync(dest, html, { flag: 'wx' });
