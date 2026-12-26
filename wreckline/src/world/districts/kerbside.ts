/**
 * KERBSIDE: where the things that go up stand (propdefs-boom.ts). One rule for the whole island, so that every street has some and nobody has to place 150 of them by hand.
 * Runs over the finished map, after all districts have built and before the ground is baked (world.ts, next to bendSigns), and only looks at what is there: no dice of anybody else shift.
 * Called in world.ts, mapSteps, for the whole island, after the lots of the houses that fall are made (lots.ts): so nothing here stands in one.
 *
 * The rule: beside the road, 1.2 m outside its edge, front to the road | one every 90 to 140 m of road, sides in turn | 18 m away from every junction | 2 m away from everything else and from every wall
 *           never on the inside of a corner | nothing in a planned square, a track, a crash site or at a start | on the 15 busiest streets one group of three, 8 to 12 m apart, so that a chain is always possible.
 */
import type { DistrictId } from '../../core/types';
import { headingOf } from '../../core/math';
import { Rng } from '../../core/rng';
import type { ColliderDef, WorldBuilder } from '../builder';
import type { LaneGraph, RoadSegment } from '../lanes';
import { PROPS } from '../propdefs';
import '../propdefs-boom';
import { along, lengthOf } from '../roads';
import { put } from './furniture';

export const KERB = { out: 1.2, step: [90, 140], junction: 18, room: 2, bend: 330, groups: 15, apart: [8, 12], /** Metres to a wall, from the side of the thing. */ wall: 0.35 } as const;
type Kind = 'transformer' | 'gas_cage' | 'gas_main' | 'fireworks' | 'barrel';
/** How many of each, by district. Together about 150. */
export const SHARE: Record<DistrictId, Partial<Record<Kind, number>>> = {
  glasshouse: { transformer: 28, gas_cage: 14, gas_main: 6, fireworks: 1, barrel: 6 }, candy: { transformer: 18, gas_cage: 12, gas_main: 3, fireworks: 3, barrel: 4 },
  rustwater: { transformer: 10, gas_cage: 12, gas_main: 3, fireworks: 1, barrel: 6 }, redrock: { transformer: 4, gas_cage: 7, gas_main: 2, fireworks: 1, barrel: 8 },
};
export interface KerbPlace { type: Kind; x: number; y: number; z: number; heading: number; road: string; district: DistrictId; /** Metres along its road segment, and which side: 1 = right of the line. */ q: number; side: 1 | -1; segment: number; /** Number of its group, 0 = on its own. */ group: number }
const CELL = 24;

/** Works the places out. `keep` = round places where nothing may stand. Changes nothing. */
export function kerbPlaces(b: WorldBuilder, g: LaneGraph, o: { ways?: LaneGraph; keep?: readonly { x: number; z: number; r: number }[]; seed?: number } = {}): KerbPlace[] {
  const r = new Rng(o.seed ?? 4711), out: KerbPlace[] = [], left = JSON.parse(JSON.stringify(SHARE)) as typeof SHARE, O = { pos: { x: 0, y: 0, z: 0 }, dir: { x: 0, y: 0, z: 0 } };
  // things and walls by squares: every place is asked about often
  const things = new Map<number, { x: number; y: number; z: number; r: number }[]>(), walls = new Map<number, number[]>(), key = (i: number, j: number): number => (i + 512) * 1024 + j + 512;
  const enter = (p: { x: number; y: number; z: number }, type: string, scale = 1): void => { const h = PROPS[type]?.half, k = key(Math.floor(p.x / CELL), Math.floor(p.z / CELL)), l = things.get(k), t = { x: p.x, y: p.y, z: p.z, r: (h ? Math.max(h.x, h.z) : 0.5) * scale }; l ? l.push(t) : things.set(k, [t]); };
  for (const p of b.props) enter(p, p.type, p.scale); const box = b.colliderDefs.map(edges); box.forEach((e, n) => { for (let i = Math.floor(e[0] / CELL); i <= Math.floor(e[3] / CELL); i++) for (let j = Math.floor(e[2] / CELL); j <= Math.floor(e[5] / CELL); j++) { const k = key(i, j), l = walls.get(k); l ? l.push(n) : walls.set(k, [n]); } });
  const free = (x: number, y: number, z: number, rad: number): boolean => {
    if (!b.isClear(x, z, rad)) return false; for (const k of o.keep ?? []) if (Math.hypot(k.x - x, k.z - z) < k.r + rad) return false; for (const s of Object.values(b.spawns)) if (Math.hypot(s.pos.x - x, s.pos.z - z) < 12) return false;
    for (const j of g.junctions) if (j.arms.length > 2 && Math.hypot(j.pos.x - x, j.pos.z - z) < KERB.junction) return false;
    const I = Math.floor(x / CELL), J = Math.floor(z / CELL); for (let i = I - 1; i <= I + 1; i++) for (let j = J - 1; j <= J + 1; j++) for (const t of things.get(key(i, j)) ?? []) if (Math.abs(t.y - y) < 4 && Math.hypot(t.x - x, t.z - z) < rad + t.r + KERB.room) return false;
    const n = g.nearestLane({ x, y, z }, 12, undefined, true); if (n && n.dist < n.lane.width / 2 + rad + 0.3) return false; const w = o.ways?.lanes.length ? o.ways.nearestLane({ x, y, z }, 12) : null; if (w) { o.ways!.laneAt(w.lane, w.s, O); if (w.dist < w.lane.width / 2 + 2 + rad && Math.abs(O.pos.y - y) < 3) return false; }
    for (const n of walls.get(key(I, J)) ?? []) if (stands(b.colliderDefs[n], box[n], x, y, z, rad + KERB.wall)) return false; return true;
  };
  /** At q metres of this segment on this side, if the rule allows it. */
  const spot = (s: RoadSegment, L: number, q: number, side: 1 | -1, type: Kind): KerbPlace | null => {
    if (q < KERB.junction || q > L - KERB.junction) return null; const a = along(s.pts, Math.max(0, q - 15)), c = along(s.pts, Math.min(L, q + 15)), k = Math.atan2(a.d.x * c.d.z - a.d.z * c.d.x, a.d.x * c.d.x + a.d.z * c.d.z); /* + = it bends to the right */ if (30 / Math.max(1e-4, Math.abs(k)) < KERB.bend && Math.sign(k) === side) return null;
    const { p, d, b: lean } = along(s.pts, q), l = Math.hypot(d.x, d.z) || 1, dx = d.x / l, dz = d.z / l, h = PROPS[type].half, off = s.halfWidth + KERB.out + Math.max(0, h.z - 0.45), x = p.x - dz * off * side, z = p.z + dx * off * side, y = b.groundY(x, z); if (Math.abs(y - p.y - lean * s.halfWidth * side) > 0.35 || !free(x, y, z, h.z + 0.1)) return null;
    for (const e of [-1, 1]) if (h.x > 0.8 && !free(x + dx * h.x * e, b.groundY(x + dx * h.x * e, z + dz * h.x * e), z + dz * h.x * e, 0.3)) return null; return { type, x, y, z, heading: headingOf(dz * side, -dx * side), road: s.road, district: s.district, q, side, segment: s.index, group: 0 };
  };
  const take = (p: KerbPlace, group = 0): void => { p.group = group; out.push(p); enter(p, p.type); const S = left[p.district]; S[p.type] = (S[p.type] ?? 0) - 1; };
  const some = (d: DistrictId): Kind | null => { const S = Object.entries(left[d]).filter(([, n]) => (n ?? 0) > 0) as [Kind, number][]; let sum = 0; for (const [, n] of S) sum += n; let x = r.next() * sum; for (const [k, n] of S) if ((x -= n) <= 0) return k; return S[0]?.[0] ?? null; };
  // first the groups, on the street of every road with the most lanes and the most room
  const best = new Map<string, RoadSegment>(), busy = (s: RoadSegment): number => (s.lanesFwd + s.lanesBack) * 1000 + Math.min(400, lengthOf(s.pts)); for (const s of g.segments) { if (lengthOf(s.pts) < 80) continue; const q = best.get(s.road); if (!q || busy(s) > busy(q)) best.set(s.road, s); } let groups = 0;
  for (const top of [...best.values()].sort((p, q) => busy(q) - busy(p) || p.index - q.index)) {
    if (groups >= KERB.groups) break; const S = g.segments.filter((s) => s.road === top.road && lengthOf(s.pts) > 60).sort((p, q) => busy(q) - busy(p) || p.index - q.index); search: for (const s of S) { const L = lengthOf(s.pts); for (let q = KERB.junction + 2; q < L - KERB.junction - 24; q += 4) for (const side of [1, -1] as const) { const gap = r.range(KERB.apart[0] + 0.3, KERB.apart[1] - 0.3), T: Kind[] = ['barrel', 'gas_cage', 'transformer'], P = T.map((t, i) => spot(s, L, q + i * gap, side, t)); if (!P.every((p) => p)) continue; groups++; for (const p of P) take(p!, groups); break search; } }
  }
  for (const s of g.segments) {
    const L = lengthOf(s.pts); let side: 1 | -1 = r.chance(0.5) ? 1 : -1; for (let q = KERB.junction + r.range(0, KERB.step[0] * 0.5); q < L - KERB.junction; q += r.range(KERB.step[0], KERB.step[1])) {
      const type = some(s.district); if (!type) break; let p: KerbPlace | null = null; for (const dq of [0, 4, -4, 9, -9, 15, -15]) { for (const w of [side, -side as 1 | -1]) { p = spot(s, L, q + dq, w, type); if (p && out.some((o2) => o2.segment === s.index && Math.abs(o2.q - p!.q) < KERB.step[0] * 0.8)) p = null; if (p) break; } if (p) break; } if (!p) continue; take(p); side = -p.side as 1 | -1; q = p.q;
    }
  }
  return out;
}
/** Puts them there. */
export function kerbside(b: WorldBuilder, g: LaneGraph, o: Parameters<typeof kerbPlaces>[2] = {}): KerbPlace[] { const P = kerbPlaces(b, g, o); for (const p of P) put(b, p.type, p.x, p.z, p.heading, { y: p.y }); return P; }

/** The room a collider takes: least and greatest x, y, z. */
export function edges(c: ColliderDef): number[] {
  const o = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9], add = (x: number, y: number, z: number): void => { o[0] = Math.min(o[0], x); o[1] = Math.min(o[1], y); o[2] = Math.min(o[2], z); o[3] = Math.max(o[3], x); o[4] = Math.max(o[4], y); o[5] = Math.max(o[5], z); };
  if (c.t !== 'box') { for (let i = 0; i < c.pts.length; i += 3) add(c.pts[i], c.pts[i + 1], c.pts[i + 2]); return o; }
  const [x, y, z, w] = c.q; for (const i of [-1, 1]) for (const j of [-1, 1]) for (const k of [-1, 1]) { const X = c.hx * i, Y = c.hy * j, Z = c.hz * k, tx = 2 * (y * Z - z * Y), ty = 2 * (z * X - x * Z), tz = 2 * (x * Y - y * X); add(c.x + X + w * tx + y * tz - z * ty, c.y + Y + w * ty + z * tx - x * tz, c.z + Z + w * tz + x * ty - y * tx); } return o;
}
/** Does this stand in the way of something with this radius at the height of a car (or up to `high` metres)? Boxes and hulls by their room, a mesh by its upright triangles. */
export function stands(c: ColliderDef, e: number[], x: number, y: number, z: number, r: number, high = 2.2): boolean {
  if (x + r < e[0] || x - r > e[3] || z + r < e[2] || z - r > e[5] || e[4] < y + 0.3 || e[1] > y + high) return false; if (c.t === 'box') { const [qx, qy, qz, qw] = c.q, dx = x - c.x, dz = z - c.z, a = Math.atan2(2 * (qx * qz + qw * qy), 1 - 2 * (qx * qx + qy * qy)), X = Math.abs(dx * Math.cos(a) - dz * Math.sin(a)), Z = Math.abs(dx * Math.sin(a) + dz * Math.cos(a)); return X < c.hx + r && Z < c.hz + r; } if (c.t === 'hull') return true;
  const P = c.pts, near = (i: number, j: number): boolean => { const ax = P[i], az = P[i + 2], bx = P[j] - ax, bz = P[j + 2] - az, t = Math.max(0, Math.min(1, ((x - ax) * bx + (z - az) * bz) / (bx * bx + bz * bz || 1))); return Math.hypot(x - ax - bx * t, z - az - bz * t) < r; };
  for (let t = 0; t < c.idx.length; t += 3) { const i = c.idx[t] * 3, j = c.idx[t + 1] * 3, k = c.idx[t + 2] * 3, lo = Math.min(P[i + 1], P[j + 1], P[k + 1]), hi = Math.max(P[i + 1], P[j + 1], P[k + 1]); if (hi < y + 0.3 || lo > y + high) continue; if (near(i, j) || near(j, k) || near(k, i)) return true; } return false;
}
