import { translate } from './locale.js';
import { fullGuard12 } from './policy/fusion12.js';
import dagger from './policy/dagger11.json' with { type: 'json' };
import rl from './policy/rl11.json' with { type: 'json' };
import { courses11, scenario11 } from './policy/scenarios11.js';
import { visionLimit, visionRisk } from './policy/vision.js';
import demo from './policy/demo.json' with { type: 'json' };
import { fit, examples } from './policy/fit.js';
let myDemo = null;
const splatLink =
  '<a class="labLink" href="./splat.html" target="_blank" rel="noopener">실사 거리 · 삿포로 3D Gaussian Splatting ↗</a>';
import { descriptions } from './joints.js';
import { fleet } from './fleet.js';
import { attach, calibration, classes, preview } from './sensors.js';
import { climates } from './lighting.js';
import { preload } from './ground.js';
import { coverCredit, active as region, areaRegion, names as regionTitle, regionLinks } from './regions/runtime.js';
const params14=new URLSearchParams(location.search);
const regionalId=areaRegion(params14.get('region'));
const regional=regionalId!=='seoul';
const neuralLink='./neural.html'+(regional?'?area='+regionalId:'');
const replay12 =
  '<a class="labLink" href="' + neuralLink + '">ONNX · Neural Lab ↗</a>' +
  '<a class="labLink" href="./demo.html">RL · Fusion 동시 재생</a>' +
  '<a class="labLink" href="./results.html" target="_blank" rel="noopener">4개 지역 · 10,000회 시험과 센서 재생 ↗</a>';
import { loadCity, loadRegion, districtMap } from './city.js';
import { openCity } from './citymap.js';

import { demNotice } from './elevation/attribution.js';
import { caseSteps, courses } from './suite.js';
import {
  Sun,
  Sunset,
  CloudRain,
  Camera,
  createElement,
  MapPin,
  ChevronDown,
  Footprints,
  Bike,
  Bot,
  Video,
  Pause,
  Play,
  CircleHelp,
  MapPinPlus,
  Box,
  CircleDot,
  Crop,
  FlaskConical,
  Maximize2,
  Mouse,
  Activity,
  Square,
  ChevronsUp,
  X,
  Route,
  Navigation,
  FileDown,
  MapPinned,
  RotateCcw,
  ScanLine,
  Flag,
  PersonStanding,
  Check,
  ChevronRight,
  Boxes,
  Package,
  UserRound,
  TriangleAlert,
  Construction,
  Warehouse,
  Download,
  FileUp,
  LocateFixed,
  Layers,
  PackageCheck,
  Focus,
  Hand,
} from 'lucide';
import { init, Sim, robots } from './sim.js';
import { View } from './view.js';
import { gps, len, clamp, spawns } from './layout.js';
import { makeAtlas, mapDraw } from './map.js';
import { checkPolicy, base } from './nav.js';
import { exportWorld } from './exporter2.js';
import { strToU8, zipSync } from 'fflate';
const $ = (id) => document.getElementById(id),
  $$ = (s) => [...document.querySelectorAll(s)],
  pnl = $('panel');
const icons = {
  day: Sun,
  sunset: Sunset,
  wet: CloudRain,
  photo: Camera,
  pin: MapPin,
  chevron: ChevronDown,
  walk: Footprints,
  bike: Bike,
  bot: PersonStanding,
  camera: Video,
  pause: Pause,
  play: Play,
  help: CircleHelp,
  target: MapPinPlus,
  box: Box,
  record: CircleDot,
  crop: Crop,
  lab: FlaskConical,
  expand: Maximize2,
  mouse: Mouse,
  activity: Activity,
  stop: Square,
  fast: ChevronsUp,
  x: X,
  route: Route,
  nav: Navigation,
  file: FileDown,
  map: MapPinned,
  reset: RotateCcw,
  scan: ScanLine,
  flag: Flag,
  check: Check,
  right: ChevronRight,
  pallet: Boxes,
  crate: Package,
  person: UserRound,
  cone: TriangleAlert,
  barrier: Construction,
  factory: Warehouse,
  download: Download,
  up: FileUp,
  center: LocateFixed,
  layers: Layers,
  delivery: PackageCheck,
  focus: Focus,
  hand: Hand,
};
const rover =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8"><rect x="3" y="7" width="18" height="10" rx="3"/><path d="M9 7V4h6v3M3 13H1v6h4v-2m16-4h2v6h-4v-2M7 12h1m8 0h1M10 14h4"/></svg>';
const icon = (i) => (i === 'rover' ? rover : createElement(icons[i]).outerHTML);
$$('[data-i]').forEach((e) => (e.outerHTML = icon(e.dataset.i)));
let activeTrial = null,
  trialID = 'crowd',
  trialSeed = 10100,
  fusionAssist = false,
  previousImage = null,
  cameraAssist = false,
  cameraFrame = -1;
const fieldTrials = [
  '일반 광장',
  '보행자 12명',
  '차량 횡단보도',
  '방호벽 출현',
  '젖은 노면',
  '남산 경사로',
  '20 kg 적재',
  '실내 우회',
];
const stock = [null, base, demo, dagger, rl];
let timeScale = 1;
const names = {
    ...Object.fromEntries(Object.entries(fleet).map(([key, r]) => [key, r.name])),
    walk: '도보',
    bike: '자전거',
    rover: '로버',
    humanoid: '휴머노이드',
  },
  goods = { crate: '상자', cone: '안전콘', barrier: '방호벽', pallet: '팔레트', person: '보행자' };
let sim,
  view,
  atlas,
  tab = '',
  aim = '',
  selection = 'crate',
  paused = false,
  local = 0,
  record = false,
  logs = [],
  shots = {},
  photos = true,
  captured = 0,
  laser = false,
  grid = false;
let mapRange = 144,
  big = false,
  focus = {},
  wide = 210,
  crop = null,
  lastRender = 0,
  toastTimer,
  keys = {},
  stick = [0, 0],
  boost = false,
  latest = '';

const field = $('field'),
  plan = $('plan'),
  mini = $('map'),
  modes = ['3인칭', '1인칭', '항공뷰'];
function msg(s) {
  $('toast').textContent = s;
  $('toast').hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => ($('toast').hidden = true), 3100);
}
function save(name, raw, type = 'application/zip') {
  const el = document.createElement('a'),
    url = URL.createObjectURL(new Blob([raw], { type }));
  el.href = url;
  el.download = 'ROAM_' + name;
  document.body.append(el);
  el.click();
  el.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
function note(s) {
  if (guide?.step === 'test') return;
  if (s === 'picked') {
    msg('화물을 실었습니다. 배송지로 이동합니다.');
    return;
  }
  if (s === 'manual') {
    msg('직접 조작으로 전환했습니다.');
    return;
  }
  if (!tab && !aim) panel('result');
  else msg(s === 'success' ? '도착했습니다. 테스트에서 결과를 확인하세요.' : '경로가 막혔습니다.');
}
function resetRecord() {
  record = false;
  logs = [];
  shots = {};
  captured = 0;
}
let lastLookout = null;
let zone = null,
  swapping = false,
  lastSwap = 0;
// Use the same local coordinates, heading and lighting as the release drive.
const lookouts = [
  ['광장 산책', 7, -10, 0, 0, 0, -0.018, -0.025],
  ['미디어월', 6, -15, -2.05, 1, 0, -0.255, 0],
  ['문화회관', -6, -15, 1.57, 1, 0, -0.125, 0],
  ['노을 속 광장', 0.4, 1, 0, 0, 1, -0.037, 0],
  ['비 온 뒤 횡단보도', 6, -17, -1.66, 1, 2, -0.073, -0.08],
  ['빵집 앞', -39.3, 143.5, 0, 1, 0, -0.14, 0.97],
  ['서점 모퉁이', -38.5, 148, 0, 1, 0, -0.11, 0.63],
  ['꽃집 앞', -39.5, 114, 0, 1, 0, -0.16, 1.24],
  ['골목 카페', -67, 97, 1.57, 1, 1, -0.16, 1.31],
];
function setup(i, center = null, auto = false, lookout = null) {
  activeTrial = null;
  cameraFrame = -1;
  const [label, x, z, a] = center
      ? [
          ['직접 지정', '현재 위치'].includes(center.station)
            ? center.n
            : center.station || center.n || '지도 선택',
        ]
      : (lookout ?? spawns[i]),
    name = i === 4 ? 'factory' : region.id,
    type = sim?.type || 'walk',
    policy = sim ? sim.policy : base;
  const before = sim;
  if (center || sim?.scene.center || sim?.scene.name !== name) {
    const next = new Sim(name, 890, center);
    if (auto && len(next.pos, before.pos) > 1.6) {
      next.world.free();
      throw Error('지도 경계에 장애물이 있습니다. 다른 방향으로 이동해 주세요.');
    }
    if (before) next.configureAnt({ ...before.antConfig, wet: !next.factory && view?.light === 2 });
    next.note = note;
    next.policy = policy;
    if (center) next.crowd(sim?.people.length ?? 14);
    if (auto) {
      for (const key of ['distance', 'hits', 'ascent', 'descent', 'crossed', 'maxGrade', 'frame', 't'])
        next[key] = before[key];
      next.spawn(type, before.pos.x, before.pos.z, before.pos.yaw);
      next.v = before.v;
      next.w = before.w;
      for (const v of before.items)
        if (next.nav.isIn(v) && next.place(v.kind, v.x, v.z)) {
          const b = next.items.at(-1).body;
          b.setTranslation(v.body.translation(), true);
          b.setRotation(v.body.rotation(), true);
          b.setLinvel(v.body.linvel(), true);
        }
    } else if (center) next.spawn(type, next.pos.x, next.pos.z, center.yaw ?? next.pos.yaw);
    try {
      if (view) view.setup(next);
    } catch (err) {
      next.world.free();
      if (view && before) view.setup(before);
      throw err;
    }
    atlas = makeAtlas(next.scene);
    sim = next;
    if (before) before.world.free();
    mapRange = sim.factory ? 48 : 144;
  }
  if (!auto && record) {
    record = false;
    msg('위치 변경으로 기록을 멈췄습니다. 기록 메뉴에서 저장할 수 있습니다.');
  }
  if (!center) sim.spawn(type, x, z, a);
  if (!auto) {
    sim.distance = sim.hits = sim.maxGrade = sim.ascent = sim.descent = sim.crossed = 0;
    sim.result = null;
    if (view) {
      view.follow(sim);
      view.reset();
      if (lookout) {
        const [, , , , mode, light, tilt, orbit] = lookout;
        view.mode = mode;
        view.setLight(light);
        sim.configureAnt({ wet: light === 2 });
        view.elev = tilt;
        view.orbit = orbit;
        $('light').innerHTML = icon(climates[light].id);
      }
    }
  }
  lastLookout = lookout;
  local = i;
  zone = center;
  $('place').textContent = regional && !sim.factory ? regionTitle[region.id]+' · '+label : label;
  $('credit').hidden = sim.factory;
  crop = null;
  panel('');
  mapMode(!view);
  if (view && before) {
    view.sync(sim, laser, grid);
    view.draw();
  }
  refresh();
}
async function changeZone(p, auto = false) {
  if (swapping) return;
  swapping = true;
  if (!auto) {
    clearKeys();
    $('loader').hidden = false;
    $('loadmsg').textContent = '3D 지도 준비 중';
  }
  try {
    await loadCity((f) => ($('loadmsg').textContent = 'ROAM · ' + Math.round(f * 100) + '%'));
    await new Promise((r) => setTimeout(r, 48));
    if (p.station === '광화문광장' && !auto) setup(0);
    else setup(-1, p, auto);
    if (!auto && len(p, sim.pos) > 2)
      msg('가까운 통행 지점으로 ' + len(p, sim.pos).toFixed(1) + ' m 조정했습니다.');
    if (auto) msg('이웃 구역을 불러왔습니다.');
  } catch (e) {
    msg(e.message);
    console.error(e);
  } finally {
    last = lastSwap = performance.now();
    acc = 0;
    swapping = false;
    $('loader').hidden = true;
  }
}
async function selectCity() {
  clearKeys();
  panel('');
  $('loader').hidden = false;
  $('loadmsg').textContent = '지도 불러오는 중';
  try {
    await loadCity((f) => ($('loadmsg').textContent = 'ROAM · ' + Math.round(f * 100) + '%'));
    openCity(sim.pos.x, sim.pos.z, (p) => changeZone(p), districtMap);
  } catch (e) {
    msg(e.message);
  } finally {
    $('loader').hidden = true;
  }
}
function localGoal() {
  const p = sim.pos;
  for (let t = 25; t >= 4; t -= 3)
    for (const a of [0, -0.4, 0.4, -0.8, 0.8, 1.6, -1.6, Math.PI]) {
      const q = { x: p.x - Math.sin(p.yaw + a) * t, z: p.z - Math.cos(p.yaw + a) * t };
      if (!sim.nav.isIn(q) || sim.nav.base[sim.nav.idx(q)]) continue;
      let free = true;
      for (let h = 1; h < t; h++)
        if (sim.nav.base[sim.nav.idx({ x: p.x + ((q.x - p.x) * h) / t, z: p.z + ((q.z - p.z) * h) / t })]) {
          free = false;
          break;
        }
      if (free) return q;
    }
  return null;
}
function mapMode(on, range) {
  big = !view || on;
  plan.hidden = !big;
  field.hidden = big;
  $('mini').hidden = big;
  $('pin').hidden = true;
  focus = { x: sim.pos.x, z: sim.pos.z };
  wide =
    range ||
    (sim.factory
      ? Math.max(60, (52 * innerWidth) / innerHeight)
      : Math.max(162, (183 * innerWidth) / innerHeight));
  if (!view && !on) wide = sim.factory ? 38 : 75;
  $('camera').innerHTML =
    icon(big ? 'layers' : 'camera') + '<span>' + (big ? '지도' : modes[view.mode]) + '</span>';
  $('expand').innerHTML = icon('expand');
  renderMaps();
}
function mode(type) {
  if (record) {
    record = false;
    msg('모드를 바꿔 기록을 멈췄습니다.');
  }
  if (sim.type !== type) {
    activeTrial = null;
    cameraFrame = -1;
    sim.cameraLimit = null;
    sim.spawn(type);
    sim.result = null;
    view?.follow(sim);
  }
  $$('[data-type]').forEach((b) => b.classList.toggle('on', b.dataset.type === type));
  panel('');
  view?.reset();
  if (big && view) mapMode(false);
  $('fleet').classList.toggle('on', !!sim.profile);
  $('robotName').textContent = sim.profile?.short ?? '로봇 선택';
  $('rate').hidden = !sim.profile;
  timeScale = 1;
  $('rate').textContent = '1×';
  msg(names[type] + ' 모드');
  refresh();
}
function togglePause(force) {
  paused = force ?? !paused;
  $('pause').innerHTML = icon(paused ? 'play' : 'pause');
  $('pause').title = paused ? '계속 (P)' : '일시정지 (P)';
  $('pause').setAttribute('aria-label', $('pause').title);
  refresh();
}
function setAim(s) {
  aim = s;
  document.body.classList.toggle('aim', !!s);
  refresh();
}
function go(p, delivery = false) {
  if (!sim.routeTo({ x: +p.x.toFixed(3), z: +p.z.toFixed(3) }, delivery)) {
    msg('통과 가능한 지면을 선택하세요. 건물 내부나 지도 밖은 이동할 수 없습니다.');
    return;
  }
  setAim('');
  panel('');
  if (big && view) mapMode(false);
  if (view) {
    view.orbit = view.elev = 0;
  }
  togglePause(false);
}
function cancel() {
  if (aim) {
    setAim('');
    return;
  }
  if (tab) {
    action('close');
    return;
  }
  if (big && view) {
    mapMode(false);
    return;
  }
  if (sim.job) sim.report('manual');
}
const btn = (id, text, i, extra = 'wide') =>
  '<button data-act="' + id + '" class="' + extra + '">' + (i ? icon(i) : '') + text + '</button>';
const cols = (...children) => '<div class="cols">' + children.join('') + '</div>';
const opt = (id, text, on) =>
  '<label><input type="checkbox" data-action="' +
  id +
  '" ' +
  (on ? 'checked' : '') +
  '>' +
  text +
  '</label>';
const stats = (items) =>
  '<dl>' + items.map(([key, v]) => '<dt>' + key + '</dt><dd>' + v + '</dd>').join('') + '</dl>';
let scores = null,
  testing = false;
const title = {
  guided: '주행 학습 실습',
  compare: '동일 조건 비교',
  trials: 'AntBot · 정책 실험',
  places: '시작 위치',
  nav: '목적지 지정',
  place: '환경 편집',
  lab: '주행 테스트',
  ant: 'AntBot · 주행 계측',
  whybc: '이동 정책 · 판단 과정',
  crop: '3D 지도 추출',
  light: '빛과 날씨',
  data: '센서 기록',
  help: 'ROAM',
  fleet: '로봇 선택',
  result: '테스트 결과',
};
const policyName = () =>
  sim.policy === dagger
    ? '교정 모방 · ROAM-DAgger'
    : sim.policy === rl
      ? '보상 탐색 · ROAM-RL'
      : sim.policy === base
        ? '학습 정책 · ROAM-BC'
        : sim.policy === demo
          ? '시범 주행 · ROAM-Demo'
          : sim.policy && sim.policy === myDemo
            ? '내 시범 정책'
            : sim.policy
              ? '가져온 정책'
              : '기본 경로 추종';
// Interactive version of examples/sensor-drive. A dedicated URL opens a fresh
// simulator so the example cannot overwrite a recording in an existing tab.
let guide = null;
const guidedLink = '<a class="labLink" href="./index.html?example=antbot" target="_blank" rel="noopener">22초 시범 주행 따라하기 ↗</a>';
function resetGuidedScene() {
  const next = new Sim('seoul', 890);
  next.crowd(0);
  next.spawn('antbot', 6, -10, 0);
  for (const item of [['barrier',2.5,-17],['cone',.83,-16.7],['cone',4.14,-16.7],
                      ['crate',3,-22],['person',-5,-22]]) {
    if (!next.place(...item)) {
      next.world.free();
      throw Error('Cannot set up AntBot example');
    }
  }
  next.crowd(12);
  for (let i=0; i<60; ++i) next.step(0,0);
  next.note = note;
  view?.setup(next);
  view?.follow(next);
  view?.reset();
  sim.world.free();
  sim = next;
  atlas = makeAtlas(sim.scene);
  acc = 0;
  last = performance.now();
  if (view) view.sync(sim, false, false);
}
function guidedPanel() {
  let s = '<span class="antTag">ANTBOT &nbsp; / &nbsp; GWANGHWAMUN</span>';
  s += '<p>같은 코스에서 시범 주행을 기록하고 모델을 학습한 뒤 시험하세요.</p>';
  const active = guide.step;
  s += '<h3>01　데이터 수집</h3>';
  if (active === 'ready') {
    return s + '<small>자동으로 재현되는 22초 시범 주행에서 조향과 속도, 라이다를 기록합니다.</small>' +
      btn('guideRecord','시범 주행 기록 시작','record','primary wide');
  }
  s += '<div id="guideLog"></div>';
  if (active === 'collect') return s;
  s += btn('log','주행 기록 JSONL','download') + '<h3>02　모델 학습</h3>';
  if (active === 'recorded') {
    return s + '<small>로컬 목표와 라이다로 속도와 회전을 학습합니다.</small>' +
      btn('guideFit','ROAM-MyDrive 학습','activity','primary wide');
  }
  s += stats([['모델','ROAM-MyDrive'],['학습 샘플',myDemo.samples]]) +
       btn('myExport','내 정책 JSON 저장','download') + '<h3>03　모델 테스트</h3>';
  if (active === 'test') return s + '<div id="guideLive"></div>';
  if (guide.results.length) {
    for (const o of guide.results) {
      s += '<strong>' + o.policy + '</strong>' + stats([
        ['테스트 결과',o.status === 'success' ? '도착 성공' : o.status],
        ['거리',o.distance.toFixed(2)+' m'],['주행 시간',o.duration.toFixed(2)+' s'],['접촉 횟수',o.collisions]
      ]);
    }
  }
  return s + btn('guideTest','ROAM-MyDrive 테스트','route','primary wide') +
    btn('guideRL','같은 코스에서 ROAM-RL 테스트','route') +
    '<small>같은 장면과 시드로 초기화합니다. 결과는 시뮬레이션에만 해당합니다.</small>';
}
function guidedRefresh() {
  if ($('guideLog') && $('guideLog').dataset.frames !== String(logs.length)) {
    $('guideLog').dataset.frames = String(logs.length);
    $('guideLog').innerHTML = stats([
    ['기록 프레임', logs.length+' / 220'], ['기록 시간',(logs.length/10).toFixed(1)+' s'],
    ['센서','LiDAR · 120 × 10 Hz']
    ]);
  }
  if ($('guideLive')) $('guideLive').innerHTML = stats([
    ['모델',sim.policy.name],['거리',sim.distance.toFixed(2)+' m'],['접촉 횟수',sim.hits]
  ]);
}
function guidedAction(k) {
  if (!guide) return;
  if (k === 'guideRecord' && guide.step === 'ready') {
    resetGuidedScene();
    resetRecord();
    guide.step='collect';
    guide.index=0;
    record=true;
    togglePause(false);
  } else if (k === 'guideFit' && guide.step === 'recorded') {
    sim.policy = myDemo = fit(examples(logs),'ROAM-MyDrive');
    guide.step='trained';
  } else if (['guideTest','guideRL'].includes(k) && guide.step === 'trained') {
    resetGuidedScene();
    sim.policy = k === 'guideRL' ? rl : myDemo;
    if (!sim.routeTo({x:6,z:-26})) return msg('경로가 막혔습니다.');
    guide.step='test';
    togglePause(false);
  }
  panel('guided');
}
const guidedTurns = [[.5,0],[2,-.35],[4,0],[5.5,.35],[10,0],[11.6,.32],[13,0],
                     [14.6,-.32],[17,0],[18,.28],[19,-.28],[22,0]];
function guidedStep() {
  if (guide.step === 'collect') {
    const t=guide.index/60;
    sim.step(t<21 ? .56 : 0, guidedTurns.find(([end])=>t<end)[1]);
    if (++guide.index%6===0) logs.push(sim.sample());
    if (guide.index<1320) return;
    record=false;
    guide.step='recorded';
  } else if (guide.step === 'test') {
    sim.step();
    if (sim.job) return;
    guide.results = guide.results.filter(o=>o.policy!==sim.result.policy);
    guide.results.unshift(sim.result);
    guide.step='trained';
  } else { acc=0; return; }
  acc=0;
  togglePause(true);
  panel('guided');
}

function panel(t) {
  if (guide && t !== 'guided') {
    guide = null;
    record = false;
    if (sim.job) sim.stop();
    togglePause(false);
  }
  document.body.classList.toggle('editing', !!t);
  if (t !== tab) {
    pnl.scrollTop = 0;
    if (aim) setAim('');
  }
  tab = t;
  pnl.hidden = !t;
  pnl.classList.toggle('left', t === 'places');
  $$('[data-tab]').forEach((b) => b.classList.toggle('on', t === b.dataset.tab));
  if (!t) {
    pnl.innerHTML = '';
    refresh();
    return;
  }
  let s = '<h2>' + title[t] + btn('close', '', 'x', 'close') + '</h2>';
  const goal = sim.factory ? '출고 구역 B' : zone ? '근처의 빈 길' : '세종대왕 동상 앞';
  if (t === 'fleet') {
    s += '<small>오픈소스 로봇 · 주행 모델</small>';
    for (const [id, o] of Object.entries(fleet)) {
      const active = id === sim.type;
      s +=
        '<button class="wide machine ' +
        (active ? 'active' : '') +
        '" data-act="robot-' +
        id +
        '" aria-pressed="' +
        active +
        '">' +
        icon(active ? 'check' : ['toddler', 'g1'].includes(id) ? 'bot' : 'rover') +
        '<span><b>' +
        o.name +
        '</b><small>' +
        o.brand +
        ' · ' +
        o.kind +
        ' · ' +
        descriptions[id].source +
        '</small></span><span>' +
        o.speed.toFixed(2) +
        ' m/s<small>높이 ' +
        Math.round(o.height * 1000) +
        ' mm</small></span></button>';
    }
    s +=
      '<p>공개 설계의 부품과 관절을 불러왔습니다. 주행에는 원기둥 충돌체와 가상 센서를 씁니다. 보행은 관절 애니메이션입니다.</p>' +
      '<small>모델 옆 1× 버튼을 누르면 전체 시뮬레이션 시간이 4×, 8×로 바뀝니다. 기록은 시뮬레이션 시간 기준입니다.</small>';
    if (sim.profile) {
      const desc = descriptions[sim.type];
      s +=
        '<h3>' +
        sim.profile.name +
        '</h3>' +
        stats([
          ['모델', desc.source + ' · 링크 ' + desc.links.length + '개'],
          ['회전 관절', Object.keys(sim.joints.angles).length + '개'],
          ['가상 라이다 높이', Math.round(sim.laserHeight * 1000) + ' mm'],
        ]) +
        (view ? btn('detailRobot', '기체 가까이 보기', 'focus') : '') +
        btn('jointPose', '현재 관절 각도 저장', 'download') +
        '<small>주행 기록에도 관절별 표시 각도가 라디안 단위로 저장됩니다.</small>';
    }
    if (sim.profile)
      s +=
        '<p><a href="' +
        sim.profile.link +
        '" target="_blank" rel="noopener">' +
        sim.profile.name +
        ' 사양 보기 ↗</a></p>';
  } else if (t === 'places') {
    s+=regionLinks() + '<small>지역을 바꾸면 새 장면을 엽니다.</small>';
    if(regional){
      s+=btn('city','지도에서 시작점 선택','map','primary wide') +
        '<a class="labLink" href="'+neuralLink+'">ONNX · Neural Lab ↗</a>'+
        '<p>좌표를 입력하거나 지도에서 위치를 선택하세요.</p>';
      if(!sim.factory)s+='<p>1 × 1.24 km · 도로 '+sim.scene.geo.roads.length+' · 건물 '+sim.scene.geo.buildings.length+'</p>';
      if(regionalId==='seongju')s+='<p>건물과 횡단보도 자료가 부족한 구역이 있습니다.</p>';

      for(const [i,d] of region.districts.entries())
        s+=btn('local-'+i,d.n===d.station?d.n:d.n+' · '+d.station,'pin','wide place');
      s+=btn('spawn4',spawns[4][0],'factory','wide place')+'<p><small>'+coverCredit+'</small></p>';
    }else{
    s +=
      btn('city', '서울 전역에서 선택', 'map', 'primary wide') +
      '<a class="labLink" href="./film.html" target="_blank" rel="noopener">36초 소개 영상 ↗</a>' +
      splatLink +
      '<p>25개 구의 역이나 지도를 눌러 이동하세요. 선택한 곳 주변 1 × 1.24 km를 불러옵니다.</p>' +
      cols(btn('dong', '세종대로 횡단', 'walk'), btn('namsan', '남산 오르막', 'route')) +
      (view
        ? '<hr><small>거리 둘러보기 · 현재 이동 모드 유지</small>' +
          cols(...lookouts.slice(5, 7).map(([label], i) => btn('look' + (i + 5), label, 'camera'))) +
          cols(...lookouts.slice(7, 9).map(([label], i) => btn('look' + (i + 7), label, 'camera'))) +
          cols(...lookouts.slice(0, 2).map(([label], i) => btn('look' + i, label, 'camera'))) +
          cols(...lookouts.slice(2, 4).map(([label], i) => btn('look' + (i + 2), label, 'camera'))) +
          btn('look4', lookouts[4][0], 'camera', 'wide')
        : '') +
      '<hr><small>서울 · 종로구</small>';
    spawns.forEach(([n], i) => {
      if (i === 4) s += '<hr><small>실내 · 가상 공간</small>';
      s += btn(
        'spawn' + i,
        n,
        local === i ? 'check' : i === 4 ? 'factory' : 'pin',
        'wide place ' + (i === local ? 'active' : ''),
      );
    });
    s +=
      '<p>시작 위치와 주행 수치가 초기화됩니다. 다른 구역이나 실습장으로 이동하면 배치한 물체도 지워집니다.</p>';
    }
  }
  if (t === 'nav') {
    s +=
      '<p>바닥이나 지도를 눌러 목적지를 정하세요. 주행 중에 직접 조작하면 자동 주행이 끝납니다.</p>' +
      btn('choose', '목적지 찍기', 'target', 'primary wide') +
      btn('atlas', '넓은 지도에서 선택', 'map') +
      '<h3>추천 경로</h3>' +
      btn('example', goal, 'nav') +
      btn(
        'mission',
        sim.factory ? '입고 A → 출고 B 배송' : zone ? '시작점에서 픽업 후 배송' : '광장 남쪽 → 북쪽 배송',
        'delivery',
      ) +
      '<p>현재 제어 방식은 <b>' +
      policyName() +
      '</b>입니다. 테스트에서 교체할 수 있습니다.</p>';
    if (sim.job) s += btn('stop', '주행 종료', 'stop');
  }
  if (t === 'place') {
    s +=
      '<p>물체를 고른 뒤 놓을 곳을 누르세요. 연속으로 놓을 수 있습니다.</p><div class="cols">' +
      Object.entries(goods)
        .map(([k, v]) => btn('obj-' + k, v, k, k === selection ? 'active' : ''))
        .join('') +
      '</div>';
    s +=
      '<h3>움직이는 보행자 <output id="count">' +
      sim.people.length +
      '명</output></h3><input aria-label="보행자 수" id="crowd" type="range" min="0" max="100" value="' +
      sim.people.length +
      '">' +
      (sim.scene.central
        ? '<h3>세종대로 차량 <output id="vehicles">' +
          sim.traffic.length +
          '대</output></h3><input aria-label="차량 수" id="density" type="range" min="0" max="27" value="' +
          sim.traffic.length +
          '">'
        : '') +
      btn('clear', '배치한 물체 모두 지우기', 'reset') +
      '<small>상자·안전콘·팔레트는 떨어지고 밀립니다. 방호벽은 바닥에 고정됩니다.</small>';
  }
  if (t === 'trials') {
    s +=
      replay12 +
      '<small>v1.1 · 8개 코스 · 5개 정책 · 35초 제한</small>' +
      '<h3>v1.0 실패 조건으로 다시 주행</h3>' +
      cols(btn('repeatBC', '시간 초과 · BC'), btn('repeatDA', '접촉 · DAgger')) +
      '<small>보행자 12명 · 시드 10100 / 10111<br>v1.1의 물성과 정책으로 바로 출발합니다.</small>' +
      '<h3>1. 시험 환경</h3><div class="trialChoices">' +
      courses11
        .map((id, i) => btn('scene11-' + id, fieldTrials[i], '', trialID === id ? 'active' : ''))
        .join('') +
      '</div>' +
      '<div class="trialSeed"><span>시드</span><input aria-label="시드" id="trialSeed" type="number" min="1" max="999999" value="' +
      trialSeed +
      '"></div>' +
      '<h3>2. 정책을 눌러 출발</h3>' +
      '<div class="trialChoices">' +
      stock
        .map((p, i) => btn('trial11-' + i, p?.name || '기본 추종 P', '', sim.policy === p ? 'active' : ''))
        .join('') +
      '</div>' +
      '<p>선택한 코스로 이동하며 현재 배치와 주행이 초기화됩니다. 같은 시드는 시작 자세와 보행자 조건을 재현합니다. 직접 조작하면 시험이 종료됩니다.</p>' +
      '<small>이 실험은 카메라 감속 보조를 끄고 경로 계획과 LiDAR 제동을 공유합니다. 화면의 물체를 직접 바꾸면 공개 결과와 달라질 수 있습니다.</small>' +
      '<a class="labLink" href="./results11.html" target="_blank" rel="noopener">v1.1 시험 결과와 시드별 기록 ↗</a>' +
      btn('lab', '주행 테스트로 돌아가기', 'right');
  }
  if (t === 'ant' && sim.ant) {
    const a = sim.ant;
    s +=
      '<span class="antTag">ANTBOT &nbsp; / &nbsp; 60 Hz</span><h3>적재량</h3><div class="loadButtons">' +
      [0, 10, 20]
        .map((n) => btn('payload' + n, n + ' kg', '', a.payloadKg === n ? 'active' : ''))
        .join('') +
      '</div>' +
      '<small>차체 62.1 kg · 중앙에 균일하게 적재한 조건</small>' +
      (sim.factory ? '<p>실내 건조 노면</p>' : opt('antWet', '젖은 노면과 흐린 조명', a.wet)) +
      opt('antNoise', 'LiDAR · IMU · GNSS 잡음', a.noise) +
      (view
        ? opt('fusion12', 'Fusion · RGB-D와 LiDAR 감속 보조', fusionAssist) +
          '<small>5 Hz · 자동 주행 중 작동합니다. 광화문 단순화 장면에서 학습한 가중치를 3D 카메라에 적용하는 실험입니다.</small>' +
          opt('antVision', '자동 주행 중 RGB-D 감속 보조', cameraAssist) +
          '<small>실험 기능 · 2 Hz · 카메라 처리로 속도가 느려질 수 있습니다.</small>' +
          '<a class="labLink" href="./vision.html" target="_blank" rel="noopener">RGB-D 감속 판단과 오판 표본 ↗</a>'
        : '') +
      '<div id="antReadout"></div><small>평면 주행 근사 모델입니다. 마찰과 제동력, 소비 전력은 실험용 가정입니다.</small>' +
      btn('showData', '카메라 및 센서 기록', 'record', 'primary wide') +
      btn('lab', '주행 테스트', 'route');
  }
  if (t === 'lab') {
    s += replay12 + (regional?'':btn('trials', 'AntBot · 8개 코스 정책 실험', 'route', 'primary wide'));
    s += sim.ant
      ? btn('ant', 'AntBot 적재량 · 센서 설정', 'activity', 'primary wide')
      : btn('antSwitch', 'AntBot으로 주행 시험', 'rover');
    s +=
      '<p>목적지 이동 또는 화물을 픽업한 뒤 배송하는 과정을 시험합니다.</p>' +
      btn('example', goal + '까지 이동', 'nav', 'primary wide') +
      btn('delivery', '배송 목적지 찍기', 'delivery') +
      btn('mission', '기본 배송 코스 실행', 'route');
    if (sim.result) s += btn('result', '최근 결과 보기', 'activity');
    s +=
      btn('compare', '동일 조건에서 정책 비교', 'activity') +
      '<h3>이동 제어</h3>' +
      cols(
        btn('bc', 'ROAM-BC', '', sim.policy === base ? 'active' : ''),
        btn('simple', '경로 추종', '', sim.policy === null ? 'active' : ''),
      ) +
      btn('demo', '시범 주행 · ROAM-Demo', 'route', 'wide ' + (sim.policy === demo ? 'active' : '')) +
      '<small>Leo Rover로 광장과 실내에서 직접 조작한 1,305개 시범을 학습했습니다. 로봇 6종에 같은 가중치를 사용합니다.</small>' +
      cols(
        btn('dagger', 'ROAM-DAgger', '', sim.policy === dagger ? 'active' : ''),
        btn('rl', 'ROAM-RL', '', sim.policy === rl ? 'active' : ''),
      ) +
      '<small>AntBot 교사 명령 2,229개 · 보상 기반 계수 탐색 112회. 다른 기체의 성능은 평가하지 않았습니다.</small>' +
      cols(btn('exportDagger', 'DAgger 저장', 'download', ''), btn('exportRL', 'RL 저장', 'download', '')) +
      (myDemo
        ? btn(
            'mine',
            '내 시범 정책 · ' + myDemo.samples + '개',
            'route',
            'wide ' + (sim.policy === myDemo ? 'active' : ''),
          )
        : '') +
      btn('showData', '시범 기록과 학습', 'record') +
      btn('demoExport', '시범 정책 저장', 'download') +
      btn(
        'policy',
        '정책 JSON 불러오기',
        'up',
        'wide ' + (sim.policy && ![base, demo, dagger, rl, myDemo].includes(sim.policy) ? 'active' : ''),
      ) +
      '<small id="policyInfo"></small>' +
      btn('whybc', '학습 정책의 판단 과정', 'help') +
      btn('weights', 'ROAM-BC 저장', 'download') +
      '<hr>' +
      opt('laser', 'LiDAR 광선 표시', laser) +
      opt('grid', '1 m 격자 표시', grid) +
      btn('restart', '시작 위치로 돌아가기', 'reset');
    s +=
      '<p>외부 이동 정책은 roam-v1 형식으로 변환한 5입력·2출력 모델을 지원합니다. 관절 제어는 지원하지 않습니다.</p>';
  }
  if (t === 'light') {
    if (!view || sim.factory) s += '<p>야외에서 조명을 바꿀 수 있습니다.</p>';
    else {
      s +=
        '<div id="environments">' +
        climates
          .map((cfg, i) =>
            btn(
              'climate' + i,
              '<span>' + cfg.label + '</span>' + (view.light === i ? icon('check') : ''),
              cfg.id,
              'wide sky' + i + (view.light === i ? ' chosen' : ''),
            ),
          )
          .join('') +
        '</div>';
      s += '<p>비 온 뒤에는 AntBot의 노면 마찰계수가 0.74에서 0.21로 바뀝니다. 실험용 추정값입니다.</p>';
      s += opt(
        'grade',
        view.scene.cpu ? '화면 가장자리와 계단 현상 보정' : '접촉 음영 · 노면 반사 · 하이라이트',
        view.usePost,
      );
      s += '<small>전방 센서에는 선택한 환경이 기록됩니다.</small>';
    }
  }
  if (t === 'data') {
    if (sim.ant) s += btn('ant', 'AntBot 계측 · 적재량 ' + sim.ant.payloadKg + ' kg', 'activity');
    if (view) {
      s +=
        '<div class="channels">' +
        [
          ['rgb', 'RGB'],
          ['depth', '깊이'],
          ['semantic', '분할'],
        ]
          .map(([id, text]) => btn('feed' + id, text, '', id === channel ? 'active' : ''))
          .join('') +
        '</div><canvas width="320" height="180" id="feed"></canvas><div id="sampleInfo"></div>';
      s += btn('snapshot', '현재 프레임 ZIP', 'photo');
      s +=
        '<a class="labLink" href="./lab.html" target="_blank" rel="noopener">센서 실험실에서 ZIP과 점군 보기 ↗</a>';
    }
    s += '<p>주행 상태와 수평·하향 LiDAR를 10 Hz로 이 기기에 저장합니다.</p><div id="readings"></div>';
    s += opt('laser', 'LiDAR 광선 표시', laser);
    if (view) s += opt('photos', 'RGB · 깊이 · 분할 320×180, 최대 2 Hz', photos);
    s += btn(
      'record',
      record ? '기록 중지' : logs.length ? '새 기록 시작' : '기록 시작',
      record ? 'stop' : 'record',
      'primary wide',
    );
    s +=
      '<h3>내 주행으로 학습</h3><small>수동으로 전진과 좌우 회전을 20초 이상 시범 보인 뒤 기록을 중지하세요. 이동 궤적에서 다음 목표를 추정해 브라우저 안에서 학습합니다. 자동 주행·후진·접촉 프레임과 영상은 학습에서 제외합니다.</small>';
    if (!record && logs.length) s += btn('fitMine', '현재 기록으로 학습', 'activity', 'primary wide');
    if (myDemo) s += btn('myExport', '내 정책 JSON 저장', 'download');
    if (logs.length || record)
      s += btn('log', '주행 기록 JSONL', 'download') + btn('dataset', '데이터 세트 ZIP', 'file');
    s +=
      '<small>새 기록은 이전 기록을 덮어씁니다. 한 번에 최대 18,000프레임, 센서 영상 300세트까지 저장합니다. 새로고침 전 내려받으세요.</small>';
  }
  if (t === 'crop') {
    if (!crop) around(sim.factory ? 20 : 100);
    s +=
      '<p>현재 위치 주변의 범위를 고르거나 지도 위에서 사각형을 그리세요.</p>' +
      cols(
        btn('small', sim.factory ? '10 m' : '50 m', '', ''),
        btn('large', sim.factory ? '25 m' : '200 m', '', ''),
      ) +
      btn('rect', '지도에서 직접 자르기', 'crop') +
      btn('whole', '현재 구역 전체 선택', 'map') +
      '<h3>추출 범위</h3><div id="extent"></div>' +
      btn('export', '시뮬레이터용 ZIP 저장', 'file', 'primary wide') +
      '<p>Gazebo SDF, Isaac Sim USDA, OBJ, Nav2 점유 지도와 좌표 정보가 들어갑니다. 장식과 움직이는 사람·차량은 제외합니다.</p><small>경계에 걸린 동적 물체는 고정됩니다. 회전은 수평 방향만 반영합니다.</small>';
  }
  if (t === 'result' && sim.result) {
    const o = sim.result;
    s +=
      '<p><strong>' +
      { success: '목표 도착', timeout: '35초 초과', blocked: '진행 불가', manual: '수동 종료' }[o.status] +
      '</strong> · ' +
      names[o.mode] +
      ' · ' +
      (o.task === 'delivery' ? '배송' : '이동') +
      '</p>';
    s +=
      stats([
        ...(stock.some((p) => (p?.name || 'P') === o.policy) ? [['제어기', o.policy]] : []),
        ['주행 시간', o.duration.toFixed(1) + ' 초'],
        ['이동 거리', o.distance.toFixed(2) + ' m'],
        ['목표 오차', o.goalError.toFixed(2) + ' m'],
        ['충돌', o.collisions + ' 회'],
        ['경로 재탐색', o.reroutes + ' 회'],
        ['가장 짧은 LiDAR 측정값', o.closestRay.toFixed(2) + ' m'],
      ]) +
      btn('report', '결과 JSON 저장', 'download', 'primary wide') +
      (activeTrial?.result === sim.result
        ? btn('trials', '이 조건으로 다른 정책 시험', 'route') +
          '<small>시드 ' +
          activeTrial.seed +
          ' · ' +
          fieldTrials[courses11.indexOf(activeTrial.id)] +
          ' · 추정 ' +
          Number(o.energyWh || 0).toFixed(3) +
          ' Wh</small>'
        : btn('again', '같은 출발점에서 재시도', 'reset'));
  }
  if (t === 'whybc') {
    s +=
      '<p>행동 복제는 관측에 맞춰 시범의 속도와 회전을 모방합니다. ROAM-BC는 규칙으로 생성한 25,000개를, ROAM-Demo는 수동 조작 1,305개를 학습했습니다.</p>' +
      '<small>선택한 정책이 사용됩니다. 경로 추종을 선택한 경우 시범 정책으로 바뀝니다. 카메라 영상은 입력에 포함되지 않습니다.</small>' +
      '<h3>' +
      policyName() +
      ' · 10 Hz</h3><div id="intentReadout"></div>' +
      '<small>길 찾기는 지도에서 따로 수행합니다. 신경망이 제안한 속도는 경유지 거리와 장애물까지의 여유에 따라 더 낮아질 수 있습니다.</small>' +
      btn(
        'bcTrace',
        sim.job && sim.policy ? '주행 화면으로 돌아가기' : '선택한 정책으로 예시 주행',
        'route',
        'wide primary',
      ) +
      btn('compare', '같은 조건에서 정책 비교', 'activity') +
      btn('lab', '주행 테스트로 돌아가기', 'right');
  }
  if (t === 'compare' && regional) s+=replay12;
  if (t === 'compare' && !regional) {
    s +=
      '<p>기본 추종, BC, Demo, DAgger, RL을 같은 초기 상태에서 비교합니다. 카메라 보조는 꺼집니다. 내 정책이나 가져온 정책은 선택하면 함께 실행합니다. 직접 배치한 물체는 제외합니다.</p>';
    if (testing) s += '<strong id="benchTime">비교 시작 중…</strong><p>창을 닫으면 계산이 중단됩니다.</p>';
    else if (scores) {
      const [a] = scores;
      s += '<h3>' + a.course + ' · ' + names[a.mode] + '</h3><small id="comparisonName"></small>';
      const fields = [
        ['도착', (v) => (v.status === 'success' ? '성공' : v.status === 'timeout' ? '시간 초과' : '막힘')],
        ['시간', (v) => v.duration.toFixed(1) + '초'],
        ['거리', (v) => v.distance.toFixed(1) + ' m'],
        ['도착 오차', (v) => v.goalError.toFixed(2) + ' m'],
        ['충돌', (v) => v.collisions + '회'],
        ['재탐색', (v) => v.reroutes + '회'],
      ];
      s +=
        '<div style="overflow-x:auto"><table><thead><tr><th>항목</th><th>기본</th><th>BC</th><th>Demo</th><th>DAgger</th><th>RL</th>' +
        (scores.length > 5 ? '<th>추가</th>' : '') +
        '</tr></thead><tbody>' +
        fields
          .map(
            ([k, f]) =>
              '<tr><td>' + k + '</td>' + scores.map((o) => '<td>' + f(o) + '</td>').join('') + '</tr>',
          )
          .join('') +
        '</tbody></table></div>' +
        btn('scores', '비교 결과 저장', 'download', 'wide primary');
    }
    s += '<h3>시험 코스</h3>';
    for (let i = 0; i < courses.length; i++) s += btn('case' + i, courses[i].label, 'route', 'wide place');
  }
  if (t === 'help')
    s +=
      '<p>왼쪽 위 장소 이름에서 지도를 선택하세요. 수동으로 멀리 이동하면 이웃 구역을 불러옵니다. 자동 주행과 내보내기는 현재 구역에서 가능합니다. 민트색은 보행로, 흰색은 횡단보도입니다.</p>' +
      stats([
        ['이동 · 회전', 'WASD / 방향키'],
        ['도보·자전거 가속 / 정지', 'Shift / Space'],
        ['카메라 회전 · 줌', '드래그 / 휠'],
        ['시점 · 지도', 'C / M'],
        ['일시정지 · 취소', 'P / Esc'],
      ]) +
      '<p>모바일은 왼쪽 조이스틱으로 이동하고 두 손가락으로 확대합니다. 지면을 한 번 눌러 바로 자동 이동할 수도 있습니다.</p>' +
      btn('restore', '기본 시점 복원', 'focus') +
      btn('lab', '주행 테스트 열기', 'lab') +
      '<hr><small>ROAM v1.3.1 · Rapier 3D · 60 Hz<br>OSM 지도와 Copernicus GLO-30 지표면을 사용합니다. 약 25 × 31 m 간격의 자료에서 지면을 추정합니다. 도로와 보도 정보가 연결되는 구간에 가상 경계석과 횡단부를 추가했습니다. 실측 경사로나 교량 높이는 포함되지 않습니다. 보도 폭과 일부 횡단 방향은 추정치입니다. 건물 높이는 태그, 층수 또는 추정값이며 건물 외관과 가로 시설, 인물, 차량은 가상입니다. 실제 안전성 검증용으로 사용할 수 없습니다.</small><p><small>' +
      demNotice +
      '</small><p><a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap contributors · ODbL</a></p>' +
      btn('osm', '가공 지도 JSON 저장', 'download') +
      btn('notices', '오픈소스 라이선스', 'file');
  if (t === 'guided') s += guidedPanel();
  if (t === 'data' || t === 'lab') s = s.replace('</h2>', '</h2>' + guidedLink);
  pnl.innerHTML = s;
  $('fleet').setAttribute('aria-expanded', String(t === 'fleet'));
  if (t === 'data' && view) updateFeed();
  if ($('comparisonName'))
    $('comparisonName').textContent =
      scores.map((o) => o.policy).join(' / ') + ' · 보행자 ' + scores[0].crowd + '명 · 시드 890';
  if ($('policyInfo'))
    $('policyInfo').textContent =
      '선택한 방식 · ' +
      (sim.policy && sim.policy !== base
        ? String(sim.policy.name || '사용자 정책').slice(0, 48)
        : policyName());
  if ($('density'))
    $('density').oninput = (e) => {
      sim.setTraffic(+e.target.value);
      $('vehicles').textContent = sim.traffic.length + '대';
    };
  if ($('crowd'))
    $('crowd').oninput = (e) => {
      sim.crowd(+e.target.value);
      $('count').textContent = sim.people.length + '명';
    };
  refresh();
}
function around(size) {
  const [x0, z0, x1, z1] = sim.scene.bounds,
    x = clamp(sim.pos.x, x0 + size / 2, x1 - size / 2),
    z = clamp(sim.pos.z, z0 + size / 2, z1 - size / 2);
  crop = { x0: x - size / 2, z0: z - size / 2, x1: x + size / 2, z1: z + size / 2 };
}
function showCrop() {
  mapMode(
    true,
    Math.max((crop.x1 - crop.x0) * 1.35, ((crop.z1 - crop.z0) * 1.5 * innerWidth) / innerHeight),
  );
  focus = { x: (crop.x0 + crop.x1) / 2, z: (crop.z0 + crop.z1) / 2 };
  panel('crop');
}
function exportMap() {
  const scene = sim.scene,
    box = sim.props(),
    markers = [
      ...scene.markers,
      { ...sim.pos, absoluteY: true, label: '현재 위치' },
      ...(sim.job?.stops || []).map((v, i) => ({ ...v, label: '목표 ' + (i + 1) })),
    ];
  msg('지도를 자르고 있습니다…');
  setTimeout(() => {
    try {
      const bytes = exportWorld({ ...scene, markers, rect: crop, boxes: [...scene.boxes, ...box] });
      save(scene.name + '_world.zip', bytes);
      msg('지도 ZIP을 만들었습니다.');
    } catch (e) {
      msg('추출 실패 · ' + e.message);
    }
  }, 50);
}
let channel = 'rgb',
  lastSensor = -1;
function readSensor() {
  view.sync(sim, laser, grid);
  return view.measure();
}
function updateFeed(obs) {
  if (!$('feed') || !view) return;
  const a = obs || readSensor();
  lastSensor = performance.now();
  preview(a, $('feed'), channel);
  const idx = 90 * 320 + 160,
    z = a.depth[idx];
  $('sampleInfo').innerHTML =
    channel === 'semantic'
      ? [...new Set(a.semantic)]
          .sort((a, b) => a - b)
          .map(
            (i) =>
              '<span><i style="background:' + classes[i].color + '"></i>' + classes[i].name + '</span>',
          )
          .join('')
      : channel === 'depth'
        ? '<span>밝은색이 가까움 · 검은색은 범위 밖</span>'
        : '<span>전방 카메라 · 수직 화각 70°</span>';
  $('sampleInfo').innerHTML +=
    '<div>중앙 ' +
    classes[a.semantic[idx]].name +
    ' · ' +
    (z ? (z / 1000).toFixed(2) + ' m' : '거리 미측정') +
    '</div>';
}
function dataSave(zip, single = false) {
  const rows = single ? [sim.sample(true)] : logs,
    files = single ? {} : shots;
  if (single) {
    const obs = readSensor();
    attach(rows[0], files, 0, obs);
    updateFeed(obs);
  }

  if (!rows.length) {
    msg('첫 기록을 기다려 주세요.');
    return;
  }
  const lines = rows.map((o) => JSON.stringify(o)).join('\n') + '\n';
  if (!zip) return save('run.jsonl', lines, 'application/x-ndjson');
  const metadata = {
    format: 'roam-log-v1',
    frame: 'east x, up y, south z; radians from north, positive CCW',
    origin: rows[0].scene === 'factory' ? null : region.origin,
    metresPerDegree: region.metresPerDegree,
    lidar: '120 rays CCW, index 0 forward, 30 m max, height in laserHeightM for each frame',
    rgb: '320x180 JPEG, vertical FOV 70 deg, pitch down 0.09 rad relative to grade. Virtual robot cameraMountM [forward, up]. See cameraToWorld for pose.',
    profiles: Object.fromEntries(
      [...new Set(rows.map((o) => o.type))].filter((k) => fleet[k]).map((k) => [k, fleet[k]]),
    ),
    camera: calibration,
    groundLidar:
      '120 slant ranges, downward tilt 6 degrees, same order as lidar, max 12 m. Ground, curb and object returns.',
    cameraHz: single ? null : 2,
    rateHz: single ? null : 10,
    frames: rows.length,
    photos: single ? 1 : captured,
    coordinates: 'm, rad, s. speed signed; action [m/s, rad/s]',
    elevation: demNotice,
    license:
      'Map data © OpenStreetMap contributors, ODbL 1.0 https://www.openstreetmap.org/copyright',
  };
  save(
    single ? 'ROAM_frame.zip' : 'ROAM_dataset.zip',
    zipSync(
      {
        'run.jsonl': strToU8(lines),
        'metadata.json': strToU8(JSON.stringify(metadata, null, 2)),
        ...files,
      },
      { level: 2 },
    ),
  );
}
function choose(s) {
  panel('');
  setAim(s);
}
async function startTrial11(model) {
  if (swapping) return;
  const id = trialID,
    seed = trialSeed;
  swapping = true;
  clearKeys();
  $('loader').hidden = false;
  $('loadmsg').textContent = 'AntBot · 시험 환경 준비 중';
  let trial;
  const old = sim;
  try {
    if (id === 'hill') await loadCity(() => {});
    await new Promise((resolve) => setTimeout(resolve, 30));
    trial = scenario11(id, seed, model);
    const next = trial.sim;
    next.note = (s) => {
      if (activeTrial?.sim === next && !activeTrial.result) activeTrial.result = next.result;
      note(s);
    };
    if (view) {
      // A new physics world does not require a second texture bake on the
      // same fixed map. Streaming tiles may have a different map centre.
      if (
        view.scene.nav === next.nav ||
        (old.scene.central && next.scene.central) ||
        (old.factory && next.factory)
      ) {
        view.H = next.H;
        view.scene.nav = next.nav;
        view.follow(next);
      } else view.setup(next);
      view.setLight(next.ant.wet ? 2 : 0);
      $('light').innerHTML = icon(climates[next.ant.wet ? 2 : 0].id);
    }
    atlas = makeAtlas(next.scene);
    sim = next;
    fusionAssist = cameraAssist = false;
    cameraFrame = -1;
    activeTrial = { ...trial, job: next.job, id, seed };
    local = sim.factory ? 4 : 0;
    zone = sim.scene.center || null;
    crop = lastLookout = null;
    mapRange = sim.factory ? 48 : 105;
    mode('antbot');
    if (view) {
      view.mode = 0;
      view.elev = 0.18;
      view.zoom = 1.35;
      view.sync(sim, laser, grid);
      view.draw();
    }
    $('place').textContent = fieldTrials[courses11.indexOf(id)];
    $('credit').hidden = sim.factory;
    mapMode(!view);
    togglePause(false);
    old.world.free();
    msg((model?.name || 'P') + ' · 시드 ' + seed);
  } catch (e) {
    sim = old;
    trial?.sim.world.free();
    if (view) view.setup(old);
    msg('시험 준비 실패 · ' + e.message);
  } finally {
    $('loader').hidden = true;
    swapping = false;
    last = performance.now();
    acc = 0;
  }
}
function action(k) {
  if(k.startsWith('local-'))return changeZone(region.districts[Number(k.slice(6))]);
  if (k.startsWith('guide')) return guidedAction(k);
  if (k === 'trials') {
    panel(k);
    return;
  }
  if (k === 'repeatBC' || k === 'repeatDA') {
    trialID = 'crowd';
    trialSeed = k === 'repeatBC' ? 10100 : 10111;
    return startTrial11(k === 'repeatBC' ? base : dagger);
  }
  if (k.startsWith('scene11-') || k.startsWith('trial11-')) {
    const value = Number($('trialSeed')?.value ?? trialSeed);
    if (value < 1 || value > 999999 || !Number.isInteger(value)) {
      msg('1부터 999999 사이의 정수 시드를 넣으세요.');
      return;
    }
    trialSeed = value;
    if (k.startsWith('scene11-')) {
      trialID = k.slice(8);
      panel('trials');
      return;
    }
    return startTrial11(stock[Number(k.slice(8))]);
  }
  if (k === 'exportRL' || k === 'exportDagger') {
    const p = k === 'exportRL' ? rl : dagger;
    save(p.name + '.json', JSON.stringify(p), 'application/json');
    return;
  }
  if (k === 'rl' || k === 'dagger') {
    sim.stop();
    sim.policy = k === 'rl' ? rl : dagger;
    panel('lab');
    return;
  }
  if (k === 'antSwitch') {
    mode('antbot');
    panel('ant');
    return;
  }
  if (k === 'ant' && sim.ant) {
    panel('ant');
    return;
  }
  if (k.startsWith('payload') && sim.ant) {
    const kg = Number(k.slice(7));
    if (sim.job || sim.speed > 0.035) {
      msg('정지 상태에서 적재량을 바꿔 주세요.');
      return;
    }
    sim.configureAnt({ payloadKg: kg });
    panel('ant');
    return;
  }
  if (k.startsWith('robot-') && Object.hasOwn(fleet, k.slice(6))) return mode(k.slice(6));
  if (k.startsWith('climate') && view && !sim.factory) {
    const index = Number(k.slice(7));
    view.setLight(index);
    sim.configureAnt({ wet: index === 2 });
    $('light').innerHTML = icon(climates[index].id);
    panel('light');
    return;
  }
  if (k.startsWith('feed')) {
    channel = k.slice(4);
    $$('.channels button').forEach((b) => b.classList.toggle('active', b.dataset.act === k));
    updateFeed();
    return;
  }
  if (k === 'snapshot') return dataSave(true, true);

  if (k.startsWith('case')) {
    if (testing) return;
    testing = true;
    const index = +k.slice(4),
      controllers = [...new Set([...stock, sim.policy || null])],
      type = sim.type,
      benchConfig = sim.ant ? { ...sim.antConfig } : null;
    panel('compare');
    scores = null;
    setTimeout(async () => {
      try {
        const results = [];
        for (const controller of controllers) {
          const steps = caseSteps(index, controller, 890, type, null, benchConfig);
          try {
            while (tab === 'compare') {
              const step = steps.next();
              if (step.done) {
                results.push(step.value);
                break;
              }
              if ($('benchTime'))
                $('benchTime').textContent =
                  String(results.length + 1) +
                  '/' +
                  controllers.length +
                  ' · ' +
                  (controller?.name || '경로 추종') +
                  ' · ' +
                  step.value.toFixed(1) +
                  '초';
              await new Promise((r) => setTimeout(r, 0));
            }
            if (tab !== 'compare') return;
          } finally {
            steps.return();
          }
        }
        scores = results;
      } catch (e) {
        msg('비교 실패 · ' + e.message);
      } finally {
        testing = false;
        if (tab === 'compare') panel('compare');
        last = performance.now();
      }
    }, 85);
    return;
  }
  if (/^look[0-8]$/.test(k) && view) return setup(0, null, false, lookouts[Number(k.at(-1))]);
  if (k.startsWith('spawn')) return setup(+k.slice(5));
  if (k.startsWith('obj-')) {
    selection = k.slice(4);
    choose('place');
    return;
  }
  switch (k) {
    case 'detailRobot':
      if (sim.profile && view) {
        panel('');
        view.reset();
        view.mode = 0;
        view.zoom = 0.51;
        view.orbit = 2.48;
        view.elev = 0.16;
        mapMode(false);
      }
      break;
    case 'jointPose':
      if (sim.joints)
        save(
          'joints.json',
          JSON.stringify(
            {
              robot: sim.profile.name,
              model: sim.joints.source,
              time: sim.t,
              source: 'display-kinematics',
              jointPositionRad: sim.joints.angles,
            },
            null,
            2,
          ),
          'application/json',
        );
      break;
    case 'whybc':
      panel('whybc');
      break;
    case 'bcTrace':
      if (sim.job && sim.policy) {
        panel('');
        return;
      }
      sim.stop();
      sim.policy ||= demo;
      action('example');
      panel('whybc');
      break;
    case 'city':
      selectCity();
      break;
    case 'dong':
      setup(0);
      sim.spawn(sim.type, 7, -15, -Math.PI / 2);
      view?.reset();
      msg('앞으로 40 m · 세종대로 동쪽 횡단');
      break;
    case 'namsan':
      changeZone({ x: 435.4, z: 2069.4, yaw: -1.97270715424, n: '중구', station: '남산 오르막' });
      break;
    case 'close':
      if (tab === 'crop' && view) mapMode(false);
      panel('');
      break;
    case 'choose':
      choose('goal');
      break;
    case 'atlas':
      mapMode(true);
      choose('goal');
      break;
    case 'example':
      if (zone) {
        const q = localGoal();
        if (q) go(q);
        else msg('목적지를 직접 지정하세요.');
        break;
      }
      go(sim.factory ? { x: 5, z: -16 } : { x: 3, z: -38 });
      break;
    case 'mission':
      if (zone) {
        const q = localGoal();
        if (q) go(q, true);
        else msg('목적지를 직접 지정하세요.');
        break;
      }
      go(sim.factory ? { x: 5, z: -16 } : { x: -6, z: -65 }, true);
      break;
    case 'delivery':
      choose('delivery');
      break;
    case 'stop':
      sim.report('manual');
      panel('');
      break;
    case 'clear':
      sim.clear();
      msg('배치한 물체를 지웠습니다.');
      break;
    case 'restart':
      setup(local, zone, false, lastLookout);
      break;
    case 'restore':
      if (view) {
        view.mode = 0;
        view.reset();
      }
      mapMode(false);
      panel('');
      break;
    case 'lab':
    case 'result':
      panel(k);
      break;
    case 'compare':
      scores = null;
      panel('compare');
      break;
    case 'scores':
      save('compare.json', JSON.stringify(scores, null, 2), 'application/json');
      break;
    case 'report':
      save('result.json', JSON.stringify(sim.result, null, 2), 'application/json');
      break;
    case 'again': {
      const o = sim.result;
      sim.spawn(o.mode, o.start.x, o.start.z, o.start.yaw);
      view?.follow(sim);
      go(o.goal, o.task === 'delivery');
      break;
    }
    case 'showData':
      panel('data');
      break;
    case 'fitMine':
      if (record || !logs.length) break;
      try {
        const fitted = fit(examples(logs), 'ROAM-MyDrive');
        sim.stop();
        sim.policy = myDemo = fitted;
        panel('lab');
        msg('시범 ' + myDemo.samples + '개로 학습을 마쳤습니다.');
      } catch (e) {
        msg(e.message);
      }
      break;
    case 'demoExport':
      save('ROAM-Demo.json', JSON.stringify(demo), 'application/json');
      break;
    case 'myExport':
      if (myDemo) save('ROAM-MyDrive.json', JSON.stringify(myDemo), 'application/json');
      break;
    case 'demo':
    case 'mine':
    case 'simple':
    case 'bc':
      sim.stop();
      sim.policy = k === 'simple' ? null : k === 'demo' ? demo : k === 'mine' ? myDemo : base;
      panel('lab');
      break;
    case 'weights':
      save('policy.json', JSON.stringify(base), 'application/json');
      break;
    case 'policy':
      $('import').click();
      break;
    case 'record':
      if (!record) {
        resetRecord();
        togglePause(false);
      }
      record = !record;
      panel('data');
      break;
    case 'log':
    case 'dataset':
      dataSave(k === 'dataset');
      break;
    case 'small':
    case 'large':
      around((sim.factory ? [10, 25] : [50, 200])[k === 'small' ? 0 : 1]);
      showCrop();
      break;
    case 'whole': {
      const [x0, z0, x1, z1] = sim.scene.bounds;
      crop = { x0, z0, x1, z1 };
      showCrop();
      break;
    }
    case 'rect':
      if (!big) mapMode(true);
      choose('crop');
      break;
    case 'export':
      exportMap();
      break;
    case 'notices':
      save('licenses.txt', document.getElementById('licenses').textContent, 'text/plain');
      break;
    case 'osm':
      if (sim.factory) msg('야외에서 사용할 수 있습니다.');
      else save(region.id+'.json', JSON.stringify(sim.scene.geo), 'application/json');
      break;
  }
}
pnl.onclick = (e) => {
  const k = e.target.closest('[data-act]')?.dataset.act;
  if (k) action(k);
};
pnl.onchange = (e) => {
  if (['fusion12', 'antVision'].includes(e.target.dataset.action)) {
    fusionAssist = e.target.dataset.action === 'fusion12' && e.target.checked;
    cameraAssist = e.target.dataset.action === 'antVision' && e.target.checked;
    for (const [id, on] of [
      ['antVision', cameraAssist],
      ['fusion12', fusionAssist],
    ]) {
      const input = pnl.querySelector('[data-action="' + id + '"]');
      if (input) input.checked = on;
    }
    cameraFrame = -1;
    sim.cameraLimit = null;
  }
  if (e.target.dataset.action === 'antNoise') sim.configureAnt({ noise: e.target.checked });
  if (e.target.dataset.action === 'antWet') {
    const wet = e.target.checked;
    sim.configureAnt({ wet });
    view?.setLight(wet ? 2 : 0);
    $('light').innerHTML = icon(climates[wet ? 2 : 0].id);
  }
  if (e.target.dataset.action === 'laser') laser = e.target.checked;
  if (e.target.dataset.action === 'grade' && view) view.usePost = e.target.checked;
  if (e.target.dataset.action === 'photos') photos = e.target.checked;
  if (e.target.dataset.action === 'grid') grid = e.target.checked;
};
$('import').onchange = async (e) => {
  try {
    const file = e.target.files[0];
    if (!file) return;
    if (file.size > 16000000) throw Error('16 MB 이하의 정책을 선택하세요.');
    const m = checkPolicy(JSON.parse(await file.text()));
    m.name = String(m.name || '사용자 정책').slice(0, 48);
    sim.stop();
    sim.policy = m;
    panel('lab');
    msg('이동 정책을 불러왔습니다.');
  } catch (e) {
    msg('불러오기 실패 · ' + e.message);
  } finally {
    e.target.value = '';
  }
};
function refresh() {
  if (guide) guidedRefresh();
  if (!sim) return;
  const o = sim.pos,
    job = sim.job;
  if (sim.ant && $('antReadout')) {
    const a = sim.ant,
      w = a.wheels,
      fmt = (x, n = 2) => x.toFixed(n);
    $('antReadout').innerHTML =
      stats([
        ['주행 속도', fmt(sim.v) + ' m/s'],
        ['총질량', fmt(a.massKg, 1) + ' kg'],
        ['마찰계수 μ', fmt(a.mu)],
        ['노면 경사', fmt(a.grade * 100, 1) + '%'],
        [
          '차체 피치 / 롤',
          fmt((a.bodyPitchRad * 180) / Math.PI) + '° / ' + fmt((a.bodyRollRad * 180) / Math.PI) + '°',
        ],
        ['제동거리 추정', fmt(a.brakingM) + ' m'],
        ['소비량 추정', fmt(a.energyWh, 3) + ' Wh'],
        ...(fusionAssist
          ? [
              ['Fusion 제한', sim.cameraLimit == null ? '대기' : fmt(sim.cameraLimit) + ' m/s'],
              ['위험 점수', sim.cameraLimit == null ? '—' : fmt(sim.cameraRisk, 2)],
            ]
          : []),
        ...(cameraAssist
          ? [['RGB-D 감속', sim.cameraLimit == null ? '대기' : fmt(sim.cameraLimit) + ' m/s']]
          : []),
        ['전방 거리', fmt(sim.scan[0]) + ' m'],
        ['IMU 가속도 X', fmt(a.imu.accelMps2[0]) + ' m/s²'],
        ['IMU 각속도 Z', fmt(a.imu.gyroRps[2], 3) + ' rad/s'],
      ]) +
      '<table><thead><tr><th>바퀴</th><th>조향각</th><th>회전수</th><th>누적 틱</th></tr></thead><tbody>' +
      w
        .map(
          (o, i) =>
            '<tr><td>' +
            ['앞 왼쪽', '앞 오른쪽', '뒤 왼쪽', '뒤 오른쪽'][i] +
            '</td><td>' +
            fmt((o.steerRad * 180) / Math.PI, 1) +
            '°</td><td>' +
            fmt((o.omegaRps * 30) / Math.PI, 0) +
            ' rpm</td><td>' +
            o.ticks +
            '</td></tr>',
        )
        .join('') +
      '</tbody></table>' +
      '<h3>바퀴별 하중과 접지력</h3>' +
      w
        .map((t, i) => {
          const pct = Math.min(100, Math.max(0, t.utilization * 100));
          return (
            '<div class="forceLine"><span>' +
            ['앞 왼쪽', '앞 오른쪽', '뒤 왼쪽', '뒤 오른쪽'][i] +
            '</span><b>' +
            fmt(t.normalN, 0) +
            ' N</b><meter min="0" max="100" low="70" high="95" optimum="0" value="' +
            pct +
            '" aria-label="마찰력 사용률"></meter><span>' +
            fmt(pct, 0) +
            '%</span></div>'
          );
        })
        .join('') +
      '<small>바퀴가 지면을 누르는 힘(N)과 현재 사용 중인 마찰력의 비율입니다. 100%에서 마찰 한계에 도달합니다.</small>';
  }
  const explain = $('intentReadout');
  if (explain) {
    const a = sim.auto;
    if (!sim.job || !a.inputSI || !sim.policy) {
      explain.textContent =
        sim.job && !sim.policy
          ? '다른 제어기가 선택되어 있습니다.'
          : '예시 주행을 시작하면 여기에 판단 근거가 표시됩니다.';
    } else {
      const [angle, d, f, l, r] = a.inputSI;
      explain.innerHTML = stats([
        ['방향 오차', ((angle * 180) / Math.PI).toFixed(1) + '°'],
        ['경유지까지', d.toFixed(2) + ' m'],
        ['왼쪽 · 정면 · 오른쪽', [l, f, r].map((x) => x.toFixed(1)).join(' · ') + ' m'],
        ['전진 제안 → 제한 후', a.requested.toFixed(2) + ' → ' + a.v.toFixed(2) + ' m/s'],
        ['회전 명령', sim.action[1].toFixed(2) + ' rad/s'],
      ]);
    }
  }
  $('speed').textContent = sim.speed.toFixed(sim.profile ? 2 : 1);
  $('hits').textContent = sim.hits;
  const slope = 100 * sim.scene.grade(o.x, o.z, o.yaw);
  $('profile').hidden = sim.factory;
  if (!sim.factory) {
    $('slope').textContent = (slope > 0.05 ? '+' : '') + slope.toFixed(1) + '%';
    $('alt').textContent = sim.H(o.x, o.z).toFixed(1) + ' m';
    $('surface').textContent = {
      path: '보행로',
      park: '녹지',
      plaza: '광장',
      road: '차도',
      sidewalk: '인도',
      sidewalk_offset: '인도 · 추정',
      crossing: '횡단보도',
      water: '수면',
      ground: '일반 지면',
    }[sim.nav.surface(o)];
  }
  $('dist').textContent = sim.distance.toFixed(sim.distance < 100 ? 1 : 0) + ' m';
  $('status').textContent = paused
    ? '일시정지'
    : job
      ? job.delivery
        ? '배송 중'
        : '자동 주행'
      : sim.type === 'walk'
        ? '자유 보행'
        : '수동 주행';
  $('meter').style.width = clamp((sim.speed / robots[sim.type][2]) * 100, 3, 100) + '%';
  $('coord').textContent = sim.factory
    ? 'X ' + o.x.toFixed(1) + ' m  ·  Z ' + o.z.toFixed(1) + ' m'
    : gps(o.x, o.z)
        .map((v, i) => v.toFixed(5) + (i ? '° E' : '° N'))
        .join('  ·  ');
  $('recording').hidden = !record;
  if (record) $('recording').textContent = '●  REC   ' + (logs.length / 10).toFixed(1) + ' s';
  $('brake').hidden = !job && !aim && (!big || !view);
  const stop = aim ? '선택 끝내기' : job ? '정지' : '3D로 돌아가기';
  $('brake').classList.toggle('return', !job);
  if ($('brake').textContent.trim() !== translate(stop, document.documentElement.lang))
    $('brake').innerHTML = icon(job && !aim ? 'stop' : 'x') + ' ' + stop;
  const label =
    paused && !aim
      ? '일시정지'
      : aim === 'goal'
        ? '목적지로 쓸 지면을 누르세요'
        : aim === 'delivery'
          ? '화물을 배송할 지면을 누르세요'
          : aim === 'place'
            ? goods[selection] + ' 배치 · 놓을 곳을 누르세요'
            : aim === 'crop'
              ? '드래그해서 추출 영역을 그리세요'
              : job
                ? (job.delivery ? (job.stage ? '배송 중' : '픽업 중') : '목적지까지') +
                  ' · ' +
                  len(o, sim.route.at(-1)).toFixed(1) +
                  ' m'
                : big
                  ? view
                    ? '지도 · 드래그로 이동'
                    : '2D 지도 · WebGL 미지원'
                  : '';
  if (label !== latest) {
    latest = label;
    $('banner').innerHTML = label
      ? '<div>' + icon(paused ? 'pause' : aim ? 'focus' : job ? 'route' : 'map') + label + '</div>'
      : '';
  }
  if ($('readings'))
    $('readings').innerHTML = stats([
      ['최근접 LiDAR', sim.near.toFixed(2) + ' m'],
      ['기록 프레임', logs.length + ' / 18,000'],
      ['센서 영상', captured + ' 세트'],
    ]);
  if ($('extent') && crop)
    $('extent').innerHTML = stats([
      ['크기', (crop.x1 - crop.x0).toFixed(1) + ' × ' + (crop.z1 - crop.z0).toFixed(1) + ' m'],
      ['중심 X, Z', ((crop.x0 + crop.x1) / 2).toFixed(1) + ', ' + ((crop.z0 + crop.z1) / 2).toFixed(1)],
    ]);
}
function renderMaps() {
  if (!sim) return;
  if (big)
    mapDraw(plan, atlas, sim, focus, wide, tab === 'crop' || aim === 'crop' ? crop : null, true, laser);
  else mapDraw(mini, atlas, sim, sim.pos, mapRange, tab === 'crop' ? crop : null, false);
}
function marker() {
  const pin = $('pin');
  pin.hidden = true;
  if (big || aim || tab || !sim.job || !view) return;
  const dest = sim.route.at(-1),
    d = len(dest, sim.pos),
    pos = view.screen(dest.x, sim.H(dest.x, dest.z) + 2.25, dest.z);
  if (pos.inside && pos.y > 130 && d > 3) {
    pin.hidden = false;
    pin.style.left = pos.x + 'px';
    pin.style.top = pos.y + 'px';
    pin.innerHTML =
      icon('pin') +
      (sim.job.delivery && !sim.job.stage ? '픽업' : '목적지') +
      ' <b>' +
      d.toFixed(1) +
      ' m</b>';
  }
}
function clearKeys() {
  keys = {};
  stick = [0, 0];
  boost = false;
  $('nub').style.transform = '';
}
function stop() {
  if (aim) {
    setAim('');
    return;
  }
  if (tab === 'crop') panel('');
  if (sim.job) {
    sim.report('manual');
    return;
  }
  if (big && view) mapMode(false);
}
function cycle() {
  if (aim === 'crop' || tab === 'crop') {
    setAim('');
    panel('');
  }
  if (!view) {
    mapMode(true, wide > 100 ? 60 : 340);
    return;
  }
  if (!big) view.mode = (view.mode + 1) % 3;
  view.reset();
  mapMode(false);
  msg(modes[view.mode]);
}
$('pause').onclick = () => togglePause();
$('brake').onclick = stop;
$('camera').onclick = cycle;
$('rate').onclick = () => {
  if (!sim.profile) return;
  timeScale = timeScale === 1 ? 4 : timeScale === 4 ? 8 : 1;
  $('rate').textContent = timeScale + '×';
  msg('시뮬레이션 시간 ' + timeScale + '배');
};
for (let id of ['places', 'help', 'fleet']) $(id).onclick = () => panel(tab === id ? '' : id);
$$('[data-tab]').forEach(
  (b) =>
    (b.onclick = () => {
      const t = b.dataset.tab;
      if (tab === t) {
        action('close');
        return;
      }
      if (tab === 'crop' && t !== 'crop' && view) mapMode(false);
      if (t === 'crop') {
        around(sim.factory ? 20 : 100);
        showCrop();
      } else panel(t);
    }),
);
$$('[data-type]').forEach((b) => (b.onclick = () => mode(b.dataset.type)));
$('plus').onclick = () => {
  mapRange = Math.max(18, mapRange / 1.6);
  renderMaps();
};
$('minus').onclick = () => {
  mapRange = Math.min(1600, mapRange * 1.6);
  renderMaps();
};
$('expand').onclick = () => mapMode(true);
function keyboard(e, on) {
  if (document.getElementById('city-map')?.open || swapping || !sim || e.metaKey || e.ctrlKey || e.altKey)
    return;
  const k = e.code;
  if (k === 'Space' || k.startsWith('Arrow')) e.preventDefault();
  keys[k] = on;
  if (!on || e.repeat) return;
  if (k === 'KeyC') cycle();
  if (k === 'KeyP') togglePause();
  if (k === 'KeyM') {
    if (aim === 'crop' || tab === 'crop') {
      setAim('');
      panel('');
    }
    mapMode(!big);
  }
  if (k === 'Escape') cancel();
  if (k === 'KeyR') view?.reset();
  if (k === 'Space') {
    if (guide) {
      if (guide.step === 'collect' || guide.step === 'test') togglePause();
      return;
    }
    if (sim.job) sim.report('manual');
    sim.v = sim.w = 0;
    clearKeys();
  }
}
onkeydown = (e) => keyboard(e, true);
onkeyup = (e) => keyboard(e, false);
onblur = clearKeys;
const pads = $('stick');
let down = null;
function moved(e) {
  if (down !== e.pointerId) return;
  const b = pads.getBoundingClientRect(),
    x = e.clientX - b.left - b.width / 2,
    y = e.clientY - b.top - b.height / 2,
    s = Math.max(b.width * 0.31, Math.hypot(x, y));
  stick = [-y / s, -x / s];
  $('nub').style.transform = 'translate(' + (x / s) * 31 + 'px,' + (y / s) * 31 + 'px)';
}
pads.onpointerdown = (e) => {
  down = e.pointerId;
  pads.setPointerCapture(down);
  moved(e);
};
pads.onpointermove = moved;
pads.onlostpointercapture = () => {
  stick = [0, 0];
  down = null;
  $('nub').style.transform = '';
};
$('gas').onpointerdown = (e) => {
  boost = true;
  $('gas').setPointerCapture(e.pointerId);
};
$('gas').onlostpointercapture = () => (boost = false);
function pointAt(cv, x, y) {
  if (cv === field) return view.pick(x, y);
  const b = cv.getBoundingClientRect(),
    c = cv === mini ? sim.pos : focus,
    s = (cv === mini ? mapRange : wide) / b.width;
  return { x: c.x + (x - b.x - b.width / 2) * s, z: c.z + (y - b.y - b.height / 2) * s };
}
function cropRect(a, b) {
  const [x0, z0, x1, z1] = sim.scene.bounds;
  return {
    x0: clamp(Math.min(a.x, b.x), x0, x1),
    x1: clamp(Math.max(a.x, b.x), x0, x1),
    z0: clamp(Math.min(a.z, b.z), z0, z1),
    z1: clamp(Math.max(a.z, b.z), z0, z1),
  };
}
for (const cv of [field, plan, mini]) {
  let start = null,
    zoom = null;
  cv.onpointerdown = (e) => {
    if (start && start.id !== e.pointerId && aim !== 'crop' && cv !== mini) {
      cv.setPointerCapture(e.pointerId);
      zoom = {
        id: e.pointerId,
        x: e.clientX,
        y: e.clientY,
        d: Math.max(1, Math.hypot(start.x - e.clientX, start.y - e.clientY)),
        wide,
        scale: view?.zoom,
        height: view?.mapHeight,
      };
      start.moved = true;
      return;
    }
    if (start || !sim || e.button > 0) return;
    cv.setPointerCapture(e.pointerId);
    start = {
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      a: view?.orbit,
      b: view?.elev,
      focus: { ...focus },
      p: pointAt(cv, e.clientX, e.clientY),
      moved: false,
    };
  };
  cv.onpointermove = (e) => {
    if (start && zoom) {
      if (e.pointerId === start.id) {
        start.x = e.clientX;
        start.y = e.clientY;
      }
      if (e.pointerId === zoom.id) {
        zoom.x = e.clientX;
        zoom.y = e.clientY;
      }
      const q = zoom.d / Math.max(1, Math.hypot(start.x - zoom.x, start.y - zoom.y));
      if (cv === plan) wide = clamp(q * zoom.wide, 10, Math.max(1750, (1600 * innerWidth) / innerHeight));
      else if (view?.mode === 2) view.mapHeight = clamp(q * zoom.height, 6, 240);
      else if (view) view.zoom = clamp(q * zoom.scale, 0.48, 3.8);
      renderMaps();
      return;
    }
    if (!start || e.pointerId !== start.id) return;
    let dx = e.clientX - start.x,
      dy = e.clientY - start.y;
    if (!start.moved && Math.hypot(dx, dy) < 5) return;
    start.moved = true;
    if (aim === 'crop' && cv === plan) {
      crop = cropRect(start.p, pointAt(cv, e.clientX, e.clientY));
      renderMaps();
    } else if (cv === plan) {
      focus = {
        x: clamp(start.focus.x - (dx * wide) / innerWidth, atlas.x0, atlas.x1),
        z: clamp(start.focus.z - (dy * wide) / innerWidth, atlas.z0, atlas.z1),
      };
      renderMaps();
    } else if (cv === field) {
      view.orbit = start.a + dx * 0.006;
      view.elev = clamp(start.b - dy * 0.004, -0.28, 1);
    }
  };
  cv.onpointerup = (e) => {
    if (!start || start.id !== e.pointerId) return;
    const s = start;
    start = null;
    if (aim === 'crop' && cv === plan) {
      const r = cropRect(s.p, pointAt(cv, e.clientX, e.clientY));
      if (r.x1 - r.x0 < 2 || r.z1 - r.z0 < 2) {
        msg('가로와 세로를 각각 2 m 이상 선택하세요.');
        return;
      }
      crop = r;
      setAim('');
      panel('crop');
      return;
    }
    if (s.moved) return;
    if (tab && !aim) {
      action('close');
      return;
    }
    if (cv === mini && !aim) {
      mapMode(true);
      return;
    }
    const p = pointAt(cv, e.clientX, e.clientY);
    if (!p) {
      msg('하늘 대신 지면을 눌러 주세요.');
      return;
    }
    if (aim === 'place') {
      if (!sim.place(selection, p.x, p.z))
        msg('빈 공간에 놓아 주세요. 물체 96개, 보행자 100명까지 가능합니다.');
      else msg(goods[selection] + ' 배치 완료');
      return;
    }
    go(p, aim === 'delivery');
  };
  cv.onlostpointercapture = () => {
    start = null;
    zoom = null;
  };
  cv.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      const q = Math.exp(clamp(e.deltaY, -180, 180) * 0.0018);
      if (cv === plan) wide = clamp(wide * q, 10, Math.max(1750, (1600 * innerWidth) / innerHeight));
      else if (cv === mini) mapRange = clamp(mapRange * q, 18, 1600);
      else if (view.mode === 2) view.mapHeight = clamp(view.mapHeight * q, 6, 240);
      else view.zoom = clamp(view.zoom * q, 0.48, 3.8);
      renderMaps();
    },
    { passive: false },
  );
}
function logFrame() {
  const o = sim.sample(true);
  if (photos && view && captured < 300 && sim.frame % 30 === 0) {
    const obs = readSensor();
    attach(o, shots, logs.length, obs);
    updateFeed(obs);
    captured++;
  }
  logs.push(o);
  if (logs.length >= 18000) {
    record = false;
    msg('최대 기록 프레임에 도달했습니다.');
    if (tab === 'data') panel('data');
  }
}
let last = 0,
  acc = 0;
let lastDraw = 0;
// Both interactive WebGL and the software rasterizer run the same 60 Hz physics.
// Give software rendering its own clock. It must keep working in browser views
// that suspend animation frames while the user is operating a native menu.
function schedule() {
  if (view?.scene.cpu) {
    const delay =
      swapping || tab === 'places' || document.getElementById('city-map')?.open
        ? 80
        : Math.max(8, (sim.speed > 0.05 ? 30 : 50) - (performance.now() - last));
    setTimeout(() => tick(performance.now()), delay);
  } else requestAnimationFrame(tick);
}
function tick(time) {
  acc += Math.max(0, Math.min(0.28, (time - (last || time)) / 1000)) * timeScale;
  last = time;
  if (
    swapping ||
    (testing && tab === 'compare') ||
    tab === 'fleet' ||
    tab === 'places' ||
    document.getElementById('city-map')?.open
  ) {
    acc = 0;
    schedule();
    return;
  }
  if (!paused && (!document.hidden || keys.KeyW || keys.KeyS || stick[0] || stick[1])) {
    let forward = +!!(keys.KeyW || keys.ArrowUp) - !!(keys.KeyS || keys.ArrowDown),
      turn = +!!(keys.KeyA || keys.ArrowLeft) - !!(keys.KeyD || keys.ArrowRight);
    while (acc >= 1 / 60) {
      if (guide) {
        acc -= 1/60;
        guidedStep();
        continue;
      }
      const drive = forward || stick[0],
        yaw = turn || stick[1];
      if ((cameraAssist || fusionAssist) && view && sim.ant && sim.job) {
        if (
          sim.cameraLimit == null ||
          cameraFrame < 0 ||
          sim.frame < cameraFrame ||
          sim.frame - cameraFrame >= (fusionAssist ? 12 : 30)
        ) {
          const obs = readSensor();
          if (fusionAssist) {
            const pixels = obs.canvas.getContext('2d').getImageData(0, 0, 320, 180).data;
            const prev =
              sim.cameraLimit != null && cameraFrame >= 0 && sim.frame - cameraFrame === 12
                ? previousImage
                : null;
            const out = fullGuard12(pixels, obs.depth, sim.scan, sim.v, prev);
            previousImage = out.frame;
            sim.cameraLimit = out.cap;
            sim.cameraRisk = out.risk;
          } else {
            const risk = visionRisk(obs);
            sim.cameraRisk = risk;
            sim.cameraLimit = visionLimit(risk);
          }
          cameraFrame = sim.frame;
        }
      } else sim.cameraLimit = null;
      if (activeTrial?.sim === sim && sim.job && sim.job === activeTrial.job && !drive && !yaw)
        activeTrial.step();
      else sim.step(drive, yaw, boost || keys.ShiftLeft || keys.ShiftRight);
      acc -= 1 / 60;
      if (record && sim.frame % 6 === 0) logFrame();
    }
  } else acc = 0;
  if (!big && view && (!view.scene.cpu || time - lastDraw > (sim.speed > 0.05 ? 16 : 44))) {
    lastDraw = time;
    view.sync(sim, laser, grid);
    view.draw();
    marker();
  }
  if (tab === 'data' && view && !paused && time - lastSensor > 670) updateFeed();
  if (time - lastRender > 90) {
    refresh();
    renderMaps();
    if (
      !big &&
      !aim &&
      !tab &&
      !sim.factory &&
      !sim.job &&
      !paused &&
      sim.speed > 0.1 &&
      time - lastSwap > 4000
    ) {
      const [a, b, c, d] = sim.scene.bounds,
        { x, z } = sim.pos;
      if (Math.min(x - a, z - b, c - x, d - z) < 64) {
        changeZone({ x, z, continue: true, n: '이동 중' }, true);
      }
    }
    lastRender = time;
  }
  schedule();
}
async function run() {
  if(regional)$('loadmsg').textContent=regionTitle[regionalId]+' · 3D';
  await Promise.all([init(), preload(),regional?loadRegion(regionalId):null]);
  if(regional){
    const a=document.createElement('a');
    a.id='land-credit';a.href='https://esa-worldcover.org/en/data-access';
    a.target='_blank';a.rel='noopener';a.title=coverCredit;a.textContent='© ESA WorldCover 2021';
    $('credit').after(a);
  }
  const start=regional?(region.districts[Number(params14.get('start'))]||region.districts[0]):null;
  const launch=()=>start?setup(-1,start):setup(0);
  try {
    view = new View(field);
  } catch (e) {
    console.warn(e);
    view = null;
  }
  try {
    launch();
    if (view) {
      view.sync(sim, false, false);
      view.draw();
    }
  } catch (e) {
    if (!view) throw e;
    console.error(e);
    view = null;
    launch();
    msg('3D 장면 오류 · ' + e.message);
  }
  if (!regional && new URLSearchParams(location.search).get('example') === 'antbot') {
    resetGuidedScene();
    mode('antbot');
    guide = {step:'ready',results:[]};
    togglePause(true);
    panel('guided');
    $('toast').hidden=true;
  }
  $('loader').hidden = true;
  window.onresize = () => {
    view?.resize();
    renderMaps();
  };
  schedule();
}
run().catch((e) => {
  $('loadmsg').textContent = '실행 오류 · ' + e.message;
  console.error(e);
});

$('changeCity').onclick = selectCity;
