import assert from 'node:assert/strict';
import { init, Sim } from './sim.js';
import { antSettings, driveAnt, makeAnt } from './ant.js';
await init();
const s = new Sim('factory', 82);
s.crowd(0);
const near = (a, b, tolerance) => assert(Math.abs(a - b) < tolerance, a + ' expected ' + b);
const step = (n, f = 0, w = 0) => {for (let i = 0; i < n; i++) s.step(f, w);};
const conditions = [
  [false, 0, 0], [false, 20, 0], [true, 20, 0], [false, 20, 0.08],
  [false, 20, -0.08], [true, 20, -0.08],
];
const trials = conditions.map(([wet, payloadKg, grade]) => {
  s.configureAnt({ wet, payloadKg, grade, noise: false });
  s.spawn('antbot', 0, 12, 0);
  near(s.body.mass(), 62.1 + payloadKg, 0.001);
  step(60, 1);
  const first = s.v;
  assert(checkForces(s.ant) < 1e-6);
  step(150, 1);
  near(s.v, 2, 0.001);
  const start = s.distance;
  const expected = s.ant.brakingM;
  let peakSlip = 0;
  let n = 0;
  while (s.v > 0.001 && n++ < 300) {
    s.step();
    peakSlip = Math.max(peakSlip, s.ant.slip);
  }
  const brakingM = s.distance - start;
  near(s.v, 0, 0.001);
  near(brakingM, expected, 0.025);
  assert(s.ant.energyWh > 0);
  assert(s.hits === 0);
  return { wet, payloadKg, grade, v1: first, brakingM, stopS: n/60, peakSlip, Wh: s.ant.energyWh };
});
assert(trials[0].v1 > trials[1].v1 && trials[1].v1 > trials[3].v1);
assert(trials[0].brakingM < trials[1].brakingM && trials[1].brakingM < trials[2].brakingM);
assert(trials[3].brakingM < trials[1].brakingM && trials[1].brakingM < trials[4].brakingM);
assert(trials[2].peakSlip > 0 && trials[0].peakSlip === 0);
console.log(JSON.stringify(trials, (k, v) => typeof v === 'number' ? +v.toFixed(5) : v, 2));

// Sum independently in chassis coordinates using the nominal URDF wheelbase
// (530 mm) and track (512 mm), including the offset from steering pivot to axle.
function checkForces(a) {
  const gNormal = 9.81 / Math.hypot(1, a.grade);
  let n = 0, fx = 0, fy = 0, torque = 0, xMoment = 0, yMoment = 0;
  for (const [i, tire] of a.wheels.entries()) {
    const x = i < 2 ? 0.265 : -0.265, y = i % 2 ? -0.256 : 0.256;
    const available = a.mu * tire.normalN;
    const used = Math.hypot(tire.forwardN, tire.leftN);
    assert(tire.normalN >= 0 && used <= available + 1e-8);
    near(tire.utilization * available, used, 1e-8);
    n += tire.normalN;
    fx += tire.forwardN;
    fy += tire.leftN;
    torque += x * tire.leftN - y * tire.forwardN;
    xMoment += x * tire.normalN;
    yMoment += y * tire.normalN;
  }
  near(n, a.massKg * gNormal, 1e-8);
  near(fx, a.forceN, 1e-8);
  near(fy, a.lateralN, 1e-8);
  near(torque, a.yawNm, 1e-8);
  // The test cases keep all four wheels on the ground.
  return Math.max(Math.abs(xMoment + a.cgHeightM * fx), Math.abs(yMoment + a.cgHeightM * fy));
}

function turnStop(wet, direction) {
  s.configureAnt({ wet, payloadKg: 20, grade: 0, noise: false });
  s.spawn('antbot', 0, 12, 0);
  s.step(1);
  assert(checkForces(s.ant) < 1e-6);
  near(s.ant.forceN, 129, 1e-8); // No brake torque boost on launch.
  assert(s.ant.wheels[2].normalN > s.ant.wheels[0].normalN);
  step(209, 1);
  near(s.v, 2, 1e-6);
  const start = s.distance;
  let stopS, yawAt200ms, peakSaturation = 0, peakDive = 0, peakRoll = 0;
  for (let frame = 1; frame <= 180; frame++) {
    s.step(0, frame <= 45 ? direction : 0);
    const a = s.ant;
    assert(checkForces(a) < 1e-6);
    near(a.imu.gyroRps[0], a.rollRate, 1e-8);
    near(a.imu.gyroRps[1], -a.pitchRate, 1e-8);
    if (frame === 12) {
      yawAt200ms = s.w;
      const [fl, fr, rl, rr] = a.wheels.map((q) => q.normalN);
      assert(fl + fr > rl + rr);
      assert((fr + rr - fl - rl) * direction > 0);
    }
    if (!stopS && Math.abs(s.v) <= 0.001) stopS = frame / 60;
    peakSaturation = Math.max(peakSaturation, a.saturation);
    peakDive = Math.max(peakDive, -a.bodyPitchRad);
    peakRoll = Math.max(peakRoll, direction * a.bodyRollRad);
  }
  assert(s.hits === 0 && stopS > 0 && peakDive > 0.01 && peakRoll > 0.005);
  near(s.ant.bodyPitchRad, 0, 1e-8);
  near(s.ant.bodyRollRad, 0, 1e-8);
  for (const tire of s.ant.wheels) near(tire.normalN, s.ant.massKg * 9.81 / 4, 1e-8);
  return {wet, direction, stopS, brakingM: s.distance - start, yawAt200ms, peakSaturation, peakDive, peakRoll};
}

const dryTurn = turnStop(false, 1), wetTurn = turnStop(true, 1), mirrored = turnStop(true, -1);
near(dryTurn.brakingM, trials[1].brakingM, 0.001);
assert(wetTurn.brakingM > trials[2].brakingM && wetTurn.stopS > dryTurn.stopS);
assert(wetTurn.yawAt200ms < dryTurn.yawAt200ms);
assert(dryTurn.peakSaturation < 1e-8 && wetTurn.peakSaturation > 0.25);
near(wetTurn.yawAt200ms, -mirrored.yawAt200ms, 1e-8);
near(wetTurn.brakingM, mirrored.brakingM, 0.001);
console.log('AntBot simultaneous braking and turn', JSON.stringify([dryTurn, wetTurn, mirrored]));

s.configureAnt({ wet: false, payloadKg: 0, grade: null, noise: false });
assert.throws(() => s.configureAnt({ payloadKg: 22 }), RangeError);
assert.throws(() => s.configureAnt({ mu: NaN }), RangeError);
s.spawn('antbot', 0, 12, 0);
assert(s.place('barrier', 0, 7));
step(20);
const row = s.sample(true);
near(row.scan[0], 4.7, 0.001);
near(row.antLidar.frontM[30], 4.375, 0.001);
assert(row.antLidar.spin.rangesM.flat().length === 480);
assert(row.antLidar.spin.rangesM.flat().every((r) => r >= 0 && r <= 30));
near(row.ant.imu.accelMps2[2], 9.81, 0.001);
assert.deepEqual(row.scan, row.scanTruth);
s.configureAnt({ noise: true });
assert.notDeepEqual(s.scan, s.scanTruth);
assert.deepEqual(s.sample(true), s.sample(true));
step(30, 0, 1);
near(s.ant.imu.gyroRps[2], 1.1, 0.006);
assert(s.ant.wheels[0].ticks * s.ant.wheels[1].ticks < 0);
assert.equal(row.ant.wheels[0].ticks, 0);
s.spawn('antbot', 0, 12, 0);
step(240, 1);
assert(s.hits === 1 && s.ant.peakImpactMps > 1.5 && s.speed < 0.01);
console.log('AntBot load, slope, braking, tyre saturation, IMU, encoders, LiDAR, impact passed');
s.world.free();
assert.equal(row.antGnss, null);
const outside = new Sim('seoul', 92);
outside.spawn('antbot');
outside.step(0);
const outdoor = outside.sample(true);
assert(outdoor.antGnss.lat > 37 && outdoor.antGnss.lat < 38);
assert(outdoor.antGnss.lon > 126 && outdoor.antGnss.lon < 128);
assert(Math.abs(outdoor.ant.imu.gyroRps[1]) < 0.005);
assert.deepEqual(outdoor.antGnss, outside.sample().antGnss);
assert(outdoor.antLidar.spin.rangesM[0][0] < 2);
console.log('Outdoor GNSS, slope attitude initialization and ground return passed');
outside.world.free();

// Optional single-step stress grid. Each test imposes its own initial velocity.
// It measures force consistency and is independent of navigation rollouts.
if (process.argv.includes('--sweep')) {
  let steps = 0, maxMomentErrorNm = 0, peakUtilization = 0;
  for (const payloadKg of [0, 10, 20]) {
    for (const mu of [0.02, 0.05, 0.1, 0.15, 0.21, 0.35, 0.5, 0.74, 1, 1.5]) {
      for (const grade of [-0.5, -0.25, -0.08, 0, 0.08, 0.25, 0.5]) {
        const antConfig = antSettings(undefined, {mu, payloadKg, grade, noise: false});
        const state = {antConfig, ant: makeAnt(1, antConfig), v: 0, w: 0};
        for (let i = 0; i < 500; i++) {
          state.v = 2 * Math.sin(i * 4);
          state.w = 1.1 * Math.sin(i * 0.111);
          const cmd = {v: i % 9 ? 2 * Math.sin(i * 1.4) : 0, w: 1.1 * Math.cos(i * 0.127)};
          driveAnt(state, cmd, grade, 1 / 60);
          maxMomentErrorNm = Math.max(maxMomentErrorNm, checkForces(state.ant));
          for (const tire of state.ant.wheels) peakUtilization = Math.max(peakUtilization, tire.utilization);
          assert(Number.isFinite(state.v) && Number.isFinite(state.w));
          assert(Math.abs(state.ant.yawNm) <= 29 + 1e-8);
          steps++;
        }
      }
    }
  }
  assert(maxMomentErrorNm < 0.02); // One center-of-pressure correction at saturation.
  console.log('AntBot force sweep', {steps, maxMomentErrorNm, peakUtilization});
}
