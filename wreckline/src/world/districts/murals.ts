/**
 * MURALS: big flat paintings for blank walls, out of a few coloured shapes. About 10 to 60 triangles each, no pictures. Used downtown
 * (glasshouse-lots.ts) and on the houses of Candy Coast (candy-build.ts).
 *
 *   b.at(x, y, z, heading out of the wall, () => rays('navy', 'pink', 'sun')(new Board(b, width, height)));
 */
import type { V3 } from '../../core/types';
import { mat, type Mat, type P2, type WorldBuilder } from '../builder';
import { strokes, strokeW } from './glasshouse-shops';

const PI = Math.PI, V = (x: number, y: number, z: number): V3 => ({ x, y, z });
export const wash = (c: number, c2 = c): Mat => mat(c, { layer: 3, m: 5, col2: c2, gloss: 0.08 });
/** Wall paint: strong colours that still read as paint under sodium light. */
const C = { coral: wash(0xe0614a, 0xb84a3c), teal: wash(0x2f9c96, 0x23757a), cream: wash(0xeadfc4, 0xc8b898), sun: wash(0xf0b23a, 0xcf8c28), navy: wash(0x2c3566, 0x20264a), pink: wash(0xe58ab0, 0xc06a92), sky: wash(0x7fb8d8, 0x5f94b8), plum: wash(0x6a3f78, 0x4c2c5a), leaf: wash(0x5fa562, 0x447c4a) };
export type Paint = keyof typeof C;
export { C as PAINT };

export type Art = (p: Board) => void;
/** A painted piece of wall: u runs from the viewer's left to right, v up, both in metres. */
export class Board {
  constructor(readonly b: WorldBuilder, readonly w: number, readonly h: number) {}
  /** Flat convex shape, corners counter-clockwise. k = layer, higher ones lie on top. */
  shape(p: readonly P2[], m: Mat, k = 1): void { const b = this.b, q = p.map(([u, v]) => V(this.w / 2 - u, v, -0.012 * k)); for (let i = 1; i + 1 < q.length; i += 2) { const d = q[i + 2] ?? q[i + 1]; b.quad(q[0], q[i], q[i + 1], d, m, p[0][0] / m.us, p[0][1] / m.vs, p[i + 1][0] / m.us, p[i + 1][1] / m.vs); } }
  rect(u0: number, v0: number, u1: number, v1: number, m: Mat, k = 1): void { this.shape([[u0, v0], [u1, v0], [u1, v1], [u0, v1]], m, k); }
  /** Bar from one point to another, t thick. */
  bar(u0: number, v0: number, u1: number, v1: number, t: number, m: Mat, k = 1): void { const l = Math.hypot(u1 - u0, v1 - v0) || 1, x = (-(v1 - v0) / l) * (t / 2), y = ((u1 - u0) / l) * (t / 2); this.shape([[u0 - x, v0 - y], [u1 - x, v1 - y], [u1 + x, v1 + y], [u0 + x, v0 + y]], m, k); }
  disc(u: number, v: number, r: number, m: Mat, k = 1, n = 8, a0 = 0, a1 = PI * 2): void { this.shape(Array.from({ length: a1 - a0 > 6 ? n : n + 1 }, (_, i) => [u + Math.cos(a0 + ((a1 - a0) * i) / n) * r, v + Math.sin(a0 + ((a1 - a0) * i) / n) * r] as P2), m, k); }
  /** Words in the middle of u0..u1, foot at v. Returns the height they got. */
  say(t: string, u0: number, u1: number, v: number, h: number, m: Mat): number { const s = Math.min(h, (h * (u1 - u0)) / strokeW(t, h)); strokes(this.b, t, this.w / 2 - (u0 + u1) / 2, v, -0.05, s, s * 0.17, m); return s; }
}
// ------------------------------------------------------------------ what is painted
/** Half a sun and its rays. */
export const rays = (bg: Paint, ray: Paint, sun: Paint): Art => (p) => { const { w, h } = p, c = w / 2, n = 7; p.rect(0, 0, w, h, C[bg]); for (let i = 0; i < n; i++) { const a = (PI * (i + 0.25)) / n, e = (PI * (i + 0.75)) / n, f = (t: number): P2 => { const x = Math.cos(t), y = Math.sin(t), k = Math.min(c / Math.max(0.001, Math.abs(x)), h / Math.max(0.001, y)); return [c + x * k, y * k]; }; p.shape([[c, 0], f(a), f(e)], C[ray], 2); } p.disc(c, 0, h * 0.52, C[sun], 3, 8, 0, PI); };
/** Four stripes that climb a step, as on an old van. */
export const stripes = (bg: Paint, ...s: Paint[]): Art => (p) => { const { w, h } = p, t = h / (s.length * 2 + 1), a = w * 0.38, e = a + h * 0.45; p.rect(0, 0, w, h, C[bg]); s.forEach((c, i) => { const y = t * (0.7 + i), y1 = y + h * 0.42; p.rect(0, y, a, y + t * 0.86, C[c], 2); p.shape([[a, y], [e, y1], [e, y1 + t * 0.86], [a, y + t * 0.86]], C[c], 2); p.rect(e, y1, w, y1 + t * 0.86, C[c], 2); }); };
export const zigzag = (bg: Paint, c1: Paint, c2: Paint): Art => (p) => { const { w, h } = p, n = Math.max(3, Math.round(w / 3)), d = w / n; p.rect(0, 0, w, h, C[bg]); for (let i = 0; i < n; i++) for (const [c, y] of [[c1, 0.12], [c2, 0.42]] as const) { const a = i % 2 ? h * (y + 0.32) : h * y, e = i % 2 ? h * y : h * (y + 0.32), t = h * 0.17; p.shape([[i * d, a], [i * d + d, e], [i * d + d, e + t], [i * d, a + t]], C[c], 2); } };
/** Two eyes that look where the way out is: -1 = the viewer's left, 1 = right. */
export const eyes = (bg: Paint, dir: number, brow: Paint = 'navy'): Art => (p) => { const { w, h } = p, r = h * 0.36; p.rect(0, 0, w, h, C[bg]); for (const s of [-1, 1]) { const u = w / 2 + s * r * 1.25, v = h * 0.44; p.disc(u, v, r, C.cream, 2, 10); p.disc(u + dir * r * 0.42, v - r * 0.1, r * 0.5, C.navy, 3); p.disc(u + dir * r * 0.42 + r * 0.16, v + r * 0.12, r * 0.14, C.cream, 4, 6); p.bar(u - r * 0.9, v + r * (s > 0 ? 1.12 : 1.36), u + r * 0.9, v + r * (s > 0 ? 1.36 : 1.12), r * 0.26, C[brow], 3); } };
/** Chevrons and words: the way back to a street. dir: -1 = to the viewer's left, 1 = right. */
export const wayOut = (t: string, dir: number, bg: Paint = 'navy', fg: Paint = 'sun'): Art => (p) => { const { w, h } = p, k = h * 0.62, n = w > 13 ? 3 : 2, a = n * k * 0.62 + k * 0.5; p.rect(0, 0, w, h, C[bg]); p.rect(0, 0, w, h * 0.07, C[fg], 2); p.rect(0, h * 0.93, w, h, C[fg], 2); for (let i = 0; i < n; i++) { const u = dir > 0 ? w - 0.6 - k * 0.5 - i * k * 0.62 : 0.6 + k * 0.5 + i * k * 0.62; for (const s of [-1, 1]) p.bar(u - dir * k * 0.42, h / 2 + s * k * 0.52, u + dir * 0.06, h / 2 + s * 0.02, k * 0.27, C[fg], 2); } const u0 = dir > 0 ? 0.6 : a + 0.4, s = Math.min(h * 0.44, (h * 0.44 * (w - a - 1)) / strokeW(t, h * 0.44)); p.say(t, u0, u0 + w - a - 1, h / 2 - s / 2, h * 0.44, C.cream); };
/** One or two lines of somebody's opinion. */
export const words = (bg: Paint, fg: Paint, ...t: string[]): Art => (p) => { const { w, h } = p, n = t.length, k = (h * 0.72) / n; p.rect(0, 0, w, h, C[bg]); p.rect(0, 0, w, h * 0.08, C[fg], 2); t.forEach((s, i) => { const v = h * 0.15 + (n - 1 - i) * k + k * 0.08; p.say(s, 0.6, w - 0.6, v, k * 0.76, C[fg]); }); };
// ------------------------------------------------------------------ for the seaside
const sea = (p: Board, k = 2): void => { const { w, h } = p, n = Math.max(3, Math.round(w / 1.6)), d = w / n; p.rect(0, 0, w, h * 0.16, C.teal, k); for (let i = 0; i < n; i++) p.shape([[i * d, h * 0.16], [i * d + d, h * 0.16], [i * d + d / 2, h * 0.25]], C.teal, k); };
/** One fish, much too big, much too pleased. */
export const fish = (bg: Paint, body: Paint, fin: Paint): Art => (p) => { const { w, h } = p, c = w * 0.46, y = h * 0.56, a = Math.min(w * 0.33, h * 0.62), e = a * 0.5, P = (t: number): P2 => [c + Math.cos(t) * a, y + Math.sin(t) * e]; p.rect(0, 0, w, h, C[bg]); sea(p); p.shape([[c + a * 0.7, y], [c + a * 1.4, y - e * 0.8], [c + a * 1.4, y + e * 0.8]], C[fin], 2); p.shape([[c - a * 0.2, y + e * 0.8], [c + a * 0.45, y + e * 0.7], [c + a * 0.4, y + e * 1.5]], C[fin], 2); p.shape(Array.from({ length: 10 }, (_, i) => P((i / 10) * PI * 2)), C[body], 3); p.disc(c - a * 0.55, y + e * 0.2, e * 0.26, C.cream, 4, 6); p.disc(c - a * 0.58, y + e * 0.2, e * 0.12, C.navy, 5, 6); p.bar(c - a * 0.15, y - e * 0.55, c - a * 0.15, y + e * 0.55, e * 0.16, C[fin], 4); p.bar(c + a * 0.2, y - e * 0.5, c + a * 0.2, y + e * 0.5, e * 0.16, C[fin], 4); };
/** A slice of lemon, 3 m across. */
export const lemon = (bg: Paint, rind: Paint = 'sun'): Art => (p) => { const { w, h } = p, u = w / 2, v = h / 2, r = Math.min(w, h) * 0.44; p.rect(0, 0, w, h, C[bg]); p.disc(u, v, r, C[rind], 2, 12); p.disc(u, v, r * 0.86, C.cream, 3, 12); for (let i = 0; i < 7; i++) { const a = (i / 7) * PI * 2, f = (t: number, k: number): P2 => [u + Math.cos(t) * r * k, v + Math.sin(t) * r * k]; p.shape([f(a + 0.45, 0.12), f(a + 0.12, 0.76), f(a + 0.78, 0.76)], C[rind], 4); } };
export const boat = (bg: Paint, hull: Paint, sail: Paint): Art => (p) => { const { w, h } = p, u = w / 2, a = Math.min(w * 0.3, h * 0.5); p.rect(0, 0, w, h, C[bg]); p.disc(w * 0.82, h * 0.78, h * 0.12, C.sun, 2); p.shape([[u - a * 0.7, h * 0.2], [u + a * 0.7, h * 0.2], [u + a, h * 0.38], [u - a, h * 0.38]], C[hull], 2); p.shape([[u + a * 0.06, h * 0.43], [u + a * 0.85, h * 0.43], [u + a * 0.06, h * 0.92]], C[sail], 2); p.shape([[u - a * 0.7, h * 0.43], [u - a * 0.06, h * 0.43], [u - a * 0.06, h * 0.82]], C.cream, 2); sea(p, 3); };
