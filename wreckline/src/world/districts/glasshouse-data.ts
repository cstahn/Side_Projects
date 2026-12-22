/**
 * What Glasshouse offers the rules: races, finds, named places. The four crash sites live in src/modes/crash/sites-glasshouse.ts.
 * Ids of collectibles are stored in saves: never rename or reuse them. tests/district-glasshouse.test.ts checks every place on the real map.
 */
import type { Collectible, DistrictData } from './data';

const D = 'glasshouse' as const, at = (x: number, y: number, z: number) => ({ x, y, z }), Q = Math.PI / 2;
/** Every gate stands where its entry says: glasshouse.ts puts the breakable double gates there from this list. */
export const FINDS: Collectible[] = [
  { id: 'bb-glass-01', kind: 'billboard', pos: at(14.6, 0.1, -52), district: D },
  { id: 'bb-glass-02', kind: 'billboard', pos: at(-140.4, 0.1, -30), district: D },
  { id: 'bb-glass-03', kind: 'billboard', pos: at(75, 7.5, 21), district: D },
  { id: 'bb-glass-04', kind: 'billboard', pos: at(113, 7.5, 21), district: D },
  { id: 'gate-glass-01', kind: 'gate', pos: at(17, 0.1, -48), heading: Q, width: 10, name: 'Site Gate West', district: D },
  { id: 'gate-glass-02', kind: 'gate', pos: at(94, 0.1, -21), heading: 0, width: 10, name: 'Site Gate South', district: D },
  { id: 'gate-glass-03', kind: 'gate', pos: at(130, 0.1, -55), heading: Q, width: 10, name: 'Site Gate East', district: D },
  { id: 'gate-glass-04', kind: 'gate', pos: at(94, 0.1, -86), heading: 0, width: 10, name: 'Site Gate North', district: D },
  { id: 'gate-glass-05', kind: 'gate', pos: at(94, 0.1, 92), heading: 0, width: 8, name: 'Roof, No Exit', district: D },
  { id: 'jump-glass-01', kind: 'jump', pos: at(0, 9.2, 138.5), heading: 0, radius: 16, air: 0.9, name: 'Unfinished Business', district: D },
];
export const glasshouseData: DistrictData = { sites: [], races: [], collectibles: FINDS, landmarks: [] };
