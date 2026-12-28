import {preload} from '../ground.js';
import {loadRegion} from '../city.js';
import {View} from '../view.js';
import {replayTape} from '../replay12-core.js';
import {trial,loadModel} from './run.js';
import info from './compact.json';
const $=id=>document.getElementById(id);
const strings={
 en:['Compare a drive','Run a controller and a neural policy on the same route. The network drives without braking assistance.','District','Seed','Scenario','Neural policy','Run comparison','Preparing simulation…','Export run','Pedestrians','Blind corner','Detour','Arrived','Contact','Timeout','Controller','Running…','Select a trusted ONNX file up to 16 MiB.'],
 ko:['주행 비교','같은 경로에서 기존 제어기와 신경망을 비교합니다. 신경망은 제동 보조 없이 주행합니다.','지역','시드','시나리오','신경망 모델','비교 실행','준비 중…','결과 저장','보행자','사각지대','우회','도착','접촉','시간 초과','기존 제어기','주행 계산 중…','신뢰하는 16 MiB 이하 ONNX 파일을 선택하세요.'],
 ja:['走行比較','同じ経路で制御器とニューラルネットを比較します。モデルはブレーキ補助なしで走行します。','地域','シード','シナリオ','モデル','比較を実行','準備中…','結果を保存','歩行者','死角','迂回','到着','接触','時間切れ','制御器','計算中…','信頼できる16 MiB以下のONNXを選択してください。']
};
import {coverCredit,regionalRoutes,areaRegion} from '../regions/runtime.js';
const params=new URLSearchParams(location.search);
let lang=params.get('lang')||'en';
if(!Object.hasOwn(strings,lang))lang='en';
$('lang').value=document.documentElement.lang=lang;
const t=strings[lang];
['title','intro','region','labelSeed','scenario','model','run','status','export'].forEach((id,i)=>$(id).textContent=t[i]);
for(const [i,o] of [...$('course').options].entries())o.textContent=i<3?t[9]+' · '+o.value.slice(5):t[i+7];
for(const [id,[region,en,ko,ja]] of Object.entries(regionalRoutes)){
 const prefix={daegu:['Daegu','대구','大邱'],seongju:['Seongju','성주','星州']}[region];
 const i=['en','ko','ja'].indexOf(lang);
 $('area').add(new Option(prefix[i]+' · '+[en,ko,ja][i],id));
}
for(const id of ['area','course','seed','source']){
  if(params.has(id)&&[...($(id).options||[])].some(o=>o.value===params.get(id)))$(id).value=params.get(id);
}
if(/^\d{1,9}$/.test(params.get('seed')))$('seed').value=params.get('seed');
$('lang').onchange=()=>{params.set('lang',$('lang').value);for(const id of ['area','course','seed'])params.set(id,$(id).value);location.search=params};
const ort=globalThis.ort;
ort.env.wasm.numThreads=1;
ort.env.wasm.wasmPaths=new URL('./',location.href).href;
let view,replay,time=0,playing=false,scan=false,previous,url;
const toggle=v=>{playing=v;$('play').textContent=v?'Ⅱ':'▶'};
function paint(){
 if(!replay)return;
 const s=replay.seek(time);
 view.sync(s,scan,false);view.draw();
 $('seek').value=Math.round(time);
 $('metrics').textContent=s.t.toFixed(2)+' s  ·  '+s.speed.toFixed(2)+' m/s  ·  '+s.distance.toFixed(1)+' m';
}
function tick(now){
 if(playing&&replay){time=Math.min(replay.frames,time+Math.min(150,now-previous)*.06);paint();if(time===replay.frames)toggle(false)}
 previous=now;requestAnimationFrame(tick);
}
$('play').onclick=()=>{if(time>=replay.frames)time=0;toggle(!playing)};
$('seek').oninput=()=>{toggle(false);time=+$('seek').value;paint()};
$('scan').onclick=()=>{scan=!scan;$('scan').classList.toggle('active',scan);paint()};
addEventListener('resize',()=>{view?.resize();paint()});
if(LOCAL_MODELS){
 $('source').onchange=()=>{$('file').hidden=$('source').value!=='file'};
 $('source').onchange();
}
async function compare(){
 const {area,course,seed}={area:$('area').value,course:$('course').value,seed:$('seed').valueAsNumber};
 if(!$('seed').reportValidity()||!Number.isInteger(seed))return;
 const source=$('source').value;
 toggle(false);replay=null;
 $('status').textContent=t[16];$('summary').textContent='';$('scores').replaceChildren();
 $('export').hidden=true;if(url)URL.revokeObjectURL(url);
 const inputs=document.querySelectorAll('aside input,aside button,aside select,#play,#seek');
 inputs.forEach(el=>el.disabled=true);
 let session;
 try{
   await new Promise(r=>setTimeout(r,30));
   await loadRegion(area);
   $('mapcredit').hidden=areaRegion(area)==='seoul';
   $('mapcredit').textContent=coverCredit;
   document.querySelector('header a').href='./?region='+areaRegion(area)+'&lang='+lang;
   let neural,meta,bytes;
   if(LOCAL_MODELS&&source==='server'){
    const response=await fetch('/api/episode',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({area,course,seed}),signal:AbortSignal.timeout(190000)});
    if(!response.ok)throw Error('Server · HTTP '+response.status);
    const job=await response.json();
    let i=0;
    neural=await trial(area,course,seed,()=>job.commands[i++],true);
    const end=neural.sim.result;
    if(i!==job.commands.length||job.result.status!==end.status||Math.abs(job.result.t-end.t)>.001||Math.abs(job.result.distance-end.distance)>.001)throw Error('Server replay mismatch');
    meta=job.model;neural.delays=job.delays;
   }else{
    if(LOCAL_MODELS&&source==='file'){
     const file=$('file').files[0];
     if(!file||file.size>16777216)throw Error(t[17]);
     meta={name:file.name,bytes:file.size};bytes=await file.arrayBuffer();
    }else{
     const res=await fetch('./compact.onnx');if(!res.ok)throw Error('Missing preset');
     bytes=await res.arrayBuffer();meta={...info,name:'Compact'};
    }
    session=await loadModel(ort,new Uint8Array(bytes));
    neural=await trial(area,course,seed,session.predict,true);
   }
   const baseline=await trial(area,course,seed,null,true);
   const sorted=[...neural.delays].sort((a,b)=>a-b);
   $('status').textContent=area+' / '+course+' / #'+seed+' · '+(meta.provider||'WASM')+' · p95 '+sorted[Math.ceil(sorted.length*.95)-1].toFixed(2)+' ms';
   const scores=$('scores');
   for(const run of [baseline,neural]){
     const b=document.createElement('button'),r=run.sim.result;
     b.textContent=(run===baseline?t[15]:meta.name)+' · '+t[12+['success','contact','timeout'].indexOf(r.status)]+' · '+r.t.toFixed(2)+' s';
     b.onclick=()=>{
       [...scores.children].forEach(el=>el.classList.toggle('active',el===b));
       replay=replayTape(view,{area,course,seed,policy:r.policy},run);
       $('seek').max=replay.frames;time=0;paint();toggle(true);
     };
     scores.append(b);
   }
   const record={model:meta,baseline:baseline.sim.result,neural:neural.sim.result,actions:neural.actions,latencyMs:neural.delays};
   url=URL.createObjectURL(new Blob([JSON.stringify(record)],{type:'application/json'}));
   $('export').href=url;$('export').hidden=false;
   scores.lastChild.click();
 }catch(err){$('status').textContent=String(err.message).slice(0,210);console.error(err)}
 finally{inputs.forEach(el=>el.disabled=false);$('play').disabled=$('seek').disabled=!replay;await session?.close()}
}
$('run').onclick=compare;
(async()=>{
 await Promise.all([preload(),loadRegion($('area').value)]);view=new View($('stage'));
 requestAnimationFrame(tick);await compare();
})().catch(err=>{$('status').textContent=err.message;console.error(err)});
