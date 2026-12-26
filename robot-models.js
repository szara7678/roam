// LOD meshes and link transforms derived from the manufacturers' descriptions.
// See robot_lab/README.md and NOTICES.txt for reproducible sources and licensing.
import * as T from 'three';
import { unzlibSync } from 'fflate';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { fleet } from './fleet.js';
import { descriptions, makeJoints } from './joints.js';

// STL does not store materials. Distinguish board levels, pillars and tyres
// by their measured millimetre offsets within each URDF visual mesh.
const greys = [0x292f39, 0xa0aab2, 0x327368, 0x24435a, 0x646e7a, 0x222830, 0x151a1e].map(
  (x) => new T.Color(x),
);
// Millimetre coordinates are local to each original mesh. The chassis,
// cameras, trim and safety flag share one STL in the AntBot description.
const shell = new T.Color(0xe4eaed),
  glass = new T.Color(0x152330),
  rubber = new T.Color(0x20242a),
  metal = new T.Color(0x717d87),
  runningLight = new T.Color(0xaff0fb),
  reflector = new T.Color(0xcb513b),
  flag = new T.Color(0xf35826);
function surface(name, x, y, z, raw) {
  if (name === 'base_link') {
    if (z > 1070) return flag;
    if (z > 664) return metal;
    if (z > 616) return x > 170 && z > 635 ? glass : greys[1];
    if (z < 85) return rubber;
    if (z < 229) {
      if (x < -330 && z > 194) return reflector;
      if (x > 336 && z > 195) return runningLight;
      return greys[0];
    }
    if (z > 437 && z < 517 && (x > 317 || Math.abs(y) > 251)) return glass;
    if (z > 528 && z < 545) return greys[4];
    return shell;
  }
  if (name === 'wheel_link_r') {
    const d = Math.hypot(x, z);
    return d > 76 ? rubber : d > 68 || d < 35 ? greys[4] : greys[0];
  }
  if (name === 'head_link') {
    if (z < 316) return rubber;
    if (x > 6 && z > 336 && z < 480) return glass;
    return raw;
  }
  if (name === 'logo_link') return greys[1];
  if (name.endsWith('_rubber_hand') || name.endsWith('_ankle_roll_link')) return rubber;
  if (name.endsWith('_ankle_pitch_link') || /^waist_.*_rev_1_0$/.test(name)) return metal;
  if (name === 'burger_base' || name === 'waffle_pi_base') {
    const levels = name === 'burger_base' ? [0, 37.5, 85, 132.5] : [0, 37.5, 82.5];
    if (levels.some((a) => z > a - 0.45 && z < a + 9.45)) return greys[0];
    if ((z > 55 && z < 60) || (z > 103 && z < 107)) return greys[2];
    if (z > 103 || Math.abs(x) > 51 || Math.abs(y) > 51) return greys[1];
    return greys[3];
  }
  if (name === 'lds') return z > -3.5 ? greys[5] : z > -13 ? greys[6] : greys[0];
  if (name.endsWith('_tire')) {
    const r = Math.hypot(x, z);
    return r < 6 ? greys[4] : r < 23 ? greys[5] : greys[6];
  }
  return raw;
}
function geometry(parts, tint, name) {
  const meshes = parts.map(([n, rgba, encoded, unit = 0.00001]) => {
    const u = unzlibSync(Uint8Array.from(atob(encoded), (c) => c.charCodeAt(0)));
    const pos = Float32Array.from(new Int16Array(u.buffer, u.byteOffset, n * 3), (v) => v * unit);
    const index = new Uint16Array(u.buffer, u.byteOffset + n * 6, u.length / 2 - n * 3);
    const g = new T.BufferGeometry();
    g.setIndex(new T.BufferAttribute(index, 1));
    g.setAttribute('position', new T.BufferAttribute(pos, 3));
    const [r, b, c] = rgba || tint,
      color = new T.Color().setRGB(r / 255, b / 255, c / 255, T.SRGBColorSpace);
    const colors = new Float32Array(n * 3);
    for (let i = 0; i < n; i++)
      surface(name, pos[3 * i] * 1000, pos[3 * i + 1] * 1000, pos[3 * i + 2] * 1000, color).toArray(
        colors,
        i * 3,
      );
    g.setAttribute('color', new T.BufferAttribute(colors, 3));
    // The shell shares corners with the lamps. Colour a whole face at
    // its centre so red, glass and rubber don't bleed across the cargo box.
    if (name === 'base_link') {
      const skin = g.toNonIndexed(), {position:p,color:c} = skin.attributes;
      for (let i=0; i<p.count; i+=3) {
        const mid = (axis) => (p.array[i*3+axis]+p.array[i*3+3+axis]+p.array[i*3+6+axis])*1000/3;
        const tint = surface(name,mid(0),mid(1),mid(2),color);
        for(let j=0;j<3;j++) c.setXYZ(i+j,tint.r,tint.g,tint.b);
      }
      g.dispose();
      return skin;
    }
    return g;
  });
  const merged = meshes.length > 1 ? mergeGeometries(meshes) : meshes[0];
  if (meshes.length > 1) for (const part of meshes) part.dispose();
  merged.computeVertexNormals();
  merged.computeBoundingBox();
  return merged;
}

export function robotModel(id) {
  const spec = descriptions[id],
    root = new T.Group(),
    frame = new T.Group(),
    rig = [],
    moving = [];
  const loaded = new Map(),
    material = new T.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.54,
      metalness: 0.16,
      side: T.DoubleSide,
      flatShading: true,
    });
  // x forward / y left / z up -> -Z forward / -X left / +Y up
  frame.quaternion.setFromRotationMatrix(
    new T.Matrix4().makeBasis(new T.Vector3(0, 0, -1), new T.Vector3(-1, 0, 0), new T.Vector3(0, 1, 0)),
  );
  root.add(frame);
  if (id === 'antbot') {
    // Visual trim on top of the simplified STL, metres in the URDF base frame.
    const trim = (x,y,z,w,d,h,color) => {
      const part = new T.BoxGeometry(w,d,h);
      const c = new T.Color(color), rgb = new Float32Array(part.attributes.position.count * 3);
      for(let i=0;i<rgb.length;i+=3) c.toArray(rgb,i);
      part.setAttribute('color',new T.BufferAttribute(rgb,3));
      const bar = new T.Mesh(part, material);
      bar.position.set(x,y,z);
      bar.castShadow=bar.receiveShadow=true;
      frame.add(bar);
      loaded.set('trim'+loaded.size,part);
    };
    trim(-.383,0,.545,.012,.45,.045,0x252b32);
    trim(-.383,0,.335,.012,.47,.012,0x51545a);
    trim(-.385,0,.47,.008,.124,.022,0x39434a);
    for(const side of [-1,1]){
      trim(-.39,side*.158,.547,.005,.118,.013,0xd93426);
      trim(-.391,side*.154,.55,.005,.081,.004,0xff9682);
      trim(-.386,side*.183,.319,.007,.081,.013,0xb52b21);
    }
  }
  for (const link of spec.links) {
    const node = new T.Group();
    node.name = link.name;
    if (link.p) node.position.fromArray(link.p);
    if (link.q) node.quaternion.fromArray(link.q);
    if (link.axis)
      moving.push({
        link,
        node,
        axis: new T.Vector3(...link.axis).normalize(),
        base: node.quaternion.clone(),
      });
    (link.parent < 0 ? frame : rig[link.parent]).add(node);
    rig.push(node);
    for (const [name, p, q, tint] of link.meshes) {
      const key = name + ':' + tint.join(',');
      if (!loaded.has(key)) loaded.set(key, geometry(spec.assets[name], tint, name));
      const mesh = new T.Mesh(loaded.get(key), material);
      mesh.position.fromArray(p);
      mesh.quaternion.fromArray(q);
      mesh.castShadow = mesh.receiveShadow = true;
      node.add(mesh);
    }
  }
  const tmp = new T.Quaternion(),
    fallback = makeJoints(id);
  function apply(angles) {
    for (const { link, node, axis, base } of moving) {
      let a = Number.isFinite(angles[link.joint]) ? angles[link.joint] : link.home || 0;
      if (link.limits) a = T.MathUtils.clamp(a, ...link.limits);
      node.quaternion.copy(base).multiply(tmp.setFromAxisAngle(axis, a));
    }
  }
  let previous = 0;
  root.userData.animate = (time, v = 0, w = 0, angles) => {
    const dt = Math.max(0, Math.min(0.5, time - previous));
    previous = time;
    if (!angles) fallback.advance(v * dt, w * dt, dt);
    apply(angles || fallback.angles);
  };
  root.name = fleet[id].name;
  root.userData.dispose = () => {
    for (const mesh of loaded.values()) mesh.dispose();
    material.dispose();
  };
  root.userData.applyPose = apply;
  apply(fallback.angles);
  return root;
}
