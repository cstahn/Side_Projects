/** The automatic camera of the replay goes where cars are being wrecked, and counts them like the bill. Real crashes at six sites, driven by a robot, filmed without a screen (replay-kit.ts). */
import { expect, test } from 'vitest';
import { film, type Filmed } from './replay-kit';

test('six sites: the wrecked cars are in the picture when it happens, and there are as many as on the bill', async () => {
  const all: Filmed[] = []; for (const [id, skill, seed] of [['four-way', 'great', 1], ['mind-the-gap', 'great', 1], ['tanker-tuesday', 'decent', 2], ['level-five', 'great', 1], ['brain-freeze', 'decent', 2], ['rush-hour', 'decent', 2]] as const) all.push(await film(id, skill, seed));
  for (const q of all) { expect(q.shown, `${q.site}: number on the replay = number on the bill`).toBe(q.bill); expect(q.wrecks, q.site).toBeGreaterThan(8); expect(q.share, `${q.site}: ${q.shots}, missed ${q.missed.join(', ')}`).toBeGreaterThan(.66); expect(q.blind, `${q.site}: seconds with cars being wrecked and none of them in the picture`).toBeLessThan(1); expect(q.cuts, 'not a flicker').toBeLessThan(11); expect(q.shortest, q.site).toBeGreaterThan(.85); }
  const sum = (f: (q: Filmed) => number): number => all.reduce((n, q) => n + f(q), 0), now = sum((q) => q.seen) / sum((q) => q.seen / q.share), old = sum((q) => q.before * q.wrecks) / sum((q) => q.wrecks); expect(now, `${(old * 100).toFixed(0)}% before`).toBeGreaterThan(.8); expect(now - old, `${now.toFixed(3)} now, ${old.toFixed(3)} before cover()`).toBeGreaterThan(.12);
}, 400000);
