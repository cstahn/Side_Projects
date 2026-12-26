/**
 * A small synthetic city with the REAL physics, vehicles, traffic and score modules. For tests and tuning only; the game never imports it.
 * Streets are a grid of 20 m roads with solid buildings between them, so a missed corner really hurts.
 */
import { Events } from '../core/events';
import { Rng } from '../core/rng';
import { Layer, type Game, type Standing } from '../core/contracts';
import type { V3, Vehicle } from '../core/types';
import { createSave } from '../core/save';
import { initRapier, Physics } from '../physics/physics';
import { createScore } from '../score/score';
import { createTraffic, type Traffic } from '../traffic/traffic';
import { createVehicles, type Vehicles } from '../vehicle/vehicles';
import { buildLaneGraph, type LaneGraph, type RoadGraphDef } from '../world/lanes';
import { courseFromGraph, type Course, type CourseSpec } from './course';

export function city(n = 5, gap = 170, lanes = 2): RoadGraphDef {
  const nodes = [], roads = [];
  for (let i = 0; i < n; i++) for (let k = 0; k < n; k++) nodes.push({ id: `n${i}_${k}`, x: i * gap, z: k * gap, signal: true });
  for (let i = 0; i < n; i++) {
    roads.push({ id: `av${i}`, name: `Avenue ${i}`, district: 'glasshouse' as const, lanes, path: Array.from({ length: n }, (_, k) => `n${i}_${k}`) });
    roads.push({ id: `st${i}`, name: `Street ${i}`, district: 'glasshouse' as const, lanes, path: Array.from({ length: n }, (_, k) => `n${k}_${i}`) });
  }
  return { nodes, roads };
}
/** A loop with six kinds of corner, long and short straights, and an alley cut through one block. About 1.9 km. */
export const LOOP: CourseSpec = {
  id: 'bench-loop', name: 'Bench Loop', laps: 3, via: ['n0_0', 'n0_3', 'n1_3', 'n1_2', 'n2_2', 'n2_4', 'n4_4', 'n4_1', 'n3_1', 'n3_0'], start: 90,
  shortcuts: [{ id: 'alley', name: 'Laundry Alley', risk: 0.55, kind: 'alley', half: 4.5, points: [{ x: 340, z: 420 }, { x: 347, z: 505 }, { x: 372, z: 590 }, { x: 425, z: 640 }, { x: 500, z: 670 }, { x: 560, z: 680 }] }],
};
/** 1.8 km, eight corners, a diagonal alley that cuts off the longest one. Needs a 4 x 4 grid of 150 m blocks: bench({ ...SHORT }). */
export const SHORT: { n: number; gap: number; course: CourseSpec } = { n: 4, gap: 150, course: {
  id: 'bench-short', name: 'Short Loop', laps: 3, via: ['n0_0', 'n0_2', 'n1_2', 'n1_3', 'n3_3', 'n3_1', 'n2_1', 'n2_0'], start: 80,
  shortcuts: [{ id: 'dogleg', name: 'Dogleg Alley', risk: 0.5, kind: 'alley', half: 4.8, points: [{ x: 312, z: 449 }, { x: 338, z: 438 }, { x: 372, z: 410 }, { x: 410, z: 372 }, { x: 438, z: 338 }, { x: 449, z: 312 }] }],
} };
export interface BenchOpts { seed?: number; density?: number; wet?: number; def?: RoadGraphDef; course?: CourseSpec | null; blocks?: boolean; playerAt?: { pos: V3; heading: number }; score?: boolean; gap?: number; n?: number }
export interface Bench { g: Game; events: Events; graph: LaneGraph; course: Course; traffic: Traffic; vehicles: Vehicles; player: Vehicle; step(n?: number, each?: () => void): void; add(sys: { fixedUpdate?(dt: number): void; postPhysics?(dt: number): void }): void; ms: { rivals: number; steps: number; /** ms of rival logic in every step; use the median, other programs disturb the mean */ each: number[] }; now(): number; standings?: Standing[] }

export async function bench(o: BenchOpts = {}): Promise<Bench> {
  await initRapier(); const n = o.n ?? 5, gap = o.gap ?? 170, def = o.def ?? city(n, gap), graph = buildLaneGraph(def), course = courseFromGraph(graph, o.course ?? LOOP);
  const events = new Events(), rng = new Rng(o.seed ?? 11), physics = new Physics(events), time = { now: 0, real: 0, scale: 1, frame: 0 }, R = physics.R, solid = physics.groups(Layer.WORLD, Layer.ALL);
  const ground = physics.world.createCollider(R.ColliderDesc.cuboid(4000, 1, 4000).setTranslation(0, -1, 0).setCollisionGroups(solid)); physics.tag(ground, { kind: 'world', surface: 'asphalt' });
  if (o.blocks !== false) {
    const box = (x0: number, x1: number, z0: number, z1: number) => { const c = physics.world.createCollider(R.ColliderDesc.cuboid((x1 - x0) / 2, 12, (z1 - z0) / 2).setTranslation((x0 + x1) / 2, 12, (z0 + z1) / 2).setCollisionGroups(solid)); physics.tag(c, { kind: 'world', surface: 'wall' }); };
    const e = 13.5; // kerb at 10 m, pavement 3.5 m, then buildings
    for (let i = -1; i < n; i++) for (let k = -1; k < n; k++) {
      const x0 = i < 0 ? -40 : i * gap + e, x1 = i === n - 1 ? i * gap + 40 : i < 0 ? -e : (i + 1) * gap - e, z0 = k < 0 ? -40 : k * gap + e, z1 = k === n - 1 ? k * gap + 40 : k < 0 ? -e : (k + 1) * gap - e;
      const cut = (o.course === undefined ? LOOP : o.course)?.shortcuts?.find((c) => c.points!.some((p) => p.x > x0 && p.x < x1 && p.z > z0 && p.z < z1)); if (cut) alley(box, cut.points!.map((p) => [p.x, p.z] as [number, number]), (cut.half ?? 5) + 0.9, x0, x1, z0, z1); else { box(x0 + 6, x1 - 6, z0, z1); box(x0, x1, z0 + 6, z1 - 6); } // corners cut off, as the kerbs are
    }
  }
  physics.step(1 / 60);
  const world = { id: 'world', lanes: graph.lanes, roads: graph.roads, bounds: graph.bounds, spawn: () => ({ pos: { x: 0, y: 0, z: 0 }, heading: 0 }), groundY: () => 0, districtAt: () => 'glasshouse',
    nearestLane: (p: V3, m?: number) => graph.nearestLane(p, m), laneAt: graph.laneAt.bind(graph), resetPoint: (p: V3, h?: number) => graph.resetPoint(p, h), signal: (a: number, b: number) => graph.signal(a, b) };
  const g = { events, rng, time, physics, world, playing: true, paused: false, save: createSave(null as never), sky: { w: { wet: o.wet ?? 0, rain: 0, storm: 0 } }, props: { defs: {} }, setpieces: { list: [], armed: null }, rivals: { list: [] }, powerups: { held: () => null, active: () => null }, modes: { view: { mode: 'race' } }, ui: { tag() {}, callout() {} }, audio: { play() {} }, fx: { burst() {} }, camera: { mode: 'chase' }, input: { pressed: () => false } } as unknown as Game & Record<string, unknown>;
  const vehicles = createVehicles(g); (g as any).vehicles = vehicles; vehicles.autoReset = false; const traffic = createTraffic(g); (g as any).traffic = traffic; traffic.density = o.density ?? 0;
  const player = vehicles.player, at = o.playerAt ?? { pos: { x: -300, y: 0, z: -300 }, heading: 0 }; vehicles.place(player, at.pos, at.heading, 0, true); const score = createScore(g); (g as any).score = score; score.reset!();
  const extra: { fixedUpdate?(dt: number): void; postPhysics?(dt: number): void }[] = [];
  const b: Bench = {
    g, events, graph, course, traffic, vehicles, player, ms: { rivals: 0, steps: 0, each: [] }, now: () => time.now, add: (s) => { extra.push(s); },
    step(k = 1, each) {
      for (let i = 0; i < k; i++) {
        const dt = 1 / 60; graph.tick(dt); if (traffic.density > 0) traffic.fixedUpdate(dt); let t = performance.now(); for (const s of extra) s.fixedUpdate?.(dt); let used = performance.now() - t;
        for (const v of vehicles.list) if (v.kind !== 'traffic') v.wetGrip = 1 - 0.35 * (o.wet ?? 0);
        vehicles.fixedUpdate!(dt); physics.step(dt); t = performance.now(); for (const s of extra) s.postPhysics?.(dt); used += performance.now() - t; b.ms.rivals += used; b.ms.each.push(used); vehicles.postPhysics!(dt); if (o.score !== false) score.postPhysics!(dt); if (traffic.density > 0) traffic.update(); time.now += dt; b.ms.steps++; each?.();
      }
    },
  };
  return b;
}
/** A block with an alley through it: solid apart from a lane along P. */
function alley(box: (a: number, b: number, c: number, d: number) => void, P: [number, number][], half: number, x0: number, x1: number, z0: number, z1: number): void {
  const q = 3, free = (x: number, z: number) => { let d = 1e9; for (let i = 0; i + 1 < P.length; i++) { const [ax, az] = P[i], [bx, bz] = P[i + 1], dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz))); d = Math.min(d, Math.hypot(x - ax - dx * t, z - az - dz * t)); } return d < half + q * 0.7; };
  for (let z = z0; z < z1; z += q) { let from = -1; for (let x = x0; x <= x1; x += q) { const f = x + q > x1 || free(x + q / 2, z + q / 2); if (!f && from < 0) from = x; if (f && from >= 0) { box(from, x, z, Math.min(z1, z + q)); from = -1; } } }
}
