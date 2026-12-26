// Terrain mesh and surface decals share the same triangulation. Coordinates
// within this module are crop-centred ENU, but height() accepts app x and z.
import earcut from 'earcut';
const round = (n) => Math.round(n * 1e6) / 1e6;
const cross = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
const clamp = (x, a, b) => Math.max(a, Math.min(x, b));

// Half-space clipping for convex triangles (dot(n, p) >= c).
function cut(p, nx, ny, c) {
  if (!p.length) return p;
  const out = [];
  let a = p.at(-1),
    da = a[0] * nx + a[1] * ny - c;
  for (const b of p) {
    const db = b[0] * nx + b[1] * ny - c;
    if (da < 0 !== db < 0) {
      const t = da / (da - db);
      out.push([a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]);
    }
    if (db >= 0) out.push(b);
    a = b;
    da = db;
  }
  return out;
}

export function makeTerrain(frame, height, spacing = 10) {
  const { cx, cz, width, depth } = frame;
  const nx = clamp(Math.ceil(width / spacing), 1, 144),
    ny = clamp(Math.ceil(depth / spacing), 1, 144);
  const x0 = -width / 2,
    y0 = -depth / 2,
    dx = width / nx,
    dy = depth / ny;
  const vertices = [],
    faces = [],
    idx = (i, j) => j * (nx + 1) + i;
  let min = Infinity,
    max = -Infinity;
  for (let j = 0; j <= ny; j++)
    for (let i = 0; i <= nx; i++) {
      const x = x0 + dx * i,
        y = y0 + dy * j,
        z = round(height(cx + x, cz - y));
      if (!Number.isFinite(z)) throw Error('유효하지 않은 지형 표고입니다.');
      min = Math.min(min, z);
      max = Math.max(max, z);
      vertices.push([x, y, z]);
      if (i && j) {
        const a = idx(i - 1, j - 1),
          b = a + 1,
          c = idx(i, j),
          d = c - 1;
        faces.push([a, b, c], [a, c, d]);
      }
    }
  const surfaceTriangles = faces.length;
  // Watertight exterior. The underside is one fan, deliberately independent
  // of the higher-resolution cap so the collision mesh stays compact.
  const perimeter = [];
  for (let i = 0; i < nx; ++i) perimeter.push(idx(i, 0));
  for (let j = 0; j < ny; ++j) perimeter.push(idx(nx, j));
  for (let i = nx; i > 0; --i) perimeter.push(idx(i, ny));
  for (let j = ny; j > 0; --j) perimeter.push(idx(0, j));
  const base = min - 0.4,
    centre = vertices.length;
  vertices.push([0, 0, base]);
  for (const k of perimeter) vertices.push([vertices[k][0], vertices[k][1], base]);
  for (let i = 0; i < perimeter.length; ++i) {
    const j = (i + 1) % perimeter.length,
      a = perimeter[i],
      b = perimeter[j],
      lowA = centre + 1 + i,
      lowB = centre + 1 + j;
    faces.push([lowA, lowB, b], [lowA, b, a], [centre, lowB, lowA]);
  }
  const mesh = {
    id: 'Ground',
    kind: 'ground',
    color: '#b4bfab',
    collision: true,
    dynamic: false,
    vertices,
    faces,
    features: [
      { firstTriangle: 0, triangleCount: surfaceTriangles, top: max, bottom: min },
      {
        firstTriangle: surfaceTriangles,
        triangleCount: faces.length - surfaceTriangles,
        top: max,
        bottom: base,
      },
    ],
  };

  // Use the exact same triangle plane that the external simulator collides
  // against, not the underlying bilinear elevation model between samples.
  function at(u, v) {
    const i = clamp(Math.floor(u), 0, nx - 1),
      j = clamp(Math.floor(v), 0, ny - 1);
    const a = idx(i, j),
      c = idx(i + 1, j + 1),
      f = u - i,
      g = v - j;
    return (
      (1 - Math.max(f, g)) * vertices[a][2] +
      Math.min(f, g) * vertices[c][2] +
      Math.abs(f - g) * vertices[f >= g ? a + 1 : c - 1][2]
    );
  }
  function local(x, y) {
    const u = (x - x0) / dx,
      v = (y - y0) / dy;
    return u < 0 || v < 0 || u > nx || v > ny ? height(cx + x, cz - y) : at(u, v);
  }

  // Intersect each source triangle with the actual terrain triangles so a
  // plaza or a road does not float over a valley or cut through a hill.
  function drape(g, rings, offset) {
    const firstFace = g.faces.length;
    const holes = [],
      pts = [];
    for (const r of rings) {
      if (pts.length) holes.push(pts.length);
      for (const [x, y] of r) pts.push([(x - x0) / dx, (y - y0) / dy]);
    }
    const tris = earcut(pts.flat(), holes);
    const index = new Map();
    function vertex(p) {
      const x = round(p[0] * dx + x0),
        y = round(p[1] * dy + y0);
      const key = x + ' ' + y;
      if (index.has(key)) return index.get(key);
      const k = g.vertices.length;
      g.vertices.push([x, y, round(at(p[0], p[1]) + offset)]);
      index.set(key, k);
      return k;
    }
    function append(poly) {
      if (poly.length < 3) return;
      const a = vertex(poly[0]);
      let b = vertex(poly[1]);
      for (let i = 2; i < poly.length; i++) {
        const c = vertex(poly[i]),
          area = cross(g.vertices[a], g.vertices[b], g.vertices[c]);
        if (Math.abs(area) > 1e-9) g.faces.push(area > 0 ? [a, b, c] : [a, c, b]);
        b = c;
      }
    }
    for (let k = 0; k < tris.length; k += 3) {
      const p = tris.slice(k, k + 3).map((i) => pts[i]);
      const loY = Math.max(0, Math.floor(Math.min(...p.map((q) => q[1]))));
      const hiY = Math.min(ny, Math.ceil(Math.max(...p.map((q) => q[1]))));
      for (let j = loY; j < hiY; j++) {
        const strip = cut(cut(p, 0, 1, j), 0, -1, -j - 1);
        if (strip.length < 3) continue;
        const loX = Math.max(0, Math.floor(Math.min(...strip.map((q) => q[0]))));
        const hiX = Math.min(nx, Math.ceil(Math.max(...strip.map((q) => q[0]))));
        for (let i = loX; i < hiX; i++) {
          const cell = cut(cut(strip, 1, 0, i), -1, 0, -i - 1);
          if (cell.length < 3) continue;
          append(cut(cell, 1, -1, i - j));
          append(cut(cell, -1, 1, j - i));
        }
      }
    }
    return g.faces.length > firstFace;
  }

  return {
    mesh,
    local,
    drape,
    metadata: {
      minSurfaceZ: min,
      maxSurfaceZ: max,
      dxM: round(dx),
      dyM: round(dy),
      columns: nx + 1,
      rows: ny + 1,
      surfaceTriangles,
      diagonal: 'SW to NE',
      firstVertex: 'SW',
      rowDirection: 'north',
      centerZ: round(local(0, 0)),
      collision: true,
      bottomZ: round(base),
    },
  };
}
