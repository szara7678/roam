// Create a self-contained, offline viewer from measured sensor frames.
// The JPEG and palette images are for display. Training used raw RGBA + uint16.
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { classId, calibration } from '../sensors.js';
const { createCanvas } = createRequire(import.meta.url)('@napi-rs/canvas');
const source = process.argv[2] || 'out/vision-frames', results = process.argv[3] || 'out/vision';
const out = process.argv[4] || 'out/vision10.html';
const csv = readFileSync(results + '/vision.csv', 'utf8').trim().split('\n').slice(1);
const rows = csv.map(line => line.split(',')).filter(r => r[1] === 'test');
const W = 320, H = 180, n = W * H, fx = calibration.K[0][0];
const cv = createCanvas(W, H), ctx = cv.getContext('2d');
const ids = [classId.pedestrian, classId.obstacle, classId.vehicle];
function image(draw, jpeg = false) {
  const pixels = ctx.createImageData(W, H);
  draw(pixels.data);
  ctx.putImageData(pixels, 0, 0);
  const type = jpeg ? 'image/jpeg' : 'image/png';
  return 'data:' + type + ';base64,' +
    (jpeg ? cv.toBuffer(type, 81) : cv.toBuffer(type)).toString('base64');
}
function report([key, split, light, seed, kind, y, r, d, rd]) {
  const raw = readFileSync(source + '/' + key + '.raw');
  const z = new Uint16Array(raw.buffer, raw.byteOffset + 4 * n, n);
  const labels = raw.subarray(6 * n);
  const rgb = image(bytes => bytes.set(raw.subarray(0, 4 * n)), true);
  const ramp = [[249,204,117],[245,138,87],[194,78,108],[124,71,142],[64,68,128],[36,48,91],[15,25,50]];
  const depth = image(bytes => {
    for (let i = 0; i < n; i++) {
      const j = z[i] ? Math.min(6, Math.floor(z[i] / 750)) : 6;
      bytes.set(ramp[j], i * 4);
      bytes[i * 4 + 3] = 255;
    }
  });
  let pixels = 0;
  const target = image(bytes => {
    for (let i = 0; i < n; i++) {
      const candidate = ids.includes(labels[i]);
      const positive = candidate && z[i] > 0 && z[i] <= 2500 &&
        Math.abs((i % W - 159.5) * z[i] / fx) <= 600;
      if (positive) pixels++;
      const color = positive ? [255,176,65] : candidate ? [111,169,185] : [23,38,57];
      bytes.set(color, i * 4);
      bytes[i * 4 + 3] = 255;
    }
  });
  if (Number(y) !== +(pixels >= 40)) throw Error('Label mismatch');
  return {key, kind, seed, y:+y, score:[+r,+d,+rd], rgb, depth, target, pixels};
}
const data = rows.map(report);
const page = `<!doctype html><html lang="ko"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>ROAM · AntBot 카메라 실험</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#f2f4f4;color:#162a3b;font:15px/1.6 system-ui,sans-serif;word-break:keep-all}
main{max-width:1230px;padding:4vw;margin:auto}header,nav,.row{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px}
header{font-size:13px;letter-spacing:.1em;border-bottom:1px solid #c3cdce;padding-bottom:15px}header b{font-size:17px}h1{font-size:clamp(22px,4vw,36px);margin:.8em 0 .2em;letter-spacing:-.04em}
p{margin:.2em 0;color:#4c6372}section{background:white;padding:clamp(15px,2.5vw,32px);border-radius:16px;margin:20px 0 15px}strong{font-size:clamp(16px,2vw,22px)}
button{font:inherit;font-size:14px;font-weight:600;border:1px solid #cad8df;padding:7px 12px;border-radius:8px;color:#285161;background:white;cursor:pointer}
button:hover,button:focus-visible{outline:2px solid #47a9ad}button.bad{color:#a2442c;border-color:#ecbfa6;background:#fff3e7}
button.active{background:#19475b;color:white;border-color:#19475b}
.trio{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:14px;margin:17px 0}img{display:block;width:100%;aspect-ratio:16/9;border-radius:7px;background:#14273b}
figure{margin:0}figcaption{font-size:13px;color:#4e6570;margin-top:6px}figcaption b{display:block;color:#243c4b;font-size:15px}
#scores{display:flex;flex-wrap:wrap;gap:13px 25px;margin:12px 0 8px;color:#476170;font-variant-numeric:tabular-nums}
#scores b{color:#173849}#status{border-radius:7px;padding:13px;background:#e6f5ef;color:#13695a;font-weight:600}
#status.fail{background:#fff0db;color:#933f20}#select{display:grid;gap:6px;grid-template-columns:repeat(12,1fr);margin-top:13px}#select button{padding:7px 0}
small{font-size:13px;color:#526b78}.explain{margin-top:22px;font-size:14px}
@media(max-width:770px){#select{grid-template-columns:repeat(6,1fr)}.trio{grid-template-columns:1fr 1fr}.trio figure:first-child{grid-column:span 2}.trio{gap:8px}.trio figcaption{font-size:12px}.trio figcaption b{font-size:13px}}
</style>
<main>
<header><b>ROAM &nbsp; / &nbsp; ANTBOT</b><span>v1.0 &nbsp; · &nbsp; CAMERA LAB</span></header>
<h1>카메라가 감속 시점을 찾았을까?</h1>
<p>광화문광장 모의 환경 · 비 온 뒤 · 시험 시드 524</p>
<p id="total"></p>
<section>
<nav><strong id="title"></strong><span><button id="back">이전</button> <button id="next">다음</button></span></nav>
<div class="trio">
<figure><img id="rgb" alt="가상 전방 카메라 영상"><figcaption><b>전방 RGB</b>320 × 180 원본의 JPEG 미리보기</figcaption></figure>
<figure><img id="depth" alt="광축 깊이"><figcaption><b>광축 깊이</b>금색은 0.75 m 미만, 남색은 4.5 m 이상 또는 미측정</figcaption></figure>
<figure><img id="target" alt="정답 마스크"><figcaption><b>정답 마스크</b>주황은 기준 이내, 하늘색은 그 밖의 대상</figcaption></figure>
</div>
<div id="scores"></div><div id="status" role="status"></div>
</section>
<div class="row"><b>시험 프레임 24장</b><button id="fail">오판 보기</button></div>
<div id="select"></div>
<div class="explain">
<p>픽셀 좌표는 왼쪽 위 중심이 (0, 0)이고 오른쪽과 아래로 증가합니다. 사람·차량·배치 물체 중 광축 깊이 2.5 m 이내, 좌우 0.60 m 이내의 픽셀이 40개 이상이면 감속 정답입니다.</p>
<p>정답 마스크는 채점에만 쓰입니다. RGB-D 모델은 원본 색상과 깊이의 요약값을 입력받아 0.5 이상일 때 속도 상한을 0.45 m/s로 낮춥니다. 오판한 장면에서는 정적 구조물이 가까웠는지도 확인해 보세요.</p>
<small>ROAM 시뮬레이터의 View.measure() 출력 · 맑은 낮과 해질녘 36장 학습 · 실제 카메라 또는 실제 주행 결과와는 차이가 있습니다. 지도 © OpenStreetMap contributors</small>
</div></main>
<script>
const data=${JSON.stringify(data)};
const el=id=>document.getElementById(id);
const incorrect=r=>Number(r.score[2]>=.5)!==r.y;
const good=data.filter(r=>!incorrect(r)).length;
el('total').textContent='RGB-D 감속 판정 '+good+' / '+data.length+' 정답 · '+(100*good/data.length).toFixed(1)+'%';
let index=0;
const steps=data.map((r,i)=>{
 const b=document.createElement('button');b.textContent=r.key;b.onclick=()=>show(i);el('select').append(b);return b;
});
function show(i){
 index=(i+data.length)%data.length;
 const r=data[index],truth=r.y?'감속':'유지',pred=r.score[2]>=.5?'감속':'유지';
 for(const k of ['rgb','depth','target'])el(k).src=r[k];
 el('title').textContent='#'+r.key+' · '+({person:'보행자',crate:'박스',barrier:'방호벽',cone:'고깔'})[r.kind];
 el('scores').innerHTML=r.score.map((s,j)=>'<span>'+['RGB','깊이','RGB-D'][j]+' 점수 <b>'+s.toFixed(3)+'</b></span>').join('');
 el('status').textContent=(incorrect(r)?'오판':'정답')+' · 기준 '+truth+' ('+r.pixels+'픽셀) · 예측 '+pred;
 el('status').className=incorrect(r)?'fail':'';
 steps.forEach((b,j)=>{b.className=j===index?'active':incorrect(data[j])?'bad':'';b.setAttribute('aria-pressed',String(j===index))});
}
el('next').onclick=()=>show(index+1);el('back').onclick=()=>show(index-1);
el('fail').onclick=()=>{for(let k=1;k<=data.length;k++)if(incorrect(data[(index+k)%data.length]))return show(index+k)};
document.addEventListener('keydown',e=>{if(e.key==='ArrowLeft')show(index-1);if(e.key==='ArrowRight')show(index+1)});
show(0);
</script></html>`;
writeFileSync(out, page);
