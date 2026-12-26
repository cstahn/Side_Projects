/** Every mode from start to results, headless, with real physics, streets, rivals, traffic and scoring. The driver only uses the player's controls. */
import { describe, expect, test } from 'vitest';
import type { RunResult } from '../src/core/contracts';
import { EVENTS, starText } from '../src/modes/events';
import { LINES } from '../src/modes/voice';
import { PAY } from '../src/modes/arena';
import { rig } from './modes-kit';

const event = (id: string) => EVENTS.find((e) => e.id === id)!;
const SLOW = 170000;
function sane(res: RunResult | null, seconds: number): asserts res is RunResult {
  expect(res).toBeTruthy(); const r = res!; for (const k of ['place', 'score', 'bestChain', 'wrecks', 'smashes', 'scrap', 'notoriety', 'stars'] as const) { expect(Number.isFinite(r[k]), k).toBe(true); expect(r[k], k).toBeGreaterThanOrEqual(0); }
  expect(r.stars).toBeLessThanOrEqual(3); expect(r.scrap).toBeGreaterThan(0); expect(r.scrap).toBeLessThan(200 + 450 * Math.max(1, seconds / 60)); /* the flat prizes for place, stars and a new level weigh more since races are quicker: Glass Half Empty is won in 55 s */ expect(r.notoriety).toBeGreaterThan(0); expect(r.headline.length).toBeGreaterThan(3); expect(r.headline.length).toBeLessThan(34); expect(r.title.length).toBeGreaterThan(2);
}
const done = (r: { modes: { view: { phase: string } } }) => () => r.modes.view.phase === 'results';

test('a whole race: grid, lights, laps, places, results, reward', async () => {
  const r = await rig(); r.bot('racer'); r.start('race', 'race-glass'); const v = r.modes.view, save = r.g.save.d, scrap0 = save.scrap;
  expect(v.phase).toBe('intro'); expect(v.racers).toBe(6); expect(v.laps).toBe(3); expect(v.standings.length).toBe(6); expect(v.place).toBe(6); expect(v.race!.checkpoints.length).toBe(5); expect(v.race!.left).toBe(15); expect(v.race!.shots).toBe(3); expect(v.next).toBeTruthy(); expect(v.route!.length).toBeGreaterThan(5); // route help is on for the first races
  // nobody moves before GO, whatever their right foot thinks
  const at = r.g.vehicles.list.filter((x) => x.kind !== 'traffic').map((x) => ({ v: x, x: x.pos.x, z: x.pos.z })); r.until(() => v.phase === 'play', 10); for (const a of at) expect(Math.hypot(a.v.pos.x - a.x, a.v.pos.z - a.z)).toBeLessThan(0.8);
  let gapsOk = true, laps = 0; r.g.events.on('raceLap', (e) => { if (e.v === r.g.vehicles.player) laps = Math.max(laps, e.lap); });
  expect(r.until(() => { if (r.g.time.frame % 30 === 0 && v.phase === 'play') { const S = v.standings; for (let i = 0; i < S.length; i++) { if (S[i].place !== i + 1 || (i > 0 && !(S[i].gap! > 0)) || S.filter((s) => s.you).length !== 1) gapsOk = false; } } return v.phase === 'outro'; }, 150)).toBe(true); expect(gapsOk).toBe(true); expect(laps).toBe(3);
  // lap of honour: the car drives itself through the outro and rolls to a stop under the results
  expect(r.modes.honour.mode).toBe('lap'); expect(r.until(done(r), 9)).toBe(true); expect(r.g.playing).toBe(false); const res = r.modes.result; sane(res, v.timeUsed); expect(res.place).toBeGreaterThanOrEqual(1); expect(res.place).toBeLessThanOrEqual(6); expect(res.stars).toBeGreaterThanOrEqual(1); expect(res.score).toBe(r.g.score.total);
  expect(save.scrap).toBeGreaterThanOrEqual(scrap0 + res.scrap); expect(save.events['race-glass'].place).toBe(res.place); expect(save.stats.runs).toBe(10); /* the rig's player has driven nine before */ expect(r.of('raceFinish').length).toBeGreaterThanOrEqual(1);
  r.secs(5); expect(r.g.vehicles.player.speed).toBeLessThan(2); expect(r.g.rivals.list.length).toBe(5); /* the car behind the numbers stands still, with everybody else still about */
  r.menu(); r.secs(5); expect(r.g.vehicles.player.speed).toBeLessThan(2); expect(r.g.rivals.list.length).toBe(0); expect(r.modes.honour.mode).toBe('off');
}, SLOW);

test('arena: the arrow stays on one enemy in front for two seconds, on one who has got behind for one, unless that one is out', async () => {
  let moves = 0; for (const seed of [6, 7]) { // how often it moves on is luck of the draw, that it never does so early is a rule
    const r = await rig(seed); r.bot('wrecker'); r.start('arena', 'arena-bowl'); const v = r.modes.view, A = (r.modes as any).rules.arena; r.until(() => v.phase === 'play', 10); let who = v.nextName, foe = A.foe, since = v.timeUsed, n = 0, early = 0; /* v0.3: whoever is in front counts, so it may move on sooner than after six */
    for (let k = 0; k < 60 * 45 && v.phase === 'play'; k++) { const out = !foe || foe.v.wrecked, me = r.g.vehicles.player.wrecked, behind = !!foe && !A.ahead(foe); r.frame(1); if (v.nextName !== who) { if (!out && !me && !foe.v.wrecked && v.timeUsed - since < (behind ? 0.95 : 1.9)) early++; who = v.nextName; since = v.timeUsed; n++; } foe = A.foe; }
    expect(early).toBe(0); moves += n;
  }
  expect(moves, 'the arrow does move on').toBeGreaterThan(3);
}, SLOW * 2);

test('arena: points, penalties, live board, double damage, results', async () => {
  const e = event('arena-bowl'), was = e.time; e.time = 46;
  try {
    const r = await rig(5); r.bot('wrecker'); r.start('arena', 'arena-bowl'); const v = r.modes.view, A = (r.modes as any).rules.arena; expect(v.racers).toBe(7); r.until(() => v.phase === 'play', 10); expect(v.timeLeft).toBeGreaterThan(45);
    // a hit and a wreck by hand, so the sums are known
    const [a, b] = r.g.rivals.list.map((x) => x.vehicle), me = A.fighters[0]; r.frame(); (A as any).foe = null; /* nobody is on the needle: that one pays more (tests/race-fair.test.ts) */ const s0 = me.score; r.g.events.emit('impact', { a: r.g.vehicles.player, b: a, point: a.pos, normal: { x: 0, y: 0, z: 1 }, speed: 20, force: 1, instigator: 1 }); expect(me.score - s0).toBe(PAY.damage);
    const pay = (x: typeof a) => Math.round(500 * A.pluck(r.g.vehicles.player, x)); r.g.vehicles.wreck(a, 1, 'ram', 1); expect(me.score - s0).toBe(PAY.damage + pay(a)); expect(me.row).toBe(1); if (!b.wrecked) { const s1 = me.score; r.g.vehicles.wreck(b, 1, 'ram', 1); expect(Math.abs(me.score - s1 - pay(b) * 1.5)).toBeLessThan(2); }
    const s2 = me.score; r.g.vehicles.wreck(r.g.vehicles.player, a.id, 'ram', 1); expect(me.score).toBe(s2 - 250); expect(me.downs).toBe(1); expect(v.standings.length).toBe(7);
    expect(r.until(() => !r.g.vehicles.player.wrecked && !a.wrecked, 8)).toBe(true); const B = A.bowl; expect(Math.hypot(r.g.vehicles.player.pos.x - B.centre.x, r.g.vehicles.player.pos.z - B.centre.z)).toBeLessThan(B.radius + 30);
    // bodywork grows back when you stay out of trouble
    const c = r.g.rivals.list.find((x) => !x.vehicle.wrecked)!.vehicle; r.g.events.emit('powerupGet', { v: r.g.vehicles.player, id: 'x' });
    void c; expect(r.until(() => A.double, 60)).toBe(true); expect(v.timeLeft).toBeLessThanOrEqual(30); expect(r.until(done(r), 60)).toBe(true); sane(r.modes.result, v.timeUsed); expect(r.modes.result!.place).toBeGreaterThan(0); expect(r.modes.result!.title).toContain('arena points');
    for (let i = 1; i < v.standings.length; i++) expect(v.standings[i - 1].score).toBeGreaterThanOrEqual(v.standings[i].score);
  } finally { e.time = was; }
}, SLOW);

test('midnight rush from free roam, and back to the same corner on retry', async () => {
  const e = event('rush'), was = e.time; e.time = 24;
  try {
    const r = await rig(9), v = r.modes.view; r.bot('casual'); r.start('roam', 'free'); expect(r.modes.event.id).toBe('roam'); expect(v.timeLeft).toBeNull(); r.secs(9); const p = { ...r.g.vehicles.player.pos }; r.input.press('horn'); r.frame(12); r.input.press('horn'); r.frame(4); expect(r.modes.event.id).toBe('roam'); /* two flashes start nothing any more */ r.modes.rush(); r.frame(2);
    expect(r.modes.event.id).toBe('rush'); expect(v.timeLeft).toBeGreaterThan(23); const near = () => Math.hypot(r.g.vehicles.player.pos.x - p.x, r.g.vehicles.player.pos.z - p.z); expect(near()).toBeLessThan(45); expect(v.standings.length).toBe(4);
    expect(r.until(done(r), 60)).toBe(true); sane(r.modes.result, 24); r.start('roam', 'rush'); r.frame(2); expect(near()).toBeLessThan(45); r.menu(); r.secs(0.2); r.start('roam'); r.frame(2); const s = r.g.world.spawn('start'); expect(r.modes.event.id).toBe('rush'); expect(Math.hypot(r.g.vehicles.player.pos.x - s.pos.x, r.g.vehicles.player.pos.z - s.pos.z)).toBeGreaterThan(60); /* its own places, not the street of the crashes */
  } finally { e.time = was; }
}, SLOW);

test('the big PLAY button: the first two runs of a save are in the golden half hour and dry, from the third on it is midnight', async () => {
  const r = await rig(), v = r.modes.view, d = r.g.save.d, sky: string[] = []; (r.g.sky as any).setWeather = (w: string) => sky.push(w); d.stats.runs = 0;
  const at = () => r.g.vehicles.player.pos; for (const runs of [0, 1]) { d.stats.runs = runs; sky.length = 0; r.calls.length = 0; r.start('roam'); r.secs(1); expect(r.modes.event.id).toBe('rush'); expect(v.title).toBe('Sundown Rush'); expect(r.g.sky.w.hour).toBeGreaterThan(18.33); expect(r.g.sky.w.hour).toBeLessThan(18.6); /* the light of the title picture (18.5), and it stays */ expect(sky.at(-1)).toBe('clear'); expect(r.calls.join()).toContain('SUNDOWN RUSH'); expect(r.calls.join()).not.toContain('MIDNIGHT'); expect(v.timeLeft).toBeGreaterThan(118); expect(v.standings.length).toBeGreaterThan(1); }
  const p = { ...at() }; (r.g.ui as any).screen = 'results'; d.stats.runs = 2; r.calls.length = 0; r.start('roam', 'rush'); r.frame(2); expect(v.title).toBe('Midnight Rush'); expect(r.g.sky.w.hour).toBeGreaterThan(23); expect(sky.at(-1)).toBe('drizzle'); r.secs(1); expect(r.calls.join()).toContain('MIDNIGHT RUSH'); expect(Math.hypot(at().x - p.x, at().z - p.z)).toBeLessThan(120); // a retry keeps its place
  d.stats.runs = 0; r.start('race', 'race-glass'); expect(r.g.sky.w.hour).toBe(23.5); d.stats.runs = 9;
});
describe('words', () => {
  test('call-outs fit the screen', () => { for (const [k, a] of Object.entries(LINES)) for (const [t, s] of a) { expect(t.replace('{p}', '7TH').length, `${k}: ${t}`).toBeLessThanOrEqual(17); expect(s.length, `${k}: ${s}`).toBeLessThanOrEqual(40); } });
  test('every event can say what its stars want', () => { for (const e of EVENTS) for (const t of starText(e)) { expect(t.length).toBeGreaterThan(3); expect(t).not.toContain('NaN'); } });
});
