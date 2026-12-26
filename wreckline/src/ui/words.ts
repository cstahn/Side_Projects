/** Every word of the club is explained once, in one short line, at the moment it matters, and never two at a time. What was said is kept in save.d.words,
 * together with lessons that found no free bit in save.d.tutorial: 'drift', 'corner1', 'corner2' (teach.ts), 'ahead' (hud/suggest.ts), 'gas', 'turbo', 'fire', 'diamond', 'band' (coach.ts), 'turbo1', 'turbo2' = used once, twice (hud/touch.ts). */
import type { Game } from '../core/contracts';
import { sentence } from './dom';

export const WORDS = {
  scrap: 'Scrap buys paint and tuning in the garage', level: 'Fame fills the bar. Every level brings one new thing', stars: 'Stars stay. You can come back for the missing ones', club: 'The club has orders for you: three at a time, in the menu',
  goals: 'Every vehicle has three goals, and a paint for all three', scramble: 'Scramble: checkpoints in any order, then the finish', duel: 'Beat a rival three times. Every win brings a prize', plate: 'Plates and stamps hang on the club wall',
} as const;
export type Word = keyof typeof WORDS;
export const told = (g: Game, w: string): boolean => !!g.save.d.words?.includes(w);
export function tell(g: Game, w: string): void { const L = (g.save.d.words ??= []); if (!L.includes(w)) { L.push(w); g.save.touch(); } }
/** The first of these that was never explained, and from now on it was. '' = nothing new. */
export function explain(g: Game, ...of: (Word | false)[]): string { for (const w of of) if (w && !told(g, w)) { tell(g, w); return WORDS[w]; } return ''; }
/** How to use the turbo with these hands, for every text that speaks of it. In capitals like all short messages; sentence() writes it the way the screen does. */
export function turboHow(g: Pick<Game, 'input' | 'settings'>, /** Written as a sentence. */ small = false): string { const d = g.input?.device, t = d === 'keyboard' ? 'HOLD SHIFT' : d === 'gamepad' ? 'HOLD X' : g.settings?.v?.autoDrive ? 'HOLD TURBO' : 'TAP GAS TWICE AND HOLD'; return small ? sentence(t) : t; }
/** How to turn the car round, under TURN ROUND on the sign. By hand it is BRAKE with the wheel right over (vehicle/sim.ts spinTurn): with the thumb on GAS every second street ends in a house. Automatic driving does it by itself for a wheel that is held over. */
export function roundHow(g: Pick<Game, 'input' | 'settings'>): string { const d = g.input?.device; return g.settings?.v?.autoDrive ? (d === 'touch' ? 'HOLD LEFT OR RIGHT' : d === 'gamepad' ? 'HOLD THE STICK' : 'HOLD A OR D') : d === 'touch' ? 'HOLD BRAKE AND STEER' : d === 'gamepad' ? 'HOLD LT AND STEER' : 'HOLD S AND A OR D'; }
