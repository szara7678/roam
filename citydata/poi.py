import osmium as o,json
from extract import xz
names=set("강남 강남역 강동 천호 천호역 수유 강서구청 발산 서울대입구 건대입구 구로디지털단지 신도림 독산 금천구청 노원 창동 청량리 사당 홍대입구 신촌 고속터미널 성수 성신여대입구 잠실 오목교 여의도 용산 연신내 광화문 시청 상봉 잠실역 서울역 강남역 홍대입구역 녹사평 이태원 신사 경복궁 서울숲 삼성 신논현 마곡나루 합정".split())
pois=[]
for n in o.FileProcessor('Seoul.osm.pbf',o.osm.NODE).with_filter(o.filter.KeyFilter('railway','public_transport','amenity')):
 if n.tags.get('name') in names and (n.tags.get('railway')=='station' or n.tags.get('public_transport')=='station' or n.tags.get('amenity')=='townhall'):
  p=[n.tags.get('name'),n.location.lon,n.location.lat,*xz(n.location.lon,n.location.lat)]
  print(p);pois.append(p)
open('rawPOI.json','w').write(json.dumps(pois,ensure_ascii=False))
