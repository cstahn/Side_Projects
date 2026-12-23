/**
 * Who earns the money? Same launch (the decent driver, same seed) and then three players for the wreck:
 *   none   hands off after the first hit      steer  the decent driver goes on      great  the great driver goes on      best  great from the start
 *   CRASH_BALANCE=1-3 [SITE=a,b] [OUT=file] npx vitest run --maxWorkers=1 tests/crash-balance.test.ts
 */
import { appendFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { SITE_LIST } from '../src/modes/crash/list';
import { crashRig } from './crash-kit';

const ask = process.env.CRASH_BALANCE, [a, b] = (ask ?? '1-1').split('-').map(Number), sites = process.env.SITE?.split(',') ?? SITE_LIST.map((r) => r[0]), kinds = (process.env.WHO ?? 'none,steer,great,best').split(',');
test.skipIf(!ask)('balance', async () => {
  for (const id of sites) for (let seed = a; seed <= (b || a); seed++) for (const who of kinds) {
    const r = await crashRig(), c = r.crash, C = c.crash; r.pad.override = null; r.start(id, seed, true); r.bot.start(who === 'best' ? 'great' : 'decent', seed * 31 + 5);
    r.until(() => C.phase !== 'launch', 30); const hit = r.g.vehicles.player.pos, F = c.site!.focus, off = Math.round(Math.hypot(hit.x - F.x, hit.z - F.z));
    if (who === 'none') { r.bot.stop(); r.pad.override = { steer: 0, throttle: 0, brake: 0, drift: false, boost: false, pitch: 0 }; } else if (who === 'great') r.bot.skill = 'great';
    let secs = 0, first = '', cars = 0; const plan = () => C.plan.map((p) => (p.done ? 'Y' : '-')).join(''); let was = plan(); const steps: string[] = [];
    r.until(() => { secs += 1 / 60; cars = Math.max(cars, r.g.vehicles.list.length); const p = plan(); if (p !== was) { steps.push(`${p}@${secs.toFixed(1)}`); was = p; } return C.phase === 'bill' || C.phase === 'done'; }, 60); void first;
    const B = c.bill, L = B.lines(99), o = { id, seed, who, bill: +(B.total / 1e6).toFixed(1), medal: C.medal, medals: c.site!.medals.map((m) => m / 1e6), mult: B.mult, raw: +(B.raw / 1e6).toFixed(2), bonus: B.bonus / 1e6, round: +(B.round / 1e6).toFixed(1), plan: plan(), steps, wrecks: B.wrecks, props: B.props, pieces: B.pieces, blasts: B.blasts, bangs: c.show.bangs, direct: c.log.direct, secs: +secs.toFixed(1), off, cars, missed: c.missed, lines: L.map((l) => `${l.text}:${(l.amount / 1e6).toFixed(2)}`) };
    r.bot.stop(); r.pad.override = null; const s = JSON.stringify(o); console.log(s); if (process.env.OUT) appendFileSync(process.env.OUT, s + '\n');
  }
  expect(1).toBe(1);
}, 7_200_000);
