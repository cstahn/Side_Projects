/**
 * SIDE TASKS: little jobs that turn up while you drive, last 15 to 60 seconds and can always be ignored.
 *
 *   const tasks = createTasks(g);        // in the system list after powerups, before vehicles (jobs write v.input)
 *   tasks.offer('cargo')                 // start one now (tests, debug); offer() lets the director choose. Does nothing while one is running.
 *   tasks.cancel()                       // stop quietly and remove everything
 *   tasks.proposal, accept()             // free roam: a job never starts by itself. It is on offer for eight seconds (roam.ts shows it) and starts when accepted.
 *                                        // Races and Midnight Rush have no time for questions: there it simply starts
 *   tasks.collect.register([...])        // billboards, gates and big jumps, see collect.ts. `world.data.collectibles` is picked up by itself.
 *
 * Ids: runaway, cargo, repo, roadboss, domino, showtime, bowling, lightsout.
 * Sends taskStart, taskEnd, toast and record. The winner's points go through score.action('task'), scrap and notoriety straight into the save.
 */
import type { Game, ITasks, SpawnOpts, TaskView } from '../core/contracts';
import type { EventMap, V3, Vehicle } from '../core/types';
import { clamp } from '../core/math';
import { reward } from './economy';
import { allSites } from '../modes/crash/list';
import { Collect } from './collect';
import { Garage } from './garage';
import { FARE, has } from '../vehicle/talents';
import { Gear } from './gear';
import { Job, Scrap, type Finish, type Kit } from './job';
import { LaneDriver, roadPoint, Trail, type Route } from './road';
import { Runaway } from './runaway';
import { Cargo } from './cargo';
import { Repo } from './repo';
import { RoadBoss } from './roadboss';
import { Domino } from './domino';
import { Showtime } from './showtime';
import { Bowling } from './bowling';
import { Blackout, LightsOut } from './lightsout';

export const TASK_IDS = ['runaway', 'cargo', 'repo', 'roadboss', 'domino', 'showtime', 'bowling', 'lightsout'] as const;
export type TaskId = (typeof TASK_IDS)[number];
/** Seconds between the end of one task and the offer of the next. */
export const PACE = { first: [14, 22], roam: [45, 75], firstRace: [38, 52], race: [85, 130], retry: 2.5, patience: 11, memory: 3 } as const;
/** Seconds an offer stands in free roam, and metres to the next corner of a drive with a goal within which nobody asks anything. */
const ASK = 8, CORNER = 120, /** Side jobs begin with this run (counted from 0). */ NEWCOMER = 2;
/** One line for the offer card. */
/** On offer: first what to do, then the joke. */
export const PITCH: Record<TaskId, string> = {
  runaway: 'Wreck the golden car. It is full of scrap.', cargo: 'Drive a parcel to its doors. It ticks.', repo: 'Tow trucks want your car. Lose them or wreck them.', roadboss: 'Beat the record of this road. The road is neutral.',
  domino: 'Wreck a row of cars in one chain. They tailgate.', showtime: 'Do one stunt at the light. The cameras are on.', bowling: 'Push a wrecking ball into ten toilets.', lightsout: 'Knock over street lamps. The grid had it coming.',
};
const RUSH = new Set<string>(['showtime', 'domino', 'lightsout', 'bowling', 'runaway']);
export interface Proposal { id: TaskId; title: string; line: string; reward: string; /** Seconds it still stands. */ left: number }
export const PAY = { points: 1800, perSkill: 1800, scrap: 35, scrapSkill: 35, fame: 160, boost: 0.6, mayhem: 0.5 } as const;

export interface Tasks extends ITasks {
  /** Free roam: the job on offer right now, or null. */ readonly proposal: Proposal | null; /** Take it. False when there is no good place for it any more. */ accept(): boolean;
  readonly collect: Collect; readonly scrap: Scrap; /** Unlock tasks, goals and what the garage shows. Also `g.garage`. */ readonly garage: Garage;
  /** For tests and the debug page. */
  readonly debug: { readonly job: Job | null; readonly wait: number; readonly cars: number; readonly skill: Record<string, number>; readonly history: readonly string[]; finish(won: boolean): void };
}
interface Leaving { v: Vehicle; id: number; driver: LaneDriver | null; t: number }

class TaskSystem implements Tasks, Kit {
  readonly id = 'tasks'; enabled = true;
  /** Others who want to draw with the same toolbox (pursuit trucks in races). */ readonly guests: ((G: Gear, alpha: number) => void)[] = [];
  readonly gear: Gear; readonly trail = new Trail(); readonly collect: Collect; readonly scrap: Scrap; readonly garage: Garage;
  private jobs: Job[]; private job: Job | null = null; private owned = new Map<Vehicle, number>(); private leaving: Leaving[] = [];
  private wait = 18; private overdue = 0; private skills: Record<string, number> = {}; private log: string[] = []; private plays = new Map<string, number>(); private serial = 0; private bored = 0;
  private sinceReset = 9; private sinceBoom = 9; private dirV: V3 = { x: 0, y: 0, z: -1 }; private blackout = new Blackout(); private first = true;

  constructor(readonly g: Game) {
    this.gear = new Gear(g); this.collect = new Collect(g); this.scrap = new Scrap(g); this.garage = new Garage(g);
    this.jobs = [new Runaway(this), new Cargo(this), new Repo(this), new RoadBoss(this), new Domino(this), new Showtime(this), new Bowling(this), new LightsOut(this)]; for (const id of TASK_IDS) this.skills[id] = 0.35;
    const on = <K extends keyof EventMap>(k: K, f: (e: EventMap[K], j: Job) => void) => g.events.on(k, (e) => { if (this.job && g.playing) f(e, this.job); });
    on('wreck', (e, j) => j.wreck?.(e)); on('smash', (e, j) => j.smash?.(e)); on('impact', (e, j) => j.impact?.(e)); on('nearMiss', (e, j) => j.nearMiss?.(e)); on('land', (e, j) => j.land?.(e));
    on('chainBank', (_e, j) => j.bank?.(false)); on('chainLost', (_e, j) => j.bank?.(true)); on('playerWrecked', (_e, j) => j.crashed?.());
    g.events.on('playerReset', () => { this.sinceReset = 0; }); g.events.on('setPieceFired', () => { this.sinceBoom = 0; }); g.events.on('runStart', () => this.fresh());
    g.events.on('runEnd', () => { const j = this.job; this.job = null; j?.end(false); }); // its cars stay on the results picture until the next reset
    this.collect.onHit = (e) => this.job?.hitThing?.(e);
  }

  // ---------------------------------------------------------------- the toolbox for jobs
  /** The road of a Road Boss job that runs or has just ended. Its time is told by the job and by nobody else (modes/records.ts). */
  get bossRoad(): string { return this.job instanceof RoadBoss ? this.job.where : this.g.time.now < this.bossT ? this.bossId : ''; } private bossId = ''; private bossT = -1;
  get race(): boolean { return this.g.modes?.view?.mode === 'race'; }
  skill(id: string): number { return this.skills[id] ?? 0.35; }
  spawn(models: readonly string[], kind: 'rival' | 'traffic', pos: V3, heading: number, o?: SpawnOpts): Vehicle | null {
    const g = this.g, id = models.find((m) => g.vehicles.defs[m] && (!this.gear.on || g.assets.has(g.vehicles.defs[m].model))); if (!id) return null;
    const v = g.vehicles.spawn(id, kind, { x: pos.x, y: pos.y + 0.1, z: pos.z }, heading, o); this.owned.set(v, v.id); return v;
  }
  mine(v: Vehicle | null): v is Vehicle { return !!v && this.owned.get(v) === v.id && this.g.vehicles.byId(v.id) === v; }
  retire(v: Vehicle, driver: LaneDriver | null = null): void {
    if (!this.mine(v)) { this.owned.delete(v); return; } if (this.leaving.some((l) => l.v === v)) return;
    if (this.leaving.length >= 10) this.remove(0); this.leaving.push({ v, id: v.id, driver: v.wrecked ? null : driver, t: 0 });
  }
  clear(p: V3, r: number): boolean { for (const v of this.g.vehicles.list) if (Math.hypot(v.pos.x - p.x, v.pos.z - p.z) < r) return false; return true; }
  onCourse(p: V3): boolean {
    if (!this.race) return true; const m = this.g.modes.view, me = this.g.vehicles.player.pos;
    if (m.route?.length) { let d = 1e9; for (const q of m.route) d = Math.min(d, Math.hypot(q.x - p.x, q.z - p.z)); return d < 45; }
    if (m.next) return (m.next.x - me.x) * (p.x - me.x) + (m.next.z - me.z) * (p.z - me.z) > 0; return true;
  }
  open(r: Route, from: number, to: number): boolean {
    const S = allSites(); if (S.length) for (let d = from; d <= to; d += 9) { r.at(this.g, d, this.probe); const p = this.probe.pos; for (const c of S) if (Math.hypot(c.ring.x - p.x, c.ring.z - p.z) < 20) return false; } return true;
  }
  private probe = roadPoint();
  way(): V3 { const v = this.g.vehicles.player, d = this.dirV, fast = v.speed > 5, x = fast ? v.vel.x : v.fwd.x, z = fast ? v.vel.z : v.fwd.z, l = Math.hypot(x, z) || 1; d.x = x / l; d.z = z / l; return d; }

  // ---------------------------------------------------------------- what others see
  get current(): TaskView | null { return this.job ? this.job.view : null; }
  readonly debug = ((s: TaskSystem) => ({ get job() { return s.job; }, get wait() { return s.wait; }, get cars() { return s.owned.size; }, get skill() { return s.skills; }, get history() { return s.log; }, finish(won: boolean) { if (s.job) s.close({ won, text: won ? 'DONE' : 'NOPE', sub: '' }); } }))(this);
  proposal: Proposal | null = null;
  /** A button that can be seen can be pressed, and a press gets the job. By then the car is somewhere else, so the place is looked for again; if there is none right here, the next hundred metres will do. */
  accept(): boolean { const p = this.proposal ?? (this.gone && this.clock - this.gone.at < 0.7 ? this.gone.p : null); this.proposal = this.gone = null; if (!p || this.job || !this.g.playing) return false; this.taken = { id: p.id, t: 0 }; this.board(0); return true; }
  private taken: { id: string; t: number } | null = null; private gone: { p: Proposal; at: number } | null = null; private clock = 0;
  private board(dt: number): void {
    const T = this.taken!; T.t += dt; const j = this.jobs.find((x) => x.id === T.id)!; if (j.plan(false) || j.plan(true)) { this.taken = null; this.launch(j); return; }
    if (T.t > 4) { this.taken = null; for (const id of ['domino', 'lightsout', 'runaway', 'showtime', 'cargo', 'bowling'] as const) { const o = this.jobs.find((x) => x.id === id)!; if (o.plan(true)) { this.launch(o); return; } } this.choose(true); } // nothing of the kind for a while: another one, but never nothing
  }
  /** Midnight Rush: two minutes, so only what adds points on the way. Nothing that wants the car to be careful, or holds it. */ private get rush(): boolean { const m = this.g.modes?.view; return !!m && m.mode === 'roam' && m.timeLeft !== null; }
  /** Nobody asks for a job in free roam: it is offered, and it goes away again without a word. */
  private get asks(): boolean { const m = this.g.modes?.view; return !!m && m.mode === 'roam' && m.timeLeft === null; }
  private propose(j: Job): void { const s = this.skill(j.id), f = this.cab ? FARE.pay : 1, id = j.id as TaskId; this.first = false; this.overdue = 0; this.plays.set(j.id, ++this.serial); this.log.push(j.id); this.proposal = { id, title: j.title, line: PITCH[id], reward: `${(Math.round(((PAY.points + PAY.perSkill * s) * f) / 50) * 50).toLocaleString('en-US')}+ points, ${Math.round(((PAY.scrap + PAY.scrapSkill * s) * f) / 5) * 5} scrap`, left: ASK }; }
  private get cornering(): boolean { const m = this.g.modes, t = m?.view?.turn; return !!m?.goal && !!t && t.dist < CORNER; }
  offer(id?: string): void { if (this.job || !this.g.playing) return; if (id) { const j = this.jobs.find((x) => x.id === id); if (j && j.plan(true)) this.launch(j); return; } this.choose(true); }
  cancel(): void { this.proposal = this.taken = this.gone = null; if (this.job) { const j = this.job; this.job = null; j.end(false); this.wait = this.gap(); /* left on purpose: not the next one at once */ } while (this.leaving.length) this.remove(0); for (const v of [...this.owned.keys()]) this.drop(v); this.scrap.clear(); this.blackout.stop(); }
  reset(): void { this.cancel(); this.fresh(); this.garage.reset(); }
  private fresh(): void { this.bossT = -1; this.trail.clear(); this.first = true; this.overdue = 0; this.bored = 0; this.sinceReset = this.sinceBoom = 9; this.log.length = 0; this.wait = this.gap(); }

  // ---------------------------------------------------------------- every step
  fixedUpdate(dt: number): void {
    const g = this.g; if (!g.playing) return; const me = g.vehicles.player; this.sinceReset += dt; this.sinceBoom += dt; if (me.grounded >= 2 && !me.wrecked) this.trail.drop(me.pos);
    this.collect.step(); this.scrap.step(dt); this.garage.step(); this.tidy(dt);
    if (this.job) { const f = this.job.tick(dt); if (f) this.close(f); return; }
    this.clock += dt; if (this.taken) { this.board(dt); return; }
    const P = this.proposal; if (P) { P.left -= dt; const gone = P.left <= 0; if (gone || !this.enabled || !this.allowed() || !this.asks || me.wrecked || this.cornering) { this.gone = { p: P, at: this.clock }; this.proposal = null; if (gone) this.bored++; this.wait = gone ? this.gap() : PACE.retry * 4; } return; }
    if (!this.enabled || !this.allowed()) return;
    this.wait -= dt; if (this.wait > 0) return;
    if (this.asks && (this.cornering || (this.g.modes as { offer?: unknown } | undefined)?.offer)) return;
    this.overdue += dt; if (this.busy() && (this.overdue < PACE.patience || me.wrecked || me.airTime > 0.3)) return;
    if (!this.choose(false)) this.wait = PACE.retry;
  }
  /** After every system has set its values for this frame. */
  update(dt: number, realDt: number, alpha: number): void {
    const G = this.gear; if (!G.on) return; G.begin(); if (this.g.playing) { this.job?.draw(alpha, dt); this.scrap.draw(G); for (const f of this.guests) f(G, alpha); } G.end(); this.blackout.update(this.g, realDt);
  }
  private allowed(): boolean { const m = this.g.modes?.view; if ((this.g.save.d.stats?.runs ?? 9) < NEWCOMER) return false; /* the first two runs are for driving */ if (!m) return true; if (this.g.modes.goal?.order) return false; /* the first task of free roam has the player to itself */ return (m.mode === 'roam' || m.mode === 'race') && m.phase === 'play' && (m.timeLeft === null || m.timeLeft > 24); }
  /** Something bigger is going on: do not talk over it. */
  private busy(): boolean {
    const g = this.g, v = g.vehicles.player, s = g.score; return v.wrecked || this.sinceReset < 3 || this.sinceBoom < 6 || g.time.scale < 0.85 || v.airTime > 0.3 || v.drifting || v.speed < 5 || !!g.setpieces?.armed || (s?.streak.count ?? 0) >= 2 && s.streak.timer > 5 || (s?.chain.active && s.chain.mult >= 9) || false;
  }
  private gap(): number { const r = this.race, [a, b] = this.first ? (r ? PACE.firstRace : PACE.first) : r ? PACE.race : PACE.roam; return this.g.rng.range(a, b) * (this.bored >= 2 ? 1.4 : 1) * (this.cab ? FARE.wait : 1); }
  /** RIGHT OF WAY: the taxi gets its fares sooner, and twice the money. */ private get cab(): boolean { return has(this.g.vehicles?.player, 'rightofway'); }

  private choose(force: boolean): boolean {
    const late = this.log.slice(-PACE.memory), pool = this.jobs.filter((j) => (this.race ? j.race : !this.rush || RUSH.has(j.id)));
    // not the last few again, and the longer something has not been seen the likelier it gets
    const order = pool.map((j) => { const age = this.serial - (this.plays.get(j.id) ?? -6); return { j, w: (late.includes(j.id) ? 0.001 : 1 + Math.min(8, age)) * (0.35 + this.g.rng.next()) }; }).sort((a, b) => b.w - a.w);
    for (const { j, w } of order) { if (w < 0.01 && !force && this.overdue < PACE.patience) break; if (j.plan(false)) { if (this.asks && !force) this.propose(j); else this.launch(j); return true; } }
    if (force) for (const { j } of order) if (j.plan(true)) { this.launch(j); return true; }
    return false;
  }
  private launch(j: Job): void {
    const g = this.g; this.job = j; this.first = false; this.overdue = 0; this.plays.set(j.id, ++this.serial); this.log.push(j.id); if (this.log.length > 200) this.log.shift();
    j.open(this.skill(j.id)); j.begin(); j.point(); const left = g.modes?.view?.timeLeft; if (left != null) j.view.timeLeft = Math.min(j.view.timeLeft, Math.max(8, left - 1.5));
    g.audio?.play('task_start'); g.events.emit('taskStart', { id: j.id, title: j.view.title, hint: j.view.hint, time: j.view.timeLeft });
  }
  private close(f: Finish): void {
    const j = this.job; if (!j) return; const g = this.g, s = this.skill(j.id), q = clamp(f.quality ?? 1, 0.4, 2.2); if (j instanceof RoadBoss) { this.bossId = j.where; this.bossT = g.time.now + 12; } this.job = null; let points = 0;
    if (f.won) {
      const fare = this.cab ? FARE.pay : 1; points = Math.round(((PAY.points + PAY.perSkill * s) * q * fare) / 50) * 50; const v = g.vehicles.player; g.score?.action('task', f.text, points, { pos: f.at ?? v.pos, mult: q >= 1.2 ? 1 : 0.5 }); g.score?.addMayhem(PAY.mayhem * q); if (!v.wrecked) v.boost = Math.min(v.boostMax, v.boost + PAY.boost * q);
      const got = reward(g.save, Math.round(((PAY.scrap + PAY.scrapSkill * s) * q * fare) / 5) * 5, PAY.fame * q * fare); this.learn(j.id, 0.13); this.bored = 0;
      g.ui?.callout(f.text, f.sub, 'good'); g.audio?.play('task_win'); g.haptics?.pulse(0.6, 60); if (j.id === 'lightsout') { this.blackout.start(); g.audio?.play('powerdown'); }
      for (const u of got) if (u.kind === 'level') g.events.emit('toast', { text: u.text, tone: 'good' });
    } else if (f.quiet) this.bored++; else if (this.asks) { this.learn(j.id, -0.17); this.bored = 0; } /* free roam: nobody is told off for trying, but told that it is over */
    else { this.learn(j.id, -0.17); this.bored = 0; g.ui?.callout(f.text, f.sub, 'bad'); g.audio?.play('task_fail'); }
    j.end(f.won); this.wait = this.gap(); g.events.emit('taskEnd', { id: j.id, title: j.view.title, won: f.won, reward: points, quiet: f.quiet || (!f.won && this.asks) });
    if (!f.won && (f.quiet || this.asks)) g.events.emit('toast', { text: f.text.toUpperCase(), sub: f.sub, tone: 'info' }); // after taskEnd, so the joke is what stays on screen. No job ever ends without a word
  }
  /** Wins make the next ones a little harder, losses a good deal easier. */
  private learn(id: string, by: number): void { for (const k of TASK_IDS) this.skills[k] = clamp(this.skills[k] + (k === id ? by : by * 0.3), 0, 1); }

  // ---------------------------------------------------------------- cars that are done
  private tidy(dt: number): void {
    const g = this.g, p = g.vehicles.player, w = this.way();
    for (let i = this.leaving.length - 1; i >= 0; i--) {
      const l = this.leaving[i]; l.t += dt; if (g.vehicles.byId(l.id) !== l.v) { this.owned.delete(l.v); this.leaving.splice(i, 1); continue; }
      const dx = l.v.pos.x - p.pos.x, dz = l.v.pos.z - p.pos.z, d = Math.hypot(dx, dz), behind = dx * w.x + dz * w.z < -4;
      if (d > 190 || (d > 45 && behind && l.t > 1.5) || l.t > 26 || l.v.pos.y < p.pos.y - 60) { if (d < 60 && !behind) g.fx?.burst('smoke', l.v.pos, { power: 1.2 }); this.remove(i); continue; }
      if (l.driver && !l.v.wrecked && !l.v.loose) l.driver.step(dt, 21, 1, true);
    }
  }
  private remove(i: number): void { const l = this.leaving[i]; this.leaving.splice(i, 1); this.drop(l.v); }
  private drop(v: Vehicle): void { const mine = this.mine(v); this.owned.delete(v); if (mine) this.g.vehicles.despawn(v); }
}

export function createTasks(g: Game): Tasks { return new TaskSystem(g); }
