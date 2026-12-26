// These are procedural training obstacles. OSM geometry drives placement,
// but width, height and lowered ends are design assumptions, not survey data.
const width = 0.18,
  rise = 0.16,
  clearance = 0.65,
  shoulder = 1.6;
const profile = {
  source: 'synthetic',
  widthM: width,
  heightM: rise,
  crossingMarginM: clearance,
  taperM: shoulder,
};

// Choose the edge toward a nearby parallel road. Reject ambiguous matches
// (intersections, distant walkways, bridges, overlapping road footprints).
function roadSide(walk, roads) {
  if (walk.roadSide) return walk.roadSide;
  let side = 0,
    best = 3.4;
  for (const r of roads) {
    if (r.bridge || Math.abs(Math.cos(walk.yaw - r.yaw)) < 0.91) continue;
    const x = walk.x - r.x,
      z = walk.z - r.z;
    const c = Math.cos(r.yaw),
      s = Math.sin(r.yaw);
    const offset = x * c - z * s,
      over = Math.abs(x * s + z * c) - r.d / 2;
    const gap = Math.abs(offset) - (walk.w + r.w) / 2;
    if (gap < -0.85 || over > 3) continue;
    const score = Math.abs(gap) + Math.max(0, over);
    if (score < best) {
      best = score;
      side = -Math.sign(offset * Math.cos(walk.yaw - r.yaw));
    }
  }
  return side;
}

// Intersect the curb axis P(t) with an oriented rectangle by clipping the
// permitted interval in each local coordinate. Extend zebra crossings to
// nearby kerbs where the mapped line ends on the carriageway.
function interval(x, z, yaw, half, r, across, along) {
  const c = Math.cos(r.yaw),
    s = Math.sin(r.yaw),
    a = yaw - r.yaw;
  const u = x - r.x,
    v = z - r.z;
  let lo = -half,
    hi = half;
  for (const [p, d, limit] of [
    [u * c - v * s, Math.sin(a), r.w / 2 + across],
    [u * s + v * c, Math.cos(a), r.d / 2 + along],
  ]) {
    if (Math.abs(d) < 1e-8) {
      if (Math.abs(p) > limit) return;
      continue;
    }
    const m = -p / d,
      h = limit / Math.abs(d);
    lo = Math.max(lo, m - h);
    hi = Math.min(hi, m + h);
    if (hi <= lo) return;
  }
  return [lo, hi];
}

export function addCurbs(scene) {
  const { sidewalks, crossings, motorways, boxes } = scene;
  scene.curbProfile = profile;
  const cuts = (scene.curbCuts = []);
  for (const walk of sidewalks) {
    if (walk.d < 5 || walk.w < 1.25 || walk.bridge) continue;
    const side = roadSide(walk, motorways);
    if (!side) continue;
    walk.roadSide = side;
    const { yaw } = walk,
      s = Math.sin(yaw),
      c = Math.cos(yaw),
      half = walk.d / 2;
    const off = (side * (walk.w - width)) / 2;
    const x = walk.x + off * c,
      z = walk.z - off * s;
    const runs = [];
    const at = (t) => ({ x: x + s * t, z: z + c * t });
    for (const r of crossings) {
      if (r.bridge || Math.abs(Math.sin(r.yaw - yaw)) < 0.4) continue;
      const span = interval(x, z, yaw, half, r, clearance, 5);
      if (!span) continue;
      runs.push(span);
      const w = span[1] - span[0];
      if (w < 2) continue;
      const p = at((span[1] + span[0]) / 2);
      if (!cuts.some((q) => Math.hypot(q.x - p.x, q.z - p.z) < 1.5))
        cuts.push({ ...p, yaw, w, roadSide: side });
    }
    for (const r of motorways) {
      if (r.bridge || Math.abs(Math.sin(r.yaw - yaw)) < 0.55) continue;
      const span = interval(x, z, yaw, half, r, 0.75, 0.35);
      if (span) runs.push(span);
    }
    // A shallow staircase of short boxes tapers each shoulder. The opening
    // is at terrain height; Rapier, Nav2 and the exported world all omit it.
    function add(a, b, lowerStart, lowerEnd) {
      if (b - a < 0.45) return;
      for (let t = a; t < b - 0.001; ) {
        const p = at(t);
        const grade = Math.abs(scene.grade(p.x, p.z, yaw));
        const maxDepth = Math.min(3, Math.max(0.35, 0.07 / Math.max(0.001, grade)));
        const start = lowerStart ? t - a : Infinity,
          end = lowerEnd ? b - t : Infinity;
        let d = Math.min(b - t, maxDepth);
        if (start < shoulder - 0.001 || end <= shoulder + 0.001) d = Math.min(d, 0.4);
        else if (end - d < shoulder) d = end - shoulder;
        if (b - t - d < 0.05) d = b - t;
        const top = 0.045 + (rise - 0.045) * Math.min(1, (start + d / 2) / shoulder, (end - d / 2) / shoulder);
        const base = -Math.max(0.04, grade * d * 0.55);
        boxes.push({
          kind: 'curb',
          color: '#bbb8ac',
          ...at(t + d / 2),
          yaw,
          w: width,
          d,
          h: top - base,
          y: (top + base) / 2,
        });
        t += d;
      }
    }
    let cursor = -half;
    for (const [a, b] of runs.sort((p, q) => p[0] - q[0])) {
      if (a > cursor) add(cursor, a, cursor > -half, true);
      cursor = Math.max(cursor, b);
    }
    add(cursor, half, cursor > -half, false);
  }
}
