import {installCity} from '../city.js';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {run12,cases12} from '../policy/scenarios12.js';
import {observation} from './features.js';
installCity(readFileSync('citydata/seoul.bin'));
mkdirSync('out',{recursive:true});
for(const [split,first,n] of [['train',13000,100],['valid',13100,15]]){
  let data=[];
  for(const course of cases12){
    for(let seed=first;seed<first+n;seed++){
      run12('gwanghwamun',course,seed,'P',{observe(s,c){data.push(...observation(s),c.v,c.w);}});
    }
    console.log(split,course,data.length/31);
  }
  writeFileSync('out/'+split+'.f32',Buffer.from(Float32Array.from(data).buffer));
}
