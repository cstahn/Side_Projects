/**
 * RESERVOIR HILL, the plan: roads and the shape of the land. Building is in hill.ts.
 *
 *              bRockHill (760, -420)
 *                   |  Dam Crest Road (over the dam, reservoir on the east side)
 *   Floodgate Lane  |===reservoir===
 *      ford --------+
 *   rE ~~hairpins~~ look-out plateau, observatory, Stargazer runway -> mega jump west over the ring into downtown
 *                   |  Long Way Down (steep, straight)
 *              bHillCoast (800, 420)
 */
import type { V3 } from '../../core/types';
import type { P2 } from '../builder';
import type { RoadGraphDef } from '../lanes';
import type { Terrain } from '../terrain';
import { NODE, type PlanNode } from './plan';

const sm = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const node = (id: string) => NODE[id] as PlanNode;
/** The top is a level plateau. */
export const TOP_Y = 76;
export const LOOKOUT = { x: 728, z: 24 } as const, OBSERVATORY = { x: 838, z: -28 } as const;
export const DAM = { x: 800, z0: -262, z1: -132, y: 54, water: 48.5 } as const, LAKE = { x: 873, z: -197, rx: 74, rz: 88 } as const;
/** Water runs this way when the gate opens: foot of the dam, over the ford, under the ring's viaduct. */
export const SPILL: readonly V3[] = [{ x: 771, y: 31.6, z: -197 }, { x: 716, y: 28.6, z: -206 }, { x: 664, y: 25.9, z: -212 }, { x: 646, y: 25.2, z: -213 }, { x: 630, y: 24, z: -214 }, { x: 596, y: 13, z: -215 }, { x: 566, y: 4, z: -216 }, { x: 534, y: 0.6, z: -217 }, { x: 512, y: 0.4, z: -218 }];
export const SPILL_W = 11;

/** Runway for the mega jump: from behind the observatory straight west, take-off edge last. */
export const RUNWAY: readonly V3[] = [{ x: 934, y: 78.5, z: 60 }, { x: 900, y: 78.2, z: 54.3 }, { x: 860, y: 77.6, z: 47.6 }, { x: 820, y: 76.9, z: 40.9 }, { x: 780, y: 76.3, z: 34.2 }, { x: 750, y: 76.1, z: 29.2 }, { x: 726, y: 76.6, z: 25.2 }, { x: 714, y: 78.2, z: 23.2 }, { x: 705, y: 80.4, z: 21.7 }];

export function hillGraph(): RoadGraphDef {
  const d = 'redrock' as const, two = { lanes: 1, laneWidth: 5, shoulder: 2.4, bank: 0.1 }; // 14.8 m wide
  return {
    nodes: [
      node('rE'), node('bRockHill'), node('bHillCoast'),
      { id: 'hFlood', x: 640, z: -118, y: 34 }, { id: 'hTop', x: 768, z: -8, y: TOP_Y }, { id: 'hGate', x: 772, z: -330, y: 51 },
    ],
    roads: [
      { id: 'hill-hairpin', name: 'Hairpin Road', district: d, ...two, speed: 15, path: ['rE', { x: 592, z: -18, y: 21 }, { x: 614, z: -62, y: 27.5 }, 'hFlood'] },
      { id: 'hill-switch', name: 'Switchback Road', district: d, ...two, speed: 14, path: ['hFlood', { x: 668, z: -139, y: 38 }, { x: 695, z: -125, y: 42 }, { x: 692, z: -94, y: 45.5 }, { x: 667, z: -62, y: 50 }, { x: 651, z: -22, y: 54.5 }, { x: 655, z: 14, y: 58.5 }, { x: 680, z: 32, y: 62 }, { x: 706, z: 16, y: 66 }, { x: 716, z: -16, y: 70 }, { x: 738, z: -28, y: 74 }, 'hTop'] },
      { id: 'hill-dam', name: 'Dam Crest Road', district: d, ...two, speed: 17, path: ['hTop', { x: 796, z: -42, y: 72 }, { x: 806, z: -84, y: 62 }, { x: 801, z: -132, y: 54.6 }, { x: 800, z: -165, y: 54 }, { x: 800, z: -230, y: 54 }, { x: 797, z: -268, y: 53.6 }, 'hGate', { x: 760, z: -378, y: 48 }, 'bRockHill'] },
      { id: 'hill-flood', name: 'Floodgate Lane', district: d, ...two, speed: 16, path: ['hFlood', { x: 636, z: -160, y: 30.5 }, { x: 646, z: -213, y: 25.3 }, { x: 668, z: -262, y: 32 }, { x: 710, z: -312, y: 43 }, 'hGate'] },
      { id: 'hill-down', name: 'Long Way Down', district: d, lanes: 1, laneWidth: 5.4, shoulder: 3, bank: 0.08, speed: 22, path: ['hTop', { x: 794, z: 37, y: 76.5 }, { x: 806, z: 68, y: 73.4 }, { x: 818, z: 104, y: 65 }, { x: 836, z: 170, y: 50 }, { x: 848, z: 240, y: 37 }, { x: 838, z: 318, y: 22 }, { x: 818, z: 374, y: 12.5 }, 'bHillCoast'] },
    ],
  };
}
/** Secret and off-road ways, for resets and rivals. */
export function hillSkyways(): RoadGraphDef {
  const d = 'redrock' as const, last = RUNWAY.length - 1;
  return { nodes: [{ id: 'h-run-a', ...RUNWAY[0] }, { id: 'h-run-z', ...RUNWAY[last] }, { id: 'h-fire-a', ...FIRE[0] }, { id: 'h-fire-z', ...FIRE[FIRE.length - 1] }, { id: 'h-trail-a', ...TRAIL[0] }, { id: 'h-trail-z', ...TRAIL[TRAIL.length - 1] }], roads: [
    { id: 'hill-trail', name: 'Stargazer Trail', district: d, path: ['h-trail-a', ...TRAIL.slice(1, -1), 'h-trail-z'], lanes: 1, oneWay: true, laneWidth: 6, shoulder: 1, speed: 22 },
    { id: 'hill-runway', name: 'Stargazer Runway', district: d, path: ['h-run-a', ...RUNWAY.slice(1, last), 'h-run-z'], lanes: 1, oneWay: true, laneWidth: 8, shoulder: 3, speed: 40 },
    { id: 'hill-fire', name: 'Fire Break', district: d, path: ['h-fire-a', ...FIRE.slice(1, -1), 'h-fire-z'], lanes: 1, oneWay: true, laneWidth: 6, shoulder: 1, speed: 26 },
  ] };
}
/** Straight down through the pines from the plateau to the bottom hairpin: steep, quick, not advised. */
export const FIRE: readonly V3[] = [{ x: 722, y: 75.4, z: 52 }, { x: 700, y: 72, z: 66 }, { x: 672, y: 63, z: 82 }, { x: 644, y: 51, z: 94 }, { x: 616, y: 38, z: 104 }, { x: 594, y: 28.5, z: 110 }];

/** Lit dirt track along the south rim: from the look-out car park, across the road to the coast, round to the start of the runway. */
export const TRAIL: readonly V3[] = [{ x: 752, y: 76, z: 50 }, { x: 768, y: 76, z: 62 }, { x: 786, y: 75.2, z: 69 }, { x: 806, y: 73.4, z: 71 }, { x: 826, y: 74.8, z: 76 }, { x: 852, y: 76.8, z: 82 }, { x: 884, y: 77.6, z: 85 }, { x: 912, y: 78.2, z: 84 }, { x: 932, y: 78.6, z: 80 }, { x: 943, y: 78.7, z: 71 }, { x: 941, y: 78.6, z: 62 }, { x: 928, y: 78.45, z: 59 }];

export const PLATEAU: P2[] = [[700, 58], [760, 74], [850, 84], [944, 92], [950, 40], [900, -10], [872, -62], [812, -62], [750, -40], [716, -10], [702, 14]];
export function hillLand(t: Terrain): void {
  // ridge that carries the dam road out to the canyon border
  t.shape((x, z, y) => { const c = 772 + 28 * sm(-420, -262, z) - 0 * z, d = Math.abs(x - c), top = 50 + 6 * sm(-300, -120, z), w = 1 - sm(20, 135, d); return z < -100 ? Math.max(y, y + (top - 1 - y) * w * sm(-100, -140, z)) : y; }, { minX: 620, maxX: 940, minZ: -470, maxZ: -100 });
  // the lake: floor, banks, and its own rim on the east side
  t.shape((x, z, y) => { const e = Math.hypot((x - LAKE.x) / LAKE.rx, (z - LAKE.z) / LAKE.rz); if (e > 2.1) return y; const bank = 38 + 17.5 * sm(0.62, 1.12, e); return e < 1.12 ? bank : Math.max(y, bank + (y - bank) * sm(1.2, 2.1, e)); }, { minX: 700, maxX: 1060, minZ: -390, maxZ: 0 });
  // valley below the dam
  t.shape((x, z, y) => { let best = 1e9, h = 0; for (let i = 0; i + 1 < SPILL.length; i++) { const a = SPILL[i], b = SPILL[i + 1], dx = b.x - a.x, dz = b.z - a.z, k = Math.min(1, Math.max(0, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz))), d = Math.hypot(x - a.x - dx * k, z - a.z - dz * k); if (d < best) { best = d; h = a.y + (b.y - a.y) * k; } } const w = 1 - sm(SPILL_W + 1, SPILL_W + 34, best); return best < SPILL_W + 34 && y > h ? y + (h - y) * w : y; }, { minX: 480, maxX: 786, minZ: -262, maxZ: -160 });
  t.pad(PLATEAU, (x, z) => TOP_Y + 2.4 * sm(770, 930, x) + 0 * z, { blend: 46 });
  t.path(RUNWAY.slice(0, 7), 8, { surf: 'asphalt', blend: 10 }); t.path(FIRE, 5.5, { surf: 'dirt', blend: 9 }); t.path(TRAIL, 5, { surf: 'dirt', blend: 8 }); t.path(SPILL, SPILL_W, { surf: 'concrete', blend: 9, flat: 0 });
  t.surf((x, z) => { const e = Math.hypot((x - LAKE.x) / LAKE.rx, (z - LAKE.z) / LAKE.rz); return e < 1.08 && x > DAM.x + 8; }, 'rock', { rect: { minX: 790, maxX: 960, minZ: -300, maxZ: -90 } });
  t.road('hill-dam', { blend: 12, raised: false }); t.road('hill-hairpin', { blend: 22, raised: false }); t.road('hill-switch', { blend: 20, raised: false }); t.road('hill-flood', { blend: 24, raised: false }); t.road('hill-down', { raised: false });
}
