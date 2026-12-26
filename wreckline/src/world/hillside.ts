/**
 * HILLSIDES: what meadows.ts does for flat country, for the slopes between the districts. Runs over the finished map and looks for bare slopes near a road or track with nothing in reach, and puts down
 * something a farmer would leave there: a fence along the slope, bales waiting to be rolled down, felled logs, a stack of tyres, a scarecrow, crates of the last harvest, or an earth bank to jump from on the way down.
 * Everything breaks: whoever is lost up there must not be punished for it. Dice of its own.
 */
import type { V3 } from '../core/types';
import { Rng } from '../core/rng';
import { headingOf } from '../core/math';
import { inPoly, withMat, type WorldBuilder } from './builder';
import type { LaneGraph } from './lanes';
import { backLot } from './districts/back-lots';
import { beyond } from './districts/edge';
import { put } from './districts/furniture';
import { Look } from './districts/looks';

const STEP = 38, REACH = 120, C = 20, EARTH = withMat(Look.dirt, { col: 0x8a7456, col2: 0x62503c }), WORN = withMat(Look.dirt, { col: 0x9d8562, col2: 0x6e5b44 });
const GREEN = ['fence', 'bales', 'bank', 'logs', 'fence', 'crates', 'bank', 'scarecrow'] as const, DRY = ['fence', 'tyres', 'bank', 'crates', 'wreck', 'bank', 'fence', 'pallets'] as const;

export function hillsides(b: WorldBuilder, g: LaneGraph, ways: LaneGraph): number {
  const T = b.terrain; if (!T) return 0; const r = new Rng(90210), near = new Map<number, [number, number, number][]>(), key = (x: number, z: number): number => Math.floor(x / C) * 4096 + Math.floor(z / C);
  const note = (x: number, z: number, rad: number): void => { const k = key(x, z), l = near.get(k); if (l) l.push([x, z, rad]); else near.set(k, [[x, z, rad]]); };
  for (const p of b.props) if (p.type !== 'bush') note(p.x, p.z, /^(pine|tree|palm)/.test(p.type) ? -7 : 0); for (const m of b.models) note(m.x, m.z, 5); // between two trees there is room for a fence, between two sets of things there is none
  for (const c of b.colliderDefs) { if (c.t === 'box') { note(c.x, c.z, Math.min(18, Math.hypot(c.hx, c.hz))); continue; } for (let i = 0; i < c.pts.length; i += 9) note(c.pts[i], c.pts[i + 2], 2); }
  const free = (x: number, z: number, room: number): boolean => { for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) for (const [px, pz, q] of near.get(key(x + i * C, z + j * C)) ?? []) if (Math.hypot(px - x, pz - z) < room + q) return false; return true; };
  const N = { x: 0, y: 0, z: 0 }, P = { x: 0, y: 0, z: 0 }; let turn = 0;
  for (let z = -900; z < 880; z += STEP) for (let x = -920; x < 1000; x += STEP) {
    const px = x + r.range(-11, 11), pz = z + r.range(-11, 11), y = T.groundY(px, pz), wide = r.next(); if (y < 0.5 || beyond(px, pz) || backLot(px, pz) || b.waters.some((w) => inPoly(w.p, px, pz)) || !T.solidAt(px, pz) || Math.abs(b.groundY(px, pz) - y) > 0.02 || !['grass', 'dirt', 'sand'].includes(T.surfaceAt(px, pz))) continue;
    T.normal(px, pz, N); if (N.y > 0.965 || N.y < 0.80) continue; let rough = 0; for (let k = 0; k < 8; k++) { const dx = Math.cos(k * 0.785) * 7, dz = Math.sin(k * 0.785) * 7; rough = Math.max(rough, Math.abs(T.groundY(px + dx, pz + dz) - y + (N.x * dx + N.z * dz) / N.y)); } if (rough > 1.3) continue; // an even slope, no edge of a cliff
    P.x = px; P.y = y; P.z = pz; if (g.nearestLane(P, 17, undefined, true) || ways.nearestLane(P, 13) || !(g.nearestLane(P, REACH, undefined, true) ?? ways.nearestLane(P, REACH)) || !b.isClear(px, pz, 7) || !free(px, pz, 13)) continue;
    const l = Math.hypot(N.x, N.z) || 1, dx = N.x / l, dz = N.z / l, h = headingOf(-dx, -dz), dry = pz < -430 || px < -430, what = (dry ? DRY : GREEN)[turn++ % 8]; // d = downhill, h = the front of things looks uphill
    /** u = along the slope, v = downhill. */ const at = (type: string, u: number, v: number, a = 0, scale?: number): void => { const qx = px - dz * u + dx * v, qz = pz + dx * u + dz * v; if (!T.solidAt(qx, qz)) return; put(b, type, qx, qz, h + a, { scale, y: b.groundY(qx, qz) - 0.06 }); note(qx, qz, 0); };
    if (what === 'bank') { bank(b, px, pz, dx, dz, 1.2 + wide * 0.5); note(px, pz, 9); if (!dry) for (const u of [-6.4, 6.4]) at('haybale', u, 1, Math.PI / 2); else for (const u of [-6, 6]) at('cone', u, 1.5); }
    else if (what === 'fence') for (let i = 0, n = 4 + Math.floor(wide * 3); i < n; i++) at('fence_wood', (i - (n - 1) / 2) * 2.5, Math.sin(i * 1.7) * 0.25, 0); // across the way down: one hears every post
    else if (what === 'bales') for (const [u, v] of [[-3.1, 0.2], [-1, -0.3], [1.1, 0.1], [3.2, -0.2], [0.2, 2.4]]) at('haybale', u, v, Math.PI / 2, r.range(0.95, 1.25)); else if (what === 'logs') { at('logpile', -1.7, 0); at('logpile', 1.7, 0.5); }
    else if (what === 'tyres') for (const [u, v] of [[-1.4, 0], [0, 0.2], [1.4, -0.1], [0.6, 1.4]]) at('tyre_stack', u, v); else if (what === 'crates') for (const [u, v] of [[-1.5, 0], [0, 0.1], [1.5, -0.1], [-0.7, 1.5], [0.8, 1.6]]) at('crate', u, v, r.range(-0.3, 0.3));
    else if (what === 'scarecrow') { at('scarecrow', 0, 0, Math.PI); for (const u of [-3, 3]) at('haybale', u, 1.2, 0.4); } else if (what === 'wreck') { at('wreck', 0, 0, 1.2); at('tyre_stack', 3, 1); } else { at('pallet', -1.2, 0); at('pallet', 1, 0.4, 0.3); at('barrel', 0, 2.4); }
  }
  // Groves: holm oaks and cypresses of three sizes standing together, bushes at their feet, on the green slopes that nobody has planted
  for (let z = -330; z < 800; z += 58) for (let x = -420; x < 1000; x += 58) {
    const cx = x + r.range(-19, 19), cz = z + r.range(-19, 19), many = r.int(3, 8), tall = r.next(), y = T.groundY(cx, cz); if (y < 4 || beyond(cx, cz) || backLot(cx, cz) || T.surfaceAt(cx, cz) !== 'grass' || T.normal(cx, cz, N).y > 0.988 || !free(cx, cz, 6)) continue; P.x = cx; P.y = y; P.z = cz; if (!g.nearestLane(P, 260, undefined, true)) continue;
    for (let i = 0; i < many; i++) { const a = i * 2.4 + tall * 6, d = i ? 2.6 + 2.3 * Math.sqrt(i) + r.range(-0.6, 0.9) : 0, px = cx + Math.cos(a) * d, pz = cz + Math.sin(a) * d * 0.8, size = (i < 2 ? 1.2 : i < 5 ? 0.9 : 0.62) * r.range(0.9, 1.15), ok = standing(px, pz); if (ok) { put(b, tall < 0.3 || (tall < 0.6 && i % 3 === 2) ? 'tree_cypress' : 'tree_oak', px, pz, a * 3, { scale: size, y: b.groundY(px, pz) - 0.35 }); note(px, pz, -7); }
      if (i % 2) { const e = a + 0.7, bx = px + Math.cos(e) * 2.6, bz = pz + Math.sin(e) * 2.6; if (standing(bx, bz)) put(b, 'bush', bx, bz, e, { scale: 0.7 + size * 0.4, y: b.groundY(bx, bz) - 0.12 }); } }
  }
  return turn;
  /** Room for a tree: open ground that is no cliff, off every road and track. */
  function standing(x: number, z: number): boolean { const y = T!.groundY(x, z); if (y < 1 || !T!.solidAt(x, z) || T!.normal(x, z, N).y < 0.84 || Math.abs(b.groundY(x, z) - y) > 0.02 || b.waters.some((w) => inPoly(w.p, x, z)) || !b.isClear(x, z, 4) || !free(x, z, 3)) return false; P.x = x; P.y = y; P.z = z; return !g.nearestLane(P, 15, undefined, true) && !ways.nearestLane(P, 9); }
}
/** An earth bank that carries the slope on level for a car's length and lets go: coming down one flies, coming up one bumps over a soft edge. d = downhill. */
function bank(b: WorldBuilder, x: number, z: number, dx: number, dz: number, h: number): void {
  const T = b.terrain!, prof: [number, number][] = [[-7, -0.1], [-4, 0.3], [0, 0.82], [2.6, 1], [3.4, 0.94], [5.6, -0.12]], cols: [number, number][] = [[-4.6, 0], [-3, 0.94], [0, 1], [3, 0.94], [4.6, 0]], V: V3[] = [], I: number[] = [], n = cols.length; b.chunkAt(x, z);
  for (const [v, k] of prof) for (const [u, q] of cols) { const X = x - dz * u + dx * v, Z = z + dx * u + dz * v; V.push({ x: X, y: T.groundY(X, Z) + (q && k > 0 ? h * k * q : -0.15), z: Z }); }
  for (let i = 0; i + 1 < prof.length; i++) for (let k = 0; k + 1 < n; k++) { const o = i * n + k, A = V[o], B = V[o + 1], D = V[o + n], E = V[o + n + 1]; b.quad(B, A, D, E, i === 2 || i === 3 ? WORN : EARTH, k / 1.5, i / 2, (k + 1) / 1.5, (i + 1) / 2); I.push(o, o + n, o + 1, o + 1, o + n, o + n + 1); }
  b.mesh(V, I, 'dirt'); const e = (v: number, u: number): [number, number] => [x - dz * u + dx * v, z + dx * u + dz * v];
  b.ground([e(-7, -4.6), e(-7, 4.6), e(5.6, 4.6), e(5.6, -4.6)], (px, pz) => { const u = -(px - x) * dz + (pz - z) * dx, v = (px - x) * dx + (pz - z) * dz, on = (p: [number, number][], t: number): number => { for (let i = 1; i < p.length; i++) if (t <= p[i][0]) return p[i - 1][1] + ((p[i][1] - p[i - 1][1]) * (t - p[i - 1][0])) / (p[i][0] - p[i - 1][0]); return p[p.length - 1][1]; }; return T.groundY(px, pz) + Math.max(0, on(prof, Math.max(-7, v))) * h * on(cols, Math.max(-4.6, u)); });
}
