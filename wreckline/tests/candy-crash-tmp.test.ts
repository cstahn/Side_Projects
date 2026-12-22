import { it } from 'vitest';
import { checkSite, playSite, tuneSite } from './crash-kit';
import { candy } from '../src/world/districts/candy';
/** The rig starts at 'start', which belongs to downtown. */
const solo: typeof candy = { ...candy, build(b, g, r) { const o = candy.build(b, g, r); b.spawn('start', -96, 759, -Math.PI / 2, 4); return o; } };
const only = process.env.SITE ?? '0';
for (const site of candy.data!.sites) if (only === 'all' || site.id.startsWith(only)) {
  it(site.id, async () => { console.log('CHECK', site.id, JSON.stringify(await checkSite(site, { districts: [solo] }), null, 1)); const N = +(process.env.SEEDS ?? 0); if (N) for (const k of ['clumsy', 'decent', 'great'] as const) { const B: number[] = [], H: number[] = []; for (let q = 1; q <= N; q++) { const r = await playSite(site, k, { districts: [solo], seed: q }); B.push(r.bill); H.push(Math.round((100 * r.camInWall) / r.frames)); } const S = [...B].sort((a, b) => a - b), M = (x: number) => (x / 1e6).toFixed(0); console.log(`SEEDS ${site.id} ${k.padEnd(6)} median ${M(S[N >> 1])}  all ${S.map(M).join(' ')}  hidden % ${H.join(' ')}`); }
  if (process.env.TUNE) { const t = await tuneSite(site, { districts: [solo] }); console.log(t.table, '\nPROBLEMS', JSON.stringify(t.problems), 'medals', JSON.stringify((t as any).medals ?? (t as any).suggest)); } }, 900_000);
}
