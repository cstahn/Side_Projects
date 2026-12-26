/**
 * What the run that is going on has brought so far, noted every few seconds in a line of its own. A phone can end a page at any moment, in front of the player (out of memory)
 * or in the background without a word. The next start then pays that run the way QUIT would have paid it (tasks/economy.ts payHalfway), and forgets it.
 * It is never paid twice: the note knows how many runs the save had counted, and a run that was paid is counted.
 */
import type { Game, ISave, RunResult } from './contracts';
import type { ModeId } from './types';
import { payHalfway } from '../tasks/economy';
import type { Store } from './save';

export const RUN = 'wreckline.run';
export interface RunNote { at: number; mode: ModeId; title: string; /** Only events of free roam keep a best score. */ event?: string; duel?: true; /** Banked and still at risk. */ score: number; /** Points of an earlier part of the drive: paid then. */ had: number; best: number; wrecks: number; smashes: number; sec: number; /** Metres, seconds in the air, seconds. */ way: [number, number, number]; /** save.d.stats.runs. */ runs: number }
interface ModesLike { live: boolean; carried: number; event: { id: string; mode: string; duel?: unknown }; tally: { wrecks: number; smashes: number; bestChain: number } }

/** Null = no run, or one that has not begun. */
export function noteOf(g: Game, now = Date.now()): RunNote | null {
  const m = g.modes as unknown as ModesLike | undefined, v = g.modes?.view, s = g.score as Game['score'] & { run?: { distance: number; airTime: number; seconds: number } }, c = s?.chain; if (!g.playing || !m?.live || v.phase === 'intro') return null;
  const r = s.run, loose = c.active && v.mode !== 'arena' ? c.pot * (c.atRisk ? 1 : c.mult) : 0;
  return { at: now, mode: v.mode, title: v.title, ...(m.event.mode === 'roam' ? { event: m.event.id } : {}), ...(m.event.duel ? { duel: true as const } : {}), score: Math.round(s.total + loose), had: m.event.id === 'roam' ? m.carried : 0, best: m.tally.bestChain, wrecks: m.tally.wrecks, smashes: m.tally.smashes, sec: Math.round(v.timeUsed * 10) / 10, way: [Math.round(r?.distance ?? 0), Math.round((r?.airTime ?? 0) * 10) / 10, Math.round(r?.seconds ?? 0)], runs: g.save.d.stats.runs };
}
export function keepNote(s: Store | null, n: RunNote | null): void { try { if (n) s?.setItem(RUN, JSON.stringify(n)); else s?.removeItem(RUN); } catch { /* full or blocked */ } }

/** Pays a run that was cut off. `born` = when this page began: a note younger than that is written by a game in another window. Null = there was none, or too little of it. */
export function payNote(s: Store | null, save: ISave & { flush?(): void }, born = Infinity): RunResult | null {
  let n: RunNote | null = null; try { n = JSON.parse(s?.getItem(RUN) ?? 'null') as RunNote | null; } catch { /* not a note */ } if (!n || typeof n !== 'object' || n.at > born) return null;
  const x = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : 0), W = Array.isArray(n.way) ? n.way : [0, 0, 0], S = save.d.stats;
  const r: RunResult = { mode: n.mode, title: String(n.title ?? '').slice(0, 40), place: 0, score: x(n.score), bestChain: x(n.best), wrecks: x(n.wrecks), smashes: x(n.smashes), scrap: 0, notoriety: 0, stars: 0, records: [], unlocked: [], headline: '' };
  const paid = n.runs === S.runs && ['race', 'arena', 'pileup', 'roam'].includes(n.mode) && payHalfway(save, r, x(n.sec), { had: x(n.had), duel: !!n.duel, eventId: typeof n.event === 'string' ? n.event : undefined, unread: true });
  if (paid) { S.distance += x(W[0]); S.airTime += x(W[1]); S.seconds += x(W[2]); save.touch(); save.flush?.(); /* first the save, then the note: killed between the two, nothing is lost */ } keepNote(s, null); return paid ? r : null;
}
