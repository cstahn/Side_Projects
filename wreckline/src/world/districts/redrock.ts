/**
 * REDROCK, the canyon at midnight. Moon, stars, red rock and a few warm lights a long way from anywhere.
 *
 *   redrock-roads.ts   every line: roads with heights, dirt cuts, river, mine
 *   redrock-land.ts    what the land looks like and the cliffs
 *   redrock-build.ts   everything that stands on it
 *   redrock-data.ts    crash sites, races, collectibles, places
 *   setpieces/redrock.ts   water tower, chimney, trestle
 */
import type { V3 } from '../../core/types';
import type { Rng } from '../../core/rng';
import { mat, type WorldBuilder } from '../builder';
import type { LaneGraph } from '../lanes';
import { paveRoads } from '../roads';
import '../propdefs-redrock';
import '../setpieces/redrock';
import type { DistrictModule } from './index';
import { Kit } from './kit';
import { AREAS } from './plan';
import { furnish } from './redrock-build';
import { redrockData, settleData } from './redrock-data';
import { at, buildRock, redrockLand } from './redrock-land';
import { redrockGraph, redrockSkyways, roadLine, TRESTLE } from './redrock-roads';

/** The gravel along the roads has the colour the land itself takes on beside asphalt (LAND in midnight.ts). */
const DUST = mat(0xa08367, { layer: 37, m: 3, col2: 0x7a5c44, gloss: 0.04 });
export function buildRedrock(b: WorldBuilder, g: LaneGraph, r: Rng): { steam: V3[] } {
  const kit = new Kit(b, r); paveRoads(b, g, { rnd: () => r.next(), only: (id) => id.startsWith('rk_'), node: (id) => /^rk[A-Z]$/.test(id), rural: DUST });
  buildRock(b); furnish(b, g, kit, r);
  // set pieces. Heading = the way they fall; the trestle's heading runs along the road below it
  b.anchor('watertower', 126, -652, Math.atan2(30, -20), 44, 14); b.anchor('chimney', 528, -579, Math.atan2(-42, -7), 46, 9);
  { const l = roadLine(g, 'rk_canyon'); let s = 0, best = 1e9; for (let q = 700; q < 1000; q += 0.5) { const p = at(l, q), d = Math.abs(p.x - TRESTLE.x); if (d < best) { best = d; s = q; } } const p = at(l, s); b.anchor('trestle', p.x, p.z, Math.atan2(-p.dx, -p.dz), TRESTLE.y - p.y, 13); }
  if (!b.spawns.start) b.spawn('start', 14, -468, -0.36); // only when we are built alone
  b.spawn('redrock', 40, -536, -0.36); b.spawn('motel', 100, -606, -0.2); b.spawn('quarry', 500, -551, -1.15); b.spawn('lookout', 232, -745, -Math.PI / 2);
  settleData(b.groundY); return { steam: kit.steam };
}
export const redrock: DistrictModule = { id: 'redrock', name: 'Redrock', area: AREAS.redrock, graph: redrockGraph, skyways: redrockSkyways, land: redrockLand, build: buildRedrock, data: redrockData };
