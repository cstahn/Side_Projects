/** Rustwater's crash sites with real physics: they are sound, nobody misses them, and a good driver brings the star attraction down.
 *  The medals belong to crash mode, which measures all sites together. tools/lock.sh npx vitest run --maxWorkers=1 tests/crash-rustwater.test.ts */
import { describe, expect, it } from 'vitest';
import { checkSite, playSite, row } from './crash-kit';
import { rustwater } from '../src/world/districts/rustwater';

const o = { districts: [rustwater] }, total = (a: { bill: number }[]): number => a.reduce((s, r) => s + r.bill, 0);
describe.each(rustwater.data!.sites.map((s) => [s.id, s] as const))('%s', (_id, site) => {
  it('is sound', async () => { expect(await checkSite(site, o)).toEqual([]); }, 120000);
  it('a good run hits, does the plan and brings the star attraction down, and earns more than a clumsy one', async () => {
    const good = [], clumsy = []; for (const seed of [1, 2, 3, 4, 5, 6]) /* six: the bills of one driver differ by a factor of three, with three seeds luck decides */ { good.push(await playSite(site, 'great', { ...o, seed })); clumsy.push(await playSite(site, 'clumsy', { ...o, seed })); } console.log([...good, ...clumsy].map(row).join('\n'));
    expect([...good, ...clumsy].some((r) => r.missed)).toBe(false); expect(good.filter((r) => r.pieces > 0).length).toBeGreaterThanOrEqual(4); expect(good.every((r) => r.plan.filter(Boolean).length >= 2)).toBe(true); expect(total(good)).toBeGreaterThan(total(clumsy) * 1.15);
  }, 600000);
});
