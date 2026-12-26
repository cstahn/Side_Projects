/**
 * RUSTWATER north of the canal, and the ships: container maze, sheds you can drive through, rail yard, night market, the freighter
 * whose hold is a bridge, the container ship at the west quay. Moving things live in src/world/setpieces/rustwater.ts.
 */
import { headingOf } from '../../core/math';
import type { V3 } from '../../core/types';
import type { Rng } from '../../core/rng';
import { Kind } from '../../render/kinds';
import { glow, inset, mat, rect, withMat, type Mat, type P2, type WorldBuilder } from '../builder';
import { line, put } from './furniture';
import type { Kit } from './kit';
import { Look, Neon, Skin, Tube } from './looks';
import { BOX, boxEnd, boxFaces, boxShort, boxSide, boxTop, boxWall } from './rustwater-boxes';
import { dirtyWall, flood, hColumn, luminaire, pipe, quad2, streak, stripedPost, stripes, TONE, toward, type Tone } from './rustwater-kit';
import { MAZE, SEA, SHEDS, SHIP, STS, SX, Y } from './rustwater-layout';
import { FLOODLIGHT, RW } from './rustwater-ground';
import { CABIN, captainsGarage } from './secrets';
import { board, PAINTED, words, type SignStyle } from './rustwater-text';

// ================================================================== containers
/** One loose container. heading 0 = long side along X. */
export function container(b: WorldBuilder, x: number, y: number, z: number, heading: number, k: number, o: { solid?: boolean; l?: number } = {}): void {
  b.at(x, y, z, heading, () => { boxFaces(b, k, { l: o.l, foot: y < Y + 0.1 }); if (o.solid !== false) b.solid(0, BOX.h / 2, 0, (o.l ?? BOX.l) / 2, BOX.h / 2, BOX.w / 2, 'metal'); });
}
/** The gap at the lower left belongs to the live gantry crane and its own stack (setpieces/rustwater.ts).
 *  The maze. Each letter is a pair of containers, 12.2 x 5.1 m: # three to five high, o one or two, . road. North is up, Long Quay on the left. */
const MAP = [
  '###.###.###', '###.###.###', '###.#oo.###', '###.#oo.###', '###.###....', '###.###.###', '###.###.###',
  '...........', '...........',
  '##..###.###', '##..###.###', '##.####.#..', '##.####....', '##.####.#..', '##.####.###', '##.####.###',
  '...........', '...........',
  '###.##..###', '###.##..###', '###.##.####', 'o##.##.####', 'o##.##.###o', '###.##.###o', '###.##.####',
  '...........', '...........',
  '###..##.###', '.oo..##.###', '.oo#.##.###', '.oo#.##.o##', '.oo#.##.###', '####.##.###',
];
/** Stacks on rails that open one way through the maze and close another: cell when open, cell when closed. */
export const SHUTTLES: { open: [number, number]; shut: [number, number] }[] = [{ open: [3, 10], shut: [2, 10] }, { open: [7, 19], shut: [6, 19] }, { open: [3, 28], shut: [4, 28] }];
export const cellAt = (c: number, r: number): P2 => [MAZE.x0 + (c + 0.5) * MAZE.cw, MAZE.z0 + (r + 0.5) * MAZE.cd];
export const mazeOpen = (x: number, z: number): boolean => { const c = Math.floor((x - MAZE.x0) / MAZE.cw), r = Math.floor((z - MAZE.z0) / MAZE.cd); return c < 0 || r < 0 || c >= MAZE.cols || r >= MAZE.rows || MAP[r][c] === '.'; };
const SHADE = mat(0x101010);
/** Blocks of stacked containers. H[row][col] = how many high; a cell is two containers side by side (12.2 x 5.1 m), long side along X. x0, z0 = north-west corner. */
export function stacks(b: WorldBuilder, x0: number, z0: number, H: readonly (readonly number[])[], seed = 0): void {
  const rows = H.length, cols = H[0].length, h = (c: number, q: number) => H[q]?.[c] ?? 0, C = (c: number, q: number, lv: number, half: number) => Math.floor(Math.abs(Math.sin(c * 12.99 + q * 78.2 + lv * 37.7 + half * 5.1 + seed * 3.7) * 43758.5)) % 97, L = BOX.l / 2, W = MAZE.cd / 2 - 0.06;
  for (let q = 0; q < rows; q++) for (let c = 0; c < cols; c++) {
    const n = H[q][c]; if (!n) continue; const x = x0 + (c + 0.5) * MAZE.cw, z = z0 + (q + 0.5) * MAZE.cd; b.chunkAt(x, z);
    const slip = (k: number): number => ((C(c, q, k, 0) % 5) - 2) * 0.06, S = h(c, q + 1), N = h(c, q - 1); // nobody stacks perfectly
    for (const s of [-1, 1]) { const u = h(c + s, q), X = x + s * (L - 0.16); if (u < n) b.det(() => (s > 0 ? b.wall(X, z + W, X, z - W, Y + u * BOX.h, Y + n * BOX.h - 0.1, SHADE) : b.wall(X, z - W, X, z + W, Y + u * BOX.h, Y + n * BOX.h - 0.1, SHADE))); } // darkness in the joints
    for (let k = 0; k < n; k++) {
      const y = Y + k * BOX.h, a = C(c, q, k, 0), d = C(c, q, k, 1), j = slip(k), o = { foot: !k, near: k < 2 };
      if (S <= k) boxWall(b, x - L + j, z + W, x + L + j, z + W, y, d, o); if (N <= k) boxWall(b, x + L + j, z - W, x - L + j, z - W, y, a, o);
      for (const s of [-1, 1]) if (h(c + s, q) <= k) for (const [za, zb, id] of [[z - W, z - 0.03, a], [z + 0.03, z + W, d]] as const) { const X = x + s * L + j, door = (id + (s > 0 ? 1 : 0)) % 5 < 2, e = { ...o, door, near: !k }; s > 0 ? boxShort(b, X, zb, X, za, y, id, e) : boxShort(b, X, za, X, zb, y, id, e); }
    }
    const t = Y + n * BOX.h, j = slip(n - 1); if (n > 2) boxTop(b, x - L + j, x + L + j, z - W, z + W, t, C(c, q, n - 1, 0)); else { boxTop(b, x - L + j, x + L + j, z - W, z - 0.05, t, C(c, q, n - 1, 0)); boxTop(b, x - L + j, x + L + j, z + 0.05, z + W, t, C(c, q, n - 1, 1)); }
  }
  for (let q = 0; q < rows; q++) for (let c = 0; c < cols; c++) { if (!H[q][c]) continue; let e = c, top = 0; while (e < cols && H[q][e]) top = Math.max(top, H[q][e++]); const xa = x0 + c * MAZE.cw + 0.1, xb = x0 + e * MAZE.cw - 0.1; b.solid((xa + xb) / 2, Y + top * 1.3, z0 + (q + 0.5) * MAZE.cd, (xb - xa) / 2, top * 1.3, W, 'metal'); c = e; } // one collider per run
}
/** Stacks along the canal and in the corners of the yards: they turn a field of concrete into streets. */
export function rowsOfBoxes(b: WorldBuilder): void {
  // north quay: a lane between boxes and water, open where the ship and the bridge are. South quay the same.
  stacks(b, -852, 113, [[2, 3, 3], [3, 4, 2]], 1); stacks(b, -806, 113, [[3, 4, 4, 2], [4, 4, 3, 0]], 2); stacks(b, -748, 113, [[2, 0], [3, 2]], 3); stacks(b, -676, 113, [[0, 3, 2], [2, 4, 3]], 4); stacks(b, -626, 113, [[3, 4], [4, 2]], 5);
  stacks(b, -850, 276, [[3, 3], [2, 4]], 6); stacks(b, -816, 276, [[4, 3, 2], [4, 4, 3]], 7); stacks(b, -770, 281, [[2, 3, 2]], 8); stacks(b, -676, 276, [[2, 4, 3], [0, 3, 4]], 9); stacks(b, -626, 276, [[4, 3], [3, 0]], 10);
  // salt works and depot edges
  stacks(b, -806, 453, [[2, 3], [1, 0]], 11); stacks(b, -738, 453, [[3, 2]], 12); stacks(b, -746, 622, [[2, 0], [3, 2], [2, 3]], 13); stacks(b, -640, 624, [[2, 3, 2], [3, 3, 0]], 14); stacks(b, -604, 454, [[1, 3, 2]], 15);
  // breakers, customs, south mole
  stacks(b, -607, 409, [[0, 2, 3], [2, 3, 2]], 16); stacks(b, -640, 414, [[3, 1]], 17); stacks(b, -884, 688, [[3, 2, 1]], 18); stacks(b, -540, -200, [[2], [3]], 19);
}
export function maze(b: WorldBuilder, kit: Kit, r: Rng): void {
  const H = MAP.map((row) => [...row].map((ch) => (ch === '#' ? r.pick([3, 3, 4, 4, 5]) : ch === 'o' ? r.pick([1, 2]) : 0))), W = MAZE.cd / 2 - 0.06; stacks(b, MAZE.x0, MAZE.z0, H);
  // light at the crossings, letters for the lost, and a lamp every few stacks
  for (const [c, q] of [[3, 7], [7, 7], [3, 16], [7, 16], [3, 25], [7, 25]]) { const [x, z] = cellAt(c, q); mast(b, x + 7.4, z + 0.2); }
  for (const [c, q, s] of [[5, 9, 'A'], [1, 18, 'B'], [6, 27, 'C']] as const) { const [x, z] = cellAt(c, q); board(b, `BLOCK ${s}`, x, Y + 5.3, z - W - 0.16, 0, 1.1, 'white', { deep: 0.08 }); }
  for (let q = 1; q < 33; q += 3) for (const c of [2, 3, 4, 6, 7, 9]) { const [x, z] = cellAt(c, q); if (!mazeOpen(x, z)) continue; b.chunkAt(x, z); const s = q % 2; b.at(x - 5.9, Y + 4.9, z, Math.PI / 2, () => luminaire(b, 0, 0, 0, 1.2, 0.3, s ? 'sodium' : 'cold', { face: true })); b.chunkAt(x, z); b.lamp({ x: x - 3, y: Y + 4, z, color: s ? TONE.sodium : FLOODLIGHT, intensity: 1.7, radius: 15, halo: 1.6 }); }
  // smashables in the pockets and along the alleys
  const T = (t: string, c: number, q: number, dx = 0, dz = 0, hd = 0) => { const [x, z] = cellAt(c, q); put(b, t, x + dx, z + dz, hd); };
  for (const [t, c, q, dx, dz, hd] of [['barrel', 9, 11, 0, 0, 0], ['barrel', 9, 11, 1.2, 0.3, 0], ['barrel', 10, 13, -2, 0, 0], ['generator', 9, 13, 0, 0.6, 0.4], ['crate', 10, 11, 2, 0.4, 0.2], ['crate', 10, 11, 3.4, 0.2, 0.5], ['portable_toilet', 8, 12, 0, -1.6, 0], ['container_small', 9, 4, 0, 0, 0.1], ['container_small', 1, 7, 0, 1, 0.2], ['container_small', 5, 17, 2, 1.4, -0.1], ['container_small', 9, 26, 0, -1.2, 0.15], ['container_small', 4, 30, 0, 0, Math.PI / 2]] as const) T(t, c, q, dx, dz, hd);
  for (const [c, q] of [[0, 8], [5, 8], [9, 8], [1, 16], [6, 16], [2, 25], [5, 25], [8, 25]]) { T('crate', c, q, 3, 1.4, 0.3); T('crate', c, q, 4.5, 1.6, 0.7); T('pallet', c, q, 0.6, 1.6, 0.2); }
  for (const [c, q] of [[2, 13], [6, 22], [4, 29], [3, 5], [7, 31], [7, 2]]) { T('pipe_stack', c, q, -3.6, 0, 0); T('tyre_stack', c, q, 4.6, 0.4); }
}
/** Tall light mast: tapered galvanised pole, a head frame with four flood lights. */
export function mast(b: WorldBuilder, x: number, z: number, o: { h?: number; k?: number; color?: number } = {}): void {
  const h = o.h ?? 23, c = o.color ?? FLOODLIGHT, tone: Tone = c === TONE.sodium ? 'sodium' : c === FLOODLIGHT ? 'cold' : 'warm'; b.chunkAt(x, z);
  b.at(x, Y, z, 0, () => {
    b.box(0, 0, 0, 1.3, 0.5, 1.3, RW.quay, { aoBase: 0.5 }); b.cyl(0, 0.5, 0, 0.27, h - 0.5, GALV, { seg: 5, r2: 0.11, cap: false }); b.det(() => b.cyl(0, 0.5, 0, 0.3, 1.15, RW.yellow, { seg: 5, r2: 0.29, cap: false })); b.det(() => b.box(0, 1.9, -0.26, 0.24, 0.5, 0.12, Look.metalDark));
    b.box(0, h - 0.12, 0, 2.5, 0.12, 0.12, GALV, { bottom: true }); b.box(0, h - 0.12, 0, 0.12, 0.12, 1.5, GALV, { bottom: true }); for (const [a, X, Z] of [[0, 0.8, -0.3], [0, -0.8, -0.3], [Math.PI, 0.8, -0.3], [Math.PI, -0.8, -0.3]]) b.at(0, h, 0, a, () => flood(b, X, 0, Z, tone, 1.25));
  }); b.at(x, 0, z, 0, () => b.solid(0, Y + 4, 0, 0.45, 4, 0.45, 'wall')); b.lamp({ x, y: Y + h, z, color: c, intensity: 0.95 * (o.k ?? 1), radius: 60, halo: 4 });
}
const GALV = mat(0x8a9093, { gloss: 0.4 });

// ================================================================== sheds
export interface ShedOpts { h?: number; m?: Mat; name?: string; sign?: SignStyle; /** z of door centres (x for the long sides) */ west?: number[]; east?: number[]; north?: number[]; south?: number[]; doorW?: number; /** z of the lane through it */ lane?: number; light?: number; dressing?: boolean; tone?: Tone; /** Paint of the roller doors */ gate?: number; /** Roller doors that burst; false = standing open */ doors?: boolean }
/** Weathered sheets that let daylight in, and lamp light out. */
const LITE: Mat = { ...glow(0xa9aea6, 0.09), layer: 11, us: 4, vs: 4, col2: 0x8d8a7c }, PLINTH = mat(0x86827a, { layer: 3, m: 4, col2: 0x4c4943, gloss: 0.1 }), FRAME = mat(0x4b5053, { gloss: 0.3 });
/** Steel shed with a pitched roof, open to drive through along X. Ribbed sheets on a concrete foot, gutters and down pipes, a band of clear sheets under the eaves. */
export function shed(b: WorldBuilder, kit: Kit, r: Rng, x0: number, z0: number, x1: number, z1: number, o: ShedOpts = {}): void {
  const h = o.h ?? 9.5, m = o.m ?? RW.steel, dw = o.doorW ?? 12.6, dh = 5.9, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, W = x1 - x0, D = z1 - z0, rise = Math.min(4, D * 0.11), tone: Tone = o.tone ?? 'sodium', col = TONE[tone], inner = toward(m, 0x8f9290, 0.4); b.chunkAt(cx, cz); void kit;
  /** Wall from a to c (who stands outside sees a on the left). ds = door centres in metres from a. */
  const face = (ax: number, az: number, bx: number, bz: number, ds: number[]) => {
    const L = Math.hypot(bx - ax, bz - az), dx = (bx - ax) / L, dz = (bz - az) / L, nx = -dz * 0.3, nz = dx * 0.3, front = headingOf(nx, nz), at = (q: number): P2 => [ax + dx * q, az + dz * q], cuts: [number, number, boolean][] = []; let q = 0;
    for (const c of [...ds].sort((u, v) => u - v)) { cuts.push([q, c - dw / 2, false], [c - dw / 2, c + dw / 2, true]); q = c + dw / 2; } cuts.push([q, L, false]);
    for (const [s, e, door] of cuts) {
      if (e - s < 0.3) continue; const p = at(s), c = at(e), y0 = door ? Y + dh : Y, y1 = Y + h; b.chunkAt((p[0] + c[0]) / 2, (p[1] + c[1]) / 2);
      if (door) b.wall(p[0], p[1], c[0], c[1], y0, y1, m, s, 1, 1, Y); else { dirtyWall(b, p[0] + nx * 0.12, p[1] + nz * 0.12, c[0] + nx * 0.12, c[1] + nz * 0.12, Y, Y + 1.05, PLINTH, { u: s, foot: 1.05, k: 0.4 }); dirtyWall(b, p[0], p[1], c[0], c[1], Y + 1.0, y1, m, { u: s, foot: 1.6, k: 0.34, dirt: 0x5a4636, vZero: Y }); }
      b.wall(c[0] - nx, c[1] - nz, p[0] - nx, p[1] - nz, y0, y1, inner, s, door ? 0.8 : 0.4, 0.8, Y); b.solidPoly([p, c, [c[0] - nx, c[1] - nz], [p[0] - nx, p[1] - nz]], y0, y1, 'wall');
      if (!door) { if (e - s > 5) { const a = at(s + 0.9), g = at(e - 0.9); b.wall(a[0] + nx * 0.1, a[1] + nz * 0.1, g[0] + nx * 0.1, g[1] + nz * 0.1, y1 - 1.8, y1 - 0.8, LITE); } if (e - s > 6) b.det(() => { for (const u of [s + 0.5, e - 0.5]) { const a = at(u); pipe(b, { x: a[0] + nx * 0.45, y: Y + 0.1, z: a[1] + nz * 0.45 }, { x: a[0] + nx * 0.45, y: y1, z: a[1] + nz * 0.45 }, 0.07, GALV, { seg: 5 }); } }); continue; }
      b.at((p[0] + c[0]) / 2, Y, (p[1] + c[1]) / 2, front, () => {
        for (const k of [-1, 1]) { b.box(k * (dw / 2 + 0.2), 0, 0, 0.5, dh + 0.3, 0.9, FRAME, { aoBase: 0.6, skipTop: true }); b.solid(k * (dw / 2 + 0.2), (dh + 0.3) / 2, 0, 0.25, (dh + 0.3) / 2, 0.45, 'wall'); stripedPost(b, k * (dw / 2 + 0.2), 0, 0.53, 0.93, 0, 1.4, 1.2); }
        b.box(0, dh, -0.2, dw + 1.4, 0.6, 0.8, FRAME, { bottom: true }); for (const k of [-1, 1]) luminaire(b, k * dw * 0.28, dh + 0.95, -0.75, 1.3, 0.4, tone, { face: true }); b.lamp({ x: 0, y: dh, z: -3, color: col, intensity: 1.7, radius: 19, halo: 1.4 });
      });
      if (o.doors !== false) for (let k = 0; k < Math.round(dw / 4.2); k++) { const u = at(s + (k + 0.5) * 4.2); put(b, 'roller_door', u[0] - nx * 0.5, u[1] - nz * 0.5, front, { tint: o.gate ?? 0x767c7f }); }
    }
  };
  face(x0, z0, x0, z1, (o.west ?? []).map((z) => z - z0)); face(x1, z1, x1, z0, (o.east ?? []).map((z) => z1 - z)); face(x0, z1, x1, z1, (o.south ?? []).map((x) => x - x0)); face(x1, z0, x0, z0, (o.north ?? []).map((x) => x1 - x));
  // roof: two slopes with a thickness, gutters, gables, clear sheets and a vent along the ridge
  const e = 0.7, yE = Y + h, yR = yE + rise, roof = mat(0x6f7476, { layer: 11, m: 4, col2: 0x6a4836, gloss: 0.25 }), un = withMat(roof, { col: 0x5a5f61, col2: 0x4a3d34 }); b.chunkAt(cx, cz);
  for (const s of [1, -1]) { // s = 1: the slope that looks south
    const zo = s > 0 ? z1 + e : z0 - e, A = { x: x0 - e, y: yE - 0.2, z: zo }, B = { x: x1 + e, y: yE - 0.2, z: zo }, C = { x: x1 + e, y: yR, z: cz }, F = { x: x0 - e, y: yR, z: cz }; if (s > 0) quad2(b, A, B, C, F, toward(roof, 0x4a4038, 0.3), roof, 0, 0, W / 4, D / 8); else quad2(b, B, A, F, C, toward(roof, 0x4a4038, 0.3), roof, 0, 0, W / 4, D / 8);
    s > 0 ? b.wall(x0 - e, zo, x1 + e, zo, yE - 0.42, yE - 0.16, GALV) : b.wall(x1 + e, zo, x0 - e, zo, yE - 0.42, yE - 0.16, GALV);
  }
  b.quad({ x: x0, y: yR - 0.15, z: cz }, { x: x1, y: yR - 0.15, z: cz }, { x: x1, y: yE - 0.15, z: z1 }, { x: x0, y: yE - 0.15, z: z1 }, un, 0, 0, W / 4, 3, 0.6, 0.6); b.quad({ x: x0, y: yE - 0.15, z: z0 }, { x: x1, y: yE - 0.15, z: z0 }, { x: x1, y: yR - 0.15, z: cz }, { x: x0, y: yR - 0.15, z: cz }, un, 0, 0, W / 4, 3, 0.6, 0.6);
  for (const [x, s] of [[x0, -1], [x1, 1]] as const) { const a = { x, y: yE, z: s > 0 ? z1 : z0 }, c = { x, y: yE, z: s > 0 ? z0 : z1 }, t = { x, y: yR, z: cz }; b.quad(a, c, t, t, m, 0, 0, D / 4, 1); b.quad(c, a, t, t, inner, 0, 0, D / 4, 1, 0.7, 0.7); }
  b.box(cx, yR - 0.1, cz, W * 0.86, 0.55, 1.3, un); b.solid(cx, yE + rise / 2 + 0.6, cz, W / 2, rise / 2, D / 2, 'metal');
  // trusses, columns, lights over the lane, things on the sides
  const n = Math.max(2, Math.round(W / 14)), lane = o.lane ?? cz;
  for (let i = 1; i < n; i++) { const x = x0 + (W * i) / n; b.chunkAt(x, cz); b.det(() => { b.beam(x, yE - 0.3, z0, x, yE - 0.3, z1, 0.22, FRAME, 0.3); b.beam(x, yE - 0.3, z0 + 1, x, yR - 0.4, cz, 0.16, FRAME); b.beam(x, yE - 0.3, z1 - 1, x, yR - 0.4, cz, 0.16, FRAME); }); for (const s of [-1, 1]) { const z = lane + s * (dw / 2 + 2.6); b.box(x, Y, z, 0.45, h - 0.4, 0.45, FRAME, { solid: 'wall', skipTop: true }); b.det(() => stripedPost(b, x, z, 0.47, 0.47, Y, Y + 1.3, 1.1)); } }
  for (let i = 0; i < n; i++) {
    const x = x0 + (W * (i + 0.5)) / n, cold = i % 2; b.chunkAt(x, cz); for (const s of [-1, 1]) luminaire(b, x + s * 1.6, yE - 0.6, lane, 1.5, 0.34, cold ? 'cold' : tone); b.lamp({ x, y: Y + 5.5, z: lane, color: cold ? FLOODLIGHT : col, intensity: o.light ?? 1.05, radius: 14, halo: 0 });
    if (o.dressing !== false) for (const s of [-1, 1]) { const z = lane + s * (dw / 2 + 6), k = r.int(0, 4); if (Math.abs(z - (s > 0 ? z1 : z0)) < 2.2 || (n > 3 && (i + (s > 0 ? 1 : 0)) % 2)) continue; if (k < 2) for (let j = 0; j < 2; j++) put(b, 'crate', x - 3 + j * 1.5, z + (j % 2) * 0.4, r.range(-0.3, 0.3)); else if (k === 2) { put(b, 'pallet', x, z, 0.2); put(b, 'pallet', x + 2.4, z, -0.1); put(b, 'barrel', x - 2, z); } else if (k === 3) { put(b, 'pipe_stack', x, z, Math.PI / 2); put(b, 'tyre_stack', x + 3, z); } else put(b, 'forklift', x, z, r.range(0, 6)); }
  }
  if (o.name) { const s = Math.min(1.7, (D * 0.7) / (o.name.length * 0.8)); for (const [has, x, hd] of [[o.west, x0 - 0.35, Math.PI / 2], [o.east, x1 + 0.35, -Math.PI / 2]] as const) if (has?.length) board(b, o.name, x, yE - 0.75, cz, hd, s, o.sign ?? 'navy', { lamps: 3 }); }
}
export function warehouses(b: WorldBuilder, kit: Kit, r: Rng): void {
  const names = ['LOST PROPERTY', 'COLDISH STORAGE', 'MISC AND OTHER'], mats = [RW.teal, RW.white, RW.rust], tones: Tone[] = ['warm', 'cold', 'sodium'], signs: SignStyle[] = ['slate', 'navy', 'white'];
  SHEDS.forEach((s, i) => shed(b, kit, r, s.x0, s.z - s.hd, s.x1, s.z + s.hd, { m: mats[i], name: names[i], west: [s.z], east: [s.z], tone: tones[i], sign: signs[i], gate: [0x6f7674, 0x4d5c66, 0x7d756a][i] }));
  // alleys between the sheds
  for (const [z, k] of [[-134.5, 0], [-82, 1]] as const) for (let i = 0; i < 6; i++) { const x = -672 + i * 15; put(b, ['dumpster', 'crate', 'pallet', 'barrel', 'container_small', 'bin'][(i + k * 2) % 6], x, z + (i % 2 ? 3.4 : -3.4), i % 2 ? 0 : Math.PI); b.chunkAt(x, z); if (i % 2) { luminaire(b, x, Y + 4.55, z - 6.75, 0.8, 0.34, 'sodium'); b.beam(x, Y + 4.5, z - 6.95, x, Y + 4.5, z - 7.6, 0.06, Look.metalDark); b.lamp({ x, y: Y + 4, z: z - 5, color: TONE.sodium, intensity: 0.9, radius: 11, halo: 1.2 }); } }
  // customs: a small tower of offices where the papers go to die
  kit.tower(rect(-634, -197, -614, -184), { skin: 'office', h: 22, fronts: [], ground: 'plain', roof: 'mast', neon: 'white', col: 0x9b9a92, col2: 0x2c3236, lit: 0.35 }); words(b, 'CUSTOMS', -624, 24.1, -184.4, Math.PI, 2, glow(0xe8ebe6, 0.4), { frame: true });
  mast(b, -594, -136); mast(b, -571, -40);
}

// ================================================================== rail yard
const IRON = mat(0x2b2d2e, { gloss: 0.4 });
export function bollard(b: WorldBuilder, x: number, z: number): void { b.chunkAt(x, z); b.cyl(x, Y, z, 0.4, 0.62, IRON, { seg: 7, r2: 0.27, cap: false }); b.cyl(x, Y + 0.62, z, 0.48, 0.22, IRON, { seg: 7, r2: 0.34 }); }
/** An empty flat wagon, long side along X: drawn in place, so it costs no model of its own. */
export function flatWagon(b: WorldBuilder, x: number, z: number, heading: number): void {
  const steel = mat(0x4a4340, { layer: 11, m: 4, col2: 0x5e4334, gloss: 0.15 }), deckWood = withMat(Look.wood, { col: 0x74665a, col2: 0x5d5148 }); b.chunkAt(x, z);
  b.at(x, Y, z, heading, () => {
    b.box(0, 1.0, 0, 12.8, 0.26, 2.6, steel, { bottom: true, top: deckWood }); for (const s of [-1, 1]) { b.box(0, 0.72, s * 0.95, 8.2, 0.3, 0.14, steel, { skipTop: true }); b.box(s * 4.4, 0.36, 0, 2.5, 0.36, 1.9, IRON, { skipTop: true }); }
    b.det(() => { for (const s of [-1, 1]) for (const q of [-1, 1]) { for (const k of [-0.9, 0.9]) wheel(b, s * 4.4 + k, q); b.box(s * 6.2, 1.2, q * 1.36, 0.1, 1, 0.1, Look.metal); b.cyl(s * 6.45, 0.98, q * 0.86, 0.2, 0.05, IRON, { seg: 6 }); } });
  });
}
/** Rail wheel, 92 cm, seen from outside. q = side. */
function wheel(b: WorldBuilder, x: number, q: number): void { const n = 8, R = 0.46, s = b['sink']('world'), z = q * 0.98, i0 = b.vert(s, x, R, z + q * 0.03, 0, 0, q, 0, 0, IRON, 1); for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; b.vert(s, x + Math.cos(a) * R, R + Math.sin(a) * R, z, 0, 0, q, 0, 0, IRON, 1); } for (let i = 0; i < n; i++) q > 0 ? b.tri(s, i0, i0 + 1 + i, i0 + 1 + ((i + 1) % n)) : b.tri(s, i0, i0 + 1 + ((i + 1) % n), i0 + 1 + i); }
export function railYard(b: WorldBuilder, r: Rng): void {
  const x0 = -848, x1 = -713, rail = mat(0x8e8f90, { gloss: 0.7, variant: 'road' }), web = mat(0x5a4436, { gloss: 0.1, variant: 'road' }), tie = mat(0x8a857b, { layer: 3, m: 4, col2: 0x55514a, gloss: 0.08, variant: 'road' });
  for (const z of [16, 28, 40, 66]) {
    for (let x = x0; x < x1 - 1; x += 27) { // ballast with a soft, dirty rim: it lies level with the yard, lorries cross it anywhere
      b.chunkAt(x + 13, z); const s = b['sink']('road'), col = [toward(RW.ballast, 0x4d4c4a, 0.75), RW.ballast, toward(RW.ballast, 0x5b4c40, 0.3), RW.ballast, toward(RW.ballast, 0x4d4c4a, 0.75)], n = s.n; [-2.5, -1.7, 0, 1.7, 2.5].forEach((q, i) => { for (const X of [x, x + 27]) b.vert(s, X, Y + 0.012, z + q, 0, 1, 0, X / 3, (z + q) / 3, col[i], 1); }); for (let i = 0; i < 4; i++) { const k = n + i * 2; b.tri(s, k, k + 2, k + 3); b.tri(s, k, k + 3, k + 1); }
    }
    for (const s of [-1, 1]) for (let x = x0; x < x1; x += 45) { b.chunkAt(x + 22, z); b.box(x + 22.5, Y, z + s * 0.78, 45, 0.045, 0.16, web, { skipTop: true }); b.quad({ x, y: Y + 0.05, z: z + s * 0.78 + 0.05 }, { x: x + 45, y: Y + 0.05, z: z + s * 0.78 + 0.05 }, { x: x + 45, y: Y + 0.05, z: z + s * 0.78 - 0.05 }, { x, y: Y + 0.05, z: z + s * 0.78 - 0.05 }, rail); }
    for (let x = x0 + 1; x < x1; x += 3.2) { b.chunkAt(x, z); b.det(() => b.quad({ x: x - 0.13, y: Y + 0.024, z: z + 1.28 }, { x: x + 0.13, y: Y + 0.024, z: z + 1.28 }, { x: x + 0.13, y: Y + 0.024, z: z - 1.28 }, { x: x - 0.13, y: Y + 0.024, z: z - 1.28 }, tie, x, 0, x + 0.07, 0.64)); }
    for (const x of [x0 + 1, x1 - 1]) b.at(x, Y, z, 0, () => { b.box(0, 0, 0, 0.7, 1.2, 3, RW.quay, { solid: 'wall', bevel: 0.08, aoBase: 0.5 }); const f = x < -780 ? 0.36 : -0.36; f > 0 ? stripes(b, f, 1.45, f, -1.45, 0.3, 0.8, { size: 1 }) : stripes(b, f, -1.45, f, 1.45, 0.3, 0.8, { size: 1 }); b.cyl(0, 1.2, 0, 0.12, 0.22, Tube.red, { seg: 6 }); b.lamp({ x: 0, y: 1.6, z: 0, color: Neon.red, intensity: 0.3, radius: 5, halo: 1 }); });
  }
  // wagons with gaps that make one fast diagonal and two slow ones
  const W: [string, number, number, number?][] = [['tank', -834, 16], ['tank', -819, 16], ['flat', -770, 16, 1], ['hopper', -755, 16], ['flat', -740, 16, 3], ['hopper', -826, 28], ['flat', -786, 28, 5], ['tank', -742, 28], ['tank', -727, 28], ['flat', -834, 40, 2], ['hopper', -802, 40], ['hopper', -787, 40], ['flat', -748, 40, 6], ['hopper', -780, 66], ['flat', -765, 66, 4], ['tank', -735, 66]];
  for (const [t, x, z, k] of W) { const paint = r.pick([0x6e3a2c, 0x5d6266, 0x7d6a4c, 0x3f5260]); if (t !== 'flat') { put(b, `wagon_${t}`, x, z, 0, { y: Y, tint: paint }); continue; } flatWagon(b, x, z, 0); b.at(x, 0, z, 0, () => b.solid(0, Y + 1.7, 0, 6.9, 1.7, 1.45, 'metal')); if (k !== undefined) container(b, x, Y + 1.25, z, 0, k); }
  for (const [t, x, z, h] of [['barrel', -800, 16, 0], ['barrel', -798.6, 16.4, 0], ['crate', -794, 26, 0.3], ['crate', -768, 30, 0.1], ['pallet', -766, 40.5, 0.3], ['generator', -812, 34, 0.5], ['pipe_stack', -806, 60, 1.2], ['pipe_stack', -801, 60.5, 1.3], ['fence_wood', -711.4, 52, Math.PI / 2], ['fence_wood', -711.4, 54.8, Math.PI / 2], ['forklift', -790, 55, 0.8], ['tyre_stack', -760, 56, 0], ['container_small', -725, 50, 0.3], ['container_small', -838, 56, 1.2], ['portable_toilet', -846, 76, Math.PI / 2]] as const) put(b, t, x, z, h);
  mast(b, -812, 48); mast(b, -752, 53); mast(b, -780, 84); for (const x of [-840, -724]) line(b, 'fence_chain', x, 86, x + 6, 86, 3.1, 0);
}

// ================================================================== night market
export function market(b: WorldBuilder, kit: Kit): void {
  const zc = 50, xs = Array.from({ length: 9 }, (_, i) => -678 + i * 13.4), names = ['SOUP', 'MAPS', 'MORE SOUP', 'KEYS', 'ROPE', 'HATS', 'LAMPS', 'SPARE LEGS', 'TEA', 'RADIOS', 'MISC', 'OLD SOUP', 'KNOTS', 'BUTTONS', 'STAMPS', 'LEFT BOOTS', 'BELLS', 'CHOWDER'], styles: SignStyle[] = ['navy', 'white', 'red', 'green', 'slate', 'white', 'led'];
  xs.forEach((x, i) => { for (const s of [-1, 1]) { const k = i * 2 + (s > 0 ? 1 : 0); shop(b, x, zc + s * 11.4, s > 0 ? 0 : Math.PI, k, names[k], styles[(k * 3) % styles.length], (k * 7) % 5 < 2); } });
  for (let i = 0; i < 8; i++) { const x = xs[i] + 6.7; festoon(b, { x, y: Y + 6.4, z: zc - 10 }, { x: x + (i % 2 ? 3 : -3), y: Y + 6.4, z: zc + 10 }, 1.3, 9); }
  for (const [x, h] of [[-687, Math.PI / 2], [-561.5, -Math.PI / 2]] as const) b.at(x, Y, zc, h, () => {
    for (const s of [-1, 1]) { b.solid(s * 8.6, 4.2, 0, 0.45, 4.2, 0.45, 'wall'); hColumn(b, s * 8.6, 0, 0, 8.4, 0.6, FRAME); b.box(s * 8.6, 0, 0, 0.95, 0.9, 0.95, RW.quay, { aoBase: 0.5 }); } for (const y of [6.35, 8.15]) b.beam(-8.6, y, 0, 8.6, y, 0, 0.2, FRAME); b.det(() => { for (let i = 0; i < 8; i++) b.beam(-8.6 + i * 2.15, i % 2 ? 8.15 : 6.35, 0, -6.45 + i * 2.15, i % 2 ? 6.35 : 8.15, 0, 0.1, FRAME); });
    board(b, 'MIDNIGHT MARKET', 0, 6.3, -0.3, 0, 1.25, 'slate', { lamps: 4, both: false, min: 13 }); b.lamp({ x: 0, y: 6, z: -3, color: Neon.amber, intensity: 1.1, radius: 16, halo: 0 });
  });
  // the street itself: stalls you can take at full speed
  const T = (t: string, x: number, z: number, h = 0) => put(b, t, x, z, h);
  for (const [x, z, h] of [[-664, 46.4, 1.6], [-640, 54, -1.5], [-612, 46.2, 1.5], [-588, 53.8, -1.6]]) T('noodle_stall', x, z, h); for (const [x, z, h] of [[-652, 53.6, -1.6], [-626, 46.6, 1.5], [-600, 54.2, -1.4], [-574, 47, 1.6]]) T('fruit_stall', x, z, h);
  for (let i = 0; i < 9; i++) { const x = -670 + i * 12, z = zc + (i % 2 ? 4.6 : -4.6) + Math.sin(i * 5) * 0.8; T('table_umbrella', x, z, i); T('cafe_chair', x + 1.4, z + 0.6, i); T('cafe_chair', x - 1.2, z - 0.8, i * 2); }
  for (const [t, x, z, h] of [['vending_machine', -659, 41.2, Math.PI], ['kiosk', -570, 55, -1.6], ['neon_sign_post', -684, 41, 1.2], ['neon_sign_post', -564, 59, -1.4], ['bin', -646, 42, 0], ['bin', -606, 58, 0], ['crate', -632, 41.4, 0.3], ['crate', -633.5, 41.6, 0.7]] as const) T(t, x, z, h);
  // behind the stalls: delivery lanes with crates
  for (let i = 0; i < 7; i++) { T('crate', -676 + i * 17, 26 + (i % 3) * 2, i); T('pallet', -668 + i * 17, 74 + (i % 3) * 2, i * 0.4); T(i % 2 ? 'barrel' : 'tyre_stack', -672 + i * 17, 76, 0); }
  mast(b, -622, 22, { k: 0.8, color: 0xffac58 }); mast(b, -590, 78, { k: 0.8, color: 0xffac58 }); kit.steam.push({ x: -664, y: Y + 2, z: 40 }, { x: -611, y: Y + 2, z: 60 });
}
const COUNTER = [mat(0x5a5f60, { layer: 11, m: 2, col2: 0x5a4636, gloss: 0.25 }), mat(0x6f6252, { layer: 32, m: 2, col2: 0x4b4136, gloss: 0.12 }), mat(0x4a5a5c, { layer: 32, m: 2, col2: 0x39403f, gloss: 0.2 })];
const CANVAS = [0x8f4438, 0x46685f, 0x3b5068, 0xa9a294, 0xa57a3c] as const, PLY = mat(0x8c745a, { layer: 16, m: 3, col2: 0x7f6950, gloss: 0.12 }), INSIDE: Mat = { ...glow(0x9c7a55, 0.2), layer: 16, us: 3, vs: 3, col2: 0x8a6c4b }, SHELF = glow(0xffcf9a, 0.16), WOOD2 = withMat(Look.wood, { col: 0x6d5846, col2: 0x64503f });
/** A container turned into a shop: open long side towards -Z of `heading`. */
function shop(b: WorldBuilder, x: number, z: number, heading: number, k: number, name: string, style: SignStyle, second: boolean): void {
  const L = 6, W = 1.3, H = 2.7, q = { foot: true, near: true, h: H }; b.at(x, Y, z, heading, () => {
    boxWall(b, -L, W, L, W, 0, k + 3, q); boxShort(b, L, W, L, -W, 0, k + 3, q); boxShort(b, -L, -W, -L, W, 0, k + 3, q); boxTop(b, -L, L, -W, W, H, k + 3); b.solid(0, H / 2, 0, L, H / 2, W, 'metal');
    // lit inside: back wall with a bright shelf, a tube under the ceiling, a counter with goods; steel edges all round the opening
    b.wall(L - 0.1, W - 0.12, -L + 0.1, W - 0.12, 0, H, INSIDE, 0, 0.4, 0.9); b.wall(L - 0.3, W - 0.16, -L + 0.3, W - 0.16, 1.95, 2.3, SHELF); for (const y of [1.0, 1.55]) b.wall(L - 0.3, W - 0.42, -L + 0.3, W - 0.42, y, y + 0.05, WOOD2); luminaire(b, 0, 2.62, -0.2, L * 1.5, 0.12, 'warm'); b.wall(L - 0.02, -W, L - 0.02, W, 0, H, INSIDE, 0, 0.4, 0.8); b.wall(-L + 0.02, W, -L + 0.02, -W, 0, H, INSIDE, 0, 0.4, 0.8); b.quad({ x: L, y: H - 0.02, z: -W }, { x: -L, y: H - 0.02, z: -W }, { x: -L, y: H - 0.02, z: W }, { x: L, y: H - 0.02, z: W }, INSIDE, 0, 0, 4, 0.8, 0.6, 0.6);
    const edge = boxEnd(k + 3); b.box(0, H - 0.16, -W + 0.04, 2 * L, 0.18, 0.12, edge, { bottom: true }); for (const s of [-1, 1]) b.box(s * (L - 0.06), 0, -W + 0.04, 0.14, H, 0.12, edge, { skipTop: true });
    b.box(0, 0, -W + 0.1, L * 2 - 0.3, 0.98, 0.62, COUNTER[k % COUNTER.length], { aoBase: 0.4, skipTop: true }); b.box(0, 0.98, -W + 0.06, L * 2 - 0.15, 0.05, 0.85, Look.metal, { bottom: true });
    b.det(() => { for (let i = 0; i < 13; i++) { const q = -L + 0.8 + i * 0.87 + ((i * 13) % 5) * 0.03, up = (i * 7 + k) % 3 ? 1.05 : 1.6, h = 0.2 + ((i * 7 + k) % 5) * 0.045, w = 0.13 + ((i * 5) % 4) * 0.04; b.wall(q + w, W - 0.46, q - w, W - 0.46, up, up + h, GOODS[(i * 3 + k) % 5], 0, 0.5, 0.9); } for (const q of [-3.8, -1.2, 2.9]) b.box(q + (k % 3) * 0.4, 1.03, -W + 0.12, 0.62, 0.16, 0.42, WOOD2, { skipBack: true }); });
    const c = CANVAS[(k * 3) % CANVAS.length], cloth = mat(c, { gloss: 0.06 }), un = mat(c, { gloss: 0.02 }), y0 = 2.05, y1 = 2.72, zo = -W - 1.9; b.quad({ x: L - 0.1, y: y0, z: zo }, { x: -L + 0.1, y: y0, z: zo }, { x: -L + 0.1, y: y1, z: -W + 0.02 }, { x: L - 0.1, y: y1, z: -W + 0.02 }, cloth); b.quad({ x: L - 0.1, y: y1 - 0.02, z: -W + 0.02 }, { x: -L + 0.1, y: y1 - 0.02, z: -W + 0.02 }, { x: -L + 0.1, y: y0 - 0.02, z: zo }, { x: L - 0.1, y: y0 - 0.02, z: zo }, un, 0, 0, 1, 1, 0.5, 0.7); b.wall(L - 0.1, zo - 0.01, -L + 0.1, zo - 0.01, y0 - 0.26, y0, cloth);
    const s = Math.min(0.92, 8.4 / (name.length * 0.8)); board(b, name, 0, H + 0.12, -W + 0.12, 0, s, style, { lamps: 1, deep: 0.1 });
    b.lamp({ x: 0, y: 2.5, z: -2.6, color: 0xffc27a, intensity: 0.85, radius: 9.5, halo: 0 }); b.lamp({ x: 0, y: H + 0.85, z: -2, color: 0xffd8ac, intensity: 0.35, radius: 8, halo: 0 });
    if (second) { b.at((k % 2 ? 1 : -1) * 1.6, H + 1.75, 0.3, 0.12 * ((k % 3) - 1), () => { boxFaces(b, k + 2, { bottom: true, doors: false, ao: 0.9 }); b.det(() => { for (const w of [-3.4, 0, 3.4]) { b.wall(w + 0.7, -1.25, w - 0.7, -1.25, 0.9, 2, LIT); b.wall(w + 0.8, -1.3, w - 0.8, -1.3, 0.8, 0.88, Look.metalDark); b.wall(w + 0.03, -1.28, w - 0.03, -1.28, 0.9, 2, Look.metalDark); } }); }); for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) b.beam(sx * 5.2, H, sz * 1, sx * 5.2, H + 1.8, sz * 1, 0.14, Look.metalDark); }
  });
}
const GOODS = [0x6f4034, 0x8a7348, 0x4d5f55, 0x5c5a5e, 0x8f8a7e].map((c) => mat(c, { gloss: 0.15 }));
/** Cable with clear bulbs. */
export function festoon(b: WorldBuilder, a: V3, c: V3, sag: number, n: number): void {
  const P = (t: number): V3 => ({ x: a.x + (c.x - a.x) * t, y: a.y + (c.y - a.y) * t - sag * 4 * t * (1 - t), z: a.z + (c.z - a.z) * t }); b.chunkAt((a.x + c.x) / 2, (a.z + c.z) / 2); b.whole(() => b.tube(Array.from({ length: 7 }, (_, i) => P(i / 6)), 0.035, Look.black));
  for (let i = 1; i <= n; i++) { const p = P(i / (n + 1)); b.at(p.x, p.y - 0.12, p.z, 0, () => bulb(b)); if (i % 2) b.lamp({ x: p.x, y: p.y - 0.4, z: p.z, color: TONE.warm, intensity: 0.32, radius: 8, halo: 0.8 }); }
}
const BULB = glow(0xffd3a0, 0.75);
function bulb(b: WorldBuilder): void { const s = b['sink']('world'), i = s.n; b.vert(s, 0, 0.1, 0, 0, 1, 0, 0, 0, BULB, 1); b.vert(s, 0, -0.1, 0, 0, -1, 0, 0, 0, BULB, 1); for (const [x, z] of [[0.085, 0], [-0.043, 0.074], [-0.043, -0.074]]) b.vert(s, x, 0, z, x * 11.7, 0, z * 11.7, 0, 0, BULB, 1); for (let k = 0; k < 3; k++) { const a = i + 2 + k, c = i + 2 + ((k + 1) % 3); b.tri(s, i, c, a); b.tri(s, i + 1, a, c); } }

// ================================================================== ships
/** Welded plates of 10 x 2.2 m under thick paint. */
export const plating = (c: number, gloss = 0.32): Mat => mat(c, { layer: 35, us: 20, vs: 9, col2: toward(mat(c), 0x000000, 0.1).col, gloss });
const HULL = plating(0x35434e), BOOT = plating(0x6b3329, 0.25), DECKM = mat(0x5d4a40, { layer: 11, m: 6, col2: 0x4a3a30, gloss: 0.12 }), ROT = 0x7a4a2c;
/** Windows of ships and cabins: dark glass, or a lamp behind it at night. */
export const PANE = mat(0x1c2225, { kind: Kind.GLASS, gloss: 0.9 }), LIT = glow(0x4a3826, 1);
/** A row of windows on a wall that looks along -Z in the current frame. x0 = left as seen, z = wall. */
export function windowRow(b: WorldBuilder, x0: number, x1: number, y: number, z: number, w: number, h: number, step: number, seed: number, lit = 0.35): void { const n = Math.max(1, Math.floor((x0 - x1) / step)); for (let i = 0; i < n; i++) { const x = x0 - ((i + 0.5) * (x0 - x1)) / n, q = Math.sin(seed * 12.9 + i * 78.2) * 43758.5; b.wall(x + w / 2, z - 0.02, x - w / 2, z - 0.02, y, y + h, q - Math.floor(q) < lit ? LIT : PANE); } }
/** Outline of a ship lying along X, bow towards +X: straight sides, a pointed bow, a cut stern. */
export const shipLine = (x0: number, x1: number, z0: number, z1: number, bow: number): P2[] => { const c = (z0 + z1) / 2, w = (z1 - z0) / 2; return [[x0, z1 - 2], [x0 + 3, z1], [x1 - bow, z1], [x1 - bow * 0.45, c + w * 0.62], [x1, c + 0.5], [x1, c - 0.5], [x1 - bow * 0.45, c - w * 0.62], [x1 - bow, z0], [x0 + 3, z0], [x0, z0 + 2]]; };
/** Accommodation block with a wheelhouse, funnel, mast and lights. Local frame: forward = +X. */
function bridgeHouse(b: WorldBuilder, x: number, y: number, z: number, w: number, d: number, floors: number, heading = 0): void {
  const white = mat(0xb9bab4, { layer: 35, us: 12, vs: 5.8, col2: 0x8f8d86, gloss: 0.3 });
  b.at(x, y, z, heading, () => {
    const f = floors * 2.9; for (const [ax, az, cx, cz, u] of [[-w / 2, d / 2, w / 2, d / 2, 0], [w / 2, d / 2, w / 2, -d / 2, w], [w / 2, -d / 2, -w / 2, -d / 2, 0], [-w / 2, -d / 2, -w / 2, d / 2, w]]) dirtyWall(b, ax, az, cx, cz, 0, f, white, { u, foot: 2.4, k: 0.35, dirt: 0x7a5236 });
    for (let i = 0; i < floors; i++) { for (const [a, l, dd] of [[Math.PI, w, d], [0, w, d], [-Math.PI / 2, d, w], [Math.PI / 2, d, w]]) b.at(0, 0, 0, a, () => windowRow(b, l / 2 - 0.6, -l / 2 + 0.6, i * 2.9 + 1.25, -dd / 2, 0.62, 0.72, a === -Math.PI / 2 ? 1.7 : 2.3, i * 5 + a + floors)); if (i) b.box(0, i * 2.9 - 0.1, 0, w + 1.8, 0.12, d + 1.8, Look.metal, { bottom: true }); }
    b.det(() => { for (let i = 1; i <= floors; i++) for (const s of [-1, 1]) { const Y1 = i * 2.9 + 1.0, X = w / 2 + 0.88, Z = s * (d / 2 + 0.88); for (const q of [0, -0.5]) b.beam(-X, Y1 + q, Z, X, Y1 + q, Z, 0.045, RW.white); } });
    b.box(w * 0.12, f, 0, w * 0.6, 2.8, d + 3, white, { bevel: 0.1 }); b.at(w * 0.42 + 0.02, 0, 0, -Math.PI / 2, () => windowRow(b, d / 2 + 1.2, -d / 2 - 1.2, f + 1.15, 0, 1.25, 1.05, 1.5, 3, 0.2)); for (const s of [0, Math.PI]) b.at(w * 0.12, 0, 0, s, () => windowRow(b, w * 0.27, -w * 0.27, f + 1.15, -d / 2 - 1.5, 1.2, 1.05, 1.5, 5, 0.2));
    b.box(-w * 0.32, f, 0, 3.2, 6, 4.2, mat(0x2f3f4c, { gloss: 0.3 }), { bevel: 0.6 }); b.box(-w * 0.32, f + 3.4, 0, 3.24, 1.3, 4.24, mat(0xb8b2a2, { gloss: 0.25 }), { bevel: 0.6, skipTop: true }); b.box(-w * 0.32, f + 5.7, 0, 2.4, 0.7, 3.2, IRON); b.beam(w * 0.1, f + 2.8, 0, w * 0.1, f + 11, 0, 0.28, RW.white); b.det(() => { b.beam(w * 0.1, f + 7, -2.6, w * 0.1, f + 7, 2.6, 0.12, RW.white); b.beam(w * 0.1 - 1, f + 8.6, 0, w * 0.1 + 1.4, f + 8.6, 0, 0.2, RW.white); });
    b.lamp({ x: w * 0.1, y: f + 11.4, z: 0, color: Neon.red, intensity: 0.05, radius: 1, halo: 4, mode: 'blink', phase: 0.3 });
    for (const s of [-1, 1]) { b.box(w * 0.1, f + 1.2, s * (d / 2 + 1.6), 0.4, 0.34, 0.26, s > 0 ? RW.green : Tube.red); b.lamp({ x: w * 0.1, y: f + 1.4, z: s * (d / 2 + 2), color: s > 0 ? Neon.green : Neon.red, intensity: 0.3, radius: 8, halo: 2 }); b.lamp({ x: w * 0.6, y: 5, z: s * d * 0.3, color: 0xffd8a0, intensity: 0.9, radius: 16, halo: 1.4 }); luminaire(b, w * 0.5 + 0.3, 5.2, s * d * 0.3, 0.6, 0.3, 'warm'); }
  });
}
/** MV Roughly Seaworthy: moored across the way, both side doors open, a road straight through her hold. */
export function freighter(b: WorldBuilder, kit: Kit): void {
  const S = SHIP, zc = (S.z0 + S.z1) / 2, bow = 26, hull = shipLine(S.x0, S.x1, S.z0, S.z1, bow), top = S.top, dk = S.deck, dh = 6.4, xb = S.x1 - bow, d0 = S.door0, d1 = S.door1; b.chunkAt(SX, zc);
  const plate = (p: P2, q: P2, y0: number, y1: number, m: Mat, u: number, ao = 1) => b.wall(p[0], p[1], q[0], q[1], y0, y1, m, u, ao, 1, 0);
  hull.forEach((a, i) => { // plating, with a hole for the door in both long sides (edges 1 and 7 of the outline)
    const c = hull[(i + 1) % hull.length]; plate(a, c, SEA - 1.5, SEA + 1.3, BOOT, 0, 0.6); if (i !== 1 && i !== 7) { plate(a, c, SEA + 1.3, top + (i > 1 && i < 7 ? 1.6 : 0), HULL, 0); return; }
    const z = a[1], sg = i === 1 ? 1 : -1, P = (x: number): P2 => [x, z], F = sg > 0 ? [a[0], d0, d1, c[0]] : [a[0], d1, d0, c[0]];
    plate(a, c, SEA + 1.3, dk - 0.05, HULL, 0); plate(P(F[0]), P(F[1]), dk - 0.05, top, HULL, 0); plate(P(F[1]), P(F[2]), dk + dh, top, HULL, 30); plate(P(F[2]), P(F[3]), dk - 0.05, top, HULL, 40);
    // inside of the hull, door frame, and the door itself hinged up like a canopy
    const zi = z - sg * 0.6, wall = (x0: number, x1: number, y0: number, y1: number) => (sg > 0 ? b.wall(x1, zi, x0, zi, y0, y1, RW.rust, 0, 0.5, 0.9, 0) : b.wall(x0, zi, x1, zi, y0, y1, RW.rust, 0, 0.5, 0.9, 0)), zs = z - sg * 0.3; wall(S.hold0, d0, dk, top); wall(d1, S.hold1, dk, top); wall(d0, d1, dk + dh, top);
    for (const [x0, x1, y0] of [[S.hold0, d0, dk], [d1, S.hold1, dk], [d0, d1, dk + dh]]) b.solid((x0 + x1) / 2, (y0 + top) / 2, zs, (x1 - x0) / 2, (top - y0) / 2, 0.3, 'wall');
    for (const x of [d0, d1]) { b.box(x, dk, zs, 0.7, dh, 1.1, FRAME, { skipTop: true }); stripedPost(b, x, zs, 0.72, 1.12, dk, dk + 3.2); } b.box((d0 + d1) / 2, dk + dh - 0.1, zs, d1 - d0 + 0.6, 0.6, 1.1, FRAME, { bottom: true });
    const l = sg > 0 ? d0 : d1, q = sg > 0 ? d1 : d0, yo = dk + dh + 3.4, yi = dk + dh + 0.6, zo = z + sg * 6.2, zn = z + sg * 0.1; b.quad({ x: l, y: yo, z: zo }, { x: q, y: yo, z: zo }, { x: q, y: yi, z: zn }, { x: l, y: yi, z: zn }, HULL, 0, 0, 3, 1); b.quad({ x: q, y: yo - 0.1, z: zo }, { x: l, y: yo - 0.1, z: zo }, { x: l, y: yi - 0.1, z: zn }, { x: q, y: yi - 0.1, z: zn }, HULL, 0, 0, 3, 1, 0.6, 0.6);
    for (const x of [d0 + 1, d1 - 1]) b.beam(x, top, z, x, yo, z + sg * 6, 0.14, Look.metal); for (const x of [d0 + 4, d1 - 4]) luminaire(b, x, dk + dh - 0.1, z + sg * 0.7, 1.5, 0.4, 'cold'); b.lamp({ x: (d0 + d1) / 2, y: dk + dh - 0.4, z: z + sg * 3, color: TONE.cold, intensity: 1.2, radius: 15, halo: 0 }); b.at((d0 + d1) / 2, 0, z, sg > 0 ? Math.PI : 0, () => { for (const [x, w, l] of [[24, 0.5, 5], [13.5, 0.34, 3.2], [-15, 0.6, 6], [-27, 0.4, 4], [-36, 0.5, 5.5], [38, 0.4, 3.6]]) streak(b, x, top - 0.4, -0.02, 0, w, l, HULL, ROT, 0.62); });
    words(b, 'ROUGHLY SEAWORTHY', d1 + 25, 7.6, z + sg * 0.1, sg > 0 ? Math.PI : 0, 1.7, PAINTED, { stretch: 1.25 });
  });
  // hold: tread-plate floor, bulkheads, deck beams, the hatch open to the sky
  const hx = (S.hold0 + S.hold1) / 2, hw = (S.hold1 - S.hold0) / 2, tread = mat(0x66686a, { layer: 27, m: 4, col2: 0x5e4334, gloss: 0.4, variant: 'road' });
  for (let z = S.z0; z < S.z1; z += 2) b.quad({ x: S.hold0, y: dk, z: z + 2 }, { x: S.hold1, y: dk, z: z + 2 }, { x: S.hold1, y: dk, z }, { x: S.hold0, y: dk, z }, tread, 0, 0.02, hw / 2, 0.48); b.solid(hx, dk - 1, zc, hw + 2, 1, 13, 'metal');
  for (const [z1, z0, y0] of [[S.z1, CABIN.door1, dk], [CABIN.door0, S.z0, dk], [CABIN.door1, CABIN.door0, dk + 4.4]]) b.wall(S.hold0, z1, S.hold0, z0, y0, top, RW.rust, 0, 0.5, 0.9); b.wall(S.hold1, S.z0, S.hold1, S.z1, dk, top, RW.rust, 0, 0.5, 0.9); b.solid(S.hold1 + 0.4, 7, zc, 0.4, 5, 13, 'wall'); for (const [z1, z0, y0] of [[S.z1, CABIN.door1, 2], [CABIN.door0, S.z0, 2], [CABIN.door1, CABIN.door0, dk + 4.4]]) b.solid(S.hold0 - 0.4, (y0 + 12) / 2, (z0 + z1) / 2, 0.4, (12 - y0) / 2, (z1 - z0) / 2, 'wall'); /* the captain keeps something behind it: secrets.ts */ stripes(b, S.hold1 - 0.1, S.z0 + 5, S.hold1 - 0.1, S.z1 - 5, dk + 1.2, dk + 2.2, { size: 2 });
  for (let x = S.hold0 + 6.5, i = 0; x < S.hold1; x += 13, i++) { b.box(x, top - 1.2, zc, 0.6, 1, S.z1 - S.z0 - 1, Look.metalDark, { bottom: true }); for (const s of [-1, 1]) { if (x < d0 - 1 || x > d1 + 1) b.box(x, dk, zc + s * 12, 0.5, top - dk, 0.7, RW.craneDark); for (const q of [-1.1, 1.1]) luminaire(b, x + q, top - 1.3, zc + s * 7, 1.5, 0.34, s > 0 ? 'cold' : 'sodium'); } b.lamp({ x, y: 7, z: zc, color: i % 2 ? FLOODLIGHT : TONE.sodium, intensity: 1.25, radius: 15, halo: 0 }); }
  // deck, hatch coaming, derricks, house, a few boxes on the bow
  const hatch = rect(S.hold0 + 6, zc - 8.5, S.hold1 - 6, zc + 8.5), dl = inset(hull, 0.3); b.flat(dl, top - 0.02, DECKM, { holes: [hatch] }); b.flat(dl, top - 0.35, DECKM, { holes: [hatch], down: true, ao: 0.4 }); b.extrude(hatch, top - 0.1, top + 1.1, RW.craneDark, { top: null }); b.extrude([...hatch].reverse(), top - 0.1, top + 1.1, RW.craneDark, { top: null });
  for (const x of [S.hold0 + 2, S.hold1 - 1]) { const t = x < hx ? 20 : -20; b.cyl(x, top, zc, 0.8, 17, RW.white, { seg: 9, r2: 0.45 }); for (const s of [-1, 1]) { b.beam(x, top + 3, zc + s, x + t, top + 13, zc + s * 4, 0.42, RW.white); b.det(() => b.beam(x, top + 16.6, zc, x + t, top + 13, zc + s * 4, 0.09, Look.black)); } b.lamp({ x, y: top + 17.6, z: zc, color: Neon.red, intensity: 0.05, radius: 1, halo: 5, mode: 'blink', phase: x < hx ? 0.1 : 0.6 }); }
  for (const x of [-762, -738, -720, -680, -662]) for (const sg of [-1, 1]) b.lamp({ x, y: 4, z: zc + sg * 15.5, color: x % 4 ? FLOODLIGHT : TONE.sodium, intensity: 1.5, radius: 13, halo: 0 }); // wash on the plating
  bridgeHouse(b, S.x0 + 12, top, zc, 15, 20, 4); b.solidPoly(hull, SEA, dk - 2.1, 'metal'); for (const [x0, z0, x1, z1, y0, y1] of [[S.x0, S.z0, S.hold0 - 0.8, S.z1, 0, dk], [S.x0, S.z0, S.hold0 - 0.8, S.z1, CABIN.top, 26], [S.x0, S.z0, CABIN.x0, S.z1, dk, CABIN.top], [CABIN.x0, S.z0, S.hold0 - 0.8, CABIN.z0, dk, CABIN.top], [CABIN.x0, CABIN.z1, S.hold0 - 0.8, S.z1, dk, CABIN.top]]) b.solidPoly(rect(x0, z0, x1, z1), y0, y1, 'metal'); captainsGarage(b, kit); b.solidPoly(rect(S.hold1 + 0.8, S.z0, xb, S.z1), 0, top, 'metal'); b.solidPoly([[xb, S.z1], [S.x1, zc + 0.5], [S.x1, zc - 0.5], [xb, S.z0]], 0, top + 1.6, 'metal');
  for (let i = 0; i < 5; i++) container(b, xb - 11 + (i % 2) * 0.3, top + Math.floor(i / 3) * 2.6, zc - 5 + (i % 3) * 4.6, 0, i + 2, { solid: false });
  // gangways: broad steel ramps from both quays
  for (const s of [-1, 1]) { // -1 = north side
    const zq = s < 0 ? 155 : 245, zs = s < 0 ? S.z0 : S.z1, zm = (zq + zs) / 2, L = Math.abs(zs - zq), x0 = d0 + 1, x1 = d1 - 1, up = dk - Y - 0.02, m = withMat(tread, { col: 0x7b7d7e }), A = { x: x0, y: Y + 0.03, z: zq }, B = { x: x1, y: Y + 0.03, z: zq }, C = { x: x1, y: dk, z: zs }, D = { x: x0, y: dk, z: zs }; b.chunkAt(SX, zm);
    s < 0 ? b.quad(B, A, D, C, m, 0, 0.02, 4, 0.48) : b.quad(A, B, C, D, m, 0, 0.02, 4, 0.48); b.hull([A, B, C, D].flatMap((p) => [p, { x: p.x, y: p.y - (p.y > 2 ? 0.8 : 0.5), z: p.z }]), 'metal');
    for (const x of [x0, x1]) { b.beam(x, Y + 0.4, zq, x, dk + 0.4, zs, 0.45, RW.yellow, 0.7); b.at(x, (Y + dk) / 2, zm, s < 0 ? Math.PI : 0, () => b.solid(0, 0.5, 0, 0.22, 0.5, L / 2, 'wall'), Math.atan2(up, L)); }
    b.ground(rect(x0, Math.min(zq, zs), x1, Math.max(zq, zs)), (_x, z) => Y + (up * Math.abs(z - zq)) / L, true); b.det(() => { for (let k = 2; k < L; k += 3.2) { const y = Y + 0.05 + (up * k) / L, z = zq - s * k; b.quad({ x: x0 + 1, y, z: z + 0.1 }, { x: x1 - 1, y, z: z + 0.1 }, { x: x1 - 1, y, z: z - 0.1 }, { x: x0 + 1, y, z: z - 0.1 }, withMat(Look.metalDark, { variant: 'road' })); } });
    for (const x of [-760, -735, -660]) { b.beam(x, 0, zc + s * 13, x + 4, Y + 0.6, zc + s * 32.6, 0.1, mat(0x8d8064)); bollard(b, x + 4, zc + s * 33); }
  }
  b.ground(rect(S.hold0, S.z0, S.hold1, S.z1), dk, true); b.ground(rect(CABIN.x0, CABIN.z0, S.hold0, CABIN.z1), dk, true);
  for (const [t, x, z, h] of [['crate', -706, 196, 0.2], ['crate', -704.6, 196.2, 0.5], ['crate', -705.4, 197.6, 0.1], ['pallet', -694, 204, 0.3], ['pallet', -696, 206, 0.1], ['barrel', -714, 192, 0], ['barrel', -715.3, 192.4, 0], ['forklift', -686, 194, 2], ['container_small', -722, 206, 0.2], ['container_small', -680, 208, -0.3], ['crate', -730, 196, 0.4], ['crate', -731.4, 196.4, 0], ['generator', -738, 204, 0.6], ['tyre_stack', -676, 193, 0], ['tyre_stack', -675, 194, 0], ['pipe_stack', -724, 193, 1.57]] as const) put(b, t, x, z, h, { y: dk });
}
const SHIPBLUE = plating(0x2c4a63);
/** The big one at Long Quay. Nobody has unloaded her since Tuesday. */
export function boxShip(b: WorldBuilder, kit: Kit): void {
  const x0 = -950, x1 = -907, z0 = -200, z1 = 70, c = (x0 + x1) / 2, F: P2[] = [[x0, z1 - 4], [x0 + 5, z1], [x1 - 5, z1], [x1, z1 - 4], [x1, z0 + 44], [c + 8, z0 + 14], [c + 0.7, z0], [c - 0.7, z0], [c - 8, z0 + 14], [x0, z0 + 44]], top = 10.5, rows = 15, w = rows * 1.25;
  b.chunkAt(c, -60); b.extrude(F, SEA - 1.5, SEA + 1.8, plating(0x74362b, 0.25), { top: null, aoBase: 0.5 }); b.extrude(F, SEA + 1.8, top, SHIPBLUE, { top: DECKM }); b.at(x1, 0, -30, -Math.PI / 2, () => { for (const [x, w, l] of [[-86, 0.6, 6], [-62, 0.5, 4.5], [-33, 0.7, 7], [-15, 0.4, 3.6], [18, 0.6, 5.2], [41, 0.5, 6.4], [63, 0.6, 4.4], [92, 0.8, 7]]) streak(b, x, top - 0.3, -0.02, 0, w, l, SHIPBLUE, ROT, 0.6); }); b.solidPoly(F, SEA - 2, top, 'metal'); words(b, 'PROBABLY FINE', x1 + 0.15, 4.6, -30, -Math.PI / 2, 3.6, PAINTED, { stretch: 1.35 });
  for (let bay = 0; bay < 13; bay++) { // deck cargo: every bay its own height
    const z = z0 + 54 + bay * 13.4; if (bay === 9) continue; const max = 3 + ((bay * 5) % 4), open = bay === 0 || bay === 8 || bay === 10 || bay === 12; b.chunkAt(c, z);
    for (let k = 0; k < max; k++) { const y = top + 1 + k * 2.6, y1 = y + 2.55; for (const s of [-1, 1]) { const X = c + s * w; if (s > 0) b.wall(X, z + 6, X, z - 6, y, y1, boxSide(bay * 3 + k * 5 + 1)); /* nobody ever stands on her sea side */ if (k < max - 2 && !open) continue; for (let q = 0, n = 1; q < rows; q += n) { n = q + 1 < rows && Math.sin(q * 12.9 + k * 7.7 + bay * 3.1) > 0.1 ? 2 : 1; const a = c - w + q * 2.5, e = a + n * 2.5 - 0.06, m = boxEnd(bay * 5 + k * 13 + q * 7 + (s > 0 ? 2 : 0)); s > 0 ? b.wall(a, z + 6, e, z + 6, y, y1, m) : b.wall(e, z - 6, a, z - 6, y, y1, m); } } }
    const t = top + 1 + max * 2.6; boxTop(b, c - w, c + w, z - 6, z + 6, t, bay); b.lamp({ x: x1 + 1, y: top + 1, z: z + 6.7, color: bay % 3 ? 0xffd8a0 : FLOODLIGHT, intensity: 0.7, radius: 13, halo: 2 });
  }
  for (let z = -150; z < 66; z += 24) b.lamp({ x: x1 + 2, y: 3, z, color: Math.round(z) % 48 ? TONE.sodium : FLOODLIGHT, intensity: 1.5, radius: 15, halo: 0 });
  bridgeHouse(b, c, top, z0 + 54 + 9 * 13.4, 12, 36, 7, Math.PI / 2);
}
/** Ship-to-shore cranes over Long Quay (one more is a set piece), yard gantries over the maze, toys on the quays. */
export function quayside(b: WorldBuilder, r: Rng): void {
  for (const z of STS.z) { b.model('rw_sts', STS.x, Y, z, 0); stsSolids(b, z); stsLamps(b, z); }
  for (const [x, z] of [[-803.4, -76], [-754.4, -160]] as const) { b.model('rw_rtg', x, Y, z, 0); b.lamp({ x, y: 25, z, color: Neon.red, intensity: 0.05, radius: 1, halo: 4, mode: 'blink', phase: r.next() }); b.lamp({ x, y: 18, z, color: FLOODLIGHT, intensity: 0.8, radius: 20, halo: 2.4 }); }
  for (const z of [-205, -180, -120, -66, -10, 64, 120, 140, 250, 320, 470, 540, 570, 680]) bollard(b, -896.4, z);
  for (const [t, x, z, h] of [['container_small', -838, 132, 0.1], ['container_small', -834, 135, 0.4], ['crate', -820, 140, 0], ['crate', -818.6, 140.3, 0.3], ['crate', -819.4, 138.8, 0.6], ['barrel', -806, 146, 0], ['barrel', -804.7, 146.4, 0], ['barrel', -805.2, 147.7, 0], ['generator', -780, 134, 0.4], ['pipe_stack', -768, 146, 0.8], ['pipe_stack', -764, 146.5, 0.7], ['forklift', -752, 134, 1.8], ['pallet', -740, 138, 0], ['pallet', -738, 138.6, 0.4], ['tyre_stack', -728, 148, 0], ['tyre_stack', -727, 149, 0], ['crate', -670, 134, 0.2], ['crate', -668.6, 134.2, 0], ['forklift', -655, 142, -0.6], ['container_small', -640, 136, 0.2], ['barrel', -628, 146, 0], ['barrel', -626.6, 146, 0], ['pallet', -612, 136, 0.4], ['portable_toilet', -596, 120, 0], ['sign_arrow', -716, 150, Math.PI], ['sign_arrow', -684, 150, Math.PI], ['sign_arrow', -716, 250, 0], ['sign_arrow', -684, 250, 0]] as const) put(b, t, x, z, h);
  line(b, 'cone', -711, 122, -709, 150, 9, 0); line(b, 'cone', -689, 122, -691, 150, 9, 0); line(b, 'cone', -711, 278, -709, 250, 9, 0); line(b, 'cone', -689, 278, -691, 250, 9, 0);
  for (const [x, z] of [[-812, 130], [-722, 124], [-634, 130], [-586, 150], [-822, 268], [-722, 276], [-634, 268], [-584, 250]]) mast(b, x, z);
}
/** Colliders of a standing crane: four legs and the two sill beams. */
export function stsSolids(b: WorldBuilder, z: number): void { for (const s of [-1, 1]) { for (const q of [-1, 1]) b.at(STS.x + s * STS.half, 0, z + q * 9, 0, () => b.solid(0, Y + 8, 0, 0.9, 8, 0.9, 'wall')); b.at(STS.x + s * STS.half, 0, z, 0, () => b.solid(0, Y + 0.9, 0, 0.8, 0.9, 9, 'wall')); } }
export function stsLamps(b: WorldBuilder, z: number): void {
  for (const x of [-9, 5]) b.lamp({ x: STS.x + x, y: 30, z, color: FLOODLIGHT, intensity: 1.7, radius: 30, halo: 3.4 }); for (const s of [-1, 1]) b.lamp({ x: STS.x + s * 17, y: 5, z, color: TONE.sodium, intensity: 1.5, radius: 16, halo: 1.6 });
  for (const [x, y] of [[-78, 34], [-16, 48.5], [33, 34]]) b.lamp({ x: STS.x + x, y, z, color: Neon.red, intensity: 0.05, radius: 1, halo: 6.5, mode: 'blink', phase: Math.abs(z * 0.013 + x * 0.003) % 1 });
}
