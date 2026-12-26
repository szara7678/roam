// Original small urban vehicle and character library, metres. Forward = -Z, up = +Y.
// One skinned draw per actor. Arms, trousers and hems share two bone influences
// through flexion. Vehicle panels, equipment and wheels use one pivot each.
import * as T from 'three';

const pi = Math.PI,
  half = pi / 2,
  tau = pi * 2,
  cos = Math.cos,
  sin = Math.sin;
const ink = 0x17212e,
  carbon = 0x263443,
  steel = 0x627688,
  fog = 0xc2d4db,
  pearl = 0xf4f8f6,
  jade = 0x00a89f,
  mint = 0x3cead2,
  led = 0xa0fff5,
  orange = 0xffaf39,
  rose = 0xff514c;
const cache = new Map(),
  geometries = new Map();

function unique(key, build) {
  if (!cache.has(key)) cache.set(key, build());
  return cache.get(key);
}
// Single chamfer at each edge, with true continuous surface normals.
function roundBlock(w, h, d, r) {
  if (!r) return unique('box', () => new T.BoxGeometry());
  r = Math.min(r, w * 0.494, h * 0.494, d * 0.494);
  return unique([w, h, d, r].join(), () => {
    const g = new T.BoxGeometry(1, 1, 1, 3, 3, 3),
      p = g.attributes.position,
      n = g.attributes.normal;
    const v = new T.Vector3(),
      q = new T.Vector3();
    const a = (value, span) => Math.sign(value) * (Math.abs(value) > 0.3 ? 0.5 : 0.5 - r / span);
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      const x = a(v.x, w),
        y = a(v.y, h),
        z = a(v.z, d);
      q.set(Math.sign(x) * (0.5 - r / w), Math.sign(y) * (0.5 - r / h), Math.sign(z) * (0.5 - r / d));
      v.set((x - q.x) * w, (y - q.y) * h, (z - q.z) * d);
      if (v.length() < 1e-6) v.fromBufferAttribute(n, i);
      v.normalize();
      p.setXYZ(i, q.x + (v.x * r) / w, q.y + (v.y * r) / h, q.z + (v.z * r) / d);
      n.setXYZ(i, v.x * w, v.y * h, v.z * d);
    }
    return g;
  });
}
const X = [0, 0, half],
  Z = [half, 0, 0],
  Y = [0, 0, 0];
// Local design atlas, painted once without image or font downloads. The repeated
// markings and window panels are part of the skinned draw, just like the body.
const panels = {
  portrait: [1024, 0, 512, 448],
  electric: [1536, 0, 512, 72],
  rims: [1536, 80, 256, 256],
  strands: [1792, 80, 256, 256],
  quilt: [1536, 340, 504, 106],
  commute: [1024, 448, 1024, 128],
  artbus: [1024, 580, 1024, 144],
  visor: [1024, 732, 768, 256],
  rear: [0, 0, 384, 192],
  bag: [384, 0, 248, 192],
  serial: [632, 0, 200, 96],
  taxi: [832, 0, 192, 96],
  robot: [632, 96, 295, 96],
  enamel: [0, 192, 384, 200],
  grille: [0, 392, 384, 66],
  headlamp: [0, 458, 384, 54],
  windshield: [384, 192, 640, 320],
  bus: [0, 512, 768, 136],
  line: [768, 512, 256, 136],
  plate: [0, 648, 288, 96],
  seoul: [288, 648, 480, 144],
  fabric: [768, 648, 256, 144],
  red: [0, 756, 252, 54],
  side: [0, 816, 984, 180],
};
// Both synthetic contact sheets are decoded by the normal scene preload.
// Keeping the image dependency here optional also preserves the headless rig API.
const cloth = [
  [1800, 734, 120, 137],
  [1923, 734, 120, 137],
  [1800, 875, 120, 132],
];
// Face centres, eye, lip and jaw lines in source-cell pixels, then lateral
// texture density (px/m) and head-width multiplier. One row per portrait.
const portraits = [
  [211, 172, 305, 377, 1870, 1.025],
  [212, 178, 308, 377, 1870, 0.94],
  [219, 170, 302, 377, 1920, 0.965],
  [211, 123, 299, 398, 2280, 1.03],
  [211, 128, 306, 398, 2390, 0.96],
  [215, 128, 304, 398, 2270, 0.99],
  [217, 113, 298, 398, 2380, 0.97],
  [209, 109, 290, 398, 2220, 1.025],
  [218, 126, 297, 398, 2370, 0.964],
];
let actorSheet, peopleSheet;
export function setActorSheet(image, people = null) {
  actorSheet = image;
  peopleSheet = people;
}

// The cells are generated albedos, not photos of identifiable road users.
// Keep all of them on the existing skinned 2048 x 1024 atlas so the CPU and
// WebGL paths share vertex colours, UVs, mip chains and draw count.
function dressAtlas(ctx) {
  if (!actorSheet) return;
  const stamp = (source, target, opacity = 1, flip = false, sheet = actorSheet) => {
    const [x, y, w, h] = target;
    ctx.save();
    ctx.globalAlpha = opacity;
    ctx.translate(flip ? x + w : x, y);
    if (flip) ctx.scale(-1, 1);
    ctx.drawImage(sheet, ...source, 0, 0, w, h);
    ctx.restore();
  };
  for (let i = 0; i < 3; i++) {
    const x = 418 * i + 2, u = 1024 + i * 170;
    stamp([x, 2, 414, 414], [u, 0, 170, 149]);
    if (!peopleSheet) continue;
    stamp([x, 2, 414, 414], [u, 149, 170, 149], 1, false, peopleSheet);
    stamp([x, 420, 414, 414], [u, 298, 170, 149], 1, false, peopleSheet);
    stamp([x + 2, 842, 409, 405], cloth[i], 1, false, peopleSheet);
  }
  stamp([7, 428, 402, 397], panels.strands, 0.67);
  stamp([426, 421, 395, 408], panels.quilt, 0.89);
  stamp([843, 425, 403, 402], panels.fabric, 0.83);
  stamp([10, 842, 397, 397], panels.rims);
  // Mix different crops and directions with the poles, blinds, wipers and
  // silhouettes beneath them to break up repetition across the eight panes.
  const sky = [426, 874, 396, 323];
  stamp(sky, panels.visor, 0.75);
  stamp([430, 874, 384, 246], panels.windshield, 0.48, true);
  stamp([848, 879, 394, 320], panels.side, 0.82);
  stamp(sky, panels.enamel, 0.14);
  for (let i = 0; i < 8; i++) {
    const window = [1024 + 128 * i + 4, 451, 120, 122];
    const pane = [1, 4, 6].includes(i) ? sky : [843 + i * 6, 865 + (i % 3) * 12, 322, 356 - (i % 3) * 22];
    stamp(pane, window, 0.63 + 0.24 * sin(i * 19.8), i % 5 < 2);
    ctx.fillStyle = '#101e2d8c';
    ctx.fillRect(window[0], 483, 120, 3);
    ctx.fillRect(window[0] + 44 + i * 4, 451, 3, 33);
  }
}

function atlas() {
  if (typeof document === 'undefined') return null;
  return unique('decalAtlas', () => {
    const c = document.createElement('canvas');
    c.width = 2048;
    c.height = 1024;
    const ctx = c.getContext?.('2d');
    if (!ctx) return null;
    ctx.fillStyle = 'white';
    ctx.fillRect(0, 0, c.width, c.height);
    for (const [id, [x, y, w, h]] of Object.entries(panels)) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(x, y, w, h);
      ctx.clip();
      ctx.translate(x, y);
      const r = (u, v, a, b, color) => {
        ctx.fillStyle = color;
        ctx.fillRect(u, v, a, b);
      };
      const label = (txt, u, v, size, color, width = w - 16) => {
        ctx.font = '900 ' + size + 'px "Noto Sans CJK KR",sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = color;
        ctx.fillText(txt, u, v, width);
      };
      const grad = (...cs) => {
        const g = ctx.createLinearGradient(0, 0, 0, h);
        cs.forEach((p, i) => g.addColorStop(i / (cs.length - 1), p));
        return g;
      };
      const W = '#eff8f5',
        C = '#18262f',
        B = '#155fc1',
        G = '#40ffe1';
      if (id === 'strands') {
        // Lock-to-lock highlights with fine strands following the fall of the hair.
        r(0, 0, w, h, grad('#a3a3a3', '#fafafa', '#eaeaea', '#dcdcdc', '#b3b3b3'));
        for (let i = -15; i < 350; i++) {
          const u = (i + 0.28 * sin(i * 55.3)) * 0.81,
            d = 11 * cos(i / 12) + 4 * sin(i * 4.95);
          ctx.beginPath();
          ctx.moveTo(u, 0);
          ctx.bezierCurveTo(u + d, h * 0.29, u - d, h * 0.74, u + 6, h);
          ctx.strokeStyle = i % 6 === 0 ? '#373737a8' : i % 2 === 0 ? '#61616177' : '#ffffffae';
          ctx.lineWidth = 0.65 + 0.52 * cos(i * 67) ** 2;
          ctx.stroke();
        }
      } else if (id === 'quilt') {
        r(0, 0, w, h, '#dedede');
        for (let k = 0; k < 7; k++) {
          const y = k * 16 - 3;
          const g = ctx.createLinearGradient(0, y, 0, y + 16);
          for (const [f, c] of [
            [0, '#828282'],
            [0.12, '#cccccc'],
            [0.3, '#fdfdfd'],
            [0.7, '#e5e5e5'],
            [0.92, '#ababab'],
            [1, '#727272'],
          ])
            g.addColorStop(f, c);
          for (let u = 0; u < w; u += 2) {
            const sy = y + sin(u * 0.038 + k * 0.76) * 1.1 + sin(u * 0.11 + k * 4) * 0.38;
            r(u, sy, 2.1, 17, g);
            if (u % 6 === 0) r(u, sy, 3, 0.79, '#b2b2b2');
          }
        }
        for (const u of [6, 122, 246, 372, 496]) {
          r(u, 1, 2, h, '#39393969');
          r(u + 2, 1, 1, h, '#ffffff6d');
        }
      } else if (id === 'portrait') {
        // Frontal projection on a shaped head. The tint comes from the mesh.
        ctx.translate(256, 179);
        ctx.scale(2.6, -2.6);
        const spot = (u, v, rx, ry, colour) => {
          ctx.save();
          ctx.translate(u, v);
          ctx.scale(rx, ry);
          const g = ctx.createRadialGradient(0, 0, 0.02, 0, 0, 1);
          g.addColorStop(0, colour);
          g.addColorStop(1, colour.slice(0, 7) + '00');
          r(-1, -1, 2, 2, g);
          ctx.restore();
        };
        const dot = (u, v, rx, ry, colour) => {
          ctx.beginPath();
          ctx.ellipse(u, v, rx, ry, 0, 0, tau);
          ctx.fillStyle = colour;
          ctx.fill();
        };
        for (const s of [-1, 1]) {
          ctx.save();
          ctx.scale(s, 1);
          spot(34, 10, 34, 18, '#50272bbb');
          spot(34, 1, 27, 6, '#78342444');
          spot(43, -13, 36, 24, '#fc807946');
          spot(59, -35, 24, 35, '#59342844');
          spot(12, -10, 9, 25, '#5e302760');
          spot(32, 2, 18, 8, '#a4614a64');
          spot(25, 15, 23, 7, '#71403480');
          dot(31.5, 7.7, 13.2, 4, '#fffaf4');
          dot(31, 8.42, 5.15, 4.32, '#422822');
          dot(31, 8.51, 3.2, 3.71, '#131415');
          dot(29.8, 10.06, 1.23, 1.14, '#ffffff');
          ctx.beginPath();
          ctx.moveTo(17, 6.7);
          ctx.bezierCurveTo(24, 14, 34, 17, 47, 10.4);
          ctx.bezierCurveTo(38, 11.5, 30, 16.5, 17, 6.7);
          ctx.fillStyle = '#391f20';
          ctx.fill();
          dot(15.2, 6.3, 2, 1, '#a6535467');
          spot(34, 1.8, 16, 2.6, '#a144373f');
          spot(10, -21, 5, 7, '#a15c4a72');
          spot(8, -10, 4, 12, '#763c2f69');
          spot(9, -29, 4, 3, '#6e443b56');
          spot(51, -18, 25, 12, '#ff9c8c44');
          spot(44, -50, 19, 24, '#aa5f4455');
          spot(27, -60, 17, 25, '#b08a6648');
          spot(10, -39, 5, 9, '#c3373844');
          spot(16, -45, 12, 6, '#d3483f57');
          ctx.beginPath();
          ctx.moveTo(15, 20);
          ctx.quadraticCurveTo(37, 31, 53, 20);
          ctx.quadraticCurveTo(43, 25, 17, 17);
          ctx.fillStyle = '#3a2926';
          ctx.fill();
          for (let i = 0; i < 18; i++) {
            const a = 14 + i * 1.98,
              b = 21 + 4 * sin(i * 0.19) + 1.5 * cos(i * 23);
            ctx.beginPath();
            ctx.moveTo(a, b - 4);
            ctx.lineTo(a + 4, b);
            ctx.strokeStyle = '#3e261e9d';
            ctx.lineWidth = 0.85;
            ctx.stroke();
          }
          spot(8, -23, 10, 6, '#7b4838ad');
          dot(7, -24, 3, 1.5, '#704034');
          ctx.restore();
        }
        spot(0, -48, 26, 10, '#d84e55a8');
        spot(0, -27, 14, 5, '#8641339a');
        spot(0, -18, 11, 7, '#fff8f58a');
        spot(0, -35, 7, 9, '#a050344f');
        spot(0, -50, 17, 5, '#c2515587');
        spot(0, -60, 19, 5, '#5c392875');
        ctx.beginPath();
        ctx.moveTo(-21, -46);
        ctx.quadraticCurveTo(0, -51, 21, -46);
        ctx.quadraticCurveTo(0, -47, -21, -46);
        ctx.fillStyle = '#6d3332';
        ctx.fill();
        dot(-0.5, -51, 9.2, 1, '#fff7ec5b');
        for (let k = 0; k < 2400; k++) {
          const x = 62 * sin(k * 517.357),
            y = 60 * cos(k * 0.271) - 7;
          dot(x, y, 0.28, 0.19, k % 2 === 0 ? '#88433923' : '#ffffff44');
        }
      } else if (id === 'commute') {
        // A single continuous reflection spans eight panes rather than
        // repeating the same tower and rider in each window.
        r(0, 0, w, h, grad('#0a1b27', '#35516a', '#6b8389', '#7c918c', '#24313e', '#192535'));
        for (let i = 0; i < 9; i++) {
          const u = 120 * i - 43,
            v = 16 + 37 * cos(i * 3.9),
            a = 120;
          r(u, v, a - 2, 160, '#1b303b8c');
          for (let y = 0; y < 8; y++) {
            r(u, v + y * 18, a, 1, '#101819ad');
            for (let j = 0; j < 6; j++)
              r(u + 20 * j, v + 1 + y * 18, 16, 12, j % 3 === 1 ? '#abc2be30' : '#dbe5e720');
          }
        }
        for (let i = 0; i < 16; i++) {
          const u = 24 + 64 * i;
          r(u, 8, 4, 102, '#d5bd6999');
          r(u + 4, 8, 1, 98, '#393e39');
          if (i % 5 !== 1) {
            const v = 65 + sin(83 * i) * 8;
            ctx.fillStyle = i % 3 === 0 ? '#101d2ab0' : '#24252586';
            ctx.beginPath();
            ctx.ellipse(u + 22, v, 9, 11, 0.28 * sin(i * 5), 0, tau);
            ctx.ellipse(u + 23, v + 33, 17, 25, 0.06, 0, tau);
            ctx.fill();
            r(u + 18, v, 9, 16, '#17202aa1');
            r(u + 25, v + 2, 5, 4, '#14263490');
            r(u + 16, v + 3, 6, 7, '#24364286');
          }
          ctx.beginPath();
          ctx.moveTo(u + 2, 9);
          ctx.lineTo(u + 8, 23);
          ctx.lineTo(u - 3, 23);
          ctx.closePath();
          ctx.strokeStyle = '#f3e4c683';
          ctx.lineWidth = 1.3;
          ctx.stroke();
          r(u + 30, 79, 20, 40, '#172838c9');
          r(u + 32, 79, 15, 2, '#ffc6768a');
        }
        for (let i = 0; i < 8; i++) {
          r(i * 128, 20, 128, 3, '#e7eee066');
          r(i * 128, 38, 128, 4, '#0b1923');
          r(i * 128 + 66, 0, 4, 38, '#0b1923');
          r(i * 128 + 4, 0, 2, h, '#bfcdd34d');
        }
        ctx.transform(1, 0, -0.23, 1, 18, 0);
        for (const k of [25, 46, 156, 387, 440, 679, 683, 754, 934])
          r(k, 0, 6 + 38 * cos(k) ** 2, h, '#cce6f523');
        r(-32, 0, w + 64, h, grad('#0f202590', '#56676310', '#25343641', '#0d171eb0'));
        r(-32, 3, w + 64, 1.5, '#e7ebee70');
        for (let i = 0; i < 56; i++) {
          const u = 25 * i,
            v = 3 + 12 * cos(i * 0.34),
            bw = 14 + 7 * cos(i * 4);
          r(u, v, bw, 73 - v, '#192e3e37');
          for (let y = 0; y < 6; y++) r(u, v + 3 + y * 11, bw, 6, '#e0edee19');
        }
      } else if (id === 'artbus') {
        r(0, 0, w, h, grad('#fffefa', '#ebece9'));
        r(0, 0, 239, h, '#104f75');
        for (let i = 0; i < 6; i++) {
          const u = 18 + i * 32,
            v = 41 + 26 * sin(i * 1.42);
          r(u, v, 29, h - v, i % 2 === 0 ? '#e49a58' : '#72caba');
          for (let row = 0; row < 5; row++) r(u + 6, v + 9 + row * 14, 15, 5, '#fffaf2ba');
        }
        label('서울 도시건축 전시', 541, 57, 62, '#253745', 536);
        label('도시와 사람이 만나는 공간    /    광화문 시민 갤러리', 543, 109, 20, '#516777', 524);
        label('도심 산책', 910, 60, 32, '#2c766c', 160);
        label('C I T Y   W A L K', 910, 98, 16, '#455f62', 176);
        r(817, 26, 2, 89, '#7a9d9e');
      } else if (id === 'electric') {
        r(0, 0, w, h, grad('#f7f8f5', '#ced2d3'));
        label('EV      친환경 전기버스', w * 0.5, h * 0.48, 49, '#205ba1');
      } else if (id === 'rims') {
        ctx.translate(w / 2, h / 2);
        const disk = (radius, fill) => {
          ctx.beginPath();
          ctx.arc(0, 0, radius, 0, tau);
          ctx.fillStyle = fill;
          ctx.fill();
        };
        disk(127, '#292b31');
        disk(123, '#babcc1');
        disk(119, '#43454c');
        disk(116, '#dadce2');
        disk(112, '#11171f');
        disk(96, '#56585f');
        disk(87, '#48474e');
        for (let k = 0; k < 24; k++) {
          ctx.rotate(tau / 24);
          r(-1, -93, 3, 3, '#12171f');
          r(-2, -85, 3, 3, '#24272c');
        }
        const alloy = ctx.createLinearGradient(-16, -91, 25, -44);
        for (const [u, c] of [
          [0, '#f8fcff'],
          [0.26, '#babfc3'],
          [0.31, '#525860'],
          [0.46, '#b4babe'],
          [0.62, '#eff2f2'],
          [1, '#74787b'],
        ])
          alloy.addColorStop(u, c);
        for (let k = 0; k < 10; k++) {
          ctx.rotate(tau / 10);
          ctx.beginPath();
          ctx.moveTo(-12, -21);
          ctx.lineTo(-17, -80);
          ctx.lineTo(-26, -115);
          ctx.lineTo(-20, -115);
          ctx.lineTo(-4, -68);
          ctx.lineTo(5, -118);
          ctx.lineTo(18, -115);
          ctx.lineTo(13, -85);
          ctx.lineTo(9, -29);
          ctx.closePath();
          ctx.fillStyle = '#222a33';
          ctx.fill();
          ctx.beginPath();
          ctx.moveTo(-8, -26);
          ctx.lineTo(-17, -84);
          ctx.lineTo(-25, -115);
          ctx.lineTo(-18, -115);
          ctx.lineTo(-1, -70);
          ctx.lineTo(4, -115);
          ctx.lineTo(14, -115);
          ctx.lineTo(5, -24);
          ctx.closePath();
          ctx.fillStyle = alloy;
          ctx.fill();
        }
        disk(33, '#72767d');
        disk(31, '#42464d');
        disk(21, '#dadde1');
        disk(18, '#222a30');
        for (let k = 0; k < 5; k++) {
          ctx.rotate(tau / 5);
          ctx.save();
          ctx.translate(0, -27);
          disk(4, '#0f131a');
          disk(2.8, '#919499');
          ctx.restore();
        }
        label('R', 0, -2, 21, '#dfe6ec');
      } else if (id === 'enamel') {
        // Cylindrical environment lobe. The upper edge picks up the skyline,
        // while a low, broad highlight runs along the rocker panels.
        r(0, 0, w, h, '#d7d7d7');
        for (let i = 0; i < w; i++) {
          const g = ctx.createLinearGradient(0, 0, 0, h),
            z = i / w;
          for (const [v, c] of [
            [0, '#fcfdff'],
            [0.09, '#f5f7fa'],
            [0.158, '#f7f7f7'],
            [0.225, '#fdfdfd'],
            [0.269, '#fefefe'],
            [0.292, '#d8d8d8'],
            [0.325, '#d5d5d5'],
            [0.37, '#e7e7e7'],
            [0.463, '#e3e3e3'],
            [0.47, '#e6e6e6'],
            [0.492, '#d0d0d0'],
            [0.53, '#c7c7c7'],
            [0.561, '#afafb1'],
            [0.63, '#7a7e85'],
            [1, '#555861'],
          ])
            g.addColorStop(Math.min(1, Math.max(0, v + 0.012 * sin(5 * z) + 0.01 * cos(18 * z))), c);
          r(i, 0, 1, h, g);
        }
        for (let i = 0; i < 17; i++) {
          const x = 18 + i * 23,
            d = cos(i * 1.82) * 6;
          r(x, 91, 17 + d, 12 + d, '#35373626');
          for (let y = 0; y < 12; y += 4) r(x, 91 + y, 18 + d, 1, '#dee7e92e');
        }
      } else if (id === 'grille') {
        r(0, 0, w, h, grad('#313941', '#131920', '#171c24'));
        for (let y = 0; y < 6; y++)
          for (let x = 0; x < 29; x++) {
            const a = x * 14 + (y % 2) * 7 - 4,
              b = 11 * y;
            ctx.beginPath();
            ctx.moveTo(a, b);
            ctx.lineTo(a + 7, b + 5);
            ctx.lineTo(a, b + 10);
            ctx.lineTo(a - 7, b + 5);
            ctx.closePath();
            ctx.fillStyle = '#10141a';
            ctx.fill();
            ctx.lineWidth = 1.4;
            ctx.strokeStyle = y % 2 ? '#363b41' : '#535a63';
            ctx.stroke();
          }
        r(0, 1, w, 2, '#aeb5be');
        r(0, h - 4, w, 2, '#727f88');
      } else if (id === 'headlamp') {
        r(0, 0, w, h, grad('#242d35', '#728396', '#16222f'));
        for (let i = 0; i < 4; i++) {
          const x = 15 + i * 91;
          r(x, 8, 83, 35, grad('#35404b', '#bccfe2', '#7c8490'));
          r(x + 2, 10, 79, 29, grad('#292c37', '#4e5c65', '#b9ccd8'));
          r(x + 4, 19, 74, 18, '#f9f7d6');
          r(x + 6, 21, 70, 9, '#ffffff');
        }
        r(3, 3, w - 6, 3, '#f2f8ff');
        r(3, 45, w - 6, 2, '#d6e1ec');
      } else if (id === 'visor') {
        r(0, 0, w, h, grad('#182336', '#526b78', '#90a7a9', '#42555e', '#14252e'));
        for (let x = 0; x < 13; x++) {
          const u = 63 * x - 12,
            v = 43 + 47 * sin(x * 0.7),
            a = 61;
          r(u, v, a, h, '#16242f76');
          for (let y = 0; y < 10; y++) {
            r(u, v + 8 + y * 18, a, 2, '#e5ecf41c');
            r(u, v + 10 + y * 18, a, 2, '#11191f53');
            for (let k = 0; k < 4; k++) r(u + 3 + 15 * k, v + 14 + y * 18, 10, 9, '#cfdcde21');
          }
        }
        for (const x of [158, 527]) {
          r(x - 40, 125, 94, 74, '#08121e69');
          r(x - 63, 200, 144, 56, '#071322a9');
        }
        ctx.fillStyle = '#07131db2';
        ctx.beginPath();
        ctx.ellipse(542, 127, 27, 34, -0.16, 0, tau);
        ctx.fill();
        r(527, 141, 32, 38, '#17232daf');
        ctx.beginPath();
        ctx.ellipse(545, 222, 63, 57, 0, 0, tau);
        ctx.fill();
        r(0, 213, w, 67, '#0a19248c');
        ctx.transform(1, 0, -0.53, 1, 86, 0);
        for (const u of [27, 92, 110, 279, 301, 336, 550, 671, 705])
          r(u, 0, 5 + (u % 2) * 38, h, '#dae9ec22');
        r(-224, 0, w + 380, h, grad('#13253f39', '#99a8b110', '#0e131b4c'));
      } else if (id === 'windshield' || id === 'side') {
        r(0, 0, w, h, grad('#456284', '#8eacbc', '#485e72', '#344b5d', '#23374a', '#365361'));
        for (let i = 0; i <= 12; i++) {
          const a = 27 + 62 * sin(i * 142.76) ** 2,
            u = i * w * 0.09,
            v = h * (0.09 + 0.46 * cos(i * 0.97) ** 2);
          r(u, v, a, h * 0.73, '#1e32426b');
          for (let row = 0; row < 6; row++)
            for (let k = 0; k < 4; k++) r(u + k * (a / 4) + 3, v + 4 + row * 22, a / 5, 9, '#d9ece919');
        }
        r(0, 0, w, h, grad('#142130a0', '#d9ecfc13', '#141c238a'));
        ctx.save();
        ctx.transform(1, 0, -0.52, 1, h / 2, 0);
        r(w * 0.1, 0, w * 0.18, h, '#ffffff23');
        r(w * 0.315, 0, w * 0.03, h, '#ffffff14');
        ctx.restore();
        if (id === 'side') {
          r(0, 0, w, h, '#18293633');
          for (const x of [110, 490, 765]) r(x, 0, 7, h, '#c4b68f5c');
          r(0, 132, w, 8, '#c4b68f4c');
          r(0, 169, w, 11, '#101f2eaa');
        }
        if (id === 'windshield') {
          // Driver, seat and fare instrument behind tinted glass.
          r(0, 19, w, 6, '#313a408e');
          r(144, 19, 6, 265, '#625f4c88');
          r(399, 99, 86, 145, '#192731b0');
          ctx.fillStyle = '#101e29ba';
          ctx.beginPath();
          ctx.ellipse(459, 148, 27, 31, 0.15, 0, tau);
          ctx.ellipse(462, 232, 58, 65, -0.12, 0, tau);
          ctx.fill();
          r(449, 152, 27, 36, '#1a2837a9');
          r(0, 236, w, 54, '#121f2d9c');
          r(415, 218, 94, 12, '#11202abb');
          for (const x of [35, 101, 128, 287, 346, 412, 573]) r(x, 0, x % 2 ? 13 : 4, h, '#e4efef1b');
          r(0, h - 34, w, 34, '#0b1a2b86');
          r(0, 0, w, 18, '#a0c5d338');
          for (let i of [0, 1]) {
            r(50 + i * 300, 240, 238, 12, '#161e28');
            r(220 + i * 310, 254, 9, 50, C);
          }
        }
      } else if (id === 'rear') {
        r(0, 0, w, h, '#151e27');
        r(6, 6, w - 12, h - 12, '#31414e');
        r(9, 9, w - 18, h - 18, C);
        label('ROAM', w / 2, 58, 70, W);
        r(56, 106, 264, 5, '#698fa2');
        for (let k = 0; k < 8; k++) r(57 + k * 34, 126, 26, 30, k > 5 ? '#5c7585' : G);
      } else if (id === 'bag') {
        r(0, 0, w, h, grad('#fdc65d', '#c57329'));
        r(6, 6, w - 12, h - 12, '#ffe4aa');
        r(13, 13, w - 26, h - 26, '#c17634');
        for (let i = 0; i < 5; i++) {
          ctx.beginPath();
          ctx.moveTo(28, 142 - i * 12);
          ctx.lineTo(103, 47 - i * 5);
          ctx.lineTo(157, 113 - i * 10);
          ctx.lineTo(191, 79 - i * 9);
          ctx.lineTo(219, 142 - i * 3);
          ctx.strokeStyle = W;
          ctx.lineWidth = 4;
          ctx.stroke();
        }
        label('TRAIL  24', w / 2, 158, 23, W);
      } else if (id === 'robot') {
        r(0, 0, w, h, C);
        label('R O A M', w / 2, 46, 54, W);
      } else if (id === 'serial') {
        r(0, 0, w, h, grad('#e7eef1', '#b4c9d2'));
        label('K R   0 7', w / 2, 34, 40, C);
        for (let k = 0; k < 42; k++) r(12 + k * 4, 61, 1 + 2 * sin(k * 9) ** 2, 19, C);
      } else if (id === 'bus') {
        r(0, 0, w, h, '#111b20');
        label('701', 115, 69, 110, '#ff6147', 194);
        label('광화문  ·  서울역', 485, 69, 69, '#75ef81', 505);
        for (let j = 1; j < h; j += 6) r(0, j, w, 1.8, '#00000047');
      } else if (id === 'plate') {
        r(0, 0, w, h, '#ffcc44');
        label('서울 70 사 0701', w / 2, 45, 49, C);
      } else if (id === 'line') {
        r(0, 0, w, h, '#13232a');
        label('701', 127, 66, 107, '#ffa932');
      } else if (id === 'taxi') {
        r(0, 0, w, h, '#fff9cc');
        label('TAXI', w / 2, 46, 63, C);
      } else if (id === 'seoul') {
        r(0, 0, w, h, '#f1f3e8');
        r(0, 0, 20, h, '#0a5769');
        label('서울  택시', w * 0.37, 55, 59, '#153d53', 255);
        label('S E O U L   T A X I', w * 0.37, 106, 25, '#316273', 247);
        r(304, 15, 2, h - 30, '#819594');
        label('TAXI', 392, 69, 44, '#0c626d', 128);
      } else if (id === 'fabric') {
        // Diffuse textile: bias-cut fibres, two seams, ripples around the cuffs.
        r(0, 0, w, h, grad('#c1c1c1', '#f6f6f6', '#fafafa', '#ebebeb', '#cacaca'));
        for (let u = 0; u < w; u++)
          for (let v = 0; v < h; v++) {
            const wave = 0.5 + 0.5 * sin(u * 454.29 + v * 5321.269);
            ctx.globalAlpha = 0.061 * wave;
            r(u, v, 1, 1, '#000000');
          }
        ctx.globalAlpha = 1;
        for (let k = 0; k < 5; k++) {
          ctx.beginPath();
          for (let i = 0; i <= w; i++) {
            const v =
              h * (k < 2 ? 0.16 * k + 0.059 : 0.571 + k * 0.077) +
              sin(i * 0.063 + 6.8 * k) * 6 +
              cos(i * 0.048 + k) * 3;
            ctx.lineTo(i, v);
          }
          ctx.lineWidth = 6;
          ctx.strokeStyle = '#95959526';
          ctx.stroke();
          ctx.lineWidth = 2.2;
          ctx.strokeStyle = '#2020201a';
          ctx.stroke();
        }
        for (const u of [5, w / 2, w - 6]) {
          r(u, 0, 2, h, '#33333336');
          for (let i = 3; i < h; i += 6) r(u + 2, i, 1, 3, '#fff');
        }
      } else if (id === 'red') {
        r(0, 0, w, h, grad('#9b2218', '#ff6260', '#dc2016'));
        for (let k = 4; k < w; k += 13) r(k, 12, 8, 26, '#ffdbbe');
      }
      ctx.restore();
    }
    dressAtlas(ctx);
    const tex = new T.CanvasTexture(c);
    tex.colorSpace = T.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
  });
}
function materialFor(key, tex) {
  return unique('skinMat' + key.split('-')[0] + !!tex, () => {
    const painted = /^(taxi|bus|rover|humanoid)/.test(key);
    const clearCoat = /^(taxi|bus)/.test(key);
    const m = new T.MeshStandardMaterial({
      vertexColors: true,
      roughness: clearCoat ? 0.31 : painted ? 0.47 : 0.82,
      metalness: clearCoat ? 0.2 : painted ? 0.14 : 0.015,
      map: tex,
    });
    if (painted) {
      m.onBeforeCompile = (shader) => {
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <opaque_fragment>',
          `
        float coatEdge=pow(clamp(1.-abs(dot(normalize(vViewPosition),normal)),0.,1.),3.);
        float skyWeight=clamp(inverseTransformDirection(normal,viewMatrix).y*.5+.5,0.,1.);
        outgoingLight+=mix(vec3(.042,.039,.035),vec3(.185,.255,.314),skyWeight)*coatEdge;
        #include <opaque_fragment>`,
        );
      };
      m.customProgramCacheKey = () => 'roam-actor-painted';
    }
    return m;
  });
}

function buildRig(key) {
  const joints = [],
    parts = [],
    exists = geometries.has(key);
  function joint(parent, x = 0, y = 0, z = 0) {
    const j = new T.Bone();
    j.position.set(x, y, z);
    j.userData.index = joints.length;
    joints.push(j);
    if (parent) parent.add(j);
    return j;
  }
  const base = joint(null);
  function part(j, c, g, x, y, z, w, h, d, r = Y) {
    if (exists) return;
    let q = r.isQuaternion ? r : new T.Quaternion().setFromEuler(new T.Euler(...r));
    const m = new T.Matrix4().compose(new T.Vector3(x, y, z), q, new T.Vector3(w, h, d));
    parts.push({ j, g, m, color: new T.Color(c) });
  }
  const box = (j, c, x, y, z, w, h, d, r = 0, turn = Y) =>
    part(j, c, roundBlock(w, h, d, r), x, y, z, w, h, d, turn);
  const cyl = (j, c, x, y, z, r, h, turn = Y, k = 14, open = false) =>
    part(
      j,
      c,
      unique((open ? 'tube' : 'c') + k, () => new T.CylinderGeometry(1, 1, 1, k, 1, open)),
      x,
      y,
      z,
      r,
      h,
      r,
      turn,
    );
  const pill = (j, c, x, y, z, w, h, d, turn = Y) =>
    part(
      j,
      c,
      unique('ball', () => new T.SphereGeometry(0.5, 10, 7)),
      x,
      y,
      z,
      w,
      h,
      d,
      turn,
    );
  function rod(j, c, a, b, r, k = 8) {
    if (exists) return;
    const dir = new T.Vector3(...b).sub(new T.Vector3(...a));
    cyl(
      j,
      c,
      (a[0] + b[0]) / 2,
      (a[1] + b[1]) / 2,
      (a[2] + b[2]) / 2,
      r,
      dir.length(),
      new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), dir.normalize()),
      k,
      // Tube ends meet at the wheel arch or are buried in the frame.
      /^(bus|taxi|bike|walk)/.test(key),
    );
  }
  function ring(j, c, x, y, z, r, t, turn = Y, k = 24) {
    part(
      j,
      c,
      unique('ring' + [r, t, k], () => new T.TorusGeometry(r, t, 6, k)),
      x,
      y,
      z,
      1,
      1,
      1,
      turn,
    );
  }
  // Stack elliptical or softly squared cross sections. Widths and depths
  // are radii, rows ascending in local Y. The optional blend supplies a second bone and weight in local Y.
  function loft(j, c, rows, n = 12, power = 1, turn = Y, origin = [0, 0, 0], blend = null) {
    if (exists) return;
    const v = [],
      ix = [],
      tint = [],
      uv = [];
    const wearer = /^(walk|bike)/.test(key) && outfits[Number(key.split('-')[1])];
    const textile = wearer && n >= 10 && [wearer[0], wearer[1], wearer[4]].includes(c);
    const portrait = wearer && c === wearer[2] && n === 40;
    const woven = textile && rows.length >= 6;
    if (woven) n += 2;
    const variant = wearer && outfits.indexOf(wearer);
    const face = peopleSheet
      ? [0, 1, 2, 4, 7, 6, 3, 8, 5, 2][variant]
      : [0, 1, 2, 1, 0, 2, 0, 1, 1, 2][variant];
    const fabric = peopleSheet && textile
      ? cloth[c === wearer[1] ? 1 : [3, 6, 7, 8].includes(variant) ? 2 : 0]
      : panels.fabric;
    const sideSign = Math.sign(j.position.x || 1);
    const ear = wearer && c === wearer[2] && n === 8 && Math.abs(origin[0]) > 0.07;
    const hair = wearer && c === wearer[3];
    const puffer =
      wearer && c === wearer[0] && [0, 2, 4, 9].includes(outfits.indexOf(wearer)) && rows.length > 7;
    const enamel = key.startsWith('taxi') && n === 48;
    const seam = hair || textile || enamel;
    const stride = n + Number(seam);
    const [u0, v0, tw, th] = enamel
      ? panels.enamel
      : hair
        ? panels.strands
        : puffer
          ? panels.quilt
          : fabric;
    const shape = (q) => Math.sign(q) * Math.pow(Math.abs(q), power);
    for (let i = 0; i < rows.length; i++) {
      const [y, w, d, z = 0, a = 1, x = 0] = rows[i];
      for (let k = 0; k < stride; k++) {
        const angle = (tau * ((k % n) + (blend ? 0.5 : 0))) / n + (portrait ? half : 0);
        if (seam) {
          const height = (y - rows[0][0]) / (rows[rows.length - 1][0] - rows[0][0]);
          if (enamel)
            uv.push(
              (u0 + 4 + (tw - 8) * height) / 2048,
              1 - (v0 + 4 + (th - 8) * Math.abs(((k / n + 0.75) % 1) - 0.5) * 2) / 1024,
            );
          else {
            // Mirror the front and back panels at each side seam. Bias the sleeve
            // and trouser creases toward the inner elbow and the back of the knee.
            const run = k / n, across = textile ? 1 - Math.abs(2 * run - 1) : run;
            const offset = woven ? sin(pi * height) * 0.044 * sin(3 * angle + sideSign + 5 * height) : 0;
            uv.push((u0 + 4 + (tw - 8) * across) / 2048, 1 - (v0 + 4 + (th - 8) * (1 - height + offset)) / 1024);
          }
        }
        let px = x + w * shape(cos(angle));
        let pz = z + d * shape(sin(angle)),
          tone = a;
        if (portrait) {
          const front = sin(angle) < -0.05;
          const socket = Math.exp(-(((Math.abs(px) - 0.033) / 0.019) ** 2 + ((y - 0.009) / 0.011) ** 2));
          if (front) {
            const bridge = Math.exp(-((px / 0.012) ** 2 + ((y + 0.011) / 0.022) ** 2));
            const tip = Math.exp(-((px / 0.015) ** 2 + ((y + 0.021) / 0.009) ** 2));
            const cheek = Math.exp(-(((Math.abs(px) - 0.041) / 0.017) ** 2 + ((y + 0.012) / 0.014) ** 2));
            pz += 0.0015 * socket - 0.007 * bridge - 0.006 * tip - 0.0028 * cheek;
            tone *= 1 - 0.04 * socket + 0.08 * cheek;
          }
          // Register each face on the eye line, lip line and chin of this mesh.
          // Continue the cheeks into the ears, with a seam behind the head.
          if (actorSheet) {
            // Each synthetic portrait has a different crop. Piecewise vertical
            // registration keeps eye sockets, philtrum and chin on the same mesh.
            const [center, eyes, lips, jaw, ratio] = portraits[face];
            const taper = Math.min(1, Math.max(0, (-y - 0.032) / 0.055));
            const width = (face < 3 ? 115 : 148) - taper * 42;
            const lateral = Math.min(front ? Math.abs(px) * ratio : width, width);
            const u = center + (k > n / 2 ? 1 : -1) * lateral;
            const v = !front ? eyes + 50 : y >= 0.008 ? Math.max(11, eyes + (0.008 - y) * 2310)
              : y > -0.048 ? eyes + (lips - eyes) * ((0.008 - y) / 0.056)
              : lips + (jaw - lips) * ((-y - 0.048) / 0.041);
            uv.push((1024 + (face % 3) * 170 + u * (170 / 418)) / 2048,
              1 - (Math.floor(face / 3) * 149 + v * (149 / 418)) / 1024);
            tone *= 1.21 - 0.13 * Math.abs(cos(angle)) - 0.14 * Math.max(0, y - 0.025) * 10;
          } else
            uv.push((1024 + 256 + 2600 * px) / 2048, 1 - (front ? Math.max(6, 179 - 2600 * y) : 8) / 1024);
          px *= portraits[face][5];
        } else if (ear) {
          const recess = Math.max(0, cos(angle) * Math.sign(origin[0])) * (i === 2 ? 1 : 0);
          px -= Math.sign(origin[0]) * recess * 0.004;
          tone *= 1 - recess * 0.37;
        } else if (hair) {
          tone *=
            (actorSheet ? 3.2 : 1) * (1 + 0.28 * cos(6 * angle + 7 * y) + 0.18 * sin(11 * angle + 5 * y));
          const lock = 0.0016 * sin(7 * angle + 9 * y + variant);
          px += lock;
          pz += lock * cos(3 * angle);
        } else if (woven) {
          // Folds taper at the joints, so per-bone seams stay closed.
          const t = i / (rows.length - 1),
            v = sin(t * pi),
            wave = sin(angle * 5 + t * 3 + cos(t * 17 + sideSign)) + cos(t * 27 + angle * 2 + variant),
            crease = Math.pow(0.5 + 0.5 * cos(t * 43 + 2.3 * sin(angle * 2 + variant)), 4),
            fold = puffer ? cos(t * 29.7 + 0.3 * sin(angle * 3)) : 0.61 * wave - 0.86 * crease;
          // Small compression folds and deeper occlusion where arms touch the body.
          const pinch = blend && n <= 14 ? Math.max(0, -sideSign * cos(angle)) : 0;
          tone *= (1 + v * (wave * 0.105 - crease * 0.23)) * (puffer ? 1.22 : 1.36)
            * (1 - 0.27 * pinch * pinch);
          px += v * fold * cos(angle) * 0.0032;
          pz += v * fold * sin(angle) * 0.0047;
        } else if (enamel) {
          const side = -shape(sin(angle));
          tone *=
            1.06 +
            0.19 * side +
            0.4 * Math.exp(-(((side - 0.36 + 0.084 * y) / 0.14) ** 2)) +
            0.62 * Math.exp(-(((side - 0.55) / 0.17) ** 2)) +
            0.36 * Math.exp(-(((side - 0.95) / 0.12) ** 2));
        }
        v.push(px, y, pz);
        tint.push(tone);
        if (i && k < n) {
          const p = (i - 1) * stride + k,
            q = (i - 1) * stride + ((k + 1) % stride);
          ix.push(p, p + stride, q, q, p + stride, q + stride);
        }
      }
    }
    const e = (rows.length - 1) * stride;
    for (let k = 1; k < n - 1; k++) ix.push(0, k, k + 1, e, e + k + 1, e + k);
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(v, 3));
    g.setIndex(ix);
    g.computeVertexNormals();
    g.userData.tint = tint;
    if (blend) {
      const skin = [];
      for (let i = 0; i < v.length; i += 3) {
        const [other, fraction] = blend(v[i + 1], v[i], v[i + 2]);
        skin.push([other.userData.index, T.MathUtils.clamp(fraction, 0, 1)]);
      }
      g.userData.skin = skin;
    }
    if (seam || portrait) {
      g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
      g.userData.decal = true;
      if (seam) {
        const normal = g.attributes.normal,
          edge = new T.Vector3(),
          a = new T.Vector3();
        for (let k = 0; k <= e; k += stride) {
          edge
            .fromBufferAttribute(normal, k)
            .add(a.fromBufferAttribute(normal, k + n))
            .normalize();
          for (const i of [k, k + n]) normal.setXYZ(i, edge.x, edge.y, edge.z);
        }
      }
    }
    const colour = portrait && actorSheet ? new T.Color(c).lerp(new T.Color(0xffffff), 0.86) : c;
    part(j, colour, g, ...origin, 1, 1, 1, turn);
  }
  function badge(j, id, x, y, z, w, h, yaw = 0, pitch = 0, tint = 0xffffff, slice = 0) {
    if (exists) return;
    const g = unique('label' + id + slice, () => {
      const plane = new T.PlaneGeometry(1, 1),
        uv = plane.attributes.uv,
        [a, b, d, e] = id === 'commute' ? [1024 + slice * 128, 448, 128, 128] : panels[id];
      for (let i = 0; i < 4; i++)
        uv.setXY(i, (a + 3 + (d - 6) * uv.getX(i)) / 2048, 1 - (b + 3 + (e - 6) * (1 - uv.getY(i))) / 1024);
      plane.userData.decal = true;
      return plane;
    });
    part(j, tint, g, x, y, z, w, h, 1, new T.Quaternion().setFromEuler(new T.Euler(pitch, yaw, 0, 'YXZ')));
  }

  function pack() {
    if (exists) return geometries.get(key);
    base.updateMatrixWorld(true);
    const positions = [],
      normals = [],
      uvs = [],
      colors = [],
      indices = [],
      bones = [],
      weights = [];
    const v = new T.Vector3();
    for (const { j, g, m, color } of parts) {
      const offset = positions.length / 3;
      m.premultiply(j.matrixWorld);
      const nm = new T.Matrix3().getNormalMatrix(m);
      for (let i = 0; i < g.attributes.position.count; i++) {
        v.fromBufferAttribute(g.attributes.position, i).applyMatrix4(m);
        positions.push(v.x, v.y, v.z);
        v.fromBufferAttribute(g.attributes.normal, i).applyNormalMatrix(nm);
        normals.push(v.x, v.y, v.z);
        const tone = g.userData.tint?.[i] ?? 1;
        colors.push(color.r * tone, color.g * tone, color.b * tone);
        if (g.userData.decal) uvs.push(g.attributes.uv.getX(i), g.attributes.uv.getY(i));
        else uvs.push(0.96875, 0.078125); // centre of the neutral 128 px square beside the wool
        const pair = g.userData.skin?.[i],
          second = pair?.[1] ?? 0;
        if (second >= 1) {
          bones.push(pair[0], 0, 0, 0);
          weights.push(1, 0, 0, 0);
        } else {
          bones.push(j.userData.index, pair?.[0] ?? 0, 0, 0);
          weights.push(1 - second, second, 0, 0);
        }
      }
      if (g.index) for (const k of g.index.array) indices.push(k + offset);
      else for (let i = 0; i < g.attributes.position.count; i++) indices.push(i + offset);
    }
    const geo = new T.BufferGeometry();
    geo.setIndex(indices);
    for (const [name, arr] of [
      ['position', positions],
      ['normal', normals],
      ['color', colors],
    ])
      geo.setAttribute(name, new T.Float32BufferAttribute(arr, 3));
    geo.setAttribute('skinIndex', new T.Uint16BufferAttribute(bones, 4));
    geo.setAttribute('skinWeight', new T.Float32BufferAttribute(weights, 4));
    if (parts.some((o) => o.g.userData.decal)) geo.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2));
    geo.computeBoundingSphere();
    geometries.set(key, geo);
    return geo;
  }
  function finish(animate) {
    const root = new T.Group(),
      g = pack(),
      mesh = new T.SkinnedMesh(g, materialFor(key, g.attributes.uv ? atlas() : null));
    mesh.add(base);
    mesh.bind(new T.Skeleton(joints));
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.boundingSphere = g.boundingSphere.clone();
    mesh.boundingSphere.radius += 0.65;
    root.add(mesh);
    root.name = key;
    let prev = null,
      heading = 0,
      distance = 0;
    root.userData.animate = (t, s = 0, turn = 0) => {
      if (prev !== null) {
        const dt = Math.min(0.28, Math.max(0, t - prev));
        distance += dt * s;
        heading += dt * turn;
      }
      prev = t;
      animate(t, s, distance, turn, heading);
    };
    root.userData.dispose = () => mesh.skeleton.dispose();
    animate(0, 0, 0);
    return root;
  }
  return { base, joint, box, cyl, pill, rod, ring, part, loft, badge, finish };
}

function rover(rig) {
  const { joint, base, box, cyl, rod, loft, badge, finish } = rig;
  const body = joint(base, 0, 0.38, 0),
    wheels = [];
  const tire = 0x1b2734,
    groove = 0x2d3b48;
  box(body, ink, 0, -0.188, 0, 0.61, 0.17, 0.94, 0.049);
  box(body, carbon, 0, -0.076, 0, 0.695, 0.24, 1.1, 0.065);
  box(body, jade, 0, 0.016, 0, 0.739, 0.077, 1.14, 0.03);
  box(body, pearl, 0, 0.119, 0, 0.756, 0.203, 1.141, 0.076);
  box(body, fog, 0, 0.213, 0.071, 0.568, 0.033, 0.632, 0.016);
  box(body, pearl, 0, 0.231, 0.071, 0.523, 0.027, 0.59, 0.013);
  // Contrasting bumpers, front perception module and rear status bar.
  for (const s of [-1, 1]) {
    box(body, ink, 0, -0.128, 0.541 * s, 0.602, 0.091, 0.068, 0.025);
    for (const t of [-1, 1]) box(body, orange, t * 0.245, -0.127, s * 0.575, 0.066, 0.029, 0.006);
    box(body, carbon, 0.37 * s, 0.117, -0.05, 0.024, 0.081, 0.311, 0.012);
    box(body, mint, 0.383 * s, 0.12, -0.062, 0.005, 0.031, 0.116);
    box(body, ink, 0.369 * s, 0.119, 0.326, 0.034, 0.11, 0.131, 0.017);
    cyl(body, steel, 0.39 * s, 0.117, 0.326, 0.044, 0.021, X);
    cyl(body, mint, 0.403 * s, 0.117, 0.326, 0.027, 0.007, X);
    // Two raised cargo rails.
    for (const z of [-0.2, 0.33]) box(body, steel, s * 0.305, 0.219, z, 0.034, 0.069, 0.035);
    rod(body, carbon, [s * 0.305, 0.255, -0.213], [s * 0.305, 0.255, 0.343], 0.015);
  }
  box(body, ink, 0, 0.12, -0.548, 0.501, 0.149, 0.058, 0.027);
  for (const s of [-1, 1]) {
    cyl(body, steel, s * 0.147, 0.123, -0.582, 0.064, 0.026, Z, 18);
    cyl(body, carbon, s * 0.147, 0.123, -0.598, 0.049, 0.013, Z, 18);
    cyl(body, led, s * 0.147, 0.123, -0.607, 0.03, 0.01, Z);
    box(body, led, s * 0.296, 0.112, -0.558, 0.061, 0.065, 0.023);
    box(body, rose, s * 0.282, 0.12, 0.569, 0.064, 0.074, 0.015);
  }
  box(body, carbon, 0, 0.119, 0.555, 0.421, 0.128, 0.047, 0.023);
  badge(body, 'rear', 0, 0.119, 0.582, 0.294, 0.119);
  // Recessed rear optics, thermal vents and service pins on the removable lid.
  for (const s of [-1, 1]) {
    badge(body, 'red', s * 0.283, 0.119, 0.579, 0.069, 0.037);
    box(body, carbon, s * 0.338, 0.007, 0.551, 0.051, 0.066, 0.044, 0.009);
    cyl(body, steel, s * 0.333, 0.005, 0.579, 0.013, 0.018, Z, 8);
    cyl(body, ink, s * 0.207, 0.245, -0.16, 0.026, 0.009, Y, 8);
    box(body, steel, s * 0.207, 0.25, -0.16, 0.026, 0.003, 0.009);
    box(body, carbon, s * 0.19, 0.249, 0.094, 0.083, 0.016, 0.203, 0.006);
    for (let k = 0; k < 7; k++) box(body, steel, s * 0.19, 0.258, 0.02 + k * 0.025, 0.082, 0.007, 0.009);
    // Mid-deck fisheye for near-ground obstacle detection.
    cyl(body, steel, s * 0.309, 0.086, -0.562, 0.028, 0.029, Z, 12);
    cyl(body, ink, s * 0.309, 0.086, -0.577, 0.019, 0.015, Z, 10);
    cyl(body, led, s * 0.313, 0.091, -0.586, 0.007, 0.004, Z, 6);
  }
  badge(body, 'serial', 0, 0.249, 0.296, 0.149, 0.058, 0, -half);
  box(body, carbon, 0, 0.251, 0.167, 0.167, 0.013, 0.094, 0.005);
  for (let i = 0; i < 5; i++)
    box(body, i === 0 ? orange : mint, -0.06 + 0.03 * i, 0.26, 0.169, 0.018, 0.006, 0.048);
  // Navigation beacon, insulated antenna lead and cable clips.
  cyl(body, carbon, 0.214, 0.278, 0.31, 0.046, 0.076, Y, 12);
  cyl(body, orange, 0.214, 0.335, 0.31, 0.037, 0.053, Y, 12);
  cyl(body, fog, 0.214, 0.366, 0.31, 0.037, 0.009, Y, 12);
  rod(body, ink, [-0.195, 0.282, 0.327], [-0.163, 0.282, 0.347], 0.008, 6);
  rod(body, ink, [-0.163, 0.282, 0.347], [-0.123, 0.255, 0.279], 0.008, 6);
  // Short mast and rotating scanning head.
  cyl(body, steel, 0, 0.255, -0.093, 0.15, 0.046, Y, 24);
  cyl(body, ink, 0, 0.305, -0.093, 0.116, 0.076, Y, 24);
  cyl(body, jade, 0, 0.346, -0.093, 0.128, 0.025, Y, 24);
  const scan = joint(body, 0, 0.414, -0.093);
  cyl(scan, carbon, 0, 0, 0, 0.137, 0.121, Y, 24);
  cyl(scan, mint, 0, 0.023, 0, 0.138, 0.016, Y, 24);
  cyl(scan, pearl, 0, 0.06, 0, 0.142, 0.041, Y, 24);
  cyl(scan, steel, 0, 0.083, 0, 0.105, 0.012, Y, 24);
  cyl(scan, ink, 0, 0.093, 0, 0.081, 0.01, Y, 24);
  box(scan, led, 0, -0.018, -0.136, 0.049, 0.031, 0.011);
  box(scan, mint, 0, 0.099, -0.034, 0.017, 0.006, 0.058);
  // Short safety antenna.
  cyl(body, ink, -0.217, 0.279, 0.308, 0.035, 0.071);
  cyl(body, steel, -0.217, 0.396, 0.308, 0.009, 0.189);
  cyl(body, orange, -0.217, 0.49, 0.308, 0.018, 0.039);
  for (const s of [-1, 1])
    for (const k of [-1, 1]) {
      const wheel = joint(base, s * 0.362, 0.201, k * 0.345);
      wheels.push(wheel);
      cyl(wheel, tire, 0, 0, 0, 0.189, 0.141, X, 20);
      for (let i = 0; i < 16; i++) {
        const a = (i * tau) / 16;
        box(wheel, groove, 0, 0.19 * cos(a), 0.19 * sin(a), 0.147, 0.021, 0.049, 0, [a, 0, 0.04]);
      }
      cyl(wheel, steel, s * 0.069, 0, 0, 0.133, 0.01, X, 20);
      cyl(wheel, carbon, s * 0.073, 0, 0, 0.11, 0.01, X, 20);
      cyl(wheel, jade, s * 0.077, 0, 0, 0.067, 0.01, X, 16);
      cyl(wheel, pearl, s * 0.08, 0, 0, 0.05, 0.009, X, 8);
      for (let a = 0; a < tau; a += tau / 6)
        cyl(wheel, fog, s * 0.079, 0.089 * cos(a), 0.089 * sin(a), 0.009, 0.008, X, 6);
    }
  return finish((t, s, d, turn = 0, heading = 0) => {
    // A skid steer platform rotates in place when opposite tyres counterrotate.
    for (const w of wheels) w.rotation.x = -(d + w.position.x * heading) / 0.201;
    body.rotation.z = -T.MathUtils.clamp(turn * s * 0.008, -0.021, 0.021);
    scan.rotation.y = t * 3.6;
    body.position.y = 0.38 + Math.min(Math.abs(s) * 0.0025, 0.008) * sin(d * 9);
  });
}

// Two-link planar IK for grounded feet, pedals and fixed handlebar grips.
function reach(top, lower, dy, dz, L, M, bend = 1) {
  const k = bend * Math.acos(T.MathUtils.clamp((dy * dy + dz * dz - L * L - M * M) / (2 * L * M), -1, 1));
  top.rotation.x = Math.atan2(-dz, -dy) + Math.atan2(M * sin(k), L + M * cos(k));
  lower.rotation.x = -k;
  return k - top.rotation.x;
}

function bicycle(rig) {
  const { base, joint, box, cyl, rod, ring, badge } = rig;
  const wheels = [],
    teal = 0x219189;
  for (const z of [-0.575, 0.575]) {
    const wheel = joint(base, 0, 0.35, z);
    wheels.push(wheel);
    ring(wheel, ink, 0, 0, 0, 0.319, 0.031, [0, half, 0], 32);
    ring(wheel, fog, 0, 0, 0, 0.295, 0.014, [0, half, 0], 28);
    cyl(wheel, carbon, 0, 0, 0, 0.041, 0.137, X);
    for (let i = 0; i < 10; i++) {
      const a = (i * pi) / 10,
        y = 0.293 * sin(a),
        v = 0.293 * cos(a);
      rod(wheel, steel, [0, y, v], [0, -y, -v], 0.0025, 4);
    }
  }
  const neck = [0, 0.819, -0.394],
    seat = [0, 0.767, 0.164],
    ax = [0, 0.303, 0.045],
    front = [0, 0.35, -0.575],
    rear = [0, 0.35, 0.575];
  rod(base, teal, neck, seat, 0.023);
  // Rolled fenders and safety reflectors wrap the wheel, staying fixed to the frame.
  for (const frontWheel of [true, false]) {
    const center = frontWheel ? -0.575 : 0.575;
    const point = (i) => {
      const a = (frontWheel ? 0.26 : -0.13) + i * 0.19;
      return [0, 0.35 + 0.372 * sin(a), center + 0.372 * cos(a)];
    };
    for (let i = 0; i < 12; i++) rod(base, carbon, point(i), point(i + 1), 0.018, 5);
    for (const side of [-1, 1]) rod(base, steel, [side * 0.05, 0.35, center], point(2), 0.003, 4);
  }
  rod(base, pearl, [0, 0.755, -0.422], [0, 0.778, -0.414], 0.04);
  rod(base, 0xf1eae7, [0, 0.573, -0.252], [0, 0.474, -0.174], 0.033);
  rod(base, teal, [0, 0.729, -0.435], ax, 0.032);
  rod(base, teal, ax, seat, 0.024);
  for (const side of [-0.053, 0.053]) {
    rod(base, teal, seat, [side, ...rear.slice(1)], 0.014);
    rod(base, teal, ax, [side, ...rear.slice(1)], 0.015);
    rod(base, carbon, [side, 0.685, -0.452], [side, ...front.slice(1)], 0.018);
  }
  rod(base, teal, [0, 0.643, -0.461], [0, 0.851, -0.385], 0.038);
  rod(base, carbon, [0, 0.812, -0.399], [0, 0.968, -0.358], 0.021);
  rod(base, carbon, [0, 0.968, -0.358], [0, 1.045, -0.456], 0.019);
  rod(base, steel, [-0.278, 1.045, -0.456], [0.278, 1.045, -0.456], 0.014);
  rod(base, carbon, seat, [0, 0.866, 0.191], 0.018);
  box(base, ink, 0, 0.868, 0.157, 0.181, 0.061, 0.256, 0.029);
  box(base, rose, 0, 0.771, 0.22, 0.058, 0.042, 0.045, 0.016);
  for (const s of [-1, 1]) cyl(base, ink, s * 0.25, 1.045, -0.456, 0.024, 0.114, X, 10);
  cyl(base, carbon, 0, 0.788, -0.465, 0.039, 0.084, Z, 12);
  cyl(base, led, 0, 0.788, -0.514, 0.03, 0.02, Z, 12);
  for (const s of [-1, 1])
    rod(base, ink, [0.069, 0.303 + s * 0.078, 0.043], [0.069, 0.35 + s * 0.037, 0.575], 0.008, 4);
  cyl(wheels[1], steel, 0.067, 0, 0, 0.041, 0.011, X, 12);
  cyl(wheels[1], carbon, 0.076, 0, 0, 0.031, 0.012, X, 12);
  // Braided brake loops, cable stops and rear reflector.
  for (const s of [-1, 1]) {
    const a = [s * 0.19, 1.05, -0.456],
      b = [s * 0.147, 0.979, -0.589],
      c = [s * 0.078, 0.845, -0.582];
    rod(base, ink, a, b, 0.004, 5);
    rod(base, ink, b, c, 0.004, 5);
    rod(base, ink, c, [s * 0.028, 0.734, -0.448], 0.004, 5);
    rod(base, steel, a, [s * 0.245, 1.049, -0.512], 0.007, 5);
    rod(base, steel, [s * 0.055, 0.377, 0.578], [s * 0.053, 0.755, 0.516], 0.008, 6);
    rod(base, steel, [s * 0.055, 0.377, 0.578], [s * 0.053, 0.755, 0.707], 0.008, 6);
    rod(base, ink, [s * 0.053, 0.755, 0.75], [s * 0.053, 0.755, 0.297], 0.009, 6);
    rod(base, steel, [s * 0.053, 0.755, 0.297], [0, 0.727, 0.174], 0.006, 5);
  }
  for (const z of [0.31, 0.473, 0.62, 0.74]) rod(base, ink, [-0.057, 0.755, z], [0.057, 0.755, z], 0.009, 6);
  box(base, ink, 0, 0.729, 0.744, 0.123, 0.054, 0.018, 0.008);
  badge(base, 'red', 0, 0.732, 0.759, 0.114, 0.037);
  for (const wheel of wheels)
    for (const s of [-1, 1]) box(wheel, orange, 0, s * 0.239, 0, 0.024, 0.064, 0.018);
  const crank = joint(base, ...ax),
    pedals = [];
  cyl(crank, steel, 0.066, 0, 0, 0.092, 0.015, X, 22);
  cyl(crank, ink, 0.077, 0, 0, 0.067, 0.014, X, 16);
  for (const s of [-1, 1]) {
    box(crank, carbon, s * 0.087, s * 0.0775, 0, 0.018, 0.172, 0.028, 0.008);
    const pedal = joint(crank, s * 0.131, s * 0.155, 0);
    pedals.push(pedal);
    box(pedal, ink, 0, 0, 0, 0.101, 0.02, 0.101, 0.007);
    box(pedal, orange, s * 0.0515, 0, 0, 0.003, 0.009, 0.061);
  }
  return (d) => {
    for (const w of wheels) w.rotation.x = -d / 0.35;
    // The two sprockets set the fixed gear ratio.
    const a = -(d / 0.35) * (0.037 / 0.078) + 0.35;
    crank.rotation.x = a;
    for (const p of pedals) p.rotation.x = -a;
    return a;
  };
}

const outfits = [
  // jacket, trousers, skin, hair, pack, feature
  [0x526f7f, 0x39434c, 0xe9be9e, 0x3d3431, 0xb9966e, 'cap'],
  [0x6f484a, 0x708293, 0xeac5ac, 0x42312e, 0x704439, 'bun'],
  [0xc0c4bb, 0x3b414a, 0xd9a488, 0x332932, 0x374551, 'hood'],
  [0xb99b7a, 0x444445, 0xe7b693, 0x49332e, 0x5b3830, 'bob'],
  [0x616b55, 0x4b5057, 0xc89977, 0x978e87, 0x2f5666, 'cap'],
  [0x909b8b, 0x4b5158, 0xe7bd97, 0x3c332c, 0xe8ddc8, 'short'],
  [0x29384b, 0x333e4d, 0xc09175, 0x2b2523, 0x493d32, 'short'],
  [0x8f5653, 0x3a4049, 0xf5c4a1, 0x573d36, 0x604335, 'bun'],
  [0x384651, 0xaba093, 0xd6ab92, 0x847973, 0x815844, 'bob'],
  [0xc4824c, 0x4b5465, 0xe2ad91, 0x342e2b, 0x434850, 'hood'],
];

function person(rig, variant, robot, ride) {
  const { base, joint, box, cyl, pill, rod, loft, badge, finish } = rig;
  const [coat, jeans, skin, hair, bag, cut] = outfits[variant];
  const hasPack = ride || !variant || variant === 2 || variant === 9;
  const formal = !ride && [3, 6, 7, 8].includes(variant),
    longCoat = formal && variant !== 6,
    tote = !ride && [3, 5, 8].includes(variant),
    phone = !ride && [1, 7].includes(variant);
  const seam = new T.Color(coat).multiplyScalar(0.64),
    wide = !robot && !ride && variant > 0 && variant !== 4;
  const drive = ride ? bicycle(rig) : null;
  const pelvis = joint(base, 0, 0.908, 0),
    torso = joint(pelvis),
    head = joint(torso, 0, robot ? 0.66 : 0.64, robot ? 0 : -0.014);
  const arms = [],
    legs = [];
  if (robot) {
    // Composite hip shell, flexible waist, upper chest and service pack.
    box(pelvis, carbon, 0, 0.005, 0, 0.314, 0.172, 0.232, 0.059);
    box(pelvis, pearl, 0, 0.005, -0.083, 0.312, 0.125, 0.111, 0.036);
    cyl(torso, ink, 0, 0.15, 0, 0.124, 0.242);
    for (let i = 0; i < 3; i++) cyl(torso, i === 2 ? jade : steel, 0, 0.094 + i * 0.042, 0, 0.135, 0.014);
    box(torso, carbon, 0, 0.344, 0.003, 0.346, 0.292, 0.241, 0.071);
    box(torso, pearl, 0, 0.366, -0.041, 0.395, 0.277, 0.22, 0.089);
    box(torso, ink, 0, 0.385, -0.145, 0.167, 0.064, 0.028, 0.014);
    box(torso, mint, 0, 0.385, -0.16, 0.117, 0.015, 0.006);
    box(torso, jade, 0, 0.286, -0.139, 0.109, 0.018, 0.009);
    box(torso, carbon, 0, 0.353, 0.132, 0.296, 0.324, 0.129, 0.054);
    box(torso, pearl, 0, 0.356, 0.18, 0.262, 0.291, 0.078, 0.038);
    box(torso, ink, 0, 0.389, 0.218, 0.188, 0.088, 0.016, 0.008);
    for (let i = 0; i < 4; i++)
      box(torso, i === 3 ? steel : mint, (i - 1.5) * 0.038, 0.388, 0.228, 0.024, 0.045, 0.008);
    for (const x of [-0.055, 0, 0.055]) box(torso, steel, x, 0.287, 0.221, 0.026, 0.043, 0.008);
    cyl(torso, ink, 0, 0.516, 0, 0.085, 0.127);
    cyl(torso, jade, 0, 0.521, 0, 0.087, 0.023);
    loft(
      head,
      pearl,
      [
        [-0.114, 0.077, 0.109, 0, 0.61],
        [-0.08, 0.137, 0.136],
        [0.018, 0.169, 0.161],
        [0.114, 0.155, 0.15],
        [0.155, 0.118, 0.104],
        [0.166, 0.084, 0.085],
      ],
      16,
      0.55,
    );
    badge(torso, 'robot', 0, 0.459, 0.222, 0.129, 0.042);
    badge(torso, 'serial', 0, 0.238, 0.222, 0.119, 0.041);
    for (const s of [-1, 1]) {
      box(torso, carbon, s * 0.136, 0.351, 0.184, 0.018, 0.181, 0.048);
      box(torso, orange, s * 0.134, 0.352, 0.21, 0.016, 0.047, 0.014);
      for (let k = 0; k < 4; k++) box(torso, steel, s * 0.101, 0.264 + k * 0.011, 0.219, 0.03, 0.005, 0.006);
      cyl(head, ink, s * 0.081, 0.095, 0.132, 0.022, 0.051, Z, 10);
      cyl(head, steel, s * 0.081, 0.095, 0.159, 0.011, 0.014, Z, 8);
    }
    box(head, carbon, 0, 0.024, -0.079, 0.36, 0.229, 0.213, 0.091);
    box(head, ink, 0, 0.029, -0.122, 0.324, 0.184, 0.145, 0.071);
    for (const s of [-1, 1]) {
      box(head, led, s * 0.071, 0.028, -0.196, 0.041, 0.087, 0.017, 0.008);
      cyl(head, carbon, s * 0.181, 0.028, 0.016, 0.079, 0.038, X, 18);
      cyl(head, jade, s * 0.203, 0.028, 0.016, 0.061, 0.014, X, 18);
      cyl(head, pearl, s * 0.212, 0.028, 0.016, 0.037, 0.009, X);
    }
    box(head, carbon, 0, 0.032, 0.156, 0.21, 0.091, 0.024, 0.011);
    box(head, mint, 0, 0.032, 0.169, 0.147, 0.022, 0.011);
    box(head, jade, 0, 0.165, 0.012, 0.076, 0.013, 0.166, 0.006);
  } else {
    // Tailored windbreaker, bound hem, contrasting zip and storm collar.
    loft(
      pelvis,
      jeans,
      [
        [-0.071, 0.12, 0.084, 0.016, 0.61],
        [-0.025, 0.17, 0.116, 0.012],
        [0.071, 0.16, 0.1],
      ],
      12,
      0.78,
    );
    loft(
      torso,
      coat,
      [
        [-0.016, 0.17, 0.117, 0, 0.5],
        [0.006, 0.182, 0.125, 0, 0.63],
        [0.026, 0.186, 0.13],
        [0.136, 0.156, 0.113, 0, 0.8],
        [0.233, 0.158, 0.123, -0.004],
        [0.336, 0.177, 0.129, -0.007],
        [0.427, 0.197, 0.111, 0, 0.9],
        [0.466, 0.181, 0.096],
        [0.508, 0.085, 0.082],
      ],
      16,
      0.78,
    );
    for (const [y0, z0, y1, z1] of [
      [0.012, -0.129, 0.138, -0.115],
      [0.138, -0.115, 0.334, -0.139],
      [0.334, -0.139, 0.485, -0.097],
    ])
      rod(torso, ink, [0, y0, z0], [0, y1, z1], 0.005, 5);
    if (!formal) box(torso, pearl, 0.064, 0.38, -0.124, 0.04, 0.011, 0.007);
    loft(torso, skin, [
      [0.49, 0.066, 0.068, 0, 0.69],
      [0.551, 0.059, 0.059, 0, 0.94],
      [0.612, 0.055, 0.058, -0.007, 0.55],
    ]);
    if (!formal)
      loft(
        torso,
        coat,
        [
          [0.456, 0.112, 0.099, 0, 0.5],
          [0.491, 0.089, 0.092],
          [0.548, 0.093, 0.091],
        ],
        12,
      );
    if (cut === 'hood' || !variant)
      loft(
        torso,
        coat,
        [
          [0.374, 0.07, 0.048, 0.121, 0.43],
          [0.445, 0.155, 0.084, 0.113, 0.65],
          [0.496, 0.163, 0.086, 0.089],
          [0.544, 0.102, 0.069, 0.064],
        ],
        12,
      );
    // Office clothing or technical layers for cycling.
    if (formal) {
      // Notched lapel and shirt at the open collar.
      loft(
        torso,
        0xeaeae7,
        [
          [0.306, 0.008, 0.006, -0.142],
          [0.374, 0.041, 0.01, -0.131],
          [0.464, 0.086, 0.018, -0.094],
          [0.503, 0.066, 0.014, -0.085],
        ],
        10,
        0.69,
      );
      for (const side of [-1, 1]) {
        const p = [side * 0.106, 0.46, -0.103];
        rod(torso, seam, [0, 0.304, -0.143], p, 0.015, 5);
        rod(torso, seam, p, [side * 0.069, 0.498, -0.085], 0.018, 5);
        rod(torso, seam, [side * 0.083, 0.073, -0.116], [side * 0.163, 0.126, -0.055], 0.007, 5);
      }
      if (variant === 6) rod(torso, 0x633a3d, [0, 0.489, -0.107], [0, 0.306, -0.142], 0.015, 5);
      for (let i = 0; i < 3; i++)
        cyl(torso, seam, 0, 0.12 + 0.072 * i, -0.118 - i * 0.008, 0.007, 0.012, Z, 7);
    } else {
      for (const side of [-1, 1]) {
        rod(torso, seam, [side * 0.13, 0.068, -0.094], [side * 0.088, 0.182, -0.104], 0.005, 5);
        if (cut === 'hood' || !variant)
          rod(torso, 0xc8c6bd, [side * 0.055, 0.5, -0.082], [side * 0.045, 0.34, -0.144], 0.0038, 5);
      }
      box(torso, 0xaea89e, 0, 0.427, -0.117, 0.01, 0.032, 0.008);
    }
    if (!ride && [1, 3, 5, 8].includes(variant)) {
      const scarf = variant === 8 ? 0xccad80 : variant === 1 ? 0xd2d2c8 : variant === 5 ? 0x524443 : 0x6f3433;
      loft(
        torso,
        scarf,
        [
          [0.414, 0.078, 0.112, -0.015, 0.73],
          [0.432, 0.127, 0.126, -0.009, 0.94],
          [0.453, 0.134, 0.128, -0.008, 0.81],
          [0.478, 0.128, 0.117, -0.009, 0.98],
          [0.488, 0.126, 0.121, -0.009, 0.84],
          [0.517, 0.118, 0.111, -0.011],
          [0.538, 0.082, 0.086, -0.018, 0.98],
        ],
        15,
        0.91,
        [0.035, 0.05, 0.13],
        [0.059, 0, 0],
      );
      if (variant !== 5) {
        const offset = variant === 1 ? -0.061 : 0.057;
        loft(
          torso,
          scarf,
          [
            [0.213, 0.032, 0.01, -0.143, 0.68],
            [0.233, 0.042, 0.013, -0.146],
            [0.31, 0.037, 0.014, -0.153],
            [0.385, 0.044, 0.019, -0.14],
            [0.45, 0.053, 0.021, -0.139],
          ],
          8,
          0.6,
          Y,
          [offset, 0, 0],
        );
        for (let i = 0; i < 6; i++)
          rod(
            torso,
            scarf,
            [offset + 0.011 * (i - 2.5), 0.217, -0.145],
            [offset + 0.012 * (i - 2.5), 0.186 + 0.01 * cos(i), -0.143],
            0.0035,
            4,
          );
      }
    }
    if (tote) {
      const x = 0.213;
      loft(
        torso,
        bag,
        [
          [-0.111, 0.048, 0.132, 0.067, 0.43],
          [-0.099, 0.066, 0.16, 0.065],
          [0.066, 0.063, 0.156, 0.059],
          [0.118, 0.046, 0.153, 0.063, 0.8],
          [0.125, 0.052, 0.153, 0.063],
        ],
        12,
        0.48,
        Y,
        [x, 0, 0],
      );
      rod(torso, bag, [0.18, 0.48, -0.016], [x, 0.099, -0.085], 0.013, 5);
      rod(torso, bag, [0.18, 0.48, -0.016], [x, 0.099, 0.2], 0.013, 5);
      box(torso, 0xb28f64, 0.284, 0.078, 0.079, 0.009, 0.023, 0.066);
    }
    if (hasPack) {
      loft(
        torso,
        bag,
        [
          [0.078, 0.114, 0.073, 0.178, 0.44],
          [0.106, 0.147, 0.092, 0.176, 0.71],
          [0.218, 0.151, 0.095, 0.176],
          [0.362, 0.138, 0.089, 0.169],
          [0.428, 0.121, 0.077, 0.148],
          [0.455, 0.083, 0.061, 0.135],
        ],
        12,
        0.57,
      );
      loft(
        torso,
        bag,
        [
          [0.109, 0.089, 0.021, 0.264, 0.56],
          [0.127, 0.121, 0.038, 0.267],
          [0.233, 0.124, 0.036, 0.272],
          [0.263, 0.108, 0.029, 0.268, 0.66],
        ],
        12,
        0.46,
      );
      box(torso, ink, 0, 0.245, 0.305, 0.202, 0.011, 0.008);
      box(torso, fog, 0.078, 0.233, 0.311, 0.009, 0.025, 0.006);
      badge(torso, 'bag', 0, 0.18, 0.314, 0.056, 0.039, 0, 0, 0xdbccaf);
      for (const s of [-1, 1]) {
        const p = s * 0.105;
        for (const [a, b] of [
          [
            [p, 0.15, -0.081],
            [p, 0.366, -0.128],
          ],
          [
            [p, 0.366, -0.128],
            [p, 0.484, -0.079],
          ],
          [
            [p, 0.484, -0.079],
            [p, 0.495, 0.073],
          ],
          [
            [p, 0.495, 0.073],
            [p, 0.412, 0.164],
          ],
        ])
          rod(torso, ink, a, b, 0.021, 6);
        box(torso, steel, p, 0.274, -0.132, 0.036, 0.047, 0.011);
        box(torso, ink, s * 0.133, 0.283, 0.201, 0.024, 0.029, 0.113);
        box(torso, ink, p, 0.311, 0.254, 0.02, 0.083, 0.009);
        box(torso, fog, p, 0.302, 0.26, 0.021, 0.013, 0.01);
      }
      box(torso, pearl, 0, 0.366, 0.261, 0.156, 0.009, 0.006);
    }
    if (hasPack) {
      // Bound lower pocket, loop and webbing on the pack.
      for (const side of [-1, 1]) {
        rod(torso, ink, [side * 0.124, 0.114, 0.25], [side * 0.124, 0.227, 0.25], 0.009, 6);
        rod(torso, carbon, [side * 0.04, 0.432, 0.145], [side * 0.021, 0.469, 0.166], 0.009, 6);
        rod(torso, seam, [side * 0.103, 0.27, 0.253], [side * 0.09, 0.393, 0.238], 0.007, 5);
        box(torso, ink, side * 0.105, 0.132, 0.297, 0.036, 0.053, 0.014);
        box(torso, steel, side * 0.105, 0.134, 0.306, 0.024, 0.013, 0.005);
      }
      rod(torso, carbon, [-0.021, 0.469, 0.166], [0.021, 0.469, 0.166], 0.009, 6);
      box(torso, carbon, 0, 0.118, 0.301, 0.165, 0.012, 0.005);
    }
    // Jaw, cheekbones, brow, hairline, ears and nose.
    loft(
      head,
      skin,
      [
        [-0.089, 0.025, 0.025, -0.071, 0.69],
        [-0.081, 0.037, 0.043, -0.057, 0.85],
        [-0.066, 0.051, 0.06, -0.041, 0.95],
        [-0.056, 0.057, 0.066, -0.04, 0.98],
        [-0.051, 0.059, 0.07, -0.039],
        [-0.046, 0.062, 0.075, -0.034],
        [-0.037, 0.066, 0.079, -0.031, 0.95],
        [-0.026, 0.07, 0.088, -0.022, 0.95],
        [-0.017, 0.074, 0.092, -0.019, 0.99],
        [-0.009, 0.076, 0.094, -0.016],
        [0, 0.077, 0.094, -0.015, 0.99],
        [0.008, 0.077, 0.094, -0.014, 0.98],
        [0.016, 0.077, 0.093, -0.014, 0.98],
        [0.024, 0.078, 0.096, -0.014],
        [0.052, 0.081, 0.098, -0.01],
        [0.095, 0.078, 0.09, -0.007],
        [0.13, 0.051, 0.067],
      ],
      40,
      0.865,
    );
    loft(
      head,
      hair,
      [
        [-0.058, 0.059, 0.045, 0.04, 0.48],
        [0.01, 0.087, 0.081, 0.013],
        [0.065, 0.092, 0.106, -0.009],
        [0.1, 0.087, 0.102, -0.012],
        [0.126, 0.073, 0.087, -0.007],
        [0.141, 0.056, 0.068, -0.003],
        [0.151, 0.031, 0.039, 0.004],
        [0.155, 0.009, 0.012, 0.004],
      ],
      24,
    );
    for (const s of [-1, 1]) {
      if (!ride && cut !== 'cap') {
        // Tapered sideburn, swept hairline and fringe.
        loft(
          head,
          hair,
          [
            [0.001, 0.009, 0.021, -0.029, 0.61],
            [0.054, 0.015, 0.047, -0.037],
            [0.095, 0.014, 0.041, -0.036],
          ],
          7,
          1,
          Y,
          [s * 0.073, 0, 0],
        );
        if (cut !== 'bun')
          loft(
            head,
            hair,
            [
              [s === 1 ? 0.031 : 0.044, 0.007, 0.009, -0.093, 0.67, s * 0.047],
              [0.064, 0.037, 0.024, -0.093, 1, s * 0.042],
              [0.1, 0.041, 0.039, -0.075, 0.89, s * 0.029],
              [0.132, 0.024, 0.038, -0.037, 1, s * 0.019],
            ],
            8,
          );
      }
      loft(
        head,
        skin,
        [
          [-0.034, 0.004, 0.006, 0, 0.69],
          [-0.025, 0.009, 0.012, -0.002],
          [-0.009, 0.012, 0.016, -0.001, 0.83],
          [0.007, 0.012, 0.016, 0.002, 0.98],
          [0.018, 0.008, 0.013, 0.005],
          [0.021, 0.004, 0.008, 0.006],
        ],
        8,
        1,
        Y,
        [s * 0.08, 0, -0.006],
      );
    }
    if (!ride && (cut === 'bob' || cut === 'short' || cut === 'bun' || cut === 'hood')) {
      // Asymmetric locks taper along the crown and the temples.
      for (const side of [-1, 1]) {
        const parted = cut === 'bob' || cut === 'bun';
        const edge = side < 0 ? 0.047 : 0.031;
        for (let i = 0; i < 4; i++) {
          const a = side * (0.018 + i * 0.012);
          const h = (parted ? 0.048 : 0.039) + 0.013 * sin(i * 3.49 + variant) - i * i * 0.0009;
          loft(
            head,
            hair,
            [
              [h, 0.001, 0.002, -0.112 + 0.002 * i * i, 0.75, a + 0.01 * side],
              [h + 0.021, 0.005, 0.007, -0.113 + 0.002 * i * i, 1, a + 0.009 * side],
              [0.082, 0.012, 0.015, -0.104 + 0.001 * i * i, 1.4, a],
              [0.115, 0.011, 0.011, -0.088 + 0.001 * i * i, 1.2, a - 0.01 * side],
              [0.142, 0.003, 0.004, -0.057, 1, a * 0.42],
            ],
            5,
          );
        }
        loft(
          head,
          hair,
          [
            [
              parted ? -0.024 : edge,
              0.004,
              0.009,
              parted ? -0.066 : -0.101,
              0.66,
              side * (parted ? 0.066 : 0.034),
            ],
            [0.048, 0.012, 0.014, -0.091, 1, side * 0.059],
            [0.087, 0.031, 0.027, -0.089, 1.14, side * 0.041],
            [0.118, 0.036, 0.027, -0.071, 1.04, side * 0.033],
            [0.137, 0.024, 0.015, -0.052, 0.96, side * 0.012],
          ],
          8,
        );
      }
    }
    if (!ride && (variant === 6 || variant === 9)) {
      for (const side of [-1, 1]) {
        rig.ring(head, carbon, 0.035 * side, 0.008, -0.109, 0.022, 0.00125, [0, -side * 0.27, 0], 20);
        rod(head, carbon, [0.056 * side, 0.01, -0.104], [0.081 * side, 0.006, -0.016], 0.0028, 5);
      }
      rod(head, ink, [-0.014, 0.008, -0.114], [0.014, 0.008, -0.114], 0.002, 5);
    }
    if (ride) {
      loft(head, ink, [
        [0.037, 0.098, 0.12],
        [0.062, 0.106, 0.137],
        [0.109, 0.098, 0.112],
      ]);
      loft(
        head,
        pearl,
        [
          [0.054, 0.107, 0.142, 0, 0.6],
          [0.077, 0.113, 0.147, 0.004],
          [0.131, 0.1, 0.138, 0.015],
          [0.164, 0.071, 0.092],
          [0.18, 0.024, 0.03],
        ],
        16,
      );
      for (const s of [-1, 1]) {
        rod(head, ink, [s * 0.093, 0.056, -0.044], [s * 0.052, -0.079, -0.042], 0.006, 5);
        rod(head, ink, [s * 0.089, 0.055, 0.062], [s * 0.052, -0.079, -0.042], 0.005, 5);
        for (const x of [0.037, 0.072])
          loft(
            head,
            ink,
            [
              [0.134, 0.015, 0.065, 0],
              [0.17 - (x - 0.033) * 0.51, 0.01, 0.054, 0.002],
            ],
            8,
            1,
            Y,
            [s * x, 0, 0],
          );
      }
      badge(head, 'red', 0, 0.09, 0.155, 0.071, 0.016);
    } else if (cut === 'cap') {
      loft(
        head,
        ink,
        [
          [0.04, 0.097, 0.122, -0.009, 0.6],
          [0.053, 0.099, 0.123, -0.009],
          [0.105, 0.096, 0.11, -0.011],
          [0.144, 0.071, 0.081],
          [0.163, 0.032, 0.042],
        ],
        16,
      );
      loft(
        head,
        ink,
        [
          [0.041, 0.088, 0.052, -0.138, 0.53],
          [0.049, 0.09, 0.054, -0.138],
        ],
        12,
        0.81,
      );
      box(head, bag, 0, 0.084, -0.127, 0.038, 0.019, 0.01);
      box(head, steel, 0, 0.06, 0.114, 0.049, 0.012, 0.005);
    } else if (cut === 'bun') {
      pill(head, hair, 0, 0.078, 0.102, 0.105, 0.098, 0.091);
      if (variant === 7)
        loft(
          head,
          hair,
          [
            [-0.146, 0.037, 0.022, 0.154, 0.72],
            [-0.07, 0.035, 0.034, 0.153],
            [0.01, 0.034, 0.035, 0.143],
            [0.075, 0.023, 0.023, 0.122],
          ],
          9,
        );
    } else if (cut === 'bob') {
      loft(head, hair, [
        [-0.158, 0.103, 0.05, 0.066, 0.63],
        [-0.13, 0.12, 0.064, 0.05, 0.87],
        [-0.061, 0.11, 0.061, 0.04, 0.71],
        [0.042, 0.099, 0.084, 0.021],
        [0.099, 0.079, 0.061, 0.029],
      ]);
      for (const s of [-1, 1])
        loft(
          head,
          hair,
          [
            [-0.136, 0.014, 0.033, -0.03, 0.8],
            [-0.109, 0.024, 0.052, -0.016, 0.94],
            [-0.013, 0.019, 0.056, -0.021, 0.87],
            [0.057, 0.021, 0.062],
            [0.088, 0.015, 0.034, 0, 1, -s * 0.009],
            [0.121, 0.006, 0.018, 0, 1, -s * 0.029],
          ],
          8,
          1,
          Y,
          [s * 0.084, 0, -0.016],
        );
    }
  }
  for (const s of [-1, 1]) {
    const thigh = joint(pelvis, s * (ride ? 0.131 : robot ? 0.099 : 0.089), 0, 0),
      calf = joint(thigh, 0, -0.418, 0),
      foot = joint(calf, 0, -0.399, 0),
      arm = joint(torso, s * (robot ? 0.239 : 0.18), 0.435, 0),
      elbow = joint(arm, 0, -0.299, 0),
      hand = joint(elbow, 0, -0.284, 0);
    legs.push({ s, thigh, calf, foot });
    arms.push({ s, arm, elbow, hand });
    if (robot) {
      cyl(thigh, ink, 0, -0.01, 0, 0.086, 0.171, X);
      box(thigh, pearl, 0, -0.201, 0, 0.15, 0.315, 0.169, 0.064);
      box(thigh, steel, 0, -0.2, 0.081, 0.068, 0.252, 0.026, 0.012);
      box(thigh, jade, 0, -0.289, 0, 0.154, 0.037, 0.172, 0.007);
      box(thigh, ink, 0, -0.339, 0, 0.116, 0.124, 0.12, 0.042);
      cyl(calf, ink, 0, 0, 0, 0.077, 0.148, X);
      cyl(calf, steel, s * 0.074, 0, 0, 0.059, 0.018, X);
      cyl(calf, mint, s * 0.085, 0, 0, 0.032, 0.008, X);
      box(calf, pearl, 0, -0.185, -0.009, 0.128, 0.298, 0.152, 0.048);
      box(calf, carbon, 0, -0.198, 0.057, 0.073, 0.203, 0.043, 0.021);
      box(calf, ink, 0, -0.347, 0, 0.111, 0.132, 0.125, 0.047);
      cyl(arm, ink, 0, 0, 0, 0.089, 0.141, X);
      cyl(arm, jade, s * 0.07, 0, 0, 0.073, 0.017, X);
      cyl(arm, pearl, s * 0.079, 0, 0, 0.053, 0.013, X);
      box(arm, pearl, 0, -0.143, 0, 0.12, 0.197, 0.137, 0.052);
      box(arm, ink, 0, -0.242, 0, 0.091, 0.125, 0.109, 0.032);
      cyl(elbow, carbon, 0, 0, 0, 0.06, 0.126, X);
      cyl(elbow, steel, s * 0.064, 0, 0, 0.039, 0.01, X);
      box(elbow, pearl, 0, -0.143, 0, 0.112, 0.218, 0.131, 0.049);
      box(elbow, jade, 0, -0.194, 0, 0.114, 0.025, 0.133, 0.005);
      cyl(elbow, ink, 0, -0.248, 0, 0.042, 0.077);
      box(hand, carbon, 0, -0.035, 0, 0.087, 0.113, 0.123, 0.034);
      box(hand, ink, -s * 0.041, -0.034, -0.052, 0.045, 0.084, 0.044, 0.021);
      for (const z of [-0.035, 0, 0.035]) box(hand, steel, 0, -0.085, z, 0.073, 0.053, 0.029, 0.014);
    } else {
      // A contiguous garment bends over the knee and the elbow. Blend on either
      // side of each joint, keeping the ankle rigidly attached to the lower leg.
      const knee = (y) =>
        y < -0.25
          ? [calf, T.MathUtils.smoothstep(-y, 0.334, 0.497)]
          : [pelvis, 0.67 * T.MathUtils.smoothstep(y, -0.119, 0.021)];
      const sleeveBlend = (y) =>
        y < -0.18
          ? [elbow, T.MathUtils.smoothstep(-y, 0.222, 0.375)]
          : [torso, 0.47 * T.MathUtils.smoothstep(y, -0.081, 0.059)];
      loft(
        thigh,
        jeans,
        [
          [-0.796, wide ? 0.075 : 0.055, wide ? 0.081 : 0.06, 0, 0.62],
          [-0.783, wide ? 0.078 : 0.061, wide ? 0.085 : 0.068, 0, 0.93],
          [-0.763, wide ? 0.076 : 0.057, wide ? 0.084 : 0.067, 0.001, 0.86],
          [-0.749, wide ? 0.074 : 0.06, wide ? 0.081 : 0.071, 0.002, 1],
          [-0.731, wide ? 0.076 : 0.059, wide ? 0.082 : 0.069, 0.001, 0.81],
          [-0.698, wide ? 0.078 : 0.062, wide ? 0.084 : 0.07, 0.004],
          [-0.585, wide ? 0.077 : 0.068, 0.078, 0.011],
          [-0.531, 0.072, 0.079, 0.01],
          [-0.472, 0.067, 0.074, 0.004, 0.8],
          [-0.441, 0.068, 0.077, -0.002, 0.91],
          [-0.418, 0.069, 0.079, -0.003],
          [-0.399, 0.069, 0.078, -0.003, 0.89],
          [-0.373, 0.07, 0.077, -0.003, 0.81],
          [-0.263, 0.074, 0.089, -0.004],
          [-0.165, 0.082, 0.099, 0.005],
          [-0.097, 0.086, 0.104, 0.006],
          [-0.045, 0.087, 0.105, 0.009, 0.84],
          [0.053, 0.074, 0.08, 0.004, 0.73],
        ],
        12,
        0.97,
        Y,
        [0, 0, 0],
        knee,
      );
      const jacket = [0, 2, 4, 9].includes(variant);
      const cuff = jacket ? 0.048 : 0.043;
      loft(
        arm,
        coat,
        [
          [-0.565, cuff - 0.005, 0.045, 0, 0.58],
          [-0.552, cuff, 0.049, 0, 0.89],
          [-0.533, cuff + 0.005, 0.054, 0.001, 0.95],
          [-0.518, cuff + 0.004, 0.051, 0, 0.8],
          [-0.498, cuff + 0.009, 0.061, 0.003],
          [-0.465, cuff + 0.008, 0.058, 0.001, 0.83],
          [-0.406, cuff + 0.009, 0.062, 0],
          [-0.363, 0.055, 0.066, -0.002, 0.87],
          [-0.322, 0.057, 0.064, 0.001, 0.82],
          [-0.299, 0.059, 0.067, 0.001, 0.92],
          [-0.27, 0.06, 0.067, 0, 0.84],
          [-0.245, 0.058, 0.066, 0, 0.73],
          [-0.222, 0.06, 0.069, -0.004],
          [-0.145, 0.061, 0.072, -0.005],
          [-0.077, 0.064, 0.075, 0],
          [-0.028, 0.068, 0.076],
          [0, 0.068, 0.076, 0, 0.97, -s * 0.006],
          [0.025, 0.055, 0.065, 0, 1, -s * 0.013],
          [0.04, 0.03, 0.034, 0, 0.98, -s * 0.025],
          [0.044, 0.012, 0.019, 0, 0.98, -s * 0.033],
        ],
        12,
        0.96,
        Y,
        [0, 0, 0],
        sleeveBlend,
      );
      cyl(elbow, jeans, 0, -0.241, 0, 0.046, 0.035, Y, 10);
      loft(
        hand,
        ride ? carbon : skin,
        [
          [-0.102, 0.013, 0.028, -0.015, 0.76],
          [-0.078, 0.019, 0.036, -0.009],
          [-0.049, 0.024, 0.04, -0.003],
          [-0.009, 0.026, 0.038],
          [0.026, 0.026, 0.034],
          [0.05, 0.032, 0.037],
        ],
        8,
      );
      rod(hand, ride ? ink : skin, [s * -0.009, -0.025, -0.033], [s * -0.025, -0.075, -0.047], 0.012, 6);
      if (s === 1 && [1, 4, 6, 9].includes(variant)) {
        cyl(elbow, 0x302d2b, 0, -0.271, 0, 0.038, 0.024, Y, 10);
        cyl(elbow, steel, 0.037, -0.271, 0, 0.02, 0.01, X, 12);
        cyl(elbow, ink, 0.043, -0.271, 0, 0.017, 0.004, X, 12);
      }
      if (phone && s === -1) {
        box(hand, 0x20242a, 0, -0.083, -0.048, 0.072, 0.145, 0.012, 0.005, [-0.38, 0, 0]);
        box(hand, 0x81949c, 0, -0.083, -0.054, 0.061, 0.128, 0.004, 0, [-0.38, 0, 0]);
      }
      if (!ride)
        for (let k = -1; k <= 2; k++) {
          const z = k * 0.016 - 0.024;
          rod(
            hand,
            skin,
            [-s * 0.003, -0.075, z + 0.018],
            [-s * 0.018, -0.141 + 0.006 * Math.abs(k - 0.5) + 0.007 * (k === 2), z + 0.009],
            0.0085,
            5,
          );
        }
      loft(
        foot,
        pearl,
        [
          [-0.091, 0.054, 0.134, -0.054, 0.63],
          [-0.079, 0.058, 0.141, -0.054],
          [-0.064, 0.057, 0.142, -0.054],
        ],
        12,
        0.64,
      );
      loft(
        foot,
        variant % 2 && variant !== 7 ? 0xe2e1d9 : ink,
        [
          [-0.065, 0.057, 0.14, -0.054],
          [-0.031, 0.054, 0.127, -0.042],
          [0.016, 0.054, 0.075, 0.001],
          [0.052, 0.049, 0.061, 0.004],
        ],
        12,
        0.69,
      );
      for (let i = 0; i < 3; i++)
        rod(
          foot,
          variant % 2 ? fog : steel,
          [-0.026, -0.023 + i * 0.01, -0.119 + i * 0.012],
          [0.026, -0.023 + i * 0.01, -0.119 + i * 0.012],
          0.003,
          4,
        );
      // Heel counter, outsole, quarter seam and elastic laces.
      const leather = formal && variant !== 8;
      const trim = leather ? 0x57453d : variant % 2 ? 0xbfbfb7 : 0x62686c;
      loft(
        foot,
        leather ? 0x312927 : 0x969995,
        [
          [-0.091, 0.052, 0.129, -0.054, 0.66],
          [-0.087, 0.056, 0.136, -0.054, 1],
        ],
        12,
        0.64,
      );
      for (const side of [-1, 1]) {
        rod(foot, trim, [side * 0.054, -0.055, -0.077], [side * 0.052, -0.012, -0.019], 0.005, 4);
        rod(foot, trim, [side * 0.052, -0.012, -0.019], [side * 0.044, -0.029, 0.052], 0.005, 4);
      }
      box(foot, trim, 0, -0.032, 0.081, 0.057, 0.02, 0.011);
      box(foot, pearl, 0, -0.014, -0.113, 0.061, 0.008, 0.051, 0, [-0.57, 0, 0]);
      continue;
    }
    box(foot, carbon, 0, -0.068, -0.044, 0.154, 0.046, 0.274, 0.021);
    box(foot, pearl, 0, -0.021, -0.043, 0.15, 0.108, 0.265, 0.049);
    box(foot, mint, 0, -0.024, 0.081, 0.105, 0.031, 0.022, 0.011);
  }
  if (!robot && longCoat) {
    // A single coat wraps both legs. Each lower vertex follows its nearest
    // thigh, leaving the waistband attached to the pelvis through the stride.
    const hem = variant === 3 ? -0.286 : variant === 7 ? -0.153 : -0.214;
    loft(
      pelvis,
      coat,
      [
        [hem, 0.214, 0.161, 0.014, 0.53],
        [hem + 0.01, 0.217, 0.164, 0.014, 0.81],
        [hem * 0.75, 0.209, 0.157, 0.011],
        [hem * 0.34, 0.2, 0.145, 0.009, 0.93],
        [-0.006, 0.185, 0.131, 0.002, 0.85],
        [0.028, 0.181, 0.122, 0, 0.82],
      ],
      16,
      0.64,
      Y,
      [0, 0, 0],
      (y, x) => [
        legs[x > 0 ? 1 : 0].thigh,
        T.MathUtils.smoothstep(-y, -0.007, -hem * 0.31) * (0.89 + 0.11 * Math.min(1, Math.abs(x) / 0.105)),
      ],
    );
  }
  // Keep the stride distance in world metres even for taller and shorter rigs.
  const size = robot || ride ? 1 : [1.031, 0.978, 1.044, 0.962, 0.983, 1.017, 1.061, 0.988, 0.932, 1.052][variant];
  const frame = [1.05, 0.896, 0.983, 0.901, 1.078, 0.963, 1.035, 0.892, 0.946, 0.972][variant];
  const veteran = !ride && !robot && (variant === 4 || variant === 8);
  let phase = variant * 0.381966,
    previousDistance = 0;
  return finish((t, speed, d, turn = 0) => {
    if (!robot && !ride) {
      base.scale.set(frame, size, 0.68 + 0.32 * frame);
    }
    const effort = Math.min(1, Math.abs(speed) / 1.15);
    const still = (1 - effort) * sin(t * 2.74 + variant);
    // The half-stride sets both stance travel and cadence. People of
    // different builds walk out of phase even when moving at the same speed.
    const stride = robot || ride ? 0.34 : 0.31 + 0.024 * cos(variant * 5.2) - (veteran ? 0.031 : 0);
    phase += (d - previousDistance) / (4 * stride * base.scale.z * Math.max(0.01, effort));
    previousDistance = d;
    const brisk = T.MathUtils.clamp((Math.abs(speed) - 1.66) / 1.04, 0, 1);
    const a = tau * phase;
    const pedalAngle = ride ? drive(d) : 0;
    base.rotation.z = ride ? Math.atan(T.MathUtils.clamp((turn * speed) / 9.81, -0.41, 0.41)) : 0;
    const stance = stride * effort * (2 * (phase * 2 - Math.floor(phase * 2)) - 1);
    pelvis.position.y = ride
      ? 0.953
      : 0.091 + Math.sqrt(0.817 ** 2 - stance ** 2) - 0.004 - 0.007 * effort + 0.002 * still;
    if (!ride && !robot) {
      // Smooth vertical weight transfer. Stay inside the IK reach envelope
      // at heel strike and let the knee flex under load at mid-stance.
      const limit = Math.sqrt(0.817 ** 2 - (stride * effort) ** 2);
      pelvis.position.y = 0.091 + limit + (0.812 - limit) * sin(a) ** 2 - 0.007 + 0.002 * still;
    }
    pelvis.position.z = ride ? 0.193 : 0;
    pelvis.position.x = ride ? 0 : (robot ? 0.023 : 0.019) * effort * sin(a);
    torso.rotation.x = ride ? -0.427 : -effort * (0.059 + 0.08 * brisk + 0.016 * sin(2 * a)) + 0.009 * still;
    torso.rotation.y = ride ? 0 : 0.081 * effort * cos(a);
    torso.rotation.z = ride ? 0.043 * effort * sin(pedalAngle) : 0.029 * effort * sin(a);
    head.rotation.x = ride ? 0.37 : 0.017 * effort * cos(2 * a) + 0.011 * still;
    head.rotation.y =
      (robot ? 0.22 * sin(1.27 * t) : 0.082 * sin(1.46 * t + variant) - torso.rotation.y) +
      T.MathUtils.clamp(turn * 0.16, -0.29, 0.29);
    head.rotation.z = -0.7 * torso.rotation.z;
    if (!robot && !ride) {
      const glance = Math.pow(Math.max(0, sin(t * 0.87 + variant * 5.3)), 8);
      const stoop = (hasPack ? 0.049 : phone ? 0.077 : veteran ? 0.059 : 0.016) * (0.85 + 0.15 * effort);
      torso.rotation.x -= stoop;
      const previousYaw = torso.rotation.y;
      torso.rotation.y = -0.082 * effort * cos(a - 0.19);
      const checkPhone = T.MathUtils.smoothstep(sin(t * 0.81 + 0.89 * variant), -0.92, -0.18);
      head.rotation.x += phone ? -0.32 * checkPhone + 0.12 * glance : stoop + 0.024 * sin(t * 1.78 + variant);
      // Keep the gaze level during weight transfer, with infrequent side glances.
      head.rotation.z += 0.016 * sin(1.21 * t + variant) - 0.024 * glance;
      torso.rotation.z += 0.012 * effort * sin(a - 0.78) - (tote ? 0.022 : 0);
      head.rotation.y +=
        (phone ? -0.12 : 0.23 * glance * (variant % 2 ? 1 : -1)) + previousYaw - torso.rotation.y;
      head.rotation.y += 0.114 * sin(t * 0.754 + variant * 8.5) * sin(t * 0.72 + variant);
      torso.rotation.y += 0.021 * sin(t * 0.84 + variant) + 0.016 * effort * sin(a + 0.42);
      torso.rotation.z += 0.009 * cos(t * 1.737 + variant);
    }
    for (const { s, arm, elbow, hand } of arms) {
      if (ride) {
        // Invert trunk tilt into the shoulder frame. Wrist-to-palm offset keeps
        // the centre of each glove on its bar through the entire crank cycle.
        const tx = torso.rotation.x,
          tz = torso.rotation.z,
          grip = 0.55;
        const x = s * 0.231,
          y = 1.045 + 0.054 * cos(grip) - pelvis.position.y,
          z = -0.456 + 0.054 * sin(grip) - pelvis.position.z;
        const up = y * cos(tx) + z * sin(tx);
        arm.position.x = x * cos(tz) + up * sin(tz);
        hand.rotation.x =
          reach(arm, elbow, up * cos(tz) - x * sin(tz) - 0.435, z * cos(tx) - y * sin(tx), 0.299, 0.284, -1) +
          grip -
          tx;
        hand.rotation.y = -tz * sin(grip - tx);
        hand.rotation.z = -tz * cos(grip - tx);
      } else {
        arm.rotation.x =
          -(0.41 + 0.118 * brisk) * s * effort * cos(a - 0.13) - 0.114 - 0.021 * still - 0.113 * brisk;
        arm.rotation.z = s * (robot ? 0.102 : 0.071);
        elbow.rotation.x = 0.238 + 0.143 * effort - 0.113 * effort * s * cos(a) + 0.651 * brisk;
        hand.rotation.z = -0.054 * s;
        if (!robot) {
          arm.rotation.x *= 0.64 + 0.11 * cos(variant * 8) - (veteran ? 0.12 : 0);
          arm.rotation.x += 0.08 * (hasPack ? 1 : 0.35);
          arm.rotation.y = -s * (0.14 + 0.06 * sin(a - 0.23));
          arm.rotation.z += s * (0.017 * effort * sin(a - 0.08) - 0.019);
          hand.rotation.y = s * (0.065 + 0.09 * effort * cos(a - 0.32));
          elbow.rotation.x += 0.031 * sin(t * 1.8 + variant) - 0.055;
          hand.rotation.x = 0.061 * sin(a - 0.28) * effort - 0.063;
          if (tote && s === 1) {
            arm.rotation.x *= 0.35;
            arm.rotation.z = 0.186 + 0.018 * sin(a - 0.11);
          } else if (phone && s === -1) {
            arm.rotation.x = 0.378 + 0.017 * cos(a);
            arm.rotation.z = -0.078;
            elbow.rotation.x = 1.955 + 0.019 * sin(a);
            elbow.rotation.z = 0.526;
            hand.rotation.x = 0.327;
          }
        }
      }
    }
    for (const { s, thigh, calf, foot } of legs) {
      // Ground contact covers half the cycle at constant road speed.
      // On the return stroke the toe rolls down before the heel comes forward.
      const step = phase + (s === 1 ? 0 : 0.5),
        u = (step - Math.floor(step)) * 2;
      const swing = Math.max(0, u - 1),
        lift = sin(pi * swing);
      // Roll through heel strike and toe-off about the actual sole, lifting
      // the ankle by the contact arc rather than tipping the shoe into asphalt.
      const roll = robot || ride ? 0 : effort * (u < 1
        ? 0.127 * (1 - T.MathUtils.smoothstep(u, 0, 0.17)) - 0.19 * T.MathUtils.smoothstep(u, 0.79, 1)
        : -0.19 + 0.317 * T.MathUtils.smoothstep(swing, 0.19, 0.9));
      const contact = 0.091 * cos(roll) + (roll > 0 ? 0.082 : -0.188) * sin(roll);
      const y = ride
        ? 0.404 + s * 0.155 * cos(pedalAngle)
        : contact + effort * lift * ((robot ? 0.112 : 0.058) + 0.071 * brisk + 0.026 * cos(pi * swing));
      const z = ride
        ? 0.093 + s * 0.155 * sin(pedalAngle)
        : stride * effort * (u < 1 ? 2 * u - 1 : cos(pi * swing));
      const drop = pelvis.position.y - y;
      const side = Math.atan2(-pelvis.position.x, drop);
      thigh.rotation.order = 'ZXY';
      thigh.rotation.z = side;
      foot.rotation.z = -side;
      foot.rotation.x = reach(
        thigh,
        calf,
        -Math.hypot(drop, pelvis.position.x),
        z - pelvis.position.z,
        0.418,
        0.399,
      );
      if (!ride) {
        foot.rotation.x += roll + effort * lift * (robot ? -0.17 - 0.34 * cos(pi * swing) : -0.071 - 0.145 * cos(pi * swing));
        if (!robot) foot.rotation.y = -s * (0.055 + 0.038 * sin(variant)) * (1 - 0.47 * lift);
      }
    }
  });
}

function traffic(rig, bus, variant) {
  const { base, joint, box, cyl, rod, part, loft, badge, finish } = rig;
  const wheels = [];
  const tire = bus ? 0.487 : 0.327,
    halfWidth = bus ? 1.25 : 0.92;
  const running = new T.Color(0xe3f4ff).multiplyScalar(2.15);
  const stop = new T.Color(0xff2b21).multiplyScalar(1.9);
  const glass = 0x375366,
    glass2 = 0x456579,
    light = 0xfff3bc;
  box(base, ink, 0, bus ? 0.48 : 0.312, 0, halfWidth * 1.8, bus ? 0.36 : 0.301, bus ? 10.27 : 4.11, 0.093);
  for (const s of [-1, 1])
    for (const z of bus ? [-3.229, 3.017] : [-1.447, 1.411]) {
      const wheel = joint(base, s * (halfWidth - 0.096), tire, z);
      wheels.push(wheel);
      cyl(wheel, 0x202329, 0, 0, 0, tire, 0.219, X, 32);
      if (!bus) {
        const disk = unique('alloy', () => {
          const g = new T.CircleGeometry(0.228, 24),
            uv = g.attributes.uv;
          for (let i = 0; i < uv.count; i++)
            uv.setXY(i, (1536 + 256 * uv.getX(i)) / 2048, 1 - (80 + 256 * (1 - uv.getY(i))) / 1024);
          g.userData.decal = true;
          return g;
        });
        part(wheel, 0xffffff, disk, s * 0.123, 0, 0, 1.07, 1.07, 1, [0, s * half, 0]);
        rig.ring(wheel, 0x303339, s * 0.111, 0, 0, 0.285, 0.014, [0, half, 0], 20);
        rig.ring(wheel, 0x121922, s * 0.11, 0, 0, 0.31, 0.012, [0, half, 0], 20);
        continue;
      }
      cyl(wheel, steel, s * 0.11, 0, 0, tire * 0.661, 0.026, X, 16);
      cyl(wheel, 0x9c9fa0, s * 0.122, 0, 0, tire * 0.582, 0.03, X, 18);
      cyl(wheel, 0x585b60, s * 0.127, 0, 0, tire * 0.5, 0.03, X, 16);
      cyl(wheel, 0xc0beb5, s * 0.134, 0, 0, tire * 0.452, 0.027, X, 18);
      cyl(wheel, carbon, s * 0.145, 0, 0, tire * 0.226, 0.022, X, 14);
      for (let i = 0; i < 10; i++) {
        const a = (i * tau) / 10;
        cyl(
          wheel,
          carbon,
          s * 0.147,
          tire * 0.357 * cos(a),
          tire * 0.357 * sin(a),
          tire * 0.056,
          0.012,
          X,
          6,
        );
      }
    }
  if (bus) {
    const paint = variant === 0 ? 0x217bed : 0x63b548;
    // Long painted side panels reflect the sky at the shoulder and darken
    // toward the road. Low floor skirting has longitudinal access seams.
    const cove = new T.Color(paint).multiplyScalar(0.57);
    const highlight = new T.Color(paint).lerp(new T.Color(0xd9edff), 0.24);
    for (const side of [-1, 1]) {
      for (const [height, width, tone] of [
        [0.426, 0.09, cove],
        [0.49, 0.009, highlight],
        [1.29, 0.018, highlight],
        [1.398, 0.031, cove],
        [2.798, 0.014, highlight],
      ]) {
        box(base, tone, 1.245 * side, height, 0, 0.007, width, 10.14);
      }
      for (const z of [-4.78, -2.34, 1.85, 4.27]) {
        box(base, ink, side * 1.237, 1.089, z, 0.011, 0.059, 0.195);
        box(base, fog, side * 1.244, 1.091, z, 0.011, 0.021, 0.155);
      }
      for (const z of [-3.229, 3.017]) {
        rig.ring(base, 0x292d31, 1.264 * side, tire, z, 0.421, 0.009, [0, half, 0], 28);
        rig.ring(base, 0x3b4247, 1.265 * side, tire, z, 0.357, 0.007, [0, half, 0], 28);
      }
      // Angled running light traces the bumper corner.
      rod(base, running, [side * 0.736, 0.768, -5.422], [side * 1.128, 0.768, -5.422], 0.014, 6);
      rod(base, running, [side * 1.128, 0.768, -5.422], [side * 1.157, 0.963, -5.407], 0.013, 6);
    }

    box(base, paint, 0, 1.658, 0, 2.456, 2.636, 10.697, 0.193);
    box(base, paint, 0, 2.926, 0, 2.479, 0.233, 10.591, 0.089);
    for (const s of [-1, 1]) {
      box(base, pearl, s * 1.237, 2.849, 0, 0.018, 0.083, 10.187);
      box(base, paint, s * 1.239, 2.849, 1.451, 0.021, 0.088, 1.088);
      badge(base, 'electric', s * 1.252, 2.873, -2.937, 1.962, 0.239, s * half);
      for (let i = 0; i < 5; i++) box(base, carbon, s * 1.241, 2.955, -0.927 + 0.663 * i, 0.018, 0.09, 0.351);
      for (const z of [-3.229, 3.017]) {
        cyl(base, 0x141923, s * 1.229, 0.494, z, 0.528, 0.034, X, 26);
        for (let k = 0; k < 14; k++) {
          const p = (i) => [s * 1.243, 0.497 + 0.544 * sin((pi * i) / 14), z + 0.544 * cos((pi * i) / 14)];
          rod(base, carbon, p(k), p(k + 1), 0.019, 4);
        }
      }
    }
    badge(base, 'artbus', -1.259, 1.087, -0.089, 4.847, 0.765, -half);
    badge(base, 'artbus', 1.264, 1.096, -1.428, 2.553, 0.508, half);

    // Tucked roof pack, low floor doors and amber marker lights.
    for (const s of [-1, 1]) {
      box(base, 0x1d3445, s * 1.237, 0.47, 0, 0.015, 0.026, 10.2);
      box(base, 0xebf0ed, s * 1.242, 1.346, 0, 0.01, 0.038, 10.19);
      box(base, 0x38546c, s * 1.243, 1.37, 0, 0.01, 0.018, 10.21);
      box(base, 0x16345c, s * 1.235, 1.21, 3.862, 0.01, 0.105, 2.68);
      box(base, 0x8cc3d2, s * 1.242, 1.24, 3.862, 0.01, 0.027, 2.68);
      for (const z of [-4.93, -3.96, -2.1, 1.6, 4.18, 4.91]) {
        box(base, ink, 1.244 * s, 2.91, z, 0.012, 0.053, 0.149);
        box(base, orange, 1.254 * s, 2.91, z, 0.012, 0.032, 0.127);
      }
      for (const u of [-4.6, -1.9, 1.7, 4.36]) {
        box(base, 0xe4ebeb, s * 1.24, 0.499, u, 0.012, 0.022, 0.246);
      }
      box(base, ink, s * 0.916, 0.832, -5.377, 0.476, 0.282, 0.054, 0.021);
      badge(base, 'headlamp', s * 0.915, 0.836, -5.414, 0.433, 0.092, pi);
      box(base, pearl, s * 0.905, 0.748, -5.411, 0.427, 0.029, 0.015);
      box(base, orange, s * 1.115, 0.904, -5.415, 0.041, 0.108, 0.015);
      box(base, 0x0d2134, s * 1.152, 1.906, -5.336, 0.04, 1.538, 0.085);
    }
    for (const z of [-4.467, 0.641]) {
      for (const s of [-1, 1]) {
        box(base, 0xebb94e, 1.309, 0.559, z + s * 0.271, 0.015, 0.046, 0.469);
        box(base, 0xcacdc2, 1.309, 1.027, z + s * 0.271, 0.015, 0.018, 0.464);
        box(base, ink, 1.305, 1.742, z + s * 0.529, 0.016, 2.048, 0.025);
      }
      box(base, 0x141e2b, 1.305, 1.743, z, 0.014, 2.071, 0.055);
      box(base, 0x486076, 1.311, 1.743, z, 0.014, 2.071, 0.013);
    }
    box(base, fog, 0, 3.056, 1.183, 1.928, 0.21, 3.936, 0.087);
    for (const z of [0.32, 2.005]) {
      cyl(base, steel, 0, 3.16, z, 0.607, 0.022, Y, 18);
      cyl(base, carbon, 0, 3.17, z, 0.463, 0.027, Y, 18);
      cyl(base, steel, 0, 3.19, z, 0.184, 0.019, Y, 10);
    }
    box(base, ink, 0, 1.977, -5.304, 2.32, 1.664, 0.153, 0.071);
    box(base, glass, 0, 1.835, -5.379, 2.184, 1.244, 0.026, 0.013);
    for (const s of [-1, 1]) {
      box(base, carbon, 0.886 * s, 0.81, -5.342, 0.461, 0.289, 0.083, 0.032);
      cyl(base, light, s * 0.828, 0.802, -5.389, 0.067, 0.019, Z, 12);
      cyl(base, light, s * 0.964, 0.837, -5.389, 0.043, 0.019, Z, 12);
      rod(base, pearl, [s * 0.707, 0.897, -5.391], [s * 1.036, 0.938, -5.391], 0.012, 5);
      box(base, orange, 1.075 * s, 0.811, -5.381, 0.081, 0.191, 0.056, 0.025);
      box(base, carbon, 0.528 * s, 1.38, -5.409, 0.721, 0.032, 0.026, 0, [0, 0, -0.13]);

      box(base, ink, 1.201 * s, 2.083, 0, 0.084, 1.359, 10.296, 0.04);
      for (let i = 0; i < 8; i++) {
        const z = -4.478 + i * 1.279;
        badge(base, 'commute', 1.246 * s, 2.09, z, 1.225, 1.253, s * half, 0, 0xffffff, s === 1 ? 7 - i : i);
      }
      box(base, fog, s * 1.236, 1.312, 0, 0.021, 0.072, 10.21);
      box(base, carbon, s * 1.222, 0.411, 0, 0.023, 0.092, 10.129);
      box(base, pearl, s * 1.231, 1.073, -1.017, 0.033, 0.325, 1.53, 0.016);
      for (const z of [-3.9, -2.53, 2.35, 3.78])
        box(base, orange, s * 1.23, 0.566, z, 0.019, 0.098, 0.166, 0.008);
      for (const y of [0.698, 0.992, 1.286])
        box(base, y === 1.286 ? orange : rose, s * 1.005, y, 5.339, 0.191, 0.202, 0.043, 0.021);
    }
    for (const z of [-4.467, 0.641]) {
      box(base, ink, 1.258, 1.588, z, 0.04, 2.34, 1.21, 0.019);
      for (const s of [-1, 1]) {
        badge(base, 'side', 1.305, 1.783, z + s * 0.283, 0.477, 1.745, half);
        box(base, glass, 1.28, 1.783, z + s * 0.283, 0.039, 1.762, 0.481, 0.019);
        box(base, glass2, 1.28, 0.671, z + s * 0.283, 0.039, 0.326, 0.481, 0.019);
      }
    }
    box(base, ink, 0, 2.127, 5.312, 2.132, 1.167, 0.134, 0.065);
    box(base, glass, 0, 2.147, 5.382, 1.93, 0.969, 0.031, 0.015);
    for (let i = 0; i < 5; i++) box(base, carbon, 0, 0.841 + i * 0.101, 5.349, 1.548, 0.052, 0.036);
    for (const s of [-1, 1]) {
      box(base, carbon, 0, 0.422, s * 5.321, 2.329, 0.187, 0.159, 0.066);
      box(base, orange, 0, 0.619, s * 5.341, 0.514, 0.209, 0.066, 0.029);
    }
    // Fictional service boards, layered lamps, grilles and destination plates.
    badge(base, 'bus', 0, 2.624, -5.397, 2.139, 0.314, pi, 0, new T.Color(1.95, 1.95, 1.85));
    badge(base, 'windshield', 0, 1.834, -5.396, 2.139, 1.203, pi);
    badge(base, 'side', 0, 2.147, 5.4, 1.92, 0.96);
    badge(base, 'line', -0.51, 2.369, 5.411, 0.739, 0.373);
    for (const s of [-1, 1]) {
      badge(base, 'plate', 0, 0.612, s * 5.378, 0.505, 0.183, s === 1 ? 0 : pi);
      badge(base, 'line', 1.266 * s, 1.805, -1.917, 0.865, 0.42, s * half, 0, new T.Color(1.95, 1.95, 1.85));

      for (const z of [-2.494, -0.231, 1.321, 2.36, 3.73, 4.98])
        box(base, 0x243143, s * 1.231, 0.847, z, 0.009, 0.761, 0.011);
      for (let i = 0; i < 6; i++) box(base, ink, s * 1.234, 0.658 + i * 0.076, 4.419, 0.009, 0.037, 0.803);
      box(base, pearl, 0.879 * s, 1.021, -5.364, 0.413, 0.033, 0.018);
      box(base, ink, 0.901 * s, 0.562, -5.358, 0.273, 0.141, 0.051);
      cyl(base, light, 0.945 * s, 0.57, -5.391, 0.054, 0.016, Z, 10);
      rod(base, ink, [0.993 * s, 2.635, -5.25], [1.335 * s, 2.491, -5.374], 0.03);
      rod(base, ink, [1.335 * s, 2.491, -5.374], [1.369 * s, 2.139, -5.381], 0.027);
      box(base, ink, 1.365 * s, 2.136, -5.373, 0.167, 0.423, 0.136, 0.039);
      box(base, steel, 1.365 * s, 2.136, -5.301, 0.144, 0.349, 0.021);
    }
    box(base, carbon, 0, 0.893, -5.351, 1.259, 0.193, 0.025);
    badge(base, 'grille', 0, 0.899, -5.393, 1.254, 0.182, pi);
    for (const s of [-1, 1]) {
      box(base, ink, s * 1.233, 0.758, 2.049, 0.012, 0.148, 0.371);
      box(base, 0xeeeeea, s * 1.242, 0.758, 2.049, 0.01, 0.126, 0.35);
      badge(base, 'electric', s * 1.25, 0.76, 2.049, 0.339, 0.084, s * half);
      box(base, carbon, s * 1.263, 2.769, 0, 0.01, 0.023, 10.125);
      box(base, 0xb6d4da, s * 1.241, 1.447, 0, 0.016, 0.017, 10.09);
    }
    // Articulated wiper blades above the front glass and a pair of washer jets.
    for (const side of [-1, 1]) {
      const x = side * 0.486;
      rod(base, ink, [x + 0.26, 1.24, -5.411], [x - 0.075, 1.364, -5.435], 0.013, 6);
      rod(base, ink, [x - 0.46, 1.421, -5.443], [x + 0.437, 1.321, -5.443], 0.012, 6);
      box(base, carbon, x, 1.168, -5.374, 0.09, 0.025, 0.036);
    }
    for (let i = 0; i < 3; i++) box(base, steel, 0, 0.843 + i * 0.052, -5.373, 1.217, 0.019, 0.01);
    box(base, fog, 0, 1.073, -5.346, 2.171, 0.038, 0.031);
    badge(base, 'electric', 0, 1.401, 5.359, 1.035, 0.178);
  } else {
    const paint = [0xf37b2b, 0xeaf0f4, 0x384554][variant];
    // Lowered nose, pinched doors and raised haunches on a fastback.
    const profile = [
      [-2.265, 0.66, 0.134, -0.474, 0.82],
      [-2.239, 0.765, 0.198, -0.476, 0.82],
      [-2.158, 0.828, 0.219, -0.501, 0.94],
      [-2.003, 0.878, 0.242, -0.534],
      [-1.648, 0.899, 0.268, -0.562],
      [-1.34, 0.901, 0.277, -0.576],
      [-1.092, 0.897, 0.287, -0.593],
      [-0.72, 0.887, 0.294, -0.601],
      [0.283, 0.889, 0.303, -0.612],
      [0.823, 0.897, 0.312, -0.624],
      [1.22, 0.901, 0.324, -0.634],
      [1.57, 0.906, 0.328, -0.636],
      [1.93, 0.892, 0.327, -0.631],
      [2.113, 0.863, 0.308, -0.628],
      [2.227, 0.787, 0.236, -0.612, 0.9],
      [2.241, 0.651, 0.186, -0.62, 0.69],
    ];
    // Bisect the long door panels before sweeping the shoulder. Extra
    // sections preserve the narrow highlight on curved, moving paint.
    const sweep = [];
    for (let i = 0; i < profile.length - 1; i++) {
      const a = profile[i],
        b = profile[i + 1];
      const n = Math.ceil((b[0] - a[0]) / 0.15);
      for (let k = 0; k < n; k++)
        sweep.push([0, 1, 2, 3, 4].map((j) => T.MathUtils.lerp(a[j] ?? 1, b[j] ?? 1, k / n)));
    }
    sweep.push(profile[profile.length - 1]);
    loft(base, paint, sweep, 48, 0.485, Z);
    loft(
      base,
      carbon,
      [
        [-2.221, 0.727, 0.031, -0.309],
        [-2.142, 0.849, 0.029, -0.295],
        [-1.883, 0.887, 0.035, -0.291],
        [1.88, 0.891, 0.037, -0.303],
        [2.194, 0.781, 0.051, -0.312],
      ],
      16,
      0.43,
      Z,
    );
    // Cross sections describe the shoulder and roof edge. Follow the same
    // surface for the glazing and the seals, including the curved rear glass.
    const sections = [
      [-1.26, 0.834, 0.821, 0.853, 0.818],
      [-1.043, 0.94, 0.787, 0.879, 0.855],
      [-0.71, 1.162, 0.738, 0.873, 0.864],
      [-0.484, 1.298, 0.71, 0.87, 0.873],
      [-0.341, 1.357, 0.685, 0.866, 0.875],
      [-0.157, 1.385, 0.668, 0.86, 0.879],
      [0.197, 1.399, 0.663, 0.856, 0.888],
      [0.581, 1.387, 0.661, 0.843, 0.909],
      [0.855, 1.35, 0.667, 0.84, 0.923],
      [1.068, 1.286, 0.69, 0.84, 0.939],
      [1.345, 1.165, 0.737, 0.842, 0.952],
      [1.629, 1.039, 0.764, 0.846, 0.962],
      [1.847, 0.962, 0.785, 0.82, 0.932],
    ];
    const shell = unique('sedan-glass', () => {
      const g = new T.BufferGeometry(),
        verts = [],
        tint = [],
        uv = [],
        faces = [];
      const [u, v, w, h] = panels.visor;
      for (let i = 0; i < sections.length; i++) {
        const [z, y, x, d, b] = sections[i];
        // Clockwise viewed from the front. The narrow top strip is painted
        // separately, allowing glass to turn into a sloping rear windshield.
        const row = [
          [-d, b, 0],
          [-0.64 * d - 0.36 * x, b + 0.47 * (y - b), 0.46],
          [-x, y - 0.013, 0.98],
          [-x * 0.72, y + 0.016, 1],
          [0, y + 0.047, 1],
          [x * 0.72, y + 0.016, 1],
          [x, y - 0.013, 0.98],
          [0.64 * d + 0.36 * x, b + 0.47 * (y - b), 0.46],
          [d, b, 0],
        ];
        const split = [...row.slice(0, 3), ...row.slice(2, 7), ...row.slice(6)];
        for (let j = 0; j < split.length; j++) {
          const [a, f, r] = split[j],
            side = j < 3 || j > 7;
          verts.push(a, f, z);
          const U = side ? 0.05 + (z + 1.26) / 3.46 + 0.028 * r : a / 1.74 + 0.5;
          const V = side ? r : i < 5 ? (z + 1.26) / 1.09 : i > 7 ? (1.87 - z) / 1.29 : 1;
          uv.push((u + 5 + U * (w - 10)) / 2048, 1 - (v + 6 + (1 - V) * (h - 12)) / 1024);
          tint.push(side ? 0.68 + 0.63 * r : 1.25);
          if (i && j && j !== 3 && j !== 8) {
            const k = i * 11 + j;
            faces.push(k - 12, k - 1, k, k - 12, k, k - 11);
          }
        }
      }
      g.setAttribute('position', new T.Float32BufferAttribute(verts, 3));
      g.setIndex(faces);
      g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
      g.userData.decal = true;
      g.userData.tint = tint;
      g.computeVertexNormals();
      return g;
    });
    part(base, 0xffffff, shell, 0, 0, 0, 1, 1, 1);
    loft(
      base,
      paint,
      sections.slice(3, 10).map(([z, y, x]) => [z, x + 0.009, 0.044, -y - 0.018]),
      20,
      0.71,
      Z,
    );
    const commercial = variant !== 2;
    if (commercial) {
      box(base, carbon, 0, 1.46, 0.144, 0.504, 0.045, 0.276, 0.022);
      box(base, light, 0, 1.508, 0.144, 0.46, 0.094, 0.212, 0.031);
    }
    for (const s of [-1, 1]) {
      // Body-coloured sill and quarter panel join the glazing to
      // the fenders. Their inner edge overlaps the glass by a few mm.
      const sill = unique('sill' + s, () => {
        const g = new T.BufferGeometry(),
          v = [],
          f = [],
          tint = [];
        for (let i = 0; i < sections.length; i++) {
          const [z, , x, d, b] = sections[i];
          v.push(s * d, b, z, s * (d + 0.017), b - 0.037, z, s * 0.85, b - 0.166, z);
          tint.push(0.8, 1.19, 0.91);
          if (i)
            for (let j = 0; j < 2; j++) {
              const k = i * 3 + j,
                p = [k - 3, k, k + 1, k - 3, k + 1, k - 2];
              f.push(...(s > 0 ? p : p.reverse()));
            }
        }
        g.setAttribute('position', new T.Float32BufferAttribute(v, 3));
        g.setIndex(f);
        g.computeVertexNormals();
        g.userData.tint = tint;
        return g;
      });
      part(base, paint, sill, 0, 0, 0, 1, 1, 1);
      for (let k = 1; k < sections.length; k++) {
        const [z, y, x, d, b] = sections[k],
          [p, h, w, u, v] = sections[k - 1];
        const edge = k < 5 || k > 8;
        rod(base, edge ? paint : steel, [s * w, h - 0.01, p], [s * x, y - 0.01, z], edge ? 0.025 : 0.016, 5);
        rod(base, steel, [s * u, v, p], [s * d, b, z], 0.011, 5);
      }
      for (const c of [-1.447, 1.411]) {
        for (let k = 0; k < 14; k++) {
          const p = (i, r, x) => [s * x, 0.333 + r * sin((pi * i) / 14), c + r * cos((pi * i) / 14)];
          rod(base, ink, p(k, 0.339, 0.904), p(k + 1, 0.339, 0.904), 0.013, 4);
          rod(base, paint, p(k, 0.36, 0.897), p(k + 1, 0.36, 0.897), 0.012, 4);
        }
      }
      box(base, steel, s * 0.895, 0.373, 0, 0.012, 0.02, 2.029);

      box(base, carbon, s * 0.897, 0.587, -1.006, 0.007, 0.411, 0.009);
      for (const z of [0.093, 1.075]) {
        rod(base, ink, [s * 0.846, z < 1 ? 0.886 : 0.939, z], [s * 0.776, 1.124, z - 0.056], 0.034, 6);
        rod(base, ink, [s * 0.776, 1.124, z - 0.056], [s * 0.674, z < 1 ? 1.397 : 1.31, z - 0.044], 0.037, 6);
      }
      for (const z of [-0.21, 0.941]) {
        box(base, carbon, s * 0.891, 0.783, z, 0.017, 0.033, 0.18, 0.008);
        box(base, fog, s * 0.901, 0.789, z, 0.018, 0.023, 0.153, 0.008);
      }
      box(base, carbon, s * 0.899, 0.969, -0.853, 0.192, 0.097, 0.179, 0.042);
      box(base, paint, s * 0.909, 0.991, -0.857, 0.191, 0.067, 0.174, 0.03);
      box(base, pearl, s * 0.99, 0.963, -0.865, 0.009, 0.014, 0.111);
      if (commercial) {
        badge(base, 'taxi', 0, 1.507, 0.144 + s * 0.109, 0.415, 0.08, s === 1 ? 0 : pi);
        badge(base, 'seoul', s * 0.901, 0.603, -0.47, 0.604, 0.176, s * half);
        box(base, 0x344852, s * 0.904, 0.468, -0.455, 0.009, 0.028, 1.07);
        box(base, 0xe3ebeb, s * 0.904, 0.49, -0.455, 0.009, 0.013, 1.07);
      }
      badge(base, 'plate', 0, 0.461, s === 1 ? 2.261 : -2.294, 0.427, 0.132, s === 1 ? 0 : pi);
      // Headlamp projectors, marker and bumper split. Daytime runners
      // use high linear RGB values so the optics still read in shadow.
      for (let i = 0; i < 3; i++) {
        const x = 0.585 + i * 0.075;
        const dz = -2.271 + i * 0.0275;
        cyl(base, carbon, s * x, 0.633, dz, 0.025, 0.018, [half, -s * 0.352, 0], 12);
        cyl(base, running, s * x, 0.633, dz - 0.008, 0.017, 0.008, [half, -s * 0.352, 0], 12);
      }
      rod(base, orange, [0.85 * s, 0.636, -2.166], [0.881 * s, 0.653, -2.101], 0.012, 5);
      rod(base, stop, [0.495 * s, 0.798, 2.253], [0.82 * s, 0.798, 2.253], 0.008, 5);
      box(base, ink, 0.781 * s, 0.465, 2.174, 0.075, 0.082, 0.044);
      box(base, stop, 0.781 * s, 0.465, 2.199, 0.054, 0.065, 0.009);
      // A chamfered brow wraps the lamp around the front wing.
      box(base, 0x17232f, s * 0.647, 0.632, -2.215, 0.389, 0.111, 0.064, 0.019, [0, -s * 0.352, 0]);
      badge(base, 'headlamp', s * 0.635, 0.632, -2.258, 0.372, 0.069, pi - s * 0.352);
      rod(base, running, [s * 0.467, 0.671, -2.311], [s * 0.812, 0.683, -2.18], 0.011, 7);
      rod(base, running, [s * 0.812, 0.683, -2.18], [s * 0.866, 0.723, -1.969], 0.012, 7);
      rod(base, 0x232932, [s * 0.809, 0.634, -2.171], [s * 0.864, 0.68, -1.967], 0.038, 6);
      rod(base, 0xe5ecf1, [s * 0.845, 0.671, -2.166], [s * 0.89, 0.705, -2.013], 0.011, 5);
      rod(base, 0x49545e, [s * 0.843, 0.625, -2.173], [s * 0.893, 0.668, -1.997], 0.011, 5);
      box(base, 0x18222a, s * 0.665, 0.435, -2.232, 0.228, 0.163, 0.058, 0.021, [0, s * -0.25, 0]);
      for (let k = 0; k < 3; k++)
        box(base, 0x55616e, s * 0.662, 0.389 + k * 0.032, -2.27, 0.16, 0.011, 0.009, 0, [0, -s * 0.25, 0]);
      box(base, 0xe1eeef, s * 0.666, 0.485, -2.27, 0.18, 0.015, 0.011, 0, [0, -s * 0.25, 0]);
      box(base, 0x172331, s * 0.644, 0.322, -2.218, 0.277, 0.043, 0.049, 0.012, [0, -s * 0.26, 0]);
      box(base, 0x181d23, s * 0.54, 0.317, 2.217, 0.243, 0.088, 0.046, 0.017);
      box(base, steel, s * 0.54, 0.317, 2.244, 0.196, 0.047, 0.018, 0.009);
      box(base, ink, s * 0.54, 0.317, 2.255, 0.181, 0.032, 0.01);
      rod(base, ink, [s * 0.887, 0.736, 0.2], [s * 0.898, 0.463, 0.242], 0.005, 4);
      rod(base, 0xdddedb, [s * 0.846, 0.873, -1.054], [s * 0.865, 0.911, 0.357], 0.008, 5);
      rod(base, 0xdde1e2, [s * 0.865, 0.911, 0.357], [s * 0.835, 0.944, 1.345], 0.008, 5);
      box(base, carbon, s * 0.621, 0.78, 2.211, 0.4, 0.091, 0.073, 0.026);
      badge(base, 'red', s * 0.641, 0.78, 2.25, 0.38, 0.054);
      rod(base, stop, [s * 0.821, 0.786, 2.2], [s * 0.884, 0.818, 1.963], 0.022, 5);
      box(base, carbon, s * 0.546, 0.316, 2.207, 0.208, 0.059, 0.072, 0.02);
    }
    box(base, 0x101b26, 0, 0.461, -2.258, 1.071, 0.25, 0.053, 0.023);
    badge(base, 'grille', 0, 0.459, -2.289, 1.036, 0.221, pi);
    box(base, ink, 0, 0.656, -2.254, 0.975, 0.062, 0.062, 0.019);
    box(base, pearl, 0, 0.67, -2.29, 0.975, 0.014, 0.013);
    box(base, 0x0d1420, 0, 0.312, -2.248, 1.23, 0.062, 0.045, 0.021);
    box(base, 0xb5b9bd, 0, 0.326, -2.273, 1.125, 0.013, 0.009);
    box(base, ink, 0, 0.779, 2.238, 0.886, 0.073, 0.014);
    box(base, rose, 0, 0.787, 2.248, 0.882, 0.016, 0.008);
  }
  return finish((t, s, d) => {
    for (const w of wheels) w.rotation.x = -d / tire;
  });
}

/** type = 'rover', 'humanoid', 'walk', 'bike', 'taxi' or 'bus'.
 * Call group.userData.animate(simTimeSeconds, signedForwardMetresPerSecond, optionalTurnRadPerSec) each tick.
 * Call group.userData.dispose() on permanent removal. Geometry and material are shared. */
export function actor(type, variant = 0) {
  variant =
    Math.abs(variant | 0) %
    (type === 'bus' ? 2 : type === 'taxi' ? 3 : type === 'rover' || type === 'humanoid' ? 1 : outfits.length);
  const rig = buildRig(type + '-' + variant);
  if (type === 'rover') return rover(rig);
  if (type === 'bus' || type === 'taxi') return traffic(rig, type === 'bus', variant);
  return person(rig, variant, type === 'humanoid', type === 'bike');
}
