"""Stream the national PBF once for both regional builds."""
import sys,osmium as osm,json,gzip
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'citydata'))
from extract import area_type,skip
SOURCE='south-korea-261227.osm.pbf'
ADMIN={2395674,3959027,3966394,3966426,3969938,3970414,3972089,3972253,3891544,7816959,7817880,14416274,14418074,14418075,14460569,14460570,*range(14956375,14956380)}
def near(l):
    return l.valid() and 127.9<l.lon<129.04 and 35.43<l.lat<36.47
def extract():
    w=osm.geom.WKBFactory()
    with osm.io.Reader(SOURCE,osm.osm.NOTHING) as source:
        timestamp=source.header().get('osmosis_replication_timestamp')
    keys='admin_level highway natural landuse leisure building place area:highway barrier waterway amenity crossing'.split()
    fields=set('height lanes width layer highway bridge footway crossing sidewalk sidewalk:left sidewalk:right sidewalk:both name name:ko oneway building building:levels building:architecture historic:period public_transport cycleway bicycle surface access foot service landuse'.split())
    with gzip.open('regional.jsonl.gz','wt',encoding='utf-8',compresslevel=1) as fp:
        def push(k,t,g):
            fp.write(json.dumps([k,{i:v for i,v in t.items() if i in fields},g],ensure_ascii=False,separators=(',',':'))+'\n')
        push('labels',{},timestamp)
        for i,f in enumerate(osm.FileProcessor(SOURCE).with_areas().with_filter(osm.filter.KeyFilter(*keys))):
            if i%500000==0:print(i,flush=True)
            try:
                if f.is_node():
                    if not near(f.location):continue
                    if f.tags.get('highway')=='crossing':push('crossing',{},[f.location.lon,f.location.lat])
                    elif f.tags.get('natural')=='tree':push('tree',{},[f.location.lon,f.location.lat])
                elif f.is_way():
                    if len(f.nodes)<2 or not near(f.nodes[0].location):continue
                    if 'highway' not in f.tags and f.tags.get('barrier')!='city_wall':continue
                    t=dict(f.tags)
                    if not skip(t) and t.get('area')!='yes':
                        push('wall' if t.get('barrier')=='city_wall' else 'road',t,w.create_linestring(f))
                elif f.is_area():
                    if not f.from_way() and f.orig_id() in ADMIN:
                        print('admin',f.orig_id(),f.tags.get('name'),flush=True)
                        push('admin',dict(f.tags),[f.orig_id(),w.create_multipolygon(f)])
                        continue
                    if not near(next(iter(f.outer_rings()))[0].location):continue
                    t=dict(f.tags)
                    k=area_type(t)
                    if t.get('landuse') in ('farmland','farmyard','greenhouse_horticulture','orchard') and not t.get('building'): k='field'
                    if k and not skip(t):push(k,t,w.create_multipolygon(f))
            except (RuntimeError,osm.InvalidLocationError,StopIteration):continue
if __name__=='__main__':extract()
