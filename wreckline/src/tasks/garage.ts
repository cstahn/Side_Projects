/**
 * THE GARAGE BOOK: listens to the game, keeps the counters behind the unlock tasks and the goals, and tells the interface what each vehicle is about.
 * Created by the task system (src/tasks/tasks.ts); everybody else finds it as `g.garage`.
 *
 *   g.garage.list()           one CarCard per vehicle, in display order: who it is, its talent, how to get it, its three goals and their paint.
 *                             The same array and objects every time, filled in anew: cheap enough for once a second, but copy what you keep.
 *   g.garage.bestFor(eventId) the id of an OWNED vehicle made for this event (race, duel, arena-*, crash-*, rush, roam), or null
 *   g.garage.take()           what was earned since the last call, as results lines ('NEW CAR: TUSK'); Modes puts them on the results screen
 *
 * Everything counts at once, in every mode, the moment it happens. The interface announces it: it looks at list() once a second (src/ui/fleet.ts).
 */
import type { Game } from '../core/contracts';
import { PLAYER, type EventMap, type Vehicle, type VehicleDef } from '../core/types';
import { racesOf } from '../modes/races';
import { DEFS } from '../vehicle/defs';
import type { Car } from '../vehicle/sim';
import { has, SWEEP } from '../vehicle/talents';
import { CARS, checkUnlocks, type Tally } from './economy';
import { Club, type ClubCount } from './club';
import { GOAL_PAY, goalDone, goalHave, GOALS, prizeWon, PRIZE_PAINT, type Count } from './goals';

export interface CarGoal { id: string; text: string; have: number; need: number; done: boolean; /** 0 = the paint is the reward. */ scrap: number }
export interface CarPaint { id: string; name: string; a: string; b: string; glow: string; earned: boolean }
export interface CarCard {
  id: string; name: string; blurb: string; level: number; owned: boolean; stats: NonNullable<VehicleDef['stats']>;
  talent: { name: string; line: string } | null; best: string;
  /** The task that wins it. Reaching `level` always works as well. null = owned, or yours from the start. */ unlock: { text: string; have: number; need: number } | null;
  goals: CarGoal[]; paint: CarPaint | null;
}

const RING = new Set(['race-ring', 'wreckline-lap', 'wreckline-widdershins']), DIRT = new Set(['flash-flood', 'race-red2']), ROW = 10, JUMP = 0.6, BOOM = 0.8;
interface ModesLike { view: { mode: string; phase: string; crash?: { phase: string } | null }; event?: { id: string; duel?: string; race?: { type: string } }; result?: { mode: string; place: number; stars: number; unlocked: string[] } | null }

export class Garage {
  private cards: CarCard[]; private news: string[] = [];
  /** This run: wrecks of the player's own car, rivals wrecked, perfect start. */ private downs = 0; private foes = 0; private hot = false; private booked: unknown = null;
  /** Side tasks won one after the other. */ private row = 0; private sweepN = 0; private sweepT = -99; private flats: number[] = []; private boomT = -99;
  /** The last tanker of the player's that went up: when, where, how far it reaches, cars it has wrecked. And the last wrecks: some are told before the bang. */ private tank = { t: -99, x: 0, z: 0, r: 0, n: 0 }; private fell: { t: number; x: number; z: number }[] = [];
  private car: Vehicle | null = null; private seen = { flat: 0, nose: 0, loot: 0, treat: 0, slip: 0 };

  /** The club list hears everything that is counted here, and a few things more. */ readonly club: Club;
  constructor(private g: Game) {
    this.club = new Club(g, (t) => this.news.push(t));
    this.cards = CARS.map((c) => {
      const d = DEFS[c.id], p = PRIZE_PAINT[c.id];
      return { id: c.id, name: d.name, blurb: d.blurb ?? '', level: c.level, owned: false, stats: d.stats!, talent: d.talent ? { name: d.talent.name, line: d.talent.text } : null, best: d.best ?? '', unlock: null,
        goals: GOALS[c.id].map((q, i) => ({ id: 'g' + i, text: q.text, have: 0, need: q.need, done: false, scrap: GOAL_PAY[i] })), paint: { id: 'goal-' + c.id, ...p, earned: false } };
    });
    const on = <K extends keyof EventMap>(k: K, f: (e: EventMap[K]) => void) => g.events.on(k, (e) => { if (g.playing) f(e); });
    on('wreck', (e) => this.wreck(e)); on('smash', (e) => { if (e.instigator === PLAYER && this.roaming) this.count('roamsmash'); });
    g.events.on('chainBank', (e) => this.banked(e.total)); g.events.on('chainLost', (e) => this.banked(e.kept)); /* also the pot that is settled on the way to the menu */ // a wreck costs the multiplier, never the points: what is kept counts like a bank
    g.events.on('insured', () => { if (this.m?.event?.id === 'rush') this.count('rush', this.g.score.total); }); /* TOTAL LOSS pays into the same total */
    on('driftEnd', (e) => { if (e.v === g.vehicles.player) this.count('drift', e.time); });
    on('land', (e) => { if (e.v !== g.vehicles.player || e.v.wrecked || e.airTime < JUMP) return; this.count('land'); this.count('air', e.airTime); if (e.clean) this.count('jump', e.airTime); });
    on('nearMiss', (e) => { if (e.v === g.vehicles.player) this.club.count('near', 1); }); on('setPieceFired', (e) => { if (e.by === PLAYER) this.club.count('piece', 1); });
    on('explosion', (e) => { if (e.instigator !== PLAYER) return; this.boomT = g.time.now; if (this.crashing) return; if (e.kind === 'rocket' && (g.vehicles.list ?? []).some((v) => v.id !== PLAYER && Math.hypot(v.pos.x - e.pos.x, v.pos.y - e.pos.y, v.pos.z - e.pos.z) < v.def.half.z + 1.6)) this.club.count('rocket', 1); if (e.kind === 'tanker') { const T = this.tank, now = g.time.now; T.t = now; T.x = e.pos.x; T.z = e.pos.z; T.r = e.radius + 8; T.n = this.fell.filter((q) => now - q.t < 0.05 && Math.hypot(q.x - T.x, q.z - T.z) < T.r).length; if (T.n) this.club.count('tanker', T.n); } });
    on('chainBang', (e) => { if (e.by === PLAYER) this.club.count('bangs', e.n); }); on('houseDown', (e) => { if (e.by === PLAYER && !this.crashing) this.club.count('house', 1); });
    on('raceStart', (e) => { if (e.how === 'perfect') { this.hot = true; this.count('start'); } });
    on('raceFinish', (e) => { if (e.v === g.vehicles.player) this.home(e.place); });
    on('taskEnd', (e) => { if (!e.won) { if (!e.quiet) this.row = 0; return; } this.row++; this.tally('tasks'); if (e.id === 'repo') this.tally('repo'); this.count('task'); this.count('taskrow', this.row); });
    g.events.on('crashBill', (e) => { this.club.count('bill', e.bill); if (e.medal >= 2) this.count('silver'); if (e.medal >= 3) { this.count('gold'); this.count('star3'); } });
    g.events.on('runStart', () => { this.club.reset(); this.downs = this.foes = this.sweepN = 0; this.sweepT = this.boomT = this.tank.t = -99; this.fell.length = 0; this.flats.length = 0; this.hot = false; });
    g.events.on('runEnd', () => this.over());
  }
  private get m(): ModesLike | undefined { return this.g.modes as unknown as ModesLike | undefined; }
  private get roaming(): boolean { const m = this.m; return m?.view.mode === 'roam' && (m.event?.id ?? 'roam') === 'roam'; }
  /** In the middle of a crash everything breaks by itself: that is not traffic any more. */
  private get crashing(): boolean { const m = this.m; return m?.view.mode === 'pileup' && !/cruise|arrive/.test(m.view.crash?.phase ?? ''); }

  // ---------------------------------------------------------------- what happens
  /** In the Bowl and in the middle of a crash the chain runs unseen and nobody banks: "Bank one chain of 150,000" is not done there. */
  private banked(points: number): void { if (this.m?.view.mode === 'arena' || this.crashing) return; this.count('bank', points); if (this.roaming) this.count('roamchain', points); if (this.m?.event?.id === 'rush') this.count('rush', this.g.score.total); }
  private wreck(e: EventMap['wreck']): void {
    const g = this.g, v = e.victim, now = g.time.now; if (v.id === PLAYER) { this.downs++; return; } if (e.by !== PLAYER) return; const mode = this.m?.view.mode;
    if (v.kind === 'traffic') { if (!this.crashing) { this.tally('traffic'); this.count('traffic', 1, v.def.id); } } else { const who = this.foe(v); if (e.cause === 'setpiece') this.club.count('pieceon', 1, who); this.count('rival', 1, who); if (mode === 'race') this.count('racerivals', ++this.foes); if (mode === 'arena') this.count('arenawreck'); }
    this.sweepN = now - this.sweepT <= SWEEP.gap ? this.sweepN + 1 : 1; this.sweepT = now; this.count('sweep', this.sweepN);
    { const T = this.tank, p = e.pos; this.fell.push({ t: now, x: p.x, z: p.z }); if (this.fell.length > 16) this.fell.shift(); if (now - T.t < 2 && !this.crashing && Math.hypot(p.x - T.x, p.z - T.z) < T.r) this.club.count('tanker', ++T.n); }
    if (now - this.boomT < BOOM && has(g.vehicles.player, 'donotsmoke')) this.count('blast');
  }
  /** Which rival sits in this car: 'dex'. */ private foe(v: Vehicle): string { const L = (this.g.rivals as unknown as { list?: { vehicle: Vehicle; key?: string }[] } | undefined)?.list; return L?.find((r) => r.vehicle === v)?.key ?? ''; }
  /** Over the line. The place is final. */
  private home(place: number): void {
    const m = this.m, e = m?.event, won = place === 1; if (!m || m.view.mode !== 'race' || m.view.phase !== 'play') return; if (e?.duel) { if (won) { this.tally('duels'); this.count('duel'); } return; }
    const type = e?.race?.type, ring = RING.has(e?.id ?? ''); if (won) { this.tally('wins'); this.club.count('win', 1); } if (place <= 3) { this.count('podium'); if (ring) this.count('ringpodium'); } if (!won) return;
    this.count('star3'); if (ring) this.count('ringwin'); if (type === 'circuit') { this.count('circuit'); if (!this.downs) this.count('cleancircuit'); } if (type === 'sprint' && this.hot) this.count('hotsprint');
  }
  /** A run is over and its result is known. Races were counted at the line, crashes with their bill. */
  private over(): void {
    const r = this.m?.result; if (!r || r === this.booked) return; this.booked = r;
    if (r.mode === 'arena') { if (r.place <= 3) this.count('arenatop'); if (r.place === 1) { this.count('arenawin'); if (!this.downs) this.count('arenaclean'); } }
    if (r.stars >= 3 && (r.mode === 'arena' || r.mode === 'roam')) this.count('star3');
    this.report(r.unlocked);
  }
  /** Every step while playing: what the car itself has counted (vehicle/sim.ts `did`). */
  step(): void {
    const v = this.g.vehicles.player as Car, s = this.seen, D = v?.did; if (!D) return; if (v !== this.car) { this.car = v; s.flat = D.flat; s.nose = D.nose; s.loot = D.loot; s.treat = D.treat; s.slip = v.slipsUsed; return; }
    if (D.flat > s.flat) { const now = this.g.time.now; this.count('flat', D.flat - s.flat); for (let i = s.flat; i < D.flat; i++) this.flats.push(now); while (this.flats.length && now - this.flats[0] > ROW) this.flats.shift(); this.count('flatrow', this.flats.length); } s.flat = D.flat;
    if (D.nose > s.nose) this.count('nose', D.nose - s.nose); s.nose = D.nose; if (D.loot > s.loot) this.count('loot', D.loot - s.loot); s.loot = D.loot; if (D.treat > s.treat) this.count('treat', D.treat - s.treat); s.treat = D.treat;
    if (v.slipsUsed > s.slip) this.count('slip', v.slipsUsed - s.slip); s.slip = v.slipsUsed;
  }

  // ---------------------------------------------------------------- counting
  private tally(k: Tally): void { const d = this.g.save.d; (d.tally ??= {})[k] = (d.tally[k] ?? 0) + 1; this.g.save.touch(); for (const u of checkUnlocks(this.g.save)) if (u.kind === 'car') this.news.push(u.text); }
  /** n more of this (or a try worth n, for goals that want it in one go), for the vehicle being driven. */
  private count(on: Count, n = 1, what = ''): void {
    this.club.count(on as ClubCount, n, what); const g = this.g, d = g.save.d, id = g.vehicles.player.def.id, G = GOALS[id]; if (!G || !(n > 0)) return;
    for (let i = 0; i < 3; i++) {
      const q = G[i]; if (q.on !== on) continue; const L = ((d.goals ??= {})[id] ??= [0, 0, 0]), was = L[i]; if (was >= q.need) continue;
      L[i] = Math.min(q.need, Math.round((q.best ? Math.max(was, n) : was + n) * 100) / 100); if (L[i] === was) continue; g.save.touch(); if (L[i] < q.need) continue;
      d.scrap += GOAL_PAY[i]; if (prizeWon(d.goals, id)) this.news.push(`NEW PAINT: ${PRIZE_PAINT[id].name.toUpperCase()}`);
    }
  }
  /** Lines for a results screen, each of them once. */
  report(into: string[]): void { for (const t of this.take()) if (!into.includes(t)) into.push(t); }
  take(): string[] { const n = this.news; this.news = []; return n; }
  /** A new run: what was earned before it is old news. */
  reset(): void { this.news.length = 0; }

  // ---------------------------------------------------------------- what the interface asks
  list(): CarCard[] {
    const d = this.g.save.d; for (let k = 0; k < CARS.length; k++) {
      const c = CARS[k], o = this.cards[k]; o.owned = d.owned.includes(c.id); if (o.owned || c.level <= 1) o.unlock = null;
      else { const u = (o.unlock ??= { text: '', have: 0, need: 1 }); u.text = c.task?.text ?? `Reach level ${c.level}`; u.need = c.task?.need ?? c.level; u.have = Math.min(u.need, c.task ? c.task.have(d) : d.level); }
      for (let i = 0; i < 3; i++) { const q = o.goals[i]; q.have = Math.floor(goalHave(d.goals, c.id, i) * 10) / 10; q.done = goalDone(d.goals, c.id, i); } o.paint!.earned = prizeWon(d.goals, c.id);
    } return this.cards;
  }
  bestFor(event: string): string | null {
    const own = this.g.save.d.owned, first = (...ids: string[]): string | null => ids.find((id) => own.includes(id)) ?? null;
    if (event.startsWith('duel-')) return first('oldflame'); if (event.startsWith('crash')) return first('premium', 'nightbus'); if (event.startsWith('arena')) return first('ballast', 'highchair');
    if (event === 'rush') return first('tusk'); if (event === 'roam') return first('lastsupper', 'meter'); if (RING.has(event)) return first('vesper'); if (DIRT.has(event)) return first('dunerat', 'highchair');
    const r = racesOf(this.g.world).byId.get(event)?.race; if (!r) return null; if ((r.pursuit ?? 0) >= 2) return first('towtruck'); return r.type === 'sprint' ? first('oldflame', 'vesper') : r.type === 'circuit' ? first('pico') : null;
  }
}
