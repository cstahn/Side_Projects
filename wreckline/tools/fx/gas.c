/* The heavy inner loops of gas.py: a small solver for smoke and fire. Built by gas.py itself:
   gcc -O3 -march=native -fopenmp -shared -fPIC gas.c -o gas.so -lm
   Fields are float [nz][ny][nx], x runs fastest, z is up. Velocities are in cells per second and live in the middle of the cells. */
#include <math.h>
#include <stdlib.h>
#include <string.h>
#define I(x,y,z) ((size_t)(z)*ny*nx+(size_t)(y)*nx+(x))
static inline int cl(int a,int n){ return a<0?0:a>=n?n-1:a; }
static inline float tri(const float*f,int nx,int ny,int nz,float x,float y,float z,float*lo,float*hi){
  x=x<0?0:x>nx-1.001f?nx-1.001f:x; y=y<0?0:y>ny-1.001f?ny-1.001f:y; z=z<0?0:z>nz-1.001f?nz-1.001f:z;
  int i=(int)x,j=(int)y,k=(int)z; float u=x-i,v=y-j,w=z-k; const float*p=f+I(i,j,k); size_t Y=nx,Z=(size_t)nx*ny;
  float a=p[0],b=p[1],c=p[Y],d=p[Y+1],e=p[Z],g=p[Z+1],h=p[Z+Y],q=p[Z+Y+1];
  if(lo){ float m=a,M=a; 
    if(b<m)m=b; if(b>M)M=b; if(c<m)m=c; if(c>M)M=c; if(d<m)m=d; if(d>M)M=d; if(e<m)m=e; if(e>M)M=e; if(g<m)m=g; if(g>M)M=g; if(h<m)m=h; if(h>M)M=h; if(q<m)m=q; if(q>M)M=q; *lo=m; *hi=M; }
  float r=(a+(b-a)*u)*(1-v)+(c+(d-c)*u)*v, s=(e+(g-e)*u)*(1-v)+(h+(q-h)*u)*v; return r+(s-r)*w; }
/* second order (MacCormack) transport of n fields at once; clamped, so nothing overshoots. tmp: n more fields. box: x0 x1 y0 y1 z0 z1 outside of which the fields from `first` on are empty */
void advect(int n,float**f,float**out,float**tmp,const float*U,const float*V,const float*W,int nx,int ny,int nz,float dt,float open,int first,const int*box){
  #pragma omp parallel for schedule(dynamic,2)
  for(int k=0;k<nz;k++) for(int j=0;j<ny;j++) for(int i=0;i<nx;i++){ size_t o=I(i,j,k); float hx=i-.5f*dt*U[o],hy=j-.5f*dt*V[o],hz=k-.5f*dt*W[o];
    float u=tri(U,nx,ny,nz,hx,hy,hz,0,0),v=tri(V,nx,ny,nz,hx,hy,hz,0,0),w=tri(W,nx,ny,nz,hx,hy,hz,0,0); int m=i>=box[0]&&i<box[1]&&j>=box[2]&&j<box[3]&&k>=box[4]&&k<box[5]?n:first;
    for(int q=0;q<m;q++) tmp[q][o]=tri(f[q],nx,ny,nz,i-dt*u,j-dt*v,k-dt*w,0,0); for(int q=m;q<n;q++) tmp[q][o]=0; }
  #pragma omp parallel for schedule(dynamic,2)
  for(int k=0;k<nz;k++) for(int j=0;j<ny;j++) for(int i=0;i<nx;i++){ size_t o=I(i,j,k); float hx=i-.5f*dt*U[o],hy=j-.5f*dt*V[o],hz=k-.5f*dt*W[o];
    float u=tri(U,nx,ny,nz,hx,hy,hz,0,0),v=tri(V,nx,ny,nz,hx,hy,hz,0,0),w=tri(W,nx,ny,nz,hx,hy,hz,0,0),keep=1; int m=i>=box[0]&&i<box[1]&&j>=box[2]&&j<box[3]&&k>=box[4]&&k<box[5]?n:first;
    if(open>0){ int e=i<j?i:j; int a=nx-1-i,b=ny-1-j,c=nz-1-k; if(a<e)e=a; if(b<e)e=b; if(c<e)e=c; if(e<6) keep=1-open*(6-e)/6.f; }
    for(int q=0;q<n;q++){ if(q>=m){ out[q][o]=0; continue; } if(q>=first&&tmp[q][o]==0&&f[q][o]==0){ out[q][o]=0; continue; } float lo,hi; tri(f[q],nx,ny,nz,i-dt*u,j-dt*v,k-dt*w,&lo,&hi);
      float back=tri(tmp[q],nx,ny,nz,i+dt*u,j+dt*v,k+dt*w,0,0), r=tmp[q][o]+.5f*(f[q][o]-back); r=r<lo?lo:r>hi?hi:r; out[q][o]=r*keep; } } }
/* swirls that the grid would swallow are given back (vorticity confinement). eps in cells; mask = where, or NULL */
void swirl(float*U,float*V,float*W,float*t0,float*t1,float*t2,float*t3,int nx,int ny,int nz,float dt,float eps,const float*mask){
  size_t Y=nx,Z=(size_t)nx*ny;
  #pragma omp parallel for
  for(int k=1;k<nz-1;k++) for(int j=1;j<ny-1;j++) for(int i=1;i<nx-1;i++){ size_t o=I(i,j,k);
    float a=.5f*((W[o+Y]-W[o-Y])-(V[o+Z]-V[o-Z])),b=.5f*((U[o+Z]-U[o-Z])-(W[o+1]-W[o-1])),c=.5f*((V[o+1]-V[o-1])-(U[o+Y]-U[o-Y])); t0[o]=a;t1[o]=b;t2[o]=c;t3[o]=sqrtf(a*a+b*b+c*c); }
  #pragma omp parallel for
  for(int k=2;k<nz-2;k++) for(int j=2;j<ny-2;j++) for(int i=2;i<nx-2;i++){ size_t o=I(i,j,k); float m=mask?mask[o]:1.f; if(m<1e-3f) continue; if(m>1)m=1;
    float a=.5f*(t3[o+1]-t3[o-1]),b=.5f*(t3[o+Y]-t3[o-Y]),c=.5f*(t3[o+Z]-t3[o-Z]),l=1.f/(sqrtf(a*a+b*b+c*c)+1e-3f); a*=l;b*=l;c*=l; float e=eps*dt*m;
    U[o]+=e*(b*t2[o]-c*t1[o]); V[o]+=e*(c*t0[o]-a*t2[o]); W[o]+=e*(a*t1[o]-b*t0[o]); } }
void divergence(const float*U,const float*V,const float*W,float*d,int nx,int ny,int nz){
  #pragma omp parallel for
  for(int k=0;k<nz;k++) for(int j=0;j<ny;j++) for(int i=0;i<nx;i++){ d[I(i,j,k)]=.5f*(U[I((i+1)%nx,j,k)]-U[I((i+nx-1)%nx,j,k)]+V[I(i,(j+1)%ny,k)]-V[I(i,(j+ny-1)%ny,k)]+W[I(i,j,(k+1)%nz)]-W[I(i,j,(k+nz-1)%nz)]); } }
void gradient(float*U,float*V,float*W,const float*p,int nx,int ny,int nz){
  #pragma omp parallel for
  for(int k=0;k<nz;k++) for(int j=0;j<ny;j++) for(int i=0;i<nx;i++){ size_t o=I(i,j,k); U[o]-=.5f*(p[I((i+1)%nx,j,k)]-p[I((i+nx-1)%nx,j,k)]); V[o]-=.5f*(p[I(i,(j+1)%ny,k)]-p[I(i,(j+ny-1)%ny,k)]); W[o]-=.5f*(p[I(i,j,(k+1)%nz)]-p[I(i,j,(k+nz-1)%nz)]); } }
/* what stands at the end of the bench: light that is left after going through the gas along one axis. dir: 0 +x 1 -x 2 +y 3 -y 4 +z 5 -z = where the light comes from. out = optical depth between there and the cell */
void depth(const float*s,float*out,int nx,int ny,int nz,int dir){
  int n[3]={nx,ny,nz},a=dir>>1,up=!(dir&1); size_t st[3]={1,(size_t)nx,(size_t)nx*ny}; int b=(a+1)%3,c=(a+2)%3;
  #pragma omp parallel for collapse(2)
  for(int p=0;p<n[b];p++) for(int q=0;q<n[c];q++){ size_t o=p*st[b]+q*st[c]; float t=0; for(int i=0;i<n[a];i++){ size_t e=o+(up?n[a]-1-i:i)*st[a]; float h=.5f*s[e]; out[e]=t+h; t+=2*h; } } }
/* ballistic splash: drops with air drag, drawn as soft streaks. P: x y z vx vy vz size, n drops */
void drops(float*P,int n,float dt,float drag,float g,float gust,unsigned seed){
  #pragma omp parallel for
  for(int i=0;i<n;i++){ float*p=P+i*7; float k=expf(-drag*dt/(p[6]*p[6]+.02f)*.02f); p[3]*=k;p[4]*=k;p[5]=p[5]*k-g*dt; p[0]+=p[3]*dt;p[1]+=p[4]*dt;p[2]+=p[5]*dt; } }
void splat(const float*P,int n,float*im,int w,int h,float cx,float cy,float sc,float blur){
  for(int i=0;i<n;i++){ const float*p=P+i*7; if(p[6]<=0) continue; float x0=cx+p[0]*sc,y0=cy-p[2]*sc,x1=x0-p[3]*blur*sc,y1=y0+p[5]*blur*sc; float r=p[6]*sc; if(r<.35f) r=.35f; float a=p[6]*sc/r; a*=a; int s=1+(int)(hypotf(x1-x0,y1-y0)/(r*.7f)); if(s>40)s=40; a/=sqrtf((float)s);
    for(int q=0;q<s;q++){ float t=(q+.5f)/s,x=x0+(x1-x0)*t,y=y0+(y1-y0)*t; int i0=(int)floorf(x-2*r),i1=(int)ceilf(x+2*r),j0=(int)floorf(y-2*r),j1=(int)ceilf(y+2*r); if(i0<0)i0=0;if(j0<0)j0=0;if(i1>=w)i1=w-1;if(j1>=h)j1=h-1;
      for(int j=j0;j<=j1;j++) for(int k=i0;k<=i1;k++){ float d=((k-x)*(k-x)+(j-y)*(j-y))/(r*r); im[j*w+k]+=a*expf(-d*1.6f); } } } }
