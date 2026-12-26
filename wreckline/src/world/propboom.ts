/**
 * The things of the street that blow up, and what their bangs do beside the bang. world/props.ts owns the things; it asks here (its field `boom`) when one of them is lit, breaks or falls.
 *   a whole drum that a blast reaches burns until its turn comes, and only then breaks       a power pole that falls sends an arc along the wire, pole by pole
 *   parked cars get their fuse from vehicle/cookoff.ts                                        gas bottles take off like rockets          a transformer takes the street lamps with it
 */
import type { ActorId, V3 } from '../core/types';
import type { Game } from '../core/contracts';
import { PROPS } from './propdefs';
import { CHAIN, type Conductor, type Slot } from './chain';
import { COOK, type Cookoff, type Loose } from '../vehicle/cookoff';
import { BOOM, drawBoom } from './propdefs-boom';

export const ARC = { /** Seconds from pole to pole. */ hop: 0.34, /** Poles the arc reaches at most. */ poles: 3, /** Metres between two poles of one line. */ from: 4, to: 46, /** Every so many-th pole carries a transformer. */ every: 4, radius: 4.5, power: 6, /** Street lamps go out round it. */ dark: 40 } as const;
const POLES = new Set(['stringpole', 'oldlamp']), LAMPS = new Set(['lamp', 'lamp_double', 'oldlamp']);
/** What this file needs of world/props.ts. */
interface Things { readonly total: number; idOf(i: number): string; where(i: number): V3; isStanding(i: number): boolean; smash(i: number, vel: V3, force: number, by: ActorId): void; boom: PropBoom | null; last: Loose | null; debris: Game['props']['debris']; smashInRadius: Game['props']['smashInRadius'] }
interface Spot { i: number; x: number; y: number; z: number; id: string }
const dist = (a: { x: number; z: number }, b: { x: number; z: number }): number => Math.hypot(a.x - b.x, a.z - b.z);

export class PropBoom {
  private lit_ = new Map<number, Slot>(); private going = -1; private seen = 0; private poles: Spot[] = []; private lamps: Spot[] = []; private taps: Spot[] = []; private dead = new Set<number>(); /** Everything that blows up. */ readonly hot: Spot[] = [];
  private todo: { t: number; /** late = seconds past its moment */ f: (late: number) => void }[] = []; private rockets: { r: Loose; uid: number; t: number; d: V3; puff: number; by: ActorId }[] = [];
  constructor(private g: Game, private c: Conductor, private cook: Cookoff) { const P = this.props; if (P) P.boom = this; drawBoom(g.assets); cook.rocket = (p, by) => this.rocket(p, by); }
  private get props(): Things { return this.g.props as unknown as Things; }
  private get shot(): boolean { return !!(this.g.harm as { shot?: boolean } | undefined)?.shot; }
  private get on(): boolean { const m = this.g.modes?.view; return !m || m.mode !== 'pileup'; }
  /** Lists of the few things that matter here, made once when the map stands. */
  private learn(): void { const P = this.props; if (P.total === this.seen) return; for (let i = this.seen; i < P.total; i++) { const id = P.idOf(i), pole = POLES.has(id), lamp = LAMPS.has(id), hot = PROPS[id]?.effect === 'explode', tap = id === 'hydrant'; if (!pole && !lamp && !hot && !tap) continue; const p = P.where(i), s = { i, x: p.x, y: p.y, z: p.z, id }; if (pole) this.poles.push(s); if (lamp) this.lamps.push(s); if (hot) this.hot.push(s); if (tap) this.taps.push(s); } this.seen = P.total; }

  // ---------------------------------------------------------------- asked by props.ts
  /** A blast reaches a whole one: it burns, and goes up when it is its turn. False = props.ts does it the old way. */
  lit(i: number, d: number, eff: number, by: ActorId): boolean {
    if (!this.on) return false; if (this.lit_.has(i)) return true; const P = this.props, id = P.idOf(i), D = PROPS[id], p = P.where(i), b = D.blast ?? [9, 9]; p.y += D.half.y;
    const s = this.c.add({ pos: p, radius: b[0], power: b[1], by, kind: 'prop', look: BOOM[id]?.look, shot: this.shot, wait: 0.05 + d * 0.022 + this.g.rng.next() * 0.05, then: () => { this.lit_.delete(i); this.going = i; if (P.isStanding(i)) P.smash(i, UP2, eff / 16, by); this.going = -1; this.beside(id, s.pos, by); } }); this.lit_.set(i, s); return true;
  }
  /** One has broken: it goes up at once, or next. */
  up(i: number, x: number, y: number, z: number, by: ActorId, wait: number): boolean {
    if (!this.on) return false; if (i === this.going) return true; const id = this.props.idOf(i), b = PROPS[id].blast ?? [9, 9], old = this.lit_.get(i); if (old) { this.lit_.delete(i); old.left = 0; old.pos.x = x; old.pos.y = y; old.pos.z = z; old.then = () => this.beside(id, old.pos, by); return true; }
    const s = this.c.add({ pos: { x, y, z }, radius: b[0], power: b[1], by, kind: 'prop', look: BOOM[id]?.look, shot: this.shot, wait, then: () => this.beside(id, s.pos, by) }); return true;
  }
  /** Anything has gone down. r = the whole thing as one body, if it still is one; speed = of what hit it. */
  fell(i: number, id: string, r: Loose | null, speed: number, by: ActorId, shoved: boolean): void {
    if (!this.on) return; const car = id.startsWith('parked_'); if (!car && !POLES.has(id)) return; const p = this.props.where(i);
    if (car) { p.y += 0.7; this.cook.parked(r, p, by, !shoved && (speed > COOK.hard || this.inBlast), !this.inBlast && !this.shot); } else this.pole(i, by);
  }
  /** Set while a blast goes through the street (world/harm.ts). */ inBlast = false;

  // ---------------------------------------------------------------- the line
  /** A pole falls: the arc runs to the next one on each side and on from there, one pole at a time. */
  private pole(i: number, by: ActorId): void {
    this.learn(); const me = this.poles.find((q) => q.i === i); if (!me || this.dead.has(i)) return; const next = (a: Spot, not: Spot[], away: Spot | null): Spot | null => { let best: Spot | null = null, bd: number = ARC.to; for (const q of this.poles) { if (not.includes(q) || q.id !== a.id) continue; const d = dist(a, q); if (d < ARC.from || d > bd || (away && (q.x - a.x) * (away.x - a.x) + (q.z - a.z) * (away.z - a.z) > -0.3 * d * dist(a, away)) || !this.props.isStanding(q.i)) continue; bd = d; best = q; } return best; };
    const used = [me], way: [Spot, Spot][] = [], A = next(me, used, null); if (A) { used.push(A); way.push([me, A]); const B = next(me, used, A); if (B) { used.push(B); way.push([me, B]); } const C = next(A, used, me); if (C && way.length < ARC.poles) way.push([A, C]); }
    for (const q of used) this.dead.add(q.i); for (const w of way) this.dead.add(w[1].i); /* a pole the arc has been to starts no arc of its own when its transformer throws it over */ this.box(me, by);
    const wire = (a: Spot, b: Spot, f: number): V3 => ({ x: a.x + (b.x - a.x) * f, y: a.y + this.top(a) + (b.y + this.top(b) - a.y - this.top(a)) * f - 1.9 * f * (1 - f), z: a.z + (b.z - a.z) * f });
    way.forEach(([a, b], k) => { for (let e = 1; e <= 4; e++) this.later(ARC.hop * (k + e / 4), () => { const q = wire(a, b, e / 4), p = wire(a, b, (e - 1) / 4); this.g.fx?.burst('arc', q, { dir: { x: q.x - p.x, y: q.y - p.y, z: q.z - p.z }, power: e < 4 ? 0.6 : 1.4 }); if (e % 2 === 1) this.g.audio?.play('arc', { pos: q, vol: e === 1 ? 0.8 : 0.6, rate: 0.9 + 0.1 * e }); if (e === 4) { this.g.audio?.play('zap', { pos: q, vol: 0.7 }); this.box(b, by); } }); });
  }
  private top(s: Spot): number { return PROPS[s.id].half.y * 2 - 0.2; }
  /** Every fourth pole carries a transformer. */
  private box(s: Spot, by: ActorId): void { if (s.i % ARC.every) return; const p = { x: s.x, y: s.y + this.top(s), z: s.z }; this.c.add({ pos: p, radius: ARC.radius, power: ARC.power, by, kind: 'prop', look: 'arc', wait: 0.05, then: () => this.dark(p) }); }
  /** The street lamps go out, one after the other, the near ones first. They come back with the next run. */
  dark(p: V3): void { this.learn(); const L = this.lamps.filter((q) => dist(q, p) < ARC.dark && this.props.isStanding(q.i)).sort((a, b) => dist(a, p) - dist(b, p)).slice(0, 24); L.forEach((q, k) => this.later(0.08 + 0.07 * k, () => (this.g.gfx as { lampsOff?(i: number): void } | undefined)?.lampsOff?.(q.i))); }

  // ---------------------------------------------------------------- what flies
  private later(t: number, f: (late: number) => void): void { if (this.todo.length < 96) this.todo.push({ t, f }); }
  /** The same thing every `gap` seconds up to `end`. It takes one place in the list and not one for every time: a burning gas main used to leave no room for anybody else. */
  private often(t: number, gap: number, end: number, f: (t: number, k: number) => void): void { const go = (at: number, k: number, wait: number): void => { if (at < end) this.later(wait, (late) => { f(at, k); go(at + gap, k + 1, gap - late); }); }; go(t, 0, t); }
  /** The things of propdefs-boom.ts do more than go bang. */
  private beside(id: string, p: V3, by: ActorId): void {
    const B = BOOM[id]; if (!B) return; const q = { ...p }, g = this.g; if (B.dark) this.dark(q); for (let i = 0; i < (B.rockets ?? 0); i++) this.later(0.12 + i * CHAIN.beat, () => this.rocket(q, by));
    if (B.flame) this.often(0.2, 0.14, B.flame, (t) => { g.fx?.burst('gasjet', q, { dir: { x: 0, y: 1, z: 0 }, power: 2 * Math.min(1, (B.flame! - t) / 3) }); g.audio?.play('gasjet', { pos: q, vol: 1.2 * Math.min(1, (B.flame! - t) / 3) }); });
    if (B.wets) { this.learn(); for (const t of this.taps) if (dist(t, q) < B.wets && this.props.isStanding(t.i)) this.props.smash(t.i, UP2, 1, by); } if (B.show) this.often(0.3, 0.28, B.show, (_t, k) => g.fx?.burst('firework', { x: q.x + g.rng.range(-5, 5), y: q.y + g.rng.range(9, 20), z: q.z + g.rng.range(-5, 5) }, { color: SKY[k % SKY.length], power: 1.2 }));
  }
  /** A gas bottle takes off: up and away, not straight, with fire behind it, and a last pop. It never touches a car. */
  rocket(p: V3, by: ActorId): void {
    const P = this.props, rng = this.g.rng; if (!P?.debris || this.rockets.length >= 8) return; const a = rng.range(0, 6.283), d = { x: Math.cos(a) * 0.55, y: rng.range(0.7, 1), z: Math.sin(a) * 0.55 }; P.debris('d_bottle', { x: p.x, y: p.y + 0.4, z: p.z }, { x: Math.sin(a / 2) * 0.4, y: 0, z: Math.cos(a / 2) * 0.4, w: 0.9 }, { x: d.x * 14, y: d.y * 14, z: d.z * 14 }, { x: rng.range(-6, 6), y: 2, z: rng.range(-6, 6) }, by, { tint: 0xf0690f, life: 5, mass: 14, half: { x: 0.14, y: 0.45, z: 0.14 } });
    const r = P.last; if (r) this.rockets.push({ r, uid: r.uid, t: rng.range(0.9, 1.4), d, puff: 0, by }); this.g.audio?.play('whistle', { pos: p, rate: 0.82 + 0.3 * Math.random(), vol: 0.8 });
  }
  step(dt: number): void {
    for (let i = this.todo.length - 1; i >= 0; i--) { const e = this.todo[i]; if ((e.t -= dt) <= 0) { this.todo.splice(i, 1); e.f(-e.t); } }
    for (let i = this.rockets.length - 1; i >= 0; i--) {
      const e = this.rockets[i], r = e.r, d = e.d, rng = this.g.rng; e.t -= dt; const lost = !r.on || r.uid !== e.uid; if (lost || e.t <= 0) { this.rockets.splice(i, 1); if (!lost) { this.g.fx?.burst('sparks', r.p, { power: 1 }); this.g.fx?.burst('fire', r.p, { power: 1, count: 5 }); this.props.smashInRadius(r.p, 2.2, 8, e.by); } continue; }
      d.x += rng.range(-1, 1) * 5 * dt; d.z += rng.range(-1, 1) * 5 * dt; d.y -= 0.9 * dt; const l = Math.hypot(d.x, d.y, d.z) || 1, v = 24 / l; r.body.setLinvel({ x: d.x * v, y: d.y * v, z: d.z * v }, true); if ((e.puff -= dt) <= 0) { e.puff = 0.045; this.g.fx?.burst('fire', r.p, { vel: { x: -d.x * 6, y: -d.y * 6, z: -d.z * 6 }, power: 0.35, count: 1, size: 0.45 }); this.g.fx?.burst('sparks', r.p, { power: 0.12, count: 2 }); }
    }
  }
  /** Those that burn and wait, for the flames (world/harm.ts). */ get burning(): ReadonlyMap<number, Slot> { return this.lit_; }
  list(): readonly Spot[] { this.learn(); return this.hot; }
  reset(): void { this.c.reset(); this.lit_.clear(); this.dead.clear(); this.todo.length = this.rockets.length = 0; this.going = -1; this.inBlast = false; }
}
const UP2: V3 = { x: 0, y: 2, z: 0 }, SKY = [0xff4a5c, 0xffc62e, 0x4fd0ff, 0x9a6bff, 0x6fe08a, 0xffffff];
