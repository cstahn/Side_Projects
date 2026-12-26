/**
 * SET PIECES OF CANDY COAST
 *   wheel-*      WHEEL MEET AGAIN (Route Breaker): the axle breaks, the wheel drops, rolls off the pier, through the beach huts, up the lido
 *                steps and along the boulevard, and lies down across the seaward lanes. Everything on the way counts for whoever fired it.
 *   cone-*       THE LAST SCOOP: sixteen metres of ice cream fall off a roof. The waffle rolls in a circle round its own tip (cones do),
 *                the scoops run off along the road, and wherever something lands the road stays slippery.
 *   boardwalk-*  (west, east, plank) wooden deck in sections that fall into the sea one after the other: behind you, and then after you.
 * All of them can be fired from anywhere with g.setpieces.fire(id, by), by a hard enough hit, or by an explosion next to them.
 */
import * as THREE from 'three';
import type RAPIER from '@dimforge/rapier3d-compat';
import { Layer, type Game, type LightHandle } from '../../core/contracts';
import type { ActorId, V3, Vehicle } from '../../core/types';
import { clamp, headingFwd, smooth, v3 } from '../../core/math';
import { MAKERS, SetPiece, WARN, type Anchor } from '../setpieces';
import { DECK, FORECOURT, LIGHTHOUSE, PLANK, SEA_FRONT, WHEEL, WHEEL_PATH } from '../districts/candy-plan';

const ONE = new THREE.Vector3(1, 1, 1), Y_AXIS = new THREE.Vector3(0, 1, 0), X_AXIS = new THREE.Vector3(1, 0, 0), Z_AXIS = new THREE.Vector3(0, 0, 1), TV = new THREE.Vector3(), TS = new THREE.Vector3(), Q1 = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), M1 = new THREE.Matrix4(), M0 = new THREE.Matrix4().makeScale(0, 0, 0);
const A = v3(), B = v3(), C = v3();
const wrap = (a: number): number => { a = (a + Math.PI) % (Math.PI * 2); return (a < 0 ? a + Math.PI * 2 : a) - Math.PI; };

/** Instanced pack mesh whose lamps can be dimmed (iFx.x). null without a screen. */
function inst(g: Game, name: string, n: number, shadow = true): THREE.InstancedMesh | null {
  if (!g.gfx?.scene || !g.assets?.has(name)) return null; const src = g.assets.mesh(name).geometry, geo = new THREE.BufferGeometry(); for (const k of Object.keys(src.attributes)) geo.setAttribute(k, src.attributes[k]); geo.setIndex(src.index);
  const fx = new Float32Array(n * 4); for (let i = 0; i < n; i++) fx[i * 4] = 1; geo.setAttribute('iFx', new THREE.InstancedBufferAttribute(fx, 4)); const m = new THREE.InstancedMesh(geo, g.gfx.material('prop', { ifx: true }), n); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3).fill(1), 3); m.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6); m.name = name; for (let i = 0; i < n; i++) m.setMatrixAt(i, M0); g.gfx.scene.add(m); if (shadow) g.gfx.castShadow(m); g.gfx.reflect(m); return m;
}
/** Tell each pass where it stands, so that nothing behind the camera is drawn. Without this call a mesh is always drawn. */
const bound = (m: THREE.InstancedMesh | null, x: number, y: number, z: number, r: number): void => { if (m) { m.boundingSphere!.center.set(x, y, z); m.boundingSphere!.radius = r; } };
/** Whether the player's eye sees it too, or only the shadow and mirror passes. */
const eye = (m: THREE.InstancedMesh, on: boolean): void => { if (on) m.layers.enable(0); else m.layers.disable(0); };
const dim = (m: THREE.InstancedMesh | null, k: number, i = -1): void => { if (!m) return; const f = m.geometry.getAttribute('iFx') as THREE.InstancedBufferAttribute; if (i >= 0) f.setX(i, k); else for (let j = 0; j < f.count; j++) f.setX(j, k); f.needsUpdate = true; };

abstract class Seaside extends SetPiece {
  private pending = -1; protected clock = 0; private lit = 0; protected outline: THREE.InstancedMesh | null = null; protected hits = new Map<ActorId, number>();
  /** Car speed (for a 1400 kg car) that sets it off. */ protected tough = 23; /** Blast power that sets it off, and how near. */ protected blast = 9.5; protected near = 14;
  constructor(g: Game, a: Anchor, name: string, cost: 1 | 3, radius: number, breaker = false) { super(g, { id: a.id, name: a.name ?? name, pos: { ...a.pos }, radius: a.radius ?? radius, cost: a.cost ?? cost, armed: false, fired: false, routeBreaker: a.routeBreaker ?? breaker }); }
  protected bump(shape: RAPIER.ColliderDesc, filter: number = Layer.VEHICLE | Layer.DEBRIS): RAPIER.Collider { const c = this.g.physics.world.createCollider(shape.setFriction(.6).setActiveEvents(this.g.physics.R.ActiveEvents.COLLISION_EVENTS).setCollisionGroups(this.g.physics.groups(Layer.SETPIECE, filter))); this.g.physics.tag(c, this.ref); return c; }
  override struck(v: Vehicle, speed: number): void { if (this.info.fired) return; const eff = speed * Math.sqrt((v.def.handling.mass * v.mods.mass) / 1400) * Math.max(1, v.mods.ram); if (eff >= this.tough) this.pending = v.kind !== 'player' && v.instigator && v.instigatorUntil > this.g.time.now ? v.instigator : v.id; }
  override boom(pos: V3, radius: number, power: number, by: ActorId): void { if (power >= this.blast && this.gap(pos) < Math.max(this.near, radius * .75)) this.pending = by; }
  /** Distance from a point to the thing itself. */ protected gap(p: V3): number { return Math.hypot(p.x - this.info.pos.x, p.z - this.info.pos.z); }
  override after(): void { if (this.pending >= 0) { const by = this.pending; this.pending = -1; this.g.setpieces.fire(this.info.id, by); } }
  protected say(n: string, p: V3, vol: number, rate = 1): void { this.g.audio?.play(n, { pos: p, vol, rate }); }
  protected who(): Vehicle | undefined { return this.g.vehicles?.byId?.(this.by); }
  /** Flatten what is inside a box on the ground: middle, direction, half length and half width, clear height above the ground. */
  protected crush(x: number, y: number, z: number, dx: number, dz: number, hl: number, hw: number, h: number, push: number, props: number): void {
    const g = this.g, now = this.clock; if (props) { A.x = x; A.y = y + .5; A.z = z; g.props?.smashInRadius(A, props, 24, this.by); } const list = g.vehicles?.list; if (!list) return;
    for (let i = 0; i < list.length; i++) {
      const v = list[i], ex = v.pos.x - x, ez = v.pos.z - z, m = v.mods.scale, R = v.def.half.z * m; if (Math.abs(ex) > hl + hw + R || Math.abs(ez) > hl + hw + R || v.pos.y > y + h || v.pos.y < y - 3) continue; const s = ex * dx + ez * dz, l = ex * -dz + ez * dx; // s along, l to the right
      const rs = v.def.half.x * m * Math.abs(v.right.x * dx + v.right.z * dz) + R * Math.abs(v.fwd.x * dx + v.fwd.z * dz), rl = v.def.half.x * m * Math.abs(v.right.x * -dz + v.right.z * dx) + R * Math.abs(v.fwd.x * -dz + v.fwd.z * dx); if (Math.abs(s) > hl + rs || Math.abs(l) > hw + rl) continue;
      const last = this.hits.get(v.id) ?? -9; if (now - last < .16) continue; const fresh = now - last > 2; this.hits.set(v.id, now); const kg = v.def.handling.mass * v.mods.mass, side = l >= 0 ? 1 : -1;
      if (fresh) { B.x = v.pos.x; B.y = v.pos.y + v.def.half.y * 1.8; B.z = v.pos.z; C.x = dx * .4; C.y = -1; C.z = dz * .4; g.vehicles.damage(v, B, C, 3); if (!v.wrecked) g.vehicles.wreck(v, this.by, 'setpiece', 3); else g.vehicles.credit(v, this.by); g.fx?.burst('glass', B, { power: 1.4 }); g.fx?.burst('sparks', B, { power: 1.5 }); this.say('crash_med', v.pos, .8); }
      const out = 9 + push * .22; B.x = v.pos.x; B.y = v.pos.y + (fresh ? .8 : .4); B.z = v.pos.z; g.vehicles.kick(v, { x: (dx * push * .8 - dz * side * out - v.vel.x * .7) * kg, y: (4.5 - Math.max(-2, v.vel.y)) * kg * .8, z: (dz * push * .8 + dx * side * out - v.vel.z * .7) * kg }, B);
    }
  }
  /** The pink outline: shown while the player could fire it. */
  protected pulse(place: (m: THREE.InstancedMesh) => void): void { const o = this.outline; if (!o) return; const on = this.info.armed || this.phase === 'warning'; this.lit += ((on ? 1 : 0) - this.lit) * .12; o.visible = this.lit > .02 && this.phase !== 'landed' && this.phase !== 'action'; if (o.visible) { place(o); o.instanceMatrix.needsUpdate = true; dim(o, (.22 + .78 * (this.g.sky?.night ?? 1)) * this.lit * (.55 + .45 * Math.sin((this.g.time?.real ?? this.clock) * 9))); } }
}

// ================================================================== the ferris wheel
const R0 = WHEEL.r, PODS = 20, GRAV = 20, TOP = 23;
interface Pose { x: number; y: number; z: number; yaw: number; roll: number; lean: number }
const pose = (): Pose => ({ x: 0, y: 0, z: 0, yaw: 0, roll: 0, lean: 0 });
export class FerrisWheel extends Seaside {
  private p = pose(); private q = pose(); private S: { x: number; z: number; dx: number; dz: number; g: number; env: number }[] = []; private s = 0; private v = 0; private vy = 0; private spin = .1; private lean = 0; private leanV = 0; private bite = 0; private popped = new Uint8Array(PODS); private left = PODS; private swing = 0; private swingV = 0; private grounded = false;
  private rim: THREE.InstancedMesh | null; private rimLo: THREE.InstancedMesh | null; private pods: THREE.InstancedMesh | null; private podsLo: THREE.InstancedMesh | null; private lying: RAPIER.Collider; private lights: LightHandle[] = []; private beam: Beam | null; private said = 0;
  constructor(g: Game, private a: Anchor) {
    super(g, a, 'Wheel Meet Again', 3, 260, true); const C0 = g.physics.R.ColliderDesc; this.near = 16; this.tough = 26;
    // feet of the frame: hit one hard enough and the axle goes
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) this.bump(C0.cuboid(1.1, 1.8, 1.1).setTranslation(a.pos.x + sx * 9.5, a.pos.y + 1.6, a.pos.z + sz * 5.4));
    this.lying = this.bump(C0.cylinder(2.1, R0 - .4)); this.lying.setEnabled(false);
    this.rim = inst(g, 'cc_wheel', 1, false); this.rimLo = inst(g, 'cc_wheel_lo', 1); this.pods = inst(g, 'cc_gondola', PODS, false); this.podsLo = inst(g, 'cc_gondola_lo', PODS); for (const m of [this.rimLo && this.rim, this.podsLo && this.pods]) if (m) g.gfx.reflect(m, false); // the eye gets full detail, shadow and wet road always the simple model
    this.outline = inst(g, 'cc_wheel_g', 1, false); this.beam = g.gfx?.scene ? new Beam(g) : null;
    const T = [0xa5382c, 0xe0d5be, 0x2f4b63, 0xc2913f, 0x4d7d7b], c = new THREE.Color(); for (const m of [this.pods, this.podsLo]) if (m) for (let i = 0; i < PODS; i++) m.setColorAt(i, c.setHex(T[i % 5])); this.onRestore();
  }
  /** The way it will take, in steps of a metre: middle of the track, height of the ground, height the hub needs to clear it. */
  private route(): void {
    const g = this.g, P = WHEEL_PATH, S = this.S; S.length = 0; const at = (i: number) => P[clamp(i, 0, P.length - 1)], cr = (a: number, b: number, c: number, d: number, t: number) => .5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
    let lx = P[0][0], lz = P[0][1]; for (let i = 0; i + 1 < P.length; i++) for (let k = 0; k < 60; k++) { const t = k / 60, x = cr(at(i - 1)[0], at(i)[0], at(i + 1)[0], at(i + 2)[0], t), z = cr(at(i - 1)[1], at(i)[1], at(i + 1)[1], at(i + 2)[1], t), d = Math.hypot(x - lx, z - lz); if (d < 1 && S.length) continue; S.push({ x, z, dx: 1, dz: 0, g: 0, env: 0 }); lx = x; lz = z; }
    for (let i = 0; i < S.length; i++) { const a = S[Math.max(0, i - 2)], b = S[Math.min(S.length - 1, i + 2)], l = Math.hypot(b.x - a.x, b.z - a.z) || 1; S[i].dx = (b.x - a.x) / l; S[i].dz = (b.z - a.z) / l; S[i].g = g.world?.groundY?.(S[i].x, S[i].z) ?? this.a.pos.y; }
    for (let i = 0; i < S.length; i++) { let e = -99; for (let d = -18; d <= 18; d += 2) { const o = S[clamp(i + d, 0, S.length - 1)]; e = Math.max(e, o.g + Math.sqrt(R0 * R0 - d * d)); } S[i].env = e; }
  }
  protected onRestore(): void {
    const p = this.p, a = this.a; p.x = a.pos.x; p.y = a.pos.y + WHEEL.hub; p.z = a.pos.z; p.yaw = a.heading; p.lean = 0; Object.assign(this.q, p); this.s = this.v = this.vy = this.lean = this.leanV = this.swing = this.swingV = 0; this.spin = .1; this.grounded = false; this.left = PODS; this.popped.fill(0); this.hits.clear(); this.lying.setEnabled(false); for (const l of this.lights) l.kill(); this.lights.length = 0; dim(this.rim, 1); dim(this.rimLo, 1); this.said = 0;
  }
  protected onWarn(): void { if (!this.S.length) this.route(); const g = this.g, h = v3(this.a.pos.x, this.a.pos.y + WHEEL.hub, this.a.pos.z); g.fx?.shake(.3, this.info.pos); for (const s of [-2.6, 2.6]) { h.z = this.a.pos.z + s; g.fx?.burst('sparks', h, { power: 2, count: 50 }); } this.say('crane_groan', h, 1, .8); }
  protected onAction(): void { this.vy = 0; this.spin = .5; this.say('cable_snap', this.p, 1, .8); for (const c of [0xffb488, 0xffd6a4]) { const l = this.g.gfx?.light?.(this.p, c, 2.2, 34); if (l) this.lights.push(l); } }
  private on(s: number): { x: number; z: number; dx: number; dz: number; g: number; env: number } { return this.S[clamp(Math.round(s), 0, this.S.length - 1)]; }
  protected move(dt: number): void {
    this.clock += dt; Object.assign(this.q, this.p); const p = this.p, g = this.g;
    if (this.phase === 'idle' || this.phase === 'landed') { if (this.phase === 'idle') p.roll += this.spin * dt; this.swing *= .98; return; }
    if (this.phase === 'warning') { const k = this.t / WARN; p.y = this.a.pos.y + WHEEL.hub + Math.sin(this.t * 60) * .05 * k; p.roll += this.spin * dt; return; }
    const len = this.S.length - 1, end = len - 34; const o = this.on(this.s); let floor = o.env;
    // forward: gravity on slopes, a long push at the start, and a wobble before it lies down
    if (this.grounded) { const a = this.on(this.s - 3), b = this.on(this.s + 3), slope = clamp((b.env - a.env) / 6, -.5, .5); this.v += ((this.s < end ? (TOP - this.v) * .42 : -this.v * .35) - slope * 7) * dt; this.v = Math.max(this.s < end ? 6 : 5, this.v); } this.s = Math.min(len, this.s + this.v * dt); this.spin += ((this.grounded ? this.v / R0 : this.spin) - this.spin) * Math.min(1, dt * 6);
    // up and down
    this.vy -= GRAV * dt; let y = p.y + this.vy * dt; floor = this.on(this.s).env; const c = Math.cos(this.lean), low = o.g + (floor - o.g) * c + 2.1 * Math.sin(this.lean);
    if (y <= low) { const hit = -this.vy; y = low; if (hit > 5) this.thud(hit); this.vy = hit > 5 ? hit * .24 : Math.max(0, Math.min(6, (low - p.y) / dt)); this.grounded = true; } else if (y > low + .6) this.grounded = false;
    p.x = o.x; p.z = o.z; p.y = y; p.yaw += wrap(Math.atan2(-o.dx, -o.dz) - p.yaw) * Math.min(1, dt * 5); p.roll += this.spin * dt; this.swingV += (-this.swing * 9 - this.swingV * 1.1 + (this.grounded ? Math.sin(this.s * .21) * 1.6 : 0)) * dt; this.swing += this.swingV * dt;
    // it leans over at the end of the boulevard, towards the sea
    if (this.s > end) { if (this.lean === 0) this.say('crane_groan', p, 1, .7); this.leanV += (.10 + Math.sin(this.lean) * 1.15) * dt; this.lean = Math.min(Math.PI / 2, this.lean + this.leanV * dt); const out = Math.sin(this.lean) * R0 * .98; p.x += -o.dz * out; p.z += o.dx * out; if (this.lean >= Math.PI / 2) { p.lean = this.lean; p.y = (g.world?.groundY?.(p.x, p.z) ?? o.g) + 2.2; this.rest(o); return; } } else this.lean = 0; p.lean = this.lean;
    for (let i = 0; i < this.lights.length; i++) { const l = this.lights[i].pos; l.x = p.x - o.dx * (i ? 8 : -4); l.y = o.g + 7; l.z = p.z - o.dz * (i ? 8 : -4); }
    if (this.grounded || y < low + 3) { this.crush(o.x, o.g, o.z, o.dx, o.dz, 6.5, 2.5, 5, this.v, 0); if ((this.bite -= this.v * dt) <= 0) { this.bite = 1.6; for (const f of [5, 1]) { A.x = o.x + o.dx * f; A.y = o.g + .6; A.z = o.z + o.dz * f; g.props?.smashInRadius(A, 3.3, 26, this.by); } if (this.s % 6 < 1.7) { A.y = o.g + .1; g.fx?.burst(A.z > 780 ? 'dust' : 'sparks', A, { power: 1.1 }); g.fx?.shake(.16, A); } } if (this.clock - this.said > 1.1) { this.said = this.clock; this.say('crash_med', p, .55, .6); } this.shed(o); }
    if (this.lean > .4) { const n = Math.sin(this.lean) * R0 * 1.6; this.crush(o.x - o.dz * n * .5, o.g, o.z + o.dx * n * .5, o.dx, o.dz, R0 * .8 * Math.sin(this.lean), n * .5, 3 + 12 * Math.cos(this.lean), 4, 0); }
  }
  /** Gondolas that come round to the bottom do not survive it. */
  private shed(o: { dx: number; dz: number; g: number }): void {
    const g = this.g, p = this.p; for (let i = 0; i < PODS; i++) { if (this.popped[i]) continue; const a = p.roll + (i / PODS) * Math.PI * 2, c = Math.cos(a); if (c > -.965) continue; this.popped[i] = 1; this.left--; const f = Math.sin(a) * R0, at = v3(p.x - o.dx * f * -1, o.g + 1, p.z - o.dz * f * -1), vel = v3(o.dx * this.v * .7, 6, o.dz * this.v * .7);
      g.fx?.burst('metal', at, { power: 1.4 }); g.fx?.burst('glass', at, { power: 1 }); for (let k = 0; k < 3; k++) g.props?.debris('d_metal', { x: at.x, y: at.y + k * .6, z: at.z }, { x: 0, y: 0, z: 0, w: 1 }, { x: vel.x + (k - 1) * 5, y: 7 + k * 2, z: vel.z + (1 - k) * 4 }, { x: 4, y: 2 * k, z: -3 }, this.by, { life: 6, mass: 60 });
      g.events.emit('smash', { type: 'gondola', value: 250, force: 1.2, pos: at, vel, material: 'metal', big: true, instigator: this.by }); this.say('crash_small', at, .8); }
  }
  private thud(hit: number): void { const g = this.g, o = this.on(this.s), k = Math.min(1, hit / 14); this.swingV += 2.4 * k; A.x = o.x; A.y = o.g + .2; A.z = o.z; g.fx?.shake(.75 * k, A); g.fx?.burst('dust', A, { power: 2.6 * k, size: 2 }); g.fx?.burst('sparks', A, { power: 1.6 * k }); this.say('crash_big', A, .6 + .4 * k, .8); g.props?.smashInRadius(A, 7 * k, 20, this.by); g.haptics?.pulse(k, 120); }
  private rest(o: { x: number; z: number; g: number; dx: number; dz: number }): void {
    const g = this.g, p = this.p; Object.assign(this.q, p); this.lying.setTranslation({ x: p.x, y: p.y, z: p.z }); this.lying.setEnabled(true); for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; A.x = p.x + Math.cos(a) * R0; A.y = o.g + .3; A.z = p.z + Math.sin(a) * R0; g.fx?.burst('dust', A, { power: 2, size: 1.8 }); if (i % 3 === 0) g.fx?.burst('sparks', A, { power: 1.6 }); g.props?.smashInRadius(A, 5, 22, this.by); } g.props?.smashInRadius(p, R0, 22, this.by); this.crush(p.x, o.g, p.z, o.dx, o.dz, R0 * .72, R0 * .72, 5, 3, 0);
    dim(this.rim, .3); dim(this.rimLo, .3); for (const l of this.lights) l.kill(); this.lights.length = 0; g.haptics?.pulse(1, 200); this.land(v3(p.x, p.y, p.z), 3);
  }
  /** Numbers for tests. */ get state(): Readonly<{ s: number; v: number; left: number; length: number; pos: V3; lean: number }> { if (!this.S.length) this.route(); return { s: this.s, v: this.v, left: this.left, length: this.S.length, pos: this.p, lean: this.lean }; }
  get path(): readonly { x: number; z: number; g: number; env: number }[] { if (!this.S.length) this.route(); return this.S; }

  draw(alpha: number): void {
    this.beam?.update(); if (!this.rim && !this.rimLo) return; const a = this.q, b = this.p, L = (x: number, y: number) => x + (y - x) * alpha, cam = this.g.gfx.camera.position, yaw = a.yaw + wrap(b.yaw - a.yaw) * alpha, lean = L(a.lean, b.lean), roll = L(a.roll, b.roll);
    // yaw, then lean over the direction of travel, then roll about the axle. Rolling along -z turns the top forward: negative about +x.
    TV.set(L(a.x, b.x), L(a.y, b.y), L(a.z, b.z)); Q1.setFromAxisAngle(Y_AXIS, yaw).multiply(Q2.setFromAxisAngle(Z_AXIS, -lean)); M1.compose(TV, Q1, ONE); const far = Math.hypot(cam.x - TV.x, cam.z - TV.z), near = far < 130; for (const m of [this.rim, this.rimLo, this.pods, this.podsLo]) bound(m, TV.x, TV.y, TV.z, 25); const frame = FRAME.copy(M1); Q1.multiply(Q2.setFromAxisAngle(X_AXIS, -roll)); M1.compose(TV, Q1, ONE);
    if (this.rim) { this.rim.visible = near || !this.rimLo; this.rim.setMatrixAt(0, M1); this.rim.instanceMatrix.needsUpdate = true; } if (this.rimLo) { eye(this.rimLo, !near || !this.rim); this.rimLo.setMatrixAt(0, M1); this.rimLo.instanceMatrix.needsUpdate = true; }
    const close = !!this.pods && (far < 80 || !this.podsLo), lead = this.podsLo ?? this.pods; if (this.pods) this.pods.visible = close && this.left > 0; if (this.podsLo) { eye(this.podsLo, !close); this.podsLo.visible = this.left > 0; }
    if (lead) { for (let i = 0; i < PODS; i++) { if (this.popped[i]) { lead.setMatrixAt(i, M0); continue; } const w = roll + (i / PODS) * Math.PI * 2; P1.set(0, Math.cos(w) * R0, -Math.sin(w) * R0).applyMatrix4(frame); Q2.setFromAxisAngle(Y_AXIS, yaw); Q1.setFromAxisAngle(X_AXIS, this.swing * .5 + Math.sin(this.clock * 1.1 + i) * .04).premultiply(Q2); if (lean > .8) Q1.multiply(Q2.setFromAxisAngle(Z_AXIS, -lean * .8)); lead.setMatrixAt(i, M1.compose(P1, Q1, ONE)); } lead.instanceMatrix.needsUpdate = true; if (close && this.pods && lead !== this.pods) { (this.pods.instanceMatrix.array as Float32Array).set(lead.instanceMatrix.array as Float32Array); this.pods.instanceMatrix.needsUpdate = true; } }
    this.pulse((m) => { m.setMatrixAt(0, frame); });
  }
}
const P1 = new THREE.Vector3(), FRAME = new THREE.Matrix4();

// ------------------------------------------------------------------ the lighthouse beam turns here, because set pieces are drawn every frame
class Beam {
  private m: THREE.Mesh; private light: LightHandle | null = null;
  constructor(private g: Game) {
    const L = 190, n = 5, pos: number[] = [], col: number[] = [], idx: number[] = []; for (let k = 0; k < 2; k++) for (let i = 0; i <= n; i++) { const t = i / n, w = .8 + t * 9, f = (1 - t) ** 1.7 * .5; for (const s of [-1, 0, 1]) { pos.push(k ? s * w : 0, k ? 0 : s * w, -2 - t * L); const e = s ? 0 : f; col.push(e, e * .9, e * .68); } if (i) { const a = (k * (n + 1) + i) * 3; for (const q of [0, 1]) idx.push(a - 3 + q, a - 2 + q, a + 1 + q, a - 3 + q, a + 1 + q, a + q); } }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); geo.setIndex(idx);
    this.m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false })); this.m.frustumCulled = false; this.m.name = 'lighthouse-beam'; g.gfx.scene.add(this.m);
  }
  update(): void {
    const g = this.g, cam = g.gfx.camera.position, d = Math.hypot(cam.x - LIGHTHOUSE.x, cam.z - LIGHTHOUSE.z), night = g.sky?.night ?? 1; this.m.visible = d < 900 && night > .1; if (!this.m.visible) { this.light?.kill(); this.light = null; return; }
    const a = (g.time?.real ?? 0) * .55, y = 32; this.m.position.set(LIGHTHOUSE.x, y, LIGHTHOUSE.z); this.m.rotation.set(-.075, a, 0, 'YXZ'); (this.m.material as THREE.MeshBasicMaterial).color.setScalar(night * (.5 + .5 * smooth(20, 120, d)));
    // a soft pool of light that walks over the beach and the boulevard with it
    if (d < 420) { if (!this.light?.alive) this.light = g.gfx.light?.(v3(), 0xffe9b8, 1, 30) ?? null; if (this.light) { const r = 95; this.light.pos.x = LIGHTHOUSE.x - Math.sin(a) * r; this.light.pos.z = LIGHTHOUSE.z - Math.cos(a) * r; this.light.pos.y = (g.world?.groundY?.(this.light.pos.x, this.light.pos.z) ?? 3) + 6; this.light.intensity = 1.3 * night; } } else if (this.light) { this.light.kill(); this.light = null; }
  }
}

// ================================================================== the giant cone
interface Splat { x: number; y: number; z: number; r: number; t: number; a: number }
interface Scoop { p: V3; v: V3; r: number; on: boolean; roll: number; done: boolean; t: number }
export class GiantCone extends Seaside {
  private ang = 0; private rate = 0; private heading: number; private tip = v3(); private pq = { x: 0, y: 0, z: 0, ang: 0, head: 0, roll: 0 }; private pp = { ...this.pq }; private D = v3(); private splats: Splat[] = []; private scoops: Scoop[] = [2.75, 2.3, 1.8].map((r) => ({ p: v3(), v: v3(), r, on: false, roll: 0, done: false, t: 0 })); private drop = false; private vy = 0; private rolled = 0; private gy = SEA_FRONT; private bite = 0;
  private whole: THREE.InstancedMesh | null; private far: THREE.InstancedMesh | null; private waffle: THREE.InstancedMesh | null; private balls: (THREE.InstancedMesh | null)[]; private mess: THREE.InstancedMesh | null; private body: RAPIER.Collider;
  constructor(g: Game, private a: Anchor) {
    super(g, a, 'The Last Scoop', 1, 180); this.info.pos = v3(a.pos.x - 10, SEA_FRONT, a.pos.z + 14); this.heading = Math.atan2(-(288 - a.pos.x), -(758 - a.pos.z)); headingFwd(this.D, this.heading); const C0 = g.physics.R.ColliderDesc; this.near = 12;
    this.body = this.bump(C0.cuboid(1.9, 1.5, 3.8)); this.body.setEnabled(false); // the waffle, once it has come to rest
    this.whole = inst(g, 'cc_cone', 1); this.far = inst(g, 'cc_cone_lo', 1, false); this.waffle = inst(g, 'cc_waffle', 1); this.balls = ['cc_scoop_a', 'cc_scoop_b', 'cc_scoop_c'].map((n) => inst(g, n, 1)); this.mess = inst(g, 'cc_splat', 6, false); this.outline = inst(g, 'cc_cone_g', 1, false); this.onRestore();
  }
  /** Blasts count at the foot of the parlour, not where it will land. */
  protected override gap(p: V3): number { return Math.hypot(p.x - this.a.pos.x, p.z - this.a.pos.z); }
  protected onRestore(): void { this.ang = this.rate = this.vy = this.rolled = 0; this.drop = false; this.splats.length = 0; this.hits.clear(); this.body.setEnabled(false); this.tip.x = this.a.pos.x; this.tip.y = this.a.pos.y; this.tip.z = this.a.pos.z; for (const s of this.scoops) { s.on = s.done = false; s.t = 0; } const p = this.pq; p.x = this.tip.x; p.y = this.tip.y; p.z = this.tip.z; p.ang = 0; p.head = this.heading; p.roll = 0; Object.assign(this.pp, p); if (this.mess) { for (let i = 0; i < 6; i++) this.mess.setMatrixAt(i, M0); this.mess.instanceMatrix.needsUpdate = true; } }
  protected onWarn(): void { this.gy = this.g.world?.groundY?.(288, 756) ?? SEA_FRONT; this.say('crane_groan', this.a.pos, .9, 1.3); this.g.fx?.shake(.2, this.info.pos); this.g.fx?.burst('sparks', this.a.pos, { power: 1.4 }); }
  protected onAction(): void { this.rate = .45; this.say('cable_snap', this.a.pos, .8, 1.2); }
  private splat(x: number, z: number, r: number): void { if (this.splats.length >= 6) return; this.splats.push({ x, y: (this.g.world?.groundY?.(x, z) ?? this.gy) + .03, z, r, t: 0, a: x + z }); A.x = x; A.y = this.gy + .4; A.z = z; const f = this.g.fx; for (const c of [0xd49a93, 0xa9c2a6, 0xe6d9bd]) { f?.burst('splash', A, { power: 1.5, color: c }); f?.burst('chunks', A, { power: 1.1, color: c }); } f?.shake(Math.min(.8, r * .08), A); this.say('splash', A, 1, .7); this.g.props?.smashInRadius(A, r * .55, 20, this.by); }
  /** Where the road is slippery. */ get puddles(): readonly Splat[] { return this.splats; }
  protected move(dt: number): void {
    this.clock += dt; const p = this.pq; Object.assign(this.pp, p); this.slip(dt); for (const s of this.scoops) if (s.on) this.run(s, dt);
    if (this.phase === 'warning') { p.ang = Math.sin(this.t * 40) * .012; return; } if (this.phase !== 'action' && !(this.phase === 'landed' && this.rolled < 1)) return;
    if (!this.drop) { // tips over the edge of the roof, then lets go
      this.rate += (1.4 * Math.sin(Math.max(.08, this.ang)) + .3) * dt; this.ang += this.rate * dt; p.ang = this.ang; if (this.ang > .95) { this.drop = true; this.vy = 1; } return;
    }
    if (this.phase === 'action') {
      this.vy -= GRAV * dt; this.ang = Math.min(1.72, this.ang + this.rate * dt); p.ang = this.ang; p.x += this.D.x * 14 * dt; p.z += this.D.z * 14 * dt; p.y = Math.max(this.gy + .5, p.y + this.vy * dt); const tx = p.x + this.D.x * 10 * Math.sin(this.ang), tz = p.z + this.D.z * 10 * Math.sin(this.ang), top = p.y + Math.cos(this.ang) * 12;
      if (top < this.gy + 7) this.crush(tx - this.D.x * 2, this.gy, tz - this.D.z * 2, this.D.x, this.D.z, 9, 3.8, 7, 7, 0); if (p.y <= this.gy + .5 && this.ang >= 1.3) this.smack(tx, tz); return;
    }
    // the waffle rolls round its own tip, right through the crossing
    this.rolled = Math.min(1, this.rolled + dt / 3.4); const e = 1 - (1 - this.rolled) ** 2, sweep = -2.7 * e; p.head = this.heading + sweep; p.roll = sweep * 3.6; p.ang = Math.PI / 2 - .32; p.y = this.gy + .35; p.x -= 3.4 * dt * (1 - e); const fx = -Math.sin(p.head), fz = -Math.cos(p.head);
    if (this.rolled < 1) { this.crush(p.x + fx * 5, this.gy, p.z + fz * 5, fx, fz, 5, 2.8, 5, 6, 0); if ((this.bite -= dt) <= 0) { this.bite = .09; for (const f of [3, 7]) { A.x = p.x + fx * f; A.y = this.gy + .6; A.z = p.z + fz * f; this.g.props?.smashInRadius(A, 2.4, 18, this.by); } } }
    else { this.body.setTranslation({ x: p.x + fx * 5, y: this.gy + 1.4, z: p.z + fz * 5 }); this.body.setRotation({ x: 0, y: Math.sin(p.head / 2), z: 0, w: Math.cos(p.head / 2) }); this.body.setEnabled(true); }
  }
  private smack(x: number, z: number): void {
    this.splat(x, z, 9); this.say('crash_big', A, .9, 1.2); this.g.haptics?.pulse(1, 140); const dirs: [number, number, number][] = [[-17, 1.5, 0], [6, 15, 0], [15, -1, 0]]; this.scoops.forEach((s, i) => { s.on = true; s.t = 0; s.done = false; s.p.x = x + dirs[i][0] * .15; s.p.y = this.gy + s.r; s.p.z = z + dirs[i][1] * .15; s.v.x = dirs[i][0]; s.v.y = 5 - i; s.v.z = dirs[i][1]; }); this.rolled = 0; this.land(v3(x, this.gy, z), 2.2);
  }
  /** One scoop, off down the road. */
  private run(s: Scoop, dt: number): void {
    if (s.done) return; s.t += dt; s.v.y -= GRAV * dt; s.p.x += s.v.x * dt; s.p.y += s.v.y * dt; s.p.z += s.v.z * dt; const k = Math.exp(-dt * .42); s.v.x *= k; s.v.z *= k; const gy = this.g.world?.groundY?.(s.p.x, s.p.z) ?? this.gy, sp = Math.hypot(s.v.x, s.v.z); s.roll += (sp / s.r) * dt; if (s.p.y < gy + s.r * .8) { s.p.y = gy + s.r * .8; if (s.v.y < -3) { this.g.fx?.burst('splash', s.p, { power: .8, color: 0xe0b8ae }); s.v.y *= -.35; } else s.v.y = 0; }
    if (sp > 1) this.crush(s.p.x, gy, s.p.z, s.v.x / sp, s.v.z / sp, s.r * .6, s.r * .6, s.r * 1.4, sp * .7, s.r * .9); if (s.t > 3.1 || sp < 3) { s.done = true; s.on = false; this.splat(s.p.x, s.p.z, s.r * 2.3); }
  }
  /** Ice cream on the road: hardly any grip for five seconds after the last lick. */
  private slip(dt: number): void { for (const s of this.splats) s.t += dt; if (!this.splats.length) return; const list = this.g.vehicles?.list; if (!list) return; for (const v of list) { if (!v.grounded) continue; for (const s of this.splats) if ((v.pos.x - s.x) ** 2 + (v.pos.z - s.z) ** 2 < (s.r * Math.min(1, s.t * 3)) ** 2 && Math.abs(v.pos.y - s.y) < 2) { v.wetGrip = .16; if (v.speed > 6 && this.g.time.frame % 5 === 0) { A.x = v.pos.x; A.y = s.y + .1; A.z = v.pos.z; this.g.fx?.burst('splash', A, { power: .35, count: 4, color: 0xe0b8ae }); } break; } } }
  draw(alpha: number): void {
    const a = this.pp, b = this.pq, L = (x: number, y: number) => x + (y - x) * alpha; if (!this.whole && !this.waffle) return; const fired = this.phase === 'landed', cam = this.g.gfx.camera.position, near = Math.hypot(cam.x - b.x, cam.z - b.z) < 130;
    TV.set(L(a.x, b.x), L(a.y, b.y), L(a.z, b.z)); Q1.setFromAxisAngle(Y_AXIS, a.head + wrap(b.head - a.head) * alpha).multiply(Q2.setFromAxisAngle(X_AXIS, -L(a.ang, b.ang))).multiply(Q2.setFromAxisAngle(Y_AXIS, L(a.roll, b.roll))); M1.compose(TV, Q1, ONE);
    const show = (m: THREE.InstancedMesh | null, on: boolean) => { if (!m) return; m.visible = on; if (on) { bound(m, TV.x, TV.y, TV.z, 24); m.setMatrixAt(0, M1); m.instanceMatrix.needsUpdate = true; } }; show(this.whole, !fired && (near || !this.far)); show(this.far, !fired && !near); show(this.waffle, fired);
    this.scoops.forEach((s, i) => { const m = this.balls[i]; if (!m) return; m.visible = s.on; if (!s.on) return; const sp = Math.hypot(s.v.x, s.v.z) || 1; Q1.setFromAxisAngle(TV.set(s.v.z / sp, 0, -s.v.x / sp), s.roll); m.setMatrixAt(0, M1.compose(TV.set(s.p.x, s.p.y, s.p.z), Q1, ONE)); m.instanceMatrix.needsUpdate = true; });
    if (this.mess && this.splats.length) { this.mess.visible = true; this.splats.forEach((s, i) => { const k = s.r * (1 - (1 - Math.min(1, s.t * 2.6)) ** 3); Q1.setFromAxisAngle(Y_AXIS, s.a); this.mess!.setMatrixAt(i, M1.compose(TV.set(s.x, s.y, s.z), Q1, TS.set(k, 1, k))); }); this.mess.instanceMatrix.needsUpdate = true; } else if (this.mess) this.mess.visible = false;
    this.pulse((m) => { TV.set(this.a.pos.x, this.a.pos.y, this.a.pos.z); m.setMatrixAt(0, M1.makeTranslation(TV.x, TV.y, TV.z)); });
  }
}

// ================================================================== decks that fall into the sea
interface Part { x: number; y: number; z: number; head: number; pitch: number; body: RAPIER.RigidBody; /** seconds until it goes, -1 = stays */ at: number; t: number; vy: number; dy: number; py: number; tilt: number; ptilt: number; ta: number; gone: boolean; near: boolean; /** Comes to rest as a ramp, so that whoever fell in drives out again: height and pitch. */ ramp?: { y: number; pitch: number } }
export class Boardwalk extends Seaside {
  readonly parts: Part[] = []; private hi: THREE.InstancedMesh | null; private lo: THREE.InstancedMesh | null; private long: boolean; private dirty = true; private look = 0; private falling = 0; private doomed = new Map<ActorId, number>();
  constructor(g: Game, a: Anchor) {
    super(g, a, a.id.endsWith('plank') ? 'The Long Plank' : a.id.endsWith('west') ? 'Forecourt West' : 'Forecourt East', 1, a.id.endsWith('plank') ? 150 : 95); this.long = a.id.endsWith('plank'); this.near = 9; this.tough = 1e9; const R = g.physics.R, w = g.physics.world;
    const put = (x: number, y: number, z: number, head: number, pitch: number) => { const body = w.createRigidBody(R.RigidBodyDesc.kinematicPositionBased().setTranslation(x, y, z).setRotation(quat(head, pitch, 0, 0))), c = w.createCollider(R.ColliderDesc.cuboid(6.5, .3, 4.15).setTranslation(0, -.3, 0).setFriction(.8).setCollisionGroups(g.physics.groups(Layer.SETPIECE, Layer.VEHICLE | Layer.DEBRIS)), body); g.physics.tag(c, this.ref); for (const s of this.long ? [-1, 1] : []) { const rail = w.createCollider(R.ColliderDesc.cuboid(.1, .6, 4.1).setTranslation(s * 6.4, .6, 0).setFriction(.3).setCollisionGroups(g.physics.groups(Layer.SETPIECE, Layer.VEHICLE)), body); g.physics.tag(rail, this.ref); } this.parts.push({ x, y, z, head, pitch, body, at: -1, t: 0, vy: 0, dy: 0, py: 0, tilt: 0, ptilt: 0, ta: x * 1.7 + z, gone: false, near: true }); };
    if (this.long) { let L = 0; const cum = PLANK.map((p, i) => (i ? (L += Math.hypot(p.x - PLANK[i - 1].x, p.z - PLANK[i - 1].z)) : 0)), n = Math.round(L / 8), at = (s: number): V3 => { let i = 1; while (i < cum.length - 1 && cum[i] < s) i++; const t = (s - cum[i - 1]) / (cum[i] - cum[i - 1]), a0 = PLANK[i - 1], b0 = PLANK[i]; return v3(a0.x + (b0.x - a0.x) * t, a0.y + (b0.y - a0.y) * t, a0.z + (b0.z - a0.z) * t); }; for (let i = 0; i < n; i++) { const m = at(((i + .5) * L) / n), p = at((i * L) / n), q = at(((i + 1) * L) / n), l = Math.hypot(q.x - p.x, q.z - p.z); put(m.x, m.y, m.z, Math.atan2(-(q.x - p.x), -(q.z - p.z)), Math.atan2(q.y - p.y, l)); } }
    else for (const [x, z] of FORECOURT) if (x < 60 === a.id.endsWith('west')) { put(x, DECK, z, 0, 0); if ((x === 27.5 || x === 92.5) && z < 800) this.parts[this.parts.length - 1].ramp = { y: 4.08 - 0.202 * (z - 781.6), pitch: 0.2 }; }
    this.hi = inst(g, 'cc_deck', this.parts.length); this.lo = inst(g, 'cc_deck_lo', this.parts.length, false); this.outline = inst(g, 'cc_deck_g', this.parts.length, false);
    const P = this.parts, mx = P.reduce((q, p) => q + p.x, 0) / P.length, mz = P.reduce((q, p) => q + p.z, 0) / P.length, r = P.reduce((q, p) => Math.max(q, Math.hypot(p.x - mx, p.z - mz)), 0) + 16; for (const m of [this.hi, this.lo]) { bound(m, mx, DECK, mz, r); if (m) g.gfx.reflect(m, false); }
  }
  protected override gap(p: V3): number { let d = 1e9; for (const q of this.parts) d = Math.min(d, Math.hypot(p.x - q.x, p.z - q.z)); return d; }
  protected onRestore(): void { for (const p of this.parts) { p.at = -1; p.t = p.vy = p.dy = p.py = p.tilt = p.ptilt = 0; p.gone = false; p.body.setTranslation({ x: p.x, y: p.y, z: p.z }, false); p.body.setRotation(quat(p.head, p.pitch, 0, 0), false); p.body.setEnabled(true); } this.dirty = true; this.falling = 0; this.doomed.clear(); }
  /** Decide the order. On the plank: two sections behind whoever fired, away from them, and a second front that chases them. */
  protected onWarn(): void {
    const v = this.who(), P = this.parts, from = v ? v.pos : this.info.pos; let f = 0, d = 1e9; P.forEach((p, i) => { const q = Math.hypot(p.x - from.x, p.z - from.z); if (q < d) { d = q; f = i; } }); this.say('wood', P[f], 1, .6); this.g.fx?.shake(.25, P[f]);
    if (this.long && d < 14 && v) { const s = v.vel.x * -Math.sin(P[f].head) + v.vel.z * -Math.cos(P[f].head) >= 0 ? 1 : -1, b = f - 2 * s; P.forEach((p, i) => { const k = (i - b) * s; p.at = k <= 0 ? -k * .1 : k * .36 + .25; }); } // the front that follows runs at about 80 km/h
    else if (this.long) P.forEach((p, i) => { p.at = (f < P.length / 2 ? i : P.length - 1 - i) * .11; });
    else P.forEach((p) => { p.at = Math.hypot(p.x - P[f].x, p.z - P[f].z) * .028; });
    for (const p of P) p.t = -p.at;
  }
  protected onAction(): void { this.say('cable_snap', this.info.pos, .8, .7); }
  protected move(dt: number): void {
    this.clock += dt; if (this.phase === 'idle' || this.phase === 'warning') return; let busy = 0; const g = this.g, sea = -3.2;
    for (const p of this.parts) {
      p.py = p.dy; p.ptilt = p.tilt; if (p.at < 0) continue; p.t += dt; if (p.t < 0) { busy++; if (p.t > -.16) { p.tilt = Math.sin(this.clock * 70 + p.ta) * .012; this.dirty = true; } continue; }
      if (!p.gone) { p.gone = true; this.falling++; this.release(p); } const R = p.ramp, land = R ? R.y - p.y : Math.min(p.y - .4, Math.max(sea, (g.world as unknown as { terrain?: { groundY(x: number, z: number): number } })?.terrain?.groundY?.(p.x, p.z) ?? sea)) - p.y; if (p.dy <= land) continue; busy++; p.vy -= GRAV * dt; p.dy += p.vy * dt; p.tilt = R ? R.pitch * Math.min(1, p.dy / land) : p.tilt + Math.sin(p.ta) * dt * .85; this.dirty = true;
      if (p.dy <= land) { p.dy = land; if (R) { p.body.setTranslation({ x: p.x, y: R.y, z: p.z }, false); p.body.setRotation(quat(p.head, R.pitch, 0, 0), false); p.body.setEnabled(true); } A.x = p.x; A.y = p.y + land + .4; A.z = p.z; const wet = p.y + land < -1.6; if (wet) { A.y = -1.8; g.fx?.burst('splash', A, { power: 2.2, size: 1.5 }); this.say('splash', A, .8, .8); } else { g.fx?.burst('dust', A, { power: 1.8, size: 1.5 }); this.say('wood', A, .9, .7); } g.fx?.shake(.2, A); }
    }
    // whoever went down with it
    for (const [id, t] of this.doomed) { const v = g.vehicles?.byId?.(id); if (!v || this.clock - t > 2.6) { this.doomed.delete(id); continue; } if (v.pos.y < DECK - 2.2 || (this.long && this.clock - t > .8)) { this.doomed.delete(id); if (v.kind !== 'player' && !v.wrecked) { g.vehicles.wreck(v, this.by, 'setpiece', 2); A.x = v.pos.x; A.y = v.pos.y; A.z = v.pos.z; g.fx?.burst('splash', A, { power: 1.4 }); } } }
    if (this.phase === 'action' && !busy) this.land(this.info.pos, 1.8);
  }
  private release(p: Part): void {
    const g = this.g; p.body.setEnabled(false); A.x = p.x; A.y = p.y; A.z = p.z; g.fx?.burst('splinters', A, { power: 1.6 }); g.fx?.burst('dust', A, { power: .8 }); if (this.falling % 2) this.say('wood', A, .8, .75); g.props?.smashInRadius(A, 5, 16, this.by); for (let k = 0; k < 2; k++) g.props?.debris('d_plank', { x: p.x + k * 3 - 1.5, y: p.y + .3, z: p.z }, { x: 0, y: 0, z: 0, w: 1 }, { x: k * 6 - 3, y: 5 + k, z: 2 - k * 4 }, { x: 3, y: 1, z: 2 }, this.by, { life: 5, mass: 14 });
    const s = Math.sin(p.head), c = Math.cos(p.head); for (const v of g.vehicles?.list ?? []) { const dx = v.pos.x - p.x, dz = v.pos.z - p.z, x = dx * c - dz * s, z = dx * s + dz * c; if (Math.abs(x) > 7.4 || Math.abs(z) > 5 || v.pos.y < p.y - 1.5 || v.pos.y > p.y + 4) continue; g.vehicles.credit(v, this.by); this.doomed.set(v.id, this.clock); const kg = v.def.handling.mass; g.vehicles.kick(v, { x: 0, y: -1.5 * kg, z: 0 }); }
  }
  /** How many sections still stand. */ get standing(): number { let n = 0; for (const p of this.parts) if (!p.gone) n++; return n; }
  draw(alpha: number): void {
    const hi = this.hi, lo = this.lo; if (hi) { const cam = this.g.gfx.camera.position; if (++this.look % 12 === 0) for (const p of this.parts) { const n = (cam.x - p.x) ** 2 + (cam.z - p.z) ** 2 < 50 * 50; if (n !== p.near) { p.near = n; this.dirty = true; } }
      if (this.dirty) { this.dirty = this.phase === 'action' || this.phase === 'landed' ? this.parts.some((p) => p.vy !== 0 && p.dy !== p.py) : false; let a = 0, z = 0; this.parts.forEach((p) => { TV.set(p.x, p.y + p.py + (p.dy - p.py) * alpha, p.z); const t = p.ptilt + (p.tilt - p.ptilt) * alpha, q = quat(p.head, p.pitch + t, p.ramp ? 0 : t * .6, 0); Q1.set(q.x, q.y, q.z, q.w); M1.compose(TV, Q1, ONE); if (p.near || !lo) hi.setMatrixAt(a++, M1); else lo.setMatrixAt(z++, M1); }); hi.count = a; hi.visible = a > 0; hi.instanceMatrix.needsUpdate = true; if (lo) { lo.count = z; lo.visible = z > 0; lo.instanceMatrix.needsUpdate = true; } } }
    this.pulse((m) => this.parts.forEach((p, i) => { const q = quat(p.head, p.pitch, 0, 0); Q1.set(q.x, q.y, q.z, q.w); m.setMatrixAt(i, M1.compose(TV.set(p.x, p.y, p.z), Q1, ONE)); }));
  }
}
/** heading, then pitch (nose up), then roll. */
function quat(h: number, pitch: number, roll: number, _: number): { x: number; y: number; z: number; w: number } { Q1.setFromAxisAngle(Y_AXIS, h).multiply(Q2.setFromAxisAngle(X_AXIS, pitch)).multiply(Q2.setFromAxisAngle(Z_AXIS, roll)); return { x: Q1.x, y: Q1.y, z: Q1.z, w: Q1.w }; }

MAKERS.wheel = (a) => (g) => new FerrisWheel(g, a);
MAKERS.cone = (a) => (g) => new GiantCone(g, a);
MAKERS.boardwalk = (a) => (g) => new Boardwalk(g, a);
