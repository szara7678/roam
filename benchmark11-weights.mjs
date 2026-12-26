// Independent control arm. Same v1.1 crowd simulator, frozen v1.0 models.
// node benchmark11-weights.mjs reports/v11-legacy.csv
import fs from 'node:fs';
import { init } from './sim.js';
import { installCity } from './city.js';
import { run11 } from './policy/scenarios11.js';
import dagger from './policy/dagger.json' with { type: 'json' };
import rl from './policy/rl.json' with { type: 'json' };

const dest = process.argv[2] || 'out/legacy11.csv';
await init();
installCity(fs.readFileSync(new URL('./citydata/seoul.bin', import.meta.url)));
const fd = fs.openSync(dest, 'wx');
const start = Date.now();
try {
  for (let seed = 10100; seed < 10200; seed++) {
    for (const model of [dagger, rl]) {
      const row = run11('crowd', seed, model);
      if (seed === 10100 && model === dagger) fs.writeSync(fd, Object.keys(row).join(',') + '\n');
      fs.writeSync(fd, Object.values(row).join(',') + '\n');
    }
    console.log(seed, ((Date.now() - start) / 1000).toFixed(1));
  }
} finally {
  fs.closeSync(fd);
}
