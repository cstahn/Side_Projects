/**
 * RUSTWATER's small tools: things that make a surface look used. Colour runs from one corner of a shape to the next, so a stain fades into the floor
 * without an edge and a wall gets darker towards its foot, for the price of the triangles that are there anyway.
 */
import type { V3 } from '../../core/types';
import { glow, mat, withMat, type Mat, type P2, type WorldBuilder } from '../builder';
import { Look } from './looks';

/** b.quad() with one look for the lower edge and another for the upper one. Same layer and kind, or it tears. */
export function quad2(b: WorldBuilder, a: V3, c: V3, d: V3, e: V3, lo: Mat, hi: Mat, u0 = 0, v0 = 0, u1 = 1, v1 = 1, aoLow = 1, aoHigh = 1): void {
  const s = b['sink'](lo.variant), ux = d.x - a.x, uy = d.y - a.y, uz = d.z - a.z, vx = e.x - c.x, vy = e.y - c.y, vz = e.z - c.z; let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
  const i = b.vert(s, a.x, a.y, a.z, nx, ny, nz, u0, v0, lo, aoLow); b.vert(s, c.x, c.y, c.z, nx, ny, nz, u1, v0, lo, aoLow); b.vert(s, d.x, d.y, d.z, nx, ny, nz, u1, v1, hi, aoHigh); b.vert(s, e.x, e.y, e.z, nx, ny, nz, u0, v1, hi, aoHigh); b.tri(s, i, i + 1, i + 2); b.tri(s, i, i + 2, i + 3);
}
const mix = (a: number, b: number, t: number): number => { let o = 0; for (const s of [16, 8, 0]) { const x = (a >> s) & 255, y = (b >> s) & 255; o |= Math.round(x + (y - x) * t) << s; } return o; };
/** The same surface, k of the way to another colour. */
export const toward = (m: Mat, c: number, k: number, gloss = m.gloss): Mat => withMat(m, { col: mix(m.col, c, k), col2: mix(m.col2, c, k * 0.7), gloss });

/**
 * A soft patch on the ground: `m` is the floor it lies on (its rim is invisible), `c` the colour in the middle. rx along X, rz along Z of `heading`.
 * core = how much of it is evenly dark (0..0.9). gloss = how wet or oily the middle is.
 */
export function stain(b: WorldBuilder, x: number, z: number, rx: number, rz: number, heading: number, m: Mat, c: number, k: number, o: { core?: number; seed?: number; y: number; n?: number; gloss?: number }): void {
  b.chunkAt(x, z); const s = b['sink'](m.variant), n = o.n ?? 6, dark = toward(m, c, k, o.gloss ?? m.gloss), co = Math.cos(heading), si = Math.sin(heading), sd = o.seed ?? x * 0.7 + z * 1.3, core = o.core ?? 0;
  const at = (i: number, q: number, mt: Mat): number => { const a = (-i / n) * Math.PI * 2, r = q * (0.8 + 0.2 * Math.sin(a * 2 + sd) + 0.14 * Math.sin(a * 3 + sd * 2.1)), lx = Math.cos(a) * rx * r, lz = Math.sin(a) * rz * r, X = x + lx * co + lz * si, Z = z - lx * si + lz * co; return b.vert(s, X, o.y, Z, 0, 1, 0, X / m.us, Z / m.vs, mt, 1); };
  b.det(() => { const mid = b.vert(s, x, o.y, z, 0, 1, 0, x / m.us, z / m.vs, dark, 1); let inner = 0; if (core > 0) { inner = s.n; for (let i = 0; i < n; i++) at(i, core, dark); for (let i = 0; i < n; i++) b.tri(s, mid, inner + i, inner + ((i + 1) % n)); } const outer = s.n; for (let i = 0; i < n; i++) at(i, 1, m); for (let i = 0; i < n; i++) { const j = (i + 1) % n; if (core > 0) { b.tri(s, inner + i, outer + i, outer + j); b.tri(s, inner + i, outer + j, inner + j); } else b.tri(s, mid, outer + i, outer + j); } });
}
/** The rubber two tyres left behind: a pair of dark bands along points, soft at both ends and both sides. */
export function skid(b: WorldBuilder, pts: readonly P2[], m: Mat, y: number, o: { gauge?: number; w?: number; k?: number } = {}): void {
  const g = o.gauge ?? 1.7, w = o.w ?? 0.34, k = o.k ?? 0.55, dark = toward(m, 0x17171a, k), n = pts.length; b.chunkAt(pts[n >> 1][0], pts[n >> 1][1]); const s = b['sink'](m.variant);
  b.det(() => { for (const e of [-1, 1]) { let last = -1; for (let i = 0; i < n; i++) { const p = pts[Math.max(0, i - 1)], q = pts[Math.min(n - 1, i + 1)], l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, nx = -(q[1] - p[1]) / l, nz = (q[0] - p[0]) / l, mid = i === 0 || i === n - 1 ? m : dark, v = (off: number, mt: Mat): number => { const X = pts[i][0] + nx * (e * g / 2 + off), Z = pts[i][1] + nz * (e * g / 2 + off); return b.vert(s, X, y, Z, 0, 1, 0, X / m.us, Z / m.vs, mt, 1); }; const j = v(-w, m); v(0, mid); v(w, m); if (last >= 0) for (const c of [0, 1]) { b.tri(s, last + c, last + c + 1, j + c + 1); b.tri(s, last + c, j + c + 1, j + c); } last = j; } } });
}

/** Wall that is dirty at the foot: from a to c as in b.wall(), the lowest `foot` metres run into a darker, browner version. */
export function dirtyWall(b: WorldBuilder, ax: number, az: number, cx: number, cz: number, y0: number, y1: number, m: Mat, o: { u?: number; foot?: number; k?: number; dirt?: number; vZero?: number } = {}): void {
  const f = Math.min(o.foot ?? 1.4, y1 - y0), L = Math.hypot(cx - ax, cz - az), u0 = (o.u ?? 0) / m.us, u1 = ((o.u ?? 0) + L) / m.us, vz = o.vZero ?? y0, ym = y0 + f, V = (y: number) => (y - vz) / m.vs, P = (e: 0 | 1, y: number): V3 => (e ? { x: cx, y, z: cz } : { x: ax, y, z: az });
  quad2(b, P(0, y0), P(1, y0), P(1, ym), P(0, ym), toward(m, o.dirt ?? 0x3c342c, o.k ?? 0.5, m.gloss * 0.5), m, u0, V(y0), u1, V(ym), 0.45, 1); if (ym < y1 - 0.01) b.quad(P(0, ym), P(1, ym), P(1, y1), P(0, y1), m, u0, V(ym), u1, V(y1));
}

// ------------------------------------------------------------------ lamps that look like lamps
const HOUSE = mat(0x2a2d2f, { gloss: 0.35 }), BRIGHT = { warm: glow(0xffc27a, 0.72), cold: glow(0xeef3ff, 0.72), sodium: glow(0xffa24e, 0.78) } as const;
export type Tone = keyof typeof BRIGHT;
export const TONE = { warm: 0xffd2a0, cold: 0xdceaff, sodium: 0xffa85a } as const;
/** A flat lamp housing with its light in the underside, w along local X. Middle at x, y (top), z. face = also a bright front towards -Z (a tube lamp seen from the side). */
export function luminaire(b: WorldBuilder, x: number, y: number, z: number, w: number, d: number, tone: Tone, o: { face?: boolean } = {}): void {
  const t = Math.min(0.16, d * 0.5), m = BRIGHT[tone], X = w / 2 - 0.04, Z = d / 2 - 0.04; b.box(x, y - t, z, w, t, d, HOUSE, o.face ? { skipBack: true } : { skipTop: true }); b.quad({ x: x - X, y: y - t - 0.005, z: z - Z }, { x: x + X, y: y - t - 0.005, z: z - Z }, { x: x + X, y: y - t - 0.005, z: z + Z }, { x: x - X, y: y - t - 0.005, z: z + Z }, m); if (o.face) b.wall(x + X, z - d / 2 - 0.005, x - X, z - d / 2 - 0.005, y - t, y - t * 0.3, m);
}
/** A flood light tilted towards -Z, on a bracket. */
export function flood(b: WorldBuilder, x: number, y: number, z: number, tone: Tone, s = 1): void { b.at(x, y, z, 0, () => { b.box(0, -0.12 * s, 0, 0.62 * s, 0.24 * s, 0.42 * s, HOUSE); b.wall(0.27 * s, -0.215 * s, -0.27 * s, -0.215 * s, -0.09 * s, 0.09 * s, BRIGHT[tone]); }, -0.75); }

// ------------------------------------------------------------------ steel profiles
/** Round bar or pipe between two points, seg sides, smooth. For pipes that are seen from near: a square beam gives itself away. */
export function pipe(b: WorldBuilder, a: V3, c: V3, r: number, m: Mat, o: { seg?: number; caps?: boolean; /** Only this part of its skin, in turns of the circle: 0 = right-hand side as you look along it from a to c, .25 = underneath, .5 = left, .75 = on top. */ arc?: readonly [number, number] } = {}): void {
  const s = b['sink'](m.variant), [t0, t1] = o.arc ?? [0, 1], seg = o.seg ?? 7; let dx = c.x - a.x, dy = c.y - a.y, dz = c.z - a.z; const L = Math.hypot(dx, dy, dz) || 1; dx /= L; dy /= L; dz /= L; let px = -dz, py = 0, pz = dx; const pl = Math.hypot(px, pz); if (pl < 1e-3) { px = 1; pz = 0; } else { px /= pl; pz /= pl; }
  const qx = dy * pz - dz * py, qy = dz * px - dx * pz, qz = dx * py - dy * px, base = s.n, U = L / m.us, V = (Math.PI * 2 * r) / m.vs;
  for (let i = 0; i <= seg; i++) { const t = (t0 + (i / seg) * (t1 - t0)) * Math.PI * 2, co = Math.cos(t), si = Math.sin(t), nx = px * co + qx * si, ny = py * co + qy * si, nz = pz * co + qz * si; b.vert(s, a.x + nx * r, a.y + ny * r, a.z + nz * r, nx, ny, nz, 0, (i / seg) * V, m, 1); b.vert(s, c.x + nx * r, c.y + ny * r, c.z + nz * r, nx, ny, nz, U, (i / seg) * V, m, 1); if (i) { const q = base + i * 2; b.tri(s, q - 2, q, q + 1); b.tri(s, q - 2, q + 1, q - 1); } }
  if (o.caps) for (const [e, p] of [[-1, a], [1, c]] as const) { const j = s.n; for (let i = 0; i < seg; i++) { const t = (i / seg) * Math.PI * 2, co = Math.cos(t), si = Math.sin(t); b.vert(s, p.x + (px * co + qx * si) * r, p.y + (py * co + qy * si) * r, p.z + (pz * co + qz * si) * r, dx * e, dy * e, dz * e, 0, 0, m, 1); } for (let i = 1; i + 1 < seg; i++) e > 0 ? b.tri(s, j, j + i, j + i + 1) : b.tri(s, j, j + i + 1, j + i); }
}
/** Steel column. */
export function hColumn(b: WorldBuilder, x: number, y0: number, z: number, h: number, w: number, m: Mat): void {
  b.box(x, y0, z, w, h, w * 0.86, m, { skipTop: true, aoBase: 0.6 });
}
export const RAILING = Look.metalDark;
/** Water ran down here for years: a stripe that starts strong and fades out sideways and downwards. On a wall that looks along `heading`; x, y, z = its top. m = the wall behind it. */
export function streak(b: WorldBuilder, x: number, y: number, z: number, heading: number, w: number, l: number, m: Mat, c: number, k = 0.7): void {
  const hi = toward(m, c, k), rx = Math.cos(heading), rz = -Math.sin(heading), nx = -Math.sin(heading) * 0.012, nz = -Math.cos(heading) * 0.012, P = (a: number, d: number): V3 => ({ x: x + rx * a + nx, y: y - d, z: z + rz * a + nz }), s = b['sink'](m.variant), v = (p: V3, mt: Mat): number => b.vert(s, p.x, p.y, p.z, nx / 0.012, 0, nz / 0.012, (p.x * rx + p.z * rz) / m.us, p.y / m.vs, mt, 1);
  b.det(() => { const a = v(P(w * 0.5, 0), m), t = v(P(0, 0), hi), e = v(P(-w * 0.5, 0), m), f = v(P(w * 0.8, l), m), g = v(P(0, l), m), h = v(P(-w * 0.8, l), m); b.tri(s, f, g, t); b.tri(s, f, t, a); b.tri(s, g, h, e); b.tri(s, g, e, t); });
}
/** Flat bar in a plane z = const, seen from the side `s` looks to (+1 = +Z, -1 = -Z), or from both (0). Two triangles a side: for trusses and railings. */
export function slat(b: WorldBuilder, x0: number, y0: number, x1: number, y1: number, z: number, w: number, m: Mat, s = 0): void {
  const l = Math.hypot(x1 - x0, y1 - y0) || 1, nx = (-(y1 - y0) / l) * w * 0.5, ny = ((x1 - x0) / l) * w * 0.5, P = (x: number, y: number): V3 => ({ x, y, z }); if (s >= 0) b.quad(P(x0 - nx, y0 - ny), P(x1 - nx, y1 - ny), P(x1 + nx, y1 + ny), P(x0 + nx, y0 + ny), m, 0, 0, l / m.us, w / m.vs); if (s <= 0) b.quad(P(x1 - nx, y1 - ny), P(x0 - nx, y0 - ny), P(x0 + nx, y0 + ny), P(x1 + nx, y1 + ny), m, 0, 0, l / m.us, w / m.vs);
}
/** Black and yellow stripes on a wall from a to c, as b.wall(). size = metres per picture; upright = the strip runs up a post instead of along a kerb. */
export function stripes(b: WorldBuilder, ax: number, az: number, cx: number, cz: number, y0: number, y1: number, o: { size?: number; upright?: boolean } = {}): void {
  const S = o.size ?? 2, L = Math.hypot(cx - ax, cz - az), H = y1 - y0, A = { x: ax, y: y0, z: az }, C = { x: cx, y: y0, z: cz }, D = { x: cx, y: y1, z: cz }, E = { x: ax, y: y1, z: az }, v = 0.512; // the lower half of the layer is tread plate
  if (o.upright) b.quad(C, D, E, A, STRIPE, 0, v, H / S, v + 0.475 * Math.min(1, (2 * L) / S), 0.8, 1); else b.quad(A, C, D, E, STRIPE, 0, v, L / S, v + 0.475 * Math.min(1, (2 * H) / S), 0.8, 1);
}
const STRIPE = withMat(Look.hazard, { us: 1, vs: 1 });
/** The four sides of a post or a buffer in stripes. */
export function stripedPost(b: WorldBuilder, x: number, z: number, w: number, d: number, y0: number, y1: number, size = 2): void { const X = w / 2, Z = d / 2; for (const [ax, az, cx, cz] of [[-X, Z, X, Z], [X, Z, X, -Z], [X, -Z, -X, -Z], [-X, -Z, -X, Z]]) stripes(b, x + ax, z + az, x + cx, z + cz, y0, y1, { size, upright: true }); }
