// The dashboard and offline recordings share this read-only view of a 60 Hz run.
import { scenario12, route12 } from './policy/scenarios12.js';
import fusion, { render12 } from './policy/fusion12.js';
export const areaNames = { gwanghwamun: '광화문', gangnam: '강남', hongdae: '홍대', yeouido: '여의도' };
export const caseNames = {
  crowd30: '보행자 30명',
  crowd60: '보행자 60명',
  crowd100: '보행자 100명',
  blind: '사각지대 횡단',
  detour: '통로 차단',
};
export const statusNames = { success: '도착', timeout: '시간 초과', contact: '접촉' };
const mint = '#66efd1',
  warm = '#ffb87c';
export function trace12(area, course, seed, policy) {
  const local = route12(area),
    mid = local.pt(0, 0);
  const point = (p) => [
    -(p.x - mid.x) * local.s - (p.z - mid.z) * local.c,
    (p.x - mid.x) * local.c - (p.z - mid.z) * local.s,
  ];
  const { sim: s, step } = scenario12(area, course, seed, policy, { fusion });
  const frames = [],
    route = s.route.map(point),
    walls = s.items.map((p) => [...point(p), p.r, p.mapped]);
  let obs;
  do {
    // A control tick takes place immediately before the first step of each
    // 12-frame interval. Capture that same pose for non-Fusion diagnostics.
    if (s.frame % 12 === 0 && !s.result && !s.sensor12) obs = render12(s.pos, s.discs, s.scan);
    if (s.frame % 3 === 0 || s.result) {
      frames.push({
        f: s.frame,
        t: s.t,
        v: s.v,
        gap: s.minGap,
        wh: s.ant.energyWh,
        brakes: s.hardBrakes,
        pos: point(s.pos),
        a: local.yaw - s.pos.yaw,
        people: s.people.map((p) => [...point(p), p.across]),
        obs: s.sensor12 || obs,
        scan: s.scan.slice(),
        status: s.result?.status,
      });
    }
    if (s.result) break;
    step();
  } while (true);
  return { frames, route, walls, local, mid, point, result: s.result };
}
export const atTime = (trace, t) =>
  t >= trace.result.t
    ? trace.frames.length - 1
    : Math.min(trace.frames.length - 2, Math.max(0, Math.floor(t * 20 + 1e-6)));
function path(c, pts, color, w = 1) {
  c.beginPath();
  for (const p of pts) c.lineTo(p[0], p[1]);
  c.strokeStyle = color;
  c.lineWidth = w;
  c.stroke();
}
function dot(c, x, y, r, color, line) {
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
  if (color) {
    c.fillStyle = color;
    c.fill();
  }
  if (line) {
    c.strokeStyle = line;
    c.lineWidth = 1.6;
    c.stroke();
  }
}
export function drawRoute(c, trace, k) {
  const { frames, route, walls } = trace,
    q = frames[k];
  const w = c.canvas.width,
    h = c.canvas.height,
    m = Math.min(w / 21, h / 10);
  c.save();
  c.translate(w / 2, h / 2);
  const xy = ([x, y]) => [x * m, y * m];
  c.fillStyle = '#0c1a24';
  c.fillRect(-w / 2, -h / 2, w, h);
  c.fillStyle = '#112734';
  c.fillRect(-10 * m, -2.96 * m, 20 * m, m * 5.92);
  for (let i = -14; i <= 14; i++) {
    path(
      c,
      [
        [i * m, -h / 2],
        [i * m, h / 2],
      ],
      '#203746',
    );
    path(
      c,
      [
        [-w / 2, i * m],
        [w / 2, i * m],
      ],
      '#203746',
    );
  }
  for (const [x, y, r, map] of walls)
    dot(c, x * m, y * m, r * m, map ? '#627480' : '#ca8358', map ? null : '#ffc99c');
  const end = xy(route.at(-1));
  c.setLineDash([7, 6]);
  path(c, [xy(frames[0].pos), ...route.map(xy)], '#92abb4', 1.6);
  c.setLineDash([]);
  dot(c, ...end, m * 0.41, '#163936', mint);
  dot(c, ...end, m * 0.14, mint);
  for (const [x, y, cross] of q.people) {
    dot(c, x * m, y * m, 0.32 * m, cross ? '#ae745541' : '#516d884c', cross ? warm : '#839eaf');
    dot(c, x * m, y * m, 0.13 * m, cross ? warm : '#839eaf');
  }
  const [x, y] = xy(q.pos);
  c.save();
  c.translate(x, y);
  c.rotate(q.a);
  q.scan.forEach((d, i) => {
    const a = (-i * Math.PI) / 60,
      xx = Math.cos(a) * m * d,
      yy = Math.sin(a) * m * d;
    path(
      c,
      [
        [0, 0],
        [xx, yy],
      ],
      '#6adfc71d',
      1.3,
    );
    if (d < 29.99) dot(c, xx, yy, 2.3, mint);
  });
  c.restore();
  path(
    c,
    frames.slice(0, k + 1).map((f) => xy(f.pos)),
    mint,
    3.6,
  );
  c.translate(x, y);
  c.rotate(q.a);
  dot(c, 0, 0, m * 0.48, q.status === 'contact' ? '#ff7974' : mint, 'white');
  path(
    c,
    [
      [-m * 0.16, -m * 0.22],
      [m * 0.16, 0],
      [-m * 0.16, m * 0.22],
    ],
    '#092532',
    3.5,
  );
  c.restore();
}
export function drawSensor(canvas, q, depth = false) {
  const { rgb, depth: z } = q.obs;
  const c = canvas.getContext('2d'),
    img = c.createImageData(48, 24);
  for (let i = 0; i < z.length; i++) {
    const u = z[i] ? 1 / (1 + z[i] * 0.38) : 0;
    const col = depth
      ? [13 + 240 * u * u, 26 + 245 * Math.pow(u, 0.7), 39 + 137 * Math.sin(u * 3.5)]
      : [rgb[i * 3], rgb[i * 3 + 1], rgb[i * 3 + 2]];
    img.data.set([...col, 255], 4 * i);
  }
  c.putImageData(img, 0, 0);
}
