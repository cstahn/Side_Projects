/** Fourteen sites, two runs each: is a roof, a sign or a bus in front of the lens, and is the dearest thing seen as it falls?
 *   LOOK=all [OUT=file] tools/lock.sh npx vitest run tests/replay-look.test.ts     Without LOOK the three sites with the most roofs. */
import { appendFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { SITE_LIST } from '../src/modes/crash/list';
import { film, type Filmed } from './replay-kit';

const all = !!process.env.LOOK, sites = all ? (process.env.LOOK === 'all' ? SITE_LIST.map((s) => s[0]) : process.env.LOOK!.split(',')) : ['tanker-tuesday', 'checkout-time', 'four-way'];
test('nothing stands before the lens of the automatic replay for long, and what falls is seen falling', async () => {
  const L: Filmed[] = []; for (const id of sites) for (const [skill, seed] of [['great', 1], ['decent', 2]] as const) { const q = await film(id, skill, seed); L.push(q); const s = `${id.padEnd(20)} ${skill}#${seed} covered ${(q.covered * 100).toFixed(1).padStart(5)}% [${q.when}] wrecks ${q.free}<${q.seen}/${q.wrecks} blind ${q.blind.toFixed(1)} fall ${q.fall.toFixed(1)}s of [${q.giant}] cuts ${q.cuts} shortest ${q.shortest.toFixed(2)} plan ${q.ms.toFixed(0)} ms | ${q.shots} | missed ${q.missed.join(", ")}`; if (process.env.OUT) appendFileSync(process.env.OUT, s + '\n'); }
  const mean = L.reduce((n, q) => n + q.covered, 0) / L.length, seen = L.reduce((n, q) => n + q.seen, 0) / L.reduce((n, q) => n + q.wrecks, 0), free = L.reduce((n, q) => n + q.free, 0) / L.reduce((n, q) => n + q.wrecks, 0); if (process.env.OUT) appendFileSync(process.env.OUT, `ALL covered ${(mean * 100).toFixed(2)}% worst ${(Math.max(...L.map((q) => q.covered)) * 100).toFixed(1)}% wrecks seen ${(seen * 100).toFixed(1)}%, past everything ${(100 * L.reduce((n, q) => n + q.free, 0) / L.reduce((n, q) => n + q.wrecks, 0)).toFixed(1)}%, plan ${Math.round(L.reduce((n, q) => n + q.ms, 0) / L.length)} ms\n`);
  expect(mean).toBeLessThan(.02); expect(free, 'wrecked cars that are really seen, past roofs and buses too: 70 % before there was a sight.ts, 76 % with it').toBeGreaterThan(.55); for (const q of L) { expect(q.covered, `${q.site}: ${q.when}`).toBeLessThan(.08); if (q.giant) expect(q.fall, `${q.site}: ${q.giant}, ${q.shots}`).toBeGreaterThan(1); }
}, 3_000_000);
