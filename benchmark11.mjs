// node benchmark11.mjs out/paired11.csv 100 [shardIndex] [shardCount] [policies]
// Shard over seeds, never over policy observations.
import fs from 'node:fs';
import { init } from './sim.js';
import { installCity } from './city.js';
import { run11, courses11 } from './policy/scenarios11.js';
const [dest = 'out/paired11.csv', count = '100', shard = '0', mod = '1', subset = 'P,local,demo,dagger,rl'] =
  process.argv.slice(2);
const models = subset
  .split(',')
  .map((k) =>
    k === 'P'
      ? null
      : JSON.parse(
          fs.readFileSync(
            new URL('./policy/' + (['dagger', 'rl'].includes(k) ? k + '11' : k) + '.json', import.meta.url),
          ),
        ),
  );
if (![count, shard, mod].every((n) => Number.isInteger(+n) && +n >= 0) || +mod <= +shard || !+count)
  throw Error('Invalid args');
await init();
installCity(fs.readFileSync(new URL('./citydata/seoul.bin', import.meta.url)));
const fd = fs.openSync(dest, 'wx');
const start = Date.now();
let n = 0;
for (let i = +shard; i < +count; i += +mod) {
  const seed = 10100 + i;
  for (const id of courses11) {
    for (const model of models) {
      const item = run11(id, seed, model);
      if (!n++) fs.writeSync(fd, Object.keys(item).join(',') + '\n');
      fs.writeSync(fd, Object.values(item).join(',') + '\n');
    }
  }
  console.log({ seed, n, seconds: +((Date.now() - start) / 1000).toFixed(2) });
}
fs.closeSync(fd);
