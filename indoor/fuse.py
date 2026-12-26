#!/usr/bin/env python3
"""Fuse a ROAM log or compatible registered depth sequence into a metric preview."""
import argparse
from collections import Counter
import json
from pathlib import Path
from zipfile import BadZipFile

import numpy as np

if __package__:
    from . import dataset, mapping
else:
    import dataset
    import mapping


def parser():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.ArgumentDefaultsHelpFormatter)
    p.add_argument('source', type=Path, help='ZIP or directory with metadata.json and run.jsonl')
    p.add_argument('-o', '--output', type=Path, default=Path('fused'), help='output directory')
    p.add_argument('--floor', type=float, help='reference world Y in m, else median elevationM or row.y')
    p.add_argument('--voxel', type=float, default=.05, help='3D voxel edge in m')
    p.add_argument('--resolution', type=float, default=.10, help='occupancy and box height step in m')
    p.add_argument('--min-height', type=float, default=.12, help='lowest obstacle above floor, m')
    p.add_argument('--max-height', type=float, default=1.9, help='highest obstacle point considered, m')
    p.add_argument('--max-depth', type=float, default=12., help='optical Z cap in m')
    p.add_argument('--stride', type=int, default=2, help='sample every Nth pixel on each axis')
    p.add_argument('--exclude', action='append', default=[], metavar='KEY',
                   help='additional class key or integer ID to reject, repeat as needed')
    p.add_argument('--keep-dynamic', action='store_true', help='retain vehicle and pedestrian pixels')
    return p


def fuse(args):
    dimensions = [args.voxel, args.resolution, args.min_height, args.max_height, args.max_depth]
    if (not np.isfinite(dimensions).all() or min(dimensions) < 1e-4 or
            args.min_height >= args.max_height or args.stride < 1):
        raise ValueError("Use positive metric lengths, min-height < max-height and stride >= 1")
    with dataset.Log(args.source) as log:
        meta, frames = log.inputs()
        camera = meta['camera']
        model = dataset.camera_rays(camera, args.stride)
        floor, method = dataset.floor_level(frames, args.floor)
        classes = {item['key']: int(item['id']) for item in camera.get('classes', [])}
        if any(not 0 <= code <= 255 for code in classes.values()):
            raise ValueError("Semantic IDs must fit uint8")
        skip = {'sky'}
        if not args.keep_dynamic:
            skip.update(('vehicle', 'pedestrian'))
        rejected = {classes[key] for key in skip if key in classes}
        for key in args.exclude:
            if key in classes:
                rejected.add(classes[key])
            elif key.isdigit() and 0 <= int(key) <= 255:
                rejected.add(int(key))
            else:
                raise ValueError(f"No class '{key}' in camera.classes. An integer ID is also accepted.")
        mask = np.isin(np.arange(256), list(rejected))
        chunks, free = [], []
        hits = removed = 0
        used = Counter()
        for frame in frames:
            pts, rgb, labels, eye, col, excluded = dataset.observations(
                log, frame, model, floor, args.stride, args.max_depth, mask)
            removed += excluded
            if not len(pts):
                continue
            hits += len(pts)
            if not np.isfinite(pts).all() or np.max(np.abs(pts)) > 1e8:
                raise ValueError('Invalid metric coordinates')
            chunks.append(mapping.aggregate(pts, rgb, labels, args.voxel))
            free.append(mapping.free_cells(pts, eye, col, args.resolution, args.min_height, args.max_height))
            used.update(int(c) for c in labels)
        if not hits:
            raise ValueError("No valid depth samples after filtering")
    cloud = mapping.merge(chunks)
    xyz, _, labels, _ = cloud
    grid, heights, origin = mapping.occupancy(xyz, free, args.resolution, args.min_height, args.max_height)
    out = args.output
    out.mkdir(parents=True, exist_ok=True)
    boxes = mapping.write_world(out, heights, origin, args.resolution)
    mapping.write_cloud(out / 'cloud.ply', *cloud)
    mapping.write_map(out, grid, origin, args.resolution)
    notes = ['Static single-floor approximation. Unknown cells are unobserved, not certified free.']
    if any(not row.get('semantic') for row in frames):
        notes.append('Unlabelled frames use class 255. Moving objects in those frames cannot be filtered.')
    if any(not row.get('rgb') for row in frames):
        notes.append('Frames without RGB use neutral grey.')
    if not classes:
        notes.append('No class dictionary. Only numeric exclusions apply.')
    if frames[0].get('scene') == 'seoul':
        notes.append('Outdoor data. A single reference floor does not model slopes, bridges or stairs.')
    result = {
        'frame': 'X = east, Y = -south, Z = up - floor, metres',
        'floor_m': floor, 'floor_source': method, 'input_origin': meta.get('origin'),
        'depth_frames': len(frames), 'used_frames': len(chunks),
        'samples': hits, 'excluded_samples': removed, 'excluded_ids': sorted(rejected),
        'class_ids': classes, 'samples_by_id': dict(sorted(used.items())),
        'voxel_m': args.voxel, 'vertices': len(xyz),
        'vertices_by_id': dict(sorted(Counter(map(int, labels)).items())),
        'pixel_stride': args.stride, 'optical_depth_max_m': args.max_depth,
        'obstacle_band_m': [args.min_height, args.max_height],
        'resolution_m': args.resolution, 'map_origin_xy_m': origin.tolist(),
        'map_size_wh': list(reversed(grid.shape)), 'occupied_cells': int((grid == 0).sum()),
        'free_cells': int((grid == 254).sum()), 'unknown_cells': int((grid == 205).sum()),
        'obstacle_boxes': boxes, 'input_license': meta.get('license'),
        'input_elevation_notice': meta.get('elevation'), 'notes': notes
    }
    (out / 'summary.json').write_text(json.dumps(result, ensure_ascii=False, indent=2) + '\n',
                                      encoding='utf-8')
    return result


if __name__ == '__main__':
    cli = parser()
    try:
        options = cli.parse_args()
        result = fuse(options)
    except (OSError, ValueError, KeyError, TypeError, BadZipFile) as exc:
        cli.error(str(exc))
    print(f"{result['used_frames']} frames, {result['vertices']} voxels, "
          f"{result['obstacle_boxes']} obstacle boxes in {options.output}")
    for line in result['notes']:
        print(line)
