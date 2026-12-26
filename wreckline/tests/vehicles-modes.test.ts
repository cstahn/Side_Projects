/** Talents, unlock tasks and goals in the real game: whole city, real mode machine, no picture. The rules themselves are in vehicles-roster.test.ts. */
import { afterEach, expect, test } from 'vitest';
import type { InputAction } from '../src/core/contracts';
import { DEFS } from '../src/vehicle/defs';
import { TALENTS } from '../src/vehicle/talents';
import type { Garage } from '../src/tasks/garage';
import type { Race } from '../src/modes/race';
import type { Car } from '../src/vehicle/sim';
import { rig, type Rig } from './modes-kit';

const SLOW = 240_000, P = (r: Rig) => r.g.vehicles.player as Car, race = (r: Rig): Race => r.modes.raceRules, book = (r: Rig): Garage => (r.g.tasks as unknown as { garage: Garage }).garage;
const pedals = (r: Rig, o: object) => { const full = { steer: 0, throttle: 0, brake: 0, drift: false, boost: false, pitch: 0, actions: [] as InputAction[], ...o }; r.drive(() => { r.input.override = full; }); return full; };
const sit = (r: Rig, id: string) => { (r.g.vehicles as unknown as { setPlayerCar(id: string): void }).setPlayerCar(id); };
/** Everything taken but the last checkpoint, and the player rolls toward it. */
function last(r: Rig, metres = 40, speed = 46): void { const R = race(r), O = R.open!, e = R.me.e, c = O.cps[O.cps.length - 1]; for (const q of R.racers) if (!q.you) q.v.body.setLinvel({ x: 0, y: 0, z: 0 }, true); e.count = O.need - 1; e.lap = O.laps; e.next = c.i; e.taken.fill(true); e.taken[c.i] = false; r.g.vehicles.place(P(r), { x: c.x, y: r.g.world.groundY(c.x, c.z + metres), z: c.z + metres }, 0, speed, true); }
afterEach(() => { DEFS.oldflame.talent = TALENTS.hotstart; DEFS.towtruck.talent = TALENTS.repossessed; });

test('HOT START in a real race: a fourth shot, burnt first, and the goal counts the start', async () => {
  const r = await rig(), v = r.modes.view, go = () => { sit(r, 'oldflame'); const o = pedals(r, { throttle: 1, drift: true }); r.start('race', 'race-glass'); if (v.phase === 'intro') { r.frame(2); r.input.press('confirm'); r.frame(2); } /* whoever holds from the start and lets go at GO is perfect */ r.until(() => v.phase === 'play', 9); o.drift = false; r.frame(3); return o; };
  const o = go(); expect(r.modes.start_).toBe('perfect'); expect(v.race!.shotsMax).toBe(4); expect(v.race!.shots).toBe(4); expect(r.g.save.d.goals.oldflame[0]).toBe(1);
  P(r).slipReady = 0; o.boost = true; r.secs(1); expect(P(r).boosting).toBe(true); expect(P(r).boost, 'the bar is untouched').toBe(1); expect(P(r).freeShot).toBeLessThan(1.4); r.secs(2.5); expect(P(r).freeShot).toBeLessThanOrEqual(0); expect(P(r).boost).toBeLessThan(1); expect(v.race!.shotsMax).toBe(3);
  DEFS.oldflame.talent = undefined; go(); expect(r.modes.start_).toBe('perfect'); expect(v.race!.shotsMax).toBe(3); expect(P(r).freeShot).toBe(0); r.menu(); r.secs(0.2);
}, SLOW);

test('a race won at the line wins the fifth race, the car and the goal, and the results say so', async () => {
  const r = await rig(4), v = r.modes.view, d = r.g.save.d; sit(r, 'pico'); d.tally.wins = 4; pedals(r, {}); r.start('race', 'race-glass'); r.until(() => v.phase === 'play', 9); r.secs(1); last(r); expect(r.until(() => v.phase === 'outro', 4)).toBe(true); expect(v.place).toBe(1);
  expect(d.owned, 'at once, not on the results screen').toContain('vesper'); expect(d.goals.pico).toEqual([0, 1, 1]); expect(r.until(() => v.phase === 'results', 9)).toBe(true); expect(r.modes.result!.unlocked).toContain('NEW CAR: VESPER'); expect(r.modes.result!.unlocked.filter((x) => /VESPER/.test(x)).length).toBe(1);
}, SLOW);

test('nobody is after a colleague: the tow trucks chase the others, and the player raises no heat', async () => {
  const run = async (seed = 9) => { const r = await rig(seed); sit(r, 'towtruck'); r.bot('racer'); r.start('race', 'race-tow'); const v = r.modes.view, U = race(r).pursuit; r.until(() => v.phase === 'play', 12); let trucks = 0, onMe = 0, paid = 0; const off = r.g.events.on('chainAction', (e) => { if (e.label === 'SHOOK THEM OFF') paid++; }); r.until(() => { for (const t of U.trucks) { trucks++; if (t.prey === r.g.vehicles.player) onMe++; } return v.phase !== 'play'; }, 55); off(); r.menu(); r.secs(1); return { trucks, onMe, paid }; };
  const on = await run(); expect(on.trucks, 'they do come').toBeGreaterThan(100); expect(on.onMe).toBe(0); expect(on.paid).toBe(0); DEFS.towtruck.talent = undefined; const without: number[] = []; for (const seed of [9, 10, 11]) without.push((await run(seed)).onMe); /* they go for whoever made the most trouble (pursuit.ts choose), so one race alone hangs on the dice: after the first wave of v0.4 it was 0 once */ console.log(`tow trucks after the player, steps in three races: ${without.join(' ')}`); expect(without.reduce((a, b) => a + b, 0)).toBeGreaterThan(60);
}, SLOW);

test('an arena result reaches goals and unlocks before the results are shown', async () => {
  const r = await rig(6), v = r.modes.view, d = r.g.save.d; sit(r, 'ballast'); d.events['arena-heavy'] = { stars: 2, best: 1 }; pedals(r, {}); r.start('arena', 'arena-bowl'); r.until(() => v.phase === 'play', 9); const me = (r.modes as unknown as { cur: { fighters: { you: boolean; score: number }[] } }).cur.fighters.find((f) => f.you)!; me.score = 30000; v.timeLeft = 0.5;
  r.until(() => v.phase === 'results', 9); expect(r.modes.result!.place).toBe(1); expect(d.goals.ballast).toEqual([0, 1, 1]); expect(r.modes.result!.unlocked).toContain('NEW CAR: BALLAST');
}, SLOW);

test('free roam: the sixtieth car wins the pickup on the spot, and a restart forgets old news', async () => {
  const r = await rig(7), d = r.g.save.d; r.start('roam', 'roam'); pedals(r, {}); r.secs(1); d.tally.traffic = 59; const o = r.g.vehicles.spawn('sedan', 'traffic', { x: P(r).pos.x + 60, y: P(r).pos.y + 0.2, z: P(r).pos.z }, 0); r.g.vehicles.wreck(o, 1, 'ram', 1); expect(d.owned).toContain('tusk'); expect(book(r).list()[2]).toMatchObject({ id: 'tusk', owned: true, unlock: null });
  r.start('roam', 'rush'); expect(book(r).take()).toEqual([]);
}, SLOW);

test('ten metres of lorry: put down, turned and sent through a car park exit without getting stuck', async () => {
  const r = await rig(8), v = r.modes.view; for (const id of ['nightbus', 'premium', 'highchair']) {
    sit(r, id); r.bot('racer'); r.start('roam', 'roam'); let still = 0, worst = 0, moved = 0; for (let i = 0; i < 60 * 45; i++) { r.frame(); const p = P(r); moved += p.speed / 60; still = p.speed < 1.5 && !p.wrecked ? still + 1 / 60 : 0; worst = Math.max(worst, still); if (i % 600 === 599) { r.input.press('reset'); r.frame(2); expect(p.up.y, `${id} stands upright after a reset`).toBeGreaterThan(0.8); } }
    expect(worst, `${id} stood still`).toBeLessThan(3.5); expect(moved, id).toBeGreaterThan(450); expect(v.mode).toBe('roam');
  }
}, SLOW);
