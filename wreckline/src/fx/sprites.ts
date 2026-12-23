/**
 * Everything soft or streaky in the air, in ONE draw call: smoke, fireballs, sparks, flames, spray, beams and flashes.
 *
 * Blending is "premultiplied": a sprite may cover what is behind it (smoke), add light (sparks), or do both (a fireball that
 * cools into black smoke). That is why one draw call is enough, and why they can be sorted together.
 * Smoke is lit in the vertex shader by the lamp map, the short-lived lights and the headlights, so it picks up neon by itself.
 */
import * as THREE from 'three';
import type { V3 } from '../core/types';
import { smooth } from '../core/math';
import { GLSL_BASE, LIT } from './shared';
import { puffTexture } from './atlas';

export const T = {
  SMOKE: 0,   // lit, covers. rgb = its own colour
  BALL: 1,    // fireball: `heat` 1.5 = white, 1 = orange, 0 = only smoke
  STREAK: 2,  // spark or drop, stretched along its speed, adds light. rgb = light
  FLASH: 3,   // soft star of light. rgb = light
  RING: 4,    // shock ring in the air. rgb = light
  JET: 5,     // boost flame along the axis. rgb = outer colour
  BEAM: 6,    // light cone in fog along the axis. rgb = light
  MIST: 7,    // fine spray and rain dust: lit, grainy
  DROP: 8,    // stretched water: lit, a little see-through
  LICK: 9,    // tongue of flame that rises. rgb unused
} as const;

const VERT = /* glsl */`
  attribute vec4 iP; /* place, half size */ attribute vec4 iC; /* colour, opacity */ attribute vec4 iA; /* axis (half length), kind */ attribute vec4 iM; /* age 0..1, turn, heat, seed */
  uniform vec2 uPx; uniform vec4 uCar; varying vec2 vQ, vUv; varying vec4 vC; varying vec3 vL, vAmb; varying vec3 vDir; varying vec4 vHz; flat varying int vT; varying vec4 vM; varying float vSoft; flat varying vec2 vRot; flat varying float vGk;
  ${GLSL_BASE}
  void main(){
    vec2 q=position.xy*2.; vQ=q; vGk=uGlowK; vT=int(iA.w+.5); vM=iM; vC=iC; float s=iP.w, k=1.; vec3 c=iP.xyz, w; vec4 vc=viewMatrix*vec4(c,1.); float depth=-vc.z;
    float al=length(iA.xyz); vec3 rt=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]), up=vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]);
    if(al>.001){
      vec3 ax=iA.xyz/al, tv=normalize(cameraPosition-c); vec3 sd=cross(ax,tv); float sl=length(sd); sd=sl>.02?sd/sl:rt;
      float mn=depth*uPx.x*(vT==${T.STREAK}||vT==${T.DROP}?1.05:.0); if(mn>s){ k=s/mn; s=mn; }
      float wide=vT==${T.BEAM}?mix(.10,1.,q.y*.5+.5):1.; float endOn=smoothstep(.0,.35,sl);
      w=c+iA.xyz*q.y+sd*q.x*s*wide; if(vT==${T.JET}||vT==${T.LICK}) w+=up*q.y*s*(1.-endOn)*.6; if(vT==${T.BEAM}) k*=mix(.25,1.,endOn);
    } else w=c+(rt*q.x+up*q.y)*s;
    float a=iM.y, cs=cos(a), sn=sin(a); vRot=vec2(cs,sn); vec2 r=mat2(cs,sn,-sn,cs)*q; float cell=floor(iM.w*4.); if(vT==${T.BALL}) cell=floor(iM.w*2.); if(vT==${T.MIST}) cell=2.+floor(iM.w*2.);
    vUv=(r*.49+.5+vec2(mod(cell,2.),floor(cell*.5)))*.5;
    vec4 lm=lampAt(w.xz); vSoft=w.y-lm.a;
    /* readability comes first: nothing soft may sit on the lens, or between the lens and the player's car */
    if(vT==${T.BALL}||vT==${T.LICK}) k*=smoothstep(1.4,4.2+s*1.5,depth)*(1.-smoothstep(.15,.33,s/max(depth,.1))*smoothstep(.03,.13,iM.x))*smoothstep(1.2,.7,s/max(depth,.1)); /* a blast in your face is gone after 0.3 s */
    else if(vT==${T.SMOKE}||vT==${T.MIST}) k*=smoothstep(1.6,5.+s*1.4,depth)*smoothstep(.72,.45,s/max(depth,.1)); /* a cloud that would fill the picture makes room */ else if(vT==${T.STREAK}) k*=smoothstep(.5,3.,depth); else k*=smoothstep(.15,.7,depth);
    if(uCar.w>0.&&(vT==${T.SMOKE}||vT==${T.BALL}||vT==${T.MIST})){ vec3 tc=uCar.xyz-cameraPosition, ts=c-cameraPosition; float cd=length(tc); vec3 u=tc/max(cd,.1); float along=dot(ts,u), side=length(ts-u*along); k*=1.-uCar.w*.86*smoothstep(cd+1.6,cd-.4,along)*step(0.,along)*smoothstep(2.4+s*.7,1.0,side*cd/max(along,1.)); }
    vec3 dir=vec3(0.); vL=vec3(0.); vAmb=vec3(0.);
    if(vT==${T.SMOKE}||vT==${T.BALL}||vT==${T.MIST}||vT==${T.DROP}){ vL=lightAt(mix(c,w,.8),dir); vAmb=mix(uAmbDn,uAmbUp,.65)*1.25+uSkyHor*.35+uGlowCol*.22*uNight; if(vT==${T.SMOKE}||vT==${T.MIST}){ vL*=.85/(1.+lum(vL)*.6); vAmb*=.95; } }
    vDir=(viewMatrix*vec4(dir,0.)).xyz; vHz=hazeAt(w); vC.a*=k; gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);
    if(vC.a<.006||depth<.12) gl_Position=vec4(2.,2.,2.,1.);
  }`;
const FRAG = /* glsl */`
  precision highp float; uniform sampler2D tPuff; uniform float uTime; varying vec2 vQ, vUv; varying vec4 vC; varying vec3 vL, vAmb, vDir; varying vec4 vHz; flat varying int vT; varying vec4 vM; varying float vSoft; flat varying vec2 vRot; flat varying float vGk;
  float lum3(vec3 c){ return dot(c,vec3(.3,.55,.15)); }
  /* glowing gas: red edge, orange body, white core */
  vec3 fire(float h){ h=max(h,0.); return vec3(3.9,.66,.055)*smoothstep(.04,.60,h)*(.25+h*.75)+vec3(3.2,2.5,1.4)*smoothstep(.80,1.38,h); }
  vec3 puffLight(vec4 t){ vec2 n=t.rg*2.-1.; n=mat2(vRot.x,-vRot.y,vRot.y,vRot.x)*n; vec3 N=vec3(n,sqrt(max(.05,1.-dot(n,n)))); float d=dot(N,vDir); return vAmb*(.75+.25*N.y)+vL*max(.12,.46+.62*d); }
  void main(){
    vec3 c=vec3(0.); float a=0., add=1.-vHz.a, age=vM.x;
    if(vT==${T.STREAK}){ float x=1.-abs(vQ.x), t=vQ.y*.5+.5; float e=x*sqrt(x)*(.12+.88*t*t)*smoothstep(1.,.9,t); c=1.7*vec3(1.,1.-.5*age,1.-.75*age)*(vC.rgb+vec3(1.,.9,.6)*lum3(vC.rgb)*.45*smoothstep(.75,1.,t)*x)*e*vC.a*add; }
    else if(vT==${T.DROP}){ float x=1.-abs(vQ.x), t=vQ.y*.5+.5; float e=x*smoothstep(0.,.5,t)*smoothstep(1.,.85,t)*vC.a; c=(vL*2.6+vAmb*2.4)*vC.rgb*e; a=e*.35; c=mix(c,vHz.rgb*a,vHz.a); }
    else if(vT==${T.FLASH}){ float r=length(vQ); float g=pow(max(0.,1.-r),3.)*1.1+exp(-r*r*60.)*2.4; float st=(exp(-abs(vQ.y)*34.)*pow(max(0.,1.-abs(vQ.x)),2.)+exp(-abs(vQ.x)*46.)*pow(max(0.,1.-abs(vQ.y)),3.)*.5)*vM.z; c=vC.rgb*(g+st)*vC.a*add; }
    else if(vT==${T.RING}){ float r=length(vQ); float e=smoothstep(.70,.955,r)*smoothstep(1.,.965,r); float n=texture2D(tPuff,vec2(atan(vQ.y,vQ.x)*.16+vM.w,.25+age*.2)).b; c=vC.rgb*(e*e*(.4+1.1*n)+.10*smoothstep(1.,.2,r))*vC.a*add*smoothstep(0.,3.5,vSoft); /* melts into the road instead of being cut by it */ }
    else if(vT==${T.JET}){ float t=vQ.y*.5+.5; float n=texture2D(tPuff,vec2(vQ.x*.11+vM.w,t*.32-uTime*2.9)).b-.45; float x=vQ.x+n*t*.55; float w=(1.-t)*(.42+.58*smoothstep(0.,.22,t))*(1.+n*.5); float e=smoothstep(w,w*.25,abs(x))*smoothstep(1.,.45,t);
      float core=smoothstep(w*.55,0.,abs(x))*smoothstep(.75,0.,t); float dia=.62+.75*pow(.5+.5*cos(t*30.-1.2),3.)*smoothstep(.62,.05,t); vec3 tip=mix(vC.rgb,vec3(1.1,.12,1.35),smoothstep(.25,.9,t)*.75); c=(tip*e*2.4*(1.15-t)+vec3(2.6,3.4,4.2)*core*dia)*vC.a*add; }
    else if(vT==${T.BEAM}){ float t=vQ.y*.5+.5; float n=texture2D(tPuff,vec2(vQ.x*.13+uTime*.021+vM.w,t*.45-uTime*.05)).b; float e=pow(max(0.,1.-abs(vQ.x)),1.5)*exp(-t*2.1)*smoothstep(1.,.45,t)*smoothstep(0.,.02,t); c=vC.rgb*e*(.25+1.6*n)*vC.a*add*smoothstep(-.02,.5,vSoft); }
    else if(vT==${T.LICK}){ vec4 t=texture2D(tPuff,vUv); float y=vQ.y*.5+.5; float n=texture2D(tPuff,vec2(vQ.x*.16+vM.w,y*.20-uTime*.62)).b, n2=texture2D(tPuff,vec2(vQ.x*.31-vM.w,y*.36-uTime*1.05)).b;
      float body=(1.-abs(vQ.x*(1.-.25*y)+(n-.5)*1.7*y))*1.30-y*.92; float h=body+(n*.7+n2*.5)-.62; h*=smoothstep(0.,.10,y)*smoothstep(1.,.72,abs(vQ.x)); c=fire(h*vM.z)*vC.a*add; a=clamp(h*.5,0.,.45)*vC.a; }
    else {
      /* a turned puff samples past its own cell at the corners, and a young one is not empty where the picture is: close both off, or the square shows */
      vec4 t=texture2D(tPuff,vUv); t.a*=smoothstep(1.,.60,length(vQ)); float ground=smoothstep(-.05,.55,vSoft)*smoothstep(0.,.10,t.a);
      if(vT==${T.BALL}){
        float heat=vM.z; float eat=mix(-.05,.80,smoothstep(.25,1.,age)); a=smoothstep(eat,eat+mix(.52,.34,smoothstep(.0,.3,age)),t.a*(.55+.7*t.b))*vC.a*ground;
        /* patches cool at different moments; what has cooled is soot, lit by what still burns */
        /* and every billow is deepest in its middle: its rim and its creases are the first to go from white to orange to red */ vec2 nn=t.rg*2.-1.; float rim=1.-sqrt(max(0.,1.-dot(nn,nn))); float hc=clamp(heat,0.,1.), h=heat*1.36-t.b*mix(.80,.46,hc)-.17*(1.-hc)+(t.a-.6)*.36*heat-rim*.62*min(heat,1.15); vec3 e=fire(h)*smoothstep(.0,.16,heat); float soot=1.-smoothstep(.0,.5,h);
        c=vC.rgb*puffLight(t)*a*soot+vec3(.75,.12,.012)*smoothstep(.05,.55,heat)*(1.-t.b)*a*soot; c+=e*a*(1.-vHz.a*.6); c=mix(c,vHz.rgb*a,vHz.a*.8);
      } else if(vT==${T.MIST}){ vec4 f=texture2D(tPuff,vUv*3.7+vM.w); float g=t.a*(.35+.65*t.b)*(.45+1.1*f.b*f.b); a=smoothstep(age*.30,age*.30+.95,g*2.3)*vC.a*ground; c=vC.rgb*(vAmb+vL*(.75+.55*max(0.,.3-vDir.z)))*a; c=mix(c,vHz.rgb*a,vHz.a); }
      else { float eat=mix(-.15,.62,age*age); a=smoothstep(eat,eat+.75,t.a*(.62+.5*t.b))*vC.a*ground; c=vC.rgb*puffLight(t)*a; c=mix(c,vHz.rgb*a,vHz.a); }
    }
    if(vT!=${T.SMOKE}&&vT!=${T.MIST}&&vT!=${T.DROP}) c*=.55+.45*min(vGk,1.);
    if(a<.002&&max(c.r,max(c.g,c.b))<.003) discard; gl_FragColor=vec4(max(c,0.),clamp(a,0.,1.));
  }`;

const BUCKETS = 256, ss = smooth;
/** Crash Mode, in layers over the whole picture: how much smoke, how much burning gas, and how much of everything soft together with flashes and shock rings, is drawn at most. First goes what nobody
 *  can see: puffs behind other puffs that already hide them (a coarse picture of GW x GH cells says which). Only what is still over the limit is thinned out: some puffs go, the others get denser
 *  (`denser`). Smoke gives way first, but keeps half of its share; fire always keeps most of its puffs, also while it cools, so a blast stays as big as it is. */ export const RATION = { soft: 2, hot: 2.1, all: 3.4, least: .16, fire: .65 };
const GW = 32, GH = 16;
/** A flash or a ring that is weaker than this only costs. */ const FAINT = .045;
/** Opacity of a puff that stands for 1/keep of them, two at most: in a thick cloud that is enough, and a lone puff over the street must not turn into a black ball. */ export const denser = (a: number, keep: number): number => (a <= 0 ? 0 : Math.max(a, Math.min(.94, 1 - Math.pow(1 - Math.min(.99, a), 1 / Math.max(.5, keep)))));
/** Share of the player's clock that flashes keep in slow motion, and the part of a fireball's life in which it is white. */ export const QUICK = .75, WHITE = .22;
export class Sprites {
  readonly mesh: THREE.Mesh; live = 0; /** How many times the soft sprites cover the whole screen (what the graphics chip pays for). */ fill = 0; /** 0..1 how far that is over what a phone can take: then a part of the older smoke steps back. */ private crowd = 0;
  /** Crash Mode: the camera stands 17 m from a burning wreck for ten seconds. Then smoke is rationed (RATION), and what drifts between the lens and the wreck steps aside. */ ration = false; /** Layers over the picture before anything is thinned out, clipped to the picture: smoke and cooling fire, burning gas. */ readonly want = { soft: 0, hot: 0 }; /** Shares that are drawn now. */ readonly keep = { soft: 1, hot: 1 };
  readonly px: Float32Array; readonly py: Float32Array; readonly pz: Float32Array; readonly vx: Float32Array; readonly vy: Float32Array; readonly vz: Float32Array;
  readonly ax: Float32Array; readonly ay: Float32Array; readonly az: Float32Array;
  private t: Float32Array; private max: Float32Array; private s0: Float32Array; private s1: Float32Array; private rot: Float32Array; private spin: Float32Array; private drag: Float32Array; private grav: Float32Array;
  private cr: Float32Array; private cg: Float32Array; private cb: Float32Array; private ca: Float32Array; private heat: Float32Array; private seed: Float32Array; private floor: Float32Array; private len: Float32Array; private kind: Uint8Array; private flag: Uint8Array;
  private order: Uint16Array; private key: Uint8Array; private count = new Uint16Array(BUCKETS + 1); private cur = 0; private top = 0;
  private iP: THREE.InstancedBufferAttribute; private iC: THREE.InstancedBufferAttribute; private iA: THREE.InstancedBufferAttribute; private iM: THREE.InstancedBufferAttribute; private all: THREE.InstancedBufferAttribute[]; private g = new THREE.InstancedBufferGeometry(); /** Player's car, w = how much to keep it clear of smoke. */ readonly car = { value: new THREE.Vector4(0, 0, 0, 0) }; private px2 = { value: new THREE.Vector2(.002, 0) };

  constructor(readonly cap: number, private ground: (x: number, z: number) => number) {
    const f = (): Float32Array => new Float32Array(cap); this.px = f(); this.py = f(); this.pz = f(); this.vx = f(); this.vy = f(); this.vz = f(); this.ax = f(); this.ay = f(); this.az = f();
    this.t = f(); this.max = f(); this.s0 = f(); this.s1 = f(); this.rot = f(); this.spin = f(); this.drag = f(); this.grav = f(); this.cr = f(); this.cg = f(); this.cb = f(); this.ca = f(); this.heat = f(); this.seed = f(); this.floor = f(); this.len = f();
    this.kind = new Uint8Array(cap); this.front = f(); this.flag = new Uint8Array(cap); this.order = new Uint16Array(cap); this.key = new Uint8Array(cap);
    const g = this.g; g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-.5, -.5, 0, .5, -.5, 0, .5, .5, 0, -.5, .5, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    const at = (n: string): THREE.InstancedBufferAttribute => { const a = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a); return a; };
    this.iP = at('iP'); this.iC = at('iC'); this.iA = at('iA'); this.iM = at('iM'); this.all = [this.iP, this.iC, this.iA, this.iM]; g.instanceCount = 0;
    const m = new THREE.ShaderMaterial({ name: 'fx-sprites', vertexShader: VERT, fragmentShader: FRAG, uniforms: { ...LIT, tPuff: { value: puffTexture() }, uPx: this.px2, uCar: this.car }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendEquation: THREE.AddEquation });
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 20.5; /* smoke hides street-lamp halos (20) but not the lamps of cars (21) */ this.mesh.visible = false; this.mesh.name = 'fx-sprites';
  }
  /** Add one. Returns its slot so the caller can set axis, floor and so on with the helpers below. Never fails: the oldest one goes when full. */
  add(kind: number, x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, s0: number, s1: number, r: number, g: number, b: number, a: number, drag = 0, grav = 0, heat = 0): number {
    let i = this.cur; const n = this.cap; for (let k = 0; k < 48 && this.max[i] > 0; k++) i = i + 1 === n ? 0 : i + 1; // look for a free slot nearby
    this.cur = i + 1 === n ? 0 : i + 1; if (i >= this.top) this.top = i + 1; if (this.max[i] <= 0) this.live++;
    this.kind[i] = kind; this.flag[i] = 0; this.px[i] = x; this.py[i] = y; this.pz[i] = z; this.vx[i] = vx; this.vy[i] = vy; this.vz[i] = vz; this.t[i] = 0; this.max[i] = Math.max(life, 1e-4); this.s0[i] = s0; this.s1[i] = s1; this.cr[i] = r; this.cg[i] = g; this.cb[i] = b; this.ca[i] = a;
    this.drag[i] = drag; this.grav[i] = grav; this.heat[i] = heat; this.seed[i] = Math.random() * .9999; this.rot[i] = Math.random() * 6.283; this.spin[i] = (Math.random() - .5) * 1.2; this.ax[i] = this.ay[i] = this.az[i] = 0; this.len[i] = 0; this.floor[i] = -1e9; return i;
  }
  /** Stretched along its own speed: sec = shutter time. floor = ground height it bounces on. */
  streak(i: number, sec: number, floor: number): void { this.len[i] = sec; this.floor[i] = floor; }
  /** Fixed axis (half length vector) for jets, beams and flames. */
  axis(i: number, x: number, y: number, z: number): void { this.ax[i] = x; this.ay[i] = y; this.az[i] = z; }
  /** Drawn for one frame only, wherever the owner puts it. */
  once(i: number, age = .3, seed = -1): void { this.flag[i] = 1; this.t[i] = age; this.max[i] = 1; if (seed >= 0) this.seed[i] = seed; }
  clear(): void { this.max.fill(0); this.live = 0; this.top = 0; this.cur = 0; this.g.instanceCount = 0; this.mesh.visible = false; }

  /** wx, wz = wind in m/s. push = a car that drags smoke along with it. real = seconds on the player's clock: in slow motion a flash and the white
   *  start of a fireball go by at (nearly) full speed, otherwise the brightest 60 ms of a crash hide the car for a third of a second. */
  sim(game: number, wx: number, wz: number, push?: { p: V3; v: V3 }, real = game): void {
    const quick = game > 0 ? Math.max(game, real * QUICK) : 0; let live = 0, top = 0; const n = this.top, px = push ? push.p.x : 0, py = push ? push.p.y + .7 : 0, pz = push ? push.p.z : 0, sp = push ? Math.hypot(push.v.x, push.v.z) : 0;
    for (let i = 0; i < n; i++) {
      if (this.max[i] <= 0) continue; if (this.flag[i]) { this.max[i] = 0; continue; }
      const k = this.kind[i], dt = k === T.FLASH || (k === T.BALL && this.heat[i] > 1 && this.t[i] < this.max[i] * WHITE) ? quick : game;
      const t = (this.t[i] += dt); if (t >= this.max[i]) { this.max[i] = 0; continue; } live++; top = i + 1;
      const d = Math.exp(-this.drag[i] * dt); let vx = this.vx[i], vy = this.vy[i], vz = this.vz[i];
      if (k === T.SMOKE || k === T.BALL || k === T.MIST) {
        vx = wx + (vx - wx) * d; vz = wz + (vz - wz) * d; vy = vy * d - this.grav[i] * dt;
        if (sp > 6) { const dx = this.px[i] - px, dy = this.py[i] - py, dz = this.pz[i] - pz, q = dx * dx + dy * dy + dz * dz; if (q < 7) { const f = (1 - q / 7) * Math.min(1, dt * 7); vx += (push!.v.x * .45 - vx) * f + dx * f * 3; vz += (push!.v.z * .45 - vz) * f + dz * f * 3; vy += f * 1.6; } }
      } else { vx *= d; vz *= d; vy = vy * d - this.grav[i] * dt; }
      let y = this.py[i] + vy * dt; const fl = this.floor[i];
      if (y < fl + .015 && vy < 0) {                                  // bounce: check the real ground once, then lose speed
        const real = this.ground(this.px[i], this.pz[i]); if (y < real + .015) { y = real + .02; if (k === T.DROP) { this.max[i] = 0; continue; } const b = .28 + Math.random() * .27; vy = -vy * b; const s = .62 + Math.random() * .25, j = Math.abs(vy) * .35; vx = vx * s + (Math.random() - .5) * j; vz = vz * s + (Math.random() - .5) * j; this.t[i] += this.max[i] * .06; } this.floor[i] = real;
      }
      this.vx[i] = vx; this.vy[i] = vy; this.vz[i] = vz; this.px[i] += vx * dt; this.py[i] = y; this.pz[i] += vz * dt; this.rot[i] += this.spin[i] * dt;
    }
    this.live = live; this.top = top;
  }
  /** Crash Mode: opacity of a puff after everything between the lens and the wreck has stepped aside. `shown` is what the vertex shader leaves of it (the same rules); on top of that big puffs that are
   *  nearer than the wreck go, and what would only be a faint veil over the picture is not drawn at all. */
  private aside(i: number, kind: number, s: number, u: number, a: number): number {
    const c = this.view, dx = this.px[i] - c[0], dy = this.py[i] - c[1], dz = this.pz[i] - c[2], d = dx * c[3] + dy * c[4] + dz * c[5]; if (d < .3) return 0; const r = s / d, car = this.car.value;
    let shown = kind === T.BALL ? ss(1.4, 4.2 + s * 1.5, d) * (1 - ss(.15, .33, r) * ss(.03, .13, u)) * (1 - ss(.7, 1.2, r)) : ss(1.6, 5 + s * 1.4, d) * (1 - ss(.45, .72, r)), stay = 1;
    if (car.w > 0) {
      const tx = car.x - c[0], ty = car.y - c[1], tz = car.z - c[2], cd = Math.max(.1, Math.hypot(tx, ty, tz)), along = (dx * tx + dy * ty + dz * tz) / cd, w = Math.min(1, car.w); stay = 1 - .85 * w * ss(.10, .25, u) * ss(.13, .30, r) * (1 - ss(cd - 4, cd - .5, along));
      if (along > 0) shown *= 1 - .86 * w * (1 - ss(cd - .4, cd + 1.6, along)) * (1 - ss(1, 2.4 + s * .7, Math.sqrt(Math.max(0, dx * dx + dy * dy + dz * dz - along * along)) * cd / Math.max(along, 1)));
    }
    const k = a * stay * ss(.012, .05, a * stay * shown); this.shown = k * shown; return k;
  }
  private shown = 0; private open = new Float32Array(GW * GH); private front: Float32Array;
  /** Opacity by age, without everything the camera has a say in. */
  private aged(k: number, u: number): number { const inv = 1 - u; return k === T.BALL ? Math.min(1, inv * 2.6) * Math.min(1, u * 30 + .5) : Math.min(1, u * 9) * inv * Math.sqrt(inv); }
  /** Crash Mode, near to far: which puffs are hidden behind others (`front`, 0 = nobody sees it), how many layers the rest would paint, and what share of them may stay. Quickly down, slowly up again. */
  private share(cam: THREE.PerspectiveCamera, m: number): void {
    const e = cam.matrixWorld.elements, c = this.view, lens = 1 / Math.tan(cam.fov * Math.PI / 360), side = lens / cam.aspect, open = this.open; c[0] = e[12]; c[1] = e[13]; c[2] = e[14]; c[3] = -e[8]; c[4] = -e[9]; c[5] = -e[10]; open.fill(1); let soft = 0, hot = 0, rest = 0;
    for (let j = m - 1; j >= 0; j--) {
      const i = this.order[j], k = this.kind[i], gas = k === T.SMOKE || k === T.BALL || k === T.MIST; if (this.flag[i] || (!gas && k !== T.FLASH && k !== T.RING)) continue; const u = this.t[i] / this.max[i], inv = 1 - u, s = this.s0[i] + (this.s1[i] - this.s0[i]) * (1 - inv * inv * inv); this.front[i] = 1; if (gas ? this.aside(i, k, s, u, this.ca[i] * this.aged(k, u)) < .004 : inv * inv * this.ca[i] < FAINT) continue;
      const dx = this.px[i] - c[0], dy = this.py[i] - c[1], dz = this.pz[i] - c[2], d = dx * c[3] + dy * c[4] + dz * c[5]; if (d < .3) continue; const x = (dx * e[0] + dy * e[1] + dz * e[2]) / d * side, y = (dx * e[4] + dy * e[5] + dz * e[6]) / d * lens, w = s / d * side, l = s / d * lens;
      let q = Math.max(0, Math.min(1, x + w) - Math.max(-1, x - w)) * Math.max(0, Math.min(1, y + l) - Math.max(-1, y - l)) / 4; if (!gas) { rest += q; continue; } if (q <= 0) continue;
      // the cells it lies on: how open is the view to it, and how much does it close for those behind? Its rim and what age has eaten hide nothing.
      const a = this.shown * (k === T.BALL ? .9 * (1 - ss(.35, 1, u)) : .75 * (1 - .7 * u * u)), gx = (x * .5 + .5) * GW, gy = (y * .5 + .5) * GH, rx = Math.max(.8, w * .5 * GW), ry = Math.max(.8, l * .5 * GH) /* never between the middles of four cells */, x0 = Math.max(0, Math.floor(gx - rx)), x1 = Math.min(GW - 1, Math.floor(gx + rx)), y0 = Math.max(0, Math.floor(gy - ry)), y1 = Math.min(GH - 1, Math.floor(gy + ry)); let see = 0, all = 0;
      for (let v = y0; v <= y1; v++) for (let h = x0; h <= x1; h++) { const r = Math.hypot((h + .5 - gx) / rx, (v + .5 - gy) / ry); if (r > 1) continue; const f = 1 - r * .5; see += open[v * GW + h] * f; all += f; }
      const vis = all > 0 ? ss(.05, .20, see / all) : 1; this.front[i] = vis; if (vis <= .01) continue; if (a * vis > .02 && w * GW > 1.4) for (let v = y0; v <= y1; v++) for (let h = x0; h <= x1; h++) { const r = Math.hypot((h + .5 - gx) / rx, (v + .5 - gy) / ry), f = r < .55 ? 1 : (.9 - r) / .35; if (f > 0) open[v * GW + h] *= 1 - a * vis * f; }
      const h = k === T.BALL && this.heat[i] >= .7 ? 1 - ss(.3, .55, u) : 0; hot += q * h; soft += q * (1 - h);
    }
    this.want.soft = soft; this.want.hot = hot; const K = this.keep, go = (now: number, sum: number, most: number, least: number, down: number): number => { const to = Math.min(1, Math.max(least, most / Math.max(sum, .01))); return now + (to - now) * (to < now ? down : .06); }; K.hot = go(K.hot, hot, RATION.hot, RATION.fire, .9); K.soft = go(K.soft, soft, Math.min(RATION.soft, Math.max(RATION.soft / 2, RATION.all - rest - hot * K.hot)), RATION.least, .5);
  }
  private view = new Float32Array(6);
  /** Sort far to near and write the instance buffers. */
  flush(cam: THREE.PerspectiveCamera, pixelH: number): void {
    const e = cam.matrixWorld.elements, fx = -e[8], fy = -e[9], fz = -e[10], cx = e[12], cy = e[13], cz = e[14], cnt = this.count, key = this.key, n = this.top; cnt.fill(0); let m = 0;
    this.px2.value.x = 2 * Math.tan(cam.fov * Math.PI / 360) / Math.max(1, pixelH);
    for (let i = 0; i < n; i++) { if (this.max[i] <= 0) continue; const d = (this.px[i] - cx) * fx + (this.py[i] - cy) * fy + (this.pz[i] - cz) * fz, k = d <= 0 ? 0 : Math.min(BUCKETS - 1, Math.floor(Math.log2(1 + d) * 32)); key[i] = BUCKETS - 1 - k; cnt[key[i] + 1]++; m++; }
    for (let i = 0; i < BUCKETS; i++) cnt[i + 1] += cnt[i];
    for (let i = 0; i < n; i++) if (this.max[i] > 0) this.order[cnt[key[i]]++] = i; const ration = this.ration; if (ration) this.share(cam, m); else this.keep.soft = this.keep.hot = 1; let w = 0, fill = 0; const lens = 1 / Math.tan(cam.fov * Math.PI / 360), over = ration ? 0 : Math.min(1, Math.max(0, (this.fill - 9) / 10)); this.crowd += (over - this.crowd) * .06; const crowd = this.crowd;
    const P = this.iP.array as Float32Array, C = this.iC.array as Float32Array, A = this.iA.array as Float32Array, M = this.iM.array as Float32Array;
    for (let j = 0; j < m; j++) {
      const i = this.order[j], o = w * 4, u = this.flag[i] ? this.t[i] : this.t[i] / this.max[i], k = this.kind[i], inv = 1 - u; let s = this.s0[i] + (this.s1[i] - this.s0[i]) * (1 - inv * inv * inv), a = this.ca[i], heat = this.heat[i];
      let ax = this.ax[i], ay = this.ay[i], az = this.az[i];
      if (!this.flag[i]) {
        if (k === T.STREAK) a *= inv * (2 - inv); else if (k === T.DROP) a *= Math.min(1, inv * 2);
        else if (k === T.FLASH || k === T.RING) { a *= inv * inv; if (ration && a < FAINT) continue; } else if (k === T.BALL) { a *= Math.min(1, inv * 2.6) * Math.min(1, u * 30 + .5); heat *= Math.max(0, 1 - u * 1.22) ** 1.45; }
        else if (k === T.LICK) a *= Math.min(1, u * 8) * Math.min(1, inv * 2.2); else a *= Math.min(1, u * 9) * inv * Math.sqrt(inv);
      }
      if (this.len[i] > 0) { const l = this.len[i] * .5, v = Math.hypot(this.vx[i], this.vy[i], this.vz[i]), q = v * l < .03 ? .03 / Math.max(v, .01) : v * l > 1.1 ? 1.1 / v : l; ax = this.vx[i] * q; ay = this.vy[i] * q; az = this.vz[i] * q; }
      if (ration && !this.flag[i] && (k === T.SMOKE || k === T.BALL || k === T.MIST)) { const fire = k === T.BALL && this.heat[i] >= .7, h = fire ? 1 - ss(.3, .55, u) : 0, q = Math.max(fire ? RATION.fire * (1 - .5 * u) : 0, this.keep.soft + (this.keep.hot - this.keep.soft) * h), turn = (this.seed[i] * 61.7) % 1; a = this.aside(i, k, s, u, a) * this.front[i]; if (q < .99) a = (a + (denser(a, q) - a) * (1 - h)) * Math.min(1, Math.max(0, .5 + (q - turn) * 9)); if (a < .012) continue; }
      if (k === T.SMOKE || k === T.BALL || k === T.MIST) { if (crowd > .02 && u > .25 && (k !== T.BALL || this.heat[i] < .7)) /* smoke, never the fireballs */ a *= Math.min(1, Math.max(0, 1 + (this.seed[i] - crowd * .7) * 5)); const d = (this.px[i] - cx) * fx + (this.py[i] - cy) * fy + (this.pz[i] - cz) * fz; if (d > 1.8 + s * .5 && s < d * (k !== T.BALL ? .72 : u > .13 ? .33 : 1.2)) /* the rest is not drawn: too close to the lens */ { const c = s * lens / d; fill += Math.min(2, c * c / cam.aspect) * (a > .02 ? 1 : 0); } }
      P[o] = this.px[i]; P[o + 1] = this.py[i]; P[o + 2] = this.pz[i]; P[o + 3] = s; C[o] = this.cr[i]; C[o + 1] = this.cg[i]; C[o + 2] = this.cb[i]; C[o + 3] = a; A[o] = ax; A[o + 1] = ay; A[o + 2] = az; A[o + 3] = k; M[o] = u; M[o + 1] = this.rot[i]; M[o + 2] = heat; M[o + 3] = this.seed[i]; w++;
    }
    this.fill = fill; this.g.instanceCount = w; this.mesh.visible = w > 0; if (!w) return;
    for (let q = 0; q < 4; q++) { const b = this.all[q]; b.clearUpdateRanges(); b.addUpdateRange(0, w * 4); b.needsUpdate = true; }
  }
}
