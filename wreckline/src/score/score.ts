/**
 * SCORING: turns what happens in the world into the chain, the banked total, boost and mayhem.
 *
 *   const score = createScore(g);   // register after vehicles, so poses are fresh in postPhysics
 *
 * It listens to impact, smash, wreck, explosion, shot, houseDown, setPieceFired/Landed, scrape, driftEnd, land, playerWrecked/Reset, runStart/End
 * and to the BANK button. It EMITS chainAction, chainBank, chainLost, chainSaved, streak, mayhem and nearMiss.
 * It also notices jumps and drifts of the player's car itself (points tick up while they last). It announces them as
 * jumpStart, land and driftEnd only while nobody else does; src/vehicle/sim.ts sends them for player and rivals.
 *
 * For the HUD
 *  - chainAction.points is what was just ADDED. fresh = this kind is new to the chain (+1.0). A growing action ("CONES x6",
 *    a long drift) sends more chainAction events with the same start of the label and fresh = false.
 *  - chainBank.nice = true: banked by hand in the last moments, 25% extra. chain.late says when that is on offer, chain.risk how close the pot is to being lost.
 *  - chainBank.auto = true means FUMBLED: the time ran out (or the run ended at risk) and only half was banked.
 *  - chain.atRisk: the player is wrecked and has not paid anyone back yet. The clock stands still meanwhile.
 * For modes: call bank(true) when the run ends. That pays in full, or half while the chain is at risk.
 *  - `run` has counters for the results screen. Distance, air time and seconds go into the save on runEnd.
 */
import { PLAYER, type ActionKind, type ActorId, type EventMap, type V3, type Vehicle } from '../core/types';
import type { ChainView, Game, IScore } from '../core/contracts';
import { clamp, dot } from '../core/math';
import { BoostBank } from './boost';
import { Chain } from './chain';
import { airName, chainName, counted, driftName, mixedSmash, nearName, propName, shotName, spinName, streakLabel, wallName, wreckName } from './labels';
import { BOOST, CHAIN, HOUSE, HOUSE_SAID, LADDER, MAYHEM, MERGE, PAY, rung, STREAK, TOOLS, WATCH, WRECKED } from './tuning';
import { PlayerWatch, type HeldSink } from './watch';
import { CLAIM, claimOf, claimWord } from './insurance';
import { Rescue } from './rescue';
import { CHAIN_EXTRA, DRAFT, DRIFT_BOOST, has, JUMP_PAY, LOOT, SPRINKLE, Sweep } from '../vehicle/talents';

/** What happened in this run, for results and lifetime counters. */
export interface RunStats {
  wrecks: number; rivalWrecks: number; heavies: number; smashes: number; nearMisses: number; bestChain: number; bestStreak: number;
  banks: number; fumbles: number; lost: number; paybacks: number; /** Houses brought down, cars wrecked by a weapon. */ houses: number; shot: number; /** Of those: rivals, lorries. */ shotRivals: number; shotHeavies: number;
  readonly distance: number; readonly airTime: number; readonly driftTime: number; readonly seconds: number;
}
export interface Score extends IScore { readonly run: RunStats }

type GroupId = 'smash' | 'chain' | 'boom' | 'hit' | 'scrap' | 'wall' | 'shot';

/** Several small events shown as one action. */
interface Group { type: string; one: string; many: string; n: number; mixed: boolean; start: number; last: number; told: number; owed: number; serial: number; kind: ActionKind }
const NOWHERE: V3 = { x: 0, y: 0, z: 0 };

class ScoreSystem implements Score, HeldSink {
  readonly id = 'score';
  total = 0;
  readonly streak = { count: 0, timer: 0 };
  readonly run: RunStats;
  private c = new Chain();
  private cells = 0;
  private bar: BoostBank;
  private watch: PlayerWatch;
  private clock = 0;
  private car: Vehicle | null = null; private fresh = true;
  private groups: Record<GroupId, Group>;
  private open: Partial<Record<ActionKind, number>> = {}; // held action -> chain it was opened in
  private touch = new WeakMap<Vehicle, number>();         // last contact with the player
  private paidHit = new WeakMap<Vehicle, number>();       // last time a hit on this vehicle paid
  private down = false; private downT = 0; private bigAt = -99; private culprit: ActorId = 0; private paidBack: Vehicle[] = [];
  private recent: { v: Vehicle | null; t: number }[] = Array.from({ length: 6 }, () => ({ v: null, t: -99 })); private ri = 0; // last cars touched
  private tangle: Vehicle[] = [];                          // cars that were part of the crash that wrecked the player
  private sawFlag = false; private staleFlag = false;      // v.wrecked was seen during this wreck / is left over from the last one
  /** Number of the last bang in its chain (world/chain.ts). */ private bangs = 0; /** The chain that is running: its number, what it has paid, when the last one went off. */ private row = { n: 0, sum: 0, t: -99 }; /** Call-outs that wait until what they praise has been seen. */ private later: { t: number; a: string; b: string }[] = []; private falling = '';                                    // set piece the clock is waiting for
  private waiting: (EventMap['wreck'] & { tool: string })[] = [];               // wrecks of this step, handled in postPhysics
  /** Cars a weapon has just wrecked: when they burn out and blow up, that has been paid. */ private shotDown: { v: Vehicle; t: number }[] = []; private fired = 'rocket';
  private lastTag = -9; private booked = false;
  /** Sends a car when the offer to save the multiplier would be an empty one. */ private rescue: Rescue; /** A car that can save it is there, or on its way: only then the screen makes the offer. */ offered = false;
  /** TOTAL LOSS: what the claim will be made for (at the last hit), what was paid for already. */ private claim: { speed: number; air: boolean } | null = null; private paidFor = { cars: 0, rivals: 0, heavies: 0, things: 0, shot: 0, shotRivals: 0, shotHeavies: 0 };
  private sweep = new Sweep(); /** Wrecks since the last dropped item. */ private cones = 0;

  constructor(private g: Game) {
    this.bar = new BoostBank(g);
    this.watch = new PlayerWatch(g, this); this.rescue = new Rescue(g);
    const w = this.watch.stats;
    this.run = {
      wrecks: 0, rivalWrecks: 0, heavies: 0, smashes: 0, nearMisses: 0, bestChain: 0, bestStreak: 0, banks: 0, fumbles: 0, lost: 0, paybacks: 0, houses: 0, shot: 0, shotRivals: 0, shotHeavies: 0,
      get distance() { return w.distance; }, get airTime() { return w.airTime; }, get driftTime() { return w.driftTime; }, get seconds() { return w.seconds; },
    };
    const grp = (): Group => ({ type: '', one: '', many: '', n: 0, mixed: false, start: -99, last: -99, told: -99, owed: 0, serial: -1, kind: 'smash' });
    this.groups = { smash: grp(), chain: grp(), boom: grp(), hit: grp(), scrap: grp(), wall: grp(), shot: grp() };
    const on = <K extends keyof EventMap>(k: K, f: (e: EventMap[K]) => void) => g.events.on(k, (e) => { if (g.playing && !this.shut) f.call(this, e); });
    on('impact', this.onImpact); on('smash', this.onSmash); on('wreck', this.noteWreck); on('explosion', this.onExplosion);
    on('chainBang', (e) => { if (e.by !== PLAYER) return; g.audio?.play?.('chain_up', { rate: 0.84 * 2 ** (Math.min(12, e.n - 3) / 12) }); }); // one after the other goes up (world/chain.ts): half a tone higher each time. The number runs along under the pot; nothing stands in front of the fire while it burns
    on('setPieceFired', this.onFired); on('setPieceLanded', this.onLanded); on('houseDown', this.onHouse);
    on('shot', (e) => { if (e.v !== this.car) return; this.fired = e.id === 'rockets' ? 'rocket' : e.id; if (e.id === 'ball') { this.flushGroup('shot'); this.groups.shot.serial = -1; } }); // every ball is a frame of its own
    on('jumpStart', (e) => { if (e.v === this.car && !this.watch.mine) this.watch.foreign.air = true; });
    on('nearMiss', this.onNearMiss); on('driftEnd', this.onDriftEnd); on('land', this.onLand);
    on('scrape', (e) => { if (e.v === this.car) this.watch.scraped(); });
    on('playerWrecked', (e) => this.wrecked(e.by)); on('playerReset', () => this.back(true));
    g.events.on('runStart', () => { this.fresh = true; });
    g.events.on('runEnd', () => this.runEnd());
  }

  // ---------------------------------------------------------------- what others see
  get chain(): ChainView { return this.c; }
  get mayhem(): number { return this.cells; }
  /** Midnight Rush after 0:00: the number on the screen is the result, nothing is added any more. */
  private get shut(): boolean { const m = this.g.modes?.view; return !!m && m.mode === 'roam' && m.phase === 'outro'; }

  action(kind: ActionKind, label: string, points: number, opts?: { pos?: V3; mult?: number; /** It is what it is: no less for having had much of it already. */ full?: boolean }): void {
    if (!this.g.playing || this.shut) return;
    if (kind === 'jump' && has(this.car, 'goat')) points *= JUMP_PAY;
    const p0 = Math.max(0, Math.round(points) || 0), p = opts?.full ? p0 : this.c.fair(kind, p0), fresh = this.c.add(kind, label, p, opts?.mult ?? 0);
    this.tell(kind, label, p, fresh);
    if (opts?.pos) this.tag(p, opts.pos);
  }
  bank(auto = false): void {
    if (!this.c.active) return;
    if (this.c.atRisk) { if (auto) this.salvage(); return; } // tapping the pot does not save a wreck
    const nice = !auto && this.c.late, mult = this.c.mult; this.settle(nice ? 1 + CHAIN.lateBonus : 1, false, nice); if (!auto) this.c.warmUp(mult);
  }
  spendMayhem(n: number): boolean {
    if (n <= 0 || this.cells + 1e-6 < n) return false;
    this.cells = Math.max(0, this.cells - n);
    this.g.events.emit('mayhem', { cells: Math.floor(this.cells + 1e-6) });
    return true;
  }
  addMayhem(x: number): void {
    if (!(x > 0)) return;
    const was = Math.floor(this.cells + 1e-6);
    this.cells = Math.min(MAYHEM.max, this.cells + x);
    const now = Math.floor(this.cells + 1e-6);
    if (now > was) this.g.events.emit('mayhem', { cells: now });
  }

  /** RESET. A car that stands or lies has done nothing wrong: the open chain is banked as BANK would do it. At speed RESET is a way out of the crash that is coming, so it costs what a wreck costs: the multiplier, never the points. Returns what was paid in. */
  fumble(still = false): number { const c = this.c; if (!c.active || c.atRisk) return 0; const was = this.total; if (still) this.bank(); else this.salvage(); return this.total - was; }
  /** In a race nobody has a hand free for the pot: it banks itself, in full, when its clock runs out and at the finish. A wreck still costs the multiplier. */
  private get racing(): boolean { return this.g.modes?.view?.mode === 'race'; }
  /** One free roam, interrupted by a crash or a race, goes on with the points it had. */
  carry(total: number, /** The diamonds, too. */ cells?: number): void { this.total = Math.max(0, Math.round(total) || 0); if (cells !== undefined) this.cells = Math.min(MAYHEM.max, Math.max(0, cells)); }

  /** Midnight Rush, with time on the clock. */ private get rush(): boolean { const m = this.g.modes?.view; return !!m && m.mode === 'roam' && m.timeLeft !== null && m.timeLeft > 0 && m.phase === 'play'; }
  /** The mode asks how long a wreck is shown: a moment longer while the car that can save the multiplier is still coming. */ get saving(): boolean { return this.c.atRisk && this.rescue.coming; }
  /** The insurance pays, once per wreck, and the next chain climbs faster for a while. */
  private insure(v: Vehicle): void {
    const q = this.claim; this.claim = null; if (!q || !this.rush) return; const r = this.run, p = this.paidFor, l = { cars: r.wrecks - p.cars, rivals: r.rivalWrecks - p.rivals, heavies: r.heavies - p.heavies, things: r.smashes - p.things }, cars = l.cars; l.cars -= (r.shot - p.shot) * PAY.weapon; l.rivals -= (r.shotRivals - p.shotRivals) * PAY.weapon; l.heavies -= (r.shotHeavies - p.shotHeavies) * PAY.weapon; /* the insurance as well: what was shot counts half */ p.shot = r.shot; p.shotRivals = r.shotRivals; p.shotHeavies = r.shotHeavies; p.cars = r.wrecks; p.rivals = r.rivalWrecks; p.heavies = r.heavies; p.things = r.smashes;
    const sum = claimOf(q.speed, v, l, q.air || this.streak.count >= 3); this.c.quick = CLAIM.quick; this.c.climb = CLAIM.climb; if (sum < 500) return; this.total += sum; this.g.events.emit('insured', { sum, word: claimWord(sum), cars, speed: q.speed });
  }

  // ---------------------------------------------------------------- hooks
  reset(): void {
    this.book(); this.claim = null; this.offered = false; this.rescue.clear(); this.c.quick = 0; Object.assign(this.paidFor, { cars: 0, rivals: 0, heavies: 0, things: 0, shot: 0, shotRivals: 0, shotHeavies: 0 });
    this.c.clear(); this.total = 0; this.streak.count = this.streak.timer = 0;
    this.sweep.reset(); this.cones = 0;
    this.cells = MAYHEM.start; this.clock = 0; this.watch.reset(); this.open = {};
    this.touch = new WeakMap(); this.paidHit = new WeakMap(); this.paidBack.length = this.tangle.length = 0; this.bigAt = -99; for (const r of this.recent) { r.v = null; r.t = -99; }
    this.down = this.sawFlag = this.staleFlag = false; this.downT = 0; this.booked = false; this.falling = ''; this.lastTag = -9;
    for (const k in this.groups) { const G = this.groups[k as GroupId]; G.serial = -1; G.owed = 0; G.last = G.start = G.told = -99; }
    const r = this.run;
    r.wrecks = r.rivalWrecks = r.heavies = r.smashes = r.nearMisses = r.bestChain = r.bestStreak = r.banks = r.fumbles = r.lost = r.paybacks = r.houses = r.shot = r.shotRivals = r.shotHeavies = 0;
    this.bangs = this.row.n = this.row.sum = this.later.length = 0; this.row.t = -99; this.heldOwed.points = 0; this.heldOwed.told = -99; this.waiting.length = this.shotDown.length = 0; this.fresh = true;
    const v = this.g.vehicles?.player; if (v) this.bar.begin(v);
  }

  fixedUpdate(): void { if (this.g.playing && this.g.input?.pressed('bank')) this.bank(); }

  postPhysics(dt: number): void {
    if (!this.g.playing || this.shut) return;
    const v = this.g.vehicles.player; if (!v) return;
    this.clock += dt; this.c.extra = has(v, 'secondwind') ? CHAIN_EXTRA : 0;
    if (v !== this.car || this.fresh) {
      if (this.fresh) this.bar.begin(v); else if (this.car) this.bar.begin(v, this.car.boost / (this.car.boostMax || 1));
      this.car = v; this.fresh = false; this.watch.drop(); this.open = {};
    }
    // the events say when the player is wrecked and back; the flag is checked too, so no order of events can leave the chain stuck
    if (v.wrecked) { if (this.down) this.sawFlag = true; else if (!this.staleFlag) { this.wrecked(0); this.sawFlag = true; } }
    else { this.staleFlag = false; if (this.down && this.sawFlag) this.back(false); }
    this.settleWrecks(); this.speak();
    if (!this.down) this.watch.step(v, dt); else { this.downT += dt; if (this.c.atRisk) this.reach(v); else this.saver = null; if (this.claim && this.downT > 0.3) this.insure(v); }
    this.rescue.step(v, dt, this.down && this.c.atRisk);
    this.flush(false);
    if (!this.down && this.c.tick(dt)) { this.flush(true); if (this.racing) this.settle(1, false); else this.settle(CHAIN.fumble, true); }
    this.c.risk = !this.c.active ? 0 : this.c.atRisk ? 1 : Math.min(1, Math.max(0, 1 - this.c.timer / 2, (0.4 - v.health) * 2.2));
    if (this.streak.count && (this.streak.timer -= dt) <= 0) { this.streak.count = 0; this.streak.timer = 0; }
    this.bar.rivals(dt);
  }

  // ---------------------------------------------------------------- the pot
  private tell(kind: ActionKind, label: string, points: number, fresh: boolean): void {
    this.g.events.emit('chainAction', { kind, label, points, mult: this.c.mult, pot: Math.round(this.c.pot), fresh });
  }
  private tag(points: number, pos: V3): void {
    if (points < PAY.tagMin || this.clock - this.lastTag < 0.09) return;
    this.lastTag = this.clock; this.g.ui?.tag(`+${points}`, pos);
  }
  private settle(share: number, fumbled: boolean, nice = false): void {
    this.flush(true);
    const total = this.c.worth(share), pot = Math.round(this.c.pot), mult = this.c.mult, v = this.g.vehicles.player;
    this.total += total; this.run.bestChain = Math.max(this.run.bestChain, total);
    if (fumbled) this.run.fumbles++; else { this.run.banks++; if (v) this.bar.give(v, Math.min(BOOST.bankMax, BOOST.bank + BOOST.bankPerMult * mult)); }
    this.c.clear();
    this.g.events.emit('chainBank', { total, pot, mult, auto: fumbled, nice: nice || undefined });
  }

  /** Adds a small event to the group it belongs to, or starts a new group (= a new action). */
  private merge(id: GroupId, kind: ActionKind, type: string, one: string, many: string, points: number, pos: V3, /** A further bang of the same chain: it belongs to it however long that lasts, and pays in full. */ link = false): number {
    const G = this.groups[id], m = MERGE[id], p = Math.max(0, Math.round(points));
    const same = G.serial === this.c.serial && this.c.active && (link || (this.clock - G.last <= m.gap && this.clock - G.start <= m.span))
      && G.kind === kind && (G.type === type || id === 'smash' || id === 'chain' || id === 'scrap');
    if (!same) {
      if (G.owed) this.flushGroup(id);
      G.type = type; G.one = one; G.many = many; G.n = 1; G.mixed = false; G.kind = kind; G.start = G.last = G.told = this.clock; G.owed = 0;
      const was = this.c.pot; this.action(kind, this.groupName(id), p, { pos, full: link });
      G.serial = this.c.serial;
      return Math.round(this.c.pot - was);
    }
    if (G.type !== type) G.mixed = true;
    const q = link ? p : this.c.fair(kind, p); G.n++; G.last = this.clock; G.owed += q;
    this.c.grow(this.groupName(id), q);
    this.tag(q, pos);
    if (this.clock - G.told >= MERGE.emitEvery) this.flushGroup(id); return q;
  }
  private groupName(id: GroupId): string {
    const G = this.groups[id]; if (id === 'wall') return wallName(G.n); if (id === 'shot') return shotName(G.type, G.n);
    if (id === 'boom' && this.bangs >= LADDER.say) return `CHAIN x${this.bangs}`;
    if (id === 'chain') return chainName(G.n);
    if (id === 'smash' && G.mixed) return mixedSmash(G.n);
    return counted(G.one, G.many, G.n);
  }
  private flushGroup(id: GroupId): void {
    const G = this.groups[id], p = G.owed; G.owed = 0; G.told = this.clock;
    if (p > 0 && G.serial === this.c.serial) this.tell(G.kind, this.groupName(id), p, false);
  }
  private flush(all: boolean): void {
    if (all) this.tellHeld();
    for (const k in this.groups) { const G = this.groups[k as GroupId]; if (G.owed && (all || this.clock - G.told >= MERGE.emitEvery)) this.flushGroup(k as GroupId); }
  }

  // ---------------------------------------------------------------- held actions, from the watcher
  held(kind: ActionKind, label: string, amount: number, live: boolean): void {
    const v = this.car; if (!v || this.down) return;
    const rate = ((PAY as unknown as Record<string, number>)[kind] ?? 0) * (kind === 'air' && has(v, 'goat') ? JUMP_PAY : 1), more = kind === 'drift' && has(v, 'sideways') ? DRIFT_BOOST : kind === 'draft' && has(v, 'slipstream') ? DRAFT : 1, p = Math.round(rate * amount);
    if (this.open[kind] !== this.c.serial || !this.c.active) { this.action(kind, label, p); this.open[kind] = this.c.serial; }
    else {
      this.c.grow(label, p, live);
      const h = this.heldOwed; if (h.kind !== kind) this.tellHeld();
      h.kind = kind; h.label = label; h.points += p; if (this.clock - h.told >= MERGE.heldEvery) this.tellHeld();
    }
    this.bar.give(v, ((BOOST as unknown as Record<string, number>)[kind] ?? 0) * amount * more);
    this.addMayhem(((MAYHEM as unknown as Record<string, number>)[kind] ?? 0) * amount);
  }
  private heldOwed = { kind: 'drift' as ActionKind, label: '', points: 0, told: -99 };
  private tellHeld(): void {
    const h = this.heldOwed, p = h.points; h.points = 0; h.told = this.clock;
    if (p > 0 && this.c.active) this.tell(h.kind, h.label, p, false);
  }
  ended(kind: ActionKind): void { delete this.open[kind]; if (this.heldOwed.kind === kind) this.tellHeld(); }
  donut(turns: number): void { if (turns <= 2) this.action('spin', turns === 1 ? 'DONUT' : 'DOUBLE DONUT', PAY.donut, { pos: this.car?.pos }); }
  /** End bonus: tops up the held action if it is still in the chain, otherwise counts as a new one. */
  private topUp(kind: ActionKind, label: string, points: number): void {
    if (this.open[kind] === this.c.serial && this.c.active) { const p = Math.round(points), h = this.heldOwed, owed = h.kind === kind ? h.points : 0; if (owed) h.points = 0; this.c.grow(label, p); this.tell(kind, label, p + owed, false); }
    else this.action(kind, label, points);
  }
  private onDriftEnd(e: EventMap['driftEnd']): void {
    if (e.v !== this.car || this.down) return;
    if (!this.watch.mine) this.watch.foreign.drift = true;
    if (e.time < WATCH.driftMin) return;
    this.topUp('drift', `${driftName(e.time)} ${e.time.toFixed(1)}s`, PAY.driftEnd * Math.min(e.time, 10) * clamp(e.angle / WATCH.driftAngle, 0.5, 1.6));
    this.bar.give(e.v, BOOST.driftKick * Math.min(e.time, 4) * (has(e.v, 'sideways') ? DRIFT_BOOST : 1));
  }
  private onLand(e: EventMap['land']): void {
    if (e.v !== this.car || this.down || e.airTime < WATCH.airPay) return;
    const k = (e.clean ? PAY.cleanLanding : PAY.roughLanding) * (has(e.v, 'goat') ? JUMP_PAY : 1);
    this.topUp('air', e.clean ? `${airName(e.airTime)} ${e.airTime.toFixed(1)}s` : 'LANDED, MOSTLY', (PAY.airEnd * Math.min(e.airTime, 6) + PAY.airHeight * Math.min(e.height, 60)) * k);
    if (!e.clean) return;
    this.bar.give(e.v, BOOST.cleanLanding); this.addMayhem(MAYHEM.cleanLanding);
    const a = this.watch.air, net = Math.max(Math.abs(a.yaw), Math.abs(a.pitch), Math.abs(a.roll)); // net turn about one axis: wobbling is not a trick
    const half = Math.floor((net + 0.5) / Math.PI);
    if (half < 1) return;
    this.action('spin', spinName(a.yaw, a.pitch, a.roll), PAY.halfTurn * half * (1 + 0.25 * (half - 1)), { pos: e.v.pos });
    this.addMayhem(MAYHEM.halfTurn * half);
  }
  private onNearMiss(e: EventMap['nearMiss']): void {
    if (e.v !== this.car || this.down) return;
    this.run.nearMisses++;
    const range = e.v.def.id === 'pico' ? WATCH.rangePico : WATCH.range, close = clamp(1 - e.gap / range, 0, 1), n = this.watch.near, tight = e.gap < WATCH.whisker;
    const rel = Math.hypot(e.v.vel.x - e.other.vel.x, e.v.vel.z - e.other.vel.z);
    let p = PAY.nearMiss + PAY.nearMissClose * close + PAY.nearMissSpeed * rel;
    if (e.oncoming) p *= PAY.nearMissOncoming; if (e.other.heavy) p *= PAY.nearMissHeavy; if (n.threaded) p += PAY.threaded;
    this.action('nearmiss', nearName(e.gap, e.oncoming, e.other.heavy, n.over, n.threaded), p, { pos: e.other.pos });
    this.bar.give(e.v, (e.oncoming ? BOOST.nearMissOncoming : BOOST.nearMiss) + (tight ? BOOST.whisker : 0));
    this.addMayhem((e.oncoming ? MAYHEM.nearMissOncoming : MAYHEM.nearMiss) + (tight ? MAYHEM.whisker : 0) + (n.threaded ? MAYHEM.threaded : 0));
  }

  // ---------------------------------------------------------------- hitting things
  private force(f: number): number { return clamp(Number.isFinite(f) ? f : 1, PAY.forceMin, PAY.forceMax); }
  /** Did the player's own car do it, or something the player set in motion? */
  private near(pos: V3): boolean {
    const v = this.car; if (!v) return true;
    return Math.hypot(pos.x - v.pos.x, pos.y - v.pos.y, pos.z - v.pos.z) < v.def.half.z * (v.mods.scale || 1) + 4.5 + v.speed * 0.05;
  }
  private onSmash(e: EventMap['smash']): void {
    if (e.instigator !== PLAYER) return;
    this.run.smashes++;
    const v = this.car, mine = this.near(e.pos), p = e.value * PAY.smash * this.force(e.force) * (this.tool ? PAY.weapon : 1), name = propName(e.type);
    if (v) this.bar.give(v, Math.min(BOOST.smashMax, (this.g.props?.defs?.[e.type]?.boost ?? e.value * BOOST.smashFallback) * BOOST.smash) * (mine ? 1 : BOOST.smashKnockOn));
    if (e.type === 'house_wall') this.merge('wall', mine ? 'smash' : 'chainreaction', 'wall', '', '', p, e.pos);
    else if (!mine) this.merge('chain', 'chainreaction', e.type, '', '', p, e.pos);
    else if (/billboard/i.test(e.type)) this.action('billboard', name[0], p, { pos: e.pos });
    else if (e.big) this.action('smash', name[0], p, { pos: e.pos });
    else this.merge('smash', 'smash', e.type, name[0], name[1], p, e.pos);
  }

  private onImpact(e: EventMap['impact']): void {
    const v = this.car; if (!v) return;
    const other = e.a === v ? e.b : e.b === v ? e.a : null, f = this.force(e.force);
    if (e.b === null) { if (e.a === v && Math.abs(e.normal.y) > 0.5) this.watch.bodyHit(); return; }
    if (!other) { // two others met: pays if the player set it off
      if (e.instigator !== PLAYER || !this.payable(e.a, 0.5)) return;
      this.merge('chain', 'chainreaction', 'knock', '', '', ((e.a.def.value + e.b.def.value) / 2) * PAY.knockOn * f, e.point);
      return;
    }
    this.touch.set(other, this.clock); this.watch.touched(other);
    const r = this.recent.find((x) => x.v === other) ?? this.recent[(this.ri = (this.ri + 1) % this.recent.length)]; r.v = other; r.t = this.clock;
    if (this.down) { if (this.downT < WRECKED.crash) this.tangle.push(other); else this.tryTouchBack(other, f, e.point); return; }
    if (e.instigator !== PLAYER || !this.payable(other, 0.6)) return;
    if (other.wrecked && !this.waiting.some((w) => w.victim === other)) { this.merge('scrap', 'smash', 'scrap', 'SCRAP HEAP', 'SCRAP HEAP', other.def.value * PAY.hitWreck * f, e.point); return; }
    const label = this.hitName(v, other, e), rival = other.kind === 'rival';
    this.merge('hit', 'shunt', label, label, label, other.def.value * (other.heavy ? PAY.hitHeavy : rival ? PAY.hitRival : PAY.hit) * f, e.point);
    this.bar.give(v, BOOST.hit * f);
  }
  /** The same car only pays again after a moment, however many contacts the physics reports. */
  private payable(v: Vehicle, wait: number): boolean {
    if (this.clock - (this.paidHit.get(v) ?? -99) < wait) return false;
    this.paidHit.set(v, this.clock); return true;
  }
  private hitName(v: Vehicle, o: Vehicle, e: EventMap['impact']): string {
    const side = Math.abs(dot(e.normal, v.right)), align = dot(v.fwd, o.fwd);
    if (side > 0.75) return e.force > 1 ? 'SIDE SLAM' : 'PAINT SWAP';
    const ahead = (o.pos.x - v.pos.x) * v.fwd.x + (o.pos.z - v.pos.z) * v.fwd.z > 0;
    if (!ahead) return 'BACK OFF';
    if (o.heavy) return 'BAD IDEA';
    return align > 0.6 ? (o.def.id === 'bus' ? 'BUS PASS' : 'SHUNT') : align < -0.6 ? 'HEAD-ON' : 'T-BONE';
  }

  /** The car sim reports the wreck before the hit that caused it. Wrecks therefore wait for the end of the step: first SHUNT, then the wreck. */
  private noteWreck(e: EventMap['wreck']): void {
    if (e.victim === this.car || e.victim.id === PLAYER) this.wrecked(e.by); else this.waiting.push({ ...e, tool: e.cause === 'weapon' ? this.tool || this.fired : '' });
  }
  private settleWrecks(): void {
    if (!this.waiting.length) return;
    for (let i = 0; i < this.waiting.length; i++) this.onWreck(this.waiting[i]);
    this.waiting.length = 0;
  }
  /** The weapon of the player that does harm in this very moment, '' = none (world/harm.ts). */ private get tool(): string { const t = (this.g.harm as { tool?: string } | undefined)?.tool; return TOOLS.has(t) ? t! : ''; }
  private onWreck(e: EventMap['wreck'] & { tool: string }): void {
    const v = e.victim, me = this.car;
    if (e.by !== PLAYER) { const r = this.g.rivals?.list.find((x) => x.id === e.by); if (r) this.bar.give(r.vehicle, BOOST.rivalWreck); return; }
    const rival = v.kind === 'rival', run = this.run, s = this.streak;
    const touched = this.clock - (this.touch.get(v) ?? -99) <= WRECKED.touchMemory;
    const mine = touched || e.cause === 'payback' || (e.cause === 'ram' && this.near(v.pos)), f = Math.max(this.force(e.force), v.heavy && mine && e.cause === 'ram' ? PAY.heavyRam : 0);
    run.wrecks++; if (rival) run.rivalWrecks++; if (v.heavy) run.heavies++;
    s.count++; s.timer = STREAK.window; run.bestStreak = Math.max(run.bestStreak, s.count);
    let points = v.def.value * PAY.wreck * f * STREAK.pay[Math.min(s.count, STREAK.pay.length) - 1] * (mine ? 1 : PAY.wreckKnockOn);
    if (e.tool) { this.shot(e, v.def.value * PAY.wreck * PAY.weaponForce * PAY.weapon * STREAK.pay[Math.min(s.count, STREAK.pay.length) - 1]); return; }
    const long = mine && has(me, 'longvehicle'); if (long) points = this.sweep.pay(this.clock, points);
    if (me && rival && has(me, 'repossessed')) this.loot(me, v); if (me && has(me, 'sprinkles') && ++this.cones % SPRINKLE === 0) (this.g.powerups as { drop?(v: Vehicle): void } | undefined)?.drop?.(me);

    // taking a rival or a heavy down with you always counts; for plain traffic it has to be somebody new
    const even = this.down && mine && this.downT <= WRECKED.aftertouch && (rival || v.heavy || (this.downT >= WRECKED.crash && !this.tangle.includes(v)));
    if (rival || v.heavy) this.bigAt = mine ? this.clock : this.bigAt;
    if (even) this.payback(v, points * PAY.payback, e.pos);
    else {
      const who = rival ? this.g.rivals?.list.find((r) => r.vehicle === v)?.name : undefined;
      const kind: ActionKind = v.heavy ? 'heavy' : mine ? 'wreck' : e.cause === 'powerup' ? 'powerup' : 'chainreaction';
      const label = v.heavy ? 'HEAVY DUTY' : who ? `${who} wrecked` : !mine && e.cause === 'ram' ? 'DOMINO WRECK' : long && this.sweep.n > 1 ? `SWEEP x${this.sweep.n}` : wreckName(e.cause);
      this.action(kind, label, points, { pos: e.pos, mult: v.heavy ? CHAIN.heavyMult : 0 });
    }
    if (me) {
      this.bar.stretch(me, v.heavy ? BOOST.stretchHeavy : rival ? BOOST.stretchRival : BOOST.stretchTraffic);
      this.bar.give(me, mine ? (v.heavy ? BOOST.wreckHeavy : rival ? BOOST.wreckRival : BOOST.wreck) : BOOST.wreckKnockOn);
    }
    this.g.events.emit('streak', { count: s.count, label: streakLabel(s.count) });
  }
  /** A weapon has wrecked it: half of everything a ram brings. */
  private shot(e: EventMap['wreck'] & { tool: string }, points: number): void {
    const v = e.victim, me = this.car, k = PAY.weapon, rival = v.kind === 'rival', s = this.streak.count, D = this.shotDown; this.run.shot++; if (rival) this.run.shotRivals++; if (v.heavy) this.run.shotHeavies++; D.push({ v, t: this.clock }); if (D.length > 24) D.shift(); if (rival && me && has(me, 'repossessed')) this.loot(me, v);
    const who = rival ? this.g.rivals?.list.find((r) => r.vehicle === v)?.name : undefined; if (v.heavy || who) this.action('weapon', v.heavy ? 'HEAVY DUTY' : `${who} wrecked`, points, { pos: e.pos, mult: v.heavy ? CHAIN.heavyMult * k : 0 });
    else { this.merge('shot', 'weapon', e.tool, '', '', points, e.pos); const n = this.groups.shot.n; if (e.tool === 'ball' && (n === 3 || n === 5)) this.g.ui?.callout?.(shotName('ball', n), `${n} cars, one ball`, 'hot'); }
    if (me) { this.bar.stretch(me, k * (v.heavy ? BOOST.stretchHeavy : rival ? BOOST.stretchRival : BOOST.stretchTraffic)); this.bar.give(me, k * (v.heavy ? BOOST.wreckHeavy : rival ? BOOST.wreckRival : BOOST.wreck)); }
    this.g.events.emit('streak', { count: s, label: streakLabel(s) });
  }
  /** REPOSSESSED: the wrecked rival's boost and item change hands. Whoever has no item gives whatever is in the glove box. */
  private loot(me: Vehicle, from: Vehicle): void {
    const g = this.g, P = g.powerups as (Game['powerups'] & { cancel?(v: Vehicle): void }) | undefined, item = P?.held(from); me.boost = Math.min(me.boostMax, me.boost + Math.max(LOOT, from.boost)); from.boost = 0; let got = '';
    if (P?.give && !P.held(me)) { P.give(me, item?.id); if (item) P.cancel?.(from); got = P.held(me)?.name ?? ''; const did = (me as { did?: { loot: number } }).did; if (did && got) did.loot++; }
    g.events.emit('toast', { text: 'REPOSSESSED', sub: got ? `Turbo and ${got}` : 'Turbo. The rest was worthless', tone: 'good' });
  }
  private onExplosion(e: EventMap['explosion']): void {
    if (e.instigator !== PLAYER || TOOLS.has(e.kind)) return; /* the car it hits is what pays */ const H = this.g.harm as { shot?: boolean; nth?: number } | undefined, n = (this.bangs = e.chain ?? H?.nth ?? 0), R = this.row, lit = H?.shot ? PAY.weapon : 1; if (n === 1) { this.sumUp(); R.sum = 0; } if (n) { R.n = n; R.t = this.clock; }
    if (n > 1) { // every further one pays more than the one before (LADDER), a long chain moves the multiplier at 3, 6 and 10, and it stays one line all the while
      const p = Math.round(rung(n) * lit); R.sum += p; this.merge('boom', 'chainreaction', 'boom', 'KABOOM', 'KABOOM', p, e.pos, true); const m = LADDER.mult[n]; if (m && this.c.active) this.c.push(m * lit); return;
    }
    if (e.kind === 'car' || e.kind === 'tanker') for (const q of this.shotDown) if (q.v.wrecked && this.clock - q.t < 9 && Math.hypot(q.v.pos.x - e.pos.x, q.v.pos.z - e.pos.z) < 3.5) return; // shot and paid already
    const p = this.merge('boom', 'chainreaction', 'boom', 'KABOOM', 'KABOOM', Math.min(PAY.boomMax, PAY.boom + PAY.boomPerMetre * Math.max(0, e.radius)), e.pos); if (n) R.sum += p;
  }
  /** One line at the end of a chain: how many, and what they were worth together. */
  private sumUp(): void { const R = this.row, n = R.n; R.n = 0; if (n < LADDER.say || this.g.modes?.view?.mode === 'pileup') return; this.g.ui?.callout?.(`CHAIN x${n}`, `+${R.sum.toLocaleString('en-US')}`, 'hot'); }
  private speak(): void { if (this.row.n && this.clock - this.row.t > LADDER.over) this.sumUp(); const L = this.later; while (L.length && L[0].t <= this.clock) { const q = L.shift()!; this.g.ui?.callout?.(q.a, q.b, 'hot'); } }
  /** A house is down: a trick of its own, once per house. Half when a weapon did it. */
  private onHouse(e: EventMap['houseDown']): void {
    if (e.by !== PLAYER) return; const H = HOUSE[e.size], k = this.tool ? PAY.weapon : 1; this.run.houses++;
    this.lastTag = -9; /* its number always flies, whatever broke a moment ago */ this.action('demolition', e.name.toUpperCase(), H.pay * k, { pos: { x: e.pos.x, y: e.pos.y + 3, z: e.pos.z } }); if (this.car) this.bar.give(this.car, H.boost * k); if (this.g.modes?.view?.mode !== 'pileup') this.later.push({ t: this.clock + HOUSE_SAID, a: H.say, b: e.name });
  }
  private onFired(e: EventMap['setPieceFired']): void {
    if (e.by !== PLAYER) return;
    this.action('setpiece', e.name.toUpperCase(), PAY.setPieceFire * (e.routeBreaker ? PAY.routeBreaker : 1), { pos: e.pos });
    this.c.hold = Math.max(this.c.hold, CHAIN.setPieceHold); this.falling = e.id;
    if (this.car) this.bar.give(this.car, BOOST.setPiece);
  }
  private onLanded(e: EventMap['setPieceLanded']): void {
    if (e.by !== PLAYER) return;
    const info = this.g.setpieces?.list.find((s) => s.id === e.id);
    this.action('setpiece', info ? `${info.name.toUpperCase()} DOWN` : 'TOUCHDOWN', PAY.setPieceLand * this.force(e.power) * (info?.routeBreaker ? PAY.routeBreaker : 1), { pos: e.pos });
    if (this.falling === e.id) { this.falling = ''; this.c.hold = Math.min(this.c.hold, 0.5); }
  }

  // ---------------------------------------------------------------- being wrecked, and getting even
  private wrecked(by: ActorId): void {
    if (this.down) { if (by) this.culprit = by; return; }
    this.down = true; this.sawFlag = false; this.downT = 0; this.culprit = by; this.paidBack.length = 0;
    this.tangle.length = 0; for (const r of this.recent) if (r.v && this.clock - r.t < 0.5) this.tangle.push(r.v);
    this.watch.drop(); this.open = {};
    // in Pile-Up the wreck is the whole point, so nothing is ever at risk there. Nor when you took a big one down in the same crash.
    if (this.c.active && this.g.modes?.view?.mode !== 'pileup' && this.clock - this.bigAt > WRECKED.crash) this.c.atRisk = true;
    const v = this.car; if (v && this.rush) this.claim = { speed: Math.max(v.speed, Math.hypot(v.preVel.x, v.preVel.y, v.preVel.z)), air: v.airTime > CLAIM.air }; this.offered = !!v && this.c.atRisk && this.c.mult >= 1.5 && this.g.modes?.view?.mode === 'roam' && this.rescue.offer(v);
  }
  /** The player's wreck touched someone: that saves the chain. Whoever wrecked us, or was part of the same crash, counts after a moment. */
  private tryTouchBack(o: Vehicle, f: number, pos: V3): void {
    const small = o.kind !== 'rival' && !o.heavy; if (this.downT > WRECKED.aftertouch || this.paidBack.includes(o) || (small && !this.c.atRisk)) return; // any car saves the chain; ordinary ones pay nothing more after that
    if ((o.id === this.culprit || this.tangle.includes(o)) && this.downT < WRECKED.sameCar) return; // still tangled up with it
    this.payback(o, o.def.value * PAY.paybackTouch * f, pos);
  }
  /** While the multiplier is at risk: the nearest car that can save it, for the marker on the screen. */ saver: Vehicle | null = null;
  /** Lying against a car is touching it, also without a bang. Whoever reads HIT ANY CAR and leans on one has done it. */
  private reach(v: Vehicle): void {
    this.saver = null; let bd = 45; if (this.downT > WRECKED.aftertouch) return;
    for (const o of this.g.vehicles.list) {
      if (o === v || Math.abs(o.pos.y - v.pos.y) > 3) continue; const dx = o.pos.x - v.pos.x, dz = o.pos.z - v.pos.z, d = Math.hypot(dx, dz); if (d < bd) { bd = d; this.saver = o; }
      if (d > 9 || this.downT < WRECKED.sameCar) continue; const h = o.def.half, z = Math.abs(dx * o.fwd.x + dz * o.fwd.z), x = Math.abs(dx * o.fwd.z - dz * o.fwd.x); if (x < h.x + 1.35 && z < h.z + 1.35) { this.tryTouchBack(o, 0.6, o.pos); if (!this.c.atRisk) return; }
    }
  }
  private payback(o: Vehicle, points: number, pos: V3): void {
    const saved = this.c.atRisk, big = o.kind === 'rival' || o.heavy;
    this.paidBack.push(o); this.run.paybacks++;
    this.c.atRisk = false;
    this.action('payback', o.kind === 'rival' && o.id === this.culprit ? 'SWEET REVENGE' : 'PAYBACK', points, { pos, mult: big ? PAY.paybackMultBig : PAY.paybackMultSmall });
    if (o.heavy && o.wrecked) this.c.hold = Math.max(this.c.hold, 1);
    if (saved) this.g.events.emit('chainSaved', { pot: Math.round(this.c.pot), mult: this.c.mult });
    const v = this.car; if (v) v.boost = Math.min(v.boostMax, v.boost + BOOST.payback); // waiting for you after the reset
  }
  /** A wreck nobody paid for: the multiplier is gone, every point in the pot is kept (the owner's rule). */
  private salvage(): void {
    this.flush(true); const pot = Math.round(this.c.pot), mult = this.c.mult; this.total += pot; this.run.lost++; this.run.bestChain = Math.max(this.run.bestChain, pot); this.c.clear();
    this.g.events.emit('chainLost', { pot, mult, kept: pot });
  }
  private back(moved: boolean): void {
    if (this.claim && this.car && !(this.g.time?.now === 0 && this.clock > 0.5)) this.insure(this.car); this.claim = null;
    if (moved) { this.watch.drop(); this.open = {}; }
    if (!this.down) return;
    this.down = false; this.staleFlag = moved;
    if (this.c.atRisk) {
      if (this.g.time?.now === 0 && this.clock > 0.5) this.c.clear(); // "restart" puts the car back before anything is reset: no sad message over a new run
      else this.salvage();
    } else if (this.c.active) { this.c.refill(); this.c.hold = Math.max(this.c.hold, CHAIN.resetGrace); }
  }

  private runEnd(): void {
    this.settleWrecks();
    if (this.c.active) { if (this.c.atRisk) this.salvage(); else this.settle(1, false); }
    this.book();
  }
  /** Lifetime distance, air time and play time go into the save, once per run, also for runs that were abandoned. */
  private book(): void {
    const d = this.g.save?.d.stats, w = this.watch.stats; if (!d || this.booked || w.seconds < 1) return;
    this.booked = true;
    d.distance += Math.round(w.distance); d.airTime += Math.round(w.airTime * 10) / 10; d.seconds += Math.round(w.seconds);
    this.g.save.touch();
  }
}

export function createScore(g: Game): Score { return new ScoreSystem(g); }
