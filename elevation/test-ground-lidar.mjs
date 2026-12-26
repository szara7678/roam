// At 6 degrees below horizontal a 42 cm sensor sees the flat floor 4.02 m
// away along the ray. The primary 120 rays remain horizontal throughout.
import { strict as assert } from 'node:assert';
import { Sim, init } from '../sim.js';

await init();
for (const name of ['seoul', 'factory']) {
  const s = new Sim(name);
  try {
    s.crowd(0);
    const scan = () => {
      const before = s.sample();
      assert(!('groundLidar' in before));
      const { groundLidar: g, ...primary } = s.sample(true);
      assert.deepEqual(before, primary);
      assert.equal(g.labels.length, 120);
      assert.equal(g.rangesM.length, 120);
      assert(g.rangesM.every((r) => r >= 0 && r <= g.maxRangeM));
      assert(g.labels.every((k) => ['ground', 'curb', 'obstacle', 'none'].includes(k)));
      assert.deepEqual(g, s.groundScan());
      return g;
    };
    if (name === 'seoul') {
      s.spawn('rover', 12.1, -9, -Math.PI / 2);
      const blocked = scan();
      assert.equal(blocked.labels[0], 'curb');
      assert(blocked.rangesM[0] > 3 && blocked.rangesM[0] < 3.3);
      assert(s.scan[0] > blocked.rangesM[0]);
      s.spawn('rover', 12.1, -15, -Math.PI / 2);
      const open = scan();
      assert.equal(open.labels[0], 'ground');
      assert(open.rangesM[0] > blocked.rangesM[0]);
      console.log('Eastward curb', blocked.rangesM[0], 'm, crossing ground', open.rangesM[0], 'm.');
      // The same return lands at +90 degrees when the robot faces south.
      s.spawn('rover', 12.1, -9, Math.PI);
      const turned = scan();
      assert.equal(turned.labels[30], 'curb');
      assert.equal(turned.rangesM[30], blocked.rangesM[0]);
    } else {
      s.spawn('rover', 0, 0, 0);
      const floor = scan();
      assert.equal(floor.labels[0], 'ground');
      assert(Math.abs(floor.rangesM[0] - 0.42 / Math.sin(Math.PI / 30)) < 0.001);
      assert(s.place('barrier', 0, -2));
      s.step();
      const wall = scan();
      assert.equal(wall.labels[0], 'obstacle');
      assert(Math.abs(wall.rangesM[0] - 1.7 / Math.cos(Math.PI / 30)) < 0.001);
      console.log('Flat floor', floor.rangesM[0], 'm, barrier', wall.rangesM[0], 'm.');
    }
  } finally {
    s.world.free();
  }
}
console.log('PASS: ground ring, hit labels, yaw indexing, unchanged primary observations.');
