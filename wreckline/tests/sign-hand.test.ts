/** The colours of the sign by hand (hud/arrow.ts with vehicle/corner.ts Fitting): whoever obeys them gets round, and nobody is shouted at without a warning. */
import { expect, test } from 'vitest';
import { Fitting, TRUST, handSpeed, rolls, slows, type Fit } from '../src/vehicle/corner';
import { nowAt } from '../src/ui/hud/arrow';
import { BRAKE, BrakePedal } from '../src/core/pedals';

const car = (corner: number) => ({ speed: 0, wetGrip: 1, surfGrip: 1, boosting: false, fwd: { x: 0, y: 0, z: -1 }, input: { throttle: 1, brake: 0 }, feel: { corner, roll: 1, brakes: BRAKE.road }, def: { handling: { steerRate: 2.6, accel: 13, topSpeed: 63.8, boostAccel: 24, boostSpeed: 88, brake: 30.5 } } }) as never as Parameters<typeof handSpeed>[1] & { speed: number };
/** Drives at a turn. `obeys` = lifts at yellow and brakes at red, 0.3 s late, with the engine and the pedals of a real car; otherwise GAS stays down, or `steady` = it holds its speed. */
function drive(v: number, vc: number, corner: number, obeys: boolean, steady = false) {
  const V = car(corner) as any, F = new Fitting(), dt = 1 / 60, seen: [Fit, number][] = [], late: Fit[] = Array(18).fill('far'), foot = new BrakePedal(); V.speed = v; let d = 330, t = 0, now: Fit = 'far'; const at: Partial<Record<Fit, number>> = {};
  while (d > 0) {
    const f = F.step(dt, { dist: d, angle: 1.5, vc, x: 1, z: 1 }, V); if (d > nowAt(V.speed)) at[f] ??= t; if (seen.at(-1)?.[0] !== f) seen.push([f, t]); if (d > nowAt(V.speed)) now = f; late.push(f); const act = late.shift()!, off = obeys && (act === 'ease' || act === 'brake'), k = foot.step(obeys && act === 'brake', dt), top = V.speed / 63.8;
    V.input = { throttle: off ? 0 : steady ? 0.1 : 1, brake: k }; V.speed = Math.max(4, V.speed + (steady ? 0 : off ? -slows(V.speed, k, 2, 30.5) : 13 * (1 - top * top)) * dt); d -= V.speed * dt; t += dt;
  }
  return { arrives: V.speed, can: handSpeed(vc, V), seen, at, now, end: t };
}
/** Seconds of rolling from v down to what the turn can take. More than TRUST.long are not asked for: from 125 mph into an alley they would be eight, a quarter of a kilometre. There the plate says BRAKE, and nothing before it that is not true. */
const rollOut = (v: number, can: number): number => { let t = 0; for (; v > can; t += 0.02) v -= rolls(v) * 0.02; return t; }, far = (r: ReturnType<typeof drive>, top: number): boolean => rollOut(top, r.can) > TRUST.long * 0.85;
test('whoever lifts at yellow and brakes at red arrives slow enough, in a race and outside, for every kind of turn', () => {
  for (const corner of [1, 1.16]) for (const vc of [16, 22, 27, 34]) for (const v of [25, 40, 55, 65, 80]) { const r = drive(v, vc, corner, true); expect(r.arrives, `${v} m/s, turn for ${vc}, ${r.seen.map((q) => q[0])}`).toBeLessThan(r.can + 3); }
});
test('the word BRAKE never comes without 0.8 s of yellow before it, except where rolling out would take five seconds, at every speed that gas alone reaches (from NOW on the plate says LEFT NOW and only its colour changes)', () => {
  for (const vc of [22, 27, 34]) for (const v of [40, 50, 60]) { const r = drive(v, vc, 1, false); if (r.at.brake === undefined) continue; if (r.at.ease === undefined) { expect(far(r, 60), `${v} ${vc}: no yellow`).toBe(true); continue; } expect(r.at.brake - r.at.ease!, `${v} ${vc}`).toBeGreaterThanOrEqual(0.8); }
});
test('every word can be read: half a second at least, except that BRAKE may come at once; and slow cars see dark, then green', () => {
  for (const v of [20, 30, 42, 55, 70]) for (const o of [true, false]) { const { seen, end } = drive(v, 27, 1.16, o); seen.forEach(([f, t], i) => { const till = seen[i + 1]?.[1] ?? end; if (seen[i + 1] && seen[i + 1][0] !== 'brake') expect(till - t, `${v} ${seen.map((q) => q[0])}`).toBeGreaterThanOrEqual(0.48); }); }
  expect(drive(22, 27, 1, false, true).seen.map((q) => q[0])).toEqual(['far', 'fits']);
});
test('no green for a car that still gathers speed and will be told to ease off within a second: rather nothing', () => {
  for (const v of [15, 20, 25, 30, 38]) for (const vc of [22, 27, 34]) { const { seen } = drive(v, vc, 1.16, false); seen.forEach(([f, t], i) => { const n = seen[i + 1]; if (f === 'fits' && n) expect(n[1] - t, `${v} ${vc} ${seen.map((q) => `${q[0]} ${q[1].toFixed(1)}`)}`).toBeGreaterThan(0.9); }); }
});
test('whoever lets go on yellow half a second late is never shouted at, and at NOW the speed is right; in the corner the plate only gets better', () => {
  for (const corner of [1, 1.16]) for (const vc of [22, 27, 34]) for (const v of [30, 40, 50, 60]) { const r = drive(v, vc, corner, true); if (r.at.ease === undefined || r.at.brake! < r.at.ease) expect(far(r, 60), `${v} ${vc} ${r.seen.map((q) => q[0])}`).toBe(true); else expect(r.at.brake, `${v} ${vc} ${r.seen.map((q) => q[0])}`).toBeUndefined(); expect(r.now, `${v} ${vc}`).not.toBe('brake'); }
  const V = car(1.16) as any, F = new Fitting(), T = { dist: 12, angle: 1.5, vc: 27, x: 1, z: 1 }; V.speed = 46; V.input = { throttle: 0, brake: 0.6 }; expect(F.step(0.1, T, V)).toBe('brake'); V.speed = 40; expect(F.step(0.02, { ...T, dist: 0 }, V, null, true)).toBe('brake'); V.speed = 31; expect(F.step(0.02, { ...T, dist: 0 }, V, null, true), 'at once').toBe('fits'); V.speed = 39; expect(F.step(0.6, { ...T, dist: 0 }, V, null, true), 'and it stays').toBe('fits'); V.speed = 9; expect(F.step(0.6, { ...T, dist: 0 }, V, null, true)).toBe('fits');
});
