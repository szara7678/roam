import { engine, cameraAt } from './engine.js';
const $ = (id) => document.getElementById(id),
  canvas = $('image'),
  ctx = canvas.getContext('2d', { alpha: false });
let scene,
  t = 0,
  paused = true,
  points = false,
  aa = true,
  drag = null,
  shift = [0, 0],
  pending = false,
  last = 0,
  custom = null;
function schedule() {
  if (!pending) {
    pending = true;
    requestAnimationFrame(draw);
  }
}
function draw(time) {
  pending = false;
  if (!scene) return;
  if (!paused) {
    t = Math.min(1, t + Math.min(0.045, Math.max(0, time - last) / 7600));
    last = time;
    if (t >= 1) pause();
  }
  const pose = custom ? custom(t) : cameraAt(t);
  const [x, y, z] = pose.target.map((v, i) => v - pose.eye[i]),
    a = Math.atan2(x, z) + shift[0],
    b = Math.max(-1.46, Math.min(1.46, Math.atan2(y, Math.hypot(x, z)) + shift[1]));
  pose.target = pose.eye.map((v, j) => v + [Math.sin(a), Math.tan(b), Math.cos(a)][j]);
  const w =
      !paused || drag
        ? 640
        : Math.min(1152, Math.max(640, Math.round(canvas.getBoundingClientRect().width / 16) * 16)),
    h = (w * 9) / 16;
  if (canvas.width !== w) {
    canvas.width = w;
    canvas.height = h;
  }
  const pixels = scene.render(w, h, pose, aa, points);
  ctx.putImageData(new ImageData(pixels, w, h), 0, 0);
  $('time').value = String(Math.round(t * 1000));
  $('percent').textContent = Math.round(t * 100) + '%';
  $('state').textContent = scene.n.toLocaleString('ko') + '개';
  if (!paused) schedule();
}
function pause() {
  paused = true;
  $('play').textContent = t >= 1 ? '다시 재생' : '재생';
}
function seek(v) {
  t = Math.max(0, Math.min(1, v));
  pause();
  schedule();
}
$('play').onclick = () => {
  if (!paused) {
    pause();
    schedule();
    return;
  }
  if (t >= 1) t = 0;
  last = performance.now();
  paused = false;
  $('play').textContent = '정지';
  schedule();
};
$('next').onclick = () => seek(t + 0.075);
$('back').onclick = () => seek(t - 0.075);
$('time').oninput = (e) => seek(+e.target.value / 1000);
$('reset').onclick = () => {
  shift = [0, 0];
  seek(0);
};
function change() {
  $('points').setAttribute('aria-pressed', points);
  $('splats').setAttribute('aria-pressed', !points);
  $('aa').setAttribute('aria-pressed', aa);
  $('mode').textContent = points ? '가우시안 중심점' : '3D Gaussian Splatting';
  schedule();
}
$('aa').onclick = () => {
  aa = !aa;
  change();
};
$('points').onclick = () => {
  points = true;
  change();
};
$('splats').onclick = () => {
  points = false;
  change();
};
canvas.onpointerdown = (e) => {
  canvas.setPointerCapture(e.pointerId);
  drag = [e.clientX, e.clientY, ...shift];
};
canvas.onpointermove = (e) => {
  if (!drag) return;
  shift = [drag[2] + (e.clientX - drag[0]) * 0.003, drag[3] + (e.clientY - drag[1]) * 0.003];
  schedule();
};
canvas.onlostpointercapture = canvas.onpointerup = () => {
  drag = null;
  schedule();
};
window.addEventListener('keydown', (e) => {
  if (e.code === 'KeyW') seek(t + 0.03);
  if (e.code === 'KeyS') seek(t - 0.03);
});
window.onresize = schedule;
function localPose(input) {
  const data = new Float32Array(input),
    cloud = [[], [], []];
  for (let i = 0; i < data.length; i += 8 * Math.max(1, Math.floor(data.length / 80000)))
    for (let j = 0; j < 3; j++) cloud[j].push(data[i + j]);
  cloud.forEach((a) => a.sort((x, y) => x - y));
  const q = (a, f) => a[Math.floor((a.length - 1) * f)],
    target = cloud.map((a) => q(a, 0.5)),
    r = Math.max(0.5, ...cloud.map((a) => q(a, 0.86) - q(a, 0.14)));
  return (v) => ({
    target,
    eye: target.map((x, j) => x + r * [Math.sin(2 * Math.PI * v), 0.15, Math.cos(2 * Math.PI * v)][j]),
    fov: 70,
  });
}
function fail(e) {
  pause();
  $('state').textContent = '열기 실패';
  $('help').textContent = String(e.message || e);
}
$('file').onchange = async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  pause();
  try {
    if (file.size > 48000000) throw Error('48 MB 이하의 .splat을 선택하세요.');
    const buf = await file.arrayBuffer(),
      parsed = engine(buf);
    custom = localPose(buf);
    scene = parsed;
    aa = false;
    points = false;
    shift = [0, 0];
    $('title').textContent = file.name;
    $('subtitle').textContent = '기기에서 연 파일 · 중심 부근을 한 바퀴 회전합니다.';
    $('help').textContent =
      '경로 슬라이더로 회전합니다. +Y 위쪽 기준이며 파일별 축과 원점이 다를 수 있습니다.';
    document.querySelector('footer').hidden = true;
    document.querySelector('footer').style.display = 'none';
    canvas.setAttribute('aria-label', file.name);
    $('play').disabled = false;
    change();
    seek(0);
  } catch (err) {
    fail(err);
  } finally {
    e.target.value = '';
  }
};
try {
  const str = $('scan').textContent;
  if (str) {
    scene = engine(
      Uint8Array.fromBase64 ? Uint8Array.fromBase64(str) : Uint8Array.from(atob(str), (c) => c.charCodeAt(0)),
    );
    $('scan').remove();
    $('play').disabled = false;
    schedule();
  } else throw Error('기본 장면 파일이 없습니다. .splat 파일을 직접 열어주세요.');
} catch (e) {
  fail(e);
}
