import { scenario12 } from '../policy/scenarios12.js';
import { observation } from './features.js';
import { captureFrame } from '../replay12-core.js';

export async function trial(area,course,seed,predict=null,record=false) {
  const {sim,step,sampleExternal}=scenario12(area,course,seed,predict?'ONNX':'P');
  const tape=[], delays=[], actions=[];
  while(!sim.result){
    let action;
    if(predict && sim.frame%6===0){
      sampleExternal();
      const x=observation(sim);
      const start=performance.now();
      action=await predict(x);
      delays.push(performance.now()-start);
      if(record) actions.push({frame:sim.frame,input:[...x],output:[...action]});
    }
    if(record) captureFrame(sim,tape);
    step(action);
  }
  if(record) captureFrame(sim,tape);
  return {sim,tape,delays,actions};
}
export async function loadModel(ort,bytes) {
  const session=await ort.InferenceSession.create(bytes,{executionProviders:['wasm']});
  const single=session.inputNames.length===1 && session.outputNames.length===1;
  async function predict(x){
    if(!single) throw Error('Expected one input and one output');
    const res=await session.run({[session.inputNames[0]]:new ort.Tensor('float32',x,[1,29])});
    const y=res[session.outputNames[0]];
    if(y.type!=='float32'||y.dims.join(',')!=='1,2'||!y.data.every(Number.isFinite))
      throw Error('Expected two finite float32 outputs [1,2]');
    return y.data;
  }
  try{await predict(new Float32Array(29));}catch(e){await session.release();throw e}
  return {predict,close:()=>session.release()};
}
export async function requestServer(x,endpoint='/api/predict'){
  const r=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify(Array.from(x)),signal:AbortSignal.timeout(10000)});
  if(!r.ok) throw Error('Inference server returned '+r.status);
  return (await r.json()).velocity;
}
