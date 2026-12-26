/** Form: how well the others drive goes with the player from race to race, and stays what it is inside a race. That they look at a player far behind or far in front in the easier races comes on top (tests/race-fair.test.ts); without that band nobody waits for anybody. */
import { describe, expect, test } from 'vitest';
import { createSave, newSave, sanitize } from '../src/core/save';
import { FORM, formOf, nextForm, paceOf } from '../src/modes/form';
import { levelAt, TIERS } from '../src/rivals/drivers';
import { rig } from './modes-kit';

const SLOW = 280000, base = { racers: 6, time: 100 };
describe('the number', () => {
  test('a new save, an old one and a broken one start at 0.12; what was saved comes back', () => { expect(formOf(createSave(null).d)).toBe(FORM); expect(formOf(sanitize({ version: 1, notoriety: 50 }))).toBe(FORM); expect(FORM).toBe(0.12); expect(newSave().form).toBe(FORM); expect(formOf(sanitize({ form: 'x' }))).toBe(FORM); expect(formOf(sanitize({ form: 0.62 }))).toBe(0.62); expect(formOf(sanitize({ form: 7 }))).toBe(1); });
  test('up after a win, more after a clear one; down after bad places, more the worse; never out of 0..1', () => {
    const win = (gap: number) => nextForm(0.4, { ...base, place: 1, gap }) - 0.4, at = (place: number, gap: number) => nextForm(0.4, { ...base, place, gap }) - 0.4; expect(win(0.2)).toBeGreaterThan(0); expect(win(8)).toBeGreaterThan(win(3)); expect(win(3)).toBeGreaterThan(win(0.2)); expect(win(60)).toBeLessThanOrEqual(0.15);
    expect(at(2, -0.3)).toBeLessThan(0); expect(at(2, -0.3)).toBeGreaterThan(-0.02); expect(at(4, -6)).toBeLessThan(at(3, -2)); expect(at(6, -1)).toBeLessThan(at(3, -1)); expect(nextForm(0.99, { ...base, place: 1, gap: 20 })).toBe(1); expect(nextForm(0.01, { ...base, place: 6, gap: -30 })).toBe(0); expect(nextForm(0.4, { ...base, place: 6, gap: 0, dnf: true })).toBeLessThan(0.4);
  });
  test('better form is better driving in everything, and never more than there is in the car', () => { let was = levelAt(-0.3); for (let x = -0.2; x < 2.3; x += 0.1) { const l = levelAt(x); for (const k of ['corner', 'brake', 'pace', 'boost'] as const) expect(l[k]).toBeGreaterThanOrEqual(was[k]); expect(l.slip).toBeLessThanOrEqual(was.slip); expect(l.pace).toBeLessThanOrEqual(1); expect(l.corner).toBeLessThanOrEqual(1.05); was = l; } expect(levelAt(1).corner).toBeCloseTo(TIERS.normal.corner, 5); expect(paceOf(0.5, 'nana', 0)).toBeLessThan(paceOf(0.5, 'nana', 2)); });
});
test('in the last events nothing changes inside a race: how well they drive is fixed at the start. They keep together among themselves, and where the player is does not count', async () => {
  const r = await rig(3), v = r.modes.view; r.g.save.d.form = 0.5; r.input.override = null; r.drive(() => { r.input.override = { steer: 0, throttle: 0, brake: 0, drift: false, boost: false, pitch: 0 }; }); r.start('race', 'race-rust'); (r.rivals as any).band = 0; r.until(() => v.phase === 'play', 12); const L = r.rivals.list, day = L.map((q) => q.key + JSON.stringify(q.gears)).sort(); expect(L.some((q) => q.gears![3].corner < L.find((x) => x.later === 0)!.gears![3].corner)).toBe(true); /* the last ones on the grid's list are a little less good */
  let ease = 0; r.until(() => { for (const q of L) ease = Math.max(ease, q.pilot.ease); return false; }, 25); expect(ease).toBe(0); expect(L.map((q) => q.key + JSON.stringify(q.gears)).sort()).toEqual(day); const field = (total: number): string => { race.me.e.total = total; for (const q of L) q.effort = 0; (r.rivals as any).together(race.open); return L.map((q) => q.effort).join(); }, race = r.modes.raceRules; expect(field(0)).toBe(field(1e5)); expect(L.every((q) => q.gears!.includes(q.mine!))).toBe(true); expect(r.g.save.d.form).toBe(0.5); r.menu(); r.secs(0.2);
}, SLOW);
test('the result moves it, once', async () => {
  const r = await rig(5), v = r.modes.view; r.bot('racer', 5); r.start('race', 'race-glass'); r.until(() => v.phase === 'results', 200); const p = r.modes.result!.place, f = r.g.save.d.form!; console.log(`P${p}, form ${FORM} > ${f}`); if (p === 1) expect(f).toBeGreaterThan(FORM); else expect(f).toBeLessThan(FORM); expect(Math.abs(f - FORM)).toBeLessThanOrEqual(0.16);
}, SLOW);
