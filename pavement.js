// Render-only material library. All measurements are metres. Textures are
// baked once so the CPU sensor camera and the WebGL view share every detail.
// The source photographs and attribution are listed in NOTICES.txt.
import * as T from 'three';
import { rng } from './layout.js';

function tile(w, h, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const c = canvas.getContext('2d');
  draw(c, w, h);
  const t = new T.CanvasTexture(canvas);
  t.colorSpace = T.SRGBColorSpace;
  t.wrapS = t.wrapT = T.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

// Periodic low-frequency noise with no seam across a tile boundary.
function patina(c, size, amount, rand, count = 8) {
  const side = count + 1;
  const table = new Float32Array(side * side);
  for (let y = 0; y <= count; ++y)
    for (let x = 0; x <= count; ++x)
      table[y * side + x] = x === count ? table[y * side] : y === count ? table[x] : rand() - 0.5;
  const image = c.getImageData(0, 0, size, size),
    pixels = image.data;
  let p = 0;
  for (let j = 0; j < size; ++j) {
    const v = (j * count) / size,
      b = Math.floor(v),
      fy = v - b;
    const yy = fy * fy * (3 - 2 * fy);
    for (let i = 0; i < size; ++i) {
      const u = (i * count) / size,
        a = Math.floor(u),
        fx = u - a;
      const xx = fx * fx * (3 - 2 * fx),
        k = b * side + a;
      const f = table[k] * (1 - xx) + table[k + 1] * xx;
      const g = table[k + side] * (1 - xx) + table[k + side + 1] * xx;
      const l = amount * (f + (g - f) * yy);
      pixels[p++] += l;
      pixels[p++] += l;
      pixels[p++] += l;
      p++;
    }
  }
  c.putImageData(image, 0, 0);
}

function granite(c, w, h, photo, r) {
  // Split-face granite. Randomize the crop and direction, so that seams in
  // the source sample don't run continuously over the grout on the plaza.
  const rw = 96,
    rh = 64;
  c.fillStyle = '#676666';
  c.fillRect(0, 0, w, h);
  for (let j = 0; j < h / rh; ++j) {
    const y = j * rh;
    const offset = j % 2 ? -0.5 : 0;
    for (let i = 0; i < w / rw; ++i) {
      const x = (i + offset) * rw;
      const sx = 9 + 154 * Math.floor(r() * 5),
        sy = 9 + 154 * Math.floor(r() * 5);
      const shade = r(),
        tone = r(),
        rotated = r() < 0.5;
      const edge = 0.55 + r() * 0.7;
      // Chipped edge and worn line on the sun-facing bevel, with occasional
      // fine deposits collected along one end of a joint.
      const chips = Array.from({ length: 6 }, () => [r() * rw, r() * 1.5, r() * 3 + 0.4, r()]);
      const block = (a) => {
        c.save();
        c.translate(a, y);
        c.save();
        if (rotated) {
          c.translate(rw - edge, rh - edge);
          c.rotate(Math.PI);
        }
        c.drawImage(photo, sx, sy, 132, 113, 0, 0, rw - edge, rh - edge);
        c.restore();
        c.fillStyle = tone < 0.21 ? '#fbf4e315' : tone < 0.33 ? '#45424b2d' : '#64657409';
        c.fillRect(0, 0, rw - edge, rh - edge);
        if (shade < 0.13) {
          c.fillStyle = '#2b374328';
          c.fillRect(0, 0, rw - edge, rh - edge);
        }
        c.fillStyle = '#fffee339';
        c.fillRect(0, 0, rw - edge, 1);
        c.fillRect(0, 0, 1, rh - edge);
        const mist = c.createLinearGradient(0, 0, 0, rh);
        mist.addColorStop(0, '#2c241b09');
        mist.addColorStop(0.09, '#2c241b00');
        mist.addColorStop(0.89, '#2c241b00');
        mist.addColorStop(1, shade < 0.24 ? '#372d2149' : '#312d2728');
        c.fillStyle = mist;
        c.fillRect(0, 0, rw - edge, rh - edge);
        for (const [p, d, t, l] of chips) {
          c.fillStyle = l < 0.58 ? '#4a453e52' : '#fff7df6f';
          c.fillRect(p, l < 0.58 ? rh - d - 1 : 0, t, d);
        }
        c.restore();
      };
      block(x);
      if (x < 0) block(x + w);
    }
  }
  patina(c, w, 19, r, 5);
  patina(c, w, 13, r, 16);
  patina(c, w, 9, r, 53);
  // Mineral spots, occasional embedded gravel, and fine mica flecks.
  for (let i = 0; i < 5500; i++) {
    const x = r() * w,
      y = r() * h;
    c.fillStyle = i % 3 ? '#38373553' : '#fef6dd67';
    c.fillRect(x, y, 0.45 + r() * 1.7, 0.5 + r());
    if (i % 17 === 0) {
      c.fillStyle = '#43414126';
      c.fillRect(x - 1, y - 1, 2 + r() * 3, 1 + r() * 2);
    }
  }
}
function asphalt(c, w, h, photo, r, paint = false) {
  c.drawImage(photo, 0, 0, w, h);
  patina(c, w, 15, r, 7);
  patina(c, w, 9, r, 20);
  const img = c.getImageData(0, 0, w, h),
    pixels = img.data;
  const paths = new Float32Array(w);
  for (let i = 0; i < w; ++i) {
    // Two wheel paths either side of each lane axis.
    const u = Math.abs(((i / (w / 2)) % 1) - 0.5);
    paths[i] = Math.exp(-(((u - 0.236) / 0.078) ** 2));
  }
  for (let y = 0, p = 0; y < h; ++y) {
    const shift = Math.round(2.7 * Math.sin((2 * Math.PI * y) / h) + 0.9 * Math.cos((6 * Math.PI * y) / h));
    for (let x = 0; x < w; ++x, p += 4) {
      const base = pixels[p],
        grain = r() + r() - 1,
        band = paths[(x + shift + w) % w];
      const v = paint
        ? base < 46 && r() < 0.54
          ? base + 33
          : 209 + 1.28 * (base - 59) + 22 * grain - 18 * band
        : 77 + (base - 59) * 1.18 + 14 * grain - 14 * band;
      pixels[p] = v;
      pixels[p + 1] = v + 1;
      pixels[p + 2] = v + (paint ? 1 : 3);
    }
  }
  c.putImageData(img, 0, 0);
  // Fine tar repairs and abrasion. Keep most of the aggregate intact.
  for (let i = 0; i < 4; ++i) {
    const path = [];
    let x = (r() * 0.5 + 0.25) * w,
      y = (r() * 0.5 + 0.25) * h;
    const dx = r() * 3 - 1.5;
    for (let k = 0; k < 38; ++k) {
      path.push([x, y]);
      x += dx + (r() - 0.5) * 6;
      y += r() * 4;
    }
    for (const [width, ink] of [
      [3.9, '#897f7424'],
      [1.7, '#27272991'],
      [0.74, '#211e1e9f'],
    ]) {
      c.strokeStyle = ink;
      c.lineWidth = width;
      c.beginPath();
      for (const [x, y] of path) c.lineTo(x, y);
      c.stroke();
    }
  }
  if (paint)
    for (let i = 0; i < 1300; ++i) {
      c.fillStyle = i % 7 ? '#3432344b' : '#25242a8a';
      c.fillRect(r() * w, r() * h, r() * 1.5 + 0.4, r() * 3.3 + 0.6);
    }
}
function tactile(c, w, h, r) {
  c.fillStyle = '#855a1d';
  c.fillRect(0, 0, w, h);
  const g = c.createLinearGradient(0, h, w, 0);
  g.addColorStop(0, '#c28827');
  g.addColorStop(0.65, '#e1a725');
  g.addColorStop(1, '#f0bd44');
  c.fillStyle = g;
  c.fillRect(2, 2, w - 4, h - 4);
  c.fillStyle = '#ffe276';
  c.fillRect(3, h - 5, w - 6, 2);
  c.fillRect(w - 5, 3, 2, h - 6);
  for (let y = 16; y < h; y += 32)
    for (let x = 16; x < w; x += 32) {
      c.fillStyle = '#7c511394';
      c.beginPath();
      c.arc(x - 1.4, y - 1.6, 9, 0, Math.PI * 2);
      c.fill();
      const g = c.createLinearGradient(x - 7, y - 7, x + 7, y + 7);
      g.addColorStop(0, '#8a571b');
      g.addColorStop(0.24, '#d18f24');
      g.addColorStop(0.5, '#edb743');
      g.addColorStop(0.8, '#ffdc73');
      g.addColorStop(1, '#dc982b');
      c.fillStyle = g;
      c.beginPath();
      c.arc(x, y, 8.25, 0, Math.PI * 2);
      c.fill();
    }
  patina(c, w, 15, r, 12);
}
function grate(c, w, h) {
  c.fillStyle = '#2c2824';
  c.fillRect(0, 0, w, h);
  c.fillStyle = '#827b6a';
  c.fillRect(5, 2, w - 10, h - 4);
  c.fillStyle = '#3c3c37';
  c.fillRect(10, 6, w - 20, h - 12);
  c.fillStyle = '#1e1e1d';
  c.fillRect(13, 10, w - 26, h - 20);
  for (let j = 12; j < h - 9; j += 14) {
    c.fillStyle = '#535451';
    c.fillRect(11, j, w - 22, 8);
    c.fillStyle = '#b6b09d';
    c.fillRect(11, j + 5, w - 22, 2);
  }
  c.fillStyle = '#969289';
  c.fillRect(2, 1, 3, h - 2);
  c.fillRect(w - 6, 1, 4, h - 2);
  for (let j = 0; j < 4; ++j) {
    c.fillStyle = '#3e3e3e';
    c.fillRect(j % 2 ? 6 : w - 10, j < 2 ? 10 : h - 14, 4, 4);
  }
}
function cover(c, w, h, r) {
  c.fillStyle = '#403d36';
  c.fillRect(0, 0, w, h);
  const disk = (rad, t) => {
    c.fillStyle = t;
    c.beginPath();
    c.arc(w / 2, h / 2, rad, 0, Math.PI * 2);
    c.fill();
  };
  disk(125, '#938e80');
  disk(120, '#4b4944');
  disk(115, '#202123');
  disk(109, '#746b5e');
  disk(105, '#44403c');
  c.save();
  c.translate(128, 128);
  for (let j = 40; j < 105; j += 14) {
    for (let i = 0; i < j * 0.37; ++i) {
      c.rotate((2 * Math.PI) / Math.ceil(j * 0.37));
      c.fillStyle = '#272727';
      c.fillRect(j - 5, -6, 10, 12);
      c.fillStyle = '#736f68';
      c.fillRect(j - 6, -7, 9, 12);
      c.fillStyle = '#9c988e';
      c.fillRect(j - 6, 4, 9, 1.5);
    }
  }
  c.restore();
  disk(35, '#7e786d');
  disk(32, '#44433e');
  c.fillStyle = '#bdb6a5';
  c.font = 'bold 20px sans-serif';
  c.textAlign = 'center';
  c.fillText('서울', 128, 135);
  patina(c, w, 18, r, 11);
}
export function bakeStreetMaterials(photos) {
  if (photos.granite) return;
  const r = rng(4418),
    { stone, asphalt: road } = photos;
  photos.granite = tile(960, 960, (c, w, h) => granite(c, w, h, stone.image, r));
  photos.traffic = tile(768, 768, (c, w, h) => asphalt(c, w, h, road.image, r));
  photos.paint = tile(512, 512, (c, w, h) => asphalt(c, w, h, road.image, r, true));
  photos.tactile = tile(192, 192, (c, w, h) => tactile(c, w, h, r));
  photos.grate = tile(96, 256, grate);
  photos.cover = tile(256, 256, (c, w, h) => cover(c, w, h, r));
}
