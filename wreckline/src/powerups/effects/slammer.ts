/** SLAMMER: a hop, a slam, and a wave that rolls out over the road. Whoever is in the air when it passes does not feel a thing. */
import type RAPIER from '@dimforge/rapier3d-compat';
import type { V3, Vehicle } from '../../core/types';
import { clamp } from '../../core/math';
import { POWER, TUNE } from '../defs';
import { finishOff, airborne, alive, brand, chunksNear, heft, height, isHero, isPlayer, shove, spin, unhitch, type Ctx, type EndReason } from '../kit';
import { Base } from './base';

const T = TUNE.slammer, LV: V3 = { x: 0, y: 0, z: 0 };

export class Slammer extends Base {
  readonly id = 'slammer' as const;
  private at: V3 = { x: 0, y: 0, z: 0 }; private r = 0; private max: number = T.r; private rolling = false; private done = new Set<number>(); private chunks: RAPIER.RigidBody[] = []; private flung = 0; private high = 0; private rung = 0;
  constructor(c: Ctx, v: Vehicle) {
    super(c, v); this.high = Math.max(0, height(c.g, v)); this.left = POWER.slammer.seconds;
    if (v.grounded > 0) { shove(c.g, v, 0, T.hop, 0, 0); c.g.fx.burst('dust', v.pos, { power: 0.6, count: 8 }); }
  }
  fixed(dt: number): void {
    this.t += dt; const { g } = this.c, v = this.owner; this.left = Math.max(0, POWER.slammer.seconds - this.t);
    if (!this.rolling) {
      if (this.t < T.drop) return; this.high = Math.max(this.high, height(g, v));
      v.body.linvel(LV); if (LV.y > -T.dive) { LV.y = -T.dive; v.body.setLinvel(LV, true); }
      if ((v.grounded > 1 && this.t > T.drop + dt * 1.5) || height(g, v) < 0.16 || this.t > T.drop + 1.6) this.slam();
      return;
    }
    const was = this.r; this.r = Math.min(this.max, this.r + T.wave * dt); this.sweep(was, this.r);
    while (this.rung < 4 && this.r >= this.max * (this.rung + 1) / 4) { this.rung++; g.props.smashInRadius(this.at, this.max * this.rung / 4, 24 * (1.25 - this.rung * 0.2), this.ownerId); }
    if (this.r >= this.max) this.over = 'done';
  }
  private slam(): void {
    const { g } = this.c, v = this.owner, s = v.mods.scale; this.rolling = true; Object.assign(this.at, v.pos); this.max = clamp((T.r + this.high * T.rPerMetre) * Math.sqrt(s), 0, T.rMax * s); chunksNear(g, this.at, this.max, 60, this.c.art.balls, this.chunks);
    this.c.art.flash.ring(this.at, this.max, this.max / T.wave * 2.6, 1, v.up);
    g.gfx.light({ x: this.at.x + v.fwd.x * 7, y: this.at.y + 4, z: this.at.z + v.fwd.z * 7 }, 0xffe3c0, 0.35, this.max * 0.6, 0.18); g.fx.burst('dust', this.at, { power: 1.4, count: 12 }); g.fx.burst('chunks', { x: this.at.x + v.fwd.x * 2.4, y: this.at.y + 0.1, z: this.at.z + v.fwd.z * 2.4 }, { power: 0.7, count: 9, vel: v.vel }); for (const s1 of [-1, 1]) g.fx.burst('sparks', { x: this.at.x + v.right.x * s1, y: this.at.y + 0.2, z: this.at.z + v.right.z * s1 }, { power: 0.8, count: 12, dir: { x: v.right.x * s1, y: 0.4, z: v.right.z * s1 } }); g.audio.play('shockwave', { pos: this.at });
    g.fx.shake(0.75, this.at); if (isPlayer(this.ownerId)) { g.fx.slowmo(0.35, 0.25); g.haptics.pulse(1, 120); } g.traffic.panic(this.at, this.max * 1.6);
  }
  private sweep(a: number, b: number): void {
    const { g } = this.c, by = this.ownerId;
    for (const v of g.vehicles.list) {
      if (v === this.owner || this.done.has(v.id)) continue; const dx = v.pos.x - this.at.x, dz = v.pos.z - this.at.z, d = Math.hypot(dx, dz); if (d > b + v.def.half.x || d < a - 4 || Math.abs(v.pos.y - this.at.y) > 9 + d * 0.25) continue;
      this.done.add(v.id);
      if (airborne(g, v, T.airborne)) { if (isPlayer(v.id)) { this.c.say(v, 'JUMPED IT!', 'The slam went under you', 'good'); this.c.pay(v.id, 'JUMPED THE SLAM', 400, v.pos); } continue; }
      const k = clamp(1.05 - 0.6 * d / this.max, 0.4, 1), h = heft(v), hero = isHero(v), q = hero ? T.hero : 1, l = d || 1, x = dx / l, z = dz / l, out = T.dv * k * h * q, up = T.up * k * (0.4 + 0.6 * h) * q;
      unhitch(g, v, by); shove(g, v, x * out, up, z * out, by); const r = g.rng, w = (hero ? 1.1 : 2.8) * h; spin(v, z * w * k + r.range(-1, 1) * w * 0.4, r.range(-1, 1) * w, -x * w * k + r.range(-1, 1) * w * 0.4);
      g.vehicles.damage(v, { x: v.pos.x - x * v.def.half.x, y: v.pos.y + 0.6, z: v.pos.z - z * v.def.half.x }, { x, y: 0.3, z }, (hero ? 0.9 : 1.4) * k); v.stun = Math.max(v.stun, hero ? 0.6 * k : 0.5); this.flung++;
      if (!v.wrecked && !hero && !v.heavy && k > T.wreck + 0.2) finishOff(g, v, by, 1 + k); else if (!v.wrecked && hero && v.health < 0.2 && k > 0.7) finishOff(g, v, by, 1.5);
    }
    for (let i = this.chunks.length - 1; i >= 0; i--) {
      const c = this.chunks[i]; if (!alive(c)) { this.chunks.splice(i, 1); continue; } const p = c.translation(), dx = p.x - this.at.x, dz = p.z - this.at.z, d = Math.hypot(dx, dz); if (d > b) continue;
      const k = (1.1 - d / this.max) * c.mass(), l = d || 1; brand(g, c, by); c.applyImpulse({ x: dx / l * 13 * k, y: 9 * k, z: dz / l * 13 * k }, true); this.chunks.splice(i, 1);
    }
  }
  threatens(v: Vehicle): boolean { return v !== this.owner && !this.done.has(v.id) && Math.hypot(v.pos.x - this.owner.pos.x, v.pos.z - this.owner.pos.z) < this.max; }
  end(why: EndReason): void { this.chunks.length = 0; this.done.clear(); if (why === 'done' && this.flung) this.c.pay(this.ownerId, this.flung > 1 ? `EVERYBODY BOUNCE x${this.flung}` : 'SLAMMED', 150 * this.flung, this.at); }
}
