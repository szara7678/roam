"""Build the compact example from the public 3DGS scan by horiaki, CC BY 4.0."""
from pathlib import Path
import argparse
import concurrent.futures
import ctypes as C
import ctypes.util
import hashlib
import json
import math
import urllib.request
import gzip
import numpy as np

ORIGIN='https://d28zzqy0iyovbz.cloudfront.net/43789941/v1/'
HERE=Path(__file__).parent
WEBP=C.CDLL(ctypes.util.find_library('webp'))
WEBP.WebPDecodeRGBA.restype=C.c_void_p
WEBP.WebPDecodeRGBA.argtypes=[C.c_void_p,C.c_size_t,C.POINTER(C.c_int),C.POINTER(C.c_int)]
WEBP.WebPFree.argtypes=[C.c_void_p]


def fetch(cache):
    # Hash all codebooks and coefficient planes, including the SH palette.
    manifest = json.loads((HERE/'sapporo-source.json').read_text())
    def get(pair):
        name,sha=pair
        file=cache/name
        file.parent.mkdir(parents=True,exist_ok=True)
        if file.is_file() and hashlib.sha256(file.read_bytes()).hexdigest()==sha:
            return
        with urllib.request.urlopen(ORIGIN+name,timeout=90) as response:
            blob=response.read()
        if blob.startswith(b'\x1f\x8b'): blob=gzip.decompress(blob)
        if hashlib.sha256(blob).hexdigest()!=sha:
            raise ValueError('Source changed: '+name)
        file.write_bytes(blob)
    with concurrent.futures.ThreadPoolExecutor(4) as pool:
        list(pool.map(get,manifest.items()))


def decode(folder):
    spec=json.loads((folder/'meta.json').read_bytes())
    assert spec['version']==3
    count=spec['count']
    # Lossless WebP acts as a binary tensor container in SOG. libwebp returns
    # the four raw channels, avoiding premultiplication of SH0 by opacity.
    def tensor(name, n=count):
        data=(folder/(name+'.webp')).read_bytes()
        width,height=C.c_int(),C.c_int()
        p=WEBP.WebPDecodeRGBA(data,len(data),C.byref(width),C.byref(height))
        if not p or width.value*height.value<n:
            raise ValueError(name)
        try:
            return np.frombuffer(C.string_at(p,n*4),np.uint8).reshape(n,4)
        finally:
            WEBP.WebPFree(p)
    means=spec['means']
    lo,hi=map(np.array,[means['mins'],means['maxs']])
    packed=tensor('means_l')[:,:3]+tensor('means_u')[:,:3].astype('u2')*256
    v=lo+(hi-lo)*(packed/65535)
    # Rotate the SOG basis 180 degrees around Z to match the publisher's Y-up camera.
    xyz=np.sign(v)*np.expm1(np.abs(v))*[-1,-1,1]
    scales=np.exp(np.array(spec['scales']['codebook'])[tensor('scales')[:,:3]])
    c=tensor('sh0')
    rgb=.5+np.array(spec['sh0']['codebook'])[c[:,:3]]/math.sqrt(4*math.pi)
    alpha=(c[:,3:4]/204)**2
    # SOG v3 RGB quaternion exponential map, followed by basis change.
    p=(tensor('quats')[:,:3].astype(float)-128)/127
    theta=np.linalg.norm(p,axis=1,keepdims=True)/2
    qx,qy,qz=(p*np.sinc(theta)*math.pi/2).T
    quat=np.column_stack((-qz,-qy,qx,np.cos(theta).ravel()))
    # Bake the SH radiance toward the initial viewpoint into ordinary RGB.
    specular=spec['shN']
    lab=tensor('shN_labels')[:,:3].astype('i4') @ np.array([1,256,65536],'i4')
    total=specular['count']
    assert 0<=lab.min() and lab.max()<total
    palette=tensor('shN_centroids',total*15)[:,:3].reshape(total,15,3)
    coeff=np.array(specular['codebook'],dtype='f4')[palette]
    rays=(xyz-[-6.0121,3.57,2.72])*[-1,-1,1]
    x,y,z=(rays/np.linalg.norm(rays,axis=1,keepdims=True)).astype('f4').T
    # Real spherical harmonics through degree 3 in 3DGS ordering.
    basis=[
        -.48860251*y,.48860251*z,-.48860251*x,
        1.09254843*x*y,-1.09254843*y*z,.31539157*(3*z*z-1),
        -1.09254843*x*z,.54627422*(x*x-y*y),
        -.59004359*y*(3*x*x-y*y),2.89061144*x*y*z,
        -.4570458*y*(5*z*z-1),.37317633*z*(5*z*z-3),
        -.4570458*x*(5*z*z-1),1.44530572*z*(x*x-y*y),
        -.59004359*x*(x*x-3*y*y)]
    for i,b in enumerate(basis):
        rgb+=coeff[lab,i,:]*b[:,None]
    return np.column_stack((xyz,scales,rgb,alpha,quat)).astype('f4')


def pack(points,out):
    stream=np.empty((len(points),32),np.uint8)
    stream[:,:24].view('<f4')[:]=points[:,:6]
    stream[:,24:28]=np.clip(np.rint(points[:,6:10]*255),0,255)
    stream[:,28:]=np.clip(np.rint(points[:,10:14]*128+128),0,255)
    out.write_bytes(stream.tobytes())
    print(out,len(points),'splats',hashlib.sha256(out.read_bytes()).hexdigest())


def crop(p):
    # Broad angular margin for short horizontal tracking shots.
    cam=np.float32([-6.0121,3.57168,2.7169])
    fwd=np.float32([26.19,5,18.28])
    fwd/=np.linalg.norm(fwd)
    right=np.cross(fwd,[0,1,0]).astype('f4')
    right/=np.linalg.norm(right)
    up=np.cross(right,fwd)
    delta=p[:,:3]-cam
    z=delta@fwd
    x=delta@right
    y=delta@up
    mask=(z>.25)&(abs(x)<1.05*z+2)&(abs(y)<.65*z+2)&(p[:,9]>.01)
    a=p[mask]
    axes=np.sort(a[:,3:6],axis=1)
    weights=a[:,9]**.75*(axes[:,2]*axes[:,1])**.42/(z[mask]+.5)**.7
    return a,weights


def build(cache,out,preview):
    fetch(cache)
    points=np.empty((1_999_893,14),dtype='f4')
    start=0
    for j in range(4):
        chunk=decode(cache/f'0_{j}')
        points[start:start+len(chunk)]=chunk
        start+=len(chunk)
        del chunk
    assert start==len(points)
    write_splats(points,out,preview)


def write_splats(points,out,preview):
    visible,weights=crop(points)
    assert np.isfinite(visible).all() and (visible[:,3:6]>0).all()
    picked=np.argpartition(-weights,374999)[:375000]
    pack(visible[picked],out)
    if preview:
        picked=np.argpartition(-weights,93749)[:93750]
        pack(visible[picked],preview)


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--cache',type=Path,default=Path('cache'))
    parser.add_argument('--out',type=Path,default=Path('sapporo.splat'))
    parser.add_argument('--preview',type=Path,help='Optional 3 MB reduced-detail file')
    args=parser.parse_args()
    build(args.cache,args.out,args.preview)
