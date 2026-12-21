/** BIG DEAL: eight seconds of being a giant. Heavy, hard to stop, hard to turn, and everybody hears you coming. */
import type { EventMap, V3, Vehicle } from '../../core/types';
import { Layer } from '../../core/contracts';
import { clamp, lerp, smooth } from '../../core/math';
import { POWER, TUNE } from '../defs';
import { heft, isHero, isPlayer, same, shove, spin, type Ctx, type EndReason } from '../kit';
import { Base } from './base';

const T = TUNE.bigdeal, UP: V3 = { x: 0, y: 1, z: 0 }, O: V3 = { x: 0, y: 0, z: 0 }, AV: V3 = { x: 0, y: 0, z: 0 };
/** Grows in three springy gulps, like a cartoon. 0..1 -> 1..full */
export const gulp = (a: number, full: number): number => { const n = 3, k = Math.min(n - 0.001, a * n), i = Math.floor(k), f = k - i, step = i + (f < 0.45 ? smooth(0, 0.45, f) * 1.35 : lerp(1.35, 1, smooth(0.45, 1, f))); return 1 + (full - 1) * Math.min(1.1, step / n); };

export class BigDeal extends Base {
  readonly id = 'bigdeal' as const;
  /** Size right now. */ size = 1;
  private room: number = T.scale; private walk = 0; private foot = 0; private tick = 0; private stomped = 0; private gulps = 0; private last = new Map<number, number>();
  constructor(c: Ctx, v: Vehicle) { super(c, v); this.left = POWER.bigdeal.seconds; c.g.audio.play('giant', { pos: v.pos }); c.g.fx.burst('dust', v.pos, { power: 1.6, count: 20 }); }
  fixed(dt: number): void {
    this.clock(dt); const { g } = this.c, v = this.owner; if (this.left <= 0) { this.over = 'time'; return; }
    if (this.tick++ % 8 === 0) { // do not grow through a bridge
      O.x = v.pos.x + v.fwd.x * v.speed * 0.25; O.y = v.pos.y + 0.6; O.z = v.pos.z + v.fwd.z * v.speed * 0.25; const h = g.physics.ray(O, UP, 9, Layer.WORLD | Layer.SETPIECE, v.body); this.room = h && h.normal.y < -0.3 ? clamp((h.dist + 0.4) / (v.def.half.y * 2 + 0.5), 1, T.scale) : T.scale;
    }
    const want = this.t < T.grow ? gulp(this.t / T.grow, T.scale) : this.left < T.shrink ? lerp(1, T.scale, smooth(0, T.shrink, this.left)) + 0.12 * Math.sin(this.left * 40) * (this.left / T.shrink) : T.scale;
    this.size += (Math.min(want, Math.max(1, this.room)) - this.size) * Math.min(1, 26 * dt); if (this.size < 1.001) this.size = 1;
    const m = this.c.mod(v); m.scale *= this.size; m.mass *= 1 + (this.size - 1) * T.mass; m.ram *= 1 + (this.size - 1) * (T.ram - 1) / (T.scale - 1);
    const n = Math.min(3, Math.floor(this.t / T.grow * 3) + 1); if (n > this.gulps) { this.gulps = n; g.audio.play('giant', { pos: v.pos, vol: 0.7, rate: 1.5 - n * 0.2 }); g.fx.shake(0.25, v.pos); this.c.art.flash.ring(v.pos, 5 + n * 3, 0.4, POWER.bigdeal.color, 0.7, v.up); }
    // the counter: it corners like a ferry
    v.body.angvel(AV); AV.y -= AV.y * Math.min(1, T.yawDrag * (this.size - 1) / (T.scale - 1) * dt); v.body.setAngvel(AV, true);
    // footsteps
    if (v.grounded > 1 && this.size > 1.6) { this.walk += v.speed * dt; if (this.walk > T.stride) { this.walk = 0; this.thump(); } }
  }
  private thump(): void {
    const { g } = this.c, v = this.owner, side = this.foot++ % 2 ? 1 : -1, w = v.def.half.x * this.size * 0.8, p = { x: v.pos.x + v.right.x * side * w + v.fwd.x * 2, y: v.pos.y, z: v.pos.z + v.right.z * side * w + v.fwd.z * 2 };
    this.c.art.flash.ring(p, 8, 0.36, POWER.bigdeal.color, 0.5, v.up); g.fx.burst('dust', p, { power: 1.2, count: 10, size: 1.5 }); g.fx.shake(0.22, p); g.audio.play('giant', { pos: p, vol: 0.55, rate: side > 0 ? 0.62 : 0.55 }); if (isPlayer(this.ownerId)) g.haptics.pulse(0.6, 45);
    g.props.smashInRadius(p, 3.4, 16, this.ownerId);
    for (const o of g.vehicles.list) { if (o === v || o.grounded < 2) continue; const d = Math.hypot(o.pos.x - p.x, o.pos.z - p.z); if (d > T.thumpR) continue; const k = (1 - d / T.thumpR) * Math.min(1, heft(o) * 1.1); shove(g, o, 0, 2.9 * k + 0.6, 0, 0); if (o.loose || isHero(o)) spin(o, g.rng.range(-0.7, 0.7) * k, 0, g.rng.range(-0.7, 0.7) * k); }
  }
  /** Whatever it touches ends up under it. */
  hit(e: EventMap['impact']): void {
    const v = this.owner, o = e.a === v ? e.b : e.b === v ? e.a : null; if (!o || this.size < 1.7 || this.t - (this.last.get(o.id) ?? -9) < 0.5) return; const { g } = this.c; this.last.set(o.id, this.t);
    const top = { x: o.pos.x, y: o.pos.y + o.def.half.y * 2.1, z: o.pos.z }; for (const f of [-0.55, 0.05, 0.6]) g.vehicles.damage(o, { x: top.x + o.fwd.x * f * o.def.half.z, y: top.y, z: top.z + o.fwd.z * f * o.def.half.z }, { x: 0, y: -1, z: 0 }, 2.6);
    if (!o.wrecked && v.speed > 5) g.vehicles.wreck(o, this.ownerId, 'powerup', 2); const h = heft(o); shove(g, o, v.fwd.x * 7 * h, 3 * h, v.fwd.z * 7 * h, this.ownerId); this.stomped++;
    this.c.pay(this.ownerId, this.stomped > 1 ? `STOMPED x${this.stomped}` : 'STOMPED', 120, o.pos); g.fx.shake(0.3, o.pos);
  }
  threatens(v: Vehicle): boolean { const o = this.owner, dx = v.pos.x - o.pos.x, dz = v.pos.z - o.pos.z, d = Math.hypot(dx, dz); return v !== o && d < 38 && (dx * o.fwd.x + dz * o.fwd.z) / (d || 1) > 0.75; }
  end(why: EndReason): void {
    const v = this.owner, { g } = this.c; if (same(g, v, this.ownerId) && why !== 'reset') { g.fx.burst('dust', v.pos, { power: 1, count: 14 }); if (why === 'time') g.audio.play('giant', { pos: v.pos, vol: 0.6, rate: 2.1 }); } this.last.clear(); this.size = 1;
  }
}
