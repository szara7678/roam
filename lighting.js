import * as T from 'three';
import { photos } from './ground.js';

// A world-locked approximation of sky visibility on the lower storeys.
// The grid is separate from collision and camera buffers. Red encodes lost
// sky, green stores streetlamp irradiance, BA store terrain height in 2 cm units.
// Both renderers bilinearly reconstruct the same channels in world metres.
export function streetLightField(nav, layout) {
  const { w, h, k } = nav;
  const [x0, z0] = layout.bounds;
  const width = Math.ceil(w / 2),
    height = Math.ceil(h / 2),
    size = k * 2;
  const raw = new Uint8Array(w * h);
  for (const poly of layout.polygons) {
    if (poly.kind === 'building') nav.paint(poly.points, raw, Math.min(255, 82 + 8 * poly.top));
  }
  const data = new Uint8Array(width * height * 4);
  const field = new Float32Array(width * height);
  const swap = new Float32Array(field.length);
  for (let j = 0; j < height; j++) {
    for (let i = 0; i < width; i++) {
      const index = j * width + i,
        at = index * 4;
      const z = Math.max(
        0,
        Math.min(65535, Math.round((layout.height(x0 + size * i, z0 + size * j) + 128) * 50)),
      );
      field[index] = raw[2 * j * w + 2 * i];
      data[at + 2] = z & 255;
      data[at + 3] = z >> 8;
    }
  }
  // Two separable moving averages. Keep a sharper band where the wall
  // meets the pavement, then add the wider penumbra from the surrounding block.
  function smooth(radius, gain) {
    const factor = 1 / (2 * radius + 1);
    for (let j = 0; j < height; j++) {
      const base = j * width;
      let sum = 0;
      for (let i = 0; i < radius; i++) sum += field[base + i];
      for (let i = 0; i < width; i++) {
        if (i + radius < width) sum += field[base + i + radius];
        if (i > radius) sum -= field[base + i - radius - 1];
        swap[base + i] = sum * factor;
      }
    }
    for (let i = 0; i < width; i++) {
      let sum = 0;
      for (let j = 0; j < radius; j++) sum += swap[j * width + i];
      for (let j = 0; j < height; j++) {
        if (j + radius < height) sum += swap[(j + radius) * width + i];
        if (j > radius) sum -= swap[(j - radius - 1) * width + i];
        const index = j * width + i;
        field[index] = sum * factor;
        data[index * 4] = Math.min(255, data[index * 4] + field[index] * gain);
      }
    }
  }
  smooth(2, 0.63);
  smooth(9, 0.68);
  function paint(x, z, radius, strength, channel) {
    const px = (x - x0) / size,
      pz = (z - z0) / size,
      range = radius / size;
    for (let j = Math.max(0, Math.ceil(pz - range)); j <= Math.min(height - 1, pz + range); j++) {
      for (let i = Math.max(0, Math.ceil(px - range)); i <= Math.min(width - 1, px + range); i++) {
        const d = ((i - px) ** 2 + (j - pz) ** 2) / (range * range);
        if (d >= 1) continue;
        const at = 4 * (j * width + i) + channel;
        const intensity = (strength * (1 - d) ** 2) / (1 + 1.8 * d);
        data[at] = Math.min(255, data[at] + intensity * (1 - data[at] / 255));
      }
    }
  }
  // Around each crown, lost skylight has a broad falloff while contact
  // at the root is narrow. The aligned shop and plaza conditions use the
  // same metric field in the pinhole sensor and display renderer.
  for (const [x, z, r] of layout.trees) {
    const boulevard = layout.central && x < -9 && x > -41 && Math.abs(z) < 274;
    paint(x, z, (boulevard ? 8.8 : 6.7) * r, 202, 0);
    paint(x, z, 1.65 * r, 188, 0);
  }
  for (const o of layout.boxes) {
    if (o.kind === 'planter' || o.kind === 'bench') {
      const step = Math.max(0.6, Math.min(1.75, o.w));
      for (let d = step * 0.5 - o.d * 0.5; d < o.d * 0.5; d += step)
        paint(o.x + d * Math.sin(o.yaw), o.z + d * Math.cos(o.yaw), o.w * 0.91 + 0.63, 129, 0);
    }
  }
  for (const o of layout.boxes)
    if (o.kind === 'lamp') {
      const side = o.side ?? (o.x > 0 ? -1 : 1);
      paint(o.x + side * 0.888 * Math.cos(o.yaw), o.z - side * 0.888 * Math.sin(o.yaw), o.h * 1.43, 255, 1);
    }
  const texture = new T.DataTexture(data, width, height);
  texture.magFilter = texture.minFilter = T.LinearFilter;
  texture.needsUpdate = true;
  return { texture, origin: new T.Vector2(x0, z0), size };
}

export const climates = [
  {
    id: 'day',
    label: '맑은 낮',
    texture: 'sky',
    haze: 0xc9d7e3,
    fog: 0.00255,
    sun: 0xffefda,
    sky: 0xbfd8ff,
    bounce: 0xe7cfb5,
    hemi: 1.37,
    key: 4.17,
    env: 0.41,
    dir: [-49, 73, 49],
  },
  {
    id: 'sunset',
    label: '해질녘',
    texture: 'sunset',
    haze: 0xedad9a,
    fog: 0.0025,
    sun: 0xffbb7d,
    sky: 0xb3c3f4,
    bounce: 0xe3af89,
    hemi: 1.31,
    key: 5.84,
    env: 0.37,
    dir: [-80, 36, -106],
  },
  {
    id: 'wet',
    label: '비 온 뒤',
    texture: 'cloudy',
    haze: 0xc3d1df,
    fog: 0.00355,
    sun: 0xe4f3ff,
    sky: 0xe3f1ff,
    bounce: 0xbcc9da,
    hemi: 2.15,
    key: 0.52,
    env: 0.58,
    dir: [35, 76, 53],
  },
];
export function setLighting(view, index) {
  const { scene, sun, hemi } = view;
  if (!scene.skyPhoto) {
    scene.weatherName = 'interior';
    return;
  }
  const cfg = climates[index];
  view.light = index;
  scene.weather = index;
  scene.weatherName = cfg.id;
  const img = photos[cfg.texture].image;
  scene.skyPhoto.image = img;
  scene.skyPhoto.needsUpdate = true;
  scene.background.setHex(cfg.haze);
  scene.fog.color.setHex(cfg.haze);
  scene.fog.density = cfg.fog;
  sun.color.setHex(cfg.sun);
  sun.intensity = cfg.key;
  hemi.color.setHex(cfg.sky);
  hemi.groundColor.setHex(cfg.bounce);
  hemi.intensity = cfg.hemi;
  if (scene.cpu) return;
  if (scene.environment) scene.environment.dispose();
  const tex = new T.CanvasTexture(img);
  tex.colorSpace = T.SRGBColorSpace;
  tex.mapping = T.EquirectangularReflectionMapping;
  scene.environment = tex;
  scene.environmentIntensity = cfg.env;
  scene.environmentRotation.y = -Math.PI / 2;
  const wet = index === 2;
  scene.traverse((o) => {
    if (!o.material) return;
    const mat = o.material;
    if (mat.userData.wettable) {
      mat.roughness = wet ? 0.29 : 0.89;
      mat.envMapIntensity = wet ? 1.52 : 1;
      if (mat.userData.rain) mat.userData.rain.value = +wet;
    }
  });
}
// Logarithmic camera-space Z. Reconstruct a local surface and probe for
// ambient occluders on two rings. Radii are bounded in both metres and pixels.
export class GradePass {
  constructor(renderer) {
    this.gl = renderer;
    this.target = new T.WebGLRenderTarget(2, 2, {
      depthTexture: new T.DepthTexture(2, 2, T.UnsignedIntType),
      samples: Math.min(2, renderer.capabilities.maxSamples),
      type: renderer.extensions.has('EXT_color_buffer_float') ? T.HalfFloatType : T.UnsignedByteType,
    });
    this.camera = new T.OrthographicCamera(-1, 1, 1, -1, 0, 2);
    this.stage = new T.Scene();
    this.uniforms = {
      raw: { value: this.target.texture },
      lightField: { value: null },
      fieldRect: { value: new T.Vector4() },
      zBuffer: { value: this.target.depthTexture },
      pixel: { value: new T.Vector2() },
      eyeToWorld: { value: new T.Matrix3() },
      eyePosition: { value: new T.Vector3() },
      sunVector: { value: new T.Vector3() },
      frustum: { value: new T.Vector2() },
      logFar: { value: 0 },
      mode: { value: 0 },
      plinth: { value: -10000 },
    };
    const shader = new T.ShaderMaterial({
      uniforms: this.uniforms,
      depthWrite: false,
      depthTest: false,
      vertexShader: `varying vec2 vP;
      void main(){vP=uv;gl_Position=vec4(position.xy,0.,1.);}`,
      fragmentShader: `
      uniform sampler2D raw,zBuffer,lightField;
      uniform vec4 fieldRect;
      uniform vec2 pixel, frustum;
      uniform mat3 eyeToWorld;
      uniform vec3 eyePosition,sunVector;
      uniform float logFar,mode,plinth;
      varying vec2 vP;
      float invZ(vec2 p){return 1./max(.06,exp2(logFar*texture2D(zBuffer,p).r)-1.);}
      float neighbour(vec2 offset,float d,vec3 normalEye,vec3 baseRay,float radius){
        vec2 uv=vP+offset*pixel;
        float nextZ=1./invZ(uv);
        vec3 v=(nextZ-d)*baseRay+vec3(2.*offset*pixel*frustum*nextZ,0.);
        float d2=dot(v,v);
        float proj=(dot(v,normalEye)-.001)*inversesqrt(d2+.00002);
        return max(0.,proj-.055)*max(0.,1.-d2/(radius*radius));
      }
      float ambient(float d,vec3 n,vec3 ray){
        float radius=min(2.85,.38+.129*d);
        float r=clamp(.115*radius/(d*pixel.y*frustum.y),2.,24.);
        float l=max(1.,floor(r*.27+.5)),t=max(1.,floor(r*.64+.5));
        float sum=0.;
        for(int i=0;i<2;i++){
          float s=i==0?1.:-1.;
          sum+=neighbour(vec2(s*l,0.),d,n,ray,radius*.447)
              +neighbour(vec2(0.,s*l),d,n,ray,radius*.447)
              +neighbour(vec2(s*t,s*t),d,n,ray,radius)
              +neighbour(vec2(s*t,-s*t),d,n,ray,radius);
          if(pixel.y<.0014)sum+=neighbour(vec2(s*r,0.),d,n,ray,radius)
              +neighbour(vec2(0.,s*r),d,n,ray,radius);
        }
        return min(.59,sum*(pixel.y<.0014?.149:.216))*(1.-smoothstep(36.,52.,d));
      }
      float hash21(vec2 p){
        vec3 q=fract(p.xyx*vec3(.1031,.1030,.0973));
        q+=dot(q,q.yzx+33.33);
        return fract((q.x+q.y)*q.z);
      }
      float patches(vec2 p){
        vec2 f=fract(p),i=floor(p);
        f=f*f*(3.-2.*f);
        return mix(mix(hash21(i),hash21(i+vec2(1,0)),f.x),
                   mix(hash21(i+vec2(0,1)),hash21(i+1.),f.x),f.y);
      }
      // Ray march in reciprocal depth. Reject foreground discontinuities and
      // samples near the image boundary. The base material supplies off-screen IBL.
      vec3 slick(vec3 c,vec3 ray,float d,vec3 normal,vec3 surface){
        vec3 r=reflect(normalize(ray),normal)*eyeToWorld;
        if(r.z>=-.08||ray.y>=-.012)return c;
        vec2 endUV=.5-.5*r.xy/(frustum*r.z);
        vec2 track=endUV-vP;
        float fine=patches(surface.xz*22.)-.5;
        float water=.63*patches(surface.xz*vec2(.69,.8))+.24*patches(surface.xz*2.6)
                     +.13*patches(surface.xz*7.7);
        float f=clamp(1.-dot(normal,-normalize(ray)),0.,1.);
        float wet=smoothstep(.416,.574,water+.048*fine);
        float amount=.057+.38*f*f*f+wet*.415*f;
        float prev=.012, t=prev;
        for(int k=0;k<16;k++){
          t+=.030+.004*float(k);
          vec2 uv=vP+track*t;
          if(t>.99||any(lessThan(uv,vec2(.001)))||any(greaterThan(uv,vec2(.999))))break;
          float z=d*invZ(uv);
          if(z>1.-t+.003){
            for(int j=0;j<4;j++){
              float h=.5*(prev+t);
              if(d*invZ(vP+track*h)>1.-h)t=h;else prev=h;
            }
            uv=vP+track*t;
            float delta=d*invZ(uv)-1.+t;
            float mask=(1.-smoothstep(.07,.25,delta))*smoothstep(.005,.085,t);
            mask*=smoothstep(.001,.063,min(min(uv.x,1.-uv.x),min(uv.y,1.-uv.y)));
            vec2 s=pixel*vec2(.77,2.9-2.*wet);
            uv.y+=fine*(.011-.008*wet)*t;
            vec3 hit=.38*texture2D(raw,uv).rgb+.31*(texture2D(raw,uv+s).rgb+texture2D(raw,uv-s).rgb);
            return mix(c*(1.-.24*wet),hit,mask*amount);
          }
          prev=t;
        }
        return c;
      }
      void main(){
        float z=invZ(vP),d=1./z;
        vec3 ray=eyeToWorld*vec3((vP*2.-1.)*frustum,-1.);
        vec3 surface=ray*d;
        vec3 N=cross(dFdx(surface),dFdy(surface));
        vec3 normal=N*inversesqrt(max(1.e-15,dot(N,N)));
        vec3 c=texture2D(raw,vP).rgb;
        vec3 world=surface+eyePosition;
        if(d<150.&&fieldRect.z>0.){
          vec4 field=texture2D(lightField,(world.xz-fieldRect.xy)*fieldRect.zw);
          float h=world.y-(dot(field.ba,vec2(5.1,1305.6))-128.);
          float blend=1.-smoothstep(108.,150.,d);
          float lost=field.r*(1.-smoothstep(.15,6.3,h))*blend;
          c*=1.-lost*vec3(.443,.41,.368);
          if(mode==1.){
            float lamp=field.g*(1.-smoothstep(2.,6.3,h))*blend;
            c+=lamp*(c*vec3(.94,.55,.27)+vec3(.038,.021,.009));
            if(abs(h-6.295)<.19)c+=vec3(2.,1.39,.65)*smoothstep(.89,.99,field.g)*max(0.,-normal.y);
          }
        }
        if(d<58.){
          vec3 n=normal*eyeToWorld;
          float ao=ambient(d,n,vec3((vP*2.-1.)*frustum,-1.));
          c*=1.-ao*vec3(1.,.96,.91);
          if(mode==2.&&normal.y>.956&&surface.y<-.14)
             c=slick(c,ray,d,normal,surface+eyePosition);
        }
        vec3 bloom=vec3(0.);
        for(int i=0;i<4;i++){
          vec2 o=vec2(float(i%2)*2.-1.,float(i/2)*2.-1.)*pixel;
          bloom+=.7*max(vec3(0.),texture2D(raw,vP+4.*o).rgb-.76)
                +.3*max(vec3(0.),texture2D(raw,vP+13.*o).rgb-.86);
        }
        c+=.043*bloom;
        // Aerial perspective only in the first few blocks. Fade into the existing
        // heightfield treatment before it starts, preserving the mountain silhouette.
        if(fieldRect.z>0. && d<550.){
          float air=(1.-exp(-d*(mode==2.?.0024:.00132)))*(1.-smoothstep(155.,540.,d));
          c=mix(c,mode==1.?vec3(.89,.54,.43):vec3(.59,.683,.785),air*.74);
          if(normal.y>.9 && d<38. && mode==0.){
            float strata=patches(world.xz*vec2(.057,.14));
            float clouds=smoothstep(.28,.82,strata);
            c*=mix(.829,1.03,clouds);
            // Fresnel tail of raked aggregate at shallow viewing angles.
            float grazing=1.-clamp(dot(-normalize(ray),normal),0.,1.);
            vec2 grain=world.xz*3.3;
            c+=vec3(.029,.041,.058)*grazing*grazing*
                smoothstep(.075,.53,c.g)*(.6+.4*patches(grain));
          }
        }
        float sun=max(0.,dot(sunVector,normalize(ray)));
        // The far DEM geometry has its own atmospheric length scale.
        // Sky has an untouched depth value at the camera far plane.
        if(d>550.&&d<11490.){
          float density=mode==2.?.00043:.00014;
          vec3 haze=mode==1.?vec3(.88,.41,.303):vec3(.54,.69,.832);
          c=mix(c,haze,smoothstep(550.,690.,d)*d*density/(1.+d*density));
        }
        if(mode!=2.){
          float scatter=pow(sun,10.)*.063+pow(sun,96.)*.255+pow(sun,500.)*.93;
          c+=vec3(1.,.72,.44)*scatter*(1.-exp(-d*.008));
          if(d>11490.)c+=vec3(1.,.89,.61)*smoothstep(.999915,.99998,sun)*3.3;
        }
        if(mode==1.){
          vec3 rel=surface+eyePosition-vec3(3.,plinth,-48.);
          if(abs(rel.x)<6.&&abs(rel.z)<5.1&&rel.y>0.&&rel.y<12.){
            float h=max(0.,rel.y-.73);
            float t=mod(rel.x+.675,1.35)-.675;
            float spot=1./(1.+14.*t*t/(.29+h)+1.85*h*h);
            float wash=smoothstep(3.84,4.09,rel.z)*(1.-smoothstep(4.715,5.1,rel.z))
                      *smoothstep(.4,.65,rel.y);
            float power=wash*(3.85*spot+.38*(1.-smoothstep(.78,4.,rel.y)))
              +2.13*smoothstep(3.6,4.32,rel.y)*smoothstep(-2.6,.68,rel.z);
            c*=1.+vec3(2.2,1.43,.63)*power;
          }
          c*=vec3(1.032,.984,.956);
        }else if(mode==2.)c*=vec3(.94,.98,1.031);
        float luminance=dot(c,vec3(.2126,.7152,.0722));
        c=mix(c,vec3(luminance),.073+.103*smoothstep(.62,1.4,luminance));
        vec2 square=vP-.5;
        c*=1.095-.32*dot(square,square);
        c=max(vec3(0.),c-.004);
        c=pow(c,vec3(1.062,1.044,1.032))+vec3(.0015,.003,.0045);
        c=mix(c,vec3(1.)-.365*exp((.635-c)/.365),step(.635,c));
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
      }
`,
    });
    this.stage.add(new T.Mesh(new T.PlaneGeometry(2, 2), shader));
  }
  draw(scene, cam) {
    const gl = this.gl,
      t = this.target,
      w = gl.domElement.width,
      h = gl.domElement.height;
    t.setSize(w, h);
    cam.updateMatrixWorld();
    this.uniforms.eyeToWorld.value.setFromMatrix4(cam.matrixWorld);
    this.uniforms.eyePosition.value.copy(cam.position);
    this.uniforms.sunVector.value.fromArray(climates[scene.weather || 0].dir).normalize();
    this.uniforms.frustum.value.set(
      1 / cam.projectionMatrix.elements[0],
      1 / cam.projectionMatrix.elements[5],
    );
    this.uniforms.pixel.value.set(1 / w, 1 / h);
    this.uniforms.logFar.value = Math.log2(cam.far + 1);
    this.uniforms.mode.value = scene.weather || 0;
    this.uniforms.plinth.value = scene.plinthY ?? -10000;
    const field = scene.streetLight;
    this.uniforms.lightField.value = field?.texture ?? null;
    if (field) {
      const { origin, size, texture } = field;
      this.uniforms.fieldRect.value.set(
        origin.x - size * 0.5,
        origin.y - size * 0.5,
        1 / (size * texture.image.width),
        1 / (size * texture.image.height),
      );
    } else this.uniforms.fieldRect.value.set(0, 0, 0, 0);
    gl.setRenderTarget(t);
    try {
      gl.render(scene, cam);
    } finally {
      gl.setRenderTarget(null);
    }
    gl.render(this.stage, this.camera);
  }
}
