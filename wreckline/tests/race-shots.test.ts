/**
 * NOBODY IS HIT OUT OF THE BLUE. Whole races with six others and whole bouts in the arena, with everything that shoots, driven by hand and without ever swerving: every hit of somebody else's on the player has had its warning at least 0.9 s before, and a name.
 * SHOTS=20 = so many races and bouts (a quarter of an hour), else three races and one bout.
 */
import { appendFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { POWER } from '../src/powerups/defs';
import { full, type Hit } from './full-kit';

const E = process.env, N = +(E.SHOTS ?? 0), SLOW = 7200000, RACES = ['race-lumen', 'city-1', 'race-tow', 'race-red', 'rw-bridge-too-short', 'race-glass', 'wreckline-widdershins'], BOUTS = ['arena', 'arena-heavy', 'arena-storm', 'arena-last'];
const say = (t: string): void => { if (E.OUT) appendFileSync(E.OUT, t + '\n'); else console.log(t); };
/** Things that are over before anybody could do something about them have no warning on purpose (powerups/defs.ts): then there is only the name. */ const quick = (h: Hit): boolean => h.what !== 'rocket' && !(POWER as Record<string, { warn: string } | undefined>)[h.what]?.warn;
async function run(mode: 'race' | 'arena', ids: string[], n: number): Promise<{ hits: Hit[]; bad: string[]; attacks: number; secs: number }> {
  const r = await full(), v = r.modes.view, hits: Hit[] = [], bad: string[] = []; let attacks = 0, secs = 0;
  for (let i = 0; i < n; i++) {
    const id = ids[i % ids.length], seed = 11 + i * 7; r.renew(seed); r.bot('hands', seed); r.g.save.d.form = 0.4; r.start(mode, id); if (!r.until(() => v.phase === 'play', 14)) throw new Error('never began'); const others = r.g.rivals.list.length; r.until(() => v.phase !== 'play', mode === 'race' ? 150 : 200); secs += v.timeUsed; attacks += r.w.foes.log.length;
    for (const h of r.shots) { hits.push(h); if (/somebody|stranger/.test(h.from) || (!quick(h) && h.warned < 0.9)) bad.push(`${id} ${seed} at ${h.t.toFixed(1)} s: ${h.what} from ${h.from}, warned ${h.warned.toFixed(2)} s before`); }
    say(`${id} ${seed} (${others} others, ${v.timeUsed.toFixed(0)} s): ${r.w.foes.log.length} rockets for the player, hits ${r.shots.map((h) => `${h.what}/${h.from}/${h.warned.toFixed(1)}`).join(' ') || '-'}`); r.menu(); r.secs(0.2);
  } return { hits, bad, attacks, secs };
}
for (const [mode, ids, n] of [['race', RACES, N || 3], ['arena', BOUTS, N || 1]] as const) test(`${mode}: every hit was announced, and every hit has a name`, async () => {
  const q = await run(mode, [...ids], n), R = q.hits.filter((h) => h.what === 'rocket'); say(`${mode} x ${n}, ${(q.secs / 60).toFixed(0)} minutes: ${q.attacks} rockets at the player, ${R.length} hit, warned ${Math.min(...R.map((h) => h.warned)).toFixed(2)} s before at least; ${q.hits.length - R.length} other hits`); expect(q.bad).toEqual([]); if (N) expect(R.length).toBeGreaterThan(3);
}, SLOW);
