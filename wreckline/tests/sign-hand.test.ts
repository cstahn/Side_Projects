/** The colours of the sign by hand (hud/arrow.ts with vehicle/corner.ts Fitting): whoever obeys them gets round, and nobody is shouted at without a warning. */
import { expect, test } from 'vitest';
import { Fitting, handSpeed, rolls, type Fit } from '../src/vehicle/corner';
import { nowAt } from '../src/ui/hud/arrow';

const car = (corner: number) => ({ speed: 0, wetGrip: 1, feel: { corner }, def: { handling: { steerRate: 2.6 } } }) as never as Parameters<typeof handSpeed>[1] & { speed: number };
/** Drives at a turn. `obeys` = lifts at yellow and brakes at red, 0.3 s late; otherwise it holds its speed. */
function drive(v: number, vc: number, corner: number, obeys: boolean) {
  const V = car(corner), F = new Fitting(), dt = 1 / 60, seen: [Fit, number][] = [], late: Fit[] = Array(18).fill('far'); V.speed = v; let d = 330, t = 0, now: Fit = 'far'; const at: Partial<Record<Fit, number>> = {};
  while (d > 0) { const f = F.step(dt, { dist: d, angle: 1.5, vc, x: 1, z: 1 }, V); if (d > nowAt(V.speed)) at[f] ??= t; if (seen.at(-1)?.[0] !== f) seen.push([f, t]); if (d > nowAt(V.speed)) now = f; late.push(f); const act = late.shift()!; if (obeys) V.speed = Math.max(4, V.speed + (act === 'brake' ? -20 : act === 'ease' ? -rolls(V.speed) : V.speed < v ? 6 : 0) * dt); d -= V.speed * dt; t += dt; }
  return { arrives: V.speed, can: handSpeed(vc, V), seen, at, now, end: t };
}
test('whoever lifts at yellow and brakes at red arrives slow enough, in a race and outside, for every kind of turn', () => {
  for (const corner of [1, 1.16]) for (const vc of [16, 22, 27, 34]) for (const v of [25, 40, 55, 65, 80]) { const r = drive(v, vc, corner, true); expect(r.arrives, `${v} m/s, turn for ${vc}, ${r.seen.map((q) => q[0])}`).toBeLessThan(r.can + 3); }
});
test('the word BRAKE never comes without 0.8 s of yellow before it, at every speed that gas alone reaches (from NOW on the plate says LEFT NOW and only its colour changes)', () => {
  for (const vc of [22, 27, 34]) for (const v of [40, 50, 63]) { const r = drive(v, vc, 1, false); if (r.at.brake === undefined) continue; expect(r.at.ease, `${v} ${vc}`).toBeDefined(); expect(r.at.brake - r.at.ease!, `${v} ${vc}`).toBeGreaterThanOrEqual(0.8); }
});
test('every word can be read: half a second at least, except that BRAKE may come at once; and slow cars see dark, then green', () => {
  for (const v of [20, 30, 42, 55, 70]) for (const o of [true, false]) { const { seen, end } = drive(v, 27, 1.16, o); seen.forEach(([f, t], i) => { const till = seen[i + 1]?.[1] ?? end; if (seen[i + 1] && seen[i + 1][0] !== 'brake') expect(till - t, `${v} ${seen.map((q) => q[0])}`).toBeGreaterThanOrEqual(0.48); }); }
  expect(drive(22, 27, 1, false).seen.map((q) => q[0])).toEqual(['far', 'fits']);
});
