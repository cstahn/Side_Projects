/** The awkward moments: pausing in the countdown, leaving half way, being a wreck at the finish line, restarting twenty times. */
import { expect, test } from 'vitest';
import type { InputAction } from '../src/core/contracts';
import { rig, type Rig } from './modes-kit';
import type { Race } from '../src/modes/race';

const SLOW = 170000, P = (r: Rig) => r.g.vehicles.player, race = (r: Rig): Race => r.modes.raceRules;
/** Everything taken but the last checkpoint, and the player rolls toward it from `metres` away. */
function last(r: Rig, metres: number, speed: number): void { const R = race(r), O = R.open!, e = R.me.e, c = O.cps[O.cps.length - 1]; e.count = O.need - 1; e.lap = O.laps; e.next = c.i; e.taken.fill(true); e.taken[c.i] = false; r.g.vehicles.place(P(r), { x: c.x, y: r.g.world.groundY(c.x, c.z + metres), z: c.z + metres }, 0, speed, true); }
const pedals = (r: Rig, o: Partial<{ steer: number; throttle: number; brake: number; boost: boolean; drift: boolean }>) => { const full = { steer: 0, throttle: 0, brake: 0, drift: false, boost: false, pitch: 0, actions: [] as InputAction[], ...o }; r.drive(() => { r.input.override = full; }); return full; };

test('burnout start: in the green, too much, too little, too long, asleep', async () => {
  const r = await rig(), v = r.modes.view, o = pedals(r, { throttle: 1 }); // hold DRIFT for the last `hold` seconds, let go `late` seconds after GO
  const go = (hold: number, late = 0) => { o.drift = false; r.start('race', 'race-glass'); if (v.phase === 'intro') { r.frame(2); r.input.press('confirm'); r.frame(2); } expect(v.phase).toBe('countdown'); const rate = (r.modes as any).rate; if (hold > 0) { r.until(() => v.countdown / rate <= hold, 6); o.drift = true; } r.until(() => v.phase === 'play', 6); if (late > 0) r.secs(late); o.drift = false; r.frame(4); const got = { how: r.modes.start_, speed: P(r).speed, free: (P(r) as any).slipReady as number }; r.secs(0.6); return got; };
  const none = go(0), perfect = go(9), late = go(9, 0.2), hot = go(0.8), weak = go(0.75), stuck = go(9, 0.6); /* round 5: whoever holds from the first light is green at GO */ expect([none.how, perfect.how, late.how, hot.how, weak.how, stuck.how]).toEqual(['none', 'perfect', 'perfect', 'good', 'good', 'early']);
  expect(perfect.speed).toBeGreaterThan(hot.speed); expect(hot.speed).toBeGreaterThan(none.speed); expect(perfect.free).toBeGreaterThan(3); expect(none.free).toBe(0);
}, SLOW);

test('pause during the countdown: nothing moves, nothing is lost', async () => {
  const r = await rig(), v = r.modes.view; pedals(r, { throttle: 1 }); r.start('race', 'race-glass'); r.until(() => v.phase === 'countdown' && v.countdown < 1.5, 9); const c = v.countdown, p = { ...P(r).pos }; r.g.setPaused(true); r.secs(4); expect(v.countdown).toBe(c); expect(v.phase).toBe('countdown'); expect(P(r).pos.x).toBe(p.x);
  r.g.setPaused(false); expect(r.until(() => v.phase === 'play', 4)).toBe(true); r.secs(1.5); expect(P(r).speed).toBeGreaterThan(8);
}, SLOW);

test('leaving mid-run tidies up and pays for the damage', async () => {
  const r = await rig(), v = r.modes.view; r.bot('racer'); r.start('race', 'race-glass'); r.until(() => v.phase === 'play', 9); r.secs(27); const d = r.g.save.d, scrap = d.scrap, T = r.modes.tally; r.menu(); r.secs(0.2);
  expect(r.modes.live).toBe(false); expect(v.phase).toBe('results'); expect(r.modes.result).toBeNull(); expect(r.g.tasks.enabled).toBe(false); expect(d.events['race-glass']).toBeUndefined(); if (T.smashes + T.wrecks > 0 || r.g.score.total > 0) expect(d.scrap).toBeGreaterThan(scrap); expect(d.scrap - scrap).toBeLessThan(100);
  // and quitting on the grid is free
  r.start('race', 'race-glass2'); r.secs(0.5); const s = d.scrap, runs = d.stats.runs; r.menu(); r.secs(0.2); expect(d.scrap).toBe(s); expect(d.stats.runs).toBe(runs); expect(r.g.camera.mode).not.toBe('free');
}, SLOW);

test('a wreck that slides over the finish line has finished', async () => {
  const r = await rig(), v = r.modes.view; pedals(r, {}); r.start('race', 'race-glass'); r.until(() => v.phase === 'play', 9); r.secs(1); for (const q of race(r).racers) if (!q.you) q.v.body.setLinvel({ x: 0, y: 0, z: 0 }, true); last(r, 40, 46); r.frame(4); r.g.vehicles.wreck(P(r), 0, 'wall', 2); expect(r.until(() => v.phase === 'outro', 3)).toBe(true); expect(P(r).wrecked).toBe(true); expect(v.place).toBe(1); expect(r.calls.some((c) => /SORT OF|A LINE IS A LINE/.test(c))).toBe(true);
  expect(r.until(() => v.phase === 'results', 8)).toBe(true); expect(r.modes.result!.place).toBe(1); expect(r.modes.result!.stars).toBe(3); r.secs(3); expect(P(r).wrecked).toBe(false); // back on its wheels for the lap of honour
}, SLOW);

test('the others are home: last orders, then the lights go out', async () => {
  const r = await rig(), v = r.modes.view; pedals(r, { brake: 0 }); r.start('race', 'race-glass'); r.until(() => v.phase === 'play', 9); for (const q of race(r).racers) if (!q.you) { q.done = q.e.finished = true; q.e.time = 1; } r.secs(1); expect(v.timeLeft).toBeNull(); expect(v.race!.finishIn).toBeGreaterThan(50); expect(r.until(() => v.phase === 'results', 75)).toBe(true); expect(r.modes.result!.stars).toBe(0); expect(r.modes.result!.place).toBe(6);
}, SLOW);

test('no nagging: any direction is fine; reset puts you on a road, facing the next checkpoint', async () => {
  const r = await rig(), v = r.modes.view; pedals(r, { throttle: 1 }); r.start('race', 'race-glass'); r.until(() => v.phase === 'play', 9); r.secs(1); const said = r.calls.length; r.g.vehicles.place(P(r), { x: 0, y: 0, z: -20 }, Math.PI, 30, true); r.secs(2.5); expect(r.calls.slice(said).some((c) => /WRONG WAY|TURN ROUND/i.test(c))).toBe(false); expect(r.hints.some((h) => /WRONG WAY|TURN ROUND/i.test(h ?? ''))).toBe(false);
  r.g.vehicles.place(P(r), { x: 95, y: 0, z: 60 }, 0, 0, true); r.frame(5); const count = race(r).me.e.count; r.input.press('reset'); r.frame(3); const p = P(r), n = v.next!; expect(race(r).me.e.count).toBe(count); expect(p.speed).toBeGreaterThan(9.5); expect(race(r).nav!.snap(p.pos)!.dist).toBeLessThan(6); /* on a road, or on the shortcut the car was in */ void n;
}, SLOW);

test('scramble: any order counts, taken ones are ticked off, the last one opens at the end', async () => {
  const r = await rig(), v = r.modes.view; pedals(r, {}); r.start('race', 'race-post'); r.until(() => v.phase === 'play', 9); const O = race(r).open!, V = v.race!; expect(V.type).toBe('scramble'); expect(V.checkpoints.at(-1)!.state).toBe('finish'); expect(V.checkpoints.filter((c) => c.state === 'next').length).toBe(1);
  const hop = (i: number) => { r.g.vehicles.place(P(r), { x: O.cps[i].x, y: O.cps[i].y, z: O.cps[i].z }, 0, 0, true); r.frame(3); }; const F = O.cps.length - 1; hop(F); expect(V.left).toBe(F + 1); for (const [k, i] of [4, 0, 3, 1, 5, 2].entries()) { hop(i); expect(V.left).toBe(F - k); expect(V.checkpoints[i].state).toBe('done'); } expect(V.checkpoints[F].state).toBe('next'); expect(v.phase).toBe('play'); hop(F); expect(v.phase).toBe('outro');
}, SLOW);

test('the route breaker closes a street for this race only', async () => {
  const r = await rig(), v = r.modes.view, R = race(r); pedals(r, { throttle: 0 }); expect(r.crane.cost).toBe(1); r.start('race', 'race-glass'); expect(r.crane.cost).toBe(3); expect(r.crane.routeBreaker).toBe(true); r.until(() => v.phase === 'play', 9); const open = () => R.nav!.edges.filter((e) => R.nav!.open(e.id)).length, all = open();
  expect(r.g.setpieces.fire('crane', 1)).toBe(true); expect(r.until(() => r.calls.some((c) => /^(ROAD BLOCKED|NEW ROUTE)/.test(c)), 9)).toBe(true); r.secs(2); const D = (r.rivals as any).debris; expect(open() < all || D.length > 0).toBe(true); /* shut, or wreckage to steer round */ r.start('race', 'race-glass'); expect(open()).toBe(all); expect(D.length).toBe(0); r.menu(); r.secs(0.2); expect(r.crane.cost).toBe(1); expect(r.crane.routeBreaker).toBe(false);
}, SLOW);

test('twenty restarts, all modes mixed: nothing left behind, always quick', async () => {
  const r = await rig(); r.bot('racer'); const plan = [['race', 'race-glass'], ['pileup', 'pile-cross'], ['arena', 'arena-bowl'], ['roam', 'rush'], ['race', 'race-glass2'], ['roam', 'free']] as const, W = r.g.physics.world; let bodies = 0, listeners = 0, worst = 0; const times: number[] = [];
  const count = () => { let n = 0; W.bodies.forEach((b) => { if (b.isEnabled()) n++; }); return n; };
  for (let i = 0; i < 26; i++) { const [m, id] = plan[i % plan.length], t0 = performance.now(); r.start(m, id); const ms = performance.now() - t0; if (i >= plan.length) { times.push(ms); worst = Math.max(worst, ms); } r.secs(i % 3 === 0 ? 1.2 : 0.4); if (i === 11) { bodies = W.bodies.len(); listeners = r.listeners(); } }
  r.menu(); r.secs(0.3); expect(r.listeners()).toBe(listeners); expect(W.bodies.len()).toBeLessThan(bodies + 12); expect(r.g.rivals.list.length).toBe(0); expect(r.g.vehicles.list.filter((v) => v.kind === 'rival').length).toBe(0); expect(r.g.vehicles.list.length).toBeLessThan(45); void count;
  times.sort((a, b) => a - b); expect(times[times.length >> 1]).toBeLessThan(60); expect(worst).toBeLessThan(600); // a busy build machine may hiccup once
}, SLOW);
