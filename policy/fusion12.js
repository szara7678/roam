// Front camera + laser policy for the v1.2 local trials. Camera construction
// consumes geometry. The predictor below only consumes sensor buffers and speed.
import weights from './fusion12.json' with { type: 'json' };

const W = 48,
  H = 24,
  F = (W / 320) * (90 / Math.tan((35 * Math.PI) / 180));
const eye = 0.5705,
  ahead = 0.35807;
const tan = Math.tan(0.09),
  cy = H * 0.5 - F * tan;
const sat = (x) => Math.max(0, Math.min(1, x));
const colors = [0x34465a, 0xab8461, 0x526369, 0x91a597, 0x902e35, 0xe6d9b8, 0x685955, 0x1c2431];
const xRay = Array.from({ length: W }, (_, j) => (j + 0.5 - W / 2) / F);
const yRay = Array.from({ length: H }, (_, i) => (cy - i - 0.5) / F);
const laser = Array.from({ length: 120 }, (_, i) => [
  Math.cos((i * Math.PI) / 60),
  Math.abs(Math.sin((i * Math.PI) / 60)),
]);

// Shifted-principal-point pinhole with a level optical axis. The ground is
// analytic in the tangent plane of the route. Zero means no return.
const floorRGB = new Uint8Array(W * H * 3),
  floorZ = new Float32Array(W * H);
for (let y = 0; y < H; y++) {
  const z = -eye / yRay[y];
  const light = Math.round(158 + 43 * sat(1 - y / H));
  for (let x = 0; x < W; x++) {
    const i = y * W + x;
    if (z > 0 && z <= 30) {
      floorZ[i] = z;
      floorRGB.set([light + 3, light, light - 7], i * 3);
    } else floorRGB.set([light - 45, light - 16, light + 10], i * 3);
  }
}
function blank(scan) {
  if (scan.length !== 120) throw Error('Expected a 120-beam scan in metres');
  return { width: W, height: H, rgb: floorRGB.slice(), depth: floorZ.slice(), scan: Float32Array.from(scan) };
}
export function render12(pose, discs, scan) {
  const frame = blank(scan);
  const { rgb, depth } = frame;
  const sn = Math.sin(pose.yaw),
    cs = Math.cos(pose.yaw);
  for (let j = 0; j < discs.length; j++) {
    const o = discs[j],
      dx = o.x - pose.x,
      dz = o.z - pose.z;
    const z = -dx * sn - dz * cs - ahead,
      r = o.r,
      h = o.h ?? 1.7;
    if (z + r < 0.06 || z - r > 30) continue;
    const lateral = cs * dx - sn * dz;
    if (Math.abs(lateral) > (z * W * 0.5) / F + 1.61 * r) continue;
    const clothes = r <= 0.36 && h >= 1.38 && h < 2.07;
    const color = o.color ?? (clothes ? colors[(o.id ?? j) & 7] : 0x827566);
    const norm = 1 / Math.max(0.06, z);
    const mid = F * lateral * norm + W * 0.5;
    const span = (F * 1.61 * r) / Math.max(0.06, z - r);
    const x1 = Math.min(W, Math.ceil(mid + span));
    for (let x = Math.max(0, Math.floor(mid - span)); x < x1; x++) {
      // Ray against an upright cylinder. The nearest visible surface wins,
      // including occlusion of only part of the body behind a low obstacle.
      const u = xRay[x],
        line = u * lateral + z,
        a = 1 + u * u;
      const q = lateral - u * z,
        d = r * r * a - q * q;
      if (d <= 0) continue;
      let hit = (line - Math.sqrt(d)) / a;
      if (hit < 0.06) hit = (line + Math.sqrt(d)) / a;
      if (hit < 0.06 || hit > 30) continue;
      const top = Math.max(0, Math.ceil(cy - (F * (h - eye)) / hit - 0.5));
      const bottom = Math.min(H, Math.ceil(cy + (F * eye) / hit - 0.5));
      const across = (hit * u - lateral) / r;
      const shade = 0.84 - 0.17 * across + 0.15 * Math.sqrt(Math.max(0, 1 - across * across));
      for (let y = top; y < bottom; y++) {
        const i = y * W + x;
        if (depth[i] > 0 && depth[i] <= hit) continue;
        const t = (eye + hit * yRay[y]) / h;
        let tint = color;
        if (clothes) {
          if (t > 0.828 && Math.abs(across) > 0.5) continue;
          if (t < 0.398 && Math.abs(across) < 0.13) continue;
          if (t > 0.949) tint = 0x392f2d;
          else if (t > 0.833) tint = 0xc59675;
          else if (t < 0.395) tint = 0x384452;
        }
        depth[i] = hit;
        rgb[i * 3] = Math.min(255, ((tint >> 16) & 255) * shade);
        rgb[i * 3 + 1] = Math.min(255, ((tint >> 8) & 255) * shade);
        rgb[i * 3 + 2] = Math.min(255, (tint & 255) * shade);
      }
    }
  }
  return frame;
}

// Each channel is summarized in front, adjacent and outer bands. The image
// features use no class masks. RGB is sampled around the optical horizon to
// avoid counting most ground pixels as motion in the robot's forward path.
export const featureGroups12 = [
  'speed',
  'rgb',
  'rgb',
  'rgb',
  'rgb',
  'rgb',
  'rgb',
  'rgb',
  'rgb',
  'rgb',
  'depth',
  'depth',
  'depth',
  'depth',
  'depth',
  'depth',
  'depth',
  'depth',
  'depth',
  'laser',
  'laser',
  'laser',
  'laser',
  'laser',
  'laser',
  'laser',
  'laser',
  'laser',
];
export function features12(frame, previous = null, speedMps = 0) {
  const { rgb, depth, scan } = frame,
    prev = previous ?? frame;
  const f = new Float64Array(featureGroups12.length);
  f[0] = sat(speedMps * 0.5);
  for (let x = 0; x < W; x++) {
    const u = Math.abs(xRay[x]),
      band = u < 0.26 ? 0 : u < 0.73 ? 1 : 2;
    const weight = band === 0 ? 1 / 10 : band === 1 ? 1 / 18 : 1 / 20;
    let motion = 0,
      chroma = 0,
      shade = 0,
      zmin = 30,
      prevmin = 30;
    for (let y = 5; y <= 12; y++) {
      const i = y * W + x,
        p = 3 * i;
      const r = rgb[p],
        g = rgb[p + 1],
        b = rgb[p + 2];
      motion += Math.abs(r - prev.rgb[p]) + Math.abs(g - prev.rgb[p + 1]) + Math.abs(b - prev.rgb[p + 2]);
      chroma += Math.abs(r - b) + Math.abs(r - g);
      shade += Math.max(0, 174 - (0.25 * r + 0.6 * g + 0.15 * b));
      if (y >= 8 && y <= 11) {
        if (depth[i] > 0) zmin = Math.min(zmin, depth[i]);
        if (prev.depth[i] > 0) prevmin = Math.min(prevmin, prev.depth[i]);
      }
    }
    f[1 + band] += weight * sat(motion / 1400);
    f[4 + band] += weight * sat(chroma / 550);
    f[7 + band] += weight * sat(shade / 1080);
    const inv = sat(1 - zmin / 4);
    f[10 + band] = Math.max(f[10 + band], inv);
    f[13 + band] += weight * inv;
    f[16 + band] += weight * Math.max(-1, Math.min(1, (prevmin - zmin) / 0.85));
  }
  for (let i = 0; i < 120; i++) {
    const [cs, sn] = laser[i];
    if (cs <= 0.01) continue;
    const d = scan[i],
      side = sn * d;
    if (!(d > 0.001) || d > 6 || side > 2.6) continue;
    const band = side < 0.58 ? 0 : side < 1.24 ? 1 : 2;
    const forward = d * cs;
    f[19 + band] = Math.max(f[19 + band], sat(1 - forward / 4));
    f[22 + band] = Math.min(1, f[22 + band] + 0.1 * sat(1 - d / 4));
    f[25 + band] = Math.max(f[25 + band], sat((prev.scan[i] - d) / 1.5) * sat(1 - d / 4));
  }
  return f;
}
export function predict12(f, model = weights) {
  if (!model.fitted) throw Error('Fit the Gwanghwamun fusion model before running it.');
  let score = model.bias;
  for (let i = 0; i < model.hidden.length; i++) {
    const w = model.hidden[i];
    let s = w[f.length];
    for (let j = 0; j < f.length; j++) s += w[j] * f[j];
    score += model.output[i] * Math.tanh(s);
  }
  return 1 / (1 + Math.exp(-score));
}
export function fusion12(obs, prev = null, speedMps = 0, model = weights) {
  const risk = predict12(features12(obs, prev, speedMps), model);
  const u = sat((risk - 0.24) / 0.6);
  return { risk, cap: 2 - 1.72 * u * u * (3 - 2 * u) };
}
export default function sensorGuard(s, cmd) {
  const frame = render12(s.pos, s.discs ?? s.people.concat(s.items), s.scan);
  const result = fusion12(frame, s.previousFusion, s.v);
  s.previousFusion = frame;
  s.sensor12 = Object.assign(frame, result);
  return result.cap;
}

// Sample the software renderer's actual RGB and millimetre depth. Rotate
// pitched pinhole rays into our level frame, without using the semantic plane.
const cp = Math.cos(0.09),
  sp = Math.sin(0.09);
const rays = Array.from({ length: W * H }, (_, i) => {
  const u = xRay[i % W],
    v = yRay[Math.floor(i / W)];
  const factor = cp - sp * v;
  const x = Math.floor(160 + ((320 / W) * F * u) / factor);
  const y = Math.floor(90 - ((320 / W) * F * (sp + cp * v)) / factor);
  return [x >= 0 && x < 320 && y >= 0 && y < 180 ? x + y * 320 : -1, factor];
});
export function fullGuard12(rgba, depthMM, scan, speedMps = 0, previous = null) {
  if (rgba.length !== 320 * 180 * 4 || depthMM.length !== 320 * 180)
    throw Error('Expected aligned 320 × 180 RGBA and Z (mm)');
  const frame = blank(scan);
  for (let i = 0; i < W * H; i++) {
    const [j, factor] = rays[i];
    if (j < 0) continue;
    frame.rgb[i * 3] = rgba[j * 4];
    frame.rgb[i * 3 + 1] = rgba[j * 4 + 1];
    frame.rgb[i * 3 + 2] = rgba[j * 4 + 2];
    frame.depth[i] = depthMM[j] / (1000 * factor);
  }
  return { ...fusion12(frame, previous, speedMps), frame };
}
