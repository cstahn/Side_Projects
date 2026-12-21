/** The awkward moments: pausing in the countdown, leaving half way, being a wreck at the finish line, restarting twenty times. */
import { expect, test } from 'vitest';
import type { InputAction } from '../src/core/contracts';
import { racer, rig, type Rig } from './modes-kit';

const SLOW = 170000, P = (r: Rig) => r.g.vehicles.player, race = (r: Rig) => (r.modes as any).rules.race;
/** Puts the player on the course at `done` metres, rolling. */
function skipTo(r: Rig, done: number, speed = 35, side = 0): void { const R = race(r), T = R.track, S = T.strip(-1), d = ((done % T.len) + T.len) % T.len, p = { x: 0, y: 0, z: 0 }; S.place(S.fromMain(d), side, p); p.y = r.g.world.groundY(p.x, p.z); r.g.vehicles.place(P(r), p, S.heading(S.fromMain(d)), speed, true); T.jump(R.me.w, done); }
const pedals = (r: Rig, o: Partial<{ steer: number; throttle: number; brake: number; boost: boolean }>) => { const full = { steer: 0, throttle: 0, brake: 0, drift: false, boost: false, pitch: 0, actions: [] as InputAction[], ...o }; r.drive(() => { r.input.override = full; }); return full; };

test('starts: perfect, good, too keen, asleep', async () => {
  const r = await rig(), v = r.modes.view, o = pedals(r, { throttle: 1 }); const go = (press: number | null) => { o.boost = false; r.start('race', 'race-glass'); if (v.phase === 'intro') { r.frame(2); r.input.press('confirm'); r.frame(2); } expect(v.phase).toBe('countdown'); const rate = (r.modes as any).rate; if (press !== null && press > 0) { r.until(() => v.countdown / rate <= press, 6); o.boost = true; } r.until(() => v.phase === 'play', 6); if (press !== null && press < 0) { r.secs(-press); o.boost = true; } r.frame(4); return { how: r.modes.start_, speed: P(r).speed, boost: P(r).boost }; };
  const none = go(null), perfect = go(0.12), late = go(-0.1), good = go(0.45), early = go(1.2); expect([none.how, perfect.how, late.how, good.how, early.how]).toEqual(['none', 'perfect', 'perfect', 'good', 'early']);
  expect(perfect.speed).toBeGreaterThan(good.speed); expect(good.speed).toBeGreaterThan(none.speed); expect(none.speed).toBeGreaterThan(early.speed); expect(perfect.boost).toBeGreaterThan(none.boost);
}, SLOW);

test('pause during the countdown: nothing moves, nothing is lost', async () => {
  const r = await rig(), v = r.modes.view; pedals(r, { throttle: 1 }); r.start('race', 'race-glass'); r.until(() => v.phase === 'countdown' && v.countdown < 1.5, 9); const c = v.countdown, p = { ...P(r).pos }; r.g.setPaused(true); r.secs(4); expect(v.countdown).toBe(c); expect(v.phase).toBe('countdown'); expect(P(r).pos.x).toBe(p.x);
  r.g.setPaused(false); expect(r.until(() => v.phase === 'play', 4)).toBe(true); r.secs(1.5); expect(P(r).speed).toBeGreaterThan(8);
}, SLOW);

test('leaving mid-run tidies up and pays for the damage', async () => {
  const r = await rig(), v = r.modes.view; r.drive(racer(r)); r.start('race', 'race-glass'); r.until(() => v.phase === 'play', 9); r.secs(27); const d = r.g.save.d, scrap = d.scrap, T = r.modes.tally; r.menu(); r.secs(0.2);
  expect(r.modes.live).toBe(false); expect(v.phase).toBe('results'); expect(r.modes.result).toBeNull(); expect(r.g.tasks.enabled).toBe(false); expect(d.events['race-glass']).toBeUndefined(); if (T.smashes + T.wrecks > 0 || r.g.score.total > 0) expect(d.scrap).toBeGreaterThan(scrap); expect(d.scrap - scrap).toBeLessThan(100);
  // and quitting on the grid is free
  r.start('race', 'race-glass2'); r.secs(0.5); const s = d.scrap, runs = d.stats.runs; r.menu(); r.secs(0.2); expect(d.scrap).toBe(s); expect(d.stats.runs).toBe(runs); expect(r.g.camera.mode).not.toBe('free');
}, SLOW);

test('a wreck that slides over the finish line has finished', async () => {
  const r = await rig(), v = r.modes.view; pedals(r, {}); r.start('race', 'race-glass'); r.until(() => v.phase === 'play', 9); r.secs(1); const T = race(r).track; skipTo(r, T.distance - 26, 46); r.frame(4); r.g.vehicles.wreck(P(r), 0, 'wall', 2); expect(r.until(() => v.phase === 'outro', 3)).toBe(true); expect(P(r).wrecked).toBe(true); expect(v.place).toBe(1); expect(r.calls.some((c) => /SORT OF|A LINE IS A LINE/.test(c))).toBe(true);
  expect(r.until(() => v.phase === 'results', 8)).toBe(true); expect(r.modes.result!.place).toBe(1); expect(r.modes.result!.stars).toBe(3); r.secs(3); expect(P(r).wrecked).toBe(false); // back on its wheels for the lap of honour
}, SLOW);

test('the others are home: last orders, then the lights go out', async () => {
  const r = await rig(), v = r.modes.view; pedals(r, { brake: 0 }); r.start('race', 'race-glass'); r.until(() => v.phase === 'play', 9); for (const q of race(r).racers) if (!q.you) q.done = true, q.time = 1; r.secs(1); expect(v.timeLeft).toBeGreaterThan(40); expect(r.until(() => v.phase === 'results', 60)).toBe(true); expect(r.modes.result!.stars).toBeLessThanOrEqual(1); expect(r.modes.result!.place).toBe(7);
}, SLOW);

test('wrong way and lost: a hint, and reset puts you back on the course', async () => {
  const r = await rig(), v = r.modes.view, o = pedals(r, { throttle: 1 }), R = race(r); r.start('race', 'race-glass'); r.until(() => v.phase === 'play', 9); r.secs(1); const T = R.track, S = T.strip(-1); skipTo(r, 120, 0); const p = { ...P(r).pos }, h = S.heading(S.fromMain(120)); r.g.vehicles.place(P(r), p, h + Math.PI, 22, true); r.secs(1.6); expect(r.calls.some((c) => c.startsWith('WRONG WAY'))).toBe(true); expect(r.hints.some((x) => x?.includes('WRONG WAY'))).toBe(true);
  o.throttle = 0; skipTo(r, 120, 20); r.secs(0.7); expect(r.hints.at(-1)).toBeNull(); // forgiven
  // far away from the course: the reset button brings you back to where you left it
  r.g.vehicles.place(P(r), { x: 95, y: 0, z: 60 }, 0, 0, true); r.secs(3.5); const done = R.me.w.total; r.input.press('reset'); r.frame(3); expect(Math.abs(R.me.w.total - done)).toBeLessThan(6); expect(Math.abs(R.me.w.side)).toBeLessThan(9); expect(P(r).speed).toBeGreaterThan(15);
}, SLOW);

test('the route breaker changes the race for good, and only this race', async () => {
  const r = await rig(), v = r.modes.view, R = race(r); pedals(r, { throttle: 0 }); expect(r.crane.cost).toBe(1); r.start('race', 'race-glass'); expect(r.crane.cost).toBe(3); expect(r.crane.routeBreaker).toBe(true); r.until(() => v.phase === 'play', 9); const a = v.route, next = { ...v.next! }; void next;
  r.crane.fired = true; r.g.events.emit('setPieceFired', { id: 'crane', name: 'Tower Crane', by: 1, pos: r.crane.pos, routeBreaker: true }); expect(R.track.broken).toBe(true); expect(v.route).not.toBe(a); expect(r.calls.some((c) => c.startsWith('ROUTE CHANGED'))).toBe(true);
  // the new way counts: drive it from the turn-off to the far side
  const T = R.track, S = T.strip(-1), b = T.breaker, p = { x: 0, y: 0, z: 0 }; skipTo(r, b.d0 - 12, 30); for (let s = S.fromMain(b.d0 - 12); s < S.fromMain(b.d1 + 12); s += 0.8) { S.place(s, 0, p); r.g.vehicles.place(P(r), { x: p.x, y: r.g.world.groundY(p.x, p.z), z: p.z }, S.heading(s), 30, true); r.frame(); } expect(R.me.w.total).toBeGreaterThan(b.d1); expect(R.me.w.off).toBe(false);
  r.start('race', 'race-glass'); expect(R.track.broken).toBe(false); expect(v.route).toBe(a); r.menu(); r.secs(0.2); expect(r.crane.cost).toBe(1); expect(r.crane.routeBreaker).toBe(false);
}, SLOW);

test('twenty restarts, all modes mixed: nothing left behind, always quick', async () => {
  const r = await rig(); r.drive(racer(r)); const plan = [['race', 'race-glass'], ['pileup', 'pile-cross'], ['arena', 'arena-bowl'], ['roam', 'rush'], ['race', 'race-glass2'], ['roam', 'free']] as const, W = r.g.physics.world; let bodies = 0, listeners = 0, worst = 0; const times: number[] = [];
  const count = () => { let n = 0; W.bodies.forEach((b) => { if (b.isEnabled()) n++; }); return n; };
  for (let i = 0; i < 26; i++) { const [m, id] = plan[i % plan.length], t0 = performance.now(); r.start(m, id); const ms = performance.now() - t0; if (i >= plan.length) { times.push(ms); worst = Math.max(worst, ms); } r.secs(i % 3 === 0 ? 1.2 : 0.4); if (i === 11) { bodies = W.bodies.len(); listeners = r.listeners(); } }
  r.menu(); r.secs(0.3); expect(r.listeners()).toBe(listeners); expect(W.bodies.len()).toBeLessThan(bodies + 12); expect(r.g.rivals.list.length).toBe(0); expect(r.g.vehicles.list.filter((v) => v.kind === 'rival').length).toBe(0); expect(r.g.vehicles.list.length).toBeLessThan(45); void count;
  times.sort((a, b) => a - b); expect(times[times.length >> 1]).toBeLessThan(60); expect(worst).toBeLessThan(600); // a busy build machine may hiccup once
}, SLOW);
