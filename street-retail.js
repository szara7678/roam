// Decorative street elevations. Each shop has a physical window recess and
// lintel, with a synthetic interior plate at the back of the display. The
// building footprint is still the collision boundary. These are fictional
// businesses, not a POI layer or navigable rooms.
import * as T from 'three';
import { photos } from './ground.js';
import { texture } from './terrain.js';
import { rng } from './layout.js';

// blade, subtitle, fascia, letters, main sign, interior plate
export const categories = [
  ['커피', 'COFFEE', '#15473e', '#fff3da', '나루커피', 0],
  ['제과점', 'BAKERY', '#39261c', '#f9e6c1', '오늘의 빵', 1],
  ['서점', 'BOOKS', '#223c55', '#f1e7d3', '담장서점', 2],
  ['꽃집', 'FLOWERS', '#ede6d9', '#473735', '꽃과 계절', 3],
  ['식당', 'DINING', '#6a2722', '#fff0d0', '소담식당', 4],
  ['문구', 'PAPER', '#c7a459', '#1a2e35', '누리문구', 2],
  ['식료품', 'GROCERY', '#374843', '#fcf6de', '마을상회', 5],
  ['분식', 'SNACKS', '#af482d', '#fff9ee', '봄날분식', 4],
];

function interior(plate, reflectedStreet) {
  return texture(768, 500, (c, w, h) => {
    const atlas = photos.streetShops.image;
    const sw = atlas.width / 2,
      sh = atlas.height / 3;
    c.drawImage(atlas, sw * (plate % 2) + 5, sh * Math.floor(plate / 2) + 5, sw - 10, sh - 10, 0, 0, w, h);
    // Sky and distant façades are baked into the glazing as a low-frequency
    // reflection. WebGL also gives the unit a view-dependent specular lobe.
    const st = reflectedStreet(512, 157, plate, true);
    c.save();
    c.globalCompositeOperation = 'screen';
    c.globalAlpha = plate === 5 ? 0.16 : 0.23;
    c.drawImage(st, 0, 0, w, h);
    // Cooler reflections from the glass offices across the street.
    c.globalAlpha = 0.16;
    if (photos.district)
      c.drawImage(photos.district.image, 635, 47 + plate * 13, 598, 399, 0, 0, w, h * 0.79);
    c.restore();
    // The opposite side of the street is mirrored in a row of slightly
    // misaligned insulated panes. Keep this layer in the sensor albedo too.
    const r = rng(219 + plate);
    c.save();
    c.translate(w, 0);
    c.scale(-1, 1);
    const pane = w / 5;
    c.globalCompositeOperation = 'screen';
    for (let i = 0; i < 5; i++) {
      const x = pane * i;
      c.globalAlpha = .19 + r() * .10;
      const image = photos.district.image;
      c.drawImage(image, image.width * (.505 + .094 * i), 5 + r() * 12,
        image.width * .092, image.height * .455, x, 0, pane, h*.72);
      const strip = c.createLinearGradient(x,0,x+pane,h*.26);
      strip.addColorStop(0, '#acc8db86');
      strip.addColorStop(.48, '#59738533');
      strip.addColorStop(1, '#ceefff75');
      c.fillStyle = strip;
      c.fillRect(x, 0, pane, h);
    }
    c.restore();
    for (const [x, y, a, b, col] of [
      [0, 0, 0, h, 'rgba(7,19,28,.55)'],
      [0, 0, w, 0, 'rgba(8,17,21,.62)'],
    ]) {
      const g = c.createLinearGradient(x, y, a, b);
      g.addColorStop(0, col);
      g.addColorStop(0.13, '#14212a10');
      g.addColorStop(0.68, '#648e9811');
      g.addColorStop(0.89, '#13283423');
      g.addColorStop(1, col);
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
    }
  });
}

function fascia(i, patina) {
  const [, subtitle, bg, ink, ko] = categories[i],
    r = rng(157 + i);
  return texture(896, 104, (c, w, h) => {
    c.fillStyle = bg;
    c.fillRect(0, 0, w, h);
    const grad = c.createLinearGradient(0, 0, 0, h);
    for (const [p, col] of [
      [0, '#04060991'],
      [0.16, '#18120819'],
      [0.85, '#ffe2b913'],
      [1, '#0b0a0e5b'],
    ])
      grad.addColorStop(p, col);
    c.fillStyle = grad;
    c.fillRect(0, 0, w, h);
    for (let k = 0; k < 260; k++) {
      c.fillStyle = r() < 0.52 ? '#30241413' : '#f4eed80b';
      c.fillRect(r() * w, r() * h, 25 + r() * 113, 0.4 + r());
    }
    for (let k = 0; k < 4; k++) {
      let x = ((k + 0.5) * w) / 4;
      const light = c.createRadialGradient(x, 7, 4, x, 7, 97);
      light.addColorStop(0, '#fff8d060');
      light.addColorStop(1, '#fff8d000');
      c.fillStyle = light;
      c.fillRect(x - 100, 0, 200, h);
    }
    // Letter shadows are aligned with the downlights on the fascia.
    c.textAlign = 'center';
    c.font = 'bold 62px "Noto Sans CJK KR", sans-serif';
    c.fillStyle = '#141416';
    c.shadowColor = '#080b0fba';
    c.shadowBlur = 5;
    c.shadowOffsetY = 3;
    c.fillText(ko, 357, 78, 314);
    c.shadowColor = '#00000000';
    c.fillStyle = ink;
    c.fillText(ko, 356, 74, 314);
    c.font = 'bold 25px sans-serif';
    c.fillText(subtitle.split('').join(' '), 621, 62, 177);
    c.fillRect(513, 32, 1.6, 39);
    c.beginPath();
    c.arc(153, 52, 29, 0, Math.PI * 2);
    c.lineWidth = 1.8;
    c.strokeStyle = ink;
    c.stroke();
    c.font = 'bold 26px serif';
    c.fillText(subtitle[0], 153, 62);
    patina(c, w, h, r, 5);
  });
}

function menuPhoto(i) {
  const [, en, bg, fg, ko, plate] = categories[i];
  return texture(204, 288, (c, w, h) => {
    const atlas = photos.streetShops.image,
      sw = atlas.width * 0.5,
      sh = atlas.height / 3;
    c.fillStyle = '#efe9db';
    c.fillRect(0, 0, w, h);
    c.drawImage(
      atlas,
      sw * ((plate % 2) + 0.33),
      sh * (Math.floor(plate / 2) + 0.31),
      sw * 0.44,
      sh * 0.65,
      9,
      10,
      w - 18,
      174,
    );
    c.textAlign = 'center';
    c.fillStyle = '#342c24';
    c.font = 'bold 25px "Noto Sans CJK KR",sans-serif';
    c.fillText(ko, w * 0.5, 218, 175);
    c.fillStyle = bg;
    c.fillRect(9, 231, w - 18, 47);
    c.fillStyle = fg;
    c.font = 'bold 15px sans-serif';
    c.fillText(en.split('').join(' '), w * 0.5, 260, 163);
  });
}

function decal(i) {
  const [, en, bg, fg] = categories[i];
  return texture(136, 192, (c, w, h) => {
    c.fillStyle = bg;
    c.fillRect(0, 0, w, h);
    c.strokeStyle = fg;
    c.lineWidth = 2;
    c.strokeRect(5, 5, w - 10, h - 10);
    c.fillStyle = fg;
    c.textAlign = 'center';
    c.font = 'bold 22px sans-serif';
    c.fillText(en, 68, 49, 110);
    c.fillRect(24, 63, 88, 1);
    c.font = 'bold 33px sans-serif';
    c.fillText('OPEN', 68, 107);
    c.font = 'bold 14px sans-serif';
    c.fillText('09:30 — 21:00', 68, 145);
  });
}

export function shopBuilder({
  item,
  box,
  board,
  pole,
  stone,
  wood,
  metal,
  prepared,
  reflectedStreet,
  patina,
  cpu,
  shrub,
}) {
  const materials = new Map();
  function get(key, paint, glazed = false) {
    if (!materials.has(key)) {
      const map = prepared('shop:' + key, paint);
      const m =
        glazed && !cpu
          ? new T.MeshStandardMaterial({
              map,
              emissiveMap: map,
              emissive: 0xfff9f1,
              emissiveIntensity: 0.77,
              roughness: 0.17,
              metalness: 0.083,
              envMapIntensity: 0.77,
            })
          : new T.MeshBasicMaterial({ map });
      if (glazed && !cpu) {
        // Sample the atlas by reflection direction in view space. Normal and
        // vViewPosition are the standard shader's per-fragment varyings.
        m.onBeforeCompile = shader => {
          shader.uniforms.shopAtlas = { value: photos.district };
          shader.fragmentShader = 'uniform sampler2D shopAtlas;\n' +
            shader.fragmentShader.replace('#include <opaque_fragment>', `
            vec3 shopEye = normalize(vViewPosition);
            vec3 shopRay = inverseTransformDirection(reflect(-shopEye, normal),viewMatrix);
            float shopU = atan(shopRay.z, shopRay.x)*1.21;
            float shopV = clamp(.16+shopRay.y*.52,.02,.485);
            vec3 opposite = texture2D(shopAtlas,vec2(.509+.481*abs(fract(shopU)*2.-1.),.504+shopV)).rgb;
            float shopF = pow(1.-abs(dot(normal,shopEye)),3.);
            float skyline = smoothstep(.48,.61,shopRay.y);
            vec3 veil = mix(opposite,vec3(.57,.74,.85),skyline);
            outgoingLight = outgoingLight*(.98-.29*shopF)+veil*(.18+.64*shopF);
            #include <opaque_fragment>
            `);
        };
        m.customProgramCacheKey = () => 'roam-retail-12';
      }
      m.userData.semantic = glazed ? 'building' : 'sign';
      materials.set(key, m);
    }
    return materials.get(key);
  }

  return (x, z, y, w, h, yaw, i, detail) => {
    const [, , bg, , , plate] = categories[i],
      nx = Math.sin(yaw),
      nz = Math.cos(yaw);
    const bay = (u, v, d, width, ht, depth, col, mat = metal, pitch = 0) =>
      box(x + nz * u + nx * d, y + v, z - nx * u + nz * d, width, ht, depth, col, yaw, mat, pitch);
    const graphic = (mat, u, v, d, width, ht) =>
      item(board, mat, x + nz * u + nx * d, y + v, z - nx * u + nz * d, width, ht, 1, 0xffffff, yaw);
    const lintel = Math.min(0.96, h * 0.236),
      top = h - lintel;
    const frame = [0x192b2b, 0x34251e, 0x2d3437, 0x505b53, 0x352726, 0x343537, 0x283534, 0x532e22][i];
    const frameMat = [1, 4, 7].includes(i) ? wood : metal;
    const edge = w / 2;
    const clear = w - 0.26;
    const doorX = -clear * 0.29;
    const depth = 0.37;
    // A shadowed reveal runs from the back plate to the front curb.
    graphic(
      get('inside' + plate, () => interior(plate, reflectedStreet), true),
      0,
      top * 0.5,
      -depth,
      w,
      top,
    );
    for (const k of [-1, 1]) {
      bay(k * (edge - 0.07), top * 0.5, -0.107, 0.225, top, 0.559, 0x5b544d, stone);
      bay(k * (edge - 0.04), h * 0.5, 0.154, 0.19, h, 0.137, 0xaba598, stone);
      bay(k * (edge - 0.181), top * 0.5, 0.084, 0.059, top, 0.162, frame, frameMat);
    }
    bay(0, 0.076, -0.072, w, 0.15, 0.633, 0x494945, stone);
    bay(0, 0.13, 0.208, w, 0.049, 0.131, 0xcac5b9, stone);
    bay(0, top - 0.038, -0.03, w, 0.115, 0.756, 0x2f2c29);
    bay(0, top - 0.083, 0.066, clear, 0.099, 0.12, frame, frameMat);
    // Mullions and transom are separate geometry so the shop stays dimensional
    // when the camera walks past from an oblique direction.
    const doorW = Math.min(1.87, clear * 0.3);
    const rightStart = doorX + doorW * 0.5;
    const count = Math.max(2, Math.round((clear * 0.5 - rightStart) / 1.8));
    const cross = Math.min(top * 0.861, 2.38);
    for (const u of [
      doorX - doorW * 0.5,
      ...Array.from({ length: count }, (_, j) => rightStart + ((clear * 0.5 - rightStart) * j) / count),
    ]) {
      bay(u, top * 0.5, 0.055, 0.093, top, 0.135, frame, frameMat);
      if (detail) bay(u - 0.035, top * 0.5, 0.127, 0.014, top, 0.009, 0x8b8274);
    }
    bay(0, cross, 0.067, clear, 0.079, 0.142, frame, frameMat);
    bay(doorX, cross * 0.5, 0.035, 0.072, cross, 0.141, frame, frameMat);
    bay(0, 0.179, 0.052, clear, 0.098, 0.13, frame, frameMat);
    const kick = Math.min(0.51, top * 0.14);
    bay(
      (rightStart + clear * 0.5) * 0.5,
      kick * 0.5 + 0.103,
      0.041,
      clear * 0.5 - rightStart,
      kick,
      0.128,
      frame,
      frameMat,
    );
    for (const k of [-1, 1]) {
      const u = doorX + k * 0.145;
      for (const b of [-0.278, 0.278]) bay(u, 1.064 + b, 0.112, 0.034, 0.032, 0.159, 0x645743);
      item(
        pole,
        metal,
        x + nz * u + nx * 0.19,
        y + 1.064,
        z - nx * u + nz * 0.19,
        0.044,
        0.635,
        0.044,
        0xe4d4ab,
        yaw,
      );
    }
    bay(0, top + lintel * 0.5, -0.036, w + 0.08, lintel, 0.86, frame);
    graphic(
      get('name' + i, () => fascia(i, patina)),
      0,
      top + lintel * 0.5,
      0.402,
      w + 0.088,
      lintel,
    );
    bay(0, h + 0.017, 0.173, w + 0.19, 0.087, 0.678, 0x313439);
    bay(0, h - 0.015, 0.522, w + 0.186, 0.037, 0.052, 0x8b877c);
    const striped = [1, 2, 3].includes(i);
    if (top > 2.52 && striped) {
      const awn = i === 1 ? 0xb18a62 : i === 3 ? 0x386144 : bg;
      bay(0, top - 0.121, 0.631, w - 0.141, 0.057, 1.161, awn, metal, 0.202);
      bay(0, top - 0.297, 1.192, w - 0.141, 0.153, 0.052, awn, metal);
      bay(0, top - 0.362, 1.219, w - 0.141, 0.016, 0.018, 0xdedaca);
      if (detail && i === 1) {
        for (let j = -8; j <= 8; j++) {
          bay(
            (j * (w - 0.14)) / 17,
            top - 0.09,
            0.637,
            (w - 0.14) / 51,
            0.008,
            1.154,
            0xeedfc0,
            metal,
            0.202,
          );
          bay((j * (w - 0.14)) / 17, top - 0.297, 1.223, (w - 0.14) / 51, 0.15, 0.03, 0xeedfc0);
        }
      }
    }
    if (!detail) return;
    // Foreground frames and potted plants create near-window parallax.
    // Their setback is within the existing recess, clear of the pavement.
    const pane = (0.5 * clear - rightStart) / count;
    const last = clear * 0.5 - 0.5 * pane;
    const adW = Math.min(0.58, 0.52 * pane);
    // Ventilation grille and door closer behind the lintel. Retain the
    // original sidewalk clearance. Decals are part of the RGB appearance.
    bay(doorX,cross-.091,.152,doorW*.79,.101,.113,0x868276);
    bay(doorX,cross-.13,.221,.236,.041,.048,0x1e2829);
    for(const side of [-1,1]) {
      const center = doorX + side * doorW*.235;
      bay(center,.24,.114,doorW*.44,.147,.051,0x79736b);
      bay(center,.313,.146,doorW*.44,.009,.017,0xd7d1c0);
      for(let k=-2;k<=2;k++)
        bay(center+k*doorW*.066,1.31,.133,.026,.026,.006,0xdeddd6);
    }
    for(let n=0;n<count;n++) {
      const u = rightStart + pane*(n+.5);
      bay(u,cross+.064,.057,pane-.092,.027,.055,0xa59b86);
      if (i%3===1) {
        // Oak display shelves and brass spot-light track, inside the glass.
        bay(u,kick+.234,-.197,pane-.05,.045,.187,0x905534,wood);
        bay(u,top-.24,-.18,pane-.18,.026,.024,0x383534);
        for (let q of [-1,1]) {
          bay(u+.19*pane*q,top-.286,-.18,.092,.093,.116,0x383130);
          bay(u+.19*pane*q,top-.335,-.18,.086,.015,.108,0xffdfa4);
        }
      }
    }
    const poster = get('display' + i, () => menuPhoto(i));
    const adY = 1.44 + 0.18 * (i % 3);
    bay(last, adY, -0.061, adW + 0.046, adW * 1.41 + 0.046, 0.029, 0x403d38, wood);
    graphic(poster, last, adY, -0.045, adW, adW * 1.41);
    for (const side of [-1, 1])
      bay(last + side * adW * 0.31, (adY + cross) * 0.5, -0.073, 0.009, cross - adY, 0.009, 0x8f877a);
    for (let n = 0; n < Math.min(count - 1, 3); n++) {
      const u = rightStart + pane * (n + 0.43);
      const py = kick + 0.35;
      item(
        pole,
        metal,
        x + nz * u - nx * 0.12,
        y + py,
        z - nx * u - nz * 0.12,
        0.31,
        0.36,
        0.31,
        n % 2 ? 0xb07f5b : 0x97867b,
        yaw,
      );
      for (const offset of [-0.87, 0.02, 0.84])
        item(
          board,
          shrub,
          x + nz * u - nx * 0.11,
          y + py + 0.43,
          z - nx * u - nz * 0.11,
          0.69,
          0.68,
          1,
          n % 2 ? 0xc3d5aa : 0xe6edd6,
          yaw + offset,
          -0.41,
        );
    }
    const signX = doorX - doorW * 0.286,
      signY = Math.min(1.666, cross * 0.775);
    graphic(
      get('decal' + i, () => decal(i)),
      signX,
      signY,
      0.114,
      0.28,
      0.395,
    );
    for (let k of [-1, 1]) {
      const u = doorX + doorW * 0.44 * k;
      for (const v of [0.338, cross - 0.146]) bay(u, v, 0.109, 0.066, 0.139, 0.063, 0xaba99d);
      bay(doorX + k * doorW * 0.27, 0.91, 0.047, doorW * 0.365, 0.037, 0.025, 0xb8b8aa);
    }
    for (let k = 0; k < 4; k++) {
      let u = ((k - 1.5) * w) / 4;
      bay(u, h + 0.03, 0.573, 0.032, 0.053, 0.368, 0x2c2e30);
      bay(u, h + 0.015, 0.733, 0.287, 0.091, 0.108, 0x3a3b3e);
      bay(u, h - 0.026, 0.729, 0.263, 0.017, 0.083, 0xffeec8);
    }
    if ([1, 4, 7].includes(i)) {
      // Small vertical timber battens below the window.
      const a = rightStart + 0.08,
        n = Math.min(40, Math.round((clear * 0.5 - a) / 0.151));
      for (let k = 0; k < n; k++)
        bay(a + (k * (clear * 0.5 - a)) / n, kick * 0.5 + 0.103, 0.115, 0.061, kick, 0.022, 0x825533, wood);
    }
  };
}

// Aged retail blocks along the western edge. Decorative detailing stays above
// eye level so it does not narrow ground-level passages for mobile robots.
export function upperFloor(art, x, z, yaw, lobby, top, w, floors, style) {
  const nx = Math.sin(yaw),
    nz = Math.cos(yaw),
    { box, stone, metal } = art;
  const f = (u, v, d, a, h, b, tint, mat = metal) =>
    box(x + nz * u + nx * d, lobby + v, z - nx * u + nz * d, a, h, b, tint, yaw, mat);
  const ht = top - lobby;
  const n = Math.round(w / ([2.09, 1.58, 1.93, 1.68, 1.77, 1.51, 1.57, 1.39][style] || 1.93));
  const trim = style === 3 ? 0x644432 : 0xa19789;
  f(0, ht - 0.126, 0.182, w + 0.231, 0.259, 0.543, trim, stone);
  f(0, ht - 0.263, 0.363, w + 0.174, 0.062, 0.191, 0x352c2c);
  for (let j = 0; j < floors; j++) {
    const y = (ht / floors) * j;
    f(0, y + 0.36, 0.116, w - 0.038, 0.116, 0.431, 0x514641);
    f(0, y + 0.433, 0.161, w - 0.027, 0.044, 0.422, 0xd0c8b8);
    if (style === 3 || style === 0) {
      for (let k = 0; k < n; k++) {
        const u = ((k + 0.5) / n - 0.5) * w;
        f(u, y + 0.824, 0.095, (w / n) * 0.77, 0.059, 0.234, 0xc6b7a7);
        f(u, y + 0.769, 0.049, (w / n) * 0.77, 0.05, 0.12, 0x554a42);
      }
    }
  }
  for (let k of [-1, 1]) {
    const u = k * (w * 0.5 - 0.164);
    f(u, ht * 0.5, 0.22, 0.094, ht, 0.163, 0x6e6c6a);
    for (let j = 1; j < ht; j += 1.4) f(u, j, 0.224, 0.138, 0.078, 0.216, 0x9f9e9b);
  }
  if (w < 8) return;
  // Vent slots, drain and detachable brackets on the compressor enclosure.
  const u = -w * 0.5 + 1.421;
  f(u, 0.708, 0.316, 1.117, 0.719, 0.469, 0xb4b4ae);
  f(u - 0.128, 0.71, 0.553, 0.703, 0.523, 0.041, 0x454a49);
  for (let j = 0; j < 10; j++) f(u - 0.127, 0.473 + j * 0.052, 0.577, 0.708, 0.022, 0.051, 0xbfbeb7);
  for (let k of [-1, 1]) f(u + k * 0.39, 0.328, 0.311, 0.053, 0.073, 0.685, 0x46515b);
  f(u - 0.862, 0.708, 0.13, 0.624, 0.091, 0.085, 0xc4c4bc);
}
