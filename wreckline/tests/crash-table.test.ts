/**
 * The medal table: clumsy, decent and great drivers on every site. Slow, so it only runs when asked:
 *   CRASH_TABLE=1-14 [SITE=four-way,off-ramp] [OUT=/tmp/table.txt] tools/lock.sh npx vitest run --maxWorkers=1 tests/crash-table.test.ts
 * It checks the two promises of playtest round 3: a finished plan is silver or better, and the clumsy driver gets bronze within three tries.
 */
import { appendFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import type { Skill } from '../src/modes/crash/bot';
import { SITE_LIST, siteById } from '../src/modes/crash/list';
import { playSite, row, type Played } from './crash-kit';

const ask = process.env.CRASH_TABLE, [a, b] = (ask ?? '1-1').split('-').map(Number), seeds = Array.from({ length: (b || a) - a + 1 }, (_, i) => a + i), sites = process.env.SITE?.split(',') ?? SITE_LIST.map((r) => r[0]), skills = (process.env.WHO?.split(',') ?? ['masher', 'clumsy', 'decent', 'great']) as Skill[];
const say = (s: string) => { console.log(s); if (process.env.OUT) appendFileSync(process.env.OUT, s + '\n'); }, mid = (l: number[]) => l.slice().sort((x, y) => x - y)[l.length >> 1], pct = (n: number, of: number) => `${Math.round((100 * n) / Math.max(1, of))}%`.padStart(4);
test.skipIf(!ask)('medal table', async () => {
  const sum: string[] = [], bad: string[] = [];
  for (const id of sites) {
    const M = siteById(id)?.medals; if (!M) continue; say(`== ${id} ${M.map((m) => m / 1e6).join(' / ')}`); const got: Record<string, Played[]> = {};
    for (const k of skills) { got[k] = []; for (const seed of seeds) { const p = await playSite(id, k, { seed }); got[k].push(p); say(row(p) + ` tip ${p.tip}`); } }
    const cell = (k: Skill) => { const L = got[k], n = L.length; return `${k} ${String(Math.round(mid(L.map((p) => p.bill)) / 1e6)).padStart(3)}M b${pct(L.filter((p) => p.medal >= 1).length, n)} s${pct(L.filter((p) => p.medal >= 2).length, n)} g${pct(L.filter((p) => p.medal >= 3).length, n)} plan${pct(L.filter((p) => p.plan.every(Boolean)).length, n)}`; }, C = got.clumsy ?? Object.values(got)[0], miss = C.filter((p) => p.medal < 1).length / C.length;
    sum.push(`${id.padEnd(20)} ${M.map((m) => String(m / 1e6).padStart(3)).join('/')}  ${skills.map(cell).join(' | ')} | 3 tries ${pct(1 - miss ** 3, 1)}`); if (miss > 0.5) bad.push(`${id}: bronze too far away`); for (const p of Object.values(got).flat()) if (p.plan.every(Boolean) && p.medal < 2) bad.push(`${id} ${p.skill}#${p.seed}: plan done, no silver`);
  }
  say('\nsite                 medals ($M)  median bill, runs with at least bronze, silver, gold, whole plan done\n' + sum.join('\n')); expect(bad).toEqual([]);
}, 7_200_000);
