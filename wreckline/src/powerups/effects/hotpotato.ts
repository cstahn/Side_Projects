/** HOT POTATO: a ticking parcel on somebody's roof. Touch anyone to pass it on. Nobody wants to sign for it. */
import * as THREE from 'three';
import type { ActorId, V3, Vehicle } from '../../core/types';
import type { LightHandle } from '../../core/contracts';
import { clamp } from '../../core/math';
import { POWER, TUNE } from '../defs';
import { gentle, finishOff, nameOf, gap, heft, isHero, isPlayer, rivalOf, same, spin, type Ctx, type EndReason } from '../kit';
import { pose } from '../art';
import { roofOf } from '../shape';
import { Base } from './base';
import { BombClock, type Whose } from '../bombclock';

const T = TUNE.hotpotato, P = new THREE.Vector3(), Q = new THREE.Quaternion(), O = new THREE.Vector3(), W = new THREE.Vector3(), R = new THREE.Quaternion();

export class HotPotato extends Base {
  readonly id = 'hotpotato' as const; override readonly tied = false;
  /** Whose problem it is. */ holder: Vehicle; private holderId: ActorId;
  /** Who gets the credit: the last one who got rid of it. */ private from: ActorId;
  private fly = 0; private start = new THREE.Vector3(); private last: { id: ActorId; t: number } = { id: 0, t: -9 }; private beep = 0; private pulse = 0; private mesh: THREE.Mesh; private lamp: LightHandle; private passes = 0; private boomed = false; private away = 0; private n = 0; private clock_: BombClock; private untold = false; private at: V3 = { x: 0, y: 0, z: 0 };
  static target(c: Ctx, v: Vehicle): Vehicle | null { return rivalOf(c.g, v, T.range); }
  constructor(c: Ctx, v: Vehicle, to: Vehicle) {
    super(c, v); this.holder = to; this.holderId = to.id; this.from = v.id; this.left = POWER.hotpotato.seconds; this.mesh = c.art.take('parcel'); this.lamp = c.g.gfx.light(v.pos, 0xff4a2a, 0.3, 3.4);
    this.start.set(v.pos.x, v.pos.y + v.def.half.y * 2.4, v.pos.z); this.fly = T.flight; this.last.id = v.id; this.last.t = 0; this.clock_ = new BombClock((c.g.gfx as unknown as { scene?: THREE.Scene }).scene); if (isPlayer(to.id)) this.tell(); else this.untold = isPlayer(v.id); c.g.audio.play('powerup_use', { pos: v.pos, rate: 1.2 });
  }
  /** A driver by name, a pod by what it is. */
  private name(id: ActorId): string { return nameOf(this.c.g, id); }
  /** Whose business is it, seen from the driver's seat? */ get whose(): Whose { return isPlayer(this.holder.id) ? 'me' : isPlayer(this.from) ? 'mine' : 'other'; }
  /** Says it when it lands on the player (and from whom), or leaves them (and where to). */
  private tell(): void {
    const w = this.whose, s = Math.ceil(this.left); if (w === 'me') this.c.say(this.holder, 'BOMB ON YOU', `${isPlayer(this.from) ? 'It came back' : `From ${this.name(this.from)}`}. ${s} s. Touch a car to pass it on`, 'bad');
    else if (w === 'mine') { const p = this.c.g.vehicles.player; this.c.say(p, 'YOUR BOMB', `Now on ${this.name(this.holder.id)}. ${s} s. Keep away from it`, 'cool'); }
  }
  /** Seconds between ticks: slow, then not slow at all. */
  get rate(): number { return clamp(this.left * 0.095, 0.075, 0.8); }
  fixed(dt: number): void {
    const { g } = this.c, h = this.holder; this.n++;
    if (!same(g, h, this.holderId)) { if (!this.rehome()) this.over = 'gone'; return; }
    if (this.fly > 0) { this.fly -= dt; if (this.fly <= 0 && this.untold) { this.untold = false; this.tell(); } } else { /* thrown by the player: told when it lands */ this.clock(dt); this.left = Math.max(0, POWER.hotpotato.seconds - this.t); }
    if (h.wrecked && isHero(h)) { if (!this.rehome()) this.over = 'gone'; return; }          // a wrecked pod keeps it, a wrecked racer is gone in a moment
    this.pulse = Math.max(0, this.pulse - dt * 7);
    if ((this.beep -= dt) <= 0 && this.fly <= 0) { this.beep = this.rate; this.pulse = 1; g.audio.play('parcel_tick', { pos: h.pos, rate: 1 + (1 - this.left / POWER.hotpotato.seconds) * 0.9, vol: isPlayer(h.id) ? 1 : 0.7 }); }
    if (this.left <= 0) { this.boom(); return; }
    // the counter: touch somebody
    if (this.fly <= 0 && this.n % 2 === 0) for (const o of g.vehicles.list) {
      if (o === h || o.wrecked || (o.id === this.last.id && this.t - this.last.t < T.immune) || Math.abs(o.pos.x - h.pos.x) > 12 || Math.abs(o.pos.z - h.pos.z) > 12) continue;
      if (gap(h, o) < 0.16) { this.pass(o); break; }
    }
  }
  /** Touch events are quicker than the distance check. */
  touched(a: Vehicle, b: Vehicle): void { if (this.over || this.fly > 0) return; const o = a === this.holder ? b : b === this.holder ? a : null; if (o && (!o.wrecked || o.wreckTime < 0.1) && !(o.id === this.last.id && this.t - this.last.t < T.immune)) this.pass(o); }
  private pass(o: Vehicle): void {
    const { g } = this.c, h = this.holder; this.last.id = h.id; this.last.t = this.t; this.from = h.id; this.start.set(h.pos.x, h.pos.y + h.def.half.y * 2.3 * h.mods.scale, h.pos.z); this.holder = o; this.holderId = o.id; this.fly = 0.22; this.passes++;
    g.audio.play('powerup_get', { pos: o.pos, rate: 0.8 }); if (isPlayer(h.id)) this.c.pay(h.id, 'RETURN TO SENDER', 350, o.pos); if (isPlayer(h.id) || isPlayer(o.id)) this.tell();
  }
  /** Its holder is gone: hop to somebody close, otherwise give up. */
  private rehome(): boolean {
    const { g } = this.c, p = this.mesh.position; let best: Vehicle | null = null, bd = 18; for (const o of g.vehicles.list) { if (o === this.holder || o.wrecked) continue; const d = Math.hypot(o.pos.x - p.x, o.pos.z - p.z) + (o.id === this.ownerId ? 6 : 0); if (d < bd) { bd = d; best = o; } }
    if (!best) return false; this.start.copy(p); this.holder = best; this.holderId = best.id; this.fly = 0.3; if (isPlayer(best.id) || isPlayer(this.from)) this.tell(); return true;
  }
  private boom(): void {
    const { g } = this.c, h = this.holder, by = this.from === h.id ? this.ownerId === h.id ? 0 : this.ownerId : this.from, p: V3 = { x: h.pos.x, y: h.pos.y + 0.4, z: h.pos.z }; this.boomed = true; this.over = 'done';
    if (by) g.vehicles.credit(h, by); finishOff(g, h, by, 2.6); const k = 0.45 + 0.55 * heft(h); if (g.harm?.blast) g.harm.blast(p, T.r, T.power, by, { kind: 'item' }); else g.physics.explode(p, T.r, T.power, by); h.body.linvel(LV); LV.y = (gentle(g, h, by) ? 8 : 15) * k; h.body.setLinvel(LV, true); // straight up, whatever the blast says
    if (!gentle(g, h, by)) spin(h, g.rng.range(-5, 5) * k, g.rng.range(-4, 4) * k, g.rng.range(-5, 5) * k);
    const up = { x: p.x, y: p.y + 1.5, z: p.z }; g.fx.burst('papers', up, { power: 2, count: 22, color: 0xb08a5c }); this.c.art.flash.ring(h.pos, T.r * 1.4, 0.9, 0.9); // cardboard and dust; the fire itself comes from the explosion event
   
    g.audio.play('parcel_boom', { pos: p }); const pl = g.vehicles.player, near = Math.hypot(pl.pos.x - p.x, pl.pos.z - p.z); g.fx.shake(clamp(1.2 - near / 60, 0.1, 1), p); if (near < 45) { g.fx.slowmo(0.3, 0.4); g.fx.impactFrame(0.5); }
    if (isPlayer(by) && !isPlayer(h.id)) this.c.say(g.vehicles.player, 'DELIVERED', `${this.name(h.id)} signed for it`, 'good');
    this.c.pay(by, this.passes ? `SPECIAL DELIVERY x${this.passes + 1}` : 'SPECIAL DELIVERY', 500 + 150 * this.passes, p);
  }
  draw(dt: number, alpha: number): void {
    const h = this.holder, s = h.mods.scale, hot = 1 - this.left / POWER.hotpotato.seconds, roof = roofOf(this.c.g, h); pose(h, alpha, P, Q); O.set(0, (roof.y - 0.015) * s, roof.z * s).applyQuaternion(Q).add(P);
    if (this.fly > 0) { const n = this.t === 0 ? T.flight : 0.24, f = clamp(1 - this.fly / n, 0, 1); W.lerpVectors(this.start, O, f); W.y += Math.sin(f * Math.PI) * (n > 0.4 ? 5.5 : 2.2); this.mesh.position.copy(W); R.setFromAxisAngle(AX, f * Math.PI * 2 * (n > 0.4 ? 2 : 1)); this.mesh.quaternion.copy(Q).multiply(R); this.mesh.scale.setScalar(1); }
    else { this.mesh.position.copy(O); this.mesh.quaternion.copy(Q); const j = hot * hot * 0.05 + this.pulse * 0.012; this.mesh.rotateY(Math.sin(this.t * 41) * j); this.mesh.rotateZ(Math.sin(this.t * 53) * j); this.mesh.scale.setScalar((isPlayer(h.id) ? 0.78 : 1) * Math.min(1.5, s)); /* it rattles, more and more. On the player's own roof it must not hide the road */ }
    const m = this.mesh.position; this.lamp.pos.x = m.x; this.lamp.pos.y = m.y + 0.9; this.lamp.pos.z = m.z; this.lamp.intensity = this.rate < 0.36 ? 0.35 + 0.35 * hot : 0.12 + this.pulse * (0.3 + 0.3 * hot); // steady when the ticking gets quick: no strobe
    this.at.x = m.x; this.at.y = m.y + (this.whose === 'me' ? 1.15 : 1.9) * s; this.at.z = m.z; this.clock_.show(this.at, this.left, this.whose, this.pulse);
    this.away += dt; if (this.away > 0.12) { this.away = 0; this.c.g.fx.burst('sparks', { x: m.x, y: m.y + 1, z: m.z }, { power: 0.25, count: 1 + Math.round(hot * 2), vel: h.vel }); }
  }
  threatens(v: Vehicle): boolean { return v === this.holder && !this.over; }
  end(why: EndReason): void { const { g } = this.c, m = this.mesh.position; if (!this.boomed && why === 'gone') g.fx.burst('papers', { x: m.x, y: m.y, z: m.z }, { power: 0.8, count: 12 }); this.c.art.put(this.mesh); this.lamp.kill(); this.clock_.free(); }
}
const AX = new THREE.Vector3(1, 0.25, 0).normalize(), LV: V3 = { x: 0, y: 0, z: 0 };
