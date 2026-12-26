/** Shop windows: cars, wrecks, blasts and heavy debris break them, they pay like any shop window, they hold nobody, and a restart puts new ones in. */
import { beforeAll, describe, expect, test, vi } from 'vitest';
import type { Game } from '../src/core/contracts';
import { Layer } from '../src/core/contracts';
import type { SmashEvent, Vehicle } from '../src/core/types';
import { Events } from '../src/core/events';
import { Rng } from '../src/core/rng';
import { createSave } from '../src/core/save';
import { initRapier, Physics } from '../src/physics/physics';
import { createProps, type Props } from '../src/world/props';
import { buildMap, World } from '../src/world/world';
import { decodeMap, encodeMap } from '../src/world/bake';
import { glasshouse } from '../src/world/districts/glasshouse';
import { ring } from '../src/world/districts/ring';
import { HOLE, PANE, type Pane, type ShopGlass } from '../src/world/shopglass';
import { PROPS } from '../src/world/propdefs';
import { createVehicles } from '../src/vehicle/vehicles';

vi.setConfig({ testTimeout: 120_000, hookTimeout: 120_000 });
let g: Game, v: Vehicle, w: World, P: Props, G: ShopGlass, panes: readonly Pane[], good: number[], step: (n?: number) => void; const smashed: SmashEvent[] = [];
beforeAll(async () => {
  await initRapier(); const ev = new Events(), physics = new Physics(ev), time = { now: 0, real: 0, scale: 1, frame: 0 };
  g = { events: ev, rng: new Rng(3), time, physics, playing: true, paused: false, save: createSave(null as never), sky: { w: { wet: 0, rain: 0, storm: 0, wind: 0 } }, assets: { has: () => false, names: () => [], mesh: () => { throw new Error('no meshes in tests'); } } } as unknown as Game;
  P = createProps(g) as Props; (g as any).props = P; w = new World(g, true, [ring, glasshouse]); (g as any).world = w; G = w.glass; panes = G.panes; (g as any).vehicles = createVehicles(g); (g.vehicles as any).autoReset = false; if (!g.vehicles.player) g.vehicles.setPlayerCar('rivet'); v = g.vehicles.player; ev.on('smash', (e) => { if (e.type === PANE.type) smashed.push(e); });
  const S: any[] = [w, g.vehicles, P]; step = (n = 1) => { for (let i = 0; i < n; i++) { for (const s of S) s.fixedUpdate?.(1 / 60); physics.step(1 / 60); for (const s of S) s.postPhysics?.(1 / 60); time.now += 1 / 60; } }; step(2);
  // windows with a level run of 14 m in front of them and nothing on it
  good = panes.map((_, i) => i).filter((i) => { const p = panes[i], o = out(p); if (Math.abs(p.y) > 0.3) return false; for (const u of [-1.3, 0, 1.3]) { const l = left(p); if (physics.ray({ x: p.x + o.x * 14 + l.x * u, y: p.y + 0.9, z: p.z + o.z * 14 + l.z * u }, { x: -o.x, y: 0, z: -o.z }, 13.6, Layer.WORLD | Layer.PROP)) return false; } return !!physics.ray({ x: p.x + o.x * 14, y: p.y + 2, z: p.z + o.z * 14 }, { x: 0, y: -1, z: 0 }, 3, Layer.WORLD); });
});
/** Towards the street, and to the left of somebody who stands there and looks at the shop. */
const out = (p: Pane) => ({ x: -Math.sin(p.heading), z: -Math.cos(p.heading) }), left = (p: Pane) => ({ x: Math.cos(p.heading), z: -Math.sin(p.heading) });
const fresh = () => { P.restore(); smashed.length = 0; step(1); };
/** Drive at the middle of a window from `far` metres away; angle to the building line, 90 degrees = head on. */
function ram(p: Pane, deg: number, speed: number, seconds: number, far = 12, gas = 1): { slowest: number; way: number; trail: number[] } {
  fresh(); const a = (deg * Math.PI) / 180, o = out(p), l = left(p), dx = -l.x * Math.cos(a) - o.x * Math.sin(a), dz = -l.z * Math.cos(a) - o.z * Math.sin(a), x = p.x - dx * far, z = p.z - dz * far; g.vehicles.place(v, { x, y: w.groundY(x, z) + 0.1, z }, Math.atan2(-dx, -dz), speed, true); v.wrecked = false; v.health = 1;
  let slowest = 999; const trail: number[] = []; for (let i = 0; i < seconds * 60; i++) { v.input.throttle = gas; v.input.steer = 0; v.input.brake = 0; step(); slowest = Math.min(slowest, v.speed); if (i % 10 === 0) trail.push(v.pos.x, v.pos.z, v.speed); } return { slowest, way: Math.hypot(v.pos.x - x, v.pos.z - z), trail };
}

describe('shop windows', () => {
  test('there are hundreds, each at its own building line, and everybody knows them as shop windows', () => {
    console.log(`${panes.length} windows, ${good.length} with a free run in front`); expect(panes.length).toBeGreaterThan(600); expect(good.length).toBeGreaterThan(20); expect(PROPS[PANE.type].material).toBe('glass'); expect(PROPS[PANE.type].value).toBe(PANE.value);
    let wall = 0; for (const p of panes) { const o = out(p), h = g.physics.ray({ x: p.x + o.x * 1.6, y: p.y + 1.4, z: p.z + o.z * 1.6 }, { x: -o.x, y: 0, z: -o.z }, 2.4, Layer.WORLD); if (h && Math.abs(h.dist - 1.6) < 0.45) wall++; } console.log(`${wall} with the house right behind the glass`); expect(wall / panes.length).toBeGreaterThan(0.9);
  });
  test('head on at town speed: it bursts, once, and the player gets the credit', () => {
    const log: string[] = []; for (const i of pickSome(8)) { const p = panes[i]; ram(p, 90, 16, 1.2); log.push(`${p.x.toFixed(0)},${p.z.toFixed(0)}: ${smashed.length}`); expect(G.isBroken(i), log.at(-1)).toBe(true); expect(smashed.length).toBeGreaterThan(0); expect(smashed.length).toBeLessThan(4); expect(new Set(smashed.map((e) => e.instigator))).toEqual(new Set([1])); const e = smashed[0], o = out(p); expect(e.material).toBe('glass'); expect(e.big).toBe(true); expect((e.pos.x - p.x) * o.x + (e.pos.z - p.z) * o.z).toBeGreaterThan(0); } console.log(log.join(' | '));
  });
  test('sliding along a row of shops takes one window after the other', () => {
    const row = good.filter((i) => panes.filter((q) => Math.abs(q.heading - panes[i].heading) < 0.02 && ((q.x - panes[i].x) * -left(panes[i]).x + (q.z - panes[i].z) * -left(panes[i]).z) > 1 && Math.abs((q.x - panes[i].x) * out(panes[i]).x + (q.z - panes[i].z) * out(panes[i]).z) < 0.3 && Math.hypot(q.x - panes[i].x, q.z - panes[i].z) < 26).length >= 3).slice(0, 6), log: string[] = []; let best = 0, all = 0;
    for (const i of row) { const r = ram(panes[i], 14, 26, 1.6); best = Math.max(best, smashed.length); all += smashed.length; log.push(`${panes[i].x.toFixed(0)},${panes[i].z.toFixed(0)}: ${smashed.length} windows, slowest ${(r.slowest * 3.6).toFixed(0)} km/h`); } console.log(log.join('\n')); expect(row.length).toBeGreaterThan(2); expect(best).toBeGreaterThan(1); expect(all).toBeGreaterThan(row.length);
  });
  /** Windows where the three runs meet nothing but glass: bits of street furniture fly by dice, and this one compares two runs exactly. */
  const alone = (n: number): number[] => { const l: number[] = []; let other = 0; const off = g.events.on('smash', (e) => { if (e.type !== PANE.type && e.type !== HOLE.type && !PROPS[e.type]?.hung) other++; /* awnings that come off and holes in the wall never touch a car */ }); for (const i of good) { other = 0; for (const [deg, sp] of [[90, 18], [35, 24], [12, 30]] as const) ram(panes[i], deg, sp, 1.5); if (!other) l.push(i); if (l.length === n) break; } off(); return l; };
  test('a broken window holds nobody: the car moves exactly as it does along a plain wall', () => {
    let off = 0, hits = 0; const touch = (G as any).touch; for (const i of alone(4)) for (const [deg, sp] of [[90, 18], [35, 24], [12, 30]] as const) {
      const a = ram(panes[i], deg, sp, 1.5), n = smashed.length, c = g.physics.world.colliders.len(); (G as any).touch = () => {}; const b = ram(panes[i], deg, sp, 1.5); (G as any).touch = touch; hits += n; expect(smashed.length).toBe(0); expect(g.physics.world.colliders.len()).toBe(c); a.trail.forEach((x, k) => { off = Math.max(off, Math.abs(x - b.trail[k])); });
    } console.log(`largest difference in place or speed: ${off.toFixed(3)}`); expect(hits).toBeGreaterThan(8); expect(off).toBeLessThan(1); // two runs along the same plain wall already differ by up to 0.75: the solver remembers the run before
  });
  test('and it always gets away again: back a little, then forward to one side or the other', () => {
    const slow: string[] = []; for (const i of pickSome(20)) for (const deg of [90, 60]) { const p = panes[i]; let best = 0; for (const side of [1, -1]) { if (best > 6) break; ram(p, deg, 13, 0.9); expect(smashed.length, `${p.x.toFixed(0)},${p.z.toFixed(0)}`).toBeGreaterThan(0); v.wrecked = false; const x = v.pos.x, z = v.pos.z; for (let k = 0; k < 190; k++) { const back = k < 60; v.input.throttle = back ? 0 : 1; v.input.brake = back ? 1 : 0; v.input.steer = back ? -side * 0.6 : side; step(); best = Math.max(best, Math.hypot(v.pos.x - x, v.pos.z - z)); } } if (best < 6) slow.push(`${p.x.toFixed(0)},${p.z.toFixed(0)} at ${deg}: ${best.toFixed(1)} m`); } console.log('did not get away:', slow.join(' | ') || 'none'); expect(slow).toEqual([]);
  });
  test('the packed map of a release build knows all of them', () => {
    const live = buildMap(1203, [glasshouse]), want = live.b.panes, got = decodeMap(encodeMap(live, 'x')).b.panes; expect(want.length).toBeGreaterThan(600); expect(got.length).toBe(want.length); got.forEach((q, i) => { const p = want[i]; expect(Math.hypot(q.x - p.x, q.y - p.y, q.z - p.z), `${i}`).toBeLessThan(0.003); expect(Math.abs(q.heading - p.heading)).toBeLessThan(0.002); expect(Math.abs(q.w - p.w) + Math.abs(q.h - p.h)).toBeLessThan(0.003); expect([q.shop, q.hue]).toEqual([p.shop, p.hue]); });
  });
  test('leaning on it does nothing', () => { for (const i of pickSome(4)) { ram(panes[i], 90, 2, 1.4, 3.4, 0); expect(smashed.length).toBe(0); } });
  test('a wreck thrown at it breaks it, for whoever threw it', () => {
    fresh(); let n = 0; for (const i of pickSome(5)) { fresh(); const p = panes[i], o = out(p); g.vehicles.place(v, { x: p.x + o.x * 60, y: 60, z: p.z + o.z * 60 }, 0, 0, true); const t = g.vehicles.spawn('sedan', 'traffic', { x: p.x + o.x * 7, y: w.groundY(p.x + o.x * 7, p.z + o.z * 7) + 1, z: p.z + o.z * 7 }, p.heading + 1.2, { loose: true }); g.vehicles.wreck(t, 1, 'ram', 1.5); t.body.setLinvel({ x: -o.x * 17, y: 1.5, z: -o.z * 17 }, true); step(70); if (G.isBroken(i)) { n++; expect(smashed.every((e) => e.instigator === 1)).toBe(true); } g.vehicles.despawn(t); } expect(n).toBe(5);
  });
  test('a blast takes the windows round it, the near ones first, but not those that look the other way', () => {
    let first = 0; const booms: { pos: { x: number; z: number }; radius: number }[] = [], stop = g.events.on('explosion', (e) => booms.push(e)); // a blast may set off barrels, and those have windows of their own
    for (const i of pickSome(5)) { g.vehicles.place(v, { x: 0, y: 400, z: 0 }, 0, 0, true); fresh(); booms.length = 0; const p = panes[i], o = out(p), at = { x: p.x + o.x * 7, y: p.y + 0.6, z: p.z + o.z * 7 }, near = panes.map((_, k) => k).filter((k) => Math.hypot(panes[k].x - at.x, panes[k].z - at.z) < 40); g.physics.explode(at, 11, 14, 1); step(60); expect(G.isBroken(i)).toBe(true); first += smashed.length; for (const k of near) if (G.isBroken(k)) { const q = panes[k], u = out(q); expect(booms.some((e) => (e.pos.x - q.x) * u.x + (e.pos.z - q.z) * u.z > -1.1 && Math.hypot(q.x - e.pos.x, q.z - e.pos.z) < e.radius * PANE.reach + q.w / 2 + 1), `${q.x.toFixed(0)},${q.z.toFixed(0)}`).toBe(true); } } stop(); console.log(`${first} windows by 5 blasts`); expect(first).toBeGreaterThan(5);
    fresh(); const p = panes[good[0]], o = out(p); P.smashInRadius({ x: p.x - o.x * 5, y: p.y + 1, z: p.z - o.z * 5 }, 6, 20, 1); step(30); expect(G.isBroken(good[0])).toBe(false); // from inside the house
  });
  test('heavy wreckage breaks it, a flying hubcap does not', () => {
    for (const i of pickSome(3)) for (const [mass, want] of [[90, true], [5, false]] as const) { fresh(); const p = panes[i], o = out(p); P.debris('d_metal', { x: p.x + o.x * 5, y: p.y + 1.6, z: p.z + o.z * 5 }, { x: 0, y: 0, z: 0, w: 1 }, { x: -o.x * 20, y: 1, z: -o.z * 20 }, { x: 0, y: 0, z: 0 }, 1, { mass, half: { x: 0.4, y: 0.4, z: 0.4 } }); step(40); expect(G.isBroken(i)).toBe(want); if (want) expect(smashed[0].instigator).toBe(1); }
  });
  test('a restart mends all of them, and free roam remembers what was broken before a race', () => {
    ram(panes[good[3]], 90, 16, 1); g.physics.explode({ x: v.pos.x, y: 1, z: v.pos.z }, 10, 12, 1); g.vehicles.place(v, { x: 0, y: 60, z: 0 }, 0, 0, true); P.restore(); step(60); expect(G.gone.length).toBe(0); expect(panes.some((_, i) => G.isBroken(i))).toBe(false); // also the ones that were about to go
    ram(panes[good[3]], 90, 16, 1); const list = P.broken.slice(), n = G.gone.length; expect(n).toBeGreaterThan(0); expect(list.length).toBeGreaterThanOrEqual(n); expect(P.broken).toBe(P.broken); fresh(); P.clear(list); expect(G.gone.length).toBe(n); expect(G.isBroken(good[3])).toBe(true); expect(smashed.length).toBe(0); P.reset(); expect(P.broken.length).toBe(0); expect(G.isBroken(good[3])).toBe(false);
  });
  test('a restart in the middle of a blast: nothing breaks by itself afterwards', () => {
    g.vehicles.place(v, { x: 0, y: 400, z: 0 }, 0, 0, true); fresh(); const p = panes[good[0]], o = out(p); expect(G.blast({ x: p.x + o.x * 9, y: p.y + 0.6, z: p.z + o.z * 9 }, 11, 14, 1)).toBeGreaterThan(0); expect(P.broken.length).toBe(0); P.reset(); step(60); expect(smashed.length).toBe(0); expect(G.isBroken(good[0])).toBe(false);
  });
  test('the street that free roam notes is the one of this round, also when the round before broke as many things', () => {
    const at = { x: 0, y: 0, z: 0 }, round = (things: number[], window: number): number[] => { fresh(); for (const i of things) P.smash(i, at, 2, 1); void P.broken; G.smash(window, at, 10, 1); return P.broken.slice().sort((a, b) => a - b); };
    round([10, 11], good[1]); expect(round([200, 201], good[2])).toEqual([-1 - good[2], 200, 201]); fresh();
  });
});
const pickSome = (n: number): number[] => { const k = Math.max(1, Math.floor(good.length / n)); return good.filter((_, i) => i % k === 0).slice(0, n); };
