/**
 * CHALLENGES in free roam. Come up behind a cruising rival and flash your lights: they start right here, or lead you to a start line.
 * Start lines of events are green rings on the road; roam.ts offers their event to whoever drives into one. Everything ends in g.startRun(),
 * which needs to happen between frames.
 */
import type { V3 } from '../core/types';
import { headingOf } from '../core/math';
import type { RivalKey } from '../rivals/drivers';
import { navOf } from '../rivals/nav';
import type { Rival } from '../rivals/rival';
import type { Rivals } from '../rivals/rivals';
import { Mark } from './columns';
import { duelEvent, duelId, stake, winsOf } from './duel';
import type { EventDef } from './events';
import type { Modes } from './modes';
import { feel } from './race';
import { racesOf, table } from './races';
import { eventOpen } from '../tasks/economy';

export interface StartLine { id: string; name: string; type: 'circuit' | 'sprint' | 'scramble' | 'duel'; pos: V3; open: boolean }
const REACH = 55, FAR = 180, RING = 6.5;
export class Challenge {
  state: 'none' | 'here' | 'follow' = 'none'; who: Rival | null = null; readonly starts: StartLine[] = []; /** The duel that a retry repeats, per rival. */ private duels = new Map<string, EventDef>(); /** Wins against that rival when it was made: after a win the next one is a new one, longer and in another light. */ private rung = new Map<string, number>();
  private t = 0; private cool = 0; private want: { id: string } | null = null; private to: V3 = { x: 0, y: 0, z: 0 }; private toHead = 0; private farT = 0; private src: unknown = null; private level = -1; private nudged = false;
  constructor(private m: Modes) {}
  event(id: string | undefined): EventDef | undefined { const e = id ? this.duels.get(id) : undefined; return e?.duel && this.rung.get(id!) !== winsOf(this.m.g.save.d, e.duel as RivalKey) ? undefined : e; }
  begin(): void { this.quiet.clear(); this.now = 0; this.state = 'none'; this.who = null; this.want = null; this.t = this.cool = 0; this.level = -1; this.lines(); }
  end(): void { if (this.who) this.who.cruise.lead(null); this.state = 'none'; this.who = null; this.m.columns.hide(); }

  /** Rings at every start, two of them never on the same spot. */
  private lines(): void {
    const g = this.m.g, d = g.save.d; if (this.src === g.world.lanes && this.level === d.level) return; this.src = g.world.lanes; this.level = d.level; this.starts.length = 0; const nav = navOf(g.world as never); if (nav) { feel(g, nav); table(g.world, nav, true); } /* now, while the screen is dark, not when somebody flashes */ const C = this.m.columns; C.begin();
    for (const e of racesOf(g.world).all) { const r = e.race!, p: V3 = { x: r.start.x, y: 0, z: r.start.z }; for (let k = 0; k < 4 && this.starts.some((s) => Math.hypot(s.pos.x - p.x, s.pos.z - p.z) < 22); k++) { p.x += Math.sin(r.start.heading) * 24; p.z += Math.cos(r.start.heading) * 24; } p.y = r.start.y ?? g.world.groundY(p.x, p.z); this.starts.push({ id: e.id, name: e.name, type: r.type, pos: p, open: eventOpen(d, e.id) }); }
    for (const s of this.starts) if (s.open) C.put(s.pos.x, s.pos.y, s.pos.z, Mark.Start, RING); C.end();
  }

  step(dt: number): void {
    const g = this.m.g, me = g.vehicles.player; this.cool -= dt; if (this.state === 'none') { if (g.input.pressed('flash') || g.input.pressed('horn')) this.flash(); this.nudge(); return; } this.t += dt; const r = this.who!, v = r.vehicle; if (v.wrecked || g.vehicles.byId(r.id) !== v) { this.gaveUp(r, v.wrecked ? 'Wrecked on the way. Find them again' : 'Gone. Find them again'); return; }
    if (this.state === 'here') { if (this.t > 1.3) this.duel(r, this.standing(me.pos, headingOf(me.fwd.x, me.fwd.z)), true); return; }
    const d = Math.hypot(v.pos.x - me.pos.x, v.pos.z - me.pos.z); this.farT = d > 230 ? this.farT + dt : Math.max(0, this.farT - dt); if (this.farT > 14 || this.t > 150) { r.speak('gone'); this.gaveUp(r, 'Tired of waiting. Find them again, then flash'); return; } if (d > 125 && !r.cruise.arrived && this.cool < 0) { this.cool = 14; r.speak('wait'); } // they stand at the side of the road until you are near again (cruise.ts)
    if (r.cruise.arrived && d < 22) this.duel(r, { ...this.to, heading: this.toHead }, false); else if (r.cruise.arrived && this.t > 8 && this.cool < 0) { this.cool = 12; r.speak('wait'); }
  }
  /** Once per frame: starting a run inside a physics step would pull the floor away under the others. */
  frame(): void { const w = this.want; if (!w) return; this.want = null; this.m.g.startRun('race', w.id); }
  /** The one to follow has had enough. Said out loud: nobody drives after a sign that means nothing any more. */
  private gaveUp(r: Rival, why: string): void { this.over(); this.m.g.ui.callout(`${r.name.toUpperCase()} GAVE UP`, why, 'bad'); this.m.g.audio.play('ui_back', { vol: 0.8 }); }
  /** Where the way ends, while somebody leads there: the sign shows the corners of the way they take. */ get line_(): V3 | null { return this.state === 'follow' ? this.to : null; }
  private over(): void { if (this.who) this.who.cruise.lead(null); this.state = 'none'; this.who = null; this.cool = 4; this.m.view.objective = ''; }

  // ---- the offer: somebody worth racing is right in front (roam.ts shows it, and it stays up for four seconds after they pull away)
  private seenT = 0; private seenId = 0; private quiet = new Map<string, number>(); private now = 0; /** The one the player picked on the map: that one comes first, whoever else is near. */ prey = ''; private isPrey(r: Rival): boolean { return !!this.prey && (r.key === this.prey || String(r.id) === this.prey); }
  /** That one is close enough to race. */ hunted(): Rival | null { const g = this.m.g, me = g.vehicles.player.pos; if (!this.prey) return null; const r = (g.rivals as unknown as Rivals).list.find((q) => this.isPrey(q)); return r && !r.vehicle.wrecked && Math.hypot(r.vehicle.pos.x - me.x, r.vehicle.pos.z - me.z) < 60 && Math.abs(r.vehicle.pos.y - me.y) < 6 ? r : null; }
  /** Nobody at all before then. */ private rest = 0;
  /** The rival to offer, or null. `held` = the one on offer already: a little more slack for that one. */
  ahead(dt: number, held: string): Rival | null {
    const H = this.hunted(); if (H) return H; const g = this.m.g, me = g.vehicles.player, R = g.rivals as unknown as Rivals; this.now += dt; let best: Rival | null = null, bd = 99; if (this.cool <= 0 && (held || this.now > this.rest)) for (const r of R.list) { const v = r.vehicle, dx = v.pos.x - me.pos.x, dz = v.pos.z - me.pos.z, d = Math.hypot(dx, dz), h = r.key === held; if (v.wrecked || d > (h ? REACH : 38) || d >= bd || dx * me.fwd.x + dz * me.fwd.z < d * (h ? 0.3 : 0.75) || Math.abs(v.pos.y - me.pos.y) > 6 || (!h && (this.quiet.get(r.key) ?? 0) > this.now)) continue; bd = d; best = r; }
    if (!best) { this.seenId = 0; return null; } if (best.id !== this.seenId) { this.seenId = best.id; this.seenT = 0; } this.seenT += dt; return best.key === held || this.seenT > 0.5 ? best : null;
  }
  /** Nobody pressed: not again for a while. */ declined(key: string): void { this.quiet.set(key, this.now + 25); this.rest = this.now + 12; }
  /** Pressed while the offer stood. That always counts, even when they are a little further on by now. */
  accept(key: string): void { const r = this.front() ?? (this.m.g.rivals as unknown as Rivals).list.find((q) => q.key === key); if (!r || r.vehicle.wrecked) { this.m.say('notNow', 'cool', 0, r?.name ?? 'Nobody'); return; } this.take(r); }
  /** The nearest one in front of the bonnet, near enough to see the lights. */
  private front(): Rival | null { const H = this.hunted(); if (H) return H; const g = this.m.g, me = g.vehicles.player; let best: Rival | null = null, bd = REACH; for (const r of (g.rivals as unknown as Rivals).list) { const v = r.vehicle, dx = v.pos.x - me.pos.x, dz = v.pos.z - me.pos.z, d = Math.hypot(dx, dz); if (d < bd && !v.wrecked && dx * me.fwd.x + dz * me.fwd.z > -6 && Math.abs(v.pos.y - me.pos.y) < 6) { bd = d; best = r; } } return best; }

  /** Lights! Is there a racer in front of the bonnet? */
  private flash(): void {
    const g = this.m.g, me = g.vehicles.player, R = g.rivals as unknown as Rivals; const best = this.front(); let far = null as Rival | null, fd = FAR; for (const r of R.list) { const v = r.vehicle, d = Math.hypot(v.pos.x - me.pos.x, v.pos.z - me.pos.z); if (d < fd && !v.wrecked) { fd = d; far = r; } }
    if (!best) { if (far && this.cool <= 0) { this.cool = 1.5; this.m.say('tooFar', 'cool', 0, far.name.split(' ')[0].toUpperCase() === 'THE' ? far.name : far.name.split(' ')[0]); } return; }
    if (this.cool > 0) { best.speak('no'); this.m.say('notNow', 'cool', 0, best.name); return; } this.take(best);
  }
  private take(best: Rival): void {
    const g = this.m.g; g.audio.play('horn', { pos: best.vehicle.pos, rate: 1.15 }); this.who = best; this.t = this.farT = 0; const line = g.rng.chance(0.55) ? this.line(best) : null; best.honk();
    if (line) { this.state = 'follow'; this.to = { x: line.x, y: line.y, z: line.z }; this.toHead = line.heading; best.cruise.lead(this.to); best.speak('follow'); this.m.say('duelFollow', 'hot', 0, best.name, `Follow ${best.name}. You win: ${stake(g.save.d, best.key as RivalKey)}`); this.m.view.objective = `Follow ${best.name}. You win: ${stake(g.save.d, best.key as RivalKey)}`; } else { this.state = 'here'; best.speak('here'); this.m.say('duelOn', 'hot', 0, best.name, `From here! You win: ${stake(g.save.d, best.key as RivalKey)}`); this.m.view.objective = `${best.name}: from here! You win: ${stake(g.save.d, best.key as RivalKey)}`; }
  }
  /** A straight 180 to 700 m of road away, to race from. */
  private line(r: Rival): { x: number; y: number; z: number; heading: number } | null {
    const g = this.m.g, nav = navOf(g.world as never); if (!nav) return null; const v = r.vehicle, s = nav.snap(v.pos, headingOf(v.fwd.x, v.fwd.z), 40); if (!s) return null; const all = racesOf(g.world).all.map((e) => e.race!.start); for (let k = 0; k < 6; k++) { const a = all[Math.floor(g.rng.next() * all.length)], y = a.y ?? g.world.groundY(a.x, a.z), w = nav.find(s, nav.goal({ x: a.x, y, z: a.z }, 10), {}, v.speed); if (w && w.len > 180 && w.len < 700) return { x: a.x, y, z: a.z, heading: a.heading }; } return null;
  }
  private standing(p: V3, h: number): { x: number; y: number; z: number; heading: number } { const nav = navOf(this.m.g.world as never)!, s = nav.snap(p, h, 80); if (!s) return { ...p, heading: h }; const e = nav.edges[s.edge], at = Math.min(e.len - 3, s.s + 8), q = nav.pointAt(e, at, { x: 0, y: 0, z: 0 }); return { ...q, heading: nav.headingAt(e, at) }; }
  private duel(r: Rival, at: { x: number; y: number; z: number; heading: number }, here: boolean): void {
    const g = this.m.g, k = r.key as RivalKey, e = duelEvent(g.world, k, at, winsOf(g.save.d, k), g.rng.int(1, 9999), here); this.over(); if (!e) { r.speak('no'); return; } this.duels.set(duelId(k), e); this.rung.set(duelId(k), winsOf(g.save.d, k)); this.want = { id: e.id };
  }
  /** From the menu: a duel at the usual place. */
  arrange(k: RivalKey): string | null { const g = this.m.g, s = racesOf(g.world).all[0]?.race?.start; if (!s) return null; const e = duelEvent(g.world, k, { x: s.x, y: s.y ?? g.world.groundY(s.x, s.z), z: s.z, heading: s.heading }, winsOf(g.save.d, k), g.rng.int(1, 9999), false); if (!e) return null; this.duels.set(e.id, e); this.rung.set(e.id, winsOf(g.save.d, k)); return e.id; }

  /** The green ring the player stands in. */
  ring(): StartLine | null { const p = this.m.g.vehicles.player.pos; for (const s of this.starts) if (s.open && Math.abs(p.x - s.pos.x) < RING && Math.abs(p.z - s.pos.z) < RING && Math.abs(p.y - s.pos.y) < 4) return s; return null; }
  private nudge(): void { const g = this.m.g; if (this.nudged || g.save.d.stats.runs > 12 || this.m.goal?.order) return; const me = g.vehicles.player; for (const r of g.rivals.list) { const v = r.vehicle, d = Math.hypot(v.pos.x - me.pos.x, v.pos.z - me.pos.z); if (d < 32 && (v.pos.x - me.pos.x) * me.fwd.x + (v.pos.z - me.pos.z) * me.fwd.z > 0) { this.nudged = true; g.events.emit('toast', { text: r.name.toUpperCase(), sub: 'Flash your lights to race', tone: 'info' }); return; } } }
}
