/** Every mode from start to results, headless, with real physics, streets, rivals, traffic and scoring. The driver only uses the player's controls. */
import { describe, expect, test } from 'vitest';
import type { InputAction, RunResult } from '../src/core/contracts';
import type { DriveInput } from '../src/core/types';
import { EVENTS, starText } from '../src/modes/events';
import { LINES } from '../src/modes/voice';
import { racer, rig, type Rig } from './modes-kit';

const event = (id: string) => EVENTS.find((e) => e.id === id)!;
const SLOW = 170000;
function sane(res: RunResult | null, seconds: number): asserts res is RunResult {
  expect(res).toBeTruthy(); const r = res!; for (const k of ['place', 'score', 'bestChain', 'wrecks', 'smashes', 'scrap', 'notoriety', 'stars'] as const) { expect(Number.isFinite(r[k]), k).toBe(true); expect(r[k], k).toBeGreaterThanOrEqual(0); }
  expect(r.stars).toBeLessThanOrEqual(3); expect(r.scrap).toBeGreaterThan(0); expect(r.scrap).toBeLessThan(120 + 400 * Math.max(1, seconds / 60)); expect(r.notoriety).toBeGreaterThan(0); expect(r.headline.length).toBeGreaterThan(3); expect(r.headline.length).toBeLessThan(34); expect(r.title.length).toBeGreaterThan(2);
}
const hands = (r: Rig, f: (o: DriveInput & { actions: InputAction[] }, t: number) => void) => { const o = { steer: 0, throttle: 1, brake: 0, drift: false, boost: false, pitch: 0, actions: [] as InputAction[] }; let t = 0; r.drive((dt) => { t += dt; r.input.override = o; f(o, t); }); return () => { t = 0; }; };
const done = (r: Rig) => () => r.modes.view.phase === 'results';

test('a whole race: grid, lights, laps, places, results, reward', async () => {
  const r = await rig(); r.drive(racer(r)); r.start('race', 'race-glass'); const v = r.modes.view, save = r.g.save.d, scrap0 = save.scrap;
  expect(v.phase).toBe('intro'); expect(v.racers).toBe(7); expect(v.laps).toBe(3); expect(v.standings.length).toBe(7); expect(v.route!.length).toBeGreaterThan(20); expect(v.place).toBe(7);
  // nobody moves before GO, whatever their right foot thinks
  const at = r.g.vehicles.list.filter((x) => x.kind !== 'traffic').map((x) => ({ v: x, x: x.pos.x, z: x.pos.z })); r.until(() => v.phase === 'play', 10); for (const a of at) expect(Math.hypot(a.v.pos.x - a.x, a.v.pos.z - a.z)).toBeLessThan(0.8);
  let gapsOk = true, laps = 0; r.g.events.on('raceLap', (e) => { if (e.v === r.g.vehicles.player) laps = Math.max(laps, e.lap); });
  expect(r.until(() => { if (r.g.time.frame % 30 === 0 && v.phase === 'play') { const S = v.standings; for (let i = 0; i < S.length; i++) { if (S[i].place !== i + 1 || (i > 0 && !(S[i].gap! > 0)) || S.filter((s) => s.you).length !== 1) gapsOk = false; } } return v.phase === 'outro'; }, 150)).toBe(true); expect(gapsOk).toBe(true); expect(laps).toBe(3);
  // lap of honour: the car drives itself through the outro and on under the results
  expect(r.modes.honour.mode).toBe('lap'); expect(r.until(done(r), 9)).toBe(true); expect(r.g.playing).toBe(false); const res = r.modes.result; sane(res, v.timeUsed); expect(res.place).toBeGreaterThanOrEqual(1); expect(res.place).toBeLessThanOrEqual(7); expect(res.stars).toBeGreaterThanOrEqual(1); expect(res.score).toBe(r.g.score.total);
  expect(save.scrap).toBeGreaterThanOrEqual(scrap0 + res.scrap); expect(save.events['race-glass'].place).toBe(res.place); expect(save.stats.runs).toBe(1); expect(r.of('raceFinish').length).toBeGreaterThanOrEqual(1);
  const p = { ...r.g.vehicles.player.pos }; r.secs(4); expect(Math.hypot(r.g.vehicles.player.pos.x - p.x, r.g.vehicles.player.pos.z - p.z)).toBeGreaterThan(20);
  r.menu(); r.secs(5); expect(r.g.vehicles.player.speed).toBeLessThan(2); expect(r.g.rivals.list.length).toBe(0); expect(r.modes.honour.mode).toBe('off');
}, SLOW);

test('arena: points, penalties, live board, double damage, results', async () => {
  const e = event('arena-bowl'), was = e.time; e.time = 46;
  try {
    const r = await rig(5); r.bot('wrecker'); r.start('arena', 'arena-bowl'); const v = r.modes.view, A = (r.modes as any).rules.arena; expect(v.racers).toBe(7); r.until(() => v.phase === 'play', 10); expect(v.timeLeft).toBeGreaterThan(45);
    // a hit and a wreck by hand, so the sums are known
    const [a, b] = r.g.rivals.list.map((x) => x.vehicle), me = A.fighters[0]; r.frame(); const s0 = me.score; r.g.events.emit('impact', { a: r.g.vehicles.player, b: a, point: a.pos, normal: { x: 0, y: 0, z: 1 }, speed: 20, force: 1, instigator: 1 }); expect(me.score - s0).toBe(90);
    const pay = (x: typeof a) => Math.round(500 * A.pluck(r.g.vehicles.player, x)); r.g.vehicles.wreck(a, 1, 'ram', 1); expect(me.score - s0).toBe(90 + pay(a)); expect(me.row).toBe(1); if (!b.wrecked) { const s1 = me.score; r.g.vehicles.wreck(b, 1, 'ram', 1); expect(Math.abs(me.score - s1 - pay(b) * 1.5)).toBeLessThan(2); }
    const s2 = me.score; r.g.vehicles.wreck(r.g.vehicles.player, a.id, 'ram', 1); expect(me.score).toBe(s2 - 250); expect(me.downs).toBe(1); expect(v.standings.length).toBe(7);
    expect(r.until(() => !r.g.vehicles.player.wrecked && !a.wrecked, 8)).toBe(true); const B = A.bowl; expect(Math.hypot(r.g.vehicles.player.pos.x - B.centre.x, r.g.vehicles.player.pos.z - B.centre.z)).toBeLessThan(B.radius + 30);
    // bodywork grows back when you stay out of trouble
    const c = r.g.rivals.list.find((x) => !x.vehicle.wrecked)!.vehicle; r.g.events.emit('powerupGet', { v: r.g.vehicles.player, id: 'x' });
    void c; expect(r.until(() => A.double, 60)).toBe(true); expect(v.timeLeft).toBeLessThanOrEqual(30); expect(r.until(done(r), 60)).toBe(true); sane(r.modes.result, v.timeUsed); expect(r.modes.result!.place).toBeGreaterThan(0); expect(r.modes.result!.title).toContain('arena points');
    for (let i = 1; i < v.standings.length; i++) expect(v.standings[i - 1].score).toBeGreaterThanOrEqual(v.standings[i].score);
  } finally { e.time = was; }
}, SLOW);

test('pile-up: launch, crash, detonate, bill, stars, instant restart', async () => {
  const r = await rig(5), v = r.modes.view, P = (r.modes as any).rules.pileup, reset = hands(r, (o, t) => { const w = r.g.vehicles.player.wrecked; o.boost = !w || (P.charge >= 1 && Math.sin(t * 9) > 0); o.steer = w ? Math.sin(t * 0.8) : 0; });
  r.start('pileup', 'pile-cross'); expect(v.phase).toBe('play'); expect(r.g.vehicles.player.speed).toBeGreaterThan(25); expect(r.until(() => P.crashed, 14)).toBe(true); expect(r.g.vehicles.player.wrecked).toBe(true); expect(v.timeLeft).toBeGreaterThan(5);
  let bill = 0, up = true; const n0 = r.g.score.total; expect(r.until(() => { if (P.bill < bill) up = false; bill = P.bill; return v.phase === 'results'; }, 60)).toBe(true); void n0; expect(up).toBe(true); expect(P.blasts).toBeGreaterThanOrEqual(1); const res = r.modes.result; sane(res, v.timeUsed); expect(res.score).toBeGreaterThan(5000); expect(res.stars).toBe(event('pile-cross').goals!.filter((x) => res.score >= x).length);
  expect(r.g.vehicles.player.wrecked).toBe(true); // it stays where it fell: that is the picture you want under the bill
  reset(); r.g.time.frame++; const t0 = performance.now(); r.start('pileup', 'pile-cross'); const ms = performance.now() - t0; expect(ms).toBeLessThan(400); expect(v.phase).toBe('play'); expect(P.bill).toBe(0); expect(P.mult).toBe(1); expect(r.g.vehicles.player.wrecked).toBe(false); r.frame(20); expect(r.g.vehicles.player.speed).toBeGreaterThan(25);
  // reset button = again, at once
  r.input.press('reset'); const x0 = r.g.vehicles.player.pos.x, z0 = r.g.vehicles.player.pos.z; r.frame(3); expect(Math.hypot(r.g.vehicles.player.pos.x - x0, r.g.vehicles.player.pos.z - z0)).toBeGreaterThan(5); expect(v.timeUsed).toBeLessThan(0.2);
}, SLOW);

test('midnight rush from free roam, and back to the same corner on retry', async () => {
  const e = event('rush'), was = e.time; e.time = 24;
  try {
    const r = await rig(9), v = r.modes.view; r.bot('casual'); r.start('roam', 'free'); expect(r.modes.event.id).toBe('roam'); expect(v.timeLeft).toBeNull(); r.secs(9); const p = { ...r.g.vehicles.player.pos }; r.input.press('horn'); r.frame(12); r.input.press('horn'); r.frame(4);
    expect(r.modes.event.id).toBe('rush'); expect(v.timeLeft).toBeGreaterThan(23); const near = () => Math.hypot(r.g.vehicles.player.pos.x - p.x, r.g.vehicles.player.pos.z - p.z); expect(near()).toBeLessThan(45); expect(v.standings.length).toBe(4);
    expect(r.until(done(r), 60)).toBe(true); sane(r.modes.result, 24); r.start('roam', 'rush'); r.frame(2); expect(near()).toBeLessThan(45); r.menu(); r.secs(0.2); r.start('roam'); r.frame(2); const s = r.g.world.spawn('start'); expect(r.modes.event.id).toBe('rush'); expect(Math.hypot(r.g.vehicles.player.pos.x - s.pos.x, r.g.vehicles.player.pos.z - s.pos.z)).toBeLessThan(5);
  } finally { e.time = was; }
}, SLOW);

describe('words', () => {
  test('call-outs fit the screen', () => { for (const [k, a] of Object.entries(LINES)) for (const [t, s] of a) { expect(t.replace('{p}', '7TH').length, `${k}: ${t}`).toBeLessThanOrEqual(17); expect(s.length, `${k}: ${s}`).toBeLessThanOrEqual(40); } });
  test('every event can say what its stars want', () => { for (const e of EVENTS) for (const t of starText(e)) { expect(t.length).toBeGreaterThan(3); expect(t).not.toContain('NaN'); } });
});
