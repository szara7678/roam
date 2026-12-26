// Minimal CPU triangle renderer, WebAssembly without libc. Z-up storage is not used.
// View looks down -Z in camera coordinates. Positive depth is -cameraZ.
typedef unsigned int u32;
typedef struct {float x,y,z,u,v;} V;
typedef struct {float x,y,z;} P;
typedef struct {float x,y,z,u,v;} S;
#define MAX 1400000
#define SM 1024
static u32 screen[MAX];
static float depth[MAX],light[SM*SM];
static P pos[360000],camera[360000];
static S project[360000];
static float m[16],model[16],fx,fy,px,py,pz,ox,oz;
static int W,H;
#define export(name) __attribute__((export_name(#name)))
#define max(a,b) ((a)>(b)?(a):(b))
#define min(a,b) ((a)<(b)?(a):(b))
#define sat(x) max(0,min(1,x))
#define sq(x) __builtin_sqrtf(x)
#define fl(x) __builtin_floorf(x)
#define lerp(a,b,q) ((a)+((b)-(a))*(q))
#define pack(r,g,b) (0xff000000|((int)(r))|((int)(g)<<8)|((int)(b)<<16))
static u32 prior[MAX];
static unsigned char labels[MAX],savedLabels[MAX];
static int weather,indoors;
static u32 graded[MAX];
static float sx,sz,sn,plinth;
static P deltaB,deltaC;
static inline P subtract(P a,P b){return (P){a.x-b.x,a.y-b.y,a.z-b.z};}
static inline P between(P a,P b,float q){
 return (P){lerp(a.x,b.x,q),lerp(a.y,b.y,q),lerp(a.z,b.z,q)};
}
static inline P lit(float *co,int index,P scale,float sheen){
 float *c=co+index*3;
 return (P){sq(max(0,c[0]))*255*scale.x+sheen,sq(max(0,c[1]))*255*scale.y+sheen*.9f,
            sq(max(0,c[2]))*255*scale.z+sheen*.78f};
}
// Same RGBA light field as the WebGL pass. Decode the packed elevation
// before interpolation so low-byte carries never turn into height jumps.
static u32 *illumination;
static float fieldX,fieldZ,fieldScale;
static int fieldW,fieldH;
export(field) void field(u32 *data,int w,int h,float x,float z,float meters){
 illumination=data;fieldX=x;fieldZ=z;fieldScale=1.f/meters;
 fieldW=w;fieldH=h;
}
static inline P ambience(float x,float y,float z){
 float u=(x-fieldX)*fieldScale,v=(z-fieldZ)*fieldScale;
 int i=(int)u,j=(int)v;
 if(u<0||i>=fieldW-1||v<0||j>=fieldH-1)return (P){0,0,0};
 int k=fieldW*j+i;
 u32 a=illumination[k],b=illumination[k+1],c=illumination[k+fieldW],d=illumination[k+fieldW+1];
 #define channel(n,mask) lerp(lerp((float)((a>>n)&mask),(float)((b>>n)&mask),u-i),lerp((float)((c>>n)&mask),(float)((d>>n)&mask),u-i),v-j)
 float blocked=channel(0,255)/255.f,lamp=channel(8,255)/255.f,base=channel(16,65535)*.02f-128;
 #undef channel
 return (P){blocked,lamp,y-base};
}
export(plaza) void plaza(float base){plinth=base;}
export(labels) unsigned char *classes(){return labels;}
export(depth) float *depthbuf(){return depth;}
static float zprior[MAX],sprior[SM*SM];
export(snapshot) void snapshot(){
 for(int i=0;i<W*H;i++){savedLabels[i]=labels[i];prior[i]=screen[i];zprior[i]=depth[i];}
 for(int i=0;i<SM*SM;i++)sprior[i]=light[i];
}
export(reuse) void reuse(){
 for(int i=0;i<W*H;i++){labels[i]=savedLabels[i];screen[i]=prior[i];depth[i]=zprior[i];}
 for(int i=0;i<SM*SM;i++)light[i]=sprior[i];
}
export(cast) void cast(){
 for(int j=0;j<H;j++)for(int i=0;i<W;i++){
  int k=W*j+i;
  if(depth[k]<1.f/48.f)continue;
  float d=1/depth[k],X=(i+.5f-W*.5f)*d/fx,Y=(H*.5f-j-.5f)*d/fy;
  float y=py+m[4]*X+m[5]*Y-m[6]*d;
  if(y>py+5.f)continue;
  float A=(px+m[0]*X+m[1]*Y-m[2]*d-sx*y-ox)*(SM/76.f)-.5f;
  float B=(pz+m[8]*X+m[9]*Y-m[10]*d-sz*y-oz)*(SM/76.f)-.5f;
  int a=(int)A,b=(int)B;if(a<0||a>=SM-1||b<0||b>=SM-1)continue;
  int k0=b*SM+a;
  #define obscured(n) ((float)(light[k0+(n)]>y+.11f&&sprior[k0+(n)]<=y+.11f))
  float x0=lerp(obscured(0),obscured(1),A-a);
  float x1=lerp(obscured(SM),obscured(SM+1),A-a);
  float q=lerp(x0,x1,B-b)*(weather==2?.082f:weather==1?.48f:.50f);
  if(q>0.f){u32 p=screen[k];screen[k]=pack((p&255)*(1-q),((p>>8)&255)*(1-.84f*q),((p>>16)&255)*(1-.58f*q));}
  #undef obscured
 }
}
export(frame) u32* frame(){return screen;}
export(view) float* view(){return m;}
export(object) float* object(){return model;}
static inline float grad(float x){x=sat(x);return x*x*(3-2*x);}
static inline u32 line(u32 a,u32 b,u32 t);
// atan2(y,x) with a low-order odd polynomial in the smaller/larger ratio.
// Using the actual ray keeps clouds in place as a tilted camera turns.
static inline float angle(float y,float x){
 float a=__builtin_fabsf(x),b=__builtin_fabsf(y);
 float t=min(a,b)/max(1e-9f,max(a,b)),v=t*t;
 float q=t*(.999866f+v*(-.3302995f+v*(.180141f+v*(-.085133f+.0208351f*v))));
 if(b>a)q=1.57079633f-q;
 if(x<0)q=3.14159265f-q;
 return y<0?-q:q;
}
export(begin) void begin(int w,int h,float f,float x,float y,float z,float pitch,int indoor,int off,u32 *sky,int photo,int mode){
 indoors=indoor;weather=mode;sx=mode==1?-2.22f:mode==0?-.6712329f:.4605263f;sz=mode==1?-2.96f:mode==0?.6712329f:.6973684f;sn=1/sq(1+sx*sx+sz*sz);
 W=w;H=h;fx=fy=f;px=x;py=y;pz=z;ox=x-sx*y-38;oz=z-sz*y-38;
 for(int i=0;i<SM*SM;i++)light[i]=-1e4f;
 for(int j=0;j<H;j++){
  float u=((float)H*.5f-j)/fy+pitch;
  float q=grad(u*2.35f),hi=grad((u-.3f)*2.35f);
  float r=lerp(232.f,93.f,q)-35*hi,g=lerp(241.f,181.f,q)-39*hi,b=lerp(244.f,240.f,q)-14*hi;
  float a=grad((u-.035f)*5.1f);
  int v=(int)(u*440.f)*1024;
  for(int i=0;i<W;i++){
   int k=j*W+i;depth[k]=0;labels[k]=0;
   if(photo){
     float t=(i+.5f-W*.5f)/f;
     float v=(H*.5f-j-.5f)/f;
     float rx=m[0]*t+m[1]*v-m[2],ry=m[4]*t+m[5]*v-m[6],rz=m[8]*t+m[9]*v-m[10];
     if(ry<=0){
       screen[k]=weather==1?pack(252,183,151):pack(201,225,241);
       continue;
     }
     float lon=3071.5f+angle(rx,-rz)*325.94932f;
     float lat=max(0.f,511.5f-angle(ry,sq(rx*rx+rz*rz))*325.94932f);
     int xx=(int)lon,yy=(int)lat;
     u32 tx=(lon-xx)*256,ty=(lat-yy)*256;
     int i0=yy*2048+(xx&2047),i1=yy*2048+((xx+1)&2047);
     u32 c=line(line(sky[i0],sky[i1],tx),line(sky[i0+2048],sky[i1+2048],tx),ty);
     float alt=ry/sq(1+t*t+v*v);
     float blend=grad((alt-.004f)*(weather==1?14.f:9.35f));
     screen[k]=pack(lerp((weather==1?252.f:201.f),(c&255),blend),lerp((weather==1?183.f:225.f),((c>>8)&255),blend),lerp((weather==1?151.f:241.f),((c>>16)&255),blend));
     continue;
   }
   float l=(sky[(v&261120)+(((int)(i*390.f/f)+off)&1023)]&255)*a*.0031f;
   screen[k]=indoor?0xffd9d1c8:pack(lerp(r,255,l),lerp(g,255,l),lerp(b,255,l));
  }
 }
}
static inline P transform(float* t,float x,float y,float z){
 return (P){t[0]*x+t[4]*y+t[8]*z+t[12],t[1]*x+t[5]*y+t[9]*z+t[13],t[2]*x+t[6]*y+t[10]*z+t[14]};
}
static inline S proj(V a){
 float iz=1/a.z;
 return (S){W*.5f+fx*a.x*iz,H*.5f-fy*a.y*iz,iz,a.u*iz,a.v*iz};
}
// Premultiply alpha only for area filtering. Transparent portions of a leaf card
// must not become black edges in the lower mip levels.
static inline u32 average4(u32 a,u32 b,u32 c,u32 d){
 if((a&b&c&d)>>24==255){
   const u32 mask=0xff00ff;
   return 0xff000000|((((a&mask)+(b&mask)+(c&mask)+(d&mask))>>2)&mask)|
         ((((a&0xff00)+(b&0xff00)+(c&0xff00)+(d&0xff00))>>2)&0xff00);
 }
 u32 x=a>>24,y=b>>24,z=c>>24,t=d>>24,total=x+y+z+t;
 if(!total)return 0;
 #define blend4(i) ((((a>>i)&255)*x+((b>>i)&255)*y+((c>>i)&255)*z+((d>>i)&255)*t)/total)
 return (total/4<<24)|blend4(0)|(blend4(8)<<8)|(blend4(16)<<16);
 #undef blend4
}
export(pyramid) int pyramid(u32* tex,int w,int h){
 u32* next=tex;
 for(int level=0;level<6&&w>=4&&h>=4;level++){
   u32* src=next;next+=w*h;
   int j=0;
   for(int y=0;y+1<h;y+=2)for(int x=0;x+1<w;x+=2){
     int i=y*w+x;
     next[j++]=average4(src[i],src[i+1],src[i+w],src[i+w+1]);
   }
   w>>=1;h>>=1;
 }
 return next+w*h-tex;
}
static inline u32 line(u32 a,u32 b,u32 t){
 const u32 m=0xff00ff;
 return ((((a&m)*(256-t)+(b&m)*t)>>8)&m) | ((((a>>8&m)*(256-t)+(b>>8&m)*t))&0xff00ff00);
}
static inline u32 tap(u32 *tex,int w,int h,float u,float v,float footprint){
 for(int l=0;l<6&&w>=4&&h>=4&&footprint>2.18f;l++){
   tex+=w*h;w>>=1;h>>=1;footprint*=.5f;
 }
 float sx=(u-fl(u))*w-.5f,sy=(v-fl(v))*h-.5f;
 int i=(int)fl(sx),j=(int)fl(sy);
 u32 tx=(sx-i)*256.f,ty=(sy-j)*256.f;
 int a=i<0?w-1:i,b=j<0?h-1:j,x=(a+1==w)?0:a+1,y=(b+1==h)?0:b+1;
 return line(line(tex[b*w+a],tex[b*w+x],tx),line(tex[y*w+a],tex[y*w+x],tx),ty);
}
static inline void shadow(P a,P b,P c,float* uv,u32* tex,int tw,int th,int ia,int ib,int ic){
 float ax=(a.x-sx*a.y-ox)*(SM/76.f),ay=(a.z-sz*a.y-oz)*(SM/76.f);
 float bx=(b.x-sx*b.y-ox)*(SM/76.f),by=(b.z-sz*b.y-oz)*(SM/76.f);
 float cx=(c.x-sx*c.y-ox)*(SM/76.f),cy=(c.z-sz*c.y-oz)*(SM/76.f);
 int x0=max(0,min(ax,min(bx,cx))),x1=min(SM-1,max(ax,max(bx,cx)));
 int y0=max(0,min(ay,min(by,cy))),y1=min(SM-1,max(ay,max(by,cy)));
 if(x0>x1||y0>y1)return;
 float dx=bx-ax,dy=by-ay,ex=cx-ax,ey=cy-ay,det=(dx*ey-dy*ex);
 if(__builtin_fabsf(det)<.015f)return;
 float q=1.f/det;
 for(int j=y0;j<=y1;j++)for(int i=x0;i<=x1;i++){
  float u=((i+.5f-ax)*ey-(j+.5f-ay)*ex)*q,v=((j+.5f-ay)*dx-(i+.5f-ax)*dy)*q;
  if(u<0||v<0||u+v>1)continue;
  if(tex&&uv){
   float s=uv[ia*2]*(1-u-v)+u*uv[ib*2]+v*uv[ic*2];
   float t=-(uv[ia*2+1]*(1-u-v)+u*uv[ib*2+1]+v*uv[ic*2+1]);
   int x=min(tw-1,(int)((s-fl(s))*tw)),y=min(th-1,(int)((t-fl(t))*th));
   if((tex[y*tw+x]>>24)<104)continue;
  }
  int ix=j*SM+i;
  light[ix]=max(light[ix],a.y+u*(b.y-a.y)+v*(c.y-a.y));
 }
}
static float sun(float x,float y,float z){
 float U=(x-y*sx-ox)*(SM/76.f)-.5f,V=(z-y*sz-oz)*(SM/76.f)-.5f;
 int u=(int)U,v=(int)V;
 if(u<=0||v<=0||u>=SM-1||v>=SM-1)return 0;
 int i=v*SM+u;
 y+=.078f;
 float a=lerp((float)(light[i]>y),(float)(light[i+1]>y),U-u);
 float b=lerp((float)(light[i+SM]>y),(float)(light[i+SM+1]>y),U-u);
 float contact=lerp(a,b,V-v);
 if(u>2&&v>2&&u<SM-3&&v<SM-3){
  float blur=(light[i-SM]>y)+(light[i-1]>y)+(light[i+2]>y)+(light[i+SM*2]>y)
    +(light[i-SM+1]>y)+(light[i+SM-1]>y)+(light[i+SM+2]>y)+(light[i+SM*2+1]>y);
  float penumbra=weather==2?.76f:.132f+.61f*grad((light[i]-y)*.17f);
  contact=lerp(contact,.125f*blur,penumbra);
 }
 // Fade directional shadows out over the last metres of the camera tile.
 int rim=min(min(u,v),min(SM-u,SM-v));
 return contact*grad(rim*(1.f/48));
}
static void raster(S a,S b,S c,float r,float g,float bl,P blocked,u32* tex,int tw,int th,int flags){
 float dx=b.x-a.x,dy=b.y-a.y,ex=c.x-a.x,ey=c.y-a.y,det=dx*ey-dy*ex;
 if(__builtin_fabsf(det)<.035f)return;
 int x0=max(0,min(a.x,min(b.x,c.x))),x1=min(W-1,max(a.x,max(b.x,c.x)));
 int y0=max(0,min(a.y,min(b.y,c.y))),y1=min(H-1,max(a.y,max(b.y,c.y)));
 if(x0>x1||y0>y1)return;
 float du=ey/det,dv=-dy/det,uy=-ex/det,vy=dx/det;
 // Limit work on long, thin strips. Full triangle bounding boxes are
 // pathological at street level and cause unbounded overdraw on railings.
 int trim=(x1-x0)*(y1-y0)>196 && __builtin_fabsf(det)<.65f*(x1-x0)*(y1-y0);
 // Perspective-correct texture derivatives are taken before wrapping UVs.
 float uz=du*(b.z-a.z)+dv*(c.z-a.z),vz=uy*(b.z-a.z)+vy*(c.z-a.z);
 float ux=du*(b.u-a.u)+dv*(c.u-a.u),uy0=uy*(b.u-a.u)+vy*(c.u-a.u);
 float vx=du*(b.v-a.v)+dv*(c.v-a.v),vy0=uy*(b.v-a.v)+vy*(c.v-a.v);
 float d0=1/((__builtin_fabsf(du)<1e-11f)?1e-11f:du);
 float d1=1/((__builtin_fabsf(dv)<1e-11f)?1e-11f:dv);
 float d2=1/((__builtin_fabsf(du+dv)<1e-11f)?1e-11f:du+dv);
 for(int j=y0;j<=y1;j++){
  float u=(x0+.5f-a.x)*du+(j+.5f-a.y)*uy,v=(x0+.5f-a.x)*dv+(j+.5f-a.y)*vy;
  int start=x0,end=x1;
  if(trim){
   float lo=0,hi=x1-x0;
   if(du>1e-11f)lo=max(lo,(-.00005f-u)*d0);else if(du< -1e-11f)hi=min(hi,(-.00005f-u)*d0);
   if(dv>1e-11f)lo=max(lo,(-.00005f-v)*d1);else if(dv< -1e-11f)hi=min(hi,(-.00005f-v)*d1);
   if(du+dv< -1e-11f)lo=max(lo,(1.00005f-u-v)*d2);else if(du+dv>1e-11f)hi=min(hi,(1.00005f-u-v)*d2);
   if(hi+1<lo)continue;
   start=x0+max(0,(int)lo-1);end=min(x1,x0+(int)hi+1);
   u+=du*(start-x0);v+=dv*(start-x0);
  }
  for(int i=start;i<=end;i++,u+=du,v+=dv){
   if(u<-.00004f||v<-.00004f||u+v>1.00004f)continue;
   int k=j*W+i;float iz=a.z+u*(b.z-a.z)+v*(c.z-a.z);
   if(iz<=depth[k])continue;
   float dist=1/iz;
   float rr=r,gg=g,bb=bl;
   // Perspective-correct per-vertex light and albedo before texture sampling.
   // This also preserves the gradients on articulated clothing and painted metal.
   if(flags&16) {
     float b1=u*b.z*dist,c1=v*c.z*dist;
     rr+=b1*deltaB.x+c1*deltaC.x;
     gg+=b1*deltaB.y+c1*deltaC.y;
     bb+=b1*deltaB.z+c1*deltaC.z;
   }
   if(tex){
    float tu=dist*(a.u+u*(b.u-a.u)+v*(c.u-a.u)),tv=-dist*(a.v+u*(b.v-a.v)+v*(c.v-a.v));
    float dx0=max(__builtin_fabsf(ux-uz*tu)*tw,__builtin_fabsf(vx+uz*tv)*th);
    float dy0=max(__builtin_fabsf(uy0-vz*tu)*tw,__builtin_fabsf(vy0+vz*tv)*th);
    float size=(.57f*max(dx0,dy0)+.43f*min(dx0,dy0))*dist;
    u32 color=tap(tex,tw,th,tu,tv,size);
    if((color>>24)<100)continue;
    rr*=((color&255)/255.f);gg*=(((color>>8)&255)/255.f);bb*=(((color>>16)&255)/255.f);
   }
   depth[k]=iz;labels[k]=(unsigned char)(flags>>8);
   if(dist<68.f&&!(flags&1)){
    float X=(i+.5f-W*.5f)*dist/fx,Y=(H*.5f-j-.5f)*dist/fy;
    float shade=sun(px+m[0]*X+m[1]*Y-m[2]*dist,py+m[4]*X+m[5]*Y-m[6]*dist,pz+m[8]*X+m[9]*Y-m[10]*dist);
    rr*=1-blocked.x*shade;gg*=1-blocked.y*shade;bb*=1-blocked.z*shade;
   }
   float dd=dist*(weather==2?.0057f:weather==1?.00335f:.00233f);
   float mist=dist*(weather==2?.00043f:weather==1?.000143f:.000139f);
   float fog=flags&2?mist/(1+mist):sat(dd*(dd+.41f)/(1.f+dd*(dd+.41f)));
   screen[k]=pack(min(255,lerp(rr,weather==1?243.f:201.f,fog)),min(255,lerp(gg,weather==1?170.f:216.f,fog)),min(255,lerp(bb,weather==1?142.f:235.f,fog)));
  }
 }
}
export(draw) void draw(float *v,float *co,float *uv,u32 *ix,int n,int count,u32* tex,int tw,int th,int flags,int pass){
 if(n>360000)return;
 for(int i=0;i<n;i++){
  int j=i*3;P p=pos[i]=transform(model,v[j],v[j+1],v[j+2]);
  if(pass){
   P t=transform(m,p.x,p.y,p.z);t.z=-t.z;camera[i]=t;
   if(t.z>=.06f)project[i]=proj((V){t.x,t.y,t.z,uv?uv[i*2]:0,uv?uv[i*2+1]:0});
  }
 }
 for(int i=0;i<count;i+=3){
  int ia=ix[i],ib=ix[i+1],ic=ix[i+2];P a=pos[ia],b=pos[ib],c=pos[ic];
  if(!pass){shadow(a,b,c,uv,(flags&8)?tex:0,tw,th,ia,ib,ic);continue;}
  P A=camera[ia],B=camera[ib],C=camera[ic];
  if(A.z<.06f&&B.z<.06f&&C.z<.06f)continue;
  int clipped=A.z<.06f||B.z<.06f||C.z<.06f;
  S u=project[ia],q=project[ib],s=project[ic];
  if(!clipped&&((u.x<0&&q.x<0&&s.x<0)||(u.x>=W&&q.x>=W&&s.x>=W)||(u.y<0&&q.y<0&&s.y<0)||(u.y>=H&&q.y>=H&&s.y>=H)))continue;
  if(!clipped&&__builtin_fabsf((q.x-u.x)*(s.y-u.y)-(s.x-u.x)*(q.y-u.y))<.19f)continue;
  P scale={1,1,1},blocked={0,0,0};
  float sheen=0;
  if(!(flags&1)){
   float x=b.x-a.x,y=b.y-a.y,z=b.z-a.z,X=c.x-a.x,Y=c.y-a.y,Z=c.z-a.z;
   float nx=y*Z-z*Y,ny=z*X-x*Z,nz=x*Y-y*X;
   float f=nx*(px-a.x)+ny*(py-a.y)+nz*(pz-a.z)>0?1:-1;
   if((flags&4)&&f<0)continue;
   float inv=f/sq(max(1e-15f,nx*nx+ny*ny+nz*nz));
   float diff=max(0,((nx*sx+ny+nz*sz)*sn)*inv);
   if(indoors){
    float L=.681f+diff*.516f+ny*inv*.136f;
    scale=(P){L,L,L};
    blocked=(P){.445f,.418f,.361f};
   }else{
    // Sky and ground irradiance stay visible in a shadow; only the direct
    // solar component is attenuated. Store display-space factors per face.
    float up=.5f+.5f*ny*inv;
    P env=weather==2?(P){.255f+.44f*up,.285f+.475f*up,.309f+.525f*up}:
      weather==1?(P){.175f+.249f*up,.126f+.26f*up,.107f+.428f*up}:
                 (P){.218f+.151f*up,.237f+.232f*up,.251f+.395f*up};
    P key=weather==2?(P){.19f,.19f,.186f}:
          weather==1?(P){2.55f,1.28f,.496f}:(P){1.504f,1.369f,1.094f};
    // Ground-reflected light warms vertical faces opposite the sun.
    float bounce=sat(-((nx*sx+nz*sz)*sn)*inv)*up*(1-up);
    float gain=weather==1?.91f:weather==2?.18f:.81f;
    env.x+=bounce*gain;env.y+=bounce*gain*.72f;env.z+=bounce*gain*.43f;
    int tag=flags>>8;
    // A separately metered diffuse return on skin and coats, and a
    // neutral softbox contribution from the street on vehicle flanks.
    if(tag==15||tag==16){
      float fill=(tag==15?.081f:.049f)*up*(1-diff)*(weather==1?.38f:1.f);
      env.x+=fill*1.14f;env.y+=fill;env.z+=fill*.84f;
    }
    if(tag==10)diff=.145f+.66f*diff; // diffuse light through two-sided foliage
    scale=(P){sq(env.x+key.x*diff),sq(env.y+key.y*diff),sq(env.z+key.z*diff)};
    blocked=(P){1-sq(env.x)/scale.x,1-sq(env.y)/scale.y,1-sq(env.z)/scale.z};
    if((tag==14||tag==16||tag==11)&&diff>.025f){
      // A narrow dielectric highlight on painted metal and street hardware.
      float vx=px-a.x,vy=py-a.y,vz=pz-a.z;
      float vi=1/sq(max(.000001f,vx*vx+vy*vy+vz*vz));
      float hx=vx*vi+sx*sn,hy=vy*vi+sn,hz=vz*vi+sz*sn;
      float h=sat((nx*hx+ny*hy+nz*hz)*inv/sq(max(.00001f,hx*hx+hy*hy+hz*hz)));
      float h2=h*h,h4=h2*h2,h8=h4*h4,h16=h8*h8,h32=h16*h16;
      sheen=(tag==16?84.f*h16+13.f*h4:tag==14?62.f*h8+16.f*h2:23.f*h16)*h16*diff*(weather==2?.34f:1.f);
    }
   }
  }
  P base=lit(co,ia,scale,sheen);
  // Skip the interpolation path on uniform faces in the static environment.
  int varied=(flags&3)==3 || (flags>>8)==14 || ((flags>>8)>=15&&((flags>>8)==15||(flags>>8)==16||(flags>>8)==19));
  P col[3]={base,base,base};
  if(varied){
    col[1]=lit(co,ib,scale,sheen);col[2]=lit(co,ic,scale,sheen);
    flags|=16;
  }
  if(!clipped){
   if(varied){deltaB=subtract(col[1],base);deltaC=subtract(col[2],base);}
   raster(u,q,s,base.x,base.y,base.z,blocked,tex,tw,th,flags);continue;
  }
  V pts[4];P shades[4];int cnt=0;
  for(int k=0;k<3;k++){
   int l=(k+1)%3,a=ix[i+k],b=ix[i+l];P t=camera[a],d=camera[b];
   float U=uv?uv[a*2]:0,T=uv?uv[a*2+1]:0;
   if(t.z>=.06f){
    shades[cnt]=col[k];
    pts[cnt++]=(V){t.x,t.y,t.z,U,T};
   }
   if((t.z>=.06f)!=(d.z>=.06f)){
    float f=(.06f-t.z)/(d.z-t.z);
    shades[cnt]=between(col[k],col[l],f);
    pts[cnt++]=(V){lerp(t.x,d.x,f),lerp(t.y,d.y,f),.06f,lerp(U,uv?uv[b*2]:0,f),lerp(T,uv?uv[b*2+1]:0,f)};
   }
  }
  for(int k=2;k<cnt;k++){
    P src=shades[0];
    if(varied){deltaB=subtract(shades[k-1],src);deltaC=subtract(shades[k],src);}
    raster(proj(pts[0]),proj(pts[k-1]),proj(pts[k]),src.x,src.y,src.z,blocked,tex,tw,th,flags);
  }
 }
}

// Reconstruct a screen-space tangent from reciprocal depth on the less
// discontinuous side. For a flat ramp the reciprocal slope is constant.
static inline float slope(float q,int k,int stride){
 float lo=q-depth[k-stride],hi=depth[k+stride]-q;
 return __builtin_fabsf(lo)<__builtin_fabsf(hi)?lo:hi;
}
// Cosine-weighted visibility over a finite metric hemisphere, with distance
// attenuation. Reject foreground discontinuities beyond the probe's reach.
static inline float horizon(int k,int x,int y,float d,float u,float v,P n,float falloff){
 float q=depth[k+x+y*W];
 if(q<.01f)return 0;
 float s=1/q,z=s-d;
 float a=z*u+x*s/fx,b=z*v+y*s/fy;
 float len2=a*a+b*b+z*z;
 float h=a*n.x+b*n.y+z*n.z;
 if(h<=.001f||len2*falloff>=1.f)return 0;
 float mask=sat((h-.001f)/sq(len2+.00002f)-.053f);
 return mask*(1.f-len2*falloff);
}
static float ambient(int k,int x,int y,float d,float q,float u,float v,int high){
 if(d>=52.f)return 0;
 int edge=min(min(x,W-1-x),min(y,H-1-y));
 if(edge<2)return 0;
 float a=slope(q,k,1)*fx*d,b=slope(q,k,W)*fy*d,c=-1-a*u-b*v;
 float inv=1/sq(a*a+b*b+c*c);
 P n={a*inv,b*inv,c*inv};
 // Sample rings in metres, reduced during motion. Stable lattice avoids noise
 // across recorded RGB frames. Ground-truth depth and class buffers are read only.
 float reach=min(2.85f,.38f+.129f*d);
 int r=min(edge,max(2,min(20,(int)(.23f*fy*reach/d+.5f))));
 int l=max(1,(int)(r*.27f+.5f));
 int t=max(1,(int)(r*.64f+.5f));
 float far=1.f/(reach*reach);
 #define pair(i,j,scale) (horizon(k,(i),(j),d,u,v,n,far*scale)+horizon(k,-(i),-(j),d,u,v,n,far*scale))
 float occlusion=pair(l,0,5)+pair(0,l,5)+pair(t,t,1)+pair(t,-t,1);
 if(high)occlusion+=pair(r,0,1)+pair(0,r,1);
 #undef pair
 return min(.39f,occlusion*(high?.099f:.144f))*sat((52.f-d)*.065f);
}
static inline float range(float x){return min(255.f,max(0.f,x));}
// World-locked rain patches. Reconstruct view rays from the same Z used by the sensor.
static inline float hash(int x,int y){
 u32 a=(u32)x*1664525u+(u32)y*1013904223u;a=(a^(a>>16))*2246822519u;a^=a>>13;
 return (a&65535)*(1.f/65536);
}
static inline float noise(float u,float v){
 int x=(int)fl(u),y=(int)fl(v);float a=grad(u-x),b=grad(v-y);
 return lerp(lerp(hash(x,y),hash(x+1,y),a),lerp(hash(x,y+1),hash(x+1,y+1),a),b);
}
static inline P rgb(u32 p){return (P){p&255,p>>8&255,p>>16&255};}
static inline float soft(float c){
 if(c<207)return c;
 return 207+48*(c-207)/(c-159);
}
static inline P reflection(int i,int j,float d,float u,float v,float dotY,float wave,int high){
 // Reflect the viewing direction in the plane, project to the top of the image.
 // March along the projected segment in reciprocal depth to find the first visible surface.
 float dz=1+2.f*dotY*m[6];
 float dx=(-2.f*dotY*m[4]+u*(1-dz))/dz*fx;
 float dy=(2.f*dotY*m[5]+v*(1-dz))/dz*fy;
 float frac=sat(1-d/(d+75.f));
 float t=.016f,prev=0;
 int sx=i,sy=j;
 for(int a=0;a<(high?17:10);a++){
  t+=high?.023f+.0048f*a:.04f+.012f*a;
  if(t>frac)t=frac;
  int x=(int)(i+.5f+t*dx),y=(int)(j+.5f+t*dy);
  if(x<2||x>=W-2||y<3||y>=H-3)break;
  sx=x;sy=y;int idx=y*W+x;
  if(depth[idx]*d>1-t+.002f&&labels[idx]>5){
   for(int r=0;r<3;r++){
    float f=(t+prev)*.5f;
    int xx=(int)(i+.5f+dx*f),yy=(int)(j+.5f+dy*f);
    if(depth[yy*W+xx]*d>1-f+.002f){t=f;sx=xx;sy=yy;}else prev=f;
   }
   break;
  }
  if(t>=frac)break;
  prev=t;
 }
 int k=min(H-4,max(3,sy+(int)(wave*fy*.009f*t)))*W+min(W-3,max(2,sx));
 P p=rgb(average4(screen[k-W],screen[k+1],screen[k-1],screen[k+W]));
 return p;
}
// Ambient occlusion is applied to RGB after opaque geometry and cutout shadows.
// Preserve sharp labels and unprocessed sensor depths even at glass edges.
export(finish) void finish(int high,int optics){

 for(int j=0;j<H;j++){
  float v=(j+.5f-H*.5f)/fy;
  for(int i=0;i<W;i++){
   int k=j*W+i;float q=depth[k];u32 p=screen[k];
   float r=p&255,g=(p>>8)&255,b=(p>>16)&255;
   int tag=labels[k];
   float u=(i+.5f-W*.5f)/fx;
   float edge=1.f-(optics?.076f:.013f)*sat(.74f*(u*u+v*v));
   float d=q>0?1/q:50000;
   float ao=ambient(k,i,j,d,q,u,v,high);
   float dotY=m[4]*u-m[5]*v-m[6];
   float rayX=m[0]*u-m[1]*v-m[2],rayZ=m[8]*u-m[9]*v-m[10];
   float mu=max(0,(rayX*sx+dotY+rayZ*sz)*sn/sq(1+u*u+v*v));
   float m2=mu*mu,m4=m2*m2,m8=m4*m4;
   if(weather==1){
    // Soft solar halo, occluded by foreground geometry. A cool sky still
    // contributes light to surfaces facing away from the setting sun.
    float m16=m8*m8,m32=m16*m16,m64=m32*m32;
    float halo=(m8*19+m64*66+m64*m64*m64*107)*sat(d*.0065f);
    if(tag==0){
      halo+=grad((mu-.999915f)*17600.f)*202;
      r+=halo;g+=halo*.7f;b+=halo*.42f;
    }else{
      r=r*1.014f+halo+2;g=g*.952f+halo*.59f;b=b*.908f+halo*.36f+3;
    }
    if(tag==14){
      float z=pz+d*rayZ+48.f,x=px+d*rayX-3.f,y=py+d*dotY-plinth;
      // Warm upward pools on the granite plinth and a dim wider wash
      // illuminating the bronze. Keep lettering dark through albedo.
      if(__builtin_fabsf(x)<6&&__builtin_fabsf(z)<5.1f&&y>0&&y<12){
        float h=max(0,y-.73f),t=x-1.35f*fl(x/1.35f+.5f);
        float spot=1/(1+14*t*t/(.29f+h)+1.85f*h*h);
        float wash=grad((z-3.84f)*4)*grad((5.1f-z)*2.6f)*grad((y-.4f)*4);
        float key=wash*(1.62f*spot+.112f*grad((4.f-y)*.31f))+
           grad((y-3.6f)*1.4f)*grad((z+2.6f)*.305f)*.83f;
        r*=1+1.19f*key;g*=1+1.04f*key;b*=1+.60f*key;
      }
    }
   } else if(weather==2){
    r*=.976f;g*=.991f;b=b*.996f+1;
    if((tag>=1&&tag<=5||tag==8)&&q>.012f&&dotY<-.009f&&1+2.f*dotY*m[6]>.25f){
     float x=px+d*rayX,z=pz+d*rayZ;
     float wave=noise(x*23.f,z*20.f)-.5f;
     float patch=.63f*noise(x*.69f,z*.8f)+.24f*noise(x*2.54f,z*2.78f)+.13f*noise(x*8.25f,z*7.1f);
     float wet=tag==8?1:grad((patch+wave*.05f-.416f)*6.8f);
     float f=sat(1.f+dotY/sq(1+u*u+v*v));
     float strength=(.068f+.35f*f*f*f+.428f*wet*f)*(tag==5||tag==4?.66f:1.f);
     P h=reflection(i,j,d,u,v,dotY,wave*(3.2f-2.3f*wet),high);
     float wetbase=.84f-.159f*wet;
     r=lerp(r*wetbase,h.x*.86f+6,strength);
     g=lerp(g*wetbase,h.y*.92f+7,strength);
     b=lerp(b*wetbase,h.z*.99f+8,strength);
    }
   } else if(!indoors){
    float haze=m8*sat(d*.0095f)*24.f;
    if(tag==0)haze+=grad((mu-.999915f)*17600.f)*96.f;
    r+=haze;g+=haze*.94f;b+=haze*.78f;
    // Grazing-angle sky sheen on sunlit aggregate. This is intentionally
    // restrained on diffuse paint and excluded from side faces.
    if(tag>=1&&tag<=5&&dotY<-.012f&&d<65){
      float fringe=sat(1+dotY/sq(1+u*u+v*v));
      float sheen=fringe*fringe*grad(g/145.f)*(tag==2?21.f:9.f);
      r+=sheen*.74f;g+=sheen*.84f;b+=sheen;
    }
   }
   // A restrained day-sky contribution on glazing. Gate on the colour
   // of each actual facade texel, then vary by pane rather than by pixel.
   if(tag==9 && !indoors && d<230 && weather!=1 && b>r+5.f){
     float wx=px+rayX*d, wy=py+dotY*d, wz=pz+rayZ*d;
     float pane=hash((int)fl((wx+wz)/1.86f),(int)fl(wy/3.69f));
     float vertical=sat(dotY+.06f+.053f*(pane-.5f));
     float gl=grad((b-r-5.f)/28.f)*(.074f+.34f*vertical)*grad((230.f-d)/94.f);
     float ribbon=1-.39f*grad((noise(wx*.042f+wz*.035f,wy*.018f)-.41f)*6.f);
     float spec=gl*ribbon*(weather==2?.74f:1.f);
     r=lerp(r,141.f,spec);g=lerp(g,184.f,spec);b=lerp(b,220.f,spec);
   }
   // Brass has a warm, broad lobe with weathering, granite stays matte.
   if(tag==14 && !indoors && d<66 && weather==0 && r>b+14.f){
     float metallic=grad((r-b-14.f)/34.f);
     float shine=metallic*grad((g-39.f)/115.f);
     float patina=noise((px+rayX*d)*7.4f,(py+dotY*d)*9.2f)-.5f;
     r+=shine*(31+13*patina);g+=shine*(22+11*patina);b+=shine*11;
   }
   if(illumination && d<150){
     P field=ambience(px+rayX*d,py+dotY*d,pz+rayZ*d);
     float blend=grad((150.f-d)/42.f);
     float lost=field.x*grad((6.3f-field.z)/6.15f)*blend;
     r*=1-.263f*lost;g*=1-.245f*lost;b*=1-.217f*lost;
     if(weather==1){
       float lamp=field.y*grad((6.3f-field.z)/4.3f)*blend;
       r+=lamp*(.38f*r+27);g+=lamp*(.23f*g+17);b+=lamp*(.11f*b+8);
       if(tag==11&&__builtin_fabsf(field.z-6.295f)<.13f&&field.y>.87f&&g>108){
        r+=134;g+=108;b+=65;
       }
     }
   }
   // A small field of cloud shadows tied to the simulation world.
   if(!indoors && d<38.f && dotY<-.01f && weather==0 && (tag==1||tag==3)){
     float c=grad((noise((px+rayX*d)*.057f,(pz+rayZ*d)*.14f)-.28f)/.54f);
     float diffuse=lerp(.911f,1.015f,c);
     r*=diffuse;g*=diffuse;b*=diffuse;
   }
   if(!indoors && tag==10){
     // Leaves in indirect light are cooler, while most direct transmission
     // comes from the upper hemisphere, not a constant bright yellow fringe.
     float bright=grad((g-49.f)/133.f);
     r*=.791f+.071f*bright;g*=.858f+.051f*bright;b*=.992f;
   }
   float luma=.22f*r+.65f*g+.13f*b;
   float fill=1-grad(luma/142.f);
   // Broad, non-repeating mineral colour variation. The field is anchored
   // in metres so it stays registered between the eyes and the depth map.
   float wear=1;
   if((tag==3||tag==2||tag==1)&&q>.024f&&dotY<-.01f){
    float x=(px+d*rayX),z=(pz+d*rayZ);
    float drift=noise(x*.26f,z*.23f);
    wear+=.047f*(drift-.5f);
    if(high)wear+=.028f*(noise(x*.93f,z*1.13f)-.5f);
   }
   float mult=edge*(1-ao)*wear;
   if(!indoors){
    // Chroma compression in the shoulder avoids exaggerated foliage,
    // skin and road paint when they intersect a hard sun patch.
    float satc=1.f-(tag==10?.225f:.077f)-.135f*grad((luma-180.f)/71.f);
    r=lerp(luma,r,satc);g=lerp(luma,g,satc);b=lerp(luma,b,satc);
   }
   float contrast=optics?1.086f:1.052f;
   float red=(r*contrast-9.f+fill*2.5f)*mult;
   float green=(g*contrast-9.f+fill*5.5f)*mult;
   float blue=(b*contrast-10.f+fill*6.5f)*mult+ao*4;
   graded[k]=pack(range(soft(red)),range(soft(green)),range(soft(blue)));
  }
 }
 // Reduce sub-pixel shimmer at silhouettes. The depth / label planes never pass
 // through this screen-space filter and sensor pixels skip it as well.
 for(int j=0;j<H;j++)for(int i=0;i<W;i++){
  int k=j*W+i;u32 c=graded[k];
  if(optics&&j&&i&&j<H-1&&i<W-1){
   u32 a=graded[k-1],b=graded[k+1],d=graded[k-W],e=graded[k+W];
   int g=(c>>8)&255;
   int x=__builtin_abs((int)(a>>8&255)-(int)(b>>8&255)),y=__builtin_abs((int)(d>>8&255)-(int)(e>>8&255));
   int u=__builtin_abs((int)(a>>8&255)+(int)(b>>8&255)-2*g);
   int v=__builtin_abs((int)(d>>8&255)+(int)(e>>8&255)-2*g);
   if(x+y+u+v>32){
    u32 along=line(a,b,128),across=line(d,e,128);
    c=line(c,line(along,across,x>y?174:82),min(154,(x+y+u+v)/2));
   }
  }
  screen[k]=c;
 }
}

// A separate contact term anchors the tyres and feet when the directional
// shadow falls beyond its tile or is occluded by a much taller building.
export(contact) void contact(float x,float y,float z,float w,float l,float co,float si){
 P a=transform(m,x,y,z);
 float d=-a.z;
 if(d<=.16f)return;
 float span=max(w,l)*.52f;
 float cx=W*.5f+a.x*fx/d,cy=H*.5f-a.y*fy/d;
 float size=fx*span*1.57f/max(d-span,.12f);
 int left=max(0,cx-size),right=min(W-1,cx+size);
 int top=max(0,cy-size),bottom=min(H-1,cy+size);
 float iw=2.f/w,il=2.f/l;
 for(int j=top;j<=bottom;j++)for(int i=left;i<=right;i++){
  int k=j*W+i; if(labels[k]>7||!depth[k])continue;
  float t=1/depth[k],X=(i+.5f-W*.5f)*t/fx,Y=(H*.5f-j-.5f)*t/fy;
  float dy=py-y+m[4]*X+m[5]*Y-m[6]*t;
  if(__builtin_fabsf(dy)>.32f)continue;
  float dx=px-x+m[0]*X+m[1]*Y-m[2]*t;
  float dz=pz-z+m[8]*X+m[9]*Y-m[10]*t;
  float u=(dx*co-dz*si)*iw,v=(dx*si+dz*co)*il;
  float shade=grad(1-u*u)*grad(1-v*v);
  if(w<1.55f)shade*=.38f+.57f*grad(1-u*u*4.8f-v*v*2.9f);
  else shade=max(shade*.82f,grad(1.f-u*u*1.78f)*grad(1.f-v*v*1.28f));
  shade*=1-grad(__builtin_fabsf(dy)*3.125f);
  if(shade>0){
    P p=rgb(screen[k]);
    screen[k]=pack(p.x*(1-.53f*shade),p.y*(1-.48f*shade),p.z*(1-.435f*shade));
  }
 }
}
