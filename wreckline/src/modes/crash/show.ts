/**
 * THE SHOW: how a crash builds up. Ten to eighteen seconds from the first hit to the bill, dearest at the end:
 *   0 the pile-up   cars keep coming, faster than before; the detonator loads
 *   1 the big one   a fuel lorry is on its way into the pile, with more cars from every side. Meanwhile the fire runs along the street to
 *                   the star attraction, if that still stands, and burns round it: the player sees that time is running out
 *   2 it goes up    the fire jumps from wreck to wreck, each one bangs and lights its neighbours; the wreck itself goes last. That is the end
 *                   of the player's part, and only now the fire takes the star attraction (take): half a second later it lets go, at full speed,
 *                   in a picture of its own (stands.ts), which stays until LOOK seconds after it has come down
 *   then the bill. With nothing left to fall: one wide look at the whole mess first (curtain)
 * Time runs gently slow for as long as money is flowing and at full speed when it is not, so there is always something to look at.
 */
import type { V3, Vehicle } from '../../core/types';
import { Layer, type Game } from '../../core/contracts';
import { clamp } from '../../core/math';
import type { Director } from './camera';
import type { Feed } from './feed';
import { FIRE, RUN, SHOW } from './prices';
import type { Say } from './officer';

/** What the show needs from the crash it belongs to. */
export interface Stage { readonly feed: Feed; readonly director: Director; /** Write this car off after the physics step. */ doom(v: Vehicle): void; say(k: Say, rank: number, secs?: number): void; /** The set piece of the plan, if it still stands, and the place where the player should go for it. */ star(): { id: string; pos: V3 } | null; /** The player has pressed FINISH: nothing is kept for them any more. */ over(): boolean; /** The fire burns round the star attraction from now on. */ reached(id: string): void }

export class Show {
  /** 0, 1 or 2, see above. */ act = 0; /** Seconds of real time since the first hit. */ real = 0; /** How much money is flowing: 1 = one car a second or so. */ heat = 0; /** Seconds of real time the last look still takes, 0 = not yet. */ curtain = 0;
  /** The lorry of act one. */ guest: { v: Vehicle; id: number; t: number } | null = null; /** Bangs of burning wrecks in this run. */ bangs = 0; /** Game time at which the big one sets off: good driving puts it off. */ due = 0;
  /** True while one of them goes off. */ banging = false;
  private embers: { v: Vehicle; id: number; t: number }[] = []; private burnt = new Set<number>(); private rest = 0;
  constructor(private g: Game, private s: Stage) {}
  reset(): void { this.act = this.real = this.heat = this.curtain = this.bangs = this.rest = this.extra = this.tries = 0; this.guest = this.goal = null; this.trail.length = this.hearth.length = 0; this.wait = -1; this.licks = 0; this.licking = this.taking = false; this.embers.length = 0; this.burnt.clear(); this.due = SHOW.big; }
  /** Something broke here and cost this much, before the multiplier. */
  money(at: V3, dollars: number): void { this.s.director.note(at, dollars); this.heat = Math.min(3, this.heat + clamp(dollars / 90_000, 0, 1.5)); }
  /** The player has seen enough: the lorry sets off now. */
  hurry(since: number): void { if (this.act === 0) this.due = Math.min(this.due, since); }
  /** Good driving earns more show, up to a limit. */
  more(secs: number): void { if (this.act === 0) this.due = Math.min(SHOW.bigMax, this.due + secs); }
  /** The last look begins: what still glows may bang, nothing new catches fire, and everything that was wrecked burns once more for the picture. */
  close(secs: number, at: V3): void { this.curtain = secs; this.trail.length = this.hearth.length = 0; if (!this.taking) { this.goal = null; this.wait = -1; } Object.assign(this.mid, at); }
  /** Something big has come down in the last look: it is looked at for a moment, a longer one when the picture is all about it. */
  landed(own = false): void { if (this.curtain) this.curtain = Math.max(this.curtain, this.s.over() ? 0.5 : own ? Math.min(SHOW.look, Math.max(0.5, RUN.end - this.real)) : SHOW.after); }
  /** Dear things still break while everybody looks: a moment longer, twice at most. */
  encore(): boolean { if (this.heat < 0.8 || this.extra >= 2 || this.real > RUN.latest + SHOW.curtain) return false; this.extra++; this.curtain = 0.3; return true; }
  private extra = 0; private mid: V3 = { x: 0, y: 0, z: 0 }; private flame = 0; private turn = 0;
  /** One wreck after the other flares up, several a second. */
  private flames(realDt: number): void { if ((this.flame -= realDt) > 0) return; this.flame = 0.04; const L = this.g.vehicles.list; for (let i = 0; i < L.length; i++) { const v = L[(this.turn = (this.turn + 1) % L.length)]; if (!v.wrecked || Math.hypot(v.pos.x - this.mid.x, v.pos.z - this.mid.z) > 42) continue; this.g.fx.burst('fire', { x: v.pos.x, y: v.pos.y + 0.5, z: v.pos.z }, { power: 1.4, count: 7, size: 1.8 }); return; } }
  /** Nothing is burning towards a bang any more. */
  get spent(): boolean { return this.act === 2 && !this.embers.length && !this.goal && this.wait < 0; }

  // ---------------------------------------------------------------- fire
  /** Fire jumps from a bang to the wrecks round it: now and then at first, always in act two. */
  spread(at: V3, radius: number): void {
    if (radius < 5 || this.curtain) return; const reach = radius + FIRE.jump, left = (this.act === 2 ? FIRE.most : FIRE.early) - this.bangs - this.embers.length; let n = 0;
    for (const v of this.g.vehicles.list) { if (n >= left) return; if (v.kind !== 'traffic' || !v.wrecked || v.def.id === 'tanker' || this.burnt.has(v.id)) continue; const d = Math.hypot(v.pos.x - at.x, v.pos.y - at.y, v.pos.z - at.z); if (d > reach || !this.g.rng.chance(this.act === 2 ? 0.92 : 0.3)) continue; this.light(v, 0.22 + d * 0.035 + this.g.rng.range(0, 0.45)); n++; }
  }
  private light(v: Vehicle, t: number): void { this.burnt.add(v.id); this.embers.push({ v, id: v.id, t }); this.g.fx.burst('fire', v.pos, { power: 1.2 }); }
  private burn(dt: number): void {
    this.rest -= dt; for (let i = this.embers.length - 1; i >= 0; i--) {
      const e = this.embers[i], v = e.v; if ((e.t -= dt) > 0 || this.rest > 0) continue; this.embers.splice(i, 1); if (this.g.vehicles.byId(e.id) !== v) continue; this.rest = FIRE.gap; this.bangs++; const big = v.def.half.z > 3, at = { x: v.pos.x, y: v.pos.y + 0.6, z: v.pos.z };
      this.banging = true; this.g.physics.explode(at, big ? FIRE.radius * 1.3 : FIRE.radius, big ? FIRE.power * 1.2 : FIRE.power, 0); this.g.props.smashInRadius(at, FIRE.radius * 0.8, 14, 0); /* 0: nobody's work (deeds.ts) */ this.banging = false;
    }
  }

  // ---------------------------------------------------------------- the star attraction
  /** The set piece the fire runs to, and the places on the way that still bang. */ private goal: { id: string; pos: V3 } | null = null; private trail: V3[] = []; private wait = -1; /** True while the show itself brings something down: nobody's own work, and nothing holds it back. */ staging = false;
  /** Places round the star attraction where it burns while the player can still get there. */ private hearth: V3[] = []; private licks = 0; private lickT = 0; /** True while a small bang there goes off: a warning, it costs nothing. */ licking = false; /** The player's part is over: the fire takes it. */ private taking = false;
  /** Is it burning round the star attraction? */ get near(): boolean { return this.hearth.length > 0; } /** The player's part is over and the fire is about to take it. */ get about(): boolean { return this.taking; }
  /** The player's part is over: after this many seconds (time for a fuse they lit) the star attraction goes, if it still stands. */
  take(secs: number): void { this.trail.length = this.hearth.length = 0; this.goal = this.s.star(); this.taking = !!this.goal; this.wait = this.goal ? secs : -1; }
  private fell(): void { const q = this.goal; this.goal = null; this.wait = -1; this.taking = false; this.hearth.length = 0; if (!q || this.s.star()?.id !== q.id) return; this.staging = true; this.g.setpieces.fire(q.id, 0); this.staging = false; }
  /** A ring of places round it where fire can be seen: not in the sea, not behind a wall. */
  private light_(at: V3): void {
    const g = this.g, o = { x: at.x, y: g.world.groundY(at.x, at.z) + 1.4, z: at.z }, d = { x: 0, y: 0, z: 0 }, W = (g.world as unknown as { horizon?: { waterAt(x: number, z: number): number | null } }).horizon; this.hearth.length = this.licks = 0;
    for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.283; d.x = Math.sin(a); d.z = Math.cos(a); const R = FIRE.ring + (i & 1 ? 1.6 : 0), h = g.physics.ray(o, d, R + 1, Layer.WORLD), r = h ? h.dist - 1 : R; if (r < 3.5) continue; const x = at.x + d.x * r, z = at.z + d.z * r, y = g.world.groundY(x, z), sea = W?.waterAt(x, z) ?? null; if ((sea !== null && y < sea + 0.1) || Math.abs(y - o.y) > 4) continue; this.hearth.push({ x, y: y + 0.4, z }); }
    if (!this.hearth.length) this.hearth.push({ x: at.x, y: o.y - 1, z: at.z });
  }
  /** One small bang after the other round the star attraction, where the player's wreck is not. */
  private lick(): void {
    const H = this.hearth, P = this.g.vehicles.player.pos; let p = H[0], best = -1; for (let i = 0; i < 3; i++) { const q = H[(this.licks * 5 + i * 4) % H.length], d = Math.min(14, Math.hypot(q.x - P.x, q.z - P.z)); if (d > best) { best = d; p = q; } } this.licks++; if (best < 5) return;
    this.licking = true; this.g.physics.explode({ x: p.x, y: p.y + 0.4, z: p.z }, 4.6, 7, 0); this.licking = false;
  }
  private run(dt: number): void {
    if (this.wait < 0) return; if ((this.wait -= dt) > 0 && (this.goal || this.real < FIRE.late)) return; const g = this.g; if (this.taking) { this.fell(); return; }
    if (!this.goal) { // from the nearest wreck straight to its feet
      const q = (this.goal = this.s.star()); if (!q) { this.wait = -1; return; } let a = g.vehicles.player.pos, best = 1e9; for (const v of g.vehicles.list) if (v.wrecked) { const d = Math.hypot(v.pos.x - q.pos.x, v.pos.z - q.pos.z); if (d < best) { best = d; a = v.pos; } } const x = q.pos.x - a.x, z = q.pos.z - a.z, l = Math.hypot(x, z) || 1, n = Math.max(0, Math.min(8, Math.floor((l - 12) / FIRE.stride))); for (let i = 0; i < n; i++) { const k = (6 + ((i + 0.5) * (l - 12)) / n) / l, X = a.x + x * k, Z = a.z + z * k; this.trail.push({ x: X, y: g.world.groundY(X, Z) + 0.8, z: Z }); }
    }
    const p = this.trail.shift(); if (p) { this.banging = true; g.physics.explode(p, FIRE.radius * 0.9, FIRE.power * 0.7, 0); g.props.smashInRadius(p, 4.5, 14, 0); this.banging = false; this.wait = FIRE.beat; return; }
    // it is there. Down it comes only when the player has nothing more to say; until then it burns round it
    const q = this.s.star(); if (q?.id !== this.goal!.id) { this.goal = null; this.hearth.length = 0; this.wait = q ? FIRE.fuse * 0.5 : -1; return; } /* the player was quicker: on to the next one */ if (this.s.over()) { this.fell(); return; }
    if (!this.near) { this.light_(q!.pos); this.s.reached(q!.id); } this.lick(); this.wait = FIRE.lick * g.rng.range(0.75, 1.25);
  }

  // ---------------------------------------------------------------- the big one
  private call(): void {
    this.act = 1; this.wait = FIRE.fuse; const f = this.s.feed; f.on = true; f.density *= 1.5; f.rush(); this.tries = 12; this.fetch();
  }
  /** Every road may be full of cars at this very moment: asked again ten times a second before the fire has to do without. */ private tries = 0; private pause = 0;
  private fetch(): void { const f = this.s.feed, v = f.encore('tanker') ?? f.encore('bus'); this.pause = 0.1; if (!v) { if (--this.tries <= 0) this.second(); return; } this.tries = 0; this.guest = { v, id: v.id, t: 5 }; this.g.events.emit('honk', { v }); this.s.say('encore', 7, 2.4); }
  /** Act two. With nobody left to bring it, the fire finds something by itself. */
  private second(): void { this.act = 2; const P = this.g.vehicles.player.pos; if (!this.guest || this.guest.v.def.id !== 'tanker') this.spread(P, 15); this.guest = null; }
  /** Every step of game time while the crash is on. */
  step(dt: number, since: number): void {
    this.burn(dt); this.run(dt); if (this.act === 0 && (since > this.due || this.real > SHOW.wait + (this.due - SHOW.big) * 1.4)) this.call(); else if (this.act === 1 && this.tries > 0 && (this.pause -= dt) <= 0) this.fetch(); const G = this.guest; if (!G) return; const v = G.v; if (this.g.vehicles.byId(G.id) !== v) { this.second(); return; } if (v.wrecked) { this.second(); return; }
    // it may miss every wreck there is: then its brakes let go where most of them lie
    let near = 0; for (const o of this.g.vehicles.list) if (o !== v && o.wrecked && Math.hypot(o.pos.x - v.pos.x, o.pos.z - v.pos.z) < 7 + v.def.half.z * 0.5) near++; const left = this.s.feed.left(v); if ((G.t -= dt) <= 0 || near >= 2 || (left < 6 && near) || left < -8) this.s.doom(v);
  }

  /** Every drawn frame: the more breaks, the slower, never slower than you can steer. The big bangs ask for more on top. */
  frame(realDt: number): void {
    this.real += realDt; this.heat *= Math.exp(-realDt / SHOW.cool); const g = this.g; if (this.near && (this.lickT -= realDt) <= 0) { this.lickT = 0.055; const p = this.hearth[(this.turn = (this.turn + 5) % 1000) % this.hearth.length]; g.fx.burst('fire', p, { power: 1.3, count: 6, size: 1.7 }); }
    if (this.s.director.mode === 'stand' && (this.s.director.falling || this.s.director.rolling) && !this.s.over()) g.fx.rush?.(1, 0.04); /* the last fall runs at full speed: nothing that goes off elsewhere holds it up */
    if (this.curtain) { this.flames(realDt); if (!this.s.director.falling && !this.s.director.rolling && !this.taking && g.time.scale > 0.58) g.fx.slowmo(0.55, 0.15, 0.4); return; } // what still falls is not held up if (this.heat < 0.12) return;
    // something big still falls when all else is over: nobody waits for it in slow motion
    const to = 1 - SHOW.slow * clamp(0.55 + this.heat * 0.45, 0, 1) * (this.real > RUN.longest && this.s.director.falling ? 0 : 1); if (g.time.scale > to + 0.03) g.fx.slowmo(to, 0.12, 0.55);
  }
}
