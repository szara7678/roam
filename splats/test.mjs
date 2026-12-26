import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { build } from 'esbuild';
import assert from 'node:assert/strict';
const src = new URL('./engine.js', import.meta.url);
const js = (
  await build({
    entryPoints: [src.pathname],
    bundle: true,
    platform: 'node',
    format: 'esm',
    target: 'es2022',
    write: false,
    loader: { '.wasm': 'binary' },
  })
).outputFiles[0].contents;
const { engine, cameraAt } = await import(
  'data:text/javascript;base64,' + Buffer.from(js).toString('base64')
);
assert.throws(() => engine(new Uint8Array(34)));
const scan = readFileSync(new URL('./sapporo.splat', import.meta.url));
const hash = (a) => createHash('sha256').update(a).digest('hex');
assert.equal(hash(scan), 'e6e2fa9de5238e6ce7b0b90efba76dec138a8e26124265ded09c0e267c11bf46');
const viewer = engine(scan);
assert.equal(viewer.n, 375000);
const frame = (t, p) => hash(viewer.render(256, 144, cameraAt(t), true, p));
const a = frame(0, false),
  b = frame(1, false),
  c = frame(0, true);
assert.equal(a, frame(0, false));
assert.equal(new Set([a, b, c]).size, 3);
console.log('PASS: 375000 Gaussians, two poses, center view, stable replay');
