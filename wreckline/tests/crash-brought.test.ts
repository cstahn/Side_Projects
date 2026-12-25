/** What a crash has brought, as cards (src/ui/hud/brought.ts), and what the insurance pays counts for the club (src/tasks/garage.ts). */
import { describe, expect, test, vi } from 'vitest';
import { prizes } from '../src/ui/hud/brought';
import { rig } from './modes-kit';
import { ORDERS } from '../src/tasks/club';
import { GOALS, goalShort } from '../src/tasks/goals';

const words = (L: string[]): string[] => { const { cards, rest } = prizes(L); return [...cards.map((q) => [q.small, q.big, q.line].filter(Boolean).join(' | ')), ...(rest ? ['+ ' + rest] : [])]; };
describe('cards on the bill of a crash', () => {
  test('a level and what it opens are one card, an order keeps its own words, and what does not fit is named', () => {
    expect(words(['LEVEL 4', 'NEW EVENT: THREE HUMP HILL', 'NEW STAMP: WRECK NANA. SHE WILL UNDERSTAND'])).toEqual(['Level 4 opens | Three Hump Hill', 'New club stamp | Order done | Wreck Nana. She will understand']);
    expect(words(['LEVEL 7', 'NEW PAINT: LAWN FLAMINGO'])).toEqual(['Level 7 brings a paint | Lawn Flamingo']); expect(words(['LEVEL 13', 'NEW GLOW: LIME'])).toEqual(['Level 13 brings a glow | Lime']);
    expect(words(['LEVEL 5', 'NEW EVENT: RED EYE', 'NEW EVENT: PAPER ROUND', 'NEW STAMP: WRECK 5 TAXIS'])).toEqual(['Level 5 opens | Red Eye', 'New club stamp | Order done | Wreck 5 taxis', '+ New event: Paper Round']);
  });
  test('a level with nothing beside it says so, a car speaks for itself, and nothing is nothing', () => { expect(words(['LEVEL 60'])).toEqual(['You are now | Level 60']); expect(words(['LEVEL 5', 'NEW CAR: TUSK'])).toEqual([]); expect(words([])).toEqual([]); });
});
test('every order and every goal has a short name for the line "Also: ..."', () => { for (const o of ORDERS) expect(o.short.length, o.text).toBeLessThanOrEqual(16); for (const q of Object.values(GOALS).flat()) { expect(goalShort(q.text)).not.toBe(q.text); expect(goalShort(q.text).length, q.text).toBeLessThanOrEqual(16); } expect(prizes(['NEW PAINT: BRUISED PLUM', 'NEW STAMP: MISS 15 CARS BY A WHISKER'], 0).rest).toBe('New paint: Bruised Plum, Club stamp: Near misses'); });
test('"Bank one chain of 150,000" is not done in the arena, where nobody banks', async () => {
  const r = await rig(3), g = r.g as any; r.bot(null); g.vehicles.setPlayerCar?.('rivet'); const have = (): number => g.save.d.goals?.rivet?.[2] ?? 0, bank = () => g.events.emit('chainBank', { total: 160_000, pot: 40_000, mult: 4, auto: false }); r.start('arena', 'arena-bowl'); r.until(() => r.modes.view.phase === 'play', 14); bank(); g.events.emit('chainLost', { pot: 160_000, mult: 2, kept: 160_000 }); expect(have()).toBe(0); r.menu();
  r.start('roam', 'rush'); r.secs(0.3); bank(); expect(have()).toBe(150_000); r.menu();
}, 300_000);
test('what the insurance pays in Midnight Rush counts for "Bank 250,000 in one Rush"', async () => {
  const r = await rig(3), g = r.g as any; r.bot(null); r.start('roam', 'rush'); r.secs(0.5); const G = g.tasks?.garage ?? g.garage, seen = vi.spyOn(G, 'count'); g.score.total = 265_400; g.events.emit('insured', { sum: 24_400, word: '', cars: 2, speed: 40 }); expect(seen.mock.calls.filter((c: unknown[]) => c[0] === 'rush')).toEqual([['rush', 265_400]]); seen.mockRestore(); r.menu();
}, 300_000);
