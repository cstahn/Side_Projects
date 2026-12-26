/**
 * LOVE TRAP: a roof magnet. Pods, junk and unlucky racers are dragged in, orbit you for a while and are then spat out forwards, one by one.
 * Boosting breaks the pull completely. Pressing the button again spits early.
 */
import * as THREE from 'three';
import type RAPIER from '@dimforge/rapier3d-compat';
import type { Vehicle } from '../../core/types';
import type { LightHandle } from '../../core/contracts';
import { clamp, smooth } from '../../core/math';
import { POWER, TUNE } from '../defs';
import { gentle, nameOf, TAKEN, alive, brand, chunksNear, floorAt, ghost, isHero, isPlayer, same, servo, shove, spin, unhitch, type Ctx, type EndReason } from '../kit';
import { dials, pose } from '../art';
import { roofOf } from '../shape';
import { Base } from './base';

const T = TUNE.lovetrap, P = new THREE.Vector3(), Q = new THREE.Quaternion(), O = new THREE.Vector3();
interface Catch { v: Vehicle; id: number; grab: number; slot: number; ghost: boolean; /** Seconds in orbit. */ held?: number }

export class LoveTrap extends Base {
  readonly id = 'lovetrap' as const;
  /** Everyone in range. grab 1 = in orbit. */ readonly caught: Catch[] = [];
  private chunks: RAPIER.RigidBody[] = []; private tick = 0; private phase = 0; private slots = 0; private spitting = false; private spitT = 0; private thrown = 0; private heroThrown = 0; /** The player has had their two seconds: not again. */ private let_ = false;
  /** A workshop magnet on the roof, one thin ring on the road, and whatever small steel lies about on its way to it. */ private magnet: THREE.Mesh; private field: THREE.Mesh; private scrap: THREE.Mesh; private lamp: LightHandle;
  constructor(c: Ctx, v: Vehicle) {
    super(c, v); this.left = POWER.lovetrap.seconds; this.magnet = c.art.take('magnet', v); this.field = c.art.take('field', v); this.scrap = c.art.take('scrap', v);
    this.lamp = c.g.gfx.light(v.pos, 0xffe2c4, 0.2, 4); c.g.audio.play('magnet', { pos: v.pos }); c.wide(v, true);
  }
  get orbiting(): number { let n = 0; for (const k of this.caught) if (k.grab >= 1) n++; return n; }

  fixed(dt: number): void {
    this.clock(dt); const { g } = this.c, o = this.owner, by = this.ownerId, s = o.mods.scale; this.phase += T.w * dt; this.tick++;
    if (!this.spitting && this.t >= POWER.lovetrap.seconds) this.spit();
    // ---- who is in range
    if (!this.spitting) {
      if (this.tick % 6 === 1) chunksNear(g, o.pos, 22, T.chunks, this.c.art.balls, this.chunks);
      for (const v of g.vehicles.list) if (v !== o && !(this.let_ && isPlayer(v.id)) && !this.caught.some((k) => k.v === v) && Math.hypot(v.pos.x - o.pos.x, v.pos.z - o.pos.z) < T.r && Math.abs(v.pos.y - o.pos.y) < 9) { this.caught.push({ v, id: v.id, grab: 0, slot: -1, ghost: false }); if (isPlayer(v.id)) this.c.say(v, 'LOVE TRAP', `from ${nameOf(g, by)}`, 'bad'); }
    }
    for (let i = this.caught.length - 1; i >= 0; i--) {
      const k = this.caught[i], v = k.v; if (!same(g, v, k.id)) { this.drop(i); continue; }
      const dx = o.pos.x - v.pos.x, dy = o.pos.y - v.pos.y, dz = o.pos.z - v.pos.z, d = Math.hypot(dx, dz) || 1, hero = isHero(v), mass = v.body.mass();
      if (k.grab < 1) {
        if (d > T.r + 4 || this.spitting) { this.drop(i); continue; }
        const free = v.boosting, close = smooth(T.r, T.near, d);
        if (free) { k.grab = Math.max(0, k.grab - 4 * dt); continue; }                                        // the counter: full throttle, no pull at all
        if (mass > T.heavy) { if (!hero) shove(g, v, dx / d * 8 * dt * close, 0, dz / d * 8 * dt * close, 0); continue; } // a tanker only leans your way
        const a = (hero ? 9 + 17 * close : 26 + 60 * close) * dt; if (!hero && d < T.r * 0.9) unhitch(g, v, by);
        v.body.applyImpulse({ x: (dx / d) * a * mass, y: 0, z: (dz / d) * a * mass }, true); if (hero) v.stun = Math.max(v.stun, 0.12 * close);
        if (!hero) { const m = v.vel; v.body.applyImpulse({ x: (o.vel.x - m.x) * 2.2 * close * dt * mass, y: 0, z: (o.vel.z - m.z) * 2.2 * close * dt * mass }, true); }
        if (!hero && !k.ghost && d < T.near) { k.ghost = true; ghost(g, v, true); }                            // no bumping on the way in
        k.grab = d < T.near * (hero ? 0.85 : 1.15) ? k.grab + dt / (hero ? T.grabHero : T.grabPod) : Math.max(0, k.grab - dt);
        if (k.grab >= 1) {
          let heroes = 0, n = 0; for (const q of this.caught) if (q !== k && q.grab >= 1) { n++; if (isHero(q.v)) heroes++; }
          if (n >= T.max || (hero && heroes >= T.heroes)) k.grab = 0.6; else { k.grab = 1; if (!k.ghost) { k.ghost = true; ghost(g, v, true); } k.slot = this.slots++; g.vehicles.credit(v, by); g.audio.play('magnet', { pos: v.pos, vol: 0.5, rate: 1.3 + 0.1 * n }); if (isPlayer(by)) this.c.pay(by, 'NEW ADMIRER', 120, v.pos); }
        }
        continue;
      }
      // ---- in orbit
      if (hero && v.boosting && !this.spitting) { k.grab = 0; if (k.ghost) { k.ghost = false; ghost(g, v, false); } shove(g, v, v.fwd.x * 10, 2, v.fwd.z * 10, 0); continue; }
      if (gentle(g, v, by) && (k.held = (k.held ?? 0) + dt) > TAKEN - 1) { this.let_ = true; this.drop(i); shove(g, v, o.fwd.x * 4, 0, o.fwd.z * 4, by); continue; } // and out, the way everybody is going
      const a = this.phase + k.slot * 2.39996, R = (T.orbit + v.def.half.z * 0.35) * (0.6 + 0.4 * s), ox = Math.cos(a) * R, oz = Math.sin(a) * R, ahead = (ox * o.fwd.x + oz * o.fwd.z) / R, hgt = (5.4 - 1.2 * ahead) * (0.55 + 0.45 * s);
      const wx = o.vel.x - Math.sin(a) * R * T.w + (ox + dx) * 5, wz = o.vel.z + Math.cos(a) * R * T.w + (oz + dz) * 5, wy = o.vel.y * 0.5 + (hgt + dy) * 5; servo(v.body, wx, wy, wz, 150, dt); v.stun = Math.max(v.stun, 0.3); if (this.tick % 30 === 0) g.vehicles.credit(v, by);
      if (this.tick % 20 === i % 20) spin(v, Math.sin(a * 2) * 0.8, 0.5, Math.cos(a * 3) * 0.8);
    }
    // ---- junk
    for (let i = 0; i < this.chunks.length; i++) {
      const b = this.chunks[i]; if (!alive(b)) { this.chunks.splice(i--, 1); continue; } const p = b.translation(), a = this.phase * 1.7 + i * 2.39996, R = 3.6 + (i % 4) * 0.5, ox = Math.cos(a) * R, oz = Math.sin(a) * R, near = Math.hypot(p.x - o.pos.x, p.z - o.pos.z), ahead = (ox * o.fwd.x + oz * o.fwd.z) / R; // high behind the car, so the junk never hangs between you and the road
     
      servo(b, o.vel.x - Math.sin(a) * R * T.w * 1.7 + (o.pos.x + ox - p.x) * 5, o.vel.y + (o.pos.y + 4.5 - 1.5 * ahead + (i % 4) * 0.35 - p.y) * 5, o.vel.z + Math.cos(a) * R * T.w * 1.7 + (o.pos.z + oz - p.z) * 5, near < 12 ? 160 : 60, dt); if (this.tick % 30 === 0) brand(g, b, by);
    }
    if (this.spitting) this.spitStep(dt);
  }

  shaken(v: Vehicle): void { this.let_ = true; const i = this.caught.findIndex((k) => k.v === v); if (i >= 0) this.drop(i); }
  private drop(i: number): void { const k = this.caught[i]; if (k.ghost) ghost(this.c.g, k.v, false); this.caught.splice(i, 1); }
  again(): boolean { if (this.spitting || this.t < 0.5) return false; this.spit(); return true; }
  private spit(): void { this.spitting = true; this.spitT = 0; for (let i = this.caught.length - 1; i >= 0; i--) if (this.caught[i].grab < 1) this.drop(i); this.c.g.fx.shake(0.35, this.owner.pos); }
  /** Machine-gun style: one car every few hundredths, aimed where you look, all the junk with the first shot. */
  private spitStep(dt: number): void {
    const { g } = this.c, o = this.owner, by = this.ownerId; this.spitT -= dt; if (this.spitT > 0) return; this.spitT = T.gap;
    if (this.chunks.length) { const r = g.rng; for (const b of this.chunks) if (alive(b)) { brand(g, b, by); b.setLinvel({ x: o.vel.x + o.fwd.x * 45 + r.range(-9, 9), y: 5 + r.range(0, 6), z: o.vel.z + o.fwd.z * 45 + r.range(-9, 9) }, true); } this.chunks.length = 0; }
    let k: Catch | null = null, best = -9; for (const q of this.caught) { const f = (q.v.pos.x - o.pos.x) * o.fwd.x + (q.v.pos.z - o.pos.z) * o.fwd.z; if (f > best) { best = f; k = q; } }
    if (!k) { this.over = 'done'; return; } this.drop(this.caught.indexOf(k));
    const v = k.v, side = clamp((v.pos.x - o.pos.x) * o.right.x + (v.pos.z - o.pos.z) * o.right.z, -7, 7), sp = T.spit * (isHero(v) ? 0.6 : 1), fx = o.fwd.x, fz = o.fwd.z, l = Math.hypot(fx, fz) || 1;
    // meet the road about 35 m ahead: straight, a little spread out, not up into the sky
    v.body.setLinvel({ x: o.vel.x + fx / l * sp - o.right.x * side * 0.9, y: 3.2, z: o.vel.z + fz / l * sp - o.right.z * side * 0.9 }, true); g.vehicles.credit(v, by); spin(v, g.rng.range(-3, 3), g.rng.range(-3, 3), g.rng.range(-2, 2)); v.stun = Math.max(v.stun, 0.8);
    g.vehicles.damage(v, { x: v.pos.x - fx * v.def.half.z, y: v.pos.y + 0.6, z: v.pos.z - fz * v.def.half.z }, o.fwd, 1); this.thrown++; if (isHero(v)) this.heroThrown++;
    g.audio.play('shockwave', { pos: v.pos, vol: 0.55, rate: 1.7 + this.thrown * 0.12 }); g.fx.burst('dust', v.pos, { power: 0.8, count: 5, vel: v.vel }); g.fx.shake(0.2, o.pos);
  }

  draw(_dt: number, alpha: number): void {
    const o = this.owner, s = o.mods.scale, roof = roofOf(this.c.g, o); pose(o, alpha, P, Q); const pop = Math.min(1, this.t * 6), hum = this.spitting ? 0 : 0.004 * Math.sin(this.t * 90), fade = this.spitting ? 0.3 : 1;
    O.set(hum, roof.y * s, roof.z * s).applyQuaternion(Q).add(P); this.magnet.position.copy(O); this.magnet.quaternion.copy(Q); this.magnet.scale.setScalar(1.3 * s * pop);
    // on the road: one thin ring that closes in, and small things that come with it
    const y = floorAt(this.c.g, P.x, P.z, P.y); this.field.position.set(P.x, Math.min(y, P.y + 0.5) + 0.07, P.z); this.field.scale.setScalar(9.5 * Math.sqrt(s)); dials(this.field).uK.value = pop * fade; this.scrap.visible = !this.spitting; this.scrap.position.set(P.x, Math.min(y, P.y + 0.5), P.z); (dials(this.scrap).uCol2.value as THREE.Vector3).set(7.5 * s, (roof.y + 0.85) * s, 1);
    this.lamp.pos.x = P.x - o.fwd.x * 1.6; this.lamp.pos.y = P.y + (roof.y + 1.5) * s; this.lamp.pos.z = P.z - o.fwd.z * 1.6; this.lamp.intensity = 0.2 * fade;
  }
  threatens(v: Vehicle): boolean { return !this.spitting && v !== this.owner && isHero(v) && this.caught.some((k) => k.v === v && k.id === v.id); }
  end(why: EndReason): void {
    this.c.wide(this.owner, false); this.c.art.put(this.magnet); this.c.art.put(this.field); this.c.art.put(this.scrap); this.lamp.kill();
    if (why === 'done' && this.thrown) this.c.pay(this.ownerId, this.heroThrown ? 'IT IS NOT YOU, IT IS ME' : this.thrown > 1 ? `LOVE BOMB x${this.thrown}` : 'BREAK-UP', 220 * this.thrown + 600 * this.heroThrown, this.owner.pos);
    for (let i = this.caught.length - 1; i >= 0; i--) this.drop(i); this.chunks.length = 0;
  }
}
