/**
 * THE WILDS, the plan: dirt tracks across the open land between the districts. Building is in wilds.ts, finds in wilds-data.ts.
 *   scarecrow   Scarecrow Mile      Rustwater (Flashpoint Road) -> Haddock Quay, through the field before Candy Coast
 *   smugglers   Smugglers' Walk     Haddock Quay -> along the shore to the pier end of Candy Coast
 *   drain       Flood Drain         Lumen Street -> under the ring, up the dam's spillway to the ford on Reservoir Hill
 *   derby       Hay Bale Derby      Candy Coast (Taffy Hill) -> round the meadow -> Coast Boulevard
 *   goat        Goat Climb          the meadow -> up through the pines to the Long Way Down
 *   owl         Owl Trail           Long Way Down -> through the dark woods -> Stargazer Trail
 *   firefly     Firefly Lane        Coast Boulevard -> the meadows behind the lighthouse
 *   keeper      The Night Shift     Coast Boulevard -> round the meadows to the lighthouse
 *   back        Back of Beyond      Lumen Street -> north behind the blocks -> the service road under the ring
 * Heights are where the track wants to be; the land bends to it (terrain.ts, path()).
 */
import type { DistrictId, V3 } from '../../core/types';
import type { RoadGraphDef } from '../lanes';
import type { Terrain } from '../terrain';
import { SPILL } from './hill-road';
import { spot } from './ring-kit';

export interface Wild { id: string; name: string; /** Two short lines on the board at either end. */ say: [string, string]; district: DistrictId; hw: number; pts: readonly V3[] }
const P = (...a: [number, number, number][]): V3[] => a.map(([x, y, z]) => ({ x, y, z }));
/** Corners rounded, one point every five metres or so. */
function smooth(p: V3[]): V3[] {
  const o: V3[] = []; for (let i = 0; i + 1 < p.length; i++) { const a = p[Math.max(0, i - 1)], b = p[i], c = p[i + 1], d = p[Math.min(p.length - 1, i + 2)], n = Math.max(2, Math.round(Math.hypot(c.x - b.x, c.z - b.z) / 5)); for (let k = 0; k < n; k++) { const t = k / n, t2 = t * t, t3 = t2 * t, f = (q: 'x' | 'y' | 'z') => 0.5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t2 + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t3); o.push({ x: f('x'), y: b.y + (c.y - b.y) * t * t * (3 - 2 * t), z: f('z') }); } } o.push({ ...p[p.length - 1] }); return o;
}
export const WILDS: readonly Wild[] = [
  { id: 'wild-scarecrow', name: 'Scarecrow Mile', say: ['SCARECROW', 'MILE'], district: 'rustwater', hw: 4.5, pts: smooth(P([-409, 1, 430], [-405, 0.8, 450], [-396, 0.6, 482], [-376, 0.6, 516], [-345, 0.7, 546], [-322, 0.8, 576], [-330, 0.7, 604], [-356, 0.8, 624], [-372, 1, 642])) },
  { id: 'wild-smugglers', name: "Smugglers' Walk", say: ['SMUGGLERS', 'WALK'], district: 'candy', hw: 4.2, pts: smooth(P([-384, 1, 650], [-386, 0.8, 672], [-402, 0.5, 700], [-416, 0.2, 732], [-408, 0, 768], [-376, 0, 794], [-336, 0.1, 800], [-298, 0.3, 792], [-262, 0.6, 795])) },
  { id: 'wild-drain', name: 'Flood Drain', say: ['FLOOD', 'DRAIN'], district: 'redrock', hw: 4.6, pts: smooth(P([468, 11.8, -16], [467, 8.6, -44], [466, 6, -80], [470, 3.6, -120], [476, 1.8, -160], [488, 0.9, -196], [512, 0.45, -217])) },
  { id: 'wild-derby', name: 'Hay Bale Derby', say: ['HAY BALE', 'DERBY'], district: 'candy', hw: 5, pts: smooth(P([520, 8, 468], [541, 5.2, 464], [568, 1.4, 456], [602, 0.6, 450], [640, 0.6, 452], [668, 0.6, 474], [670, 0.6, 506], [644, 0.6, 530], [612, 0.6, 546], [590, 0.6, 570], [594, 0.6, 598], [622, 0.9, 614], [656, 2.2, 622], [690, 5.4, 640])) },
  { id: 'wild-goat', name: 'Goat Climb', say: ['GOAT', 'CLIMB'], district: 'redrock', hw: 4.2, pts: smooth(P([640, 0.6, 446], [650, 0.6, 424], [676, 0.7, 402], [700, 1.4, 372], [702, 2.6, 340], [682, 5, 312], [664, 9.4, 284], [676, 15.6, 254], [708, 21.2, 238], [748, 27.6, 242], [790, 34, 240], [836, 38.6, 228])) },
  { id: 'wild-back', name: 'Back of Beyond', say: ['BACK OF', 'BEYOND'], district: 'glasshouse', hw: 4.6, pts: smooth(P([-398, 0.8, 26], [-404, 0.6, -4], [-446, 0.6, -40], [-450, 0.6, -84], [-430, 0.6, -124], [-404, 0.6, -156], [-400, 0.7, -196], [-388, 0.9, -240], [-352, 1, -284], [-312, 1, -318], [-268, 1.2, -340], [-232, 3, -372], [-222, 5.6, -402])) },
  { id: 'wild-owl', name: 'Owl Trail', say: ['OWL', 'TRAIL'], district: 'redrock', hw: 4.2, pts: smooth(P([864, 30, 280], [884, 23.5, 298], [914, 13, 318], [950, 10.5, 318], [974, 14, 294], [966, 22, 262], [934, 28, 246], [902, 33, 232], [886, 38.5, 208], [902, 44, 186], [936, 49, 182], [964, 54.5, 166], [966, 60.5, 138], [938, 66.5, 122], [914, 72, 108], [908, 77, 90])) },
  { id: 'wild-firefly', name: 'Firefly Lane', say: ['FIREFLY', 'LANE'], district: 'candy', hw: 4.4, pts: smooth(P([806, 8, 436], [828, 5.4, 432], [860, 1.2, 432], [902, 0.6, 444], [940, 0.6, 474], [950, 0.6, 520], [926, 0.6, 562], [896, 0.6, 600], [884, 0.7, 644], [890, 0.7, 676])) },
  { id: 'wild-keeper', name: 'The Night Shift', say: ['NIGHT', 'SHIFT'], district: 'candy', hw: 4.6, pts: smooth(P([770, 6, 578], [788, 2.6, 594], [818, 0.7, 622], [858, 0.6, 650], [888, 0.6, 686], [890, 0.7, 730], [862, 0.9, 764], [818, 1, 780], [778, 1.2, 776], [748, 1.6, 766], [722, 2, 754])) },
];
export const wild = (id: string): Wild => WILDS.find((w) => w.id === id)!;
export function wildsLand(t: Terrain): void { for (const w of WILDS) t.path(w.pts, w.hw + 1.4, { blend: 9 }); }
/** The drain goes on up the dam's spillway to the ford on Floodgate Lane. */
const whole = (w: Wild): readonly V3[] => (w.id === 'wild-drain' ? [...w.pts, ...[...SPILL].reverse().slice(1, 6)] : w.pts);
export const wildsSkyways = (): RoadGraphDef => ({ nodes: WILDS.flatMap((w) => [{ id: w.id + '-a', ...w.pts[0] }, { id: w.id + '-z', ...whole(w)[whole(w).length - 1] }]), roads: WILDS.map((w) => ({ id: w.id, name: w.name, district: w.district, path: [w.id + '-a', ...whole(w).slice(1, -1), w.id + '-z'], lanes: 1, lanesBack: 1, laneWidth: 4, shoulder: 0.5, speed: 24 })) });
/** Where the hill's trees have to make room beside its tracks: camps, name boards, the bus, the mast. [metres along, offset, radius]. */
const ROOM: Record<string, [number, number, number][]> = { 'wild-goat': [[128, -14, 13], [118, -12, 9], [138, -12, 9], [13, 8, 7], [262, 8, 6]], 'wild-owl': [[13, 8, 7], [72, -8, 9], [112, 13, 12], [102, 12, 8], [122, 12, 8], [246, 7, 7], [280, 8, 6], [440, 17, 9]] };
export const CLEARINGS = Object.entries(ROOM).flatMap(([id, l]) => l.map(([s, off, r]) => { const c = spot(wild(id).pts, s, off); return { x: c.x, z: c.z, r }; }));
