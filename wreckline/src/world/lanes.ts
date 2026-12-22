/**
 * LANE GRAPH: from a simple road description to the Lane[] that traffic, rivals, tasks and resets drive on.
 * Pure maths, no three.js, no physics, nothing random. Used by the world builder and by tests.
 *
 *   const graph = buildLaneGraph({
 *     nodes: [{ id: 'a', x: 0, z: 0, signal: true }, { id: 'b', x: 160, z: 0 }, ...],
 *     roads: [{ id: 'bay', name: 'Bay Street', district: 'glasshouse', path: ['a', { x: 80, z: 12 }, 'b'], lanes: 2 }],
 *   });
 *
 * World module (IWorld) wiring:
 *   lanes = graph.lanes, roads = graph.roads,
 *   fixedUpdate(dt) { graph.tick(dt) }           // runs the traffic lights
 *   signal(g, p)      => graph.signal(g, p)
 *   nearestLane(p, m) => graph.nearestLane(p, m)
 *   laneAt(l, s, out) => graph.laneAt(l, s, out)
 *   resetPoint(p, h)  => graph.resetPoint(p, h)
 * World builder geometry helpers: graph.segments (road centre lines and widths between junctions, for meshes, kerbs, lamps)
 * and graph.junctions (outline polygon, arms, stop lines, for the junction surface, crossings and signal posts).
 *
 * Conventions: metres, +Y up, heading 0 looks along -Z, traffic keeps RIGHT.
 *  - A node where 3 or more road arms meet is a junction. Two arms = a joint. One arm = dead end (cars turn round there).
 *  - Roads that cross WITHOUT a shared node do not connect (bridges, tunnels).
 *  - A road may pass through many nodes. A node that only one road passes through is just a shape point.
 *  - `path` mixes node ids and free shape points; the line runs through all of them as a smooth curve.
 *  - Lanes are numbered from the middle of the road outwards. lane.left is nearer the middle, lane.right nearer the kerb.
 */
import type { DistrictId, Lane, RoadInfo, V3 } from '../core/types';

// ------------------------------------------------------------------ the description
export interface RoadNodeDef {
  id: string; x: number; z: number;
  /** Road height. Left out = def.height(x, z), or 0. */
  y?: number;
  /** Traffic lights. true = give me a free group number; a number = this group. Left out = no lights (cars take turns). */
  signal?: boolean | number;
  /** Distance from the node to the stop lines. Left out = worked out from the widths and angles (about 17 m for two 20 m roads). */
  trim?: number;
}
export interface RoadPoint { x: number; z: number; y?: number }
export interface RoadDef {
  id: string; name: string; district: DistrictId;
  /** Node ids and free shape points, in order. Forward lanes run in this direction. Start and end should be node ids. */
  path: (string | RoadPoint)[];
  /** Lanes per direction (for one-way roads: all lanes). */
  lanes: number;
  /** Lanes in the opposite direction, if different from `lanes`. */
  lanesBack?: number;
  oneWay?: boolean;
  /** Default 4 m. */ laneWidth?: number;
  /** Speed limit in m/s. Default 16. */ speed?: number;
  /** Gap between the two directions. Default 0. */ median?: number;
  /** Asphalt outside the outer lanes, each side. Default 2 m (so 2+2 lanes of 4 m = 20 m wide). */ shoulder?: number;
  /** 'spline' (default): smooth curve through all points. 'arc': straight lines with corners rounded by `radius`. */
  curve?: 'spline' | 'arc';
  /** Corner radius for curve 'arc'. Default 24 m. */ radius?: number;
  /** The path closes on itself (ring road). Do not repeat the first point. */ loop?: boolean;
  /** Banking in bends: greatest rise per metre of width (0.1 = 5.7 degrees), reached at a radius of about 200 m or less. Level at junctions. */ bank?: number;
}
export interface RoadGraphDef {
  nodes: RoadNodeDef[];
  roads: RoadDef[];
  /** Ground height used for every point without its own y. */
  height?: (x: number, z: number) => number;
  /** Traffic light timing in seconds. */
  timing?: Partial<SignalTiming>;
}
export interface SignalTiming { go: number; slow: number; clear: number }

/** Centre-line points may lean: `b` = rise per metre to the right. offsetLine(), ribbons, decks, lanes and the land follow it. */
export type RoadPt = V3 & { b?: number };
/** A line walked the other way: the lean changes sides. */
export const reversed = (pts: readonly RoadPt[]): RoadPt[] => pts.map((p) => (p.b ? { ...p, b: -p.b } : p)).reverse();

// ------------------------------------------------------------------ the result
export type Turn = 'left' | 'straight' | 'right' | 'uturn';
/** Where two connector lanes of one junction cross or merge: my metres s0..s1 overlap the other lane's o0..o1. */
/** `gap` is how close the two middle lines come: under 2.9 m any two cars collide, up to 4.2 m only long vehicles do. */
export interface Conflict { lane: number; s0: number; s1: number; o0: number; o1: number; gap: number; merge: boolean }
/** Every lane made here has these extra fields. Get them from plain Lane[] with graphLanes(). */
export interface GraphLane extends Lane {
  kind: 'road' | 'turn';
  turn: Turn;                 // for kind 'turn'; road lanes say 'straight'
  junction: number;           // kind 'turn': the junction it runs through. kind 'road': the junction at its end, or -1
  segment: number;            // index into graph.segments, -1 for turns
  forward: boolean;           // same direction as the road's path
  index: number;              // 0 = nearest the middle of the road
  width: number;
  prev: number[];
  conflicts: Conflict[];      // only for kind 'turn'
}
/** A stretch of road between two junctions. `pts` is the middle of the asphalt, cut at the stop lines. */
export interface RoadSegment {
  index: number; road: string; name: string; district: DistrictId;
  pts: V3[]; len: number;
  /** Untrimmed line, node to node. */ full: V3[];
  halfWidth: number;          // to the edge of the asphalt (kerb)
  laneWidth: number; lanesFwd: number; lanesBack: number; median: number; shoulder: number; speed: number;
  /** Offset of the direction divider from the middle of the asphalt (not 0 when the lane counts differ), + = right. */
  divider: number;
  fromJunction: number; toJunction: number; // -1 = none
  lanes: number[];
}
export interface JunctionArm {
  segment: number; end: 'from' | 'to';
  /** Points out of the junction. */ dir: V3;
  /** Middle of the road at the stop line. */ pos: V3;
  halfWidth: number; trim: number;
  /** Edge points at the mouth, seen when looking out of the junction. */ left: V3; right: V3;
  /** Signal phase that controls traffic coming IN through this arm, -1 = none. */ phase: number;
  /** Lanes that enter the junction here (their ends are the stop line). */ lanesIn: number[]; lanesOut: number[];
}
export interface Junction {
  index: number; node: string; pos: V3;
  kind: 'junction' | 'joint' | 'end';
  signal: number; phases: number;
  arms: JunctionArm[];        // sorted by direction, counter-clockwise from above
  /** Closed surface outline with rounded corners, counter-clockwise from above. */ outline: V3[];
  radius: number;             // everything of the junction is within this distance of pos
  turns: number[];            // connector lanes
}
export interface LanePath { ids: number[]; length: number; time: number }
export interface NearestLane { lane: GraphLane; s: number; dist: number }

// ------------------------------------------------------------------ small vector helpers (ground plane)
const wrap = (a: number) => { a = (a + Math.PI) % (Math.PI * 2); return (a < 0 ? a + Math.PI * 2 : a) - Math.PI; };
/** Same convention as core/math headingOf: 0 = -Z, positive = left. */
const headingXZ = (x: number, z: number) => Math.atan2(-x, -z);
const lerpV = (a: RoadPt, b: RoadPt, t: number): RoadPt => { const o: RoadPt = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t }; if (a.b || b.b) o.b = (a.b ?? 0) + ((b.b ?? 0) - (a.b ?? 0)) * t; return o; };
const d2 = (a: V3, b: V3) => Math.hypot(a.x - b.x, a.z - b.z);
const d3 = (a: V3, b: V3) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

export function arcTable(pts: V3[]): number[] {
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + d3(pts[i - 1], pts[i]));
  return cum;
}
/** Index i so that cum[i] <= s < cum[i+1]. */
function seek(cum: number[], s: number): number {
  let lo = 0, hi = cum.length - 2;
  while (lo < hi) { const m = (lo + hi + 1) >> 1; if (cum[m] <= s) lo = m; else hi = m - 1; }
  return lo;
}
function pointAt(pts: V3[], cum: number[], s: number): V3 {
  const i = seek(cum, s), l = cum[i + 1] - cum[i] || 1;
  return lerpV(pts[i], pts[i + 1], Math.min(1, Math.max(0, (s - cum[i]) / l)));
}
function cut(pts: V3[], s0: number, s1: number): V3[] {
  const cum = arcTable(pts), out: V3[] = [pointAt(pts, cum, s0)];
  for (let i = 0; i < pts.length; i++) if (cum[i] > s0 + 0.05 && cum[i] < s1 - 0.05) out.push({ ...pts[i] });
  out.push(pointAt(pts, cum, s1));
  return out;
}
/** Drops points that a straight line explains to within tol, but keeps spacing under maxStep (the search grid likes that). */
export function simplify(pts: V3[], tol = 0.03, maxStep = 14): V3[] {
  const keep = new Uint8Array(pts.length); keep[0] = keep[pts.length - 1] = 1;
  const stack: [number, number][] = [[0, pts.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop()!; if (b - a < 2) continue;
    const A = pts[a], B = pts[b], dx = B.x - A.x, dy = B.y - A.y, dz = B.z - A.z, l2 = dx * dx + dy * dy + dz * dz || 1e-9;
    let worst = -1, wi = -1;
    for (let i = a + 1; i < b; i++) {
      const p = pts[i], t = Math.min(1, Math.max(0, ((p.x - A.x) * dx + (p.y - A.y) * dy + (p.z - A.z) * dz) / l2));
      const e = Math.hypot(p.x - A.x - dx * t, p.y - A.y - dy * t, p.z - A.z - dz * t);
      if (e > worst) { worst = e; wi = i; }
    }
    if (worst > tol) { keep[wi] = 1; stack.push([a, wi], [wi, b]); }
  }
  const out: V3[] = [];
  for (let i = 0; i < pts.length; i++) {
    if (!keep[i]) continue;
    if (out.length) {
      const p = out[out.length - 1], l = d3(p, pts[i]), n = Math.ceil(l / maxStep);
      for (let k = 1; k < n; k++) out.push(lerpV(p, pts[i], k / n));
    }
    out.push({ ...pts[i] });
  }
  return out;
}
/** Parallel line at `off` metres to the right of the driving direction. Follows the lean of the road. */
export function offsetLine(pts: RoadPt[], off: number): RoadPt[] {
  const n = pts.length, out: RoadPt[] = [];
  for (let i = 0; i < n; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)], p = pts[i];
    // average the two unit directions, and widen at a corner so the line stays parallel
    let ux = p.x - a.x, uz = p.z - a.z, vx = b.x - p.x, vz = b.z - p.z;
    const lu = Math.hypot(ux, uz), lv = Math.hypot(vx, vz);
    if (lu > 1e-6) { ux /= lu; uz /= lu; } if (lv > 1e-6) { vx /= lv; vz /= lv; }
    if (lu <= 1e-6) { ux = vx; uz = vz; } if (lv <= 1e-6) { vx = ux; vz = uz; }
    let mx = ux + vx, mz = uz + vz; const m = Math.hypot(mx, mz) || 1; mx /= m; mz /= m;
    const k = off / Math.max(0.5, mx * ux + mz * uz);
    out.push(p.b ? { x: p.x - mz * k, y: p.y + p.b * off, z: p.z + mx * k, b: p.b } : { x: p.x - mz * k, y: p.y, z: p.z + mx * k });
  }
  return out;
}
/** Leans a dense centre line into its bends: outside edge up. */
function lean(pts: RoadPt[], cum: number[], most: number, fade: (s: number) => number): void {
  const n = pts.length, L = cum[n - 1], head = (s: number): number => { const a = pointAt(pts, cum, Math.max(0, s - 9)), b = pointAt(pts, cum, Math.min(L, s + 9)); return headingXZ(b.x - a.x, b.z - a.z); };
  const raw = cum.map((s) => { const a = Math.max(0, s - 12), b = Math.min(L, s + 12), bend = wrap(head(b) - head(a)) / (b - a || 1); return Math.sign(bend) * Math.min(1, Math.abs(bend) * 200) * most; });
  const soft = raw.map((_, i) => { let S = 0, w = 0; for (let j = i; j >= 0 && cum[i] - cum[j] < 22; j--) { S += raw[j]; w++; } for (let j = i + 1; j < n && cum[j] - cum[i] < 22; j++) { S += raw[j]; w++; } return (S / w) * fade(cum[i]); });
  for (let i = 0; i < n; i++) if (Math.abs(soft[i]) > 0.002) pts[i].b = soft[i];
}

interface Ctl extends V3 { node?: string; fixedY: boolean }
const STEP = 2.5;
/** Dense centre line through the control points. Returns the points and, for every control point, its index in them. */
function centreLine(ctl: Ctl[], road: RoadDef, sharp: (i: number) => boolean, height?: (x: number, z: number) => number): { pts: V3[]; at: number[] } {
  const n = ctl.length, loop = !!road.loop, spans = loop ? n : n - 1, pts: V3[] = [], at: number[] = [];
  const C = (i: number) => (loop ? ctl[((i % n) + n) % n] : ctl[Math.min(n - 1, Math.max(0, i))]);
  const yAt = (i: number, x: number, z: number, y: number) => (height && !C(i).fixedY && !C(i + 1).fixedY ? height(x, z) : y);
  if (road.curve === 'arc') {
    const R = road.radius ?? 24;
    // tangent length used by the rounded corner at control point i
    const tan = (i: number) => {
      if (!loop && (i <= 0 || i >= n - 1)) return 0;
      if (sharp(((i % n) + n) % n)) return 0;
      const a = C(i - 1), p = C(i), b = C(i + 1), phi = Math.abs(wrap(headingXZ(b.x - p.x, b.z - p.z) - headingXZ(p.x - a.x, p.z - a.z)));
      return phi < 0.01 ? 0 : Math.min(R * Math.tan(Math.min(phi, 2.9) / 2), 0.48 * d2(a, p), 0.48 * d2(p, b));
    };
    for (let i = 0; i < spans; i++) {
      const a = C(i), b = C(i + 1), l = d2(a, b) || 1, t0 = tan(i), t1 = tan(i + 1);
      const s0 = t0 / l, s1 = 1 - t1 / l, len = l - t0 - t1, k = Math.max(1, Math.ceil(len / STEP));
      if (i === 0 || t0 === 0) at.push(pts.length); // the middle of a rounded corner is registered below
      for (let j = 0; j < k + (t1 > 0 ? 1 : 0); j++) { const p = lerpV(a, b, s0 + (s1 - s0) * (j / k)); p.y = yAt(i, p.x, p.z, p.y); pts.push(p); }
      if (t1 > 0 && (loop || i + 1 < n - 1)) { // round the corner at i+1 with a circle arc
        const c = C(i + 2), l2 = d2(b, c) || 1, P = lerpV(a, b, s1), Q = lerpV(b, c, t1 / l2);
        const h0 = headingXZ(b.x - a.x, b.z - a.z), turn = wrap(headingXZ(c.x - b.x, c.z - b.z) - h0);
        const r = t1 / Math.tan(Math.abs(turn) / 2), m = Math.max(2, Math.ceil((r * Math.abs(turn)) / STEP)), sg = Math.sign(turn);
        // centre lies to the left (+) or right (-) of the direction of travel
        const cx = P.x + (-Math.cos(h0)) * r * sg, cz = P.z + Math.sin(h0) * r * sg;
        for (let j = 1; j < m; j++) {
          const h = h0 + turn * (j / m), x = cx + Math.cos(h) * r * sg, z = cz - Math.sin(h) * r * sg;
          if (i + 1 < spans && j === (m >> 1)) at.push(pts.length);
          pts.push({ x, z, y: yAt(i + 1, x, z, P.y + (Q.y - P.y) * (j / m)) });
        }
      }
    }
    if (!loop) { at[n - 1] = pts.length; pts.push({ x: ctl[n - 1].x, y: ctl[n - 1].y, z: ctl[n - 1].z }); }
    return { pts, at };
  }
  for (let i = 0; i < spans; i++) {
    const p1 = C(i), p2 = C(i + 1);
    const p0 = loop || i > 0 ? C(i - 1) : { x: 2 * p1.x - p2.x, y: 2 * p1.y - p2.y, z: 2 * p1.z - p2.z };
    const p3 = loop || i + 2 < n ? C(i + 2) : { x: 2 * p2.x - p1.x, y: 2 * p2.y - p1.y, z: 2 * p2.z - p1.z };
    const l = d3(p1, p2) || 1, k = Math.max(1, Math.ceil(l / STEP));
    // centripetal Catmull-Rom written as a Hermite curve: no loops, no overshoot
    const t01 = Math.sqrt(d3(p0, p1)) || 1, t12 = Math.sqrt(l), t23 = Math.sqrt(d3(p2, p3)) || 1;
    const m = (a: number, b: number, c: number, ta: number, tb: number) => ((b - a) / ta - (c - a) / (ta + tb) + (c - b) / tb) * t12;
    const m1 = { x: m(p0.x, p1.x, p2.x, t01, t12), y: m(p0.y, p1.y, p2.y, t01, t12), z: m(p0.z, p1.z, p2.z, t01, t12) };
    const m2 = { x: m(p1.x, p2.x, p3.x, t12, t23), y: m(p1.y, p2.y, p3.y, t12, t23), z: m(p1.z, p2.z, p3.z, t12, t23) };
    at.push(pts.length);
    for (let j = 0; j < k; j++) {
      const t = j / k, t2 = t * t, t3 = t2 * t, a = 2 * t3 - 3 * t2 + 1, b = t3 - 2 * t2 + t, c = -2 * t3 + 3 * t2, d = t3 - t2;
      const x = a * p1.x + b * m1.x + c * p2.x + d * m2.x, z = a * p1.z + b * m1.z + c * p2.z + d * m2.z;
      pts.push({ x, z, y: yAt(i, x, z, a * p1.y + b * m1.y + c * p2.y + d * m2.y) });
    }
  }
  if (!loop) { at.push(pts.length); pts.push({ x: ctl[n - 1].x, y: ctl[n - 1].y, z: ctl[n - 1].z }); }
  return { pts, at };
}

/** Bezier from p0 (direction h0) to p1 (direction h1), shaped like a circle arc with straight run-in. */
function connector(p0: V3, h0: number, p1: V3, h1: number, bulge: number): V3[] {
  const phi = Math.abs(wrap(h1 - h0)), d = d2(p0, p1);
  const f0x = -Math.sin(h0), f0z = -Math.cos(h0), f1x = -Math.sin(h1), f1z = -Math.cos(h1);
  let k0 = d / 3, k1 = d / 3;
  if (phi > 2.7) k0 = k1 = Math.max(bulge, d * 0.66);
  else if (phi > 0.12) {
    const det = f0x * f1z - f0z * f1x, dx = p1.x - p0.x, dz = p1.z - p0.z;
    const a = (dx * f1z - dz * f1x) / det, b = -(f0x * dz - f0z * dx) / det; // legs to where the two directions meet
    const k = ((4 / 3) * Math.tan(phi / 4)) / Math.tan(phi / 2);
    if (a > 1 && b > 1 && a < d * 3 && b < d * 3) { k0 = a * k; k1 = b * k; } else k0 = k1 = d * 0.42;
  }
  const c0 = { x: p0.x + f0x * k0, z: p0.z + f0z * k0 }, c1 = { x: p1.x - f1x * k1, z: p1.z - f1z * k1 };
  const n = Math.max(4, Math.ceil(d / 1.5)), out: V3[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, u = 1 - t, a = u * u * u, b = 3 * u * u * t, c = 3 * u * t * t, e = t * t * t;
    out.push({ x: a * p0.x + b * c0.x + c * c1.x + e * p1.x, y: p0.y + (p1.y - p0.y) * t * t * (3 - 2 * t), z: a * p0.z + b * c0.z + c * c1.z + e * p1.z });
  }
  return out;
}
/** Smallest curve radius along a line, in metres (Infinity when straight). Measured over about 5 m so noise does not count. */
export function minRadius(pts: V3[]): number {
  const cum = arcTable(pts), L = cum[cum.length - 1]; let best = Infinity, i = 0;
  if (L < 5) return best;
  const n = Math.floor(L / 1.25), X = new Float64Array(n + 1), Z = new Float64Array(n + 1);
  for (let k = 0; k <= n; k++) { const s = k * 1.25; while (i < pts.length - 2 && cum[i + 1] < s) i++; const p = pts[i], q = pts[i + 1], f = (s - cum[i]) / (cum[i + 1] - cum[i] || 1); X[k] = p.x + (q.x - p.x) * f; Z[k] = p.z + (q.z - p.z) * f; }
  for (let k = 0; k + 4 <= n; k++) {
    const ax = X[k + 2] - X[k], az = Z[k + 2] - Z[k], bx = X[k + 4] - X[k + 2], bz = Z[k + 4] - Z[k + 2], area = Math.abs(ax * (bz + az) - az * (bx + ax)) / 2;
    if (area > 1e-4) best = Math.min(best, (Math.hypot(ax, az) * Math.hypot(bx, bz) * Math.hypot(ax + bx, az + bz)) / (4 * area));
  }
  return best;
}
const endHeading = (pts: V3[]) => { const b = pts[pts.length - 1]; let i = pts.length - 2; while (i > 0 && d2(pts[i], b) < 0.5) i--; return headingXZ(b.x - pts[i].x, b.z - pts[i].z); };
const startHeading = (pts: V3[]) => { let i = 1; while (i < pts.length - 1 && d2(pts[i], pts[0]) < 0.5) i++; return headingXZ(pts[i].x - pts[0].x, pts[i].z - pts[0].z); };

// ------------------------------------------------------------------ building
export function buildLaneGraph(def: RoadGraphDef): LaneGraph {
  const problems: string[] = [], nodes = new Map<string, RoadNodeDef>();
  for (const n of def.nodes) { if (nodes.has(n.id)) throw new Error(`lanes: node "${n.id}" is defined twice`); nodes.set(n.id, n); }

  // 1. how many arms does every node have, and which roads
  const armCount = new Map<string, number>(), roadsAt = new Map<string, Set<string>>(), isEnd = new Map<string, number>();
  const bump = (id: string, k: number, road: string) => { armCount.set(id, (armCount.get(id) ?? 0) + k); (roadsAt.get(id) ?? roadsAt.set(id, new Set()).get(id)!).add(road); };
  const ids = new Set<string>();
  for (const r of def.roads) {
    if (ids.has(r.id)) throw new Error(`lanes: road "${r.id}" is defined twice`); ids.add(r.id);
    if (r.path.length < 2) throw new Error(`lanes: road "${r.id}" needs at least two points`);
    r.path.forEach((p, i) => {
      if (typeof p !== 'string') return;
      if (!nodes.has(p)) throw new Error(`lanes: road "${r.id}" uses unknown node "${p}"`);
      const end = !r.loop && (i === 0 || i === r.path.length - 1);
      bump(p, end ? 1 : 2, r.id); if (end) isEnd.set(p, (isEnd.get(p) ?? 0) + 1);
    });
  }
  const isCut = (id: string) => (armCount.get(id) ?? 0) !== 2 || (isEnd.get(id) ?? 0) > 0;

  // 2. junction records
  const junctions: Junction[] = [], jIndex = new Map<string, number>();
  let freeGroup = 0; for (const n of def.nodes) if (typeof n.signal === 'number') freeGroup = Math.max(freeGroup, n.signal + 1);
  for (const n of def.nodes) {
    const arms = armCount.get(n.id) ?? 0;
    if (arms === 0) { problems.push(`node "${n.id}" is not used by any road`); continue; }
    if (!isCut(n.id)) continue;
    jIndex.set(n.id, junctions.length);
    const signal = arms < 3 || n.signal === undefined || n.signal === false ? -1 : n.signal === true ? freeGroup++ : n.signal;
    junctions.push({ index: junctions.length, node: n.id, pos: { x: n.x, y: n.y ?? def.height?.(n.x, n.z) ?? 0, z: n.z }, kind: arms >= 3 ? 'junction' : arms === 2 ? 'joint' : 'end', signal, phases: 1, arms: [], outline: [], radius: 0, turns: [] });
  }

  // 3. road centre lines, split at junctions
  const segments: RoadSegment[] = [], roads: RoadInfo[] = [];
  for (const r of def.roads) {
    const ctl: Ctl[] = r.path.map((p) => {
      const n: RoadPoint & { id?: string } = typeof p === 'string' ? nodes.get(p)! : p;
      return { x: n.x, z: n.z, y: n.y ?? def.height?.(n.x, n.z) ?? 0, fixedY: n.y !== undefined, node: typeof p === 'string' ? p : undefined };
    });
    const cutAt = (i: number) => ctl[i].node !== undefined && isCut(ctl[i].node!);
    if (r.loop) { // start a loop at a junction so no segment has to wrap round
      const k = ctl.findIndex((_, i) => cutAt(i));
      if (k > 0) ctl.push(...ctl.splice(0, k));
    }
    const { pts, at } = centreLine(ctl, r, cutAt, def.height);
    const lw = r.laneWidth ?? 4, nf = Math.max(1, Math.round(r.lanes)), nb = r.oneWay ? 0 : Math.max(0, Math.round(r.lanesBack ?? r.lanes));
    const median = nb ? r.median ?? 0 : 0, shoulder = r.shoulder ?? 2, W = (nf + nb) * lw + median, speed = r.speed ?? 16;
    const cuts: { i: number; j: number }[] = [];
    ctl.forEach((c, i) => { if (cutAt(i)) cuts.push({ i: at[i], j: jIndex.get(c.node!)! }); else if (!r.loop && (i === 0 || i === ctl.length - 1)) cuts.push({ i: at[i], j: -1 }); });
    const closed = r.loop ? [...pts, { ...pts[0] }] : pts;
    if (r.loop) cuts.length ? cuts.push({ i: closed.length - 1, j: cuts[0].j }) : cuts.push({ i: 0, j: -1 }, { i: closed.length - 1, j: -1 });
    let length = 0;
    for (let k = 0; k + 1 < cuts.length; k++) {
      const full = closed.slice(cuts[k].i, cuts[k + 1].i + 1).map((p) => ({ ...p })), len = arcTable(full)[full.length - 1];
      length += len;
      segments.push({
        index: segments.length, road: r.id, name: r.name, district: r.district, pts: full, full, len, halfWidth: W / 2 + shoulder, laneWidth: lw,
        lanesFwd: nf, lanesBack: nb, median, shoulder, speed, divider: W / 2 - nf * lw - median / 2, fromJunction: cuts[k].j, toJunction: cuts[k + 1].j, lanes: [],
      });
      const s = segments[segments.length - 1];
      for (const [j, end] of [[s.fromJunction, 'from'], [s.toJunction, 'to']] as const) {
        if (j < 0) continue;
        const cum = arcTable(full), probe = pointAt(full, cum, end === 'from' ? Math.min(14, len / 2) : Math.max(len - 14, len / 2)), c = junctions[j].pos, l = d2(probe, c) || 1;
        junctions[j].arms.push({ segment: s.index, end, dir: { x: (probe.x - c.x) / l, y: 0, z: (probe.z - c.z) / l }, pos: c, halfWidth: s.halfWidth, trim: 0, left: c, right: c, phase: -1, lanesIn: [], lanesOut: [] });
      }
    }
    roads.push({ id: r.id, name: r.name, district: r.district, length, start: { ...closed[0] }, end: { ...closed[closed.length - 1] } });
  }

  const banks = new Map(def.roads.map((r) => [r.id, r.bank ?? 0])), ease = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a || 1))); return t * t * (3 - 2 * t); };
  // 4. how far back every arm stops
  for (const j of junctions) {
    const n = nodes.get(j.node)!; j.arms.sort((a, b) => headingXZ(a.dir.x, a.dir.z) - headingXZ(b.dir.x, b.dir.z));
    for (const a of j.arms) {
      if (n.trim !== undefined) { a.trim = n.trim; continue; }
      if (j.kind === 'end') { a.trim = Math.min(16, a.halfWidth + 6); continue; }
      if (j.kind === 'joint') { // room for the bend, and for lanes to taper when the widths differ
        const b = j.arms.find((x) => x !== a)!, bend = Math.PI - Math.abs(wrap(headingXZ(b.dir.x, b.dir.z) - headingXZ(a.dir.x, a.dir.z)));
        a.trim = Math.min(42, Math.max(1.5, Math.max(a.halfWidth, b.halfWidth) * Math.tan(Math.min(bend, 2.4) / 2) * 1.3 + bend * 8, Math.abs(a.halfWidth - b.halfWidth) * 2.5));
        continue;
      }
      let need = 0;
      for (const b of j.arms) {
        if (a === b) continue;
        const th = Math.abs(wrap(headingXZ(b.dir.x, b.dir.z) - headingXZ(a.dir.x, a.dir.z)));
        if (th > 2.9) need = Math.max(need, 1.5); // carries straight on
        else need = Math.max(need, (b.halfWidth + a.halfWidth * Math.cos(th)) / Math.max(0.35, Math.sin(th)) + 7);
      }
      a.trim = Math.min(need, 42);
    }
  }
  for (const s of segments) {
    const a = s.fromJunction >= 0 ? junctions[s.fromJunction].arms.find((x) => x.segment === s.index && x.end === 'from') : undefined;
    const b = s.toJunction >= 0 ? junctions[s.toJunction].arms.find((x) => x.segment === s.index && x.end === 'to') : undefined;
    const ta = a?.trim ?? 0, tb = b?.trim ?? 0, room = s.len - 14;
    if (ta + tb > room) {
      const k = Math.max(0.2, room / (ta + tb)); if (a) a.trim *= k; if (b) b.trim *= k;
      problems.push(`road "${s.road}" is too short between two junctions (${s.len.toFixed(0)} m, wants ${(ta + tb + 14).toFixed(0)} m)`);
    }
    const L = s.len, flatA = a && junctions[s.fromJunction].kind === 'junction' ? a.trim + 1 : 0, flatB = b && junctions[s.toJunction].kind === 'junction' ? b.trim + 1 : 0, cum = arcTable(s.full);
    // a junction is a level plate: roads arrive at its height and take up their slope outside it
    if (flatA || flatB) { const ya = flatA ? junctions[s.fromJunction].pos.y : 0, yb = flatB ? junctions[s.toJunction].pos.y : 0; s.full.forEach((p, i) => { const a = flatA ? 1 - ease(flatA, flatA * 3.2, cum[i]) : 0, b = flatB ? 1 - ease(flatB, flatB * 3.2, L - cum[i]) : 0; p.y = (a * (1 - b) * ya + b * (1 - a) * yb + (1 - a) * (1 - b) * p.y) / Math.max(1e-6, 1 - a * b); }); }
    if (banks.get(s.road)) lean(s.full, cum, banks.get(s.road)!, (q) => (flatA ? ease(flatA, flatA + 45, q) : 1) * (flatB ? ease(flatB, flatB + 45, L - q) : 1));
    s.pts = simplify(cut(s.full, a?.trim ?? 0, L - (b?.trim ?? 0)), 0.02, 8);
    s.full = simplify(s.full, 0.02, 8); s.len = arcTable(s.pts)[s.pts.length - 1];
    for (const arm of [a, b]) {
      if (!arm) continue;
      const line = arm.end === 'from' ? s.pts : [...s.pts].reverse(), h = startHeading(line), p = line[0];
      arm.pos = { ...p }; arm.dir = { x: -Math.sin(h), y: 0, z: -Math.cos(h) };
      arm.right = { x: p.x - arm.dir.z * arm.halfWidth, y: p.y, z: p.z + arm.dir.x * arm.halfWidth };
      arm.left = { x: p.x + arm.dir.z * arm.halfWidth, y: p.y, z: p.z - arm.dir.x * arm.halfWidth };
    }
  }

  // 5. road lanes
  const lanes: GraphLane[] = [];
  const add = (l: Omit<GraphLane, 'id' | 'len' | 'cum' | 'next' | 'prev' | 'conflicts' | 'signal' | 'signalPhase'>): GraphLane => {
    const cum = arcTable(l.pts), g: GraphLane = { ...l, id: lanes.length, cum, len: cum[cum.length - 1], next: [], prev: [], conflicts: [], signal: -1, signalPhase: 0 };
    lanes.push(g); return g;
  };
  for (const s of segments) {
    const W = (s.lanesFwd + s.lanesBack) * s.laneWidth + s.median, dense = resample(s.pts, STEP), rev = reversed(dense);
    for (const fwd of [true, false]) {
      const n = fwd ? s.lanesFwd : s.lanesBack, first = lanes.length;
      for (let i = 0; i < n; i++) {
        const off = W / 2 - n * s.laneWidth + (i + 0.5) * s.laneWidth, pts = simplify(offsetLine(fwd ? dense : rev, off));
        const rad = minRadius(pts); if (rad < 8) problems.push(`road "${s.road}" bends too tightly for its lanes (radius ${rad.toFixed(1)} m near ${pts[pts.length >> 1].x.toFixed(0)}, ${pts[pts.length >> 1].z.toFixed(0)})`);
        const l = add({ road: s.road, pts, speed: Math.min(s.speed, Math.sqrt(5 * rad)), left: i > 0 ? first + i - 1 : -1, right: i < n - 1 ? first + i + 1 : -1, kind: 'road', turn: 'straight', junction: fwd ? s.toJunction : s.fromJunction, segment: s.index, forward: fwd, index: i, width: s.laneWidth });
        s.lanes.push(l.id);
        const from = fwd ? s.fromJunction : s.toJunction, to = l.junction;
        if (from >= 0) junctions[from].arms.find((a) => a.segment === s.index && a.end === (fwd ? 'from' : 'to'))!.lanesOut.push(l.id);
        if (to >= 0) junctions[to].arms.find((a) => a.segment === s.index && a.end === (fwd ? 'to' : 'from'))!.lanesIn.push(l.id);
        if (s.fromJunction < 0 && s.toJunction < 0 && s.len > 40 && d2(l.pts[0], l.pts[l.pts.length - 1]) < 4) l.next.push(l.id); // a ring with no junctions
      }
    }
  }

  // 6. junctions: who may go where, connectors, lights, outline
  for (const j of junctions) {
    const link = (from: number, to: number, turn: Turn) => {
      const a = lanes[from], b = lanes[to];
      if (j.turns.some((t) => lanes[t].prev[0] === from && lanes[t].next[0] === to)) return;
      const h0 = endHeading(a.pts), h1 = startHeading(b.pts), pts = connector(a.pts[a.pts.length - 1], h0, b.pts[0], h1, 7);
      if (j.kind === 'joint') { // two roads simply meet here: follow the height of whichever is nearer
        const n = pts.length - 1, ya = pts[0].y, yb = pts[n].y, lines: (readonly RoadPt[])[] = j.arms.map((q) => segments[q.segment].full); pts.forEach((p, i) => {
          let d = Infinity, y = p.y; for (const l of lines) for (let k = 0; k + 1 < l.length; k++) { const u = l[k], v = l[k + 1], x = v.x - u.x, z = v.z - u.z, m = x * x + z * z || 1, t = Math.min(1, Math.max(0, ((p.x - u.x) * x + (p.z - u.z) * z) / m)), ex = p.x - u.x - x * t, ez = p.z - u.z - z * t, e = Math.hypot(ex, ez); if (e < d) { d = e; y = u.y + (v.y - u.y) * t + ((u.b ?? 0) + ((v.b ?? 0) - (u.b ?? 0)) * t) * ((ez * x - ex * z) / Math.sqrt(m)); } }
          p.y = y; }); pts[0].y = ya; pts[n].y = yb;
      }
      const rad = minRadius(pts), v = Math.min(a.speed, b.speed, Math.max(3.5, Math.sqrt(3.6 * rad)));
      const t = add({ road: turn === 'straight' ? a.road : b.road, pts: simplify(pts, 0.02, 6), speed: v, left: -1, right: -1, kind: 'turn', turn, junction: j.index, segment: -1, forward: true, index: 0, width: Math.min(a.width, b.width) });
      a.next.push(t.id); t.prev.push(from); t.next.push(to); b.prev.push(t.id); j.turns.push(t.id);
    };
    for (const a of j.arms) {
      const n = a.lanesIn.length; if (!n) continue;
      const exits = j.arms.filter((b) => b !== a && b.lanesOut.length).map((b) => {
        const ang = wrap(headingXZ(b.dir.x, b.dir.z) - headingXZ(-a.dir.x, -a.dir.z));
        return { b, ang, turn: (Math.abs(ang) > 2.75 ? 'uturn' : Math.abs(ang) < 0.62 ? 'straight' : ang > 0 ? 'left' : 'right') as Turn };
      }).sort((p, q) => q.ang - p.ang); // leftmost first
      if (!exits.length) { // dead end: turn round. Always into the outermost lane, nothing else is wide enough to steer
        const o = a.lanesOut; if (o.length) for (let i = 0; i < n; i++) link(a.lanesIn[i], o[o.length - 1], 'uturn');
        continue;
      }
      const ways = exits.filter((e) => e.turn !== 'uturn'), use = ways.length ? ways : exits, straight = use.some((e) => e.turn === 'straight');
      const joinLeft = (i: number, o: number[]) => o[Math.min(i, o.length - 1)], joinRight = (i: number, o: number[]) => o[Math.max(0, o.length - 1 - (n - 1 - i))];
      use.forEach((e, k) => {
        const o = e.b.lanesOut, m = o.length;
        if (e.turn === 'straight') for (let i = 0; i < Math.max(n, m); i++) link(a.lanesIn[Math.min(i, n - 1)], o[Math.min(i, m - 1)], 'straight');
        else if (straight) link(a.lanesIn[e.turn === 'right' ? n - 1 : 0], e.turn === 'right' ? o[m - 1] : o[0], e.turn);
        else {
          const lane = use.length > 1 ? Math.round((k / (use.length - 1)) * (n - 1)) : 0;
          if (use.length === 1) for (let i = 0; i < n; i++) link(a.lanesIn[i], e.turn === 'right' ? joinRight(i, o) : joinLeft(i, o), e.turn);
          else link(a.lanesIn[lane], e.turn === 'right' ? joinRight(lane, o) : joinLeft(lane, o), e.turn);
        }
      });
      for (let i = 0; i < n; i++) { // nobody may be left without a way out
        if (lanes[a.lanesIn[i]].next.length) continue;
        const e = use[use.length > 1 ? Math.round((i / Math.max(1, n - 1)) * (use.length - 1)) : 0];
        link(a.lanesIn[i], e.turn === 'right' ? joinRight(i, e.b.lanesOut) : joinLeft(i, e.b.lanesOut), e.turn);
      }
    }
    for (const b of j.arms) b.lanesOut.forEach((o, i) => { // and every way out needs somebody who can reach it
      if (lanes[o].prev.length) return;
      let best: JunctionArm | null = null, bw = 1e9;
      for (const a of j.arms) if (a !== b && a.lanesIn.length) { const w = Math.abs(wrap(headingXZ(b.dir.x, b.dir.z) - headingXZ(-a.dir.x, -a.dir.z))); if (w < bw) { bw = w; best = a; } }
      if (best) { const ang = wrap(headingXZ(b.dir.x, b.dir.z) - headingXZ(-best.dir.x, -best.dir.z)); link(best.lanesIn[Math.min(i, best.lanesIn.length - 1)], o, bw < 0.62 ? 'straight' : ang > 0 ? 'left' : 'right'); }
    });
    // lights: arms that face each other share a phase
    let phase = 0; const done = new Set<JunctionArm>();
    for (const a of j.arms) {
      if (done.has(a) || !a.lanesIn.length) continue; done.add(a); a.phase = phase;
      let mate: JunctionArm | null = null, bw = 0.7;
      for (const b of j.arms) if (!done.has(b) && b.lanesIn.length) { const w = Math.PI - Math.abs(wrap(headingXZ(b.dir.x, b.dir.z) - headingXZ(a.dir.x, a.dir.z))); if (w < bw) { bw = w; mate = b; } }
      if (mate) { done.add(mate); mate.phase = phase; }
      phase++;
    }
    j.phases = Math.max(1, phase);
    if (j.signal >= 0) for (const a of j.arms) for (const l of a.lanesIn) { lanes[l].signal = j.signal; lanes[l].signalPhase = a.phase; } else for (const a of j.arms) a.phase = -1;
    j.outline = outlineOf(j); for (const p of j.outline) j.radius = Math.max(j.radius, d2(p, j.pos));
    findConflicts(lanes, j.turns);
  }
  return new LaneGraph(lanes, roads, segments, junctions, { go: 9, slow: 2.2, clear: 1.6, ...def.timing }, problems);
}

function resample(pts: V3[], step: number): V3[] {
  const cum = arcTable(pts), L = cum[cum.length - 1], n = Math.max(2, Math.ceil(L / step)), out: V3[] = [];
  for (let i = 0; i <= n; i++) out.push(pointAt(pts, cum, (L * i) / n));
  return out;
}

/** Arm mouths joined by rounded kerb corners. */
function outlineOf(j: Junction): V3[] {
  const out: V3[] = [], n = j.arms.length;
  for (let i = 0; i < n; i++) {
    const a = j.arms[i], b = j.arms[(i + 1) % n]; // b is the next arm counter-clockwise
    out.push({ ...a.right }, { ...a.left });
    if (n === 1) { // dead end: a round head
      for (let k = 1; k < 12; k++) { const h = headingXZ(a.dir.x, a.dir.z) + Math.PI / 2 + (k / 12) * Math.PI, r = a.halfWidth; out.push({ x: a.pos.x - Math.sin(h) * r, y: a.pos.y, z: a.pos.z - Math.cos(h) * r }); }
      break;
    }
    const P = a.left, Q = b.right, det = -a.dir.x * -b.dir.z + a.dir.z * -b.dir.x, dx = Q.x - P.x, dz = Q.z - P.z;
    // both kerb lines run back toward the junction; they meet at the corner C
    const t = Math.abs(det) > 0.08 ? (dx * -b.dir.z + dz * b.dir.x) / det : -1;
    const C = t > 0 && t < 80 ? { x: P.x - a.dir.x * t, z: P.z - a.dir.z * t } : { x: (P.x + Q.x) / 2, z: (P.z + Q.z) / 2 };
    const lp = Math.hypot(P.x - C.x, P.z - C.z), lq = Math.hypot(Q.x - C.x, Q.z - C.z), r = Math.min(7, lp, lq);
    if (lp > 0.2 && lq > 0.2) for (let k = 0; k <= 6; k++) {
      const u = k / 6, w = 1 - u, A = { x: C.x + ((P.x - C.x) / lp) * r, z: C.z + ((P.z - C.z) / lp) * r }, B = { x: C.x + ((Q.x - C.x) / lq) * r, z: C.z + ((Q.z - C.z) / lq) * r };
      out.push({ x: w * w * A.x + 2 * u * w * C.x + u * u * B.x, y: P.y + (Q.y - P.y) * u, z: w * w * A.z + 2 * u * w * C.z + u * u * B.z });
    }
  }
  return out;
}

/** Two middle lines closer than this are a conflict. Long vehicles sweep wide in a turn; going straight they stay in their lane. */
const CLEAR_TURN = 4.2, CLEAR_STRAIGHT = 3;
function findConflicts(lanes: GraphLane[], turns: number[]): void {
  const dense = turns.map((t) => { // points about every metre: x, y, z
    const l = lanes[t], n = Math.max(3, Math.ceil(l.len)), o = new Float64Array((n + 1) * 3); let i = 0;
    for (let k = 0; k <= n; k++) { const s = (l.len * k) / n; while (i < l.pts.length - 2 && l.cum[i + 1] < s) i++; const p = l.pts[i], q = l.pts[i + 1], f = Math.min(1, (s - l.cum[i]) / (l.cum[i + 1] - l.cum[i] || 1)); o[k * 3] = p.x + (q.x - p.x) * f; o[k * 3 + 1] = p.y + (q.y - p.y) * f; o[k * 3 + 2] = p.z + (q.z - p.z) * f; }
    return o;
  });
  for (let a = 0; a < turns.length; a++) for (let b = a + 1; b < turns.length; b++) {
    const A = lanes[turns[a]], B = lanes[turns[b]];
    if (A.prev[0] === B.prev[0]) continue; // same start: they simply follow each other
    const CLEAR = A.turn === 'straight' && B.turn === 'straight' && A.next[0] !== B.next[0] ? CLEAR_STRAIGHT : CLEAR_TURN;
    let a0 = 1e9, a1 = -1, b0 = 1e9, b1 = -1, near = 1e9;
    const da = dense[a], db = dense[b], na = da.length / 3, nb = db.length / 3, sa = A.len / (na - 1), sb = B.len / (nb - 1);
    for (let i = 0; i < na; i++) for (let k = 0; k < nb; k++) {
      const x = da[i * 3] - db[k * 3], z = da[i * 3 + 2] - db[k * 3 + 2], d = x * x + z * z;
      if (d > CLEAR * CLEAR) { k += Math.max(0, Math.floor((Math.sqrt(d) - CLEAR) / sb) - 1); continue; } // far away: skip as many points as it takes to get near
      if (Math.abs(da[i * 3 + 1] - db[k * 3 + 1]) > 4) continue;
      near = Math.min(near, d); a0 = Math.min(a0, i * sa); a1 = Math.max(a1, i * sa); b0 = Math.min(b0, k * sb); b1 = Math.max(b1, k * sb);
    }
    if (a1 < 0) continue;
    const merge = A.next[0] === B.next[0], gap = Math.sqrt(near);
    A.conflicts.push({ lane: B.id, s0: a0, s1: a1, o0: b0, o1: b1, gap, merge }); B.conflicts.push({ lane: A.id, s0: b0, s1: b1, o0: a0, o1: a1, gap, merge });
  }
}

/** Reads the extra fields back from plain lanes. Lanes that were not made by buildLaneGraph get sensible guesses. */
export function graphLanes(lanes: readonly Lane[]): GraphLane[] {
  const L = lanes as GraphLane[];
  if (!L.length || L[0].kind !== undefined) return L;
  const prevs = new Int32Array(L.length); for (const l of L) for (const n of l.next) prevs[n]++;
  const out: GraphLane[] = L.map((l) => {
    const turn = Math.abs(wrap(endHeading(l.pts) - startHeading(l.pts))), a = wrap(endHeading(l.pts) - startHeading(l.pts));
    const kind = l.left < 0 && l.right < 0 && l.next.length === 1 && l.len < 70 && prevs[l.id] === 1 ? 'turn' : 'road';
    return { ...l, kind, turn: kind === 'road' || turn < 0.6 ? 'straight' : a > 0 ? 'left' : 'right', junction: -1, segment: -1, forward: true, index: 0, width: 4, prev: [], conflicts: [] };
  });
  for (const l of out) for (const n of l.next) out[n].prev.push(l.id);
  const turns = out.filter((l) => l.kind === 'turn');
  for (let i = 0; i < turns.length; i++) { // group turns that share a start area and look for crossings
    const near = turns.filter((t, k) => k > i && d2(t.pts[t.pts.length >> 1], turns[i].pts[turns[i].pts.length >> 1]) < 40);
    for (const t of near) findConflicts(out, [turns[i].id, t.id]);
  }
  return out;
}

// ------------------------------------------------------------------ using it
const CELL = 16;
export class LaneGraph {
  /** Seconds on the traffic light clock. */ time = 0;
  readonly bounds = { minX: Infinity, maxX: -Infinity, minZ: Infinity, maxZ: -Infinity };
  private cells = new Map<number, number[]>();
  private segLane: number[] = []; private segIdx: number[] = [];
  private groups = new Map<number, { phases: number; offset: number }>();
  private stamp: Int32Array; private tick0 = 0;

  constructor(
    readonly lanes: GraphLane[], readonly roads: RoadInfo[], readonly segments: RoadSegment[], readonly junctions: Junction[],
    readonly timing: SignalTiming, /** Things the map author should fix. Empty = all good. */ readonly problems: string[], /** Baked map: already checked. */ trusted = false,
  ) {
    for (const l of lanes) for (let i = 0; i + 1 < l.pts.length; i++) {
      const a = l.pts[i], b = l.pts[i + 1], id = this.segLane.length, B = this.bounds;
      this.segLane.push(l.id); this.segIdx.push(i);
      B.minX = Math.min(B.minX, a.x, b.x); B.maxX = Math.max(B.maxX, a.x, b.x); B.minZ = Math.min(B.minZ, a.z, b.z); B.maxZ = Math.max(B.maxZ, a.z, b.z);
      for (let cx = Math.floor(Math.min(a.x, b.x) / CELL); cx <= Math.floor(Math.max(a.x, b.x) / CELL); cx++)
        for (let cz = Math.floor(Math.min(a.z, b.z) / CELL); cz <= Math.floor(Math.max(a.z, b.z) / CELL); cz++) {
          const k = this.key(cx, cz); let c = this.cells.get(k); if (!c) this.cells.set(k, (c = [])); c.push(id);
        }
    }
    this.stamp = new Int32Array(this.segLane.length);
    for (const j of junctions) if (j.signal >= 0) {
      const g = this.groups.get(j.signal); if (g) g.phases = Math.max(g.phases, j.phases);
      else this.groups.set(j.signal, { phases: j.phases, offset: (j.signal * 0.61803) % 1 });
    }
    if (!trusted) this.problems.push(...this.check());
  }
  private key(cx: number, cz: number) { return (cx + 4096) * 8192 + cz + 4096; }

  // ---- lights
  tick(dt: number): void { this.time += dt; }
  private cycle(g: { phases: number; offset: number }) { const t = this.timing, per = t.go + t.slow + t.clear, C = per * g.phases, u = (((this.time + g.offset * C) % C) + C) % C; return { on: Math.floor(u / per), u: u % per, per }; }
  signal(group: number, phase: number): 'go' | 'slow' | 'stop' {
    const g = this.groups.get(group); if (!g || g.phases < 2) return 'go';
    const c = this.cycle(g); if (c.on !== phase) return 'stop';
    return c.u < this.timing.go ? 'go' : c.u < this.timing.go + this.timing.slow ? 'slow' : 'stop';
  }
  /** Seconds until this phase turns green (0 when it is green now). */
  untilGreen(group: number, phase: number): number {
    const g = this.groups.get(group); if (!g || g.phases < 2) return 0;
    const c = this.cycle(g); if (c.on === phase && c.u < this.timing.go) return 0;
    return (((phase - c.on + g.phases) % g.phases) || g.phases) * c.per - c.u;
  }

  // ---- geometry
  /** Position and direction at s metres along a lane. s is clamped. Writes into out, allocates nothing. */
  laneAt(lane: Lane, s: number, out: { pos: V3; dir: V3 }): void {
    const c = lane.cum, i = seek(c, s), a = lane.pts[i], b = lane.pts[i + 1], l = c[i + 1] - c[i] || 1, t = Math.min(1, Math.max(0, (s - c[i]) / l));
    out.pos.x = a.x + (b.x - a.x) * t; out.pos.y = a.y + (b.y - a.y) * t; out.pos.z = a.z + (b.z - a.z) * t;
    out.dir.x = (b.x - a.x) / l; out.dir.y = (b.y - a.y) / l; out.dir.z = (b.z - a.z) / l;
  }
  /** Nearest lane point. With a heading, lanes that run the other way count as further away. dist is measured on the ground plane. */
  nearestLane(p: V3, maxDist = 40, heading?: number, roadOnly = false): NearestLane | null {
    const out: NearestLane = { lane: this.lanes[0], s: 0, dist: 0 };
    return this.nearestInto(p, maxDist, out, heading, roadOnly) ? out : null;
  }
  nearestInto(p: V3, maxDist: number, out: NearestLane, heading?: number, roadOnly = false): boolean {
    if (!this.lanes.length) return false;
    const cx = Math.floor(p.x / CELL), cz = Math.floor(p.z / CELL), rings = Math.ceil(maxDist / CELL), stamp = ++this.tick0;
    let best = maxDist * maxDist, found = false;
    for (let r = 0; r <= rings; r++) {
      if (r > 1 && (r - 1) * CELL * ((r - 1) * CELL) > best) break;
      for (let x = cx - r; x <= cx + r; x++) for (let z = cz - r; z <= cz + r; z++) {
        if (Math.max(Math.abs(x - cx), Math.abs(z - cz)) !== r) continue;
        const cell = this.cells.get(this.key(x, z)); if (!cell) continue;
        for (let k = 0; k < cell.length; k++) {
          const id = cell[k]; if (this.stamp[id] === stamp) continue; this.stamp[id] = stamp;
          const lane = this.lanes[this.segLane[id]]; if (roadOnly && lane.kind !== 'road') continue;
          const i = this.segIdx[id], a = lane.pts[i], b = lane.pts[i + 1], dx = b.x - a.x, dz = b.z - a.z, l2 = dx * dx + dz * dz || 1e-9;
          const t = Math.min(1, Math.max(0, ((p.x - a.x) * dx + (p.z - a.z) * dz) / l2));
          const ex = p.x - a.x - dx * t, ez = p.z - a.z - dz * t, ey = (p.y - a.y - (b.y - a.y) * t) * 0.7, flat = ex * ex + ez * ez;
          let d = flat + ey * ey;
          if (heading !== undefined) { const m = 1 - (-Math.sin(heading) * dx - Math.cos(heading) * dz) / Math.sqrt(l2); d += m * m * 40; }
          if (d < best) { best = d; found = true; out.lane = lane; out.s = lane.cum[i] + (lane.cum[i + 1] - lane.cum[i]) * t; out.dist = Math.sqrt(flat); }
        }
      }
    }
    return found;
  }
  /** Safe place on a road near p. Faces along the lane; with `heading` it picks the lane that best matches it. */
  resetPoint(p: V3, heading?: number): { pos: V3; heading: number } {
    const n = this.nearestLane(p, 60, heading, true) ?? this.nearestLane(p, 4000, heading, true) ?? this.nearestLane(p, 4000);
    if (!n) return { pos: { ...p }, heading: heading ?? 0 };
    const o = { pos: { x: 0, y: 0, z: 0 }, dir: { x: 0, y: 0, z: 0 } }; this.laneAt(n.lane, Math.min(n.lane.len - 6, Math.max(6, n.s)), o);
    let h = headingXZ(o.dir.x, o.dir.z); if (heading !== undefined && Math.abs(wrap(heading - h)) > Math.PI / 2) h = wrap(h + Math.PI);
    return { pos: o.pos, heading: h };
  }

  // ---- finding a way
  /** Quickest way between two lanes (Dijkstra over driving time, lane changes allowed). ids starts with `from`; two neighbours in a row mean "change lane". */
  path(from: number, to: number, opts: { avoid?: (l: GraphLane) => boolean; fromS?: number; shortest?: boolean } = {}): LanePath | null {
    const n = this.lanes.length, cost = new Float64Array(n).fill(Infinity), came = new Int32Array(n).fill(-1), done = new Uint8Array(n);
    const heap: number[] = [], key = cost; // binary heap of lane ids ordered by cost
    const up = (i: number) => { while (i > 0) { const p = (i - 1) >> 1; if (key[heap[p]] <= key[heap[i]]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
    const down = (i: number) => { for (;;) { let c = 2 * i + 1; if (c >= heap.length) break; if (c + 1 < heap.length && key[heap[c + 1]] < key[heap[c]]) c++; if (key[heap[i]] <= key[heap[c]]) break; [heap[c], heap[i]] = [heap[i], heap[c]]; i = c; } };
    const w = (l: GraphLane) => (opts.shortest ? l.len : l.len / l.speed + (l.kind === 'turn' && l.turn !== 'straight' ? 1.5 : 0));
    cost[from] = 0; heap.push(from);
    while (heap.length) {
      const u = heap[0], last = heap.pop()!; if (heap.length) { heap[0] = last; down(0); }
      if (done[u]) continue; done[u] = 1; if (u === to) break;
      const l = this.lanes[u], leave = u === from ? w(l) * (1 - Math.min(1, (opts.fromS ?? 0) / l.len)) : w(l);
      const relax = (v: number, c: number) => { if (v < 0 || done[v] || (v !== to && opts.avoid?.(this.lanes[v]))) return; if (cost[u] + c < cost[v]) { cost[v] = cost[u] + c; came[v] = u; heap.push(v); up(heap.length - 1); } };
      for (const v of l.next) relax(v, leave);
      // a change of lane costs a moment, and needs some road to do it on
      if (l.len > 25) { relax(l.left, opts.shortest ? 4 : 1); relax(l.right, opts.shortest ? 4 : 1); }
    }
    if (from !== to && came[to] < 0) return null;
    const ids: number[] = []; for (let v = to; v >= 0; v = v === from ? -1 : came[v]) ids.push(v); ids.reverse();
    let length = 0, time = 0; for (let i = 0; i < ids.length; i++) { const l = this.lanes[ids[i]], nb = i + 1 < ids.length && (l.left === ids[i + 1] || l.right === ids[i + 1]); if (!nb) { length += l.len; time += l.len / l.speed; } }
    return { ids, length, time };
  }
  /** A smooth line along a path (for rivals, arrows on the map and task routes). Lane changes are blended over the middle of the road. */
  pathPoints(ids: readonly number[], spacing = 8): V3[] {
    const out: V3[] = [], o = { pos: { x: 0, y: 0, z: 0 }, dir: { x: 0, y: 0, z: 0 } };
    for (let i = 0; i < ids.length; i++) {
      const l = this.lanes[ids[i]]; let j = i; // run of neighbours = one stretch of road
      while (j + 1 < ids.length && (this.lanes[ids[j]].left === ids[j + 1] || this.lanes[ids[j]].right === ids[j + 1])) j++;
      const e = this.lanes[ids[j]], n = Math.max(1, Math.round(l.len / spacing));
      for (let k = 0; k < n; k++) {
        const t = k / n; this.laneAt(l, l.len * t, o); const p = { ...o.pos };
        if (e !== l) { this.laneAt(e, e.len * t, o); const u = Math.min(1, Math.max(0, (t - 0.15) / 0.7)), s = u * u * (3 - 2 * u); p.x += (o.pos.x - p.x) * s; p.y += (o.pos.y - p.y) * s; p.z += (o.pos.z - p.z) * s; }
        out.push(p);
      }
      i = j;
    }
    if (ids.length) out.push({ ...this.lanes[ids[ids.length - 1]].pts.at(-1)! });
    return out;
  }
  /** Lanes that can be reached from here (lane changes included). */
  reachable(from: number, backwards = false): Uint8Array {
    const seen = new Uint8Array(this.lanes.length), q = [from]; seen[from] = 1;
    while (q.length) { const l = this.lanes[q.pop()!]; for (const v of [...(backwards ? l.prev : l.next), l.left, l.right]) if (v >= 0 && !seen[v]) { seen[v] = 1; q.push(v); } }
    return seen;
  }
  private check(): string[] {
    const out: string[] = []; if (!this.lanes.length) return out;
    const f = this.reachable(0), b = this.reachable(0, true); let bad = 0, first = '';
    for (const l of this.lanes) if (!f[l.id] || !b[l.id]) { bad++; first ||= l.road; }
    if (bad) out.push(`${bad} lanes cannot be reached or left (first on road "${first}")`);
    for (const l of this.lanes) {
      if (!l.next.length) out.push(`lane ${l.id} on "${l.road}" leads nowhere (ends at ${l.pts.at(-1)!.x.toFixed(0)}, ${l.pts.at(-1)!.z.toFixed(0)})`);
      if (l.kind === 'road' && l.len < 12) out.push(`lane ${l.id} on "${l.road}" is only ${l.len.toFixed(1)} m long`);
    }
    return out;
  }
}
