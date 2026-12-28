// Export one 100 x 100 metre scene per example and check its geographical origin.
import {writeFileSync,mkdirSync} from 'node:fs';
import {installRegion} from './node.mjs';
import {active,gps} from './runtime.js';
import {layout} from '../layout.js';
import {exportWorld} from '../exporter2.js';
import {unzipSync,strFromU8} from 'fflate';
import assert from 'node:assert/strict';
mkdirSync('out/examples',{recursive:true});
for(const [id,i,slug] of [['daegu',0,'Dongseong-ro'],['daegu',5,'Suseong'],['seongju',0,'Seongju-eup'],['seongju',4,'Gacheon']]){
 if(active.id!==id)installRegion(id);
 const d=active.districts[i],{x,z}=d;
 const data=exportWorld({...layout(id,d),rect:{x0:x-50,x1:x+50,z0:z-50,z1:z+50}});
 const files=unzipSync(data);
 const m=JSON.parse(strFromU8(files['scene.json']));
 for(const f of ['world.sdf','world.usda','world.obj'])assert(files[f]&&!/\b(?:NaN|Infinity|undefined)\b/.test(strFromU8(files[f])));
 assert.equal(m.name,id);
 assert.ok(strFromU8(files['README.md']).includes(id==='daegu'?'대구광역시':'성주군'));
 const [lat,lon]=gps(x,z);
 console.log(slug,data.length,lat,lon,m.geo.center,m.statistics.invalid);
 assert.equal(m.statistics.invalid,0);
 assert(Math.abs(m.geo.center.lat-lat)<.000001&&Math.abs(m.geo.center.lon-lon)<.000001);
 writeFileSync('out/examples/'+slug+'.zip',data);
}
