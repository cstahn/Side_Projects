/**
 * AIM: what the next shot would go for. Nobody aims with a thumb at 130 mph, so the car does it: ten looks a second at what is ahead, up to 90 m away, within 14 degrees of the way the car is going, and not behind a wall.
 * A racer counts more than a lorry, a lorry more than a thing that blows up, that more than a house that falls, and all of them more than an ordinary car; nearer and straighter wins. The mark does not flicker: what is marked stays marked until
 * something is a quarter better, and at least 0.35 s. What a shot is already on its way to is left alone, so a second shot looks for something new.
 * The four corners round the target are drawn by ui/hud/lock.ts.
 */
import type { Game, Mark } from '../core/contracts';
import { Layer } from '../core/contracts';
import type { V3, Vehicle } from '../core/types';
import { isBottles, isTanker } from '../vehicle/cookoff';

export const AIM = { every: 0.1, range: 90, near: 3, cone: (14 * Math.PI) / 180, /** What is marked may drift out this far before it is let go. */ loose: (18 * Math.PI) / 180, better: 1.25, hold: 0.35, worth: { rival: 2.2, boomer: 1.8, heavy: 1.6, boom: 1.45, house: 1.25, car: 1 } } as const;
interface Spot { i: number; x: number; y: number; z: number; id: string }
interface Found { score: number; v: Vehicle | null; id: number; house: number; prop: number; x: number; y: number; z: number; /** The line of sight may end so far before it. */ skin: number }
const O: V3 = { x: 0, y: 0, z: 0 }, D: V3 = { x: 0, y: 0, z: 0 }, W: V3 = { x: 0, y: 0, z: 0 };
/** The way a car is going: its speed, or its nose when it hardly moves. Flat. */
export function heading(v: Vehicle, o: V3): V3 { const s = Math.hypot(v.vel.x, v.vel.z), on = v.vel.x * v.fwd.x + v.vel.z * v.fwd.z; let x = v.fwd.x, z = v.fwd.z; if (s > 8 && on > 0.3 * s) { x = v.vel.x / s; z = v.vel.z / s; } const l = Math.hypot(x, z) || 1; o.x = x / l; o.y = 0; o.z = z / l; return o; }
/** One number for one target, to tell them apart. */ export const keyOf = (m: Mark): number => (m.v ? m.v.id : m.house !== undefined ? 1e6 + m.house : 2e6 + (m.prop ?? 0));
export const big = (v: Vehicle): boolean => v.heavy || v.def.role === 'heavy' || v.def.handling.mass > 4000;

export interface Look { range?: number; near?: number; cone?: number; /** Only racers. */ heroes?: boolean; /** Not this one: a shot is on its way there. */ taken?: (key: number) => boolean }
export class Aim {
  /** What is marked for the car this belongs to. */ mark: Mark | null = null; private id = 0; private held = 0; private lost = 0; private t = 0; private own: Vehicle | null = null; private list: Found[] = Array.from({ length: 5 }, () => ({ score: 0, v: null, id: 0, house: -1, prop: -1, x: 0, y: 0, z: 0, skin: 0 })); private n = 0;
  constructor(private g: Game) {}
  clear(): void { this.mark = null; this.held = this.t = this.lost = 0; }
  /** Once per step for the player's car. */
  step(v: Vehicle, dt: number, look: Look = {}): void {
    if (v !== this.own) { this.own = v; this.clear(); } this.held += dt; if (this.mark?.v && (this.g.vehicles.byId(this.id) !== this.mark.v || this.mark.v.wrecked)) this.clear(); if (this.mark?.v) this.put(this.mark.v); if ((this.t -= dt) > 0) return; this.t = AIM.every;
    const best = this.look(v, look), M = this.mark; if (!M) { this.take(best); return; } const key = keyOf(M); if (look.taken?.(key)) { this.take(best); return; } if (best && keyOf(best) === key) { this.lost = 0; if (!best.v) M.pos = best.pos; return; }
    const was = this.worth(v, M, AIM.loose); if (was <= 0 || !this.clear_(v, M.pos, M.house !== undefined ? this.skin(M.house) : 1)) { if (++this.lost > 1 || was <= 0) this.take(best); return; } this.lost = 0; if (best && this.held >= AIM.hold && this.top > was * AIM.better) this.take(best);
  }
  private put(v: Vehicle): void { const p = this.mark!.pos; p.x = v.pos.x; p.y = v.pos.y + v.def.half.y * v.mods.scale; p.z = v.pos.z; }
  private take(m: Mark | null): void { this.mark = m; this.id = m?.v?.id ?? 0; this.held = this.lost = 0; }
  /** The score of the best one of the last look. */ private top = 0;
  /** The best target this car has right now. A new object: it belongs to whoever asked. */
  look(v: Vehicle, L: Look = {}): Mark | null {
    const g = this.g, range = L.range ?? AIM.range, cone = L.cone ?? AIM.cone; this.n = 0; this.top = 0; heading(v, W); const K = AIM.worth;
    for (const o of g.vehicles.list) { if (o === v || o.wrecked || (L.heroes && o.kind === 'traffic') || L.taken?.(o.id)) continue; const k = o.kind !== 'traffic' ? K.rival : isTanker(o) || isBottles(o) ? K.boomer : big(o) ? K.heavy : K.car; this.offer(v, o.pos.x, o.pos.y + o.def.half.y * o.mods.scale, o.pos.z, k, range, cone, o, -1, -1, 1, L.near ?? AIM.near); }
    if (!L.heroes) {
      for (const h of g.houses?.list ?? []) if (h.stage < 2 && !L.taken?.(1e6 + h.id)) { const s = Math.min(h.hx, h.hz); this.offer(v, h.pos.x, h.pos.y + 1.8, h.pos.z, K.house, range, cone, null, h.id, -1, Math.hypot(h.hx, h.hz) + 0.5, s + 4); }
      const P = g.props as unknown as { isStanding?(i: number): boolean }, T = (g.harm as unknown as { things?: { list(): readonly Spot[] } } | undefined)?.things; if (T && P.isStanding) for (const s of T.list()) { const x = s.x - v.pos.x, z = s.z - v.pos.z; if (x * x + z * z > range * range || !P.isStanding(s.i) || L.taken?.(2e6 + s.i)) continue; this.offer(v, s.x, s.y + 0.7, s.z, K.boom, range, cone, null, -1, s.i, 1, 6); }
    }
    for (let k = 0; k < this.n; k++) { const c = this.list[k]; W.x = c.x; W.y = c.y; W.z = c.z; if (!this.clear_(v, W, c.skin)) continue; this.top = c.score; return { pos: { x: c.x, y: c.y, z: c.z }, ...(c.v ? { v: c.v } : c.house >= 0 ? { house: c.house } : { prop: c.prop }) }; } return null;
  }
  /** 0 = not in front, else how good: worth, less with distance and angle. */
  private rate(v: Vehicle, x: number, y: number, z: number, k: number, range: number, cone: number, near: number): number { heading(v, D); const dx = x - v.pos.x, dy = y - v.pos.y - 1, dz = z - v.pos.z, d = Math.hypot(dx, dz); if (d > range || d < near || Math.abs(dy) > 3 + d * 0.22) return 0; const a = Math.acos(Math.min(1, (dx * D.x + dz * D.z) / d)); return a > cone ? 0 : k * (1 - (0.55 * d) / range) * (1 - (0.5 * a) / cone); }
  private worth(v: Vehicle, m: Mark, cone: number): number { const o = m.v, K = AIM.worth, k = o ? (o.kind !== 'traffic' ? K.rival : isTanker(o) || isBottles(o) ? K.boomer : big(o) ? K.heavy : K.car) : m.house !== undefined ? K.house : K.boom; if (m.house !== undefined && (this.g.houses.list.find((h) => h.id === m.house)?.stage ?? 3) > 1) return 0; if (m.prop !== undefined && !(this.g.props as unknown as { isStanding(i: number): boolean }).isStanding(m.prop)) return 0; return this.rate(v, m.pos.x, m.pos.y, m.pos.z, k, AIM.range + 6, cone, 2); }
  private skin(h: number): number { const i = this.g.houses.list.find((q) => q.id === h); return i ? Math.hypot(i.hx, i.hz) + 0.5 : 1; }
  /** Keeps the five best, best first. */
  private offer(v: Vehicle, x: number, y: number, z: number, k: number, range: number, cone: number, o: Vehicle | null, house: number, prop: number, skin: number, near: number): void {
    const s = this.rate(v, x, y, z, k, range, cone, near), L = this.list; if (s <= 0 || (this.n === L.length && s <= L[this.n - 1].score)) return; let i = this.n < L.length ? this.n++ : L.length - 1; const c = L[i]; while (i > 0 && L[i - 1].score < s) { L[i] = L[i - 1]; i--; } L[i] = c; c.score = s; c.v = o; c.house = house; c.prop = prop; c.x = x; c.y = y; c.z = z; c.skin = skin;
  }
  /** Nothing solid between the roof of this car and that place. */
  private clear_(v: Vehicle, p: V3, skin: number): boolean { O.x = v.pos.x; O.y = v.pos.y + v.def.half.y * 2 + 0.4; O.z = v.pos.z; const dx = p.x - O.x, dy = p.y - O.y, dz = p.z - O.z, l = Math.hypot(dx, dy, dz), far = l - skin; if (far < 0.5) return true; D.x = dx / l; D.y = dy / l; D.z = dz / l; const h = this.g.physics.ray(O, D, far, Layer.WORLD | Layer.SETPIECE, v.body); return !h || h.dist >= far; }
}
