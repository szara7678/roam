import { fleet } from './fleet.js';
import { Sim } from './sim.js';
import { base, checkPolicy } from './nav.js';
export const courses = [
  { map: 'seoul', label: '동상 앞 이동', goal: [3, -38], n: 14 },
  { map: 'seoul', label: '동상 우회', goal: [0, -78], n: 14 },
  { map: 'seoul', label: '광장 배송', goal: [-6, -65], delivery: true, n: 14 },
  { map: 'factory', label: '실습장 배송', goal: [5, -16], delivery: true, n: 4 },
  { map: 'factory', label: '방호벽 추가', goal: [0, -16], barrier: true, n: 0 },
];
export function* caseSteps(index, model = base, seed = 890, type = 'rover', log = null, antConfig = null) {
  const c = courses[index],
    s = new Sim(c.map, seed);
  try {
    if (type !== s.type) s.spawn(type);
    if (s.ant && antConfig) s.configureAnt({...antConfig, wet:!s.factory && antConfig.wet});
    s.policy = model ? checkPolicy(model) : null;
    s.crowd(c.n);
    const [x, z] = c.goal;
    if (!s.routeTo({ x, z }, !!c.delivery)) throw new Error('Invalid goal');
    const budget = fleet[type] ? Math.ceil(110 / fleet[type].speed + 45) : 65;
    for (let i = 0; i < 60 * budget && s.job; i++) {
      if (c.barrier && i === 40) s.place('barrier', 0, 6);
      s.step();
      if (i % 90 === 89) yield s.t;
      if (log && s.frame % 6 === 0) log.push(s.sample());
    }
    if (s.job) s.report('timeout');
    return { course: c.label, seed, crowd: c.n, ...(s.ant ? {conditions:{...s.antConfig}} : {}), ...s.result };
  } finally {
    s.world.free();
  }
}

// Interactive callers can yield between slices and close a running trial.
// Headless benchmarks use exactly the same steps without wall-clock waits.
export function runCase(...args) {
  const trial = caseSteps(...args);
  for (;;) {
    const state = trial.next();
    if (state.done) return state.value;
  }
}
