// Node 22.12+ or 24. Export the application's exact static geometry offline.
import { installCity } from '../city.js';
import districts from '../citydata/districts.json' with { type: 'json' };
import { writeFileSync, readFileSync } from 'node:fs';
import { layout } from '../layout.js';
import { exportWorld } from '../exporter2.js';

const [scene, output, ...args] = process.argv.slice(2);
const center = districts.find((d) => d.n === scene || d.station === scene);
if ((!center && !['factory', 'seoul'].includes(scene)) || !output || ![0, 4].includes(args.length))
  throw Error('node export-support/export.mjs seoul|factory output.zip [x0 z0 x1 z1]');
if (center) installCity(readFileSync(new URL('../citydata/seoul.bin', import.meta.url)));
const world = layout(center ? 'seoul' : scene, center);
const [x0, z0, x1, z1] = args.length ? args.map(Number) : world.bounds;
const [xmin, zmin, xmax, zmax] = world.bounds;
if (
  ![x0, x1, z0, z1].every(Number.isFinite) ||
  x0 < xmin ||
  z0 < zmin ||
  x1 > xmax ||
  z1 > zmax ||
  x0 >= x1 ||
  z0 >= z1
)
  throw Error('Choose a rectangle inside ' + JSON.stringify(world.bounds) + ' in x,z coordinates.');
const zip = exportWorld({ ...world, rect: { x0, z0, x1, z1 } });
writeFileSync(output, zip, { flag: 'wx' });
console.log(output + '  ' + zip.length + ' bytes');
