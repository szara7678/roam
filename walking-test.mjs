import { init, Sim } from './sim.js'
import assert from 'node:assert/strict'
await init()
for (let count of [14,100]) {
 const sim = new Sim('seoul',890)
 sim.spawn('walk',7,-15,0)
 sim.crowd(count)
 let worst=0, abrupt=0, peak=0, id
 for(let i=0;i<1800;i++){
 const before=sim.people.map(p=>p.yaw)
 sim.step()
 sim.people.forEach((p,j)=>{
 const d=Math.abs(Math.atan2(Math.sin(p.yaw-before[j]),Math.cos(p.yaw-before[j])))
 if(d>.5)abrupt++
 if(d>worst){worst=d;id=j}
 p.series=d>.5?(p.series||0)+1:0;peak=Math.max(peak,p.series)
 })
 }
 console.log({count,worstDeg:worst*180/Math.PI,id,abrupt,peak})
 sim.world.free()
 assert(worst<=Math.PI/60+1e-6)
}
// A walker enclosed on all sides must wait, without rotating or marching.
const trapped = new Sim('seoul',890)
trapped.crowd(1)
const walker=trapped.people[0]
const start=[walker.x,walker.z,walker.yaw]
const occupied=trapped.nav.base
const backup=occupied.slice()
occupied.fill(1)
try {
 for(let i=0;i<120;i++) trapped.step()
 assert.deepEqual([walker.x,walker.z,walker.yaw],start)
 assert.equal(walker.walkSpeed,0)
} finally {
 occupied.set(backup)
 trapped.world.free()
}
