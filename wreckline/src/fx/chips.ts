/**
 * Small solid bits that tumble and bounce: glass, splinters, metal, paper, leaves, confetti, fruit, rubble. ONE draw call.
 * Each is an eight-cornered flat shape bent into the right outline by the vertex shader (no holes to cut, so it stays cheap on phones).
 */
import * as THREE from 'three';
import { GLSL_BASE, LIT } from './shared';

export const C = { GLASS: 0, SPLINTER: 1, METAL: 2, PAPER: 3, LEAF: 4, CONFETTI: 5, FRUIT: 6, RUBBLE: 7, /** Broken cones, barriers, bins: thin curved shards that keep their bright colour. */ PLASTIC: 8 } as const;
/** How each kind moves: gravity, air drag, bounce, flutter, spin. */
const MOVE: [number, number, number, number, number][] = [[17, .5, .34, 0, 13], [17, .7, .3, 0, 14], [18, .3, .4, 0, 15], [5, 2.6, .02, 2.4, 5], [3.4, 2.4, .02, 2.8, 5], [4.2, 2.8, .02, 3, 11], [18, .2, .5, 0, 8], [19, .25, .32, 0, 11], [16, .6, .48, 0, 14]];

const VERT = /* glsl */`
  attribute vec4 iP; /* place, size */ attribute vec4 iC; /* colour, kind */ attribute vec4 iR; /* spin axis, angle */ attribute float iS; /* seed */
  varying vec3 vC, vN, vW, vL, vAmb, vDir; varying vec4 vHz; varying vec2 vQ; flat varying int vT; flat varying float vS;
  ${GLSL_BASE}
  float h1(float x){ return fract(sin(x*78.233+iS*43.17)*43758.5453); }
  vec3 rot(vec3 p, vec3 a, float t){ float c=cos(t), s=sin(t); return p*c+cross(a,p)*s+a*dot(a,p)*(1.-c); }
  void main(){
    int k=int(iC.w+.5); vT=k; vS=iS; vec2 d=position.xy; float id=position.z; vec3 p, n=vec3(0.,0.,1.); vec2 sq=d/max(max(abs(d.x),abs(d.y)),.001);
    if(k==${C.GLASS}||k==${C.RUBBLE}) p=vec3(d*(.35+.75*h1(id+1.)),0.);
    else if(k==${C.SPLINTER}) p=vec3(sq.x*(.10+.05*h1(id))*(1.-.6*step(.5,sq.y)),sq.y,0.);
    else if(k==${C.PLASTIC}) p=vec3(sq*vec2(.42+.25*h1(id),.72+.28*h1(id+5.)),0.);
    else if(k==${C.METAL}) p=vec3(sq*vec2(.55,.8)*(.6+.4*h1(id)),0.);
    else if(k==${C.PAPER}) p=vec3(sq*vec2(.72,1.),0.);
    else if(k==${C.LEAF}) p=vec3(d.x*.48*(1.-.35*d.y),d.y,0.);
    else if(k==${C.CONFETTI}) p=vec3(sq*vec2(.4,.75),0.);
    else p=vec3(d,0.);
    if(k==${C.PAPER}||k==${C.LEAF}||k==${C.METAL}||k==${C.CONFETTI}||k==${C.PLASTIC}){ float b=(k==${C.METAL}||k==${C.PLASTIC}?.5:.34)*(iS*2.-1.); p.z=p.y*p.y*b+p.x*p.y*b*.5; n=normalize(vec3(-p.y*b*.5,-2.*p.y*b,1.)); }
    vQ=d; vec4 c0=viewMatrix*vec4(iP.xyz,1.); float mn=-c0.z*.0017; float s=max(iP.w,mn)*smoothstep(.9,2.8,-c0.z); /* nothing may cover the lens */
    vec3 w; if(k==${C.FRUIT}||k==${C.RUBBLE}){ vec3 rt=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]), up=vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]); float cs=cos(iR.w), sn=sin(iR.w); if(k==${C.RUBBLE}) p.xy=mat2(cs,sn,-sn,cs)*p.xy; w=iP.xyz+(rt*p.x+up*p.y)*s; vN=vec3(0.); }
    else { w=iP.xyz+rot(p,iR.xyz,iR.w)*s; vN=rot(n,iR.xyz,iR.w); }
    vW=w; vC=iC.rgb; vec3 dir; vL=lightAt(w,dir); vDir=dir; vAmb=mix(uAmbDn,uAmbUp,.6); vHz=hazeAt(w); gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);
  }`;
const FRAG = /* glsl */`
  precision highp float; varying vec3 vC, vN, vW, vL, vAmb, vDir; varying vec4 vHz; varying vec2 vQ; flat varying int vT; flat varying float vS;
  ${GLSL_BASE}
  void main(){
    vec3 V=normalize(cameraPosition-vW), N; float r=length(vQ);
    if(vT==${C.FRUIT}||vT==${C.RUBBLE}){ vec3 rt=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]), up=vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]); vec2 q=vQ; if(vT==${C.RUBBLE}) q=(floor(vQ*1.6+vS*3.)+.5-vS*3.)/1.6; N=normalize(rt*q.x+up*q.y+V*sqrt(max(.08,1.-dot(q,q)))); }
    else { N=normalize(vN); if(dot(N,V)<0.) N=-N; }
    float d=dot(N,vDir); vec3 light=vAmb*1.9+uSkyHor*.5+vL*max(.34,.55+.75*d); vec3 c=vC*light;
    /* what the little mirror sees: lamps where the reflected ray meets the street light, or the sky */
    vec3 R=reflect(-V,N); vec3 lamp=lampAt(vW.xz+R.xz*min(5./max(abs(R.y),.15),20.)).rgb*uLampK*uNight; float sp=pow(max(0.,dot(R,normalize(vDir+vec3(0.,.001,0.)))),24.);
    if(vT==${C.GLASS}) c=vC*(light*.30+mix(uSkyHor,uSkyTop,max(R.y,0.))*.5)+(lamp*1.4+vL*.25)*vC+vL*sp*7.;
    else if(vT==${C.METAL}) c=c*.45+vC*(lamp*1.2+mix(uSkyHor,uSkyTop,max(R.y,0.)))+vL*sp*3.;
    else if(vT==${C.FRUIT}) c+=vL*sp*.5; else if(vT==${C.CONFETTI}) c=c*1.25+vL*sp*1.5; else if(vT==${C.PLASTIC}) c=c*1.35+vC*.05+vL*sp*2.;
    c=mix(c,vHz.rgb,vHz.a); gl_FragColor=vec4(max(c,0.),1.);
  }`;

export class Chips {
  readonly mesh: THREE.Mesh; live = 0;
  private px: Float32Array; private py: Float32Array; private pz: Float32Array; private vx: Float32Array; private vy: Float32Array; private vz: Float32Array; private t: Float32Array; private max: Float32Array; private sz: Float32Array; private sp: Float32Array; private an: Float32Array; private fl: Float32Array; private kind: Uint8Array; private rest: Uint8Array;
  private col: Float32Array; private axs: Float32Array; private sd: Float32Array; private cur = 0; private top = 0; private g = new THREE.InstancedBufferGeometry(); private iP: THREE.InstancedBufferAttribute; private iC: THREE.InstancedBufferAttribute; private iR: THREE.InstancedBufferAttribute; private iS: THREE.InstancedBufferAttribute; private all: THREE.InstancedBufferAttribute[];
  constructor(readonly cap: number, private ground: (x: number, z: number) => number) {
    const f = (): Float32Array => new Float32Array(cap); this.px = f(); this.py = f(); this.pz = f(); this.vx = f(); this.vy = f(); this.vz = f(); this.t = f(); this.max = f(); this.sz = f(); this.sp = f(); this.an = f(); this.fl = f(); this.sd = f(); this.kind = new Uint8Array(cap); this.rest = new Uint8Array(cap); this.col = new Float32Array(cap * 3); this.axs = new Float32Array(cap * 3);
    const v: number[] = [], ix: number[] = []; for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; v.push(Math.cos(a), Math.sin(a), i + 1); } for (let i = 1; i < 7; i++) ix.push(0, i, i + 1);
    const g = this.g; g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(v), 3)); g.setIndex(ix); const at = (n: string, k: number): THREE.InstancedBufferAttribute => { const a = new THREE.InstancedBufferAttribute(new Float32Array(cap * k), k); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a); return a; };
    this.iP = at('iP', 4); this.iC = at('iC', 4); this.iR = at('iR', 4); this.iS = at('iS', 1); this.all = [this.iP, this.iC, this.iR, this.iS]; g.instanceCount = 0;
    const m = new THREE.ShaderMaterial({ name: 'fx-chips', vertexShader: VERT, fragmentShader: FRAG, uniforms: { ...LIT }, side: THREE.DoubleSide }); this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.name = 'fx-chips'; this.mesh.renderOrder = 3;
  }
  /** r, g, b are linear. */
  add(kind: number, x: number, y: number, z: number, vx: number, vy: number, vz: number, size: number, r: number, g: number, b: number, life: number, floor: number): void {
    let i = this.cur; const n = this.cap; for (let k = 0; k < 24 && this.max[i] > 0; k++) i = i + 1 === n ? 0 : i + 1; this.cur = i + 1 === n ? 0 : i + 1; if (i >= this.top) this.top = i + 1; if (this.max[i] <= 0) this.live++;
    this.kind[i] = kind; this.rest[i] = 0; this.px[i] = x; this.py[i] = y; this.pz[i] = z; this.vx[i] = vx; this.vy[i] = vy; this.vz[i] = vz; this.t[i] = 0; this.max[i] = life; this.sz[i] = size; this.sd[i] = Math.random(); this.fl[i] = floor; this.an[i] = Math.random() * 6.28; this.sp[i] = MOVE[kind][4] * Math.min(1.25, Math.max(.3, .13 / size)) /* big pieces turn slowly */ * (.4 + Math.random()) * (Math.random() < .5 ? -1 : 1);
    const o = i * 3; this.col[o] = r; this.col[o + 1] = g; this.col[o + 2] = b; let a = Math.random() * 2 - 1, c = Math.random() * 2 - 1, d = Math.random() * 2 - 1; const l = Math.hypot(a, c, d) || 1; a /= l; c /= l; d /= l; this.axs[o] = a; this.axs[o + 1] = c; this.axs[o + 2] = d;
  }
  clear(): void { this.max.fill(0); this.live = 0; this.top = 0; this.cur = 0; this.g.instanceCount = 0; this.mesh.visible = false; }
  sim(dt: number, wx: number, wz: number, time: number): void {
    let live = 0, top = 0;
    for (let i = 0; i < this.top; i++) {
      if (this.max[i] <= 0) continue; if ((this.t[i] += dt) >= this.max[i]) { this.max[i] = 0; continue; } live++; top = i + 1; const m = MOVE[this.kind[i]], light = m[3] > 0;
      if (this.rest[i]) { if (light && Math.hypot(wx, wz) > 5) { this.px[i] += wx * dt * .5; this.pz[i] += wz * dt * .5; this.an[i] += dt * 4; } continue; }
      const d = Math.exp(-m[1] * dt); this.vx[i] = light ? wx + (this.vx[i] - wx) * d : this.vx[i] * d; this.vz[i] = light ? wz + (this.vz[i] - wz) * d : this.vz[i] * d; this.vy[i] = this.vy[i] * d - m[0] * dt;
      const fl = light ? Math.sin(time * 5 + this.sd[i] * 40) * m[3] : 0; this.px[i] += (this.vx[i] + fl) * dt; this.pz[i] += (this.vz[i] + fl * .6) * dt; this.py[i] += this.vy[i] * dt; this.an[i] += this.sp[i] * dt;
      if (this.py[i] < this.fl[i] + .02 && this.vy[i] < 0) {
        const real = this.ground(this.px[i], this.pz[i]); this.fl[i] = real;
        if (this.py[i] < real + .02) { this.py[i] = real + .02; if (-this.vy[i] * m[2] < 1.0) { this.rest[i] = 1; this.vx[i] = this.vz[i] = 0; const o = i * 3; this.axs[o] = 1; this.axs[o + 1] = 0; this.axs[o + 2] = 0; this.an[i] = Math.PI / 2 + (this.sd[i] - .5) * .5; } else { this.vy[i] *= -m[2]; this.vx[i] = this.vx[i] * .66 + (Math.random() - .5) * 1.4; this.vz[i] = this.vz[i] * .66 + (Math.random() - .5) * 1.4; this.sp[i] *= .7; } }
      }
    }
    this.live = live; this.top = top;
  }
  flush(): void {
    const P = this.iP.array as Float32Array, K = this.iC.array as Float32Array, R = this.iR.array as Float32Array, S = this.iS.array as Float32Array; let m = 0;
    for (let i = 0; i < this.top; i++) { if (this.max[i] <= 0) continue; const o = m * 4, q = i * 3, left = this.max[i] - this.t[i]; P[o] = this.px[i]; P[o + 1] = this.py[i]; P[o + 2] = this.pz[i]; P[o + 3] = this.sz[i] * Math.min(1, left * 2.2); K[o] = this.col[q]; K[o + 1] = this.col[q + 1]; K[o + 2] = this.col[q + 2]; K[o + 3] = this.kind[i]; R[o] = this.axs[q]; R[o + 1] = this.axs[q + 1]; R[o + 2] = this.axs[q + 2]; R[o + 3] = this.an[i]; S[m] = this.sd[i]; m++; }
    this.g.instanceCount = m; this.mesh.visible = m > 0; if (!m) return; for (let q = 0; q < 4; q++) { const b = this.all[q]; b.clearUpdateRanges(); b.addUpdateRange(0, m * b.itemSize); b.needsUpdate = true; }
  }
}
