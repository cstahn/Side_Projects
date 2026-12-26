/* Mountains by the way nature makes them: the ground rises, water cuts in along the steepest way down, banks that are too steep slip. For map_range.py.
   Compile: gcc -O3 -march=native -ffast-math -shared -fPIC -o range.so range.c -lm */
#include <math.h>
#include <stdlib.h>
#include <string.h>
typedef struct { float h; int i; } Q;
static void up(Q *q, int k){ Q x=q[k]; while(k){ int p=(k-1)/2; if(q[p].h<=x.h) break; q[k]=q[p]; k=p; } q[k]=x; }
static Q pop(Q *q, int *n){ Q r=q[0], x=q[--*n]; int k=0; for(;;){ int c=2*k+1; if(c>=*n) break; if(c+1<*n&&q[c+1].h<q[c].h) c++; if(q[c].h>=x.h) break; q[k]=q[c]; k=c; } q[k]=x; return r; }
/* h: heights. up_: metres risen in all. soft: how easily water cuts here. fix: 1 = stays as it is (the way out for the water). beds: n pairs (thickness, hardness 0..1) counted from the height `y0`, tilted by warp[] */
void erode(float *h, const float *rise, const float *soft, const unsigned char *fix, const float *warp, int nx, int nz, float dx, int its, float K, float m, const float *beds, int nb, float loose, float hard){
  int N=nx*nz, *to=malloc(N*4), *ord=malloc(N*4); float *f=malloc(N*4), *A=malloc(N*4); unsigned char *seen=malloc(N); Q *q=malloc((N+8)*sizeof(Q)); float R=0; for(int i=0;i<nb;i++) R+=beds[2*i]; static const int DX[8]={1,-1,0,0,1,1,-1,-1}, DZ[8]={0,0,1,-1,1,-1,1,-1};
  for(int t=0;t<its;t++){
    for(int i=0;i<N;i++) if(!fix[i]) h[i]+=rise[i]/its;
    memset(seen,0,N); int n=0, c=0; for(int i=0;i<N;i++){ to[i]=i; f[i]=h[i]; A[i]=1; if(fix[i]){ seen[i]=1; q[n]=(Q){h[i],i}; up(q,n++); } }
    while(n){ Q p=pop(q,&n); int i=p.i, x=i%nx, z=i/nx; ord[c++]=i; for(int k=0;k<8;k++){ int u=x+DX[k], v=z+DZ[k]; if(u<0||v<0||u>=nx||v>=nz) continue; int j=v*nx+u; if(seen[j]) continue; seen[j]=1; f[j]=h[j]>p.h+1e-3f?h[j]:p.h+1e-3f; to[j]=i; q[n]=(Q){f[j],j}; up(q,n++); } }
    /* the steepest neighbour rather than the one that reached it first */
    for(int a=0;a<c;a++){ int i=ord[a], x=i%nx, z=i/nx; if(fix[i]) continue; float b=0; for(int k=0;k<8;k++){ int u=x+DX[k], v=z+DZ[k]; if(u<0||v<0||u>=nx||v>=nz) continue; int j=v*nx+u; float s=(f[i]-f[j])/(k>3?1.4142f:1.f); if(s>b){ b=s; to[i]=j; } } }
    for(int a=c-1;a>=0;a--){ int i=ord[a]; if(to[i]!=i) A[to[i]]+=A[i]; }
    for(int a=0;a<c;a++){ int i=ord[a], r=to[i]; if(fix[i]||r==i) continue; int x=i%nx, z=i/nx; float y=fmodf(h[i]+warp[i]+R*64,R), hd=0; for(int b=0;b<nb;b++){ if(y<beds[2*b]){ hd=beds[2*b+1]; break; } y-=beds[2*b]; }
      float L=dx*((abs(r%nx-x)+abs(r/nx-z))>1?1.4142f:1.f), F=K*soft[i]*(1.f-.80f*hd)*powf(A[i],m)/L; if(h[i]>h[r]) h[i]=(h[i]+F*h[r])/(1.f+F);
      float g=loose+(hard-loose)*hd, lim=1e9f; for(int k=0;k<8;k++){ int u=x+DX[k], v=z+DZ[k]; if(u<0||v<0||u>=nx||v>=nz) continue; float w=h[v*nx+u]+g*dx*(k>3?1.4142f:1.f); if(w<lim) lim=w; } if(h[i]>lim) h[i]=lim; }
  }
  free(to); free(ord); free(f); free(A); free(seen); free(q);
}
/* share of the sky a point of the land sees: 16 directions, out to `far` cells */
void skyview(const float *h, int nx, int nz, float dx, int far, float *out){
  for(int z=0;z<nz;z++) for(int x=0;x<nx;x++){ float s=0, y=h[z*nx+x]; for(int k=0;k<16;k++){ float a=k*.392699f, cx=cosf(a), cz=sinf(a), t=0; for(float r=1;r<=far;r*=1.25f){ int u=(int)lrintf(x+cx*r), v=(int)lrintf(z+cz*r); if(u<0||v<0||u>=nx||v>=nz) break; float e=(h[v*nx+u]-y)/(r*dx); if(e>t) t=e; } s+=1.f/(1.f+t*t); } out[z*nx+x]=s/16; }
}
/* picture of a height field for a quick look: for every column of the picture walk outwards. Fills hit distance and cell */
void look(const float *h, int nx, int nz, float dx, float x0, float z0, float ex, float ey, float ez, float yaw, float fov, int W, int H, float *px, float *pz, float *pd, float maxd){
  float ta=tanf(fov*.5f)*W/(float)H, tv=tanf(fov*.5f); for(int i=0;i<W;i++){ float s=(2*(i+.5f)/W-1)*ta, dxw=sinf(yaw)+cosf(yaw)*s, dzw=-cosf(yaw)+sinf(yaw)*s; int row=H; for(float t=20;t<maxd&&row>0;t+=1.5f+t*.0012f){ float x=ex+dxw*t, z=ez+dzw*t, u=(x-x0)/dx, v=(z-z0)/dx; int a=(int)u, b=(int)v; if(u<0||v<0||a>=nx-1||b>=nz-1) continue; float fu=u-a, fv=v-b, y=(h[b*nx+a]*(1-fu)+h[b*nx+a+1]*fu)*(1-fv)+(h[(b+1)*nx+a]*(1-fu)+h[(b+1)*nx+a+1]*fu)*fv; int r=(int)((1-(y-ey)/(t*tv))*.5f*H); if(r<0) r=0; for(;row>r;){ row--; px[row*W+i]=x; pz[row*W+i]=z; pd[row*W+i]=t; } } }
}
/* can a point be seen from the eye? marks out[i] */
void seen_(const float *h, int nx, int nz, float dx, float x0, float z0, float ex, float ey, float ez, unsigned char *out, float lift){
  for(int z=0;z<nz;z++) for(int x=0;x<nx;x++){ int i=z*nx+x; if(out[i]) continue; float px=x0+x*dx, pz=z0+z*dx, py=h[i]+lift, L=hypotf(px-ex,pz-ez); int n=(int)(L/(dx*1.2f)), ok=1; for(int k=n-2;k>0&&ok;k--){ float t=k/(float)n; float u=(ex+(px-ex)*t-x0)/dx, v=(ez+(pz-ez)*t-z0)/dx; int a=(int)u, b=(int)v; if(u<0||v<0||a>=nx-1||b>=nz-1) continue; if(h[b*nx+a]>ey+(py-ey)*t) ok=0; } if(ok) out[i]=1; }
}
