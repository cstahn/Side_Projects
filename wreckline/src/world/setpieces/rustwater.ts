/**
 * RUSTWATER's three set pieces, and the two things here that never stand still.
 *
 *   rwbridge  LIFTING BRIDGE (Route Breaker)  two leaves stuck half way up, the middle span hanging on cables above the jump. Set off, the
 *             cables go, the leaves slam flat and 90 tonnes of span drop between them: from then on it is simply a bridge.
 *   rwgantry  GANTRY CRANE   drops its three hanging containers on Long Quay, loses the land-side legs and folds over the road like a
 *             see-saw: cars still fit under it, the stack it lands on does not survive. Also drives the maze's sliding stacks.
 *   rwdepot   FUEL DEPOT     four tanks go off nearest first, lids fly, and a fifth tank rolls away on fire. Also keeps the flare burning.
 *
 * Moving steel is kinematic and passes through cars while it falls (crushing is done by hand, so nobody gets stuck inside); it turns solid
 * when it has landed. Containers, lids and the rolling tank are ordinary dynamic bodies.
 */
import * as THREE from 'three';
import type RAPIER from '@dimforge/rapier3d-compat';
import type { ColliderRef, Game, LightHandle } from '../../core/contracts';
import { Layer } from '../../core/contracts';
import type { ActorId, Q4, V3, Vehicle } from '../../core/types';
import { clamp01, quatFromHeading, rotate, slerp, v3 } from '../../core/math';
import { withMat, WorldBuilder } from '../builder';
import { Look, Tube } from '../districts/looks';
import { BRIDGE, MAZE, STS, Y } from '../districts/rustwater-layout';
import { RW } from '../districts/rustwater-ground';
import { BOX, boxFaces } from '../districts/rustwater-boxes';
import { cellAt, SHUTTLES } from '../districts/rustwater-port';
import { FLARE, ROLLER, TANKS } from '../districts/rustwater-south';
import { MAKERS, SetPiece, type Anchor } from '../setpieces';

// ------------------------------------------------------------------ tools
const qMul = (o: Q4, a: Q4, b: Q4): Q4 => { const x = a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y, y = a.w * b.y - a.x * b.z + a.y * b.w + a.z * b.x, z = a.w * b.z + a.x * b.y - a.y * b.x + a.z * b.w, w = a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z; o.x = x; o.y = y; o.z = z; o.w = w; return o; };
const qAxis = (o: Q4, x: number, y: number, z: number, a: number): Q4 => { const s = Math.sin(a / 2); o.x = x * s; o.y = y * s; o.z = z * s; o.w = Math.cos(a / 2); return o; };
const quat = (): Q4 => ({ x: 0, y: 0, z: 0, w: 1 }), Qa = quat(), Qb = quat(), Va = v3(), Vb = v3(), Vc = v3(), Pt = v3();
const TV = new THREE.Vector3(), TQ = new THREE.Quaternion(), ONE = new THREE.Vector3(1, 1, 1);
const at3 = (x: number, y: number, z: number): V3 => { Pt.x = x; Pt.y = y; Pt.z = z; return Pt; };

/** Geometry drawn with the world builder, in the space of a moving piece. */
function drawn(g: Game, f: (b: WorldBuilder) => void): THREE.Group {
  const o = new THREE.Group(); if (!g.gfx?.scene) return o; const b = new WorldBuilder(); b.group(0, () => f(b)); for (const c of b.finish()) { const m = new THREE.Mesh(c.geometry, g.gfx.material(c.variant)); m.matrixAutoUpdate = false; o.add(m); if (c.variant === 'world') { g.gfx.castShadow(m); g.gfx.reflect(m); } } return o;
}
/** Pack model, full and far version, switched by distance to the camera. */
class Model {
  readonly root = new THREE.Group(); private hi: THREE.Mesh | null = null; private lo: THREE.Mesh | null = null; on = true;
  /** part = only the triangles with this part index (aMat.w), moved by (dx, dy). */
  constructor(private g: Game, name: string, private swap = 120, part = 0, dx = 0, dy = 0) { if (!g.gfx?.scene || !g.assets.has(name)) return; const mk = (n: string) => { const m = new THREE.Mesh(part ? only(g.assets.mesh(n).geometry, part) : g.assets.mesh(n).geometry, g.gfx.material('prop', { see: true })); m.position.set(dx, dy, 0); m.updateMatrix(); m.matrixAutoUpdate = false; this.root.add(m); g.gfx.reflect(m); return m; }; this.hi = mk(name); g.gfx.castShadow(this.hi); if (!part && g.assets.has(name + '_lo')) this.lo = mk(name + '_lo'); }
  /** x, z = where it stands. */
  pick(x: number, z: number): void { if (!this.hi) return; const c = this.g.gfx.camera.position, near = !this.lo || Math.hypot(c.x - x, c.z - z) < this.swap; this.hi.visible = this.on && near; if (this.lo) this.lo.visible = this.on && !near; }
}
/** Several of the same pack mesh that stand still: one draw call until something happens to them. */
class Herd {
  readonly root = new THREE.Group(); private hi: THREE.InstancedMesh | null = null; private lo: THREE.InstancedMesh | null = null; on = true;
  constructor(private g: Game, name: string, private at: readonly { x: number; y: number; z: number }[], private swap = 110) { if (!g.gfx?.scene || !g.assets.has(name)) return; const mk = (n: string) => { const m = new THREE.InstancedMesh(g.assets.mesh(n).geometry, g.gfx.material('prop', { see: true }), at.length); at.forEach((p, i) => m.setMatrixAt(i, placeAt(p.x, p.y, p.z))); m.computeBoundingSphere(); m.matrixAutoUpdate = false; this.root.add(m); g.gfx.reflect(m); return m; }; this.hi = mk(name); g.gfx.castShadow(this.hi); if (g.assets.has(name + '_lo')) this.lo = mk(name + '_lo'); }
  pick(): void { if (!this.hi) return; const c = this.g.gfx.camera.position, p = this.at[0], near = !this.lo || Math.hypot(c.x - p.x, c.z - p.z) < this.swap; this.hi.visible = this.on && near; if (this.lo) this.lo.visible = this.on && !near; }
}
/** The triangles of one part of a pack mesh, sharing its vertices. */
function only(src: THREE.BufferGeometry, part: number): THREE.BufferGeometry {
  const a = src.attributes.aMat.array, ix = src.index!.array, keep: number[] = []; for (let i = 0; i < ix.length; i += 3) if (a[ix[i] * 4 + 3] === part) keep.push(ix[i], ix[i + 1], ix[i + 2]); const o = new THREE.BufferGeometry(); for (const n of Object.keys(src.attributes)) o.setAttribute(n, src.attributes[n]); o.setIndex(keep); o.boundingSphere = src.boundingSphere?.clone() ?? null; return o;
}
/** Pink outline that pulses while the player could fire the piece. */
class Outline {
  private m: THREE.InstancedMesh | null = null; private k = 0; private f!: THREE.InstancedBufferAttribute;
  constructor(private g: Game, src: THREE.BufferGeometry | null, places: THREE.Matrix4[], parent: THREE.Object3D) {
    if (!src || !g.gfx?.scene) return; const geo = new THREE.BufferGeometry(); for (const n of Object.keys(src.attributes)) geo.setAttribute(n, src.attributes[n]); geo.setIndex(src.index); geo.setAttribute('iFx', (this.f = new THREE.InstancedBufferAttribute(new Float32Array(places.length * 4), 4)));
    this.m = new THREE.InstancedMesh(geo, g.gfx.material('prop', { ifx: true }), places.length); places.forEach((p, i) => this.m!.setMatrixAt(i, p)); this.m.frustumCulled = false; this.m.visible = false; parent.add(this.m); g.gfx.reflect(this.m);
  }
  draw(on: boolean): void { this.k += ((on ? 1 : 0) - this.k) * 0.12; if (!this.m) return; this.m.visible = this.k > 0.02; if (!this.m.visible) return; const v = this.k * (0.55 + 0.45 * Math.sin((this.g.time?.real ?? 0) * 9)); for (let i = 0; i < this.f.count; i++) this.f.setX(i, v); this.f.needsUpdate = true; }
}
const placeAt = (x: number, y: number, z: number, h = 0): THREE.Matrix4 => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), h), ONE);
const outlineGeo = (g: Game, f: (b: WorldBuilder) => void): THREE.BufferGeometry | null => { if (!g.gfx?.scene) return null; const b = new WorldBuilder(); b.group(0, () => f(b)); return b.finish()[0]?.geometry ?? null; };

interface Shape { d: RAPIER.ColliderDesc }
/** One moving piece: a body, its picture, and its pose in this step and the last one. */
class Piece {
  readonly p = v3(); readonly q = quat(); private pp = v3(); private pq = quat(); readonly node = new THREE.Group(); readonly body: RAPIER.RigidBody; readonly cols: RAPIER.Collider[] = []; live = false; private first = true;
  constructor(private g: Game, readonly moving: boolean, shapes: Shape[], ref: ColliderRef, kg = 0) {
    const R = g.physics.R, w = g.physics.world; this.body = w.createRigidBody((moving ? R.RigidBodyDesc.kinematicPositionBased() : R.RigidBodyDesc.dynamic().setLinearDamping(0.04).setAngularDamping(0.18).setCcdEnabled(true)).setEnabled(false)); this.node.matrixAutoUpdate = false;
    for (const s of shapes) { if (kg) s.d.setMass(kg / shapes.length); const c = w.createCollider(s.d.setFriction(moving ? 0.8 : 0.6).setRestitution(0.08).setActiveEvents(R.ActiveEvents.COLLISION_EVENTS).setCollisionGroups(this.mask(!moving)), this.body); g.physics.tag(c, ref); this.cols.push(c); }
  }
  private mask(on: boolean): number { return this.g.physics.groups(Layer.SETPIECE, on ? (this.moving ? Layer.VEHICLE | Layer.DEBRIS | Layer.SETPIECE : Layer.WORLD | Layer.VEHICLE | Layer.DEBRIS | Layer.SETPIECE) : 0); }
  solid(on: boolean): void { const m = this.mask(on); for (const c of this.cols) c.setCollisionGroups(m); }
  set(x: number, y: number, z: number, q: Q4): void { this.p.x = x; this.p.y = y; this.p.z = z; this.q.x = q.x; this.q.y = q.y; this.q.z = q.z; this.q.w = q.w; }
  enable(on: boolean): void { this.live = on; this.body.setEnabled(on); this.first = true; if (on) { this.body.setTranslation(this.p, true); this.body.setRotation(this.q, true); if (!this.moving) { this.body.setLinvel(at3(0, 0, 0), true); this.body.setAngvel(at3(0, 0, 0), true); } } }
  keep(): void { this.pp.x = this.p.x; this.pp.y = this.p.y; this.pp.z = this.p.z; this.pq.x = this.q.x; this.pq.y = this.q.y; this.pq.z = this.q.z; this.pq.w = this.q.w; }
  /** Hand the pose of this step to the body. */
  pose(): void { if (this.first) { this.keep(); this.first = false; } if (this.live && this.moving) { this.body.setNextKinematicTranslation(this.p); this.body.setNextKinematicRotation(this.q); } }
  read(): void { if (!this.live || this.moving) return; this.keep(); this.body.translation(this.p); this.body.rotation(this.q); if (this.p.y < -30) this.enable(false); }
  draw(a: number): void { if (!this.node.visible) return; slerp(Qa, this.pq, this.q, a); TV.set(this.pp.x + (this.p.x - this.pp.x) * a, this.pp.y + (this.p.y - this.pp.y) * a, this.pp.z + (this.p.z - this.pp.z) * a); TQ.set(Qa.x, Qa.y, Qa.z, Qa.w); this.node.matrix.compose(TV, TQ, ONE); this.node.matrixWorldNeedsUpdate = true; }
  /** Local point in world space (result is reused). */
  point(x: number, y: number, z: number, o = Va): V3 { rotate(o, this.q, at3(x, y, z)); o.x += this.p.x; o.y += this.p.y; o.z += this.p.z; return o; }
}
abstract class Docks extends SetPiece {
  protected root = new THREE.Group(); protected clock = 0; private last = new Map<ActorId, number>(); private want: ActorId = -1;
  protected get cam(): V3 { return this.g.gfx?.camera?.position ?? this.info.pos; }
  protected attach(name: string): void { this.root.name = name; this.g.gfx?.scene?.add(this.root); }
  protected fx(kind: Parameters<Game['fx']['burst']>[0], p: V3, power = 1, size = 1): void { this.g.fx?.burst(kind, p, { power, size }); }
  protected say(name: string, p: V3, vol = 1, rate = 1): void { this.g.audio?.play(name, { pos: p, vol, rate }); }
  /** Flatten a car once every couple of seconds, and throw it out of the way (dx, dz = direction). */
  protected squash(v: Vehicle, dx: number, dz: number, out = 8, up = 2.2): void {
    if (this.clock - (this.last.get(v.id) ?? -9) < 1.6) return; this.last.set(v.id, this.clock); Va.x = v.pos.x; Va.y = v.pos.y + v.def.half.y * 1.8; Va.z = v.pos.z; Vb.x = 0; Vb.y = -1; Vb.z = 0; this.g.vehicles.damage(v, Va, Vb, 3); if (!v.wrecked) this.g.vehicles.wreck(v, this.by, 'setpiece', 3); this.fx('glass', Va, 1.3); this.fx('sparks', Va, 1.3);
    const kg = v.def.handling.mass * v.mods.mass, l = Math.hypot(dx, dz) || 1; Vc.x = (dx / l) * out * kg; Vc.y = up * kg; Vc.z = (dz / l) * out * kg; Vb.x = v.pos.x; Vb.y = v.pos.y + 0.8; Vb.z = v.pos.z; this.g.vehicles.kick(v, Vc, Vb);
  }
  /** Set off by force: remembered here, fired after the physics step. */
  protected trigger(by: ActorId): void { this.want = by; }
  protected rammed(v: Vehicle, speed: number, need: number): void { if (this.info.fired) return; const e = speed * Math.sqrt((v.def.handling.mass * v.mods.mass) / 1400) * Math.max(1, v.mods.ram); if (e >= need) this.trigger(v.kind !== 'player' && v.instigator && v.instigatorUntil > this.g.time.now ? v.instigator : v.id); }
  override after(): void { if (this.want >= 0) { const by = this.want; this.want = -1; this.g.setpieces.fire(this.info.id, by); } }
}

// ================================================================== the lifting bridge
const SPAN = BRIDGE.hinge1 - BRIDGE.hinge0 - BRIDGE.leaf * 2, SPAN_Z = (BRIDGE.hinge0 + BRIDGE.hinge1) / 2;
export class LiftingBridge extends Docks {
  private leaves: [Piece, Piece]; private span: Piece; private ropes = new THREE.Group(); private a: number = BRIDGE.raised; private rate = 0; private y: number = BRIDGE.spanY; private vy = 0; private tilt = 0; private leafDown = false; private outline: Outline;
  constructor(g: Game, an: Anchor) {
    super(g, { id: an.id, name: 'Lifting Bridge', pos: { x: BRIDGE.x, y: BRIDGE.deckY, z: 226 }, radius: 230, cost: 3, armed: false, fired: false, routeBreaker: true });
    const C = g.physics.R.ColliderDesc, L = BRIDGE.leaf, W = BRIDGE.hw, deck = (l: number, z: number): Shape[] => [{ d: C.cuboid(W, 0.45, l / 2).setTranslation(0, -0.45, z) }, { d: C.cuboid(0.22, 0.5, l / 2).setTranslation(-W + 0.25, 0.45, z) }, { d: C.cuboid(0.22, 0.5, l / 2).setTranslation(W - 0.25, 0.45, z) }];
    this.leaves = [new Piece(g, true, deck(L, -L / 2), this.ref), new Piece(g, true, deck(L, -L / 2), this.ref)]; this.span = new Piece(g, true, deck(SPAN - 0.3, 0), this.ref);
    const plates = (b: WorldBuilder, z0: number, z1: number, tip: boolean) => { // deck of one part from z0 (far) to z1 (near), surface at y = 0
      const l = z1 - z0, zc = (z0 + z1) / 2, st = withMat(RW.steel, { col: 0x5d6d70, us: 8, vs: 8 }), dk = { ...st, col: 0x3f4a4d }, road = withMat(Look.hazard, { col: 0x66686a, col2: 0x5e4334, gloss: 0.4 }); b.box(0, -0.9, zc, W * 2, 0.86, l, dk, { bottom: true }); for (let x = -W + 0.6; x < W - 0.7; x += 2.14) b.quad({ x, y: 0.0, z: z1 }, { x: x + 2.12, y: 0, z: z1 }, { x: x + 2.12, y: 0, z: z0 }, { x, y: 0, z: z0 }, road, 0.02, 0, 0.02, l / 4, 1, 1);
      for (const s of [-1, 1]) { b.box(s * (W - 0.25), 0, zc, 0.5, 0.95, l, st); b.box(s * (W - 0.25), 0.95, zc, 0.56, 0.1, l, RW.yellow); b.box(s * (W - 1.6), -2, zc, 0.6, 1.15, l - 1, st, { bottom: true }); } for (let z = z0 + 1.5; z < z1; z += 4) b.box(0, -1.7, z, W * 2 - 3, 0.8, 0.4, dk, { bottom: true });
      if (tip) { b.box(0, -0.9, z0 + 0.1, W * 2, 1, 0.24, Look.hazard); b.box(0, 0.02, z0 + 0.3, W * 2 - 1, 0.05, 0.3, withMat(Tube.amber, { glow: 0.45 })); } for (let z = z0 + 3; z < z1 - 1; z += 5) b.box(0, 0.012, z, 0.2, 0.012, 2.6, withMat(Look.paintYellow, { variant: 'world' })); };
    if (g.gfx?.scene) {
      for (const p of this.leaves) { p.node.add(drawn(g, (b) => { plates(b, -L, 0, true); for (const s of [-1, 1]) { b.box(s * 5, -2.6, 2.6, 2.6, 2.4, 4.4, RW.quay, { bevel: 0.15, bottom: true }); b.cyl(s * (W - 0.25), 1.05, -L + 0.5, 0.13, 0.28, Tube.red, { seg: 6 }); } })); this.root.add(p.node); }
      this.span.node.add(drawn(g, (b) => { plates(b, -SPAN / 2, SPAN / 2, false); const st = withMat(RW.steel, { col: 0x5d6d70, us: 8, vs: 8 }); for (const s of [-1, 1]) { b.beam(s * W, 5, -SPAN / 2 + 3, s * W, 5, SPAN / 2 - 3, 0.5, st); for (let i = 0; i < 6; i++) { const z0 = -SPAN / 2 + 1 + i * 4.35, z1 = z0 + 4.35; b.beam(s * W, i % 2 ? 5 : 0.5, z0, s * W, i % 2 ? 0.5 : 5, z1, 0.32, st); } b.box(s * W, 5.2, 0, 0.5, 0.3, 14, RW.yellow); } for (const z of [-11, 0, 11]) b.beam(-W, 5, z, W, 5, z, 0.35, st); for (const s of [-1, 1]) for (const z of [-SPAN / 2, SPAN / 2]) b.box(s * 4, -0.55, z, 0.5, 0.22, 0.14, Tube.red); })); this.root.add(this.span.node);
      this.ropes.add(drawn(g, (b) => { for (const s of [-1, 1]) for (const z of [-11, 11]) { b.beam(s * W, 5, z, s * 10.4, 38 - BRIDGE.spanY, z, 0.16, Look.black); b.beam(s * W, 5, z * 0.9, s * 10.4, 38 - BRIDGE.spanY, z * 0.7, 0.16, Look.black); } })); this.root.add(this.ropes); this.attach('rwbridge');
    }
    const T = 0.2, mag = Tube.magenta; this.outline = new Outline(g, outlineGeo(g, (b) => { for (const s of [-1, 1]) { b.beam(s * (W + 0.4), 0.4, -SPAN / 2, s * (W + 0.4), 0.4, SPAN / 2, T, mag); b.beam(s * (W + 0.4), -0.9, -SPAN / 2, s * (W + 0.4), -0.9, SPAN / 2, T, mag); } for (const z of [-SPAN / 2, SPAN / 2]) b.beam(-W, -0.9, z, W, -0.9, z, T, mag); }), [placeAt(BRIDGE.x, BRIDGE.spanY, SPAN_Z)], this.root);
    this.onRestore();
  }
  private rig(): void {
    const B = BRIDGE; for (let i = 0; i < 2; i++) { const p = this.leaves[i]; p.keep(); quatFromHeading(Qa, i ? 0 : Math.PI); qMul(Qb, Qa, qAxis(quat2, 1, 0, 0, this.a)); p.set(B.x, B.deckY, i ? B.hinge1 : B.hinge0, Qb); p.pose(); }
    this.span.keep(); qAxis(Qa, 1, 0, 0, this.tilt); this.span.set(B.x, this.y, SPAN_Z, Qa); this.span.pose();
  }
  protected onRestore(): void { this.a = BRIDGE.raised; this.rate = this.vy = this.tilt = 0; this.y = BRIDGE.spanY; this.leafDown = false; this.ropes.visible = true; TV.set(BRIDGE.x, BRIDGE.spanY, SPAN_Z); this.ropes.position.copy(TV); for (const p of [...this.leaves, this.span]) p.enable(false); this.rig(); for (const p of this.leaves) { p.solid(true); p.enable(true); } this.span.solid(false); this.span.enable(true); }
  protected onWarn(): void { const p = this.info.pos; this.g.fx?.shake(0.25, p); this.say('crane_groan', p, 1, 0.8); for (const s of [-1, 1]) this.fx('sparks', at3(BRIDGE.x + s * 9, 37, SPAN_Z), 1.6); }
  protected onAction(): void { this.say('cable_snap', this.info.pos, 1); this.ropes.visible = false; for (const s of [-1, 1]) for (const z of [-11, 11]) this.fx('sparks', at3(BRIDGE.x + s * 9, 37, SPAN_Z + z), 1.4); this.g.haptics?.pulse(0.6, 80); this.span.enable(true); }
  protected move(dt: number): void {
    this.clock += dt; if (this.phase === 'idle') return; const B = BRIDGE;
    if (this.phase === 'warning') { this.a = B.raised + Math.sin(this.t * 60) * 0.004; this.y = B.spanY - this.t * 0.4; }
    if (this.phase === 'action') {
      if (this.a > 0) { this.rate += 1.5 * dt; this.a = Math.max(0, this.a - this.rate * dt); if (this.a === 0 && !this.leafDown) { this.leafDown = true; this.slam(); } }
      this.vy += 19 * dt; this.y -= this.vy * dt; const k = clamp01((B.spanY - this.y) / 9), rest = clamp01((this.y - B.deckY) / 8); this.tilt = 0.2 * k * rest * (this.by % 2 ? 1 : -1); this.crush();
      if (this.y <= B.deckY) { this.y = B.deckY; this.tilt = 0; this.touchdown(); }
    } else if (this.phase === 'landed') { const e = Math.exp(-this.t * 5); this.y = B.deckY + 0.3 * Math.abs(Math.sin(this.t * 10)) * e; this.a = 0.02 * Math.abs(Math.sin(this.t * 13)) * e; if (this.t > 2) { if (this.y !== B.deckY || this.a) { this.y = B.deckY; this.a = 0; this.rig(); } return; } }
    this.rig();
  }
  /** The leaves hit their seats and throw whatever stands on them. */
  private slam(): void { const B = BRIDGE; for (const z of [B.hinge0 + B.leaf, B.hinge1 - B.leaf]) { this.fx('sparks', at3(B.x, B.deckY, z), 2); this.fx('dust', at3(B.x, B.deckY, z), 2, 1.5); } this.g.fx?.shake(0.6, this.info.pos); this.say('crash_med', this.info.pos, 1, 0.8); for (const v of this.g.vehicles?.list ?? []) if (Math.abs(v.pos.x - B.x) < B.hw + 1 && v.pos.z > B.hinge0 - 2 && v.pos.z < B.hinge1 + 2 && v.pos.y < B.deckY + 8 && v.pos.y > B.deckY - 2) { const kg = v.def.handling.mass * v.mods.mass; Vc.x = 0; Vc.y = kg * 5; Vc.z = 0; this.g.vehicles.kick(v, Vc); } }
  private crush(): void {
    const B = BRIDGE; for (const v of this.g.vehicles?.list ?? []) { const x = v.pos.x - B.x, z = v.pos.z - SPAN_Z, r = v.def.half.z * v.mods.scale; if (Math.abs(x) > B.hw + 1 || Math.abs(z) > SPAN / 2 + r * 0.6) continue; const roof = v.pos.y + v.def.half.y * 2 * v.mods.scale; if (roof < this.y - 2.1 || v.pos.y > this.y + 0.6) continue; if (v.pos.y > B.deckY - 0.6 && this.y - 2 < B.deckY + 1.6) this.squash(v, x || 1, z, 9, 3); else { this.squash(v, x || 1, 0, 6, -6); } }
  }
  private touchdown(): void {
    const B = BRIDGE, p = this.info.pos; this.span.solid(true); this.g.haptics?.pulse(1, 200); this.g.fx?.shake(1, p); this.g.fx?.impactFrame(0.6); this.say('crash_big', p, 1, 0.7); for (const s of [-1, 1]) for (let i = -2; i <= 2; i++) { this.fx('splash', at3(B.x + s * (B.hw + 2.5), -1.8, SPAN_Z + i * 6), 3, 2.2); this.fx('dust', at3(B.x + s * B.hw, B.deckY, SPAN_Z + i * 6), 1.8, 1.6); }
    this.g.props?.smashInRadius(at3(B.x, B.deckY, SPAN_Z), 18, 14, this.by); this.crush(); this.land({ x: B.x, y: B.deckY, z: SPAN_Z }, 3);
  }
  override boom(pos: V3, radius: number, power: number, by: ActorId): void { if (power >= 9.5 && Math.abs(pos.x - BRIDGE.x) < radius * 0.7 + BRIDGE.hw && pos.z > BRIDGE.hinge0 - radius * 0.8 && pos.z < BRIDGE.hinge1 + radius * 0.8 && pos.y < 24) this.trigger(by); }
  draw(alpha: number): void { for (const p of this.leaves) p.draw(alpha); this.span.draw(alpha); this.outline.draw(this.info.armed || this.phase === 'warning'); }
  /** For tests. */ get state(): { angle: number; spanY: number } { return { angle: this.a, spanY: this.y }; }
}
const quat2 = quat();

// ================================================================== the gantry crane
const HANG = { x: 2, y: 15.2 } as const, FOLD = 0.55, LEG = 1.33, STACK: [number, number, number][] = [];
for (let k = 0; k < 3; k++) for (const c of [0, 1]) STACK.push([26.6 + c * 2.7, k, 0]); // six boxes where the machinery house will land
export class GantryCrane extends Docks {
  private whole: Model; private legsW: Model; private east: Piece; private top: Piece; private boxes: Piece[] = []; private ropes = new THREE.Group(); private still = new THREE.Group(); private fixed: RAPIER.Collider[] = []; private out: Outline; private shuttles: Shuttle[]; private phi = 0; private a = 0; private tumbled = false; private hard = false; private lights = 0;
  private readonly z: number; private readonly x = STS.x;
  constructor(g: Game, an: Anchor) {
    super(g, { id: an.id, name: 'Gantry Crane', pos: { x: STS.x, y: Y, z: an.pos.z }, radius: 210, cost: 1, armed: false, fired: false, routeBreaker: false }); const z = (this.z = an.pos.z), C = g.physics.R.ColliderDesc, w = g.physics.world, H = STS.half;
    this.whole = new Model(g, 'rw_sts', 150); this.legsW = new Model(g, 'rw_sts', 120, 1); this.whole.root.position.set(this.x, Y, z); this.legsW.root.position.set(this.x, Y, z); this.root.add(this.whole.root, this.legsW.root);
    this.east = new Piece(g, true, [-9, 9].map((q) => ({ d: C.cuboid(0.8, 14.5, 0.7).setTranslation(0, 15, q) })), this.ref); this.top = new Piece(g, true, [{ d: C.cuboid(56, 1.1, 3.7).setTranslation(-2, 1, 0) }, { d: C.cuboid(7.5, 2.7, 4.6).setTranslation(40.5, 4.8, 0) }], this.ref);
    for (const [p, n, dx, dy] of [[this.east, 2, -STS.half, 0], [this.top, 4, STS.half, -30]] as const) { p.node.add(new Model(g, 'rw_sts', 120, n, dx, dy).root); this.root.add(p.node); }
    for (let i = 0; i < 9; i++) { const p = new Piece(g, false, [{ d: C.cuboid(BOX.l / 2, BOX.h / 2, BOX.w / 2) }], this.ref, 3200); p.node.add(drawn(g, (b) => b.at(0, -BOX.h / 2, 0, 0, () => boxFaces(b, i * 3 + 1, { bottom: true, ao: 0.85 })))); this.boxes.push(p); this.root.add(p.node); }
    this.still.add(drawn(g, (b) => { for (let i = 0; i < 9; i++) { const s = STACK[i - 3], y = i < 3 ? HANG.y + i * BOX.h : s[1] * BOX.h; b.at(this.x + (i < 3 ? HANG.x : s[0]), Y + y, z + (i < 3 ? 0 : s[2]), Math.PI / 2, () => boxFaces(b, i * 3 + 1, { bottom: i < 3, ao: 0.85 })); } })); this.root.add(this.still); // all nine as one mesh while they behave
    this.ropes.add(drawn(g, (b) => { for (const s of [-1, 1]) for (const q of [-4.5, 4.5]) b.beam(s, HANG.y + 3 * BOX.h + 0.5, q, s, 29.2, q * 0.5, 0.09, Look.black); for (const s of [-1, 1]) { b.box(s * 0.9, HANG.y + 3 * BOX.h, 0, 0.36, 0.4, 11.8, RW.yellow, { bottom: true }); b.box(0, HANG.y + 3 * BOX.h, s * 5.8, 2.3, 0.36, 0.4, RW.yellow, { bottom: true }); } b.box(0, HANG.y + 3 * BOX.h + 0.2, 0, 1.9, 0.75, 3, RW.craneDark, { bottom: true }); b.cyl(0.7, HANG.y + 3 * BOX.h + 0.95, 0, 0.11, 0.22, Tube.amber, { seg: 6 }); })); this.ropes.position.set(this.x + HANG.x, Y, z); this.root.add(this.ropes);
    // legs that can be hit: a hard knock is enough
    const G = g.physics.groups(Layer.SETPIECE, Layer.VEHICLE | Layer.DEBRIS), R = g.physics.R; for (const s of [-1, 1]) { for (const q of [-9, 9]) this.fixed.push(w.createCollider(C.cuboid(0.9, 8, 0.9).setTranslation(this.x + s * H, Y + 8, z + q))); this.fixed.push(w.createCollider(C.cuboid(0.8, 0.9, 9).setTranslation(this.x + s * H, Y + 0.9, z))); } for (const c of this.fixed) { c.setFriction(0.3); c.setActiveEvents(R.ActiveEvents.COLLISION_EVENTS); c.setCollisionGroups(G); g.physics.tag(c, this.ref); }
    this.out = new Outline(g, g.gfx?.scene && g.assets.has('rw_g_sts') ? g.assets.mesh('rw_g_sts').geometry : null, [placeAt(this.x, Y, z)], this.root); this.shuttles = SHUTTLES.map((_, i) => new Shuttle(g, this.ref, i, this.root)); this.attach('rwgantry'); this.onRestore();
  }
  private rig(): void { this.east.keep(); this.east.set(this.x + STS.half, Y, this.z, qAxis(Qa, 0, 0, 1, -this.phi)); this.east.pose(); this.top.keep(); this.top.set(this.x - STS.half, Y + 30, this.z, qAxis(Qa, 0, 0, 1, -this.a)); this.top.pose(); }
  protected onRestore(): void {
    this.phi = this.a = 0; this.tumbled = this.hard = false; this.lights = 0; for (const p of [this.east, this.top]) { p.enable(false); p.solid(false); p.node.visible = false; } this.whole.on = this.still.visible = true; this.legsW.on = false; this.ropes.visible = true; for (const c of this.fixed) c.setEnabled(true);
    quatFromHeading(Qb, Math.PI / 2); this.boxes.forEach((p, i) => { p.enable(false); if (i < 3) p.set(this.x + HANG.x, Y + HANG.y + (i + 0.5) * BOX.h, this.z, Qb); else { const [x, k, q] = STACK[i - 3]; p.set(this.x + x, Y + (k + 0.5) * BOX.h, this.z + q, Qb); p.enable(true); p.body.sleep(); } p.keep(); p.node.visible = false; }); this.rig();
  }
  protected onWarn(): void { const p = at3(this.x, 26, this.z); this.g.fx?.shake(0.25, p); this.say('crane_groan', { ...p }, 1); for (const s of [-1, 1]) this.fx('sparks', at3(this.x + s * 20, 29, this.z), 1.6); }
  protected onAction(): void {
    this.whole.on = this.still.visible = false; this.legsW.on = true; this.ropes.visible = false; for (const p of this.boxes) p.node.visible = true; for (const p of [this.east, this.top]) { p.node.visible = true; p.enable(true); } this.fixed.forEach((c, i) => { if (i > 2) c.setEnabled(false); }); const r = this.g.rng, load = { x: this.x + HANG.x, y: 20, z: this.z }; this.say('cable_snap', load); this.fx('sparks', load, 2);
    // the load goes first; it lands where the chaos is wanted
    const dz = this.toward ? Math.max(-5, Math.min(5, (this.toward.z - this.z) * 0.25)) : r.range(-2.5, 2.5); for (let i = 0; i < 3; i++) { const p = this.boxes[i]; p.enable(true); p.body.setLinvel(at3((i - 1) * r.range(1.2, 2.8), -2, dz + (i - 1) * r.range(0.5, 2)), true); p.body.setAngvel(at3(r.range(-0.5, 0.5), r.range(-0.7, 0.7), (i - 1) * r.range(0.3, 0.8)), true); }
  }
  protected move(dt: number): void {
    this.clock += dt; for (const s of this.shuttles) s.step(dt); if (this.phase === 'idle' || this.phase === 'warning') return;
    if (this.phase === 'action') {
      const t = this.t; this.phi = Math.min(LEG, LEG * (t / 1.25) ** 2.3 + 0.02); this.a = t < 0.3 ? 0.01 * t : Math.min(FOLD, 0.62 * (t - 0.3) ** 2); if ((this.lights -= dt) <= 0) { this.lights = 0.12; this.fx('sparks', this.top.point(18 + this.g.rng.range(-6, 14), 0, 0, Vc), 0.8); } this.crush(); if (this.a >= FOLD) this.touchdown();
    } else if (this.t < 2.2) { if (this.t > 1.1 && !this.hard) { this.hard = true; this.top.solid(true); this.east.solid(true); } this.a = FOLD - 0.035 * Math.abs(Math.sin(this.t * 8)) * Math.exp(-this.t * 4); this.phi = LEG - 0.05 * Math.abs(Math.sin(this.t * 9)) * Math.exp(-this.t * 5); this.crush(); } else { this.top.keep(); this.east.keep(); return; }
    this.rig();
  }
  private touchdown(): void {
    const g = this.g, X = this.x + 27, p = { x: this.x + 24, y: Y + 1, z: this.z }; this.rig(); this.tumbled = true; const r = g.rng;
    this.boxes.forEach((b, i) => { if (i < 3) return; const [, k] = STACK[i - 3], left = (i - 3) % 2 === 0; b.body.wakeUp(); b.body.setLinvel(at3(-(left ? 1 : 0.7) * r.range(10, 15), 4 + k * 2.4, r.range(-6, 6)), true); b.body.setAngvel(at3(r.range(-1, 1), r.range(-1.6, 1.6), r.range(1, 3)), true); });
    for (let i = 0; i < 4; i++) { this.fx('dust', at3(X - 9 + i * 5, Y + 0.4, this.z + (i % 2 ? 4 : -4)), 2.4, 2); this.fx('sparks', at3(X - 6 + i * 4, Y + 2, this.z), 2); } this.fx('metal', p, 2); g.fx?.shake(0.95, p); g.fx?.impactFrame(0.5); g.haptics?.pulse(1, 190); this.say('crash_big', p, 1, 0.75); g.props?.smashInRadius({ x: X, y: Y + 1, z: this.z }, 11, 16, this.by); g.props?.smashInRadius({ x: X - 10, y: Y + 1, z: this.z }, 7, 14, this.by); this.land(p, 3);
  }
  private crush(): void {
    for (const v of this.g.vehicles?.list ?? []) {
      const x = v.pos.x - this.x, z = v.pos.z - this.z; if (Math.abs(z) > 26 || x < -30 || x > 50) continue; const roof = v.pos.y + v.def.half.y * 2 * v.mods.scale;
      if (this.a > 0.2 && Math.abs(z) < 4.4 && x > 8 && Y + 30 - (x + 20) * Math.tan(this.a) - 0.6 < roof) { this.squash(v, -1, Math.sign(z || 1), 9, 2.5); continue; }
      for (const b of this.boxes) { if (!b.live) continue; const dx = v.pos.x - b.p.x, dz = v.pos.z - b.p.z, dy = b.p.y - v.pos.y; if (Math.abs(dx) > 4 || Math.abs(dz) > 7.4 || dy < 0.4 || dy > 3.4) continue; b.body.linvel(Vb); if (Vb.y < -5 || Math.hypot(Vb.x, Vb.z) > 7) { this.squash(v, dx, dz, 6, 1.5); break; } }
    }
    for (const b of this.boxes) if (b.live && b.p.y < 6) { b.body.linvel(Vb); if (Math.hypot(Vb.x, Vb.y, Vb.z) > 6) this.g.props?.smashInRadius(at3(b.p.x, Y + 0.6, b.p.z), 5, 14, this.by); }
  }
  override struck(v: Vehicle, speed: number, at: V3): void { if (Math.abs(at.x - this.x) < 24 && Math.abs(at.z - this.z) < 12) this.rammed(v, speed, 24); }
  override boom(pos: V3, radius: number, power: number, by: ActorId): void { if (power < 9.5 || pos.y > 14) return; for (const s of [-1, 1]) for (const q of [-9, 9]) if (Math.hypot(pos.x - this.x - s * STS.half, pos.z - this.z - q) < radius * 0.7) { this.trigger(by); return; } }
  override after(): void { for (const b of this.boxes) b.read(); super.after(); }
  draw(alpha: number): void { this.whole.pick(this.x, this.z); this.legsW.pick(this.x, this.z); if (this.east.node.visible) { this.east.draw(alpha); this.top.draw(alpha); } for (const b of this.boxes) b.draw(alpha); for (const s of this.shuttles) s.draw(alpha); this.out.draw(this.info.armed || this.phase === 'warning'); }
  /** For tests. */ get state(): { fold: number; leg: number; boxes: readonly { p: V3 }[]; tumbled: boolean; shuttles: readonly { u: number }[] } { return { fold: this.a, leg: this.phi, boxes: this.boxes, tumbled: this.tumbled, shuttles: this.shuttles }; }
}
/** A stack on rails in the maze: open for nine seconds, shut for four, and polite: it waits for anybody in its way. */
class Shuttle {
  private piece: Piece; private t: number; u = 0; private from: [number, number]; private to: [number, number]; private lamp: THREE.Object3D | null = null; private clear = true; private look = 0;
  constructor(private g: Game, ref: ColliderRef, i: number, root: THREE.Object3D) {
    const s = SHUTTLES[i], C = g.physics.R.ColliderDesc, a = cellAt(...s.open), c = cellAt(...s.shut); this.from = [a[0], a[1]]; this.to = [c[0], c[1]]; this.t = i * 6.3; const H = 3 * BOX.h; this.piece = new Piece(g, true, [{ d: C.cuboid(BOX.l / 2, H / 2, MAZE.cd / 2 - 0.1).setTranslation(0, H / 2, 0) }], ref);
    this.piece.node.add(drawn(g, (b) => { b.box(0, 0, 0, BOX.l + 0.2, 0.5, MAZE.cd - 0.1, withMat(Look.hazard, { us: 2, vs: 2 })); for (let k = 0; k < 3; k++) for (const q of [-1, 1]) b.at(0, 0.5 + k * BOX.h, q * 1.26, 0, () => boxFaces(b, i * 5 + k * 2 + (q > 0 ? 1 : 0), { ao: 0.9 })); })); const lamp = drawn(g, (b) => { for (const q of [-1, 1]) for (const x of [-1, 1]) b.cyl(x * 5.8, 0.5, q * (MAZE.cd / 2 + 0.02), 0.11, 0.26, Tube.amber, { seg: 6 }); }); this.lamp = lamp; this.piece.node.add(lamp); root.add(this.piece.node); this.place(); this.piece.keep(); this.piece.solid(true); this.piece.enable(true); this.piece.pose();
  }
  private place(): void { const k = this.u * this.u * (3 - 2 * this.u); this.piece.set(this.from[0] + (this.to[0] - this.from[0]) * k, Y + 0.02, this.from[1] + (this.to[1] - this.from[1]) * k, qAxis(Qa, 0, 1, 0, 0)); }
  /** Anybody within a car's length of where the stack goes or is? */
  private busy(): boolean { const x0 = Math.min(this.from[0], this.to[0]) - BOX.l / 2 - 1, x1 = Math.max(this.from[0], this.to[0]) + BOX.l / 2 + 1, z = this.from[1], d = MAZE.cd / 2 + 3; for (const v of this.g.vehicles?.list ?? []) if (v.pos.x > x0 && v.pos.x < x1 && Math.abs(v.pos.z - z) < d && v.pos.y < 8) return true; return false; }
  step(dt: number): void {
    const T = 18.2, open = 9, go = 2.6, shut = 4, t = this.t % T, moving = (t > open && t < open + go) || t > open + go + shut; if ((this.look -= dt) <= 0) { this.look = 0.1; this.clear = !this.busy(); } if (moving && !this.clear) { this.piece.keep(); return; }
    this.t += dt; const u = t < open ? 0 : t < open + go ? (t - open) / go : t < open + go + shut ? 1 : 1 - (t - open - go - shut) / go; if (Math.abs(u - this.u) < 1e-6 && !moving) { this.piece.keep(); return; } this.u = u; this.piece.keep(); this.place(); this.piece.pose();
  }
  draw(a: number): void { this.piece.draw(a); if (this.lamp) { const t = this.t % 18.2; this.lamp.visible = t < 7.5 ? false : ((this.g.time?.real ?? 0) * 2) % 1 < 0.6; } }
}

// ================================================================== the fuel depot
interface Tank { x: number; z: number; r: number; h: number; full: Model; left: Model; lid: Piece; tall: RAPIER.Collider; low: RAPIER.Collider; at: number; gone: boolean }
export class FuelDepot extends Docks {
  private tanks: Tank[] = []; private calm: Herd[] = []; private roller: Piece; private rolling = 0; private cradleCol: RAPIER.Collider; private flame = new THREE.Group(); private tongue: THREE.Object3D[] = []; private out: Outline; private lick = 0; private burn = 0; private glow: LightHandle | null = null; private near: LightHandle | null = null; private bite = 0; private west = -1; private n = 0;
  constructor(g: Game, an: Anchor) {
    super(g, { id: an.id, name: 'Fuel Depot', pos: { x: -640, y: Y, z: 494 }, radius: 200, cost: 1, armed: false, fired: false, routeBreaker: false }); const C = g.physics.R.ColliderDesc, R = g.physics.R, w = g.physics.world, G = g.physics.groups(Layer.SETPIECE, Layer.VEHICLE | Layer.DEBRIS | Layer.SETPIECE);
    const tag = (c: RAPIER.Collider): RAPIER.Collider => { c.setFriction(0.3); c.setActiveEvents(R.ActiveEvents.COLLISION_EVENTS); c.setCollisionGroups(G); g.physics.tag(c, this.ref); return c; };
    for (const t of TANKS) { const k: Tank = { ...t, full: new Model(g, 'rw_tank', 110), left: new Model(g, 'rw_burst'), lid: new Piece(g, false, [{ d: C.cylinder(0.5, t.r) }], this.ref, 2400), tall: tag(w.createCollider(C.cylinder(t.h / 2, t.r).setTranslation(t.x, Y + t.h / 2, t.z))), low: tag(w.createCollider(C.cylinder(1.4, t.r + 0.4).setTranslation(t.x, Y + 1.4, t.z))), at: 0, gone: false }; for (const m of [k.full, k.left]) { m.root.position.set(t.x, Y, t.z); this.root.add(m.root); } k.lid.node.add(new Model(g, 'rw_lid').root); this.root.add(k.lid.node); this.tanks.push(k); }
    this.calm.push(new Herd(g, 'rw_tank', TANKS.map((t) => ({ x: t.x, y: Y, z: t.z }))), new Herd(g, 'rw_lid', TANKS.map((t) => ({ x: t.x, y: Y + t.h + 0.45, z: t.z })))); for (const h of this.calm) this.root.add(h.root);
    this.roller = new Piece(g, false, [{ d: C.cylinder(4.6, 2.3).setRotation({ x: Math.SQRT1_2, y: 0, z: 0, w: Math.SQRT1_2 }) }], this.ref, 5200); this.roller.node.add(new Model(g, 'rw_roller').root); this.root.add(this.roller.node); this.cradleCol = tag(w.createCollider(C.cuboid(2.2, 2.6, 4.6).setTranslation(ROLLER.x, Y + 2.6, ROLLER.z))); const cr = new Model(g, 'rw_cradle'); cr.root.position.set(ROLLER.x, Y, ROLLER.z); this.root.add(cr.root);
    // the flare out in the water: three tongues that never agree
    if (g.gfx?.scene) { for (const [h, r, col, p, dx] of [[9, 1.9, 0xff5a14, 0.55, 0], [6.4, 1.3, 0xff9a2c, 0.8, 0.7], [3.6, 0.8, 0xffe0a0, 1, 0.2]] as const) { const o = drawn(g, (b) => { b.cyl(0, 0, 0, r * 0.55, h * 0.22, withMat(Tube.sodium, { col, glow: p }), { seg: 7, r2: r, cap: false }); b.cyl(0, h * 0.22, 0, r, h * 0.36, withMat(Tube.sodium, { col, glow: p }), { seg: 7, r2: r * 0.72, cap: false }); b.cyl(dx * 0.3, h * 0.58, 0, r * 0.72, h * 0.42, withMat(Tube.sodium, { col, glow: p }), { seg: 7, r2: 0.05, cap: false }); }); o.position.x = dx * 0.6; this.tongue.push(o); this.flame.add(o); } this.flame.position.set(FLARE.x, FLARE.top - 0.6, FLARE.z); this.root.add(this.flame); }
    this.out = new Outline(g, g.gfx?.scene && g.assets.has('rw_g_tank') ? g.assets.mesh('rw_g_tank').geometry : null, TANKS.map((t) => placeAt(t.x, Y, t.z)), this.root); this.attach('rwdepot'); this.onRestore();
  }
  private split(on: boolean): void { for (const h of this.calm) h.on = !on; for (const t of this.tanks) { t.full.on = on && !t.gone; t.lid.node.visible = on; } }
  protected onRestore(): void { for (const t of this.tanks) { t.gone = false; t.full.on = false; t.left.on = false; t.tall.setEnabled(true); t.low.setEnabled(false); t.lid.enable(false); t.lid.set(t.x, Y + t.h + 0.45, t.z, qAxis(Qa, 0, 1, 0, 0)); t.lid.keep(); } this.split(false); this.roller.enable(false); this.roller.set(ROLLER.x, ROLLER.y, ROLLER.z, qAxis(Qa, 0, 1, 0, 0)); this.roller.keep(); this.roller.node.visible = true; this.cradleCol.setEnabled(true); this.rolling = this.lick = this.burn = this.n = 0; this.glow?.kill(); this.near?.kill(); this.glow = this.near = null; }
  protected onWarn(): void {
    const v = this.g.vehicles?.byId?.(this.by), p = this.toward ?? v?.pos ?? this.info.pos; let t = 0.05; const order = [...this.tanks].sort((a, c) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(c.x - p.x, c.z - p.z)); for (const k of order) { k.at = t; t += 0.5; } this.west = p.x > ROLLER.x + 30 ? 1 : -1; this.fx('sparks', at3(ROLLER.x, 6, 494), 2); this.g.fx?.shake(0.2, this.info.pos); this.say('crane_groan', this.info.pos, 0.7, 1.4);
  }
  protected onAction(): void { this.split(true); this.fx('fire', at3(-650, 5.6, 494), 2, 2); }
  private bang(t: Tank): void {
    t.gone = true; t.full.on = false; t.left.on = true; t.tall.setEnabled(false); t.low.setEnabled(true); this.blast(t.x, Y + 5, t.z, 17, 17); const r = this.g.rng; t.lid.enable(true); t.lid.body.setLinvel(at3(r.range(-7, 7), r.range(21, 27), r.range(-9, 5)), true); t.lid.body.setAngvel(at3(r.range(-3, 3), r.range(-1, 1), r.range(-3, 3)), true);
  }
  private blast(x: number, y: number, z: number, radius: number, power: number): void { const g = this.g, p = { x, y, z }; if (g.harm?.blast) g.harm.blast(p, radius, power, this.by, { kind: 'setpiece', size: 'XL' }); else g.physics.explode(p, radius, power, this.by); this.fx('explosion', p, 2.2, 1.6); this.fx('shockwave', at3(x, Y + 0.3, z), 1.8, 1.6); this.fx('fire', p, 2.2, 2); this.fx('metal', p, 1.6); g.gfx?.light?.(p, 0xff9a40, 9, 48, 0.7); g.fx?.shake(0.8, p); this.say('explosion', p, 1, 0.85); g.haptics?.pulse(0.9, 110); }
  protected move(dt: number): void {
    this.clock += dt; if (this.phase === 'idle' || this.phase === 'warning') return;
    if (this.phase === 'action') { let left = 0; for (const t of this.tanks) { if (!t.gone && this.t >= t.at) this.bang(t); if (!t.gone) left++; } if (!this.rolling && this.t > 1.05) this.away(); if (!left) { this.burn = 26; this.land({ x: -622, y: Y, z: 524 }, 3); } }
    if (this.burn > 0) { this.burn -= dt; if ((this.lick -= dt) <= 0) { this.lick = 0.11; const t = this.tanks[this.n++ % 4], r = this.g.rng; if (Math.hypot(this.cam.x - t.x, this.cam.z - t.z) < 190) { this.fx('fire', at3(t.x + r.range(-5, 5), Y + 2.4, t.z + r.range(-5, 5)), 1.1, 1.8); if (this.n % 3 === 0) this.fx('smoke', at3(t.x, Y + 8, t.z), 1.4, 2.4); } } if (!this.glow?.alive) this.glow = this.g.gfx?.light?.(v3(-622, 9, 524), 0xff7a28, 4, 60) ?? null; if (this.glow) this.glow.intensity = (3 + Math.sin(this.clock * 23) * 0.5 + Math.sin(this.clock * 9.7) * 0.6) * clamp01(this.burn / 6); if (this.burn <= 0) { this.glow?.kill(); this.glow = null; } }
    this.roll(dt);
  }
  /** The fifth tank leaves its cradle. */
  private away(): void { this.rolling = 9; this.cradleCol.setEnabled(false); this.roller.enable(true); const s = this.west; this.roller.body.setLinvel(at3(s * 17, 3, 0), true); this.roller.body.setAngvel(at3(0, 0, (-s * 17) / 2.3), true); this.fx('explosion', at3(ROLLER.x - s * 3, Y + 1, ROLLER.z), 1.2, 1); this.say('crash_med', this.roller.p, 1, 0.7); }
  private roll(dt: number): void {
    if (this.rolling <= 0 || !this.roller.live) return; this.rolling -= dt; const b = this.roller.body, p = this.roller.p; b.linvel(Vb); const sp = Math.hypot(Vb.x, Vb.z); if (p.y < Y + 3.2 && sp < 17 && this.rolling > 3.5) { Vb.x += this.west * 14 * dt; b.setLinvel(Vb, true); } // it goes gently downhill, as far as anybody can prove
    // keep the axle level so that it rolls and does not spin like a coin
    rotate(Va, this.roller.q, at3(0, 0, 1)); b.angvel(Vc); const flat = Math.hypot(Va.x, Va.z) || 1, spin = Vc.x * Va.x + Vc.y * Va.y + Vc.z * Va.z, ax = Va.x / flat, az = Va.z / flat; Vc.x += (Va.x * spin + Va.y * az * 8 - Vc.x) * 0.2; Vc.z += (Va.z * spin - Va.y * ax * 8 - Vc.z) * 0.2; Vc.y *= 0.92; b.setAngvel(Vc, true);
    if (!this.near?.alive) this.near = this.g.gfx?.light?.({ ...p }, 0xff8a30, 4, 30) ?? null; if (this.near) { this.near.pos.x = p.x; this.near.pos.y = p.y + 1.5; this.near.pos.z = p.z; }
    if ((this.bite -= dt) <= 0) { this.bite = 0.06; this.fx('fire', at3(p.x + this.g.rng.range(-1, 1), p.y + 1.6, p.z + this.g.rng.range(-3.5, 3.5)), 0.9, 1.2); if (sp > 3) this.g.props?.smashInRadius(at3(p.x + this.west * 1.5, Y + 0.8, p.z - 2.4), 3, 17, this.by), this.g.props?.smashInRadius(at3(p.x + this.west * 1.5, Y + 0.8, p.z + 2.4), 3, 17, this.by); }
    if (sp > 4) for (const v of this.g.vehicles?.list ?? []) if (Math.abs(v.pos.x - p.x) < 2.3 + v.def.half.z && Math.abs(v.pos.z - p.z) < 4.8 + v.def.half.x && v.pos.y < p.y + 2.4) this.squash(v, Math.sign(v.pos.x - p.x) || this.west, (v.pos.z - p.z) * 0.5, 7, 3);
    if (this.rolling <= 0 || (this.rolling < 6.5 && sp < 1.6)) { this.rolling = 0; this.near?.kill(); this.near = null; this.roller.enable(false); this.roller.node.visible = false; this.blast(p.x, p.y, p.z, 15, 17); }
  }
  override struck(v: Vehicle, speed: number): void { this.rammed(v, speed, 19); }
  override boom(pos: V3, radius: number, power: number, by: ActorId): void { if (power < 9 || pos.y > 16) return; for (const t of this.tanks) if (Math.hypot(pos.x - t.x, pos.z - t.z) < t.r + radius * 0.5) { this.trigger(by); return; } if (Math.hypot(pos.x - ROLLER.x, pos.z - ROLLER.z) < radius * 0.75 + 2) this.trigger(by); }
  override after(): void { for (const t of this.tanks) t.lid.read(); this.roller.read(); super.after(); }
  draw(alpha: number): void {
    for (const t of this.tanks) { t.full.pick(t.x, t.z); t.left.pick(t.x, t.z); t.lid.draw(alpha); } for (const h of this.calm) h.pick(); this.roller.draw(alpha); this.out.draw(this.info.armed || this.phase === 'warning'); const T = this.g.time?.real ?? 0;
    this.tongue.forEach((o, i) => { const k = 1 + 0.16 * Math.sin(T * (7 + i * 3.1) + i) + 0.1 * Math.sin(T * (17 + i * 5)); o.scale.set(2 - k, k, 2 - k); o.rotation.set(0.1 * Math.sin(T * 3.3 + i), T * (0.7 + i * 0.4), 0.16 + 0.1 * Math.sin(T * 2.7 + i * 2)); });
  }
  /** For tests. */ get state(): { gone: number; roller: V3; rolling: number } { return { gone: this.tanks.filter((t) => t.gone).length, roller: this.roller.p, rolling: this.rolling }; }
}

MAKERS.rwbridge = (a) => (g) => new LiftingBridge(g, a);
MAKERS.rwgantry = (a) => (g) => new GantryCrane(g, a);
MAKERS.rwdepot = (a) => (g) => new FuelDepot(g, a);
