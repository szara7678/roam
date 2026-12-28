import * as ort from 'onnxruntime-web/wasm';
import fs from 'node:fs';
import {installCity} from '../city.js';
import {cases12} from '../policy/scenarios12.js';
import {trial,loadModel,requestServer} from './run.js';
installCity(fs.readFileSync('citydata/seoul.bin'));
ort.env.wasm.numThreads=1;
const endpoint='http://127.0.0.1:8130/api/';
const server=process.argv.includes('--server');
const models=server?['wide']:['P','compact'];
let compact;
if(server) console.log(await (await fetch(endpoint+'model')).json());
else compact=await loadModel(ort,fs.readFileSync('neural/compact.onnx'));
const times=[],rows=[];
const filename='out/'+(server?'wide-final':'compact-final');
for(const area of ['gangnam','hongdae','yeouido']){
 for(const course of cases12){
  for(let seed=13500;seed<13520;seed++){
   for(const model of models){
    const {sim,delays}=await trial(area,course,seed,model==='P'?null:model==='compact'?compact.predict:x=>requestServer(x,endpoint+'predict'));
    const r=sim.result;
    rows.push({...r,policy:model});
    times.push(...delays);
   }
  }
  console.log(area,course,rows.length,times.length,new Date().toISOString());
  fs.writeFileSync(filename+'.json',JSON.stringify(rows));
  fs.writeFileSync(filename+'-times.json',JSON.stringify(times));
 }
}
if(compact)await compact.close();
