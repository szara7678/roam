"""Prepare the 1 arc-second grid with scipy and rasterio. Run from anywhere."""
from pathlib import Path
import argparse, base64, gzip, hashlib
from urllib.request import urlopen

import numpy as np
from scipy.ndimage import gaussian_filter, grey_opening
import rasterio

hashes = {
    'E126':'f530dd28308ecd6c5ceb0405dc1ffb7113bcafdec30d023de50f16dc433a274f',
    'E127':'4f8fef79da8c18ed9a9a0fb97b3d2695c4681181e013e039d87044e5479f7df6'
}


def tile(folder, code):
    key = f'Copernicus_DSM_COG_10_N37_00_{code}_00_DEM'
    src = 'https://copernicus-dem-30m.s3.amazonaws.com/' + key + '/' + key + '.tif'
    path = folder / (code + '.tif')
    if not path.exists():
        with urlopen(src, timeout=120) as r:
            path.write_bytes(r.read())
    if hashlib.sha256(path.read_bytes()).hexdigest() != hashes[code]:
        raise RuntimeError(f'Unexpected tile version. Verify source {src}.')
    with rasterio.open(path) as ds:
        assert ds.shape == (3600, 3600) and ds.tags()['AREA_OR_POINT'] == 'Point'
        assert np.allclose(ds.xy(0, 0), [int(code[1:]), 38])
        # Read 20 extra samples at each edge for filters. Join at 127°E.
        xs = (2140, 3600) if code == 'E126' else (0, 1461)
        return ds.read(1, window=((340, 2901), xs))


def build(folder, output):
    folder.mkdir(exist_ok=True, parents=True)
    raw = np.concatenate([tile(folder, code) for code in hashes], axis=1)
    assert np.isfinite(raw).all()
    # Suppress isolated high returns and reduce high-frequency urban relief.
    # Preserve mountain ridgelines with a weaker filter on higher ground.
    low = gaussian_filter(grey_opening(raw, size=5), sigma=(2.55, 3.2))
    high = gaussian_filter(raw, sigma=(1.05, 1.32))
    t = np.clip((low-65)/85, 0, 1)
    result = low + (high-low) * t*t*(3-2*t)
    # In edited lowland water interiors a robust sign of water is a flat
    # plateau quantized in 0.5 m steps. Blend its rim to avoid hard banks.
    water = ((raw <= 12) & (raw % .5 == 0)).astype('float32')
    fraction = gaussian_filter(water, 1.35)
    blend = np.clip((fraction-.3)/.55, 0, 1)
    w = gaussian_filter(raw * water, 1.35) / np.maximum(fraction, 1e-6)
    result += (w-result) * blend
    heights = np.rint(np.maximum(result[20:-20,20:-20], 0) * 4).astype('<i2')
    assert heights.shape == (2521, 2881)
    # Mixed finite differences, split byte planes for efficient compression.
    encoded = np.diff(np.diff(heights, axis=0, prepend=np.int16(0)), axis=1, prepend=np.int16(0)).astype('<i2')
    rawbytes = encoded.view('u1').reshape(-1,2).T.tobytes()
    compressed = gzip.compress(rawbytes, compresslevel=6, mtime=0)
    output.write_text('// Copernicus GLO-30 subset, see README.md and attribution.js.\nexport default "' +
                      base64.b64encode(compressed).decode('ascii') + '";\n')
    print(heights.shape, heights.min()/4, heights.max()/4, len(compressed), output.stat().st_size)
    print('raw int16 SHA256', hashlib.sha256(heights.tobytes()).hexdigest())


if __name__ == '__main__':
    p = argparse.ArgumentParser()
    p.add_argument('cache', type=Path)
    p.add_argument('--output', type=Path, default=Path(__file__).with_name('grid.js'))
    args = p.parse_args()
    build(args.cache, args.output)
