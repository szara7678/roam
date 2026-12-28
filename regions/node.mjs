import {readFileSync} from 'node:fs';
import {installCity} from '../city.js';
import {areaRegion} from './runtime.js';
export function installRegion(area){
  const id=areaRegion(area);
  if(id==='seoul')return installCity(readFileSync('citydata/seoul.bin'));
  const file=name=>readFileSync('regions/'+id+'/'+name);
  installCity(file('map.bin'),file('terrain.gz'),JSON.parse(file('districts.json')),JSON.parse(file('overview.json')),file('cover.gz'));
}
