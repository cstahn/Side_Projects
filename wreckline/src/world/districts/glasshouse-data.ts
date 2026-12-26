/**
 * What Glasshouse offers the rules: races, finds, named places. The four crash sites live in src/modes/crash/sites-glasshouse.ts, the first
 * downtown races in src/modes/races.ts.
 * Ids of collectibles are stored in saves: never rename or reuse them. tests/district-glasshouse.test.ts checks every place on the real map.
 */
import { secretPlaces, SECRETS } from './secrets-data';
import type { At, Collectible, DistrictData, Landmark, RaceDef } from './data';
import { DOWNHILL, LONGDECK, onHill, OVERKILL, ROOFS, smooth, SUB } from './glasshouse-plan';

const D = 'glasshouse' as const, PI = Math.PI, Q = PI / 2, at = (x: number, y: number, z: number) => ({ x, y, z }), long = smooth(LONGDECK, 72);
/** glasshouse.ts builds from this list: a double gate at every gate, a small billboard at every billboard that has a heading. y = floor there. */
export const FINDS: Collectible[] = [
  { id: 'bb-glass-01', kind: 'billboard', pos: at(14.6, 0.1, -52), district: D },
  { id: 'bb-glass-02', kind: 'billboard', pos: at(-140.4, 0.1, -30), district: D },
  { id: 'bb-glass-03', kind: 'billboard', pos: at(75, 7.5, 21), district: D },
  { id: 'bb-glass-04', kind: 'billboard', pos: at(113, 7.5, 21), district: D },
  { id: 'bb-glass-05', kind: 'billboard', pos: at(-190, ROOFS.y2, 246), heading: PI, district: D }, // second roof
  { id: 'bb-glass-06', kind: 'billboard', pos: at(322, 0.2, 10), heading: -Q, district: D }, // landing strip
  { id: 'bb-glass-07', kind: 'billboard', pos: at(343, 0.05, 223), heading: PI, district: D }, // rail yard, behind the jump
  { id: 'bb-glass-08', kind: 'billboard', pos: at(SUB.x + 9, SUB.y + 0.55, -50), heading: PI, district: D }, // Lost Property station
  { id: 'bb-glass-09', kind: 'billboard', pos: at(105, 3.4, -238), heading: 0, district: D }, // the atrium
  { id: 'bb-glass-10', kind: 'billboard', pos: at(+long.x.toFixed(1), +long.y.toFixed(2), +(long.z + 3.6).toFixed(1)), heading: -Q, district: D }, // service road
  { id: 'gate-glass-01', kind: 'gate', pos: at(17, 0.1, -48), heading: Q, width: 10, name: 'Site Gate West', district: D },
  { id: 'gate-glass-02', kind: 'gate', pos: at(94, 0.1, -21), heading: 0, width: 10, name: 'Site Gate South', district: D },
  { id: 'gate-glass-03', kind: 'gate', pos: at(130, 0.1, -55), heading: Q, width: 10, name: 'Site Gate East', district: D },
  { id: 'gate-glass-04', kind: 'gate', pos: at(94, 0.1, -86), heading: 0, width: 10, name: 'Site Gate North', district: D },
  { id: 'gate-glass-05', kind: 'gate', pos: at(94, 0.1, 92), heading: 0, width: 8, name: 'Roof, No Exit', district: D },
  { id: 'gate-glass-06', kind: 'gate', pos: at(ROOFS.x, 0.1, -84), heading: 0, width: 9, name: 'Brick Court', district: D },
  { id: 'gate-glass-07', kind: 'gate', pos: at(-350, 0.1, -70), heading: Q, width: 9, name: 'Mattress Depot', district: D },
  { id: 'gate-glass-08', kind: 'gate', pos: at(-205, 0.1, -303), heading: 0, width: 9, name: 'Stage Door', district: D },
  { id: 'gate-glass-09', kind: 'gate', pos: at(-24, 0.1, 270), heading: Q, width: 9, name: 'Soup Lane', district: D },
  { id: 'gate-glass-10', kind: 'gate', pos: at(330, 0.1, 106), heading: 0, width: 9, name: 'Goods Only', district: D },
  { id: 'jump-glass-01', kind: 'jump', pos: at(0, 9.2, 138.5), heading: 0, radius: 16, air: 0.9, name: 'Unfinished Business', district: D },
  { id: 'jump-glass-02', kind: 'jump', pos: at(ROOFS.x, ROOFS.yLip, ROOFS.lip), heading: PI, radius: 14, air: 0.75, name: 'Over the Row', district: D },
  { id: 'jump-glass-03', kind: 'jump', pos: at(330, 3.1, 195), heading: PI, radius: 14, air: 0.75, name: 'Mind the Buffers', district: D },
];

// ------------------------------------------------------------------ races
const cp = (name: string, x: number, z: number, o: { y?: number; radius?: number } = {}): At & { name: string; radius?: number } => ({ name, x, z, ...o }), hq = onHill(OVERKILL.s);
export const RACES: RaceDef[] = [
  { id: 'glass-humps', name: 'Three Hump Hill', blurb: 'Down Fountain Avenue, round the whole of downtown, and again. The sign is loose. Somebody said so.', type: 'circuit', district: D, laps: 2, level: 2, rivals: 5, traffic: 0.55, hour: 0, weather: 'clear', start: { x: 236, z: -249, heading: -Q + 0.16 },
    checkpoints: [cp('Paperclip Point', 373.7, -225), cp('Touchdown', 292, -14.5, { radius: 16 }), cp('Fountain Cross', 14, 318), cp('Chimney & Canal', -308, 126), cp('The Grand Pause', -152, -268), cp('Paperclip Street', 178, -258)], breaker: { setPiece: 'overkill', name: 'Overkill & Sons' } },
  { id: 'glass-curtain', name: 'Curtain Call', blurb: 'From the ring to the red carpet. The doors close at midnight. It is midnight.', type: 'sprint', district: D, laps: 1, level: 3, rivals: 5, traffic: 0.6, hour: 23.8, weather: 'cloudy', later: { at: 40, weather: 'rain' }, start: { x: 35, z: 384, heading: 0.32 },
    checkpoints: [cp('Skyway Foot', 0, 111), cp('Night Market', -236, 118), cp('Lumen West', -318, 33), cp('Halogen West', -240, -109), cp('Four Ways', 0, 0), cp('Northgate', 0, -150), cp('The Grand Pause', -152, -268)] },
  { id: 'glass-errands', name: 'Lunch Break', blurb: 'Seven errands, one hour, no parking. Pick your own order and leave a crumb trail.', type: 'scramble', district: D, laps: 1, level: 4, rivals: 5, traffic: 0.6, hour: 12.5, weather: 'clear', start: { x: 226, z: 97, heading: Q },
    checkpoints: [cp('The Atrium', 94, -190), cp('Night Market', -236, 97), cp('Lost Property', SUB.x, -50, { y: SUB.y }), cp('The Grand Pause', -152, -268), cp('Goods Shed', 282, 265), cp('Touchdown', 430, -12.5), cp('Paperclip Point', 373.7, -225)] },
  { id: 'glass-crosstown', name: 'Against the Current', blurb: 'All of Fountain Avenue, bottom to top, with detours. Water flows down. You do not.', type: 'sprint', district: 'city', laps: 1, level: 6, rivals: 6, traffic: 0.8, pursuit: 1, hour: 1.5, weather: 'drizzle', start: { x: -312, z: 375.6, heading: -Q - 0.2 },
    checkpoints: [cp('Fountain Cross', 14, 318), cp('Buffer Yard', 330, 330), cp('Low Bridge', 451, 205, { y: -5.6 }), cp('The Doorstop', 254, 92), cp('Beacon Lights', 144, -6), cp('Halogen East', 240, -117.6), cp('Overkill & Sons', hq.x, hq.z, { radius: 15 }), cp('Top of the Hill', 430, -370, { radius: 17 })] },
];

// ------------------------------------------------------------------ places
export const PLACES: Landmark[] = [
  { id: 'gh-fourways', name: 'Four Ways', at: { x: 0, z: 0 } }, { id: 'gh-halcyon', name: 'The Halcyon', at: { x: -152, z: -50 } }, { id: 'gh-levelfive', name: 'Level Five', at: { x: 94, z: 107 } }, { id: 'gh-northgate', name: 'The Northgate', at: { x: 0, z: -209 } },
  { id: 'gh-pause', name: 'The Grand Pause', at: { x: -152, z: -268 } }, { id: 'gh-atrium', name: 'The Atrium', at: { x: 94, z: -268 } }, { id: 'gh-overkill', name: 'Overkill & Sons', at: { x: hq.x, z: hq.z } }, { id: 'gh-doorstop', name: 'The Doorstop', at: { x: 225, z: 130 } },
  { id: 'gh-market', name: 'Night Market', at: { x: -236, z: 118 } }, { id: 'gh-yard', name: 'Buffer Yard', at: { x: 330, z: 330 } }, { id: 'gh-touchdown', name: 'Touchdown', at: { x: 330, z: -16 } }, { id: 'gh-lowbridge', name: 'Low Bridge', at: { x: 451, z: 205, y: -5.6 } },
  { id: 'gh-steps', name: 'Please Take the Lift', at: { x: 262, z: -190 }, secret: true }, { id: 'gh-arcade', name: 'The Arcade', at: { x: -84, z: -190 }, secret: true }, { id: 'gh-subway', name: 'Lost Property Station', at: { x: SUB.x, z: -50, y: SUB.y }, secret: true }, { id: 'gh-roofs', name: 'The Roofs', at: { x: ROOFS.x, z: 160, y: ROOFS.y1 }, secret: true }, { id: 'gh-longdeck', name: 'Staff Only', at: { x: long.x, z: long.z, y: long.y }, secret: true },
];
export const glasshouseData: DistrictData = { sites: [], races: RACES, collectibles: [...FINDS, ...SECRETS.glasshouse], landmarks: [...PLACES, ...secretPlaces('glasshouse')] };
void DOWNHILL;
