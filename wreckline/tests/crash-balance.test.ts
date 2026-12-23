/**
 * Waiting must not pay. Every site, the same launch and the same first hit (the decent driver, same seed), then three players for the wreck:
 *   none   hands off        steer   the decent driver goes on        great   the great driver goes on        (best = great from the start)
 * Slow, so it only runs when asked: CRASH_BALANCE=1-3 [SITE=four-way,off-ramp] [WHO=none,steer] [OUT=/tmp/x.jsonl] npx vitest run --maxWorkers=1 tests/crash-balance.test.ts
 */
import { appendFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { SITE_LIST } from '../src/modes/crash/list';
import { crashRig } from './crash-kit';

const ask = process.env.CRASH_BALANCE, [a, b] = (ask ?? '1-1').split('-').map(Number), sites = process.env.SITE?.split(',') ?? SITE_LIST.map((r) => r[0]), kinds = (process.env.WHO ?? 'none,steer,great').split(',');
test.skipIf(!ask)('hands off is bronze at most, and less than half of what steering and BOOM make of the same hit', async () => {
  const bad: string[] = []; for (const id of sites) {
    const sum: Record<string, number> = {}; for (let seed = a; seed <= (b || a); seed++) for (const who of kinds) {
      const r = await crashRig(), c = r.crash, C = c.crash; r.pad.override = null; r.start(id, seed, true); r.bot.start(who === 'best' ? 'great' : 'decent', seed * 31 + 5); r.until(() => C.phase !== 'launch', 30); const P = r.g.vehicles.player.pos, F = c.site!.focus, off = Math.round(Math.hypot(P.x - F.x, P.z - F.z));
      if (who === 'none') { r.bot.stop(); r.pad.override = { steer: 0, throttle: 0, brake: 0, drift: false, boost: false, pitch: 0 }; } else if (who === 'great') r.bot.skill = 'great';
      let secs = 0, cars = 0; const plan = () => C.plan.map((p) => (p.done ? 'Y' : p.lucky ? 'l' : '-')).join(''), steps: string[] = []; let was = plan(); r.until(() => { secs += 1 / 60; cars = Math.max(cars, r.g.vehicles.list.length); const p = plan(); if (p !== was) { steps.push(`${p}@${secs.toFixed(1)}`); was = p; } return C.phase === 'bill' || C.phase === 'done'; }, 60);
      const B = c.bill, M = (n: number) => +(n / 1e6).toFixed(2), s = JSON.stringify({ id, seed, who, bill: M(B.total), medal: C.medal, medals: c.site!.medals.map(M), mult: B.mult, raw: M(B.raw), bonus: M(B.bonus), round: M(B.round), plan: plan(), steps, wrecks: B.wrecks, props: B.props, pieces: B.pieces, blasts: B.blasts, bangs: c.show.bangs, direct: c.log.direct, secs: +secs.toFixed(1), off, cars, missed: c.missed, lines: B.lines(99).map((l) => `${l.text}:${M(l.amount)}`) });
      r.bot.stop(); r.pad.override = null; console.log(s); if (process.env.OUT) appendFileSync(process.env.OUT, s + '\n'); sum[who] = (sum[who] ?? 0) + B.total; if (who === 'none' && C.medal > 1) bad.push(`${id} #${seed}: hands off is worth medal ${C.medal}`);
    }
    if (sum.none && sum.steer && sum.none > sum.steer * 0.5) bad.push(`${id}: hands off earns ${Math.round((100 * sum.none) / sum.steer)}% of a decent player`);
  } expect(bad).toEqual([]);
}, 7_200_000);
