/**
 * FREE ROAM has no end: jobs find you, roads have records, and wrecking the city always pays. It is ONE session: whoever leaves it for a crash,
 * a race or the menu comes back to the same place with the same points and the same goal (Modes.driveOn, Modes.session).
 * Nothing else ever starts by itself: driving into a green or orange ring only makes an offer (`offer`), and a press of the lights accepts it.
 * MIDNIGHT RUSH is the score attack: two minutes, bank what you can. It starts from the menu at the usual place, or from wherever
 * you are in free roam (Modes.rush()), and a retry goes back to that same spot.
 */
import type { RunResult } from '../core/contracts';
import type { V3 } from '../core/types';
import { headingOf } from '../core/math';
import { navOf, type Goal as OnRoads, type Nav } from '../rivals/nav';
import { CrashMarks } from './crash/marks';
import { FREE, type EventDef } from './events';
import type { Modes, Rules, Spot } from './modes';
import { alongLine, inSight, lineTo, ontoWay } from './streets';
import { headline } from './voice';

/** Metres from the goal at which one has arrived; seconds an offer stays after driving out of the ring. */
const THERE = 35, STAY = 4;
export class Roam implements Rules {
  readonly grid = false; readonly outro = 2.4; readonly wreckShow = 3;
  /** Where the next rush begins. null = the start point of the map. */ from: Spot | null = null;
  private e!: EventDef; private star = 0; private minute = false; private spot_: Spot = { pos: { x: 0, y: 0, z: 0 }, heading: 0, speed: 21 }; private last: Spot = { pos: { x: 0, y: 0, z: 0 }, heading: 0, speed: 21 }; private saveT = 0; private roaming = false;
  /** Orange columns of the crash sites. */ readonly marks: CrashMarks;
  /** What a press of the lights starts right now. */ offer: { name: string; kind: 'race' | 'crash'; id: string } | null = null; private offT = 0; private press = false; private age = 0;
  private roads: OnRoads | null = null; private routeT = 0; private aimed = false; private aim: V3 = { x: 0, y: 0, z: 0 }; private seeT = 0; private seen = false;
  constructor(private m: Modes) { this.marks = new CrashMarks(m.g); }

  begin(e: EventDef, again: boolean): void {
    const g = this.m.g, p = g.vehicles.player, view = this.m.view; this.e = e; this.star = 0; this.minute = false; const free = e.id === FREE;
    if (!free) {
      if (this.m.fromRoam) this.from = { pos: { ...this.last.pos }, heading: this.last.heading, speed: 25 }; else if (!again || this.m.fromMenu) this.from = null; // a retry keeps its place, a fresh start from the menu does not
      if (this.from) { const s = g.world.resetPoint(this.from.pos, this.from.heading); this.m.place(p, s, 28); }
    }
    if (free) { const s = this.m.takeSession(); if (s) this.m.place(p, s, 14); this.m.challenge.begin(); }
    this.roaming = free; this.offer = null; this.offT = this.age = 0; this.press = false; this.saveT = 0; this.keep(); this.aimAt();
    view.objective = free ? '' : 'Smash. Bank. Repeat.'; this.m.open(free ? 'roam' : 'rush', 'cool'); if (!free) this.board();
  }
  private keep(): void { const v = this.m.g.vehicles.player; if (v.wrecked || v.grounded < 3) return; Object.assign(this.last.pos, v.pos); this.last.heading = v.speed > 4 ? headingOf(v.vel.x, v.vel.z) : headingOf(v.fwd.x, v.fwd.z); }
  /** Where to come back to. Asked when the car may already stand somewhere else, so it is what was noted last. */ where(): { pos: V3; heading: number } { return { pos: { ...this.last.pos }, heading: this.last.heading }; }

  step(dt: number): void {
    const g = this.m.g, view = this.m.view; if (view.phase !== 'play') return; if ((this.saveT -= dt) <= 0) { this.saveT = 0.5; this.keep(); }
    if (this.roaming) {
      this.age += dt; if (this.offer && !g.vehicles.player.wrecked && (g.input.pressed('flash') || g.input.pressed('horn') || g.input.pressed('confirm'))) { this.press = true; return; }
      this.m.challenge.step(dt); this.guide(dt); return;
    }
    const goals = this.e.goals!, s = g.score.total; while (this.star < 3 && s >= goals[this.star]) { this.star++; this.m.say('star', 'good', 0, String(this.star)); g.audio.play('ui_star'); } this.board();
    if (!this.minute && view.timeLeft! <= 60) { this.minute = true; this.m.say('minute', 'cool', 2.5); }
    if (this.m.clock(dt)) { this.m.say('time', 'cool'); g.audio.play('finish_win'); g.fx.slowmo(0.25, 1.2, 0.5); this.m.flag(); }
  }

  // ---------------------------------------------------------------- the player's own goal
  /** The goal is new or gone: look for the way in the next step. */
  aimAt(): void { this.roads = null; this.routeT = 0; }
  private guide(dt: number): void {
    const m = this.m, g = m.g, view = m.view, G = m.goal, lead = m.challenge.state !== 'none'; // somebody we follow is the arrow's business
    if (!G || lead) { if (this.aimed) { this.aimed = false; view.route = view.aim = undefined; if (!lead) view.next = undefined; } return; }
    const me = g.vehicles.player; if (G.kind === 'rival') { const r = g.rivals.list.find((q) => String(q.id) === G.id || (q as { key?: string }).key === G.id); if (r) Object.assign(G.pos, r.vehicle.pos); }
    if (Math.hypot(G.pos.x - me.pos.x, G.pos.z - me.pos.z) < THERE && !me.wrecked && this.age > 1) { m.setGoal(null); this.aimed = false; view.next = view.route = view.aim = undefined; m.say('arrived', 'good', 0, G.name); g.audio.play('collect', { vol: 0.8 }); g.haptics.pulse(0.5, 40); return; }
    this.aimed = true; view.next = G.pos; if ((this.seeT -= dt) <= 0) { this.seeT = 0.2; this.seen = inSight(g, me, G.pos); }
    if (this.seen || !view.route || !alongLine(view.route, me.pos, Math.min(90, Math.max(60, 48 + me.speed * 0.9)), this.aim)) Object.assign(this.aim, G.pos); view.aim = this.aim;
    if ((this.routeT -= dt) > 0) return; this.routeT = 1; const nav = navOf(g.world as never); if (!nav) return; if (!this.roads || G.kind === 'rival') this.roads = onRoads(nav, G.pos); view.route = lineTo(nav, me, this.roads);
  }

  /** Starting a run inside a physics step would pull the floor away under the others: do it between frames. */
  frame(realDt: number): void {
    if (this.roaming) this.m.challenge.frame(); this.marks.update(realDt, this.roaming); if (!this.roaming || this.m.view.phase !== 'play') return; const g = this.m.g, m = this.m, me = g.vehicles.player;
    if (this.press) { this.press = false; const o = this.offer; if (o) { this.keep(); this.drop(); if (o.kind === 'crash') g.startRun('pileup', 'crash-' + o.id); else g.startRun('race', o.id); return; } }
    // a ring lies on the road, so racing through it means nothing. Never while a side task runs or a rival leads the way
    if (this.age < 0.6 || m.challenge.state !== 'none' || g.tasks.current) { if (this.offer) this.drop(); return; }
    const site = me.wrecked ? null : this.marks.inside(), line = site || me.wrecked ? null : m.challenge.ring();
    if (site || line) { this.offT = STAY; const id = (site ?? line)!.id; if (this.offer?.id !== id) { this.offer = { id, name: (site ?? line)!.name, kind: site ? 'crash' : 'race' }; g.ui.hint(`${this.offer.name.toUpperCase()}: PRESS LIGHTS TO ${site ? 'CRASH HERE' : 'RACE'}`); g.audio.play('ui_tap', { vol: 0.6 }); } }
    else if (this.offer && (this.offT -= realDt) <= 0) this.drop();
  }
  private drop(): void { this.offer = null; this.offT = 0; this.m.g.ui.hint(null); }

  /** The leaderboard is you against the three stars. The number in front of a row is a number of stars, also yours. */
  private board(): void {
    const g = this.m.g, goals = this.e.goals!, s = g.score.total + Math.round(g.score.chain.pot * g.score.chain.mult * (g.score.chain.atRisk ? 0 : 1)); let i = 0, mine = false;
    for (let k = 2; k >= -1; k--) { const at = k >= 0 ? goals[k] : -1; if (!mine && s >= at) { mine = true; const r = this.m.row(i); r.id = 1; r.name = 'You'; r.color = 0xf4f7ff; r.place = this.star; i++; r.score = s; r.you = true; r.out = false; r.gap = undefined; } if (k < 0) break; const r = this.m.row(i); r.id = -1 - k; r.name = k ? 'stars' : 'star'; r.color = 0xffb719; r.place = k + 1; i++; r.score = at; r.you = false; r.out = false; r.gap = undefined; }
    this.m.view.standings.length = i;
  }
  /** Back on the nearest road; with a job or a goal of your own, on the one that leads there. */
  spot(): Spot {
    const g = this.m.g, v = g.vehicles.player, o = this.spot_, to = this.roaming ? g.tasks.current?.target ?? this.m.goal?.pos : undefined, nav = to && navOf(g.world as never); o.speed = 21; if (to && nav && ontoWay(g, nav, v, onRoads(nav, to), o)) return o;
    const s = g.world.resetPoint(v.wrecked ? v.pos : this.last.pos, this.last.heading); Object.assign(o.pos, s.pos); o.heading = s.heading; return o;
  }
  flag(): void { this.m.honour.donut(); }
  result(r: RunResult): void { const g = this.e.goals; r.stars = g ? g.filter((x) => r.score >= x).length : 0; r.headline = headline({ mode: 'roam', place: 0, stars: r.stars }); }
  clear(): void { if (this.roaming) this.m.challenge.end(); if (this.offer) this.drop(); this.roaming = false; this.press = false; this.marks.show(false); }
}
/** A place on the map as a goal on the roads. Its height may be unknown (a tap on the map). */
function onRoads(nav: Nav, p: V3): OnRoads { const g = nav.goal(p, 14); return g.off ? nav.goal({ x: p.x, z: p.z }, 14) : g; }
