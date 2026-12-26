/**
 * REDROCK set pieces. Importing this file adds the makers for anchors called
 *   watertower   two legs give way, the tank comes down on the forecourt and eighty tonnes of water wash the place clean
 *   chimney      goes over along the quarry road and snaps on the way
 *   trestle      ROUTE BREAKER: the bridge and its ore train land on Canyon Road. The road is shut; two decks become a ramp over the wreck
 *
 * All of them are scripted falls (kinematic, so they land the same way every time) with real colliders once they are down.
 * Local space of a piece: x to the right of its heading, y up, s along the heading; the origin is the foot of the anchor.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type RAPIER from '@dimforge/rapier3d-compat';
import type { ColliderRef, Game } from '../../core/contracts';
import { Layer } from '../../core/contracts';
import type { ActorId, Q4, V3, Vehicle } from '../../core/types';
import { clamp01, headingFwd, quatFromHeading, rotate, slerp, smooth, v3 } from '../../core/math';
import { Kind } from '../../render/kinds';
import { MAKERS, SetPiece, WARN, type Anchor } from '../setpieces';

const quat = (): Q4 => ({ x: 0, y: 0, z: 0, w: 1 }), mul = (o: Q4, a: Q4, b: Q4): Q4 => { const x = a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y, y = a.w * b.y - a.x * b.z + a.y * b.w + a.z * b.x, z = a.w * b.z + a.x * b.y - a.y * b.x + a.z * b.w, w = a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z; o.x = x; o.y = y; o.z = z; o.w = w; return o; };
const rot = (ax: 'x' | 'y' | 'z', a: number): Q4 => { const s = Math.sin(a / 2); return { x: ax === 'x' ? s : 0, y: ax === 'y' ? s : 0, z: ax === 'z' ? s : 0, w: Math.cos(a / 2) }; }, chain = (...q: Q4[]): Q4 => q.reduce((a, b) => mul(quat(), a, b), quat());
const TV = new THREE.Vector3(), TQ = new THREE.Quaternion(), ONE = new THREE.Vector3(1, 1, 1), Qa = quat(), A = v3(), B = v3(), C = v3(), ME: ActorId = 1, PI = Math.PI;
const M4 = (x: number, y: number, z: number, q: Q4 = quat(), sx = 1, sy = 1, sz = 1): THREE.Matrix4 => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion(q.x, q.y, q.z, q.w), new THREE.Vector3(sx, sy, sz));

/** Pack mesh at fixed places inside its parent. Returns null without a renderer. With a simple version in the pack, that one is drawn from 110 m on, in the shadow map and in the wet road. */
function bits(g: Game, name: string, at: THREE.Matrix4[], cast = true): THREE.InstancedMesh | null {
  if (!g.gfx?.scene || !g.assets.has(name) || !at.length) return null; const src = g.assets.mesh(name).geometry, low = g.assets.has(name + '_lo') ? g.assets.mesh(name + '_lo').geometry : null; let geo = new THREE.BufferGeometry(); if (low) geo = mergeGeometries([src, low])!; else { for (const k of Object.keys(src.attributes)) geo.setAttribute(k, src.attributes[k]); geo.setIndex(src.index); }
  const m = new THREE.InstancedMesh(geo, g.gfx.material('prop', { see: true }), at.length); at.forEach((q, i) => m.setMatrixAt(i, q)); m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(at.length * 3).fill(1), 3); m.computeBoundingSphere(); m.name = name; if (cast) { g.gfx.castShadow(m); g.gfx.reflect(m); }
  if (low) { const n = src.index!.count, c = new THREE.Vector3(), eye = g.gfx.camera; m.onBeforeRender = (_r, _s, cam, q) => { const s = m.boundingSphere!, near = cam === eye && c.copy(s.center).applyMatrix4(m.matrixWorld).distanceTo(eye.position) - s.radius < 110; q.setDrawRange(near ? 0 : n, near ? n : low.index!.count); }; } return m;
}
/** Pink tubes that say "you can set this off". One draw call, brightness through iFx.x. */
function outline(g: Game, lines: [V3, V3][], w: number, rgb: readonly [number, number, number] = [255, 46, 154], glow = 235): THREE.InstancedMesh | null {
  if (!g.gfx?.scene) return null; const box = new THREE.BoxGeometry(1, 1, 1), n = box.attributes.position.count, col = new Uint8Array(n * 4), mt = new Uint8Array(n * 4), c2 = new Uint8Array(n * 4); for (let i = 0; i < n; i++) { col.set([rgb[0], rgb[1], rgb[2], 255], i * 4); mt.set([Kind.GLOW, 0, glow, 0], i * 4); }
  box.setAttribute('aCol', new THREE.BufferAttribute(col, 4, true)); box.setAttribute('aMat', new THREE.BufferAttribute(mt, 4, false)); box.setAttribute('aCol2', new THREE.BufferAttribute(c2, 4, false)); box.setAttribute('iFx', new THREE.InstancedBufferAttribute(new Float32Array(lines.length * 4), 4));
  const m = new THREE.InstancedMesh(box, g.gfx.material('prop', { ifx: true }), lines.length), d = new THREE.Vector3(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0); lines.forEach(([a, b], i) => { d.set(b.x - a.x, b.y - a.y, b.z - a.z); const l = d.length() || 1; q.setFromUnitVectors(up, d.divideScalar(l)); m.setMatrixAt(i, new THREE.Matrix4().compose(new THREE.Vector3((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2), q, new THREE.Vector3(w, l + w, w))); });
  m.computeBoundingSphere(); m.visible = false; return m;
}

/** One moving piece: picture, pose in this step and the last one, and a box that crushes while it falls and is solid afterwards. */
class Mover {
  readonly p = v3(); readonly q = quat(); readonly pp = v3(); readonly pq = quat(); readonly group = new THREE.Group(); readonly body: RAPIER.RigidBody; readonly col: RAPIER.Collider; down = false; falling = false;
  constructor(readonly g: Game, readonly half: V3, readonly mid: V3, ref: ColliderRef, shape?: RAPIER.ColliderDesc) {
    const R = g.physics.R, w = g.physics.world; this.body = w.createRigidBody(R.RigidBodyDesc.kinematicPositionBased().setEnabled(false)); this.col = w.createCollider((shape ?? R.ColliderDesc.cuboid(half.x, half.y, half.z)).setTranslation(mid.x, mid.y, mid.z).setFriction(.6).setRestitution(.08).setActiveEvents(R.ActiveEvents.COLLISION_EVENTS).setCollisionGroups(g.physics.groups(Layer.SETPIECE, Layer.VEHICLE | Layer.DEBRIS)), this.body); g.physics.tag(this.col, ref); this.group.matrixAutoUpdate = false;
  }
  add(m: THREE.InstancedMesh | null): this { if (m) this.group.add(m); return this; }
  keep(): void { Object.assign(this.pp, this.p); Object.assign(this.pq, this.q); }
  /** Solid from here on. */
  settle(): void { if (this.down) return; this.down = true; this.falling = false; this.body.setEnabled(true); this.body.setTranslation(this.p, true); this.body.setRotation(this.q, true); }
  clear(): void { this.down = this.falling = false; this.body.setEnabled(false); }
  draw(a: number): void { if (!this.group.visible) return; slerp(Qa, this.pq, this.q, a); TV.set(this.pp.x + (this.p.x - this.pp.x) * a, this.pp.y + (this.p.y - this.pp.y) * a, this.pp.z + (this.p.z - this.pp.z) * a); TQ.set(Qa.x, Qa.y, Qa.z, Qa.w); this.group.matrix.compose(TV, TQ, ONE); this.group.matrixWorldNeedsUpdate = true; }
}

/** What the three have in common: frame, colliders of the standing thing, outline, crushing, being knocked over. */
abstract class Falling extends SetPiece {
  protected F = quat(); protected D = v3(); protected X = v3(); protected movers: Mover[] = []; protected root = new THREE.Group(); protected standing: RAPIER.Collider[] = []; protected idle: THREE.Object3D[] = []; private glow: THREE.InstancedMesh | null = null; private lit = 0; private hits = new Map<ActorId, number>(); protected clock = 0; private pending = -1; protected tough = 24;
  constructor(g: Game, protected a: Anchor, name: string, o: { cost?: 1 | 3; radius?: number; breaker?: boolean; at?: number } = {}) {
    super(g, { id: a.id, name: a.name ?? name, pos: v3(), radius: a.radius ?? o.radius ?? 170, cost: a.cost ?? o.cost ?? 1, armed: false, fired: false, routeBreaker: a.routeBreaker ?? o.breaker ?? false }); quatFromHeading(this.F, a.heading); headingFwd(this.D, a.heading); this.X.x = -this.D.z; this.X.z = this.D.x; this.toWorld(0, 0, o.at ?? 0, this.info.pos);
  }
  protected toWorld(x: number, y: number, s: number, o: V3 = v3()): V3 { const p = this.a.pos; o.x = p.x + this.X.x * x + this.D.x * s; o.y = p.y + y; o.z = p.z + this.X.z * x + this.D.z * s; return o; }
  /** Height of the ground at a local spot, relative to the foot. */
  protected ground(x: number, s: number): number { const p = this.toWorld(x, 0, s, C); return (this.g.world?.groundY?.(p.x, p.z) ?? this.a.pos.y) - this.a.pos.y; }
  /** Set a mover from local position and local rotation (z of the part's own space points against the heading). */
  protected put(m: Mover, x: number, y: number, s: number, q: Q4): void { m.keep(); this.toWorld(x, y, s, m.p); mul(m.q, this.F, q); }
  /** Solid box of the standing thing. */
  protected block(x: number, y: number, s: number, hx: number, hy: number, hs: number): void { const R = this.g.physics.R, p = this.toWorld(x, y, s), c = this.g.physics.world.createCollider(R.ColliderDesc.cuboid(hx, hy, hs).setTranslation(p.x, p.y, p.z).setRotation(this.F).setFriction(.4).setActiveEvents(R.ActiveEvents.COLLISION_EVENTS).setCollisionGroups(this.g.physics.groups(Layer.SETPIECE, Layer.VEHICLE | Layer.DEBRIS))); this.g.physics.tag(c, this.ref); this.standing.push(c); }
  protected fixed(name: string, at: THREE.Matrix4[], idle = true): void { const M = M4(this.a.pos.x, this.a.pos.y, this.a.pos.z, this.F), m = bits(this.g, name, at.map((q) => M.clone().multiply(q))); if (!m) return; this.root.add(m); if (idle) this.idle.push(m); }
  /** Bulbs that burn while the thing stands (idle) or for good. */
  protected bulbs(at: V3[], idle = true, size = .34): void { const m = outline(this.g, at.map((p) => [p, { x: p.x, y: p.y + .01, z: p.z }] as [V3, V3]), size, [255, 196, 120], 190); if (!m) return; const f = m.geometry.getAttribute('iFx') as THREE.InstancedBufferAttribute; for (let i = 0; i < f.count; i++) f.setX(i, 1); m.visible = true; this.root.add(m); if (idle) this.idle.push(m); this.g.gfx?.reflect(m); }
  protected finishBuild(lines: [V3, V3][], w = .22): void { this.glow = outline(this.g, lines, w); if (this.glow) this.root.add(this.glow); for (const m of this.movers) this.root.add(m.group); this.root.name = 'piece:' + this.info.id; this.g.gfx?.scene?.add(this.root); this.onRestore(); }
  protected show(fired: boolean): void { for (const o of this.idle) o.visible = !fired; for (const m of this.movers) m.group.visible = fired; for (const c of this.standing) c.setEnabled(!fired); }
  protected say(n: string, p: V3, vol = 1): void { this.g.audio?.play(n, { pos: p, vol }); }
  protected fx(kind: Parameters<Game['fx']['burst']>[0], p: V3, o: Parameters<Game['fx']['burst']>[2] = {}): void { this.g.fx?.burst(kind, p, o); }
  protected abstract home(): void;
  protected onRestore(): void { for (const m of this.movers) m.clear(); this.hits.clear(); this.home(); for (const m of this.movers) m.keep(); this.show(false); this.tidy(); }
  protected tidy(): void {}
  /** Vehicles under falling parts: flat, wrecked and pushed out sideways. */
  protected crush(): void {
    const V = this.g.vehicles; if (!V) return; for (const v of V.list) {
      const last = this.hits.get(v.id) ?? -9; if (this.clock - last < .16) continue;
      for (const m of this.movers) {
        if (!m.falling) continue; const r = m.half.x + m.half.y + m.half.z + 5; A.x = v.pos.x - m.p.x; A.y = v.pos.y + v.def.half.y - m.p.y; A.z = v.pos.z - m.p.z; if (A.x * A.x + A.y * A.y + A.z * A.z > (r + 14) ** 2) continue;
        Qa.x = -m.q.x; Qa.y = -m.q.y; Qa.z = -m.q.z; Qa.w = m.q.w; rotate(B, Qa, A); const e = v.def.half.z * .8 * v.mods.scale; if (Math.abs(B.x - m.mid.x) > m.half.x + e || Math.abs(B.y - m.mid.y) > m.half.y + e || Math.abs(B.z - m.mid.z) > m.half.z + e) continue;
        this.hits.set(v.id, this.clock); const kind = v.id === this.by ? .55 : 1; if (this.clock - last > 2) { this.flatten(v, kind); }
        const dx = v.pos.x - (m.p.x + 0), dz = v.pos.z - m.p.z, l = Math.hypot(dx, dz) || 1, kg = v.def.handling.mass * v.mods.mass; this.g.vehicles.kick(v, { x: (dx / l) * 7 * kg, y: 2.2 * kg, z: (dz / l) * 7 * kg }, { x: v.pos.x, y: v.pos.y + .8, z: v.pos.z }); break;
      }
    }
  }
  protected flatten(v: Vehicle, k = 1): void { const at = { x: v.pos.x, y: v.pos.y + v.def.half.y * 1.8, z: v.pos.z }; this.g.vehicles.damage(v, at, { x: 0, y: -1, z: 0 }, 3 * k); if (!v.wrecked && (k === 1 || v.kind !== 'player')) this.g.vehicles.wreck(v, this.by, 'setpiece', 3); this.fx('glass', at, { power: 1.4 }); this.fx('sparks', at, { power: 1.4 }); }
  protected smashAlong(m: Mover, r: number): void { this.g.props?.smashInRadius(m.p, r, 19, this.by); }
  protected quake(p: V3, k: number): void { this.g.fx?.shake(k, p); this.g.haptics?.pulse(Math.min(1, k), 160); }

  override struck(v: Vehicle, speed: number, _at: V3): void { if (this.info.fired) return; const eff = speed * Math.sqrt((v.def.handling.mass * v.mods.mass) / 1400) * Math.max(1, v.mods.ram); if (eff >= this.tough) this.pending = v.kind !== 'player' && v.instigator && v.instigatorUntil > this.g.time.now ? v.instigator : v.id; }
  /** Local x, s of the places where a blast hurts. */ protected feet: readonly (readonly [number, number])[] = [[0, 0]];
  override boom(pos: V3, radius: number, power: number, by: ActorId): void { let d = 1e9; for (const [x, s] of this.feet) { this.toWorld(x, 0, s, C); d = Math.min(d, Math.hypot(pos.x - C.x, pos.z - C.z)); } if (d < radius * .9 + 3 && power >= 9 && pos.y < this.a.pos.y + 12) this.pending = by; }
  override after(): void { if (this.pending >= 0) { const by = this.pending; this.pending = -1; this.g.setpieces.fire(this.info.id, by); } }
  draw(alpha: number): void {
    const m = this.glow; if (m) { const to = this.info.armed || this.phase === 'warning' ? 1 : 0; this.lit += (to - this.lit) * .12; m.visible = this.lit > .02 && (this.phase === 'idle' || this.phase === 'warning'); if (m.visible) { const k = this.lit * (.55 + .45 * Math.sin((this.g.time?.real ?? 0) * 9)), f = m.geometry.getAttribute('iFx') as THREE.InstancedBufferAttribute; for (let i = 0; i < f.count; i++) f.setX(i, k); f.needsUpdate = true; } }
    if (this.phase !== 'idle') for (const q of this.movers) q.draw(alpha);
  }
}

// ------------------------------------------------------------------ the water tower
const LEG = 13, FOOT = 4.8;
export const FLOOD = { reach: 44, seconds: 3.1, high: 4.4 } as const;
class WaterTower extends Falling {
  private tower: Mover; private tank: Mover; private wave: THREE.InstancedMesh | null; private pool: THREE.InstancedMesh | null; private ang = 0; private rate = 0; private r = 0; private wet = -1; private washed = new Set<ActorId>(); private hub = v3(); private drip = 0; private roll = 0;
  constructor(g: Game, a: Anchor) {
    super(g, a, 'Water Tower', { radius: 150, at: 16 }); this.tough = 13; const R = g.physics.R;
    this.tower = new Mover(g, v3(4.4, LEG / 2, 1.2), v3(0, LEG / 2, 0), this.ref); this.tank = new Mover(g, v3(4.6, 4.2, 4.6), v3(0, 4.0, 0), this.ref, R.ColliderDesc.cylinder(3.6, 4.7)); this.movers = [this.tower, this.tank];
    const legs: THREE.Matrix4[] = [], braces: THREE.Matrix4[] = []; for (let i = 0; i < 4; i++) { const h = i * PI / 2 + PI / 4, r = FOOT * Math.SQRT2; legs.push(M4(Math.cos(h) * r, 0, -Math.sin(h) * r, rot('y', h))); const k = i * PI / 2; braces.push(M4(Math.sin(k) * FOOT, 0, Math.cos(k) * FOOT, rot('y', k))); }
    this.fixed('rr_leg', legs); this.fixed('rr_brace', braces); this.fixed('rr_riser', [M4(0, 0, 0)]); this.fixed('rr_tank', [M4(0, LEG, 0)]);
    // the same steel once more, inside the part that goes over (its origin is the hinge line between the two front feet)
    const back = M4(0, 0, FOOT); this.tower.add(bits(g, 'rr_leg', legs.map((q) => back.clone().multiply(q)))).add(bits(g, 'rr_brace', braces.map((q) => back.clone().multiply(q)))); this.tank.add(bits(g, 'rr_tank', [M4(0, 0, 0)]));
    for (const x of [-FOOT, FOOT]) for (const s of [-FOOT, FOOT]) this.block(x, 2.2, s, .7, 2.2, .7);
    this.wave = bits(g, 'rr_wave', [M4(0, 0, 0)], false); this.pool = bits(g, 'rr_pool', [M4(0, 0, 0)], false); for (const m of [this.wave, this.pool]) if (m) { m.frustumCulled = false; m.visible = false; this.root.add(m); }
    { const p: V3[] = []; for (let i = 0; i < 14; i++) p.push(this.toWorld(Math.cos(i * PI / 7) * 6, LEG - .4, Math.sin(i * PI / 7) * 6)); this.bulbs(p); }
    const T = (x: number, y: number, s: number) => this.toWorld(x, y, s), L: [V3, V3][] = [], k = 3.25; for (const [x, s] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) L.push([T(x * (FOOT + .4), .4, s * (FOOT + .4)), T(x * (k + .5), LEG, s * (k + .5))]); for (let i = 0; i < 12; i++) { const p = (j: number) => T(Math.cos(j * PI / 6) * 5.6, LEG - .3, Math.sin(j * PI / 6) * 5.6); L.push([p(i), p(i + 1)]); } this.finishBuild(L);
  }
  /** Pose of the falling frame for the current angle: a hinge at the front feet. */
  private rig(): void { const c = Math.cos(this.ang), s = Math.sin(this.ang), q = rot('x', -this.ang), y0 = this.ground(0, FOOT); this.put(this.tower, 0, y0 * Math.min(1, this.ang), FOOT, q); if (this.wet < 0) this.put(this.tank, 0, y0 * Math.min(1, this.ang) - FOOT * -s * 1 + LEG * c, FOOT - FOOT * c + LEG * s, q); }
  protected home(): void { this.ang = this.rate = 0; this.wet = -1; this.r = 0; this.roll = 0; this.rig(); this.washed.clear(); }
  protected override tidy(): void { if (this.wave) this.wave.visible = false; if (this.pool) this.pool.visible = false; }
  protected onWarn(): void { this.show(true); this.rig(); for (const m of this.movers) m.keep(); this.say('crane_groan', this.toWorld(0, 8, 0), .9); this.fx('sparks', this.toWorld(FOOT, 5, FOOT), { power: 1.2 }); this.fx('sparks', this.toWorld(-FOOT, 5, FOOT), { power: 1.2 }); this.fx('water', this.toWorld(0, LEG, 5), { power: 1.4 }); this.quake(this.info.pos, .2); }
  protected onAction(): void { this.rate = .5; this.tower.falling = this.tank.falling = true; this.say('cable_snap', this.toWorld(0, 6, FOOT), 1); this.fx('metal', this.toWorld(0, 4, FOOT), { power: 1.6 }); }
  protected move(dt: number): void {
    this.clock += dt; if (this.phase === 'idle') return;
    if (this.phase === 'warning') { this.ang = .07 * (this.t / WARN) ** 2 + Math.sin(this.t * 48) * .004; this.rig(); return; }
    if (this.phase === 'action') {
      this.rate += 2.5 * Math.sin(this.ang + .12) * dt; this.ang = Math.min(PI / 2, this.ang + this.rate * dt); this.rig(); this.crush(); if ((this.drip -= dt) < 0) { this.drip = .07; this.fx('water', this.tank.p, { power: 1, vel: { x: this.D.x * 4, y: 2, z: this.D.z * 4 } }); }
      if (this.ang >= PI / 2) this.burst(); return;
    }
    // down: the empty tank rolls a little, the water goes everywhere
    this.tower.keep(); this.roll = Math.min(1, this.roll + dt * .8); const e = 1 - (1 - this.roll) ** 3; this.put(this.tank, e * 4.5, this.ground(0, 18) + 4.9 + .15 * Math.abs(Math.sin(this.t * 9)) * Math.exp(-this.t * 4), LEG + FOOT + e * 1.5, chain(rot('y', -e * .22), rot('x', -PI / 2), rot('y', e * .95))); if (this.roll >= 1 && !this.tank.down) this.tank.settle(); if (this.wet >= 0) this.flood(dt);
  }
  private burst(): void {
    this.toWorld(0, 0, LEG + FOOT + 5, this.hub); this.hub.y = this.g.world?.groundY?.(this.hub.x, this.hub.z) ?? this.a.pos.y; this.wet = 0; this.r = 3; this.tower.settle(); this.tank.falling = false; this.smashAlong(this.tank, 9); const p = { x: this.hub.x, y: this.hub.y + 1, z: this.hub.z };
    this.fx('splash', p, { power: 3, size: 2.4, count: 90 }); this.fx('water', p, { power: 3, size: 2 }); this.fx('metal', p, { power: 2 }); this.say('splash', p, 1); this.say('crash_big', p, 1); this.quake(p, .8); this.land(p, 2.6);
  }
  /** Height and radius of the crest now; tests read it too. */
  get front(): { r: number; h: number } { const k = clamp01(this.wet / FLOOD.seconds); return { r: this.r, h: this.wet < 0 ? 0 : FLOOD.high * (1 - k) ** 1.2 }; }
  private flood(dt: number): void {
    this.wet += dt; const k = clamp01(this.wet / FLOOD.seconds), was = this.r; this.r = 3 + (FLOOD.reach - 3) * (1 - (1 - k) ** 1.9); const h = FLOOD.high * (1 - k) ** 1.2, speed = (this.r - was) / dt;
    if (k < 1) {
      for (const v of this.g.vehicles?.list ?? []) {
        const dx = v.pos.x - this.hub.x, dz = v.pos.z - this.hub.z, d = Math.hypot(dx, dz) || 1; if (d > this.r + 2.5 || d < this.r - 6 || v.pos.y > this.hub.y + 1.5 + h) continue; const fresh = !this.washed.has(v.id), kg = v.def.handling.mass * v.mods.mass, push = Math.min(24, speed * .95 + 5) * (v.heavy ? .7 : 1), out = (v.vel.x * dx + v.vel.z * dz) / d; if (!fresh && out > push * .7) continue;
        this.washed.add(v.id); if (fresh) { this.fx('splash', v.pos, { power: 1.6 }); this.g.vehicles.credit(v, this.by); if (v.kind !== 'player' && h > 1) { this.g.vehicles.damage(v, { x: v.pos.x - dx / d * 2, y: v.pos.y + .7, z: v.pos.z - dz / d * 2 }, { x: dx / d, y: 0, z: dz / d }, 1.6); if (!v.wrecked) this.g.vehicles.wreck(v, this.by, 'setpiece', 2); } }
        const gain = Math.max(0, push - out) * (fresh ? .85 : .25), me = v.kind === 'player' ? .5 : 1; this.g.vehicles.kick(v, { x: dx / d * gain * kg * me, y: (fresh ? 1.2 + h * .8 : .2) * kg * me, z: dz / d * gain * kg * me }, { x: v.pos.x - dx / d * .3, y: v.pos.y + .25, z: v.pos.z - dz / d * .3 });
      }
      if ((this.drip -= dt) < 0) { this.drip = .09; const n = 7; for (let i = 0; i < n; i++) { const t = (i / n) * PI * 2 + this.wet * 2.3, x = this.hub.x + Math.cos(t) * this.r, z = this.hub.z + Math.sin(t) * this.r, p = { x, y: (this.g.world?.groundY?.(x, z) ?? this.hub.y) + .4, z }; if (h > .5) { this.g.props?.smashInRadius(p, 3.2 + h * .4, 7 + h * 2, this.by); if (i % 2) this.fx('splash', p, { power: .5 + h * .3, vel: { x: Math.cos(t) * speed * .5, y: 2, z: Math.sin(t) * speed * .5 } }); } } }
    }
    if (this.wave) { this.wave.visible = k < .8; this.wave.setMatrixAt(0, M4(this.hub.x, this.hub.y - .1, this.hub.z, quat(), this.r, Math.max(.05, h), this.r)); this.wave.instanceMatrix.needsUpdate = true; }
    if (this.pool) { this.pool.visible = true; const q = Math.min(this.r, 30) * (this.wet > 14 ? Math.max(.35, 1 - (this.wet - 14) * .03) : 1); this.pool.setMatrixAt(0, M4(this.hub.x, this.hub.y + .06, this.hub.z, quat(), q, 1, q)); this.pool.instanceMatrix.needsUpdate = true; }
  }
}

// ------------------------------------------------------------------ the chimney
const SEC = 14, RAD = [3.1, 2.65, 2.25, 1.9];
class Chimney extends Falling {
  private seg: Mover[]; private ang = 0; private rate = 0; private snap = 0; private puff = 0; private rub: THREE.Object3D | null = null;
  constructor(g: Game, a: Anchor) {
    super(g, a, 'Quarry Chimney', { radius: 170, at: 24 }); this.tough = 25; const names = ['rr_stack_a', 'rr_stack_b', 'rr_stack_c'];
    this.seg = names.map((n, i) => { const r = (RAD[i] + RAD[i + 1]) / 2, m = new Mover(g, v3(r, SEC / 2, r), v3(0, SEC / 2, 0), this.ref, g.physics.R.ColliderDesc.cylinder(SEC / 2 - .1, r)); m.add(bits(g, n, [M4(0, 0, 0)])); return m; }); this.movers = this.seg; names.forEach((n, i) => this.fixed(n, [M4(0, i * SEC, 0)])); this.fixed('rr_rubble', [M4(0, 0, 0)], false); this.rub = this.root.getObjectByName('rr_rubble') ?? null; this.block(0, 5, 0, 3, 5, 3);
    const T = (x: number, y: number, s: number) => this.toWorld(x, y, s), L: [V3, V3][] = []; for (const [x, s] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) L.push([T(x * 3.35, .3, s * 3.35), T(x * 2.1, SEC * 3, s * 2.1)]); for (const y of [.4, SEC, SEC * 2, SEC * 3]) for (let i = 0; i < 8; i++) { const r = 3.4 - y / 42 * 1.25, p = (j: number) => T(Math.cos(j * PI / 4) * r, y, Math.sin(j * PI / 4) * r); L.push([p(i), p(i + 1)]); } this.finishBuild(L);
  }
  /** Lower part turns about its foot; above the snap the rest lags behind, then everything lies in a line. */
  private rig(): void {
    const a = this.ang, end = smooth(1.15, PI / 2, a), g = (s: number) => this.ground(0, s) * smooth(.9, 1.5, a); const pose = (i: number, x0: number, y0: number, s0: number, t: number, yaw: number): [number, number, number] => { this.put(this.seg[i], x0, y0, s0, chain(rot('y', yaw), rot('x', -t))); return [x0 - Math.sin(yaw) * SEC * Math.sin(t), y0 + SEC * Math.cos(t), s0 + Math.cos(yaw) * SEC * Math.sin(t)]; };
    const lie = (i: number, s: number) => g(s) + (RAD[i] * .55) * end; let p = pose(0, 0, lie(0, 7) * end, 1.2 * end, a, .03 * end); const t1 = Math.max(0, a - .10 * this.snap * (1 - end)); p[1] = Math.max(p[1], lie(1, 21)); p = pose(1, p[0] + .7 * end, p[1] - (p[1] - lie(1, 21)) * end, p[2] + 1.4 * end, t1, -.07 * end); const t2 = Math.max(0, a - .42 * this.snap * (1 - end)); p[1] = Math.max(p[1], lie(2, 36)); pose(2, p[0] - .9 * end, p[1] - (p[1] - lie(2, 36)) * end, p[2] + 2.2 * end, t2, .16 * end);
  }
  protected home(): void { this.ang = this.rate = this.snap = 0; this.rig(); }
  protected override tidy(): void { if (this.rub) this.rub.visible = false; }
  protected onWarn(): void { this.show(true); this.rig(); for (const m of this.movers) m.keep(); const p = this.toWorld(0, 1, 2); this.fx('dust', p, { power: 2.4, size: 1.8, color: 0xb0866c }); this.fx('chunks', p, { power: 1.8, color: 0x8a4a3c }); this.say('explosion', p, .7); this.quake(p, .35); }
  protected onAction(): void { this.rate = .22; this.ang = .04; for (const m of this.seg) m.falling = true; this.say('crane_groan', this.toWorld(0, 18, 0), 1); }
  protected move(dt: number): void {
    this.clock += dt; if (this.phase === 'idle') return; if (this.phase === 'warning') { this.ang = .04 * (this.t / WARN); this.rig(); return; }
    if (this.phase === 'action') {
      this.rate += 1.35 * Math.sin(this.ang + .03) * dt; this.ang = Math.min(PI / 2, this.ang + this.rate * dt); if (this.ang > .5 && !this.snap) { this.snap = .01; this.say('collapse', this.toWorld(0, 26, 10), .8); this.fx('chunks', this.toWorld(0, 24, 14), { power: 2.4, color: 0x8a4a3c }); this.fx('dust', this.toWorld(0, 24, 14), { power: 2, color: 0xb0866c }); } if (this.snap) this.snap = Math.min(1, this.snap + dt * 2.2); this.rig(); this.crush();
      if ((this.puff -= dt) < 0) { this.puff = .12; this.fx('dust', this.seg[2].p, { power: .8, color: 0xb0866c }); }
      if (this.ang >= PI / 2) { if (this.rub) this.rub.visible = true; for (let s = 5; s < 46; s += 6) { const p = this.toWorld(0, this.ground(0, s) + .5, s); this.fx('dust', p, { power: 2.6, size: 2, color: 0xb0866c }); this.fx('chunks', p, { power: 1.4, color: 0x8a4a3c }); this.g.props?.smashInRadius(p, 5, 19, this.by); } for (const m of this.seg) { m.keep(); m.settle(); } const at = this.toWorld(0, this.ground(0, 30) + .5, 30); this.say('collapse', at, 1); this.say('crash_big', at, 1); this.quake(at, .95); this.land(at, 3); }
    } else for (const m of this.seg) m.keep();
  }
}

// ------------------------------------------------------------------ the trestle. Heading = along the road; the railway crosses from s... x (left bank -x, right bank +x)
const DECK = 11.5, HIGH = 4.5;
interface Drop { m: Mover; from: { x: number; y: number; s: number; q: Q4 }; to: { x: number; y: number; s: number; q: Q4 }; wait: number; T: number; hit: boolean; tip?: boolean }
class Trestle extends Falling {
  private drops: Drop[] = []; private ramps: RAPIER.Collider[] = []; private last = 0; readonly top: number; private rampAt: [number, number, number, number][] = []; private guide: THREE.InstancedMesh | null = null;
  constructor(g: Game, a: Anchor) {
    super(g, a, 'Redrock & Back Railway', { cost: 3, radius: 200, breaker: true }); this.tough = 27; this.feet = [-15.4, 15.4].flatMap((x) => [-10, -3.5, 3.5, 10].map((s) => [x, s] as const)); const H = (this.top = a.length ?? 31), quarter = rot('y', PI / 2), R = g.physics.R;
    // what stands: rails run along local x. The middle four decks fall, the rest stays.
    const decks: THREE.Matrix4[] = [], stay: THREE.Matrix4[] = []; for (let i = -5; i <= 4; i++) for (const s of [-2.2, 2.2]) (i >= -2 && i < 2 ? decks : stay).push(M4((i + .5) * DECK, H, -s, quarter, 1, 1, DECK / 12)); const foot = (x: number) => this.ground(x, 0);
    const bent = (x: number): THREE.Matrix4 => { const y = foot(x) - .5; return M4(x, y, 0, quarter, 1.75, (H - 1.5 - y) / 32, 1.3); }, bs = [-15.4, 15.4], still = [-27, 25.6, 53].concat(-39);
    this.fixed('rr_deck', decks); this.fixed('rr_deck', stay, false); this.fixed('rr_bent', bs.map(bent)); this.fixed('rr_bent', still.map(bent), false); for (const x of [...bs, ...still]) for (const s of [-10.5, -3.6, 3.6, 10.5]) { this.block(x, foot(x) + 2.5, s, .6, 3, .9); if (still.includes(x)) this.standing.pop(); }
    { const fall: V3[] = [], keep: V3[] = []; for (let x = -56; x <= 56; x += 4) for (const s of [-4.6, 4.6]) (Math.abs(x) < 23 ? fall : keep).push(this.toWorld(x, H + 1.2, s)); for (const x of [...bs, ...still]) for (let y = 5; y < H - 4; y += 6) for (const s of [-1, 1]) (bs.includes(x) ? fall : keep).push(this.toWorld(x, foot(x) + y, s * (4.2 + (H - y) * .29))); this.bulbs(fall); this.bulbs(keep, false); }
    // the train: engine stays on the bank side, looking down at what it has done
    const cars = [-16.5, -7.6, 1.3, 10.2]; this.fixed('rr_wagon', cars.map((x) => M4(x, H, -2.2, quarter))); this.fixed('rr_loco', [M4(26.8, H, -2.2, rot('y', -PI / 2))], false); this.fixed('rr_wagon', [M4(-34.5, H, -2.2, quarter), M4(-43.5, H, -2.2, quarter), M4(-52, H, 2.2, quarter)], false);
    // pieces that fall
    const wide = (m: Mover): Mover => m.add(bits(g, 'rr_deck', [M4(-2.2, 0, 0, quat(), 1, 1, DECK / 12), M4(2.2, 0, 0, quat(), 1, 1, DECK / 12)])), gy = (s: number, x = 0) => this.ground(x, s), slope = Math.atan2(HIGH - .1, DECK * 2 - .4), L = Math.cos(slope) * DECK;
    for (let i = 0; i < 4; i++) {
      const m = wide(new Mover(g, v3(4.4, .6, DECK / 2), v3(0, -.8, 0), this.ref)), x = (i - 1.5) * DECK, sg = i < 2 ? -1 : 1, near = i === 0 || i === 3 ? 0 : 1; /* 0 = low half, 1 = high half */ const s = sg * (4 + (near ? .5 : 1.5) * L), base = gy(sg * (4 + 2 * L)), y = base + .12 + (near ? 1.5 : .5) * Math.sin(slope) * DECK;
      this.drops.push({ m, from: { x, y: H, s: 0, q: quarter }, to: { x: 0, y, s, q: rot('x', sg < 0 ? slope : -slope) }, wait: .25 + Math.abs(i - 1.5) * .16, T: 0, hit: false });
    }
    const wagon = (x: number, to: Drop['to'], wait: number) => { const m = new Mover(g, v3(1.5, 1.5, 4.1), v3(0, 1.7, 0), this.ref); m.add(bits(g, 'rr_wagon', [M4(0, 0, 0)])); this.drops.push({ m, from: { x, y: H, s: 2.2, q: quarter }, to, wait, T: 0, hit: false }); };
    wagon(cars[0], { x: -9.6, y: gy(1.2, -9.6) + 1.45, s: 1.2, q: chain(rot('y', PI / 2 + .12), rot('z', PI / 2)) }, .42); wagon(cars[3], { x: 9.6, y: gy(-1.4, 9.6) + .1, s: -1.4, q: chain(rot('y', PI / 2 - .2), rot('z', -.12)) }, .5); wagon(cars[1], { x: -1.9, y: gy(0) + 1.4, s: .4, q: chain(rot('y', PI / 2 + .3), rot('z', -PI / 2)) }, .34); wagon(cars[2], { x: 2.3, y: gy(0) + .05, s: -.4, q: chain(rot('y', PI / 2 - .5), rot('z', .1)) }, .3);
    for (const x of bs) { const m = new Mover(g, v3(1, 14.5, 7), v3(0, 14.5, 0), this.ref), y = foot(x) - .5; m.add(bits(g, 'rr_bent', [M4(0, 0, 0, quarter, 1.75, (H - 1.5 - y) / 32, 1.3)])); const out = x < 0 ? .5 : -.36; /* the left one ends up against the cliff, the right one against its neighbour */ this.drops.push({ m, from: { x, y, s: 0, q: quat() }, to: { x: x + Math.sign(x) * .6, y: y - .4, s: Math.sign(x) * 1.5, q: chain(rot('z', out), rot('y', .1)) }, wait: .1, T: 1.5, hit: false, tip: true }); }
    this.movers = this.drops.map((d) => d.m); for (const d of this.drops) if (!d.T) d.T = Math.sqrt((2 * (d.from.y - d.to.y)) / 17);
    // one smooth wedge per ramp, hidden in the ground until the bridge is down
    for (const sg of [-1, 1]) { const pts: number[] = [], base = gy(sg * (4 + 2 * L)), top = base + .12 + 2 * Math.sin(slope) * DECK; for (const x of [-4.3, 4.3]) for (const [s, y] of [[sg * (4 + 2 * L + 1.6), base - .28], [sg * 4, top], [sg * 4, top - 1.2], [sg * (4 + 2 * L + 1.6), base - 1]] as const) { const p = this.toWorld(x, y, s); pts.push(p.x, p.y, p.z); } const d = R.ColliderDesc.convexHull(new Float32Array(pts)); if (!d) continue; const c = g.physics.world.createCollider(d.setFriction(.8).setCollisionGroups(g.physics.groups(Layer.SETPIECE, Layer.VEHICLE | Layer.DEBRIS))); g.physics.tag(c, this.ref); this.ramps.push(c); this.rampAt.push([sg * (4 + 2 * L), base, sg * 4, top]); }
    // lit edges and chevrons, so everybody sees at once that the wreck can be driven
    { const L: [V3, V3][] = []; for (const [s0, y0, s1, y1] of this.rampAt) { for (const x of [-4.5, 4.5]) L.push([this.toWorld(x, y0 + .25, s0), this.toWorld(x, y1 + .25, s1)]); for (let k = 0; k < 4; k++) { const t = .12 + k * .22, P = (x: number, u: number) => this.toWorld(x, y0 + (y1 - y0) * u + .16, s0 + (s1 - s0) * u); L.push([P(-2.4, t), P(0, t + .09)], [P(2.4, t), P(0, t + .09)]); } } this.guide = outline(g, L, .16, [255, 181, 46], 215); if (this.guide) { const f = this.guide.geometry.getAttribute('iFx') as THREE.InstancedBufferAttribute; for (let i = 0; i < f.count; i++) f.setX(i, 1); this.root.add(this.guide); g.gfx.reflect(this.guide); } }
    const T = (x: number, y: number, s: number) => this.toWorld(x, y, s), G: [V3, V3][] = []; for (const s of [-4.7, 4.7]) G.push([T(-23, H - .9, s), T(23, H - .9, s)]); for (const x of bs) for (const s of [-1, 1]) G.push([T(x, foot(x) + .5, s * 13.4), T(x, H - 2, s * 4.4)]); this.finishBuild(G, .3);
  }
  protected home(): void { for (const d of this.drops) { d.hit = false; this.put(d.m, d.from.x, d.from.y, d.from.s, d.from.q); } for (const c of this.ramps) c.setEnabled(false); if (this.guide) this.guide.visible = false; this.last = 0; }
  protected onWarn(): void { this.show(true); for (const m of this.movers) m.keep(); for (const x of [-15, 15]) { const p = this.toWorld(x, this.ground(x, 0) + 6, 0); this.fx('explosion', p, { power: .6 }); this.fx('splinters', p, { power: 2.4 }); this.say('explosion', p, .8); } this.quake(this.info.pos, .4); }
  protected onAction(): void { for (const m of this.movers) m.falling = true; this.say('collapse', this.toWorld(0, this.top, 0), 1); this.say('crane_groan', this.toWorld(0, this.top, 0), 1); }
  protected move(dt: number): void {
    this.clock += dt; if (this.phase === 'idle' || this.phase === 'warning') return; let all = true;
    for (const d of this.drops) {
      const u = clamp01((this.t2 - d.wait) / d.T), k = smooth(0, 1, u); if (d.hit) { d.m.keep(); continue; } all = false;
      if (d.tip) { const e = u * u * (1.6 - .6 * u); this.put(d.m, d.from.x + (d.to.x - d.from.x) * e, d.from.y + (d.to.y - d.from.y) * e, d.from.s + (d.to.s - d.from.s) * e, slerp(quat(), d.from.q, d.to.q, e)); } else this.put(d.m, d.from.x + (d.to.x - d.from.x) * u, d.from.y + (d.to.y - d.from.y) * u * u, d.from.s + (d.to.s - d.from.s) * u, slerp(quat(), d.from.q, d.to.q, k));
      if (u >= 1) this.down(d);
    }
    if (this.phase === 'action') { this.t2 += dt; if (!all) this.crush(); else { for (const c of this.ramps) c.setEnabled(true); if (this.guide) this.guide.visible = true; this.shove(); const at = { ...this.info.pos, y: this.info.pos.y + 1 }; this.quake(at, 1); this.land(at, 3); } } else if (this.last < 1.2) { this.last += dt; this.shove(); }
  }
  private t2 = 0;
  private down(d: Drop): void {
    d.hit = true; const deck = this.drops.indexOf(d) < 4; d.m.falling = false; if (!deck) d.m.settle(); const p = { x: d.m.p.x, y: d.m.p.y, z: d.m.p.z }; if (d.tip) this.toWorld(d.to.x, d.to.y, d.to.s * 3.4, p); this.fx('dust', p, { power: 2.4, size: 2, color: 0xb0866c }); this.fx(d.tip || deck ? 'splinters' : 'chunks', p, { power: 2, color: d.tip || deck ? undefined : 0xd09a4a }); this.fx('sparks', p, { power: 1.2 }); this.say(deck ? 'crash_med' : 'crash_big', p, .9); this.quake(p, .5); this.g.props?.smashInRadius(p, 7, 19, this.by);
  }
  protected override onRestore(): void { this.t2 = 0; super.onRestore(); }
  /** Nobody may end up inside a ramp that has just become solid. */
  private shove(): void { for (const v of this.g.vehicles?.list ?? []) { const dx = v.pos.x - this.a.pos.x, dz = v.pos.z - this.a.pos.z, x = dx * this.X.x + dz * this.X.z, s = dx * this.D.x + dz * this.D.z; if (Math.abs(x) > 5.6 || Math.abs(s) > 26 || Math.abs(s) < 3) continue; const a = Math.abs(s), y = this.rampAt[s < 0 ? 0 : 1], top = y ? y[1] + (y[3] - y[1]) * clamp01((Math.abs(y[0]) - a) / (Math.abs(y[0]) - 4)) : 0, h = v.pos.y - this.a.pos.y; if (h > top - .5) continue; v.body.setTranslation({ x: v.pos.x, y: this.a.pos.y + top + .5, z: v.pos.z }, true); } }
  /** For tests and the race map: where the ramps begin and end, metres along the road from the bridge. */
  get ramp(): [number, number, number, number][] { return this.rampAt; }
}

MAKERS.watertower = (a) => (g) => new WaterTower(g, a);
MAKERS.chimney = (a) => (g) => new Chimney(g, a);
MAKERS.trestle = (a) => (g) => new Trestle(g, a);
export type { WaterTower, Chimney, Trestle }; void ME;
