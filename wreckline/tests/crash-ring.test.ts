/** Rush Hour on the ring road: sound, no walls on the line, enough traffic. Medals are set and checked by Crash Mode for all sites. */
import { expect, it, vi } from 'vitest';
import { checkSite } from './crash-kit';
import { ring } from '../src/world/districts/ring';
vi.setConfig({ testTimeout: 900_000 });
for (const site of ring.data!.sites) {
  it(`${site.id} is sound`, async () => { expect(await checkSite(site)).toEqual([]); });
}
