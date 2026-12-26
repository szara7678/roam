"""Voxel centroids and conservative single-level occupancy for a static preview."""
import xml.etree.ElementTree as ET

import numpy as np


def runs(keys):
    """Start indices of runs of identical, already sorted rows."""
    return np.r_[0, np.flatnonzero(np.any(keys[1:] != keys[:-1], axis=1)) + 1]


def aggregate(points, rgb, labels, voxel):
    """Accumulate per (voxel, class) so colour and votes survive chunk boundaries."""
    key = np.column_stack((np.floor(points / voxel).astype(np.int64), labels))
    order = np.lexsort(key.T[::-1])
    key = key[order]
    start = runs(key)
    data = np.column_stack((points, rgb, np.ones(len(points))))
    return key[start], np.add.reduceat(data[order], start, axis=0)


def merge(chunks):
    keys = np.concatenate([k for k, _ in chunks])
    sums = np.concatenate([s for _, s in chunks])
    order = np.lexsort(keys.T[::-1])
    keys = keys[order]
    start = runs(keys)
    sums = np.add.reduceat(sums[order], start, axis=0)
    keys = keys[start]
    start = runs(keys[:, :3])
    # Most votes wins. Equal counts resolve to the lower class id.
    votes = sums[:, 6]
    best = np.maximum.reduceat(votes, start)
    tied = votes == np.repeat(best, np.diff(np.r_[start, len(votes)]))
    labels = np.minimum.reduceat(np.where(tied, keys[:, 3], 256), start)
    merged = np.add.reduceat(sums, start, axis=0)
    mean = merged[:, :6] / merged[:, 6, None]
    return mean[:, :3], np.rint(mean[:, 3:6]).astype('u1'), labels.astype('u1'), merged[:, 6]


def write_cloud(path, xyz, rgb, labels, counts):
    records = np.empty(len(xyz), dtype=[
        ('xyz', '<f4', (3,)), ('rgb', 'u1', (3,)), ('label', 'u1'), ('hits', '<u4')
    ])
    records['xyz'], records['rgb'] = xyz, rgb
    records['label'], records['hits'] = labels, counts
    with path.open("wb") as file:
        file.write((
            "ply\nformat binary_little_endian 1.0\n"
            "comment ROAM ENU metres, Z relative to reference floor\n"
            f"element vertex {len(xyz)}\n"
            "property float x\nproperty float y\nproperty float z\n"
            "property uchar red\nproperty uchar green\nproperty uchar blue\n"
            "property uchar class_id\nproperty uint observations\nend_header\n"
        ).encode("ascii"))
        records.tofile(file)


def free_cells(points, eye, columns, resolution, low, high):
    """Trace one ray per image column. Stop at the nearest in-band return.

    Without an obstacle, trace at most to the farthest floor-like hit. A column
    with no near-floor or in-band observation contributes no free-space evidence.
    """
    keep = (points[:, 2] >= -low) & (points[:, 2] <= high)
    p, col = points[keep], columns[keep]
    if not len(p):
        return np.empty((0, 2), dtype=np.int64)
    obstacle = p[:, 2] >= low
    distance = np.linalg.norm(p[:, :2] - eye[:2], axis=1)
    order = np.lexsort((np.where(obstacle, distance, -distance), ~obstacle, col))
    first = order[np.r_[True, np.diff(col[order]) != 0]]
    delta = p[first] - eye
    steps = np.maximum(1, np.ceil(np.abs(delta[:, :2]).max(axis=1) * 1.5 / resolution)).astype(int)
    if steps.max() > 10000:
        raise ValueError("Rays too long. Check intrinsics, depth units and resolution.")
    cells = []
    for j in range(0, len(steps), 128):
        n = steps[j:j+128]
        t = np.arange(n.max() + 1)[None, :] / n[:, None]
        samples = eye + t[:, :, None] * delta[j:j+128, None, :]
        valid = (samples[:, :, 2] <= high) & (samples[:, :, 2] >= -low)
        valid &= np.where(obstacle[first[j:j+128], None], t < 1, t <= 1)
        cells.append(np.floor(samples[valid, :2] / resolution).astype(np.int64))
    return np.unique(np.concatenate(cells), axis=0)


def occupancy(xyz, free, resolution, low, high):
    obstacles = xyz[(xyz[:, 2] >= low) & (xyz[:, 2] <= high)]
    occ = np.floor(obstacles[:, :2] / resolution).astype(np.int64)
    traces = np.concatenate(free)
    covered = np.vstack((traces, occ))
    if not len(covered):
        raise ValueError("No in-band hits or floor rays. Check --floor and the height band.")
    lower = covered.min(axis=0) - 2
    w, h = (covered.max(axis=0) + 3 - lower).tolist()
    if min(w, h) < 1 or w * h > 16_000_000:
        raise ValueError("Map too large. Check pose units or increase --resolution.")
    grid = np.full((h, w), 205, dtype=np.uint8)
    heights = np.zeros_like(grid, dtype=np.float32)
    x, y = (traces - lower).T
    grid[y, x] = 254
    x, y = (occ - lower).T
    grid[y, x] = 0  # Occupied always wins, even if another ray saw the floor.
    np.maximum.at(heights, (y, x), obstacles[:, 2])
    return grid, heights, lower.astype(float) * resolution


def write_map(out, grid, origin, resolution):
    # ROS map origin is at the south-west corner. PGM row 0 is the north edge.
    h, w = grid.shape
    with (out / 'map.pgm').open('wb') as file:
        file.write(f'P5\n{w} {h}\n255\n'.encode('ascii'))
        file.write(grid[::-1].tobytes())
    (out / 'map.yaml').write_text(
        f'image: map.pgm\nmode: trinary\nresolution: {resolution:.10g}\n'
        f'origin: [{origin[0]:.10g}, {origin[1]:.10g}, 0.0]\n'
        'negate: 0\noccupied_thresh: 0.65\nfree_thresh: 0.196\n', encoding='ascii'
    )


def prisms(heights, step):
    """Merge identical horizontal runs across successive rows, without filling holes."""
    bands = np.ceil(heights / step).astype(np.int32)
    active = {}
    for y in range(len(bands) + 1):
        current = {}
        if y < len(bands):
            row = bands[y]
            edges = np.r_[0, np.flatnonzero(row[1:] != row[:-1]) + 1, len(row)]
            for a, b in zip(edges, edges[1:]):
                if row[a]:
                    key = (a, b, row[a])
                    current[key] = active.pop(key, y)
        for (a, b, level), bottom in active.items():
            yield (a, bottom, b, y, level * step)
        active = current


def vec(*values):
    return ' '.join(f'{v:.8f}' for v in values)


def write_world(out, heights, origin, resolution):
    """Simple static boxes. Unknown cells have no obstacle geometry."""
    root = ET.Element('sdf', version='1.9')
    world = ET.SubElement(root, 'world', name='roam_depth_preview')
    ET.SubElement(world, 'gravity').text = '0 0 -9.81'
    light = ET.SubElement(world, 'light', name='sun', type='directional')
    ET.SubElement(light, 'direction').text = '0.4 -0.4 -1'
    ET.SubElement(light, 'diffuse').text = '0.9 0.9 0.9 1'
    model = ET.SubElement(world, 'model', name='fused_static')
    ET.SubElement(model, 'static').text = 'true'
    link = ET.SubElement(model, 'link', name='geometry')

    def box(name, center, dims, color):
        for kind in ('collision', 'visual'):
            node = ET.SubElement(link, kind, name=kind + '_' + name)
            ET.SubElement(node, 'pose').text = vec(*center, 0, 0, 0)
            geometry = ET.SubElement(node, 'geometry')
            ET.SubElement(ET.SubElement(geometry, 'box'), 'size').text = vec(*dims)
            if kind == 'visual':
                mat = ET.SubElement(node, 'material')
                ET.SubElement(mat, 'ambient').text = color
                ET.SubElement(mat, 'diffuse').text = color

    h, w = heights.shape
    size = np.array([w, h]) * resolution
    box('floor', (* (origin + size / 2), -.05), (*size, .1), '0.59 0.63 0.65 1')
    count = 0
    for a, b, c, d, top in prisms(heights, resolution):
        count += 1
        if count > 40000:
            raise ValueError('Too many boxes for a static preview. Increase --resolution.')
        center = origin + np.array([a + c, b + d]) * resolution * .5
        box(str(count), (*center, top / 2), ((c-a)*resolution, (d-b)*resolution, top),
            '0.18 0.38 0.46 1')
    ET.indent(root)
    ET.ElementTree(root).write(out / 'world.sdf', encoding='utf-8', xml_declaration=True)
    return count
