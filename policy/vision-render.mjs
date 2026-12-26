// Optional headless runner. View.measure() uses the same RGB, optical depth
// and semantic pass as the browser recording tool.
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync, unlinkSync } from 'node:fs';
import { resolve } from 'node:path';
import { build } from 'esbuild';
const require = createRequire(import.meta.url);
export async function openVision() {
  const { createCanvas, Image, ImageData } = require('@napi-rs/canvas');
  const file = resolve('.vision-' + process.pid + '.cjs');
  const bundle = await build({
    target: 'es2022', bundle: true, platform: 'node', format: 'cjs', write: false,
    loader: { '.wasm': 'binary', '.jpg': 'dataurl', '.png': 'dataurl' },
    stdin: { contents: `
      export {View} from './view.js';
      export {init, Sim} from './sim.js';
      export {preload} from './ground.js';
      export {installCity} from './city.js';
      export {rng} from './layout.js';
      export {drive} from './nav.js';
    `, resolveDir: process.cwd() },
  });
  Object.assign(globalThis, {
    innerWidth: 320, innerHeight: 180, devicePixelRatio: 1, Image,
    ImageData: function(raw, w, h) {return new ImageData(new Uint8ClampedArray(raw), w, h)},
    document: {createElementNS: () => createCanvas(1, 1), createElement: () => createCanvas(1, 1)},
  });
  const proto = Object.getPrototypeOf(createCanvas(1, 1)), previous = proto.getContext;
  proto.getContext = function(type, ...args) {
    return type === 'webgl2' ? null : previous.call(this, type, ...args);
  };
  let m;
  try {
    writeFileSync(file, bundle.outputFiles[0].contents);
    m = require(file);
  } finally {
    delete require.cache[file];
    unlinkSync(file);
  }
  await m.init();
  await m.preload();
  m.installCity(new Uint8Array(readFileSync('citydata/seoul.bin')));
  const view = new m.View(createCanvas(320, 180)), s = new m.Sim('seoul', 4829);
  s.crowd(0);
  s.spawn('antbot');
  view.setup(s);
  return {s, view, rng: m.rng, drive: m.drive};
}
