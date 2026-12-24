/**
 * MEADOWS: open country is never empty for more than two seconds of driving. Runs over the finished map, looks for flat ground with nothing near it, and puts down
 * something to smash (bales, crates, a scarecrow and his cabbages, a wreck nobody came back for) or a round earth hump that can be jumped from every side.
 * Worn ruts lead from one spot to the next and out to the nearest road or track, so by day and by night there is a way to follow.
 * A pale pool of moonlight lies on every spot, so that it can be seen from the last one. No solid things: whoever is lost in the dark must not be punished for it.
 */
import type { V3 } from '../core/types';
import { Rng } from '../core/rng';
import { inPoly, withMat, type WorldBuilder } from './builder';
import type { LaneGraph } from './lanes';
import { beyond } from './districts/edge';
import { put } from './districts/furniture';
import { Look } from './districts/looks';
import { stripe } from './roads';
import { CELL, T0, type Terrain } from './terrain';

const STEP = 46, /** Further from every road and track than this nobody goes. */ REACH = 105, EARTH = withMat(Look.dirt, { col: 0x8a7456, col2: 0x62503c }), LIGHT = withMat(Look.dirt, { col: 0x9d8562, col2: 0x6e5b44 }), RUT = withMat(Look.dirt, { col: 0x85704f, col2: 0x62503a, variant: 'road' }), RUT_DRY = withMat(RUT, { col: 0x9a6846, col2: 0x70492f });
/** Places that need something even if the net of the search misses them. */
const FIRST: readonly (readonly [number, number])[] = [[-368, 696], [-352, 736], [-304, 748], [-312, 690]];
/** Which things lie about: dry country in the north and west, farm land everywhere else. */
const FARM = ['bales', 'crates', 'crop', 'bales', 'wreck', 'crates'] as const, DRY = ['crates', 'tyres', 'wreck', 'barrels', 'crates', 'tyres'] as const;

/** Finds out where somebody has laid something flat over the land (squares, yards, floors): nothing grows there (turf.ts). Kept in roadGap, where 33 to 254 all mean "no road near": 254 = covered. */
function paved(b: WorldBuilder, T: Terrain): void {
  const { H, roadGap: gap, side } = T, last = side - 1, at = (v: number): number => (v - T0) / CELL; for (const s of b.sinks.values()) {
    if (s.cx >= 100000) continue; const P = s.pos; for (const [I, n] of [[s.mass, s.nm], [s.det, s.nd]] as const) for (let q = 0; q < n; q += 3) {
      const p = I[q] * 3, o = I[q + 1] * 3, e = I[q + 2] * 3, x0 = P[p], z0 = P[p + 2], x1 = P[o] - x0, z1 = P[o + 2] - z0, x2 = P[e] - x0, z2 = P[e + 2] - z0, up = z1 * x2 - x1 * z2; if (up < 1) continue; // small, steep or upside down
      const i0 = Math.max(0, Math.ceil(at(x0 + Math.min(0, x1, x2)))), i1 = Math.min(last, Math.floor(at(x0 + Math.max(0, x1, x2)))), j0 = Math.max(0, Math.ceil(at(z0 + Math.min(0, z1, z2)))), j1 = Math.min(last, Math.floor(at(z0 + Math.max(0, z1, z2))));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const k = j * side + i; if (gap[k] <= 32) continue; const x = T0 + i * CELL - x0, z = T0 + j * CELL - z0, u = (z * x2 - x * z2) / up, v = (z1 * x - x1 * z) / up; if (u < 0 || v < 0 || u + v > 1) continue; const d = P[p + 1] + (P[o + 1] - P[p + 1]) * u + (P[e + 1] - P[p + 1]) * v - H[k]; if (d > -0.3 && d < 0.6) gap[k] = 254; }
    }
  }
}
export function meadows(b: WorldBuilder, g: LaneGraph, ways: LaneGraph): number {
  const T = b.terrain; if (!T) return 0; paved(b, T); const r = new Rng(4711), C = 24, near = new Map<number, [number, number, number][]>(), key = (x: number, z: number): number => Math.floor(x / C) * 4096 + Math.floor(z / C);
  const note = (x: number, z: number, rad: number): void => { const k = key(x, z), l = near.get(k); if (l) l.push([x, z, rad]); else near.set(k, [[x, z, rad]]); };
  for (const p of b.props) note(p.x, p.z, 0); for (const m of b.models) note(m.x, m.z, 5);
  for (const c of b.colliderDefs) { if (c.t === 'box') { note(c.x, c.z, Math.min(18, Math.hypot(c.hx, c.hz))); continue; } for (let i = 0; i < c.pts.length; i += 9) note(c.pts[i], c.pts[i + 2], 2); }
  const free = (x: number, z: number, room: number): boolean => { for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) for (const [px, pz, q] of near.get(key(x + i * C, z + j * C)) ?? []) if (Math.hypot(px - x, pz - z) < room + q) return false; return true; };
  let turn = 0; const E = { x: 0, y: 0, z: 0 }, spots: V3[] = [], net: (readonly [number, number])[] = [...FIRST]; for (let z = -900; z < 880; z += STEP) for (let x = -920; x < 1000; x += STEP) net.push([x + r.range(-10, 10), z + r.range(-10, 10)]);
  for (const [px, pz] of net) {
    const a = r.range(0, Math.PI * 2), y = T.groundY(px, pz); if (y < -0.5 || beyond(px, pz) || b.waters.some((w) => inPoly(w.p, px, pz)) || !T.solidAt(px, pz) || Math.abs(b.groundY(px, pz) - y) > 0.02 || !['grass', 'dirt', 'sand'].includes(T.surfaceAt(px, pz))) continue;
    let steep = 0; for (let k = 0; k < 8; k++) steep = Math.max(steep, Math.abs(T.groundY(px + Math.cos(k * 0.785) * 8, pz + Math.sin(k * 0.785) * 8) - y)); if (steep > 1.7 || T.normal(px, pz, E).y < 0.94) continue;
    E.x = px; E.y = y; E.z = pz; if (g.nearestLane(E, 22, undefined, true) || ways.nearestLane(E, 14) || !(g.nearestLane(E, REACH, undefined, true) ?? ways.nearestLane(E, REACH)) || !b.isClear(px, pz, 7) || !free(px, pz, 18)) continue;
    const dry = pz < -430 || px < -430, hump = turn % 3 === 1 && steep < 1.1, what = (dry ? DRY : FARM)[turn % 6]; turn++; spots.push({ x: px, y, z: pz });
    const at = (type: string, u: number, v: number, h: number, scale?: number): void => { const qx = px + Math.cos(a) * u - Math.sin(a) * v, qz = pz + Math.sin(a) * u + Math.cos(a) * v; put(b, type, qx, qz, h, { scale, y: b.groundY(qx, qz) }); note(qx, qz, 0); };
    b.lamps.push({ x: px, y: y + 7, z: pz, color: 0x9ab0ee, intensity: 0.7, radius: 24 });
    if (hump) { mound(b, px, pz, r.range(1.1, 1.5), 8.5); note(px, pz, 9); for (const k of [-1, 1]) at(dry ? 'cone' : 'haybale', k * 10.5, 0, a); continue; }
    if (what === 'bales') for (const [u, v] of [[-1.9, 0], [0, 0.3], [1.9, -0.1]]) at('haybale', u, v, a, r.range(0.95, 1.2)); else if (what === 'crates') for (const [u, v] of [[0, 0], [1.4, 0.2], [0.6, 1.3]]) at('crate', u, v, r.range(0, 3)); else if (what === 'crop') { at('scarecrow', 0, 0, r.range(0, 6)); for (const [u, v] of [[-2.4, 1.6], [2.4, 1.4], [0.2, 2.8]]) at('bush', u, v, 0, r.range(0.7, 1)); }
    else if (what === 'wreck') { at('wreck', 0, 0, r.range(0, 6)); at('crate', 3, 1, 1); } else if (what === 'tyres') for (const [u, v] of [[0, 0], [1.3, 0.3], [0.5, 1.2]]) at('tyre_stack', u, v, 0); else { at('barrel', 0, 0, 0); at('barrel', 0.9, 0.4, 1); at('pallet', -2, 0.6, 0.4); }
  }
  // ruts: to the nearest spot found before, and to the nearest track or road
  const O = { pos: { x: 0, y: 0, z: 0 }, dir: { x: 0, y: 0, z: 0 } }, ruts = (p: V3, q: V3, open: number): void => {
    const L = Math.hypot(q.x - p.x, q.z - p.z), m = Math.max(3, Math.ceil(L / 3)), bow = Math.min(5, L * 0.08) * (Math.round(p.x) % 2 ? 1 : -1), line: V3[] = []; if (L < 14) return;
    for (let i = 0; i <= m; i++) { const t = i / m, c = Math.sin(t * Math.PI) * bow, x = p.x + (q.x - p.x) * t - ((q.z - p.z) / L) * c, z = p.z + (q.z - p.z) * t + ((q.x - p.x) / L) * c, y = T.groundY(x, z); if (!T.solidAt(x, z) || y < -0.4 || Math.abs(b.groundY(x, z) - y) > 1.7) return; E.x = x; E.y = y; E.z = z; if (t < open && g.nearestLane(E, 11, undefined, true)) return; if (i && Math.abs(y - line[i - 1].y) > 1.5) return; line.push({ x, y: Math.max(y, b.groundY(x, z)) + 0.04, z }); }
    const m2 = p.z < -430 ? RUT_DRY : RUT; for (const o of [-0.85, 0.85]) stripe(b, line, o, 1.5, L - (open < 1 ? 5 : 1.5), 0.4, m2, 3);
  };
  spots.forEach((p, i) => {
    let best: V3 | null = null, d = 95; for (let k = 0; k < i; k++) { const l = Math.hypot(spots[k].x - p.x, spots[k].z - p.z); if (l < d) { d = l; best = spots[k]; } } if (best) ruts(p, best, 1);
    if (i % 2) return; const w = ways.nearestLane(p, 60) ?? g.nearestLane(p, 60, undefined, true); if (!w) return; (w.lane.road.startsWith('wild-') ? ways : g).laneAt(w.lane, w.s, O); if (Math.abs(O.pos.y - p.y) < 6) ruts(p, { ...O.pos }, 0.7);
  });
  return spots.length;
}
/** A round hump, soft at the foot. Low enough for every car, high enough to fly. */
function mound(b: WorldBuilder, x: number, z: number, h: number, R: number): void {
  const K = 12, rings: [number, number][] = [[1, 0], [0.72, 0.24], [0.42, 0.76], [0.2, 1]], V: V3[] = [], I: number[] = [], T = b.terrain!; b.chunkAt(x, z);
  for (const [q, u] of rings) for (let k = 0; k < K; k++) { const a = (k / K) * Math.PI * 2, px = x + Math.cos(a) * R * q, pz = z + Math.sin(a) * R * q; V.push({ x: px, y: T.groundY(px, pz) + (u ? h * u : -0.12), z: pz }); } const top = V.length; V.push({ x, y: T.groundY(x, z) + h * 1.03, z });
  for (let i = 0; i + 1 < rings.length; i++) for (let k = 0; k < K; k++) { const p = i * K + k, q = i * K + ((k + 1) % K); I.push(p, p + K, q, q, p + K, q + K); b.quad(V[q], V[p], V[p + K], V[q + K], i ? LIGHT : EARTH, k / 2, i / 2, (k + 1) / 2, (i + 1) / 2, i ? 1 : 0.8, 1); }
  for (let k = 0; k < K; k++) { const p = 3 * K + k, q = 3 * K + ((k + 1) % K); I.push(p, top, q); b.quad(V[q], V[p], V[top], V[top], LIGHT, 0, 0, 0.5, 0.5); }
  b.mesh(V, I, 'dirt'); const ring = Array.from({ length: K }, (_, k) => [V[k].x, V[k].z] as [number, number]);
  b.ground(ring, (px, pz) => { const d = Math.min(1, Math.hypot(px - x, pz - z) / R); let y = 1; for (let i = rings.length - 1; i > 0; i--) { const [q0, u0] = rings[i], [q1, u1] = rings[i - 1]; if (d >= q0) y = u0 + ((u1 - u0) * (d - q0)) / (q1 - q0); } return T.groundY(px, pz) + Math.max(0, y) * h; });
}
