/**
 * FREE ROAM has no end: jobs find you, roads have records, and wrecking the city always pays. It is ONE session: whoever leaves it for a crash,
 * a race or the menu comes back to the same place with the same points and the same goal (Modes.driveOn, Modes.session).
 * Nothing else ever starts by itself: driving into a green or orange ring only makes an offer (`offer`), and a press of the lights accepts it.
 * MIDNIGHT RUSH is the score attack: two minutes, bank what you can. It starts from the menu at the usual place, or from wherever
 * you are in free roam (Modes.rush()), and a retry goes back to that same spot. At 0:00 a chain that is still open gets six seconds to be banked.
 * The arrow (view.next, nextName, aim, left, turn) shows ONE thing: a rival you follow, else the goal you chose, else the running job.
 */
import type { Goal, RunResult } from '../core/contracts';
import type { V3 } from '../core/types';
import { headingOf } from '../core/math';
import { navOf } from '../rivals/nav';
import { facing } from '../rivals/open';
import { CrashMarks } from './crash/marks';
import { OFFER } from './crash/prices';
import { FREE, lightAt, type EventDef } from './events';
import { FirstFind, taskOf } from './firstfind';
import type { Respawn } from './respawn';
import { Again } from '../tasks/again';
import type { Collect, Collectible } from '../tasks/collect';
import { nameOf } from '../tasks/hunt';
import { stake } from './duel';
import { Lead, onRoads } from './lead';
import { Steady } from './steady';
import { inSight, ontoWay, past, straightBy } from './streets';
import type { Modes, Rules, Spot } from './modes';
import { headline } from './voice';

/**
 * Free roam and the rush do not begin on the street where every crash and race downtown begins: the canal side for the one, four corners of downtown in turn for the other. Where they do begin, the street runs dead straight:
 * whoever holds GAS and does not steer yet stays on it for 250 m and more, and a house that falls stands close to the right of the lane (tests/rush-start.test.ts).
 */
export const ROAM_AT = { pos: { x: -116.6, y: 0, z: 112.5 }, heading: -1.56 }, RUSH_AT = [/* the very first run: Lumen Street from east to west, 700 m of shops and traffic; BROTH & BRO is 150 m ahead, two more behind it */ { pos: { x: 201.2, y: 0, z: -17.1 }, heading: 1.65 }, /* Halogen, CLOSED SOON */ { pos: { x: -110.6, y: 0, z: -100.6 }, heading: -1.54 }, /* Encore, ROW Z */ { pos: { x: -198, y: 0, z: -261.5 }, heading: -1.56 }, /* Chimney, CHEAPER BY FAR */ { pos: { x: -301, y: 0, z: 176.4 }, heading: 0.1 }];
/** Metres from the goal at which one has arrived; seconds an offer stays after driving out of the ring. */
const THERE = 35, STAY = 4; /** A find that was reached and left alone: this far away again it is no goal any more. */ const GONE = 320;
/** Seconds a chain may outlive the clock of the rush. Seconds between two notes of where the car was, how many are kept, and how many a wreck goes back. */
const EXTRA = 6, NOTE = 0.25, NOTES = 16, BACK = 5;
/** What a press starts. A job also says what to do and what it pays, and how many seconds the offer still stands. */
export interface Offer { name: string; kind: 'race' | 'crash' | 'duel' | 'job' | /** a missed jump or gate, once more */ 'again'; id: string; line?: string; reward?: string; left?: number }
interface Mark { x: number; y: number; z: number; h: number }
export class Roam implements Rules {
  readonly grid = false; readonly outro = 2.4; /** In the rush one is back after a breath (TOTAL LOSS, score/insurance.ts), unless a car is on its way that can still save the multiplier. */ get wreckShow(): number { return this.roaming ? 3 : (this.m.g.score as { saving?: boolean } | undefined)?.saving ? 2.8 : 1.5; }
  /** Where the next rush begins. null = the start point of the map. */ from: Spot | null = null;
  private e!: EventDef; private star = 0; private minute = false; private spot_: Spot = { pos: { x: 0, y: 0, z: 0 }, heading: 0, speed: 21 }; private last: Spot = { pos: { x: 0, y: 0, z: 0 }, heading: 0, speed: 21 }; private saveT = 0; private roaming = false;
  /** Orange columns of the crash sites. */ readonly marks: CrashMarks;
  /** What a press of the lights starts right now. */ offer: Offer | null = null; private offT = 0; private press = false; private age = 0; private last_: Offer | null = null; private lastT = 9;
  private readonly again: Again;
  /** Nothing found yet: one task to begin with. */ private readonly first: FirstFind;
  private turn = 0; private lead = new Lead(); private shown = ''; /** Where the car stood on its wheels, four times a second, newest last. */ private trail: Mark[] = Array.from({ length: NOTES }, () => ({ x: 0, y: 0, z: 0, h: 0 })); private kept = 0; private noteT = 0; private fell = false; private extra = -1;
  constructor(private m: Modes) { this.marks = new CrashMarks(m.g); this.first = new FirstFind(m); this.again = new Again(m.g, () => m.g.tasks?.collect as Collect | undefined); m.g.events.on('playerReset', () => { if (!m.live || m.view.mode !== 'roam' || m.view.phase !== 'play' || !this.shown) return; this.lead.clear(true); this.steady.clear(true); this.guide(0); }); m.g.events.on('wreck', (e) => { if (e.victim.kind === 'player') this.fell = e.cause === 'fall'; }); }

  begin(e: EventDef, again: boolean): void {
    const g = this.m.g, p = g.vehicles.player, view = this.m.view; this.e = e; this.star = 0; this.minute = false; const free = e.id === FREE;
    if (!free) {
      if (this.m.fromRoam) { const s = straightBy(g.world, this.last); this.from = { pos: { ...s.pos }, heading: s.heading, speed: 25 }; } else if (!again || this.m.fromMenu) { const S = RUSH_AT[this.turn++ % RUSH_AT.length], s = g.world.resetPoint(S.pos, S.heading); this.from = { pos: { ...s.pos }, heading: s.heading, speed: 25 }; } // a retry keeps its place, a fresh start from the menu does not
      if (this.from) { const s = g.world.resetPoint(this.from.pos, this.from.heading); this.m.place(p, s, 28); }
    }
    if (free) { const s = this.m.takeSession(); if (s) { const nav = navOf(g.world as never), G = this.m.goal, o = this.spot_; if (G && nav && ontoWay(g, nav, p, onRoads(nav, G.pos), o, { ...s.pos })) this.m.place(p, o, 14); else { const near = nav?.snap(s.pos, undefined, 90), off = !!near && (near.dist > nav!.edges[near.edge].half + 3 || Math.abs(g.world.groundY(s.pos.x, s.pos.z) - s.pos.y) > 2); this.m.place(p, off ? g.world.resetPoint(s.pos, s.heading) : s, 14); } /* off the road or in a ditch: on the road beside it. Back from a crash or a duel with somewhere to go: facing that way */ this.lead.clear(true); } else this.m.place(p, g.world.resetPoint(ROAM_AT.pos, ROAM_AT.heading), 25); this.m.challenge.begin(); this.first.begin(); }
    this.roaming = free; this.extra = -1; this.kept = 0; this.noteT = 0; this.fell = false; this.offer = this.last_ = null; this.lastT = 9; this.offT = this.age = 0; this.press = false; this.saveT = 0; this.keep(); this.aimAt();
    view.objective = free ? '' : 'Smash. Bank. Repeat.'; this.m.open(free ? 'roam' : lightAt(e.hour) === 'night' ? 'rush' : 'sundown', 'cool'); if (!free) this.board();
  }
  private keep(): void { const v = this.m.g.vehicles.player; if (v.wrecked || v.grounded < 3) return; Object.assign(this.last.pos, v.pos); this.last.heading = facing(v, 4); }
  /** Where to come back to. Asked when the car may already stand somewhere else, so it is what was noted last. */ where(): { pos: V3; heading: number } { return { pos: { ...this.last.pos }, heading: this.last.heading }; }

  step(dt: number): void {
    const g = this.m.g, view = this.m.view; if (view.phase !== 'play') return; if ((this.saveT -= dt) <= 0) { this.saveT = 0.5; this.keep(); if (this.roaming) this.m.noteStreet(); } if ((this.noteT -= dt) <= 0) { this.noteT = NOTE; this.note(); }
    if (this.roaming) {
      this.age += dt; if (this.offer) { this.last_ = this.offer; this.lastT = 0; } else this.lastT += dt; if ((this.offer || (this.last_?.kind === 'job' && this.lastT < 0.6)) && !g.vehicles.player.wrecked && (g.input.pressed('flash') || g.input.pressed('confirm'))) { this.press = true; return; } /* the button may go away under the thumb: that still counts */
      this.m.challenge.step(dt); this.first.step(dt); this.again.step(dt); this.guide(dt); return;
    }
    const goals = this.e.goals!, s = g.score.total; while (this.star < 3 && s >= goals[this.star]) { this.star++; this.m.say('star', 'good', 0, String(this.star)); g.audio.play('ui_star'); } this.board();
    if (!this.minute && view.timeLeft! <= 60) { this.minute = true; this.m.say('minute', 'cool', 2.5); }
    this.guide(dt); if (this.extra < 0) { if (!this.m.clock(dt)) return; const c = g.score.chain; if (!c.active || c.pot * c.mult < 1) { this.over(); return; } this.extra = EXTRA; view.objective = 'Last chain. Bank it!'; this.m.say('lastChain', 'hot'); g.audio.play('finish_win'); return; }
    // the clock is at 0:00 and only the open chain still counts. Banked, lost or six seconds: then it is over
    const was = this.extra; this.extra -= dt; if (Math.ceil(was) !== Math.ceil(this.extra)) g.audio.play('countdown'); if (!g.score.chain.active || this.extra <= 0) this.over();
  }
  private over(): void { const g = this.m.g; this.extra = -1; this.m.view.objective = ''; this.m.say('time', 'cool'); g.audio.play('finish_win'); g.fx.slowmo(0.25, 1.2, 0.5); this.m.flag(); }

  // ---------------------------------------------------------------- the way: a rival, a job, or the player's own goal
  /** The goal is new or gone: look for the way in the next step. */
  aimAt(): void { this.blank(); this.hunted = null; this.near = false; if (this.m.goal && this.roaming && this.m.view.mode === 'roam' /* only there does somebody end the task: in the crash city it stays an address */) this.task(this.m.goal); }
  /** The find the goal means, what its line was made of, and whether the car has been there. */ private hunted: Collectible | null = null; private told = ''; private near = false;
  /** A find is no address: the line says what to do there and what it pays, and it is over when that is done. One that was found long ago can still be driven to like any place. True = the goal is gone. */
  private task(G: Goal): boolean {
    if (G.kind !== 'find') return false; const g = this.m.g, C = g.tasks?.collect as Collect | undefined; if (this.hunted?.id !== G.id) { this.hunted = C?.list.find((c) => c.id === G.id) ?? null; this.told = ''; } const c = this.hunted; if (!C || !c || G.order) return false;
    if (C.found(c.id)) { if (!G.task) return false; this.m.setGoal(null); return true; } const p = g.vehicles.player.pos, d = Math.hypot(G.pos.x - p.x, G.pos.z - p.z), up = d < 130 ? G.pos.y - p.y : 0; if (d < THERE) this.near = true; else if (this.near && d > GONE) { this.m.setGoal(null); return true; }
    const was = this.told.charCodeAt(0), w = up > (was === 65 ? 2.5 : 3.5) ? 'A' : up < (was === 66 ? -2.5 : -3.5) ? 'B' : '-', n = g.save.d.found.length; if (w.charCodeAt(0) !== was || n !== this.toldN || !G.task) { this.told = w; this.toldN = n; G.task = taskOf(g, c, w === 'A' ? ' above you' : w === 'B' ? ' below you' : ''); } return false;
  }
  private toldN = -1;
  /** The rival whose way the sign shows. */ private leads = 0;
  private steady = new Steady(); /** Where this goal was a moment ago: does it move? */ private movAt: V3 = { x: 0, y: 0, z: 0 }; private eye = false; private eyeT = 0; private movKey = ''; private movT = 0; private mov = false; private visited = new Set<string>();
  private blank(): void { const v = this.m.view; if (!this.shown) return; this.shown = ''; this.lead.clear(); this.steady.clear(); v.compass = false; v.road = null; v.next = v.route = v.path = v.aim = v.left = v.nextName = undefined; v.turn = v.turn2 = v.then = null; v.around = false; }
  private guide(dt: number): void {
    const m = this.m, g = m.g, view = m.view, C = m.challenge, me = g.vehicles.player, job = g.tasks.current; let to: V3 | undefined, key: string, name: string | undefined;
    if (this.roaming && C.state !== 'none') { if (this.shown !== 'lead') this.blank(); const L = this.lead, to = C.line_; if (C.state === 'follow' && C.who && to) { this.shown = 'lead'; if (this.leads !== C.who.id) { this.leads = C.who.id; L.clear(); this.steady.clear(); } L.step(g, navOf(g.world as never), me, to, dt); view.next = to; view.nextName = `Follow ${C.who.name}`; view.aim = L.aim; view.left = L.left; view.route = L.route; view.path = L.path; view.turn = L.sign.turn; view.turn2 = L.sign.turn2; view.around = L.sign.around; view.then = me.wrecked ? null : L.then; view.road = L.road; this.steady.step(me, view, to, L.left, L.wild, dt, L.wild || L.sign.around ? L.aim : null); } return; } this.leads = 0;
    const G = this.roaming && !job?.target ? m.goal : null; if (G && this.task(G)) return; if (G) { // a job that was taken comes first: it has a clock. The place the player chose is back on the sign when the job is over
      to = G.pos; key = G.kind + G.id; if (G.kind === 'rival') { const r = g.rivals.list.find((q) => String(q.id) === G.id || (q as { key?: string }).key === G.id); if (r) Object.assign(G.pos, r.vehicle.pos); }
      if (Math.hypot(G.pos.x - me.pos.x, G.pos.z - me.pos.z) < THERE && G.kind !== 'rival' /* somebody to race: one stays behind them */ && !G.order && !G.task /* there is something to be done there, not only to be reached */ && !me.wrecked && this.age > 1) { this.want = G.id; if (G.kind === 'place' && !this.visited.has(G.id)) { this.visited.add(G.id); g.score.action('task', 'SIGHTSEEING', 500); g.save.d.scrap += 20; g.save.touch(); g.ui.tag('+20 SCRAP', me.pos); } this.blank(); m.setGoal(null); m.say('arrived', 'good', 0, G.name); g.audio.play('collect', { vol: 0.8 }); g.haptics.pulse(0.5, 40); return; }
    } else if (job) { to = job.target; key = 'job' + job.id; name = job.way ?? job.title; } else { this.blank(); return; }
    if (key !== this.shown) { this.blank(); this.shown = key; } view.nextName = name; if (!to) { this.lead.clear(); view.next = view.route = view.path = view.aim = view.left = undefined; view.turn = view.turn2 = view.then = null; view.around = false; return; }
    if (key !== this.movKey) { this.movKey = key; this.movT = 0; this.mov = !!G && G.kind === 'rival'; Object.assign(this.movAt, to); } else if (G?.kind !== 'rival' && (this.movT += dt) > (this.mov ? 2 : 0.8)) { const far = Math.hypot(to.x - this.movAt.x, to.z - this.movAt.z); this.mov = far > 3 && far < 150; /* further than that it is simply another place */ this.movT = 0; Object.assign(this.movAt, to); }
    if (this.mov) { /* a car that drives away from you is no address: a needle to it and how far, no turn orders that change with every street it takes */ const air = Math.hypot(to.x - me.pos.x, to.z - me.pos.z), L = this.lead; L.step(g, navOf(g.world as never), me, to, dt); view.next = to; view.route = L.route; view.path = L.path; view.turn = view.turn2 = view.then = null; view.around = false; view.left = air; view.road = null; this.steady.step(me, view, to, air, true, dt);
      if ((this.eyeT -= dt) <= 0) { this.eyeT = 0.2; this.eye = inSight(g, me, to, 140); } if (!this.eye && !L.wild) { view.aim = L.aim; view.around = L.sign.around; } /* out of sight: along the streets that lead there, never through the houses */ return; }
    const L = this.lead; L.step(g, navOf(g.world as never), me, to, dt); view.next = to; view.aim = L.aim; view.left = L.left; view.route = L.route; view.path = L.path; view.turn = L.sign.turn; view.turn2 = L.sign.turn2; view.around = L.sign.around; view.then = me.wrecked ? null : L.then; view.road = L.road; this.steady.step(me, view, to, L.left, L.wild, dt, L.wild || L.sign.around ? L.aim : null);
  }

  /** Starting a run inside a physics step would pull the floor away under the others: do it between frames. */
  frame(realDt: number): void {
    if (this.roaming) this.m.challenge.frame(); this.marks.update(realDt, this.roaming); if (!this.roaming || this.m.view.phase !== 'play') return; const g = this.m.g, m = this.m, me = g.vehicles.player;
    if (this.press) { this.press = false; const o = this.offer ?? this.last_; this.last_ = null; if (o) { this.keep(); this.drop(); if (o.kind === 'again') { const c = this.again.miss, s = this.again.go(); if (s && c) { (g.score as { fumble?(still: boolean): number }).fumble?.(true); (g as { respawn?: Respawn }).respawn?.back(false, s); g.audio.play('go', { vol: 0.6 }); if (!m.goal) m.setGoal({ kind: 'find', id: c.id, name: nameOf(c), pos: c.pos }); /* the sign means this one, not another that happens to be nearer */ } return; } if (o.kind === 'job') { if (!g.tasks.accept?.()) m.say('jobGone', 'cool', 0, o.name); return; } if (o.kind === 'duel') { m.challenge.accept(o.id); return; } if (o.kind === 'crash') g.startRun('pileup', 'crash-' + o.id); else g.startRun('race', o.id); return; } }
    // a ring lies on the road, so racing through it means nothing. Never while a side task runs or a rival leads the way
    if (this.age < 0.6 || m.challenge.state !== 'none' || g.tasks.current || m.goal?.order /* one thing at a time */) { if (this.offer) this.drop(); return; }
    const asked = this.offer?.kind === 'job' && !!g.tasks.proposal; /* a button does not change under the thumb: a job on offer has its eight seconds */ const C = m.challenge; C.prey = m.goal?.kind === 'rival' ? m.goal.id : ''; const hunt = !!C.hunted(); /* beside the one the player is after, LIGHTS means that one: no ring in between */ const ring = me.wrecked || asked || hunt ? null : C.ring(), here = me.wrecked || asked || hunt ? null : this.marks.inside(undefined, this.want), site = ring && ring.id === this.want ? null : here, line = site ? null : ring, /* two rings in one place: the one the player drove to */ duel = site || line || me.wrecked || asked || (this.offer && this.offer.kind !== 'duel' && this.offer.kind !== 'job' && !hunt) ? null : m.challenge.ahead(realDt, this.offer?.kind === 'duel' ? this.offer.id : '');
    if (site || line || duel) {
      this.offT = STAY; if (site) { this.ringX = site.ring.x; this.ringZ = site.ring.z; } const id = site?.id ?? line?.id ?? duel!.key, kind = site ? 'crash' : line ? 'race' : 'duel'; if (this.offer?.id !== id) { const name = site?.name ?? line?.name ?? duel!.name; this.offer = { id, name, kind, ...(duel ? { reward: `You win: ${stake(g.save.d, duel.key as never)}` } : {}) }; g.ui.hint(`${name.toUpperCase()}: PRESS LIGHTS TO ${site ? 'CRASH HERE' : line ? 'RACE' : 'CHALLENGE'}`); g.audio.play('ui_tap', { vol: 0.6 }); }
    } else if (this.again.miss && !me.wrecked && (!this.offer || this.offer.kind === 'again')) { const c = this.again.miss, id = 'again-' + c.id; if (this.offer?.id !== id) { this.offer = { id, kind: 'again', name: nameOf(c) }; g.audio.play('ui_tap', { vol: 0.6 }); } this.offT = 0;
    } else if (g.tasks.proposal && (!this.offer || this.offer.kind === 'job') && !me.wrecked) { const q = g.tasks.proposal, id = 'job-' + q.id; if (this.offer?.id !== id) { this.offer = { id, kind: 'job', name: q.title, line: q.line, reward: q.reward, left: q.left }; g.audio.play('ui_tap', { vol: 0.6 }); } this.offer.left = q.left; this.offT = 0;
    } else if (this.offer && (this.offer.kind === 'crash' && this.nearby() ? this.offT : (this.offT -= realDt)) <= 0) { if (this.offer.kind === 'duel') m.challenge.declined(this.offer.id); this.drop(); }
  }
  private ringX = 0; private ringZ = 0;
  /** The rule of Crash Mode for the button at a ring (crash/run.ts): it stays within a hundred metres, and for anybody who rolls, stands or comes back. The seconds run only for somebody who drives away on the gas. */
  private nearby(): boolean { const g = this.m.g, p = g.vehicles.player, x = p.pos.x - this.ringX, z = p.pos.z - this.ringZ; return Math.hypot(x, z) < OFFER.near || p.speed < OFFER.slow || g.input.drive.throttle < 0.3 || p.vel.x * x + p.vel.z * z < 0; }
  /** Where the player asked to go last. */ private want = '';
  private drop(): void { this.offer = null; this.offT = 0; this.m.g.ui.hint(null); }

  /** The leaderboard is you against the three stars. The number in front of a row is a number of stars, also yours. */
  private board(): void {
    const g = this.m.g, goals = this.e.goals!, s = g.score.total + Math.round(g.score.chain.pot * g.score.chain.mult * (g.score.chain.atRisk ? 1 / g.score.chain.mult : 1)); let i = 0, mine = false;
    for (let k = 2; k >= -1; k--) { const at = k >= 0 ? goals[k] : -1; if (!mine && s >= at) { mine = true; const r = this.m.row(i); r.id = 1; r.name = 'You'; r.color = 0xf4f7ff; r.place = this.star; i++; r.score = s; r.you = true; r.out = false; r.gap = undefined; } if (k < 0) break; const r = this.m.row(i); r.id = -1 - k; r.name = k ? 'stars' : 'star'; r.color = 0xffb719; r.place = k + 1; i++; r.score = at; r.you = false; r.out = false; r.gap = undefined; }
    this.m.view.standings.length = i;
  }
  private note(): void { const v = this.m.g.vehicles.player; if (v.wrecked || v.grounded < 3 || v.up.y < 0.7) return; const t = this.trail, a = t.shift()!; a.x = v.pos.x; a.y = v.pos.y; a.z = v.pos.z; a.h = facing(v, 4); t.push(a); this.kept = Math.min(NOTES, this.kept + 1); }
  /**
   * The same street, the same direction. A wreck goes back to where the car was a good second before, the sea to where it was before the water, on the
   * road there if one is near and at the same height. Only somebody who is stuck or presses RESET is put on the nearest road.
   */
  spot(): Spot {
    const g = this.m.g, v = g.vehicles.player, o = this.spot_, k = this.kept, a = k ? this.trail[Math.max(NOTES - k, NOTES - (v.wrecked ? (this.fell ? 11 : BACK) : 1))] : null; o.speed = v.wrecked ? 20 : 18; const p = a ?? v.pos, h = a ? a.h : this.last.heading, nav = navOf(g.world as never), wet = v.wrecked && this.fell; this.fell = false;
    const job = this.roaming ? g.tasks.current?.target : undefined; if (job && v.wrecked && !wet && k > 6 && Math.hypot(v.pos.x - job.x, v.pos.z - job.z) < 170) { const b = this.trail[Math.max(NOTES - k, NOTES - 14)], u = Math.hypot(b.x - job.x, b.z - job.z); if (u < 190) { o.pos.x = b.x; o.pos.y = b.y + 0.05; o.pos.z = b.z; o.heading = b.h; o.speed = 22; this.kept = 0; return o; } } /* right beside the place of a job: three seconds back on the car's own way in, so that it is one more try and no tour of the town */
    const to = !this.roaming ? null : v.wrecked ? this.m.goal?.pos : this.m.goal?.pos ?? g.tasks.current?.target; if (to && nav && ontoWay(g, nav, v, onRoads(nav, to), o, { x: p.x, y: p.y, z: p.z }) && Math.hypot(o.pos.x - to.x, o.pos.z - to.z) > 15 /* not on top of the place itself */) { this.kept = 0; return o; } // with somewhere to go, after a wreck, the sea or a RESET by hand: on the road that leads there, facing the way the arrow shows
    const s = nav?.snap(p, h, wet || !v.wrecked ? 120 : 14, wet || !v.wrecked); if (nav && s) { const along = (q: { edge: number; s: number }): number => Math.cos(nav.headingAt(nav.edges[q.edge], q.s) - h); if (along(s) < 0) { let b = 40; for (const q of nav.around(p, 40)) if (q.dist < b && along(q) > 0.5) { b = q.dist; Object.assign(s, q); } } /* flung over onto the other half of a divided road: back on the own one, the old direction */ const T = past(nav, s.edge, s.s); if (T) Object.assign(s, T); const e = nav.edges[s.edge], q = nav.pointAt(e, s.s, o.pos); if (Math.abs(q.y - p.y) < 3.5) { const r = nav.headingAt(e, s.s), at = Math.min(Math.max(0, e.half - 2.6), 3.2); q.x += Math.cos(r) * at; q.z -= Math.sin(r) * at; const y = g.world.groundY(q.x, q.z); if (Number.isFinite(y) && Math.abs(y - q.y) < 3) q.y = y + 0.05; o.heading = r; this.kept = 0; return o; } }
    if (a && v.wrecked && !wet) { o.pos.x = a.x; o.pos.y = a.y; o.pos.z = a.z; o.heading = a.h; this.kept = 0; return o; } const r = g.world.resetPoint(p, h); Object.assign(o.pos, r.pos); o.heading = r.heading; return o;
  }
  flag(): void { this.m.honour.donut(); }
  result(r: RunResult): void { const g = this.e.goals; r.stars = g ? g.filter((x) => r.score >= x).length : 0; r.headline = headline({ mode: 'roam', place: 0, stars: r.stars }); }
  clear(): void { if (this.roaming) { this.m.challenge.end(); if (this.m.goal?.order) this.m.setGoal(null); /* the first task belongs to free roam: in a race it would hide DROP IT and the side jobs */ } if (this.offer) this.drop(); this.roaming = false; this.press = false; this.extra = -1; this.blank(); this.marks.show(false); }
}
