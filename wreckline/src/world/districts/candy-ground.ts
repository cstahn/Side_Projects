/**
 * CANDY COAST, ground: streets, kerbs and pavements that follow the slope of the town, the promenade with its sea wall and ramps.
 * Everything here stands on our own floor (TOWN in candy-plan.ts); outside of it the terrain carries the roads and we only paint them.
 */
import type { V3 } from '../../core/types';
import type { SurfaceKind } from '../../core/contracts';
import { inset, mat, segDist, triangulate, withMat, type Mat, type P2, type WorldBuilder } from '../builder';
import { offsetLine, type Junction, type LaneGraph, type RoadSegment } from '../lanes';
import { along, KERB, lengthOf, paveRoads, verge } from '../roads';
import { Look } from './looks';
import { MINE, TOWN, townY } from './candy-plan';

const X0 = TOWN[0][0], X1 = TOWN[1][0], Z1 = TOWN[0][1], Z0 = TOWN[2][1];
const inTown = (x: number, z: number, m = 0) => x > X0 - m && x < X1 + m && z > Z0 - m && z < Z1 + m;
export const isMine = (j: Junction): boolean => j.node.startsWith('c');
// ------------------------------------------------------------------ land between the roads, with heights
/** Kerb lines of our roads. Closed loops are blocks; open chains start and end where a neighbour's junction begins. */
export function traceEdges(g: LaneGraph): { pts: V3[]; closed: boolean }[] {
  const same = (a: V3, b: V3) => Math.abs(a.x - b.x) + Math.abs(a.z - b.z) < 1e-4, cor = new Map<number, V3[][]>(), seen = new Set<string>(), out: { pts: V3[]; closed: boolean }[] = [];
  for (const j of g.junctions) if (isMine(j)) { const o = j.outline, n = j.arms.length, l: V3[][] = []; let k = 0; for (let i = 0; i < n; i++) { k++; const c = [o[k]]; k++; const next = j.arms[(i + 1) % n].right; while (k < o.length && !same(o[k], next)) c.push(o[k++]); while (k + 1 < o.length && same(o[k + 1], next)) k++; /* the corner may end exactly on the edge point */ c.push(next); l.push(c); } cor.set(j.index, l); }
  const walk = (j0: Junction, i0: number, corner: boolean): void => {
    const pts: V3[] = []; let j = j0, i = i0, first = corner;
    for (let guard = 0; guard < 400; guard++) {
      if (first) { if (seen.has(`${j.index}|${i}`)) break; seen.add(`${j.index}|${i}`); pts.push(...[...cor.get(j.index)![i]].reverse()); } first = true;
      const arm = j.arms[i], s = g.segments[arm.segment], line = arm.end === 'from' ? s.pts : [...s.pts].reverse(), side = offsetLine(line, -s.halfWidth); pts.push(...side);
      const far = g.junctions[arm.end === 'from' ? s.toJunction : s.fromJunction]; if (!far || !isMine(far)) { out.push({ pts: clean(pts), closed: false }); return; }
      const a = far.arms.findIndex((q) => q.segment === s.index && q.end !== arm.end); j = far; i = (a + far.arms.length - 1) % far.arms.length;
    }
    if (pts.length > 3) out.push({ pts: clean(pts), closed: true });
  };
  for (const j of g.junctions) if (!isMine(j)) j.arms.forEach((a, i) => { if (MINE.has(g.segments[a.segment].road)) walk(j, i, false); });
  for (const j of g.junctions) if (isMine(j)) j.arms.forEach((_, i) => { if (!seen.has(`${j.index}|${i}`)) walk(j, i, true); });
  return out;
}
/** Drops doubled points and the tiny steps back where a kerb line meets a junction: inset() would turn those into spikes across the road. */
function clean(p: V3[]): V3[] {
  const o: V3[] = []; for (const q of p) { const a = o[o.length - 1]; if (a && Math.hypot(q.x - a.x, q.z - a.z) < 0.3) continue; const b = o[o.length - 2]; if (a && b && (a.x - b.x) * (q.x - a.x) + (a.z - b.z) * (q.z - a.z) < 0 && Math.min(Math.hypot(a.x - b.x, a.z - b.z), Math.hypot(q.x - a.x, q.z - a.z)) < 1.5) o.pop(); o.push(q); }
  return o;
}
/** Parts of an open kerb line inside the town, each closed along the edge of the town (counter-clockwise). `road` marks real kerbs. */
function closeUp(c: V3[]): { pts: V3[]; road: boolean[] }[] {
  const runs: V3[][] = []; let cur: V3[] | null = null;
  const cut = (a: V3, b: V3): V3 => { let lo = 0, hi = 1; const ia = inTown(a.x, a.z); for (let k = 0; k < 24; k++) { const m = (lo + hi) / 2; if (inTown(a.x + (b.x - a.x) * m, a.z + (b.z - a.z) * m) === ia) lo = m; else hi = m; } return { x: a.x + (b.x - a.x) * lo, y: a.y + (b.y - a.y) * lo, z: a.z + (b.z - a.z) * lo }; };
  c.forEach((p, i) => { const q = c[i - 1], now = inTown(p.x, p.z), was = q ? inTown(q.x, q.z) : false; if (now && !was) { cur = q ? [cut(p, q)] : []; runs.push(cur); } if (now) cur!.push(p); else if (was) { cur!.push(cut(q, p)); cur = null; } });
  // distance along the edge of the town, counter-clockwise from the south-west corner: south, east, north, west
  const W = X1 - X0, H = Z1 - Z0, at = (p: V3) => { const d = [Math.abs(p.z - Z1), Math.abs(p.x - X1), Math.abs(p.z - Z0), Math.abs(p.x - X0)], k = d.indexOf(Math.min(...d)); return k === 0 ? p.x - X0 : k === 1 ? W + (Z1 - p.z) : k === 2 ? W + H + (X1 - p.x) : 2 * W + H + (p.z - Z0); }, corners: [number, number, number][] = [[W, X1, Z1], [W + H, X1, Z0], [2 * W + H, X0, Z0], [2 * (W + H), X0, Z1]], P = 2 * (W + H);
  return runs.filter((r) => r.length > 2).map((r) => { const a = at(r[r.length - 1]), z = at(r[0]), pts = [...r], road = r.map((_, i) => i + 1 < r.length); const e = z <= a ? z + P : z; for (const turn of [0, P]) for (const [d, x, y] of corners) if (d + turn > a && d + turn < e) { pts.push({ x, y: townY(y), z: y }); road.push(false); } return { pts, road }; });
}

// ------------------------------------------------------------------ floors that follow the slope
/** Keep the part of a polygon on one side of a line parallel to an axis. */
function half(p: P2[], axis: 0 | 1, v: number, above: boolean): P2[] {
  const out: P2[] = [], ins = (q: P2) => (above ? q[axis] >= v - 1e-6 : q[axis] <= v + 1e-6);
  p.forEach((a, i) => { const b = p[(i + 1) % p.length], ia = ins(a), ib = ins(b); if (ia) out.push(a); if (ia !== ib) { const t = (v - a[axis]) / (b[axis] - a[axis]); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); } });
  return out;
}
const area = (p: readonly P2[]) => { let s = 0; for (let i = 0, j = p.length - 1; i < p.length; j = i++) s += p[j][0] * p[i][1] - p[i][0] * p[j][1]; return -s / 2; };
export interface Hole { x0: number; x1: number; z0: number; z1: number }
/** Cut a polygon into tiles so that it can follow h(x, z), draw it and give it one collider. Holes are rectangles. */
export function floor(b: WorldBuilder, poly: readonly P2[], h: (x: number, z: number) => number, m: Mat | null, o: { cell?: number; holes?: Hole[]; surface?: SurfaceKind; skirt?: { pts: V3[]; idx: number[] } } = {}): void {
  const cell = o.cell ?? 16; let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const [x, z] of poly) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
  const hs = (o.holes ?? []).filter((q) => q.x1 > x0 && q.x0 < x1 && q.z1 > z0 && q.z0 < z1), cuts = (a: number, c: number, extra: number[]) => { const s = new Set<number>([a, c]); for (let v = Math.ceil(a / cell) * cell; v < c; v += cell) s.add(v); for (const e of extra) if (e > a && e < c) s.add(e); return [...s].sort((p, q) => p - q); };
  const xs = cuts(x0, x1, hs.flatMap((q) => [q.x0, q.x1])), zs = cuts(z0, z1, [...hs.flatMap((q) => [q.z0, q.z1]), 590, 648]), pts: V3[] = o.skirt?.pts ?? [], idx: number[] = o.skirt?.idx ?? [], key = new Map<string, number>();
  const id = (x: number, z: number) => { const k = `${Math.round(x * 100)}|${Math.round(z * 100)}`; let i = key.get(k); if (i === undefined) { i = pts.length; key.set(k, i); pts.push({ x, y: h(x, z), z }); } return i; };
  for (let i = 0; i + 1 < xs.length; i++) {
    const col = half(half([...poly], 0, xs[i], true), 0, xs[i + 1], false); if (col.length < 3) continue;
    for (let j = 0; j + 1 < zs.length; j++) {
      const mx = (xs[i] + xs[i + 1]) / 2, mz = (zs[j] + zs[j + 1]) / 2; if (hs.some((q) => mx > q.x0 && mx < q.x1 && mz > q.z0 && mz < q.z1)) continue;
      const c = half(half(col, 1, zs[j], true), 1, zs[j + 1], false).filter((p, k, l) => { const q = l[(k + l.length - 1) % l.length]; return Math.hypot(p[0] - q[0], p[1] - q[1]) > 0.02; }); if (c.length < 3 || Math.abs(area(c)) < 0.02) continue;
      const t = triangulate(c); for (const f of t) idx.push(id(...(c[f[0]] as [number, number])), id(...(c[f[1]] as [number, number])), id(...(c[f[2]] as [number, number])));
      if (m) { b.chunkAt(mx, mz); b.flat(c, (x, z) => h(x, z), m, { tris: t }); }
    }
  }
  if (idx.length) b.mesh(pts, idx, o.surface ?? 'concrete');
}

export interface Drive { x: number; z: number; r: number }
/** Kerb and pavement for one piece of land. */
function pave(b: WorldBuilder, pts: V3[], road: boolean[] | null, h: (x: number, z: number) => number, m: Mat, drives: Drive[], holes: Hole[]): void {
  const src: { p: P2; y: number; road: boolean }[] = []; pts.forEach((p, i) => { const q = pts[(i + 1) % pts.length], r = road ? road[i] : true, near = r && drives.some((d) => segDist([p.x, p.z], [q.x, q.z], d.x, d.z) < d.r + 2), l = Math.hypot(q.x - p.x, q.z - p.z), n = near ? Math.ceil(l / 1.6) : 1; for (let k = 0; k < n; k++) src.push({ p: [p.x + ((q.x - p.x) * k) / n, p.z + ((q.z - p.z) * k) / n], y: p.y + ((q.y - p.y) * k) / n, road: r }); });
  const n = src.length, foot = src.map((s) => s.p), on = (i: number) => src[i].road || src[(i + n - 1) % n].road, low = src.map((s) => drives.some((d) => Math.hypot(d.x - s.p[0], d.z - s.p[1]) < d.r)), top = inset(foot, (i) => (!on(i) ? 0.001 : low[i] ? 1.8 : 0.1)), back = inset(foot, (i) => (!on(i) ? 0.002 : low[i] ? 1.9 : 0.45)), P: V3[] = [], I: number[] = [];
  const yb = back.map(([x, z]) => h(x, z)), yt = src.map((s, i) => (on(i) ? s.y + KERB : yb[i]));
  // What one sees: a kerb stone that runs on through a dropped stretch, sunk to a lip of 3 cm, and behind it the paving that slopes up to the pavement, with a flare at each end.
  const kt = inset(foot, (i) => (!on(i) ? 0.001 : low[i] ? 0.06 : 0.1)), kb = inset(foot, (i) => (!on(i) ? 0.002 : low[i] ? 0.4 : 0.45)), yk = src.map((s, i) => (on(i) ? s.y + (low[i] ? 0.03 : KERB) : yb[i])); let run = 0;
  for (let i = 0; i < n; i++) {
    const k = (i + 1) % n, len = Math.hypot(foot[k][0] - foot[i][0], foot[k][1] - foot[i][1]), u0 = run / 4, u1 = (run += len) / 4; if (!src[i].road) continue; const V = (p: P2, y: number): V3 => ({ x: p[0], y, z: p[1] }), a = V(foot[i], src[i].y - 0.02), c = V(foot[k], src[k].y - 0.02), ta = V(top[i], yt[i]), tc = V(top[k], yt[k]), ba = V(back[i], yb[i]), bc = V(back[k], yb[k]), j = P.length;
    b.chunkAt((a.x + c.x) / 2, (a.z + c.z) / 2); P.push(a, c, tc, ta, bc, ba); I.push(j, j + 1, j + 2, j, j + 2, j + 3, j + 3, j + 2, j + 4, j + 3, j + 4, j + 5);
    const A = V(kt[i], yk[i]), C = V(kt[k], yk[k]), D = low[i] ? V(kb[i], yk[i]) : ba, E = low[k] ? V(kb[k], yk[k]) : bc; b.quad(a, c, C, A, Look.kerb, u0, 0, u1, 0.05, 0.5, 0.95); b.quad(A, C, E, D, Look.kerb, u0, 0.05, u1, 0.14);
    if (low[i] || low[k]) { const G = (p: V3): [number, number] => [p.x / m.us, p.z / m.vs], S = b['sink'](m.variant), q = [D, E, bc, ba], f = q.map((p) => { const [u, v] = G(p); return b.vert(S, p.x, p.y, p.z, 0, 1, 0, u, v, m, 1); }); b.tri(S, f[0], f[1], f[2]); b.tri(S, f[0], f[2], f[3]); }
  }
  floor(b, back, h, m, { holes, skirt: { pts: P, idx: I } }); b.ground(back, h);
}

/** The planted strip in the middle of the boulevard: green where somebody waters it, straw and bare earth elsewhere, with a frayed edge. */
export function middle(b: WorldBuilder, pts: readonly V3[]): void {
  const L = lengthOf(pts), n = Math.ceil((L - 8) / 4), G = mat(0x7d6d50, { col2: 0x64723f, layer: 15, us: 3.1, vs: 3.1, variant: 'road' }), wave = (q: number, k: number): number => Math.sin(q * 0.23 + k) * 0.5 + Math.sin(q * 0.61 + k * 2.3) * 0.3 + Math.sin(q * 1.7 + k * 5.1) * 0.2, mix = (a: number, c: number, t: number): number => { const f = (s: number): number => Math.round(((a >> s) & 255) * (1 - t) + ((c >> s) & 255) * t) << s; return f(16) | f(8) | f(0); };
  for (let i = 0; i < n; i++) {
    const row = (j: number): [V3, Mat][] => { const q = 4 + ((L - 8) * j) / n, { p, d } = along(pts as V3[], q); return [-1, -0.62, 0.62, 1].map((k, e) => { const edge = Math.abs(k) === 1, o = k * (edge ? 1.2 + 0.16 * wave(q * 2.1, e * 3) : 1), bare = Math.max(0, Math.min(1, (edge ? 0.72 : 0.2) + 0.55 * wave(q, e * 1.9))); return [{ x: p.x - d.z * o, y: p.y + (edge ? 0.026 : 0.05), z: p.z + d.x * o }, withMat(G, { col: mix(0x7d6d50, 0x96866a, bare), col2: mix(0x5f6d3c, 0x9a8a66, bare) })]; }); };
    const A = row(i), C = row(i + 1); b.chunkAt(A[1][0].x, A[1][0].z); const S = b['sink']('road'), v = (([p, m]: [V3, Mat]): number => b.vert(S, p.x, p.y, p.z, 0, 1, 0, p.x / m.us, p.z / m.vs, m, 1)), a = A.map(v), c = C.map(v);
    for (let k = 0; k < 3; k++) { b.tri(S, a[k], a[k + 1], c[k + 1]); b.tri(S, a[k], c[k + 1], c[k]); }
  }
}
// ------------------------------------------------------------------ everything together
export interface GroundOpts { pave: (cx: number, cz: number) => Mat; drives: Drive[]; holes: Hole[]; rnd: () => number }
/** Sand the wind has blown over the edges of the coast road. */ const DUNE: Mat = { ...Look.asphalt, col: 0xa8987c, col2: 0x84745a, layer: 37, us: 2.6, vs: 2.6, gloss: 0.04 };
/** Streets with paint, kerbs, pavements and all colliders of the town floor. Returns the blocks (closed ones only). */
export function groundwork(b: WorldBuilder, g: LaneGraph, o: GroundOpts): P2[][] {
  const wood = (r: string) => r === 'cpierw' || r === 'cpiere'; paveRoads(b, g, { rnd: o.rnd, only: (r) => MINE.has(r) && !wood(r), node: (n) => n.startsWith('c') && !n.startsWith('cp'), dry: (x, z) => !inTown(x, z) });
  // outside the town there is no kerb: the road ends in the dunes, not in a knife cut
  for (const s of g.segments) if (MINE.has(s.road) && !wood(s.road)) { const skip: [number, number][] = []; let q = 0; for (let i = 0; i + 1 < s.pts.length; i++) { const p = s.pts[i], c = s.pts[i + 1], l = Math.hypot(c.x - p.x, c.z - p.z); if (inTown(p.x, p.z, 4) || inTown(c.x, c.z, 4)) skip.push([q, q + l]); q += l; } for (const side of [1, -1] as const) verge(b, s.pts, s.halfWidth, side, s.index, DUNE, { out: 1.7, skip, soft: 0x5a564e }); }
  const H = (_x: number, z: number) => townY(z) + KERB, blocks: P2[][] = [];
  for (const s of g.segments) if (MINE.has(s.road) && !wood(s.road)) roadBody(b, s);
  for (const j of g.junctions) if (isMine(j) && j.node !== 'cpG' && j.node !== 'cpS') { const p = j.outline.map((q) => [q.x, q.z] as P2), t = triangulate(p); b.mesh(j.outline.map((q) => ({ x: q.x, y: j.pos.y, z: q.z })), t.flat(), 'asphalt'); b.ground(p, j.pos.y, true); }
  for (const e of traceEdges(g)) {
    if (e.closed) { const p = e.pts.map((q) => [q.x, q.z] as P2); if (p.every(([, z]) => z > 800)) continue; let cx = 0, cz = 0; for (const [x, z] of p) { cx += x / p.length; cz += z / p.length; } blocks.push(p); pave(b, e.pts, null, H, o.pave(cx, cz), o.drives, o.holes); }
    else for (const r of closeUp(e.pts)) { if (r.pts.every((q) => q.z > 776)) continue; let cx = 0, cz = 0; for (const q of r.pts) { cx += q.x / r.pts.length; cz += q.z / r.pts.length; } pave(b, r.pts, r.road, H, o.pave(cx, cz), o.drives, o.holes); }
  }
  return blocks;
}
/** Collider and height patch of one road, inside the town only. */
function roadBody(b: WorldBuilder, s: RoadSegment): void {
  const L = offsetLine(s.pts, -s.halfWidth), R = offsetLine(s.pts, s.halfWidth), P: V3[] = [], I: number[] = [];
  for (let i = 0; i + 1 < s.pts.length; i++) {
    const a = s.pts[i], c = s.pts[i + 1]; if (!inTown(a.x, a.z, 6) && !inTown(c.x, c.z, 6)) continue; const k = P.length; P.push(L[i], R[i], R[i + 1], L[i + 1]); I.push(k, k + 1, k + 2, k, k + 2, k + 3);
    const dx = c.x - a.x, dz = c.z - a.z, q = dx * dx + dz * dz || 1; b.ground([[L[i].x, L[i].z], [R[i].x, R[i].z], [R[i + 1].x, R[i + 1].z], [L[i + 1].x, L[i + 1].z]], (x, z) => a.y + (c.y - a.y) * Math.min(1, Math.max(0, ((x - a.x) * dx + (z - a.z) * dz) / q)), true);
  }
  if (I.length) b.mesh(P, I, 'asphalt');
}
