/**
 * The list of districts that make up the map. To add one: write districts/<name>.ts with a road graph and a build function
 * (see glasshouse.ts), export a DistrictModule and add it here. Node and road ids must be unique across the whole map;
 * districts join up by using the same node id at their shared edge. Who sits where: docs/MAP-PLAN-v0.2.md.
 */
import type { DistrictId, V3 } from '../../core/types';
import type { Rng } from '../../core/rng';
import type { WorldBuilder } from '../builder';
import type { LaneGraph, RoadGraphDef } from '../lanes';
import type { Terrain } from '../terrain';
import { candy } from './candy';
import { glasshouse } from './glasshouse';
import { hill } from './hill';
import { redrock } from './redrock';
import { ring } from './ring';
import { rustwater } from './rustwater';
import type { DistrictData } from './data';
import type { RegionId } from './plan';

export interface Area { minX: number; maxX: number; minZ: number; maxZ: number }
export interface DistrictModule {
  id: RegionId; name: string; area: Area;
  /** For regions that are not one of the four districts (ring, hill): whose light, music and counts they use. */ home?: DistrictId;
  /** Roads that traffic uses. */ graph(): RoadGraphDef;
  /** Raised or secret roads without traffic, used for resets. */ skyways?(): RoadGraphDef;
  /** Shape the land before anything is built: pads, floors, holes, dirt tracks. See the top of terrain.ts. */ land?(t: Terrain): void;
  /** Geometry, colliders, lamps, props, anchors and spawns. `graph` holds the roads of the whole map. */
  build(b: WorldBuilder, graph: LaneGraph, r: Rng): { steam: V3[] };
  /** Crash sites, races, collectibles, landmarks. */ data?: DistrictData;
}
export const DISTRICTS: DistrictModule[] = [glasshouse, ring, hill, candy, rustwater, redrock];

export const joinGraphs = (defs: RoadGraphDef[]): RoadGraphDef => {
  const nodes = new Map<string, RoadGraphDef['nodes'][number]>(); for (const d of defs) for (const n of d.nodes) { const o = nodes.get(n.id); if (o && Math.hypot(o.x - n.x, o.z - n.z) > 1) console.warn(`joinGraphs: two districts use node id "${n.id}" for different places`); nodes.set(n.id, { ...o, ...n }); }
  return { nodes: [...nodes.values()], roads: defs.flatMap((d) => d.roads), timing: defs[0]?.timing };
};
