/** How often a building that falls comes by. The tester asked for more of them: one every 12 seconds in the races together, one every 9 in free driving. Counted on the ways the drivers really take (rivals/nav.ts). */
import { expect, test } from 'vitest';
import { buildMap } from '../src/world/world';
import { HOUSES } from '../src/world/houses-list';
import { often, survey } from '../tools/lib/lots';
test('one every 12 s in the races, every 9 s in free driving, and no race without', () => {
  const S = survey(buildMap()), o = often(S, HOUSES); console.log(o.each.map((e) => `${e.name}: ${e.n} in ${e.sec.toFixed(0)} s`).join('\n'), `\nraces ${o.races.toFixed(1)} s, free driving ${o.free.toFixed(1)} s, ${HOUSES.length} houses`);
  expect(o.races).toBeLessThan(12); expect(o.free).toBeLessThan(9); for (const e of o.each) expect(e.every, e.name).toBeLessThan(14);
}, 240_000);
