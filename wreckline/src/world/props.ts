/**
 * The breakable city: placing, drawing, smashing, toppling, exploding and standing everything up again.
 *
 * Physics idea: a standing prop is one static collider. Before every physics step each fast vehicle is swept against a
 * grid of props. If it is about to hit one hard enough, the prop breaks BEFORE contact, so the car ploughs through and
 * only loses the speed we decide. Everything softer is left to the solver, so slow cars are stopped or push things.
 * Broken bits come from two fixed pools: RIGID real bodies for big pieces, LIGHT cheap bouncing ones for the small stuff.
 */
import * as THREE from 'three';
import type RAPIER from '@dimforge/rapier3d-compat';
import type { ColliderRef, Game, IProps } from '../core/contracts';
import { Layer } from '../core/contracts';
import type { ActorId, PropDef, Q4, V3, Vehicle } from '../core/types';
import { clamp, quatFromHeading, rotate, v3 } from '../core/math';
import { PROPS, type PropInfo, type PropShape } from './propdefs';

export const RIGID = 60, LIGHT = 96;
const CELL = 8, VCELL = 32, REACH = 2.5, NEAR = 58, LOD_AT = 80, STAND = 0, GONE = 1;
const key = (ix: number, iz: number) => (ix + 4096) * 8192 + (iz + 4096);
/** How the sweep feels. */
export const SMASH = {
  /** Share of the honest momentum exchange that the car really loses. */ loss: 0.6, lossBoost: 0.28, lossMax: 0.38,
  /** Look-ahead in physics steps and extra skin in metres. */ ahead: 1.35, skin: 0.07,
  /** A glancing touch still counts for this share of the full speed. */ glance: 0.5,
  life: 9, fade: 0.45, credit: 8,
} as const;

interface PackedMesh { name: string; geometry: THREE.BufferGeometry; meta: any; lo: V3; hi: V3 }

// ------------------------------------------------------------------ drawing
/** One pack mesh drawn many times. iFx = lamp on, sway, shrink, seed. */
class Batch {
  im: THREE.InstancedMesh | null = null; n = 0; shown = -1; private cap = 0;
  M!: Float32Array; C!: Float32Array; F!: Float32Array; private aF!: THREE.InstancedBufferAttribute; readonly radius: number;
  constructor(readonly draw: Draw, readonly mesh: PackedMesh, private shadow: boolean, private mirror: boolean, readonly main = true) {
    this.radius = Math.hypot(mesh.hi.x - mesh.lo.x, mesh.hi.y - mesh.lo.y, mesh.hi.z - mesh.lo.z) / 2;
  }
  grow(cap: number): void {
    if (cap <= this.cap) return; const old = this.im, g = new THREE.BufferGeometry(), src = this.mesh.geometry;
    for (const k of Object.keys(src.attributes)) g.setAttribute(k, src.attributes[k]); g.setIndex(src.index); g.boundingSphere = src.boundingSphere;
    this.aF = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedBufferAttribute; g.setAttribute('iFx', this.aF);
    const im = new THREE.InstancedMesh(g, this.draw.mat, cap); im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedBufferAttribute;
    im.frustumCulled = false; im.matrixAutoUpdate = false; im.name = 'prop:' + this.mesh.name;
    if (old) { (im.instanceMatrix.array as Float32Array).set(this.M); (im.instanceColor.array as Float32Array).set(this.C); (this.aF.array as Float32Array).set(this.F); this.draw.drop(old); }
    this.M = im.instanceMatrix.array as Float32Array; this.C = im.instanceColor.array as Float32Array; this.F = this.aF.array as Float32Array; this.cap = cap; this.im = im; this.draw.enlist(im, this.shadow, this.mirror, this.main); this.shown = -1;
  }
  /** Slot for one more instance; writes tint and effects, the caller writes the matrix at the returned offset / 16. */
  add(r: number, g: number, b: number, on: number, sway: number, shrink: number, seed: number): number {
    if (this.n >= this.cap) this.grow(Math.max(8, this.cap * 2)); const i = this.n++, c = i * 3, f = i * 4;
    this.C[c] = r; this.C[c + 1] = g; this.C[c + 2] = b; this.F[f] = on; this.F[f + 1] = sway; this.F[f + 2] = shrink; this.F[f + 3] = seed; return i * 16;
  }
  pose(o: number, x: number, y: number, z: number, qx: number, qy: number, qz: number, qw: number, s: number): void {
    const m = this.M, x2 = qx + qx, y2 = qy + qy, z2 = qz + qz, xx = qx * x2, xy = qx * y2, xz = qx * z2, yy = qy * y2, yz = qy * z2, zz = qz * z2, wx = qw * x2, wy = qw * y2, wz = qw * z2;
    m[o] = (1 - yy - zz) * s; m[o + 1] = (xy + wz) * s; m[o + 2] = (xz - wy) * s; m[o + 3] = 0; m[o + 4] = (xy - wz) * s; m[o + 5] = (1 - xx - zz) * s; m[o + 6] = (yz + wx) * s; m[o + 7] = 0;
    m[o + 8] = (xz + wy) * s; m[o + 9] = (yz - wx) * s; m[o + 10] = (1 - xx - yy) * s; m[o + 11] = 0; m[o + 12] = x; m[o + 13] = y; m[o + 14] = z; m[o + 15] = 1;
  }
  /** Send instances from..n to the graphics card. */
  flush(from = 0): void {
    const im = this.im; if (!im) return; im.count = this.n; im.visible = this.n > 0; const k = this.n - from; this.shown = this.n; if (k <= 0) return;
    for (const [a, w] of [[im.instanceMatrix, 16], [im.instanceColor!, 3], [this.aF, 4]] as const) { a.clearUpdateRanges(); a.addUpdateRange(from * w, k * w); a.needsUpdate = true; }
  }
}
/** Everything that touches three.js. Absent in tests. */
class Draw {
  readonly mat: THREE.Material; readonly root = new THREE.Group();
  constructor(private g: Game) { this.mat = g.gfx.material('prop', { ifx: true }); this.root.name = 'props'; this.root.matrixAutoUpdate = false; g.gfx.scene.add(this.root); }
  enlist(im: THREE.InstancedMesh, shadow: boolean, mirror: boolean, main: boolean): void {
    this.root.add(im); if (shadow) this.g.gfx.castShadow(im); if (mirror) this.g.gfx.reflect(im); if (!main) im.layers.disable(0);
  }
  drop(im: THREE.InstancedMesh): void { this.g.gfx.castShadow(im, false); this.root.remove(im); im.dispose(); }
}

interface Kind {
  i: number; def: PropInfo; mesh: PackedMesh | null; pieces: Piece[]; count: number; cull2: number; radius: number; height: number;
  main: Batch | null; near: Batch | null; lod: Batch | null; dyn: number; wasDyn: number;
}
/** Physical shape of a pack mesh. */
interface Piece { name: string; mesh: PackedMesh | null; batch: Batch | null; off: V3; half: V3; shape: PropShape; solid: RAPIER.Shape | null; size: number }

class Rigid {
  on = false; mesh: Piece = null!; kind = -1; prop = -1; age = 0; life = 9; shrink = 0; glow = 1; mass = 10; cool = 0; grace = 0; hard = false; sleep = false; scale = 1; r = 1; g = 1; b = 1; by: ActorId = 0; thud = 0;
  dx = 0; dy = 0; dz = 0; readonly half = v3(); readonly p = v3(); readonly q: Q4 = { x: 0, y: 0, z: 0, w: 1 }; readonly pp = v3(); readonly pq: Q4 = { x: 0, y: 0, z: 0, w: 1 }; readonly vel = v3(); readonly ref: ColliderRef & { kind: 'debris' };
  constructor(readonly i: number, readonly body: RAPIER.RigidBody, readonly col: RAPIER.Collider) { this.ref = { kind: 'debris', index: i, instigator: 0, until: 0 }; }
}
class Light {
  on = false; piece: Piece = null!; age = 0; life = 5; r = 1; g = 1; b = 1; rest = false; rad = .1; floaty = false; roll = false; readonly p = v3(); readonly v = v3(); readonly w = v3(); readonly q: Q4 = { x: 0, y: 0, z: 0, w: 1 };
}
const enum Job { Boom = 0, Break = 1, Spark = 2 }
interface Later { job: Job; t: number; i: number; x: number; y: number; z: number; vx: number; vy: number; vz: number; k: number; by: ActorId; on: boolean }
interface Jet { on: boolean; x: number; y: number; z: number; t: number }

const UPV = v3(0, 1, 0), A = v3(), B = v3(), P = v3(), W = v3(), TQ: Q4 = { x: 0, y: 0, z: 0, w: 1 }, IDQ: Q4 = { x: 0, y: 0, z: 0, w: 1 };
const FRUIT = [0xff7a12, 0xff2f3a, 0x8fe03a, 0xffd21f, 0xc23bff], CANS = [0xff3b30, 0xffb21f, 0x29c0ff, 0x46e06a, 0xff5fa8], WHITE = 0xffffff;
const lin = (h: number, o: THREE.Color) => o.setHex(h);
const qmul = (o: Q4, a: Q4, b: Q4): Q4 => { const x = a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y, y = a.w * b.y - a.x * b.z + a.y * b.w + a.z * b.x, z = a.w * b.z + a.x * b.y - a.y * b.x + a.z * b.w, w = a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z; o.x = x; o.y = y; o.z = z; o.w = w; return o; };

export class Props implements IProps {
  readonly id = 'props';
  readonly defs: Record<string, PropDef> = PROPS;
  readonly stats = { rigid: 0, light: 0, sweepMs: 0, drawn: 0 };
  smashed = 0;
  private kinds: Kind[] = []; private kindOf = new Map<string, number>(); private pieces = new Map<string, Piece>();
  // placed props, one entry per index
  private n = 0; private type = new Uint8Array(256); private state = new Uint8Array(256); private pos = new Float32Array(1024); /* x y z heading */ private size = new Float32Array(256); private tint = new Float32Array(768); private mats = new Float32Array(4096); private stamp = new Int32Array(256);
  private cols: RAPIER.Collider[] = []; private grid = new Map<number, number[]>(); private view = new Map<number, { x: number; z: number; list: number[] }>(); private gone: number[] = []; private windy: number[] = [];
  private rigid: Rigid[] = []; private light: Light[] = []; private later: Later[] = []; private jets: Jet[] = []; private lightAt = 0; private fresh = 0;
  private draw: Draw | null; private col = new THREE.Color(); private dirty = true; private seen = 1; private camAt = v3(1e9); private camDir = v3(); private clock = 0; private windT = 0; private fast: Vehicle[] = [];
  private lens: Batch[] = []; private signals: { i: number; group: number; phase: number }[] | null = null; private lensT = 0;
  // result of the last sweep test
  private hitT = 0; private hitX = 0; private hitZ = 0;

  constructor(private g: Game) {
    this.draw = g.gfx?.scene ? new Draw(g) : null;
    const R = g.physics.R, w = g.physics.world;
    for (let i = 0; i < RIGID; i++) {
      const body = w.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(0, -500 - i * 3, 0).setLinearDamping(.06).setAngularDamping(.35).setEnabled(false));
      const c = w.createCollider(R.ColliderDesc.cuboid(.2, .2, .2).setFriction(.65).setRestitution(.22).setActiveEvents(R.ActiveEvents.COLLISION_EVENTS).setCollisionGroups(this.soft()), body), d = new Rigid(i, body, c);
      g.physics.tag(c, d.ref); this.rigid.push(d);
    }
    for (let i = 0; i < LIGHT; i++) this.light.push(new Light());
    for (let i = 0; i < 48; i++) this.later.push({ job: 0, t: 0, i: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, k: 0, by: 0, on: false });
    for (let i = 0; i < 6; i++) this.jets.push({ on: false, x: 0, y: 0, z: 0, t: 0 });
    g.physics.onContact((c) => {
      if (c.a.kind === 'prop') this.touched(c.a.index, c.b, c.speed); else if (c.b.kind === 'prop') this.touched(c.b.index, c.a, c.speed);
      else if (c.a.kind === 'debris') this.thud(c.a.index, c.speed, c.point); else if (c.b.kind === 'debris') this.thud(c.b.index, c.speed, c.point);
    });
    g.events.on('explosion', (e) => { this.smashInRadius(e.pos, e.radius, e.power, e.instigator); });
  }
  private soft(): number { return this.g.physics.groups(Layer.DEBRIS, Layer.WORLD | Layer.PROP | Layer.SETPIECE); }
  private hard(): number { return this.g.physics.groups(Layer.DEBRIS, Layer.WORLD | Layer.PROP | Layer.SETPIECE | Layer.DEBRIS); }
  private heavy(): number { return this.g.physics.groups(Layer.DEBRIS, Layer.ALL); }
  get standing(): number { return this.n - this.gone.length; }

  // ================================================================== placing
  private mesh(name: string): PackedMesh | null { const a = this.g.assets; return a?.has?.(name) ? (a.mesh(name) as PackedMesh) : null; }
  private piece(name: string, shape?: PropShape): Piece {
    let p = this.pieces.get(name); if (p) return p;
    const m = this.mesh(name), h = m ? v3((m.hi.x - m.lo.x) / 2, (m.hi.y - m.lo.y) / 2, (m.hi.z - m.lo.z) / 2) : v3(.3, .2, .3), o = m?.meta?.off, s = m?.meta?.shape === 'ball' ? 'ball' : m?.meta?.shape === 'cyl' ? (m.meta.axis === 'x' ? 'cylx' : 'cyl') : shape ?? 'box', size = Math.hypot(h.x, h.y, h.z);
    p = { name, mesh: m, batch: m && this.draw ? new Batch(this.draw, m, size > .45, false) : null, off: o ? v3(o[0], o[1], o[2]) : v3(), half: h, shape: s, solid: null, size }; this.pieces.set(name, p); return p;
  }
  private kind(type: string): Kind {
    const at = this.kindOf.get(type); if (at !== undefined) return this.kinds[at];
    const def = PROPS[type]; if (!def) throw new Error(`Unknown prop "${type}"`);
    const mesh = this.mesh(def.mesh), pieces: Piece[] = []; for (let k = 0; this.mesh(`${def.mesh}_k${k}`); k++) { const q = this.piece(`${def.mesh}_k${k}`, def.shape); pieces.push(q); if (!def.pieces.includes(q.name)) def.pieces.push(q.name); }
    const D = this.draw, k: Kind = { i: this.kinds.length, def, mesh, pieces, count: 0, cull2: (def.cullDist ?? 200) ** 2, radius: Math.hypot(def.half.x, def.half.z), height: def.half.y * 2, main: null, near: null, lod: null, dyn: 0, wasDyn: 0 };
    if (D && mesh) { k.main = new Batch(D, mesh, false, false); k.near = new Batch(D, mesh, true, def.reflect, false); const lo = this.mesh(def.mesh + '_lo'); if (lo) k.lod = new Batch(D, lo, false, false); }
    this.kinds.push(k); this.kindOf.set(type, k.i); return k;
  }
  private room(): void {
    if (this.n < this.type.length) return; const up = <T extends Float32Array | Uint8Array | Int32Array>(a: T): T => { const b = new (a.constructor as any)(a.length * 2); b.set(a); return b; };
    this.type = up(this.type); this.state = up(this.state); this.pos = up(this.pos); this.size = up(this.size); this.tint = up(this.tint); this.mats = up(this.mats); this.stamp = up(this.stamp);
  }
  add(type: string, pos: V3, heading: number, scale = 1, tint?: number): number {
    const k = this.kind(type), d = k.def, i = this.n; this.room(); this.n++; k.count++; this.type[i] = k.i; this.state[i] = STAND; this.size[i] = scale;
    const o = i * 4, s = Math.sin(heading), c = Math.cos(heading), m = this.mats, a = i * 16; this.pos[o] = pos.x; this.pos[o + 1] = pos.y; this.pos[o + 2] = pos.z; this.pos[o + 3] = heading;
    m[a] = c * scale; m[a + 2] = -s * scale; m[a + 5] = scale; m[a + 8] = s * scale; m[a + 10] = c * scale; m[a + 12] = pos.x; m[a + 13] = pos.y; m[a + 14] = pos.z; m[a + 15] = 1;
    const t = tint ?? (d.tints.length ? d.tints[Math.abs(Math.round(pos.x * 7.3 + pos.z * 13.7)) % d.tints.length] : WHITE), q = lin(t, this.col); this.tint[i * 3] = q.r; this.tint[i * 3 + 1] = q.g; this.tint[i * 3 + 2] = q.b;
    const ph = this.g.physics, R = ph.R, h = d.half, desc = d.shape === 'cyl' ? R.ColliderDesc.cylinder(h.y * scale, h.x * scale) : R.ColliderDesc.cuboid(h.x * scale, h.y * scale, h.z * scale);
    const col = ph.world.createCollider(desc.setTranslation(pos.x, pos.y + h.y * scale, pos.z).setRotation(quatFromHeading(TQ, heading)).setFriction(.35).setRestitution(.1).setCollisionGroups(ph.groups(Layer.PROP, Layer.VEHICLE | Layer.DEBRIS))); ph.tag(col, { kind: 'prop', index: i }); this.cols.push(col);
    const ck = key(Math.floor(pos.x / CELL), Math.floor(pos.z / CELL)); let l = this.grid.get(ck); if (!l) this.grid.set(ck, (l = [])); l.push(i);
    const vx = Math.floor(pos.x / VCELL), vz = Math.floor(pos.z / VCELL), vk = key(vx, vz); let v = this.view.get(vk); if (!v) this.view.set(vk, (v = { x: (vx + .5) * VCELL, z: (vz + .5) * VCELL, list: [] })); v.list.push(i);
    if (d.windTopple !== undefined) this.windy.push(i); this.dirty = true; this.signals = null; return i;
  }

  // ================================================================== before the physics step
  fixedUpdate(dt: number): void {
    const t0 = performance.now(); this.clock += dt; this.fresh = Math.max(0, this.fresh - dt * 34);
    for (const l of this.later) if (l.on && (l.t -= dt) <= 0) { l.on = false; this.run(l); }
    const list = this.g.vehicles?.list; this.fast.length = 0;
    if (list) for (let i = 0; i < list.length; i++) { const v = list[i], s = v.vel, q = s.x * s.x + s.y * s.y + s.z * s.z; if (q > 1.4) { this.sweep(v, Math.sqrt(q), dt); if (q > 20) this.fast.push(v); } }
    this.stepRigid(dt); this.stepJets(dt); this.stepWind(dt); this.stats.sweepMs = performance.now() - t0;
  }
  /** Moving car box against one prop, seen from above, plus a height check. Fills hitT and the direction car -> prop. */
  private meets(v: Vehicle, cx: number, cy: number, cz: number, i: number, T: number): boolean {
    const o = i * 4, k = this.kinds[this.type[i]], s = this.size[i], h = k.def.half, px = this.pos[o] - cx, pz = this.pos[o + 2] - cz, H = v.def.half, m = v.mods.scale, hx = H.x * m, hy = H.y * m, hz = H.z * m, R = v.right, U = v.up, F = v.fwd;
    const ey = hx * Math.abs(R.y) + hy * Math.abs(U.y) + hz * Math.abs(F.y), y0 = this.pos[o + 1]; if (cy - ey > y0 + k.height * s || cy + ey < y0) return false;
    const a = this.pos[o + 3], sa = Math.sin(a), ca = Math.cos(a); let rl = Math.hypot(R.x, R.z), fl = Math.hypot(F.x, F.z); if (rl < .2) rl = 0; if (fl < .2) fl = 0;
    let t0 = -1e9, t1 = T, nx = 0, nz = 0;
    for (let q = 0; q < 4; q++) {
      const x = q === 0 ? R.x / rl : q === 1 ? F.x / fl : q === 2 ? ca : sa, z = q === 0 ? R.z / rl : q === 1 ? F.z / fl : q === 2 ? -sa : ca; if ((q === 0 && !rl) || (q === 1 && !fl)) continue;
      const r = hx * Math.abs(R.x * x + R.z * z) + hy * Math.abs(U.x * x + U.z * z) + hz * Math.abs(F.x * x + F.z * z) + (h.x * Math.abs(ca * x - sa * z) + h.z * Math.abs(sa * x + ca * z)) * s + SMASH.skin;
      const d = px * x + pz * z, w = v.vel.x * x + v.vel.z * z; // the prop drifts by -w relative to the car
      if (Math.abs(w) < 1e-4) { if (Math.abs(d) > r) return false; continue; }
      const e = (d - Math.sign(w) * r) / w, l = (d + Math.sign(w) * r) / w; if (e > t0) { t0 = e; nx = x * Math.sign(d || w); nz = z * Math.sign(d || w); } if (l < t1) t1 = l; if (t0 > t1) return false;
    }
    if (t1 < 0) return false; this.hitT = Math.max(0, t0);
    if (t0 <= 0) { const l = Math.hypot(px, pz) || 1; nx = px / l; nz = pz / l; }
    this.hitX = nx; this.hitZ = nz; return true;
  }
  private sweep(v: Vehicle, speed: number, dt: number): void {
    const H = v.def.half, m = v.mods.scale, T = dt * SMASH.ahead, lift = (H.y + .3) * m, cx = v.pos.x + v.up.x * lift, cy = v.pos.y + v.up.y * lift, cz = v.pos.z + v.up.z * lift, rad = Math.hypot(H.x, H.y, H.z) * m + REACH, ex = v.vel.x * T, ez = v.vel.z * T;
    const x0 = Math.floor((Math.min(cx, cx + ex) - rad) / CELL), x1 = Math.floor((Math.max(cx, cx + ex) + rad) / CELL), z0 = Math.floor((Math.min(cz, cz + ez) - rad) / CELL), z1 = Math.floor((Math.max(cz, cz + ez) + rad) / CELL), far = rad + speed * T;
    for (let ix = x0; ix <= x1; ix++) for (let iz = z0; iz <= z1; iz++) {
      const l = this.grid.get(key(ix, iz)); if (!l) continue;
      for (let q = 0; q < l.length; q++) {
        const i = l[q]; if (this.state[i] !== STAND) continue; const o = i * 4, dx = this.pos[o] - cx, dz = this.pos[o + 2] - cz; if (dx * dx + dz * dz > far * far) continue;
        if (this.meets(v, cx, cy, cz, i, T)) this.ram(v, i, speed);
      }
    }
  }
  private massK(kg: number): number { return clamp(Math.sqrt(kg / 1400), .75, 2.8); }
  private owner(v: Vehicle): ActorId { return v.kind !== 'player' && v.instigator && v.instigatorUntil > this.g.time.now ? v.instigator : v.id; }
  private ram(v: Vehicle, i: number, speed: number): void {
    const k = this.kinds[this.type[i]], d = k.def, vn = v.vel.x * this.hitX + v.vel.z * this.hitZ; if (vn <= .3) return;
    const kg = v.def.handling.mass * v.mods.mass, ram = Math.max(1, v.mods.ram), eff = Math.max(vn, speed * SMASH.glance) * this.massK(kg) * ram * (v.boosting ? 1.2 : 1), need = d.breakSpeed * Math.sqrt(this.size[i]);
    if (eff < d.push) return; const nx = this.hitX, nz = this.hitZ, by = this.owner(v);
    if (eff < need) { set3(P, v.vel.x * .75 + nx, 1.2, v.vel.z * .75 + nz); this.fell(i, P, eff, by, true); return; }
    // the price: a tuned share of a real collision, along the line of the hit
    const M = d.mass * this.size[i], share = Math.min(SMASH.lossMax, (M / (M + kg)) * (v.boosting ? SMASH.lossBoost : SMASH.loss) / ram), dv = Math.max(vn, 0) * share;
    this.fell(i, v.vel, eff, by, false);
    if (dv > .05) { set3(A, -nx * dv * kg, 0, -nz * dv * kg); if (M > 140) { const side = clamp((this.pos[i * 4] - v.pos.x) * v.right.x + (this.pos[i * 4 + 2] - v.pos.z) * v.right.z, -1, 1) * .16, c = v.def.handling.comY; set3(B, v.pos.x + v.right.x * side + v.up.x * c, v.pos.y + v.right.y * side + v.up.y * c, v.pos.z + v.right.z * side + v.up.z * c); this.g.vehicles.kick(v, A, B); } else this.g.vehicles.kick(v, A); }
  }
  /** The solver reported a real contact with a standing prop. */
  private touched(i: number, o: ColliderRef, speed: number): void {
    if (this.state[i] !== STAND || speed < 2) return; const d = this.kinds[this.type[i]].def;
    if (o.kind === 'debris') {
      const r = this.rigid[o.index]; if (!r?.on || r.shrink > 0) return; const eff = speed * clamp(Math.sqrt(r.mass / 230), .16, 1.7);
      if (eff > d.breakSpeed * .85) this.queue(Job.Break, 0, i, 0, 0, 0, r.vel.x * .8, 1.5, r.vel.z * .8, eff, o.until > this.g.time.now ? o.instigator : 0);
    } else if (o.kind === 'vehicle') {
      const v = o.vehicle, eff = speed * this.massK(v.def.handling.mass * v.mods.mass) * Math.max(1, v.mods.ram); if (eff > d.breakSpeed) this.queue(Job.Break, 0, i, 0, 0, 0, v.preVel.x * .8, 1.5, v.preVel.z * .8, eff, this.owner(v));
    }
  }

  /** Something heavy came down: dust, a clang, a shudder. */
  private thud(i: number, speed: number, at: V3): void {
    const r = this.rigid[i]; if (!r?.on || r.mass < 60 || speed < 4.5 || r.thud > this.clock) return; r.thud = this.clock + .3; const k = clamp((speed / 14) * Math.sqrt(r.mass / 200), .25, 1.6), d = r.kind >= 0 ? this.kinds[r.kind].def : null, tall = !!d?.topple;
    this.g.fx?.burst('dust', at, { power: k }); this.g.fx?.shake(k * .22, at); if (d?.material === 'metal') this.g.fx?.burst('sparks', at, { power: k * .6 }); if (d?.material === 'plant') this.g.fx?.burst('leaves', at, { power: k * 1.5, size: 1.3 });
    this.g.audio?.play(d?.material === 'plant' ? 'wood' : tall ? 'pole' : 'debris', { pos: at, vol: clamp(k, .3, 1), rate: tall ? .8 : 1 });
  }

  // ================================================================== breaking
  smash(i: number, vel: V3, force: number, by: ActorId): void { if (i >= 0 && i < this.n && this.state[i] === STAND) { copy3(P, vel); this.fell(i, P, Math.max(this.kinds[this.type[i]].def.breakSpeed, force * 16), by, false); } }
  smashInRadius(pos: V3, r: number, power: number, by: ActorId): number {
    let hits = 0; const R = r + 1.5, x0 = Math.floor((pos.x - R) / CELL), x1 = Math.floor((pos.x + R) / CELL), z0 = Math.floor((pos.z - R) / CELL), z1 = Math.floor((pos.z + R) / CELL);
    for (let ix = x0; ix <= x1; ix++) for (let iz = z0; iz <= z1; iz++) {
      const l = this.grid.get(key(ix, iz)); if (!l) continue;
      for (let q = 0; q < l.length; q++) {
        const i = l[q]; if (this.state[i] !== STAND) continue; const o = i * 4, k = this.kinds[this.type[i]], s = this.size[i], dx = this.pos[o] - pos.x, dz = this.pos[o + 2] - pos.z, y0 = this.pos[o + 1], dy = pos.y < y0 ? y0 - pos.y : Math.max(0, pos.y - y0 - k.height * s), flat = Math.max(0, Math.hypot(dx, dz) - k.radius * s * .8), d = Math.hypot(flat, dy);
        if (d > r) continue; const near = 1 - d / r, eff = power * (.55 + .9 * near); if (eff < k.def.breakSpeed * .62) continue;
        const h = Math.hypot(dx, dz) || 1, push = power * (.35 + near); hits++; const vx = (dx / h) * push, vz = (dz / h) * push, vy = 1 + power * .28 * near;
        if (k.def.effect === 'explode' || this.fresh > 26) this.queue(Job.Break, .05 + d * .022 + this.g.rng.next() * .05, i, 0, 0, 0, vx, vy, vz, eff, by); else { set3(P, vx, vy, vz); this.fell(i, P, eff, by, false); }
      }
    }
    return hits;
  }
  private queue(job: Job, t: number, i: number, x: number, y: number, z: number, vx: number, vy: number, vz: number, k: number, by: ActorId): void {
    let s: Later | null = null; for (const l of this.later) { if (!l.on) { s = s ?? l; } else if (job === Job.Break && l.job === job && l.i === i) return; } if (!s) return;
    s.on = true; s.job = job; s.t = t; s.i = i; s.x = x; s.y = y; s.z = z; s.vx = vx; s.vy = vy; s.vz = vz; s.k = k; s.by = by;
  }
  private run(l: Later): void {
    set3(P, l.vx, l.vy, l.vz);
    if (l.job === Job.Break) { if (this.state[l.i] === STAND) this.fell(l.i, P, l.k, l.by, false); return; }
    set3(B, l.x, l.y, l.z);
    if (l.job === Job.Boom) { const b = this.kinds[this.type[l.i]].def.blast ?? [9, 9]; this.g.physics.explode(B, b[0], b[1], l.by); this.g.fx?.shake(.25 + b[1] * .02, B); }
    else this.g.fx?.burst('sparks', B, { vel: P, power: l.k, count: Math.round(10 + 14 * l.k) });
  }

  /** Take one prop down. vel = speed of what hit it, eff = effective closing speed, shoved = only pushed loose. */
  private fell(i: number, vel: V3, eff: number, by: ActorId, shoved: boolean): void {
    const g = this.g, o = i * 4, k = this.kinds[this.type[i]], d = k.def, s = this.size[i], x = this.pos[o], y = this.pos[o + 1], z = this.pos[o + 2], head = this.pos[o + 3], rng = g.rng, vx = vel.x, vy = vel.y, vz = vel.z, sp = Math.hypot(vx, vz);
    this.state[i] = GONE; this.cols[i].setEnabled(false); this.gone.push(i); this.smashed++; this.dirty = true; (g.gfx as any)?.lampsOff?.(i);
    const crowded = this.fresh > 30, flat = sp > .5 ? 1 / sp : 0, dx = vx * flat, dz = vz * flat, whole = !crowded || d.topple;
    if (d.topple && !(eff > 44 && k.pieces.length > 2 && rng.chance(.3))) {
      // hinge at the foot: the top goes over in the direction of the hit, a fast hit also throws the whole thing
      const lean = sp > .5 ? 1 : 0, a = rng.next() * 6.283, tx = lean ? dx : Math.cos(a), tz = lean ? dz : Math.sin(a), hy = d.half.y * s, throwK = clamp((sp - 9) / 30, 0, 1), w = clamp(.75 + sp * .045, .8, 2.6) * Math.min(1, 4 / hy + .35), carry = Math.max(0, w * hy * .55 * (1 - throwK) + sp * .62 * throwK);
      const r = this.whole(i, k, by, 11); if (r) { set3(A, tx * carry, 1 + throwK * 4.2, tz * carry); r.body.setLinvel(A, true); set3(W, tz * w * (1 + throwK), rng.range(-.5, .5) * (1 + throwK * 2), -tx * w * (1 + throwK)); r.body.setAngvel(W, true); r.grace = .55; }
    } else if (k.pieces.length === 0 || shoved || (whole && eff < d.breakSpeed * d.whole)) {
      const r = this.whole(i, k, by, SMASH.life); if (r) { const light = clamp(60 / d.mass, .25, 1.1); set3(A, vx * lerp(.75, 1.05, rng.next()) + rng.range(-1, 1) * sp * .10 * light, shoved ? .6 : 1.2 + sp * .16 * light, vz * lerp(.75, 1.05, rng.next()) + rng.range(-1, 1) * sp * .10 * light); r.body.setLinvel(A, true); const w = shoved ? .8 : clamp(sp * .4, 2, 13) * Math.min(1, light + .2); set3(W, dz * w + rng.range(-.4, .4) * w, rng.range(-.7, .7) * w, -dx * w + rng.range(-.4, .4) * w); r.body.setAngvel(W, true); r.grace = shoved ? 0 : .5; }
    } else this.shatter(k, i, x, y, z, quatFromHeading(TQ, head), s, vx, vy, vz, by, this.tint[i * 3], this.tint[i * 3 + 1], this.tint[i * 3 + 2]);
    this.extras(k, i, x, y, z, s, vx, vy, vz, sp, by, shoved);
    g.events.emit('smash', { type: d.id, value: d.value, force: clamp(.4 + eff / 25, .5, 3), pos: v3(x, y + d.half.y * s, z), vel: v3(vx, vy, vz), material: d.material, big: d.value >= 180 || d.mass >= 200, instigator: by });
  }
  /** Every piece leaves where it stood, with the speed of the hit plus its own ideas. High parts lag, so they rain over the car. */
  private shatter(k: Kind, i: number, x: number, y: number, z: number, q: Q4, s: number, vx: number, vy: number, vz: number, by: ActorId, cr: number, cg: number, cb: number): void {
    const d = k.def, n = k.pieces.length, rng = this.g.rng, sp = Math.hypot(vx, vz), max = this.fresh > 34 ? 2 : this.fresh > 20 ? 4 : n, qx = q.x, qy = q.y, qz = q.z, qw = q.w; let made = 0;
    for (let e = 0; e < n && made < max; e++) {
      const c = k.pieces[(e + i) % n]; if (max < n && c.size < .35) continue; TQ.x = qx; TQ.y = qy; TQ.z = qz; TQ.w = qw; rotate(A, TQ, c.off); const up = clamp(c.off.y / Math.max(.5, k.height), 0, 1), ox = A.x, oz = A.z;
      const r = this.spawn(c, x + ox * s, y + A.y * s + .03, z + oz * s, TQ, s, by); if (!r) break; made++; this.setMass(r, Math.max(2, (d.mass / n) * clamp(c.size, .5, 1.4))); r.r = cr; r.g = cg; r.b = cb;
      const f = lerp(1.08, .50, up) * rng.range(.72, 1.08), side = rng.range(-1, 1) * (1.2 + sp * .13), l = Math.hypot(ox, oz) + .3, out = 1.2 + sp * .07;
      set3(A, vx * f + (ox / l) * out - (vz / (sp || 1)) * side, vy * .5 + 1.4 + sp * .075 * (1 + up) + rng.next() * (1.5 + sp * .05), vz * f + (oz / l) * out + (vx / (sp || 1)) * side); r.body.setLinvel(A, true);
      const w = clamp(2 + sp * .32, 2, 15) * (.5 + rng.next()) / Math.max(.7, c.size); set3(W, rng.range(-w, w), rng.range(-w, w), rng.range(-w, w)); r.body.setAngvel(W, true);
    }
    this.fresh += made;
  }
  /** Loose bits, jets, sparks, bangs. Bursts of splinters, papers, leaves and the visible water come from the fx module, which listens to 'smash'. */
  private extras(k: Kind, i: number, x: number, y: number, z: number, s: number, vx: number, vy: number, vz: number, sp: number, by: ActorId, shoved: boolean): void {
    const d = k.def, rng = this.g.rng, mid = y + d.half.y * s;
    if (!shoved) for (const [name, cnt] of d.bits) for (let e = 0; e < cnt; e++) {
      const h = d.half; if (this.fresh > 40 && e > 2) break; this.fling(name, x + rng.range(-h.x, h.x) * .8, y + .3 + rng.next() * h.y * 1.4, z + rng.range(-h.x, h.x) * .8, vx * rng.range(.45, 1.05) + rng.range(-1, 1) * (1.5 + sp * .16), 2 + rng.next() * (3 + sp * .10) + Math.max(0, vy) * .4, vz * rng.range(.45, 1.05) + rng.range(-1, 1) * (1.5 + sp * .16));
    }
    set3(B, x, mid, z); set3(A, vx * .5, 2, vz * .5);
    switch (d.effect) {
      case 'hydrant': { const j = this.jets.find((q) => !q.on) ?? this.jets[0]; j.on = true; j.x = x; j.y = y; j.z = z; j.t = 8; break; }
      case 'explode': if (!shoved) this.queue(Job.Boom, sp > 4 ? .07 : .02, i, x + vx * .06, mid, z + vz * .06, 0, 0, 0, 1, by); break;
      case 'sparks': if (d.topple) this.queue(Job.Spark, .12, i, x + vx * .05, y + d.half.y * 1.9, z + vz * .05, vx * .3, 1, vz * .3, 1, by); break; // the head shorts out as it starts to fall
    }
  }

  // ================================================================== debris: real bodies
  private shapeOf(p: Piece, s: number): RAPIER.Shape {
    if (p.solid && s === 1) return p.solid; const R = this.g.physics.R, h = p.half, k = .94 * s, m = .035; let c: RAPIER.Shape;
    if (p.shape === 'ball') c = new R.Ball(h.x * s); else if (p.shape === 'box') c = new R.Cuboid(Math.max(m, h.x * k), Math.max(m, h.y * k), Math.max(m, h.z * k));
    else c = p.shape === 'cyl' ? new R.Cylinder(Math.max(m, h.y * k), Math.max(h.x, h.z) * k) : p.shape === 'cylx' ? new R.Cylinder(Math.max(m, h.x * k), Math.max(h.y, h.z) * k) : new R.Cylinder(Math.max(m, h.z * k), Math.max(h.x, h.y) * k);
    if (s === 1) p.solid = c; return c;
  }
  private free(): Rigid | null {
    let best: Rigid | null = null, score = -1; const c = this.camAt;
    for (const r of this.rigid) {
      if (!r.on) return r; let s = r.age / r.life + (r.sleep ? .5 : 0) - Math.min(.3, r.mesh.size * .1); if (r.age < .4) s -= 2;
      if (this.draw) { const x = r.p.x - c.x, z = r.p.z - c.z; if (x * this.camDir.x + z * this.camDir.z < -2) s += 2; } if (s > score) { score = s; best = r; }
    }
    if (best) this.retire(best); return best;
  }
  /** Wake a pooled body as a copy of `p`, mesh origin at x y z. */
  private spawn(p: Piece, x: number, y: number, z: number, q: Q4, s: number, by: ActorId): Rigid | null {
    const r = this.free(); if (!r) return null; const b = r.body, half = Math.SQRT1_2;
    r.on = true; r.mesh = p; r.kind = -1; r.prop = -1; r.age = 0; r.life = SMASH.life * (.8 + this.g.rng.next() * .4); r.shrink = 0; r.glow = 1; r.cool = .25; r.grace = 0; r.hard = false; r.sleep = false; r.scale = s; r.r = r.g = r.b = 1; r.by = by; r.dx = r.dy = r.dz = 0;
    r.ref.instigator = by; r.ref.until = this.g.time.now + SMASH.credit; r.half.x = p.half.x * s; r.half.y = p.half.y * s; r.half.z = p.half.z * s;
    r.col.setShape(this.shapeOf(p, s)); if (p.shape === 'cylx') r.col.setRotationWrtParent({ x: 0, y: 0, z: half, w: half }); else if (p.shape === 'cylz') r.col.setRotationWrtParent({ x: half, y: 0, z: 0, w: half }); else r.col.setRotationWrtParent(IDQ);
    r.col.setCollisionGroups(p.size > .7 ? this.hard() : this.soft()); r.col.setFriction(p.shape === 'box' ? .65 : .4);
    set3(r.p, x, y, z); copy3(r.pp, r.p); r.q.x = r.pq.x = q.x; r.q.y = r.pq.y = q.y; r.q.z = r.pq.z = q.z; r.q.w = r.pq.w = q.w; b.setEnabled(true); b.setTranslation(r.p, true); b.setRotation(r.q, true); set3(r.vel, 0, 0, 0); return r;
  }
  private setMass(r: Rigid, kg: number): void { r.mass = kg; r.col.setMass(kg); }
  /** The whole prop as one body. */
  private whole(i: number, k: Kind, by: ActorId, life: number): Rigid | null {
    const s = this.size[i], o = i * 4, h = k.def.half; let p = this.pieces.get('=' + k.def.id);
    if (!p) this.pieces.set('=' + k.def.id, (p = { name: k.def.mesh, mesh: k.mesh, batch: null, off: v3(), half: v3(h.x, h.y, h.z), shape: k.def.shape, solid: null, size: Math.hypot(h.x, h.y, h.z) }));
    const r = this.spawn(p, this.pos[o], this.pos[o + 1] + h.y * s + .04, this.pos[o + 2], quatFromHeading(TQ, this.pos[o + 3]), s, by); if (!r) return null;
    r.kind = k.i; r.prop = i; r.dy = -h.y * s; r.life = life; r.r = this.tint[i * 3]; r.g = this.tint[i * 3 + 1]; r.b = this.tint[i * 3 + 2]; this.setMass(r, k.def.mass * s); this.fresh += 1; return r;
  }
  private retire(r: Rigid): void { if (!r.on) return; r.on = false; r.body.setEnabled(false); r.ref.instigator = 0; r.ref.until = 0; }
  debris(mesh: string, pos: V3, rot: Q4, vel: V3, spin: V3, by: ActorId, opts?: { tint?: number; life?: number; mass?: number; half?: V3 }): void {
    const p = this.piece(mesh); if (opts?.half && !p.mesh) { p.half.x = opts.half.x; p.half.y = opts.half.y; p.half.z = opts.half.z; }
    TQ.x = rot.x; TQ.y = rot.y; TQ.z = rot.z; TQ.w = rot.w; const r = this.spawn(p, pos.x, pos.y, pos.z, TQ, 1, by); if (!r) return; this.setMass(r, opts?.mass ?? Math.max(2, p.size * 22)); if (opts?.life) r.life = opts.life;
    if (opts?.tint !== undefined) { const c = lin(opts.tint, this.col); r.r = c.r; r.g = c.g; r.b = c.b; } r.body.setLinvel(vel, true); r.body.setAngvel(spin, true); this.fresh += 1;
  }
  /** Cars push loose things away without feeling them. Whole props that are hit again burst. */
  private stepRigid(dt: number): void {
    const F = this.fast, now = this.g.time.now, rng = this.g.rng;
    for (const r of this.rigid) {
      if (!r.on) continue; r.age += dt; r.cool -= dt;
      if (r.kind >= 0 && r.grace > 0 && (r.grace -= dt) <= 0) { if (r.mass >= 55 && !this.near(r)) { r.hard = true; r.col.setCollisionGroups(this.heavy()); } else if (r.mass >= 55) r.grace = .2; }
      if (r.age > r.life) { r.shrink = (r.age - r.life) / SMASH.fade; if (r.shrink >= 1) { this.retire(r); continue; } }
      if (r.cool > 0 || r.shrink > 0) continue;
      for (let e = 0; e < F.length; e++) {
        const v = F[e], dx = r.p.x - v.pos.x, dz = r.p.z - v.pos.z, reach = v.def.half.z * v.mods.scale + Math.max(r.half.x, r.half.y, r.half.z) + 1.2; if (dx * dx + dz * dz > reach * reach) continue;
        const H = v.def.half, m = v.mods.scale, dy = r.p.y - v.pos.y - H.y * m; rotate(A, r.q, UPV); const lx = dx * v.right.x + dz * v.right.z, lz = dx * v.fwd.x + dz * v.fwd.z, ax = Math.abs(A.x * v.right.x + A.z * v.right.z), az = Math.abs(A.x * v.fwd.x + A.z * v.fwd.z), low = Math.min(r.half.x, r.half.z);
        const ex = H.x * m + low + Math.max(0, r.half.y - low) * ax, ez = H.z * m + low + Math.max(0, r.half.y - low) * az + v.speed * dt; if (Math.abs(lx) > ex || Math.abs(lz) > ez || Math.abs(dy) > H.y * m + .5 + low) continue;
        const rx = v.vel.x - r.vel.x, rz = v.vel.z - r.vel.z, rel = Math.hypot(rx, rz); if (rel < 4 || rx * dx + rz * dz < -.5) continue; const by = this.owner(v), kg = v.def.handling.mass * v.mods.mass;
        r.cool = .3; r.by = by; r.ref.instigator = by; r.ref.until = now + SMASH.credit; const k = r.kind >= 0 ? this.kinds[r.kind] : null;
        if (r.mass > 25) { const f = -(r.mass / (r.mass + kg)) * .4 * kg / Math.max(1, v.mods.ram); set3(B, rx * f, 0, rz * f); this.g.vehicles.kick(v, B); }
        if (k && k.pieces.length && rel * this.massK(kg) > k.def.breakSpeed * .8) { rotate(B, r.q, set3(B, r.dx, r.dy, r.dz)); const x = r.p.x + B.x, y = r.p.y + B.y, z = r.p.z + B.z, i = r.prop; TQ.x = r.q.x; TQ.y = r.q.y; TQ.z = r.q.z; TQ.w = r.q.w; const s = r.scale, cr = r.r, cg = r.g, cb = r.b; this.retire(r); this.shatter(k, i, x, y, z, TQ, s, v.vel.x, 1, v.vel.z, by, cr, cg, cb); set3(B, r.p.x, r.p.y, r.p.z); set3(A, v.vel.x * .4, 2, v.vel.z * .4); this.g.fx?.burst(k.def.material === 'plant' ? 'leaves' : k.def.material === 'wood' ? 'splinters' : 'metal', B, { vel: A, power: .8 }); break; }
        const side = Math.sign(lx || rng.next() - .5) * (1 + rel * .16); set3(B, v.vel.x * rng.range(.82, 1.12) + v.right.x * side, 1.6 + rel * rng.range(.05, .13), v.vel.z * rng.range(.82, 1.12) + v.right.z * side); r.body.setLinvel(B, true);
        const w = clamp(rel * .35, 2, 13) / Math.max(.8, r.mesh.size); set3(W, rng.range(-w, w), rng.range(-w, w), rng.range(-w, w)); r.body.setAngvel(W, true); r.sleep = false; break;
      }
    }
  }
  private near(r: Rigid): boolean { for (const v of this.g.vehicles?.list ?? []) if (Math.hypot(v.pos.x - r.p.x, v.pos.z - r.p.z) < 2.2 + Math.min(4, r.half.y)) return true; return false; }

  // ================================================================== debris: cheap little bits
  private fling(mesh: string, x: number, y: number, z: number, vx: number, vy: number, vz: number): void {
    const l = this.light[this.lightAt]; this.lightAt = (this.lightAt + 1) % LIGHT; const p = this.piece(mesh), rng = this.g.rng; l.on = true; l.piece = p; l.age = 0; l.life = rng.range(3.5, 6); l.rest = false; l.rad = p.shape === 'ball' ? p.half.x : Math.min(p.half.x, p.half.y, p.half.z) + .02; l.floaty = mesh === 'd_paper'; l.roll = p.shape === 'ball' || mesh === 'd_can' || mesh === 'd_wheel';
    set3(l.p, x, y, z); set3(l.v, vx, vy, vz); const w = l.floaty ? 6 : 14; set3(l.w, rng.range(-w, w), rng.range(-w, w), rng.range(-w, w)); const a = rng.next() * 6.28; l.q.x = 0; l.q.y = Math.sin(a / 2); l.q.z = 0; l.q.w = Math.cos(a / 2);
    const c = lin(mesh === 'd_fruit' ? rng.pick(FRUIT) : mesh === 'd_can' ? rng.pick(CANS) : WHITE, this.col); l.r = c.r; l.g = c.g; l.b = c.b;
  }
  private stepLight(dt: number): void {
    const wd = this.g.world, G = this.g.physics.gravity; let n = 0;
    for (const l of this.light) {
      if (!l.on) continue; n++; l.age += dt; if (l.age > l.life + SMASH.fade) { l.on = false; continue; } if (l.rest) continue; const p = l.p, v = l.v;
      if (l.floaty) { const k = Math.exp(-1.6 * dt); v.x *= k; v.z *= k; v.y = Math.max(-1.6, v.y - 9 * dt); v.x += Math.sin(l.age * 5 + l.life * 9) * 3 * dt; } else v.y -= G * dt;
      p.x += v.x * dt; p.y += v.y * dt; p.z += v.z * dt; const gy = (wd?.groundY ? wd.groundY(p.x, p.z) : 0) + l.rad;
      if (p.y < gy) {
        if (p.y < gy - 1.5) { l.on = false; continue; } p.y = gy; if (v.y < -2 && !l.floaty) { v.y *= -.38; v.x *= .82; v.z *= .82; l.w.x *= .6; l.w.y *= .6; l.w.z *= .6; } else { v.y = 0; const f = Math.exp(-(l.roll ? .7 : l.floaty ? 6 : 5) * dt); v.x *= f; v.z *= f; if (l.roll) { set3(l.w, v.z / l.rad, l.w.y * .95, -v.x / l.rad); } else { l.w.x *= f; l.w.y *= f; l.w.z *= f; if (Math.hypot(v.x, v.z) < .25) this.settle(l); } }
      }
      const a = Math.hypot(l.w.x, l.w.y, l.w.z); if (a > .01) { const h = a * dt * .5, s = Math.sin(h) / a; TQ.x = l.w.x * s; TQ.y = l.w.y * s; TQ.z = l.w.z * s; TQ.w = Math.cos(h); qmul(l.q, TQ, l.q); const m = 1 / Math.hypot(l.q.x, l.q.y, l.q.z, l.q.w); l.q.x *= m; l.q.y *= m; l.q.z *= m; l.q.w *= m; }
    }
    this.stats.light = n;
  }
  /** Lie flat, so nothing stops balancing on a corner. */
  private settle(l: Light): void { l.rest = true; const yaw = Math.atan2(2 * (l.q.w * l.q.y + l.q.x * l.q.z), 1 - 2 * (l.q.y * l.q.y + l.q.x * l.q.x)), h = l.piece.half, flat = h.z < h.y; if (flat) { quatFromHeading(TQ, yaw); qmul(l.q, TQ, { x: Math.SQRT1_2, y: 0, z: 0, w: Math.SQRT1_2 }); } else quatFromHeading(l.q, yaw); }

  // ================================================================== water and wind
  private stepJets(dt: number): void {
    for (const j of this.jets) {
      if (!j.on) continue; j.t -= dt; if (j.t <= 0) { j.on = false; continue; } const k = Math.min(1, j.t / 2);
      for (const v of this.g.vehicles?.list ?? []) { const h = Math.hypot(v.pos.x - j.x, v.pos.z - j.z), y = v.pos.y - j.y; if (h < 2.2 && y < 4 && y > -1) { const kg = v.def.handling.mass * v.mods.mass; set3(A, 0, kg * 30 * dt * k * (1 - y / 4), 0); set3(B, j.x, v.pos.y + .3, j.z); this.g.vehicles.kick(v, A, B); } }
    }
  }
  private stepWind(dt: number): void {
    const w = this.g.sky?.w; if (!w || w.storm < .4 || !this.windy.length) return; if ((this.windT -= dt) > 0) return; this.windT = .3 + this.g.rng.next() * .5;
    const p = this.g.vehicles?.player?.pos, gust = w.storm * (.7 + .4 * w.wind), a = .7 + Math.sin(this.clock * .05) * .5; if (!p) return;
    for (let t = 0; t < 10; t++) {
      const i = this.windy[Math.floor(this.g.rng.next() * this.windy.length)], o = i * 4; if (this.state[i] !== STAND) continue; const d = this.kinds[this.type[i]].def, x = this.pos[o] - p.x, z = this.pos[o + 2] - p.z, r2 = x * x + z * z;
      if (d.windTopple! > gust || r2 > 140 * 140 || r2 < 25) continue; const s = 4 + 9 * (gust - d.windTopple!) + (d.mass < 50 ? 4 : 0); set3(P, Math.cos(a) * s, .5, Math.sin(a) * s); this.fell(i, P, Math.max(d.push, d.breakSpeed * .9), 0, !d.topple && d.mass > 20); return;
    }
  }

  // ================================================================== after the physics step
  postPhysics(dt: number): void {
    let n = 0;
    for (const r of this.rigid) {
      if (!r.on) continue; n++; copy3(r.pp, r.p); r.pq.x = r.q.x; r.pq.y = r.q.y; r.pq.z = r.q.z; r.pq.w = r.q.w; const b = r.body; r.sleep = b.isSleeping(); if (r.sleep) { set3(r.vel, 0, 0, 0); if (r.age < r.life - 3 && r.kind < 0) r.age = Math.max(r.age, r.life - 5); continue; }
      b.translation(r.p); b.rotation(r.q); b.linvel(r.vel); if (r.p.y < -60 || !(r.p.y < 900)) this.retire(r);
    }
    this.stats.rigid = n; this.stepLight(dt);
  }

  // ================================================================== drawing
  update(_dt: number, _real: number, alpha: number): void {
    if (!this.draw) return; const cam = this.g.gfx.camera; cam.updateMatrixWorld(); const e = cam.matrixWorld.elements, f = set3(B, -e[8], -e[9], -e[10]); let moved = this.dirty;
    for (const k of this.kinds) k.dyn = 0; for (const r of this.rigid) if (r.on && r.kind >= 0) this.kinds[r.kind].dyn++; for (const k of this.kinds) if (k.dyn !== k.wasDyn) { k.wasDyn = k.dyn; moved = true; }
    const dx = e[12] - this.camAt.x, dy = e[13] - this.camAt.y, dz = e[14] - this.camAt.z; if (dx * dx + dy * dy + dz * dz > 9 || f.x * this.camDir.x + f.y * this.camDir.y + f.z * this.camDir.z < .9976) moved = true;
    if (moved) { set3(this.camAt, e[12], e[13], e[14]); copy3(this.camDir, f); this.refresh(cam); this.dirty = false; }
    this.drawLoose(alpha); this.drawSignals(moved);
  }
  /** Rebuild the lists of standing props: [falling ones][near, with shadow and reflection][far, in view]. */
  private refresh(cam: THREE.PerspectiveCamera): void {
    const c = this.camAt, d = this.camDir, l = Math.hypot(d.x, d.z), fx = l > .01 ? d.x / l : 0, fz = l > .01 ? d.z / l : -1, qx = c.x + fx * 37, qz = c.z + fz * 37, half = Math.atan(Math.tan((cam.fov * Math.PI) / 360) * Math.max(1, cam.aspect)) + .16 + (l < .75 ? 1.2 * (1 - l) : 0), sa = Math.sin(Math.min(1.5, half)), ca = Math.cos(Math.min(1.5, half)), st = ++this.seen, cr = VCELL * .71 + 4; let drawn = 0;
    for (const k of this.kinds) { if (k.main) { if (!k.main.im) { k.main.grow(Math.min(k.count, 220) + 6); k.near!.grow(Math.min(k.count, 90) + 6); k.lod?.grow(Math.min(k.count, 160) + 4); } k.main.n = k.dyn; k.near!.n = k.dyn; if (k.lod) k.lod.n = 0; } }
    for (let pass = 0; pass < 2; pass++) for (const v of this.view.values()) {
      const ox = v.x - (pass ? c.x : qx), oz = v.z - (pass ? c.z : qz), r = Math.hypot(ox, oz); if (r > (pass ? 420 : NEAR) + cr) continue;
      if (pass && r > cr) { const al = ox * fx + oz * fz, sd = Math.abs(ox * fz - oz * fx); if (sd * ca - al * sa > cr) continue; }
      for (const i of v.list) {
        if (this.state[i] !== STAND || this.stamp[i] === st) continue; const o = i * 4, k = this.kinds[this.type[i]]; if (!k.main) continue; const x = this.pos[o] - c.x, z = this.pos[o + 2] - c.z, r2 = x * x + z * z; if (r2 > k.cull2) continue;
        if (!pass) { const a = this.pos[o] - qx, b = this.pos[o + 2] - qz; if (a * a + b * b > NEAR * NEAR) continue; this.put(k.near!, i, 0); }
        const edge = r2 / k.cull2, shrink = edge > .85 ? (edge - .85) / .15 : 0; this.stamp[i] = st; this.put(pass && k.lod && r2 > LOD_AT * LOD_AT ? k.lod : k.main, i, shrink); drawn++;
      }
    }
    for (const k of this.kinds) if (k.main) { k.main.flush(k.dyn); k.near!.flush(k.dyn); k.lod?.flush(); } this.stats.drawn = drawn;
  }
  private put(b: Batch, i: number, shrink: number): void { const t = i * 3, o = b.add(this.tint[t], this.tint[t + 1], this.tint[t + 2], 1, 0, shrink, (i * .618) % 1), m = b.M, s = this.mats, a = i * 16; for (let e = 0; e < 16; e++) m[o + e] = s[a + e]; }
  private drawLoose(alpha: number): void {
    for (const p of this.pieces.values()) if (p.batch) p.batch.n = 0; const at = this.dynAt; at.length = this.kinds.length; at.fill(0);
    for (const r of this.rigid) {
      if (!r.on) continue; const a = r.pp, b = r.p, q = r.pq, w = r.q, k = 1 - alpha, sg = q.x * w.x + q.y * w.y + q.z * w.z + q.w * w.w < 0 ? -1 : 1; TQ.x = q.x * k + w.x * alpha * sg; TQ.y = q.y * k + w.y * alpha * sg; TQ.z = q.z * k + w.z * alpha * sg; TQ.w = q.w * k + w.w * alpha * sg; const l = 1 / (Math.hypot(TQ.x, TQ.y, TQ.z, TQ.w) || 1); TQ.x *= l; TQ.y *= l; TQ.z *= l; TQ.w *= l;
      let x = a.x * k + b.x * alpha, y = a.y * k + b.y * alpha, z = a.z * k + b.z * alpha; const s = r.scale * (1 - Math.min(1, r.shrink));
      if (r.kind >= 0) {
        const K = this.kinds[r.kind]; if (!K.main) continue; rotate(A, TQ, set3(A, r.dx, r.dy * (1 - Math.min(1, r.shrink)), r.dz)); x += A.x; y += A.y; z += A.z; const on = K.def.effect === 'sparks' ? (r.age > .75 ? 0 : (Math.sin(r.age * 71) > 0 ? 1 : .1) * (1 - r.age)) : 1, n = at[r.kind]++;
        for (const B2 of [K.main, K.near!]) { const c = n * 3, f = n * 4; B2.C[c] = r.r; B2.C[c + 1] = r.g; B2.C[c + 2] = r.b; B2.F[f] = on; B2.F[f + 1] = 0; B2.F[f + 2] = 0; B2.F[f + 3] = 0; B2.pose(n * 16, x, y, z, TQ.x, TQ.y, TQ.z, TQ.w, s); }
      } else if (r.mesh.batch) { const t = r.mesh.batch, o = t.add(r.r, r.g, r.b, r.age > .6 ? .12 : 1, 0, 0, 0); t.pose(o, x, y, z, TQ.x, TQ.y, TQ.z, TQ.w, s); }
    }
    for (const l of this.light) if (l.on && l.piece.batch) { const t = l.piece.batch, o = t.add(l.r, l.g, l.b, .5, 0, 0, 0); t.pose(o, l.p.x, l.p.y, l.p.z, l.q.x, l.q.y, l.q.z, l.q.w, l.age > l.life ? Math.max(0, 1 - (l.age - l.life) / SMASH.fade) : 1); }
    for (const p of this.pieces.values()) { const t = p.batch; if (t && (t.n > 0 || t.shown > 0)) t.flush(); }
    for (let i = 0; i < this.kinds.length; i++) if (at[i]) { const K = this.kinds[i]; this.head(K.main!, at[i]); this.head(K.near!, at[i]); }
  }
  private dynAt: number[] = [];
  /** Upload only the first n instances (the moving ones). */
  private head(b: Batch, n: number): void { const im = b.im!, f = im.geometry.attributes.iFx as THREE.InstancedBufferAttribute; for (const [a, w] of [[im.instanceMatrix, 16], [im.instanceColor!, 3], [f, 4]] as const) { a.addUpdateRange(0, n * w); a.needsUpdate = true; } }

  /** Traffic lights show what the drivers see. */
  private drawSignals(moved: boolean): void {
    if ((this.lensT -= 1) > 0 && !moved) return; this.lensT = 8; const k = this.kinds.find((q) => q.def.id === 'trafficlight'); if (!k?.mesh || !this.mesh('d_lens_r')) return; if (!this.signals) this.link(k);
    if (!this.lens.length) for (const c of 'gar') this.lens.push(new Batch(this.draw!, this.mesh('d_lens_' + c)!, false, true)); for (const b of this.lens) b.n = 0;
    const heads: number[][] = k.mesh.meta.heads ?? [], t = this.clock;
    for (const s of this.signals!) {
      const i = s.i, o = i * 4; if (this.state[i] !== STAND) continue; const x = this.pos[o], y = this.pos[o + 1], z = this.pos[o + 2], a = this.pos[o + 3], dx = x - this.camAt.x, dz = z - this.camAt.z; if (dx * dx + dz * dz > k.cull2) continue;
      const c = (t + s.phase * 7) % 14, st = s.group >= 0 && this.g.world?.signal ? this.g.world.signal(s.group, s.phase) : c < 6 ? 'go' : c < 7.5 ? 'slow' : 'stop', n = st === 'go' ? 0 : st === 'slow' ? 1 : 2, b = this.lens[n], sz = this.size[i], sa = Math.sin(a), ca = Math.cos(a); quatFromHeading(TQ, a);
      for (const h of heads) { const hx = h[0] * sz, hy = (h[1] + (n - 1) * .41 * h[3]) * sz, hz = (h[2] - .18 * h[3]) * sz, q = b.add(1, 1, 1, 1, 0, 0, 0); b.pose(q, x + hx * ca + hz * sa, y + hy, z - hx * sa + hz * ca, TQ.x, TQ.y, TQ.z, TQ.w, h[3] * sz); }
    }
    for (const b of this.lens) b.flush();
  }
  private link(k: Kind): void {
    this.signals = []; const lanes = this.g.world?.lanes ?? [];
    for (let i = 0; i < this.n; i++) {
      if (this.type[i] !== k.i) continue; const o = i * 4, x = this.pos[o], z = this.pos[o + 2], fx = Math.sin(this.pos[o + 3]), fz = Math.cos(this.pos[o + 3]); let best = 34, g = -1, ph = i % 2; // drivers come from the front, so they travel along +z of the prop
      for (const l of lanes) { if (l.signal < 0 || l.pts.length < 2) continue; const e = l.pts[l.pts.length - 1], b = l.pts[l.pts.length - 2], ex = e.x - b.x, ez = e.z - b.z, m = Math.hypot(ex, ez) || 1; if ((ex * fx + ez * fz) / m < .75) continue; const d = Math.hypot(e.x - x, e.z - z); if (d < best) { best = d; g = l.signal; ph = l.signalPhase; } }
      this.signals.push({ i, group: g, phase: ph });
    }
  }

  // ================================================================== start again
  restore(): void {
    for (const i of this.gone) { this.state[i] = STAND; this.cols[i].setEnabled(true); } if (this.gone.length) { (this.g.gfx as any)?.lampsRestore?.(); this.dirty = true; } this.gone.length = 0; this.smashed = 0;
    for (const r of this.rigid) this.retire(r); for (const l of this.light) l.on = false; for (const l of this.later) l.on = false; for (const j of this.jets) j.on = false; this.fresh = 0; this.windT = 1;
  }
  reset(): void { if (this.gone.length || this.smashed) this.restore(); this.clock = 0; }
  /** For tests and the debug API. */
  isStanding(i: number): boolean { return this.state[i] === STAND; }
  get loose(): readonly { on: boolean; p: V3; vel: V3; kind: number; age: number; by: ActorId; mass: number }[] { return this.rigid; }
}
const set3 = (o: V3, x: number, y: number, z: number): V3 => { o.x = x; o.y = y; o.z = z; return o; };
const copy3 = (o: V3, a: V3): V3 => { o.x = a.x; o.y = a.y; o.z = a.z; return o; };
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

export function createProps(g: Game): IProps { return new Props(g); }
