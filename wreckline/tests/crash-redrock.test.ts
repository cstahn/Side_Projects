/** The three crash sites of Redrock are sound: no walls on the line, enough traffic, cameras in the open. Medals are measured on the whole map by the crash mode tests. */
import { expect, it, vi } from 'vitest';
import { checkSite } from './crash-kit';
import { redrock } from '../src/world/districts/redrock';
vi.setConfig({ testTimeout: 300_000 });
for (const site of redrock.data!.sites) it(`${site.id} is sound`, async () => { expect(await checkSite(site, { districts: [redrock] })).toEqual([]); });
