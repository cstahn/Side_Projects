/**
 * CANDY COAST: an out-of-season seaside resort at midnight, one week before it is pulled down. South of the ring, down to the sea.
 *   candy-plan.ts    roads, heights, coordinates of everything big      candy-ground.ts  streets, kerbs, floors
 *   candy-town.ts    hotels, old town, storm drain, dodgem hall         candy-pier.ts    the pier and its fairground, the Long Plank
 *   candy-house.ts   the houses of the old town                     candy-shops.ts   their shop fronts, cafes, doors, awnings
 *   candy-life.ts    cinema, terraces, palm beds, parked things     ../propdefs-candy.ts   what of it breaks
 *   candy-beach.ts   promenade, beach, minigolf, lido, lighthouse       candy-data.ts    crash sites, races, collectibles, landmarks
 *   ../setpieces/candy.ts   the wheel, the cone, the decks
 */
import type { V3 } from '../../core/types';
import type { Rng } from '../../core/rng';
import '../propdefs-candy';
import '../setpieces/candy';
import { rect, type WorldBuilder } from '../builder';
import type { LaneGraph } from '../lanes';
import type { Terrain } from '../terrain';
import type { DistrictModule } from './index';
import { Kit } from './kit';
import { AREA, beachY, candyGraph, candyWays, TOWN, townY, WALL_Z } from './candy-plan';
import { groundwork } from './candy-ground';
import { town, TOWN_DRIVES, TOWN_HOLES } from './candy-town';
import { candyData, candyFinds } from './candy-data';
import { barge } from './secrets';
import { put } from './furniture';
import { Sweet } from './candy-build';
import { pier } from './candy-pier';
import { beach, beachLand } from './candy-beach';
import { shoreZ } from './candy-plan';
import { lampFamilies } from './neon';

function land(t: Terrain): void {
  t.shape((x, z, y) => { const k = Math.min(1, Math.max(0, (z - 700) / 60)), e = Math.min(1, Math.max(0, (x + 330) / 40)); return y + (beachY(x, z) - y) * k * e; }, { minX: -330, maxX: 1000, minZ: 700, maxZ: 1000 });
  t.floor(TOWN, (x, z) => (z > WALL_Z - 3 ? beachY(x, Math.max(z, WALL_Z + 2)) : townY(z)));
  t.surf((x, z) => z > 772 && z < shoreZ(x) + 40, 'sand', { rect: { minX: -330, maxX: 1000, minZ: 760, maxZ: 930 } }); beachLand(t);
  for (const id of ['cblvd', 'csalt', 'ctaffy', 'cparade']) t.road(id, { raised: false }); t.road('cgate', { raised: true, blend: 1 }); t.road('cpierw', { raised: true }); t.road('cpiere', { raised: true });
}
/** Ways that the street furniture must leave open: x, z, width, depth. */
const CLEAR: [number, number, number, number][] = [...TOWN_DRIVES.map((d) => [d.x, d.z, d.r * 2 + 2, d.r * 2 + 6] as [number, number, number, number]), [139, 616, 11, 130], [139, 762, 26, 34], [60, 776, 20, 20], [262, 772, 56, 14], [40, 798, 70, 44], [-27.5, 772, 63, 13], [134, 772, 36, 13]];
function build(b: WorldBuilder, g: LaneGraph, r: Rng): { steam: V3[] } {
  const kit = new Kit(b, r), p0 = b.props.length, l0 = b.lamps.length;
  groundwork(b, g, { rnd: () => r.next(), drives: TOWN_DRIVES, holes: [...TOWN_HOLES, { x0: TOWN[0][0], x1: TOWN[1][0], z0: WALL_Z, z1: 789 }], pave: () => Sweet.promenade });
  for (const [x, z, w, d] of CLEAR) b.clearZone(rect(x - w / 2, z - d / 2, x + w / 2, z + d / 2));
  town(b, g, kit, r); pier(b, g, kit); beach(b, g, kit, r); barge(b, kit);
  for (const c of candyFinds) { const h = c.heading ?? 0; if (c.kind === 'billboard') put(b, 'billboard_small', c.pos.x, c.pos.z, h, { y: c.pos.y }); else if (c.kind === 'gate') { const n = Math.floor((c.width ?? 8) / 2.5); for (let i = 0; i < n; i++) { const o = (i - (n - 1) / 2) * 2.55; put(b, 'fence_wood', c.pos.x + Math.cos(h) * o, c.pos.z - Math.sin(h) * o, h, { y: c.pos.y }); } } }
  /* new white lamps on the boulevard and the parade, orange ones in the old town and on the shore */ lampFamilies(b, p0, l0, (x, z, y) => { const n = g.nearestLane({ x, y, z }, 24, undefined, true); return { old: !n || !['cblvd', 'cparade', 'cgate'].includes(n.lane.road), road: n?.lane.road }; });
  b.spawn('candy', -96, 759, -Math.PI / 2, 4); b.spawn('candy-pier', 62, 836 - 24, Math.PI, 4.4); b.spawn('candy-town', -120, 620.5, -Math.PI / 2); b.spawn('candy-beach', -150, 824, -Math.PI / 2);
  return { steam: kit.steam };
}
export const candy: DistrictModule = { id: 'candy', name: 'Candy Coast', area: AREA, graph: candyGraph, skyways: candyWays, land, build, data: candyData };
