/** Last playtest round (four fresh players, 23 December): a missed corner far behind, a job far away by a long road, small untrue words. */
import { expect, test } from 'vitest';
import { headingOf, wrapPi } from '../src/core/math';
import { navOf } from '../src/rivals/nav';
import { rig, type Rig } from './modes-kit';

const SLOW = 280000, off = { steer: 0, throttle: 0, brake: 0, drift: false, boost: false, pitch: 0 };
/** Straight on at the first sharp corner, then along whatever road that is, for `T` seconds. */
async function lost(id: string, T: number): Promise<{ corner: number; before: number; after: number; round: boolean; offered: boolean }> {
  const r: Rig = await rig(4), g = r.g, v = r.modes.view, R = (r.modes as any).raceRules, P = g.vehicles.player; r.start('race', id); r.bot('racer', 4); expect(r.until(() => v.phase === 'play', 14)).toBe(true); g.traffic.density = 0.2;
  expect(r.until(() => !!v.turn && v.turn.dist < 14 && v.turn.dist > 3 && Math.abs(v.turn.angle) > 0.9 && !P.wrecked && P.speed > 12, 40), id).toBe(true);
  const at = { ...P.pos }, road = (p = P.pos): number => { const c = R.open.cps[R.me.e.next]; return R.nav.distance(c.field, c.goal, p); }, d = { ...off, throttle: 0.7 }; let offered = false;
  r.drive(() => { const s = R.nav.snap(P.pos, headingOf(P.fwd.x, P.fwd.z), 30); if (s) { const e = R.nav.edges[s.edge]; d.steer = Math.max(-0.4, Math.min(0.4, -1.5 * wrapPi(R.nav.headingAt(e, Math.min(e.len, s.s + 12)) - headingOf(P.fwd.x, P.fwd.z)))); } (r.g.input as any).override = d; });
  r.secs(T); offered = !!v.lost; const before = road(), corner = road(at); (r.g.input as any).press('reset'); r.frame(2); const after = road(); r.bot('racer', 4); let round = false; r.until(() => { round ||= !!v.around; return false; }, 3); r.menu(); return { corner, before, after, round, offered };
}

test('L1 a missed corner, then half a minute the wrong way: BACK TO THE RACE is offered and puts the car on the road there, or from far away back before that corner, facing the way', async () => {
  let n = 0; for (const [id, T] of [['race-glass', 6], ['race-lumen', 14], ['race-rust', 8], ['race-candy', 14]] as const) { const q = await lost(id, T); console.log(id, JSON.stringify(q)); expect(q.after, id).toBeLessThan(q.before + 80); expect(q.after, id).toBeGreaterThan(q.before > q.corner + 110 ? q.corner + 40 : q.before - 8); /* the same metres to go: nothing won, nothing thrown away. Far off the course: back onto it, well before the corner that was missed */ if (q.before > q.corner + 60) { n++; expect(q.offered, id + ' offered').toBe(true); } expect(q.round, id + ' faces the right way').toBe(false); } expect(n).toBeGreaterThan(1);
}, SLOW);

test('L2 a job far away: its own road may lead away from it for a while, only driving off ends it', async () => {
  const r = await rig(6), T = r.g.tasks as any, P = r.g.vehicles.player, nav = navOf(r.g.world as never)!; r.start('roam', 'free'); r.g.traffic.density = 0; (r.rivals as any).visitors = 0; r.g.rivals.clear(); T.wait = 999; r.bot('casual', 6); expect(r.until(() => { if (!T.current) T.offer('showtime'); return !!T.current; }, 40)).toBe(true); const j = T.debug.job; r.drive(() => { (r.g.input as any).override = off; });
  let far = 0, away = 0; for (const [a, b] of [[{ x: 302, z: 435 }, { x: 236, z: 238 }], [{ x: 302, z: 435 }, { x: -233, z: 117 }], [{ x: 600, z: -200 }, { x: 60, z: 757 }], [{ x: -600, z: -200 }, { x: 420, z: -500 }]] as const) {
    const A = { ...a, y: 0 }, B = { ...b, y: 0 }, goal = nav.goal(B, 14), s = nav.snap(A, undefined, 300, true)!, w = nav.find(s, goal, {}, 10); expect(w).toBeTruthy(); const pts = nav.trace(w!, []); j.view.target = B; const old = { ...P.pos };
    const run = (P2: readonly { x: number; z: number }[]): boolean => { j.away = j.lookT = 0; j.was = j.wasRoad = 1e9; let gone = false, last = 0; for (let i = 1; i < P2.length && !gone; i++) { const l = Math.hypot(P2[i].x - P2[i - 1].x, P2[i].z - P2[i - 1].z), n = Math.max(1, Math.round(l / 0.4)); for (let k = 0; k < n && !gone; k++) { P.pos.x = P2[i - 1].x + ((P2[i].x - P2[i - 1].x) * k) / n; P.pos.z = P2[i - 1].z + ((P2[i].z - P2[i - 1].z) * k) / n; const d = Math.hypot(P.pos.x - B.x, P.pos.z - B.z); far = Math.max(far, d); if (d > 350 && d > last) away++; last = d; gone = j.strayed(1 / 60); } } return gone; };
    expect(run(pts), JSON.stringify([a, b])).toBe(false); if (Math.hypot(a.x - b.x, a.z - b.z) > 500) expect(run([...pts].reverse()), 'and back').toBe(true); Object.assign(P.pos, old);
  }
  console.log('L2 furthest', far.toFixed(0), 'steps that lead away', away); expect(away).toBeGreaterThan(60); r.menu();
}, SLOW);

test('L3 a duel has room for a comeback, and after a win the next one is another, longer one in another light', async () => {
  const r = await rig(5), M = r.modes as any, d = r.g.save.d; const len = (e: any): number => { let p = e.race.start, l = 0; for (const c of e.race.checkpoints) { l += Math.hypot(c.x - p.x, c.z - p.z); p = c; } return l; };
  const a = M.raceEvent('duel-nana'); expect(a.duel).toBe('nana'); expect(M.raceEvent('duel-nana')).toBe(a); /* a retry is the same one */ d.events['duel-nana'] = { stars: 1, best: 1, place: 1 } as never; const b = M.raceEvent('duel-nana'); expect(b).not.toBe(a); expect(b.hour).not.toBe(a.hour); d.events['duel-nana'] = { stars: 2, best: 1, place: 1 } as never; const c = M.raceEvent('duel-nana');
  console.log('L3 metres as the crow flies', len(a).toFixed(0), len(b).toFixed(0), len(c).toFixed(0), 'hours', a.hour, b.hour, c.hour); expect(len(a)).toBeGreaterThan(1200); expect(len(c)).toBeGreaterThan(len(a)); expect([a, b, c].some((e) => e.hour > 8 && e.hour < 18), 'one of three by day').toBe(true); r.menu();
}, SLOW);

test('L4 every car: the line of sight over its own roof meets an oncoming car forty metres ahead', async () => {
  const { DEFS, GEOM } = await import('../src/vehicle/defs'), { CameraRig } = await import('../src/render/camera'), rigged = new CameraRig({ events: { on: () => {} } } as never) as any;
  for (const v of Object.values(DEFS)) { if (v.role === 'traffic') continue; rigged.measure(v.id, v.half); const roof = (GEOM[v.id]?.clear ?? 0.3) + v.half.y * 2, high = 1.95 - 0.2 + rigged.tall, dist = 6.4 + rigged.long, front = Math.min(1.2, v.half.z * 0.4), y = high - ((high - roof) * (dist + 40)) / (dist + front); expect(y, `${v.id}: sees down to ${y.toFixed(2)} m at 40 m`).toBeLessThan(1.2); }
});

test('L5 wrecked or RESET right beside the place of a job: one more try from the way in, no tour of the town', async () => {
  const r = await rig(6), T = r.g.tasks as any, P = r.g.vehicles.player; r.start('roam', 'free'); r.g.traffic.density = 0; (r.rivals as any).visitors = 0; r.g.rivals.clear(); T.wait = 999; r.bot('casual', 6); expect(r.until(() => { if (!T.current) T.offer('showtime'); return !!T.current; }, 40)).toBe(true); const j = T.debug.job, step = j.step.bind(j); j.step = (dt: number) => (step(dt), null); r.secs(4);
  for (const how of ['wreck', 'reset'] as const) { r.secs(5); const at = { x: P.pos.x + P.fwd.x * 25, y: P.pos.y, z: P.pos.z + P.fwd.z * 25 }; j.view.target = at; Object.defineProperty(j.view, 'target', { configurable: true, get: () => at, set: () => {} }); const h = headingOf(P.fwd.x, P.fwd.z); if (how === 'wreck') r.g.vehicles.wreck(P, 0, 'wall', 2); else (r.g.input as any).press('reset'); r.until(() => !P.wrecked, 6); r.frame(3);
    const d = Math.hypot(at.x - P.pos.x, at.z - P.pos.z); console.log('L5', how, d.toFixed(0), 'm away, turned', wrapPi(headingOf(P.fwd.x, P.fwd.z) - h).toFixed(2)); expect(d, how).toBeLessThan(190); expect(d, how).toBeGreaterThan(15); } r.menu();
}, SLOW);

test('L6 one way to say it: yellow counts as an order for half a thumb, green stays when the thumb goes, and no place is saved for a race that was not finished', async () => {
  const { reachOf, ENOUGH } = await import('../src/vehicle/corner'), { steerCurve } = await import('../src/ui/hud/touch'); expect(steerCurve(0.5)).toBeGreaterThan(ENOUGH); expect(reachOf(63)).toBeGreaterThan(183); /* 200 yards at 141 mph */ expect(reachOf(37)).toBeGreaterThan(119); /* 130 yards at 83 mph */
  const { applyRun } = await import('../src/tasks/economy'), r = await rig(5), run = (place: number, dnf?: true): any => ({ mode: 'race', title: '', place, score: 1000, bestChain: 0, wrecks: 0, smashes: 0, scrap: 0, notoriety: 0, stars: 0, records: [], unlocked: [], headline: '', dnf });
  applyRun(r.g.save, run(6, true), { eventId: 'race-post' }); expect(r.g.save.d.events['race-post'].place).toBeUndefined(); applyRun(r.g.save, run(4), { eventId: 'race-post' }); expect(r.g.save.d.events['race-post'].place).toBe(4);
}, SLOW);
