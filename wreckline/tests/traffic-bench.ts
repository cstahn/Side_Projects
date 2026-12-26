/** Shared test bench: a synthetic city with the real physics, the real vehicles module and the real lane graph. Not a test itself. */
import { Events } from '../src/core/events';
import { Rng } from '../src/core/rng';
import { Layer, type Game } from '../src/core/contracts';
import type { V3, Vehicle } from '../src/core/types';
import { initRapier, Physics } from '../src/physics/physics';
import { createVehicles } from '../src/vehicle/vehicles';
import { buildLaneGraph, type GraphLane, type LaneGraph, type RoadGraphDef } from '../src/world/lanes';
import { createTraffic, type Traffic } from '../src/traffic/traffic';

export function cityGrid(n = 4, gap = 150, lanes = 2, signal = true): RoadGraphDef {
  const nodes = [], roads = [];
  for (let i = 0; i < n; i++) for (let k = 0; k < n; k++) nodes.push({ id: `n${i}_${k}`, x: i * gap, z: k * gap, signal });
  for (let i = 0; i < n; i++) {
    roads.push({ id: `av${i}`, name: `Avenue ${i}`, district: 'glasshouse' as const, lanes, path: Array.from({ length: n }, (_, k) => `n${i}_${k}`) });
    roads.push({ id: `st${i}`, name: `Street ${i}`, district: 'glasshouse' as const, lanes, path: Array.from({ length: n }, (_, k) => `n${k}_${i}`) });
  }
  return { nodes, roads };
}
export interface Bench {
  g: Game; graph: LaneGraph; traffic: Traffic; player: Vehicle; events: Events; now(): number;
  step(n?: number, each?: () => void): void; onDrive: ((dt: number) => void) | null;
}
export async function bench(def: RoadGraphDef, o: { seed?: number; blocks?: { x: number; z: number; hx: number; hz: number }[]; player?: V3; heading?: number; density?: number; wet?: number } = {}): Promise<Bench> {
  await initRapier();
  const events = new Events(), rng = new Rng(o.seed ?? 7), physics = new Physics(events), graph = buildLaneGraph(def), time = { now: 0, real: 0, scale: 1, frame: 0 }, R = physics.R;
  // Hills: the ground follows the roads (level junctions, banked bends) and the height function everywhere else.
  const at = { pos: { x: 0, y: 0, z: 0 }, dir: { x: 0, y: 0, z: 0 } }, H = def.height && ((x: number, z: number) => { const n = graph.nearestLane({ x, y: def.height!(x, z), z }, 16); if (!n) return def.height!(x, z); graph.laneAt(n.lane, n.s, at); return at.pos.y; }); let shape = R.ColliderDesc.cuboid(3000, 1, 3000).setTranslation(0, -1, 0);
  if (H) { // hills: a real triangle surface under the roads
    const B = graph.bounds, c = 3, x0 = B.minX - 40, z0 = B.minZ - 40, nx = Math.ceil((B.maxX - x0 + 40) / c), nz = Math.ceil((B.maxZ - z0 + 40) / c), v = new Float32Array((nx + 1) * (nz + 1) * 3), t = new Uint32Array(nx * nz * 6);
    for (let i = 0, k = 0; i <= nz; i++) for (let j = 0; j <= nx; j++) { const x = x0 + j * c, z = z0 + i * c; v[k++] = x; v[k++] = H(x, z); v[k++] = z; }
    for (let i = 0, k = 0; i < nz; i++) for (let j = 0; j < nx; j++) { const a = i * (nx + 1) + j, b = a + nx + 1; t[k++] = a; t[k++] = b; t[k++] = a + 1; t[k++] = a + 1; t[k++] = b; t[k++] = b + 1; }
    shape = R.ColliderDesc.trimesh(v, t);
  }
  const ground = physics.world.createCollider(shape.setCollisionGroups(physics.groups(Layer.WORLD, Layer.ALL))); physics.tag(ground, { kind: 'world', surface: 'asphalt' });
  for (const b of o.blocks ?? []) { const c = physics.world.createCollider(R.ColliderDesc.cuboid(b.hx, 15, b.hz).setTranslation(b.x, 15, b.z).setCollisionGroups(physics.groups(Layer.WORLD, Layer.ALL))); physics.tag(c, { kind: 'world', surface: 'wall' }); }
  physics.step(1 / 60);
  const world = { id: 'world', lanes: graph.lanes, roads: graph.roads, bounds: graph.bounds, spawn: () => ({ pos: { x: 0, y: 0, z: 0 }, heading: 0 }), groundY: (x: number, z: number) => H?.(x, z) ?? 0, districtAt: () => 'glasshouse',
    nearestLane: (p: V3, m?: number) => graph.nearestLane(p, m), laneAt: graph.laneAt.bind(graph), resetPoint: (p: V3, h?: number) => graph.resetPoint(p, h), signal: (a: number, b: number) => graph.signal(a, b) };
  const g = { events, rng, time, physics, world, sky: { w: { wet: o.wet ?? 0 } } } as unknown as Game & { vehicles: unknown; traffic: unknown };
  const vehicles = createVehicles(g); (g as any).vehicles = vehicles; const traffic = createTraffic(g); (g as any).traffic = traffic; if (o.density !== undefined) traffic.density = o.density;
  vehicles.autoReset = false; const player = vehicles.player; vehicles.place(player, o.player ?? { x: 75, y: 0, z: 75 }, o.heading ?? 0, 0, true);
  const b: Bench = {
    g, graph, traffic, player, events, now: () => time.now, onDrive: null,
    step(n = 1, each) { for (let i = 0; i < n; i++) { const dt = 1 / 60; graph.tick(dt); traffic.fixedUpdate(dt); b.onDrive?.(dt); vehicles.fixedUpdate!(dt); physics.step(dt); vehicles.postPhysics!(dt); traffic.update(); time.now += dt; each?.(); } },
  };
  return b;
}
export const blocksOf = (n = 4, gap = 150) => { const a = []; for (let i = 0; i < n - 1; i++) for (let k = 0; k < n - 1; k++) a.push({ x: (i + 0.5) * gap, z: (k + 0.5) * gap, hx: gap / 2 - 16, hz: gap / 2 - 16 }); return a; };

/** How deep two cars overlap on the ground plane (separating axis test), 0 = not at all. */
export function overlap(a: Vehicle, b: Vehicle): number {
  const dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z, ra = Math.hypot(a.def.half.x, a.def.half.z), rb = Math.hypot(b.def.half.x, b.def.half.z);
  if (dx * dx + dz * dz > (ra + rb) ** 2 || Math.abs(a.pos.y - b.pos.y) > 2) return 0; let least = 1e9;
  for (const ax of [a.fwd, a.right, b.fwd, b.right]) {
    const l = Math.hypot(ax.x, ax.z) || 1, x = ax.x / l, z = ax.z / l, p = (v: Vehicle) => Math.abs(v.fwd.x * x + v.fwd.z * z) * v.def.half.z + Math.abs(v.right.x * x + v.right.z * z) * v.def.half.x;
    least = Math.min(least, p(a) + p(b) - Math.abs(dx * x + dz * z)); if (least <= 0) return 0;
  }
  return least;
}
export type { GraphLane };
