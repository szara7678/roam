// Collect on the Gwanghwamun extract only. The teacher observes walker
// velocities for labels. The learner has no world model or walker handles.
import fs from 'node:fs';
import { join } from 'node:path';
import { installCity } from '../city.js';
import { rng } from '../layout.js';
import { run12, cases12 } from './scenarios12.js';
import { render12, features12, predict12, featureGroups12 } from './fusion12.js';

const output = process.argv[2] ?? 'out/fit12';
fs.mkdirSync(output, { recursive: true });
const write = (file, obj) =>
  fs.writeFileSync(join(output, file), JSON.stringify(obj, null, 2) + '\n', { flag: 'wx' });
installCity(fs.readFileSync(new URL('../citydata/seoul.bin', import.meta.url)));

export function teacher(s) {
  // Predicted clearance if the robot proceeded ahead at nominal 1.7 m/s.
  // Freeze the current heading, assume constant velocity for up to 1.45 s.
  const fx = -Math.sin(s.pos.yaw),
    fz = -Math.cos(s.pos.yaw);
  let danger = 0;
  for (const p of s.people) {
    const x = p.x - s.pos.x,
      z = p.z - s.pos.z;
    if (x * fx + z * fz < 0.02 || x * x + z * z > 49) continue;
    const a = p.vx - fx * 1.7,
      b = p.vz - fz * 1.7;
    const t = Math.min(1.45, Math.max(0, -(x * a + z * b) / Math.max(0.001, a * a + b * b)));
    const gap = Math.hypot(x + a * t, z + b * t) - 0.48 - p.r;
    const urgency = 1 - Math.max(0, t - 0.75) * 0.51;
    danger = Math.max(danger, Math.min(1, Math.max(0, (0.56 - gap) / 0.5)) * urgency);
  }
  return danger;
}

const area = 'gwanghwamun',
  actor = 'ROAM-RL';
const traces = [];
function gather(split, seedBase, count) {
  const rows = [];
  for (let i = 0; i < count; i++)
    for (let j = 0; j < cases12.length; j++) {
      const seed = seedBase + i * cases12.length + j;
      const before = rows.length;
      let last = null;
      run12(area, cases12[j], seed, actor, {
        observe(s) {
          if (s.frame % 12) return;
          const raw = render12(s.pos, s.discs ?? s.people.concat(s.items), s.scan);
          const x = features12(raw, last, s.v),
            y = teacher(s);
          if (!x.every(Number.isFinite) || !Number.isFinite(y)) throw Error('Invalid training frame');
          rows.push({ x, y });
          last = raw;
        },
      });
      if (rows.length <= before) throw Error('Empty trajectory');
      traces.push({ split, case: cases12[j], seed, frames: rows.length - before });
    }
  return rows;
}

const train = gather('train', 64100, 16);
const validation = gather('validation', 66100, 5);
const size = featureGroups12.length,
  K = 12,
  batch = 64,
  epochs = 24,
  networkSeed = 122706;
const summarize = (rows) => ({
  frames: rows.length,
  high: rows.filter((t) => t.y >= 0.5).length,
  mean: rows.reduce((a, t) => a + t.y, 0) / rows.length,
});
console.log('Gwanghwamun train, holdout', summarize(train), summarize(validation));
function evaluate(rows, model, mean = 0) {
  let sum = 0,
    positive = 0,
    lost = 0,
    detected = 0,
    truePositive = 0;
  for (const { x, y } of rows) {
    const p = model ? predict12(x, model) : mean;
    sum += (p - y) ** 2;
    if (y >= 0.5) positive++;
    if (y >= 0.5 && p < 0.5) lost++;
    if (p >= 0.5) detected++;
    if (p >= 0.5 && y >= 0.5) truePositive++;
  }
  return {
    mse: sum / rows.length,
    precision: detected ? truePositive / detected : null,
    recall: positive ? 1 - lost / positive : null,
  };
}
function trainMLP(skip = '') {
  const rand = rng(networkSeed);
  const system = featureGroups12.map((x) => Number(x !== skip));
  const stride = size + 1,
    start = K * stride,
    end = start + K;
  const p = new Float64Array(end + 1);
  const init = () => (rand() - 0.5) * Math.sqrt(24 / (size + K));
  for (let j = 0; j < end; j++) p[j] = init();
  for (let i = 0; i < K; i++) for (let j = 0; j < size; j++) p[i * stride + j] *= system[j];
  const m = new Float64Array(p.length),
    v = new Float64Array(p.length),
    g = new Float64Array(p.length);
  const h = new Float64Array(K),
    schedule = train.slice();
  const model = () => ({
    fitted: true,
    format: 'roam-speed-fusion-1',
    site: area,
    reference: actor,
    trainFrames: train.length,
    hidden: Array.from({ length: K }, (_, i) => Array.from(p.slice(i * stride, (i + 1) * stride))),
    output: Array.from(p.slice(start, end)),
    bias: p[end],
  });
  const history = [];
  let t = 0;
  for (let epoch = 1; epoch <= epochs; epoch++) {
    for (let i = schedule.length - 1; i; i--) {
      const k = Math.floor(rand() * (i + 1));
      [schedule[k], schedule[i]] = [schedule[i], schedule[k]];
    }
    const lr = epoch <= 16 ? 0.008 : 0.003;
    for (let q = 0; q < schedule.length; q += batch) {
      const stop = Math.min(schedule.length, q + batch);
      g.fill(0);
      for (let r = q; r < stop; r++) {
        const { x, y } = schedule[r];
        let score = p[end];
        for (let i = 0; i < K; i++) {
          const base = i * stride;
          let a = p[base + size];
          for (let j = 0; j < size; j++) a += p[base + j] * x[j];
          h[i] = Math.tanh(a);
          score += p[start + i] * h[i];
        }
        const error = 1 / (1 + Math.exp(-score)) - y; // derivative of soft-label BCE
        g[end] += error;
        for (let i = 0; i < K; i++) {
          const base = i * stride;
          const inner = error * p[start + i] * (1 - h[i] * h[i]);
          for (let j = 0; j < size; j++) g[base + j] += inner * x[j] * system[j];
          g[base + size] += inner;
          g[start + i] += h[i] * error;
        }
      }
      t++;
      const bias = (lr * Math.sqrt(1 - 0.999 ** t)) / (1 - 0.9 ** t);
      for (let j = 0; j < p.length; j++) {
        const grad = g[j] / (stop - q);
        m[j] = 0.9 * m[j] + 0.1 * grad;
        v[j] = 0.999 * v[j] + 0.001 * grad * grad;
        p[j] -= (bias * m[j]) / (Math.sqrt(v[j]) + 1e-8);
      }
    }
    if (epoch === 1 || epoch % 4 === 0) history.push({ epoch, ...evaluate(validation, model()) });
  }
  return { model: model(), history };
}
const { model, history } = trainMLP();
console.log('Full', history.at(-1));
write('fusion12.json', model);
const ablation = {};
for (const group of ['rgb', 'depth', 'laser']) {
  const result = trainMLP(group);
  ablation[group] = result.history.at(-1);
  console.log('without', group, ablation[group]);
}
write('v12-sensor.json', {
  area,
  actor,
  train: summarize(train),
  validation: summarize(validation),
  constant: evaluate(validation, null, summarize(train).mean),
  history,
  ablation,
  config: { networkSeed, K, batch, epochs, dimensions: size, period: 0.2 },
  traces,
});
