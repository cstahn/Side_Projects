/**
 * CANDY COAST, the town: hotels along the boulevard, their back yards on Linen Lane, and the white old town on the slope behind.
 *
 * THE THREAD: a way through all four old-town blocks, from Saltwater Road to Taffy Hill, under eight arches and across the market.
 * NEEDLE ALLEY: straight down from Marzipan Lane, over Linen Lane, up the roof of the dodgem hall and out over the boulevard.
 * THE STORM DRAIN: from the Thread down under Linen Lane, the hotels and the boulevard to the beach.
 */
import type { V3 } from '../../core/types';
import { Rng } from '../../core/rng';
import { mat, rect, withMat, type Mat, type P2, type WorldBuilder } from '../builder';
import { offsetLine, type LaneGraph } from '../lanes';
import { KERB } from '../roads';
import { line, put } from './furniture';
import type { Kit } from './kit';
import { arch, board, bulbs, Candy, chevron, faded, festoon, hotel, INK, Look, marks, Neo, Neon, say, Sign, Sweet, Tube, type Hotel } from './candy-build';
import { lighten } from './kit';
import { Shops } from './looks';
import { Board, rays } from './murals';
import { CONE, DODGEMS, DRAIN, SEA_FRONT, townY } from './candy-plan';
import type { Drive, Hole } from './candy-ground';
import { creeper, drawPlots, hook, plot, washing, type Block, type House, type Plot } from './candy-house';
import { cinema, parked, squareLife } from './candy-life';

/** Arrows on concrete: reflecting road paint. */
const ROADPAINT = mat(0xe2a93c, { layer: 33, m: 2, col2: 0xb98a3c, kind: 7, glow: 0.26, variant: 'road' });
export const F = SEA_FRONT + KERB, H = (z: number): number => townY(z) + KERB;
const V = (x: number, y: number, z: number): V3 => ({ x, y, z }), PI = Math.PI;
export const TOWN_HOLES: Hole[] = [{ x0: DRAIN.x - DRAIN.hw, x1: DRAIN.x + DRAIN.hw, z0: DRAIN.z0, z1: DRAIN.z1 }, { x0: 326, x1: 342, z0: 684, z1: 706 }];
/** Lowered kerbs, wherever a way leads off the road. */
export const TOWN_DRIVES: Drive[] = [
  // the Thread
  { x: -203, z: 620, r: 6 }, { x: -78, z: 621, r: 6 }, { x: -66, z: 621, r: 6 }, { x: 49, z: 621, r: 6 }, { x: 71, z: 621, r: 6 }, { x: 277, z: 594, r: 6 }, { x: 292, z: 594, r: 6 }, { x: 499, z: 620, r: 6 }, { x: -10, z: 579, r: 6 }, { x: 12, z: 658, r: 6 },
  // Needle Alley and the dodgem hall
  { x: 139, z: 556, r: 7 }, { x: 139, z: 659, r: 7 }, { x: 139, z: 674, r: 7 }, { x: 125, z: 674, r: 5 }, { x: 153, z: 674, r: 5 }, { x: 139, z: 747, r: 13 },
  // yards
  { x: -118, z: 671, r: 6 }, { x: -118, z: 736, r: 6 }, { x: -20, z: 671, r: 6 }, { x: -14, z: 743, r: 6 }, { x: 214, z: 673, r: 6 }, { x: 214, z: 746, r: 6 }, { x: 334, z: 672, r: 7 }, { x: 334, z: 744, r: 7 }, { x: 411, z: 671, r: 6 }, { x: 411, z: 742, r: 6 },
  // the promenade: ramps to the beach, the pier, minigolf
  { x: -234, z: 745, r: 11 }, { x: -30, z: 767, r: 7 }, { x: 150, z: 771, r: 7 }, { x: 262, z: 769, r: 20 }, { x: 440, z: 766, r: 8 }, { x: -46, z: 766, r: 6 },
];

/** z (or x) of a line beside a road at a given x (or z). off = metres outside the kerb, side +1 = right of the road's direction. */
export function beside(g: LaneGraph, road: string, side: 1 | -1, off: number): (v: number) => { x: number; z: number; h: number } {
  const L: V3[] = []; for (const s of g.segments) if (s.road === road) { const o = offsetLine(s.full, side * (s.halfWidth + off)); L.push(...(L.length ? o.slice(1) : o)); }
  const axis = Math.abs(L[L.length - 1].x - L[0].x) > Math.abs(L[L.length - 1].z - L[0].z) ? 'x' : 'z';
  return (v) => { for (let i = 0; i + 1 < L.length; i++) { const a = L[i], c = L[i + 1]; if ((a[axis] - v) * (c[axis] - v) <= 0 && a[axis] !== c[axis]) { const t = (v - a[axis]) / (c[axis] - a[axis]), dx = c.x - a.x, dz = c.z - a.z, l = Math.hypot(dx, dz); return { x: a.x + dx * t, z: a.z + dz * t, h: Math.atan2((dz / l) * -side, (-dx / l) * -side) }; } } const e = L[0]; return { x: e.x, z: e.z, h: 0 }; };
}

export function town(b: WorldBuilder, g: LaneGraph, kit: Kit, r: Rng): void {
  drain(b); dodgems(b, kit); hotels(b, g, kit); parlour(b, kit); const plots = oldTown(b, g, kit, r); market(b, kit, r, plots); yards(b, kit, r); cinema(b); squareLife(b, g); parked(b, g, (road, side, off) => beside(g, road, side, off));
}

// ------------------------------------------------------------------ the seafront
function hotels(b: WorldBuilder, g: LaneGraph, kit: Kit): void {
  const south = beside(g, 'cblvd', -1, 5.2), P = Sweet.pastel;
  const row: [number, number, number, Hotel][] = [
    [-157, 44, 20, { name: 'FLAMINGONE', floors: 6, col: P[0], neon: 'pink', seed: 11, style: 'deco', sale: 'EVERYTHING MUST FALL', low: 'NO POOL' }],
    [-94, 32, 19, { name: 'BED AND BREAKAGE', floors: 4, col: P[1], neon: 'mint', fin: 6, seed: 24, round: 3, sign: 'teal', rail: 0 }],
    [-42, 34, 20, { name: 'ADIOS', floors: 6, col: P[2], neon: 'coral', seed: 37, low: 'VACANT', rail: 2 }],
    [20, 44, 20, { name: 'THE OVERSTAY', floors: 7, col: P[3], neon: 'sky', round: 8, fin: 11, seed: 41, sign: 'blue', sale: 'CHECKOUT WAS 1987' }],
    [93, 34, 20, { name: 'SUNK COST INN', floors: 5, col: P[4], neon: 'bulb', fin: 7, seed: 53, sign: 'amber', rail: 1 }],
    [184, 38, 20, { name: 'PALMAGEDDON', floors: 8, col: P[5], neon: 'mint', fin: 12, seed: 61, low: 'SEA VIEW', rail: 2 }],
    [250, 44, 18, { name: 'WISH YOU WERE', floors: 4, col: P[3], trim: 0xe6e0d4, neon: 'cream', fin: 6, seed: 71, sign: 'red', rail: 0, sale: 'BY ORDER OF GRAVITY' }],
    [374, 58, 22, { name: 'THE LAST RESORT', floors: 9, col: P[2], trim: 0xe8dcc4, neon: 'pink', round: 9, fin: 14, seed: 83, sign: 'white', sale: 'DEMOLITION SUITE FREE' }],
    [436, 34, 20, { name: 'CHECKED OUT', floors: 6, col: P[1], neon: 'sky', fin: 10, seed: 97, sign: 'teal', rail: 1 }],
    [480, 38, 19, { name: 'SEA YOU LATER', floors: 4, col: P[4], neon: 'coral', fin: 6, seed: 101, round: 7 }],
  ];
  for (const [x, w, d, o] of row) { const z = Math.min(south(x - w / 2).z, south(x).z, south(x + w / 2).z); b.at(x, F, z - d / 2, Math.PI, () => hotel(b, kit, w, d, o)); }
  // the view past Taffy Hill: one more hotel, already half gone
  b.at(543, F, south(543).z - 11, Math.PI + 0.16, () => { hotel(b, kit, 30, 18, { name: 'VIEW', floors: 3, col: P[3], neon: 'mint', fin: 5, seed: 107, sign: 'blue', rail: 0, sale: 'NOW WITH MORE SKY' }); });
}
/** Two floors, a curved shop front, and the reason for everything on its roof (the cone itself is a set piece). */
function parlour(b: WorldBuilder, kit: Kit): void {
  b.at(309, F, 733, Math.PI, () => {
    const wall = Sweet.plaster(0xe2d3bf), trim = Sweet.plaster(0xefe9dc), foot: P2[] = [[-12, 8.5], [12, 8.5], [12, -4], [7.5, -8.5], [-12, -8.5]], up: P2[] = [[-10, 7], [10, 7], [10, -2.5], [6, -6.5], [-10, -6.5]]; b.extrude(foot, 0, 5, wall, { top: Look.roof, aoBase: 0.5, aoRise: 2 }); b.solidPoly(foot, -1, 9.6, 'wall');
    b.extrude(up, 5, 9.6, wall, { top: Look.roof, aoBase: 0.75 }); for (const [p, y] of [[foot, 5], [up, 9.6]] as const) b.extrude(p.map(([x, z]) => [x * 1.02, z * 1.025] as P2), y - 0.12, y + 0.34, trim, { top: trim });
    // shop windows all round the corner, a canvas awning over them
    const shop = (ax: number, az: number, cx: number, cz: number, k: number) => b.sign(ax, az, cx, cz, 0.1, 3.3, Shops.mat(k, 0xe6ded0, 0x8f3a34), [0, 0.012, 1, 0.745]); for (let i = 0; i < 3; i++) shop(6.8 - i * 6, -8.53, 0.95 - i * 6, -8.53, [0, 3, 0][i]); shop(12.02, -3.8, 7.75, -8.2, 3);
    for (let i = 0; i < 24; i++) { const x = 6.9 - i * 0.775, m = mat(i % 2 ? 0xe6decd : 0xa5453b, { gloss: 0.03 }); b.quad(V(x, 3.42, -10.2), V(x - 0.775, 3.42, -10.2), V(x - 0.775, 4.25, -8.5), V(x, 4.25, -8.5), m); b.quad(V(x, 3.14, -10.2), V(x - 0.775, 3.14, -10.2), V(x - 0.775, 3.42, -10.2), V(x, 3.42, -10.2), m); } b.quad(V(-11.7, 3.4, -10.18), V(6.9, 3.4, -10.18), V(6.9, 4.22, -8.5), V(-11.7, 4.22, -8.5), mat(0x7a5a4c), 0, 0, 1, 1, 0.6, 0.6);
    say(b, 'BRAIN FREEZE', -2.1, 5.75, -6.78, 0, 1.5, Sign.red, { deep: 0.14, max: 14.5 }); say(b, '40 FLAVOURS OF REGRET', -2.1, 8.0, -6.6, 0, 0.72, INK, { narrow: true });
    bulbs(b, [V(-12.2, 5.4, -8.8), V(7.6, 5.4, -8.8), V(12.3, 5.4, -4.1)], 0.9, 0.12, Neo.bulb, 6); b.lamp({ x: -3, y: 3, z: -11, color: 0xffd8b4, intensity: 1.3, radius: 13, halo: 0 });
    // the cradle that holds the cone
    b.cyl(2.5, 9.6, -4, 2.6, 0.7, Look.metalDark, { seg: 12 }); for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) b.beam(2.5 + x * 2.4, 9.8, -4 + z * 2.4, 2.5 + x * 1.5, 12.2, -4 + z * 1.5, 0.18, Sweet.steel);
  });
  // its other walls: five lollies out of fibreglass and a name on the side everybody drives past, pipes and caged lamps at the back
  b.at(321, F, 733, -Math.PI / 2, () => {
    for (let i = 0; i < 5; i++) { const x = 6.8 - i * 3.4, c = [0xa8404a, 0x86a890, 0xcf9a4e, 0x8a93b0, 0xc06a48][i], m = mat(c, { gloss: 0.62 }); b.box(x, 1.5, -0.13, 1.5, 1.75, 0.2, m, { bevel: 0.07, skipBack: true, skipTop: true }); b.cyl(x, 3.05, -0.13, 0.75, 0.42, m, { seg: 10, r2: 0.42 }); b.box(x, 0.72, -0.1, 0.24, 0.8, 0.08, mat(0xcaa577, { gloss: 0.2 }), { skipBack: true }); b.quad(V(x + 0.55, 2.6, -0.24), V(x + 0.3, 2.6, -0.24), V(x + 0.3, 3.0, -0.24), V(x + 0.55, 3.0, -0.24), mat(lighten(c, 0.7), { gloss: 0.7 })); }
    b.box(0, 5.5, 1.6, 15, 2.4, 0.24, Sweet.steelDark, { bottom: true }); say(b, 'COLD COMFORT', 0, 6.05, 1.46, 0, 1.3, Sign.white, { max: 13.6 }); bulbs(b, [V(7.6, 5.4, 1.4), V(-7.6, 5.4, 1.4)], 1.1, 0.12, Neo.bulb, 7); b.lamp({ x: 0, y: 3.4, z: -4, color: 0xffd8b4, intensity: 1.1, radius: 13, halo: 0 });
  });
  b.at(0, F, 0, 0, () => { b.chunkAt(306, 728); kit.serviceWall([321, 724.5], [297, 724.5], 5, 1); kit.serviceWall([297, 724.5], [297, 736], 5, 0.8); });
  // on Sherbet Street the wall belongs to whoever drives past
  b.at(296.98, F, 733, PI / 2, () => { b.at(-1.2, 1.35, 0, 0, () => rays('cream', 'coral', 'sky')(new Board(b, 11.2, 3.0))); say(b, 'ONE MORE SCOOP', -1.2, 4.5, -0.02, 0, 0.34, INK, { narrow: true }); });
  b.anchor('cone-brainfreeze', CONE.x, CONE.z, Math.PI, 40, 6); b.anchors[b.anchors.length - 1].pos.y = CONE.y;
}

/** A hall with the arena at street level (drive through from Linen Lane to the boulevard) and a roof you can launch from. */
function dodgems(b: WorldBuilder, kit: Kit): void {
  const { x0, x1, z0, z1, cx, hw, top } = DODGEMS, T = SEA_FRONT + top - 4 + 0.0, rise = T - F, Y = (z: number) => F + (rise * (z - z0)) / (z1 - z0), steel = mat(0x56646c, { gloss: 0.45 }), red = Sweet.sheet(0xd2cabb), band = Sweet.sheet(0x9a4236), roofY = F + 6.6;
  // the ramp over the middle
  const cuts = [0, 0.2, 0.4, 0.6, 0.8, 1].map((t) => z0 + (z1 - z0) * t); b.chunkAt(cx, 706);
  for (let i = 0; i < 5; i++) { const a = cuts[i], c = cuts[i + 1]; b.strip([V(cx + hw, Y(a), a), V(cx + hw, Y(c), c)], [V(cx - hw, Y(a), a), V(cx - hw, Y(c), c)], Look.concreteFloor); const u = (z: number) => Math.max(F - 0.05, Y(z) - 0.55); for (const s of [-1, 1]) { const A = V(cx + s * hw, u(a), a), D = V(cx + s * hw, u(c), c), E = V(cx + s * hw, Y(c), c), G = V(cx + s * hw, Y(a), a); s > 0 ? b.quad(D, A, G, E, steel) : b.quad(A, D, E, G, steel); b.beam(cx + s * (hw - 0.1), Y(a) + 0.32, a, cx + s * (hw - 0.1), Y(c) + 0.32, c, 0.34, Look.hazard, 0.5); marks(b, V(cx + s * (hw - 0.1), Y(a) + 0.62, a), V(cx + s * (hw - 0.1), Y(c) + 0.62, c), 4, Neo.bulb, 0.17); } if (i > 0) b.quad(V(cx - hw, u(a), a), V(cx + hw, u(a), a), V(cx + hw, u(c), c), V(cx - hw, u(c), c), steel); }
  { const len = Math.hypot(z1 - z0, rise), a = Math.atan2(rise, z1 - z0); b.at(cx, (T + F) / 2, (z0 + z1) / 2, Math.PI, () => { b.solid(0, -0.25, 0, hw, 0.25, len / 2, 'concrete'); for (const s of [-1, 1]) b.solid(s * (hw - 0.1), 0.35, 0, 0.16, 0.4, len / 2 - 1, 'wall'); }, a); b.hull([V(cx - hw, F - 0.4, z0), V(cx + hw, F - 0.4, z0), V(cx - hw, F - 0.4, z0 + 26), V(cx + hw, F - 0.4, z0 + 26), V(cx - hw, Y(z0 + 26) - 0.4, z0 + 26), V(cx + hw, Y(z0 + 26) - 0.4, z0 + 26), V(cx - hw, F, z0), V(cx + hw, F, z0)], 'wall'); }
  b.ground(rect(cx - hw, z0, cx + hw, z1), (_x, z) => Y(z), true);
  for (let z = z0 + 8; z < z1 - 4; z += 9) chevron(b, cx, z + 2.2, 2.6, (_x, q) => Y(q) + 0.02, { rise: 2.2, m: ROADPAINT });
  // side roofs, outer walls with neon frames, columns
  for (const s of [-1, 1]) {
    const a = s < 0 ? x0 : cx + hw + 0.4, c = s < 0 ? cx - hw - 0.4 : x1, mx = (a + c) / 2; b.box(mx, roofY, (z0 + z1) / 2, c - a, 0.6, z1 - z0, red, { bottom: true, top: Look.roof }); b.solid(mx, roofY + 0.3, (z0 + z1) / 2, (c - a) / 2, 0.3, (z1 - z0) / 2, 'wall');
    const wx = s < 0 ? x0 : x1; b.box(wx, F - 0.2, (z0 + z1) / 2, 0.5, 6.8, z1 - z0, red, { aoBase: 0.4, solid: 'wall' }); { const q = [V(wx + s * 0.27, roofY - 1.2, z0), V(wx + s * 0.27, roofY - 1.2, z1), V(wx + s * 0.27, roofY + 0.62, z1), V(wx + s * 0.27, roofY + 0.62, z0)], l = (z1 - z0) / 4; s < 0 ? b.quad(q[0], q[1], q[2], q[3], band, 0, 0, l, 0.45) : b.quad(q[1], q[0], q[3], q[2], band, 0, 0, l, 0.45); }
    for (const z of [z0 + 0.4, z1 - 0.4]) { b.box(s < 0 ? x0 + 1.4 : x1 - 1.4, F, z, 2.6, 6.6, 0.7, red, { solid: 'wall', aoBase: 0.4 }); b.box(cx + s * (hw + 1.2), F, z, 1.4, 6.6, 0.7, steel, { solid: 'wall', aoBase: 0.4 }); b.det(() => b.box(cx + s * (hw + 1.2), F, z, 1.5, 1.1, 0.8, Look.hazard)); }
    // ceiling grid with sparks waiting to happen, tubes, painted track
    for (let z = z0 + 6; z < z1; z += 10) { b.box(mx, roofY - 0.25, z, c - a - 3, 0.08, 0.14, Neo.cream, { bottom: true, skipTop: true }); b.lamp({ x: mx, y: roofY - 1.6, z, color: 0xffe2c0, intensity: 0.8, radius: 11, halo: 0 }); }
  }
  for (const z of [z0 + 30, z0 + 44]) for (const s of [-1, 1]) b.box(cx + s * (hw + 0.9), F, z, 0.6, 6.6, 0.6, steel, { solid: 'wall' });
  b.flat(rect(x0 + 0.4, z0 + 26.5, x1 - 0.4, z1), F + 0.015, STEELFLOOR); for (const s of [-1, 1]) b.flat(s < 0 ? rect(x0 + 0.4, z0, cx - hw - 0.1, z0 + 26.5) : rect(cx + hw + 0.1, z0, x1 - 0.4, z0 + 26.5), F + 0.015, STEELFLOOR);
  b.at(0, F, 0, 0, () => { b.chunkAt(x0, (z0 + z1) / 2); kit.serviceWall([x0 - 0.27, z0], [x0 - 0.27, z1], 6, 0.8); kit.serviceWall([x1 + 0.27, z1], [x1 + 0.27, z0], 6, 0.8); });
  for (const s of [-1, 1]) { const x = s < 0 ? x0 - 0.3 : x1 + 0.3; bulbs(b, [V(x + s * 0.1, F + 7.35, z0), V(x + s * 0.1, F + 7.35, z1)], 1.6, 0.13, Neo.bulb); b.at(x + s * 0.03, F + 5.75, (z0 + z1) / 2, s < 0 ? Math.PI / 2 : -Math.PI / 2, () => { say(b, 'NO HITTING', 13, 0, 0, 0, 1.05, withMat(Sign.white, { glow: 0.22 })); say(b, 'EVERYBODY DOES', -14, 0, 0, 0, 1.05, withMat(Sign.white, { glow: 0.22 }), { max: 20 }); }); }
  // names: box letters on a dark panel with a frame of bulbs
  b.at(cx, roofY, z1 + 0.2, Math.PI, () => { for (const s of [-1, 1]) b.box(s * 13.6, 0.5, 0.4, 16.5, 3.6, 0.5, Sweet.steelDark, { bottom: true }); say(b, 'DODGE', 13.6, 1.2, -0.03, 0, 2.2, Sign.red, { deep: 0.16 }); say(b, 'THIS', -13.6, 1.2, -0.03, 0, 2.2, Sign.amber, { deep: 0.16 }); for (const s of [-1, 1]) bulbs(b, [V(s * 13.6 - 8.1, 0.65, 0.08), V(s * 13.6 + 8.1, 0.65, 0.08), V(s * 13.6 + 8.1, 3.95, 0.08), V(s * 13.6 - 8.1, 3.95, 0.08), V(s * 13.6 - 8.1, 0.65, 0.08)], 0.9, 0.14, Neo.bulb, 11); });
  b.at(cx, roofY - 0.9, z0 - 0.3, 0, () => { for (const s of [-1, 1]) { b.box(s * 14, 0, 0, 13, 1.5, 0.4, Sweet.steelDark, { bottom: true }); say(b, s > 0 ? 'REAL CARS' : 'WELCOME', s * 14, 0.38, -0.27, 0, 0.8, Sign.white); } });
  b.lamp({ x: cx, y: F + 4, z: z1 + 4, color: 0xffd0a0, intensity: 0.9, radius: 17, halo: 0 });
  for (const [x, z, h] of [[122, 712, 0.4], [121, 698, 2], [121.4, 727, 1.1], [158.4, 694, 5], [156, 708, 3.3], [158, 720, 0.2], [139, 726, 1.6], [120.6, 687, 4.4], [155, 728, 2.6], [135, 716, 5.2]]) put(b, 'dodgem', x, z, h, { y: F, ...faded('dodgem', x, z) });
  line(b, 'tyre_stack', x0 + 1.6, z0 + 8, x0 + 1.6, z1 - 6, 8.4, 0, { y: F }); line(b, 'tyre_stack', x1 - 1.6, z0 + 8, x1 - 1.6, z1 - 6, 8.4, 0, { y: F });
}

/** The track of the dodgems: steel plates, scratched dull by thirty summers. */
const STEELFLOOR = mat(0x7d8286, { layer: 35, m: 4, col2: 0x3a3e40, gloss: 0.55, variant: 'road' });

// ------------------------------------------------------------------ the storm drain
/** Height of the drain floor. */
export const drainY = (z: number): number => { const { z0, z1, y, zOut } = DRAIN; if (z < z1) return H(z0) + ((y - H(z0)) * Math.max(0, z - z0)) / (z1 - z0); return z < zOut - 18 ? y : y + (1.1 - y) * Math.min(1, (z - zOut + 18) / 18); };
function drain(b: WorldBuilder): void {
  const { x, hw, z0, z1, zOut } = DRAIN, m = mat(0x8a867b, { layer: 3, m: 4, col2: 0x4e4a40, gloss: 0.3 }), fl = mat(0x5a5850, { layer: 1, m: 6, col2: 0x2b2a26, gloss: 0.75, variant: 'road' }), Z = [z0, 620, 636, z1, 664, 684, 706, 728, 748, zOut - 18, zOut - 9, zOut], pts: V3[] = [], idx: number[] = [];
  Z.forEach((z, i) => { pts.push(V(x - hw, drainY(z), z), V(x + hw, drainY(z), z)); if (i) { const k = i * 2; idx.push(k - 2, k, k - 1, k - 1, k, k + 1); } }); b.mesh(pts, idx, 'concrete'); b.ground(rect(x - hw, z0, x + hw, z1), (_x, z) => drainY(z), true);
  for (let i = 0; i + 1 < Z.length; i++) {
    const a = Z[i], c = Z[i + 1], ya = drainY(a), yc = drainY(c), open = c <= z1; b.chunkAt(x, (a + c) / 2); b.quad(V(x - hw, yc, c), V(x + hw, yc, c), V(x + hw, ya, a), V(x - hw, ya, a), fl, 0, c / 6, (hw * 2) / 6, a / 6);
    const t = (z: number) => (open ? H(z) + 0.02 : F - 0.34); for (const s of [-1, 1]) { const q = [V(x + s * hw, ya, a), V(x + s * hw, yc, c), V(x + s * hw, t(c), c), V(x + s * hw, t(a), a)]; s > 0 ? b.quad(q[0], q[1], q[2], q[3], m, a / 4, 0, c / 4, 0.8, 0.45, 0.9) : b.quad(q[1], q[0], q[3], q[2], m, c / 4, 0, a / 4, 0.8, 0.45, 0.9); }
    if (!open) b.quad(V(x - hw, F - 0.34, a), V(x + hw, F - 0.34, a), V(x + hw, F - 0.34, c), V(x - hw, F - 0.34, c), m, 0, 0, 2, 4, 0.5, 0.5);
  }
  for (const s of [-1, 1]) { b.solid(x + s * (hw + 0.4), 1.6, (z1 + zOut) / 2, 0.4, 2.2, (zOut - z1) / 2, 'wall'); b.hull([z0 + 1, z1].flatMap((z) => [0.02, 0.8].flatMap((k) => [V(x + s * (hw + k), H(z) - 0.02, z), V(x + s * (hw + k), Math.min(drainY(z), H(z) - 0.1) - 0.5, z)])), 'wall'); }
  b.solid(x, F - 0.2, (z1 + zOut) / 2 + 1, hw, 0.14, (zOut - z1) / 2 - 1, 'concrete');
  // lamps, a lip with hazard paint, a grate at the far end that will not survive
  for (let z = z1 + 5, i = 0; z < zOut - 6; z += 9.5, i++) { const s = i & 1 ? 1 : -1; b.box(x + s * (hw - 0.14), 2.9, z, 0.2, 0.3, 1.1, z > 720 ? Neo.cream : Tube.sodium, { bottom: true }); b.lamp({ x: x + s * (hw - 1), y: 2.4, z, color: z > 720 ? 0xfff0dc : Neon.sodium, intensity: 1.35, radius: 13, halo: 0.8 }); }
  b.box(x, F - 0.4, z1 + 0.2, hw * 2 + 1, 1.2, 0.4, Look.hazard, { bottom: true }); for (const s of [-1, 1]) line(b, 'fence_chain', x + s * (hw + 0.7), z0 + 4, x + s * (hw + 0.7), z1 - 2, 3.1, Math.PI / 2);
  b.at(x, 0, zOut + 0.1, Math.PI, () => { b.box(0, F - 0.3, 0, hw * 2 + 2, 0.9, 0.5, Sweet.wallSea, { bottom: true }); });
  put(b, 'fence_chain', x - 1.6, zOut - 1, 0, { y: drainY(zOut - 1) }); put(b, 'fence_chain', x + 1.6, zOut - 1, 0, { y: drainY(zOut - 1) }); put(b, 'crate', x - 1.4, 700, 0.3, { y: DRAIN.y }); put(b, 'barrel', x + 2.2, 728, 0, { y: DRAIN.y }); put(b, 'crate', x + 2, 676, 0.1, { y: DRAIN.y });
}

// ------------------------------------------------------------------ the old town
function oldTown(b: WorldBuilder, g: LaneGraph, kit: Kit, r: Rng): Plot[] {
  const plots: Plot[] = [], blocks: Block[] = []; /** Two feet of an archway, for the houses that lean on them. */ const feet = (x: number, z: number, h: number, span: number, side: number, t: number, top: number): void => { for (const s of [-1, 1]) { const o = s * (span + side) / 2; blocks.push({ x: x + Math.cos(h) * o, z: z - Math.sin(h) * o, h, hx: side / 2, hz: t / 2, top }); } };
  let n = 0; const put1 = (x: number, z: number, h: number, w: number, d: number, o: Partial<House> = {}) => { n++; plots.push(plot(b, x, H(z), z, h, w, d, r, { h: r.pick([6.2, 6.4, 9.2, 6.6]), down: 2.4, seed: n * 7, tiles: r.chance(0.32), dome: false, balcony: r.chance(0.35), ...o })); };
  /** Houses side by side along one side of a road, fronts to the street. gaps = stretches left open. */
  const along = (road: string, side: 1 | -1, from: number, to: number, gaps: [number, number][], o: { d?: number; back?: number; dome?: number } = {}) => {
    const L = beside(g, road, side, (o.back ?? 3.4) + (o.d ?? 9) / 2), s = Math.sign(to - from), list: { m: number; w: number; a: number; c: number }[] = []; let v = from;
    while ((to - v) * s > 6) { const w = Math.min(Math.abs(to - v), r.range(7.4, 11.5)), m = v + (s * w) / 2, gap = gaps.find(([a, c]) => m + w / 2 > a && m - w / 2 < c); if (gap) { v = s > 0 ? gap[1] : gap[0]; continue; } list.push({ m, w, a: v, c: v + s * w }); v += s * w; }
    list.forEach((q, k) => { const p = L(q.m), joined = (n: number) => list[n] !== undefined && Math.min(Math.abs(list[n].c - q.a), Math.abs(list[n].a - q.c)) < 0.1; put1(p.x, p.z, p.h, q.w - 0.3, (o.d ?? 9) + r.range(-1, 1), { dome: k === o.dome, blind: joined(k - 1) && joined(k + 1) }); });
  };
  // Marzipan Lane, both sides
  along('cmarz', 1, -196, -86, [[-150, -136]], { dome: 4 }); along('cmarz', 1, -58, 40, [[-17, -3]]); along('cmarz', 1, 76, 270, [[130, 148], [205, 223]], { dome: 9 }); along('cmarz', 1, 298, 490, [[392, 408]], { dome: 2 });
  along('cmarz', -1, -190, 40, [[-80, -62], [-150, -140]], { d: 8, dome: 6 }); along('cmarz', -1, 80, 486, [[134, 144], [276, 292], [360, 374]], { d: 8, dome: 11 });
  // Linen Lane, north side
  along('clinen', -1, -178, -84, []); along('clinen', -1, -56, 42, [[4, 20]]); along('clinen', -1, 78, 272, [[130, 148], [200, 228]]); along('clinen', -1, 300, 494, [[330, 338]]);
  // the four short streets
  for (const [road, a] of [['cnougat', 1], ['cnougat', -1], ['csherbet', 1], ['csherbet', -1]] as const) along(road, a, 604, 646, [road === 'csherbet' ? [586, 606] : [612, 630]], { d: 8 });
  along('ctaffy', 1, 580, 644, [[611, 629]], { d: 8 }); along('csalt', -1, 586, 646, [[611, 630]], { d: 8 });
  // arches: the Thread, Needle Alley, one over each end of Marzipan Lane
  for (const [x, z, h, text, col] of [[-196, 620, Math.PI / 2, 'THE THREAD', 0xccc0ab], [-86, 621, Math.PI / 2, '', 0xc49f74], [-57, 621, Math.PI / 2, 'MARKET', 0xcfc6b5], [40.5, 621, Math.PI / 2, 'MARKET', 0xcfc6b5], [80, 621, Math.PI / 2, '', 0xc49f74], [271, 594, Math.PI / 2, '', 0xc99c80], [299, 594, Math.PI / 2, '', 0xb7c1bd], [491, 620, Math.PI / 2, 'THE THREAD', 0xccc0ab], [-10, 588, 0, 'MARKET', 0xcfc6b5], [12, 649, 0, 'MARKET', 0xcfc6b5], [139, 568, 0, 'MIND THE EARS', 0xd6c7a6], [139, 650, 0, 'TOLD YOU', 0xd6c7a6]] as const) { b.at(x, H(z), z, h, () => arch(b, 9.6, 5.6, 5, { room: true, side: 1.7, down: 1.6, col, text, back: text === 'MARKET' })); feet(x, z, h, 9.6, 1.7, 5, H(z) + 7.2); }
  for (const [x, w] of [[-112, 16.6], [226, 16.6], [452, 16.6]] as const) { const L = beside(g, 'cmarz', 1, -6.2), p = L(x); b.at(p.x, H(p.z), p.z, p.h + Math.PI / 2, () => arch(b, w, 7.2, 4.4, { side: 1.4, over: 1.2, down: 1, col: 0xcfc6b5 })); feet(p.x, p.z, p.h + Math.PI / 2, w, 1.4, 4.4, H(p.z) + 8.4); }
  for (const [x, z, h, u] of [[-57, 621, PI / 2, 5.6], [40.5, 621, PI / 2, -5.6], [80, 621, -PI / 2, 5.6], [-10, 588, PI, 5.6], [12, 649, 0, -5.6], [-196, 620, -PI / 2, -5.6], [491, 620, PI / 2, 5.6]] as const) b.at(x, H(z), z, h, () => b.at(0, 0, -2.5, 0, () => creeper(b, u, -0.1, 6.8, 1.5, new Rng(Math.round(x * 3 + z)), true)));
  // the Thread itself: cobbles, lanterns, things to clip
  const T: [number, number][] = [[-196, 620], [-150, 619], [-86, 621], [-57, 621], [40, 621], [80, 621], [130, 612], [170, 597], [200, 594], [271, 594], [299, 594], [340, 598], [370, 618], [430, 624], [491, 620]];
  for (let i = 0; i + 1 < T.length; i++) { const [ax, az] = T[i], [cx, cz] = T[i + 1]; if ((ax === -86 && cx === -57) || (ax === 40 && cx === 80) || (ax === 271 && cx === 299)) continue; cobbles(b, ax, az, cx, cz, 5); }
  for (const [a, c] of [[556, 590], [590, 648], [648, 658]]) cobbles(b, 139, a, 139, c, 5);
  // inside the blocks: walls of garden houses that close the view, palms, washing
  for (const [x, z, h, w, d, o] of [[-172, 597, 0, 12, 8, { dome: true }], [-124, 600, 0.05, 11, 8, {}], [104, 640, Math.PI, 12, 7, { dome: true }], [180, 572, 0, 10, 7, {}], [184, 622, Math.PI, 14, 9, { h: 9.4, tiles: true }], [244, 622, 0, 16, 10, { h: 9.4, tiles: true }], [322, 624, 0, 14, 10, { h: 9.4, dome: true }], [452, 596, Math.PI, 14, 8, { dome: true }]] as const) put1(x, z, h, w, d, { lampOn: [0, 2], ...o });
  // rows of small houses make the Thread and Needle Alley narrow
  const row = (x0: number, z0: number, x1: number, z1: number, h: number, step = 9.4, d = 7.4) => { const L = Math.hypot(x1 - x0, z1 - z0), k = Math.max(1, Math.round(L / step)), a = Math.atan2(-(z1 - z0), x1 - x0); for (let i = 0; i < k; i++) { const t = (i + 0.5) / k; put1(x0 + (x1 - x0) * t, z0 + (z1 - z0) * t, h + a, L / k - 0.4, d, { blind: i > 0 && i < k - 1, h: r.pick([5.8, 6.2, 6.4, 8.8]), lampOn: i % 2 ? [] : [0] }); } };
  row(129.4, 566, 129.4, 602, 0, 9); row(148.8, 602, 148.8, 566, 0, 9); row(129.4, 622, 129.4, 654, 0, 8.4); row(148.8, 654, 148.8, 613, 0, 8.4);
  row(-186, 609.4, -158, 609.2, Math.PI); row(-116, 610.4, -92, 611, Math.PI); row(-186, 630, -132, 630, 0); row(-112, 631, -92, 631.4, 0); row(86, 611, 122, 602.6, Math.PI); row(88, 631, 122, 624, 0); row(172, 606.4, 200, 605, 0); row(160, 588, 206, 583.6, Math.PI); row(224, 584, 264, 584, Math.PI); row(222, 604.4, 266, 604.4, 0); row(306, 584, 336, 587, Math.PI); row(304, 605, 340, 608.6, 0); row(352, 594, 372, 607, Math.PI, 9, 7); row(414, 612.4, 484, 610, Math.PI); row(366, 630, 424, 635, 0); row(436, 634.6, 484, 630.6, 0);
  // the four corners of Market Square and Coach Yard on Grand Parade: shops below, balconies above, the archways between them
  for (const [x, z, h, w, d, o] of [[43, 605.6, -Math.PI / 2, 15.6, 8.4, { trade: 'gelato', h: 9.2 }], [43, 636.4, -Math.PI / 2, 15.6, 8.4, { trade: 'cafe', h: 6.6 }], [77.5, 606.6, Math.PI / 2, 13.6, 8, { trade: 'surf', h: 6.6 }], [77.5, 636.2, Math.PI / 2, 15.2, 8, { trade: 'bakery', h: 9.2 }]] as const) { n++; plots.push(plot(b, x, H(z), z, h, w, d, r, { down: 2.4, seed: n * 7, balcony: true, quiet: true, ...o })); }
  clockTower(b, 398, 604); blocks.push({ x: 398, z: 604, h: 0, hx: 3.2, hz: 3.2, top: H(604) + 15 });
  drawPlots(b, g, plots, blocks, [T, [[139, 556], [139, 658]]], { x0: -52, x1: 38, z0: 598, z1: 646 });
  for (const [a, c] of [[[-150, 612], [-140, 628]], [[-110, 612], [-100, 630]], [[118, 606], [112, 622]], [[196, 588], [200, 601]], [[236, 588], [240, 601]], [[320, 590], [324, 604]], [[384, 612], [388, 630]], [[440, 614], [444, 632]], [[134, 584], [144, 590]], [[134, 610], [144, 616]], [[134, 636], [144, 640]]] as const) { const p = hook(plots, a[0], a[1], 5.9), q = hook(plots, c[0], c[1], 5.9); if (p && q) festoon(b, p, q, 0.9, 4); }
  // washing between the houses, where the Thread and Needle Alley are narrow
  const own = new Rng(77); for (const [x, z, dx, dz] of [[-172, 619.6, 0, 1], [-162, 619.4, 0, 1], [-120, 621, 0, 1], [139, 575, 1, 0], [139, 598, 1, 0], [139, 628, 1, 0], [139, 644, 1, 0], [186, 595.6, 0, 1], [250, 594, 0, 1], [312, 595.4, 0, 1], [330, 597, 0, 1], [456, 622.4, 0, 1], [470, 621.6, 0, 1]] as const) { const p = hook(plots, x - dx * 3, z - dz * 3, 4.9), q = hook(plots, x + dx * 3, z + dz * 3, 4.9); if (p && q && Math.hypot(p.x - q.x, p.z - q.z) < 14) { b.chunkAt(x, z); washing(b, p, q, own, 0.4); } }
  for (const [t, x, z, h] of [['fruit_stall', -140, 627, 0], ['crate', -160, 625.5, 0.2], ['crate', -158.6, 626, 0.4], ['planter', -120, 614.5, 0], ['bench', -104, 627, 0], ['bin', -98, 615, 0], ['fruit_stall', 96, 627.5, 0], ['crate', 108, 610, 0.3], ['planter', 126, 620, 0.4], ['pallet', 160, 606.5, 0.2], ['crate', 184, 600.6, 0], ['barrel', 186, 588.5, 0], ['noodle_stall', 232, 601.5, 0], ['crate', 256, 588.6, 0.2], ['bench', 262, 600, 0], ['planter', 318, 604, 0.2], ['fruit_stall', 352, 598, -0.6], ['bench', 388, 629.5, 0], ['planter', 416, 629.6, 0], ['noodle_stall', 440, 616, Math.PI], ['crate', 470, 627, 0.1], ['crate', 471.4, 626.6, 0.5], ['bin', 480, 615, 0], ['crate', 135.4, 578, 0], ['bin', 142.8, 600, 0], ['planter', 134.9, 624, 1.57], ['crate', 142.6, 634, 0.3], ['bin', 135.2, 645, 0]] as const) put(b, t, x, z, h);
  for (const [x, z] of [[-154, 611], [-134, 629], [-106, 612.5], [92, 612], [122, 604], [158, 612], [260, 606], [312, 612], [356, 632], [378, 610], [424, 612], [446, 632], [474, 612]] as const) put(b, 'palm', x, z, r.range(0, 6));
  // palms and lamps on the ridge, so that the edge of the town is not a line of backs
  for (let x = -236; x < 540; x += 77) if (Math.abs(x - 60) > 26 && Math.abs(x - 508) > 16) put(b, 'palm', x, 539 + (x % 3), x);
  return plots;
}
/** Setts out of the photograph, in courses of two metres along the way, every other one turned round so that their edges meet. */
function cobbles(b: WorldBuilder, ax: number, az: number, cx: number, cz: number, hw: number): void {
  const L = Math.hypot(cx - ax, cz - az), k = Math.ceil(L / 14), nx = -(cz - az) / L, nz = (cx - ax) / L, n = Math.round(hw), P = (t: number, o: number): V3 => { const x = ax + (cx - ax) * t + nx * o, z = az + (cz - az) * t + nz * o; return V(x, H(z) + 0.014, z); };
  for (let j = 0; j < k; j++) { const t = j / k, u = (j + 1) / k; b.chunkAt(ax + ((cx - ax) * (t + u)) / 2, az + ((cz - az) * (t + u)) / 2); for (let i = 0; i < n; i++) { const o = -hw + (i * hw * 2) / n, q = o + (hw * 2) / n, v = i % 2 ? [0.49, 0.01] : [0.01, 0.49], e = (s: number) => (s === 0 || s === n ? 0.7 : 1); b.quad(P(t, q), P(u, q), P(u, o), P(t, o), SETTS, (t * L) / 4, v[0], (u * L) / 4, v[1], e(i + 1), e(i)); } }
}
const BAND = mat(0x6d655b, { layer: 30, m: 1, col2: 0x57503f, gloss: 0.28, variant: 'road' });
const SETTS = mat(0x9d9283, { layer: 30, m: 1, col2: 0x7d725c, gloss: 0.22, variant: 'road' });
/** It has said five to midnight for as long as anyone can remember. */
function clockTower(b: WorldBuilder, x: number, z: number): void {
  b.at(x, H(z), z, 0, () => {
    const m = Sweet.plaster(0xd9cdb6); b.box(0, -2, 0, 6.4, 17, 6.4, m, { bevel: 0.3, solid: 'wall', aoBase: 0.5 }); b.box(0, 15, 0, 7.4, 0.7, 7.4, Sweet.white, { bottom: true }); for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box(sx * 2.6, 15.7, sz * 2.6, 1.1, 4, 1.1, m); b.box(0, 19.7, 0, 7, 0.6, 7, Sweet.white, { bottom: true });
    b.cyl(0, 20.3, 0, 3.6, 5.2, Sweet.terracotta, { seg: 8, r2: 0.1, cap: false }); b.beam(0, 25.4, 0, 0, 27.4, 0, 0.1, Look.metalDark); b.cyl(0, 16.2, 0, 1, 1.5, mat(0x8a6f3e, { kind: 4, gloss: 0.6 }), { seg: 8, r2: 0.5 }); b.lamp({ x: 0, y: 17.4, z: 0, color: 0xffb060, intensity: 0.7, radius: 12, halo: 3 });
    for (let f = 0; f < 4; f++) b.at(0, 11.6, 0, (f * Math.PI) / 2, () => { const pts: V3[] = []; for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2; pts.push(V(Math.cos(a) * 2.1, Math.sin(a) * 2.1, -3.3)); } for (let i = 0; i < 16; i++) b.quad(V(0, 0, -3.26), V(0, 0, -3.26), pts[(i + 1) % 16], pts[i], mat(0xf4ead2, { kind: 7, glow: 0.2 })); b.tube(pts, 0.16, Sweet.steelDark, true); const hand = (a: number, l: number, w: number) => b.beam(0, 0, -3.36, Math.sin(a) * -l, Math.cos(a) * l, -3.36, w, Sweet.dark); hand(-0.04, 1.2, 0.22); hand(-Math.PI / 6, 1.75, 0.15); });
  });
}
/** The square in the middle of the old town: stalls, lanterns, a fountain with a stone flamingo. */
function market(b: WorldBuilder, kit: Kit, r: Rng, plots: Plot[]): void {
  b.chunkAt(-7, 622); b.flat([[-52, 646], [38, 646], [38, 598], [-52, 598]], (_x, z) => H(z) + 0.01, withMat(Look.plaza, { col: 0xb5a78e, col2: 0x7a6e5a, us: 4, vs: 4 }), { tris: undefined });
  // the floor: bands of dark setts in a grid, a gutter along both sides of the middle walk, a rose under the lights where the ways cross
  const lay = (p: [number, number, number, number], along: boolean): void => { const [q0, w0, q1, w1] = p, n = Math.max(1, Math.round((along ? q1 - q0 : w1 - w0) / 16)); for (let i = 0; i < n; i++) { const a = i / n, c = (i + 1) / n, l = along ? [q0 + (q1 - q0) * a, w0, q0 + (q1 - q0) * c, w1] : [q0, w0 + (w1 - w0) * a, q1, w0 + (w1 - w0) * c], Y = (z: number): number => H(z) + 0.013; b.chunkAt((l[0] + l[2]) / 2, (l[1] + l[3]) / 2); const u = (along ? l[2] - l[0] : l[3] - l[1]) / 4, P = [V(l[0], Y(l[3]), l[3]), V(l[2], Y(l[3]), l[3]), V(l[2], Y(l[1]), l[1]), V(l[0], Y(l[1]), l[1])] as const; along ? b.quad(P[0], P[1], P[2], P[3], BAND, 0, 0.02, u, 0.14) : b.quad(P[1], P[2], P[3], P[0], BAND, 0, 0.02, u, 0.14); } };
  for (const z of [598.4, 606.2, 613.6, 628, 635.6, 645]) lay([-52, z, 38, z + 0.62], true); for (let x = -52; x <= 38; x += 11.2) for (const [z0, z1] of [[598, 613.6], [628.6, 645.6]] as const) lay([x, z0, x + 0.62, z1], false);
  const fx = -30, fz = 634, y = H(fz); b.at(fx, y, fz, 0, () => { const ring = (q: number) => Array.from({ length: 10 }, (_, i) => [Math.cos((-i / 10) * Math.PI * 2) * q, Math.sin((-i / 10) * Math.PI * 2) * q] as P2), o = ring(4.6), n = ring(4), m = mat(0xc2b69f, { layer: 34, m: 2, col2: 0x7f7462, gloss: 0.15 }); b.extrude(o, -1, 0.75, m, { top: null, aoBase: 0.4 }); for (let i = 0; i < 10; i++) { const k = (i + 1) % 10; b.quad(V(o[i][0], 0.75, o[i][1]), V(o[k][0], 0.75, o[k][1]), V(n[k][0], 0.75, n[k][1]), V(n[i][0], 0.75, n[i][1]), m); } b.flat(n, 0.55, Look.water); b.solidPoly(o, -1, 0.75, 'wall'); b.cyl(0, 0.3, 0, 0.9, 1.6, m, { seg: 8, r2: 0.5, solid: 'wall' }); b.lamp({ x: 0, y: 2.4, z: 0, color: Candy.mint, intensity: 1, radius: 14, halo: 1.6 });
    // one leg, one neck, no explanation
    b.at(0, 0, 0, 0.6, () => {
      const loft = (p: readonly (readonly [number, number, number])[], flat = 0.8) => { const R = p.map(([z, y, q], i) => { const a = p[Math.max(0, i - 1)], c = p[Math.min(p.length - 1, i + 1)], l = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1, ny = (c[0] - a[0]) / l, nz = -(c[1] - a[1]) / l; return Array.from({ length: 7 }, (_, k) => { const t = (k / 7) * Math.PI * 2; return V(Math.cos(t) * q * flat, y + Math.sin(t) * q * ny, z + Math.sin(t) * q * nz); }); }); for (let i = 0; i + 1 < R.length; i++) for (let k = 0; k < 7; k++) { const j = (k + 1) % 7; b.quad(R[i][k], R[i][j], R[i + 1][j], R[i + 1][k], m); } };
      loft([[0.02, 1.85, 0.1], [0, 2.7, 0.07], [-0.06, 2.78, 0.1], [0.02, 3.5, 0.09]], 1); // one leg, and the other tucked up
      loft([[1.15, 3.75, 0.03], [0.85, 3.86, 0.2], [0.4, 3.98, 0.44], [-0.05, 4.06, 0.52], [-0.45, 4.2, 0.38], [-0.72, 4.45, 0.2], [-0.84, 4.8, 0.13], [-0.7, 5.2, 0.12], [-0.42, 5.5, 0.12], [-0.4, 5.85, 0.13], [-0.62, 6.08, 0.16], [-0.86, 6.02, 0.17], [-1.05, 5.8, 0.09], [-1.08, 5.55, 0.03]]); }); });
  const S: [string, number, number, number][] = [['fruit_stall', -42, 606, 0.1], ['noodle_stall', -34, 604, -0.05], ['fruit_stall', -24, 606, 0], ['fruit_stall', 6, 606, 0.1], ['noodle_stall', 16, 604.5, 0], ['fruit_stall', 26, 606.5, -0.1], ['fruit_stall', -8, 637, 3.1], ['noodle_stall', 28, 637, 3.2], ['fruit_stall', 34, 632, 1.5], ['kiosk', -46, 634, -1.4], ['fruit_stall', -14, 630, 2.9]];
  for (const [t, x, z, h] of S) put(b, t, x, z, h); for (const [x, z] of [[-38, 610], [-20, 610.5], [10, 610.5], [22, 610], [-2, 633], [30, 628]] as const) { const h = r.range(0, 1), k = x > 0 ? r.range(0, 1) : 0; if (x === 10 || x === -2) continue; put(b, 'crate', x, z, h); if (x === 22) put(b, 'crate', x + 1.4, z + 0.3, k); }
  for (const [x, z] of [[-18, 641], [-24, 643], [32, 611], [-46, 612]] as const) put(b, 'cafe_set', x === 32 ? 30 : x, z, r.range(0, 6), { tint: x < 0 ? 0x7f98a3 : 0xb5654a });
  for (const [x, z] of [[-48, 602], [34, 602], [-48, 643], [34, 643]] as const) put(b, 'palm', x, z, x);
  // lights: a zigzag over the middle walk from pole to pole, and from the poles to the eaves of the cafes
  const P: [number, number][] = [[-44, 613.2], [-36, 628.8], [-20, 613.4], [-7, 629.2], [6, 613.2], [18, 629.2], [30, 613.2]], up = ([x, z]: readonly [number, number]): V3 => V(x, H(z) + 6.55, z); for (const p of P) put(b, 'stringpole', p[0], p[1], 0, { tint: 0xd9d4c8 });
  for (let i = 0; i + 1 < P.length; i++) festoon(b, up(P[i]), up(P[i + 1]), 1.3, 5); festoon(b, V(-54.4, H(621) + 6.9, 621), up(P[0]), 1, 3); festoon(b, up(P[6]), V(37.9, H(621) + 6.9, 621), 0.8, 3); for (const [i, x, z] of [[0, -40, 596], [2, -26, 596], [4, 12, 596], [6, 24, 596], [1, -42, 640], [3, -14, 640], [5, 24, 640]] as const) { const q = hook(plots, x, z, 5.7, 14); if (q) festoon(b, up(P[i]), q, 1.1, 4); }
}

// ------------------------------------------------------------------ behind the hotels
function yards(b: WorldBuilder, kit: Kit, r: Rng): void {
  // the drained pool: down the shallow end, out over the deep end
  const x0 = 326, x1 = 342, z0 = 684, z1 = 706, d = 1.9, tile = Sweet.tiles(0x7fb0b6); b.chunkAt(334, 695);
  { const P = [V(x0, F, z0), V(x1, F, z0), V(x1, F - d, z0 + 11), V(x0, F - d, z0 + 11), V(x1, F - d, z1 - 6), V(x0, F - d, z1 - 6), V(x1, F + 0.35, z1), V(x0, F + 0.35, z1)]; b.quad(P[3], P[2], P[1], P[0], tile, 0, 0, 17.8, 12.4); b.quad(P[5], P[4], P[2], P[3], tile, 0, 0, 17.8, 5.6); b.quad(P[7], P[6], P[4], P[5], tile, 0, 0, 17.8, 7); b.mesh(P, [0, 3, 2, 0, 2, 1, 3, 5, 4, 3, 4, 2, 5, 7, 6, 5, 6, 4], 'concrete');
    for (const [x, s] of [[x0, 1], [x1, -1]] as const) { const q = [V(x, F - d - 0.2, z0), V(x, F - d - 0.2, z1), V(x, F, z1), V(x, F, z0)]; s < 0 ? b.quad(q[0], q[1], q[2], q[3], tile, 0, 0, 24.4, 2.3, 0.6, 1) : b.quad(q[1], q[0], q[3], q[2], tile, 0, 0, 24.4, 2.3, 0.6, 1); b.solid(x - s * 0.3, F - d / 2 - 0.1, (z0 + z1) / 2, 0.3, d / 2, (z1 - z0) / 2, 'wall'); b.box(x - s * 0.25, F, (z0 + z1) / 2, 0.5, 0.06, z1 - z0, Sweet.white); }
    b.ground(rect(x0, z0, x1, z1), (_x, z) => (z < z0 + 11 ? F - (d * (z - z0)) / 11 : z < z1 - 6 ? F - d : F - d + ((d + 0.35) * (z - z1 + 6)) / 6), true); b.box(334, F + 0.0, z1 + 0.9, 16, 0.34, 1.8, Sweet.white); b.hull([V(x0, F, z1), V(x1, F, z1), V(x0, F + 0.35, z1), V(x1, F + 0.35, z1), V(x0, F, z1 + 4.5), V(x1, F, z1 + 4.5)], 'concrete'); b.lamp({ x: 334, y: F + 1, z: 696, color: Candy.mint, intensity: 1.2, radius: 15, halo: 0 }); b.at(334, F, z1 + 6.4, 0, () => board(b, 5.4, 1.1, 0.5, ['NO DIVING'], { bg: 0x9b2f26 })); }
  // service lanes to the boulevard and rows of bays, in old asphalt with worn lines
  const tar = withMat(Look.asphaltOld, { col: 0x5e5c58 }); for (const cx of [-118, -20, 214, 411]) for (const [a, c] of [[673.5, 706], [706, 741]]) { b.chunkAt(cx, (a + c) / 2); b.flat(rect(cx - 6, a, cx + 6, c), F + 0.012, tar); }
  for (const [a, c] of [[-192, -128], [30, 88], [232, 256], [270, 316], [356, 400], [424, 484]]) { const m = (a + c) / 2; b.chunkAt(m, 678); b.flat(rect(a, 673.5, c, 682.5), F + 0.013, tar); for (let x = a + 1; x <= c - 1; x += 2.9) b.flat(rect(x - 0.06, 677.6, x + 0.06, 682.3), F + 0.022, Look.paintWhite); }
  // washing, bins, crates, palms: every yard has a way through to the boulevard
  for (const [x, z] of [[-118, 700], [-20, 700], [411, 700]] as const) { for (const s of [-1, 1]) { const p = V(x - 14 * s, F + 6.5, z - 13), q = V(x + 15 * s, F + 6.5, z - 8); for (const e of [p, q]) put(b, 'stringpole', e.x, e.z, 0, { y: F, tint: 0x86603e }); festoon(b, p, q, 0.9, 4); } b.lamp({ x, y: F + 4, z, color: Neon.sodium, intensity: 1.1, radius: 15, halo: 0 }); }
  const T: [string, number, number, number][] = [];
  for (const cx of [-118, -20, 214, 411]) T.push(['dumpster', cx - 8.5, 692, 1.57], ['crate', cx + 8, 684, 0.2], ['pallet', cx + 7.6, 688, 0], ['bin', cx - 8, 702, 0], ['barrel', cx + 8, 698, 0], ...(cx < 300 ? [['barrel', cx + 8.8, 699.2, 0] as [string, number, number, number]] : []));
  T.push(['portable_toilet', -140, 680, 0.1], ['portable_toilet', -142, 680, 0.1], ['container_small', -150, 688, 0.1], ['container_small', -60, 690, 1.5], ['container_small', 60 + 30, 690, 0.2], ['generator', 100, 684, 0.4], ['generator', 196, 690, 0], ['vending_machine', 240, 718, 0], ['container_small', 250, 690, 0.1], ['pipe_stack', 262, 684, 1.2], ['scaffold', 352, 712, 0], ['scaffold', 355.4, 712, 0], ['scaffold', 358.8, 712, 0], ['pipe_stack', 366, 690, 0.3], ['container_small', 380, 688, 0], ['generator', 392, 684, 0.5], ['container_small', 440, 686, 0.12], ['crate', 453, 684, 0.2], ['tyre_stack', 470, 688, 0], ['tyre_stack', 471, 689, 0], ['cafe_chair', 323.5, 690, 1], ['cafe_chair', 323.5, 694, 1.4], ['table_umbrella', 322, 698, 0], ['cafe_chair', 344.6, 690, 4.6], ['cafe_chair', 344.8, 697, 4.8], ['table_umbrella', 346, 692, 0], ['bin', -10, 712, 2.6]);
  for (const [t, x, z, h] of T) put(b, t, x, z, h);
  for (const [x, z] of [[-172, 684], [-130, 676], [-70 + 12, 678], [30, 684], [84, 680], [176, 682], [228, 678], [318, 680], [350, 680], [404, 680], [426, 684], [488, 680]] as const) put(b, 'palm', x, z, r.range(0, 6));
  for (const [x, z] of [[-90, 690], [22, 690], [250, 704], [470, 700]] as const) { const m = Sweet.tiles(0x7fb0b6, 0xd8d6cc, 'world'); b.at(x, F, z, 0.1, () => { b.box(0, 0, 0, 9, 0.5, 6, Sweet.white, { solid: 'wall' }); b.flat(rect(-4, -2.5, 4, 2.5), 0.52, m); }); b.ground(rect(x - 4.7, z - 3.2, x + 4.7, z + 3.2), F + 0.5, true); }
}
