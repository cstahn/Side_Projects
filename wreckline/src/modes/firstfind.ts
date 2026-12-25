/**
 * THE FIRST FREE ROAM. Whoever has never found anything gets one task with a reason and a reward: "Smash 1 of 40 billboards: +50 scrap", at a board that is near and
 * stands beside a road. It is an ordinary goal with an `order` on it, and as long as that stands nothing else is offered: no jobs, no starts, no challenges, no pink sign
 * (roam.ts, tasks.ts, hud.ts ask for it). Every other find that is a goal says what to do and what it pays too (`task`, roam.ts), but keeps nobody from anything. It ends with the find, with another goal, by driving far away from it, or after two and a half minutes. Until there is a first find every free roam begins this way.
 */
import type { Game, Goal } from '../core/contracts';
import type { V3 } from '../core/types';
import { headingOf } from '../core/math';
import { navOf } from '../rivals/nav';
import { scrapFor, type Collect, type Collectible, type CollectKind } from '../tasks/collect';
import type { Modes } from './modes';

/** Metres by road that count as near, seconds until it is no longer asked for, and metres further away than the car has been that count as leaving. */
export const NEAR = 275, LONG = 150, OFF = 320;
/** What to do with a find and what it pays, for the line under the sign. `where`: " above you" when it does not stand at the height of the car. */
const DO: Record<CollectKind, string> = { billboard: 'Smash the billboard', gate: 'Drive through the gate', jump: 'Land the jump' };
export const taskOf = (g: Game, c: Collectible, where = ''): string => `${(c as { secret?: boolean }).secret ? 'Drive into the secret place' : DO[c.kind]}${where}: +${scrapFor(g, c.kind)} scrap`;
/** Does it stand beside a road and at its height? What the menu sends somebody to should be seen from the wheel. */
export function atRoad(g: Game, p: V3): boolean { const nav = navOf(g.world as never), q = nav?.snap(p, undefined, 30); return !!nav && !!q && Math.abs(nav.pointAt(nav.edges[q.edge], q.s, { x: 0, y: 0, z: 0 }).y - p.y) <= 2.5; }
const NAME: Record<CollectKind, string> = { billboard: 'Billboard', gate: 'Gate', jump: 'Big jump' };

export class FirstFind {
  private on = false; private asked = false; private t = 0; private least = 1e9;
  constructor(private m: Modes) {}
  begin(): void { if (this.m.goal?.order) this.m.setGoal(null); this.on = !this.m.g.save.d.found.length; this.asked = false; this.t = 0; this.least = 1e9; }
  step(dt: number): void {
    if (!this.on) return; const m = this.m, g = m.g, G = m.goal, me = g.vehicles.player; this.t += dt; if (g.save.d.found.length) { this.end(); return; }
    if (!this.asked) { if (this.t < 0.1) return; /* the menu sets its goal after the run has begun */ this.asked = true; const q = G && (G.kind !== 'find' || G.picked) ? null : this.pick(G); if (q) m.setGoal({ kind: 'find', id: q.id, name: q.name ?? NAME[q.kind], pos: q.pos, order: this.order(q.kind) }); else this.on = false; return; }
    if (!G?.order) { this.on = false; return; } /* the player wants to go somewhere else */ const d = Math.hypot(G.pos.x - me.pos.x, G.pos.z - me.pos.z); this.least = Math.min(this.least, d); if (this.t > LONG || d > this.least + OFF) this.end();
  }
  private end(): void { this.on = false; if (this.m.goal?.order) this.m.setGoal(null); }
  private get finds(): Collect { return this.m.g.tasks.collect as Collect; }
  private order(k: CollectKind): string { const n = this.finds.counts[k].total, s = `+${scrapFor(this.m.g, k)} scrap`; return k === 'billboard' ? `Smash 1 of ${n} billboards: ${s}` : k === 'gate' ? `Drive through 1 of ${n} gates: ${s}` : `Land 1 of ${n} big jumps: ${s}`; }
  /** A billboard at the height of the road, close to it, and by road the nearest without turning round. One the player asked for stays when it is near. */
  private pick(G: Goal | null): Collectible | null {
    const g = this.m.g, me = g.vehicles.player, nav = navOf(g.world as never), L = this.finds.list, own = G && L.find((c) => c.id === G.id); if (own && !(own as { secret?: boolean }).secret && Math.hypot(own.pos.x - me.pos.x, own.pos.z - me.pos.z) < NEAR && own.kind === 'billboard') return own;
    const s = nav?.snap(me.pos, headingOf(me.fwd.x, me.fwd.z), 60); if (!nav || !s) return own ?? null; let best: Collectible | null = null, bd = 1e9;
    for (const c of L) { if (c.kind !== 'billboard' || (c as { secret?: boolean }).secret || Math.abs(c.pos.x - me.pos.x) > 700 || Math.abs(c.pos.z - me.pos.z) > 700) continue; const q = nav.snap(c.pos, undefined, 30); if (!q || Math.abs(nav.pointAt(nav.edges[q.edge], q.s, { x: 0, y: 0, z: 0 }).y - c.pos.y) > 2.5) continue; const side = Math.max(0, q.dist - nav.edges[q.edge].half), w = nav.find(s, nav.goal(c.pos, 14), {}, 10), d = (w?.len ?? 1e9) + side * 12; if (d < bd && d > 70) { bd = d; best = c; } }
    return best ?? own ?? null;
  }
}
