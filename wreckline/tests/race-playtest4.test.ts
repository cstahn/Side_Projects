/** Playtest round 4: the sign that always tells the truth, wide checkpoints, who hit me, pay by place. One check each, so that it stays fixed. */
import { expect, test } from 'vitest';
import type { Car } from '../src/vehicle/sim';
import { headingOf, wrapPi } from '../src/core/math';
import { Cost } from '../src/modes/cost';
import { headline } from '../src/modes/voice';
import { rig, type Rig } from './modes-kit';

const SLOW = 280000, P = (r: Rig) => r.g.vehicles.player as Car, race = (r: Rig) => r.modes.raceRules, off = { steer: 0, throttle: 0, brake: 0, drift: false, boost: false, pitch: 0 }, far = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);
const pedals = (r: Rig, o: Partial<typeof off>) => r.drive(() => { r.input.override = { ...off, ...o }; }), go = (r: Rig, id = 'race-glass') => { r.start('race', id); expect(r.until(() => r.modes.view.phase === 'play', 12)).toBe(true); };
const push = (r: Rig, x: number, y: number, z: number, h: number, v: number) => { const b = P(r).body; b.setTranslation({ x, y, z }, true); b.setRotation({ x: 0, y: Math.sin(h / 2), z: 0, w: Math.cos(h / 2) }, true); b.setLinvel({ x: -Math.sin(h) * v, y: 0, z: -Math.cos(h) * v }, true); b.setAngvel({ x: 0, y: 0, z: 0 }, true); };

test('C1 the sign: metres to the turn-in point count down every frame, 0 in the corner, then the next corner; never empty before the last one', async () => {
  const r = await rig(4), v = r.modes.view; r.bot('racer'); go(r); const R = race(r); let last = -1, plans = -1, stuck = 0, worst = 0, up = 0, none = 0, n = 0, second = 0, ang = 0;
  r.until(() => { const t = v.turn, p = P(r); n++; if (!t) { if (R.me.e.count < R.open!.need - 1 && !p.wrecked && !R.way!.at!.off) none++; last = -1; stuck = 0; return v.phase !== 'play'; } expect(t.dist).toBeGreaterThanOrEqual(0); expect(Math.abs(t.angle)).toBeGreaterThan(0.14); /* long bends are told as well now, from 17 degrees on */ if (v.turn2) { second++; expect(v.turn2.dist).toBeGreaterThanOrEqual(t.dist); }
    if (last > 0 && plans === R.way!.plans && Math.abs(t.angle - ang) < 0.3) { if (t.dist > last + 0.5 && t.dist < last + 5) up++; if (t.dist === last && p.speed > 8) stuck++; else { worst = Math.max(worst, stuck); stuck = 0; } } last = t.dist; ang = t.angle; plans = R.way!.plans; return v.phase !== 'play'; }, 120);
  console.log(`C1 ${n} frames: no sign in ${none}, the same number for at most ${worst} frames, rising ${up}; the corner after it known in ${second}`); expect(none / n).toBeLessThan(0.04); expect(worst).toBeLessThan(6); expect(up).toBeLessThan(n * 0.02); expect(second).toBeGreaterThan(n * 0.3);
}, SLOW);

test('C1 driven past a corner: within half a second the sign shows the new way, and the number is the real one', async () => {
  const out: string[] = []; for (const seed of [4, 5, 6]) { const r = await rig(seed), v = r.modes.view; r.bot('racer', seed); go(r); r.g.traffic.density = 0; const R = race(r); let done = 0;
    for (let k = 0; k < 4 && v.phase === 'play'; k++) { r.bot('racer', seed); if (!r.until(() => !!v.turn && v.turn.dist < 14 && v.turn.dist > 6 && Math.abs(v.turn.angle) > 1.2 && P(r).speed > 14 && !P(r).wrecked, 25)) break; const B = (R as any).bends, S = R.way!.strip!, x = B.a.x, z = B.a.z, h = S.heading(Math.max(0, B.from - 3)), plans = R.way!.plans, half = S.read(S.half, B.to); // hands off, straight on over the crossing
      r.drive(() => { const p = P(r); r.input.override = { ...off, throttle: 0.6, steer: Math.max(-1, Math.min(1, -wrapPi(h - headingOf(p.fwd.x, p.fwd.z)) * 2)) }; }); const over = () => -(P(r).pos.x - x) * Math.sin(h) - (P(r).pos.z - z) * Math.cos(h) - half; if (!r.until(() => over() > 0 || P(r).wrecked, 6) || P(r).wrecked) { r.secs(3); continue; } let t = 0; r.until(() => { t += 1 / 60; return R.way!.plans !== plans; }, 3); r.frame(1); expect(t, `${seed} ${k}`).toBeLessThan(0.52); done++;
      const c = R.open!.cps[R.me.e.next]; expect(Math.abs(v.left! - far(c, P(r).pos))).toBeLessThan(2); /* round 6: how far it is, not how far some way round is */ if (v.turn) expect(v.turn.dist === 0 && Math.abs(v.turn.angle) > 0.4 && B.past(R.way!.strip!, R.way!.at!.s, P(r))).toBe(false); out.push(t.toFixed(2)); r.secs(2); } expect(done).toBeGreaterThan(0); }
  console.log(`C1 a new way after ${out.join(', ')} s`); expect(out.length).toBeGreaterThan(5);
}, SLOW);

test('C2 wide checkpoints: past the middle by 28 m counts, cutting the corner counts, one street further does not', async () => {
  const r = await rig(5); pedals(r, {}); go(r); const O = race(r).open!, c = O.cps[0], n = O.nav.nodes[c.node]; expect(c.node).toBeGreaterThanOrEqual(0); expect(n.out.length).toBeGreaterThan(2);
  const drive = (id: number, pts: [number, number][]): boolean => { const e = O.enter(id, { x: pts[0][0], y: c.y, z: pts[0][1] }), was = e.count; for (let i = 1; i < pts.length; i++) { const [ax, az] = pts[i - 1], [bx, bz] = pts[i], l = Math.hypot(bx - ax, bz - az); for (let s = 0; s <= l; s += 0.6) O.follow(e, { x: ax + ((bx - ax) * s) / l, y: c.y, z: az + ((bz - az) * s) / l }); } O.entries.delete(id); return e.count > was; };
  const E = O.nav.edges, dir = (k: number) => { const q = O.nav.pointAt(E[k], 30, { x: 0, y: 0, z: 0 }), l = far(q, n); return { x: (q.x - n.x) / l, z: (q.z - n.z) / l }; }, next = O.cps[1], onward = n.out.slice().sort((a, b) => O.nav.distance(next.field, next.goal, O.nav.pointAt(E[a], 40, { x: 0, y: 0, z: 0 })) - O.nav.distance(next.field, next.goal, O.nav.pointAt(E[b], 40, { x: 0, y: 0, z: 0 })))[0], u = dir(onward), S = O.def.start, d = far(S, c), a = { x: (S.x - c.x) / d, z: (S.z - c.z) / d };
  const side = { x: -a.z, z: a.x }; expect(drive(901, [[c.x + a.x * 90 + side.x * 28, c.z + a.z * 90 + side.z * 28], [c.x - a.x * 60 + side.x * 28, c.z - a.z * 60 + side.z * 28]])).toBe(true); expect(drive(902, [[c.x + a.x * 90 + side.x * 80, c.z + a.z * 90 + side.z * 80], [c.x - a.x * 60 + side.x * 80, c.z - a.z * 60 + side.z * 80]])).toBe(false);
  // from the street it comes from diagonally into the right one, never nearer than 35 m or so
  const cut = drive(903, [[c.x + a.x * 100, c.z + a.z * 100], [c.x + a.x * 58, c.z + a.z * 58], [c.x + u.x * 58, c.z + u.z * 58], [c.x + u.x * 90, c.z + u.z * 90]]); expect(cut).toBe(true); expect(drive(904, [[c.x + a.x * 100, c.z + a.z * 100], [c.x + a.x * 50, c.z + a.z * 50], [c.x + a.x * 100, c.z + a.z * 100]])).toBe(false); // came near and turned round
}, SLOW);

test('C2 one that is really missed: no MISSED, no orders that fight each other: how far it is, and TURN ROUND once it lies behind', async () => {
  const r = await rig(4), v = r.modes.view; pedals(r, {}); go(r); r.g.traffic.density = 0; const R = race(r), c = R.open!.cps[R.me.e.next], S = R.way!.strip!, h = S.heading(Math.max(0, R.way!.marks[0].s - 60)); // along a line 60 m beside it, out of reach, and on
  const sx = Math.cos(h), sz = -Math.sin(h); (R.open as any).through = () => false; try { push(r, c.x + Math.sin(h) * 40, c.y + 0.4, c.z + Math.cos(h) * 40, h, 26); let t = 0, seen = -1; r.drive(() => { r.input.override = { ...off, throttle: 0.5 }; const e = R.me.e; e.near[e.next] = Math.min(e.near[e.next], far(c, P(r).pos)); }); r.until(() => { const d = -(P(r).pos.x - c.x) * Math.sin(h) - (P(r).pos.z - c.z) * Math.cos(h); if (d > 0) t += 1 / 60; expect(v.missed ?? null).toBeNull(); if (v.compass) expect(v.turn ?? null).toBeNull(); if (v.around && seen < 0) seen = t; return t > 3 || P(r).wrecked; }, 8);
    console.log(`C2 TURN ROUND after ${seen.toFixed(2)} s, ${v.left?.toFixed(0)} m away`); expect(Math.abs(v.left! - far(c, P(r).pos))).toBeLessThan(2); expect(sx * sx + sz * sz).toBeCloseTo(1); } finally { delete (R.open as any).through; }
}, SLOW);

test('C3 in a race the pot banks itself in full, on the clock and at the finish; a wreck still costs the multiplier', async () => {
  const r = await rig(4), S = r.g.score as any, B: any[] = []; r.g.events.on('chainBank', (e) => B.push({ ...e })); pedals(r, {}); go(r); r.g.traffic.density = 0; B.length = 0; S.action('smash', 'A', 1000); S.action('drift', 'B', 1000); const m = S.chain.mult, had = S.total; expect(r.until(() => !S.chain.active, 12)).toBe(true); expect(B[0]).toMatchObject({ auto: false }); expect(S.total - had).toBe(Math.round(B[0].pot * B[0].mult)); expect(m).toBeGreaterThan(1); expect(S.run.fumbles).toBe(0);
  S.action('smash', 'A', 1000); S.action('drift', 'B', 1000); r.modes.flag(); expect(B.at(-1)).toMatchObject({ auto: false, total: Math.round(B.at(-1).pot * B.at(-1).mult) }); expect(S.chain.active).toBe(false);
  go(r); S.action('smash', 'A', 1000); S.action('drift', 'B', 1000); const pot = S.chain.pot, was = S.total; r.g.vehicles.wreck(P(r), 0, 'wall', 2); r.until(() => !P(r).wrecked, 6); r.secs(0.2); expect(S.total - was).toBeLessThanOrEqual(Math.round(pot * 1.05) + 200); expect(S.total - was).toBeGreaterThan(0);
}, SLOW);

test('C5 what cost you: the biggest loss, with a number, short enough', async () => {
  const c = new Cost(), run = (s: number, v: number, w = false) => { for (let i = 0; i < s * 60; i++) c.step(v, w, 1 / 60); }; run(8, 40); expect(c.tip(true)).toBeUndefined(); expect(c.tip(false)!.length).toBeLessThanOrEqual(60);
  for (let i = 0; i < 8; i++) { c.blame('wall'); c.blame('wreck'); run(2, 2, true); c.blame('reset'); run(1.5, 18); run(3, 40); } expect(c.n).toMatchObject({ wreck: 8, wall: 0, reset: 0 }); const t = c.tip(false)!; expect(t).toMatch(/^8 wrecks: about \d+ seconds$/); expect(+/(\d+) seconds/.exec(t)![1])/* 2 s standing, 1.5 s at half speed */.toBeGreaterThan(16);
  c.clear(); run(5, 40); c.longer(300); c.longer(280); c.longer(20); c.longer(90); expect(c.tip(false)).toMatch(/^3 missed turns: about 1\d seconds$/); c.clear(); c.blame('wreck'); run(3, 0, true); run(1, 40); expect(c.tip(false)).toBe('1 wreck: about 3 seconds');
  const r = await rig(11), v = r.modes.view; r.bot('wrecker', 11); go(r); r.until(() => v.phase === 'results', 240); const res = r.modes.result!; console.log(`C5 "${res.tip}", ${res.time?.toFixed(1)} s, headline ${res.headline}`); expect((res.tip ?? '').length).toBeLessThanOrEqual(60); expect(res.place > 1 ? !!res.tip : true).toBe(true);
}, SLOW);

test('A1 a better time is told as one', async () => {
  const r = await rig(4), v = r.modes.view; r.bot('racer', 4); go(r); r.until(() => v.phase === 'results', 240); const a = r.modes.result!; expect(a.time).toBeGreaterThan(20); expect(a.bestTime).toBeUndefined(); expect(a.records.join()).not.toMatch(/best score/i); expect(r.g.save.d.events['race-glass'].time).toBeCloseTo(a.time!, 5); r.g.save.d.events['race-glass'].time = a.time! + 4; r.bot('racer', 4); go(r); r.until(() => v.phase === 'results', 240); const b = r.modes.result!; expect(b.bestTime).toBeCloseTo(a.time! + 4, 5); expect(b.newBest).toBe(b.time! < b.bestTime!);
}, SLOW);

test('A2 3, 2, 1, GO: every number is there long enough, the hint only in the first runs; the rev button is no brake until it was let go (Automatic driving; by hand GAS revs, see hands-on.test.ts)', async () => {
  const r = await rig(4), v = r.modes.view, d = r.input.drive; r.g.settings.v.autoDrive = true; for (const real of [1 / 60, 1 / 30]) { r.start('race', 'race-glass'); r.drive(() => { Object.assign(d, off, { throttle: 1 }); }); const T: Record<number, number> = {}; let held = true; const poll = () => { Object.assign(d, off, { throttle: 1, drift: held }); }; r.drive(null);
    let n = 0; while (v.phase !== 'play' && n++ < 900) { if (v.phase === 'countdown') { const k = Math.ceil(v.countdown); T[k] = (T[k] ?? 0) + real; expect(v.startHint).toBe('HOLD DRIFT, LET GO ON GO'); } poll(); r.frame(1, real); } expect(Object.keys(T).map(Number).filter((k) => k > 0).sort()).toEqual([1, 2, 3]); for (const k of [1, 2, 3]) expect(T[k]).toBeGreaterThan(0.6); expect(v.startHint).toBeUndefined(); expect(v.countdown).toBe(0);
    let braked = 0, slow = 99; for (let i = 0; i < 1.5 / real; i++) { poll(); r.frame(1, real); if (P(r).input.drift) braked++; slow = Math.min(slow, P(r).speed); } expect(braked).toBe(0); expect(slow).toBeGreaterThan(3); held = false; poll(); r.frame(2, real); held = true; let on = 0; for (let i = 0; i < 6; i++) { poll(); r.frame(1, real); if (P(r).input.drift || P(r).input.throttle === 0 /* wheel straight: it takes the gas away, no more (Leo: from 95 to 42 mph) */) on++; } expect(on).toBeGreaterThan(3); }
  r.g.save.d.stats.runs = 40; r.start('race', 'race-glass'); r.until(() => v.phase === 'countdown', 6); r.frame(3); expect(v.startHint).toBeUndefined();
}, SLOW);

test('Midnight Rush: nearly three times the points do not read the same', () => {
  const say = (share: number) => { const S = new Set<string>(); for (let i = 0; i < 80; i++) S.add(headline({ mode: 'roam', place: 0, stars: 0, share })); return S; }, a = say(54000 / 350000), b = say(154962 / 350000); for (const x of a) expect(b.has(x)).toBe(false); expect(a.size).toBeGreaterThan(2); expect(headline({ mode: 'roam', place: 0, stars: 3, share: 2 })).toBeTruthy();
});
