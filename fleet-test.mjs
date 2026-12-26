import { init, Sim } from './sim.js';
import { fleet } from './fleet.js';
import { runCase, caseSteps } from './suite.js';
import expected from './robot_lab/origins.json' with { type: 'json' };
import largeExpected from './robot_lab/large/origins.json' with { type: 'json' };
import { descriptions, makeJoints } from './joints.js';
import { robotModel } from './robot-models.js';
import * as T from 'three';
import assert from 'node:assert/strict';
await init();
const s = new Sim('factory');
s.crowd(0);
for (const [k, p] of Object.entries(fleet)) {
  const group = robotModel(k);
  group.userData.animate(0, 0, 0);
  const bounds = new T.Box3().setFromObject(group, true);
  const size = bounds.getSize(new T.Vector3());
  // Compare to the actual antenna option / home configuration in the source file.
  const modelHeight = { leo: 0.249, burger: 0.191, waffle: 0.141, toddler: 0.5325, g1: 1.323, antbot: 1.352 };
  assert(Math.abs(size.y - modelHeight[k]) < 0.005, k + ' source height ' + size.y);
  assert(Math.abs(bounds.min.y) < 0.004);
  const entries = Object.entries(expected[k] || largeExpected[k]);
  assert.equal(entries.length, descriptions[k].links.length);
  for (const [name, [x, y, z]] of entries) {
    const point = group.getObjectByName(name).getWorldPosition(new T.Vector3());
    assert(point.distanceTo(new T.Vector3(-y, z, -x)) < 2e-6, k + ' origin ' + name + ' ' + point.toArray());
  }
  console.log(k, entries.length, 'origins match reference');
  // AntBot's flag projects beyond the body. Its rigid chassis dimensions
  // in fleet.js exclude the pole and fabric.
  const visualWidth = k === 'antbot' ? 0.645 : p.width;
  if (p.width)
    assert(
      Math.abs(size.x - visualWidth) < 0.018 && Math.abs(size.z - p.length) < 0.018,
      k + ' geometry footprint',
    );

  s.spawn(k, 0, 12, 0);
  s.distance = 0;
  for (let i = 0; i < 180; i++) s.step(1, 0, true);
  const row = s.sample(true);
  assert.equal(s.hits, 0);
  assert(s.distance > 2.4 * p.speed && s.distance < 3.01 * p.speed);
  assert.equal(row.robot, p.name);
  assert.equal(row.modelFormat, k === 'toddler' ? 'MJCF' : 'URDF');
  assert.equal(
    Object.keys(row.jointPositionRad).length,
    { burger: 2, waffle: 2, leo: 4, toddler: 44, g1: 29, antbot: 8 }[k],
  );
  group.userData.animate(s.t, s.speed, s.w, row.jointPositionRad);
  group.updateMatrixWorld(true);
  for (const l of descriptions[k].links.filter((link) => link.axis)) {
    const angle = row.jointPositionRad[l.joint];
    assert(Number.isFinite(angle));
    if (l.radius) assert(Math.abs(angle * l.radius - s.distance) < 0.001);
    else assert(angle >= l.limits[0] - 1e-6 && angle <= l.limits[1] + 1e-6);
  }
  group.userData.dispose();
  assert.equal(row.laserHeightM, p.laser);
  assert.equal(row.groundLidar.originHeightM, p.laser);
  assert.equal(row.scan.length, 120);
  assert.equal(row.action[0], p.speed);
  for (let i = 0; i < 60; i++) s.step(0, -1);
  assert(Math.abs(s.w + p.turn) < 0.001);
  console.log(k, 'velocity, geometry, scan height passed');
}
const crab = makeJoints('antbot');
for (let i = 0; i < 30; i++) crab.advance(0, 0.01, 1 / 60);
for (const axle of ['front', 'rear']) {
  const left = crab.angles['steering_' + axle + '_left_joint'];
  const right = crab.angles['steering_' + axle + '_right_joint'];
  assert(Math.abs(left + right) < 1e-8);
  assert(Math.abs(Math.abs(left) - Math.atan2(0.265, 0.2005)) < 1e-8);
}
const gait = makeJoints('g1');
let raised = 0;
for (let i = 0; i < 120; i++) {
  gait.advance(0.015, 0, 1 / 60);
  const a = gait.angles;
  const sum = a.left_hip_pitch_joint + a.left_knee_joint + a.left_ankle_pitch_joint;
  assert(Math.abs(sum) < 1e-6);
  raised = Math.max(raised, a.left_knee_joint);
}
assert(raised > 0.45);
s.world.free();
const trial = caseSteps(0, undefined, 890, 'leo');
assert(!trial.next().done);
trial.return();
if (process.argv.includes('--courses')) {
  for (const k of Object.keys(fleet))
    for (const i of [0, 4]) {
      const out = runCase(i, undefined, 890, k);
      console.log(JSON.stringify(out));
      assert.equal(out.status, 'success');
      assert.equal(out.collisions, 0);
      assert(out.goalError <= 0.25);
    }
}
