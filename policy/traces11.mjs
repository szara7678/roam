// Collect synchronized overhead views for two examples. The same API handles
// v1.0 and v1.1 so that each module resolves its own Sim and Rapier version.
// node policy/traces11.mjs ../roam-v10 reports/v11-paths.json
import fs from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';

const [previous, out] = process.argv.slice(2);
const examples = [
  { seed: 10111, model: 'dagger' },
  { seed: 10177, model: 'local' },
];
const views = [];
const num = (x) => +x.toFixed(3);
for (const [i, root] of [previous, fileURLToPath(new URL('../', import.meta.url))].entries()) {
  const load = (f) => import(pathToFileURL(resolve(root, f)));
  const { init } = await load('sim.js');
  const { installCity } = await load('city.js');
  const { scenario10 } = await load('policy/scenarios10.js');
  await init();
  installCity(fs.readFileSync(resolve(root, 'citydata/seoul.bin')));
  for (const { seed, model } of examples) {
    const name = i && model === 'dagger' ? 'dagger11' : model;
    const weights = JSON.parse(fs.readFileSync(resolve(root, 'policy/' + name + '.json'), 'utf8'));
    const { sim, step, goal } = scenario10('crowd', seed, weights);
    const frames = [];
    function record() {
      const { x, z } = sim.pos;
      const people = sim.people.flatMap((p) => [num(p.x), num(p.z)]);
      const gap = Math.min(...sim.people.map((p) => Math.hypot(x - p.x, z - p.z) - sim.radius - 0.32));
      frames.push([num(sim.t), num(x), num(z), num(sim.v), num(gap), sim.hits, ...people]);
    }
    try {
      record();
      while (sim.job) {
        step();
        if (sim.frame % 6 === 0) record();
      }
      const t = sim.result;
      assert.equal(frames.length, Math.round(t.duration * 10) + 1);
      views.push({
        seed,
        policy: weights.name,
        version: i ? '1.1' : '1.0',
        goal: [num(goal.x), num(goal.z)],
        radius: sim.radius,
        status: t.status,
        seconds: t.duration,
        metres: t.distance,
        contacts: t.collisions,
        frames,
      });
      console.log(seed, weights.name, t.duration, t.distance, t.collisions);
    } finally {
      sim.world.free();
    }
  }
}
fs.writeFileSync(
  out,
  JSON.stringify({ columns: ['s', 'x', 'z', 'mps', 'gap_m', 'hits', '...person(x,z)'], views }) + '\n',
  { flag: 'wx' },
);
