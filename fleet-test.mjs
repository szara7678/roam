import { init, Sim } from './sim.js';
import { fleet } from './fleet.js';
import { runCase, caseSteps } from './suite.js';
import { robotModel } from './robot-models.js';
import * as T from 'three';
import assert from 'node:assert/strict';
await init();
const s = new Sim('factory');
s.crowd(0);
for (const [k, p] of Object.entries(fleet)) {
  const group = robotModel(k);
  group.userData.animate(0, 0, 0);
  const size = new T.Box3().setFromObject(group).getSize(new T.Vector3());
  assert(Math.abs(size.y - p.height) < 0.009, k + ' geometry height');
  if (p.width)
    assert(
      Math.abs(size.x - p.width) < 0.018 && Math.abs(size.z - p.length) < 0.018,
      k + ' geometry footprint',
    );
  group.userData.dispose();
  s.spawn(k, 0, 12, 0);
  s.distance = 0;
  for (let i = 0; i < 180; i++) s.step(1, 0, true);
  const row = s.sample(true);
  assert.equal(s.hits, 0);
  assert(s.distance > 2.4 * p.speed && s.distance < 3.01 * p.speed);
  assert.equal(row.robot, p.name);
  assert.equal(row.laserHeightM, p.laser);
  assert.equal(row.groundLidar.originHeightM, p.laser);
  assert.equal(row.scan.length, 120);
  assert.equal(row.action[0], p.speed);
  for (let i = 0; i < 60; i++) s.step(0, -1);
  assert(Math.abs(s.w + p.turn) < 0.001);
  console.log(k, 'velocity, geometry, scan height passed');
}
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
