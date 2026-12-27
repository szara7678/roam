import {readFileSync,writeFileSync,copyFileSync} from 'node:fs';
import {installCity} from '../city.js';
import {trace12} from '../telemetry12.js';
import assert from 'node:assert/strict';

export function buildDemo(out){
  installCity(readFileSync('citydata/seoul.bin'));
  const data={};
  for(const seed of [12156,12106]){
    data[seed]=['ROAM-RL','ROAM-Fusion'].map((name,i)=>{
      const {result,frames}=trace12('gwanghwamun','crowd60',seed,name);
      assert.equal(result.status, (seed===12156)===(i===1)?'success':'contact');
      const track=frames.map(f=>[+f.t.toFixed(3),+f.v.toFixed(2)]);
      return track;
    });
    copyFileSync('showcase/'+seed+'.mp4',out+'/'+seed+'.mp4');
  }
  const html=readFileSync('showcase/demo.html','utf8').replace('/*DATA*/',()=>JSON.stringify(data));
  writeFileSync(out+'/demo.html',html);
}
