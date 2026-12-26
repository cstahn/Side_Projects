/** MOON BOOTS: a bubble of moon around your car. Slow things float off the road; whoever is fast and low hardly notices. */
import * as THREE from 'three';
import type RAPIER from '@dimforge/rapier3d-compat';
import type { V3, Vehicle } from '../../core/types';
import type { LightHandle } from '../../core/contracts';
import { clamp, smooth } from '../../core/math';
import { POWER, TUNE } from '../defs';
import { gentle, TAKEN, alive, brand, chunksNear, floorAt, heft, height, isHero, same, shove, spin, unhitch, type Ctx, type EndReason } from '../kit';
import { dials, pose } from '../art';
import { Base } from './base';

const T = TUNE.moonboots, P = new THREE.Vector3(), Q = new THREE.Quaternion(), LV: V3 = { x: 0, y: 0, z: 0 };
interface Floater { v: Vehicle; id: number; t: number; high: number; hop: number; base: number }

export class MoonBoots extends Base {
  readonly id = 'moonboots' as const;
  readonly inside: Floater[] = [];
  private chunks: RAPIER.RigidBody[] = []; /** The edge of the bubble: dust that hangs over the road where the moon begins. */ private dome: THREE.Mesh; /** Grit and leaves that rise off the road inside. */ private floaters: THREE.Mesh; private lamp: LightHandle; private tick = 0; private floated = 0;
  constructor(c: Ctx, v: Vehicle) {
    super(c, v); this.left = POWER.moonboots.seconds; this.dome = c.art.take('dome', v); this.floaters = c.art.take('floaters', v); this.lamp = c.g.gfx.light(v.pos, 0xd4e0f4, 0.22, 20);
    if (v.grounded > 0) shove(c.g, v, 0, 3, 0, 0); c.g.audio.play('magnet', { pos: v.pos, rate: 0.55 }); c.art.flash.ring(v.pos, T.r, 0.9, 0.8, v.up);
  }
  get r(): number { return T.r * Math.sqrt(this.owner.mods.scale) * smooth(0, 0.45, this.t) * (0.25 + 0.75 * smooth(0, 0.35, this.left)); }
  /** How much the moon has a hold on a racer: nothing for the fast and low, everything for the slow and the airborne. */
  static grip(v: Vehicle): number { return v.grounded === 0 ? 1 : clamp((T.safe - v.speed) / (T.safe - T.slow), 0, 1); }
  fixed(dt: number): void {
    this.clock(dt); const { g } = this.c, o = this.owner, by = this.ownerId, R = this.r; this.tick++; if (this.left <= 0) { this.over = 'time'; return; }
    const own = this.c.mod(o); own.gravity *= 0.72;                                                          // the owner floats a little further on every jump
    for (const v of g.vehicles.list) {
      if (v === o || this.inside.some((k) => k.v === v && k.id === v.id)) continue; const d = Math.hypot(v.pos.x - o.pos.x, v.pos.y - o.pos.y, v.pos.z - o.pos.z); if (d > R || v.body.mass() > 16000) continue;
      const hero = isHero(v), f: Floater = { v, id: v.id, t: 0, high: T.high * g.rng.range(0.7, 1.3) * (0.45 + 0.55 * heft(v)), hop: 0, base: v.pos.y - height(g, v) }; this.inside.push(f);
      if (!hero) { unhitch(g, v, by); shove(g, v, 0, T.lift * (0.55 + 0.45 * heft(v)), 0, by); const r = g.rng; spin(v, r.range(-0.9, 0.9), r.range(-0.6, 0.6), r.range(-0.9, 0.9)); this.floated++; if (this.floated <= 14) this.c.pay(by, this.floated > 1 ? `LIFT-OFF x${this.floated}` : 'LIFT-OFF', 70, v.pos); }
    }
    for (let i = this.inside.length - 1; i >= 0; i--) {
      const f = this.inside[i], v = f.v; if (!same(g, v, f.id)) { this.inside.splice(i, 1); continue; } const d = Math.hypot(v.pos.x - o.pos.x, v.pos.y - o.pos.y, v.pos.z - o.pos.z);
      if (d > R + 1.5) { if (!isHero(v)) shove(g, v, 0, -3, 0, by); if (gentle(g, v, by) && f.t > 0.3) { if (d < R + 40) continue; } this.inside.splice(i, 1); continue; }                     // out of the bubble: hello, gravity
      f.t += dt; const hero = isHero(v); if (gentle(g, v, by) && f.t > TAKEN - 1.2) continue; /* the moon lets go of the player, and not again this time */ const k = hero ? MoonBoots.grip(v) : 1, m = this.c.mod(v); m.gravity *= 1 - (1 - T.gravity) * k;
      if (hero) { if (k > 0.35 && v.grounded > 1 && (f.hop -= dt) <= 0) { f.hop = 0.9; shove(g, v, 0, 2.2 + 3.2 * k, 0, by); spin(v, g.rng.range(-0.5, 0.5) * k, g.rng.range(-0.5, 0.5) * k, g.rng.range(-0.5, 0.5) * k); } continue; }
      f.base = floorAt(g, v.pos.x, v.pos.z, f.base); const h = v.pos.y - f.base, b = v.body; b.linvel(LV); const wy = clamp((f.high + Math.sin(f.t * 1.7 + f.id) * 0.5 - h) * 1.5, -2.5, 7); LV.y += (wy - LV.y) * Math.min(1, 3.2 * dt); LV.x -= LV.x * 0.35 * dt; LV.z -= LV.z * 0.35 * dt; b.setLinvel(LV, true); v.stun = Math.max(v.stun, 0.2); if (this.tick % 40 === 0) g.vehicles.credit(v, by);
    }
    if (this.tick % 10 === 1) chunksNear(g, o.pos, R, 40, this.c.art.balls, this.chunks);
    for (let i = this.chunks.length - 1; i >= 0; i--) { const b = this.chunks[i]; if (!alive(b)) { this.chunks.splice(i, 1); continue; } const p = b.translation(); b.linvel(LV); const wy = clamp((o.pos.y + 1.6 + (i % 7) * 0.8 - p.y) * 1.2, -1.5, 5); LV.y += g.physics.gravity * dt + (wy - LV.y) * Math.min(1, 2.6 * dt); b.setLinvel(LV, true); if (this.tick % 40 === 0) brand(g, b, by); }
  }
  draw(_dt: number, alpha: number): void {
    const o = this.owner, R = Math.max(0.1, this.r); pose(o, alpha, P, Q); const gy = Math.min(P.y, floorAt(this.c.g, P.x, P.z, P.y)), u = dials(this.dome); this.dome.position.copy(P); this.dome.scale.setScalar(R); u.uSeed.value = gy + 0.05; u.uK.value = 1;
    this.floaters.position.set(P.x, gy, P.z); (dials(this.floaters).uCol2.value as THREE.Vector3).set(R * 0.95, R * 0.4, 1); this.lamp.pos.x = P.x; this.lamp.pos.y = P.y + 5; this.lamp.pos.z = P.z;
  }
  shaken(v: Vehicle): void { for (const f of this.inside) if (f.v === v) f.t = 99; }
  threatens(v: Vehicle): boolean { return isHero(v) && v !== this.owner && this.inside.some((f) => f.v === v && f.id === v.id); }
  end(_why: EndReason): void { this.inside.length = 0; this.chunks.length = 0; this.c.art.put(this.dome); this.c.art.put(this.floaters); this.lamp.kill(); }
}
