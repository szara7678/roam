// Matched initial conditions. Changing the controller intentionally changes later encounters.
import { init } from './sim.js';
import { fleet } from './fleet.js';
import { runCase } from './suite.js';
import { base } from './nav.js';
import { writeFileSync } from 'node:fs';
await init();
const rows = [];
for (const seed of [890, 891, 892]) {
  for (const robot of Object.keys(fleet)) {
    for (const course of [0, 4]) {
      for (const policy of [null, base]) {
        const result = runCase(course, policy, seed, robot);
        rows.push(result);
        console.log(robot, seed, course, result.policy, result.status, result.duration, result.collisions);
      }
    }
  }
}
writeFileSync(process.argv[2] || 'benchmark-results.json', JSON.stringify(rows, null, 2) + '\n');
