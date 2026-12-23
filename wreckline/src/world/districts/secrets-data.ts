/** SIX SECRET PLACES, the data: where they are and what the map calls them. What they look like is in secrets.ts. */
import type { V3 } from '../../core/types';
import type { Collectible, Landmark } from './data';
import { SHIP } from './rustwater-layout';

const PI = Math.PI, Q = PI / 2;
const find = (id: string, name: string, district: Collectible['district'], x: number, y: number, z: number, heading: number, width: number): Collectible => ({ id, kind: 'gate', pos: { x, y, z }, heading, width, name, district, secret: true });
const spotOf = (c: Collectible): Landmark => ({ id: 'lm-' + c.id, name: c.name!, at: { x: c.pos.x, z: c.pos.z, y: c.pos.y }, secret: true });

// ------------------------------------------------------------------ where they are
export const ARCH = { x: -134, z: 225.2, w: 24, l: 14 } as const, DEN = { x: 302, z: 438, w: 21, l: 16 } as const;
export const BARGE = { x: 60, w: 17, z0: 1003, z1: 1078, y: -0.2 } as const, HOUSE = { x0: 330, x1: 370, z: 496, w: 17, y: 4.6, lip: 303, h: 3.5, l: 17 } as const;
/** The gorge: from the edge of Cliff Road into the rock. */
export const GORGE: readonly V3[] = [[262, 69.8, -754], [257, 70.6, -766], [243, 71.8, -780], [231, 73, -795], [231, 74, -811], [243, 74.8, -824]].map(([x, y, z]) => ({ x, y, z })), CHAMBER = { x: 253, y: 75, z: -831, r: 13 } as const;
export const SECRETS = {
  glasshouse: [find('sec-arch', 'Arch 13', 'glasshouse', ARCH.x, 0.1, ARCH.z + 2, PI, 20)],
  rustwater: [find('sec-captain', "Captain's Garage", 'rustwater', SHIP.hold0 - 5, SHIP.deck, 200, Q, 15)],
  redrock: [find('sec-echo', 'Echo', 'redrock', 238, 74.6, -819, -0.75, 13)],
  candy: [find('sec-barge', 'Second Thoughts', 'candy', BARGE.x, BARGE.y, 1056, PI, BARGE.w)],
  ring: [find('sec-review', 'Under Review', 'glasshouse', DEN.x, 0, DEN.z - 3, 0, 18), find('sec-pent', 'Penthouse', 'candy', HOUSE.x0 + 16, HOUSE.y, HOUSE.z, -Q, HOUSE.w)],
} as const satisfies Record<string, readonly Collectible[]>;
export const secretPlaces = (k: keyof typeof SECRETS): Landmark[] => SECRETS[k].map(spotOf);
