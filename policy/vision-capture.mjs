// Render synthetic observations in a new folder. The packed frame layout is
// [RGBA8 of 320×180][little-endian optical mm uint16][semantic ID uint8].
import { openVision } from './vision-render.mjs';
import { mkdirSync, writeFileSync } from 'node:fs';
const out = process.argv[2] || 'out/vision-frames';
mkdirSync(out, {recursive: true});
const { s, view, rng } = await openVision();
const records = [];
for (const [split, light, seed] of [['train', 0, 420], ['train', 1, 421], ['test', 2, 524]]) {
  view.setLight(light);
  const rand = rng(seed);
  for (let i = 0; i < (light === 1 ? 12 : 24); i++) {
    s.clear();
    s.crowd(0);
    let x = -5 + 12 * rand(), z = -12 - rand() * 16;
    const yaw = (rand() - 0.5) * 0.69;
    const d = i % 4 < 2 ? 0.95 + 1.86 * rand() : 3.64 + 2.6 * rand();
    const side = (rand() - 0.5) * (i % 4 === 3 ? 5 : 1.18);
    const kind = ['person', 'barrier', 'cone', 'person', 'crate', 'person'][Math.floor(i / 4) % 6];
    let tx = x - Math.sin(yaw) * d + Math.cos(yaw) * side;
    let tz = z - Math.cos(yaw) * d - Math.sin(yaw) * side;
    // Keep the object-camera pose, shifting the pair to an open patch
    // when the random point would place a barrier inside a mapped solid.
    if (s.nav.raw[s.nav.idx({x: tx, z: tz})]) {
      x += 7 - tx;
      z += -19 - tz;
      tx = 7;
      tz = -19;
    }
    s.spawn('antbot', x + Math.sin(yaw) * 2, z + Math.cos(yaw) * 2, yaw);
    if (kind === 'person') {
      s.walker({x: tx, z: tz});
      s.people[0].yaw = rand() * Math.PI * 2;
    } else {
      if (!s.place(kind, tx, tz)) throw Error('placement failed ' + i);
      const o = s.items[0];
      o.body.setTranslation({x: tx, y: s.H(tx, tz) + o.h / 2, z: tz}, true);
    }
    s.spawn('antbot', x, z, yaw);
    s.t = rand() * 13;
    view.sync(s, false, false);
    const frame = view.measure();
    const key = records.length;
    const rgb = frame.canvas.getContext('2d').getImageData(0, 0, 320, 180).data;
    writeFileSync(out + '/' + key + '.raw', Buffer.concat([
      Buffer.from(rgb.buffer), Buffer.from(frame.depth.buffer), Buffer.from(frame.semantic.buffer),
    ]));
    if (i < 8) writeFileSync(out + '/' + key + '.jpg', frame.canvas.toBuffer('image/jpeg', 92));
    records.push({key, split, light: frame.weather, seed, kind});
    if (i % 8 === 0) {
      globalThis.gc?.();
      console.log(records.length, frame.weather, Date.now(), Math.round(process.memoryUsage().rss/1e6));
    }
  }
}
writeFileSync(out + '/index.json', JSON.stringify(records));
s.world.free();
