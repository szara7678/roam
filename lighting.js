import * as T from 'three';
import { photos } from './ground.js';

export const climates = [
  {
    id: 'day',
    label: '맑은 낮',
    texture: 'sky',
    haze: 0xc2d8eb,
    fog: 0.0028,
    sun: 0xffebd8,
    sky: 0xbaceff,
    bounce: 0xe0c7ae,
    hemi: 1.42,
    key: 4.2,
    env: 0.21,
    dir: [35, 76, 53],
  },
  {
    id: 'sunset',
    label: '해질녘',
    texture: 'sunset',
    haze: 0xedad9a,
    fog: 0.0025,
    sun: 0xffbb7d,
    sky: 0xc1c2f1,
    bounce: 0xd6a593,
    hemi: 1.15,
    key: 5.84,
    env: 0.28,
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
    hemi: 2.48,
    key: 0.52,
    env: 0.49,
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
      plinth: { value: -10000 },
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
      uniform float logFar,mode,plinth;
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
          c*=vec3(1.038,.961,.917);
        }else if(mode==2.)c*=vec3(.94,.98,1.031);
        float luminance=dot(c,vec3(.2126,.7152,.0722));
        c=mix(c,vec3(luminance),.073+.103*smoothstep(.62,1.4,luminance));
        vec2 square=vP-.5;
        c*=1.077-.375*dot(square,square);
        c=max(vec3(0.),c-.004);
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
    this.uniforms.frustum.value.set(
      1 / cam.projectionMatrix.elements[0],
      1 / cam.projectionMatrix.elements[5],
    );
    this.uniforms.pixel.value.set(1 / w, 1 / h);
    this.uniforms.logFar.value = Math.log2(cam.far + 1);
    this.uniforms.mode.value = scene.weather || 0;
    this.uniforms.plinth.value = scene.plinthY ?? -10000;
    gl.setRenderTarget(t);
    try {
      gl.render(scene, cam);
    } finally {
      gl.setRenderTarget(null);
    }
    gl.render(this.stage, this.camera);
  }
}
