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
static float sx,sz,sn;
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
  float q=lerp(x0,x1,B-b)*(weather==2?.19f:weather==1?.51f:.445f);
  if(q>0.f){u32 p=screen[k];screen[k]=pack((p&255)*(1-q),((p>>8)&255)*(1-.94f*q),((p>>16)&255)*(1-.81f*q));}
  #undef obscured
 }
}
export(frame) u32* frame(){return screen;}
export(view) float* view(){return m;}
export(object) float* object(){return model;}
static inline float grad(float x){x=sat(x);return x*x*(3-2*x);}
export(begin) void begin(int w,int h,float f,float x,float y,float z,float pitch,int indoor,int off,u32 *sky,int photo,int mode){
 indoors=indoor;weather=mode;sx=mode==1?2.22f:.815f;sz=mode==1?-2.96f:.55f;sn=1/sq(1+sx*sx+sz*sz);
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
     float a=t/(1.f+.265f*t*t);
     float alt=u/sq(1+t*t+u*u);
     int xx=((int)(1024.f+off+a*325.949f))&2047;
     int yy=(int)(512.f-325.949f*max(0,alt)*(1.f+.24f*alt*alt));
     u32 c=sky[2048*yy+xx];float blend=grad((alt-.006f)*(weather==1?14.f:7.35f));
     screen[k]=pack(lerp((weather==1?255.f:217.f),(c&255),blend),lerp((weather==1?206.f:230.f),((c>>8)&255),blend),lerp((weather==1?159.f:239.f),((c>>16)&255),blend));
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
 if(u<=0||v<=0||u>=SM-1||v>=SM-1)return 1;
 int i=v*SM+u;
 y+=.11f;
 float a=lerp((float)(light[i]>y),(float)(light[i+1]>y),U-u);
 float b=lerp((float)(light[i+SM]>y),(float)(light[i+SM+1]>y),U-u);
 float contact=lerp(a,b,V-v);
 if(u>2&&v>2&&u<SM-3&&v<SM-3){
  float blur=(light[i-SM]>y)+(light[i-1]>y)+(light[i+2]>y)+(light[i+SM*2]>y)
    +(light[i-SM+1]>y)+(light[i+SM-1]>y)+(light[i+SM+2]>y)+(light[i+SM*2+1]>y);
  contact=.58f*contact+.0525f*blur;
 }
 return 1-(weather==2?.19f:weather==1?.51f:.445f)*contact;
}
static void raster(S a,S b,S c,float r,float g,float bl,u32* tex,int tw,int th,int flags){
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
    rr*=shade;gg*=.06f+.94f*shade;bb*=.19f+.81f*shade;
   }
   float dd=dist*(weather==2?.0052f:weather==1?.0043f:.00327f);
   float fog=flags&2?0:sat(dd*(dd+.28f)/(1.f+dd*(dd+.28f)));
   screen[k]=pack(min(255,lerp(rr,weather==1?246.f:205.f,fog)),min(255,lerp(gg,weather==1?211.f:225.f,fog)),min(255,lerp(bb,weather==1?188.f:236.f,fog)));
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
  float L=1;
  if(!(flags&1)){
   float x=b.x-a.x,y=b.y-a.y,z=b.z-a.z,X=c.x-a.x,Y=c.y-a.y,Z=c.z-a.z;
   float nx=y*Z-z*Y,ny=z*X-x*Z,nz=x*Y-y*X;
   float f=nx*(px-a.x)+ny*(py-a.y)+nz*(pz-a.z)>0?1:-1;
   if((flags&4)&&f<0)continue;
   float inv=f/sq(max(1e-15f,nx*nx+ny*ny+nz*nz));
   float diff=max(0,((nx*sx+ny+nz*sz)*sn)*inv);
   L=weather==2?.787f+diff*.145f+ny*inv*.084f:
      weather==1?.70f+diff*.69f+ny*inv*.153f:.681f+diff*.516f+ny*inv*.136f;
  }
  int j=ia*3;
  float r=sq(max(0,co[j]))*255*L,g=sq(max(0,co[j+1]))*255*L,b2=sq(max(0,co[j+2]))*255*L;
  if(!clipped){raster(u,q,s,r,g,b2,tex,tw,th,flags);continue;}
  V pts[4];int cnt=0;
  for(int k=0;k<3;k++){
   int a=ix[i+k],b=ix[i+(k+1)%3];P t=camera[a],d=camera[b];
   float U=uv?uv[a*2]:0,T=uv?uv[a*2+1]:0;
   if(t.z>=.06f)pts[cnt++]=(V){t.x,t.y,t.z,U,T};
   if((t.z>=.06f)!=(d.z>=.06f)){
    float l=(.06f-t.z)/(d.z-t.z);
    pts[cnt++]=(V){lerp(t.x,d.x,l),lerp(t.y,d.y,l),.06f,uv?lerp(U,uv[b*2],l):0,uv?lerp(T,uv[b*2+1],l):0};
   }
  }
  for(int k=2;k<cnt;k++)raster(proj(pts[0]),proj(pts[k-1]),proj(pts[k]),r,g,b2,tex,tw,th,flags);
 }
}

// Symmetric inverse-depth gradients cancel on a planar surface. Fade the
// discontinuity test out at large gaps to avoid outlines along the skyline.
static inline float cavity(int k,int offset,float q,float size){
 float a=(depth[k+offset]-q)*size,b=(depth[k-offset]-q)*size;
 return sat((a+b-.06f)*1.8f)*sat(2.2f-max(a,b));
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
// Symmetric inverse-depth taps approximate small and large contact shadows.
// Preserve sharp labels and unprocessed sensor depths even at glass edges.
export(finish) void finish(int high,int optics){
 int radius=max(2,min(7,H/141));
 for(int j=0;j<H;j++){
  float v=(j+.5f-H*.5f)/fy;
  for(int i=0;i<W;i++){
   int k=j*W+i;float q=depth[k];u32 p=screen[k];
   float r=p&255,g=(p>>8)&255,b=(p>>16)&255;
   int tag=labels[k];
   float u=(i+.5f-W*.5f)/fx;
   float edge=1.f-(optics?.107f:.035f)*(u*u+v*v);
   float ao=0,d=q>0?1/q:50000;
   if(q>.018f&&j>=radius&&i>=radius&&j<H-radius&&i<W-radius){
    float t=d*d/max(.084f,min(1.25f,d*radius*4.5f/fy));
    ao=cavity(k,radius,q,t)+cavity(k,radius*W,q,t);
    if(high)ao+=.6f*(cavity(k,radius*(W+1),q,t)+cavity(k,radius*(W-1),q,t));
    ao*=high?.095f:.13f;
    int l=radius*3;
    if(high&&j>=l&&j<H-l&&i>=l&&i<W-l)
      ao+=.068f*(cavity(k,l,q,t*.32f)+cavity(k,l*W,q,t*.32f));
   }
   float dotY=m[4]*u-m[5]*v-m[6];
   float rayX=m[0]*u-m[1]*v-m[2],rayZ=m[8]*u-m[9]*v-m[10];
   float mu=max(0,(rayX*sx+dotY+rayZ*sz)*sn/sq(1+u*u+v*v));
   float m2=mu*mu,m4=m2*m2,m8=m4*m4;
   if(weather==1){
    float l=grad((g-52.f)/157.f);
    float warm=m8*(.15f+.85f*sat(d/75.f));
    r=r*(.91f+.30f*l)+9.f+warm*54;g=g*(.874f+.118f*l)+2.f+warm*30;b=b*(.967f-.239f*l)+7.f+warm*12;
    if(tag==9&&b>r+7&&g>64){r+=16;g+=6;}
   } else if(weather==2){
    r*=.91f;g*=.961f;b=b*1.012f+2;
    if((tag>=1&&tag<=5||tag==8)&&q>.012f&&dotY<-.009f&&1+2.f*dotY*m[6]>.25f){
     float x=px+d*rayX,z=pz+d*rayZ;
     float wave=noise(x*23.f,z*20.f)-.5f;
     float patch=.63f*noise(x*.69f,z*.8f)+.24f*noise(x*2.54f,z*2.78f)+.13f*noise(x*8.25f,z*7.1f);
     float wet=tag==8?1:grad((patch+wave*.05f-.453f)*6.25f);
     float f=sat(1.f+dotY/sq(1+u*u+v*v));
     float strength=(.063f+.218f*f*f*f+.352f*wet*f)*(tag==5||tag==4?.69f:1.f);
     P h=reflection(i,j,d,u,v,dotY,wave*(3.2f-2.3f*wet),high);
     float wetbase=.83f-.208f*wet;
     r=lerp(r*wetbase,h.x*.86f+6,strength);
     g=lerp(g*wetbase,h.y*.92f+7,strength);
     b=lerp(b*wetbase,h.z*.99f+8,strength);
    }
   } else if(!indoors){
    float haze=m8*sat(d*.012f)*25.f;
    r=r*1.025f+haze;g=g*1.012f+haze*.92f;b=b*.99f+haze*.78f;
   }
   float luma=.22f*r+.65f*g+.13f*b;
   float fill=1-grad(luma/142.f);
   float mult=edge*(1-ao);
   float contrast=optics?1.096f:1.028f;
   float red=(r*contrast-10.f+fill*5)*mult;
   float green=(g*contrast-10.f+fill*9)*mult;
   float blue=(b*contrast-9.f+fill*14)*mult+ao*5;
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
   if(x+y+u+v>48){
    u32 along=line(a,b,128),across=line(d,e,128);
    c=line(c,line(along,across,x>y?174:82),min(120,(x+y+u+v)/3));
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
  if(shade>0){
    P p=rgb(screen[k]);
    screen[k]=pack(p.x*(1-.53f*shade),p.y*(1-.48f*shade),p.z*(1-.435f*shade));
  }
 }
}
