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
export const DECK_Y = 8.5;

// ------------------------------------------------------------------ streets
const n = (id: string) => ({ ...NODE[id] });
/** Heights of the crossings on the hill. Everything not named here is level with the core. */
export const HILL = { n1: 4.4, b2: 4.6, p1: 14.3, h2: 7 } as const;
export function glasshouseGraph(): RoadGraphDef {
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
      { id: 'meridian', name: 'Meridian Avenue', district: D, path: ['rS', { x: 45, z: 412, y: 1.4 }, { x: 36, z: 386, y: 0.6 }, 'gh_m1', { x: 3, z: 262 }, { x: 0, z: 188 }, 'sm', 'mm', 'nm', { x: 0, z: -178 }, { x: 0, z: -203 }, { x: 0, z: -252, y: 4.2 }, 'gh_n1', { x: 0, z: -291, y: 4.7 }, { x: 0, z: -404, y: 15.8 }, 'rN'], lanes: 2, shoulder: 4, speed: 17 },
      { id: 'lumen', name: 'Lumen Street', district: D, path: ['rW', { x: -400, z: 38, y: 0.6 }, 'gh_w1', { x: -250, z: 25 }, { x: -210, z: 20 }, 'mw', 'mm', 'me', { x: 214, z: -12 }, 'gh_l1', { x: 330, z: -16, y: 0.2 }, { x: 410, z: -14, y: 6 }, { x: 490, z: -7, y: 13.4 }, 'rE'], lanes: 2, shoulder: 3, speed: 16 },
      { id: 'canal', name: 'Canal Row', district: D, path: ['gh_c1', { x: -230, z: 118 }, 'sw', 'sm', 'se', { x: 200, z: 100 }, 'gh_c2'], lanes: 2, speed: 15 },
      { id: 'halogen', name: 'Halogen Street', district: D, path: ['gh_h1', { x: -236, z: -109 }, 'nw', 'nm', 'ne', { x: 176, z: -117 }, { x: 314, z: -118, y: 6.9 }, 'gh_h2'], lanes: 2, speed: 15 },
      { id: 'tanner', name: 'Tanner Street', district: D, path: ['gh_t1', { x: -150, z: -190 }, 'nw', { x: -155, z: -48 }, 'mw', 'sw'], lanes: 2, speed: 15 },
      { id: 'beacon', name: 'Beacon Street', district: D, path: ['gh_b2', { x: 164, z: -200, y: 1.6 }, { x: 150, z: -146 }, 'ne', 'me', { x: 152, z: 50 }, 'se', { x: 150, z: 160 }, 'gh_b1'], lanes: 2, speed: 15 },
      { id: 'gh_encore', name: 'Encore Street', district: D, path: ['gh_n1', { x: -19, z: -272, y: 4.3 }, { x: -118, z: -270, y: 0.1 }, 'gh_t1', { x: -250, z: -262 }, { x: -303, z: -232 }, { x: -322, z: -176 }, 'gh_h1'], lanes: 2, laneWidth: 4, shoulder: 3, speed: 15 },
      { id: 'gh_paperclip', name: 'Paperclip Street', district: D, path: ['gh_n1', { x: 19, z: -272, y: 4.3 }, { x: 94, z: -268, y: 4 }, 'gh_b2', { x: 198, z: -255, y: 4.9 }, { x: 354, z: -228, y: 14 }, 'gh_p1'], lanes: 2, speed: 15 },
      { id: 'gh_chimney', name: 'Chimney Row', district: D, path: ['gh_h1', { x: -323, z: -40 }, 'gh_w1', 'gh_c1', { x: -296, z: 230 }, 'gh_s1'], lanes: 2, speed: 15 },
      { id: 'gh_fountain', name: 'Fountain Avenue', district: D, path: ['rNE', { x: 420.2, z: -344.6, y: 23.8 }, { x: 380.2, z: -241.8, y: 14.5 }, 'gh_p1', { x: 367.5, z: -209, y: 14.1 }, { x: 338.4, z: -134, y: 7.2 }, 'gh_h2', { x: 325.9, z: -102, y: 6.8 }, { x: 299, z: -32.5, y: 0.2 }, 'gh_l1', { x: 279, z: 34 }, 'gh_c2', { x: 212, z: 158 }, 'gh_b1', { x: 92, z: 272 }, 'gh_m1', { x: -90, z: 334 }, 'gh_s1', { x: -330, z: 380, y: 0.6 }, 'rSW'], lanes: 2, laneWidth: 4, median: 3, shoulder: 2.5, speed: 18 },
      { id: 'gh_buffer', name: 'Buffer Street', district: D, path: ['gh_c2', { x: 330, z: 88 }, { x: 402, z: 100 }, { x: 440, z: 136, y: -1.6 }, { x: 451, z: 186, y: -5.6 }, { x: 451, z: 222, y: -5.6 }, { x: 436, z: 280, y: -1.4 }, { x: 400, z: 318 }, { x: 318, z: 330 }, { x: 236, z: 302 }, { x: 192, z: 254 }, 'gh_b1'], lanes: 1, laneWidth: 4.6, shoulder: 2.8, speed: 15 },
    ],
  };
}
export const MINE = new Set(['meridian', 'lumen', 'canal', 'halogen', 'tanner', 'beacon', 'gh_encore', 'gh_paperclip', 'gh_chimney', 'gh_fountain', 'gh_buffer']);
/** The nine crossings of the core, where the crash sites live. */
export const CORE_NODES = new Set(['nw', 'nm', 'ne', 'mw', 'mm', 'me', 'sw', 'sm', 'se']);

// ------------------------------------------------------------------ the shape of the hill
/** Known heights [x, z, y]: crossings, slopes, the foot of the ring. The land is a smooth sheet through them. */
const KNOWN: readonly (readonly [number, number, number])[] = [
  [0, -203, 0], [0, -228, 2.1], [0, -272, 4.4], [0, -330, 8.4], [0, -372, 12.6], [47, -270, 4.2], [94, -268, 4], [140, -262, 4.3], [178, -258, 4.6], [240, -248, 7.3], [300, -238, 10.8], [350, -229, 13.9], [374, -225, 14.3],
  [420, -345, 23.8], [400, -293, 19], [353, -172, 10.6], [332, -118, 7], [314, -70, 3.6], [299, -32, 0.2], [292, 0, 0], [280, 34, 0], [200, -117, 1.2], [245, -118, 3.4], [290, -118, 5.7], [164, -200, 1.6], [171, -232, 3.4], [150, -140, 0], [144, -60, 0], [220, -12, 0], [250, -60, 0.6],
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
/** Market alley: carries the alley of the core on west to Chimney Row. */
export const MARKET = { z: 64, x0: -164, x1: -298 } as const;
/** Roof route: up from the market, over Canal Row, down to Fountain Avenue. Deck heights. */
export const ROOFS = { x: -214, w: 15, up: [60, 88], y: 7.2, lip: 104, land: 138, ySouth: 5.6, end: 236, foot: 268 } as const;
/** The long deck behind Fountain Avenue that the fallen letter opens: from the wall beside the avenue to the drop over Halogen Street. */
export const LONGDECK = { y: 12.6, a: [346, -196] as P2, z: [206, -146] as P2, hw: 7 } as const;
export const OVERKILL = { s: 92 } as const;
const pt = (x: number, z: number, y?: number): RoadPoint => ({ x, z, y });
void pt;
