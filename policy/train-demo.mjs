import { readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { examples, fit } from './fit.js';
const [, , output, ...paths] = process.argv;
if (!output || !paths.length) throw Error('usage: node policy/train-demo.mjs model.json run1.jsonl ...');
const rows = paths.flatMap((p) =>
  examples(
    (p.endsWith('.gz') ? gunzipSync(readFileSync(p)).toString() : readFileSync(p, 'utf8'))
      .trim()
      .split(/\r?\n/)
      .map((s) => JSON.parse(s)),
  ),
);
const m = fit(rows);
console.log(m.name, m.samples, m.layers.at(-1).w);
writeFileSync(output, JSON.stringify(m, null, 2) + '\n', { flag: 'wx' });
