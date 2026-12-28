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
fs.copyFileSync('reports/v11.html', out + '/results11.html');
fs.copyFileSync('docs/vision10.html', out + '/vision.html');

const districts = ['gwanghwamun', 'gangnam', 'hongdae', 'yeouido'];
const csv = districts
  .map((id, i) => {
    const lines = fs
      .readFileSync('reports/v12-' + id + '.csv', 'utf8')
      .trim()
      .split('\n');
    if (lines.length !== 2501) throw Error('Expected 2500 runs per area');
    return lines.slice(i ? 1 : 0).join('\n');
  })
  .join('\n');
for (const [entry, name] of [
  ['results12', 'results'],
  ['replay12', 'replay12'],
]) {
  const bundle = await build({
    entryPoints: [entry + '.js'],
    bundle: true,
    write: false,
    minify: true,
    target: 'es2022',
    loader: { '.wasm': 'binary', '.jpg': 'dataurl' },
    legalComments: 'inline',
  });
  const html = fs
    .readFileSync(entry + '.html', 'utf8')
    .replace('<body>', () => '<body><script>globalThis.cityParts=' + count + '</script>' + parts)
    .replace('/*CSV*/', () => csv)
    .replace('/*APP*/', () => bundle.outputFiles[0].text.replace(/<\/script/gi, '<\\/script'));
  fs.writeFileSync(out + '/' + name + '.html', html);
}

for (const file of ['roam12.mp4', 'cover12.jpg']) fs.copyFileSync('docs/' + file, out + '/' + file);
fs.copyFileSync('film12.html', out + '/film12.html');

import { buildDemo } from "./showcase/build.mjs";
buildDemo(out);

// Inline the same presentation layer in each standalone page, including offline builds.
const language = await build({entryPoints:['locale-start.js'],bundle:true,minify:true,write:false,target:'es2022'});
const style = fs.readFileSync('locale.css','utf8');
for (const file of ['index.html','demo.html','results.html','replay12.html','lab.html','splat.html']) {
  const target = out + '/' + file;
  if (!fs.existsSync(target)) continue;
  const html = fs.readFileSync(target,'utf8')
    .replace('<html lang="ko">','<html lang="en">')
    .replace('</style>', () => '</style><style>' + style + '</style>')
    .replace('</header>', () => '</header><script>' + language.outputFiles[0].text + '</script>');
  fs.writeFileSync(target, html);
}

for (const name of ['live.mp4', 'tour.html', 'live-result.json', 'film.html', 'watch.jpg', 'plaza.jpg', 'record.jpg', 'sensor-drive.jpg', 'roam-en.mp4']) {
  fs.copyFileSync('docs/' + name, out + '/' + name);
}


// The Pages bundle has neither a model picker nor a server connection.
const localModels = process.argv.includes('--local-models');
await build({
  entryPoints: ['neural/browser.js'], bundle: true, minify: true, target: 'es2022',
  loader: { '.wasm': 'binary', '.jpg': 'dataurl' },
  define: {LOCAL_MODELS: JSON.stringify(localModels)}, outfile: out + '/neural.js',
});
for(const file of ['ort.wasm.min.mjs','ort-wasm-simd-threaded.mjs','ort-wasm-simd-threaded.wasm'])
  fs.copyFileSync('node_modules/onnxruntime-web/dist/'+file, out+'/'+file);
for(const file of ['compact.onnx','ONNX-LICENSE.txt'])
  fs.copyFileSync('neural/'+file,out+'/'+file);
const lab = fs.readFileSync('neural/page.html','utf8')
  .replace('<body>',()=>'<body><script>globalThis.cityParts='+count+'</script>'+parts)
  .replace('<!--LOCAL-->',localModels?'<option value="file">Local ONNX · ≤16 MiB</option><option value="server">Private server</option>':'')
  .replace('<!--FILE-->',localModels?'<input hidden type="file" id="file" accept=".onnx">':'');
fs.writeFileSync(out+'/neural.html',lab);

// Keep non-Seoul data out of the initial bundle.
for(const region of ['daegu','seongju']){
  fs.mkdirSync(out+'/'+region,{recursive:true});
  for(const name of ['map.bin','districts.json','overview.json','metadata.json','terrain.gz','cover.gz'])
    fs.copyFileSync('regions/'+region+'/'+name,out+'/'+region+'/'+name.replace('.gz','.bin'));
}
