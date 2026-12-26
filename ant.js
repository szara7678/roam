// AntBot · planar four-module drive plus simulated instrumentation, SI units.
// Geometric data are from the checked-in URDF. See docs/ant11.md for assumptions.
import { fleet } from './fleet.js';
import { clamp, gps } from './layout.js';
import { descriptions } from './joints.js';

const links = descriptions.antbot.links;
const mounts = links.filter((link) => link.radius).map((wheel) => {
  const pivot = links[wheel.parent];
  return { x: pivot.p[0], y: pivot.p[1], offset: wheel.p[1], r: wheel.radius,
    steer: pivot.joint, drive: wheel.joint };
});
const g = 9.81, dry = 0.74, wet = 0.21, rad = Math.PI / 180;
const defaults = { payloadKg: 0, wet: false, noise: true, grade: null, mu: null };

export function antSettings(old = defaults, patch = {}) {
  const config = { ...old, ...patch };
  for (const [field, lo, hi] of [['payloadKg', 0, 20], ['grade', -0.5, 0.5], ['mu', 0.02, 1.5]]) {
    const value = config[field];
    if (field !== 'payloadKg' && value === null) continue;
    if (!Number.isFinite(value) || value < lo || value > hi) throw RangeError('AntBot ' + field);
  }
  if (typeof config.wet !== 'boolean' || typeof config.noise !== 'boolean') throw TypeError('AntBot options');
  return config;
}
export function makeAnt(seed, config) {
  const ant = {
    seed: seed | 0, grade: 0, energyWh: 0, powerW: 0, brakingM: 0, accelMps2: 0,
    slip: 0, peakImpactMps: 0, impactMps: 0, pitchRad: 0, rollRad: 0, decelMps2: 3,
    wheels: mounts.map(() => ({ steerRad: 0, omegaRps: 0, ticks: 0, delta: 0,
      normalN: 0, forwardN: 0, leftN: 0, utilization: 0 })),
    initialized: false, bodyPitchRad: 0, bodyRollRad: 0, pitchRate: 0, rollRate: 0,
    forceN: 0, lateralN: 0, yawNm: 0, saturation: 0,
    imu: { accelMps2: [0, 0, g], gyroRps: [0, 0, 0] },
  };
  configure(ant, config);
  return ant;
}
export function configure(ant, config) {
  ant.payloadKg = config.payloadKg;
  ant.massKg = fleet.antbot.mass + config.payloadKg;
  // Centered cargo. CG heights are model assumptions, not manufacturer data.
  ant.cgHeightM = (fleet.antbot.mass * 0.30 + ant.payloadKg * 0.54) / ant.massKg;
  ant.mu = config.mu ?? (config.wet ? wet : dry);
  ant.wet = config.wet;
  ant.noise = config.noise;
  ant.grade = config.grade ?? ant.grade;
  ant.decelMps2 = Math.max(0.12, Math.min(205 / ant.massKg, ant.mu * g) + g * ant.grade);
}

// Stateless, bounded, zero-mean triangular noise. Logging is observational:
// repeated reads at the same step do not advance the traffic or sensor RNG.
function noise(seed, frame, channel) {
  let x = Math.imul(seed | 0, 0x1b873593) ^ Math.imul(frame + 1, 0x85ebca6b) ^
    Math.imul(channel + 1, 0x9e3779b1);
  x = Math.imul(x ^ (x >>> 16), 0x7feb352d);
  x = Math.imul(x ^ (x >>> 15), 0x846ca68b);
  x ^= x >>> 16;
  return ((x & 65535) - (x >>> 16)) / 65536;
}
export function noisyRange(ant, frame, i, r, max = 30) {
  if (!ant.noise || r >= max) return r;
  const amplitude = (0.018 + 0.0016 * r) * (ant.wet ? 1.8 : 1);
  return +clamp(r + noise(ant.seed, frame, i) * amplitude, 0, max).toFixed(4);
}

// Four nominal contact patches, with longitudinal and lateral weight transfer.
// Allocate force in proportion to normal load. Distribute the residual torque
// about the center of pressure, so the yaw couple adds no net translation.
// Use one scale for the wrench to keep all contacts inside their friction circles.
function distribute(a, normal, ax, ay, torque, final = false) {
  const hx = mounts[0].x, hy = mounts[0].y + mounts[0].offset;
  const cx = clamp(-a.cgHeightM * ax / normal, -hx, hx);
  const cy = clamp(-a.cgHeightM * ay / normal, -hy, hy);
  const m = a.massKg, lever2 = hx * hx + hy * hy - cx * cx - cy * cy;
  const spin = (torque / m - cx * ay + cy * ax) / Math.max(1e-8, lever2);
  const limit = a.mu * normal;
  let peak2 = limit * limit;
  for (let i = 0; i < 4; i++) {
    const p = mounts[i], tire = a.wheels[i], x = p.x, y = p.y + p.offset;
    const cornerMass = m * 0.25 * (1 + cx / x) * (1 + cy / y);
    const u = ax - spin * (y - cy), v = ay + spin * (x - cx);
    tire.normalN = cornerMass * normal;
    tire.forwardN = u * cornerMass;
    tire.leftN = v * cornerMass;
    const q = cornerMass > 0 ? u * u + v * v : 0;
    peak2 = Math.max(peak2, q);
    tire.utilization = Math.sqrt(q) / limit;
  }
  const scale = Math.min(1, limit / Math.sqrt(peak2));
  if (!final && scale < 1 - 1e-10) return scale;
  // The caller recomputes the center of pressure if a force had to be reduced.
  a.forceN = a.lateralN = a.yawNm = 0;
  for (let i = 0; i < 4; i++) {
    const p = mounts[i], tire = a.wheels[i];
    tire.forwardN *= scale;
    tire.leftN *= scale;
    tire.utilization *= scale;
    a.forceN += tire.forwardN;
    a.lateralN += tire.leftN;
    a.yawNm += p.x * tire.leftN - (p.y + p.offset) * tire.forwardN;
  }
  return scale;
}

// Independently slew each pivot
// towards the body twist, reversing wheel travel for turns beyond 90 degrees.
export function driveAnt(s, cmd, grade, dt) {
  const a = s.ant, v = s.v, w = s.w, m = a.massKg;
  a.grade = s.antConfig.grade ?? grade;
  const pitch = Math.atan(a.grade), normal = g * Math.cos(pitch);
  const slope = g * Math.sin(pitch), tyre = a.mu * normal;
  const roll = (a.wet ? 0.024 : 0.016) * normal;
  let aligned = 0;
  for (let i = 0; i < mounts.length; i++) {
    const p = mounts[i], wheel = a.wheels[i];
    const fx = cmd.v - cmd.w * p.y, fy = cmd.w * p.x;
    let target = Math.abs(fx) + Math.abs(fy) > 1e-5 ? Math.atan2(fy, fx) : wheel.steerRad;
    if (target > Math.PI / 2) target -= Math.PI;
    if (target < -Math.PI / 2) target += Math.PI;
    wheel.delta = clamp(target - wheel.steerRad, -6.5 * dt, 6.5 * dt);
    wheel.steerRad += wheel.delta;
    aligned += 0.25 * Math.max(0, Math.cos(target - wheel.steerRad));
  }
  // Lumped yaw inertia: empty chassis plus a centered 410 mm square payload.
  const inertia = fleet.antbot.mass * (0.762 ** 2 + 0.582 ** 2) / 12 + a.payloadKg * 0.41 ** 2 / 6;
  const dw = Math.min(29 / inertia, tyre / 0.35) * dt;
  const requestedW = w + clamp(cmd.w * aligned - w, -dw, dw);
  const yawMax = tyre / Math.max(0.05, Math.abs(v));
  const targetW = clamp(requestedW, -yawMax, yawMax);
  const lateral = v * targetW;
  const grip = Math.sqrt(Math.max(0, tyre * tyre - lateral * lateral));
  const drag = slope + roll * Math.sign(v || cmd.v);
  const braking = cmd.v === 0 || v * cmd.v < 0 || Math.abs(cmd.v) < Math.abs(v);
  // Torque-limited acceleration, then constant power. A saturated downhill
  // brake can overrun its target. The static brake holds only within grip.
  const motor = braking ? 205 : Math.min(129 + 0.70 * m * Math.abs(slope), 222 / Math.max(0.1, Math.abs(v)));
  const limit = motor / m;
  const demand = (cmd.v * aligned - v) / dt + drag;
  const motorA = clamp(demand, -limit, limit);
  const torque = clamp((targetW - w) * inertia / dt, -29, 29);
  const drive = clamp(motorA, -grip, grip);
  let scale = distribute(a, normal, drive, lateral, torque);
  if (scale < 1 - 1e-10) {
    scale *= distribute(a, normal, drive * scale, lateral * scale, torque * scale, true);
  }
  a.saturation = 1 - scale;
  s.w = w + a.yawNm * dt / inertia;
  if (Math.abs(s.w - targetW) < 1e-10) s.w = targetW;
  const forceA = a.forceN / m;
  const accel = forceA - drag;
  s.v = v + accel * dt;
  if (Math.abs(s.v) < 1e-9) s.v = 0;
  a.slip = Math.abs(motorA) > 1e-6 ? clamp(1 - Math.abs(forceA / motorA) - 1e-12, 0, 1) : 0;
  a.decelMps2 = Math.max(0.12, Math.min(205 / m, grip) + roll + slope * Math.sign(v || 1));
  a.brakingM = s.v ** 2 / (2 * a.decelMps2);
  a.powerW = 36 + (Math.max(0, m * forceA * (v + s.v) / 2) + 6 * Math.abs(s.w)) / 0.78;
  a.energyWh += a.powerW * dt / 3600;
  a.motorA = motorA;
  a.previousV = v;
  a.previousW = w;
}

// Reconcile integrated speed with the contact solver. The IMU is reported
// in forward/left/up axes, compensating its 180° yaw mounting.
export function measureAnt(s, along, hit, dt) {
  const a = s.ant, joints = s.joints.angles, w = s.w;
  const measured = along / dt;
  a.impactMps = hit ? Math.max(0, Math.abs(s.v) - Math.abs(measured)) : 0;
  a.peakImpactMps = Math.max(a.peakImpactMps, a.impactMps);
  if (hit) s.v = clamp(measured, -2, 2);
  a.accelMps2 = (s.v - a.previousV) / dt;
  const yawA = (w - a.previousW) / dt;
  // Damped small-angle body compliance about the CG. An impact is handled
  // by the contact solver and is not a sustained force in this model.
  const frequency = 2 * Math.PI * 3.2;
  const response = frequency * frequency, damping = 2 * 0.8 * frequency;
  a.pitchRate += dt * (response * (a.forceN * a.cgHeightM / 3800 - a.bodyPitchRad) - damping * a.pitchRate);
  a.rollRate += dt * (response * (a.lateralN * a.cgHeightM / 4200 - a.bodyRollRad) - damping * a.rollRate);
  a.bodyPitchRad += a.pitchRate * dt;
  a.bodyRollRad += a.rollRate * dt;
  const pitch = Math.atan(a.grade) + a.bodyPitchRad;
  const roll = Math.atan(s.scene.grade(s.pos.x, s.pos.z, s.pos.yaw + Math.PI / 2)) + a.bodyRollRad;
  // A new sensor has no preceding attitude from which to form a difference.
  if (!a.initialized) {
    a.rollRad = roll;
    a.pitchRad = pitch;
    a.initialized = true;
  }
  const n = (channel, amplitude) => a.noise ? noise(a.seed, s.frame, channel + 120) * amplitude : 0;
  a.imu = {
    accelMps2: [
      a.accelMps2 + g * Math.sin(pitch) - yawA * 0.00675 - w * w * 0.24 + n(0, 0.052),
      a.lateralN / a.massKg + g * Math.sin(roll) * Math.cos(pitch) + yawA * 0.24 - w * w * 0.00675 + n(1, 0.052),
      g * Math.cos(pitch) * Math.cos(roll) + n(2, 0.075),
    ],
    gyroRps: [
      (roll - a.rollRad) / dt + n(3, 0.004),
      -(pitch - a.pitchRad) / dt + n(4, 0.004),
      w + n(5, 0.005),
    ],
  };
  a.pitchRad = pitch;
  a.rollRad = roll;
  for (let i = 0; i < mounts.length; i++) {
    const p = mounts[i], wheel = a.wheels[i], theta = wheel.steerRad - wheel.delta / 2;
    const speed = (measured - w * p.y) * Math.cos(theta) + w * p.x * Math.sin(theta)
      - p.offset * (w + wheel.delta / dt);
    const skid = Math.sign(a.motorA) * Math.abs(speed) * 0.25 * a.slip;
    wheel.omegaRps = (speed + skid) / p.r;
    joints[p.steer] = wheel.steerRad;
    joints[p.drive] += wheel.omegaRps * dt;
    wheel.ticks = Math.round(joints[p.drive] * 4096 / (Math.PI * 2));
  }
}

// Use the local ground tangents for the physical sensor mounts. Synthetic
// grade overrides are force-bench tests only, and do not rotate the floor.
function attitude(s) {
  const { x, z, yaw } = s.pos;
  const pitch = Math.atan(s.scene.grade(x, z, yaw)) + s.ant.bodyPitchRad;
  const roll = Math.atan(s.scene.grade(x, z, yaw + Math.PI / 2)) + s.ant.bodyRollRad;
  const sy = Math.sin(yaw), cy = Math.cos(yaw);
  const cp = Math.cos(pitch), sp = Math.sin(pitch);
  const cr = Math.cos(roll), sr = Math.sin(roll);
  return (forward, left, up) => {
    const rise = left * sr + up * cr;
    const f = forward * cp - rise * sp;
    const l = left * cr - up * sr;
    return { x: -sy * f - cy * l, y: forward * sp + rise * cp, z: -cy * f + sy * l };
  };
}

export function antGnss(s) {
  if (s.factory) return null;
  const d = attitude(s)(0.2026, -0.128, 0.643);
  const n = (id) => s.ant.noise ? noise(s.ant.seed, s.frame, id) : 0;
  const [lat, lon] = gps(s.pos.x + d.x + n(130) * 1.8, s.pos.z + d.z + n(131) * 1.8);
  return { lat, lon, altitudeM: s.pos.y + d.y + n(132) * 2.6 };
}

// Additional, opt-in scans from the actual URDF mounts. Angles are in
// degrees, CCW about the mount's vertical, with zero forward for each fan.
export function antLidar(s) {
  const { x, y, z } = s.pos;
  const rotate = attitude(s);
  let id = 200;
  function ring(dx, h, tilt, elev, start, step, n) {
    const t = tilt * rad, e = elev * rad, ce = Math.cos(e);
    const offset = rotate(dx, 0, h);
    const origin = { x: x + offset.x, y: y + offset.y, z: z + offset.z };
    return Array.from({length: n}, (_, i) => {
      const a = (start + i * step) * rad;
      const f = ce * Math.cos(a) * Math.cos(t) + Math.sin(e) * Math.sin(t);
      const l = ce * Math.sin(a);
      const u = Math.sin(e) * Math.cos(t) - ce * Math.cos(a) * Math.sin(t);
      const r = s.scanRay(origin, rotate(f, l, u));
      return noisyRange(s.ant, s.frame, id++, +r.toFixed(4));
    });
  }
  const elevationsDeg = [-20, -12, -6, 0, 6, 12, 20, 30];
  return {
    maxM: 30, fanStartDeg: -90, fanStepDeg: 3,
    frontM: ring(0.325, 0.238, 0, 0, -90, 3, 61),
    rearM: ring(-0.325, 0.238, 0, 0, 90, 3, 61),
    spin: { elevationsDeg, pitchDownDeg: 10, stepDeg: 6,
      rangesM: elevationsDeg.map((e) => ring(0.225332, 0.707904, 10, e, 0, 6, 60)) },
  };
}
