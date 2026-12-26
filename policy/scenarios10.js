// Paired AntBot courses. Only measured lidar reaches the controller.
// Hill uses installCity(citydata/seoul.bin) beforehand, just like the app.
import R from '@dimforge/rapier3d-compat';
import { Sim } from '../sim.js';
import { rng, len } from '../layout.js';
import { checkPolicy } from '../nav.js';

export const courses10 = ['plaza', 'crowd', 'crossing', 'barrier', 'wet', 'hill', 'loaded', 'indoor'];
const hill = { x: 435.4, z: 2069.4, yaw: -1.97270715424 };
const templates = new Map();

// Cache the complete, settled static world only. Every episode restores independent
// Rapier handles and re-seeds walking agents. No trajectory is precomputed.
function freshWorld(zone, seed) {
  if (!templates.has(zone)) {
    const s = new Sim(
      zone === 'indoor' ? 'factory' : 'seoul',
      781,
      zone === 'hill' ? { x: hill.x, z: hill.z } : null,
    );
    s.crowd(0);
    const bytes = s.world.takeSnapshot();
    const handles = { col: s.col.handle, floor: s.floor.handle, body: s.body.handle };
    const traffic = s.traffic.map((o) => ({ ...o, body: o.body.handle }));
    s.world.free();
    for (const key of ['world', 'body', 'col', 'floor', 'traffic']) delete s[key];
    templates.set(zone, { s, bytes, traffic, handles });
  }
  const { s, bytes, traffic, handles } = templates.get(zone);
  const world = R.World.restoreSnapshot(bytes);
  return Object.assign(Object.create(Sim.prototype), s, {
    world,
    body: world.getRigidBody(handles.body),
    col: world.getCollider(handles.col),
    floor: world.getCollider(handles.floor),
    traffic: traffic.map((o) => ({ ...o, body: world.getRigidBody(o.body) })),
    items: [],
    people: [],
    approach: [],
    rng: rng(seed),
    seed,
    antSeed: seed,
  });
}

export function scenario10(id, seed, model) {
  if (!courses10.includes(id) || !Number.isInteger(seed)) throw Error('Unknown course or non-integer seed');
  const r = rng(Math.imul(0x9e3779b1, seed) >>> 0),
    rand = () => r() * 2 - 1;
  const sim = freshWorld(id === 'hill' || id === 'indoor' ? id : 'plaza', seed);
  const settings = { payloadKg: id === 'loaded' ? 20 : 0, wet: id === 'wet', noise: true };
  let x = 7 + 0.52 * rand(),
    z = -15,
    yaw = rand() * 1.55,
    goal = { x: 7 + 0.5 * rand(), z: -27 };
  if (id === 'crossing') {
    x = 13;
    z = -15.1 + rand() * 0.55;
    yaw = -Math.PI / 2 + rand() * 0.42;
    goal = { x: 44, z: -15.1 };
  } else if (id === 'hill') {
    ({ x, z, yaw } = hill);
    const d = 16 + rand() * 2;
    goal = { x: x - d * Math.sin(yaw), z: z - d * Math.cos(yaw) };
    yaw += rand() * 0.48;
  } else if (id === 'indoor') {
    x = -3 + rand() * 0.75;
    z = 11;
    yaw = rand() * 1.2;
    goal = { x: 3 + rand() * 0.75, z: -3 };
  }
  sim.spawn('antbot', x, z, yaw);
  sim.configureAnt(settings);
  sim.policy = model ? checkPolicy(model) : null;
  if (id === 'crowd') {
    for (const [a, b] of [
      [1, -17],
      [2, -19],
      [5, -18],
      [8, -20],
      [5, -21],
      [1, -22],
      [7, -23],
      [0, -27],
      [5, -28],
      [8, -30],
      [6, -31],
      [1, -30],
    ]) {
      const p = { x: a + rand() * 0.32, z: b + rand() * 0.32 };
      if (!sim.nav.raw[sim.nav.idx(p)] && len(p, sim.pos) > 1.5) sim.walker(p);
    }
  }
  if (id === 'indoor') sim.place('barrier', rand() * 0.55, 4);
  const delay = 48 + Math.floor(28 * r()),
    offset = rand() * 0.6;
  sim.world.step();
  sim.sense();
  if (!sim.routeTo(goal)) {
    sim.world.free();
    throw Error('No route ' + id + ' ' + seed);
  }
  const step = () => {
    if (!sim.job) return false;
    if (id === 'barrier' && sim.frame === delay && !sim.place('barrier', 7 + offset, -21.35))
      throw Error('Barrier failed ' + seed);
    sim.step();
    if (sim.frame >= 60 * 35 && sim.job) sim.report('timeout');
    return !!sim.job;
  };
  return { sim, goal, settings, step };
}

// Pedestrian hits are Rapier contact manifolds, not near misses.
// Clearance uses horizontal cylinder outlines to people, not generic lidar ray minima.
export function run10(id, seed, model, observe) {
  const { sim, step, settings } = scenario10(id, seed, model);
  let pedGap = Infinity,
    pedContact = 0,
    brakes = 0,
    braking = false,
    peak = 0;
  const people = new Set(sim.people.map((p) => p.body.collider(0).handle));
  try {
    while (sim.job) {
      if (observe && sim.frame % 6 === 0) observe(sim);
      step();
      for (const p of sim.people) pedGap = Math.min(pedGap, len(sim.pos, p) - sim.radius - 0.32);
      if (!pedContact && sim.touch && people.size)
        sim.world.contactPairsWith(sim.col, (c) => {
          if (people.has(c.handle))
            sim.world.contactPair(sim.col, c, (m) => {
              if (m.numSolverContacts()) pedContact = 1;
            });
        });
      const a = sim.ant.accelMps2;
      if (a < -1.65 && !braking) brakes++;
      if (a < -1.65) braking = true;
      if (a > -0.8) braking = false;
      peak = Math.max(peak, Math.abs(sim.v));
    }
    const t = sim.result,
      num = (x) => +x.toFixed(5);
    return {
      course: id,
      seed,
      policy: t.policy,
      status: t.status,
      seconds: t.duration,
      contacts: t.collisions,
      pedestrian_contact: pedContact,
      metres: t.distance,
      goal_error_m: t.goalError,
      reroutes: t.reroutes,
      min_human_gap_m: Number.isFinite(pedGap) ? num(pedGap) : '',
      braking_events: brakes,
      energy_Wh: num(sim.ant.energyWh),
      max_grade_pct: num(sim.maxGrade),
      peak_mps: num(peak),
      payload_kg: settings.payloadKg,
      wet: +settings.wet,
      people: sim.people.length,
      start_x: num(t.start.x),
      start_z: num(t.start.z),
      start_yaw: num(t.start.yaw),
      goal_x: num(t.goal.x),
      goal_z: num(t.goal.z),
    };
  } finally {
    sim.world.free();
  }
}
