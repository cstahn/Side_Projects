/**
 * TRACKS: where wheels have pressed two ruts into the open country. Only the lines; the terrain presses them into its fine mesh (Terrain.press), so there is no strip that lies on the ground.
 *   - along the dirt tracks between the districts (wilds-road.ts) and the ways on Reservoir Hill (hill-road.ts)
 *   - in the meadows from one spot to the next and out to the nearest track or road. meadows.ts marks its spots with a pool of moonlight (SPOT); a baked map keeps those lamps, so the lines are found again here
 * Nothing here has anything to do with driving.
 */
import type { LampDef } from '../core/contracts';
import type { V3 } from '../core/types';
import { FIRE, TRAIL } from './districts/hill-road';
import { WILDS } from './districts/wilds-road';
import { CELL, T0, type Rut, type Terrain } from './terrain';

/** The lamp of a meadow spot: colour, radius, height above the ground. */
export const SPOT = { color: 0x9ab0ee, radius: 24, up: 7 } as const;
interface P { x: number; z: number }
/** Half the distance between the wheels, and half the width of a rut, metres. */
const GAUGE = 0.86, HALF = 0.34;
const hash = (n: number): number => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
const wave = (x: number, seed: number): number => { const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f); return hash(i + seed * 57) * (1 - u) + hash(i + 1 + seed * 57) * u; };
const sm = (a: number, b: number, x: number): number => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** A smooth line through the points, one about every metre. */
function curve(p: readonly P[]): P[] {
  const o: P[] = []; for (let i = 0; i + 1 < p.length; i++) { const b = p[i], c = p[i + 1], a = p[i - 1] ?? b, d = p[i + 2] ?? c, l = Math.hypot(c.x - b.x, c.z - b.z), n = Math.max(1, Math.round(l)), la = Math.hypot(b.x - a.x, b.z - a.z) || l, ld = Math.hypot(d.x - c.x, d.z - c.z) || l; /* tangents as long as the shorter neighbour allows, so a long leg does not bulge */
    const t0 = Math.min(1, la / l), t1 = Math.min(1, ld / l), m = (q: 'x' | 'z'): [number, number] => [((c[q] - a[q]) / (la + l)) * l * t0 + (c[q] - b[q]) * (1 - t0), ((d[q] - b[q]) / (ld + l)) * l * t1 + (c[q] - b[q]) * (1 - t1)], mx = m('x'), mz = m('z');
    for (let k = 0; k < n; k++) { const t = k / n, t2 = t * t, t3 = t2 * t, h0 = 2 * t3 - 3 * t2 + 1, h1 = t3 - 2 * t2 + t, h2 = 3 * t2 - 2 * t3, h3 = t3 - t2; o.push({ x: b.x * h0 + mx[0] * h1 + c.x * h2 + mx[1] * h3, z: b.z * h0 + mz[0] * h1 + c.z * h2 + mz[1] * h3 }); } } o.push({ ...p[p.length - 1] }); return o;
}
/** Both ruts of a way. `a`, `z`: metres left free at its ends; `deep`: how worn it is. */
function pair(out: Rut[], way: readonly P[], seed: number, o: { a?: number; z?: number; deep?: number; fade?: number } = {}): void {
  const c = curve(way), at: number[] = [0]; for (let i = 1; i < c.length; i++) at.push(at[i - 1] + Math.hypot(c[i].x - c[i - 1].x, c[i].z - c[i - 1].z)); const L = at[at.length - 1], a = o.a ?? 0, z = L - (o.z ?? 0), fade = o.fade ?? 7, deep = o.deep ?? 1; if (z - a < 6) return;
  for (const side of [-1, 1]) {
    const raw: { x: number; z: number; nx: number; nz: number; s: number }[] = []; let px = 0, pz = 0;
    for (let i = 0; i < c.length; i++) { if (at[i] < a || at[i] > z) continue; const u = c[Math.max(0, i - 1)], v = c[Math.min(c.length - 1, i + 1)], l = Math.hypot(v.x - u.x, v.z - u.z) || 1, nx = -(v.z - u.z) / l, nz = (v.x - u.x) / l, off = side * GAUGE + (wave(at[i] / 6.5, seed * 2 + side) - 0.5) * 0.34, x = c[i].x + nx * off, q = c[i].z + nz * off; /* on straight pieces every second point will do */ if (raw.length && at[i] + 1 < z && Math.hypot(x - px, q - pz) < 1.7 && Math.abs((x - px) * nx + (q - pz) * nz) < 0.05) continue; raw.push({ x, z: q, nx, nz, s: at[i] }); px = x; pz = q; }
    // a point wherever the line crosses an edge of the land's triangles, so that every piece lies flat on one of them
    const p: typeof raw = []; for (let i = 0; i < raw.length; i++) { const A = raw[i], B = raw[i + 1]; p.push(A); if (!B) break; const cut: number[] = [], f = (g: number, h: number): void => { const lo = Math.min(g, h), hi = Math.max(g, h); for (let k = Math.ceil(lo + 1e-4); k < hi - 1e-4; k++) cut.push((k - g) / (h - g)); }, ax = (A.x - T0) / CELL, az = (A.z - T0) / CELL, bx = (B.x - T0) / CELL, bz = (B.z - T0) / CELL; f(ax, bx); f(az, bz); f(ax + az, bx + bz); cut.sort((m, n) => m - n); let was = 0; for (const t of cut) { if (t - was < 0.02 || t > 0.98) continue; was = t; const m = (q: 'x' | 'z' | 'nx' | 'nz' | 's'): number => A[q] + (B[q] - A[q]) * t; p.push({ x: m('x'), z: m('z'), nx: m('nx'), nz: m('nz'), s: m('s') }); } }
    if (p.length < 3) continue; const r: Rut = { x: new Float32Array(p.length), z: new Float32Array(p.length), nx: new Float32Array(p.length), nz: new Float32Array(p.length), k: new Float32Array(p.length), w: new Float32Array(p.length), red: p[0].z < -430 };
    p.forEach((q, i) => { const end = Math.min(sm(a, a + fade, q.s), sm(z, z - fade, q.s)); r.x[i] = q.x; r.z[i] = q.z; r.nx[i] = q.nx; r.nz[i] = q.nz; r.k[i] = end * deep * (0.34 + 0.56 * sm(0.12, 0.72, wave(q.s / 9, seed + 3) * 0.55 + wave(q.s / 2.3, seed + side * 9) * 0.45)); r.w[i] = HALF * (0.55 + 0.45 * end) * (0.82 + 0.42 * wave(q.s / 3.1, seed + side * 5)); }); out.push(r);
  }
}
/** Ruts through the meadows: from every spot to the nearest one before it, and from every second one to the nearest track or road. */
function meadowWays(T: Terrain, spots: readonly V3[], out: Rut[]): void {
  const O = { pos: { x: 0, y: 0, z: 0 }, dir: { x: 0, y: 0, z: 0 } }, E = { x: 0, y: 0, z: 0 }, gapAt = (x: number, z: number): number => T.roadGap[Math.round((z - T0) / CELL) * T.side + Math.round((x - T0) / CELL)];
  const ruts = (p: V3, q: V3, seed: number, open: boolean): void => {
    const L = Math.hypot(q.x - p.x, q.z - p.z), m = Math.max(3, Math.ceil(L / 4)), bow = Math.min(6, L * 0.09) * (Math.round(p.x) % 2 ? 1 : -1), line: P[] = []; if (L < 14) return; let y0 = p.y;
    for (let i = 0; i <= m; i++) { const t = i / m, c = Math.sin(t * Math.PI) * bow, x = p.x + (q.x - p.x) * t - ((q.z - p.z) / L) * c, z = p.z + (q.z - p.z) * t + ((q.x - p.x) / L) * c, y = T.groundY(x, z), gap = gapAt(x, z); if (!T.solidAt(x, z) || y < -0.4 || Math.abs(y - y0) > 2 || gap === 254 || gap < 2) break; y0 = y; line.push({ x, z }); }
    if (line.length * 4 > 12) pair(out, line, seed, { a: 2.5, z: open && line.length > m ? 2.5 : 0, deep: 0.8, fade: 9 });
  };
  spots.forEach((p, i) => {
    let best: V3 | null = null, d = 95; for (let k = 0; k < i; k++) { const l = Math.hypot(spots[k].x - p.x, spots[k].z - p.z); if (l < d) { d = l; best = spots[k]; } } if (best) ruts(p, best, 200 + i, true); if (i % 2) return;
    let to: V3 | null = null; d = 60; for (const w of WILDS) for (const q of w.pts) { const l = Math.hypot(q.x - p.x, q.z - p.z); if (l < d) { d = l; to = q; } } if (!to && T.graph) { E.x = p.x; E.y = p.y; E.z = p.z; const n = T.graph.nearestLane(E, 60, undefined, true); if (n) { T.graph.laneAt(n.lane, n.s, O); to = { ...O.pos }; } } if (to && Math.abs(to.y - p.y) < 6) ruts(p, to, 400 + i, false);
  });
}
/** All of them. `lamps` = the lamps of the map. */
export function wheelTracks(T: Terrain, lamps: readonly LampDef[]): Rut[] {
  const out: Rut[] = []; WILDS.forEach((w, i) => pair(out, w.pts, i + 1, w.id === 'wild-goat' ? { a: 2, z: 7 } : { a: 4, z: 4 })); pair(out, FIRE, 31, { a: 1, z: 2 }); pair(out, TRAIL, 32, { a: 1, z: 1 });
  meadowWays(T, lamps.filter((l) => l.color === SPOT.color && l.radius === SPOT.radius).map((l) => ({ x: l.x, y: l.y - SPOT.up, z: l.z })), out); return out;
}
