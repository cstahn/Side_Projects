/** Playtest round 5: off the road one point and no orders, orders in good time, steady places, jobs that can be taken, a start that rewards holding on, gentle first races. */
import { expect, test } from 'vitest';
import type { Car } from '../src/vehicle/sim';
import { headingOf, wrapPi } from '../src/core/math';
import { firstBend } from '../src/modes/lead';
import { Burnout } from '../src/modes/nitro';
import { navOf, type Nav, type Route, type Spot } from '../src/rivals/nav';
import { timely } from '../src/rivals/open';
import { tasteOf } from '../src/rivals/taste';
import { DRIVERS } from '../src/rivals/drivers';
import { rig, type Rig } from './modes-kit';

const SLOW = 280000, P = (r: Rig) => r.g.vehicles.player as Car, race = (r: Rig) => r.modes.raceRules, off = { steer: 0, throttle: 0, brake: 0, drift: false, boost: false, pitch: 0 }, far = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);
const pedals = (r: Rig, o: Partial<typeof off>) => { const full = { ...off, ...o }; r.drive(() => { r.input.override = full; }); return full; }, look = (r: Rig) => headingOf(P(r).fwd.x, P(r).fwd.z), go = (r: Rig, id = 'race-glass') => { r.start('race', id); expect(r.until(() => r.modes.view.phase === 'play', 12)).toBe(true); };
const quiet = (r: Rig) => { r.start('roam', 'free'); pedals(r, {}); (r.rivals as any).visitors = 0; r.g.rivals.clear(); r.g.traffic.density = 0; r.g.tasks.enabled = false; };
/** A place well away from every road, downtown. */
const yard = (r: Rig, nav: Nav) => { for (let x = 30; x < 120; x += 6) for (let z = -90; z < 90; z += 6) { const s = nav.snap({ x, y: 0, z }, undefined, 60); if (s && s.dist > nav.edges[s.edge].half + 12) return { x, z }; } throw new Error('no yard'); };

test('F1 off the road: the way back at once, one point, no orders, and the metres are the straight line to it', async () => {
  for (const mode of ['race', 'roam'] as const) {
    const r = await rig(4), v = r.modes.view; if (mode === 'race') { pedals(r, {}); go(r); r.g.traffic.density = 0; } else { quiet(r); r.modes.setGoal({ kind: 'place', id: 'g', name: 'G', pos: { x: -300, y: 0, z: 330 } }); } r.secs(0.4);
    const nav = navOf(r.g.world as never)!, y = yard(r, nav); r.g.vehicles.place(P(r), { x: y.x, y: r.g.world.groundY(y.x, y.z) + 0.3, z: y.z }, 0.4, 0, true); let t = 0; expect(r.until(() => { t += 1 / 60; return mode === 'race' ? !!v.lost : (r.modes.roam as any).lead.wild; }, 2), mode).toBe(true); expect(t).toBeLessThan(0.7); r.secs(0.3);
    const a = { ...v.aim! }; let moved = 0, orders = 0, jump = 0, was = v.left!; r.until(() => { if (v.turn) orders++; moved = Math.max(moved, far(a, v.aim!)); jump = Math.max(jump, Math.abs(v.left! - was)); was = v.left!; return false; }, 3); expect(orders, mode).toBe(0); expect(moved, mode).toBeLessThan(1); expect(jump, mode).toBeLessThan(3); expect(Math.abs(v.left! - far(P(r).pos, v.aim!)), mode).toBeLessThan(6); r.menu(); r.secs(0.2);
  }
}, SLOW);

test('F2 an order comes in good time, and TURN ROUND only when the way ahead is over 500 m longer', async () => {
  const r = await rig(5), nav = navOf(r.g.world as never)!, guide = tasteOf('guide', 1), E = nav.edges, first = (q: Route) => { let d = E[q.edges[0]].len - q.s0; for (let i = 1; i < q.edges.length; i++) { if (Math.abs(wrapPi(E[q.edges[i]].h0 - E[q.edges[i - 1]].h1)) > 0.61) return d - 16; d += E[q.edges[i]].len; } return Infinity; }; let late = 0, n = 0, back = 0;
  for (let k = 0; k < 160; k++) { const e = r.g.rng.pick(E.filter((q) => !q.cut && !q.split && q.len > 60)), s: Spot = { edge: e.id, s: r.g.rng.range(5, e.len - 5), side: 0, dist: 0 }, to = r.g.rng.pick(E.filter((q) => !q.cut && q.len > 60)), goal = nav.goal(nav.pointAt(to, to.len / 2, { x: 0, y: 0, z: 0 }), 12), speed = 40, q = timely(nav, s, goal, guide, speed); if (!q || q.len < 200) continue; n++;
    if (q.edges[0] !== e.id) { back++; const on = nav.onward(e.id, s.s, 150), a = nav.find({ edge: on.edges[on.edges.length - 1], s: on.s1, side: 0, dist: 0 }, goal, guide, Infinity); if (a && !a.edges.some((x) => E[x].cut)) expect(on.len + a.len).toBeGreaterThan(q.len + 400); } else if (first(q) < 135 && first(nav.onward(e.id, s.s, 140)) === Infinity) late++; /* where the street itself ends there is no other way */ }
  console.log(`F2 ${n} ways at 40 m/s: ${late} with a first corner nearer than 135 m, ${back} begin by turning round`); expect(n).toBeGreaterThan(90); expect(late / n).toBeLessThan(0.1); expect(back / n).toBeLessThan(0.2);
}, SLOW);

test('F3 the arrow never points behind the car without TURN ROUND', async () => {
  const r = await rig(7), v = r.modes.view; await r.thumb(); r.input.override = null; r.drive(() => { const p = P(r), I = r.input.drive; Object.assign(I, off, { throttle: 1 }); const t = v.turn; if (t && t.dist < p.speed * 0.7 + 16) I.steer = -Math.sign(t.angle); }); go(r); let bad = 0, n = 0;
  r.until(() => { const p = P(r); if (v.aim && !p.wrecked && p.speed > 4) { n++; if (!v.around && Math.abs(wrapPi(headingOf(v.aim.x - p.pos.x, v.aim.z - p.pos.z) - look(r))) > 2.2) bad++; } return v.phase !== 'play'; }, 50); console.log(`F3 ${bad} of ${n} pictures`); expect(bad / n).toBeLessThan(0.01);
}, SLOW);

test('F4 any order: five places and the finish, places visited are told, and nobody changes place for nothing', async () => {
  const r = await rig(6), v = r.modes.view; r.bot('racer', 6); go(r, 'race-post'); const R = race(r); expect(R.open!.cps.length).toBe(6); expect(v.race!.total).toBe(6); let flips = 0, order = '', old = '', since = 9, news = 0, was = '';
  r.until(() => { const S = v.standings; for (const s of S) { const q = R.racers.find((x) => x.id === s.id)!; expect(Math.abs(s.visited! - q.e.count)).toBeLessThanOrEqual(1); /* the board is a tenth of a second old */ } for (let i = 1; i < S.length; i++) if (!R.racers.find((q) => q.id === S[i].id)!.done) expect(S[i - 1].visited!).toBeGreaterThanOrEqual(S[i].visited!); const o = S.map((s) => s.id + ':' + s.visited).join(); since += 1 / 60; if (o !== order) { if (o === old && since < 1) flips++; /* there and back */ old = order; order = o; since = 0; } const T = v.newTarget ? v.newTarget.name : ''; if (T && T !== was) news++; was = T; return v.phase !== 'play'; }, 90); expect(flips).toBeLessThanOrEqual(2); expect(news).toBeLessThanOrEqual(3); /* round 6: the sign keeps its place */
}, SLOW);

test('F5 whoever taps TAKE JOB gets a job, also in the last tenth of a second and half a second later', async () => {
  const r = await rig(5), T = r.g.tasks as any; for (const left of [6, 0.1, 0]) { quiet(r); r.g.tasks.enabled = true; r.drive(null); r.bot('casual', 5); expect(r.until(() => { if (!T.proposal) { T.wait = Math.min(T.wait, 0.1); T.overdue = 99; } return r.modes.offer?.kind === 'job'; }, 40)).toBe(true); T.gap = () => 60; const said = r.calls.length; if (left) r.until(() => (r.modes.offer?.kind === 'job' ? r.modes.offer.left! : 0) <= left, 9); else { r.until(() => r.modes.offer?.kind !== 'job', 10); r.secs(0.4); } r.input.press('confirm'); expect(r.until(() => !!r.g.tasks.current, 5), `${left} s left`).toBe(true); expect(r.calls.slice(said).some((c) => /TOO LATE/i.test(c))).toBe(false); delete T.gap; r.g.tasks.cancel(); r.menu(); r.secs(0.2); }
}, SLOW);

test('F6 RESET after a missed corner: close to it, facing along the way, and the sign goes on from there', async () => {
  const r = await rig(4), v = r.modes.view; pedals(r, { throttle: 0.7 }); go(r); r.g.traffic.density = 0; r.g.rivals.clear(); expect(r.until(() => !!v.turn && v.turn.dist < 30, 20)).toBe(true); const x = { x: v.turn!.x!, z: v.turn!.z! }; r.secs(2.2); expect(far(P(r).pos, x)).toBeGreaterThan(20); r.input.press('reset'); r.frame(3); const d = far(P(r).pos, x), R = race(r), S = R.way!.strip!; console.log(`F6 ${d.toFixed(0)} m from the crossing`); expect(d).toBeLessThan(60); expect(Math.abs(wrapPi(S.heading(R.way!.at!.s) - look(r)))).toBeLessThan(0.4); expect(P(r).speed).toBeGreaterThan(17); r.secs(0.6); expect(v.around).toBeFalsy(); expect(v.compass).toBeFalsy();
}, SLOW);

test('F7 the second race of a new player is by day and somewhere else', async () => {
  const r = await rig(3), M = r.modes, d = r.g.save.d; r.start('race', 'race-glass'); r.frame(2); d.level = 2; d.events['race-glass'] = { place: 3, stars: 2 } as never; const got = M.races.find((q) => q.id === M.nextRace)!; console.log(`F7 ${got.name}, ${got.district}, ${got.hour} h`); expect(got.id).not.toBe('race-glass'); expect(got.district).not.toBe('glasshouse'); expect(got.hour).toBeGreaterThan(6); expect(got.hour).toBeLessThan(20);
}, SLOW);

test('F8 the start: holding from the first light is green exactly at GO, letting go early is told, a late thumb is only good', () => {
  const dt = 1 / 60, run = (from: number, to: number) => { const b = new Burnout(); let left = 3; for (; left > 0; left -= dt) b.spin(dt, left <= from && left > to, left, 3); return { b, s: b.go(false) }; }; expect(run(3, 0).s).toBe('perfect'); expect(run(3, 0).b.early).toBe(false); expect(run(3, 0.8).b.early).toBe(true); expect(run(3, 0.8).s).not.toBe('perfect'); expect(run(0.5, 0).s).not.toBe('perfect');
});

test('F9 in the rush every job adds points on the way', async () => {
  const r = await rig(5), T = r.g.tasks as any; r.bot('casual', 5); r.start('roam', 'rush'); const seen = new Set<string>(); for (let k = 0; k < 14; k++) { r.until(() => { if (!r.g.tasks.current) { T.wait = 0; T.overdue = 99; } return !!r.g.tasks.current; }, 15); const j = T.debug.job; if (j) seen.add(j.kind ?? j.id); r.g.tasks.cancel(); } console.log('F9 ' + [...seen].join(', ')); expect(seen.size).toBeGreaterThan(1); for (const k of seen) expect(['showtime', 'domino', 'lightsout', 'bowling', 'runaway']).toContain(k);
}, SLOW);

test('F10 nobody says the same line twice in a race, and everybody has enough of them', async () => {
  for (const d of Object.values(DRIVERS)) expect(Object.values(d.says).flat().length, d.name).toBeGreaterThan(20);
  const r = await rig(8); r.bot('racer', 8); go(r); const said: string[] = []; let t = 0; r.until(() => { for (const f of r.rivals.feed) if (f.t > t) said.push(f.key + f.text); t = Math.max(t, ...r.rivals.feed.map((f) => f.t)); return r.modes.view.phase !== 'play'; }, 90); expect(said.length).toBeGreaterThan(3); expect(new Set(said).size).toBe(said.length);
}, SLOW);

test('F11 the first three levels stay on streets, and both halves of a divided road are one way', async () => {
  const r = await rig(4); for (const e of r.modes.races) { if (e.level > 3) continue; r.start('race', e.id); r.frame(2); const O = race(r).open!, nav = race(r).nav!; expect(['candy-needlework', 'lost-property'], 'moved up a level or two').not.toContain(e.id); for (const c of O.cps) expect(c.goal.spots.some((s) => !nav.edges[s.edge].cut), `${e.id} ${c.name}`).toBe(true); r.menu(); }
  pedals(r, {}); go(r, 'wreckline-lap'); r.g.traffic.density = 0; r.g.rivals.clear(); const R = race(r), v = r.modes.view, S = R.way!.strip!; const x = { x: 0, y: 0, z: 0 }; let there = false; for (let s = R.way!.at!.s + 60; s < S.len - 200 && !there; s += 20) for (const side of [-12.3, 12.3]) { const h = S.heading(s); S.place(s, side, x); const q = R.nav!.snap(x, undefined, 6); if (!q || !R.nav!.edges[q.edge].split || Math.cos(R.nav!.headingAt(R.nav!.edges[q.edge], q.s) - h) > -0.8) continue; there = true; r.g.vehicles.place(P(r), { x: x.x, y: x.y + 0.4, z: x.z }, h, 30, true); let round = 0; r.until(() => { if (v.around || (v.turn && Math.abs(v.turn.angle) > 2.6)) round++; return false; }, 2.5); expect(round).toBe(0); } expect(there).toBe(true);
}, SLOW);

test('F12 in the first races the field stays together: far ahead they wait, and the first three try harder when the player leads', async () => {
  const r = await rig(3), v = r.modes.view, L = r.rivals as any; pedals(r, {}); go(r); expect(L.early).toBe(true); let ease = 0; r.until(() => { for (const q of r.rivals.list) ease = Math.max(ease, q.pilot.ease); return v.timeUsed > 14; }, 16); expect(ease).toBeGreaterThan(0.18); expect(ease).toBeLessThanOrEqual(0.241);
  const R = race(r), lead = R.me.e; r.until(() => { lead.total = 1500; for (const q of R.racers) if (!q.you) q.e.total = Math.min(q.e.total, 1200); L.wait(R.open); return Math.max(...r.rivals.list.map((q: any) => q.zeal)) > 0.5; }, 4); expect(r.rivals.list.filter((q: any) => q.zeal > 0.3).length).toBeLessThanOrEqual(3); r.menu(); r.start('race', 'race-tow'); r.frame(2); expect(L.early).toBe(false);
}, SLOW);

test('F13 a corner that has to be driven at less than 60 % of the speed is on the sign, at walking pace the same bend is not', async () => {
  const { Bends } = await import('../src/modes/lead'), { Strip } = await import('../src/rivals/course'); const pts = []; for (let z = 200; z > 0; z -= 10) pts.push({ x: 0, y: 0, z, half: 8 }); for (let a = 0; a <= 0.42; a += 0.06) pts.push({ x: 26 - 26 * Math.cos(a), y: 0, z: -26 * Math.sin(a), half: 8 }); const e = pts[pts.length - 1], q = pts[pts.length - 2], l = Math.hypot(e.x - q.x, e.z - q.z); for (let k = 1; k < 20; k++) pts.push({ x: e.x + ((e.x - q.x) / l) * 10 * k, y: 0, z: e.z + ((e.z - q.z) / l) * 10 * k, half: 8 });
  const S = new Strip(pts, false, null, 0, -20), seen = (speed: number) => { const B = new Bends(); B.look(S, 20, Infinity, speed); return B.from; }; expect(firstBend(S)).toBe(Infinity); expect(seen(60)).toBeGreaterThan(100); expect(seen(20)).toBe(-1);
});
