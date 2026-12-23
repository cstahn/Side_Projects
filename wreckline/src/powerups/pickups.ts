/**
 * Pick-ups: neon capsules that hang over the lanes. All of them are one draw call: every instance holds all three shells (pill, gem, star)
 * and the shader folds away the two it does not need. The picture inside is what you get.
 */
import * as THREE from 'three';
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
  attribute vec3 aInfo; /* part: 0 ring 1 beam 2 shell 3 picture; shape 0..2; spare */ attribute vec4 iPos; /* place, size */ attribute vec4 iInfo; /* rarity, picture cell, phase, pop */
  uniform float uTime; uniform vec3 uTint[3]; varying vec2 vQ; varying vec3 vC, vN, vW; flat varying float vPart; varying float vPop; flat varying float vCell;
  void main(){
    int part=int(aInfo.x+.5); vPart=aInfo.x; vCell=iInfo.y; vPop=iInfo.w; int r=int(iInfo.x+.5); vC=uTint[r]; vec3 c=iPos.xyz; float t=uTime+iInfo.z*7.; float d=distance(c,cameraPosition), s=iPos.w*(1.+d*.0065)*smoothstep(3.,13.,d) /* never a wall of glass in front of the lens */; vec3 p=position; vN=normal; vQ=uv*2.-1.; bool hide=iPos.w<.01||(part==2&&abs(aInfo.y-iInfo.x)>.5);
    float bob=1.55+.16*sin(t*2.2); vec3 w;
    if(part==0) w=c+vec3(p.x,0.,p.z)*s*1.25+vec3(0.,.06,0.);
    else if(part==1){ vec3 v=cameraPosition-c; vec3 sd=normalize(vec3(v.z,0.,-v.x)); w=c+sd*p.x*(.5+d*.004)*s+vec3(0.,p.y*1.5*min(1.15,s),0.); }
    else if(part==2){ float a=t*1.7, k=cos(a), n=sin(a); mat3 R=mat3(k,0.,-n,0.,1.,0.,n,0.,k); w=c+R*p*s+vec3(0.,bob*min(1.15,s),0.); vN=R*normal; }
    else { vec3 v=normalize(cameraPosition-c-vec3(0.,bob,0.)); vec3 sd=normalize(vec3(v.z,0.,-v.x)), up=cross(v,sd); w=c+vec3(0.,bob*min(1.15,s),0.)+(sd*p.x+up*p.y)*s*(1.+.05*sin(t*4.))+v*.55*s; }
    vW=w; gl_Position=hide?vec4(2.,2.,2.,1.):projectionMatrix*viewMatrix*vec4(w,1.);
  }`;
const FRAG = /* glsl */`
  precision highp float; uniform sampler2D uIcons; uniform float uTime, uFogDen; varying vec2 vQ; varying vec3 vC, vN, vW; flat varying float vPart; varying float vPop; flat varying float vCell;
  void main(){
    float air=exp(-pow(distance(vW,cameraPosition)*uFogDen,1.25)); vec3 c=vec3(0.); float a=0.; int part=int(vPart+.5);
    if(part==0){ float r=length(vQ), an=atan(vQ.y,vQ.x); c=vC*(smoothstep(.07,.0,abs(r-.78))*step(.3,fract(an*.9549+uTime*.5))*.95+pow(max(0.,1.-r),1.5)*.28); }
    else if(part==1){ float y=vQ.y*.5+.5; c=vC*(exp(-abs(vQ.x)*7.)*.7+exp(-abs(vQ.x)*2.6)*.06)*(1.-y*.6)*.8*smoothstep(1.,.86,abs(vQ.x)); }                                  /* only a stalk of light: tall columns are checkpoints */
    else if(part==2){ vec3 V=normalize(cameraPosition-vW); float nv=abs(dot(normalize(vN),V)), rim=pow(1.-nv,2.); float scan=smoothstep(.86,1.,sin(vW.y*7.-uTime*5.)); c=vC*(rim*1.2+.045+scan*.10)+vec3(1.)*pow(rim,4.)*.5; a=.74; c+=vC*vPop*1.5;                  /* dark glass, so the picture inside stands out */ }
    else { vec2 uv=(vec2(mod(vCell,${CELLS}.),floor(vCell/${CELLS}.))+vec2(vQ.x*.5+.5,.5-vQ.y*.5))/vec2(${CELLS}.,3.); vec4 t=texture2D(uIcons,uv); float on=max(t.r,t.g); c=(vec3(1.)*t.r+mix(vC,vec3(1.),.12)*t.g*1.3)*1.1; a=on; if(on<.02) discard; }
    gl_FragColor=vec4(c*air,a*air);
  }`;

function starGeo(): THREE.BufferGeometry { const s = new THREE.Shape(); for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2 + Math.PI / 2, r = i % 2 ? 0.56 : 1.12; if (i) s.lineTo(Math.cos(a) * r, Math.sin(a) * r); else s.moveTo(Math.cos(a) * r, Math.sin(a) * r); } s.closePath(); const g = new THREE.ExtrudeGeometry(s, { depth: 0.42, bevelEnabled: true, bevelSize: 0.08, bevelThickness: 0.1, bevelSegments: 1 }); g.translate(0, 0, -0.21); return g; }
function gemGeo(): THREE.BufferGeometry { const g = new THREE.CylinderGeometry(0.82, 0.82, 0.62, 6, 1, true).toNonIndexed(), a = new THREE.ConeGeometry(0.82, 0.72, 6, 1, true).toNonIndexed(); a.translate(0, 0.67, 0); const b = a.clone(); b.rotateX(Math.PI); return merge([g, a, b], true); }
/** Glue plain geometries together, non-indexed. */
function merge(l: THREE.BufferGeometry[], flat = false): THREE.BufferGeometry {
  const p: number[] = [], n: number[] = [], u: number[] = []; for (const g0 of l) { const g = g0.index ? g0.toNonIndexed() : g0; p.push(...(g.attributes.position.array as Float32Array)); n.push(...(g.attributes.normal.array as Float32Array)); u.push(...((g.attributes.uv?.array as Float32Array) ?? new Float32Array(g.attributes.position.count * 2))); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n), 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(u), 2)); if (flat) g.computeVertexNormals(); return g;
}
/** Every part of every shell, back to front, in one geometry. */
function allShapes(): THREE.InstancedBufferGeometry {
  const ring = new THREE.PlaneGeometry(2, 2); ring.rotateX(-Math.PI / 2); const beam = new THREE.PlaneGeometry(1, 1); beam.translate(0, 0.5, 0); const pic = new THREE.PlaneGeometry(1.5, 1.5), pill = new THREE.CapsuleGeometry(0.66, 0.75, 4, 12); pill.rotateZ(Math.PI / 2);
  const parts: [THREE.BufferGeometry, number, number][] = [[ring, 0, 0], [beam, 1, 0], [pill, 2, 0], [gemGeo(), 2, 1], [starGeo(), 2, 2], [pic, 3, 0]], m = merge(parts.map((p) => p[0])), info: number[] = []; for (const [g, a, b] of parts) { const n = g.index ? g.index.count : g.attributes.position.count; for (let i = 0; i < n; i++) info.push(a, b, 0); }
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
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.NoColorSpace; t.flipY = false; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 4; return t;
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
