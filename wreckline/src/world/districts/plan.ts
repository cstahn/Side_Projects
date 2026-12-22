/**
 * THE MASTER PLAN of Splinter Bay (docs/MAP-PLAN-v0.2.md). Owned by the lead. Every district builds on these fixed points.
 *
 *  - RING: the Wreckline, a closed fast road between downtown and the other districts. Its eight nodes are the ONLY places where
 *    districts touch the ring. A district joins it by using the node id as the end of one of its own roads.
 *  - BORDER: extra nodes where two districts meet directly. Both use the same id.
 *  - AREAS: who may build where. The ring owner also owns a strip of 30 m either side of the ring.
 *  - baseHeight(x, z): the lie of the land before roads are cut into it. Roads set their own height with `y` on nodes and points;
 *    the terrain bends to meet them.
 */
import type { DistrictId } from '../../core/types';

export const MAP = { minX: -1000, maxX: 1000, minZ: -1000, maxZ: 1000 } as const;
export const SEA_Y = -2;

export interface PlanNode { id: string; x: number; z: number; y: number }
/** The Wreckline, clockwise seen from above starting in the west. Closed. About 3.6 km. */
export const RING: readonly PlanNode[] = [
  { id: 'rW', x: -480, z: 40, y: 1 }, { id: 'rNW', x: -430, z: -320, y: 8 }, { id: 'rN', x: 0, z: -430, y: 16 }, { id: 'rNE', x: 430, z: -370, y: 24 },
  { id: 'rE', x: 560, z: 0, y: 18 }, { id: 'rSE', x: 480, z: 350, y: 6 }, { id: 'rS', x: 60, z: 450, y: 2 }, { id: 'rSW', x: -370, z: 390, y: 1 },
];
/** District to district, without the ring. */
export const BORDER: readonly PlanNode[] = [
  { id: 'bDocksCoast', x: -330, z: 640, y: 1 },   // Rustwater quay road meets the Candy Coast boulevard
  { id: 'bDocksRock', x: -700, z: -330, y: 6 },   // Rustwater river road meets Redrock
  { id: 'bRockHill', x: 760, z: -420, y: 46 },    // Redrock cliff road meets the Reservoir hill road
  { id: 'bHillCoast', x: 800, z: 420, y: 8 },     // the hill road comes down to the coast
];
export const NODE: Readonly<Record<string, PlanNode>> = Object.fromEntries([...RING, ...BORDER].map((n) => [n.id, n]));

export interface Rect { minX: number; maxX: number; minZ: number; maxZ: number }
export type RegionId = DistrictId | 'ring' | 'hill';
export const AREAS: Record<Exclude<RegionId, 'ring'>, Rect> = {
  glasshouse: { minX: -440, maxX: 520, minZ: -400, maxZ: 410 },   // everything inside the ring
  rustwater: { minX: -1000, maxX: -400, minZ: -330, maxZ: 1000 }, // west of the ring, down to the south-west corner (x < -330 below z = 420)
  redrock: { minX: -1000, maxX: 760, minZ: -1000, maxZ: -330 },   // north of the ring
  candy: { minX: -330, maxX: 1000, minZ: 380, maxZ: 1000 },       // south of the ring
  hill: { minX: 480, maxX: 1000, minZ: -420, maxZ: 420 },         // Reservoir hill, east of the ring
};
/** Which roads each region must provide so that the map joins up. */
export const LINKS: Record<Exclude<RegionId, 'ring'>, string[]> = {
  glasshouse: ['rW', 'rN', 'rE', 'rS', 'rNE', 'rSW'], rustwater: ['rW', 'rSW', 'rNW', 'bDocksCoast', 'bDocksRock'], redrock: ['rNW', 'rN', 'rNE', 'bDocksRock', 'bRockHill'], candy: ['rS', 'rSE', 'rSW', 'bDocksCoast', 'bHillCoast'], hill: ['rE', 'bRockHill', 'bHillCoast'],
};

const sm = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const bump = (x: number, z: number, cx: number, cz: number, r: number) => { const d = Math.hypot(x - cx, z - cz) / r; return d >= 1 ? 0 : (1 - d * d) ** 2; };
const wav = (x: number, z: number, f: number, p: number) => Math.sin(x * f + p) * Math.cos(z * f * 1.13 - p * 1.7);
/** Coast line: land is north of coastZ(x) and east of the west quay. Beach and harbour details belong to the districts. */
export const coastZ = (x: number): number => 850 + 26 * Math.sin(x * 0.0061) + 12 * Math.sin(x * 0.017 + 1.2);
export const quayX = -900;
export function baseHeight(x: number, z: number): number {
  // north: canyon country climbs away from the city
  const north = sm(-400, -760, z), roll = 9 * wav(x, z, 0.011, 0.4) + 5 * wav(x, z, 0.027, 2.1);
  let y = north * (44 + roll * 1.6) + sm(-330, -430, z) * 8;
  // mesas and rim mountains
  y += 46 * bump(x, z, -560, -860, 300) + 58 * bump(x, z, 180, -930, 330) + 40 * bump(x, z, 640, -800, 280) + 90 * sm(-900, -1000, z);
  // east: Reservoir hill, 78 m high
  y += 78 * sm(0, 1, bump(x, z, 800, 10, 400)) + 30 * sm(900, 1000, x) * sm(450, 200, z);
  // west: harbour basin, south: beach into the sea
  if (z > -330) y -= 6 * sm(quayX + 8, quayX - 8, x);
  y -= 9 * sm(coastZ(x) - 30, coastZ(x) + 40, z);
  return y;
}
