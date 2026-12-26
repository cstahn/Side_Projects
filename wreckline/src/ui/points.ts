/** One score, the same number in the corner, in the list and on the pause screen. What is not banked yet is always shown apart from it. */
import type { Game } from '../core/contracts';

/** The arena counts its own points; everywhere else the score is what is safe in the bank. */
export function scoreNow(g: Game): number {
  const v = g.modes.view; if (v.mode === 'arena') { for (const s of v.standings) if (s.you) return s.score; return 0; } return g.score.total;
}
/** Points of the running chain: they still have to be banked. The arena has no chain. */
export function loose(g: Game): number { const c = g.score.chain; return c.active && g.modes.view.mode !== 'arena' ? Math.round(c.pot * (c.atRisk ? 1 : c.mult)) : 0; }

/** What the save knew about this event before the run. The run itself overwrites it, and the result wants to say by how much it was beaten. */
export class Before {
  id = ''; best = 0; time = 0; /** How long it took: stands still once the run is decided. */ used = 0; private open = true;
  /** A new run starts: look again. */ reset(): void { this.open = true; }
  /** While a run is on. Looks once, before the run has written anything. */
  note(g: Game): void { const e = eventOf(g), p = g.modes.view.phase; if (p === 'play') this.used = g.modes.view.timeUsed; if (!e || !this.open || p === 'results' || p === 'outro') return; this.open = false; this.used = 0; this.id = e.id; this.best = g.save.d.events[e.id]?.best ?? 0; this.time = bestTime(e.id); }
}
export const eventOf = (g: Game): { id: string } | undefined => (g.modes as unknown as { event?: { id: string } }).event;

// best race times are kept on this device
const KEY = 'wl.times'; let times: Record<string, number> | null = null;
const all = (): Record<string, number> => { if (!times) { try { times = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Record<string, number>; } catch { times = {}; } } return times ?? (times = {}); };
/** The save was erased. */ export function forgetTimes(): void { times = {}; try { localStorage.removeItem(KEY); } catch { /* private mode */ } }
export const bestTime = (id: string): number => all()[id] ?? 0;
export function keepTime(id: string, s: number): void { const t = all(); if (!(s > 0) || (t[id] && t[id] <= s)) return; t[id] = s; /* not rounded: the same clock must show the same tenth */ try { localStorage.setItem(KEY, JSON.stringify(t)); } catch { /* private mode */ } }
