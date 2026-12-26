/** SPIN CYCLE: a dust devil with somebody's washing in it. It hunts the leader, faster than they drive, but it corners like a wardrobe. */
import * as THREE from 'three';
import type RAPIER from '@dimforge/rapier3d-compat';
import type { ActorId, V3, Vehicle } from '../../core/types';
import { Layer } from '../../core/contracts';
import { clamp, damp, headingOf, smooth, wrapPi } from '../../core/math';
import { POWER, TUNE } from '../defs';
import { finishOff, nameOf, alive, brand, chunksNear, floorAt, ghost, heft, isHero, isPlayer, leaderBut, same, servo, shove, spin, unhitch, type Ctx, type EndReason } from '../kit';
import { devilR, dials, WASH } from '../art';
import { Base } from './base';

const T = TUNE.spincycle, O: V3 = { x: 0, y: 0, z: 0 }, D: V3 = { x: 0, y: 0, z: 0 };
const P = new THREE.Vector3(), Q = new THREE.Quaternion(), E = new THREE.Euler(), S = new THREE.Vector3(), M = new THREE.Matrix4();
interface Load { v: Vehicle; id: ActorId; t: number }

export class SpinCycle extends Base {
  readonly id = 'spincycle' as const; override readonly tied = false;
  readonly pos: V3 = { x: 0, y: 0, z: 0 }; heading = 0; speed = 0; target: Vehicle | null = null; private targetId: ActorId = 0;
  readonly loads: Load[] = []; private free = new Map<ActorId, number>(); private chunks: RAPIER.RigidBody[] = []; private tick = 0; private was: V3 = { x: 0, y: 0, z: 0 }; private tossed = 0; private done = -1;
  private devil: THREE.Mesh; private litter: THREE.Mesh; private wash: THREE.InstancedMesh[]; private dust = 0; private mark: THREE.Mesh; private caught = false; private hum = 0; private floor = 0;
  constructor(c: Ctx, v: Vehicle) {
    super(c, v); this.left = POWER.spincycle.seconds; const p = this.pos, f = v.fwd; p.x = v.pos.x + f.x * 10; p.z = v.pos.z + f.z * 10; p.y = this.floor = v.pos.y; Object.assign(this.was, p); this.heading = headingOf(v.vel.x || f.x, v.vel.z || f.z); if (v.speed < 4) this.heading = headingOf(f.x, f.z); this.speed = Math.max(T.min + 8, v.speed + 6);
    this.devil = c.art.take('devil'); this.litter = c.art.take('litter'); this.wash = WASH.map((w) => c.art.take(w.id) as THREE.InstancedMesh); this.mark = c.art.take('mark'); c.g.audio.play('magnet', { pos: p, rate: 0.4 }); this.aim();
  }
  /** Who it wants. Racers first; on an empty road it goes shopping in traffic. */
  private aim(): void { const { g } = this.c; let t = same(g, this.owner, this.ownerId) ? leaderBut(g, this.owner) : null; if (!t || t.wrecked || this.free.has(t.id)) { t = null; let best = 1e9; for (const o of g.vehicles.list) { if (o === this.owner || o.wrecked || this.free.has(o.id)) continue; const d = Math.hypot(o.pos.x - this.pos.x, o.pos.z - this.pos.z), a = Math.abs(wrapPi(headingOf(o.pos.x - this.pos.x, o.pos.z - this.pos.z) - this.heading)), s = d * (1 + a) * (isHero(o) ? 0.4 : 1); if (d < 200 && s < best) { best = s; t = o; } } } this.target = t; this.targetId = t?.id ?? 0; }
  fixed(dt: number): void {
    this.clock(dt); const { g } = this.c, p = this.pos; this.tick++; Object.assign(this.was, p); if (this.left <= 0 && this.done < 0) this.done = 0;
    if (this.done >= 0) { this.done += dt; if (this.done > 0.9) { this.over = 'done'; return; } }
    const t = this.target; if ((!t || !same(g, t, this.targetId) || t.wrecked || this.free.has(t.id)) && this.tick % 6 === 0) this.aim();
    // ---- drive: quick on the straight, hopeless in corners
    let want = 34; if (this.target) { const dx = this.target.pos.x - p.x, dz = this.target.pos.z - p.z, d = Math.hypot(dx, dz), e = wrapPi(headingOf(dx, dz) - this.heading), max = T.turn * (1.35 - 0.6 * smooth(T.min, T.max, this.speed)) * (isHero(this.target) ? 1 : 2.4); this.heading += clamp(e * 2.5, -max, max) * dt; const off = Math.abs(e); want = clamp(this.target.speed * 1.18 + 8, T.min, T.max); if (off > 0.9) want = T.min; if (off > 2.4 && d < 25) want = T.min * 0.8; }
    this.speed = damp(this.speed, want, this.speed > want ? 0.9 : 1.5, dt); const fx = -Math.sin(this.heading), fz = -Math.cos(this.heading);
    O.x = p.x; O.y = p.y + 1.6; O.z = p.z; D.x = fx; D.y = 0; D.z = fz; const h = this.tick % 2 ? null : g.physics.ray(O, D, 4 + this.speed * dt * 3, Layer.WORLD);
    if (h && Math.abs(h.normal.y) < 0.5) { const nx = h.normal.x, nz = h.normal.z, into = fx * nx + fz * nz; if (into < 0) { let rx = fx - nx * into * 1.35, rz = fz - nz * into * 1.35; const l = Math.hypot(rx, rz); if (l < 0.05) { rx = nx; rz = nz; } this.heading = headingOf(rx, rz); this.speed *= 0.82; g.fx.burst('dust', h.point, { power: 1.4, count: 12 }); } }
    p.x += -Math.sin(this.heading) * this.speed * dt; p.z += -Math.cos(this.heading) * this.speed * dt; if (this.tick % 6 === 0) { O.x = p.x; O.y = p.y + 2; O.z = p.z; D.x = 0; D.y = -1; const q = g.physics.ray(O, D, 40, Layer.WORLD); this.floor = q ? q.point.y : floorAt(g, p.x, p.z, p.y); } p.y = damp(p.y, this.floor, 9, dt);
    // ---- the drum
    const by = this.ownerId, open = this.done < 0; for (const [id, until] of this.free) if (this.t > until) this.free.delete(id);
    if (open && this.tick % 3 === 0) g.props.smashInRadius(p, T.core * 0.75, 20, by); if (this.tick % 6 === 2) chunksNear(g, p, T.r * 1.5, 26, this.c.art.balls, this.chunks);
    if (open) for (const v of g.vehicles.list) {
      if (v === this.owner || this.free.has(v.id) || this.loads.some((l) => l.v === v)) continue; const dx = p.x - v.pos.x, dz = p.z - v.pos.z, d = Math.hypot(dx, dz); if (d > T.r + v.def.half.z * 0.4 || Math.abs(v.pos.y - p.y) > 7) continue;
      const q = heft(v); if (v.body.mass() > 6500) { shove(g, v, dx / d * 20 * dt, 0, dz / d * 20 * dt, 0); if (d < T.core && this.tick % 20 === 0) { g.vehicles.damage(v, v.pos, { x: 0, y: 1, z: 0 }, 0.6); shove(g, v, 0, 2.4 * q, 0, by); } continue; }
      if (d < T.core + v.def.half.x) { this.loads.push({ v, id: v.id, t: 0 }); ghost(g, v, true); unhitch(g, v, by); g.vehicles.credit(v, by); if (isPlayer(v.id)) this.c.say(v, 'SPIN CYCLE', `from ${nameOf(g, by)}`, 'bad'); if (v === this.target) this.caught = true; } else { shove(g, v, dx / d * 26 * dt * q, 0, dz / d * 26 * dt * q, 0); }
    }
    for (let i = this.loads.length - 1; i >= 0; i--) {
      const l = this.loads[i], v = l.v; if (!same(g, v, l.id)) { ghost(g, v, false); this.loads.splice(i, 1); continue; } l.t += dt; const hero = isHero(v), max = hero ? T.catchHero : T.catchPod;
      if (l.t > max || !open) { this.toss(l); this.loads.splice(i, 1); continue; }
      const f = l.t / max, a = this.t * 7 + v.id * 1.9, R = 3 + f * 1.4, up = 1 + f * 6; servo(v.body, fx * this.speed + (p.x + Math.cos(a) * R - v.pos.x) * 6 - Math.sin(a) * R * 5, (p.y + up - v.pos.y) * 5, fz * this.speed + (p.z + Math.sin(a) * R - v.pos.z) * 6 + Math.cos(a) * R * 5, 170, dt); v.body.setAngvel({ x: Math.sin(l.t * 5) * 1.6, y: -8, z: Math.cos(l.t * 4) * 1.6 }, true); v.stun = Math.max(v.stun, 0.35);
    }
    for (let i = this.chunks.length - 1; i >= 0; i--) { const b = this.chunks[i]; if (!alive(b)) { this.chunks.splice(i, 1); continue; } const q = b.translation(), a = this.t * 8 + i * 2.4, up = 1 + ((this.t * 3 + i * 1.3) % 8), R = 1.6 + up * 0.45; servo(b, fx * this.speed - Math.sin(a) * R * 6 + (p.x + Math.cos(a) * R - q.x) * 6, (p.y + up - q.y) * 5, fz * this.speed + Math.cos(a) * R * 6 + (p.z + Math.sin(a) * R - q.z) * 6, 130, dt); if (this.tick % 40 === 0) brand(g, b, by); }
    if (this.caught && !this.loads.length && isHero(this.target ?? this.owner) && this.done < 0) this.done = 0; // got what it came for
    if ((this.hum -= dt) <= 0) { this.hum = 0.9; g.audio.play('magnet', { pos: p, vol: 0.5, rate: 0.42 }); }
  }
  shaken(v: Vehicle): void { // it overshoots: off to the other side, looking for somebody else
    this.free.set(v.id, 1e9); const i = this.loads.findIndex((l) => l.v === v); if (i >= 0) { ghost(this.c.g, v, false); this.loads.splice(i, 1); } if (this.target === v) this.target = null; const h = headingOf(v.vel.x || v.fwd.x, v.vel.z || v.fwd.z), s = wrapPi(this.heading - h) >= 0 ? 1 : -1; this.heading = h + s * 1.3; this.speed = Math.max(this.speed, T.min + 12); this.tick = 1;
  }
  private toss(l: Load): void {
    const { g } = this.c, v = l.v, hero = isHero(v), a = this.t * 7 + v.id * 1.9, r = g.rng; ghost(g, v, false); this.free.set(v.id, this.t + T.again); const k = hero ? 0.55 : 1, sx = -Math.sin(a), sz = Math.cos(a);
    v.body.setLinvel({ x: -Math.sin(this.heading) * this.speed * 0.55 + sx * 17 * k, y: 6.5 * k, z: -Math.cos(this.heading) * this.speed * 0.55 + sz * 17 * k }, true); spin(v, r.range(-3, 3) * k, 0, r.range(-3, 3) * k); g.vehicles.credit(v, this.ownerId); g.vehicles.damage(v, { x: v.pos.x + sx, y: v.pos.y + 0.8, z: v.pos.z + sz }, { x: -sx, y: 0, z: -sz }, hero ? 0.8 : 1.6); v.stun = Math.max(v.stun, 0.6); this.tossed++;
    if (!hero && !v.wrecked) finishOff(g, v, this.ownerId, 1.4); this.c.pay(this.ownerId, hero ? 'TUMBLE DRIED' : this.tossed > 1 ? `RINSE AND REPEAT x${this.tossed}` : 'RINSED', hero ? 700 : 110, v.pos);
  }
  draw(dt: number, alpha: number): void {
    const { g } = this.c, w = this.was, p = this.pos, x = w.x + (p.x - w.x) * alpha, y = w.y + (p.y - w.y) * alpha, z = w.z + (p.z - w.z) * alpha, open = smooth(0, 0.5, this.t) * (this.done >= 0 ? 1 - smooth(0.1, 0.9, this.done) : 1);
    const s = 0.25 + 0.75 * open; this.devil.position.set(x, y - 0.1, z); this.devil.scale.setScalar(s); dials(this.devil).uK.value = open; this.litter.position.set(x, y, z); this.litter.scale.setScalar(s);
    // the washing: every piece on its own way round, tumbling. What comes near the lens or between it and the player's car is not there
    let n = 0; this.wash.forEach((w, k) => { const all = WASH[k].n; let c = 0; for (let i = 0; i < all; i++, n++) { const h = (n * 0.618 + this.t * (0.05 + 0.03 * ((n * 7) % 3))) % 1, up = 1.3 + h * 8.8, a = n * 2.399 - this.t * (5.2 - 2.4 * h), r = (devilR(up) * (0.92 + 0.22 * ((n * 5) % 4) / 3) + 0.25) * s, turn = this.t * (1.5 + (n % 3) * 0.6);
      P.set(x + Math.cos(a) * r + Math.sin(g.time.real * 1.7 + h * 4.2) * h * h, y + up * s, z + Math.sin(a) * r); const q = (w === this.wash[4] ? 1.15 : 1.2) * s * smooth(0, 0.1, h) * smooth(1, 0.88, h) * this.c.art.room(P, 0.6); E.set(turn + n, -a, turn * 0.7 + n * 2.1); w.setMatrixAt(i, M.compose(P, Q.setFromEuler(E), S.setScalar(Math.max(q, 1e-4)))); c++; } w.count = c; w.instanceMatrix.needsUpdate = true; });
    if ((this.dust -= dt) <= 0) { this.dust = 0.06; const a = Math.random() * 6.283, r = 1.4 + Math.random() * 1.2; D.x = x + Math.cos(a) * r; D.y = y + 0.3; D.z = z + Math.sin(a) * r; g.fx.burst('dust', D, { power: 1, count: 2, size: 1.7, vel: { x: -Math.sin(a) * -9, y: 3, z: Math.cos(a) * -9 } }); }
    const t = this.target; if (t && this.done < 0 && isHero(t) && !isPlayer(t.id)) { /* the player is told in words */ this.mark.position.set(t.prevPos.x + (t.pos.x - t.prevPos.x) * alpha, t.pos.y + 0.12, t.prevPos.z + (t.pos.z - t.prevPos.z) * alpha); this.mark.scale.setScalar(3.1); this.mark.visible = true; } else this.mark.visible = false;
  }
  threatens(v: Vehicle): boolean { return this.done < 0 && (v === this.target || Math.hypot(v.pos.x - this.pos.x, v.pos.z - this.pos.z) < 25) && v !== this.owner; }
  end(_why: EndReason): void { const a = this.c.art; a.put(this.devil); a.put(this.litter); for (const w of this.wash) { w.count = 0; a.put(w); } a.put(this.mark); for (const l of this.loads) ghost(this.c.g, l.v, false); this.loads.length = 0; this.chunks.length = 0; this.free.clear(); this.target = null; }
}
