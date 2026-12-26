/** Open-city races played from start to finish by the test driver, headless, with real physics, streets, rivals and traffic. */
import { expect, test } from 'vitest';
import type { Car } from '../src/vehicle/sim';
import { rig, type Rig } from './modes-kit';

const SLOW = 280000;
export interface Played { place: number; time: number; finished: boolean; shots: number; slips: number; wrecks: number; resets: number; top: number; avg: number; plans: number; field: string }
export function play(r: Rig, id: string, max = 300): Played {
  let wrecks = 0, resets = 0, top = 0, sum = 0, n = 0; const off = [r.g.events.on('playerWrecked', () => wrecks++), r.g.events.on('playerReset', () => { if (r.modes.view.phase === 'play') resets++; })]; r.bot('racer'); r.start('race', id); const v = r.modes.view, R = r.modes.raceRules;
  r.until(() => v.phase === 'play', 12); const ok = r.until(() => { const p = r.g.vehicles.player; top = Math.max(top, p.speed); sum += p.speed; n++; return v.phase !== 'play'; }, max); const p = r.g.vehicles.player as Car, plans = r.robot.brain.way?.plans ?? -1;
  const field = R.order.map((q) => `${q.name.split(' ')[0]}${q.done ? ' ' + q.e.time.toFixed(1) : ` ${q.e.count}/${R.open!.need}`}`).join(', '), out = { place: v.place, time: v.timeUsed, finished: ok && R.me.done, shots: p.shotsFired, slips: p.slipsUsed, wrecks, resets, top: top * 3.6, avg: (sum / n) * 3.6, plans, field }; for (const f of off) f(); return out;
}
/** One race by default; RACES=race-glass,city-1 plays others, and is how the tuning was done. */
test('the test driver plays a race from start to finish', async () => {
  const r = await rig(4), seen: string[] = []; for (const id of (process.env.RACES ?? 'race-post').split(',')) { const t = performance.now(), p = play(r, id); seen.push(`${id}: ${p.finished ? 'P' + p.place : 'DNF P' + p.place} ${p.time.toFixed(1)} s, start ${r.modes.start_}, shots ${p.shots} slips ${p.slips} wrecks ${p.wrecks} resets ${p.resets} top ${p.top.toFixed(0)} avg ${p.avg.toFixed(0)} plans ${p.plans} | ${p.field} | ${((performance.now() - t) / 1000).toFixed(0)} s real`); console.log(seen.at(-1)); expect.soft(p.finished, id).toBe(true); }
}, SLOW);
