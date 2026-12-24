/** What the first players stumbled over (docs/PLAYTEST-ROUND-1-v0.1.md, R1 to R20), one check each, so that it stays fixed. */
import { expect, test } from 'vitest';
import { alongLine } from '../src/modes/streets';
import { mercyFor } from '../src/modes/events';
import { rig, type Rig } from './modes-kit';

const SLOW = 280000, P = (r: Rig) => r.g.vehicles.player, race = (r: Rig) => r.modes.raceRules, off = { steer: 0, throttle: 0, brake: 0, drift: false, boost: false, pitch: 0 };
const pedals = (r: Rig, o: Partial<typeof off>) => r.drive(() => { r.input.override = { ...off, ...o }; });
const go = (r: Rig, id = 'race-glass') => { r.start('race', id); expect(r.until(() => r.modes.view.phase === 'play', 12)).toBe(true); };
/** How well the car faces the way it has to go: 1 = straight along it, -1 = the wrong way. */
function facing(r: Rig): number { const R = race(r), nav = R.nav!, p = P(r), c = R.open!.cps[R.me.e.next], s = nav.snap(p.pos, Math.atan2(-p.fwd.x, -p.fwd.z), 40)!, a = nav.find(s, c.goal, {}, 0)!, h = nav.headingAt(nav.edges[a.edges[0]], a.s0); return -Math.sin(h) * p.fwd.x - Math.cos(h) * p.fwd.z; }

test('R1 wrong way: said when the checkpoint is behind you and gets further, taken back after turning, never said to somebody on the way', async () => {
  const r = await rig(4), v = r.modes.view; pedals(r, { throttle: 0.7 }); go(r); const R = race(r), nav = R.nav!, c = R.open!.cps[R.me.e.next], w = nav.find(nav.snap(P(r).pos, 0, 40)!, c.goal, {}, 0)!, e = nav.edges[w.edges[0]], p = nav.pointAt(e, w.s0, { x: 0, y: 0, z: 0 }), h = nav.headingAt(e, w.s0);
  for (const q of r.rivals.list) q.vehicle.body.setLinvel({ x: 0, y: 0, z: 0 }, true); r.g.vehicles.place(P(r), p, h + Math.PI, 18, true); expect(v.race!.wrongWay).toBe(false); expect(r.until(() => !!v.race!.wrongWay, 6)).toBe(true);
  r.g.vehicles.place(P(r), { ...P(r).pos }, h, 18, true); expect(r.until(() => !v.race!.wrongWay, 2)).toBe(true); r.secs(1); expect(v.race!.wrongWay).toBe(false);
  // on the ring there is a barrier in the middle: the other half leads away, and turning at the next crossing does not make it the right way
  pedals(r, { throttle: 0.6 }); go(r, 'wreckline-lap'); const R2 = race(r), N = R2.nav!; R2.me.e.count = R2.me.e.next = 1; const g = R2.open!.cps[1], from = N.edges.find((q) => q.split && q.len > 120 && Math.hypot(q.pts[0].x - g.x, q.pts[0].z - g.z) < Math.hypot(q.pts.at(-1)!.x - g.x, q.pts.at(-1)!.z - g.z) && Math.hypot(q.pts[0].x - g.x, q.pts[0].z - g.z) > 40 && Math.hypot(q.pts[0].x - g.x, q.pts[0].z - g.z) < 260)!; expect(from).toBeTruthy();
  r.g.traffic.density = 0; for (const q of r.rivals.list) q.vehicle.body.setLinvel({ x: 0, y: 0, z: 0 }, true); r.g.vehicles.place(P(r), N.pointAt(from, 20, { x: 0, y: 0, z: 0 }), N.headingAt(from, 20), 18, true); let around = 0; r.until(() => { if (v.around) around++; return false; }, 4); expect(around).toBe(0); /* nobody can turn round there: the sign leads on to the next crossing */
  r.bot('racer'); go(r); let bad = 0, n = 0; r.until(() => { n++; if (v.race!.wrongWay) bad++; return v.phase !== 'play'; }, 45); console.log('R1 a racing driver saw it', ((bad / n) * 100).toFixed(1), '% of the time'); expect(bad / n).toBeLessThan(0.03);
}, SLOW);

test('R2 one missed corner (seven seconds) does not cost the race in the first cups; experts get no presents', async () => {
  const out: string[] = [], places: number[] = []; for (const seed of [3, 8, 14, 21]) {
    const r = await rig(seed), v = r.modes.view, R = race(r); r.bot('racer', seed); go(r); expect((r.rivals as any).mercy).toBe(1); let lost = 0, worst = 0, n = 0;
    r.until(() => { if (R.me.e.count === 1 && lost < 7) { lost += 1 / 60; r.input.override = { ...off, throttle: 0.8 }; } else r.input.override = (r.robot as any).inp; if (n++ % 30 === 0) worst = Math.max(worst, v.standings.find((s) => s.you)!.gap ?? 0); return v.phase !== 'play'; }, 200);
    const me = v.standings.find((s) => s.you)!; places.push(me.place); out.push(`seed ${seed}: P${me.place}, ${v.timeUsed.toFixed(0)} s, worst gap ${worst.toFixed(0)} s, at the flag ${(me.gap ?? 0).toFixed(1)} s behind the winner`); expect(v.phase).toBe('outro'); }
  console.log('R2 ' + out.join('\n   ')); expect(places.filter((p) => p <= 4).length).toBeGreaterThanOrEqual(2); // round 3, R9: help is mild now, so this is a chance and no longer a promise
  const e = (level: number) => ({ level }) as never, old = { events: { a: { place: 3 }, b: { place: 1 }, c: { place: 2 } } }; expect(mercyFor(e(1), old)).toBeGreaterThan(mercyFor(e(10), old)); expect(mercyFor(e(26), old)).toBe(0); expect(mercyFor(e(26), { events: {} })).toBe(0);
}, SLOW);

test('R3 reset puts the car on the way to the next checkpoint, facing it, wherever it was and however it stood', async () => {
  const r = await rig(5); pedals(r, {}); go(r); const R = race(r), nav = R.nav!, rng = r.g.rng; const odd: string[] = []; let worst = 1, sum = 0, n = 0, straight = 0; for (let k = 0; k < 160; k++) {
    R.me.e.next = k % 5; R.me.e.count = k % 5; const e = nav.edges[Math.floor(rng.next() * nav.edges.length)]; if (e.cut || e.len < 50) continue; const q = nav.pointAt(e, e.len * rng.next(), { x: 0, y: 0, z: 0 }); if (Math.hypot(q.x, q.z) > 420) continue; r.g.vehicles.place(P(r), { x: q.x + rng.range(-14, 14), y: q.y + 0.2, z: q.z + rng.range(-14, 14) }, rng.range(-3, 3), 0, true); R.way!.begin(P(r)); /* the arrow must know about the checkpoint set by hand */ r.frame(1); r.input.press('reset'); r.frame(2);
    const S = R.way!.strip!, f = Math.cos(S.heading(R.way!.at!.s) - Math.atan2(-P(r).fwd.x, -P(r).fwd.z)); /* along the way the arrow shows. That one also counts where it goes after the checkpoint, so it is not always the quickest to it */ worst = Math.min(worst, f); if (f < 0.97) odd.push(`${(Math.acos(f) * 57.3).toFixed(0)} deg at ${P(r).pos.x.toFixed(0)},${P(r).pos.z.toFixed(0)}, ${R.way!.at!.s.toFixed(0)} m along a way of ${S.len.toFixed(0)}, bend here ${S.bend[Math.round(R.way!.at!.s / S.step)].toFixed(2)}`); sum += f; n++; const c = R.open!.cps[R.me.e.next]; if ((c.x - P(r).pos.x) * P(r).fwd.x + (c.z - P(r).pos.z) * P(r).fwd.z > 0) straight++; expect(P(r).speed).toBeGreaterThan(9.5); }
  console.log(`R3 ${n} resets: facing the way ${(sum / n).toFixed(2)} on average, worst ${worst.toFixed(2)}, checkpoint in front of the bonnet ${straight}${odd.length ? '\n   not quite straight: ' + odd.join('; ') : ''}`); expect(n).toBeGreaterThan(12); expect(worst).toBeGreaterThan(0.2); expect(sum / n).toBeGreaterThan(0.95); expect(straight / n).toBeGreaterThan(0.65); // round 5: rather half a kilometre round than TURN ROUND
}, SLOW);

test('R4 R20 a scramble ranks by places taken, then by all that is left; changing your mind changes nothing; call-outs wait two seconds and agree with the number', async () => {
  const r = await rig(6), v = r.modes.view; r.bot('racer', 6); go(r, 'candy-lost-property'); const R = race(r), O = R.open!, me = R.me.e; r.secs(3); const left = () => { (O as any).measure(me, P(r).pos); return me.left; }, nx = me.next, was = left(); for (let i = 0; i < O.cps.length - 1; i++) { me.next = i; expect(Math.abs(left() - was)).toBeLessThan(0.5); } me.next = nx; left();
  let jumps = 0, last = v.place, n = 0, wrong = 0; const log: string[] = []; let calls = r.calls.length; const at = [0, 0]; r.until(() => { n++; if (v.place !== last) { if (Math.abs(v.place - last) > 2) { jumps++; log.push(`${v.timeUsed.toFixed(1)}s ${last}>${v.place} [${R.order.map((q) => `${q.you ? 'YOU' : q.name.slice(0, 4)} ${q.e.count}/${q.e.left.toFixed(0)}`).join(' ')}]`); } last = v.place; } const u = v.standings.find((s) => s.you)!; if (u.place !== v.place || v.standings.some((s) => !s.you && r.rivals.list.find((q) => q.id === s.id)?.place !== s.place)) at[1]++; at[0]++; for (; calls < r.calls.length; calls++) if (/FIRST PLACE|IN THE LEAD/.test(r.calls[calls]) && v.place !== 1) wrong++; return v.phase !== 'play'; }, 40);
  console.log('R4 jumps of more than two places', jumps, 'list and number differ', at[1], 'of', at[0], 'wrong call-outs', wrong, '\n   ' + log.join('\n   ')); expect(jumps).toBeLessThanOrEqual(2); expect(wrong).toBe(0); expect(at[1] / at[0]).toBeLessThan(0.02);
}, SLOW);

test('R5 R15 R19 the race clock only counts up; the last call has its own; stars go by the place, none without crossing the line', async () => {
  const r = await rig(4), v = r.modes.view; pedals(r, {}); go(r); const R = race(r); let t = -1; expect(v.race!.finishIn).toBeNull(); r.secs(2); const w = R.racers.find((q) => !q.you)!; w.done = w.e.finished = true; w.e.time = R['t' as never] as number;
  expect(r.until(() => { expect(v.timeUsed).toBeGreaterThanOrEqual(t); t = v.timeUsed; expect(v.timeLeft).toBeNull(); return v.phase !== 'play'; }, 80)).toBe(true); expect(v.race?.finishIn ?? 0).toBeLessThan(0.1); expect(r.until(() => v.phase === 'results', 9)).toBe(true); expect(r.modes.result!.stars).toBe(0);
  for (const [place, stars] of [[1, 3], [3, 2], [5, 1], [6, 1]] as const) { go(r); const Q = race(r), O = Q.open!, c = O.cps.at(-1)!; Q.racers.filter((q) => !q.you).slice(0, place - 1).forEach((q, i) => { q.done = q.e.finished = true; q.e.time = 0.001 * (i + 1); }); Q.me.e.count = O.need - 1; Q.me.e.next = c.i; r.g.score.action('smash', 'X', 900000); r.g.vehicles.place(P(r), { x: c.x, y: c.y, z: c.z }, 0, 5, true); expect(r.until(() => v.phase === 'results', 9)).toBe(true); expect(r.modes.result!.place).toBe(place); expect(r.modes.result!.stars).toBe(stars); }
}, SLOW);

test('R6 the horn never starts another mode; too far away says so', async () => {
  const r = await rig(9), said = () => r.calls.slice(-1)[0] ?? ''; r.start('roam', 'free'); pedals(r, {}); r.g.traffic.density = 0; expect(r.until(() => r.rivals.list.length > 0, 15)).toBe(true); const q = r.rivals.list[0].vehicle, put = (d: number) => { r.g.vehicles.place(P(r), { x: q.pos.x - q.fwd.x * d, y: q.pos.y + 0.2, z: q.pos.z - q.fwd.z * d }, Math.atan2(-q.fwd.x, -q.fwd.z), 10, true); for (const o of r.rivals.list) if (o.vehicle !== q) o.vehicle.wrecked = true; r.frame(2); };
  put(110); for (let i = 0; i < 4; i++) { r.input.press('horn'); r.frame(12); } expect(r.modes.event.id).toBe('roam'); expect(r.modes.challenge.state).toBe('none'); expect(said()).toContain('TOO FAR');
}, SLOW);

test('R7 R8 one free roam: score, place and goal come back after a race; the goal leads there and ends there', async () => {
  const r = await rig(7), v = r.modes.view, S = r.g.score as any; r.start('roam', 'free'); pedals(r, {}); (r.rivals as any).visitors = 0; r.g.rivals.clear(); r.g.traffic.density = 0; r.secs(1.2); const nav = (await import('../src/rivals/nav')).navOf(r.g.world as never)!, e = nav.edges.find((q) => !q.cut && q.len > 90 && Math.hypot(q.pts[0].x, q.pts[0].z) > 200)!, pos = nav.pointAt(e, 40, { x: 0, y: 0, z: 0 });
  r.modes.setGoal({ kind: 'place', id: 'x', name: 'The Doorstop', pos: { ...pos, y: 0 } }); r.secs(1.2); expect(v.next).toMatchObject({ x: pos.x, z: pos.z }); expect(v.route!.length).toBeGreaterThan(5); expect(v.aim).toBeTruthy(); const d = Math.hypot(v.aim!.x - P(r).pos.x, v.aim!.z - P(r).pos.z); expect(d).toBeGreaterThan(20); expect(d).toBeLessThan(95);
  r.g.score.bank(); const t0 = S.total; r.g.score.action('smash', 'X', 1234); r.g.score.bank(); expect(S.total).toBe(t0 + 1234); const s = r.modes.starts.find((q) => q.open && q.id === 'race-glass')!; r.g.vehicles.place(P(r), s.pos, 0, 3, true); expect(r.until(() => !!r.modes.offer, 2)).toBe(true); r.input.press('confirm'); r.frame(3); expect(v.mode).toBe('race'); expect(S.total).toBe(0); const had = (r.modes as any).session.score as number; expect(had).toBeGreaterThanOrEqual(1234); expect(r.modes.roamWaiting).toBe(true); expect(r.modes.goal?.name).toBe('The Doorstop'); r.g.score.action('smash', 'X', 5000);
  r.start('race', 'race-glass'); expect(r.modes.roamWaiting).toBe(true); r.modes.driveOn(); r.frame(3); expect(v.mode).toBe('roam'); expect(S.total).toBe(had); expect(r.modes.roamWaiting).toBe(false); expect(Math.hypot(P(r).pos.x - s.pos.x, P(r).pos.z - s.pos.z)).toBeLessThan(12); expect(r.modes.goal?.name).toBe('The Doorstop'); r.secs(1.2); expect(v.route!.length).toBeGreaterThan(5);
  r.menu(); r.secs(0.5); r.start('roam', 'free'); r.modes.setGoal({ kind: 'point', id: 'p', name: 'Down there', pos: { ...pos } }); r.frame(3); expect(S.total).toBe(0); /* from the menu it is a new night (RA7) */ expect(r.modes.goal?.name).toBe('Down there'); r.secs(1.2); r.g.vehicles.place(P(r), { x: pos.x + 20, y: pos.y + 0.2, z: pos.z }, 0, 0, true); r.frame(4); expect(r.modes.goal).toBeNull(); expect(v.next).toBeUndefined(); expect(v.route).toBeUndefined(); expect(r.calls.at(-1)).toContain('Down there');
}, SLOW);

test('R9 R11 a rival id does not come back at once under another name; all three shots are there at GO', async () => {
  const r = await rig(4); pedals(r, {}); r.start('race', 'race-glass'); const a = r.rivals.list.map((q) => q.id); r.start('race', 'race-lumen'); const b = r.rivals.list.map((q) => q.id); expect(a.some((x) => b.includes(x))).toBe(false); expect(new Set(r.modes.view.standings.map((s) => s.name)).size).toBe(r.modes.view.standings.length); r.until(() => r.modes.view.phase === 'play', 12); r.frame(3); expect(P(r).boost).toBeGreaterThan(0.99); expect(r.modes.view.race!.shots).toBe(3);
}, SLOW);

test('R13 a wreck in the pack costs one to three places', async () => {
  const lost: number[] = [], back: number[] = []; for (const seed of [2, 5, 9, 12]) { const r = await rig(seed), v = r.modes.view; r.bot('racer', seed); go(r, 'glass-humps'); if (!r.until(() => v.timeUsed > 14 && v.place <= 3 && !P(r).wrecked && P(r).speed > 30, 40)) continue; const was = v.place; r.g.vehicles.wreck(P(r), 0, 'wall', 2); let t = 0; r.until(() => { t += 1 / 60; return !P(r).wrecked; }, 6); back.push(t); expect(P(r).speed).toBeGreaterThan(20); r.secs(4); lost.push(v.place - was); }
  console.log('R13 places lost', lost.join(' '), 'seconds until rolling', back.map((x) => x.toFixed(1)).join(' ')); expect(lost.length).toBeGreaterThan(1); expect(lost.reduce((a, b) => a + b, 0) / lost.length).toBeLessThanOrEqual(3); expect(Math.max(...back)).toBeLessThan(2.2);
}, SLOW);

test('R14 the arrow points along the street, 60 to 90 m ahead, or at the checkpoint once it can be seen', async () => {
  expect(alongLine([{ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: -50 }, { x: 80, y: 0, z: -50 }], { x: 3, y: 0, z: -20 }, 60, off as never)).toBe(true); expect(off).toMatchObject({ x: 30, z: -50 });
  const r = await rig(4), v = r.modes.view; r.bot('racer'); go(r); const nav = race(r).nav!; let n = 0, onRoad = 0, near = 0, far = 0, round = 0; r.until(() => { if (r.g.time.frame % 20 === 0 && v.then) round++; if (r.g.time.frame % 20 === 0 && v.aim && v.next && !v.then) { /* round a corner it looks further, see race-playtest3 */ n++; const d = Math.hypot(v.aim.x - P(r).pos.x, v.aim.z - P(r).pos.z); if (v.aim.x === v.next.x && v.aim.z === v.next.z) near++; else { if ((nav.snap(v.aim, undefined, 40)?.dist ?? 99) < 9) onRoad++; if (d > 105) far++; } } return v.phase !== 'play'; }, 40);
  console.log(`R14 ${n} looks: ${near} at the checkpoint, ${onRoad} at a point on the road, ${far} too far; ${round} more round a corner`); expect(n).toBeGreaterThan(15); expect(near + onRoad).toBeGreaterThan(n * 0.97); expect(far).toBeLessThanOrEqual(1); expect(round).toBeGreaterThan(20);
}, SLOW);

test('R10 R12 nobody starts the Bowl on top of a crate; the domino count survives a wreck', async () => {
  const r = await rig(4); pedals(r, {}); r.start('arena', 'arena-bowl'); const y = r.g.vehicles.list.filter((v) => v.kind !== 'traffic').map((v) => ({ v, up: v.pos.y - r.g.world.groundY(v.pos.x, v.pos.z) })); r.until(() => r.modes.view.phase === 'play', 12); for (const q of y) { expect(Math.abs(q.up)).toBeLessThan(0.3); expect(q.v.up.y).toBeGreaterThan(0.97); } expect(r.g.props.smashed).toBe(0);
  const { Domino } = await import('../src/tasks/domino'), D = Object.create(Domino.prototype); Object.assign(D, { count: 3, drops: 0, view: { goal: 5 } }); D.bank(true); expect(D.count).toBe(3); D.bank(false); expect(D.count).toBe(0);
}, SLOW);
