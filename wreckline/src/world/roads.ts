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
import { area2, inPoly, inset, mat, triangulate, type Mat, type P2, type WorldBuilder, withMat, segDist } from './builder';
import { offsetLine, reversed, type Junction, type LaneGraph, type RoadPt, type RoadSegment } from './lanes';
import { Look, Marks, roadLook, type AtlasRect } from './districts/looks';

export const KERB = 0.14;

// ------------------------------------------------------------------ what a road is made of
/** Paint that a hundred thousand tyres have been over: in blotches it is worn down to the stones (the second colour of the felt picture). */
const wornW = mat(0xd8d8d3, { layer: 17, m: 3.4, col2: 0x5e5d59, gloss: 0.3, variant: 'road' }), wornY = mat(0xe0a42c, { layer: 17, m: 3.4, col2: 0x6a5836, gloss: 0.3, variant: 'road' });
const worn = (m: Mat): Mat => (m === Look.paintWhite ? wornW : m === Look.paintYellow ? wornY : m);
/** Bitumen poured into cracks, and fresh asphalt where a hole was. */
const TAR = mat(0x1d1d1e, { layer: 33, m: 2, gloss: 0.5, variant: 'road' }), PATCH = mat(0x414142, { layer: 33, m: 2, gloss: 0.3, variant: 'road' }), PATCH2 = mat(0x5c5a57, { layer: 1, m: 5, col2: 0x2b2b2a, gloss: 0.3, variant: 'road' });
/** Cast iron in the road: the picture is drawn too bright for daylight. */
const IRON = withMat(Look.marks, { col: 0x90908c });
const GUTTER = mat(0x86847d, { layer: 3, m: 4, col2: 0x5a5751, gloss: 0.15, variant: 'road' }), STONE = mat(0xa3a099, { layer: 34, m: 4, col2: 0x55524c, gloss: 0.12 }), STONE_FOOT = withMat(STONE, { col: 0x86837c });
/** Slim LED line along the parapet of a bridge: it draws the bend at night. Neutral, warm, and far from a neon tube. */
export const EDGE_LED = mat(0xffe2bd, { kind: 7, glow: 0.5 }); const EDGE_LED_OUT = mat(0xffe2bd, { kind: 7, glow: 0.34 }), JOINT = mat(0x232324, { layer: 33, m: 2, gloss: 0.35, variant: 'road' }), JOINT_STEEL = mat(0x4f5152, { layer: 32, m: 3, col2: 0x3c3630, gloss: 0.5, variant: 'road' });
/** Loose stones and dust where asphalt ends and open land begins. */
export const GRAVEL = mat(0x8f7f6b, { layer: 37, m: 2.6, col2: 0x6c5a47, gloss: 0.04 });
/** What lies on a road from side to side. Oil drips between the wheels of every lane, dust gathers where nobody drives. */
export interface Lanes { lanesFwd: number; lanesBack: number; laneWidth: number; median: number; divider?: number; /** Colour of the dirt at the edges. */ dust?: number }
const shade = (c: number, k: number, to = 0, t = 0): number => { const f = (s: number) => { const v = ((c >> s) & 255) * k, w = (to >> s) & 255; return Math.max(0, Math.min(255, Math.round(v + (w - v) * t))) << s; }; return f(16) | f(8) | f(0); };
const tones = new Map<string, Mat>();
const toned = (m: Mat, k: number, to = 0, t = 0): Mat => { const id = `${m.col}|${m.layer}|${m.us}|${m.variant}|${k}|${to}|${t}`; let o = tones.get(id); if (!o) tones.set(id, (o = withMat(m, { col: shade(m.col, k, to, t) }))); return o; };
/** Steady chance for things that only look: the dice of the districts (o.rnd) decide where props stand and must not be thrown more often. */
const dice = (seed: number) => { let a = (seed * 2654435761) >>> 0; return (): number => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
/** What `f` adds to one variant is left out from about 60 (level 3), 120 (2) or 220 m (1) on, however large it is: WorldBuilder.until() for every variant. */
export function until(b: WorldBuilder, v: Mat['variant'], level: 1 | 2 | 3, f: () => void): void { const s = b['sink'](v), a = s.n; f(); if (b['sink'](v) === s && s.n > a) s.near.push(a, s.n - 1, level); }
/** Sheet of corners that share their normals, facing up: cols[k][i] = column k (left to right), row i. Every column has its own colour and shade, so the road changes softly from one to the next. `level`: see until(). `ends` = colour of the first and the last row. `uv` = place in the picture of column k, row i, where the world grid will not do. */
export function sheet(b: WorldBuilder, cols: readonly (readonly V3[])[], mats: readonly Mat[], ao: readonly number[], level: 0 | 1 | 2 | 3 = 0, ends?: Mat, uv?: (k: number, i: number) => readonly [number, number]): void {
  const n = cols[0].length, w = cols.length; let was = '', at = -1, s = b['sink'](mats[0].variant), a0 = s.n; const done = (): void => { if (level && s.n > a0) s.near.push(a0, s.n - 1, level); };
  for (let i = 0; i + 1 < n; i++) {
    const l = cols[0], r = cols[w - 1], mx = (l[i].x + r[i].x + l[i + 1].x + r[i + 1].x) / 4, mz = (l[i].z + r[i].z + l[i + 1].z + r[i + 1].z) / 4, c = `${Math.floor(mx / 160)}|${Math.floor(mz / 160)}`;
    const row = (j: number): number => { let first = -1; for (let k = 0; k < w; k++) { const m = ends && (j === 0 || j === n - 1) ? ends : mats[k], p = cols[k][j], a = cols[Math.max(0, k - 1)][j], d = cols[Math.min(w - 1, k + 1)][j], e = cols[k][Math.max(0, j - 1)], f = cols[k][Math.min(n - 1, j + 1)], ux = d.x - a.x, uy = d.y - a.y, uz = d.z - a.z, vx = f.x - e.x, vy = f.y - e.y, vz = f.z - e.z; let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const q = Math.hypot(nx, ny, nz) || 1, g = ny < 0 ? -1 / q : 1 / q; nx *= g; ny *= g; nz *= g; const [U, V] = uv ? uv(k, j) : [p.x / m.us, p.z / m.vs], v = b.vert(s, p.x, p.y, p.z, nx, ny, nz, U, V, m, ao[k]); if (!k) first = v; } return first; };
    if (c !== was) { was = c; done(); b.chunkAt(mx, mz); s = b['sink'](mats[0].variant); a0 = s.n; at = row(i); }
    const next = row(i + 1); for (let k = 0; k + 1 < w; k++) if (cols[k][i].y + cols[k + 1][i + 1].y <= cols[k + 1][i].y + cols[k][i + 1].y) { b.tri(s, at + k, at + k + 1, next + k + 1); b.tri(s, at + k, next + k + 1, next + k); } else { b.tri(s, at + k, at + k + 1, next + k); b.tri(s, at + k + 1, next + k + 1, next + k); } at = next; // where the road twists, fold it the way that lies lower: paint must never sink in
  } done();
}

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
export function lean(p: readonly V3[], off = 0.012, far = 40, up = off * 0.35): number[] {
  const out = [0], n = p.length; let a = 0; for (let i = 1; i < n; i++) {
    if (i === n - 1) { out.push(i); break; } const A = p[a], B = p[i + 1], dx = B.x - A.x, dy = B.y - A.y, dz = B.z - A.z, l = Math.hypot(dx, dz); let ok = l < far; for (let k = a + 1; ok && k <= i; k++) { const q = p[k], t = ((q.x - A.x) * dx + (q.z - A.z) * dz) / (l * l || 1); ok = Math.abs((q.x - A.x) * dz - (q.z - A.z) * dx) / (l || 1) < off && Math.abs(q.y - A.y - dy * t) < up; }
    if (!ok) { out.push(i); a = i; }
  } return out;
}
/** Painted stripe between s0 and s1 at `off` metres right of the line. */
export function stripe(b: WorldBuilder, pts: readonly V3[], off: number, s0: number, s1: number, w: number, m: Mat, step = 9): void {
  m = worn(m);
  const n = Math.max(1, Math.ceil((s1 - s0) / (s1 - s0 > step ? 4 : step))), L: V3[] = [], R: V3[] = []; // long lines: looked at every 4 m, but only the points that bends need are kept
  for (let i = 0; i <= n; i++) { const { p, d, b: k } = along(pts, s0 + ((s1 - s0) * i) / n); L.push({ x: p.x - d.z * (off - w / 2), y: p.y + 0.019 + k * (off - w / 2), z: p.z + d.x * (off - w / 2) }); R.push({ x: p.x - d.z * (off + w / 2), y: p.y + 0.019 + k * (off + w / 2), z: p.z + d.x * (off + w / 2) }); }
  const keep = L.length > 2 ? lean(L, 0.06, 40, 0.0075) : null, cut = (l: V3[]): V3[] => (keep ? keep.map((i) => l[i]) : l), A = cut(L), B = cut(R);
  // a long line goes into the chunks it runs through, or it would vanish where its first metres are far away
  const home = (i: number): string => `${Math.floor((A[i].x + A[i + 1].x) / 320)}|${Math.floor((A[i].z + A[i + 1].z) / 320)}`; for (let i = 0; i + 1 < A.length; ) { let e = i + 1; while (e + 1 < A.length && home(e) === home(i)) e++; b.chunkAt((A[i].x + A[i + 1].x) / 2, (A[i].z + A[i + 1].z) / 2); b.strip(A.slice(i, e + 1), B.slice(i, e + 1), m); i = e; }
}
/** Decal from the markings atlas: centre, size, `h` = heading of its top edge. */
export function decal(b: WorldBuilder, x: number, z: number, y: number, w: number, l: number, h: number, m: Mat, r: AtlasRect): void {
  const fx = -Math.sin(h), fz = -Math.cos(h), rx = -fz, rz = fx, P = (a: number, c: number) => ({ x: x + rx * a * w / 2 + fx * c * l / 2, y: y + 0.02, z: z + rz * a * w / 2 + fz * c * l / 2 });
  b.chunkAt(x, z); b.quad(P(-1, -1), P(1, -1), P(1, 1), P(-1, 1), m, r[0], r[1], r[2], r[3]);
}
/** Road surface: three wide strips, the outer ones run into the dirt at the edges. With `lanes` the oil that drips between the wheels lies on it, one dark band per lane. Without: only darker gutters. */
export function ribbon(b: WorldBuilder, pts: readonly V3[], hw: number, m: Mat, y = 0, gutter = true, lanes?: Lanes): void {
  let C: [off: number, m: Mat, ao: number][] = [[-hw, m, 0.55], [-hw + 1.6, m, 1], [0, m, 1], [hw - 1.6, m, 1], [hw, m, 0.55]]; if (!gutter) C = [C[0], C[2], C[4]].map(([c, q]) => [c, q, 1]);
  if (lanes) { const dv = lanes.divider ?? 0, l1 = dv - lanes.median / 2 - lanes.lanesBack * lanes.laneWidth + hw, r1 = hw - dv - lanes.median / 2 - lanes.lanesFwd * lanes.laneWidth, dust = lanes.dust ?? 0x5e574d, k = lanes.dust === undefined ? 0.45 : 0.6, edge = toned(m, 0.9, dust, k), body = toned(m, 1.1), w = (q: number): number => Math.max(0.5, Math.min(2.2, q * 0.8)); C = [[-hw, edge, gutter ? 0.6 : 0.85], [-hw + w(l1), body, 1], [hw - w(r1), body, 1], [hw, edge, gutter ? 0.6 : 0.85]]; }
  const whole = [-hw, hw].map((c) => offsetLine(pts as V3[], c)), keep = twist(whole, both(whole, lanes ? 0.05 : 0.012, 0.0045)), cols = C.map(([c]) => { const l = offsetLine(pts as V3[], c); return keep.map((i) => lift(l[i], y)); }), far = m === Look.concreteRoad ? run(pts) : null; sheet(b, cols, C.map((c) => c[1]), C.map((c) => c[2]), 0, undefined, far ? (k, i) => [C[k][0] / m.us, far[keep[i]] / m.vs] : undefined); if (lanes && !far) oil(b, pts, hw, m, y, lanes); /* concrete: slabs() */
}
/** Metres along a line at each of its points. */
const run = (p: readonly V3[]): number[] => { let l = 0; return p.map((q, i) => (i ? (l += Math.hypot(q.x - p[i - 1].x, q.z - p[i - 1].z)) : 0)); };
/** One soft dark band down the middle of every lane, with as few corners as the bends allow. On hilly lines, which need many, it comes and goes. */
function oil(b: WorldBuilder, pts: readonly RoadPt[], hw: number, m: Mat, y: number, L: Lanes): void {
  const T = lengthOf(pts), dv = L.divider ?? 0, side = toned(m, 1.1), dark = toned(m, 0.6), mids: number[] = []; for (let i = 0; i < L.lanesBack; i++) mids.push(dv - L.median / 2 - (i + 0.5) * L.laneWidth); for (let i = 0; i < L.lanesFwd; i++) mids.push(dv + L.median / 2 + (i + 0.5) * L.laneWidth);
  const band = (line: readonly RoadPt[], o: number, fade: boolean): void => {
    const l = offsetLine(line as RoadPt[], o), n = l.length, keep = fade ? [0, ...lean(l.slice(1, n - 1), 0.3, 80, 0.0085).map((i) => i + 1), n - 1] : lean(l, 0.3, 80, 0.0085), col = (d: number): V3[] => { const q = offsetLine(line as RoadPt[], o + d); return keep.map((i) => lift(q[i], y + 0.0095)); }; sheet(b, [col(-0.52), col(0), col(0.52)], [side, dark, side], [1, 1, 1], 2, fade ? side : undefined); };
  const hilly = T > 90 && lean(pts, 0.3, 80, 0.0085).length > T / 22, r = dice(Math.round(Math.abs(pts[0].x * 3 + pts[0].z * 7)) + 3);
  for (const o of mids) {
    if (Math.abs(o) > hw - 0.5) continue; if (!hilly) { band(pts, o, false); continue; }
    for (let s = r() * 20; s < T - 24; ) { const e = Math.min(T, s + 26 + r() * 34); band([along2(pts, s), ...inner(pts, s + 7, e - 7), along2(pts, e)], o, true); s = e + 22 + r() * 44; }
  }
}
/**
 * A road cast in concrete, slab by slab: 5 m long and one lane wide, brushed across the lane while it was wet (the picture runs along the road for that). Between them joints full of tar;
 * some slabs were cast on another day; oil under the engines that stood here, rubber from the wheels that did not stand. Everything small is gone from 60 or 120 m on.
 */
function slabs(b: WorldBuilder, pts: readonly RoadPt[], hw: number, L: Lanes, seed: number, m: Mat): void {
  const T = lengthOf(pts), r = dice(seed * 3 + 41), dv = L.divider ?? 0, edges = [-hw], lanes = Array.from({ length: L.lanesFwd + L.lanesBack }, (_, i) => (i < L.lanesBack ? dv - L.median / 2 - (L.lanesBack - i - 0.5) * L.laneWidth : dv + L.median / 2 + (i - L.lanesBack + 0.5) * L.laneWidth)); if (T < 8) return;
  for (let i = L.lanesBack; i >= 0; i--) edges.push(dv - L.median / 2 - i * L.laneWidth - 0.15); for (let i = L.median > 0.5 ? 0 : 1; i <= L.lanesFwd; i++) edges.push(dv + L.median / 2 + i * L.laneWidth + 0.15); edges.push(hw);
  const at = (s: number, off: number, y: number): V3 => { const { p, d, b: k } = along(pts, s); return { x: p.x - d.z * off, y: p.y + y + k * off, z: p.z + d.x * off }; };
  /** Rows at `S` metres, columns at `O` metres to the right; the same picture as the road under it, moved by `shift`. */
  const lay = (S: readonly number[], O: (s: number) => readonly number[], mats: readonly Mat[], y: number, level: 1 | 2 | 3, ends?: Mat, shift = 0): void => { const q = S.map(O); sheet(b, mats.map((_, k) => S.map((s, i) => at(s, q[i][k], y))), mats, mats.map(() => 1), level, ends, (k, i) => [q[i][k] / m.us + shift, S[i] / m.vs + shift * 0.37]); };
  /* heights in steps of 1/512 m, as map.bin stores them: slab, rubber and oil, joint; patches, cracks and paint lie higher. On hills the road is folded to within 4 mm, so one step more */ const q = 1 / 512, e = pts.some((p) => Math.abs(p.y - pts[0].y) > 0.02) ? 1 : 0, SLAB = (3 + e) * q, RUB = (4 + e) * q, SEAM = (5 + e) * q, tar = withMat(TAR, { col: 0x242322 }), first = Math.max(1.2, (T % 5) / 2);
  for (let s = first - 5, j = 0; s < T; s += 5, j++) {
    const a = Math.max(0, s), z = Math.min(T, s + 5); if (z - a > 0.3) for (let i = 0; i + 1 < edges.length; i++) { // every slab has its own grey, and in the lanes the oil that drips between the wheels: one picture, so that nothing has to lie on top of it
      const u = r(), k = r(), o0 = edges[i], o1 = edges[i + 1], tone = u < 0.13 ? 0.9 + Math.floor(k * 5) * 0.02 : u < 0.34 ? 1.17 + Math.floor(k * 6) * 0.02 : 1.1, mid = lanes.find((q) => q > o0 + 0.7 && q < o1 - 0.7), q = toned(m, tone), dark = toned(m, tone * 0.68); if (o1 - o0 < 1) continue;
      if (tone === 1.1) { if (mid !== undefined) lay([a, z], () => [mid - 0.52, mid, mid + 0.52], [q, dark, q], SLAB, 2); } else if (mid === undefined) lay([a, z], () => [o0, o1], [q, q], SLAB, 2, undefined, k); else lay([a, z], () => [o0, mid - 0.52, mid, mid + 0.52, o1], [q, q, dark, q, q], SLAB, 2, undefined, k);
    }
    if (s > 0.6 && s < T - 0.6) { const w = 0.022 + 0.012 * r(), n = Math.max(1, Math.round(hw / 6)); lay([s - w, s + w], () => Array.from({ length: n + 1 }, (_, i) => -hw + 0.1 + ((2 * hw - 0.2) * i) / n), Array.from({ length: n + 1 }, () => tar), SEAM, 2); }
  }
  for (const o of edges.slice(1, -1)) until(b, 'road', 1, () => stripe(b, pts, o + (o < dv ? -0.13 : 0.13), 0, T, 0.036, tar));
  // what dripped: thick where engines stood, one or two of them together
  for (let s = 6 + r() * 14; s < T - 5; s += 9 + r() * 20) {
    const mid = lanes[Math.floor(r() * lanes.length)], off = mid + (r() - 0.5) * 0.7, R = 0.22 + r() * r() * 0.75, long = R * (1.1 + r() * 0.9), N = 9, dark = withMat(toned(m, 0.34 + Math.floor(r() * 5) * 0.03), { gloss: 0.55 }), rim = toned(m, 0.86), w = r() * 6, c = at(s, off, 0); if (Math.abs(off) > hw - 1.2) continue; b.chunkAt(c.x, c.z);
    until(b, 'road', 3, () => { const S = b['sink']('road'), put = (e: number, q: number, mt: Mat): number => { const a = (e / N) * Math.PI * 2, v = q * (0.78 + 0.2 * Math.sin(a * 2 + w) + 0.15 * Math.sin(a * 3 + w * 2.3)), ds = Math.sin(a) * long * v, dx = Math.cos(a) * R * v, p = at(s + ds, off + dx, RUB); return b.vert(S, p.x, p.y, p.z, 0, 1, 0, (off + dx) / m.us, (s + ds) / m.vs, mt, 1); }, o = put(0, 0, dark), A = S.n; for (let e = 0; e < N; e++) put(e, 0.55, dark); for (let e = 0; e < N; e++) put(e, 1.25, rim); for (let e = 0; e < N; e++) { const f = (e + 1) % N; b.tri(S, o, A + e, A + f); b.tri(S, A + e, A + N + e, A + N + f); b.tri(S, A + e, A + N + f, A + f); } });
  }
  // rubber: two bands that begin and end softly
  for (let s = 12 + r() * 30; s < T - 26; s += 34 + r() * 60) {
    const mid = lanes[Math.floor(r() * lanes.length)], long = 7 + r() * 13, slip = (r() - 0.5) * 1.6, k = 0.4 + Math.floor(r() * 5) * 0.05; if (Math.abs(mid) + 1.8 > hw) continue;
    for (const g of [-0.76, 0.76]) { const S = [0, 0.18, 0.5, 0.85, 1].map((q) => s + q * long), O = (q: number): number[] => { const t = (q - s) / long, o = mid + g + slip * t * t; return [o - 0.17, o - 0.07, o + 0.07, o + 0.17]; }, dark = toned(m, k), rim = toned(m, 0.92); lay(S, O, [rim, dark, dark, rim], RUB, 2, rim); }
  }
}
const along2 = (pts: readonly RoadPt[], s: number): RoadPt => { const { p, b } = along(pts, s); return { ...p, b }; };
/** The points of a line between two distances, both ends included. */
function inner(pts: readonly RoadPt[], a: number, z: number): RoadPt[] { const o = [along2(pts, a)]; let s = 0; for (let i = 1; i < pts.length; i++) { s += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z); if (s > a + 1 && s < z - 1) o.push(pts[i]); } o.push(along2(pts, z)); return o; }
/** More rows where the road leans over: between two of them the middle of a wide strip may be at most 2 cm off. */
function twist([l, r]: readonly (readonly V3[])[], keep: readonly number[]): number[] { const o = [keep[0]], t = (i: number): number => r[i].y - l[i].y; for (let k = 1; k < keep.length; k++) { for (let i = keep[k - 1] + 1; i < keep[k]; i++) if (Math.abs(t(i + 1) - t(o[o.length - 1])) > 0.08) o.push(i); o.push(keep[k]); } return o; }
const both = (l: readonly (readonly V3[])[], off: number, up: number): number[] => [...new Set(l.flatMap((q) => lean(q, off, 40, up)))].sort((p, q) => p - q);
/** Tar in the cracks, patches where somebody dug. Small shapes: they are gone from 60 to 120 m on. */
export function wear(b: WorldBuilder, pts: readonly V3[], hw: number, L: Lanes, seed: number, o: { cracks?: number; patches?: number } = {}): void {
  const T = lengthOf(pts), r = dice(seed + 7), dv = L.divider ?? 0, l0 = dv - L.median / 2 - L.lanesBack * L.laneWidth, r1 = dv + L.median / 2 + L.lanesFwd * L.laneWidth, A = (s: number, off: number, y: number): V3 => { const { p, d, b: k } = along(pts as RoadPt[], s); return { x: p.x - d.z * off, y: p.y + y + k * off, z: p.z + d.x * off }; };
  /** Dark line through [metres along, metres across], w wide. */
  const snake = (q: [number, number][], w: number, across: boolean): void => { const a: V3[] = [], c: V3[] = []; for (const [s, off] of q) { const k = w * (0.7 + 0.6 * r()); if (across) { a.push(A(s + k / 2, off, 0.0155)); c.push(A(s - k / 2, off, 0.0155)); } else { a.push(A(s, off - k / 2, 0.0155)); c.push(A(s, off + k / 2, 0.0155)); } } b.chunkAt(a[0].x, a[0].z); b.strip(a, c, TAR); };
  const edge = (): number => { const n = L.lanesFwd + L.lanesBack, i = Math.floor(r() * (n + 1)); return i <= L.lanesBack ? l0 + i * L.laneWidth : r1 - (n - i) * L.laneWidth; };
  if (T < 16) return;
  for (let s = 8 + r() * 16; s < T - 8; s += (24 + r() * 34) / (o.cracks ?? 1)) { // across: one or two lanes, never quite straight
    const x0 = r() < 0.4 ? (r() < 0.5 ? -hw + 0.3 : l0) : edge(), x1 = Math.min(hw - 0.3, x0 + L.laneWidth * (r() < 0.5 ? 1 : 2) * (0.7 + 0.5 * r())), n = Math.max(2, Math.round((x1 - x0) / 2.4)), sl = (r() - 0.5) * 0.5, q: [number, number][] = []; if (x1 - x0 < 1.5) continue; for (let i = 0; i <= n; i++) q.push([s + sl * i + (r() - 0.5) * 0.35, x0 + ((x1 - x0) * i) / n]); if (q.some(([a]) => a < 1 || a > T - 1)) continue; snake(q, 0.055, true);
  }
  for (let s = 5 + r() * 30; s < T - 18; s += (38 + r() * 60) / (o.cracks ?? 1)) { const off = edge() + (r() < 0.6 ? 0.36 : L.laneWidth * (0.3 + 0.4 * r())), l = 7 + r() * 12, n = Math.round(l / 4), q: [number, number][] = []; let w = 0; for (let i = 0; i <= n; i++) { w = Math.max(-0.07, Math.min(0.3, w + (r() - 0.5) * 0.16)); /* never onto a painted line */ q.push([s + (l * i) / n, Math.max(-hw + 0.3, Math.min(hw - 0.3, off + w))]); } snake(q, 0.06, false); }
  for (let s = 14 + r() * 50; s < T - 12; s += (55 + r() * 80) / (o.patches ?? 1)) {
    const l = 1.6 + r() * r() * 9, w = 1.1 + r() * 1.3, off = Math.max(-hw + w, Math.min(hw - w, edge() + L.laneWidth * (0.3 + 0.4 * r()))), P = (ds: number, dx: number, y: number): V3 => A(s + ds, off + dx, y), m = r() < 0.7 ? PATCH : PATCH2, c = P(l / 2, 0, 0); b.chunkAt(c.x, c.z);
    if (l < 6) b.strip([P(0, -w / 2, 0.0125), P(l, -w / 2, 0.0125)], [P(0, w / 2, 0.0125), P(l, w / 2, 0.0125)], m); else b.strip([P(0, -w / 2, 0.0125), P(l / 2, -w / 2, 0.0125), P(l, -w / 2, 0.0125)], [P(0, w / 2, 0.0125), P(l / 2, w / 2, 0.0125), P(l, w / 2, 0.0125)], m);
    if (r() < 0.75) { const e = 0.045; for (const x of [-w / 2, w / 2]) b.strip([P(-e, x - e, 0.014), P(l + e, x - e, 0.0155)], [P(-e, x + e, 0.014), P(l + e, x + e, 0.0155)], TAR); for (const q of [0, l]) b.strip([P(q - e, -w / 2, 0.014), P(q + e, -w / 2, 0.0155)], [P(q - e, w / 2, 0.014), P(q + e, w / 2, 0.0155)], TAR); }
  }
}
/** Where a road without a kerb ends: stones and dust lie over the edge of the asphalt in tongues, and slope down to the land. side 1 = right. `skip` = metres along the line without it. */
export function verge(b: WorldBuilder, pts: readonly V3[], hw: number, side: 1 | -1, seed: number, m: Mat = GRAVEL, o: { skip?: readonly (readonly [number, number])[]; out?: number; drop?: number; from?: number; to?: number; /** Colour of the first grains on the asphalt: with it the edge is soft, and the sheet bends over the edge of the road instead of sinking into it (twice the triangles). */ soft?: number } = {}): void {
  const T = lengthOf(pts), r = dice(seed * 2 + side), out = o.out ?? 1.3, dim = toned(m, 0.86), thin = o.soft === undefined ? m : toned(m, 1, o.soft, 0.62), P = (s: number, d: number, y: number): V3 => { const { p, d: q, b: k } = along(pts as RoadPt[], s), x = side * d; return { x: p.x - q.z * x, y: p.y + y + k * Math.max(-hw, Math.min(hw, x)), z: p.z + q.x * x }; };
  let a = [P(o.from ?? 0, hw - 0.2, 0.014), P(o.from ?? 0, hw + out, -(o.drop ?? 0.15))];
  for (let s = o.from ?? 0; s < (o.to ?? T) - 0.5; ) { // short pieces: far away each is left out by itself
    const inn: V3[] = [a[0]], ext: V3[] = [a[1]], s0 = s; { s = Math.min(o.to ?? T, s + 2.6 + r() * 2.6); inn.push(P(s, hw - 0.04 - r() * r() * (o.soft === undefined ? 0.75 : 1.5), 0.014)); ext.push(P(s, hw + out * (0.75 + 0.5 * r()), -(o.drop ?? 0.15))); }
    a = [inn[inn.length - 1], ext[ext.length - 1]]; if (o.skip?.some(([p, q]) => s > p && s0 < q)) continue;
    b.chunkAt(inn[0].x, inn[0].z); if (o.soft !== undefined) { const rim = [P(s0, hw + 0.1, 0.016), P(s, hw + 0.1, 0.016)]; sheet(b, side > 0 ? [inn, rim, ext] : [ext, rim, inn], side > 0 ? [thin, m, dim] : [dim, m, thin], [1, 1, 1], 2); continue; }
    sheet(b, side > 0 ? [inn, ext] : [ext, inn], side > 0 ? [m, dim] : [dim, m], [1, 1], 3);
  }
}
/** `only`: draw just these segments and junctions (a district draws its own part of the joined map). */
export function paveRoads(b: WorldBuilder, g: LaneGraph, o: { noPaint?: Set<string>; rnd: () => number; only?: (road: string) => boolean; node?: (id: string) => boolean; /** Open country: no drains, no kerbs, gravel over the edges. Colour of the dust. */ rural?: Mat; /** Where there are no drains: outside the town. */ dry?: (x: number, z: number) => boolean }): void {
  for (const s of g.segments) {
    if (o.only && !o.only(s.road)) continue; const L: Lanes = { ...s, dust: o.rural?.col }; const look = o.rural ? RURAL : roadLook(s.road); ribbon(b, s.pts, s.halfWidth + (o.rural ? 0 : 0.06) /* a hand's breadth under the kerb: between two lines that were thinned out differently one saw the water */, look, 0, !o.rural, L); if (look === Look.concreteRoad) slabs(b, s.pts, s.halfWidth, L, s.index, look); wear(b, s.pts, s.halfWidth, L, s.index, o.rural ? { cracks: 1.5, patches: 0.8 } : look === Look.concreteRoad ? { cracks: 1.3, patches: 0.9 } : {}); if (!o.noPaint?.has(s.road)) paint(b, g, s, o.rnd, !!o.rural, o.dry);
    if (o.rural) for (const side of [1, -1] as const) verge(b, s.pts, s.halfWidth, side, s.index, o.rural);
  }
  for (const j of g.junctions) {
    if (o.node ? !o.node(j.node) : o.only && !j.arms.every((a) => o.only!(g.segments[a.segment].road))) continue;
    b.chunkAt(j.pos.x, j.pos.z); const p = j.outline.map((q) => [q.x, q.z] as P2), hy = new Map(j.outline.map((q) => [q.x * 7919 + q.z, q.y]));
    b.flat(p, (x, z) => hy.get(x * 7919 + z) ?? j.pos.y, o.rural ? RURAL : Look.asphalt, { ao: (x, z) => (j.arms.some((a) => Math.hypot(a.left.x - x, a.left.z - z) < 0.1 || Math.hypot(a.right.x - x, a.right.z - z) < 0.1) ? 0.6 : 0.78) });
    if (j.kind === 'junction') for (const a of j.arms) zebra(b, a.pos, a.dir, a.halfWidth);
    if (j.arms.length >= 3) { decal(b, j.pos.x + 3.1, j.pos.z - 2.2, j.pos.y, 1.3, 1.3, 0.4, IRON, Marks.manhole); decal(b, j.pos.x - 4.4, j.pos.z + 4.9, j.pos.y, 1.2, 1.2, 1.4, IRON, Marks.manhole); }
  }
}
/** Sun-bleached, with more dust in it than in town. */
const RURAL = withMat(Look.asphalt, { col: 0x55534f, col2: 0x2a2826 });
/** Crossing just inside the junction, in front of the stop line. dir points out of the junction. */
function zebra(b: WorldBuilder, pos: V3, dir: V3, hw: number): void {
  const n = Math.max(1, Math.round((hw * 2 - 1) / 5)), w = (hw * 2 - 1) / n, rx = -dir.z, rz = dir.x, d0 = -0.9, d1 = -4.1, r = Marks.zebra; b.chunkAt(pos.x, pos.z);
  const P = (a: number, d: number): V3 => ({ x: pos.x + rx * a + dir.x * d, y: pos.y + 0.018, z: pos.z + rz * a + dir.z * d });
  for (let i = 0; i < n; i++) { const a = -hw + 0.5 + i * w; b.quad(P(a, d1), P(a + w, d1), P(a + w, d0), P(a, d0), Look.marks, r[0], r[1], r[2], r[3]); }
}
function paint(b: WorldBuilder, g: LaneGraph, s: RoadSegment, rnd: () => number, rural = false, dry?: (x: number, z: number) => boolean): void {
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
  for (let q = 14 + rnd() * 8; q < L - 8; q += 26 + rnd() * 16) { const a = along(s.pts, q), off = (rnd() - 0.5) * W * 0.8, h = rnd() * 3; if (!rural) decal(b, a.p.x - a.d.z * off, a.p.z + a.d.x * off, a.p.y + a.b * off, 1.15, 1.15, h, IRON, Marks.manhole); }
  if (!rural) for (let q = 9; q < L - 5; q += 21) for (const k of [-1, 1]) { const a = along(s.pts, q + (k > 0 ? 7 : 0)); if (dry?.(a.p.x, a.p.z)) continue; const off = k * (s.halfWidth - 0.42); decal(b, a.p.x - a.d.z * off, a.p.z + a.d.x * off, a.p.y + a.b * off, 0.62, 1.5, headingOf(a.d.x, a.d.z), IRON, Marks.drain); }
}

// ------------------------------------------------------------------ pavements
export interface Zone { pts: P2[]; mat: Mat; y?: number; surface?: 'concrete' | 'dirt' | 'asphalt' | 'grass' | 'wood'; /** Do not draw or collide: the caller builds its own floor. */ open?: boolean }
export interface PaveOpts { pave?: Mat; zones?: Zone[]; /** Lowered kerbs: x, z, radius. */ drives?: [number, number, number][]; bounds?: { minX: number; maxX: number; minZ: number; maxZ: number } }
/** Kerb stones, pavement and yard floors for one block, with one collider mesh. */
export function paveBlock(b: WorldBuilder, blk: Block, o: PaveOpts = {}): void {
  const drives = o.drives ?? [], near = (x: number, z: number) => drives.some((d) => Math.hypot(d[0] - x, d[1] - z) < d[2]);
  // finer points where a kerb is lowered
  const src: P2[] = []; blk.pts.forEach((p, i) => { const q = blk.pts[(i + 1) % blk.pts.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]); src.push(p); const mx = drives.some((d) => segDist(p, q, d[0], d[1]) < d[2] + 2); const n = mx ? Math.ceil(l / 1.5) : 1; for (let k = 1; k < n; k++) src.push([p[0] + ((q[0] - p[0]) * k) / n, p[1] + ((q[1] - p[1]) * k) / n]); });
  const n = src.length, low = src.map(([x, z]) => near(x, z)), pan = inset(src, -0.34), top = inset(src, (i) => (low[i] ? 1.7 : 0.1)), back = inset(src, (i) => (low[i] ? 1.75 : 0.42)), pave = o.pave ?? Look.pavement, y = KERB;
  let run = 0; for (let i = 0; i < n; i++) {
    const k = (i + 1) % n, a = src[i], c = src[k], ta = top[i], tc = top[k], ba = back[i], bc = back[k]; b.chunkAt((a[0] + c[0]) / 2, (a[1] + c[1]) / 2);
    if (low[i] || low[k]) { const q = (p: P2, h: number): V3 => ({ x: p[0], y: h, z: p[1] }); b.strip([q(ta, y), q(tc, y)], [q(a, -0.01), q(c, -0.01)], pave, { aoL: 1, aoR: 0.75 }); b.strip([q(ba, y), q(bc, y)], [q(ta, y), q(tc, y)], pave); continue; }
    const l = Math.hypot(c[0] - a[0], c[1] - a[1]), u0 = run * 0.333, u1 = (run += l) * 0.333, pa = pan[i], pc = pan[k];
    b.quad({ x: a[0], y: -0.01, z: a[1] }, { x: c[0], y: -0.01, z: c[1] }, { x: tc[0], y, z: tc[1] }, { x: ta[0], y, z: ta[1] }, STONE_FOOT, u0, 0.01, u1, 0.06, 0.5, 0.95);
    b.quad({ x: ta[0], y, z: ta[1] }, { x: tc[0], y, z: tc[1] }, { x: bc[0], y, z: bc[1] }, { x: ba[0], y, z: ba[1] }, STONE, u0, 0.06, u1, 0.15);
    if (l > 1.2) until(b, 'road', 3, () => b.quad({ x: pa[0], y: 0.012, z: pa[1] }, { x: pc[0], y: 0.012, z: pc[1] }, { x: c[0], y: 0.012, z: c[1] }, { x: a[0], y: 0.012, z: a[1] }, GUTTER, u0 * 0.75, 0.1, u1 * 0.75, 0.18, 0.9, 0.5));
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
  /** Any light: a slim LED line follows the parapet, always in the same warm white. */ neon?: Mat; lanes?: number; paint?: boolean; /** Lanes for the wheel tracks. */ cross?: Lanes; solidBelow?: number; startCap?: boolean; endCap?: boolean;
}
/** Slab with bevelled fascia, concrete barriers with a light strip, columns with cross heads. */
export function deck(b: WorldBuilder, o: DeckOpts): void {
  const p = o.pts, hw = o.halfWidth, th = o.thick ?? 1.1, gf = o.ground, G = typeof gf === 'function' ? (q: { x: number; z: number }) => gf(q.x, q.z) : () => gf ?? KERB, below = o.solidBelow ?? 3.2, n = p.length, bw = 0.45, bh = 0.95;
  const L = offsetLine(p, -hw), R = offsetLine(p, hw), Lu = offsetLine(p, -hw + 1.5), Ru = offsetLine(p, hw - 1.5); let s = 0;
  const inGap = (q: number, gaps?: [number, number][]) => !!gaps?.some(([a, c]) => q >= a && q <= c);
  ribbon(b, p, hw, Look.deckRoad, 0, true, o.cross); if (o.cross) wear(b, p, hw, o.cross, Math.round(p[0].x * 3 + p[0].z), { cracks: 0.4, patches: 0.6 }); joints(b, p, hw - 0.42);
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
        const nx = (E[i].x - p[i].x) / hw, nz = (E[i].z - p[i].z) / hw, mx = (E[i + 1].x - p[i + 1].x) / hw, mz = (E[i + 1].z - p[i + 1].z) / hw, bm = PARAPET;
        const pt = (j: 0 | 1, d: number, y: number): V3 => (j ? { x: e1.x - mx * d, y: e1.y + y, z: e1.z - mz * d } : { x: e0.x - nx * d, y: e0.y + y, z: e0.z - nz * d });
        const face = (d0: number, h0: number, d1: number, h1: number, mt: Mat, a0: number, a1: number) => { const q = [pt(0, d0, h0), pt(1, d0, h0), pt(1, d1, h1), pt(0, d1, h1)]; if (sg > 0) b.quad(q[1], q[0], q[3], q[2], mt, u1, h0 / mt.vs, u0, h1 / mt.vs, a0, a1); else b.quad(q[0], q[1], q[2], q[3], mt, u0, h0 / mt.vs, u1, h1 / mt.vs, a0, a1); };
        face(bw + 0.12, 0, bw - 0.05, 0.3, SCUFFED, 0.5, 0.9); face(bw - 0.05, 0.3, bw - 0.12, bh, bm, 0.9, 1); face(bw - 0.12, bh, 0, bh, bm, 1, 1);
        { const q = [pt(0, 0, 0), pt(1, 0, 0), pt(1, 0, bh), pt(0, 0, bh)]; if (sg > 0) b.quad(q[0], q[1], q[2], q[3], bm, u0, 0, u1, bh / bm.vs); else b.quad(q[1], q[0], q[3], q[2], bm, u1, 0, u0, bh / bm.vs); }
        if (o.neon) { // one line in the inside of the parapet for the driver, a fainter one along the edge of the slab for the street below
          face(bw - 0.07, 0.78, bw - 0.08, 0.855, EDGE_LED, 1, 1); const q = [pt(0, -0.03, -0.2), pt(1, -0.03, -0.2), pt(1, -0.03, -0.12), pt(0, -0.03, -0.12)]; if (sg > 0) b.quad(q[0], q[1], q[2], q[3], EDGE_LED_OUT); else b.quad(q[1], q[0], q[3], q[2], EDGE_LED_OUT); }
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
/** Black and yellow, but old. */ const HAZARD = withMat(Look.hazard, { col: 0xb98a26, col2: 0x252524 });
const PARAPET = mat(0xa9a69e, { layer: 3, m: 4, col2: 0x66635d, gloss: 0.12 }), SCUFFED = mat(0x7d7a74, { layer: 3, m: 4, col2: 0x4a4844, gloss: 0.12 });
/** Expansion joints of a bridge: a rubber strip between two steel edges, square across, every thirty metres or so. */
function joints(b: WorldBuilder, p: readonly V3[], hw: number): void {
  const T = lengthOf(p); if (T < 30) return; const n = Math.max(1, Math.round(T / 34)); for (let i = 0; i < n; i++) {
    const s = ((i + 0.5) * T) / n, { p: c, d, b: k } = along(p as RoadPt[], s), P = (x: number, z: number, y: number): V3 => ({ x: c.x - d.z * x + d.x * z, y: c.y + y + k * x + d.y * z, z: c.z + d.x * x + d.z * z }); b.chunkAt(c.x, c.z);
    for (const [z0, z1, m] of [[-0.1, 0.1, JOINT], [0.1, 0.2, JOINT_STEEL], [-0.2, -0.1, JOINT_STEEL]] as const) b.strip([P(-hw, z0, 0.017), P(-hw, z1, 0.017)], [P(hw, z0, 0.017), P(hw, z1, 0.017)], m);
  }
}
/** T-shaped concrete support. */
export function column(b: WorldBuilder, x: number, z: number, y0: number, y1: number, hw: number, h: number): void {
  b.at(x, 0, z, h, () => {
    const cw = Math.min(2.2, hw * 0.4), m = Look.deckSide; b.box(0, y0, 0, cw, y1 - y0 - 0.9, 1.5, m, { bevel: 0.25, solid: 'wall', aoBase: 0.4, skipTop: true });
    const y = y1 - 1.3, W = hw * 0.82; // cross head
    for (const s of [-1, 1]) { const f = (zz: number) => [{ x: s * cw / 2, y, z: zz }, { x: s * W, y: y1 - 0.45, z: zz }, { x: s * W, y: y1, z: zz }, { x: s * cw / 2, y: y1, z: zz }]; const A = f(0.8), B = f(-0.8); if (s > 0) { b.quad(A[0], A[1], A[2], A[3], m, 0, 0, 1, 0.3, 0.6, 0.6); b.quad(B[1], B[0], B[3], B[2], m, 0, 0, 1, 0.3, 0.6, 0.6); b.quad(B[0], B[1], A[1], A[0], m, 0, 0, 1, 0.3, 0.5, 0.5); b.quad(A[1], B[1], B[2], A[2], m, 0, 0, 0.4, 0.2, 0.6, 0.6); } else { b.quad(A[1], A[0], A[3], A[2], m, 0, 0, 1, 0.3, 0.6, 0.6); b.quad(B[0], B[1], B[2], B[3], m, 0, 0, 1, 0.3, 0.6, 0.6); b.quad(B[1], B[0], A[0], A[1], m, 0, 0, 1, 0.3, 0.5, 0.5); b.quad(B[1], A[1], A[2], B[2], m, 0, 0, 0.4, 0.2, 0.6, 0.6); } }
    b.det(() => { b.box(0, y0 + 1.0, 0, cw + 0.03, 0.42, 1.53, HAZARD, { skipTop: true }); });
  });
}
export const pointIn = inPoly;
