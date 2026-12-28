import fs from 'node:fs';
import assert from 'node:assert/strict';
const read=k=>JSON.parse(fs.readFileSync('out/'+k+'.json'));
const rows=[...read('compact-final'),...read('wide-final')];
const policies=['P','compact','wide'];
const identity=r=>[r.area,r.course,r.seed,r.wet,r.payloadKg].join('/');
const index=policy=>rows.filter(r=>r.policy===policy).map(identity).sort();
assert.equal(rows.length,900);
assert.equal(new Set(index('P')).size,300);
for(const p of policies)assert.deepEqual(index(p),index('P'));
const report={};
for(const p of policies){
 const subset=rows.filter(r=>r.policy===p);
 const info=report[p]={};
 for(const key of ['all',...new Set(subset.flatMap(r=>[r.area,r.course]))]){
  const records=subset.filter(r=>key==='all'||key===r.area||key===r.course);
  const outcomes=info[key]={};
  for(const status of ['success','contact','timeout'])outcomes[status]=records.filter(r=>r.status===status).length;
 }
 if(p!=='P'){
  const ms=read(p+'-final-times').sort((a,b)=>a-b);
  const q=k=>+ms[Math.ceil(ms.length*k)-1].toFixed(4);
  info.roundTripMs={requests:ms.length,p50:q(.5),p95:q(.95),p99:q(.99),max:q(1),above100:ms.filter(t=>t>100).length};
 }
 console.log(p,info.all,info.detour,info.roundTripMs);
}
fs.writeFileSync('neural/report.json',JSON.stringify(report,null,2)+'\n');
const columns=Object.keys(rows[0]);
const csv=[columns.join(','),...rows.map(r=>columns.map(k=>typeof r[k]==='number'?+r[k].toFixed(6):r[k]).join(','))];
fs.writeFileSync('reports/v13.csv',csv.join('\n')+'\n');
