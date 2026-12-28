import { addCurbs } from './elevation/curbs.js';
import { districtMap, topography } from './city.js';
import baseGeo from './mapdata/map.json' with { type: 'json' };
import { active } from './regions/runtime.js';
export { gps } from './regions/runtime.js';
export const origin = {get lat(){return active.origin[0]}, get lon(){return active.origin[1]}};
export const clamp = (x, a, b) => Math.min(Math.max(x, a), b);
export const len = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
export function rng(n) {
  return () => (n = (Math.imul(n, 1664525) + 1013904223) >>> 0) / 4294967296;
}
export function corners({ x, z, w, d, yaw = 0 }) {
  const c = Math.cos(yaw),
    s = Math.sin(yaw);
  return [
    [-w / 2, -d / 2],
    [w / 2, -d / 2],
    [w / 2, d / 2],
    [-w / 2, d / 2],
  ].map(([i, j]) => [x + i * c + j * s, z - i * s + j * c]);
}
export function segments(p, fn) {
  for (let i = 1; i < p.length; i++) {
    const [x, z] = p[i - 1],
      [a, b] = p[i],
      d = Math.hypot(x - a, z - b);
    if (d > 0.03) fn((x + a) / 2, (z + b) / 2, d, Math.atan2(a - x, b - z), i);
  }
}
export const spawns = [
  ['광화문광장', 7, -15, 0],
  ['광화문', -5, -342, 0],
  ['이순신 장군 동상', 6, 196, 0],
  ['세종문화회관', -21, 10, Math.PI / 2],
  ['물류 실습장', 0, 14, 0],
];
export const palette = ['#97a7ad', '#b1bbc2', '#d7cbb9', '#9db4bf', '#c4c5c3', '#a6b1b7', '#d9d2c5', '#c4bcaa'];
export function layout(name = 'seoul', center = null) {
  const central = !center && name !== 'factory',
    geo = center ? districtMap(center) : baseGeo;
  const factory = name === 'factory',
    boxes = [],
    polygons = [],
    trees = [],
    roadDetails = [],
    sidewalks = [],
    markers = [],
    art = [],
    prng = rng(238);
  const b = (kind, color, x, z, w, h, d, yaw = 0, y = h / 2) => {
    const v = { kind, color, x, z, w, h, d, yaw, y };
    boxes.push(v);
    return v;
  };
  const flat = (kind, color, points, top) => polygons.push({ kind, color, points, bottom: top - 0.01, top });
  const rect = (kind, color, x, z, w, d, yaw, top) => flat(kind, color, corners({ x, z, w, d, yaw }), top);
  const tree = (x, z, r = 1) => {
    trees.push([x, z, r]);
    b('tree', '#716451', x, z, 0.34 * r, 4 * r, 0.34 * r);
  };
  const out = {
    name: factory ? name : active.id,
    metresPerDegree:active.metresPerDegree,
    cover:factory?null:active.cover,
    central,
    center,
    height: () => 0,
    grade: () => 0,
    origin: factory ? null : {...origin},
    bounds: factory ? [-25, -22, 25, 22] : geo.bounds,
    boxes,
    polygons,
    trees,
    roadDetails,
    sidewalks,
    markers,
    art,
  };
  if (factory) {
    for (const x of [-25, 25]) b('wall', '#a8bdca', x, 0, 0.4, 7, 44);
    for (const z of [-22, 22]) b('wall', '#d9e3eb', 0, z, 50, 7, 0.4);
    for (const x of [-17, -10, 10, 17])
      for (const z of [-11, 0, 11]) {
        b('rack', '#3d6379', x, z, 2.7, 4.4, 7.8);
        for (const side of [-1, 1]) rect('paint', '#efb537', x + side * 1.8, z, 0.11, 8.7, 0, 0.012);
      }
    for (const x of [-22, 22]) for (const z of [-16, -8, 0, 8, 16]) b('column', '#526170', x, z, 0.6, 7, 0.6);
    for (const x of [-3, 3]) rect('paint', '#fbb92b', x, 0, 0.14, 36, 0, 0.012);
    for (const z of [-18, -5.5, 5.5, 18])
      for (const x of [-12, 12]) rect('paint', '#fff2cd', x, z, 16, 0.11, 0, 0.012);
    for (const x of [-5, 5])
      for (const z of [-16, 16]) {
        rect('paint', x < 0 ? '#39bfb0' : '#f69b37', x, z, 3.6, 3.6, 0, 0.015);
        b('station', '#217983', x, z > 0 ? 19 : -19, 3.5, 1, 1.2);
      }
    markers.push({ x: -5, z: 16, label: '입고 A' }, { x: 5, z: -16, label: '출고 B' });
    return out;
  }
  Object.assign(out, topography(geo.bounds));
  out.geo = geo;
  if (central)
    markers.push(
      { x: 3, z: -48, label: '세종대왕 동상' },
      { x: 6, z: 164, label: '이순신 장군 동상' },
      { x: -5, z: -386, label: '광화문' },
      { x: -68, z: -15, label: '세종문화회관' },
      { x: 98, z: 161, label: '교보생명빌딩' },
    );
  for (const f of geo.areas) {
    const k = f.t === 'green' ? 'park' : f.t;
    flat(
      k,
      { park: '#94b669', field: '#acaf6e', plaza: '#d6cbb7', water: '#65afc6' }[k] || '#c4c7b3',
      f.p,
      k === 'park' ? 0.018 : k === 'water' ? 0.022 : 0.008,
    );
    if (f.holes) polygons.at(-1).holes = f.holes;
  }
  const crossingPaths = [],
    motorways = [];
  function roadPiece(x, z, w, d, yaw, foot, source, crossing, bridge, style, lanes, roadSide) {
    if (w < 0.1 || d < 0.06) return;
    const color = crossing ? '#eeece2' : foot ? '#d3c9b5' : '#626a71';
    rect(
      foot ? 'footway' : 'road',
      color,
      x,
      z,
      w,
      d + Math.min(w * 0.36, 1.2),
      yaw,
      crossing ? 0.052 : foot ? 0.038 : 0.028,
    );
    const part = { x, z, w, d, yaw, lanes, crossing, bridge, source, style };
    Object.assign(polygons.at(-1), { crossing, bridge, source, style });
    if (!foot) motorways.push(part);
    if (foot && style === 'sidewalk' && !crossing && !bridge) sidewalks.push({ ...part, roadSide });
    if ((w > 5 && !foot) || crossing) roadDetails.push(part);
    if (crossing) crossingPaths.push(part);
  }
  for (const r of geo.roads) {
    const foot = /footway|pedestrian|cycleway|steps|path|track/.test(r.t);
    segments(r.p, (x, z, d, yaw) => {
      if (central && foot && x > -43 && x < 15 && z > -295 && z < 225 && !r.crossing) return;
      if (r.crossing && central && Math.abs(z + 15) < 1 && x > 17 && x < 43) return;
      roadPiece(
        x,
        z,
        r.crossing ? Math.max(3.6, r.w) : r.w,
        d,
        yaw,
        foot,
        'osm',
        !!r.crossing,
        r.bridge,
        r.footway || r.t,
        r.lanes,
      );
      if (!foot && r.sidewalk && ['yes', 'both', 'left', 'right'].includes(r.sidewalk)) {
        for (const k of [-1, 1]) {
          if ((r.sidewalk === 'left' && k > 0) || (r.sidewalk === 'right' && k < 0)) continue;
          const offset = k * (r.w / 2 + 1.25);
          roadPiece(
            x - Math.cos(yaw) * offset,
            z + Math.sin(yaw) * offset,
            2.5,
            d,
            yaw,
            true,
            'offset',
            false,
            r.bridge,
            'sidewalk',
            undefined,
            k,
          );
        }
      }
    });
  }
  if (central) {
    roadPiece(29, -15.1, 4.2, 25, Math.PI / 2, true, 'osm-extended', true, false, 'crossing');
    for (const side of [14, 44])
      roadPiece(
        side,
        0,
        3.1,
        534,
        Math.PI + 0.016,
        true,
        'offset',
        false,
        false,
        'sidewalk',
        undefined,
        side === 14 ? -1 : 1,
      );
  }
  function dist(x, z, r) {
    const a = x - r.x,
      b = z - r.z,
      c = Math.cos(r.yaw),
      s = Math.sin(r.yaw);
    return Math.hypot(a * c - b * s, Math.max(Math.abs(a * s + b * c) - r.d / 2, 0));
  }
  for (const [x, z] of geo.crossings || []) {
    if (crossingPaths.some((c) => dist(x, z, c) < 5)) continue;
    let best = 6,
      m;
    for (const r of motorways) {
      if (Math.abs(r.x - x) + Math.abs(r.z - z) > r.d + 12) continue;
      const d = dist(x, z, r);
      if (d < best) {
        best = d;
        m = r;
      }
    }
    if (m) roadPiece(x, z, 3.6, m.w + 1.6, m.yaw + Math.PI / 2, true, 'osm-node', true, m.bridge, 'crossing');
  }
  out.crossings = crossingPaths;
  out.motorways = motorways;
  addCurbs(out);
  if (!central)
    for (const p of crossingPaths
      .slice()
      .sort((a, b) => len(a, center) - len(b, center))
      .slice(0, 2))
      markers.push({ x: p.x, z: p.z, label: '횡단보도' });
  for (const a of geo.buildings) {
    if (a.n === '세종이야기' || a.n === '광화문' || (a.t === 'gatehouse' && Math.abs(a.p[0][1] + 386) < 20))
      continue;
    const color = palette[Math.floor(prng() * palette.length)];
    polygons.push({ kind: 'building', points: a.p, bottom: 0, top: a.h, color, label: a.n, source: a.hs });
  }
  for (const a of geo.walls || [])
    segments(a.p, (x, z, d, yaw) => b('wall', '#b6a993', x, z, a.w, a.h, d, yaw));
  if (central) {
    // Monuments and plaza furniture are simplified primitives, separate from OSM footprints.
    b('plinth', '#3c3b38', 3, -25, 1.9, 1.7, 1.9);
    b('plinth', '#555555', 3, -31, 1.43, 1.41, 1.43);
    b('plinth', '#555555', 3, -35.35, 1.43, 0.84, 1.43);
    b('plinth', '#b7a48c', 3, -48, 12, 1.1, 10);
    b('plinth', '#c4af91', 3, -48, 9.6, 3.1, 8, 0, 2.65);
    b('bronze', '#ca9038', 3, -48, 4.5, 6.2, 4, 0, 7.3);
    b('plinth', '#777d7c', 6.2, 164.5, 6, 1.3, 6);
    b('plinth', '#8b9190', 6.2, 164.5, 3.3, 10.5, 3.3);
    b('bronze', '#42665e', 6.2, 164.5, 2.6, 6.5, 2.6, 0, 13.75);
    for (const dx of [-17, -4, 4, 17]) b('gate', '#b3a898', -5 + dx, -386, Math.abs(dx) > 5 ? 15 : 2.4, 7, 14);
    b('gate', '#b0a08b', -5, -386, 49, 2.4, 14, 0, 8.2);
    b('gate', '#8b4033', -5, -386, 31, 9, 9, 0, 13.9);
    for (let i = -13; i <= 10; i++) {
      const z = i === -1 ? -23 : i * 21 + 2;
      if ((z > 140 && z < 180) || (z < -31 && z > -64)) continue;
      const x = 12.4 + 0.016 * z;
      for (const a of [x, -14 + 0.016 * z]) {
        b('planter', '#b5afa3', a, z, 2.65, 0.46, 10.5);
        tree(a, z - 2.8, 0.9 + prng() * 0.34);
        tree(a, z + 2.8, 0.84 + prng() * 0.33);
        b('bench', '#a16d46', a + (a > 0 ? -1.67 : 1.67), z, 0.65, 0.52, 2.9);
      }
      b('lamp', '#49535b', x + 0.5, z + (i === -1 ? 4 : 7), 0.18, 6.5, 0.18);
      b('lamp', '#49535b', -13 + 0.016 * z, z + 7, 0.18, 6.5, 0.18);
    }
    for (let i = -26; i <= 20; i++) {
      const z = i * 10;
      if (i % 6 !== 0) {
        tree(-33 + 0.016 * z, z, 0.94 + prng() * 0.57);
        tree(55 + 0.013 * z, z, 1 + prng() * 0.42);
      }
    }
  }
  for (const [x, z] of geo.trees || []) {
    if (central && Math.abs(x) < 58 && Math.abs(z) < 290) continue;
    if (prng() > 0.35 || trees.length < 360) tree(x, z, 0.86 + prng() * 0.6);
    if (trees.length > 540) break;
  }
  return out;
}
