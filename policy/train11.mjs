// Train on the same 60 Hz physics and 10 Hz controller used by the browser.
// node policy/train11.mjs out/fit11
import fs from 'node:fs';
import { join } from 'node:path';
import { init } from '../sim.js';
import { rng, clamp } from '../layout.js';
import { run11 } from './scenarios11.js';
import demo from './demo.json' with { type: 'json' };
import { fit } from './fit.js';
import { infer } from '../nav.js';

const out = process.argv[2] || 'out/fit11';
fs.mkdirSync(out, { recursive: true });
function save(file, body) {
  fs.writeFileSync(join(out, file), JSON.stringify(body, null, 2) + '\n', { flag: 'wx' });
}
await init();
const samples = [],
  trace = { dagger: [], rl: [] };

// A simulated expert supervises the learner's visited states, including
// off-axis recoveries. It sees angular speed as well as the learner's inputs.
function teacher(s) {
  const [a, d, f, l, r] = s.auto.inputSI;
  const v = clamp(
    1.06 -
      0.76 * Math.abs(a) -
      0.1 * Math.max(0, 1 - d / 1.25) -
      0.36 * Math.max(0, 1 - f / 3) -
      0.09 * Math.max(0, 1 - Math.min(l, r) / 2.5),
    0,
    1,
  );
  const w = clamp(1.12 * a - 0.085 * s.w, -0.49, 0.49);
  return [v, w];
}
const courses = ['plaza', 'barrier', 'crowd', 'wet', 'loaded', 'crowd', 'crowd', 'crowd'];
let learner = demo;
for (let it = 0; it < 3; ++it) {
  let before = samples.length,
    err = 0,
    corrected = 0;
  const episodes = [];
  for (let i = 0; i < courses.length; i++) {
    const id = courses[i],
      seed = 26100 + it * 10 + i;
    const result = run11(id, seed, learner, (s) => {
      if (!s.auto.inputSI) return; // shared stop/settle phase
      const x = s.auto.x,
        y = teacher(s),
        u = infer(learner, x);
      const delta = Math.hypot(y[0] - u[0], y[1] - u[1]);
      err += delta;
      corrected += +(delta > 0.08);
      samples.push({ x, y });
    });
    episodes.push(result);
  }
  learner = fit(samples, 'ROAM-DAgger');
  const pass = {
    it,
    added: samples.length - before,
    total: samples.length,
    corrected,
    meanL2: err / (samples.length - before),
  };
  console.log('DAgger', pass);
  trace.dagger.push({ ...pass, episodes });
}
save('dagger11.json', learner);

// Episodic reward, with a timeout cost, explicit penalties on robot and
// pedestrian contacts, small human clearance, braking, energy and time.
function reward(t) {
  return (
    (t.status === 'success' ? 35 : -35) -
    t.seconds -
    20 * t.contacts -
    50 * t.pedestrian_contact -
    18 * Math.max(0, 0.34 - (t.min_human_gap_m === '' ? 1 : t.min_human_gap_m)) -
    0.08 * t.braking_events -
    6 * t.energy_Wh
  );
}
const rand = rng(11870201);
function normal() {
  return Math.sqrt(-2 * Math.log(1 - rand())) * Math.cos(2 * Math.PI * rand());
}
const [v, w] = learner.layers[1].w;
let mean = [v[0], v[1], v[3], v[4], v[5], w[1]];
let sd = [0.08, 0.21, 0.12, 0.16, 0.08, 0.3];
const lo = [0.85, -1.25, -0.5, -0.55, -0.3, 0.42],
  hi = [1.24, -0.18, 0, 0, 0, 1.8];
function actor(q) {
  const [speed, a, d, f, l, g] = q;
  const model = structuredClone(learner);
  model.name = 'ROAM-RL';
  model.layers[1].w = [
    [speed, a, a, d, f, l, l, 0, 0],
    [0, g, -g, 0, 0, 0, 0, -g, g],
  ];
  return model;
}
// Cross-entropy method, a black-box policy search. All candidates in a
// generation run paired seeds. No evaluation course IDs or seeds are read.
for (let gen = 0; gen < 4; gen++) {
  const trials = [];
  const tasks = ['barrier', 'crowd', 'crowd', gen % 2 ? 'wet' : 'loaded'];
  for (let i = 0; i < 7; i++) {
    const q = mean.map((m, j) => (i ? clamp(m + normal() * sd[j], lo[j], hi[j]) : m));
    const ctl = actor(q);
    const episodes = tasks.map((id, j) => run11(id, 27100 + gen * 10 + j, ctl));
    const score = episodes.reduce((s, t) => s + reward(t), 0) / episodes.length;
    trials.push({ q, score, episodes });
  }
  trials.sort((a, b) => b.score - a.score);
  const elite = trials.slice(0, 3);
  mean = mean.map((_, j) => elite.reduce((s, t) => s + t.q[j], 0) / elite.length);
  sd = sd.map((s, j) =>
    Math.max(0.5 * s, Math.sqrt(elite.reduce((a, t) => a + (t.q[j] - mean[j]) ** 2, 0) / elite.length)),
  );
  console.log('CEM', gen, 'best', trials[0].score, 'weights', trials[0].q);
  trace.rl.push({ gen, mean, sd, trials });
}
save('rl11.json', { ...actor(mean), method: 'DAgger + episodic cross-entropy method', rollouts: 112 });
save('trace11.json', trace);
