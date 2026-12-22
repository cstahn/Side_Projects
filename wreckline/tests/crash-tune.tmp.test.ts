import { it } from 'vitest';
import { appendFileSync } from 'node:fs';
import { checkSite, playSite, row } from './crash-kit';
import { glasshouse } from '../src/world/districts/glasshouse';
import type { Skill } from '../src/modes/crash/bot';
const only = process.env.SITE?.split(',') ?? ['four-way', 'window-shopping', 'level-five', 'off-ramp'], seeds = (process.env.SEEDS ?? '1').split(',').map(Number), skills = (process.env.SKILL ?? 'clumsy,decent,great').split(',') as Skill[], out = (s: string) => appendFileSync(process.env.OUT ?? '/dev/stderr', s + '\n');
it('tune', async () => { const o = { districts: [glasshouse] }; for (const s of only) { const t0 = Date.now(); out(`== ${s} check: ${JSON.stringify(await checkSite(s, o))} ${Date.now() - t0} ms`); for (const k of skills) for (const seed of seeds) { const t = Date.now(), p = await playSite(s, k, { ...o, seed }); out(row(p) + ` [${((Date.now() - t) / 1000).toFixed(1)}s]`); if (process.env.V) out('   ' + p.lines.map((l) => `${l.text} ${l.amount}`).join(' | ') + '\n   ' + p.captions.join(' / ')); } } }, 1e6);
