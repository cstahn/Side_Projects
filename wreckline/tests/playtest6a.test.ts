/** Playtest round 6a: jobs that point somewhere and end with a word, one number for Road Boss, power-ups that are never refused, quiet first runs, the end of Midnight Rush, the summary of a free drive, the second race. */
import { expect, test } from 'vitest';
import type { Car } from '../src/vehicle/sim';
import { TASK_IDS } from '../src/tasks/tasks';
import { FIRST, IDS, type PowerId } from '../src/powerups/defs';
import { fits } from '../src/powerups/pickups';
import { onPier } from '../src/modes/races';
import { applyRun } from '../src/tasks/economy';
import { rig as cars } from './powerups-rig';
import { rig, type Rig } from './modes-kit';

const SLOW = 280000, P = (r: Rig) => r.g.vehicles.player as Car, off = { steer: 0, throttle: 0, brake: 0, drift: false, boost: false, pitch: 0 }, far = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);
const pedals = (r: Rig, o: Partial<typeof off>) => { const full = { ...off, ...o }; r.drive(() => { r.input.override = full; }); return full; };
const roam = (r: Rig) => { r.start('roam', 'free'); r.g.traffic.density = 0.4; (r.rivals as any).visitors = 0; r.g.rivals.clear(); (r.g.tasks as any).wait = 999; };

test('J1 every job points somewhere all the time, its text asks for something, and it ends with a sentence', async () => {
  const out: string[] = []; for (const id of TASK_IDS) { const r = await rig(5), T = r.g.tasks as any; roam(r); r.bot('casual', 5); const said: string[] = []; const un = r.g.events.on('toast', (t) => said.push(`${t.text}: ${t.sub ?? ''}`)) as unknown as (() => void) | undefined; let end: any = null; r.g.events.on('taskEnd', (e) => { end ??= e; });
    let last = ''; const close = T.close; T.close = (f: any) => { last = f.text; close.call(T, f); };
    expect(r.until(() => { if (!T.current) T.offer(id); return !!T.current; }, 40), id + ' starts').toBe(true); expect(T.current.id).toBe(id); let none = 0, n = 0, jumps = 0, was = { ...T.current.target }; const calls = r.calls.length; expect(T.current.hint.length, id).toBeGreaterThan(8);
    r.until(() => { const t = T.current; if (!t) return true; n++; if (!t.target || !Number.isFinite(t.target.x)) none++; else { if (far(t.target, was) > 60) jumps++; was = { ...t.target }; } return false; }, 70); r.frame(2); expect(none, id).toBe(0); expect(end, id + ' ends').toBeTruthy(); expect(last.length, id).toBeGreaterThan(3); expect([...said, ...r.calls.slice(calls)].some((s) => s.toUpperCase().includes(last.toUpperCase())), `${id} says ${last}`).toBe(true); delete T.close; expect(jumps, id).toBeLessThan(13); out.push(`${id} ${(n / 60).toFixed(0)} s, ${jumps} new targets`); if (typeof un === 'function') un(); T.cancel(); r.menu(); r.secs(0.2); }
  console.log('J1 ' + out.join('; '));
}, SLOW);

test('J2 driving away from a job ends it after a few seconds: TOO FAR AWAY', async () => {
  const r = await rig(6), T = r.g.tasks as any; roam(r); r.bot('casual', 6); expect(r.until(() => { if (!T.current) T.offer('domino'); return !!T.current; }, 40)).toBe(true); const said: string[] = []; r.g.events.on('toast', (t) => said.push(t.text)); pedals(r, {});
  const j = T.debug.job; r.g.vehicles.place(P(r), { ...P(r).pos }, 0, 0, true); /* standing still: it gets no nearer by road either */ let d = 380, t = 0; r.drive(() => { r.input.override = { ...off }; j.metres = () => (d += 0.2); t += 1 / 60; }); expect(r.until(() => !T.current, 12)).toBe(true); expect(t).toBeGreaterThan(3.5); expect(t).toBeLessThan(6.5); expect(said).toContain('TOO FAR AWAY'); r.menu();
}, SLOW);

test('J3 Road Boss has one number: the seconds on the card, in the job and in the record are those of the same stretch', async () => {
  const r = await rig(5), T = r.g.tasks as any; roam(r); r.g.traffic.density = 0; r.bot('racer', 5); expect(r.until(() => { if (!T.current) { T.offer('roadboss'); const j = T.debug.job; if (j && j.kind !== 'time') T.cancel(); } return !!T.current; }, 60)).toBe(true); const j = T.debug.job, card = +/([\d.]+) s to beat/.exec(j.view.hint)![1]; expect(card).toBeCloseTo(j.par, 1);
  const rec: any[] = []; r.g.events.on('record', (e) => rec.push(e)); j.run = true; j.clock = j.par - 0.7; j.d = j.b; r.g.vehicles.place(P(r), { ...j.endP }, 0, 0, true); const f = j.step(1 / 60); expect(f.won).toBe(true); expect(rec.length).toBe(1); expect(rec[0].value).toBeLessThanOrEqual(j.par); expect(rec[0].value).toBeCloseTo(j.clock, 3); expect(f.sub).toContain(j.clock.toFixed(1)); expect(f.sub).toContain(j.par.toFixed(1)); T.close(f); expect(T.bossRoad).toBe(j.road.id);
  // the other clock, which runs on every road all the time, keeps quiet about this one
  const R = r.modes.records as any, road = { info: j.road }; R.tell(road, 'time', 12.1, 20); expect(rec.length).toBe(1); r.secs(13); expect(T.bossRoad).toBe(''); R.tell(road, 'time', 12.1, 20); expect(rec.length).toBe(2);
  expect(j.late().sub).toContain(j.par.toFixed(1)); r.menu();
}, SLOW);

test('J4 the first two runs: no side jobs, and only four things on the road; the third run has everything', async () => {
  const r = await rig(4), T = r.g.tasks as any; r.g.save.d.stats.runs = 1; r.start('roam', 'free'); r.g.tasks.enabled = true; expect(T.allowed()).toBe(false); expect(IDS.filter((i) => fits(r.g, i))).toEqual(IDS.filter((i) => FIRST.includes(i))); r.g.save.d.stats.runs = 2; expect(T.allowed()).toBe(true); expect(IDS.filter((i) => fits(r.g, i)).length).toBeGreaterThanOrEqual(9); r.menu();
  const c = await cars(); c.g.save.d.stats.runs = 0; const seen = new Set<string>(); for (let i = 0; i < 80; i++) { (c.p as any).pocket.clear(); c.p.give(c.me); seen.add(c.p.held(c.me)!.id); } expect([...seen].sort()).toEqual([...FIRST].sort());
}, SLOW);

test('J5 no power-up is refused while a car is within sixty metres, in any mode; with nobody around it is swapped after five seconds; the arena has no RUSH HOUR', async () => {
  const no: string[] = []; for (const mode of ['roam', 'race', 'arena'] as const) for (const kind of ['rival', 'traffic'] as const) for (const id of IDS) { const c = await cars(); (c.g.modes.view as any).mode = mode; c.car(kind === 'rival' ? 'rivet' : 'sedan', kind, 8, -52); c.p.give(c.me, id); if (!c.p.use(c.me)) no.push(`${mode} ${kind} ${id}`); } expect(no).toEqual([]);
  const c = await cars(); c.p.give(c.me, 'hotpotato'); expect(c.p.use(c.me)).toBe(false); expect(c.p.held(c.me)!.id).toBe('hotpotato'); c.secs(4.5); expect(c.p.held(c.me)!.id).toBe('hotpotato'); c.secs(1); const now = c.p.held(c.me)!.id as PowerId; expect(['hotpotato', 'rushhour']).not.toContain(now); expect(c.p.use(c.me)).toBe(true);
  (c.g.modes.view as any).mode = 'arena'; expect(fits(c.g, 'rushhour')).toBe(false); for (let i = 0; i < 200; i++) { (c.p as any).pocket.clear(); c.p.give(c.me); expect(c.p.held(c.me)!.id).not.toBe('rushhour'); }
}, SLOW);

test('J6 Midnight Rush: at 0:00 the open chain is banked, nothing counts any more, and the result is that number', async () => {
  const r = await rig(4), v = r.modes.view, S = r.g.score; pedals(r, {}); r.start('roam', 'rush'); r.secs(1); v.timeLeft = 0.5; S.action('smash', 'X', 3000); expect(S.chain.active).toBe(true); expect(r.until(() => v.phase === 'outro', 3)).toBe(true); const total = S.total; expect(total).toBeGreaterThanOrEqual(3000); expect(S.chain.active).toBe(false);
  S.action('smash', 'Y', 5000); r.g.events.emit('smash', { type: 'x', value: 900, force: 2, pos: { ...P(r).pos }, vel: { x: 0, y: 0, z: 0 }, material: 'plastic', big: false, instigator: 1 }); r.frame(10); expect(S.chain.active).toBe(false); expect(S.total).toBe(total); expect(r.until(() => !!r.modes.result, 9)).toBe(true); expect(r.modes.result!.score).toBe(total);
}, SLOW);

test('J7 QUIT in free roam: the whole drive on one page, KEEP DRIVING goes on with it, and an empty drive shows nothing', async () => {
  const r = await rig(4), M = r.modes, d = r.g.save.d, S = r.g.score; pedals(r, {}); roam(r); r.secs(1); expect(M.leaveRoam()).toBeNull(); r.menu(); r.secs(0.3);
  roam(r); r.secs(1); S.action('smash', 'X', 4000); S.bank(); const fame = d.notoriety, scrap = d.scrap; (r.g.tasks as any).garage.news.push('NEW CAR: TUSK'); M.view.timeUsed = 40; M.tally.smashes = 12; d.found.push('some-place'); const a = M.leaveRoam()!; expect(a).toMatchObject({ mode: 'roam', title: 'Splinter Bay', left: true, found: 1, smashes: 12 }); expect(a.score).toBeGreaterThanOrEqual(4000); expect(a.scrap).toBe(d.scrap - scrap); expect(a.scrap).toBeGreaterThan(0); expect(a.notoriety).toBe(d.notoriety - fame); expect(a.unlocked).toContain('NEW CAR: TUSK'); expect(a.level).toBe(d.level); expect(M.result).toBe(a); expect(M.leaveRoam(), 'only once').toBeNull(); r.g.endRun(); r.frame(3); expect(M.result).toBe(a);
  M.driveOn(); r.secs(0.5); expect(M.view.mode).toBe('roam'); expect(S.total).toBe(a.score); S.action('smash', 'X', 1000); S.bank(); M.tally.smashes = 3; const b = M.leaveRoam()!; expect(b.score).toBeGreaterThan(a.score); expect(b.smashes).toBe(15); expect(b.scrap).toBeGreaterThanOrEqual(a.scrap); expect(b.unlocked).toContain('NEW CAR: TUSK');
}, SLOW);

test('J8 what free roam unlocks is told by results, not in the middle of the next event', async () => {
  const r = await rig(4), M = r.modes, d = r.g.save.d; pedals(r, {}); roam(r); r.secs(1); d.notoriety = 5000; d.level = 1; M.view.timeUsed = 60; M.tally.smashes = 40; r.g.score.action('smash', 'X', 9000); const said: string[] = []; r.g.events.on('toast', (t) => said.push(t.text)); r.start('race', 'race-glass'); r.secs(1); expect(d.level, 'it counts at once, so garage and badge agree').toBe(3); expect(d.owned).toContain('pico'); expect(said.filter((t) => /LEVEL|NEW CAR/.test(t))).toEqual([]); const res = { mode: 'race', title: '', place: 4, score: 0, bestChain: 0, wrecks: 0, smashes: 0, scrap: 1, notoriety: 1, stars: 1, records: [], unlocked: [] as string[], headline: '' } as never; applyRun(r.g.save, res); expect((res as { unlocked: string[] }).unlocked).toEqual(expect.arrayContaining(['LEVEL 3', 'NEW CAR: PICO']));
}, SLOW);

test('J9 NEXT RACE for newcomers: Sugar Coated second, no race in any order before three are finished, none that ends on the pier in the first five', async () => {
  const r = await rig(3), M = r.modes, d = r.g.save.d, L = M.races; d.level = 1; let id = 'race-glass'; const row: string[] = []; for (let n = 1; n <= 6; n++) { r.start('race', id); r.frame(2); d.events[id] = { stars: 2, best: 1, place: 2 } as never; const next = L.find((e) => e.id === M.nextRace)!; expect(next).toBeTruthy(); if (n === 1) { expect(next.id).toBe('race-candy'); expect(next.race!.type).not.toBe('scramble'); expect(next.hour).toBeGreaterThan(6.5); expect(next.hour).toBeLessThan(19); } if (n < 3) expect(next.race!.type, next.id).not.toBe('scramble'); if (n < 5) expect(onPier(next.race!), next.id).toBe(false); row.push(next.name); r.menu(); id = next.id; d.level = Math.min(3, 1 + (n >> 1)); } console.log('J9 ' + row.join(' > '));
}, SLOW);

test('J10 Sugar Coated stays on marked streets: never over the pier or its square, off the road for no more than a moment', async () => {
  const r = await rig(4); const e = r.modes.races.find((q) => q.id === 'race-candy')!; expect(e.level).toBe(1); r.start('race', e.id); r.frame(2); const O = r.modes.raceRules.open!, N = r.modes.raceRules.nav!; for (const c of O.cps) { expect(c.goal.spots.some((s) => !N.edges[s.edge].cut), c.name).toBe(true); expect(c.z, c.name).toBeLessThan(775); }
  const S = r.modes.raceRules.way!.strip!; for (let i = 0; i < S.n; i++) expect(S.z[i]).toBeLessThan(775); r.menu();
}, SLOW);
