/** Holes in ordinary houses: when they come, that they are always in the wall of a house and never in a kerb, a tree or the air, that there are never too many, and that restart, free roam and replay know them. */
import { beforeAll, describe, expect, test, vi } from 'vitest';
import type { Game } from '../src/core/contracts';
import { Layer } from '../src/core/contracts';
import type { SmashEvent, V3, Vehicle } from '../src/core/types';
import { Events } from '../src/core/events';
import { Rng } from '../src/core/rng';
import { createSave } from '../src/core/save';
import { initRapier, Physics } from '../src/physics/physics';
import { Tape } from '../src/replay/tape';
import { createHarm } from '../src/world/harm';
import { createProps, type Props } from '../src/world/props';
import { World } from '../src/world/world';
import { glasshouse } from '../src/world/districts/glasshouse';
import { ring } from '../src/world/districts/ring';
import { HOLE, type Hole, type ShopGlass } from '../src/world/shopglass';
import { createVehicles } from '../src/vehicle/vehicles';

vi.setConfig({ testTimeout: 120_000, hookTimeout: 120_000 });
interface Spot { x: number; z: number; nx: number; nz: number; foot: number; k: number }
let g: Game, v: Vehicle, w: World, P: Props, G: ShopGlass, step: (n?: number) => void, spots: Spot[] = []; const smashed: SmashEvent[] = [];
beforeAll(async () => {
  await initRapier(); const ev = new Events(), physics = new Physics(ev), time = { now: 0, real: 0, scale: 1, frame: 0 };
  g = { events: ev, rng: new Rng(3), time, physics, playing: true, paused: false, save: createSave(null as never), sky: { w: { wet: 0, rain: 0, storm: 0, wind: 0 } }, assets: { has: () => false, names: () => [], mesh: () => { throw new Error('no meshes in tests'); } } } as unknown as Game;
  P = createProps(g) as Props; (g as any).props = P; w = new World(g, true, [ring, glasshouse]); (g as any).world = w; G = w.glass; (g as any).vehicles = createVehicles(g); (g.vehicles as any).autoReset = false; if (!g.vehicles.player) g.vehicles.setPlayerCar('rivet'); v = g.vehicles.player; (g as any).harm = createHarm(g); ev.on('smash', (e) => { if (e.type === HOLE.type) smashed.push(e); });
  const S: any[] = [w, g.vehicles, P, g.harm]; step = (n = 1) => { for (let i = 0; i < n; i++) { for (const s of S) s.fixedUpdate?.(1 / 60); physics.step(1 / 60); for (const s of S) s.postPhysics?.(1 / 60); time.now += 1 / 60; } }; step(2);
  // walls beside the streets that have room for a large one, found from the lanes
  const o = { pos: { x: 0, y: 0, z: 0 }, dir: { x: 0, y: 0, z: 0 } }; for (const l of w.lanes) for (let s = 8; s < l.len - 8; s += 9) { w.laneAt(l, s, o); if (Math.abs(w.groundY(o.pos.x, o.pos.z) - o.pos.y) > 1) continue; for (const e of [1, -1]) { const f = (G as any).face(o.pos.x, o.pos.y + 1, o.pos.z, -o.dir.z * e, o.dir.x * e, 20); if (f && (G as any).fit(f, [HOLE.large], -1) && spots.every((q) => Math.hypot(q.x - f.x, q.z - f.z) > 3)) spots.push({ x: f.x, z: f.z, nx: f.nx, nz: f.nz, foot: f.foot, k: (w as any).glass.looks[f.look - 1].k }); } }
});
const fresh = (): void => { P.restore(); smashed.length = 0; g.vehicles.place(v, { x: 0, y: 400, z: 0 }, 0, 0, true); v.wrecked = false; v.health = 1; g.harm.reset?.(); step(1); };
/** What the eye would check: the wall of a house right behind every bit of its edge, and the street (or more wall) under it. */
function sound(h: Hole): void {
  const nx = -Math.sin(h.heading), nz = -Math.cos(h.heading), where = `${h.x.toFixed(0)},${h.z.toFixed(0)}`; for (const u of [-0.5, -0.25, 0, 0.25, 0.5]) for (const t of h.up ? [0, 0.5, 1] : [0.3, 0.6, 1]) { const a = u * (h.w + 0.3), x = h.x + nz * a, z = h.z - nx * a, r = g.physics.ray({ x: x + nx * 0.6, y: h.y + h.h * t, z: z + nz * 0.6 }, { x: -nx, y: 0, z: -nz }, 1, Layer.WORLD); expect(r?.ref?.kind === 'world' && !!r.ref.look, where).toBe(true); expect(Math.abs(r!.dist - 0.6), where).toBeLessThan(0.06); }
  const y = w.groundY(h.x + nx * 0.5, h.z + nz * 0.5); if (h.up) expect(h.y - y, where).toBeGreaterThan(2); else expect(Math.abs(h.y - y), where).toBeLessThan(0.2);
  for (const p of G.panes) if (Math.abs((p.x - h.x) * nx + (p.z - h.z) * nz) < 1 && Math.abs(p.y - h.y) < 8) { const a = Math.abs((p.x - h.x) * nz - (p.z - h.z) * nx); expect(a >= (p.w + h.w) / 2 - 0.01 || h.y > p.y + p.h - 0.01 || p.y > h.y + h.h - 0.01, `${where} over a window ${JSON.stringify([a, p, h])}`).toBe(true); }
}
const some = (n: number, k?: number): Spot[] => { const L = spots.filter((s) => k === undefined || s.k === k), e = Math.max(1, Math.floor(L.length / n)); return L.filter((_, i) => i % e === 0).slice(0, n); };
/** Straight into the wall, from 7 m away. */
const ram = (s: Spot, speed: number, frames = 60): void => { const x = s.x + s.nx * 7, z = s.z + s.nz * 7; g.vehicles.place(v, { x, y: w.groundY(x, z) + 0.1, z }, Math.atan2(s.nx, s.nz), speed, true); v.wrecked = false; v.health = 1; for (let i = 0; i < frames; i++) { v.input.throttle = 0; v.input.steer = 0; step(); } };

describe('a hole', () => {
  test('there are walls enough for it, of every kind', () => { const k = [0, 0, 0, 0]; for (const s of spots) k[s.k]++; console.log(`${spots.length} places beside the streets of the inner city: brick ${k[0]}, plaster ${k[1]}, concrete ${k[2]}, metal and glass ${k[3]}`); expect(spots.length).toBeGreaterThan(100); for (const n of k) expect(n).toBeGreaterThan(3); });
  test('a car leaves one from 14 m/s on, a large one from 22 m/s on, and none when it only bumps into the wall', () => {
    let small = 0, large = 0; const L = some(8); for (const s of L) { fresh(); ram(s, 11); expect(G.holes.length, `${s.x | 0},${s.z | 0}`).toBe(0); fresh(); ram(s, 18); if (G.holes[0]?.w === HOLE.small[0]) small++; expect(G.holes.length).toBeLessThan(3); G.holes.forEach(sound); fresh(); ram(s, 32); if (G.holes[0]?.w === HOLE.large[0]) large++; G.holes.forEach(sound); if (G.holes.length) { expect(smashed.length).toBe(G.holes.length); expect(smashed[0].instigator).toBe(1); expect(smashed[0].value).toBe(HOLE.value); } }
    console.log(`${small} small and ${large} large ones in ${L.length} runs each (street furniture slows the others)`); expect(small).toBeGreaterThan(L.length / 2); expect(large).toBeGreaterThan(L.length / 2);
  });
  test('the wall stays solid: the car stops as it always did, and the hole holds nobody', () => {
    const real = G.hole; for (const s of some(4)) { const run = (on: boolean): number[] => { fresh(); (G as any).hole = on ? real : () => false; ram(s, 30, 50); return [(v.pos.x - s.x) * s.nx + (v.pos.z - s.z) * s.nz, v.speed]; }, n = g.physics.world.colliders.len(), a = run(true), b = run(false); (G as any).hole = real; expect(a[0]).toBeGreaterThan(0.8); expect(Math.abs(a[0] - b[0])).toBeLessThan(0.8); expect(g.physics.world.colliders.len()).toBe(n); }
  });
  test('4,000 shots in all directions from all streets: every hole is in the wall of a house, none in a kerb, a tree, a rail or the air', () => {
    fresh(); const r = new Rng(5), o = { pos: { x: 0, y: 0, z: 0 }, dir: { x: 0, y: 0, z: 0 } }; let made = 0, up = 0; g.vehicles.place(v, { x: 0, y: 40, z: 0 }, 0, 0, true); const eye = HOLE.near; (HOLE as any).near = 1e9;
    for (let i = 0; i < 4000; i++) { const l = w.lanes[r.int(0, w.lanes.length - 1)]; w.laneAt(l, r.range(0, l.len), o); const a = r.range(0, 6.283), dx = Math.sin(a), dz = Math.cos(a), q: V3 = { x: o.pos.x, y: o.pos.y + r.range(0.4, 9), z: o.pos.z }, hit = g.physics.ray(q, { x: dx, y: 0, z: dz }, 40, Layer.WORLD), at = hit ? { ...hit.point } : { x: q.x + dx * 9, y: q.y, z: q.z + dz * 9 }; if (G.hole(at, { x: dx, y: 0, z: dz }, i % 2 ? 1 : 0, 25, { x: dx * 9, y: 0, z: dz * 9 }, 1)) { made++; const h = G.holes.at(-1)!; if (h.up) up++; sound(h); if (made % 40 === 0) P.restore(); } }
    (HOLE as any).near = eye; console.log(`${made} holes, ${up} of them high up`); expect(made).toBeGreaterThan(80); expect(up).toBeGreaterThan(20);
  });
  test('trees, lamps, rails and houses that fall get none', () => { fresh(); (HOLE as any).near = 1e9; for (const s of some(5)) { const x = s.x + s.nx * 5, z = s.z + s.nz * 5; expect(G.hole({ x, y: s.foot + 1, z }, { x: s.nz, y: 0, z: -s.nx }, 1, 30, { x: 0, y: 0, z: 0 }, 1)).toBe(false); expect(G.hole({ x, y: s.foot + 1, z }, { x: 0, y: -1, z: 0 }, 1, 30, { x: 0, y: 0, z: 0 }, 1)).toBe(false); } (HOLE as any).near = 190; expect(G.holes.length).toBe(0); });
  test('never two in the same place', () => { fresh(); const s = some(1)[0], hit = (): boolean => { g.vehicles.place(v, { x: s.x + s.nx * 20, y: 30, z: s.z + s.nz * 20 }, 0, 0, true); return G.hole({ x: s.x, y: s.foot + 0.8, z: s.z }, { x: -s.nx, y: 0, z: -s.nz }, 1, 30, { x: 0, y: 0, z: 0 }, 1); }; for (let i = 0; i < 9; i++) hit(); for (const a of G.holes) for (const b of G.holes) if (a !== b) expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan((a.w + b.w) / 2); expect(G.holes.length).toBeLessThan(4); });
});
describe('blasts and weapons', () => {
  test('a big blast tears a large one at the street and two higher up; a small one a small one; a bang without power none', () => {
    let huge = 0, high = 0, small = 0; const L = some(10); for (const s of L) { const at = { x: s.x + s.nx * 3.5, y: s.foot + 0.6, z: s.z + s.nz * 3.5 }, near = (): void => { fresh(); g.vehicles.place(v, { x: s.x + s.nx * 30, y: 60, z: s.z + s.nz * 30 }, 0, 0, true); };
      near(); G.blast(at, 14, 14, 1); G.holes.forEach(sound); expect(G.holes.length).toBeLessThan(4); if (G.holes.some((h) => h.w >= HOLE.large[0])) huge++; high += G.holes.filter((h) => h.up).length; near(); G.blast(at, 7, 10, 1); G.holes.forEach(sound); expect(G.holes.length).toBeLessThan(2); small += G.holes.length; near(); G.blast(at, 4.5, 6, 1); expect(G.holes.length).toBe(0); near(); G.blast({ ...at, x: at.x + s.nx * 9, z: at.z + s.nz * 9 }, 7, 10, 1); expect(G.holes.length).toBe(0); }
    console.log(`${huge} large, ${high} high up, ${small} small after ${L.length} blasts of each kind`); expect(huge).toBeGreaterThan(6); expect(high).toBeGreaterThan(6); expect(small).toBeGreaterThan(6);
  });
  test('a weapon that hits a wall says so and leaves one', () => { let n = 0; const L = some(6); for (const s of L) { fresh(); g.vehicles.place(v, { x: s.x + s.nx * 30, y: 60, z: s.z + s.nz * 30 }, 0, 0, true); expect(g.harm.hit({ x: s.x + s.nx * 0.2, y: s.foot + 1, z: s.z + s.nz * 0.2 }, { x: -s.nx, y: 0, z: -s.nz }, 14, 1, { kind: 'rocket' })).toBe('wall'); n += G.holes.length; G.holes.forEach(sound); } expect(n).toBeGreaterThan(4); });
});
describe('how many, and for how long', () => {
  const at = (s: Spot): boolean => { g.vehicles.place(v, { x: s.x + s.nx * 12, y: s.foot + 40, z: s.z + s.nz * 12 }, 0, 0, true); return G.hole({ x: s.x, y: s.foot + 0.8, z: s.z }, { x: -s.nx, y: 0, z: -s.nz }, 0, 16, { x: 0, y: 0, z: 0 }, 1); };
  test('at most 96: the oldest one far away makes room, those near by stay', () => { fresh(); let n = 0; for (const s of spots) if (at(s)) n++; console.log(`${n} torn, ${G.holes.length} there`); expect(n).toBeGreaterThan(110); expect(G.holes.length).toBe(HOLE.most); expect(G.gone.length).toBe(HOLE.most); expect(P.broken.length).toBeGreaterThanOrEqual(HOLE.most); const me = v.pos, first = G.holes.filter((h) => Math.hypot(h.x - me.x, h.z - me.z) < 60).length; expect(first).toBeGreaterThan(0); expect(new Set(G.holes.map((h) => h.id)).size).toBe(HOLE.most); });
  test('a restart closes them, and free roam finds its own again after a race that made others', () => {
    fresh(); const L = some(12); for (const s of L.slice(0, 6)) at(s); const was = G.holes.map((h) => [h.x, h.z, h.w]), list = P.broken.slice(); expect(was.length).toBeGreaterThan(4); fresh(); expect(G.holes.length).toBe(0); expect(P.broken.length).toBe(0); for (const s of L.slice(6)) at(s); fresh(); P.clear(list); expect(G.holes.map((h) => [h.x, h.z, h.w])).toEqual(was); expect(smashed.length).toBe(0); P.clear(list); expect(G.holes.length).toBe(was.length); P.reset(); expect(G.holes.length).toBe(0);
  });
  test('the replay shows them in the order in which they came, also when an old one made room meanwhile', () => {
    fresh(); for (const s of spots) { if (G.holes.length >= HOLE.most - 2) break; at(s); } const t = new Tape(g), rest = spots.filter((s) => G.holes.every((h) => Math.hypot(h.x - s.x, h.z - s.z) > 9)); (g as any).replay = { tape: t }; t.clear(); const was = t.glassWas; expect(was).toBe(HOLE.most - 2); let n = 0; for (const s of rest.slice(0, 5)) { if (at(s)) n++; for (let i = 0; i < 20; i++) t.step(); } (g as any).replay = undefined; expect(n).toBeGreaterThan(3);
    expect(t.glassF.length + t.glassWas).toBe(G.gone.length); expect(t.glassF.length).toBe(n); for (let i = 1; i < n; i++) expect(t.glassF[i]).toBeGreaterThan(t.glassF[i - 1]); // so many are drawn at note f: the first glassWas of the mesh and those up to f, and the mesh is in the same order as `gone`
  });
});
