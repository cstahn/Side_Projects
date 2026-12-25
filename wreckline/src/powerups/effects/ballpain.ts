/**
 * BALL & PAIN: an iron ball on a chain. It is a real body on a real rope joint, so it swings wide in drifts and keeps going when you brake.
 * The chain snaps when it is dragged around something solid at speed. Press again to let go of it.
 */
import * as THREE from 'three';
import type RAPIER from '@dimforge/rapier3d-compat';
import type { ActorId, V3, Vehicle } from '../../core/types';
import { Layer, type ColliderRef, type Contact } from '../../core/contracts';
import { clamp } from '../../core/math';
import { POWER, TUNE } from '../defs';
import { finishOff, floorAt, heft, isHero, isPlayer, shove, spin, unhitch, wallNear, type Ctx, type EndReason } from '../kit';
import { LINKS, pose } from '../art';
import { Base } from './base';

let FAT: RAPIER.Shape | null = null; const IDQ = { x: 0, y: 0, z: 0, w: 1 };
const T = TUNE.ballpain, P = new THREE.Vector3(), Q = new THREE.Quaternion(), A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), X = new THREE.Vector3(), M = new THREE.Matrix4(), S1 = new THREE.Vector3(1, 1, 1), R1 = new THREE.Quaternion(), ROLL = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2), UP = new THREE.Vector3(0, 1, 0);

export class BallAndPain extends Base {
  readonly id = 'ballpain' as const;
  readonly body: RAPIER.RigidBody; readonly collider: RAPIER.Collider; joint: RAPIER.ImpulseJoint | null = null;
  private ref: ColliderRef; private anchor: V3; private mesh: THREE.Mesh; private chain: THREE.InstancedMesh; private was = new THREE.Vector3(); private now = new THREE.Vector3(); private rw = new THREE.Quaternion(); private rn = new THREE.Quaternion();
  private tick = 0; private hits = 0; private freeT = -1; private last = new Map<ActorId, number>(); private speed = 0; private vel: V3 = { x: 0, y: 0, z: 0 }; private home: V3 = { x: 0, y: 0, z: 0 }; /** Its speed over the last five steps. */ private old: V3[] = Array.from({ length: 5 }, () => ({ x: 0, y: 0, z: 0 })); private grindT = 0;
  constructor(c: Ctx, v: Vehicle) {
    super(c, v); const { g } = c, ph = g.physics, R = ph.R, s = v.mods.scale; this.side = wallNear(g, v.pos, 1, -v.right.x, -v.right.z, 4) ? 1 : -1; this.left = POWER.ballpain.seconds;
    this.anchor = { x: 0, y: 0.55 + v.def.half.y * 0.5, z: v.def.half.z + 0.05 }; const back = wallNear(g, v.pos, 1, -v.fwd.x, -v.fwd.z, v.def.half.z * s + T.r * 2 + 1) ? 0 : v.def.half.z * s + T.r + 0.8, out = isPlayer(v.id) && back ? this.side * 1.7 * s : 0 /* the player's own comes out beside the tail, not in front of the picture */, px = v.pos.x - v.fwd.x * back + v.right.x * out, pz = v.pos.z - v.fwd.z * back + v.right.z * out, py = back ? Math.max(v.pos.y, floorAt(g, px, pz, v.pos.y)) + T.r + 0.15 : v.pos.y + v.def.half.y * 2.4 * s + T.r; // backed against a wall: it starts on the roof
    this.body = ph.world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(px, py, pz).setLinvel(v.vel.x, Math.max(0, v.vel.y), v.vel.z).setLinearDamping(0.035).setAngularDamping(0.25).setCcdEnabled(true).setCanSleep(false));
    this.collider = ph.world.createCollider(R.ColliderDesc.ball(T.r).setMass(isPlayer(v.id) ? T.mass * 0.08 : T.mass).setFriction(0.25).setRestitution(0.25).setCollisionGroups(ph.groups(Layer.DEBRIS, Layer.WORLD | Layer.VEHICLE | Layer.SETPIECE)).setActiveEvents(R.ActiveEvents.COLLISION_EVENTS), this.body);
    this.ref = { kind: 'debris', index: -1, instigator: v.id, until: Infinity }; ph.tag(this.collider, this.ref); c.art.balls.add(this.body.handle);
    this.joint = ph.world.createImpulseJoint(R.JointData.rope(T.rope, { x: this.anchor.x, y: this.anchor.y, z: this.anchor.z }, { x: 0, y: 0, z: 0 }), v.body, this.body, true); this.joint.setContactsEnabled(!isPlayer(v.id)); // the player's own ball passes through the player's car
    this.now.set(px, py, pz); this.was.copy(this.now); Object.assign(this.home, v.pos); this.mesh = c.art.take('ball', v); this.chain = c.art.take('chain', v) as THREE.InstancedMesh; g.audio.play('ball_hit', { pos: v.pos, vol: 0.5, rate: 0.8 }); c.wide(v, true);
  }
  get attached(): boolean { return this.joint !== null; }
  private anchorNow(o: V3): V3 { const v = this.owner, a = this.anchor, s = v.mods.scale; o.x = v.pos.x + (v.up.x * a.y - v.fwd.x * a.z) * s; o.y = v.pos.y + (v.up.y * a.y - v.fwd.y * a.z) * s; o.z = v.pos.z + (v.up.z * a.y - v.fwd.z * a.z) * s; return o; }
  private an: V3 = { x: 0, y: 0, z: 0 }; private dir: V3 = { x: 0, y: 0, z: 0 };
  fixed(dt: number): void {
    this.t += dt; const { g } = this.c, v = this.owner, b = this.body; this.tick++; b.linvel(this.vel); this.speed = Math.hypot(this.vel.x, this.vel.y, this.vel.z); Object.assign(this.old[this.tick % 5], this.vel); const p = b.translation();
    if (this.freeT < 0) {
      this.left = Math.max(0, POWER.ballpain.seconds - this.t); if (this.left <= 0) { this.letGo(); return; }
      // the owner was put down somewhere else: the ball comes along
      if (Math.hypot(v.pos.x - this.home.x, v.pos.y - this.home.y, v.pos.z - this.home.z) > 12 + v.speed * dt * 3) { const k = v.def.half.z + T.r + 1.5; b.setTranslation({ x: v.pos.x - v.fwd.x * k, y: v.pos.y + T.r + 0.3, z: v.pos.z - v.fwd.z * k }, true); b.setLinvel(v.vel, true); this.now.set(v.pos.x - v.fwd.x * k, v.pos.y + T.r + 0.3, v.pos.z - v.fwd.z * k); this.was.copy(this.now); } Object.assign(this.home, v.pos);
      if (this.joint && v.speed > T.snap) this.testChain(p); if (isPlayer(v.id) && this.joint) this.follow(p, dt);
      // brake check: it keeps rolling, you do not
      const rx = p.x - v.pos.x, rz = p.z - v.pos.z, s = v.mods.scale, close = (this.vel.x - v.vel.x) * v.fwd.x + (this.vel.z - v.vel.z) * v.fwd.z; if (!isPlayer(v.id) && this.t > 0.6 && close > T.own && this.t - (this.last.get(v.id) ?? -9) > 0.6 && Math.abs(rx * v.right.x + rz * v.right.z) < v.def.half.x * s + 0.4 && -(rx * v.fwd.x + rz * v.fwd.z) < v.def.half.z * s + T.r + 0.3) this.strike(v, { x: p.x + v.fwd.x * T.r, y: p.y, z: p.z + v.fwd.z * T.r }, v.fwd.x, v.fwd.z, close);
    } else { this.left = 0; if ((this.freeT += dt) > T.loose || p.y < v.pos.y - 60) this.over = 'done'; }
    if (this.speed > 5 && this.tick % 2 === 1) g.props.smashInRadius({ x: p.x + this.vel.x * dt * 2, y: p.y, z: p.z + this.vel.z * dt * 2 }, T.r + 0.55, 8 + this.speed * 0.5, this.ownerId);
  }
  /** It is a present, not an anchor: the ball never pulls the player back or round. When the chain is taut it is the ball that gets the speed, and one that hangs behind a corner jumps after the car. */
  private follow(p: V3, dt: number): void {
    this.aside(p, dt); const v = this.owner, a = this.anchorNow(this.an), dx = p.x - a.x, dz = p.z - a.z, l = Math.hypot(dx, dz) || 1, nx = dx / l, nz = dz / l, reach = T.rope * v.mods.scale; if (l < reach * 0.8) { this.slack = 0; return; }
    const out = (this.vel.x - v.vel.x) * nx + (this.vel.z - v.vel.z) * nz; if (out > -1) { const k = Math.min(1, 14 * dt), add = (-1 - out) * k - Math.max(0, out); this.body.setLinvel({ x: this.vel.x + nx * add, y: this.vel.y, z: this.vel.z + nz * add }, true); }
    this.slack = l > reach * 1.15 ? this.slack + dt : 0; if (this.slack > 0.25) { this.slack = 0; const k = v.def.half.z + T.r + 1.5; this.body.setTranslation({ x: v.pos.x - v.fwd.x * k, y: v.pos.y + T.r + 0.3, z: v.pos.z - v.fwd.z * k }, true); this.body.setLinvel(v.vel, true); }
  }
  /** Written down as well: a taut chain sets the speed of the ball from this.vel in the same step, and a push it did not know of was lost. So the ball swung through behind the tail, in front of the picture, all the time. */
  private push(x: number, y: number, z: number): void { const v = this.vel; v.x += x; v.y += y; v.z += z; this.body.setLinvel(v, true); }
  /** Straight on, the player's ball trails beside the tail and not behind it, so that car, lamps and road stay free. A push of the hand, no more: in a drift it swings where it wants. */
  private aside(p: V3, dt: number): void {
    const v = this.owner, s = v.mods.scale, x = p.x - v.pos.x, z = p.z - v.pos.z, lat = x * v.right.x + z * v.right.z, lon = x * v.fwd.x + z * v.fwd.z, up = p.y - v.pos.y; if (up > T.r + 0.35 * s && v.grounded > 1) this.push(0, -(this.vel.y > 0 ? 95 : 40) * dt, 0); /* thrown up by a kerb or a wreck it comes down again at once: up there it hangs before the lens */ const mid = Math.abs(lat) < 1.3 * s; if (lon > -v.def.half.z * s * 0.6 || v.speed < 3 || (Math.abs(v.latSpeed) > 5 && !mid)) return;
    if (this.hold > 0) this.hold--; else if (Math.abs(lat) > 1.2 * s) this.side = Math.sign(lat);
    if (this.tick % 20 === 0) { const wall = (q: number): boolean => wallNear(this.c.g, v.pos, 1, v.right.x * q, v.right.z * q, 3.6 * s); if (wall(this.side) && !wall(-this.side)) { this.side = -this.side; this.hold = 60; } } // along a wall it goes over to the free side
    const vl = (this.vel.x - v.vel.x) * v.right.x + (this.vel.z - v.vel.z) * v.right.z, a = clamp((this.side * 1.9 * s - lat) * (mid ? 26 : 14) - vl * 5, mid ? -40 : -26, mid ? 40 : 26) * dt; this.push(v.right.x * a, 0, v.right.z * a);
  }
  private slack = 0; /** Where the player's ball swings when nothing pulls it elsewhere: -1 = left of the tail, over the road, 1 = right. Never between the lens and the car. */ private side = -1; private hold = 0;
  /** Does anything solid stand between the car and the ball? Buildings: a thin ray. Props: a fat one, because a pole passes by between two steps. */
  private testChain(p: V3): void {
    const { g } = this.c, ph = g.physics, a = this.anchorNow(this.an), d = this.dir; d.x = p.x - a.x; d.y = p.y - a.y; d.z = p.z - a.z; const l = Math.hypot(d.x, d.y, d.z); if (l < T.r + 1.4) return; d.x /= l; d.y /= l; d.z /= l;
    const h = this.tick % 2 ? null : ph.ray(a, d, l - T.r, Layer.WORLD | Layer.SETPIECE, this.body); if (h && Math.abs(h.normal.y) < 0.5) { this.snap(h.point); return; }
    a.x += d.x * 0.7; a.y += d.y * 0.7; a.z += d.z * 0.7; const c = ph.world.castShape(a, IDQ, d, (FAT ??= new ph.R.Ball(0.34))!, 0, l - T.r - 0.7, true, undefined, ph.groups(0xffff, Layer.PROP)), ref = c && ph.ref(c.collider.handle); if (!c || ref?.kind !== 'prop') return;
    const k = c.collider, q = k.translation(), top = q.y + (k.shapeType() === ph.R.ShapeType.Cuboid ? k.halfExtents()!.y : k.halfHeight()) - (this.owner.pos.y); g.props.smash(ref.index, this.vel, 1.6, this.ownerId); if (top > T.pole) this.snap({ x: q.x, y: a.y, z: q.z }); // low things are mown down, poles win
  }
  private snap(at: V3): void { const { g } = this.c; g.fx.burst('sparks', at, { power: 2, count: 30 }); g.audio.play('ball_hit', { pos: at, rate: 1.6 }); this.c.say(this.owner, 'CHAIN SNAPPED', undefined, 'bad'); this.letGo(); }
  private letGo(): void { if (this.joint) { this.c.wide(this.owner, false); this.c.g.physics.world.removeImpulseJoint(this.joint, true); this.joint = null; } this.freeT = 0; this.left = 0; }
  again(): boolean {
    if (!this.joint || this.t < 0.5) return false; const v = this.owner; this.letGo(); this.body.linvel(this.vel); const k = 16; this.body.setLinvel({ x: this.vel.x + v.fwd.x * k, y: this.vel.y + 6, z: this.vel.z + v.fwd.z * k }, true); this.c.g.audio.play('ball_hit', { pos: v.pos, rate: 1.2 }); return true;
  }
  contact(k: Contact): void {
    const mine = k.a === this.ref ? k.b : k.b === this.ref ? k.a : null; if (!mine) return; const { g } = this.c, sg = k.a === this.ref ? -1 : 1, s = k.speed;
    if (mine.kind !== 'vehicle') { if (s > 7) { g.audio.play('ball_hit', { pos: k.point, vol: clamp(s / 26, 0.2, 1), rate: 0.9 + Math.random() * 0.2 }); g.fx.burst('sparks', k.point, { power: clamp(s / 14, 0.5, 2), count: 12 }); if (s > 14) g.fx.shake(0.12, k.point); } return; }
    const v = mine.vehicle; if (v === this.owner) return; const nx = k.normal.x * sg, nz = k.normal.z * sg, o = this.old[this.tick % 5];
    this.strike(v, k.point, nx, nz, Math.max(s, (o.x - v.vel.x) * nx + (o.z - v.vel.z) * nz)); // the solver may have softened the blow before it tells us
  }
  private strike(v: Vehicle, at: V3, nx: number, nz: number, s: number): void {
    const { g } = this.c, own = v === this.owner, now = this.t; if (s < (own ? T.own : T.strike * 0.45) || now - (this.last.get(v.id) ?? -9) < 0.45) return; this.last.set(v.id, now); const vl = this.speed || 1, l0 = Math.hypot(nx * 0.4 + this.vel.x / vl, nz * 0.4 + this.vel.z / vl) || 1, x = (nx * 0.4 + this.vel.x / vl) / l0, z = (nz * 0.4 + this.vel.z / vl) / l0, h = heft(v), f = clamp(s / 11, 0.5, 3), hero = isHero(v), dv = Math.min(24, T.dv + s * 0.35) * h * (own ? 0.5 : hero ? 0.6 : 1);
    g.fx.burst('sparks', at, { power: 2, count: 36 }); g.audio.play('ball_hit', { pos: at, vol: clamp(s / 18, 0.5, 1) }); this.c.art.flash.glint(at, 1.6, 1); g.fx.shake(0.4, at);
    unhitch(g, v, own ? 0 : this.ownerId); shove(g, v, x * dv, (own ? 3 : hero ? 4 : 7) * h, z * dv, own ? 0 : this.ownerId); g.vehicles.damage(v, at, { x, y: 0.1, z }, f); const r = g.rng.range(-1, 1); spin(v, z * 2.5 * h, r * 3.5 * h, -x * 2.5 * h); v.stun = Math.max(v.stun, hero ? 0.6 : 0.5);
    if (own) { this.c.say(v, 'OWN GOAL', 'Never brake-check a wrecking ball', 'bad'); if (s > 27 * v.def.handling.armour) g.vehicles.wreck(v, 0, 'powerup', f); return; }
    if (!v.wrecked && (hero ? s > 21 * v.def.handling.armour || v.health < 0.18 : s > T.strike * Math.max(0.8, v.def.handling.armour))) finishOff(g, v, this.ownerId, f);
    this.hits++; if (isPlayer(this.ownerId)) g.fx.slowmo(0.45, 0.12); this.c.pay(this.ownerId, this.hits > 1 ? `WRECKING BALL x${this.hits}` : 'WRECKING BALL', 160 + 25 * Math.min(10, this.hits), at);
  }
  post(): void { this.was.copy(this.now); this.rw.copy(this.rn); const p = this.body.translation(), r = this.body.rotation(); this.now.set(p.x, p.y, p.z); this.rn.set(r.x, r.y, r.z, r.w); }
  /** How the ball lay when the chain let go, and its body at that moment. */ private lay = new THREE.Quaternion(); private lay0 = new THREE.Quaternion();
  draw(dt: number, alpha: number): void {
    const { g } = this.c, v = this.owner, fade = this.freeT > T.loose - 0.4 ? clamp((T.loose - this.freeT) / 0.4, 0, 1) : 1; B.lerpVectors(this.was, this.now, alpha); this.mesh.position.copy(B); this.mesh.scale.setScalar(T.r * Math.min(1, this.t * 6) * fade);
    if (this.speed > 9 && (this.grindT -= dt) <= 0) { const y = floorAt(g, B.x, B.z, B.y - T.r); if (B.y - y < T.r + 0.2) { this.grindT = 0.05; g.fx.burst('sparks', { x: B.x, y: y + 0.08, z: B.z }, { power: 0.5, count: 4, vel: this.vel }); } }
    if (!this.joint) { this.chain.count = 0; this.mesh.quaternion.slerpQuaternions(this.rw, this.rn, alpha).multiply(R1.copy(this.lay0).invert()).multiply(this.lay); return; }
    // the chain hangs from a hook under the bumper; the eye of the ball always looks up the chain
    const s = v.mods.scale, low = floorAt(g, B.x, B.z, B.y - T.r) + 0.05; pose(v, alpha, P, Q); A.set(0, 0.34, v.def.half.z - 0.02).multiplyScalar(s).applyQuaternion(Q).add(P); C.copy(A).sub(B); const far = C.length() || 1; C.divideScalar(far); C.y = Math.max(C.y, 0.16); C.normalize(); this.mesh.quaternion.setFromUnitVectors(UP, C); this.lay.copy(this.mesh.quaternion); this.lay0.copy(this.rn);
    C.multiplyScalar(T.r * 1.28).add(B); const len = Math.max(0.01, A.distanceTo(C)), L = 0.31 * Math.min(1.5, Math.max(1, s)), n = clamp(Math.round(Math.max(len, T.rope * s * 0.72) / L), 2, LINKS), sag = Math.sqrt(Math.max(0, (n * L) * (n * L) - len * len)) * 0.42; let px = A.x, py = A.y, pz = A.z; this.chain.count = n;
    for (let i = 0; i < n; i++) { const e = (i + 1) / n; X.lerpVectors(A, C, e); X.y = Math.max(low, X.y - Math.sin(e * Math.PI) * sag); P.set(X.x - px, X.y - py, X.z - pz); const l = P.length() || 0.01, q = clamp(l / 0.31, 0.8, 2.6); P.divideScalar(l); Q.setFromUnitVectors(UP, P); if (i & 1) Q.multiply(ROLL); P.set((px + X.x) / 2, (py + X.y) / 2, (pz + X.z) / 2); px = X.x; py = X.y; pz = X.z; S1.setScalar(q); this.chain.setMatrixAt(i, M.compose(P, Q, S1)); }
    this.chain.instanceMatrix.needsUpdate = true;
  }
  threatens(v: Vehicle): boolean { if (v === this.owner || !this.joint) return false; const dx = v.pos.x - this.now.x, dz = v.pos.z - this.now.z; return Math.hypot(dx, dz) < 13; }
  end(_why: EndReason): void {
    const ph = this.c.g.physics; if (this.joint) { this.c.wide(this.owner, false); if (this.joint.isValid()) ph.world.removeImpulseJoint(this.joint, true); this.joint = null; }
    this.c.art.balls.delete(this.body.handle); ph.untag(this.collider); ph.world.removeRigidBody(this.body); this.chain.count = 0; this.c.art.put(this.mesh); this.c.art.put(this.chain); this.last.clear();
  }
}
