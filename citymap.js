// Region selector for the active offline archive. Global coordinates, x east, z south.
import {
  createElement,
  X,
  Search,
  Map as MapIcon,
  ArrowRight,
  Plus,
  Minus,
  Scan,
  LocateFixed,
  MapPin,
  Check,
} from 'lucide';
import { translate, matchLocation } from './locale.js';
import seoulDistricts from './citydata/districts.json' with { type: 'json' };
import seoulOverview from './citydata/overview.json' with { type: 'json' };
import {regionLinks, active, gps, project, names as regionTitle} from './regions/runtime.js';
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const geo = (x,z)=>{const [lat,lon]=gps(x,z);return {lat,lon}};
const ico = (node) => createElement(node).outerHTML;
const color = '#46f2cc';

let current;
export function closeCity() {
  if (current?.open) current.close();
}

function trace(path, points, close = true) {
  if (!points.length) return;
  path.moveTo(...points[0]);
  for (let i = 1; i < points.length; i++) path.lineTo(...points[i]);
  if (close) path.closePath();
}
function polygon(f) {
  const path = new Path2D();
  trace(path, f.p);
  for(const part of f.extra||[]) trace(path,part);
  for (const ring of f.holes || []) trace(path, ring);
  return path;
}
function centroid(p) {
  let s = 0,
    x = 0,
    z = 0;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const [a, b] = p[i],
      [c, d] = p[j],
      r = a * d - b * c;
    x += (a + c) * r;
    z += (b + d) * r;
    s += r;
  }
  return [x / (s * 3), z / (s * 3)];
}
function roadPaths(features, rank) {
  const result = new Map();
  for (const f of features) {
    const r = rank(f);
    if (!result.has(r)) result.set(r, new Path2D());
    trace(result.get(r), f.p, false);
  }
  return result;
}
function prepareOverview() {
  const districts=active.districts||seoulDistricts, overview=active.overview||seoulOverview;
  const districts2 = districts.map((d) => ({ ...d, path: polygon(d), c: centroid(d.p) }));
  // Keep the Jongno and Jung-gu labels clear of the Gwanghwamun starting marker.
  const nudges = {
    종로구: [-420, -470],
    서대문구: [-370, 0],
    중구: [550, 350],
    서초구: [-220, 350],
    성동구: [300, 0],
  };
  for (const d of districts2) {
    const [x, z] = nudges[d.n] || [0, 0];
    d.c[0] += x;
    d.c[1] += z;
  }
  return {
    districts: districts2,
    city: polygon(overview),
    water: overview.water.map(polygon),
    green: overview.green.map(polygon),
    roads: roadPaths(overview.roads, (r) => (r.t === 'motorway' ? 3 : r.t === 'trunk' ? 2 : 1)),
  };
}
let atlas;
export function openCity(x, z, choose, preview) {
  closeCity();
  if (current) current.remove();
  atlas = prepareOverview();
  const [west,north,east,south]=active.bounds, otherRegion=active.id!=='seoul';
  const HOME={x:(west+east)/2,z:(north+south)/2};
  const dialog = document.createElement('dialog');
  current = dialog;
  dialog.id = 'city-map';
  dialog.setAttribute('aria-labelledby', 'cm-heading');
  dialog.innerHTML = `
    <div class="cm-title">
      <div class="cm-titleicon">${ico(MapIcon)}</div>
      <div><h2 id="cm-heading">${otherRegion?regionTitle[active.id]:"서울 전역"}</h2><div class="cm-sub">${otherRegion?(active.id==='daegu'?'9개 구·군 · 시작 지점 선택':'10개 읍·면 · 시작 지점 선택'):'25개 자치구 · 시작 지점 선택'}</div></div>
      <button type="button" id="cm-close" aria-label="닫기" title="닫기 (Esc)" autofocus>${ico(X)}</button>
      ${regionLinks()}
    </div>
    <div class="cm-search">
      ${ico(Search)}<input id="cm-input" type="search" autocomplete="off" autocorrect="off" spellcheck="false" aria-label="지역, 대표 장소 또는 위도와 경도" placeholder="지역, 대표 장소 또는 위도, 경도">
    </div>
    <div class="cm-list" aria-label="행정구역"></div>
    <div class="cm-map">
      <canvas tabindex="0" aria-label="지역 지도. 원하는 지점을 누르거나 화살표 키로 선택하고 더하기와 빼기로 확대 또는 축소하세요."></canvas>
      <div class="cm-hint"><span>지도를 눌러 시작점을 지정하세요</span><b>1 × 1.24 km</b></div>
      <div class="cm-north" aria-hidden="true">N<svg viewBox="0 0 18 19"><path fill="#d7edf3" d="M9 0 0 19 9 15Z"/><path fill="#79a6b6" d="M9 0 9 15 18 19Z"/></svg></div>
      <div class="cm-controls">
        <button id="cm-focus" aria-label="선택한 구역 확대" title="선택한 구역 확대">${ico(LocateFixed)}</button>
        <button id="cm-fit" aria-label="지역 전체 보기" title="지역 전체 보기">${ico(Scan)}</button>
        <button id="cm-in" aria-label="확대" title="확대">${ico(Plus)}</button>
        <button id="cm-out" aria-label="축소" title="축소">${ico(Minus)}</button>
      </div>
      <a class="cm-credit" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">© OpenStreetMap contributors</a>
      <span class="cm-scale"></span>
      <div role="status" class="cm-note" hidden></div>
    </div>
    <div class="cm-bottom">
      <div class="cm-place" aria-live="polite"><b>${ico(MapPin)}<span id="cm-label"></span></b><small id="cm-gps"></small></div>
      <button type="button" class="primary" id="cm-go">여기서 시작 ${ico(ArrowRight)}</button>
    </div>`;
  document.body.append(dialog);
  const $ = (s) => dialog.querySelector(s);
  const canvas = $('canvas'),
    ctx = canvas.getContext('2d'),
    hit = document.createElement('canvas').getContext('2d');
  const list = $('.cm-list'),
    input = $('#cm-input'),
    info = $('.cm-note');
  const districtAt = (x, z) => atlas.districts.find((d) => hit.isPointInPath(d.path, x, z));
  const seed = atlas.districts.find((d) => d.n === '종로구') || atlas.districts[0];
  const initial = districtAt(x, z);
  let selected,
    hover = null,
    zoom = 1,
    cx = HOME.x,
    cz = HOME.z,
    w = 0,
    h = 0,
    fit = 1,
    raf = 0,
    delay = 0,
    previewTimer = 0,
    detail = null;
  const s = () => zoom * fit;
  const pixel = (x, z) => [(x - cx) * s() + w / 2, (z - cz) * s() + h / 2];
  const world = (a, b) => [(a - w / 2) / s() + cx, (b - h / 2) / s() + cz];
  const drawSoon = () => {
    if (!raf) raf = requestAnimationFrame(paint);
  };
  function flash(msg) {
    clearTimeout(delay);
    info.textContent = msg;
    info.hidden = false;
    delay = setTimeout(() => (info.hidden = true), 2300);
  }
  function resize() {
    const rect = canvas.getBoundingClientRect();
    if (rect.width < 1 || rect.height < 1) return;
    w = rect.width;
    h = rect.height;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    fit = Math.min((w - (w > 560 ? 88 : 30)) / (east-west), (h - (h > 390 ? 84 : 58)) / (south-north));
    fit = Math.max(0.001, fit);
    drawSoon();
  }
  function loadDetail() {
    if (!preview || detail || !dialog.open || zoom < 3) return;
    clearTimeout(previewTimer);
    previewTimer = setTimeout(() => {
      if (!dialog.open || zoom < 3) return;
      try {
        const g = preview({ x: selected.x, z: selected.z });
        if (!g?.buildings) return;
        const paths = {};
        for (const f of [...g.areas, ...g.buildings]) {
          const k = f.h ? 'building' : f.t;
          (paths[k] ??= []).push(polygon(f));
        }
        const roads = roadPaths(g.roads, (r) =>
          r.crossing ? 'cross' : /footway|path|pedestrian|cycleway|steps/.test(r.t) ? 'path' : Math.round(r.w),
        );
        detail = { paths, roads };
        drawSoon();
      } catch {
        /* Low-resolution map remains usable when local tiles are not ready. */
      }
    }, 80);
  }
  function paint() {
    raf = 0;
    if (!dialog.open || !w || !selected) return;
    const scale = s(),
      dpr = canvas.width / w;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.save();
    ctx.translate(w / 2 - cx * scale, h / 2 - cz * scale);
    ctx.scale(scale, scale);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    function fill(path, col) {
      ctx.fillStyle = col;
      ctx.fill(path, 'evenodd');
    }
    function stroke(path, col, pixels) {
      ctx.strokeStyle = col;
      ctx.lineWidth = pixels / scale;
      ctx.stroke(path);
    }
    const [xl, zt] = world(0, 0),
      [xr, zb] = world(w, h),
      step = scale < 0.03 ? 2000 : scale < 0.1 ? 1000 : scale < 0.25 ? 500 : 100;
    const grid = new Path2D();
    for (let i = Math.floor(xl / step) * step; i < xr; i += step) {
      grid.moveTo(i, zt);
      grid.lineTo(i, zb);
    }
    for (let i = Math.floor(zt / step) * step; i < zb; i += step) {
      grid.moveTo(xl, i);
      grid.lineTo(xr, i);
    }
    stroke(grid, '#627f9733', 0.7);
    fill(atlas.city, '#273e50');
    ctx.save();
    ctx.clip(atlas.city);
    for (const f of atlas.green) fill(f, '#2b554f');
    for (const f of atlas.water) fill(f, '#246994');
    for (const [r, p] of atlas.roads)
      stroke(p, r > 1 ? '#9cbbd16a' : '#a3bdcd43', Math.max(0.7, Math.min(6, scale * 25)) * (0.7 + 0.24 * r));
    for (const d of atlas.districts) stroke(d.path, '#82a3b478', 0.75);
    if (hover && hover !== selected.area) fill(hover.path, '#80c1d12c');
    fill(selected.area.path, '#12e2b33a');
    ctx.restore();
    stroke(atlas.city, '#819cab', 1.15);
    stroke(selected.area.path, '#46f2ccbb', 1.65);
    const left = Math.round(selected.x / 10) * 10 - 500,
      top = Math.round(selected.z / 10) * 10 - 620;
    const frame = new Path2D();
    frame.rect(left, top, 1000, 1240);
    if (detail && zoom >= 3) {
      ctx.save();
      ctx.clip(frame);
      fill(frame, '#1e3240');
      for (const [k, c] of [
        ['plaza', '#536775'],
        ['green', '#265747'],
          ['field','#6d754a'],
        ['water', '#206895'],
        ['building', '#42596a'],
      ]) {
        for (const p of detail.paths[k] || []) fill(p, c);
      }
      for (const [r, p] of detail.roads) {
        const t = r === 'path',
          cross = r === 'cross';
        stroke(
          p,
          cross ? '#a9f0df' : t ? '#7ca8ad' : '#8ca6b6',
          Math.max(t ? 0.7 : 1, (t ? 2 : cross ? 3.5 : r) * scale),
        );
      }
      ctx.restore();
    } else fill(frame, '#49ffd239');
    stroke(frame, color, 1.7);
    ctx.restore();

    const [px, pz] = pixel(selected.x, selected.z);
    const occupied = [
      [px - 8, pz - 9, px + 8, pz + 9],
      [w - 54, h - 218, w, h - 25],
    ];
    const size = w < 500 || h < 400 ? 10.5 : w < 760 ? 12 : 13;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'center';
    ctx.lineJoin = 'round';
    const stack = [selected.area, ...atlas.districts.filter((d) => d !== selected.area)];
    for (const d of stack) {
      const isSelected = d === selected.area;
      let [u, v] = pixel(...d.c);
      if (zoom > 5) continue;
      const fs = size + (isSelected ? 1 : 0);
      ctx.font = (isSelected ? '800 ' : '650 ') + fs + 'px "Pretendard","Noto Sans KR",system-ui,sans-serif';
      const labelText = translate(d.n, document.documentElement.lang);
      const ww = ctx.measureText(labelText).width / 2 + 2,
        hh = fs * 0.65;
      if (u < ww || u > w - ww || v < hh || v > h - hh) continue;
      if (isSelected && Math.abs(px - u) < ww + 12 && Math.abs(pz - v) < hh + 14) v = pz - hh - 16;
      if (occupied.some(([a, b, c, e]) => u + ww > a && u - ww < c && v + hh > b && v - hh < e)) continue;
      occupied.push([u - ww, v - hh, u + ww, v + hh]);
      ctx.strokeStyle = '#102937da';
      ctx.lineWidth = 3.5;
      ctx.strokeText(labelText, u, v);
      ctx.fillStyle = isSelected ? '#78ffdc' : '#eff7fa';
      ctx.fillText(labelText, u, v);
    }
    ctx.beginPath();
    ctx.arc(px, pz, 10, 0, Math.PI * 2);
    ctx.fillStyle = '#18ffc330';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(px, pz, 5, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.strokeStyle = '#09242a';
    ctx.lineWidth = 2;
    ctx.stroke();
    const metres = [10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000].filter((a) => a * scale < 94).pop() || 10;
    const label = $('.cm-scale');
    label.textContent = metres >= 1000 ? metres / 1000 + ' km' : metres + ' m';
    label.style.width = metres * scale + 'px';
    $('#cm-out').disabled = zoom <= 1;
    $('#cm-in').disabled = zoom >= 156;
  }
  function setView(a, b, k) {
    zoom = clamp(k, 1, 156);
    cx = zoom === 1 ? HOME.x : clamp(a, west,east);
    cz = zoom === 1 ? HOME.z : clamp(b,north,south);
    loadDetail();
    drawSoon();
  }
  function zoomAt(k, u, v, anchor = world(u, v)) {
    k = clamp(k, 1, 156);
    setView(anchor[0] - (u - w / 2) / (fit * k), anchor[1] - (v - h / 2) / (fit * k), k);
  }
  function focus() {
    const target = Math.min((w * 0.78) / 1000, (h * 0.72) / 1240) / fit;
    setView(selected.x, selected.z, target);
  }
  function updateSelection(a, b, area, station, go = false) {
    if (!area) {
      flash('지역 경계 안에서 선택해 주세요.');
      return;
    }
    clearTimeout(previewTimer);
    detail = null;
    info.hidden = true;
    selected = { x: +a.toFixed(2), z: +b.toFixed(2), area, n: area.n, station, ...geo(a, b) };
    $('#cm-label').textContent = area.n + ' · ' + station;
    $('#cm-gps').textContent = selected.lat.toFixed(5) + '° N  ' + selected.lon.toFixed(5) + '° E';
    for (const row of list.querySelectorAll('button'))
      row.setAttribute('aria-pressed', String(row.dataset.name === area.n));
    if (go) setView(a, b, Math.max(1.9, zoom));
    else {
      loadDetail();
      drawSoon();
    }
  }
  function atPoint(a, b, go = false) {
    const area = districtAt(a, b);
    updateSelection(a, b, area, '직접 지정', go);
  }
  function search() {
    const q = input.value.trim().replace(/\s+/g, '');
    list.replaceChildren();
    const coord = input.value.trim().match(/^(\d+(?:\.\d+)?)[,\s]+(\d+(?:\.\d+)?)$/);
    function row(title, desc, area, activate) {
      const button = document.createElement('button');
      button.dataset.name = area.n;
      button.innerHTML = '<span><b></b><small></small></span>' + ico(Check);
      button.querySelector('b').textContent = title;
      button.querySelector('small').textContent = desc;
      button.setAttribute('aria-pressed', String(area.n === selected?.n));
      button.onclick = () => {
        input.blur();
        activate();
      };
      list.append(button);
    }
    if (coord) {
      const [a,b]=project(+coord[1],+coord[2]),
        area = districtAt(a, b);
      if (area)
        row(area.n, '입력한 좌표', area, () => {
          atPoint(a, b);
          focus();
        });
    } else {
      for (const d of atlas.districts) {
        if (q && !matchLocation(q, d.n, d.station)) continue;
        row(d.n, d.station, d, () => {
          updateSelection(d.x, d.z, d, d.station, true);
        });
      }
    }
    if (!list.children.length) {
      const box = document.createElement('div');
      box.className = 'cm-empty';
      box.textContent = coord
        ? '지역 경계 밖의 좌표입니다.'
        : '지역이나 장소를 검색하세요.';
      list.append(box);
    }
    list.scrollTop = 0;
    list.scrollLeft = 0;
  }
  input.oninput = search;
  input.onkeydown = (e) => {
    if (e.key === 'Enter' && !e.isComposing) list.querySelector('button')?.click();
  };
  $('#cm-go').onclick = () => {
    const { area, ...position } = selected;
    dialog.close('go');
    choose(position);
  };
  $('#cm-close').onclick = () => dialog.close();
  $('#cm-fit').onclick = () => setView(HOME.x, HOME.z, 1);
  $('#cm-focus').onclick = focus;
  $('#cm-in').onclick = () => setView(selected.x, selected.z, zoom * 1.6);
  $('#cm-out').onclick = () => setView(cx, cz, zoom / 1.6);
  const pointers = new Map();
  const local = (e) => {
    const b = canvas.getBoundingClientRect();
    return [e.clientX - b.left, e.clientY - b.top];
  };
  let dragged = false,
    dragStart,
    pinch;
  const gesture = () => {
    const [[a, b], [c, d]] = [...pointers.values()];
    return [(a + c) / 2, (b + d) / 2, Math.max(1, Math.hypot(a - c, b - d))];
  };
  canvas.onpointerdown = (e) => {
    if (e.button !== 0) return;
    const p = local(e);
    canvas.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, p);
    if (pointers.size === 1) {
      dragged = false;
      dragStart = p;
    }
    if (pointers.size === 2) {
      const [a, b, d] = gesture();
      dragged = true;
      pinch = { anchor: world(a, b), d, zoom };
    }
  };
  canvas.onpointermove = (e) => {
    const [a, b] = local(e),
      last = pointers.get(e.pointerId);
    if (!last) {
      if (e.pointerType === 'mouse') {
        const d = districtAt(...world(a, b));
        if (d !== hover) {
          hover = d;
          drawSoon();
        }
      }
      return;
    }
    pointers.set(e.pointerId, [a, b]);
    if (pointers.size === 2) {
      const [u, v, d] = gesture();
      zoomAt((pinch.zoom * d) / pinch.d, u, v, pinch.anchor);
      return;
    }
    if (pointers.size > 2) return;
    if (Math.hypot(a - dragStart[0], b - dragStart[1]) > 5) dragged = true;
    if (dragged) {
      canvas.classList.add('cm-drag');
      setView(cx - (a - last[0]) / s(), cz - (b - last[1]) / s(), zoom);
    }
  };
  canvas.onpointerleave = () => {
    hover = null;
    drawSoon();
  };
  canvas.onpointerup = (e) => {
    const wasDown = pointers.delete(e.pointerId);
    canvas.classList.remove('cm-drag');
    if (wasDown && !dragged) atPoint(...world(...local(e)));
  };
  canvas.onpointercancel = (e) => {
    pointers.delete(e.pointerId);
    dragged = true;
    canvas.classList.remove('cm-drag');
  };
  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      zoomAt(zoom * Math.exp(clamp(-e.deltaY * (e.deltaMode === 1 ? 0.043 : 0.0024), -0.6, 0.6)), ...local(e));
    },
    { passive: false },
  );
  canvas.onkeydown = (e) => {
    if (['+', '=', '-'].includes(e.key)) setView(selected.x, selected.z, zoom * (e.key === '-' ? 1 / 1.5 : 1.5));
    else if (e.key.startsWith('Arrow')) {
      e.preventDefault();
      const step = e.shiftKey ? 100 : 10;
      atPoint(
        selected.x + (e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0),
        selected.z + (e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0),
      );
    }
  };
  dialog.addEventListener('keydown', (e) => e.stopPropagation());
  dialog.addEventListener('keyup', (e) => e.stopPropagation());
  const observer = new ResizeObserver(resize);
  dialog.addEventListener(
    'close',
    () => {
      clearTimeout(delay);
      clearTimeout(previewTimer);
      cancelAnimationFrame(raf);
      observer.disconnect();
      dialog.remove();
      if (current === dialog) current = null;
    },
    { once: true },
  );
  dialog.showModal();
  search();
  if (initial)
    updateSelection(
      x,
      z,
      initial,
      Math.hypot(x - initial.x, z - initial.z) < 0.05 ? initial.station : '현재 위치',
    );
  else updateSelection(seed.x, seed.z, seed, seed.station);
  resize();
  observer.observe(canvas);
}
