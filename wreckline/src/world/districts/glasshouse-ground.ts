/**
 * GLASSHOUSE, ground: the land under the outer streets, kerbs and pavements on the flat and on the hill.
 * The core (AREA) is one flat floor that we carry ourselves; outside of it the land carries the roads and we lay pavements on top.
 */
import type { V3 } from '../../core/types';
import { area2, inPoly, inset, mat, rect, segDist, triangulate, type Mat, type P2, type WorldBuilder } from '../builder';
import { buildLaneGraph, type LaneGraph } from '../lanes';
import { along, KERB, lengthOf, paveBlock, paveRoads, traceBlocks, wear, type Block, type Zone } from '../roads';
import type { Terrain } from '../terrain';
import { lotsLand } from './back-lots';
import { AREA, FLAT, glasshouseGraph, HILL_BOX, hillY, MINE, STEPS, stepsY } from './glasshouse-plan';
import { Look, ROAD_LOOK } from './looks';
import { RING } from './plan';

let cache: { g: LaneGraph; blocks: Block[]; outer: Block } | null = null;
/** Our own streets on their own (ring nodes are dead ends here) and the land between them. */
export function own(): { g: LaneGraph; blocks: Block[]; outer: Block } {
  if (!cache) { const g = buildLaneGraph(glasshouseGraph()), all = traceBlocks(g); cache = { g, blocks: all.filter((b) => !b.outer), outer: all.find((b) => b.outer)! }; } return cache;
}
/** Block by a point inside it. */
export const blockAt = (x: number, z: number): Block | undefined => own().blocks.find((b) => inPoly(b.pts, x, z));
const isYard = (b: Block) => inPoly(b.pts, 330, 200);
const inCore = (b: Block) => b.pts.every(([x, z]) => inPoly(FLAT, x, z));
/** Blocks on the slope. */
const isHilly = (b: Block) => b.pts.some(([x, z]) => x > -138 && z < -124 && x < 372) || b.pts.some(([x, z]) => x > 200 && z < -30);

export function land(t: Terrain): void {
  t.shape(hillY, HILL_BOX); const core = FLAT; t.floor(core, 0); t.dry(rect(-470, -424, 552, 436));
  t.pad(rect(STEPS.x - STEPS.hw - 2, -232, STEPS.x + STEPS.hw + 2, -132), (_x, z) => stepsY(z), { blend: 7 });
  for (const id of MINE) t.road(id, { raised: false }); t.road('gh_buffer', { raised: false, flat: 2.5, blend: 9 });
  for (const b of own().blocks) if (!isYard(b) && !inCore(b)) t.floor(inset(b.pts, 3.5), isHilly(b) ? undefined : 0);
  // the back lots between our streets and the ring: tarmac where it is level, weeds where it is not. The yard is gravel
  lotsLand(t);
  const yard = own().blocks.find(isYard)!; t.surf(yard.pts, 'dirt', { col: 0x67645e, col2: 0x403e3a });
}

/** Lowered kerbs: x, z, radius. */
export type Drive = [number, number, number];
export interface PaveSpec { zones: { at: P2; zone: Zone }[]; drives: Drive[]; pave?: (cx: number, cz: number) => Mat | undefined }
const turn = (p: P2[]): P2[] => (area2(p) > 0 ? [...p].reverse() : [...p]);

export function groundwork(b: WorldBuilder, map: LaneGraph, rnd: () => number, o: PaveSpec): void {
  for (const [x0, x1, z0, z1] of [[AREA.minX, 130, AREA.minZ, 212], [130, 158, -136, 212]]) b.solid((x0 + x1) / 2, -2, (z0 + z1) / 2, (x1 - x0) / 2, 2, (z1 - z0) / 2, 'asphalt');
  const ring = new Set(RING.map((n) => n.id)), mine = new Set(own().g.junctions.map((j) => j.node));
  paveRoads(b, map, { rnd, only: (r) => MINE.has(r), node: (n) => mine.has(n) && !ring.has(n) }); repairs(b, map);
  for (const blk of own().blocks) {
    if (isYard(blk)) { edging(b, blk.pts); continue; } const zones = o.zones.filter((z) => inPoly(blk.pts, z.at[0], z.at[1])).map((z) => ({ ...z.zone, pts: turn(z.zone.pts) })), pave = o.pave?.(blk.cx, blk.cz);
    if (isHilly(blk)) slopeBlock(b, blk.pts, o.drives, pave ?? Look.pavement); else paveBlock(b, blk, { zones, drives: o.drives, pave });
  }
  outerPavement(b, o.drives);
}
/** More tar and more patches on the old streets, joints every 5 m on those of concrete. */
function repairs(b: WorldBuilder, map: LaneGraph): void {
  for (const s of map.segments) {
    const k = MINE.has(s.road) ? ROAD_LOOK[s.road] : undefined, up = s.pts.map((p) => ({ ...p, y: p.y + 0.0035 })); if (k === 'worn') wear(b, up, s.halfWidth, s, s.index + 9000, { cracks: 1.7, patches: 2.6 }); if (k !== 'slabs') continue;
    for (let q = 3, L = lengthOf(s.pts); q < L - 2; q += 5) { const { p, d, b: lean } = along(s.pts, q), A = (o: number, e: number): V3 => ({ x: p.x - d.z * o + d.x * e, y: p.y + lean * o + 0.0125, z: p.z + d.x * o + d.z * e }), w = s.halfWidth - 0.1; b.chunkAt(p.x, p.z); b.strip([A(-w, 0.03), A(w, 0.03)], [A(-w, -0.03), A(w, -0.03)], SEAM); }
  }
}
const SEAM = mat(0x2a2a2a, { layer: 33, m: 2, gloss: 0.4, variant: 'road' });
/** Open ground that starts right at the asphalt: a flat kerb stone and a strip of slabs draw the line between the two. You can drive over it. */
function edging(b: WorldBuilder, outline: readonly P2[]): void {
  const src = finer(outline, [], true), rows = [src, inset(src, () => 0.38), inset(src, () => 1.9)], at = (r: number, i: number, y: number): V3 => { const p = rows[r][i % src.length], q = src[i % src.length]; return { x: p[0], y: b.groundY(q[0], q[1]) + y, z: p[1] }; };
  for (let i = 0; i < src.length; i++) { const k = i + 1, u0 = (src[i][0] + src[i][1]) / 2, u1 = (src[k % src.length][0] + src[k % src.length][1]) / 2; b.chunkAt(at(0, i, 0).x, at(0, i, 0).z); b.quad(at(0, i, 0.01), at(0, k, 0.01), at(1, k, 0.06), at(1, i, 0.06), Look.kerb, u0, 0, u1, 0.1, 0.7, 1); b.strip([at(2, i, 0.02), at(2, k, 0.02)], [at(1, i, 0.06), at(1, k, 0.06)], Look.pavement); }
}
const TILE = 8;
/**
 * Height of the pavements on the hill: the land plus the kerb, read at the corners of 8 m tiles and flat in between. sheet() cuts along
 * the same tiles and the same diagonal, so what you see, what you drive on and what groundY says are one surface.
 */
export const onLand = (b: WorldBuilder) => {
  const g = b.terrain ? b.terrain.groundY : () => 0;
  return (x: number, z: number): number => { const i = Math.floor(x / TILE), j = Math.floor(z / TILE), u = x / TILE - i, v = z / TILE - j, X = i * TILE, Z = j * TILE, B = g(X + TILE, Z), C = g(X, Z + TILE); if (u + v < 1) { const A = g(X, Z); return A + u * (B - A) + v * (C - A) + KERB; } const E = g(X + TILE, Z + TILE); return E + (1 - u) * (C - E) + (1 - v) * (B - E) + KERB; };
};

// ------------------------------------------------------------------ pavements that follow the slope
function half(p: readonly P2[], axis: 0 | 1, v: number, above: boolean): P2[] {
  const out: P2[] = []; p.forEach((a, i) => { const c = p[(i + 1) % p.length], ia = above ? a[axis] >= v - 1e-6 : a[axis] <= v + 1e-6, ic = above ? c[axis] >= v - 1e-6 : c[axis] <= v + 1e-6; if (ia) out.push(a); if (ia !== ic) { const t = (v - a[axis]) / (c[axis] - a[axis]); out.push([a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t]); } }); return out;
}
/** The part of a polygon on one side of the diagonal x + z = d. */
function corner(p: readonly P2[], d: number, low: boolean): P2[] {
  const out: P2[] = [], f = (q: P2) => (low ? d - q[0] - q[1] : q[0] + q[1] - d); p.forEach((a, i) => { const c = p[(i + 1) % p.length], fa = f(a), fc = f(c); if (fa >= -1e-6) out.push(a); if (fa >= -1e-6 !== fc >= -1e-6) { const t = fa / (fa - fc); out.push([a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t]); } }); return out;
}
/** Cuts a polygon into the facets of onLand(): drawn, and one collider for all of it. */
export function sheet(b: WorldBuilder, poly: readonly P2[], h: (x: number, z: number) => number, m: Mat, o: { pts?: V3[]; idx?: number[]; surface?: 'concrete' | 'asphalt' | 'dirt' } = {}): void {
  const cell = TILE, pts = o.pts ?? [], idx = o.idx ?? []; let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const [x, z] of poly) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
  for (let i = Math.floor(x0 / cell); i * cell < x1; i++) {
    const col = half(half(poly, 0, i * cell, true), 0, (i + 1) * cell, false); if (col.length < 3) continue;
    for (let j = Math.floor(z0 / cell); j * cell < z1; j++) {
      const cut = half(half(col, 1, j * cell, true), 1, (j + 1) * cell, false); if (cut.length < 3) continue;
      for (const low of [true, false]) {
        const c = corner(cut, (i + j + 1) * cell, low).filter((p, k, l) => { const q = l[(k + l.length - 1) % l.length]; return Math.hypot(p[0] - q[0], p[1] - q[1]) > 0.02; }); if (c.length < 3 || Math.abs(area2(c)) < 0.02) continue;
        const t = triangulate(c), base = pts.length; for (const [x, z] of c) pts.push({ x, y: h(x, z), z }); for (const f of t) idx.push(base + f[0], base + f[1], base + f[2]); b.chunkAt((i + 0.5) * cell, (j + 0.5) * cell); b.flat(c, h, m, { tris: t });
      }
    }
  }
  if (idx.length) b.mesh(pts, idx, o.surface ?? 'concrete');
}
/** Kerb ring with points close enough together to follow the road, then the sheet inside. */
function slopeBlock(b: WorldBuilder, outline: readonly P2[], drives: Drive[], m: Mat): void {
  const h = onLand(b), src = finer(outline, drives, true), back = kerb(b, src, h, drives, m, true), pts: V3[] = [], idx: number[] = []; sheet(b, back, h, m, { pts, idx }); b.ground(outline, h);
}
function finer(p: readonly P2[], drives: Drive[], closed: boolean): P2[] {
  const out: P2[] = []; p.forEach((a, i) => { const c = p[(i + 1) % p.length]; out.push(a); if (!closed && i === p.length - 1) return; const l = Math.hypot(c[0] - a[0], c[1] - a[1]), n = Math.max(1, Math.ceil(l / (drives.some((d) => segDist(a, c, d[0], d[1]) < d[2] + 2) ? 1.6 : 9))); for (let k = 1; k < n; k++) out.push([a[0] + ((c[0] - a[0]) * k) / n, a[1] + ((c[1] - a[1]) * k) / n]); }); return out;
}
/** Kerb stones along a line with the land on its left (blocks) and a collider for them. Returns the inner edge. */
function kerb(b: WorldBuilder, src: P2[], h: (x: number, z: number) => number, drives: Drive[], m: Mat, closed: boolean, width = 0.45): P2[] {
  const n = src.length, low = src.map(([x, z]) => drives.some((d) => Math.hypot(d[0] - x, d[1] - z) < d[2])), top = shift(src, (i) => (low[i] ? 1.8 : 0.1), closed), back = shift(src, (i) => (low[i] ? Math.max(1.9, width) : width), closed), V: V3[] = [], I: number[] = [];
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const k = (i + 1) % n, at = (p: P2, y: number): V3 => ({ x: p[0], y, z: p[1] }), a = at(src[i], h(...(src[i] as [number, number])) - KERB - 0.05), c = at(src[k], h(...(src[k] as [number, number])) - KERB - 0.05), ta = at(top[i], h(...(top[i] as [number, number]))), tc = at(top[k], h(...(top[k] as [number, number]))), ba = at(back[i], h(...(back[i] as [number, number]))), bc = at(back[k], h(...(back[k] as [number, number]))), j = V.length;
    b.chunkAt((a.x + c.x) / 2, (a.z + c.z) / 2); V.push(a, c, tc, ta, bc, ba); I.push(j, j + 1, j + 2, j, j + 2, j + 3, j + 3, j + 2, j + 4, j + 3, j + 4, j + 5);
    const u0 = (a.x + a.z) / 2, u1 = (c.x + c.z) / 2, soft = low[i] || low[k]; if (soft) b.strip([ta, tc], [a, c], m, { aoR: 0.75 }); else b.quad(a, c, tc, ta, Look.kerb, u0, 0, u1, 0.1, 0.5, 0.95);
    if (width > 1 || soft) b.strip([ba, bc], [ta, tc], m); else b.quad(ta, tc, bc, ba, Look.kerb, u0, 0.1, u1, 0.3);
  }
  b.mesh(V, I, 'concrete'); return back;
}
/** inset() that also takes open lines. */
function shift(p: readonly P2[], d: (i: number) => number, closed: boolean): P2[] {
  if (closed) return inset(p, d); const n = p.length; return p.map((q, i) => { const a = p[Math.max(0, i - 1)], c = p[Math.min(n - 1, i + 1)], l = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1, k = d(i); return [q[0] + ((c[1] - a[1]) / l) * k, q[1] - ((c[0] - a[0]) / l) * k] as P2; });
}

// ------------------------------------------------------------------ the far side of the outer streets
/** Streets with a pavement on their outer side; the others run through open country with reflector posts. */
const WALK = new Set(['meridian', 'gh_encore', 'gh_paperclip', 'gh_chimney', 'gh_fountain', 'halogen', 'canal']);
export const WALK_W = 6.4;
/** Runs of the outer kerb that get a pavement. */
export function outerRuns(): P2[][] {
  const { g, outer } = own(), runs: P2[][] = []; let cur: P2[] | null = null; const all = finer(outer.pts, [], true), n = all.length;
  const ok = (p: P2): boolean => { if (RING.some((r) => Math.hypot(r.x - p[0], r.z - p[1]) < 40)) return false; const q = g.nearestLane({ x: p[0], y: 0, z: p[1] }, 30, undefined, true); return !!q && WALK.has(q.lane.road); };
  const start = Math.max(0, all.findIndex((p) => !ok(p))); for (let k = 0; k <= n; k++) { const p = all[(start + k) % n]; if (k < n && ok(p)) { if (!cur) runs.push((cur = [])); if (!cur.length || Math.hypot(cur[cur.length - 1][0] - p[0], cur[cur.length - 1][1] - p[1]) > 0.4) cur.push(p); } else cur = null; } return runs.filter((r) => r.length > 2);
}
function outerPavement(b: WorldBuilder, drives: Drive[]): void {
  const h = onLand(b);
  for (const r of outerRuns()) { const src = finer(r, drives, false), back = kerb(b, src, h, drives, Look.pavement, false, WALK_W); 
    // the strip is flat between its points, so the height lookup is too
    for (let i = 0; i + 1 < src.length; i++) { const p = src[i], q = src[i + 1], dx = q[0] - p[0], dz = q[1] - p[1], l2 = dx * dx + dz * dz || 1, a = h(p[0], p[1]), c = h(q[0], q[1]), d = h(back[i][0], back[i][1]), e = h(back[i + 1][0], back[i + 1][1]), l = Math.sqrt(l2); b.ground([p, q, back[i + 1], back[i]], (x, z) => { const t = Math.min(1, Math.max(0, ((x - p[0]) * dx + (z - p[1]) * dz) / l2)), k = Math.min(1, Math.abs((x - p[0]) * dz - (z - p[1]) * dx) / l / WALK_W); return (a + (c - a) * t) * (1 - k) + (d + (e - d) * t) * k; }); } }
}
