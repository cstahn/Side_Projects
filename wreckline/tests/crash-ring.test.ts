/** Rush Hour on the ring road: sound (no walls on the line, enough traffic) and paid so that clumsy = bronze at best, decent = silver, great = gold. */
import { expect, it, vi } from 'vitest';
import { checkSite, tuneSite } from './crash-kit';
import { ring } from '../src/world/districts/ring';
vi.setConfig({ testTimeout: 900_000 });
for (const site of ring.data!.sites) {
  it(`${site.id} is sound`, async () => { expect(await checkSite(site)).toEqual([]); });
  it(`${site.id}: medals fit`, async () => { const t = await tuneSite(site); console.log(t.table, 'suggested', t.medals); expect(t.problems).toEqual([]); });
}
