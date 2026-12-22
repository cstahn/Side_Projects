/** The three crash sites of Redrock: sound (no walls on the line, enough traffic) and paid so that clumsy = bronze at best, decent = silver, great = gold. */
import { expect, it, vi } from 'vitest';
import { checkSite, tuneSite } from './crash-kit';
import { redrock } from '../src/world/districts/redrock';
vi.setConfig({ testTimeout: 900_000 });
for (const site of redrock.data!.sites) {
  it(`${site.id} is sound`, async () => { expect(await checkSite(site, { districts: [redrock] })).toEqual([]); });
  it(`${site.id}: medals fit`, async () => { const t = await tuneSite(site, { districts: [redrock] }); console.log(t.table); expect(t.problems).toEqual([]); });
}
