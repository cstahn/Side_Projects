/**
 * GLASSHOUSE, the plan: roads, heights and fixed places of downtown, from the 3 x 3 core out to the Wreckline.
 * Building is in glasshouse.ts (core) and glasshouse-*.ts (quarters). North = -Z.
 *
 *            rN (16 m up)                                   rNE (24 m up)
 *   Encore St ==+== Tanner N ==+== NORTHGATE ==+== Paperclip St ==+==/   OVERKILL & SONS over the avenue
 *   theatres    |   ARCADE     |  Meridian     |  ATRIUM  Beacon N | / Fountain Avenue, downhill, three humps
 *   Chimney Row +== Halogen St +===============+===================+
 *      |  SUBWAY|      ........ the core 3 x 3 ........            |
 *  rW =+= Lumen St ================================================+==== landing strip ==== rE (18 m up)
 *      | NIGHT  |                                                  |
 *      | MARKET +== Canal Row =====================================+== Buffer St: RAIL YARD, underpass
 *      | brick quarter, rooftops      Skyway        Beacon S ==+==/
 *      +============ Fountain Avenue ======+======/
 *   rSW                                 Meridian S
 *                                          rS
 *
 * Ways without traffic (skyways): the slip road, the subway, the arcade, the atrium, the market alley, the roofs, the long deck.
 */
import type { V3 } from '../../core/types';
import type { P2 } from '../builder';
import type { RoadGraphDef, RoadPoint } from '../lanes';
import { NODE } from './plan';

const D = 'glasshouse' as const;
/** The flat floor of the core: y = 0, drawn and collided by us. Outside of it the land carries the streets. */
export const AREA = { minX: -250, maxX: 256, minZ: -196, maxZ: 250 };
/** The part of it that streets and blocks cover completely: here we draw and carry the floor, the land takes over outside. Counter-clockwise. */
export const FLAT: readonly P2[] = [[AREA.minX, 212], [158, 212], [158, -136], [130, -136], [130, AREA.minZ], [AREA.minX, AREA.minZ]];
export const DECK_Y = 8.5;

// ------------------------------------------------------------------ streets
const n = (id: string) => ({ ...NODE[id] });
const sm = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/**
 * Shape points of an even climb between two crossings along a straight line. The lane graph levels every crossing and eases the road
 * into it over 3.2 x trim, which would squeeze the whole climb into the middle; the heights here are bent the other way to cancel that.
 * a, b = [x, z, y] of the nodes, ta, tb = metres of level road at each end (0 = no crossing there).
 */
export function climb(a: readonly [number, number, number], ta: number, b: readonly [number, number, number], tb: number, step = 9): RoadPoint[] {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]), k = Math.round((L - ta - tb) / step), out: RoadPoint[] = [];
  for (let i = 0; i <= k; i++) {
    const s = ta + ((L - ta - tb) * i) / k, t = i / k, f = a[2] + (b[2] - a[2]) * (0.55 * t + 0.45 * t * t * (3 - 2 * t)), eA = ta ? Math.max(0.16, sm(ta, ta * 3.2, s)) : 1, eB = tb ? Math.max(0.16, sm(tb, tb * 3.2, L - s)) : 1;
    const y1 = b[2] + (f - b[2]) / eB, y = a[2] + (y1 - a[2]) / eA; out.push({ x: a[0] + ((b[0] - a[0]) * s) / L, z: a[1] + ((b[1] - a[1]) * s) / L, y });
  }
  return out;
}
/** Fountain Avenue runs dead straight from the ring down to Lumen Street: s metres from rNE, off = metres to the right going down. */
export const onHill = (s: number, off = 0): { x: number; z: number } => ({ x: 430 - 0.3619 * s - 0.9322 * off, z: -370 + 0.9322 * s - 0.3619 * off });
/** Heights of the crossings on the hill. Everything not named here is level with the core. */
export const HILL = { n1: 4.4, b2: 4.6, p1: 13.6, h2: 6.3 } as const;
export function glasshouseGraph(): RoadGraphDef {
  const N1 = [0, -272, HILL.n1] as const, P1 = [373.7, -225, HILL.p1] as const, H2 = [332.2, -118, HILL.h2] as const, L1 = [292, -14.5, 0] as const, B2 = [178, -258, HILL.b2] as const, RNE = [430, -370, 24] as const;
  return {
    nodes: [
      { id: 'nw', x: -148, z: -106 }, { id: 'nm', x: 0, z: -111, signal: true }, { id: 'ne', x: 144, z: -116 },
      { id: 'mw', x: -142, z: 12, signal: true }, { id: 'mm', x: 0, z: 0, signal: true }, { id: 'me', x: 144, z: -6, signal: true },
      { id: 'sw', x: -142, z: 111 }, { id: 'sm', x: 0, z: 111, signal: true }, { id: 'se', x: 146, z: 106 },
      n('rW'), n('rN'), n('rNE'), n('rE'), n('rS'), n('rSW'),
      { id: 'gh_n1', x: 0, z: -272, y: HILL.n1, signal: true }, { id: 'gh_t1', x: -152, z: -268 }, { id: 'gh_b2', x: 178, z: -258, y: HILL.b2 },
      { id: 'gh_h1', x: -322, z: -112 }, { id: 'gh_w1', x: -318, z: 33, signal: true }, { id: 'gh_c1', x: -308, z: 126 }, { id: 'gh_s1', x: -266, z: 362 },
      { id: 'gh_p1', x: 373.7, z: -225, y: HILL.p1 }, { id: 'gh_h2', x: 332.2, z: -118, y: HILL.h2 }, { id: 'gh_l1', x: 292, z: -14.5, signal: true }, { id: 'gh_c2', x: 254, z: 92 }, { id: 'gh_b1', x: 160, z: 210 }, { id: 'gh_m1', x: 14, z: 318, signal: true },
    ],
    roads: [
      { id: 'meridian', name: 'Meridian Avenue', district: D, path: ['rS', { x: 45, z: 412, y: 1.4 }, { x: 36, z: 386, y: 0.6 }, 'gh_m1', { x: 3, z: 262 }, { x: 0, z: 188 }, 'sm', 'mm', 'nm', { x: 0, z: -178 }, ...climb([0, -196, 0], 0, N1, 19), 'gh_n1', ...climb(N1, 19, [0, -430, 16], 20), 'rN'], lanes: 2, shoulder: 4, speed: 17 },
      { id: 'lumen', name: 'Lumen Street', district: D, path: ['rW', { x: -400, z: 38, y: 0.6 }, 'gh_w1', { x: -250, z: 25 }, { x: -210, z: 20 }, 'mw', 'mm', 'me', { x: 214, z: -12 }, 'gh_l1', ...climb(L1, 26, [410, -14, 6.2], 0, 20), ...climb([410, -14, 6.2], 0, [560, 0, 18], 19, 18).slice(1), 'rE'], lanes: 2, shoulder: 3, speed: 16 },
      { id: 'canal', name: 'Canal Row', district: D, path: ['gh_c1', { x: -230, z: 118 }, 'sw', 'sm', 'se', { x: 200, z: 100 }, 'gh_c2'], lanes: 2, speed: 15 },
      { id: 'halogen', name: 'Halogen Street', district: D, path: ['gh_h1', { x: -236, z: -109 }, 'nw', 'nm', 'ne', ...climb([152, -116.4, 0], 0, H2, 24, 14), 'gh_h2'], lanes: 2, speed: 15 },
      { id: 'tanner', name: 'Tanner Street', district: D, path: ['gh_t1', { x: -150, z: -190 }, 'nw', { x: -155, z: -48 }, 'mw', 'sw'], lanes: 2, speed: 15 },
      { id: 'beacon', name: 'Beacon Street', district: D, path: ['gh_b2', { x: 175, z: -237, y: 4.3 }, { x: 170, z: -215, y: 3 }, { x: 163, z: -192, y: 1.6 }, { x: 155, z: -166, y: 0.2 }, { x: 148, z: -142 }, 'ne', 'me', { x: 152, z: 50 }, 'se', { x: 150, z: 160 }, 'gh_b1'], lanes: 2, speed: 15 },
      { id: 'gh_encore', name: 'Encore Street', district: D, path: ['gh_n1', ...climb(N1, 19, [-138, -269, 0], 0, 14), 'gh_t1', { x: -250, z: -262 }, { x: -303, z: -232 }, { x: -322, z: -176 }, 'gh_h1'], lanes: 2, laneWidth: 4, shoulder: 3, speed: 15 },
      { id: 'gh_paperclip', name: 'Paperclip Street', district: D, path: ['gh_n1', { x: 19, z: -272, y: 4.3 }, { x: 94, z: -268, y: 4 }, 'gh_b2', ...climb(B2, 18, P1, 23, 14), 'gh_p1'], lanes: 2, speed: 15 },
      { id: 'gh_chimney', name: 'Chimney Row', district: D, path: ['gh_h1', { x: -323, z: -40 }, 'gh_w1', 'gh_c1', { x: -296, z: 230 }, 'gh_s1'], lanes: 2, speed: 15 },
      { id: 'gh_fountain', name: 'Fountain Avenue', district: D, path: ['rNE', ...climb(RNE, 24, P1, 16), 'gh_p1', ...climb(P1, 22, H2, 14), 'gh_h2', ...climb(H2, 24, L1, 24), 'gh_l1', { x: 279, z: 34 }, 'gh_c2', { x: 212, z: 158 }, 'gh_b1', { x: 92, z: 272 }, 'gh_m1', { x: -90, z: 334 }, 'gh_s1', { x: -330, z: 380, y: 0.6 }, 'rSW'], lanes: 2, laneWidth: 4, median: 3, shoulder: 2.5, speed: 18 },
      { id: 'gh_buffer', name: 'Buffer Street', district: D, path: ['gh_c2', { x: 330, z: 88 }, { x: 402, z: 100 }, { x: 440, z: 136, y: -1.6 }, { x: 451, z: 186, y: -5.6 }, { x: 451, z: 222, y: -5.6 }, { x: 436, z: 280, y: -1.4 }, { x: 400, z: 318 }, { x: 318, z: 330 }, { x: 236, z: 302 }, { x: 192, z: 254 }, 'gh_b1'], lanes: 2, laneWidth: 3.8, shoulder: 2, speed: 15 },
    ],
  };
}
export const MINE = new Set(['meridian', 'lumen', 'canal', 'halogen', 'tanner', 'beacon', 'gh_encore', 'gh_paperclip', 'gh_chimney', 'gh_fountain', 'gh_buffer']);
/** The nine crossings of the core, where the crash sites live. */
export const CORE_NODES = new Set(['nw', 'nm', 'ne', 'mw', 'mm', 'me', 'sw', 'sm', 'se']);

// ------------------------------------------------------------------ the shape of the hill
/** Known heights [x, z, y]: crossings, slopes, the foot of the ring. The land is a smooth sheet through them. */
const KNOWN: readonly (readonly [number, number, number])[] = [
  [0, -203, 0], [0, -228, 2.1], [0, -272, 4.4], [0, -330, 8.4], [0, -372, 12.6], [47, -270, 4.2], [94, -268, 4], [140, -262, 4.3], [178, -258, 4.6], [240, -248, 7.3], [300, -238, 10.8], [350, -229, 13.2], [374, -225, 13.6],
  [420, -345, 23.8], [396, -283, 18], [353, -172, 9.9], [332, -118, 6.3], [314, -70, 3.1], [299, -32, 0.2], [292, 0, 0], [280, 34, 0], [200, -117, 1.2], [245, -118, 3.4], [290, -118, 5.7], [164, -200, 1.6], [171, -232, 3.4], [150, -140, 0], [144, -60, 0], [220, -12, 0], [250, -60, 0.6],
  [60, -150, 0], [-60, -150, 0], [-60, -272, 2.3], [-118, -270, 0], [-150, -190, 0], [-60, -340, 3], [-120, -340, 2], [90, -350, 5], [180, -350, 6], [270, -350, 8.5], [330, -335, 13], [340, -290, 14],
  [440, -230, 9], [480, -224, 2], [512, -218, 0.6], [440, -160, 5], [480, -140, 3.5], [400, -90, 4], [470, -70, 8], [380, -40, 3.6], [410, -14, 6], [380, 20, 3], [340, 40, 0], [480, -280, 6],
];
const HX0 = -170, HX1 = 500, HZ0 = -400, HZ1 = 60;
/** Height of the hill, blended into the land the map gives (`y`) at its edges. */
export function hillY(x: number, z: number, y: number): number {
  if (x < HX0 || x > HX1 || z < HZ0 || z > HZ1) return y; let s = 0, w = 0; for (const [a, c, h] of KNOWN) { const d = (a - x) ** 2 + (c - z) ** 2 + 60, k = 1 / (d * d); s += k * h; w += k; }
  const e = Math.min(x - HX0, HX1 - x, z - HZ0, HZ1 - z) / 34, t = e >= 1 ? 1 : e * e * (3 - 2 * e); return y + (s / w - y) * t;
}
export const HILL_BOX = { minX: HX0, maxX: HX1, minZ: HZ0, maxZ: HZ1 };

// ------------------------------------------------------------------ fixed places
/** Lowered kerbs of the whole district: x, z, radius. */
export const P = (x: number, z: number, y = 0): V3 => ({ x, y, z });
/** The subway: from the backstage door on Encore Street under Halogen and Lumen to the night market. Floor heights. */
export const SUB = { x: -274, hw: 6.4, y: -7.2, h: 5.6, n0: -214, n1: -168, s1: 48, s0: 98, st0: -92, st1: -8 } as const;
export const subwayLine = (): V3[] => [P(SUB.x, SUB.n0, 0.14), P(SUB.x, SUB.n1, SUB.y), P(SUB.x, -130, SUB.y), P(SUB.x, SUB.st0, SUB.y), P(SUB.x, SUB.st1, SUB.y), P(SUB.x, 20, SUB.y), P(SUB.x, SUB.s1, SUB.y), P(SUB.x, SUB.s0, 0.14)];
/** The arcade carries the plaza cut on to Encore Street. */
export const ARCADE = { a: [-81, -126] as P2, z: [-88, -256] as P2, hw: 8 } as const;
/** The atrium carries the line off the car park roof on to Paperclip Street. */
export const ATRIUM = { x: 94, hw: 21, s: -131, n: -250, door: 8.5 } as const;
/** Market alley: carries the alley of the core on west, under the high end of the hall roof, to Canal Row. */
export const MARKET: readonly P2[] = [[-142, 64], [-178, 66], [-198, 88], [-214, 98], [-234, 98], [-252, 108], [-262, 122]];
/** Roof route, straight south along x: across Lumen Street, up the market hall, over Canal Row, along two roofs, down to Fountain Avenue. */
export const ROOFS = { x: -214, hw: 7.5, z0: 48, lip: 106, yLip: 8.7, r1: [131, 182], y1: 5.6, r2: [194, 250], y2: 7.2, foot: 296 } as const;
/** The long deck behind Fountain Avenue that the fallen letters open: starts 2 m above the avenue, drops on to Halogen Street. */
export const LONGDECK: readonly V3[] = [{ x: 343.6, y: 14.4, z: -193 }, { x: 333, y: 14.4, z: -186 }, { x: 321, y: 14.1, z: -179.6 }, { x: 294, y: 12.9, z: -173.6 }, { x: 258, y: 10.8, z: -169.4 }, { x: 232, y: 9, z: -160 }, { x: 214, y: 7.6, z: -146 }, { x: 206, y: 6.9, z: -137 }];
/** Office steps: straight down the hill from Paperclip Street to Halogen Street, under the long deck. x, half width, [z, y] from the top. */
export const STEPS = { x: 262, hw: 7.5, line: [[-232, 8.9], [-207, 8.7], [-177, 4.9], [-152, 4.7], [-128, 4.5]] as [number, number][] } as const;
export const stepsY = (z: number): number => { const l = STEPS.line; if (z <= l[0][0]) return l[0][1]; for (let i = 0; i + 1 < l.length; i++) if (z <= l[i + 1][0]) return l[i][1] + ((l[i + 1][1] - l[i][1]) * (z - l[i][0])) / (l[i + 1][0] - l[i][0]); return l[l.length - 1][1]; };
/** The head office that stands across Fountain Avenue: s metres from rNE, half its depth. */
export const OVERKILL = { s: 94, half: 10, floor: 9.2, roof: 17 } as const;
/** Way of a downhill driver: heading of Fountain Avenue on the hill. */
export const DOWNHILL = Math.atan2(0.3619, -0.9322);
/** Catmull-Rom through the given points, s along their straight pieces. */
export function smooth(p: readonly V3[], s: number): V3 {
  let i = 0; for (; i < p.length - 2; i++) { const l = Math.hypot(p[i + 1].x - p[i].x, p[i + 1].z - p[i].z); if (s <= l) break; s -= l; } const a = p[Math.max(0, i - 1)], b = p[i], c = p[i + 1], d = p[Math.min(p.length - 1, i + 2)], t = Math.min(1, s / Math.hypot(c.x - b.x, c.z - b.z)), f = (k: 'x' | 'y' | 'z') => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t * t * t); return { x: f('x'), y: f('y'), z: f('z') };
}
