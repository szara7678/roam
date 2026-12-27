import { GradePass, setLighting, climates, streetLightField } from './lighting.js';
import { SoftwareRenderer } from './cpu.js';
import * as T from 'three';
import { terrain, texture } from './cityart.js';
import { ground, photos } from './ground.js';
import { robotModel } from './robot-models.js';
import { actor } from './models.js';
import { clamp, len } from './layout.js';
import { angle } from './nav.js';
const PI = Math.PI,
  cos = Math.cos,
  sin = Math.sin;
const point = (x, y, z) => new T.Vector3(x, y, z);
const solid = (c) => new T.MeshBasicMaterial({ color: c, side: T.DoubleSide });
function part(g, geometry, c, x = 0, y = 0, z = 0, plain = false) {
  const m = new T.Mesh(
    geometry,
    plain ? solid(c) : new T.MeshStandardMaterial({ color: c, roughness: 0.72 }),
  );
  m.position.set(x, y, z);
  m.castShadow = m.receiveShadow = !plain;
  g.add(m);
  return m;
}
function object(o) {
  const { kind: k, w, h, d, color: c } = o,
    g = new T.Group(),
    b = (x, y, z, W, H, D, C) => part(g, new T.BoxGeometry(W, H, D), C, x, y, z);
  if (k === 'cone') {
    b(0, -0.35, 0, 0.53, 0.1, 0.53, '#26343c');
    for (let i = 0; i < 4; i++)
      part(
        g,
        new T.CylinderGeometry(0.185 - 0.042 * (i + 1), 0.185 - 0.042 * i, 0.18, 12),
        i % 2 ? '#ff7418' : '#fff9e6',
        0,
        -0.21 + i * 0.18,
        0,
      );
  } else {
    b(0, 0, 0, w, h, d, c);
    if (k === 'barrier') {
      for (let a = -1; a <= 1; a += 0.4) b(a, 0.07, 0, 0.2, 0.68, d + 0.01, '#fff5e2').rotation.z = -0.42;
      for (let a of [-1, 1]) b(0.89 * a, -0.43, 0, 0.35, 0.14, 0.82, '#485668');
    } else {
      for (const a of [-1, 1]) {
        b(w * 0.35 * a, 0, 0, 0.068, h + 0.016, d + 0.015, '#644127');
        b(0, 0, d * 0.38 * a, w + 0.014, h + 0.02, 0.055, '#e9c88c');
      }
      b(0, 0.04, d / 2 + 0.003, w * 0.41, h * 0.29, 0.01, '#f7e6c9');
    }
  }
  return g;
}
function disposeGroup(g) {
  const mats = new Set(),
    geos = new Set();
  g.traverse((o) => {
    if (o.isSkinnedMesh) {
      o.skeleton?.dispose();
      return;
    }
    if (o.geometry) geos.add(o.geometry);
    if (o.material) mats.add(o.material);
    if (o.isInstancedMesh) o.dispose();
  });
  geos.forEach((m) => m.dispose());
  mats.forEach((m) => {
    m.map?.dispose();
    m.dispose();
  });
}
export class View {
  constructor(canvas) {
    this.canvas = canvas;
    const gl = canvas.getContext('webgl2', {
      antialias: true,
      powerPreference: 'high-performance',
      alpha: false,
    });
    this.r = gl
      ? new T.WebGLRenderer({
          canvas,
          context: gl,
          antialias: true,
          logarithmicDepthBuffer: true,
          alpha: false,
        })
      : new SoftwareRenderer(canvas);
    this.r.shadowMap.enabled = true;
    this.r.shadowMap.type = T.PCFSoftShadowMap;
    this.cam = new T.PerspectiveCamera(55, 1, 0.06, 11500);
    this.fp = new T.PerspectiveCamera(70, 16 / 9, 0.05, 11500);
    this.light = 0;
    this.usePost = true;
    this.mode = 0;
    this.reset();
    this.zoom = 1;
    this.resize();
    this.captureCanvas = document.createElement('canvas');
    this.captureCanvas.width = 320;
    this.captureCanvas.height = 180;
  }
  resize() {
    this.cam.aspect = innerWidth / innerHeight;
    this.cam.fov = this.cam.aspect < 0.85 ? 68 : 55;
    this.cam.updateProjectionMatrix();
    this.r.setPixelRatio(Math.min(devicePixelRatio, 1.65, Math.sqrt(2350000 / (innerWidth * innerHeight))));
    this.r.setSize(innerWidth, innerHeight, false);
  }
  reset() {
    this.orbit = 0;
    this.elev = 0;
    this.zoom = 1;
    this.mapHeight = 40;
    this.ready = false;
  }
  setup(sim) {
    if (this.sun?.shadow?.map) this.sun.shadow.map.dispose();
    this.scene?.environment?.dispose();
    this.scene?.streetLight?.texture.dispose();
    this.contactGeometry?.forEach((geometry) => geometry.dispose());
    this.blob?.map?.dispose();
    this.blob?.dispose();
    this.scene?.skyPhoto?.dispose();
    if (this.scene) disposeGroup(this.scene);
    const scene = (this.scene = new T.Scene());
    scene.background = new T.Color(sim.factory ? '#b4c6cc' : '#d5e8f3');
    scene.fog = sim.factory ? new T.FogExp2('#bed6dd', 0.006) : new T.FogExp2('#cde1ec', 0.00188);
    scene.add((this.hemi = new T.HemisphereLight(0xe0f1ff, 0xffe1c9, sim.factory ? 2.15 : 1.83)));
    const sun = (this.sun = new T.DirectionalLight(0xfff2d9, sim.factory ? 1.36 : 2.22));
    sun.castShadow = true;
    Object.assign(sun.shadow.camera, { left: -34, right: 34, bottom: -34, top: 34, near: 0.5, far: 245 });
    sun.shadow.mapSize.set(innerWidth < 660 ? 1024 : 2048, innerWidth < 660 ? 1024 : 2048);
    sun.shadow.bias = -0.00022;
    sun.shadow.normalBias = 0.033;
    scene.add(sun, sun.target);
    this.H = sim.H;
    scene.nav = sim.nav;
    scene.cpu = this.r instanceof SoftwareRenderer;
    if (!sim.factory) {
      scene.streetLight = streetLightField(sim.nav, sim.scene);
      scene.skyPhoto = new T.CanvasTexture(photos.sky.image);
      scene.skyPhoto.colorSpace = T.SRGBColorSpace;
      ground(scene, sim.scene);
    }
    terrain(scene, sim.scene);
    this.setLight(this.light);
    this.contactGeometry = new Map();
    this.blob = new T.MeshBasicMaterial({
      map: texture(64, 64, (c) => {
        const q = c.createRadialGradient(32, 32, 0, 32, 32, 32);
        q.addColorStop(0, '#0c1823d8');
        q.addColorStop(0.35, '#11223391');
        q.addColorStop(0.7, '#1626393a');
        q.addColorStop(1, '#16283a00');
        c.fillStyle = q;
        c.fillRect(0, 0, 64, 64);
      }),
      transparent: true,
      depthWrite: false,
      opacity: 0.76,
    });
    this.entries = new Map();
    this.avatar = null;
    this.lidar = new T.LineSegments(
      new T.BufferGeometry(),
      new T.LineBasicMaterial({ color: '#0debc9', transparent: true, opacity: 0.5 }),
    );
    this.lidar.geometry.setAttribute('position', new T.BufferAttribute(new Float32Array(120 * 6), 3));
    this.lidar.frustumCulled = false;
    scene.add(this.lidar);
    this.beacon = new T.Group();
    scene.add(this.beacon);
    for (let i of [1, 0.75])
      part(this.beacon, new T.RingGeometry(i - 0.09, i, 48), '#00d9b5', 0, 0.069, 0, true).rotation.x =
        -PI / 2;
    this.pointer = part(this.beacon, new T.ConeGeometry(0.35, 0.64, 6), '#00ebd1', 0, 1.17, 0, true);
    this.pointer.rotation.z = PI;
    this.track = new T.InstancedMesh(new T.BoxGeometry(1, 1, 1), solid('#08dbbe'), 1200);
    this.track.frustumCulled = false;
    scene.add(this.track);
    this.grid = new T.GridHelper(100, 100, 0x109b9b, 0x318e91);
    this.grid.material.transparent = true;
    this.grid.material.opacity = 0.22;
    scene.add(this.grid);
    this.reset();
    this.follow(sim);
  }
  follow(sim) {
    if (this.avatar) {
      this.scene.remove(this.avatar);
      this.avatar.userData.dispose?.();
    }
    const g = (this.avatar = sim.profile ? robotModel(sim.type) : actor(sim.type, 0));
    this.scene.add(g);
    this.contact(g, sim.type, sim.profile);
    this.parcel = object({ kind: 'crate', w: 0.39, h: 0.33, d: 0.4, color: '#eaa24c' });
    this.parcel.position.set(0, sim.type === 'rover' ? 0.79 : 1.06, sim.type === 'rover' ? 0.31 : 0.41);
    if (sim.profile) {
      this.parcel.scale.setScalar(sim.radius * 0.85);
      this.parcel.position.set(0, sim.height * 0.68, sim.radius * 0.57);
    }
    g.add(this.parcel);
  }
  contact(g, type, profile) {
    // Ground-plane tyre patches use the same track and axle offsets as the
    // display meshes. Pack them into one draw even for a vehicle with four tyres.
    const width = profile
      ? 3 * profile.radius
      : type === 'bus'
        ? 4
        : type === 'taxi'
          ? 3.4
          : type === 'rover'
            ? 1.85
            : 1.35;
    const length = profile
      ? 3.2 * profile.radius
      : type === 'bus'
        ? 13
        : type === 'taxi'
          ? 6
          : type === 'rover'
            ? 2.22
            : 1.58;
    const patches = [[0, 0, width, length]];
    const axle = (track, offsets, w, d) => {
      for (const x of track ? [-track, track] : [0]) for (const z of offsets) patches.push([x, z, w, d]);
    };
    if (type === 'bus') axle(1.154, [-3.229, 3.017], 0.68, 1.04);
    if (type === 'taxi') axle(0.824, [-1.447, 1.411], 0.55, 0.79);
    if (type === 'bike') axle(0, [-0.575, 0.575], 0.23, 0.49);
    if (type === 'antbot') axle(0.239, [-0.265, 0.265], 0.142, 0.22);
    if (type === 'leo') axle(0.186, [-0.144, 0.144], 0.18, 0.21);
    if (type === 'burger' || type === 'waffle') axle(type === 'burger' ? 0.08 : 0.1435, [0], 0.066, 0.098);
    g.userData.contactPatches = patches;
    if (this.scene.cpu) return;
    if (!this.contactGeometry.has(type)) {
      const geo = new T.BufferGeometry(),
        vertices = [],
        uv = [],
        indices = [];
      for (const [x, z, w, d] of patches) {
        const i = vertices.length / 3;
        vertices.push(
          x - w / 2,
          0,
          z - d / 2,
          x + w / 2,
          0,
          z - d / 2,
          x - w / 2,
          0,
          z + d / 2,
          x + w / 2,
          0,
          z + d / 2,
        );
        uv.push(0, 0, 1, 0, 0, 1, 1, 1);
        indices.push(i, i + 2, i + 1, i + 1, i + 2, i + 3);
      }
      geo.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
      geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
      geo.setIndex(indices);
      this.contactGeometry.set(type, geo);
    }
    const b = new T.Mesh(this.contactGeometry.get(type), this.blob);
    b.position.y = profile ? 0.032 : 0.052;
    g.add(b);
  }
  screen(x, y, z) {
    let p = point(x, y, z).project(this.cam);
    return {
      x: ((p.x + 1) * innerWidth) / 2,
      y: ((1 - p.y) * innerHeight) / 2,
      inside: Math.abs(p.x) < 0.94 && Math.abs(p.y) < 0.9 && Math.abs(p.z) < 1,
    };
  }
  pick(x, y) {
    const ray = new T.Raycaster();
    ray.setFromCamera({ x: (x * 2) / innerWidth - 1, y: 1 - (2 * y) / innerHeight }, this.cam);
    const p = new T.Vector3();
    let last = 0;
    for (let t = 0.05; t < 2000; t = t * 1.07 + 0.26) {
      ray.ray.at(t, p);
      if (p.y <= this.H(p.x, p.z) + 0.04) {
        for (let k = 0; k < 17; k++) {
          const u = (last + t) * 0.5;
          ray.ray.at(u, p);
          if (p.y > this.H(p.x, p.z) + 0.04) last = u;
          else t = u;
        }
        return p;
      }
      last = t;
    }
    return null;
  }
  aim(sim) {
    const { x, y, z, yaw } = sim.pos,
      cam = this.cam,
      profile = sim.profile,
      low = sim.type === 'rover' || (profile && !['toddler', 'g1'].includes(sim.type)),
      a = yaw + this.orbit,
      dx = sin(a),
      dz = cos(a);
    const place = (c, b, h, ang, tilt) => {
      c.position.set(x - sin(ang) * b, y + h, z - cos(ang) * b);
      c.rotation.set(-tilt, ang, 0, 'YXZ');
    };
    const [offset, eye] = profile?.cam ?? (low ? [0.62, 0.76] : [0.31, 1.57]);
    place(this.fp, offset, eye, yaw, 0.09 - Math.atan(sim.scene.grade(x, z, yaw)));
    if (this.mode === 2) {
      cam.position.set(x, y + this.mapHeight, z + 0.001);
      cam.rotation.set(-PI / 2, 0, 0, 'YXZ');
      return;
    }
    if (this.mode === 1) {
      place(
        cam,
        profile ? offset : low ? 0.62 : 0.34,
        profile ? eye : low ? 0.78 : 1.59,
        a,
        0.045 + this.elev - Math.atan(sim.scene.grade(x, z, a)),
      );
      return;
    }
    const base = profile ? profile.height * 0.54 + 0.025 : low ? 0.54 : 0.96,
      dist =
        (profile ? Math.max(1.12, profile.height * 3.52, profile.radius * 5.95) : low ? 4.95 : 5.5) *
        this.zoom;
    const inclination = clamp((low ? 0.355 : 0.31) + this.elev, 0.09, 1.32);
    const v = point(dx * cos(inclination), sin(inclination), dz * cos(inclination));
    const from = point(x, y + base, z);
    let actual = Math.max(0.32, sim.scanRay(from, v, dist) - 0.17);
    cam.position.copy(from).addScaledVector(v, actual);
    cam.rotation.set(-inclination + (low ? 0.203 : 0.148), a, 0, 'YXZ');
  }
  sync(sim, lidar, grid) {
    const { pos: p, t } = sim;
    this.avatar.position.set(p.x, p.y + (sim.factory ? 0 : 0.024), p.z);
    this.avatar.rotation.set(
      sim.ant ? sim.ant.pitchRad :
      (sim.profile && !['toddler', 'g1'].includes(sim.type)) || ['bike', 'rover'].includes(sim.type)
        ? Math.atan(sim.scene.grade(p.x, p.z, p.yaw))
        : 0,
      p.yaw,
      sim.ant ? -sim.ant.rollRad : 0,
      'YXZ',
    );
    this.avatar.userData.animate(t, sim.speed * Math.sign(sim.v), sim.w, sim.joints?.angles);
    this.avatar.visible = this.mode !== 1;
    this.parcel.visible = !!sim.job?.stage;
    const all = [...sim.people, ...sim.traffic, ...sim.items];
    let i = 0;
    for (const [o, g] of this.entries)
      if (!all.includes(o)) {
        this.scene.remove(g);
        g.userData.dispose?.();
        if (!o.type) disposeGroup(g);
        this.entries.delete(o);
      }
    for (const o of all) {
      let g = this.entries.get(o);
      if (!g) {
        g = o.type ? actor(o.type, i) : object(o);
        g.userData.semantic = o.type ? (o.type === 'walk' ? 'pedestrian' : 'vehicle') : 'obstacle';
        this.entries.set(o, g);
        this.scene.add(g);
        if (o.type) this.contact(g, o.type);
      }
      if (o.type) {
        g.position.set(o.x || 0, this.H(o.x, o.z) + 0.035, o.z);
        g.rotation.set(o.type === 'walk' ? 0 : Math.atan(sim.scene.grade(o.x, o.z, o.yaw)), o.yaw, 0, 'YXZ');
        g.userData.animate(t + i * 3.01, o.walkSpeed ?? o.speed);
      } else {
        g.position.copy(o.body.translation());
        g.quaternion.copy(o.body.rotation());
      }
      i++;
    }
    const [sx, sy, sz] = climates[this.scene.weather || 0].dir;
    this.sun.position.set(p.x + sx, p.y + sy, p.z + sz - 6);
    this.sun.target.position.set(p.x, p.y, p.z - 6);
    this.lidar.visible = !!lidar;
    this.grid.visible = !!grid;
    this.grid.position.set(Math.floor(p.x), p.y + 0.095, Math.floor(p.z));
    if (lidar) {
      const a = this.lidar.geometry.attributes.position;
      sim.scan.forEach((d, i) => {
        const w = p.yaw + (i * PI) / 60;
        a.setXYZ(i * 2, p.x, p.y + sim.laserHeight, p.z);
        a.setXYZ(i * 2 + 1, p.x - sin(w) * d, p.y + sim.laserHeight, p.z - cos(w) * d);
      });
      a.needsUpdate = true;
    }
    this.track.visible = this.beacon.visible = !!sim.job;
    if (sim.job) {
      const end = sim.route.at(-1);
      this.beacon.position.set(end.x, this.H(end.x, end.z) + 0.034, end.z);
      this.pointer.position.y = 1.12 + 0.14 * sin(t * 4);
      let a = p,
        i = 0;
      const o = new T.Object3D();
      for (const b of sim.route) {
        const d = len(a, b),
          angle = Math.atan2(b.x - a.x, b.z - a.z);
        for (let j = 0.1; j < d && i < 1200; j += 1.05) {
          o.position.set(a.x + sin(angle) * j, 0.066, a.z + cos(angle) * j);
          o.position.y = this.H(o.position.x, o.position.z) + 0.115;
          o.scale.set(0.22, 0.032, 0.69);
          o.rotation.y = angle;
          o.updateMatrix();
          this.track.setMatrixAt(i++, o.matrix);
        }
        a = b;
      }
      this.track.count = i;
      this.track.instanceMatrix.needsUpdate = true;
    }
    if (this.scene.cpu || this.sensor) this.scene.contacts = [this.avatar, ...this.entries.values()];
    this.aim(sim);
  }
  setLight(index) {
    setLighting(this, index);
  }
  measure() {
    const objs = [this.avatar, this.track, this.beacon, this.lidar, this.grid],
      state = objs.map((o) => o.visible);
    objs.forEach((o) => (o.visible = false));
    try {
      if (!this.sensor) this.sensor = this.scene.cpu ? this.r : new SoftwareRenderer(this.captureCanvas);
      this.scene.contacts = [this.avatar, ...this.entries.values()];
      return this.sensor.measure(this.scene, this.fp);
    } finally {
      objs.forEach((o, i) => (o.visible = state[i]));
    }
  }
  draw() {
    if (this.scene.cpu) this.r.optics = this.usePost;
    if (!this.scene.cpu && this.usePost) {
      try {
        this.grade ??= new GradePass(this.r);
        this.grade.draw(this.scene, this.cam);
        return;
      } catch (e) {
        this.usePost = false;
        console.warn(e);
      }
    }
    this.r.render(this.scene, this.cam);
  }
}
