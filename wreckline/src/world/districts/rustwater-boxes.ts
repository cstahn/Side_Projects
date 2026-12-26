/**
 * RUSTWATER's containers: every box in the port is drawn here. Paints of made-up shipping lines, faded, chalky and dirty at the foot; twelve metre
 * boxes and pairs of six metre ones; real door ends with lock rods. Lettering comes from the texture (SLOWBOAT) or from a few triangles up close.
 */
import { mat, withMat, type Mat, type WorldBuilder } from '../builder';
import { quad2 } from './rustwater-kit';
import { PAINTED, wide, words } from './rustwater-text';

export const BOX = { l: 12, w: 2.44, h: 2.6 } as const;
type Mark = 'slow' | 'plain' | 'stripes' | 'band' | string;
interface Line { n: number; paint: number; ink: number; mark: Mark }
/** Who owns them: share out of 97, paint, lettering, what is written on them. */
const LINES: readonly Line[] = [
  { n: 20, paint: 0x81402f, ink: 0xc9c5ba, mark: 'plain' }, { n: 13, paint: 0x2c5168, ink: 0xd6d4ca, mark: 'slow' }, { n: 11, paint: 0x27394f, ink: 0xd2d3cf, mark: 'OVERDUE' }, { n: 9, paint: 0x858b8e, ink: 0x2c3f52, mark: 'band' }, { n: 8, paint: 0x6c2c27, ink: 0xd0c8b8, mark: 'slow' },
  { n: 8, paint: 0x375b4c, ink: 0xd0d0c4, mark: 'MAYBE' }, { n: 7, paint: 0xa35a2c, ink: 0xe0d8c8, mark: 'stripes' }, { n: 7, paint: 0xb9bcb8, ink: 0x2b4660, mark: 'COLDISH' }, { n: 7, paint: 0x5f4536, ink: 0xc4bcac, mark: 'plain' }, { n: 7, paint: 0x3f6466, ink: 0xd4d4ca, mark: 'LATER' },
];
const OWNER: Line[] = LINES.flatMap((l) => Array<Line>(l.n).fill(l));
const frac = (v: number): number => v - Math.floor(v), pick = (id: number, k: number): number => frac(Math.abs(Math.sin(id * 12.9898 + k * 78.233)) * 43758.5453);
export const ownerOf = (id: number): Line => OWNER[Math.floor(pick(id, 1) * 97) % 97];
export const mixHex = (a: number, b: number, t: number): number => { let o = 0; for (const s of [16, 8, 0]) { const x = (a >> s) & 255, y = (b >> s) & 255; o |= Math.round(x + (y - x) * t) << s; } return o; };
const shine = (c: number, k: number): number => { let o = 0; for (const s of [16, 8, 0]) o |= Math.min(255, Math.round(((c >> s) & 255) * k)) << s; return o; };
/** Sun and salt: every box of a line has faded in its own way. */
const paintOf = (id: number): number => shine(mixHex(ownerOf(id).paint, 0x9b9992, pick(id, 2) * 0.24), 0.8 + pick(id, 3) * 0.24);
const DIRT = 0x4a4038, INK2 = (id: number): number => mixHex(ownerOf(id).ink, paintOf(id), 0.1 + pick(id, 5) * 0.25);

/** Long side: ribbed, lettered. blank = the same steel without the lettering of the texture. */
export const boxSide = (id: number, blank = ownerOf(id).mark !== 'slow'): Mat => { const c = paintOf(id); return mat(c, { layer: 12, us: 6.1, vs: 2.6, col2: blank ? mixHex(c, 0xb0aca4, 0.06) : INK2(id), gloss: 0.3 }); };
/** Short side without doors, roof, floor: ribs and rust. */
export const boxEnd = (id: number): Mat => mat(paintOf(id), { layer: 11, us: 2.44, vs: 2.6, col2: 0x5e3a28, gloss: 0.26 });
const DOOR = (id: number): Mat => mat(paintOf(id), { layer: 35, us: 4, vs: 3.44, col2: shine(paintOf(id), 0.35), gloss: 0.32 }), ROOF = (id: number): Mat => mat(mixHex(paintOf(id), 0x6b6459, 0.45), { layer: 11, us: 2.44, vs: 2.6, col2: 0x5a4030, gloss: 0.15 });
const ROD = (id: number): Mat => mat(mixHex(paintOf(id), 0x8d8f8c, 0.45), { gloss: 0.4 }), GAP = mat(0x121212);
const low = (m: Mat): Mat => withMat(m, { col: mixHex(m.col, DIRT, 0.42), col2: mixHex(m.col2, DIRT, 0.42), gloss: m.gloss * 0.6 });

/**
 * One long side, base at y, from a (left as you stand before it) to c (right). foot = it stands on the ground: dirty and dark at the bottom.
 * near = may be read from a road: gets names, two short boxes for one long; fine = and code plates and painted marks, up close (as near, if not given).
 */
export function boxWall(b: WorldBuilder, ax: number, az: number, cx: number, cz: number, y: number, id: number, o: { foot?: boolean; near?: boolean; fine?: boolean; h?: number; ao?: number } = {}): void {
  const L = Math.hypot(cx - ax, cz - az), h = (o.h ?? BOX.h) + (o.foot ? 0 : 0.02), own = ownerOf(id), slow = own.mark === 'slow', dx = (cx - ax) / L, dz = (cz - az) / L, P = (q: number, up: number) => ({ x: ax + dx * q, y: y + up, z: az + dz * q });
  if (!o.foot) y -= 0.02; // a hair into the box below, or a dotted line of sky runs along the joint
  const strip = (q0: number, q1: number, m: Mat, u0: number): void => { const a0 = o.ao ?? (o.foot ? 0.42 : 0.5), u1 = u0 + (q1 - q0) / m.us; if (o.foot) quad2(b, P(q0, 0), P(q1, 0), P(q1, h), P(q0, h), low(m), m, u0, 0, u1, 1, a0, 1); else b.quad(P(q0, 0), P(q1, 0), P(q1, h), P(q0, h), m, u0, 0, u1, 1, a0, 1); };
  const pair = L > 9 && o.near && pick(id, 7) < 0.22, half = L / 2; // two short boxes, end to end, each with its own paint
  if (pair) { const e = id + 41; strip(0, half, boxSide(id), 0); strip(half, L, boxSide(e), 0); }
  else if (slow && L > 9 && o.near) { const first = pick(id, 8) < 0.5; strip(0, 6.1, boxSide(id, !first), 0); strip(6.1, L, boxSide(id, first), 0); } else strip(0, L, boxSide(id, !slow || L > 9), 0);
  if (!(o.fine ?? o.near)) return;
  const heading = Math.atan2(dz, -dx), n = 0.02, X = (q: number) => half - q; // looks along the outward normal; local +X = viewer's left
  b.det(() => b.at(ax + dx * half, y, az + dz * half, heading, () => {
    const code = (q: number, who: number): void => { const m = mat(0xffffff, { layer: 12, m: 1, col2: INK2(who), gloss: 0.25 }), w = 1.5; b.quad({ x: X(q), y: h * 0.8, z: -n }, { x: X(q + w), y: h * 0.8, z: -n }, { x: X(q + w), y: h * 0.96, z: -n }, { x: X(q), y: h * 0.96, z: -n }, withMat(m, { col: paintOf(who) }), 0.70, 0.745, 0.955, 0.895); };
    if (pair) b.wall(0.04, -0.012, -0.04, -0.012, 0, h, GAP); if (!slow) code(pair ? half - 1.9 : L - 1.9, id); if (pair && ownerOf(id + 41).mark !== 'slow') code(L - 1.9, id + 41); if (slow || pair) return;
    const ink = mat(INK2(id), { gloss: 0.22 }), bar = (q0: number, q1: number, y0: number, y1: number, tilt = 0): void => b.quad({ x: X(q0), y: y0, z: -n }, { x: X(q1), y: y0, z: -n }, { x: X(q1 + tilt), y: y1, z: -n }, { x: X(q0 + tilt), y: y1, z: -n }, ink);
    if (own.mark === 'stripes') { for (const q of [1.2, 2.3, 3.4]) bar(q, q + 0.62, 0.55, 2.0, 0.8); } else if (own.mark === 'band') { bar(0.25, L - 0.25, 1.0, 1.36); bar(0.25, L - 0.25, 1.46, 1.54); } else if (own.mark !== 'plain' && pick(id, 9) < 0.22) words(b, own.mark, X(0.9 + wide(own.mark, 1.25, 1.3) / 2), 0.68, -n, 0, 1.25, ink, { stretch: 1.3 });
  }));
}
/** One short side. door = with leaves and lock rods, which are only drawn up close. */
export function boxShort(b: WorldBuilder, ax: number, az: number, cx: number, cz: number, y: number, id: number, o: { foot?: boolean; near?: boolean; door?: boolean; h?: number; ao?: number } = {}): void {
  const L = Math.hypot(cx - ax, cz - az), h = (o.h ?? BOX.h) + (o.foot ? 0 : 0.02), dx = (cx - ax) / L, dz = (cz - az) / L, leaf = !!o.door && !!o.near, m = leaf ? DOOR(id) : boxEnd(id), a0 = o.ao ?? (o.foot ? 0.42 : 0.5), u = leaf ? 0.5 : 1;
  if (!o.foot) y -= 0.02; const A = { x: ax, y, z: az }, C = { x: cx, y, z: cz }, D = { x: cx, y: y + h, z: cz }, E = { x: ax, y: y + h, z: az }; if (o.foot) quad2(b, A, C, D, E, low(m), m, 0, 0, u, leaf ? 0.75 : 1, a0, 1); else b.quad(A, C, D, E, m, 0, 0, u, leaf ? 0.75 : 1, a0, 1);
  if (leaf) b.det(() => b.at(ax + (dx * L) / 2, y, az + (dz * L) / 2, Math.atan2(dz, -dx), () => rods(b, id, h)));
}
/** Four lock rods, their handles and the sill, in front of a door that looks along -Z. */
export function rods(b: WorldBuilder, id: number, h: number): void {
  const rod = ROD(id); for (const x of [-0.93, -0.36, 0.36, 0.93]) b.wall(x + 0.03, -0.07, x - 0.03, -0.07, 0.1, h - 0.08, rod); for (const s of [-1, 1]) b.wall(s * 0.64 + 0.3, -0.085, s * 0.64 - 0.3, -0.085, 1.0 + s * 0.05, 1.07 + s * 0.05, rod);
  b.wall(0.02, -0.02, -0.02, -0.02, 0.1, h - 0.1, GAP);
}
/** The roof of a box, dusty. */
export function boxTop(b: WorldBuilder, x0: number, x1: number, z0: number, z1: number, y: number, id: number): void { const m = ROOF(id); b.quad({ x: x0, y, z: z1 }, { x: x1, y, z: z1 }, { x: x1, y, z: z0 }, { x: x0, y, z: z0 }, m, 0, 0, Math.max(1, Math.round((x1 - x0) / 2.44)), 1); }
/** The six faces of one container in the current frame: long side along X, base at y = 0. */
export function boxFaces(b: WorldBuilder, id: number, o: { ao?: number; bottom?: boolean; doors?: boolean; l?: number; foot?: boolean; near?: boolean } = {}): void {
  const L = (o.l ?? BOX.l) / 2, W = BOX.w / 2, h = BOX.h - 0.04, q = { foot: o.foot, near: o.near ?? o.doors !== false, h, ao: o.ao };
  boxWall(b, -L, W, L, W, 0, id, q); boxWall(b, L, -W, -L, -W, 0, id, q); boxShort(b, L, W, L, -W, 0, id, { ...q, door: o.doors !== false }); boxShort(b, -L, -W, -L, W, 0, id, q); boxTop(b, -L, L, -W, W, h, id);
  if (o.bottom) b.quad({ x: -L, y: 0, z: -W }, { x: L, y: 0, z: -W }, { x: L, y: 0, z: W }, { x: -L, y: 0, z: W }, ROOF(id), 0, 0, L, 1, 0.45, 0.45);
}
export { PAINTED };
