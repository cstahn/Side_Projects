import { it } from 'vitest';
import { appendFileSync } from 'node:fs';
import { crashRig } from './crash-kit';
import { glasshouse } from '../src/world/districts/glasshouse';
const out = (s: string) => appendFileSync(process.env.OUT!, s + '\n');
it('launch trace', async () => { const r = await crashRig({ districts: [glasshouse] }), c = r.crash; for (const k of ['clumsy', 'decent', 'great'] as const) { r.start(process.env.SITE ?? 'four-way', 1, true); r.bot.start(k, 36); let n = 0; out('== ' + k); r.until(() => { if (n++ % 15 === 0) { const P = r.g.vehicles.player; out(`${(n / 60).toFixed(1)} pos ${P.pos.x.toFixed(0)},${P.pos.y.toFixed(1)},${P.pos.z.toFixed(0)} v ${P.speed.toFixed(0)} vy ${P.vel.y.toFixed(1)} gr${P.grounded} st ${r.pad.drive.steer.toFixed(1)} b${r.pad.drive.boost ? 1 : 0} ${c.phase}`); } return c.phase === 'crash' || c.phase === 'bill'; }, 14); const P = r.g.vehicles.player; out(`   ${c.phase} at ${P.pos.x.toFixed(0)},${P.pos.y.toFixed(1)},${P.pos.z.toFixed(0)} v ${P.speed.toFixed(0)}`); } }, 1e6);
