/**
 * The collectibles of the first district, until the world module hands over a list in `world.data.collectibles` (that one wins; the lead may simply move this list there).
 * Ids are stored in saves: never rename or reuse them. tests/tasks-finds.test.ts checks every place against the real map.
 */
import type { Collectible } from './collect';

const D = 'glasshouse' as const, at = (x: number, y: number, z: number) => ({ x, y, z });
export const GLASSHOUSE_FINDS: readonly Collectible[] = [
  { id: 'bb-glass-01', kind: 'billboard', pos: at(14.6, 0.1, -52), district: D },
  { id: 'bb-glass-02', kind: 'billboard', pos: at(-140.4, 0.1, -30), district: D },
  { id: 'bb-glass-03', kind: 'billboard', pos: at(75, 7.5, 21), district: D },
  { id: 'bb-glass-04', kind: 'billboard', pos: at(113, 7.5, 21), district: D },
  // building-site and yard fences: smash through any panel near the spot
  { id: 'gate-glass-01', kind: 'gate', pos: at(17, 0.1, -48), heading: Math.PI / 2, width: 10, district: D },
  { id: 'gate-glass-02', kind: 'gate', pos: at(94, 0.1, -21), heading: 0, width: 10, district: D },
  { id: 'gate-glass-03', kind: 'gate', pos: at(130, 0.1, -55), heading: Math.PI / 2, width: 10, district: D },
  { id: 'gate-glass-04', kind: 'gate', pos: at(94, 0.1, -86), heading: 0, width: 10, district: D },
  { id: 'gate-glass-05', kind: 'gate', pos: at(94, 0.1, 92), heading: 0, width: 8, district: D },
  { id: 'jump-glass-01', kind: 'jump', pos: at(0, 9.2, 138.5), heading: 0, radius: 16, air: 0.9, name: 'Unfinished Business', district: D },
];
