// Train on the two dry lighting modes. The wet split is evaluated only
// after fitting, with a fixed decision threshold of 0.5.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { features, predict } from './vision-features.js';
import { classId, calibration } from '../sensors.js';
const folder = process.argv[2] || 'out/vision-frames';
const out = process.argv[3] || 'out/vision';
mkdirSync(out, {recursive: true});
const labels = [classId.pedestrian, classId.obstacle, classId.vehicle];
const focal = calibration.K[0][0];
function target(depth, semantic) {
  let count = 0;
  for (let i = 0; i < depth.length; i++) {
    if (!labels.includes(semantic[i])) continue;
    const z = depth[i] / 1000;
    if (z > 0 && z <= 2.5 && Math.abs((i % 320 - 159.5) * z / focal) <= 0.60) count++;
  }
  return +(count >= 40);
}
const N = 320 * 180;
const all = folder.endsWith('.json') ? JSON.parse(readFileSync(folder)) :
  JSON.parse(readFileSync(folder + '/index.json')).map(row => {
  const data = readFileSync(folder + '/' + row.key + '.raw');
  if (data.length !== 7 * N) throw new Error('Missing channel');
  const depth = new Uint16Array(data.buffer, data.byteOffset + 4 * N, N);
  const rgba = data.subarray(0, 4 * N), semantic = data.subarray(6 * N);
  return {...row, x: features(rgba, depth), y: target(depth, semantic)};
});
writeFileSync(out + '/vision-samples.json', '[\n' + all.map(r=>JSON.stringify(r)).join(',\n') + '\n]\n');
const training = all.filter(r => r.split === 'train'), test = all.filter(r => r.split === 'test');
function fit(start, stop) {
  const n = training.length, zero = () => Array(8).fill(0);
  const mean = zero().map((_, j) => training.reduce((sum, r) => sum + r.x[j], 0) / n);
  const sd = mean.map((u, j) => Math.max(1e-5,
    Math.sqrt(training.reduce((sum, r) => sum + (r.x[j] - u) ** 2, 0) / n)));
  const model = { mean, sd, weight: zero(), bias: 0 };
  for (let epoch = 0; epoch < 900; epoch++) {
    const grad = zero();
    let error = 0;
    for (const {x, y} of training) {
      const e = predict(model, x) - y;
      error += e;
      for (let j = start; j < stop; j++) grad[j] += e * (x[j] - mean[j]) / sd[j];
    }
    model.bias -= 0.15 * error / n;
    for (let j = start; j < stop; j++) model.weight[j] -= 0.15 * (grad[j] / n + 0.006 * model.weight[j]);
  }
  return model;
}
function score(model, rows) {
  const counts = {tp: 0, fp: 0, tn: 0, fn: 0};
  for (const {x, y} of rows) {
    const p = predict(model, x);
    counts[p >= 0.5 ? (y ? 'tp' : 'fp') : (y ? 'fn' : 'tn')]++;
  }
  return {...counts, accuracy: (counts.tp + counts.tn) / rows.length};
}
const models = { rgb: fit(0, 4), depth: fit(4, 8), rgbd: fit(0, 8) };
const summary = Object.fromEntries(Object.entries(models).map(([key, model]) =>
  [key, {training: score(model, training), test: score(model, test)}]));
writeFileSync(out + '/vision.json', JSON.stringify(models.rgbd, null, 2) + '\n');
writeFileSync(out + '/vision-metrics.json', JSON.stringify(summary, null, 2) + '\n');
writeFileSync(out + '/vision.csv', 'key,split,light,seed,kind,label,rgb,depth,rgbd\n' +
  all.map(r => [r.key, r.split, r.light, r.seed, r.kind, r.y,
    ...Object.values(models).map(m => predict(m, r.x).toFixed(5))].join(',')).join('\n') + '\n');
console.log(summary);
