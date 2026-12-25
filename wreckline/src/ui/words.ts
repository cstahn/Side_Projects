/** Every word of the club is explained once, in one short line, at the moment it matters, and never two at a time. What was said is kept in save.d.words,
 * together with a few lessons that found no free bit in save.d.tutorial: 'drift' (teach.ts), 'ahead' (hud/suggest.ts). */
import type { Game } from '../core/contracts';

export const WORDS = {
  scrap: 'Scrap buys paint and tuning in the garage', level: 'Fame fills the bar. Every level brings one new thing', stars: 'Stars stay. You can come back for the missing ones', club: 'The club has orders for you: three at a time, in the menu',
  goals: 'Every vehicle has three goals, and a paint for all three', scramble: 'Scramble: checkpoints in any order, then the finish', duel: 'Three wins against one rival, and their car is yours', plate: 'Plates and stamps hang on the club wall',
} as const;
export type Word = keyof typeof WORDS;
export const told = (g: Game, w: string): boolean => !!g.save.d.words?.includes(w);
export function tell(g: Game, w: string): void { const L = (g.save.d.words ??= []); if (!L.includes(w)) { L.push(w); g.save.touch(); } }
/** The first of these that was never explained, and from now on it was. '' = nothing new. */
export function explain(g: Game, ...of: (Word | false)[]): string { for (const w of of) if (w && !told(g, w)) { tell(g, w); return WORDS[w]; } return ''; }
