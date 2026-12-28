// A synchronous, offline sample grid. The first call unpacks it once.
import { gunzipSync, strToU8 } from 'fflate';
import encoded from './grid.js';
import { elevationMetadata as meta } from './attribution.js';
export { demNotice, elevationMetadata } from './attribution.js';
const original={...meta};
let w = meta.columns,
  h = meta.rows;
let x0 = (meta.origin.lon - meta.west) * 3600,
  z0 = (meta.north - meta.origin.lat) * 3600;
let east = 3600 / meta.metresPerDegree[0],
  south = 3600 / meta.metresPerDegree[1];
let grid;

export function setTerrain(info,packed) {
  if(!info && meta.origin===original.origin)return;
  const restored=info?decode(packed,info.columns*info.rows,info.columns):null;
  Object.assign(meta,original,info||{});
  if(!info)delete meta.digests;
  w=meta.columns; h=meta.rows;
  x0=(meta.origin.lon-meta.west)*3600;
  z0=(meta.north-meta.origin.lat)*3600;
  east=3600/meta.metresPerDegree[0];
  south=3600/meta.metresPerDegree[1];
  grid=restored;
}
function decode(input,n=w*h,width=w) {
  const packed = input || (Uint8Array.fromBase64 ? Uint8Array.fromBase64(encoded) : strToU8(atob(encoded), true));
  const bytes = gunzipSync(packed);
  if (bytes.length !== n * 2) throw Error('서울 고도 데이터 크기를 확인해 주세요.');
  const values = new Int16Array(n);
  // A pair of prefix sums in two dimensions. Integer wrap restores signed
  // little-endian differences; no dependency on the host byte order.
  for (let j = 0, k = 0; j * width < n; ++j) {
    let dx = 0;
    for (let i = 0; i < width; ++i, ++k) {
      dx = (dx + (bytes[k] | (bytes[k + n] << 8))) & 65535;
      values[k] = dx + (j ? values[k - width] : 0);
    }
  }
  return values;
}

function sample(u, v) {
  grid ??= decode();
  u = Math.max(0, Math.min(w - 1, u));
  v = Math.max(0, Math.min(h - 1, v));
  const i = Math.min(w - 2, u | 0),
    j = Math.min(h - 2, v | 0),
    k = j * w + i;
  const a = u - i,
    b = v - j;
  return (
    meta.quantizationM *
    ((1 - b) * ((1 - a) * grid[k] + a * grid[k + 1]) + b * ((1 - a) * grid[k + w] + a * grid[k + w + 1]))
  );
}

// Input is GLOBAL, not relative to a patch. x east, z south, both in metres.
// Samples beyond the stored rectangle clamp to the nearest grid edge.
export function absolute(x, z) {
  return sample(x0 + x * east, z0 + z * south);
}
export function atLatLon(lat, lon) {
  return sample((lon - meta.west) * 3600, (meta.north - lat) * 3600);
}
