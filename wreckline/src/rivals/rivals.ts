/**
 * RIVALS: the system. Six drivers (drivers.ts) in real cars, steering through DriveInput only.
 *
 *   const rivals = createRivals(g);                 // register it before vehicles, like any system
 *   rivals.setRace(open);                           // open-city race (open.ts); the race rules feed it, every rival finds its own way
 *   rivals.setCourse(course, track?);               // a fixed course instead (tests, tuning)
 *   rivals.spawnGrid(['nana', 'dex'], track.grid(2));
 *   rivals.setArena(centre, radius);                // after spawnGrid in arena mode
 *   rivals.tier = 'hard';                           // 'easy' | 'normal' | 'hard', chosen by the player
 *
 *  - Without a course spawnGrid makes arena fighters (modes.view.mode 'arena') or roamers. In free roam two of them turn up by themselves
 *    (switch off with rivals.visitors = 0).
 *  - `list` is sorted by place. Places count the player. The race rules own raceLap and raceFinish; set `referee = true` to have them sent
 *    from here when nobody else does (tests, dev page).
 *  - `feed` holds the last lines that were spoken, for commentary. The same lines go out as toasts.
 *  - wetGrip is only read here. Whoever owns the weather sets it, for every car alike.
 */
import type { Game, IRivals, SpawnPoint } from '../core/contracts';
import type { ActorId, V3, Vehicle } from '../core/types';
import { clamp, headingOf, lerp } from '../core/math';
import { Track, type Course, type Where } from './course';
import { driverOf, levelAt, RIVAL_KEYS, TIERS, type Level, type Tier } from './drivers';
import { newWhere, Way, type Entry, type OpenRace } from './open';
import { SLOPPY, tasteOf } from './taste';
import type { Field, FieldMode, Hazard, Racer } from './field';
import { Rival } from './rival';
import { Voices, type FeedItem } from './voice';

export interface Rivals extends IRivals {
  readonly list: readonly Rival[]; tier: Tier; /** How many turn up by themselves in free roam. */ visitors: number; referee: boolean; readonly feed: readonly FeedItem[]; readonly track: Track | null; readonly mode: FieldMode;
  /** Wreckage on the road, reported by the race rules. */ readonly debris: Hazard[];
  readonly open: OpenRace | null; setRace(o: OpenRace | null): void; pace: number | null; /** How much they look at the player, 0..1: see BAND. */ band: number; /** Duels: seconds the rival wants to be in front, - = behind. */ aim: number; /** The duel for their car: how they drive has nothing to do with where the player is. */ honest: boolean;
  setCourse(c: Course | null, track?: Track): void; setArena(centre: V3, radius: number, walled?: boolean): void;
  readonly arena: { readonly x: number; readonly z: number; readonly r: number; readonly streets: boolean; /** The player has had nobody to fight for a while: come and find them. Set by the arena rules. */ readonly lure: boolean };
  /** Seconds between two cars at the same spot on the course; + = b is behind a. */ gap(a: ActorId, b: ActorId): number;
  /** JS time of the last step, ms. */ readonly ms: number;
}
/** Seconds a wrecked rival is out. The player waits the same (modes/respawn.ts). */
const DOWN = 3, THINK = 5, ROLL = 21, START_BOOST = 0.5, MARK = 10;
/** Seconds behind the best of them that the first, second, third .. on the grid means to come home: a field strung out over some seconds, with somebody everywhere. */
const PLAN = [0, 0.7, 1.6, 3.2, 5.5, 8, 10, 12], /** And the last ones are a little less good: a race that went wrong is not always the last place. */ TAIL = [0, 0, 0, 0.15, 0.35, 0.5, 0.6, 0.6];
/** In the last third the front of the field closes up and fights for the line. Whoever meant to be last stays there: a race that went wrong for you still has somebody to beat. */ const closing = (r: Rival): number => r.later * (r.later < 4 ? 1 - 0.7 * r.late : 1);
/** Who has fallen behind that tries harder, who has got away on a short cut takes fewer risks: steps of Rivals.pace, one for each second. */ const GEARS = [-0.4, -0.27, -0.13, 0, 0.22, 0.44, 0.66, 0.88], PLAIN = 3;
/**
 * CLOSE RACES. Far behind the middle of them the player is not raced against: they chat, take the corners wide and are in no hurry. Far in front they stop playing and drive. Whole levels of driving (levelAt), nothing else: the cars, the nitro and
 * the road are the same as ever, nobody brakes on a straight and nobody gets a metre for nothing. `band` says how much: all of it in the first three races of somebody new, half of it later, nothing in the last events, and never in a duel.
 * In the last 20 seconds everybody drives as well as they came: what is in the bank then is the player's own.
 */
export const BAND = { /** Seconds behind the middle, and in front of the first of them, from which on it counts, and so many more until all of it. */ behind: 5.5, ahead: 4.5, more: 5, /** Levels. */ ease: 1.3, push: 2, /** Levels a second, coming and going: whoever has caught up is not to fly past. */ rate: 0.35, off: 1.2, /** Seconds before the player's flag, and after the start. */ end: 20, start: 6 } as const;
/**
 * A DUEL is driven with an eye on the other one. All the levels a driver has in them, from taking it easy to everything the car can do (levelAt never goes beyond that), in steps of STEP;
 * the duellist picks one ten times a second by the seconds between the two cars. Ahead they show off, behind they take risks, and what it takes tonight they learn on the way.
 */
const LADDER = Array.from({ length: 29 }, (_, i) => levelAt(-1.8 + i * 0.15)), STEP = 0.15, /** Seconds of gap for one whole level. */ REACT = 0.9, /** The least they do before the last third, below what they came with. */ LAZY = 1.4;

export const createRivals = (g: Game): Rivals => new RivalSystem(g);

class You implements Racer { at!: Where; finished = false; fresh = 0; place = 1; readonly rival = null; constructor(private g: Game) {} get v(): Vehicle { return this.g.vehicles.player; } }

class RivalSystem implements Rivals, Field {
  readonly id = 'rivals'; readonly list: Rival[] = []; tier_: Tier = 'normal'; visitors = 3; referee = false; ms = 0;
  open: OpenRace | null = null; private planned = false; private spin = 0; track: Track | null = null; mode: FieldMode = 'roam'; readonly racers: Racer[] = []; readonly voices: Voices; readonly hazards: Hazard[] = []; readonly debris: Hazard[] = []; clock = 0; truce = 3.5; running = false; waiting = false;
  readonly arena = { x: 0, z: 0, r: 60, walled: false, streets: false, lure: false }; readonly ray = { o: { x: 0, y: 0, z: 0 }, d: { x: 0, y: 0, z: -1 } };
  private you: You; private frame = 0; private byV = new Map<Vehicle, Racer>(); private yours: Vehicle | null = null; private marks = new Map<ActorId, Float32Array>(); private spoke = false; private roamT = 5; private tmp: V3 = { x: 0, y: 0, z: 0 }; private own = false; private lastYou = 0; private wreckAt = new Map<Rival, number>(); private hopeT = new Map<Rival, number>();

  constructor(readonly g: Game) {
    this.voices = new Voices(g); this.you = new You(g); const e = g.events;
    e.on('impact', (x) => { if (x.b) this.contact(x.a, x.b, x.force, x.speed); });
    e.on('wreck', (x) => this.wreck(x.victim, x.by));
    e.on('land', (x) => { const r = this.byV.get(x.v)?.rival; if (r && x.airTime > 0.6) r.landed(x.clean); });
    e.on('driftEnd', (x) => { const r = this.byV.get(x.v)?.rival; if (r) r.earn(60 * x.time); });
    e.on('setPieceFired', (x) => { this.hazards.push({ x: x.pos.x, z: x.pos.z, r: 9, t: 5 }); if (this.hazards.length > 4) this.hazards.shift(); if (this.track && this.track.course.routeBreaker?.setPiece === x.id) this.track.breakRoute(); });
    e.on('setPieceLanded', (x) => { for (const h of this.hazards) if (Math.hypot(h.x - x.pos.x, h.z - x.pos.z) < 40) h.t = Math.min(h.t, 1.2); });
    e.on('playerReset', () => { this.you.fresh = 2; });
  }
  get tier(): Tier { return this.tier_; } set tier(t: Tier) { this.tier_ = t; }
  get feed(): readonly FeedItem[] { return this.voices.feed; }
  get level(): Level { return TIERS[this.tier_]; }
  /** Races: how well the best of them drives, 0 = easy .. 2 = hard and a little more. Null = everybody drives like `tier`. Read when the grid is laid, and it stays what it is until the flag. */ pace: number | null = null; /** For the player's sake: see BAND. */ band = 0; /** Levels on top for everybody, right now. */ lean = 0; private chatted = false;

  // ------------------------------------------------------------------ setting up
  setRace(o: OpenRace | null): void { this.open = o; if (o) this.track = null; }
  get mayPlan(): boolean { return !this.planned; }
  setCourse(c: Course | null, track?: Track): void { this.open = null; this.track = c ? track ?? new Track(c) : null; this.track?.prepare(); }
  setArena(c: V3, radius: number, walled = true): void { this.arena.x = c.x; this.arena.z = c.z; this.arena.r = radius; this.arena.walled = walled; this.arena.lure = false; this.streets(c.y); }
  private streets(y: number): void { const n = this.g.world?.nearestLane?.({ x: this.arena.x, y, z: this.arena.z }, 25); this.arena.streets = !!n; }

  spawnGrid(keys: string[], grid: SpawnPoint[]): void {
    this.drop(); const g = this.g, T = this.track, O = this.open; this.mode = T || O ? 'race' : g.modes?.view?.mode === 'arena' ? 'arena' : 'roam'; this.clock = 0; this.frame = 0; this.spoke = false; this.voices.reset(); this.hazards.length = 0; this.stall.clear(); this.marks.clear(); this.own = false; this.learned = this.lean = 0; this.chatted = false;
    if (this.mode === 'arena') { let x = 0, z = 0, n = 0; for (const s of grid) { x += s.pos.x; z += s.pos.z; n++; } this.arena.x = x / (n || 1); this.arena.z = z / (n || 1); this.arena.r = 60; this.streets(grid[0]?.pos.y ?? 0); }
    for (let i = 0; i < keys.length && i < 8 && i < grid.length; i++) this.enter(keys[i], grid[i], 0, i);
    this.you.finished = false; this.you.fresh = 0; if (T) { this.you.at = T.start(this.you.v.pos); this.behindLine(this.you.at); this.lay(1); for (const r of this.list) this.lay(r.id); }
    if (O) { this.you.at = newWhere(null as never); this.lastYou = 0; }
    this.count(); this.order();
  }
  private enter(key: string, at: SpawnPoint, speed: number, i: number): Rival {
    const g = this.g, d = driverOf(key), id = this.freshId(), r = new Rival(this, d, id, i), T = this.track, car = this.carFor(d.car), v = g.vehicles.spawn(car, 'rival', at.pos, at.heading, { id, paint: d.paint, paint2: d.paint2, glow: d.glow, speed });
    const O = this.open; v.boost = START_BOOST * v.boostMax; if (T) { r.at = T.start(v.pos); this.behindLine(r.at); } if (O && this.pace !== null) { const p = this.pace; r.base = p - (TAIL[i] ?? 0.6); r.leaned = 0; r.gears = GEARS.map((q) => levelAt(r.base + q)); r.mine = r.gears[PLAIN]; r.effort = 0; r.later = PLAN[i] ?? 10; } r.begin(v); if (T) { r.take(T.strip(-1)); r.pilot.shift = clamp(r.at.side - r.at.strip.read(r.pilot.line.side, r.at.s), -14, 14); } if (O) { const N = O.nav, e = O.entries.get(id) ?? O.enter(id, v.pos), seed = Math.floor(g.rng.range(0, 1000)); r.way = new Way(O, e, tasteOf(d.key, seed, g, (x, y, z) => { const q = N.snap({ x, y, z }, undefined, 9, true); return q ? N.edges[q.edge].seg : -1; }), false, SLOPPY[d.key]); if (r.way.begin(v)) r.onto(r.way); }
    this.list.push(r); this.byV.set(v, r); return r;
  }
  private lastId = 1;
  /** 2 to 57, going round: an id is not used again for another driver until long after everybody has forgotten the first one. */
  private freshId(): ActorId { for (let k = 0; k < 56; k++) { this.lastId = this.lastId >= 57 ? 2 : this.lastId + 1; if (!this.g.vehicles.byId(this.lastId)) return this.lastId; } return 58; }
  /** The driver's own car, or the starter while its model does not exist yet. */
  private carFor(id: string): string { const A = this.g.assets, D = this.g.vehicles.defs; return D[id] && (!A?.has || A.has(id)) ? id : D.rivet ? 'rivet' : Object.keys(D)[0]; }
  /** Cars on the grid have not started their first lap, even when the grid is drawn a little past the line. */
  private behindLine(w: Where): void { const T = this.track!; if (T.course.closed && w.total > 0 && w.total < 60) return; if (w.total > T.len / 2) T.jump(w, w.total - T.len); }
  private lay(id: ActorId): void { const T = this.track!; this.marks.set(id, new Float32Array(Math.ceil(T.distance / MARK) + 3).fill(-1)); }
  private count(): void { this.racers.length = 0; this.racers.push(this.you); for (const r of this.list) this.racers.push(r); }
  private drop(): void { this.debris.length = 0; for (const r of this.list) { if (this.g.vehicles.byId(r.id) === r.vehicle) this.g.vehicles.despawn(r.vehicle); this.byV.delete(r.vehicle); } this.list.length = 0; this.byV.clear(); this.yours = null; this.wreckAt.clear(); this.hopeT.clear(); this.count(); }
  clear(): void { this.drop(); this.track = null; this.open = null; this.mode = 'roam'; this.running = false; this.roamT = 5; this.hazards.length = 0; }
  reset(): void { this.clear(); this.voices.reset(); this.clock = 0; }

  // ------------------------------------------------------------------ what drivers ask about
  racerOf(v: Vehicle | undefined): Racer | null { if (!v) return null; if (v.kind === 'player') return this.you; return this.byV.get(v) ?? null; }
  hunters(o: Vehicle, not: Rival): number { let n = 0; for (const r of this.list) if (r !== not && ((r.fight.on && r.fight.target === o) || (this.mode === 'arena' && r.bowl.target === o && r.bowl.plan === 'hunt'))) n++; return n; }
  worth(c: Racer): number { if (c.rival) return c.rival.pot * c.rival.mult; const k = this.g.score?.chain; return k?.active ? k.pot * k.mult : 0; }
  near(v: Vehicle): number { const p = this.g.vehicles.player.pos; return Math.hypot(v.pos.x - p.x, v.pos.z - p.z); }
  byId(id: ActorId): Vehicle | undefined { return this.g.vehicles.byId(id); }

  // ------------------------------------------------------------------ hits
  private contact(a: Vehicle, b: Vehicle, force: number, speed: number): void {
    const A = this.racerOf(a), B = this.racerOf(b); if (!A && !B) return; const ra = A?.rival ?? null, rb = B?.rival ?? null;
    if (ra && !B) { if (force > 0.35) ra.earn(120 * force); return; } if (rb && !A) return; if (!A || !B) return;
    const aMeant = !!ra?.fight.on && ra.fight.target === b, bMeant = !!rb?.fight.on && rb.fight.target === a;
    if (aMeant) ra!.fight.touched(force, false); if (bMeant) rb!.fight.touched(force, false); if (this.mode === 'arena') { ra?.bowl.touched(b, force, b.wrecked); rb?.bowl.touched(a, force, a.wrecked); } if (force < 0.12 || speed < 2) return;
    // whose fault was it? The one who meant it, otherwise the one who ran into the other
    const guilty = aMeant ? A : bMeant ? B : A, hurt = guilty === A ? B : A; if (guilty.rival) guilty.rival.earn(200 * force);
    if (hurt.rival) hurt.rival.hit(guilty, force, false); else if (guilty.rival && force > 0.3 && !aMeant && !bMeant) guilty.rival.speak('hitYou');
  }
  private wreck(v: Vehicle, by: ActorId): void {
    const c = this.racerOf(v), k = this.g.vehicles.byId(by), K = k ? this.racerOf(k) : null; if (!c && !K) return;
    if (K?.rival && v !== K.v) { K.rival.earn(c ? 1500 : 350); if (c) { K.rival.stats.wrecks++; if (K.rival.fight.target === v) K.rival.fight.touched(3, true); else if (v.kind === 'player') K.rival.speak('revenge'); if (K.rival.d.boost === 'hunt') { K.rival.score += Math.round(this.worth(c) * 0.5); } } }
    const r = c?.rival; if (!r) return; r.stats.wrecked++; r.down = 0; this.wreckAt.set(r, r.at?.total ?? 0); if (K && K !== c) r.hit(K, 2, true); r.pot = 0; r.mult = 1; r.fight.stop(3);
    // out pops the padded ball, complaining
    this.voices.say(r.d, 'wrecked', this.near(v), `${r.name} ejected`, by === 1 ? 'good' : 'info'); this.tmp.x = v.pos.x; this.tmp.y = v.pos.y + 1.8; this.tmp.z = v.pos.z; this.g.fx?.burst?.('confetti', this.tmp, { color: r.color, count: 10, power: 0.7 });
  }

  // ------------------------------------------------------------------ every step
  fixedUpdate(dt: number): void {
    const t0 = performance.now(), g = this.g, ph = g.modes?.view?.phase as string | undefined; if (!this.list.length) { this.roamers(dt); this.ms = performance.now() - t0; return; }
    this.waiting = ph === 'intro' || ph === 'countdown'; this.running = !this.waiting && (g.playing || ph === 'outro'); if (this.running) this.clock += dt; this.frame++; this.voices.tick(dt); for (const h of this.hazards) if (h.t > 0) h.t -= dt;
    const Y = this.you, T = this.track, O = this.open; this.planned = false; if (O) this.watch(O); if (Y.fresh > 0) Y.fresh -= dt; if (Y.v !== this.yours) { if (this.yours) this.byV.delete(this.yours); this.yours = Y.v; this.byV.set(Y.v, Y); }
    if (T && Y.at) this.follow(Y.at, Y.v.pos, dt, Y, 1);
    if (this.running && !this.spoke && this.clock > 0.8) { this.spoke = true; if (!this.own) this.voices.say(g.rng.pick(this.list).d, 'start', 0); }
    const L = this.list.length, first = L ? (this.spin = (this.spin + 1) % L) : 0; // take turns: whoever comes first may plan a new way in this step
    for (let i = 0; i < L; i++) {
      const r = this.list[(first + i) % L], v = r.vehicle, was = r.way?.plans ?? 0, strip = r.way?.strip; if (T && r.at) this.follow(r.at, v.pos, dt, r, r.id); r.progress = T ? r.at.total : O && r.way ? r.way.entry.total : r.score; r.grudge = r.book.heat(1); r.bankTick(dt);
      if (this.wreckAt.has(r)) { if (!v.wrecked) { this.wreckAt.delete(r); r.fresh = Math.max(r.fresh, 1.5); r.calm(); r.pilot.reset(); if (r.at && T) r.take(T.strip(-1)); } else if (this.running && (r.down += dt) >= DOWN) this.back(r, true); }
      else if (this.running && this.rolled(r, dt)) this.back(r, false);
      r.step(dt, (this.frame + r.seat) % THINK === 0); if (r.way && (r.way.plans !== was || r.way.strip !== strip)) this.planned = true;
    }
    if (this.frame % 6 === 0) { this.order(); if (O && this.running) { this.stalled(O); this.together(O); } if (this.own) this.keepClose(dt * 6); } this.ms = performance.now() - t0;
  }
  /**
   * The rivals race each other: they mean to come home as a field, a second or so apart, and not one by one. Whoever is further behind the second best of them
   * than planned tries harder, up to what the driver and the car can give; one who has got away from all the others drives a little more carefully. On top of that comes
   * what the player is worth to all of them alike (BAND).
   */
  private together(O: OpenRace): void {
    if (O.def.id.startsWith('duel-') && this.list.length === 1) { this.duel(O, this.list[0]); return; } const V = 38; let a = -1e9, b = -1e9; for (const r of this.list) if (r.way) { const t = r.way.entry.total / V + closing(r); if (t > a) { b = a; a = t; } else if (t > b) b = t; } if (b < 0) return; this.sway(O, V); const lean = Math.round(this.lean * 5) / 5;
    for (const r of this.list) { if (!r.gears || !r.way || r.way.entry.finished) continue; const late = b - r.way.entry.total / V - closing(r), k = clamp(Math.round(late), -PLAIN, GEARS.length - 1 - PLAIN); const news = k !== r.effort && Math.abs(late - r.effort) > 0.7; if (news) r.effort = k; if (news || lean !== r.leaned) { r.leaned = lean; r.mine = lean ? this.leant(r, lean) : r.gears[PLAIN + r.effort]; } }
  }
  /** Pushing is better driving in everything. Taking it easy is the straights and the turbo: whoever crept round the corners as well would stand in the way. */
  private leant(r: Rival, lean: number): Level { const own = r.gears![PLAIN + r.effort], L = levelAt(r.base + GEARS[PLAIN + r.effort] + lean); return lean > 0 ? L : { ...L, corner: own.corner * 0.96, brake: own.brake * 0.96, slip: own.slip, react: own.react, pace: Math.max(0.68, own.pace + lean * 0.11) }; }
  /** How much easier or harder they take it, by the seconds between the player and them. Ten times a second. */
  private sway(O: OpenRace, V: number): void {
    const me = O.entries.get(this.you.v.id), T = this.list.map((r) => r.way?.entry.total ?? -1e9).sort((a, b) => b - a); let to = 0;
    if (me && !me.finished && this.band > 0 && this.clock > BAND.start && (O.length - me.total) / V > BAND.end) { const behind = (T[T.length >> 1] - me.total) / V, ahead = (me.total - T[0]) / V, share = (s: number): number => clamp(s / BAND.more, 0, 1); to = this.band * (behind > BAND.behind ? -BAND.ease * share(behind - BAND.behind) : ahead > BAND.ahead ? BAND.push * share(ahead - BAND.ahead) : 0); }
    const most = (Math.abs(to) < Math.abs(this.lean) ? BAND.off : BAND.rate) / 10; this.lean += clamp(to - this.lean, -most, most); if (this.lean < -0.45 && !this.chatted) { const r = this.list.find((q) => q.place === 1) ?? this.list[0]; this.chatted = this.voices.say(r.d, 'chat', 0); }
  }
  /** What the duel has taught them so far, in levels. */ private learned = 0;
  /** One against one. No help from outside: the same car, the same boost, no metre for nothing. Only how much of it all the driver uses, and when. */
  private duel(O: OpenRace, r: Rival): void {
    const me = O.entries.get(this.you.v.id), e = r.way?.entry; if (!me || !e || e.finished || this.pace === null) return; const V = 45, late = r.late, behind = (me.total - e.total) / V, off = behind + this.aim;
    if (this.clock > 4) this.learned = clamp(this.learned + clamp(off, -3, 3) * 0.006, -1.2, 2.2); const base = this.pace + this.learned; let x = base + off / REACT; x = Math.max(x, late > 0.25 ? base - 0.5 : this.pace - LAZY); /* nobody plays about with the flag in sight */ if (this.honest) x = this.pace; /* as well as they came, from the lights to the flag */
    const i = Math.round(clamp((x + 1.8) / STEP, 0, LADDER.length - 1)); r.mine = LADDER[i]; r.lead = -behind; r.pilot.ease = !this.honest && r.lead > (late < 0.6 ? 1.5 : 4) ? clamp((r.lead - 1.5) * 0.12, 0, 0.72) : 0; /* far in front they lift and look round */
  }
  /** Seconds they would like to be in front, at the flag. Set from the rung of the ladder. */ aim = 0; honest = false;
  /** Ten times a second: whoever has not won 15 m of road in ten seconds, or has been under or beside every road for four, is not coming back alone (below a pier it looks as if it were on it). */
  private stall = new Map<number, { best: number; t: number; under: number }>();
  private stalled(O: OpenRace): void {
    for (const r of this.list) {
      const e = O.entries.get(r.vehicle.id); if (!e) continue; let s = this.stall.get(r.id); if (!s) this.stall.set(r.id, (s = { best: e.total, t: 0, under: 0 })); if (e.finished || r.vehicle.wrecked || this.clock < 4) { s.t = s.under = 0; s.best = e.total; continue; }
      if (e.total > s.best + 15 || e.total < s.best - 400) { s.best = e.total; s.t = 0; } else s.t += 0.1; s.under = e.firm === 0 && r.vehicle.grounded > 1 ? s.under + 0.1 : 0; if (s.t < 10 && s.under < 4) continue; r.stats.stuck++; s.t = s.under = 0; s.best = e.total; this.back(r, false);
    }
  }
  /** Reads what the race rules have booked: totals, laps, who is home. As a referee (tests) it books that itself. */
  private watch(O: OpenRace): void {
    const Y = this.you, me = O.entries.get(Y.v.id); if (this.referee && this.running) for (const c of this.racers) { const e = O.entries.get(c.v.id); if (e && !e.finished) { O.follow(e, c.v.pos); if (e.finished) e.time = this.clock; } }
    if (me && Y.at) { Y.at.total = me.total; Y.at.best = me.best; Y.finished = me.finished; } for (const r of this.list) { const e = r.way?.entry; if (!e) continue; if (e.lap > r.round && !e.finished) { r.round = e.lap; if (this.referee) this.g.events.emit('raceLap', { v: r.vehicle, lap: e.lap }); this.lapTime(r); } r.lap = r.round; if (e.finished && !r.finishT) this.home(r); }
  }
  private entry(c: Racer): Entry | undefined { return this.open?.entries.get(c.v.id); }
  private follow(w: Where, pos: V3, dt: number, c: Racer, id: ActorId): void {
    const T = this.track!, was = w.best; T.follow(w, pos, dt); if (w.best > was) { const m = this.marks.get(id); if (m) for (let i = Math.max(0, Math.ceil(was / MARK)); i * MARK <= w.best && i < m.length; i++) if (m[i] < 0) m[i] = this.clock; }
    if (c.rival) { const lap = clamp(Math.floor(w.total / T.len) + 1, 1, T.course.laps); if (lap > c.rival.round) { c.rival.round = lap; if (this.referee) this.g.events.emit('raceLap', { v: c.v, lap }); this.lapTime(c.rival); } c.rival.lap = c.rival.round; }
    if (w.total >= T.distance && this.running && !(c.rival ? c.rival.finishT : c.finished)) this.home(c); // the race rules may have waved the flag already
  }
  private lapTime(r: Rival): void { const l = r.stats.laps; let used = 0; for (const x of l) used += x; l.push(this.clock - used); }
  private home(c: Racer): void {
    c.finished = true; let place = 1; for (const q of this.racers) if (q !== c && (q.rival ? q.rival.finishT > 0 : q.finished)) place++; if (c.rival) { const r = c.rival; this.lapTime(r); r.finishT = Math.max(this.clock, 0.01); r.place = place; r.fight.stop(99); if (place === 1) this.voices.say(r.d, 'win', 0); else if (place === this.racers.length || this.near(r.vehicle) < 60) r.speak('lose'); }
    if (this.referee) this.g.events.emit('raceFinish', { v: c.v, place });
  }

  // ------------------------------------------------------------------ places
  private order(): void {
    const L = this.list, T = this.track, O = this.open; if (O) {
      L.sort((a, b) => { const x = this.entry(a), y = this.entry(b); return !x || !y ? 0 : O.ahead(x, y) ? -1 : O.ahead(y, x) ? 1 : 0; }); const me = O.entries.get(this.you.v.id); let yp = 1; for (let i = 0; i < L.length; i++) { const e = this.entry(L[i]), front = !me || (!!e && O.ahead(e, me)); if (front && me) yp++; if (this.referee) L[i].place = i + 1 + (front ? 0 : 1); } // in the game src/modes/race.ts says who is where, and nobody else
      if (me && !me.finished) { if (this.clock > 5 && this.lastYou && yp > this.lastYou) { for (const r of L) if (r.place === yp - 1 && this.near(r.vehicle) < 40) r.speak('pass'); } this.lastYou = yp; if (this.referee) this.you.place = yp; }
    } else if (T) {
      const ahead = (a: Racer, b: Racer) => (a.finished !== b.finished ? a.finished : a.finished && a.rival && b.rival ? a.rival.finishT < b.rival.finishT : !a.finished && a.at.total > b.at.total);
      for (let i = 1; i < L.length; i++) { const r = L[i]; let k = i - 1; while (k >= 0 && ahead(r, L[k])) { L[k + 1] = L[k]; k--; } L[k + 1] = r; }
      const you = this.you, yt = you.at ? you.at.total : -1e9; let yp = 1; for (let i = 0; i < L.length; i++) { const r = L[i], infront = you.finished ? r.finished && r.place < you.place : r.finished || r.at.total > yt; if (infront) yp++; if (!r.finished) r.place = i + 1 + (infront ? 0 : 1); }
      if (!you.finished) { if (this.clock > 5 && this.lastYou && yp > this.lastYou) { let who: Rival | null = null; for (const r of L) if (r.place === yp - 1) who = r; if (who && this.near(who.vehicle) < 40) who.speak('pass'); } this.lastYou = yp; you.place = yp; }
    } else if (this.g.modes?.view?.mode !== 'arena') L.sort((a, b) => b.score - a.score).forEach((r, i) => { r.place = i + 1; });
    else L.sort((a, b) => a.place - b.place);
  }
  gap(a: ActorId, b: ActorId): number {
    const A = this.marks.get(a), B = this.marks.get(b); if (!A || !B) return 0; const back = Math.min(this.dist(a), this.dist(b)), i = Math.floor(Math.max(0, back) / MARK); return A[i] >= 0 && B[i] >= 0 ? B[i] - A[i] : 0;
  }
  private dist(id: ActorId): number { return id === 1 ? this.you.at?.best ?? 0 : this.list.find((r) => r.id === id)?.at?.best ?? 0; }

  // ------------------------------------------------------------------ coming back
  private rolled(r: Rival, dt: number): boolean {
    const v = r.vehicle, bad = (v.up.y < 0.3 && v.speed < 8 && v.airTime < 0.2) || v.pos.y < -25; const t = bad ? (this.hopeT.get(r) ?? 0) + dt : 0; if (bad || this.hopeT.has(r)) { if (bad) this.hopeT.set(r, t); else this.hopeT.delete(r); } return t > 1.2;
  }
  hopeless(r: Rival): void { r.stats.stuck++; const far = this.near(r.vehicle); if (far < 90 && this.seen(r.vehicle.pos) && r.pilot.tries < 7 && (r.at?.offT ?? 0) < 9 && (r.way?.lost ?? 0) < 9) return; this.back(r, false); }
  /** Could the player be looking at this spot? */
  private seen(p: V3): boolean {
    const c = this.g.gfx?.camera, me = this.g.vehicles.player, ox = c ? c.position.x : me.pos.x - me.fwd.x * 7, oy = c ? c.position.y : me.pos.y + 3, oz = c ? c.position.z : me.pos.z - me.fwd.z * 7, dx = p.x - ox, dy = p.y + 1 - oy, dz = p.z - oz, l = Math.hypot(dx, dy, dz); if (l > 260) return false;
    let fx = me.fwd.x, fz = me.fwd.z; if (c) { const e = c.matrixWorld.elements; fx = -e[8]; fz = -e[10]; } const fl = Math.hypot(fx, fz) || 1; if ((dx * fx + dz * fz) / (fl * (l || 1)) < 0.35) return l < 14; const R = this.ray; R.o.x = ox; R.o.y = oy; R.o.z = oz; R.d.x = dx / l; R.d.y = dy / l; R.d.z = dz / l; const h = this.g.physics.ray(R.o, R.d, l - 1.5, 1); return !h;
  }
  private clearAt(p: V3, me: Vehicle, room: number): boolean { for (const o of this.g.vehicles.list) if (o !== me) { const d = Math.hypot(o.pos.x - p.x, o.pos.z - p.z); if (d < room || (o.kind === 'player' && d < 22)) return false; } return true; }
  /** Rolling again at the speed the player gets, some way behind where it went wrong, and not in front of the camera. */
  private back(r: Rival, wrecked: boolean): void {
    const T = this.track, v = r.vehicle, g = this.g, p = this.tmp; this.hopeT.delete(r); let heading = 0, ok = false;
    const W = this.open && r.way?.strip ? r.way : null;
    if (W) { // back along its own way
      const S = W.strip!, from = W.at!.s - (wrecked ? 14 : 6); let s = from; for (let pass = 0; pass < 2 && !ok; pass++) for (let k = 0; k < 9 && !ok; k++) { s = Math.max(2, from - k * 12); const half = S.read(S.half, s) - 2.4; for (const side of [0, half * 0.55, -half * 0.55]) { S.place(s, side, p); if (this.clearAt(p, v, 9) && (pass === 1 || !this.seen(p))) { heading = S.heading(s); ok = true; break; } } }
      if (!ok) { if (r.down < DOWN + 3) return; S.place(s, 0, p); heading = S.heading(s); }
    } else if (T && r.at) {
      const from = Math.min(this.wreckAt.get(r) ?? r.at.total, r.at.total) - (wrecked ? 14 : 6), S = T.strip(-1); let total = from;
      for (let pass = 0; pass < 2 && !ok; pass++) for (let k = 0; k < 12 && !ok; k++) { total = from - k * 13; if (!T.course.closed && total < 4) total = 4; const d = T.course.closed ? ((total % T.len) + T.len) % T.len : clamp(total, 0, T.len), s = S.fromMain(d), half = S.read(S.half, s) - 2.4; for (const side of [0, half * 0.55, -half * 0.55]) { S.place(s, side, p); if (this.clearAt(p, v, 9) && (pass === 1 || !this.seen(p))) { heading = S.heading(s); ok = true; break; } } }
      if (!ok) { if (r.down < DOWN + 3) return; const s = S.fromMain(((total % T.len) + T.len) % T.len); S.place(s, 0, p); heading = S.heading(s); } T.jump(r.at, total);
    } else if (this.mode === 'arena') { // the emptiest place along the edge, facing the middle
      let room = -1, bx = 0, bz = 0; const A = this.arena, rad = A.r * 0.78; for (let k = 0; k < 10; k++) { const a = (k / 10) * Math.PI * 2 + r.seat, x = A.x + Math.cos(a) * rad, z = A.z + Math.sin(a) * rad; let d = 60; for (const o of g.vehicles.list) if (o !== v) d = Math.min(d, Math.hypot(o.pos.x - x, o.pos.z - z)); if (d > room) { room = d; bx = x; bz = z; } }
      p.x = bx; p.z = bz; p.y = g.world.groundY(bx, bz); if (A.streets) { const s = g.world.resetPoint(p, headingOf(A.x - bx, A.z - bz)); p.x = s.pos.x; p.y = s.pos.y; p.z = s.pos.z; } heading = headingOf(A.x - p.x, A.z - p.z);
    } else { const s = g.world.resetPoint(v.pos, headingOf(v.fwd.x, v.fwd.z)); p.x = s.pos.x; p.y = s.pos.y; p.z = s.pos.z; heading = s.heading; if (!this.clearAt(p, v, 6) && r.down < DOWN + 3) { r.down += 0.02; return; } }
    const y = g.world.groundY(p.x, p.z); if (Number.isFinite(y) && Math.abs(y - p.y) < 6) p.y = y; p.y += 0.05; r.stats.resets++; const boost = v.boost; g.vehicles.place(v, p, heading, ROLL, true); v.boost = Math.max(boost, 0.3 * v.boostMax);
    this.wreckAt.delete(r); r.down = 0; r.fresh = 2.2; r.calm(); r.pilot.reset(); if (T) r.take(T.strip(-1)); if (W) { W.lost = 0; W.plan(v, 'back'); r.onto(W); } r.bowl.reset(); r.cruise.stray(); if (wrecked) r.speak('back');
  }

  // ------------------------------------------------------------------ free roam: they live here too
  private roamers(dt: number): void {
    const g = this.g, m = g.modes?.view; if (!this.visitors || !g.playing || !m || m.mode !== 'roam' || m.timeLeft !== null || m.phase !== 'play') { this.roamT = 4; return; } if ((this.roamT -= dt) > 0) return; this.roamT = 1;
    const keys = RIVAL_KEYS.slice(); this.mode = 'roam'; this.clock = 0; this.voices.reset(); this.own = true; for (let i = 0; i < this.visitors; i++) { const s = this.somewhere(); if (!s) continue; const k = keys.splice(g.rng.int(0, keys.length - 1), 1)[0]; this.enter(k, s, 18, this.list.length); } this.count();
  }
  /** A lane 110 to 220 m from the player that the camera cannot see. */
  private somewhere(): SpawnPoint | null {
    const g = this.g, P = g.vehicles.player, w = g.world; for (let k = 0; k < 14; k++) { const a = g.rng.range(0, Math.PI * 2), d = g.rng.range(110, 220), s = w.resetPoint({ x: P.pos.x + Math.cos(a) * d, y: P.pos.y, z: P.pos.z + Math.sin(a) * d }), far = Math.hypot(s.pos.x - P.pos.x, s.pos.z - P.pos.z); if (far > 90 && far < 260 && this.clearAt(s.pos, P, 12) && !this.seen(s.pos)) return s; } return null;
  }
  /** Roamers that the player left behind turn up round another corner. */
  private keepClose(_dt: number): void {
    const g = this.g; for (const r of this.list) { if (r.cruise.to || r.vehicle.wrecked || this.near(r.vehicle) < 340 || this.seen(r.vehicle.pos)) continue; const s = this.somewhere(); if (!s) continue; g.vehicles.place(r.vehicle, s.pos, s.heading, 18, true); r.calm(); r.pilot.reset(); r.cruise.stray(); break; }
  }
}
