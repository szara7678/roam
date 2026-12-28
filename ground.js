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
import { streetSurfaces } from './street-materials.js';
import crown from './assets/crown.jpg';
import elevations from './assets/elevations.jpg';
import district from './assets/district.jpg';
import streetShops from './assets/street-shops.jpg';
import commuters from './assets/commuters.jpg';
import pedestrians from './assets/pedestrians.jpg';
import { setActorSheet } from './models.js';

export const photos = {};
export async function preload() {
  await Promise.all(
    Object.entries({ sky, sunset, cloudy, stone, asphalt, grass, path, streetShops, crown, district, elevations, commuters, pedestrians }).map(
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
  setActorSheet(photos.commuters.image, photos.pedestrians.image);
  exposePanoramas();
}
// Register the panorama with the light vector, then expose the same canvas to
// the sky dome, window reflections, environment map and CPU pinhole camera.
// Bake once at startup. Broad clipped patches in the cloudy and sunset source
// are reconstructed with cloud detail from the clear-sky photograph.
function exposePanoramas() {
  const w = 2048,
    h = 512;
  const pixels = (t) => t.image.getContext('2d').getImageData(0, 0, w, h);
  const day = pixels(photos.sky).data;
  const clamp = (x) => Math.min(1, Math.max(0, x));
  for (const [mode, t] of [photos.sky, photos.sunset, photos.cloudy].entries()) {
    const photo = pixels(t),
      p = photo.data;
    const angle = mode === 1 ? Math.atan2(-80, 106) : mode === 0 ? Math.atan2(-49, -49) : Math.atan2(35, -53);
    const shift = Math.round(208 - (angle * w) / (2 * Math.PI));
    const azimuth = Float32Array.from({ length: w }, (_, x) => Math.cos((x / w - 0.5) * 2 * Math.PI - angle));
    for (let y = 0; y < h; y++) {
      const alt = (1 - y / h) * Math.PI * 0.5;
      const sin = Math.sin(alt),
        cos = Math.cos(alt);
      const zenith = sin / (sin + 0.27);
      const fade = clamp((sin - 0.015) * 7);
      const high = clamp(sin * 3);
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4,
          k = (y * w + ((x + shift) & 2047)) * 4;
        const r = day[k],
          g = day[k + 1],
          b = day[k + 2];
        const cloud = clamp(1 - (b - r) * 0.014);
        if (mode === 0) {
          // Blue atmospheric gradient with thinning cloud cover towards the horizon.
          // Near-horizon aerosol wash and a brighter anti-solar hemisphere.
          const glare = 0.5 + 0.5 * azimuth[x] * cos;
          const clarity = 0.81 + 0.12 * high - 0.075 * glare;
          p[i] = (1 - clarity) * r + clarity * (223 - 136 * zenith + glare * 8) + 8 * cloud;
          p[i + 1] = (1 - clarity) * g + clarity * (232 - 89 * zenith + glare * 6) + 7 * cloud;
          p[i + 2] = (1 - clarity) * b + clarity * (248 - 46 * zenith + glare * 4) + 5 * cloud;
        } else if (mode === 1) {
          const facing = azimuth[x] * cos;
          const aureole = clamp((facing - 0.58) * 2.38);
          const arc = clamp(1 - Math.abs(sin - 0.145) * 3.2);
          const bronzed = cloud * fade * (0.76 + 0.24 * high);
          const backlit = (r + g + b) / 765;
          const amber = aureole * arc;
          // Pink horizon, cool upper sky, brighter cloud edges toward the sun.
          const intensity = bronzed * (backlit - 0.58) * 118;
          p[i] = p[i] * 0.17 + 0.83 * (247 - 222 * zenith + 92 * amber) + intensity + 35 * bronzed;
          p[i + 1] = p[i + 1] * 0.19 + 0.81 * (206 - 118 * zenith + 48 * amber) + intensity + 3 * bronzed;
          p[i + 2] =
            p[i + 2] * 0.23 + 0.77 * (195 - 24 * zenith - 38 * amber) + intensity * 0.75 - 25 * bronzed;
        } else {
          const lift = (g - 171) * 0.48 * fade;
          const gray = p[i] * 0.23 + 159 - 48 * zenith + lift;
          p[i] = gray - 9;
          p[i + 1] = gray + 2;
          p[i + 2] = gray + 14;
        }
      }
    }
    t.image.getContext('2d').putImageData(photo, 0, 0);
    t.needsUpdate = true;
  }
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
    photos.plazaStone,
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
    float gePatch = .45*sin(geXZ.x*.42+sin(geXZ.y*.54))*sin(geXZ.y*.36+geXZ.x*.2);
    gePatch += .26*sin(geXZ.x*1.71+geXZ.y*.63+2.1*sin(geXZ.y*.46));
    gePatch += .19*sin(geXZ.y*2.42-geXZ.x*3.15+1.6*sin(geXZ.x*1.86));
    gePatch += .10*sin(geXZ.x*5.21+geXZ.y*7.86+2.2*cos(geXZ.y*7.98));
    float geDist = distance(cameraPosition,geWorld);
    float geGrain=fract(52.982*fract(dot(floor(geXZ*120.), vec2(.06711,.005838))));
    diffuseColor.rgb *= .982 + .14*gePatch + .124*(geGrain-.5)*(1.-smoothstep(1.,9.,geDist));
    ${water ? 'float geWave=sin(geXZ.x*5.2+sin(geXZ.y*4.5))*sin(geXZ.y*9.8);diffuseColor.rgb+=vec3(.11,.17,.21)*(geWave+.6);' : ''}`,
        );
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
      roughnessFactor=mix(roughnessFactor-.083*gePatch, .153+.32*smoothstep(-.47,.34,gePatch),geRain);
      diffuseColor.rgb*=1.-.24*geRain;`,
      );
    };
    mat.customProgramCacheKey = () => (water ? 'ripples' : 'paved');
  }
  return mat;
}
export function ground(scene, l) {
  bakeStreetMaterials(photos);
  streetSurfaces(photos);
  // Datum for the evening wash lights recessed in the statue plinth.
  scene.plinthY = l.central ? l.height(3, -48) : -10000;
  const cut = (p, emit) => cutFace(p, emit, l.mesh.step || 10);
  const [x0, z0, x1, z1] = l.bounds,
    cx = (x0 + x1) / 2,
    cz = (z0 + z1) / 2;
  const fields = new Map(),
    color = new T.Color();
  const layers = {
    base: ['granite', 7.5, '#d2d6d7'],
    plaza: ['plazaStone', 11.2, '#f5f0e9'],
    field: ['grass', 3.5, '#c3b773'],
    park: ['grass', 8, '#8da87b'],
    water: [null, 1, '#478398'],
    footway: ['path', 2.9, '#edece7'],
    bike: ['asphalt', 4, '#ffffff'],
    road: ['traffic', 6, '#edeff2'],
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
          field: 'ground',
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
        const weather =
          id === 'plaza' || id === 'base' || id === 'road'
            ? 0.974 + 0.025 * Math.cos(x * 0.31 + z * 0.54) + 0.019 * Math.sin(z * 0.91 - x * 0.16)
            : 1;
        co.push(color.r * weather, color.g * weather, color.b * weather);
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
    const cover=l.cover?.((pts[0][0]+pts[1][0]+pts[2][0])/3,(pts[0][1]+pts[1][1]+pts[2][1])/3);
    if(cover===40)fields.get('field').poly(pts,-.004);
    else if(cover===10)fields.get('park').poly(pts,-.004,'#779460');
    else if([20,30,90,95,100].includes(cover))fields.get('park').poly(pts,-.004);
    else if(cover===80)base.poly(pts,-.004,'#6f9eae');
    else if (!cover && mountain && h > 78) fields.get('park').poly(pts, -0.004, '#b6cf79');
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
    if (l.central && f.kind === 'plaza') {
      // Follow the long edge of the square, rather than magnetic north.
      coords = (x, z) => [(x - 0.016 * z) / 16.0, -(z + 0.016 * x) / 9.6];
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
    const mat = new T.MeshStandardMaterial({ roughness: 0.78, map: photos.stone, vertexColors: true });
    // The stone plate covers several paving slabs. A kerb exposes one
    // narrow course along Z, with a darker lower edge at the asphalt.
    const block = new T.BoxGeometry(1, 1, 1);
    const { position, normal, uv } = block.attributes;
    const tint = [];
    for (let i = 0; i < position.count; i++) {
      const top = Math.abs(normal.getY(i)) > 0.5;
      const side = Math.abs(normal.getX(i)) > 0.5;
      const u = (top ? position.getX(i) : position.getY(i)) + 0.5;
      const v = (side || top ? position.getZ(i) : position.getX(i)) + 0.5;
      uv.setXY(i, 0.025 + u * 0.128, 0.014 + v * (top || side ? 0.78 : 0.137));
      const light = position.getY(i) < 0 ? 0.39 : top ? 1.05 : 0.94;
      tint.push(light, light, light);
    }
    block.setAttribute('color', new T.Float32BufferAttribute(tint, 3));
    const mesh = new T.InstancedMesh(block, mat, curbs.length);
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
  // Concentrate azimuth samples on the actual GLO-30 northern ridgeline.
  // Keep all high-frequency canopy variation outside the physics tile.
  const N = l.central ? 576 : 196,
    D = l.central ? 112 : 58;
  const forest = new T.Color(0x2e4b45),
    stone = new T.Color(0xb3aba3);
  const haze = new T.Color('#a5bed3'),
    random = (i, j) => {
      const v = Math.sin(i * 791.1 + j * 593.7) * 34913;
      return v - Math.floor(v);
    };
  for (let i = 0; i <= D; i++)
    for (let j = 0; j < N; j++) {
      const u = (2 * Math.PI * j) / N - Math.PI;
      const angle = l.central ? u - 0.81 * Math.sin(u) - Math.PI / 2 : (2 * Math.PI * j) / N,
        a = Math.cos(angle),
        b = Math.sin(angle);
      const edge = Math.min(496 / Math.abs(a), 616 / Math.abs(b)),
        r = edge + (10000 - edge) * Math.pow(i / D, 1.43),
        x = cx + a * r,
        z = cz + b * r;
      const h = i ? absolute(x, z) : l.height(x, z) - 2;
      const wooded = l.central && h > 96 && i > 0;
      const grain = random(i, j);
      pos.push(x, h + (wooded ? (grain - 0.45) * 5 : 0), z);
      const normal = (absolute(x + 20, z + 14) - absolute(x - 20, z - 14)) / 45;
      color
        .set(h > 95 ? '#456353' : '#657c78')
        .multiplyScalar(1.04 - Math.max(-0.45, Math.min(0.42, normal)));
      if (wooded) {
        const dx = (absolute(x + 14, z) - absolute(x - 14, z)) / 28;
        const dz = (absolute(x, z + 15) - absolute(x, z - 15)) / 30;
        const slope = Math.hypot(dx, dz),
          sun = Math.max(0.26, Math.min(1.35, (0.89 - 0.66 * dx - 0.53 * dz) / Math.hypot(1, slope)));
        color
          .copy(forest)
          .lerp(stone, Math.min(0.9, Math.max(0, (slope - 0.65) * 1.38 + (grain - 0.52) * 0.31)));
        color.multiplyScalar((0.79 + 0.41 * grain) * sun);
        color.lerp(haze, 0.064 + 0.23 * (1 - Math.exp(-r / 6100)));
      } else color.lerp(haze, 0.08 + 0.47 * (1 - Math.exp(-r / 6200)));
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
