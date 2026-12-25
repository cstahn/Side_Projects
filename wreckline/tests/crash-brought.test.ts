/** What a crash has brought, as cards (src/ui/hud/brought.ts), and what the insurance pays counts for the club (src/tasks/garage.ts). */
import { describe, expect, test, vi } from 'vitest';
import { prizes } from '../src/ui/hud/brought';
import { rig } from './modes-kit';

const words = (L: string[]): string[] => { const { cards, rest } = prizes(L); return [...cards.map((q) => [q.small, q.big, q.line].filter(Boolean).join(' | ')), ...(rest ? ['+ ' + rest] : [])]; };
describe('cards on the bill of a crash', () => {
  test('a level and what it opens are one card, an order keeps its own words, and what does not fit is named', () => {
    expect(words(['LEVEL 4', 'NEW EVENT: THREE HUMP HILL', 'NEW STAMP: WRECK NANA. SHE WILL UNDERSTAND'])).toEqual(['Level 4 opens | Three Hump Hill', 'New club stamp | Order done | Wreck Nana. She will understand']);
    expect(words(['LEVEL 7', 'NEW PAINT: LAWN FLAMINGO'])).toEqual(['Level 7 brings a paint | Lawn Flamingo']); expect(words(['LEVEL 13', 'NEW GLOW: LIME'])).toEqual(['Level 13 brings a glow | Lime']);
    expect(words(['LEVEL 5', 'NEW EVENT: RED EYE', 'NEW EVENT: PAPER ROUND', 'NEW STAMP: WRECK 5 TAXIS'])).toEqual(['Level 5 opens | Red Eye', 'New club stamp | Order done | Wreck 5 taxis', '+ Paper Round']);
  });
  test('a level with nothing beside it says so, a car speaks for itself, and nothing is nothing', () => { expect(words(['LEVEL 60'])).toEqual(['You are now | Level 60']); expect(words(['LEVEL 5', 'NEW CAR: TUSK'])).toEqual([]); expect(words([])).toEqual([]); });
});
test('what the insurance pays in Midnight Rush counts for "Bank 250,000 in one Rush"', async () => {
  const r = await rig(3), g = r.g as any; r.bot(null); r.start('roam', 'rush'); r.secs(0.5); const G = g.tasks?.garage ?? g.garage, seen = vi.spyOn(G, 'count'); g.score.total = 265_400; g.events.emit('insured', { sum: 24_400, word: '', cars: 2, speed: 40 }); expect(seen.mock.calls.filter((c: unknown[]) => c[0] === 'rush')).toEqual([['rush', 265_400]]); seen.mockRestore(); r.menu();
}, 300_000);
