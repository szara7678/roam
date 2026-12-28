import {init,Sim} from '../sim.js';
import {gps} from '../layout.js';
import {installRegion} from './node.mjs';
import {active,project} from './runtime.js';
import {strict as assert} from 'node:assert';
import {absolute} from '../elevation/elevation.js';
await init();
for (const area of ['daegu','seongju']){
 installRegion(area);
 assert.equal(active.districts.length,area==='daegu'?9:10);
 for(const d of active.districts){
  const sim=new Sim(area,890,d);
  const {roads,buildings}=sim.scene.geo;
  const pos={...sim.pos};
  const xy=project(...gps(pos.x,pos.z));
  assert.ok(Math.hypot(xy[0]-pos.x,xy[1]-pos.z)<.02);
  assert.ok(absolute(pos.x,pos.z)>0&&Number.isFinite(pos.y));
  const dist=[];
  sim.crowd(0);
  for(const mode of ['walk','bike','antbot']){
   sim.spawn(mode,pos.x,pos.z,pos.yaw);
   for(let i=0;i<120;i++)sim.step(.55,0);
   const s=sim.sample(true);
   assert.equal(s.scene,area);assert.equal(s.scan.length,120);assert.ok(s.scan.every(Number.isFinite));
   dist.push(+Math.hypot(pos.x-sim.pos.x,pos.z-sim.pos.z).toFixed(2));
  }
  assert.ok(dist.every(x=>x>.1),d.station);
  console.log(area,d.n,d.station,roads.length,buildings.length,absolute(pos.x,pos.z).toFixed(1),dist.join(' '),pos.x,pos.z,pos.yaw);
  sim.world.free();
 }
}
