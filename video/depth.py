#!/usr/bin/env python3
"""Estimate sparse metric optical depth by sweeping planes across posed RGB frames."""
import argparse
import json
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED
import numpy as np
import cv2

def inputs(filename):
    data = json.loads(Path(filename).read_text(encoding="utf8"))
    camera = data['camera']
    if camera.get('projection', 'pinhole') != 'pinhole' or np.any(camera.get('distortion', [])):
        raise ValueError("Undistort the clip first and provide a rectilinear pinhole model")
    k = np.array(camera['K'], dtype=float).reshape(3, 3)
    if not np.isfinite(k).all() or min(k[0,0], k[1,1]) <= 0 or not np.allclose(k[2], [0,0,1]):
        raise ValueError("Invalid intrinsic matrix")
    rows = data["frames"]
    if len(rows)<3:
        raise ValueError("Provide three or more camera poses")
    poses = np.array([q['cameraToWorld'] for q in rows],dtype=float).reshape(-1,4,4)
    rotations=poses[:,:3,:3]
    if not (np.isfinite(poses).all() and np.allclose(poses[:,3],[0,0,0,1]) and
            np.allclose(rotations.transpose(0,2,1)@rotations,np.eye(3),atol=.0002) and
            np.all(np.linalg.det(rotations)>0)):
        raise ValueError("Expected rigid optical camera-to-world matrices")
    ix=[int(q['index']) for q in rows]
    times=np.array([float(q['t']) for q in rows])
    if ix[0]<0 or np.any(np.diff(ix)<=0) or not np.isfinite(times).all() or np.any(np.diff(times)<=0):
        raise ValueError("Increasing frame indices and timestamps required")
    return camera,k,rows,poses

def select(poses,i,baseline):
    rel = np.linalg.inv(poses) @ poses[i]
    d = np.linalg.norm(rel[:, :2,3], axis=1)
    orders=[]
    for direction in (-1,1):
        valid=(d>.045)&(d<baseline*1.9)&(rel[:,2,2]>.87)&((np.arange(len(d))-i)*direction>0)
        if valid.any():
            orders.append(int(np.argmin(np.where(valid,np.abs(d-baseline),np.inf))))
    if len(orders)==1:
        valid=(d>.045)&(d<baseline*1.9)&(rel[:,2,2]>.87)
        valid[orders]=False
        if valid.any():
            orders.append(int(np.argmin(np.where(valid,np.abs(d-baseline*.62),np.inf))))
    return [(j,rel[j]) for j in orders]

def estimate(ref, other, k, inverse_z):
    # Warp neighbour to current optical frame for each frontoparallel plane.
    # Every cost is calculated on RGB-derived intensities, never simulator depth.
    h,w=ref.shape
    if len(other)<2:
        return np.zeros((h,w),np.uint16)
    ki=np.linalg.inv(k)
    mats=[(frame,k@rt[:3,:3]@ki,np.outer(k@rt[:3,3],ki[2])) for frame,rt in other]
    def mean(a): return cv2.boxFilter(a,cv2.CV_32F,(7,7))
    costs=np.empty((len(inverse_z),h,w),np.float32)
    for j,z in enumerate(inverse_z):
        total=0.
        for neighbour,a,b in mats:
            H=a+z*b
            warped=cv2.warpPerspective(neighbour,H,(w,h),flags=cv2.INTER_LINEAR|cv2.WARP_INVERSE_MAP,
                                       borderMode=cv2.BORDER_CONSTANT,borderValue=1024.)
            total+=mean(np.minimum(np.abs(warped-ref),48.))
        costs[j]=total/len(mats)
    ix=costs.argmin(0)
    value=costs.min(0)
    y,x=np.indices(ix.shape)
    # Disambiguate repeated patterns. Suppress textureless surfaces and endpoints.
    variation=mean(ref*ref)-mean(ref)**2
    ambiguous=np.full_like(value,1000.)
    for j,c in enumerate(costs):
        ambiguous=np.minimum(ambiguous,np.where(abs(ix-j)>3,c,1000.))
    keep=(variation>35)&(value<10)&(ambiguous>value*1.20+1.)&(ix>0)&(ix<len(inverse_z)-1)
    idx=np.clip(ix,1,len(inverse_z)-2)
    l,r=costs[idx-1,y,x],costs[idx+1,y,x]
    shift=np.clip(.5*(l-r)/np.maximum(.001,l+r-2*value),-.5,.5)
    z=1/(inverse_z[idx]+shift*(inverse_z[1]-inverse_z[0]))
    return np.where(keep,np.rint(z*1000),0).astype(np.uint16)

def consistent(depth, links, depths, k):
    # A point from one estimated map must land on a similar optical Z
    # from another view, with a 4 cm or 4% tolerance, whichever is larger.
    h,w=depth.shape
    y,x=np.where(depth>0)
    z=depth[y,x].astype(np.float32)/1000.
    world=(np.linalg.inv(k)@np.stack((x,y,np.ones_like(x))))*z
    votes=np.zeros(len(x),np.uint8)
    for j,rt in links:
        q=k@(rt[:3,:3]@world+rt[:3,3:4])
        u,v=np.rint(q[:2]/np.maximum(q[2],.01)).astype(int)
        ids=(q[2]>0)&(u>=0)&(v>=0)&(u<w)&(v<h)
        distance=depths[j][v[ids],u[ids]].astype(np.float32)/1000.
        votes[ids]+=((distance>0)&(np.abs(distance-q[2,ids])<.04*np.maximum(1,q[2,ids])))
    out=depth.copy()
    out[y[votes==0],x[votes==0]]=0
    return out

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('movie',type=Path)
    p.add_argument('poses',type=Path)
    p.add_argument('-o','--output',type=Path,required=True)
    p.add_argument('--baseline',type=float,default=.42,help='desired lateral motion between views in metres')
    p.add_argument('--near',type=float,default=.65)
    p.add_argument('--far',type=float,default=12)
    p.add_argument('--planes',type=int,default=96)
    p.add_argument('--width',type=int,default=480,help='maximum processing width')
    p.add_argument('--raw',action='store_true',help='skip multi-view depth consistency filter')
    args=p.parse_args()
    if not (0.06<=args.near<args.far<=65 and 16<=args.planes<=256 and 64<=args.width<=1280 and .05<args.baseline<4):
        p.error("Invalid range or resolution")
    if args.output.exists():p.error("Choose a fresh output filename")
    camera,k,rows,poses=inputs(args.poses)
    w,h=int(camera["width"]),int(camera["height"])
    if min(w,h)<16 or w*h>32000000: p.error("Invalid frame size")
    sx=min(1.,args.width/w)
    tw,th=round(w*sx),round(h*sx)
    if tw*th*args.planes>95000000:p.error("Reduce --width or --planes to bound memory")
    A=np.diag([tw/w,th/h,1.]);A[:2,2]=(np.diag(A)[:2]-1)*.5
    k=A@k
    camera.update(width=tw,height=th,K=k.tolist(),depth="Optical Z in millimetres. 0 is invalid or rejected.",
        method="posed multi-view plane sweep",near=args.near,far=args.far,planes=args.planes)
    cap=cv2.VideoCapture(str(args.movie.resolve()))
    if not cap.isOpened():p.error("Cannot read video")
    images=[];rgb=[];n=-1
    if tw*th*len(rows)>95000000:p.error("For longer videos supply sparser poses or split the sequence")
    for row in rows:
        while n<int(row['index']):
            if not cap.grab():p.error("Missing requested frame")
            n+=1
        ok,image=cap.retrieve()
        if not ok or image.shape[:2]!=(h,w):p.error("Movie and calibration dimensions disagree")
        image=cv2.resize(image,(tw,th),interpolation=cv2.INTER_AREA)
        rgb.append(cv2.imencode('.jpg',image,[cv2.IMWRITE_JPEG_QUALITY,95])[1].tobytes())
        images.append(cv2.cvtColor(image,cv2.COLOR_BGR2GRAY).astype(np.float32))
    cap.release()
    levels=np.linspace(1/args.far,1/args.near,args.planes)
    frames=[];pixels=0
    pairs=[select(poses,i,args.baseline) for i in range(len(rows))]
    depths=[estimate(images[i],[(images[j],r) for j,r in links],k,levels) for i,links in enumerate(pairs)]
    camera["consistency_check"]=not args.raw
    try:
        with ZipFile(args.output,'x',ZIP_DEFLATED,compresslevel=2) as archive:
            for i,row in enumerate(rows):
                links=pairs[i]
                depth=depths[i] if args.raw else consistent(depths[i],links,depths,k)
                valid=int(np.count_nonzero(depth))
                if not valid:continue
                pixels+=valid
                name=f"{i:06d}"
                output=dict(index=row['index'],t=row['t'],scene='video',rgb=f'rgb/{name}.jpg',
                            depth=f'depth/{name}.png',cameraToWorld=poses[i].ravel().tolist(),
                            validPixels=valid,sourceIndices=[rows[j]['index'] for j,_ in links])
                frames.append(output)
                archive.writestr(output['rgb'],rgb[i])
                archive.writestr(output['depth'],cv2.imencode('.png',depth)[1].tobytes())
            if not frames:raise ValueError("No confident matches. Check lateral translation, poses and texture.")
            archive.writestr("metadata.json",json.dumps(dict(camera=camera,frames=len(frames)),indent=2))
            archive.writestr("run.jsonl","".join(json.dumps(row)+"\n" for row in frames))
    except FileExistsError:
        raise
    except Exception:
        args.output.unlink(missing_ok=True)
        raise
    print(f"{len(frames)}/{len(rows)} frames, {pixels} accepted pixels, {100*pixels/(tw*th*len(rows)):.2f}% of input")
if __name__=='__main__':main()
