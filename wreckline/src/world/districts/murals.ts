/**
 * MURALS: painted walls, out of flat coloured shapes that lie on the brick or render, so that its joints show through the paint. Between 20 and
 * 150 triangles each, no pictures. Used downtown (glasshouse-lots.ts) and on the houses of Candy Coast (candy-build.ts).
 *
 *   b.at(x, y, z, heading out of the wall, () => rays('navy', 'pink', 'sun')(new Board(b, width, height)));
 */
import type { V3 } from '../../core/types';
import { mat, triangulate, withMat, type Mat, type P2, type WorldBuilder } from '../builder';
import { type, typeW } from './kit';

const PI = Math.PI, V = (x: number, y: number, z: number): V3 => ({ x, y, z });
export const wash = (c: number, c2 = c): Mat => mat(c, { layer: 32, m: 3, col2: c2, gloss: 0.06 });
/** Wall paint after a few summers. */
const C = { coral: wash(0xb8583f, 0x9a4a36), teal: wash(0x2c625f, 0x24504f), cream: wash(0xd3c8b0, 0xb5aa92), sun: wash(0xcf9836, 0xb07f2c), navy: wash(0x242e44, 0x1c2434), pink: wash(0xc78f82, 0xaa776b), sky: wash(0x86a0ab, 0x6d8691), plum: wash(0x4f3c45, 0x3d2f36), leaf: wash(0x566e48, 0x44583a) };
export type Paint = keyof typeof C;
export { C as PAINT };

export type Art = (p: Board) => void;
/** A painted piece of wall: u runs from the viewer's left to right, v up, both in metres. */
export class Board {
  /** ground: what the wall is made of. */
  constructor(readonly b: WorldBuilder, readonly w: number, readonly h: number, readonly ground: 'render' | 'brick' = 'render') {}
  /** Flat shape, any outline without holes, corners counter-clockwise. k = layer, higher ones lie on top. */
  shape(p: readonly P2[], m: Mat, k = 1): void {
    if (this.ground === 'brick') m = withMat(m, { layer: 4, us: 2, vs: 2 }); const b = this.b, s = b['sink'](m.variant), n = s.n, W = this.w / 2; for (const [u, v] of p) b.vert(s, W - u, v, -0.012 * k, 0, 0, -1, u / m.us, v / m.vs, m, 1);
    for (const [a, c, d] of triangulate(p.map(([u, v]) => [u, -v] as P2))) { const A = p[a], B = p[c], D = p[d]; (B[0] - A[0]) * (D[1] - A[1]) - (B[1] - A[1]) * (D[0] - A[0]) > 0 ? b.tri(s, n + a, n + c, n + d) : b.tri(s, n + a, n + d, n + c); }
  }
  rect(u0: number, v0: number, u1: number, v1: number, m: Mat, k = 1): void { this.shape([[u0, v0], [u1, v0], [u1, v1], [u0, v1]], m, k); }
  /** Bar from one point to another, t thick. */
  bar(u0: number, v0: number, u1: number, v1: number, t: number, m: Mat, k = 1): void { const l = Math.hypot(u1 - u0, v1 - v0) || 1, x = (-(v1 - v0) / l) * (t / 2), y = ((u1 - u0) / l) * (t / 2); this.shape([[u0 - x, v0 - y], [u1 - x, v1 - y], [u1 + x, v1 + y], [u0 + x, v0 + y]], m, k); }
  disc(u: number, v: number, r: number, m: Mat, k = 1, n = 20, a0 = 0, a1 = PI * 2): void { this.shape(Array.from({ length: a1 - a0 > 6 ? n : n + 1 }, (_, i) => [u + Math.cos(a0 + ((a1 - a0) * i) / n) * r, v + Math.sin(a0 + ((a1 - a0) * i) / n) * r] as P2), m, k); }
  /** Band of an even width along a curve. */
  band(f: (t: number) => P2, t: number, m: Mat, k = 1, n = 9): void { for (let i = 0; i < n; i++) { const e = (q: number): [P2, P2] => { const a = f(q - 0.01), c = f(q + 0.01), l = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1, x = (-(c[1] - a[1]) / l) * (t / 2), y = ((c[0] - a[0]) / l) * (t / 2), p = f(q); return [[p[0] - x, p[1] - y], [p[0] + x, p[1] + y]]; }, [a, b] = e(i / n), [c, d] = e((i + 1) / n); this.shape([a, c, d, b], m, k); } }
  /** Words in the middle of u0..u1, foot at v. Returns the height they got. */
  say(t: string, u0: number, u1: number, v: number, h: number, m: Mat): number { const s = Math.min(h, (h * (u1 - u0)) / typeW(t, h)), q = this.ground === 'brick' ? withMat(m, { layer: 4, us: 2, vs: 2 }) : m; this.b.until(60, () => type(this.b, t, this.w / 2 - (u0 + u1) / 2, v, -0.05, s, q, false, true)); return s; }
}
/** Cut a shape at the edges of the wall (only left and right, paint never leaves the bottom and top by design). */
const clampU = (p: P2[], w: number): P2[] => p.map(([u, v]) => [Math.max(0, Math.min(w, u)), v] as P2);
// ------------------------------------------------------------------ what is painted
/** Arches inside arches, side by side, as if a row of suns went down behind the wall. */
export const rays = (bg: Paint, ray: Paint, sun: Paint): Art => (p) => { const { w, h } = p, r = Math.min(h * 0.86, w / 2), n = Math.max(1, Math.round(w / (r * 2.05))), d = w / n; p.rect(0, 0, w, h, C[bg]); for (let i = 0; i < n; i++) { const u = d * (i + 0.5), R = Math.min(r, d / 2 - 0.12), o = i % 2 ? [sun, bg, ray] as const : [ray, bg, sun] as const; [1, 0.76, 0.52].forEach((k, j) => p.disc(u, 0, R * k, C[o[j]], 2 + j, 12, 0, PI)); } };
/** Broad bands that sweep from low on the left to high on the right. */
export const stripes = (bg: Paint, ...s: Paint[]): Art => (p) => { const { w, h } = p, t = (h * 0.62) / s.length; p.rect(0, 0, w, h, C[bg]); s.forEach((c, i) => { const y = h * 0.04 + t * (i + 0.5); p.band((q) => { const e = Math.max(0, Math.min(1, (q - 0.22) / 0.5)), k = e * e * (3 - 2 * e); return [Math.max(0, Math.min(w, q * w)), y + k * h * 0.31]; }, t * 0.98, C[c], 2); }); };
/** Quarter circles in a grid, each turned another way. */
export const zigzag = (bg: Paint, c1: Paint, c2: Paint): Art => (p) => { const { w, h } = p, rows = h > 6 ? 4 : 2, s = h / rows, n = Math.round(w / s), d = w / n; p.rect(0, 0, w, h, C[bg]); for (let j = 0; j < rows; j++) for (let i = 0; i < n; i++) { const k = (i * 7 + j * 3 + ((i * j) % 5)) % 4, u = d * (i + (k === 1 || k === 2 ? 1 : 0)), v = s * (j + (k > 1 ? 1 : 0)), a = (k * PI) / 2, q = Array.from({ length: 6 }, (_, e) => { const t = a + (e / 5) * (PI / 2); return [u + Math.cos(t) * d, v + Math.sin(t) * s] as P2; }); if ((i + j * 2) % 5 === 4) { p.disc(d * (i + 0.5), s * (j + 0.5), s * 0.3, C[c1], 2, 12); continue; } p.shape([[u, v], ...q], C[(i + j) % 2 ? c1 : c2], 2); } };
/** A swallow, nose to the right, wings 1.9 long. */
const BIRD: P2[] = [[1, 0.02], [0.84, 0.13], [0.58, 0.17], [0.34, 0.5], [-0.12, 0.86], [-0.46, 0.98], [-0.16, 0.64], [0.04, 0.32], [0.06, 0.13], [-0.4, 0.08], [-0.86, 0.2], [-1.28, 0.36], [-0.84, 0.02], [-1.24, -0.2], [-0.8, -0.1], [-0.38, -0.08], [0.1, -0.15], [0.02, -0.38], [-0.2, -0.62], [-0.42, -0.78], [0.06, -0.66], [0.4, -0.4], [0.6, -0.14], [0.84, -0.09]];
const bird = (p: Board, u: number, v: number, r: number, dir: number, tilt: number, m: Mat, k: number): void => { const c = Math.cos(tilt), s = Math.sin(tilt), q = BIRD.map(([x, y]) => [u + dir * (x * c - y * s) * r, v + (x * s + y * c) * r] as P2); p.shape(dir > 0 ? q.reverse() : q, m, k); };
/** Swallows on the way out: -1 = to the viewer's left, 1 = right. (Two googly eyes until v0.2.) */
export const eyes = (bg: Paint, dir: number, brow: Paint = 'navy'): Art => (p) => { const { w, h } = p, a: Paint = brow === bg ? 'cream' : brow, s = Math.min(h * 0.46, w * 0.15); p.rect(0, 0, w, h, C[bg]); p.disc(w / 2 + dir * w * 0.2, h * 0.5, h * 0.43, C[bg === 'sun' ? 'cream' : 'sun'], 2, 24); p.band((t) => [Math.max(0, Math.min(w, t * w)), h * (0.2 + 0.09 * Math.sin(t * 5 + dir))], h * 0.16, C[a], 3, 12); p.band((t) => [Math.max(0, Math.min(w, t * w)), h * (0.07 + 0.05 * Math.sin(t * 5 + 1 + dir))], h * 0.13, C.cream, 3, 12);
  bird(p, w / 2 + dir * w * 0.14, h * 0.58, s, dir, 0.3, C.navy, 5); bird(p, w / 2 - dir * w * 0.13, h * 0.7, s * 0.62, dir, 0.12, C.navy, 5); bird(p, w / 2 - dir * w * 0.33, h * 0.5, s * 0.46, dir, 0.42, C[a === 'navy' ? 'plum' : a], 5); };
/** Big leaves on long stems. */
export const leaves = (bg: Paint, a: Paint, c: Paint): Art => (p) => { const { w, h } = p, n = Math.max(2, Math.round(w / (h * 0.5))), d = w / n; p.rect(0, 0, w, h, C[bg]); for (let i = 0; i < n; i++) { const u = d * (i + 0.5), top = h * (0.72 + 0.2 * (((i * 7) % 5) / 5)), lean = (((i * 3) % 5) - 2) * 0.07 * h, r = h * 0.3, m = C[i % 2 ? a : c]; p.bar(u, 0, u + lean, top * 0.92, h * 0.018, C[i % 2 ? c : a], 2); for (const [k, s] of [[0.95, 0], [0.66, 1], [0.6, -1], [0.34, 1], [0.28, -1]] as const) { const U = u + lean * k, y = top * k, t = s ? PI / 2 - s * 0.95 : PI / 2 - lean / h, l = r * (s ? 0.86 : 1), ca = Math.cos(t), sa = Math.sin(t), P = (x: number, z: number): P2 => [U + ca * x * l - sa * z * l, Math.min(h, y - (s ? 0 : l * 0.5) + sa * x * l + ca * z * l)]; p.shape(clampU([P(0, 0), P(0.24, -0.18), P(0.68, -0.17), P(1.05, 0), P(0.68, 0.17), P(0.24, 0.18)], w), m, 3); if (h > 5) p.bar(...P(0.05, 0), ...P(0.9, 0), h * 0.01, C[bg], 4); } } };
/** An arrow and words: the way back to a street. dir: -1 = to the viewer's left, 1 = right. */
export const wayOut = (t: string, dir: number, bg: Paint = 'navy', fg: Paint = 'sun'): Art => (p) => { const { w, h: H } = p, h = Math.min(H, 4), k = h * 0.34, u = dir > 0 ? w - 0.7 - k : 0.7 + k, v = h * 0.5, th = k * 0.3; p.rect(0, 0, w, H, C[bg]); p.rect(0, 0, w, h * 0.05, C[fg], 2); p.bar(u - dir * k, v, u + dir * k * 0.86, v, th, C[fg], 3); for (const s of [-1, 1]) p.bar(u + dir * k * 0.02, v + s * k * 0.86, u + dir * k * 0.94, v, th, C[fg], 3); const u0 = dir > 0 ? 0.7 : k * 2 + 1.2, L = w - k * 2 - 1.9, c = Math.min(h * 0.3, (h * 0.3 * L) / typeW(t, h * 0.3)); p.say(t, u0, u0 + L, v - c / 2, h * 0.3, C.cream); };
/** One or two lines of somebody's opinion. */
export const words = (bg: Paint, fg: Paint, ...t: string[]): Art => (p) => { const { w, h: H } = p, h = Math.min(H, 4.4), n = t.length, k = (h * 0.76) / n; p.rect(0, 0, w, H, C[bg]); t.forEach((s, i) => p.say(s, 0.6, w - 0.6, h * 0.12 + (n - 1 - i) * k + k * 0.1, k * (i ? 0.62 : 0.74), C[fg])); };
// ------------------------------------------------------------------ for the seaside
const sea = (p: Board, k = 2): void => { const { w, h } = p, n = Math.max(16, Math.round(w * 2)), at = (y: number, a: number, f: number): P2[] => Array.from({ length: n + 1 }, (_, i) => [w - (i / n) * w, h * (y + a * Math.sin((i / n) * w * f))] as P2); p.shape([[0, 0], [w, 0], ...at(0.2, 0.022, 1.9)], C.teal, k); p.shape([[0, 0], [w, 0], ...at(0.1, 0.02, 2.4)], C.navy, k + 1); };
/** One fish, much too big, much too pleased. */
export const fish = (bg: Paint, body: Paint, fin: Paint): Art => (p) => {
  const { w, h } = p, c = w * 0.46, y = h * 0.58, a = Math.min(w * 0.33, h * 0.6), e = a * 0.42, S = (f: (t: number) => P2, n = 9): P2[] => Array.from({ length: n + 1 }, (_, i) => f(i / n)); p.rect(0, 0, w, h, C[bg]); sea(p);
  p.shape([[c + a * 0.8, y], [c + a * 1.02, y - e * 0.35], [c + a * 1.42, y - e * 0.95], [c + a * 1.28, y - e * 0.1], [c + a * 1.42, y + e * 0.95], [c + a * 1.02, y + e * 0.35]], C[fin], 4); p.shape([[c - a * 0.25, y + e * 0.8], [c + a * 0.5, y + e * 0.55], [c + a * 0.62, y + e * 0.95], [c + a * 0.25, y + e * 1.45], [c - a * 0.05, y + e * 1.25]], C[fin], 4);
  p.shape([...S((t) => [c - a + 2 * a * t, y - e * Math.sin(PI * t ** 0.8)]), ...S((t) => [c + a - 2 * a * t, y + e * Math.sin(PI * (1 - t) ** 0.8)]).slice(1, -1)], C[body], 5); p.shape([...S((t) => [c - a + 2 * a * t, y - e * Math.sin(PI * t ** 0.8)]), ...S((t) => [c + a - 2 * a * t, y - e * 0.28 * Math.sin(PI * (1 - t) ** 0.8)]).slice(1, -1)], C.cream, 6);
  p.disc(c - a * 0.6, y + e * 0.22, e * 0.17, C.cream, 7, 14); p.disc(c - a * 0.61, y + e * 0.22, e * 0.09, C.navy, 8, 12); p.band((t) => [c - a * (0.36 + 0.09 * Math.sin(PI * t)), y - e * 0.55 + e * 1.2 * t], e * 0.05, C[fin], 7, 8); for (let i = 0; i < 4; i++) p.band((t) => [c + a * (-0.12 + i * 0.2 - 0.05 * Math.sin(PI * t)), y - e * 0.02 + e * (0.62 - i * 0.12) * t], e * 0.035, C[fin], 7, 5);
};
/** A slice of lemon, 3 m across. */
export const lemon = (bg: Paint, rind: Paint = 'sun'): Art => (p) => { const { w, h } = p, u = w / 2, v = h / 2, r = Math.min(w, h) * 0.44; p.rect(0, 0, w, h, C[bg]); p.disc(u, v, r, C[rind], 2, 28); p.disc(u, v, r * 0.9, C.cream, 3, 28); for (let i = 0; i < 9; i++) { const a = (i / 9) * PI * 2, f = (t: number, k: number): P2 => [u + Math.cos(t) * r * k, v + Math.sin(t) * r * k]; p.shape([f(a, 0.1), f(a - 0.29, 0.7), f(a - 0.24, 0.79), f(a, 0.83), f(a + 0.24, 0.79), f(a + 0.29, 0.7)], C[rind], 4); } p.shape(Array.from({ length: 11 }, (_, i) => { const t = 0.5 + (i / 10) * 1.2; return [u + Math.cos(t) * r * 1.02, v + Math.sin(t) * r * 1.02] as P2; }).concat([[u + r * 0.2, v + r * 1.03]]).slice(0, 11), C.leaf, 2); };
export const boat = (bg: Paint, hull: Paint, sail: Paint): Art => (p) => { const { w, h } = p, u = w / 2, a = Math.min(w * 0.3, h * 0.46), y = h * 0.2, S = (f: (t: number) => P2, n = 8): P2[] => Array.from({ length: n + 1 }, (_, i) => f(i / n)); p.rect(0, 0, w, h, C[bg]); p.disc(w * 0.8, h * 0.72, h * 0.13, C.sun, 2, 22); p.shape([[u - a * 0.6, y - h * 0.03], [u + a * 0.7, y - h * 0.03], ...S((t) => [u + a * (0.7 + 0.34 * t), y - h * 0.03 + h * 0.15 * t ** 0.7], 5).slice(1), [u - a * 0.86, y + h * 0.09]], C[hull], 3);
  p.bar(u, y + h * 0.08, u, h * 0.93, h * 0.012, C.navy, 3); p.shape([[u + a * 0.05, y + h * 0.13], ...S((t) => [u + a * (0.05 + 0.92 * (1 - t) + 0.12 * Math.sin(PI * t)), y + h * 0.13 + (h * 0.78 - y) * t])], C[sail], 3); p.shape([[u - a * 0.05, y + h * 0.13], [u - a * 0.05, h * 0.82], ...S((t) => [u - a * (0.05 + 0.7 * t - 0.06 * Math.sin(PI * t)), h * 0.82 - (h * 0.69 - y) * t]).slice(1)], C.cream, 3); sea(p, 5); };
void V;
