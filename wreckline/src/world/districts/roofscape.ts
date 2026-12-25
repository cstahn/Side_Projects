/**
 * What makes a box a house from above and from the street: things on the roof (stair head, machines, ducts, skylights, solar panels, a field of gravel with a path of slabs), a ledge that sticks out every few storeys, and closed corners.
 * All of it is merged into the city's own meshes: about 60 triangles per roof, 14 per ledge, 16 for the corners. Small things end at 220 m (`until`). It has dice of its own (from the place), so nobody else's numbers shift.
 */
import { Rng } from '../../core/rng';
import { headingOf } from '../../core/math';
import { inset, mat, type Mat, type P2, type WorldBuilder } from '../builder';
import { Look } from './looks';

const GRAVEL = mat(0x7a746a, { layer: 37, m: 3, col2: 0x524b41 }), FELT = mat(0x3c3b3a, { layer: 17, m: 6, col2: 0x5a5650, gloss: 0.2 }), OLD = mat(0x74706a, { layer: 17, m: 6, col2: 0x47443f, gloss: 0.12 }), PALE = mat(0xa7a49b, { layer: 32, m: 3, col2: 0x7c776d, gloss: 0.1 }), SLAB = mat(0x87837b, { layer: 3, m: 4, col2: 0x5c5953, gloss: 0.1 }), ZINC = mat(0x8c9193, { layer: 35, m: 4, col2: 0x54585a, gloss: 0.45 }),
  FAN = mat(0x1d2022, { gloss: 0.3 }), SUN = mat(0x141d30, { gloss: 0.85 }), PANE = mat(0x8fa9b4, { gloss: 0.9 }), RED = mat(0x7e4a3b, { layer: 4, m: 2, col2: 0x8a8176, gloss: 0.08 });

/** Things on a flat roof at height y (the roof itself, inside its parapet). `few` = there is something there already. */
export function roofscape(b: WorldBuilder, p: readonly P2[], y: number, few = false): void {
  // the largest upright rectangle along the longest edge that stays clear of the parapet: good enough for the four-cornered roofs that nearly all are
  let e = 0, L = 0; p.forEach((a, i) => { const c = p[(i + 1) % p.length], l = Math.hypot(c[0] - a[0], c[1] - a[1]); if (l > L) { L = l; e = i; } }); const a = p[e], c = p[(e + 1) % p.length], ux = (c[0] - a[0]) / L, uz = (c[1] - a[1]) / L;
  let s0 = 1e9, s1 = -1e9, t0 = 1e9, t1 = -1e9; for (const [x, z] of p) { const s = x * ux + z * uz, t = -x * uz + z * ux; s0 = Math.min(s0, s); s1 = Math.max(s1, s); t0 = Math.min(t0, t); t1 = Math.max(t1, t); }
  const square = Math.abs(area(p)) / ((s1 - s0) * (t1 - t0)), k = square > 0.93 ? 1 : 0.68, X = ((s1 - s0) / 2) * k - 1.5, Z = ((t1 - t0) / 2) * k - 1.5; if (X < 3 || Z < 3) return;
  const sm = (s0 + s1) / 2, tm = (t0 + t1) / 2, cx = sm * ux - tm * uz, cz = sm * uz + tm * ux, w = b.world(cx, 0, cz), r = new Rng(Math.round(w.x * 31) * 6151 + Math.round(w.z * 29) * 92821 + 17); r.next();
  b.chunkAt(w.x, w.z); b.at(cx, y, cz, headingOf(-uz, ux), () => {
    const flat = (x: number, z: number, w: number, d: number, h: number, m: Mat): void => b.quad({ x: x - w / 2, y: h, z: z + d / 2 }, { x: x + w / 2, y: h, z: z + d / 2 }, { x: x + w / 2, y: h, z: z - d / 2 }, { x: x - w / 2, y: h, z: z - d / 2 }, m, 0, 0, w / m.us, d / m.vs);
    // the floor: two halves in different felt or gravel, a path of slabs between them
    const cut = r.range(-0.3, 0.3) * X, tone = r.pick([GRAVEL, FELT, OLD, GRAVEL]); flat((cut - 0.7 - X) / 2, 0, cut - 0.7 + X, Z * 2, 0.1, tone); flat(cut, 0, 1.1, Z * 2, 0.16, SLAB);
    // things, each in a field of its own: left, right, and the two ends
    const things: ((x: number, z: number, room: number) => void)[] = [
      (x, z) => { const m = r.pick([PALE, RED, Look.concreteDark]); b.box(x, 0, z, 3, 2.6, 4, m); b.box(x, 2.6, z, 3.4, 0.2, 4.4, SLAB); }, // stair head
      (x, z, q) => { const n = Math.min(3, Math.max(2, Math.floor(q / 1.4))); for (let i = 0; i < n; i++) { const h = 1.1 + (i % 2) * 0.35, xx = x + (i - (n - 1) / 2) * 2.5; b.box(xx, 0.15, z, 1.9, h, 1.5, ZINC); b.until(220, () => flat(xx, z, 1.1, 1.1, 0.17 + h, FAN)); } }, // machines with a fan on top
      (x, z, q) => { const l = Math.min(9, q * 1.6), h = 0.35; b.box(x, h, z, l, 0.6, 0.8, ZINC); b.box(x + l / 2 - 0.4, 0, z + 1.4, 0.8, 1.5, 2, ZINC); }, // a duct and its foot
      (x, z, q) => { const n = q > 4 ? 3 : 2, l = Math.min(6, q * 1.3); for (let i = 0; i < n; i++) { const zz = z + (i - (n - 1) / 2) * 1.9, A = { x: x - l / 2, y: 0.25, z: zz + 0.6 }, B = { x: x + l / 2, y: 0.25, z: zz + 0.6 }, C = { x: x + l / 2, y: 1.15, z: zz - 0.6 }, D = { x: x - l / 2, y: 1.15, z: zz - 0.6 }; b.quad(A, B, C, D, SUN); b.until(220, () => b.quad(B, A, D, C, FAN)); } }, // solar panels
      (x, z, q) => { const l = Math.min(5, q * 1.2); b.box(x, 0, z, l, 0.55, 2.2, SLAB, { top: PANE }); b.until(220, () => { b.box(x - l / 4, 0.55, z, 0.1, 0.05, 2.2, FAN); b.box(x + l / 4, 0.55, z, 0.1, 0.05, 2.2, FAN); }); }, // skylight
      (x, z) => b.until(220, () => { b.beam(x, 0, z, x, 5.5, z, 0.14, Look.metalDark); b.beam(x - 1, 4.4, z, x + 1, 4.4, z, 0.09, Look.metalDark); b.beam(x - 0.7, 5, z, x + 0.7, 5, z, 0.09, Look.metalDark); }), // aerial
    ];
    const left = (cut - X) / 2, right = (cut + X) / 2, spots: [number, number, number][] = [[right, -Z * 0.52, X - cut], [left, Z * 0.52, X + cut], [left, -Z * 0.5, X + cut], [right, Z * 0.5, X - cut]], from = r.int(0, 5), n = X * Z > 90 ? 4 : few ? 2 : 3;
    for (let i = 0; i < n; i++) { const [x, z, q] = spots[i]; if (q < 3.4 || Z < 3.4) { if (i < 2) things[5](x, z, q); continue; } things[(from + i) % 5](x + r.range(-0.3, 0.3), z, q / 2 + 1); }
    if (r.chance(few ? 0.3 : 0.5)) things[5](cut + r.range(-1, 1), Z * 0.85, 2);
  });
}
/** A ledge of stone or metal round a house every `every` metres, `out` metres proud, closed from below (that is the side one sees from the street). */
export function ledges(b: WorldBuilder, p: readonly P2[], y0: number, y1: number, every: number, m: Mat, out = 0.35): void {
  if (p.length > 8) return; const o = inset(p, -out); for (let y = y0 + every; y < y1 - every * 0.45; y += every) { b.det(() => b.extrude(o, y - 0.22, y + 0.22, m, { top: m, aoBase: 0.7 })); b.until(220, () => b.flat(o, y - 0.22, m, { down: true, ao: 0.45 })); }
}
/** Closed corners: a post 0.6 m wide on every sharp corner, so that no row of windows runs into the edge of the box. */
export function corners(b: WorldBuilder, p: readonly P2[], y0: number, y1: number, m: Mat, wide = 0.6): void {
  if (p.length > 8) return; const o = inset(p, -0.07), n = p.length; for (let i = 0; i < n; i++) {
    const c = o[i], q = o[(i + 1) % n], v = o[(i + n - 1) % n], a = Math.hypot(q[0] - c[0], q[1] - c[1]), d = Math.hypot(v[0] - c[0], v[1] - c[1]); if (a < 5 || d < 5) continue; const ax = (q[0] - c[0]) / a, az = (q[1] - c[1]) / a, dx = (v[0] - c[0]) / d, dz = (v[1] - c[1]) / d; if (ax * dx + az * dz < -0.6) continue;
    b.det(() => b.extrude([c, [c[0] + ax * wide, c[1] + az * wide], [c[0] + (ax + dx) * wide, c[1] + (az + dz) * wide], [c[0] + dx * wide, c[1] + dz * wide]], y0, y1, m, { top: null, skip: (k) => k === 1 || k === 2 }));
  }
}
const area = (p: readonly P2[]): number => { let s = 0; for (let i = 0, j = p.length - 1; i < p.length; j = i++) s += p[j][0] * p[i][1] - p[i][0] * p[j][1]; return s / 2; };
