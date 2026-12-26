/** A find as a goal: what the line says and when it is over. Diamonds over an interrupted free roam, the next find by road, air under water, Repo Men. */
import { describe, expect, test } from 'vitest';
import { rig, type Rig } from './modes-kit';
import { atRoad } from '../src/modes/firstfind';
import { navOf } from '../src/rivals/nav';
import { DISTRICTS } from '../src/tasks/hunt';
import type { Collect, Collectible } from '../src/tasks/collect';

const SLOW = 300_000, finds = (r: Rig): Collect => (r.g.tasks as any).collect, stand = (r: Rig, x: number, y: number, z: number): void => { r.g.vehicles.place(r.g.vehicles.player, { x, y, z }, 0, 0, true); r.frame(2); };
async function city(seed = 4): Promise<Rig> { const r = await rig(seed), g = r.g; r.modes.forget(); r.start('roam', 'roam'); g.traffic.density = 0; (r.rivals as any).visitors = 0; g.rivals.clear(); (g.tasks as any).wait = 1e9; r.secs(0.4); g.traffic.reset?.(); return r; }
const smash = (r: Rig, c: Collectible, type = 'billboard_small'): void => r.g.events.emit('smash', { type, value: 100, force: 1, pos: { ...c.pos }, vel: { x: 0, y: 0, z: 0 }, material: 'metal', big: false, instigator: 1 } as never);

describe('a find as the goal', () => {
  test('says what to do and what it pays, is not over when the car is near, and ends with the thing done', async () => {
    const r = await city(), L = finds(r).list; for (const [kind, line] of [['billboard', /^Smash the billboard( above you| below you)?: \+25 scrap$/], ['gate', /^Drive through the gate( above you| below you)?: \+25 scrap$/], ['jump', /^Land the jump( above you| below you)?: \+60 scrap$/]] as const) {
      const c = L.find((q) => q.kind === kind && !(q as any).secret && !finds(r).found(q.id))!; r.modes.setGoal({ kind: 'find', id: c.id, name: 'A find', pos: c.pos }); r.frame(2); expect(r.modes.goal!.task).toMatch(line); expect(r.modes.goal!.order, 'jobs and rivals stay on offer').toBeUndefined();
    }
    const c = L.find((q) => q.id === 'bb-glass-01')!; r.modes.setGoal({ kind: 'find', id: c.id, name: 'A billboard', pos: c.pos }); stand(r, c.pos.x + 9, 0.3, c.pos.z); r.secs(2); expect(r.modes.goal?.id, 'beside it is not done').toBe(c.id);
    const n = r.calls.length; smash(r, c); r.frame(3); expect(r.modes.goal).toBeNull(); expect(r.calls.slice(n).join(' ')).toMatch(/\+25 scrap \| Billboard smashed/); r.menu();
  }, SLOW);
  test('one that stands higher says so when the car is near, one that was left alone is dropped far away again, one found long ago is only a place', async () => {
    const r = await city(), c = finds(r).list.find((q) => q.id === 'bb-glass-05')!; r.modes.setGoal({ kind: 'find', id: c.id, name: 'A billboard', pos: c.pos }); expect(r.modes.goal!.task).toBe('Smash the billboard: +25 scrap'); const s = r.g.world.resetPoint({ x: c.pos.x, y: 0, z: c.pos.z }, 0); expect(c.pos.y - s.pos.y).toBeGreaterThan(5); stand(r, s.pos.x, s.pos.y + 0.2, s.pos.z); r.secs(0.3); expect(r.modes.goal!.task).toBe('Smash the billboard above you: +25 scrap');
    stand(r, c.pos.x, c.pos.y + 0.3, c.pos.z + 14); r.secs(0.4); const b = r.g.world.resetPoint({ x: 0, y: 0, z: 760 }, 0); stand(r, b.pos.x, b.pos.y + 0.2, b.pos.z); r.secs(0.4); expect(r.modes.goal).toBeNull();
    r.g.save.d.found.push(c.id); r.frame(2); r.modes.setGoal({ kind: 'find', id: c.id, name: 'A billboard', pos: c.pos, picked: true }); r.frame(3); expect(r.modes.goal?.task).toBeUndefined(); expect(r.modes.goal?.id).toBe(c.id); r.menu();
  }, SLOW);
  test('a board beside a road is told from one on a roof or a cliff', async () => { const r = await city(), at = (id: string) => atRoad(r.g, finds(r).list.find((q) => q.id === id)!.pos); expect(at('bb-glass-01')).toBe(true); expect(at('bb-glass-05')).toBe(false); expect(at('bb-redrock-09')).toBe(false); r.menu(); }, SLOW);
  test('the next one of a district is the nearest by road, and it is quickly found', async () => {
    const r = await city(), H = finds(r).hunt, nav = navOf(r.g.world as never)!; for (const [x, z] of [[139, 790], [-60, 111], [600, -480], [-700, 300]] as const) { const s = r.g.world.resetPoint({ x, y: 0, z }, 0).pos, G = nav.goal(s, 14), F = nav.field(G); for (const d of DISTRICTS) { const c = H.next(d, s)!, by = (q: Collectible) => nav.distance(F, G, q.pos), all = finds(r).list.filter((q) => finds(r).home(q) === d && !finds(r).found(q.id)); expect(by(c), `${d} from ${x}, ${z}`).toBeCloseTo(Math.min(...all.map(by)), 3); } }
    const near = H.next('candy', { x: 139, y: 2.5, z: 800 })!; expect(Math.hypot(near.pos.x - 139, near.pos.z - 800)).toBeLessThan(60); r.menu();
  }, SLOW);
});

test('diamonds are the player\'s own: a crash job, a race or a duel in between takes none and gives none', async () => {
  const r = await city(), S = r.g.score; for (const [have, mode, id] of [[3, 'pileup', 'crash-four-way'], [2, 'race', 'race-glass'], [0, 'race', 'duel-nana']] as const) { if (S.mayhem < have) S.addMayhem(have - S.mayhem); else S.spendMayhem(S.mayhem - have); expect(S.mayhem).toBeCloseTo(have, 5); r.start(mode, id); r.secs(1); r.modes.driveOn(); r.frame(2); expect(r.modes.view.mode).toBe('roam'); expect(S.mayhem, `after ${id}`).toBeCloseTo(have, 1); }
  // out to the menu and on again, and a new free roam begins like any run
  S.addMayhem(3); r.menu(); r.frame(3); r.modes.driveOn(); r.frame(2); expect(S.mayhem).toBeCloseTo(3, 1); r.modes.forget(); r.start('roam', 'roam'); r.frame(2); expect(S.mayhem).toBeLessThan(2.5); r.menu();
}, SLOW);

test('under water the seconds of air are on the screen, and gone with the wreck, on land and after a reset', async () => {
  const r = await city(7), P = r.g.vehicles.player, H = r.hints; const sink = (): void => { H.length = 0; r.g.vehicles.place(P, { x: -768.9, y: 3, z: 215 }, 0, 24, true); r.input.override = { steer: 0, throttle: 1, brake: 0, drift: false, boost: false, pitch: 0 } as never; };
  sink(); expect(r.until(() => P.wrecked, 14)).toBe(true); const said = H.filter((h) => h && /^Out of air in \d/.test(h)).map((h) => +h!.match(/\d/)![0]); expect(said).toEqual([5, 4, 3, 2, 1]); r.frame(2); expect(H.at(-1)).toBeNull();
  r.secs(5); sink(); expect(r.until(() => /in 3/.test(H.at(-1) ?? ''), 10)).toBe(true); const s = r.g.world.resetPoint({ x: -60, y: 0, z: 111 }, 0); r.g.vehicles.place(P, s.pos, s.heading, 10, true); r.secs(0.3); expect(H.at(-1)).toBeNull(); r.input.override = null; r.menu();
}, SLOW);

test('Repo Men: one sentence says what counts, and the sign leads away from every tow truck', async () => {
  const r = await city(4), g = r.g, P = g.vehicles.player, T = g.tasks as any, s = g.world.resetPoint({ x: -290, y: 0, z: 31 }, -Math.PI / 2); g.vehicles.place(P, s.pos, s.heading, 28, true); r.input.override = { steer: 0, throttle: 0.6, brake: 0, drift: false, boost: false, pitch: 0 } as never; r.secs(0.6); T.offer('repo'); r.frame(12); const J = T.debug.job, n = J.trucks.length; expect(T.current?.id).toBe('repo'); expect(T.current.hint).toBe(`Lose or wreck ${n} tow truck${n === 1 ? '' : 's'}.`); expect(r.modes.view.nextName).toBe('Get away');
  for (let i = 0; i < 240 && T.current; i++) { r.frame(1); const t = T.current?.target; if (t && !P.wrecked) for (const q of J.trucks) expect(t, 'no truck is the target').not.toBe(q.v.pos); }
  if (n > 1 && T.current) { const at = J.trucks.find((q: any) => q.state === 'chase'); g.vehicles.wreck(at.v, 1, 'ram', 1); r.frame(3); const t = r.of('toast').at(-1)!; expect(t.text).toBe('TOW TRUCK WRECKED'); expect(t.tone).toBe('good'); expect(t.sub).toMatch(/^Good\. /); expect(T.current.hint).toMatch(/^(Lose or wreck \d more tow trucks?\.|HOOKED)/); } r.input.override = null; r.menu();
}, SLOW);
