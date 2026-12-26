/**
 * NUMBER PLATES: every car of one model carries the same letters (they are part of the body). So that a rival in your model is not you, theirs stand in another order: TLC 037 becomes LCT 370 or CTL 703.
 * Only the corners of the letters move, along the plate; the shape is otherwise the same one, so it costs a copy of the corners, once per model and order.
 */
import type { Shape } from './metal';

/** Ways to order three letters, by which place each one goes to. The first is as built. */ const ORDER = [[0, 1, 2], [2, 0, 1], [1, 2, 0], [0, 2, 1], [1, 0, 2], [2, 1, 0]] as const; export const ORDERS = ORDER.length;
interface Glyph { x0: number; x1: number; v: number[] }
/** The letters of every plate of a body, left to right. A plate = a thin piece with something as wide as a hand is long, and six letters or more in one row on it. */
export function lettersOf(S: Shape): Glyph[][] {
  const P = S.rest, I = S.index, out: Glyph[][] = []; let U: Int32Array | null = null; const root = (i: number): number => { const u = U!; while (u[i] !== i) i = u[i] = u[u[i]]; return i; };
  for (const s of S.stiff) {
    if (s.lag >= 0 || s.v.length < 60 || Math.abs(s.c[0]) > .2) continue; if (!U) { U = new Int32Array(S.n); for (let i = 0; i < S.n; i++) U[i] = i; for (let t = 0; t < I.length; t += 3) { const a = root(I[t]); U[root(I[t + 1])] = a; U[root(I[t + 2])] = a; } }
    const parts = new Map<number, Glyph & { h: number; lo: number; hi: number }>(); for (const i of s.v) { const r = root(i), x = P[i * 3], y = P[i * 3 + 1]; let g = parts.get(r); if (!g) parts.set(r, (g = { x0: x, x1: x, v: [], h: 0, lo: y, hi: y })); g.v.push(i); g.x0 = Math.min(g.x0, x); g.x1 = Math.max(g.x1, x); g.lo = Math.min(g.lo, y); g.hi = Math.max(g.hi, y); }
    const row: Glyph[] = []; for (const g of [...parts.values()].filter((g) => g.x1 - g.x0 > .008 && g.x1 - g.x0 < .09 && g.hi - g.lo > .02 && g.hi - g.lo < .14).sort((a, b) => a.x0 - b.x0)) { const l = row[row.length - 1]; if (l && g.x0 < l.x1 - .002) { l.x1 = Math.max(l.x1, g.x1); l.v.push(...g.v); } else row.push({ x0: g.x0, x1: g.x1, v: g.v }); } if (row.length === 6) out.push(row);
  } return out;
}
const made = new WeakMap<Shape, Shape[]>();
/** The same body with the letters of its plates in order `k`. */
export function plated(S: Shape, k: number): Shape {
  const o = ORDER[k % ORDERS]; if (k % ORDERS === 0) return S; let l = made.get(S); if (!l) made.set(S, (l = [])); if (l[k % ORDERS]) return l[k % ORDERS]; const all = lettersOf(S); let T = S; if (all.length) {
    const rest = S.rest.slice(); for (const row of all) for (const from of [0, 3]) { const g = row.slice(from, from + 3), mid = g.map((q) => (q.x0 + q.x1) / 2); g.forEach((q, i) => { for (const v of q.v) rest[v * 3] += mid[o[i]] - mid[i]; }); } T = { ...S, rest }; } return (l[k % ORDERS] = T);
}
