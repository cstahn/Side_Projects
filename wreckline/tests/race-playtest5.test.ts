/** Playtest round 4b: a sign that can be trusted, jobs that ask first, resets that face the way, room before the first corner, the arena wall. */
import { expect, test } from 'vitest';
import type { Car } from '../src/vehicle/sim';
import { headingOf, wrapPi } from '../src/core/math';
import { Net, Sign } from '../src/modes/lead';
import { starText } from '../src/modes/events';
import { navOf } from '../src/rivals/nav';
import { rig, type Rig } from './modes-kit';

const SLOW = 280000, P = (r: Rig) => r.g.vehicles.player as Car, race = (r: Rig) => r.modes.raceRules, off = { steer: 0, throttle: 0, brake: 0, drift: false, boost: false, pitch: 0 }, far = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);
const pedals = (r: Rig, o: Partial<typeof off>) => r.drive(() => { r.input.override = { ...off, ...o }; }), look = (r: Rig) => headingOf(P(r).fwd.x, P(r).fwd.z), go = (r: Rig, id = 'race-glass') => { r.start('race', id); expect(r.until(() => r.modes.view.phase === 'play', 12)).toBe(true); };
const quiet = (r: Rig) => { r.start('roam', 'free'); pedals(r, {}); (r.rivals as any).visitors = 0; r.g.rivals.clear(); r.g.traffic.density = 0; r.g.tasks.enabled = false; };
const behind = (r: Rig, q: { x: number; z: number }) => Math.abs(wrapPi(headingOf(q.x - P(r).pos.x, q.z - P(r).pos.z) - look(r)));

test('E1 free roam: sign, line and pin are one plan; TURN ROUND only when the way begins by turning round, never in a corner; what was said stays', async () => {
  let shown = 0, lie = 0, corner = 0, short = 0, there = 0, trips = 0; for (const seed of [4, 9]) { const r = await rig(seed), v = r.modes.view, nav = navOf(r.g.world as never)!; quiet(r); await r.thumb(); r.secs(0.5); let lock = 0, out = 0, held = 0;
    r.input.override = null; r.drive((dt) => { const p = P(r), I = r.input.drive; Object.assign(I, off, { throttle: p.speed > 34 ? 0 : 1 }); const h = p.speed > 7 ? headingOf(p.vel.x, p.vel.z) : look(r), t = v.turn; if (lock) { held += dt; const rest = wrapPi(out - h); if ((held > 0.2 && (Math.abs(rest) < 0.25 || rest * lock < 0)) || held > 5) lock = 0; else { I.steer = -lock; return; } } if (v.around) { lock = 1; held = 0; out = h + 3; return; } if (t && t.dist < p.speed * 0.8) { lock = Math.sign(t.angle); held = 0; out = t.to!; return; } if (v.aim && !(v.then && v.then.dist > 10)) { const e = wrapPi(headingOf(v.aim.x - p.pos.x, v.aim.z - p.pos.z) - look(r)); if (Math.abs(e) < 0.6) I.steer = Math.max(-1, Math.min(1, -e * 1.5)); } });
    for (let k = 0; k < 4; k++) { let q = { x: 0, y: 0, z: 0 }; for (let i = 0; i < 90; i++) { const e = nav.edges[Math.floor(r.g.rng.next() * nav.edges.length)]; if (e.cut) continue; nav.pointAt(e, e.len / 2, q); const l = far(q, P(r).pos); if (l > 260 && l < 700) break; } r.modes.setGoal({ kind: 'place', id: 'g' + k, name: 'G' + k, pos: { ...q } }); trips++; let was = false, calm = 9, h0 = look(r), sign = '', since = 9;
      r.until(() => { const p = P(r), h = p.speed > 7 ? headingOf(p.vel.x, p.vel.z) : look(r), w = Math.abs(wrapPi(h - h0)) * 60; h0 = h; calm = w > 0.8 && p.speed > 5 ? 0 : calm + 1 / 60; const L = (r.modes.roam as any).lead, S = L.S; if (v.around && !v.lost) { shown++; if (!was && calm < 1.3) corner++; if (S && Math.abs(wrapPi(S.heading(Math.min(S.len, L.s + 6)) - look(r))) < 1.2) lie++; } was = !!v.around;
        const s = v.around ? 'O' : v.turn && v.turn.dist < 150 ? (v.turn.angle > 0 ? 'L' : 'R') + Math.round(v.turn.x! / 30) + ',' + Math.round(v.turn.z! / 30) : ''; if (s !== sign) { if (sign && since < 0.75 && s && !p.wrecked) short++; sign = s; since = 0; } else since += 1 / 60; if (v.route) expect(far(v.route.at(-1)!, r.modes.goal?.pos ?? v.route.at(-1)!)).toBeLessThan(1); return !r.modes.goal; }, 70); if (!r.modes.goal) there++; r.modes.setGoal(null); r.frame(2); } }
  console.log(`E1 ${there} of ${trips} reached; TURN ROUND ${(shown / 60).toFixed(1)} s, ${lie} frames while the way led ahead, ${corner} times in a corner, ${short} instructions gone too soon`); expect(there).toBeGreaterThanOrEqual(trips - 1); expect(lie).toBeLessThanOrEqual(30); /* a sign stays 0.8 s, also when the car is nearly round */ expect(corner).toBeLessThanOrEqual(1); /* a goal chosen in a corner */ expect(short).toBeLessThanOrEqual(1);
}, SLOW);

test('E2 a side job in free roam asks first, goes away without a word, and starts when accepted; in the rush it starts by itself', async () => {
  const r = await rig(5), T = r.g.tasks as any; quiet(r); r.g.tasks.enabled = true; r.drive(null); r.bot('casual', 5); const ask = () => { T.wait = 0; T.overdue = 99; return r.until(() => { if (!T.proposal) { T.wait = Math.min(T.wait, 0.1); T.overdue = 99; } return r.modes.offer?.kind === 'job'; }, 40); };
  expect(ask()).toBe(true); const O = r.modes.offer!; expect(O.name.length).toBeGreaterThan(3); expect(O.line!.length).toBeGreaterThan(10); expect(O.reward).toMatch(/points, \d+ scrap/); expect(O.left!).toBeGreaterThan(7); expect(r.g.tasks.current).toBeNull(); const said = r.calls.length, ends: any[] = []; r.g.events.on('taskEnd', (e) => ends.push(e)); T.gap = () => 60; r.until(() => !r.modes.offer || r.modes.offer.kind !== 'job', 10); expect(r.g.tasks.current).toBeNull(); expect(r.calls.slice(said).some((c) => /JOB|MISSED|TOO LATE/i.test(c))).toBe(false); delete T.gap;
  expect(ask()).toBe(true); r.input.press('confirm'); { const id = r.modes.offer!.id; let w = 0; r.until(() => { w += 1 / 60; return !!r.g.tasks.current; }, 4); console.log('E2 started after', w.toFixed(2), 's', id); expect(w).toBeLessThan(2.5); } expect(r.g.tasks.current).toBeTruthy(); T.debug.finish(false); expect(ends.at(-1)).toMatchObject({ won: false, quiet: true });
  // near the turn of a drive with a goal nobody asks
  r.g.tasks.cancel(); r.modes.setGoal({ kind: 'place', id: 'x', name: 'X', pos: { x: -140, y: 0, z: 110 } }); r.modes.view.turn = { dist: 60, angle: 1 }; expect(T.cornering).toBe(true); r.modes.setGoal(null); r.start('roam', 'rush'); T.wait = 0; T.overdue = 99; expect(r.until(() => { if (!r.g.tasks.current) { T.wait = 0; T.overdue = 99; } return !!r.g.tasks.current; }, 40)).toBe(true); expect(T.proposal).toBeNull();
}, SLOW);

test('E3 back from a crash site, a duel or the sea with a place to go to: on a road, facing along the way', async () => {
  const r = await rig(6), v = r.modes.view; quiet(r); r.secs(0.5); const out: number[] = [], check = () => { r.frame(4); const L = (r.modes.roam as any).lead, S = L.S; expect(S).toBeTruthy(); out.push(Math.abs(wrapPi(S.heading(L.s) - look(r))) * 57.3); };
  for (const [x, z, h] of [[-60, 111, 1.57], [0, 60, 3.14], [143, 60, 0], [-143, -50, 3.1]] as const) for (const goal of [{ x: 60, y: 0, z: 300 }, { x: 0, y: 0, z: -111 }]) { r.g.vehicles.place(P(r), { x, y: 0.2, z }, h, 5, true); r.secs(0.8); r.modes.setGoal({ kind: 'place', id: 'a', name: 'A', pos: { ...goal } }); r.frame(2); r.start('pileup', 'crash-off-ramp'); r.secs(0.4); r.modes.driveOn(); expect(v.mode).toBe('roam'); expect(r.modes.goal?.name).toBe('A'); check(); quietly(r); }
  r.g.vehicles.wreck(P(r), 0, 'fall', 1); expect(r.until(() => !P(r).wrecked, 8)).toBe(true); check(); console.log('E3 degrees off the way: ' + out.map((x) => x.toFixed(0)).join(' ')); expect(Math.max(...out)).toBeLessThan(40);
}, SLOW);
const quietly = (r: Rig) => { r.g.rivals.clear(); r.g.traffic.density = 0; r.g.tasks.enabled = false; };

test('E4 off the roads in a race: one steady arrow back to the way, no corners, and after 2.5 s the way out', async () => {
  const r = await rig(4), v = r.modes.view; pedals(r, {}); go(r); r.g.traffic.density = 0; r.secs(0.3); const nav = race(r).nav!; let spot = { x: 0, z: 0 }; for (let x = 30; x < 120; x += 6) for (let z = -90; z < 90; z += 6) { const s = nav.snap({ x, y: 0, z }, undefined, 60); if (s && s.dist > nav.edges[s.edge].half + 12) { spot = { x, z }; } } expect(spot.x).not.toBe(0);
  r.g.vehicles.place(P(r), { x: spot.x, y: 0.3, z: spot.z }, 1, 0, true); r.frame(40); const plans = race(r).way!.plans, a0 = { ...v.aim! }; let worst = 0, t = 0; r.until(() => { t += 1 / 60; worst = Math.max(worst, far(a0, v.aim!)); expect(v.turn).toBeNull(); expect(v.around).toBe(false); return !!v.lost; }, 5); expect(v.lost).toBe(true); expect(t).toBeLessThan(2.4); expect(worst).toBeLessThan(6); expect(race(r).way!.plans - plans).toBeLessThanOrEqual(1);
  r.input.press('reset'); r.frame(2); const s = nav.snap(P(r).pos, look(r), 12)!; expect(nav.edges[s.edge].cut).toBeNull(); expect(v.lost).toBe(false); expect(behind(r, v.aim!)).toBeLessThan(1.4); const at = { ...P(r).pos }; r.frame(12); r.input.press('reset'); r.frame(2); expect(far(P(r).pos, at)).toBeGreaterThan(8); expect(behind(r, v.aim!)).toBeLessThan(1.4); // not the same place twice
}, SLOW);

test('E5 at least 120 m from the player to the first corner in every race up to level 10', async () => {
  const r = await rig(4), v = r.modes.view, out: string[] = []; for (const e of r.modes.races) { if (e.level > 10) continue; pedals(r, {}); r.start('race', e.id); r.until(() => v.phase === 'play', 12); r.frame(2); const d = v.turn ? v.turn.dist : 999; out.push(`${e.name} ${d > 900 ? 'none' : d.toFixed(0)}`); expect(d, e.name).toBeGreaterThanOrEqual(118); { const w = race(r).way!, S = w.strip!; expect(Math.abs(wrapPi(S.heading(Math.min(S.len, w.at!.s + 8)) - look(r))), e.name + ' begins by turning round').toBeLessThan(1.2); } r.menu(); r.frame(2); } console.log('E5 ' + out.join(', '));
}, SLOW);

test('E6 E12 any order: 3 OF 6, and a place ahead rather than TURN ROUND', async () => {
  const r = await rig(4), v = r.modes.view; pedals(r, {}); go(r, 'race-post'); const V = v.race!, O = race(r).open!; expect(V.total).toBe(7); expect(V.done).toBe(0); r.g.traffic.density = 0; r.g.vehicles.place(P(r), { x: O.cps[0].x, y: O.cps[0].y, z: O.cps[0].z }, 0, 0, true); r.frame(8); expect(V.done).toBe(1);
  // on the avenue between two of them, looking at the one further away: the nearer one behind does not call
  r.g.vehicles.place(P(r), { x: 0, y: 0.2, z: 40 }, 0, 14, true); pedals(r, { throttle: 0.35 }); r.secs(2.2); expect(v.around).toBe(false); expect(behind(r, v.aim!)).toBeLessThan(1.6); /* round 5: the way leads ahead, round the block when the place is behind */
}, SLOW);

test('E7 a set piece out of sight: what came down and whom it hit', async () => {
  const r = await rig(4); pedals(r, {}); go(r); const ev = r.g.events, foe = r.g.rivals.list[0], foe2 = r.g.rivals.list[1], at = { x: P(r).pos.x, y: 0, z: P(r).pos.z + 160 }; ev.emit('setPieceFired', { id: 'zz', name: 'Tower Crane', by: 1, pos: at, routeBreaker: false }); r.frame(5); ev.emit('setPieceLanded', { id: 'zz', pos: at, power: 10, by: 1 }); for (const f of [foe, foe2]) ev.emit('wreck', { victim: f.vehicle, by: 1, cause: 'setpiece', force: 2, pos: { ...at } } as never); r.secs(2); expect(r.calls.some((c) => c === `TOWER CRANE DOWN | Hit ${foe.name} and ${foe2.name}`)).toBe(true);
  r.calls.length = 0; ev.emit('setPieceFired', { id: 'zz', name: 'Tower Crane', by: 1, pos: at, routeBreaker: false }); ev.emit('setPieceLanded', { id: 'zz', pos: at, power: 10, by: 1 }); r.secs(2); expect(r.calls).toContain('TOWER CRANE DOWN | Missed everybody');
}, SLOW);

test('E8 a duel that was lost still pays something', async () => {
  const r = await rig(4), id = r.modes.challenge.arrange('dex')!; r.bot('casual', 4); r.start('race', id); r.until(() => r.modes.view.phase === 'results', 260); const q = r.modes.result!; expect(q.scrap).toBeGreaterThanOrEqual(40);
}, SLOW);

test('E9 RESET after reversing faces the way the bonnet pointed', async () => {
  const r = await rig(4); quiet(r); const g = r.g; for (const h of [0, Math.PI]) { g.vehicles.place(P(r), { x: 0, y: 0.2, z: 60 }, h, 12, true); r.secs(0.3); pedals(r, { brake: 1 }); expect(r.until(() => P(r).fwdSpeed < -7, 8)).toBe(true); r.secs(1.2); const nose = look(r); r.input.press('reset'); r.frame(2); expect(Math.abs(wrapPi(look(r) - nose))).toBeLessThan(0.7); g.vehicles.place(P(r), { x: 0, y: 0.2, z: 60 }, h, 12, true); r.secs(0.3); pedals(r, { brake: 1 }); r.until(() => P(r).fwdSpeed < -7, 8); r.secs(1.2); const n2 = look(r); g.vehicles.wreck(P(r), 0, 'wall', 2); r.until(() => !P(r).wrecked, 8); expect(Math.abs(wrapPi(look(r) - n2))).toBeLessThan(0.7); }
}, SLOW);

test('E11 the arena wall sends the car back down, and with the wheel let go it leans towards the one ahead', async () => {
  const r = await rig(4), v = r.modes.view; pedals(r, {}); r.start('arena', 'arena-bowl'); r.until(() => v.phase === 'play', 12); const A = (r.modes as any).rules.arena, O = A.bowl.oval, B = A.bowl; let worst = 0; for (const a of [0.3, 1.4, 2.6, 4]) { for (const f of A.fighters) if (!f.you) r.g.vehicles.place(f.v, { x: B.centre.x, y: B.centre.y + 0.4, z: B.centre.z }, 0, 0, true); const x = O.x + Math.cos(a) * O.rx * 0.4, z = O.z + Math.sin(a) * O.rz * 0.4, h = headingOf(Math.cos(a), Math.sin(a)); r.g.vehicles.place(P(r), { x, y: r.g.world.groundY(x, z) + 0.3, z }, h, 24, true); pedals(r, { throttle: 1, boost: true }); P(r).boost = P(r).boostMax; let rim = 0; r.until(() => { const u = Math.hypot((P(r).pos.x - O.x) / O.rx, (P(r).pos.z - O.z) / O.rz), over = u > 1 ? (1 - 1 / u) * far(P(r).pos, O) : 0; rim = over > 9 ? rim + 1 / 60 : 0; worst = Math.max(worst, rim); return P(r).wrecked; }, 6); }
  console.log(`E11 on the rim for at most ${worst.toFixed(1)} s`); expect(worst).toBeLessThan(2.6);
  await r.thumb(); r.input.override = null; const foe = A.fighters.find((f: any) => !f.you), C = B.centre; for (const f of A.fighters) if (!f.you && f !== foe) r.g.vehicles.place(f.v, { x: C.x + 40, y: C.y + 0.4, z: C.z + 40 }, 0, 0, true); r.g.vehicles.place(P(r), { x: C.x, y: C.y + 0.4, z: C.z + 14 }, 0, 16, true); r.g.vehicles.place(foe.v, { x: C.x + 6, y: C.y + 0.4, z: C.z - 8 }, 0, 0, true); r.drive(() => { Object.assign(r.input.drive, off, { throttle: 0.5 }); }); r.frame(3); expect(P(r).input.steer).toBeGreaterThan(0.03); expect(P(r).input.steer).toBeLessThan(0.4); expect(starText({ mode: 'race' } as never)).toEqual(['FINISH', 'PODIUM', 'WIN IT']);
}, SLOW);

test('E13 E14 free roam goes on where the race from the menu was; from a ring where it was left; and the modes do not all begin on one street', async () => {
  const r = await rig(4); quiet(r); r.secs(0.5); const home = { ...P(r).pos }; expect(far(home, r.g.world.spawn('start').pos)).toBeGreaterThan(60); r.menu(); r.modes.reset(); go(r, 'race-rust'); const there = { ...P(r).pos }; r.modes.driveOn(); r.frame(3); expect(r.modes.view.mode).toBe('roam'); expect(far(P(r).pos, there)).toBeLessThan(40);
  quietly(r); pedals(r, {}); r.g.vehicles.place(P(r), { x: 0, y: 0.2, z: 60 }, 0, 0, true); r.secs(0.8); r.start('race', 'race-rust'); r.until(() => r.modes.view.phase === 'play', 12); r.modes.driveOn(); r.frame(3); expect(far(P(r).pos, { x: 0, z: 60 })).toBeLessThan(40);
  const seen: { x: number; z: number }[] = []; for (let i = 0; i < 3; i++) { r.menu(); r.modes.reset(); (r.g.ui as any).screen = 'menu'; r.start('roam', 'rush'); r.frame(2); for (const q of seen) expect(far(q, P(r).pos)).toBeGreaterThan(60); expect(far(P(r).pos, r.g.world.spawn('start').pos)).toBeGreaterThan(60); seen.push({ ...P(r).pos }); }
}, SLOW);

test('the sign by itself: a second of patience, nothing in corners, 0.8 s for what has been said', () => {
  const S = new Sign(), car = (h: number, v = 20) => ({ speed: v, vel: { x: -Math.sin(h) * v, y: 0, z: -Math.cos(h) * v }, fwd: { x: -Math.sin(h), y: 0, z: -Math.cos(h) }, pos: { x: 0, y: 0, z: 0 }, wrecked: false }) as never, road = (h: number) => ({ len: 500, heading: () => h }) as never, bend = (x: number, a: number) => ({ dist: 60, angle: a, x, z: 0, to: a, half: 8, vc: 25 }); let t = 0;
  while (!S.around && t < 5) { S.step(road(Math.PI), 0, car(0), null, null, 1 / 60); t += 1 / 60; } expect(t).toBeGreaterThan(0.95); expect(t).toBeLessThan(1.6); S.step(road(0), 0, car(0), null, null, 1 / 60); expect(S.around).toBe(false);
  S.clear(); S.step(road(0), 0, car(0), bend(80, 1.5), null, 1 / 60); expect(S.turn!.angle).toBe(1.5); for (let i = 0; i < 30; i++) S.step(road(0), 0, car(0), bend(-90, -1.5), null, 1 / 60); expect(S.turn!.angle).toBe(1.5); for (let i = 0; i < 25; i++) S.step(road(0), 0, car(0), bend(-90, -1.5), null, 1 / 60); expect(S.turn!.angle).toBe(-1.5); expect(new Net().step(null, { airTime: 0, pos: { x: 0, y: 0, z: 0 } } as never, 0.2)).toBe(false);
});
