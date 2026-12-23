/**
 * RUSTWATER north of the canal, and the ships: container maze, sheds you can drive through, rail yard, night market, the freighter
 * whose hold is a bridge, the container ship at the west quay. Moving things live in src/world/setpieces/rustwater.ts.
 */
import { headingOf } from '../../core/math';
import type { Rng } from '../../core/rng';
import { inset, mat, rect, withMat, type Mat, type P2, type WorldBuilder } from '../builder';
import { line, put } from './furniture';
import { Kit, lighten } from './kit';
import { Look, Neon, Skin, Tube, type TubeId } from './looks';
import { MAZE, SEA, SHEDS, SHIP, STS, SX, Y } from './rustwater-layout';
import { FLOODLIGHT, RW } from './rustwater-ground';
import { CABIN, captainsGarage } from './secrets';
import { words } from './rustwater-text';

// ================================================================== containers
/** Paint and lettering of the shipping lines. */
export const LIVERY: [number, number][] = [[0xa8432e, 0xe8dcc0], [0x2c8a8c, 0xe8e0c4], [0xcc8c34, 0x3a302a], [0x3a62a0, 0xdce0ea], [0x9aa29c, 0x4a5456], [0x3f8f66, 0xe8e0c4], [0xd0662a, 0xf0e4cc], [0x7c5078, 0xdcccdc]];
export const BOX = { l: 12, w: 2.44, h: 2.6 } as const;
export const boxSide = (k: number): Mat => mat(LIVERY[k % LIVERY.length][0], { layer: 12, us: 6, vs: 2.6, col2: LIVERY[k % LIVERY.length][1], gloss: 0.35 });
export const boxEnd = (k: number): Mat => mat(LIVERY[k % LIVERY.length][0], { layer: 11, us: 2.44, vs: 2.6, col2: 0x5a3626, gloss: 0.3 });
/** Bars and handles on container doors as thin strips (a dozen triangles, there are hundreds of doors), local frame with the door looking along -Z. */
function doors(b: WorldBuilder, y: number): void { b.det(() => { for (const x of [-0.85, -0.3, 0.3, 0.85]) b.wall(x + 0.04, -0.06, x - 0.04, -0.06, y + 0.15, y + 2.45, Look.metal); b.wall(1.05, -0.08, -1.05, -0.08, y + 1.05, y + 1.13, Look.metal); b.wall(1.2, -0.05, -1.2, -0.05, y + 0.02, y + 0.15, Look.metalDark); }); }
/** The six faces of one container in the current frame: long side along X, base at y = 0. */
export function boxFaces(b: WorldBuilder, k: number, o: { ao?: number; bottom?: boolean; doors?: boolean; l?: number } = {}): void {
  const L = (o.l ?? BOX.l) / 2, W = BOX.w / 2, H = BOX.h - 0.04, m = boxSide(k), e = boxEnd(k), ao = o.ao ?? 0.5;
  b.wall(-L, W, L, W, 0, H, m, 0, ao); b.wall(L, -W, -L, -W, 0, H, m, 0, ao); b.wall(L, W, L, -W, 0, H, e, 0, ao); b.wall(-L, -W, -L, W, 0, H, e, 0, ao); b.quad({ x: -L, y: H, z: W }, { x: L, y: H, z: W }, { x: L, y: H, z: -W }, { x: -L, y: H, z: -W }, e, 0, 0, L, 1);
  if (o.bottom) b.quad({ x: -L, y: 0, z: -W }, { x: L, y: 0, z: -W }, { x: L, y: 0, z: W }, { x: -L, y: 0, z: W }, e, 0, 0, L, 1, 0.5, 0.5);
  if (o.doors !== false) for (const s of [-1, 1]) b.at(s * L, 0, 0, (s * -Math.PI) / 2, () => doors(b, 0));
}
/** One loose container. heading 0 = long side along X. */
export function container(b: WorldBuilder, x: number, y: number, z: number, heading: number, k: number, o: { solid?: boolean; l?: number } = {}): void {
  b.at(x, y, z, heading, () => { boxFaces(b, k, { l: o.l }); if (o.solid !== false) b.solid(0, BOX.h / 2, 0, (o.l ?? BOX.l) / 2, BOX.h / 2, BOX.w / 2, 'metal'); });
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
/** Blocks of stacked containers. H[row][col] = how many high; a cell is two containers side by side (12.2 x 5.1 m), long side along X. x0, z0 = north-west corner. */
export function stacks(b: WorldBuilder, x0: number, z0: number, H: readonly (readonly number[])[], seed = 0): void {
  const rows = H.length, cols = H[0].length, h = (c: number, q: number) => H[q]?.[c] ?? 0, C = (c: number, q: number, lv: number, half: number) => Math.floor(Math.abs(Math.sin(c * 12.99 + q * 78.2 + lv * 37.7 + half * 5.1 + seed * 3.7) * 43758.5)) % 97, L = BOX.l / 2, W = MAZE.cd / 2 - 0.06;
  for (let q = 0; q < rows; q++) for (let c = 0; c < cols; c++) {
    const n = H[q][c]; if (!n) continue; const x = x0 + (c + 0.5) * MAZE.cw, z = z0 + (q + 0.5) * MAZE.cd; b.chunkAt(x, z);
    for (let k = 0; k < n; k++) {
      const y = Y + k * BOX.h, y1 = y + BOX.h - 0.05, ao = k ? 0.85 : 0.45, a = C(c, q, k, 0), d = C(c, q, k, 1), j = ((a % 5) - 2) * 0.07; // nobody stacks perfectly
      if (h(c, q + 1) <= k) b.wall(x - L + j, z + W, x + L + j, z + W, y, y1, boxSide(d), 0, ao); if (h(c, q - 1) <= k) b.wall(x + L + j, z - W, x - L + j, z - W, y, y1, boxSide(a), 0, ao);
      for (const s of [-1, 1]) if (h(c + s, q) <= k) for (const [za, zb, id] of [[z - W, z - 0.05, a], [z + 0.05, z + W, d]] as const) { const X = x + s * L + j; s > 0 ? b.wall(X, zb, X, za, y, y1, boxEnd(id), 0, ao) : b.wall(X, za, X, zb, y, y1, boxEnd(id), 0, ao); if (k < 1) b.at(X, y, (za + zb) / 2, (s * -Math.PI) / 2, () => doors(b, 0)); }
    }
    const t = Y + n * BOX.h - 0.05; for (const [za, zb, id] of [[z - W, z - 0.05, C(c, q, n - 1, 0)], [z + 0.05, z + W, C(c, q, n - 1, 1)]] as const) b.quad({ x: x - L, y: t, z: zb }, { x: x + L, y: t, z: zb }, { x: x + L, y: t, z: za }, { x: x - L, y: t, z: za }, boxEnd(id), 0, 0, 5, 1);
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
  for (const [c, q, s] of [[5, 9, 'A'], [1, 18, 'B'], [6, 27, 'C']] as const) { const [x, z] = cellAt(c, q); words(b, s, x, Y + 5, z - W - 0.12, 0, 2, RW.flood, { thick: 0.16 }); }
  for (let q = 1; q < 33; q += 3) for (const c of [2, 3, 4, 6, 7, 9]) { const [x, z] = cellAt(c, q); if (!mazeOpen(x, z)) continue; b.chunkAt(x, z); const s = q % 2, t = s ? Tube.sodium : RW.flood; b.box(x - 5.9, Y + 4.6, z, 0.3, 0.3, 1.2, t, { bottom: true }); b.lamp({ x: x - 3, y: Y + 4, z, color: s ? Neon.sodium : FLOODLIGHT, intensity: 1.7, radius: 15, halo: 1.6 }); }
  // smashables in the pockets and along the alleys
  const T = (t: string, c: number, q: number, dx = 0, dz = 0, hd = 0) => { const [x, z] = cellAt(c, q); put(b, t, x + dx, z + dz, hd); };
  for (const [t, c, q, dx, dz, hd] of [['barrel', 9, 11, 0, 0, 0], ['barrel', 9, 11, 1.2, 0.3, 0], ['barrel', 10, 13, -2, 0, 0], ['generator', 9, 13, 0, 0.6, 0.4], ['crate', 10, 11, 2, 0.4, 0.2], ['crate', 10, 11, 3.4, 0.2, 0.5], ['portable_toilet', 8, 12, 0, -1.6, 0], ['container_small', 9, 4, 0, 0, 0.1], ['container_small', 1, 7, 0, 1, 0.2], ['container_small', 5, 17, 2, 1.4, -0.1], ['container_small', 9, 26, 0, -1.2, 0.15], ['container_small', 4, 30, 0, 0, Math.PI / 2]] as const) T(t, c, q, dx, dz, hd);
  for (const [c, q] of [[0, 8], [5, 8], [9, 8], [1, 16], [6, 16], [2, 25], [5, 25], [8, 25]]) { T('crate', c, q, 3, 1.4, 0.3); T('crate', c, q, 4.5, 1.6, 0.7); T('pallet', c, q, 0.6, 1.6, 0.2); }
  for (const [c, q] of [[2, 13], [6, 22], [4, 29], [3, 5], [7, 31], [7, 2]]) { T('pipe_stack', c, q, -3.6, 0, 0); T('tyre_stack', c, q, 4.6, 0.4); }
}
/** Tall light mast with a ring of cold floodlights. */
export function mast(b: WorldBuilder, x: number, z: number, o: { h?: number; k?: number; color?: number } = {}): void {
  const h = o.h ?? 23; b.chunkAt(x, z); b.at(x, Y, z, 0, () => { b.box(0, 0, 0, 1.5, 0.6, 1.5, RW.quay, { aoBase: 0.6 }); b.cyl(0, 0.6, 0, 0.34, h - 0.6, Look.metal, { seg: 6, r2: 0.17, cap: false }); b.box(0, 0.6, 0, 0.8, 1, 0.8, Look.hazard, { skipTop: true }); for (const q of [0, Math.PI / 2]) b.at(0, h - 0.2, 0, q, () => { b.box(0, 0.22, 0, 3.6, 0.16, 0.3, Look.metalDark, { bottom: true }); for (const e of [-1.5, 1.5]) b.box(e, -0.05, 0, 0.85, 0.3, 0.6, RW.flood, { bottom: true }); }); }); b.at(x, 0, z, 0, () => b.solid(0, Y + 4, 0, 0.45, 4, 0.45, 'wall')); b.lamp({ x, y: Y + h, z, color: o.color ?? FLOODLIGHT, intensity: 0.95 * (o.k ?? 1), radius: 60, halo: 5 });
}

// ================================================================== sheds
export interface ShedOpts { h?: number; m?: Mat; name?: string; /** z of door centres (x for the long sides) */ west?: number[]; east?: number[]; north?: number[]; south?: number[]; doorW?: number; /** z of the lane through it */ lane?: number; light?: number; dressing?: boolean; tube?: TubeId; /** Roller doors that burst; false = standing open */ doors?: boolean }
/** Steel shed with a pitched roof, open to drive through along X. */
export function shed(b: WorldBuilder, kit: Kit, r: Rng, x0: number, z0: number, x1: number, z1: number, o: ShedOpts = {}): void {
  const h = o.h ?? 9.5, m = o.m ?? RW.steel, dw = o.doorW ?? 12.6, dh = 5.9, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, W = x1 - x0, D = z1 - z0, rise = Math.min(4, D * 0.11), tube = Tube[o.tube ?? 'sodium'], inner = withMat(m, { col: lighten(m.col, 0.06) }); b.chunkAt(cx, cz);
  /** Wall from a to c (who stands outside sees a on the left). ds = door centres in metres from a. */
  const face = (ax: number, az: number, bx: number, bz: number, ds: number[]) => {
    const L = Math.hypot(bx - ax, bz - az), dx = (bx - ax) / L, dz = (bz - az) / L, nx = -dz * 0.3, nz = dx * 0.3, front = headingOf(nx, nz), at = (q: number): P2 => [ax + dx * q, az + dz * q], cuts: [number, number, boolean][] = []; let q = 0;
    for (const c of [...ds].sort((u, v) => u - v)) { cuts.push([q, c - dw / 2, false], [c - dw / 2, c + dw / 2, true]); q = c + dw / 2; } cuts.push([q, L, false]);
    for (const [s, e, door] of cuts) {
      if (e - s < 0.3) continue; const p = at(s), c = at(e), y0 = door ? Y + dh : Y, y1 = Y + h; b.chunkAt((p[0] + c[0]) / 2, (p[1] + c[1]) / 2);
      b.wall(p[0], p[1], c[0], c[1], y0, y1, m, s, door ? 1 : 0.45, 1, Y); b.wall(c[0] - nx, c[1] - nz, p[0] - nx, p[1] - nz, y0, y1, inner, s, door ? 0.8 : 0.4, 0.8, Y); b.solidPoly([p, c, [c[0] - nx, c[1] - nz], [p[0] - nx, p[1] - nz]], y0, y1, 'wall'); if (!door) continue;
      b.at((p[0] + c[0]) / 2, Y, (p[1] + c[1]) / 2, front, () => { for (const k of [-1, 1]) b.box(k * (dw / 2 + 0.2), 0, 0, 0.5, dh + 0.3, 0.9, Look.hazard, { solid: 'wall', aoBase: 0.6 }); b.box(0, dh, -0.2, dw + 1.4, 0.6, 0.8, Look.metalDark, { bottom: true }); b.box(0, dh + 0.9, -0.7, 3.2, 0.2, 0.5, tube, { bottom: true }); b.lamp({ x: 0, y: dh, z: -3, color: tube.col, intensity: 1.7, radius: 19, halo: 2 }); });
      if (o.doors !== false) for (let k = 0; k < Math.round(dw / 4.2); k++) { const u = at(s + (k + 0.5) * 4.2); put(b, 'roller_door', u[0] - nx * 0.5, u[1] - nz * 0.5, front); }
    }
  };
  face(x0, z0, x0, z1, (o.west ?? []).map((z) => z - z0)); face(x1, z1, x1, z0, (o.east ?? []).map((z) => z1 - z)); face(x0, z1, x1, z1, (o.south ?? []).map((x) => x - x0)); face(x1, z0, x0, z0, (o.north ?? []).map((x) => x1 - x));
  // roof: two slopes, underside, gables, a lit ridge
  const e = 0.7, yE = Y + h, yR = yE + rise, roof = withMat(m, { col: 0x3c4648, col2: 0x5a3626 }), un = withMat(roof, { col: 0x2c3436 }); b.chunkAt(cx, cz);
  b.quad({ x: x0 - e, y: yE - 0.2, z: z1 + e }, { x: x1 + e, y: yE - 0.2, z: z1 + e }, { x: x1 + e, y: yR, z: cz }, { x: x0 - e, y: yR, z: cz }, roof, 0, 0, W / 4, D / 8); b.quad({ x: x1 + e, y: yE - 0.2, z: z0 - e }, { x: x0 - e, y: yE - 0.2, z: z0 - e }, { x: x0 - e, y: yR, z: cz }, { x: x1 + e, y: yR, z: cz }, roof, 0, 0, W / 4, D / 8);
  b.quad({ x: x0, y: yR - 0.15, z: cz }, { x: x1, y: yR - 0.15, z: cz }, { x: x1, y: yE - 0.15, z: z1 }, { x: x0, y: yE - 0.15, z: z1 }, un, 0, 0, W / 4, 3, 0.6, 0.6); b.quad({ x: x0, y: yE - 0.15, z: z0 }, { x: x1, y: yE - 0.15, z: z0 }, { x: x1, y: yR - 0.15, z: cz }, { x: x0, y: yR - 0.15, z: cz }, un, 0, 0, W / 4, 3, 0.6, 0.6);
  for (const [x, s] of [[x0, -1], [x1, 1]] as const) { const a = { x, y: yE, z: s > 0 ? z1 : z0 }, c = { x, y: yE, z: s > 0 ? z0 : z1 }, t = { x, y: yR, z: cz }; b.quad(a, c, t, t, m, 0, 0, D / 4, 1); b.quad(c, a, t, t, inner, 0, 0, D / 4, 1, 0.7, 0.7); }
  b.box(cx, yR - 0.1, cz, W * 0.86, 0.6, 1.5, withMat(RW.dim, { col: tube.col })); b.solid(cx, yE + rise / 2 + 0.6, cz, W / 2, rise / 2, D / 2, 'metal');
  // trusses, columns, lights over the lane, things on the sides
  const n = Math.max(2, Math.round(W / 14)), lane = o.lane ?? cz;
  for (let i = 1; i < n; i++) { const x = x0 + (W * i) / n; b.chunkAt(x, cz); b.det(() => { b.beam(x, yE - 0.3, z0, x, yE - 0.3, z1, 0.3, Look.metalDark); b.beam(x, yE - 0.3, z0 + 1, x, yR - 0.4, cz, 0.2, Look.metalDark); b.beam(x, yE - 0.3, z1 - 1, x, yR - 0.4, cz, 0.2, Look.metalDark); }); for (const s of [-1, 1]) { const z = lane + s * (dw / 2 + 2.6); b.box(x, Y, z, 0.45, h - 0.4, 0.45, Look.metal, { solid: 'wall', skipTop: true }); b.det(() => b.box(x, Y, z, 0.5, 1.2, 0.5, Look.hazard, { skipTop: true })); } }
  for (let i = 0; i < n; i++) {
    const x = x0 + (W * (i + 0.5)) / n, cold = i % 2; b.chunkAt(x, cz); b.box(x, yE - 0.75, lane, 4.4, 0.16, 0.34, cold ? RW.flood : tube, { bottom: true }); b.lamp({ x, y: Y + 5.5, z: lane, color: cold ? FLOODLIGHT : tube.col, intensity: o.light ?? 1.05, radius: 14, halo: 0 });
    if (o.dressing !== false) for (const s of [-1, 1]) { const z = lane + s * (dw / 2 + 6), k = r.int(0, 4); if (Math.abs(z - (s > 0 ? z1 : z0)) < 2.2 || (n > 3 && (i + (s > 0 ? 1 : 0)) % 2)) continue; if (k < 2) for (let j = 0; j < 2; j++) put(b, 'crate', x - 3 + j * 1.5, z + (j % 2) * 0.4, r.range(-0.3, 0.3)); else if (k === 2) { put(b, 'pallet', x, z, 0.2); put(b, 'pallet', x + 2.4, z, -0.1); put(b, 'barrel', x - 2, z); } else if (k === 3) { put(b, 'pipe_stack', x, z, Math.PI / 2); put(b, 'tyre_stack', x + 3, z); } else put(b, 'forklift', x, z, r.range(0, 6)); }
  }
  if (o.name) { const s = Math.min(2, (D * 0.8) / (o.name.length * 0.9)); if (o.west?.length) words(b, o.name, x0 - 0.5, yE - 2.6, cz, Math.PI / 2, s, tube, { thick: 0.12 }); if (o.east?.length) words(b, o.name, x1 + 0.5, yE - 2.6, cz, -Math.PI / 2, s, tube, { thick: 0.12 }); }
}
export function warehouses(b: WorldBuilder, kit: Kit, r: Rng): void {
  const names = ['LOST PROPERTY', 'COLDISH STORAGE', 'MISC AND OTHER'], mats = [RW.teal, RW.white, RW.rust], tubes: TubeId[] = ['green', 'white', 'sodium'];
  SHEDS.forEach((s, i) => shed(b, kit, r, s.x0, s.z - s.hd, s.x1, s.z + s.hd, { m: mats[i], name: names[i], west: [s.z], east: [s.z], tube: tubes[i] }));
  // alleys between the sheds
  for (const [z, k] of [[-134.5, 0], [-82, 1]] as const) for (let i = 0; i < 6; i++) { const x = -672 + i * 15; put(b, ['dumpster', 'crate', 'pallet', 'barrel', 'container_small', 'bin'][(i + k * 2) % 6], x, z + (i % 2 ? 3.4 : -3.4), i % 2 ? 0 : Math.PI); b.chunkAt(x, z); if (i % 2) { b.box(x, Y + 4.4, z - 6.8, 0.8, 0.16, 0.5, Tube.sodium, { bottom: true }); b.lamp({ x, y: Y + 4, z: z - 5, color: Neon.sodium, intensity: 0.9, radius: 11, halo: 1.2 }); } }
  // customs: a small tower of offices where the papers go to die
  kit.tower(rect(-634, -197, -614, -184), { skin: 'office', h: 22, fronts: [], ground: 'plain', roof: 'mast', neon: 'green', col: 0x5a6668, col2: 0x3a6a5c, lit: 0.35 }); words(b, 'CUSTOMS', -624, 24, -183.6, Math.PI, 2.2, Tube.green, { frame: true });
  mast(b, -594, -136); mast(b, -571, -40);
}

// ================================================================== rail yard
export function bollard(b: WorldBuilder, x: number, z: number): void { b.chunkAt(x, z); b.cyl(x, Y, z, 0.42, 0.6, Look.black, { seg: 6, r2: 0.32, cap: false }); b.cyl(x, Y + 0.6, z, 0.54, 0.24, Look.black, { seg: 6, r2: 0.42 }); }
/** An empty flat wagon, long side along X: drawn in place, so it costs no model of its own. */
export function flatWagon(b: WorldBuilder, x: number, z: number, heading: number): void {
  b.chunkAt(x, z); b.at(x, Y, z, heading, () => { b.box(0, 0.95, 0, 12.8, 0.34, 2.6, Look.metalDark, { bottom: true, top: Look.wood }); for (const s of [-1, 1]) b.box(s * 4.4, 0.05, 0, 3, 0.9, 1.9, Look.black, { skipTop: true }); b.det(() => { for (const s of [-1, 1]) for (const q of [-1, 1]) b.box(s * 6.2, 1.2, q * 1.36, 0.12, 1, 0.12, Look.metal); }); });
}
export function railYard(b: WorldBuilder, r: Rng): void {
  const x0 = -848, x1 = -713, rail = mat(0x9aa0a8, { gloss: 0.7, variant: 'road' }), wood = withMat(Look.wood, { col: 0x3a2e26, variant: 'road' });
  for (const z of [16, 28, 40, 66]) {
    for (const s of [-1, 1]) for (let x = x0; x < x1; x += 45) { b.chunkAt(x + 22, z); b.box(x + 22.5, Y, z + s * 0.78, 45, 0.05, 0.13, rail); }
    for (let x = x0 + 1; x < x1; x += 2.6) { b.chunkAt(x, z); b.det(() => b.quad({ x: x - 0.35, y: Y + 0.018, z: z + 1.3 }, { x: x + 0.35, y: Y + 0.018, z: z + 1.3 }, { x: x + 0.35, y: Y + 0.018, z: z - 1.3 }, { x: x - 0.35, y: Y + 0.018, z: z - 1.3 }, wood)); }
    for (const x of [x0 + 1, x1 - 1]) b.at(x, Y, z, 0, () => { b.box(0, 0, 0, 0.7, 1.2, 3, Look.hazard, { solid: 'wall', bevel: 0.08 }); b.box(0, 1.2, 0, 0.3, 0.3, 0.3, Tube.red); b.lamp({ x: 0, y: 1.6, z: 0, color: Neon.red, intensity: 0.3, radius: 5, halo: 1.4 }); });
  }
  // wagons with gaps that make one fast diagonal and two slow ones
  const W: [string, number, number, number?][] = [['tank', -834, 16], ['tank', -819, 16], ['flat', -770, 16, 1], ['hopper', -755, 16], ['flat', -740, 16, 3], ['hopper', -826, 28], ['flat', -786, 28, 5], ['tank', -742, 28], ['tank', -727, 28], ['flat', -834, 40, 2], ['hopper', -802, 40], ['hopper', -787, 40], ['flat', -748, 40, 6], ['hopper', -780, 66], ['flat', -765, 66, 4], ['tank', -735, 66]];
  for (const [t, x, z, k] of W) { const paint = r.pick([0x8a3a24, 0x2c6a68, 0x9a6a24, 0x4a5a6a]); if (t === 'flat') flatWagon(b, x, z, 0); else b.model(`rw_wagon_${t}`, x, Y, z, 0, { tint: paint }); b.at(x, 0, z, 0, () => b.solid(0, Y + 1.7, 0, 6.9, 1.7, 1.45, 'metal')); if (k !== undefined) container(b, x, Y + 1.25, z, 0, k); }
  for (const [t, x, z, h] of [['barrel', -800, 16, 0], ['barrel', -798.6, 16.4, 0], ['crate', -794, 26, 0.3], ['crate', -768, 30, 0.1], ['pallet', -766, 40.5, 0.3], ['generator', -812, 34, 0.5], ['pipe_stack', -806, 60, 1.2], ['pipe_stack', -801, 60.5, 1.3], ['fence_wood', -711.4, 52, Math.PI / 2], ['fence_wood', -711.4, 54.8, Math.PI / 2], ['forklift', -790, 55, 0.8], ['tyre_stack', -760, 56, 0], ['container_small', -725, 50, 0.3], ['container_small', -838, 56, 1.2], ['portable_toilet', -846, 76, Math.PI / 2]] as const) put(b, t, x, z, h);
  mast(b, -812, 48); mast(b, -752, 53); mast(b, -780, 84); for (const x of [-840, -724]) line(b, 'fence_chain', x, 86, x + 6, 86, 3.1, 0);
}

// ================================================================== night market
export function market(b: WorldBuilder, kit: Kit): void {
  const zc = 50, xs = Array.from({ length: 9 }, (_, i) => -678 + i * 13.4), names = ['SOUP', 'MAPS', 'MORE SOUP', 'KEYS', 'ROPE', 'HATS', 'LAMPS', 'SPARE LEGS', 'TEA', 'RADIOS', 'MISC', 'OLD SOUP', 'KNOTS', 'BUTTONS', 'STAMPS', 'LEFT BOOTS', 'BELLS', 'CHOWDER'], hues: TubeId[] = ['amber', 'green', 'cyan', 'red', 'warm', 'sodium', 'magenta'];
  xs.forEach((x, i) => { for (const s of [-1, 1]) { const k = i * 2 + (s > 0 ? 1 : 0); shop(b, kit, x, zc + s * 11.4, s > 0 ? 0 : Math.PI, k, names[k], hues[(k * 3) % hues.length], (k * 7) % 5 < 2); } });
  for (let i = 0; i < 8; i++) { const x = xs[i] + 6.7; kit.cable({ x, y: Y + 6.4, z: zc - 10 }, { x: x + (i % 2 ? 3 : -3), y: Y + 6.4, z: zc + 10 }, 1.3, { lanterns: 7, hues: ['warm', 'warm', 'amber', 'warm', 'sodium'] }); }
  for (const [x, h] of [[-687, Math.PI / 2], [-561.5, -Math.PI / 2]] as const) b.at(x, Y, zc, h, () => { for (const s of [-1, 1]) { b.box(s * 8.6, 0, 0, 0.9, 8.4, 0.9, RW.craneDark, { solid: 'wall', bevel: 0.1 }); b.box(s * 8.6, 8.4, 0, 1.4, 0.4, 1.4, Look.metalDark); } b.box(0, 6.6, 0, 18, 2.3, 0.5, Look.metalDark, { bottom: true }); words(b, 'MIDNIGHT MARKET', 0, 7.05, -0.36, 0, 1.4, Tube.amber, { thick: 0.11 }); b.beam(-8.6, 6.5, -0.3, 8.6, 6.5, -0.3, 0.14, Tube.green); b.lamp({ x: 0, y: 6, z: -3, color: Neon.amber, intensity: 1.1, radius: 16, halo: 0 }); });
  // the street itself: stalls you can take at full speed
  const T = (t: string, x: number, z: number, h = 0) => put(b, t, x, z, h);
  for (const [x, z, h] of [[-664, 46.4, 1.6], [-640, 54, -1.5], [-612, 46.2, 1.5], [-588, 53.8, -1.6]]) T('noodle_stall', x, z, h); for (const [x, z, h] of [[-652, 53.6, -1.6], [-626, 46.6, 1.5], [-600, 54.2, -1.4], [-574, 47, 1.6]]) T('fruit_stall', x, z, h);
  for (let i = 0; i < 9; i++) { const x = -670 + i * 12, z = zc + (i % 2 ? 4.6 : -4.6) + Math.sin(i * 5) * 0.8; T('table_umbrella', x, z, i); T('cafe_chair', x + 1.4, z + 0.6, i); T('cafe_chair', x - 1.2, z - 0.8, i * 2); }
  for (const [t, x, z, h] of [['vending_machine', -659, 41.2, Math.PI], ['kiosk', -570, 55, -1.6], ['neon_sign_post', -684, 41, 1.2], ['neon_sign_post', -564, 59, -1.4], ['bin', -646, 42, 0], ['bin', -606, 58, 0], ['crate', -632, 41.4, 0.3], ['crate', -633.5, 41.6, 0.7]] as const) T(t, x, z, h);
  // behind the stalls: delivery lanes with crates
  for (let i = 0; i < 7; i++) { T('crate', -676 + i * 17, 26 + (i % 3) * 2, i); T('pallet', -668 + i * 17, 74 + (i % 3) * 2, i * 0.4); T(i % 2 ? 'barrel' : 'tyre_stack', -672 + i * 17, 76, 0); }
  mast(b, -622, 22, { k: 0.8, color: 0xffd0a0 }); mast(b, -590, 78, { k: 0.8, color: 0xffd0a0 }); kit.steam.push({ x: -664, y: Y + 2, z: 40 }, { x: -611, y: Y + 2, z: 60 });
}
/** A container turned into a shop: open long side towards -Z of `heading`. */
function shop(b: WorldBuilder, kit: Kit, x: number, z: number, heading: number, k: number, name: string, hue: TubeId, second: boolean): void {
  const L = 6, W = 1.3, H = 2.7, m = boxSide(k), e = boxEnd(k), t = Tube[hue]; b.at(x, Y, z, heading, () => {
    b.wall(-L, W, L, W, 0, H, m, 0, 0.5); b.wall(L, W, L, -W, 0, H, e, 0, 0.5); b.wall(-L, -W, -L, W, 0, H, e, 0, 0.5); b.quad({ x: -L, y: H, z: W }, { x: L, y: H, z: W }, { x: L, y: H, z: -W }, { x: -L, y: H, z: -W }, e, 0, 0, 5, 1); b.solid(0, H / 2, 0, L, H / 2, W, 'metal');
    // lit inside: back wall with a glowing shelf, warm ceiling strip, counter
    b.wall(L - 0.1, W - 0.12, -L + 0.1, W - 0.12, 0, H, mat(0x9a7a58, { layer: 16, m: 3, col2: 0x6a4a34 }), 0, 0.5, 1); b.wall(L - 0.3, W - 0.16, -L + 0.3, W - 0.16, 1.9, 2.5, mat(0xffc98a, { kind: 7, glow: 0.12 })); b.box(0, 2.45, -0.4, L * 1.7, 0.1, 0.25, Tube.warm, { bottom: true });
    b.box(0, 0, -W + 0.1, L * 2 - 0.3, 1.0, 0.7, withMat(Look.wood, { col: 0x6a4a34 }), { aoBase: 0.5 }); b.box(0, 1, -W + 0.05, L * 2 - 0.1, 0.1, 0.95, Look.metal);
    b.det(() => { for (let i = 0; i < 9; i++) { const q = -L + 1 + i * 1.25; b.box(q, 1.1, W - 0.4 - (i % 3) * 0.1, 0.8, 0.3 + ((i * 7) % 4) * 0.12, 0.3, mat([0xc84a2a, 0xd8a03a, 0x3a8a7a, 0x8a5a9a, 0xd8d0b8][(i + k) % 5])); b.box(q, 1.1, -W + 0.1, 0.55, 0.26, 0.4, mat([0xd8a03a, 0xc84a2a, 0x4aa06a][(i + k) % 3])); } });
    kit.awning(L - 0.1, -L + 0.1, 2.75, 1.9 + W, LIVERY[(k + 3) % LIVERY.length][0]);
    const y = H + 0.45, s = Math.min(1.05, 9.4 / (name.length * 0.9)); b.box(0, y - 0.25, -W + 0.1, Math.min(11, name.length * s * 0.95 + 1), s + 0.5, 0.2, Look.metalDark, { bottom: true }); words(b, name, 0, y, -W - 0.05, 0, s, t, { thick: 0.09 });
    b.lamp({ x: 0, y: 2.5, z: -2.6, color: 0xffc27a, intensity: 0.85, radius: 9.5, halo: 0 }); b.lamp({ x: 0, y: y + 0.4, z: -2, color: t.col, intensity: 0.35, radius: 8, halo: 0 });
    if (second) { b.at((k % 2 ? 1 : -1) * 1.6, H + 1.75, 0.3, 0.12 * ((k % 3) - 1), () => { boxFaces(b, k + 2, { bottom: true, doors: false, ao: 0.9 }); b.det(() => { for (const w of [-3.4, 0, 3.4]) { b.wall(w + 0.7, -1.25, w - 0.7, -1.25, 0.9, 2, mat(0xffc98a, { kind: 7, glow: 0.2 })); b.box(w, 0.75, -1.28, 1.7, 0.12, 0.2, Look.metalDark); } }); }); for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) b.beam(sx * 5.2, H, sz * 1, sx * 5.2, H + 1.8, sz * 1, 0.18, Look.metalDark); }
  });
}

// ================================================================== ships
const HULL = mat(0x4a6068, { layer: 11, m: 6, col2: 0x6a3a26, gloss: 0.3 }), BOOT = mat(0x6e2a20, { layer: 11, m: 6, col2: 0x3a2420, gloss: 0.4 }), DECKM = mat(0x5a3a30, { layer: 11, m: 6, col2: 0x3a3c3a, gloss: 0.2 });
/** Outline of a ship lying along X, bow towards +X: straight sides, a pointed bow, a cut stern. */
export const shipLine = (x0: number, x1: number, z0: number, z1: number, bow: number): P2[] => { const c = (z0 + z1) / 2, w = (z1 - z0) / 2; return [[x0, z1 - 2], [x0 + 3, z1], [x1 - bow, z1], [x1 - bow * 0.45, c + w * 0.62], [x1, c + 0.5], [x1, c - 0.5], [x1 - bow * 0.45, c - w * 0.62], [x1 - bow, z0], [x0 + 3, z0], [x0, z0 + 2]]; };
/** Accommodation block with a wheelhouse, funnel, mast and lights. Local frame: forward = +X. */
function bridgeHouse(b: WorldBuilder, x: number, y: number, z: number, w: number, d: number, floors: number, heading = 0): void {
  b.at(x, y, z, heading, () => {
    const f = floors * 2.9; b.box(0, 0, 0, w, f, d, Skin.flats(0xb4b8b0, 0x4a5a5c, 0.5, 40), { aoBase: 0.7 }); for (let i = 1; i <= floors; i++) b.box(0, i * 2.9 - 0.15, 0, w + 1.4, 0.18, d + 1.4, Look.metal, { bottom: true });
    b.box(w * 0.12, f, 0, w * 0.6, 2.8, d + 3, mat(0xb8bcb4, { gloss: 0.3 }), { bevel: 0.15 }); b.wall(w * 0.42 + 0.03, d / 2 + 1.3, w * 0.42 + 0.03, -d / 2 - 1.3, f + 1.1, f + 2.3, mat(0xbfe8d8, { kind: 7, glow: 0.18 }));
    b.box(-w * 0.32, f, 0, 3.4, 6, 4.4, mat(0xa84a20, { gloss: 0.3 }), { bevel: 0.5 }); b.box(-w * 0.32, f + 4.2, 0, 3.6, 1.2, 4.6, mat(0xe0d8c0)); b.beam(w * 0.1, f + 2.8, 0, w * 0.1, f + 11, 0, 0.35, Look.metal); b.det(() => { b.beam(w * 0.1, f + 7, -2.6, w * 0.1, f + 7, 2.6, 0.18, Look.metal); b.beam(w * 0.1 - 1, f + 8.6, 0, w * 0.1 + 1.4, f + 8.6, 0, 0.3, Look.metal); });
    b.lamp({ x: w * 0.1, y: f + 11.4, z: 0, color: Neon.red, intensity: 0.05, radius: 1, halo: 6, mode: 'blink', phase: 0.3 });
    for (const s of [-1, 1]) { b.box(w * 0.1, f + 1.2, s * (d / 2 + 1.8), 0.6, 0.5, 0.4, s > 0 ? RW.green : Tube.red); b.lamp({ x: w * 0.1, y: f + 1.4, z: s * (d / 2 + 2), color: s > 0 ? Neon.green : Neon.red, intensity: 0.3, radius: 8, halo: 3 }); b.lamp({ x: w * 0.6, y: 5, z: s * d * 0.3, color: 0xffd8a0, intensity: 0.9, radius: 16, halo: 1.8 }); }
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
    for (const x of [d0, d1]) b.box(x, dk, zs, 0.7, dh, 1.1, Look.hazard); b.box((d0 + d1) / 2, dk + dh - 0.1, zs, d1 - d0 + 0.6, 0.6, 1.1, Look.hazard, { bottom: true });
    const l = sg > 0 ? d0 : d1, q = sg > 0 ? d1 : d0, yo = dk + dh + 3.4, yi = dk + dh + 0.6, zo = z + sg * 6.2, zn = z + sg * 0.1; b.quad({ x: l, y: yo, z: zo }, { x: q, y: yo, z: zo }, { x: q, y: yi, z: zn }, { x: l, y: yi, z: zn }, HULL, 0, 0, 3, 1); b.quad({ x: q, y: yo - 0.1, z: zo }, { x: l, y: yo - 0.1, z: zo }, { x: l, y: yi - 0.1, z: zn }, { x: q, y: yi - 0.1, z: zn }, HULL, 0, 0, 3, 1, 0.6, 0.6);
    for (const x of [d0 + 1, d1 - 1]) b.beam(x, top, z, x, yo, z + sg * 6, 0.14, Look.metal); b.beam(d0 + 1, dk + dh + 0.25, z + sg * 0.35, d1 - 1, dk + dh + 0.25, z + sg * 0.35, 0.18, Tube.green); b.lamp({ x: (d0 + d1) / 2, y: dk + dh - 0.4, z: z + sg * 3, color: Neon.green, intensity: 1.2, radius: 15, halo: 0 });
    words(b, 'ROUGHLY SEAWORTHY', d1 + 25, 7.6, z + sg * 0.1, sg > 0 ? Math.PI : 0, 1.7, mat(0xd8d4c4), { thick: 0.22 });
  });
  // hold: tread-plate floor, bulkheads, deck beams, the hatch open to the sky
  const hx = (S.hold0 + S.hold1) / 2, hw = (S.hold1 - S.hold0) / 2, tread = mat(0x5c6062, { layer: 27, m: 4, col2: 0x5a3626, gloss: 0.45, variant: 'road' });
  for (let z = S.z0; z < S.z1; z += 2) b.quad({ x: S.hold0, y: dk, z: z + 2 }, { x: S.hold1, y: dk, z: z + 2 }, { x: S.hold1, y: dk, z }, { x: S.hold0, y: dk, z }, tread, 0, 0.02, hw / 2, 0.48); b.solid(hx, dk - 1, zc, hw + 2, 1, 13, 'metal');
  for (const [z1, z0, y0] of [[S.z1, CABIN.door1, dk], [CABIN.door0, S.z0, dk], [CABIN.door1, CABIN.door0, dk + 4.4]]) b.wall(S.hold0, z1, S.hold0, z0, y0, top, RW.rust, 0, 0.5, 0.9); b.wall(S.hold1, S.z0, S.hold1, S.z1, dk, top, RW.rust, 0, 0.5, 0.9); b.solid(S.hold1 + 0.4, 7, zc, 0.4, 5, 13, 'wall'); for (const [z1, z0, y0] of [[S.z1, CABIN.door1, 2], [CABIN.door0, S.z0, 2], [CABIN.door1, CABIN.door0, dk + 4.4]]) b.solid(S.hold0 - 0.4, (y0 + 12) / 2, (z0 + z1) / 2, 0.4, (12 - y0) / 2, (z1 - z0) / 2, 'wall'); /* the captain keeps something behind it: secrets.ts */ b.wall(S.hold1 - 0.1, S.z0 + 5, S.hold1 - 0.1, S.z1 - 5, dk + 2, dk + 3.6, Look.hazard);
  for (let x = S.hold0 + 6.5, i = 0; x < S.hold1; x += 13, i++) { b.box(x, top - 1.2, zc, 0.6, 1, S.z1 - S.z0 - 1, Look.metalDark, { bottom: true }); for (const s of [-1, 1]) { if (x < d0 - 1 || x > d1 + 1) b.box(x, dk, zc + s * 12, 0.5, top - dk, 0.7, RW.craneDark); b.box(x, top - 1.5, zc + s * 7, 3.6, 0.2, 0.4, s > 0 ? RW.flood : Tube.sodium, { bottom: true }); } b.lamp({ x, y: 7, z: zc, color: i % 2 ? FLOODLIGHT : Neon.sodium, intensity: 1.25, radius: 15, halo: 0 }); }
  // deck, hatch coaming, derricks, house, a few boxes on the bow
  const hatch = rect(S.hold0 + 6, zc - 8.5, S.hold1 - 6, zc + 8.5), dl = inset(hull, 0.3); b.flat(dl, top - 0.02, DECKM, { holes: [hatch] }); b.flat(dl, top - 0.35, DECKM, { holes: [hatch], down: true, ao: 0.4 }); b.extrude(hatch, top - 0.1, top + 1.1, RW.craneDark, { top: null }); b.extrude([...hatch].reverse(), top - 0.1, top + 1.1, RW.craneDark, { top: null });
  for (const x of [S.hold0 + 2, S.hold1 - 1]) { const t = x < hx ? 20 : -20; b.cyl(x, top, zc, 0.9, 17, RW.crane, { seg: 8, r2: 0.5 }); for (const s of [-1, 1]) { b.beam(x, top + 3, zc + s, x + t, top + 13, zc + s * 4, 0.5, RW.crane); b.det(() => b.beam(x, top + 16.6, zc, x + t, top + 13, zc + s * 4, 0.09, Look.black)); } b.lamp({ x, y: top + 17.6, z: zc, color: Neon.red, intensity: 0.05, radius: 1, halo: 5, mode: 'blink', phase: x < hx ? 0.1 : 0.6 }); }
  for (const x of [-762, -738, -720, -680, -662]) for (const sg of [-1, 1]) b.lamp({ x, y: 4, z: zc + sg * 15.5, color: x % 4 ? FLOODLIGHT : Neon.sodium, intensity: 1.5, radius: 13, halo: 0 }); // wash on the plating
  bridgeHouse(b, S.x0 + 12, top, zc, 15, 20, 4); b.solidPoly(hull, SEA, dk - 2.1, 'metal'); for (const [x0, z0, x1, z1, y0, y1] of [[S.x0, S.z0, S.hold0 - 0.8, S.z1, 0, dk], [S.x0, S.z0, S.hold0 - 0.8, S.z1, CABIN.top, 26], [S.x0, S.z0, CABIN.x0, S.z1, dk, CABIN.top], [CABIN.x0, S.z0, S.hold0 - 0.8, CABIN.z0, dk, CABIN.top], [CABIN.x0, CABIN.z1, S.hold0 - 0.8, S.z1, dk, CABIN.top]]) b.solidPoly(rect(x0, z0, x1, z1), y0, y1, 'metal'); captainsGarage(b, kit); b.solidPoly(rect(S.hold1 + 0.8, S.z0, xb, S.z1), 0, top, 'metal'); b.solidPoly([[xb, S.z1], [S.x1, zc + 0.5], [S.x1, zc - 0.5], [xb, S.z0]], 0, top + 1.6, 'metal');
  for (let i = 0; i < 5; i++) container(b, xb - 11 + (i % 2) * 0.3, top + Math.floor(i / 3) * 2.6, zc - 5 + (i % 3) * 4.6, 0, i + 2, { solid: false });
  // gangways: broad steel ramps from both quays
  for (const s of [-1, 1]) { // -1 = north side
    const zq = s < 0 ? 155 : 245, zs = s < 0 ? S.z0 : S.z1, zm = (zq + zs) / 2, L = Math.abs(zs - zq), x0 = d0 + 1, x1 = d1 - 1, up = dk - Y - 0.02, m = withMat(tread, { col: 0x747c80 }), A = { x: x0, y: Y + 0.03, z: zq }, B = { x: x1, y: Y + 0.03, z: zq }, C = { x: x1, y: dk, z: zs }, D = { x: x0, y: dk, z: zs }; b.chunkAt(SX, zm);
    s < 0 ? b.quad(B, A, D, C, m, 0, 0.02, 4, 0.48) : b.quad(A, B, C, D, m, 0, 0.02, 4, 0.48); b.hull([A, B, C, D].flatMap((p) => [p, { x: p.x, y: p.y - (p.y > 2 ? 0.8 : 0.5), z: p.z }]), 'metal');
    for (const x of [x0, x1]) { b.beam(x, Y + 0.4, zq, x, dk + 0.4, zs, 0.45, Look.hazard, 0.7); b.at(x, (Y + dk) / 2, zm, s < 0 ? Math.PI : 0, () => b.solid(0, 0.5, 0, 0.22, 0.5, L / 2, 'wall'), Math.atan2(up, L)); }
    b.ground(rect(x0, Math.min(zq, zs), x1, Math.max(zq, zs)), (_x, z) => Y + (up * Math.abs(z - zq)) / L, true); b.det(() => { for (let k = 2; k < L; k += 3.2) { const y = Y + 0.05 + (up * k) / L, z = zq - s * k; b.quad({ x: x0 + 1, y, z: z + 0.1 }, { x: x1 - 1, y, z: z + 0.1 }, { x: x1 - 1, y, z: z - 0.1 }, { x: x0 + 1, y, z: z - 0.1 }, withMat(Look.metalDark, { variant: 'road' })); } });
    for (const x of [-760, -735, -660]) { b.beam(x, 0, zc + s * 13, x + 4, Y + 0.6, zc + s * 32.6, 0.16, mat(0x9a8a6a)); bollard(b, x + 4, zc + s * 33); }
  }
  b.ground(rect(S.hold0, S.z0, S.hold1, S.z1), dk, true); b.ground(rect(CABIN.x0, CABIN.z0, S.hold0, CABIN.z1), dk, true);
  for (const [t, x, z, h] of [['crate', -706, 196, 0.2], ['crate', -704.6, 196.2, 0.5], ['crate', -705.4, 197.6, 0.1], ['pallet', -694, 204, 0.3], ['pallet', -696, 206, 0.1], ['barrel', -714, 192, 0], ['barrel', -715.3, 192.4, 0], ['forklift', -686, 194, 2], ['container_small', -722, 206, 0.2], ['container_small', -680, 208, -0.3], ['crate', -730, 196, 0.4], ['crate', -731.4, 196.4, 0], ['generator', -738, 204, 0.6], ['tyre_stack', -676, 193, 0], ['tyre_stack', -675, 194, 0], ['pipe_stack', -724, 193, 1.57]] as const) put(b, t, x, z, h, { y: dk });
}
/** The big one at Long Quay. Nobody has unloaded her since Tuesday. */
export function boxShip(b: WorldBuilder, kit: Kit): void {
  const x0 = -950, x1 = -907, z0 = -200, z1 = 70, c = (x0 + x1) / 2, F: P2[] = [[x0, z1 - 4], [x0 + 5, z1], [x1 - 5, z1], [x1, z1 - 4], [x1, z0 + 44], [c + 8, z0 + 14], [c + 0.7, z0], [c - 0.7, z0], [c - 8, z0 + 14], [x0, z0 + 44]], top = 10.5, rows = 15, w = rows * 1.25;
  b.chunkAt(c, -60); b.extrude(F, SEA - 1.5, SEA + 1.8, withMat(BOOT, { col: 0x7a2c1e }), { top: null, aoBase: 0.6 }); b.extrude(F, SEA + 1.8, top, withMat(HULL, { col: 0x2e5c66 }), { top: DECKM }); b.solidPoly(F, SEA - 2, top, 'metal'); words(b, 'PROBABLY FINE', x1 + 0.15, 4.6, -30, -Math.PI / 2, 4, mat(0xd8d4c4), { thick: 0.5 });
  for (let bay = 0; bay < 13; bay++) { // deck cargo: every bay its own height
    const z = z0 + 54 + bay * 13.4; if (bay === 9) continue; const max = 3 + ((bay * 5) % 4), open = bay === 0 || bay === 8 || bay === 10 || bay === 12; b.chunkAt(c, z);
    for (let k = 0; k < max; k++) { const y = top + 1 + k * 2.6, y1 = y + 2.55; for (const s of [-1, 1]) { const X = c + s * w; s > 0 ? b.wall(X, z + 6, X, z - 6, y, y1, boxSide(bay * 3 + k * 5 + 1)) : b.wall(X, z - 6, X, z + 6, y, y1, boxSide(bay * 7 + k * 3)); if (k < max - 2 && !open) continue; for (let q = 0; q < rows; q++) { const a = c - w + q * 2.5, m = boxEnd(bay + k * 3 + q * 5 + (s > 0 ? 2 : 0)); s > 0 ? b.wall(a, z + 6, a + 2.44, z + 6, y, y1, m) : b.wall(a + 2.44, z - 6, a, z - 6, y, y1, m); } } }
    const t = top + 1 + max * 2.6; b.quad({ x: c - w, y: t, z: z + 6 }, { x: c + w, y: t, z: z + 6 }, { x: c + w, y: t, z: z - 6 }, { x: c - w, y: t, z: z - 6 }, boxEnd(bay), 0, 0, 15, 5); b.lamp({ x: x1 + 1, y: top + 1, z: z + 6.7, color: bay % 3 ? 0xffd8a0 : FLOODLIGHT, intensity: 0.7, radius: 13, halo: 2 });
  }
  for (let z = -150; z < 66; z += 24) b.lamp({ x: x1 + 2, y: 3, z, color: Math.round(z) % 48 ? Neon.sodium : FLOODLIGHT, intensity: 1.5, radius: 15, halo: 0 });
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
  for (const x of [-9, 5]) b.lamp({ x: STS.x + x, y: 30, z, color: FLOODLIGHT, intensity: 1.7, radius: 30, halo: 3.4 }); for (const s of [-1, 1]) b.lamp({ x: STS.x + s * 17, y: 5, z, color: Neon.sodium, intensity: 1.5, radius: 16, halo: 1.6 });
  for (const [x, y] of [[-78, 34], [-16, 48.5], [33, 34]]) b.lamp({ x: STS.x + x, y, z, color: Neon.red, intensity: 0.05, radius: 1, halo: 6.5, mode: 'blink', phase: Math.abs(z * 0.013 + x * 0.003) % 1 });
}
