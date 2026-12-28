import { corners, clamp, len } from './layout.js';
import { translate } from './locale.js';
export function makeAtlas(scene) {
  const layer = document.createElement('canvas'),
    [x0, z0, x1, z1] = scene.bounds,
    k = scene.name === 'factory' ? 19 : 2.4;
  layer.width = (x1 - x0) * k;
  layer.height = (z1 - z0) * k;
  const c = layer.getContext('2d');
  c.scale(k, k);
  c.translate(-x0, -z0);
  c.fillStyle = '#22333e';
  c.fillRect(x0, z0, x1 - x0, z1 - z0);
  const face = (p, b, s) => {
    c.beginPath();
    for (let i = 0; i < p.length; i++) c[i ? 'lineTo' : 'moveTo'](...p[i]);
    c.closePath();
    c.fillStyle = b;
    c.fill();
    if (s) {
      c.lineWidth = 0.52;
      c.strokeStyle = s;
      c.stroke();
    }
  };
  for(const f of scene.polygons)if(f.kind==='field')face(f.points,'#6d754a','#94a067');
  const order = ['plaza', 'park', 'water', 'road', 'footway', 'paint', 'building'],
    colors = ['#435968', '#34645a', '#296589', '#667a87', '#529e94', '#89a1a5', '#192733'];
  for (let i = 0; i < order.length; i++)
    for (let o of scene.polygons)
      if (o.kind === order[i]) face(o.points, o.crossing ? '#f6efdc' : colors[i], i === 6 ? '#425562' : null);
  for (let o of scene.boxes)
    face(corners(o), o.kind === 'planter' ? '#56836b' : o.kind === 'tree' ? '#3b725d' : '#24333a', '#607784');
  return { layer, x0, z0, x1, z1, scene };
}
export function mapDraw(cv, a, sim, center, range, rect, big, laser = false) {
  const { layer, x0, z0, x1, z1, scene } = a;
  const c = cv.getContext('2d'),
    w = cv.clientWidth,
    h = cv.clientHeight,
    s = w / range,
    pr = Math.min(2, devicePixelRatio || 1);
  if (cv.width !== Math.round(w * pr) || cv.height !== Math.round(h * pr)) {
    cv.width = Math.round(w * pr);
    cv.height = Math.round(h * pr);
  }
  c.setTransform(pr, 0, 0, pr, 0, 0);
  c.fillStyle = '#0e1d28';
  c.fillRect(0, 0, w, h);
  const u = (x) => w / 2 + s * (x - center.x),
    v = (z) => h / 2 + s * (z - center.z);
  c.drawImage(layer, u(x0), v(z0), (x1 - x0) * s, (z1 - z0) * s);
  const dot = (x, y, r, b) => {
    c.fillStyle = b;
    c.beginPath();
    c.arc(x, y, r, 0, 2 * Math.PI);
    c.fill();
  };
  function label(text, x, y, color = '#e1e8ed', size = 11) {
    text = translate(text, document.documentElement?.lang ?? 'en');
    c.font = '600 ' + size + 'px sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.lineWidth = 3;
    c.strokeStyle = '#0c1a2388';
    c.strokeText(text, x, y);
    c.fillStyle = color;
    c.fillText(text, x, y);
  }
  for (const o of scene.markers) {
    const x = u(o.x),
      z = v(o.z);
    if (x < 0 || z < 0 || x > w || z > h || (!big && len(o, sim.pos) * s < 25)) continue;
    dot(x, z, 3.6, '#ffe292');
    label(o.label, x, z - 13, '#f5edc9', big ? 14 : 11);
  }
  if (big && range > 270 && scene.central) {
    label('경복궁', u(-4), v(-537));
    label('종로', u(225), v(246));
    label('사직로', u(-230), v(-327));
    label('세종대로', u(28), v(35));
  }
  const p = sim.pos,
    x = u(p.x),
    z = v(p.z);
  for (const o of [...sim.people, ...sim.traffic, ...sim.items]) {
    c.save();
    c.translate(u(o.x), v(o.z));
    c.rotate(-o.yaw);
    if (o.type === 'walk') dot(0, 0, Math.max(big ? 3 : 1.8, 0.34 * s), '#f8fbfd');
    else {
      c.fillStyle = o.type ? '#b2cde1' : '#ff9557';
      c.fillRect((-o.w * s) / 2, (-o.d * s) / 2, o.w * s, o.d * s);
    }
    c.restore();
  }
  if (rect) {
    c.fillStyle = '#1decc728';
    c.strokeStyle = '#4af6d5';
    c.lineWidth = 2;
    let q = [u(rect.x0), v(rect.z0), (rect.x1 - rect.x0) * s, (rect.z1 - rect.z0) * s];
    c.fillRect(...q);
    c.strokeRect(...q);
  }
  if (sim.job) {
    c.strokeStyle = '#38f5cf';
    c.lineWidth = big ? 4 : 3;
    c.beginPath();
    c.moveTo(x, z);
    for (let o of sim.route) c.lineTo(u(o.x), v(o.z));
    c.stroke();
    let o = sim.route.at(-1);
    dot(u(o.x), v(o.z), 7, '#43fad6');
    dot(u(o.x), v(o.z), 3, '#19463e');
  }
  if (big && laser) {
    c.strokeStyle = '#6bfeda70';
    c.lineWidth = 0.7;
    c.beginPath();
    sim.scan.forEach((d, i) => {
      let a = p.yaw + (i * Math.PI) / 60;
      c.moveTo(x, z);
      c.lineTo(x - s * Math.sin(a) * d, z - s * Math.cos(a) * d);
    });
    c.stroke();
  }
  c.save();
  c.translate(x, z);
  c.rotate(-p.yaw);
  let g = c.createLinearGradient(0, 0, 0, -52);
  g.addColorStop(0, '#28fcda77');
  g.addColorStop(1, '#39f3e100');
  c.fillStyle = g;
  c.beginPath();
  c.moveTo(0, 0);
  c.lineTo(-34, -50);
  c.lineTo(34, -50);
  c.fill();
  c.beginPath();
  c.moveTo(0, -11);
  c.lineTo(8, 8);
  c.lineTo(0, 5);
  c.lineTo(-8, 8);
  c.closePath();
  c.strokeStyle = '#0a2e38';
  c.lineWidth = 3;
  c.stroke();
  c.fillStyle = '#51ffdb';
  c.fill();
  c.restore();
  if (!big) {
    dot(19, 19, 12, '#10202ddb');
    label('N', 19, 20, '#fff', 11);
    const dist = range > 400 ? 100 : range > 150 ? 25 : range > 65 ? 10 : 5;
    c.fillStyle = '#e2eaf7';
    c.fillRect(12, h - 10, dist * s, 1.8);
    label(dist + ' m', 12 + Math.max(12, (dist * s) / 2), h - 20, '#f6fcff', 10);
  }
}
