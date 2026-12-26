import { decode, metadata } from './citydata/decode.js';
import { absolute } from './elevation/elevation.js';
import localDEM from './elevation/override.js';
let bytes, loading;
export function installCity(data) {
  metadata(data);
  bytes = data;
}
export async function loadCity(progress = () => {}) {
  if (bytes) return;
  if (!loading)
    loading = (async () => {
      try {
        const arrays = [];
        let total = 0;
        for (let i = 0; i < globalThis.cityParts; i++) {
          const b64 = document.getElementById('bin' + i);
          let data;
          if (b64)
            data = Uint8Array.fromBase64
              ? Uint8Array.fromBase64(b64.textContent)
              : Uint8Array.from(atob(b64.textContent), (c) => c.charCodeAt(0));
          else {
            const r = await fetch('./seoul' + i + '.bin');
            if (!r.ok) throw Error('지도 파일을 불러오지 못했습니다');
            data = new Uint8Array(await r.arrayBuffer());
          }
          arrays.push(data);
          total += data.length;
          progress((i + 1) / globalThis.cityParts);
        }
        const result = new Uint8Array(total);
        let off = 0;
        for (const a of arrays) {
          result.set(a, off);
          off += a.length;
        }
        installCity(result);
      } catch (e) {
        loading = null;
        throw e;
      }
    })();
  return loading;
}
export function districtMap({ x, z }) {
  const a = Math.round(x / 10) * 10,
    b = Math.round(z / 10) * 10;
  return decode(bytes, [a - 500, b - 620, a + 500, b + 620]);
}
export function topography([x, z, X, Z], patch = localDEM) {
  let step = 10,
    sample = absolute,
    elevationPatch = null;
  if (patch) {
    const { info, cm, weight } = patch;
    const [x0, z0, x1, z1] = info.bounds;
    if (x1 > x && x0 < X && z1 > z && z0 < Z) {
      step = info.stepM;
      const columns = (x1 - x0) / step + 1,
        rows = (z1 - z0) / step + 1;
      if (
        ![2, 5, 10].includes(step) ||
        info.datum !== 'EGM2008' ||
        info.bounds.some((v) => v % 10) ||
        cm.length !== columns * rows ||
        weight.length !== cm.length
      )
        throw Error('사용자 표고 자료의 격자와 기준면을 확인해 주세요.');
      // Subdivide the original triangle planes outside the supplied data.
      // Resampling the DSM directly on the finer lattice would perturb the
      // unmodified terrain when moving between adjacent city windows.
      const coarse = topography([x, z, X, Z], null).height;
      elevationPatch = info;
      sample = (a, b) => {
        const base = coarse(a, b);
        if (a < x0 || a > x1 || b < z0 || b > z1) return base;
        const i = (a - x0) / step + ((b - z0) / step) * columns;
        return base + (cm[i] * 0.01 - base) * ((weight[i] * step) / info.featherM);
      };
    }
  }
  const n = Math.round((X - x) / step),
    m = Math.round((Z - z) / step),
    w = n + 1;
  const vertices = new Float32Array(w * (m + 1) * 3),
    faces = new Uint32Array(m * n * 6);
  for (let j = 0; j <= m; j++)
    for (let i = 0; i <= n; i++) {
      const a = j * w + i,
        px = x + i * step,
        pz = z + j * step;
      vertices.set([px, sample(px, pz), pz], a * 3);
      if (j < m && i < n) faces.set([a, a + w, a + 1, a + 1, a + w, a + w + 1], (j * n + i) * 6);
    }
  function height(a, b) {
    const u = Math.max(0, Math.min(n, (a - x) / step)),
      v = Math.max(0, Math.min(m, (b - z) / step)),
      i = Math.min(n - 1, u | 0),
      j = Math.min(m - 1, v | 0),
      k = (j * w + i) * 3 + 1;
    const tx = u - i,
      tz = v - j,
      A = vertices[k],
      B = vertices[k + 3],
      C = vertices[k + w * 3],
      D = vertices[k + w * 3 + 3];
    return tx + tz <= 1 ? A + tx * (B - A) + tz * (C - A) : D + (1 - tx) * (C - D) + (1 - tz) * (B - D);
  }
  function grade(x, z, yaw) {
    const a = Math.sin(yaw) * 1.5,
      b = Math.cos(yaw) * 1.5;
    return (height(x - a, z - b) - height(x + a, z + b)) / 3;
  }
  return {
    mesh: { vertices, faces, step },
    height,
    grade,
    terrainSpacing: step,
    elevationPatch,
    elevationBase: 0,
  };
}
