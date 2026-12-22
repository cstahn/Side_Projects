/** Rustwater's crash sites with real physics: they are sound, a clumsy driver goes home with bronze at best, a good one with gold.
 *  Three seeds each, the middle one counts (a pile-up is a pile-up). About a minute per site: tools/lock.sh npx vitest run --maxWorkers=1 tests/crash-rustwater.test.ts */
import { describe, expect, it } from 'vitest';
import { checkSite, playSite, row } from './crash-kit';
import { rustwater } from '../src/world/districts/rustwater';

const o = { districts: [rustwater] }, middle = (a: number[]): number => a.sort((x, y) => x - y)[a.length >> 1];
describe.each(rustwater.data!.sites.map((s) => [s.id, s] as const))('%s', (_id, site) => {
  it('is sound', async () => { expect(await checkSite(site, o)).toEqual([]); }, 120000);
  it('clumsy: bronze at best, and never nothing at all', async () => { const runs = []; for (const seed of [1, 2, 3]) runs.push(await playSite(site, 'clumsy', { ...o, seed })); console.log(runs.map(row).join('\n')); expect(middle(runs.map((r) => r.medal))).toBe(1); }, 300000);
  it('good: gold, with the star attraction down', async () => { const runs = []; for (const seed of [1, 2, 3]) runs.push(await playSite(site, 'great', { ...o, seed })); console.log(runs.map(row).join('\n')); expect(middle(runs.map((r) => r.medal))).toBe(3); expect(runs.filter((r) => r.pieces > 0).length).toBeGreaterThanOrEqual(2); expect(runs.some((r) => r.missed)).toBe(false); }, 300000);
});
