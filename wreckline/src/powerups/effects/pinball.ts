/** PINBALL: everything you touch leaves at silly speed. Squeeze the owner between you and a wall and the machine goes TILT. */
import * as THREE from 'three';
import type { EventMap, Vehicle } from '../../core/types';
import type { LightHandle } from '../../core/contracts';
import { clamp } from '../../core/math';
import { POWER, TUNE } from '../defs';
import { gap, heft, isHero, shove, spin, unhitch, wallNear, type Ctx, type EndReason } from '../kit';
import { dials, pose } from '../art';
import { Base } from './base';

const T = TUNE.pinball, P = new THREE.Vector3(), Q = new THREE.Quaternion(), LADDER = [100, 150, 250, 400, 600, 800, 1000];

export class Pinball extends Base {
  readonly id = 'pinball' as const;
  /** A strip of warm bulbs in an aluminium channel, made to measure for this car (shape.ts). */ private rail: THREE.Mesh; private bulbs: THREE.Mesh; private lamp: LightHandle; private flash = 0; private bumps = 0; private last = new Map<number, number>(); private pinned = 0; private tick = 0; private wallT = 0;
  constructor(c: Ctx, v: Vehicle) { super(c, v); this.left = POWER.pinball.seconds; this.rail = c.art.take('rail', v); this.bulbs = c.art.take('bulbs', v); this.lamp = c.g.gfx.light(v.pos, 0xffa24e, 0.5, 5); }
  fixed(dt: number): void {
    this.clock(dt); const { g } = this.c, v = this.owner; this.tick++; this.wallT -= dt; if (this.left <= 0) { this.over = 'time'; return; } const m = this.c.mod(v); m.bounce *= T.bounce; m.ram *= T.ram;
    if (this.tick % 4 === 0) { // the slow squeeze
      let by: Vehicle | null = null; if (v.speed < 5) for (const o of g.vehicles.list) if (o !== v && Math.abs(o.pos.x - v.pos.x) < 9 && Math.abs(o.pos.z - v.pos.z) < 9 && gap(v, o) < 0.35) { const dx = v.pos.x - o.pos.x, dz = v.pos.z - o.pos.z, l = Math.hypot(dx, dz) || 1; if (wallNear(g, v.pos, 0.7, dx / l, dz / l, this.reach(dx / l, dz / l))) { by = o; break; } }
      this.pinned = by ? this.pinned + dt * 4 : 0; if (by && this.pinned > 0.4) this.tilt(by);
    }
  }
  /** From the middle of the car to just past its skin in this direction. */
  private reach(x: number, z: number): number { const v = this.owner, f = Math.abs(x * v.fwd.x + z * v.fwd.z), r = Math.abs(x * v.right.x + z * v.right.z); return (v.def.half.z * f + v.def.half.x * r) * v.mods.scale + 1.3; }
  hit(e: EventMap['impact']): void {
    if (this.over) return; const { g } = this.c, v = this.owner;
    if (e.b === null) { // a cushion
      if (e.a !== v || Math.abs(e.normal.y) > 0.5 || e.speed < 5 || this.wallT > 0) return; this.wallT = 0.3; const k = clamp(e.speed * 0.55, 5, 17); shove(g, v, e.normal.x * k, 1.6, e.normal.z * k, 0); v.stun = Math.min(v.stun, 0.1); this.ding(e, v); return;
    }
    const o = e.a === v ? e.b : e.b === v ? e.a : null; if (!o || e.speed < T.min || this.t - (this.last.get(o.id) ?? -9) < 0.3) return; this.last.set(o.id, this.t);
    let x = o.pos.x - v.pos.x, z = o.pos.z - v.pos.z; const l = Math.hypot(x, z) || 1; x /= l; z /= l;
    if (isHero(o) && !o.wrecked && (e.a === o || o.speed > v.speed) && wallNear(g, v.pos, 0.7, -x, -z, T.wall + v.def.half.x)) { this.tilt(o); return; }              // the counter
    const h = heft(o), hero = isHero(o), dv = T.dv * h * (hero ? 0.55 : 1) * clamp(0.7 + e.speed / 40, 0.7, 1.3), r = g.rng, leave = Math.max(dv * 0.45, dv - (o.vel.x - v.vel.x) * x - (o.vel.z - v.vel.z) * z); // it always LEAVES at that speed, however it arrived
    unhitch(g, o, this.ownerId); shove(g, o, x * leave, T.up * h * (hero ? 0.4 : 1), z * leave, this.ownerId); spin(o, r.range(-4, 4) * h, r.range(-7, 7) * h * (hero ? 0.4 : 1), r.range(-4, 4) * h); o.stun = Math.max(o.stun, 0.5);
    if (!o.wrecked && !hero && !o.heavy && e.speed > 8) g.vehicles.damage(o, e.point, { x, y: 0.2, z }, 1.5); shove(g, v, -x * 2.5, 0, -z * 2.5, 0); v.stun = Math.min(v.stun, 0.08);
    this.ding(e, o); this.c.pay(this.ownerId, `BUMPER x${this.bumps}`, LADDER[Math.min(LADDER.length - 1, this.bumps - 1)], o.pos);
  }
  private ding(e: EventMap['impact'], at: Vehicle): void { const { g } = this.c; this.flash = 1; this.bumps++; this.c.art.flash.glint(e.point, 1.5, 0.9); g.fx.burst('sparks', e.point, { power: 0.7, count: 16, vel: at.vel }); g.gfx.light(e.point, 0xffd9a0, 0.8, 7, 0.14); g.audio.play('ball_hit', { pos: e.point, vol: 0.8, rate: 1.7 + Math.min(this.bumps, 8) * 0.09 }); g.audio.play('powerup_get', { pos: at.pos, vol: 0.6, rate: 1.2 + Math.min(this.bumps, 8) * 0.08 }); g.fx.shake(0.2, e.point); }
  private tilt(by: Vehicle): void { if (this.over) return; const { g } = this.c, v = this.owner; this.over = 'broken'; v.stun = Math.max(v.stun, 1.1); g.audio.play('ball_hit', { pos: v.pos, rate: 0.5 }); g.fx.burst('sparks', { x: v.pos.x, y: v.pos.y + 0.8, z: v.pos.z }, { power: 2.4, count: 50 }); this.c.say(v, 'TILT', 'Pinned to the wall', 'bad'); this.c.pay(by.id, 'TILT!', 700, v.pos); }
  draw(dt: number, alpha: number): void {
    const v = this.owner, s = v.mods.scale; pose(v, alpha, P, Q); this.flash = Math.max(0, this.flash - dt * 4); const pop = Math.min(1, this.t * 6) * (this.left < 1.5 && Math.sin(this.t * 16) < -0.2 ? 0.25 : 1); // the last second and a half: a loose contact
    for (const m of [this.rail, this.bulbs]) { m.position.copy(P); m.quaternion.copy(Q); m.scale.setScalar(s); } const u = dials(this.bulbs); u.uAge.value = this.flash; u.uK.value = pop; this.lamp.pos.x = P.x; this.lamp.pos.y = P.y + 0.18; this.lamp.pos.z = P.z; this.lamp.radius = 5 * s; this.lamp.intensity = (0.5 + 0.5 * this.flash) * pop; // their light under the car
  }
  threatens(v: Vehicle): boolean { return v !== this.owner && Math.hypot(v.pos.x - this.owner.pos.x, v.pos.z - this.owner.pos.z) < 12; }
  end(_why: EndReason): void { this.c.art.put(this.rail); this.c.art.put(this.bulbs); this.lamp.kill(); this.last.clear(); }
}
