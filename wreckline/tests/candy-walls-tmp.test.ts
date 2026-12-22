/** Temporary (candy): where can a car get under the land? */
import { beforeAll, expect, test, vi } from 'vitest';
import { Events } from '../src/core/events';
import { Rng } from '../src/core/rng';
import type { Game } from '../src/core/contracts';
import type { V3, Vehicle } from '../src/core/types';
import { createSave } from '../src/core/save';
import { initRapier, Physics } from '../src/physics/physics';
import { createProps } from '../src/world/props';
import { createSetPieces } from '../src/world/setpieces';
import { createVehicles } from '../src/vehicle/vehicles';
import { buildMap, type BuiltMap } from '../src/world/world';
import { candy } from '../src/world/districts/candy';
import { beachY } from '../src/world/districts/candy-plan';
vi.setConfig({ testTimeout: 900_000 });
let map: BuiltMap, g: Game, v: Vehicle, step: () => void;
beforeAll(async () => {
  await initRapier(); const ev = new Events(); map = buildMap(1203, [candy]); const ph = new Physics(ev), time = { now: 0, real: 0, scale: 1, frame: 0 }; map.terrain.colliders(ph); map.b.colliders(ph);
  const world = { lanes: map.graph.lanes, roads: map.graph.roads, groundY: map.b.groundY, terrain: map.terrain, anchors: map.b.anchors, nearestLane: (p: V3, m?: number) => map.graph.nearestLane(p, m), laneAt: () => {}, resetPoint: (p: V3) => map.graph.resetPoint(p), signal: () => 'go' };
  g = { events: ev, rng: new Rng(3), time, physics: ph, world, playing: true, paused: false, save: createSave(null as never), sky: { w: { wet: 0, rain: 0, storm: 0, wind: 0 } }, assets: { has: () => false, names: () => [] } } as unknown as Game;
  (g as any).props = createProps(g); (g as any).setpieces = createSetPieces(g); map.b.placeProps(g); (g as any).vehicles = createVehicles(g); (g.vehicles as any).autoReset = false; if (!g.vehicles.player) g.vehicles.setPlayerCar('rivet'); v = g.vehicles.player; void (g.setpieces as any).list;
  const S: any[] = [g.vehicles, g.props, g.setpieces]; step = () => { for (const s of S) s.fixedUpdate?.(1 / 60); ph.step(1 / 60); for (const s of S) s.postPhysics?.(1 / 60); time.now += 1 / 60; time.frame++; }; step();
}, 300_000);
test('sweep', () => {
  // aim points along the sea wall, the ramps, the golf deck and the pier, hit from the beach side
  const A: [number, number, string][] = []; for (let x = -262; x <= 560; x += 8) A.push([x, 779, 'wall']); for (const x of [-60, -45, -38, -22, -10, 0, 6, 114, 120, 210, 218, 236, 288, 431, 449, -245, -223, -184]) for (const z of [779, 788, 797, 806]) A.push([x, z, 'corner']); for (let z = 700; z <= 776; z += 12) { A.push([-267, z, 'west end']); A.push([563, z, 'east end']); }
  const bad = new Map<string, number>(); let n = 0, t0 = performance.now(); const list: string[] = [];
  A.forEach(([ax, az, what], i) => { for (let k = 0; k < 6; k++) {
    const sp = 20 + ((i * 7 + k * 13) % 41), a = what === 'west end' ? Math.PI / 2 + (k - 2.5) * 0.35 : what === 'east end' ? -Math.PI / 2 + (k - 2.5) * 0.35 : (k - 2.5) * 0.52, dx = Math.sin(a), dz = Math.cos(a), d = 14; // from the south, up to 75 degrees to either side
    const x = ax + dx * d, z = az + dz * d; const y = map.b.groundY(x, z); if (y < -1.9) continue; n++;
    g.vehicles.place(v, { x, y: y + 0.15, z }, Math.atan2(dx, dz), sp, true); v.wrecked = false; Object.assign(v.input, { steer: 0, throttle: 1, brake: 0, drift: false, boost: false }); g.props.restore();
    for (let t = 0; t < 75; t++) { step(); const p = v.pos, town = p.x > -265.5 && p.x < 561.5 && p.z < 777 && p.z > 536, floor = town ? map.b.groundY(p.x, p.z) - 1.6 : beachY(p.x, p.z) - 1.2; if (p.y < floor && !(Math.abs(p.x - 214) < 4.4)) { const key = `${what} ${Math.round(ax / 8) * 8},${az}`; bad.set(key, (bad.get(key) ?? 0) + 1); list.push(`${what} aim ${ax},${az} angle ${(a * 57.3).toFixed(0)} v ${sp} -> ${p.x.toFixed(0)}, ${p.y.toFixed(1)}, ${p.z.toFixed(0)}`); break; } }
  } });
  console.log(`${n} runs in ${((performance.now() - t0) / 1000).toFixed(0)} s, under the land: ${list.length}\n` + list.slice(0, 60).join('\n')); console.log([...bad].map(([k, c]) => `${k} x${c}`).join(' | ')); expect(n).toBeGreaterThan(100);
  const T = new Map<string, number>(); for (const p of map.b.props) T.set(p.type, (T.get(p.type) ?? 0) + 1); console.log(map.b.props.length, [...T].sort((a, b) => b[1] - a[1]).map(([k, c]) => `${k} ${c}`).join(', '), map.b.triangles, 'tris', map.b.colliderDefs.length);
  const h = (x: number, z: number) => map.b.groundY(x, z).toFixed(1); for (const x of [-290, -270, -267, -265, 561, 563, 566, 580]) console.log(x, [640, 700, 720, 740, 760, 770, 777, 785, 800].map((z) => `${z}:${h(x, z)}`).join(' '));
});
