// Camera inputs only. Semantic IDs and simulator object poses are unavailable
// here. Features are pooled in a central crop above the near-field ground.
export function features(rgb, depth) {
  if (rgb.length !== 320 * 180 * 4 || depth.length !== 320 * 180) {
    throw new Error('Expected synchronized 320×180 RGBA and optical depth');
  }
  const n = 128 * 64;
  let edge = 0, chroma = 0, red = 0, shade = 0;
  let near = 0, inverse = 0, center = 0, front = 0;
  for (let y = 48; y < 112; y++) {
    for (let x = 96; x < 224; x++) {
      const i = y * 320 + x, k = 4 * i;
      const r = rgb[k], g = rgb[k + 1], b = rgb[k + 2];
      const luminance = (r + 2 * g + b) / 1020;
      shade += (luminance - 0.5) ** 2;
      edge += Math.abs(g - rgb[k + 9]) / 255;
      chroma += (Math.max(r, g, b) - Math.min(r, g, b)) / 255;
      red += Math.max(0, (r - g) / 255);
      const z = depth[i] / 1000;
      if (z > 0) {
        const proximity = Math.max(0, 1 / Math.max(0.7, z) - 0.25);
        inverse += proximity;
        near += +(z < 3.1);
        if (x >= 126 && x < 194) center += proximity;
        if (z < 2.8 && y < 96) front++;
      }
    }
  }
  return [edge / n, chroma / n, red / n, shade / n,
    Math.sqrt(near / n), Math.sqrt(inverse / n), Math.sqrt(center / n), Math.sqrt(front / n)];
}

export function predict(model, x) {
  let z = model.bias;
  for (let j = 0; j < x.length; j++) z += (x[j] - model.mean[j]) * model.weight[j] / model.sd[j];
  return 1 / (1 + Math.exp(-z));
}
