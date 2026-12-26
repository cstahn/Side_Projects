/**
 * RUSTWATER underfoot: asphalt, concrete aprons with exact holes for roads, canal and dry dock, quay walls with green edge lamps,
 * and the colliders of the platform. `carve` is the tool: union of shapes minus other shapes, cut into neat trapezoids.
 */
import type { V3 } from '../../core/types';
import type { Rng } from '../../core/rng';
import { CHUNK, glow, inPoly, mat, rectAt, withMat, type Mat, type P2, type WorldBuilder } from '../builder';
import { offsetLine, type Junction, type LaneGraph, type RoadSegment } from '../lanes';
import { curbside, decal, lengthOf, paveRoads, until } from '../roads';
import { put } from './furniture';
import { Look, Marks, Neon } from './looks';
import { skid, stain, TONE, toward } from './rustwater-kit';
import { BAY, bays, BRIDGE, CANAL, canalPoly, DOCK, DOCK_X, dockPoly, dockY, EDGE, FLOOR, rampY, SEA, Y } from './rustwater-layout';

// ------------------------------------------------------------------ looks of this district
export const RW = {
  // floors: worn concrete plates, patched asphalt, block paving, ballast
  apron: mat(0x827e76, { layer: 1, m: 8, col2: 0x625d54, gloss: 0.2, variant: 'road' }), // the stones show; its joints are drawn (seams)
  yard: mat(0x63625f, { layer: 1, m: 9, col2: 0x3a3936, gloss: 0.25, variant: 'road' }),
  bay: mat(0x85807a, { layer: 2, m: 3, col2: 0x4b4742, gloss: 0.22, variant: 'road' }),
  oily: mat(0x4d4c4a, { layer: 1, m: 7, col2: 0x262524, gloss: 0.35, variant: 'road' }),
  ballast: mat(0x7d776e, { layer: 37, m: 3, col2: 0x5b4f43, gloss: 0.05, variant: 'road' }),
  // walls and steel
  quay: mat(0x7b776f, { layer: 3, m: 5, col2: 0x4a4741, gloss: 0.12 }),
  slime: mat(0x343a30, { layer: 3, m: 4, col2: 0x1c211a, gloss: 0.45 }),
  rust: mat(0x6e5143, { layer: 11, m: 4, col2: 0x4c2f22, gloss: 0.12 }),
  steel: mat(0x7a8286, { layer: 11, m: 4, col2: 0x6a4a36, gloss: 0.3 }),
  teal: mat(0x5a6765, { layer: 11, m: 4, col2: 0x5a4334, gloss: 0.3 }),
  white: mat(0xaeb0ab, { layer: 11, m: 4, col2: 0x7b5a42, gloss: 0.3 }),
  crane: mat(0xa9582f, { gloss: 0.35 }), craneDark: mat(0x4f5559, { gloss: 0.32 }),
  yellow: mat(0xb68b2c, { layer: 3, m: 4, col2: 0x6f6a60, gloss: 0.2 }),
  salt: mat(0xb9bab6, { layer: 14, m: 5, col2: 0x8f8d86, gloss: 0.1 }),
  flood: glow(0xeef3ff, 0.72), dim: glow(0xffc890, 0.12),
  green: glow(Neon.green, 0.55),
} as const;
export const FLOODLIGHT = 0xb0d2ff;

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
/** Slow noise, -1 to 1, about `size` metres from hill to hill. */
const wave = (x: number, z: number, size: number): number => { const X = x / size, Z = z / size, i = Math.floor(X), j = Math.floor(Z), u = X - i, v = Z - j, h = (a: number, c: number): number => { const q = Math.sin(a * 127.1 + c * 311.7) * 43758.5453; return (q - Math.floor(q)) * 2 - 1; }, k = (t: number) => t * t * (3 - 2 * t), a = h(i, j) + (h(i + 1, j) - h(i, j)) * k(u), c = h(i, j + 1) + (h(i + 1, j + 1) - h(i, j + 1)) * k(u); return a + (c - a) * k(v); };
/** Years of use: the same floor, paler where wheels and sun have been, darker and browner where dirt and water lie. */
const worn = (m: Mat, x: number, z: number): Mat => { const k = Math.max(-1, Math.min(1, (wave(x, z, 74) * 0.55 + wave(x + 90, z - 40, 43) * 0.6 - 0.12) * 1.5)); return k > 0 ? toward(m, 0xb3aea3, k * 0.34) : toward(m, 0x332e28, -k * 0.55); };
const CELL = CHUNK / 3;
/** Draw a carved area in cells of 53 m: every corner has its own shade, so the floor never looks like one sheet of wallpaper. */
export function carpet(b: WorldBuilder, m: Mat, y: number, add: readonly (readonly P2[])[], cut: readonly (readonly P2[])[]): void {
  let a = Infinity, c = -Infinity, d = Infinity, e = -Infinity; for (const p of add) for (const [x, z] of p) { a = Math.min(a, x); c = Math.max(c, x); d = Math.min(d, z); e = Math.max(e, z); }
  for (let i = Math.floor(a / CELL); i * CELL < c; i++) for (let j = Math.floor(d / CELL); j * CELL < e; j++) {
    const T = carve(add, cut, { minX: i * CELL, maxX: (i + 1) * CELL, minZ: j * CELL, maxZ: (j + 1) * CELL }); if (!T.length) continue; b.chunkAt((i + 0.5) * CELL, (j + 0.5) * CELL); const s = b['sink'](m.variant);
    for (const t of T) { const n = s.n; for (const [x, z] of t) b.vert(s, x, y, z, 0, 1, 0, x / m.us, z / m.vs, worn(m, x, z), 1); b.tri(s, n, n + 1, n + 2); b.tri(s, n, n + 2, n + 3); }
  }
}
const SEAM = mat(0x35332f, { layer: 33, m: 2, gloss: 0.3, variant: 'road' });
/** Joints of a floor cast in plates of 6 x 6 m, along both directions of the map, wherever the carved floor lies. Gone from 120 m on. */
function seams(b: WorldBuilder, y: number, add: readonly (readonly P2[])[], cut: readonly (readonly P2[])[]): void {
  let a = Infinity, c = -Infinity, d = Infinity, e = -Infinity; for (const p of add) for (const [x, z] of p) { a = Math.min(a, x); c = Math.max(c, x); d = Math.min(d, z); e = Math.max(e, z); } const G = 6, W = 0.024, GAP = 0.5; /* a hand's breadth away from kerbs and walls */
  for (let i = Math.floor(a / CELL); i * CELL < c; i++) for (let j = Math.floor(d / CELL); j * CELL < e; j++) {
    const B = { minX: i * CELL, maxX: (i + 1) * CELL, minZ: j * CELL, maxZ: (j + 1) * CELL }, T = carve(add, cut, B); if (!T.length) continue; b.chunkAt((i + 0.5) * CELL, (j + 0.5) * CELL);
    /** Joins pieces that touch and draws what is longer than a metre. */
    const lay = (S: [number, number][], q: (t: number, o: number) => V3): void => { S.sort((p, r) => p[0] - r[0]); const J: [number, number][] = []; for (const p of S) { const l = J[J.length - 1]; if (l && p[0] < l[1] + 0.05) l[1] = Math.max(l[1], p[1]); else J.push([...p]); } for (const [p, r] of J) if (r - p > 1 + GAP) { const f = p < 0.01 ? p : p + GAP, g = r > CELL - 0.01 ? r : r - GAP; b.strip([q(f, W), q(g, W)], [q(f, -W), q(g, -W)], SEAM); } };
    until(b, 'road', 2, () => {
      for (let z = Math.ceil(B.minZ / G) * G; z < B.maxZ; z += G) { const S: [number, number][] = []; for (const t of T) { const z1 = t[0][1], z0 = t[2][1]; if (z < z0 || z > z1) continue; const k = (z - z0) / (z1 - z0 || 1); S.push([t[3][0] + (t[0][0] - t[3][0]) * k - B.minX, t[2][0] + (t[1][0] - t[2][0]) * k - B.minX]); } lay(S, (t, o) => ({ x: B.minX + t, y: y + 0.01, z: z - o })); }
      for (let x = Math.ceil(B.minX / G) * G; x < B.maxX; x += G) { const S: [number, number][] = []; for (const t of T) { const z1 = t[0][1], z0 = t[2][1]; let k0 = 0, k1 = 1; for (const [p, r, s] of [[t[3][0], t[0][0], 1], [t[2][0], t[1][0], -1]] as const) { const u = (p - x) * s, v = (r - x) * s; if (u > 0 && v > 0) { k0 = 1; k1 = 0; } else if (u > 0) k0 = Math.max(k0, u / (u - v)); else if (v > 0) k1 = Math.min(k1, u / (u - v)); } if (k1 > k0) S.push([z0 + (z1 - z0) * k0 - B.minZ, z0 + (z1 - z0) * k1 - B.minZ]); } lay(S, (t, o) => ({ x: x + o, y: y + 0.01, z: B.minZ + t })); }
    });
  }
}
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
    [RW.oily, box(-690, 452, -562, 640)], [RW.yard, box(-688, 312, -560, 430)], [RW.apron, box(-858, 452, -712, 638)],
  ];
  zones.forEach(([m, p], i) => carpet(b, m, Y, [p], [...roads, ...wet, ...zones.slice(0, i).map((q) => q[1])])); carpet(b, RW.apron, Y, [FLOOR], [...roads, ...wet, ...zones.map((q) => q[1])]);
  seams(b, Y, [FLOOR], [...roads, ...wet, ...zones.slice(0, 6).map((q) => q[1])]);
  // one thick slab per trapezoid
  for (const t of carve([FLOOR], [canalPoly, dockPoly, ...bays], { minX: -1000, maxX: -300, minZ: -400, maxZ: 900 })) b.solidPoly(t, -4, Y, 'concrete');
  edges(b, v); quays(b); lamps(b, v);
  const floorAt = (x: number, z: number): Mat | null => (!inPoly(FLOOR, x, z) || wet.some((p) => inPoly(p, x, z)) || roads.some((p) => inPoly(p, x, z)) ? null : (zones.find((q) => inPoly(q[1], x, z))?.[0] ?? RW.apron)); traces(b, v, floorAt); return v;
}
/** Do the points between i and j lie on the straight line from one to the other, to within 2 cm? */
const straight = (p: readonly V3[], i: number, j: number): boolean => { const A = p[i], B = p[j], dx = B.x - A.x, dy = B.y - A.y, dz = B.z - A.z, L = dx * dx + dy * dy + dz * dz || 1; for (let k = i + 1; k < j; k++) { const t = ((p[k].x - A.x) * dx + (p[k].y - A.y) * dy + (p[k].z - A.z) * dz) / L; if (Math.hypot(A.x + dx * t - p[k].x, A.y + dy * t - p[k].y, A.z + dz * t - p[k].z) > 0.02) return false; } return true; };
/** Pale concrete strips along the asphalt, so the road reads even where the yard next to it is just as flat. They begin 10 cm inside the road: its edge and the edge of the yard follow the same bend with different corners, and between them one saw the water. */
function edges(b: WorldBuilder, v: Own): void {
  const m = withMat(Look.kerb, { variant: 'road', col: 0xa9a59b }), u = (p: V3): V3 => ({ x: p.x, y: p.y + 0.022, z: p.z });
  for (const s of v.segments) for (const k of [-1, 1]) { const a = offsetLine(s.pts, k * s.halfWidth - (k < 0 ? 0.42 : 0.1)), c = offsetLine(s.pts, k * s.halfWidth + (k > 0 ? 0.42 : 0.1)); for (let i = 0, j = 1; i + 1 < a.length; i = j, j = i + 1) { while (j + 1 < a.length && Math.hypot(a[j + 1].x - a[i].x, a[j + 1].z - a[i].z) < 70 && straight(a, i, j + 1) && straight(c, i, j + 1)) j++; b.chunkAt((a[i].x + a[j].x) / 2, (a[i].z + a[j].z) / 2); b.strip([u(a[i]), u(a[j])], [u(c[i]), u(c[j])], m); } }
  // hatched run-up to the bridge, and SLOW where nobody ever slows down
  for (const z of [111, 289]) for (const x of [-877.4, -872, -866.6]) decal(b, x, z, Y, 5.2, 3.6, 0, Look.marks, Marks.hatch);
  for (const [x, z, h] of [[-866, 62, Math.PI], [-878, 340, 0]] as const) decal(b, x, z, Y, 3.4, 2.8, h, Look.marks, Marks.slow);
}

const FADED = mat(0xa6a297, { layer: 3, m: 4, col2: 0x7f7a70, gloss: 0.2, variant: 'road' });
const PATCH = mat(0x5a5854, { layer: 33, m: 2, col2: 0x2a2928, gloss: 0.3, variant: 'road' });
/** What years of lorries leave on the yards beside the roads: oil, rubber, rust, patches of new asphalt. Only where the whole mark lies on one kind of floor. */
function traces(b: WorldBuilder, v: Own, floorAt: (x: number, z: number) => Mat | null): void {
  const hash = (a: number, c: number): number => { const q = Math.sin(a * 91.17 + c * 47.31) * 43758.5453; return q - Math.floor(q); };
  const clean = (x: number, z: number, r: number): Mat | null => { const m = floorAt(x, z); if (!m || !b.isClear(x, z)) return null; for (let i = 0; i < 8; i++) if (floorAt(x + Math.cos(i * 0.785) * r, z + Math.sin(i * 0.785) * r) !== m) return null; return m; };
  v.segments.forEach((s, si) => { let L = 0; for (let i = 0; i + 1 < s.pts.length; i++) L += Math.hypot(s.pts[i + 1].x - s.pts[i].x, s.pts[i + 1].z - s.pts[i].z);
    for (const side of [1, -1]) for (let q = 5, k = 0; q < L - 4; q += 25, k++) {
      let i = 0, r = q; for (; i < s.pts.length - 2; i++) { const l = Math.hypot(s.pts[i + 1].x - s.pts[i].x, s.pts[i + 1].z - s.pts[i].z); if (r <= l) break; r -= l; } const A = s.pts[i], B = s.pts[i + 1], l = Math.hypot(B.x - A.x, B.z - A.z) || 1, dx = (B.x - A.x) / l, dz = (B.z - A.z) / l, u = hash(si * 3.1 + side, k), w = hash(k * 1.7, si + side * 5), off = side * (s.halfWidth + 3 + w * 11), x = A.x + dx * r - dz * off, z = A.z + dz * r + dx * off, h = Math.atan2(-dx, -dz) + u * 6.28;
      if (u < 0.42) { const R = 1 + w * 2.2, m = clean(x, z, R * 1.5); if (m) stain(b, x, z, R, R * 0.6, h, m, 0x1d1b19, 0.78, { y: Y + 0.008, seed: k * 2.3, gloss: 0.6 }); } // oil under a parked lorry
      else if (u < 0.55) { const R = 2 + w * 2.4, m = clean(x, z, R * 1.3); if (m) stain(b, x, z, R, R * 0.6, h, m, 0x7a4e33, 0.45, { y: Y + 0.008, seed: k }); } // rust ran out of something
      else if (u < 0.7) { const m = clean(x, z, 7); if (m) { const a = Math.atan2(dz, dx) + (w - 0.5) * 1.1, bend = (u - 0.62) * 0.7, p = Array.from({ length: 3 }, (_, n): P2 => { const t = (n / 2 - 0.5) * 12, e = a + bend * t * 0.35; return [x + Math.cos(e) * t, z + Math.sin(e) * t]; }); skid(b, p, m, Y + 0.011); } } // somebody turned here in a hurry
      else { const W = 2.2 + w * 4, D = 1.4 + ((w * 7) % 1) * 2.4, m = clean(x, z, Math.hypot(W, D) / 2 + 0.3); if (m) { b.chunkAt(x, z); b.det(() => b.flat(rectAt(x, z, W, D, Math.atan2(-dx, -dz) + (u > 0.9 ? Math.PI / 2 : 0)), Y + 0.0125, PATCH, { tris: [[0, 1, 2], [0, 2, 3]] })); } } // a hole that was filled
    } });
  // trenches that were dug for pipes and closed with asphalt, and lorry bays whose paint has almost gone
  const strip = (x: number, z: number, w: number, d: number, m: Mat, up: number): void => { const n = Math.ceil(Math.max(w, d) / 12); for (let i = 0; i < n; i++) { const X = w > d ? x + ((i + 0.5) / n - 0.5) * w : x, Z = w > d ? z : z + ((i + 0.5) / n - 0.5) * d, a = (w > d ? w / n : w) / 2, c = (w > d ? d : d / n) / 2, f = floorAt(X - a, Z - c); if (!f || [[a, -c], [a, c], [-a, c]].some(([p, q]) => floorAt(X + p, Z + q) !== f)) continue; b.chunkAt(X, Z); b.det(() => b.flat(rectAt(X, Z, a * 2, c * 2), Y + up, m, { tris: [[0, 1, 2], [0, 2, 3]] })); } };
  for (const [x, z, w, d] of [[-790, 556, 130, 0.9], [-752, 520, 0.8, 120], [-816, 545, 0.8, 60], [-626, 570, 110, 0.9], [-600, 540, 0.8, 90], [-780, 668, 150, 0.9], [-660, 672, 90, 0.8], [-770, 122, 140, 0.8], [-625, 140, 110, 0.9], [-740, 264, 0.8, 34], [-630, 262, 120, 0.9], [-790, 272, 100, 0.8], [-800, 386, 90, 0.8], [-736, 410, 0.8, 50], [-440, 600, 0.9, 150], [-470, 690, 80, 0.8], [-530, 20, 0.8, 90], [-530, -100, 0.8, 100]] as const) strip(x, z, w, d, PATCH, 0.0125);
  for (const [x, z, n, dir] of [[-792, 478, 8, 1], [-734, 506, 6, 1], [-672, 566, 9, 1], [-596, 572, 8, 1], [-836, 676, 14, 1], [-838, 386, 9, 1], [-448, 520, 12, 0], [-446, 676, 8, 1], [-530, -60, 9, 0], [-662, 134, 7, 1], [-640, 262, 8, 1], [-816, 262, 8, 1]] as const) for (let i = 0; i <= n; i++) dir ? strip(x + i * 3.8, z, 0.14, 11, FADED, 0.0115) : strip(x, z + i * 3.8, 11, 0.14, FADED, 0.0115);
  // and everywhere else, more thinly: what drips, rolls and leaks on a floor of sixty years
  for (let i = 0; i < 19; i++) for (let j = 0; j < 37; j++) { const u = hash(i * 1.3 + 7, j * 2.1), w = hash(j + 0.5, i * 3.7), x = -892 + i * 25 + u * 20, z = -218 + j * 25 + w * 20, R = 1.6 + ((u * 9) % 1) * 4.6; if (w < 0.68) continue; const m = clean(x, z, R * 1.45); if (m) stain(b, x, z, R, R * (0.35 + w * 0.45), u * 6.28, m, w > 0.86 ? 0x76553f : 0x1f1d1a, w > 0.86 ? 0.6 : 0.9 - R * 0.07, { y: Y + 0.008, seed: i + j, n: 6, gloss: 0.4 }); }
}

// ------------------------------------------------------------------ quay walls
/** Profile of a low edge across its length, metres along local X: foot of the slope, crest, back of the crest, foot behind (the same as back = a vertical face), height. */
const LOW = glow(0xffcf96, 0.7);
export interface Bank { foot: number; crest: number; back: number; out: number; h: number }
/** The edge of every quay, X = metres from the water. No wall: a car at speed hops over it and into the harbour in one piece, as the sea is the better joke. */
export const KERB: Bank = { foot: 1.35, crest: 0.62, back: 0.2, out: 0.2, h: 0.36 };
/** Beside the dry-dock ramps, X = metres into the lane, and round the tank farm. */
const RAIL: Bank = { foot: 0.95, crest: 0.3, back: 0, out: 0, h: 0.32 }; export const BUND: Bank = { foot: 1.25, crest: 0.3, back: -0.3, out: -1.25, h: 0.5 };
/** l metres of low edge in the current frame, along local Z. Nothing on wheels is ever stopped dead by it. gap = metres left open at each end of the drawing. */
export function bank(b: WorldBuilder, y: number, l: number, K: Bank, m: Mat, gap = 0.12): void { bankLook(b, y, l, K, m, gap); bankSolid(b, y, l, K); }
function bankLook(b: WorldBuilder, y: number, l: number, K: Bank, m: Mat, gap: number): void {
  const a = -l / 2 + gap, c = l / 2 - gap, P = (x: number, h: number, z: number): V3 => ({ x, y: y + h, z }), v = l / 4;
  b.quad(P(K.foot, 0.01, c), P(K.foot, 0.01, a), P(K.crest, K.h, a), P(K.crest, K.h, c), m, 0, 0, v, 0.3, 0.7, 1); b.quad(P(K.crest, K.h, c), P(K.crest, K.h, a), P(K.back, K.h, a), P(K.back, K.h, c), m, 0, 0, v, 0.2); b.quad(P(K.out, 0, a), P(K.out, 0, c), P(K.back, K.h, c), P(K.back, K.h, a), m, 0, 0, v, 0.2, 0.6, 1);
  b.quad(P(K.out, 0, c), P(K.foot, 0.01, c), P(K.crest, K.h, c), P(K.back, K.h, c), m, 0, 0, 0.3, 0.2); b.quad(P(K.foot, 0.01, a), P(K.out, 0, a), P(K.back, K.h, a), P(K.crest, K.h, a), m, 0, 0, 0.3, 0.2);
}
function bankSolid(b: WorldBuilder, y: number, l: number, K: Bank): void { b.hull([-l / 2, l / 2].flatMap((z) => [{ x: K.foot + 0.05, y: y - 0.03, z }, { x: K.crest, y: y + K.h, z }, { x: K.back, y: y + K.h, z }, { x: K.out, y: y - 0.03, z }]), 'concrete'); }
/** Wall down into the water along a line. The water lies on the LEFT of the walking direction. rail = low sloped edge, left out in the gaps (metres along the line). */
export function quayEdge(b: WorldBuilder, pts: readonly P2[], o: { rail?: boolean; gaps?: [number, number][]; lamps?: number; fender?: boolean; top?: number; phase?: number } = {}): void {
  const top = o.top ?? Y, coping = withMat(RW.quay, { variant: 'road', col: 0xa29d93, col2: 0x5a564f }); let s = 0;
  const inGap = (q: number) => !!o.gaps?.some(([a, c]) => q >= a && q <= c);
  for (let i = 0; i + 1 < pts.length; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[i + 1], L = Math.hypot(bx - ax, bz - az), dx = (bx - ax) / L, dz = (bz - az) / L, nx = dz, nz = -dx, n = Math.max(1, Math.round(L / 40)); // n = towards the water
    const p = (t: number, out: number, y: number): V3 => ({ x: ax + dx * t + nx * out, y, z: az + dz * t + nz * out }), mark = (t: number) => b.chunkAt(ax + dx * t, az + dz * t);
    for (let k = 0; k < n; k++) {
      const t0 = (L * k) / n, t1 = (L * (k + 1)) / n, u0 = t0 / 5, u1 = t1 / 5; mark((t0 + t1) / 2); // seen from the water the start of the line is on the right
      b.quad(p(t1, 0, -5), p(t0, 0, -5), p(t0, 0, SEA + 1.1), p(t1, 0, SEA + 1.1), RW.slime, u1, 0, u0, 0.8, 0.4, 0.8); b.quad(p(t1, 0, SEA + 1.1), p(t0, 0, SEA + 1.1), p(t0, 0, top), p(t1, 0, top), RW.quay, u1, 0, u0, 0.4, 0.7, 1);
      b.quad(p(t1, 0.02, top + 0.02), p(t0, 0.02, top + 0.02), p(t0, -0.7, top + 0.02), p(t1, -0.7, top + 0.02), coping, t1 / 5, 0, t0 / 5, 0.14);
    }
    const h = Math.atan2(-dx, -dz), at = (t: number, f: () => void) => { const q = p(t, 0, 0); b.chunkAt(q.x, q.z); b.at(q.x, 0, q.z, h, f); }; // local -Z along the edge, +X away from the water
    if (o.rail !== false) { let run: [number, number] | null = null; const draw = (): void => { if (run) { const [a, c] = run; at((a + c) / 2, () => b.until(220, () => bankLook(b, top, c - a, KERB, RW.yellow, 0.04))); } run = null; };
      for (let q = 0; q < L; q += 8) { const l = Math.min(8, L - q); if (l < 1 || inGap(s + q + l / 2)) { draw(); continue; } at(q + l / 2, () => bankSolid(b, top, l, KERB)); if (run && (run as [number, number])[1] - (run as [number, number])[0] > 31) draw(); run = run ? [(run as [number, number])[0], q + l] : [q, q + l]; } draw(); }
    if (o.fender !== false) for (let q = 5; q < L - 2; q += 13) at(q, () => b.det(() => b.box(-0.35, SEA + 0.4, 0, 0.6, 2.1, 1.1, Look.black, { skipTop: false })));
    const every = o.lamps ?? 26; if (every) for (let q = every / 2 + (o.phase ?? 0); q < L - 1; q += every) { if (inGap(s + q)) continue; const sea = q % 78 < 26, t = sea ? RW.green : LOW; at(q, () => { b.det(() => { b.cyl(1.15, top, 0, 0.13, 0.92, Look.metalDark, { seg: 4, cap: false }); b.cyl(1.15, top + 0.92, 0, 0.11, 0.14, t, { seg: 4, cap: false }); b.flat([[1.0, 0.15], [1.3, 0.15], [1.3, -0.15], [1.0, -0.15]], top + 1.07, Look.metalDark, { tris: [[0, 1, 2], [0, 2, 3]] }); }); b.lamp({ x: 1.0, y: top + 1, z: 0, color: sea ? Neon.green : TONE.warm, intensity: sea ? 0.2 : 0.5, radius: 8.5, halo: 1 }); }); } // every third one is green: that is where ships look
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
  for (const s of [-1, 1]) b.at(x1 - 2.5, 0, 200, 0, () => { b.box(0, -5, s * 14, 1.2, 6.6, 26, RW.rust, { bevel: 0.1 }); b.box(0.3, 1.6, s * 14, 2.2, 0.14, 26, RW.steel, { bottom: true }); b.whole(() => { for (let i = -5; i <= 5; i++) b.beam(1.3, 1.7, s * 14 + i * 2.4, 1.3, 2.7, s * 14 + i * 2.4, 0.06, RW.yellow); }); b.beam(1.3, 2.7, s * 1.5, 1.3, 2.7, s * 27, 0.07, RW.yellow); });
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
  const xs = DOCK_X, S = (z: number) => xs.map((x) => ({ x, y: dockY(x) + 0.004, z })), lane = withMat(Look.asphaltOld, { col: 0x4d4c4a });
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
