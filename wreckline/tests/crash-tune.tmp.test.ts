import { it } from 'vitest';
import { appendFileSync } from 'node:fs';
import { checkSite, playSite, row } from './crash-kit';
import { SITE_LIST } from '../src/modes/crash/list';
import type { Skill } from '../src/modes/crash/bot';
const only = process.env.SITE?.split(',') ?? SITE_LIST.map((r) => r[0]), seeds = (process.env.SEEDS ?? '1').split(',').map(Number), skills = (process.env.SKILL ?? 'clumsy,decent,great').split(',') as Skill[], out = (s: string) => appendFileSync(process.env.OUT ?? '/dev/stderr', s + '\n');
it.runIf(!!process.env.SITE || !!process.env.OUT)('tune', async () => { for (const s of only) { try { const t0 = Date.now(); out(`== ${s} check: ${JSON.stringify(await checkSite(s))} ${Date.now() - t0} ms`); for (const k of skills) for (const seed of seeds) { const t = Date.now(), p = await playSite(s, k, { seed }); out(row(p) + ` [${((Date.now() - t) / 1000).toFixed(1)}s]`); if (process.env.V) out('   ' + p.lines.map((l) => `${l.text} ${l.amount}`).join(' | ') + '\n   ' + p.captions.join(' / ')); } } catch (e) { out(`!! ${s} ${(e as Error).stack?.slice(0, 600)}`); } } }, 3e6);
