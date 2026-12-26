// Original coordinate frames from robot_lab/prepare.py. Distances in metres.
// Synthetic joint positions drive the display and the log, never a torque controller.
import leo from './robot_lab/compiled/leo.json' with { type: 'json' };
import burger from './robot_lab/compiled/burger.json' with { type: 'json' };
import waffle from './robot_lab/compiled/waffle.json' with { type: 'json' };
import toddler from './robot_lab/compiled/toddler.json' with { type: 'json' };

import g1 from './robot_lab/compiled/g1.json' with { type: 'json' };
import antbot from './robot_lab/compiled/antbot.json' with { type: 'json' };

export const descriptions = { leo, burger, waffle, toddler, g1, antbot };

// Project chassis motion onto the four rolling directions. Each module
// has a lateral offset from the steering axis. Steering travel is limited
// to ±90 degrees, so use signed wheel speeds to go in reverse.
function steerModules(angles, active, ds, da, dt) {
  for (const wheel of active) {
    if (!wheel.radius) continue;
    const pivot = antbot.links[wheel.parent];
    const x = ds - da * pivot.p[1];
    const y = da * pivot.p[0];
    const old = angles[pivot.joint];
    let target = Math.hypot(x, y) > 1e-7 ? Math.atan2(y, x) : old;
    if (target > Math.PI / 2) target -= Math.PI;
    if (target < -Math.PI / 2) target += Math.PI;
    const delta = Math.max(-6.5 * dt, Math.min(6.5 * dt, target - old));
    const mid = old + delta / 2;
    angles[pivot.joint] = old + delta;
    angles[wheel.joint] += (x * Math.cos(mid) + y * Math.sin(mid) - wheel.p[1] * (da + delta)) / wheel.radius;
  }
}

// Mode 11 has positive knee flexion on both sides. Opposite arm movement
// and ankle compensation follow the distance travelled by the controller.
function walkG1(angles, active, phase, power) {
  for (const l of active) {
    const sign = l.joint.startsWith('left_') ? 1 : -1;
    const swing = sign * Math.sin(phase);
    const lift = Math.max(0, sign * Math.cos(phase));
    const knee = 0.53 * lift * lift;
    const hip = -0.3 * swing - 0.5 * knee;
    let a = 0;
    if (l.joint.endsWith('_hip_pitch_joint')) a = hip;
    else if (l.joint.endsWith('_knee_joint')) a = knee;
    else if (l.joint.endsWith('_ankle_pitch_joint')) a = -hip - knee;
    else if (l.joint.endsWith('_shoulder_pitch_joint')) a = 0.28 * swing;
    else if (l.joint.endsWith('_elbow_joint')) a = -0.14 + 0.11 * swing;
    else if (l.joint === 'waist_yaw_joint') a = 0.064 * Math.sin(phase);
    else if (l.joint === 'waist_roll_joint') a = -0.03 * Math.cos(phase);
    else continue;
    angles[l.joint] = Math.max(l.limits[0], Math.min(l.limits[1], l.home + power * a));
  }
}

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
      if (type === 'antbot') return steerModules(angles, active, ds, da, dt);
      if (type === 'g1') {
        phase += ds * ((2 * Math.PI) / 0.86) + Math.abs(da) * 3;
        const effort = (Math.abs(ds) + 0.56 * Math.abs(da)) / dt;
        power += (Math.min(1, effort) - power) * Math.min(1, dt * 12);
        return walkG1(angles, active, phase, power);
      }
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
