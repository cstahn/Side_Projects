/**
 * COLLECTIBLES: 40 billboards, 40 gates and 12 big jumps (or however many the world registers).
 *
 * World side: `world.data.collectibles` (districts/data.ts) is picked up by itself. Anything else can call `tasks.collect.register(list)`.
 *   { id: 'bb-glass-03', kind: 'billboard', pos }                     broken when a prop with "billboard" in its type is smashed within `radius` (6 m), or driven through
 *   { id: 'gate-rust-01', kind: 'gate', pos, heading, width: 6 }      driven through (either way), or its fence/gate prop smashed
 *   { id: 'jump-red-02', kind: 'jump', pos, heading, name: 'Quarry Leap' }  take off within `radius` (14 m) of pos roughly along heading, stay up `air` seconds (0.9), land it
 * Ids go into save.found and must never change or be reused.
 *
 * UI side: `counts` (per kind and in total), `byDistrict(id)`, `list` with `found(id)` for the map, and `nearest(...)`.
 * What makes them something to hunt (pointer, markers in the world, prizes per district) is in hunt.ts, reached as `collect.hunt`.
 */
import type { Game } from '../core/contracts';
import { PLAYER, type DistrictId, type V3, type Vehicle } from '../core/types';
import { headingFwd } from '../core/math';
import { reward } from './economy';
import { Hunt, nameOf, PLACE } from './hunt';

export type CollectKind = 'billboard' | 'gate' | 'jump';
export interface Collectible {
  id: string; kind: CollectKind; pos: V3;
  /** Way through a gate or off a jump. Left out = any way. */ heading?: number;
  /** Gate opening in metres. */ width?: number;
  /** How near counts. */ radius?: number;
  /** Jumps: seconds in the air that count. */ air?: number;
  name?: string; district?: DistrictId;
}
export interface Count { found: number; total: number }
export interface CollectEvent { item: Collectible; fresh: boolean; seconds?: number }

const KINDS: CollectKind[] = ['billboard', 'gate', 'jump'];
const NAME: Record<CollectKind, [string, string]> = { billboard: ['BILLBOARD', 'BILLBOARDS'], gate: ['GATE', 'GATES'], jump: ['BIG JUMP', 'BIG JUMPS'] };
const PAY: Record<CollectKind, { scrap: number; fame: number; points: number }> = {
  billboard: { scrap: 25, fame: 120, points: 0 }, gate: { scrap: 25, fame: 120, points: 400 }, jump: { scrap: 60, fame: 300, points: 1200 }, // score.ts already pays for the billboard itself
};
/** The very first find pays this much more: it is the first task of free roam (modes/firstfind.ts). */ const FIRST = 25;
/** Scrap for the next new one of a kind. */ export const scrapFor = (g: Game, k: CollectKind): number => PAY[k].scrap + (g.save.d.found.length ? 0 : FIRST);
/** A bonus every time this many of a kind are found. The last one of a kind pays double. */
export const SET_EVERY: Record<CollectKind, number> = { billboard: 10, gate: 10, jump: 4 };
export const SET_PAY = { scrap: 250, fame: 600, district: 200, all: 1500 } as const;
const LINES: Record<CollectKind, string[]> = {
  billboard: ['Nobody was reading it.', 'This space no longer available.', 'Your ad could have been here.', 'Skipped after 0 seconds.', 'Click-through rate: 100%.'],
  gate: ['It said PULL.', 'Shortcut, now with ventilation.', 'The lock was the strong part.', 'Trespassing at speed is just commuting.', 'Door policy: relaxed.'],
  jump: ['Cleared for landing.', 'The suspension sends its regards.', 'No refunds on gravity.', 'Technically that was a flight.', 'Please return your seat upright.'],
};
const CELL = 64;

export class Collect {
  readonly list: Collectible[] = [];
  readonly counts: Record<CollectKind, Count> & { all: Count } = { billboard: { found: 0, total: 0 }, gate: { found: 0, total: 0 }, jump: { found: 0, total: 0 }, all: { found: 0, total: 0 } };
  /** For tasks: something was just hit, passed or landed, new or not. */
  onHit: ((e: CollectEvent) => void) | null = null;
  private ids = new Map<string, Collectible>(); private cells = new Map<number, Collectible[]>(); private got = new Set<string>(); private seen = 0; private asked: unknown = null; private askedN = 0;
  private last: V3 = { x: 0, y: 0, z: 0 }; private hasLast = false; private again = new Map<string, number>(); private jump: Collectible | null = null; private f: V3 = { x: 0, y: 0, z: 0 }; private line = 0;

  readonly hunt: Hunt;
  constructor(private g: Game) {
    this.hunt = new Hunt(g, this); const on = g.events;
    on.on('smash', (e) => {
      if (e.instigator !== PLAYER || !g.playing) return; const t = e.type.toLowerCase(), kind: CollectKind | null = t.includes('billboard') ? 'billboard' : /gate|fence|barrier|door/.test(t) ? 'gate' : null; if (!kind) return;
      const c = this.near(e.pos, kind); if (c) this.take(c);
    });
    on.on('jumpStart', (e) => { if (e.v === g.vehicles.player) this.tookOff(e.v); });
    on.on('land', (e) => { if (e.v !== g.vehicles.player) return; const c = this.jump; this.jump = null; if (c && e.airTime >= (c.air ?? 0.9) && !e.v.wrecked) this.take(c, e.airTime); });
    on.on('playerReset', () => { this.hasLast = false; this.jump = null; }); on.on('playerWrecked', () => { this.jump = null; });
  }

  register(items: readonly Collectible[]): void {
    for (const c of items) {
      if (this.ids.has(c.id)) { if (this.ids.get(c.id) !== c) console.warn(`Collectible id used twice: ${c.id}`); continue; }
      this.ids.set(c.id, c); this.list.push(c); const k = this.key(c.pos.x, c.pos.z), a = this.cells.get(k); if (a) a.push(c); else this.cells.set(k, [c]);
    }
    this.recount();
  }
  clear(): void { this.list.length = 0; this.ids.clear(); this.cells.clear(); this.again.clear(); this.recount(); }
  found(id: string): boolean { this.sync(); return this.got.has(id); }
  /** The district it counts for. */ home(c: Collectible): DistrictId { return c.district ?? this.g.world.districtAt(c.pos.x, c.pos.z); }
  byDistrict(d: DistrictId): Count { let found = 0, total = 0; this.sync(); for (const c of this.list) if (this.home(c) === d) { total++; if (this.got.has(c.id)) found++; } return { found, total }; }
  /** Nearest one, by default only those not found yet. `ahead` = only in front of that direction. */
  nearest(p: V3, o: { kind?: CollectKind; min?: number; max?: number; dir?: V3; any?: boolean } = {}): Collectible | null {
    this.sync(); let best: Collectible | null = null, bd = o.max ?? 1e9;
    for (const c of this.list) {
      if ((o.kind && c.kind !== o.kind) || (!o.any && this.got.has(c.id))) continue; const dx = c.pos.x - p.x, dz = c.pos.z - p.z, d = Math.hypot(dx, dz);
      if (d >= bd || d < (o.min ?? 0) || (o.dir && dx * o.dir.x + dz * o.dir.z < d * 0.72)) continue; bd = d; best = c;
    }
    return best;
  }

  /** Used only while the world brings no list of its own. */ fallback: readonly Collectible[] | null = null;
  /** Every fixed step while playing. */
  step(): void {
    const g = this.g, L: readonly Collectible[] | undefined = g.world.data?.collectibles;
    if (L?.length) { if (L !== this.asked || L.length !== this.askedN) { this.asked = L; this.askedN = L.length; this.register(L); } }
    else if (this.fallback && !this.list.length && this.fallback.every((c) => c.pos.x > g.world.bounds.minX - 60 && c.pos.x < g.world.bounds.maxX + 60)) this.register(this.fallback);
    this.sync(); const v = g.vehicles.player; if (!v) return;
    const p = v.pos, l = this.last;
    if (this.hasLast && !v.wrecked && this.list.length) {
      const dx = p.x - l.x, dz = p.z - l.z, moved = Math.hypot(dx, dz);
      if (moved > 0.02 && moved < 12) for (let cx = Math.floor((p.x - 12) / CELL); cx <= Math.floor((p.x + 12) / CELL); cx++) for (let cz = Math.floor((p.z - 12) / CELL); cz <= Math.floor((p.z + 12) / CELL); cz++) {
        const a = this.cells.get(this.keyOf(cx, cz)); if (a) for (const c of a) if (c.kind === 'gate' && this.through(c, l, dx, dz, p.y)) this.take(c);
      }
    }
    l.x = p.x; l.y = p.y; l.z = p.z; this.hasLast = true; this.hunt.tick();
  }
  /** Did the path from `a` to `a + d` cross the opening? */
  private through(c: Collectible, a: V3, dx: number, dz: number, y: number): boolean {
    if (Math.abs(y - c.pos.y) > 5) return false; const h = c.heading ?? 0, f = headingFwd(this.f, h), s0 = (a.x - c.pos.x) * f.x + (a.z - c.pos.z) * f.z, s1 = s0 + dx * f.x + dz * f.z;
    if (s0 * s1 > 0 || Math.abs(s1 - s0) < 0.02 * Math.hypot(dx, dz)) return false; const t = s0 / (s0 - s1), x = a.x + dx * t - c.pos.x, z = a.z + dz * t - c.pos.z; return Math.abs(-x * f.z + z * f.x) <= (c.width ?? 7) / 2 + 0.6;
  }
  private tookOff(v: Vehicle): void {
    // jumpStart comes a moment after the wheels leave, so look back along the flight
    const t = v.airTime + 0.05; this.f.x = v.pos.x - v.vel.x * t; this.f.y = v.pos.y; this.f.z = v.pos.z - v.vel.z * t;
    const c = this.near(this.f, 'jump'); this.jump = null; if (!c) return;
    if (c.heading !== undefined) { const f = headingFwd({ x: 0, y: 0, z: 0 }, c.heading), s = Math.hypot(v.vel.x, v.vel.z) || 1; if ((f.x * v.vel.x + f.z * v.vel.z) / s < 0.5) return; }
    this.jump = c;
  }
  private near(p: V3, kind: CollectKind): Collectible | null {
    let best: Collectible | null = null, bd = 1e9;
    for (const c of this.list) { if (c.kind !== kind || Math.abs(c.pos.y - p.y) > 14) continue; const d = Math.hypot(c.pos.x - p.x, c.pos.z - p.z); if (d < bd && d <= (c.radius ?? (kind === 'jump' ? 14 : 6))) { bd = d; best = c; } }
    return best;
  }

  /** Found it, or did it again. */
  private take(c: Collectible, seconds?: number): void {
    const g = this.g, now = g.time.now, before = this.again.get(c.id) ?? -99; if (now >= before && now - before < 3) return; this.again.set(c.id, now);
    const fresh = !this.got.has(c.id), pay = PAY[c.kind], n = this.counts[c.kind], label = c.kind === 'jump' ? (c.name ?? 'BIG JUMP').toUpperCase() : c.kind === 'gate' ? 'GATECRASHER' : 'AD BLOCKER';
    if (pay.points) g.score.action(c.kind === 'jump' ? 'jump' : 'gate', label, fresh ? pay.points : pay.points * 0.4, { pos: c.pos });
    if (fresh && (c as { secret?: boolean }).secret) g.events.emit('toast', { text: (c.name ?? '').toUpperCase(), sub: 'A secret place. Tell nobody.', tone: 'good' }); // world/districts/secrets.ts
    if (fresh) {
      let scrap = scrapFor(g, c.kind); const one = !g.save.d.found.length; g.save.d.found.push(c.id); (g as { garage?: { club?: { count(on: 'find', n: number): void } } }).garage?.club?.count('find', 1); this.recount(); g.save.touch();
      let fame = pay.fame, extra = '';
      const every = SET_EVERY[c.kind], all = n.found >= n.total;
      if (all || n.found % every === 0) { const k = all ? 2 : 1; scrap += SET_PAY.scrap * k; fame += SET_PAY.fame * k; extra = all ? `EVERY ${NAME[c.kind][0]} IN TOWN` : `${n.found} ${NAME[c.kind][1]}`; }
      const d = this.home(c), dc = this.byDistrict(d), prize = this.hunt.won(d, dc.found, dc.total); if (dc.total > 1 && dc.found === dc.total) { scrap += SET_PAY.district; fame += SET_PAY.fame; extra = 'DISTRICT CLEARED OUT'; }
      if (this.counts.all.total > 1 && this.counts.all.found === this.counts.all.total) { scrap += SET_PAY.all; extra = 'FOUND EVERYTHING. GO HOME.'; }
      const won = reward(g.save, scrap, fame);
      const bonus = extra ? `${extra[0]}${extra.slice(1).toLowerCase()}: +${scrap} scrap` : ''; /* with a prize the call-out belongs to the prize, and the bonus is said here */
      g.events.emit('toast', { text: `${PLACE[d]} ${dc.found} of ${dc.total}`.toUpperCase(), sub: prize && bonus ? bonus : `${c.name ? nameOf(c) + '. ' : ''}${LINES[c.kind][this.line++ % 5]}`, tone: 'good' }); // the count of the district first: that is what the hunt is about
      const G = g.modes?.goal, asked = G?.kind === 'find' && G.id === c.id; /* it was the goal: say that it is done */ if (one) g.ui?.callout(`+${scrap} scrap`, `${n.total - n.found} more ${NAME[c.kind][1].toLowerCase()} to go`, 'good'); else if (asked && !prize && !extra) g.ui?.callout(`+${scrap} scrap`, { billboard: 'Billboard smashed', gate: 'Through the gate', jump: 'Jump landed' }[c.kind], 'good');
      if (prize) { g.ui?.callout(prize.name, prize.line, 'gold'); g.haptics?.pulse(0.7, 60); g.audio?.play('unlock'); g.fx?.burst('confetti', c.pos, { power: 1.5 }); } /* gold: stays long enough to read and is never dropped */ else if (extra) { g.ui?.callout(extra, `Set bonus: +${scrap} scrap`, 'good'); g.audio?.play('unlock'); g.fx?.burst('confetti', c.pos, { power: 1.5 }); } else g.audio?.play('collect');
      for (const u of won) if (u.kind === 'level') g.events.emit('toast', { text: u.text, tone: 'good' }); // a new vehicle is announced by the interface, which watches the garage
    }
    this.onHit?.({ item: c, fresh, seconds });
  }

  private key(x: number, z: number): number { return this.keyOf(Math.floor(x / CELL), Math.floor(z / CELL)); }
  private keyOf(cx: number, cz: number): number { return (cx + 2048) * 4096 + cz + 2048; }
  /** The save can be wiped or replaced under us. */
  private sync(): void { const f = this.g.save.d.found; if (f.length !== this.seen) this.recount(); }
  private recount(): void {
    const f = this.g.save.d.found, n = this.counts; this.got.clear(); for (const id of f) this.got.add(id); this.seen = f.length;
    for (const k of KINDS) n[k].found = n[k].total = 0; n.all.found = 0; n.all.total = this.list.length;
    for (const c of this.list) { n[c.kind].total++; if (this.got.has(c.id)) { n[c.kind].found++; n.all.found++; } }
  }
}
