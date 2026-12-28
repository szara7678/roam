// Browser + Node, no server or external assets. Source metres are Three.js Y-up
// (east, up, south). Geometry in every output uses one crop-centred ENU frame.
import earcut from 'earcut';
import polygonClipping from 'polygon-clipping';
import { zipSync, strToU8 } from 'fflate';
import { makeTerrain } from './elevation/terrain-export.js';
import { demNotice, elevationMetadata } from './elevation/attribution.js';

const visualLayers = new Set([
  'road',
  'paint',
  'park',
  'plaza',
  'water',
  'footway',
  'green',
  'grass',
  'crossing',
  'cycleway',
  'line',
  'sidewalk',
  'rail',
  'river',
]);
const safe = (s) =>
  String(s ?? 'object')
    .replace(/[^A-Za-z0-9_]/g, '_')
    .slice(0, 36) || 'object';
const round = (n) => Math.round(n * 1e6) / 1e6;
const positive = (n) => Number.isFinite(n) && n > 0;
const collide = (obj) => obj.collision ?? (!obj.visualOnly && !visualLayers.has(obj.kind));
const vec = (a) => a.map(round).join(' ');
const tuple = (a) => '(' + a.map(round).join(', ') + ')';
const area2 = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
const colorHex = (s) => {
  if (typeof s === 'number') s = '#' + (s >>> 0).toString(16).padStart(6, '0');
  if (/^#[a-f0-9]{3}$/i.test(s)) s = '#' + [...s.slice(1)].map((v) => v + v).join('');
  return /^#[a-f0-9]{6}$/i.test(s) ? s.toLowerCase() : '#a9b6bc';
};
const srgb = (s) =>
  s
    .slice(1)
    .match(/../g)
    .map((c) => parseInt(c, 16) / 255);
const linear = (s) => srgb(s).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));

function rectFrame(rect) {
  const x0 = Math.min(rect.x0, rect.x1),
    x1 = Math.max(rect.x0, rect.x1);
  const z0 = Math.min(rect.z0, rect.z1),
    z1 = Math.max(rect.z0, rect.z1);
  const cx = (x0 + x1) / 2,
    cz = (z0 + z1) / 2;
  const width = x1 - x0,
    depth = z1 - z0;
  if (![x0, x1, z0, z1].every(Number.isFinite) || Math.min(width, depth) < 0.05)
    throw Error('내보낼 영역의 가로와 세로가 5 cm 이상이어야 합니다.');
  return { x0, x1, z0, z1, cx, cz, width, depth };
}

function boxRing(x, y, w, d, yaw) {
  const c = Math.cos(yaw),
    s = Math.sin(yaw);
  return [
    [-w / 2, -d / 2],
    [w / 2, -d / 2],
    [w / 2, d / 2],
    [-w / 2, d / 2],
  ].map(([u, v]) => [x + c * u - s * v, y + s * u + c * v]);
}

function ring(points, wantCCW) {
  const p = [];
  for (const [x, y] of points) {
    const q = [round(x), round(y)];
    if (p.length && p.at(-1)[0] === q[0] && p.at(-1)[1] === q[1]) continue;
    p.push(q);
  }
  if (p.length && p[0][0] === p.at(-1)[0] && p[0][1] === p.at(-1)[1]) p.pop();
  // Earcut can discard aligned roof vertices. Remove these on walls too.
  for (let i = p.length - 1; i >= 0 && p.length >= 3; --i) {
    if (Math.abs(area2(p[(i + p.length - 1) % p.length], p[i], p[(i + 1) % p.length])) < 1e-10) p.splice(i, 1);
  }
  if (p.length < 3) return null;
  const area = p.reduce((s, a, i) => s + area2([0, 0], a, p[(i + 1) % p.length]), 0);
  if (Math.abs(area) < 1e-7) return null;
  return area > 0 === wantCCW ? p : p.reverse();
}

// A concave footprint can split into disconnected pieces when cropped.
// Keep those separate, preserving holes, so cut edges do not become phantom walls.
function clipped(rings, frame, mask) {
  const { width, depth } = frame;
  for (let k = 0; k < 2; k++) {
    const r = (k ? depth : width) / 2;
    if (rings[0].every((p) => p[k] <= -r) || rings[0].every((p) => p[k] >= r)) return [];
  }
  const inside = rings[0].every((p) => Math.abs(p[0]) <= width / 2 && Math.abs(p[1]) <= depth / 2);
  const result = inside ? [rings] : polygonClipping.intersection(rings, mask);
  return result
    .map((poly) => poly.map((r, i) => ring(r, i === 0)))
    .filter((p) => p[0])
    .map((p) => p.filter(Boolean));
}

function extrude(g, rings, bottom, top, flat) {
  const holes = [],
    base = [];
  for (const r of rings) {
    if (base.length) holes.push(base.length);
    for (const p of r) base.push(p);
  }
  const tri = earcut(base.flat(), holes);
  if (!tri.length) return false;
  const start = g.vertices.length,
    n = base.length;
  for (const [x, y] of base) g.vertices.push([x, y, top]);
  if (!flat) for (const [x, y] of base) g.vertices.push([x, y, bottom]);
  for (let i = 0; i < tri.length; i += 3) {
    const a = tri[i],
      b = tri[i + 1],
      c = tri[i + 2];
    const orientation = area2(base[a], base[b], base[c]);
    if (Math.abs(orientation) < 1e-12) continue;
    const t = orientation > 0 ? [a, b, c] : [a, c, b];
    g.faces.push(t.map((j) => start + j));
    if (!flat) g.faces.push(t.reverse().map((j) => start + n + j));
  }
  if (!flat) {
    let first = start;
    for (const r of rings) {
      for (let i = 0; i < r.length; i++) {
        const a = first + i,
          b = first + ((i + 1) % r.length);
        g.faces.push([a + n, b + n, b], [a + n, b, a]);
      }
      first += r.length;
    }
  }
  return true;
}

// Binary PGM, rows from north to south. Preserve narrow obstacles by also
// marking boundary pixels. A free cell means no static volume in the height band.
function occupancy({ width, depth }) {
  const res = Math.max(0.05, Math.ceil((Math.max(width, depth) / 4096) * 100) / 100);
  const w = Math.ceil(width / res - 1e-8),
    h = Math.ceil(depth / res - 1e-8);
  const minX = -width / 2,
    maxY = depth / 2,
    minY = maxY - h * res;
  const header = strToU8('P5\n' + w + ' ' + h + '\n255\n');
  const pgm = new Uint8Array(header.length + w * h);
  pgm.set(header);
  const pixels = pgm.subarray(header.length);
  pixels.fill(254);
  if (w * res - width > 1e-7) for (let r = 0; r < h; ++r) pixels[r * w + w - 1] = 205;
  if (h * res - depth > 1e-7) pixels.fill(205, w * (h - 1));
  const metadata = {
    resolution: res,
    width: w,
    height: h,
    origin: [round(minX), round(minY), 0],
    heightBandM: [0, 1.8],
  };
  const yaml =
    'image: map.pgm\nmode: trinary\nresolution: ' +
    res +
    '\norigin: ' +
    JSON.stringify(metadata.origin) +
    '\nnegate: 0\noccupied_thresh: 0.65\nfree_thresh: 0.196\n';
  function fill(rings, bottom, top) {
    if (bottom >= 1.8 || top <= 0) return;
    const scans = new Map();
    for (const ring of rings) {
      const p = ring.map(([x, y]) => [(x - minX) / res, (maxY - y) / res]);
      for (let i = 0; i < p.length; ++i) {
        let [ax, ay] = p[i],
          [bx, by] = p[(i + 1) % p.length];
        if (ay > by) [ax, ay, bx, by] = [bx, by, ax, ay];
        const dx = bx - ax,
          dy = by - ay;
        const xAt = (y) => ax + ((y - ay) / dy) * dx;
        for (let row = Math.max(0, Math.floor(ay)); row <= Math.min(h - 1, Math.floor(by)); row++) {
          const x0 = dy > 0 ? xAt(Math.max(ay, row)) : ax,
            x1 = dy > 0 ? xAt(Math.min(by, row + 1)) : bx;
          const left = Math.max(0, Math.floor(Math.min(x0, x1))),
            right = Math.min(w, Math.floor(Math.max(x0, x1)) + 1);
          if (left < right) pixels.fill(0, row * w + left, row * w + right);
          if (row + 0.5 >= ay && row + 0.5 < by) {
            if (!scans.has(row)) scans.set(row, []);
            scans.get(row).push(xAt(row + 0.5));
          }
        }
      }
    }
    for (const [row, xs] of scans) {
      xs.sort((a, b) => a - b);
      for (let i = 1; i < xs.length; i += 2) {
        const l = Math.max(0, Math.floor(xs[i - 1])),
          r = Math.min(w, Math.ceil(xs[i]));
        if (r > l) pixels.fill(0, row * w + l, row * w + r);
      }
    }
  }
  return { pgm, yaml, metadata, fill };
}

function compile(frame, boxes, polygons, terrain) {
  const { width, depth, cx, cz } = frame;
  const grid = occupancy(frame),
    mask = [boxRing(0, 0, width, depth, 0)];
  const primitives = [],
    batches = new Map();
  const statistics = { clippedDynamicsFrozen: 0, invalid: 0, polygons: 0, staticBoxes: 0, dynamicBoxes: 0 };
  if (terrain) batches.set('terrain', terrain.mesh);
  else
    primitives.push({
      id: 'Ground',
      kind: 'ground',
      center: [0, 0, -0.1],
      size: [width, depth, 0.2],
      yaw: 0,
      color: '#b7c1bc',
      collision: true,
      dynamic: false,
    });
  function addMesh(obj, rings, bottom, top, isBox = false) {
    const kind = obj.kind || 'object',
      color = colorHex(obj.color),
      collision = collide(obj);
    const flat = !isBox && !collision,
      key = [kind, color, collision].join(':');
    if (flat && top <= 0) top = 0.002;
    if (flat && obj.crossing) top = Math.max(top, 0.04);
    if (![bottom, top].every(Number.isFinite) || (!flat && top - bottom < 1e-5)) {
      statistics.invalid++;
      return;
    }
    const pieces = clipped(rings, frame, mask);
    if (!pieces.length) return;
    if (obj.dynamic) statistics.clippedDynamicsFrozen++;
    const g = batches.get(key) || {
      id: 'Mesh_' + batches.size + '_' + safe(kind),
      color,
      kind,
      collision,
      dynamic: false,
      vertices: [],
      faces: [],
      features: [],
    };
    for (const r of pieces) {
      const offset = g.faces.length;
      let lo = bottom,
        hi = top,
        anchor = 0;
      if (terrain && !flat && !obj.absoluteY) {
        if (isBox) {
          anchor = terrain.local(obj.x - cx, cz - obj.z);
          lo += anchor;
          hi += anchor;
        } else if (kind === 'building' && bottom === 0) {
          // Match Sim's foundation and level roof on the ORIGINAL footprint.
          // A crop must not move the surviving part of a roof up or down.
          let lowest = Infinity,
            highest = -Infinity;
          for (const [x, z] of obj.points) {
            const iz = terrain.local(x - cx, cz - z);
            lowest = Math.min(lowest, iz);
            highest = Math.max(highest, iz);
          }
          lo = lowest - 1;
          anchor = highest;
          hi = highest + top;
        } else {
          // Keep the roof level. Sink the foundation to the lowest sampled
          // perimeter point instead of leaving a gap along a downhill wall.
          const outer = r[0];
          let sumX = 0,
            sumY = 0,
            lowest = Infinity,
            highest = -Infinity;
          for (let k = 0; k < outer.length; k++) {
            const [x, y] = outer[k],
              [u, v] = outer[(k + 1) % outer.length];
            sumX += x;
            sumY += y;
            const steps = Math.max(1, Math.ceil(Math.hypot(u - x, v - y) / 5));
            for (let n = 0; n < steps; n++) {
              const ground = terrain.local(x + ((u - x) * n) / steps, y + ((v - y) * n) / steps);
              lowest = Math.min(lowest, ground);
              highest = Math.max(highest, ground);
            }
          }
          anchor = terrain.local(sumX / outer.length, sumY / outer.length);
          lo += bottom > 0 ? anchor : Math.min(lowest, anchor) - 0.05;
          hi = bottom > 0 ? anchor + top : Math.max(anchor + top, highest + 0.05);
        }
      }
      const baked = terrain && flat && !obj.absoluteY ? terrain.drape(g, r, top) : extrude(g, r, lo, hi, flat);
      if (!baked) {
        statistics.invalid++;
        continue;
      }
      const slice = {
        firstTriangle: offset,
        triangleCount: g.faces.length - offset,
        bottom: round(lo),
        top: round(hi),
      };
      if (terrain && !obj.absoluteY) {
        if (flat) slice.surfaceOffsetM = top;
        else slice.anchorZ = round(anchor);
      }
      if (obj.name || obj.label) slice.name = obj.name || obj.label;
      if (obj.source) {
        if (kind === 'building') slice.heightSource = obj.source;
        else slice.source = obj.source;
      }
      if (obj.bridge) slice.bridge = true;
      if (obj.style) slice.style = obj.style;
      if (obj.crossing) slice.crossing = true;
      if (obj.dynamic) slice.frozenAtBoundary = true;
      g.features.push(slice);
      batches.set(key, g);
      if (collision) {
        const ref = terrain && obj.absoluteY ? terrain.local(r[0][0][0], r[0][0][1]) : 0;
        grid.fill(r, bottom - ref, top - ref);
      }
      statistics.polygons++;
    }
  }

  for (const p of polygons) {
    if (!p.points || p.points.length < 3) {
      statistics.invalid++;
      continue;
    }
    const rings = [p.points, ...(p.holes || [])].map((r) => r.map(([x, z]) => [x - cx, cz - z]));
    if (rings.some((r) => r.length < 3 || !r.every((a) => a.every(Number.isFinite)))) {
      statistics.invalid++;
      continue;
    }
    addMesh(p, rings, p.bottom ?? 0, p.top ?? 0.002);
  }

  for (const b of boxes) {
    const { w, h, d, y, yaw = 0 } = b,
      x = b.x - cx,
      north = cz - b.z;
    if (![x, north, y, yaw].every(Number.isFinite) || ![w, h, d].every(positive)) {
      statistics.invalid++;
      continue;
    }
    const r = boxRing(x, north, w, d, yaw);
    if (!r.every(([u, v]) => Math.abs(u) <= width / 2 + 1e-8 && Math.abs(v) <= depth / 2 + 1e-8)) {
      addMesh(b, [r], y - h / 2, y + h / 2, true);
      continue;
    }
    const collision = collide(b),
      dynamic = Boolean(b.dynamic && collision);
    const ground = terrain ? terrain.local(x, north) : 0;
    let worldZ = b.absoluteY ? y : y + ground;
    if (terrain && dynamic) {
      // A fresh box on a slope should not start half inside its collider.
      for (const [u, v] of r) worldZ = Math.max(worldZ, terrain.local(u, v) + h / 2);
    }
    const item = {
      id: 'Box_' + primitives.length + '_' + safe(b.kind),
      kind: b.kind || 'object',
      center: [x, north, worldZ],
      size: [w, d, h],
      yaw,
      color: colorHex(b.color),
      collision,
      dynamic,
    };
    if (b.name) item.name = b.name;
    if (dynamic) {
      item.mass = positive(b.mass) ? b.mass : Math.max(0.01, 50 * w * h * d);
      statistics.dynamicBoxes++;
    } else {
      if (collision) grid.fill([r], worldZ - ground - h / 2, worldZ - ground + h / 2);
      statistics.staticBoxes++;
    }
    primitives.push(item);
  }
  return { primitives, batches: [...batches.values()], grid, statistics };
}

// Stable, positive, one-based OBJ indices and sharp face normals.
function objPart(mesh, offset = 0, normalOffset = 0, material = false) {
  const { vertices, faces, id } = mesh,
    lines = ['o ' + id];
  if (material) lines.push('usemtl mat' + mesh.color.slice(1));
  for (const v of vertices) lines.push('v ' + vec(v));
  for (let i = 0; i < faces.length; ++i) {
    const [a, b, c] = faces[i].map((j) => vertices[j]);
    const u = b.map((x, j) => x - a[j]),
      v = c.map((x, j) => x - a[j]);
    const normal = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const norm = Math.hypot(...normal);
    lines.push('vn ' + vec(normal.map((x) => x / norm)));
    lines.push('f ' + faces[i].map((j) => j + 1 + offset + '//' + (i + 1 + normalOffset)).join(' '));
  }
  return lines.join('\n') + '\n';
}

function boxMesh(b) {
  const [x, y, z] = b.center,
    [w, d, h] = b.size;
  const m = { ...b, vertices: [], faces: [] };
  extrude(m, [boxRing(x, y, w, d, b.yaw)], z - h / 2, z + h / 2, false);
  return m;
}

function sdfShape(p) {
  const pose = p.size && !p.dynamic ? `<pose>${vec(p.center)} 0 0 ${p.yaw}</pose>` : '';
  const shape = p.size
    ? `<box><size>${vec(p.size)}</size></box>`
    : `<mesh><uri>meshes/${p.id}.obj</uri></mesh>`;
  const geom = pose + '<geometry>' + shape + '</geometry>';
  const rgba = vec(srgb(p.color)) + ' 1';
  return (
    (p.collision ? `<collision name="c_${p.id}">${geom}</collision>\n` : '') +
    `<visual name="v_${p.id}">${geom}<material><ambient>${rgba}</ambient><diffuse>${rgba}</diffuse></material></visual>\n`
  );
}

function sdfRigidBox(p) {
  const [x, y, z] = p.size,
    k = p.mass / 12;
  const inertia = `<ixx>${k * (y * y + z * z)}</ixx><iyy>${k * (x * x + z * z)}</iyy><izz>${k * (x * x + y * y)}</izz>`;
  return `<model name="${p.id}"><static>false</static><pose>${vec(p.center)} 0 0 ${p.yaw}</pose>
  <link name="body"><inertial><mass>${p.mass}</mass><inertia>${inertia}</inertia></inertial>
  ${sdfShape(p)}</link></model>\n`;
}

function sdf(name, geo, objects, notice) {
  return `<?xml version="1.0" encoding="UTF-8"?>
<!-- ${notice} -->
<sdf version="1.9">
<world name="test_${safe(name)}">
  <gravity>0 0 -9.81</gravity>
  ${
    geo
      ? `<spherical_coordinates><surface_model>EARTH_WGS84</surface_model><world_frame_orientation>ENU</world_frame_orientation>
  <latitude_deg>${geo.center.lat}</latitude_deg><longitude_deg>${geo.center.lon}</longitude_deg>
  <elevation>${geo.elevationBaseM ?? 0}</elevation><heading_deg>0</heading_deg></spherical_coordinates>`
      : ''
  }
  <physics name="step_1ms" type="ignored"><max_step_size>0.001</max_step_size><real_time_factor>1</real_time_factor></physics>
  <plugin filename="gz-sim-physics-system" name="gz::sim::systems::Physics"/>
  <plugin filename="gz-sim-user-commands-system" name="gz::sim::systems::UserCommands"/>
  <plugin filename="gz-sim-scene-broadcaster-system" name="gz::sim::systems::SceneBroadcaster"/>
  <plugin filename="gz-sim-sensors-system" name="gz::sim::systems::Sensors"><render_engine>ogre2</render_engine></plugin>
  <scene><ambient>0.52 0.57 0.65 1</ambient><background>0.68 0.82 0.95 1</background></scene>
  <light name="sun" type="directional">
    <pose>0 0 120 0 0 0</pose><cast_shadows>true</cast_shadows>
    <diffuse>0.93 0.91 0.83 1</diffuse><specular>0.24 0.24 0.24 1</specular>
    <direction>-0.48 0.26 -0.85</direction>
  </light>
  <model name="Environment"><static>true</static><link name="site">
${objects
  .filter((o) => !o.dynamic)
  .map(sdfShape)
  .join('')}
  </link></model>
${objects
  .filter((o) => o.dynamic)
  .map(sdfRigidBox)
  .join('')}
</world>
</sdf>
`;
}

function usdShape(o) {
  const api = [];
  if (o.collision) api.push('PhysicsCollisionAPI');
  if (o.collision && !o.size) api.push('PhysicsMeshCollisionAPI');
  if (o.dynamic) api.push('PhysicsRigidBodyAPI', 'PhysicsMassAPI');
  const attrs = ['color3f[] primvars:displayColor = [' + tuple(linear(o.color)) + ']'];
  if (o.collision) attrs.push('bool physics:collisionEnabled = 1');
  if (o.dynamic) attrs.push('bool physics:rigidBodyEnabled = 1', 'float physics:mass = ' + o.mass);
  if (o.size) {
    attrs.push(
      'double size = 1',
      'float3[] extent = [(-0.5, -0.5, -0.5), (0.5, 0.5, 0.5)]',
      'double3 xformOp:translate = ' + tuple(o.center),
      'float xformOp:rotateZ = ' + round((o.yaw * 180) / Math.PI),
      'float3 xformOp:scale = ' + tuple(o.size),
      'uniform token[] xformOpOrder = ["xformOp:translate", "xformOp:rotateZ", "xformOp:scale"]',
    );
  } else {
    const lo = [Infinity, Infinity, Infinity],
      hi = [-Infinity, -Infinity, -Infinity];
    for (const v of o.vertices)
      for (let j = 0; j < 3; j++) {
        lo[j] = Math.min(lo[j], v[j]);
        hi[j] = Math.max(hi[j], v[j]);
      }
    attrs.push(
      'uniform token subdivisionScheme = "none"',
      'float3[] extent = [' + tuple(lo) + ', ' + tuple(hi) + ']',
      'point3f[] points = [' + o.vertices.map(tuple).join(', ') + ']',
      'int[] faceVertexCounts = [' + Array(o.faces.length).fill('3').join(', ') + ']',
      'int[] faceVertexIndices = [' + o.faces.map((f) => f.join(', ')).join(', ') + ']',
    );
    if (o.collision) attrs.push('uniform token physics:approximation = "none"');
    else attrs.push('uniform bool doubleSided = true');
  }
  const meta = api.length ? ' (\n        prepend apiSchemas = ' + JSON.stringify(api) + '\n    )' : '';
  return `    def ${o.size ? 'Cube' : 'Mesh'} "${o.id}"${meta}
    {
        ${attrs.join('\n        ')}
    }
`;
}

function usda(objects, notice) {
  return `#usda 1.0
# ${notice}
(
    defaultPrim = "World"
    metersPerUnit = 1
    upAxis = "Z"
)

def Xform "World"
{
    def PhysicsScene "Physics"
    {
        vector3f physics:gravityDirection = (0, 0, -1)
        float physics:gravityMagnitude = 9.81
    }
    def DistantLight "Sun"
    {
        float inputs:intensity = 2400
        float3 xformOp:rotateXYZ = (28, 0, 52)
        uniform token[] xformOpOrder = ["xformOp:rotateXYZ"]
    }
    def DomeLight "Sky"
    {
        float inputs:intensity = 420
        color3f inputs:color = (0.80, 0.89, 1.0)
    }
${objects.map(usdShape).join('\n')}
}
`;
}

function markerList(markers, frame, terrain, absoluteY) {
  const list = [];
  function visit(v, key) {
    if (!v || typeof v !== 'object') return;
    if (Number.isFinite(v.x) && Number.isFinite(v.z)) {
      const { x, y = 0, z, yaw } = v;
      const absolute = (v.absoluteY ?? absoluteY) && Number.isFinite(v.y);
      const ground = terrain ? terrain.local(x - frame.cx, frame.cz - z) : 0;
      list.push({
        key,
        ...(terrain ? { groundZ: round(ground) } : {}),
        label: v.label ?? v.name ?? key,
        ...(Number.isFinite(yaw) ? { headingENU: Math.atan2(Math.cos(yaw), -Math.sin(yaw)) } : {}),
        xyz: [
          round(x - frame.cx),
          round(frame.cz - z),
          round((Number.isFinite(y) ? y : 0) + (absolute ? 0 : ground)),
        ],
        inside: x >= frame.x0 && x <= frame.x1 && z >= frame.z0 && z <= frame.z1,
      });
    } else {
      for (const [k, value] of Object.entries(v)) visit(value, key ? key + '.' + k : k);
    }
  }
  visit(markers, '');
  return list;
}

function instructions(m) {
  const { frame, statistics: s, nav2 } = m;
  return `# ${m.geo ? (m.name === 'daegu' ? '대구광역시' : m.name === 'seongju' ? '경상북도 성주군' : '서울 일대') : '가상 물류 실습장'} 시뮬레이션 구역

${m.notice}

선택 영역은 동서 ${round(frame.width)} m, 남북 ${round(frame.depth)} m입니다. 수평 기준점은 선택 영역의 중앙입니다. ${m.geo ? '위도 ' + m.geo.center.lat + '°, 경도 ' + m.geo.center.lon + '°에 해당합니다.' : '가상 실내 환경으로 지리 좌표를 부여하지 않았습니다.'}
${
  m.terrain
    ? `
## 지형

바닥의 Z 범위는 ${m.terrain.minSurfaceZ}~${m.terrain.maxSurfaceZ} m입니다. 중앙 지면의 Z는 ${m.terrain.centerZ} m입니다. ${m.geo?.elevationBaseM == null ? 'Z가 0인 기준면의 해발고도는 지정하지 않았습니다.' : 'Z가 0인 기준면의 근사 해발고도는 ' + m.geo.elevationBaseM + ' m입니다.'} 지면은 격자 간격 약 30 m의 Copernicus GLO-30 수치표면모델을 평활화한 값에서 다시 샘플링했습니다. 충돌과 표시용 바닥의 삼각형이 같습니다. 주행 경사와 산지의 큰 굴곡을 확인하기 위한 근사치입니다. 교량 상판 높이, 노면 단차, 수심과 연석은 별도 실측 자료가 필요합니다.

meshes/Ground.obj의 첫 ${m.terrain.surfaceTriangles}개 면이 지표면입니다. 남서쪽부터 동쪽으로 ${m.terrain.columns}개의 꼭짓점을 저장한 뒤 북쪽으로 다음 행을 시작합니다. X·Y 간격은 각각 ${m.terrain.dxM} m, ${m.terrain.dyM} m입니다. 건물 지붕은 수평을 유지하며 기초는 경사 아래까지 연장됩니다. 갓 놓인 동적 상자는 지면 관통을 줄이기 위해 모서리 높이만큼 위로 보정될 수 있습니다. 2차원 Nav2 점유 지도는 각 위치에서 지면을 기준으로 계산하며, 경사와 물은 통행 불가 처리하지 않습니다.

${m.terrain.elevationPatch ? '사용자 제공 표고 격자도 일부 사용했습니다. 출처와 이용 조건은 scene.json의 terrain.elevationPatch 항목을 확인하세요.' : ''}
${m.curbs ? 'curb는 보도와 도로의 상대 위치로부터 생성한 가상 연석입니다. 기본 높이는 16 cm이며 횡단보도 옆에서 낮아집니다. 통행부 중심과 간격은 scene.json의 curbs.cutsENU 항목에 있습니다. 통행 가능 여부는 다른 장애물과 로봇 폭을 고려해 판단하세요.' : ''}

[표고 자료](${elevationMetadata.source}) · [사용 조건](${elevationMetadata.license})
`
    : '바닥은 Z가 0인 수평면입니다.'
}

## 열기

1. 압축을 풀고 터미널에서 world.sdf가 있는 디렉터리로 이동합니다.
2. Gazebo Harmonic 계열에서는 아래 명령을 실행합니다. meshes 폴더를 world.sdf와 함께 유지하세요.

    export GZ_SIM_RESOURCE_PATH="$PWD:\${GZ_SIM_RESOURCE_PATH:-}"
    gz sim -r world.sdf

3. Isaac Sim에서는 File → Open으로 world.usda를 엽니다. World 아래에 사용하는 로봇을 추가한 뒤 Play를 누릅니다. 기존 스테이지에 결합할 때는 중복된 PhysicsScene과 바닥을 정리합니다.
4. 범용 3D 도구에서는 world.obj와 world.mtl을 같은 폴더에 두고 OBJ를 엽니다. OBJ에는 물리 정보가 없습니다.
5. ROS 2 Nav2의 map_server에는 map.yaml의 절대 경로를 지정합니다. 같은 폴더에 map.pgm이 있어야 합니다. 지도 해상도는 셀당 ${nav2.resolution} m입니다.

## 좌표와 데이터

시뮬레이터와 OBJ는 미터 단위의 오른손 좌표계를 사용합니다. +X는 동쪽, +Y는 북쪽, +Z는 위쪽입니다. 스테이지에서 상자의 yaw는 +X에서 +Y 방향으로 증가합니다. scene.json의 원래 markers는 앱 좌표로 보존되며, markersENU에는 위치 객체를 변환해 두었습니다. inside가 false이면 구역 밖입니다. headingENU는 앱에서 북쪽을 향할 때 yaw가 0인 이동체를 기준으로 +X에서 반시계 방향으로 잰 라디안 값입니다. 지점 표시는 장애물 위일 수도 있으므로 로봇을 넣기 전에 여유 공간을 확인하세요.

- X = 앱 x − (${round(frame.cx)})
- Y = (${round(frame.cz)}) − 앱 z
- Z = ${m.terrain ? '해당 위치의 지면 Z + 지면에서의 높이입니다. absoluteY가 true인 객체는 입력 y를 그대로 사용합니다.' : '앱 y'}

scene.json의 boxes는 ENU 중심점, 가로·세로·높이, yaw(라디안), 동적 여부를 담습니다. meshes의 features는 각 OBJ의 첫 삼각형 번호(0부터)와 개수를 가리킵니다. Nav2 지도는 바닥에서 높이 1.8 m까지 닿는 고정 장애물만 표시합니다. 검정은 점유, 흰색은 모델상 비어 있는 셀, 회색은 잘림으로 미확정된 셀입니다. 동적 물체, 보행자, 통행 규칙과 로봇 반경은 지도에 넣지 않았습니다.

## 시뮬레이션 가정

중력은 아래로 9.81 m/s²입니다. 건물과 잘린 구조물은 고정 메시, 바닥은 ${m.terrain ? '닫힌 삼각형 메시' : '유한한 상자'}입니다. 영역 끝에는 가상 울타리가 없어서 로봇이 가장자리를 넘으면 떨어질 수 있습니다. 도로·보행로·녹지·수면·도색은 시각 레이어입니다. 웹 화면의 장식과 애니메이션, 이동 중인 보행자의 행동, 사용자 로봇, 정책은 별도로 구성해야 합니다. 질량 정보가 없는 동적 상자에는 50 kg/m³, 최소 0.01 kg을 적용합니다. 관성은 균질한 상자로 계산합니다. 상자의 회전은 수직축 회전만 반영합니다. 물체의 현재 선속도와 각속도는 넘기지 않습니다.

동적 상자 ${s.dynamicBoxes}개를 내보냈습니다. 잘려서 고정한 동적 물체는 ${s.clippedDynamicsFrozen}개, 유효하지 않아 생략한 도형은 ${s.invalid}개입니다.

${m.geo ? '건물 윤곽과 도로는 OpenStreetMap을 가공했습니다. 미기재 높이와 폭은 추정했고 일부 광장 시설은 수작업으로 근사했습니다. 이 데이터베이스를 재배포하는 경우 ODbL 1.0과 기여자 표시를 유지하세요. ' : '현장 실측 자료를 사용하지 않은 합성 배치입니다. '}시뮬레이션 연습용 데이터입니다. 실제 주행 전에는 최신 측량, 장애물 확인, 센서 보정과 별도 안전 검증이 필요합니다.

## 관련 문서

- https://gazebosim.org/docs/harmonic/sdf_worlds/
- https://gazebosim.org/api/sim/9/resources.html
- https://openusd.org/release/api/class_usd_physics_mesh_collision_a_p_i.html
- https://docs.isaacsim.omniverse.nvidia.com/latest/physics/physics_tips.html
- https://github.com/ros-navigation/navigation2/blob/main/nav2_map_server/README.md
`;
}

export function exportWorld({
  name = 'seoul',
  origin = null,
  metresPerDegree = [88342,110993],
  rect,
  boxes = [],
  polygons = [],
  markers = [],
  height = null,
  elevationBase = null,
  terrainSpacing = 10,
  curbProfile = null,
  curbCuts = [],
  elevationPatch = null,
  absoluteY = false,
}) {
  const frame = rectFrame(rect);
  if (absoluteY) boxes = boxes.map((b) => ({ ...b, absoluteY: b.absoluteY ?? true }));
  const terrain =
    name !== 'factory' && typeof height === 'function'
      ? makeTerrain(frame, height, positive(terrainSpacing) ? terrainSpacing : 12)
      : null;
  const { primitives, batches, grid, statistics } = compile(frame, boxes, polygons, terrain);
  const objects = [...primitives, ...batches];
  const city = name !== 'factory';
  const notice =
    (city
      ? '© OpenStreetMap contributors | ODbL 1.0 | https://www.openstreetmap.org/copyright | https://opendatacommons.org/licenses/odbl/1-0/'
      : 'Synthetic warehouse | local metric coordinates') + (terrain ? ' | ' + demNotice : '');
  const lat = origin?.lat ?? origin?.[0] ?? 37.57245,
    lon = origin?.lon ?? origin?.[1] ?? 126.97688;
  const geo = city
    ? {
        origin: { lat, lon },
        metresPerDegree,
        center: { lat: +(lat - frame.cz / metresPerDegree[1]).toFixed(8), lon: +(lon + frame.cx / metresPerDegree[0]).toFixed(8) },
        datum: terrain
          ? 'WGS84, approximate local scale, filtered EGM2008 elevations'
          : 'WGS84, approximate local scale, altitude assumed 0 m',
        elevationBaseM: terrain && Number.isFinite(elevationBase) ? round(elevationBase) : null,
      }
    : null;
  const manifest = {
    schema: terrain ? 'robot-crop/2' : 'robot-crop/1',
    name,
    notice,
    geo,
    frame,
    sourceAxes: 'x east, y up, z south, metres',
    targetAxes: 'X east, Y north, Z up, metres',
    transform: terrain
      ? '[x - frame.cx, frame.cz - z, absoluteY ? y : groundZ(x,z)+y]'
      : '[x - frame.cx, frame.cz - z, y]',
    terrain: terrain ? { ...terrain.metadata, source: elevationMetadata, elevationPatch } : null,
    ...(curbProfile
      ? {
          curbs: {
            ...curbProfile,
            cutsENU: curbCuts
              .filter((p) => p.x >= frame.x0 && p.x <= frame.x1 && p.z >= frame.z0 && p.z <= frame.z1)
              .map((p) => ({
                x: round(p.x - frame.cx),
                y: round(frame.cz - p.z),
                openingM: round(p.w),
                yaw: round(p.yaw),
                roadSide: p.roadSide,
              })),
          },
        }
      : {}),
    gravity: [0, 0, -9.81],
    markers,
    markersENU: markerList(markers, frame, terrain, absoluteY),
    absoluteYDefault: Boolean(absoluteY),
    statistics,
    nav2: grid.metadata,
    boxes: primitives,
    meshes: batches.map(({ vertices, faces, ...m }) => ({
      ...m,
      path: 'meshes/' + m.id + '.obj',
      triangles: faces.length,
    })),
  };
  const files = {
    'scene.json': strToU8(JSON.stringify(manifest, null, 2)),
    'README.md': strToU8(instructions(manifest)),
    'world.sdf': strToU8(sdf(name, geo, objects, notice)),
    'world.usda': strToU8(usda(objects, notice)),
    'map.pgm': grid.pgm,
    'map.yaml': strToU8(grid.yaml + '# ' + notice + '\n'),
  };
  const obj = ['# ' + notice + '\nmtllib world.mtl\n'],
    materials = new Set();
  let offset = 0,
    normalOffset = 0;
  for (const item of objects) {
    const mesh = item.size ? boxMesh(item) : item;
    if (!item.size) files['meshes/' + mesh.id + '.obj'] = strToU8('# ' + notice + '\n' + objPart(mesh));
    obj.push(objPart(mesh, offset, normalOffset, true));
    materials.add(mesh.color);
    offset += mesh.vertices.length;
    normalOffset += mesh.faces.length;
  }
  files['world.obj'] = strToU8(obj.join(''));
  files['world.mtl'] = strToU8(
    [...materials].map((c) => 'newmtl mat' + c.slice(1) + '\nKd ' + vec(srgb(c)) + '\n').join('\n'),
  );
  return zipSync(files, { level: 4 });
}
