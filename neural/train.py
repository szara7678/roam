"""Run after node neural/collect.mjs. No held-out city data is read here."""
import sys, json, hashlib, time
from pathlib import Path
import torch
from torch import nn
import numpy as np
import onnxruntime as ort

large = '--wide' in sys.argv
name = 'wide' if large else 'compact'
torch.manual_seed(1301)
torch.set_num_threads(5 if large else 2)
def load(k):
    return torch.from_numpy(np.fromfile('out/'+k+'.f32',dtype='<f4').reshape(-1,31))
train, val = load('train'), load('valid')
# Near the goal, successful traces lack examples of overshoot and heading errors.
# Resample sensor backgrounds from training ONLY and vary goal bearing and range.
# Targets approximate the teacher on empty approaches and include full stops.
def augment(data, count):
    a=data[torch.randint(len(data),(count,))].clone()
    bearing=(torch.rand(count)-.5)*2
    dist=torch.rand(count)**2*1.65
    a[:,0]=bearing; a[:,1]=dist/3
    a[:,2]=torch.rand(count)*.84
    a[:,3]=torch.rand(count)*2-1
    a[:,29]=torch.minimum(torch.minimum(2*(1-torch.pi*bearing.abs()).relu(),dist*1.65),
                         ((6*a[:,4]-.91)*1.75).relu())
    a[:,30]=(bearing*torch.pi*1.6).clamp(-1,1).mul(2.3).clamp(-1.1,1.1)
    a[dist<.25,29:]=0
    return a
original=len(train)
train=torch.cat((train,augment(train,18000)))
widths = [29,4096,4096,2] if large else [29,128,128,64,2]
blocks = []
for a,b in zip(widths,widths[1:]):
    blocks.append(nn.Linear(a,b))
    if b != 2:
        blocks.append(nn.ReLU())
class Network(nn.Sequential):
    def forward(self,x):
        return super().forward(x * x.new_tensor([5,2,.35,.12,1.5]+[.25]*24))
model=Network(*blocks)
opt=torch.optim.AdamW(model.parameters(),lr=0.00019 if large else .002)
epochs = 8 if large else 58
sched=torch.optim.lr_scheduler.CosineAnnealingLR(opt,epochs,eta_min=.00002)
best=float('inf')
start=time.time()
for i in range(epochs):
    model.train()
    ids=torch.randperm(len(train))
    if large: ids=ids[:16384]
    for rows in ids.split(512):
        batch=train[rows]
        x,y=batch[:,:29],batch[:,29:]
        error=model(x)-y
        # Weight the approach, braking and steering samples.
        loss=((error[:,0].square()+2*error[:,1].square())*(1+2*(y[:,0]<.5)+2*(x[:,1]<.25))).mean()
        opt.zero_grad(set_to_none=True)
        loss.backward()
        opt.step()
    sched.step()
    model.eval()
    with torch.no_grad():
        error=torch.cat([model(b[:,:29])-b[:,29:] for b in val.split(512)])
        score=error.square().mean().item()
        if score<best:
            best=score
            state={k:t.clone() for k,t in model.state_dict().items()}
            mae=error.abs().mean(0).tolist()
            epoch=i+1
    if large or i%5==0: print(name,i+1,score,time.time()-start,flush=True)
model.load_state_dict(state)
torch.save(state,'out/'+name+'.pt')
path=Path('out/'+name+'.onnx')
sample=val[:1,:29].contiguous()
torch.onnx.export(model,sample,path,input_names=['observation'],output_names=['velocity'],opset_version=17,dynamo=False)
options=ort.SessionOptions()
options.intra_op_num_threads=2
session=ort.InferenceSession(str(path),options,providers=['CPUExecutionProvider'])
with torch.no_grad():
    x=val[:256,:29].contiguous()
    expected=model(x).numpy()
    actual=np.vstack([session.run(None,{'observation':row[None]})[0] for row in x.numpy()])
    max_diff=float(np.abs(actual-expected).max())
    assert max_diff<.0001
info=dict(name=name,widths=widths,parameters=sum(p.numel() for p in model.parameters()),torch=str(torch.__version__),
          samples=original,augmented=len(train)-original,epoch_draws=len(ids),validation=len(val),epochs=epochs,best_epoch=epoch,
          validation_mae=mae,onnx_bytes=path.stat().st_size,sha256=hashlib.sha256(path.read_bytes()).hexdigest(),
          parity_max_abs_256=max_diff)
Path('out/'+name+'.json').write_text(json.dumps(info,indent=2)+'\n')
print(info)
