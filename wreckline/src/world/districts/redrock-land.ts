/**
 * REDROCK, the land and the rock. Two halves that belong together:
 *   redrockLand(t)      reshapes the 4 m land grid: canyon floor, mesas, quarry steps, motel pad, tracks
 *   buildRock(b)        the cliffs in front of every step: faceted strata walls with ledges and their colliders
 *
 * A wall is a line of [x, z, rim height, depth] along its foot, running left to right for somebody in front of it. The land stays low
 * until the top line (foot + depth) and jumps there inside one cell; the wall's cap reaches 8 m back over that jump and hides it.
 */
import { gorgeLand } from './secrets';
import type { V3 } from '../../core/types';
import { mat, withMat, type Mat, type P2, type WorldBuilder } from '../builder';
import type { Terrain } from '../terrain';
import { BOWL, HAUL, MINE, MINE_IN, roadLine, TRACKS } from './redrock-roads';

export type WallPt = readonly [x: number, z: number, rim: number, depth: number];
export interface Wall { id: string; pts: readonly WallPt[]; /** Foot height; left out = the land in front. */ foot?: number; cut?: boolean; step?: number }
/** North wall of the canyon, from the west mouth to the quarry. Bays out behind the motel. */
const NORTH: WallPt[] = [[-642, -640, 38, 10], [-606, -639, 42.5, 18], [-560, -648, 45.5, 28], [-510, -647, 47, 34], [-462, -634, 48.5, 36], [-412, -619, 50.5, 36], [-360, -608, 52, 36], [-318, -607, 53.4, 36], [-268, -613, 54.6, 34], [-220, -627, 55.8, 30], [-170, -644, 57, 26], [-120, -655, 58.2, 24], [-62, -659, 59.8, 28], [-26, -657, 61, 34], [10, -655, 62, 38], [40, -662, 63, 38], [64, -678, 64, 30], [96, -692, 65, 22], [136, -697, 66.6, 21], [178, -695, 68.4, 25], [222, -686, 69.4, 30], [258, -664, 69.6, 38], [292, -640, 69, 44], [330, -632, 67.5, 46], [372, -626, 65, 42], [404, -606, 58, 32], [430, -583, 47, 20], [452, -570, 38, 10]];
/** Mesa between Arroyo Road and the Notch. Runs east to west along the canyon, corners into both roads. */
const SOUTHW: WallPt[] = [[-14, -458, 27, 8], [-2, -484, 38, 12], [8, -512, 46, 14], [15, -538, 50, 14], [4, -551, 51, 14], [-26, -556, 52, 16], [-75, -565, 55, 17], [-120, -567, 58, 17], [-165, -559, 57, 18], [-205, -543, 53, 20], [-258, -517, 49, 20], [-320, -507, 45, 20], [-380, -512, 42, 18], [-414, -505, 38, 14], [-427, -482, 33, 12], [-429, -452, 26, 9], [-428, -426, 18, 5]];
/** Mesa between the Notch and the road to the quarry gate. */
const SOUTHE: WallPt[] = [[424, -442, 34, 6], [421, -478, 41, 10], [410, -512, 45, 13], [384, -532, 47, 15], [340, -541, 49, 17], [290, -535, 50, 18], [232, -517, 50, 18], [172, -507, 49, 18], [112, -513, 48, 17], [84, -526, 47, 14], [68, -532, 46, 12], [56, -512, 43, 12], [46, -484, 36, 12], [35, -458, 26, 8]];
/** The three quarry faces, lowest first. */
export const BENCH: WallPt[][] = [
  [[553, -603, 42.3, 3.2], [600, -607, 42.3, 3.2], [636, -604, 42.4, 3.2], [660, -597, 43.4, 3]],
  [[532, -622, 50.3, 3.2], [560, -626, 50.3, 3.2], [600, -628, 50.3, 3.2], [640, -625, 50.4, 3.2], [676, -613, 51.4, 3]],
  [[508, -644, 59, 3.4], [545, -650, 58, 3.4], [590, -652, 57, 3.4], [630, -642, 55, 3.4], [656, -628, 53.4, 3]],
];
export const WALLS: Wall[] = [{ id: 'north', pts: NORTH, cut: true }, { id: 'southw', pts: SOUTHW, cut: true }, { id: 'southe', pts: SOUTHE, cut: true }, ...BENCH.map((pts, i) => ({ id: `bench${i}`, pts, step: 6 }))];

/** Places where the cliff road has no barrier: metres are found from x. `scree` = a slope of rubble to land on. */
export const GAPS = [{ id: 'west', x0: -370, x1: -332 }, { id: 'motel', x0: -26, x1: 14 }, { id: 'quarry', x0: 566, x1: 604 }] as const;
export const MOTEL: P2[] = [[52, -604], [78, -600], [120, -589], [180, -585], [240, -594], [256, -606], [250, -654], [222, -676], [178, -686], [136, -688], [98, -683], [70, -668], [52, -650]];
export const padY = (x: number): number => 23.35 + (x - 62) * 0.0128;

const sm = (a: number, b: number, x: number): number => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
const hash = (x: number, y: number): number => { let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
/** Smooth noise, about -1..1. */
export const noise = (x: number, y: number): number => { const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v); return mix(mix(hash(i, j), hash(i + 1, j), a), mix(hash(i, j + 1), hash(i + 1, j + 1), a), b) * 2 - 1; };

export interface Col { x: number; z: number; rim: number; depth: number; nx: number; nz: number; s: number }
/** Wall line cut into columns about `step` metres wide, with the direction into the rock. */
export function columns(w: Wall): Col[] {
  const out: Col[] = []; let s = 0; const P = w.pts, step = w.step ?? 6.5;
  for (let i = 0; i + 1 < P.length; i++) { const a = P[i], b = P[i + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(l / step)); for (let k = 0; k < n + (i === P.length - 2 ? 1 : 0); k++) { const t = k / n, g = (q: 0 | 1 | 2 | 3) => { const p0 = P[Math.max(0, i - 1)][q], p3 = P[Math.min(P.length - 1, i + 2)][q], t2 = t * t, t3 = t2 * t; return q > 1 ? mix(a[q], b[q], t) : 0.5 * (2 * a[q] + (b[q] - p0) * t + (2 * p0 - 5 * a[q] + 4 * b[q] - p3) * t2 + (3 * a[q] - p0 - 3 * b[q] + p3) * t3); }; out.push({ x: g(0), z: g(1), rim: g(2), depth: g(3), nx: 0, nz: 0, s: s + l * t }); } s += l; }
  out.forEach((c, i) => { const a = out[Math.max(0, i - 2)], b = out[Math.min(out.length - 1, i + 2)], l = Math.hypot(b.x - a.x, b.z - a.z) || 1; c.nx = (b.z - a.z) / l; c.nz = -(b.x - a.x) / l; }); return out;
}
const topLine = (w: Wall): V3[] => columns(w).map((c) => ({ x: c.x + c.nx * c.depth, y: c.rim, z: c.z + c.nz * c.depth }));

/** Nearest point of a line, fast: flat arrays, boxes round every eight pieces, and it starts looking where it found something last time. */
class Near {
  d = 0; y = 0; side = 0; private n: number; private X: Float64Array; private Y: Float64Array; private Z: Float64Array; private B: Float64Array; private last = 0; private best = 0;
  constructor(l: readonly V3[]) { const n = (this.n = l.length - 1); this.X = Float64Array.from(l, (p) => p.x); this.Y = Float64Array.from(l, (p) => p.y); this.Z = Float64Array.from(l, (p) => p.z); const m = Math.ceil(n / 8); this.B = new Float64Array(m * 4); for (let k = 0; k < m; k++) { let a = Infinity, b = -Infinity, c = Infinity, d = -Infinity; for (let i = k * 8; i <= Math.min(n, k * 8 + 8); i++) { a = Math.min(a, l[i].x); b = Math.max(b, l[i].x); c = Math.min(c, l[i].z); d = Math.max(d, l[i].z); } this.B.set([a, b, c, d], k * 4); } }
  private block(k: number, x: number, z: number): void {
    const { X, Y, Z } = this; for (let i = k * 8, e = Math.min(this.n, i + 8); i < e; i++) { const ax = X[i], az = Z[i], dx = X[i + 1] - ax, dz = Z[i + 1] - az; let t = ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1e-9); t = t < 0 ? 0 : t > 1 ? 1 : t; const ex = x - ax - dx * t, ez = z - az - dz * t, d = ex * ex + ez * ez; if (d < this.best) { this.best = d; this.last = k; this.y = Y[i] + (Y[i + 1] - Y[i]) * t; this.side = dx * ez - dz * ex > 0 ? 1 : -1; } }
  }
  /** Fills d, y and side. Nothing nearer than `max`: d stays `max`. */
  at(x: number, z: number, max = 1e6): number {
    const B = this.B, m = B.length / 4, was = this.last; this.best = max * max; this.block(was, x, z);
    for (let k = 0; k < m; k++) { if (k === was) continue; const j = k * 4, dx = x < B[j] ? B[j] - x : x > B[j + 1] ? x - B[j + 1] : 0, dz = z < B[j + 2] ? B[j + 2] - z : z > B[j + 3] ? z - B[j + 3] : 0; if (dx * dx + dz * dz < this.best) this.block(k, x, z); } return (this.d = Math.sqrt(this.best));
  }
}
/** Inside test for big outlines: the crossings of every grid row are worked out once. */
class Area {
  private rows = new Map<number, Float64Array>(); private z = NaN; private row: Float64Array = new Float64Array(0); readonly box = { a: Infinity, b: -Infinity, c: Infinity, d: -Infinity };
  constructor(private p: readonly P2[]) { for (const [x, z] of p) { this.box.a = Math.min(this.box.a, x); this.box.b = Math.max(this.box.b, x); this.box.c = Math.min(this.box.c, z); this.box.d = Math.max(this.box.d, z); } }
  has(x: number, z: number): boolean {
    const o = this.box; if (x < o.a || x > o.b || z < o.c || z > o.d) return false;
    if (z !== this.z) { let r = this.rows.get(z); if (!r) { const q: number[] = [], p = this.p; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const a = p[i], b = p[j]; if (a[1] > z !== b[1] > z) q.push(((b[0] - a[0]) * (z - a[1])) / (b[1] - a[1]) + a[0]); } this.rows.set(z, (r = Float64Array.from(q))); } this.z = z; this.row = r; }
    let c = false; for (let i = 0; i < this.row.length; i++) if (x < this.row[i]) c = !c; return c;
  }
}
const thin = (l: readonly V3[], k: number): V3[] => l.filter((_, i) => i % k === 0 || i === l.length - 1);
export function redrockLand(t: Terrain): void {
  const g = t.graph, N = topLine(WALLS[0]), W = topLine(WALLS[1]), E = topLine(WALLS[2]), xz = (l: V3[]): P2[] => l.map((p) => [p.x, p.z]);
  // everything between the top lines, with the basin in the west and the ways out
  const lowP: P2[] = [...xz(N), [470, -548], [462, -505], [456, -462], [452, -436], [428, -430], ...xz(E), [33, -444], [-18, -444], ...xz(W), [-420, -412], [-412, -360], [-420, -336], [-560, -336], [-660, -334], [-742, -336], [-748, -420], [-738, -500], [-716, -512], [-690, -548]], low = new Area(lowP), lowEdge = new Near(thin([...lowP, lowP[0]].map(([x, z]) => ({ x, y: 0, z })), 2));
  const mesaW = new Area([...xz(W), [-400, -400], [-300, -350], [-100, -350], [10, -420]]), mesaE = new Area([...xz(E), [60, -430], [120, -370], [350, -350], [430, -420]]);
  const canyon = new Near(roadLine(g, 'rk_canyon')), cliff = new Near(roadLine(g, 'rk_cliff')), notch = new Near(roadLine(g, 'rk_notch')), arroyo = new Near(roadLine(g, 'rk_arroyo')), nN = new Near(N), nW = new Near(W), nE = new Near(E), haul = new Near(HAUL), bench = BENCH.map((_, i) => { const l = topLine(WALLS[3 + i]); return { l: new Near(l), a: l[0].x - 1, b: l[l.length - 1].x + 3 }; });
  /** Rim height near a point, as a soft mean of the wall tops around it, so corners do not crease. */
  const soft = (l: V3[]) => { const p = Float64Array.from(thin(l, 4).flatMap((q) => [q.x, q.y, q.z])); return (x: number, z: number): number => { let a = 0, w = 0; for (let i = 0; i < p.length; i += 3) { const dx = p[i] - x, dz = p[i + 2] - z, q = dx * dx + dz * dz + 4, k = 1 / (q * Math.sqrt(q)); a += p[i + 1] * k; w += k; } return a / w; }; }, rimN = soft(N), rimW = soft(W), rimE = soft(E);
  const lowY = (x: number, z: number): number => { let d = canyon.at(x, z), y = canyon.y; if (x > -40 && x < 110 && z > -600 && notch.at(x, z, d) < d) { d = notch.d; y = notch.y; } if (x < -360 && x > -540 && z > -610 && arroyo.at(x, z, d) < d) { d = arroyo.d; y = arroyo.y; } const away = sm(16, 40, d); if (away <= 0) return y - 0.9; const west = sm(-430, -560, x); return y - 0.9 + away * (noise(x * 0.045, z * 0.045) * (0.7 + west * 1.6) + west * 0.8); };
  t.shape((x, z, y) => {
    if (low.has(x, z)) return lowY(x, z);
    const west = x < 14 && mesaW.has(x, z), east = !west && x > 30 && mesaE.has(x, z);
    if (west || east) { const d = (west ? nW : nE).at(x, z, 84); if (d >= 84) return y; const rim = (west ? rimW : rimE)(x, z) + 1.8 * noise(x * 0.03, z * 0.03) * sm(8, 24, d) + 5 * sm(14, 40, d) * Math.max(0, noise(x * 0.021 + 7, z * 0.021)); return mix(rim, y, sm(20, 84, d)); }
    let hs = 0; if (x > 380 && x < 722 && z < -548 && z > -735) { const hd = haul.at(x, z); hs = x < 575 ? haul.side : 0; // wedge between the end of the north wall and the haul ramp; east of the ramp's foot it is all yard
      if (hs > 0) return mix(haul.y, Math.max(haul.y, rimN(x, z)), sm(8, 9 + nN.at(x, z), hd)); }
    // quarry yard and its steps
    if (x > 462 && x < 722 && z > -668 && z < -390 && hs <= 0) {
      let k = -1; if (z < -590) for (let i = 0; i < 3; i++) { const q = bench[i]; if (x < q.a || x > q.b) continue; q.l.at(x, z); if (q.l.side < 0) k = i; }
      const yard = 35.3 + noise(x * 0.06, z * 0.06) * 0.25, h = k >= 0 ? (k === 0 ? 42.3 : k === 1 ? 50.3 : mix(59, 53.4, sm(508, 656, x))) : x > 610 ? (cliff.at(x, z), 0) : yard;
      return mix(mix(k < 0 && x > 610 ? Math.max(yard, cliff.y - 0.6 - 0.72 * Math.max(0, cliff.d - 12)) : h, y, sm(-424, -392, z)), Math.max(y, 29), sm(486, 462, x));
    }
    if (x > -800 && (z < -548 || x > 600)) { // the high side: a shelf from the rim to the cliff road, then slopes up to the mesas behind it
      const d = cliff.at(x, z, 200); if (d >= 200) return y; const cy = cliff.y, shelf = cliff.side > 0 ? sm(-690, -620, x) * sm(560, 520, x) : 0, k = mix(Math.max(0, d - 13) * 0.72, Math.max(0, d - 24) * 0.05, shelf); return mix(Math.min(cy + k, Math.max(cy - k, y)), y, sm(120, 200, d));
    }
    if (z < -600) return y; const d = lowEdge.at(x, z, 48); return d < 48 ? mix(lowY(x, z), y, sm(0, 48, d)) : y;
  }, { minX: -1000, maxX: 860, minZ: -1000, maxZ: -330 });
  t.pad(MOTEL, (x) => padY(x), { blend: 7, surf: 'sand' });
  gorgeLand(t); for (const k of TRACKS) t.path(k.pts, k.hw, { blend: k.id === 'river' ? 9 : k.id === 'haul' ? 8 : 7, surf: k.surface });
  // the way into the mine and out of it; between the portals the tunnel is on its own
  const s = arc(MINE); t.path(MINE.filter((_, i) => s[i] <= MINE_IN.from + 4), 7, { blend: 8, surf: 'dirt' }); t.path(MINE.filter((_, i) => s[i] >= MINE_IN.to - 4), 7, { blend: 7, surf: 'dirt' });
  t.hole(quadAt(MINE, MINE_IN.from + 1, MINE_IN.from + 30, 11)); t.hole(quadAt(MINE, MINE_IN.to - 26, MINE_IN.to - 1, 10));
  t.floor(ellipse(BOWL.x, BOWL.z, BOWL.rx + BOWL.bank + 6, BOWL.rz + BOWL.bank + 6, 40), BOWL.rim - 0.4); // only whole 4 m cells go: 6 m out, or what is left sticks through the bank (the walkway hides the edge)
  // no land may look through the cliffs
  for (const w of WALLS) if (w.cut) { const c = columns(w).filter((k) => k.depth > 9); if (c.length > 2) t.hole([...c.map((k) => [k.x + k.nx * 4.5, k.z + k.nz * 4.5] as P2), ...c.reverse().map((k) => [k.x + k.nx * (k.depth + 1), k.z + k.nz * (k.depth + 1)] as P2)]); }
  const land = { raised: false } as const; t.road('rk_canyon', { blend: 10, flat: 3, ...land }); t.road('rk_cliff', { blend: 9, flat: 5, ...land }); t.road('rk_notch', { blend: 8, flat: 2, ...land }); t.road('rk_quarry', { blend: 16, flat: 5, ...land }); t.road('rk_arroyo', { blend: 14, flat: 4, ...land });
}
export const arc = (p: readonly V3[]): number[] => { const s = [0]; for (let i = 1; i < p.length; i++) s.push(s[i - 1] + Math.hypot(p[i].x - p[i - 1].x, p[i].z - p[i - 1].z)); return s; };
export const ellipse = (x: number, z: number, rx: number, rz: number, n: number): P2[] => Array.from({ length: n }, (_, i) => [x + Math.cos((-i / n) * Math.PI * 2) * rx, z + Math.sin((-i / n) * Math.PI * 2) * rz] as P2);
/** Strip of a line between two distances, `hw` to each side. */
export function quadAt(l: readonly V3[], s0: number, s1: number, hw: number): P2[] {
  const L: P2[] = [], R: P2[] = [], n = Math.max(1, Math.round((s1 - s0) / 5)); for (let i = 0; i <= n; i++) { const a = at(l, s0 + ((s1 - s0) * i) / n); L.push([a.x - a.dz * -hw, a.z + a.dx * -hw]); R.push([a.x - a.dz * hw, a.z + a.dx * hw]); } return [...R, ...L.reverse()];
}
export function at(l: readonly V3[], s: number): V3 & { dx: number; dz: number; slope: number } {
  let i = 0, r = s; for (; i < l.length - 2; i++) { const k = Math.hypot(l[i + 1].x - l[i].x, l[i + 1].z - l[i].z); if (r <= k) break; r -= k; }
  const a = l[i], b = l[i + 1], k = Math.hypot(b.x - a.x, b.z - a.z) || 1, t = r / k; return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t, dx: (b.x - a.x) / k, dz: (b.z - a.z) / k, slope: (b.y - a.y) / k };
}

// ------------------------------------------------------------------ cliffs
const rock = (c: number, c2: number): Mat => mat(c, { layer: 13, m: 9, col2: c2, gloss: 0.05 });
/** Beds of the canyon by absolute height, so the stripes run level round the whole valley. */
export const BEDS: Mat[] = [rock(0x92503f, 0xc27a56), rock(0xb8654a, 0xe09a68), rock(0xa05440, 0xcc8458), rock(0xc67c56, 0xf0b884), rock(0x884648, 0xb46c52), rock(0xb4624c, 0xda9068), rock(0xd49468, 0xf6c896)];
export const bed = (y: number): Mat => BEDS[((Math.floor((y + 1.5) / 4.6) % 7) + 7) % 7];
/** Foot, faces and ledges as fractions of depth and height. */
const TALL: [number, number][] = [[0, 0], [0.05, 0.13], [0.09, 0.3], [0.3, 0.34], [0.34, 0.5], [0.38, 0.64], [0.62, 0.68], [0.67, 0.84], [0.72, 0.985], [1, 1]], SHORT: [number, number][] = [[0, 0], [0.12, 0.3], [0.2, 0.62], [0.55, 0.68], [0.68, 0.985], [1, 1]], FACE: [number, number][] = [[0, 0], [0.35, 0.5], [0.6, 0.97], [1, 1]];
export function buildRock(b: WorldBuilder): void {
  for (const w of WALLS) {
    const door = at(MINE, MINE_IN.from), C = columns(w), prof = w.id.startsWith('bench') ? FACE : C.some((c) => c.depth > 15) ? TALL : SHORT, rows: V3[][] = [], n = prof.length, cut = w.id.startsWith('bench');
    C.forEach((c, i) => {
      const y0 = Math.min(b.groundY(c.x - c.nx * 1.5, c.z - c.nz * 1.5), b.groundY(c.x, c.z)) - 1.2, taper = cut ? Math.min(1, (Math.min(i, C.length - 1 - i) + 0.15) / 3) : 1, H = Math.max(1.6, c.rim - y0) * taper, end = Math.min(1, (Math.min(i, C.length - 1 - i) + 0.4) / 2.5), but = cut ? 0.5 : 1; const row: V3[] = [];
      prof.forEach(([h, v], k) => {
        const last = k === n - 1, gate = w.id === 'north' && Math.abs((c.x - door.x) * -door.dz + (c.z - door.z) * door.dx) < 9.4 ? door.y + 8.3 : -99, j = last || k === 0 ? 0 : 1, wob = j * but * (noise(c.s * 0.085 + k * 0.4, k * 0.37 + w.id.length) * 2.4 + noise(c.s * 0.31, k * 1.3) * 0.9), d = Math.max(0, c.depth * h + (cut ? wob * 0.35 : wob + 1.4 * j) * end), vy = last ? 0.25 : j * (cut ? 0.25 : 1.1) * noise(c.s * 0.13 + 9, k * 2.1) * Math.min(1, H / 14); row.push({ x: c.x + c.nx * d, y: Math.max(gate, y0 + H * v + vy), z: c.z + c.nz * d });
      });
      // the cap: back over the jump of the land and into the ground behind it
      const bx = c.x + c.nx * (c.depth + (cut ? 5 : 8.5)), bz = c.z + c.nz * (c.depth + (cut ? 5 : 8.5)); row.push({ x: bx, y: Math.min(c.rim + 0.5, b.groundY(bx, bz) - 0.12, taper < 1 ? y0 + H + 0.4 : 999), z: bz }); rows.push(row);
    });
    const vi: V3[] = [], idx: number[] = [], m = n + 1; for (const r of rows) vi.push(...r);
    for (let i = 0; i + 1 < rows.length; i++) {
      const A = rows[i], B = rows[i + 1], u0 = C[i].s / 9, u1 = C[i + 1].s / 9; b.chunkAt((A[0].x + B[0].x) / 2, (A[0].z + B[0].z) / 2);
      for (let k = 0; k + 1 < m; k++) {
        const flat = k + 1 < m && Math.abs(A[k + 1].y - A[k].y) < 0.55 * Math.hypot(A[k + 1].x - A[k].x, A[k + 1].z - A[k].z), y = (A[k].y + B[k + 1].y) / 2, mt = k >= n - 1 ? CAP : flat ? LEDGE : withMat(bed(y), {}), lo = k === 0 ? 0.5 : flat ? 0.75 : 0.85;
        if (flat) b.quad(A[k], B[k], B[k + 1], A[k + 1], mt, A[k].x / 7, A[k].z / 7, B[k + 1].x / 7, B[k + 1].z / 7, 1, 0.55); else b.quad(A[k], B[k], B[k + 1], A[k + 1], mt, u0, A[k].y / 9, u1, B[k + 1].y / 9, lo, 1);
        const p = i * m + k; idx.push(p, p + m, p + m + 1, p, p + m + 1, p + 1);
      }
    }
    // cold light along the foot and the rim: the moon stands behind the north side, so its faces need the glow of the ground opposite
    if (!cut) for (let i = 3; i < C.length - 2; i += 5) { const c = C[i], k = (i / 5) | 0, warm = k % 4 === 2; b.lamp({ x: c.x - c.nx * 5, y: rows[i][0].y + 6, z: c.z - c.nz * 5, color: warm ? 0xff9a58 : 0x8fa6ff, intensity: warm ? 0.85 : w.id === 'north' ? 0.72 : 0.4, radius: warm ? 20 : 25, halo: 0 }); if (w.id === 'north' && i % 2) b.lamp({ x: c.x + c.nx * c.depth * 0.6, y: c.rim, z: c.z + c.nz * c.depth * 0.6, color: 0x8fa6ff, intensity: 0.5, radius: 22, halo: 0 }); }
    // colliders in runs, so no single mesh is huge
    const run = 24; for (let i = 0; i + 1 < rows.length; i += run) { const e = Math.min(rows.length - 1, i + run), v = vi.slice(i * m, (e + 1) * m); b.mesh(v, idx.slice(i * (m - 1) * 6, e * (m - 1) * 6).map((k) => k - i * m), 'wall'); }
  }
}
const LEDGE = mat(0xc88a64, { layer: 14, m: 7, col2: 0x7a4a3c, gloss: 0.04 }), CAP = mat(0xa87054, { layer: 14, m: 7, col2: 0x6c4438, gloss: 0.04 });
