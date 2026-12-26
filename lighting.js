import * as T from 'three';
import { photos } from './ground.js';

export const climates = [
  {
    id: 'day',
    label: '맑은 낮',
    texture: 'sky',
    haze: 0xcbdfea,
    fog: 0.0028,
    sun: 0xffefd4,
    sky: 0xddecff,
    bounce: 0xf6d7b8,
    hemi: 1.45,
    key: 2.78,
    env: 0.27,
    dir: [53, 65, 36],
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
    key: 4.1,
    env: 0.34,
    dir: [80, 36, -106],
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
    dir: [53, 65, 36],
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
      eyeToWorld: { value: new T.Matrix3() },
      eyePosition: { value: new T.Vector3() },
      sunVector: { value: new T.Vector3() },
      frustum: { value: new T.Vector2() },
      logFar: { value: 0 },
      mode: { value: 0 },
    };
    const shader = new T.ShaderMaterial({
      uniforms: this.uniforms,
      depthWrite: false,
      depthTest: false,
      vertexShader: `varying vec2 vP;
      void main(){vP=uv;gl_Position=vec4(position.xy,0.,1.);}`,
      fragmentShader: `
      uniform sampler2D raw,zBuffer;
      uniform vec2 pixel, frustum;
      uniform mat3 eyeToWorld;
      uniform vec3 eyePosition,sunVector;
      uniform float logFar,mode;
      varying vec2 vP;
      float invZ(vec2 p){return 1./max(.06,exp2(logFar*texture2D(zBuffer,p).r)-1.);}
      float crevice(float z,float size,vec2 delta){
        vec2 a=(vec2(invZ(vP+delta),invZ(vP-delta))-z)*size;
        return smoothstep(.07,.65,a.x+a.y)*(1.-smoothstep(.88,2.2,max(a.x,a.y)));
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
        float wet=smoothstep(.414,.62,water+.048*fine);
        float amount=.065+.25*f*f*f+wet*.29*f;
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
        vec3 normal=normalize(cross(dFdx(surface),dFdy(surface)));
        vec3 c=texture2D(raw,vP).rgb;
        vec2 off=pixel*clamp(235./d,2.,7.);
        if(d<58.){
          float s=d*d/clamp(d*.028,.075,.97);
          float ao=crevice(z,s,vec2(off.x,0.))+crevice(z,s,vec2(0.,off.y))+
              crevice(z,s,off*.71)+crevice(z,s,vec2(off.x,-off.y)*.71);
          ao+=.53*(crevice(z,s*.34,vec2(off.x*3.,0.))+crevice(z,s*.34,vec2(0.,off.y*3.)));
          c*=1.-.143*ao*(1.-smoothstep(35.,58.,d));
          if(mode==2.&&normal.y>.956&&surface.y<-.14)
             c=slick(c,ray,d,normal,surface+eyePosition);
        }
        vec3 bloom=vec3(0.);
        for(int i=0;i<4;i++){
          vec2 o=vec2(float(i%2)*2.-1.,float(i/2)*2.-1.)*pixel;
          bloom+=.7*max(vec3(0.),texture2D(raw,vP+4.*o).rgb-.76)
                +.3*max(vec3(0.),texture2D(raw,vP+13.*o).rgb-.86);
        }
        c+=.033*bloom;
        float sun=max(0.,dot(sunVector,normalize(ray)));
        if(mode!=2.){
          float scatter=pow(sun,10.)*.105+pow(sun,96.)*.33+pow(sun,500.)*.94;
          c+=vec3(1.,.79,.55)*scatter*(1.-exp(-d*.029));
        }
        if(mode==1.)c*=vec3(1.112,.968,.841);
        else if(mode==2.)c*=vec3(.906,.976,1.059);
        vec2 square=vP-.5;
        c*=1.066-.40*dot(square,square);
        c=max(vec3(0.),c-.007);
        c=pow(c,vec3(1.043,1.026,1.008))+vec3(.002,.004,.006);
        c=mix(c,vec3(1.)-.29*exp((.71-c)/.29),step(.71,c));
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
    this.uniforms.frustum.value.set(1 / cam.projectionMatrix.elements[0], 1 / cam.projectionMatrix.elements[5]);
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
