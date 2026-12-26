// Original stylised static landmark geometry. Source coordinates match layout.js.
// The gate has three real openings. Reliefs and eaves are visual, not collision surfaces.
import * as T from 'three';

const pi = Math.PI,
  { sin, cos } = Math;
const cube = new T.BoxGeometry(),
  sphere = new T.SphereGeometry(1, 12, 9);
const pole = new T.CylinderGeometry(1, 1, 1, 8),
  axis = new T.Vector3(0, 1, 0);
const identity = new T.Quaternion();

// Batch small carvings with vertex colour into one draw per architectural material.
function batch(root, name, x, y, z, metal = 0.04) {
  const vertices = [],
    normals = [],
    tints = [],
    idx = [],
    v = new T.Vector3();
  function add(c, geo, x = 0, y = 0, z = 0, w = 1, h = 1, d = 1, q = identity) {
    const start = vertices.length / 3,
      tint = new T.Color(c);
    const m = new T.Matrix4().compose(new T.Vector3(x, y, z), q, new T.Vector3(w, h, d));
    const nm = new T.Matrix3().getNormalMatrix(m);
    const { position, normal } = geo.attributes;
    for (let i = 0; i < position.count; i++) {
      v.fromBufferAttribute(position, i).applyMatrix4(m);
      vertices.push(v.x, v.y, v.z);
      v.fromBufferAttribute(normal, i).applyNormalMatrix(nm);
      normals.push(v.x, v.y, v.z);
      tints.push(tint.r, tint.g, tint.b);
    }
    const mirrored = w * h * d < 0;
    if (geo.index) for (const i of geo.index.array) idx.push(i + start);
    else
      for (let i = 0; i < position.count; i += 3)
        idx.push(start + i, start + i + (mirrored ? 2 : 1), start + i + (mirrored ? 1 : 2));
  }
  const rot = (a, b, c) => new T.Quaternion().setFromEuler(new T.Euler(a, b, c));
  const block = (c, x, y, z, w, h, d, rx = 0, ry = 0, rz = 0) =>
    add(c, cube, x, y, z, w, h, d, rot(rx, ry, rz));
  const oval = (c, x, y, z, w, h, d, rx = 0, ry = 0, rz = 0) =>
    add(c, sphere, x, y, z, w * 0.5, h * 0.5, d * 0.5, rot(rx, ry, rz));
  function rod(c, A, B, r, end = r, k = 8) {
    const a = new T.Vector3(...A),
      b = new T.Vector3(...B),
      delta = b.clone().sub(a),
      mid = a.add(b).multiplyScalar(0.5);
    const g = end === r && k === 8 ? pole : new T.CylinderGeometry(end / r, 1, 1, k);
    add(
      c,
      g,
      mid.x,
      mid.y,
      mid.z,
      r,
      delta.length(),
      r,
      new T.Quaternion().setFromUnitVectors(axis, delta.normalize()),
    );
  }
  function molding(c, point, r, n) {
    const path = new T.CatmullRomCurve3(
      Array.from({ length: 13 }, (_, i) => new T.Vector3(...point(i / 6 - 1))),
    );
    add(c, new T.TubeGeometry(path, n, r, 5, false));
  }
  function patch(c, points, triangles) {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(points.flat(), 3));
    g.setIndex(triangles);
    g.computeVertexNormals();
    add(c, g);
  }
  // Revolved elliptical profiles. Optional radial modulation gives the robe its folds.
  function lathe(c, rows, adjust = null, N = 28) {
    const p = [],
      t = [];
    for (let j = 0; j < rows.length; j++)
      for (let i = 0; i < N; i++) {
        const [y, rx, rz, cx = 0, cz = 0] = rows[j],
          a = (i * 2 * pi) / N;
        const [dx, dy, dz] = adjust ? adjust(a, j) : [0, 0, 0];
        p.push([cx + rx * sin(a) + dx, y + dy, cz + rz * cos(a) + dz]);
        const A = j * N + i,
          B = j * N + ((i + 1) % N);
        if (j > 0) t.push(A - N, B - N, A, B - N, B, A);
        if (i > 0 && i < N - 1) {
          if (j === 0) t.push(0, B, A);
          if (j === rows.length - 1) t.push(N * j, A, B);
        }
      }
    patch(c, p, t);
  }
  function seal() {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
    g.setAttribute('normal', new T.Float32BufferAttribute(normals, 3));
    g.setAttribute('color', new T.Float32BufferAttribute(tints, 3));
    g.setIndex(idx);
    g.computeBoundingSphere();
    const mat = new T.MeshStandardMaterial({
      vertexColors: true,
      roughness: metal > 0.15 ? 0.44 : 0.85,
      metalness: metal,
      side: T.DoubleSide,
      emissive: metal > 0.15 ? 0x1b0e00 : 0x000000,
    });
    const mesh = new T.Mesh(g, mat);
    mesh.position.set(x, y, z);
    mesh.name = name;
    mesh.userData.semantic = 'monument';
    mesh.castShadow = mesh.receiveShadow = true;
    root.add(mesh);
  }
  return { block, rod, add, oval, lathe, patch, molding, seal };
}

// Lettering as relief strokes so the inscriptions also work in offline browsers.
function inscription(b, word, origin, scale, c, vertical = false) {
  for (let i = 0; i < word.length; i++) {
    const offset = (i - (word.length - 1) / 2) * 1.21;
    const pos = (x, y) => [
      origin[0] + (x - 0.5 + (vertical ? 0 : offset)) * scale,
      origin[1] + (0.5 - y - (vertical ? offset : 0)) * scale,
      origin[2],
    ];
    const stroke = (...coords) => {
      for (let j = 2; j < coords.length; j += 2)
        b.rod(c, pos(coords[j - 2], coords[j - 1]), pos(coords[j], coords[j + 1]), 0.045 * scale);
    };
    function circle(x, y, r) {
      const [X, Y, Z] = pos(x, y);
      b.add(c, new T.TorusGeometry(r * scale, 0.045 * scale, 5, 16), X, Y, Z);
    }
    switch (word[i]) {
      case '세':
        stroke(0.31, 0.15, 0.22, 0.46, 0.02, 0.74);
        stroke(0.22, 0.46, 0.51, 0.71);
        stroke(0.46, 0.36, 0.68, 0.36);
        stroke(0.66, 0.09, 0.66, 0.89);
        stroke(0.93, 0.04, 0.93, 0.96);
        break;
      case '종':
        stroke(0.14, 0.04, 0.86, 0.04);
        stroke(0.49, 0.04, 0.47, 0.13, 0.15, 0.32);
        stroke(0.47, 0.13, 0.85, 0.32);
        stroke(0.5, 0.3, 0.5, 0.48);
        stroke(0.03, 0.49, 0.96, 0.49);
        circle(0.5, 0.78, 0.18);
        break;
      case '대':
        stroke(0.4, 0.16, 0.08, 0.16, 0.08, 0.75, 0.45, 0.75);
        stroke(0.58, 0.075, 0.58, 0.89);
        stroke(0.59, 0.45, 0.9, 0.45);
        stroke(0.9, 0.03, 0.9, 0.96);
        break;
      case '왕':
        circle(0.31, 0.2, 0.16);
        stroke(0.31, 0.36, 0.31, 0.51);
        stroke(0.02, 0.51, 0.62, 0.51);
        stroke(0.73, 0.02, 0.73, 0.58);
        stroke(0.72, 0.29, 0.98, 0.29);
        circle(0.49, 0.79, 0.17);
        break;
      case '이':
        circle(0.33, 0.44, 0.25);
        stroke(0.87, 0.04, 0.87, 0.96);
        break;
      case '순':
        stroke(0.51, 0.01, 0.43, 0.13, 0.16, 0.29);
        stroke(0.45, 0.11, 0.84, 0.29);
        stroke(0.03, 0.45, 0.97, 0.45);
        stroke(0.51, 0.45, 0.51, 0.72);
        stroke(0.18, 0.62, 0.18, 0.93, 0.87, 0.93);
        break;
      case '신':
        stroke(0.38, 0.03, 0.31, 0.22, 0.05, 0.54);
        stroke(0.31, 0.22, 0.61, 0.49);
        stroke(0.85, 0.02, 0.85, 0.71);
        stroke(0.22, 0.61, 0.22, 0.93, 0.9, 0.93);
        break;
      case '門':
        for (const s of [0, 1]) {
          const a = 0.075 + s * 0.85,
            q = s ? -0.32 : 0.32;
          stroke(a, 0.96, a, 0.07, a + q, 0.07, a + q, 0.48, a, 0.48);
          stroke(a, 0.27, a + q, 0.27);
        }
        stroke(0.94, 0.94, 0.76, 0.9);
        break;
      case '化':
        stroke(0.38, 0.04, 0.19, 0.32, 0.03, 0.45);
        stroke(0.21, 0.29, 0.21, 0.96);
        stroke(0.57, 0.04, 0.57, 0.84, 0.63, 0.91, 0.9, 0.91, 0.96, 0.72);
        stroke(0.91, 0.22, 0.72, 0.39, 0.43, 0.55);
        break;
      case '光':
        stroke(0.51, 0.03, 0.51, 0.49);
        stroke(0.09, 0.46, 0.93, 0.46);
        stroke(0.15, 0.1, 0.33, 0.33);
        stroke(0.85, 0.1, 0.68, 0.33);
        stroke(0.38, 0.47, 0.29, 0.76, 0.042, 0.94);
        stroke(0.64, 0.47, 0.64, 0.84, 0.69, 0.92, 0.92, 0.92, 0.96, 0.76);
        break;
    }
  }
}

// The three replicas in front of the Sejong statue. The offsets are local
// approximations for simulation and share positions with the plinth colliders.
// Reference for appearance: https://mediahub.seoul.go.kr/archives/2007110
function scienceWalk(root) {
  const bronze = 0xb58552, gold = 0xe8ba7d, shade = 0x62462f, patina = 0x453933;
  const turn = (x, y=0, z=0) => new T.Quaternion().setFromEuler(new T.Euler(x,y,z));
  function base(name,z,w) {
    const s = batch(root,name+' · 화강암 기단',3,0,z);
    s.block(0x31302d,0,.058,0,w-.078,.125,w-.078);
    s.block(0x494744,0,.157,0,w,.113,w);
    s.block(0x65645f,0,.215,0,w-.029,.018,w-.029);
    s.block(0x86755e,0,.158,w*.5+.002,.386,.083,.006);
    for(let j=0;j<3;j++) s.block(0x443629,-.013,.174-j*.019,w*.5+.006,.28-j*.03,.006,.002);
    return s;
  }
  const arm = base('혼천의',-25,1.90);
  arm.seal();
  const a = batch(root,'혼천의 · 금동 환과 지평선',3,0,-25,.38);
  // A horizontal brass drum suspended on four carved supports. Rings are
  // complete solids, allowing changing parallax through the central opening.
  const center = 1.024;
  for (let j=0;j<4;j++) {
    const q=pi*.25+pi*.5*j, x=sin(q), z=cos(q);
    const run=[[.224,.592,.047],[.278,.615,.061],[.36,.571,.032],[.584,.623,.051],[.691,.647,.077],[.809,.625,.057],[.881,.60,.061],[.947,.657,.089]];
    a.lathe(bronze,run.map(([y,r,k])=>[y,k,k,x*r,z*r]),(t,k)=>[.006*sin(3*t+k),0,.007*cos(3*t+k)],12);
    for(const [y,r] of [[.276,.622],[.668,.653],[.929,.672]]) a.oval(gold,r*x,y,r*z,.154,.073,.153);
    a.rod(shade,[0,.366,0],[x*.59,.509,z*.59],.026,.013);
  }
  a.rod(bronze,[0,.245,0],[0,.39,0],.153,.064,16);
  a.rod(bronze,[0,.365,0],[0,.998,0],.022);
  a.oval(0xd2a257,0,center,0,.208,.208,.208);
  const loop=(r,tube,rx,ry,rz=0,tone=bronze,y=center)=>
    a.add(tone,new T.TorusGeometry(r,tube,6,48),0,y,0,1,1,1,turn(rx,ry,rz));
  for(const [r,th,rx,ry] of [[.637,.026,0,0],[.581,.017,0,0],[.628,.022,0,pi/2],[.551,.021,.35,.91],[.511,.013,.35,.91],[.487,.015,-.98,.28],[.47,.012,.85,1.44],[.424,.018,1.12,.31]]) {
    loop(r,th,rx,ry);
  }
  a.rod(gold,[-.314,.585,-.313],[.314,1.462,.313],.019);
  const band=(r,y,h)=>{
    a.add(bronze,new T.CylinderGeometry(r,r,h,56,1,true),0,y,0);
    for(const k of [-1,1])loop(r,.01,pi/2,0,0,k<0?shade:gold,y+k*h*.5);
  };
  band(.684,center,.127);
  for(let j=0;j<96;j++) {
    const t=2*pi*j/96;
    a.block(j%4?shade:patina,.686*sin(t),1.072,.686*cos(t),.005,j%4?.021:.047,.006,0,t);
    if(j%4===0) a.block(gold,.636*sin(t),center+.636*cos(t),.026,.011,.063,0,0,-t);
  }
  a.seal();
  const stone=base('측우기',-31,1.43);
  stone.block(0xbcb7ad,0,.617,0,.73,.792,.73);
  stone.block(0xaaa6a0,0,1.02,0,.68,.023,.68);
  // Inscription on the front face (測雨臺).
  const mark=(x,y,u,v)=>stone.rod(0x363632,[x,.63+y,.368],[u,.63+v,.368],.008);
  for(const side of [-1,1]){
    mark(side*.036,.258,side*.036,.165);
    mark(side*.076,.057,side*.076,-.073);
    mark(side*.066,-.139,side*.066,-.174);
  }
  for(let i=0;i<4;i++)mark(-.036,.257-i*.031,.036,.257-i*.031);
  mark(-.077,.265,-.062,.246);mark(-.088,.219,-.071,.207);mark(-.086,.133,-.051,.185);
  mark(.062,.25,.062,.175);mark(.089,.273,.089,.133);mark(.088,.133,.065,.138);
  mark(-.026,.153,-.042,.128);mark(.02,.152,.04,.134);
  mark(-.09,.091,.09,.091);mark(0,.09,0,-.073);mark(-.075,.057,.075,.057);
  for(const x of [-.052,.028])for(const y of [.018,-.024])mark(x,y,x+.026,y-.013);
  for(const y of [-.13,-.161,-.19,-.22,-.254,-.278])mark(-.082,y,.082,y);
  mark(0,-.115,0,-.156); mark(-.083,-.19,-.083,-.214);mark(.083,-.19,.083,-.214);
  mark(0,-.238,0,-.277);
  stone.seal();
  const gauge=batch(root,'측우기 · 금동 원통',3,0,-31,.31);
  gauge.rod(bronze,[0,1.01,0],[0,1.405,0],.139,.14,26);
  gauge.rod(0x211917,[0,1.405,0],[0,1.406,0],.126,.126,26);
  for(const y of [1.041,1.14,1.256,1.388,1.405]) gauge.add(y===1.405?gold:shade,new T.TorusGeometry(.14,.006,5,30),0,y,0,1,1,1,turn(pi/2));
  gauge.seal();
  const bowl=base('앙부일구',-35.35,1.43);
  bowl.seal();
  const dial=batch(root,'앙부일구 · 금동 해시계',3,0,-35.35,.34);
  const r=.556, top=.81;
  for(const k of [-1,1]) for(const h of [-1,1]) {
    dial.rod(shade,[k*.345,.223,h*.347],[k*.302,.593,h*.301],.046,.069);
    dial.oval(bronze,k*.345,.252,h*.347,.127,.078,.132);
  }
  dial.add(bronze,new T.SphereGeometry(r,42,16,0,pi*2,pi/2,pi/2),0,top,0,1,.901,1);
  dial.add(shade,new T.SphereGeometry(r-.014,42,16,0,pi*2,pi/2,pi/2),0,top,0,1,.886,1);
  dial.add(gold,new T.RingGeometry(r-.018,r+.043,48),0,top,0,1,1,1,turn(-pi/2));
  dial.add(bronze,new T.TorusGeometry(r+.042,.018,6,48),0,top,0,1,1,1,turn(pi/2));
  for(let j=1;j<=8;j++) {
    const q=j*pi/18;
    dial.add(0xbe935e,new T.TorusGeometry((r-.015)*sin(q),.005,4,40),0,top-(r-.015)*.884*cos(q),0,1,1,1,turn(pi/2));
  }
  for(let j=0;j<12;j++) {
    const q=j*pi/12;
    dial.add(gold,new T.TorusGeometry(r-.017,.004,4,24,pi),0,top,0,1,.885,1,turn(0,q,pi));
  }
  dial.rod(gold,[0,.52,.398],[0,.79,0],.056,.004);
  dial.seal();
}

function sejong(root) {
  const stone = batch(root, '세종대왕 · 화강암 기단', 3, 0, -48),
    { block: B, rod: R } = stone;
  B(0x736f66, 0, 0.13, 0, 12, 0.26, 10);
  // The shadow gaps sit behind individual dressed blocks. The outer
  // dimensions remain inside the mapped 12 x 10 m footprint.
  B(0x504e49, 0, 0.277, 0, 11.955, 0.048, 9.87);
  B(0x777062, 0, 0.49, 0, 11.799, 0.427, 9.654);
  for (const side of [-1, 1]) {
    for (let j = 0; j < 9; j++) {
      const x = (j - 4) * 1.309;
      B([0xb8b3a4, 0xc6c0ae, 0xc1b9ab][j % 3], x, 0.498, side * 4.849, 1.292, 0.402, 0.078);
    }
    for (let j = 0; j < 7; j++) {
      const z = (j - 3) * 1.378;
      B([0xb5b1a3, 0xc3bbae, 0xbeb8ab][j % 3], side * 5.897, 0.498, z, 0.074, 0.402, 1.36);
    }
  }
  B(0xd4cdbd, 0, 0.715, 0, 11.87, 0.068, 9.778);
  B(0x82796d, 0, 0.757, 0, 11.763, 0.028, 8.318);
  B(0xb1aca1, 0, 2.12, 0, 9.58, 2.86, 7.93);
  B(0xd8d0be, 0, 2.14, 3.959, 7.61, 2.79, 0.128);
  for (const s of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const x0 = 2.19 + i * 0.53,
        x1 = 5.91 - i * 0.405,
        y = 0.731 + i * 0.928;
      const shape = new T.Shape();
      shape.moveTo(x0, y);
      shape.lineTo(x1, y);
      shape.lineTo(x1 - 0.397, y + 0.909);
      shape.lineTo(x0 + 0.522, y + 0.909);
      shape.closePath();
      const g = new T.ExtrudeGeometry(shape, { depth: 8.22, bevelEnabled: false });
      stone.add([0xc5beb1, 0xccc4b3, 0xd2ccbf][i], g, 0, 0, -4.11, s, 1, 1);
    }
    R(0x79746b, [2.18 * s, 0.72, 4.12], [3.77 * s, 3.53, 4.12], 0.032);
    R(0xe7e0d1, [2.216 * s, 0.74, 4.138], [3.807 * s, 3.53, 4.138], 0.022);
    for (let i = 0; i < 3; i++) {
      const y = 0.733 + i * 0.928,
        x = 2.19 + i * 0.529;
      const edge = 5.916 - i * 0.405;
      B(0x857c70, (x + edge) * 0.5 * s, y + 0.019, 4.116, edge - x, 0.039, 0.02);
      B(0xe0dacb, (x + edge) * 0.5 * s, y + 0.052, 4.12, edge - x, 0.021, 0.027);
      const offset = (x + edge) * 0.5;
      B(0x9c9285, s * offset, y + 0.47, 4.112, 0.015, 0.869, 0.013);
    }
    for (let k = 1; k < 8; k++) {
      const z = -4.11 + 1.0275 * k;
      R(0x958e81, [5.904 * s, 0.746, z], [4.703 * s, 3.5, z], 0.013);
    }
  }
  B(0xa2998a, 0, 3.508, 0, 9.41, 0.073, 8.239);
  B(0xe1daca, 0, 3.568, 0, 9.464, 0.068, 8.291);
  B(0x9c988d, 0, 3.618, 0, 7.36, 0.137, 5.48);
  B(0xbdb7a9, 0, 3.916, 0, 6.92, 0.49, 5.15);
  B(0x817667, 0, 4.158, 0, 5.54, 0.099, 4.44);
  for (let i = -2; i <= 2; i++) B(0x9e988a, i * 1.3, 3.91, 2.578, 0.013, 0.48, 0.009);
  inscription(stone, '세종대왕', [0, 2.256, 4.04], 0.836, 0x231f1d);
  stone.seal();

  const bronze = batch(root, '세종대왕 · 금동 조형물', 3, 4.2, -48, 0.265);
  const { block, rod, oval, lathe } = bronze;
  const gold = 0xd6a166,
    shade = 0x91633e,
    bright = 0xe8c18a,
    dark = 0x633f2c,
    light = 0xe7bc89;
  // Narrow chased ridges and grooves sit on the cast surface. A shared
  // low-resolution bead keeps the small reliefs within the landmark budget.
  const beadMesh = new T.SphereGeometry(1, 6, 4);
  function bead(c, x, y, z, w, h = w, d = w) {
    bronze.add(c, beadMesh, x, y, z, w * 0.5, h * 0.5, d * 0.5);
  }
  function relief(c, path, r, segments = 12) {
    const curve = new T.CatmullRomCurve3(path.map((p) => new T.Vector3(...p)));
    bronze.add(c, new T.TubeGeometry(curve, segments, r, 4));
  }
  function scroll(x, y, z, w, h) {
    const points = Array.from({ length: 15 }, (_, i) => {
      const t = i / 14,
        a = 3.3 * pi * t;
      return [x + w * (1 - t) * cos(a), y + h * (1 - t) * sin(a), z];
    });
    relief(gold, points, 0.025, 10);
    relief(
      light,
      points.map(([x, y, z]) => [x, y + 0.008, z + 0.017]),
      0.012,
      10,
    );
  }
  // Throne, carved panels and footrest.
  block(shade, 0, 1.09, -0.72, 4.22, 2.18, 2.06);
  block(dark, 0, 1.054, -0.73, 4.34, 1.72, 2.12);
  block(gold, 0, 2.073, -0.687, 4.42, 0.261, 2.24);
  block(gold, 0, 0.285, 1.145, 3.21, 0.57, 1.59);
  block(shade, 0, 0.506, 1.143, 3.3, 0.149, 1.671);
  block(gold, 0, 2.362, -1.611, 4.25, 2.076, 0.232);
  block(shade, 0, 3.309, -1.612, 4.47, 0.167, 0.325);
  for (let i = -2; i <= 2; i++) {
    block(dark, i * 0.635, 0.278, 1.947, 0.57, 0.381, 0.031);
    block(gold, i * 0.635, 0.277, 1.97, 0.501, 0.305, 0.022);
    const x = i * 0.635;
    block(shade, x, 0.277, 1.986, 0.434, 0.252, 0.015);
    block(gold, x, 0.277, 1.996, 0.403, 0.224, 0.013);
    scroll(x, 0.261, 2.006, 0.178, 0.105);
  }
  for (const s of [-1, 1]) {
    block(gold, s * 1.846, 1.075, 0.327, 0.651, 1.792, 0.121);
    block(shade, s * 1.846, 1.089, 0.399, 0.432, 1.498, 0.056);
    for (let i = 0; i < 3; i++) {
      const y = 0.484 + i * 0.49;
      block(gold, s * 1.846, y, 0.436, 0.382, 0.45, 0.026);
      scroll(s * 1.846, y - 0.028, 0.467, s * 0.164, 0.169);
    }
    for (const x of [1.58, 2.115]) {
      block(bright, s * x, 1.06, 0.411, 0.033, 1.694, 0.039);
      block(dark, s * (x - 0.034), 1.06, 0.406, 0.029, 1.682, 0.036);
    }
    block(shade, s * 2.035, 2.661, 0.092, 0.123, 0.903, 0.109);
    rod(bright, [s * 2.075, 2.238, 0.251], [s * 2.075, 3.28, 0.251], 0.021);
    rod(shade, [s * 1.468, 2.704, 0.055], [s * 2.054, 3.216, 0.058], 0.079);
    rod(gold, [s * 1.661, 3.236, 0.11], [s * 2.212, 3.267, 0.111], 0.076);
    scroll(s * 2.2, 3.286, 0.184, s * 0.121, 0.092);
    block(shade, s * 2.057, 2.733, -0.783, 0.152, 1.099, 1.923);
    block(gold, s * 2.059, 3.233, -0.754, 0.278, 0.171, 2.303);
    for (const z of [-1.541, 0.16]) {
      rod(gold, [s * 2.06, 2.11, z], [s * 2.06, 3.386, z], 0.116, 0.081, 10);
      bead(bright, s * 2.06, 3.369, z, 0.257, 0.191, 0.272);
      bead(shade, s * 2.06, 3.45, z, 0.111, 0.094, 0.111);
    }
    oval(shade, s * 0.91, 0.722, 1.33, 0.731, 0.446, 1.049, -0.09);
  }
  // The robe is tensioned over two knees. The central drape falls into a
  // shallow catenary with nested folds, then changes into pleats near the hem.
  const courses = 23;
  const skirt = Array.from({ length: courses }, (_, j) => {
    const q = j / (courses - 1);
    return [
      0.588 + q * 2.002,
      1.533 - 0.209 * q + 0.093 * sin(pi * q),
      1.157 + 0.052 * q,
      0,
      0.561 - q * 0.364,
    ];
  });
  skirt.push(
    [2.802, 1.226, 1.077, 0, 0.004],
    [2.821, 1.002, 0.814, 0, -0.211],
    [2.902, 0.855, 0.63, 0, -0.347],
  );
  const seam = [];
  lathe(
    gold,
    skirt,
    (a, j) => {
      const q = Math.min(1, j / (courses - 1)),
        t = sin(a),
        f = Math.max(0, cos(a)),
        knee = Math.exp(-((Math.abs(t) - 0.664) ** 2) * 19) * f,
        sag = Math.exp(-3.86 * t * t) * f,
        rib = cos(10 * a - 0.8 * q) * 0.063 + sin(19 * a + 2.6 * q) * 0.024,
        ridge = 0.006 * Math.exp(-2400 * t * t) * f,
        pleat = 0.11 * cos(13 * a + 2.2 * t * q + 0.37 * sin(3 * q)) * (1 - q) ** 2,
        scarf =
          (0.094 * sin(11 * q - 8 * t * t + 0.57 * t) + 0.022 * sin(20 * q - 16 * t * t + 1.6 * t)) * sag,
        hem = (0.081 * sin(14 * a + 0.4) + 0.047 * sin(8 * a + 1.61)) * (1 - q) ** 4;
      const taper = j >= courses ? [0.71, 0.46, 0.12][j - courses] : 1;
      const displacement = [
        (rib * (1 - 0.64 * q) + hem) * t,
        (hem -
          0.355 * sag * q ** 1.46 +
          0.142 * knee * q ** 2 +
          0.217 * knee * (1 - q) ** 5 -
          0.027 * cos(5 * a + q * 2.8)) *
          taper,
        (0.505 * knee + scarf + ridge + pleat + 0.47 * rib - 0.255 * sag + 0.019 * cos(19 * a + q) * f) *
          taper,
      ];
      if (a === 0 && j < courses + 1)
        seam.push([0, skirt[j][0] + displacement[1], skirt[j][2] + skirt[j][4] + displacement[2]]);
      return displacement;
    },
    72,
  );
  relief(gold, seam, 0.014, 22);
  relief(
    light,
    seam.map(([x, y, z]) => [x + 0.005, y, z + 0.009]),
    0.006,
    22,
  );
  lathe(
    gold,
    [
      [2.501, 0.912, 0.679, 0, -0.37],
      [2.878, 0.95, 0.679, 0, -0.397],
      [3.041, 0.984, 0.708, 0, -0.401],
      [3.314, 1.018, 0.721, 0, -0.409],
      [3.621, 1.042, 0.73, 0, -0.416],
      [4.059, 1.037, 0.655, 0, -0.444],
      [4.284, 0.985, 0.621, 0, -0.433],
      [4.384, 0.852, 0.565, 0, -0.424],
      [4.521, 0.39, 0.442, 0, -0.39],
    ],
    (a, j) => [
      0,
      0.031 * cos(9 * a + j * 0.7),
      (0.034 * sin(8 * a + j) + 0.024 * cos(15 * a + j * 0.6)) * cos(a),
    ],
    42,
  );
  lathe(shade, [
    [2.707, 0.996, 0.767, 0, -0.388],
    [2.748, 1.009, 0.782, 0, -0.388],
    [2.948, 1.004, 0.784, 0, -0.384],
    [2.971, 0.975, 0.763, 0, -0.384],
  ]);
  for (let i = -3; i <= 3; i++) {
    const a = i * 0.382;
    block(light, sin(a), 2.841, 0.772 * cos(a) - 0.358, 0.255, 0.169, 0.037, 0, a);
    block(gold, 1.021 * sin(a), 2.841, 0.791 * cos(a) - 0.353, 0.217, 0.127, 0.021, 0, a);
    bead(bright, 1.042 * sin(a), 2.841, 0.804 * cos(a) - 0.348, 0.065);
  }
  for (const s of [-1, 1]) {
    relief(
      shade,
      [
        [s * 0.34, 4.551, -0.12],
        [s * 0.258, 4.432, 0.051],
        [0, 4.134, 0.248],
      ],
      0.055,
      6,
    );
    relief(
      bright,
      [
        [s * 0.34, 4.564, -0.111],
        [s * 0.249, 4.46, 0.097],
        [0, 4.191, 0.263],
      ],
      0.019,
      6,
    );
  }
  // Flush chased roundel, a coiled dragon and small cloud curls.
  const crest = (x, y) => [x, 3.605 + y, 0.364 - 0.338 * x * x - 0.164 * y * y - 0.05 * y];
  const rim = (radius, phase) =>
    Array.from({ length: 49 }, (_, i) => {
      const a = (i * pi) / 24;
      const r = radius + phase * sin(18 * a);
      return crest(r * sin(a), r * cos(a));
    });
  relief(gold, rim(0.587, 0.019), 0.016, 56);
  relief(light, rim(0.56, 0), 0.01, 40);
  const dragon = [
    [-0.128, 0.321],
    [0.125, 0.281],
    [0.29, 0.164],
    [0.157, 0.043],
    [-0.205, 0.091],
    [-0.331, -0.037],
    [-0.199, -0.145],
    [0.185, -0.166],
    [0.234, -0.337],
    [0.011, -0.436],
    [-0.173, -0.325],
    [0.019, -0.249],
  ];
  relief(
    gold,
    dragon.map(([x, y]) => crest(x, y)),
    0.029,
    32,
  );
  relief(
    gold,
    dragon.map(([x, y]) => crest(x, y + 0.025)),
    0.036,
    32,
  );
  relief(
    light,
    dragon.map(([x, y]) => crest(x, y + 0.058)),
    0.012,
    32,
  );
  for (let i = 0; i < 9; i++) {
    const a = (2 * pi * i) / 9;
    const [x, y, z] = crest(0.438 * sin(a), 0.438 * cos(a));
    scroll(x, y, z - 0.006, 0.089, 0.074);
    relief(
      gold,
      [
        crest(0.29 * sin(a), 0.29 * cos(a)),
        crest(0.39 * sin(a + 0.25), 0.39 * cos(a + 0.25)),
        crest(0.483 * sin(a + 0.31), 0.483 * cos(a + 0.31)),
      ],
      0.011,
      5,
    );
  }
  bead(bright, -0.211, 3.925, 0.347, 0.211, 0.139, 0.104);
  bead(shade, -0.211, 3.957, 0.397, 0.049);
  // Left and right sleeves and cuffs, hand and opened book.
  for (const s of [-1, 1]) {
    const elbow = [s * 1.359, 3.157, -0.025],
      wrist = s < 0 ? [-1.344, 3.924, 0.823] : [1.271, 2.995, 0.823];
    oval(gold, s * 0.963, 3.814, -0.373, 0.895, 1.138, 0.954, 0, 0, s * 0.34);
    rod(gold, [s * 0.994, 4, -0.353], elbow, 0.453, 0.568, 16);
    oval(gold, ...elbow, 1.134, 1.094, 1.064);
    // Elliptical sleeves sag below the forearm. Surface ripples bridge
    // the lower cuff and the robe instead of terminating in a flat tube.
    const path = [],
      faces = [],
      steps = 18,
      slices = 21;
    const dir = new T.Vector3(...wrist).sub(new T.Vector3(...elbow)).normalize();
    const across = new T.Vector3(1, 0, 0).cross(dir).normalize();
    const right = new T.Vector3().crossVectors(dir, across);
    for (let j = 0; j <= steps; j++) {
      const t = j / steps;
      const center = new T.Vector3(...elbow).lerp(new T.Vector3(...wrist), t);
      center.y -= 0.164 * sin(pi * t);
      for (let k = 0; k < slices; k++) {
        const a = (k / slices) * 2 * pi;
        const r =
          0.547 -
          0.172 * t +
          0.117 * sin(pi * t) +
          0.051 * cos(6 * pi * t + 1.22 * cos(a)) * sin(pi * t) +
          sin(pi * t) * (0.074 * cos(3 * a + t * 4) + 0.035 * sin(10 * a + 2 * t));
        const p = center
          .clone()
          .addScaledVector(across, r * cos(a))
          .addScaledVector(right, r * sin(a));
        p.y -= 0.138 * sin(pi * t) * Math.max(0, cos(a));
        p.y += t ** 2 * sin(a) * 0.09;
        p.z -= t ** 2 * sin(a) * 0.065;
        path.push(p.toArray());
        const A = j * slices + k,
          B = j * slices + ((k + 1) % slices);
        if (j > 0) faces.push(A - slices, B - slices, A, A, B - slices, B);
      }
    }
    bronze.patch(gold, path, faces);
    const cuff = [wrist[0], wrist[1] + (s < 0 ? 0.101 : 0), wrist[2] + 0.069];
    rod(light, wrist, cuff, 0.392, 0.385, 18);
    rod(dark, cuff, [cuff[0], cuff[1] + 0.018, cuff[2] + 0.028], 0.337, 0.333, 18);
  }
  // Raised hand, palm turned slightly inward. Finger tips curl back towards
  // the book. Individual knuckles taper into the heel of the palm.
  rod(gold, [-1.341, 3.896, 0.88], [-1.349, 4.079, 1.028], 0.139, 0.153, 12);
  oval(gold, -1.349, 4.121, 1.029, 0.351, 0.425, 0.286, 0.384, 0, -0.073);
  for (let i = 0; i < 4; i++) {
    const x = -1.493 + i * 0.078;
    const y = [4.386, 4.472, 4.522, 4.468][i];
    const z = 1.067 + i * 0.028;
    const a = [x, 4.183, z - 0.082],
      b = [x - 0.024, y - 0.057, z],
      c = [x + 0.014, y, z + 0.078];
    rod(gold, a, b, 0.051, 0.046, 7);
    bead(gold, ...b, 0.093);
    rod(light, b, c, 0.046, 0.037, 7);
    bead(light, ...c, 0.074);
  }
  oval(light, -1.253, 4.121, 1.111, 0.159, 0.256, 0.142, 0.23, 0, -0.419);
  rod(gold, [-1.243, 4.159, 1.14], [-1.127, 4.376, 1.143], 0.073, 0.054);
  bead(light, -1.128, 4.39, 1.146, 0.105, 0.139, 0.107);
  // Bound leaves rise from the spine, roll across the supporting hand
  // and droop at the outside edges. Thin offsets expose the fore-edge.
  oval(gold, 1.31, 3.044, 1.112, 0.461, 0.309, 0.658, -0.075);
  for (let i = 0; i < 4; i++) {
    const x = 1.192 + 0.078 * i;
    rod(light, [x, 3.023, 1.181], [x + 0.012, 3.106, 1.453], 0.047, 0.044, 6);
    bead(gold, x + 0.012, 3.108, 1.451, 0.084, 0.096, 0.081);
  }
  for (const side of [-1, 1]) {
    const page = (t, u, h) => {
      const bend = side < 0 ? 0.471 : 0.164;
      return [
        1.315 + side * (side < 0 ? 0.953 : 0.665) * t,
        3.191 + h + (side < 0 ? 0.019 : 0.112) * sin(pi * t) - bend * t - u * 0.039,
        1.123 + 0.401 * u + 0.094 * sin(pi * t) + (side < 0 ? 0.149 * t : -0.055 * t),
      ];
    };
    for (const [i, offset] of [-0.08, -0.043, -0.014, 0.015, 0.042, 0.066].entries()) {
      const rows = [],
        faces = [];
      for (let k = 0; k <= 12; k++) {
        const t = k / 12;
        rows.push(page(t, -1, offset), page(t, 1, offset), page(t, 1, offset - 0.027));
        if (k) {
          const n = 3 * k;
          faces.push(n - 3, n - 2, n, n - 2, n + 1, n, n - 2, n - 1, n + 1, n - 1, n + 2, n + 1);
        }
      }
      bronze.patch([dark, gold, light, gold, bright, light][i], rows, faces);
    }
    const corners = [page(1, -1, 0.067), page(1, 1, 0.067), page(1, -1, -0.107), page(1, 1, -0.107)];
    bronze.patch(shade, corners, [0, 1, 2, 2, 1, 3]);
    relief(
      bright,
      Array.from({ length: 13 }, (_, i) => page(i / 12, 1, 0.069)),
      0.009,
    );
  }

  // Neck and head. The frontal shell rolls into the cheek bones below the
  // eyes. A narrower chin leaves room for the tips of the separate whiskers.
  rod(gold, [0, 4.277, -0.389], [0, 4.934, -0.337], 0.33, 0.294, 16);
  lathe(
    gold,
    [
      [4.523, 0.167, 0.216, 0, -0.203],
      [4.591, 0.257, 0.294, 0, -0.173],
      [4.68, 0.307, 0.329, 0, -0.156],
      [4.786, 0.348, 0.347, 0, -0.155],
      [4.893, 0.36, 0.361, 0, -0.16],
      [4.995, 0.366, 0.359, 0, -0.161],
      [5.048, 0.363, 0.342, 0, -0.162],
      [5.123, 0.364, 0.364, 0, -0.163],
      [5.188, 0.361, 0.364, 0, -0.165],
      [5.322, 0.356, 0.366, 0, -0.181],
    ],
    (a, j) => {
      const cheek = Math.exp(-((Math.abs(sin(a)) - 0.54) ** 2) * 12) * Math.max(0, cos(a));
      return [0, 0, 0.041 * cheek * (j === 5 ? 1 : j === 6 ? -0.36 : 0.38)];
    },
    32,
  );
  for (const side of [-1, 1]) {
    bead(gold, side * 0.365, 4.974, -0.127, 0.114, 0.266, 0.14);
    bead(shade, side * 0.384, 4.992, -0.065, 0.047, 0.151, 0.054);
    bead(bright, side * 0.373, 4.886, -0.081, 0.08);
    const brow = [
      [0.052, 5.112, 0.201],
      [0.143, 5.141, 0.192],
      [0.205, 5.14, 0.169],
      [0.269, 5.121, 0.119],
    ];
    relief(
      shade,
      brow.map(([x, y, z]) => [side * x, y, z]),
      0.023,
      8,
    );
    relief(
      light,
      brow.map(([x, y, z]) => [side * x, y + 0.025, z]),
      0.014,
      8,
    );
    const eye = [
      [0.09, 5.043, 0.187],
      [0.145, 5.055, 0.186],
      [0.202, 5.051, 0.169],
      [0.235, 5.048, 0.142],
    ];
    relief(
      dark,
      eye.map(([x, y, z]) => [side * x, y, z]),
      0.016,
      8,
    );
    relief(
      light,
      eye.map(([x, y, z]) => [side * x, y - 0.022, z]),
      0.012,
      8,
    );
    bead(gold, side * 0.062, 4.917, 0.236, 0.097, 0.064, 0.087);
    bead(shade, side * 0.053, 4.9, 0.264, 0.041, 0.019, 0.031);
    const whiskers = [
      [0.008, 4.827, 0.231],
      [0.086, 4.836, 0.21],
      [0.167, 4.809, 0.186],
      [0.217, 4.765, 0.139],
    ];
    relief(
      shade,
      whiskers.map(([x, y, z]) => [side * x, y, z]),
      0.031,
      9,
    );
    relief(
      gold,
      whiskers.map(([x, y, z]) => [side * x, y + 0.017, z + 0.012]),
      0.021,
      9,
    );
    relief(
      light,
      [
        [0.129 * side, 4.911, 0.192],
        [0.198 * side, 4.837, 0.162],
        [0.223 * side, 4.79, 0.121],
      ],
      0.012,
      5,
    );
  }
  lathe(
    light,
    [
      [4.893, 0.029, 0.048, 0, 0.222],
      [4.926, 0.071, 0.078, 0, 0.223],
      [4.952, 0.067, 0.08, 0, 0.223],
      [5.014, 0.043, 0.054, 0, 0.199],
      [5.124, 0.041, 0.031, 0, 0.184],
    ],
    null,
    12,
  );
  bead(shade, 0, 4.773, 0.203, 0.216, 0.032, 0.049);
  bead(light, 0, 4.749, 0.208, 0.154, 0.039, 0.044);
  lathe(
    shade,
    [
      [4.196, 0.019, 0.023, 0, 0.265],
      [4.297, 0.102, 0.069, 0, 0.239],
      [4.483, 0.164, 0.115, 0, 0.174],
      [4.636, 0.173, 0.128, 0, 0.139],
      [4.709, 0.126, 0.091, 0, 0.127],
    ],
    (a, j) => [0, 0, 0.022 * cos(a) * sin(8 * a - 0.64 * j)],
    22,
  );
  for (let i = -4; i <= 4; i++) {
    const x = 0.032 * i;
    relief(
      i % 2 === 0 ? gold : light,
      [
        [x, 4.665 - 0.014 * Math.abs(i), 0.232 - 3 * x * x],
        [x + 0.009, 4.536, 0.279 - 1.91 * x * x],
        [0.82 * x, 4.343, 0.296 - 1.6 * x * x],
        [x * 0.33, 4.19 + 0.038 * Math.abs(i), 0.281],
      ],
      0.013,
      7,
    );
  }
  // Folded crown with a rolled lower band and paired upturned wings.
  lathe(gold, [
    [5.216, 0.376, 0.375, 0, -0.181],
    [5.338, 0.382, 0.383, 0, -0.192],
    [5.501, 0.349, 0.36, 0, -0.206],
    [5.623, 0.286, 0.321, 0, -0.228],
    [5.68, 0.187, 0.243, 0, -0.237],
    [5.694, 0.066, 0.118, 0, -0.245],
  ]);
  lathe(shade, [
    [5.21, 0.384, 0.385, 0, -0.181],
    [5.243, 0.387, 0.384, 0, -0.184],
  ]);
  lathe(bright, [
    [5.244, 0.388, 0.383, 0, -0.183],
    [5.261, 0.39, 0.382, 0, -0.184],
  ]);
  for (const side of [-1, 1]) {
    lathe(
      light,
      [
        [5.523, 0.152, 0.164, side * 0.161, -0.361],
        [5.726, 0.158, 0.183, side * 0.155, -0.358],
        [5.873, 0.137, 0.155, side * 0.142, -0.339],
        [5.962, 0.114, 0.129, side * 0.137, -0.317],
        [6.082, 0.079, 0.098, side * 0.141, -0.286],
        [6.139, 0.018, 0.043, side * 0.139, -0.278],
      ],
      null,
      15,
    );
    relief(
      shade,
      [
        [side * 0.079, 5.619, 0.023],
        [side * 0.061, 5.739, -0.188],
        [side * 0.045, 5.89, -0.219],
        [side * 0.067, 6.041, -0.227],
      ],
      0.012,
      8,
    );
  }
  // Inner rim of the hat connects the two layered wings.
  lathe(
    gold,
    [
      [5.591, 0.225, 0.216, 0, -0.263],
      [5.763, 0.203, 0.177, 0, -0.291],
      [5.867, 0.156, 0.138, 0, -0.315],
    ],
    null,
    16,
  );
  bronze.seal();
  // Subtle cast-metal variation. Darken the sheltered recesses below the
  // throne, behind the robe and beneath the brim in the shared vertex data.
  const { position, color } = root.children[root.children.length - 1].geometry.attributes;
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i),
      y = position.getY(i),
      z = position.getZ(i);
    const sheltered = y < 2.2 && z < 0.47 ? 0.77 : y > 5.03 && y < 5.22 ? 0.89 : 1;
    const patina = 0.988 + 0.037 * sin(19 * x + 87 * y + 7 * z) * sin(3 * x - 23 * y + 8 * z);
    const tone = patina * sheltered;
    color.setXYZ(i, color.getX(i) * tone, color.getY(i) * tone, color.getZ(i) * tone);
  }
}

function yi(root) {
  const stone = batch(root, '이순신 · 화강암 기단', 6.2, 0, 164.5);
  const granite = 0xc6c4b8,
    pale = 0xd7d3c3;
  stone.block(0x857f72, 0, 0.16, 0, 6, 0.32, 6);
  stone.block(granite, 0, 0.768, 0, 5.75, 0.927, 5.75);
  stone.block(0x938f84, 0, 1.252, 0, 5.82, 0.19, 5.82);
  stone.block(0x645f57, 0, 0.345, 0, 5.84, 0.052, 5.84);
  stone.block(0xddd8c8, 0, 1.31, 0, 5.862, 0.082, 5.862);
  for (const s of [-1, 1]) {
    for (let i = -2; i <= 2; i++) {
      stone.block(0x908c80, i * 1.139, 0.742, s * 2.879, 0.018, 0.779, 0.016);
      stone.block(0x908c80, s * 2.879, 0.742, i * 1.139, 0.016, 0.779, 0.018);
    }
  }
  stone.block(0x8e8a7e, 0, 5.846, 0, 3.21, 9.076, 3.21);
  for (let i = 0; i < 12; i++) {
    stone.block(
      [granite, 0xcecabd, 0xc9c8bf][i % 3],
      0,
      1.71 + 0.737 * i,
      0,
      3.28 - 0.018 * i,
      0.719,
      3.28 - 0.018 * i,
    );
  }
  stone.block(pale, 0, 6.336, 1.634, 1.084, 7.68, 0.072);
  inscription(stone, '이순신', [0, 6.429, 1.683], 0.806, 0x57432b, true);
  stone.block(0x989887, 0, 10.318, 0, 3.42, 0.31, 3.42);
  stone.block(0x454e48, 0, 10.51, 0, 2.83, 0.136, 2.79);
  stone.seal();

  const b = batch(root, '이순신 · 청동 조형물', 6.2, 10.57, 164.5, 0.275);
  const { block, rod, oval, lathe } = b;
  const iron = 0x476663,
    patina = 0x628276,
    shadow = 0x304342,
    edge = 0x8d9a7f;
  for (const s of [-1, 1]) {
    rod(shadow, [s * 0.304, 2.338, 0], [s * 0.711, 0.198, 0.149], 0.473, 0.332, 12);
    oval(iron, s * 0.732, 0.194, 0.338, 0.689, 0.428, 1.1, 0, 0.224 * s);
  }
  lathe(
    iron,
    [
      [0.513, 1.149, 0.873],
      [1.116, 1.038, 0.848],
      [3.358, 0.659, 0.52],
    ],
    (a, j) => {
      const r = (1 - j * 0.31) * 0.074 * cos(a * 8);
      return [sin(a) * r, 0.152 * cos(a * 3), cos(a) * r];
    },
    32,
  );
  for (const s of [-1, 1]) {
    rod(patina, [0, 3.241, 0.54], [s * 0.739, 0.741, 0.677], 0.059);
    for (let i = 0; i < 8; i++) {
      const x = 0.512 + i * 0.039,
        y = 2.871 - i * 0.253;
      rod(shadow, [s * (x - 0.163), y, 0.587], [s * (x + 0.093), y + 0.117, 0.467], 0.026);
    }
  }
  lathe(iron, [
    [3, 0.691, 0.54],
    [3.65, 0.703, 0.559],
    [4.417, 0.903, 0.626],
    [4.739, 0.694, 0.543],
    [4.901, 0.376, 0.395],
  ]);
  lathe(shadow, [
    [3.161, 0.758, 0.581],
    [3.413, 0.75, 0.581],
  ]);
  block(edge, 0, 3.294, 0.584, 0.341, 0.203, 0.083);
  for (const s of [-1, 1]) {
    oval(patina, s * 0.789, 4.476, 0.019, 0.813, 0.705, 1.13, 0, 0, -s * 0.317);
    rod(shadow, [s * 0.718, 4.537, 0.07], [s * 1.302, 3.821, 0.117], 0.373, 0.253, 12);
    rod(iron, [s * 0.771, 4.538, 0.07], [s * 1.122, 4.122, 0.077], 0.405, 0.391, 12);
    rod(patina, [s * 0.319, 4.767, 0.411], [0, 4.455, 0.624], 0.064);
  }
  rod(iron, [1.258, 3.838, 0.077], [0.693, 3.296, 0.425], 0.271, 0.206, 12);
  oval(patina, 0.783, 3.328, 0.416, 0.475, 0.436, 0.403);
  rod(iron, [-1.265, 3.841, 0.106], [-1.323, 4.083, 0.791], 0.27, 0.181, 12);
  oval(patina, -1.331, 4.054, 0.724, 0.405, 0.411, 0.477);
  // Upright sheathed sword and helmet.
  rod(shadow, [-0.835, 0.305, 0.671], [-1.499, 5.014, 0.767], 0.091, 0.079);
  rod(edge, [-1.291, 3.747, 0.766], [-1.307, 3.822, 0.767], 0.227, 0.219);
  rod(edge, [-1.451, 4.801, 0.761], [-1.499, 5.077, 0.767], 0.096, 0.092);
  rod(shadow, [0, 4.679, 0], [0, 5.425, 0], 0.327, 0.299, 12);
  oval(patina, 0, 5.27, 0.023, 0.84, 0.948, 0.793);
  oval(iron, 0, 4.954, 0.297, 0.43, 0.431, 0.252);
  oval(patina, 0, 5.253, 0.419, 0.138, 0.233, 0.157);
  for (const s of [-1, 1]) {
    oval(shadow, s * 0.162, 5.338, 0.382, 0.172, 0.044, 0.025);
    rod(iron, [s * 0.314, 5.548, 0.02], [s * 0.486, 4.974, 0], 0.189, 0.216);
  }
  lathe(iron, [
    [5.461, 0.546, 0.533],
    [5.63, 0.442, 0.429],
    [5.875, 0.313, 0.31],
    [6.003, 0.101, 0.096],
  ]);
  rod(edge, [0, 5.884, 0], [0, 6.281, 0], 0.117, 0.05, 10);
  oval(patina, 0, 6.307, 0, 0.196, 0.241, 0.192);
  b.seal();
}

function gate(root) {
  const b = batch(root, '광화문 · 삼문과 석축', -5, 0, -386);
  const { block: B, rod: R } = b;
  const stones = [0xc7bea9, 0xd0c7b4, 0xd6cab6, 0xc4bba8, 0xd9cdb7];
  const grout = 0xa79e8a;
  // Masonry piers respect the passable corridors in the physics layout.
  for (let i = 0; i < 12; i++) {
    const y = 0.371 + i * 0.733;
    for (const s of [-1, 1]) {
      const start = i % 2 === 1 ? 0.5 : 0;
      B(stones[(2 + i) % 5], s * 4, y, 0, 2.395, 0.717, 14);
      B(grout, s * 17, y, 0, 14.97, 0.734, 13.897);
      for (let j = -1; j < 7; j++) {
        const x0 = Math.max(9.5, 9.5 + (j + start) * 2.5),
          x1 = Math.min(24.5, 9.5 + (j + 1 + start) * 2.5);
        if (x1 > x0) B(stones[(i + j + 5) % 5], (s * (x1 + x0)) / 2, y, 0, x1 - x0 - 0.021, 0.718, 14);
      }
    }
  }
  for (const [center, r, h] of [
    [-7.35, 2.15, 4.359],
    [0, 2.8, 4.41],
    [7.35, 2.15, 4.359],
  ]) {
    const shape = new T.Shape();
    shape.moveTo(center - r, 8.814);
    shape.lineTo(center - r, h);
    for (let i = 0; i <= 22; i++) shape.lineTo(center - r * cos((i * pi) / 22), h + r * sin((i * pi) / 22));
    shape.lineTo(center + r, 8.814);
    shape.closePath();
    b.add(0xccc1ac, new T.ExtrudeGeometry(shape, { depth: 14, bevelEnabled: false }), 0, 0, -7);
    for (const s of [-1, 1]) {
      for (let i = 0; i < 17; i++) {
        const a = (pi * (i + 0.5)) / 17;
        B(
          stones[(i + 3) % 5],
          center + (r + 0.217) * cos(a),
          h + (r + 0.217) * sin(a),
          s * 7.024,
          0.451,
          ((r + 0.218) * pi) / 17 - 0.019,
          0.167,
          0,
          0,
          a,
        );
      }
      for (const t of [-1, 1])
        for (let i = 0; i < 6; i++)
          B(
            stones[(i + 2) % 5],
            center + t * (r + 0.216),
            (h * (i + 0.5)) / 6,
            s * 7.047,
            0.423,
            h / 6 - 0.02,
            0.131,
          );
    }
  }
  B(grout, 0, 8.817, 0, 49.278, 0.157, 14.319);
  B(0xddd3b9, 0, 9.056, 0, 49.323, 0.324, 14.453);
  for (const s of [-1, 1]) {
    for (let i = -14; i <= 14; i++) {
      B(i % 2 ? 0x9b9180 : 0xd0c6b0, i * 1.664, 9.469, s * 6.934, 1.619, 0.564, 0.479);
    }
    B(0x635f5c, 0, 9.786, s * 6.946, 48.516, 0.128, 0.618);
    B(0xddd3b9, s * 24.151, 9.468, 0, 0.39, 0.55, 13.861);
    B(0x635f5c, s * 24.151, 9.786, 0, 0.431, 0.128, 13.861);
  }
  b.seal();

  const roof = batch(root, '광화문 · 중층 문루', -5, 0, -386);
  const { block, rod, patch } = roof;
  const beam = 0xa63028,
    green = 0x236153,
    jade = 0x398676,
    gold = 0xd7ab59,
    tile = 0x243248,
    slate = 0x3e5061,
    ridge = 0x79858b,
    faded = 0xf0e2be;
  for (let tier = 0; tier < 2; tier++) {
    const y = tier ? 14.05 : 9.23,
      w = tier ? 25.1 : 30.77,
      d = tier ? 6.9 : 9.1;
    const H = tier ? 2.787 : 3.155;
    block(0x482d29, 0, y + H / 2, 0, w, H, d);
    block(beam, 0, y + 0.267, 0, w + 0.297, 0.367, d + 0.357);
    for (const s of [-1, 1]) {
      for (let i = -3; i <= 3; i++) {
        const x = (i * w) / 7;
        block(green, x, y + H * 0.48, s * (d * 0.5 + 0.038), w / 7 - 0.319, H * 0.59, 0.114);
        for (let j = -3; j <= 3; j++)
          block(jade, x + (j * w) / 62, y + H * 0.48, s * (d * 0.5 + 0.11), 0.101, H * 0.583, 0.042);
        block(gold, x, y + H * 0.528, s * (d * 0.5 + 0.133), w / 7 - 0.312, 0.074, 0.052);
        block(beam, x, y + H * 0.568, s * (d * 0.5 + 0.15), w / 7 - 0.302, 0.115, 0.062);
      }
      for (let i = 0; i <= 7; i++) {
        const x = (i / 7 - 0.5) * w;
        rod(beam, [x, y, s * d * 0.5], [x, y + H, s * d * 0.5], 0.226, 0.196, 10);
        block(gold, x, y + H - 0.616, s * d * 0.5, 0.484, 0.134, 0.481);
        for (let j = 0; j < 3; j++)
          block(
            [green, beam, jade][j],
            x,
            y + H - 0.481 + j * 0.21,
            s * (d * 0.5 + 0.18 + j * 0.231),
            0.973 + j * 0.401,
            0.219,
            0.863 + j * 0.404,
          );
      }
      block(green, 0, y + H - 0.248, s * (d * 0.5 + 0.143), w + 1.18, 0.537, 0.38);
      block(beam, 0, y + H + 0.017, s * (d * 0.5 + 0.393), w + 2.062, 0.168, 0.64);
      block(gold, 0, y + H + 0.136, s * (d * 0.5 + 0.711), w + 2.076, 0.064, 0.135);
      for (let j = -15; j <= 15; j++) {
        const x = (j * (w + 0.894)) / 30;
        block(j % 2 ? 0x518f79 : 0x33766a, x, y + H + 0.127, s * (d * 0.5 + 1.142), 0.404, 0.347, 2.091);
        block(faded, x, y + H + 0.157, s * (d * 0.5 + 2.181), 0.211, 0.151, 0.102);
      }
    }
    // Curved hipped eaves. Ribs and tile courses follow the continuous corners.
    const W = w / 2 + 3.68,
      D = d / 2 + 3.027,
      R = tier ? 10.773 : 14.938,
      Q = tier ? 0.139 : 3.143;
    const roofPoint = (q, u, s) => {
      const x = u * (W + (R - W) * q),
        z = s * (D + (Q - D) * q);
      const lift = Math.abs(u) ** 4 * (1.307 - 0.744 * q);
      return [x, y + H + 0.119 + lift + (tier ? 3.103 : 2.016) * q ** 1.581, z];
    };
    for (const s of [-1, 1]) {
      const rows = 5,
        columns = 54;
      roof.molding(faded, (u) => roofPoint(0, u, s), 0.132, 24);
      roof.molding(
        tile,
        (u) => {
          const p = roofPoint(0, u, s);
          p[1] += 0.145;
          return p;
        },
        0.136,
        24,
      );
      for (let i = 0; i < columns; i++) {
        const u = (2 * i) / columns - 1,
          v = (2 * (i + 1)) / columns - 1;
        const pts = [],
          idx = [];
        for (let j = 0; j <= rows; j++) {
          const a = roofPoint(j / rows, u, s),
            b = roofPoint(j / rows, v, s);
          pts.push(a, b);
          const l = j * 2;
          if (j > 0) idx.push(l - 2, l - 1, l, l - 1, l + 1, l);
        }
        patch(i % 2 ? tile : slate, pts, idx);
      }
      const steps = 18;
      const edge = (f, v) => {
        const [x, h, z] = roofPoint(f, 1, 1);
        return [s * x, h, z * v];
      };
      roof.molding(faded, (v) => edge(0, v), 0.129, 4);
      for (let i = 0; i < steps; i++) {
        const k = -1 + (2 * i) / steps,
          kk = k + 2 / steps;
        const pts = [],
          idx = [];
        for (let j = 0; j <= rows; j++) {
          const A = edge(j / rows, k),
            B = edge(j / rows, kk);
          pts.push(A, B);
          if (j) {
            const l = 2 * j;
            idx.push(l - 2, l - 1, l, l - 1, l + 1, l);
          }
        }
        patch(i % 2 ? tile : slate, pts, idx);
      }
      for (const u of [-1, 1])
        for (let j = 1; j <= rows; j++) {
          const a = roofPoint((j - 1) / rows, u, s),
            b = roofPoint(j / rows, u, s);
          a[1] += 0.227;
          b[1] += 0.227;
          rod(ridge, a, b, 0.171);
          if (j < 5) block(tile, a[0], a[1] + 0.261, a[2], 0.204, 0.354, 0.211);
        }
    }
    if (tier) {
      roof.molding(
        ridge,
        (u) => {
          const p = roofPoint(1, u, 1);
          p[2] = 0;
          return p;
        },
        0.311,
        20,
      );
      for (const s of [-1, 1]) block(slate, s * R, y + H + 4.006, 0, 0.59, 0.847, 0.799, 0, 0, -s * 0.365);
      block(gold, 0, y + 1.378, d * 0.5 + 0.331, 5.719, 2.031, 0.156);
      block(0x182329, 0, y + 1.378, d * 0.5 + 0.432, 5.532, 1.865, 0.091);
      inscription(roof, '門化光', [0, y + 1.378, d * 0.5 + 0.518], 1.359, 0xf4cc77);
    }
  }
  roof.seal();
}

let original;
export function landmarks() {
  // Geometry is immutable. Reuse the prepared surface data across map changes.
  if (original) return original.clone();
  const root = new T.Group();
  root.name = '광화문광장';
  root.userData.semantic = 'monument';
  sejong(root);
  scienceWalk(root);
  yi(root);
  gate(root);
  original = root;
  return original.clone();
}
