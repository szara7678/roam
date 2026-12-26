// Small, interpretable behavioral clone. ReLU hinges encode distances
// and symmetric steering. The two readouts are learned from actual commands.
import { fleet } from '../fleet.js';
import { angle, checkPolicy } from '../nav.js';
const pi = Math.PI;
const hinge = [
  [0, 0, 0, 0, 0, 1],
  [pi, 0, 0, 0, 0, 0],
  [-pi, 0, 0, 0, 0, 0],
  [0, -4, 0, 0, 0, 1], // approaching within 1.25m
  [0, 0, -2, 0, 0, 1], // clearance under 3m
  [0, 0, 0, -2, 0, 1],
  [0, 0, 0, 0, -2, 1],
  [pi, 0, 0, 0, 0, -0.4],
  [-pi, 0, 0, 0, 0, -0.4],
];
function row(x) {
  return hinge.map((h) =>
    Math.max(
      0,
      h.slice(0, 5).reduce((s, v, j) => s + v * x[j], h[5]),
    ),
  );
}
const speeds = { rover: 4.8, humanoid: 2.5, walk: 2.7, bike: 8.7 };
export function examples(frames) {
  const result = [];
  for (let i = 0; i < frames.length; i++) {
    const r = frames[i];
    if (
      !r ||
      r.policy ||
      r.controller ||
      r.collision ||
      !r.action?.every(Number.isFinite) ||
      r.action.length !== 2 ||
      r.action[0] < 0
    )
      continue;
    const max = Math.min(fleet[r.type]?.speed ?? speeds[r.type], r.scene === 'factory' ? 2.9 : 4.4);
    if (!max) continue;
    let x = r.obs;
    if (!x) {
      // Manual log without a goal: infer a short local goal from the driver's future poses.
      // Cut at reset, new robot, auto segment, contact or gap. Do not cross runs.
      let target, dist;
      for (let j = i + 1; j < frames.length && j <= i + 240; j++) {
        const p = frames[j],
          q = frames[j - 1];
        if (
          !p ||
          p.policy ||
          p.controller ||
          p.collision ||
          p.scene !== r.scene ||
          p.type !== r.type ||
          p.t <= q.t ||
          p.t - q.t > 0.25 ||
          Math.hypot(p.x - q.x, p.z - q.z) > 1.4
        )
          break;
        target = p;
        dist = Math.hypot(p.x - r.x, p.z - r.z);
        if (dist >= 3.8) break;
      }
      if (!target || dist < 0.25 || dist > 7 || r.scan?.length !== 120 || !r.scan.every(Number.isFinite))
        continue;
      const a = angle(Math.atan2(r.x - target.x, r.z - target.z) - r.yaw);
      x = [
        a / pi,
        Math.min(1, dist / 5),
        Math.min(1, Math.min(...r.scan.slice(-5), ...r.scan.slice(0, 6)) / 6),
        Math.min(1, Math.min(...r.scan.slice(6, 26)) / 5),
        Math.min(1, Math.min(...r.scan.slice(-25, -5)) / 5),
      ];
    }
    if (
      !Array.isArray(x) ||
      x.length !== 5 ||
      !x.every((v, i) => Number.isFinite(v) && v < 1.0001 && v >= (i ? 0 : -1.0001))
    )
      continue;
    result.push({ x, y: [Math.min(1, r.action[0] / max), Math.max(-1, Math.min(1, r.action[1] / 2.3))] });
  }
  return result;
}
export function fit(samples, name = 'ROAM-Demo') {
  if (samples.length < 60) throw Error('유효한 수동 주행이 60프레임 이상 필요합니다.');
  const z = samples.map(({ x }) => row(x));
  const basis = z.map((r) => [1, r[1] + r[2], r[3], r[4], r[5] + r[6]]);
  const steer = z.map((r) => r[1] - r[2] - r[7] + r[8]);
  if (steer.reduce((a, x) => a + x * x, 0) < 0.2 || !samples.some((p) => Math.abs(p.y[1]) > 0.06))
    throw Error('좌우로 회전한 시범을 더 기록해 주세요.');
  // Non-negative least squares on reductions from cruise speed, L2-regularized.
  const beta = [0, 0, 0, 0, 0],
    ridge = [0.001, 1, 0.12, 0.45, 2];
  for (let iter = 0; iter < 40; iter++)
    for (let k = 0; k < 5; k++) {
      let xy = 0,
        xx = ridge[k];
      for (let i = 0; i < basis.length; i++) {
        const a = basis[i];
        let y = samples[i].y[0];
        for (let j = 0; j < 5; j++) if (j !== k) y -= a[j] * beta[j];
        xy += a[k] * y;
        xx += a[k] * a[k];
      }
      beta[k] = k ? Math.min(0, xy / xx) : Math.max(0, xy / xx);
    }
  let xy = 0,
    xx = 0.02;
  for (let i = 0; i < steer.length; i++) {
    xy += steer[i] * samples[i].y[1];
    xx += steer[i] ** 2;
  }
  const g = xy / xx;
  if (!(g > 0) || beta[0] < 0.1) throw Error('전진과 회전이 포함된 시범을 다시 기록해 주세요.');
  const [v, a, d, f, l] = beta;
  return checkPolicy({
    format: 'roam-v1',
    name,
    samples: samples.length,
    layers: [
      { act: 'relu', w: hinge.map((h) => h.slice(0, 5)), b: hinge.map((h) => h[5]) },
      {
        act: 'linear',
        w: [
          [v, a, a, d, f, l, l, 0, 0],
          [0, g, -g, 0, 0, 0, 0, -g, g],
        ],
        b: [0, 0],
      },
    ],
  });
}
