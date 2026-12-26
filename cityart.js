// Seoul street scenery. The map supplies the footprints and elevations. Materials,
// fenestration, roof plant, foliage and ornamental details are procedural.
import * as T from 'three';
import earcut from 'earcut';
import { terrain as originalTerrain, texture } from './terrain.js';
import { westTower, theatre, graniteTower } from './plaza.js';
import { landmarks } from './landmarks.js';
import { rng } from './layout.js';

export { texture };
const { PI, sin, cos, abs, max, min, floor, round, hypot } = Math;
const TAU = PI * 2,
  UP = new T.Vector3(0, 1, 0);

// Shared noise, also used by the reflected-sky shader.
const atmosphereGLSL = `
  float seHash(vec2 p) {
    vec3 s=fract(p.xyx*vec3(.1031,.11369,.13787));
    s+=dot(s,s.yzx+19.19); return fract((s.x+s.y)*s.z);
  }
  float seNoise(vec2 p) {
    vec2 q=floor(p),f=fract(p); f=f*f*(3.-2.*f);
    return mix(mix(seHash(q),seHash(q+vec2(1,0)),f.x),
               mix(seHash(q+vec2(0,1)),seHash(q+vec2(1,1)),f.x),f.y);
  }
  float seCloud(vec2 p){
    mat2 turn=mat2(1.76,1.013,-1.013,1.76);
    float v=.52*seNoise(p); p=turn*p+2.;
    v+=.25*seNoise(p);p=turn*p+7.;
    v+=.13*seNoise(p);p=turn*p-8.;
    v+=.068*seNoise(p);p=turn*p+4.;
    v+=.032*seNoise(p);return v;
  }
  vec3 seSky(vec3 rd,vec3 sun){
    float mu=clamp(dot(rd,sun),-1.,1.),alt=max(0.,rd.y);
    float path=1./(alt+.115);
    vec3 trans=exp(-path*vec3(.222,.135,.071));
    vec3 c=mix(vec3(.79,.86,.93),vec3(.037,.188,.478),trans);
    c=mix(c,vec3(.82,.873,.916),exp(-alt*12.)*.65);
    c+=vec3(1.,.898,.741)*(.054*pow(max(mu,0.),4.)+.24*pow(max(mu,0.),32.));
    return c;
  }
`;

const photoGLSL = `
  uniform sampler2D sePanorama;
  vec3 sePhoto(vec3 rd) {
    vec2 st=vec2(atan(rd.x,-rd.z)*.15915494309+.5,
                 asin(clamp(rd.y,-1.,1.))*.31830988618+.5);
    vec3 src=texture2D(sePanorama,st).rgb;
    return mix(vec3(.72,.81,.882),src,smoothstep(.007,.147,rd.y));
  }
`;

function sky(scene, photo) {
  const material = new T.ShaderMaterial({
    side: T.BackSide,
    depthWrite: false,
    depthTest: false,
    fog: false,
    uniforms: photo ? { sePanorama: { value: photo } } : {},
    vertexShader: `
      varying vec3 vRay;
      void main(){
        vRay=position;
        vec4 clip=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);
        gl_Position=clip.xyww;
      }
    `,
    fragmentShader: photo
      ? photoGLSL +
        `
      varying vec3 vRay;
      void main(){
        gl_FragColor=vec4(sePhoto(normalize(vRay)),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
      : atmosphereGLSL +
        `
      varying vec3 vRay;
      void main(){
        vec3 rd=normalize(vRay),sun=normalize(vec3(.555,.752,.37));
        float h=max(rd.y,0.),mu=max(0.,dot(rd,sun));
        vec3 color=seSky(rd,sun);
        vec2 p=rd.xz/(h+.061)*1.26+vec2(4.091,7.94);
        vec2 wind=vec2(seNoise(p*.8),seNoise(p*.9+19.))-.5;
        float density=seCloud(p+wind*.88);
        float edge=seCloud(p*3.2+wind);
        float thick=smoothstep(.481,.644,density+.11*(edge-.5));
        float lift=smoothstep(.15,.8,edge);
        float region=smoothstep(.013,.19,h);
        vec3 white=mix(vec3(.629,.741,.87),vec3(1.16,1.135,1.09),
                       clamp(.41+.42*lift+.7*(edge-density)+.25*mu,0.,1.));
        float veil=seCloud(p*vec2(1.3,5.3)+31.);
        color=mix(color,vec3(.961,.977,1.),.41*region*smoothstep(.50,.74,veil));
        color=mix(color,white,.92*region*thick);
        color+=vec3(1.0,.889,.637)*(.042/(1.05-mu)+3.6*smoothstep(.99987,.99997,mu))*(1.-.8*thick);
        gl_FragColor=vec4(color,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  const dome = new T.Mesh(new T.SphereGeometry(500, 32, 18), material);
  dome.frustumCulled = false;
  dome.renderOrder = -900;
  dome.name = 'Seoul · sky scattering';
  dome.userData.semantic = 'sky';
  scene.add(dome);
}

// Preserve Three's standard lighting, shadows, logarithmic depth and fog. In the
// additional reflection pass the blue-green glazing mask excludes stone, steel,
// plaster, sun blinds and the warm interiors painted into the albedo.
function glazing(material, photo) {
  material.onBeforeCompile = (shader) => {
    if (photo) shader.uniforms.sePanorama = { value: photo };
    shader.vertexShader =
      'varying vec3 sePosition;\n' +
      shader.vertexShader.replace(
        '#include <project_vertex>',
        '#include <project_vertex>\n sePosition=(modelMatrix*vec4(transformed,1.)).xyz;',
      );
    shader.fragmentShader =
      'varying vec3 sePosition;\n' + atmosphereGLSL + (photo ? photoGLSL : '') + shader.fragmentShader;
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <roughnessmap_fragment>',
        `
      #include <roughnessmap_fragment>
      float seGlass=smoothstep(.026,.105,diffuseColor.b-diffuseColor.r);
      roughnessFactor=mix(.81,.147,seGlass);
    `,
      )
      .replace(
        '#include <opaque_fragment>',
        `
      if(seGlass>.002){
        vec3 E=normalize(sePosition-cameraPosition);
        vec3 N=inverseTransformDirection(normal,viewMatrix);
        vec2 paneUV=vMapUv*vec2(${WIDTH_IN_BAYS}.0,${HEIGHT_IN_FLOORS}.0);
        vec2 pane=floor(paneUV);
        vec2 warp=fract(paneUV)-0.5;
        float seed=seHash(pane);
        vec3 lateral=vec3(-N.z,0.,N.x);
        N=normalize(N+lateral*((seed-.5)*.018+warp.x*.013)+
          vec3(0.,(seHash(pane+9.)-.5)*.02+warp.y*.018,0.));
        vec3 R=reflect(E,N),lightDir=normalize(vec3(.555,.752,.37));
        vec3 reflection=seSky(R,lightDir);
        float clouds=seNoise(R.xz*4.4/(max(R.y,0.)+.12));
        reflection=mix(reflection,vec3(.955,.974,1.),.41*smoothstep(.52,.85,clouds));
        ${photo ? 'reflection=sePhoto(R);' : ''}
        float u=atan(R.z,R.x)*13.5+sePosition.x*.014+sePosition.z*.014;
        float v=R.y+sePosition.y*.007;
        float tower=seHash(vec2(floor(u),42.));
        float height=.046+.413*pow(tower,1.84);
        float mask=smoothstep(height-.009,height+.004,v);
        vec2 bay=fract(vec2(u*11.,v*54.));
        float lines=smoothstep(.09,.17,bay.x)*smoothstep(.17,.23,bay.y);
        float blade=seHash(floor(vec2(u*11.,v*54.)));
        vec3 reflectedCity=vec3(.049,.075,.089)+tower*.15-lines*(.035+blade*.038);
        reflectedCity+=vec3(.094,.084,.059)*lines*step(.947,blade);
        reflectedCity*=.71+.29*smoothstep(-.12,.16,v);
        reflection=mix(reflectedCity,reflection,mask);
        float F=.26+.52*pow(1.-clamp(abs(dot(N,E)),0.,1.),4.);
        float glint=pow(max(0.,dot(R,lightDir)),230.);
        outgoingLight=mix(outgoingLight,reflection*vec3(.65,.825,.93),F*seGlass);
        outgoingLight+=seGlass*glint*vec3(1.,.953,.84)*.75;
      }
      #include <opaque_fragment>
    `,
      );
  };
  material.customProgramCacheKey = () => 'seoul-curtain-v3' + (photo ? '-pano' : '');
  return material;
}

// Surface microcontrast at several scales. The canvas doubles as the baked color
// source in software mode, where derivative-based normal perturbation is absent.
function patina(c, w, h, r, amplitude = 6, streaks = false) {
  const img = c.getImageData(0, 0, w, h),
    p = img.data;
  const streak = Float32Array.from({ length: w }, () => r() - 0.5);
  for (let y = 0, i = 0; y < h; y++) {
    const wave = sin(y * 0.11) * 0.12;
    for (let x = 0; x < w; x++, i += 4) {
      const d = amplitude * (r() + r() + r() - 1.5 + (streaks ? streak[x] * 0.39 + wave : 0));
      p[i] += d;
      p[i + 1] += d;
      p[i + 2] += d;
    }
  }
  c.putImageData(img, 0, 0);
}

const preparedTextures = new Map();
function prepared(key, build) {
  if (!preparedTextures.has(key)) preparedTextures.set(key, build());
  return preparedTextures.get(key).clone();
}
function finishTexture(kind) {
  const r = rng(10371 + kind);
  return texture(
    384,
    384,
    (c, w, h) => {
      c.fillStyle = ['#dedbd3', '#e4dfd6', '#e3ddd3', '#dfdfdf'][kind];
      c.fillRect(0, 0, w, h);
      if (kind === 1 || kind === 2) {
        for (let a = 0; a < 1600; a++) {
          const x = r() * w,
            y = r() * h,
            b = kind === 1 ? 1 : 0;
          c.fillStyle = r() > 0.53 ? '#4a351926' : '#fffcee32';
          c.fillRect(x, y, b ? 1 + 3 * r() : 5 + 60 * r(), b ? 7 + 52 * r() : 1 + 2 * r());
        }
        for (let i = 0; i < 36; i++) {
          c.beginPath();
          const x = r() * w,
            y = r() * h;
          c.moveTo(x, y);
          c.strokeStyle = '#382d231e';
          c.lineWidth = 0.3 + r() * 1.9;
          if (kind === 1) c.bezierCurveTo(x + 9, y + 27, x - 11, y + 80, x + r() * 19, y + 160);
          else c.bezierCurveTo(x + 59, y + 2, x + 127, y - 5, x + 240, y + 5);
          c.stroke();
        }
      } else {
        for (let i = 0; i < 5100; i++) {
          c.fillStyle = r() > 0.58 ? '#ffffff61' : '#332f2a27';
          c.fillRect(r() * w, r() * h, 0.5 + 2.5 * r(), 0.45 + 1.5 * r());
        }
        if (kind === 0)
          for (let y = 0; y < h; y += 96) {
            c.fillStyle = '#574e40aa';
            c.fillRect(0, y, w, 1.4);
            c.fillRect(y % 192 ? 192 : 0, y, 1.5, 96);
            c.fillStyle = '#ffffffe9';
            c.fillRect(0, y + 1.6, w, 1);
          }
      }
      patina(c, w, h, r, kind === 3 ? 11 : 15, true);
    },
    true,
  );
}

// One eight-bay module. Finish, reflected horizon, sky, pier width, clear height,
// glazing head, bay pitch in metres and the pigment of any projecting metal fins.
const fronts = [
  ['#ccc4b6', '#2f3b43', '#83a0b0', 12, 76, 15, 2.09, 0xd0c7b6], // limestone
  ['#657e85', '#315664', '#a4d0e0', 2, 121, 3, 1.58, 0xabbabe], // low-iron insulating glass
  ['#b4bcc1', '#324856', '#8caab8', 4, 85, 18, 1.93, 0xb8c4c8], // aluminium composite
  ['#a27460', '#26383e', '#7c958f', 9, 78, 18, 1.9, 0x936253], // clinker brick
  ['#dfddd4', '#40525b', '#92aebc', 5, 89, 9, 2.35, 0xe6e4df], // enclosed balcony
  ['#765b42', '#29333a', '#778b91', 3, 114, 6, 1.75, 0xa58763], // brass frames
  ['#344047', '#192b36', '#668494', 3, 91, 7, 1.57, 0x465560], // dark steel
  ['#c0a282', '#2b3840', '#759aa9', 10, 105, 9, 1.39, 0xbda384], // fluted precast
  ['#e0dfdc', '#213944', '#83a7b5', 1, 66, 27, 1.62, 0xe3e1d9], // continuous ribbon window
];

// A reflection stretches over several floors, as it does on a real curtain
// wall. The software renderer can use this static layer without a second pass.
// A small raster blurs fine detail on the opposite side of the street.
const WIDTH_IN_BAYS = 10,
  HEIGHT_IN_FLOORS = 8;
const reflectionPlates = [];
function reflectedStreet(w, h, style, shop = false) {
  const r = rng(0x94744 + style * 713);
  const scale = shop ? 1 : 0.25;
  let plate = reflectionPlates[+shop];
  if (!plate) {
    reflectionPlates[+shop] = plate = document.createElement('canvas');
    plate.width = w * scale;
    plate.height = h * scale;
  }
  const c = plate.getContext('2d');
  c.setTransform(scale, 0, 0, scale, 0, 0);
  const horizon = shop ? h * 0.68 : h;
  const sky = c.createLinearGradient(0, 0, 0, horizon);
  sky.addColorStop(0, '#82a7c1');
  sky.addColorStop(0.39, '#aec7cf');
  sky.addColorStop(0.72, '#d6e6ee');
  sky.addColorStop(1, '#e6ece9');
  c.fillStyle = sky;
  c.fillRect(0, 0, w, horizon);
  for (let i = 0; i < 42; i++) {
    const x = w * r(),
      y = r() * h * 0.52,
      radius = 60 + r() * 88;
    const cloud = c.createRadialGradient(x, y, 0, x, y, radius);
    cloud.addColorStop(0, '#fffefd48');
    cloud.addColorStop(1, '#ffffff00');
    c.fillStyle = cloud;
    c.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  }
  c.fillStyle = '#97a1a1';
  c.fillRect(0, horizon, w, h - horizon);
  c.fillStyle = '#36494e';
  c.fillRect(0, horizon + 3, w, h * 0.08);
  c.fillStyle = '#e9e8de';
  c.fillRect(0, horizon + 13, w, 2);
  for (let j = 0; j < 2; j++) {
    let x = 0;
    while (x < w) {
      const span = min(w - x, (shop ? 30 : 96) * (1 + 1.95 * r()));
      const ht = h * (shop ? 0.12 + r() * 0.47 : j ? 0.06 + r() * 0.48 : 0.28 + r() * 0.425);
      const y = horizon - ht,
        bay = shop ? 4 : 10 + 4 * r(),
        angle = (r() - 0.51) * 0.23;
      const tint = ['#576d78', '#96abaf', '#b1b9b6', '#b7b1a6', '#658391'][floor(5 * r())];
      c.save();
      c.translate(x, y);
      c.transform(1, angle, 0, 1, 0, 0);
      const width = span * (0.75 + r() * 0.23);
      const returnWidth = width * (0.1 + r() * 0.24);
      c.fillStyle = j ? tint : '#96a9b2';
      c.fillRect(0, 0, width, ht + 8);
      c.fillRect(0.24 * width, -ht * 0.036, width * 0.57, ht * 0.042);
      if (r() > 0.32) c.fillRect(width * 0.47, -ht * 0.11, 1.4, ht * 0.1);
      const pitch = bay * (1.5 + r() * 0.56);
      for (let i = 0; i < width - bay + 1; i += bay) {
        for (let k = 4; k < ht; k += pitch) {
          c.fillStyle = r() < 0.067 ? '#fff2bd70' : r() < 0.32 ? '#293b4e66' : '#1d364891';
          c.fillRect(i + 0.6, k, bay - 1.4, pitch * 0.67);
        }
      }
      c.fillStyle = '#18314477';
      c.fillRect(0, 0, returnWidth, ht + 8);
      c.fillStyle = '#e7e6dc87';
      c.fillRect(returnWidth, 0, 1.6, ht);
      if (!j) {
        c.fillStyle = '#b0bec84f';
        c.fillRect(0, 0, width, ht);
      }
      c.restore();
      x += span;
    }
  }
  for (let i = 0; i < (shop ? 9 : 4); i++) {
    const x = r() * w,
      y = horizon - 24 - r() * 42;
    c.fillStyle = '#19272e';
    c.fillRect(x, y, 3, horizon - y + 10);
    for (let j = 0; j < 48; j++) {
      c.fillStyle = r() > 0.34 ? '#1c3230aa' : '#47603baf';
      c.beginPath();
      c.arc(x + 35 * (r() - 0.5), y + 27 * (r() - 0.5), 2 + r() * 9, 0, TAU);
      c.fill();
    }
  }
  return plate;
}

function wallTexture(style) {
  const r = rng(7981 + style * 111);
  return texture(
    WIDTH_IN_BAYS * 48,
    HEIGHT_IN_FLOORS * 96,
    (c, rasterW, rasterH) => {
      // Keep the CPU texture pyramid close to the original memory budget.
      const w = WIDTH_IN_BAYS * 64,
        h = HEIGHT_IN_FLOORS * 128;
      c.scale(0.75, 0.75);
      const [bg, low, , jamb, win, head] = fronts[style];
      const fill = (color, ...a) => {
        c.fillStyle = color;
        c.fillRect(...a);
      };
      const ramp = (x, y, u, v, stops) => {
        const g = c.createLinearGradient(x, y, u, v);
        for (const [at, col] of stops) g.addColorStop(at, col);
        return g;
      };
      fill(bg, 0, 0, w, h);
      const curtain = [1, 2, 5, 6, 8].includes(style);
      if (style === 3) {
        const ceilBricks = Math.ceil(h / 4.74);
        const tiles = ['#90513c', '#925b44', '#a96b51', '#985e48', '#b27056', '#7c4a39'];
        for (let j = 0; j < ceilBricks; j++)
          for (let i = -1; i < w / 16; i++) {
            const x = i * 16 + (j % 2) * 8,
              y = j * 4.74;
            fill(tiles[floor(r() * tiles.length)], x, y, 15.38, 4.11);
            fill('#1e182456', x, y, 15.38, 0.78);
          }
      }
      // Neighbouring panes share a skyline and cloud gradient. Subtle offsets and
      // blinds break up the reflection without making every pane a different sky.
      const street = reflectedStreet(w, h, style);
      const projection = street.width / w;
      for (let f = 0; f < HEIGHT_IN_FLOORS; f++) {
        const y = 128 * f;
        if (style === 7)
          for (let j = 0; j < WIDTH_IN_BAYS; j++) {
            const x = 64 * j;
            fill('#e5cbb4', x, y, 7, 128);
            fill('#57453569', x + 7, y, 3, 128);
            fill('#67462f60', x + 53, y, 11, 128);
          }
        if (style === 6 || style === 8) {
          const top = y + head + win;
          fill(style === 6 ? '#232d36' : '#909798', 0, top + 3, w, 6);
          fill(style === 6 ? '#607581' : '#ecece4', 0, top + 8, w, 2);
          fill('#131b233b', 0, top + 10, w, 3);
        }
        if (style !== 3) {
          fill('#10182369', 0, y, w, 2);
          fill('#ffffefa4', 0, y + 2, w, 1.5);
        }
        // Blinds and luminaires are coordinated across a tenant's span instead
        // of sampling a completely different office behind every pane.
        const interior = r() > 0.8;
        const blinds = r() < 0.27,
          drop = 0.19 + 0.68 * r();
        const warmOffice = r() > 0.78;
        const glazingTint = r();
        for (let j = 0; j < WIDTH_IN_BAYS; j++) {
          const x = 64 * j,
            wx = x + jamb,
            wy = y + head,
            ww = 64 - jamb * 2;
          if (style !== 3 && style !== 8) {
            fill('#0c182134', x, y, 1.1, 128);
            fill('#fffff755', x + 1.1, y, 1, 128);
            fill('rgba(27,26,32,' + r() * 0.058 + ')', x, y, 64, 128);
          }
          // Material thickness, two-toned returns and window ledge.
          const inset = curtain ? 2 : 6;
          fill('#162129', wx - inset, wy - inset, ww + 2 * inset, win + inset + 2);
          fill(curtain ? '#43525c' : '#605e57', wx - inset, wy - inset + 1, inset, win + inset);
          fill(curtain ? '#93a7ab' : '#aca594', wx + ww + 1, wy, Math.max(0, inset - 1), win);
          fill(curtain ? '#bbc4c5' : '#dfdbcc', wx - inset, wy + win + 1, ww + inset * 2, 2);
          fill(
            ramp(0, wy + win + 3, 0, wy + win + 11, [
              [0, '#151c268a'],
              [1, '#151c2600'],
            ]),
            wx - inset,
            wy + win + 3,
            ww + inset * 2,
            8,
          );
          // The muted interior is behind the glass. Adjacent panels reflect
          // one streetscape, with slight offsets for imperfect mounting.
          const blind = r() < (style === 4 ? 0.63 : blinds ? 0.74 : style === 1 ? 0.094 : 0.18);
          const warm = interior || (warmOffice && j < 6) || r() > 0.91;
          const glass = ramp(wx, wy, wx + r() * 6, wy + win, [
            [0, warm ? '#73654b' : '#1c303d'],
            [0.34, warm ? '#c6a576' : low],
            [0.9, '#1b252d'],
            [1, '#152329'],
          ]);
          fill(glass, wx, wy, ww, win);
          // Partitions, ceiling light strips, and desk silhouettes.
          if (!blind && (warm || r() > 0.55)) {
            const side = r() > 0.5 ? wx + 0.18 * ww : wx + 0.69 * ww;
            fill('#1e2d354d', side, wy, 4, win);
            fill('#121e29b5', wx, wy + win * 0.7, ww, 7);
            fill('#16222e', wx + 0.13 * ww, wy + win * 0.55, ww * 0.33, win * 0.15);
            fill(warm ? '#fff6ca' : '#eefaffb7', wx + 0.1 * ww, wy + win * 0.226, ww * 0.63, 2.7);
            fill(warm ? '#ffe7abbf' : '#becbd186', wx + 0.29 * ww, wy + win * 0.309, ww * 0.43, 1.51);
          }
          if (blind) {
            const ht = win * (blinds ? drop + 0.052 * (r() - 0.5) : 0.16 + 0.82 * r());
            fill(r() > 0.4 ? '#a8bbc2c8' : '#d2cfc7bc', wx + 1, wy, ww - 2, ht);
            for (let k = 1; k < ht; k += 2.8) fill('#1d2f394b', wx + 1, wy + k, ww - 2, 0.76);
            fill('#1e262b81', wx + 1, wy + ht, ww - 2, 1.35);
          }
          const deltaX = max(0, min(w - ww, wx + (r() - 0.5) * 11));
          const deltaY = max(0, min(h - win, wy + (r() - 0.5) * 15));
          c.globalAlpha =
            (style === 1 ? 0.653 : style === 6 ? 0.51 : 0.44) +
            0.144 * (glazingTint - 0.5) +
            0.17 * (r() - 0.5) -
            (blind ? 0.12 : warm ? 0.135 : 0);
          c.drawImage(
            street,
            deltaX * projection,
            deltaY * projection,
            ww * projection,
            win * projection,
            wx,
            wy,
            ww,
            win,
          );
          c.globalAlpha = 1;
          fill(style === 5 ? '#29516a36' : style === 1 ? '#1b76973c' : '#11344c41', wx, wy, ww, win);
          // The visible transom and reflected light troughs are mostly
          // continuous, broken at the jambs and occluded by roller blinds.
          if (curtain && !blind && (warm || interior)) {
            fill(warm ? '#fffacc9a' : '#dbf4f69f', wx + 3, wy + win * 0.276, ww - 6, 1.91);
            fill('#ffeacd69', wx + 3, wy + win * 0.324, ww * 0.63, 1);
          }
          const weathering = ramp(wx, 0, wx + ww, 0, [
            [0, '#0c1b3483'],
            [0.15, '#0c1b3421'],
            [0.54, '#cce3ec00'],
            [0.97, '#dce8ec2a'],
            [1, '#11233471'],
          ]);
          fill(weathering, wx, wy, ww, win);
          fill(
            ramp(0, wy, 0, wy + win * 0.26, [
              [0, '#101620bf'],
              [1, '#10223000'],
            ]),
            wx,
            wy,
            ww,
            win * 0.26,
          );
          fill('#14242e8d', wx, wy, curtain ? 1.35 : 3.37, win);
          fill('#fbf7dd66', wx + ww - 1.15, wy, 1.15, win);
          if ([0, 2, 3, 4, 5].includes(style)) {
            const split = style === 4 ? 0.333 : 0.55;
            fill('#1a2831', wx + ww * split, wy, 2, win);
            fill('#c2d2d8a1', wx + ww * split + 2, wy, 1.06, win);
          }
          if (style === 1 || style === 6 || style === 7) {
            fill(style === 6 ? '#171e28' : '#203645ae', wx, wy + win * 0.781, ww, win * 0.219);
            fill('#1d2f38', wx - 1, wy + win * 0.781 - 1, ww + 2, 2.27);
            fill('#ecf7ff86', wx, wy + win * 0.781 + 1.27, ww, 0.87);
          } else if (style !== 8) {
            fill('#15232bd6', wx - 1, wy + win * 0.759, ww + 2, 2.18);
            fill('#b9d3dd92', wx, wy + win * 0.759 + 2.15, ww, 0.93);
          }
          if (style === 4) {
            fill('#3b485690', x, y + 80, 64, 21);
            for (let i = 0; i < 12; i++) fill('#e6e9db', x + 1.5 + i * 5.333, y + 79, 1.3, 22);
            fill('#fefff4', x, y + 77, 64, 2.4);
            fill('#fffcf1', x, y + 100, 64, 3);
            fill('#11212f4d', x, y + 103, 64, 4);
          }
          if (style === 5) {
            if (j % 4 === 0) fill('#c2b598', x + 52, wy + 58, 2.34, 29);
            if (j % 4 === 1) fill('#c2b598', x + 8, wy + 58, 2.34, 29);
          }
        }
      }
      patina(c, rasterW, rasterH, r, curtain ? 4 : 8, true);
    },
    true,
  );
}

function bannerTexture(index) {
  return texture(192, 512, (c, w, h) => {
    const palettes = [
      ['#00515e', '#008885', '#f1b654', '#82c1a7'],
      ['#b44728', '#e7783a', '#ffdc99', '#662f4a'],
    ];
    const [deep, light, gold, mid] = palettes[index];
    const g = c.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, deep);
    g.addColorStop(0.69, light);
    g.addColorStop(1, deep);
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
    c.fillStyle = gold;
    c.beginPath();
    c.arc(133, 310, 32, 0, TAU);
    c.fill();
    for (let i = 0; i < 4; i++) {
      c.beginPath();
      c.moveTo(-10, 299 + i * 31);
      c.bezierCurveTo(63, 251 + i * 32, 100, 374 + i * 27, 211, 302 + i * 28);
      c.lineTo(211, h);
      c.lineTo(-10, h);
      c.closePath();
      c.fillStyle = [mid, light, deep, '#162e43'][i];
      c.fill();
      c.strokeStyle = '#ffeab3aa';
      c.lineWidth = 1.7;
      c.stroke();
    }
    c.fillStyle = '#ffffff';
    c.textAlign = 'center';
    c.font = 'bold 34px sans-serif';
    c.fillText('SEOUL', 96, 66, 161);
    c.fillRect(45, 93, 102, 1);
    c.font = 'bold 33px "Noto Sans CJK KR",sans-serif';
    c.fillText('광화문', 96, 166, 154);
    c.font = '16px sans-serif';
    c.fillText('GWANGHWAMUN', 96, 197, 159);
    c.fillStyle = gold;
    c.font = 'bold 20px sans-serif';
    c.fillText('JONGNO', 96, 480, 147);
    const folds = c.createLinearGradient(0, 0, w, 0);
    for (let i = 0; i <= 12; i++) folds.addColorStop(i / 12, i % 2 ? '#ffffff0c' : '#0000000c');
    c.fillStyle = folds;
    c.fillRect(0, 0, w, h);
  });
}

// Generic retail categories only. There is no POI or real merchant attribution.
// Shop bays and signals are visual decorations, independent of the physics layout.
const categories = [
  ['커피', 'COFFEE', '#174e45', '#f7ecce'],
  ['제과점', 'BAKERY', '#a6633b', '#fff0cb'],
  ['서점', 'BOOKS', '#354965', '#f3eee0'],
  ['꽃집', 'FLOWERS', '#e4dad1', '#584444'],
  ['식당', 'KITCHEN', '#862e27', '#fff2d8'],
  ['문구', 'STATIONERY', '#d5ac5e', '#29383b'],
  ['식료품', 'GROCERY', '#425046', '#f8eeda'],
  ['분식', 'SNACKS', '#c16c51', '#fff6db'],
];
function shopTexture(index) {
  const [, en, bg, fg] = categories[index],
    r = rng(index * 2311 + 89);
  return texture(640, 275, (c, w, h) => {
    c.scale(1.25, 1.25);
    const fill = (color, ...args) => {
      c.fillStyle = color;
      c.fillRect(...args);
    };
    const glow = (x, y, radius, top) => {
      const g = c.createRadialGradient(x, y, 0, x, y, radius);
      g.addColorStop(0, top);
      g.addColorStop(1, '#ffc37400');
      fill(g, x - radius, y - radius, 2 * radius, 2 * radius);
    };
    const fade = (a, b, t, u) => {
      const g = c.createLinearGradient(0, t, 0, u);
      g.addColorStop(0, a);
      g.addColorStop(1, b);
      return g;
    };
    const ellipse = (x, y, a, b, paint) => {
      c.beginPath();
      c.ellipse(x, y, a, b, 0, 0, TAU);
      c.fillStyle = paint;
      c.fill();
    };
    const food = [0, 1, 4, 7].includes(index);
    const colors = [
      '#e5dcb3',
      '#ce9162',
      '#bf8750',
      '#c65739',
      '#4b7e77',
      '#d69f60',
      '#d2b055',
      '#e8e1c9',
      '#8e7254',
      '#93b9bb',
    ];
    fill('#202327', 0, 0, 512, 220);
    fill(fade('#161c1c', food ? '#7f583d' : '#6c7e80', 57, 166), 6, 56, 500, 152);
    for (let i = 0; i < 10; i++) {
      fill('#2f251faa', 8 + 51 * i, 86, 3, 90);
      fill('#ffd9a74f', 11 + 51 * i, 86, 1, 88);
    }
    fill('#131b1c', 6, 82, 500, 5);
    fill(fade('#845d43', '#21272a', 167, 208), 6, 167, 500, 41);
    for (let i = 0; i < 21; i++) {
      const a = 9 + i * 24.6;
      c.beginPath();
      c.moveTo(a, 167);
      c.lineTo(a + (a - 256) * 0.38, 213);
      c.lineWidth = 1;
      c.strokeStyle = '#221f1b84';
      c.stroke();
    }
    for (let k = 0; k < 4; k++) {
      const x = k * 125 + 7;
      for (let j = 0; j < 3; j++) {
        const lampX = x + 14 + 41 * j;
        fill('#fff8cc', lampX, 83, 16, 2);
        glow(lampX + 8, 86, 28, '#ffd8a7b0');
      }
      if (k === 1) {
        fill('#1d2a2d', x + 19, 95, 87, 69);
        fill('#fae7b597', x + 22, 96, 79, 1.5);
        fill('#baa189', x + 68, 143, 34, 20);
        fill('#efd1a5', x + 66, 140, 36, 3);
        continue;
      }
      if (index === 3) {
        for (let j = 0; j < 5; j++) {
          const px = x + 11 + 24 * j;
          fill('#b87d52', px - 8, 162, 17, 24);
          for (let i = 0; i < 18; i++) {
            const sx = px + 15 * (r() - 0.5),
              sy = 116 + r() * 45;
            fill('#486444', sx, sy, 1, 163 - sy);
            ellipse(sx, sy, 4, 5, r() > 0.5 ? '#da998d' : '#95ad6f');
          }
        }
      } else if (food && index !== 1 && k === 0) {
        for (let j = 0; j < 2; j++) {
          const px = x + j * 56 + 6;
          fill('#231f1b', px + 21, 149, 5, 41);
          fill('#261d16', px + 3, 150, 43, 6);
          fill('#bc8152', px + 3, 147, 43, 3);
          fill('#e4dfca', px + 17, 139, 9, 8);
          fill('#412b1f', px, 141, 3, 51);
          fill('#34231b', px + 1, 163, 19, 4);
          fill('#603e27', px + 16, 166, 3, 26);
        }
      } else {
        for (let j = 0; j < 3; j++) {
          const y = 133 + j * 20;
          fill('#201d18', x + 3, y, 116, 6);
          fill('#cc935f', x + 3, y, 116, 1.7);
          fill('#fed098', x + 4, y + 4, 114, 1.2);
          const count = index === 1 ? 6 : 16;
          for (let i = 0; i < count; i++) {
            const px = x + 5 + (110 * i) / count;
            if (index === 1) {
              glow(px + 9, y - 7, 20, '#ffdca4a5');
              ellipse(px + 9, y - 4, 9, 5 + r() * 4, '#c27c34');
              ellipse(px + 8, y - 6, 7, 3, '#e8ae68');
              fill('#fbdf8d', px + 3, y - 8, 4, 1.8);
            } else {
              const size = 6 + r() * 11;
              fill(colors[floor(r() * colors.length)], px, y - size, 5.6, size);
              fill('#fff6deaa', px + 1, y - 5, 3.7, 2);
            }
          }
        }
        fill('#2d2a23', x + 4, 177, 114, 13);
      }
      if (food) {
        fill('#241912', x + 54, 56, 1.1, 43);
        ellipse(x + 55, 98, 13, 6, '#191816');
        ellipse(x + 55, 101, 11, 2.5, '#fff9bf');
        glow(x + 55, 107, 34, '#ffca7fa8');
        glow(x + 55, 102, 15, '#fffbbc9f');
      }
    }
    const city = reflectedStreet(512, 157, index, true);
    c.globalAlpha = 0.31;
    c.drawImage(city, 6, 55, 500, 157);
    c.globalAlpha = 1;
    fill(fade('#0719205f', '#c6e2e01d', 60, 211), 7, 55, 497, 155);
    fill(fade('#09141bce', '#07162200', 55, 84), 5, 55, 503, 30);
    // Shopfront transom, glazed double doors and paired metal handles.
    for (let i = 0; i <= 4; i++) {
      fill('#182322', 5 + i * 125, 54, 5, 159);
      fill('#a9987a', 5 + i * 125, 54, 1.1, 159);
    }
    fill('#142020', 1, 95, 510, 4);
    fill('#aeac94', 1, 95, 510, 1);
    fill('#2a2623', 8, 188, 119, 24);
    fill('#2a2623', 262, 188, 240, 24);
    fill('#182322', 192, 97, 5, 116);
    for (const x of [182, 205]) {
      fill('#191f1faa', x + 1, 144, 4, 28);
      fill('#ded4bf', x, 143, 2.2, 28);
    }
    fill('#ffffff60', 135, 147, 119, 3);
    c.fillStyle = '#f8ebce';
    c.font = 'bold 7px sans-serif';
    c.textAlign = 'center';
    c.fillText('OPEN', 160, 127);
    // Window notice and lettering are fictional, generic retail labels.
    const px = index % 2 ? 450 : 23;
    fill('#121c1c88', px + 1, 113, 36, 55);
    fill(index % 2 ? '#e4be83' : '#e1dfd2', px, 111, 35, 54);
    fill(bg, px, 111, 35, 9);
    ellipse(px + 17, 135, 9, 8, index === 1 ? '#9e5c2c' : bg);
    fill('#4a4642', px + 7, 150, 21, 2);
    fill('#4a4642', px + 11, 155, 13, 1.5);
    const board = index === 1 ? '#433024' : bg;
    fill(board, 2, 1, 508, 52);
    fill(fade('#0000008a', '#00000000', 1, 18), 2, 1, 508, 23);
    fill('#00000055', 3, 52, 506, 5);
    fill('#fdfaed86', 2, 49, 508, 1);
    const title = ['원두커피', '오늘의 빵', '서점', '꽃집', '한식당', '문구', '식료품', '분식'][index];
    c.fillStyle = fg;
    c.textAlign = 'center';
    c.font = 'bold 29px "Noto Sans CJK KR",sans-serif';
    c.shadowColor = '#100f0ec0';
    c.shadowBlur = 3;
    c.shadowOffsetY = 2;
    c.fillText(title, 201, 38, 180);
    c.font = 'bold 16px sans-serif';
    c.fillText(en.split('').join(' '), 345, 35, 120);
    c.shadowColor = '#00000000';
    if (index === 1) {
      for (const dx of [-1, 0, 1]) ellipse(99 + dx * 6, 28 + abs(dx) * 3, 4, 9, fg);
      fill(fg, 88, 34, 22, 1.3);
    }
    for (const x of [102, 253, 410]) glow(x, 4, 41, '#fff1cd35');
    patina(c, w, h, r, 4.2);
  });
}

function crossingSign() {
  return texture(128, 128, (c) => {
    c.fillStyle = '#f5f5f2';
    c.fillRect(0, 0, 128, 128);
    c.fillStyle = '#135791';
    c.fillRect(4, 4, 120, 120);
    c.beginPath();
    c.moveTo(64, 10);
    c.lineTo(116, 99);
    c.lineTo(12, 99);
    c.closePath();
    c.fillStyle = '#f4f4ed';
    c.fill();
    c.fillStyle = c.strokeStyle = '#17303f';
    c.lineWidth = 6;
    c.lineCap = 'round';
    c.lineJoin = 'round';
    c.beginPath();
    c.arc(69, 44, 6, 0, TAU);
    c.fill();
    for (const points of [
      [51, 67, 55, 57, 65, 54, 71, 64, 78, 65],
      [65, 54, 59, 71, 51, 83],
      [59, 71, 70, 75, 74, 84],
    ]) {
      c.beginPath();
      c.moveTo(points[0], points[1]);
      for (let i = 2; i < points.length; i += 2) c.lineTo(points[i], points[i + 1]);
      c.stroke();
    }
    for (let x = 33; x < 95; x += 11) c.fillRect(x, 89, 7, 6);
    c.fillStyle = '#fff';
    c.textAlign = 'center';
    c.font = 'bold 17px "Noto Sans CJK KR",sans-serif';
    c.fillText('횡단보도', 64, 118, 91);
  });
}
// Fixed ornamental signals only. They do not publish right-of-way to the sim.
function pedestrianFace() {
  return texture(96, 192, (c, w, h) => {
    c.fillStyle = '#17232b';
    c.fillRect(0, 0, w, h);
    for (let k = 0; k < 2; k++) {
      const y = 47 + 96 * k;
      c.fillStyle = '#070f15';
      c.beginPath();
      c.arc(48, y, 40, 0, TAU);
      c.fill();
      c.fillStyle = c.strokeStyle = k ? '#1e413c' : '#ff4530';
      c.lineWidth = 6;
      c.lineCap = 'round';
      c.beginPath();
      c.arc(48, y - 25, 6.7, 0, TAU);
      c.fill();
      c.fillRect(41, y - 16, 14, 23);
      for (const side of [-1, 1]) {
        c.beginPath();
        c.moveTo(48 + side * 4, y - 12);
        c.lineTo(48 + side * 10, y - 11);
        c.lineTo(48 + side * (k ? 21 : 13), y + 5);
        c.stroke();
        c.beginPath();
        c.moveTo(48 + side * 4, y + 5);
        c.lineTo(48 + side * (k ? 17 : 6), y + 27);
        c.stroke();
      }
      c.fillStyle = '#101b2575';
      for (let i = 0; i < 16; i++) c.fillRect(14, y - 32 + i * 4, 68, 1.1);
      c.fillStyle = '#5b686f';
      c.fillRect(3, y - 46, 90, 2);
    }
  });
}
function districtPlate() {
  return texture(512, 152, (c, w, h) => {
    c.fillStyle = '#19374a';
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#f8fcfa';
    c.fillRect(4, 4, w - 8, h - 8);
    c.fillStyle = '#155791';
    c.fillRect(9, 9, w - 18, h - 18);
    c.fillStyle = '#f7fbf4';
    c.textAlign = 'center';
    c.font = 'bold 69px "Noto Sans CJK KR", sans-serif';
    c.fillText('세종대로', 256, 81, 344);
    c.font = 'bold 34px sans-serif';
    c.fillText('Sejong-daero', 256, 126, 346);
    for (const x of [28, 484]) {
      c.fillRect(x - 3, 27, 6, 98);
      c.fillRect(x - 9, 72, 18, 8);
    }
  });
}
function projectingSign(index) {
  const [ko, en, bg, fg] = categories[index];
  return texture(128, 288, (c, w, h) => {
    c.fillStyle = bg;
    c.fillRect(0, 0, w, h);
    c.strokeStyle = fg;
    c.lineWidth = 2;
    c.strokeRect(6, 6, w - 12, h - 12);
    c.fillStyle = fg;
    c.textAlign = 'center';
    c.font = 'bold 69px "Noto Sans CJK KR", sans-serif';
    const n = ko.length;
    for (let i = 0; i < n; i++) c.fillText(ko[i], 64, 45 + (204 * (i + 0.5)) / n, 94);
    c.fillRect(23, 231, 82, 1.56);
    c.font = 'bold 17px sans-serif';
    c.fillText(en, 64, 261, 97);
  });
}
// Generic transit furniture. No live timetable or route numbers are implied.
function busHeader() {
  return texture(1024, 90, (c, w, h) => {
    c.fillStyle = '#1a3946';
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#1188bc';
    c.fillRect(0, 0, 142, h);
    c.fillStyle = '#ecf6f4';
    c.fillRect(17, 16, 53, 54);
    c.fillRect(21, 67, 8, 8);
    c.fillRect(58, 67, 8, 8);
    c.fillStyle = '#15628d';
    c.fillRect(22, 27, 43, 22);
    c.fillRect(24, 57, 7, 6);
    c.fillRect(55, 57, 7, 6);
    c.fillStyle = '#f2fbfc';
    c.font = 'bold 25px sans-serif';
    c.fillText('BUS', 79, 55, 55);
    c.font = 'bold 48px "Noto Sans CJK KR", sans-serif';
    c.fillText('버스 정류장', 182, 62, 300);
    c.font = 'bold 30px sans-serif';
    c.fillText('Bus stop', 495, 58, 151);
    for (let i = 0; i < 4; i++) {
      c.beginPath();
      c.arc(812 + i * 53, 43, 17, 0, TAU);
      c.fillStyle = ['#3c9ed6', '#78b341', '#cc5546', '#edb142'][i];
      c.fill();
    }
    c.fillStyle = '#75cbd9';
    c.fillRect(0, 86, w, 4);
  });
}
function busGuide() {
  return texture(256, 512, (c, w, h) => {
    c.fillStyle = '#e7ece8';
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#1d5668';
    c.fillRect(0, 0, w, 62);
    c.fillStyle = '#f1f9f7';
    c.font = 'bold 22px "Noto Sans CJK KR", sans-serif';
    c.fillText('버스 이용 안내', 22, 40, 210);
    c.fillStyle = '#cddad3';
    c.fillRect(14, 74, 228, 194);
    c.strokeStyle = '#fff';
    c.lineWidth = 5;
    for (let i = 0; i < 6; i++) {
      c.beginPath();
      c.moveTo(28, 96 + i * 28);
      c.lineTo(142, 96 + i * 28);
      c.lineTo(226, 84 + i * 28);
      c.stroke();
      c.beginPath();
      c.moveTo(40 + i * 36, 78);
      c.lineTo(64 + i * 32, 257);
      c.stroke();
    }
    for (let j = 0; j < 3; j++) {
      const color = ['#288abb', '#439470', '#ca5846'][j];
      const y = 306 + j * 67;
      c.fillStyle = color;
      c.fillRect(19, y - 20, 47, 11);
      c.fillRect(19, y + 7, 216, 3);
      for (let i = 0; i < 7; i++) {
        c.beginPath();
        c.arc(22 + 35 * i, y + 8, 5, 0, TAU);
        c.fill();
      }
    }
  });
}
function shelterGlazing() {
  return texture(256, 384, (c, w, h) => {
    const g = c.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#65839789');
    g.addColorStop(0.23, '#c4ecff3b');
    g.addColorStop(0.72, '#5eaeb435');
    g.addColorStop(1, '#55788591');
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#badce1b4';
    c.fillRect(0, 142, w, 15);
    c.fillRect(0, 163, w, 4);
    for (let x = 7; x < w; x += 16) c.fillRect(x, 171, 6, 4);
    c.fillStyle = '#b3d3de4d';
    c.beginPath();
    c.moveTo(149, 0);
    c.lineTo(173, 0);
    c.lineTo(28, 384);
    c.lineTo(15, 384);
    c.closePath();
    c.fill();
  });
}

function crossingHead() {
  return texture(192, 64, (c, w, h) => {
    c.fillStyle = '#161b20';
    c.fillRect(0, 0, w, h);
    for (let k = 0; k < 3; k++) {
      const x = 32 + 64 * k;
      c.beginPath();
      c.arc(x, 32, 24, 0, TAU);
      c.fillStyle = '#03070a';
      c.fill();
      c.beginPath();
      c.arc(x, 34, 18, 0, TAU);
      c.fillStyle = ['#58342e', '#59503a', '#62e7a5'][k];
      c.fill();
      for (let j = 0; j < 7; j++)
        for (let i = 0; i < 7; i++) {
          if ((i - 3) ** 2 + (j - 3) ** 2 > 10) continue;
          c.fillStyle = k === 2 ? '#d8ffbe' : '#aa9a7c62';
          c.fillRect(x + i * 4 - 13, 21 + j * 4, 2, 2);
        }
    }
  });
}

// Forked sprays of leaves grow from the base of each card. Clumps have a
// shared light value and a darker base so that the canopy reads at a distance.
function leafCard(kind = 0) {
  const shrub = kind === 1,
    grass = kind === 3,
    loose = kind === 2;
  const r = rng(416692 + 1309 * kind);
  const t = texture(512, 512, (c) => {
    const palette = shrub
      ? ['#172620', '#1e3522', '#2d4525', '#425932', '#5d7d41', '#7a9451', '#9eaf60', '#b4c879', '#dbe899']
      : ['#132826', '#1e382a', '#314d30', '#476436', '#628342', '#87a54e', '#aec368', '#c4d47c', '#dde69b'];
    if (grass) {
      // Clumps of sedge. Taper and bend each blade toward the tuft perimeter.
      for (let i = 0; i < 260; i++) {
        const dx = (r() - 0.5) * 450,
          run = r() * 0.79 + 0.19,
          x = 256 + dx * run,
          y = 460 - (1 - abs(dx / 406)) * (115 + 330 * r()),
          base = 256 + dx * 0.42,
          cy = y - r() * 60,
          cx = base + (x - base) * 0.5;
        const gradient = c.createLinearGradient(x, y, base, 485);
        gradient.addColorStop(0, r() < 0.16 ? '#c2aa6d' : palette[4 + floor(4 * r())]);
        gradient.addColorStop(1, palette[floor(r() * 3)]);
        c.fillStyle = gradient;
        c.beginPath();
        c.moveTo(base, 488);
        c.quadraticCurveTo(cx, cy, x, y);
        c.quadraticCurveTo(cx + 5 + r() * 8, cy + 5, base + 6, 484);
        c.fill();
      }
      return;
    }
    const lobes = [];
    c.lineCap = 'round';
    function fork(x, y, a, length, width, level) {
      const ex = x + sin(a) * length,
        ey = y - cos(a) * length;
      const dx = ex - x,
        dy = ey - y;
      c.lineWidth = width;
      c.strokeStyle = level > 1 ? '#463d30' : '#504535';
      c.beginPath();
      c.moveTo(x, y);
      c.quadraticCurveTo(x + dx * 0.42 + rnd(), y + dy * 0.55, ex, ey);
      c.stroke();
      if (level === 0) {
        lobes.push([ex, ey, a, r(), (loose ? 23 : 37) + 27 * r()]);
      } else {
        for (let k = -1; k <= 1; k++) {
          const u = k === 0 ? 1 : 0.54 + r() * 0.43;
          const next = a + k * (0.46 + r() * 0.6) + (0.14 * rnd()) / 4;
          fork(x + dx * u, y + dy * u, next, length * (0.59 + r() * 0.26), width * 0.6, level - 1);
        }
      }
    }
    function rnd() {
      return (r() - 0.5) * 12;
    }
    for (let i = 0; i < 9; i++) {
      const a = ((i + r()) / 9 - 0.5) * 2.85;
      const length = (160 + r() * 41) / (1 + 0.55 * abs(sin(a)));
      fork(256 + rnd(), 444 + rnd(), a, length, 3.2 + 2 * r(), 2);
    }
    lobes.sort((a, b) => a[3] - b[3]);
    for (const [x, y, tilt, z, diameter] of lobes) {
      const base = 0.03 + 3.46 * z + (260 - y) * 0.007 + (x - 256) * 0.0029;
      const count = loose ? 64 : 114;
      for (let n = 0; n < count; n++) {
        const a = r() * TAU,
          rad = diameter * Math.sqrt(r()),
          dx = rad * cos(a),
          dy = rad * sin(a) * 0.72,
          px = x + dx * cos(tilt) - dy * sin(tilt),
          py = y + dx * sin(tilt) + dy * cos(tilt);
        const boundary = hypot((px - 256) / 242, (py - 250) / 238);
        if (boundary > 1 || (boundary > 0.83 && r() < (boundary - 0.83) / 0.17)) continue;
        const luminance = base + 2.76 * r() + (x - px + (y - py) * 1.3) / diameter + n / count;
        const k = min(8, max(0, floor(luminance))),
          len = 3.9 + 6 * r(),
          rot = a + tilt + 0.55 * r(),
          b = 0.3 + 0.39 * r();
        const u = len * cos(rot),
          v = len * sin(rot);
        c.fillStyle = palette[k];
        c.beginPath();
        c.moveTo(px - u, py - v);
        c.quadraticCurveTo(px + v * b, py - u * b, px + u, py + v);
        c.quadraticCurveTo(px - v * b, py + u * b, px - u, py - v);
        c.fill();
        if (r() < 0.29) {
          c.fillStyle = palette[min(k + 1, 8)];
          c.beginPath();
          c.ellipse(px, py, len * 0.72, 0.14 * len, rot, 0, TAU);
          c.fill();
        }
      }
      if (shrub && z > 0.78) {
        for (let j = 0; j < 5; j++) {
          const xx = x + rnd() * 4,
            yy = y + rnd() * 4;
          if (hypot(xx - 256, yy - 250) > 217) continue;
          c.fillStyle = r() < 0.46 ? '#f9dfc4' : '#db827b';
          for (let k = 0; k < 5; k++) {
            const a = (k * TAU) / 5;
            c.beginPath();
            c.ellipse(xx + cos(a) * 3.8, yy + sin(a) * 3.8, 4.3, 2.9, a, 0, TAU);
            c.fill();
          }
          c.fillStyle = '#ffd37e';
          c.fillRect(xx - 1, yy - 1, 3, 3);
        }
      }
    }
  });
  // Crop exposed twig tips where a branch ran past the texture boundary.
  const context = t.image.getContext('2d');
  context.clearRect(0, 0, 512, 8);
  context.clearRect(0, 504, 512, 8);
  context.clearRect(0, 0, 8, 512);
  context.clearRect(504, 0, 8, 512);
  t.premultiplyAlpha = false;
  return t;
}

// Texture and instance collector. CPU and WebGL consume exactly the same
// triangles and local UVs. Ground coordinates always use the local DEM sampler.
function furniture(scene, height) {
  const buckets = new Map(),
    obj = new T.Object3D(),
    color = new T.Color();
  const boxGeo = new T.BoxGeometry(),
    board = new T.PlaneGeometry(1, 1);
  const metal = new T.MeshStandardMaterial({ metalness: 0.19, roughness: 0.59 });
  const stoneTex = prepared('stone', () => finishTexture(0)),
    barkTex = prepared('bark', () => finishTexture(1)),
    woodTex = prepared('wood', () => finishTexture(2));
  function surface(t, roughness, bump) {
    return new T.MeshStandardMaterial({ map: t, roughness, bumpMap: t, bumpScale: bump, side: T.FrontSide });
  }
  const stone = surface(stoneTex, 0.88, 0.017),
    wood = surface(woodTex, 0.72, 0.021),
    bark = surface(barkTex, 0.91, 0.069);
  const branch = new T.CylinderGeometry(0.318, 0.5, 1, 7, 1, true),
    pole = new T.CylinderGeometry(0.5, 0.5, 1, 10);

  // One texture per leaf shape, shared across all 3D clusters and the shadow
  // pass. A dim, texture-matched emissive term models transmitted skylight.
  const leaves = ['trees', 'flowers', 'spray', 'sedge'].map((key, i) => {
    const map = prepared(key, () => leafCard(i));
    const material = new T.MeshLambertMaterial({
      map,
      alphaTest: 0.38,
      side: T.DoubleSide,
      depthWrite: true,
      emissiveMap: map,
      emissive: 0xeafbde,
      emissiveIntensity: 0.21,
    });
    material.alphaToCoverage = true;
    return material;
  });
  const posters = [0, 1].map(
    (i) => new T.MeshBasicMaterial({ map: prepared('poster' + i, () => bannerTexture(i)), side: T.DoubleSide }),
  );
  const signMaterials = new Map(),
    shops = new Map();
  let semantic = 'fixture';
  const select = (tag) => {
    semantic = tag;
  };
  const blades = new Map();
  let signalMat, crossingMat, walkMat, routeMat;
  function storefront(x, z, y, w, h, yaw, index) {
    let mat = shops.get(index);
    if (!mat)
      shops.set(
        index,
        (mat = new T.MeshBasicMaterial({ map: prepared('bay' + index, () => shopTexture(index)) })),
      );
    const nx = sin(yaw),
      nz = cos(yaw);
    if (w > 5.75 && h >= 3.1 && index % 3 !== 0) {
      let blade = blades.get(index);
      if (!blade) {
        blade = new T.MeshBasicMaterial({ map: prepared('blade' + index, () => projectingSign(index)) });
        blade.userData.semantic = 'sign';
        blades.set(index, blade);
      }
      const along = (index % 2 ? 0.391 : -0.391) * w;
      const cx = x + nz * along,
        cz = z - nx * along;
      const bx = cx + nx * 0.83,
        bz = cz + nz * 0.83,
        dy = y + h + 0.625;
      for (const k of [-1, 1]) {
        box(cx + nx * 0.31, dy + k * 0.584, cz + nz * 0.31, 0.098, 0.084, 0.72, 0x303639, yaw);
      }
      const prev = semantic;
      select('sign');
      box(bx, dy, bz, 0.18, 1.822, 0.814, 0x26333a, yaw);
      for (const k of [-1, 1]) {
        item(
          board,
          blade,
          bx + nz * k * 0.093,
          dy,
          bz - nx * k * 0.093,
          0.766,
          1.764,
          1,
          0xffffff,
          yaw + k * PI * 0.5,
        );
      }
      select(prev);
    }
    // Keep the threshold and exterior door stiles distinct in oblique views.
    box(x + nx * 0.19, y + 0.063, z + nz * 0.19, w, 0.126, 0.379, 0x7b7974, yaw, stone);
    for (const t of [-0.242, 0, 0.247]) {
      box(
        x + nx * 0.162 + nz * t * w,
        y + h * 0.378,
        z + nz * 0.162 - nx * t * w,
        0.07,
        h * 0.751,
        0.067,
        0x334045,
        yaw,
      );
    }
    item(board, mat, x + nx * 0.139, y + h * 0.5, z + nz * 0.139, w, h, 1, 0xffffff, yaw);
    box(x + nx * 0.193, y + h + 0.024, z + nz * 0.193, w + 0.048, 0.096, 0.391, 0x333a3d, yaw);
    if (index % 2 === 0) {
      box(
        x + nx * 0.359,
        y + h * 0.736,
        z + nz * 0.359,
        w - 0.081,
        0.154,
        0.648,
        categories[index][2],
        yaw,
        metal,
        0.138,
      );
      box(x + nx * 0.641, y + h * 0.711, z + nz * 0.641, w - 0.081, 0.112, 0.062, categories[index][2], yaw);
    }
    for (const k of [-1, 1]) {
      box(
        x + nx * 0.089 + nz * k * w * 0.5,
        y + h * 0.5,
        z + nz * 0.089 - nx * k * w * 0.5,
        0.119,
        h,
        0.151,
        0x333c40,
        yaw,
      );
    }
  }
  function signal(x, z, angle, toCenter, span, plaza = false) {
    const previous = semantic;
    select('signal');
    const y = height(x, z),
      nx = sin(angle),
      nz = cos(angle),
      dx = nz * toCenter,
      dz = -nx * toCenter;
    const poleColor = 0x495151,
      arm = span;
    item(pole, metal, x, y + 2.915, z, 0.184, 5.83, 0.184, poleColor);
    item(pole, metal, x, y + 0.413, z, 0.278, 0.826, 0.278, 0x485459);
    box(x + dx * arm * 0.5, y + 5.459, z + dz * arm * 0.5, arm, 0.146, 0.146, poleColor, angle);
    const hx = x + dx * (arm - 0.817),
      hz = z + dz * (arm - 0.817);
    box(hx, y + 5.18, hz, 1.551, 0.532, 0.236, 0x1d242a, angle);
    box(hx + nx * 0.071, y + 5.462, hz + nz * 0.071, 1.612, 0.087, 0.41, 0x2d3438, angle);
    if (!signalMat) signalMat = new T.MeshBasicMaterial({ map: prepared('traffic', crossingHead) });
    item(board, signalMat, hx + nx * 0.123, y + 5.177, hz + nz * 0.123, 1.459, 0.464, 1, 0xffffff, angle);
    // Small crossing-sign housing, tucked on the roadside pole above head height.
    if (!crossingMat) crossingMat = new T.MeshBasicMaterial({ map: prepared('crossing-sign', crossingSign) });
    crossingMat.userData.semantic = 'sign';
    box(x, y + 2.98, z, 0.223, 0.747, 0.747, 0x394449, angle);
    for (const k of [-1, 1])
      item(
        board,
        crossingMat,
        x + k * dx * 0.12,
        y + 2.98,
        z + k * dz * 0.12,
        0.724,
        0.724,
        1,
        0xffffff,
        Math.atan2(dx * k, dz * k),
      );
    for (const sy of [1.06, 1.19]) item(pole, metal, x, y + sy, z, 0.201, 0.072, 0.201, 0xf4b44c);
    // Visors, service collars, luminous pedestrian lens and button housing.
    for (const by of [0.088, 0.866, 1.918, 2.64, 3.37, 5.35, 5.67])
      item(pole, metal, x, y + by, z, by < 1 ? 0.309 : 0.217, 0.051, by < 1 ? 0.309 : 0.217, 0x849395);
    if (!walkMat) walkMat = new T.MeshBasicMaterial({ map: prepared('walk-lens', pedestrianFace) });
    const ax = x - nx * 0.319,
      az = z - nz * 0.319;
    box(ax, y + 2.284, az, 0.223, 0.776, 0.401, 0x162027, angle);
    box(x - nx * 0.15, y + 2.518, z - nz * 0.15, 0.143, 0.082, 0.29, 0x4b5358, angle);
    for (const sy of [2.293, 2.687]) {
      box(ax + dx * 0.043, y + sy, az + dz * 0.043, 0.349, 0.036, 0.429, 0x273134, angle);
    }
    item(
      board,
      walkMat,
      ax + dx * 0.116,
      y + 2.284,
      az + dz * 0.116,
      0.373,
      0.751,
      1,
      0xffffff,
      Math.atan2(dx, dz),
    );
    box(x - dx * 0.117, y + 1.103, z - dz * 0.117, 0.132, 0.313, 0.192, 0xf9be46, angle);
    box(x - dx * 0.187, y + 1.103, z - dz * 0.187, 0.031, 0.132, 0.134, 0x222d32, angle);
    if (plaza) {
      if (!routeMat) {
        routeMat = new T.MeshBasicMaterial({ map: prepared('sejong-daero', districtPlate) });
        routeMat.userData.semantic = 'sign';
      }
      const bx = x + dx * 2.568,
        bz = z + dz * 2.568;
      select('sign');
      box(bx, y + 5.14, bz, 2.714, 0.812, 0.117, 0x76828a, angle);
      for (const k of [-1, 1])
        item(
          board,
          routeMat,
          bx + nx * 0.063 * k,
          y + 5.14,
          bz + nz * 0.063 * k,
          2.694,
          0.799,
          1,
          0xffffff,
          angle + (k === 1 ? 0 : PI),
        );
      select('signal');
      // Tension stays above the 4.7 m clearance envelope.
      item(pole, metal, x, y + 6.149, z, 0.119, 0.929, 0.119, poleColor);
      const stayLen = hypot(4.86, 1.041);
      box(
        x + dx * 2.43,
        y + 6.039,
        z + dz * 2.43,
        stayLen,
        0.036,
        0.043,
        0x70777b,
        angle,
        metal,
        0,
        -toCenter * Math.atan2(1.041, 4.86),
      );
    }
    select(previous);
  }
  function item(g, m, x, y, z, w, h, d, tint, yaw = 0, rx = 0, rz = 0, quat = null) {
    const tag =
      m.userData.semantic ||
      (m === bark || leaves.includes(m) ? 'vegetation' : posters.includes(m) ? 'sign' : semantic);
    const key = g.id + '.' + m.id + '.' + tag;
    let batch = buckets.get(key);
    if (!batch) buckets.set(key, (batch = { g, m, data: [], tag }));
    obj.position.set(x, y, z);
    obj.scale.set(w, h, d);
    if (quat) obj.quaternion.copy(quat);
    else obj.rotation.set(rx, yaw, rz, 'YXZ');
    obj.updateMatrix();
    batch.data.push([obj.matrix.clone(), color.set(tint).clone()]);
  }
  function box(x, y, z, w, h, d, tint, yaw = 0, mat = metal, rx = 0, rz = 0) {
    item(boxGeo, mat, x, y, z, w, h, d, tint, yaw, rx, rz);
  }
  function stem(x, y, z, a, b, c, r, tint) {
    const dir = new T.Vector3(a - x, b - y, c - z),
      len = dir.length();
    if (len < 0.001) return;
    item(
      branch,
      bark,
      (x + a) / 2,
      (y + b) / 2,
      (z + c) / 2,
      r,
      len,
      r,
      tint,
      0,
      0,
      0,
      new T.Quaternion().setFromUnitVectors(UP, dir.normalize()),
    );
  }
  function sign(x, y, z, w, h, text, yaw = 0) {
    let m = signMaterials.get(text);
    if (!m) {
      const t = texture(512, 104, (c, w, h) => {
        c.fillStyle = '#22343c';
        c.fillRect(0, 0, w, h);
        c.fillStyle = '#f9f7ef';
        c.textAlign = 'center';
        c.font = 'bold 61px "Noto Sans CJK KR",sans-serif';
        c.fillText(text, 256, 75, 459);
      });
      signMaterials.set(text, (m = new T.MeshBasicMaterial({ map: t, side: T.DoubleSide })));
    }
    m.userData.semantic = 'sign';
    item(board, m, x, y, z, w, h, 1, 0xffffff, yaw);
  }
  function planting(x, y, z, w, d, random) {
    for (let i = 0; i < 26; i++) {
      const u = (i % 2 ? 1 : -1) * (0.46 + random() * 0.29);
      const zz = z - d * 0.43 + floor(i / 2) * d * 0.072 + rndShift(random, 0.16);
      const size = 0.97 + random() * 0.57;
      const m = i % 7 < 2 ? leaves[0] : leaves[1];
      for (let k = 0; k < 3; k++) {
        const a = i * 2.097 + (k * PI) / 3;
        item(
          board,
          m,
          x + u * min(1, w * 0.42),
          y + 0.22 + random() * 0.09,
          zz,
          size,
          0.655 * size,
          1,
          k === 2 ? 0xfffbe5 : 0xe4efd8,
          a,
          k === 2 ? -0.98 : -0.27,
          0.22 * sin(a),
        );
      }
      item(
        board,
        leaves[3],
        x + 1.29 * u,
        y + 0.16,
        zz + 0.19,
        0.79,
        size * 0.39,
        1,
        0xffefcc,
        0.67 * i,
        -0.28,
        -0.18 * u,
      );
    }
  }
  const rndShift = (r, spread) => (r() - 0.5) * spread;
  // A shallow bend keeps the leafy surface from vanishing edge-on. Share a
  // single patch across nearby crowns and use flat clusters at a distance.
  const spray = new T.PlaneGeometry(1, 1, 2, 2);
  const vertices = spray.attributes.position;
  for (let i = 0; i < vertices.count; i++) {
    const u = vertices.getX(i),
      v = vertices.getY(i);
    vertices.setZ(i, 0.098 - 0.49 * u * u - 0.31 * v * v);
  }
  spray.computeVertexNormals();
  function tree(x, z, s, _random, near) {
    // Stable detail stream per stem. LOD and shadow choices never affect the
    // next tree's placement, and the two renderers share the same canopy.
    const r = rng(Math.imul(round(x * 100), 126733) ^ Math.imul(round(z * 100), 43619));
    const y = height(x, z),
      offset = r() * TAU,
      type = floor(r() * 4);
    const tone = [0xa89b87, 0x847464, 0x9d9180, 0x8d8073][type];
    const tint = [0xfff9db, 0xe5fbea, 0xf4f2cb, 0xffe2a6][type];
    const tall = type === 3 || type === 1;
    const spread = s * (tall ? 0.86 : 1.08) * (0.88 + r() * 0.32);
    const h = s * (tall ? 1.16 : 0.98);
    const radius = s * (0.283 + r() * 0.131);
    const shoulder = y + (2.14 + r() * 0.69) * s;
    const tx = x + s * cos(offset) * 0.17,
      tz = z + s * sin(offset) * 0.17;
    const dx = rndShift(r, 0.86 * s),
      dz = rndShift(r, 0.86 * s);
    const top = shoulder + 1.82 * h;
    stem(x, y - 0.19, z, tx, shoulder + 0.08, tz, radius, tone);
    stem(tx, shoulder - 0.13, tz, tx + dx, top, tz + dz, radius * 0.69, tone);
    if (near) {
      stem(
        x,
        y - 0.095,
        z,
        x + 0.045 * cos(offset),
        y + 0.56 * s,
        z + 0.045 * sin(offset),
        radius * 1.33,
        tone,
      );
      for (let i = 0; i < 4; i++) {
        const a = offset + i * 1.57 + r() * 0.49,
          v = (0.22 + r() * 0.19) * s;
        stem(
          x + 0.086 * cos(a),
          y + 0.31 * s,
          z + 0.086 * sin(a),
          x + v * cos(a),
          y - 0.034,
          z + v * sin(a),
          radius * 0.46,
          tone,
        );
      }
    }
    const n = near ? 7 : 4;
    // Follow the trunk upward in a loose spiral. Every bough bends at a
    // different angle, supports a lateral fork and ends in crossed sprays.
    for (let i = 0; i < n; i++) {
      const level = (i + 0.5 * r()) / n,
        a = offset + i * 2.4 + rndShift(r, 0.53);
      const reach = spread * (1.63 + 0.94 * r()) * (1 - 0.44 * level);
      const q = max(0, level - 0.15),
        x0 = tx + dx * q,
        z0 = tz + dz * q,
        y0 = shoulder + 1.82 * h * (level - 0.15);
      const ax = x0 + cos(a) * reach * 0.4,
        az = z0 + sin(a) * reach * 0.4;
      const ay = y0 + h * (0.32 + 0.72 * r());
      const angle = a + rndShift(r, 0.96);
      const bx = ax + cos(angle) * reach * 0.6,
        bz = az + sin(angle) * reach * 0.6;
      const by = ay + h * (0.41 + r() * 0.81);
      const girth = radius * (0.31 + r() * 0.24) * (1 - 0.31 * level);
      stem(x0, y0, z0, ax, ay, az, girth, tone);
      const side = (r() < 0.5 ? 1 : -1) * spread * 0.75;
      const cx = ax + (bx - ax) * 0.55 + side * sin(a),
        cz = az + (bz - az) * 0.55 - side * cos(a);
      const cy = ay + (by - ay) * 0.72;
      if (near) {
        stem(ax, ay - 0.018, az, bx, by, bz, girth * 0.69, tone);
        stem(ax, ay, az, cx, cy, cz, girth * 0.47, tone);
      }
      const diameter = (2.11 + r() * 1.03) * spread;
      const warm = cos(a - 0.59) > 0;
      const shade = warm ? tint : type === 1 ? 0xc7dfdf : 0xdde4d6;
      for (let j = 0; j < (near ? 3 : 2); j++) {
        const yaw = a + j * 1.23 + 0.37 * r();
        const tilt = j === 1 ? -0.98 : -0.28 + rndShift(r, 0.38);
        const lateral = j === 2;
        item(
          near ? spray : board,
          leaves[lateral ? 2 : 0],
          (lateral ? cx : bx) + rndShift(r, 0.36 * s),
          (lateral ? cy : by) + (j === 0 ? 0.71 : 0.36) * s,
          (lateral ? cz : bz) + rndShift(r, 0.36 * s),
          diameter,
          diameter * (0.79 + 0.22 * r()),
          1,
          shade,
          yaw,
          tilt,
          rndShift(r, 0.84),
        );
      }
    }
    for (let i = 0; i < (near ? 9 : 5); i++) {
      const a = offset + i * 2.39,
        high = i % 3 === 0;
      const rad = spread * (high ? 0.56 : 1.05);
      item(
        near ? spray : board,
        leaves[i % 4 === 0 ? 2 : 0],
        tx + dx + rad * sin(a),
        top + h * ((high ? 1.68 : 0.56) + r() * 0.58),
        tz + dz + rad * cos(a),
        spread * (3.7 + r() * 0.57),
        h * (2.74 + r() * 0.64),
        1,
        tint,
        a,
        i % 3 === 2 ? -0.95 : -0.42,
        rndShift(r, 0.92),
      );
    }
    // A sparse understory is confined to woodland and avoids surfaced trails.
    if (near && scene.nav && y > 78) {
      for (let k = 0; k < 19; k++) {
        const a = offset + k * 2.4,
          v = 0.45 + r() * 4.6;
        const px = x + v * cos(a),
          pz = z + v * sin(a);
        const code = scene.nav.surfaces[scene.nav.idx({ x: px, z: pz })];
        if (code !== 0 && code !== 1) continue;
        const shrub = r() < 0.18,
          size = shrub ? 0.85 + r() * 1.1 : 0.49 + r() * 0.78;
        const rise = size * (shrub ? 0.81 : 0.52);
        const py = height(px, pz) + rise * 0.34;
        for (let j = 0; j < 3; j++)
          item(
            board,
            leaves[shrub ? 0 : 3],
            px,
            py,
            pz,
            size,
            rise,
            1,
            shrub ? 0xddecce : 0xffefbe,
            a + j * 1.047,
            -0.28,
            rndShift(r, 0.29),
          );
      }
    }
  }
  let shelterRoof, guideBoard, glassPanel;
  function shelter(x, z) {
    if (!shelterRoof) {
      shelterRoof = new T.MeshBasicMaterial({ map: prepared('shelter-head', busHeader) });
      guideBoard = new T.MeshBasicMaterial({ map: prepared('shelter-guide', busGuide) });
      glassPanel = new T.MeshBasicMaterial({
        map: prepared('shelter-glass', shelterGlazing),
        side: T.DoubleSide,
        transparent: !scene.cpu,
        alphaTest: scene.cpu ? 0.39 : 0,
        depthWrite: !!scene.cpu,
      });
    }
    const a = 0.016,
      y = height(x, z),
      body = 0x35474d,
      rim = 0x9eb3b5;
    const pos = (u, v) => [x + u * cos(a) + v * sin(a), z - u * sin(a) + v * cos(a)];
    function solid(u, h, v, w, d, l, c, m = metal) {
      const [px, pz] = pos(u, v);
      box(px, y + h, pz, w, d, l, c, a, m);
    }
    function panel(mat, u, h, v, w, d, ang = -PI * 0.5) {
      const [px, pz] = pos(u, v);
      item(board, mat, px, y + h, pz, w, d, 1, 0xffffff, a + ang);
    }
    // The footing bridges small DEM changes within the checked footprint.
    solid(0, -0.042, 0, 1.717, 0.19, 5.54, 0x545958);
    solid(0, 0.063, 0, 1.743, 0.041, 5.568, 0xb1b0a7, stone);
    // Four stainless steel uprights and a thin cantilevered canopy.
    for (const v of [-2.55, -0.85, 0.85, 2.55]) {
      solid(0.59, 1.298, v, 0.113, 2.728, 0.12, body);
      solid(0.59, 0.118, v, 0.217, 0.245, 0.207, rim);
      solid(0.01, 2.451, v, 1.539, 0.074, 0.071, rim);
    }
    solid(0, 2.692, 0, 1.69, 0.379, 5.468, body);
    solid(0, 2.897, 0, 1.736, 0.057, 5.531, rim);
    solid(-0.43, 2.481, 0, 0.098, 0.045, 4.985, 0xf6eed7);
    panel(shelterRoof, -0.849, 2.696, 0, 5.408, 0.358);
    solid(0.59, 0.221, 0, 0.092, 0.073, 5.04, body);
    for (const v of [-1.7, 0, 1.7]) panel(glassPanel, 0.59, 1.363, v, 1.637, 2.253);
    for (const side of [-1, 1]) {
      panel(glassPanel, -0.015, 1.363, side * 2.55, 1.146, 2.248, 0);
      solid(-0.589, 1.227, side * 2.55, 0.067, 2.522, 0.072, rim);
      solid(0.017, 0.222, side * 2.55, 1.185, 0.073, 0.064, body);
    }
    solid(0.476, 1.388, -1.721, 0.147, 1.661, 0.832, body);
    panel(guideBoard, 0.397, 1.388, -1.721, 0.769, 1.562);
    // Raised wood slats, arm rests and a clear space beside the seat.
    for (let i = 0; i < 4; i++) solid(-0.016 + 0.123 * i, 0.49, 0.814, 0.113, 0.071, 2.806, 0xc29061, wood);
    for (let i = 0; i < 2; i++) solid(0.418, 0.778 + i * 0.112, 0.814, 0.067, 0.096, 2.806, 0xc59362, wood);
    for (const v of [-0.46, 0.81, 2.09]) {
      solid(0.184, 0.221, v, 0.303, 0.446, 0.1, body);
      solid(0.412, 0.665, v, 0.078, 0.525, 0.068, body);
      solid(0.16, 0.698, v, 0.48, 0.05, 0.07, rim);
    }
  }

  function street(o, r, central) {
    const { x, z, w, h, d, yaw = 0, color, kind } = o;
    const ground = height(x, z),
      y = ground + o.y;
    if (kind === 'curb' || kind === 'tree' || kind === 'bronze' || kind === 'plinth' || kind === 'gate') return;
    if (kind === 'planter') {
      box(x, ground + h * 0.457, z, w, h * 0.914, d, 0xcec9bc, yaw, stone);
      box(x, ground + h * 0.91, z, w + 0.044, 0.089, d + 0.039, 0xe8e3d9, yaw, stone);
      box(x, ground + h + 0.012, z, w - 0.235, 0.044, d - 0.234, 0x574a3a, yaw);
      box(x, ground + 0.048, z, w + 0.018, 0.084, d + 0.015, 0x787970, yaw);
      planting(x, ground + h, z, w, d, r);
    } else if (kind === 'bench') {
      const s = x > 0 ? 1 : -1;
      for (const k of [-1, 1]) {
        box(x, ground + 0.215, z + k * d * 0.361, w * 0.824, 0.411, 0.087, 0x3b494e, yaw);
        box(x, ground + 0.045, z + k * d * 0.361, w * 0.91, 0.052, 0.144, 0x596268, yaw);
        box(
          x + s * 0.251,
          ground + 0.665,
          z + k * d * 0.361,
          0.054,
          0.574,
          0.062,
          0x37474a,
          yaw,
          metal,
          0,
          -s * 0.147,
        );
      }
      for (let i = 0; i < 5; i++) {
        box(x - 0.259 + i * 0.129, ground + 0.458, z, 0.117, 0.083, d, i % 2 ? 0xc08b5b : 0xb8794f, yaw, wood);
      }
      for (let i = 0; i < 3; i++)
        box(
          x + s * (0.279 + i * 0.023),
          ground + 0.59 + i * 0.132,
          z,
          0.072,
          0.115,
          d,
          0xd69c67,
          yaw,
          wood,
          0,
          -s * 0.15,
        );
    } else if (kind === 'lamp') {
      const side = o.side ?? (x > 0 ? -1 : 1);
      item(pole, metal, x, ground + h * 0.5, z, 0.149, h, 0.149, 0x3b4549);
      item(pole, metal, x, ground + 0.389, z, 0.271, 0.735, 0.271, 0x40494d);
      for (const k of [0.114, 0.63, 0.791, 4.923, 5.64])
        item(pole, metal, x, ground + k, z, k < 1 ? 0.287 : 0.176, 0.048, k < 1 ? 0.287 : 0.176, 0x858f90);
      box(
        x + side * 0.523 * cos(yaw),
        ground + h - 0.11,
        z - side * 0.523 * sin(yaw),
        1.18,
        0.113,
        0.147,
        0x394446,
        yaw,
      );
      box(
        x + side * 0.892 * cos(yaw),
        ground + h - 0.141,
        z - side * 0.892 * sin(yaw),
        0.746,
        0.118,
        0.351,
        0x30383b,
        yaw,
      );
      box(
        x + side * 0.888 * cos(yaw),
        ground + h - 0.205,
        z - side * 0.888 * sin(yaw),
        0.594,
        0.04,
        0.274,
        0xe6e6cd,
        yaw,
      );
      if (central && z > -249 && z < 201) {
        box(x + side * 0.655, ground + 5.556, z, 1.361, 0.048, 0.056, 0x606c6e);
        box(x + side * 0.655, ground + 2.834, z, 1.361, 0.044, 0.051, 0x606c6e);
        for (const face of [-1, 1])
          item(
            board,
            posters[side > 0 ? 1 : 0],
            x + side * 0.697,
            ground + 4.195,
            z + 0.011 * face,
            1.036,
            2.72,
            1,
            0xffffff,
            face === 1 ? 0 : PI,
          );
      }
    } else if (kind === 'wall') {
      box(x, y, z, w, h, d, color, yaw, stone);
      box(x, y + h * 0.5 + 0.092, z, w + 0.256, 0.219, d + 0.014, 0x494a4b, yaw);
      box(x, y + h * 0.5 + 0.248, z, w * 0.78, 0.119, d + 0.01, 0x34373a, yaw);
    } else box(x, y, z, w, h, d, color, yaw);
  }
  function commit() {
    for (const { g, m, data, tag } of buckets.values()) {
      const mesh = new T.InstancedMesh(g, m, data.length);
      for (let i = 0; i < data.length; i++) {
        mesh.setMatrixAt(i, data[i][0]);
        mesh.setColorAt(i, data[i][1]);
      }
      mesh.userData.semantic = tag;
      mesh.castShadow = !m.isMeshBasicMaterial && !(scene.cpu && (m === leaves[2] || m === leaves[3]));
      mesh.receiveShadow = !m.isMeshBasicMaterial;
      scene.add(mesh);
    }
  }
  return { select, shelter, street, tree, commit, sign, box, stone, metal, storefront, signal };
}

function architecture(scene, l, height, art, photo) {
  const batches = new Map(),
    materials = new Map();
  const { box, metal, stone } = art,
    central = l.central !== false;
  function material(id) {
    if (materials.has(id)) return materials.get(id);
    let m;
    if (id >= 0) {
      m = glazing(
        new T.MeshStandardMaterial({
          vertexColors: true,
          roughness: 0.54,
          metalness: 0.083,
          map: prepared('wall' + id, () => wallTexture(id)),
          side: T.DoubleSide,
        }),
        photo,
      );
    } else {
      m = new T.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.937,
        metalness: 0.01,
        map: id === -1 ? stone.map : null,
        side: T.DoubleSide,
      });
    }
    materials.set(id, m);
    return m;
  }
  function flush(id, b) {
    if (!b.p.length) return;
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(b.p, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(b.uv, 2));
    g.setAttribute('color', new T.Float32BufferAttribute(b.color, 3));
    g.setIndex(b.idx);
    g.computeVertexNormals();
    g.computeBoundingSphere();
    const mesh = new T.Mesh(g, material(id));
    mesh.userData.semantic = 'building';
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.name = id >= 0 ? 'Seoul · facade ' + id : 'Seoul · roofs and masonry';
    scene.add(mesh);
  }
  function buffer(id) {
    let b = batches.get(id);
    if (b && b.p.length > 132000) {
      flush(id, b);
      b = null;
    }
    if (!b) batches.set(id, (b = { p: [], uv: [], color: [], idx: [] }));
    return b;
  }
  const color = new T.Color();
  function face(id, x, z, a, d, y0, y1, u0, u1, v0, v1, tint, attenuation = 1) {
    if (y1 - y0 < 0.02) return;
    const b = buffer(id),
      j = b.p.length / 3;
    b.p.push(x, y0, z, a, y0, d, a, y1, d, x, y1, z);
    b.uv.push(u0, v0, u1, v0, u1, v1, u0, v1);
    const c = color.set(tint),
      k = attenuation;
    b.color.push(c.r * k, c.g * k, c.b * k, c.r * k, c.g * k, c.b * k, c.r, c.g, c.b, c.r, c.g, c.b);
    b.idx.push(j, j + 1, j + 2, j, j + 2, j + 3);
  }
  function roof(p, y, tint) {
    const b = buffer(-1),
      k = b.p.length / 3,
      indices = earcut(p.flat());
    const c = color.set(tint);
    for (const [x, z] of p) {
      b.p.push(x, y, z);
      b.uv.push(x / 8, z / 12);
      b.color.push(c.r, c.g, c.b);
    }
    for (let i = 0; i < indices.length; i += 3)
      b.idx.push(k + indices[i], k + indices[i + 2], k + indices[i + 1]);
    return indices;
  }
  for (const f of l.polygons) {
    if (f.kind !== 'building' || f.points?.length < 3) continue;
    const p = f.points,
      h = max(0.2, f.top),
      label = f.label || '';
    let signed = 0;
    for (let j = 0; j < p.length; j++)
      signed += p[j][0] * p[(j + 1) % p.length][1] - p[j][1] * p[(j + 1) % p.length][0];
    let lo = Infinity,
      hi = -Infinity,
      xmin = Infinity,
      xmax = -Infinity,
      zmin = Infinity,
      zmax = -Infinity,
      sumX = 0,
      sumZ = 0;
    for (const [x, z] of p) {
      xmin = min(xmin, x);
      xmax = max(xmax, x);
      zmin = min(zmin, z);
      zmax = max(zmax, z);
      const y = height(x, z);
      lo = min(lo, y);
      hi = max(hi, y);
      sumX += x;
      sumZ += z;
    }
    const X = sumX / p.length,
      Z = sumZ / p.length,
      hw = xmax - xmin,
      hd = zmax - zmin;
    const H = height(X, Z),
      top = hi + h,
      low = lo - 0.52,
      bottom = min(top - 0.21, max(H + 0.12, min(hi, H + 0.47)));
    const distance = hypot(X - (l.center?.x || 0), Z - (l.center?.z || 0)),
      near = distance < 235;
    const historic = central && Z < -385 && abs(X) < 204 && h < 12.2;
    const hall = central && /세종문화회관.*대극장/.test(label);
    const apt = /아파트|주공|맨션|빌라|주택/.test(label) || f.type === 'apartments' || f.t === 'apartments';
    const publicBldg = /대사관|정부서울청사|박물관|세종문화회관|도서관/.test(label);
    const tower = central && label.includes('정부서울청사');
    const plazaOffice = central && label.includes('KT광화문빌딩 West');
    const insurance = central && label.includes('교보생명빌딩');
    const museum = central && label.includes('대한민국역사박물관');
    const embassy = central && label.includes('주한미국대사관');
    // Stable per-footprint choices survive tile changes and loading order.
    const featureHash =
      Math.imul(round(X * 11), 99449) ^ Math.imul(round(Z * 7), 7919) ^ Math.imul(round(h * 7), 907);
    const seed = Math.abs(Math.imul(featureHash ^ (featureHash >>> 16), 0x1b873593));
    const choices =
      h < 11 ? [3, 3, 4, 0, 5, 7] : h < 22 ? [0, 3, 6, 7, 8, 2, 5, 4] : [1, 2, 7, 6, 0, 8, 1, 6, 7, 2];
    const style = insurance
      ? 6
      : embassy
        ? 8
        : historic
          ? -1
          : hall
            ? 5
            : apt
              ? 4
              : tower || plazaOffice
                ? 1
                : museum
                  ? 2
                  : publicBldg
                    ? 0
                    : choices[(seed >>> 8) % choices.length];
    const tall = h >= 7.1 && !historic,
      opening = tall && near && !plazaOffice && !insurance && !publicBldg && hw > 7 && hd > 7;
    const lobby = min(top, bottom + (opening ? min(h * 0.39, 4.14) : 0));
    const floors = max(1, round((top - lobby) / (apt ? 3.1 : 3.68)));
    const neutral = [0xf8f4ed, 0xc7d9e4, 0xf9e6cf, 0xb6bbc0, 0xedf4ff, 0xd3c2a8, 0xe1e5dc];
    const baseColor = historic ? 0xb7482c : h < 4.2 ? 0xbab4a2 : neutral[(seed >>> 12) % neutral.length];
    const tint = plazaOffice
      ? 0xf7ffff
      : insurance
        ? 0xe4efff
        : tower
          ? 0x74808d
          : museum
            ? 0xf9fcff
            : style === 1
              ? [0xedffff, 0xe4f0fb, 0xfefdfb][seed % 3]
              : baseColor;
    for (let i = 0; i < p.length; i++) {
      const [x, z] = p[i],
        [a, d] = p[(i + 1) % p.length],
        length = hypot(a - x, d - z);
      if (length < 0.025) continue;
      // The recessed theatre entrance supplies its own back wall.
      if (hall && length > 65 && min(x, a) > -54) continue;
      const amount = max(1, round(length / (fronts[style]?.[6] || 2.09))) / WIDTH_IN_BAYS;
      const u = ((seed + 3 * i) % WIDTH_IN_BAYS) / WIDTH_IN_BAYS,
        wallIndex = h < 3.55 ? -1 : style;
      face(-1, x, z, a, d, low, bottom, u, u + length / 3, 0, (bottom - low) / 3, 0x9b9a91, 0.7);
      if (opening) face(5, x, z, a, d, bottom, lobby, u, u + amount, 0, 1 / HEIGHT_IN_FLOORS, 0xf8f6f1, 0.98);
      // Only dress sufficiently wide street-facing fronts. No POIs are emitted.
      if (
        opening &&
        !apt &&
        length > 5.6 &&
        lobby - bottom > 2.54 &&
        distance < 162 &&
        !/경찰|관공서|구청|학교|의원|병원|문화재|교회|성당|도서관|센터|우체국|역사/.test(label)
      ) {
        const side = signed > 0 ? 1 : -1,
          ox = ((d - z) / length) * side,
          oz = (-(a - x) / length) * side;
        const cx = (x + a) * 0.5,
          cz = (z + d) * 0.5;
        const outward = ox * (cx - X) + oz * (cz - Z);
        if (outward > 0) {
          const code = Math.abs(Math.imul(round(cx * 11), 7347) ^ Math.imul(round(cz * 7), 18101));
          const n = max(1, min(6, round(length / 9.7)));
          const span = (length - 0.376) / n;
          if (length < 54 || n >= 3)
            for (let j = 0; j < n; j++) {
              if (n > 2 && (j + code) % 4 === 2) {
                const t = (j + 0.5) / n;
                const X = x + (a - x) * t,
                  Z = z + (d - z) * t,
                  yaw = Math.atan2(ox, oz);
                const w = min(span - 0.32, 8.6),
                  ht = lobby - bottom;
                for (const side of [-1, 1]) {
                  const xx = X + oz * side * w * 0.445,
                    zz = Z - ox * side * w * 0.445;
                  box(
                    xx + ox * 0.22,
                    bottom + ht * 0.48,
                    zz + oz * 0.22,
                    0.69,
                    ht * 0.96,
                    0.58,
                    0xc0bbb0,
                    yaw,
                    stone,
                  );
                }
                box(X + ox * 0.41, lobby - 0.43, Z + oz * 0.41, w, 0.79, 0.56, 0x263337, yaw);
                continue;
              }
              const t = (j + 0.5) / n;
              art.storefront(
                x + (a - x) * t,
                z + (d - z) * t,
                bottom,
                min(12.8, span - 0.233),
                lobby - bottom - 0.091,
                Math.atan2(ox, oz),
                (code + j * 3) % categories.length,
              );
            }
        }
      }
      // Only the lowest courses reflect trees and the street. Above that
      // repeat the sky-facing panel region with an offset seam on a mullion.
      if (wallIndex >= 0 && floors > HEIGHT_IN_FLOORS) {
        let k = 0;
        while (k < floors) {
          const rows = min(floors - k, k === 0 ? HEIGHT_IN_FLOORS : 4);
          const start = k === 0 ? 0 : 0.5;
          const off = u + ((k * 2) % WIDTH_IN_BAYS) / WIDTH_IN_BAYS;
          face(
            wallIndex,
            x,
            z,
            a,
            d,
            lobby + ((top - lobby) * k) / floors,
            lobby + ((top - lobby) * (k + rows)) / floors,
            off,
            off + amount,
            start,
            start + rows / HEIGHT_IN_FLOORS,
            tint,
            k ? 0.944 + 0.095 * (k / floors) : 0.726,
          );
          k += rows;
        }
      } else {
        face(wallIndex, x, z, a, d, lobby, top, u, u + amount, 0, floors / HEIGHT_IN_FLOORS, tint, 0.97);
      }
      if (historic || tower || (near && length > 6.1 && h >= 6)) {
        const yaw = -Math.atan2(d - z, a - x),
          cx = (x + a) / 2,
          cz = (z + d) / 2;
        box(
          cx,
          top + 0.001,
          cz,
          length + 0.06,
          historic ? 0.331 : 0.296,
          historic ? 0.655 : 0.243,
          historic ? 0x404a54 : 0xbec0b8,
          yaw,
        );
        if (opening) box(cx, lobby + 0.024, cz, length + 0.011, 0.223, 0.44, 0x5b6569, yaw);
        if (tower && length > 9) {
          const n = max(2, round(length / 3.79));
          for (let a1 = 0; a1 <= n; a1++) {
            const t = a1 / n,
              bx = x + t * (a - x),
              bz = z + t * (d - z);
            box(bx, (lobby + top) / 2, bz, 0.996, top - lobby, 1.16, 0xb8b3ab, yaw, stone);
            box(bx, top - 0.921, bz, 1.211, 1.842, 1.332, 0xc4bfb1, yaw);
          }
          box(cx, top - 0.731, cz, length, 0.33, 1.04, 0xc4bfb4, yaw);
        } else if (museum || embassy) {
          for (let j = 1; j <= floors; j++) {
            const Y = lobby + ((top - lobby) * j) / floors;
            box(cx, Y - 0.128, cz, length + 0.141, 0.228, 0.313, 0xc7c6bb, yaw);
          }
          if (museum && length > 18) {
            box(cx, top - 0.932, cz, length + 0.018, 1.31, 0.41, 0xbcc5ca, yaw);
          }
        } else if (distance < 193 && !insurance && !hall && length > 7.1 && style >= 0 && h > 8.5) {
          const steel = plazaOffice ? 0xb2b6b2 : fronts[style][7];
          if (plazaOffice && length > 16) {
            // A dark reveal and an aluminium lip behind the two LED walls.
            for (let j = 1; j <= floors; j++) {
              const Y = lobby + ((top - lobby) * j) / floors;
              box(cx, Y - 0.369, cz, length + 0.04, 0.708, 0.14, 0x617580, yaw);
              box(cx, Y - 0.066, cz, length + 0.05, 0.135, 0.47, steel, yaw);
              if (j % 3 === 0) box(cx, Y - 0.96, cz, length + 0.12, 0.185, 0.68, 0xdbe0dd, yaw);
            }
          }
          const bays = round(amount * WIDTH_IN_BAYS);
          // Projected fins and sloping shadows belong to the same module as
          // the raster detail so their edges remain registered at every LOD.
          const spacing = plazaOffice ? 3 : style === 7 ? 1 : style === 1 ? 4 : 2;
          const rib = plazaOffice
            ? 0.163
            : style === 0
              ? 0.428
              : style === 7
                ? 0.32
                : style === 6
                  ? 0.186
                  : 0.117;
          if (![3, 4, 8].includes(style)) {
            for (let j = 0; j <= bays; j += max(spacing, Math.ceil(bays / 28))) {
              const t = j / bays;
              box(
                x + (a - x) * t,
                (lobby + top) / 2,
                z + (d - z) * t,
                rib,
                top - lobby,
                style === 7 ? 0.66 : 0.32,
                steel,
                yaw,
                style === 0 || style === 7 ? stone : metal,
              );
            }
          }
          if ([2, 4, 6, 8].includes(style)) {
            for (let j = 1; j <= floors; j += max(1, Math.ceil(floors / 26))) {
              const Y = lobby + ((top - lobby) * j) / floors;
              const band = style === 8 ? 0.432 : style === 4 ? 0.312 : 0.156;
              box(cx, Y - band * 0.5, cz, length + 0.044, band, style === 4 ? 0.616 : 0.384, steel, yaw);
              if (distance < 92) box(cx, Y - band - 0.045, cz, length + 0.013, 0.09, 0.277, 0x39444a, yaw);
            }
          }
          box(cx, top - 0.258, cz, length + 0.049, 0.116, 0.283, 0x343c3c, yaw);
          if (h > 25 && style !== 4 && style !== 3) {
            // Shadowed mechanical louvres and parapet at the upper storey.
            const crown = seed % 3 === 1 ? 1.17 : 0.723;
            box(cx, top - 0.31 - crown * 0.5, cz, length + 0.035, crown, 0.402, 0x36434a, yaw);
            for (let j = 0; j < 4; j++)
              box(cx, top - 0.31 - (crown * (j + 0.5)) / 4, cz, length + 0.051, 0.061, 0.467, steel, yaw);
          }
          if (opening) {
            box(cx, lobby + 0.179, cz, length + 0.055, 0.155, 0.789, steel, yaw);
            box(cx, lobby - 0.112, cz, length, 0.079, 0.468, 0x2b3134, yaw);
          }
        }
        if (historic && length > 2.1) {
          const n = max(2, round(length / 2.65));
          box(cx, top - 0.596, cz, length + 0.211, 0.223, 0.417, 0x426657, yaw);
          for (let j = 0; j <= n; j++) {
            const t = j / n;
            box(
              x + (a - x) * t,
              (bottom + top) / 2,
              z + (d - z) * t,
              0.188,
              top - bottom,
              0.231,
              0x7f3127,
              yaw,
            );
          }
        }
      }
    }
    if (plazaOffice) westTower(scene, art, bottom, top, prepared);
    if (insurance) graniteTower(art, bottom, top);
    const indices = roof(p, top, historic ? 0x424952 : 0xbac0ba);
    if (tall && near && min(hw, hd) > 11) {
      let center = null,
        area = 0;
      for (let i = 0; i < indices.length; i += 3) {
        const [ax, az] = p[indices[i]],
          [bx, bz] = p[indices[i + 1]],
          [cx, cz] = p[indices[i + 2]];
        const s = abs((bx - ax) * (cz - az) - (bz - az) * (cx - ax));
        if (s > area) {
          area = s;
          center = [(ax + bx + cx) / 3, (az + bz + cz) / 3];
        }
      }
      if (center && area > 49) {
        const [x, z] = center,
          size = min(6, Math.sqrt(area) * 0.176);
        box(x, top + 0.79, z, size, 1.58, size * 0.821, 0x9ea9a7);
        box(x, top + 1.59, z, size + 0.143, 0.096, size * 0.821 + 0.116, 0xe2dfd5);
        for (let i = 0; i < 4; i++)
          box(x, top + 0.439 + i * 0.183, z + size * 0.413, size * 0.71, 0.102, 0.132, 0x475157);
        if (size > 2.4) box(x + size * 0.253, top + 2.68, z, 0.093, 2.17, 0.081, 0x859698);
      }
    }
    if (hall) theatre(art, height(-51, -14.45), prepared);
  }
  for (const [id, b] of batches) flush(id, b);
}

// Decorative infill: only place objects where the local map leaves open strips
// outside mapped footways, road decks, water and building footprints. Nothing
// here is inserted into the collision world or advertised as surveyed street data.
function streetscape(l, art, height, scene) {
  const X = l.center?.x || 0,
    Z = l.center?.z || 0;
  const random = rng(91103),
    cells = new Map(),
    occupied = [];
  const key = (x, z) => x * 100000 + z;
  const meter = 16;
  const distance = (o) => hypot(o.x - X, o.z - Z);
  const report = (scene.userData.streetDecor = { trees: 0, lights: 0, signals: 0, shelters: 0 });
  for (const p of l.polygons) {
    if (!['road', 'building', 'water', 'footway', 'plaza'].includes(p.kind)) continue;
    let x0 = Infinity,
      x1 = -Infinity,
      z0 = Infinity,
      z1 = -Infinity;
    for (const [x, z] of p.points) {
      x0 = min(x0, x);
      x1 = max(x1, x);
      z0 = min(z0, z);
      z1 = max(z1, z);
    }
    if (x0 > X + 290 || x1 < X - 290 || z0 > Z + 290 || z1 < Z - 290) continue;
    const a = max(x0 - 1.2, X - 300),
      b = min(x1 + 1.2, X + 300),
      c = max(z0 - 1.2, Z - 300),
      d = min(z1 + 1.2, Z + 300);
    for (let i = floor(a / meter); i <= floor(b / meter); i++)
      for (let j = floor(c / meter); j <= floor(d / meter); j++) {
        let q = cells.get(key(i, j));
        if (!q) cells.set(key(i, j), (q = []));
        q.push(p);
      }
  }
  function touches(x, z, p, margin) {
    const v = p.points;
    let interior = false;
    for (let i = 0, j = v.length - 1; i < v.length; j = i++) {
      const [a, b] = v[j],
        [c, d] = v[i],
        dx = c - a,
        dz = d - b;
      if (b > z !== d > z && x < ((z - b) * dx) / dz + a) interior = !interior;
      const t = min(1, max(0, ((x - a) * dx + (z - b) * dz) / (dx * dx + dz * dz || 1)));
      if ((a + dx * t - x) ** 2 + (b + dz * t - z) ** 2 < margin * margin) return true;
    }
    return interior;
  }
  function free(x, z, spacing, isSignal = false) {
    if ((x - X) ** 2 + (z - Z) ** 2 < 36) return false;
    for (const [a, b, r] of occupied) if ((a - x) ** 2 + (b - z) ** 2 < max(spacing, r) ** 2) return false;
    const local = cells.get(key(floor(x / meter), floor(z / meter))) || [];
    for (const p of local) {
      const clearance = p.crossing ? 0.552 : p.kind === 'building' ? 0.79 : isSignal ? 0.173 : 0.475;
      if (touches(x, z, p, clearance)) return false;
    }
    return true;
  }
  for (const [x, z] of l.trees || []) if (hypot(x - X, z - Z) < 290) occupied.push([x, z, 2.48]);
  for (const o of l.boxes || [])
    if (o.kind === 'lamp' || o.kind === 'bench' || o.kind === 'planter') occupied.push([o.x, o.z, 1.36]);
  // A horizontal signal faces approaching vehicles. The unit is fixed scenery,
  // not a traffic instruction and has no effect on driving or path planning.
  const crossings = (l.crossings || [])
    .filter((o) => o.d > 4.8 && !o.bridge && distance(o) < 232)
    .sort((a, b) => distance(a) - distance(b));
  for (const o of crossings) {
    if (report.signals >= 16) break;
    if (l.central && o.source === 'osm-extended') {
      // Matched to the two modeled curb strips bordering the plaza.
      for (const [x, z, angle] of [
        [14.82, -18.38, PI],
        [42.75, -11.82, 0],
      ]) {
        art.signal(x, z, angle, -1, 6.7, true);
        report.signals++;
        occupied.push([x, z, 3.7]);
      }
      continue;
    }
    const s = sin(o.yaw),
      c = cos(o.yaw);
    for (const k of [-1, 1]) {
      if (report.signals >= 16) break;
      let placed = false;
      for (const extra of [0.51, 1.094, 1.85, 2.69, 3.53]) {
        if (placed) break;
        for (const shift of [1, 1.63, -1, -1.73]) {
          const a = (o.d * 0.5 + extra) * k,
            b = shift * (o.w * 0.5 + 0.62) * k;
          const x = o.x + a * s + b * c,
            z = o.z + a * c - b * s;
          if (!free(x, z, 3.41, true)) continue;
          const normalAngle = o.yaw + (k === 1 ? -PI / 2 : PI / 2);
          art.signal(x, z, normalAngle, -1, min(6.8, max(3.8, o.d * 0.275 + extra)));
          report.signals++;
          occupied.push([x, z, 3.7]);
          placed = true;
          break;
        }
      }
    }
  }
  if (l.central) {
    // Keep the red cycle track, pedestrian strip and vehicle carriageway clear.
    // Surveyed alignments can vary with the dataset. Recheck the complete
    // pavilion including its overhang and omit it if a candidate is occupied.
    for (const base of [-46, 157]) {
      let placed = false;
      for (const shift of [0, -2, 2, -5, 5]) {
        if (placed) break;
        const z = base + shift;
        for (const offset of [46.97, 47.31, 47.74, 48.14, 48.57, 49.23, 49.67]) {
          const x = offset + 0.016 * z;
          let ok = true;
          for (const u of [-0.89, 0, 0.89])
            for (let v = -3; v <= 3; v += 0.5) {
              const px = x + u + v * 0.016,
                pz = z + v - u * 0.016;
              if (!free(px, pz, 1.5, true) || abs(height(px, pz) - height(x, z)) > 0.128) ok = false;
            }
          if (!ok) continue;
          art.shelter(x, z);
          occupied.push([x, z, 3.9]);
          report.shelters++;
          placed = true;
          break;
        }
      }
    }
    return;
  }
  const roads = (l.motorways || [])
    .filter(
      (o) =>
        o.d >= 9 &&
        !o.bridge &&
        o.w > 3.26 &&
        !/^(motorway|steps|path|service|trunk)$/.test(o.style) &&
        distance(o) < 260,
    )
    .sort((a, b) => distance(a) - distance(b) || b.w - a.w);
  for (const o of roads) {
    if (report.trees >= 65) break;
    const s = sin(o.yaw),
      c = cos(o.yaw),
      n = max(1, round(o.d / 13.5));
    for (let j = 0; j < n; j++)
      for (const k of [-1, 1]) {
        if (report.trees >= 65) break;
        const b = ((j + 0.5) / n - 0.5) * o.d;
        const lamp = (j + (k === 1 ? 1 : 3) + floor(abs(o.x + o.z))) % 4 === 0 && report.lights < 18;
        for (const extra of [0.92, 1.412, 2.93, 3.53, 4.447]) {
          const a = (o.w * 0.5 + extra) * k,
            x = o.x + a * c + b * s,
            z = o.z - a * s + b * c;
          if (hypot(x - X, z - Z) > 247 || !free(x, z, lamp ? 4.41 : 7.2)) continue;
          const y = height(x, z);
          if (
            Math.abs(height(x + 0.6, z) - height(x - 0.6, z)) > 0.416 ||
            Math.abs(height(x, z + 0.6) - height(x, z - 0.6)) > 0.416
          )
            continue;
          if (lamp) {
            art.street(
              { kind: 'lamp', x, z, y: 3.73, h: 7.46, w: 0.14, d: 0.14, yaw: o.yaw, side: -k },
              random,
              false,
            );
            report.lights++;
          } else {
            const scale = 0.91 + random() * 0.286;
            art.tree(x, z, scale, random, hypot(x - X, z - Z) < 64);
            art.box(x, y + 0.038, z, 0.868, 0.075, 0.88, 0x3e4842, o.yaw);
            art.box(x, y + 0.081, z, 0.681, 0.026, 0.684, 0x564c40, o.yaw);
            report.trees++;
          }
          occupied.push([x, z, lamp ? 3.48 : 6.82]);
          break;
        }
      }
  }
}

// Salt-and-pepper granite, with iron flecks, mica and off-white mineral veins.
// Coordinates are local metres so the courses of stone share a consistent grain.
function mineralTexture() {
  const r = rng(12881);
  return texture(
    512,
    512,
    (c, w, h) => {
      const img = c.createImageData(w, h),
        p = img.data;
      for (let j = 0, i = 0; j < h; j++) {
        const v = (TAU * j) / h;
        for (let k = 0; k < w; k++, i += 4) {
          const u = (TAU * k) / w;
          const streak = sin(u * 7 + sin(v * 3) + sin(4 * u - v * 3)) + sin(v * 5 + u + sin(u * 7 - v));
          const warm = 4.5 * sin(3 * u - v * 4);
          const value = 223 + 6.35 * streak + 24 * (r() + r() - 1) - (r() > 0.957 ? 28 : 0);
          p[i] = value + warm + 1;
          p[i + 1] = value;
          p[i + 2] = value - warm + 5;
          p[i + 3] = 255;
        }
      }
      c.putImageData(img, 0, 0);
      for (let i = 0; i < 2000; i++) {
        c.fillStyle = i % 4 ? '#51473c3a' : '#fffef2a8';
        c.fillRect(r() * w, r() * h, 1 + r() * 2.31, 0.45 + r() * 1.64);
      }
    },
    true,
  );
}
function publicArt(scene, height) {
  const group = landmarks(),
    bronzeGrain = prepared('grain', () => finishTexture(3)),
    granite = prepared('granite', () => mineralTexture());
  for (const m of group.children) {
    m.position.y += height(m.position.x, m.position.z);
    const bronze = /금동/.test(m.name);
    if (!bronze && !/기단|석축/.test(m.name)) continue;
    const grain = bronze ? bronzeGrain : granite;
    const g = (m.geometry = m.geometry.clone()),
      position = g.attributes.position,
      normal = g.attributes.normal;
    const uv = new Float32Array(position.count * 2);
    for (let i = 0; i < position.count; i++) {
      const across = abs(normal.getX(i)) > 0.724,
        level = abs(normal.getY(i)) > 0.714;
      uv[i * 2] = (across ? position.getZ(i) : position.getX(i)) / 2.81;
      uv[i * 2 + 1] = (level ? position.getZ(i) : position.getY(i)) / 2.81;
    }
    g.setAttribute('uv', new T.BufferAttribute(uv, 2));
    const mat = (m.material = m.material.clone());
    mat.map = grain;
    mat.bumpMap = grain;
    mat.bumpScale = bronze ? 0.007 : 0.016;
    if (bronze) {
      // Directional highlights and subtle bronze oxidation in garment creases.
      const c = g.attributes.color;
      for (let i = 0; i < c.count; i++) {
        const y = position.getY(i),
          Y = normal.getY(i),
          X = normal.getX(i);
        const oxide = 0.5 + 0.5 * sin(6.82 * y + sin(position.getX(i) * 4.11 + 5 * position.getZ(i)));
        const relief = max(0, 0.53 * X + 0.41 * Y + 0.745 * normal.getZ(i)) ** 14;
        const light =
          (0.707 + 0.395 * Y + 0.174 * X + 0.076 * oxide + 0.59 * relief) *
          (0.61 + 0.39 * min(1, max(0, y) * 2.4));
        c.setXYZ(
          i,
          c.getX(i) * light * (1 - 0.102 * oxide),
          c.getY(i) * light * (0.98 + 0.12 * oxide),
          c.getZ(i) * light * (1.27 + 0.21 * oxide),
        );
      }
      c.needsUpdate = true;
      mat.metalness = 0.312;
      mat.roughness = 0.408;
    } else {
      const v = g.attributes.color;
      for (let i = 0; i < v.count; i++) {
        const level = position.getY(i);
        const contact = 0.56 + 0.44 * min(1, max(0, level) * 1.45);
        const exposure = (normal.getY(i) < -0.45 ? 0.66 : 1.0) * contact;
        v.setXYZ(i, v.getX(i) * exposure, v.getY(i) * exposure * 1.035, v.getZ(i) * exposure * 1.148);
      }
      v.needsUpdate = true;
      mat.color.multiplyScalar(1.236);
      mat.roughness = 0.782;
    }
    mat.needsUpdate = true;
  }
  scene.add(group);
}

/** Add buildings, trees and urban furnishings. The caller owns DEM ground, roads,
 * pavement, markings, pedestrian crossings, mountains, lights and fog. */
export function terrain(scene, l) {
  if (l.name === 'factory') return originalTerrain(scene, l);
  const height = typeof l.height === 'function' ? (x, z) => l.height(x, z) : () => 0;
  const central = l.central !== false;
  const r = rng(82048);
  let photo = scene.skyPhoto || null;
  if (photo && !photo.isTexture) photo = new T.CanvasTexture(photo);
  if (photo) {
    photo.colorSpace = T.SRGBColorSpace;
    photo.wrapS = T.RepeatWrapping;
    photo.wrapT = T.ClampToEdgeWrapping;
    photo.needsUpdate = true;
  }
  if (!scene.cpu) sky(scene, photo);
  if (central) publicArt(scene, height);
  const art = furniture(scene, height);
  art.select('building');
  architecture(scene, l, height, art, photo);
  art.select('fixture');
  for (const o of l.boxes || []) art.street(o, r, central);
  for (const [x, z, s = 1] of l.trees || [])
    art.tree(x, z, s, r, hypot(x - (l.center?.x || 0), z - (l.center?.z || 0)) < 149);
  streetscape(l, art, height, scene);
  if (l.center && scene.nav && height(l.center.x, l.center.z) > 80) {
    const woodland = rng(2345);
    let planted = 0;
    const { x: X, z: Z } = l.center;
    for (let k = 0; k < 800 && planted < 230; k++) {
      const a = woodland() * TAU,
        d = 10 + woodland() ** 1.35 * 220;
      const x = X + d * cos(a),
        z = Z + d * sin(a);
      if (height(x, z) < 78 || !['ground', 'park'].includes(scene.nav.surface({ x, z }))) continue;
      const n = scene.nav.idx({ x, z });
      if (scene.nav.base[n]) continue;
      if ([n + 3, n - 3, n + scene.nav.w * 3, n - scene.nav.w * 3].some((i) => scene.nav.surfaces[i] > 1))
        continue;
      art.tree(x, z, 0.82 + woodland() * 0.91, woodland, d < 39);
      planted++;
    }
  }
  art.commit();
}
