/**
 * The line of THE WRECKLINE: one closed smooth curve through the eight ring nodes of plan.ts, cut into eight named legs.
 * Every leg is its own road (own record times), but they meet without a kink because all of them are pieces of the same curve.
 */
import type { V3 } from '../../core/types';
import type { RoadGraphDef, RoadNodeDef, RoadPoint } from '../lanes';
import { RING } from './plan';

/** Between two nodes: shape points (x, z), heights as [share of the way, y], and how the leg is built. */
export interface Leg { id: string; name: string; from: string; to: string; via: [number, number][]; y: [number, number][]; lanes: number; laneWidth: number; median: number; shoulder: number; bank: number; speed: number }
const std = { lanes: 2, laneWidth: 4.6, median: 1.8, shoulder: 3.2, bank: 0.1, speed: 27 };
/** The shape points come from a small search for the widest bends through the eight fixed nodes: nowhere tighter than 255 m. */
export const LEGS: readonly Leg[] = [
  { id: 'ring-dockview', name: 'Dockview Stretch', from: 'rW', to: 'rNW', via: [[-487, -50], [-486, -175]], y: [[0.3, 2.6], [0.62, 7.4]], ...std },
  { id: 'ring-north', name: 'North Viaduct', from: 'rNW', to: 'rN', via: [[-218, -441], [-54, -434]], y: [[0.3, 12.2], [0.58, 15.6], [0.8, 14]], ...std },
  { id: 'ring-skyline', name: 'Skyline Viaduct', from: 'rN', to: 'rNE', via: [[113, -435], [142, -438]], y: [[0.3, 19.4], [0.62, 21]], ...std },
  { id: 'ring-eastbank', name: 'Eastbank Descent', from: 'rNE', to: 'rE', via: [[560, -93], [560, -34]], y: [[0.24, 26.4], [0.52, 22.4], [0.8, 18.8]], ...std },
  { id: 'ring-hillcut', name: 'Hillcut Tunnel', from: 'rE', to: 'rSE', via: [[557, 123], [558, 149]], y: [[0.3, 14.4], [0.6, 11], [0.84, 7.6]], ...std },
  { id: 'ring-south', name: 'Southbank Flyover', from: 'rSE', to: 'rS', via: [[282, 442], [218, 443]], y: [[0.25, 9.8], [0.48, 10.8], [0.76, 5.4]], ...std },
  { id: 'ring-rush', name: 'Rush Hour Mile', from: 'rS', to: 'rSW', via: [[-89, 459], [-196, 459]], y: [[0.3, 1.3], [0.7, 1]], ...std, lanes: 4, laneWidth: 4.2, bank: 0.06 },
  { id: 'ring-toll', name: 'Tollgate Straight', from: 'rSW', to: 'rW', via: [[-476, 192], [-480, 100]], y: [[0.35, 1], [0.7, 1]], ...std, bank: 0.06 },
];

/** Closed cubic spline through values f at closed positions s (total length T): curvature runs through every point without a jump. */
function closedSpline(s: number[], T: number, f: number[]): (i: number, u: number) => number {
  const n = s.length, h = s.map((v, i) => (i + 1 < n ? s[i + 1] : T) - v), M = new Array<number>(n).fill(0);
  for (let it = 0; it < 120; it++) for (let i = 0; i < n; i++) { const a = (i + n - 1) % n, b = (i + 1) % n; M[i] = (6 * ((f[b] - f[i]) / h[i] - (f[i] - f[a]) / h[a]) - h[a] * M[a] - h[i] * M[b]) / (2 * (h[a] + h[i])); }
  return (i, u) => { const l = h[i], v = l - u, j = (i + 1) % n; return (M[i] * v ** 3 + M[j] * u ** 3) / (6 * l) + (f[i] / l - (M[i] * l) / 6) * v + (f[j] / l - (M[j] * l) / 6) * u; };
}
/** The closed curve, about every `step` metres, one list per leg (ends included). */
export function legLines(step = 11): V3[][] {
  const K: { x: number; z: number; leg: number }[] = []; LEGS.forEach((l, i) => { K.push({ x: RING[i].x, z: RING[i].z, leg: i }); for (const [x, z] of l.via) K.push({ x, z, leg: i }); });
  const s: number[] = []; let T = 0; K.forEach((p, i) => { s.push(T); const q = K[(i + 1) % K.length]; T += Math.hypot(q.x - p.x, q.z - p.z); });
  const X = closedSpline(s, T, K.map((p) => p.x)), Z = closedSpline(s, T, K.map((p) => p.z)), out: V3[][] = LEGS.map(() => []);
  K.forEach((p, i) => { const l = (i + 1 < K.length ? s[i + 1] : T) - s[i], k = Math.max(1, Math.round(l / step)); for (let j = 0; j < k; j++) out[p.leg].push({ x: X(i, (j / k) * l), y: 0, z: Z(i, (j / k) * l) }); });
  out.forEach((l, i) => { const n = RING[(i + 1) % RING.length]; l.push({ x: n.x, y: n.y, z: n.z }); });
  // heights along the real length
  const len = out.map((l) => { let d = 0; for (let i = 1; i < l.length; i++) d += Math.hypot(l[i].x - l[i - 1].x, l[i].z - l[i - 1].z); return d; }), hs: number[] = [], hy: number[] = []; let at = 0; LEGS.forEach((l, i) => { hs.push(at); hy.push(RING[i].y); for (const [t, y] of l.y) { hs.push(at + t * len[i]); hy.push(y); } at += len[i]; });
  const Y = closedSpline(hs, at, hy); let S = 0; const y = (q: number): number => { let i = hs.length - 1; while (i > 0 && hs[i] > q) i--; return Y(i, q - hs[i]); };
  out.forEach((l, i) => { let d = S; l.forEach((p, k) => { if (k) d += Math.hypot(p.x - l[k - 1].x, p.z - l[k - 1].z); p.y = k === l.length - 1 ? RING[(i + 1) % RING.length].y : y(d); }); S += len[i]; }); return out;
}
/** Nodes where streets cross the ring get lights; the others are take-your-turn. */
const LIGHTS = new Set(['rW', 'rN', 'rE', 'rS']);
export function ringGraph(): RoadGraphDef {
  const lines = legLines(), nodes: RoadNodeDef[] = RING.map((n) => ({ id: n.id, x: n.x, z: n.z, y: n.y, signal: LIGHTS.has(n.id) }));
  return { nodes, roads: LEGS.map((l, i) => ({ id: l.id, name: l.name, district: 'glasshouse' as const, path: [l.from, ...lines[i].slice(1, -1).map((p): RoadPoint => ({ x: p.x, y: p.y, z: p.z })), l.to], lanes: l.lanes, laneWidth: l.laneWidth, median: l.median, shoulder: l.shoulder, bank: l.bank, speed: l.speed })) };
}
/** Ring polygon of the centre line, for "inside or outside?". */
export const ringOutline = (): [number, number][] => legLines(24).flatMap((l) => l.slice(0, -1).map((p) => [p.x, p.z] as [number, number]));
