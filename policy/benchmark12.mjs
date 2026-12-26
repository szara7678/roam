// Run with node policy/benchmark12.mjs from the repository root.
import { readFileSync, writeFileSync } from 'node:fs';
import { Worker, isMainThread, workerData } from 'node:worker_threads';
import { installCity } from '../city.js';
import { areas12, cases12, policies12, run12 } from './scenarios12.js';
import fusion from './fusion12.js';
import weights from './fusion12.json' with { type: 'json' };

if (!weights.fitted) throw Error('Train the fusion guard before running the benchmark');
if (isMainThread) {
  // One read-only map and one simulation at a time per worker.
  await Promise.all(areas12.map(area => new Promise((resolve, reject) => {
    const worker = new Worker(new URL(import.meta.url), { workerData: area });
    worker.on('error', reject);
    worker.on('exit', code => code === 0 ? resolve() : reject(Error(area + ' worker exit ' + code)));
  })));
  await import('./benchmark12-report.mjs');
} else {
  installCity(readFileSync('citydata/seoul.bin'));
  const rows = [], area = workerData;
  for (const course of cases12) {
    for (let seed = 12100; seed < 12200; seed++) {
      for (const policy of policies12) {
        const result = run12(area, course, seed, policy, { fusion });
        if (!rows.length) rows.push(Object.keys(result).join(','));
        rows.push(Object.values(result).map(v => {
          if (typeof v !== 'number') return v;
          if (!Number.isFinite(v)) throw Error('Non-finite result');
          return Number.isInteger(v) ? v : v.toFixed(6);
        }).join(','));
      }
    }
    console.log(area, course, rows.length - 1);
  }
  writeFileSync('reports/v12-' + area + '.csv', rows.join('\n') + '\n');
}
