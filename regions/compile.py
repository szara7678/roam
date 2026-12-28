"""From the cache directory run python ../roam/regions/compile.py daegu|seongju."""
from pathlib import Path
import sys,os,json,math,gzip,hashlib,shapely as sh
import numpy as np,rasterio
from scipy.ndimage import grey_opening,gaussian_filter
from shapely.geometry import Point
root=Path(__file__).resolve().parent
sys.path.insert(0,str(root.parent/'citydata'))
import build as b, extract
cache=Path.cwd()
region=sys.argv[1]
config={
'daegu':('대구광역시',(35.88,128.60),[
('중구','동성로',35.8691,128.5950),('동구','동대구역',35.8792,128.6283),
('서구','서구청',35.8718,128.5591),('남구','앞산공원',35.8323,128.5874),
('북구','경북대학교',35.8889,128.6107),('수성구','수성못',35.8282,128.6199),
('달서구','두류공원',35.8497,128.5591),('달성군','현풍',35.6971,128.4463),('군위군','군위읍',36.2426,128.5726)]),
'seongju':('성주군',(35.92,128.23),[
('성주읍','성주군청',35.9192,128.2829),('선남면','선남면',35.8994,128.3512),
('용암면','용암면',35.8384,128.3366),('수륜면','수륜면',35.8322,128.1924),
('가천면','가천면',35.884,128.167),('금수강산면','금수강산면',35.917,128.175),
('대가면','대가면',35.91,128.227),('벽진면','벽진면',35.9486,128.2171),
('초전면','초전면',35.9759,128.2657),('월항면','월항면',35.945,128.316)])}
title,origin,starts=config[region]
S=(round(111320*math.cos(math.radians(origin[0]))),110960)
b.ORIGIN=extract.ORIGIN=origin
b.SCALE=extract.SCALE=S
b.LAT,b.LON=origin
b.E,b.S=S
b.CACHE=cache/'regional.jsonl.gz'
source=b.read
def regional():
    for k,t,g in source():
        if k in ('crossing','tree'):g=extract.xz(*g)
        yield k,t,g
b.read=regional
out=root/region
out.mkdir(exist_ok=True)
os.chdir(out)
regions={};parts={}
for k,t,g in regional():
    if k=='labels':date=g
    if k!='admin':continue
    geom=extract.metric(sh.from_wkb(g[1]))
    p=max(geom.geoms,key=lambda x:x.area)
    print(t['name'],g[0],len(geom.geoms),round(p.area/1e6,2))
    regions[t['name']]=(p,g[0])
    parts[t['name']]=list(geom.geoms)
boundary=regions[title][0]
districts=[]
for name,poi,lat,lon in starts:
    g=regions[name][0]
    assert boundary.buffer(50).contains(g.representative_point()),name
    x,z=extract.xz(lon,lat)
    if not g.contains(Point(x,z)):
        print('representative point',name)
        x,z=g.representative_point().coords[0]
        poi=name
    districts.append(dict(n=name,station=poi,x=x,z=z,p=b.basic(g,3),extra=[b.basic(q,3) for q in parts[name] if not q.equals(g)]))
def terrain():
    # Build a one arcsecond mosaic. Raster pixel centres are integer arcseconds.
    x,z,X,Z=boundary.bounds
    west=math.floor((origin[1]+(x-2200)/S[0])*3600)
    east=math.ceil((origin[1]+(X+2200)/S[0])*3600)
    north=math.ceil((origin[0]-(z-2200)/S[1])*3600)
    south=math.floor((origin[0]-(Z+2200)/S[1])*3600)
    h,w=north-south+1,east-west+1
    raw=np.full((h,w),np.nan,dtype='float32')
    digests={}
    for i in (127,128):
        for j in (35,36):
            a,c=i*3600-west,(north-(j+1)*3600)
            u,v,U,V=max(0,a),max(0,c),min(w,a+3600),min(h,c+3600)
            if U<=u or V<=v:continue
            name=f'N{j}_00_E{i}'
            file=cache/(name+'.tif')
            with rasterio.open(file) as ds:
                assert np.allclose(ds.xy(0,0),[i,j+1])
                raw[v:V,u:U]=ds.read(1,window=((v-c,V-c),(u-a,U-a)))
            digests[name]=hashlib.sha256(file.read_bytes()).hexdigest()
    assert np.isfinite(raw).all()
    low=gaussian_filter(grey_opening(raw,size=5),sigma=(2.55,3.2))
    high=gaussian_filter(raw,sigma=(1.05,1.32))
    t=np.clip((low-90)/115,0,1)
    heights=np.rint((low+(high-low)*t*t*(3-2*t))*4).astype('<i2')
    # Flat padding beyond the buffered playable footprint reduces transfer size.
    hull=boundary.buffer(2000).simplify(10)
    sh.prepare(hull)
    keep=sh.contains_xy(hull,(np.arange(w)+west-origin[1]*3600)*S[0]/3600,
           ((np.arange(h)-north+origin[0]*3600)*S[1]/3600)[:,None])
    heights[~keep]=0
    enc=np.diff(np.diff(heights,axis=0,prepend=np.int16(0)),axis=1,prepend=np.int16(0))
    packed=gzip.compress(enc.view('u1').reshape(-1,2).T.tobytes(),compresslevel=8,mtime=0)
    Path('terrain.gz').write_bytes(packed)
    return dict(columns=w,rows=h,west=west/3600,east=east/3600,north=north/3600,south=south/3600,
        origin=dict(lat=origin[0],lon=origin[1]),metresPerDegree=S,digests=digests)
dem=terrain()
b.run(dict(admin=(boundary,regions,districts,date),metadata=dict(region=region,terrain=dem,
     source='https://download.geofabrik.de/asia/south-korea/south-korea-261227.osm.pbf')))
