/** Additive light sprites: halos that face the camera, and pools that lie on the ground. Two draw calls in total. */
import * as THREE from 'three';
import { U } from './midnight';

/** Marks painted with light (checkpoint columns, rings, arrows on the road). At night they only add light. By day a bright sky would swallow them, so they also cover
 *  what is behind them: write gl_FragColor = lightPaint(colour, strength) and put uNight into the uniforms. */
export const LIGHT_PAINT = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendEquation: THREE.AddEquation } as const;
export const LIGHT_PAINT_GLSL = 'uniform float uNight; vec4 lightPaint(vec3 c, float a){ float day = 1. - uNight; a = min(1., a * (1. + day * 1.6)); return vec4(c * a, a * day); }';

/** line = also lamps that are drawn out: iC is half the way from one end to the other. Along it the light is the exact sum of a row of soft dots, so pieces laid end to end are one even line without a bead. */
const haloV = (line: boolean): string => /* glsl */`
  attribute vec4 iA; attribute vec4 iB; ${line ? 'attribute vec4 iC; flat varying float vL;' : ''} varying vec2 vQ; varying vec3 vC; varying float vK; uniform float uTime, uNight, uStatic, uAspect, uGlowK, uMirror;
  void main(){
    float mode=floor(iB.w), ph=fract(iB.w), k=1.;
    if(mode==1.) k=.55+.45*step(.18,fract(sin(floor(uTime*13.+ph*97.))*43758.5))*step(.3,fract(uTime*.37+ph)+.45);
    else if(mode==2.) k=step(.5,fract(uTime*.55+ph)); else if(mode==3.) k=.35+.65*step(.66,fract(uTime*1.1+ph));
    vec4 c=viewMatrix*vec4(iA.xyz,1.); float d=-c.z; float s=iA.w; if(uStatic>.5){ k*=mix(.0,.7,uNight); /* warning lamps at road height must not become a ball of light in front of the bend they warn of */ k*=1.-.7*(1.-smoothstep(1.5,4.,iA.y-cameraPosition.y))*(1.-smoothstep(12.,55.,d)); } else k*=mix(.4,1.,uNight); k*=mix(.35,1.,min(uGlowK,1.))*max(1.,uGlowK*.8);
    float far=smoothstep(520.,160.,d); k*=far; s*=1.+d*.0045; vK=k; vC=iB.rgb*k; vQ=position.xy*2.;
    float to=(d-min(.6,d*.25))/d; ${line ? `vL=-1.; float hl=length(iC.xyz); if(hl>.001){ vec3 ax=mat3(viewMatrix)*iC.xyz, eye=normalize(c.xyz), u=ax-eye*dot(ax,eye); float seen=length(u); u=seen>.02*hl?u/seen:vec3(1.,0.,0.); vec3 n=cross(eye,u); /* as long as it looks from here */ vL=seen/s; vQ.x*=1.+vL; c.xyz+=(u*vQ.x+n*vQ.y)*s; c.xyz*=to; } else { c.xyz*=to; c.xy+=vQ*s; }` : 'c.xyz*=to; c.xy+=vQ*s;'} gl_Position=projectionMatrix*c; if(k<.01||d<.4||(uMirror>1.5&&distance(iA.xyz,cameraPosition)<5.2)) gl_Position=vec4(2.,2.,2.,1.); /* a car does not mirror its own lamps (probe.ts) */
  }`;
const haloF = (line: boolean): string => /* glsl */`
  varying vec2 vQ; varying vec3 vC; varying float vK; ${line ? 'flat varying float vL;' : ''}
  void main(){ ${line ? `if(vL>=0.){ /* sum of soft dots from -vL to vL */ float y=vQ.y*vQ.y; vec2 e=vec2(vQ.x+vL,vQ.x-vL); vec2 w=tanh(clamp(e*3.,-9.,9.)), n=tanh(clamp(e*8.4,-9.,9.)); /* big numbers are no numbers on some phone chips */ float a=exp(-y*6.)*.16*.5*(w.x-w.y)*smoothstep(1.,.7,abs(vQ.y))+exp(-y*50.)*.62*.5*(n.x-n.y); if(a<.001) discard; gl_FragColor=vec4(vC*a,1.); return; }` : ''} float r=length(vQ), core=exp(-r*r*58.)*2.6, soft=pow(max(0.,1.-r),3.4)*.12; /* a lamp in slightly damp air: a small hot heart, a faint glow round it, no star */
    float a=core+soft; if(a<.004) discard; gl_FragColor=vec4(vC*a,1.); }`;
const POOL_V = /* glsl */`
  attribute vec4 iA; attribute vec4 iB; attribute vec4 iC; varying vec2 vQ; varying vec3 vC; flat varying float vT; varying float vD;
  void main(){ vQ=position.xy*2.; vT=iC.w; vC=iB.rgb; float s=sin(iB.w), k=cos(iB.w); vec2 p=vQ*iC.xy; vec3 w=iA.xyz+vec3(p.x*k-p.y*s,0.,-p.x*s-p.y*k); w.y+=iC.z*vQ.y; vec4 c=viewMatrix*vec4(w,1.); vD=-c.z;
    /* a little closer to the eye than the road, by a fixed distance: never enough to climb over a car */ c.xyz*=1.-min(.22+max(0.,vD-30.)*.012,vD*.05)/max(vD,.1); gl_Position=projectionMatrix*c; }`;
const POOL_F = /* glsl */`
  varying vec2 vQ; varying vec3 vC; flat varying float vT; varying float vD; uniform float uNight;
  void main(){ float r=length(vQ), a;
    if(vT<.5) a=pow(max(0.,1.-r),1.6);                                                   /* round pool */
    else if(vT<1.5){ float t=vQ.y*.5+.5; float w=mix(.16,.95,t); a=smoothstep(w,w*.25,abs(vQ.x))*pow(1.-t,1.25)*smoothstep(0.,.07,t)*(.12+.88*smoothstep(5.,24.,vD)); } /* headlight fan, forward = +y */
    else { vec2 q=abs(vQ); float e=pow(pow(q.x,4.)+pow(q.y,4.),.25); a=.13*exp(-pow(max(0.,e-.64)*8.5,1.25))*smoothstep(1.,.8,e)*smoothstep(.30,.72,e); }               /* light under the sill: brightest along the edge of the car, soft outwards */
    if(a<.003) discard; gl_FragColor=vec4(vC*a*mix(.4,1.,uNight),1.); }`; // light on the ground is weak in daylight

const HALO_V = haloV(false), HALO_F = haloF(false), LINE_V = haloV(true), LINE_F = haloF(true);
class Batch {
  readonly mesh: THREE.Mesh; private g = new THREE.InstancedBufferGeometry(); private arrs: THREE.InstancedBufferAttribute[] = []; n = 0;
  constructor(readonly max: number, names: string[], v: string, f: string, uniforms: Record<string, THREE.IUniform>, order: number) {
    const one = v === HALO_V || v === LINE_V; // 3600 lamps, twice a frame: one triangle round each disc is enough, outside of it the light is nil
    this.g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(one ? [-.5, -.5, 0, 1.5, -.5, 0, -.5, 1.5, 0] : [-.5, -.5, 0, .5, -.5, 0, .5, .5, 0, -.5, .5, 0]), 3)); this.g.setIndex(one ? [0, 1, 2] : [0, 1, 2, 0, 2, 3]);
    for (const n of names) { const a = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4); a.setUsage(THREE.DynamicDrawUsage); this.g.setAttribute(n, a); this.arrs.push(a); }
    const m = new THREE.ShaderMaterial({ vertexShader: v, fragmentShader: f, uniforms, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendEquation: THREE.AddEquation });
    this.mesh = new THREE.Mesh(this.g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = order; this.g.instanceCount = 0;
  }
  arr(i: number): Float32Array { return this.arrs[i].array as Float32Array; }
  /** show = false: leave it to others whether it is visible (a power cut hides the street lamps). */
  flush(show = true): void { this.g.instanceCount = this.n; if (show) this.mesh.visible = this.n > 0; if (this.n) for (const a of this.arrs) { a.clearUpdateRanges(); a.addUpdateRange(0, this.n * 4); a.needsUpdate = true; } }
}

/** Lights of the whole island in two lists of four numbers each; only those the camera could see now are handed to the graphics chip. The choice is made again when the camera has moved or turned a little. */
export class Pick {
  private x = 1e9; private y = 0; private z = 0; private fx = 0; private fy = 0; private fz = 1; /** Something in the lists has changed. */ stale = true;
  /** From A, B (n lights, place first) into a, b. reach = how far away they glow, h = height of the wet road, whose mirror picture is drawn with the same lights. Returns how many, or -1 = still the same. */
  run(cam: THREE.Camera, h: number, A: Float32Array, B: Float32Array, n: number, a: Float32Array, b: Float32Array, reach: number): number {
    const e = cam.matrixWorld.elements, x = e[12], y = e[13], z = e[14], fx = -e[8], fy = -e[9], fz = -e[10], far = Math.min(reach, 1400);
    if (!this.stale && Math.abs(x - this.x) + Math.abs(y - this.y) + Math.abs(z - this.z) < 8 && fx * this.fx + fy * this.fy + fz * this.fz > .9992) return -1;
    this.stale = false; this.x = x; this.y = y; this.z = z; this.fx = fx; this.fy = fy; this.fz = fz; const slack = 10 + far * .045, y2 = 2 * h - y; let m = 0;
    for (let i = 0; i < n * 4; i += 4) {
      const l = (A[i] - x) * fx + (A[i + 2] - z) * fz, d = Math.max(l + (A[i + 1] - y) * fy, l - (A[i + 1] - y2) * fy); if (d < -slack || l > reach + slack) continue;
      for (let k = 0; k < 4; k++) { a[m + k] = A[i + k]; b[m + k] = B[i + k]; } m += 4;
    } return m / 4;
  }
}

const MODES = { steady: 0, flicker: 1, blink: 2, chase: 3 } as const;
const col = new THREE.Color();
export class Glow {
  /** Street lamps in sight, chosen from `all` every few metres. */ readonly fixed: Batch; readonly halos: Batch; readonly pools: Batch; private allA = new Float32Array(4096 * 4); private allB = new Float32Array(4096 * 4); private all = 0; private pick = new Pick();
  constructor(scene: THREE.Scene) {
    this.fixed = new Batch(4096, ['iA', 'iB'], HALO_V, HALO_F, { uTime: U.uTime, uNight: U.uLit, uGlowK: U.uGlowK, uMirror: U.uMirror, uStatic: { value: 1 } }, 20);
    this.halos = new Batch(640, ['iA', 'iB', 'iC'], LINE_V, LINE_F, { uTime: U.uTime, uNight: U.uLit, uGlowK: U.uGlowK, uMirror: U.uMirror, uStatic: { value: 0 } }, 21);
    this.pools = new Batch(192, ['iA', 'iB', 'iC'], POOL_V, POOL_F, { uNight: U.uLit }, 5);
    scene.add(this.fixed.mesh, this.halos.mesh, this.pools.mesh);
  }
  addFixed(x: number, y: number, z: number, color: number, size: number, k: number, mode: keyof typeof MODES = 'steady', phase = 0): number {
    if (this.all >= this.fixed.max) return -1; const i = this.all++; this.pick.stale = true; col.set(color); this.allA.set([x, y, z, size], i * 4); this.allB.set([col.r * k, col.g * k, col.b * k, MODES[mode] + (phase % 1) * .99], i * 4); return i;
  }
  fixedSize(i: number, size: number): void { if (i >= 0) { this.allA[i * 4 + 3] = size; this.pick.stale = true; } }
  clearFixed(): void { this.all = 0; this.pick.stale = true; }
  /** Before drawing. The halo of a lamp is gone 520 m away (HALO_V). */
  choose(cam: THREE.Camera, roadY: number): void { const b = this.fixed, n = this.pick.run(cam, roadY, this.allA, this.allB, this.all, b.arr(0), b.arr(1), 520); if (n >= 0) { b.n = n; b.flush(false); } }
  /** This frame only. */
  halo(x: number, y: number, z: number, color: number, size: number, k = 1): void {
    const b = this.halos; if (b.n >= b.max) return; const i = b.n++ * 4, A = b.arr(0), B = b.arr(1), C = b.arr(2); C[i] = C[i + 1] = C[i + 2] = C[i + 3] = 0; col.set(color); A[i] = x; A[i + 1] = y; A[i + 2] = z; A[i + 3] = size; B[i] = col.r * k; B[i + 1] = col.g * k; B[i + 2] = col.b * k; B[i + 3] = 0;
  }
  /** This frame only: the glow along a drawn-out lamp, from one place to another. Pieces that share an end melt into one line. */
  line(ax: number, ay: number, az: number, bx: number, by: number, bz: number, color: number, size: number, k = 1): void {
    const b = this.halos, i = b.n * 4; if (b.n >= b.max) return; this.halo((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2, color, size, k); const C = b.arr(2); C[i] = (bx - ax) / 2; C[i + 1] = (by - ay) / 2; C[i + 2] = (bz - az) / 2;
  }
  /** This frame only. type 0 round, 1 headlight fan (centre is half way along the beam), 2 underglow. slope = height gain along the forward half length. */
  pool(x: number, y: number, z: number, heading: number, hx: number, hz: number, color: number, k: number, type: 0 | 1 | 2, slope = 0): void {
    const b = this.pools; if (b.n >= b.max) return; const i = b.n++ * 4, A = b.arr(0), B = b.arr(1), C = b.arr(2); col.set(color);
    A[i] = x; A[i + 1] = y; A[i + 2] = z; B[i] = col.r * k; B[i + 1] = col.g * k; B[i + 2] = col.b * k; B[i + 3] = heading; C[i] = hx; C[i + 1] = hz; C[i + 2] = slope; C[i + 3] = type;
  }
  flush(): void { this.halos.flush(); this.pools.flush(); }
  begin(): void { this.halos.n = 0; this.pools.n = 0; }
}
