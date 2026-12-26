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
