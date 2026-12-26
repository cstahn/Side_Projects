/**
 * Pick-ups: coins of dark glass that stand over the lanes, with a thin lit rim. All of them are one draw call.
 * The picture inside is what you get, the colour of the rim and the dots under the picture (one to three) say how rare it is.
 */
import * as THREE from 'three';
import { freed } from '../render/weave';
import type { Game } from '../core/contracts';
import type { Lane, V3, Vehicle } from '../core/types';
import { U } from '../render/midnight';
import { powerIcon } from '../ui/icons';
import { wallNear } from './kit';
import { FIRST, IDS, NEWCOMER, POWER, RARITY_CHANCE, RARITY_COLOR, type PowerId, type Rarity } from './defs';

export interface Pad { readonly pos: V3; id: PowerId; /** On the road now? */ up: boolean; /** Seconds until it is back. */ wait: number; pop: number; readonly phase: number; /** Dropped by an ice cream truck: only for the player, only once, gone after `wait` seconds. */ readonly once?: true }
export const RESPAWN = 12, /** Seconds a dropped one waits for the player. */ DROPPED = 14;
const DRAW = 40, SEE = 210, REACH = 2.1, CELLS = 4;

/** A power-up id by rarity and weight. */
export function roll(rng: Game['rng'], not?: string, fits: (id: PowerId) => boolean = () => true): PowerId {
  const ok = (i: PowerId): boolean => i !== not && fits(i); let r = rng.next(), k = 0; while (k < 2 && r >= RARITY_CHANCE[k]) { r -= RARITY_CHANCE[k]; k++; } while (k > 0 && !IDS.some((i) => POWER[i].rarity === k && ok(i))) k--;
  let sum = 0; for (const i of IDS) if (POWER[i].rarity === k && ok(i)) sum += POWER[i].weight; let w = rng.next() * sum; for (const i of IDS) if (POWER[i].rarity === k && ok(i)) { w -= POWER[i].weight; if (w <= 0) return i; } return 'slammer';
}
/** Does this one make sense here and now? RUSH HOUR needs traffic, and the arena has none. The first two runs of a player know four things only. */
export function fits(g: Game, id: PowerId): boolean {
  if ((g.save?.d?.stats?.runs ?? 9) < NEWCOMER && !FIRST.includes(id)) return false; if (id !== 'rushhour') return true;
  return g.modes?.view?.mode !== 'arena' && (g.traffic.count > 0 || g.traffic.density > 0.2);
}

/** Places along the map: a row about every 170 m on each side of the road, one to three capsules wide. */
export function layout(world: Game['world'], limit = 170): V3[] {
  const lanes = world.lanes as (Lane & { kind?: string })[], heads = lanes.filter((l) => l.kind !== 'turn' && l.left < 0 && l.len > 70), total = heads.reduce((n, l) => n + l.len, 0), step = Math.max(165, total / (limit / 1.8)), out: V3[] = [], at = { pos: { x: 0, y: 0, z: 0 }, dir: { x: 0, y: 0, z: 0 } }; let carry = 0.35 * step, row = 0;
  for (const h of heads) {
    let s = 0; const end = h.len - 28;
    while (s + Math.max(0, carry) < end) {
      s += carry; if (s < 28) { carry = 28 - s; continue; } carry = step; row++; const group: Lane[] = [h]; while (group.length < 4) { const r = group[group.length - 1].right; if (r < 0) break; group.push(lanes[r]); }
      const n = row % 3 === 0 ? Math.min(3, group.length) : row % 3 === 1 ? 1 : Math.min(2, group.length), first = (row * 7) % (group.length - n + 1);
      for (let k = 0; k < n; k++) { const l = group[first + k]; world.laneAt(l, l.len * (s / h.len), at); if (out.length < limit && !out.some((p) => Math.abs(p.x - at.pos.x) < 3 && Math.abs(p.z - at.pos.z) < 3)) out.push({ x: at.pos.x, y: at.pos.y, z: at.pos.z }); }
    }
    carry = Math.max(0, carry - (h.len - s));
  }
  return out;
}

const VERT = /* glsl */`
  attribute vec3 aInfo; /* part: 0 ring on the road, 1 stalk, 2 back of the coin, 3 its front, 4 the picture */ attribute vec4 iPos; /* place, size */ attribute vec4 iInfo; /* rarity, picture cell, phase, pop */
  uniform float uTime; uniform vec3 uTint[3]; varying vec2 vQ; varying vec3 vC, vW; varying float vLean; flat varying float vPart; varying float vPop; flat varying float vCell, vRare;
  void main(){
    int part=int(aInfo.x+.5); vPart=aInfo.x; vCell=iInfo.y; vPop=iInfo.w; vRare=iInfo.x; vC=uTint[int(iInfo.x+.5)]; vec3 c=iPos.xyz; float t=uTime+iInfo.z*7.; float d=distance(c,cameraPosition), s=iPos.w*(1.+d*.0065)*smoothstep(3.,13.,d) /* never a wall of glass in front of the lens */; vec3 p=position; vQ=uv*2.-1.; bool hide=iPos.w<.01;
    float bob=1.35+.10*sin(t*1.8); vec3 w; vLean=.42*sin(t*1.1);
    if(part==0) w=c+vec3(p.x,0.,p.z)*s*1.05+vec3(0.,.06,0.);
    else if(part==1){ vec3 v=cameraPosition-c; vec3 sd=normalize(vec3(v.z,0.,-v.x)); w=c+sd*p.x*(.22+d*.0035)*s+vec3(0.,p.y*.5*min(1.15,s),0.); }
    else { vec3 v=normalize(cameraPosition-c-vec3(0.,bob,0.)), sd=normalize(vec3(v.z,0.,-v.x)), up=cross(v,sd); float a=vLean; vec3 x=sd*cos(a)+v*sin(a), n=v*cos(a)-sd*sin(a); /* it turns a little to and fro: a thing, not a sign */
      w=c+vec3(0.,bob*min(1.15,s),0.)+(x*p.x+up*p.y)*s*(part==4?.62:.86)+n*s*(part==2?-.15:part==4?.03:0.); }
    vW=w; gl_Position=hide?vec4(2.,2.,2.,1.):projectionMatrix*viewMatrix*vec4(w,1.);
  }`;
const FRAG = /* glsl */`
  precision highp float; uniform sampler2D uIcons; uniform float uTime, uFogDen; varying vec2 vQ; varying vec3 vC, vW; varying float vLean; flat varying float vPart; varying float vPop; flat varying float vCell, vRare;
  void main(){
    float air=exp(-pow(distance(vW,cameraPosition)*uFogDen,1.25)), r=length(vQ), px=max(fwidth(r),.002); vec3 c=vec3(0.); float a=0.; int part=int(vPart+.5);
    if(part==0){ c=vC*(smoothstep(.030+px,.0,abs(r-.80))*.55+pow(max(0.,1.-r),2.)*.07); }
    else if(part==1){ float y=vQ.y*.5+.5; c=vC*exp(-abs(vQ.x)*5.)*(1.-y)*.45*smoothstep(1.,.86,abs(vQ.x)); }
    else if(part==2){ a=smoothstep(.97,.97-px,r); c=mix(vec3(.10,.11,.12),vC*.35,.5)*a; }                                       /* the edge of the coin, seen past its front */
    else if(part==3){ a=smoothstep(.97,.97-px,r); float rim=smoothstep(.022+px,.014,abs(r-.90)), low=vQ.y*.5+.5; vec3 g=mix(vec3(.010,.011,.013),vec3(.040,.046,.055),low*low);    /* dark glass, a little sky in its upper half */
      float sh=smoothstep(.16,.0,abs(vQ.x*.8+vQ.y*.5-vLean*3.2))*.05; g+=sh*(1.-r*.6); g+=vec3(.20,.21,.22)*smoothstep(.020+px,.0,abs(r-.955))*(.35+.65*low);
      float dots=0.; for(float i=0.;i<=vRare+.5;i+=1.) dots=max(dots,smoothstep(.045+px,.045-px,length(vQ-vec2((i-vRare*.5)*.16,-.70)))); 
      c=(g+vC*(rim*1.25+exp(-abs(r-.90)*16.)*.10+dots*1.1+vPop*.8))*a; a*=.90; }
    else { vec2 uv=(vec2(mod(vCell,${CELLS}.),floor(vCell/${CELLS}.))+vec2(vQ.x*.5+.5,.5-vQ.y*.5))/vec2(${CELLS}.,3.); vec4 t=texture2D(uIcons,uv); float on=max(t.r,t.g); c=(vec3(.92)*t.r+mix(vC,vec3(1.),.10)*t.g*1.15); a=on; if(on<.02) discard; }
    gl_FragColor=vec4(c*air,a*air);
  }`;

/** Glue plain geometries together, non-indexed. */
function merge(l: THREE.BufferGeometry[], flat = false): THREE.BufferGeometry {
  const p: number[] = [], n: number[] = [], u: number[] = []; for (const g0 of l) { const g = g0.index ? g0.toNonIndexed() : g0; p.push(...(g.attributes.position.array as Float32Array)); n.push(...(g.attributes.normal.array as Float32Array)); u.push(...((g.attributes.uv?.array as Float32Array) ?? new Float32Array(g.attributes.position.count * 2))); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n), 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(u), 2)); if (flat) g.computeVertexNormals(); return g;
}
/** Every part, back to front, in one geometry. */
function allShapes(): THREE.InstancedBufferGeometry {
  const ring = new THREE.PlaneGeometry(2, 2); ring.rotateX(-Math.PI / 2); const beam = new THREE.PlaneGeometry(1, 1); beam.translate(0, 0.5, 0); const face = new THREE.PlaneGeometry(2, 2);
  const parts: THREE.BufferGeometry[] = [ring, beam, face, face, face], m = merge(parts), info: number[] = []; parts.forEach((g, i) => { for (let k = g.index!.count; k > 0; k--) info.push(i, 0, 0); });
  const g = new THREE.InstancedBufferGeometry(); for (const k of ['position', 'normal', 'uv']) g.setAttribute(k, m.attributes[k]); g.setAttribute('aInfo', new THREE.BufferAttribute(new Float32Array(info), 3)); return g;
}
/** The interface's own power-up drawings, so the road and the HUD show the same thing. R = white part, G = coloured part. */
function iconTexture(): THREE.Texture {
  if (typeof document === 'undefined' || typeof Path2D === 'undefined') { const t = new THREE.DataTexture(new Uint8Array([255, 0, 0, 255]), 1, 1); t.needsUpdate = true; return t; }
  const S = 128, cv = document.createElement('canvas'); cv.width = S * CELLS; cv.height = S * 3; const x = cv.getContext('2d')!; x.fillStyle = '#000'; x.fillRect(0, 0, cv.width, cv.height);
  IDS.forEach((id, i) => {
    x.save(); x.translate((i % CELLS) * S + 10, Math.floor(i / CELLS) * S + 10); x.scale((S - 20) / 48, (S - 20) / 48);
    for (const e of powerIcon(id).querySelectorAll('path,circle')) { const f = e.getAttribute('fill'), col = f && f !== 'currentColor' ? '#000' : e.classList.contains('k') ? '#0f0' : '#f00'; let p: Path2D; if (e.tagName === 'circle') { p = new Path2D(); p.arc(+e.getAttribute('cx')!, +e.getAttribute('cy')!, +e.getAttribute('r')!, 0, 7); } else p = new Path2D(e.getAttribute('d') ?? ''); x.fillStyle = col; x.fill(p, e.getAttribute('fill-rule') === 'evenodd' ? 'evenodd' : 'nonzero'); }
    x.restore();
  });
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.NoColorSpace; t.flipY = false; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 4; return freed(t);
}

export class Pickups {
  readonly pads: Pad[] = [];
  /** Off for modes that do not want them. */ enabled = true;
  readonly mesh: THREE.Mesh; private a: THREE.InstancedBufferAttribute; private b: THREE.InstancedBufferAttribute; private src: unknown = null; private own = false; private ring = false; private clock = 0; private order: { p: Pad; d: number }[] = [];
  constructor(private g: Game, private take: (v: Vehicle, p: Pad) => boolean) {
    const geo = allShapes(); this.a = new THREE.InstancedBufferAttribute(new Float32Array(DRAW * 4), 4); this.b = new THREE.InstancedBufferAttribute(new Float32Array(DRAW * 4), 4); this.a.setUsage(THREE.DynamicDrawUsage); this.b.setUsage(THREE.DynamicDrawUsage); geo.setAttribute('iPos', this.a); geo.setAttribute('iInfo', this.b); geo.instanceCount = 0;
    const mat = new THREE.ShaderMaterial({ name: 'pickups', vertexShader: VERT, fragmentShader: FRAG, uniforms: { uTime: U.uTime, uFogDen: U.uFogDen, uIcons: { value: iconTexture() }, uTint: { value: RARITY_COLOR.map((c) => new THREE.Color(c)) } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendEquation: THREE.AddEquation });
    this.mesh = new THREE.Mesh(geo, mat); this.mesh.name = 'pickups'; this.mesh.frustumCulled = false; this.mesh.renderOrder = 16; this.mesh.visible = false; g.gfx.reflect(this.mesh);
  }
  private pick(not?: string): PowerId { return roll(this.g.rng, not, (id) => fits(this.g, id)); }
  /** Use these places instead of the road network (arena, tests). null = back to the roads. */
  place(points: V3[] | null): void { this.own = !!points; this.src = null; if (points) this.build(points); }
  private build(points: V3[]): void { this.pads.length = 0; points.forEach((p, i) => this.pads.push({ pos: { x: p.x, y: p.y, z: p.z }, id: this.pick(), up: true, wait: 0, pop: 1, phase: (i * 0.618) % 1 })); }
  reset(): void { this.sweep(true); for (const p of this.pads) { p.up = true; p.wait = 0; p.pop = 1; p.id = this.pick(); } this.ring = false; }
  /** Pile-Up is one crash, not a race: no capsules there. */
  private get on(): boolean { return this.enabled && this.g.modes?.view?.mode !== 'pileup'; }
  /** SPRINKLES: a capsule on the road in front of this car, never behind a wall. */
  drop(v: Vehicle): Pad | null {
    const { g } = this; if (!this.on) return null; const f = v.speed > 5 ? v.vel : v.fwd, l = Math.hypot(f.x, f.z) || 1, x = f.x / l, z = f.z / l; let d = Math.min(46, 16 + v.speed * 0.7); while (d > 7 && wallNear(g, v.pos, 1, x, z, d + 2)) d *= 0.65;
    const p: V3 = { x: v.pos.x + x * d, y: v.pos.y, z: v.pos.z + z * d }, n = d > 12 ? g.world.nearestLane?.(p, 10) : null; if (n) { const at = { pos: { x: 0, y: 0, z: 0 }, dir: { x: 0, y: 0, z: 0 } }; g.world.laneAt(n.lane, n.s, at); if (Math.abs(at.pos.y - p.y) < 5) Object.assign(p, at.pos); } else { const y = g.world.groundY(p.x, p.z); if (Number.isFinite(y) && Math.abs(y - p.y) < 5) p.y = y; }
    const pad: Pad = { pos: p, id: this.pick(), up: true, wait: DROPPED, pop: 0, phase: g.rng.next(), once: true }; this.pads.push(pad); return pad;
  }
  /** Dropped ones that were taken or have waited long enough. */
  private sweep(all = false): void { for (let i = this.pads.length - 1; i >= 0; i--) { const p = this.pads[i]; if (p.once && (all || !p.up || p.wait <= 0)) this.pads.splice(i, 1); } }
  /** Two rings around the middle of the starting field, wherever the arena is. */
  private arena(): void {
    const { g } = this, l = g.vehicles.list.filter((v) => v.kind !== 'traffic'), n = l.length, c: V3 = { x: 0, y: 0, z: 0 }; if (n < 2) return; this.ring = true; for (const v of l) { c.x += v.pos.x / n; c.y += v.pos.y / n; c.z += v.pos.z / n; } let R = 0; for (const v of l) R = Math.max(R, Math.hypot(v.pos.x - c.x, v.pos.z - c.z)); R = Math.max(18, R);
    const pts: V3[] = []; for (const [k, m] of [[0.42, 5], [0.84, 8]]) for (let i = 0; i < m; i++) { const a = (i / m) * Math.PI * 2 + k, x = Math.cos(a), z = Math.sin(a), y = g.world.groundY(c.x + x * R * k, c.z + z * R * k); if (!wallNear(g, c, 1.2, x, z, R * k + 1.5)) pts.push({ x: c.x + x * R * k, y: Number.isFinite(y) && Math.abs(y - c.y) < 6 ? y : c.y, z: c.z + z * R * k }); }
    this.build(pts); this.src = null;
  }
  fixed(dt: number): void {
    const { g } = this; if (!this.on) return;
    if (!this.own) { if (g.modes?.view?.mode === 'arena') { if (!this.ring) this.arena(); } else if (this.src !== g.world.lanes) { this.src = g.world.lanes; this.build(layout(g.world)); } }
    this.sweep(); for (const p of this.pads) if (p.once) { p.wait -= dt; p.pop = Math.min(1, p.pop + dt * 3); } else if (!p.up) { p.wait -= dt; if (p.wait <= 0) { p.up = true; p.pop = 0; p.id = this.pick(p.id); } } else if (p.pop < 1) p.pop = Math.min(1, p.pop + dt * 3);
    if (!g.playing) return;
    for (const v of g.vehicles.list) {
      if (v.kind === 'traffic' || v.wrecked) continue; const rx = REACH + v.def.half.x * v.mods.scale * 0.5, step = v.speed * dt;
      for (const p of this.pads) { if (!p.up || (p.once && v.kind !== 'player')) continue; const dx = p.pos.x - v.pos.x, dz = p.pos.z - v.pos.z; if (dx * dx + dz * dz > 90) continue; const f = Math.abs(dx * v.fwd.x + dz * v.fwd.z), s = Math.abs(dx * v.right.x + dz * v.right.z), y = p.pos.y - v.pos.y; if (f < v.def.half.z * v.mods.scale + 0.7 + step && s < rx && y > -3.6 && y < 2.2 && this.take(v, p)) { p.up = false; p.wait = RESPAWN; } }
    }
  }
  nearest(pos: V3, max: number, ahead?: V3): Pad | null { let best: Pad | null = null, bd = max; for (const p of this.pads) { if (!p.up || p.once) continue; const dx = p.pos.x - pos.x, dz = p.pos.z - pos.z, d = Math.hypot(dx, dz); if (d < bd && (!ahead || (dx * ahead.x + dz * ahead.z) / (d || 1) > 0.7)) { bd = d; best = p; } } return best; }
  draw(dt: number): void {
    this.clock += dt; const geo = this.mesh.geometry as THREE.InstancedBufferGeometry, e = this.g.gfx.camera.matrixWorld.elements, cx = e[12], cz = e[14], fx = -e[8], fz = -e[10], l = this.order; l.length = 0;
    if (this.on) for (const p of this.pads) { if (!p.up) continue; const dx = p.pos.x - cx, dz = p.pos.z - cz, d = Math.hypot(dx, dz); if (d < SEE && dx * fx + dz * fz > -6) l.push({ p, d }); }
    l.sort((q, r) => r.d - q.d); const from = Math.max(0, l.length - DRAW), A = this.a.array as Float32Array, B = this.b.array as Float32Array; let n = 0;                                          // far to near, so they cover each other correctly
    for (let i = from; i < l.length; i++) { const p = l[i].p, k = n++ * 4, u = p.pop, s = u >= 1 ? 1 : u < 0.7 ? u / 0.7 * 1.25 : 1.25 - 0.25 * (u - 0.7) / 0.3, R = POWER[p.id].rarity as Rarity; A[k] = p.pos.x; A[k + 1] = p.pos.y; A[k + 2] = p.pos.z; A[k + 3] = s * smoothFar(l[i].d); B[k] = R; B[k + 1] = IDS.indexOf(p.id); B[k + 2] = p.phase; B[k + 3] = 1 - u; }
    geo.instanceCount = n; this.mesh.visible = n > 0; if (n) for (const at of [this.a, this.b]) { at.clearUpdateRanges(); at.addUpdateRange(0, n * 4); at.needsUpdate = true; }
  }
}
const smoothFar = (d: number): number => Math.min(1, (SEE - d) / 30);
