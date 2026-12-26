// Synthetic image atlases shared by WebGL and the software sensor renderer.
// All compositing is deterministic and runs once, when materials are created.
import { rng } from './layout.js';

export function foliage(c, sheet, index) {
  // RGB and coverage are stored side by side. Sampling the matte independently
  // keeps bright key colours out of cutout edges and downsampled mip levels.
  const x = 512 * (index % 2),
    y = 512 * Math.floor(index / 2);
  const read = sheet.getContext('2d');
  const image = read.getImageData(x, y, 512, 512);
  const mask = read.getImageData(x + 1024, y, 512, 512).data;
  // The foliage and its painted matte are only approximately registered.
  // Suppress the flat olive background that otherwise fills the gaps between
  // twigs. A soft roll-off preserves partial coverage when mipmapped.
  const rgba = image.data, olive = index === 3 ? 57 : 66, moss = index === 3 ? 73 : 75;
  for (let i = 0; i < mask.length; i += 4) {
    const pixel = i >> 2;
    const y = pixel >> 9;
    const contrast = Math.abs(rgba[i] - olive) + Math.abs(rgba[i + 1] - moss) + Math.abs(rgba[i + 2] - 46);
    const key = Math.min(1, Math.max(0, (contrast - 5) / 24));
    const silhouette = Math.min(1, mask[i + 1] / 215);
    rgba[i + 3] = 255 * silhouette * (0.08 + 0.92 * key);
    // Skylight reaches the top of a spray. Cooler, less chromatic undersides
    // let adjacent overlapping leaf clumps read as depth instead of dark dots.
    const top = 1 - y / 511;
    const exposure = 0.93 + 0.16 * top;
    const green = rgba[i + 1];
    rgba[i] = (0.94 * rgba[i] + 0.06 * green) * exposure + 2 * top;
    rgba[i + 1] = green * exposure;
    rgba[i + 2] = (0.88 * rgba[i + 2] + 0.12 * green) * exposure + 5 * (1 - top);
  }
  c.putImageData(image, 0, 0);
}

export function glazingPlate(c, sheet, style) {
  // Each plate is rectified per floor. Office window spacing is kept in
  // phase with the physical vertical fins even when the bay count differs.
  if (![0, 1, 2, 6, 7, 8].includes(style)) return;
  const ribbon = [0, 2, 8].includes(style);
  const xs = ribbon
    ? [1, 61, 124, 185, 247, 309, 371, 434, 496, 558, 624]
    : [633, 700, 768, 838, 905, 974, 1043, 1111, 1178, 1249];
  const ys = ribbon ? [628, 787, 945, 1102, 1250] : [3, 154, 302, 451, 602];
  const alpha = [0.5, 0.81, 0.62, 0, 0, 0, 0.63, 0.35, 0.91][style];
  const r = rng(8192 + 75 * style);
  for (let row = 0; row < 8; row++) {
    const f = row % 4;
    for (let i = 0; i < 10; i++) {
      const j = (i + (row < 4 ? 3 : 0) + style) % (xs.length - 1);
      c.globalAlpha = alpha * (0.81 + r() * 0.19);
      c.drawImage(sheet, xs[j], ys[f], xs[j + 1] - xs[j], ys[f + 1] - ys[f], i * 64, row * 128, 64, 128);
    }
  }
  c.globalAlpha = 1;
}

function drawPlaza(c, sheet) {
  const r = rng(47421);
  // Sample the interior of each granite slab. The narrow, continuous
  // expansion joints are added after arranging it in a new 16 x 16 grid.
  const xs = [1, 78, 157, 236, 313, 392, 471, 550, 625],
    ys = [1, 76, 155, 234, 312, 391, 470, 549, 624];
  const step = 80;
  c.fillStyle = '#595955';
  c.fillRect(0, 0, 1280, 1280);
  for (let j = 0; j < 16; j++)
    for (let i = 0; i < 16; i++) {
      const col = Math.floor(8 * r()),
        row = Math.floor(8 * r()),
        x = i * step,
        y = j * step;
      const seam = i % 8 === 0 ? 1.08 : 0.61;
      c.drawImage(
        sheet,
        xs[col] + 3,
        ys[row] + 3,
        xs[col + 1] - xs[col] - 6,
        ys[row + 1] - ys[row] - 6,
        x + seam,
        y + 0.59,
        step - seam,
        step - 0.59,
      );
      const key = r(),
        tone = r();
      c.fillStyle =
        key < 0.09 ? '#aeaca558' : key > 0.89 ? '#e3e4df60' : tone > 0.54 ? '#cccac364' : '#d7d5cd70';
      c.fillRect(x + 1, y + 1, step - 1, step - 1);
      // Sunlit arris and occlusion on the opposite joint.
      c.fillStyle = '#fffaed65';
      c.fillRect(x + 1, y + 1, step - 1, 0.86);
      c.fillRect(x + 1, y + 1, 0.89, step - 1);
      c.fillStyle = '#272a2d43';
      c.fillRect(x, y + step - 1, step, 1.01);
      c.fillRect(x + step - 1, y, 0.84, step);
      if (tone < 0.48) {
        const stain = c.createRadialGradient(x + 5, y + 75, 1, x + 5, y + 75, r() * 30 + 6);
        stain.addColorStop(0, '#644b3614');
        stain.addColorStop(1, '#604c3600');
        c.fillStyle = stain;
        c.fillRect(x + 1, y + 1, step - 1, step - 1);
      }
      for (let n = 0; n < 5; n++) {
        c.fillStyle = r() < 0.8 ? '#3b372d56' : '#fffee463';
        c.fillRect(x + step - 1 - r() * 1.6, y + step * r(), 1.25, r() * 3.8);
      }
    }
}

export function streetSurfaces(photos) {
  if (!photos.district || photos.plazaStone) return;
  const sheet = photos.district.image;
  const granite = photos.granite;
  // Reuse the 960 square granite map and the existing CPU mip pyramid.
  const canvas = granite.image;
  const stone = canvas.getContext('2d');
  stone.save();
  stone.scale(canvas.width / 1280, canvas.height / 1280);
  drawPlaza(stone, sheet);
  stone.restore();
  granite.needsUpdate = true;
  photos.plazaStone = granite;
  const traffic = photos.traffic.image;
  const c = traffic.getContext('2d');
  const n = traffic.width;
  // Two staggered, mirrored aggregate samples per axis retain continuous
  // edges. Preserve the base asphalt's wheel tracks and mended fissures.
  c.save();
  c.globalAlpha = 0.37;
  for (let y = 0; y < 2; y++)
    for (let x = 0; x < 2; x++) {
      c.save();
      c.translate(x * n, y * n);
      c.scale(x ? -1 : 1, y ? -1 : 1);
      c.drawImage(sheet, 634, 633, 613, 613, 0, 0, n * 0.5, n * 0.5);
      c.restore();
    }
  c.restore();
  const r = rng(132);
  for (let i = 0; i < 610; i++) {
    c.fillStyle = i % 3 ? '#322e2b52' : '#ffead86b';
    c.fillRect(n * r(), n * r(), 0.58 + 1.25 * r(), 0.59 + 1.4 * r());
  }
  photos.traffic.needsUpdate = true;
}

// Rectify the four synthetic architectural plates at the mullions. The
// continuous inner runs preserve reflected towers across adjacent panes.
// Keep alternating glass stacks in phase and change blinds behind the glass.
export function elevationPass(c, atlas, style) {
  const tile = [1, 0, 2, -1, -1, -1, 3, 0, 1][style];
  if (tile == null || tile < 0) return;
  const x0 = tile % 2 ? 630 : 3;
  const courses = [
    [1, 170, 332, 492, 624], [0, 167, 332, 495, 625],
    [628, 806, 968, 1120, 1252], [627, 778, 940, 1104, 1251],
  ][tile];
  const r = rng(7181 + style);
  c.save();
  for (let floor = 0; floor < 8; floor++) {
    const j = floor % 4, v = floor * 128;
    const start = ((style * 2 + (floor < 4 ? 5 : 0)) % 8);
    for (let bay = 0; bay < 10; bay++) {
      const pane = (bay + start) % 8, x = bay * 64;
      c.globalAlpha = (style === 7 ? .53 : .91) - .13 * r();
      c.drawImage(atlas, x0 + pane * 77.35, courses[j], 77.35, courses[j+1]-courses[j],
                  x, v, 64, 128);
      c.globalAlpha = 1;
      const depth = c.createLinearGradient(0,v,0,v+128);
      depth.addColorStop(0,'#030a1377');
      depth.addColorStop(.095,'#06151f20');
      depth.addColorStop(.3,'#1d334000');
      depth.addColorStop(.94,'#bdd4db19');
      depth.addColorStop(1,'#e3ede62d');
      c.fillStyle = depth;
      c.fillRect(x,v,64,128);
      if (tile !== 1 && r() < .33) {
        c.fillStyle = r() < .67 ? '#92a7ad4a' : '#eadabd26';
        c.fillRect(x+2, v+(tile===3?41:14), 59, 12+46*r());
      }
    }
  }
  c.restore();
}
