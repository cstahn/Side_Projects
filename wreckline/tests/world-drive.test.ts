/** Drives the real car with the real physics, traffic lights and breakable props through the real map. */
import { beforeAll, describe, expect, test, vi } from 'vitest';
import { Events } from '../src/core/events';
import { Rng } from '../src/core/rng';
import type { Game } from '../src/core/contracts';
import type { V3, Vehicle } from '../src/core/types';
import { createSave } from '../src/core/save';
import { initRapier, Physics } from '../src/physics/physics';
import { createProps } from '../src/world/props';
import { World } from '../src/world/world';
import { slipLine } from '../src/world/districts/glasshouse';
import { along, lengthOf } from '../src/world/roads';
import { createVehicles } from '../src/vehicle/vehicles';

vi.setConfig({ testTimeout: 90_000 }); // the build machine is often busy
let g: Game, ev: Events, step: (n?: number) => void, v: Vehicle; const smashed: string[] = [];
beforeAll(async () => {
  await initRapier(); ev = new Events(); const physics = new Physics(ev), time = { now: 0, real: 0, scale: 1, frame: 0 };
  g = { events: ev, rng: new Rng(3), time, physics, playing: true, paused: false, save: createSave(null as never), sky: { w: { wet: 0, rain: 0, storm: 0, wind: 0 } }, setpieces: { list: [], armed: null }, assets: { has: () => false, names: () => [], mesh: () => { throw new Error('no meshes in tests'); } } } as unknown as Game;
  (g as any).props = createProps(g); (g as any).world = new World(g); (g as any).vehicles = createVehicles(g); (g.vehicles as any).autoReset = false; if (!g.vehicles.player) g.vehicles.setPlayerCar('rivet'); v = g.vehicles.player; ev.on('smash', (e) => smashed.push(e.type));
  const S: any[] = [g.world, g.vehicles, g.props]; step = (n = 1) => { for (let i = 0; i < n; i++) { for (const s of S) s.fixedUpdate?.(1 / 60); physics.step(1 / 60); for (const s of S) s.postPhysics?.(1 / 60); time.now += 1 / 60; } };
}, 60_000);

interface Run { air: number; maxY: number; end: V3; top: number; slow: number; seconds: number; land: V3 | null; flipped: boolean; done: boolean }
/** Follow a line with gas down. `vmax` keeps corners sane. */
function drive(pts: V3[], v0: number, vmax: (s: number) => number, limit = 30, boost = false): Run {
  g.props.restore(); smashed.length = 0; const a = along(pts, 0.1), h = Math.atan2(-a.d.x, -a.d.z), y = pts[0].y; g.vehicles.place(v, { x: pts[0].x, y, z: pts[0].z }, h, v0, true); v.wrecked = false;
  const L = lengthOf(pts); let s = 0, air = 0, best = 0, land: V3 | null = null, slow = 1e9, top = 0, maxY = -9, t = 0, flying = false, done = false, flipped = false;
  for (; t < limit * 60; t++) {
    let bd = 1e9, bs = s; for (let q = Math.max(0, s - 4); q < Math.min(L, s + 60); q += 1) { const p = along(pts, q).p, d = Math.hypot(p.x - v.pos.x, p.z - v.pos.z); if (d < bd) { bd = d; bs = q; } } s = bs; if (s > L - 5) { done = true; break; }
    const look = along(pts, Math.min(L, s + 6 + v.speed * 0.32)).p, dx = look.x - v.pos.x, dz = look.z - v.pos.z, fwd = dx * v.fwd.x + dz * v.fwd.z, side = dx * v.right.x + dz * v.right.z, ang = Math.atan2(side, fwd), want = vmax(s);
    v.input.steer = Math.max(-1, Math.min(1, ang * 2.6)); v.input.throttle = v.speed < want ? 1 : 0; v.input.brake = v.speed > want + 4 ? 1 : 0; v.input.boost = boost && v.speed < want; v.input.drift = false; if (boost) v.boost = v.boostMax;
    step(); top = Math.max(top, v.speed); maxY = Math.max(maxY, v.pos.y); if (t > 40) slow = Math.min(slow, v.speed); if (v.up.y < 0.2) flipped = true;
    if (v.grounded === 0) { air += 1 / 60; if (air > 0.35) flying = true; } else { if (flying && !land) land = { ...v.pos }; best = Math.max(best, air); air = 0; }
  }
  return { air: best, maxY, end: { ...v.pos }, top, slow, seconds: t / 60, land, flipped, done };
}
const P = (...a: [number, number][]) => a.map(([x, z]) => ({ x, y: 0.05, z }));

describe('driving the map', () => {
  test('the first two seconds: cones and the noodle stall', () => { const r = drive([{ x: 8, y: 0.05, z: 178 }, { x: 9.2, y: 0.05, z: 126 }], 25, () => 40, 4); expect(r.seconds).toBeLessThan(2.4); expect(smashed).toContain('noodle_stall'); expect(smashed.filter((t) => t === 'cone').length).toBeGreaterThan(2); expect(r.slow).toBeGreaterThan(14); });
  test('up the ramp, round the Skyway and off the broken end onto the avenue', () => {
    const slip = slipLine(), line: V3[] = [{ x: -146, y: 0.05, z: 70 }, { x: -145, y: 0.05, z: 100 }, { x: -142, y: 0.05, z: 122 }, ...slip, { x: 0, y: 0, z: 40 }, { x: 0, y: 0, z: -40 }], r = drive(line, 24, (s) => (s < 220 ? 27 : 60), 34, true);
    expect(r.done, JSON.stringify(r)).toBe(true); expect(r.maxY).toBeGreaterThan(9); expect(r.air).toBeGreaterThan(0.9); expect(r.land!.z).toBeLessThan(112); expect(Math.abs(r.land!.x)).toBeLessThan(12); expect(r.flipped).toBe(false);
  });
  test.each([[26, false], [40, true]])('off the car park roof at %i m/s and out through the north gate', (v0, b) => { const r = drive([{ x: 94, y: 0.05, z: 108 }, { x: 94, y: 0.05, z: 60 }, { x: 94, y: 0, z: -40 }, { x: 94, y: 0, z: -112 }], v0 as number, () => 62, 14, b as boolean); expect(r.done, JSON.stringify(r)).toBe(true); expect(r.air).toBeGreaterThan(0.8); expect(r.flipped).toBe(false); expect(r.land!.z).toBeLessThan(8); });
  test('through the alley both ways', () => { const a = P([0, 54], [-58, 54], [-80, 64], [-140, 64]); let r = drive(a, 25, () => 26, 12); expect(r.done, JSON.stringify(r)).toBe(true); expect(r.slow).toBeGreaterThan(8); r = drive([...a].reverse(), 25, () => 26, 12); expect(r.done, JSON.stringify(r)).toBe(true); });
  test('across the plaza', () => { const r = drive(P([2, 10], [-19, -20], [-69, -94], [-78, -108]), 25, () => 34, 12); expect(r.done, JSON.stringify(r)).toBe(true); expect(r.slow).toBeGreaterThan(12); });
  test('through the car park at street level', () => { const r = drive(P([-6, 54], [146, 54]), 25, () => 34, 12); expect(r.done, JSON.stringify(r)).toBe(true); expect(r.slow).toBeGreaterThan(12); });
  test('over the palace terrace', () => { const r = drive(P([-82, -18], [-82, -92]), 24, () => 32, 8); expect(r.done, JSON.stringify(r)).toBe(true); expect(r.maxY).toBeGreaterThan(1.2); });
  test('a full lap of the outer streets without getting stuck', () => { const r = drive(P([2, 105], [120, 106], [146, 96], [152, 50], [146, 0], [144, -96], [128, -114], [0, -110], [-130, -107], [-148, -92], [-155, -48], [-142, 12], [-142, 96], [-126, 110], [-8, 112]), 20, () => 22, 90); expect(r.done, JSON.stringify(r)).toBe(true); expect(r.slow).toBeGreaterThan(6); });
});
