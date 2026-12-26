// No browser, network or native simulator required.
import { strict as assert } from "node:assert";
import { unzipSync, strFromU8 } from "fflate";
import { exportWorld } from "../exporter2.js";
import { layout } from "../layout.js";

function check(data) {
  const files=unzipSync(exportWorld(data));
  const read=name=>strFromU8(files[name]);
  const m=JSON.parse(read("scene.json"));
  assert.equal(m.statistics.invalid,0);
  const {width,depth}=m.frame;
  for(const path of ["world.usda","world.obj","world.sdf"]) assert(!/\b(?:NaN|Infinity|undefined)\b/.test(read(path)));
  for(const l of read("world.obj").split("\n")) if(l.startsWith("v ")) {
    const [,x,y]=l.split(" ").map(Number);
    assert(Math.abs(x)<=width/2+.00001 && Math.abs(y)<=depth/2+.00001);
  }
  for(const mesh of m.meshes) {
    assert(files[mesh.path]);
    assert(read("world.sdf").includes("<uri>"+mesh.path+"</uri>"));
    assert(read("world.usda").includes('def Mesh "'+mesh.id+'"'));
    if(!mesh.collision) continue;
    // Every directed edge of a closed triangle shell needs one reverse edge.
    const edges=new Set();
    for(const l of read(mesh.path).split("\n")) if(l.startsWith("f ")) {
      const ids=l.split(" ").slice(1).map(x=>Number(x.split("/")[0]));
      for(let i=0;i<3;i++) {
        const a=ids[i], b=ids[(i+1)%3];
        if(!edges.delete(b+" "+a)) edges.add(a+" "+b);
      }
    }
    assert.equal(edges.size,0,mesh.id+" has an open edge");
  }
  const {width:w,height:h,resolution:r,origin:[ox,oy]}=m.nav2;
  const map=files["map.pgm"].slice(-w*h);
  const occupied=(x,y)=>map[(h-1-Math.floor((y-oy)/r))*w+Math.floor((x-ox)/r)]===0;
  return {m,read,occupied};
}

for(const name of ["seoul","factory"]) {
  const scene=layout(name);
  const [x0,z0,x1,z1]=scene.bounds;
  const {m}=check({...scene,rect:{x0,z0,x1,z1}});
  assert.equal(m.geo!==null,name==="seoul");
  assert(m.statistics.staticBoxes>10);
  console.log(name,m.statistics);
}

const crate={kind:"crate",color:"#abc",w:1.8,h:.8,d:1,mass:4,dynamic:true,yaw:Math.PI/4,x:12,y:.4,z:10};
const {m,occupied,read}=check({
  name:"seoul",rect:{x0:5,z0:5,x1:15,z1:15},markers:{pose:{x:11,y:.2,z:8,yaw:0}},
  boxes:[crate,{...crate,x:5.4,z:7},{...crate,x:15.95,z:12},{...crate,x:8,dynamic:false,z:12}],
  // Bridge of the U falls outside the top edge. Interior gap must remain free.
  polygons:[{kind:"building",points:[[6,4],[14,4],[14,8],[13,8],[13,4.5],[7,4.5],[7,8],[6,8]],bottom:0,top:6},
  {kind:"building",points:[[10,12],[14,12],[14,14],[10,14]],holes:[[[11,12.3],[13,12.3],[13,13.6],[11,13.6]]],top:2},
  {kind:"paint",points:[[7,9],[9,9],[9,11],[7,11]],top:.02}],
});
assert.deepEqual(m.markersENU[0].xyz,[1,2,.2]);
assert(Math.abs(m.markersENU[0].headingENU-Math.PI/2)<1e-10);
assert.equal(m.statistics.dynamicBoxes,1);
assert.equal(m.statistics.clippedDynamicsFrozen,2);
assert.equal(m.boxes[1].mass,4);
assert(read("world.usda").includes("PhysicsRigidBodyAPI"));
assert(read("world.sdf").includes("<mass>4</mass>"));
assert(occupied(-3.5,3)&&occupied(3.5,3)&&!occupied(0,3));
assert(occupied(-2,-2)&&!occupied(2,0)&&!occupied(-2,0));
assert(occupied(.3,-3)&&!occupied(2,-3));
console.log("PASS • crop, split polygons, holes, boundary boxes, dynamic mass, ENU and occupancy.");
