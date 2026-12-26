// Optional camera slow-down assistant. Combine with the existing planner
// and LiDAR brake limit using Math.min(v, visionLimit(visionRisk(frame))).
import { features, predict } from './vision-features.js';
import weights from './vision.json' with { type: 'json' };
export function visionRisk({ canvas, depth }) {
  const rgba = canvas.getContext('2d').getImageData(0, 0, 320, 180).data;
  return predict(weights, features(rgba, depth));
}
export function visionLimit(risk) {
  return risk >= 0.5 ? 0.45 : 2;
}
