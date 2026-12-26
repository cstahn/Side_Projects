/**
 * NAV: finding a way through the open city. Roads (either direction, racers do not care) plus the shortcuts somebody knows about.
 *
 *   const nav = navOf(world);                                   // built once per map
 *   const goal = nav.goal({ x, y, z }, 9);                      // where a checkpoint touches the network
 *   const way = nav.find(nav.snap(pos, heading)!, goal, taste); // quickest way for this driver's taste
 *   nav.trace(way, out)                                         // the middle of that way as CoursePoints for a Strip, corners rounded
 *   nav.field(goal), nav.distance(field, goal, pos)             // metres by road from anywhere, for places and gaps
 *
 * A shortcut comes from three places: `skyways()` of a district (raised or secret roads), CUTS below (downtown), or addCut() in tests.
 * Pure maths, nothing random: noise in a taste comes from its seed.
 */
import type { V3 } from '../core/types';
import { clamp, headingOf, wrapPi } from '../core/math';
import { offsetLine, type LaneGraph } from '../world/lanes';
import { join, type CoursePoint } from './course';

export type CutKind = 'alley' | 'jump' | 'yard' | 'gap';
export interface Cut { id: string; name: string; points: { x: number; z: number; y?: number }[]; half: number; /** 0 anybody would .. 1 only a fool. */ risk: number; kind: CutKind; oneWay?: boolean; /** Only open once this set piece has come down. */ needs?: string }
export interface Edge {
  id: number; a: number; b: number; /** The same road the other way, -1 = one way. */ back: number; pts: V3[]; cum: number[]; len: number; half: number;
  /** Heading at both ends. */ h0: number; h1: number; /** Total bend, radians. */ wind: number; cut: Cut | null; name: string; /** Seconds a good driver needs. */ time: number; seg: number; /** One half of a divided road: only starts where the junction ends, before that the barrier or the other corner is in the way. */ split: boolean;
  /** Where something solid stands in a shortcut: how far to the side the free part is, and half its width. Found by probe(). */ tight?: { s: number; side: number; half: number }[];
}
export interface Node { x: number; y: number; z: number; out: number[]; /** How far from here a road is cut back when somebody turns. */ trim: number }
export interface Spot { edge: number; s: number; /** metres off the middle, + = right */ side: number; dist: number }
export interface Goal { x: number; y: number; z: number; spots: Spot[]; /** Not on any road: the way there leaves the road at spots[0]. */ off: boolean }
/** What a driver likes. Costs are seconds. */
export interface Taste {
  /** Multiplies the time of a shortcut. Infinity = never. */ cut?: (c: Cut) => number;
  /** > 0: minds narrow roads. */ width?: number; /** Multiplies the time lost in turns. */ turn?: number; /** Extra seconds for a U-turn on the way, at a crossing or through the gap of a divided road. */ flip?: number;
  /** 0..1: how badly it misjudges roads, and which way (seed). */ noise?: number; seed?: number;
  /** Extra seconds for a road, e.g. traffic. */ extra?: (e: Edge) => number;
}
export interface Route { /** Directed roads, first one from `s0`, last one until `s1`. */ edges: number[]; s0: number; s1: number; time: number; len: number; /** Leave the road here at the end. */ tail: V3 | null }

const CELL = 32, MARGIN = 0.6, V = 45, UTURN = 4.5;
const lenOf = (p: readonly V3[]): number[] => { const c = [0]; for (let i = 1; i < p.length; i++) c.push(c[i - 1] + Math.hypot(p[i].x - p[i - 1].x, p[i].z - p[i - 1].z)); return c; };
const hd = (a: V3, b: V3) => headingOf(b.x - a.x, b.z - a.z);

/** Downtown's back ways, by road ids that must exist for them to make sense. Other districts hand theirs over through skyways(). */
export const CUTS: { when: string; cuts: Cut[] }[] = [{ when: 'meridian', cuts: [
  { id: 'plaza', name: 'Picture Palace Plaza', risk: 0.4, kind: 'yard', half: 6, points: [{ x: -7, z: -6 }, { x: -17, z: -17 }, { x: -32, z: -36 }, { x: -44, z: -56 }, { x: -56, z: -78 }, { x: -67, z: -97 }] },
  { id: 'laundry', name: 'Laundry Alley', risk: 0.45, kind: 'alley', half: 4.4, points: [{ x: -14, z: 54 }, { x: -40, z: 54 }, { x: -64, z: 56 }, { x: -80, z: 62.5 }, { x: -100, z: 64 }, { x: -130, z: 64 }] },
  { id: 'court', name: 'Garage Court', risk: 0.5, kind: 'alley', half: 4.6, points: [{ x: 14, z: 54 }, { x: 40, z: 54 }, { x: 70, z: 55 }, { x: 110, z: 54 }, { x: 138, z: 54 }] },
  { id: 'site', name: 'Building Site', risk: 0.6, kind: 'yard', half: 4.6, points: [{ x: 94, z: -14 }, { x: 94, z: -34 }, { x: 94, z: -58 }, { x: 94, z: -84 }, { x: 94, z: -101 }] },
] }];

export class Nav {
  readonly nodes: Node[] = []; readonly edges: Edge[] = []; readonly bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  /** Changes whenever a way opens or closes; plans made before are out of date. */ version = 0;
  private cells = new Map<number, number[]>(); private piece: { e: number; i: number }[] = []; private shut = new Set<number>(); private fired = new Set<string>(); private dead = new Set<number>(); private probed = false;

  constructor(graph: LaneGraph, cuts: readonly Cut[] = []) {
    const G = graph, J = G.junctions.map((j) => this.node(j.pos, Math.max(9, ...j.arms.map((a) => a.trim)))); this.bounds = G.bounds;
    // where do shortcuts leave the roads? Split those roads there.
    type Seg = (typeof G.segments)[number]; const splits = new Map<number, { s: number; node: number }[]>(), cums = G.segments.map((s) => lenOf(s.full));
    const attach = (p: V3, dir: V3 | null, far: number): number => {
      let best = -1, bs = 0, bd = far, bp: V3 = p; for (const S of G.segments) for (let i = 0; i + 1 < S.full.length; i++) {
        const a = S.full[i], b = S.full[i + 1], dx = b.x - a.x, dz = b.z - a.z, t = clamp(((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz || 1e-9), 0, 1), x = a.x + dx * t, z = a.z + dz * t, y = a.y + (b.y - a.y) * t, d = Math.hypot(x - p.x, z - p.z);
        if (Math.abs(y - p.y) > (dir ? 40 : 5) || (dir && (x - p.x) * dir.x + (z - p.z) * dir.z < 0.8 * d)) continue; if (d < bd) { bd = d; best = S.index; bs = cums[S.index][i] + Math.hypot(dx, dz) * t; bp = { x, y, z }; }
      }
      if (best < 0) return -1; const S: Seg = G.segments[best], L = cums[best][S.full.length - 1], near = 16; if (bs < near && S.fromJunction >= 0) return J[S.fromJunction]; if (bs > L - near && S.toJunction >= 0) return J[S.toJunction];
      const list = splits.get(best) ?? []; splits.set(best, list); for (const q of list) if (Math.abs(q.s - bs) < 14) return q.node; const node = this.node(bp, 13); list.push({ s: bs, node }); return node;
    };
    const joined = cuts.map((c) => {
      const P = c.points.map((p) => ({ x: p.x, y: p.y ?? 0, z: p.z })), n = P.length, a = P[n - 2], b = P[n - 1], l = Math.hypot(b.x - a.x, b.z - a.z) || 1;
      return { c, P, from: attach(P[0], null, 30), to: c.kind === 'jump' ? attach(b, { x: (b.x - a.x) / l, y: 0, z: (b.z - a.z) / l }, 80) : attach(b, null, 30) };
    });
    for (const S of G.segments) {
      const full = S.full, c = cums[S.index], L = c[c.length - 1], cut = (splits.get(S.index) ?? []).sort((p, q) => p.s - q.s); let s = 0, node = S.fromJunction >= 0 ? J[S.fromJunction] : this.node(full[0], 10);
      const last = S.toJunction >= 0 ? J[S.toJunction] : this.node(full[full.length - 1], 10), both = S.lanesBack > 0 || S.lanesFwd === 0; for (const q of [...cut, { s: L, node: last }]) { this.road(slice(full, c, s, q.s), node, q.node, S.halfWidth - Math.max(0, (S.shoulder ?? 2) - 1), S.median, both, S.name, S.index); s = q.s; node = q.node; }
    }
    for (const { c, P, from, to } of joined) { if (from < 0 || to < 0 || from === to) continue; const A = this.nodes[from], B = this.nodes[to]; this.link([{ x: A.x, y: A.y, z: A.z }, ...P, { x: B.x, y: B.y, z: B.z }], from, to, c.half, !c.oneWay, c, c.name, -1); }
    for (const e of this.edges) if (e.back < 0 || e.id < e.back) for (let i = 0; i + 1 < e.pts.length; i++) { const k = this.piece.push({ e: e.id, i }) - 1, a = e.pts[i], b = e.pts[i + 1]; for (let x = Math.floor(Math.min(a.x, b.x) / CELL); x <= Math.floor(Math.max(a.x, b.x) / CELL); x++) for (let z = Math.floor(Math.min(a.z, b.z) / CELL); z <= Math.floor(Math.max(a.z, b.z) / CELL); z++) { const q = this.key(x, z), l = this.cells.get(q); if (l) l.push(k); else this.cells.set(q, [k]); } }
    this.refresh();
  }
  private key(x: number, z: number): number { return (x + 2048) * 4096 + z + 2048; }
  private node(p: V3, trim: number): number { return this.nodes.push({ x: p.x, y: p.y, z: p.z, out: [], trim }) - 1; }
  /** `half` leaves out most of the hard shoulder: that is where barrels, crates and stalls stand.
   *  A road with a real gap in the middle (barrier, planted strip) is two ways next to each other. */
  private road(pts: V3[], a: number, b: number, half: number, median: number, both: boolean, name: string, seg: number): void {
    if (median < 1.2 || !both) { this.link(pts, a, b, half, both, null, name, seg); return; }
    const w = (half - median / 2) / 2, off = median / 2 + w; this.link(offsetLine(pts, off), a, b, w, false, null, name, seg, true); this.link(offsetLine([...pts].reverse(), off), b, a, w, false, null, name, seg, true);
  }
  private link(pts: V3[], a: number, b: number, half: number, both: boolean, cut: Cut | null, name: string, seg: number, split = false): void {
    if (pts.length < 2) return; const one = (p: V3[], from: number, to: number): Edge => {
      const cum = lenOf(p), len = cum[cum.length - 1], n = p.length; let wind = 0; for (let i = 1; i + 1 < n; i++) wind += Math.abs(wrapPi(hd(p[i], p[i + 1]) - hd(p[i - 1], p[i])));
      const e: Edge = { id: this.edges.length, a: from, b: to, back: -1, pts: p, cum, len, half, h0: hd(p[0], p[1]), h1: hd(p[n - 2], p[n - 1]), wind, cut, name, seg, split, time: len / (V * clamp(0.62 + (half - 4) * 0.07, 0.6, 1.08)) + wind * 0.35 }; this.edges.push(e); this.nodes[from].out.push(e.id); return e;
    };
    const f = one(pts, a, b); if (both) { const r = one([...pts].reverse(), b, a); f.back = r.id; r.back = f.id; }
  }

  // ------------------------------------------------------------------ ways that open and close
  private refresh(): void { for (const e of this.edges) if (e.cut?.needs) { if (this.fired.has(e.cut.needs)) this.shut.delete(e.id); else this.shut.add(e.id); } this.version++; }
  open(e: number): boolean { return !this.shut.has(e); }
  /** A set piece came down: shortcuts that waited for it are open now. */
  fire(id: string): void { this.fired.add(id); this.refresh(); }
  /** Something lies across these roads. */
  close(ids: readonly number[]): void { if (!ids.length) return; for (const id of ids) { this.shut.add(id); const b = this.edges[id].back; if (b >= 0) this.shut.add(b); } this.refresh(); }
  /** Takes a close() back: there was no other way round. */
  reopen(ids: readonly number[]): void { if (!ids.length) return; for (const id of ids) { this.shut.delete(id); const b = this.edges[id].back; if (b >= 0) this.shut.delete(b); } this.refresh(); }
  /** Once per map, as soon as there is something to feel for: does anything solid stand in the shortcuts? `blocked` looks along a short piece at bumper height.
   *  Drivers then use the free side; a way without room for a car is closed for good. About 3000 rays. */
  probe(blocked: (a: V3, b: V3) => boolean): void {
    if (this.probed) return; this.probed = true; const p: V3 = { x: 0, y: 0, z: 0 }, q: V3 = { x: 0, y: 0, z: 0 }, A: V3 = { x: 0, y: 0, z: 0 }, B: V3 = { x: 0, y: 0, z: 0 };
    for (const e of this.edges) {
      if (!e.cut || (e.back >= 0 && e.id > e.back)) continue; const list: NonNullable<Edge['tight']> = [], n = this.nodes; let dead = false;
      const at = (s: number, o: number): boolean => { this.pointAt(e, s, p); this.pointAt(e, s + 4, q); const l = Math.hypot(q.x - p.x, q.z - p.z) || 1, rx = -(q.z - p.z) / l, rz = (q.x - p.x) / l; A.x = p.x + rx * o; A.y = p.y + 0.8; A.z = p.z + rz * o; B.x = q.x + rx * o; B.y = q.y + 0.8; B.z = q.z + rz * o; return blocked(A, B); };
      const end = e.cut.kind === 'jump' ? e.cum[e.pts.length - 2] : e.len - n[e.b].trim; // after the lip of a jump there is only air
      for (let s = n[e.a].trim; s + 4 < end; s += 4) {
        if (!at(s, 0) && !at(s, -1.4) && !at(s, 1.4)) continue; let a = 0, best = 0, mid = 0, run = false; const h = Math.max(2, e.half - 0.6);
        for (let o = -h; o <= h + 0.5; o += 0.5) { const free = o <= h && !at(s, o); if (free && !run) { run = true; a = o; } else if (!free && run) { run = false; if (o - 0.5 - a > best + (Math.abs(a + o) < Math.abs(mid) * 2 ? 0 : 0.5)) { best = o - 0.5 - a; mid = (a + o - 0.5) / 2; } } }
        if (best < 2.4) { dead = true; break; } list.push({ s, side: mid, half: best / 2 + 0.4 }, { s: s + 4, side: mid, half: best / 2 + 0.4 });
      }
      const b = e.back >= 0 ? this.edges[e.back] : null; if (dead) { this.dead.add(e.id); this.shut.add(e.id); if (b) { this.dead.add(b.id); this.shut.add(b.id); } } else if (list.length) { e.tight = list; if (b) b.tight = list.map((t) => ({ s: e.len - t.s, side: -t.side, half: t.half })).reverse(); }
    }
    this.refresh();
  }
  /** Where a road passes p, and at what distance. */
  touch(e: Edge, p: V3): { s: number; d: number } { return nearestOn(e, p); }
  restore(): void { if (!this.fired.size && this.shut.size === this.dead.size) return; this.fired.clear(); this.shut.clear(); for (const e of this.dead) this.shut.add(e); this.refresh(); }

  // ------------------------------------------------------------------ where is this?
  /** Nearest road (or shortcut) within `max` metres. With a heading, the direction of travel that fits it. */
  snap(p: V3, heading?: number, max = 60, roadsOnly = false): Spot | null {
    const cx = Math.floor(p.x / CELL), cz = Math.floor(p.z / CELL), rings = Math.ceil(max / CELL); let bd = max * max, be = -1, bs = 0, bl = 0;
    for (let r = 0; r <= rings; r++) {
      if (r > 1 && ((r - 1) * CELL) ** 2 > bd) break;
      for (let x = cx - r; x <= cx + r; x++) for (let z = cz - r; z <= cz + r; z++) {
        if (Math.max(Math.abs(x - cx), Math.abs(z - cz)) !== r) continue; const l = this.cells.get(this.key(x, z)); if (!l) continue;
        for (let k = 0; k < l.length; k++) {
          const q = this.piece[l[k]], e = this.edges[q.e]; if ((roadsOnly && e.cut) || this.shut.has(q.e)) continue; const a = e.pts[q.i], b = e.pts[q.i + 1], dx = b.x - a.x, dz = b.z - a.z, l2 = dx * dx + dz * dz || 1e-9, t = clamp(((p.x - a.x) * dx + (p.z - a.z) * dz) / l2, 0, 1), ex = p.x - a.x - dx * t, ez = p.z - a.z - dz * t, ey = p.y - a.y - (b.y - a.y) * t;
          let d = ex * ex + ez * ez + (Math.abs(ey) > 3 ? ey * ey * 4 : 0); if (e.back < 0 && heading !== undefined && Math.abs(wrapPi(headingOf(dx, dz) - heading)) > 1.8) d += 36; // the other half of a divided road
          if (d < bd) { bd = d; be = q.e; const len = Math.sqrt(l2); bs = e.cum[q.i] + len * t; bl = (ex * -dz + ez * dx) / len; }
        }
      }
    }
    if (be < 0) return null; let e = this.edges[be]; const out: Spot = { edge: be, s: bs, side: bl, dist: Math.sqrt(bd) };
    if (heading !== undefined && e.back >= 0 && Math.abs(wrapPi(this.headingAt(e, bs) - heading)) > Math.PI / 2) { e = this.edges[e.back]; out.edge = e.id; out.s = e.len - bs; out.side = -bl; } return out;
  }
  /** Every open road near a place, each direction by itself. For putting a car back: which of them leads where it wants to go? */
  around(p: V3, reach: number, /** Tracks and alleys too. */ cuts = false, /** Metres of height more for every metre away: a bridge overhead is another road, the one at the foot of the hill eighty metres off is not. */ slope = 0): Spot[] { const out: Spot[] = []; for (const e of this.edges) { if ((e.cut && !cuts) || this.shut.has(e.id)) continue; const n = nearestOn(e, p); if (n.d <= reach && Math.abs(n.y - p.y) < 9 + n.d * slope) out.push({ edge: e.id, s: n.s, side: 0, dist: n.d }); } return out; }
  headingAt(e: Edge, s: number): number { let i = 0; while (i < e.pts.length - 2 && e.cum[i + 1] <= s) i++; return hd(e.pts[i], e.pts[i + 1]); }
  pointAt(e: Edge, s: number, out: V3): V3 { let i = 0; while (i < e.pts.length - 2 && e.cum[i + 1] <= s) i++; const a = e.pts[i], b = e.pts[i + 1], t = clamp((s - e.cum[i]) / (e.cum[i + 1] - e.cum[i] || 1), 0, 1); out.x = a.x + (b.x - a.x) * t; out.y = a.y + (b.y - a.y) * t; out.z = a.z + (b.z - a.z) * t; return out; }
  /** Every road that passes within `reach` of a checkpoint, in every direction it can be driven. */
  goal(p: { x: number; y?: number; z: number }, reach = 9): Goal {
    const q: V3 = { x: p.x, y: p.y ?? 0, z: p.z }, spots: Spot[] = []; for (const e of this.edges) { const n = nearestOn(e, q); if (n.d <= reach && (p.y === undefined || Math.abs(n.y - q.y) < 5)) { if (p.y === undefined) q.y = n.y; spots.push({ edge: e.id, s: n.s, side: 0, dist: n.d }); } }
    if (spots.length) { spots.sort((a, b) => a.dist - b.dist); return { ...q, spots, off: false }; }
    // beside the road: the nearest one, looked at from above when nobody said how high the place is
    let b: Edge | null = null, bn = { s: 0, d: 400, y: 0 }; for (const e of this.edges) { const n = nearestOn(e, q); if (n.d + (p.y === undefined ? 0 : Math.abs(n.y - q.y) * 3) < bn.d) { bn = n; b = e; } } if (!b) return { ...q, spots, off: true }; if (p.y === undefined) q.y = bn.y; spots.push({ edge: b.id, s: bn.s, side: 0, dist: bn.d }); if (b.back >= 0) spots.push({ edge: b.back, s: b.len - bn.s, side: 0, dist: bn.d }); return { ...q, spots, off: true };
  }

  // ------------------------------------------------------------------ the quickest way
  private cost = new Float64Array(0); private came = new Int32Array(0); private done = new Uint8Array(0); private heap: number[] = [];
  private price(e: Edge, T: Taste): number {
    let t = e.time; if (e.cut) t *= T.cut ? T.cut(e.cut) : e.cut.risk > 0.55 ? Infinity : 1; if (T.width) t *= 1 + T.width * clamp((10 - e.half) / 6, 0, 1); if (T.noise) { const h = Math.sin((Math.min(e.id, e.back < 0 ? e.id : e.back) + 1) * 12.9898 + (T.seed ?? 0) * 78.233) * 43758.5453; t *= 1 + T.noise * ((h - Math.floor(h)) * 2 - 0.6); } if (T.extra) t += T.extra(e); return t;
  }
  /** Seconds lost going from one road into the next. */
  turn(e: Edge, f: Edge): number { const a = Math.abs(wrapPi(f.h0 - e.h1)); return a < 0.3 ? 0 : a > 2.6 ? UTURN : 0.35 + a * 0.95; }
  /** Null when there is no way at all. `speed` makes turning round on the spot dearer; Infinity forbids it. */
  find(from: Spot, to: Goal, T: Taste = {}, speed = 0): Route | null {
    const E = this.edges, n = E.length; if (!to.spots.length) return null; if (this.cost.length !== n) { this.cost = new Float64Array(n); this.came = new Int32Array(n); this.done = new Uint8Array(n); }
    const cost = this.cost.fill(Infinity), came = this.came.fill(-1), done = this.done.fill(0), H = this.heap; H.length = 0; const turnK = T.turn ?? 1; // cost[e] = seconds until the END of road e
    const push = (e: number) => { let i = H.push(e) - 1; while (i > 0) { const p = (i - 1) >> 1; if (cost[H[p]] <= cost[H[i]]) break; const t = H[p]; H[p] = H[i]; H[i] = t; i = p; } };
    const pop = (): number => { const u = H[0], l = H.pop()!; if (H.length) { H[0] = l; let i = 0; for (;;) { let c = 2 * i + 1; if (c >= H.length) break; if (c + 1 < H.length && cost[H[c + 1]] < cost[H[c]]) c++; if (cost[H[i]] <= cost[H[c]]) break; const t = H[c]; H[c] = H[i]; H[i] = t; i = c; } } return u; };
    let best = Infinity, bestE = -1, bestS = 0, last = -1; const A = E[from.edge], starts: [Edge, number, number][] = [[A, from.s, 0]]; if (A.back >= 0 && speed < 1e6) starts.push([E[A.back], A.len - from.s, 3 + speed / 9]);
    for (const [e, s, t] of starts) { cost[e.id] = t + e.time * (1 - s / (e.len || 1)); push(e.id); for (const q of to.spots) if (q.edge === e.id && q.s >= s - 0.5) { const c = t + (e.time * (q.s - s)) / (e.len || 1) + q.dist * 0.03; if (c < best) { best = c; bestE = e.id; bestS = q.s; } } }
    while (H.length) {
      const u = pop(); if (done[u]) continue; done[u] = 1; if (cost[u] >= best) break; const e = E[u], out = this.nodes[e.b].out;
      for (const v of out) {
        if (this.shut.has(v) || (v === e.back && out.length > 1)) continue; const f = E[v], p = this.price(f, T); if (!Number.isFinite(p)) continue; const w = this.turn(e, f), t = cost[u] + w * turnK + (w === UTURN ? T.flip ?? 0 : 0);
        for (const q of to.spots) if (q.edge === v) { const c = t + (p * q.s) / (f.len || 1) + q.dist * 0.03; if (c < best) { best = c; bestE = v; bestS = q.s; last = u; } }
        if (!done[v] && t + p < cost[v]) { cost[v] = t + p; came[v] = u; push(v); }
      }
    }
    if (bestE < 0) return null; const edges = [bestE]; for (let v = last; v >= 0; v = came[v]) { edges.push(v); if (edges.length > n + 1) return null; } edges.reverse();
    const first = starts.find((q) => q[0].id === edges[0]), s0 = first ? first[1] : 0; let len = -s0; for (let i = 0; i < edges.length - 1; i++) len += E[edges[i]].len; len += bestS;
    return { edges, s0, s1: bestS, time: best, len, tail: to.off ? { x: to.x, y: to.y, z: to.z } : null };
  }
  /** Straight on for a while after the end of a route: nobody stops dead at the flag. */
  onward(e: number, s: number, metres: number): Route { const E = this.edges, edges = [e]; let len = E[e].len - s; while (len < metres && edges.length < 12) { const c = E[edges[edges.length - 1]]; let b = -1, ba = 9; for (const v of this.nodes[c.b].out) { const f = E[v]; if (v === c.back || this.shut.has(v) || (f.cut && f.cut.risk > 0.3)) continue; const a = Math.abs(wrapPi(f.h0 - c.h1)); if (a < ba) { ba = a; b = v; } } if (b < 0) break; edges.push(b); len += E[b].len; } const L = E[edges[edges.length - 1]]; return { edges, s0: s, s1: Math.max(edges.length === 1 ? s : 0, L.len - Math.max(0, len - metres)), time: 0, len: Math.min(len, metres), tail: null }; }

  // ------------------------------------------------------------------ from roads to a drivable strip
  /** Appends the middle of a route to `out`, with the corners rounded inside the junctions. Shortcuts on the way are noted in `cuts` (indexes into out). */
  trace(r: Route, out: CoursePoint[], cuts?: { cut: Cut; i0: number; i1: number }[]): CoursePoint[] {
    const E = this.edges, m = r.edges.length; let from = r.s0;
    for (let i = 0; i < m; i++) {
      const e = E[r.edges[i]], next = i + 1 < m ? E[r.edges[i + 1]] : null, end = i === m - 1 ? r.s1 : e.len, h = Math.max(1.6, e.half - (e.cut ? 0.3 : MARGIN));
      let cutBack = 0, ahead = 0; if (next) { const N = this.nodes[e.b], a = Math.abs(wrapPi(next.h0 - e.h1)), t = e.split || next.split ? N.trim * 1.05 : a < 0.12 ? 3 : N.trim * clamp(0.45 + a * 0.4, 0.5, 1.05); cutBack = Math.min(t, (e.len - from) * 0.45); ahead = Math.min(t, (i + 1 === m - 1 ? Math.max(r.s1, 6) : next.len) * 0.45); }
      const to = Math.max(from, end - cutBack), p: V3 = { x: 0, y: 0, z: 0 }; this.pointAt(e, from, p); const i0 = out.length; add(out, p, h); if (e.tight) this.squeeze(e, from, to, h, out); else for (let k = 0; k < e.pts.length; k++) if (e.cum[k] > from + 1 && e.cum[k] < to - 1) add(out, e.pts[k], h); if (to > from + 0.5) { this.pointAt(e, to, p); add(out, p, h); } if (e.cut && cuts) cuts.push({ cut: e.cut, i0, i1: out.length - 1 });
      if (next) { const q: V3 = { x: 0, y: 0, z: 0 }, ha = this.headingAt(e, to), hb = this.headingAt(next, ahead); this.pointAt(next, ahead, q); const h2 = Math.max(1.6, next.half - (next.cut ? 0.3 : MARGIN)); const n0 = out.length; join(out, { ...p }, -Math.sin(ha), -Math.cos(ha), q, -Math.sin(hb), -Math.cos(hb), h, h2); if (e.split || next.split) for (let k = n0; k < out.length; k++) out[k].half *= 0.72; /* rails stand close to the corners there */ from = ahead; }
    }
    if (r.tail) add(out, r.tail, 6); return out;
  }

  /** The same for a shortcut with something standing in it: lead in over 16 m, past it on the free side, and back. */
  private squeeze(e: Edge, from: number, to: number, h: number, out: CoursePoint[]): void {
    const T = e.tight!, S: number[] = []; for (let k = 0; k < e.pts.length; k++) S.push(e.cum[k]); for (const t of T) S.push(t.s, t.s - 16, t.s + 16); S.sort((a, b) => a - b); const p: V3 = { x: 0, y: 0, z: 0 }; let last = from;
    for (const s of S) { if (s < last + 2 || s < from + 1 || s > to - 1) continue; last = s; let w = 0, side = 0, half = h; for (const t of T) { const k = clamp(1 - Math.abs(t.s - s) / 16, 0, 1); if (k > w) { w = k; side = t.side * k; half = h + (Math.min(h, t.half) - h) * k; } } this.pointAt(e, s, p); const a = this.headingAt(e, s); add(out, { x: p.x + Math.cos(a) * side, y: p.y, z: p.z - Math.sin(a) * side }, Math.max(1.6, half)); }
  }

  // ------------------------------------------------------------------ distances for places and gaps
  /** Metres by road from every node to a goal, whichever way the roads run. */
  field(g: Goal): Float32Array {
    const F = new Float32Array(this.nodes.length).fill(1e9), E = this.edges, open: number[] = []; const put = (n: number, d: number) => { if (d < F[n]) { F[n] = d; open.push(n); } };
    const into: number[][] = this.nodes.map(() => []); for (const e of E) into[e.b].push(e.id); for (const q of g.spots) put(E[q.edge].a, q.s + q.dist);
    while (open.length) { let b = 0; for (let i = 1; i < open.length; i++) if (F[open[i]] < F[open[b]]) b = i; const u = open[b]; open[b] = open[open.length - 1]; open.pop(); for (const id of into[u]) { const e = E[id]; if (e.cut && (e.cut.risk > 0.55 || e.cut.needs)) continue; put(e.a, F[u] + e.len); } }
    return F;
  }
  /** Metres from a place to the goal of that field. Never less than the straight line. `at` = where that place is on the roads, when known. */
  distance(F: Float32Array, g: Goal, p: V3, at?: Spot): number {
    const air = Math.hypot(p.x - g.x, p.z - g.z); if (air < 40) return air; const s = at ?? this.snap(p, undefined, 90); if (!s) return air * 1.3; const e = this.edges[s.edge]; let d = Math.min(F[e.b] + e.len - s.s, e.back >= 0 || e.split ? F[e.a] + s.s : Infinity); // the other half of a divided road is only a few metres away: no jump of a whole block for touching it
    for (const q of g.spots) if (q.edge === s.edge && (q.s >= s.s || e.split)) d = Math.min(d, Math.abs(q.s - s.s)); else if (q.edge === e.back) { const b = e.len - s.s; if (q.s >= b) d = Math.min(d, q.s - b); }
    return Math.max(air, Math.min(d, 1e6) + s.dist * 0.5);
  }
}

function add(out: CoursePoint[], p: V3, half: number): void { const l = out[out.length - 1]; if (l && Math.hypot(l.x - p.x, l.z - p.z) < 1.2) return; out.push({ x: p.x, y: p.y, z: p.z, half }); }
function slice(p: readonly V3[], c: readonly number[], a: number, b: number): V3[] {
  const at = (s: number): V3 => { let i = 0; while (i < p.length - 2 && c[i + 1] <= s) i++; const t = clamp((s - c[i]) / (c[i + 1] - c[i] || 1), 0, 1); return { x: p[i].x + (p[i + 1].x - p[i].x) * t, y: p[i].y + (p[i + 1].y - p[i].y) * t, z: p[i].z + (p[i + 1].z - p[i].z) * t }; };
  const o = [at(a)]; for (let i = 0; i < p.length; i++) if (c[i] > a + 0.5 && c[i] < b - 0.5) o.push({ ...p[i] }); o.push(at(b)); return o;
}
function nearestOn(e: Edge, p: V3): { s: number; d: number; y: number } {
  let bd = 1e18, bs = 0, by = 0; for (let i = 0; i + 1 < e.pts.length; i++) { const a = e.pts[i], b = e.pts[i + 1], dx = b.x - a.x, dz = b.z - a.z, l2 = dx * dx + dz * dz || 1e-9, t = clamp(((p.x - a.x) * dx + (p.z - a.z) * dz) / l2, 0, 1), d = (p.x - a.x - dx * t) ** 2 + (p.z - a.z - dz * t) ** 2; if (d < bd) { bd = d; bs = e.cum[i] + Math.sqrt(l2) * t; by = a.y + (b.y - a.y) * t; } }
  return { s: bs, d: Math.sqrt(bd), y: by };
}

// ------------------------------------------------------------------ one per map
const navs = new WeakMap<object, Nav>();
/** The network of this world. `graph` holds the roads, `skyway` the raised and secret ones. */
export function navOf(world: { lanes: object; graph?: LaneGraph; skyway?: LaneGraph }): Nav | null {
  const had = navs.get(world.lanes); if (had) return had; const g = world.graph; if (!g) return null; const cuts: Cut[] = []; for (const c of CUTS) if (g.roads.some((r) => r.id === c.when)) cuts.push(...c.cuts);
  for (const s of world.skyway?.segments ?? []) {
    const p = s.full.map((q) => ({ x: q.x, y: q.y, z: q.z })), a = p[0], b = p[p.length - 1]; let ground = Infinity; for (const S of g.segments) for (const q of S.full) if (Math.hypot(q.x - b.x, q.z - b.z) < 80) ground = Math.min(ground, Math.abs(q.y - b.y)); void a;
    const one = s.lanesBack === 0 || s.lanesFwd === 0, jump = one && ground > 2.5; cuts.push({ id: `sky-${s.road}-${s.index}`, name: s.name, points: p, half: s.halfWidth, risk: jump ? 0.55 : 0.35, kind: jump ? 'jump' : 'gap', oneWay: one });
  }
  const nav = new Nav(g, cuts); navs.set(world.lanes, nav); return nav;
}
