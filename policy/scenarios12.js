import {active,areaRegion} from '../regions/runtime.js';
// Deterministic local AntBot replay. Browser and CLI use the same stepper.
// installCity(...) once before running. All coordinates are in the scene's
// projected metre frame, so a replay can be rendered without registration.
import { layout, gps, len, rng, clamp } from '../layout.js';
import { Planner, drive, base, brakeLimit, yieldLimit } from '../nav.js';
import { driveAnt, measureAnt, makeAnt, antSettings, noisyRange } from '../ant.js';
import rl from './rl11.json' with { type: 'json' };
import dagger from './dagger11.json' with { type: 'json' };

const anchors = {
  // district centre x/z, route midpoint x/z, heading in radians
  gwanghwamun: [7, -15, 7, -19, 0],
  gangnam: [4538.4, 8271.1, 4392.37, 8338.38, .343],
  hongdae: [-4507.7, 1582, -4553.46, 1514.74, 1.1089],
  yeouido: [-4630.6, 5589.3, -4671.4, 5541.1, .6442],
};
const extraRoutes={
  "daegu": [
    -431.6,
    1221.3,
    -400.95,
    1201.3000000000002,
    2.8444561189808506
  ],
  "suseong": [
    1796.8,
    5715.8,
    1846.9,
    5698.15,
    -0.10716730245658025
  ],
  "dongdaegu": [
    2486.3,
    153.1,
    2474.05,
    156.3,
    1.826310998513305
  ],
  "knu": [
    962.1,
    -967.7,
    969.5,
    -966.55,
    1.422131731294261
  ],
  "duryu": [
    -3717.6,
    3272.7,
    -3716.45,
    3284.1,
    -1.3909428270024184
  ],
  "seongju": [
    4767,
    88.3,
    4443.35,
    414.6,
    0.8172345368245315
  ],
  "gacheon": [
    -5677.3,
    3991.7,
    -5638.25,
    3937.6499999999996,
    -2.5223693345120592
  ],
  "geumsu": [
    -4987,
    287.8,
    -4978.75,
    270.6,
    2.4254920910660047
  ]
};
const models = { P: null, 'ROAM-BC': base, 'ROAM-DAgger': dagger, 'ROAM-RL': rl, 'ROAM-Fusion': rl };
const densities = { crowd30: 30, crowd60: 60, crowd100: 100, blind: 45, detour: 60 };
export const areas12 = Object.keys(anchors), cases12 = Object.keys(densities), policies12 = Object.keys(models);
const DT = 1 / 60, R = .48, bins = 120 / (2 * Math.PI);
const sin = Float64Array.from({ length: 120 }, (_, i) => Math.sin(i / bins));
const cos = Float64Array.from({ length: 120 }, (_, i) => Math.cos(i / bins));
const cache = new Map();

export function route12(area) {
  if (areaRegion(area)!==active.id)throw Error('Load the requested region first');
  if (!areas12.includes(area) && !Object.hasOwn(extraRoutes,area)) throw new RangeError('Area ' + area);
  if (cache.has(area)) return cache.get(area);
  const [X, Z, x, z, yaw] = anchors[area] || extraRoutes[area];
  const center = area === 'gwanghwamun' ? null : { x: X, z: Z };
  const scene = layout('seoul', center), nav = new Planner(scene);
  const c = Math.cos(yaw), s = Math.sin(yaw);
  const pt = (i, j) => ({ x: x + c * i - s * j, z: z - s * i - c * j });
  const free = (p) => {
    const k = nav.idx(p);
    return !nav.raw[k] && nav.surfaces[k] !== 3 && nav.surfaces[k] !== 8;
  };
  const surfaces = {};
  for (let j = -8; j <= 8; j += .5) {
    const p = pt(0, j), surface = nav.surface(p);
    if (!free(p) || !nav.surfaces[nav.idx(p)]) throw Error('Invalid route ' + area);
    surfaces[surface] = (surfaces[surface] || 0) + 1;
  }
  // Surface cells of the occupied grid within the test corridor. Only the
  // rim is needed because motion ends on first contact.
  const walls = [];
  const { raw, w } = nav, at = nav.idx({ x, z });
  for (let a = -27; a <= 27; ++a) for (let b = -27; b <= 27; ++b) {
    const k = at + a + w * b;
    if (!raw[k] || raw[k+1] && raw[k-1] && raw[k+w] && raw[k-w]) continue;
    const p = nav.pt(k), i = (p.x - x) * c - (p.z - z) * s, j = -(p.x - x) * s - (p.z - z) * c;
    if (Math.abs(i) <= 6 && Math.abs(j) <= 12) walls.push({ ...p, r: nav.k * .71, h: 1.8, mapped: true });
  }
  // Nonintersecting lanes outside the crossing zone. Prefer labelled paths.
  const lanes = [];
  for (let side of [-1, 1]) for (let a = 0; a <= 16; ++a) for (let b = -4; b <= 4; ++b) {
    const i = (3.6 + a * 1.06) * side, j = b * 4.7;
    let score = 0, ok = true;
    for (let d = -1.8; d <= 1.81; d += .3) {
      const p = pt(i, j + d);
      if (!free(p) || nav.base[nav.idx(p)]) { ok = false; break; }
      if (nav.surfaces[nav.idx(p)]) score++;
    }
    if (ok) lanes.push({ i, j, score: score - .12 * Math.hypot(i, j) });
  }
  const route = { center, scene, nav, pt, yaw, c, s, walls, lanes, surfaces,
    midpoint: gps(x, z), grade: scene.grade(x, z, yaw) };
  cache.set(area, route);
  return route;
}

function walkers(route, course, random) {
  const people = [], { pt, s, c } = route;
  function lane(i, j, across, reach, speed, start, delay = 0) {
    const u = across ? c : -s, v = across ? -s : -c, p = pt(i, j);
    const dir = Math.sign(speed);
    people.push({ x: p.x + u * start, z: p.z + v * start, vx: delay ? 0 : u * speed,
      vz: delay ? 0 : v * speed, yaw: Math.atan2(-u * dir, -v * dir), speed: Math.abs(speed),
      r: .32, h: 1.52 + .38 * random(), id: people.length, type: 'walk',
      color: [0x303a54, 0x914943, 0xc7b692, 0x5b7774, 0x827980, 0xb38f72][Math.floor(random() * 6)],
      x0: p.x, z0: p.z, u, v, rate: speed, offset: start, reach, delay, across, pause: across ? 3 + 3 * random() : 0 });
  }
  const count = densities[course], detour = course === 'detour', blind = course === 'blind';
  const js = detour ? [-5, -3.4, 3.5, 5.1] : blind ? [-4.9, -3.2, 3.4, 5.2] :
    Array.from({ length: count / 10 }, (_, i) => 11 * ((i + .5) / (count / 10) - .5));
  if (blind) lane(0, .34, true, 2.54, 1.55 + .55 * random(), -2.45, 2.2 + random() * 2.3);
  for (const j of js) lane(0, j + .24 * (random() - .5), true, 2.5,
    (random() < .5 ? -1 : 1) * (.78 + random() * .92), random() * 5 - 2.5);
  const order = route.lanes.map(l => ({ ...l, priority: l.score + 9 * random() })).sort((a,b) => b.priority-a.priority);
  for (const { i, j } of order) {
    if (people.length >= count) break;
    lane(i, j, false, 1.8, (random() < .5 ? -1 : 1) * (.6 + .8 * random()), 3.6 * (random() - .5));
  }
  if (people.length !== count) throw Error('Insufficient walkable lanes ' + people.length);
  return people;
}

// Restrict each ray/disc test to the disc's projected angular span.
function scan12(s) {
  const { scan, pos } = s, c = Math.cos(pos.yaw), sn = Math.sin(pos.yaw);
  scan.fill(30);
  for (const p of s.discs) {
    const x = p.x - pos.x, z = p.z - pos.z, d2 = x*x + z*z;
    if (d2 > 31*31) continue;
    const f = -sn*x - c*z, l = -c*x + sn*z;
    const angle = Math.atan2(l, f) * bins, span = Math.asin(Math.min(1, p.r / Math.sqrt(d2))) * bins;
    for (let a = Math.ceil(angle - span); a <= angle + span; ++a) {
      const i = (a + 120) % 120, cross = f * sin[i] - l * cos[i];
      const d = f * cos[i] + l * sin[i] - Math.sqrt(Math.max(0, p.r*p.r - cross*cross));
      if (d < scan[i]) scan[i] = d;
    }
  }
  for (let i = 0; i < 120; i++) scan[i] = noisyRange(s.ant, s.frame, i, scan[i]);
}

export function scenario12(area, course, seed, policy, { fusion, observe } = {}) {
  const external = policy === 'ONNX';
  if (!cases12.includes(course) || (!external && !policies12.includes(policy)) || !Number.isInteger(seed))
    throw new RangeError('Invalid benchmark condition');
  if (policy === 'ROAM-Fusion' && typeof fusion !== 'function') throw Error('Missing sensor guard');
  const local = route12(area), { center, scene, pt, yaw, walls } = local;
  const random = rng(Math.imul(seed, 7919) + cases12.indexOf(course) * 6179 + [...areas12,...Object.keys(extraRoutes)].indexOf(area) * 79193);
  const pos = { ...pt(.8 * (random() - .5), -8), yaw: yaw + random() * 1.2 - .6 };
  pos.y = scene.height(pos.x, pos.z);
  const goal = pt(.8 * (random() - .5), 8);
  const antConfig = antSettings(undefined, { wet: random() < .3, payloadKg: Math.floor(21 * random()) });
  const people = walkers(local, course, random), items = walls.slice(), route = [];
  if (course === 'blind') items.unshift({ ...pt(-2.0, -1.05), r: .72, h: 2.05 });
  if (course === 'detour') {
    const side = (random() < .5 ? -1 : 1) * 2.04;
    items.unshift({ ...pt(0, 0), r: .74, h: 1.6 });
    if (!external) route.push(pt(side, -2.15), pt(side, 2.15));
  }
  route.push(goal);
  const s = { area, course, seed, policy, scene, center, pos, route, goal, items, people, discs: people.concat(items),
    antConfig, ant: makeAnt(seed, antConfig), joints: { angles: new Float64Array(40) },
    t: 0, frame: 0, v: 0, w: 0, scan: new Float32Array(120), distance: 0, hardBrakes: 0, minGap: Infinity,
    result: null, waypoint: 0, cmd: null, cap: 2 };
  let braking = false, stopped = 0;
  const history = new Float64Array(12);
  function control() {
    scan12(s);
    if (s.waypoint < route.length - 1 && len(pos, route[s.waypoint]) < .8) ++s.waypoint;
    const cmd = drive(models[policy], pos, route[s.waypoint], s.scan, 2);
    cmd.w = clamp(cmd.w, -1.1, 1.1);
    cmd.v = Math.min(cmd.v, brakeLimit(s.scan, cmd.w, R), yieldLimit(s.scan, R, s.ant.decelMps2, s.w));
    if (len(pos, goal) < .25) cmd.v = cmd.w = 0;
    if (observe) observe(s, cmd);
    if (policy === 'ROAM-Fusion' && s.frame % 12 === 0) s.cap = fusion(s, cmd);
    if (!Number.isFinite(s.cap)) throw Error('Invalid speed cap');
    cmd.v = Math.min(cmd.v, s.cap);
    s.cmd = cmd;
  }
  // External policies receive only the final goal, robot motion and a fresh
  // scan. There are no teacher waypoints, braking rules or goal-stop commands.
  let sampled = -1;
  function sampleExternal() {
    if (!external || s.result || s.frame % 6) throw Error('Unexpected observation request');
    scan12(s);
    sampled = s.frame;
  }
  function step(action) {
    if (s.result) return false;
    if (external) {
      if (s.frame % 6 === 0) {
        if (sampled !== s.frame || action?.length !== 2 ||
            !Number.isFinite(action[0]) || !Number.isFinite(action[1]))
          throw Error('Expected a fresh observation and two finite model outputs');
        s.cmd = {v: clamp(action[0], 0, 2), w: clamp(action[1], -1.1, 1.1)};
      }
    } else if (s.frame && s.frame % 6 === 0) control();
    driveAnt(s, s.cmd, scene.grade(pos.x, pos.z, pos.yaw), DT);
    pos.yaw += s.w * DT;
    pos.x -= Math.sin(pos.yaw) * s.v * DT;
    pos.z -= Math.cos(pos.yaw) * s.v * DT;
    pos.y = scene.height(pos.x, pos.z);
    s.distance += Math.abs(s.v) * DT;
    s.t = ++s.frame * DT;
    measureAnt(s, s.v * DT, false, DT);
    if (Math.abs(s.v) < .04) ++stopped;
    // Average over two control periods. A single motor correction should
    // not become its own hard-braking event.
    const slot = s.frame % history.length;
    const acceleration = (s.v - history[slot]) / (history.length * DT);
    history[slot] = s.v;
    if (acceleration < -1.65 && !braking) { ++s.hardBrakes; braking = true; }
    if (acceleration > -.8) braking = false;
    let hit = '';
    for (const p of s.discs) {
      if (p.type === 'walk' && s.t >= p.delay) {
        p.offset += p.rate * DT;
        if (Math.abs(p.offset) > p.reach) {
          p.rate = -p.rate;
          p.delay = s.t + p.pause;
          p.offset = Math.sign(p.offset) * (2 * p.reach - Math.abs(p.offset));
          p.yaw = Math.atan2(-p.u * p.rate, -p.v * p.rate);
        }
        p.x = p.x0 + p.u * p.offset;
        p.z = p.z0 + p.v * p.offset;
        p.vx = p.delay > s.t ? 0 : p.u * p.rate;
        p.vz = p.delay > s.t ? 0 : p.v * p.rate;
      }
      const dx = p.x - pos.x, dz = p.z - pos.z, d2 = dx*dx + dz*dz;
      if (d2 > (s.minGap + R + p.r) ** 2) continue;
      s.minGap = Math.sqrt(d2) - R - p.r;
      if (s.minGap <= 0) hit = p.type === 'walk' ? 'person' : p.mapped ? 'map' : 'item';
    }
    const status = hit ? 'contact' : len(pos, goal) < .25 && Math.abs(s.v) < .04 ? 'success' :
      s.frame >= 35*60 ? 'timeout' : '';
    if (!status) return true;
    s.result = { area, course, seed, policy, status, hit, t: s.t, distance: s.distance, minGap: s.minGap,
      hardBrakes: s.hardBrakes, energyWh: s.ant.energyWh, remaining: len(pos, goal), wet: +antConfig.wet,
      payloadKg: antConfig.payloadKg, endSpeed: Math.abs(s.v), stopTime: stopped * DT };
    return false;
  }
  if (!external) control();
  return { sim: s, step, goal, sampleExternal };
}

export function run12(...args) {
  const { sim, step } = scenario12(...args);
  while (step()) { /* fixed simulation clock */ }
  return sim.result;
}
