"""Build a local metre-based Seoul map from a small OpenStreetMap XML extract."""
import argparse
import collections
import hashlib
import gzip
import json
import math
from pathlib import Path
import re
import urllib.request
import xml.etree.ElementTree as ET

import shapely
from shapely.geometry import Point, Polygon, LineString, box
from shapely.ops import polygonize

SOURCE = 'https://api.openstreetmap.org/api/0.6/map?bbox=126.9711,37.5667,126.9827,37.5782'
DEFAULT_ORIGIN = (37.57245, 126.97688)
DEFAULT_BOUNDS = (-500, -620, 500, 620)

def number(value):
    match = re.match(r'\s*(-?\d+(?:\.\d+)?)', str(value))
    return float(match[1]) if match else None

def tags(obj):
    return {t.get('k'): t.get('v') for t in obj.iterfind('tag')}

def visible(t):
    if t.get('tunnel') in {'yes','culvert'} or t.get('location') == 'underground':
        return False
    return all((number(t.get(k)) or 0) >= 0 for k in ['layer','level','building:levels'])

def parts(g, kind):
    if g.is_empty:
        return
    if g.geom_type == kind:
        yield g
    elif hasattr(g, 'geoms'):
        for item in g.geoms:
            yield from parts(item, kind)

def labels(t):
    n = t.get('name:ko') or t.get('name')
    return {'n': n} if n else {}

def height(t, area):
    if (number(t.get('height')) or 0) > 0:
        return number(t['height']), 'height'
    if (number(t.get('building:levels')) or 0) > 0:
        return round(number(t['building:levels'])*3.6, 1), 'levels'
    if t.get('building') == 'gatehouse':
        return (19 if t.get('name') == '광화문' else 10), 'estimate'
    if t.get('public_transport') == 'platform':
        return 3.2, 'estimate'
    if t.get('building:architecture') == 'joseon' or t.get('historic:period') == 'joseon':
        return 6, 'estimate'
    storeys = 1 if area < 35 else 2 if area < 150 else 3 if area < 300 else 4 if area < 900 else 6
    return round(storeys*3.6,1), 'estimate'

def area_type(t):
    if t.get('building') not in {None,'no','roof','construction'}:
        return 'building'
    if t.get('natural') == 'water' or t.get('amenity') == 'fountain':
        return 'water'
    if (t.get('leisure') in {'park','garden'} or
        t.get('natural') in {'wood','grassland','scrub','heath'} or
        t.get('landuse') in {'forest','meadow','grass','flowerbed'}):
        return 'green'
    if (t.get('place') == 'square' or t.get('area:highway') == 'footway' or
        t.get('highway') in {'pedestrian','footway'} and t.get('area') == 'yes'):
        return 'plaza'

def width(t):
    road = t.get('highway')
    defaults = {'motorway':15, 'trunk':14, 'primary':12, 'secondary':10, 'tertiary':8,
                'residential':5.8,'unclassified':5,'service':4, 'living_street':4,
                'busway':3.2,'track':3,'footway':2.5,'path':2,'steps':2.4,'cycleway':2.4,
                'pedestrian':4.8, 'sidewalk':2.5}
    fallback = defaults.get(road, 3.6 if road and road.endswith('_link') else None)
    if not fallback:
        return None
    if t.get('footway') == 'crossing':
        fallback = 4.2
    lanes = number(t.get('lanes'))
    if lanes and lanes > 0:
        fallback = lanes*3.2+0.35
    return round(max(0.8,min(55,number(t.get('width')) or fallback)), 1)

def build(raw, origin, bounds, source):
    root = ET.fromstring(raw)
    lat, lon = origin
    if tuple(origin) == DEFAULT_ORIGIN:
        east, south = 88342, 110993
    else:
        rad = math.radians(lat)
        e2 = 0.00669437999014
        k = 1-e2*math.sin(rad)**2
        east = round(math.pi/180*6378137/math.sqrt(k)*math.cos(rad), 3)
        south = round(math.pi/180*6378137*(1-e2)/k**1.5, 3)
    def xy(node):
        return (float(node.get('lon'))-lon)*east, (lat-float(node.get('lat')))*south
    def points(coords):
        return [[round(x,2),round(z,2)] for x,z in coords]
    clip = box(*bounds)
    nodes = {n.get('id'):xy(n) for n in root.iterfind('node')}
    ways = {w.get('id'):w for w in root.iterfind('way')}
    lines = {}
    for wid,w in ways.items():
        try:
            p = [nodes[n.get('ref')] for n in w.iterfind('nd')]
        except KeyError:
            continue
        if len(p) >= 2:
            lines[wid] = LineString(p)
    out = dict(origin=origin, bounds=bounds, metresPerDegree=[east,south],
               source=source, attribution='© OpenStreetMap contributors',
               license='ODbL 1.0', licenseURL='https://opendatacommons.org/licenses/odbl/1-0/',
               copyrightURL='https://www.openstreetmap.org/copyright',
               latestEditUTC=max(w.get('timestamp','') for w in root),
               buildings=[], roads=[], areas=[], walls=[], trees=[])
    def emit_polygon(poly, t, kind):
        # Footprint shells simplify rendering. Green and water overlays restore plaza detail.
        if not poly.is_valid:
            poly = shapely.make_valid(poly)
        for clipped in parts(poly.intersection(clip), 'Polygon'):
            if clipped.area < (2 if kind=='building' else 1):
                continue
            simp = clipped.simplify(.14, preserve_topology=True)
            snapped = shapely.set_precision(simp,.01)
            for group in parts(snapped, 'Polygon'):
                p = points(group.exterior.coords[:-1])
                if len(p)<3 or not Polygon(p).is_valid:
                    continue
                item = dict(p=p, **labels(t))
                if kind == 'building':
                    h,hs = height(t, poly.area)
                    item.update(h=h, hs=hs, t=t['building'])
                    out['buildings'].append(item)
                else:
                    out['areas'].append(dict(item,t=kind))

    parents = set()
    for rel in root.iterfind('relation'):
        t=tags(rel)
        if t.get('type') != 'multipolygon' or not visible(t):
            continue
        if t.get('highway') in {'footway','pedestrian'}:
            t['area']='yes'
        kind = area_type(t)
        if not kind:
            continue
        refs=[m.get('ref') for m in rel.iterfind('member')
              if m.get('type') == 'way' and m.get('role')=='outer' and m.get('ref') in lines]
        polygons = list(polygonize([lines[ref] for ref in refs]))
        if polygons:
            parents.update((wid,kind) for wid in refs)
        for poly in polygons:
            emit_polygon(poly,t,kind)

    for wid,line in lines.items():
        t = tags(ways[wid])
        if not t or not visible(t) or not clip.intersects(line):
            continue
        if line.is_closed and len(line.coords)>=4:
            kind=area_type(t)
            if kind:
                if (wid,kind) not in parents:
                    emit_polygon(Polygon(line),t,kind)
                continue
        palace = t.get('barrier')=='city_wall'
        if not palace and (not t.get('highway') or t.get('area')=='yes' or not width(t)):
            continue
        for g in parts(line.intersection(clip),'LineString'):
            if g.length<.3:
                continue
            p = points(shapely.set_precision(g.simplify(.13),.01).coords)
            if len(p)<2:
                continue
            if palace:
                out['walls'].append(dict(p=p,w=1.8,h=number(t.get('height')) or 4))
                continue
            item=dict(p=p, t=t['highway'], w=width(t), **labels(t))
            if t.get('footway') == 'crossing':
                item['crossing']=1
            if number(t.get('lanes')):
                item['lanes']=int(number(t['lanes']))
            if t.get('oneway')=='yes':
                item['oneway']=1
            out['roads'].append(item)
    for node in root.iterfind('node'):
        point=nodes[node.get('id')]
        if tags(node).get('natural')=='tree' and clip.contains(Point(point)):
            out['trees'].append(points([point])[0])
    out['areas'].sort(key=lambda a: ['plaza','green','water'].index(a['t']))
    return out

def snapshot(raw):
    """Keep relevant geometry and tags. Drop usernames, contributor IDs and edit metadata."""
    root=ET.fromstring(raw)
    keep_keys=set("""area area:highway amenity barrier building building:architecture building:levels
        footway height highway historic:period landuse lanes layer leisure level location name name:ko
        natural oneway place public_transport tunnel type width""".split())
    rels=[r for r in root.iterfind('relation') if tags(r).get('type') == 'multipolygon']
    refs={m.get('ref') for rel in rels for m in rel.iterfind('member') if m.get('type')=='way'}
    ways=[w for w in root.iterfind('way') if w.get('id') in refs or area_type(tags(w)) or
          'highway' in tags(w) or tags(w).get('barrier')=='city_wall']
    nids={n.get('ref') for w in ways for n in w.iterfind('nd')}
    nodes=[n for n in root.iterfind('node') if n.get('id') in nids or tags(n).get('natural')=='tree']
    out=ET.Element('osm',version='0.6',generator='SeoulRobotCityMapBuilder',
                   attribution='https://www.openstreetmap.org/copyright',
                   license='https://opendatacommons.org/licenses/odbl/1-0/')
    for obj in nodes+ways+rels:
        attrs={k:v for k,v in obj.attrib.items() if k in {'id','lat','lon','timestamp'}}
        new=ET.SubElement(out,obj.tag,attrs)
        for item in obj:
            if item.tag=='tag' and (item.get('k') not in keep_keys or
                obj.tag=='node' and item.get('k')!='natural'):
                continue
            if item.tag=='member' and item.get('type')!='way':
                continue
            ET.SubElement(new,item.tag,item.attrib)
    return gzip.compress(ET.tostring(out,encoding='utf-8',xml_declaration=True),mtime=0)

def main():
    cli=argparse.ArgumentParser(description=__doc__)
    source_group=cli.add_mutually_exclusive_group()
    source_group.add_argument('--osm',type=Path,help='Local map.osm XML or map.osm.gz')
    source_group.add_argument('--refresh',action='store_true',help='Fetch one small Seoul XML snapshot from OSM')
    cli.add_argument('--snapshot',type=Path,help='Write a filtered, gzip-compressed XML copy for offline use')
    cli.add_argument('--origin',nargs=2,type=float,default=DEFAULT_ORIGIN,metavar=('LAT','LON'))
    cli.add_argument('--bounds',nargs=4,type=float,default=DEFAULT_BOUNDS,metavar=('XMIN','ZMIN','XMAX','ZMAX'))
    cli.add_argument('--source',help='Public source URL for your local XML')
    cli.add_argument('--out',type=Path,default=Path(__file__).with_name('map.json'))
    args=cli.parse_args()
    if args.osm:
        raw=args.osm.read_bytes()
        source=args.source or 'Local OpenStreetMap XML'
    else:
        if tuple(args.origin)!=DEFAULT_ORIGIN or tuple(args.bounds)!=DEFAULT_BOUNDS:
            cli.error('Use a local --osm extract when changing the default extent or centre.')
        if args.refresh:
            req=urllib.request.Request(SOURCE,headers={'User-Agent':'SeoulRobotCityMapBuilder/1.0'})
            with urllib.request.urlopen(req,timeout=60) as f:
                raw=f.read()
        else:
            raw=Path(__file__).with_name('source.osm.gz').read_bytes()
        source=SOURCE
    if raw[:2] == b'\x1f\x8b':
        raw=gzip.decompress(raw)
    if args.snapshot:
        args.snapshot.write_bytes(snapshot(raw))
    result=build(raw,args.origin,args.bounds,source)
    print('input SHA-256',hashlib.sha256(raw).hexdigest())
    print('building height sources',collections.Counter(b['hs'] for b in result['buildings']))
    print('area types',collections.Counter(a['t'] for a in result['areas']))
    print({k:len(result[k]) for k in ('buildings','roads','areas','walls','trees')})
    args.out.write_text(json.dumps(result,ensure_ascii=False,separators=(',',':'))+'\n',encoding='utf-8')

if __name__=='__main__':
    main()
