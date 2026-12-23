/**
 * RUSTWATER underfoot: asphalt, concrete aprons with exact holes for roads, canal and dry dock, quay walls with green edge lamps,
 * and the colliders of the platform. `carve` is the tool: union of shapes minus other shapes, cut into neat trapezoids.
 */
import type { V3 } from '../../core/types';
import type { Rng } from '../../core/rng';
import { CHUNK, glow, mat, withMat, type Mat, type P2, type WorldBuilder } from '../builder';
import { offsetLine, type Junction, type LaneGraph, type RoadSegment } from '../lanes';
import { curbside, decal, lengthOf, paveRoads } from '../roads';
import { put } from './furniture';
import { Look, Marks, Neon, Tube } from './looks';
import { BAY, bays, BRIDGE, CANAL, canalPoly, DOCK, DOCK_X, dockPoly, dockY, EDGE, FLOOR, rampY, SEA, Y } from './rustwater-layout';

// ------------------------------------------------------------------ looks of this district
export const RW = {
  apron: mat(0x7a7c6a, { layer: 3, m: 14, col2: 0x3c4038, gloss: 0.3, variant: 'road' }),
  yard: mat(0x676a5e, { layer: 1, m: 9, col2: 0x2a3130, gloss: 0.3, variant: 'road' }),
  bay: mat(0x857a62, { layer: 3, m: 11, col2: 0x3c3a32, gloss: 0.3, variant: 'road' }),
  oily: mat(0x56594e, { layer: 1, m: 7, col2: 0x1a2022, gloss: 0.5, variant: 'road' }),
  quay: mat(0x5a605e, { layer: 3, m: 5, col2: 0x263232, gloss: 0.15 }),
  slime: mat(0x26382f, { layer: 3, m: 4, col2: 0x142420, gloss: 0.5 }),
  rust: mat(0x8a4a2c, { layer: 11, m: 4, col2: 0x4a2a20, gloss: 0.15 }),
  steel: mat(0x5c6a72, { layer: 11, m: 4, col2: 0x6a3c26, gloss: 0.35 }),
  teal: mat(0x2c6a68, { layer: 11, m: 4, col2: 0x5a3626, gloss: 0.35 }),
  white: mat(0xb8bcb4, { layer: 11, m: 4, col2: 0x7a5238, gloss: 0.35 }),
  crane: mat(0xc8682a, { gloss: 0.35 }), craneDark: mat(0x7a3c1c, { gloss: 0.3 }),
  salt: mat(0xb9c0c8, { layer: 14, m: 5, col2: 0x848c9a, gloss: 0.12 }),
  flood: glow(0xe4efff, 0.75), dim: glow(0xffb870, 0.16),
  green: glow(Neon.green, 0.6),
} as const;
export const FLOODLIGHT = 0xdceaff;

// ------------------------------------------------------------------ polygon tool
interface Edge { x0: number; z0: number; x1: number; z1: number; p: number }
/** Everything inside any `add` and outside all `cut`, clipped to a box: list of [x0,x1 at zMax, x1,x0 at zMin] trapezoids. */
export function carve(add: readonly (readonly P2[])[], cut: readonly (readonly P2[])[], box: { minX: number; maxX: number; minZ: number; maxZ: number }): P2[][] {
  const E: Edge[] = [], polys: (readonly P2[])[] = [[[box.minX, box.maxZ], [box.maxX, box.maxZ], [box.maxX, box.minZ], [box.minX, box.minZ]], ...add, ...cut], nA = add.length, Z: number[] = [box.minZ, box.maxZ];
  polys.forEach((q, p) => {
    let a = Infinity, b = -Infinity, c = Infinity, d = -Infinity; for (const [x, z] of q) { a = Math.min(a, x); b = Math.max(b, x); c = Math.min(c, z); d = Math.max(d, z); } if (b < box.minX || a > box.maxX || d < box.minZ || c > box.maxZ) return;
    for (let i = 0, j = q.length - 1; i < q.length; j = i++) { const A = q[j], B = q[i]; Z.push(B[1]); if (Math.abs(A[1] - B[1]) < 1e-6 || Math.max(A[1], B[1]) < box.minZ || Math.min(A[1], B[1]) > box.maxZ) continue; const s = A[1] < B[1]; E.push({ x0: s ? A[0] : B[0], z0: s ? A[1] : B[1], x1: s ? B[0] : A[0], z1: s ? B[1] : A[1], p }); }
  });
  const at = (e: Edge, z: number) => e.x0 + ((e.x1 - e.x0) * (z - e.z0)) / (e.z1 - e.z0);
  for (let i = 0; i < E.length; i++) for (let j = i + 1; j < E.length; j++) { const e = E[i], f = E[j]; if (e.p === f.p) continue; const a = Math.max(e.z0, f.z0, box.minZ), b = Math.min(e.z1, f.z1, box.maxZ); if (b - a < 1e-5) continue; const d0 = at(e, a) - at(f, a), d1 = at(e, b) - at(f, b); if (d0 * d1 < 0) Z.push(a + ((b - a) * d0) / (d0 - d1)); }
  const zs = Z.filter((z) => z >= box.minZ && z <= box.maxZ).sort((a, b) => a - b).filter((z, i, l) => !i || z - l[i - 1] > 1e-3), out: P2[][] = [], open = new Map<string, { l: Edge; r: Edge; z0: number }>(), id = new Map(E.map((e, i) => [e, i]));
  const close = (t: { l: Edge; r: Edge; z0: number }, z1: number) => { const a = at(t.l, t.z0), b = at(t.r, t.z0), c = at(t.l, z1), d = at(t.r, z1); if (Math.max(b - a, d - c) > 0.02) out.push([[c, z1], [d, z1], [b, t.z0], [a, t.z0]]); };
  for (let k = 0; k + 1 < zs.length; k++) {
    const zm = (zs[k] + zs[k + 1]) / 2, row = E.filter((e) => e.z0 < zm && e.z1 > zm).sort((e, f) => at(e, zm) - at(f, zm)), on = new Array<boolean>(polys.length).fill(false), seen = new Set<string>(); let L: Edge | null = null;
    for (const e of row) { on[e.p] = !on[e.p]; let ok = on[0], a = false; for (let i = 1; i <= nA && !a; i++) a = on[i]; ok = ok && a; for (let i = nA + 1; i < on.length && ok; i++) if (on[i]) ok = false; if (ok && !L) L = e; else if (!ok && L) { const key = `${id.get(L)}|${id.get(e)}`; seen.add(key); if (!open.has(key)) open.set(key, { l: L, r: e, z0: zs[k] }); L = null; } }
    for (const [key, t] of open) if (!seen.has(key)) { close(t, zs[k]); open.delete(key); }
  }
  for (const t of open.values()) close(t, zs[zs.length - 1]); return out;
}
/** Draw a carved area, chunk by chunk. */
export function carpet(b: WorldBuilder, m: Mat, y: number, add: readonly (readonly P2[])[], cut: readonly (readonly P2[])[]): void {
  let a = Infinity, c = -Infinity, d = Infinity, e = -Infinity; for (const p of add) for (const [x, z] of p) { a = Math.min(a, x); c = Math.max(c, x); d = Math.min(d, z); e = Math.max(e, z); }
  for (let i = Math.floor(a / CHUNK); i * CHUNK < c; i++) for (let j = Math.floor(d / CHUNK); j * CHUNK < e; j++) { b.chunkAt((i + 0.5) * CHUNK, (j + 0.5) * CHUNK); for (const t of carve(add, cut, { minX: i * CHUNK, maxX: (i + 1) * CHUNK, minZ: j * CHUNK, maxZ: (j + 1) * CHUNK })) b.flat(t, y, m, { tris: QUAD }); }
}
const QUAD = [[0, 1, 2], [0, 2, 3]];
const box = (x0: number, z0: number, x1: number, z1: number): P2[] => [[x0, z1], [x1, z1], [x1, z0], [x0, z0]];

export interface Own { segments: RoadSegment[]; junctions: Junction[] }
/** Which junctions we draw: our own, and the two joints with Candy Coast and Redrock. The ring draws rW, rNW and rSW. */
const ours = (node: string): boolean => /^rw_[qmes]\d$/.test(node) || /^bDocks/.test(node);
export const ownRoads = (g: LaneGraph): Own => ({ segments: g.segments.filter((s) => s.district === 'rustwater'), junctions: g.junctions.filter((j) => ours(j.node)) });
export const roadShapes = (v: Own): P2[][] => [...v.segments.map((s) => [...offsetLine(s.pts, -s.halfWidth), ...offsetLine(s.pts, s.halfWidth).reverse()].map((p) => [p.x, p.z] as P2)), ...v.junctions.map((j) => j.outline.map((p) => [p.x, p.z] as P2))];

// ------------------------------------------------------------------ the floor
export function buildGround(b: WorldBuilder, g: LaneGraph, r: Rng): Own {
  const v = ownRoads(g), roads = roadShapes(v), wet = [canalPoly, dockPoly, ...bays];
  b.ground(FLOOR, Y); b.ground(canalPoly, SEA, true); for (const p of bays) b.ground(p, SEA, true); b.ground(box(DOCK.x0, DOCK.lane, DOCK.x1, DOCK.z1), DOCK.floor, true); b.ground(box(DOCK.x0, DOCK.z0, DOCK.x1, DOCK.lane), (x) => dockY(x), true);
  for (const s of [0, 1]) b.ground(box(BRIDGE.x - 7, s ? BRIDGE.hinge1 : BRIDGE.foot0, BRIDGE.x + 7, s ? BRIDGE.foot1 : BRIDGE.hinge0), (_x, z) => rampY(s ? BRIDGE.foot1 - z : z - BRIDGE.foot0), true);
  { const mine = new Set(v.segments.map((s) => s.road)); paveRoads(b, g, { rnd: () => r.next(), only: (id) => mine.has(id), node: ours }); }
  // zones of different floor, then the apron around them
  const zones: [Mat, P2[]][] = [
    [RW.yard, box(-849, -196, -710, -18)], [RW.oily, box(-849, 2, -712, 88)], [RW.bay, box(-688, 10, -560, 90)], [RW.yard, box(-690, -196, -562, -20)],
    [RW.oily, box(-690, 452, -562, 640)], [RW.yard, box(-688, 312, -560, 430)], [RW.bay, box(-858, 452, -712, 638)],
  ];
  zones.forEach(([m, p], i) => carpet(b, m, Y, [p], [...roads, ...wet, ...zones.slice(0, i).map((q) => q[1])])); carpet(b, RW.apron, Y, [FLOOR], [...roads, ...wet, ...zones.map((q) => q[1])]);
  // one thick slab per trapezoid
  for (const t of carve([FLOOR], [canalPoly, dockPoly, ...bays], { minX: -1000, maxX: -300, minZ: -400, maxZ: 900 })) b.solidPoly(t, -4, Y, 'concrete');
  edges(b, v); quays(b); lamps(b, v); return v;
}
/** Pale concrete strips along the asphalt, so the road reads even where the yard next to it is just as flat. */
function edges(b: WorldBuilder, v: Own): void {
  const m = withMat(Look.kerb, { variant: 'road', col: 0x8c8f88 }), u = (p: V3): V3 => ({ x: p.x, y: p.y + 0.022, z: p.z });
  for (const s of v.segments) for (const k of [-1, 1]) { const a = offsetLine(s.pts, k * s.halfWidth - (k < 0 ? 0.42 : 0)), c = offsetLine(s.pts, k * s.halfWidth + (k > 0 ? 0.42 : 0)); for (let i = 0; i + 1 < a.length; i++) { b.chunkAt(a[i].x, a[i].z); b.strip([u(a[i]), u(a[i + 1])], [u(c[i]), u(c[i + 1])], m); } }
  // hatched run-up to the bridge, and SLOW where nobody ever slows down
  for (const z of [111, 289]) for (const x of [-877.4, -872, -866.6]) decal(b, x, z, Y, 5.2, 3.6, 0, Look.marks, Marks.hatch);
  for (const [x, z, h] of [[-866, 62, Math.PI], [-878, 340, 0]] as const) decal(b, x, z, Y, 3.4, 2.8, h, Look.marks, Marks.slow);
}

// ------------------------------------------------------------------ quay walls
/** Profile of a low edge across its length, metres along local X: foot of the slope, crest, back of the crest, foot behind (the same as back = a vertical face), height. */
export interface Bank { foot: number; crest: number; back: number; out: number; h: number }
/** The edge of every quay, X = metres from the water. No wall: a car at speed hops over it and into the harbour in one piece, as the sea is the better joke. */
export const KERB: Bank = { foot: 1.35, crest: 0.62, back: 0.2, out: 0.2, h: 0.36 };
/** Beside the dry-dock ramps, X = metres into the lane, and round the tank farm. */
const RAIL: Bank = { foot: 0.95, crest: 0.3, back: 0, out: 0, h: 0.32 }; export const BUND: Bank = { foot: 1.25, crest: 0.3, back: -0.3, out: -1.25, h: 0.5 };
/** l metres of low edge in the current frame, along local Z. Nothing on wheels is ever stopped dead by it. gap = metres left open at each end of the drawing. */
export function bank(b: WorldBuilder, y: number, l: number, K: Bank, m: Mat, gap = 0.12): void {
  const a = -l / 2 + gap, c = l / 2 - gap, P = (x: number, h: number, z: number): V3 => ({ x, y: y + h, z }), v = l / 4;
  b.quad(P(K.foot, 0.01, c), P(K.foot, 0.01, a), P(K.crest, K.h, a), P(K.crest, K.h, c), m, 0, 0, v, 0.3, 0.7, 1); b.quad(P(K.crest, K.h, c), P(K.crest, K.h, a), P(K.back, K.h, a), P(K.back, K.h, c), m, 0, 0, v, 0.2); b.quad(P(K.out, 0, a), P(K.out, 0, c), P(K.back, K.h, c), P(K.back, K.h, a), m, 0, 0, v, 0.2, 0.6, 1);
  b.quad(P(K.out, 0, c), P(K.foot, 0.01, c), P(K.crest, K.h, c), P(K.back, K.h, c), m, 0, 0, 0.3, 0.2); b.quad(P(K.foot, 0.01, a), P(K.out, 0, a), P(K.back, K.h, a), P(K.crest, K.h, a), m, 0, 0, 0.3, 0.2);
  b.hull([-l / 2, l / 2].flatMap((z) => [P(K.foot + 0.05, -0.03, z), P(K.crest, K.h, z), P(K.back, K.h, z), P(K.out, -0.03, z)]), 'concrete');
}
/** Wall down into the water along a line. The water lies on the LEFT of the walking direction. rail = low sloped edge, left out in the gaps (metres along the line). */
export function quayEdge(b: WorldBuilder, pts: readonly P2[], o: { rail?: boolean; gaps?: [number, number][]; lamps?: number; fender?: boolean; lamp?: 'green' | 'red'; top?: number; phase?: number } = {}): void {
  const top = o.top ?? Y, hz = withMat(Look.hazard, { variant: 'road', gloss: 0.4 }); let s = 0;
  const inGap = (q: number) => !!o.gaps?.some(([a, c]) => q >= a && q <= c);
  for (let i = 0; i + 1 < pts.length; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[i + 1], L = Math.hypot(bx - ax, bz - az), dx = (bx - ax) / L, dz = (bz - az) / L, nx = dz, nz = -dx, n = Math.max(1, Math.round(L / 40)); // n = towards the water
    const p = (t: number, out: number, y: number): V3 => ({ x: ax + dx * t + nx * out, y, z: az + dz * t + nz * out }), mark = (t: number) => b.chunkAt(ax + dx * t, az + dz * t);
    for (let k = 0; k < n; k++) {
      const t0 = (L * k) / n, t1 = (L * (k + 1)) / n, u0 = t0 / 5, u1 = t1 / 5; mark((t0 + t1) / 2); // seen from the water the start of the line is on the right
      b.quad(p(t1, 0, -5), p(t0, 0, -5), p(t0, 0, SEA + 1.1), p(t1, 0, SEA + 1.1), RW.slime, u1, 0, u0, 0.8, 0.4, 0.8); b.quad(p(t1, 0, SEA + 1.1), p(t0, 0, SEA + 1.1), p(t0, 0, top), p(t1, 0, top), RW.quay, u1, 0, u0, 0.4, 0.7, 1);
      b.quad(p(t1, 0.02, top + 0.02), p(t0, 0.02, top + 0.02), p(t0, -0.7, top + 0.02), p(t1, -0.7, top + 0.02), hz, t1 / 4, 0, t0 / 4, 0.17);
    }
    const h = Math.atan2(-dx, -dz), at = (t: number, f: () => void) => { const q = p(t, 0, 0); b.chunkAt(q.x, q.z); b.at(q.x, 0, q.z, h, f); }; // local -Z along the edge, +X away from the water
    if (o.rail !== false) for (let q = 0; q < L; q += 8) { const l = Math.min(8, L - q); if (l < 1 || inGap(s + q + l / 2)) continue; at(q + l / 2, () => bank(b, top, l, KERB, RW.crane)); }
    if (o.fender !== false) for (let q = 5; q < L - 2; q += 13) at(q, () => b.det(() => b.box(-0.35, SEA + 0.4, 0, 0.6, 2.1, 1.1, Look.black, { bevel: 0.1 })));
    const every = o.lamps ?? 26; if (every) for (let q = every / 2 + (o.phase ?? 0); q < L - 1; q += every) { if (inGap(s + q)) continue; const red = o.lamp === 'red', t = red ? Tube.red : RW.green; at(q, () => { b.cyl(1.15, top, 0, 0.2, 0.85, Look.metalDark, { seg: 6 }); b.cyl(1.15, top + 0.85, 0, 0.17, 0.3, t, { seg: 6 }); b.cyl(1.15, top + 1.15, 0, 0.26, 0.1, Look.metalDark, { seg: 6 }); b.lamp({ x: 1.0, y: top + 1, z: 0, color: red ? Neon.red : Neon.green, intensity: 0.5, radius: 8.5, halo: 1.5 }); }); }
    s += L;
  }
}
function quays(b: WorldBuilder): void {
  const E = EDGE, C = CANAL, x1 = C.x1, gangN: [number, number][] = [[x1 - -688, x1 - -712]], gangS: [number, number][] = [[-712 - E, -688 - E]];
  // walking with the water on the left: north along the west quay, so the sea is at -X
  const X = BAY.x, bite = (n: number): P2[] => { const [a, c] = BAY.z[n]; return [[E, c], [X, c], [X, a], [E, a]]; };
  quayEdge(b, [[E, C.z0], ...bite(0), [E, -225]], { phase: 4 }); quayEdge(b, [[E, 700], ...bite(2), ...bite(1), [E, C.z1]], { phase: 9 });
  quayEdge(b, [[x1, C.z0], [E, C.z0]], { gaps: gangN, phase: 6 }); quayEdge(b, [[E, C.z1], [x1, C.z1]], { gaps: gangS, phase: 3 }); quayEdge(b, [[x1, C.z1], [x1, C.z0]], { lamps: 14 });
  // lock gates at the head of the canal
  for (const s of [-1, 1]) b.at(x1 - 2.5, 0, 200, 0, () => { b.box(0, -5, s * 14, 1.2, 6.6, 26, RW.rust, { bevel: 0.1 }); b.box(0.3, 1.6, s * 14, 2.2, 0.14, 26, RW.steel, { bottom: true }); b.det(() => { for (let i = -5; i <= 5; i++) b.beam(1.3, 1.7, s * 14 + i * 2.4, 1.3, 2.7, s * 14 + i * 2.4, 0.07, Look.hazard); }); b.beam(1.3, 2.7, s * 1.5, 1.3, 2.7, s * 27, 0.09, Look.hazard); });
  dryDock(b);
}
/** The empty half of the dock is a road: down, along, up and out over the street. The other half is for the ship. */
function dryDock(b: WorldBuilder): void {
  const D = DOCK, w = RW.quay, F = D.floor, mx = (D.x0 + D.x1) / 2, W = D.x1 - D.x0; b.chunkAt(mx, D.z0);
  const cuts = DOCK_X; // north wall faces south
  for (let i = 0; i + 1 < cuts.length; i++) { const a = cuts[i], c = cuts[i + 1]; b.quad({ x: a, y: Math.min(dockY(a), Y), z: D.z0 }, { x: c, y: Math.min(dockY(c), Y), z: D.z0 }, { x: c, y: Y, z: D.z0 }, { x: a, y: Y, z: D.z0 }, w, a / 5, 0, c / 5, 1, 0.5, 1); }
  b.solid(mx, F / 2, D.z0 - 0.3, W / 2, -F / 2 + Y - 0.05, 0.3, 'wall'); b.solid(mx, F / 2, D.z1 + 0.3, W / 2, -F / 2 + Y - 0.05, 0.3, 'wall');
  b.wall(D.x1, D.z1, D.x0, D.z1, F, Y, w, 0, 0.45, 1); b.wall(D.x0, D.z1, D.x0, D.lane, F, Y, w, 0, 0.45, 1); b.wall(D.x1, D.lane, D.x1, D.z1, F, Y, w, 0, 0.45, 1);
  for (const [k, h] of [[1.8, 1.8], [0.9, 3.6]]) b.box(mx, F, D.z1 - k / 2, W, h, k, w, { aoBase: 0.6, solid: 'wall' });
  b.quad({ x: D.x0, y: F, z: D.z1 }, { x: D.x1, y: F, z: D.z1 }, { x: D.x1, y: F, z: D.lane }, { x: D.x0, y: F, z: D.lane }, RW.oily, 0, 0, 14, 2.2, 0.75, 0.75);
  const xs = DOCK_X, S = (z: number) => xs.map((x) => ({ x, y: dockY(x) + 0.004, z })), lane = withMat(Look.asphaltOld, { col: 0x4a4f50 });
  for (let i = 0; i + 1 < xs.length; i++) { b.chunkAt((xs[i] + xs[i + 1]) / 2, D.z0); b.strip(S(D.z0).slice(i, i + 2), S(D.lane).slice(i, i + 2), lane, { aoL: 0.7, aoR: 1 }); }
  for (let i = 0; i + 1 < xs.length; i++) b.hull([xs[i], xs[i + 1]].flatMap((x) => [D.z0 - 0.3, D.lane].flatMap((z) => [{ x, y: dockY(x), z }, { x, y: dockY(x) - 1.6, z }])), 'concrete'); // solid wedges: a thin sheet would let noses dip through
  b.solid(mx, F - 1, (D.lane + D.z1) / 2, W / 2 + 1, 1, (D.z1 - D.lane) / 2 + 0.5, 'concrete'); b.solid(mx, F - 4, (D.z0 + D.z1) / 2, W / 2 + 1, 1, 19, 'concrete');
  // sides of both ramps, seen from the ship, with a low edge on top
  for (let i = 0; i + 1 < xs.length; i++) {
    const a = xs[i], c = xs[i + 1], ya = dockY(a), yc = dockY(c); if (a >= D.in && c <= D.out) continue; b.chunkAt((a + c) / 2, D.lane);
    b.quad({ x: a, y: F, z: D.lane }, { x: c, y: F, z: D.lane }, { x: c, y: yc, z: D.lane }, { x: a, y: ya, z: D.lane }, w, a / 5, 0, c / 5, 1, 0.5, 1);
    b.at((a + c) / 2, (ya + yc) / 2, D.lane, Math.PI / 2, () => bank(b, 0, Math.hypot(c - a, yc - ya), RAIL, withMat(Look.hazard, { variant: 'road' }), 0), -Math.atan2(yc - ya, c - a));
  }
  // the lip sticks out a metre over the edge
  const e = D.x1 - 5, ye = dockY(e); b.quad({ x: D.x1, y: Y, z: D.lane }, { x: D.x1, y: Y, z: D.z0 }, { x: D.x1, y: D.lip, z: D.z0 }, { x: D.x1, y: D.lip, z: D.lane }, Look.hazard, 0, 0, 4, 0.25);
  b.quad({ x: D.x1, y: Y - 0.1, z: D.z0 }, { x: e, y: Y - 0.1, z: D.z0 }, { x: e, y: ye, z: D.z0 }, { x: D.x1, y: D.lip, z: D.z0 }, w, 0, 0, 1, 0.2);
}

// ------------------------------------------------------------------ lamps
function lamps(b: WorldBuilder, v: Own): void {
  for (const s of v.segments) {
    const step = s.halfWidth > 11 ? 32 : 40, L = lengthOf(s.pts);
    for (const side of [1, -1] as const) curbside(s, side, step, 1.3, (x, z, h) => { if (b.isClear(x, z, 1.2)) put(b, 'lamp', x, z, h); }, side > 0 ? 6 : 6 + step / 2, Math.min(4, L * 0.1));
  }
}
