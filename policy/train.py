"""Distil a short-horizon steering/braking rule on synthetic ray observations."""
from pathlib import Path
import json
import numpy as np
from sklearn.neural_network import MLPRegressor
rng=np.random.default_rng(21)
n=28000
a=rng.uniform(-np.pi,np.pi,n)
a[:n//2]*=.2
dist=rng.uniform(.03,1,n)
front,left,right=np.minimum(1,rng.random((3,n))*1.6)
x=np.column_stack([a/np.pi,dist,front,left,right])
avoid=np.clip((right-left)*2,-1,1)*np.clip(1-front/.62,0,1)
v=np.clip(1-np.abs(a)/1.35,0,1)*np.clip((front-.12)*2.2,0,1)*np.minimum(1,dist*3.4)
w=np.clip(a*1.43+avoid*.39,-1,1)
y=np.column_stack([v,w])
model=MLPRegressor(hidden_layer_sizes=(32,24),activation='relu',random_state=23,batch_size=256,max_iter=150,tol=1e-7,learning_rate_init=.003)
model.fit(x[:-3000],y[:-3000])
print('held-out MAE of normalized v,w:',np.mean(np.abs(y[-3000:]-model.predict(x[-3000:])),axis=0))
layers=[dict(w=w.T.round(7).tolist(),b=b.round(7).tolist(),act='relu' if i<2 else 'linear') for i,(w,b) in enumerate(zip(model.coefs_,model.intercepts_))]
Path(__file__).with_name("local.json").write_text(json.dumps(dict(format="roam-v1",name="ROAM-BC",layers=layers),separators=(',',':')))
