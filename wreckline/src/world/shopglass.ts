/**
 * SHOP GLASS: the windows of the painted shop fronts break.
 *
 *   b.pane(...)          the builder notes where each window is (kit.ts, glasshouse-shops.ts); the list travels in map.bin
 *   touching             a car or wreck that hits the wall there, or slides along it, and heavy debris: physics already tells us through 'impact',
 *                        'scrape' and contacts, so nothing is looked up while nothing is hit
 *   blast(...)           every explosion and falling giant, through props.smashInRadius
 *   restore() / clear()  together with the props: props.ts calls them
 *
 * A broken window is a 'smash' of a 'shop_window' like the loose ones in front of some shops: points, jobs, the crash bill, sound and sparks follow from that.
 * NOTHING here is solid. The house behind the glass is as solid as before, broken or not, so a window can never hold a car.
 *
 * Drawing: whole windows cost nothing, they are part of the painted street. The broken ones are one mesh for the whole city: a hole with teeth of
 * glass round it, a room worked out per pixel behind it (dark, the shelves still in there, one tube that cannot decide), and crumbs on the pavement.
 */
import * as THREE from 'three';
import type { Game, LampDef } from '../core/contracts';
import type { ActorId, V3, Vehicle } from '../core/types';
import { clamp } from '../core/math';
import { U, MAX_LIGHTS } from '../render/midnight';

/** One window: the middle of its foot at the building line, the way it looks (like a prop: front along -Z), width, top edge, which of the four shop pictures is behind it, and the colour of its light. */
export interface Pane { x: number; y: number; z: number; heading: number; w: number; h: number; shop: number; hue: number }

export const PANE = {
  /** What everybody else knows it as. */ type: 'shop_window', value: 190,
  /** Straight into the wall, m/s, that breaks it. */ hit: 3.4, /** Sliding along the wall at this speed does it too. */ slide: 8,
  /** Debris from this mass and speed on. */ debris: 35, thrown: 6,
  /** Glass goes this much further away than a blast knocks other things over. */ reach: 1.5,
} as const;
const CELL = 14, FOOT = 0.16, TYPE = PANE.type;

interface Due { t: number; i: number; vx: number; vz: number; k: number; by: ActorId }

export class ShopGlass {
  /** What is broken, as -1 - index, so that the list can travel among prop numbers (props.broken, modes.ts). */ readonly gone: number[] = [];
  private grid = new Map<number, number[]>(); private broke: Uint8Array; private due: Due[] = []; private found: number[] = []; private lamp: Int32Array; private V: V3 = { x: 0, y: 0, z: 0 };
  private mesh: THREE.Mesh | null = null; private A: THREE.InstancedBufferAttribute[] = []; private shown = 0;

  constructor(private g: Partial<Game>, readonly panes: readonly Pane[], lamps: readonly LampDef[] = []) {
    this.broke = new Uint8Array(panes.length); this.lamp = new Int32Array(panes.length).fill(-1); if (!panes.length) return;
    panes.forEach((p, i) => { const k = this.key(Math.floor(p.x / CELL), Math.floor(p.z / CELL)), l = this.grid.get(k); if (l) l.push(i); else this.grid.set(k, [i]); });
    // the light a shop throws on the pavement stands 1.8 m before the middle of its window
    lamps.forEach((l, k) => { if (l.prop !== undefined) return; for (const i of this.around(l.x, l.z, 2)) { const p = panes[i]; if (Math.abs(l.y - p.y - 2.4) < 0.1 && Math.hypot(l.x - p.x + Math.sin(p.heading) * 1.8, l.z - p.z + Math.cos(p.heading) * 1.8) < 0.15) this.lamp[i] = k; } });
    const ev = g.events, ph = g.physics;
    ev?.on('impact', (e) => { if (!e.b && e.speed >= PANE.hit && Math.abs(e.normal.y) < 0.5) this.touch(e.point, 1, e.speed, e.a.preVel, e.instigator, e.normal); });
    ev?.on('scrape', (e) => { if (e.speed >= PANE.slide) this.touch(e.point, 0.5, e.speed * 0.5, e.v.vel, author(e.v, g.time?.now ?? 0)); });
    ph?.onContact((c) => {
      const d = c.a.kind === 'debris' ? c.a : c.b.kind === 'debris' ? c.b : null, w = d === c.a ? c.b : c.a; if (!d || w.kind !== 'world' || c.speed < PANE.thrown || Math.abs(c.normal.y) > 0.5) return;
      const body = (d === c.a ? c.ca : c.cb).parent(); if (!body || body.mass() < PANE.debris) return; const k = d === c.a ? 1 : -1; this.touch(c.point, 0.3, c.speed, { x: -c.normal.x * c.speed * k, y: 0, z: -c.normal.z * c.speed * k }, d.until > (g.time?.now ?? 0) ? d.instigator : 0);
    });
    if (g.gfx?.scene) this.build(g.gfx);
  }
  private key(x: number, z: number): number { return (x + 512) * 1024 + z + 512; }
  /** Windows whose middle is at most about r + half a window away. The list is reused. */
  private around(x: number, z: number, r: number): number[] {
    const out = this.found; out.length = 0; const R = r + 6.4; for (let i = Math.floor((x - R) / CELL); i <= Math.floor((x + R) / CELL); i++) for (let j = Math.floor((z - R) / CELL); j <= Math.floor((z + R) / CELL); j++) { const l = this.grid.get(this.key(i, j)); if (l) for (const k of l) if (!this.broke[k]) out.push(k); } return out;
  }
  isBroken(i: number): boolean { return this.broke[i] === 1; }
  /** Something is broken, or about to be: a restart has work to do. */ get busy(): boolean { return this.gone.length > 0 || this.due.length > 0; }

  // ---------------------------------------------------------------- what breaks them
  /** Something met the wall at p, `r` metres wide to either side. n = the way the wall pushed back. */
  private touch(p: V3, r: number, speed: number, vel: V3, by: ActorId, n?: V3): void {
    let hit: number[] | null = null; // first look, then break: whoever hears about it may ask for the list again
    for (const i of this.around(p.x, p.z, r)) {
      const q = this.panes[i], s = Math.sin(q.heading), c = Math.cos(q.heading), dx = p.x - q.x, dz = p.z - q.z, out = -dx * s - dz * c, along = dx * c - dz * s;
      if (out < -0.7 || out > 0.6 || Math.abs(along) > q.w / 2 + r || p.y < q.y - 0.3 || p.y > q.y + q.h + 0.5 || (n && -n.x * s - n.z * c < 0.5)) continue;
      (hit ??= []).push(i, clamp(along, -q.w / 2 + 0.6, q.w / 2 - 0.6));
    }
    if (hit) for (let k = 0; k < hit.length; k += 2) { this.V.x = vel.x; this.V.y = 1; this.V.z = vel.z; this.smash(hit[k], this.V, speed, by, hit[k + 1]); }
  }
  /** Every window on the side of the blast, the near ones first. Returns how many. */
  blast(p: V3, radius: number, power: number, by: ActorId): number {
    const R = radius * PANE.reach; if (R <= 0 || !this.panes.length) return 0; let n = 0;
    for (const i of this.around(p.x, p.z, R)) {
      const q = this.panes[i], s = Math.sin(q.heading), c = Math.cos(q.heading), dx = p.x - q.x, dz = p.z - q.z, out = -dx * s - dz * c, along = dx * c - dz * s; if (out < -1) continue; // it looks the other way
      const d = Math.hypot(Math.max(0, Math.abs(along) - q.w / 2), Math.max(0, out), Math.max(0, q.y - p.y, p.y - q.y - q.h)); if (d > R) continue; const near = 1 - d / R, k = power * (0.55 + 0.9 * near); if (k < PANE.hit * 0.7) continue;
      this.broke[i] = 1; n++; const l = Math.hypot(dx, dz) || 1, push = power * (0.3 + near) * 0.5; this.due.push({ t: 0.03 + d * 0.02, i, vx: (-dx / l) * push, vz: (-dz / l) * push, k, by });
    }
    return n;
  }
  /** Once per physics step. Almost always there is nothing to do. */
  fixedUpdate(dt: number): void {
    if (!this.due.length) return; for (const d of this.due) if ((d.t -= dt) <= 0) { this.V.x = d.vx; this.V.y = 2; this.V.z = d.vz; this.broke[d.i] = 0; this.smash(d.i, this.V, d.k, d.by); } this.due = this.due.filter((d) => d.t > 0);
  }
  /** Take one out. along = where it was hit, in metres to the viewer's left of its middle. */
  smash(i: number, vel: V3, speed: number, by: ActorId, along = 0): void {
    const g = this.g, q = this.panes[i]; if (!q || this.broke[i]) return; this.open(i, U.uTime.value);
    const s = Math.sin(q.heading), c = Math.cos(q.heading), at = (a: number, y: number): V3 => ({ x: q.x + a * c - s * 0.35, y: q.y + y, z: q.z - a * s - c * 0.35 }), force = clamp(0.4 + speed / 25, 0.5, 3);
    // most of it comes out over the pavement, whichever way it was hit
    const v: V3 = { x: vel.x * 0.55 - s * 2.5, y: Math.min(3, Math.abs(vel.y) + 0.6), z: vel.z * 0.55 - c * 2.5 };
    const cam = g.gfx?.camera?.position; if (g.fx && cam && Math.hypot(cam.x - q.x, cam.y - q.y, cam.z - q.z) < 70) for (const [a, y] of [[-0.32, 2.1], [0.32, 2.2], [0, 0.9]]) g.fx.burst('glass', at(q.w * a, y), { vel: v, power: 0.5 + force * 0.3 });
    g.events?.emit('smash', { type: TYPE, value: PANE.value, force, pos: at(along, 1.45), vel: { x: vel.x, y: vel.y, z: vel.z }, material: 'glass', big: true, instigator: by });
  }
  /** Free roam goes on after a race: this one was broken before. No noise, no points. i as in `gone`. */
  clear(code: number): void { const i = -1 - code; if (i >= 0 && i < this.panes.length && !this.broke[i]) this.open(i, U.uTime.value - 60); }
  /** New panes everywhere. */
  restore(): void {
    this.due.length = 0; this.broke.fill(0); if (!this.gone.length) return; this.gone.length = this.shown = 0; (this.g.gfx as { lampsRestore?(): void } | undefined)?.lampsRestore?.(); if (this.mesh) { (this.mesh.geometry as THREE.InstancedBufferGeometry).instanceCount = 0; this.mesh.visible = false; this.mesh.geometry.boundingSphere!.makeEmpty(); }
  }
  private open(i: number, t: number): void { this.broke[i] = 1; this.gone.push(-1 - i); this.dark(i); this.draw(i, t); }
  /** The light of the shop goes out with the window. It carries no prop number, or the LIGHTS OUT job would send people into walls. */
  private dark(i: number): void {
    const G = this.g.gfx as unknown as { lamps?: { prop?: number; off?: boolean }[]; lampsOff?(prop: number): void } | undefined, l = this.lamp[i] < 0 ? undefined : G?.lamps?.[this.lamp[i]]; if (!l || l.off || !G!.lampsOff) return; l.prop = -7; G!.lampsOff(-7); l.prop = undefined;
  }

  // ---------------------------------------------------------------- drawing
  private build(gfx: Game['gfx']): void {
    const g = new THREE.InstancedBufferGeometry(), n = this.panes.length; g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0, 0, 1, 1, 1, 1, 1, 1, 0, 1, 0, 0, 1]), 3)); g.setIndex([0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7]);
    for (const name of ['iA', 'iB', 'iC', 'iD']) { const a = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedBufferAttribute; g.setAttribute(name, a); this.A.push(a); }
    g.instanceCount = 0; g.boundingSphere = new THREE.Sphere(); g.boundingSphere.makeEmpty();
    const pick = 'uTime uNight uLit uFogDen uFogH uMist uSunDir uLampK uSunCol uAmbUp uSkyTop uSkyHor uGlowCol uLamp uLampRect uTex uPLn uPLp uPLc uHeadP uHeadD uHeadC uMirror uMirrorY uFlash'.split(' ') as (keyof typeof U)[];
    const m = (this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ name: 'shop-glass', vertexShader: VERT, fragmentShader: FRAG, uniforms: Object.fromEntries(pick.map((k) => [k, U[k]])), polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 })));
    m.name = 'shop-glass'; m.visible = false; m.matrixAutoUpdate = false; gfx.scene.add(m); (gfx as { reflect?(o: THREE.Object3D): void }).reflect?.(m);
  }
  private draw(i: number, t: number): void {
    const m = this.mesh; if (!m) return; const q = this.panes[i], k = this.shown++, [A, B, C, D] = this.A, s = Math.sin(q.heading), c = Math.cos(q.heading), gy = (a: number, o: number): number => clamp(this.g.world?.groundY?.(q.x + a * c - s * o, q.z - a * s - c * o) ?? q.y + 0.15, q.y - 0.8, q.y + 0.2), w = q.w / 2 + 0.4;
    A.setXYZW(k, q.x, q.y, q.z, q.heading); B.setXYZW(k, q.w, q.h - FOOT, Math.abs(Math.sin(q.x * 12.9898 + q.z * 78.233)), t); COL.set(q.hue); C.setXYZW(k, COL.r, COL.g, COL.b, 19 + q.shop); D.setXYZW(k, gy(w, 0.1), gy(-w, 0.1), gy(w, 2.9), gy(-w, 2.9));
    for (const a of this.A) { a.addUpdateRange(k * 4, 4); a.needsUpdate = true; } const geo = m.geometry as THREE.InstancedBufferGeometry; geo.instanceCount = this.shown; m.visible = true; BALL.center.set(q.x, q.y + q.h / 2, q.z); BALL.radius = q.w / 2 + 3; if (this.shown === 1) geo.boundingSphere!.copy(BALL); else geo.boundingSphere!.union(BALL);
  }
}
const COL = new THREE.Color(), BALL = new THREE.Sphere();
/** Who gets the credit when v slides along a wall: the same rule as for its bumps (vehicles.ts). */
const author = (v: Vehicle, now: number): ActorId => (v.kind === 'player' || (v.kind === 'rival' && !v.wrecked) ? v.id : v.instigatorUntil > now ? v.instigator : 0);

/* position = (across, up, 0 opening / 1 crumbs on the pavement). iA = foot and heading, iB = width, height, seed, when it broke, iC = colour of its light, picture layer, iD = ground under the four corners of the crumbs. */
const VERT = /* glsl */`attribute vec4 iA, iB, iC, iD; varying vec3 vW; varying vec2 vP; flat varying vec4 vB, vC; flat varying vec3 vH;
  void main(){
    float s=sin(iA.w), c=cos(iA.w), W=iB.x, y, z; vH=vec3(s,c,position.z); vB=iB; vC=iC; vec2 q=position.xy;
    if(position.z<.5){ vP=q*iB.xy; y=iA.y+${FOOT}+vP.y; z=-.07; } else { vP=vec2(q.x*(W+.8)-.4,q.y*2.8); y=mix(mix(iD.x,iD.y,q.x),mix(iD.z,iD.w,q.x),q.y)+.03; z=-.1-vP.y; }
    float x=W*.5-vP.x; vW=vec3(iA.x+x*c+z*s,y,iA.z-x*s+z*c); gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.);
  }`;
const FRAG = /* glsl */`precision highp float; precision mediump sampler2DArray; varying vec3 vW; varying vec2 vP; flat varying vec4 vB, vC; flat varying vec3 vH;
  uniform float uTime,uNight,uLit,uFogDen,uFogH,uLampK,uMirror,uMirrorY,uFlash; uniform vec3 uSunCol,uAmbUp,uSkyTop,uSkyHor,uGlowCol,uHeadD,uHeadC,uMist,uSunDir; uniform vec4 uHeadP,uLampRect; uniform sampler2D uLamp; uniform sampler2DArray uTex; uniform int uPLn; uniform vec4 uPLp[${MAX_LIGHTS}]; uniform vec3 uPLc[${MAX_LIGHTS}];
  float hash(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
  vec3 lampAt(vec2 xz){ vec3 l=texture2D(uLamp,(xz-uLampRect.xy)*uLampRect.zw).rgb*uLampK*uNight; return l/(1.+max(l.r,max(l.g,l.b))*.55); }
  vec3 blasts(vec3 w){ vec3 p=vec3(0.); for(int i=0;i<uPLn;i++){ float a=max(0.,1.-length(uPLp[i].xyz-w)/uPLp[i].w); p+=uPLc[i]*a*a*.7; } return p/(1.+max(p.r,max(p.g,p.b))*.42); }
  vec3 beams(vec3 w){ vec3 d=w-uHeadP.xyz; float r=length(d); return uHeadC*uHeadP.w*uLit*smoothstep(.80,.985,dot(d/max(r,.01),uHeadD))*smoothstep(95.,45.,r)*.55/(1.+r*r*.0028); }
  float bar(vec2 p, vec2 a, vec2 b, float t){ vec2 u=b-a; return length(p-a-u*clamp(dot(p-a,u)/dot(u,u),0.,1.))-t; }
  /* a row of splinters: how far they reach in at x */
  float teeth(float x, float s){ float k=floor(x), u=x-k, tip=.2+.6*hash(vec2(k,s)); return (.10+.90*hash(vec2(k+7.,s))*hash(vec2(k*.31,s+2.)))*(u<tip?u/tip:(1.-u)/(1.-tip)); }
  void main(){
    float foot=fwidth(vP.x)+fwidth(vP.y); /* metres per pixel, before any branch */
    vec3 to=vW-cameraPosition; float dist=length(to); vec3 V=to/dist, col, air=uAmbUp+uSunCol*.30*(1.-uNight)+vec3(.75,.8,1.)*uFlash*.4; vec3 N=vec3(-vH.x,0.,-vH.y);
    if(vH.z<.5){
      float W=vB.x, H=vB.y, sd=vB.z, px=max(foot,.004)*.6, age=uTime-vB.w; vec2 q=vP;
      /* the room: across, up, into the shop */
      vec3 d=vec3(-V.x*vH.y+V.z*vH.x, V.y, max(.03,V.x*vH.x+V.z*vH.y)); d.x=abs(d.x)<1e-4?1e-4:d.x; d.y=abs(d.y)<1e-4?1e-4:d.y; float D=2.5+sd;
      float tb=D/d.z, tx=((d.x>0.?W+.2:-.2)-q.x)/d.x, ty=((d.y>0.?H+.3:-.03)-q.y)/d.y, t=min(tb,min(tx,ty)); vec3 h=vec3(q,0.)+d*t, alb, emit=vec3(0.); float n1=hash(floor(h.xy*vec2(1.7,2.3))+sd*31.);
      if(t==tb){ /* the picture that hung in the window, now at the back of a dark room, half of it torn down */
        float u=abs(mod(h.x/6.4+floor(sd*9.),2.)-1.); vec4 T=textureLod(uTex,vec3(mix(.07,.93,u),mix(.04,.73,clamp(h.y/(H+.3),0.,1.)),vC.w),max(0.,log2(foot*(1.+D/3.)*50.))); alb=mix(vec3(.55,.53,.60)*T.r*2.,vC.rgb*(T.r*1.4+.3),T.g*.8)*(.5+.5*n1);
        emit=mix(vC.rgb,vec3(1.,.8,.5),.4)*T.b*step(.72,n1)*.26*uNight; }
      else if(t==ty) alb=d.y>0.?vec3(.10,.10,.13):mix(vec3(.20,.19,.22),vec3(.42,.46,.50),step(.62,hash(floor(h.xz*9.)+sd))*step(h.z,1.7));
      else alb=mix(vec3(.36,.33,.37),vec3(.20,.18,.22),step(h.y,1.05))*(.82+.18*hash(floor(h.zy*vec2(3.,1.6))+sd))*(1.-.35*smoothstep(.03,.0,abs(h.y-1.05)));
      /* what fell over in there: a shelf across the room, a post, a tube on its cable */
      float a1=W*(.18+.2*sd), a2=a1+W*.36, t1=1.35/d.z, t2=.8/d.z; vec2 p1=q+d.xy*t1, p2=q+d.xy*t2; float big=step(5.,W);
      if(t1<t){ float m=min(bar(p1,vec2(a1,H*.70),vec2(a2,.22),.11),min(bar(p1,vec2(a1+.35,H*.93),vec2(a2+.4,.75),.045),bar(p1,vec2(W*.86,0.),vec2(W*(.80+.05*sd),H*.8),.06))); if(m<0.){ t=t1; h=vec3(p1,1.35); alb=vec3(.34,.24,.17)*(.7+.6*hash(floor(p1*vec2(3.,14.)))); emit=vec3(0.); } }
      vec2 c0=vec2(W*(.62+.12*sd),H+.2), c1=c0+vec2(.18,-.75), c2=c1+vec2(-.95,-.34); float fl=step(.42,hash(vec2(floor(uTime*13.),sd)))*step(.30,fract(uTime*.23+sd))*step(.4,age), lit=uNight*(.25+.75*fl);
      if(t2<t){ if(bar(p2,c0,c1,.014)<0.){ t=t2; h=vec3(p2,.8); alb=vec3(.03); emit=vec3(0.); } if(bar(p2,c1,c2,.034)<0.){ t=t2; h=vec3(p2,.8); alb=vec3(.5); emit=vec3(.80,.90,1.)*.9*lit*fl; } }
      vec3 w=vW+V*t; float in_=exp(-h.z*.44)*(.55+.45*smoothstep(-.2,.9,h.y)*smoothstep(H+1.4,H*.4,h.y)), tube=1./(1.+dot(h-vec3(c2+vec2(.4,.1),.8),h-vec3(c2+vec2(.4,.1),.8))*.9);
      vec3 L=(air*.62+lampAt(vW.xz+N.xz*2.5)*.75+vec3(.09,.095,.14)*uNight)*in_+vec3(.55,.68,.85)*tube*lit*.34+vC.rgb*.035*uNight+blasts(w)+beams(w);
      col=alb*L+emit;
      /* glass that stayed in the frame */
      float e=max(max(.85*teeth(q.x*1.35+sd*9.,sd)-(H-q.y),.46*teeth(q.x*1.7+sd*5.,sd+1.)-q.y),max(.62*teeth(q.y*1.15+sd*3.,sd+2.)-q.x,.62*teeth(q.y*1.25+sd,sd+3.)-(W-q.x))), g=smoothstep(-px,px,e);
      if(g>0.){ vec3 R=reflect(V,N); float f=.10+.90*pow(1.-max(0.,-dot(V,N)),3.); vec3 env=mix(uSkyHor,uSkyTop,smoothstep(0.,.55,max(R.y,0.)))*(1.+.8*(1.-uNight))+lampAt(vW.xz+R.xz*7./max(.15,abs(R.y)+.1))*.5; float rim=smoothstep(.030+px,.0,e), cr=smoothstep(px*1.2,0.,abs(fract((q.x*.8+q.y)*1.9+sd*7.)-.5)/1.9)*.35;
        vec3 edge=air*.65+lampAt(vW.xz+N.xz)*.75+vec3(.05,.07,.10)*uNight; edge=mix(vec3(dot(edge,vec3(.3,.55,.15))),edge,.4); col=mix(col,col*.62+env*f+vec3(.62,.90,1.)*edge*(.08+rim*.95+cr),g); }
      float b=min(min(q.x,W-q.x),min(q.y+.04,H-q.y)); col=mix(col,vec3(.05,.05,.07)*(air+lampAt(vW.xz+N.xz)),smoothstep(.055+px,.055-px,b)*.9);
    } else { /* crumbs: thick under the window, thinner towards the road, every one lights up from another angle */
      if(uMirror>.5||dist>70.) discard; float away=clamp(vP.y/2.8,0.,1.), end=smoothstep(0.,.5,min(vP.x+.4,vB.x+.4-vP.x)), den=mix(.80,.04,sqrt(away))*end, fine=clamp(dist/26.,0.,1.); vec2 p=vP*mix(7.,3.6,step(.5,fine)), k=floor(p), f=fract(p)-.5; float h1=hash(k+vB.z*17.), h2=hash(k*1.7+vB.z*5.+4.); if(h1>den) discard;
      vec2 o=f-(vec2(fract(h1*17.),h2)-.5)*.45; float a=h2*6.283, sz=.10+.30*h2*h2; o=mat2(cos(a),sin(a),-sin(a),cos(a))*o; if(abs(o.x)*(1.+fract(h2*7.))+abs(o.y)*1.4>sz) discard;
      float tw=pow(.5+.5*sin(h2*40.+dot(V,vec3(31.*h2,23.,29.*h1))),10.); vec3 l=air*.55+lampAt(vW.xz)*.8+vec3(.05,.06,.09)*uNight+blasts(vW)*.5+beams(vW)*.4; col=mix(vec3(dot(l,vec3(.3,.55,.15))),l,.55)*vec3(.62,.86,.94)*(.45+2.6*tw); }
    float fog=1.-exp(-pow(dist*uFogDen,1.25)*exp(-max(0.,vW.y-uMirrorY)*uFogH)); vec3 fc=mix(uSkyHor,uSkyTop,smoothstep(.0,.6,V.y))+uGlowCol*exp(-max(0.,V.y)*7.)*.42*uNight+uMist*pow(max(0.,dot(V,uSunDir)),6.)+uFlash*.4; gl_FragColor=vec4(max(mix(col,fc,clamp(fog,0.,.97)),0.),1.);
  }`;
