/** What the third players stumbled over (docs/PLAYTEST-ROUND-3-v0.1.md, R1 to R13), one check each, so that it stays fixed. */
import { expect, test } from 'vitest';
import type { Car } from '../src/vehicle/sim';
import { headingOf, wrapPi } from '../src/core/math';
import { Metres } from '../src/modes/lead';
import { EVENTS, starText } from '../src/modes/events';
import { navOf } from '../src/rivals/nav';
import { rig, type Rig } from './modes-kit';

const SLOW = 280000, P = (r: Rig) => r.g.vehicles.player as Car, race = (r: Rig) => r.modes.raceRules, off = { steer: 0, throttle: 0, brake: 0, drift: false, boost: false, pitch: 0 }, far = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);
const pedals = (r: Rig, o: Partial<typeof off>) => r.drive(() => { r.input.override = { ...off, ...o }; }), look = (r: Rig) => headingOf(P(r).fwd.x, P(r).fwd.z);
const go = (r: Rig, id = 'race-glass') => { r.start('race', id); expect(r.until(() => r.modes.view.phase === 'play', 12)).toBe(true); };
const quiet = (r: Rig) => { r.start('roam', 'free'); pedals(r, {}); (r.rivals as any).visitors = 0; r.g.rivals.clear(); r.g.traffic.density = 0; r.g.tasks.enabled = false; };
/** Degrees between the bonnet and the arrow, + = left. */
const lean = (r: Rig) => { const a = r.modes.view.aim!; return wrapPi(headingOf(a.x - P(r).pos.x, a.z - P(r).pos.z) - look(r)) * 57.3; };

test('R1 the arrow points round the corner behind the checkpoint from 100 m, never flips back, and `turn` and `then` tell the same corner', async () => {
  const r = await rig(4), v = r.modes.view; r.bot('racer'); go(r); const R = race(r), told: { dist: number; open: boolean; flips: number }[] = []; let on = false, sign = 0;
  r.until(() => { const t = v.then, p = P(r); if (t && !p.wrecked) { const b = wrapPi(headingOf(v.aim!.x - p.pos.x, v.aim!.z - p.pos.z) - headingOf(p.vel.x, p.vel.z)); if (!on) { sign = Math.sign(t.angle); const c = R.open!.cps[R.me.e.next]; told.push({ dist: t.dist, open: far(c, p.pos) < t.dist + 40, flips: 0 }); } else if (t.dist > 5 && Math.sign(b) !== sign && Math.abs(b) > 0.05) told.at(-1)!.flips++; expect(Math.abs(t.angle)).toBeGreaterThan(0.39); if (v.turn) expect(v.turn).toMatchObject({ dist: t.dist, angle: t.angle }); on = true; } else on = false; return v.phase !== 'play'; }, 120);
  const D = told.map((t) => t.dist).sort((a, b) => a - b); console.log(`R1 ${told.length} corners, told from ${D[0].toFixed(0)} to ${D.at(-1)!.toFixed(0)} m, median ${D[D.length >> 1].toFixed(0)}; with the checkpoint still in front of the corner ${told.filter((t) => t.open).length}`);
  expect(told.length).toBeGreaterThan(8); expect(D[D.length >> 1]).toBeGreaterThan(94); expect(told.filter((t) => t.open).length).toBeGreaterThan(5); expect(told.filter((t) => t.flips > 6).length).toBe(0);
}, SLOW);

test('R2 R13 a RESET stands before the missed corner, faces along the arrow and is right in the same frame', async () => {
  const seen: string[] = []; for (const id of ['race-glass', 'race-post', 'race-rust']) {
    const r = await rig(5), v = r.modes.view; r.bot('racer', 5); go(r, id); const R = race(r); let n = 0, t = 0; for (let k = 0; k < 9 && v.phase === 'play'; k++) {
      // up to a corner with the driver, then hands off and straight on through the crossing
      r.bot('racer', 5); if (!r.until(() => !!v.then && v.then.dist < 12 && v.then.dist > 4 && !P(r).wrecked && P(r).speed > 12 && P(r).speed < 45 && Math.abs(v.then.angle) > 1, 25)) break; const left = Math.sign(v.then!.angle), cp = R.me.e.count, nx = R.me.e.next; pedals(r, { throttle: 0.5 }); r.secs(0.7 + (k % 3) * 0.4); if (P(r).wrecked || v.phase !== 'play') { r.secs(3); continue; } if (!(R as any).gate.on) continue; /* a wall has pushed it round after all */
      const at = { ...P(r).pos }; const end = { ...(R as any).gate.end }; r.input.press('reset'); r.frame(1); const p = P(r); if (!v.then && far(at, end) < 16) continue; /* thrown round the corner by the wall in this very step: that corner is done */ if (!v.then && R.me.e.count > cp) { expect(v.turn, `${id} ${k}: the sign for the next corner`).toBeTruthy(); continue; } /* the ring behind it was taken in this very step: the sign is one corner further on already */ n++; t = Math.abs(lean(r)); if (id === 'race-post' && (R.me.e.count > cp || R.me.e.next !== nx)) continue; /* any order, and this one is taken: the next may lie on the other side */ if (id === 'race-post' && !v.then) continue; expect(v.then, `${id} ${k}`).toBeTruthy(); expect(Math.sign(v.then!.angle)).toBe(left); expect(v.then!.dist, `${id} ${k}: from ${at.x.toFixed(0)},${at.z.toFixed(0)} to ${p.pos.x.toFixed(0)},${p.pos.z.toFixed(0)}, corner ends ${end.x.toFixed(0)},${end.z.toFixed(0)}`).toBeGreaterThan(18); expect(v.then!.dist).toBeLessThan(80); expect(p.speed).toBeLessThan(27.5); /* round 5: sixty metres before it, rolling */ expect(t).toBeLessThan(85); expect(Math.sign(lean(r))).toBe(left); expect(R.me.e.count).toBeGreaterThanOrEqual(cp);
      const was = v.left!; r.frame(30); expect(Math.sign(v.then!.angle)).toBe(left); expect(v.left!).toBeLessThanOrEqual(was); seen.push(`${id}: ${far(at, p.pos).toFixed(0)} m back`); } expect(n).toBeGreaterThan(2); }
  console.log('R2 ' + seen.join(', '));
}, SLOW);

test('R2 round the corner but past the checkpoint: that counts, and RESET afterwards is no lift', async () => {
  const r = await rig(4), v = r.modes.view; r.bot('racer'); go(r); r.g.traffic.density = 0; const R = race(r); expect(r.until(() => !!v.then && v.then.dist < 20 && v.then.dist > 8, 20)).toBe(true); pedals(r, {}); const count = R.me.e.count;
  // across the pavement into the next street, out of reach of the ring (pushed there, not put there: that would count as a reset)
  const S = R.way!.strip!, s = Math.min(S.len, (R as any).bends.to + 24), q = S.place(s, 0, { x: 0, y: 0, z: 0 }), h = S.heading(s), b = P(r).body, c = R.open!.cps[R.me.e.next]; expect(far(q, c)).toBeGreaterThan(c.r + 8); b.setTranslation({ x: q.x, y: q.y + 0.4, z: q.z }, true); b.setRotation({ x: 0, y: Math.sin(h / 2), z: 0, w: Math.cos(h / 2) }, true); b.setLinvel({ x: -Math.sin(h) * 14, y: 0, z: -Math.cos(h) * 14 }, true); r.secs(0.5); expect(R.me.e.count).toBe(count + 1);
  const at = { ...P(r).pos }; r.input.press('reset'); r.frame(1); expect(far(P(r).pos, at)).toBeLessThan(76); /* 75.06 in the right-hand lane when it is free, 70.2 in the other one when somebody stands there */ expect(Math.abs(lean(r))).toBeLessThan(100);
}, SLOW);

test('R2 wherever it was and however it stood: after RESET the bonnet, the arrow and the route agree', async () => {
  const r = await rig(6), v = r.modes.view, out: number[] = []; let n = 0, bad = 0; for (const id of ['race-glass', 'race-post', 'race-candy']) { pedals(r, {}); go(r, id); const R = race(r), nav = R.nav!, rng = r.g.rng; r.g.traffic.density = 0;
    for (let k = 0; k < 32; k++) { const e = nav.edges[Math.floor(rng.next() * nav.edges.length)]; if (e.cut || e.len < 40) continue; const c = R.open!.cps[R.me.e.next], q = nav.pointAt(e, e.len * rng.next(), { x: 0, y: 0, z: 0 }); if (far(q, c) > 500 || far(q, c) < 40) continue; r.g.vehicles.place(P(r), { x: q.x + rng.range(-9, 9), y: q.y + 0.2, z: q.z + rng.range(-9, 9) }, rng.range(-3, 3), 0, true); r.frame(8); if (v.phase !== 'play') break; r.input.press('reset'); r.frame(1); const S = R.way!.strip!, a = Math.abs(wrapPi(S.heading(R.way!.at!.s) - look(r))) * 57.3; n++; out.push(a); if (a > 25 || Math.abs(lean(r)) > 100) bad++; } }
  console.log(`R2 ${n} resets from anywhere: route and bonnet ${Math.max(...out).toFixed(0)} degrees apart at worst, ${bad} bad`); expect(n).toBeGreaterThan(20); expect(bad).toBeLessThanOrEqual(1);
}, SLOW);

test('R3 any-order races: the arrow takes the nearest place by road, the number under it only falls', async () => {
  const r = await rig(6), v = r.modes.view; r.bot('racer', 6); go(r, 'race-post'); const R = race(r), O = R.open!; let picks = 0, key = -1, last = 0, up = 0, jump = 0, worst = 0;
  const check = () => { const p = P(r), h = p.speed > 7 ? headingOf(p.vel.x, p.vel.z) : look(r), d = O.cps.filter((c) => O.open(R.me.e, c.i)).map((c) => ({ i: c.i, m: O.drive(p.pos, h, p.speed, c.i) })).sort((a, b) => a.m - b.m), mine = d.find((q) => q.i === R.me.e.next); if (!mine) return; picks++; worst = Math.max(worst, mine.m / d[0].m); };
  check(); let left = 0, plans = -1; r.until(() => { const w = R.way!, k = R.me.e.count * 100 + R.me.e.next, same = k === key && w.plans === plans; key = v.left === undefined ? -1 : k; plans = w.plans; if (v.left !== undefined) { if (same) { if (v.left > last + 0.01) up++; if (Math.abs(last - v.left) > 3) jump++; } last = v.left; left++; } return v.phase !== 'play'; }, 100);
  console.log(`R3 first pick ${worst.toFixed(2)} times as far as the nearest; on one and the same way the number rose in ${up} of ${left} frames and jumped ${jump} times`); expect(worst).toBeLessThan(1.35); expect(up).toBeLessThan(left * 0.04); expect(jump).toBe(0);
  const m = new Metres(); expect(m.tell(1, 510, 40, 0.1)).toBe(510); let x = 510; for (let i = 0; i < 5; i++) { const y = m.tell(1, 330, 40, 0.1); expect(y).toBeLessThan(x); expect(x - y).toBeLessThan(11); x = y; } expect(m.tell(1, x + 3, 40, 0.1)).toBe(x); expect(m.tell(1, x + 40, 40, 0.1)).toBeCloseTo(x + 5, 1); /* driving away from it: up, but no faster than the car */ expect(m.tell(2, 700, 40, 0.1)).toBe(700);
}, SLOW);

test('R4 the cards say what the rules are', async () => {
  const r = await rig(4), N = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'], wrong: string[] = []; for (const e of r.modes.races) { const d = e.race!, t = e.blurb.toLowerCase(), places = d.checkpoints.length - 1;
    if (d.type === 'scramble') { const said = N.findIndex((w, i) => i > 1 && new RegExp(`\\b${w}\\b`).test(t)); if (said > 0 && said !== places) wrong.push(`${e.name}: says ${N[said]}, has ${places}`); } const laps = N.findIndex((w) => new RegExp(`\\b${w} laps`).test(t)); if (laps > 0 && laps !== d.laps) wrong.push(`${e.name}: says ${laps} laps, has ${d.laps}`); if (/twice round/.test(t)) expect(d.laps).toBe(2); }
  expect(wrong).toEqual([]); for (const e of EVENTS) if (e.mode === 'arena') { expect(e.district).toBe('redrock'); expect(e.blurb.toLowerCase()).toMatch(/most points wins|pay best/); expect(e.time).toBe(180); expect(starText(e)[1]).toContain('OR WIN'); }
}, SLOW);

test('R5 NEXT RACE: open, not won yet, hardly harder than the easiest of those, and somewhere else when there is a choice; all won: still one', async () => {
  const r = await rig(4), d = r.g.save.d, L = r.modes.races, part = (e: any) => r.g.world.districtAt(e.race.start.x, e.race.start.z); d.level = 3; go(r); for (let k = 0; k < 6; k++) { const open = L.filter((e) => d.level >= e.level && e.id !== 'race-glass' && (d.events[e.id]?.stars ?? 0) < 3), next = L.find((e) => e.id === r.modes.nextRace)!; if (!open.length) break; expect(open).toContain(next); expect(next.level).toBeLessThanOrEqual(open[0].level + 2); if (open.some((e) => e.level <= open[0].level + 2 && part(e) !== 'glasshouse')) expect(part(next)).not.toBe('glasshouse'); d.events[next.id] = { stars: 3, best: 1, place: 1 } as never; }
  for (const e of L) d.events[e.id] = { stars: 3, best: 1, place: 1 } as never; expect(r.modes.nextRace).toBeTruthy(); expect(r.modes.nextRace).not.toBe('race-glass'); expect(L.find((e) => e.id === r.modes.nextRace)!.level).toBeLessThanOrEqual(3); r.start('arena', 'arena-bowl'); expect(r.modes.nextRace).toBeUndefined();
}, SLOW);

test('R7 CRASH NOW from the map of a running free roam: score and target are there again on DRIVE ON', async () => {
  const r = await rig(7), S = r.g.score as any; quiet(r); r.secs(1); S.action('smash', 'X', 3000); S.bank(); const had = S.total; r.modes.setGoal({ kind: 'place', id: 'x', name: 'The Doorstop', pos: { x: -300, y: 0, z: 200 } }); (r.g.ui as any).screen = 'map'; r.start('pileup', 'crash-off-ramp'); r.secs(1); expect(r.modes.view.mode).toBe('pileup'); expect(r.modes.roamWaiting).toBe(true); r.modes.driveOn(); r.frame(3); expect(r.modes.view.mode).toBe('roam'); expect(S.total).toBeGreaterThanOrEqual(had); expect(r.modes.goal?.name).toBe('The Doorstop');
  r.menu(); r.secs(0.3); (r.g.ui as any).screen = 'map'; r.start('pileup', 'crash-off-ramp'); expect(r.modes.fromRoam).toBe(false);
}, SLOW);

test('R8 on the beach the arrow never points through the sea wall at once, and RESET stands on a road and faces along the arrow', async () => {
  const r = await rig(4), v = r.modes.view, g = r.g; quiet(r); r.secs(1); const nav = navOf(g.world as never)!; let n = 0, low = 0, bad = 0; for (let x = -200; x <= 320; x += 40) for (const z of [779, 803]) { const h = g.physics.ray({ x, y: 3.2, z }, { x: 0, y: -1, z: 0 }, 6, 1), y = h?.point.y ?? 9; if (y > 2.6 || y < 0) continue; g.vehicles.place(P(r), { x, y: y + 0.3, z }, 0, 0, true); r.modes.setGoal({ kind: 'place', id: 'c' + x, name: 'Clock', pos: { x: 60, y: 0, z: 600 } }); r.frame(20); if (Math.abs(P(r).pos.y - y) > 1.5) continue;
    n++; const S = (r.modes.roam as any).lead.S; if (S && Math.abs(S.y[0] - P(r).pos.y) > 2.2) low++; r.input.press('reset'); r.frame(1); const s = nav.snap(P(r).pos, look(r), 20)!; if (!s || nav.edges[s.edge].cut || Math.abs(lean(r)) > 100) bad++; }
  console.log(`R8 ${n} places on the beach: route begins on a road far above ${low}, bad resets ${bad}`); expect(n).toBeGreaterThan(12); expect(bad).toBeLessThanOrEqual(1); expect(low).toBeLessThan(n * 0.35);
}, SLOW);

test('R9 seconds that were driven stay driven: fourteen seconds behind are not two and a half ten seconds later, and nobody lifts by more than a seventh', async () => {
  const out: string[] = []; for (const seed of [3, 8]) { const r = await rig(seed), v = r.modes.view, inp = (r.robot as any).inp; r.bot('racer', seed); go(r); expect((r.rivals as any).mercy).toBe(1); r.drive((dt) => { r.robot.fixedUpdate(dt); r.input.override = v.timeUsed < 15 ? { ...off, brake: 0 } : inp; }); const R = race(r), me = () => Math.max(...R.racers.map((q) => q.e.total)) - R.me.e.total; /* in metres: the seconds on the board also follow how fast everybody is going right now */ r.until(() => v.timeUsed > 18, 20); const a = me(); let ease = 0; r.until(() => { for (const q of r.rivals.list) ease = Math.max(ease, q.pilot.ease); return v.timeUsed > 28; }, 12); const b = me(); out.push(`${a.toFixed(0)} m behind, ten seconds later ${b.toFixed(0)}`); expect(a).toBeGreaterThan(250); expect(b).toBeGreaterThan(a * 0.75); expect(ease).toBeLessThanOrEqual(0.241); /* round 5: a quarter in the first three levels, a seventh later */ }
  console.log('R9 ' + out.join('; '));
}, SLOW);

test('R10 gaps only grow down the list, and do not move any more once the player is home', async () => {
  const r = await rig(8), v = r.modes.view; r.bot('racer', 8); go(r); let wrong = 0, at = ''; r.g.events.on('raceFinish', (e) => { if (e.v === P(r)) at = JSON.stringify(v.standings.map((s) => [s.id, s.place, s.gap])); }); r.until(() => { const S = v.standings; for (let i = 1; i < S.length; i++) if ((S[i].gap ?? 0) < (S[i - 1].gap ?? 0)) wrong++; return v.phase !== 'play'; }, 150); expect(wrong).toBe(0); expect(at).not.toBe(''); expect(r.until(() => v.phase === 'results', 9)).toBe(true); expect(JSON.stringify(v.standings.map((s) => [s.id, s.place, s.gap]))).toBe(at); expect(v.standings.find((s) => s.you)!.place).toBe(r.modes.result!.place);
}, SLOW);

test('R12 Road Boss pays at its finish and nowhere else, in the time it said', async () => {
  const r = await rig(5), T = r.g.tasks as any; r.start('roam', 'free'); pedals(r, {}); (r.rivals as any).visitors = 0; r.g.rivals.clear(); r.g.traffic.density = 0; T.enabled = false; r.secs(1); let job: any = null; const nav = navOf(r.g.world as never)!; for (const e of nav.edges) { if (e.cut || e.len < 250) continue; const q = nav.pointAt(e, 20, { x: 0, y: 0, z: 0 }); r.g.vehicles.place(P(r), q, nav.headingAt(e, 20), 20, true); r.frame(3); T.offer('roadboss'); job = T.debug.job; if (job?.kind === 'time') break; T.cancel(); job = null; } expect(job).toBeTruthy(); expect(job.par).toBeCloseTo((job.b - job.a) / job.pace, 3); expect(job.par).toBeLessThan(60);
  // as far along as the finish, but forty metres to the side of it
  job.run = true; job.clock = 1; job.d = job.b; const D = job.G.dir, end = { ...job.endP }; job.r.at(r.g, job.b, job.G); r.g.vehicles.place(P(r), { x: end.x - D.z * 40, y: end.y + 1, z: end.z + D.x * 40 }, 0, 0, true); expect(job.step(1 / 60)).toBeNull(); r.g.vehicles.place(P(r), { x: end.x, y: end.y + 0.2, z: end.z }, 0, 0, true); job.d = job.b; const f = job.step(1 / 60); expect(f?.won).toBe(true); T.cancel();
}, SLOW);

test('R11 Hot Potato: who threw it, where yours went, and whose it is', async () => {
  const { HotPotato } = await import('../src/powerups/effects/hotpotato'); const said: string[] = [], car = (id: number, kind: string, z: number) => ({ id, kind, pos: { x: 0, y: 0, z }, vel: { x: 0, y: 0, z: 0 }, def: { half: { x: 1, y: 0.6, z: 2 } }, mods: { scale: 1 }, wrecked: false }) as any, me = car(1, 'player', 0), moose = car(9, 'rival', -20), nana = car(12, 'rival', -40), all = [me, moose, nana];
  const mesh = () => ({ position: { x: 0, y: 0, z: 0, copy() {} }, quaternion: {}, scale: {} }), g = { vehicles: { player: me, list: all, byId: (id: number) => all.find((v) => v.id === id) }, rivals: { list: [{ id: 9, name: 'Moose' }, { id: 12, name: 'Nana Torque' }] }, audio: { play() {} }, gfx: { light: () => ({ pos: { x: 0, y: 0, z: 0 }, intensity: 0, kill() {} }) }, fx: { burst() {} } } as any, c = { g, art: { take: mesh, put() {} }, now: 0, effects: [], pay() {}, wide() {}, mod() {}, say: (v: any, t: string, s?: string) => { if (v === me) said.push(`${t} | ${s}`); } } as any;
  const mine = new HotPotato(c, me, moose); expect(mine.whose).toBe('mine'); expect(said).toEqual([]); for (let i = 0; i < 45; i++) mine.fixed(1 / 60); expect(said.at(-1)).toMatch(/^YOUR BOMB \| Now on Moose\. 9 s/); (mine as any).pass(me); expect(mine.whose).toBe('me'); expect(said.at(-1)).toMatch(/^BOMB ON YOU \| From Moose/); mine.end('done');
  const other = new HotPotato(c, moose, nana); const n = said.length; for (let i = 0; i < 45; i++) other.fixed(1 / 60); expect(other.whose).toBe('other'); expect(said.length).toBe(n); (other as any).pass(me); expect(said.at(-1)).toMatch(/From Nana Torque/); other.end('done');
});

test('every race has a way for every rival, from the grid to the flag, with the streets as they really are', async () => {
  const r = await rig(4), bad: string[] = []; for (const e of r.modes.races) { r.start('race', e.id); const R = race(r), nav = R.nav!, O = R.open!; for (const q of r.rivals.list) {
    const w = q.way; if (!w?.strip || !w.order.length) { bad.push(`${e.name}: ${q.name} has no way at the start`); continue; } let from = nav.snap(q.vehicle.pos, headingOf(q.vehicle.fwd.x, q.vehicle.fwd.z), 70); for (const i of w.order.slice(0, O.cps.length + 1)) { const g = O.cps[i].goal, l = from && (nav.find(from, g, w.taste, Infinity) ?? nav.find(from, g, { cut: () => 1.5 }, Infinity)); if (!l) { bad.push(`${e.name}: ${q.name} finds no way to ${O.cps[i].name || i + 1}`); break; } from = { edge: l.edges[l.edges.length - 1], s: l.s1, side: 0, dist: 0 }; } } if (!R.way?.strip) bad.push(`${e.name}: no way for the arrow`); }
  const shut = race(r).nav!.edges.filter((q) => q.cut && !q.cut.needs && (race(r).nav as any).dead.has(q.id)).map((q) => q.name); console.log(`ways: ${r.modes.races.length} races, ${bad.length} gaps; shortcuts closed for good: ${[...new Set(shut)].join(', ') || 'none'}`); expect(bad).toEqual([]); expect(shut).not.toContain('Keeper Track');
}, SLOW);
