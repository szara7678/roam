// One independent, persistent simulation per stdin/stdout pipe.
// stdout is reserved for newline-delimited JSON responses.
import { createInterface } from 'node:readline';
import { Sim, init, robots } from '../sim.js';
await init();

const courses = {
  seoul: { start: [7, -15, -Math.PI / 2], goal: [47, -15] },
  factory: { start: [0, 14, 0], goal: [0, -14] },
};
let sim,
  goal,
  done = true;
const distance = () => Math.hypot(sim.pos.x - goal[0], sim.pos.z - goal[1]);

function reset({ scenario, mode, seed, crowd, target, offset = 0 }) {
  if (!Object.hasOwn(courses, scenario) || !Object.hasOwn(robots, mode))
    throw Error('Unknown course or mode');
  if (
    !Number.isInteger(seed) ||
    seed < 0 ||
    seed > 0xffffffff ||
    !Number.isInteger(crowd) ||
    crowd < 0 ||
    crowd > 45
  )
    throw Error('Invalid seed or crowd size');
  if (sim) sim.world.free();
  sim = null;
  sim = new Sim(scenario, seed);
  const course = courses[scenario];
  goal = target ?? course.goal;
  const at = { x: goal[0], z: goal[1] };
  if (
    !Array.isArray(goal) ||
    goal.length !== 2 ||
    !goal.every(Number.isFinite) ||
    !sim.nav.isIn(at) ||
    sim.nav.raw[sim.nav.idx(at)] ||
    distance() <= 0.72
  )
    throw Error('Choose a clear goal in this scene more than 0.72 m away from the start.');
  if (!Number.isFinite(offset) || Math.abs(offset) > Math.PI) throw Error('Invalid starting yaw.');
  sim.crowd(crowd);
  const [x, z, yaw] = course.start;
  sim.spawn(mode, x, z, yaw + offset);
  done = false;
  return state('running');
}

function state(status) {
  const s = sim.sample(true);
  const angle = Math.atan2(sim.pos.x - goal[0], sim.pos.z - goal[1]) - sim.pos.yaw;
  const observation = {
    goal: [distance(), Math.cos(angle), Math.sin(angle)],
    motion: [s.speed, s.omega, s.gradePct ?? 0],
    lidar: s.scan,
    ground_lidar: s.groundLidar.rangesM,
  };
  const info = {
    mode: sim.type,
    robot: s.robot ?? null,
    laser_height_m: s.laserHeightM,
    ground_laser_height_m: s.groundLidar.originHeightM,
    status,
    is_success: status === 'success',
    sim_time_s: s.t,
    pose: [s.x, s.y, s.z, s.yaw],
    goal_xz: goal,
    distance_m: distance(),
    path_m: sim.distance,
    contacts: s.hits,
    surface: s.surface,
    ground_labels: s.groundLidar.labels,
    crowd: sim.people.length,
  };
  return { observation, info };
}

function advance({ action }) {
  if (!sim || done) throw Error('Reset before stepping.');
  if (
    !Array.isArray(action) ||
    action.length !== 2 ||
    !action.every((n) => Number.isFinite(n) && Math.abs(n) <= 1)
  )
    throw Error('Invalid continuous action');
  let status = 'running';
  // Test after each 60 Hz substep so a transient hit cannot be lost.
  for (let i = 0; i < 6; i++) {
    sim.step(action[0], action[1]);
    if (sim.touch) {
      status = 'collision';
      break;
    }
    if (distance() <= 0.72) {
      status = 'success';
      break;
    }
  }
  done = status !== 'running';
  return state(status);
}

const input = createInterface({ input: process.stdin, crlfDelay: Infinity });
try {
  for await (const line of input) {
    try {
      const msg = JSON.parse(line);
      let reply;
      if (msg.op === 'reset') reply = reset(msg);
      else if (msg.op === 'step') reply = advance(msg);
      else throw Error('Expected reset or step.');
      process.stdout.write(JSON.stringify(reply) + '\n');
    } catch (error) {
      done = true;
      process.stdout.write(JSON.stringify({ error: String(error.message) }) + '\n');
    }
  }
} finally {
  if (sim) sim.world.free();
}
