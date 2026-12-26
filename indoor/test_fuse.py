"""Run from the project root with python -m unittest discover -s indoor -v."""
import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from zipfile import ZipFile
import xml.etree.ElementTree as ET

import numpy as np
from PIL import Image

if __package__:
    from . import dataset, fuse, mapping
else:
    import dataset
    import fuse
    import mapping


class FusionTests(unittest.TestCase):
    def setUp(self):
        tmp = TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.input = self.root / 'logs'
        self.input.mkdir()
        self.meta = {'camera': {
            'K': [[2, 0, 1], [0, 2, 1], [0, 0, 1]], 'width': 3, 'height': 3,
            'classes': [{'id': 15, 'key': 'pedestrian'}, {'id': 16, 'key': 'vehicle'},
                        {'id': 1, 'key': 'ground'}, {'id': 17, 'key': 'obstacle'}]
        }}
        (self.input / 'metadata.json').write_text(json.dumps(self.meta))
        # Camera at (1,3,2) in source coordinates, looking north. Floor at Y=2.
        pose = [1, 0, 0, 1, 0, -1, 0, 3, 0, 0, -1, 2, 0, 0, 0, 1]
        self.rows = [{'y': 2}]  # Log-only rows must be skipped.
        for j in (0, 1):
            row = dict(elevationM=2, cameraToWorld=pose, depth=f'd{j}.png',
                       semantic='ids.png', rgb=f'c{j}.png')
            self.rows.append(row)
            dep = np.array([[0, 0, 0], [2000, 2000 + j * 40, 1200], [0, 2000, 1500]], np.uint16)
            Image.fromarray(dep).save(self.input / row['depth'])
            rgb = np.full((3, 3, 3), [100 + 20*j, 50, 30], np.uint8)
            Image.fromarray(rgb).save(self.input / row['rgb'])
        ids = np.array([[0, 0, 0], [17, 17, 15], [0, 1, 16]], np.uint8)
        Image.fromarray(ids).save(self.input / 'ids.png')
        (self.input / 'run.jsonl').write_text('\n'.join(map(json.dumps, self.rows)))

    def run_log(self, source, target, *flags):
        opts = fuse.parser().parse_args([str(source), '-o', str(target), '--stride', '1',
                                         '--resolution', '.25', '--voxel', '.1', *flags])
        return fuse.fuse(opts)

    def test_metric_fusion_occupancy_and_world(self):
        out = self.root / 'out'
        report = self.run_log(self.input, out)
        self.assertEqual(report['depth_frames'], 2)
        self.assertEqual(report['excluded_samples'], 4)
        self.assertEqual(report['vertices'], 3)
        self.assertEqual(report['occupied_cells'], 2)
        self.assertEqual(report['floor_m'], 2)
        payload = (out / 'cloud.ply').read_bytes().split(b'end_header\n')[1]
        cloud = np.frombuffer(payload, [('xyz', '<f4', (3,)), ('rgb', 'u1', (3,)),
                                        ('cls', 'u1'), ('count', '<u4')])
        # Off-centre point verifies that depth is optical Z, not Euclidean range.
        np.testing.assert_allclose(cloud['xyz'], [[0, 0, 1], [1, 0, 0], [1, .02, 1]], atol=1e-6)
        np.testing.assert_array_equal(cloud['cls'], [17, 1, 17])
        np.testing.assert_array_equal(cloud['count'], [2, 2, 2])
        np.testing.assert_array_equal(cloud['rgb'][0], [110, 50, 30])
        grid = np.asarray(Image.open(out / 'map.pgm'))[::-1]
        ox, oy = report['map_origin_xy_m']
        self.assertEqual(grid[round(-oy * 4), round((1-ox)*4)], 0)
        self.assertEqual(grid[round((-1-oy)*4), round((1-ox)*4)], 254)
        self.assertEqual(grid[0, 0], 205)
        world = ET.parse(out / 'world.sdf')
        self.assertEqual(world.findtext('.//model/static'), 'true')
        collisions = world.findall('.//collision')
        self.assertEqual(len(collisions), report['obstacle_boxes'] + 1)
        self.assertEqual(len(world.findall('.//visual')), len(collisions))
        for c in collisions[1:]:
            pose = list(map(float, c.findtext('pose').split()))
            sizes = list(map(float, c.findtext('geometry/box/size').split()))
            self.assertAlmostEqual(pose[2], sizes[2]/2)
            self.assertAlmostEqual(sizes[2], 1.)

    def test_zip_directory_equivalence_and_class_exclusion(self):
        archive = self.root / 'run.zip'
        with ZipFile(archive, 'w') as z:
            for p in self.input.iterdir():
                z.write(p, p.name)
        a, b = self.root / 'a', self.root / 'b'
        self.run_log(archive, a)
        self.run_log(self.input, b)
        for p in a.iterdir():
            self.assertEqual(p.read_bytes(), (b / p.name).read_bytes())
        result = self.run_log(archive, b, '--exclude', 'obstacle')
        self.assertEqual(result['vertices'], 1)
        self.assertEqual(result['occupied_cells'], 0)
        self.assertEqual(result['obstacle_boxes'], 0)

    def test_class_majority_across_chunks(self):
        p = np.array([[0.01, .01, .01], [.02, .01, .02]])
        c = np.full((2, 3), 100)
        a = mapping.aggregate(p, c, [1, 7], .05)
        b = mapping.aggregate(p, c, [7, 7], .05)
        self.assertEqual(mapping.merge([a, b])[2].item(), 7)
        self.assertEqual(mapping.merge([a])[2].item(), 1)

    def test_rectangles_roundtrip_without_holes(self):
        a = np.array([[1, 1, 0, 2], [1, 1, 0, 2], [1, 0, 2, 2]], 'f4')
        b = np.zeros_like(a)
        for x, y, X, Y, height in mapping.prisms(a, .1):
            self.assertFalse(b[y:Y, x:X].any())
            b[y:Y, x:X] = height
        np.testing.assert_array_equal(a, b)

    def test_reject_invalid_input(self):
        with dataset.Log(self.input) as log:
            with self.assertRaises(ValueError):
                log.read('../outside')
        with self.assertRaises(ValueError):
            dataset.pose_enu({'cameraToWorld': [0]*16, 'depth': 'bad.png'}, 0)
        with self.assertRaises(ValueError):
            dataset.floor_level([{}], None)
        with self.assertRaises(ValueError):
            dataset.camera_rays(dict(self.meta['camera'], distortion=[.01]), 1)
        (self.input / 'run.jsonl').write_text('{"t":0.25}')
        with self.assertRaisesRegex(ValueError, 'No depth frames'):
            self.run_log(self.input, self.root / 'out')


if __name__ == '__main__':
    unittest.main()
