/**
 * MODES: what a run is. One small state machine (intro, countdown, play, outro, results) that all four modes share, and one set of
 * rules per mode (race.ts, arena.ts, pileup.ts, roam.ts). What can be started is data: events.ts.
 *
 * Contract with game.ts: startRun() resets every system, then calls start(); the outro ends with g.endRun(); leaving to the menu
 * needs no call, the next frame notices that nobody is playing and tidies up. Nothing here awaits or loads: a restart is the same
 * code path as a start, minus the opening shot.
 *
 * Order matters: this runs after input and before vehicles, so it may hold cars on the grid and take the wheel after the flag.
 */
import type { Game, Goal, IModes, ModeView, RunResult, Standing } from '../core/contracts';
import type { ModeId, V3, Vehicle } from '../core/types';
import { applyRun, CARS, eventOpen, payHalfway, rewardFor } from '../tasks/economy';
import { clamp, lerp } from '../core/math';
import { eventById, FREE, pickEvent, RUSH, rushFor, type EventDef } from './events';
import { crashEvent } from './crash/event';
import { Honour } from './honour';
import { RoadRecords } from './records';
import { headline, Voice, type Cue, type Tone } from './voice';
import { Race } from './race';
import { Arena } from './arena';
import { PileUp } from './pileup';
import { Roam, type Offer } from './roam';
import { Columns } from './columns';
import { Challenge, type StartLine } from './challenge';
import { Burnout, LAUNCH, type Start } from './nitro';
import { onPier, racesOf } from './races';
import { drivenByHand } from './lead';
import { Light } from './light';
import { has, HOT } from '../vehicle/talents';

export interface Spot { pos: V3; heading: number; speed: number }
export interface Rules {
  /** Everybody lines up and waits for the lights. */ readonly grid: boolean;
  /** Seconds between the flag and the results. */ readonly outro: number;
  begin(e: EventDef, again: boolean): void;
  /** Lights out. `launch` = speed the player's start earned. */ go?(launch: number): void;
  step(dt: number): void;
  /** Once per frame while the run lives. */ frame?(realDt: number, alpha: number, dt: number): void;
  /** The flag has dropped: bank, wave, let go. */ flag?(): void;
  result(r: RunResult): void;
  clear(): void;
  /** Where a wrecked or lost player gets back in. */ spot(): Spot;
  /** Where the player comes out when this run is left for free roam. Without it: where free roam was left. */ wayOut?(): { pos: V3; heading: number } | null;
  /** Seconds a wreck is shown before that happens by itself. Infinity = never. */ readonly wreckShow: number;
}

const INTRO = 2.1, COUNT = 3, QUICK = 1.45; // QUICK: how much faster the lights run on a restart
const blankView = (): ModeView => ({ mode: 'roam', title: '', phase: 'results', countdown: 0, timeLeft: null, timeUsed: 0, lap: 0, laps: 0, place: 0, racers: 1, standings: [], objective: '' });
interface Held { v: Vehicle; x: number; z: number; boost: number; wait: number }

export class Modes implements IModes {
  readonly id = 'modes'; readonly view: ModeView = blankView(); result: RunResult | null = null;
  event: EventDef = eventById(RUSH)!;
  readonly voice: Voice; readonly records: RoadRecords; readonly honour: Honour; readonly columns: Columns; readonly challenge: Challenge; readonly burnout = new Burnout(); readonly light: Light;
  /** What the player did in this run. */ readonly tally = { wrecks: 0, smashes: 0, bestChain: 0, houses: 0 };
  /** A run is under way (it may be paused). */ live = false;
  /** This start interrupted free roam / came from a menu rather than from a retry. */ fromRoam = false; fromMenu = false; /** The running event was started out of free roam (a ring, a duel, the map). Its retries count as well. */ private born = false;
  /** How the last start went, for the HUD and tests. */ start_: Start = 'none';
  private rules: Record<ModeId, Rules>; private cur: Rules; private held: Held[] = []; private heldN = 0;
  private t = 0; private rate = 1; private outT = 0; private seen = new Set<string>(); private opening: { cue: Cue; tone: Tone } | null = null; private turned = false;
  private launched = false; private shotOn = false; private zero: V3 = { x: 0, y: 0, z: 0 }; private tv: V3 = { x: 0, y: 0, z: 0 }; private puff = 0; private parkT = 0;

  // ------------------------------------------------------------------ one free roam, however often it is interrupted
  /** The free roam that was left for a crash, a race or the menu: its points, and where the player was. */ private session: { score: number; /** Diamonds. */ cells?: number; pos: V3; heading: number; broken: number[] } | null = null; private carried = 0; private returning = false; private broken: number[] = [];
  /** A free roam is waiting and driveOn() gives it back. */ get roamWaiting(): boolean { return !!this.session && !(this.live && this.event.id === FREE); }
  /** What the free roam that is going on has brought so far, over all its parts. `scrap` and `fame` are marks: what the save held when this part began. */
  private drive = { best: 0, wrecks: 0, smashes: 0, houses: 0, scrap: 0, fame: 0, found: 0, scrap0: 0, fame0: 0, found0: 0, level0: 1, owned: [] as string[], news: [] as string[] };
  private part(fresh: boolean): void { const D = this.drive, d = this.g.save.d; if (fresh) { D.best = D.wrecks = D.smashes = D.houses = D.scrap = D.fame = D.found = 0; D.news.length = 0; D.level0 = d.level; } D.owned = d.owned.slice(); D.scrap0 = d.scrap; D.fame0 = d.notoriety; D.found0 = d.found.length; }
  /** One part of the drive is over: book what it brought. */
  private count_(r: RunResult, /** What is new will be shown by the results of the next run: not here as well. */ later = false): void {
    const D = this.drive, d = this.g.save.d, T = this.tally, G = this.g.tasks as unknown as { garage?: { take(): string[] } }, tell = (t: string): void => { if (!D.news.includes(t)) D.news.push(t); };
    D.best = Math.max(D.best, T.bestChain); D.wrecks += T.wrecks; D.smashes += T.smashes; D.houses += T.houses; D.scrap += d.scrap - D.scrap0; D.fame += d.notoriety - D.fame0; D.found += d.found.length - D.found0; for (const t of r.unlocked) tell(t); for (const t of G.garage?.take() ?? []) tell(t); if (!later) for (const id of d.owned) if (!D.owned.includes(id)) tell(`NEW CAR: ${CARS.find((c) => c.id === id)?.name ?? id.toUpperCase()}`); this.part(false);
  }
  /** QUIT in free roam. Closes it like leave(), and hands over what the whole drive has brought. Null = nothing worth showing. The session stays: driveOn() goes on with it. */
  leaveRoam(): RunResult | null {
    if (!this.live || this.event.id !== FREE) return null; const d = this.g.save.d; this.leave(); const D = this.drive, r = this.blank(); this.view.phase = 'results';
    Object.assign(r, { title: 'Splinter Bay', score: this.session?.score ?? 0, bestChain: D.best, wrecks: D.wrecks, smashes: D.smashes, houses: D.houses, scrap: Math.max(0, D.scrap), notoriety: Math.max(0, D.fame), unlocked: [...(d.level > D.level0 && !D.news.some((t) => /^LEVEL /.test(t)) ? [`LEVEL ${d.level}`] : []), ...D.news], found: D.found, level: d.level, left: true, records: [], headline: D.wrecks ? `${D.wrecks} ${D.wrecks > 1 ? 'CARS' : 'CAR'} FEWER IN TOWN` : 'A QUIET DRIVE' });
    if (r.score < 1 && !r.wrecks && !r.smashes && !r.scrap && !r.found && !r.unlocked.length) return null; return (this.result = r);
  }
  /** The next free roam is a new one. For tools and tests. */ forget(): void { this.session = null; this.carried = 0; this.goal_ = null; if (this.live && this.event.id === FREE) this.live = false; }
  private goal_: Goal | null = null;
  /** Where the player chose to go. Nothing clears it but arriving, choosing again, or setGoal(null). */ get goal(): Goal | null { return this.goal_; }
  setGoal(g: Goal | null): void { this.goal_ = g ? { ...g, pos: { ...g.pos } } : null; this.roam.aimAt(); }
  /** Something can be started right here with 'flash' or 'confirm'. */ get offer(): Offer | null { return this.live && this.event.id === FREE ? this.roam.offer : null; }
  /** Called when a free roam begins. Coming back from an event it goes on where it stopped, and what was broken stays broken; from the menu it is a new one. */
  takeSession(): { pos: V3; heading: number } | null {
    const s = this.returning ? this.session : null; this.returning = false; this.session = null; if (s) (this.g.props as unknown as { clear?: (l: readonly number[]) => void }).clear?.(s.broken); else this.goal_ = null; this.carried = s?.score ?? 0; this.part(!s); (this.g.score as unknown as { carry?: (n: number, cells?: number) => void }).carry?.(this.carried, s?.cells); this.broken = s?.broken ?? []; return s;
  }
  readonly roam: Roam;
  readonly raceRules: Race;
  constructor(readonly g: Game) {
    this.voice = new Voice(g); this.records = new RoadRecords(g); this.honour = new Honour(g); this.columns = new Columns(g); this.challenge = new Challenge(this); this.light = new Light(g, () => this.live && this.event.id === FREE); this.raceRules = new Race(this);
    this.rules = { race: this.raceRules, arena: new Arena(this), pileup: new PileUp(this), roam: (this.roam = new Roam(this)) }; this.cur = this.rules.roam;
    g.events.on('wreck', (e) => { if (this.live && e.by === 1 && e.victim.kind !== 'player') this.tally.wrecks++; });
    g.events.on('smash', (e) => { if (this.live && e.instigator === 1) this.tally.smashes++; });
    g.events.on('houseDown', (e) => { if (this.live && e.by === 1) this.tally.houses++; });
    g.events.on('chainBank', (e) => { if (this.live) this.tally.bestChain = Math.max(this.tally.bestChain, e.total); });
  }

  // ------------------------------------------------------------------ starting and stopping
  start(mode: ModeId, eventId?: string): void {
    const g = this.g, v = this.view, e = mode === 'pileup' ? crashEvent(eventId) : mode === 'race' ? this.raceEvent(eventId) : rushFor(pickEvent(mode, eventId), g.save?.d?.stats?.runs ?? 9), was = g.ui?.screen; this.reset(); this.fromMenu = was !== 'hud' && was !== 'pause' && was !== 'results'; /* every screen where something new is chosen: events, crash sites, map, garage */
    const again = (e === this.event || (e.id === RUSH && this.event.id === RUSH)) && this.seen.has(e.id), rules = this.rules[e.mode]; this.cur.clear(); this.honour.stop(); this.columns.hide(); this.cur = rules; this.event = e;
    this.result = null; this.tally.wrecks = this.tally.smashes = this.tally.bestChain = this.tally.houses = 0; this.records.reset(); this.voice.reset(); this.heldN = 0; this.opening = null; this.turned = false; this.start_ = 'none'; this.burnout.reset(); this.launched = true; this.waiting = false; this.outT = 0; this.shotOn = false;
    v.mode = e.mode; v.title = e.name; v.countdown = 0; v.startHint = undefined; v.missed = null; this.revving = false; v.timeLeft = e.time ?? null; v.timeUsed = 0; v.lap = v.laps = v.place = 0; v.racers = 1; v.standings.length = 0; v.objective = ''; v.next = v.route = v.path = v.aim = v.left = v.nextName = undefined; v.turn = v.turn2 = v.then = null; v.around = v.lost = false; v.race = null;
    g.rivals.clear(); (g.vehicles as { autoReset?: boolean }).autoReset = false; // getting unstuck is the mode's business (respawn.ts): on the course, not on the nearest road
    g.tasks.enabled = !!e.jobs; g.traffic.setEnabled(true); g.traffic.density = e.traffic;
    if (e.id === FREE) this.light.roam(); else this.light.event(e); // what time it is and what the weather does: light.ts
    rules.begin(e, again); this.seen.add(e.id); this.live = true;
    if (!again || this.fromRoam) this.born = this.fromRoam; this.fromRoam = false; if (rules.grid) { this.launched = false; this.rate = again ? QUICK : 1; const quick = again || !!e.here; this.t = quick ? 0 : INTRO; v.phase = quick ? 'countdown' : 'intro'; v.countdown = COUNT; if (this.g.save.d.stats.runs < 12) v.startHint = this.hand ? 'GAS: NEEDLE IN THE GREEN AT GO' : 'HOLD DRIFT, LET GO ON GO'; /* on the bar of the rev counter */ } else v.phase = 'play';
  }
  /** startRun() resets every system just before start(). A run that was still going is closed here, while its score can still be read. */
  reset(): void { if (!this.live) return; this.fromRoam = this.event.id === FREE && this.g.playing; /* a running free roam, whatever screen the button was on; not one that was quit to the menu */ this.leave(true); }
  /** Leaves the run without results (menu, or a restart half way). What was earned by breaking things is still paid. */
  stop(): void { if (this.live) this.leave(); this.view.phase = 'results'; }
  /** `later`: another run begins at once, so what is unlocked now is told with its results, not in the middle of it. */
  private leave(later = false): void {
    if (!this.returning) this.here();
    const g = this.g, sec = this.view.timeUsed, roam = this.event.id === FREE, had = roam ? this.carried : 0; if (roam) { this.light.leave(); g.score.bank(true); this.session = { score: g.score.total, cells: g.score.mayhem, ...this.roam.where(), broken: this.broken }; } this.live = false; this.records.leave(); this.cur.clear(); this.columns.hide(); g.tasks.enabled = false; g.ui?.hint(null);
    if (this.shotOn) { this.shotOn = false; g.camera.mode = 'chase'; g.camera.cut(); }
    const r = this.blank(); if (this.view.phase !== 'intro') payHalfway(g.save, r, sec, { had, duel: !!this.event.duel, eventId: this.event.mode === 'roam' ? this.event.id : undefined, later, unread: !roam });
    if (roam) this.count_(r, later);
  }
  private blank(): RunResult & { houses: number } { const T = this.tally; return { houses: T.houses, mode: this.event.mode, title: this.event.name, place: 0, score: this.g.score.total, bestChain: Math.max(T.bestChain, 0), wrecks: T.wrecks, smashes: T.smashes, scrap: 0, notoriety: 0, stars: 0, records: [...this.records.won], unlocked: [], headline: '' }; }
  /** Every race on this map, easiest first: ours, those of the districts, and city races from the course maker. EventDef.race holds the checkpoints. */
  get races(): readonly EventDef[] { return racesOf(this.g.world).all; }
  /**
   * For NEXT RACE on the results: among the open ones not won yet and hardly harder than the easiest of them, something different from the race just driven:
   * another part of the city first, then another kind, then another light. A newcomer's second race is a circuit or a sprint, by day, on wide roads and not
   * downtown. Races in any order come after three finished ones, and nobody has to find the end of the pier in their first five.
   */
  get nextRace(): string | undefined {
    const L = this.races, d = this.g.save.d, W = this.g.world, done = L.filter((e) => d.events[e.id]?.place).length; if (this.event.id === 'rush' && !done) return L.find((e) => eventOpen(d, e.id))?.id; /* nobody has raced yet: the results of the first Midnight Rush point there */ if (this.event.mode !== 'race') return undefined;
    const suits = (e: EventDef): boolean => !(done < 3 && e.race?.type === 'scramble') && !(done < 5 && e.race && onPier(e.race)), all = L.filter((e) => e.id !== this.event.id && eventOpen(d, e.id)), open = all.some(suits) ? all.filter(suits) : all, fresh = open.filter((e) => (d.events[e.id]?.stars ?? 0) < 3); if (!open.length) return undefined;
    const unseen = fresh.filter((e) => !d.events[e.id]), F = unseen.length ? unseen : fresh, /* first the ones never driven */ pool = F.length ? F.filter((e) => e.level <= F[0].level + 2) : open, now = this.event.race, part = (e: EventDef): string => (e.race ? W.districtAt(e.race.start.x, e.race.start.z) : e.district), day = (e: EventDef): boolean => e.hour > 6.5 && e.hour < 19; let best = pool[0], bs = -1;
    for (const e of pool) { const second = done <= 1 ? (day(e) ? 3 : 0) + (part(e) !== 'glasshouse' ? 6 : 0) : 0, s = second + (part(e) !== part(this.event) ? 4 : 0) + (e.race?.type !== now?.type ? 2 : 0) + (day(e) !== day(this.event) ? 1 : 0); if (s > bs) { bs = s; best = e; } } return best.id; // the list is in ladder order, so the easiest one wins a tie
  }
  /** Start lines for the map in free roam. */ get starts(): readonly StartLine[] { return this.challenge.starts; }
  private raceEvent(id?: string): EventDef { const R = racesOf(this.g.world), d = this.challenge.event(id) ?? (id?.startsWith('duel-') ? this.challenge.event(this.challenge.arrange(id.slice(5) as never) ?? undefined) : undefined); return d ?? R.byId.get(id ?? '') ?? R.all[0]; }
  /** After an event: back to the free roam it was started from, with its points and its place. Without one: a new free roam right here. */
  /** A race that came from the menu: free roam goes on where it was driven, not where the roam before it ended. */
  private here(): void { const v = this.g.vehicles.player; if (!this.session || this.event.mode !== 'race' || this.born) return; Object.assign(this.session.pos, v.pos); this.session.heading = Math.atan2(-v.fwd.x, -v.fwd.z); }
  driveOn(): void {
    const v = this.g.vehicles.player; if (this.live) this.here();
    this.session ??= { score: 0, pos: { ...v.pos }, heading: Math.atan2(-v.fwd.x, -v.fwd.z), broken: [] }; const at = this.live ? this.cur.wayOut?.() : null; if (at) Object.assign(this.session, at); this.returning = true; this.g.startRun('roam', FREE); }
  /** The street as it is now, for the way back. startRun() puts everything up again before anybody is asked. (Hour and weather: light.ts.) */
  noteStreet(): void { const b = (this.g.props as unknown as { broken?: readonly number[] }).broken; if (b && (b !== this.street || b.length !== this.broken.length)) { this.street = b; this.broken = b.slice(); } }
  /** The list noteStreet() saw last: a hole that made room for a new one leaves the length as it was, but it is another list then. */ private street: readonly number[] | null = null;
  /** Midnight Rush from wherever you are in free roam. */
  rush(): void { if (this.live && this.event.id === FREE) this.g.startRun('roam', RUSH); }

  // ------------------------------------------------------------------ tools for the rules
  say(cue: Cue, tone: Tone, gap = 0, p?: string, sub?: string): boolean { return this.voice.say(cue, tone, gap, p, sub); }
  /** Said as soon as the picture is up. */ open(cue: Cue, tone: Tone): void { this.opening = { cue, tone }; }
  /** Row i of the leaderboard, made once and then reused. */
  row(i: number): Standing { const S = this.view.standings; return (S[i] ??= { id: 0, name: '', color: 0, place: i + 1, score: 0, you: false, out: false }); }
  hold(v: Vehicle, x: number, z: number): void { const h = (this.held[this.heldN] ??= { v, x: 0, z: 0, boost: 0, wait: 0 }); this.heldN++; h.v = v; h.x = x; h.z = z; h.boost = v.boost; h.wait = v.kind === 'player' ? 0 : this.g.rng.range(0.02, 0.3); }
  place(v: Vehicle, s: { pos: V3; heading: number }, speed: number): void { this.g.vehicles.place(v, s.pos, s.heading, speed, true); }
  get spot(): Spot { return this.cur.spot(); }
  get wreckShow(): number { return this.cur.wreckShow === Infinity ? Infinity : this.live && this.view.phase === 'play' ? this.cur.wreckShow : this.view.phase === 'outro' ? 1.4 : Infinity; }
  private skip = false;
  /** The run is decided. Slow motion, camera, honours; results follow by themselves. */
  flag(): void {
    const g = this.g, v = this.view; if (v.phase !== 'play') return; v.phase = 'outro'; this.outT = 0; v.next = v.route = v.path = v.aim = v.left = v.nextName = undefined; v.turn = v.turn2 = v.then = null; v.around = v.lost = false; this.columns.hide(); g.tasks.cancel(); g.tasks.enabled = false; g.ui.hint(null);
    g.score.bank(true); this.records.leave(); this.cur.flag?.();
  }

  // ------------------------------------------------------------------ every step
  fixedUpdate(dt: number): void {
    const g = this.g, v = this.view;
    drivenByHand(this.hand); if (!g.playing || !this.live) { this.honour.step(dt); return; }
    if (g.input.pressed('flash') || g.input.pressed('horn')) this.honk(); if (this.opening) { const o = this.opening; this.opening = null; this.say(o.cue, o.tone); }
    if (v.phase === 'intro') { this.pin(dt, 0); if ((this.t -= dt) <= 0 || g.input.pressed('confirm') || g.input.pressed('bank') || g.input.fresh()) this.lights(); return; }
    if (v.phase === 'countdown') { this.count(dt); return; }
    if (v.phase === 'outro') { if (v.mode === 'roam') { this.skip ||= g.input.pressed('confirm') || g.input.pressed('bank'); (g.input as unknown as { flush?(): void }).flush?.(); } /* time is up: no button does anything any more, but one press still closes the picture */ if (this.honour.mode !== 'off') this.honour.step(dt); this.cur.step(dt); return; }
    if (v.phase !== 'play') return;
    v.timeUsed += dt; if (this.heldN) this.pin(dt, v.timeUsed); if (this.revving) this.rev(dt); if (this.waiting && g.input.drive.throttle > 0.3) { this.waiting = false; const p = g.vehicles.player; if (v.timeUsed < 4 && !p.wrecked && p.sinceHit > v.timeUsed) this.push(LAUNCH.none); /* the push off the line is for a car that still stands on it: one that has been run into drives off like any other */ }
    const L = this.event.later; if (L && !this.turned && v.timeUsed > L.at) { this.turned = true; g.sky.setWeather(L.weather, 14); this.say('weather', 'cool', 2); }
    if (!v.crash || v.crash.phase === 'cruise') this.records.step(dt); this.cur.step(dt);
  }
  /** For modes with a clock: counts down, warns, and drops the flag. Returns true when time is up. */
  clock(dt: number): boolean {
    const v = this.view, g = this.g; if (v.timeLeft === null) return false; const was = v.timeLeft; v.timeLeft = Math.max(0, was - dt);
    if (was > 10 && v.timeLeft <= 10) this.say('tenSeconds', 'hot'); if (v.timeLeft <= 5 && v.timeLeft > 0 && Math.ceil(was) !== Math.ceil(v.timeLeft)) g.audio.play('countdown');
    const up = was > 0 && v.timeLeft <= 0; if (up && v.mode === 'roam') g.score.bank(true); /* Midnight Rush: what is open is banked at 0:00, and that is the score */ return up;
  }

  // ------------------------------------------------------------------ the start
  /** The driver has the pedals: GAS revs the engine on the line. Robots and "Automatic driving" start with DRIFT. */ private get hand(): boolean { const g = this.g; return g.settings?.v?.autoDrive === false && !g.input.override; }
  /** By hand and no gas at GO: it begins with the first press. */ private waiting = false;
  private lights(): void { const g = this.g; this.view.phase = 'countdown'; this.t = 0; this.shotOn = false; g.camera.mode = 'chase'; g.camera.cut(); }
  private count(dt: number): void {
    const v = this.view, g = this.g, was = v.countdown, hand = this.hand, held = hand ? g.input.drive.throttle > 0.3 : g.input.drive.drift; if (hand) this.burnout.gas(dt, held, this.rate); else this.burnout.spin(dt, held, v.countdown / this.rate, COUNT / this.rate); v.tooEarly = this.burnout.early;
    if (was === COUNT) g.audio.play('countdown'); v.countdown = Math.max(0, was - dt * this.rate); if (v.countdown > 0 && Math.ceil(was) !== Math.ceil(v.countdown)) g.audio.play('countdown');
    this.pin(dt, 0); if (v.countdown > 0) return;
    v.phase = 'play'; v.startHint = undefined; v.tooEarly = false; g.audio.play('go'); // whatever fell over on the grid does not count
    const p = g.vehicles.player, bar = p.boost; g.score.reset?.(); p.boost = bar; this.tally.wrecks = this.tally.smashes = this.tally.bestChain = this.tally.houses = 0; if (hand) { const s = this.burnout.goGas(held); this.launch(s, !held); this.launched = true; this.waiting = !held; this.revving = false; return; } const how = this.burnout.go(held); this.launch(how ?? 'none'); this.launched = how !== null; this.revving = held;
  }
  /** The button that revs is also the handbrake. Whoever still holds it at GO does not brake with it: it does nothing until it has been let go once. Up to a moment after GO that still counts as a start. */
  private revving = false; private revRaw = false; private revFrame = -1;
  private rev(dt: number): void {
    const g = this.g, d = g.input.drive, f = g.time.frame; if (f !== this.revFrame || g.input.override) { this.revFrame = f; this.revRaw = d.drift; } /* polled once per picture, and a picture may have two steps */ d.drift = false; g.vehicles.player.input.drift = false; if (!this.revRaw) this.revving = false;
    if (this.launched) return; const how = this.burnout.late(dt, this.revRaw); if (how) { this.launched = true; if (how !== 'none') this.launch(how); }
  }
  private honk(): void { const g = this.g, p = g.vehicles.player; g.events.emit('honk', { v: p }); (g.traffic as { makeWay?: (v: Vehicle) => void }).makeWay?.(p); }
  private launch(how: Modes['start_'], /** Nobody is on the gas: no push yet. */ still = false): void {
    const g = this.g, p = g.vehicles.player, first = this.view.timeUsed === 0; this.start_ = how; const speed = LAUNCH[how], car = p as Vehicle & { shotMode?: boolean; slipReady?: number };
    if (how === 'perfect' && has(p, 'hotstart')) { if (car.shotMode) (car as { freeShot?: number }).freeShot = HOT.shot; else { p.boostMax += HOT.bar; p.boost = p.boostMax; } g.events.emit('toast', { text: 'HOT START', sub: car.shotMode ? 'One shot on the house' : 'A longer bar, and it is full', tone: 'good' }); }
    g.events.emit('raceStart', { how });
    if (how === 'perfect') { if (car.shotMode) car.slipReady = 4; else p.boost = Math.min(p.boostMax, p.boost + 0.5); g.score.addMayhem(0.25); this.say('perfect', 'good'); g.audio.play('applause', { vol: 0.7 }); g.camera.addShake(0.35); g.haptics.pulse(0.8, 60); } else if (how === 'good') { p.boost = Math.min(p.boostMax, p.boost + 0.2); this.say('good', 'good'); } else if (how === 'early') this.say('keen', 'bad');
    if (first) { for (let i = 0; i < this.heldN; i++) if (this.held[i].v === p) this.held[i].wait = 0; this.cur.go?.(speed); }
    if (!still) this.push(speed);
  }
  private push(speed: number): void { const p = this.g.vehicles.player, have = p.vel.x * p.fwd.x + p.vel.z * p.fwd.z; if (speed > have) { this.tv.x = p.fwd.x * speed; this.tv.y = p.vel.y; this.tv.z = p.fwd.z * speed; p.body.setLinvel(this.tv, true); } }
  /** Keeps cars on their painted boxes while the engines howl. After GO rivals leave one by one, as fast as they noticed. */
  private pin(_dt: number, after: number): void {
    const g = this.g; let n = 0;
    for (let i = 0; i < this.heldN; i++) {
      const h = this.held[i], v = h.v; if (after > 0 && after >= h.wait) continue; if (g.vehicles.byId(v.id) !== v) continue; if (n !== i) { this.held[i] = this.held[n]; this.held[n] = h; } n++;
      const b = v.body; b.linvel(this.tv); this.tv.x = this.tv.z = 0; this.tv.y = Math.min(0, this.tv.y); b.setLinvel(this.tv, true); b.setAngvel(this.zero, true); b.translation(this.tv); this.tv.x = h.x; this.tv.z = h.z; b.setTranslation(this.tv, true);
      if (v.boosting || v.boost < h.boost) v.boost = h.boost; if (v.kind === 'player') { g.input.drive.boost = false; v.input.boost = false; }
    }
    if (after > 0) this.heldN = n;
  }
  /** Wheels spin on the grid. */
  postPhysics(dt: number): void {
    if (!this.live || this.view.phase !== 'countdown') return; const g = this.g; this.puff -= dt; const smoke = this.puff <= 0; if (smoke) this.puff = 0.09;
    for (let i = 0; i < this.heldN; i++) {
      const v = this.held[i].v, gas = v.kind === 'player' ? this.burnout.rev * 1.3 : this.view.countdown < 1.6 ? 1 : 0; if (gas < 0.4) continue; v.rig.spin[2] += 38 * dt * gas; v.rig.spin[3] += 38 * dt * gas;
      if (smoke && (i + ((this.view.countdown * 11) | 0)) % 2 === 0) { const s = v.def.track / 2 * (i & 1 ? 1 : -1), z = v.def.half.z * 0.62; this.tv.x = v.pos.x + v.right.x * s - v.fwd.x * z; this.tv.y = v.pos.y + 0.15; this.tv.z = v.pos.z + v.right.z * s - v.fwd.z * z; g.fx.burst('skidsmoke', this.tv, { power: 0.6, count: 1 }); }
    }
  }

  // ------------------------------------------------------------------ every frame
  update(dt: number, realDt: number, alpha = 1): void {
    const g = this.g, v = this.view; if (this.live && !g.playing) { this.leave(); v.phase = 'results'; }
    if (!this.live) { this.afterwards(realDt); return; } if (g.paused) return;
    if (v.phase === 'intro') this.shot(1 - this.t / INTRO); this.cur.frame?.(realDt, alpha, dt); this.columns.update(realDt);
    if (v.phase !== 'outro') return; const was = this.outT; this.outT += realDt;
    if (was < 0.12 && this.outT >= 0.12 && !g.vehicles.player.wrecked) { g.camera.mode = 'orbit'; g.camera.look = { yaw: Math.atan2(g.gfx.camera.position.x - g.vehicles.player.pos.x, g.gfx.camera.position.z - g.vehicles.player.pos.z), pitch: 0.14, dist: 6.6 }; }
    const skip = this.outT > 0.9 && (this.skip || g.input.pressed('confirm') || g.input.pressed('bank')); if (this.outT <= 0.9) this.skip = false; if (this.outT > this.cur.outro || skip) this.finish();
  }
  /** Results are up, or the player went back to the menu. */
  private afterwards(realDt: number): void {
    if (this.honour.mode === 'off') return; const s = this.g.ui.screen; if (s === 'results') { this.parkT = 0; return; } if (this.parkT === 0 || this.honour.mode !== 'park') { this.honour.park(); this.g.rivals.clear(); }
    if ((this.parkT += realDt) > 4) this.honour.stop();
  }
  private finish(): void {
    this.here();
    const g = this.g; g.score.bank(true); const r = this.blank(); this.cur.result(r); r.stars = clamp(Math.floor(r.stars), 0, 3); if (!r.headline) r.headline = headline({ mode: r.mode, place: r.place, stars: r.stars, share: r.mode === 'roam' && this.event.goals ? r.score / this.event.goals[2] : undefined });
    const pay = rewardFor(r, this.view.timeUsed), rec = this.records.won.length; r.scrap = pay.scrap + 15 * Math.min(6, rec); r.notoriety = pay.notoriety + 60 * Math.min(6, rec);
    applyRun(g.save, r, { eventId: this.event.id, seconds: this.view.timeUsed }); this.result = r; this.live = false; this.view.phase = 'results'; this.columns.hide(); if (r.mode !== 'pileup') { /* the picture behind the numbers stands still: the car rolls out, and nothing it was carrying goes on */ this.honour.park(); this.parkT = 0; (g.powerups as unknown as { cancel?(): void }).cancel?.(); } g.endRun();
  }
  /** The opening: low past the front of the grid, back to your own car. */
  private shot(k: number): void {
    const cam = this.g.gfx?.camera; if (!cam || !this.heldN) return; this.shotOn = true; this.g.camera.mode = 'free'; k = clamp(k, 0, 1); const e = k * k * (3 - 2 * k), p = this.g.vehicles.player; let f = this.held[0].v;
    for (let i = 1; i < this.heldN; i++) { const a = this.held[i].v; if ((a.pos.x - f.pos.x) * p.fwd.x + (a.pos.z - f.pos.z) * p.fwd.z > 0) f = a; }
    const ahead = lerp(8.5, 5.4, e) + Math.max(0, lerp(f.def.half.z, p.def.half.z, e) - 2.6), side = lerp(5.5, 3.1, e), x = lerp(f.pos.x, p.pos.x, e), y = lerp(f.pos.y, p.pos.y, e), z = lerp(f.pos.z, p.pos.z, e);
    cam.position.set(x + p.fwd.x * ahead + p.right.x * side, y + lerp(0.75, 1.15, e), z + p.fwd.z * ahead + p.right.z * side); cam.up.set(0, 1, 0); cam.lookAt(x - p.fwd.x * 2, y + 0.75, z - p.fwd.z * 2); if (cam.fov !== 42) { cam.fov = 42; cam.updateProjectionMatrix(); }
  }
}
export const createModes = (g: Game): Modes => new Modes(g);
