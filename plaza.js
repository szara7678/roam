// Street-facing elevations for the central map. Artwork is generated here.
// These are visual details on the mapped walls, not surveyed obstructions.
import * as T from 'three';
import { rng } from './layout.js';
import { texture } from './terrain.js';

const { PI, cos, sin, hypot } = Math;
function gradient(c, height, stops) {
  const g = c.createLinearGradient(0, 0, 0, height);
  for (const [t, color] of stops) g.addColorStop(t, color);
  c.fillStyle = g;
}
function night(west) {
  // A pair of panoramic light boxes. Independent drawings, with the scene
  // continuing around each chamfer. Each programme spans only one UV island.
  return texture(896, 320, (c, w, h) => {
    const r = rng(west ? 8705 : 3422);
    gradient(
      c,
      h,
      west
        ? [
            [0, '#172743'],
            [0.44, '#4a5a99'],
            [0.77, '#e5a799'],
            [1, '#552947'],
          ]
        : [
            [0, '#111e49'],
            [0.37, '#134c92'],
            [0.75, '#84c9ca'],
            [1, '#21365a'],
          ],
    );
    c.fillRect(0, 0, w, h);
    const mx = w * (west ? 0.37 : 0.69);
    const light = c.createRadialGradient(mx, 124, 43, mx, 124, 174);
    light.addColorStop(0, '#e7f7ffac');
    light.addColorStop(1, '#85c9f200');
    c.fillStyle = light;
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < 450; i++) {
      c.fillStyle = r() < 0.33 ? '#fffadfc1' : '#c2daf99a';
      const size = 0.75 + r() ** 4 * 2.1;
      c.fillRect(r() * w, 196 * r(), size, size);
    }
    c.fillStyle = west ? '#fff5c6' : '#eefff8';
    c.beginPath();
    c.arc(mx, 124, west ? 42 : 51, 0, Math.PI * 2);
    c.fill();
    for (let j = 0; j < 4; j++) {
      const phase = r() * 8;
      c.beginPath();
      c.moveTo(0, h);
      for (let x = 0; x <= w; x++) {
        const v =
          170 +
          j * 31 +
          24 * sin(x * 0.021 + phase) +
          7 * cos(0.067 * x) +
          6 * sin(0.094 * x + phase) +
          r() * 5;
        c.lineTo(x, v);
      }
      c.lineTo(w, h);
      c.fillStyle = (
        west ? ['#796a99', '#504b81', '#292c53', '#1d1f33'] : ['#3381a4', '#155582', '#123f6d', '#14243d']
      )[j];
      c.fill();
    }
    // A soft, luminous ribbon of colour over the landscape.
    for (let i = 0; i < 116; i++) {
      const u = i / 115;
      c.beginPath();
      for (let x = -4; x <= w + 4; x += 3) {
        c.lineTo(
          x,
          203 +
            sin(x * 0.012 + u * 0.83) * 34 +
            52 * cos(x * 0.005 - u * 1.5) -
            u * 39 -
            0.00041 * (mx - x) ** 2,
        );
      }
      c.lineWidth = i % 7 === 0 ? 1.9 : 0.64;
      c.strokeStyle = west
        ? ['#ffbe4f65', '#f2916c8e', '#ffe9bc57'][i % 3]
        : ['#1be2ff6b', '#3975ff8e', '#befef357'][i % 3];
      c.stroke();
    }
    for (let i = 0; i < 260; i++) {
      c.fillStyle = r() > 0.2 ? '#ffde83cc' : '#efffffa0';
      c.fillRect(r() * w, 250 + r() * 58, 1 + r() * 3, r() * 2);
    }
    for (let x = 0; x < w; x += 64) {
      c.fillStyle = 'rgba(10,17,35,' + r() * 0.075 + ')';
      c.fillRect(x, 0, 64, h);
      c.fillStyle = '#09112e29';
      c.fillRect(x, 0, 1, h);
    }
    c.fillStyle = '#07142630';
    for (let y = 0; y < h; y += 4) c.fillRect(0, y, w, 0.8);
  });
}

function ledStrip(scene, points, base, south, prepared, height = 17.7) {
  const positions = [],
    indices = [],
    uv = [];
  const path = [0];
  for (let i = 1; i < points.length; i++) {
    const [a, b] = points[i - 1],
      [x, z] = points[i];
    path.push(path[i - 1] + hypot(a - x, b - z));
  }
  points.forEach(([x, z], i) => {
    positions.push(x, base, z, x, base + height, z);
    const u = path[i] / path.at(-1);
    uv.push(u, 0, u, 1);
    const j = i * 2;
    if (i > 0) indices.push(j - 2, j, j + 1, j - 2, j + 1, j - 1);
  });
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setIndex(indices);
  g.computeVertexNormals();
  const m = new T.MeshBasicMaterial({ map: prepared('media' + south, () => night(south)), side: T.DoubleSide });
  const screen = new T.Mesh(g, m);
  screen.name = '광화문 · 미디어 월';
  screen.userData.semantic = 'sign';
  scene.add(screen);
}

// The centre block is a full-height glazed atrium. Two media walls turn
// round the north and south corners at the third floor.
export function westTower(scene, art, base, top, prepared) {
  const { box, stone, metal } = art;
  const yaw = -PI / 2 + 0.0175;
  function member(t, y, n, w, h, d, col, mat = metal) {
    box(68.89 + 0.0175 * t - n, base + y, -8.4 + t + 0.0175 * n, w, h, d, col, yaw, mat);
  }
  const H = top - base;
  const width = 82.83;
  const signY = 10.45;
  for (const south of [false, true]) {
    const edge = south ? width : 0,
      step = south ? -1 : 1;
    const wall = (x, y, n, w, h, d, col, mat = metal) => member(edge + step * x, y, n, w, h, d, col, mat);
    wall(15.99, signY + 8.85, 0.49, 32.4, 18.65, 1.43, 0x141d25);
    wall(15.99, signY + 8.85, 1.184, 32.27, 18.43, 0.225, 0x34373c);
    for (const offset of [-0.28, 17.97]) {
      wall(15.99, signY + offset, 1.3, 32.18, 0.101, 0.161, 0xaaa39a);
      wall(15.99, signY + offset + 0.106, 1.3, 32.18, 0.064, 0.161, 0x101c29);
    }
    wall(31.96, signY + 8.85, 1.24, 0.315, 18.34, 0.154, 0x20272d);
    const points = south
      ? [
          [68.46, 42.78],
          [68.99, 74.39],
          [69.05, 75.03],
          [69.49, 75.48],
          [74.1, 79.07],
          [74.9, 79.42],
          [75.29, 79.43],
          [88.66, 79.2],
        ]
      : [
          [86.85, -13.26],
          [73, -13.02],
          [72.42, -12.92],
          [71.98, -12.63],
          [68.43, -9.87],
          [67.84, -9.33],
          [67.57, -8.67],
          [68.1, 23.35],
        ];
    ledStrip(scene, points, base + signY, south, prepared);
    // Dark metal jambs and lintels around the return.
    for (let i = 1; i < points.length; i++) {
      const [x, z] = points[i - 1],
        [a, b] = points[i],
        theta = -Math.atan2(b - z, a - x);
      for (const s of [-0.136, 17.836])
        box(
          (x + a) * 0.5,
          base + signY + s,
          (z + b) * 0.5,
          hypot(a - x, b - z) + 0.09,
          0.27,
          0.23,
          0x1c2634,
          theta,
        );
    }
    const lobby = new T.MeshBasicMaterial({ map: prepared('atrium' + south, () => lobbyPlate(south)) });
    const glass = new T.Mesh(new T.PlaneGeometry(31.67, 4.363), lobby);
    const station = edge + step * 16.03;
    glass.position.set(68.89 + 0.0175 * station - 0.218, base + 2.225, -8.4 + station + 0.0038);
    glass.rotation.y = yaw;
    glass.userData.semantic = 'building';
    scene.add(glass);
    // Lobby columns and canopy.
    for (let i = 0; i <= 5; i++) {
      wall(i * 6.29 + 0.41, 4.91, 0.27, 0.699, 9.81, 0.956, 0xb7b8b8, stone);
      wall(i * 6.29 + 0.41, 4.92, 0.766, 0.54, 9.8, 0.052, 0xd1d0c8);
      wall(i * 6.29 + 0.41, 0.27, 0.5, 0.843, 0.54, 0.678, 0x56626a);
    }
    wall(16.02, 4.57, 1.08, 32.43, 0.224, 2.27, 0x212f39);
    wall(16.02, 4.83, 2.14, 32.48, 0.301, 0.146, 0xa0a8ad);
    for (let i = 0; i < 10; i++) wall(1.43 + i * 3.21, 4.44, 1.81, 2.69, 0.08, 0.163, 0xf8f3cb);
  }
  const mid = width * 0.5;
  member(mid, H * 0.5, 0.18, 17.91, H, 0.64, 0x1c2839);
  // Skylit bands around the glass lift core.
  for (let j = 1; j < 14; j++) {
    member(mid, j * (H / 14), 0.59, 18.19, 0.91, 0.31, 0x62808e);
    member(mid, j * (H / 14) + 0.39, 0.82, 18.21, 0.125, 0.35, 0xb7cbd1);
    member(mid, j * (H / 14) - 0.57, 0.64, 18.25, 0.16, 0.3, 0x101827);
  }
  for (let j = 0; j <= 10; j++) {
    member(mid + (j - 5) * 1.767, H * 0.5, 0.72, 0.129, H, 0.45, 0x657a83);
  }
  for (const side of [-1, 1]) {
    member(mid + side * 9.05, H * 0.5, 0.55, 1.07, H, 1.49, 0xc3bbb0, stone);
    member(mid + side * 9.05, H * 0.5, 1.33, 0.65, H, 0.122, 0xdcd7cf);
  }
  member(mid, 5.41, 1.5, 18.54, 0.88, 3.5, 0x546270);
  member(mid, 5.84, 2.59, 18.57, 0.116, 1.42, 0xdad7d0);
  art.sign(68.89 + 0.0175 * mid - 3.29, base + 5.38, -8.4 + mid + 0.058, 7.22, 0.84, '광화문   WEST', yaw);
  for (let k = -3; k <= 3; k++) {
    const t = mid + k * 2.345;
    member(t, 1.88, 1.31, 2.23, 3.76, 0.22, 0x41555e);
    for (const side of [-1, 1]) {
      member(t + side * 0.585, 1.82, 1.53, 1.074, 3.37, 0.195, 0x243033);
      member(t + side * 0.079, 1.2, 1.73, 0.042, 1.07, 0.06, 0xe0cdb2);
    }
    member(t, 3.31, 1.642, 2.219, 0.104, 0.17, 0x879191);
  }
  member(mid, H - 0.73, 0.25, width + 1.11, 1.52, 1.09, 0xa8947d);
  member(mid, H + 0.06, 0.9, width + 1.25, 0.174, 0.14, 0xede7d9);
}

// A solid bronze screen over a glazing cavity. The pattern follows the two
// registers of the concert hall; its density survives a reduced-resolution mip.
function brassScreen() {
  return texture(448, 448, (c, w, h) => {
    const r = rng(2091);
    gradient(c, h, [
      [0, '#111518'],
      [0.55, '#34414a'],
      [1, '#0e1014'],
    ]);
    c.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 28) {
      c.fillStyle = r() > 0.55 ? '#3c34345a' : '#07060748';
      c.fillRect(x, 0, 28, h);
      c.fillStyle = '#111518cc';
      c.fillRect(x, 0, 3, h);
    }
    for (let j = 0; j < 17; j++)
      for (let i = 0; i < 17; i++) {
        c.save();
        c.translate(i * 28, j * 28);
        c.rotate(PI / 4);
        c.strokeStyle = '#100f12';
        c.lineWidth = 5;
        c.strokeRect(-9, -9, 20, 20);
        c.strokeStyle = r() > 0.21 ? '#9e8b70' : '#beaa87';
        c.lineWidth = 2.64;
        c.strokeRect(-10, -10, 20, 20);
        c.strokeStyle = '#e7cea4';
        c.lineWidth = 1;
        c.strokeRect(-10, -10, 19.7, 19.7);
        c.restore();
      }
    gradient(c, h, [
      [0, '#0a0a11ce'],
      [0.37, '#22160736'],
      [1, '#614e2615'],
    ]);
    c.fillRect(0, 0, w, h);
  });
}
export function theatre(art, y, prepared) {
  const { box, stone, metal } = art;
  const yaw = PI / 2 + 0.01162;
  const marble = 0xe3dfd5,
    shadow = 0x373331;
  function bay(t, h, n, w, H, d, col, mat = metal) {
    box(-53.845 + 0.01162 * t + n, y + h, -14.45 + t - 0.01162 * n, w, H, d, col, yaw, mat);
  }
  // Six monumental piers with layered fan capitals. The visible steps are
  // a narrow threshold so that mapped pedestrian space stays clear.
  const grille = new T.MeshStandardMaterial({
    map: prepared('bronze-lattice', brassScreen),
    roughness: 0.54,
    metalness: 0.21,
  });
  bay(0, 7.51, 0.13, 73.32, 17.25, 0.34, 0x15181c);
  bay(0, -0.41, 1.36, 73.33, 0.93, 3.19, 0x686b68, stone);
  for (const side of [-1, 1]) bay(side * 36.49, 8.34, 1.563, 0.31, 18.25, 3.234, 0x999384, stone);
  for (let j = -3; j <= 3; j++) {
    const t = j * 6.89;
    for (const H of [6.764, 11.799]) {
      bay(t, H, 0.43, 6.827, 3.92, 0.166, 0xffffff, grille);
      bay(t, H - 2.05, 0.475, 6.913, 0.25, 0.384, 0x544434);
      bay(t, H - 1.956, 0.688, 6.928, 0.06, 0.081, 0xbbaa81);
      bay(t, H + 1.994, 0.43, 6.919, 0.138, 0.11, 0x0c1016);
      bay(t, H - 2.368, 0.435, 6.899, 0.096, 0.09, 0x262627);
    }
    for (let k = -2; k <= 2; k++) {
      const u = t + k * 1.28;
      bay(u, 2.185, 0.46, 1.257, 3.46, 0.217, 0x22313a);
      bay(u, 3.235, 0.6, 1.248, 0.094, 0.097, 0xb9a57c);
      bay(u - 0.612, 2.179, 0.588, 0.091, 3.46, 0.115, 0xac9871);
      bay(u + 0.432, 1.761, 0.63, 0.044, 0.88, 0.157, 0xd8c590);
      bay(u, 3.748, 0.598, 1.137, 0.084, 0.095, 0xf8e1b8);
    }
    bay(t, 4.05, 0.604, 6.51, 0.201, 0.176, 0x87724a);
  }
  for (let j = -2.5; j < 3; j++) {
    const t = j * 6.89;
    bay(t, 7.12, 1.36, 1.694, 13.72, 1.507, marble, stone);
    bay(t, 0.515, 1.396, 1.849, 0.376, 1.672, 0xb7b3a8, stone);
    [1.765, 2.112, 2.544, 3.249].forEach((width, k) => {
      bay(t, 13.285 + k * 0.238, 1.35, width, 0.231, width - 0.254, k % 2 ? 0x969187 : 0xe4dfd5, stone);
    });
    for (const side of [-1, 1]) {
      bay(t + side * 0.742, 7.24, 2.112, 0.106, 12.28, 0.071, 0xaaa499);
      bay(t + side * 1.176, 13.612, 1.358, 0.458, 0.511, 1.122, 0x948875, stone);
    }
  }
  for (const side of [-1, 1]) {
    bay(side * 29.87, 7.36, 0.801, 13.014, 14.46, 1.431, 0xd6d1c9, stone);
    for (let k = 0; k < 8; k++) {
      bay(side * 29.87, k * 1.746 + 1.857, 1.522, 12.97, 0.019, 0.02, 0x887f72);
      bay(side * 23.433, k * 1.746 + 1.087, 1.533, 0.09, 1.718, 0.068, 0x968e84);
    }
    bay(side * 23.257, 7.336, 1.122, 0.288, 14.37, 0.722, 0xafa692, stone);
  }
  for (let k = 0; k < 4; k++) {
    bay(
      0,
      k * 0.109 + 0.04,
      1.56 - k * 0.196,
      46.45,
      0.139,
      3.61 - k * 0.395,
      k % 2 ? 0xd0cbc4 : 0xb2afa8,
      stone,
    );
    bay(0, k * 0.109 + 0.112, 3.339 - k * 0.395, 46.45, 0.018, 0.098, 0xf0eee6);
  }
  bay(0, 14.244, 1.71, 73, 0.578, 4.222, 0xc9c1af, stone);
  bay(0, 14.593, 1.71, 73, 0.109, 4.329, 0x6d6459);
  bay(0, 15.131, 1.186, 73.764, 1.092, 3.231, shadow);
  for (let j = -39; j <= 39; j++) {
    bay(j * 0.943, 15.329, 3.19, 0.305, 0.817, 4.31, 0x443f38);
    bay(j * 0.943, 14.905, 3.213, 0.299, 0.042, 4.294, 0x8a8278);
  }
  bay(0, 15.779, 2.201, 75.17, 0.244, 6.614, 0x554b42);
  bay(0, 16.88, 2.182, 75.566, 2.013, 6.973, 0xb2aea4, stone);
  bay(0, 17.918, 2.249, 75.887, 0.137, 7.071, 0xcec8b9);
  for (let j = -25; j <= 25; j++) bay(j * 1.462, 16.84, 5.67, 0.026, 1.971, 0.024, 0x746e69);
  art.sign(-53.087, y + 4.315, -14.46, 5.28, 0.711, '세 종 문 화 회 관', yaw);
}

// Kyobo's long apricot spandrels and deep blue side cores contrast with the
// glass curtain wall north of the intersection.
export function graniteTower(art, bottom, top, face) {
  const { box, stone, metal } = art;
  const midZ = 164.59;
  const H = top - bottom;
  const yaw = -PI / 2 + 0.00625;
  function bay(t, h, n, w, height, d, col, mat = metal) {
    box(74.29 + 0.00625 * t - n, bottom + h, midZ + t + 0.00625 * n, w, height, d, col, yaw, mat);
  }
  for (let j = 0; j < 23; j++) {
    const y = H - (j * H) / 23;
    bay(0, y - 0.934, 0.211, 93.084, 1.894, 0.765, 0xe7b886, stone);
    bay(0, y - 0.011, 0.598, 93.139, 0.081, 0.089, 0xffdcb7);
    bay(0, y - 1.942, 0.522, 93.037, 0.103, 0.086, 0x623d31);
    for (let i = -8; i <= 8; i++) bay(i * 5.422, y - 0.934, 0.602, 0.047, 1.857, 0.039, 0x9e674a);
  }
  for (const k of [-1, 1]) {
    bay(k * 45.974, H * 0.5, 0.48, 0.875, H, 1.14, 0xd9a783, stone);
    const z = midZ + k * 46.412;
    box(90.877, bottom + H * 0.5, z, 33.49, H, 0.715, 0x172b3f, -0.00624);
    // Two dark mirror-glass flanks around a recessed service core.
    // Keep bands level with the long granite elevation on both returns.
    for (const side of [-1, 1]) {
      const mid = 90.877 + side * 5.59;
      const plane = z + k * .717 + (mid - 90.877) * .00624;
      for (let block = 0; block < 23; block += 8) {
        const end = Math.min(23, block + 8);
        face(2, mid - k * 4.16, plane - k * .026, mid + k * 4.16, plane + k * .026,
             bottom + H * block / 23, bottom + H * end / 23, (side+1)*.11,
             (side+1)*.11 + .54, 0, (end - block)/8, 0xe6f4ff, 1.23);
      }
      for (let floor=1;floor<=23;floor++) {
        const y = bottom + H * floor / 23;
        box(mid, y-.2, plane + .049*k, 8.42, .26, .16, 0x20313d,-.00624);
        box(mid, y-.31, plane + .153*k, 8.43, .069, .09, 0x8c9da3,-.00624);
      }
      box(mid-side*4.2,bottom+H*.5,plane+.18*k,.44,H,.72,0x3f4c52,-.00624);
      box(90.89 + side * 13.327, bottom + H * 0.5, z + 0.297 * k, 6.818, H, 1.093, 0xa6785d, -0.00624, stone);
      for (let j = 0; j < 4; j++)
        box(
          90.88 + side * (1.23 + j * 2.354),
          bottom + H * 0.5,
          z + 0.39 * k,
          0.113,
          H,
          1.087,
          0x465465,
          -0.00624,
        );
    }
  }
  bay(0, H - 3.041, 0.51, 92.956, 6.327, 0.816, 0xdca979, stone);
  // Pier shadows, a recessed canopy and signage are drawn above the slab.
  for(let i=-8;i<=8;i++) {
    bay(i*5.39,3.26,.87,.62,6.48,1.46,0xa87d61,stone);
    bay(i*5.39,3.26,1.61,.48,6.48,.052,0xcaa47f);
  }
  bay(0, 6.73, 1.12, 92.886, 0.761, 2.51, 0x2d3435);
  bay(0, 6.939, 2.38, 92.887, 0.417, 0.135, 0xd19e74);
  art.sign(73.09, bottom + H - 3.04, 192.7, 13.7, 2.19, '교보생명', yaw);
  art.sign(71.786, bottom + 6.686, 164.6, 13.23, 0.971, '교보문고   광화문점', yaw);
}

// Interior strip behind the colonnade. Scale changes between the reflected
// plaza and the recessed lobby make the distinction clear from across the road.
function lobbyPlate(south) {
  const r = rng(south ? 611 : 943);
  return texture(960, 160, (c, w, h) => {
    const fill = (color, ...args) => {
      c.fillStyle = color;
      c.fillRect(...args);
    };
    gradient(c, h, [
      [0, '#162128'],
      [0.24, '#564836'],
      [0.38, '#aea388'],
      [0.8, '#48515b'],
      [1, '#242a2e'],
    ]);
    c.fillRect(0, 0, w, h);
    // Downlights, wayfinding and a deeper row of floor-to-ceiling windows.
    for (let i = 0; i < 18; i++) {
      const x = (i * w) / 18;
      fill('#323339', x, 53, 1.8, 81);
      fill('#fff6ca', x + 10, 19, 28, 1.5);
      fill('#fffce2', x + 9, 36, 30, 2.8);
      fill('#efc98e', x + 11, 46, 27, 1.5);
      fill('#26201c3d', x, 3, 1.5, 44);
      fill(i % 5 === 0 ? '#a8957e' : '#434747b4', x + 1.5, 65, w / 18 - 4, 44);
    }
    for (let i = 0; i < 9; i++) {
      const x = r() * w;
      fill('#171d23', x, 91, 32, 28);
      fill('#1c303b', x + 7, 76, 18, 19);
      fill('#c1b683', x - 7, 118, 67, 2);
      fill('#231c148e', x, 120, 4, 9);
    }
    for (let i = 0; i < 5; i++) {
      const x = (i * w) / 5 + 81;
      fill('#232e36', x, 67, 36, 57);
      fill(i % 2 === 0 ? '#0e4964' : '#365976', x + 1, 69, 33, 53);
      fill('#c5d8e2', x + 4, 77, 23, 2);
      fill('#9dcee5', x + 4, 82, 16, 1);
      fill('#67cbd0', x + 4, 102, 27, 4);
    }
    gradient(c, h, [
      [0, '#79acdd6c'],
      [0.4, '#acc8db52'],
      [0.67, '#a3c3d967'],
      [0.69, '#4673932b'],
      [1, '#323c4626'],
    ]);
    c.fillRect(0, 0, w, h);
    fill('#1a364665', 0, 91, w, 9);
    fill('#c5d9df6b', 0, 107, w, 14);
    for (let i = 0; i < 9; i++) {
      const x = r() * w;
      fill('#16232da9', x, 50, 4, 67);
      for (let j = 0; j < 65; j++) {
        c.beginPath();
        c.arc(x + (r() - 0.5) * 92, 44 + r() * 26, 2 + 14 * r(), 0, PI * 2);
        c.fillStyle = j % 3 ? '#1f342f65' : '#53734555';
        c.fill();
      }
    }
    for (let i = 0; i < 20; i++) {
      const x = (i * w) / 20;
      fill('rgba(13,34,48,' + 0.21 * r() + ')', x, 0, w / 20, h);
      fill('#1f2b35', x, 0, 2.9, h);
      fill('#b9c4c9', x + 3, 0, 0.87, h);
      fill('#23303b', x, 31, w / 20, 3);
      fill('#b2bbb8', x, 128, w / 20, 2);
      fill('#27373e', x, 131, w / 20, 7);
    }
    fill('#171e23', 0, 137, w, 18);
    fill('#ffedbd', 0, 143, w, 2);
  });
}

// Viewed from the south of Sejong's plinth, the museum and embassy fill the
// eastern edge of the square. The folded LED surface, deep brise-soleil,
// and aged cream ribbons are distinct from the nearby glazed KT towers.
// https://mediahub.seoul.go.kr/archives/2007110 · simplified elevations only.
export function eastFrontage(scene, art, bottom, top, prepared, museum) {
  const {box, stone, metal}=art;
  const H=top-bottom;
  const xo=museum?69.64:73.27, zo=museum?-193.21:-112.62;
  const a=museum ? .0126 : .02381, yaw=-PI/2+a;
  const len=museum?59.7:60.03;
  function plate(t,y,n,w,h,d,c,mat=metal){
    box(xo+a*t-n,bottom+y,zo+t+a*n,w,h,d,c,yaw,mat);
  }
  if(!museum) {
    // A dark return under each sill gives these thin slabs real occlusion at
    // glancing angles. Front lips and concrete joints are separate meshes.
    const run=H/7;
    for(let j=1;j<=7;j++) {
      const y=run*j;
      plate(30,y-.087,.32,60.26,.177,1.49,0xc9c7b7,stone);
      plate(30,y-.236,.385,60.245,.137,1.11,0x5c5e56);
      plate(30,y+.027,.902,60.155,.084,.476,0xefe6ca);
      plate(30,y-.786,.225,60.1,1.15,.35,0xdddbca,stone);
      for(let k=0;k<8;k++) {
        const t=3.73+7.51*k;
        plate(t,y-.75,.415,7.47,1.079,.038,(k+j)%3?0xe9e1c8:0xded7bf);
        plate(t,y-1.386,.255,7.468,.166,.59,0xa59d86);
        // The south return is visible from the crossing.
        if(k<3) box(78.47+k*7.44,bottom+y-.731,-52.19-k*.158,7.43,1.575,.974,0xe1dbc5,.021,stone);
      }
    }
    for(let j=0;j<=8;j++){
      const t=j*7.5;
      plate(t,H*.5,.357,.367,H,.891,0xcac2a5,stone);
      plate(t-.138,H*.5,.82,.105,H,.067,0xede6d4);
    }
    box(97.017,bottom+H*.5,-52.726,.468,H,1.368,0xd1cbb7,.021,stone);
    for (const n of [1.52,1.614]) plate(30,4.16,n,59.829,.137,.462,0xa49a87);
    plate(30,4.02,.949,59.892,.137,1.647,0x464e53);
    return;
  }
  // Frosted glass lightbox. Fold the public-art band around the corner,
  // writing it as one continuous UV surface so it remains legible in motion.
  const screenBottom=H*.511, screenHeight=H*.309;
  for(let j=1;j<=4;j++) {
    const h=H*(.24+.193*(j-1));
    plate(29.94,h,.76,60.46,.337,2.28,0xa6b3b1);
    plate(29.94,h+.097,1.862,60.51,.181,.253,0xd4dbd7);
    plate(29.94,h-.245,1.438,60.48,.148,.93,0x475655);
  }
  plate(29.94,H-.514,.899,60.55,1.02,2.741,0xc7ccc7);
  plate(29.94,H-.097,2.218,60.68,.185,.359,0x677a7f);
  for(let j=0;j<27;j++){
    const t=1.11+2.2*j;
    plate(t,.38*H,.39,2.165,.24*H,.694, j%3===1?0x99abae:0xb0c0c5);
    plate(t,.888*H,.42,2.171,.141*H,.772,0xc6d0cf);
    plate(t-1.078,.628*H,.87,.083,.735*H,.363,0x768788);
  }
  const path=[[68.20,-190.32],[68.87,-133.05],[69.54,-132.07],[76.58,-131.95],[77.27,-130.83],[93.98,-130.95]];
  ledStrip(scene,path,bottom+screenBottom,true,prepared,screenHeight);
  for(let i=1;i<path.length;i++){
    const [x,z]=path[i-1],[X,Z]=path[i],yaw=-Math.atan2(Z-z,X-x);
    const length=hypot(X-x,Z-z);
    for(const d of [-.092,screenHeight+.092]) {
      box((x+X)/2,bottom+screenBottom+d,(z+Z)/2,length+.12,.184,.41,0x475358,yaw);
    }
    // For the camera on the other side of the street, a sub-pixel
    // louvre grid shimmers. Model only the actual corner extrusions.
    box(x,bottom+screenBottom+.5*screenHeight,z,.145,screenHeight,.154,0x677870,yaw);
  }
}
