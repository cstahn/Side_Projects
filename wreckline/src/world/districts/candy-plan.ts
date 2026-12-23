/**
 * CANDY COAST, fixed points: roads, heights, where every big thing stands. No geometry here, so tests and data can use it cheaply.
 *
 *   rSW ─────────────── rS ─────────────────── rSE  (the Write-Off)
 *     \ Saltwater Rd     | Grand Parade          / Taffy Hill                      bHillCoast
 *      oW ~~~ oN ~~~~~~~ oM ~~~~~~~ oS ~~~~~~~ oE   Marzipan Lane  (old town, y 7)     |
 *      |      | Nougat   |  market  | Sherbet  |                                      /
 *      lW --- lN ------- lM ------- lS ------- lE   Linen Lane     (service road, y 4)
 *      |  A   |    B     |    C     |    D     |                                    /
 * bDocks bW== bN ======= bM ======= bS ======= bE ==== Beach Boulevard ============ 
 *  Coast      | minigolf | PIER     | huts     | lido        (o) lighthouse on its spit
 *      ~~~~~~~~~~~~~~ beach run along the water ~~~~~~~~~~~~~~~~~
 *                        pS  end of the pier -> the Long Plank -> back to the beach in the west
 */
import type { V3 } from '../../core/types';
import type { P2 } from '../builder';
import type { RoadGraphDef } from '../lanes';
import { coastZ, NODE } from './plan';

export const AREA = { minX: -330, maxX: 1000, minZ: 380, maxZ: 1000 };
/** Street levels: seafront and old town. */
export const SEA_FRONT = 4, OLD_TOWN = 7, DECK = 4.4;
const n = (id: string) => ({ id, x: NODE[id].x, z: NODE[id].z, y: NODE[id].y });

export function candyGraph(): RoadGraphDef {
  const district = 'candy' as const, F = SEA_FRONT, O = OLD_TOWN;
  return {
    nodes: [
      n('rSW'), n('rS'), n('rSE'), n('bDocksCoast'), n('bHillCoast'),
      { id: 'coW', x: -226, z: 566, y: O }, { id: 'coN', x: -72, z: 560, y: O }, { id: 'coM', x: 60, z: 562, y: O, signal: true }, { id: 'coS', x: 284, z: 566, y: O }, { id: 'coE', x: 504, z: 558, y: O },
      { id: 'clW', x: -200, z: 662, y: F }, { id: 'clN', x: -70, z: 664, y: F }, { id: 'clM', x: 60, z: 664, y: F }, { id: 'clS', x: 286, z: 664, y: F }, { id: 'clE', x: 510, z: 656, y: F },
      { id: 'cbW', x: -190, z: 743, y: F }, { id: 'cbN', x: -68, z: 754, y: F }, { id: 'cbM', x: 60, z: 756, y: F, signal: true }, { id: 'cbS', x: 288, z: 756, y: F, signal: true }, { id: 'cbE', x: 516, z: 746, y: F },
      { id: 'cpG', x: 60, z: 814, y: DECK }, { id: 'cpS', x: 60, z: 968, y: DECK },
    ],
    roads: [
      { id: 'cblvd', name: 'Beach Boulevard', district, path: ['bDocksCoast', { x: -262, z: 708, y: 3.9 }, 'cbW', 'cbN', 'cbM', { x: 174, z: 759, y: F }, 'cbS', { x: 402, z: 755, y: F }, 'cbE', { x: 640, z: 702, y: 4.4 }, { x: 734, z: 612, y: 5.4 }, { x: 786, z: 512, y: 6.8 }, 'bHillCoast'], lanes: 2, median: 3, shoulder: 2.5, speed: 20 },
      { id: 'clinen', name: 'Linen Lane', district, path: ['clW', 'clN', 'clM', { x: 172, z: 667, y: F }, 'clS', { x: 400, z: 664, y: F }, 'clE'], lanes: 1, shoulder: 3, speed: 13 },
      { id: 'cmarz', name: 'Marzipan Lane', district, path: ['coW', { x: -150, z: 578, y: O }, 'coN', { x: -8, z: 572, y: O }, 'coM', { x: 170, z: 546, y: O }, 'coS', { x: 398, z: 582, y: O }, 'coE'], lanes: 1, shoulder: 2.2, speed: 11 },
      { id: 'csalt', name: 'Saltwater Road', district, path: ['rSW', { x: -344, z: 424, y: 1.6 }, { x: -300, z: 484, y: 4.4 }, { x: -248, z: 541, y: O }, 'coW', { x: -218, z: 590, y: O }, { x: -210, z: 619, y: 5.5 }, { x: -203, z: 647, y: F }, 'clW', 'cbW'], lanes: 1, shoulder: 3, speed: 15 },
      { id: 'cnougat', name: 'Nougat Row', district, path: ['coN', { x: -73, z: 590, y: O }, { x: -72, z: 619, y: 5.5 }, { x: -71, z: 647, y: F }, 'clN', 'cbN'], lanes: 1, shoulder: 2.2, speed: 11 },
      { id: 'cparade', name: 'Grand Parade', district, path: ['rS', { x: 60, z: 474, y: 2.3 }, { x: 60, z: 508, y: 4.9 }, { x: 60, z: 539, y: O }, 'coM', { x: 60, z: 590, y: O }, { x: 60, z: 619, y: 5.5 }, { x: 60, z: 647, y: F }, 'clM', 'cbM'], lanes: 2, shoulder: 2.5, speed: 17 },
      { id: 'csherbet', name: 'Sherbet Street', district, path: ['coS', { x: 284, z: 590, y: O }, { x: 285, z: 619, y: 5.5 }, { x: 286, z: 647, y: F }, 'clS', 'cbS'], lanes: 1, shoulder: 3, speed: 13 },
      { id: 'ctaffy', name: 'Taffy Hill', district, path: ['rSE', { x: 494, z: 392, y: 6.4 }, { x: 516, z: 460, y: 7.6 }, { x: 510, z: 534, y: O }, 'coE', { x: 503, z: 590, y: O }, { x: 506, z: 619, y: 5.5 }, { x: 509, z: 642, y: F }, 'clE', 'cbE'], lanes: 1, shoulder: 3, speed: 15 },
      { id: 'cgate', name: 'Pier Approach', district, path: ['cbM', { x: 60, z: 778, y: 4.12 }, { x: 60, z: 789, y: DECK }, 'cpG'], lanes: 1, shoulder: 4, speed: 10 },
      { id: 'cpierw', name: 'Pier Loop', district, path: ['cpG', { x: 27, z: 838, y: DECK }, { x: 18, z: 890, y: DECK }, { x: 26, z: 944, y: DECK }, 'cpS'], lanes: 1, shoulder: 2, speed: 10 },
      { id: 'cpiere', name: 'Pier Loop', district, path: ['cpG', { x: 93, z: 838, y: DECK }, { x: 102, z: 890, y: DECK }, { x: 94, z: 944, y: DECK }, 'cpS'], lanes: 1, shoulder: 2, speed: 10 },
    ],
  };
}
export const MINE = new Set(['cblvd', 'clinen', 'cmarz', 'csalt', 'cnougat', 'cparade', 'csherbet', 'ctaffy', 'cgate', 'cpierw', 'cpiere']);

const sm = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
/** Street level of the town: the old town at the top, a slope full of steps, the flat seafront. Same everywhere along x. */
export const townY = (z: number): number => mix(OLD_TOWN, SEA_FRONT, Math.min(1, Math.max(0, (z - 590) / (648 - 590))));
/** The part of the town that stands on our own floor (streets, pavements, plots, promenade). */
export const TOWN: P2[] = [[-266, 789], [562, 789], [562, 536], [-266, 536]];
/** South edge of the promenade: a sea wall with the beach two and a half metres below. */
export const WALL_Z = 778;
/** Our shore: a little further out than the plan where the beach would be too narrow for a run along the water. */
export const shoreZ = (x: number): number => { const c = coastZ(x), k = sm(-330, -280, x) * (1 - sm(560, 640, x)); return c + Math.max(0, 848 - c) * k; };
/** Sand: from the foot of the sea wall down into the water (the sea stands at -2). */
export const beachY = (x: number, z: number): number => { const c = shoreZ(x), t = (z - (WALL_Z + 2)) / (c - 6 - WALL_Z); return t < 1 ? mix(1.2, -1.75, Math.max(0, t) ** 1.2) : -1.75 - (z - c + 4) * 0.075; };

// ------------------------------------------------------------------ the big things
export const WHEEL = { x: 60, z: 850, r: 19, hub: 23.4, w: 4.4 } as const;
/** Path of the runaway wheel: over the edge of the pier, through the beach huts, up the lido ramp and along the boulevard. */
export const WHEEL_PATH: [number, number][] = [[60, 850], [92, 850], [112, 849], [140, 845], [170, 837], [200, 824], [228, 806], [254, 788], [280, 772], [310, 763], [345, 759.5], [400, 757], [450, 754], [500, 749], [545, 738], [590, 722]];
export const CONE = { x: 306.5, z: 737, y: 4 + 11.2 } as const;
/** The pier: main deck, and the Long Plank that leads from its end back to the beach. */
export const PIER = { x0: 6, x1: 114, z0: 789, z1: 982 } as const;
export const PLANK: V3[] = [[8, 944], [-14, 937], [-40, 926], [-66, 913], [-92, 899], [-118, 884], [-144, 868], [-170, 851], [-196, 833]].map(([x, z], i) => ({ x, y: i < 5 ? DECK : mix(DECK, -1, (i - 4) / 4), z }));
export const PLANK_W = 6.5;
export const LIGHTHOUSE = { x: 716, z: 812 } as const;
export const DRAIN = { x: 214, hw: 3.6, z0: 604, z1: 650, zOut: 782, y: 0.35 } as const;
export const DODGEMS = { x0: 117, x1: 161, z0: 677, z1: 737, cx: 139, hw: 5.2, top: 11.4 } as const;
/** Concrete ramps through the sea wall: x, half width. */
export const RAMPS: [number, number][] = [[-234, 11], [440, 9]];
/** Broad slopes of sand up to the promenade, flush with the pier on both sides: the way out from under it. x from, x to, how far the open end runs out sideways. */
export const SLOPES: { x0: number; x1: number; hip: number }[] = [{ x0: -60, x1: 5, hip: 0 }, { x0: 115, x1: 152, hip: 15 }];
export const SLOPE_L = 27;
/** Height of a slope at (x, z), above its plain part and its sideways end. */
export const slopeY = (s: { x1: number; hip: number }, x: number, z: number): number => { const top = SEA_FRONT + 0.14, foot = beachY(s.x1, WALL_Z + SLOPE_L) - 0.05, side = beachY(s.x1, WALL_Z + 1) - 0.05, a = top + ((foot - top) * (z - WALL_Z)) / SLOPE_L; return x > s.x1 && s.hip ? a + ((side - top) * (x - s.x1)) / s.hip : a; };
/** Broad steps of the lido, the wheel comes up here. */
export const LIDO = { x: 262, hw: 26, z0: WALL_Z, l: 25 } as const;
/** Wooden sections that fall into the sea: the two forecourts of the pier (x, z of each section, 13 x 8 m). */
export const FORECOURT: [number, number][] = [14.5, 27.5, 40.5, 79.5, 92.5, 105.5].flatMap((x) => [785.5, 793.5, 801.5].map((z) => [x, z] as [number, number]));

/** Ways without traffic: for resets, rivals who know the town, and the map. */
export function candyWays(): RoadGraphDef {
  const district = 'candy' as const, h = (z: number) => townY(z) + 0.14, P = (x: number, z: number, y = h(z)) => ({ x, z, y }), id = (n: string, x: number, z: number, y = h(z)) => ({ id: n, x, z, y }), way = (n: string, name: string, path: (string | { x: number; z: number; y: number })[], speed: number, oneWay = false) => ({ id: n, name, district, path, lanes: 1, laneWidth: 3.4, shoulder: 0.6, speed, oneWay, ...(oneWay ? {} : { lanesBack: 1 }) });
  const sand = (x: number, z: number, more = 0) => P(x, z, beachY(x, z) + more), up = (x: number, z: number) => P(x, z, slopeY(x < 60 ? SLOPES[0] : SLOPES[1], x, z));
  // On the ramps a way needs its own points, above all one at the edge: a straight line from the promenade to the foot runs through the ground.
  const ramp = (cx: number, l: number) => (x: number, z: number) => P(x, z, SEA_FRONT + 0.14 - ((SEA_FRONT + 0.19 - beachY(cx, WALL_Z + l)) * (z - WALL_Z)) / l), slip = ramp(RAMPS[0][0], 27), east = ramp(RAMPS[1][0], 27), lido = ramp(LIDO.x, LIDO.l);
  // every way starts and ends within 30 m of a road and shares no node with another one: that is how the rivals' map joins them up
  return {
    nodes: [id('cwA', -198, 620), id('cwB', -88, 621), id('cwC', -56, 621), id('cwD', 42, 621), id('cwE', 78, 621), id('cwF', 272, 594), id('cwG', 297, 594), id('cwH', 493, 620), id('cwI', 139, 562), id('cwJ', 139, 654), id('cwK', 268, 596.5), id('cwL', 256, 771), id('cwM', 264, 771), id('cwN', 12, 944, DECK), id('cwO', -236, 746), id('cwP', 146, 768), id('cwV', 127, 768), id('cwW', -14, 768), id('cwX', -24, 768), id('cwY', -229, 746), id('cwZ', 272, 771), id('cw1', 436, 768), id('cw2', 142, 768), id('cw3', -25, 768), id('cwR', 125.5, 676), id('cwS', 131, 744), id('cwT', 634, 716, 4.3), id('cwU', 440, 768)],
    roads: [
      way('cthread1', 'The Thread', ['cwA', P(-150, 619), 'cwB'], 18), way('cthread2', 'The Thread', ['cwC', 'cwD'], 18), way('cthread3', 'The Thread', ['cwE', P(130, 612), P(170, 597), P(200, 594), 'cwF'], 18), way('cthread4', 'The Thread', ['cwG', P(340, 598), P(370, 618), P(430, 624), 'cwH'], 18),
      way('cneedle', 'Needle Alley', ['cwI', P(139, 590), P(139, 648), 'cwJ'], 20), way('chall', 'Dodge This', ['cwR', P(126, 694), P(131, 712), 'cwS'], 14),
      way('cdrain', 'Storm Drain', ['cwK', P(236, 594), P(219, 596), P(214, 606, 6.1), P(214, 630, 3.1), P(214, 652, 0.4), P(214, 700, 0.35), P(214, 762, 0.35), P(214, 784, 1), sand(221, 799), sand(238, 806), lido(252, 801), lido(255, 779), 'cwL'], 20),
      way('cplank', 'The Long Plank', ['cwN', ...PLANK.slice(1).map((p) => P(p.x, p.z, p.y)), sand(-218, 818), sand(-229, 809), slip(-233, 803), slip(-234, 779), P(-235, 770), 'cwO'], 24),
      way('crun', 'Beach Run', ['cwM', lido(263, 779), lido(259, 801), sand(250, 810), sand(228, 814), sand(192, 829), sand(150, 827), sand(146, 813), up(146, 796), up(146, 780), 'cwP'], 24),
      way('cunder', 'Under the Pier', ['cwV', up(127, 780), up(127, 796), sand(123, 811), sand(108, 824), sand(60, 824), sand(12, 824), sand(-6, 812), up(-13, 796), up(-14, 780), 'cwW'], 20),
      way('ctide', 'Low Tide', ['cw2', up(142, 780), up(141, 797), sand(130, 820), sand(112, 845), sand(60, 845), sand(10, 845), sand(-12, 820), up(-24, 797), up(-25, 780), 'cw3'], 20),
      way('cwest', 'West Sands', ['cwX', up(-24, 780), up(-26, 796), sand(-36, 812), sand(-56, 819), sand(-120, 821), sand(-186, 820), sand(-214, 815), sand(-226, 809), slip(-230, 803), slip(-231, 779), P(-231, 770), 'cwY'], 22),
      way('ctowels', 'Towel Mile', ['cwZ', lido(272, 779), lido(276, 801), sand(286, 811), sand(310, 818), sand(380, 818), sand(420, 815), sand(434, 809), east(437, 803), east(437, 779), 'cw1'], 22),
      way('ckeeper', 'Keeper Track', ['cwT', P(656, 742, 3.7), P(676, 770, 3.4), P(694, 791, 3.5), P(684, 799, 2.8), P(676, 801, 2.19), P(664, 801, 1.65), P(653, 803, 1.16), P(640, 806, 0.57), P(622, 808, 0.4), P(605, 808, 0.2), sand(596, 807), sand(530, 817), sand(476, 811), sand(460, 808.5), sand(447, 808.5), east(441, 803), east(440, 779), 'cwU'], 20),
    ],
  };
}
