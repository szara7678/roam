#!/usr/bin/env python3
"""Turn an exported ROAM sensor ZIP into a local ROS 2 SQLite3 bag."""
import argparse
import io
import json
import math
from pathlib import Path
import shutil
import sys
import tempfile
from zipfile import BadZipFile, ZipFile
from zlib import crc32

if __package__:
    from . import convert as base
else:
    import convert as base

CAMERA_FRAME = 'camera_optical_frame'
GROUND_FRAME = 'ground_lidar'
CLOUD = '/ground_lidar/points'
INFO = '/camera/camera_info'
IMAGES = {
    'rgb': ('/camera/rgb/image_raw', 'rgb8', 3),
    'depth': ('/camera/depth/image_raw', '16UC1', 2),
    'semantic': ('/camera/semantic/image_raw', 'mono8', 1),
}
TOPICS = {
    **base.TOPICS,
    CLOUD: 'sensor_msgs/msg/PointCloud2',
    INFO: 'sensor_msgs/msg/CameraInfo',
    **{topic: 'sensor_msgs/msg/Image' for topic, _, _ in IMAGES.values()},
}
LABELS = {'none': 0, 'ground': 1, 'curb': 2, 'obstacle': 3}
MIB = 1024**2


def member(archive, key, limit):
    """Use ZIP members as streams only, never as local destination names."""
    try:
        entry = archive.getinfo(key)
    except KeyError as exc:
        raise ValueError(f'missing ZIP member {key!r}') from exc
    if entry.is_dir() or not 0 < entry.file_size <= limit:
        raise ValueError(f'empty or oversized member {key!r}')
    return archive.open(entry)


def raw_rows(filename):
    # Mirror the selection of convert.frames. The original validator checks
    # timestamps, actions, pose and scan ranges independently.
    with filename.open(encoding='utf-8-sig') as lines:
        for line in lines:
            if line.strip() and not line.lstrip().startswith('#'):
                row = json.loads(line)
                if isinstance(row, dict) and {'t', 'x', 'z', 'scan'} <= row.keys():
                    yield row


def origin(scene, cx, cz):
    expected = None
    if scene is not None:
        if cx is not None or cz is not None:
            raise ValueError('choose --scene or --cx and --cz')
        data = json.loads(Path(scene).read_text(encoding='utf-8-sig'))
        cx, cz = float(data['frame']['cx']), float(data['frame']['cz'])
        if data.get('name') in ('seoul', 'factory'):
            expected = data['name']
    cx = 0.0 if cx is None else cx
    cz = 0.0 if cz is None else cz
    if not math.isfinite(cx) or not math.isfinite(cz):
        raise ValueError('nonfinite map centre')
    return cx, cz, expected


def quaternion(rotation):
    """Proper rotation to ROS xyzw, choosing the largest component for stability."""
    import numpy as np
    a, b, c = rotation
    q2 = np.array([1 + a[0] - b[1] - c[2], 1 - a[0] + b[1] - c[2],
                   1 - a[0] - b[1] + c[2], 1 + a[0] + b[1] + c[2]])
    xy, xz, yz = a[1] + b[0], a[2] + c[0], b[2] + c[1]
    xw, yw, zw = c[1] - b[2], a[2] - c[0], b[0] - a[1]
    i = int(np.argmax(q2))
    q = np.array([[q2[0], xy, xz, xw], [xy, q2[1], yz, yw],
                  [xz, yz, q2[2], zw], [xw, yw, zw, q2[3]]])[i]
    return (q / np.linalg.norm(q)).tolist()


def optical_pose(row):
    """Compose inverse(odom_T_base) with odom_T_optical. Crop translations cancel."""
    import numpy as np
    matrix = np.asarray(row['cameraToWorld'], dtype=np.float64).reshape((4, 4))
    r = matrix[:3, :3]
    if (not np.isfinite(matrix).all() or not np.allclose(matrix[3], [0, 0, 0, 1])
            or not np.allclose(r.T @ r, np.eye(3), atol=1e-5) or np.linalg.det(r) < 0):
        raise ValueError('cameraToWorld is not a rigid optical pose')
    angle = math.pi / 2 + float(row['yaw'])
    c, s = math.cos(angle), math.sin(angle)
    # ROAM east/up/south -> east/north/up -> robot forward/left/up.
    local = np.array([[c, 0., -s], [-s, 0., -c], [0., 1., 0.]])
    delta = matrix[:3, 3] - np.asarray([row[k] for k in ('x', 'y', 'z')], dtype=float)
    return (local @ delta).tolist(), quaternion(local @ r)


def camera_model(metadata):
    import numpy as np
    if not isinstance(metadata, dict) or not isinstance(metadata.get('camera'), dict):
        raise ValueError('metadata.json must include a camera calibration')
    camera = metadata.get('camera') or {}
    if (camera.get('schema') != 'roam-camera-1' or camera.get('projection') != 'pinhole'
            or camera.get('distortion') or (camera.get('width'), camera.get('height')) != (320, 180)):
        raise ValueError('expected undistorted 320x180 roam-camera-1 calibration')
    k = np.asarray(camera['K'], dtype=np.float64).reshape(3, 3)
    if not np.isfinite(k).all() or min(k[0, 0], k[1, 1]) <= 0 or not np.allclose(k[2], [0, 0, 1]):
        raise ValueError('invalid intrinsic matrix')
    return k


def images(archive, row, header, make, intrinsics):
    import numpy as np
    from PIL import Image
    w, h = 320, 180
    for name, (topic, encoding, stride) in IMAGES.items():
        path = row[name]
        if not isinstance(path, str) or not path.startswith(name + '/'):
            raise ValueError(f'invalid path for {name}')
        with member(archive, path, 4 * MIB) as f:
            data = f.read()
        with Image.open(io.BytesIO(data), formats=['JPEG', 'PNG']) as image:
            if image.size != (w, h):
                raise ValueError(f'{path}: expected {w}x{h}')
            if name == 'rgb':
                if image.format != 'JPEG':
                    raise ValueError(f'{path}: JPEG required')
                pixels = np.asarray(image.convert('RGB'), dtype=np.uint8)
            else:
                # PNG IHDR byte 24 is bit depth, byte 25 is colour type.
                bits = 16 if name == 'depth' else 8
                if image.format != 'PNG' or data[24:26] != bytes((bits, 0)):
                    raise ValueError(f'{path}: expected {bits}-bit monochrome PNG')
                pixels = np.asarray(image, dtype='<u2' if bits == 16 else 'u1')
        raw = np.ascontiguousarray(pixels).view(np.uint8).reshape(-1)
        yield topic, make['Image'](header, h, w, encoding, 0, w * stride, raw)
    projection = np.column_stack((intrinsics, np.zeros(3)))
    roi = make['RegionOfInterest'](0, 0, 0, 0, False)
    yield INFO, make['CameraInfo'](header, h, w, 'plumb_bob', np.zeros(5),
                                   intrinsics.ravel(), np.eye(3).ravel(),
                                   projection.ravel(), 0, 0, roi)


def ground_points(scan, header, make):
    import numpy as np
    ranges = np.asarray(scan['rangesM'], dtype=np.float64)
    labels = scan['labels']
    tilt = math.radians(float(scan['tiltDownDeg']))
    limit = float(scan['maxRangeM'])
    n = base.BEAMS
    if (ranges.shape != (n,) or not isinstance(labels, list) or len(labels) != n
            or not all(label in LABELS for label in labels) or not np.isfinite(ranges).all()
            or not math.isfinite(limit) or limit <= 0 or not 0 <= tilt <= math.pi/2
            or np.any(ranges < 0) or np.any(ranges > limit)):
        raise ValueError('invalid groundLidar ring')
    # Keep beam order, raw slant range and label even when no object was hit.
    dtype = np.dtype([('x', '<f4'), ('y', '<f4'), ('z', '<f4'), ('range', '<f4'),
                      ('label', 'u1'), ('pad', 'u1'), ('beam', '<u2')])
    points = np.zeros(n, dtype=dtype)
    points['beam'] = np.arange(n)
    points['label'] = [LABELS[label] for label in labels]
    points['range'] = ranges
    misses = points['label'] == LABELS['none']
    d = np.where(misses, np.nan, ranges)
    az = math.tau * np.arange(n) / n
    points['x'] = d * np.cos(az) * math.cos(tilt)
    points['y'] = d * np.sin(az) * math.cos(tilt)
    points['z'] = -d * math.sin(tilt)
    field = make['PointField']
    fields = [field(key, dtype.fields[key][1], kind, 1)
              for key, kind in [('x', field.FLOAT32), ('y', field.FLOAT32),
                                ('z', field.FLOAT32), ('range', field.FLOAT32),
                                ('label', field.UINT8), ('beam', field.UINT16)]]
    return make['PointCloud2'](header, 1, n, fields, False, dtype.itemsize, points.nbytes,
                               points.view(np.uint8), not bool(misses.any()))


def extended(archive, row, frame, interval, make, cx, cz, k):
    ordinary = dict(base.messages(frame, interval, cx, cz, make, portable=True))
    stamp = ordinary['/odom'].header.stamp
    transforms = ordinary['/tf'].transforms

    def sensor(child, xyz, xyzw):
        transform = make['Transform'](make['Vector3'](*xyz), make['Quaternion'](*xyzw))
        transforms.append(make['TransformStamped'](make['Header'](stamp, 'base_link'),
                                                    child, transform))
        return make['Header'](stamp, child)

    has_photo = any(key in row for key in (*IMAGES, 'cameraToWorld'))
    if has_photo:
        optical = sensor(CAMERA_FRAME, *optical_pose(row))
    if 'groundLidar' in row:
        height = base.mount_height(row['groundLidar']['originHeightM'])
        ground = sensor(GROUND_FRAME, [0., 0., height], [0., 0., 0., 1.])
    yield from ordinary.items()
    if 'groundLidar' in row:
        yield CLOUD, ground_points(row['groundLidar'], ground, make)
    if has_photo:
        yield from images(archive, row, optical, make, k)


def checksum(previous, stamp, payload):
    """Detect accidental write/read differences including order within a topic."""
    return crc32(payload, crc32(stamp.to_bytes(8, 'little'), previous))


def check_bag(stage, store, counts, checksums):
    from rosbags.rosbag2 import Reader
    totals = dict.fromkeys(TOPICS, 0)
    sums = dict.fromkeys(TOPICS, 0)
    with Reader(stage) as reader:
        for connection, stamp, payload in reader.messages():
            topic = connection.topic
            if TOPICS.get(topic) != connection.msgtype:
                raise RuntimeError(f'unexpected type for {topic}')
            msg = store.deserialize_cdr(payload, connection.msgtype)
            stamped = msg.transforms if topic == '/tf' else ([] if topic == '/action' else [msg])
            for item in stamped:
                ts = item.header.stamp
                if ts.sec * base.NS + ts.nanosec != stamp:
                    raise RuntimeError(f'header timestamp mismatch on {topic}')
            sums[topic] = checksum(sums[topic], stamp, payload)
            totals[topic] += 1
    if sums != checksums or totals != counts:
        raise RuntimeError('bag readback mismatch')


def convert(source, destination, scene=None, cx=None, cz=None, verify=False):
    from rosbags.rosbag2 import Writer
    from rosbags.typesys import Stores, get_typestore
    destination = Path(destination)
    if destination.exists() or destination.is_symlink():
        raise FileExistsError(f'output exists: {destination}')
    cx, cz, expected = origin(scene, cx, cz)
    store = get_typestore(Stores.ROS2_HUMBLE)
    make = {key.split('/')[-1]: typ for key, typ in store.types.items()
            if key.split('/')[0] in ('builtin_interfaces', 'std_msgs', 'sensor_msgs',
                                     'geometry_msgs', 'tf2_msgs', 'nav_msgs')}
    counts = dict.fromkeys(TOPICS, 0)
    checksums = dict.fromkeys(TOPICS, 0)
    destination.parent.mkdir(parents=True, exist_ok=True)
    with ZipFile(source) as archive, tempfile.TemporaryDirectory(dir=destination.parent) as work:
        if len(set(archive.namelist())) != len(archive.namelist()):
            raise ValueError('ambiguous duplicate members in archive')
        with member(archive, 'metadata.json', 2 * MIB) as file:
            metadata = json.load(file)
        k = camera_model(metadata)
        log = Path(work) / 'run.jsonl'
        with member(archive, 'run.jsonl', 256 * MIB) as data, log.open('wb') as out:
            shutil.copyfileobj(data, out)
        stage = Path(work) / 'bag'
        with Writer(stage, version=8) as writer:
            topics = {}
            rows = zip(base.samples(log, expected), raw_rows(log), strict=True)
            for i, ((frame, interval), row) in enumerate(rows, start=1):
                try:
                    if round(float(row['t']) * base.NS) != frame[0]:
                        raise ValueError('frame timestamp does not match')
                    for topic, msg in extended(archive, row, frame, interval, make, cx, cz, k):
                        if topic not in topics:
                            topics[topic] = writer.add_connection(topic, TOPICS[topic], typestore=store)
                        payload = store.serialize_cdr(msg, TOPICS[topic])
                        if verify:
                            checksums[topic] = checksum(checksums[topic], frame[0], payload)
                        writer.write(topics[topic], frame[0], payload)
                        counts[topic] += 1
                except (KeyError, OSError, TypeError, ValueError, OverflowError) as exc:
                    raise ValueError(f'frame {i} at t={row["t"]}: {exc}') from exc
        if counts['/odom'] != metadata.get('frames', counts['/odom']):
            raise ValueError('metadata frame count mismatch')
        if counts[INFO] != metadata.get('photos', counts[INFO]):
            raise ValueError('metadata photo count mismatch')
        if not (stage / 'metadata.yaml').is_file() or not any(stage.glob('*.db3')):
            raise RuntimeError('incomplete bag')
        if verify:
            check_bag(stage, store, counts, checksums)
        extra = {'metadata': metadata, 'centre': {'cx': cx, 'cz': cz},
                 'ground_labels': LABELS, 'messages': counts}
        if counts[base.JOINT_TOPIC]:
            extra['joints'] = {'source': 'display-kinematics', 'unit': 'rad',
                               'velocity': False, 'effort': False}
        (stage / 'roam_sensors.json').write_text(
            json.dumps(extra, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
        if destination.exists() or destination.is_symlink():
            raise FileExistsError(f'output exists: {destination}')
        stage.rename(destination)
    return counts


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source', type=Path, help='ROAM_dataset.zip or ROAM_frame.zip')
    parser.add_argument('destination', type=Path, help='new output directory')
    parser.add_argument('--scene', type=Path, help='crop scene.json for the odometry origin')
    parser.add_argument('--cx', type=float, help='eastward origin in simulator metres')
    parser.add_argument('--cz', type=float, help='southward origin in simulator metres')
    parser.add_argument('--verify', action='store_true',
                        help='read back CDR, timestamps and counts before finalizing')
    args = parser.parse_args()
    try:
        counts = convert(**vars(args))
    except ImportError as exc:
        sys.exit(f'{exc}. Install rosbags==0.11.11 and Pillow in the converter environment.')
    except (BadZipFile, KeyError, TypeError, ValueError, OSError, RuntimeError, OverflowError) as exc:
        sys.exit(str(exc))
    print(f"{counts['/odom']} poses, {counts[INFO]} camera sets, {counts[CLOUD]} clouds, "
          f"{counts[base.JOINT_TOPIC]} joint states, {sum(counts.values())} messages -> {args.destination}" +
          (' (readback verified)' if args.verify else ''))


if __name__ == '__main__':
    main()
