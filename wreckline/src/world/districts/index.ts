/**
 * The list of districts that make up the map. To add one: write districts/<name>.ts with a road graph and a build function
 * (see glasshouse.ts), export a DistrictModule and add it here. Node and road ids must be unique across the whole map;
 * districts join up by using the same node id at their shared edge. World coordinates: glasshouse sits in the middle,
 * rustwater to the west and south-west, redrock to the north, candy coast to the east and south-east, all inside +-1000 m.
 */
import type { DistrictId, V3 } from '../../core/types';
import type { Rng } from '../../core/rng';
import type { WorldBuilder } from '../builder';
import type { LaneGraph, RoadGraphDef } from '../lanes';
import { glasshouse } from './glasshouse';

export interface Area { minX: number; maxX: number; minZ: number; maxZ: number }
export interface DistrictModule {
  id: DistrictId; name: string; area: Area;
  /** Roads that traffic uses. */ graph(): RoadGraphDef;
  /** Raised or secret roads without traffic, used for resets. */ skyways?(): RoadGraphDef;
  /** Geometry, colliders, lamps, props, anchors and spawns. `graph` holds the roads of the whole map. */
  build(b: WorldBuilder, graph: LaneGraph, r: Rng): { steam: V3[] };
}
export const DISTRICTS: DistrictModule[] = [glasshouse];

export const joinGraphs = (defs: RoadGraphDef[]): RoadGraphDef => {
  const nodes = new Map<string, RoadGraphDef['nodes'][number]>(); for (const d of defs) for (const n of d.nodes) nodes.set(n.id, { ...nodes.get(n.id), ...n });
  return { nodes: [...nodes.values()], roads: defs.flatMap((d) => d.roads), timing: defs[0]?.timing };
};
