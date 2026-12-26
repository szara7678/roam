"""Test the converter with rosbags installed. Set ROAM_ENGINE=native to check ROS 2."""
from collections import Counter
import json
import math
import os
from pathlib import Path
import tempfile
import unittest

from rosbags.rosbag2 import Reader
from rosbags.typesys import Stores, get_typestore
from convert import convert, TOPICS

ENGINE = os.environ.get('ROAM_ENGINE','rosbags')


class TestBag(unittest.TestCase):
    def setUp(self):
        t=tempfile.TemporaryDirectory()
        self.addCleanup(t.cleanup)
        self.base=Path(t.name)
        self.source=self.base/'trace.jsonl'
        self.bag=self.base/'result'
        self.scene=self.base/'scene.json'
        self.scene.write_text(json.dumps({'frame':{'cx':10,'cz':-4},'name':'seoul'}))
        self.frame={'t':2.0,'scene':'seoul','x':12.5,'y':.2,'z':-8,'yaw':0.0,'speed':1.4,
                    'omega':-.2,'scan':[1.25]+[30]*119,'action':[1.8,.35]}
        self.write_rows(self.frame,dict(self.frame,t=2.1,yaw=math.pi/2),dict(self.frame,t=2.21))

    def write_rows(self,*rows):
        self.source.write_text('\n'+json.dumps({'format':'roam'})+'\n\n'+'\n'.join(map(json.dumps,rows)))

    def test_roundtrip(self):
        count,engine=convert(self.source,self.bag,engine=ENGINE,scene=self.scene)
        self.assertEqual(count,3)
        self.assertEqual(engine,ENGINE)
        store=get_typestore(Stores.ROS2_HUMBLE)
        topics=Counter()
        with Reader(self.bag) as reader:
            for connection,ns,raw in reader.messages():
                key=connection.topic
                topics[key]+=1
                self.assertEqual(connection.msgtype,TOPICS[key])
                self.assertIn(ns,[2000000000,2100000000,2210000000])
                msg=store.deserialize_cdr(raw,connection.msgtype)
                if key=='/scan':
                    self.assertEqual(msg.header.frame_id,'laser')
                    self.assertEqual(msg.header.stamp.sec*10**9+msg.header.stamp.nanosec,ns)
                    self.assertEqual(len(msg.ranges),120)
                    self.assertEqual(msg.ranges[0],1.25)
                    self.assertTrue(math.isinf(msg.ranges[1]))
                    self.assertAlmostEqual(msg.angle_increment,math.tau/120)
                    self.assertAlmostEqual(msg.angle_max,math.radians(357),places=6)
                    self.assertAlmostEqual(msg.scan_time,.1 if ns==2000000000 else .11)
                elif key=='/odom':
                    p=msg.pose.pose.position
                    self.assertEqual((p.x,p.y,p.z),(2.5,4.0,.2))
                    self.assertEqual(msg.header.frame_id,'odom')
                    self.assertEqual(msg.child_frame_id,'base_link')
                    self.assertAlmostEqual(msg.pose.pose.orientation.z,
                                           1.0 if ns==2100000000 else math.sqrt(.5))
                    self.assertEqual(msg.twist.twist.linear.x,1.4)
                    self.assertEqual(msg.twist.twist.angular.z,-.2)
                elif key=='/tf':
                    base,laser=msg.transforms
                    self.assertEqual(base.child_frame_id,laser.header.frame_id)
                    self.assertEqual(laser.child_frame_id,'laser')
                    self.assertEqual(laser.transform.translation.z,.42)
                elif key=='/action':
                    self.assertEqual((msg.linear.x,msg.angular.z),(1.8,.35))
        self.assertEqual(topics,{topic:3 for topic in TOPICS})
        with self.assertRaises(FileExistsError):
            convert(self.source,self.bag,engine=ENGINE)

    def test_reject_partial_and_invalid(self):
        for fail in [dict(t=2.0),dict(t=3,scan=[3]*19),dict(t=3,scene='factory'),
                     dict(t=3,scan=[-1]*120),dict(t=3,yaw=float('nan'))]:
            self.write_rows(self.frame,dict(self.frame,**fail))
            with self.assertRaises(ValueError):
                convert(self.source,self.bag,engine=ENGINE,scene=self.scene)
            self.assertFalse(self.bag.exists())

    def test_manual_centre(self):
        self.assertEqual(convert(self.source,self.bag,cx=10,cz=-4,engine=ENGINE),(3,ENGINE))


if __name__=='__main__':
    unittest.main()
