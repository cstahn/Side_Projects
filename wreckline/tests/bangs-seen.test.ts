/**
 * "Bangs in view per minute", not bangs: what a player really sees of what the city sets off (tests/view-kit.ts says what counts as seen).
 * For tables:  VIEW=rush,roam,race STYLES=hands,casual,wrecker SEEDS=3 SECS=60 OUT=/dev/shm/x.txt npx vitest run tests/bangs-seen.test.ts --silent=false     DUMP=1 = every bang, wreck and house
 */
import fs from 'node:fs';
import { expect, test } from 'vitest';
import type { BotStyle } from '../src/debug/bot';
import { say, sum, watch, type Take } from './view-kit';
const E = process.env, SLOW = 3_600_000;
if (E.VIEW) test('table', async () => {
  const w = await watch(), secs = +(E.SECS ?? 60), n = +(E.SEEDS ?? 2); const R: string[] = [], log = (t: string): void => { if (E.OUT) fs.appendFileSync(E.OUT, t + '\n'); else console.log(t); };
  for (const m of E.VIEW!.split(',')) for (const st of (E.STYLES ?? 'hands,casual,wrecker').split(',') as BotStyle[]) {
    const L: Take[] = []; for (let i = 0; i < n; i++) {
      const race = ['race-glass', 'race-tow', 'race-candy', 'race-rust'][i % 4], sd = 7 + i * 11, t = w.run(m === 'race' ? 'race' : 'roam', m === 'race' ? race : m, st, sd, secs); L.push(t); log(say(`${m === 'race' ? race : m} ${st} ${sd}`, t)); if (!E.DUMP) continue;
      for (const b of w.bangs) if (b.far < 90) log(`  ${b.t.toFixed(1)} ${b.kind} r${b.r.toFixed(0)} by ${b.by} chain ${b.chain} on ${b.on.toFixed(0)} side ${b.side.toFixed(0)} at ${b.sp.toFixed(0)} m/s ${b.seen ? 'SEEN' : '-'} x ${b.x.toFixed(2)} d ${b.d.toFixed(0)} size ${b.size.toFixed(1)}`);
      for (const q of w.wrecks) if (q.by === 1) log(`  wreck ${q.t.toFixed(1)} ${q.victim.def.id} ${q.cause} ${q.force.toFixed(1)} on ${q.on.toFixed(0)} side ${q.side.toFixed(0)} at ${q.sp.toFixed(0)}`);
      for (const f of w.fell) log(`  house ${f.t.toFixed(1)} ${f.name} ${f.size} by ${f.by} at ${f.far.toFixed(0)} m, watched ${f.watched.toFixed(2)}`); for (const h of w.hits.values()) if (!h.down) log(`  stands ${h.name} hit ${h.n} left ${h.left.toFixed(2)}`);
    } R.push(say(`SUM ${m} ${st}`, sum(L), n));
  } log(R.join('\n'));
}, SLOW);
else test('Midnight Rush, by hand and with a casual driver: two of three bangs near the player are in the picture, at least ten a minute by hand, and that is not only the rockets', async () => {
  const w = await watch(); let way = 0; /* cars that go up right in the lane, nearer than 13 m */ const run = (st: BotStyle, s: number): Take => { const t = w.run('roam', 'rush', st, s, 50); way += w.bangs.filter((b) => b.kind === 'car' && b.on >= 0 && b.on < 13 && Math.abs(b.side) < 2).length; return t; }, H = sum([7, 18, 29].map((s) => run('hands', s))), C = sum([7, 18].map((s) => run('casual', s))); console.log(say('hands', H, 3) + '\n' + say('casual', C, 2));
  expect(way, 'cars that burst right in the lane, in four minutes').toBeLessThanOrEqual(3); expect(H.seen / H.min).toBeGreaterThanOrEqual(10); for (const T of [H, C]) { expect(T.seen / T.near).toBeGreaterThanOrEqual(2 / 3); expect(T.ownSeen / T.own, 'without the shots').toBeGreaterThanOrEqual(0.5); expect(T.carsSeen / T.cars, 'cars that go up').toBeGreaterThanOrEqual(0.5); }
}, SLOW);
