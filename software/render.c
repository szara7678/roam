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
static int weather;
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
  float A=(px+m[0]*X+m[1]*Y-m[2]*d-sx*y-ox)*(SM/48.f)-.5f;
  float B=(pz+m[8]*X+m[9]*Y-m[10]*d-sz*y-oz)*(SM/48.f)-.5f;
  int a=(int)A,b=(int)B;if(a<0||a>=SM-1||b<0||b>=SM-1)continue;
  int k0=b*SM+a;
  #define obscured(n) ((float)(light[k0+(n)]>y+.11f&&sprior[k0+(n)]<=y+.11f))
  float x0=lerp(obscured(0),obscured(1),A-a);
  float x1=lerp(obscured(SM),obscured(SM+1),A-a);
  float q=lerp(x0,x1,B-b)*(weather==2?.13f:.37f);
  if(q>0.f){u32 p=screen[k];screen[k]=pack((p&255)*(1-q),((p>>8)&255)*(1-.94f*q),((p>>16)&255)*(1-.81f*q));}
  #undef obscured
 }
}
export(frame) u32* frame(){return screen;}
export(view) float* view(){return m;}
export(object) float* object(){return model;}
static inline float grad(float x){x=sat(x);return x*x*(3-2*x);}
export(begin) void begin(int w,int h,float f,float x,float y,float z,float pitch,int indoor,int off,u32 *sky,int photo,int mode){
 weather=mode;sx=mode==1?1.29f:.73846f;sz=mode==1?-1.78f:.49231f;sn=1/sq(1+sx*sx+sz*sz);
 W=w;H=h;fx=fy=f;px=x;py=y;pz=z;ox=x-sx*y-24;oz=z-sz*y-24;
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
static inline void shadow(P a,P b,P c){
 float ax=(a.x-sx*a.y-ox)*(SM/48.f),ay=(a.z-sz*a.y-oz)*(SM/48.f);
 float bx=(b.x-sx*b.y-ox)*(SM/48.f),by=(b.z-sz*b.y-oz)*(SM/48.f);
 float cx=(c.x-sx*c.y-ox)*(SM/48.f),cy=(c.z-sz*c.y-oz)*(SM/48.f);
 int x0=max(0,min(ax,min(bx,cx))),x1=min(SM-1,max(ax,max(bx,cx)));
 int y0=max(0,min(ay,min(by,cy))),y1=min(SM-1,max(ay,max(by,cy)));
 if(x0>x1||y0>y1)return;
 float dx=bx-ax,dy=by-ay,ex=cx-ax,ey=cy-ay,det=(dx*ey-dy*ex);
 if(__builtin_fabsf(det)<.015f)return;
 float q=1.f/det;
 for(int j=y0;j<=y1;j++)for(int i=x0;i<=x1;i++){
  float u=((i+.5f-ax)*ey-(j+.5f-ay)*ex)*q,v=((j+.5f-ay)*dx-(i+.5f-ax)*dy)*q;
  if(u<0||v<0||u+v>1)continue;
  int ix=j*SM+i;
  light[ix]=max(light[ix],a.y+u*(b.y-a.y)+v*(c.y-a.y));
 }
}
static float sun(float x,float y,float z){
 float U=(x-y*sx-ox)*(SM/48.f)-.5f,V=(z-y*sz-oz)*(SM/48.f)-.5f;
 int u=(int)U,v=(int)V;
 if(u<=0||v<=0||u>=SM-1||v>=SM-1)return 1;
 int i=v*SM+u;
 y+=.11f;
 float a=lerp((float)(light[i]>y),(float)(light[i+1]>y),U-u);
 float b=lerp((float)(light[i+SM]>y),(float)(light[i+SM+1]>y),U-u);
 return 1-(weather==2?.13f:.37f)*lerp(a,b,V-v);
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
    int xx=(int)((tu-fl(tu))*tw),yy=(int)((tv-fl(tv))*th);
    u32 color=tex[(yy%th)*tw+(xx%tw)];
    if((color>>24)<100)continue;
    rr*=((color&255)/255.f);gg*=(((color>>8)&255)/255.f);bb*=(((color>>16)&255)/255.f);
   }
   depth[k]=iz;labels[k]=(unsigned char)(flags>>8);
   if(dist<68.f&&!(flags&1)){
    float X=(i+.5f-W*.5f)*dist/fx,Y=(H*.5f-j-.5f)*dist/fy;
    float shade=sun(px+m[0]*X+m[1]*Y-m[2]*dist,py+m[4]*X+m[5]*Y-m[6]*dist,pz+m[8]*X+m[9]*Y-m[10]*dist);
    rr*=shade;gg*=.06f+.94f*shade;bb*=.19f+.81f*shade;
   }
   float fog=flags&2?0:sat(dist*dist/((weather==2?74000.f:168000.f)+dist*dist));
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
  if(!pass){shadow(a,b,c);continue;}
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
   L=weather==2?.78f+diff*.11f+ny*inv*.061f:.714f+diff*.434f+ny*inv*.073f;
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
export(finish) void finish(int high){
 int radius=max(2,min(7,H/116));
 for(int j=0;j<H;j++){
  float v=(j+.5f-H*.5f)/fy;
  for(int i=0;i<W;i++){
   int k=j*W+i;float q=depth[k];u32 p=screen[k];
   float r=p&255,g=(p>>8)&255,b=(p>>16)&255;
   int tag=labels[k];
   if(q<=0)continue;
   float u=(i+.5f-W*.5f)/fx;
   float edge=1.f-.052f*(u*u+v*v);
   float ao=0;
   if(q>.027f&&j>=radius&&i>=radius&&j<H-radius&&i<W-radius){
    float z=1/q,t=z*z/max(.084f,min(.85f,z*radius*3.8f/fy));
    ao=cavity(k,radius,q,t)+cavity(k,radius*W,q,t);
    if(high)ao+=.66f*(cavity(k,radius*(W+1),q,t)+cavity(k,radius*(W-1),q,t));
    ao*=high?.091f:.126f;
   }
   if(weather==1){
    float light=grad((g-52.f)/155.f);
    r=r*(.97f+.25f*light)+10.f;g=g*(.89f+.075f*light)+2.f;b=b*(.91f-.22f*light)+6.f;
    if(tag==9&&b>r+7&&g>64){r+=16;g+=6;}
   } else if(weather==2){
    r*=.879f;g*=.952f;b=b*1.021f+4;
    if((tag==2||tag==3||tag==1||tag==5||tag==4)&&q>.018f){
     // Reflect the view ray about local up, reproject and blur the source.
     float dotY=m[4]*u-m[5]*v-m[6],dz=1.f-2.f*dotY*(-m[6]);
     float t=sat(1.f+dotY);
     float strength=(tag==2?.37f:.19f)*t*t;
     if(dz>.1f&&dotY<-.01f){
      int x=(int)(W*.5f+fx*(u-2.f*dotY*m[4])/dz), y=(int)(H*.5f+fy*(v+2.f*dotY*m[5])/dz);
      float R=171,G=193,B=209;
      if(x>=1&&x<W-1&&y>1&&y<j-1){
       int a=y*W+x;
       u32 p1=screen[a],p2=screen[a-W-1],p3=screen[a+W+1];
       R=((p1&255)+(p2&255)+(p3&255))/3.f;
       G=(((p1>>8)&255)+((p2>>8)&255)+((p3>>8)&255))/3.f;
       B=(((p1>>16)&255)+((p2>>16)&255)+((p3>>16)&255))/3.f;
      }
      r=lerp(r*.84f,R,strength);g=lerp(g*.85f,G,strength);b=lerp(b*.86f,B,strength);
     }
    }
   } else {
    r*=1.017f;g*=1.008f;b*=.994f;
   }
   float mult=edge*(1-ao);
   screen[k]=pack(range((r*1.055f-5)*mult),range((g*1.053f-4)*mult),range((b*1.038f-1)*mult+ao*7.f));
  }
 }
}
