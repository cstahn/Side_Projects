/**
 * Small solid bits that tumble and bounce: glass (crumbs, and long splinters of panes), splinters, sheet metal, plastic, carbon, paper, leaves, confetti, fruit, rubble. ONE draw call, six triangles each.
 * Six triangles are enough for a real block: seen from anywhere it shows three sides, so the vertex shader folds the fan of eight corners round the corner that is nearest to the eye.
 * Sheet metal is a crumpled fan: painted on one side, primer and bare steel on the other. Everything mirrors the street that is really there (uEnv).
 */
import * as THREE from 'three';
import { ENV, GLSL_BASE, GLSL_SUNNY, LIT, SHADE } from './shared';

export const C = { GLASS: 0, SPLINTER: 1, METAL: 2, PAPER: 3, LEAF: 4, CONFETTI: 5, FRUIT: 6, RUBBLE: 7, /** Broken cones, barriers, bins, trim: thin curved shards that keep their colour. */ PLASTIC: 8, /** Torn carbon fibre: thin stiff plates, glossy. */ CARBON: 9, /** Torn cloth: narrow strips that bend. */ CLOTH: 10, /** The big ones one can name while they fly: a wheel, a drum, a bonnet or a door. Never overwritten; they fly like the burning pieces of bursts.ts, so a trail stays on them. */ WHEEL: 11, DRUM: 12, PANEL: 13 } as const;
/** How each kind moves: gravity, air drag, bounce, flutter, spin. */
const MOVE: [number, number, number, number, number][] = [[15, .45, .42, 0, 16], [17, .7, .3, 0, 14], [17, .4, .4, 0, 13], [5, 2.6, .02, 2.4, 5], [3.4, 2.4, .02, 2.8, 5], [4.2, 2.8, .02, 3, 11], [18, .2, .5, 0, 8], [19, .25, .32, 0, 11], [16, .6, .48, 0, 14], [13, 1.1, .36, 0, 12], [5.2, 2.5, .02, 2.2, 5], [15, .35, .36, 0, 16], [15, .35, .38, 0, 14], [15, .35, .18, 0, 12]];

const VERT = /* glsl */`
  attribute vec4 iP; /* place, size */ attribute vec4 iC; /* colour, kind */ attribute vec4 iR; /* spin axis, angle */ attribute float iS; /* seed */
  varying vec3 vC, vN, vW, vL, vAmb, vDir, vP; varying vec4 vHz; varying vec2 vQ; flat varying int vT; flat varying vec4 vFN; /* side of a block it lies on, seed */ flat varying float vSun;
  ${GLSL_BASE}${GLSL_SUNNY}
  float h1(float x){ return fract(sin(x*78.233+iS*43.17)*43758.5453); }
  vec3 rot(vec3 p, vec3 a, float t){ float c=cos(t), s=sin(t); return p*c+cross(a,p)*s+a*dot(a,p)*(1.-c); }
  void main(){
    int k=int(iC.w+.5); vT=k; vec2 d=position.xy; float id=position.z; int n0=int(id-.5); vec3 p, n=vec3(0.,0.,1.); vec2 sq=d/max(max(abs(d.x),abs(d.y)),.001); vFN=vec4(0.,1.,0.,iS); vP=vec3(0.);
    vQ=d; vec4 c0=viewMatrix*vec4(iP.xyz,1.); float mn=-c0.z*.0015; float s=max(min(iP.w,-c0.z*.046),mn)*smoothstep(.9,2.8,-c0.z); /* nothing may cover the lens, and no loose piece is ever larger than a twelfth of the picture */ vec3 w;
    if(k==${C.FRUIT}){ vec3 rt=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]), up=vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]); w=iP.xyz+(rt*d.x+up*d.y)*s; vN=vec3(0.); }
    else if(k==${C.GLASS}||k==${C.SPLINTER}||k==${C.RUBBLE}||k==${C.PLASTIC}||k==${C.CARBON}){
      vec3 h=vec3(1.,.8+.3*h1(2.),.55+.4*h1(3.)); float bad=.10; bool flat_=k==${C.PLASTIC}||k==${C.CARBON}||(k==${C.GLASS}&&iS>1.); if(k==${C.GLASS}&&iS>1.){ h=vec3(.34+.45*h1(2.),1.,.022); bad=.62; } /* a long splinter of a pane */ if(k==${C.SPLINTER}){ h=vec3(.09+.05*h1(2.),1.,.05+.04*h1(3.)); bad=.35; } else if(k==${C.RUBBLE}){ h=vec3(.75,.55+.35*h1(2.),.35+.35*h1(3.)); bad=.62; } else if(k==${C.PLASTIC}){ h=vec3(.45+.3*h1(2.),.95,.045); bad=.55; } else if(k==${C.CARBON}){ h=vec3(.55+.35*h1(2.),.95,.022); bad=.5; }
      vec3 X=rot(vec3(1.,0.,0.),iR.xyz,iR.w), Y=rot(vec3(0.,1.,0.),iR.xyz,iR.w), Z=rot(vec3(0.,0.,1.),iR.xyz,iR.w), V=cameraPosition-iP.xyz, S=vec3(dot(V,X)<0.?-1.:1.,dot(V,Y)<0.?-1.:1.,dot(V,Z)<0.?-1.:1.);
      vec3 q=n0==0?vec3(1.):n0==1||n0==7?vec3(1.,-1.,1.):n0==2?vec3(1.,-1.,-1.):n0==3?vec3(1.,1.,-1.):n0==4?vec3(-1.,1.,-1.):n0==5?vec3(-1.,1.,1.):vec3(-1.,-1.,1.); q*=S;
      float c=q.x*1.7+q.y*3.1+q.z*5.3; /* every corner has its own small error, whichever side it is seen from */ if(flat_) c=q.x*1.7+q.y*3.1; p=q*h*(1.-bad*vec3(h1(c+20.),h1(c+31.),flat_?0.:h1(c+47.))); if(k==${C.PLASTIC}) p.z+=(p.y*p.y-.4)*.30*(iS*2.-1.);
      vP=p*iP.w; w=iP.xyz+(X*p.x+Y*p.y+Z*p.z)*s; vN=n0<=1?X*S.x:n0<4?X*S.x:n0<6?Y*S.y:Z*S.z; vFN.xyz=vN; /* the last corner of a triangle gives it its side */ }
    else if(k==${C.WHEEL}||k==${C.DRUM}){ /* a cylinder: its outline is that of both ends, so every corner slides to the end that stands out further there */
      vec3 X=rot(vec3(1.,0.,0.),iR.xyz,iR.w), Y=rot(vec3(0.,1.,0.),iR.xyz,iR.w), A=rot(vec3(0.,0.,1.),iR.xyz,iR.w), V=normalize(cameraPosition-iP.xyz), e=X*d.x+Y*d.y, o=cross(V,Y*d.x-X*d.y); if(dot(o,e)<0.) o=-o; float end=dot(o,A)>0.?1.:-1., on=dot(V,A);
      vP=vec3(d,end); w=iP.xyz+(e+A*end*(k==${C.WHEEL}?.36:1.45))*s; vN=normalize(mix(V-A*on,A*sign(on),smoothstep(.4,.85,abs(on)))); }
    else {
      if(k==${C.PANEL}){ p=vec3(sq*vec2(.60,.88)*(.88+.12*h1(id)),0.); p.z=abs(p.y)*(iS-.35)*.6+(h1(id*3.)-.5)*.13; }
      else if(k==${C.METAL}){ p=vec3(sq*vec2(.55,.85)*(.55+.45*h1(id)),0.); p.z=n0==0?0.:(h1(id*3.)-.5)*.75; }
      else if(k==${C.PAPER}) p=vec3(sq*vec2(.72,1.),0.); else if(k==${C.LEAF}) p=vec3(d.x*.48*(1.-.35*d.y),d.y,0.); else if(k==${C.CLOTH}) p=vec3(sq.x*.24*(1.-.5*h1(id))+sin(sq.y*2.2+iS*9.)*.16,sq.y*(1.-.18*h1(id+3.)),0.); else p=vec3(sq*vec2(.4,.75),0.);
      if(k!=${C.METAL}&&k!=${C.PANEL}){ float b=(k==${C.CLOTH}?.75:.34)*(iS*2.-1.); p.z=p.y*p.y*b+p.x*p.y*b*.5; n=normalize(vec3(-p.y*b*.5,-2.*p.y*b,1.)); }
      vP=p*iP.w; w=iP.xyz+rot(p,iR.xyz,iR.w)*s; vN=rot(n,iR.xyz,iR.w); }
    vW=w; vC=iC.rgb; vec3 dir; vSun=uNight<1.||uSunCol.b>.02?sunny(iP.xyz+vec3(0.,.05,0.)):0.; gSun=0.; vL=lightAt(iP.xyz,dir); vDir=dir; vAmb=mix(uAmbDn,uAmbUp,.6); vHz=hazeAt(w); gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);
  }`;
const FRAG = /* glsl */`
  precision highp float; precision highp samplerCube; uniform samplerCube uEnv; uniform vec4 uEnvK, uEnvP; varying vec3 vC, vN, vW, vL, vAmb, vDir, vP; varying vec4 vHz; varying vec2 vQ; flat varying int vT; flat varying vec4 vFN; flat varying float vSun;
  ${GLSL_BASE}
  /* what a mirror sees along r: the street round the camera, or a guess of it further away */
  vec3 street(vec3 r, float lod){ vec3 far=mix(uAmbDn*.4+uAmbUp*.1,mix(uSkyHor,uSkyTop,max(r.y,0.)),smoothstep(-.12,.12,r.y)); if(uEnvK.x<.5) return far; float k=smoothstep(uEnvK.z,uEnvK.z*.7,distance(vW.xz,uEnvP.xz)); return k<=0.?far:mix(far,textureLod(uEnv,r,lod).rgb*uEnvK.w,k); }
  void main(){
    vec3 V=normalize(cameraPosition-vW), N; float r=length(vQ); bool block=vT==${C.GLASS}||vT==${C.SPLINTER}||vT==${C.RUBBLE}||vT==${C.PLASTIC}||vT==${C.CARBON}, back=false;
    if(vT==${C.FRUIT}){ vec3 rt=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]), up=vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]); N=normalize(rt*vQ.x+up*vQ.y+V*sqrt(max(.08,1.-dot(vQ,vQ)))); }
    else if(block) N=vFN.xyz; else if(vT==${C.METAL}||vT==${C.PANEL}){ N=normalize(cross(dFdx(vW),dFdy(vW))+vec3(0.,1e-9,0.)); back=!gl_FrontFacing; if(dot(N,V)<0.) N=-N; } else { N=normalize(vN); if(dot(N,V)<0.) N=-N; }
    vec3 base=vC; float rough=.6, f0=.04, coat=1.;
    if(vT==${C.WHEEL}){ float q=length(vP.xy); base=q<.5?vec3(.30,.30,.31)*(q>.14&&q<.40?.45:1.):vec3(.018); rough=q<.5?.35:.85; f0=q<.5?.3:.03; }
    else if(vT==${C.DRUM}){ float b=abs(vP.z); base*=mix(.35,1.,smoothstep(.02,.09,abs(b-.40)))*(b>.93?.6:1.); rough=.35; }
    else if(vT==${C.METAL}||vT==${C.PANEL}){ float worn=fract(vFN.w*17.3); if(back||worn<.18){ base=worn<.55?vec3(.17,.165,.155):vec3(.30,.31,.32); f0=worn<.55?.04:.45; rough=.5; } else rough=.18; /* paint inside, primer or bare steel behind */ }
    else if(vT==${C.PLASTIC}) rough=.38; else if(vT==${C.CARBON}){ vec2 g=floor(vP.xy/.006); base=vec3(mod(g.x+g.y,2.)<1.?.016:.040); rough=.12; } else if(vT==${C.RUBBLE}||vT==${C.SPLINTER}) { rough=.9; f0=.02; base*=.80+.32*fract(vFN.w*9.7+dot(vFN.xyz,vec3(1.3,2.1,3.7))); } else if(vT==${C.FRUIT}) rough=.3; else { rough=.9; f0=.01; }
    float nl=max(dot(N,uSunDir),0.), nv=max(dot(N,V),0.); vec3 sun=uSunCol*vSun, amb=uEnvK.x>.5&&distance(vW.xz,uEnvP.xz)<uEnvK.z*.8?textureLod(uEnv,N,uEnvK.y).rgb*uEnvK.w:mix(uAmbDn,uAmbUp,N.y*.5+.5); vec3 light=amb+sun*nl+vL*max(.18,.45+.75*dot(N,vDir));
    vec3 R=reflect(-V,N), H=normalize(uSunDir+V); float fr=f0+(1.-f0)*pow(1.-nv,5.)*(1.-rough*.7); float a2=rough*rough*rough*rough+.0004, nh=max(dot(N,H),0.), dd=nh*nh*(a2-1.)+1., gg=a2/(dd*dd)*.25; float hot=pow(max(dot(R,normalize(vDir+vec3(0.,.001,0.))),0.),mix(90.,12.,rough));
    vec3 c;
    if(vT==${C.GLASS}){ /* a cube of safety glass: one sees the street through it, bent, and every side that turns past a lamp flashes */ vec3 T=refract(-V,N,.66); vec3 inside=street(T,2.)*.62*vC+street(reflect(T,vFN.yzx),2.)*.30*vC; fr=.06+.94*pow(1.-nv,4.); float g2=.00035, d2=nh*nh*(g2-1.)+1.; c=mix(inside,street(R,1.),fr)+sun*min(g2/(d2*d2)*.05,14.)*(.3+nl)+vL*pow(max(dot(R,normalize(vDir+vec3(0.,.001,0.))),0.),40.)*5.+(sun*.10+vL*.12)*vC; }
    else c=base*light*(f0>.2?.35:1.)+mix(vec3(1.),base/.35,step(.2,f0))*street(R,rough*4.)*fr+sun*nl*min(gg,9.)*f0*4.+vL*hot*f0*(1.-rough)*9.;
    if(vT==${C.CONFETTI}) c*=1.25;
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
    const m = new THREE.ShaderMaterial({ name: 'fx-chips', vertexShader: VERT, fragmentShader: FRAG, uniforms: { ...LIT, ...SHADE, ...ENV }, side: THREE.DoubleSide }); this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.name = 'fx-chips'; this.mesh.renderOrder = 3;
  }
  /** r, g, b are linear. */
  add(kind: number, x: number, y: number, z: number, vx: number, vy: number, vz: number, size: number, r: number, g: number, b: number, life: number, floor: number): void {
    let i = this.cur; const n = this.cap; for (let k = 0; k < 24 && this.max[i] > 0; k++) i = i + 1 === n ? 0 : i + 1; for (let k = 0; k < 24 && this.max[i] > 0 && this.kind[i] >= C.WHEEL; k++) i = i + 1 === n ? 0 : i + 1; this.cur = i + 1 === n ? 0 : i + 1; if (i >= this.top) this.top = i + 1; if (this.max[i] <= 0) this.live++;
    this.kind[i] = kind; this.rest[i] = 0; this.px[i] = x; this.py[i] = y; this.pz[i] = z; this.vx[i] = vx; this.vy[i] = vy; this.vz[i] = vz; this.t[i] = 0; this.max[i] = life; this.sz[i] = size; this.sd[i] = Math.random() * .999 + (kind === C.GLASS && size > .04 ? 1 : 0) /* over 1 = a splinter of a pane, not a crumb */; this.fl[i] = floor; this.an[i] = Math.random() * 6.28; this.sp[i] = MOVE[kind][4] * Math.min(1.4, Math.max(.3, .13 / size)) /* big pieces turn slowly */ * (.4 + Math.random()) * (Math.random() < .5 ? -1 : 1);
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
      if (this.py[i] < this.fl[i] + (this.kind[i] >= C.WHEEL ? this.sz[i] * .4 : .02) && this.vy[i] < 0) {
        const real = this.ground(this.px[i], this.pz[i]); this.fl[i] = real; const lie = this.kind[i] >= C.WHEEL ? this.sz[i] * (this.kind[i] === C.PANEL ? .12 : .36) : .02;
        if (this.py[i] < real + lie) { this.py[i] = real + lie; if (-this.vy[i] * m[2] < 1.0) { this.rest[i] = 1; this.vx[i] = this.vz[i] = 0; const o = i * 3; this.axs[o] = 1; this.axs[o + 1] = 0; this.axs[o + 2] = 0; this.an[i] = Math.PI / 2 + (this.sd[i] % 1 - .5) * .5; } else { this.vy[i] *= -m[2]; this.vx[i] = this.vx[i] * .66 + (Math.random() - .5) * 1.4; this.vz[i] = this.vz[i] * .66 + (Math.random() - .5) * 1.4; this.sp[i] *= .7; } }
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
