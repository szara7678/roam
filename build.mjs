import { build } from 'esbuild';
import fs from 'node:fs';
const out = process.argv[2] || 'dist';
const code = await build({
  entryPoints: ['app.js'],
  bundle: true,
  loader: { '.wasm': 'binary', '.jpg': 'dataurl' },
  write: false,
  minify: true,
  legalComments: 'inline',
  target: 'es2022',
});
let shell = fs
  .readFileSync('shell.html', 'utf8')
  .replace(
    '</body>',
    () =>
      '<script id="licenses" type="text/plain">' +
      fs.readFileSync('NOTICES.txt', 'utf8') +
      '</script></body>',
  )
  .replace('/*STYLE*/', () => fs.readFileSync('style.css', 'utf8') + fs.readFileSync('citymap.css', 'utf8'))
  .replace('/*APP*/', () => code.outputFiles[0].text.replace(/<\/script/gi, '<\\/script'));
fs.mkdirSync(out, { recursive: true });
const map = fs.readFileSync('citydata/seoul.bin');
const count = Math.ceil(map.length / 4000000);
let parts = '';
for (let i = 0; i < count; i++) {
  const b = map.subarray(i * 4000000, (i + 1) * 4000000);
  if (!process.argv.includes('--split'))
    parts +=
      '<script type="application/octet-stream" id="bin' + i + '">' + b.toString('base64') + '</script>';
  else fs.writeFileSync(out + '/seoul' + i + '.bin', b);
}
shell = shell
  .replace('<body>', () => '<body><script>globalThis.cityParts=' + count + '</script>')
  .replace('</body>', () => parts + '</body>');
fs.writeFileSync(out + '/index.html', shell);
console.log('Built', shell.length, 'characters');

// Build the offline record inspector alongside the driving scene.
if (fs.existsSync('examples/clouds/warehouse.ply')) {
  const { execFileSync } = await import('node:child_process');
  execFileSync(process.execPath, [
    'lab/build.mjs',
    'examples/clouds/warehouse.ply',
    'examples/clouds/estimated.ply',
    out + '/lab.html',
  ]);
}

// Separate scan viewer. Map and robot sessions never instantiate this renderer.
const player = await build({
  entryPoints: ['splats/player.js'],
  bundle: true,
  loader: { '.wasm': 'binary' },
  write: false,
  minify: true,
  target: 'es2022',
});
const scan = 'splats/sapporo.splat';
const page = fs
  .readFileSync('splats/splat.html', 'utf8')
  .replace('/*BYTES*/', () => (fs.existsSync(scan) ? fs.readFileSync(scan).toString('base64') : ''))
  .replace('/*APP*/', () => player.outputFiles[0].text.replace(/<\/script/gi, '<\\/script'));
fs.writeFileSync(out + '/splat.html', page);
fs.copyFileSync('reports/v10.html', out + '/results.html');
fs.copyFileSync('docs/vision10.html', out + '/vision.html');
