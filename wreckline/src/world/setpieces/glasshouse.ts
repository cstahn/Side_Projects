/**
 * GLASSHOUSE's own two set pieces (the crane is in ../setpieces.ts).
 *
 *   overkill   THE SIGN (Route Breaker)  OVERKILL & SONS on the roof across Fountain Avenue lets go letter by letter. Eleven letters bounce
 *              down the hill as loose bodies; the last two, L and L, land side by side against the wall of the service road: a ramp. From
 *              then on there is a second way down to Halogen Street.
 *   ghatrium   THE ATRIUM  both glass fronts come down row by row, then the mobile: a stapler, a mug, two pencils and three paper clips.
 *
 * Loose things are ordinary dynamic bodies. The two Ls are moved by hand until they lie still, then they turn solid.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type RAPIER from '@dimforge/rapier3d-compat';
import type { ColliderRef, Game } from '../../core/contracts';
import { Layer } from '../../core/contracts';
import type { ActorId, Q4, V3, Vehicle } from '../../core/types';
import { clamp01, headingFwd, quatFromHeading, rotate, slerp, v3 } from '../../core/math';
import { mat, WorldBuilder } from '../builder';
import { ATRIUM, LONGDECK, OVERKILL } from '../districts/glasshouse-plan';
import { Look, Tube } from '../districts/looks';
import { MAKERS, SetPiece, type Anchor } from '../setpieces';

// ------------------------------------------------------------------ tools
const quat = (): Q4 => ({ x: 0, y: 0, z: 0, w: 1 }), mul = (o: Q4, a: Q4, b: Q4): Q4 => { const x = a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y, y = a.w * b.y - a.x * b.z + a.y * b.w + a.z * b.x, z = a.w * b.z + a.x * b.y - a.y * b.x + a.z * b.w, w = a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z; o.x = x; o.y = y; o.z = z; o.w = w; return o; };
const turnX = (o: Q4, a: number): Q4 => { o.x = Math.sin(a / 2); o.y = o.z = 0; o.w = Math.cos(a / 2); return o; };
const TV = new THREE.Vector3(), TQ = new THREE.Quaternion(), ONE = new THREE.Vector3(1, 1, 1), A = v3(), B = v3(), C = v3(), Qa = quat(), Qb = quat(), ME: ActorId = 1;
/** Geometry drawn with the world builder, in local space. */
function drawn(g: Game, f: (b: WorldBuilder) => void): THREE.Mesh | null { if (!g.gfx?.scene) return null; const b = new WorldBuilder(); b.group(0, () => f(b)); const c = b.finish()[0]; if (!c) return null; const m = new THREE.Mesh(c.geometry, g.gfx.material('world')); m.matrixAutoUpdate = false; return m; }

/** One part: body, picture, and its pose in this step and the last one. Hand-moved until `free()`, or for ever. */
class Part {
  readonly p = v3(); readonly q = quat(); private pp = v3(); private pq = quat(); readonly home = v3(); readonly homeQ = quat(); readonly node = new THREE.Group(); readonly body: RAPIER.RigidBody; readonly col: RAPIER.Collider; live = false; hits = new Map<ActorId, number>();
  constructor(readonly g: Game, readonly loose: boolean, readonly half: V3, readonly mid: V3, kg: number, ref: ColliderRef, shape?: RAPIER.ColliderDesc) {
    const R = g.physics.R, w = g.physics.world; this.body = w.createRigidBody((loose ? R.RigidBodyDesc.dynamic().setLinearDamping(0.015).setAngularDamping(0.08).setCcdEnabled(true) : R.RigidBodyDesc.kinematicPositionBased()).setEnabled(false));
    const d = (shape ?? R.ColliderDesc.cuboid(half.x, half.y, half.z)).setTranslation(mid.x, mid.y, mid.z).setFriction(loose ? 0.24 : 0.85).setRestitution(loose ? 0.42 : 0.02).setActiveEvents(R.ActiveEvents.COLLISION_EVENTS).setCollisionGroups(g.physics.groups(Layer.SETPIECE, loose ? Layer.WORLD | Layer.VEHICLE | Layer.DEBRIS | Layer.SETPIECE : Layer.VEHICLE | Layer.DEBRIS)); if (kg) d.setMass(kg);
    this.col = w.createCollider(d, this.body); g.physics.tag(this.col, ref); this.node.matrixAutoUpdate = false;
  }
  mesh(name: string, scale = 1): this { const g = this.g; if (g.gfx?.scene && g.assets.has(name)) { const m = new THREE.Mesh(g.assets.mesh(name).geometry, g.gfx.material('prop', { see: true })); m.name = name; m.scale.setScalar(scale); m.updateMatrix(); m.matrixAutoUpdate = false; this.node.add(m); g.gfx.castShadow(m); g.gfx.reflect(m); } return this; }
  rest(): void { this.live = false; this.body.setEnabled(false); this.hits.clear(); Object.assign(this.p, this.home); Object.assign(this.q, this.homeQ); this.keep(); }
  keep(): void { Object.assign(this.pp, this.p); Object.assign(this.pq, this.q); }
  /** Switch the body on where the part is now. */
  free(vel?: V3, spin?: V3): void { this.live = true; this.body.setEnabled(true); this.body.setTranslation(this.p, true); this.body.setRotation(this.q, true); if (this.loose) { this.body.setLinvel(vel ?? v3(), true); this.body.setAngvel(spin ?? v3(), true); } }
  read(): void { if (!this.live || !this.loose) return; this.keep(); this.body.translation(this.p); this.body.rotation(this.q); }
  get speed(): number { if (!this.live || !this.loose) return 0; const v = this.body.linvel(); return Math.hypot(v.x, v.y, v.z); }
  draw(a: number): void { if (!this.node.visible) return; slerp(Qa, this.pq, this.q, a); TV.set(this.pp.x + (this.p.x - this.pp.x) * a, this.pp.y + (this.p.y - this.pp.y) * a, this.pp.z + (this.p.z - this.pp.z) * a); TQ.set(Qa.x, Qa.y, Qa.z, Qa.w); this.node.matrix.compose(TV, TQ, ONE); this.node.matrixWorldNeedsUpdate = true; }
}

abstract class Downtown extends SetPiece {
  protected parts: Part[] = []; protected root = new THREE.Group(); protected idle: THREE.Object3D[] = []; protected mark: THREE.Mesh | null = null; protected clock = 0; private pending = -1; protected tough = 22;
  constructor(g: Game, protected a: Anchor, name: string, o: { cost: 1 | 3; radius: number; breaker?: boolean }) { super(g, { id: a.id, name: a.name ?? name, pos: v3(a.pos.x, a.pos.y, a.pos.z), radius: a.radius ?? o.radius, cost: a.cost ?? o.cost, armed: false, fired: false, routeBreaker: a.routeBreaker ?? o.breaker ?? false }); }
  /** All parts at home as one mesh, so the standing thing costs one draw call. */
  protected standing(): void {
    const g = this.g; if (!g.gfx?.scene) return; const l: THREE.BufferGeometry[] = [], far: THREE.BufferGeometry[] = [], M = new THREE.Matrix4(); for (const t of this.parts) for (const m of t.node.children as THREE.Mesh[]) { if (m.material !== g.gfx.material('prop', { see: true })) continue; const c = m.geometry.clone(), low = g.assets.has(m.name + '_lo') ? g.assets.mesh(m.name + '_lo').geometry.clone() : null; M.compose(TV.set(t.home.x, t.home.y, t.home.z), TQ.set(t.homeQ.x, t.homeQ.y, t.homeQ.z, t.homeQ.w), ONE).multiply(m.matrix); c.applyMatrix4(M); l.push(c); if (low) far.push(low.applyMatrix4(M)); }
    if (l.length) {
      // full letters first, then the simple ones, in one mesh: each pass draws the half that fits its distance
      const both = far.length === l.length, m = new THREE.Mesh(mergeGeometries(both ? [...l, ...far] : l)!, g.gfx.material('prop', { see: true })), n = l.reduce((a, c) => a + c.index!.count, 0), at = this.parts[0].home; if (both) m.onBeforeRender = (_r, _s, cam, geo) => { const e = g.gfx.camera.position, near = cam === g.gfx.camera && Math.hypot(e.x - at.x, e.z - at.z) < 130; geo.setDrawRange(near ? 0 : n, near ? n : Infinity); };
      m.matrixAutoUpdate = false; this.idle.push(m); this.root.add(m); g.gfx.castShadow(m); g.gfx.reflect(m); }
  }
  protected finishBuild(): void { for (const t of this.parts) this.root.add(t.node); if (this.mark) { this.mark.visible = false; this.root.add(this.mark); } this.root.name = 'piece:' + this.info.id; this.g.gfx?.scene?.add(this.root); this.onRestore(); }
  protected onRestore(): void { this.clock = 0; for (const t of this.parts) { t.rest(); t.node.visible = false; } for (const o of this.idle) o.visible = true; }
  protected say(n: string, p: V3, vol = 1): void { this.g.audio?.play(n, { pos: p, vol }); }
  /** Whatever a moving part runs into is flattened, wrecked and shoved along. */
  protected crush(t: Part, sp: number, vx: number, vz: number): void {
    const V = this.g.vehicles; if (!V || sp < 5) return; const reach = t.half.x + t.half.y + t.half.z + 4;
    for (const v of V.list) {
      A.x = v.pos.x - t.p.x; A.y = v.pos.y + v.def.half.y - t.p.y; A.z = v.pos.z - t.p.z; if (A.x * A.x + A.y * A.y + A.z * A.z > reach * reach) continue; if (this.clock - (t.hits.get(v.id) ?? -9) < 0.6) continue;
      Qa.x = -t.q.x; Qa.y = -t.q.y; Qa.z = -t.q.z; Qa.w = t.q.w; rotate(B, Qa, A); const e = v.def.half.z * 0.7 * v.mods.scale + 0.25; if (Math.abs(B.x - t.mid.x) > t.half.x + e || Math.abs(B.y - t.mid.y) > t.half.y + e || Math.abs(B.z - t.mid.z) > t.half.z + e) continue;
      t.hits.set(v.id, this.clock); C.x = v.pos.x; C.y = v.pos.y + v.def.half.y * 1.6; C.z = v.pos.z; const mine = v.id === this.by; this.g.vehicles.damage(v, C, { x: 0, y: -1, z: 0 }, mine ? 0.9 : 2.4); if (!v.wrecked && v.kind !== 'player') this.g.vehicles.wreck(v, this.by, 'setpiece', 2.2); const kg = v.def.handling.mass * v.mods.mass; this.g.vehicles.kick(v, { x: vx * 0.55 * kg, y: 2.4 * kg, z: vz * 0.55 * kg }, C); this.g.fx?.burst('sparks', C, { power: 1.4 }); this.g.fx?.burst('glass', C, { power: 1.1 });
    }
  }
  protected sweepLoose(): void { for (const t of this.parts) { if (!t.live || !t.loose) continue; const v = t.body.linvel(), sp = Math.hypot(v.x, v.y, v.z); if (sp < 5) continue; this.crush(t, sp, v.x, v.z); this.g.props?.smashInRadius(t.p, Math.max(t.half.x, t.half.z) + 0.8, sp * 0.8, this.by); } }
  /** Where a blast or a hard knock sets it off. */ protected abstract feet(): readonly V3[];
  override struck(v: Vehicle, speed: number): void { if (!this.info.fired && speed * Math.max(1, v.mods.ram) >= this.tough) this.pending = v.id; }
  override boom(pos: V3, radius: number, power: number, by: ActorId): void { if (power < 9) return; for (const f of this.feet()) if (Math.hypot(pos.x - f.x, pos.z - f.z) < radius * 0.9 + 4 && Math.abs(pos.y - f.y) < 14) { this.pending = by; return; } }
  override after(): void { for (const t of this.parts) t.read(); if (this.pending >= 0) { const by = this.pending; this.pending = -1; this.g.setpieces.fire(this.info.id, by); } }
  draw(alpha: number): void { if (this.mark) this.mark.visible = this.info.armed && Math.sin((this.g.time?.real ?? 0) * 9) > -0.35; if (this.phase !== 'idle') for (const t of this.parts) t.draw(alpha); }
}

// ------------------------------------------------------------------ the sign
/** [mesh, x across the avenue (+ = left for a downhill reader's back), row, scale]. In the order they fall; the two Ls last. */
const H = 7, PITCH = 5, ROW2 = 0.56;
const LETTERS: readonly { m: string; x: number; row: 0 | 1 }[] = [
  ...['o', 'v', 'e', 'r', 'k', 'i'].map((m, i) => ({ m, x: 17.5 - i * PITCH, row: 0 as const })), ...['and', 's', 'o', 'n', 's'].map((m, i) => ({ m, x: 9 - (i + (i ? 0.7 : 0)) * 3.6, row: 1 as const })), { m: 'l', x: -12.5, row: 0 }, { m: 'l', x: -17.5, row: 0 },
];
export const SIGN = { first: 0.1, step: 0.17, slide: 2.5 } as const;
/** Where the two Ls end up: foot of the ramp on the road, its top at the edge of the service road. */
export function rampPose(g: Pick<Game, 'world'>): { foot: V3; dir: V3; heading: number; pitch: number } {
  const p = LONGDECK[0], q = LONGDECK[1], l = Math.hypot(q.x - p.x, q.z - p.z), dir = { x: (q.x - p.x) / l, y: 0, z: (q.z - p.z) / l }; let run = 6.8, foot = v3(); for (let i = 0; i < 3; i++) { foot = { x: p.x - dir.x * (run - 0.15), y: 0, z: p.z - dir.z * (run - 0.15) }; foot.y = (g.world?.groundY?.(foot.x, foot.z) ?? 12.7) + 0.01; run = Math.sqrt(H * H - (p.y - foot.y) ** 2); }
  return { foot, dir, heading: Math.atan2(-dir.x, -dir.z), pitch: Math.asin((p.y + 0.04 - foot.y) / H) };
}
export class OverkillSign extends Downtown {
  private D = v3(); private X = v3(); private F = quat(); private ramp: ReturnType<typeof rampPose>; private gone = 0;
  constructor(g: Game, a: Anchor) {
    super(g, a, 'Overkill & Sons', { cost: 3, radius: 200, breaker: true }); headingFwd(this.D, a.heading); this.X.x = -this.D.z; this.X.z = this.D.x; quatFromHeading(this.F, a.heading); this.ramp = rampPose(g); const R = g.physics.R;
    for (const l of LETTERS) {
      const k = l.row ? ROW2 : 1, ramp = l.m === 'l', half = v3(2.25 * k, 3.5 * k, 0.48 * k), t = new Part(g, !ramp, half, v3(0, 3.5 * k, 0), ramp ? 0 : 1100 * k * k, this.ref, R.ColliderDesc.cuboid(half.x, half.y, half.z)); t.mesh('gh_let_' + l.m, k);
      if (ramp) { const plate = drawn(g, (b) => { b.box(0, 0, -0.26, 4.6, 7, 0.24, mat(0x6a5a50, { layer: 27, us: 4, vs: 4, col2: 0x3a2a26, gloss: 0.4 }), { bottom: true }); }); if (plate) t.node.add(plate); }
      const back = l.row ? OVERKILL.half - 1.3 : OVERKILL.half - 3.2, y = l.row ? OVERKILL.floor + 1.9 : OVERKILL.roof + 0.9; this.at(l.x, y, back, t.home); Object.assign(t.homeQ, this.F); this.parts.push(t);
    }
    this.info.pos.x = a.pos.x + this.D.x * 34; this.info.pos.z = a.pos.z + this.D.z * 34; this.info.pos.y = g.world?.groundY?.(this.info.pos.x, this.info.pos.z) ?? a.pos.y;
    this.standing(); this.mark = drawn(g, (b) => b.at(a.pos.x, a.pos.y, a.pos.z, a.heading, () => { const y0 = OVERKILL.roof + 0.4, y1 = OVERKILL.roof + 8.6, z = -OVERKILL.half + 2.4; b.tube([{ x: -21, y: y0, z }, { x: 21, y: y0, z }, { x: 21, y: y1, z }, { x: -21, y: y1, z }], 0.3, Tube.magenta, true); })); this.finishBuild();
  }
  /** Local: x to the reader's left, s metres downhill of the middle of the house. */
  private at(x: number, y: number, s: number, o: V3): V3 { const p = this.a.pos; o.x = p.x + this.X.x * x + this.D.x * s; o.y = p.y + y; o.z = p.z + this.X.z * x + this.D.z * s; return o; }
  protected feet(): readonly V3[] { return [-25, 25].map((x) => this.at(x, 0, 0, v3())); }
  protected onWarn(): void { const g = this.g; this.say('crane_groan', this.parts[0].home, 1); g.fx?.shake(0.15, this.a.pos); for (const i of [0, 4, 12]) g.fx?.burst('sparks', this.parts[i].home, { power: 1.6 }); }
  protected onAction(): void { this.gone = 0; for (const o of this.idle) o.visible = false; for (const t of this.parts) { t.rest(); t.node.visible = true; } }
  protected move(dt: number): void {
    if (this.phase !== 'action' && this.phase !== 'landed') return; this.clock += dt; const g = this.g, n = this.parts.length;
    while (this.gone < n && this.clock >= SIGN.first + this.gone * SIGN.step) { const t = this.parts[this.gone], i = this.gone++; g.fx?.burst('sparks', t.p, { power: 1.3 }); this.say(i % 2 ? 'metal' : 'sign_clang', t.p, 0.8); if (!t.loose) continue;
      const k = 14 + ((i * 7) % 5) * 2.2, side = (((i * 5) % 7) - 3) * 0.7; t.free({ x: this.D.x * k + this.X.x * side, y: 3.5, z: this.D.z * k + this.X.z * side }, { x: this.X.x * -(2.2 + (i % 3) * 0.7), y: ((i % 5) - 2) * 0.4, z: this.X.z * -(2.2 + (i % 3) * 0.7) }); }
    this.sweepLoose(); for (const i of [n - 2, n - 1]) this.slide(this.parts[i], this.clock - SIGN.first - i * SIGN.step, i === n - 2 ? -2.3 : 2.3);
  }
  /** Three long hops from the roof to the wall, head over heels, then flat on its back. */
  private slide(t: Part, s: number, side: number): void {
    if (s < 0 || t.live) return; const r = this.ramp, k = clamp01(s / SIGN.slide), e = k * (0.72 + 0.28 * k), h = t.home; t.keep();
    // lying: face up, head at the deck; its upper face runs from the road to the edge of the deck
    const c = Math.cos(r.pitch), si = Math.sin(r.pitch), ex = r.foot.x + r.dir.z * side + r.dir.x * si * 0.48, ey = r.foot.y - c * 0.48, ez = r.foot.z - r.dir.x * side + r.dir.z * si * 0.48;
    const hop = k < 0.34 ? 1 - (k / 0.34) ** 2 : Math.abs(Math.sin(((k - 0.34) / 0.66) * Math.PI * 2)) * 0.32 * (1.15 - k), y = ey + hop * Math.max(6, h.y - ey); t.p.x = h.x + (ex - h.x) * e; t.p.z = h.z + (ez - h.z) * e; t.p.y = Math.max(y, ey + (k < 1 ? 0.2 : 0));
    const lie = Math.PI / 2 - r.pitch; quatFromHeading(Qb, r.heading + Math.PI); slerp(Qb, this.F, Qb, Math.min(1, k * 1.4)); turnX(Qa, k >= 1 ? lie : lie * k - Math.PI * 4 * (k < 1 ? k * k * (3 - 2 * k) : 1)); mul(t.q, Qb, Qa);
    if (k > 0.3 && k < 0.97) this.crush(t, 20, this.D.x * 16, this.D.z * 16); if (k > 0.3) this.g.props?.smashInRadius(t.p, 3.2, 16, this.by);
    if (k >= 1) { t.keep(); t.free(); const g = this.g; g.fx?.burst('sparks', t.p, { power: 2 }); g.fx?.burst('dust', t.p, { power: 2 }); g.fx?.shake(0.5, t.p); g.haptics?.pulse(0.8, 160); this.say('crash_big', t.p, 1); if (side > 0) this.land(r.foot, 1.8); }
  }
}

// ------------------------------------------------------------------ the atrium
const HANG: readonly { m: string; x: number; y: number; z: number; h: number; tilt: number; half: V3; kg: number; ball?: 'cyl' | 'cylx' }[] = [
  { m: 'stapler', x: 0, y: 15.5, z: 6, h: 0.7, tilt: 0.12, half: v3(0.85, 1.25, 3.5), kg: 2600 }, { m: 'mug', x: -6, y: 14.2, z: -24, h: 0.4, tilt: 0.1, half: v3(1.95, 1.98, 1.95), kg: 1500, ball: 'cyl' }, { m: 'pencil', x: 5, y: 17, z: -36, h: 1.2, tilt: 0.05, half: v3(4.6, 0.62, 0.62), kg: 900, ball: 'cylx' }, { m: 'pencil', x: -4, y: 18, z: 26, h: -0.4, tilt: 0.05, half: v3(4.6, 0.62, 0.62), kg: 900, ball: 'cylx' },
  { m: 'clip', x: 8, y: 16, z: 18, h: 0.5, tilt: 0.3, half: v3(1.2, 3.5, 0.24), kg: 420 }, { m: 'clip', x: -9, y: 17, z: -4, h: 1.9, tilt: -0.25, half: v3(1.2, 3.5, 0.24), kg: 420 }, { m: 'clip', x: 7, y: 15, z: -16, h: -0.6, tilt: 0.2, half: v3(1.2, 3.5, 0.24), kg: 420 },
];
const ROWS = 6, COLS = 10;
export class Atrium extends Downtown {
  private fronts: { mesh: THREE.Mesh | null; z: number; y: number; n: number }[] = []; private row = 0; private down = false;
  constructor(g: Game, a: Anchor) {
    super(g, a, 'The Atrium', { cost: 1, radius: 170 }); const G = (x: number, z: number) => g.world?.groundY?.(x, z) ?? a.pos.y, cx = ATRIUM.x, cz = (ATRIUM.s + ATRIUM.n) / 2, R = g.physics.R;
    for (const h of HANG) { const x = cx + h.x, z = cz + h.z, t = new Part(g, true, h.half, v3(), h.kg, this.ref, h.ball === 'cyl' ? R.ColliderDesc.cylinder(h.half.y, h.half.x) : h.ball === 'cylx' ? R.ColliderDesc.cylinder(h.half.x, h.half.y).setRotation({ x: 0, y: 0, z: Math.SQRT1_2, w: Math.SQRT1_2 }) : undefined); t.mesh('gh_' + h.m); t.home.x = x; t.home.y = G(x, z) + h.y; t.home.z = z; quatFromHeading(Qb, h.h); mul(t.homeQ, Qb, turnX(Qa, h.tilt)); this.parts.push(t); }
    // panes: rows from the bottom up in one mesh, so taking the top row away only shortens the list of triangles
    for (const [z, d] of [[ATRIUM.s + 3.6, 1], [ATRIUM.n, -1]] as const) {
      const y = G(cx, z), W = ATRIUM.hw, y0 = 6.1, y1 = 25, m = g.gfx?.scene ? drawn(g, (b) => { const w = (2 * W) / COLS, hh = (y1 - y0) / ROWS, L = [mat(0x2a5a86, { kind: 3, gloss: 1 }), mat(0x9fd8ff, { kind: 7, glow: 0.05, gloss: 0.9 }), mat(0x3f7a9a, { kind: 3, gloss: 1 }), mat(0xffd9a8, { kind: 7, glow: 0.06, gloss: 0.9 })]; b.at(cx, y, z, d > 0 ? Math.PI : 0, () => { for (let r = 0; r < ROWS; r++) { const a0 = y0 + r * hh, a1 = a0 + hh; for (let c = 0; c < COLS; c++) { const l = W - c * w, q = l - w, k = (c * 7 + r * 5) % 9; if (k < 5) for (const s of [1, -1]) { const e = 0.12, zz = s > 0 ? -0.05 : 0.05; s > 0 ? b.wall(l - e, zz, q + e, zz, a0 + e, a1 - e, L[k % 4]) : b.wall(q + e, zz, l - e, zz, a0 + e, a1 - e, L[k % 4]); } b.beam(l, a0, 0, l, a1, 0, 0.18, Look.chrome); } b.beam(W, a1, 0, -W, a1, 0, 0.2, r === ROWS - 1 ? Tube.cyan : Look.chrome); } }); }) : null;
      if (m) { this.root.add(m); g.gfx.reflect(m); } this.fronts.push({ mesh: m, z, y, n: m ? m.geometry.index!.count : 0 });
    }
    const ropes = drawn(g, (b) => { for (const t of this.parts) b.beam(t.home.x, t.home.y + 1, t.home.z, cx + (t.home.x - cx) * 0.3, 27 + a.pos.y * 0, t.home.z, 0.08, Look.chrome); }); if (ropes) { this.idle.push(ropes); this.root.add(ropes); }
    this.info.pos.x = cx; this.info.pos.z = cz; this.info.pos.y = G(cx, cz); this.standing();
    this.mark = drawn(g, (b) => { for (const f of this.fronts) { const s = f.z > cz ? 1 : -1, W = ATRIUM.hw + 0.4, z = f.z + s * 0.7; b.tube([{ x: cx - W, y: f.y + 0.3, z }, { x: cx - W, y: f.y + 25.6, z }, { x: cx + W, y: f.y + 25.6, z }, { x: cx + W, y: f.y + 0.3, z }], 0.26, Tube.magenta); } }); this.finishBuild();
  }
  protected feet(): readonly V3[] { return [this.info.pos, { ...this.info.pos, z: ATRIUM.s - 4 }, { ...this.info.pos, z: ATRIUM.n + 6 }]; }
  protected override onRestore(): void { super.onRestore(); this.row = 0; this.down = false; for (const f of this.fronts) if (f.mesh) f.mesh.geometry.setDrawRange(0, Infinity); }
  protected onWarn(): void { const p = { x: ATRIUM.x, y: this.info.pos.y + 20, z: ATRIUM.s + 3.6 }; this.say('glass', p, 0.6); this.say('crane_groan', p, 0.8); this.g.fx?.shake(0.12, p); for (const f of this.fronts) this.g.fx?.burst('glass', { x: ATRIUM.x, y: f.y + 24, z: f.z }, { power: 1 }); }
  protected onAction(): void { this.row = 0; for (const o of this.idle) o.visible = false; for (const t of this.parts) { t.rest(); t.node.visible = true; } }
  protected move(dt: number): void {
    if (this.phase !== 'action' && this.phase !== 'landed') return; this.clock += dt; const g = this.g;
    // glass: one row every tenth of a second, from the top
    while (this.row < ROWS && this.clock > this.row * 0.11) { this.row++; for (const f of this.fronts) { if (f.mesh) f.mesh.geometry.setDrawRange(0, Math.round((f.n * (ROWS - this.row)) / ROWS / 3) * 3); const y = f.y + 25 - this.row * 3.1; for (const x of [-15, -5, 5, 15]) g.fx?.burst('glass', { x: ATRIUM.x + x, y, z: f.z }, { power: 1.7, vel: { x: 0, y: -4, z: (f.z > this.info.pos.z ? 1 : -1) * 5 } }); this.say('glass', { x: ATRIUM.x, y, z: f.z }, 1); g.props?.smashInRadius({ x: ATRIUM.x - 12, y: f.y + 1, z: f.z }, 9, 18, this.by); g.props?.smashInRadius({ x: ATRIUM.x + 12, y: f.y + 1, z: f.z }, 9, 18, this.by); } g.fx?.shake(0.18, this.info.pos); }
    this.parts.forEach((t, i) => { if (!t.live && this.clock > 0.35 + i * 0.16) t.free({ x: ((i * 5) % 7) * 0.4 - 1.2, y: -3, z: i % 2 ? 2 : -2 }, { x: i % 2 ? 0.8 : -0.8, y: 0.5, z: ((i % 3) - 1) * 0.9 }); }); this.sweepLoose();
    if (!this.down && this.clock > 1.5) { this.down = true; const p = this.info.pos; g.fx?.burst('dust', p, { power: 2.4 }); g.fx?.shake(0.6, p); g.haptics?.pulse(1, 200); this.say('crash_big', p, 1); this.land(p, 1.7); }
  }
}
MAKERS.overkill = (a) => (g) => new OverkillSign(g, a);
MAKERS.ghatrium = (a) => (g) => new Atrium(g, a);
void ME;
