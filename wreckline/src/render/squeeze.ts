/**
 * Pictures in a quarter of the memory, for phones. A tester's iPhone killed v0.3 because it was too big (docs/PHONE-v0.3.1.md), and half of what lay on the graphics chip was pictures.
 *
 * Every phone of the last ten years can read ASTC: blocks of 4 x 4 dots in 16 bytes instead of 64. Files in that form would be four times bigger than our WebP, so the pictures travel as ever and the graphics
 * chip itself packs them while the game loads, one layer after the other. A block is a line between two colours and sixteen places on it. Two ways of writing one are tried, and the better one is kept:
 *   one line through all four channels (8 places, 192 steps of colour), or one channel by itself and a line through the other three (4 places each, 48 steps). Our four channels are often four different things.
 * What comes out is looked at once (`proof`): a driver that gets it wrong gets ordinary pictures in half the size instead.
 */
import { budget } from '../core/tier';
const VS = `#version 300 es
void main(){ gl_Position=vec4(vec2(gl_VertexID&1,gl_VertexID>>1)*4.-1.,0.,1.); }`;
const FS = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D; precision highp usampler2D; uniform sampler2D t; uniform usampler2D lut; uniform ivec3 at; uniform ivec2 size; uniform vec4 wt; out uvec4 o;
vec4 X[16], E0, E1, off, wide; uvec4 C0, C1, T0, T1; float W1[16], W2[16]; uint B[4];
void put(uint v, int p, int n){ int w=p>>5, b=p&31; B[w]|=v<<b; if(b+n>32) B[w+1]|=v>>(32-b); }
/* the ends of the line in the steps the format knows; row 0 = 192 steps, 1 = 48 */
void snap(int row){ for(int k=0;k<4;k++){ uvec4 a=texelFetch(lut,ivec2(int(clamp(E0[k],0.,255.)+.5),row),0), b=texelFetch(lut,ivec2(int(clamp(E1[k],0.,255.)+.5),row),0); C0[k]=a.r; T0[k]=a.g; E0[k]=float(a.b); C1[k]=b.r; T1[k]=b.g; E1[k]=float(b.b); }
  if(E1.r+E1.g+E1.b<E0.r+E0.g+E0.b){ vec4 e=E0; E0=E1; E1=e; uvec4 c=C0; C0=C1; C1=c; c=T0; T0=T1; T1=c; } }
/* c = the channel that has a line of its own, -1 = none. Returns the error */
float fit(int c){
  vec4 M=wt, own=vec4(0.); if(c>=0){ M[c]=0.; own[c]=1.; } vec4 mid=vec4(0.), lo=vec4(255.), hi=vec4(0.); for(int i=0;i<16;i++){ mid+=X[i]; lo=min(lo,X[i]); hi=max(hi,X[i]); } mid/=16.;
  mat4 S=mat4(0.); for(int i=0;i<16;i++){ vec4 d=(X[i]-mid)*M; S+=outerProduct(d,d); } vec4 v=S[0]; if(S[1][1]>v[0]) v=S[1]; if(S[2][2]>max(S[0][0],S[1][1])) v=S[2]; if(S[3][3]>max(max(S[0][0],S[1][1]),S[2][2])) v=S[3];
  for(int i=0;i<6;i++){ float l=length(v); if(l<1e-4) break; v=S*(v/l); } float l=length(v); v=l<1e-4?vec4(0.):v/l; float a=0., b=0.; for(int i=0;i<16;i++){ float d=dot((X[i]-mid)*M,v); a=min(a,d); b=max(b,d); }
  vec4 back=vec4(M.x>0.?v.x/M.x:0.,M.y>0.?v.y/M.y:0.,M.z>0.?v.z/M.z:0.,M.w>0.?v.w/M.w:0.); E0=mid+back*a; E1=mid+back*b; if(c>=0){ E0[c]=lo[c]; E1[c]=hi[c]; } if(c<0) wide=vec4(S[0][0],S[1][1],S[2][2],S[3][3]); float n=c<0?7.:3.; vec4 err=vec4(0.); int row=c<0?0:1; vec4 mine=c<0?vec4(1.):1.-own;
  /* once more with the places that were found: the ends that fit them best */
  { float aa=0., bb=0., ab=0.; vec4 ax=vec4(0.), bx=vec4(0.); vec4 D=(E1-E0)*M; float q=dot(D,D); if(q>1.){ for(int i=0;i<16;i++){ float w=floor(clamp(dot((X[i]-E0)*M,D)/q,0.,1.)*n+.5)/n; aa+=(1.-w)*(1.-w); bb+=w*w; ab+=w*(1.-w); ax+=(1.-w)*X[i]; bx+=w*X[i]; } float det=aa*bb-ab*ab; if(det>.01){ vec4 p=clamp((ax*bb-bx*ab)/det,0.,255.), r=clamp((bx*aa-ax*ab)/det,0.,255.); E0=mix(E0,p,mine); E1=mix(E1,r,mine); } } }
  snap(row); vec4 D=(E1-E0)*M; float q=dot(D,D), e0=dot(E0,own), e1=dot(E1,own);
  for(int i=0;i<16;i++){ float w=q>0.?floor(clamp(dot((X[i]-E0)*M,D)/q,0.,1.)*n+.5):0.; W1[i]=w; float z=0.; if(c>=0){ float x=dot(X[i],own); z=e1!=e0?floor(clamp((x-e0)/(e1-e0),0.,1.)*n+.5):0.; W2[i]=z; }
    vec4 d=(mix(E0,E1,mix(vec4(w),vec4(z),own)/n)-X[i])*wt; err+=d*d; }
  if(c<0) off=err; return dot(err,vec4(1.)); }
int most(vec4 v){ float m=max(max(v.x,v.y),max(v.z,v.w)); return v.x==m?0:v.y==m?1:v.z==m?2:3; }
void pack5(uint m0,uint m1,uint m2,uint m3,uint m4,uint t0,uint t1,uint t2,uint t3,uint t4,int p,int n,bool all){ uint T=texelFetch(lut,ivec2(int(t0+3u*t1+9u*t2+27u*t3+81u*t4),2),0).r;
  put(m0,p,n); p+=n; put(T&3u,p,2); p+=2; put(m1,p,n); p+=n; put((T>>2)&3u,p,2); p+=2; put(m2,p,n); p+=n; put((T>>4)&1u,p,1); p+=1; if(all){ put(m3,p,n); p+=n; put((T>>5)&3u,p,2); p+=2; put(m4,p,n); p+=n; put(T>>7,p,1); } }
void main(){
  ivec2 b=(ivec2(gl_FragCoord.xy)-at.xy)*4; for(int i=0;i<16;i++) X[i]=floor(texelFetch(t,min(b+ivec2(i&3,i>>2),size-1),at.z)*255.+.5);
  /* one loop and not four calls: every call would be a copy of the whole thing for the compiler. First one line for all; under 48 (two steps of brightness) that is good enough. Then who gets a line of its own: the channel that came out worst, then the one that changes most. Last the best of the three again */
  int best=-1, a=0, c=-1; float e=1e9; for(int k=0;k<4;k++){ if(k==1){ a=most(off); c=a; } else if(k==2){ c=most(wide); if(c==a){ wide[c]=-1.; c=most(wide); } } else if(k==3){ if(best==c) break; c=best; } float f=fit(c); if(k==3||(k==0&&f<=48.)) break; if(f<e){ e=f; best=c; } }
  for(int i=0;i<4;i++) B[i]=0u; int n=best<0?6:4; put((best<0?0x53u:0x442u)|(12u<<13),0,17);
  pack5(C0.r,C1.r,C0.g,C1.g,C0.b,T0.r,T1.r,T0.g,T1.g,T0.b,17,n,true); pack5(C1.b,C0.a,C1.a,0u,0u,T1.b,T0.a,T1.a,0u,0u,17+n*5+8,n,false);
  if(best<0) for(int i=0;i<16;i++){ uint w=uint(W1[i]); put(((w&1u)<<2)|(w&2u)|(w>>2),125-i*3,3); }
  else { put(uint(best),62,2); for(int i=0;i<16;i++){ uint w=uint(W1[i]), z=uint(W2[i]); put(((w&1u)<<1)|(w>>1),126-i*4,2); put(((z&1u)<<1)|(z>>1),124-i*4,2); } }
  o=uvec4(B[0],B[1],B[2],B[3]); }`;
/** How far the packed picture is from the plain one: 64 x 64 dots of it, all four channels. */
const LOOK = (flat: boolean): string => `#version 300 es
precision highp float; precision highp int; precision highp ${flat ? 'sampler2D' : 'sampler2DArray'}; uniform sampler2D t; uniform ${flat ? 'sampler2D' : 'sampler2DArray'} p; uniform ivec3 at; uniform ivec2 size; out vec4 o; void main(){ ivec2 q=ivec2(gl_FragCoord.xy)*size/64+1; o=abs(texelFetch(t,q,0)-texelFetch(p,${flat ? 'q' : 'ivec3(q,at.x)'},0)); }`;

/** Numbers of a step with three values and n bits, as the format spreads them over 0..255 (Khronos data format, table 23.18). */
function steps(n: 4 | 6): number[] { const out: number[] = []; for (let t = 0; t < 3; t++) for (let m = 0; m < 1 << n; m++) { const a = m & 1 ? 0x1ff : 0, x = m >> 1, B = n === 4 ? (x << 6) | x : (x << 4) | (x >> 4), T = (t * (n === 4 ? 22 : 5) + B) ^ a; out.push((a & 0x80) | (T >> 2)); } return out; }
/** Eight bits hold five digits of 0..2. */
function five(T: number): number[] {
  const b = (i: number): number => (T >> i) & 1; let C: number, t4: number, t3: number, t2: number, t1: number, t0: number;
  if (((T >> 2) & 7) === 7) { C = (((T >> 5) & 7) << 2) | (T & 3); t4 = t3 = 2; } else { C = T & 31; if (((T >> 5) & 3) === 3) { t4 = 2; t3 = b(7); } else { t4 = b(7); t3 = (T >> 5) & 3; } }
  const c = (i: number): number => (C >> i) & 1; if ((C & 3) === 3) { t2 = 2; t1 = c(4); t0 = (c(3) << 1) | (c(2) & ~c(3)); } else if (((C >> 2) & 3) === 3) { t2 = 2; t1 = 2; t0 = C & 3; } else { t2 = c(4); t1 = (C >> 2) & 3; t0 = (c(1) << 1) | (c(0) & ~c(1)); } return [t0, t1, t2, t3, t4];
}
/** Three rows of 256: for every brightness the nearest step (bits, digit, what it really is) of 192 and of 48; and the byte for every five digits. */
export function tables(): Uint8Array {
  const out = new Uint8Array(256 * 3 * 4); ([6, 4] as const).forEach((n, row) => { const S = steps(n); for (let v = 0; v < 256; v++) { let k = 0; for (let i = 1; i < S.length; i++) if (Math.abs(S[i] - v) < Math.abs(S[k] - v)) k = i; const o = (row * 256 + v) * 4; out[o] = k & ((1 << n) - 1); out[o + 1] = k >> n; out[o + 2] = S[k]; } });
  const got = new Set<number>(); for (let T = 0; T < 256; T++) { const [a, b, c, d, e] = five(T), k = a + 3 * b + 9 * c + 27 * d + 81 * e; if (!got.has(k)) { got.add(k); out[(512 + k) * 4] = T; } } return out;
}
export const ASTC = 0x93b0;
/** `?halfpics` behind the address, for measuring on a computer without a graphics card: there the driver unpacks packed pictures again, so they cost more than plain ones, not less. With this the game takes plain pictures of half the width, which are exactly as big in memory as the packed ones are on a phone. */
export const HALF = typeof location !== 'undefined' && /[?&]halfpics\b/.test(location.search);
/** Bytes of a packed picture with so many sizes. */
export const packed = (w: number, h: number, levels: number, layers = 1): number => { let n = 0; for (let l = 0; l < levels; l++) n += Math.ceil(Math.max(1, w >> l) / 4) * Math.ceil(Math.max(1, h >> l) / 4) * 16; return n * layers; };

/** What all loaders share: the program is long, and building it once is enough. */
interface Kit { gl: WebGL2RenderingContext; prog: WebGLProgram; lut: WebGLTexture; look: Partial<Record<'a' | 'b', WebGLProgram>>; u: Record<string, WebGLUniformLocation | null> }
let kit: Kit | null = null, users = 0, over = false;
/** One of these per loading job; dispose() afterwards. It leaves the graphics state in disorder: call renderer.resetState() when done. */
export class Squeeze {
  private out: WebGLTexture | null = null; private W = 0; private H = 0; private fb: WebGLFramebuffer; private vao: WebGLVertexArrayObject; private px = new Uint32Array(0); private row = new Uint32Array(0);
  /** Set when a driver was seen to read them wrong: nobody tries again. */ static wrong = false;
  /** null = this device cannot read such pictures. */
  static make(gl: WebGL2RenderingContext): Squeeze | null { if (HALF || budget.plain || Squeeze.wrong || typeof gl.getExtension !== 'function' || !gl.getExtension('WEBGL_compressed_texture_astc')) return null; try { return new Squeeze(gl); } catch (e) { console.warn('plain pictures:', (e as Error).message); return null; } }
  /** Loading is over: the shared program goes, as soon as the last job is done. */
  static end(): void { over = true; Squeeze.free(); }
  private static free(): void { if (!kit || users || !over) return; const { gl } = kit; gl.deleteTexture(kit.lut); gl.deleteProgram(kit.prog); for (const p of Object.values(kit.look)) gl.deleteProgram(p); kit = null; }
  private k: Kit;
  private constructor(private gl: WebGL2RenderingContext) {
    if (kit?.gl !== gl) { const prog = this.program(FS), lut = gl.createTexture()!, u: Kit['u'] = {}; for (const n of ['t', 'lut', 'at', 'size', 'wt']) u[n] = gl.getUniformLocation(prog, n); kit = { gl, prog, lut, look: {}, u }; gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, lut); gl.bindBuffer(gl.PIXEL_UNPACK_BUFFER, null); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8UI, 256, 3); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 256, 3, gl.RGBA_INTEGER, gl.UNSIGNED_BYTE, tables()); this.sharp(gl.TEXTURE_2D); }
    this.k = kit!; users++; this.fb = gl.createFramebuffer()!; this.vao = gl.createVertexArray()!;
  }
  private sharp(k: number): void { const gl = this.gl; gl.texParameteri(k, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(k, gl.TEXTURE_MAG_FILTER, gl.NEAREST); }
  private program(fs: string): WebGLProgram {
    const gl = this.gl, p = gl.createProgram()!; for (const [t, s] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, fs]] as const) { const sh = gl.createShader(t)!; gl.shaderSource(sh, s); gl.compileShader(sh); gl.attachShader(p, sh); gl.deleteShader(sh); }
    gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('pack: ' + gl.getProgramInfoLog(p)); return p;
  }
  private begin(src: WebGLTexture): void {
    const gl = this.gl; for (const c of [gl.BLEND, gl.DEPTH_TEST, gl.CULL_FACE, gl.SCISSOR_TEST, gl.STENCIL_TEST, gl.SAMPLE_ALPHA_TO_COVERAGE]) gl.disable(c); gl.colorMask(true, true, true, true); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); gl.bindBuffer(gl.PIXEL_UNPACK_BUFFER, null); gl.pixelStorei(gl.PACK_ALIGNMENT, 4); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
    for (let i = 0; i < 2; i++) gl.bindSampler(i, null); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, src); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.k.lut); gl.bindVertexArray(this.vao); gl.bindFramebuffer(gl.FRAMEBUFFER, this.fb);
  }
  /** Where the blocks of every size lie in the picture that is read back: the biggest one on the left, the others below each other beside it. */
  private places(w: number, h: number, levels: number): { x: number; y: number; w: number; h: number; W: number; H: number }[] { const P = []; let y = 0; for (let l = 0; l < levels; l++) { const W = Math.max(1, w >> l), H = Math.max(1, h >> l), a = Math.ceil(W / 4), b = Math.ceil(H / 4); P.push({ x: l ? Math.ceil(w / 4) : 0, y: l ? y : 0, w: a, h: b, W, H }); if (l) y += b; } return P; }
  /** Draws the blocks of all sizes of `src` (an RGBA8 picture with every size filled in). weight = how much a channel matters. The chip works on it while the page goes on; take() fetches the result. */
  give(src: WebGLTexture, w: number, h: number, levels: number, weight: readonly [number, number, number, number] = [1, 1, 1, 1]): void {
    const gl = this.gl, P = this.places(w, h, levels), W = Math.max(...P.map((p) => p.x + p.w)), H = Math.max(...P.map((p) => p.y + p.h)); this.begin(src);
    if (W > this.W || H > this.H) { gl.deleteTexture(this.out); this.W = Math.max(W, this.W); this.H = Math.max(H, this.H); this.out = gl.createTexture()!; gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, this.out); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32UI, this.W, this.H); this.sharp(gl.TEXTURE_2D); gl.bindTexture(gl.TEXTURE_2D, null); this.px = new Uint32Array(this.W * this.H * 4); this.row = new Uint32Array(P[0].w * P[0].h * 4); }
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.out, 0); gl.useProgram(this.k.prog); gl.uniform1i(this.k.u.t, 0); gl.uniform1i(this.k.u.lut, 1); gl.uniform4f(this.k.u.wt, ...weight);
    P.forEach((p, l) => { gl.viewport(p.x, p.y, p.w, p.h); gl.uniform3i(this.k.u.at, p.x, p.y, l); gl.uniform2i(this.k.u.size, p.W, p.H); gl.drawArrays(gl.TRIANGLES, 0, 3); }); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.bindVertexArray(null);
  }
  /** Fetches what give() has drawn and puts it into `dst`: a picture of its own (layer < 0) or one layer of an array. */
  take(src: WebGLTexture, w: number, h: number, levels: number, dst: WebGLTexture, layer = -1): void {
    const gl = this.gl, P = this.places(w, h, levels), W = this.W, H = Math.max(...P.map((p) => p.y + p.h)), kind = layer < 0 ? gl.TEXTURE_2D : gl.TEXTURE_2D_ARRAY; this.begin(src); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.out, 0); gl.readPixels(0, 0, W, H, gl.RGBA_INTEGER, gl.UNSIGNED_INT, this.px);
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(kind, dst); const { px, row } = this; P.forEach((p, l) => { for (let y = 0; y < p.h; y++) { const a = ((p.y + y) * W + p.x) * 4; row.set(px.subarray(a, a + p.w * 4), y * p.w * 4); } const data = new Uint8Array(row.buffer, 0, p.w * p.h * 16); if (layer < 0) gl.compressedTexSubImage2D(kind, l, 0, 0, p.W, p.H, ASTC, data); else gl.compressedTexSubImage3D(kind, l, 0, 0, layer, p.W, p.H, 1, ASTC, data); });
    gl.bindTexture(kind, null); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.bindVertexArray(null);
  }
  /** Is this what was packed? Mean difference from the plain picture in steps of brightness (0..255): under 10 is right, a driver that reads something else is far over 40. */
  right(src: WebGLTexture, w: number, h: number, dst: WebGLTexture, layer = -1): boolean { const off = this.proof(src, w, h, dst, layer); if (off < 14) return true; Squeeze.wrong = true; console.warn(`packed pictures come out wrong here (${off.toFixed(0)}): plain ones, smaller`); return false; }
  proof(src: WebGLTexture, w: number, h: number, dst: WebGLTexture, layer = -1): number {
    const gl = this.gl, k = layer < 0 ? 'a' : 'b', kind = layer < 0 ? gl.TEXTURE_2D : gl.TEXTURE_2D_ARRAY, p = (this.k.look[k] ??= this.program(LOOK(layer < 0))), t = gl.createTexture()!, px = new Uint8Array(64 * 64 * 4); for (let i = 0; i < 9 && gl.getError() !== gl.NO_ERROR; i++); /* what went wrong before is not the packing */ this.begin(src); gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, 64, 64);
    gl.bindTexture(gl.TEXTURE_2D, null); gl.bindTexture(kind, dst); this.sharpFor(kind, () => { gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); gl.useProgram(p); gl.uniform1i(gl.getUniformLocation(p, 't'), 0); gl.uniform1i(gl.getUniformLocation(p, 'p'), 2); gl.uniform3i(gl.getUniformLocation(p, 'at'), Math.max(0, layer), 0, 0); gl.uniform2i(gl.getUniformLocation(p, 'size'), w - 4, h - 4); gl.viewport(0, 0, 64, 64); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.readPixels(0, 0, 64, 64, gl.RGBA, gl.UNSIGNED_BYTE, px); });
    gl.bindTexture(kind, null); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.bindVertexArray(null); gl.deleteTexture(t); if (gl.getError() !== gl.NO_ERROR) return 255; let s = 0; for (const v of px) s += v; return s / px.length;
  }
  private sharpFor(kind: number, f: () => void): void { const gl = this.gl, a = gl.getTexParameter(kind, gl.TEXTURE_MIN_FILTER) as number, b = gl.getTexParameter(kind, gl.TEXTURE_MAG_FILTER) as number; this.sharp(kind); f(); gl.texParameteri(kind, gl.TEXTURE_MIN_FILTER, a); gl.texParameteri(kind, gl.TEXTURE_MAG_FILTER, b); }
  dispose(): void { const gl = this.gl; gl.deleteTexture(this.out); gl.deleteFramebuffer(this.fb); gl.deleteVertexArray(this.vao); this.px = this.row = new Uint32Array(0); users--; Squeeze.free(); }
}
