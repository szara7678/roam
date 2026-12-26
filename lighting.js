import * as T from 'three';
import { photos } from './ground.js';

export const climates = [
  {
    id: 'day',
    label: '맑은 낮',
    texture: 'sky',
    haze: 0xcbdfea,
    fog: 0.00192,
    sun: 0xffefd4,
    sky: 0xddecff,
    bounce: 0xf6d7b8,
    hemi: 1.63,
    key: 2.37,
    env: 0.27,
    dir: [48, 65, 32],
  },
  {
    id: 'sunset',
    label: '해질녘',
    texture: 'sunset',
    haze: 0xf5d3ba,
    fog: 0.0025,
    sun: 0xffbd80,
    sky: 0xcacdec,
    bounce: 0xffbba0,
    hemi: 1.23,
    key: 3.7,
    env: 0.34,
    dir: [58, 45, -80],
  },
  {
    id: 'wet',
    label: '비 온 뒤',
    texture: 'cloudy',
    haze: 0xc3d1df,
    fog: 0.00355,
    sun: 0xe4f3ff,
    sky: 0xe1f0ff,
    bounce: 0xbcc9da,
    hemi: 2.03,
    key: 0.76,
    env: 0.49,
    dir: [48, 65, 32],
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
// Logarithmic camera-space Z. Paired inverse-depth samples suppress the
// spurious darkening normally seen on slanted paving and large flat walls.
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
      zBuffer: { value: this.target.depthTexture },
      pixel: { value: new T.Vector2() },
      logFar: { value: 0 },
      mode: { value: 0 },
    };
    const shader = new T.ShaderMaterial({
      uniforms: this.uniforms,
      depthWrite: false,
      depthTest: false,
      vertexShader: `varying vec2 vP;
      void main(){vP=uv;gl_Position=vec4(position.xy,0.,1.);}`,
      fragmentShader: `uniform sampler2D raw,zBuffer;
      uniform vec2 pixel;
      uniform float logFar,mode;
      varying vec2 vP;
      float invZ(vec2 p){return 1./max(.06,exp2(logFar*texture2D(zBuffer,p).r)-1.);}
      float crevice(float z,float size,vec2 delta){
        vec2 a=(vec2(invZ(vP+delta),invZ(vP-delta))-z)*size;
        return smoothstep(.07,.60,a.x+a.y)*(1.-smoothstep(.8,2.1,max(a.x,a.y)));
      }
      void main(){
        vec3 c=texture2D(raw,vP).rgb;
        float z=invZ(vP),d=1./z;
        vec2 off=pixel*clamp(230./d,2.,7.);
        if(d<42.){
          float s=d*d/clamp(d*.025,.08,.9);
          float ao=crevice(z,s,vec2(off.x,0.))+crevice(z,s,vec2(0.,off.y))+
              crevice(z,s,off*.71)+crevice(z,s,vec2(off.x,-off.y)*.71);
          c*=1.-.115*ao*(1.-smoothstep(28.,42.,d));
        }
        vec3 bloom=max(vec3(0.),texture2D(raw,vP+6.*pixel).rgb-.83)
          +max(vec3(0.),texture2D(raw,vP-6.*pixel).rgb-.83)
          +max(vec3(0.),texture2D(raw,vP+vec2(-6.,6.)*pixel).rgb-.83)
          +max(vec3(0.),texture2D(raw,vP+vec2(6.,-6.)*pixel).rgb-.83);
        c+=.023*bloom;
        if(mode==1.)c*=vec3(1.09,.98,.88);
        else if(mode==2.)c*=vec3(.91,.97,1.04);
        vec2 square=vP-.5;
        c*=1.052-.29*dot(square,square);
        c=max(vec3(0.),c-.006);
        c=mix(c,vec3(1.)-.24*exp((.76-c)/.24),step(.76,c));
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
      }`,
    });
    this.stage.add(new T.Mesh(new T.PlaneGeometry(2, 2), shader));
  }
  draw(scene, cam) {
    const gl = this.gl,
      t = this.target,
      w = gl.domElement.width,
      h = gl.domElement.height;
    t.setSize(w, h);
    this.uniforms.pixel.value.set(1 / w, 1 / h);
    this.uniforms.logFar.value = Math.log2(cam.far + 1);
    this.uniforms.mode.value = scene.weather || 0;
    gl.setRenderTarget(t);
    try {
      gl.render(scene, cam);
    } finally {
      gl.setRenderTarget(null);
    }
    gl.render(this.stage, this.camera);
  }
}
