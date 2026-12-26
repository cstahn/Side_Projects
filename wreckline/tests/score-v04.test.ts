/** What v0.4 pays for: houses that fall, walls, rockets, the ball, the barrage. Ramming always pays best (docs/PLAN-v0.4.md, src/score/tuning.ts). */
import { describe, expect, test } from 'vitest';
import type { BlastSize, HarmKind } from '../src/core/types';
import { shotName, wallName } from '../src/score/labels';
import { BOOST, HOUSE, HOUSE_SAID, LADDER, PAY, rung } from '../src/score/tuning';
import { DEFS } from '../src/vehicle/defs';
import { car, fake, type Fake } from './score-fake';

/** With somebody who hears the call-outs, and a weapon in the hand of world/harm.ts. */
const rig = (): Fake & { calls: string[]; tool(t: HarmKind | ''): void } => { const f = fake() as ReturnType<typeof rig>, g = f.g as any; f.calls = []; g.ui.callout = (a: string) => f.calls.push(a); g.harm = { tool: '' }; f.tool = (t) => { g.harm.tool = t; }; f.step(); return f; };
const down = (f: Fake, size: BlastSize, by = 1): void => { f.g.events.emit('houseDown', { id: 1, kind: 'diner', name: 'SECOND LUNCH', size, pos: { x: 0, y: 0, z: -9 }, power: 1, by }); };
const wall = (f: Fake, near = true): void => f.smash('house_wall', 60 * PAY.smash, near ? {} : { pos: { x: 60, y: 0, z: 0 } });

describe('a house comes down', () => {
  test('150, 350, 700 and 1,000 points, one new trick, a gift of turbo, its name on the line at once, and the call-out when the roof is down', () => {
    for (const [size, pay, boost, say] of [['S', 150, .15, 'PERMIT GRANTED'], ['M', 350, .25, 'UNDER NEW MANAGEMENT'], ['L', 700, .35, 'CLOSED FOR GOOD'], ['XL', 1000, .35, 'GRAND CLOSING']] as const) {
      const f = rig(); f.me.boost = .1; down(f, size); expect(f.score.chain).toMatchObject({ pot: pay, mult: 1, actions: 1, last: 'SECOND LUNCH' }); expect(f.me.boost).toBeCloseTo(.1 + boost, 5); expect(f.calls, 'never on top of the fall').toEqual([]); f.secs(HOUSE_SAID + 0.05); expect(f.calls).toEqual([say]); expect(f.of('chainAction')[0]).toMatchObject({ kind: 'demolition', fresh: true }); expect(f.score.run.houses).toBe(1);
      f.score.action('task', 'X', 100); down(f, size); expect(f.score.chain.mult, 'the second house is no new trick').toBe(2.4);
    }
  });
  test('only the player\'s houses count, and all of its walls are one line', () => {
    const f = rig(); down(f, 'L', 0); down(f, 'L', 3); expect(f.score.chain.active).toBe(false);
    for (let i = 0; i < 5; i++) { wall(f); f.secs(.3); } f.smash('cone', 20); wall(f); expect(f.labels()[0]).toBe('NEW DOORWAY'); expect(f.score.chain.actions, 'walls and the cone').toBe(2); expect(f.labels()).toContain('OPEN PLAN x5'); expect(f.score.chain.pot).toBe(Math.round(6 * 60 * PAY.smash) + 20 + 2 /* rounded one by one */);
  });
  test('walls that others knock out for the player pay like a chain reaction: less and less', () => { const f = rig(); for (let i = 0; i < 30; i++) { wall(f, false); f.secs(.1); } expect(f.score.chain.pot).toBeLessThan(30 * 60 * PAY.smash * .7); expect(f.of('chainAction')[0].kind).toBe('chainreaction'); });
  test('a wreck in there costs the multiplier, never the points of the house', () => { const f = rig(); down(f, 'L'); f.score.action('task', 'X', 100); f.crash(); f.secs(5); f.back(); f.step(); expect(f.of('chainLost')).toHaveLength(1); expect(f.score.total).toBe(800); });
  test('Crash Mode has its own call-outs', () => { const f = rig(); f.mode = 'pileup'; down(f, 'L'); expect(f.calls).toEqual([]); });
});

describe('a chain of bangs', () => {
  const bang = (f: ReturnType<typeof rig>, chain: number, radius = 9): number => { const was = f.score.chain.pot; f.g.events.emit('explosion', { pos: { x: 0, y: 0, z: -30 }, radius, power: 10, instigator: 1, kind: 'prop', chain }); return f.score.chain.pot - was; };
  test('every bang pays more than the one before, whatever its size; ten are worth more than 2,000; one line at the end says so', () => {
    const f = rig(), P: number[] = [], said: string[] = []; (f.g as any).ui.callout = (a: string, b: string) => said.push(`${a} ${b}`); for (let n = 1; n <= 10; n++) { P.push(bang(f, n, n % 3 ? 9 : 4.5)); f.secs(.34); } for (let i = 1; i < 10; i++) expect(P[i], P.join(' ')).toBeGreaterThan(P[i - 1]); const sum = P.reduce((a, b) => a + b, 0); expect(sum).toBeGreaterThan(2000); expect(sum).toBeLessThan(2600); expect(said).toEqual([]); f.secs(LADDER.over); expect(said).toEqual([`CHAIN x10 +${sum.toLocaleString('en-US')}`]);
  });
  test('the multiplier gets something at 3, 6 and 10, and it stays one trick', () => { const f = rig(), M: number[] = []; f.score.action('task', 'X', 100); for (let n = 1; n <= 10; n++) { bang(f, n); M.push(f.score.chain.mult); f.secs(.34); } expect(M[2]).toBeGreaterThan(M[1]); expect(M[5]).toBeGreaterThan(M[4]); expect(M[9]).toBeGreaterThan(M[8]); expect(M[4]).toBe(M[2]); expect(M[8]).toBe(M[5]); expect(M[9] - M[0]).toBeCloseTo(1.5, 5); expect(f.score.chain.actions).toBe(2); });
  test('what a shot has lit pays half; a whole building site is luck and not the find of the year', () => { const a = rig(), b = rig(); (b.g as any).harm.shot = true; for (let n = 1; n <= 6; n++) { const x = bang(a, n), y = bang(b, n); if (n > 1) expect(y).toBe(Math.round(x / 2)); } expect(rung(13)).toBeLessThan(rung(12)); const c = rig(); for (let n = 1; n <= 33; n++) { bang(c, n); c.secs(.34); } expect(c.score.chain.pot).toBeLessThan(7000); });
  test('a bang far away does not end it, a new chain begins at one', () => { const f = rig(), said: string[] = []; (f.g as any).ui.callout = (a: string) => said.push(a); for (const n of [1, 2, 3, 0, 4]) { bang(f, n); f.secs(.3); } bang(f, 1); expect(said).toEqual(['CHAIN x4']); });
});
test('a tanker that is rammed pays at least twice what a rocket gets for it', () => {
  const v = (f: ReturnType<typeof rig>) => f.add(car(100, 'traffic', 'tanker')), a = rig(), t = v(a); a.hit(t, 0.4); a.wreck(t, { force: 0.4 }); const b = rig(), q = v(b); b.tool('rocket'); b.g.events.emit('wreck', { victim: q, by: 1, cause: 'weapon', force: 3, pos: q.pos }); b.tool(''); q.wrecked = true; b.step(); expect(a.score.chain.pot).toBeGreaterThanOrEqual(b.score.chain.pot * 2); expect(a.score.chain.mult - 1).toBeGreaterThanOrEqual((b.score.chain.mult - 1) * 2);
});

describe('weapons', () => {
  const shoot = (f: ReturnType<typeof rig>, tool: 'rocket' | 'ball' | 'finale', def = 'sedan', id = 100, force = 1.4) => { const v = f.add(car(id, 'traffic', def, 40, -40)); f.tool(tool); f.g.events.emit('wreck', { victim: v, by: 1, cause: 'weapon', force, pos: v.pos }); f.tool(''); v.wrecked = true; f.step(); return v; };
  test('a rocket pays half of an ordinary ram, whatever its own strength, and never as much as the same car rammed', () => {
    const f = rig(); shoot(f, 'rocket'); const half = Math.round(DEFS.sedan.value * PAY.wreck * PAY.weaponForce * .5); expect(f.score.chain.pot).toBe(half); expect(f.labels()).toEqual(['NOISE COMPLAINT']); expect(f.of('chainAction')[0].kind).toBe('weapon');
    for (const force of [1, 1.4, 2, 3]) { const k = rig(), v = k.add(car(100, 'traffic', 'sedan')); k.hit(v, force); k.wreck(v, { force }); expect(k.score.chain.pot, `rammed with ${force}`).toBeGreaterThan(half * (force < 1.4 ? 1 : force < 2 ? 1.4 : 2)); }
    expect(f.me.boost - BOOST.start).toBeCloseTo(BOOST.wreck / 2, 5); expect(f.score.run.shot).toBe(1);
  });
  test('three rockets are one line, and a tanker in it brings half of the steps', () => { const f = rig(); for (let i = 0; i < 3; i++) { shoot(f, 'rocket', 'sedan', 100 + i); f.secs(.4); } expect(f.score.chain.last).toBe('NOISE COMPLAINT x3'); expect(f.score.chain).toMatchObject({ actions: 1, mult: 1 }); shoot(f, 'rocket', 'tanker', 110); expect(f.score.chain.last).toBe('HEAVY DUTY'); expect(f.score.chain.mult).toBeCloseTo(1 + .4 + 1.5, 5); });
  test('no KABOOM for the rocket, none for the car it has wrecked; one for a car that was rammed', () => {
    const f = rig(), v = shoot(f, 'rocket'), pot = f.score.chain.pot, bang = (kind: HarmKind, p = v.pos) => f.g.events.emit('explosion', { pos: { ...p }, radius: 7, power: 9, instigator: 1, kind }); bang('rocket'); bang('finale'); f.secs(1.5); bang('car'); expect(f.score.chain.pot).toBe(pot); bang('car', { x: 0, y: 0, z: 0 }); expect(f.score.chain.pot).toBeGreaterThan(pot);
  });
  test('one ball: three cars are a SPARE, five a STRIKE, each said once; the next ball starts again', () => {
    const f = rig(), ball = () => f.g.events.emit('shot', { v: f.me, id: 'ball', pos: f.me.pos, dir: { x: 0, y: 0, z: -1 } }); ball(); for (let i = 0; i < 7; i++) { shoot(f, 'ball', 'sedan', 100 + i); f.secs(.3); } expect(f.calls).toEqual(['SPARE', 'STRIKE']); expect(f.score.chain.last).toBe('STRIKE'); ball(); shoot(f, 'ball', 'sedan', 120); expect(f.score.chain.last).toBe('GUTTER BALL');
  });
  test('the insurance counts a car that was shot half, and names all of them', () => { const go = (weapon: boolean) => { const f = rig(); (f.g as any).modes = { view: { mode: 'roam', timeLeft: 60, phase: 'play' } }; for (let i = 0; i < 4; i++) { if (weapon) shoot(f, 'rocket', 'sedan', 100 + i); else f.wreck(f.add(car(100 + i, 'traffic', 'sedan'))); f.secs(3); } f.me.speed = 40; f.g.events.on('insured', (e) => f.log.push({ k: 'insured', e })); f.crash(); f.secs(.6); return f.of('insured')[0]; }, ram = go(false), shot = go(true); expect(shot.cars).toBe(4); expect(ram.cars).toBe(4); expect(ram.sum - shot.sum).toBeCloseTo(2 * 2800 * 1.25 /* four in a row: spectacular */, -3); });
  test('the barrage counts its cars', () => { const f = rig(); for (let i = 0; i < 9; i++) shoot(f, 'finale', 'sedan', 100 + i); expect(f.score.chain.last).toBe('GRAND FINALE x9'); });
  test('a house or a wall that falls to a weapon pays half', () => { const f = rig(); f.tool('rocket'); down(f, 'M'); wall(f); expect(f.score.chain.pot).toBe(HOUSE.M.pay / 2 + Math.round(60 * PAY.smash / 2)); });
  test('without world/harm.ts the last shot tells which weapon it was', () => { const f = fake(); f.step(); f.g.events.emit('shot', { v: f.me, id: 'rockets', pos: f.me.pos, dir: { x: 0, y: 0, z: -1 } }); const v = f.add(car(100, 'traffic')); f.wreck(v, { cause: 'weapon' }); expect(f.score.chain.last).toBe('NOISE COMPLAINT'); });
  test('names', () => { expect([1, 2, 3, 4, 5].map((n) => shotName('ball', n))).toEqual(['GUTTER BALL', 'GUTTER BALL x2', 'SPARE', 'SPARE', 'STRIKE']); expect([1, 2, 3].map(wallName)).toEqual(['NEW DOORWAY', 'NEW DOORWAYS x2', 'OPEN PLAN x3']); });
});
