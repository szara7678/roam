// Terminal joystick for reproducible interventions. Values are explicit commands,
// never computed by the navigation stack. One tick = 6 physics steps.
import { Sim, init } from '../sim.js';
import { angle } from '../nav.js';
import { createInterface } from 'node:readline';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
await init();
const out = process.argv[2] || 'recordings';
mkdirSync(out, { recursive: true });
let s,
  goal,
  episode,
  rows,
  history = [];
function observe() {
  const { x, z, yaw } = s.pos;
  const diff = angle(Math.atan2(x - goal.x, z - goal.z) - yaw);
  return [
    diff,
    Math.hypot(x - goal.x, z - goal.z),
    Math.min(...s.scan.slice(-5), ...s.scan.slice(0, 6)),
    Math.min(...s.scan.slice(6, 26)),
    Math.min(...s.scan.slice(-25, -5)),
  ];
}
function command(line) {
  if (!line) return;
  const [op, ...tokens] = line.trim().split(/\s+/);
  if (op === 'start') {
    if (s) throw Error('end the previous run first');
    const [scene, robot, ...params] = tokens,
      [seed, n, x, z, yaw] = params.map(Number);
    s = new Sim(scene, seed);
    s.spawn(robot, x, z, yaw);
    s.crowd(n);
    s.sense();
    episode = history.length;
    rows = [];
    history.push([line]);
    return;
  }
  if (!s) throw Error('start a run');
  history[episode].push(line);
  if (op === 'end') {
    writeFileSync(
      join(out, 'take-' + episode + '.jsonl'),
      rows.map((x) => JSON.stringify(x)).join('\n') + '\n',
    );
    writeFileSync(join(out, 'joystick.txt'), history.flat().join('\n') + '\n');
    console.log(episode, 'saved', rows.length, 'frames', s.distance.toFixed(2), 'm', s.hits, 'contacts');
    s.world.free();
    s = null;
    goal = null;
    return;
  }
  if (op === 'goal') {
    const [x, z] = tokens.map(Number);
    goal = { x, z };
  } else
    for (const segment of line.split(',')) {
      const [N, v, w] = segment.trim().split(/\s+/).map(Number);
      if (!goal || !Number.isInteger(N) || N < 1 || N > 1200 || !(v >= 0 && v <= 1) || !(Math.abs(w) <= 1))
        throw Error('ticks, forward, left');
      for (let i = 0; i < N; i++) {
        const row = s.sample(),
          [a, d, f, l, r] = observe();
        if (s.job || row.policy) throw Error('manual only');
        for (let k = 0; k < 6; k++) s.step(v, w);
        rows.push({
          ...row,
          goal,
          obs: [
            a / Math.PI,
            Math.min(1, d / 5),
            Math.min(1, f / 6),
            Math.min(1, l / 5),
            Math.min(1, r / 5),
          ].map((t) => +t.toFixed(6)),
          stick: [v, w],
          action: [...s.action],
          source: 'stick',
          collision: s.touch,
          hits: s.hits,
        });
      }
    }
  if (!process.argv[3]) {
    s.sense();
    console.log(
      't, x,z, yaw / err°,goal,front,L,R / hits ',
      [s.t, s.pos.x, s.pos.z, s.pos.yaw, ...observe().map((v, i) => (i ? v : (v * 180) / Math.PI)), s.hits]
        .map((t) => +t.toFixed(3))
        .join(' '),
    );
  }
}
if (process.argv[3]) for (const line of readFileSync(process.argv[3], 'utf8').split('\n')) command(line);
else for await (const line of createInterface({ input: process.stdin, terminal: false })) command(line);
