import { init } from './sim.js';
import { fleet } from './fleet.js';
import { runCase } from './suite.js';
import { base } from './nav.js';
import demo from './policy/demo.json' with { type: 'json' };
import { writeFileSync, appendFileSync } from 'node:fs';
await init();
const output = process.argv[2] || 'results07.csv';
const robots = process.argv.slice(3);
writeFileSync(output, 'robot,seed,course,policy,status,seconds,contacts,metres,goal_error_m,reroutes\n', {
  flag: 'wx',
});
for (const robot of robots.length ? robots : Object.keys(fleet)) {
  if (!fleet[robot]) throw Error('missing ' + robot);
  // No dynamic participants indoors, so one seed suffices there.
  for (const [seed, course] of [
    [940, 0],
    [941, 0],
    [942, 0],
    [940, 4],
  ]) {
    for (const ctl of [null, base, demo]) {
      const r = runCase(course, ctl, seed, robot);
      const line = [
        robot,
        seed,
        course,
        r.policy,
        r.status,
        r.duration,
        r.collisions,
        r.distance,
        r.goalError,
        r.reroutes,
      ].join(',');
      appendFileSync(output, line + '\n');
      console.log(line);
    }
  }
}
