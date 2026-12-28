// Re-run the 60 Hz planar benchmark once. Both the browser and offline camera
// can seek its states without feeding a rendered frame back to the controller.
import * as T from 'three';
import { fleet } from './fleet.js';
import { areas12, cases12, policies12, route12, scenario12 } from './policy/scenarios12.js';
import fusion from './policy/fusion12.js';

export function replayOptions12(input = {}) {
  const read = (key, fallback) => (input.get ? input.get(key) : input[key]) ?? fallback;
  const area = read('area', 'gwanghwamun'),
    course = read('course', 'crowd30');
  const policy = read('policy', 'ROAM-Fusion'),
    seed = read('seed', 12100);
  if (
    !areas12.includes(area) ||
    !cases12.includes(course) ||
    !policies12.includes(policy) ||
    !/^121[0-9]{2}$/.test(String(seed))
  ) {
    throw new RangeError('등록된 지역과 주행 조건, 정책, 시드(12100~12199)를 선택해 주세요.');
  }
  return { area, course, policy, seed: Number(seed) };
}

export function captureFrame(sim, tape) {
    const people = new Float64Array(sim.people.length * 4);
    for (const p of sim.people) {
      const i = 4 * p.id;
      people[i] = p.x;
      people[i + 1] = p.z;
      people[i + 2] = p.yaw;
      people[i + 3] = Math.hypot(p.vx, p.vz);
    }
    const { frame, t, pos, v, w, distance, minGap, hardBrakes, ant, scan, joints, waypoint, cap } = sim;
    const { pitchRad, rollRad, energyWh } = ant;
    tape.push({
      frame,
      t,
      pos: { ...pos },
      v,
      w,
      speed: Math.abs(v),
      distance,
      minGap,
      hardBrakes,
      cap,
      ant: { pitchRad, rollRad, energyWh },
      scan: scan.slice(),
      joints: { angles: joints.angles.slice() },
      people,
      route: sim.route.slice(waypoint),
    });
}

function record({ area, course, seed, policy }) {
  const { sim, step } = scenario12(area, course, seed, policy, { fusion });
  const tape = [];
  do {
    captureFrame(sim, tape);
    if (sim.result) break;
    step(); // The step returning false still produces the terminal frame.
  } while (true);
  return { tape, sim };
}

// Only the additional blind-corner and detour obstacles have visual proxies.
// The mapped discs already correspond to permanent scenery in View.setup.
function addOccluder(view, H, { x, z, r, h }) {
  const group = new T.Group();
  group.position.set(x, H(x, z), z);
  group.userData.semantic = 'obstacle';
  for (const [bottom, top, color] of [
    [0, 0.09, 0x35434a],
    [0.09, 0.7, 0xbd6b34],
    [0.7, 0.77, 0xf3e3c5],
    [0.77, 0.86, 0xbf6631],
    [0.86, 0.93, 0xf3e3c5],
    [0.93, 1, 0xc16a37],
  ]) {
    const part = new T.Mesh(
      new T.CylinderGeometry(r, r, h * (top - bottom), 32, 1, top < 1),
      new T.MeshStandardMaterial({ color, roughness: 0.71 }),
    );
    part.position.y = (h * (top + bottom)) / 2;
    part.castShadow = part.receiveShadow = true;
    group.add(part);
  }
  view.scene.add(group);
}

export function createReplay12(view, input) {
  const options = replayOptions12(input);
  return replayTape(view, options, record(options));
}

export function replayTape(view, options, { tape, sim }) {
  const { scene, nav } = route12(options.area);
  const { goal, antConfig, result } = sim;
  const H = scene.height;
  const obstacles = sim.items.filter((o) => !o.mapped);
  const profile = fleet.antbot;
  const pedestrians = () => sim.people.map(({ id, type, r, h }) => ({ id, type, r, h }));
  const frames = tape.length - 1;
  const state = {
    ...options,
    type: 'antbot',
    profile,
    radius: profile.radius,
    height: profile.height,
    laserHeight: profile.laser,
    scene,
    nav,
    H,
    goal,
    antConfig,
    people: pedestrians(),
    traffic: [],
    items: [],
    factory: false,
    // Only the third-person camera uses this ray. The policy reads the
    // original analytic scans stored at each frame, never this camera query.
    scanRay(from, dir, far) {
      for (let distance = 0.25; distance < far; distance += 0.1) {
        const x = from.x + dir.x * distance,
          z = from.z + dir.z * distance;
        if (nav.raw[nav.idx({ x, z })]) return distance;
        for (const o of obstacles) {
          if ((x - o.x) ** 2 + (z - o.z) ** 2 <= o.r ** 2 && from.y + dir.y * distance < H(x, z) + o.h)
            return distance;
        }
      }
      return far;
    },
  };
  function seek(index) {
    if (!Number.isFinite(index)) throw new RangeError('Invalid frame');
    const n = Math.max(0, Math.min(frames, Math.round(index)));
    const { people, ...pose } = tape[n];
    // View stores a gait phase per pedestrian. Rebind on rewind so that an
    // additional playback starts from the same phase and owns no old rigs.
    if (n < state.frame) state.people = pedestrians();
    Object.assign(state, pose);
    for (const p of state.people) {
      const i = 4 * p.id;
      p.x = people[i];
      p.z = people[i + 1];
      p.yaw = people[i + 2];
      p.speed = people[i + 3];
    }
    state.result = n === frames ? result : null;
    return state;
  }
  view.setup(seek(0));
  view.setLight(antConfig.wet ? 2 : 0);
  for (const o of obstacles) addOccluder(view, H, o);
  return { frames, result, state, seek, options };
}
