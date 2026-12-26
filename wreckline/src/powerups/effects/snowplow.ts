/** SNOWPLOW: a blade on the nose. Nose first, nothing stops you. Hit its owner in the side or the back and the blade falls off. */
import * as THREE from 'three';
import type { EventMap, V3, Vehicle } from '../../core/types';
import type { LightHandle } from '../../core/contracts';
import { POWER, TUNE } from '../defs';
import { finishOff, isHero, isPlayer, shove, spin, unhitch, heft, type Ctx, type EndReason } from '../kit';
import { pose } from '../art';
import { roofOf } from '../shape';
import { Base } from './base';

const T = TUNE.snowplow, P = new THREE.Vector3(), Q = new THREE.Quaternion(), O = new THREE.Vector3(), S: V3 = { x: 0, y: 0, z: 0 }, AV: V3 = { x: 0, y: 0, z: 0 };

export class Snowplow extends Base {
  readonly id = 'snowplow' as const;
  private mesh: THREE.Mesh; private beacon: THREE.Mesh; private lamp: LightHandle; private n = 0; private last = new Map<number, number>(); private tick = 0; private clink = 0;
  constructor(c: Ctx, v: Vehicle) { super(c, v); this.left = POWER.snowplow.seconds; this.mesh = c.art.take('plow', v); this.beacon = c.art.take('beacon', v); this.lamp = c.g.gfx.light(v.pos, 0xffa040, 0.7, 9); c.g.fx.burst('sparks', { x: v.pos.x + v.fwd.x * (v.def.half.z + 0.6), y: v.pos.y + 0.4, z: v.pos.z + v.fwd.z * (v.def.half.z + 0.6) }, { power: 0.6, count: 14, vel: v.vel }); }
  /** The blade only works while the car really goes nose first. */
  get leading(): boolean { const v = this.owner; return v.fwdSpeed > 3 && Math.abs(v.latSpeed) < v.fwdSpeed * 0.75; }
  fixed(dt: number): void {
    this.clock(dt); const { g } = this.c, v = this.owner; this.tick++; if (this.left <= 0) { this.over = 'time'; return; }
    if (!this.leading) return; this.c.mod(v).ram *= T.ram;
    if (v.speed > 6 && this.tick % 2 === 0) { const f = (v.def.half.z + 0.9) * v.mods.scale + v.speed * dt * 2; S.x = v.pos.x + v.fwd.x * f; S.y = v.pos.y + 0.7; S.z = v.pos.z + v.fwd.z * f; g.props.smashInRadius(S, 1.9 * v.mods.scale, 10 + v.speed * 0.5, this.ownerId); }
    // the blade is wider than the car: what only the blade touches is shovelled aside too
    if (v.speed > 6) for (const o of g.vehicles.list) { if (o === v || this.t - (this.last.get(o.id) ?? -9) < 0.35) continue; const dx = o.pos.x - v.pos.x, dz = o.pos.z - v.pos.z, f = dx * v.fwd.x + dz * v.fwd.z, s = v.mods.scale, hz = v.def.half.z * s; if (f < hz - 1 || f > hz + 7 || Math.abs(o.pos.y - v.pos.y) > 1.6) continue; const c = Math.abs(o.fwd.x * v.fwd.x + o.fwd.z * v.fwd.z), n = Math.sqrt(Math.max(0, 1 - c * c)), oz = o.def.half.z * c + o.def.half.x * n, ox = o.def.half.x * c + o.def.half.z * n; if (f - oz > hz + 0.9 || Math.abs(dx * v.right.x + dz * v.right.z) > this.wide + ox - 0.15) continue; const rel = v.fwdSpeed - (o.vel.x * v.fwd.x + o.vel.z * v.fwd.z); if (rel > 4) this.shovel(o, { x: o.pos.x - v.fwd.x * oz, y: v.pos.y + 0.6, z: o.pos.z - v.fwd.z * oz }, rel); }
  }
  /** Which part of the car was touched: + = towards the nose, -1..1. */
  private along(p: V3): number { const v = this.owner; return ((p.x - v.pos.x) * v.fwd.x + (p.z - v.pos.z) * v.fwd.z) / (v.def.half.z * v.mods.scale); }
  hit(e: EventMap['impact']): void {
    const v = this.owner, o = e.a === v ? e.b : e.b === v ? e.a : null; if (!o || this.over) return; const { g } = this.c, f = this.along(e.point);
    if (f > T.front && this.leading) {
      if (this.t - (this.last.get(o.id) ?? -9) < 0.35) return; this.last.set(o.id, this.t);
      const other = this.c.effects.find((x) => x !== this && x.id === 'snowplow' && x.owner === o) as Snowplow | undefined;
      if (other && other.along(e.point) > T.front) { shove(g, v, -v.fwd.x * 12, 3, -v.fwd.z * 12, 0); shove(g, o, -o.fwd.x * 12, 3, -o.fwd.z * 12, 0); return; } // blade to blade: both bounce
      this.shovel(o, e.point, 0);
    } else if (e.speed > T.knock && f < 0.35 && !(e.a === v && this.leading)) this.knocked(o, e);
  }
  /** Half width of the blade. */ private get wide(): number { return (this.owner.def.half.x + T.over) * this.owner.mods.scale; }
  /** Up and out of the way. `alone` = closing speed if the car itself never touched it. */
  private shovel(o: Vehicle, at: V3, alone: number): void {
    const { g } = this.c, v = this.owner; this.last.set(o.id, this.t);
    const dx = o.pos.x - v.pos.x, dz = o.pos.z - v.pos.z, side = dx * v.right.x + dz * v.right.z, sg = Math.abs(side) < 0.15 ? (g.rng.chance(0.5) ? 1 : -1) : Math.sign(side), h = heft(o), k = Math.min(1, 0.4 + v.speed / 45) * (isHero(o) ? 0.75 : 1);
    if (alone > 0) { g.vehicles.damage(o, at, v.fwd, Math.min(3, alone / 9)); if (!o.wrecked && (isHero(o) ? alone > 30 : alone > 10)) finishOff(g, o, this.ownerId, Math.min(3, alone / 12)); }
    unhitch(g, o, this.ownerId); shove(g, o, (v.right.x * sg * T.aside + v.fwd.x * 6) * h * k, T.up * h * k, (v.right.z * sg * T.aside + v.fwd.z * 6) * h * k, this.ownerId); spin(o, v.fwd.x * -sg * 3 * h, sg * 2 * h, v.fwd.z * -sg * 3 * h); v.body.angvel(AV); AV.y *= 0.15; v.body.setAngvel(AV, true); // the blade does not even twitch
    this.n++; g.fx.burst('sparks', at, { power: 1.2, count: 16, dir: { x: v.right.x * sg, y: 0.7, z: v.right.z * sg } }); this.c.art.flash.glint(at, 1.3, 0.9); g.fx.shake(0.3, at);
    this.c.pay(this.ownerId, this.n > 1 ? `ROAD CLEARED x${this.n}` : 'ROAD CLEARED', 90 + 30 * Math.min(this.n, 8), o.pos);
  }
  private knocked(by: Vehicle, e: EventMap['impact']): void {
    const { g } = this.c, v = this.owner; this.over = 'broken'; g.vehicles.damage(v, e.point, { x: -e.normal.x, y: 0, z: -e.normal.z }, 1.2); v.stun = Math.max(v.stun, 0.4); this.c.art.flash.fling(this.mesh, v, by);
    if (isPlayer(this.ownerId)) this.c.say(v, 'PLOW LOST', 'Hit from the side', 'bad'); this.c.pay(by.id, 'UNPLOWED', 500, v.pos);
  }
  draw(dt: number, alpha: number): void {
    this.clink -= dt;
    const v = this.owner, s = v.mods.scale, w = v.def.half.x * s; pose(v, alpha, P, Q); const pop = Math.min(1, this.t * 7), roof = roofOf(this.c.g, v);
    O.set(0, 0.12 * s, -v.def.half.z * s + 0.12).applyQuaternion(Q).add(P); this.mesh.position.copy(O); this.mesh.quaternion.copy(Q); this.mesh.scale.set(this.wide / 2 * pop, (0.86 + 0.2 * v.def.half.y) * s * pop, 1.05 * s * pop);
    // an amber beacon on the roof, sweeping over the street: that is what you see from behind
    const a = this.t * 7.5; O.set(0, (roof.y - 0.01) * s, roof.z * s).applyQuaternion(Q).add(P); this.beacon.position.copy(O); this.beacon.quaternion.copy(Q); this.beacon.rotateY(a); this.beacon.scale.setScalar(1.05 * s * pop); this.lamp.pos.x = P.x + Math.cos(a) * 4.5; this.lamp.pos.y = P.y + 1.6; this.lamp.pos.z = P.z - Math.sin(a) * 4.5; this.lamp.intensity = 0.55 * pop;
    if (this.left < 1.6 && Math.sin(this.t * 34) > 0.4) this.mesh.scale.multiplyScalar(0.96); // about to go: it rattles
    if (v.grounded > 2 && v.speed > 14 && this.clink <= 0) { this.clink = 0.09; O.set((Math.random() * 2 - 1) * w, 0.05, -v.def.half.z * s - 0.5).applyQuaternion(Q).add(P); this.c.g.fx.burst('sparks', O, { power: 0.5, count: 3, vel: v.vel }); }
  }
  threatens(v: Vehicle): boolean { const o = this.owner, dx = v.pos.x - o.pos.x, dz = v.pos.z - o.pos.z, d = Math.hypot(dx, dz); return v !== o && d < 24 && (dx * o.fwd.x + dz * o.fwd.z) / (d || 1) > 0.8; }
  end(why: EndReason): void { if (why === 'time') this.c.art.flash.fling(this.mesh, this.owner, null); else if (why !== 'broken') this.c.art.put(this.mesh); this.c.art.put(this.beacon); this.lamp.kill(); this.last.clear(); }
}
