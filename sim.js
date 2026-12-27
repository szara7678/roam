import {
  makeAnt,
  configure,
  antSettings,
  driveAnt,
  measureAnt,
  noisyRange,
  antLidar,
  antGnss,
} from './ant.js';
import { makeJoints } from './joints.js';
import { fleet, envelopes } from './fleet.js';
import R from '@dimforge/rapier3d-compat';
import earcut from 'earcut';
import { layout, clamp, len, gps, rng } from './layout.js';
import { Planner, angle, base, drive, brakeLimit, yieldLimit } from './nav.js';
export async function init() {
  await R.init();
}
export const robots = {
  ...envelopes,
  rover: [0.56, 0.91, 4.8],
  humanoid: [0.36, 1.74, 2.5],
  walk: [0.33, 1.74, 2.7],
  bike: [0.65, 1.74, 8.7],
};
const quat = (y) => ({ x: 0, y: Math.sin(y / 2), z: 0, w: Math.cos(y / 2) }),
  round = (x) => +x.toFixed(4);
const dt = 1 / 60;
export class Sim {
  constructor(name, seed = 890, center = null) {
    this.scene = layout(name, center);
    this.plazaCrossing = this.scene.crossings?.find((c) => c.source === 'osm-extended');
    this.H = this.scene.height;
    this.ascent = 0;
    this.descent = 0;
    this.maxGrade = 0;
    this.crossed = 0;
    this.factory = name === 'factory';
    this.world = new R.World({ x: 0, y: -9.81, z: 0 });
    this.world.timestep = dt;
    this.nav = new Planner(this.scene);
    this.items = [];
    this.people = [];
    this.traffic = [];
    this.rng = rng(seed);
    this.antSeed = seed;
    this.antConfig = antSettings();
    this.t = 0;
    this.frame = 0;
    this.distance = 0;
    this.policy = base;
    this.hits = 0;
    this.job = null;
    this.note = () => {};
    this.approach = [];
    this.result = null;
    const [x, z, w, d] = this.scene.bounds;
    const mesh = this.scene.mesh;
    this.floor = mesh
      ? this.world.createCollider(
          R.ColliderDesc.trimesh(mesh.vertices, mesh.faces, R.TriMeshFlags.FIX_INTERNAL_EDGES).setFriction(
            0.85,
          ),
        )
      : this.solid({ x: 0, y: -0.5, z: 0, w: w - x + 2, d: d - z + 2, h: 1 });
    for (const i of [-1, 1]) {
      this.solid({ x: i === 1 ? w : x, y: 350, z: (d + z) / 2, w: 0.2, h: 1900, d: d - z });
      this.solid({ x: (x + w) / 2, y: 350, z: i === 1 ? d : z, w: w - x, h: 1900, d: 0.2 });
    }
    this.curbHandles = new Set();
    for (const b of this.scene.boxes) {
      const collider = this.solid({ ...b, y: b.y + this.H(b.x, b.z) });
      if (b.kind === 'curb') this.curbHandles.add(collider.handle);
    }
    for (const f of this.scene.polygons)
      if (f.kind === 'building') {
        const p = f.points,
          v = [],
          n = p.length,
          faces = earcut(p.flat());
        if (!faces.length) continue;
        const ix = faces.map((i) => i + n).reverse();
        const ys = p.map(([a, b]) => this.H(a, b)),
          bottom = Math.min(...ys) - 1,
          top = Math.max(...ys) + f.top;
        for (const [a, b] of p) v.push(a, bottom, b);
        for (const [a, b] of p) v.push(a, top, b);
        for (let i = 0; i < n; i++) {
          const j = (i + 1) % n;
          ix.push(i, j, j + n, i, j + n, i + n);
        }
        this.world.createCollider(R.ColliderDesc.trimesh(new Float32Array(v), new Uint32Array(ix)));
      }
    let initial = this.factory ? { x: 0, z: 14 } : center || { x: 7, z: -15 };
    if (center) {
      let best = Infinity,
        candidate = null;
      for (let i = -140; i <= 140; i++)
        for (let j = -140; j <= 140; j++) {
          const p = { x: center.x + i * 0.85, z: center.z + j * 0.85 },
            id = this.nav.idx(p);
          if (this.nav.base[id]) continue;
          const k = this.nav.surfaces[id],
            penalty = center.continue ? 0 : k === 3 ? 14 : k < 2 ? 9 : 0,
            score = Math.hypot(i, j) + penalty;
          if (score < best) {
            best = score;
            candidate = p;
          }
        }
      if (!candidate) {
        this.world.free();
        throw Error('주변에 이동 가능한 지면이 없습니다. 다른 지점을 선택해 주세요.');
      }
      initial = candidate;
    }
    let yaw = 0,
      run = 0;
    if (center)
      for (let i = 0; i < 36; i++) {
        const a = (i * Math.PI) / 18;
        let score = 0;
        for (let j = 1; j <= 34; j++) {
          const n = this.nav.idx({
            x: initial.x - Math.sin(a) * j * 0.6,
            z: initial.z - Math.cos(a) * j * 0.6,
          });
          if (this.nav.base[n]) break;
          const k = this.nav.surfaces[n];
          score += k >= 4 ? 1.5 : k === 3 ? 0.3 : 1;
        }
        if (score > run) {
          run = score;
          yaw = a;
        }
      }
    this.start = { ...initial, yaw };
    this.spawn('rover', initial.x, initial.z, yaw);
    this.setTraffic(9);
    this.crowd(this.factory ? 4 : 14);
    this.world.step();
    this.sense();
  }
  // Adjust density without teleporting existing vehicles when the slider moves.
  setTraffic(count) {
    if (!this.scene.central) return;
    count = clamp(Math.floor(count), 0, 27);
    while (this.traffic.length > count) this.world.removeRigidBody(this.traffic.pop().body);
    for (let i = this.traffic.length; i < count; i++) {
      const bus = i % 4 === 0,
        direction = i % 2 === 0 ? 1 : -1,
        baseZ = ((i * 71 + 210) % 520) - 260;
      // A lane wraps at ±252 m. Look for an empty slot even if the user
      // lowered and raised the density in the middle of a crossing.
      let zz = baseZ;
      let clear = false;
      for (let j = 0; j < 42; j++) {
        zz = j ? ((baseZ + 252 + j * 12) % 504) - 252 : baseZ;
        const lateral = (direction === 1 ? 18.6 : 30.2) + (i % 3) * 3.25 + zz * 0.018;
        if (
          Math.hypot(lateral - this.pos.x, zz - this.pos.z) < 8 ||
          this.people.some((p) => Math.hypot(lateral - p.x, zz - p.z) < 6)
        )
          continue;
        if (
          !this.traffic.some(
            (v) =>
              v.direction === direction &&
              v.lane === i % 3 &&
              (Math.abs(v.z - zz) < 16 || Math.abs(v.z - zz) > 488),
          )
        ) {
          clear = true;
          break;
        }
      }

      if (!clear) break;
      const h = bus ? 3.15 : 1.52,
        w = bus ? 2.5 : 1.84,
        d = bus ? 10.8 : 4.55;
      const x = (direction === 1 ? 18.6 : 30.2) + (i % 3) * 3.25 + zz * 0.018;
      const body = this.world.createRigidBody(
        R.RigidBodyDesc.kinematicPositionBased().setTranslation(x, this.H(x, zz) + h / 2, zz),
      );
      this.world.createCollider(R.ColliderDesc.cuboid(w / 2, h / 2, d / 2), body);
      this.traffic.push({
        type: bus ? 'bus' : 'taxi',
        body,
        h,
        d,
        w,
        x,
        z: zz,
        direction,
        lane: i % 3,
        speed: bus ? 6 : 8,
        yaw: direction === 1 ? Math.PI : 0,
      });
    }
  }
  solid({ x, y, z, w, h, d, yaw = 0 }) {
    return this.world.createCollider(
      R.ColliderDesc.cuboid(w / 2, h / 2, d / 2)
        .setTranslation(x, y, z)
        .setRotation(quat(yaw))
        .setFriction(0.85),
    );
  }
  spawn(type, x = this.pos.x, z = this.pos.z, yaw = this.pos.yaw) {
    if (!Object.hasOwn(robots, type)) throw new Error('Unknown agent');
    this.stop();
    if (this.body) this.world.removeRigidBody(this.body);
    this.type = type;
    this.ant = type === 'antbot' ? makeAnt(this.antSeed, this.antConfig) : null;
    this.profile = fleet[type] || null;
    this.joints = makeJoints(type);
    this.laserHeight = this.profile?.laser ?? 0.42;
    const [r, h] = robots[type];
    this.height = h;
    this.radius = r;
    this.pos = { x, y: this.H(x, z), z, yaw };
    this.speed = this.v = this.w = 0;
    this.touch = false;
    this.action = [0, 0];
    this.obs = null;
    this.body = this.world.createRigidBody(
      R.RigidBodyDesc.dynamic()
        .setTranslation(x, this.H(x, z) + h / 2 + 0.03, z)
        .lockRotations()
        .setCcdEnabled(true)
        .setCanSleep(false),
    );
    this.col = this.world.createCollider(
      R.ColliderDesc.cylinder(h / 2, r)
        .setFriction(this.profile ? 0.002 : 0.02)
        .setFrictionCombineRule(
          this.profile ? R.CoefficientCombineRule.Min : R.CoefficientCombineRule.Average,
        )
        .setMass(this.ant?.massKg ?? this.profile?.mass ?? (type === 'rover' ? 48 : 70)),
      this.body,
    );
    this.world.step();
    this.sense();
  }
  configureAnt(options) {
    this.antConfig = antSettings(this.antConfig, options);
    if (this.ant) {
      configure(this.ant, this.antConfig);
      this.col.setMass(this.ant.massKg);
      this.body.recomputeMassPropertiesFromColliders();
      this.sense();
    }
    return this.ant;
  }
  scanRay(origin, dir, max = 30) {
    const r = this.world.castRay(
      new R.Ray(origin, dir),
      max,
      true,
      undefined,
      undefined,
      this.col,
      this.body,
    );
    return r ? r.timeOfImpact : max;
  }
  sense() {
    const { x, y, z, yaw } = this.pos;
    this.scan = Array.from({ length: 120 }, (_, i) => {
      const a = yaw + (Math.PI * i) / 60;
      return round(
        this.scanRay({ x, y: y + this.laserHeight, z }, { x: -Math.sin(a), y: 0, z: -Math.cos(a) }),
      );
    });
    this.scanTruth = this.scan;
    if (this.ant?.noise) {
      this.scan = this.scanTruth.map((r, i) => noisyRange(this.ant, this.frame, i, r));
    }
    this.near = Math.min(...this.scan);
  }
  free(p) {
    return this.nav.isIn(p) && !this.nav.base[this.nav.idx(p)] && len(p, this.pos) > 1.15;
  }
  crowd(n) {
    n = clamp(Math.floor(n), 0, 100);
    while (this.people.length > n) this.world.removeRigidBody(this.people.pop().body);
    const r = this.rng;
    const seeds = [
      [-3, -30],
      [10, -28],
      [-6, -40],
      [1, -34],
      [9, -39],
      [1, -11],
      [-7, -24],
      [-9, 3],
      [1, -65],
      [-6, -78],
      [8, -69],
      [5, 24],
      [-9, 15],
      [-2, -9],
    ];
    while (this.people.length < n) {
      let p = null;
      for (let j = 0; j < 60; j++) {
        if (this.scene.central && this.people.length < seeds.length && !j) {
          const [x, z] = seeds[this.people.length];
          p = { x, z };
        } else
          p = {
            x: this.pos.x + (r() - 0.5) * (this.factory ? 24 : 30),
            z: this.pos.z + (r() - 0.5) * (this.factory ? 38 : 65),
          };
        if (
          this.free(p) &&
          !this.people.some((q) => len(q, p) < 0.75) &&
          !this.items.some((q) => len(q, p) < 1.1)
        )
          break;
        p = null;
      }
      if (!p) break;
      this.walker(p);
    }
  }
  walker({ x, z }) {
    const body = this.world.createRigidBody(
      R.RigidBodyDesc.kinematicPositionBased().setTranslation(x, this.H(x, z) + 0.87, z),
    );
    this.world.createCollider(R.ColliderDesc.cylinder(0.87, 0.32), body);
    this.people.push({
      x,
      z,
      w: 0.67,
      d: 0.67,
      yaw: this.rng() * 6.28,
      body,
      speed: 1.05 + this.rng() * 0.62,
      turn: 0,
      home: { x, z },
      type: 'walk',
    });
  }
  place(kind, x, z) {
    if (!this.nav.isIn({ x, z }) || this.nav.raw[this.nav.idx({ x, z })] || len({ x, z }, this.pos) < 1.45)
      return false;
    if (kind === 'person') {
      if (this.people.length >= 100 || this.people.some((q) => len(q, { x, z }) < 0.75)) return false;
      this.walker({ x, z });
      return true;
    }
    if (this.items.length >= 96) return false;
    const [w, h, d, color, mass] = {
      crate: [0.95, 0.95, 0.95, '#c6874e', 10],
      barrier: [2.4, 1, 0.6, '#ff692d', 0],
      pallet: [1.8, 1.45, 1.35, '#967650', 52],
      cone: [0.5, 0.8, 0.5, '#ff702d', 2],
    }[kind];
    const y = this.H(x, z) + (mass ? 2.5 : h / 2);
    const body = this.world.createRigidBody(
      (mass ? R.RigidBodyDesc.dynamic() : R.RigidBodyDesc.fixed())
        .setTranslation(x, y, z)
        .setCcdEnabled(true),
    );
    this.world.createCollider(
      R.ColliderDesc.cuboid(w / 2, h / 2, d / 2)
        .setMass(mass || 1)
        .setFriction(0.78)
        .setRestitution(0.14),
      body,
    );
    this.items.push({ kind, x, y, z, w, d, h, color, mass, dynamic: !!mass, body, yaw: 0 });
    if (this.job) this.replan();
    return true;
  }
  props() {
    return this.items.map(({ body, ...i }) => ({ ...i, ...body.translation(), absoluteY: true }));
  }
  clear() {
    for (const o of this.items) this.world.removeRigidBody(o.body);
    this.items = [];
    if (this.job) this.replan();
  }
  routeTo(point, delivery = false) {
    if (!this.nav.isIn(point)) return false;
    const stops = delivery ? [{ ...this.scene.markers[0] }, point] : [point];
    if (delivery) {
      stops[0] = this.factory
        ? { x: -5, z: 16 }
        : this.scene.central
          ? { x: -6, z: -34 }
          : { x: this.start.x, z: this.start.z };
    }
    const route = this.nav.plan(this.pos, stops[0], this.items);
    if (!route.length || (delivery && !this.nav.plan(stops[0], point, this.items).length)) return false;
    this.job = {
      stops,
      delivery,
      stage: 0,
      start: this.t,
      initialWh: this.ant?.energyWh ?? 0,
      distance: this.distance,
      hits: this.hits,
      closest: 30,
      reroutes: 0,
      policy: this.policy?.name || 'P',
      from: { ...this.pos },
      last: this.t,
      lastPos: { ...this.pos },
    };
    this.route = route;
    this.auto = { v: 0, w: 0 };
    this.cameraLimit = null;
    this.obs = null;
    this.result = null;
    this.waiting = 0;
    this.nextPlan = this.t + 0.7;
    this.think();
    return true;
  }
  replan() {
    if (!this.job) return;
    const j = this.job,
      p = j.stops[j.stage],
      // The old snapshot planner inflated each moving person as a fixed
      // wall, including people well outside the stopping corridor. Keep
      // AntBot's static route stable and handle moving returns locally.
      dyn = this.ant
        ? this.items
        : [
            ...this.items,
            ...this.people.filter((t) => len(t, this.pos) < 8 && len(t, p) > 2.4 && len(t, this.pos) > 1.7),
          ];
    const route = this.nav.plan(this.pos, p, dyn);
    if (route.length) this.route = route;
    j.reroutes++;
    this.nextPlan = this.t + 1.15;
  }
  stop() {
    this.job = null;
    this.route = [];
    this.auto = { v: 0, w: 0 };
    this.cameraLimit = null;
    this.obs = null;
  }
  report(status) {
    const j = this.job;
    if (!j) return;
    this.result = {
      status,
      mode: this.type,
      robot: this.profile?.name ?? null,
      scene: this.scene.name,
      task: j.delivery ? 'delivery' : 'navigation',
      policy: j.policy,
      start: j.from,
      goal: j.stops.at(-1),
      duration: round(this.t - j.start),
      distance: round(this.distance - j.distance),
      collisions: this.hits - j.hits,
      closestRay: round(j.closest),
      reroutes: j.reroutes,
      goalError: round(len(this.pos, j.stops.at(-1))),
    };
    if (this.ant) {
      this.result.energyWh = round(this.ant.energyWh - j.initialWh);
      this.result.stopMps = round(this.speed);
    } else {
      this.v = 0;
      this.w = 0;
    }
    this.stop();
    this.note(status);
  }
  think() {
    const j = this.job;
    if (!j) return;
    j.closest = Math.min(this.near, j.closest);
    if (len(this.pos, j.lastPos) > (this.profile ? 0.18 : 0.65)) {
      j.last = this.t;
      j.lastPos = { ...this.pos };
    }
    if (this.t - j.last > 12) {
      this.report('blocked');
      return;
    }
    if (this.route.length === 1 && len(this.pos, this.route[0]) < (this.profile ? 0.25 : 0.72)) {
      if (len(this.pos, j.stops[j.stage]) > 1.05) {
        this.report('blocked');
        return;
      }
      if (this.ant && Math.abs(this.v) > 0.05) {
        this.auto = { v: 0, w: 0 };
        return;
      }
      if (!j.delivery || j.stage) {
        this.report('success');
        return;
      }
      j.stage = 1;
      this.route = this.nav.plan(this.pos, j.stops[1], this.items);
      if (!this.route.length) {
        this.report('blocked');
        return;
      }
      this.note('picked');
    }
    while (this.route.length > 1 && len(this.pos, this.route[0]) < (this.profile ? 0.51 : 1.08))
      this.route.shift();
    if (
      this.t > this.nextPlan &&
      (this.t - j.last > 1.6 || Math.min(...this.scan.slice(0, 6), ...this.scan.slice(-5)) < 2.5)
    )
      this.replan();
    const speed = Math.min(robots[this.type][2], this.factory ? 2.9 : 4.4);
    this.auto = drive(this.policy, this.pos, this.route[0], this.scan, speed);
    this.auto.v = Math.min(this.auto.v, brakeLimit(this.scan, this.auto.w, this.radius));
    if (this.ant) {
      // Shared policy-independent speed guard. Reserve one control period and
      // enough free path to stop at the current tyre-limited deceleration.
      const a = this.ant.decelMps2;
      const free = Math.max(0, Math.min(this.auto.inputSI[1], this.auto.inputSI[2] - this.radius - 0.18));
      this.auto.v = Math.min(
        this.auto.v,
        Math.sqrt((a * 0.12) ** 2 + 2 * a * free) - a * 0.12,
        yieldLimit(this.scan, this.radius, a, this.w),
      );
    }
    this.obs = this.auto.x;
  }
  step(forward = 0, turn = 0, boost = false) {
    this.t += dt;
    this.frame++;
    if ((forward || turn) && this.job) this.report('manual');
    if (this.frame % 6 === 0) {
      this.sense();
      this.think();
    }
    for (const o of this.people) {
      // Keep a chosen escape heading while turning. Repeated contact must
      // never add a fresh rotation on each physics tick.
      o.walkSpeed = 0;
      if (this.t < (o.waitUntil ?? 0)) continue;
      const clear = (yaw, distance) => {
        const a = { x: o.x - Math.sin(yaw)*distance, z: o.z - Math.cos(yaw)*distance };
        if (!this.nav.isIn(a) || this.nav.base[this.nav.idx(a)]) return false;
        const closing = (t, gap) => len(a,t) < gap && len(o,t) >= len(a,t);
        return !closing(this.pos,1.15) && !this.items.some(k=>closing(k,1.1)) &&
          !this.people.some(t=>t!==o && closing(t,.72));
      };
      if (this.t >= o.turn) {
        o.heading = len(o,o.home) > 15 ? Math.atan2(o.x-o.home.x,o.z-o.home.z)
          : o.yaw + (this.rng()-.5)*3.8;
        o.turn = this.t + 2 + this.rng()*5;
      }
      o.heading ??= o.yaw;
      if (this.t >= (o.probeAt ?? 0)) {
        const safe = a => clear(a, .22) && clear(a, .45*o.speed);
        if (!safe(o.heading)) {
          const exit = [.55,-.55,1.12,-1.12,1.7,-1.7,2.35,-2.35,Math.PI]
            .map(delta=>o.yaw+delta).find(safe);
          if (exit === undefined) { o.waitUntil = this.t + .35; continue; }
          o.heading = exit;
          o.turn = this.t + 2;
        }
        o.probeAt = this.t + .2;
      }
      const diff = angle(o.heading-o.yaw);
      o.yaw = angle(o.yaw + clamp(diff,-Math.PI*dt,Math.PI*dt));
      if (Math.abs(diff) > .65 || !clear(o.yaw,o.speed*dt)) continue;
      o.walkSpeed = o.speed;
      o.x -= Math.sin(o.yaw)*o.speed*dt;
      o.z -= Math.cos(o.yaw)*o.speed*dt;
      o.body.setNextKinematicTranslation({ x: o.x, y: this.H(o.x, o.z) + 0.87, z: o.z });
    }
    const c = this.plazaCrossing;
    const crossing =
      c && Math.abs(this.pos.z - c.z) < c.w / 2 + this.radius && Math.abs(this.pos.x - c.x) < c.d / 2 + 5
        ? c
        : null;
    const vx = -Math.sin(this.pos.yaw) * this.v;
    for (const o of this.traffic) {
      let zz = o.z + dt * o.direction * o.speed,
        wrap = Math.abs(zz) > 252;
      if (wrap) zz = -Math.sign(zz) * 251.95;
      let x = (o.direction === 1 ? 18.6 : 30.2) + o.lane * 3.25 + zz * 0.018;
      // Stop upstream of the marked plaza crosswalk. A vehicle that has
      // already entered it must clear it rather than park across the path.
      const dx = x - this.pos.x;
      const approach = dx * vx > 0 ? Math.abs(vx) * 2.3 : 0;
      const gap = crossing ? (crossing.z - o.z) * o.direction - o.d / 2 : Infinity;
      const yieldBeforeEntry =
        crossing &&
        gap >= crossing.w / 2 &&
        gap - dt * o.speed <= crossing.w / 2 + 0.7 &&
        Math.abs(dx) < o.w / 2 + this.radius + 0.6 + approach;
      const queue = this.traffic.some(
        (lead) =>
          lead !== o &&
          o.direction === lead.direction &&
          o.lane === lead.lane &&
          ((lead.z - o.z) * o.direction + 504) % 504 < (o.d + lead.d) / 2 + 2.5 + dt * o.speed,
      );
      if (queue) wrap = false;
      if (
        !wrap &&
        (queue ||
          yieldBeforeEntry ||
          (!crossing &&
            Math.abs(dx) < o.w / 2 + 1 &&
            (this.pos.z - o.z) * o.direction > 0 &&
            Math.abs(this.pos.z - o.z) < o.d / 2 + 2))
      ) {
        zz = o.z;
        x = o.x;
      }
      o.z = zz;
      o.x = x;
      const u = { x, y: this.H(x, zz) + o.h / 2, z: zz };
      if (wrap) o.body.setTranslation(u, true);
      o.body.setNextKinematicTranslation(u);
    }
    const cmd = this.job
      ? this.auto
      : {
          v: forward * robots[this.type][2] * (boost ? 1.55 : 1),
          w: turn * (this.type === 'bike' ? 1.68 : 2.35),
        };
    if (this.profile) {
      const { speed, turn: limit } = this.profile;
      cmd.v = clamp(cmd.v, -speed, speed);
      cmd.w = clamp(this.job ? cmd.w : turn * limit, -limit, limit);
    }
    // In the browser an opt-in RGB-D model sets this limit at 2 Hz.
    // It cannot add forward motion or interfere with reversing.
    if (this.ant && this.cameraLimit != null && this.job) cmd.v = Math.min(cmd.v, this.cameraLimit);
    this.action = [cmd.v, cmd.w];
    const grade = this.scene.grade(this.pos.x, this.pos.z, this.pos.yaw);
    if (this.ant) driveAnt(this, cmd, grade, dt);
    else {
      const demand =
        cmd.v /
        (1 +
          Math.max(-0.09, grade * Math.sign(cmd.v)) *
            (this.type === 'bike' ? 4.3 : this.type === 'rover' ? 1.6 : 2.5));
      if (this.profile) {
        const { accel, speed } = this.profile;
        this.v += clamp(clamp(demand, -speed, speed) - this.v, -dt * accel, dt * accel);
      } else this.v += clamp(demand - this.v, -dt * 7.5, dt * 5.3);
      this.w += (cmd.w - this.w) * 0.32;
    }
    this.pos.yaw = angle(this.pos.yaw + this.w * dt);
    const a = this.pos.yaw,
      q = this.body.linvel();
    const next = { x: this.pos.x - Math.sin(a) * this.v * dt, z: this.pos.z - Math.cos(a) * this.v * dt };
    const water = this.nav.surface(next) === 'water';
    if (water) this.v = 0;
    const vertical = this.pos.y < this.H(this.pos.x, this.pos.z) + 0.19 ? this.v * grade : q.y;
    this.body.setLinvel({ x: -Math.sin(a) * this.v, y: vertical, z: -Math.cos(a) * this.v }, true);
    this.world.step();
    let hit = water;
    this.world.contactPairsWith(this.col, (c) => {
      if (c.handle !== this.floor.handle)
        this.world.contactPair(this.col, c, (m) => {
          if (m.numSolverContacts()) hit = true;
        });
    });
    if (hit && !this.touch && this.t > (this.hitTime || -1) + 0.36) {
      this.hits++;
      this.hitTime = this.t;
    }
    this.touch = hit;
    const u = this.body.translation(),
      delta = len(u, this.pos);
    const dy = this.H(u.x, u.z) - this.H(this.pos.x, this.pos.z);
    this.ascent += Math.max(0, dy);
    this.descent += Math.max(0, -dy);
    if (this.nav.surface(u) === 'crossing' && this.nav.surface(this.pos) !== 'crossing') this.crossed++;
    this.maxGrade = Math.max(this.maxGrade, Math.abs(grade * 100));
    this.distance += Math.hypot(delta, dy);
    this.speed = delta / dt;
    if (this.joints) {
      const along = -(u.x - this.pos.x) * Math.sin(a) - (u.z - this.pos.z) * Math.cos(a);
      if (this.ant) measureAnt(this, along, hit, dt);
      else this.joints.advance(along, this.w * dt, dt);
    }
    this.pos = { x: u.x, y: Math.max(this.H(u.x, u.z), u.y - this.height / 2), z: u.z, yaw: a };
    for (const o of this.items) {
      Object.assign(o, o.body.translation());
      const q = o.body.rotation();
      o.yaw = Math.atan2(2 * (q.w * q.y + q.x * q.z), 1 - 2 * (q.y * q.y + q.x * q.x));
    }
  }
  // Optional single-ring, downward scan. Class labels come from the simulator,
  // never the control policy. Ranges are slant distances along unit rays.
  groundScan() {
    const { x, y, z, yaw } = this.pos;
    const originHeightM = this.laserHeight,
      tiltDownDeg = 6,
      maxRangeM = 12;
    const origin = { x, y: y + originHeightM, z };
    const tilt = (tiltDownDeg * Math.PI) / 180;
    const horizontal = Math.cos(tilt),
      vertical = -Math.sin(tilt);
    const rangesM = [],
      labels = [];
    for (let i = 0; i < 120; i++) {
      const a = yaw + (Math.PI * i) / 60;
      const dir = { x: -Math.sin(a) * horizontal, y: vertical, z: -Math.cos(a) * horizontal };
      const hit = this.world.castRay(
        new R.Ray(origin, dir),
        maxRangeM,
        true,
        undefined,
        undefined,
        this.col,
        this.body,
      );
      rangesM.push(round(hit ? hit.timeOfImpact : maxRangeM));
      labels.push(
        !hit
          ? 'none'
          : hit.collider.handle === this.floor.handle
            ? 'ground'
            : this.curbHandles.has(hit.collider.handle)
              ? 'curb'
              : 'obstacle',
      );
    }
    return { originHeightM, tiltDownDeg, maxRangeM, rangesM, labels };
  }
  sample(withGroundLidar = false) {
    this.sense();
    const { x, y, z, yaw } = this.pos;
    return {
      t: round(this.t),
      policy: this.job?.policy || null,
      scene: this.scene.name,
      type: this.type,
      laserHeightM: this.laserHeight,
      ...(this.profile
        ? {
            robot: this.profile.name,
            cameraMountM: this.profile.cam,
            modelFormat: this.joints.source,
            jointPositionRad: { ...this.joints.angles },
            jointSource: this.ant ? 'antbot-planar-drive' : 'display-kinematics',
          }
        : {}),
      x: round(x),
      y: round(y),
      z: round(z),
      yaw: round(yaw),
      elevationM: this.factory ? null : round(this.H(x, z)),
      gradePct: round(100 * this.scene.grade(x, z, yaw)),
      surface: this.nav.surface(this.pos),
      gps: this.factory ? null : gps(x, z),
      speed: round(this.speed * Math.sign(this.v)),
      omega: round(this.w),
      action: this.action.map(round),
      obs: this.obs?.map(round),
      ...(this.job && this.auto.intent
        ? {
            controller: {
              inputSI: this.auto.inputSI.map(round),
              normalizedCommand: this.auto.intent.map(round),
              requestedMps: round(this.auto.requested),
              limitedMps: round(this.auto.v),
            },
          }
        : {}),
      collision: this.touch,
      hits: this.hits,
      scan: this.scan,
      ...(this.ant
        ? {
            ant: { ...this.ant, wheels: this.ant.wheels.map((wheel) => ({ ...wheel })) },
            ...(this.cameraLimit != null
              ? { cameraLimitMps: this.cameraLimit, cameraRisk: this.cameraRisk }
              : {}),
            scanTruth: this.scanTruth,
            antGnss: antGnss(this),
            ...(withGroundLidar === true ? { antLidar: antLidar(this) } : {}),
          }
        : {}),
      ...(withGroundLidar === true ? { groundLidar: this.groundScan() } : {}),
      goal: this.job?.stops[this.job.stage] || null,
    };
  }
}
