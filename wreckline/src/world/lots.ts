/**
 * LOTS: the ground on which the houses that fall stand (houses-list.ts). Runs while the island is built (world.ts, mapSteps), so all of it is in the baked map; the houses themselves are put into the table of props while the game loads (houses.ts, unfold).
 *   keepLots(b)    after the districts have built and before anybody looks for free places (bend signs, meadows, kerbside): the lots are taken
 *   makeLots(b)    after everybody: clears out what still stands there, and levels the ground, so that no house stands on a plinth
 * A lot that is not level gets a flat yard at the height of its highest point, with soft edges a car drives over; what the yard is made of depends on what lies around it.
 */
import type { V3 } from '../core/types';
import { CHUNK, mat, rectAt, withMat, type Mat, type P2, type WorldBuilder } from './builder';
import { Look } from './districts/looks';
import { CROWN } from './headroom';
import { footOf } from './houses-kinds';
import { HOUSES, type HouseSpot } from './houses-list';
import { PROPS } from './propdefs';
import { CELL, T0, type Terrain } from './terrain';

/** Metres. clear = what may not stand round the footprint, yard = how far the level part reaches beyond the walls, even = the ground may differ by so much without a yard. soft = rise of its edge, least and most. */
export const LOT = { keep: 1.3, clear: .7, yard: .4, even: .09, soft: [.1, .2], reach: 3.4 } as const;
/** The footprint of a house and `more` metres round it. */
export const plot = (s: HouseSpot, more = 0): P2[] => { const [hx, hz] = footOf(s.kind); return rectAt(s.x, s.z, (hx + more) * 2, (hz + more) * 2, s.h); };
/** Metres from this point to the walls, 0 = inside. */
export const gap = (s: HouseSpot, x: number, z: number): number => { const [hx, hz] = footOf(s.kind), dx = x - s.x, dz = z - s.z, c = Math.cos(s.h), i = Math.sin(s.h); return Math.hypot(Math.max(0, Math.abs(c * dx - i * dz) - hx), Math.max(0, Math.abs(i * dx + c * dz) - hz)); };

/** Does the yard of a house reach this point? The ground there is made after everything else, so what counted on the old ground (the reflectors of eyes.ts) is wrong. */
export const inYard = (x: number, z: number, list: readonly HouseSpot[] = HOUSES): boolean => list.some((s) => s.kind !== 'scaffold' && Math.abs(s.x - x) < 16 && Math.abs(s.z - z) < 16 && gap(s, x, z) < LOT.yard + LOT.reach + .3);

export function keepLots(b: WorldBuilder, list: readonly HouseSpot[] = HOUSES): void { for (const s of list) b.clearZone(plot(s, s.kind === 'scaffold' ? .3 : LOT.keep)); }

export function makeLots(b: WorldBuilder, list: readonly HouseSpot[] = HOUSES): { swept: number; yards: number } {
  let swept = 0, yards = 0; const gone = new Set<object>();
  for (let i = b.props.length - 1; i >= 0; i--) { const p = b.props[i], s = list.find((l) => Math.abs(l.x - p.x) < 14 && Math.abs(l.z - p.z) < 14 && gap(l, p.x, p.z) < reachOf(p.type, p.scale ?? 1)); if (!s || Math.abs(b.groundY(p.x, p.z) - p.y) > 3) continue; b.props.splice(i, 1); swept++; for (const l of p.lights ?? []) gone.add(l); }
  if (gone.size) { let n = 0; for (const l of b.lamps) if (!gone.has(l)) b.lamps[n++] = l; b.lamps.length = n; }
  const T = b.terrain; for (const s of list) { if (s.kind !== 'scaffold' && yard(b, s)) yards++; if (!T) continue; // and no grass grows through its floor (turf.ts reads it here: 254 = covered)
    const at = (v: number): number => Math.round((v - T0) / CELL); for (let j = at(s.z) - 3; j <= at(s.z) + 3; j++) for (let i = at(s.x) - 3; i <= at(s.x) + 3; i++) { const k = j * T.side + i; if (T.roadGap[k] > 32 && gap(s, T0 + i * CELL, T0 + j * CELL) < 2.6) T.roadGap[k] = 254; } }
  return { swept, yards };
}
/** How near to the wall of a house the middle of a thing may stand: a tree needs room for its crown. */
const reachOf = (type: string, k: number): number => { const c = CROWN[type], h = PROPS[type]?.half; return c ? c[1] * k * .75 + .3 : LOT.clear + (h ? Math.min(h.x, h.z) * k : .3); };

/** What somebody has laid over the land here (pavement, forecourt, tarmac, ballast), so that a yard is made of the same. Asked at nine places in and round the yard: what most of them have. null = bare land. */
function around(b: WorldBuilder, s: HouseSpot, at: (u: number, v: number) => P2): Mat | null {
  const [hx, hz] = footOf(s.kind), Q = [-1, 0, 1].flatMap((i) => [-1, 0, 1].map((j) => at(i * (hx + 1.8), j * (hz + 1.8)))), best = Q.map(() => ({ y: -1e9, m: null as Mat | null }));
  for (const k of b.sinks.values()) { if (k.cx >= 100000) continue; const big = k.variant !== 'world', C = big ? 2 * CHUNK : CHUNK, x0 = big ? (k.cx * 2 - 1) * CHUNK : k.cx * CHUNK, z0 = big ? (k.cz * 2 - 1) * CHUNK : k.cz * CHUNK; if (s.x < x0 - 90 || s.x > x0 + C + 90 || s.z < z0 - 90 || s.z > z0 + C + 90) continue; const P = k.pos; for (const [I, n] of [[k.mass, k.nm], [k.det, k.nd]] as const) for (let q = 0; q < n; q += 3) {
    const a = I[q] * 3, e = I[q + 1] * 3, o = I[q + 2] * 3; if (Math.abs(P[a] - s.x) > 90 || Math.abs(P[a + 2] - s.z) > 90) continue; const x1 = P[e] - P[a], z1 = P[e + 2] - P[a + 2], x2 = P[o] - P[a], z2 = P[o + 2] - P[a + 2], up = z1 * x2 - x1 * z2; if (up < 1.5) continue;
    Q.forEach(([X, Z], i) => { const x = X - P[a], z = Z - P[a + 2], u = (z * x2 - x * z2) / up, v = (z1 * x - x1 * z) / up; if (u < 0 || v < 0 || u + v > 1) return; const y = P[a + 1] + (P[e + 1] - P[a + 1]) * u + (P[o + 1] - P[a + 1]) * v, d = y - b.groundY(X, Z); if (d < -.25 || d > .15 || y <= best[i].y) return; const j = I[q] * 4, T = k.uv, w = Math.hypot(T[I[q + 1] * 2] - T[I[q] * 2], T[I[q + 1] * 2 + 1] - T[I[q] * 2 + 1]), m = Math.max(1, Math.min(12, Math.hypot(x1, z1) / (w || 1))), hex = (A: Uint8Array): number => (A[j] << 16) | (A[j + 1] << 8) | A[j + 2]; best[i] = { y, m: mat(hex(k.col), { col2: hex(k.col2), layer: k.col2[j + 3], kind: k.mat[j], gloss: k.mat[j + 1] / 255, m, variant: k.variant }) }; });
  } }
  const votes = new Map<string, { n: number; m: Mat }>(); let none = 0; for (const { m } of best) { if (!m) { none++; continue; } const id = `${m.col}|${m.layer}`, v = votes.get(id); if (v) v.n++; else votes.set(id, { n: 1, m }); } const top = [...votes.values()].sort((p, q) => q.n - p.n)[0]; return top && top.n >= none ? top.m : null;
}
/** Where a district has picked the colours of the land by hand (goods yards, back lots) the yard wears the same. */ const dyed = (T: Terrain | null | undefined, x: number, z: number, m: Mat): Mat => { const n = T ? T.paintOf[Math.floor((z - T0) / CELL) * (T.side - 1) + Math.floor((x - T0) / CELL)] : 0, d = n ? T!.dyes[n - 1] : null; return d ? withMat(m, { col: d[0] & 0xffffff, col2: d[1] & 0xffffff }) : m; };
const SAND = withMat(Look.dirt, { col: 0xa08a68, col2: 0x74604a }), RED = withMat(Look.dirt, { col: 0x93694a, col2: 0x664632 }), TARMAC = withMat(Look.asphaltWorn, { variant: 'world' });
function yard(b: WorldBuilder, s: HouseSpot): boolean {
  const [hx, hz] = footOf(s.kind), X = hx + LOT.yard, Z = hz + LOT.yard, c = Math.cos(s.h), i = Math.sin(s.h), at = (u: number, v: number): P2 => [s.x + c * u + i * v, s.z - i * u + c * v]; let lo = 1e9, hi = -1e9;
  for (let u = -8; u <= 8; u++) for (let v = -8; v <= 8; v++) { const [x, z] = at(X * u / 8, Z * v / 8), y = b.groundY(x, z); lo = Math.min(lo, y); hi = Math.max(hi, y); } if (hi - lo < LOT.even) return false;
  const top = hi + .015, T = b.terrain, kind = T?.surfaceAt(s.x, s.z) ?? 'concrete', m = around(b, s, at) ?? dyed(T, s.x, s.z, kind === 'asphalt' ? TARMAC : kind === 'concrete' ? Look.concrete : s.z < -430 ? RED : kind === 'sand' ? SAND : Look.dirt), slope = Math.max(LOT.soft[0], Math.min(LOT.soft[1], (hi - lo) / 2.6));
  // round the yard, every two metres and a bit and once more at every corner: how far out does its edge come down to the ground?
  const rim: { p: V3; q: V3 }[] = [], corner = [[X, -Z], [-X, -Z], [-X, Z], [X, Z]] as const, out = [[0, -1], [-1, 0], [0, 1], [1, 0]] as const, H = Math.SQRT1_2;
  const edge = (u: number, v: number, nx: number, nz: number): void => { const [x, z] = at(u, v), dx = c * nx + i * nz, dz = -i * nx + c * nz; let d = .3; while (d < LOT.reach && top - slope * d > b.groundY(x + dx * d, z + dz * d) - .01) d += .15; d += .15; rim.push({ p: { x, y: top, z }, q: { x: x + dx * d, y: Math.min(top - slope * d, d >= LOT.reach ? b.groundY(x + dx * d, z + dz * d) - .05 : 1e9), z: z + dz * d } }); };
  for (let k = 0; k < 4; k++) { const [u0, v0] = corner[k], [u1, v1] = corner[(k + 1) % 4], [nx, nz] = out[k], [px, pz] = out[(k + 3) % 4], n = Math.max(2, Math.round(Math.hypot(u1 - u0, v1 - v0) / 2.4)); edge(u0, v0, (nx + px) * H, (nz + pz) * H); for (let e = 0; e <= n; e++) edge(u0 + (u1 - u0) * e / n, v0 + (v1 - v0) * e / n, nx, nz); }
  b.chunkAt(s.x, s.z); const P = (u: number, v: number): V3 => { const [x, z] = at(u, v); return { x, y: top, z }; }; b.quad(P(-X, Z), P(X, Z), P(X, -Z), P(-X, -Z), m, 0, 0, 2 * X / m.us, 2 * Z / m.vs);
  let run = 0; for (let k = 0; k < rim.length; k++) { const a = rim[k], e = rim[(k + 1) % rim.length], w = Math.max(Math.hypot(a.q.x - e.q.x, a.q.z - e.q.z), .01), d = Math.hypot(a.q.x - a.p.x, a.q.z - a.p.z); b.quad(a.q, e.q, e.p, a.p, m, run / m.us, 0, (run + w) / m.us, d / m.vs, .85, 1); run += w; }
  b.hull([...rim.flatMap((r) => [r.p, r.q]), ...corner.map(([u, v]) => ({ ...P(u, v), y: lo - .3 }))], kind === 'wall' || kind === 'water' ? 'concrete' : kind);
  const all = rim.map((r): P2 => [r.q.x, r.q.z]); b.ground(all, frozen(b.groundExact, all, (x, z) => top - slope * Math.max(0, gap(s, x, z) - LOT.yard)), true); return true;
}
/** The greater of the old ground and the yard. The old ground is asked only before the yard itself counts as ground, else it would ask itself for ever. */
function frozen(old: (x: number, z: number) => number, poly: readonly P2[], yard: (x: number, z: number) => number): (x: number, z: number) => number {
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const [x, z] of poly) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); } const S = .5, w = Math.ceil((x1 - x0) / S) + 3, h = Math.ceil((z1 - z0) / S) + 3, H = new Float32Array(w * h); x0 -= S; z0 -= S; for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) H[j * w + i] = old(x0 + i * S, z0 + j * S);
  return (x, z) => { const u = Math.min(w - 1.001, Math.max(0, (x - x0) / S)), v = Math.min(h - 1.001, Math.max(0, (z - z0) / S)), i = u | 0, j = v | 0, a = u - i, c = v - j, k = j * w + i; return Math.max((H[k] * (1 - a) + H[k + 1] * a) * (1 - c) + (H[k + w] * (1 - a) + H[k + w + 1] * a) * c, yard(x, z)); };
}
