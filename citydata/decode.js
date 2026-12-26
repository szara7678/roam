// ROAM2MAP: 8-byte magic, u32 little-endian JSON header size, UTF-8 JSON,
// then separately gzipped 1 km cells. Coordinates in each path use 0.1 m deltas.
import { gunzipSync } from 'fflate';
import polygonClipping from 'polygon-clipping';

const indexCache = new WeakMap();
const text = new TextDecoder();
function archive(bytes) {
  if (!(bytes instanceof Uint8Array)) throw new TypeError('seoul.bin must be a Uint8Array');
  if (indexCache.has(bytes)) return indexCache.get(bytes);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (bytes.length < 12 || text.decode(bytes.subarray(0, 8)) !== 'ROAM2MAP') throw Error('Invalid Seoul archive');
  const start = 12 + view.getUint32(8, true);
  if (start > bytes.length) throw Error('Truncated Seoul archive header');
  const { index, ...metadata } = JSON.parse(text.decode(bytes.subarray(12, start)));
  if (!(metadata.tile > 0 && metadata.scale > 0 && index)) throw Error('Invalid Seoul tile index');
  const state = { start, index, metadata, cache: new Map() };
  indexCache.set(bytes, state);
  return state;
}
export const metadata = (bytes) => archive(bytes).metadata;

function readTile(bytes, state, key) {
  const { start, index, cache } = state;
  if (!index[key]) return [];
  if (cache.has(key)) return cache.get(key);
  const [offset, length] = index[key],
    a = start + offset;
  if (a < start || length < 1 || a + length > bytes.length) throw Error('Incomplete Seoul archive at ' + key);
  const data = JSON.parse(text.decode(gunzipSync(bytes.subarray(a, a + length))));
  if (cache.size >= 18) cache.delete(cache.keys().next().value);
  cache.set(key, data);
  return data;
}
function expand(p, scale) {
  let x = 0,
    z = 0;
  const out = [];
  for (let i = 0; i < p.length; i += 2) {
    x += p[i];
    z += p[i + 1];
    out.push([x / scale, z / scale]);
  }
  return out;
}
// Liang–Barsky rectangle clipping. Each part keeps the OSM way's direction.
function clipLine(p, [x0, z0, x1, z1]) {
  const out = [];
  let line = null;
  for (let i = 1; i < p.length; ++i) {
    const [x, z] = p[i - 1],
      [u, v] = p[i];
    const dx = u - x,
      dz = v - z;
    let a = 0,
      b = 1;
    if (!dx) {
      if (x < x0 || x > x1) continue;
    } else {
      const low = (x0 - x) / dx,
        high = (x1 - x) / dx;
      a = Math.max(a, Math.min(low, high));
      b = Math.min(b, Math.max(low, high));
    }
    if (!dz) {
      if (z < z0 || z > z1) continue;
    } else {
      const low = (z0 - z) / dz,
        high = (z1 - z) / dz;
      a = Math.max(a, Math.min(low, high));
      b = Math.min(b, Math.max(low, high));
    }
    if (b - a < 1e-9 || (!dx && !dz)) continue;
    const pt = (t) => [Math.max(x0, Math.min(x1, x + dx * t)), Math.max(z0, Math.min(z1, z + dz * t))];
    const A = a === 0 ? p[i - 1] : pt(a),
      B = b === 1 ? p[i] : pt(b);
    if (!line || line[line.length - 1] !== A) {
      line = [A];
      out.push(line);
    }
    line.push(B);
  }
  return out;
}

export function decode(bytes, bounds) {
  if (!Array.isArray(bounds) || bounds.length !== 4 || !bounds.every(Number.isFinite)) {
    throw new TypeError('Expected [x0,z0,x1,z1] in global metres');
  }
  const [x0, z0, x1, z1] = bounds;
  if (x1 <= x0 || z1 <= z0) throw new RangeError('Empty map bounds');
  const state = archive(bytes);
  const { tile, scale, bounds: fullBounds, bufferMetres, ...meta } = state.metadata;
  const out = {
    ...meta,
    bounds: bounds.slice(),
    buildings: [],
    areas: [],
    roads: [],
    walls: [],
    trees: [],
    crossings: [],
  };
  const rect = [
    [
      [x0, z0],
      [x1, z0],
      [x1, z1],
      [x0, z1],
      [x0, z0],
    ],
  ];
  const keys = new Set();
  const minI = Math.floor(Math.max(x0, fullBounds[0] - bufferMetres - tile) / tile);
  const minJ = Math.floor(Math.max(z0, fullBounds[1] - bufferMetres - tile) / tile);
  const maxI = Math.floor(Math.min(x1, fullBounds[2] + bufferMetres + tile) / tile);
  const maxJ = Math.floor(Math.min(z1, fullBounds[3] + bufferMetres + tile) / tile);
  for (let i = minI; i <= maxI; i++)
    for (let j = minJ; j <= maxJ; j++) {
      for (const [type, id, attr, coords, holes] of readTile(bytes, state, i + ',' + j)) {
        if (type === 't' || type === 'c') {
          const x = id / scale,
            z = attr / scale;
          if (x >= x0 && x <= x1 && z >= z0 && z <= z1) (type === 't' ? out.trees : out.crossings).push([x, z]);
          continue;
        }
        if (id && keys.has(id)) continue;
        if (id) keys.add(id);
        const p = expand(coords, scale);
        let a = Infinity,
          b = Infinity,
          c = -Infinity,
          d = -Infinity;
        for (let k = 0; k < p.length; k++) {
          const [x, z] = p[k];
          a = Math.min(a, x);
          b = Math.min(b, z);
          c = Math.max(c, x);
          d = Math.max(d, z);
        }
        if (a > x1 || b > z1 || c < x0 || d < z0) continue;
        const whole = a >= x0 && b >= z0 && c <= x1 && d <= z1;
        if (type === 'r' || type === 'w') {
          const lines = type === 'r' ? out.roads : out.walls;
          for (const path of whole ? [p] : clipLine(p, bounds)) lines.push({ ...attr, p: path });
        } else {
          const features = type === 'a' ? out.areas : out.buildings;
          const rings = [p, ...(holes || []).map((h) => expand(h, scale))];
          if (whole) {
            const feature = { ...attr, p };
            if (rings.length > 1) feature.holes = rings.slice(1);
            features.push(feature);
          } else {
            for (const poly of polygonClipping.intersection(rings, rect)) {
              const [shell, ...inner] = poly.map((r) => r.slice(0, -1));
              if (!shell || shell.length < 3) continue;
              const feature = { ...attr, p: shell };
              if (inner.length) feature.holes = inner;
              features.push(feature);
            }
          }
        }
      }
    }
  const order = { plaza: 0, green: 1, water: 2 };
  out.areas.sort((a, b) => order[a.t] - order[b.t]);
  return out;
}
export default decode;
