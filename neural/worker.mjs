// One process per episode. The Python parent owns a single resident model.
import {readFileSync} from 'node:fs';
import {installCity} from '../city.js';
import {trial,requestServer} from './run.js';
const {area,course,seed,port}=JSON.parse(readFileSync(0,'utf8'));
installCity(readFileSync('citydata/seoul.bin'));
const predict=x=>requestServer(x,'http://127.0.0.1:'+port+'/api/predict');
const {sim,actions,delays}=await trial(area,course,seed,predict,true);
process.stdout.write(JSON.stringify({result:sim.result,commands:actions.map(a=>a.output),delays}));
