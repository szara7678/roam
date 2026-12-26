"""Bound triangle counts for assemblies with many internal shells."""
import base64
import zlib
import numpy as np

def compress(part,key):
    n,col,string = part
    data = zlib.decompress(base64.b64decode(string))
    pts = np.frombuffer(data,'<i2',n*3).reshape(-1,3).astype(float)
    tri = np.frombuffer(data,'<u2',offset=n*6).reshape(-1,3)
    target = 3400 if key.startswith('torso_') else 2700 if key.startswith('head_') else 910 if 'ankle' in key else 550
    if len(tri)<=target:
        return part
    # Spatial bins keep the outside surfaces of thin-sheet assemblies together.
    step = np.max(np.ptp(pts,axis=0))/40
    for j in range(23):
        _,inv=np.unique(np.round(pts/step).astype(int),axis=0,return_inverse=True)
        inv=inv.ravel()
        remap=inv[tri]
        ok=np.all(np.diff(np.sort(remap,axis=1),axis=1)!=0,axis=1)
        faces=remap[ok]
        keep=np.unique(np.sort(faces,axis=1),axis=0,return_index=True)[1]
        if len(keep) <= target:
            break
        step*=1.13
    xyz=np.column_stack([np.bincount(inv,weights=p)/np.bincount(inv) for p in pts.T])
    idx,new=np.unique(faces[keep],return_inverse=True)
    assert len(idx)>3
    buf=np.round(xyz[idx]).astype('<i2').tobytes()+new.astype('<u2').tobytes()
    return [len(idx),col,base64.b64encode(zlib.compress(buf,9)).decode()]
