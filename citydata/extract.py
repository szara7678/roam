"""Extract relevant three-dimensional and mobility data from a Seoul OSM PBF."""
from pathlib import Path
import collections, json, math, time, re, sys, gzip
import osmium as osm
from shapely import from_wkb
import shapely.affinity as affine

SOURCE='Seoul.osm.pbf'
HAN='han.osm'
ORIGIN=(37.57245,126.97688)
SCALE=(88342,110993)
ADMIN=(2297418,2410520,*range(2414774,2414782),*range(2419940,2419956))
def metric(g):
    return affine.affine_transform(g,[SCALE[0],0,0,-SCALE[1],-ORIGIN[1]*SCALE[0],ORIGIN[0]*SCALE[1]])
def xz(lon,lat):
    return [(lon-ORIGIN[1])*SCALE[0],(ORIGIN[0]-lat)*SCALE[1]]

def area_type(t):
    if t.get('building') not in {None,'no','roof','construction','underground'}:
        return 'building'
    if t.get('natural') == 'water' or t.get('amenity') == 'fountain' or t.get('waterway') == 'riverbank':
        return 'water'
    if (t.get('leisure') in {'park','garden','golf_course','nature_reserve'} or
        t.get('natural') in {'wood','grassland','scrub','heath'} or
        t.get('landuse') in {'forest','meadow','grass','flowerbed','recreation_ground','orchard'}):
        return 'green'
    if (t.get('place') == 'square' or t.get('area:highway') == 'footway' or
        t.get('highway') in {'pedestrian','footway'} and (t.get('area') == 'yes' or t.get('type')=='multipolygon')):
        return 'plaza'

def skip(t):
    return t.get('tunnel') in {'yes','culvert','subway'} or t.get('location')=='underground' or any(t.get(k,'').startswith('-') for k in ('level','layer','building:levels'))
def pack(source=SOURCE, han=HAN, output='features.jsonl.gz'):
    with osm.io.Reader(source,osm.osm.NOTHING) as reader:
        timestamp=reader.header().get('osmosis_replication_timestamp') or 'unknown'
    labels={}
    for rel in osm.FileProcessor(source,osm.osm.RELATION).with_filter(osm.filter.IdFilter(ADMIN)):
        for m in rel.members:
            if m.role in ('label','admin_centre'):
                labels[m.ref]=[rel.id,m.role]
    for n in osm.FileProcessor(source,osm.osm.NODE).with_filter(osm.filter.IdFilter(list(labels))):
        if n.location.valid():
            labels[n.id]+=xz(n.location.lon,n.location.lat)
    counts=collections.Counter()
    wkbf= osm.geom.WKBFactory()
    fields=set('height lanes width layer highway bridge footway crossing sidewalk sidewalk:left sidewalk:right sidewalk:both name name:ko oneway building building:levels building:architecture historic:period public_transport cycleway bicycle surface access foot service'.split())
    st=time.monotonic()
    with gzip.open(output,'wt',encoding='utf-8',compresslevel=2) as fp:
        def push(k,t,g):
            counts[k]+=1
            info={i:v for i,v in t.items() if i in fields}
            fp.write(json.dumps([k,info,g],ensure_ascii=False,separators=(',',':'))+'\n')
        fp.write(json.dumps(['labels',list(labels.values()),timestamp])+'\n')
        keys='admin_level highway natural landuse leisure building place area:highway barrier waterway amenity crossing'.split()
        processor=osm.FileProcessor(source).with_areas().with_filter(osm.filter.KeyFilter(*keys))
        for i,f in enumerate(processor):
            if i%150000==0:print('input',i,'kept',counts,'t',int(time.monotonic()-st),flush=True)
            if f.is_node():
                if f.tags.get('highway')=='crossing':
                    push('crossing',{},xz(f.location.lon,f.location.lat))
                elif f.tags.get('natural')=='tree':
                    push('tree',{},xz(f.location.lon,f.location.lat))
            elif f.is_way():
                if 'highway' not in f.tags and f.tags.get('barrier')!='city_wall':
                    continue
                t=dict(f.tags)
                if skip(t) or t.get('area')=='yes' or len(f.nodes)<2:
                    continue
                try: raw=wkbf.create_linestring(f)
                except (RuntimeError,osm.InvalidLocationError):continue
                push('wall' if t.get('barrier')=='city_wall' else 'road',t,raw)
            elif f.is_area():
                if not f.from_way() and f.orig_id() in ADMIN:
                    push('admin',{'name':f.tags.get('name')},[f.orig_id(),wkbf.create_multipolygon(f)])
                    continue
                t=dict(f.tags)
                kind=area_type(t)
                if not kind or skip(t) or (not f.from_way() and f.orig_id()==152336):continue
                try:raw=wkbf.create_multipolygon(f)
                except (RuntimeError,osm.InvalidLocationError):continue
                push(kind,t,raw)
        # The western Han relation extends outside the regional extract.
        for a in osm.FileProcessor(han).with_areas().with_filter(osm.filter.EntityFilter(osm.osm.AREA)):
            if not a.from_way() and a.orig_id()==152336:
                push('water',{'name':'한강'},wkbf.create_multipolygon(a))
        print('extracted',counts,'in',int(time.monotonic()-st),'seconds')
if __name__=='__main__':
    pack(*sys.argv[1:])
