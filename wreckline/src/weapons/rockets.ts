/**
 * NOISE COMPLAINT: firework rockets out of a cardboard box on the roof. At most eight in the air, no physics bodies: a point that flies, one ray a step, and a look at the cars near its way.
 * They turn towards the mark but never back; a rocket whose target is behind it flies on. The shooter's own car feels nothing at all, and what is hit leaves the lane: away from the shooter's line, to the side with more room, and nobody can run into it until it is out of the way.
 * Everything one sees of the flight and the hit goes through fx.burst and the event 'explosion', so the replay has it by itself.
 */
import type { Game, Mark, Shooter } from '../core/contracts';
import { Layer } from '../core/contracts';
import type { ActorId, V3, Vehicle } from '../core/types';
import { PLAYER } from '../core/types';
import { clamp } from '../core/math';
import type { Physics } from '../physics/physics';
import { floorAt, ghost, same } from '../powerups/kit';
import { roofOf } from '../powerups/shape';
import { RECIPES, type HouseKind } from '../world/houses-kinds';
import { isBottles, isTanker } from '../vehicle/cookoff';
import { big, heading, keyOf } from './aim';

export const ROCKET = {
  most: 8, /** Faster than the car that fires it by so much, and never slower or faster than this. */ over: 55, slow: 75, fast: 130, /** Radians a second, and close to the mark. */ turn: 2.5, late: 6, /** Seconds straight ahead, and seconds until it goes off by itself. */ free: 0.06, life: 1.6,
  /** How near is a hit: the mark, and whoever just stands there. */ near: 1.4, brush: 0.35, radius: 6.5, power: 8.5, hit: 13, /** Bursts of the tail a second. */ tail: 18, /** What a driver loses of the speed, and a rival of the health. */ keep: 0.75, hurt: 0.18, spin: 3.4, /** What it does to a lorry: three of them, and two for one that carries fuel or gas. */ heavy: 0.36, fuel: 0.55, /** Blast on a lorry that still stands: less than what writes it off. */ soft: 3.6, /** Nobody runs into a car that has just been hit, seconds at least and at most. */ clear: 0.7, long: 2.4,
} as const;
/** The colours of the stars; no white and no red pair, which would look like lamps of a car. */ export const STARS: readonly number[] = [0xffb43c, 0x59d98a, 0x6ab4ff, 0xff8a5c, 0xc98bff];
export interface Shot { on: boolean; p: V3; d: V3; speed: number; t: number; v: Vehicle; by: ActorId; mark: Mark | null; id: number; col: number; tail: number; /** It has been shaken off: it cannot hit this car any more. */ miss: ActorId; spin: number; /** Its mark is a house one can look through (petrol station, car wash). */ open: boolean }
const S: V3 = { x: 0, y: 0, z: 0 }, T: V3 = { x: 0, y: 0, z: 0 }, H: V3 = { x: 0, y: 0, z: 0 }, A: V3 = { x: 0, y: 0, z: 0 }, LV: V3 = { x: 0, y: 0, z: 0 };

export class Rockets implements Shooter {
  readonly id = 'rockets' as const; readonly air: Shot[] = []; private free: Shot[] = []; private ghosts: { v: Vehicle; id: ActorId; t: number }[] = []; private n = 0;
  /** True while a hit is being worked out: what is wrecked now was wrecked by a rocket. */ busy = false; /** A rocket has met somebody who drives. */ onHit: (s: Shot, v: Vehicle) => void = () => {};
  constructor(private g: Game) {}
  /** Rockets on their way to this target. */ coming(key: number): number { let n = 0; for (const s of this.air) if (s.mark && keyOf(s.mark) === key) n++; return n; }
  /** The nearest of them: where it is. */ next(key: number): V3 | null { let b: V3 | null = null, d = 1e9; const v = this.g.vehicles.byId(key); if (v) for (const s of this.air) if (s.mark && keyOf(s.mark) === key) { const q = Math.hypot(s.p.x - v.pos.x, s.p.z - v.pos.z); if (q < d) { d = q; b = s.p; } } return b; }
  /** Enough of them are on their way. */ covered(key: number): boolean { const n = this.coming(key); if (!n) return false; const v = key < 1e6 ? this.g.vehicles.byId(key) : undefined; return n >= (v && big(v) ? 3 : v && v.kind !== 'traffic' ? 2 : 1); }
  /** Where the box on the roof ends: rockets start there. */ mouth(v: Vehicle, o: V3): V3 { const r = roofOf(this.g, v), k = v.mods.scale, y = (r.y + 0.22) * k, z = (r.z - 0.3) * k; o.x = v.pos.x + v.up.x * y - v.fwd.x * z; o.y = v.pos.y + v.up.y * y - v.fwd.y * z; o.z = v.pos.z + v.up.z * y - v.fwd.z * z; return o; }

  fire(v: Vehicle, at: Mark | null): boolean {
    if (this.air.length >= ROCKET.most) return false; const g = this.g, s: Shot = this.free.pop() ?? { on: false, p: { x: 0, y: 0, z: 0 }, d: { x: 0, y: 0, z: 0 }, speed: 0, t: 0, v, by: 0, mark: null, id: 0, col: 0, tail: 0, miss: 0, spin: 0, open: false };
    s.on = true; s.t = 0; s.v = v; s.by = v.id; s.mark = at; s.id = at?.v?.id ?? 0; s.open = at?.house !== undefined && !!RECIPES[g.houses?.list.find((h) => h.id === at.house)?.kind as HouseKind]?.solid; s.col = STARS[this.n++ % STARS.length]; s.tail = 0; s.miss = 0; s.spin = this.n * 1.7; this.mouth(v, s.p); heading(v, s.d); s.d.y = clamp(v.fwd.y, -0.25, 0.25) + 0.085; norm(s.d); s.speed = clamp(Math.hypot(v.vel.x, v.vel.z) + ROCKET.over, ROCKET.slow, ROCKET.fast); this.air.push(s);
    const back = { x: -s.d.x, y: 0.1, z: -s.d.z }; g.fx?.burst('sparks', s.p, { dir: back, vel: v.vel, power: 0.55, count: 16, color: 0xffc46a }); g.fx?.burst('skidsmoke', s.p, { vel: { x: v.vel.x * 0.75, y: 1.6, z: v.vel.z * 0.75 }, count: 1, size: 0.6, power: 0.5, color: 0xece8de });
    g.audio?.play('backfire', { pos: s.p, vol: 0.5, rate: 1.3 }); /* the whistle comes with the event 'shot' (audio/wiring.ts) */ if (v.kind === 'player') { /* the tap in the hand: core/haptics.ts */ g.fx?.shake(0.14); g.camera?.kick?.({ x: -s.d.x * 0.12, y: 0.05, z: -s.d.z * 0.12 }); } return true;
  }
  /** Whoever swerved long enough: everything that is on its way to this car flies past it. */
  shake(v: Vehicle): number { let n = 0; for (const s of this.air) if (s.mark?.v === v && s.miss !== v.id) { s.miss = v.id; s.mark = null; n++; } return n; }

  step(dt: number): void { this.unghost(dt); for (let i = this.air.length - 1; i >= 0; i--) { const s = this.air[i]; if (this.fly(s, dt)) { s.on = false; this.air.splice(i, 1); s.mark = null; this.free.push(s); } } }
  /** True when it is over. */
  private fly(s: Shot, dt: number): boolean {
    const g = this.g, R = ROCKET; s.t += dt; if (!same(g, s.v, s.by)) s.v = g.vehicles.byId(s.by) ?? s.v; const m = s.mark; if (m?.v) { const v = m.v; if (!same(g, v, s.id) || v.wrecked) s.mark = null; else { m.pos.x = v.pos.x; m.pos.y = v.pos.y + v.def.half.y * v.mods.scale; m.pos.z = v.pos.z; } }
    const p = s.p, d = s.d; if (s.mark && s.t > R.free) { // where it will be when the rocket gets there, and a little higher as long as it is far: over the roofs of the cars between
      const q = s.mark.pos, o = s.mark.v, l = Math.hypot(q.x - p.x, q.y - p.y, q.z - p.z), t = Math.min(1.2, l / Math.max(30, s.speed - (o ? o.vel.x * d.x + o.vel.z * d.z : 0))); T.x = q.x + (o ? o.vel.x * t : 0) - p.x; T.y = q.y + (o ? o.vel.y * 0.3 * t : 0) + Math.min(3, Math.max(0, l - 9) * 0.085) - p.y; T.z = q.z + (o ? o.vel.z * t : 0) - p.z; norm(T);
      const c = T.x * d.x + T.y * d.y + T.z * d.z; if (c < 0.15) s.mark = null; /* past it: never back */ else turn(d, T, (l < 26 ? R.late : R.turn) * dt);
    } else if (!s.mark) { const y = floorAt(g, p.x + d.x * 9, p.z + d.z * 9, p.y - 1.2) + 1.5; T.x = d.x; T.z = d.z; T.y = clamp((y - p.y) / 12, -0.3, 0.3); norm(T); turn(d, T, 1.6 * dt); } // straight along the road
    const l = s.speed * dt; let far = l, wall: V3 | null = null, sky = false; const h = g.physics.ray(p, d, l + 0.25, Layer.WORLD | Layer.SETPIECE, s.v.body); if (h) { if (h.normal.y > 0.65 && !(s.mark && s.mark.v === undefined)) { d.y = Math.max(0.03, d.y + Math.max(0.04, -1.6 * d.y * h.normal.y)); norm(d); p.y += 0.15; } /* the road: it skips off it */ else { far = Math.max(0, h.dist - 0.1); wall = H; H.x = h.point.x; H.y = h.point.y; H.z = h.point.z; } }
    let hit: Vehicle | null = null, at = far; for (const o of g.vehicles.list) { if (o.id === s.by || o.id === s.miss || (o.wrecked && o !== s.mark?.v)) continue; const dx = o.pos.x - p.x, dz = o.pos.z - p.z; if (dx * dx + dz * dz > 150) continue; const k = through(p, d, far, o, o === s.mark?.v ? R.near : R.brush); if (k >= 0 && k <= at) { at = k; hit = o; } }
    p.x += d.x * at; p.y += d.y * at; p.z += d.z * at; this.tail(s, dt); if (hit) { this.car(s, hit); return true; } if (wall) { this.wall(s); return true; }
    /* a house has walls: through the hole of the first one it flies on to the next. Between the pumps of a petrol station there is only air: there it goes off in the middle */
    if ((s.mark?.prop !== undefined || (s.open && s.mark)) && Math.hypot(s.mark.pos.x - p.x, s.mark.pos.y - p.y, s.mark.pos.z - p.z) < R.near + 0.4) { this.wall(s); return true; }
    if (s.t < R.life) return false; sky = p.y > floorAt(g, p.x, p.z, p.y - 1) - 1; if (sky) { g.fx?.burst('firework', p, { power: 0.4, color: s.col }); g.audio?.play('firework', { pos: p, vol: 0.5, rate: 1.2 }); } return true; // nobody home: a small one in the air
  }
  /** The tail: sparks by night, a breath of white by day. Eighteen a second, all of it on the tape. */
  private tail(s: Shot, dt: number): void {
    s.tail += dt * ROCKET.tail; if (s.tail < 1) return; s.tail -= 1; const f = this.g.fx, e = this.g.vehicles.player.pos; if (!f || Math.hypot(s.p.x - e.x, s.p.z - e.z) > 170) return; S.x = s.p.x - s.d.x * 0.5; S.y = s.p.y - s.d.y * 0.5; S.z = s.p.z - s.d.z * 0.5; const k = s.speed * 0.45, vel = { x: s.d.x * k, y: s.d.y * k, z: s.d.z * k };
    f.burst('sparks', S, { dir: { x: -s.d.x, y: -s.d.y + 0.05, z: -s.d.z }, vel, power: 0.29, count: 12, color: 0xffbe5a }); if ((this.g.sky?.night ?? 1) < 0.5 && s.t > 0.1) f.burst('skidsmoke', S, { vel: { x: vel.x * 0.12, y: 0.4, z: vel.z * 0.12 }, power: 0.7, count: 1, size: 0.8, color: 0xffffff });
  }

  // ---------------------------------------------------------------- hits
  /** Which way out: across the shooter's line, to the side the car is on already or the one with more room, and a little on. */
  private aside(s: Shot, v: Vehicle, o: V3): V3 {
    const g = this.g; heading(s.v, T); const rx = -T.z, rz = T.x, off = (v.pos.x - s.v.pos.x) * rx + (v.pos.z - s.v.pos.z) * rz; let best = 1, bs = -1; S.x = v.pos.x; S.y = v.pos.y + 1; S.z = v.pos.z; for (const k of [1, -1]) { A.x = rx * k; A.y = 0; A.z = rz * k; const h = g.physics.ray(S, A, 12, Layer.WORLD | Layer.SETPIECE, v.body), room = (h && h.normal.y < 0.6 ? h.dist : 12) + (off * k > 0.6 ? 4 : 0); if (room > bs) { bs = room; best = k; } }
    o.x = rx * best + T.x * 0.15; o.y = 0; o.z = rz * best + T.z * 0.15; return norm(o);
  }
  /** Right before the lens a ball of stars would be a green wall between the driver and the road: there it is sparks and scraps of paper instead. */
  private near(p: V3, sure = false): boolean {
    const g = this.g, c = g.gfx?.camera?.position, f = g.fx; if (!sure && (!c || Math.hypot(c.x - p.x, c.y - p.y, c.z - p.z) > 17)) return false; const vel = g.vehicles.player.vel, at = { x: p.x, y: p.y + 0.4, z: p.z }; f?.burst('sparks', at, { vel, power: 0.8, count: 34, color: 0xffb040 }); f?.burst('confetti', at, { vel, power: 0.5, count: 16 }); f?.burst('papers', at, { vel, power: 0.6, count: 6, color: 0xb98a56 }); return true;
  }
  private car(s: Shot, v: Vehicle): void {
    const g = this.g, R = ROCKET, V = g.vehicles, away = this.aside(s, v, { x: 0, y: 0, z: 0 }), more = { kind: 'rocket' as const, spare: s.v, away, look: this.near(s.p, v.kind === 'player') ? ('none' as const) : ('firework' as const), size: 'M' as const }, soft = (g.physics as Physics).spares?.(v) ?? false, d = { ...s.d }; this.busy = true;
    let power: number = R.power; onto(v, s.p, S);
    if (v.kind === 'traffic') { const lorry = big(v) && !v.wrecked && (v.health -= isTanker(v) || isBottles(v) ? R.fuel : R.heavy) > 0.05; if (lorry) { power = R.soft; if (s.by) V.credit(v, s.by); V.damage(v, S, d, 1.6); } else { this.mist(v); g.harm.hit(S, d, R.hit, s.by, more); if (!v.wrecked) V.wreck(v, s.by, 'weapon', 1.4); } }
    else { // who drives loses places, not the car: a quarter of the speed, and a rival half a second of the road. The player keeps the wheel straight in the hands: no turn, no spin
      const b = v.body; b.linvel(LV); LV.x *= R.keep; LV.z *= R.keep; b.setLinvel(LV, true); if (s.by !== v.id) V.credit(v, s.by); if (v.kind === 'rival') { V.damage(v, S, d, 0.8); v.health = Math.max(0.05, v.health - R.hurt * (soft ? 0.7 : 0.35)); /* the blast takes the rest */ b.angvel(LV); LV.y += (this.n % 2 ? 1 : -1) * R.spin; b.setAngvel(LV, true); v.stun = Math.max(v.stun, 0.5); } else { v.sinceHit = 0; V.damage(v, S, d, 0.35); } this.onHit(s, v);
    }
    S.x = s.p.x; S.y = Math.max(s.p.y, v.pos.y + 0.9); S.z = s.p.z; g.harm.blast(S, R.radius, power, s.by, more); if (v.kind === 'rival' && !v.wrecked && v.health < 0.14 && (s.by === PLAYER || !soft)) V.wreck(v, s.by, 'weapon', 1.4); this.busy = false;
  }
  private wall(s: Shot): void { const g = this.g, more = { kind: 'rocket' as const, spare: s.v, look: this.near(s.p) ? ('none' as const) : ('firework' as const), size: 'M' as const }, d = { ...s.d }; this.busy = true; S.x = s.p.x; S.y = s.p.y; S.z = s.p.z; g.harm.hit(S, d, ROCKET.hit, s.by, more); S.x = s.p.x - d.x * 0.6; S.y = s.p.y + 0.3; S.z = s.p.z - d.z * 0.6; g.harm.blast(S, ROCKET.radius, ROCKET.power, s.by, more); this.busy = false; }
  /** What has just been hit is thin air for other cars until it is out of their way. */
  private mist(v: Vehicle): void { ghost(this.g, v, true); this.ghosts.push({ v, id: v.id, t: 0 }); }
  private unghost(dt: number): void {
    for (let i = this.ghosts.length - 1; i >= 0; i--) { const q = this.ghosts[i], v = q.v; q.t += dt; const here = same(this.g, v, q.id); if (here && q.t < ROCKET.clear) continue; let on = false; if (here && q.t < ROCKET.long) for (const o of this.g.vehicles.list) if (o !== v && Math.hypot(o.pos.x - v.pos.x, o.pos.z - v.pos.z) < o.def.half.z + v.def.half.z && Math.abs(o.pos.y - v.pos.y) < 4) { on = true; break; } if (on) continue; this.solid(v); this.ghosts.splice(i, 1); }
  }
  private solid(v: Vehicle): void { try { ghost(this.g, v, false); } catch { /* the car is gone, and its shape with it */ } }
  /** Lights of the rockets: a warm dot and a line behind it, for this one picture. */
  draw(_dt: number, alpha: number): void {
    const G = this.g.gfx?.glow as (NonNullable<Game['gfx']['glow']> & { line?(ax: number, ay: number, az: number, bx: number, by: number, bz: number, color: number, size: number, k?: number): void }) | undefined; if (!G) return; const n = this.g.sky?.night ?? 1, k = 0.85 + 0.15 * n, back = (1 - alpha) / 60;
    for (const s of this.air) { const f = s.speed * back + 0.4, l = Math.min(9, s.t * s.speed * 0.5), x = s.p.x - s.d.x * f, y = s.p.y - s.d.y * f, z = s.p.z - s.d.z * f, m = l * 0.4, at = (q: number): [number, number, number] => [x - s.d.x * q, y - s.d.y * q, z - s.d.z * q]; G.halo(x, y, z, 0xffdca4, 1.35, k); G.line?.(x, y, z, ...at(m), 0xffb04a, 0.75, k * 0.9); G.line?.(...at(m), ...at(l), 0xff8a30, 0.45, k * 0.55); }
  }
  reset(): void { for (const s of this.air) { s.on = false; s.mark = null; this.free.push(s); } this.air.length = 0; for (const q of this.ghosts) this.solid(q.v); this.ghosts.length = 0; this.busy = false; }
}
function norm(v: V3): V3 { const l = Math.hypot(v.x, v.y, v.z) || 1; v.x /= l; v.y /= l; v.z /= l; return v; }
/** The point of that car's body nearest to p, a hand's breadth inside. */
function onto(v: Vehicle, p: V3, o: V3): void { const s = v.mods.scale, cy = v.def.half.y * s, x = p.x - v.pos.x - v.up.x * cy, y = p.y - v.pos.y - v.up.y * cy, z = p.z - v.pos.z - v.up.z * cy; o.x = v.pos.x + v.up.x * cy; o.y = v.pos.y + v.up.y * cy; o.z = v.pos.z + v.up.z * cy; for (const [u, h] of [[v.right, v.def.half.x], [v.up, v.def.half.y], [v.fwd, v.def.half.z]] as const) { const m = h * s - 0.12, k = clamp(x * u.x + y * u.y + z * u.z, -m, m); o.x += u.x * k; o.y += u.y * k; o.z += u.z * k; } }
/** Turns a towards b by at most `max` radians. */
function turn(a: V3, b: V3, max: number): void { const c = clamp(a.x * b.x + a.y * b.y + a.z * b.z, -1, 1), w = Math.acos(c); if (w <= max) { a.x = b.x; a.y = b.y; a.z = b.z; return; } const s = Math.sin(w), k = Math.sin(w - max) / s, m = Math.sin(max) / s; a.x = a.x * k + b.x * m; a.y = a.y * k + b.y * m; a.z = a.z * k + b.z * m; norm(a); }
/** Where on its way (metres, up to `len`) this point comes within `r` of the box of that car, or -1. */
export function through(p: V3, d: V3, len: number, v: Vehicle, r: number): number {
  const s = v.mods.scale, hx = v.def.half.x * s + r, hy = v.def.half.y * s + r, hz = v.def.half.z * s + r, cy = v.def.half.y * s, x = p.x - v.pos.x - v.up.x * cy, y = p.y - v.pos.y - v.up.y * cy, z = p.z - v.pos.z - v.up.z * cy; let a = 0, b = len;
  for (const [u, h] of [[v.right, hx], [v.up, hy], [v.fwd, hz]] as const) { const o = x * u.x + y * u.y + z * u.z, q = d.x * u.x + d.y * u.y + d.z * u.z; if (Math.abs(q) < 1e-6) { if (Math.abs(o) > h) return -1; continue; } let t0 = (-h - o) / q, t1 = (h - o) / q; if (t0 > t1) { const t = t0; t0 = t1; t1 = t; } if (t0 > a) a = t0; if (t1 < b) b = t1; if (a > b) return -1; } return a;
}
