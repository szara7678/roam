// Rebuild the report from the archived CSVs without generating fresh test
// conditions. Failure replays verify the archived runs and add no new trials.
import { readFileSync, writeFileSync } from 'node:fs';
import { installCity } from '../city.js';
import { areas12, cases12, route12 } from './scenarios12.js';
import { aggregate, readRows } from './benchmark12-data.mjs';
import { diagnose12 } from './benchmark12-diagnose.mjs';

installCity(readFileSync('citydata/seoul.bin'));
const rows = readRows(), report = aggregate(rows);
const areas = { gwanghwamun: '광화문', gangnam: '강남역', hongdae: '홍대입구역', yeouido: '여의도역' };
const courses = { crowd30: '30명', crowd60: '60명', crowd100: '100명', blind: '가림막', detour: '통로 차단' };
report.routes = areas12.map(area => {
  const { midpoint, grade, surfaces, yaw } = route12(area);
  return { area, midpoint, grade, surfaces, yaw };
});
report.failures = ['ROAM-RL', 'ROAM-Fusion'].map(p => diagnose12(rows, p));
const [baseline, fusion] = report.failures;
const { all: pair, heldOut: transfer } = report.comparison;
const num = (n, digits = 2) => n == null ? '—' : n.toFixed(digits);
const interval = p => p.normal95PP.map(n => num(n)).join(' ~ ');
const decision = p => p.normal95PP[0] <= 0 && p.normal95PP[1] >= 0
  ? '구간에 0이 포함돼 우위를 확정하기 어렵습니다.' : '';
const lines = [];
const add = (...items) => lines.push(...items, '');
function table(columns, rows) {
  const line = cells => '| ' + cells.join(' | ') + ' |';
  add(line(columns), line(columns.map((_, i) => i ? '---:' : '---')), ...rows.map(line));
}
add('# AntBot 주행 실험 v1.2');
add(areas12.map(a => '[' + areas[a] + ' CSV](v12-' + a + '.csv)').join(' · ') +
    ' · [집계와 실패 분석](v12.json) · [실험 방법](../policy/ANTBOT12.md) · [센서 학습](../docs/sensor12.md)');
add('서울 네 곳의 짧은 통로에서 정책 5개에 같은 초기 조건 2,000개를 적용해 총 10,000회 주행했습니다. ' +
    '광화문에서만 학습한 속도 제한기를 기존 ROAM-RL에 붙였을 때 성공률 차이는 ' +
    num(pair.deltaPP) + '%p였습니다. 짝지은 차이의 근사 95% 구간은 ' + interval(pair) + '%p입니다. ' + decision(pair));
add('## 전체 결과');
table(['정책','성공','접촉','시간 초과','성공률','완주 시간(초)','최소 간격(m)','급제동(회)','소비 전력량(Wh)'],
  report.policies.map(r => [r.policy,r.success,r.contact,r.timeout,num(r.successRate)+'%',num(r.meanTime),
    num(r.meanGap,3),num(r.meanBrakes),num(r.meanEnergyWh,3)]));
add('완주 시간은 성공한 주행의 평균입니다. 나머지 연속 지표는 실패까지 포함한 전체 평균입니다. ' +
    '첫 접촉으로 일찍 끝난 주행은 전력 소모와 급제동 횟수도 작아질 수 있습니다.');
add('## 광화문을 제외한 세 지역');
table(['정책','성공','접촉','시간 초과','성공률','완주 시간(초)'], report.heldOut.map(r =>
  [r.policy,r.success,r.contact,r.timeout,num(r.successRate)+'%',num(r.meanTime)]));
add('정책당 1,500회입니다. Fusion만 성공한 조건은 ' + transfer.fusionOnly + '건, RL만 성공한 조건은 ' +
    transfer.rlOnly + '건입니다. 차이는 ' + num(transfer.deltaPP) + '%p이고 근사 95% 구간은 ' +
    interval(transfer) + '%p입니다. ' + decision(transfer));
add('## 지역별·조건별 성공률');
const policyNames = report.policies.map(r => r.policy);
table(['지역별 500회', ...policyNames], areas12.map(a => [areas[a],
  ...report.areas.filter(r => r.area === a).map(r => num(r.successRate) + '%')]));
table(['조건별 400회', ...policyNames], cases12.map(c => [courses[c],
  ...report.cases.filter(r => r.course === c).map(r => num(r.successRate) + '%')]));
add('## 같은 조건에서 달라진 결과');
add('전체 2,000쌍 중 Fusion만 완주한 경우가 ' + pair.fusionOnly + '건, RL만 완주한 경우가 ' +
    pair.rlOnly + '건입니다. 둘 다 실패한 경우는 ' + pair.neither + '건입니다. 두 정책이 모두 성공한 ' +
    pair.both + '쌍에서만 비교하면 다음과 같습니다.');
table(['정책','완주 시간(초)','최소 간격(m)','급제동(회)','소비 전력량(Wh)'],
  [['ROAM-RL', pair.rl], ['ROAM-Fusion', pair.fusion]].map(([p,r]) =>
    [p,num(r.meanTime,3),num(r.meanGap,3),num(r.meanBrakes,3),num(r.meanEnergyWh,4)]));
add('## 실패 원인 점검');
add('두 정책의 실패를 모두 다시 실행해 종료 시점과 최소 간격이 원본 기록과 일치하는지 확인했습니다. ' +
    '이 재생은 10,000건에 추가하지 않았습니다.');
table(['정책','보행자 접촉','로봇 0.1 m/s 미만과 움직이는 사람','로봇 1 m/s 초과','접촉 직전 전방 ±45° 밖'],
  [baseline,fusion].map(f => [f.policy,f.person,f.movingVsSlow,f.aboveOne,f.outside45]));
add('열별로 조건이 겹칠 수 있습니다. Fusion에서 ' + fusion.movingVsStopped +
    '건은 로봇 속력이 0.04 m/s 미만일 때 움직이는 사람과 접촉했습니다. 보행자는 정해진 경로를 따르며 ' +
    '로봇에게 양보하지 않습니다. 이 조건에서는 제자리에 정지해도 접촉할 수 있습니다.');
add('접촉 0.40~0.50초 전의 로봇 방향과 보행자 중심을 대조했습니다. Fusion의 1 m/s 초과 접촉 ' +
    fusion.aboveOne + '건 중 ' + fusion.aboveOneOutside45 + '건에서 해당 보행자가 전방 ±45° 밖에 있었습니다. ' +
    '측면 접근에 취약할 가능성이 있습니다. 이 수치만으로 센서가 사람을 놓쳤는지 판단할 수는 없습니다.');
add('### Fusion 시간 초과 재생');
table(['지역','조건','시드','정지 시간(초)','남은 거리(m)','마지막 라이다 양보 상한(m/s)','학습 상한(m/s)'],
  fusion.timeouts.map(r => [areas[r.area], courses[r.course], r.seed, num(r.stopTime), num(r.remaining),
    num(r.yieldCap), num(r.cameraCap)]));
add('세 건 모두 우회 경유지를 지나 목표로 복귀하는 구간에서 멈췄습니다. 종료 직전에는 ' +
    '라이다 기반 양보 규칙이 정지를 요구했습니다. 현재 속도 모델은 기존 상한보다 더 느리게 할 수만 있어 ' +
    '정체를 스스로 풀 수 없습니다.');
add('## 해석 범위');
add('각 지역에서 약 16 m 길이의 통로 하나를 골랐습니다. 지도와 표고는 지역별로 바뀌지만 보행자, ' +
    '가림막, 통로 차단물은 합성했습니다. 실제 지점별 인구밀도나 사고율을 추정한 결과가 아닙니다. ' +
    '반복 주행은 평면 접촉 판정과 간소화한 카메라를 쓰며, v1.1과 코스 및 접촉 종료 규칙도 달라 ' +
    '두 버전의 성공률을 직접 비교할 수 없습니다.');
writeFileSync('reports/v12.json', JSON.stringify(report, null, 2) + '\n');
writeFileSync('reports/v12.md', lines.join('\n'));
console.table(report.policies.map(({policy,success,contact,timeout,successRate}) =>
  ({policy,success,contact,timeout,successRate})));
