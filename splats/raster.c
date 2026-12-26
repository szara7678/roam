// Standalone covariance splat rasterizer. Camera basis = right, down, forward.
// Standard 32-byte splats. Projection Jacobian J gives J R diag(s)^2 R^T J^T.
// Pixel colors use front-to-back transmittance in the source image space.
#define API(x) __attribute__((export_name(#x)))
typedef unsigned int U;
typedef unsigned char B;
typedef struct {float x,y,z;} V;
typedef struct {V p; float s[3]; B c[4],q[4];} Raw;
typedef struct {V p; V axis[3];B c[4];} Gaussian;
typedef struct {float x,y,a,b,c,amp; U next,idx;int x0,x1,y0,y1;} Ellipse;
typedef struct {float r,g,b,t;} Color;
static float table[1024];
static U list[16384];
static V eye[4];
static inline float dot(V a,V b){return a.x*b.x+a.y*b.y+a.z*b.z;}
static inline V scale(V a,float f){return (V){a.x*f,a.y*f,a.z*f};}
static inline V sub(V a,V b){return (V){a.x-b.x,a.y-b.y,a.z-b.z};}
static inline float min(float a,float b){return a<b?a:b;}
static inline float max(float a,float b){return a>b?a:b;}
#define sqrt __builtin_sqrtf
static Gaussian *gs;
static Ellipse *cache;
static U n;
static Color *img;
API(camera) U camera(){return (U)eye;}
API(load) U load(Raw *src,U count){
  n=count;gs=(Gaussian*)(src+n);cache=(Ellipse*)(gs+n);img=(Color*)(cache+n+1);
  float e=1.f;
  for(int i=0;i<1024;i++){table[i]=e;e*=.99501247919f;}
  for(U i=0;i<count;i++){
    Raw g=src[i];
    Gaussian *p=gs+i;
    if(!(dot(g.p,g.p)<1e12f && g.s[0]>0 && g.s[1]>0 && g.s[2]>0 && g.s[0]<1e5f && g.s[1]<1e5f && g.s[2]<1e5f))return 0;
    p->p=g.p;
    for(int j=0;j<4;j++)p->c[j]=g.c[j];
    float w=g.q[0]-128,x=g.q[1]-128,y=g.q[2]-128,z=g.q[3]-128;
    float k=2.f/max(1,w*w+x*x+y*y+z*z);
    p->axis[0]=scale((V){1-k*(y*y+z*z),k*(x*y+w*z),k*(x*z-w*y)},g.s[0]);
    p->axis[1]=scale((V){k*(x*y-w*z),1-k*(x*x+z*z),k*(y*z+w*x)},g.s[1]);
    p->axis[2]=scale((V){k*(x*z+w*y),k*(y*z-w*x),1-k*(x*x+y*y)},g.s[2]);
  }
  return (U)img;
}
API(draw) U draw(int W,int H,float f,int aa,int points){
  const int px=W*H;
  for(int j=0;j<16384;j++)list[j]=0;
  for(int i=0;i<px;i++)img[i]=(Color){0,0,0,1};
  U used=0;
  for(U i=0;i<n;i++){
    Gaussian *g=gs+i;
    V delta=sub(g->p,eye[0]);
    float z=dot(eye[3],delta);
    if(z<.12f||g->c[3]==0)continue;
    float fac=f/z,u=dot(eye[1],delta)/z,v=dot(eye[2],delta)/z;
    float x=u*f+W*.5f,y=v*f+H*.5f;
    if(x<-.4f*W||x>1.4f*W||y<-.5f*H||y>H*1.5f)continue;
    V jx=scale(sub(eye[1],scale(eye[3],u)),fac),jy=scale(sub(eye[2],scale(eye[3],v)),fac);
    float a=0,b=0,c=0;
    for(int k=0;k<3;k++){
      float m=dot(jx,g->axis[k]),q=dot(jy,g->axis[k]);
      a+=m*m;b+=m*q;c+=q*q;
    }
    float alpha=g->c[3]/255.f;
    float raw=a*c-b*b;
    a+=.30f;c+=.30f;
    float det=a*c-b*b;
    if(!(det>0))continue;
    if(aa)alpha*=sqrt(max(0,raw/det));
    if(points){a=c=.22f;b=0;det=a*c;alpha=.95f;}
    if(alpha<.0035f)continue;
    float rx=min(.6f*W,3.1f*sqrt(a)),ry=min(.7f*H,3.1f*sqrt(c));
    int x0=max(0,x-rx),x1=min(W,x+rx+1),y0=max(0,y-ry),y1=min(H,y+ry+1);
    if(x1<=x0||y1<=y0)continue;
    U bucket=(U)(16383.f*z/(z+12.f));
    ++used;
    cache[used]=(Ellipse){x-.5f,y-.5f,c/det,-2*b/det,a/det,alpha,list[bucket],i,x0,x1,y0,y1};
    list[bucket]=used;
  }
  for(int k=0;k<16384;k++)for(U i=list[k];i;i=cache[i].next){
    Ellipse e=cache[i];B *rgb=gs[e.idx].c;
    for(int j=e.y0;j<e.y1;j++){
      Color *cursor=img+j*W;
      float dy=j-e.y,y2=e.c*dy*dy,xy=e.b*dy;
      for(int h=e.x0;h<e.x1;h++){
        Color *p=cursor+h;
        if(p->t<.003f)continue;
        float dx=h-e.x;float power=(e.a*dx+xy)*dx+y2;
        if(power>=10.2f)continue;
        float wt=p->t*e.amp*table[(int)(max(0,power)*100)];
        p->r+=wt*rgb[0];p->g+=wt*rgb[1];p->b+=wt*rgb[2];p->t-=wt;
      }
    }
  }
  U *out=(U*)(img+px);
  for(int j=0;j<px;j++){
    Color v=img[j];float remain=points?0:v.t;
    U r=min(255,v.r+remain*149+.5f),g=min(255,v.g+remain*177+.5f),b=min(255,v.b+remain*197+.5f);
    out[j]=0xff000000|(b<<16)|(g<<8)|r;
  }
  return (U)out;
}
