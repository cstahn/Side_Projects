/**
 * THE HILL OVER THE HILLCUT TUNNEL. The road cuts the land (terrain.ts); this is the piece of hill that is put back on top of it.
 * ring.ts makes the collider from lidRows(), horizon.ts draws the same rows with the material of the land (Terrain.cover), so nobody can see where the land ends and the lid begins.
 * A baked map no longer knows the land as it was before the roads, so that is worked out here again, for this one hill (tests/hillcut.test.ts compares it with the real thing).
 */
import type { V3 } from '../../core/types';
import type { P2 } from '../builder';
import type { LaneGraph, RoadPt } from '../lanes';
import { lengthOf } from '../roads';
import { HILL_BOX, hillY } from './glasshouse-plan';
import { FIRE } from './hill-road';
import { baseHeight, RING } from './plan';
import { piece, spot } from './ring-kit';
import { LEGS } from './ring-road';

export const circle = (x: number, z: number, r: number, n = 20): P2[] => Array.from({ length: n }, (_, i) => [x + Math.cos((-i / n) * Math.PI * 2) * r, z + Math.sin((-i / n) * Math.PI * 2) * r] as P2);
/** A spur of the hill for the tunnel to go through. */
export const SPUR_BOX = { minX: 480, maxX: 740, minZ: -10, maxZ: 262 } as const;
export const spur = (x: number, z: number, y: number): number => { const a = (x - 566) / (x < 566 ? 82 : 170), c = (z - 128) / 128, d = a * a + c * c * c * c; return d >= 1 ? y : Math.max(y, y + (1 - d) ** 1.5 * Math.max(0, 31 - y * 0.75)); };
/** Level ground round the junctions of the ring: radius and how far it runs out into the land. */
export const NODE_R = (id: string): number => (id === 'rS' || id === 'rSW' ? 58 : 46), NODE_BLEND = (y: number): number => 14 + y * 1.5;

const CELL = 4, seen = new Map<number, number>(), sm = (a: number, b: number, x: number): number => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const within = (r: { minX: number; maxX: number; minZ: number; maxZ: number }, x: number, z: number): boolean => x >= r.minX && x <= r.maxX && z >= r.minZ && z <= r.maxZ;
const PADS = RING.map((n) => ({ y: n.y, blend: NODE_BLEND(n.y), r: NODE_R(n.id), x: n.x, z: n.z, p: circle(n.x, n.z, NODE_R(n.id)) }));
function outside(p: readonly P2[], x: number, z: number): number { let hit = false, m = Infinity; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const a = p[i], b = p[j]; if (a[1] > z !== b[1] > z && x < ((b[0] - a[0]) * (z - a[1])) / (b[1] - a[1]) + a[0]) hit = !hit; const dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1))); m = Math.min(m, Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t)); } return hit ? 0 : m; }
/** One point of the land's grid. */
function grid(i: number, j: number): number {
  const k = (i + 4096) * 8192 + j + 4096, o = seen.get(k); if (o !== undefined) return o; const x = i * CELL, z = j * CELL; let y = baseHeight(x, z); if (within(HILL_BOX, x, z)) y = hillY(x, z, y); if (within(SPUR_BOX, x, z)) y = spur(x, z, y);
  for (const p of PADS) if (Math.hypot(x - p.x, z - p.z) < p.r + p.blend + 1) { const d = outside(p.p, x, z); if (d < p.blend) y += (p.y - y) * (1 - sm(0, p.blend, d)); } seen.set(k, y); return y;
}
/** Height of the hill before the road was cut into it. Same triangles as the land. */
export function hillBefore(x: number, z: number): number { const u0 = x / CELL, v0 = z / CELL, i = Math.floor(u0), j = Math.floor(v0), u = u0 - i, v = v0 - j, b = grid(i + 1, j), c = grid(i, j + 1); if (u + v < 1) { const a = grid(i, j); return a + u * (b - a) + v * (c - a); } const d = grid(i + 1, j + 1); return d + (1 - u) * (c - d) + (1 - v) * (b - d); }

export const TUNNEL: readonly [number, number] = [44, 224]; const REACH = 48, STEP = 4;
/** The Fire Break ends beside the bore. Its trench goes on into the lid and climbs out on top of the hill, or whoever comes down it would drive in under the grass. The first two points are its own last ones. */
const WAY_OUT: readonly V3[] = [...FIRE.slice(-2), { x: 582, y: 32, z: 111.5 }, { x: 570, y: 36.3, z: 113 }, { x: 562, y: 36.6, z: 113.6 }];
/** Metres to that way, and its height there. */
function wayOut(x: number, z: number): [number, number] { let d = 1e9, y = 0; for (let i = 1; i < WAY_OUT.length; i++) { const a = WAY_OUT[i - 1], b = WAY_OUT[i], dx = b.x - a.x, dz = b.z - a.z, t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz))), q = Math.hypot(x - a.x - dx * t, z - a.z - dz * t); if (q < d) { d = q; y = a.y + (b.y - a.y) * t; } } return [d, y]; }
export const onWayOut = (x: number, z: number, room = 9): boolean => wayOut(x, z)[0] < room;
/** How bare the ground is there, 0..1. */
export const wornOff = (x: number, z: number): number => { const [d] = wayOut(x, z); return 1 - sm(3.5, 9, d); };
/** The line of the road from the start of its own segment, and where on it the tunnel is. */
export function tunnelOf(g: LaneGraph): { pts: readonly RoadPt[]; a: number; z: number; hw: number } | null {
  const s = g.segments.find((q) => q.road === 'ring-hillcut'), leg = LEGS.find((l) => l.id === 'ring-hillcut'), n = RING.find((q) => q.id === leg?.from); if (!s || !n) return null; const t0 = Math.hypot(s.pts[0].x - n.x, s.pts[0].z - n.z); return { pts: s.pts, a: TUNNEL[0] - t0, z: TUNNEL[1] - t0, hw: s.halfWidth };
}
/** Rows of points across the hill from portal to portal. Right over the road it is never lower than the roof of the bore. */
export function lidRows(pts: readonly RoadPt[], a: number, z: number, hw: number): V3[][] {
  const W = hw + 0.5, n = Math.round(REACH / STEP), rows = piece(pts, a, z, STEP), L = lengthOf(rows); return rows.map((p, i) => { const q = spot(rows, (L * i) / (rows.length - 1)); return Array.from({ length: 2 * n + 1 }, (_, k) => { const off = (k - n) * STEP, x = p.x + q.rx * off, zz = p.z + q.rz * off, over = p.y + 9.6, hill = Math.max(hillBefore(x, zz), 0), [d, Y] = wayOut(x, zz), low = hill + (Y - hill) * (1 - sm(7, 16, d)) /* the same section as Terrain.path() cuts */, y = Math.max(low, low + (over - low) * sm(W + 11, W + 2, Math.abs(off))); return { x, y, z: zz }; }); });
}
/** Is the land itself there already? Then the lid leaves this square out. */
export const covered = (groundY: (x: number, z: number) => number, ...p: V3[]): boolean => p.every((q) => groundY(q.x, q.z) > q.y - 0.06);
