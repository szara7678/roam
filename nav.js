import { corners, clamp, len } from './layout.js';
import base from './policy/local.json' with { type: 'json' };
export { base };
export const angle = (x) => Math.atan2(Math.sin(x), Math.cos(x));
export function checkPolicy(model) {
  if (
    model?.format !== 'roam-v1' ||
    !Array.isArray(model.layers) ||
    !model.layers.length ||
    model.layers.length > 12
  )
    throw Error('roam-v1 형식이 필요합니다.');
  let size = 5;
  for (const l of model.layers) {
    if (
      !['relu', 'tanh', 'linear'].includes(l.act) ||
      !Array.isArray(l.b) ||
      !l.b.length ||
      l.b.length > 256 ||
      !l.b.every(Number.isFinite) ||
      !Array.isArray(l.w) ||
      l.w.length !== l.b.length ||
      l.w.some((r) => !Array.isArray(r) || r.length !== size || !r.every(Number.isFinite))
    )
      throw Error('가중치 또는 활성 함수를 확인하세요.');
    size = l.b.length;
  }
  if (size !== 2) throw Error('출력은 전진 속도와 회전 속도 두 개입니다.');
  return model;
}
export function infer(model, x) {
  for (const { w, b, act } of model.layers)
    x = w.map((r, i) => {
      let a = b[i];
      for (let j = 0; j < x.length; j++) a += x[j] * r[j];
      return act === 'relu' ? Math.max(0, a) : act === 'tanh' ? Math.tanh(a) : a;
    });
  if (!x.every(Number.isFinite)) return [0, 0];
  return [clamp(x[0], 0, 1), clamp(x[1], -1, 1)];
}
export function drive(model, pos, target, scan, max) {
  const diff = angle(Math.atan2(pos.x - target.x, pos.z - target.z) - pos.yaw),
    d = len(pos, target);
  const beam = (a, b) => {
    let m = 30;
    for (let i = a; i <= b; i++) m = Math.min(m, scan[(120 + i) % 120]);
    return m;
  };
  const f = beam(-5, 5),
    left = beam(6, 25),
    right = beam(-25, -6);
  const x = [
    diff / Math.PI,
    Math.min(1, d / 5),
    Math.min(1, f / 6),
    Math.min(1, left / 5),
    Math.min(1, right / 5),
  ];
  const [v, w] = model ? infer(model, x) : [clamp(1 - Math.abs(diff), 0, 1), clamp(diff * 1.6, -1, 1)];
  return {
    v: Math.min(v * max, d * 1.65, Math.max(0, f - 0.91) * 1.75),
    w: w * 2.3,
    x,
    intent: [v, w],
    inputSI: [diff, d, f, left, right],
    requested: v * max,
  };
}
// Scanline-fill simple polygons and dilate cells by the control footprint.
function fill(p, set, w, h, pad = 0, value = 1) {
  const zs = p.map((t) => t[1]),
    xmin = Math.max(0, Math.floor(Math.min(...zs)) - pad),
    xmax = Math.min(h - 1, Math.ceil(Math.max(...zs)) + pad);
  for (let y = xmin; y <= xmax; y++) {
    const cuts = [];
    for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
      const [a, b] = p[i],
        [c, d] = p[j];
      if (b > y !== d > y) cuts.push(a + ((c - a) * (y - b)) / (d - b));
    }
    cuts.sort((a, b) => a - b);
    for (let k = 1; k < cuts.length; k += 2)
      set.fill(
        value,
        y * w + clamp(Math.floor(cuts[k - 1]), 0, w),
        y * w + clamp(Math.ceil(cuts[k]) + 1, 0, w),
      );
  }
  for (let i = 0; i < p.length; i++) {
    let [a, b] = p[i],
      [c, d] = p[(i + 1) % p.length],
      n = Math.ceil(Math.hypot(c - a, d - b) * 1.8) || 1;
    for (let j = 0; j <= n; j++) {
      const u = Math.round(a + ((c - a) * j) / n),
        v = Math.round(b + ((d - b) * j) / n);
      if (v >= 0 && u >= 0 && u < w && v < h) set[v * w + u] = value;
    }
  }
}
function heapPush(a, e) {
  let i = a.length;
  a.push(e);
  while (i) {
    let j = (i - 1) >> 1;
    if (a[j][0] <= e[0]) break;
    a[i] = a[j];
    i = j;
  }
  a[i] = e;
}
function heapPop(a) {
  const top = a[0],
    e = a.pop();
  if (a.length) {
    let i = 0;
    while (2 * i + 1 < a.length) {
      let j = 2 * i + 1;
      if (j + 1 < a.length && a[j + 1][0] < a[j][0]) j++;
      if (a[j][0] >= e[0]) break;
      a[i] = a[j];
      i = j;
    }
    a[i] = e;
  }
  return top[1];
}
export class Planner {
  constructor(scene) {
    const [x0, z0, x1, z1] = scene.bounds,
      k = scene.name === 'factory' ? 0.25 : 0.6;
    this.k = k;
    this.w = Math.ceil((x1 - x0) / k) + 1;
    this.h = Math.ceil((z1 - z0) / k) + 1;
    this.idx = ({ x, z }) => Math.round((x - x0) / k) + Math.round((z - z0) / k) * this.w;
    this.pt = (i) => ({ x: x0 + (i % this.w) * k, z: z0 + Math.floor(i / this.w) * k });
    this.isIn = ({ x, z }) => x > x0 + 1 && x < x1 - 1 && z > z0 + 1 && z < z1 - 1;
    this.raw = new Uint8Array(this.w * this.h);
    this.paint = (points, to = this.raw, value = 1) =>
      fill(
        points.map(([x, z]) => [(x - x0) / k, (z - z0) / k]),
        to,
        this.w,
        this.h,
        0,
        value,
      );
    this.surfaces = new Uint8Array(this.raw.length);
    const code = (f) =>
      ({
        park: 1,
        plaza: 2,
        road: 3,
        footway: f.crossing ? 5 : f.source === 'offset' ? 6 : f.style === 'sidewalk' ? 7 : 4,
        water: 8,
      })[f.kind] || 0;
    const names = [
      'ground',
      'park',
      'plaza',
      'road',
      'path',
      'crossing',
      'sidewalk_offset',
      'sidewalk',
      'water',
    ];
    this.surface = (p) => names[this.surfaces[this.idx(p)]] || 'ground';
    for (const f of scene.polygons
      .filter((f) => code(f))
      .sort(
        (a, b) =>
          (a.bridge ? 10 : 0) + (a.crossing ? 9 : code(a)) - (b.bridge ? 10 : 0) - (b.crossing ? 9 : code(b)),
      )) {
      this.paint(f.points, this.surfaces, code(f));
      for (const hole of f.holes || []) this.paint(hole, this.surfaces, 0);
    }
    for (let i = 0; i < this.raw.length; i++) if (this.surfaces[i] === 8) this.raw[i] = 1;
    for (const f of scene.polygons) if (f.kind === 'building') this.paint(f.points);
    for (const b of scene.boxes) if (b.y - b.h / 2 < 1.8) this.paint(corners(b));
    const { w, h, raw } = this;
    for (let i = 0; i < w * h; i++)
      if (i < w || i >= w * (h - 1) || i % w === 0 || i % w === w - 1) raw[i] = 1;
    this.base = raw.slice();
    let reach = scene.name === 'factory' ? 4 : 2;
    for (let i = 0; i < w * h; i++)
      if (raw[i] && !(raw[i + 1] && raw[i - 1] && raw[i + w] && raw[i - w])) {
        for (let j = -reach; j <= reach; j++) {
          let at = i + j * w;
          if (at > reach && at < raw.length - reach) this.base.fill(1, at - reach, at + reach + 1);
        }
      }
  }
  plan(start, end, items = []) {
    if (!this.isIn(end)) return [];
    const { w, h, base, idx, pt } = this,
      s = idx(start),
      f = idx(end),
      m = items.length ? base.slice() : base;
    for (const b of items) this.paint(corners({ ...b, w: b.w + 1.95, d: b.d + 1.95 }), m);
    if (this.raw[f]) return [];
    let goal = f;
    if (m[goal]) {
      let best = 3;
      for (let a = -6; a <= 6; a++)
        for (let b = -6; b <= 6; b++) {
          let j = f + w * a + b;
          if (!m[j] && len(pt(j), end) < best) {
            best = len(pt(j), end);
            goal = j;
          }
        }
      if (m[goal]) return [];
    }
    const ex = goal % w,
      ey = Math.floor(goal / w),
      open = [],
      prev = new Map([[s, -1]]),
      dist = new Map([[s, 0]]),
      done = new Set();
    heapPush(open, [0, s]);
    const dirs = [1, -1, w, -w, w + 1, w - 1, -w - 1, -w + 1];
    while (open.length && done.size < 160000) {
      const i = heapPop(open);
      if (done.has(i)) continue;
      if (i === goal) break;
      done.add(i);
      const ci = dist.get(i);
      for (let k = 0; k < 8; k++) {
        const j = i + dirs[k];
        if (done.has(j) || j < 0 || j >= w * h || Math.abs((j % w) - (i % w)) > 1) continue;
        if (m[j] && (this.raw[j] || !m[s] || len(pt(j), start) > 2.1)) continue;
        const cost =
          ci +
          (k > 3 ? 1.414 : 1) +
          (m[j] ? 3 : 0) +
          (this.surfaces[j] === 3 ? 3 : this.surfaces[j] < 2 ? 0.14 : 0);
        if ((dist.get(j) ?? Infinity) <= cost) continue;
        dist.set(j, cost);
        prev.set(j, i);
        const a = Math.abs((j % w) - ex),
          b = Math.abs(Math.floor(j / w) - ey);
        heapPush(open, [cost + 1.12 * (Math.max(a, b) + 0.414 * Math.min(a, b)), j]);
      }
    }
    if (!prev.has(goal)) return [];
    const chain = [];
    for (let j = goal; j !== -1; j = prev.get(j)) chain.push(pt(j));
    chain.reverse();
    const out = [];
    let prevDir = null;
    for (let i = 1; i < chain.length; i++) {
      let dir = idx(chain[i]) - idx(chain[i - 1]);
      if (i > 1 && dir !== prevDir) out.push(chain[i - 1]);
      prevDir = dir;
    }
    out.push(goal === f ? end : pt(goal));
    // Shortcut the staircase produced by an eight-neighbour grid only where the inflated corridor is clear.
    function visible(a, b) {
      const n = Math.ceil((len(a, b) * 3) / this.k);
      for (let i = 1; i <= n; i++) {
        const j = idx({ x: a.x + ((b.x - a.x) * i) / n, z: a.z + ((b.z - a.z) * i) / n });
        if (m[j] || (this.surfaces[j] === 3 && this.surfaces[idx(a)] !== 3 && this.surfaces[idx(b)] !== 3))
          return false;
      }
      return true;
    }
    const clean = [];
    let anchor = start;
    for (let i = 0; i < out.length; i++) {
      let to = i;
      for (let j = i + 1; j < Math.min(i + 110, out.length); j++)
        if (visible.call(this, anchor, out[j])) to = j;
      anchor = out[to];
      clean.push(anchor);
      i = to;
    }
    return clean;
  }
}

// Braking guard downstream of either policy. A close return can fall outside
// the five input sectors' narrow front cone while the vehicle turns into it.
// Project rays on current and near-future headings and keep the circular
// footprint clear during one control cycle plus constant-rate braking.
export function brakeLimit(scan, turn, radius) {
  const footprint = radius + 0.14,
    response = 0.14,
    decel = 7.5;
  let gap = Infinity;
  for (let i = 0; i < scan.length; ++i) {
    const r = scan[i];
    if (r > 5) continue;
    for (const look of [0, 0.18]) {
      const a = (i * Math.PI * 2) / scan.length - turn * look;
      const dx = r * Math.sin(a),
        dz = r * Math.cos(a);
      if (dz <= 0 || Math.abs(dx) >= footprint) continue;
      gap = Math.min(gap, dz - Math.sqrt(footprint ** 2 - dx ** 2));
    }
  }
  return Math.sqrt((decel * response) ** 2 + 2 * decel * Math.max(0, gap)) - decel * response;
}

// Limit the distance travelled before a full stop within a footprint
// expanded by possible lateral motion. Use all measured returns, including
// ones outside the policy's front sector. No walker poses or intent labels.
// The 0.23 s buffer includes 100 ms from the last scan and actuator lag.
// This is a conservative local heuristic, not a guarantee against impact.
export function yieldLimit(scan, radius, decel, yawRate) {
  const reaction = 0.23,
    a = Math.max(0.1, decel * 0.8);
  let gap = Infinity;
  for (let i = 0; i < scan.length; i++) {
    const r = scan[i];
    if (r > 3.6) continue;
    const angle = (2 * Math.PI * i) / scan.length - yawRate * reaction * 0.5;
    const forward = r * Math.cos(angle);
    if (forward <= 0) continue;
    const lateral = Math.abs(r * Math.sin(angle));
    const spread = Math.min(0.7, 0.3 + 0.21 * forward);
    const reach = radius + spread;
    if (lateral >= reach) continue;
    gap = Math.min(gap, forward - Math.sqrt(reach * reach - lateral * lateral));
  }
  return Math.sqrt((a * reaction) ** 2 + 2 * a * Math.max(0, gap)) - a * reaction;
}
