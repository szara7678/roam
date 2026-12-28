"""Resample ESA WorldCover 2021 v200 onto the local 10 m terrain lattice."""
import numpy as np,rasterio,json,gzip
from pathlib import Path
from rasterio.features import rasterize
from affine import Affine
for region in ('daegu','seongju'):
 folder=Path(__file__).resolve().parent/region
 m=json.loads((folder/'metadata.json').read_text())
 lat,lon=m['origin']
 sx,sz=m['metresPerDegree']
 a,b,c,d=[int(i//10) for i in m['bounds']]
 a-=120;b-=120;c+=121;d+=121
 latitudes=lat-(np.arange(b,d)+.5)*10/sz
 xs=((lon+(np.arange(a,c)+.5)*10/sx-126)*12000).astype(int)
 grid=np.zeros((d-b,c-a),dtype='uint8')
 for n in (33,36):
  rows=(latitudes>=n)&(latitudes<n+3)
  ys=((n+3-latitudes[rows])*12000).astype(int)
  with rasterio.open('land%d.tif'%n) as ds:
   dat=ds.read(1,window=((min(ys),max(ys)+1),(min(xs),max(xs)+1)))
   grid[rows]=dat[(ys-ys.min())[:,None],xs-xs.min()]
 import shapely.geometry as geo
 p=geo.Polygon(json.loads((folder/'overview.json').read_text())['p']).buffer(1050)
 grid[rasterize([(p,1)],out_shape=grid.shape,transform=Affine(10,0,a*10,0,10,b*10))==0]=0
 (folder/'cover.gz').write_bytes(gzip.compress(grid.tobytes(),compresslevel=9,mtime=0))
 print(region,grid.shape,(folder/'cover.gz').stat().st_size)
