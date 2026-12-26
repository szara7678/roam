#!/usr/bin/env python3
"""Convert one ROAM JSONL recording to a ROS 2 SQLite3 bag, without publishing."""
import argparse
from contextlib import contextmanager
from importlib.util import find_spec
import json
import math
from pathlib import Path
import re
import sys
import tempfile

JOINT_TOPIC = '/joint_states'
TOPICS = {
    '/tf': 'tf2_msgs/msg/TFMessage',
    '/odom': 'nav_msgs/msg/Odometry',
    '/scan': 'sensor_msgs/msg/LaserScan',
    '/action': 'geometry_msgs/msg/Twist',
    JOINT_TOPIC: 'sensor_msgs/msg/JointState',
}
NS = 1_000_000_000
BEAMS = 120
MAX_RANGE = 30.0
LASER_Z = 0.42


def mount_height(value):
    """Height above base_link in simulated metres, never ground elevation."""
    if isinstance(value, bool) or not isinstance(value, (int, float)) or not 0 < value < 20:
        raise ValueError('invalid scan height')
    return float(value)


def joint_positions(row):
    """Optional display kinematics. Preserve original joint names, order and radians."""
    if 'jointPositionRad' not in row:
        return None
    values = row['jointPositionRad']
    if not isinstance(values, dict) or not values:
        raise ValueError('jointPositionRad must be a nonempty object')
    if row.get('jointSource', 'display-kinematics') != 'display-kinematics':
        raise ValueError('unsupported jointSource')
    if row.get('modelFormat', 'URDF') not in ('URDF', 'MJCF'):
        raise ValueError('unsupported modelFormat')
    for name, angle in values.items():
        if not isinstance(name, str) or not re.fullmatch(r'[A-Za-z_][A-Za-z0-9_.:-]*', name):
            raise ValueError(f'invalid joint name {name!r}')
        if type(angle) not in (float, int) or not math.isfinite(angle):
            raise ValueError(f'invalid joint angle for {name!r}')
    return values


def frames(filename, expected_scene=None):
    """Accept header/summary records and blank lines. Reject corrupt sensor frames."""
    last = -1
    with Path(filename).open(encoding='utf-8-sig') as stream:
        for i, line in enumerate(stream, start=1):
            if not line.strip() or line.lstrip().startswith('#'):
                continue
            try:
                row = json.loads(line)
                if not isinstance(row, dict) or not {'t','x','z','scan'}.issubset(row):
                    continue
                if expected_scene and row.get('scene') and row['scene'] != expected_scene:
                    raise ValueError(f'wrong scene for this crop, expected {expected_scene}')
                vals = [float(row[k]) for k in ('t','x','y','z','yaw','speed','omega')]
                scan = [float(r) for r in row['scan']]
                cmd = [float(v) for v in row['action']]
                if len(scan) != BEAMS or len(cmd) != 2:
                    raise ValueError('expected 120 ranges and 2 action components')
                if not all(map(math.isfinite, vals + scan + cmd)):
                    raise ValueError('non-finite frame data')
                if any(r < 0 or r > MAX_RANGE for r in scan):
                    raise ValueError('range outside [0,30] m')
                ns = round(vals[0] * NS)
                if not (0 <= ns < (1 << 31) * NS and ns > last):
                    raise ValueError('timestamps must be nonnegative and strictly increasing')
                last = ns
                # Older recordings predate per-robot horizontal laser mounts.
                height = mount_height(row.get('laserHeightM', LASER_Z))
                frame = ns, vals[1:], cmd, scan, height
                joints = joint_positions(row)
                yield frame if joints is None else (*frame, joints)
            except (KeyError, TypeError, ValueError, OverflowError) as exc:
                raise ValueError(f'{filename}, line {i}: {exc}') from exc


def samples(filename, expected_scene=None):
    # A scan samples all rays simultaneously. Use actual sample separation for scan_time.
    it = frames(filename, expected_scene)
    frame = next(it, None)
    if frame is None:
        raise ValueError('no sensor frames in input')
    interval = 0.0
    for following in it:
        interval = (following[0] - frame[0]) / NS
        yield frame, interval
        frame = following
    yield frame, interval


def messages(frame, interval, cx, cz, classes, portable=False):
    ns, (x, y, z, yaw, v, omega), cmd, scan, *extras = frame
    height = extras[0] if extras else LASER_Z
    joints = extras[1] if len(extras) > 1 else None

    def make(msg_type, **kwargs):
        return classes[msg_type](**kwargs)

    def array(values, dtype):
        if portable:
            import numpy as np
            return np.asarray(values, dtype=dtype)
        return values

    def vector(x=0.0, y=0.0, z=0.0):
        return make('Vector3', x=x, y=y, z=z)

    def orientation(angle):
        return make('Quaternion', x=0.0, y=0.0, z=math.sin(angle/2), w=math.cos(angle/2))

    def motion(v, w):
        return make('Twist', linear=vector(x=v), angular=vector(z=w))

    def header(name):
        stamp = make('Time', sec=ns//NS, nanosec=ns%NS)
        return make('Header', stamp=stamp, frame_id=name)

    def transform(parent, child, translation, orientation):
        tf = make('Transform', translation=translation, rotation=orientation)
        return make('TransformStamped', header=header(parent), child_frame_id=child, transform=tf)

    east, north, up = x-cx, cz-z, y
    q = orientation(math.pi/2 + yaw)
    base = transform('odom', 'base_link', vector(east,north,up), q)
    laser = transform('base_link', 'laser', vector(z=height), orientation(0.0))
    yield '/tf', make('TFMessage', transforms=[base,laser])
    pose = make('Pose', position=make('Point', x=east,y=north,z=up), orientation=q)
    covariance = array([0.0]*36,'float64')
    yield '/odom', make('Odometry', header=header('odom'), child_frame_id='base_link',
                        pose=make('PoseWithCovariance', pose=pose, covariance=covariance),
                        twist=make('TwistWithCovariance', twist=motion(v,omega), covariance=covariance))
    step = math.tau / BEAMS
    # In the game MAX_RANGE means no hit. Encoding it as +inf avoids a false 30 m wall.
    ranges = [r if r < MAX_RANGE else math.inf for r in scan]
    yield '/scan', make('LaserScan', header=header('laser'), angle_min=0.0,
                        angle_max=step*(BEAMS-1), angle_increment=step, time_increment=0.0,
                        scan_time=interval, range_min=0.0, range_max=MAX_RANGE,
                        ranges=array(ranges,'float32'), intensities=array([],'float32'))
    # Keep recorded actions separate from real actuator command topics.
    yield '/action', motion(*cmd)
    if joints is not None:
        # The position vector follows the same insertion order as the names.
        # Neither velocity nor effort is measured in the visualization.
        yield JOINT_TOPIC, make('JointState', header=header(''), name=list(joints),
                                position=array([float(v) for v in joints.values()], 'float64'),
                                velocity=array([], 'float64'), effort=array([], 'float64'))


@contextmanager
def native_writer(destination):
    import rosbag2_py
    from rclpy.serialization import serialize_message
    from builtin_interfaces.msg import Time
    from std_msgs.msg import Header
    from sensor_msgs.msg import JointState, LaserScan
    from nav_msgs.msg import Odometry
    from tf2_msgs.msg import TFMessage
    from geometry_msgs.msg import (Vector3, Point, Quaternion, Transform, TransformStamped, Twist,
                                   Pose, PoseWithCovariance, TwistWithCovariance)
    classes = {cls.__name__: cls for cls in (Time, Header, JointState, LaserScan, Odometry, TFMessage,
               Vector3, Point, Quaternion, Transform, TransformStamped, Twist, Pose,
               PoseWithCovariance, TwistWithCovariance)}
    bag = rosbag2_py.SequentialWriter()
    bag.open(rosbag2_py.StorageOptions(uri=str(destination),storage_id='sqlite3'),
             rosbag2_py.ConverterOptions('cdr','cdr'))
    try:
        registered = set()

        def register(topic):
            tid, typ = len(registered) + 1, TOPICS[topic]
            opts = dict(name=topic, type=typ, serialization_format='cdr')
            try:  # Jazzy and newer
                meta = rosbag2_py.TopicMetadata(id=tid, **opts)
            except TypeError:  # Humble
                meta = rosbag2_py.TopicMetadata(**opts)
            bag.create_topic(meta)
            registered.add(topic)

        def write(topic, ns, msg):
            if topic not in registered:
                register(topic)
            bag.write(topic, serialize_message(msg), ns)

        yield classes, write
    finally:
        if hasattr(bag,'close'):
            bag.close()
        del bag  # Humble flushes metadata on destruction.


@contextmanager
def portable_writer(destination):
    from rosbags.rosbag2 import Writer
    from rosbags.typesys import Stores, get_typestore
    store = get_typestore(Stores.ROS2_HUMBLE)
    classes = {k.split('/')[-1]: v for k,v in store.types.items()
               if k.split('/')[0] in ('geometry_msgs','builtin_interfaces','std_msgs',
                                        'sensor_msgs','tf2_msgs','nav_msgs')}
    with Writer(destination, version=8) as bag:
        connections = {}

        def write(topic, ns, msg):
            if topic not in connections:
                connections[topic] = bag.add_connection(topic, TOPICS[topic], typestore=store)
            bag.write(connections[topic], ns, store.serialize_cdr(msg, TOPICS[topic]))

        yield classes, write


def convert(source, destination, cx=None, cz=None, engine='auto', scene=None):
    destination = Path(destination)
    if destination.exists():
        raise FileExistsError(f'output exists: {destination}')
    expected_scene = None
    if scene is not None:
        if cx is not None or cz is not None:
            raise ValueError('choose --scene or --cx and --cz')
        try:
            info = json.loads(Path(scene).read_text(encoding='utf-8-sig'))
            cx, cz = float(info['frame']['cx']), float(info['frame']['cz'])
            if info.get('name') in {'seoul','factory'}:
                expected_scene = info['name']
        except (KeyError, ValueError, TypeError) as exc:
            raise ValueError('scene.json must provide frame.cx and frame.cz') from exc
    cx = 0.0 if cx is None else cx
    cz = 0.0 if cz is None else cz
    if not math.isfinite(cx) or not math.isfinite(cz):
        raise ValueError('centre coordinates must be finite')
    if engine == 'auto':
        engine = 'native' if find_spec('rosbag2_py') else 'rosbags'
    writer = native_writer if engine == 'native' else portable_writer
    # Write to a new sibling directory and only publish a complete recording.
    destination.parent.mkdir(parents=True,exist_ok=True)
    with tempfile.TemporaryDirectory(dir=destination.parent) as work:
        stage = Path(work)/destination.name
        with writer(stage) as (classes, write):
            for count,(frame,interval) in enumerate(samples(source,expected_scene),start=1):
                for topic, msg in messages(frame,interval,cx,cz,classes,engine=='rosbags'):
                    write(topic,frame[0],msg)
        if not (stage/'metadata.yaml').is_file() or not any(stage.glob('*.db3')):
            raise RuntimeError('writer did not finish the SQLite3 bag')
        stage.rename(destination)
    return count, engine


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source',type=Path,help='JSONL recording (one run)')
    parser.add_argument('destination',type=Path,help='new bag directory')
    parser.add_argument('--scene',type=Path,help='read crop centre from exported scene.json')
    parser.add_argument('--cx',type=float,default=None,help='crop centre x in scene metres')
    parser.add_argument('--cz',type=float,default=None,help='crop centre z in scene metres')
    parser.add_argument('--engine',choices=('auto','native','rosbags'),default='auto')
    args=parser.parse_args()
    try:
        count,engine = convert(**vars(args))
    except ImportError as exc:
        sys.exit(f'{exc}. Source ROS 2 or install rosbags==0.11.11 and pass --engine rosbags')
    except (OSError, ValueError, RuntimeError) as exc:
        sys.exit(str(exc))
    print(f'{count} frames ({engine}) -> {args.destination}')


if __name__=='__main__':
    main()
