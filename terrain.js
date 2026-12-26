import * as T from 'three';
import { landmarks } from './landmarks.js';
import { rng, clamp, corners } from './layout.js';
import earcut from 'earcut';
const PI = Math.PI,
  sin = Math.sin,
  cos = Math.cos;
export function texture(w, h, paint, repeat = false) {
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  paint(cv.getContext('2d'), w, h);
  const t = new T.CanvasTexture(cv);
  t.colorSpace = T.SRGBColorSpace;
  t.anisotropy = 4;
  if (repeat) t.wrapS = t.wrapT = T.RepeatWrapping;
  return t;
}
function streets() {
  const r = rng(67);
  return texture(
    768,
    768,
    (c) => {
      c.fillStyle = '#858c8e';
      c.fillRect(0, 0, 768, 768);
      for (let i = 0; i < 12; i++)
        for (let j = 0; j < 8; j++) {
          c.fillStyle = ['#e1ded5', '#dedbd4', '#d4d4d0', '#dcd9d2', '#e7e4da', '#dfdbd3', '#dddbd5'][
            Math.floor(r() * 7)
          ];
          c.fillRect(j * 96 + 0.8, i * 64 + 0.8, 94.6, 62.6);
          c.fillStyle = '#ffffff55';
          c.fillRect(j * 96 + 1, i * 64 + 1, 94, 1);
        }
      for (let i = 0; i < 63000; i++) {
        c.fillStyle = r() > 0.5 ? '#6f676322' : '#ffffff40';
        c.fillRect(r() * 768, r() * 768, 1.6, 2);
      }
    },
    true,
  );
}
function facade(i) {
  const r = rng(i + 3),
    bg = ['#d8d2c7', '#9bb6c9', '#d7d4cb', '#a59f92', '#ccd7da', '#8999a4'][i];
  return texture(
    512,
    768,
    (c) => {
      c.fillStyle = bg;
      c.fillRect(0, 0, 512, 768);
      for (let j = 0; j < 6; j++)
        for (let a = 0; a < 8; a++) {
          const x = a * 64,
            y = j * 128,
            stone = i === 2 || i === 0;
          const g = c.createLinearGradient(x, y, x + 10, y + 100);
          g.addColorStop(0, ['#38617b', '#5293ba', '#415863', '#466274', '#72a3bd', '#457088'][i]);
          g.addColorStop(1, ['#859fac', '#97c2d1', '#8c9f9e', '#778c95', '#abc7d5', '#84afbd'][i]);
          c.fillStyle = g;
          c.fillRect(x, y + 2, 62, stone ? 77 : 115);
          c.fillStyle = 'rgba(15,36,56,' + r() * 0.28 + ')';
          c.fillRect(x, y + 2, 62, stone ? 77 : 114);
          c.fillStyle = '#fff9df50';
          if (r() > 0.7) c.fillRect(x, y + 4, 60, 48 * r());
          c.fillStyle = '#0d213b92';
          c.fillRect(x, y, 64, 7);
          c.fillStyle = bg;
          if (stone || i === 3) c.fillRect(x, y, 10, 128);
          c.fillStyle = '#ffffff54';
          c.fillRect(x + 1, y, 2, 128);
          c.fillRect(x, y + 120, 64, 3);
          if (i === 3 || i === 1) {
            c.fillStyle = '#28333d99';
            c.fillRect(x, y + 81, 64, 3);
          }
        }
    },
    true,
  );
}
function skyDome(scene) {
  const g = new T.SphereGeometry(1500, 48, 36);
  const m = new T.ShaderMaterial({
    side: T.BackSide,
    depthWrite: false,
    fog: false,
    vertexShader: `
  varying vec3 v;void main(){v=position;gl_Position=projectionMatrix*viewMatrix*vec4(position+cameraPosition,1.);}`,
    fragmentShader: `
  varying vec3 v;
  float hash(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x);}
  float noise(vec2 p){vec2 i=floor(p),u=fract(p);u=u*u*(3.-2.*u);return mix(mix(hash(i),hash(i+vec2(1,0)),u.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1)),u.x),u.y);}
  void main(){
   vec3 r=normalize(v);float h=max(.0,r.y);
   vec3 col=mix(vec3(.89,.93,.93),vec3(.135,.495,.89),smoothstep(0.,.46,h));col=mix(col,vec3(.048,.235,.6),smoothstep(.32,.85,h));
   vec2 p=r.xz/(h+.05)*2.2;
   float cloud=.55*noise(p)+.24*noise(p*2.7)+.13*noise(p*4.9)+.08*noise(p*9.);
   col=mix(col,vec3(1.,.995,.975),.85*smoothstep(.50,.73,cloud)*smoothstep(.035,.19,h));
   col+=.16*pow(max(dot(normalize(vec3(-.6,.5,.7)),r),0.),8.);
   gl_FragColor=vec4(col,1.);
   #include <colorspace_fragment>
  }`,
  });
  const sk = new T.Mesh(g, m);
  sk.frustumCulled = false;
  sk.renderOrder = -100;
  scene.add(sk);
}
function ridges(scene, r) {
  for (let k = 0; k < 3; k++) {
    const g = new T.BufferGeometry(),
      p = [],
      color = [],
      idx = [],
      n = 240,
      m = 8;
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * PI * 2,
        shape = 1 + 0.26 * sin(a * 11) + 0.15 * sin(a * 23) + 0.1 * sin(a * 36) + 0.06 * r();
      const peak = (90 + Math.pow(Math.max(0, cos(a - 0.23)), 6) * 127 + k * 51) * shape;
      for (let j = 0; j <= m; j++) {
        const b = 780 + k * 135 + j * 18 + r() * 28,
          y = (j / m) * (peak * 0.55 + (r() - 0.5) * 20) - 16;
        p.push(b * sin(a), y, -b * cos(a));
        const c = new T.Color(['#6b9488', '#83a1a9', '#8ba9bb'][k]).multiplyScalar(
          0.67 + r() * 0.45 + j * 0.015,
        );
        c.lerp(new T.Color('#d2e3eb'), 0.38 + 0.086 * k);
        color.push(c.r, c.g, c.b);
        const s = i * (m + 1) + j;
        if (i < n && j < m) idx.push(s, s + 1, s + m + 1, s + 1, s + m + 2, s + m + 1);
      }
    }
    g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
    g.setAttribute('color', new T.Float32BufferAttribute(color, 3));
    g.setIndex(idx);
    scene.add(new T.Mesh(g, new T.MeshBasicMaterial({ vertexColors: true, fog: false, side: T.DoubleSide })));
  }
}
export function terrain(scene, l) {
  const r = rng(12),
    factory = l.name === 'factory',
    batches = new Map(),
    geo = new Map();
  if (!factory) {
    skyDome(scene);
    ridges(scene, r);
    scene.add(landmarks());
  }
  const mat = new T.MeshLambertMaterial(),
    flake = new T.MeshLambertMaterial({ flatShading: true });
  const cube = new T.BoxGeometry(),
    ball = new T.DodecahedronGeometry(0.54, 0),
    canopy = new T.IcosahedronGeometry(0.55, 1),
    pole = new T.CylinderGeometry(0.5, 0.5, 1, 9);
  function item(geometry, x, y, z, w, h, d, color, yaw = 0, rz = 0, rx = 0) {
    if (!batches.has(geometry)) batches.set(geometry, []);
    batches.get(geometry).push({ x, y, z, w, h, d, color, yaw, rz, rx });
  }
  const box = (...args) => item(cube, ...args);
  function tri(id, vertices, uv, c) {
    if (!geo.has(id)) geo.set(id, { p: [], uv: [], c: [] });
    const b = geo.get(id),
      co = new T.Color(c);
    b.p.push(...vertices);
    b.uv.push(...uv);
    for (let i = 0; i < vertices.length; i += 3) b.c.push(co.r, co.g, co.b);
  }
  function surface(id, p, h, c) {
    const ix = earcut(p.flat()),
      v = [],
      uv = [];
    for (let a of ix) {
      let [x, z] = p[a];
      v.push(x, h, z);
      uv.push(x / 8, -z / 8);
    }
    tri(id, v, uv, c);
  }
  const baseColor = factory ? '#a1aeb4' : '#c2c2af';
  surface(
    'flat',
    [
      [-660, -750],
      [-660, 750],
      [660, 750],
      [660, -750],
    ],
    0,
    baseColor,
  );
  const signs = new Map();
  function sign(x, y, z, w, h, content, yaw = 0, bg = '#073e59', fg = '#ffffff') {
    const id = content + bg;
    if (!signs.has(id)) {
      const t = texture(512, 180, (c) => {
        c.fillStyle = bg;
        c.fillRect(0, 0, 512, 180);
        c.lineWidth = 6;
        c.strokeStyle = fg;
        c.strokeRect(9, 9, 494, 162);
        c.font = 'bold 78px sans-serif';
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.fillStyle = fg;
        c.fillText(content, 256, 90, 450);
      });
      signs.set(id, new T.MeshBasicMaterial({ map: t, side: T.DoubleSide }));
    }
    const m = new T.Mesh(new T.PlaneGeometry(w, h), signs.get(id));
    m.userData.semantic = 'sign';
    m.position.set(x, y, z);
    m.rotation.y = yaw;
    scene.add(m);
  }
  for (const f of l.polygons) {
    const { points: p, kind: k, top: h } = f;
    if (k !== 'building') {
      const tiled = k === 'plaza' || k === 'footway';
      surface(tiled ? 'tile' : 'flat', p, h, tiled ? '#ffffff' : f.color);
      continue;
    }
    const id = Math.floor(r() * 6),
      hh = h - 1,
      tall = h >= 8;
    let x0 = Infinity,
      x1 = -Infinity,
      z0 = Infinity,
      z1 = -Infinity;
    for (let i = 0; i < p.length; i++) {
      const [x, z] = p[i],
        [a, b] = p[(i + 1) % p.length],
        u = Math.hypot(x - a, z - b) / 13,
        v = h / 22;
      x0 = Math.min(x0, x);
      x1 = Math.max(x1, x);
      z0 = Math.min(z0, z);
      z1 = Math.max(z1, z);
      tri(
        tall ? 'wall' + id : 'flat',
        [x, 0, z, a, 0, b, x, h, z, x, h, z, a, 0, b, a, h, b],
        [0, 0, u, 0, 0, v, 0, v, u, 0, u, v],
        tall ? '#ffffff' : f.color,
      );
    }
    surface('flat', p, h, f.color);
    const x = (x0 + x1) / 2,
      z = (z0 + z1) / 2;
    if (tall && Math.hypot(x, z) < 360) {
      box(x, h + 0.9, z, (x1 - x0) * 0.35, 1.8, (z1 - z0) * 0.31, '#9eacb2');
      if (f.label?.includes('대극장')) {
        for (let zz = -44; zz <= 22; zz += 5.3) box(-50.2, 8.5, zz, 2, 17, 1.35, '#e6dcca');
        box(-52, 17.5, -10, 11, 2.4, 80, '#e6dcca');
        sign(-46.4, 16.9, -12, 13, 2.1, '세종문화회관', PI / 2, '#535851');
      }
    }
  }
  for (const t of l.roadDetails) {
    const { x, z, d, w, yaw: a, crossing, lanes } = t;
    if (Math.abs(x) > 190 || Math.abs(z) > 420) continue;
    if (crossing) {
      for (let v = -d / 2; v < d / 2; v += 0.91)
        box(x + sin(a) * v, 0.04, z + cos(a) * v, w, 0.013, 0.45, '#f4f3e4', a);
    } else if (d > 4) {
      const n = lanes || Math.round(w / 3.4);
      for (let i = 1; i < n; i++) {
        const off = w * (i / n - 0.5);
        for (let v = -d / 2 + 1.7; v < d / 2; v += 7)
          box(
            x + cos(a) * off + sin(a) * v,
            0.033,
            z - sin(a) * off + cos(a) * v,
            0.12,
            0.006,
            3.3,
            '#f5f3e8',
            a,
          );
      }
      box(x + cos(a) * (w / 2 - 0.2), 0.035, z - sin(a) * (w / 2 - 0.2), 0.12, 0.008, d, '#ffce4e', a);
    }
  }
  if (factory) {
    for (let i = -24; i <= 24; i += 4) box(i, 0.004, 0, 0.017, 0.006, 44, '#74828d');
    for (let i = -20; i <= 20; i += 4) box(0, 0.004, i, 50, 0.006, 0.017, '#74828d');
    for (let z = -20; z <= 20; z += 5) {
      box(0, 7.1, z, 50, 0.32, 0.31, '#4f6673');
      for (let x = -20; x < 24; x += 8) box(x, 6.86, z, 3, 0.11, 0.54, '#ffffff');
    }
    for (const z of [-21.75, 21.75])
      sign(0, 4, z, 8.4, 2.5, z < 0 ? 'B   출 고' : 'A   입 고', z > 0 ? PI : 0, z < 0 ? '#b94e1d' : '#007873');
    for (const z of [-21.74, 21.74])
      for (const x of [-16, 16]) {
        box(x, 2.5, z, 6, 5, 0.15, '#527080');
        for (let i = 0; i < 16; i++)
          box(x, 0.25 + i * 0.3, z - Math.sign(z) * 0.1, 5.9, 0.055, 0.05, '#bdced7');
      }
  }
  for (const o of l.boxes) {
    const { x, y, z, w, h, d, yaw: a, color: c, kind: k } = o;
    if (['gate', 'bronze', 'plinth', 'tree'].includes(k)) continue;
    if (k === 'rack') {
      for (let j = 0; j < 4; j++) {
        const yy = 0.23 + j * 1.35;
        box(x, yy, z, w, 0.14, d, '#e27221');
        if (j === 3) continue;
        for (let i = -3; i <= 3; i += 1.5) {
          let size = 0.72 + r() * 0.45;
          box(
            x,
            yy + size / 2 + 0.08,
            z + i,
            w - 0.22,
            size,
            1.32,
            ['#c28c51', '#ddb077', '#9db3bf'][Math.floor(r() * 3)],
          );
          box(x, yy + size / 2 + 0.08, z + i, w - 0.2, size + 0.01, 0.09, '#f7dfaa');
        }
      }
      for (const dx of [-1.31, 1.31])
        for (const dz of [-3.84, 0, 3.84]) box(x + dx, 2.3, z + dz, 0.13, 4.6, 0.15, '#27638d');
      continue;
    }
    box(x, y, z, w, h, d, c, a);
    if (k === 'wall' && !factory) box(x, h + 0.13, z, w + 0.34, 0.32, d, '#424f59', a);
    if (k === 'planter') {
      box(x, h + 0.03, z, w - 0.27, 0.12, d - 0.27, '#69874b');
      for (let j = 0; j < 18; j++)
        item(
          ball,
          x + (r() - 0.5) * 1.59,
          h + 0.35,
          z + (r() - 0.5) * 9.55,
          0.78 + r() * 0.56,
          0.56 + r() * 0.55,
          0.93,
          ['#86ad42', '#6f942d', '#93ad37', '#3d803d'][j % 4],
          j,
        );
      for (let j = 0; j < 17; j++)
        item(
          ball,
          x + (r() - 0.5) * 1.82,
          h + 0.63,
          z + (r() - 0.5) * 9.5,
          0.31,
          0.32,
          0.31,
          j % 2 ? '#ffc268' : '#ffe9bc',
          j,
        );
    }
    if (k === 'bench') {
      const s = x > 0 ? 1 : -1;
      box(x, 0.24, z, 0.66, 0.47, 2.91, '#6e7777');
      for (let i = 0; i < 5; i++) box(x - 0.26 + i * 0.13, 0.53, z, 0.11, 0.09, 2.9, '#ba7641');
      for (let i = 0; i < 2; i++) box(x + s * 0.27, 0.71 + i * 0.16, z, 0.08, 0.13, 2.88, '#97623c');
    }
    if (k === 'lamp') {
      const s = x > 0 ? -1 : 1;
      box(x + s * 0.42, 6.42, z, 1.12, 0.16, 0.26, '#424c52');
      box(x + s * 0.65, 6.33, z, 0.61, 0.05, 0.24, '#fffacc');
      box(x + s * 0.55, 5.68, z, 1.22, 0.055, 0.05, '#4a4b51');
      if (z > -120 && z < 200) {
        const bg = x > 0 ? '#145e91' : '#f06639';
        box(x + s * 0.62, 4.28, z, 1, 2.72, 0.045, bg);
        sign(x + s * 0.62, 4.87, z + 0.03, 0.965, 0.42, 'SEOUL', 0, bg);
        for (let i = 0; i < 3; i++)
          box(x + s * 0.62, 3.4 + i * 0.22, z + 0.035, 0.73, 0.074, 0.028, i % 2 ? '#fffbe4' : '#7de2d1', 0, 0);
      }
    }
  }
  for (const [x, z, size] of l.trees) {
    const s = size * (0.93 + 0.18 * r());
    item(pole, x, 2.1 * s, z, 0.36 * size, 4.2 * s, 0.36 * size, '#6f5744');
    const cols = [
      ['#3f8142', '#70a642', '#9cbf4b'],
      ['#527e32', '#87a836', '#b0c847'],
      ['#477c41', '#61a14c', '#9abd48'],
      ['#bf7326', '#eaa038', '#ffbf45'],
      ['#3d7954', '#599c4d', '#89bb57'],
    ][Math.floor(r() * 5)];
    for (let j = 0; j < 7; j++) {
      const a = j * 2.43,
        g = j > 4 ? 0.45 : 1.3;
      if (j < 3)
        item(
          pole,
          x + cos(a) * 0.48 * s,
          3.3 * s,
          z + sin(a) * 0.48 * s,
          0.16 * s,
          2.8 * s,
          0.16 * s,
          '#795a40',
          -a,
          -0.57,
        );
      const l = (2.45 + r() * 1.35) * s;
      item(
        j < 5 ? ball : canopy,
        x + cos(a) * g * s,
        (4.32 + r() * 0.85 + (j > 4 ? 1.65 : 0)) * s,
        z + sin(a) * g * s,
        l,
        l * 0.93,
        l,
        cols[j > 4 ? 2 : j % 2],
        a,
        j * 0.64,
      );
    }
  }
  for (const [geometry, items] of batches) {
    const mesh = new T.InstancedMesh(
      geometry,
      geometry === canopy || geometry === ball ? flake : mat,
      items.length,
    );
    const obj = new T.Object3D();
    items.forEach(({ x, y, z, w, h, d, color, yaw, rz, rx }, i) => {
      obj.position.set(x, y, z);
      obj.scale.set(w, h, d);
      obj.rotation.set(rx, yaw, rz, 'YXZ');
      obj.updateMatrix();
      mesh.setMatrixAt(i, obj.matrix);
      mesh.setColorAt(i, new T.Color(color));
    });
    mesh.castShadow = mesh.receiveShadow = true;
    scene.add(mesh);
  }
  for (const [id, { p, c, uv }] of geo) {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
    g.setAttribute('color', new T.Float32BufferAttribute(c, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    g.computeVertexNormals();
    const wall = id.startsWith('wall');
    const m = new T.MeshLambertMaterial({
      vertexColors: true,
      side: T.DoubleSide,
      map: wall ? facade(+id[4]) : id === 'tile' ? streets() : null,
    });
    const mesh = new T.Mesh(g, m);
    mesh.userData.semantic = wall ? 'warehouse' : id === 'flat' ? 'ground' : 'marking';
    mesh.castShadow = wall;
    mesh.receiveShadow = true;
    scene.add(mesh);
  }
}
