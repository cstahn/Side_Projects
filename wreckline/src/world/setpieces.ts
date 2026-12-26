/**
 * Set pieces: huge things that come down when somebody spends Mayhem on them (or hits them hard enough).
 *
 *   setpieces.register(crane({ id: 'crane', pos, heading, length: 47 }))
 *
 * Anchors that the world exposes as `world.anchors` are registered by themselves: the part of the id before the first
 * '-' or '.' picks the maker ('crane-2' is a crane). Add a new kind with `MAKERS.water_tower = (a) => (g) => new ...`.
 *
 * Life of a set piece: idle -> (armed while the player is near, looking at it and can pay) -> warning 0.4 s -> action ->
 * landed ('setPieceLanded') -> aftermath: it stays where it fell until restore().
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type RAPIER from '@dimforge/rapier3d-compat';
import type { ColliderRef, Game, ISetPieces } from '../core/contracts';
import { Layer } from '../core/contracts';
import type { ActorId, Q4, SetPieceInfo, V3, Vehicle } from '../core/types';
import { clamp, clamp01, headingFwd, quatFromHeading, rotate, slerp, smooth, v3 } from '../core/math';

export interface Anchor {
  id: string; pos: V3;
  /** The direction it falls or acts in, across the road. */ heading: number;
  /** Free length along the heading, from the foot. */ length?: number; halfWidth?: number;
  /** Distance from the foot to the near and the far edge of the road. */ near?: number; far?: number;
  name?: string; radius?: number; cost?: 1 | 3; routeBreaker?: boolean;
}
export type Maker = (g: Game) => SetPiece;
export const WARN = 0.4;
/** Seconds from letting go to the ground, by the first part of the id: how long somebody has to wait for it, and when the camera must be there (modes/crash/camera.ts). */
export const FALLS: Record<string, number> = { crane: 2.32, cone: 2.65, watertower: 1.63, chimney: 2.6, rwbridge: 1.97, rwgantry: 1.67, rwdepot: 1.97, trestle: 2.87, boardwalk: 1.88 };
/** DROP IT at speed: it comes down when the car is still this far away, metres, and to manage that it falls up to so many times as fast. */
export const DROP = { before: 34, haste: 1.75, /** Asked for from far away it falls this slowly at most, so that it comes down near the car and not somewhere at the end of the street. */ slow: 0.68, /** Nothing hesitates when it was asked for. */ warn: 2.5 } as const;
const fallOf = (id: string): number => FALLS[id.split(/[-.]/)[0]] ?? 0;
/** The player's actor id. */
const ME: ActorId = 1;

// ------------------------------------------------------------------ framework
export abstract class SetPiece {
  /** When the player last had it in plain sight. */ seen = -9;
  phase: 'idle' | 'warning' | 'action' | 'landed' = 'idle'; t = 0; by: ActorId = 0; readonly ref: ColliderRef & { kind: 'setpiece' };
  constructor(protected g: Game, readonly info: SetPieceInfo) { this.ref = { kind: 'setpiece', id: info.id, instigator: 0 }; }
  /** 1 = as it falls by itself, more = hurried along so that the driver who asked for it sees it come down in front of them. */ haste = 1;
  /** `toward` = where the chaos is wanted; pieces that can choose a side fall that way. */
  protected toward: V3 | null = null;
  fire(by: ActorId, toward?: V3): boolean {
    if (this.info.fired) return false; this.toward = toward ?? null; this.info.fired = true; this.info.armed = false; this.by = this.ref.instigator = by; this.phase = 'warning'; this.t = 0; this.onWarn();
    const i = this.info; this.g.events.emit('setPieceFired', { id: i.id, name: i.name, by, pos: { ...i.pos }, routeBreaker: i.routeBreaker }); return true;
  }
  step(dt: number): void {
    if (this.haste !== 1 && this.phase !== 'landed') dt *= this.phase === 'warning' ? DROP.warn : this.haste;
    this.t += dt;
    if (this.phase === 'warning' && this.t >= WARN) { this.phase = 'action'; this.t = 0; this.onAction(); }
    this.move(dt);
  }
  protected land(pos: V3, power: number): void { this.phase = 'landed'; this.t = 0; this.g.events.emit('setPieceLanded', { id: this.info.id, pos: { ...pos }, power, by: this.by }); }
  restore(): void { this.phase = 'idle'; this.t = 0; this.haste = 1; this.by = this.ref.instigator = 0; this.info.fired = this.info.armed = false; this.onRestore(); }
  /** A vehicle ran into one of its colliders. */
  struck(_v: Vehicle, _speed: number, _at: V3): void {}
  boom(_pos: V3, _radius: number, _power: number, _by: ActorId): void {}
  protected abstract onWarn(): void; protected abstract onAction(): void; protected abstract move(dt: number): void; protected abstract onRestore(): void;
  after(): void {}
  abstract draw(alpha: number): void;
}

/** How far away the big ones are still worth drawing (first part of the id), in metres. Everything else: 900. */
const FAR_SEEN: Record<string, number> = { wheel: 3000, crane: 1500, rwgantry: 1500, rwbridge: 1500, damgate: 1600, chimney: 1600, watertower: 1300, trestle: 700, boardwalk: 480 };
export class SetPieces implements ISetPieces {
  readonly id = 'setpieces'; readonly pieces: SetPiece[] = []; private infos: SetPieceInfo[] = []; private now: SetPiece | null = null; private linked = false; private watchT = 0;
  constructor(private g: Game) {
    // In a race nothing big comes down because a stranger bumped into it, least of all across the course: that takes the player, the pink sign or a chain reaction. The gantry crane covers a whole street, so there only the sign counts.
    const knock = (id: string, v: Vehicle, speed: number, at: V3): void => { if (g.modes?.view?.mode === 'race' && (v.kind !== 'player' || id.startsWith('rwgantry'))) return; this.find(id)?.struck(v, speed, at); };
    g.physics.onContact((c) => { const a = c.a, b = c.b; if (a.kind === 'setpiece' && b.kind === 'vehicle') knock(a.id, b.vehicle, c.speed, c.point); else if (b.kind === 'setpiece' && a.kind === 'vehicle') knock(b.id, a.vehicle, c.speed, c.point); });
    g.events.on('explosion', (e) => { const race = g.modes?.view?.mode === 'race'; for (const p of this.pieces) if (!p.info.fired && !(race && (p.info.id.startsWith('rwgantry') || (p.info.routeBreaker && (e.kind === 'finale' || e.kind === 'rocket' || e.kind === 'ball' || ((e.kind === 'car' || e.kind === 'tanker' || e.kind === 'prop' || e.kind === 'item') && (e.instigator !== 1 || (g.harm as { shot?: boolean } | undefined)?.shot)))))) /* a weapon never closes the course, nor do the drums it has lit */) p.boom(e.pos, e.radius, e.power, e.instigator); });
    g.events.on('setPieceLanded', (e) => { if (this.coming?.id === e.id) this.coming.life = Math.min(this.coming.life, .8); });
  }
  register(make: Maker): SetPiece { const kids = this.g.gfx?.scene?.children, before = kids?.length ?? 0, p = make(this.g); if (kids && kids.length > before) this.stages.push({ p, objs: kids.slice(before), zone: 0, far: FAR_SEEN[p.info.id.split(/[-.]/)[0]] ?? 900 }); const i = this.pieces.findIndex((q) => q.info.id === p.info.id); if (i >= 0) throw new Error(`Set piece "${p.info.id}" exists already`); this.pieces.push(p); this.infos.push(p.info); return p; }
  get list(): readonly SetPieceInfo[] { this.link(); return this.infos; }
  get armed(): SetPieceInfo | null { return this.now?.info ?? null; }
  find(id: string): SetPiece | undefined { return this.pieces.find((p) => p.info.id === id); }
  /** Where most of the cars near it are, the player's own aside: things that can choose a side fall on them. */
  private crowd(p: SetPiece): V3 | undefined {
    const L = this.g.vehicles?.list, q = p.info.pos; if (!L) return undefined; let best: V3 | undefined, most = 0;
    for (const a of L) { if (a.id === ME || Math.hypot(a.pos.x - q.x, a.pos.z - q.z) > 75) continue; let n = 1; for (const b of L) if (b !== a && b.id !== ME && Math.hypot(a.pos.x - b.pos.x, a.pos.z - b.pos.z) < 16) n++; if (n > most) { most = n; best = a.pos; } } return best && { ...best };
  }
  /** Crash Mode: where things should fall when nobody says otherwise (chain reactions). */ aim: V3 | null = null; /** ... and what may not fall yet, whoever knocks (the star attraction, before the player had a chance at it). */ hold: ((id: string, by: ActorId) => boolean) | null = null;
  fire(id: string, by: ActorId, toward: V3 | undefined = this.aim ?? undefined): boolean { this.link(); const p = this.find(id); if (!p || this.hold?.(id, by) || !p.fire(by, toward)) return false; if (this.now === p) this.arm(null); if (by === ME) this.glance(p); return true; }
  restore(): void { this.link(); for (const p of this.pieces) p.restore(); this.arm(null); this.look(null); }
  reset(): void { for (const p of this.pieces) if (p.info.fired) p.restore(); this.arm(null); }
  private link(): void {
    if (this.linked) return; const w = this.g.world as unknown as { anchors?: Anchor[] } | undefined; if (!w) return; this.linked = true;
    for (const a of w.anchors ?? []) { const m = MAKERS[a.id.split(/[-.]/)[0]]; if (m && !this.find(a.id)) this.register(m(a)); }
  }
  private arm(p: SetPiece | null): void { if (p === this.now) return; if (this.now) this.now.info.armed = false; this.now = p; if (p) p.info.armed = true; this.g.events.emit('setPieceArmed', p ? { id: p.info.id, name: p.info.name } : null); }
  /**
   * The best one the player can afford: in front, in plain sight, and far enough away that it comes down before the car has gone by.
   * Whoever taps the sign wants to see it fall.
   */
  private choose(): SetPiece | null {
    const g = this.g, v = g.vehicles?.player; if (!g.playing || !v || v.wrecked) return null; const cells = g.score?.mayhem ?? 0; let best: SetPiece | null = null, score = 1e9; /* it takes two to three seconds to fall, a little less when it is hurried along (DROP) */
    for (const p of this.pieces) {
      const i = p.info, near = Math.max(30, (v.speed * (fallOf(i.id) || 2.4)) / DROP.haste + DROP.before * 0.6); if (i.fired || cells < i.cost) continue; const dx = i.pos.x - v.pos.x, dz = i.pos.z - v.pos.z, d = Math.hypot(dx, dz), keep = p === this.now ? 1.12 : 1; if (d > Math.max(i.radius, Math.min(230, v.speed * 4.2)) * keep) continue;
      const ahead = d < 1 ? 1 : (dx * v.fwd.x + dz * v.fwd.z) / d; if (p === this.now ? ahead < .55 || d < near * .6 : ahead < .72 || d < near) continue; const s = d * (1.6 - ahead * .6); if (s >= score) continue;
      if (this.sees(v, p, d)) p.seen = g.time.now; else if (p !== this.now || g.time.now - p.seen > .5) continue; score = s; best = p;
    }
    return best;
  }
  fixedUpdate(dt: number): void {
    this.link(); if ((this.watchT -= dt) <= 0) { this.watchT = .1; this.arm(this.choose()); }
    if (this.now && this.g.input?.pressed('mayhem') && this.g.score.spendMayhem(this.now.info.cost)) { const p = this.now; this.hurry(p); this.fire(p.info.id, ME, this.aim ?? this.crowd(p)); }
    for (const p of this.pieces) p.step(dt);
  }
  /** The one who pressed DROP IT is on the way there at speed: it lands when they are nearly there, not behind them. */
  private hurry(p: SetPiece): void { const v = this.g.vehicles?.player, T = fallOf(p.info.id); if (!v || !T || v.speed < 8) { p.haste = 1.01; return; } const d = Math.hypot(p.info.pos.x - v.pos.x, p.info.pos.z - v.pos.z); p.haste = clamp((T * v.speed) / Math.max(1, d - DROP.before), DROP.slow, DROP.haste); }
  postPhysics(): void { for (const p of this.pieces) p.after(); }
  /** Standing pieces far away cost less: no shadow and no reflection from about 140 m, nothing at all when too far to be seen. */
  private stages: { p: SetPiece; objs: THREE.Object3D[]; zone: number; far: number }[] = []; private stageT = 0;
  private stage(): void {
    const c = this.g.gfx?.camera?.position; if (!c) return; for (const s of this.stages) {
      const i = s.p.info, d = Math.hypot(c.x - i.pos.x, c.z - i.pos.z), near = 80 + i.radius * .3, z = s.p.phase !== 'idle' || d < near + (s.zone ? 0 : 20) ? 0 : d < s.far + (s.zone === 1 ? 40 : 0) ? 1 : 2; if (z === s.zone) continue; s.zone = z;
      for (const o of s.objs) o.traverse((m) => { const base = (m.userData.layers0 ??= m.layers.mask) as number; m.layers.mask = z === 0 ? base : z === 1 ? base & 1 : 0; });
    }
  }
  update(_dt: number, realDt: number, alpha: number): void { if (++this.stageT % 8 === 0) this.stage(); for (const p of this.pieces) p.draw(alpha); if (this.lookT > 0 && (this.lookT -= realDt) <= 0) { const c = this.coming; if (c && c.life > 0 && this.watched()) { c.life -= .1; this.lookT = .1; } else { this.coming = null; this.look(null); } } }
  /** The look stays until it is down: for a wreck always, for a driver as long as it still lies ahead. Before that it let go half a second too soon, and the fall was never seen from the road. */
  private watched(): boolean { const v = this.g.vehicles?.player, m = this.mine; return !!v && !!m && (v.wrecked || (m.x - v.pos.x) * v.fwd.x + (m.z - v.pos.z) * v.fwd.z > 20); }
  // the camera glances at what you just set off, then lets go
  private lookT = 0; private mine: V3 | null = null; /** Still falling. A wrecked driver has nothing to steer, so the camera stays with it until it is down. */ private coming: { id: string; life: number } | null = null;
  private glance(p: SetPiece): void { const v = this.g.vehicles?.player; if (!v) return; const d = Math.hypot(v.pos.x - p.info.pos.x, v.pos.z - p.info.pos.z); if (d < 25 || d > 280 || !this.sees(v, p, d)) return; this.look({ x: p.info.pos.x, y: p.info.pos.y + 14, z: p.info.pos.z }); this.lookT = 2.6; this.coming = { id: p.info.id, life: 5 }; if (d > 45 && !v.wrecked) this.g.fx?.slowmo?.(0.5, 1.3, 0.5); }
  /** Nobody turns their head to look at the wall of a shop. */
  private sees(v: Vehicle, p: SetPiece, d: number): boolean { const a = { x: v.pos.x, y: v.pos.y + 2, z: v.pos.z }; for (const up of [14, 28]) { const y = p.info.pos.y + up - v.pos.y - 2, l = Math.hypot(d, y), b = { x: (p.info.pos.x - v.pos.x) / l, y: y / l, z: (p.info.pos.z - v.pos.z) / l }; if (!this.g.physics?.ray(a, b, l - 12, Layer.WORLD)) return true; } return false; }
  private look(at: V3 | null): void { const c = this.g.camera; if (!c) return; if (at) { this.mine = at; c.focus = at; } else if (this.mine) { if (c.focus === this.mine) c.focus = null; this.mine = null; } }
}
export function createSetPieces(g: Game): SetPieces { return new SetPieces(g); }

// ------------------------------------------------------------------ shared tools for set pieces made of moving parts
const qMul = (o: Q4, a: Q4, b: Q4): Q4 => { const x = a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y, y = a.w * b.y - a.x * b.z + a.y * b.w + a.z * b.x, z = a.w * b.z + a.x * b.y - a.y * b.x + a.z * b.w, w = a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z; o.x = x; o.y = y; o.z = z; o.w = w; return o; };
const qX = (o: Q4, a: number): Q4 => { o.x = Math.sin(a / 2); o.y = o.z = 0; o.w = Math.cos(a / 2); return o; };
const quat = (): Q4 => ({ x: 0, y: 0, z: 0, w: 1 });
const Qa = quat(), Qb = quat(), Va = v3(), Vb = v3(), Vc = v3();

/** Instanced pack mesh with the lamp channel, at fixed places inside its parent. */
function bits(g: Game, name: string, at: THREE.Matrix4[]): THREE.InstancedMesh | null {
  if (!g.gfx?.scene || !g.assets.has(name)) return null; const src = g.assets.mesh(name).geometry, geo = new THREE.BufferGeometry(); for (const k of Object.keys(src.attributes)) geo.setAttribute(k, src.attributes[k]); geo.setIndex(src.index);
  const fx = new Float32Array(at.length * 4); for (let i = 0; i < at.length; i++) fx[i * 4] = 1; geo.setAttribute('iFx', new THREE.InstancedBufferAttribute(fx, 4)); const m = new THREE.InstancedMesh(geo, g.gfx.material('prop', { ifx: true }), at.length); at.forEach((q, i) => m.setMatrixAt(i, q));
  m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(at.length * 3).fill(1), 3); m.computeBoundingSphere(); m.name = name; return m;
}
/** A plain block as big as a model, in its middle colour. Lattice lets light through, so the block is a little thinner than what it stands for. */
function block(src: THREE.BufferGeometry): THREE.BufferGeometry {
  if (!src.boundingBox) src.computeBoundingBox(); const b = src.boundingBox!, w = b.max.x - b.min.x, h = b.max.y - b.min.y, d = b.max.z - b.min.z, long = Math.max(w, h, d), thin = (q: number): number => (q < long * 0.6 ? 0.72 : 1), box = new THREE.BoxGeometry(w * thin(w), h * thin(h), d * thin(d)).translate((b.min.x + b.max.x) / 2, (b.min.y + b.max.y) / 2, (b.min.z + b.max.z) / 2), n = box.attributes.position.count, C = src.attributes.aCol.array, m = src.attributes.aCol.count, mid = [0, 0, 0]; for (let i = 0; i < m; i++) for (let k = 0; k < 3; k++) mid[k] += C[i * 4 + k] / m;
  const g = new THREE.BufferGeometry(), fill = (v: number[]): Uint8Array => { const o = new Uint8Array(n * 4); for (let i = 0; i < n; i++) o.set(v, i * 4); return o; }; g.setAttribute('position', box.attributes.position); g.setAttribute('normal', box.attributes.normal); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2)); g.setAttribute('aCol', new THREE.BufferAttribute(fill([...mid, 230]), 4, true)); g.setAttribute('aMat', new THREE.BufferAttribute(fill([0, 60, 0, 0]), 4)); g.setAttribute('aCol2', new THREE.BufferAttribute(fill([0, 0, 0, 0]), 4)); g.setIndex(box.index); return g;
}
const shift = (x: number, y: number, z: number, ry = 0, sy = 1): THREE.Matrix4 => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ry), new THREE.Vector3(1, sy, 1));

/** One moving piece: a body, its picture, and its pose in this step and the last one (world space). */
class Part {
  readonly p = v3(); readonly q = quat(); readonly pp = v3(); readonly pq = quat(); readonly group = new THREE.Group(); body: RAPIER.RigidBody; col: RAPIER.Collider; live = false; /** Has come down and stays there. */ still = false; private first = true;
  constructor(private g: Game, readonly moving: boolean, shape: RAPIER.ColliderDesc, ref: ColliderRef, kg = 0) {
    const R = g.physics.R, w = g.physics.world; this.body = w.createRigidBody((moving ? R.RigidBodyDesc.kinematicPositionBased() : R.RigidBodyDesc.dynamic().setLinearDamping(.02).setAngularDamping(.1).setCcdEnabled(true)).setEnabled(false));
    if (kg) shape.setMass(kg); this.col = w.createCollider(shape.setFriction(moving ? .75 : .9).setRestitution(.12).setActiveEvents(R.ActiveEvents.COLLISION_EVENTS).setCollisionGroups(g.physics.groups(Layer.SETPIECE, moving ? 0 : Layer.WORLD | Layer.VEHICLE | Layer.DEBRIS)), this.body); g.physics.tag(this.col, ref);
    this.group.matrixAutoUpdate = false;
  }
  /** Moving parts pass through cars while they whip through the air (the crushing is done by hand) and turn solid on landing. */
  solid(on: boolean): void { this.col.setCollisionGroups(this.g.physics.groups(Layer.SETPIECE, on ? Layer.VEHICLE | Layer.DEBRIS : 0)); }
  enable(on: boolean): void { this.live = on; this.still = false; this.body.setEnabled(on); this.first = true; if (on) { this.body.setTranslation(this.p, true); this.body.setRotation(this.q, true); } }
  /** Record the pose for drawing and hand it to the body. */
  pose(): void { if (this.first) { this.keep(); this.first = false; } if (this.live && this.moving) { this.body.setNextKinematicTranslation(this.p); this.body.setNextKinematicRotation(this.q); } }
  keep(): void { this.pp.x = this.p.x; this.pp.y = this.p.y; this.pp.z = this.p.z; this.pq.x = this.q.x; this.pq.y = this.q.y; this.pq.z = this.q.z; this.pq.w = this.q.w; }
  read(): void { if (!this.live || this.moving) return; this.keep(); this.body.translation(this.p); this.body.rotation(this.q); }
  draw(alpha: number): void { if (!this.group.visible) return; const a = alpha; slerp(Qa, this.pq, this.q, a); TV.set(this.pp.x + (this.p.x - this.pp.x) * a, this.pp.y + (this.p.y - this.pp.y) * a, this.pp.z + (this.p.z - this.pp.z) * a); TQ.set(Qa.x, Qa.y, Qa.z, Qa.w); this.group.matrix.compose(TV, TQ, ONE); this.group.matrixWorldNeedsUpdate = true; }
}
const TV = new THREE.Vector3(), TQ = new THREE.Quaternion(), ONE = new THREE.Vector3(1, 1, 1);

// ------------------------------------------------------------------ the tower crane
const SEC = 4, FOOT = 3.2, HALF = 1.05, KINK = 8.2, JIB = 42, DECK = 14, TOP = 1.1, DONUT = 2.78;
/** Tuning of the fall. pull = how fast it accelerates (1/s^2), push = speed it starts with. */
export const FALL = { pull: 1.55, push: .34, lean: .10, idleYaw: .5, bounce: .03 } as const;

/**
 * A crane beside the road. heading = the way it falls, straight across. The mast buckles over the near kerb, so the near
 * two thirds of the road stay open as a gate you can drive under; the far lane gets the wreckage, with the counter-jib as a ramp.
 * The jib and the ramp sort themselves out so that the ramp faces whoever fired it.
 */
export const crane = (a: Anchor): Maker => (g) => new Crane(g, a);

interface Sample { x: number; s: number; part: 0 | 1 | 2; done: boolean }
class Crane extends SetPiece {
  // shape of the wreck, in the crane's own space: x along the road, s across it (from the foot), y up
  private L1: number; private L2: number; private a1: number; private a2: number; private mid: number; private far: number; private rampS: number; private rampY: number; private H: number;
  private lower: Part; private upper: Part; private head: Part; private jib: Part; private deck: Part; private donut: Part; private blocks: Part[] = []; private parts: Part[]; private frame = quat(); private D = v3(); private X = v3();
  private idle: THREE.InstancedMesh | null = null; private ropes: THREE.InstancedMesh | null = null; private root = new THREE.Group();
  private ang = 0; private rate = 0; private yaw = 0; private yaw0: number; private side = 1; private reach: number; private loose = false; private down = false; private dp = v3(); private dq = quat(); private samples: Sample[] = []; private hits = new Map<ActorId, number>(); private gy = 0; private donutDown = false; private roll = 0; private clock = 0; private lamps: THREE.InstancedMesh[] = []; private outline: THREE.InstancedMesh[] = []; private lit = 0;

  constructor(g: Game, private a: Anchor) {
    super(g, { id: a.id, name: a.name ?? 'Tower Crane', pos: v3(), radius: a.radius ?? 190, cost: a.cost ?? 1, armed: false, fired: false, routeBreaker: a.routeBreaker ?? false });
    const len = a.length ?? 47, near = a.near ?? Math.max(10, len - 26), far = (this.far = a.far ?? len - 6), k = near - 1; this.mid = (near + far) / 2;
    const n1 = Math.max(2, Math.round(Math.hypot(k, KINK - FOOT) / SEC)); this.L1 = n1 * SEC; const e1 = Math.asin((KINK - FOOT) / this.L1), s1 = this.L1 * Math.cos(e1), rest = 1.25, n2 = Math.max(3, Math.round(Math.hypot(far + 1.5 - s1, KINK - rest) / SEC)); this.L2 = n2 * SEC;
    const e2 = Math.asin((KINK - rest) / this.L2); this.a1 = Math.PI / 2 - e1; this.a2 = Math.PI / 2 + e2; this.H = FOOT + this.L1 + this.L2; const s2 = s1 + this.L2 * Math.cos(e2);
    this.rampS = Math.min(far - 1.9, s2 - 3); this.rampY = KINK - (this.rampS - s1) * Math.tan(e2) + HALF / Math.cos(e2) + .02;
    quatFromHeading(this.frame, a.heading); headingFwd(this.D, a.heading); this.X.x = -this.D.z; this.X.z = this.D.x; this.toWorld(0, 0, this.mid, this.info.pos);
    this.yaw0 = -FALL.idleYaw; this.reach = Math.min(JIB - 5, this.mid / Math.cos(FALL.idleYaw));
    const R = g.physics.R, C = R.ColliderDesc, w = g.physics.world, base = w.createCollider(C.cuboid(2.5, 1.6, 2.5).setTranslation(a.pos.x, a.pos.y + 1.6, a.pos.z).setRotation(this.frame).setFriction(.4).setActiveEvents(R.ActiveEvents.COLLISION_EVENTS).setCollisionGroups(g.physics.groups(Layer.SETPIECE, Layer.VEHICLE | Layer.DEBRIS))); g.physics.tag(base, this.ref);
    this.lower = new Part(g, true, C.cuboid(HALF, this.L1 / 2, HALF).setTranslation(0, this.L1 / 2, 0), this.ref); this.upper = new Part(g, true, C.cuboid(HALF, this.L2 / 2, HALF).setTranslation(0, this.L2 / 2, 0), this.ref); this.head = new Part(g, true, C.cuboid(1.3, .65, 1.4).setTranslation(0, .65, 0), this.ref);
    this.jib = new Part(g, true, C.cuboid(.75, .7, JIB / 2).setTranslation(0, .75, -JIB / 2), this.ref); this.deck = new Part(g, true, C.cuboid(1.68, .19, DECK / 2).setTranslation(0, .19, DECK / 2), this.ref);
    const q = Math.SQRT1_2; this.donut = new Part(g, false, C.cylinder(.92, DONUT).setRotation({ x: 0, y: 0, z: q, w: q }), this.ref, 2600); for (let i = 0; i < 3; i++) this.blocks.push(new Part(g, false, C.cuboid(1.5, 1.25, .4), this.ref, 1700));
    this.parts = [this.lower, this.upper, this.head, this.jib, this.deck, this.donut, ...this.blocks]; this.build(n1, n2); this.onRestore();
  }
  private toWorld(x: number, y: number, s: number, o: V3): V3 { const p = this.a.pos; o.x = p.x + this.X.x * x + this.D.x * s; o.y = p.y + y; o.z = p.z + this.X.z * x + this.D.z * s; return o; }
  /** Pose of a part from crane space: position (x, y, s) and rotation in the frame of the heading. */
  private put(t: Part, x: number, y: number, s: number, q: Q4): void { t.keep(); this.toWorld(x, y, s, t.p); qMul(t.q, this.frame, q); }

  private build(n1: number, n2: number): void {
    const g = this.g; if (!g.gfx?.scene || !g.assets.has('sp_crane_mast')) return; const add = (t: Part, name: string, at: THREE.Matrix4[]): void => { const m = bits(g, name, at); if (!m) return; t.group.add(m); g.gfx.castShadow(m); if (!/cab|trolley|ballast/.test(name)) g.gfx.reflect(m); this.lamps.push(m); };
    const stack = (n: number) => Array.from({ length: n }, (_, i) => shift(0, i * SEC, 0)); add(this.lower, 'sp_crane_mast', stack(n1)); add(this.upper, 'sp_crane_mast', stack(n2)); add(this.head, 'sp_crane_top', [shift(0, 0, 0)]); add(this.head, 'sp_crane_cab', [shift(1.95, .1, -.9)]); add(this.jib, 'sp_crane_jib', [shift(0, 0, 0)]); add(this.jib, 'sp_crane_trolley', [shift(0, 0, -this.reach)]); add(this.deck, 'sp_crane_counter', [shift(0, 0, 0)]); add(this.donut, 'sp_crane_block', [shift(0, 0, 0)]); for (const b of this.blocks) add(b, 'sp_crane_ballast', [shift(0, 0, 0)]);
    const base = bits(g, 'sp_crane_base', [shift(this.a.pos.x, this.a.pos.y, this.a.pos.z, this.a.heading)]); if (base) { this.root.add(base); g.gfx.castShadow(base); g.gfx.reflect(base); }
    // while it stands, everything above the foot is one mesh
    this.rest(); const list: THREE.BufferGeometry[] = [], plain: THREE.BufferGeometry[] = [], M = new THREE.Matrix4(), I = new THREE.Matrix4(); for (const t of [this.lower, this.upper, this.head, this.jib, this.deck, ...this.blocks]) for (const m of t.group.children as THREE.InstancedMesh[]) for (let i = 0; i < m.count; i++) { const src = g.assets.mesh(m.name), c = src.geometry.clone(); c.userData = { mid: src.mid }; m.getMatrixAt(i, I); M.compose(TV.set(t.p.x, t.p.y, t.p.z), TQ.set(t.q.x, t.q.y, t.q.z, t.q.w), ONE).multiply(I); c.applyMatrix4(M); list.push(c); plain.push(block(src.geometry).applyMatrix4(M)); }
    const rope = g.assets.mesh('sp_crane_rope').geometry, line = (a: V3, b: V3): void => { const c = rope.clone(); M.copy(this.span(a, b)); c.applyMatrix4(M); list.push(c); }, inPart = (t: Part, x: number, y: number, z: number): V3 => { rotate(Va, t.q, { x, y, z }); return { x: t.p.x + Va.x, y: t.p.y + Va.y, z: t.p.z + Va.z }; }, tip = inPart(this.head, 0, 5.5, 0); line(inPart(this.jib, 0, 1.75, -14), tip); line(inPart(this.jib, 0, 1.75, -30), tip); line(inPart(this.deck, 0, .4, 10), tip);
    const geo = mergeGeometries(list)!; const fine = geo.index!.count, coarse: number[] = []; { let v = 0; for (const q of list) { const ix = q.userData.mid ?? q.index!.array; for (const x of ix) coarse.push(x + v); v += q.attributes.position.count; } } geo.setIndex([...geo.index!.array, ...coarse]); geo.setAttribute('iFx', new THREE.InstancedBufferAttribute(new Float32Array([1, 0, 0, 0]), 4)); const idle = (this.idle = new THREE.InstancedMesh(geo, g.gfx.material('prop', { ifx: true }), 1)); idle.setMatrixAt(0, new THREE.Matrix4()); idle.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array([1, 1, 1]), 3); idle.computeBoundingSphere(); this.root.add(idle);
    // from far away the lattice makes do with a third of its triangles (tools/car-mids.mjs)
    idle.onBeforeRender = () => { const e = g.gfx.camera.position, near = Math.hypot(e.x - this.a.pos.x, e.z - this.a.pos.z) < 150; geo.setDrawRange(near ? 0 : fine, near ? fine : coarse.length); };
    // its shadow and its picture in wet roads: one block for every part instead of 7000 triangles of lattice, twice
    const low = (this.low = new THREE.Mesh(mergeGeometries(plain)!, g.gfx.material('prop', { see: true }))); low.name = 'crane-plain'; this.root.add(low); g.gfx.castShadow(low); g.gfx.reflect(low); low.layers.disable(0);
    this.ropes = bits(g, 'sp_crane_rope', [shift(0, 0, 0), shift(0, 0, 0)]); if (this.ropes) { this.ropes.frustumCulled = false; this.ropes.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.root.add(this.ropes); } const hook = bits(g, 'sp_crane_hook', [shift(0, DONUT + .15, 0)]); if (hook) { hook.name = 'hook'; this.donut.group.add(hook); }
    // the pink outline that says "you can set this off"
    const world = (t: Part, m: THREE.Matrix4): THREE.Matrix4 => new THREE.Matrix4().compose(TV.set(t.p.x, t.p.y, t.p.z), TQ.set(t.q.x, t.q.y, t.q.z, t.q.w), ONE).multiply(m), marks: THREE.Matrix4[] = []; for (let s = this.mid - 9; s <= this.mid + 9.5; s += 4.5) { this.toWorld(0, 0, s, Va); marks.push(shift(Va.x, (g.world?.groundY?.(Va.x, Va.z) ?? this.a.pos.y) + .02, Va.z, this.a.heading)); }
    for (const m of [bits(g, 'sp_crane_gmast', [...stack(n1).map((q) => world(this.lower, q)), ...stack(n2).map((q) => world(this.upper, q))]), bits(g, 'sp_crane_gjib', [world(this.jib, shift(0, 0, 0))]), bits(g, 'sp_crane_gmark', marks)]) if (m) { m.visible = false; this.root.add(m); g.gfx.reflect(m); this.outline.push(m); }
    for (const t of this.parts) this.root.add(t.group); this.root.name = 'crane:' + this.info.id; g.gfx.scene.add(this.root);
  }
  /** Matrix that stretches the unit rope from a to b. */
  private span(a: V3, b: V3): THREE.Matrix4 { const d = new THREE.Vector3(b.x - a.x, b.y - a.y, b.z - a.z), l = d.length() || 1; return new THREE.Matrix4().compose(new THREE.Vector3(a.x, a.y, a.z), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.divideScalar(l)), new THREE.Vector3(1, l, 1)); }

  // ---------------------------------------------------------------- the fall
  /** Place mast, head, jib (and the deck while it still hangs on) for the current angles. */
  private rig(): void {
    const t = this.ang, a0 = .7, X = (this.a2 - a0) / (this.a1 - a0), low = t <= a0 ? t : a0 + (this.a1 - a0) * (1 - Math.exp(-(t - a0) / (this.a1 - a0))) / (1 - Math.exp(-X)), end = smooth(this.a2 - .5, this.a2, t), hd = t - (this.a2 - 1.05) * end;
    const y1 = FOOT + this.L1 * Math.cos(low), s1 = this.L1 * Math.sin(low), y2 = y1 + this.L2 * Math.cos(t), s2 = s1 + this.L2 * Math.sin(t), g = this.gy * smooth(.6, this.a2, t);
    this.put(this.lower, 0, FOOT, 0, qX(Qa, -low)); this.put(this.upper, 0, y1 + g * .5, s1, qX(Qa, -t)); qX(Qa, -hd); this.put(this.head, 0, y2 + g, s2, Qa);
    const jy = y2 + g + TOP * Math.cos(hd) - 1.05 * end, js = s2 + TOP * Math.sin(hd); quatFromHeading(Qb, this.yaw); qMul(Qb, Qa, Qb); this.put(this.jib, 0, jy, js, Qb); this.jy = jy; this.js = js; this.k1 = y1; this.ks = s1; this.e2 = y2 + g; this.es = s2;
    if (!this.loose) { this.put(this.deck, 0, jy, js, Qb); this.deck.group.visible = true; for (let i = 0; i < 3; i++) { const b = this.blocks[i]; b.keep(); rotate(Va, this.deck.q, { x: 0, y: -.75, z: 11 + i * .9 }); b.p.x = this.deck.p.x + Va.x; b.p.y = this.deck.p.y + Va.y; b.p.z = this.deck.p.z + Va.z; b.q.x = this.deck.q.x; b.q.y = this.deck.q.y; b.q.z = this.deck.q.z; b.q.w = this.deck.q.w; } }
  }
  private quiet = false; private jy = 0; private js = 0; private k1 = 0; private ks = 0; private e2 = 0; private es = 0;
  /** Idle pose, load hanging over the road. */
  private rest(): void {
    this.ang = 0; this.rate = 0; this.yaw = this.yaw0; this.loose = this.down = this.donutDown = false; this.rig(); const x = Math.sin(-this.yaw0) * this.reach, s = Math.cos(this.yaw0) * this.reach; this.toWorld(x, 12.5, s, this.donut.p); quatFromHeading(Qb, Math.PI / 2); qMul(this.donut.q, this.frame, Qb); this.quiet = false; for (const t of this.parts) t.keep();
  }
  protected onRestore(): void { for (const t of this.parts) { t.enable(false); if (t.moving) t.solid(false); } this.rest(); this.hits.clear(); this.show(false); this.glow(1); }
  /** Stand-in of the standing crane for shadow map and mirror. */ private low: THREE.Mesh | null = null;
  private show(fired: boolean): void { if (this.idle) this.idle.visible = !fired; if (this.low) this.low.visible = !fired; if (this.ropes) this.ropes.visible = !fired; for (const t of this.parts) t.group.visible = fired || t === this.donut; const h = this.donut.group.getObjectByName('hook'); if (h) h.visible = !fired; }
  private glow(k: number): void { for (const m of this.lamps) { const f = m.geometry.getAttribute('iFx') as THREE.InstancedBufferAttribute; for (let i = 0; i < f.count; i++) f.setX(i, k); f.needsUpdate = true; } }

  protected onWarn(): void {
    const g = this.g, v = g.vehicles?.byId?.(this.by) ?? (this.by === ME ? g.vehicles?.player : undefined); // the jib goes away from whoever fired, so the ramp faces them
    this.side = this.toward ? ((this.toward.x - this.a.pos.x) * this.X.x + (this.toward.z - this.a.pos.z) * this.X.z > 0 ? 1 : -1) : v && (v.pos.x - this.a.pos.x) * this.X.x + (v.pos.z - this.a.pos.z) * this.X.z > 0 ? -1 : 1; this.gy = clamp((g.world?.groundY?.(this.info.pos.x, this.info.pos.z) ?? this.a.pos.y) - this.a.pos.y, -1.5, 1.5);
    this.samples.length = 0; for (let s = 3; s < this.far + 2; s += 3.4) this.samples.push({ x: 0, s, part: 0, done: false }); for (let x = 1; x < JIB; x += 3.4) this.samples.push({ x: x * this.side, s: this.far + 2.2, part: 1, done: false }); for (let x = 2; x < DECK + 1; x += 3.4) this.samples.push({ x: -x * this.side, s: this.rampS, part: 2, done: false });
    this.show(true); g.fx?.shake(.18, this.info.pos); this.spark(this.head, 0, 1, 0, 1.4); this.spark(this.jib, 0, 1.7, -14, .8);
  }
  protected onAction(): void {
    const g = this.g; this.ang = FALL.lean; this.rate = FALL.push; for (const t of [this.lower, this.upper, this.head, this.jib, this.deck, this.donut]) t.enable(true);
    // the cables go: the load drops, then rolls away down the road
    this.donut.body.setLinvel(this.vec(this.side * 4, 0, 0), true); this.donut.body.setAngvel(this.vec(0, 0, 0), true); this.donutDown = false; this.roll = 6; this.say('cable_snap', this.donut.p, .8); this.spark(this.jib, 0, -.4, -this.reach, 1.6); this.spark(this.jib, 0, 1.7, -30, 1); this.spark(this.head, 0, 5.4, 0, 1.2); g.fx?.shake(.3, this.info.pos); g.haptics?.pulse(.6, 60);
  }
  private vec(x: number, y: number, s: number, o: V3 = Vc): V3 { o.x = this.X.x * x + this.D.x * s; o.y = y; o.z = this.X.z * x + this.D.z * s; return o; }
  private spark(t: Part, x: number, y: number, z: number, k: number): void { rotate(Va, t.q, { x, y, z }); Va.x += t.p.x; Va.y += t.p.y; Va.z += t.p.z; this.g.fx?.burst('sparks', Va, { power: k, count: Math.round(26 * k) }); }
  private say(name: string, pos: V3, vol: number): void { this.g.audio?.play(name, { pos, vol }); }

  protected move(dt: number): void {
    this.clock += dt;
    if (this.phase === 'idle') { this.sway(); return; }
    const P = Math.PI / 2;
    if (this.phase === 'warning') { const k = clamp01(this.t / WARN); this.ang = FALL.lean * k * k + Math.sin(this.t * 55) * .0035 * k; this.sway(); }
    else if (this.phase === 'action') {
      this.rate += FALL.pull * Math.sin(this.ang) * dt; this.ang += this.rate * dt; const k = clamp01(this.t / 1.35), e = 1 - (1 - k) ** 3; this.yaw = this.yaw0 + (-this.side * P - this.yaw0) * e; if (this.ang > .85 && !this.loose) this.snap();
      if (this.ang >= this.a2) { this.ang = this.a2; this.rate = 0; this.yaw = -this.side * P; this.crash(); }
    } else { const t = this.t, b = FALL.bounce * Math.abs(Math.sin(t * 9)) * Math.exp(-t * 5.5); this.ang = this.a2 - b; this.yaw = -this.side * (P - .06 * (1 - Math.exp(-t * 5))); if (t > 2.5 && this.down) { if (!this.quiet) { this.quiet = true; for (const q of this.parts) if (q.moving) q.keep(); } this.stepDonut(dt); return; } }
    this.rig(); this.stepDeck(); for (const t of this.parts) t.pose(); this.stepDonut(dt); if (this.phase === 'action' || (this.phase === 'landed' && this.t < 1.6)) this.crush();
  }
  /** The donut hangs from the trolley and swings a little. */
  private sway(): void {
    const t = this.clock, d = this.donut; rotate(Va, this.jib.q, { x: 0, y: -.4, z: -this.reach }); const w = this.phase === 'warning' ? 2.2 : 1, ox = Math.sin(t * .71) * .55 * w, os = Math.cos(t * .53) * .4 * w; d.keep(); const jx = this.jib.p.x + Va.x, jy = this.jib.p.y + Va.y, jz = this.jib.p.z + Va.z; this.vec(ox, 0, os);
    d.p.x = jx + Vc.x; d.p.z = jz + Vc.z; d.p.y = this.a.pos.y + 12.5; quatFromHeading(Qb, Math.PI / 2 + Math.sin(t * .23) * .35); qMul(d.q, this.frame, Qb); this.ropeTop.x = jx; this.ropeTop.y = jy; this.ropeTop.z = jz; if (this.phase === 'warning') { this.rig(); for (const q of this.parts) q.pose(); }
  }
  private ropeTop = v3();
  /** The counter-jib tears off, the ballast blocks fly to the far pavement. */
  private snap(): void {
    this.loose = true; const d = this.deck; this.dp.x = d.p.x; this.dp.y = d.p.y; this.dp.z = d.p.z; this.dq.x = d.q.x; this.dq.y = d.q.y; this.dq.z = d.q.z; this.dq.w = d.q.w; this.spark(d, 0, .3, .5, 1.5); this.say('crane_groan', d.p, .7);
    const G = this.g.physics.gravity; this.blocks.forEach((b, i) => { b.enable(true); const T = Math.sqrt((2 * Math.max(2, b.p.y - this.a.pos.y - 1)) / G), to = this.toWorld(-this.side * (3.2 + i * 4.2), 0, this.far + 4.6, Vb); b.body.setLinvel({ x: (to.x - b.p.x) / T, y: 0, z: (to.z - b.p.z) / T }, true); b.body.setAngvel({ x: 1.5 - i, y: .6, z: i - 1 }, true); });
  }
  private stepDeck(): void {
    if (!this.loose) return;
    for (const b of this.blocks) if (b.live && !b.still && b.p.y < this.a.pos.y + this.gy + 1.9) { b.still = true; b.body.linvel(Va); b.body.setLinvel({ x: Va.x * .08, y: Math.min(0, Va.y * .2), z: Va.z * .08 }, true); b.body.setAngvel({ x: 0, y: 0, z: 0 }, true); b.body.setLinearDamping(1.5); this.g.fx?.burst('chunks', b.p, { power: 1.2, size: 1.4 }); this.g.fx?.shake(.35, b.p); this.g.props?.smashInRadius(b.p, 2.4, 18, this.by); } /* nine tonnes do not bounce */
    const d = this.deck, u = this.phase === 'action' ? clamp01((this.ang - .85) / (this.a2 - .85)) * .92 : clamp01(.92 + this.t * .8), e = u * u; d.keep();
    const lo = this.gy - .3, hi = this.rampY + this.gy, tilt = Math.asin(clamp((hi - lo) / DECK, -.6, .6)); this.toWorld(-this.side * 1.0, hi, this.rampS, Vb); // deck runs down along its +z, towards the player
    // +z of the deck must point to -side along the road and down by `tilt`
    quatFromHeading(Qa, -this.side * Math.PI / 2); qMul(Qa, Qa, qX(Qb, tilt)); qMul(Qb, this.frame, Qa); slerp(d.q, this.dq, Qb, smooth(0, 1, u)); d.p.x = this.dp.x + (Vb.x - this.dp.x) * u; d.p.z = this.dp.z + (Vb.z - this.dp.z) * u; d.p.y = this.dp.y + (Vb.y - this.dp.y) * e;
    if (u >= 1 && !this.down) { this.down = true; d.solid(true); const c = this.toWorld(-this.side * 8, .5, this.rampS, v3()); this.g.fx?.burst('dust', c, { power: 2, size: 1.6 }); this.g.fx?.burst('sparks', c, { power: 1.6 }); this.g.fx?.shake(.5, c); this.say('crash_med', c, 1); }
  }
  /** Touchdown. */
  private crash(): void {
    const g = this.g; this.rig(); for (const t of [this.lower, this.upper, this.head, this.jib]) t.solid(true); const at = this.toWorld(this.side * 4, this.gy + .5, this.far, v3()); g.haptics?.pulse(1, 180); this.glow(.25);
    for (let x = 6; x < JIB; x += 9) { const p = this.toWorld(this.side * x, this.gy + .4, this.far + 1.5, v3()); g.fx?.burst('dust', p, { power: 2.2, size: 1.8 }); g.fx?.burst('sparks', p, { power: 1.1 }); } this.sweepProps(true); this.crush(); this.land(at, 3);
  }
  /** Everything the wreck comes down on: props get flattened as the steel reaches them. */
  private sweepProps(all = false): void {
    for (const q of this.samples) {
      if (q.done) continue; const y = this.under(q.part, q.x, q.s); if (!all && y > 4.5) continue; if (q.part === 2 && !all && !this.loose) continue; q.done = true; if (y > 6) continue; const p = this.toWorld(q.x, this.gy + .3, q.s, Va); const n = this.g.props?.smashInRadius(p, 2.3, 19, this.by) ?? 0; if (n) this.g.fx?.burst('dust', p, { power: 1 });
    }
  }
  /** Height of the lowest steel over a spot, or a big number when nothing is above it. part 0 mast, 1 jib, 2 deck. */
  private under(part: 0 | 1 | 2, x: number, s: number): number {
    if (part === 0) { const [s0, y0, s1, y1] = s < this.ks ? [0, FOOT, this.ks, this.k1] : [this.ks, this.k1, this.es, this.e2]; if (s1 - s0 < .5 || s < s0 || s > s1 + 1.5) return 99; const k = clamp01((s - s0) / (s1 - s0)), c = (s1 - s0) / Math.hypot(s1 - s0, y1 - y0); return y0 + (y1 - y0) * k - HALF / Math.max(.25, c) - this.gy; }
    if (part === 1) return Math.abs(this.yaw + this.side * Math.PI / 2) > .5 || x * this.side < -1 || x * this.side > JIB + .5 || Math.abs(s - this.js) > 3 ? 99 : this.jy - .75 - this.gy;
    if (!this.loose) return 99; const d = this.deck; rotate(Vb, d.q, { x: 0, y: 0, z: DECK }); const dx = d.p.x - this.a.pos.x, dz = d.p.z - this.a.pos.z, x0 = dx * this.X.x + dz * this.X.z, x1 = x0 + Vb.x * this.X.x + Vb.z * this.X.z, s0 = dx * this.D.x + dz * this.D.z, k = Math.abs(x1 - x0) < 1 ? -1 : (x - x0) / (x1 - x0); return k < -.05 || k > 1.05 || Math.abs(s - s0) > 3 ? 99 : d.p.y - this.a.pos.y + Vb.y * clamp01(k) - .2 - this.gy;
  }
  /** Cars under falling steel: flattened, wrecked, and squeezed out sideways so nothing gets stuck inside. */
  private crush(): void {
    this.sweepProps(); const list = this.g.vehicles?.list; if (!list) return;
    for (const v of list) {
      const dx = v.pos.x - this.a.pos.x, dz = v.pos.z - this.a.pos.z, x = dx * this.X.x + dz * this.X.z, s = dx * this.D.x + dz * this.D.z; if (Math.abs(x) > JIB + 4 || s < -3 || s > this.far + 10) continue;
      const m = v.mods.scale, ax = v.def.half.x * m, az = v.def.half.z * m, rx = ax * Math.abs(v.right.x * this.X.x + v.right.z * this.X.z) + az * Math.abs(v.fwd.x * this.X.x + v.fwd.z * this.X.z), rs = ax * Math.abs(v.right.x * this.D.x + v.right.z * this.D.z) + az * Math.abs(v.fwd.x * this.D.x + v.fwd.z * this.D.z), roof = v.pos.y - this.a.pos.y - this.gy + (v.def.half.y * 2 + .25) * m;
      let ex = 0, es = 0; const k = this.phase === 'landed' ? .2 : v.id === this.by ? .1 : .7; // be kind to whoever fired: a near miss is a near miss
      if (Math.abs(x) < HALF + rx && (this.under(0, 0, s) < roof + k || this.under(0, 0, s + rs * .8) < roof + k)) ex = Math.sign(x || 1);
      else if (Math.abs(s - this.js) < .9 + rs && this.under(1, x, this.js) < roof + k) es = Math.sign(s - this.js || -1);
      else if (!this.down && this.loose && Math.abs(s - this.rampS) < 1.7 + rs && this.under(2, x, this.rampS) < roof + k) es = Math.sign(s - this.rampS || 1);
      if (!ex && !es) continue; const last = this.hits.get(v.id) ?? -9, now = this.clock; if (now - last < .14) continue; const fresh = now - last > 2; this.hits.set(v.id, now); const kg = v.def.handling.mass * v.mods.mass;
      if (fresh) { Va.x = v.pos.x; Va.y = v.pos.y + v.def.half.y * 1.8; Va.z = v.pos.z; Vb.x = 0; Vb.y = -1; Vb.z = 0; this.g.vehicles.damage(v, Va, Vb, 3); if (!v.wrecked) this.g.vehicles.wreck(v, this.by, 'setpiece', 3); this.g.fx?.burst('glass', Va, { power: 1.4 }); this.g.fx?.burst('sparks', Va, { power: 1.4 }); }
      const out = 8.5 + Math.min(4, Math.abs(v.speed) * .1); this.vec(ex * out, 1.6, es * out); const T = { x: (Vc.x + v.vel.x * .3 - v.vel.x) * kg, y: (1.6 - Math.max(-2, v.vel.y)) * kg * .7, z: (Vc.z + v.vel.z * .3 - v.vel.z) * kg }; Va.x = v.pos.x; Va.y = v.pos.y + (fresh ? .9 : .5); Va.z = v.pos.z; this.g.vehicles.kick(v, T, Va);
    }
  }
  /** Two and a half tonnes of doughnut, kept upright for a while so that it really rolls. */
  private stepDonut(dt: number): void {
    const d = this.donut; if (!d.live) return; const b = d.body; b.linvel(Va); const ground = this.a.pos.y + this.gy, sp = Math.hypot(Va.x, Va.z);
    if (!this.donutDown) {
      if (d.p.y < ground + DONUT + .35 && this.t > .3) { this.donutDown = true; const p = { x: d.p.x, y: ground, z: d.p.z }; this.g.fx?.burst('dust', p, { power: 2.4, size: 1.8 }); this.g.fx?.burst('confetti', p, { power: 1.6 }); this.g.fx?.burst('sparks', p, { power: 1.2 }); this.g.fx?.shake(.7, p); this.say('crash_big', p, .9); const s = this.side; b.setLinvel(this.vec(s * 15, 2.2, 0), true); const w = (15 / DONUT) * s; b.setAngvel({ x: this.D.x * w, y: 0, z: this.D.z * w }, true); }
    } else if (this.roll > 0) {
      this.roll -= dt; rotate(Vb, d.q, { x: 1, y: 0, z: 0 }); b.angvel(Vc); const flat = Math.hypot(Vb.x, Vb.z) || 1, ax = Vb.x / flat, az = Vb.z / flat; // level the axle, keep the spin
      const lx = Vb.y * az, lz = -Vb.y * ax, spin = Vc.x * Vb.x + Vc.y * Vb.y + Vc.z * Vb.z, k = 9; Vc.x += (Vb.x * spin + lx * -k - Vc.x) * .25; Vc.z += (Vb.z * spin + lz * -k - Vc.z) * .25; Vc.y *= .9; b.setAngvel(Vc, true);
      if ((this.crumb -= dt) <= 0 && sp > 5) { this.crumb = .16; Vb.x = d.p.x; Vb.y = d.p.y - 1.4; Vb.z = d.p.z; this.g.fx?.burst('confetti', Vb, { power: .3, count: 5 }); }
    }
    if (sp > 4 || !this.donutDown) { if ((this.bite -= dt) <= 0) { this.bite = .05; Vb.x = d.p.x; Vb.y = d.p.y - 1; Vb.z = d.p.z; if (d.p.y < ground + 7) this.g.props?.smashInRadius(Vb, DONUT + .5, 15, this.by); } }
    if (d.p.y < ground - 60) d.enable(false);
  }
  private crumb = 0; private bite = 0;

  // ---------------------------------------------------------------- set off by force
  override struck(v: Vehicle, speed: number, at: V3): void {
    if (this.info.fired || at.y > this.a.pos.y + 4) return; const eff = speed * Math.sqrt((v.def.handling.mass * v.mods.mass) / 1400) * Math.max(1, v.mods.ram); if (eff < 23) return;
    const by = v.kind !== 'player' && v.instigator && v.instigatorUntil > this.g.time.now ? v.instigator : v.id; this.pending = by;
  }
  override boom(pos: V3, radius: number, power: number, by: ActorId): void { const d = Math.hypot(pos.x - this.a.pos.x, pos.z - this.a.pos.z); if (d < radius * .75 && power >= 11 && pos.y < this.a.pos.y + 8) this.pending = by; }
  private pending = -1;
  override after(): void { for (const t of this.parts) t.read(); if (this.pending >= 0) { const by = this.pending; this.pending = -1; this.g.setpieces.fire(this.info.id, by); } }

  /** Pulse the outline while the player could fire it. About twice a second, never a hard flash. */
  private pulse(): void {
    const on = this.info.armed || this.phase === 'warning', to = on ? 1 : 0; this.lit += (to - this.lit) * .12; if (this.lit < .02) { if (this.outline[0]?.visible) for (const m of this.outline) m.visible = false; return; }
    const dusk = .22 + .78 * (this.g.sky?.night ?? 1) /* by day the tubes are off, only their painted band shows */, k = dusk * this.lit * (.55 + .45 * Math.sin((this.g.time?.real ?? this.clock) * 9)); for (const m of this.outline) { m.visible = this.phase === 'idle' || this.phase === 'warning'; const f = m.geometry.getAttribute('iFx') as THREE.InstancedBufferAttribute; for (let i = 0; i < f.count; i++) f.setX(i, m.name === 'sp_crane_gmark' ? this.lit * Math.max(.12, Math.sin((this.g.time?.real ?? 0) * 7 - i * 1.1)) : k); f.needsUpdate = true; }
  }
  draw(alpha: number): void {
    this.pulse();
    if (this.idle?.visible && this.ropes) { this.donut.draw(alpha); const d = this.donut.p, hx = d.x, hy = d.y + DONUT + 1.0, hz = d.z; for (let i = 0; i < 2; i++) { const o = i ? .22 : -.22; this.ropes.setMatrixAt(i, this.span({ x: hx + o, y: hy, z: hz }, { x: this.ropeTop.x + o * 2, y: this.ropeTop.y, z: this.ropeTop.z })); } this.ropes.instanceMatrix.needsUpdate = true; return; }
    for (const t of this.parts) t.draw(alpha);
  }
  /** Numbers for tests and for the world owner. */
  get plan(): { height: number; under: (s: number) => number; ramp: { s: number; from: number; to: number; top: number }; jibSide: number } { return { height: this.H, under: (s) => this.under(0, 0, s), ramp: { s: this.rampS, from: -this.side * (DECK + 1), to: -this.side, top: this.rampY + .38 }, jibSide: this.side }; }
  get load(): V3 { return this.donut.p; }
}
export type { Crane };
export const MAKERS: Record<string, (a: Anchor) => Maker> = { crane };
