/**
 * GRAND FINALE: a barrage of fireworks, the rarest thing on the road. A ring lies down on the street round whoever is marked, far enough ahead that one sees all of it. It does not move any more.
 * Then eight shells come down in it, one after the other, and above the roofs the big coloured ones open. Whoever lit it feels nothing; what is hit leaves the lane.
 * Whoever drives into their own show has it going on in front of them, not in their face: what would land beside the car lands further down the street.
 * The player's own never lies on the road they need: the ring lies beyond the next corner, or further on than they get in three seconds (`stage()`), and shells that find a racer ahead leave the ring for them, two each at most (`prey()`).
 */
import * as THREE from 'three';
import type { ActorId, V3, Vehicle } from '../../core/types';
import { clamp } from '../../core/math';
import { TUNE } from '../defs';
import { dials } from '../art';
import { floorAt, isHero, isPlayer, same, shove, spin, type Ctx, type EndReason } from '../kit';
import { Base } from './base';
import { BOWL } from '../../world/districts/redrock-roads';

/** In the arena: metres from the thrower to the middle of the ring at least, and metres round the lens in which nothing comes down. */ const ROOM = { near: 14, lens: 17 } as const;
/** Back onto the floor of the Bowl, `in_` metres before its bank begins. */
function onFloor(p: V3, in_: number): void { const x = p.x - BOWL.x, z = p.z - BOWL.z, u = Math.hypot(x / (BOWL.rx - in_), z / (BOWL.rz - in_)); if (u > 1 && u < 3) { p.x = BOWL.x + x / u; p.z = BOWL.z + z / u; } }
const T = TUNE.finale, AT = { pos: { x: 0, y: 0, z: 0 }, dir: { x: 0, y: 0, z: 0 } };
/** Gold, blue, green, violet, apricot: never red or white pairs, which by night could be the lamps of somebody coming towards you. */
const COLORS = [0xffc24a, 0x5ab4ff, 0x7dff9a, 0xc08bff, 0xffa36a, 0x6ae8e0, 0xffd86a, 0xa0a8ff];
export interface Shell { x: number; y: number; z: number; /** Meant for this one. */ on?: Vehicle; /** When it lands, seconds after FIRE. */ t: number; done: boolean; high: boolean; /** Its last half second: where it lands is settled. */ set: boolean }

export class GrandFinale extends Base {
  readonly id = 'finale' as const; override readonly tied = false; readonly at: V3; readonly shells: Shell[] = []; /** Cars it has thrown about. */ cars = 0; private way: V3; private mesh: THREE.Mesh; private trail = 0; private quiet = true; private bowl: boolean; private tossed = new Set<ActorId>(); /** Shells for each of them so far. */ private sent = new Map<Vehicle, number>();
  constructor(c: Ctx, v: Vehicle) {
    super(c, v); const { g } = c, w = GrandFinale.place(c, v); this.bowl = c.g.modes?.view?.mode === 'arena'; this.at = w.pos; this.way = w.dir; this.left = T.wait + T.span; this.mesh = c.art.take('mark'); this.mesh.position.set(w.pos.x, w.pos.y + 0.07, w.pos.z); this.mesh.scale.setScalar(0.01); dials(this.mesh).uCol.value.set(0xffc24a);
    // the first one in the middle, the others in a star round it: those that follow each other are never closer than five metres
    const a0 = g.rng.range(0, 6.283); for (let i = 0; i < T.shells; i++) { const a = a0 + ((i * 3) % 7) * ((2 * Math.PI) / 7), r = i ? T.ring - 0.9 : 0, x = w.pos.x + Math.cos(a) * r, z = w.pos.z + Math.sin(a) * r; this.shells.push({ x, y: floorAt(g, x, z, w.pos.y), z, t: T.wait + (i * T.span) / (T.shells - 1), done: false, high: false, set: false }); }
    g.audio.play('whistle', { pos: v.pos, vol: 1.2, rate: 0.8 });
  }
  /** Where the ring lies: round the mark, a little further on when it drives, else straight ahead along the street. Never nearer than 45 m, and further away the faster one goes: a driver should see it, not be in it. */
  static place(c: Ctx, v: Vehicle): { pos: V3; dir: V3 } { return c.g.modes?.view?.mode === 'arena' ? GrandFinale.bowl(c, v) : GrandFinale.street(c, v); }
  /** In the arena there is no street and no 45 metres: it comes down on the mark, or on the nearest of the others, a little further on when that one is right there, and always on the floor of the Bowl. */
  private static bowl(c: Ctx, v: Vehicle): { pos: V3; dir: V3 } {
    const { g } = c, l = Math.hypot(v.fwd.x, v.fwd.z) || 1, dir = { x: v.fwd.x / l, y: 0, z: v.fwd.z / l }, m = isPlayer(v.id) ? g.weapons?.target : null; let o = m?.v && !m.v.wrecked ? m.v : null, bd = 75;
    if (!o) for (const q of g.vehicles.list) { if (q === v || q.wrecked || !isHero(q) || (!isPlayer(v.id) && q.kind === 'player')) continue; const x = q.pos.x - v.pos.x, z = q.pos.z - v.pos.z, d = Math.hypot(x, z) * (x * dir.x + z * dir.z > 0 ? 1 : 1.8); if (d < bd) { bd = d; o = q; } }
    const t = T.wait * 0.6, pos = o ? { x: o.pos.x + o.vel.x * t, y: o.pos.y, z: o.pos.z + o.vel.z * t } : { x: v.pos.x + dir.x * 24, y: v.pos.y, z: v.pos.z + dir.z * 24 }, x = pos.x - v.pos.x, z = pos.z - v.pos.z, d = Math.hypot(x, z); if (d < ROOM.near) { pos.x = v.pos.x + (d > 1 ? x / d : dir.x) * ROOM.near; pos.z = v.pos.z + (d > 1 ? z / d : dir.z) * ROOM.near; } onFloor(pos, T.ring);
    pos.y = floorAt(g, pos.x, pos.z, pos.y); return { pos, dir };
  }
  private static street(c: Ctx, v: Vehicle): { pos: V3; dir: V3 } {
    if (isPlayer(v.id)) return GrandFinale.stage(c, v); const { g } = c, f = v.speed > 5 && v.fwdSpeed > 0 ? v.vel : v.fwd, l = Math.hypot(f.x, f.z) || 1, dir = { x: f.x / l, y: 0, z: f.z / l }, near = clamp(v.speed * 1.9, T.near, T.most), mark = isPlayer(v.id) ? g.weapons?.target : null, o = mark?.v && !mark.v.wrecked ? mark.v : mark ? null : ahead(c, v);
    let w: { pos: V3; dir: V3 } | null = null; if (o) { const s = Math.hypot(o.vel.x, o.vel.z), k = s > 3 ? s : 1; w = s > 3 ? along(c, o.pos, { x: o.vel.x / k, y: 0, z: o.vel.z / k }, s * (T.wait + T.span * 0.35)) : { pos: { ...o.pos }, dir }; } else if (mark) w = { pos: { ...mark.pos }, dir };
    const far = w ? Math.hypot(w.pos.x - v.pos.x, w.pos.z - v.pos.z) : 0; if (!w || far < near || far > T.most * 1.3) w = along(c, v.pos, dir, w && far < near ? near : Math.max(T.far, near)); const away = Math.hypot(w.pos.x - v.pos.x, w.pos.z - v.pos.z); if (away < T.near) { w = { pos: { x: v.pos.x + dir.x * near, y: v.pos.y, z: v.pos.z + dir.z * near }, dir }; } /* the street came back in a bow */
    w.pos.y = floorAt(g, w.pos.x, w.pos.z, w.pos.y); return w;
  }
  /** The player's ring: never within `keep` metres of the way they need in the next `need` seconds. Straight on over the next corner when the street goes on there, and they turn off before it; else on their way, but further on than they get by then. */
  private static stage(c: Ctx, v: Vehicle): { pos: V3; dir: V3 } {
    const { g } = c, W = ways(c, v, Math.max(T.near, (v.speed + 10) * T.need) + T.keep + T.ring + 60), far = Math.max(T.near, (v.speed + 10) * T.need) + T.keep, turn = g.modes?.view?.turn, room = T.keep + T.ring, free = (x: number, z: number): boolean => W.every((p) => p.s > far - T.keep || Math.hypot(p.x - x, p.z - z) >= room), out = (x: number, z: number, dx: number, dz: number): { pos: V3; dir: V3 } => ({ pos: { x, y: floorAt(g, x, z, v.pos.y), z }, dir: { x: dx, y: 0, z: dz } });
    if (turn && turn.x !== undefined && turn.z !== undefined && turn.dist < far + 20) { const x0 = turn.x - v.pos.x, z0 = turn.z - v.pos.z, l = Math.hypot(x0, z0) || 1, P = W.filter((p) => p.s < turn.dist).pop(), dx = P && turn.dist > 12 ? P.dx : x0 / l, dz = P && turn.dist > 12 ? P.dz : z0 / l; if (x0 * dx + z0 * dz > 0) for (let d = (turn.half ?? 7) + room; d < 85; d += 6) { const x = turn.x + dx * d, z = turn.z + dz * d, n = free(x, z) ? g.world.nearestLane?.({ x, y: v.pos.y, z }, 9) : null; if (!n) continue; g.world.laneAt(n.lane, n.s, AT); if (Math.abs(AT.dir.x * dx + AT.dir.z * dz) > 0.8) return out(x, z, dx, dz); } }
    for (const p of W) if (p.s >= far + T.ring && free(p.x, p.z)) return out(p.x, p.z, p.dx, p.dz); const e = W[W.length - 1]; return out(e.x, e.z, e.dx, e.dz);
  }
  /** Whom does this shell find, `wait` seconds from now? A racer (in the open city any car) before the player, at least a second away from them, and two shells for each at most. */
  private prey(wait: number): Vehicle | null {
    let all = 0; for (const n of this.sent.values()) all += n; if (all >= T.direct.most) return null; const { g } = this.c, v = this.owner, racing = this.bowl || g.modes?.view?.mode === 'race', X = v.pos.x + v.vel.x * wait, Z = v.pos.z + v.vel.z * wait, near = this.bowl ? ROOM.lens : Math.max(T.keep, v.speed * 0.9), W = this.bowl ? null : ways(this.c, v, T.reach); let best: Vehicle | null = null, bd = 1e9;
    for (const o of g.vehicles.list) {
      if (o === v || o.wrecked || o.kind === 'player' || (racing && !isHero(o)) || Math.abs(o.pos.y - v.pos.y) > 9) continue; const n = this.sent.get(o) ?? 0; if (n > 1) continue; const x = o.pos.x + o.vel.x * wait - X, z = o.pos.z + o.vel.z * wait - Z, d = Math.hypot(x, z), on = x * v.fwd.x + z * v.fwd.z; if (d < near || d > T.reach || on < (this.bowl ? -d : d * 0.5)) continue;
      if (W && !W.some((p) => Math.hypot(p.x - o.pos.x, p.z - o.pos.z) < 11)) continue; /* on the way the player goes: not in the next street behind the houses */ const q = d * (n ? 1.7 : 1) * (this.bowl && on < 0 ? 1.8 : 1) * (g.weapons?.target?.v === o ? 0.5 : 1); if (q < bd) { bd = q; best = o; }
    } return best;
  }
  fixed(dt: number): void {
    this.t += dt; this.left = Math.max(0, T.wait + T.span - this.t); const { g } = this.c; this.trail -= dt; const puff = this.trail <= 0; if (puff) this.trail = 0.05;
    this.shells.forEach((s, i) => {
      if (s.done) return; const wait = s.t - this.t, col = COLORS[(i + Math.abs(Math.round(this.at.x))) % COLORS.length];
      if (wait < 0.55 && !s.high) { s.high = true; const w = this.way, on = 30 + (i % 3) * 9, q = (i % 2 ? 1 : -1) * (7 + (i % 4) * 5), up = 25 + ((i * 5) % 8) * 1.6; g.fx.burst('firework', { x: this.at.x + w.x * on - w.z * q, y: this.at.y + up, z: this.at.z + w.z * on + w.x * q }, { color: col, power: i === T.shells - 1 ? 4 : 2.4 }); g.audio.play('firework', { pos: { x: s.x, y: s.y + up, z: s.z }, vol: 0.6, rate: 0.85 + (i % 4) * 0.1 }); } // the show stands behind the ring and above the roofs: in the picture of the driver, and it covers no road
      if (wait < T.fall && !s.set) this.settle(s, i, wait);
      if (s.set && puff && wait > 0) g.fx.burst('sparks', { x: s.x, y: s.y + wait * 95, z: s.z }, { color: col, count: 3, power: 0.25, vel: { x: 0, y: -40, z: 0 } });
      if (wait <= 0) { s.done = true; this.land(s); }
    });
    if (this.t > T.wait + T.span + 0.15) this.over = 'done';
  }
  /** Half a second before it lands: onto a car that is about to be beside it, and never so near to its owner that it would blind them. */
  private settle(s: Shell, i: number, wait: number): void {
    const { g } = this.c, v = this.owner; s.set = true; const own = isPlayer(this.ownerId) && same(g, v, this.ownerId) && !v.wrecked, o = own ? this.prey(wait) : null; if (o) { s.on = o; this.sent.set(o, (this.sent.get(o) ?? 0) + 1); s.x = o.pos.x + o.vel.x * wait; s.z = o.pos.z + o.vel.z * wait; if (this.bowl) onFloor(s, 1); s.y = floorAt(g, s.x, s.z, o.pos.y); return; }
    let best: Vehicle | null = null, bd: number = T.pull; for (const o of g.vehicles.list) { if (o.wrecked || o.id === this.ownerId || (o.kind === 'player' && !isPlayer(this.ownerId))) continue; const x = o.pos.x + o.vel.x * wait, z = o.pos.z + o.vel.z * wait, d = Math.hypot(x - s.x, z - s.z); if (d < bd && Math.hypot(x - this.at.x, z - this.at.z) < T.ring + 3 && Math.abs(o.pos.y - s.y) < 5) { bd = d; best = o; } }
    if (best) { s.x = best.pos.x + best.vel.x * wait; s.z = best.pos.z + best.vel.z * wait; } if (this.bowl) { this.floor(s, wait); return; } if (!same(g, v, this.ownerId) || v.wrecked) return;
    const x = v.pos.x + v.vel.x * wait, z = v.pos.z + v.vel.z * wait; const f = v.speed > 5 && v.fwdSpeed > 0 ? v.vel : v.fwd, l = Math.hypot(f.x, f.z) || 1, d = Math.hypot(s.x - x, s.z - z); if (d >= T.clear && (d > 90 || (s.x - x) * f.x + (s.z - z) * f.z > 0)) return; /* nor behind them, where nobody sees it */ if (own) { const q = GrandFinale.stage(this.c, v), a = i * 2.4, r = i % 3 ? T.ring - 0.9 : 0; s.x = q.pos.x + Math.cos(a) * r; s.z = q.pos.z + Math.sin(a) * r; s.y = floorAt(g, s.x, s.z, q.pos.y); return; } const w = along(this.c, { x, y: v.pos.y, z }, { x: f.x / l, y: 0, z: f.z / l }, T.clear + 6 + (i % 2) * 8), q = i % 3 ? 4.5 : -4.5; s.x = w.pos.x - w.dir.z * q; s.z = w.pos.z + w.dir.x * q; s.y = floorAt(g, s.x, s.z, w.pos.y);
  }
  /** In the Bowl one turns round all the time, and there is no street to move on to: a shell comes down where it was meant to, only never right before the lens and never beyond the bank. */
  private floor(s: Shell, wait: number): void {
    const { g } = this.c, v = this.owner, e = isPlayer(this.ownerId) ? g.gfx?.camera?.position : null; if (e) { const X = e.x + v.vel.x * wait, Z = e.z + v.vel.z * wait, x = s.x - X, z = s.z - Z, d = Math.hypot(x, z); if (d < ROOM.lens) { s.x = X + (d > 1 ? x / d : v.fwd.x) * ROOM.lens; s.z = Z + (d > 1 ? z / d : v.fwd.z) * ROOM.lens; } } onFloor(s, 1); s.y = floorAt(g, s.x, s.z, s.y);
  }
  private land(s: Shell): void {
    const { g } = this.c, v = this.owner, mine = same(g, v, this.ownerId) ? v : null, rx = -this.way.z, rz = this.way.x, side = (s.x - this.at.x) * rx + (s.z - this.at.z) * rz < 0 ? -1 : 1, p = { x: s.x, y: s.y + 0.8, z: s.z };
    if (s.on) { this.meet(s, s.on, mine); return; } const more = { kind: 'finale' as const, look: 'firework' as const, spare: mine, away: { x: rx * side, y: 0, z: rz * side } }; if (g.harm) { const r = g.harm.blast(p, T.r, T.power, this.ownerId, more); this.cars += r.cars; if (r.cars + r.houses) this.quiet = false; } else g.physics.explode(p, T.r, T.power, this.ownerId, more); if (mine && isPlayer(this.ownerId)) g.haptics.pulse(0.45, 35);
    // in a race a blast hardly moves whoever drives (physics.ts): one good shove for each, a quarter of the speed, never for the player
    for (const o of g.vehicles.list) if (o.kind === 'rival' && o !== mine && !o.wrecked && !this.tossed.has(o.id) && (g.physics as { spares?(v: Vehicle): boolean }).spares?.(o) && Math.hypot(o.pos.x - s.x, o.pos.z - s.z) < T.r * 0.8) { this.tossed.add(o.id); this.quiet = false; shove(g, o, rx * side * 6 - o.vel.x * 0.25, 4, rz * side * 6 - o.vel.z * 0.25, this.ownerId); o.stun = Math.max(o.stun, 0.5); }
  }
  /** A shell that has found somebody: a smaller blast, which leaves the houses at the crossing alone, and this one flies, to the side on which it stands. The first throws a racer and takes half of the car (less in the arena, where there are always some near), the second takes the rest. */
  private meet(s: Shell, o: Vehicle, mine: Vehicle | null): void {
    const { g } = this.c, u = Math.hypot(o.vel.x, o.vel.z), f = u > 4 ? o.vel : o.fwd, l = Math.hypot(f.x, f.z) || 1, rx = -f.z / l, rz = f.x / l, v = this.owner, lat = (o.pos.x - v.pos.x) * -v.fwd.z + (o.pos.z - v.pos.z) * v.fwd.x, side = Math.abs(lat) > 0.6 ? Math.sign(lat) * (rx * -v.fwd.z + rz * v.fwd.x < 0 ? -1 : 1) : 1, hero = isHero(o), had = o.health, more = { kind: 'finale' as const, look: 'firework' as const, spare: mine, away: { x: rx * side, y: 0, z: rz * side } }, p = { x: s.x, y: s.y + 0.8, z: s.z };
    const hit = !o.wrecked && Math.hypot(o.pos.x - s.x, o.pos.z - s.z) < T.r * 0.8 && Math.abs(o.pos.y - s.y) < 4; if (g.harm) this.cars += g.harm.blast(p, T.direct.r, T.direct.power, this.ownerId, more).cars; else g.physics.explode(p, T.direct.r, T.direct.power, this.ownerId, more); if (mine) g.haptics.pulse(0.45, 35); if (!hit) return; this.quiet = false;
    if (!this.tossed.has(o.id)) this.cars++; this.tossed.add(o.id); shove(g, o, rx * side * 7 - o.vel.x * 0.35, 6, rz * side * 7 - o.vel.z * 0.35, this.ownerId); spin(o, 0, side * 2, 0); if (o.wrecked) return; o.stun = Math.max(o.stun, 0.8); if (!hero) { g.vehicles.wreck(o, this.ownerId, 'weapon', 1.6); return; } o.health = Math.min(o.health, had - T.direct.harm * (this.bowl ? 0.6 : 1)); if (o.health <= 0.02) g.vehicles.wreck(o, this.ownerId, 'weapon', 1.6);
  }
  draw(): void { const u = dials(this.mesh), last = this.shells[this.shells.length - 1].t, k = clamp(this.t * 5, 0, 1) * clamp((last - this.t) / 0.4, 0, 1); this.mesh.scale.setScalar(T.ring * (1.6 - 0.6 * clamp(this.t * 4, 0, 1))); u.uK.value = 1.6 * k; }
  threatens(v: Vehicle): boolean { return v.id !== this.ownerId && this.left > 0 && Math.hypot(v.pos.x - this.at.x, v.pos.z - this.at.z) < T.ring + 9; }
  end(why: EndReason): void { this.c.art.put(this.mesh); if (why === 'done' && !this.quiet && isPlayer(this.ownerId)) this.c.g.audio.play('applause', { vol: 0.7 }); }
}
/** For rivals, and for a player without a mark: the nearest racer or car in front. */
function ahead(c: Ctx, v: Vehicle): Vehicle | null {
  let best: Vehicle | null = null, bd = 1e9; for (const o of c.g.vehicles.list) { if (o === v || o.wrecked || (!isPlayer(v.id) && o.kind === 'player')) continue; const x = o.pos.x - v.pos.x, z = o.pos.z - v.pos.z, d = Math.hypot(x, z); if (d < T.near * 0.7 || d > 110 || Math.abs(o.pos.y - v.pos.y) > 8 || (x * v.fwd.x + z * v.fwd.z) / d < 0.95) continue; const s = d * (isHero(o) ? 0.4 : 1); if (s < bd) { bd = s; best = o; } } return best;
}
/** The way this car needs next, a point every four metres: the line on the map when it drives along it, else the street it is on. s = metres from the car. */
function ways(c: Ctx, v: Vehicle, d: number): { x: number; z: number; dx: number; dz: number; s: number }[] {
  const L = c.g.modes?.view?.path?.line, O: { x: number; z: number; dx: number; dz: number; s: number }[] = [], X = v.pos.x, Z = v.pos.z;
  if (L && L.length > 3) { // where on it are we? the nearest place of its first quarter kilometre, if that is near enough
    let at = -1, best = 20, run = 0; for (let i = 0; i + 3 < L.length && run < 260; i += 2) { const ax = L[i + 2] - L[i], az = L[i + 3] - L[i + 1], l = Math.hypot(ax, az) || 1e-6; run += l; const t = clamp(((X - L[i]) * ax + (Z - L[i + 1]) * az) / (l * l), 0, 1), q = Math.hypot(L[i] + ax * t - X, L[i + 1] + az * t - Z); if (q < best && (v.speed < 6 || ax * v.fwd.x + az * v.fwd.z > -0.3 * l)) { best = q; at = i + t; } }
    if (at >= 0) { let s = 0, i = Math.floor(at / 2) * 2, t = at - i; while (i + 3 < L.length && s < d) { const ax = L[i + 2] - L[i], az = L[i + 3] - L[i + 1], l = Math.hypot(ax, az) || 1e-6; for (; t * l <= l && s < d; t += 4 / l, s += 4) O.push({ x: L[i] + ax * t, z: L[i + 1] + az * t, dx: ax / l, dz: az / l, s }); t = ((t - 1) * l) / (Math.hypot((L[i + 4] ?? L[i + 2]) - L[i + 2], (L[i + 5] ?? L[i + 3]) - L[i + 3]) || 1e-6); if (!Number.isFinite(t) || t > 1e4) t = 0; i += 2; } }
  }
  const e = O[O.length - 1]; if (e && e.s > d - 5) return O; let s = e ? e.s : 0, dir: V3 = e ? { x: e.dx, y: 0, z: e.dz } : v.speed > 5 && v.fwdSpeed > 0 ? { x: v.vel.x / Math.hypot(v.vel.x, v.vel.z), y: 0, z: v.vel.z / Math.hypot(v.vel.x, v.vel.z) } : { x: v.fwd.x, y: 0, z: v.fwd.z }, pos: V3 = e ? { x: e.x, y: v.pos.y, z: e.z } : { ...v.pos }; if (!e) O.push({ x: X, z: Z, dx: dir.x, dz: dir.z, s: 0 });
  while (s < d) { const w = along(c, pos, dir, 8); pos = w.pos; dir = w.dir; s += 8; O.push({ x: pos.x, z: pos.z, dx: dir.x, dz: dir.z, s }); } return O;
}
/** So many metres on along the street, whichever way it bends; straight on where there is none. */
function along(c: Ctx, from: V3, d0: V3, d: number): { pos: V3; dir: V3 } {
  const w = c.g.world, pos = { ...from }, dir = { ...d0 }; for (let left = d; left > 0.01;) { const s = Math.min(8, left); left -= s; pos.x += dir.x * s; pos.z += dir.z * s; const n = w.nearestLane?.(pos, 12); if (!n) continue; w.laneAt(n.lane, n.s, AT); const l = Math.hypot(AT.dir.x, AT.dir.z) || 1, k = (AT.dir.x * dir.x + AT.dir.z * dir.z) / l; if (Math.abs(k) < 0.5 || Math.abs(AT.pos.y - pos.y) > 6) continue; /* a street that only crosses this one */ dir.x = (AT.dir.x / l) * Math.sign(k); dir.z = (AT.dir.z / l) * Math.sign(k); pos.x += (AT.pos.x - pos.x) * 0.6; pos.z += (AT.pos.z - pos.z) * 0.6; pos.y = AT.pos.y; } return { pos, dir };
}
