/**
 * Can somebody who only reads and follows do what BOOM is asked for? The careful driver (src/modes/crash/bot.ts) steers half a second behind and presses a good second after "Now!".
 *   short, in every run: five sites, two tries each. Long: CHANCE=1-10 [SITE=four-way,off-ramp] [WHO=careful] [OUT=/tmp/x.txt] tools/lock.sh npx vitest run --maxWorkers=1 tests/crash-chance.test.ts
 * Measured at four-way, window-shopping, off-ramp, tanker-tuesday, wheel-of-misfortune and pier-pressure: before the repairs of v0.4 the last step was done in 37 of 48 tries, and all 11 misses read "Too late" on the bill; since then in 56 of 60, and none does.
 */
import { appendFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { SITE_LIST } from '../src/modes/crash/list';
import type { Skill } from '../src/modes/crash/bot';
import { crashRig } from './crash-kit';

const ask = process.env.CHANCE, [a, b] = (ask ?? '1-2').split('-').map(Number), sites = process.env.SITE?.split(',') ?? (ask ? SITE_LIST.map((r) => r[0]) : ['four-way', 'window-shopping', 'off-ramp', 'tanker-tuesday', 'wheel-of-misfortune']), who = (process.env.WHO ?? 'careful') as Skill, say = (s: string) => { console.log(s); if (process.env.OUT) appendFileSync(process.env.OUT, s + '\n'); };
test('whoever follows the words gets there in most tries, "Now!" always works, and "Too late" is only said to somebody who had the chance', async () => {
  const r = await crashRig(), c = r.crash as any, C = r.crash.crash, bad: string[] = [], sum: string[] = []; let tries = 0, got = 0, pressed = 0, kept = 0;
  for (const id of sites) {
    const bills: number[] = [], medals = [0, 0, 0, 0]; let done = 0, had = 0, late = 0; for (let seed = a; seed <= b; seed++) {
      r.start(id, seed, true); r.bot.start(who, seed * 31 + 5); r.until(() => C.phase !== 'launch', 30); const S = c.site, k = S.plan.findIndex((p: { kind: string }) => p.kind === 'setpiece' || p.kind === 'detonate'), p = S.plan[k], log: string[] = []; let was = '', blasts = 0, now = false, tell = false, hot = false, houses = 0;
      r.until(() => {
        if (C.phase !== 'crash') return C.phase === 'done'; const t = c.show.real as number, at = (w: string) => `${w}@${t.toFixed(1)}(${c.toGo(p).toFixed(0)}m)`; if (C.boom !== was) { was = C.boom ?? ''; if (was) log.push(at(was)); if (was === 'now') tell = true; } if (C.plan[k].hot && !hot) { hot = true; log.push(at('HURRY')); }
        if (C.detonator.blasts > blasts) { blasts = C.detonator.blasts; if (now && !C.last) { pressed++; const i = k; r.until(() => C.plan[i].done || C.phase !== 'crash', 2); if (C.plan[k].done) kept++; else bad.push(`${id}#${seed}: pressed at "Now!" and nothing happened`); } log.push(C.last ? 'end' : at('KABOOM')); } now = C.boom === 'now'; houses = c.bill.houses; return false;
      }, 60);
      tries++; if (C.plan[k].done) { done++; got++; } if (tell) had++; if (/Too late/.test(C.tip ?? '')) { late++; if (!tell) bad.push(`${id}#${seed}: "${C.tip}", and nobody ever said "Now!"`); } medals[C.medal]++; bills.push(C.bill / 1e6); say(`${id}#${seed} ${(C.bill / 1e6).toFixed(0)}M m${C.medal} plan ${C.plan.map((q) => (q.done ? 'Y' : '-')).join('')} houses ${houses} | ${log.join(' ')} | ${C.tip}`);
    } bills.sort((x, y) => x - y); sum.push(`${id.padEnd(20)} tries ${bills.length} "Now!" ${had} done ${done} too late ${late} medals ${medals.join('/')} middle ${bills[bills.length >> 1].toFixed(0)}M`);
  }
  r.bot.stop(); say(sum.join('\n') + `\nall: ${got} of ${tries} done, ${kept} of ${pressed} pressed at "Now!" worked`); expect(bad).toEqual([]); expect(got / tries).toBeGreaterThanOrEqual(0.7); expect(kept).toBe(pressed);
}, 7_200_000);
