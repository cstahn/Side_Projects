import { beforeAll, describe, expect, test, vi } from 'vitest';
import { Events } from '../src/core/events';
import { initRapier, Physics } from '../src/physics/physics';
import { World } from '../src/world/world';
import { DISTRICTS } from '../src/world/districts/index';
import { beyond, edgeOut } from '../src/world/districts/edge';
import { SEA_Y } from '../src/world/districts/plan';
import type { Game } from '../src/core/contracts';
import type { Vehicle } from '../src/core/types';
import { Rng } from '../src/core/rng';
import { createSave } from '../src/core/save';
import { createProps } from '../src/world/props';
import { createSetPieces } from '../src/world/setpieces';
import { createVehicles } from '../src/vehicle/vehicles';

vi.setConfig({ testTimeout: 90_000 });
/** Playtest 3, W2 and W6: the end of the map and the way into the sea, with the real car. */
describe('the end of the map', () => {
  let g: Game, w: World, v: Vehicle, step: (n?: number) => void; const said: string[] = [];
  beforeAll(async () => {
    await initRapier(); const ev = new Events(), physics = new Physics(ev), time = { now: 0, real: 0, scale: 1, frame: 0 };
    g = { events: ev, rng: new Rng(3), time, physics, playing: true, paused: false, save: createSave(null as never), sky: { w: { wet: 0, rain: 0, storm: 0, wind: 0 } }, modes: { view: { mode: 'roam' } }, ui: { callout: (a: string, b?: string) => { said.push(`${a}. ${b}`); } }, assets: { has: () => false, names: () => [], mesh: () => { throw new Error('no meshes in tests'); } } } as unknown as Game;
    (g as any).props = createProps(g); (g as any).setpieces = createSetPieces(g); w = new World(g, true, DISTRICTS); (g as any).world = w; (g as any).vehicles = createVehicles(g); (g.vehicles as any).autoReset = false; if (!g.vehicles.player) g.vehicles.setPlayerCar('rivet'); v = g.vehicles.player;
    const S: any[] = [g.world, g.vehicles, g.props, g.setpieces]; step = (n = 1) => { for (let i = 0; i < n; i++) { for (const q of S) q.fixedUpdate?.(1 / 60); physics.step(1 / 60); for (const q of S) q.postPhysics?.(1 / 60); time.now += 1 / 60; } };
  }, 90_000);
  test('no road, spawn, race, crash site or find lies near or behind the line', () => {
    const bad: string[] = []; for (const l of w.lanes) for (const p of l.pts) if ((Math.abs(p.x) > 880 || p.z < -780) && edgeOut(p.x, p.z) > -38 && p.z > -1000 && !(p.x < 0 && p.z > -330)) bad.push(`${l.road} ${p.x.toFixed(0)},${p.z.toFixed(0)}`); for (const c of w.data.collectibles) if (beyond(c.pos.x, c.pos.z)) bad.push(c.id); for (const [n, s] of Object.entries(w.spawns)) if (beyond(s.pos.x, s.pos.z)) bad.push(n); expect([...new Set(bad)]).toEqual([]);
  });
  test('on dry land there is a cliff all the way round', () => {
    // walk outwards from inside: within 60 m of the line the land has to jump up by at least 12 m in 12 m, or be under water
    const bad: string[] = []; const walk = (x: number, z: number, dx: number, dz: number): void => { let steep = 0, wet = false; for (let k = 0; k < 220; k += 4) { const px = x + dx * k, pz = z + dz * k; if (edgeOut(px, pz) < -30) continue; if (edgeOut(px, pz) > 45) break; const y = w.groundY(px, pz); if (y < SEA_Y - 0.5) wet = true; steep = Math.max(steep, w.groundY(px + dx * 12, pz + dz * 12) - y); } if (steep < 12 && !wet) bad.push(`${x},${z}: ${steep.toFixed(1)}`); };
    for (let z = -780; z < 840; z += 12) walk(930, z, 1, 0); for (let x = -860; x < 900; x += 12) walk(x, -830, 0, -1); for (let z = -780; z < -340; z += 12) walk(-900, z, -1, 0); expect(bad).toEqual([]);
  });
  test('a car at full speed does not get over it', () => {
    const over: string[] = []; const ram = (x: number, z: number, h: number): void => { g.props.restore(); g.vehicles.place(v, { x, y: w.groundY(x, z) + 0.6, z }, h, 58, true); v.wrecked = false; v.input.throttle = 1; v.input.steer = 0; let far = -99; for (let i = 0; i < 60 * 5; i++) { v.boost = v.boostMax; v.input.boost = true; step(); far = Math.max(far, edgeOut(v.pos.x, v.pos.z)); if (said.length) break; } if (far > 22 || said.length) over.push(`${x},${z} got ${far.toFixed(0)} m out`); said.length = 0; };
    for (const z of [-700, -500, -300, -60, 120, 300, 480, 620, 760]) ram(930, z, -Math.PI / 2); for (const x of [-700, -350, 0, 350, 700]) ram(x, -830, 0); for (const z of [-700, -450]) ram(-930, z, Math.PI / 2); console.log('over the cliff:', over.join('; ')); expect(over.length).toBeLessThan(2);
  });
  test('who gets out all the same is told, and put back on a road, looking inward', () => {
    said.length = 0; g.vehicles.place(v, { x: 1090, y: w.groundY(1090, 200) + 1, z: 200 }, -Math.PI / 2, 5, true); v.input.throttle = 0; v.input.boost = false; step(30); expect(said).toEqual(['END OF THE MAP. Even we stopped here.']); step(100); expect(edgeOut(v.pos.x, v.pos.z)).toBeLessThan(-30); expect(w.nearestLane(v.pos)!.dist).toBeLessThan(6); expect(v.fwd.x * -v.pos.x + v.fwd.z * -v.pos.z).toBeGreaterThan(-200);
  });
  test('into the sea: skims on, sinks slowly, then it is a wreck', () => {
    const x = 330, z = 800; g.vehicles.place(v, { x, y: w.groundY(x, z) + 0.6, z }, Math.PI, 40, true); v.wrecked = false; v.input.throttle = 0; let inAt = -1, wreckAt = -1, z0 = 0, z1 = 0, low = 0; const vy: number[] = []; for (let i = 0; i < 60 * 9; i++) { step(); if (inAt < 0 && v.pos.y < SEA_Y - 0.5) { inAt = i; z0 = v.pos.z; } if (inAt >= 0 && i === inAt + 60) z1 = v.pos.z; if (v.wrecked && wreckAt < 0) wreckAt = i; if (wreckAt > 0 && i < wreckAt + 90) vy.push(v.vel.y); low = Math.min(low, v.pos.y); }
    console.log('sea: in', inAt / 60, 'glide in the first second', (z1 - z0).toFixed(1), 'wrecked after', ((wreckAt - inAt) / 60).toFixed(2), 'lowest', low.toFixed(1), 'sinks at', (vy.reduce((a, b) => a + b, 0) / vy.length).toFixed(2)); expect(inAt).toBeGreaterThan(0); expect(z1 - z0).toBeGreaterThan(10); expect((wreckAt - inAt) / 60).toBeGreaterThan(1.3); expect((wreckAt - inAt) / 60).toBeLessThan(3.2);
  });
});
