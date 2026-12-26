import { classId } from './sensors.js';
// Three.js -> indexed streams for the software renderer. Static arrays retain
// their identity for reuse by the downstream rasterizer. No WebGL dependency.
import {
  FrontSide,
  Matrix4,
  Frustum,
  Sphere,
  Vector3,
  IcosahedronGeometry,
  OctahedronGeometry,
  CylinderGeometry,
} from 'three';

const sources = new WeakMap(),
  instanceCache = new WeakMap(),
  poseCache = new WeakMap();
const identity = new Matrix4(),
  clip = new Matrix4(),
  frustum = new Frustum();
const scratchSphere = new Sphere(),
  eye = new Vector3();
const MAX_CHUNK = 16000;

function floats(a, size) {
  if (!a) return null;
  if (
    a.array instanceof Float32Array &&
    !a.isInterleavedBufferAttribute &&
    !a.normalized &&
    a.itemSize === size
  )
    return a.array;
  const out = new Float32Array(a.count * size);
  for (let i = 0; i < a.count; i++) {
    out[i * size] = a.getX(i);
    out[i * size + 1] = a.getY(i);
    if (size === 3) out[i * size + 2] = a.getZ(i);
  }
  return out;
}

function source(g, mat) {
  let materials = sources.get(g);
  if (!materials) sources.set(g, (materials = new WeakMap()));
  const a = g.attributes,
    m = mat.color,
    draw = g.drawRange;
  let s = materials.get(mat);
  if (
    s &&
    s.version === mat.version &&
    s.r === m.r &&
    s.g === m.g &&
    s.b === m.b &&
    s.pv === a.position.version &&
    s.cv === a.color?.version &&
    s.uvv === a.uv?.version &&
    s.iv === g.index?.version &&
    s.start === draw.start &&
    s.count === draw.count
  )
    return s;

  const p = floats(a.position, 3),
    uv = floats(a.uv, 2);
  const base = mat.vertexColors ? floats(a.color, 3) : null;
  let c = base;
  if (!base || m.r !== 1 || m.g !== 1 || m.b !== 1) {
    c = new Float32Array(p.length);
    for (let i = 0; i < p.length; i += 3) {
      c[i] = m.r * (base ? base[i] : 1);
      c[i + 1] = m.g * (base ? base[i + 1] : 1);
      c[i + 2] = m.b * (base ? base[i + 2] : 1);
    }
  }
  const start = draw.start,
    n = Math.max(0, Math.min(draw.count, (g.index?.count ?? a.position.count) - start));
  let index;
  if (g.index) {
    const range = g.index.array.subarray(start, start + n);
    index = range instanceof Uint32Array ? range : new Uint32Array(range);
  } else {
    index = new Uint32Array(n);
    for (let i = 0; i < n; i++) index[i] = start + i;
  }
  s = {
    p,
    c,
    uv,
    index,
    version: mat.version,
    r: m.r,
    g: m.g,
    b: m.b,
    pv: a.position.version,
    cv: a.color?.version,
    uvv: a.uv?.version,
    iv: g.index?.version,
    start,
    count: draw.count,
  };
  materials.set(mat, s);
  return s;
}

// Flat-shaded tree and street props have many duplicated vertices. In the absence
// of a texture those UV seams do not affect the CPU renderer's triangle normals.
function weld(s) {
  if (s.compact) return s.compact;
  const p = [],
    c = [],
    uv = s.uv ? [] : null,
    ids = new Map(),
    remap = new Uint32Array(s.p.length / 3);
  for (let i = 0, j = 0; i < s.p.length; i += 3, j++) {
    const x = s.p[i],
      y = s.p[i + 1],
      z = s.p[i + 2];
    const key = [x, y, z, s.c[i], s.c[i + 1], s.c[i + 2]].join();
    let k = ids.get(key);
    if (k === undefined) {
      ids.set(key, (k = p.length / 3));
      p.push(x, y, z);
      c.push(s.c[i], s.c[i + 1], s.c[i + 2]);
      if (uv) uv.push(s.uv[j * 2], s.uv[j * 2 + 1]);
    }
    remap[j] = k;
  }
  return (s.compact = {
    p: new Float32Array(p),
    c: new Float32Array(c),
    uv: uv ? new Float32Array(uv) : null,
    index: s.index.map((i) => remap[i]),
  });
}

function allocate(s, n) {
  return {
    p: new Float32Array(s.p.length * n),
    c: new Float32Array(s.c.length * n),
    uv: s.uv ? new Float32Array(s.uv.length * n) : null,
    index: new Uint32Array(s.index.length * n),
  };
}

function bake(o, s, order, limit, cacheable) {
  const n = order ? order.length : o.count;
  const data = limit || allocate(s, n),
    { p, c, index, uv } = data;
  const m = o.instanceMatrix.array,
    t = o.instanceColor?.array;
  const pos = s.p,
    color = s.c,
    ix = s.index;
  let xmin = Infinity,
    xmax = -Infinity,
    ymin = Infinity,
    ymax = -Infinity,
    zmin = Infinity,
    zmax = -Infinity;
  for (let i = 0; i < n; i++) {
    const id = order ? order[i] : i,
      a = id * 16,
      k = id * 3;
    const m00 = m[a],
      m10 = m[a + 1],
      m20 = m[a + 2],
      m01 = m[a + 4],
      m11 = m[a + 5],
      m21 = m[a + 6],
      m02 = m[a + 8],
      m12 = m[a + 9],
      m22 = m[a + 10],
      tx = m[a + 12],
      ty = m[a + 13],
      tz = m[a + 14];
    const cr = t ? t[k] : 1,
      cg = t ? t[k + 1] : 1,
      cb = t ? t[k + 2] : 1;
    const start = i * pos.length;
    for (let j = 0; j < pos.length; j += 3) {
      const x = pos[j],
        y = pos[j + 1],
        z = pos[j + 2],
        h = start + j;
      const X = m00 * x + m01 * y + m02 * z + tx,
        Y = m10 * x + m11 * y + m12 * z + ty,
        Z = m20 * x + m21 * y + m22 * z + tz;
      p[h] = X;
      p[h + 1] = Y;
      p[h + 2] = Z;
      c[h] = color[j] * cr;
      c[h + 1] = color[j + 1] * cg;
      c[h + 2] = color[j + 2] * cb;
      if (cacheable) {
        xmin = Math.min(xmin, X);
        xmax = Math.max(xmax, X);
        ymin = Math.min(ymin, Y);
        ymax = Math.max(ymax, Y);
        zmin = Math.min(zmin, Z);
        zmax = Math.max(zmax, Z);
      }
    }
    if (!limit) {
      const offset = start / 3,
        k0 = i * ix.length;
      for (let j = 0; j < ix.length; j++) index[k0 + j] = offset + ix[j];
      if (uv) uv.set(s.uv, i * s.uv.length);
    }
  }
  if (cacheable)
    data.sphere = new Sphere(
      new Vector3((xmin + xmax) * 0.5, (ymin + ymax) * 0.5, (zmin + zmax) * 0.5),
      Math.hypot(xmax - xmin, ymax - ymin, zmax - zmin) * 0.5,
    );
  return data;
}

// Keep the collision scene untouched. Only small, repeated plant meshes switch
// silhouette once their detail occupies just a few pixels in the fallback view.
function foliage(o) {
  if (!o.instanceColor || o.material.map || o.material.vertexColors || o.count < 100) return null;
  const g = o.geometry,
    p = g.parameters;
  if (!p) return null;
  let proxy;
  if (g.type === 'DodecahedronGeometry' && p.radius <= 0.6) proxy = new OctahedronGeometry(p.radius * 1.07);
  if (g.type === 'IcosahedronGeometry' && p.radius <= 0.6 && p.detail > 0)
    proxy = new IcosahedronGeometry(p.radius * 1.03);
  if (g.type === 'CylinderGeometry' && p.radialSegments === 9 && p.radiusTop === 0.5 && p.height === 1) {
    proxy = new CylinderGeometry(0.5, 0.5, 1, 5, 1, true);
  }
  return proxy ? weld(source(proxy, o.material)) : null;
}
function instances(o, src, spatial) {
  let state = instanceCache.get(o);
  const fixed = o.frustumCulled,
    count = o.count,
    mv = o.instanceMatrix.version,
    cv = o.instanceColor?.version;
  const s = o.material.map ? src : weld(src);
  if (
    state &&
    state.s === s &&
    state.count === count &&
    state.spatial === spatial &&
    state.fixed === fixed &&
    state.mv === mv &&
    state.cv === cv &&
    fixed
  )
    return state.chunks;
  let chunks = [];
  if (!fixed) {
    // Active route markers are rewritten every tick, including the first segment.
    const reuse = state && !state.fixed && state.s === s && state.count === count ? state.chunks[0] : null;
    chunks = [bake(o, s, null, reuse, false)];
  } else if (!spatial || count < 64) {
    chunks = [bake(o, s, null, null, true)];
  } else {
    // Group by local XZ cells. Instance geometry is baked once in mesh-local space.
    const cells = new Map(),
      m = o.instanceMatrix.array,
      proxy = foliage(o),
      size = proxy ? 56 : 112;
    const cap = Math.max(1, Math.floor((MAX_CHUNK * 3) / Math.max(s.p.length, s.index.length)));
    for (let i = 0; i < count; i++) {
      const key = Math.round(m[16 * i + 12] / size) + ',' + Math.round(m[16 * i + 14] / size);
      let cell = cells.get(key);
      if (!cell) cells.set(key, (cell = []));
      cell.push(i);
    }
    for (const cell of cells.values())
      for (let i = 0; i < cell.length; i += cap) {
        const order = cell.slice(i, i + cap);
        const q = bake(o, s, order, null, true);
        if (proxy) q.low = bake(o, proxy, order, null, false);
        chunks.push(q);
      }
  }
  instanceCache.set(o, { s, count, spatial, fixed, mv, cv, chunks });
  return chunks;
}

// Actors use one rigid influence or two normalized influences at flexible seams.
// The bind pose is at the origin, so the skeleton includes its world transform.
// Leave wheels and other rigid parts on the single matrix fast path.
function skin(mesh, s) {
  const skeleton = mesh.skeleton;
  skeleton.update();
  const b = skeleton.boneMatrices,
    joints = mesh.geometry.attributes.skinIndex.array,
    weights = mesh.geometry.attributes.skinWeight.array;
  let output = poseCache.get(mesh);
  if (!output || output.length !== s.p.length) poseCache.set(mesh, (output = new Float32Array(s.p.length)));
  const p = s.p;
  for (let i = 0, k = 0; i < p.length; i += 3, k += 4) {
    const j = joints[k] * 16,
      x = p[i],
      y = p[i + 1],
      z = p[i + 2];
    output[i] = b[j] * x + b[j + 4] * y + b[j + 8] * z + b[j + 12];
    output[i + 1] = b[j + 1] * x + b[j + 5] * y + b[j + 9] * z + b[j + 13];
    output[i + 2] = b[j + 2] * x + b[j + 6] * y + b[j + 10] * z + b[j + 14];
    const fraction = weights[k + 1];
    if (fraction > 0) {
      const q = joints[k + 1] * 16;
      output[i] += fraction * (b[q] * x + b[q + 4] * y + b[q + 8] * z + b[q + 12] - output[i]);
      output[i + 1] += fraction * (b[q + 1] * x + b[q + 5] * y + b[q + 9] * z + b[q + 13] - output[i + 1]);
      output[i + 2] += fraction * (b[q + 2] * x + b[q + 6] * y + b[q + 10] * z + b[q + 14] - output[i + 2]);
    }
  }
  return output;
}

/** render(positionXYZ, linearRGB, uvOrNull, triangleIndices, worldMatrix, texture, flags)
 * Pass a camera for object and instance-cell frustum culling. */
export function batch(scene, render, camera = null) {
  scene.updateMatrixWorld();
  if (camera) {
    camera.updateMatrixWorld();
    eye.setFromMatrixPosition(camera.matrixWorld);
    frustum.setFromProjectionMatrix(
      clip.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
    );
  }
  scene.traverseVisible((o) => {
    if (!o.isMesh || o.isLine || !o.geometry?.attributes?.position) return;
    const mat = o.material;
    if (!mat || mat.isShaderMaterial || mat.transparent || mat.visible === false || !mat.color) return;
    if (camera && !o.isInstancedMesh && o.frustumCulled && !frustum.intersectsObject(o)) return;
    const world = o.matrixWorld,
      texture = mat.map || null;
    let parent = o;
    while (parent && !parent.userData.semantic) parent = parent.parent;
    const flags = {
      semantic: classId[parent?.userData.semantic] ?? (scene.skyPhoto ? classId.unknown : classId.warehouse),
      unlit: !!mat.isMeshBasicMaterial,
      shadow: !!o.castShadow,
      cutout: mat.alphaTest > 0,
      ridge: mat.fog === false,
      frontOnly: mat.side === FrontSide && world.determinant() > 0,
      static:
        !o.isSkinnedMesh &&
        o.frustumCulled &&
        (o.isInstancedMesh || o.parent === scene || o.parent?.name === '광화문광장'),
    };
    const s = source(o.geometry, mat);
    if (!s.index.length) return;
    if (o.isInstancedMesh) {
      if (o.count === 0) return;
      for (const q of instances(o, s, !!camera)) {
        let draw = q;
        if (camera && q.sphere) {
          scratchSphere.copy(q.sphere).applyMatrix4(world);
          if (!frustum.intersectsSphere(scratchSphere)) continue;
          if (q.low && scratchSphere.distanceToPoint(eye) > 66) draw = q.low;
        }
        render(draw.p, draw.c, draw.uv, draw.index, world, texture, flags);
      }
    } else if (o.isSkinnedMesh) {
      render(skin(o, s), s.c, s.uv, s.index, identity, texture, flags);
    } else {
      render(s.p, s.c, s.uv, s.index, world, texture, flags);
    }
  });
}
