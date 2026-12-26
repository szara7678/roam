import * as T from 'three';
import earcut from 'earcut';
import { absolute } from './elevation/elevation.js';
import { corners } from './layout.js';
import sunset from './assets/sunset.jpg';
import cloudy from './assets/cloudy.jpg';
import sky from './assets/sky.jpg';
import stone from './assets/stone.jpg';
import asphalt from './assets/road.jpg';
import grass from './assets/grass.jpg';
import path from './assets/path.jpg';

export const photos = {};
export async function preload() {
  await Promise.all(
    Object.entries({ sky, sunset, cloudy, stone, asphalt, grass, path }).map(
      ([key, src]) =>
        new Promise((resolve, reject) => {
          const img = new Image();
          img.onerror = () => reject(Error('재질 불러오기 오류 ' + key));
          img.onload = () => {
            const c = document.createElement('canvas');
            c.width = img.width;
            c.height = img.height;
            c.getContext('2d').drawImage(img, 0, 0);
            const t = (photos[key] = new T.CanvasTexture(c));
            t.colorSpace = T.SRGBColorSpace;
            t.wrapS = t.wrapT = T.RepeatWrapping;
            t.anisotropy = 8;
            resolve();
          };
          img.src = src;
        }),
    ),
  );
}
// Split a convex face wherever the DEM triangle changes. Coordinates stay in the
// shared metric frame so that adjacent windows also share texture coordinates.
function split(p, axis, s, emit) {
  const left = [],
    right = [];
  let prev = p.at(-1),
    a = (axis === 2 ? prev[0] + prev[1] : prev[axis]) - s;
  for (const v of p) {
    const b = (axis === 2 ? v[0] + v[1] : v[axis]) - s;
    if (a * b < 0) {
      const u = a / (a - b),
        cross = [prev[0] + (v[0] - prev[0]) * u, prev[1] + (v[1] - prev[1]) * u];
      if (axis !== 2) cross[axis] = s;
      left.push(cross);
      right.push(cross);
    }
    if (b <= 0) left.push(v);
    if (b >= 0) right.push(v);
    a = b;
    prev = v;
  }
  if (left.length > 2) emit(left);
  if (right.length > 2) emit(right);
}
function cutFace(p, emit, step) {
  let x = Infinity,
    z = Infinity,
    X = -Infinity,
    Z = -Infinity,
    D = -Infinity,
    d = Infinity;
  for (const [a, b] of p) {
    x = Math.min(a, x);
    z = Math.min(b, z);
    X = Math.max(a, X);
    Z = Math.max(b, Z);
    d = Math.min(d, a + b);
    D = Math.max(D, a + b);
  }
  if (X - x < 0.0001 || Z - z < 0.0001) return;
  const i = Math.floor((x + 0.00001) / step),
    j = Math.floor((z + 0.00001) / step),
    k = Math.ceil((X - 0.00001) / step),
    l = Math.ceil((Z - 0.00001) / step);
  if (k - i > 1) return split(p, 0, step * Math.floor((i + k) / 2), (q) => cutFace(q, emit, step));
  if (l - j > 1) return split(p, 1, step * Math.floor((j + l) / 2), (q) => cutFace(q, emit, step));
  const s = (i + j + 1) * step;
  if (d < s && D > s) return split(p, 2, s, emit);
  emit(p);
}
function terrainMaterial(tex, cpu, water) {
  const mat = new T.MeshStandardMaterial({
    map: tex || null,
    roughness: water ? 0.19 : 0.89,
    metalness: water ? 0.18 : 0,
    vertexColors: true,
    side: T.DoubleSide,
  });
  mat.userData.wettable = [photos.asphalt, photos.stone, photos.path].includes(tex);
  mat.userData.rain = { value: 0 };
  if (!cpu) {
    if (tex) {
      mat.bumpMap = tex;
      mat.bumpScale = tex === photos.asphalt ? 0.008 : 0.024;
    }
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.geRain = mat.userData.rain;
      shader.vertexShader =
        'varying vec3 geWorld;\n' +
        shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\ngeWorld = position;');
      shader.fragmentShader =
        'uniform float geRain; varying vec3 geWorld;\n' +
        shader.fragmentShader.replace(
          '#include <color_fragment>',
          `#include <color_fragment>
    vec2 geXZ = geWorld.xz;
    float gePatch = sin(geXZ.x*.42+sin(geXZ.y*.54))*sin(geXZ.y*.36+geXZ.x*.2);
    float geDist = distance(cameraPosition,geWorld);
    float geGrain=fract(52.982*fract(dot(floor(geXZ*120.), vec2(.06711,.005838))));
    diffuseColor.rgb *= .97 + .056*gePatch + .124*(geGrain-.5)*(1.-smoothstep(1.,9.,geDist));
    ${water ? 'float geWave=sin(geXZ.x*5.2+sin(geXZ.y*4.5))*sin(geXZ.y*9.8);diffuseColor.rgb+=vec3(.11,.17,.21)*(geWave+.6);' : ''}`,
        );
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
      roughnessFactor=mix(roughnessFactor, .135+.35*smoothstep(-.7,.38,gePatch),geRain);
      diffuseColor.rgb*=1.-.24*geRain;`,
      );
    };
    mat.customProgramCacheKey = () => (water ? 'ripples' : 'paved');
  }
  return mat;
}
export function ground(scene, l) {
  const cut = (p, emit) => cutFace(p, emit, l.mesh.step || 10);
  const [x0, z0, x1, z1] = l.bounds,
    cx = (x0 + x1) / 2,
    cz = (z0 + z1) / 2;
  const fields = new Map(),
    color = new T.Color();
  const layers = {
    base: ['stone', 5, '#d0cdc4'],
    plaza: ['stone', 4.7, '#fff8ef'],
    park: ['grass', 8, '#bad980'],
    water: [null, 1, '#478398'],
    footway: ['path', 2.9, '#f1f1e9'],
    road: ['asphalt', 6, '#f3f5ff'],
    line: [null, 1, '#f6f6eb'],
    crossing: [null, 3.2, '#ffffff'],
  };
  for (const [id, [name, repeat, c]] of Object.entries(layers)) {
    const mat = terrainMaterial(photos[name], scene.cpu, id === 'water');
    let v = [],
      u = [],
      co = [],
      index = [];
    function flush() {
      if (!v.length) return;
      const g = new T.BufferGeometry();
      for (const [key, arr, size] of [
        ['position', v, 3],
        ['uv', u, 2],
        ['color', co, 3],
      ])
        g.setAttribute(key, new T.Float32BufferAttribute(arr, size));
      g.setIndex(index);
      g.computeVertexNormals();
      const m = new T.Mesh(g, mat);
      m.receiveShadow = true;
      m.name = '지면 ' + id;
      m.userData.semantic =
        { plaza: 'sidewalk', footway: 'sidewalk', base: 'ground', line: 'marking' }[id] || id;
      scene.add(m);
      v = [];
      u = [];
      co = [];
      index = [];
    }
    function poly(p, y, tint = c) {
      const first = v.length / 3;
      color.set(tint);
      for (const [x, z] of p) {
        v.push(x, l.height(x, z) + y, z);
        u.push(x / repeat, -z / repeat);
        co.push(color.r, color.g, color.b);
      }
      for (let i = 2; i < p.length; i++) index.push(first, first + i, first + i - 1);
      if (v.length >= 170000) flush();
    }
    fields.set(id, { flush, poly });
  }
  // Terrain mesh is also passed directly to Rapier.
  const mesh = l.mesh;
  const base = fields.get('base');
  const mountain = l.center && l.height(cx, cz) > 80;
  for (let i = 0; i < mesh.faces.length; i += 3) {
    const pts = [];
    for (let j = 2; j >= 0; j--) {
      const k = mesh.faces[i + j] * 3;
      pts.push([mesh.vertices[k], mesh.vertices[k + 2]]);
    }
    const h = mesh.vertices[mesh.faces[i] * 3 + 1];
    if (mountain && h > 78) fields.get('park').poly(pts, -0.004, '#b6cf79');
    else base.poly(pts, -0.004);
  }
  for (const f of l.polygons) {
    const layer = fields.get(f.kind);
    if (!layer || f.crossing) continue;
    const p = f.points,
      paths = [p, ...(f.holes || [])],
      flat = paths.flat();
    let n = p.length;
    const holes = (f.holes || []).map((r) => {
      const i = n;
      n += r.length;
      return i;
    });
    const put = (q) =>
      layer.poly(q, f.top + (f.bridge ? 0.037 : 0), f.style === 'cycleway' ? '#d28875' : undefined);
    if (f.kind === 'road' || f.kind === 'footway') cut(p, put);
    else {
      const idx = earcut(flat.flat(), holes);
      for (let i = 0; i < idx.length; i += 3) cut([flat[idx[i]], flat[idx[i + 1]], flat[idx[i + 2]]], put);
    }
  }
  const lines = fields.get('line');
  for (const r of l.roadDetails) {
    const { x, z, d, w, yaw } = r,
      c = Math.cos(yaw),
      s = Math.sin(yaw),
      extra = r.bridge ? 0.037 : 0;
    const paint = (a, b, W, D, col, y = 0.044) =>
      cut(corners({ x: x + a * c + b * s, z: z - a * s + b * c, w: W, d: D, yaw }), (p) =>
        (r.crossing && y === 0.064 ? fields.get('crossing') : lines).poly(p, y + extra, col),
      );
    if (r.crossing) {
      for (let b = -d / 2 + 0.36; b < d / 2; b += 0.93) paint(0, b, w, 0.47, '#f4f1e7', 0.064);
      for (const side of [-1, 1]) {
        paint(0, side * (d / 2 + 0.53), Math.min(2.6, w - 0.3), 0.56, '#ecb332', 0.07);
        for (let i = -5; i <= 5; i++) paint(i * 0.2, side * (d / 2 + 0.52), 0.056, 0.44, '#ffe088', 0.074);
      }
    } else if (d > 2.7) {
      const lanes = Math.max(1, Math.min(9, Number(r.lanes) || Math.round(w / 3.45)));
      for (const a of [-1, 1]) paint((w / 2 - 0.22) * a, 0, 0.105, d, a === -1 ? '#e0b663' : '#d6d7ce', 0.033);
      // Graphic arrows indicate the nominal local direction on wide streets.
      // They are deliberately omitted from the routing graph.
      if (d > 22 && lanes >= 2 && w / lanes > 2.5) {
        const shape = [
          [-0.1, -2.05],
          [0.1, -2.05],
          [0.1, 0.54],
          [0.5, 0.19],
          [0.57, 0.44],
          [0, 2.05],
          [-0.57, 0.44],
          [-0.5, 0.19],
          [-0.1, 0.54],
        ];
        const ids = earcut(shape.flat());
        for (const side of [-1, 1]) {
          const a = side * (w / 2 - (w / lanes) * 0.5);
          const b = -side * (d / 2 - 7);
          const ax = x + a * c + b * s,
            az = z - a * s + b * c;
          if (
            Math.hypot(ax - cx, az - cz) > 195 ||
            l.crossings.some((q) => Math.hypot(ax - q.x, az - q.z) < q.d / 2 + 3)
          )
            continue;
          const pts = shape.map(([i, j]) => [ax + side * (c * i + s * j), az + side * (c * j - s * i)]);
          for (let k = 0; k < ids.length; k += 3)
            cut(
              ids.slice(k, k + 3).map((i) => pts[i]),
              (p) => lines.poly(p, 0.042 + extra, '#efece1'),
            );
        }
      }
      for (let i = 1; i < lanes; i++) {
        const a = -w / 2 + (i * w) / lanes;
        for (let b = -d / 2 + 1.35; b < d / 2; b += 6.6)
          paint(a, b, 0.14, Math.min(3.25, d - 2 * b), '#e9ebe6', 0.035);
      }
    }
  }
  // Tactile warning tiles are visual only. Curb blocks below match the same
  // physical descriptors as Rapier, SDF and USD, including ramp shoulders.
  for (const { x, z, yaw, w, roadSide } of l.curbCuts || []) {
    if (Math.hypot(x - cx, z - cz) > 204) continue;
    const c = Math.cos(yaw),
      s = Math.sin(yaw),
      n = Math.floor(Math.min(3.2, w - 0.18) / 0.31);
    const tile = (a, b, W, D, y, color) =>
      cut(corners({ x: x + c * a + s * b, z: z - s * a + c * b, w: W, d: D, yaw }), (p) =>
        lines.poly(p, y, color),
      );
    for (let j = 0; j < n; j++) {
      const b = (j + 0.5 - n / 2) * 0.31;
      for (const r of [0.42, 0.73]) {
        tile(-r * roadSide, b, 0.302, 0.302, 0.078, '#edb230');
        if (Math.hypot(x - cx, z - cz) < 95)
          for (let k = -1; k <= 1; k++) tile(-r * roadSide, b + k * 0.085, 0.23, 0.025, 0.081, '#ffda78');
      }
    }
  }
  const curbs = l.boxes.filter((o) => o.kind === 'curb');
  if (curbs.length) {
    const mat = new T.MeshStandardMaterial({ roughness: 0.78 });
    const mesh = new T.InstancedMesh(new T.BoxGeometry(1, 1, 1), mat, curbs.length);
    const v = new T.Object3D();
    curbs.forEach((q, i) => {
      v.position.set(q.x, l.height(q.x, q.z) + q.y, q.z);
      v.rotation.y = q.yaw;
      v.scale.set(q.w, q.h, Math.max(0.01, q.d - 0.009));
      v.updateMatrix();
      mesh.setMatrixAt(i, v.matrix);
      mesh.setColorAt(i, color.set(q.color).multiplyScalar(0.84 + 0.14 * (i % 3)));
    });
    mesh.name = '보차도 경계석';
    mesh.userData.semantic = 'curb';
    mesh.receiveShadow = mesh.castShadow = true;
    scene.add(mesh);
  }
  for (const v of fields.values()) v.flush();
  // Real skyline profile outside the active simulation window, sampled at lower LOD.
  const pos = [],
    ind = [],
    col = [];
  const N = 196,
    D = 58;
  for (let i = 0; i <= D; i++)
    for (let j = 0; j < N; j++) {
      const angle = (2 * Math.PI * j) / N,
        a = Math.cos(angle),
        b = Math.sin(angle);
      const edge = Math.min(496 / Math.abs(a), 616 / Math.abs(b)),
        r = edge + (10000 - edge) * Math.pow(i / D, 1.43),
        x = cx + a * r,
        z = cz + b * r;
      const h = i ? absolute(x, z) : l.height(x, z) - 2;
      pos.push(x, h, z);
      const normal = (absolute(x + 20, z + 14) - absolute(x - 20, z - 14)) / 45;
      color.set(h > 95 ? '#456353' : '#657c78').multiplyScalar(1.04 - Math.max(-0.45, Math.min(0.42, normal)));
      color.lerp(new T.Color('#d5e4ed'), 0.28 + 0.7 * (1 - Math.exp(-r / 4350)));
      col.push(color.r, color.g, color.b);
      if (i) {
        const k = i * N + j,
          s = i * N + ((j + 1) % N);
        ind.push(k, s, k - N, s, s - N, k - N);
      }
    }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new T.Float32BufferAttribute(col, 3));
  g.setIndex(ind);
  const ridge = new T.Mesh(g, new T.MeshBasicMaterial({ fog: false, side: T.DoubleSide, vertexColors: true }));
  ridge.userData.semantic = 'ground';
  scene.add(ridge);
}
