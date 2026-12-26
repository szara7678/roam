import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const { instance } = await WebAssembly.instantiate(readFileSync(new URL('./render.wasm', import.meta.url)));
const r = instance.exports;
r.memory.grow(18);
const heap = r.__heap_base.value;
const image = new Uint32Array(r.memory.buffer, heap, 1024 * 256);
image.fill(0xff909090);
// A leaf against a transparent texel must not acquire a black fringe.
image.fill(0, 0, 16);
image[0] = 0xff36b657;
assert.equal(r.pyramid(heap, 4, 4), 20);
assert.equal(image[16] >>> 24, 63);
assert.equal(image[16] & 0xffffff, 0x36b657);
const w = 140,
  h = 90,
  count = w * h;
const matrix = new Float32Array(r.memory.buffer, r.view(), 16);
matrix.set([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
const colors = new Uint32Array(r.memory.buffer, r.frame(), count);
const z = new Float32Array(r.memory.buffer, r.depth(), count);
const labels = new Uint8Array(r.memory.buffer, r.labels(), count);
for (let weather = 0; weather < 3; weather++) {
  r.begin(w, h, 80, 0, 1, 0, 0, 0, 0, heap, 0, weather);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const k = y * w + x;
      if (y >= h / 2) {
        labels[k] = 2;
        z[k] = (y + 0.5 - h / 2) / 80;
        colors[k] = 0xff504944;
      } else if (y > 12 && x > 50 && x < 80) {
        labels[k] = 9;
        z[k] = 0.065;
        colors[k] = 0xff4621c1;
      }
    }
  const a = z.slice(),
    b = labels.slice(),
    original = colors.slice();
  r.contact(0, 0, -3, 1.4, 1.6, 1, 0);
  r.finish(1, 1);
  assert.deepEqual(z, a);
  assert.deepEqual(labels, b);
  assert.notDeepEqual(colors, original);
  assert(colors.every((p) => p >>> 24 === 255));
}
console.log('Texture alpha, weather, immutable optical Z and class IDs passed');

// Fixed-depth wall with a nearby lip. The distant foreground must not cast a
// false halo across unrelated geometry, and the contact term must stay local.
const probe = Math.floor(h / 2) * w + Math.floor(w / 2);
function wall(offset, field, weather = 0) {
  r.begin(w, h, 80, 0, 1, 0, 0, 0, 0, heap, 0, weather);
  z.fill(0.25);
  labels.fill(9);
  colors.fill(0xff808080);
  if (offset) for (let i = 0; i < count; i++) if (i % w >= w / 2 + 2) z[i] = 1 / (4 - offset);
  image.fill((6400 << 16) | field, 0, 4); // elevation 0 metres
  r.field(heap, 2, 2, -5, -9, 10);
  const ref = z.slice(),
    classes = labels.slice();
  r.finish(1, 0);
  assert.deepEqual(z, ref);
  assert.deepEqual(labels, classes);
  return colors[probe] & 255;
}
const unobstructed = wall(0, 0);
assert.ok(wall(0.24, 0) < unobstructed);
assert.equal(wall(3, 0), unobstructed);
assert.ok(wall(0, 255) < unobstructed);
assert.equal(wall(0, 255 << 8), unobstructed);
assert.ok(wall(0, 255 << 8, 1) > wall(0, 0, 1));
r.field(0, 0, 0, 0, 0, 1);

// A single RGB test triangle exercises the perspective color path of the
// skinned pedestrian / vehicle mesh without loading the browser renderer.
const model = new Float32Array(r.memory.buffer, r.object(), 16);
model.set(matrix);
const xyz = heap + 64,
  rgb = xyz + 36,
  ix = rgb + 36;
new Float32Array(r.memory.buffer, xyz, 9).set([-1, -1, -2, 1, -1, -2, 0, 1, -2]);
new Float32Array(r.memory.buffer, rgb, 9).set([1, 0, 0, 0, 1, 0, 0, 0, 1]);
new Uint32Array(r.memory.buffer, ix, 3).set([0, 1, 2]);
for (const id of [15, 16, 19]) {
  r.begin(w, h, 80, 0, 1, 0, 0, 0, 0, heap, 0, 0);
  r.draw(xyz, rgb, 0, ix, 3, 3, 0, 0, 0, (id << 8) | 1, 1);
  const color = colors[probe];
  assert.equal(labels[probe], id);
  assert.equal(z[probe], 0.5);
  assert.ok((color & 255) > 45 && ((color >> 8) & 255) > 45 && ((color >> 16) & 255) > 110);
}
console.log('Metric occlusion, lamp falloff and actor interpolation passed');
