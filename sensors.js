// Every class is assigned before rasterization. RGB, optical Z and object class
// share the same triangle, alpha cutout, projection and visibility decision.
import { zlibSync, strToU8 } from 'fflate';
export const classes = [
  ['sky', '하늘', '#759bd8'],
  ['ground', '지면', '#9fa8af'],
  ['road', '차도', '#6d578e'],
  ['sidewalk', '보행로', '#bd81cd'],
  ['crossing', '횡단보도', '#fff7d0'],
  ['marking', '노면 표시', '#f2b441'],
  ['curb', '경계석', '#ef7644'],
  ['park', '녹지', '#9fca65'],
  ['water', '수면', '#196eb6'],
  ['building', '건물', '#444e61'],
  ['vegetation', '나무', '#23896a'],
  ['fixture', '시설물', '#747d88'],
  ['sign', '표지판', '#fece42'],
  ['signal', '신호등', '#ff633b'],
  ['monument', '기념물', '#d7a375'],
  ['pedestrian', '보행자', '#ff4278'],
  ['vehicle', '차량', '#2bdfe2'],
  ['obstacle', '놓은 물체', '#fa3d32'],
  ['warehouse', '공장 시설', '#8d7463'],
  ['unknown', '기타', '#bbc1c6'],
].map(([key, name, color], id) => ({ id, key, name, color }));
export const classId = Object.fromEntries(classes.map((c) => [c.key, c.id]));
const w = 320,
  h = 180,
  f = h / 2 / Math.tan((35 * Math.PI) / 180);
export const calibration = {
  schema: 'roam-camera-1',
  width: w,
  height: h,
  projection: 'pinhole',
  distortion: [],
  K: [
    [f, 0, 159.5],
    [0, f, 89.5],
    [0, 0, 1],
  ],
  center: 'integer pixel coordinates, top left = (0,0)',
  axes: 'Optical frame x right, y down, z forward. cameraToWorld is a row-major 4x4 matrix into east/up/south in metres.',
  rgb: 'JPEG sRGB, forward camera, software rasterizer',
  depth: 'uint16 grayscale PNG, optical z in mm. 0 = sky, out of range (>65 m), or invalid. Near 0.06 m.',
  semantic:
    'uint8 grayscale PNG, values = class id, includes objects beyond 65 m. Crossing = striped paint. Synthetic classes, no instance IDs.',
  classes,
};
const crcLut = Uint32Array.from({ length: 256 }, (_, i) => {
  let c = i;
  for (let j = 0; j < 8; j++) c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0);
  return c;
});
function chunk(s, a) {
  const o = new Uint8Array(12 + a.length),
    d = new DataView(o.buffer);
  d.setUint32(0, a.length);
  o.set(strToU8(s), 4);
  o.set(a, 8);
  let c = 0xffffffff;
  for (let i = 4; i < 8 + a.length; i++) c = crcLut[(c ^ o[i]) & 255] ^ (c >>> 8);
  d.setUint32(8 + a.length, ~c);
  return o;
}
export function grayscale(a) {
  const b = a.BYTES_PER_ELEMENT,
    header = new Uint8Array(13),
    hv = new DataView(header.buffer);
  hv.setUint32(0, w);
  hv.setUint32(4, h);
  header[8] = b * 8;
  const raw = new Uint8Array((w * b + 1) * h);
  for (let j = 0, k = 0, i = 0; j < h; j++) {
    raw[k++] = 0;
    for (let x = 0; x < w; x++, i++) {
      if (b === 2) raw[k++] = a[i] >>> 8;
      raw[k++] = a[i] & 255;
    }
  }
  const pieces = [
    [137, 80, 78, 71, 13, 10, 26, 10],
    chunk('IHDR', header),
    chunk('IDAT', zlibSync(raw, { level: 2 })),
    chunk('IEND', new Uint8Array()),
  ];
  const out = new Uint8Array(pieces.reduce((s, p) => s + p.length, 0));
  let k = 0;
  for (const p of pieces) {
    out.set(p, k);
    k += p.length;
  }
  return out;
}
export function attach(row, shots, n, obs) {
  const key = String(n).padStart(6, '0');
  row.cameraToWorld = obs.pose;
  row.weather = obs.weather;
  row.rgb = 'rgb/' + key + '.jpg';
  row.depth = 'depth/' + key + '.png';
  row.semantic = 'semantic/' + key + '.png';
  shots[row.rgb] = [
    Uint8Array.from(atob(obs.canvas.toDataURL('image/jpeg', 0.94).split(',')[1]), (ch) => ch.charCodeAt(0)),
    { level: 0 },
  ];
  for (const channel of ['depth', 'semantic']) shots[row[channel]] = [grayscale(obs[channel]), { level: 0 }];
}
const palette = classes.map((c) => parseInt(c.color.slice(1), 16));
const heat = [0xffe8b0, 0xff9b51, 0xc74574, 0x5a4ea4, 0x1e6784, 0x0f1d35];
export function preview(obs, target, channel) {
  const ctx = target.getContext('2d');
  if (channel === 'rgb') {
    ctx.drawImage(obs.canvas, 0, 0);
    return;
  }
  const bitmap = ctx.createImageData(w, h),
    v = bitmap.data;
  for (let i = 0; i < w * h; i++) {
    if (channel === 'semantic') {
      const c = palette[obs.semantic[i]];
      v[i * 4] = c >> 16;
      v[i * 4 + 1] = (c >> 8) & 255;
      v[i * 4 + 2] = c & 255;
    } else if (obs.depth[i]) {
      const u = Math.min(4.999, Math.log1p(obs.depth[i] * 0.001) * 1.194),
        k = Math.floor(u);
      for (let j = 0; j < 3; j++) {
        const shift = 16 - j * 8;
        v[i * 4 + j] = ((heat[k] >> shift) & 255) * (1 - u + k) + ((heat[k + 1] >> shift) & 255) * (u - k);
      }
    }
    v[i * 4 + 3] = 255;
  }
  ctx.putImageData(bitmap, 0, 0);
}
