// Original coordinate frames from robot_lab/prepare.py. Distances in metres.
// Synthetic joint positions drive the display and the log, never a torque controller.
import leo from './robot_lab/compiled/leo.json' with { type: 'json' };
import burger from './robot_lab/compiled/burger.json' with { type: 'json' };
import waffle from './robot_lab/compiled/waffle.json' with { type: 'json' };
import toddler from './robot_lab/compiled/toddler.json' with { type: 'json' };

export const descriptions = { leo, burger, waffle, toddler };
export function makeJoints(type) {
  const spec = descriptions[type];
  if (!spec) return null;
  const angles = {},
    active = spec.links.filter((l) => l.axis);
  for (const l of active) angles[l.joint] = l.home || 0;
  let phase = 0,
    power = 0;
  return {
    angles,
    source: spec.source,
    advance(ds, da, dt) {
      if (!dt) return;
      if (type !== 'toddler') {
        for (const l of active) {
          const track = type === 'leo' ? 0.186 : Math.abs(l.p[1]);
          const left = type === 'leo' ? l.joint.includes('L_joint') : l.p[1] > 0;
          angles[l.joint] += (ds + (left ? -1 : 1) * track * da) / l.radius;
        }
        return;
      }
      phase += ds * 33 + Math.abs(da) * 3;
      power += (Math.min(1, (Math.abs(ds) * 4 + Math.abs(da) * 0.6) / dt) - power) * Math.min(1, dt * 14);
      for (const prefix of ['left', 'right']) {
        const sign = prefix === 'left' ? 1 : -1;
        const knee = power * 0.45 * Math.max(0, sign * Math.sin(phase));
        const hip = power * Math.cos(phase) * 0.205;
        for (const l of active) {
          if (!l.joint.startsWith(prefix + '_')) continue;
          const k = l.joint.slice(prefix.length + 1);
          let offset;
          if (k === 'hip_pitch') offset = hip - sign * knee * 0.5;
          else if (k === 'knee') offset = -sign * knee;
          else if (k === 'ankle_pitch') offset = -hip - sign * knee * 0.5;
          else if (k === 'shoulder_pitch') offset = -hip * 0.85;
          else continue;
          angles[l.joint] = Math.min(l.limits[1], Math.max(l.limits[0], l.home + offset));
        }
      }
    },
  };
}
