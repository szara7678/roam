// Paired, fixed-heading brake tests. Keep the same P and common LiDAR
// guards in both conditions, disable rerouting to isolate the speed cap.
import { mkdirSync, writeFileSync } from 'node:fs';
import { openVision } from './vision-render.mjs';
import { brakeLimit } from '../nav.js';
import { visionLimit, visionRisk } from './vision.js';
const out = process.argv[2] || 'out/vision';
mkdirSync(out, {recursive: true});
const { s: initial, view, drive } = await openVision();
const Sim = initial.constructor;
initial.world.free();
view.setLight(2);
const results = [], trace = ['scenario,camera,t,x,z,v,risk,limit'];
const round = n => +n.toFixed(4);
const scenarios = ['standing', 'crossing', 'barrier', 'clear'];
for (const [index, name] of scenarios.entries()) {
  for (const camera of [false, true]) {
    const seed = 8103 + index, s = new Sim('seoul', seed);
    s.crowd(0);
    s.spawn('antbot', 7, -15, 0);
    s.configureAnt({wet: true, payloadKg: 10});
    if (name === 'barrier') {
      if (!s.place('barrier', 7, -19.5)) throw Error('Barrier placement failed');
    } else if (name !== 'clear') {
      s.walker({x: name === 'crossing' ? 4.75 : 7, z: -18.9});
      Object.assign(s.people[0], {speed: 0, turn: Infinity, yaw: -Math.PI/2});
    }
    let cap = 2, risk = 0, brakes = 0, count = 0, clearance = Infinity, peakDecel = 0;
    let request = 0, speedAt2 = 0;
    for (let i = 0; i < 210; i++) {
      if (name === 'crossing') s.people[0].x = 4.75 + s.t * 1.13;
      if (camera && i % 30 === 0) {
        view.sync(s, false, false);
        const frame = view.measure();
        risk = visionRisk(frame);
        cap = visionLimit(risk);
        if (cap < 2) brakes++;
        count++;
      }
      if (i % 6 === 0) {
        s.sense();
        const p = drive(null, s.pos, {x:7, z:-27}, s.scan, 2);
        const a = s.ant.decelMps2;
        const gap = Math.max(0, Math.min(p.inputSI[1], p.inputSI[2] - s.radius - 0.18));
        request = Math.min(p.v, brakeLimit(s.scan, p.w, s.radius),
          Math.sqrt((a * 0.12) ** 2 + 2 * a * gap) - a * 0.12);
      }
      if (i % 30 === 0) trace.push([name,+camera,round(s.t),round(s.pos.x),round(s.pos.z),
        round(s.v),camera ? round(risk) : '',cap].join(','));
      s.step(Math.min(request, cap) / 2, 0);
      if (i === 119) speedAt2 = s.v;
      peakDecel = Math.max(peakDecel, -s.ant.accelMps2);
      if (name === 'barrier') clearance = Math.min(clearance, s.pos.z + 19.5 - s.radius - 0.3);
      if (s.people.length) {
        const p = s.people[0];
        clearance = Math.min(clearance, Math.hypot(p.x - s.pos.x, p.z - s.pos.z) - s.radius - 0.32);
      }
    }
    const run = {
      name, seed, camera, brakes, frames: count, contacts: s.hits, distanceM: round(s.distance),
      minClearanceM: isFinite(clearance) ? round(clearance) : null,
      speedAt2Mps: round(speedAt2), peakDecelMps2: round(peakDecel),
    };
    results.push(run);
    console.log(run);
    s.world.free();
    globalThis.gc?.();
    writeFileSync(out + '/vision-drive.json', JSON.stringify(results, null, 2) + '\n');
    writeFileSync(out + '/vision-trace.csv', trace.join('\n') + '\n');
  }
}
