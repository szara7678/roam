"""Loopback only. Load a trusted local ONNX model once, never accept uploaded model files."""
import argparse, json, hashlib, math, subprocess, threading
from pathlib import Path
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import numpy as np
import onnxruntime as ort

p=argparse.ArgumentParser()
p.add_argument('model',type=Path)
p.add_argument('--port',type=int,default=8130)
p.add_argument('--cuda',action='store_true')
args=p.parse_args()
provider='CUDAExecutionProvider' if args.cuda else 'CPUExecutionProvider'
if provider not in ort.get_available_providers():
    raise RuntimeError('Requested provider is not installed')
opt=ort.SessionOptions()
opt.intra_op_num_threads=3
sess=ort.InferenceSession(str(args.model),opt,providers=[provider])
if sess.get_providers()[0]!=provider: raise RuntimeError('Provider unavailable')
inp,=sess.get_inputs()
out,=sess.get_outputs()
def infer(x):
    if not isinstance(x,list) or len(x)!=29 or any(type(v) not in (int,float) or not math.isfinite(v) or abs(v)>100 for v in x):
        raise ValueError()
    y=sess.run(None,{inp.name:np.array([x],dtype=np.float32)})[0]
    if y.shape!=(1,2) or y.dtype!=np.float32 or not np.isfinite(y).all(): raise ValueError()
    return y[0].tolist()
infer([0]*29)
info=dict(name=args.model.name,provider=provider,bytes=args.model.stat().st_size,
          sha256=hashlib.file_digest(args.model.open('rb'),'sha256').hexdigest())
slots=threading.BoundedSemaphore(2)
def episode(cfg):
    if not isinstance(cfg,dict) or cfg.get('area') not in ('gangnam','hongdae','yeouido','gwanghwamun','daegu','suseong','dongdaegu','knu','duryu','seongju','gacheon','geumsu') or cfg.get('course') not in ('crowd30','crowd60','crowd100','blind','detour') or type(cfg.get('seed')) is not int or not 0<=cfg['seed']<=2147483647:
        raise ValueError()
    cfg['port']=args.port
    data=subprocess.run(['node','neural/worker.mjs'],input=json.dumps(cfg),
                        capture_output=True,text=True,check=True,timeout=180)
    return dict(json.loads(data.stdout),model=info)

class Handler(SimpleHTTPRequestHandler):
    disable_nagle_algorithm=True
    protocol_version='HTTP/1.1'
    def __init__(self,*a,**kw):
        super().__init__(*a,directory='dist',**kw)
    def log_message(self,*args): pass
    def valid(self):
        host=self.headers.get('Host','')
        return host in ('127.0.0.1:'+str(args.port),'localhost:'+str(args.port)) and self.headers.get('Origin','http://'+host)=='http://'+host
    def respond(self,obj):
        data=json.dumps(obj).encode()
        self.send_response(200)
        self.send_header('Content-Type','application/json')
        self.send_header('Cache-Control','no-store')
        self.send_header('Content-Length',str(len(data)))
        self.end_headers()
        self.wfile.write(data)
    def do_GET(self):
        if not self.valid(): return self.send_error(403)
        if self.path=='/api/model': return self.respond(info)
        super().do_GET()
    def do_POST(self):
        if not self.valid() or self.path not in ('/api/predict','/api/episode'): return self.send_error(403)
        if self.headers.get('Content-Type')!='application/json': return self.send_error(415)
        try:
            size=int(self.headers.get('Content-Length',0))
            if not 0<size<=4096: raise ValueError()
            x=json.loads(self.rfile.read(size))
            if self.path=='/api/episode':
                if not slots.acquire(blocking=False): return self.send_error(429,'Workers busy')
                try: return self.respond(episode(x))
                finally: slots.release()
            self.respond({'velocity':infer(x)})
        except subprocess.TimeoutExpired:
            self.send_error(504,'Episode timed out')
        except subprocess.CalledProcessError:
            self.send_error(500,'Episode failed')
        except Exception:
            self.send_error(400,'Invalid input or model output')
print(info,'http://127.0.0.1:%s/neural.html'%args.port,flush=True)
ThreadingHTTPServer(('127.0.0.1',args.port),Handler).serve_forever()
