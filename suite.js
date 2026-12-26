import { Sim } from './sim.js';
import { base, checkPolicy } from './nav.js';
export const courses = [
  { map: 'seoul', label: '동상 앞 이동', goal: [3, -38], n: 14 },
  { map: 'seoul', label: '동상 우회', goal: [0, -78], n: 14 },
  { map: 'seoul', label: '광장 배송', goal: [-6, -65], delivery: true, n: 14 },
  { map: 'factory', label: '실습장 배송', goal: [5, -16], delivery: true, n: 4 },
  { map: 'factory', label: '방호벽 추가', goal: [0, -16], barrier: true, n: 0 },
];
export function runCase(index, model = base, seed = 890, type = 'rover', log = null) {
  const c = courses[index],
    s = new Sim(c.map, seed);
  try {
    if (type !== s.type) s.spawn(type);
    s.policy = model ? checkPolicy(model) : null;
    s.crowd(c.n);
    const [x, z] = c.goal;
    if (!s.routeTo({ x, z }, !!c.delivery)) throw new Error('Invalid goal');
    for (let i = 0; i < 60 * 65 && s.job; i++) {
      if (c.barrier && i === 40) s.place('barrier', 0, 6);
      s.step();
      if (log && s.frame % 6 === 0) log.push(s.sample());
    }
    if (s.job) s.report('timeout');
    return { course: c.label, seed, crowd: c.n, ...s.result };
  } finally {
    s.world.free();
  }
}
