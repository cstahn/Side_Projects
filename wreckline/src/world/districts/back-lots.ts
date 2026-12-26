/**
 * BACK LOTS: the open strip between downtown's outer streets and the ring road. Where it is level it is old tarmac with parking bays, cracks, mended patches and weeds (turf.ts);
 * where the land rises it is dry grass, because nobody lays tarmac over a hill. lotsLand() is called by glasshouse-ground.ts, lots() by meadows.ts, when every house and lamp of the island stands.
 */
import { Rng } from '../../core/rng';
import type { V3 } from '../../core/types';
import { inPoly, type WorldBuilder } from '../builder';
import type { LaneGraph } from '../lanes';
import { lengthOf, stripe, wear } from '../roads';
import type { Terrain } from '../terrain';
import { hangBoards } from './adverts';
import { put } from './furniture';
import { own } from './glasshouse-ground';
import { FLAT } from './glasshouse-plan';
import { Look } from './looks';
import { spot } from './ring-kit';

const BACK = { minX: -420, maxX: 470, minZ: -352, maxZ: 420 } as const;
/** The strip round the core within reach of our streets. */
export const backLot = (x: number, z: number): boolean => x > BACK.minX && x < BACK.maxX && z > BACK.minZ && z < BACK.maxZ && !inPoly(FLAT, x, z) && !!own().g.nearestLane({ x, y: 0, z }, 62, undefined, true);
/** Rises less than one in fourteen over nine metres in every direction. */
const level = (t: Terrain, x: number, z: number, d = 9, rise = 0.07): boolean => { const y = t.groundY(x, z); for (let k = 0; k < 8; k++) if (Math.abs(t.groundY(x + Math.cos(k * 0.785) * d, z + Math.sin(k * 0.785) * d) - y) > d * rise) return false; return true; };

export function lotsLand(t: Terrain): void {
  t.surf((x, z) => backLot(x, z) && level(t, x, z), 'asphalt', { rect: BACK, col: 0x454443, col2: 0x292826 });
  // the cutting of Buffer Street is lined with concrete (trough() in glasshouse-south.ts lays the lower rows): the land beside it wears the same, so that it cannot poke through in another colour
  const l = own().g.segments.filter((s) => s.road === 'gh_buffer').flatMap((s) => s.pts).filter((p) => p.x > 415 && p.z > 116 && p.z < 300);
  t.surf((x, z) => l.some((p) => Math.hypot(p.x - x, p.z - z) < 21), 'concrete', { rect: { minX: 400, maxX: 480, minZ: 100, maxZ: 316 }, col: 0x807d77, col2: 0x6b655d });
}
const backLotBox = (x: number, z: number): boolean => x > BACK.minX - 40 && x < BACK.maxX + 40 && z > BACK.minZ - 40 && z < BACK.maxZ + 40;
/** Where bays were painted: middle and heading. For tests and pictures. */
export const LOTS: { x: number; z: number; h: number }[] = [];
/** Two rows of worn bays, cracks, a mended patch, a wire fence along the far side. Everything lies on the land, and whatever stands there breaks. */
export function lots(b: WorldBuilder, map: LaneGraph): void {
  const T = b.terrain; LOTS.length = 0; if (!T) return; hangBoards(b, map); /* every district stands by now */ const houses: { x: number; z: number; hx: number; hz: number; c: number; s: number }[] = [];
  for (const c of b.colliderDefs) {
    if (c.t === 'box') { if (c.y + c.hy < 0.6 || Math.hypot(c.hx, c.hz) > 90 || !backLotBox(c.x, c.z)) continue; const a = 2 * Math.atan2(c.q[1], c.q[3]); houses.push({ x: c.x, z: c.z, hx: c.hx, hz: c.hz, c: Math.cos(a), s: Math.sin(a) }); }
    else if (c.t === 'hull') { let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let i = 0; i < c.pts.length; i += 3) { x0 = Math.min(x0, c.pts[i]); x1 = Math.max(x1, c.pts[i]); z0 = Math.min(z0, c.pts[i + 2]); z1 = Math.max(z1, c.pts[i + 2]); } if (backLotBox((x0 + x1) / 2, (z0 + z1) / 2)) houses.push({ x: (x0 + x1) / 2, z: (z0 + z1) / 2, hx: (x1 - x0) / 2, hz: (z1 - z0) / 2, c: 1, s: 0 }); }
  }
  const things = [...b.props.map((p) => [p.x, p.z, 1.3] as const), ...b.models.map((p) => [p.x, p.z, 4.5] as const)].filter(([x, z]) => backLotBox(x, z)), free = (x: number, z: number): boolean => things.every(([a, c, m]) => Math.abs(a - x) > m || Math.abs(c - z) > m);
  const built = (x: number, z: number): boolean => houses.some((h) => { const dx = x - h.x, dz = z - h.z; return Math.abs(dx * h.c - dz * h.s) < h.hx + 2 && Math.abs(dx * h.s + dz * h.c) < h.hz + 2; });
  const r = new Rng(8117), A = 15.6, D = 9.5, E = { x: 0, y: 0, z: 0 };
  for (const out of [9, 19, 29]) for (const s of own().g.segments) for (const side of [-1, 1] as const) { // beside the street, or in the yard behind the houses
    const L = lengthOf(s.pts); for (let q = 24; q < L - 24; q += 7) {
      const c = spot(s.pts, q, side * (s.halfWidth + out + D)), at = (u: number, v: number): V3 => { const x = c.x - Math.sin(c.h) * u + c.rx * v, z = c.z - Math.cos(c.h) * u + c.rz * v; return { x, y: T.groundY(x, z), z }; }; if (LOTS.some((l) => Math.hypot(l.x - c.x, l.z - c.z) < 52)) continue;
      let lo = 1e9, hi = -1e9, ok = true; for (let u = -A - 3; u <= A + 3 && ok; u += 3.1) for (let v = -D - 1.5; v <= D + 1.5; v += 3) { const p = at(u, v); lo = Math.min(lo, p.y); hi = Math.max(hi, p.y); if (!backLot(p.x, p.z) || T.surfaceAt(p.x, p.z) !== 'asphalt' || !T.solidAt(p.x, p.z) || Math.abs(b.groundY(p.x, p.z) - p.y) > 0.05 || !b.isClear(p.x, p.z, 1) || !free(p.x, p.z) || built(p.x, p.z)) { ok = false; break; } } if (!ok || hi - lo > 1.1) continue;
      E.x = c.x; E.y = c.y; E.z = c.z; if (map.nearestLane(E, D + 5)) continue; LOTS.push({ x: c.x, z: c.z, h: c.h });
      const line = (u0: number, v0: number, u1: number, v1: number): void => { const n = Math.max(1, Math.round(Math.hypot(u1 - u0, v1 - v0) / 2.6)), p = Array.from({ length: n + 1 }, (_, i) => { const e = at(u0 + ((u1 - u0) * i) / n, v0 + ((v1 - v0) * i) / n); return { ...e, y: e.y + 0.012 }; }); stripe(b, p, 0, 0, lengthOf(p), 0.12, Look.paintWhite, 2.7); };
      for (const row of [-1, 1]) { for (let u = -A; u <= A + 0.1; u += 2.6) if (r.next() > 0.12) line(u, row * D, u, row * (D - 4.9)); if (row * side > 0) line(-A, row * D, A, row * D); }
      wear(b, Array.from({ length: 12 }, (_, i) => { const e = at(-A + (2 * A * i) / 11, 0); return { ...e, y: e.y + 0.004 }; }), D - 0.5, { lanesFwd: 1, lanesBack: 1, laneWidth: 5, median: 0 }, Math.abs(Math.round(c.x * 7 + c.z)), { cracks: 1.6, patches: 1 });
      for (let u = -A; u < A - 2; u += 3.1) { if (r.next() < 0.22) continue; const p = at(u + 1.5, side * (D + 1.1)); put(b, 'fence_chain', p.x, p.z, c.h + Math.PI / 2, { y: p.y }); }
      for (const [t, u, v] of [['pallet', r.range(-A, A), side * (D - 1.2)], ['tyre_stack', r.range(-A, A), side * (D - 0.8)], ['cone', r.range(-6, 6), 0]] as const) { const p = at(u, v); put(b, t, p.x, p.z, r.range(0, 6), { y: p.y }); }
    }
  }
}
