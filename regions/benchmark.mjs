import fs from 'node:fs';
import * as ort from 'onnxruntime-web/wasm';
import {trial,loadModel} from '../neural/run.js';
import {active,regionalRoutes} from './runtime.js';
import {installRegion} from './node.mjs';
import {cases12} from '../policy/scenarios12.js';
ort.env.wasm.numThreads=1;
const model=await loadModel(ort,fs.readFileSync('neural/compact.onnx'));
const runs=[];
for(const [area,[region]] of Object.entries(regionalRoutes)){
 if(active.id!==region)installRegion(region);
 for(const course of cases12)for(let seed=14500;seed<14510;seed++){
  for(const policy of ['P','compact']){
   const {sim}=await trial(area,course,seed,policy==='P'?null:model.predict);
   runs.push({region,...sim.result,policy});
  }
 }
 console.log(area,'done');
}
await model.close();
const columns=Object.keys(runs[0]);
fs.writeFileSync('reports/regions.csv',[columns.join(','),...runs.map(r=>columns.map(k=>typeof r[k]==='number'?+r[k].toFixed(6):r[k]).join(','))].join('\n')+'\n');
for(const r of ['daegu','seongju'])for(const p of ['P','compact'])
 console.log(r,p,...['success','contact','timeout'].map(status=>runs.filter(row=>row.region===r&&row.policy===p&&row.status===status).length));
