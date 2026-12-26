import { unzipSync, unzlibSync, strFromU8 } from 'fflate';
import { classes, preview } from '../sensors.js';
const el = (id) => document.getElementById(id),
  decode = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
let rows,
  files,
  index = 0,
  frame = null,
  px = 160,
  py = 90,
  timer = 0,
  request = 0;
const sample = APP_DATA;
const channels = ['rgb', 'depth', 'semantic'];
function raw(arr, bpp) {
  const dv = new DataView(arr.buffer, arr.byteOffset, arr.byteLength);
  if (
    dv.getUint32(0) !== 0x89504e47 ||
    dv.getUint32(16) !== 320 ||
    dv.getUint32(20) !== 180 ||
    arr[24] !== 8 * bpp ||
    arr[25] !== 0
  )
    throw Error('ROAM 320×180 PNG가 필요합니다.');
  let p = 8;
  const pieces = [];
  while (p + 12 <= arr.length) {
    const n = dv.getUint32(p);
    if (dv.getUint32(p + 4) === 0x49444154) pieces.push(arr.subarray(p + 8, p + 8 + n));
    p += n + 12;
  }
  const packed = new Uint8Array(pieces.reduce((n, q) => n + q.length, 0));
  p = 0;
  for (const q of pieces) {
    packed.set(q, p);
    p += q.length;
  }
  const data = unzlibSync(packed, { out: new Uint8Array(180 * (1 + 320 * bpp)) }),
    out = bpp === 2 ? new Uint16Array(57600) : new Uint8Array(57600);
  for (let i = 0, k = 0, j = 0; i < 180; i++) {
    if (data[k++] !== 0) throw Error('지원하지 않는 PNG 필터입니다.');
    for (let x = 0; x < 320; x++) out[j++] = bpp === 2 ? (data[k++] << 8) | data[k++] : data[k++];
  }
  return out;
}
function stop() {
  clearInterval(timer);
  timer = 0;
  el('play').textContent = '재생';
}
function fail(e) {
  stop();
  el('err').textContent = '가져오기 오류　' + e.message;
}
async function show(i) {
  const id = ++request;
  try {
    index = i;
    const row = rows[i],
      data = { depth: raw(files[row.depth], 2), semantic: raw(files[row.semantic], 1) };
    const bitmap = await createImageBitmap(new Blob([files[row.rgb]], { type: 'image/jpeg' }));
    if (id !== request) {
      bitmap.close();
      return;
    }
    data.canvas = bitmap;
    frame = data;
    el('seek').value = i;
    el('pos').textContent = row.t.toFixed(2) + ' s　·　' + (i + 1) + ' / ' + rows.length;
    const metrics = [
      ['속도', row.speed.toFixed(2) + ' m/s'],
      ['주행 접촉', row.hits + '회'],
      ['수평 LiDAR 전방', row.scan[0].toFixed(2) + ' m'],
      ['하향 LiDAR 전방', row.groundLidar?.rangesM[0].toFixed(2) + ' m'],
    ];
    el('metrics').replaceChildren(
      ...metrics.map(([k, v]) => {
        const div = document.createElement('div');
        for (const [tag, value] of [
          ['small', k],
          ['b', v],
        ]) {
          const child = document.createElement(tag);
          child.textContent = value;
          div.append(child);
        }
        return div;
      }),
    );
    inspect();
    el('err').textContent = '';
  } catch (e) {
    fail(e);
  }
}
function inspect() {
  if (!frame) return;
  const k = py * 320 + px,
    id = frame.semantic[k],
    d = frame.depth[k];
  el('inspect').textContent =
    '픽셀 (' +
    px +
    ', ' +
    py +
    ')　 ·　' +
    (classes[id]?.name || '기타') +
    '　ID ' +
    id +
    '　 ·　' +
    (d ? '광학축 거리 ' + (d / 1000).toFixed(3) + ' m' : '유효한 깊이 없음');
  for (const ch of channels) {
    const cv = el(ch);
    preview(frame, cv, ch);
    const g = cv.getContext('2d');
    g.beginPath();
    g.arc(px + 0.5, py + 0.5, 4, 0, Math.PI * 2);
    g.strokeStyle = '#0a1422';
    g.lineWidth = 2;
    g.stroke();
    g.strokeStyle = 'white';
    g.lineWidth = 1;
    g.stroke();
  }
}
for (const id of channels)
  el(id).onclick = (e) => {
    const r = e.target.getBoundingClientRect();
    px = Math.min(319, Math.floor(((e.clientX - r.x) * 320) / r.width));
    py = Math.min(179, Math.floor(((e.clientY - r.y) * 180) / r.height));
    inspect();
  };
function open(bytes, label) {
  stop();
  try {
    let total = 0;
    const next = unzipSync(bytes, {
      filter: (f) => {
        if ((total += f.originalSize) > 160e6) throw Error('압축 해제 후 160 MB까지 지원합니다.');
        return f.name === 'run.jsonl' || /^(rgb|depth|semantic)\/[0-9]+\.(png|jpg)$/.test(f.name);
      },
    });
    const list = strFromU8(next['run.jsonl'])
      .trim()
      .split('\n')
      .map((x) => JSON.parse(x))
      .filter((r) => r.rgb && r.depth && r.semantic);
    if (!list.length) throw Error('RGB·깊이·분할 영상이 있는 ROAM 데이터 세트 ZIP이 필요합니다.');
    files = next;
    rows = list;
    el('seek').max = rows.length - 1;
    for (const id of ['inside', 'outside']) el(id).classList.toggle('active', id === label);
    show(0);
  } catch (e) {
    fail(e);
  }
}
for (const id of ['inside', 'outside']) el(id).onclick = () => open(decode(sample[id]), id);
el('file').onchange = async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  if (file.size > 1e8) return fail(Error('100 MB 이하의 ZIP을 선택하세요.'));
  open(new Uint8Array(await file.arrayBuffer()), 'file');
};
el('seek').oninput = (e) => {
  stop();
  show(+e.target.value);
};
el('play').onclick = () => {
  if (timer) return stop();
  el('play').textContent = '정지';
  timer = setInterval(() => show((index + 1) % rows.length), 500);
};
open(decode(sample.outside), 'outside');
const cv = el('cloud'),
  g = cv.getContext('2d');
let yaw = 0.58,
  tilt = 0.51,
  points,
  which,
  drag = null;
function cloud(key) {
  which = key;
  const a = decode(sample[key]);
  points = new DataView(a.buffer);
  for (const id of ['truth', 'vision']) el(id).classList.toggle('active', id === key);
  el('cloudInfo').textContent =
    (key === 'truth' ? '가상 깊이 카메라와 자세' : '보정 영상과 자세에서 추정한 깊이') +
    '　·　' +
    (a.length / 20).toLocaleString('ko-KR') +
    '개 점　·　격자 5 cm';
  reset();
}
function draw() {
  const sc = +el('zoom').value * 0.49,
    c = Math.cos(yaw),
    s = Math.sin(yaw),
    a = Math.cos(tilt),
    b = Math.sin(tilt);
  const image = g.createImageData(1140, 600),
    dst = new Uint32Array(image.data.buffer),
    zbuf = new Float32Array(dst.length);
  dst.fill(0xff181006);
  zbuf.fill(-1e5);
  for (let k = 0; k < points.byteLength; k += 20) {
    const x = points.getFloat32(k, true),
      y = points.getFloat32(k + 4, true) + (which === 'truth' ? 12.3 : 8.8),
      z = points.getFloat32(k + 8, true) - 1.5;
    const lateral = x * c - y * s,
      far = x * s + y * c;
    const u = Math.round(570 + lateral * sc),
      v = Math.round(300 - (z * a + far * b) * sc);
    if (u < 1 || u >= 1138 || v < 1 || v >= 598) continue;
    const color = (points.getUint32(k + 12, true) | 0xff000000) >>> 0,
      d = z * b - far * a;
    for (let j = -1; j <= 1; j++)
      for (let i = -1; i <= 1; i++) {
        const n = (v + j) * 1140 + u + i;
        if (d > zbuf[n]) {
          zbuf[n] = d;
          dst[n] = color;
        }
      }
  }
  g.putImageData(image, 0, 0);
}
function reset() {
  yaw = 0.45;
  tilt = 0.61;
  el('zoom').value = which === 'truth' ? 86 : 118;
  draw();
}
cv.onpointerdown = (e) => {
  cv.setPointerCapture(e.pointerId);
  drag = [e.clientX, e.clientY, yaw, tilt];
};
cv.onpointermove = (e) => {
  if (!drag) return;
  yaw = drag[2] + (e.clientX - drag[0]) * 0.01;
  tilt = Math.min(1.57, Math.max(-0.4, drag[3] + (e.clientY - drag[1]) * 0.01));
  draw();
};
cv.onlostpointercapture = () => (drag = null);
el('zoom').oninput = draw;
el('reset').onclick = reset;
for (const id of ['truth', 'vision']) el(id).onclick = () => cloud(id);
cloud('truth');
