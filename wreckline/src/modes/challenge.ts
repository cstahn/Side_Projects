/**
 * CHALLENGES in free roam. Come up behind a cruising rival and flash your lights: they start right here, or lead you to a start line.
 * Start lines of events are green rings on the road: stop in one to start. Everything ends in g.startRun(), which needs to happen between frames.
 */
import type { V3 } from '../core/types';
import { headingOf } from '../core/math';
import type { RivalKey } from '../rivals/drivers';
import { navOf } from '../rivals/nav';
import type { Rival } from '../rivals/rival';
import type { Rivals } from '../rivals/rivals';
import { Mark } from './columns';
import { duelEvent, duelId, winsOf } from './duel';
import type { EventDef } from './events';
import type { Modes, Spot } from './modes';
import { feel } from './race';
import { racesOf, table } from './races';

export interface StartLine { id: string; name: string; type: 'circuit' | 'sprint' | 'scramble' | 'duel'; pos: V3; open: boolean }
const REACH = 55, RING = 6.5;
export class Challenge {
  state: 'none' | 'here' | 'follow' = 'none'; who: Rival | null = null; readonly starts: StartLine[] = []; /** The duel that a retry repeats, per rival. */ private duels = new Map<string, EventDef>();
  private t = 0; private cool = 0; private want: { id: string } | null = null; private to: V3 = { x: 0, y: 0, z: 0 }; private toHead = 0; private farT = 0; private inside: StartLine | null = null; private inT = 0; private out = false; private src: unknown = null; private level = -1; private nudged = false;
  /** Where free roam goes on after an event that was started from the street. */ resume: Spot | null = null;
  constructor(private m: Modes) {}
  event(id: string | undefined): EventDef | undefined { return id ? this.duels.get(id) : undefined; }
  begin(): void { this.state = 'none'; this.who = null; this.want = null; this.t = this.cool = 0; this.inside = null; this.inT = 0; this.out = false; this.level = -1; this.lines(); }
  end(): void { if (this.who) this.who.cruise.lead(null); this.state = 'none'; this.who = null; this.m.columns.hide(); }

  /** Rings at every start, two of them never on the same spot. */
  private lines(): void {
    const g = this.m.g, d = g.save.d; if (this.src === g.world.lanes && this.level === d.level) return; this.src = g.world.lanes; this.level = d.level; this.starts.length = 0; const nav = navOf(g.world as never); if (nav) { feel(g, nav); table(g.world, nav, true); } /* now, while the screen is dark, not when somebody flashes */ const C = this.m.columns; C.begin();
    for (const e of racesOf(g.world).all) { const r = e.race!, p: V3 = { x: r.start.x, y: 0, z: r.start.z }; for (let k = 0; k < 4 && this.starts.some((s) => Math.hypot(s.pos.x - p.x, s.pos.z - p.z) < 22); k++) { p.x += Math.sin(r.start.heading) * 24; p.z += Math.cos(r.start.heading) * 24; } p.y = r.start.y ?? g.world.groundY(p.x, p.z); this.starts.push({ id: e.id, name: e.name, type: r.type, pos: p, open: d.level >= e.level }); }
    for (const s of this.starts) if (s.open) C.put(s.pos.x, s.pos.y, s.pos.z, Mark.Start, RING); C.end();
  }

  step(dt: number): void {
    const g = this.m.g, me = g.vehicles.player; this.cool -= dt; if (this.state === 'none') { const lights = g.input.pressed('flash') || g.input.pressed('horn'); if (this.inside && this.out && (lights || g.input.pressed('confirm'))) { this.begin_(this.inside); return; } if (lights) this.flash(); this.rings(dt); this.nudge(); return; } this.t += dt; const r = this.who!, v = r.vehicle; if (v.wrecked || g.vehicles.byId(r.id) !== v) { this.over(); return; }
    if (this.state === 'here') { if (this.t > 1.3) this.duel(r, this.standing(me.pos, headingOf(me.fwd.x, me.fwd.z)), true); return; }
    const d = Math.hypot(v.pos.x - me.pos.x, v.pos.z - me.pos.z); this.farT = d > 190 ? this.farT + dt : 0; if (this.farT > 7 || this.t > 110) { r.speak('gone'); this.over(); return; }
    this.m.view.next = v.pos; if (r.cruise.arrived && d < 22) this.duel(r, { ...this.to, heading: this.toHead }, false); else if (r.cruise.arrived && this.t > 8 && this.cool < 0) { this.cool = 12; r.speak('wait'); }
  }
  /** Once per frame: starting a run inside a physics step would pull the floor away under the others. */
  frame(): void { const w = this.want; if (!w) return; this.want = null; const v = this.m.g.vehicles.player; this.resume = { pos: { ...v.pos }, heading: headingOf(v.fwd.x, v.fwd.z), speed: 20 }; this.m.g.startRun('race', w.id); }
  private over(): void { if (this.who) this.who.cruise.lead(null); this.state = 'none'; this.who = null; this.cool = 4; this.m.view.objective = ''; this.m.view.next = undefined; }

  /** Lights! Is there a racer in front of the bonnet? */
  private flash(): void {
    const g = this.m.g, me = g.vehicles.player, R = g.rivals as unknown as Rivals; let best: Rival | null = null, bd = REACH; for (const r of R.list) { const v = r.vehicle, dx = v.pos.x - me.pos.x, dz = v.pos.z - me.pos.z, d = Math.hypot(dx, dz); if (d < bd && !v.wrecked && dx * me.fwd.x + dz * me.fwd.z > -6 && Math.abs(v.pos.y - me.pos.y) < 6) { bd = d; best = r; } } if (!best) return;
    if (this.cool > 0) { best.speak('no'); return; } g.audio.play('horn', { pos: best.vehicle.pos, rate: 1.15 }); this.who = best; this.t = this.farT = 0; const line = g.rng.chance(0.55) ? this.line(best) : null; best.honk();
    if (line) { this.state = 'follow'; this.to = { x: line.x, y: line.y, z: line.z }; this.toHead = line.heading; best.cruise.lead(this.to); best.speak('follow'); this.m.view.objective = `Follow ${best.name}`; } else { this.state = 'here'; best.speak('here'); this.m.view.objective = `${best.name}: from here!`; }
  }
  /** A straight 180 to 700 m of road away, to race from. */
  private line(r: Rival): { x: number; y: number; z: number; heading: number } | null {
    const g = this.m.g, nav = navOf(g.world as never); if (!nav) return null; const v = r.vehicle, s = nav.snap(v.pos, headingOf(v.fwd.x, v.fwd.z), 40); if (!s) return null; const all = racesOf(g.world).all.map((e) => e.race!.start); for (let k = 0; k < 6; k++) { const a = all[Math.floor(g.rng.next() * all.length)], y = a.y ?? g.world.groundY(a.x, a.z), w = nav.find(s, nav.goal({ x: a.x, y, z: a.z }, 10), {}, v.speed); if (w && w.len > 180 && w.len < 700) return { x: a.x, y, z: a.z, heading: a.heading }; } return null;
  }
  private standing(p: V3, h: number): { x: number; y: number; z: number; heading: number } { const nav = navOf(this.m.g.world as never)!, s = nav.snap(p, h, 80); if (!s) return { ...p, heading: h }; const e = nav.edges[s.edge], at = Math.min(e.len - 3, s.s + 8), q = nav.pointAt(e, at, { x: 0, y: 0, z: 0 }); return { ...q, heading: nav.headingAt(e, at) }; }
  private duel(r: Rival, at: { x: number; y: number; z: number; heading: number }, here: boolean): void {
    const g = this.m.g, k = r.key as RivalKey, e = duelEvent(g.world, k, at, winsOf(g.save.d, k), g.rng.int(1, 9999), here); this.over(); if (!e) { r.speak('no'); return; } this.duels.set(duelId(k), e); this.want = { id: e.id };
  }
  /** From the menu: a duel at the usual place. */
  arrange(k: RivalKey): string | null { const g = this.m.g, s = racesOf(g.world).all[0]?.race?.start; if (!s) return null; const e = duelEvent(g.world, k, { x: s.x, y: s.y ?? g.world.groundY(s.x, s.z), z: s.z, heading: s.heading }, winsOf(g.save.d, k), g.rng.int(1, 9999), false); if (!e) return null; this.duels.set(e.id, e); return e.id; }

  /** Stop in a green ring, or press the lights in it, to start its event. Racing through means nothing; nor does it while a side task runs. */
  private rings(dt: number): void {
    const g = this.m.g, me = g.vehicles.player; let at: StartLine | null = null; if (!g.tasks.current) for (const s of this.starts) if (s.open && Math.abs(me.pos.x - s.pos.x) < RING && Math.abs(me.pos.z - s.pos.z) < RING && Math.abs(me.pos.y - s.pos.y) < 4) { at = s; break; }
    if (at !== this.inside) { this.inside = at; this.inT = 0; if (at && this.out) { g.ui.hint(`${at.name.toUpperCase()}: PRESS LIGHTS TO RACE`); g.audio.play('ui_tap', { vol: 0.6 }); } else g.ui.hint(null); } if (!at) this.out = true; if (!at || !this.out) return;
    this.inT = me.speed < 5 && !me.wrecked ? this.inT + dt : 0; if (this.inT > 0.7) this.begin_(at);
  }
  private begin_(s: StartLine): void { this.out = false; this.inside = null; this.m.g.ui.hint(null); this.want = { id: s.id }; }
  private nudge(): void { const g = this.m.g; if (this.nudged || g.save.d.stats.runs > 12) return; const me = g.vehicles.player; for (const r of g.rivals.list) { const v = r.vehicle, d = Math.hypot(v.pos.x - me.pos.x, v.pos.z - me.pos.z); if (d < 32 && (v.pos.x - me.pos.x) * me.fwd.x + (v.pos.z - me.pos.z) * me.fwd.z > 0) { this.nudged = true; g.events.emit('toast', { text: r.name.toUpperCase(), sub: 'Flash your lights to race', tone: 'info' }); return; } } }
}
