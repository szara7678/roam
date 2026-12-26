"""Convert a local, licensed, georeferenced elevation raster to ROAM's metric grid.

Only the horizontal coordinates are reprojected. Source elevations must have
already been converted to EGM2008 metres. Requires NumPy and rasterio.
"""
import argparse
import json
import math
from pathlib import Path
import sys

import numpy as np
import rasterio as rio
from rasterio.transform import from_origin
from rasterio.warp import reproject, Resampling

LAT, LON = 37.57245, 126.97688
MX, MZ = 88342, 110993


def convert(args):
    x0, z0, x1, z1 = args.bounds
    step = args.step
    if x0 >= x1 or z0 >= z1 or any(v % 10 for v in args.bounds):
        raise ValueError('Use increasing bounds aligned to 10 m.')
    if not (126.6 <= LON+x0/MX < LON+x1/MX <= 127.4 and
            37.2 <= LAT-z1/MZ < LAT-z0/MZ <= 37.9):
        raise ValueError('Crop must lie inside the base Seoul DEM.')
    shape = ((z1-z0)//step+1, (x1-x0)//step+1)
    if math.prod(shape) > 1_200_000 or min(shape) < 5:
        raise ValueError('Choose 5 or more nodes on each axis and at most 1,200,000 total.')
    if not all(v.strip() for v in [args.credit, args.license]):
        raise ValueError('Credit and licence fields cannot be empty.')
    out = np.full(shape, np.nan, dtype=np.float32)
    # Raster boundaries are half a sample outside the node centres.
    transform = from_origin(LON+(x0-step/2)/MX, LAT-(z0-step/2)/MZ, step/MX, step/MZ)
    with rio.open(args.source) as src:
        if not src.crs or src.count != 1:
            raise ValueError('Specify a single-band raster with a CRS.')
        reproject(rio.band(src, 1), out, dst_transform=transform, dst_crs='EPSG:4326',
                  dst_nodata=np.nan, resampling=Resampling.bilinear)
        out *= src.scales[0]
        out += src.offsets[0]
    valid = np.isfinite(out)
    if not valid.any():
        raise ValueError('No valid terrain samples inside requested bounds.')
    if np.any((out[valid] < -200) | (out[valid] > 1500)):
        raise ValueError('Check elevation datum, metre units and NoData metadata.')
    # Fade from 0 to 1 over 10 m at outer edges and near NoData holes.
    alive = valid.copy()
    weight = np.zeros(shape, dtype=np.int16)
    for _ in range(10 // step):
        pad = np.pad(alive, 1)
        alive = np.logical_and.reduce([pad[y:y+shape[0], x:x+shape[1]]
                                       for y in range(3) for x in range(3)])
        weight += alive
    if not weight.any():
        raise ValueError('The requested data has no valid interior.')
    info = dict(bounds=args.bounds, stepM=step, datum='EGM2008', unit='m',
                credit=args.credit, license=args.license, featherM=10,
                validNodes=int(valid.sum()), usedNodes=int((weight > 0).sum()))
    return dict(info=info, cm=np.rint(np.where(valid, out, 0)*100).astype(int).ravel().tolist(),
                weight=weight.ravel().tolist())


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument('source', type=Path)
    ap.add_argument('--bounds', type=int, required=True, nargs=4, metavar=('X0','Z0','X1','Z1'))
    ap.add_argument('--step', type=int, choices=[2, 5, 10], default=5)
    ap.add_argument('--datum', choices=['EGM2008'], required=True,
                    help='Confirm heights are already EGM2008 metres.')
    ap.add_argument('--credit', required=True)
    ap.add_argument('--license', required=True)
    ap.add_argument('--output', type=Path, required=True)
    args = ap.parse_args()
    obj = convert(args)
    with args.output.open('x', encoding='utf-8') as stream:
        stream.write('export default ')
        json.dump(obj, stream, separators=(',', ':'), allow_nan=False)
        stream.write(';\n')
    print(json.dumps(obj['info'], ensure_ascii=False))


if __name__ == '__main__':
    try:
        main()
    except (OSError, ValueError, rio.errors.RasterioError) as exc:
        sys.exit(str(exc))
