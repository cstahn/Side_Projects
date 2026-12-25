/**
 * HIT ANY CAR TO KEEP x7 must be a real offer: when no car can be reached from the wreck, one is sent. It comes from somewhere it can see the wreck, along the road if there is one,
 * and drives straight at it. The marker (score.saver) points at it like at any other car. Where nothing can drive (the sea, a roof) there is no offer.
 */
import { Layer, type Game } from '../core/contracts';
import type { V3, Vehicle } from '../core/types';
import { clamp, headingOf, wrapPi } from '../core/math';

/** Metres: from here it sets off, and this near another car will do. */ const FROM = [44, 34, 56], NEAR = 26;
export class Rescue {
  car: Vehicle | null = null; private id = 0; private age = 0; private at: V3 | null = null; private o: V3 = { x: 0, y: 0, z: 0 }; private d: V3 = { x: 0, y: 0, z: 0 };
  constructor(private g: Game) {}
  /** Nothing is spawned here: this is asked in the middle of the physics step. Is there a car near by, or a place that one can come from? */
  offer(me: Vehicle): boolean { this.at = null; const v = me.vel; for (const o of this.g.vehicles.list) { if (o === me || o.wrecked && o.speed < 1 && me.speed < 6) continue; const x = o.pos.x - me.pos.x, z = o.pos.z - me.pos.z, d = Math.hypot(x, z); if (Math.abs(o.pos.y - me.pos.y) < 3 && (d < 9 || (d < NEAR && (x * (v.x - o.vel.x) + z * (v.z - o.vel.z)) > 4 * d))) return true; } this.at = this.place(me); return !!this.at; }
  /** A dry place with a clear way to the wreck: on the street first, then anywhere round it. */
  private place(me: Vehicle): V3 | null {
    const g = this.g, w = g.world, sea = (w as unknown as { horizon?: { waterAt(x: number, z: number): number | null } }).horizon, P = me.pos; if (!w?.groundY || Math.abs(P.y - w.groundY(P.x, P.z)) > 9) return null; const wet = (x: number, z: number): boolean => { const s = sea?.waterAt(x, z) ?? null; return s !== null && w.groundY(x, z) < s + 0.3; }; if (wet(P.x, P.z)) return null;
    const x0 = P.x + me.vel.x * 0.5, z0 = P.z + me.vel.z * 0.5, good = (x: number, z: number): V3 | null => {
      const y = w.groundY(x, z); if (!Number.isFinite(y) || Math.abs(y - P.y) > 7 || wet(x, z) || g.vehicles.list.some((q) => Math.hypot(q.pos.x - x, q.pos.z - z) < 7)) return null; const o = this.o, d = this.d; o.x = x; o.y = y + 1.3; o.z = z; const dx = P.x - x, dy = P.y + 1 - o.y, dz = P.z - z, l = Math.hypot(dx, dy, dz); d.x = dx / l; d.y = dy / l; d.z = dz / l; if (g.physics.ray(o, d, l - 3, Layer.WORLD | Layer.SETPIECE)) return null; return { x, y: y + 0.05, z };
    };
    const n = w.nearestLane?.(P, 30), out = { pos: { x: 0, y: 0, z: 0 }, dir: { x: 0, y: 0, z: 0 } }; if (n) for (const r of FROM) for (const s of [-r, r]) { const t = n.s + s; if (t < 2 || t > n.lane.len - 2) continue; w.laneAt(n.lane, t, out); const p = good(out.pos.x, out.pos.z); if (p) return p; }
    const a0 = headingOf(me.vel.x || me.fwd.x, me.vel.z || me.fwd.z); for (const r of FROM) for (let i = 0; i < 12; i++) { const a = a0 + (i & 1 ? 1 : -1) * Math.ceil(i / 2) * (Math.PI / 6), p = good(x0 - Math.sin(a) * r, z0 - Math.cos(a) * r); if (p) return p; } return null;
  }
  /** After the step: off it goes. */
  step(me: Vehicle, dt: number, risk: boolean): void {
    const V = this.g.vehicles; if (this.at && risk) { const p = this.at; this.at = null; this.clear(); const h = headingOf(me.pos.x - p.x, me.pos.z - p.z), v = V.spawn(this.g.rng.pick(['taxi', 'sedan', 'hatch']), 'traffic', p, h, { speed: 24 }); this.car = v; this.id = v.id; this.age = 0; this.g.events.emit('honk', { v }); }
    const c = this.car; if (!c) return; if (V.byId(this.id) !== c) { this.car = null; return; } this.age += dt; if (this.age > 6 && Math.hypot(c.pos.x - me.pos.x, c.pos.z - me.pos.z) > 70) { this.clear(); return; } if (c.wrecked) return;
    const I = c.input; if (!risk || this.age > 5) { I.steer = 0; I.throttle = 0; I.brake = 0.6; return; } const t = clamp(Math.hypot(me.pos.x - c.pos.x, me.pos.z - c.pos.z) / 30, 0, 1), e = wrapPi(headingOf(me.pos.x + me.vel.x * t - c.pos.x, me.pos.z + me.vel.z * t - c.pos.z) - headingOf(c.fwd.x, c.fwd.z)); I.steer = clamp(-e * 2.6, -1, 1); I.throttle = c.speed < 27 ? 1 : 0; I.brake = 0; I.boost = false;
  }
  /** On its way, and it will not be long. */ get coming(): boolean { return !!this.car && !this.car.wrecked && this.age < 2.6; }
  clear(): void { const c = this.car; this.car = null; this.at = null; if (c && this.g.vehicles.byId(this.id) === c) this.g.vehicles.despawn(c); }
}
