/**
 * GUIDE SIGNS that are never wrong. A sign asks the road graph of the whole island for the shortest way to a district and gets its arrow from
 * the turn at the next real junction. Names that would send you back or on a long detour are replaced by ones that make sense here.
 *
 *   const s = guidePosts(b, x, y, z, travel, ['CANDY', 'GLASSHOUSE'])   travel = heading of the drivers who read it (0 = -z, + = left)
 *   => [{ town: 'CANDY', turn: 0.8 }, ...] from left to right; draw each one with guideBoard()
 *
 * Every sign is also written down in b.guides, and tests/signs.test.ts drives all of them.
 */
import type { V3 } from '../../core/types';
import { mat, withMat, type WorldBuilder } from '../builder';
import type { LaneGraph } from '../lanes';
import type { Kit } from './kit';
import { Look, Pics, Screen, Tube } from './looks';

export type Town = 'GLASSHOUSE' | 'RUSTWATER' | 'REDROCK' | 'CANDY' | 'HILL ROAD';
/** The heart of each place: the way there is the way to this spot. */
export const HEART: Record<Town, readonly [number, number]> = { GLASSHOUSE: [0, 0], RUSTWATER: [-700, -8], REDROCK: [30, -598], CANDY: [60, 660], 'HILL ROAD': [860, 60] };
export const isTown = (s: string): s is Town => s in HEART;
/** One guide sign as built. turn: 0 = straight on, + = left. */
export interface GuideSign { x: number; y: number; z: number; travel: number; town: Town; turn: number; /** Not on a normal road (a closed deck): points through the air. */ loose: boolean }

interface Exit { to: number; len: number; turn: number }
interface Net { len: Float64Array; exits: Exit[][]; cost: Map<Town, Float64Array> }
const nets = new WeakMap<LaneGraph, Net>();
const wrap = (a: number): number => { a = (a + Math.PI) % (Math.PI * 2); return (a < 0 ? a + Math.PI * 2 : a) - Math.PI; };
const heading = (a: V3, b: V3): number => Math.atan2(-(b.x - a.x), -(b.z - a.z));
/** One way of a road between two junctions = segment * 2 + (forward ? 1 : 0). Lane changes are free. */
export function wayNet(g: LaneGraph): Net {
  let n = nets.get(g); if (n) return n; const size = g.segments.length * 2, len = new Float64Array(size).fill(Infinity), exits: Exit[][] = Array.from({ length: size }, () => []), id = (l: { segment: number; forward: boolean }) => l.segment * 2 + (l.forward ? 1 : 0);
  for (const l of g.lanes) {
    if (l.kind !== 'road' || l.segment < 0) continue; const from = id(l); len[from] = Math.min(len[from], l.len); const P = l.pts, h0 = heading(P[P.length - 2], P[P.length - 1]);
    for (const t of l.next) { const T = g.lanes[t]; if (!T || (T.kind === 'turn' && T.turn === 'uturn')) continue; const out = T.kind === 'turn' ? g.lanes[T.next[0]] : T; if (!out || out.segment < 0) continue; const to = id(out); if (exits[from].some((e) => e.to === to)) continue; const Q = out.pts; let k = 1; while (k + 1 < Q.length && Math.hypot(Q[k].x - Q[0].x, Q[k].z - Q[0].z) < 18) k++; exits[from].push({ to, len: T.kind === 'turn' ? T.len : 0, turn: wrap(heading(Q[0], Q[k]) - h0) }); }
  }
  n = { len, exits, cost: new Map() }; nets.set(g, n); return n;
}
/** Metres from the start of every way to the heart of a town, Infinity = cannot get there. null = the town is not on this map. */
export function costTo(g: LaneGraph, town: Town): Float64Array | null {
  const n = wayNet(g), had = n.cost.get(town); if (had) return had; const [x, z] = HEART[town]; let goal = -1, d = 170; for (const s of g.segments) for (const p of s.pts) { const e = Math.hypot(p.x - x, p.z - z); if (e < d) { d = e; goal = s.index; } } if (goal < 0) return null;
  const cost = new Float64Array(n.len.length).fill(Infinity), back: Exit[][] = n.len.length ? Array.from({ length: n.len.length }, () => []) : []; n.exits.forEach((l, from) => l.forEach((e) => back[e.to].push({ to: from, len: e.len, turn: 0 }))); const open = [goal * 2, goal * 2 + 1].filter((k) => n.len[k] < Infinity); for (const k of open) cost[k] = n.len[k] / 2;
  while (open.length) { let b = 0; for (let i = 1; i < open.length; i++) if (cost[open[i]] < cost[open[b]]) b = i; const k = open.splice(b, 1)[0]; for (const e of back[k]) { const c = n.len[e.to] + e.len + cost[k]; if (c < cost[e.to] - 1e-6) { cost[e.to] = c; if (!open.includes(e.to)) open.push(e.to); } } }
  n.cost.set(town, cost); return cost;
}
export interface Way { town: Town; /** Metres to the heart. */ dist: number; /** The same if you could set off in any direction. */ best: number; turn: number; /** Metres to the junction where you turn. */ at: number }
/** The way from a point on a road, for somebody driving in direction `travel`. null = no road here, or no way. */
export function wayTo(g: LaneGraph, x: number, y: number, z: number, travel: number, town: Town): Way | null {
  const cost = costTo(g, town), near = g.nearestLane({ x, y, z }, 24, travel, true); if (!cost || !near) return null; const n = wayNet(g), l = near.lane; g.laneAt(l, near.s, { pos: P0, dir: D0 }); if (Math.abs(P0.y - y) > 3 || D0.x * -Math.sin(travel) + D0.z * -Math.cos(travel) < 0.3) return null;
  let cur = l.segment * 2 + (l.forward ? 1 : 0), left = l.len - near.s; const twin = cur ^ 1, go = (k: number): number => Math.min(...n.exits[k].map((e) => e.len + cost[e.to]), Infinity);
  const [hx, hz] = HEART[town], here = Math.hypot(hx - x, hz - z); if (here < 150 && cost[cur] < n.len[cur]) return { town, dist: here, best: here, turn: 0, at: 0 };
  const dist = left + go(cur), best = Math.min(dist, near.s + go(twin)); if (dist === Infinity) return null; let at = left, turn = 0;
  for (let guard = 0; guard < 12; guard++) { const E = n.exits[cur]; if (!E.length) break; let b = E[0]; for (const e of E) if (e.len + cost[e.to] < b.len + cost[b.to]) b = e; if (E.length > 1) { turn = b.turn; if (Math.abs(turn) < 0.45 && E.some((e) => e !== b && Math.abs(e.turn) < Math.abs(turn) + 0.12)) turn = Math.sign(turn || 1) * 0.6; break; } cur = b.to; at += b.len + n.len[cur]; }
  return { town, dist, best, turn: at > 450 ? 0 : turn, at };
}
const P0: V3 = { x: 0, y: 0, z: 0 }, D0: V3 = { x: 0, y: 0, z: 0 };
/** A name is fair if following the sign is hardly longer than turning round, and the arrow does not point away from the place on the map. */
const fair = (w: Way, x: number, z: number, travel: number): boolean => { const [hx, hz] = HEART[w.town]; return w.dist > 110 && w.dist < w.best * 1.12 + 50 && Math.abs(wrap(Math.atan2(-(hx - x), -(hz - z)) - travel - w.turn)) < 1.65; };

/** Which names a sign here may carry, with their arrows, left to right. */
export function guidePosts(b: WorldBuilder, x: number, y: number, z: number, travel: number, wanted: readonly string[]): { town: Town; turn: number }[] {
  const g = b.graph, want = wanted.filter(isTown), all = (Object.keys(HEART) as Town[]).filter((t) => t !== 'HILL ROAD'), out: { town: Town; turn: number }[] = []; if (!want.length) return out;
  const near = g?.nearestLane({ x, y, z }, 24, travel, true); let loose = !near; if (g && near) { g.laneAt(near.lane, near.s, { pos: P0, dir: D0 }); loose = Math.abs(P0.y - y) > 3; }
  if (!g || loose) for (const town of [...want, ...all]) { const [hx, hz] = HEART[town], a = wrap(Math.atan2(-(hx - x), -(hz - z)) - travel); if (Math.abs(a) < 0.9 && out.length < want.length && !out.some((o) => o.town === town)) out.push({ town, turn: Math.abs(a) < 0.4 ? 0 : Math.sign(a) * 0.8 }); }
  else {
    const ways = [...new Set([...want, ...all])].map((t) => wayTo(g, x, y, z, travel, t)).filter((w): w is Way => !!w && fair(w, x, z, travel)), rank = (w: Way): number => { const i = want.indexOf(w.town); return i >= 0 ? i : 10 + w.dist / w.best + w.dist / 5000; };
    ways.sort((p, q) => rank(p) - rank(q)); for (const w of ways.slice(0, want.length)) out.push({ town: w.town, turn: w.turn });
  }
  out.sort((p, q) => q.turn - p.turn); for (const o of out) b.guides.push({ x, y, z, travel, town: o.town, turn: o.turn, loose: loose || !g }); return out;
}

const PIC: Partial<Record<Town, readonly [number, number, number, number]>> = { GLASSHOUSE: Pics.guide.glasshouse, RUSTWATER: Pics.guide.rustwater, REDROCK: Pics.guide.redrock, CANDY: Pics.guide.candy }, BLUE = mat(0x123a5c, { gloss: 0.3 });
/**
 * One board with its arrow, in the current frame. xl / xr = left and right edge as the reader sees them, z = plane, out = +1 or -1: the side the
 * reader is on. The pictures come with a fixed arrow; that part is left out and drawn here.
 */
export function guideBoard(b: WorldBuilder, kit: Kit | null, town: Town, turn: number, xl: number, xr: number, y0: number, y1: number, z: number, out: 1 | -1): void {
  const W = xr - xl, H = y1 - y0, X = (u: number): number => xl + (W * u) / 256, Y = (v: number): number => y1 - (H * v) / 64, r = PIC[town];
  // four corners as [right, down] on a 256 x 64 board, counter-clockwise for the reader, starting lower left
  const plate = (p: readonly (readonly [number, number])[], lift: number, u: number, m = Screen.guide): void => { const q = p.map(([a, c]): V3 => ({ x: X(a), y: Y(c), z: z + out * lift })), U = r ? r[0] + ((r[2] - r[0]) * u) / 256 : 0, V = r ? (r[1] + r[3]) / 2 : 0; b.quad(q[0], q[1], q[2], q[3], m, U, V, U, V); };
  const rect = (a: number, c: number, d: number, e: number): [number, number][] => [[a, e], [d, e], [d, c], [a, c]], white = r ? Screen.guide : withMat(Tube.white, { glow: 0.45 }), WHITE = 2.5, GROUND = 199;
  if (r) { const u = (k: number): number => r[0] + ((r[2] - r[0]) * k) / 256; b.sign(X(0), z, X(205), z, y0, y1, Screen.guide, [u(0), r[1], u(205), r[3]]); b.sign(X(249), z, X(256), z, y0, y1, Screen.guide, [u(249), r[1], u(256), r[3]]); plate(rect(205, 0, 249, 64), 0, GROUND); plate(rect(205, 1.4, 249, 3.8), 0.03, WHITE); plate(rect(205, 60.2, 249, 62.6), 0.03, WHITE); }
  else { plate(rect(0, 0, 256, 64), 0, 0, BLUE); for (const e of [rect(2, 1.6, 254, 4), rect(2, 60, 254, 62.4), rect(2, 1.6, 4.4, 62.4), rect(251.6, 1.6, 254, 62.4)]) plate(e, 0.03, 0, white); kit?.letters(town, (X(6) + X(205)) / 2, (y0 + y1) / 2 - H * 0.19, z + out * 0.09, out > 0 ? Math.PI : 0, H * 0.4, white, { thick: 0.1 }); }
  const c = Math.cos(turn), s = Math.sin(turn), at = (x: number, y: number): [number, number] => [227 + (x * c + y * s) * 1.05, 32 + (-x * s + y * c) * 1.05];
  plate([at(-6, 20), at(6, 20), at(6, -3), at(-6, -3)], 0.05, WHITE, white); plate([at(-15.5, -2), at(15.5, -2), at(0, -21), at(0, -21)], 0.05, WHITE, white);
}

/** A row of boards on a sign bridge of width w, in the frame b.at(x, y, z, heading): it looks along -z, readers come from there. yc = height of the middle. */
export function guideRow(b: WorldBuilder, kit: Kit | null, x: number, y: number, z: number, heading: number, w: number, names: readonly string[], yc: number, widest = 8.4): void {
  const L = guidePosts(b, x, y, z, heading + Math.PI, names); L.forEach((s, i) => { const c = (0.5 - (i + 0.5) / L.length) * (w - 2), W = Math.min(widest, (w - 3) / L.length), h = W / 4.148; b.box(c, yc - h / 2 - 0.08, -0.3, W + 0.16, h + 0.16, 0.12, Look.boardBack, { bottom: true }); guideBoard(b, kit, s.town, s.turn, c + W / 2, c - W / 2, yc - h / 2, yc + h / 2, -0.38, -1); });
}
