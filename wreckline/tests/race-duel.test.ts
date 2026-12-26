/**
 * DUELS ARE CLOSE. A robot drives them all: somebody middling and somebody good against every rival, on duels laid from many places. What is counted is what the
 * player reads at the finish: who won and by how much. `DUELS=4 LOUD=1 npx vitest run tests/race-duel.test.ts` prints every duel; without it a short run guards the rule.
 */
import { expect, test } from 'vitest';
import { duelEvent } from '../src/modes/duel';
import { levelAt } from '../src/rivals/drivers';
import { rig, type Rig } from './modes-kit';

const SLOW = 5400000, N = Number(process.env.DUELS ?? 1), KEYS = (process.env.WHO ?? 'nana,dex,moose,prudence,kid,accountant').split(','), LOUD = !!process.env.LOUD;
/** How well the robot at the wheel drives, on the scale of the rivals: 0 = warm-up, 1 = street, 2 = midnight. */ const HANDS = (process.env.HANDS ?? '0.7,1.6').split(',').map(Number);
export interface Duel { key: string; hands: number; won: boolean; gap: number; len: number; t: number; say: string; honest?: boolean }
/** One duel to the end. gap = seconds the player was ahead of the rival, - = behind. */
export function duel(r: Rig, key: string, hands: number, seed: number, wins = 0): Duel | null {
  const v = r.modes.view, d = r.g.save.d, C = r.modes.challenge as any; C.duels.clear(); if (wins) d.events[`duel-${key}`] = { stars: wins, best: 1, place: 1 } as never; else delete d.events[`duel-${key}`]; d.form = Number(process.env.FORM ?? 0.3);
  r.menu(); r.frame(2); if (seed & 1) { /* half of them where two cars meet in free roam, the others from the start line of the menu */ const L = r.g.world.lanes, l = L[(seed * 7919) % L.length], o = { pos: { x: 0, y: 0, z: 0 }, dir: { x: 0, y: 0, z: 1 } }; r.g.world.laneAt(l, l.len / 2, o); const x = duelEvent(r.g.world, key as never, { ...o.pos, heading: Math.atan2(-o.dir.x, -o.dir.z) }, wins, seed, false); if (x) { C.duels.set(x.id, x); C.rung.set(x.id, wins); } }
  r.bot('racer', seed); r.start('race', `duel-${key}`); if (!r.until(() => v.phase === 'play', 14)) return null; const R = r.modes.raceRules, q = r.rivals.list[0], e = q.way!.entry, me = R.me.e, O = R.open!;
  const log: string[] = []; let last = '', n = 0, own = { w: 0, s: 0 }, off = r.g.events.on('playerReset', () => { own.s++; }); let max = 0, min = 0;
  const level = levelAt(hands); r.until(() => { const b = r.robot.brain.r; if (b && b.mine !== level) { b.mine = level; b.calm(); } if (++n % 120 === 0) { const gap = (me.total - e.total) / 38; max = Math.max(max, gap); min = Math.min(min, gap); const s = q.stats, now = `${s.wrecked}w ${s.resets}r ${s.stuck}s ${s.mistakes}m`; if (LOUD) log.push(`${now !== last ? '\n      ' : ''}${v.timeUsed.toFixed(0)}s ${gap.toFixed(1)} rival ${q.vehicle.speed.toFixed(0)} me ${R.me.v.speed.toFixed(0)}${now !== last ? ` ${now} at ${q.vehicle.pos.x.toFixed(0)},${q.vehicle.pos.y.toFixed(0)},${q.vehicle.pos.z.toFixed(0)}` : ''} ${q.way!.why}${q.way!.plans} cp${e.count}/${me.count} L${(q.mine as any)?.corner.toFixed(2)}`); last = now; } return v.phase !== 'play'; }, 260);
  if (v.phase === 'play') { off(); return { key, hands, won: false, gap: -99, len: O.length, t: v.timeUsed, say: 'never home' }; }
  const other = R.racers.find((x) => !x.you)!, won = R.me.place === 1, t = me.finished ? me.time : v.timeUsed; r.until(() => other.done || v.phase === 'results', 9); const gap = other.done && me.finished ? other.e.time - t : (O.length - (me.finished ? e.total : me.total)) / Math.max(20, (O.length / t)) * (me.finished ? 1 : -1), s = q.stats; off();
  return { key, hands, won, gap: won ? Math.max(0.01, gap) : Math.min(-0.01, gap), len: O.length, t, say: `${s.wrecked}w ${s.resets}r ${s.stuck}s ${s.mistakes}m, robot ${own.s} back, lead ${min.toFixed(1)}..${max.toFixed(1)}${LOUD ? '\n      ' + log.join(' | ') : ''}` };
}
const pick = (a: number[], q: number) => [...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * q))] ?? NaN;
test('a duel is decided by a few seconds, whoever drives', async () => {
  const r = await rig(5), all: Duel[] = []; for (const hands of HANDS) for (const key of KEYS) { const L: Duel[] = []; for (let i = Number(process.env.FROM ?? 0); i < N; i++) { const x = duel(r, key, hands, 1 + i * 13 + KEYS.indexOf(key) * 101, i % 3); if (!x) continue; x.honest = i % 3 === 2; L.push(x); if (LOUD || N > 1) console.log(`${key} hands ${hands} rung ${i % 3}: ${x.won ? 'won ' : 'lost'} ${x.gap.toFixed(1)} s, ${x.len.toFixed(0)} m in ${x.t.toFixed(0)} s; ${x.say}`); } all.push(...L); const g = L.map((x) => Math.abs(x.gap)); console.log(`== ${key} hands ${hands}: median ${pick(g, 0.5).toFixed(1)} s, 90% ${pick(g, 0.9).toFixed(1)} s, won ${L.filter((x) => x.won).length}/${L.length}`); }
  for (const h of HANDS) { const L = all.filter((x) => x.hands === h), g = L.map((x) => Math.abs(x.gap)); console.log(`==== hands ${h}: median ${pick(g, 0.5).toFixed(1)} s, 90% ${pick(g, 0.9).toFixed(1)} s, won ${L.filter((x) => x.won).length}/${L.length}`); }
  const near = all.filter((x) => !x.honest), g = near.map((x) => Math.abs(x.gap)); /* the third duel, for their car, is driven without a look at the other one: it may be won or lost clearly */ console.log(`====== all ${all.length}: median ${pick(g, 0.5).toFixed(1)} s, 90% ${pick(g, 0.9).toFixed(1)} s, won ${all.filter((x) => x.won).length}`); expect(all.length).toBeGreaterThanOrEqual(HANDS.length * KEYS.length * N * 0.9); expect(all.filter((x) => x.gap <= -99)).toEqual([]); expect(pick(g, 0.5)).toBeLessThan(N > 2 ? 3 : 5); if (N > 2) { const won = all.filter((x) => x.won).length / all.length; expect(pick(g, 0.9)).toBeLessThan(8); expect(won).toBeGreaterThan(0.4); expect(won).toBeLessThan(0.7); }
}, SLOW);
/** Only on request (RACES=8): the same for ordinary races, seconds to the nearest of the others at the flag. */
test.runIf(!!process.env.RACES)('the pack is near at the flag', async () => {
  const r = await rig(9), L: number[] = [], ids = ['race-glass', 'race-candy', 'race-rust', 'race-red', 'race-lumen', 'wreckline-lap', 'flash-flood', 'city-1']; for (const hands of HANDS) for (let i = 0; i < Number(process.env.RACES); i++) {
    const v = r.modes.view, id = ids[i % ids.length]; r.menu(); r.g.save.d.form = Number(process.env.FORM ?? (hands < 1 ? 0.35 : 0.55)); r.bot('racer', i + 3); r.start('race', id); if (!r.until(() => v.phase === 'play', 14)) continue; const R = r.modes.raceRules, O = R.open!, me = R.me, level = levelAt(hands);
    r.until(() => { const b = r.robot.brain.r; if (b && b.mine !== level) { b.mine = level; b.calm(); } return v.phase !== 'play'; }, 320); if (!me.e.finished) { console.log(`${id} hands ${hands}: never home`); continue; } const t = me.e.time, V = O.length / t, place = me.place; r.until(() => v.phase === 'results', 8); let near = 99; for (const q of R.racers) if (!q.you) near = Math.min(near, Math.abs(q.done ? q.e.time - t : (O.length - q.e.total) / V)); if (near > 98) near = Math.min(...v.standings.filter((s) => !s.you).map((s) => Math.abs((s.gap ?? 0) - (v.standings.find((x) => x.you)?.gap ?? 0))));
    L.push(near); console.log(`${id} hands ${hands}: P${place}, nearest ${near.toFixed(1)} s, ${t.toFixed(0)} s`);
  } console.log(`==== ${L.length} races: median ${pick(L, 0.5).toFixed(1)} s, 90% ${pick(L, 0.9).toFixed(1)} s`); expect(L.length).toBeGreaterThan(0);
}, SLOW);
