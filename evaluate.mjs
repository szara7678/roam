import { init, robots } from './sim.js';
import { runCase, courses } from './suite.js';
import { base, checkPolicy } from './nav.js';
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs';
const [output = 'evaluation', policy, mode = 'rover', rounds = '3'] = process.argv.slice(2);
if (!Object.hasOwn(robots, mode) || !Number.isInteger(+rounds) || +rounds < 1)
  throw Error(
    'Usage: node evaluate.mjs NEW_DIRECTORY [actor.json|-] [leo|burger|waffle|toddler|walk|bike|rover|humanoid] [rounds]',
  );
const candidate = policy && policy !== '-' ? checkPolicy(JSON.parse(readFileSync(policy, 'utf8'))) : base;
mkdirSync(output);
await init();
const rows = [];
for (let s = 0; s < +rounds; s++)
  for (let i = 0; i < courses.length; i++)
    for (let m of [null, candidate]) {
      const logs = [],
        r = runCase(i, m, 890 + s, mode, !s && m ? logs : null);
      rows.push(r);
      console.log(r.seed, r.course, r.policy, r.status, r.duration, r.distance, r.collisions);
      if (logs.length)
        writeFileSync(
          output + '/course-' + (i + 1) + '.jsonl',
          logs.map((o) => JSON.stringify(o)).join('\n') + '\n',
        );
    }
writeFileSync(output + '/results.json', JSON.stringify(rows, null, 2));
for (const m of ['P', candidate.name]) {
  const rr = rows.filter((r) => r.policy === m);
  console.log(
    m,
    'completed',
    rr.filter((r) => r.status === 'success').length,
    '/',
    rr.length,
    'collisions',
    rr.reduce((s, r) => s + r.collisions, 0),
  );
}
