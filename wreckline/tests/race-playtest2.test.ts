/** What the second players stumbled over (docs/PLAYTEST-ROUND-2-v0.1.md, RA1 to RA14) and the thumb that has no brake: one check each, so that it stays fixed. */
import { expect, test } from 'vitest';
import type { Car } from '../src/vehicle/sim';
import { headingOf, wrapPi, clamp } from '../src/core/math';
import { Layer } from '../src/core/contracts';
import { rig, type Rig } from './modes-kit';

const SLOW = 280000, P = (r: Rig) => r.g.vehicles.player as Car, race = (r: Rig) => r.modes.raceRules, off = { steer: 0, throttle: 0, brake: 0, drift: false, boost: false, pitch: 0 }, far = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);
const pedals = (r: Rig, o: Partial<typeof off>) => r.drive(() => { r.input.override = { ...off, ...o }; }), look = (r: Rig) => headingOf(P(r).fwd.x, P(r).fwd.z);
const go = (r: Rig, id = 'race-glass') => { r.start('race', id); expect(r.until(() => r.modes.view.phase === 'play', 12)).toBe(true); };
/** An empty free roam: nobody else on the road. */
const quiet = (r: Rig) => { r.start('roam', 'free'); pedals(r, {}); (r.rivals as any).visitors = 0; r.g.rivals.clear(); r.g.traffic.density = 0; r.g.tasks.enabled = false; };
/**
 * A thumb on glass: automatic gas, no brake, no drift, no boost. It steers for the arrow, and holds the wheel straight while a house stands in the way.
 */
const thumb = (r: Rig) => { const o = { x: 0, y: 0, z: 0 }, d = { x: 0, y: 0, z: 0 }; r.drive(() => { const p = P(r), I = r.input.drive, a = r.modes.view.aim; Object.assign(I, off, { throttle: 1 }); if (!a || r.modes.view.phase !== 'play') return; const T = r.modes.view.then; if (T && T.dist > 10 + p.speed * 0.5) return; /* the arrow says: soon. Stay in this street */ const dx = a.x - p.pos.x, dz = a.z - p.pos.z, l = Math.hypot(dx, dz) || 1; o.x = p.pos.x; o.y = p.pos.y + 1; o.z = p.pos.z; d.x = dx / l; d.y = clamp((a.y - p.pos.y) / l, -0.2, 0.2); d.z = dz / l; if (!r.g.physics.ray(o, d, Math.min(l, 30), Layer.WORLD | Layer.SETPIECE, p.body)) I.steer = clamp(-wrapPi(headingOf(dx, dz) - look(r)) * 1.6, -1, 1); }); };

test('the thumb driver: automatic gas lifts for sharp corners, so Glass Half Empty can be driven without a brake', async () => {
  const out: string[] = []; let walls = 0, home = 0; for (const seed of [4, 11, 23]) {
    const r = await rig(seed), v = r.modes.view, was = r.of('playerWrecked').length; await r.thumb(); let wall = 0, seen = 0, wrongSide = 0; const on = (e: any) => { if (e.victim === P(r) && e.cause === 'wall') wall++; }; const stop = r.g.events.on('wreck', on) as unknown as (() => void) | undefined; thumb(r); go(r);
    r.until(() => { const t = v.turn; if (t) { seen++; expect(t.dist).toBeGreaterThanOrEqual(0); expect(t.dist).toBeLessThanOrEqual(330); if (Math.abs(t.angle) < 0.14) wrongSide++; } return v.phase !== 'play'; }, 200);
    if (typeof stop === 'function') stop(); walls += wall; if (race(r).me.done) home++; out.push(`seed ${seed}: P${v.place}, ${v.timeUsed.toFixed(0)} s, ${wall} wall wrecks, ${r.of('playerWrecked').length - was} wrecks in all`); expect(seen).toBeGreaterThan(300); expect(wrongSide).toBe(0); }
  console.log('thumb ' + out.join('\n      ')); expect(home).toBe(3); expect(walls).toBeLessThanOrEqual(3);
}, SLOW);

test('RA1 rivals let go of the boost in front of corners and keep the rest', async () => {
  const r = await rig(4); r.g.save.d.form = 0.3; /* street racers, as this was measured: the easy field of a new player burns in shorter bursts */ r.bot('racer'); go(r); let stops = 0, saved = 0, burns = 0, on_ = 0; const was = new Map<number, boolean>(); r.until(() => { for (const q of r.rivals.list) { const c = q.vehicle as Car, on = c.shotT > 0; if (on) on_++; if (on && !was.get(c.id)) burns++; if (!on && was.get(c.id)) { stops++; if (c.boost > 0.05) saved++; } was.set(c.id, on); } return r.modes.view.phase !== 'play'; }, 40);
  console.log(`RA1 ${burns} burns by five rivals in 40 s, ${saved} of ${stops} ended with something left in the bar, ${(on_ / 60 / burns).toFixed(1)} s each`); expect(on_ / 60 / burns).toBeGreaterThan(0.35); expect(burns).toBeLessThan(65); expect(burns).toBeGreaterThan(5); expect(saved).toBeGreaterThan(stops * 0.3);
}, SLOW);

test('RA2 RA3 neither RESET nor the sea wins a metre; RESET mends nothing', async () => {
  const r = await rig(5), S = r.g.score; pedals(r, { throttle: 0.8 }); go(r); r.secs(2.5); const R = race(r), nav = R.nav!, c = R.open!.cps[R.me.e.next], left = (p: any) => nav.distance(c.field, c.goal, p); pedals(r, {}); r.secs(0.4); const mark = { ...(R as any).trail[(R as any).kept - 1] }, there = left(mark);
  // thrown a hundred metres ahead, off the road, and pressing RESET there
  const w = nav.find(nav.snap(mark, 0, 60)!, c.goal, {}, 0)!, e = nav.edges[w.edges[0]], q = nav.pointAt(e, Math.min(e.len - 5, w.s0 + 60), { x: 0, y: 0, z: 0 }); const health = (P(r).health = 0.6); S.action('smash', 'X', 1000); const total = S.total, pot = S.chain.pot; 
  r.g.vehicles.place(P(r), { x: q.x, y: q.y + 0.2, z: q.z }, look(r), 0, false); const stood = left(P(r).pos); r.input.press('reset'); r.frame(1); expect(left(P(r).pos)).toBeGreaterThanOrEqual(stood - 6); void there; /* with as many metres to go as where it stood */ expect(P(r).speed).toBeLessThan(24.5); expect(P(r).health).toBeLessThanOrEqual(health + 0.01); r.frame(2); expect(S.chain.active).toBe(true); expect(S.chain.pot).toBeGreaterThanOrEqual(pot * 0.9); expect(S.total).toBeGreaterThanOrEqual(total); /* round 9: the car is in one piece, so the chain goes on, multiplier and all */
  // the same by way of the sea
  r.secs(1); const at = left((R as any).trail[(R as any).kept - 1]); r.g.vehicles.place(P(r), { x: q.x, y: q.y + 0.2, z: q.z }, look(r), 0, true); r.g.vehicles.wreck(P(r), 0, 'fall', 1); expect(r.until(() => !P(r).wrecked, 5)).toBe(true); expect(left(P(r).pos)).toBeGreaterThanOrEqual(at - 6); expect(P(r).speed).toBeLessThan(19.5);
}, SLOW);

test('RA4 the arrow of a scramble stays until the place is taken, or another has been nearer for three seconds', async () => {
  const r = await rig(6), v = r.modes.view; await r.thumb(); thumb(r); go(r, 'race-post'); const R = race(r); let last = R.me.e.next, count = R.me.e.count, t = 0, quick = 0, changes = 0, wrong = 0; r.until(() => { t += 1 / 60; const e = R.me.e; if (e.next !== last) { if (e.count === count) { changes++; if (t < 3) quick++; } last = e.next; t = 0; } count = e.count; if (v.race?.wrongWay) wrong++; return v.phase !== 'play'; }, 90);
  console.log(`RA4 ${changes} changes of mind, ${quick} of them sooner than three seconds, TURN AROUND for ${(wrong / 60).toFixed(1)} s`); expect(quick).toBe(0); expect(changes).toBeLessThan(6);
}, SLOW);

test('RA5 the arena: points early, nobody leaves the bowl, the arrow stays on an enemy, back in front of one after a wreck', async () => {
  const out: string[] = []; for (const [style, seed] of [['casual', 4], ['casual', 23], ['wrecker', 11]] as const) {
    const r = await rig(seed), v = r.modes.view; r.bot(style, seed); r.start('arena', 'arena-bowl'); const A = (r.modes as any).rules.arena, O = A.bowl.oval; expect(O).toBeTruthy(); r.until(() => v.phase === 'play', 12); let out2 = 0, first = -1, no = 0, n = 0;
    r.until(() => { n++; for (const f of A.fighters) if (!f.v.wrecked && Math.hypot((f.v.pos.x - O.x) / (O.rx + 15), (f.v.pos.z - O.z) / (O.rz + 15)) > 1) out2++; if (first < 0 && A.me.score > 0) first = v.timeUsed; if (!v.next || !v.nextName) no++; return v.phase !== 'play' || v.timeUsed > 60; }, 80);
    out.push(`${style} ${seed}: first points after ${first.toFixed(1)} s, ${A.me.score} after a minute, ${(out2 / 60).toFixed(1)} car-seconds outside`); expect(first).toBeGreaterThan(0); expect(first).toBeLessThan(30); expect(out2).toBeLessThan(60); expect(no / n).toBeLessThan(0.05);
    r.g.vehicles.wreck(P(r), 0, 'wall', 2); expect(r.until(() => !P(r).wrecked, 6)).toBe(true); let k = 0; r.until(() => ++k > 2, 1); /* the arrow picks its enemy in the step after the car is back */ const f = v.next!, d = far(f, P(r).pos); expect(d).toBeLessThan(75); if (style === 'casual') expect(Math.abs(wrapPi(headingOf(A.foe.v.pos.x - P(r).pos.x, A.foe.v.pos.z - P(r).pos.z) - look(r)))).toBeLessThan(1.2); }
  console.log('RA5 ' + out.join('\n    '));
}, SLOW);

test('RA6 Midnight Rush: at 0:00 the open chain is banked and it is over, with or without one', async () => { // round 6a: no LAST CHAIN any more, the clock means what it says
  const r = await rig(5), v = r.modes.view, S = r.g.score; const till = () => { r.start('roam', 'rush'); pedals(r, {}); r.g.traffic.density = 0; r.secs(0.5); v.timeLeft = 0.3; };
  till(); expect(r.until(() => v.phase === 'outro', 1)).toBe(true); expect(r.calls.at(-1)).toContain('TIME!');
  till(); S.action('smash', 'X', 5000); const was = S.total, pot = S.chain.pot; expect(r.until(() => v.phase === 'outro', 4)).toBe(true); /* the slow motion of the one before may still run */ expect(S.total - was).toBeGreaterThanOrEqual(pot); expect(r.calls.at(-1)).toContain('TIME!');
}, SLOW);

test('RA8 the finish is a moment: slow motion, the place in big letters, a crowd, and the beaten one says something', async () => {
  const r = await rig(4), v = r.modes.view; pedals(r, {}); go(r); const R = race(r), O = R.open!, c = O.cps.at(-1)!; r.secs(4); R.me.e.count = O.need - 1; R.me.e.next = c.i; r.sounds.length = 0; const said = r.of('toast').length; r.g.vehicles.place(P(r), { x: c.x, y: c.y, z: c.z }, 0, 5, true); expect(r.until(() => v.phase === 'outro', 1)).toBe(true); expect(r.calls.some((s) => s.startsWith('1ST!'))).toBe(true); expect(r.sounds).toContain('applause'); r.frame(20); expect(r.g.time.scale).toBeLessThan(0.4);
  let t = 0; r.until(() => { t += 1 / 60; return v.phase === 'results'; }, 9); expect(t).toBeGreaterThan(3.5); expect(r.of('toast').length).toBeGreaterThan(said); expect(r.modes.result!.place).toBe(1);
}, SLOW);

test('RA9 gaps move, they never jump: neither the ones on the list nor the cars behind them', async () => {
  const r = await rig(8), v = r.modes.view; r.bot('racer', 8); go(r); let last = new Map<number, number>(), worst = 0, big = 0, n = 0; r.until(() => { if (r.g.time.frame % 60 === 0 && v.timeUsed > 5) { const now = new Map<number, number>(), you = v.standings.find((s) => s.you)!; for (const s of v.standings) if (!s.you && s.gap !== undefined && you.gap !== undefined) now.set(s.id, s.gap - you.gap); for (const [k, g] of now) if (last.has(k)) { const d = Math.abs(g - last.get(k)!); worst = Math.max(worst, d); n++; if (d > 2) big++; } last = now; } return v.phase !== 'play'; }, 120);
  console.log(`RA9 biggest change of a gap within one second ${worst.toFixed(1)} s, more than two seconds in ${big} of ${n}`); expect(big / n).toBeLessThan(0.06); /* round 5: in the first races the field waits and hurries more */ expect(worst).toBeLessThan(5);
}, SLOW);

test('RA10 RA14 a running job comes before the place that was chosen; the number is the straight distance', async () => {
  const r = await rig(7), v = r.modes.view; quiet(r); r.secs(1.2); const nav = (await import('../src/rivals/nav')).navOf(r.g.world as never)!, e = nav.edges.find((q) => !q.cut && q.len > 90 && Math.hypot(q.pts[0].x, q.pts[0].z) > 200)!, pos = nav.pointAt(e, 40, { x: 0, y: 0, z: 0 });
  r.modes.setGoal({ kind: 'place', id: 'x', name: 'The Doorstop', pos: { ...pos } }); r.secs(0.5); expect(v.next).toMatchObject({ x: pos.x, z: pos.z }); expect(v.nextName).toBeUndefined(); expect(v.left!).toBeGreaterThanOrEqual(far(pos, P(r).pos) - 0.1); const map = v.route!; expect(map.length).toBeGreaterThan(2); expect(Math.abs(v.left! - far(pos, P(r).pos))).toBeLessThan(1);
  const target = { x: -40, y: 0, z: 60 }, T = r.g.tasks as any, was = Object.getOwnPropertyDescriptor(T, 'current') ?? Object.getOwnPropertyDescriptor(Object.getPrototypeOf(T), 'current')!; Object.defineProperty(T, 'current', { configurable: true, get: () => ({ id: 'job', title: 'Roof Delivery', hint: '', progress: 0, goal: 1, timeLeft: 9, target }) }); r.secs(0.3); expect(v.next).toMatchObject({ x: -40, z: 60 }); /* round 6: the job has a clock, the place can wait */ r.modes.setGoal(null); r.secs(0.3); expect(v.next).toMatchObject({ x: -40, z: 60 }); expect(v.nextName).toBe('Roof Delivery'); expect(v.race ?? null).toBeNull(); expect(v.left!).toBeGreaterThanOrEqual(far(target, P(r).pos) - 0.1);
  delete T.current; if (!('current' in T)) Object.defineProperty(T, 'current', was); r.modes.setGoal({ kind: 'place', id: 'x', name: 'The Doorstop', pos: { ...pos } }); r.secs(0.3); expect(v.next).toMatchObject({ x: pos.x, z: pos.z }); expect(v.nextName).toBeUndefined(); r.modes.setGoal(null); r.frame(2); expect(v.next).toBeUndefined(); expect(v.left).toBeUndefined(); expect(v.turn ?? null).toBeNull();
  // and by thumb: the way to the goal can be driven, the metres run down
  await r.thumb(); r.input.override = null; /* pedals() above: with it there is neither automatic gas nor steering help */ r.modes.setGoal({ kind: 'place', id: 'x', name: 'The Doorstop', pos: { ...pos } }); thumb(r); r.secs(0.3); let prev = v.left!, up = 0, via0 = false; /* off the road the number means the road (v0.3) */ const start = prev; expect(r.until(() => { if (r.g.time.frame % 30 === 0 && v.left !== undefined) { if (v.left > prev + 25 && !v.via && !via0) up++; via0 = !!v.via; prev = v.left; } return !r.modes.goal; }, 90)).toBe(true); console.log(`RA14 ${start.toFixed(0)} m away, went up ${up} times on the way`); expect(up).toBeLessThan(6);
}, SLOW);

test('RA11 the offer to race a rival stands for three seconds after they pull away, and a press always gets an answer', async () => {
  const r = await rig(9); r.start('roam', 'free'); pedals(r, {}); r.g.traffic.density = 0; expect(r.until(() => r.rivals.list.length > 0, 15)).toBe(true); const q = r.rivals.list[0].vehicle, put = (d: number) => r.g.vehicles.place(P(r), { x: q.pos.x - q.fwd.x * d, y: q.pos.y + 0.2, z: q.pos.z - q.fwd.z * d }, headingOf(q.fwd.x, q.fwd.z), 10, true);
  for (const o of r.rivals.list) if (o.vehicle !== q) o.vehicle.wrecked = true; expect(r.until(() => { put(20); return r.modes.offer?.kind === 'duel'; }, 4)).toBe(true); put(95); let t = 0; r.until(() => { t += 1 / 60; return !r.modes.offer; }, 8); expect(t).toBeGreaterThan(3); expect(t).toBeLessThan(6);
  (r.modes.challenge as any).quiet.clear(); (r.modes.challenge as any).rest = 0; expect(r.until(() => { put(20); return r.modes.offer?.kind === 'duel'; }, 4)).toBe(true); put(95); r.secs(1); expect(r.modes.offer?.kind).toBe('duel'); r.input.press('flash'); r.frame(4); expect(r.calls.at(-1)).toMatch(/CHALLENGE!|YOU ARE ON/); expect(r.modes.challenge.state !== 'none' || r.modes.view.mode === 'race').toBe(true);
}, SLOW);

test('RA12 a wreck in free roam: back in the same street, facing the same way', async () => {
  const r = await rig(3), away: number[] = [], turn: number[] = []; quiet(r); r.g.tasks.enabled = false; r.bot('racer'); r.g.traffic.density = 0; r.secs(6); for (let i = 0; i < 8; i++) { r.until(() => P(r).speed > 18 && P(r).grounded === 4 && !P(r).drifting, 20); r.secs(0.35); const h = headingOf(P(r).vel.x, P(r).vel.z); /* it goes back a good second, also round a corner */ r.secs(1.25); if (P(r).wrecked) continue; const at = { ...P(r).pos }; r.g.vehicles.wreck(P(r), 0, 'wall', 2); expect(r.until(() => !P(r).wrecked, 6)).toBe(true); away.push(far(at, P(r).pos)); turn.push(Math.abs(wrapPi(look(r) - h)) * 57.3); r.secs(4); }
  console.log(`RA12 metres from the wreck ${away.map((x) => x.toFixed(0)).join(' ')}, degrees turned ${turn.map((x) => x.toFixed(0)).join(' ')}`); expect(away.length).toBeGreaterThan(4); expect(Math.max(...away)).toBeLessThan(115); /* back to before a jump, when it was in the air */ expect(away.filter((x) => x < 75).length).toBeGreaterThanOrEqual(away.length - 1); expect(turn.filter((x) => x < 50).length).toBeGreaterThanOrEqual(turn.length - 1);
}, SLOW);

test('RA7 RA13 back from a race the city is as you left it; from the menu it is a new night', async () => {
  const r = await rig(7), S = r.g.score as any, W = r.g.props as any, sky = r.g.sky as any; quiet(r); { const s = r.g.world.spawn('start'); r.g.vehicles.place(P(r), s.pos, s.heading, 0, true); } r.secs(1); r.g.props.smashInRadius({ ...P(r).pos }, 60, 1, 5); r.secs(1.2); const n = W.broken.length; expect(n).toBeGreaterThan(3); sky.w.hour = 1.75; r.secs(0.6); S.action('smash', 'X', 4000); S.bank(); const had = S.total, at = { ...P(r).pos };
  r.start('race', 'race-glass'); expect(W.broken.length).toBeLessThan(n); r.secs(1); expect(r.modes.roamWaiting).toBe(true); r.modes.driveOn(); r.frame(2); expect(W.broken.length).toBeGreaterThanOrEqual(n); expect(S.total).toBeGreaterThanOrEqual(had); expect(far(at, P(r).pos)).toBeLessThan(15); expect(sky.w.hour).toBeCloseTo(1.75, 1);
  r.menu(); r.secs(0.4); r.start('roam', 'free'); r.frame(2); expect(S.total).toBe(0); expect(W.broken.length).toBe(0); expect(r.modes.goal).toBeNull();
}, SLOW);
