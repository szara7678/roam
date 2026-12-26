import * as T from 'three';
import earcut from 'earcut';
import { absolute } from './elevation/elevation.js';
import { corners } from './layout.js';
import { bakeStreetMaterials } from './pavement.js';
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
  mat.userData.wettable = [
    photos.asphalt,
    photos.stone,
    photos.path,
    photos.granite,
    photos.traffic,
    photos.paint,
    photos.grate,
    photos.cover,
    photos.tactile,
  ].includes(tex);
  mat.userData.rain = { value: 0 };
  if (!cpu) {
    if (tex) {
      mat.bumpMap = tex;
      mat.bumpScale =
        tex === photos.traffic || tex === photos.paint ? 0.006 : tex === photos.tactile ? 0.009 : 0.018;
    }
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.geRain = mat.userData.rain;
      shader.vertexShader =
        'varying vec3 geWorld;\n' +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\ngeWorld = position;',
        );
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
  bakeStreetMaterials(photos);
  const cut = (p, emit) => cutFace(p, emit, l.mesh.step || 10);
  const [x0, z0, x1, z1] = l.bounds,
    cx = (x0 + x1) / 2,
    cz = (z0 + z1) / 2;
  const fields = new Map(),
    color = new T.Color();
  const layers = {
    base: ['granite', 7.5, '#d9d7d2'],
    plaza: ['granite', 8.4, '#f3f1ed'],
    park: ['grass', 8, '#bad980'],
    water: [null, 1, '#478398'],
    footway: ['path', 2.5, '#fffefd'],
    bike: ['asphalt', 4, '#ffffff'],
    road: ['traffic', 6, '#fffeff'],
    line: ['paint', 3, '#f6f6eb'],
    crossing: ['paint', 3.2, '#ffffff'],
    warning: ['tactile', 0.3, '#ffffff'],
    plazaDrain: ['grate', 1, '#ffffff'],
    drain: ['grate', 1, '#e1dfda'],
    cover: ['cover', 1, '#ffffff'],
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
        {
          plaza: 'sidewalk',
          footway: 'sidewalk',
          base: 'ground',
          line: 'marking',
          bike: 'sidewalk',
          warning: 'marking',
          plazaDrain: 'sidewalk',
          drain: 'road',
          cover: 'road',
        }[id] || id;
      scene.add(m);
      v = [];
      u = [];
      co = [];
      index = [];
    }
    function poly(p, y, tint = c, coords) {
      const first = v.length / 3;
      color.set(tint);
      for (const [x, z] of p) {
        v.push(x, l.height(x, z) + y, z);
        if (coords) u.push(...coords(x, z));
        else u.push(x / repeat, -z / repeat);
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
  const pigment = new T.Color().setRGB(2.26, 0.55, 0.34);
  let motorIndex = 0;
  for (const f of l.polygons) {
    const road = f.kind === 'road' ? l.motorways[motorIndex++] : null;
    const bike = f.style === 'cycleway';
    const layer = fields.get(bike ? 'bike' : f.kind);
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
    // Align tire wear with the mapped road frame. Indexing follows the order
    // in which layout.js appends both polygons and motorway descriptors.
    let coords;
    if (road?.w > 2.1) {
      const r = road;
      const c = Math.cos(r.yaw),
        s = Math.sin(r.yaw);
      const lanes = Math.max(1, Math.min(9, Number(r.lanes) || Math.round(r.w / 3.45)));
      coords = (x, z) => [
        ((((x - r.x) * c - (z - r.z) * s) / r.w + 0.5) * lanes) / 2,
        -(x * s + z * c) / 8.9,
      ];
    }
    const put = (q) => {
      // Dedicated cycle tracks use pigmented asphalt. A small visual offset
      // keeps overlapping sidewalk layers from fighting in the depth buffer.
      if (bike) {
        layer.poly(q, f.top + 0.004 + (f.bridge ? 0.037 : 0), pigment);
      } else layer.poly(q, f.top + (f.bridge ? 0.037 : 0), undefined, coords);
    };
    if (f.kind === 'road' || f.kind === 'footway') cut(p, put);
    else {
      const idx = earcut(flat.flat(), holes);
      for (let i = 0; i < idx.length; i += 3) cut([flat[idx[i]], flat[idx[i + 1]], flat[idx[i + 2]]], put);
    }
  }
  const lines = fields.get('line');
  // Local coordinates stay continuous across DEM triangle boundaries.
  function patch(id, x, z, y, w, d, yaw, U = 1, V = 1, round = false) {
    const c = Math.cos(yaw),
      s = Math.sin(yaw);
    const uv = (a, b) => [
      (((a - x) * c - (b - z) * s) / w) * U + 0.5 * U,
      (-((a - x) * s + (b - z) * c) / d) * V - 0.5 * V,
    ];
    const p = round
      ? Array.from({ length: 24 }, (_, i) => [
          x + w * 0.5 * Math.cos((i * Math.PI) / 12),
          z + d * 0.5 * Math.sin((i * Math.PI) / 12),
        ])
      : corners({ x, z, w, d, yaw });
    cut(p, (q) => fields.get(id).poly(q, y, undefined, uv));
  }
  // Inlaid drainage along the existing central plaza furniture rows.
  if (l.central)
    for (const side of [-1, 1]) {
      const x = side > 0 ? 9.41 : -10.97;
      patch('plazaDrain', x, -16, 0.014, 0.17, 469, 0.016, 1, 560);
      for (const offset of [-0.215, 0.215]) {
        cut(corners({ x: x + offset, z: -16, w: 0.257, d: 469, yaw: 0.016 }), (p) =>
          fields.get('plaza').poly(p, 0.014, '#a2a2a0'),
        );
      }
    }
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
        const j = side * (d / 2 + 0.53),
          tx = x + s * j,
          tz = z + c * j;
        if (
          !(l.curbCuts || []).some(
            (q) => Math.hypot(q.x - cx, q.z - cz) <= 204 && Math.hypot(tx - q.x, tz - q.z) < 1.65,
          )
        ) {
          const n = Math.min(9, Math.floor((w - 0.3) / 0.3));
          patch('warning', tx, tz, 0.072 + extra, n * 0.3, 0.6, yaw, n, 2);
        }
      }
    } else if (d > 2.7) {
      const lanes = Math.max(1, Math.min(9, Number(r.lanes) || Math.round(w / 3.45)));
      for (const a of [-1, 1])
        paint((w / 2 - 0.22) * a, 0, 0.105, d, a === -1 ? '#ffbf42' : '#e2e1da', 0.033);
      // Flush hardware is decorative. Keep it below all lane paint and
      // sidewalks, with no extra surfaces in the physics or navigation meshes.
      if (d > 14 && w > 5.5 && !r.bridge && Math.hypot(x - cx, z - cz) < d / 2 + 195) {
        const offset = w / 2 - 0.5;
        for (let j = -d / 2 + 9; j < d / 2 - 2; j += 22) {
          patch('drain', x + c * offset + s * j, z - s * offset + c * j, 0.031, 0.37, 0.74, yaw);
        }
        if (d > 22) {
          const a = w * 0.5 - (0.55 * w) / lanes;
          for (let j = -d / 2 + 16; j < d / 2 - 3; j += 51)
            patch('cover', x + c * a + s * j, z - s * a + c * j, 0.032, 0.705, 0.705, yaw, 1, 1, true);
        }
      }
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
    if (n > 0)
      patch('warning', x - c * 0.575 * roadSide, z + s * 0.575 * roadSide, 0.079, 0.62, n * 0.31, yaw, 2, n);
  }
  const curbs = l.boxes.filter((o) => o.kind === 'curb');
  if (curbs.length) {
    const mat = new T.MeshStandardMaterial({ roughness: 0.78, map: photos.stone });
    const mesh = new T.InstancedMesh(new T.BoxGeometry(1, 1, 1), mat, curbs.length);
    const v = new T.Object3D();
    curbs.forEach((q, i) => {
      v.position.set(q.x, l.height(q.x, q.z) + q.y, q.z);
      v.rotation.y = q.yaw;
      v.scale.set(q.w, q.h, Math.max(0.01, q.d - 0.009));
      v.updateMatrix();
      mesh.setMatrixAt(i, v.matrix);
      mesh.setColorAt(i, color.set(q.color).multiplyScalar(1.54 + 0.12 * (i % 3)));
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
      color
        .set(h > 95 ? '#456353' : '#657c78')
        .multiplyScalar(1.04 - Math.max(-0.45, Math.min(0.42, normal)));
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
  const ridge = new T.Mesh(
    g,
    new T.MeshBasicMaterial({ fog: false, side: T.DoubleSide, vertexColors: true }),
  );
  ridge.userData.semantic = 'ground';
  scene.add(ridge);
}
