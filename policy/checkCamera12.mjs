// Optional open-loop transfer check in the actual software sensor.
// node --expose-gc policy/checkCamera12.mjs out/camera12.json
import { openVision } from './vision-render.mjs';
import { render12, fusion12, fullGuard12 } from './fusion12.js';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { createRequire } from 'node:module';

const target = process.argv[2] || 'out/camera12.json';
mkdirSync(dirname(target), { recursive: true });
const { s, view } = await openVision();
const rows = [];
const speed = 1.35,
  dt = 0.2;
const pairs = [
  ['clear', null, null, 0],
  ['far', 5, 0, 0],
  ['ahead', 1.55, 0, 0],
  ['entering', 1.55, 0.82, -1.25],
  ['leaving', 1.55, 0.82, 1.25],
  ['side', 1.55, -1.75, 0],
];
const rounded = (n) => Math.round(n * 1e5) / 1e5;
const values = (a) => ({ risk: rounded(a.risk), cap: rounded(a.cap) });
const times = [-dt, 0];
try {
  for (let light = 0; light < 3; light++) {
    view.setLight(light);
    for (const [name, range, side, vx] of pairs) {
      s.clear();
      s.crowd(0);
      let previous = null,
        prevFull = null;
      const row = { name, light, range, side, vx };
      if (range !== null) s.walker({ x: 7 + side - vx * dt, z: -17 - range });
      for (const t of times) {
        const discs = [];
        if (range !== null) {
          const p = s.people[0];
          p.x = 7 + side + vx * t;
          p.speed = Math.abs(vx);
          p.yaw = (-Math.sign(vx) * Math.PI) / 2;
          p.body.setTranslation({ x: p.x, y: s.H(p.x, p.z) + 0.87, z: p.z }, true);
          discs.push({ ...p, r: 0.32, h: 1.74 });
        }
        s.spawn('antbot', 7, -17 - speed * t, 0);
        s.t = 1 + t;
        s.frame = Math.round(60 * s.t);
        s.sense();
        view.sync(s, false, false);
        const f = view.measure();
        const rgb = f.canvas.getContext('2d').getImageData(0, 0, 320, 180).data;
        const full = fullGuard12(rgb, f.depth, s.scan, speed, prevFull);
        const raw = render12(s.pos, discs, s.scan);
        const analytic = fusion12(raw, previous, speed);
        previous = raw;
        prevFull = full.frame;
        if (t === 0) {
          const i = 24 + 48 * 8;
          row.frontLaser = s.scan[0];
          row.camera = { ...values(full), centerZ: rounded(full.frame.depth[i]) };
          row.analytic = { ...values(analytic), centerZ: rounded(raw.depth[i]) };
          if (!Number.isFinite(full.risk + analytic.risk)) throw Error('invalid score');
          rows.push(row);
        }
      }
      globalThis.gc?.();
      console.log(
        row.light,
        row.name,
        row.camera.risk,
        row.analytic.risk,
        'RSS MB',
        Math.round(process.memoryUsage().rss / 1e6),
      );
    }
  }
} finally {
  s.world.free();
}
const r = rows.length;
const result = {
  site: 'gwanghwamun',
  source: 'View.measure',
  seed: 4829,
  lighting: ['day', 'sunset', 'wet'],
  camera: '320x180',
  speed,
  dt,
  canvasVersion: createRequire(import.meta.url)('@napi-rs/canvas/package.json').version,
  pairs: r,
  meanAbsoluteRiskShift: rounded(rows.reduce((a, x) => a + Math.abs(x.camera.risk - x.analytic.risk), 0) / r),
  meanAbsoluteCapShift: rounded(rows.reduce((a, x) => a + Math.abs(x.camera.cap - x.analytic.cap), 0) / r),
  changesAtHalf: rows.filter((x) => (x.camera.risk >= 0.5) !== (x.analytic.risk >= 0.5)).length,
  rows,
};
writeFileSync(target, JSON.stringify(result, null, 2) + '\n', { flag: 'wx' });
