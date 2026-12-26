/**
 * Robots with one thumb in four real races: they do what the sign says and trust it. How many corners are taken, how long each takes, and the race time.
 *   HANDS=letgo+perfect TRAFFIC=1 RIVALS=1 npx vitest run tests/corner-robots.test.ts -t bench --silent=false     any mixture, for the workshop
 */
import { expect, test } from 'vitest';
import { clean, lap, line, mean, share, type Hands, type Lap } from './corner-kit';
import { rig } from './modes-kit';
const RACES = ['race-glass', 'race-candy', 'race-lumen', 'race-rust'], SLOW = 900_000;
async function run(h: Hands, o: { traffic?: number; rivals?: boolean } = {}, seed = 4): Promise<Lap[]> { const r = await rig(seed), L: Lap[] = []; for (const id of RACES) { const l = await lap(r, id, h, o), bad = l.took.filter((q) => !q.ok); L.push(l); if (bad.length) console.log('   ', h, id, bad.map((q) => (q.hit ? 'HIT ' : '') + q.key + ' ' + q.why).join(' | ')); } console.log(line(h, L)); return L; }
const per = (L: Lap[]): number => mean(L.flatMap((l) => l.took.map((q) => q.t))), apex = (L: Lap[]): number => mean(L.flatMap((l) => l.took.filter((q) => q.ok).map((q) => q.apex)));

test.runIf(!!process.env.HANDS)('bench', async () => { for (const h of process.env.HANDS!.split(/[,+]/) as Hands[]) await run(h, { traffic: +(process.env.TRAFFIC ?? 0), rivals: !!process.env.RIVALS }); }, SLOW);

test.runIf(!process.env.HANDS)('an empty city: held, let go at green, BOOST held, from as far as the sign can be read, DRIFT in the window', async () => {
  const hold = await run('hold'), go = await run('letgo'), boost = await run('boost'), soon = await run('soon'), best = await run('perfect'), early = await run('early'), late = await run('late'), drift = await run('drift');
  expect(share(hold)).toBeGreaterThanOrEqual(0.98); expect(share(go)).toBeGreaterThanOrEqual(0.96); expect(share(boost)).toBeGreaterThanOrEqual(0.95); expect(share(soon)).toBeGreaterThanOrEqual(0.96); expect(share(best)).toBeGreaterThanOrEqual(0.95); for (const L of [early, late, drift]) { expect(share(L)).toBeGreaterThanOrEqual(0.93); expect(clean(L)).toBeGreaterThanOrEqual(0.95); }
  expect(per(go) - per(best), 'seconds won per corner').toBeGreaterThan(0.55); expect(apex(best) / apex(go), 'speed at the apex').toBeGreaterThan(1.25); expect(per(boost)).toBeLessThan(per(go)); for (const L of [early, late]) expect(per(L)).toBeLessThan(per(go) + 0.05); expect(per(best)).toBeLessThan(per(early) - 0.2);
}, SLOW);

test.runIf(!process.env.HANDS)('with traffic and rivals: of the corners in which nobody runs into the car the same share', async () => {
  const o = { traffic: 1, rivals: true }; for (const [h, least] of [['letgo', 0.96], ['boost', 0.93 /* 57 corners a run: one more or less is 1.8 %. Measured 94.7 and 96.6 % */], ['perfect', 0.95]] as const) { const L = await run(h, o); if (h === 'boost') for (const sd of [5, 6]) L.push(...(await run(h, o, sd))); /* three times: about 50 of its corners stay clean in a run, and one of them is 2 % */ expect(clean(L), h).toBeGreaterThanOrEqual(least); }
}, SLOW);
