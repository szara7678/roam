import { preload } from './ground.js';
import { loadCity } from './city.js';
import { View } from './view.js';
import { areaNames as districts, caseNames as courses, statusNames as endings } from './telemetry12.js';
import { createReplay12, replayOptions12 } from './replay12-core.js';

const $ = (id) => document.getElementById(id);
const clamp = (x, low, high) => Math.max(low, Math.min(high, x));
const contacts = { map: '지도 경계', item: '장애물', person: '보행자' };
const modes = ['추적', '로봇', '상공'];
const canvas = $('stage'),
  scrub = $('scrub'),
  speed = $('speed');
const nextPaint = () =>
  new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));

function failed(error) {
  console.error(error);
  $('loading').hidden = false;
  $('message').textContent = error.message || '다시 보기를 준비하지 못했습니다.';
  $('recover').hidden = false;
  document.querySelector('progress').hidden = true;
}

async function start() {
  const options = replayOptions12(new URLSearchParams(location.search));
  const { area, course, policy, seed } = options;
  const title = districts[area] + ' · ' + courses[course];
  document.title = title + ' · ' + policy + ' · ROAM';
  $('title').textContent = title;
  $('config').textContent = 'AntBot · ' + policy + ' · 시드 ' + seed;
  $('back').href = $('recover').href = './results.html?' + new URLSearchParams(options);
  await nextPaint();
  await Promise.all([preload(), loadCity()]);
  $('message').textContent = districts[area] + '에서 60 Hz 주행 궤적을 계산하고 있습니다.';
  await nextPaint();
  const view = new View(canvas);
  const { frames, seek, result } = createReplay12(view, options);
  let playing = false,
    scan = false,
    time = 0,
    last = null,
    pending = false,
    dirty = true;
  let drag = null,
    resume = false,
    yaw = 0;
  const duration = (frames / 60).toFixed(2);
  scrub.max = String(frames);

  // An animation frame is requested only when playing or after a UI change.
  function request() {
    if (pending || document.hidden) return;
    pending = true;
    requestAnimationFrame((now) => {
      pending = false;
      try {
        update(now);
      } catch (error) {
        playing = false;
        failed(error);
      }
    });
  }
  function invalidate() {
    dirty = true;
    request();
  }
  function setPlaying(on) {
    if (time >= frames && on) time = 0;
    playing = on;
    last = null;
    $('playIcon').setAttribute('d', playing ? 'M5 4h5v16H5zM14 4h5v16h-5z' : 'M6 3v18l15-9Z');
    $('play').setAttribute('aria-label', playing ? '일시 정지' : '재생');
    invalidate();
  }
  function jump(index) {
    time = clamp(index, 0, frames);
    last = null;
    invalidate();
  }
  function update(now) {
    if (document.hidden) return;
    const before = Math.floor(time);
    if (playing && last !== null) {
      // Advance by elapsed wall time independently of GPU/CPU frame rate.
      time = Math.min(frames, time + (now - last) * 0.06 * Number(speed.value));
    }
    last = now;
    if (playing && time >= frames) setPlaying(false);
    const index = Math.floor(time);
    if (dirty || index !== before) {
      dirty = false;
      const s = seek(index);
      view.sync(s, scan, false);
      if (view.mode === 2) view.cam.rotateZ(yaw);
      view.draw();
      scrub.value = String(index);
      $('clock').textContent = s.t.toFixed(2) + ' / ' + duration + ' s';
      scrub.setAttribute('aria-valuetext', s.t.toFixed(2) + '초');
      $('velocity').textContent = s.speed.toFixed(2);
      $('gap').textContent = Number.isFinite(s.minGap) ? s.minGap.toFixed(3) : '—';
      $('distance').textContent = s.distance.toFixed(2);
      const end = s.result;
      const status = end
        ? (contacts[end.hit] ? contacts[end.hit] + ' ' : '') + endings[end.status]
        : !playing
          ? '일시 정지'
          : s.speed < 0.04 && index > 0
            ? '정차 중'
            : '주행 중';
      if ($('status').textContent !== status) $('status').textContent = status;
      $('status').toggleAttribute('data-warn', !!end && end.status !== 'success');
    }
    if (playing) request();
  }
  function camera(mode) {
    view.reset();
    view.mode = mode;
    yaw = 0;
    view.zoom = 1.55;
    view.mapHeight = 23;
    view.elev = mode === 0 ? -0.045 : 0;
    view.resize();
    $('pov').textContent = modes[mode];
    $('tip').textContent = mode === 2 ? '드래그로 회전 · 휠로 확대' : '드래그로 시점 조절 · 휠로 확대';
    $('camera').setAttribute(
      'aria-label',
      modes[mode] + ' 시점, 누르면 ' + modes[(mode + 1) % 3] + ' 시점',
    );
    invalidate();
  }
  $('camera').onclick = () => camera((view.mode + 1) % 3);
  $('play').onclick = () => setPlaying(!playing);
  $('rewind').onclick = () => jump(0);
  $('scan').onclick = () => {
    scan = !scan;
    $('scan').setAttribute('aria-pressed', String(scan));
    invalidate();
  };
  speed.onchange = () => {
    last = null;
  };
  scrub.onpointerdown = () => {
    resume = playing;
    setPlaying(false);
  };
  scrub.oninput = () => jump(Number(scrub.value));
  function finishScrub() {
    if (resume && time < frames) setPlaying(true);
    resume = false;
  }
  window.addEventListener('pointerup', finishScrub);
  window.addEventListener('pointercancel', finishScrub);
  canvas.onpointerdown = (e) => {
    if (e.button !== 0 || drag) return;
    canvas.setPointerCapture(e.pointerId);
    drag = {
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      orbit: view.orbit,
      elev: view.elev,
      yaw,
      height: view.mapHeight,
    };
  };
  canvas.onlostpointercapture = () => {
    drag = null;
  };
  canvas.onpointermove = (e) => {
    if (!drag || drag.id !== e.pointerId) return;
    const dx = e.clientX - drag.x,
      dy = e.clientY - drag.y;
    if (view.mode === 2) {
      yaw = drag.yaw + dx * 0.006;
      view.mapHeight = clamp(drag.height * Math.exp(dy * 0.006), 5, 85);
    } else {
      view.orbit = drag.orbit + dx * 0.006;
      view.elev = clamp(drag.elev - dy * 0.004, view.mode === 0 ? -0.265 : -1.1, 0.95);
    }
    invalidate();
  };
  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      const factor = Math.exp(clamp(e.deltaY * (e.deltaMode === 0 ? 0.001 : 0.025), -0.4, 0.4));
      if (view.mode === 2) view.mapHeight = clamp(view.mapHeight * factor, 5, 85);
      else if (view.mode === 0) view.zoom = clamp(view.zoom * factor, 0.55, 3.6);
      else {
        view.cam.fov = clamp(view.cam.fov * factor, 25, 95);
        view.cam.updateProjectionMatrix();
      }
      invalidate();
    },
    { passive: false },
  );
  window.addEventListener('resize', () => {
    view.resize();
    invalidate();
  });
  document.addEventListener('visibilitychange', () => {
    last = null;
    if (!document.hidden) invalidate();
  });
  document.addEventListener('keydown', (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey || e.target.matches?.('select,input')) return;
    if (e.code === 'Space' && !e.target.matches?.('button,a')) setPlaying(!playing);
    else if (e.code === 'KeyC') $('camera').click();
    else if (e.code === 'KeyL') $('scan').click();
    else if (e.code === 'Home') jump(0);
    else if (e.code === 'ArrowLeft') jump(Math.floor(time) - (e.shiftKey ? 1 : 60));
    else if (e.code === 'ArrowRight') jump(Math.floor(time) + (e.shiftKey ? 1 : 60));
    else return;
    e.preventDefault();
  });
  camera(0);
  $('title').textContent = title + ' · ' + (result.wet ? '젖은 노면' : '마른 노면');
  $('loading').hidden = true;
  setPlaying(!matchMedia('(prefers-reduced-motion: reduce)').matches);
}

start().catch(failed);
