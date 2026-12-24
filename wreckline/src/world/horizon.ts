/**
 * HORIZON: everything that is alive far away, and the sea. Built once by World when there is a renderer; splash() also works without.
 *
 *   sea       one water sheet at SEA_Y under the south, the west harbour and every canal dug below it (not where a district says t.dry())
 *   rim       mountains outside the map in the north and east, so no road ever ends in nothing. They end 2.2 km out: what is further away than the band would stand in front of it in pieces
 *   lid       the hill over the Hillcut tunnel (districts/hillcut.ts), one piece with the land round it. And the land gets its wheel tracks here (tracks.ts)
 *   band      a ring 2.3 km out, one draw call: far mountains in the north and east, the skyline of the other shore in the south and west (picture made by tools/sky/far.py, lit by the hour, melts into the sky)
 *   bridge    five towers and a string of lamps across the bay
 *   far lamps every lamp of the world as a small steady point beyond 200 m, so the whole city glitters from the look-out
 *   traffic at sea   container ships, a liner, sails, buoys, all moving
 *   splash    a car that goes into the sea or a lake (b.water(poly, y)) splashes, sinks slowly and is written off
 */
import * as THREE from 'three';
import type { Game, LampDef } from '../core/contracts';
import type { V3 } from '../core/types';
import { Pick } from '../render/glow';
import { U } from '../render/midnight';
import { AIR_GLSL, AIR_USES, FAR } from '../render/skydome';
import { DEEP, Under } from './under';
import { Kind } from '../render/kinds';
import { inPoly, type P2 } from './builder';
import { covered, lidRows, tunnelOf, wornOff } from './districts/hillcut';
import { SEA_Y } from './districts/plan';
import { T0, type Terrain } from './terrain';
import { wheelTracks } from './tracks';
import { Turf } from './turf';

const hash = (n: number): number => { const s = Math.sin(n * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); };
const noise = (x: number): number => { const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f); return hash(i) * (1 - u) + hash(i + 1) * u; };
/** Hills with ridges and gullies, about -.6 .. .9: every finer layer counts less where it is steep already. */
function worn(x: number, y: number, octaves: number): number {
  let f = 0, a = 1, dx = 0, dy = 0; const h = (i: number, j: number): number => hash(i * 1.37 + j * 57.31);
  for (let o = 0; o < octaves; o++) { const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, su = u * u * (3 - 2 * u), sv = v * v * (3 - 2 * v), A = h(i, j), k1 = h(i + 1, j) - A, k2 = h(i, j + 1) - A, k4 = h(i + 1, j + 1) - A - k1 - k2; dx += 12 * u * (1 - u) * (k1 + k4 * sv) * .8; dy += 12 * v * (1 - v) * (k2 + k4 * su) * .8; f += (a * (2 * (A + k1 * su + k2 * sv + k4 * su * sv) - 1)) / (1 + dx * dx + dy * dy); a *= .5; const nx = 2 * (.8 * x - .6 * y); y = 2 * (.6 * x + .8 * y); x = nx; }
  return f;
}
const lin = (h: number): THREE.Color => new THREE.Color(h);

// ------------------------------------------------------------------ shaders of the far things
const FAR_Z = 'gl_Position.z=min(gl_Position.z,gl_Position.w*.99999);';
/** How much of a far thing is left after so many metres of air. Clearer than the haze on the street: from far away one mostly looks over it. */
const THROUGH = 'float through(float m){ return exp(-m*uFogDen*.22-pow(uFogDen*260.,3.)); }';
const BAND_V = `varying vec3 vP; void main(){ vP=position; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); ${FAR_Z} }`;
/** The far shore: mountains in the north and east, towns across the bay in the south and west. Two strips made by tools/sky/far.py, lit here. */
const BAND_F = /* glsl */`precision highp float; varying vec3 vP; uniform sampler2D tFar; uniform vec3 uSunCol,uAmbUp,uAmbDn; uniform float uFogDen; ${AIR_GLSL} ${THROUGH}
  float h1(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
  void main(){
    vec2 o=normalize(vP.xz); float a=degrees(atan(o.y,o.x)), v=clamp((vP.y+12.)/312.,0.,1.), ul=((a>110.?a-360.:a)+190.)/240., uc=((a<-30.?a+360.:a)-30.)/160.; vec3 fw=fwidth(vP); float lod=clamp(log2(length(fw)*.638)-.45,0.,3.), e=.5*exp2(lod)/256.; v=clamp(v,e,1.-e);
    vec4 L=ul>0.&&ul<1.?textureLod(tFar,vec2(ul,.5+v*.5),lod):vec4(0.), C=uc>0.&&uc<1.?textureLod(tFar,vec2(uc,v*.5),lod):vec4(0.); float in_=step(-12.,vP.y)*step(vP.y,300.); L.a*=in_*smoothstep(0.,.02,ul)*smoothstep(1.,.98,ul); C.a*=in_*smoothstep(0.,.02,uc)*smoothstep(1.,.98,uc); float tl=through(L.r*L.r*16000.), tc=through(C.r*C.r*16000.); L.a*=smoothstep(0.,.05,tl); C.a*=smoothstep(0.,.05,tc); float al=1.-(1.-L.a)*(1.-C.a); if(al<.004) discard;
    vec3 d=normalize(vP-cameraPosition), sky=airAt(d), T=vec3(-o.y,0.,o.x), col=vec3(0.);
    if(L.a>.003){ vec2 n=vec2(L.g*2.-1.,L.b); vec3 N=normalize(T*n.x+vec3(0.,n.y,0.)-vec3(o.x,0.,o.y)*sqrt(max(0.,1.-dot(n,n)))); float red=smoothstep(-188.,-150.,ul*240.-190.)*smoothstep(-40.,-95.,ul*240.-190.), flat_=smoothstep(.62,.92,n.y);
      vec3 alb=mix(mix(vec3(.23,.21,.185),vec3(.36,.205,.13),red),mix(vec3(.095,.110,.062),vec3(.27,.185,.115),red),flat_); vec3 c=alb*(uSunCol*max(dot(N,uSunDir),0.)+mix(uAmbDn,uAmbUp,N.y*.5+.5)); col=mix(sky,c,tl)*L.a; }
    if(C.a>.003){ float m=C.r*C.r*16000., side=(C.g-.5)*2.5, t=tc, wall=step(m,4300.); vec3 N=normalize(T*side+vec3(0.,.06+.7*(1.-wall),0.)-vec3(o.x,0.,o.y)*(1.02-abs(side))); float tone=.75+.5*h1(floor(vec2(uc*700.,C.r*90.))); vec3 alb=mix(vec3(.12,.13,.08),vec3(.30,.30,.30)*tone,wall), c=alb*(uSunCol*max(dot(N,uSunDir),0.)+mix(uAmbDn,uAmbUp,.6)); 
      float up=max(0.,vP.y); c=c*(1.-.5*uNight)+uGlowCol*uNight*(.20*exp(-up/20.)+.03); /* streets light the foot of the towers */
      if(uNight>.02){ float w=max(0.,C.b-.035)*1.036, k=h1(floor(vec2(uc*1365.,v*86.))); vec3 lamp=k<.55?vec3(1.,.74,.45):k<.86?vec3(1.,.90,.74):vec3(.78,.90,1.); c=mix(sky,c,t)+lamp*(w*2.2+w*w*8.)*uNight*(.35+.65*t); } else c=mix(sky,c,t);
      col=col*(1.-C.a)+c*C.a; }
    col/=al; gl_FragColor=vec4(max(col,0.),al); }`;
/** Steel far away (the bridge): lit like everything else, each side by the way it looks. */
const DARK_V = `varying vec3 vW; void main(){ vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; ${FAR_Z} }`;
const DARK_F = `precision highp float; varying vec3 vW; uniform vec3 uSunCol,uAmbUp,uAmbDn; uniform float uFogDen; ${AIR_GLSL} ${THROUGH} void main(){ vec3 v=vW-cameraPosition, N=normalize(cross(dFdx(vW),dFdy(vW))); float r=length(v); if(dot(N,v)>0.) N=-N; vec3 d=v/r, c=vec3(.26,.265,.27)*(1.-.45*uNight)*(uSunCol*max(dot(N,uSunDir),0.)+mix(uAmbDn,uAmbUp,N.y*.5+.5)+uGlowCol*uNight*.15); float t=through(r); gl_FragColor=vec4(mix(airAt(d),c,t),smoothstep(0.,.06,t)); }`;
/** iA: place, size. iB: colour, kind + phase. Kinds: 0 lamp (only beyond 200 m), 1 steady, 2 blinking, 3 streak on the water. */
const LIGHT_V = /* glsl */`attribute vec4 iA, iB; varying vec2 vQ; varying vec3 vC; uniform float uTime,uNight,uFogDen,uPx;
  void main(){ float kind=floor(iB.w), ph=fract(iB.w), k=uNight*exp(-max(0.,uFogDen-.0021)*420.); vQ=position.xy*2.; vec4 c=viewMatrix*vec4(iA.xyz,1.); float d=max(1.,-c.z);
    if(kind==0.) k*=smoothstep(170.,430.,d); if(kind==2.) k*=.12+.88*smoothstep(.62,.72,fract(uTime*.45+ph));
    if(kind==3.){ vec3 to=cameraPosition-iA.xyz; to.y=0.; float l=length(to); to/=max(l,1.); vec3 side=vec3(-to.z,0.,to.x); float w=max(iA.w,d*uPx*1.6), len=min(l*.5,iA.w*22.); vec3 p=iA.xyz+to*(position.y+.5)*len+side*position.x*w*(1.6+sin(uTime*1.7+ph*9.)*.2); gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); vC=iB.rgb*k*.34; vQ.y=(position.y+.5)*1.9-.9; }
    else { float s=max(iA.w,d*uPx); k*=mix(1.,min(1.,iA.w*3.2/s),.55)/(1.+d*.00035); c.xy+=position.xy*2.*s; gl_Position=projectionMatrix*c; vC=iB.rgb*k; }
    ${FAR_Z} if(k<.01) gl_Position=vec4(2.,2.,2.,1.); }`;
const LIGHT_F = `precision mediump float; varying vec2 vQ; varying vec3 vC; void main(){ float r=length(vQ); float a=max(0.,1.-r); a=a*a*(1.+2.*a); if(a<.01) discard; gl_FragColor=vec4(vC*a,1.); }`;

type Row = [number, number, number, number, number, number, number]; // x y z size colour kind phase
interface Boat { m: THREE.InstancedMesh; x: number; z: number; h: number; v: number; bob: number; lamps: number[] }

/** Boats at sea: model, start, heading, speed. */
const BOATS: [string, number, number, number, number][] = [['ri_ship', -620, 1290, -Math.PI / 2, 3.2], ['ri_ship', 760, 1520, Math.PI / 2, 2.6], ['ri_liner', 330, 1165, Math.PI / 2 + 0.05, 2.2], ['ri_sail', -120, 985, 1.2, 1.3], ['ri_sail', 250, 1030, -1.9, 1.1], ['ri_sail', 640, 975, 2.4, 1.2], ['ri_sail', -1120, 520, 0.2, 1]];
const BUOYS: [number, number][] = [[-240, 960], [-60, 1010], [130, 955], [360, 1015], [560, 945], [800, 1000], [-990, 60], [-1010, 300], [-985, 560]];

/** [depth of the ground below the water, how light the water is there]. */
const SHALLOW: readonly (readonly [number, number])[] = [[-0.12, 1], [0.15, 0.9], [0.6, 0.62], [1.3, 0.3], [2.4, 0]];
/** Which 20 m cells of the map need a piece of sea: land gone or low, and not declared dry. */
export const SEA_CELLS = Math.round((-2 * T0) / 20) ** 2;
export function openSea(T: Terrain): Uint8Array {
  const S = 20, n = Math.sqrt(SEA_CELLS), out = new Uint8Array(SEA_CELLS);
  const open = (i: number, j: number): boolean => { const x = T0 + i * S, z = T0 + j * S; if (T.isDry(x + S / 2, z + S / 2)) return false; for (const [a, b] of [[0, 0], [S, 0], [0, S], [S, S], [S / 2, S / 2]]) { if (!T.solidAt(x + a, z + b) || T.groundY(x + a, z + b) < SEA_Y + 0.8) return true; } return false; };
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) if (open(i, j)) out[j * n + i] = 1; return out;
}
export class Horizon {
  readonly root = new THREE.Group(); /** Light water along the beach; not drawn from downtown. */ private shore: THREE.Mesh | null = null; private boats: Boat[] = []; private rows: Row[] = []; private iA: THREE.InstancedBufferAttribute | null = null; private iB!: THREE.InstancedBufferAttribute; private allB = new Float32Array(0); private allA = new Float32Array(0); private pick = new Pick(); private far!: THREE.InstancedBufferGeometry; private bandU = { uPx: { value: 0.0016 } }; private t = 0; private sail = 0;
  /** Vehicles in the water: seconds in deep water, and when the next spray is due. */ private wet = new Map<number, number>(); private spray = new Map<number, number>(); private clock = 0; private pools: { p: P2[]; y: number; box: number[] }[] = [];
  /** What the camera sees below the surface. */ readonly under: Under; /** Grass round the camera. */ turf: Turf | null = null;
  constructor(private g: Partial<Game>, private terrain: Terrain, waters: readonly { p: readonly P2[]; y: number }[] = []) {
    this.under = new Under(g, this.bed, this.shut, (x, z) => !terrain.solidAt(x, z) || terrain.groundY(x, z) < SEA_Y - 0.4); this.root.name = 'horizon'; for (const w of waters) { const xs = w.p.map((q) => q[0]), zs = w.p.map((q) => q[1]); this.pools.push({ p: [...w.p], y: w.y, box: [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)] }); }
  }
  build(lamps: readonly LampDef[]): void { const g = this.g; if (!g.gfx) return; this.sea(); this.rim(); this.lid(); this.terrain.press(wheelTracks(this.terrain, lamps)); this.band(); this.bridge(); this.fleet(); this.lights(lamps); this.turf = new Turf({ gfx: g.gfx }, this.terrain, (x, z) => this.g.world?.groundY(x, z) ?? this.terrain.groundY(x, z)); this.root.add(this.turf.mesh); g.gfx.scene.add(this.root); g.gfx.before?.push(() => this.choose()); }

  // ---------------------------------------------------------------- water
  private sea(): void {
    const T = this.terrain, S = 20, n = Math.round((-2 * T0) / S), P: number[] = [], I: number[] = [], FAR = 3000, quad = (x0: number, z0: number, x1: number, z1: number) => { const nx = Math.max(1, Math.ceil((x1 - x0) / 400)); for (let i = 0; i < nx; i++) { const a = x0 + ((x1 - x0) * i) / nx, b = x0 + ((x1 - x0) * (i + 1)) / nx, k = P.length / 3; P.push(a, SEA_Y, z1, b, SEA_Y, z1, b, SEA_Y, z0, a, SEA_Y, z0); I.push(k, k + 1, k + 2, k, k + 2, k + 3); } };
    const wet = T.seaCells ?? openSea(T), open = (i: number, j: number): boolean => wet[j * n + i] > 0;
    for (let j = 0; j < n; j++) { let from = -1; for (let i = 0; i <= n; i++) { const o = i < n && open(i, j); if (o && from < 0) from = i; if (!o && from >= 0) { quad(T0 + from * S, T0 + j * S, T0 + i * S, T0 + (j + 1) * S); from = -1; } } }
    quad(-FAR, -T0, FAR, FAR); quad(-FAR, -560, T0, -T0); quad(-T0, 620, FAR, -T0); // open sea south, west and south-east
    const sheet = (Q: number[], J: number[], shore: boolean): THREE.Mesh => {
      const v = Q.length / 3, g = new THREE.BufferGeometry(), fill = (a: number[]) => { const o = new Uint8Array(v * 4); for (let i = 0; i < v; i++) o.set(a, i * 4); return o; }, col = fill([14, 42, 60, 255]), how = fill([Kind.WATER, 255, 0, 0]);
      if (shore) for (let i = 0; i < v; i++) { const s = SHALLOW[i % SHALLOW.length][1], k = s ** 1.5; for (const [c, to] of [[0, 58], [1, 120], [2, 122]] as const) col[i * 4 + c] += (to - col[i * 4 + c]) * k; how[i * 4 + 2] = Math.round(s * 255); }
      g.setAttribute('position', new THREE.Float32BufferAttribute(Q, 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(fill([0, 127, 0, 0])), 4, true)); g.setAttribute('aCol', new THREE.BufferAttribute(col, 4, true)); g.setAttribute('aMat', new THREE.BufferAttribute(how, 4)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(v * 2), 2)); g.setAttribute('aCol2', new THREE.BufferAttribute(fill([0, 0, 0, 0]), 4)); g.setIndex(J); g.computeBoundingSphere();
      const m = new THREE.Mesh(g, this.g.gfx!.material('world')); m.name = shore ? 'shallows' : 'sea'; m.frustumCulled = shore; m.renderOrder = 2; this.root.add(m); return m;
    };
    sheet(P, I, false); const Q: number[] = [], J: number[] = []; this.shallows(Q, J); if (J.length) this.shore = sheet(Q, J, true);
  }
  /** Along the south beach the water is light at the edge and fades into the deep: rows of points at the depths of SHALLOW. */
  private shallows(P: number[], I: number[]): void {
    const T = this.terrain, n = SHALLOW.length; let run = false; for (let x = T0 + 16; x < -T0; x += 8) {
      const row: number[] = []; let z = 690, y = T.groundY(x, z), d = SHALLOW[0][0]; while (z < -T0 - 8 && row.length < n) { const z1 = z + 3, y1 = T.groundY(x, z1); while (row.length < n && y1 <= SEA_Y - d && T.solidAt(x, z1)) { row.push(y > SEA_Y - d ? z + (3 * (y - SEA_Y + d)) / (y - y1) : z1); d = SHALLOW[row.length]?.[0] ?? 0; } if (row.length && y1 > y + 0.5) row.length = 0, d = SHALLOW[0][0]; z = z1; y = y1; }
      if (row.length < n || row[n - 1] - row[0] < 6 || T.isDry(x, row[1])) { run = false; continue; } // a quay wall has no shallows
      const k = P.length / 3; for (let i = 0; i < n; i++) P.push(x, SEA_Y + 0.012, row[i]); if (run) for (let i = 0; i + 1 < n; i++) I.push(k - n + i, k - n + i + 1, k + i, k + i, k - n + i + 1, k + i + 1); run = true;
    }
  }
  /** Height of the water surface here, or null on dry land. */
  waterAt(x: number, z: number): number | null {
    for (const w of this.pools) if (x > w.box[0] && x < w.box[1] && z > w.box[2] && z < w.box[3] && inPoly(w.p, x, z)) return w.y;
    if (this.terrain.isDry(x, z)) return null; return !this.terrain.solidAt(x, z) || this.terrain.groundY(x, z) < SEA_Y - 0.3 ? SEA_Y : null;
  }
  /** Bottom of the water: the land, or DEEP metres down where a district has cut it away. */
  readonly bed = (x: number, z: number): number => (this.terrain.solidAt(x, z) ? this.terrain.groundY(x, z) : (this.waterAt(x, z) ?? SEA_Y) - DEEP);
  /** No open water here: shore, quay or the hull of a ship. */
  private shut = (x: number, z: number): boolean => { const s = this.waterAt(x, z); return s === null || (this.terrain.solidAt(x, z) ? this.terrain.groundY(x, z) > s - 0.7 : (this.g.world?.groundY(x, z) ?? s) > s + 0.5); };
  fixedUpdate(dt: number): void {
    const g = this.g, list = g.vehicles?.list; if (!list) return; this.clock += dt;
    for (const v of list) {
      const was = this.wet.get(v.id), y = v.pos.y < 60 ? this.waterAt(v.pos.x, v.pos.z) : null, deep = y === null ? -1 : y - v.pos.y; if (deep < 0.1) { if (was !== undefined && deep < -0.8) this.wet.delete(v.id); continue; }
      if (was === undefined) { this.wet.set(v.id, 0); if (deep > 6) continue; const p = { x: v.pos.x, y: y! + 0.2, z: v.pos.z }, k = Math.min(2.4, 0.8 + Math.hypot(v.vel.x, v.vel.y, v.vel.z) / 22); g.fx?.burst('splash', p, { power: k * 1.4, vel: { x: v.vel.x * 0.3, y: 9, z: v.vel.z * 0.3 } }); g.fx?.burst('splash', p, { power: k, count: 60, vel: { x: v.vel.x * 0.25, y: 13, z: v.vel.z * 0.25 } }); g.fx?.burst('dust', p, { power: k * 1.3, size: 1.5, color: 0xdde8f8, vel: { x: v.vel.x * 0.2, y: 6, z: v.vel.z * 0.2 } }); g.audio?.play('splash', { pos: p, vol: 1 }); if (v.kind === 'player') { g.fx?.shake(0.45); for (const e of [-1, 1]) g.fx?.burst('splash', { x: p.x + v.right.x * e, y: p.y, z: p.z + v.right.z * e }, { power: k * 1.5, count: 60, vel: { x: v.vel.x * 0.35 + v.right.x * e * 9, y: 8, z: v.vel.z * 0.35 + v.right.z * e * 9 } }); } }
      // wading at the beach is slow. In deep water the car skims on for a good second, nose up, then the sea takes it down slowly and it is written off
      const kg = v.def.handling.mass * v.mods.mass, t0 = this.wet.get(v.id) ?? 0, t = t0 + (deep > 0.5 ? dt : 0), hero = v.kind === 'player', afloat = !v.wrecked && t < 0.95, rate = Math.min(1, (deep < 0.5 ? 1.4 : 0.6 + 0.9 * Math.min(1, t)) * dt), want = afloat ? Math.min(3, (deep - 0.55) * 4) : Math.max(-3, (this.bed(v.pos.x, v.pos.z) + 0.75 - v.pos.y) * 3), /* it comes to rest on the bottom, also where there is no land */ k5 = Math.min(1, (afloat ? 9 : 5) * dt) * Math.min(1, deep / 0.5); this.wet.set(v.id, t);
      F.x = -v.vel.x * kg * rate; F.y = deep > 0.3 ? ((want - v.vel.y) * k5 + 18 * dt * Math.min(1, deep / 0.6)) * kg : 0; F.z = -v.vel.z * kg * rate; g.vehicles!.kick(v, F);
      if (hero && t > 0.25) { if (t0 <= 0.25) { this.under.dive(v, y!); g.fx?.burst('splash', { x: v.pos.x, y: y! + 0.2, z: v.pos.z }, { power: 2.4, count: 70, vel: { x: v.vel.x * 0.4, y: 11, z: v.vel.z * 0.4 } }); } this.under.breathe(v, y!, dt); }
      const speed = Math.hypot(v.vel.x, v.vel.z), next = this.spray.get(v.id) ?? 0; if (speed > 3 && this.clock >= next && deep < 3) { this.spray.set(v.id, this.clock + (v.kind === 'player' ? 0.09 : 0.2)); const side = this.clock * 40 % 2 < 1 ? 1 : -1, w = v.def.half.x * v.mods.scale * side; g.fx?.burst('splash', { x: v.pos.x + v.right.x * w + v.fwd.x * 1.5, y: y! + 0.15, z: v.pos.z + v.right.z * w + v.fwd.z * 1.5 }, { power: Math.min(2.4, 0.7 + speed / 16), vel: { x: v.right.x * side * speed * 0.22 + v.vel.x * 0.3, y: 3 + speed * 0.16, z: v.right.z * side * speed * 0.22 + v.vel.z * 0.3 } }); }
      if (t > (hero ? 1.9 : 1) && !v.wrecked) g.vehicles!.wreck(v, 0, 'fall', 0.6);
    }
    if (this.wet.size > 80) { this.wet.clear(); this.spray.clear(); }
  }

  // ---------------------------------------------------------------- land beyond the map
  private rim(): void {
    const T = this.terrain, S = 57, R = 1840, /** Here they have sunk to the plain: well inside the band. */ RIM = 2180, E = -T0, P: number[] = [], C: number[] = [], C2: number[] = [], Mt: number[] = [], UV: number[] = [], I: number[] = [], n = Math.ceil((2 * R) / S), id = new Map<number, number>();
    const H = (x: number, z: number): number => { const cx = Math.max(-E, Math.min(E, x)), cz = Math.max(-E, Math.min(E, z)), out = Math.hypot(x - cx, z - cz), edge = T.groundY(cx, cz), k = Math.min(1, out / 480), s = k * k * (3 - 2 * k), far = Math.min(1, Math.max(0, (RIM - Math.hypot(x, z)) / 420)), side = Math.min(1, Math.max(0, (560 - z) / 260)) * Math.min(1, Math.max(0, x > 0 ? 1 : (-520 - z) / 160)) * far * far * (3 - 2 * far); return edge * (1 - s) + s * side * (54 + 265 * Math.max(0, 0.42 + 0.8 * worn(x * 0.00165 + 3.7, z * 0.00165 + 9.1, 7)) ** 1.25) - s * (1 - side) * 12 - (out < 1 ? 0.6 : 0); };
    const vert = (i: number, j: number): number => { const k = j * 200 + i, o = id.get(k); if (o !== undefined) return o; let x = -R + i * S, z = -R + j * S; const near = (v: number) => (Math.abs(Math.abs(v) - E) < S / 2 ? Math.sign(v) * E : v); x = near(x); z = near(z); const y = H(x, z), red = Math.min(1, Math.max(0, (-420 - z) / 200)) * (x < 900 ? 1 : 0.4), v = P.length / 3; P.push(x, y, z);
      /* the same two looks as the land in front of it (LAND in midnight.ts): dry grass or red earth, and bare rock where it is steep */ const e = 18, steep = Math.min(1, Math.max(0, (Math.hypot(H(x + e, z) - y, H(x, z + e) - y) / e - 0.42) * 2.2)), mix = (a: number, b: number): number => Math.round(a + (b - a) * red), pack = (a: number, b: number): number => (mix(a >> 16, b >> 16) << 16) | (mix((a >> 8) & 255, (b >> 8) & 255) << 8) | mix(a & 255, b & 255);
      const c1 = pack(0x84705a, 0xb37a54), c2 = pack(0x5e6a3c, 0x8a5a3e); C.push(c1 >> 16, (c1 >> 8) & 255, c1 & 255, 255); C2.push(c2 >> 16, (c2 >> 8) & 255, c2 & 255, red > 0.5 ? 14 : 15); Mt.push(Kind.MATTE, 0, 13, Math.round(steep * 255)); UV.push(pack(0x84755f, 0xa8623f), pack(0xa08c70, 0xcb9870)); id.set(k, v); return v; };
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = -R + (i + 0.5) * S, z = -R + (j + 0.5) * S; if ((Math.abs(x) < E - 2 && Math.abs(z) < E - 2) || (z > 700 && z > 560) || (x < 0 && z > -430) || Math.hypot(x, z) > RIM + S) continue; const a = vert(i, j), b = vert(i + 1, j), c = vert(i, j + 1), d = vert(i + 1, j + 1); if (Math.max(P[a * 3 + 1], P[b * 3 + 1], P[c * 3 + 1], P[d * 3 + 1]) < SEA_Y) continue; I.push(a, c, b, b, c, d); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); g.setAttribute('aCol', new THREE.BufferAttribute(new Uint8Array(C), 4, true)); g.setAttribute('aMat', new THREE.BufferAttribute(new Uint8Array(Mt), 4)); g.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2)); g.setAttribute('aCol2', new THREE.BufferAttribute(new Uint8Array(C2), 4)); g.computeBoundingSphere();
    const m = new THREE.Mesh(g, this.g.gfx!.material('terrain', { ifx: true })); m.name = 'rim'; this.root.add(m);
    for (let k = 0; k < 11; k++) { const a = -Math.PI * 0.98 + k * 0.33, x = Math.cos(a) * 1560, z = Math.sin(a) * 1560; if (z > 380) continue; const y = H(x, z); if (y > 60) this.rows.push([x, y + 26, z, 7, 0xff3020, 2, hash(k)], [x, y + 14, z, 3.5, 0xff5030, 2, hash(k)]); }
  }
  /** The hill that was put back over the road tunnel. */
  private lid(): void {
    const T = this.terrain, t = T.graph ? tunnelOf(T.graph) : null; if (!t) return; const g = T.cover(lidRows(t.pts, t.a, t.z, t.hw), (...p) => covered(T.groundY, ...p), wornOff); if (!g) return;
    const m = new THREE.Mesh(g, this.g.gfx!.material('terrain', { ifx: true })); m.name = 'lid'; m.matrixAutoUpdate = false; this.root.add(m); this.g.gfx!.castShadow(m);
  }
  private band(): void {
    const N = 72, R = 2300, P: number[] = [], I: number[] = []; for (let i = 0; i <= N; i++) { const a = (i / N) * Math.PI * 2, x = Math.cos(a) * R, z = Math.sin(a) * R; P.push(x, -30, z, x, 330, z); if (i < N) { const k = i * 2; I.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ name: 'horizon-band', vertexShader: BAND_V, fragmentShader: BAND_F, uniforms: { ...AIR_USES, tFar: FAR, uSunCol: U.uSunCol, uAmbUp: U.uAmbUp, uAmbDn: U.uAmbDn, uFogDen: U.uFogDen }, transparent: true, depthWrite: false, side: THREE.DoubleSide })); m.name = 'far-shore'; m.frustumCulled = false; m.renderOrder = -9; this.root.add(m); this.g.gfx!.reflect(m);
    // transparent things draw after solid ones, so the depth test keeps the band behind the city
  }
  private bridge(): void {
    const A: V3 = { x: -1500, y: 0, z: 1330 }, B: V3 = { x: 1420, y: 0, z: 1560 }, L = Math.hypot(B.x - A.x, B.z - A.z), P = (t: number) => [A.x + (B.x - A.x) * t, A.z + (B.z - A.z) * t], deck = 34, top = 150, T = [0.14, 0.32, 0.5, 0.68, 0.86], geo: number[] = [], ix: number[] = [], nx = -(B.z - A.z) / L, nz = (B.x - A.x) / L;
    const bar = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, w: number) => { const d = new THREE.Vector3(x1 - x0, y1 - y0, z1 - z0).normalize(), s = Math.abs(d.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(-d.z, 0, d.x).normalize(), u = new THREE.Vector3().crossVectors(s, d), k = geo.length / 3; for (const [px, py, pz] of [[x0, y0, z0], [x1, y1, z1]]) for (const [a, c] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) geo.push(px + (s.x * a + u.x * c) * w, py + (s.y * a + u.y * c) * w, pz + (s.z * a + u.z * c) * w); for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; ix.push(k + i, k + j, k + 4 + j, k + i, k + 4 + j, k + 4 + i); } };
    const cable = (t: number): number => { let i = 0; while (i < T.length && t > T[i]) i++; const a = i ? T[i - 1] : 0, c = i < T.length ? T[i] : 1, ya = i ? top : deck, yc = i < T.length ? top : deck, u = (t - a) / (c - a); return ya + (yc - ya) * u - 4 * u * (1 - u) * (i && i < T.length ? top - deck - 10 : 16); };
    { const [x0, z0] = P(0), [x1, z1] = P(1); bar(x0, deck, z0, x1, deck, z1, 3.4); } const N = 110; for (let i = 0; i < N; i++) { const [x0, z0] = P(i / N), [x1, z1] = P((i + 1) / N), y0 = cable(i / N), y1 = cable((i + 1) / N); bar(x0, y0, z0, x1, y1, z1, 1.1); if (i % 2) bar(x0, deck, z0, x0, y0, z0, 0.4); this.rows.push([x0, y0 + 2, z0, 2.6, i % 6 === 0 ? 0xffffff : 0xffe2b8, 1, 0]); }
    for (const t of T) { const [x, z] = P(t); for (const s of [-11, 11]) { bar(x + nx * s, -4, z + nz * s, x + nx * s, top + 5, z + nz * s, 3.6); this.rows.push([x + nx * s, top + 9, z + nz * s, 7, 0xff2a1c, 2, t]); } bar(x - nx * 11, top - 4, z - nz * 11, x + nx * 11, top - 4, z + nz * 11, 2.6); bar(x - nx * 11, deck + 44, z - nz * 11, x + nx * 11, deck + 44, z + nz * 11, 2.2); for (const y of [deck + 12, 70, 100, 128]) this.rows.push([x, y, z - 13, 5, 0xffd09a, 1, 0]); this.rows.push([x, SEA_Y + 0.4, z - 10, 9, 0xffc890, 3, t]); }
    for (let i = 0; i < 64; i++) { const [x, z] = P((i + 0.5) / 64); this.rows.push([x, deck + 7, z, 3.0, 0xffd8a8, 1, 0]); if (i % 2) this.rows.push([x, SEA_Y + 0.4, z - 6, 4, 0xffd8a8, 3, hash(i)]); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(geo, 3)); g.setIndex(ix); const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ name: 'horizon-dark', vertexShader: DARK_V, fragmentShader: DARK_F, uniforms: { ...AIR_USES, uSunCol: U.uSunCol, uAmbUp: U.uAmbUp, uAmbDn: U.uAmbDn, uFogDen: U.uFogDen }, transparent: true, side: THREE.DoubleSide })); m.name = 'far-bridge'; m.frustumCulled = false; m.renderOrder = 1; this.root.add(m);
  }
  private fleet(): void {
    const g = this.g, A = g.assets, fleet = new Map<string, THREE.InstancedMesh>(), all = [...BOATS.map((b) => b[0]), ...BUOYS.map(() => 'ri_buoy')]; const add = (name: string, x: number, z: number, h: number, v: number, bob: number, lamps: Row[]) => { if (!A?.has(name)) return; let m = fleet.get(name); if (!m) { m = new THREE.InstancedMesh(A.mesh(name).geometry, g.gfx!.material('prop'), all.filter((q) => q === name).length); m.name = name; m.frustumCulled = false; m.count = 0; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(m.instanceMatrix.count * 3).fill(1), 3); this.root.add(m); fleet.set(name, m); } const ids = lamps.map((r) => { this.rows.push([x + r[0], SEA_Y + r[1], z + r[2], r[3], r[4], r[5], r[6]]); return this.rows.length - 1; }); this.boats.push({ m, x, z, h, v, bob, lamps: ids }); };
    for (const [n, x, z, h, v] of BOATS) { const big = n === 'ri_ship' ? 1 : n === 'ri_liner' ? 0.7 : 0, l: Row[] = big ? [[0, 40, 0, 5, 0xffe0b0, 1, 0], [0, 22, 0, 4, 0xffc070, 1, 0], [-40, 18, 0, 3.4, 0xfff0d0, 1, 0], [40, 18, 0, 3.4, 0xfff0d0, 1, 0], [0, 2.4, 0, 12, 0xffc070, 3, 0.2], [-40, 2.4, 0, 8, 0xffc070, 3, 0.5], [40, 2.4, 0, 8, 0xffc070, 3, 0.7]] : [[0, 12.5, 0, 1.2, 0xffe6c0, 1, 0], [0, 2.4, 0, 2.6, 0xffe6c0, 3, 0.4]]; add(n, x, z, h, v, big ? 0.25 : 0.7, l); }
    BUOYS.forEach(([x, z], i) => add('ri_buoy', x, z, i, 0, 0.8, [[0, 5, 0, 1.6, i % 2 ? 0xff3a28 : 0x3cff8c, 2, hash(i)], [0, 2.4, 0, 2.2, i % 2 ? 0xff3a28 : 0x3cff8c, 3, hash(i)]]));
  }
  private lights(lamps: readonly LampDef[]): void {
    for (const l of lamps) if ((l.halo ?? 0) > 0.8 || l.intensity > 0.9) this.rows.push([l.x, l.y, l.z, Math.min(3.4, 0.9 + (l.halo ?? 1.6) * 0.42), l.color, 0, l.mode === 'blink' ? 0.5 : 0]);
    const n = this.rows.length, a = new Float32Array(n * 4), b = new Float32Array(n * 4); this.rows.forEach((r, i) => { const c = lin(r[4]), k = r[5] === 0 ? 0.85 : r[5] === 3 ? 0.9 : 1.25; a.set([r[0], r[1], r[2], r[3]], i * 4); b.set([c.r * k, c.g * k, c.b * k, r[5] + (r[6] % 1) * 0.99], i * 4); });
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 1.5, -0.5, 0, -0.5, 1.5, 0], 3)); g.setIndex([0, 1, 2]); /* one triangle round the disc: what lies outside is thrown away */ this.allA = a; this.allB = b; this.far = g; const own = (): THREE.InstancedBufferAttribute => new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedBufferAttribute; g.setAttribute('iA', (this.iA = own())); g.setAttribute('iB', (this.iB = own())); g.instanceCount = 0;
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ name: 'horizon-lights', vertexShader: LIGHT_V, fragmentShader: LIGHT_F, uniforms: { uTime: U.uTime, uNight: U.uNight, uFogDen: U.uFogDen, ...this.bandU }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendEquation: THREE.AddEquation })); m.name = 'far-lights'; m.frustumCulled = false; m.renderOrder = 19; this.root.add(m);
  }
  /** Once per frame: ships sail, buoys bob. */
  update(dt: number): void {
    const cam = this.g.gfx?.camera; if (!cam) return; { const c = cam.position, m = cam.matrixWorld.elements; this.under.update(dt, c, this.waterAt(c.x, c.z)); if (this.g.world) this.turf?.update(c, -m[8], -m[10], c.y - this.terrain.groundY(c.x, c.z)); } if (this.shore) this.shore.visible = cam.position.z > 470 || cam.position.y > 40; if (!this.iA) return; this.t += dt; this.bandU.uPx.value = (2 * Math.tan((cam.fov * Math.PI) / 360)) / Math.max(200, innerHeight) * 1.15; const A = this.allA, e = cam.matrixWorld.elements; for (const b of this.boats) b.m.count = 0;
    this.boats.forEach((b, i) => {
      const dx = -Math.sin(b.h) * b.v * dt, dz = -Math.cos(b.h) * b.v * dt; b.x += dx; b.z += dz; let jx = dx, jz = dz; if (b.x > 1500) { b.x -= 3000; jx -= 3000; } else if (b.x < -1500) { b.x += 3000; jx += 3000; } if (b.z > 1650 || b.z < 900) if (Math.abs(b.x) < 1000) { b.h = Math.PI - b.h; }
      const y = Math.sin(this.t * (b.v > 2 ? 0.5 : 1.3) + i * 1.7) * b.bob * 0.5; if ((b.x - e[12]) * -e[8] + (b.z - e[14]) * -e[10] > -60) { ROT.set(Math.sin(this.t * 0.9 + i) * 0.06 * b.bob, b.h, Math.sin(this.t * 1.1 + i * 2) * 0.09 * b.bob); b.m.setMatrixAt(b.m.count++, MAT.makeRotationFromEuler(ROT).setPosition(b.x, SEA_Y + y, b.z)); } /* only those ahead of the camera, one draw call per kind */ for (const k of b.lamps) { A[k * 4] += jx; A[k * 4 + 2] += jz; } this.sail += Math.abs(dx) + Math.abs(dz);
    });
    for (const b of this.boats) { b.m.visible = b.m.count > 0; b.m.instanceMatrix.needsUpdate = true; }
  }
  /** Just before the picture is drawn: the lights ahead of the camera, those of the ships anew once they have sailed a hand's breadth. */
  private choose(): void {
    const G = this.g.gfx; if (!G || !this.iA) return; if (this.sail > 0.4) { this.sail = 0; this.pick.stale = true; } const n = this.pick.run(G.camera, G.mirrorY, this.allA, this.allB, this.allA.length / 4, this.iA.array as Float32Array, this.iB.array as Float32Array, 1e9); if (n < 0) return;
    this.far.instanceCount = n; for (const q of [this.iA, this.iB]) { q.clearUpdateRanges(); q.addUpdateRange(0, n * 4); q.needsUpdate = true; }
  }
}
const F: V3 = { x: 0, y: 0, z: 0 }, ROT = new THREE.Euler(), MAT = new THREE.Matrix4();
