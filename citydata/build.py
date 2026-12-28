"""Compile the Seoul extract into ROAM2 indexed, independently compressed OSM tiles."""
from pathlib import Path
import json, gzip, math, re, struct, time, collections, itertools
import shapely as sh
from shapely.geometry import Point, box
from shapely import from_wkb
import numpy as np
from extract import SCALE, ORIGIN, ADMIN, metric

TILE=1000
CACHE='features.jsonl.gz'
MARGIN=850
PLACES=dict(zip('강남구 강동구 강북구 강서구 관악구 광진구 구로구 금천구 노원구 도봉구 동대문구 동작구 마포구 서대문구 서초구 성동구 성북구 송파구 양천구 영등포구 용산구 은평구 종로구 중구 중랑구'.split(),
                '강남 천호 수유 마곡나루 서울대입구 건대입구 신도림 금천구청 노원 창동 청량리 사당 홍대입구 신촌 고속터미널 성수 성신여대입구 잠실 오목교 여의도 용산 연신내 광화문 시청 상봉'.split()))
LAT,LON=ORIGIN
E,S=SCALE
def compact(o):
    return json.dumps(o,ensure_ascii=False,separators=(',',':')).encode()
def dump(file,data):
    Path(file).write_bytes(compact(data)+b'\n')
def basic(g,tol=5):
    return [[round(x),round(z)] for x,z in list(g.simplify(tol).exterior.coords)[:-1]]
def number(x):
    if not x:return None
    m=re.match(r'\s*(\d+(?:\.\d+)?)', x)
    return float(m[1]) if m else None

def building(t,area):
    h=number(t.get('height')); lv=number(t.get('building:levels'))
    if h and .15<=h<700:return h,'height'
    if lv and 0<lv<180:return round(lv*3.6,1),'levels'
    if t['building']=='gatehouse':return (19 if t.get('name')=='광화문' else 10),'estimate'
    if t.get('public_transport')=='platform':return 3.2,'estimate'
    if 'joseon' in (t.get('building:architecture'),t.get('historic:period')):return 6,'estimate'
    levels=1 if area<35 else 2 if area<150 else 3 if area<300 else 4 if area<900 else 6
    if t['building']=='apartments':levels=max(levels,10)
    return round(levels*3.6,1),'estimate'

WIDTHS={'motorway':15,'trunk':14,'primary':12,'secondary':10,'tertiary':8,'residential':5.8,
        'unclassified':5,'service':4,'living_street':4,'busway':3.2,'track':3,'footway':2.5,
        'path':2,'steps':2.4,'cycleway':2.4,'pedestrian':4.8,'sidewalk':2.5,'bridleway':2.2}
def road(t,pr):
    typ=t.get('highway','')
    w=WIDTHS.get(typ,3.6 if typ.endswith('_link') else None)
    if not w:return
    if t.get('footway')=='crossing' or (typ in ('footway','path','cycleway') and t.get('crossing') not in (None,'no')):
        pr['crossing']=1
        w=4.2
    lanes=number(t.get('lanes'))
    if lanes:
        w=3.2*lanes+.35
        pr['lanes']=int(lanes)
    pr['t']=typ
    pr['w']=round(max(.6,min(55,number(t.get('width')) or w)),1)
    if t.get('oneway')=='yes':pr['oneway']=1
    if t.get('bridge') not in (None,'no'):pr['bridge']=1
    if t.get('layer'):pr['layer']=int(number(t['layer']) or 0)
    for tag in ('surface','footway','cycleway','access','foot','bicycle','service'):
        if t.get(tag):pr[tag]=t[tag]
    side=t.get('sidewalk:both') or t.get('sidewalk')
    left,right=t.get('sidewalk:left'),t.get('sidewalk:right')
    if left or right:
        if left:pr['sidewalkLeft']=left
        if right:pr['sidewalkRight']=right
        if left==right:side='both' if left=='yes' else left
        elif left=='yes':side='left'
        elif right=='yes':side='right'
        elif not side:side=left or right
    if side:pr['sidewalk']='both' if side=='yes' else side
    return pr

def read():
    with gzip.open(CACHE,'rt',encoding='utf-8') as f:
        for line in f:
            yield json.loads(line)
def items(g,kind):
    if g.is_empty:return
    if g.geom_type==kind:
        yield g
    elif hasattr(g,'geoms'):
        for p in g.geoms:yield from items(p,kind)
def admin():
    labels={}
    timestamp='2026-12-19T00:00:00Z'
    regions={}
    for row in read():
        if row[0]=='labels':
            if len(row)>2:timestamp=row[2]
            for p in row[1]:
                if len(p)==4:labels[p[0]]=p[2:]
        if row[0]=='admin':
            _,t,(rid,g)=row
            geo=metric(from_wkb(g))
            if len(geo.geoms)!=1:raise RuntimeError('district boundary multipart')
            regions[t['name']]=(geo.geoms[0],rid)
            if len(regions)==26:break
    assert set(regions)==set(PLACES)|{'서울특별시'}
    seoul,_=regions.pop('서울특별시')
    pois=json.loads(Path('rawPOI.json').read_text())
    out=[]
    for name,key in PLACES.items():
        g,rid=regions[name]
        loc=next((p[3:] for p in pois if p[0]==key and g.buffer(160).contains(Point(p[3:]))),None)
        if loc is None:
            loc=labels.get(rid) or list(g.representative_point().coords[0]);key='구청 주변'
        if name=='종로구':
            loc=(7,-15); key='광화문광장'
        out.append(dict(n=name,station=key if key.endswith(('광장','주변','역')) else key+'역',x=round(loc[0],1),z=round(loc[1],1),p=basic(g,3)))
    return seoul,regions,out,timestamp
def path(coords):
    a=np.rint(coords*10).astype('int32')
    a[1:]-=a[:-1]
    return a.ravel().tolist()
def run(region=None):
    st=time.monotonic()
    seoul,regions,districts,timestamp=region["admin"] if region else admin()
    city=seoul.buffer(MARGIN)
    sh.prepare(city)
    sh.prepare(seoul)
    overview=dict(p=basic(seoul,8),water=[],roads=[],green=[])
    tiles=collections.defaultdict(list)
    counts=collections.Counter()
    values=collections.Counter()
    fid=0
    candidates=[]
    position=np.array([LON,LAT])
    scale=np.array([E,-S])
    def store(k,g,attr,known=None):
        nonlocal fid
        x0,z0,x1,z1=g.bounds
        xa,za,xb,zb=int(x0//TILE),int(z0//TILE),int(x1//TILE),int(z1//TILE)
        if known is None and (xb-xa+1)*(zb-za+1)>8:
            valid=sh.make_valid(g) if not g.is_valid else g
            kind='Polygon' if k in ('a','b') else 'LineString'
            for x in range(xa,xb+1):
                for z in range(za,zb+1):
                    cell=box(x*TILE,z*TILE,(x+1)*TILE,(z+1)*TILE)
                    if not city.intersects(cell) or not valid.intersects(cell):continue
                    for sub in items(valid.intersection(cell),kind):
                        if kind=='Polygon' and sub.area<.3:continue
                        store(k,sub,attr,(x,z))
            return
        if known is not None:
            xa,za=xb,zb=known
        holes=[]
        if k in ('a','b'):
            p=path(sh.get_coordinates(g.exterior)[:-1])
            for hole in g.interiors:
                h=path(sh.get_coordinates(hole)[:-1])
                if len(h)>5:holes.append(h)
            if len(p)<6:return
        else:
            p=path(sh.get_coordinates(g))
            if len(p)<4:return
        fid+=1
        row=[k,0 if xa==xb and za==zb else fid,attr,p]
        if holes:row.append(holes)
        data=compact(row)
        for x in range(xa,xb+1):
            for z in range(za,zb+1):
                tiles[x,z].append(data)
    def handle(k,t,g):
        pr={}
        n=t.get('name:ko') or t.get('name')
        if n:pr['n']=n
        if k=='building':
            h,hs=building(t,g.area)
            pr.update(h=h,hs=hs,t=t['building'])
            values[hs]+=1
            store('b',g,pr)
        elif k=='road':
            if not road(t,pr):return
            for field in ('crossing','bridge','sidewalk'):
                if field in pr:values[field]+=1
            if pr.get('sidewalk') in ('both','left','right'):values['sidewalk_present']+=1
            if pr.get('footway')=='sidewalk': values['mapped_sidewalk']+=1
            if pr['t']=='footway':values['footway']+=1
            if pr['t']=='service':values['service']+=1
            if pr['t'] in ('motorway','trunk','primary') and g.length>150:
                overview['roads'].append(dict(t=pr['t'],p=[[round(x),round(z)] for x,z in g.simplify(25).coords]))
            if (pr['t'] in ('footway','pedestrian','path','cycleway','living_street','residential') or (region and pr['t'] in ('unclassified','service','track','tertiary'))) and not pr.get('crossing') and g.length>7 and not pr.get('bridge') and pr.get('access') not in ('no','private') and pr.get('foot')!='no':
                candidates.append((g,pr))
            store('r',g,pr)
        elif k=='wall':
            store('w',g,dict(h=number(t.get('height')) or 4,w=1.8))
        else:
            if k in ('green','water') and g.area>(150000 if k=='green' else 35000):
                a=dict(p=basic(g,22))
                holes=[[[round(x),round(z)] for x,z in list(h.simplify(20).coords)[:-1]] for h in g.interiors if h.length>320]
                if holes:a['holes']=holes
                overview[k].append(a)
            pr['t']=k
            if k=='field':pr['crop']=t.get('landuse','farmland')
            store('a',g,pr)
        counts[k]+=1
    def batch(rows):
        features=[r for r in rows if r[0] not in ('tree','crossing','labels','admin')]
        for k,_,coords in (r for r in rows if len(r)==3):
            if k not in ('tree','crossing'):continue
            x,z=coords
            if sh.contains_xy(city,x,z):
                tiles[int(x//TILE),int(z//TILE)].append(compact(['t' if k=='tree' else 'c',round(x*10),round(z*10)]))
                counts[k]+=1
        if not features:return
        geometry=sh.transform(sh.from_wkb([r[2] for r in features]),lambda a:(a-position)*scale)
        use=sh.intersects(city,geometry)
        geometry=geometry[use]
        chosen=[r for r,c in zip(features,use) if c]
        gr,ix=sh.get_parts(geometry,return_index=True)
        kinds=np.array([chosen[i][0] for i in ix])
        tolerances=np.where(kinds=='building',.11,np.where(kinds=='road',.18,.42))
        sim=sh.simplify(gr,tolerances,preserve_topology=True)
        valid=sh.is_valid(sim)
        if not np.all(valid):sim[~valid]=sh.make_valid(sim[~valid])
        snapped=sh.set_precision(sim,.1)
        for j,part in enumerate(snapped):
            k,t,_=chosen[ix[j]]
            for g in items(part,'LineString' if k in ('road','wall') else 'Polygon'):
                if k not in ('road','wall') and g.area<1:continue
                handle(k,t,g)
    it=read()
    for i in range(1200):
        rows=list(itertools.islice(it,10000))
        if not rows:break
        batch(rows)
        if i%10==0:print('processed',i*10000,'features retained',sum(counts.values()),'time',int(time.monotonic()-st),flush=True)
    print(counts,values,'prepared',int(time.monotonic()-st),flush=True)
    tree=sh.STRtree([a[0] for a in candidates])
    for d in districts:
        gx=regions[d['n']][0]
        seed=Point(d['x'],d['z'])
        choices=[]
        for i in tree.query(seed.buffer(3500 if region else 500)):
            g,pr=candidates[i]
            p=g.interpolate(max(3,min(g.length-3,g.project(seed))))
            if not gx.contains(p):continue
            penalty=0 if pr.get('footway')=='sidewalk' else 8 if pr['t'] in ('footway','pedestrian') else 80 if pr['t'] in ('path','cycleway') else 175
            choices.append((p.distance(seed)+penalty,p,pr))
        if not choices:raise RuntimeError('No road by '+d['n'])
        _,p,pr=min(choices,key=lambda q:q[0])
        if d['n']!='종로구':d['x'],d['z']=round(p.x,1),round(p.y,1)
        d['lon']=round(LON+d['x']/E,7);d['lat']=round(LAT-d['z']/S,7)
        print(d['n'],d['station'],d['x'],d['z'],pr['t'],round(seed.distance(p)))
    dump('districts.json',districts)
    dump('overview.json',overview)
    idx={}
    buffers=[]
    size=0
    for (x,z),data in sorted(tiles.items()):
        b=gzip.compress(b'['+b','.join(data)+b']',compresslevel=6,mtime=0)
        idx[f'{x},{z}']=[size,len(b)]
        buffers.append(b); size+=len(b)
    meta=dict(origin=ORIGIN,metresPerDegree=SCALE,bounds=list(map(round,seoul.bounds)),tile=TILE,scale=10,
              source='https://download.bbbike.org/osm/bbbike/Seoul/Seoul.osm.pbf',
              additional='https://api.openstreetmap.org/api/0.6/relation/152336/full',
              attribution='© OpenStreetMap contributors',license='ODbL 1.0',
              licenseURL='https://opendatacommons.org/licenses/odbl/1-0/',
              copyrightURL='https://www.openstreetmap.org/copyright',
              date=timestamp,bufferMetres=MARGIN,
              features=counts,tags=values,tileCount=len(idx))
    if region:
        meta.pop('additional')
        meta.update(region['metadata'])
    dump('metadata.json',meta)
    header=compact(dict(meta,index=idx))
    with open('map.bin' if region else 'seoul.bin','wb') as f:
        f.write(b'ROAM2MAP')
        f.write(struct.pack('<I',len(header)))
        f.write(header)
        for b in buffers:f.write(b)
    print('packed',size,'bytes in',len(idx),'tiles in',int(time.monotonic()-st),'seconds')
if __name__=='__main__':run()
