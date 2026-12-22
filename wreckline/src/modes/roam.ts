/**
 * FREE ROAM has no end and no goal: jobs find you, roads have records, and wrecking the city always pays.
 * MIDNIGHT RUSH is the score attack: two minutes, bank what you can. It starts from the menu at the usual place, or from wherever
 * you are in free roam (honk twice, or Modes.rush()), and a retry goes back to that same spot.
 */
import type { RunResult } from '../core/contracts';
import { headingOf } from '../core/math';
import { CrashMarks } from './crash/marks';
import { FREE, type EventDef } from './events';
import type { Modes, Rules, Spot } from './modes';
import { headline } from './voice';

export class Roam implements Rules {
  readonly grid = false; readonly outro = 2.4; readonly wreckShow = 3;
  /** Where the next rush begins. null = the start point of the map. */ from: Spot | null = null;
  private e!: EventDef; private star = 0; private horn = -9; private lost = 0; private minute = false; private told = false; private spot_: Spot = { pos: { x: 0, y: 0, z: 0 }, heading: 0, speed: 21 }; private last: Spot = { pos: { x: 0, y: 0, z: 0 }, heading: 0, speed: 21 }; private saveT = 0; private roaming = false;
  /** Orange columns of the crash sites. A ring starts its site, but only once you have driven in from outside. */ readonly marks: CrashMarks; private outside = false; private siteHint = false; private press = false;
  constructor(private m: Modes) { this.marks = new CrashMarks(m.g); }

  begin(e: EventDef, again: boolean): void {
    const g = this.m.g, p = g.vehicles.player, view = this.m.view; this.e = e; this.star = 0; this.horn = -9; this.minute = this.told = false; const free = e.id === FREE;
    if (!free) {
      if (this.m.fromRoam) this.from = { pos: { ...this.last.pos }, heading: this.last.heading, speed: 25 }; else if (!again || this.m.fromMenu) this.from = null; // a retry keeps its place, a fresh start from the menu does not
      if (this.from) { const s = g.world.resetPoint(this.from.pos, this.from.heading); this.m.place(p, s, 28); }
    }
    if (free) { const s = this.m.challenge.resume; this.m.challenge.resume = null; if (s) { const q = g.world.resetPoint(s.pos, s.heading); this.m.place(p, q, 20); } this.m.challenge.begin(); }
    this.roaming = free; this.outside = false; this.saveT = 0; this.keep();
    view.objective = free ? '' : 'Smash. Bank. Repeat.'; this.m.open(free ? 'roam' : 'rush', 'cool'); if (!free) this.board();
  }
  private keep(): void { const v = this.m.g.vehicles.player; if (v.wrecked || v.grounded < 3) return; Object.assign(this.last.pos, v.pos); this.last.heading = v.speed > 4 ? headingOf(v.vel.x, v.vel.z) : headingOf(v.fwd.x, v.fwd.z); }

  step(dt: number): void {
    const g = this.m.g, view = this.m.view; if (view.phase !== 'play') return; if ((this.saveT -= dt) <= 0) { this.saveT = 0.5; this.keep(); }
    if (this.roaming) {
      if (this.siteHint && (g.input.pressed('flash') || g.input.pressed('confirm'))) { this.press = true; return; }
      this.m.challenge.step(dt); // two flashes with nobody around: the two-minute rush
      if (this.m.challenge.state !== 'none') this.horn = -9; else if (g.input.pressed('flash') || g.input.pressed('horn')) { if (view.timeUsed - this.horn < 0.7) { this.horn = -9; this.want = true; } else this.horn = view.timeUsed; }
      if (!this.told && view.timeUsed > 40 && g.save.d.stats.runs < 8) { this.told = true; g.events.emit('toast', { text: 'MIDNIGHT RUSH', sub: 'Flash your lights twice to start it', tone: 'info' }); }
      return;
    }
    const goals = this.e.goals!, s = g.score.total; while (this.star < 3 && s >= goals[this.star]) { this.star++; this.m.say('star', 'good', 0, String(this.star)); g.audio.play('ui_star'); } this.board();
    if (!this.minute && view.timeLeft! <= 60) { this.minute = true; this.m.say('minute', 'cool', 2.5); }
    if (this.m.clock(dt)) { this.m.say('time', 'cool'); g.audio.play('finish_win'); g.fx.slowmo(0.25, 1.2, 0.5); this.m.flag(); }
  }
  private want = false;
  /** Starting a run inside a physics step would pull the floor away under the others: do it between frames. */
  frame(realDt: number): void {
    if (this.want) { this.want = false; this.m.rush(); return; } if (this.roaming) this.m.challenge.frame(); this.marks.update(realDt, this.roaming); if (!this.roaming || this.m.view.phase !== 'play') return;
    // an orange ring lies on the road, so racing through it means nothing: slow down in it or press the lights, as at a start line.
    // Never while a side task runs or a rival leads the way
    const g = this.m.g, me = g.vehicles.player, site = this.m.challenge.state === 'none' && !g.tasks.current ? this.marks.inside() : null; if (!site) { this.outside = true; this.press = false; if (this.siteHint) { this.siteHint = false; g.ui.hint(null); } return; }
    if (!this.outside || me.wrecked) return; if (me.speed < 10 || this.press) { this.press = false; this.siteHint = false; g.ui.hint(null); g.startRun('pileup', 'crash-' + site.id); } else if (!this.siteHint) { this.siteHint = true; g.ui.hint(`${site.name.toUpperCase()}: PRESS LIGHTS TO CRASH HERE`); }
  }

  /** The leaderboard is you against the three stars. The number in front of a row is a number of stars, also yours. */
  private board(): void {
    const g = this.m.g, goals = this.e.goals!, s = g.score.total + Math.round(g.score.chain.pot * g.score.chain.mult * (g.score.chain.atRisk ? 0 : 1)); let i = 0, mine = false;
    for (let k = 2; k >= -1; k--) { const at = k >= 0 ? goals[k] : -1; if (!mine && s >= at) { mine = true; const r = this.m.row(i); r.id = 1; r.name = 'You'; r.color = 0xf4f7ff; r.place = this.star; i++; r.score = s; r.you = true; r.out = false; r.gap = undefined; } if (k < 0) break; const r = this.m.row(i); r.id = -1 - k; r.name = k ? 'stars' : 'star'; r.color = 0xffb719; r.place = k + 1; i++; r.score = at; r.you = false; r.out = false; r.gap = undefined; }
    this.m.view.standings.length = i;
  }
  spot(): Spot { const g = this.m.g, v = g.vehicles.player, s = g.world.resetPoint(v.wrecked ? v.pos : this.last.pos, this.last.heading), o = this.spot_; Object.assign(o.pos, s.pos); o.heading = s.heading; o.speed = 21; return o; }
  flag(): void { this.m.honour.donut(); }
  result(r: RunResult): void { const g = this.e.goals; r.stars = g ? g.filter((x) => r.score >= x).length : 0; r.headline = headline({ mode: 'roam', place: 0, stars: r.stars }); }
  clear(): void { if (this.roaming) this.m.challenge.end(); this.roaming = false; this.want = false; this.marks.show(false); }
}
