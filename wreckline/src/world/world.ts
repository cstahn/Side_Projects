/**
 * WORLD: builds the map and answers questions about it (ground height, nearest lane, safe reset places, traffic lights).
 *
 *   const world = createWorld(g)      // geometry, colliders, lamps, props. Needs g.gfx, g.physics, g.props (each optional in tests)
 *
 * Extra things beyond IWorld, for the owners of traffic, set pieces and effects:
 *   world.graph      LaneGraph (paths, junctions, turns)
 *   world.skyway     LaneGraph of the raised slip road (not used by traffic)
 *   world.anchors    where set pieces stand: { id, pos, heading (falls that way), length, halfWidth }
 *   world.steam      street vents that should breathe steam
 *   world.stats      build time, triangles, colliders
 */
import * as THREE from 'three';
import type { Game, IWorld, SpawnPoint } from '../core/contracts';
import type { DistrictId, Lane, RoadInfo, V3 } from '../core/types';
import { Rng } from '../core/rng';
import { WorldBuilder, type SetPieceAnchor } from './builder';
import { buildLaneGraph, type LaneGraph } from './lanes';
import { DISTRICTS, joinGraphs } from './districts/index';

/** Chunks whose edge is further away than this only draw their big shapes. Mirror and shadow passes never draw the small ones. */
const DETAIL = 80;
interface Chunk { mesh: THREE.Mesh; mass: number; full: number; box: THREE.Box3; far: boolean; near: boolean }

export interface BuiltMap { b: WorldBuilder; graph: LaneGraph; skyway: LaneGraph; steam: V3[]; ms: number }
/** Pure part: no renderer, no physics. Tests use this directly. */
export function buildMap(seed = 1203, districts = DISTRICTS): BuiltMap {
  const t0 = performance.now(), b = new WorldBuilder(), graph = buildLaneGraph(joinGraphs(districts.map((d) => d.graph()))), skyway = buildLaneGraph(joinGraphs(districts.flatMap((d) => (d.skyways ? [d.skyways()] : [])))), steam: V3[] = [];
  for (const { area: a } of districts) { b.bounds.minX = Math.min(b.bounds.minX, a.minX); b.bounds.maxX = Math.max(b.bounds.maxX, a.maxX); b.bounds.minZ = Math.min(b.bounds.minZ, a.minZ); b.bounds.maxZ = Math.max(b.bounds.maxZ, a.maxZ); }
  districts.forEach((d, i) => steam.push(...d.build(b, graph, new Rng(seed + i * 7919)).steam)); b.bakeGround(b.bounds);
  return { b, graph, skyway, steam, ms: performance.now() - t0 };
}

export class World implements IWorld {
  readonly id = 'world';
  readonly lanes: Lane[]; readonly roads: RoadInfo[]; readonly bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  readonly graph: LaneGraph; readonly skyway: LaneGraph; readonly anchors: SetPieceAnchor[]; readonly steam: V3[]; readonly spawns: Record<string, SpawnPoint>;
  readonly root = new THREE.Group(); readonly groundY: (x: number, z: number) => number;
  readonly stats = { ms: 0, buildMs: 0, triangles: 0, chunks: 0, colliders: 0, props: 0, lamps: 0 };
  private chunks: Chunk[] = [];

  constructor(private g: Partial<Game>) {
    const t0 = performance.now(), { b, graph, skyway, steam, ms } = buildMap();
    this.graph = graph; this.skyway = skyway; this.lanes = graph.lanes; this.roads = graph.roads; this.bounds = b.bounds; this.anchors = b.anchors; this.steam = steam; this.spawns = b.spawns; this.groundY = b.groundY;
    if (g.physics) this.stats.colliders = b.colliders(g.physics);
    if (g.props) b.placeProps(g as Game);
    if (g.gfx) {
      const gfx = g.gfx; this.root.name = 'world';
      for (const c of b.finish()) {
        const m = new THREE.Mesh(c.geometry, gfx.material(c.variant)); m.name = `${c.variant}${c.far ? '-far' : ''}`; m.matrixAutoUpdate = false; m.updateMatrix(); this.root.add(m);
        const k: Chunk = { mesh: m, mass: c.massCount, full: c.fullCount, box: c.geometry.boundingBox!, far: c.far, near: true }; this.chunks.push(k);
        if (k.full > k.mass) m.onBeforeRender = (_r, _s, cam, geo) => { geo.setDrawRange(0, k.near && cam === gfx.camera ? k.full : k.mass); };
        if (c.variant === 'world') { if (!c.far) gfx.castShadow(m); gfx.reflect(m); }
      }
      this.root.userData.tri = (m: THREE.Mesh) => { const c = this.chunks.find((q) => q.mesh === m); return c ? (c.near ? c.full : c.mass) : 0; }; gfx.scene.add(this.root); gfx.setLamps(b.lamps, this.bounds, this.groundY);
    }
    Object.assign(this.stats, { buildMs: ms, ms: performance.now() - t0, triangles: b.triangles, chunks: this.chunks.length, props: b.props.length, lamps: b.lamps.length }); b.release();
  }
  fixedUpdate(dt: number): void { this.graph.tick(dt); }
  update(): void {
    const cam = this.g.gfx?.camera.position; if (!cam) return;
    for (const c of this.chunks) { const b = c.box, dx = Math.max(b.min.x - cam.x, 0, cam.x - b.max.x), dz = Math.max(b.min.z - cam.z, 0, cam.z - b.max.z), lim = c.near ? DETAIL + 10 : DETAIL; c.near = !c.far && dx * dx + dz * dz < lim * lim; }
  }
  reset(): void { this.graph.time = 0; }

  spawn(name: string): SpawnPoint { const s = this.spawns[name] ?? this.spawns.start; return { pos: { ...s.pos }, heading: s.heading }; }
  /** The district whose area contains the point, otherwise the nearest one. */
  districtAt(x: number, z: number): DistrictId { let id: DistrictId = 'glasshouse', best = Infinity; for (const d of DISTRICTS) { const a = d.area, k = Math.hypot(Math.max(a.minX - x, 0, x - a.maxX), Math.max(a.minZ - z, 0, z - a.maxZ)); if (k < best) { best = k; id = d.id; } } return id; }
  nearestLane(p: V3, maxDist = 40): { lane: Lane; s: number; dist: number } | null { return this.graph.nearestLane(p, maxDist); }
  laneAt(lane: Lane, s: number, out: { pos: V3; dir: V3 }): void { this.graph.laneAt(lane, s, out); }
  resetPoint(p: V3, heading?: number): SpawnPoint {
    // on the raised road you go back onto the raised road, but never right at the broken end
    if (p.y > 4) { const n = this.skyway.nearestLane(p, 40); if (n) { const o = { pos: { x: 0, y: 0, z: 0 }, dir: { x: 0, y: 0, z: 0 } }; this.skyway.laneAt(n.lane, Math.max(6, Math.min(n.s, n.lane.len - 75)), o); if (Math.abs(o.pos.y - p.y) < 6) return { pos: o.pos, heading: Math.atan2(-o.dir.x, -o.dir.z) }; } }
    return this.graph.resetPoint(p, heading);
  }
  signal(group: number, phase: number): 'go' | 'slow' | 'stop' { return this.graph.signal(group, phase); }
}

export const createWorld = (g: Game): World => new World(g);
