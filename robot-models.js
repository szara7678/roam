// Original visual approximations. SI dimensions, +Y is up, -Z is the front.
// Merge rigid parts per link so the desktop and software cameras see one rig.
import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { fleet } from './fleet.js';
const black = 0x20242b,
  rubber = 0x1b1d20,
  steel = 0xa4acb8,
  graphite = 0x414652,
  warm = 0xe7e6de,
  bolt = 0xc6cfd3,
  scarlet = 0xa32b36;
export function robotModel(id) {
  const spec = fleet[id],
    root = new T.Group(),
    groups = new Map(),
    wheels = [],
    limbs = [];
  const link = (parent, x, y, z) => {
    const g = new T.Group();
    g.position.set(x, y, z);
    parent.add(g);
    return g;
  };
  function part(g, mesh, c, x, y, z, rx = 0, ry = 0, rz = 0) {
    mesh.rotateX(rx);
    mesh.rotateY(ry);
    mesh.rotateZ(rz);
    mesh.translate(x, y, z);
    const q = mesh.index ? mesh.toNonIndexed() : mesh;
    if (q !== mesh) mesh.dispose();
    const color = new T.Color(c),
      v = new Float32Array(q.attributes.position.count * 3);
    for (let i = 0; i < v.length; i += 3) color.toArray(v, i);
    q.setAttribute('color', new T.BufferAttribute(v, 3));
    if (!groups.has(g)) groups.set(g, []);
    groups.get(g).push(q);
  }
  const box = (g, c, x, y, z, w, h, d, r = 0, rot = 0) =>
    part(g, r ? new RoundedBoxGeometry(w, h, d, 1, r) : new T.BoxGeometry(w, h, d), c, x, y, z, rot);
  const drum = (g, c, x, y, z, r, d, axis = 'y', n = 14) =>
    part(
      g,
      new T.CylinderGeometry(r, r, d, n),
      c,
      x,
      y,
      z,
      axis === 'z' ? Math.PI / 2 : 0,
      0,
      axis === 'x' ? Math.PI / 2 : 0,
    );
  function wheel(x, z, rad, w, treads) {
    const g = link(root, x, rad, z),
      sign = Math.sign(x);
    wheels.push({ g, x, rad });
    drum(g, rubber, 0, 0, 0, rad * 0.95, w, 'x', 28);
    for (let j = 0; j < treads; j++) {
      let a = (j * 2 * Math.PI) / treads;
      box(
        g,
        j % 3 === 0 ? 0x292c31 : 0x24272c,
        0,
        Math.cos(a) * rad * 0.953,
        Math.sin(a) * rad * 0.953,
        w * 1.02,
        rad * 0.094,
        (rad * 3.6) / treads,
        0,
        a,
      );
    }
    for (const [c, r, delta] of [
      [graphite, 0.69, 0.001],
      [black, 0.57, 0.002],
      [steel, 0.23, 0.003],
      [rubber, 0.14, 0.004],
    ])
      drum(g, c, sign * (w / 2 + delta), 0, 0, r * rad, 0.002, 'x', 20);
    for (let j = 0; j < 6; j++) {
      let a = (j * Math.PI) / 3;
      drum(
        g,
        steel,
        sign * (w / 2 + 0.003),
        Math.cos(a) * 0.42 * rad,
        Math.sin(a) * 0.42 * rad,
        rad * 0.049,
        0.002,
        'x',
        6,
      );
    }
  }
  function plate(y, w, d, c, n, m) {
    box(root, c, 0, y, 0, w, 0.006, d, 0.002);
    for (let i = 0; i < n; i++)
      for (let j = 0; j < m; j++) {
        const x = w * ((i + 0.55) / n - 0.5),
          z = d * ((j + 0.55) / m - 0.5);
        drum(
          root,
          c === warm ? graphite : 0x10131a,
          x,
          y + 0.003,
          z,
          c === warm ? 0.0036 : 0.004,
          0.0007,
          'y',
          7,
        );
      }
  }
  if (id === 'leo') {
    box(root, graphite, 0, 0.139, 0, 0.169, 0.077, 0.268, 0.019);
    box(root, warm, 0, 0.181, 0, 0.185, 0.072, 0.292, 0.019);
    plate(0.216, 0.183, 0.299, warm, 8, 13);
    for (const s of [-1, 1]) {
      const x = s * 0.179;
      box(root, graphite, x, 0.155, 0, 0.046, 0.023, 0.319, 0.004);
      for (const i of [-1, 1]) {
        box(root, black, x + i * 0.015, 0.172, 0, 0.011, 0.015, 0.318, 0.003);
        drum(root, steel, s * 0.119, 0.148, i * 0.06, 0.013, 0.076, 'x');
        const z = i * 0.144;
        box(root, black, x, 0.12, z, 0.022, 0.082, 0.029, 0.005, -i * 0.3);
        drum(root, steel, x * 0.77, 0.069, z, 0.03, 0.067, 'x');
        wheel(s * 0.186, z, 0.068, 0.068, 24);
        drum(root, bolt, x, 0.181, z, 0.004, 0.003, 'y', 6);
      }
      for (const z of [-0.125, 0.122]) drum(root, black, s * 0.07, 0.222, z, 0.004, 0.003);
      box(root, 0xb43a31, 0.051 * s, 0.18, 0.147, 0.027, 0.011, 0.003);
    }
    drum(root, black, -0.058, 0.262, 0.045, 0.003, 0.086);
    drum(root, black, -0.058, 0.224, 0.045, 0.008, 0.012);
    box(root, black, 0, 0.162, -0.144, 0.062, 0.05, 0.015, 0.005);
    drum(root, 0x1c3750, 0, 0.162, -0.155, 0.016, 0.01, 'z');
    box(root, 0x22262e, 0, 0.182, 0.146, 0.056, 0.032, 0.009, 0.004);
    for (let i = 0; i < 3; i++)
      drum(root, [0x56dfaa, 0xff9b38, 0x92e8ff][i], 0.011 * (i - 1), 0.182, 0.152, 0.003, 0.004, 'z');
  } else if (id !== 'toddler') {
    const b = id === 'burger',
      w = b ? 0.139 : 0.273,
      d = b ? 0.138 : 0.281,
      top = b ? 0.145 : 0.094;
    for (const i of [-1, 1]) {
      wheel((b ? 0.08 : 0.1435) * i, 0, 0.033, 0.016, 24);
      box(root, graphite, (w / 2 - 0.026) * i, 0.034, 0, 0.043, 0.043, 0.059, 0.004);
      for (const j of [-1, 1]) {
        drum(root, bolt, (w / 2 - 0.011) * i, (top + 0.012) / 2, (d / 2 - 0.014) * j, 0.003, top - 0.006);
        drum(root, steel, (w / 2 - 0.011) * i, top + 0.004, (d / 2 - 0.014) * j, 0.004, 0.004, 'y', 6);
      }
    }
    for (const y of b ? [0.014, 0.057, 0.101, top] : [0.016, top])
      plate(y, w, d, 0x343740, b ? 6 : 11, b ? 6 : 11);
    box(root, 0x284539, 0, top - 0.024, 0.012, 0.086, 0.008, 0.06);
    box(root, 0x233349, 0, top - 0.04, -0.032, 0.052, 0.023, 0.049, 0.003);
    for (let i = 0; i < 4; i++) box(root, bolt, (i - 1.5) * 0.017, top - 0.017, 0.044, 0.012, 0.012, 0.016);
    drum(root, graphite, 0, top + 0.013, 0.012, 0.036, 0.019, 'y', 24);
    drum(root, 0x0e161c, 0, top + 0.025, 0.012, 0.031, 0.013, 'y', 24);
    drum(root, 0x393d43, 0, top + 0.038, 0.012, 0.034, 0.014, 'y', 24);
    drum(root, steel, 0, top + 0.045, 0.012, 0.008, 0.001);
    box(root, black, 0, 0.06, -d / 2, 0.031, 0.027, 0.009);
    if (!b) drum(root, 0x335774, 0, 0.06, -d / 2 - 0.006, 0.009, 0.008, 'z');
  } else {
    // Revolute visual links. Motion follows travelled phase, not motor torques.
    const torso = link(root, 0, 0.272, 0);
    box(torso, black, 0, 0.018, 0, 0.127, 0.055, 0.088, 0.011);
    box(torso, scarlet, 0, 0.115, 0, 0.143, 0.146, 0.101, 0.012);
    box(torso, black, 0, 0.116, -0.05, 0.127, 0.106, 0.019, 0.009);
    box(torso, graphite, 0, 0.114, 0.054, 0.115, 0.122, 0.037, 0.009);
    for (let i = -3; i <= 3; i++) box(torso, black, i * 0.012, 0.127, 0.074, 0.007, 0.066, 0.005);
    for (const x of [-0.045, 0.045])
      for (const y of [0.064, 0.166]) drum(torso, bolt, x, y, 0.074, 0.003, 0.005, 'z');
    drum(torso, graphite, 0, 0.201, 0, 0.035, 0.039);
    box(torso, black, 0, 0.244, 0, 0.142, 0.088, 0.092, 0.029);
    box(torso, 0x30343c, 0, 0.243, -0.043, 0.131, 0.069, 0.036, 0.017);
    for (const s of [-1, 1]) {
      drum(torso, black, s * 0.034, 0.246, -0.063, 0.024, 0.018, 'z', 20);
      drum(torso, 0x30475d, s * 0.034, 0.246, -0.074, 0.016, 0.005, 'z', 20);
      drum(torso, 0xa9cdeb, s * 0.034 - 0.005, 0.25, -0.077, 0.003, 0.002, 'z', 9);
      const leg = link(torso, s * 0.043, 0, 0),
        shin = link(leg, 0, -0.118, 0),
        foot = link(shin, 0, -0.119, 0);
      const arm = link(torso, s * 0.109, 0.165, 0),
        wrist = link(arm, 0, -0.111, 0);
      for (const [g, len] of [
        [leg, 0.118],
        [shin, 0.119],
        [arm, 0.111],
        [wrist, 0.083],
      ]) {
        box(g, black, 0, -len * 0.49, 0, 0.044, len * 0.9, 0.047, 0.005);
        drum(g, graphite, 0, 0, 0, 0.024, 0.056, 'x');
        drum(g, bolt, s * 0.029, 0, 0, 0.011, 0.004, 'x');
        box(g, scarlet, s * 0.024, -len * 0.49, 0.001, 0.008, len * 0.57, 0.054, 0.003);
        for (const j of [0.38, 0.65]) drum(g, steel, s * 0.029, -len * j, 0, 0.003, 0.006, 'x', 6);
      }
      box(wrist, rubber, 0, -0.108, -0.008, 0.047, 0.06, 0.051, 0.007);
      box(foot, black, 0, -0.021, -0.017, 0.073, 0.028, 0.121, 0.009);
      box(foot, scarlet, 0, -0.007, -0.014, 0.067, 0.008, 0.109, 0.003);
      limbs.push({ s, leg, shin, foot, arm, wrist, torso });
    }
  }
  for (const [parent, parts] of groups) {
    const geom = mergeGeometries(parts);
    const mesh = new T.Mesh(
      geom,
      new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.16 }),
    );
    mesh.castShadow = mesh.receiveShadow = true;
    parent.add(mesh);
    for (const f of parts) f.dispose();
  }
  let prev = 0,
    phase = 0;
  root.userData.animate = (time, v = 0, w = 0) => {
    const dt = Math.max(0, Math.min(0.5, time - prev));
    prev = time;
    for (const { g, x, rad } of wheels) g.rotation.x -= (dt * (v + w * x)) / rad;
    phase += dt * (v * 33 + Math.abs(w) * 3);
    const power = Math.min(1, Math.abs(v) * 4 + Math.abs(w) * 0.76);
    for (const { s, leg, shin, foot, arm, wrist, torso } of limbs) {
      const bend = power * Math.max(0, Math.sin(phase) * s) * 0.69;
      const swing = s * power * Math.cos(phase) * 0.202;
      leg.rotation.x = swing + bend * 0.5;
      shin.rotation.x = -bend;
      foot.rotation.x = -leg.rotation.x + bend;
      arm.rotation.x = -swing * 1.2;
      wrist.rotation.x = 0.24;
      torso.position.y = 0.272 - 0.0046 * power * Math.cos(phase) ** 2;
      torso.position.x = Math.sin(phase) * power * 0.012;
    }
  };
  root.name = spec.name;
  root.userData.dispose = () => {
    for (const group of groups.keys())
      for (const child of group.children)
        if (child.isMesh && !child.material.transparent) {
          child.geometry.dispose();
          child.material.dispose();
        }
  };
  return root;
}
