/**
 * ROADS: turns a lane graph into asphalt, paint, kerbs, pavements and street furniture, for any road network.
 *
 *   const net = streetNet(graph, bounds)          // blocks = land between the roads, traced from the graph
 *   paveRoads(b, graph)                            // asphalt, lines, zebras, arrows, manholes, drains
 *   paveBlock(b, net.blocks[i], { ... })           // kerbs + pavement + colliders, with holes for plazas and yards
 *   deck(b, { pts, halfWidth, ... })               // raised road: slab, barriers, lamps, supports, colliders
 */
import type { V3 } from '../core/types';
import { clamp, headingOf } from '../core/math';
import { area2, inPoly, inset, triangulate, type Mat, type P2, type WorldBuilder, withMat, segDist } from './builder';
import { offsetLine, reversed, type Junction, type LaneGraph, type RoadPt, type RoadSegment } from './lanes';
import { Look, Marks, type AtlasRect } from './districts/looks';

export const KERB = 0.14;

// ------------------------------------------------------------------ tracing the land between roads
export interface Block { pts: P2[]; outer: boolean; cx: number; cz: number }
/** Kerb corner between arm i (its left edge) and arm i + 1 (its right edge). */
export function corners(j: Junction): P2[][] {
  const o = j.outline, n = j.arms.length, out: P2[][] = []; let k = 0;
  const same = (a: V3, b: V3) => Math.abs(a.x - b.x) + Math.abs(a.z - b.z) < 1e-4;
  for (let i = 0; i < n; i++) {
    k += 1; const c: P2[] = [[o[k].x, o[k].z]]; k++;
    const next = j.arms[(i + 1) % n].right;
    while (k < o.length && !same(o[k], next)) { c.push([o[k].x, o[k].z]); k++; }
    c.push([next.x, next.z]); out.push(c); if (k + 1 < o.length && same(o[k + 1], next)) k++; // a short corner ends exactly in the next mouth: that point is there twice
  }
  return out;
}
/** All land areas enclosed by the roads. The outer one is a clockwise loop around everything: land lies outside it. */
export function traceBlocks(g: LaneGraph): Block[] {
  const cor = g.junctions.map(corners), seen = new Set<string>(), out: Block[] = [];
  for (const j0 of g.junctions) for (let i0 = 0; i0 < j0.arms.length; i0++) {
    if (seen.has(`${j0.index}|${i0}`)) continue;
    const pts: P2[] = []; let j = j0, i = i0;
    for (let guard = 0; guard < 500 && !seen.has(`${j.index}|${i}`); guard++) {
      seen.add(`${j.index}|${i}`); pts.push(...[...cor[j.index][i]].reverse());
      const arm = j.arms[i], s = g.segments[arm.segment], line = arm.end === 'from' ? s.pts : [...s.pts].reverse(), side = offsetLine(line, -s.halfWidth);
      for (let k = 1; k < side.length - 1; k++) pts.push([side[k].x, side[k].z]);
      const far = g.junctions[arm.end === 'from' ? s.toJunction : s.fromJunction], a = far.arms.findIndex((q) => q.segment === s.index && q.end !== arm.end);
      j = far; i = (a + far.arms.length - 1) % far.arms.length;
    }
    const clean = pts.filter((p, k) => { const q = pts[(k + pts.length - 1) % pts.length]; return Math.hypot(p[0] - q[0], p[1] - q[1]) > 0.05; });
    let cx = 0, cz = 0; for (const [x, z] of clean) { cx += x / clean.length; cz += z / clean.length; }
    out.push({ pts: clean, outer: area2(clean) > 0, cx, cz });
  }
  return out;
}

// ------------------------------------------------------------------ asphalt and paint
const lift = (p: V3, y: number): V3 => ({ x: p.x, y: p.y + y, z: p.z });
/** Point and direction at s metres along a line. */
export function along(pts: readonly RoadPt[], s: number): { p: V3; d: V3; /** lean: rise per metre to the right */ b: number } {
  let i = 0, r = s; for (; i < pts.length - 2; i++) { const l = Math.hypot(pts[i + 1].x - pts[i].x, pts[i + 1].z - pts[i].z); if (r <= l) break; r -= l; }
  const a = pts[i], b = pts[i + 1], l = Math.hypot(b.x - a.x, b.z - a.z) || 1, t = r / l; return { p: { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t }, d: { x: (b.x - a.x) / l, y: (b.y - a.y) / l, z: (b.z - a.z) / l }, b: (a.b ?? 0) + ((b.b ?? 0) - (a.b ?? 0)) * t };
}
export const lengthOf = (p: readonly V3[]): number => { let l = 0; for (let i = 1; i < p.length; i++) l += Math.hypot(p[i].x - p[i - 1].x, p[i].z - p[i - 1].z); return l; };
/** Indices of the points a line needs: on straight, level stretches one every 40 m will do. `off` = metres sideways nobody notices; up and down only a third of it, or paint would sink into the asphalt. */
export function lean(p: readonly V3[], off = 0.012, far = 40): number[] {
  const out = [0], n = p.length; let a = 0; for (let i = 1; i < n; i++) {
    if (i === n - 1) { out.push(i); break; } const A = p[a], B = p[i + 1], dx = B.x - A.x, dy = B.y - A.y, dz = B.z - A.z, l = Math.hypot(dx, dz); let ok = l < far; for (let k = a + 1; ok && k <= i; k++) { const q = p[k], t = ((q.x - A.x) * dx + (q.z - A.z) * dz) / (l * l || 1); ok = Math.abs((q.x - A.x) * dz - (q.z - A.z) * dx) / (l || 1) < off && Math.abs(q.y - A.y - dy * t) < off * 0.35; }
    if (!ok) { out.push(i); a = i; }
  } return out;
}
/** Painted stripe between s0 and s1 at `off` metres right of the line. */
export function stripe(b: WorldBuilder, pts: readonly V3[], off: number, s0: number, s1: number, w: number, m: Mat, step = 9): void {
  const n = Math.max(1, Math.ceil((s1 - s0) / step)), L: V3[] = [], R: V3[] = [];
  for (let i = 0; i <= n; i++) { const { p, d, b: k } = along(pts, s0 + ((s1 - s0) * i) / n); L.push({ x: p.x - d.z * (off - w / 2), y: p.y + 0.015 + k * (off - w / 2), z: p.z + d.x * (off - w / 2) }); R.push({ x: p.x - d.z * (off + w / 2), y: p.y + 0.015 + k * (off + w / 2), z: p.z + d.x * (off + w / 2) }); }
  const keep = L.length > 2 ? lean(L) : null, cut = (l: V3[]): V3[] => (keep ? keep.map((i) => l[i]) : l); b.chunkAt(L[0].x, L[0].z); b.strip(cut(L), cut(R), m);
}
/** Decal from the markings atlas: centre, size, `h` = heading of its top edge. */
export function decal(b: WorldBuilder, x: number, z: number, y: number, w: number, l: number, h: number, m: Mat, r: AtlasRect): void {
  const fx = -Math.sin(h), fz = -Math.cos(h), rx = -fz, rz = fx, P = (a: number, c: number) => ({ x: x + rx * a * w / 2 + fx * c * l / 2, y: y + 0.02, z: z + rz * a * w / 2 + fz * c * l / 2 });
  b.chunkAt(x, z); b.quad(P(-1, -1), P(1, -1), P(1, 1), P(-1, 1), m, r[0], r[1], r[2], r[3]);
}
/** Road surface with darker gutters. */
export function ribbon(b: WorldBuilder, pts: readonly V3[], hw: number, m: Mat, y = 0, gutter = true): void {
  const cols = gutter ? [-hw, -hw + 1.6, 0, hw - 1.6, hw] : [-hw, 0, hw], ao = gutter ? [0.55, 1, 1, 1, 0.55] : [1, 1, 1], whole = cols.map((c) => offsetLine(pts as V3[], c).map((p) => lift(p, y))), keep = [...new Set([...lean(whole[0]), ...lean(whole[whole.length - 1])])].sort((p, q) => p - q), lines = whole.map((l) => keep.map((i) => l[i]));
  // cut into runs so every piece lands in its own chunk
  for (let i = 0; i + 1 < keep.length; i++) { const p = pts[keep[i]], q = pts[keep[i + 1]]; b.chunkAt((p.x + q.x) / 2, (p.z + q.z) / 2); for (let c = 0; c + 1 < cols.length; c++) b.strip([lines[c][i], lines[c][i + 1]], [lines[c + 1][i], lines[c + 1][i + 1]], m, { aoL: ao[c], aoR: ao[c + 1] }); }
}
/** `only`: draw just these segments and junctions (a district draws its own part of the joined map). */
export function paveRoads(b: WorldBuilder, g: LaneGraph, o: { noPaint?: Set<string>; rnd: () => number; only?: (road: string) => boolean; node?: (id: string) => boolean }): void {
  for (const s of g.segments) { if (o.only && !o.only(s.road)) continue; ribbon(b, s.pts, s.halfWidth, Look.asphalt); if (!o.noPaint?.has(s.road)) paint(b, g, s, o.rnd); }
  for (const j of g.junctions) {
    if (o.node ? !o.node(j.node) : o.only && !j.arms.every((a) => o.only!(g.segments[a.segment].road))) continue;
    b.chunkAt(j.pos.x, j.pos.z); const p = j.outline.map((q) => [q.x, q.z] as P2), hy = new Map(j.outline.map((q) => [q.x * 7919 + q.z, q.y]));
    b.flat(p, (x, z) => hy.get(x * 7919 + z) ?? j.pos.y, Look.asphalt, { ao: (x, z) => (j.arms.some((a) => Math.hypot(a.left.x - x, a.left.z - z) < 0.1 || Math.hypot(a.right.x - x, a.right.z - z) < 0.1) ? 0.6 : 0.78) });
    if (j.kind === 'junction') for (const a of j.arms) zebra(b, a.pos, a.dir, a.halfWidth);
    if (j.arms.length >= 3) { decal(b, j.pos.x + 3.1, j.pos.z - 2.2, j.pos.y, 1.3, 1.3, 0.4, Look.marks, Marks.manhole); decal(b, j.pos.x - 4.4, j.pos.z + 4.9, j.pos.y, 1.2, 1.2, 1.4, Look.marks, Marks.manhole); }
  }
}
/** Crossing just inside the junction, in front of the stop line. dir points out of the junction. */
function zebra(b: WorldBuilder, pos: V3, dir: V3, hw: number): void {
  const n = Math.max(1, Math.round((hw * 2 - 1) / 5)), w = (hw * 2 - 1) / n, rx = -dir.z, rz = dir.x, d0 = -0.9, d1 = -4.1, r = Marks.zebra; b.chunkAt(pos.x, pos.z);
  const P = (a: number, d: number): V3 => ({ x: pos.x + rx * a + dir.x * d, y: pos.y + 0.018, z: pos.z + rz * a + dir.z * d });
  for (let i = 0; i < n; i++) { const a = -hw + 0.5 + i * w; b.quad(P(a, d1), P(a + w, d1), P(a + w, d0), P(a, d0), Look.marks, r[0], r[1], r[2], r[3]); }
}
function paint(b: WorldBuilder, g: LaneGraph, s: RoadSegment, rnd: () => number): void {
  const L = lengthOf(s.pts), W = (s.lanesFwd + s.lanesBack) * s.laneWidth + s.median, e = W / 2, dv = s.divider;
  if (L < 6) return;
  if (s.lanesBack) for (const k of [-1, 1]) stripe(b, s.pts, dv + k * (s.median / 2 + 0.17), 0, L, 0.15, Look.paintYellow);
  for (const [n, sg] of [[s.lanesFwd, 1], [s.lanesBack, -1]] as const) for (let i = 1; i < n; i++) for (let q = 2; q + 3 < L; q += 8) stripe(b, s.pts, dv + sg * (s.median / 2 + i * s.laneWidth), q, q + 3.4, 0.2, Look.paintWhite);
  for (const k of [-1, 1]) if (s.lanesBack || k > 0 || true) stripe(b, s.pts, k * (e + 0.15), 0, L, 0.24, Look.paintWhite); /* wide enough to stay a line far ahead */
  const from = g.junctions[s.fromJunction], to = g.junctions[s.toJunction];
  // stop lines across the lanes that arrive, and arrows before them
  for (const [j, fwd] of [[to, true], [from, false]] as const) {
    if (!j || j.kind !== 'junction') continue; const n = fwd ? s.lanesFwd : s.lanesBack; if (!n) continue;
    const line = fwd ? s.pts : reversed(s.pts), dvv = fwd ? dv : -dv, a = along(line, L - 0.3), r0 = dvv + s.median / 2 + 0.3, r1 = dvv + s.median / 2 + n * s.laneWidth;
    const P = (off: number, d: number): V3 => ({ x: a.p.x - a.d.z * off + a.d.x * d, y: a.p.y + 0.016 + a.b * off, z: a.p.z + a.d.x * off + a.d.z * d }); b.chunkAt(a.p.x, a.p.z);
    { const k = Marks.stop, m = Math.max(1, Math.round((r1 - r0) / 4)), w = (r1 - r0) / m; for (let i = 0; i < m; i++) b.quad(P(r0 + i * w, -0.6), P(r0 + (i + 1) * w, -0.6), P(r0 + (i + 1) * w, 0), P(r0 + i * w, 0), Look.marks, k[0], k[1], k[2], k[3]); }
    if (L > 34) for (let i = 0; i < n; i++) { const q = along(line, L - 11), off = dvv + s.median / 2 + (i + 0.5) * s.laneWidth; decal(b, q.p.x - q.d.z * off, q.p.z + q.d.x * off, q.p.y + q.b * off, 1.7, 5, headingOf(q.d.x, q.d.z), Look.marks, n === 1 ? Marks.arrowUp : i === 0 ? Marks.arrowLeft : i === n - 1 ? Marks.arrowRight : Marks.arrowUp); }
  }
  // manholes and drains
  for (let q = 14 + rnd() * 8; q < L - 8; q += 26 + rnd() * 16) { const a = along(s.pts, q), off = (rnd() - 0.5) * W * 0.8; decal(b, a.p.x - a.d.z * off, a.p.z + a.d.x * off, a.p.y + a.b * off, 1.15, 1.15, rnd() * 3, Look.marks, Marks.manhole); }
  for (let q = 9; q < L - 5; q += 21) for (const k of [-1, 1]) { const a = along(s.pts, q + (k > 0 ? 7 : 0)); const off = k * (s.halfWidth - 0.42); decal(b, a.p.x - a.d.z * off, a.p.z + a.d.x * off, a.p.y + a.b * off, 0.62, 1.5, headingOf(a.d.x, a.d.z), Look.marks, Marks.drain); }
}

// ------------------------------------------------------------------ pavements
export interface Zone { pts: P2[]; mat: Mat; y?: number; surface?: 'concrete' | 'dirt' | 'asphalt' | 'grass' | 'wood'; /** Do not draw or collide: the caller builds its own floor. */ open?: boolean }
export interface PaveOpts { pave?: Mat; zones?: Zone[]; /** Lowered kerbs: x, z, radius. */ drives?: [number, number, number][]; bounds?: { minX: number; maxX: number; minZ: number; maxZ: number } }
/** Kerb stones, pavement and yard floors for one block, with one collider mesh. */
export function paveBlock(b: WorldBuilder, blk: Block, o: PaveOpts = {}): void {
  const drives = o.drives ?? [], near = (x: number, z: number) => drives.some((d) => Math.hypot(d[0] - x, d[1] - z) < d[2]);
  // finer points where a kerb is lowered
  const src: P2[] = []; blk.pts.forEach((p, i) => { const q = blk.pts[(i + 1) % blk.pts.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]); src.push(p); const mx = drives.some((d) => segDist(p, q, d[0], d[1]) < d[2] + 2); const n = mx ? Math.ceil(l / 1.5) : 1; for (let k = 1; k < n; k++) src.push([p[0] + ((q[0] - p[0]) * k) / n, p[1] + ((q[1] - p[1]) * k) / n]); });
  const n = src.length, low = src.map(([x, z]) => near(x, z)), top = inset(src, (i) => (low[i] ? 1.7 : 0.1)), back = inset(src, (i) => (low[i] ? 1.75 : 0.42)), pave = o.pave ?? Look.pavement, y = KERB;
  for (let i = 0; i < n; i++) {
    const k = (i + 1) % n, a = src[i], c = src[k], ta = top[i], tc = top[k], ba = back[i], bc = back[k]; b.chunkAt((a[0] + c[0]) / 2, (a[1] + c[1]) / 2);
    if (low[i] || low[k]) { const q = (p: P2, h: number): V3 => ({ x: p[0], y: h, z: p[1] }); b.strip([q(ta, y), q(tc, y)], [q(a, -0.01), q(c, -0.01)], pave, { aoL: 1, aoR: 0.75 }); b.strip([q(ba, y), q(bc, y)], [q(ta, y), q(tc, y)], pave); continue; }
    const u0 = a[0] / 2 + a[1] / 2, u1 = c[0] / 2 + c[1] / 2;
    b.quad({ x: a[0], y: -0.01, z: a[1] }, { x: c[0], y: -0.01, z: c[1] }, { x: tc[0], y, z: tc[1] }, { x: ta[0], y, z: ta[1] }, Look.kerb, u0, 0, u1, 0.1, 0.5, 0.95);
    b.quad({ x: ta[0], y, z: ta[1] }, { x: tc[0], y, z: tc[1] }, { x: bc[0], y, z: bc[1] }, { x: ba[0], y, z: ba[1] }, Look.kerb, u0, 0.1, u1, 0.3);
  }
  const zones = (o.zones ?? []).map((z) => ({ ...z, pts: z.pts })), B = o.bounds, ring: P2[] = blk.outer && B ? [[B.minX, B.maxZ], [B.maxX, B.maxZ], [B.maxX, B.minZ], [B.minX, B.minZ]] : back, holes = [...(blk.outer && B ? [back] : []), ...zones.map((z) => z.pts)];
  // split the ground over chunks by the centre of each triangle
  const all = holes.length ? ring.concat(...holes) : ring, tris = triangulate(ring, holes.length ? holes : undefined);
  flatTris(b, all, tris, y, pave);
  const pts: V3[] = src.map(([x, z]) => ({ x, y: -0.02, z })), idx: number[] = []; for (const [x, z] of top) pts.push({ x, y, z }); for (const [x, z] of back) pts.push({ x, y, z });
  for (let i = 0; i < n; i++) { const k = (i + 1) % n; idx.push(i, k, n + k, i, n + k, n + i, n + i, n + k, 2 * n + k, n + i, 2 * n + k, 2 * n + i); }
  const base = pts.length; for (const [x, z] of all) pts.push({ x, y, z }); for (const t of tris) idx.push(base + t[0], base + t[1], base + t[2]);
  b.mesh(pts, idx, 'concrete');
  if (blk.outer && B) b.ground([...ring, ring[0], ...src, src[0]], y); else b.ground(src, y);
  for (const z of zones) {
    if (z.open) continue; const t = triangulate(z.pts), zy = z.y ?? y; flatTris(b, z.pts, t, zy, z.mat);
    const vp: V3[] = z.pts.map(([x, q]) => ({ x, y: zy, z: q })); b.mesh(vp, t.flat(), z.surface ?? 'concrete'); if (zy > y) b.ground(z.pts, zy);
  }
}
/** Flat triangles, large ones cut to about 24 m so lamp light and haze shade well and chunks stay small. */
export function flatTris(b: WorldBuilder, pts: readonly P2[], tris: readonly number[][], y: number, m: Mat): void {
  const emit = (p: P2, q: P2, r: P2, depth: number): void => {
    const a = Math.hypot(p[0] - q[0], p[1] - q[1]), c = Math.hypot(q[0] - r[0], q[1] - r[1]), d = Math.hypot(r[0] - p[0], r[1] - p[1]), l = Math.max(a, c, d);
    if (l > 150 && depth < 5) { const mid = (u: P2, v: P2): P2 => [(u[0] + v[0]) / 2, (u[1] + v[1]) / 2]; if (l === a) { const k = mid(p, q); emit(p, k, r, depth + 1); emit(k, q, r, depth + 1); } else if (l === c) { const k = mid(q, r); emit(p, q, k, depth + 1); emit(p, k, r, depth + 1); } else { const k = mid(r, p); emit(p, q, k, depth + 1); emit(k, q, r, depth + 1); } return; }
    b.chunkAt((p[0] + q[0] + r[0]) / 3, (p[1] + q[1] + r[1]) / 3); b.flat([p, q, r], y, m, { tris: ONE });
  };
  for (const t of tris) emit(pts[t[0]], pts[t[1]], pts[t[2]], 0);
}
const ONE = [[0, 1, 2]];

// ------------------------------------------------------------------ things beside the road
/** Calls f along both (or one) kerbs: position on the pavement, heading facing the road, distance along the segment. */
export function curbside(s: RoadSegment, side: 1 | -1, spacing: number, back: number, f: (x: number, z: number, heading: number, s: number, i: number) => void, start = spacing / 2, margin = 2): void {
  const L = lengthOf(s.pts); let i = 0;
  for (let q = start; q < L - margin; q += spacing) { const { p, d } = along(s.pts, q), off = side * (s.halfWidth + back), nx = -d.z, nz = d.x; f(p.x + nx * off, p.z + nz * off, headingOf(-nx * side, -nz * side), q, i++); }
}

// ------------------------------------------------------------------ raised roads
export interface DeckOpts {
  pts: V3[]; halfWidth: number;
  /** Slab thickness. */ thick?: number;
  /** Barrier on the left / right side: ranges along the deck (metres) where it is left out. */ gapsL?: [number, number][]; gapsR?: [number, number][]; noL?: boolean; noR?: boolean;
  /** Ground height for supports and the solid ramp part: a number, or a function (b.groundY) on hilly land. */ ground?: number | ((x: number, z: number) => number);
  /** Columns every this many metres where the deck is above `clear` metres. 0 = none. */ columns?: number;
  /** Skip a column here (roads below). */ keep?: (x: number, z: number) => boolean;
  neon?: Mat; lanes?: number; paint?: boolean; solidBelow?: number; startCap?: boolean; endCap?: boolean;
}
/** Slab with bevelled fascia, concrete barriers with a light strip, columns with cross heads. */
export function deck(b: WorldBuilder, o: DeckOpts): void {
  const p = o.pts, hw = o.halfWidth, th = o.thick ?? 1.1, gf = o.ground, G = typeof gf === 'function' ? (q: { x: number; z: number }) => gf(q.x, q.z) : () => gf ?? KERB, below = o.solidBelow ?? 3.2, n = p.length, bw = 0.45, bh = 0.95;
  const L = offsetLine(p, -hw), R = offsetLine(p, hw), Lu = offsetLine(p, -hw + 1.5), Ru = offsetLine(p, hw - 1.5); let s = 0;
  const inGap = (q: number, gaps?: [number, number][]) => !!gaps?.some(([a, c]) => q >= a && q <= c);
  ribbon(b, p, hw, Look.deckRoad, 0, true);
  const bot = (q: V3) => (q.y - G(q) < below ? G(q) - 0.05 : q.y - th), P: V3[] = [], I: number[] = [];
  for (let i = 0; i < n; i++) P.push(L[i], R[i]);
  for (let i = 0; i + 1 < n; i++) {
    const a = p[i], c = p[i + 1], l = Math.hypot(c.x - a.x, c.z - a.z); b.chunkAt((a.x + c.x) / 2, (a.z + c.z) / 2);
    const k = i * 2; I.push(k, k + 1, k + 3, k, k + 3, k + 2);
    const low = a.y - G(a) < below || c.y - G(c) < below, m = Look.deckSide;
    for (const [E, U, sg] of [[L, Lu, -1], [R, Ru, 1]] as const) {
      const e0 = E[i], e1 = E[i + 1], y0 = low ? Math.min(G(e0) - 0.05, e0.y - 0.02) : bot(e0), y1 = low ? Math.min(G(e1) - 0.05, e1.y - 0.02) : bot(e1);
      const A = { x: e0.x, y: y0, z: e0.z }, B = { x: e1.x, y: y1, z: e1.z }, u0 = s / m.us, u1 = (s + l) / m.us;
      // fascia, seen from outside
      if (sg > 0) b.quad(A, B, e1, e0, m, u0, 0, u1, (e0.y - y0) / m.vs, 0.5, 1); else b.quad(B, A, e0, e1, m, u1, 0, u0, (e0.y - y0) / m.vs, 0.5, 1);
      if (!low) { const a2 = { x: U[i].x, y: bot(e0) - 0.35, z: U[i].z }, b2 = { x: U[i + 1].x, y: bot(e1) - 0.35, z: U[i + 1].z }; if (sg > 0) b.quad(a2, b2, B, A, m, u0, 0, u1, 0.4, 0.3, 0.45); else b.quad(b2, a2, A, B, m, u1, 0, u0, 0.4, 0.3, 0.45); }
      const mid = s + l / 2, off = sg < 0 ? o.noL || inGap(mid, o.gapsL) : o.noR || inGap(mid, o.gapsR);
      if (!off) {
        const nx = (E[i].x - p[i].x) / hw, nz = (E[i].z - p[i].z) / hw, mx = (E[i + 1].x - p[i + 1].x) / hw, mz = (E[i + 1].z - p[i + 1].z) / hw, bm = Look.barrier;
        const pt = (j: 0 | 1, d: number, y: number): V3 => (j ? { x: e1.x - mx * d, y: e1.y + y, z: e1.z - mz * d } : { x: e0.x - nx * d, y: e0.y + y, z: e0.z - nz * d });
        const face = (d0: number, h0: number, d1: number, h1: number, mt: Mat, a0: number, a1: number) => { const q = [pt(0, d0, h0), pt(1, d0, h0), pt(1, d1, h1), pt(0, d1, h1)]; if (sg > 0) b.quad(q[1], q[0], q[3], q[2], mt, u1, h0 / mt.vs, u0, h1 / mt.vs, a0, a1); else b.quad(q[0], q[1], q[2], q[3], mt, u0, h0 / mt.vs, u1, h1 / mt.vs, a0, a1); };
        face(bw + 0.12, 0, bw - 0.05, 0.3, bm, 0.5, 0.9); face(bw - 0.05, 0.3, bw - 0.12, bh, bm, 0.9, 1); face(bw - 0.12, bh, 0, bh, bm, 1, 1);
        { const q = [pt(0, 0, 0), pt(1, 0, 0), pt(1, 0, bh), pt(0, 0, bh)]; if (sg > 0) b.quad(q[0], q[1], q[2], q[3], bm, u0, 0, u1, bh / bm.vs); else b.quad(q[1], q[0], q[3], q[2], bm, u1, 0, u0, bh / bm.vs); }
        if (o.neon) { const q0 = pt(0, -0.06, -0.25), q1 = pt(1, -0.06, -0.25); b.beam(q0.x, q0.y, q0.z, q1.x, q1.y, q1.z, 0.12, o.neon); }
        // collider: a thin box along the barrier
        const c0 = pt(0, bw / 2, 0), c1 = pt(1, bw / 2, 0), len = Math.hypot(c1.x - c0.x, c1.y - c0.y, c1.z - c0.z), h = headingOf(c1.x - c0.x, c1.z - c0.z), pitch = Math.asin(clamp((c1.y - c0.y) / (len || 1), -1, 1));
        b.at((c0.x + c1.x) / 2, (c0.y + c1.y) / 2, (c0.z + c1.z) / 2, h, () => b.solid(0, 0.55, 0, bw / 2, 0.75, len / 2 + 0.1, 'wall'), pitch);
      }
    }
    if (!low) { const a2 = Lu[i], b2 = Ru[i], c2 = Ru[i + 1], d2 = Lu[i + 1], y0 = bot(p[i]) - 0.35, y1 = bot(p[i + 1]) - 0.35; b.quad({ x: d2.x, y: y1, z: d2.z }, { x: c2.x, y: y1, z: c2.z }, { x: b2.x, y: y0, z: b2.z }, { x: a2.x, y: y0, z: a2.z }, Look.deckSide, 0, 0, (hw * 2) / 4, l / 4, 0.35, 0.35); }
    if (low) { // solid embankment
      b.hull([L[i], R[i], L[i + 1], R[i + 1]].flatMap((q) => [{ x: q.x, y: q.y - 0.02, z: q.z }, { x: q.x, y: Math.min(G(q), q.y) - 0.6, z: q.z }]), 'asphalt');
    }
    s += l;
  }
  // top surface and underside as one mesh each
  b.mesh(P, I, 'asphalt');
  const U = P.map((q) => ({ x: q.x, y: q.y - th, z: q.z })), J: number[] = []; for (let i = 0; i + 1 < n; i++) if (p[i].y - G(p[i]) >= below && p[i + 1].y - G(p[i + 1]) >= below) { const k = i * 2; J.push(k, k + 3, k + 1, k, k + 2, k + 3); }
  if (J.length) b.mesh(U, J, 'concrete');
  for (const [cap, i, sg] of [[o.startCap, 0, 1], [o.endCap, n - 1, -1]] as const) if (cap) { // broken or closed end of the slab
    const a = L[i], c = R[i], y0 = bot(p[i]) - 0.2; b.chunkAt(p[i].x, p[i].z); const A = { x: a.x, y: y0, z: a.z }, C = { x: c.x, y: y0, z: c.z }; if (sg > 0) b.quad(A, C, c, a, Look.deckSide, 0, 0, hw / 2, 0.5, 0.4, 0.8); else b.quad(C, A, a, c, Look.deckSide, 0, 0, hw / 2, 0.5, 0.4, 0.8);
    b.hull([a, c].flatMap((q) => [0, 1].flatMap((t) => { const d = along(p, i ? lengthOf(p) - 0.4 * t : 0.4 * t).p, o2 = { x: d.x - p[i].x, z: d.z - p[i].z }; return [{ x: q.x + o2.x, y: q.y - 0.06, z: q.z + o2.z }, { x: q.x + o2.x, y: q.y - th, z: q.z + o2.z }]; })), 'concrete');
  }
  if (o.columns) { let q = o.columns / 2; const T = lengthOf(p); for (; q < T; q += o.columns) { const { p: c, d } = along(p, q); if (c.y - G(c) < below + 1.2 || o.keep?.(c.x, c.z)) continue; column(b, c.x, c.z, G(c) - (typeof gf === 'function' ? 1 : 0), c.y - th - 0.35, hw, headingOf(d.x, d.z)); } }
  if (o.paint !== false) {
    const T = lengthOf(p), ln = o.lanes ?? 2, w = (hw - 1) * 2 / ln; for (const k of [-1, 1]) stripe(b, p, k * (hw - 0.95), 0, T, 0.14, k < 0 ? Look.paintYellow : Look.paintWhite, 6);
    for (let i = 1; i < ln; i++) for (let q = 2; q + 4 < T; q += 10) stripe(b, p, -hw + 1 + i * w, q, q + 4, 0.15, Look.paintWhite, 4);
  }
}
/** T-shaped concrete support. */
export function column(b: WorldBuilder, x: number, z: number, y0: number, y1: number, hw: number, h: number): void {
  b.at(x, 0, z, h, () => {
    const cw = Math.min(2.2, hw * 0.4), m = Look.deckSide; b.box(0, y0, 0, cw, y1 - y0 - 0.9, 1.5, m, { bevel: 0.25, solid: 'wall', aoBase: 0.4, skipTop: true });
    const y = y1 - 1.3, W = hw * 0.82; // cross head
    for (const s of [-1, 1]) { const f = (zz: number) => [{ x: s * cw / 2, y, z: zz }, { x: s * W, y: y1 - 0.45, z: zz }, { x: s * W, y: y1, z: zz }, { x: s * cw / 2, y: y1, z: zz }]; const A = f(0.8), B = f(-0.8); if (s > 0) { b.quad(A[0], A[1], A[2], A[3], m, 0, 0, 1, 0.3, 0.6, 0.6); b.quad(B[1], B[0], B[3], B[2], m, 0, 0, 1, 0.3, 0.6, 0.6); b.quad(B[0], B[1], A[1], A[0], m, 0, 0, 1, 0.3, 0.5, 0.5); b.quad(A[1], B[1], B[2], A[2], m, 0, 0, 0.4, 0.2, 0.6, 0.6); } else { b.quad(A[1], A[0], A[3], A[2], m, 0, 0, 1, 0.3, 0.6, 0.6); b.quad(B[0], B[1], B[2], B[3], m, 0, 0, 1, 0.3, 0.6, 0.6); b.quad(B[1], B[0], A[0], A[1], m, 0, 0, 1, 0.3, 0.5, 0.5); b.quad(B[1], A[1], A[2], B[2], m, 0, 0, 0.4, 0.2, 0.6, 0.6); } }
    b.det(() => { b.box(0, y0 + 0.9, 0, cw + 0.08, 0.7, 1.58, Look.hazard, {}); });
  });
}
export const pointIn = inPoly;
