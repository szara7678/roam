// Original small urban vehicle and character library, metres. Forward = -Z, up = +Y.
// Rigid components are packed with one bone per pivot and one draw per actor.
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
  commute: [1024, 448, 1024, 128],
  artbus: [1024, 580, 1024, 144],
  visor: [1024, 732, 768, 256],
  rear: [0, 0, 384, 192],
  bag: [384, 0, 248, 192],
  serial: [632, 0, 200, 96],
  taxi: [832, 0, 192, 96],
  robot: [632, 96, 295, 96],
  window: [0, 192, 384, 320],
  windshield: [384, 192, 640, 320],
  bus: [0, 512, 768, 136],
  line: [768, 512, 256, 136],
  plate: [0, 648, 288, 96],
  seoul: [288, 648, 480, 144],
  fabric: [768, 648, 256, 144],
  red: [0, 756, 252, 54],
  side: [0, 816, 984, 180],
};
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
      if (id === 'portrait') {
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
          dot(32, 8, 13.5, 3.65, '#dedddd');
          dot(32, 8, 5, 4.4, '#322322');
          dot(32, 8, 3.1, 3.9, '#141318');
          dot(29.9, 9, 1.1, 0.98, '#ffffff');
          ctx.beginPath();
          ctx.moveTo(17, 6);
          ctx.quadraticCurveTo(30, 19, 48, 10);
          ctx.quadraticCurveTo(33, 14, 17, 6);
          ctx.fillStyle = '#331e20';
          ctx.fill();
          ctx.beginPath();
          ctx.moveTo(15, 20);
          ctx.quadraticCurveTo(37, 31, 53, 20);
          ctx.quadraticCurveTo(43, 25, 17, 17);
          ctx.fillStyle = '#3a2926';
          ctx.fill();
          spot(8, -23, 10, 6, '#7b4838ad');
          dot(7, -24, 3, 1.5, '#704034');
          ctx.restore();
        }
        spot(0, -48, 26, 10, '#d84e55a8');
        spot(0, -60, 19, 5, '#5c392875');
        ctx.beginPath();
        ctx.moveTo(-21, -46);
        ctx.quadraticCurveTo(0, -51, 21, -46);
        ctx.quadraticCurveTo(0, -47, -21, -46);
        ctx.fillStyle = '#6d3332';
        ctx.fill();
      } else if (id === 'commute') {
        // A single continuous reflection spans eight panes rather than
        // repeating the same tower and rider in each window.
        r(0, 0, w, h, grad('#192a35', '#405968', '#7e9292', '#8d9893', '#26303b', '#1e2833'));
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
          }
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
        r(0, 0, w, h, grad('#64686d', '#242932', '#272a31'));
        ctx.translate(w / 2, h / 2);
        for (let i = 0; i < 10; i++) {
          ctx.rotate(tau / 10);
          r(-6, -110, 13, 85, grad('#f8fcff', '#949ca6'));
          r(-16, -111, 7, 83, '#ccd2d4');
          r(-11, -112, 4, 80, '#757e86');
          r(-12, -47, 20, 20, '#2d343c');
        }
        for (const [radius, c] of [
          [122, '#e7eaea'],
          [116, '#515960'],
          [35, '#bcc7ce'],
          [28, '#2e3639'],
        ]) {
          ctx.beginPath();
          ctx.arc(0, 0, radius, 0, tau);
          ctx.lineWidth = 6;
          ctx.strokeStyle = c;
          ctx.stroke();
        }
      } else if (id === 'visor') {
        r(0, 0, w, h, grad('#283242', '#8094a3', '#5a7179', '#33404e', '#1d2632'));
        for (let i = 0; i < 7; i++) {
          const v = 23 + 42 * sin(i * 0.7);
          r(i * 120, v, 116, 210, '#25374a7a');
          for (let j = 0; j < 10; j++) r(i * 120 + 2, v + 4 + 20 * j, 107, 15, '#c3e3ee19');
        }
        for (const x of [108, 470]) {
          r(x, 111, 114, 82, '#08101c85');
          r(x - 22, 193, 161, 72, '#0d1825a4');
        }
        ctx.transform(1, 0, -0.6, 1, 130, 0);
        for (const u of [105, 136, 385, 685]) r(u, 0, u === 136 ? 74 : 11, h, '#dae9ef16');
        r(-225, 0, w + 380, h, grad('#11243573', '#7f95911a', '#17222942'));
      } else if (id === 'window' || id === 'windshield' || id === 'side') {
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
        if (id === 'window') {
          for (const i of [62, 205, 329]) {
            r(i, h * 0.72, 48, 85, '#0816217d');
            r(i + 4, h * 0.71, 40, 9, '#7e877e56');
          }
          r(145, 0, 6, h, '#d8ad5656');
          r(0, 12, w, 6, '#eee5ba46');
          r(0, 71, w, 9, C);
          r(0, 0, 8, 74, C);
          r(w - 8, 0, 8, 74, C);
        }
        if (id === 'windshield') {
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
        label('서울   S E O U L', w / 2, 68, 68, '#235277');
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
  // are radii, rows ascending in local Y. Keep a single rigid bone per vertex.
  function loft(j, c, rows, n = 12, power = 1, turn = Y, origin = [0, 0, 0], panelsOnLegs = null) {
    if (exists) return;
    const v = [],
      ix = [],
      tint = [],
      uv = [];
    const wearer = /^(walk|bike)/.test(key) && outfits[Number(key.split('-')[1])];
    const textile = wearer && n >= 10 && [wearer[0], wearer[1], wearer[4]].includes(c);
    const portrait = wearer && c === wearer[2] && n === 24;
    const stride = n + Number(textile);
    const [u0, v0, tw, th] = panels.fabric;
    const shape = (q) => Math.sign(q) * Math.pow(Math.abs(q), power);
    for (let i = 0; i < rows.length; i++) {
      const [y, w, d, z = 0, a = 1, x = 0] = rows[i];
      for (let k = 0; k < stride; k++) {
        const angle = (tau * ((k % n) + (panelsOnLegs ? 0.5 : 0))) / n;
        if (textile) {
          const height = (y - rows[0][0]) / (rows[rows.length - 1][0] - rows[0][0]);
          uv.push((u0 + 4 + ((tw - 8) * k) / n) / 2048, 1 - (v0 + 4 + (th - 8) * (1 - height)) / 1024);
        }
        const px = x + w * shape(cos(angle));
        let pz = z + d * shape(sin(angle)),
          tone = a;
        if (portrait) {
          const front = sin(angle) < -0.05;
          const socket = Math.exp(-(((Math.abs(px) - 0.033) / 0.019) ** 2 + ((y - 0.009) / 0.011) ** 2));
          if (front) pz += 0.004 * socket;
          uv.push((1024 + 256 + 2600 * px) / 2048, 1 - (front ? Math.max(6, 179 - 2600 * y) : 8) / 1024);
        } else if (textile && rows.length >= 7) {
          // Folds taper at the joints, so per-bone seams stay closed.
          const t = i / (rows.length - 1),
            v = sin(t * pi),
            wave = sin(angle * 5 + t * 3 + cos(t * 17)) + cos(t * 27 + angle * 2);
          tone *= 1 + v * wave * 0.114;
          pz += v * wave * 0.0027;
        } else if (key.startsWith('taxi') && n === 32) {
          const side = -shape(sin(angle));
          tone *=
            0.7 +
            0.21 * side +
            0.66 * Math.exp(-(((side - 0.59) / 0.17) ** 2)) +
            0.27 * Math.exp(-(((side - 0.95) / 0.1) ** 2));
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
    if (panelsOnLegs) {
      const indices = [];
      for (let i = 0; i < v.length; i += 3) {
        const nearest = panelsOnLegs[v[i] > 0 ? 1 : 0].thigh;
        indices.push((v[i + 1] < -0.02 ? nearest : j).userData.index);
      }
      g.userData.bones = indices;
    }
    if (textile || portrait) {
      g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
      g.userData.decal = true;
      if (textile) {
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
    part(j, c, g, ...origin, 1, 1, 1, turn);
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
        else uvs.push(0.956, 0.79);
        bones.push(g.userData.bones?.[i] ?? j.userData.index, 0, 0, 0);
        weights.push(1, 0, 0, 0);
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
    teal = 0x02a995;
  for (const z of [-0.575, 0.575]) {
    const wheel = joint(base, 0, 0.35, z);
    wheels.push(wheel);
    ring(wheel, ink, 0, 0, 0, 0.319, 0.031, [0, half, 0], 32);
    ring(wheel, fog, 0, 0, 0, 0.295, 0.014, [0, half, 0], 28);
    cyl(wheel, carbon, 0, 0, 0, 0.041, 0.137, X);
    for (let i = 0; i < 6; i++) {
      const a = (i * pi) / 6,
        y = 0.293 * sin(a),
        v = 0.293 * cos(a);
      rod(wheel, steel, [0, y, v], [0, -y, -v], 0.004, 4);
    }
  }
  const neck = [0, 0.819, -0.394],
    seat = [0, 0.767, 0.164],
    ax = [0, 0.303, 0.045],
    front = [0, 0.35, -0.575],
    rear = [0, 0.35, 0.575];
  rod(base, teal, neck, seat, 0.023);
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
  for (const wheel of wheels) for (const s of [-1, 1]) box(wheel, orange, 0, s * 0.239, 0, 0.024, 0.064, 0.018);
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
  [0x506963, 0x2e3740, 0xe9be9e, 0x2b2523, 0x947458, 'cap'],
  [0x323137, 0x8393a1, 0xeac5ac, 0x2d2626, 0x704439, 'bun'],
  [0x7b8591, 0x374251, 0xd9a488, 0x272326, 0x303038, 'hood'],
  [0xdfcfbb, 0x34363c, 0xe7b693, 0x352725, 0x473c32, 'bob'],
  [0x6c3740, 0x383b42, 0xbb8660, 0x211d21, 0x2f5666, 'cap'],
  [0x899885, 0x38353a, 0xe7bd97, 0x2b2528, 0xede2d8, 'short'],
  [0x26354b, 0x323e52, 0xe0b49a, 0x241f21, 0x493d32, 'short'],
  [0xbdada1, 0x3a4049, 0xf5c4a1, 0x3e2c2a, 0x604335, 'bun'],
  [0x302e2e, 0x83786b, 0xeeba96, 0x30272a, 0x774e37, 'bob'],
  [0xb6a587, 0x464952, 0xbf826a, 0x252126, 0x2c303a, 'hood'],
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
      for (let i = 0; i < 3; i++) cyl(torso, seam, 0, 0.12 + 0.072 * i, -0.118 - i * 0.008, 0.007, 0.012, Z, 7);
    } else {
      for (const side of [-1, 1]) {
        rod(torso, seam, [side * 0.13, 0.068, -0.094], [side * 0.088, 0.182, -0.104], 0.005, 5);
        if (cut === 'hood' || !variant)
          rod(torso, 0xc8c6bd, [side * 0.055, 0.5, -0.082], [side * 0.045, 0.34, -0.144], 0.0038, 5);
      }
      box(torso, 0xaea89e, 0, 0.427, -0.117, 0.01, 0.032, 0.008);
    }
    if (tote) {
      const x = 0.22;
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
        [-0.059, 0.056, 0.065, -0.039, 0.94],
        [-0.046, 0.062, 0.075, -0.034],
        [-0.029, 0.07, 0.087, -0.022, 0.94],
        [-0.009, 0.076, 0.094, -0.016],
        [0.008, 0.077, 0.094, -0.013, 0.96],
        [0.024, 0.078, 0.096, -0.014],
        [0.052, 0.081, 0.098, -0.01],
        [0.095, 0.078, 0.09, -0.007],
        [0.13, 0.051, 0.067],
      ],
      24,
      0.88,
    );
    loft(head, hair, [
      [-0.058, 0.059, 0.045, 0.04, 0.48],
      [0.01, 0.087, 0.081, 0.013],
      [0.065, 0.092, 0.106, -0.009],
      [0.1, 0.087, 0.102, -0.012],
      [0.139, 0.066, 0.074, -0.001],
      [0.156, 0.029, 0.036, 0.004],
    ]);
    loft(
      head,
      skin,
      [
        [-0.029, 0.012, 0.012, -0.109, 0.61],
        [-0.021, 0.011, 0.016, -0.11],
        [0.014, 0.007, 0.005, -0.108],
      ],
      8,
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
          [-0.032, 0.008, 0.01, 0, 0.68],
          [-0.007, 0.013, 0.018],
          [0.019, 0.006, 0.013],
        ],
        8,
        1,
        Y,
        [s * 0.08, 0, -0.006],
      );
    }
    if (!ride && (variant === 6 || variant === 9)) {
      for (const side of [-1, 1]) {
        rig.ring(head, carbon, 0.035 * side, 0.008, -0.109, 0.022, 0.0019, [0, -side * 0.27, 0], 12);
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
    } else if (cut === 'bun') pill(head, hair, 0, 0.114, 0.085, 0.103, 0.103, 0.096);
    else if (cut === 'bob') {
      loft(head, hair, [
        [-0.119, 0.116, 0.062, 0.048, 0.53],
        [0.042, 0.099, 0.084, 0.021],
        [0.099, 0.079, 0.061, 0.029],
      ]);
      for (const s of [-1, 1])
        loft(
          head,
          hair,
          [
            [-0.114, 0.029, 0.053, 0, 0.54],
            [0.057, 0.021, 0.062],
            [0.111, 0.018, 0.036],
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
      arm = joint(torso, s * (robot ? 0.239 : 0.188), 0.435, 0),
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
      loft(
        thigh,
        jeans,
        [
          [-0.462, 0.049, 0.054, 0, 0.64],
          [-0.416, 0.069, 0.078, -0.006],
          [-0.385, 0.068, 0.072, 0, 0.78],
          [-0.218, 0.077, 0.093, -0.004],
          [-0.111, 0.084, 0.104],
          [-0.033, 0.087, 0.107, 0.01],
          [0.039, 0.069, 0.074],
        ],
        10,
      );
      loft(
        calf,
        jeans,
        [
          [-0.381, wide ? 0.073 : 0.056, wide ? 0.077 : 0.057, 0, 0.41],
          [-0.366, wide ? 0.077 : 0.061, wide ? 0.084 : 0.067, 0, 0.86],
          [-0.339, wide ? 0.074 : 0.056, wide ? 0.082 : 0.065],
          [-0.321, wide ? 0.073 : 0.059, wide ? 0.08 : 0.066, 0, 0.68],
          [-0.253, wide ? 0.077 : 0.062, wide ? 0.083 : 0.071, 0.004],
          [-0.131, 0.072, 0.082, 0.012],
          [-0.04, 0.067, 0.069, 0, 0.7],
          [0.003, 0.067, 0.074],
          [0.029, 0.052, 0.061],
        ],
        10,
      );
      loft(
        arm,
        coat,
        [
          [-0.333, 0.042, 0.048, 0, 0.45],
          [-0.294, 0.054, 0.061],
          [-0.242, 0.053, 0.064, -0.005, 0.74],
          [-0.106, 0.063, 0.074],
          [0, 0.069, 0.079],
          [0.028, 0.051, 0.063, 0, 1, -s * 0.007],
          [0.041, 0.024, 0.029, 0, 1, -s * 0.019],
        ],
        10,
      );
      loft(
        elbow,
        coat,
        [
          [-0.254, 0.038, 0.043, 0, 0.52],
          [-0.212, 0.044, 0.051, 0, 0.71],
          [-0.197, 0.049, 0.059],
          [-0.136, 0.048, 0.056, 0, 0.81],
          [-0.062, 0.056, 0.066],
          [0.004, 0.053, 0.058],
          [0.04, 0.035, 0.041],
        ],
        10,
      );
      cyl(elbow, jeans, 0, -0.241, 0, 0.046, 0.035, Y, 10);
      loft(
        hand,
        ride ? carbon : skin,
        [
          [-0.121, 0.019, 0.028, -0.021, 0.63],
          [-0.084, 0.03, 0.042, -0.015],
          [-0.043, 0.032, 0.046],
          [0.026, 0.026, 0.034],
          [0.05, 0.032, 0.037],
        ],
        8,
      );
      rod(hand, ride ? ink : skin, [s * -0.009, -0.025, -0.033], [s * -0.025, -0.075, -0.047], 0.012, 6);
      if (phone && s === -1) {
        box(hand, 0x20242a, 0, -0.083, -0.048, 0.072, 0.145, 0.012, 0.005, [-0.38, 0, 0]);
        box(hand, 0x81949c, 0, -0.083, -0.054, 0.061, 0.128, 0.004, 0, [-0.38, 0, 0]);
      }
      if (!variant && !ride)
        for (let k = -1; k <= 2; k++) {
          const z = k * 0.016 - 0.024;
          rod(
            hand,
            skin,
            [-s * 0.012, -0.079, z + 0.007],
            [-s * 0.021, -0.129 + 0.007 * Math.abs(k), z],
            0.009,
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
      box(foot, coat, 0, -0.032, 0.081, 0.057, 0.02, 0.011);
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
      legs,
    );
  }
  let phase = (variant % 5) * 0.274,
    previousDistance = 0;
  return finish((t, speed, d, turn = 0) => {
    if (!robot && !ride && variant) {
      const size = 1 + sin(variant * 13.7) * 0.065;
      base.scale.set(1 + 0.086 * cos(variant * 4.5), size, size);
    }
    const effort = Math.min(1, Math.abs(speed) / 1.15);
    const still = (1 - effort) * sin(t * 2.74 + variant);
    // Keep the stance-foot velocity constant as slow steps shorten.
    phase += (d - previousDistance) / (1.36 * Math.max(0.01, effort));
    previousDistance = d;
    const brisk = T.MathUtils.clamp((Math.abs(speed) - 1.66) / 1.04, 0, 1);
    const a = tau * phase;
    const pedalAngle = ride ? drive(d) : 0;
    base.rotation.z = ride ? Math.atan(T.MathUtils.clamp((turn * speed) / 9.81, -0.41, 0.41)) : 0;
    const stance = 0.34 * effort * (2 * (phase * 2 - Math.floor(phase * 2)) - 1);
    pelvis.position.y = ride
      ? 0.953
      : 0.091 + Math.sqrt(0.817 ** 2 - stance ** 2) - 0.004 - 0.007 * effort + 0.002 * still;
    pelvis.position.z = ride ? 0.193 : 0;
    pelvis.position.x = ride ? 0 : 0.023 * effort * sin(a);
    torso.rotation.x = ride ? -0.427 : -effort * (0.059 + 0.08 * brisk + 0.016 * sin(2 * a)) + 0.009 * still;
    torso.rotation.y = ride ? 0 : 0.081 * effort * cos(a);
    torso.rotation.z = ride ? 0.043 * effort * sin(pedalAngle) : 0.029 * effort * sin(a);
    head.rotation.x = ride ? 0.37 : 0.017 * effort * cos(2 * a) + 0.011 * still;
    head.rotation.y =
      (robot ? 0.22 * sin(1.27 * t) : 0.082 * sin(1.46 * t + variant) - torso.rotation.y) +
      T.MathUtils.clamp(turn * 0.16, -0.29, 0.29);
    head.rotation.z = -0.7 * torso.rotation.z;
    if (!robot && !ride) {
      head.rotation.x += phone ? -0.32 : 0.049 + 0.026 * sin(t * 1.78 + variant);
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
          arm.rotation.x *= 0.78 + 0.09 * cos(variant * 8);
          arm.rotation.z += s * (0.017 * effort * sin(a - 0.08));
          elbow.rotation.x += 0.031 * sin(t * 1.8 + variant) - 0.055;
          hand.rotation.x = 0.061 * sin(a - 0.28) * effort - 0.063;
          if (tote && s === 1) {
            arm.rotation.x *= 0.35;
            arm.rotation.z = 0.263;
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
      const y = ride
        ? 0.404 + s * 0.155 * cos(pedalAngle)
        : 0.091 + effort * lift * (0.112 + 0.071 * brisk + 0.026 * cos(pi * swing));
      const z = ride
        ? 0.093 + s * 0.155 * sin(pedalAngle)
        : 0.34 * effort * (u < 1 ? 2 * u - 1 : cos(pi * swing));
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
      if (!ride) foot.rotation.x += effort * lift * (-0.17 - 0.34 * cos(pi * swing));
    }
  });
}

function traffic(rig, bus, variant) {
  const { base, joint, box, cyl, rod, part, loft, badge, finish } = rig;
  const wheels = [];
  const tire = bus ? 0.487 : 0.327,
    halfWidth = bus ? 1.25 : 0.92;
  const glass = 0x375366,
    glass2 = 0x456579,
    light = 0xfff3bc;
  box(base, ink, 0, bus ? 0.48 : 0.312, 0, halfWidth * 1.8, bus ? 0.36 : 0.301, bus ? 10.27 : 4.11, 0.093);
  for (const s of [-1, 1])
    for (const z of bus ? [-3.229, 3.017] : [-1.447, 1.411]) {
      const wheel = joint(base, s * (halfWidth - 0.096), tire, z);
      wheels.push(wheel);
      cyl(wheel, 0x22242a, 0, 0, 0, tire, 0.219, X, 24);
      if (!bus) {
        const disk = unique('alloy', () => {
          const g = new T.CircleGeometry(0.228, 24),
            uv = g.attributes.uv;
          for (let i = 0; i < uv.count; i++)
            uv.setXY(i, (1536 + 256 * uv.getX(i)) / 2048, 1 - (80 + 256 * (1 - uv.getY(i))) / 1024);
          g.userData.decal = true;
          return g;
        });
        part(wheel, 0xffffff, disk, s * 0.114, 0, 0, 1, 1, 1, [0, s * half, 0]);
        continue;
      }
      cyl(wheel, steel, s * 0.11, 0, 0, tire * 0.661, 0.026, X, 16);
      cyl(wheel, 0x9c9fa0, s * 0.122, 0, 0, tire * 0.582, 0.03, X, 18);
      cyl(wheel, 0x585b60, s * 0.127, 0, 0, tire * 0.5, 0.03, X, 16);
      cyl(wheel, 0xc0beb5, s * 0.134, 0, 0, tire * 0.452, 0.027, X, 18);
      cyl(wheel, carbon, s * 0.145, 0, 0, tire * 0.226, 0.022, X, 14);
      for (let i = 0; i < 10; i++) {
        const a = (i * tau) / 10;
        cyl(wheel, carbon, s * 0.147, tire * 0.357 * cos(a), tire * 0.357 * sin(a), tire * 0.056, 0.012, X, 6);
      }
    }
  if (bus) {
    const paint = variant === 0 ? 0x3479bf : 0x56a846;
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
    badge(base, 'bus', 0, 2.624, -5.397, 2.139, 0.314, pi);
    badge(base, 'windshield', 0, 1.834, -5.396, 2.139, 1.203, pi);
    badge(base, 'side', 0, 2.147, 5.4, 1.92, 0.96);
    badge(base, 'line', -0.51, 2.369, 5.411, 0.739, 0.373);
    for (const s of [-1, 1]) {
      badge(base, 'plate', 0, 0.612, s * 5.378, 0.505, 0.183, s === 1 ? 0 : pi);
      badge(base, 'line', 1.266 * s, 1.805, -1.917, 0.865, 0.42, s * half);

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
    for (let i = 0; i < 3; i++) box(base, steel, 0, 0.843 + i * 0.052, -5.373, 1.217, 0.019, 0.01);
    box(base, fog, 0, 1.073, -5.346, 2.171, 0.038, 0.031);
    badge(base, 'seoul', 0, 1.401, 5.359, 1.03, 0.211);
  } else {
    const paint = [0xd88044, 0xf0f3f2, 0x4a515e][variant];
    // Lowered nose, pinched doors and raised haunches on a fastback.
    const profile = [
      [-2.265, 0.66, 0.134, -0.474, 0.68],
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
    loft(base, paint, profile, 32, 0.54, Z);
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
          const U = side ? (z + 1.26) / 3.12 : a / 1.74 + 0.5;
          const V = side ? r : i < 5 ? (z + 1.26) / 1.09 : i > 7 ? (1.87 - z) / 1.29 : 1;
          uv.push((u + 5 + U * (w - 10)) / 2048, 1 - (v + 6 + (1 - V) * (h - 12)) / 1024);
          tint.push(side ? 0.76 : 0.98);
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
      box(base, carbon, s * 0.893, 0.606, 0.223, 0.008, 0.473, 0.008);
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
        badge(base, 'seoul', s * 0.901, 0.586, -0.47, 0.487, 0.133, s * half);
      }
      badge(base, 'plate', 0, 0.461, s === 1 ? 2.261 : -2.277, 0.427, 0.132, s === 1 ? 0 : pi);
      box(base, carbon, s * 0.654, 0.657, -2.204, 0.348, 0.085, 0.059, 0.018, [0, s * -0.33, 0]);
      box(base, pearl, s * 0.639, 0.679, -2.232, 0.354, 0.024, 0.023, 0.009, [0, s * -0.33, 0]);
      rod(base, light, [s * 0.792, 0.685, -2.179], [s * 0.87, 0.732, -1.952], 0.014, 6);
      box(base, carbon, s * 0.665, 0.435, -2.239, 0.193, 0.13, 0.052, 0.021, [0, s * -0.25, 0]);
      box(base, fog, s * 0.664, 0.421, -2.269, 0.166, 0.018, 0.015);
      box(base, carbon, s * 0.621, 0.78, 2.211, 0.4, 0.091, 0.073, 0.026);
      badge(base, 'red', s * 0.641, 0.78, 2.25, 0.38, 0.054);
      rod(base, rose, [s * 0.821, 0.786, 2.2], [s * 0.884, 0.818, 1.963], 0.022, 5);
      box(base, carbon, s * 0.546, 0.316, 2.207, 0.208, 0.059, 0.072, 0.02);
    }
    box(base, carbon, 0, 0.471, -2.247, 1.064, 0.226, 0.049, 0.02);
    for (let i = 0; i < 4; i++) box(base, steel, 0, 0.386 + i * 0.048, -2.274, 1.042, 0.009, 0.005);
    box(base, pearl, 0, 0.668, -2.252, 0.95, 0.014, 0.015);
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
