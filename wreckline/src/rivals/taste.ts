/** WHICH WAY? Every driver likes different roads. These tastes price the network in nav.ts; how somebody drives is in drivers.ts. */
import type { Game } from '../core/contracts';
import type { Cut, Edge, Taste } from './nav';
import type { RivalKey } from './drivers';

/** Pods on each road right now, counted at most twice a second. */
const counts = new Map<number, number>(); let countedAt = -1;
function busy(g: Game, e: Edge, near: (x: number, y: number, z: number) => number): number {
  const t = g.time.real + g.time.now; if (Math.abs(t - countedAt) > 0.5) { countedAt = t; counts.clear(); for (const v of g.vehicles.list) if (v.kind === 'traffic') { const s = near(v.pos.x, v.pos.y, v.pos.z); if (s >= 0) counts.set(s, (counts.get(s) ?? 0) + 1); } } return counts.get(e.seg) ?? 0;
}
export type Router = RivalKey | 'bot' | 'guide';
/** How badly each of them judges distances when choosing an order in a scramble. */
export const SLOPPY: Record<Router, number> = { nana: 0.04, dex: 0.12, moose: 0.45, prudence: 0.1, kid: 0.7, accountant: 0.02, bot: 0.12, guide: 0 };
const upTo = (risk: number, k = 1) => (c: Cut) => (c.risk <= risk ? k : Infinity);

export function tasteOf(who: Router, seed: number, g?: Game, near?: (x: number, y: number, z: number) => number): Taste {
  switch (who) {
    case 'nana': return { cut: upTo(0.35), noise: 0.02, seed };                                                 // the shortest clean way
    case 'dex': return { cut: () => 0.45, noise: 0.1, seed };                                                   // every shortcut there is
    case 'moose': return { cut: (c) => (c.half >= 5.5 ? 1 : Infinity), width: 1.6, noise: 0.12, seed };          // needs room
    case 'prudence': return { cut: () => Infinity, turn: 1.15, noise: 0.03, seed, extra: g && near ? (e) => (e.cut ? 0 : 1.3 * busy(g, e, near)) : undefined }; // the emptiest streets
    case 'kid': return { cut: (c) => (c.kind === 'jump' ? 0.12 : c.kind === 'yard' ? 0.55 : 0.85), noise: 0.28, seed }; // anything with a ramp
    case 'accountant': return { cut: upTo(0.5, 1.05), noise: 0.01, seed };
    case 'bot': return { cut: upTo(0.45, 1.1), noise: 0.04, seed };
    case 'guide': return { cut: () => 4, turn: 1.4, flip: 16, seed };                                                 // streets, and few corners: what a stranger finds. Shortcuts are for those who know them
  }
}
