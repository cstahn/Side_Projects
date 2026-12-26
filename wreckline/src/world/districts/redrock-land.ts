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
import { mat, type Mat, type P2, type WorldBuilder } from '../builder';
import type { Terrain } from '../terrain';
import { CANYON } from './redrock-walls';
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
  out.forEach((c, i) => { const q = Math.max(2, Math.round(13 / step)), a = out[Math.max(0, i - q)], b = out[Math.min(out.length - 1, i + q)], l = Math.hypot(b.x - a.x, b.z - a.z) || 1; c.nx = (b.z - a.z) / l; c.nz = -(b.x - a.x) / l; }); return out;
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
  t.pad(MOTEL, (x) => padY(x), { blend: 7, surf: 'sand' }); t.surf(MOTEL, 'sand', { col: 0xae8259, col2: 0x86603f }); // swept by cars for fifty years: hardly a weed grows here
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
const rock = (c: number, c2: number): Mat => mat(c, { layer: 13, m: 8, col2: c2, gloss: 0.05 });
/** Beds of the canyon by absolute height, so the stripes run level round the whole valley: rust, ochre, buff, thin and dark shale between them. [thickness in metres, colour, pale veins] */
export const STRATA: readonly (readonly [number, number, number])[] = [[4.4, 0xa0613f, 0xc99a70], [2.2, 0x87513a, 0xb07c58], [5.2, 0xb57f55, 0xd6b083], [1.5, 0xcfb488, 0xe2cda6], [5.8, 0xa86a45, 0xcf9f74], [2.4, 0x8f5a40, 0xb88660], [4.6, 0xbd9062, 0xdcbd92], [1.4, 0x93604a, 0xb98a68]];
const ROUND = STRATA.reduce((q, l) => q + l[0], 0), stratum = (y: number): number => { let q = (((y + 3.1) % ROUND) + ROUND) % ROUND, i = 0; while (q >= STRATA[i][0]) { q -= STRATA[i][0]; i++; } return i; };
export const BEDS: Mat[] = STRATA.map(([, c, d]) => rock(c, d));
export const bed = (y: number): Mat => BEDS[stratum(y)];
const mixed = (a: number, c: number, t: number, k = 1): number => { let o = 0; for (const q of [16, 8, 0]) { const x = (a >> q) & 255, y = (c >> q) & 255; o |= Math.max(0, Math.min(255, Math.round((x + (y - x) * t) * k))) << q; } return o; };
/** The dust that lies on everything flat, the colour of the land around. */
const DUSTY = 0xb48a62;
/** Rows of a wall from foot to rim as shares of depth and height. Plain steps: for the quarry faces, and wherever something is built into the cliff (PLAIN). */
const TALL: [number, number][] = [[0, 0], [0.05, 0.13], [0.09, 0.3], [0.3, 0.34], [0.34, 0.5], [0.38, 0.64], [0.62, 0.68], [0.67, 0.84], [0.72, 0.985], [1, 1]], FACE: [number, number][] = [[0, 0], [0.35, 0.5], [0.6, 0.97], [1, 1]];
/** Railway portals, mine gate and the slopes under the gaps of the cliff road: middle x and z, reach in metres. The rock stays there as it was built round them. */
const PLAIN: readonly (readonly [number, number, number])[] = [[-120, -566, 17], [-120, -662, 17], [-307, -612, 20], [-350, -606, 27], [-6, -657, 27]];
/** Side gullies: where water comes down after a storm. Wall, x of the middle, half width, how far it has eaten into the rock. A cone of rubble lies under each of them (cones()). */
export const GULLIES: readonly { wall: string; x: number; hw: number; deep: number }[] = [{ wall: 'north', x: -556, hw: 10, deep: 8 }, { wall: 'north', x: -486, hw: 8, deep: 6 }, { wall: 'north', x: -246, hw: 11, deep: 9 }, { wall: 'north', x: 356, hw: 11, deep: 9 }, { wall: 'southw', x: -292, hw: 10, deep: 7 }, { wall: 'southw', x: -52, hw: 8, deep: 5 }, { wall: 'southe', x: 322, hw: 9, deep: 7 }, { wall: 'southe', x: 196, hw: 8, deep: 5 }];
export interface Shape { C: Col[]; /** For every column the points from the foot to the rim and one behind it, on the land. */ rows: V3[][]; /** 1 = open rock, 0 = something is built in here. */ calm: number[]; cut: boolean }
/**
 * The big shape of a wall: what is solid, and what tools/blender/map_canyon.py carves the picture from. Three cliffs with rubble slopes between them. No two places are alike:
 * every cliff and every slope has a noise of its own, so terraces grow out of the wall, run for a while and end, two cliffs join into one, buttresses stand out and gullies cut in.
 * The two lowest rows (up to about 3 m above the ground, all a car can reach) do not take part in this.
 */
export function wallShape(b: WorldBuilder, w: Wall, step?: number): Shape {
  const G = b.terrain ? (x: number, z: number): number => b.terrain!.groundY(x, z) : b.groundY; /* the bare land: slopes of rubble that lie against a wall come later */ const door = at(MINE, MINE_IN.from), C = columns(step ? { ...w, step } : w), cut = w.id.startsWith('bench'), prof = cut ? FACE : TALL, n = prof.length, rows: V3[][] = [], calm: number[] = [], dc = 6.5 / (step ?? w.step ?? 6.5), L = w.id.length, seed = L * 17 + w.id.charCodeAt(L - 1), gul = GULLIES.filter((g) => g.wall === w.id).map((g) => { let s = 0, d = 1e9; for (const c of C) if (Math.abs(c.x - g.x) < d) { d = Math.abs(c.x - g.x); s = c.s; } return { ...g, s }; });
  C.forEach((c, i) => {
    const e = Math.min(i, C.length - 1 - i) / dc, y0 = Math.min(G(c.x - c.nx * 1.5, c.z - c.nz * 1.5), G(c.x, c.z)) - 1.2, taper = cut ? Math.min(1, (e + 0.15) / 3) : 1, H = Math.max(1.6, c.rim - y0) * taper, end = Math.min(1, (e + 0.4) / 2.5), but = cut ? 0.5 : 1, D = c.depth, S = c.s; const row: V3[] = [], gate = w.id === 'north' && Math.abs((c.x - door.x) * -door.dz + (c.z - door.z) * door.dx) < 9.4 ? door.y + 8.3 : -99, N = (m: number, k: number): number => noise(S / m + k * 7.3, seed + k * 1.7);
    // plain steps
    const P = prof.map(([h, v], k): [number, number] => { const last = k === n - 1, j = last || k === 0 ? 0 : 1, wob = j * but * (noise(S * 0.085 + k * 0.4, k * 0.37 + L) * 2.4 + noise(S * 0.31, k * 1.3) * 0.9); return [Math.max(0, D * h + (cut ? wob * 0.35 : wob + 1.4 * j) * end), H * v + (last ? 0.25 : j * (cut ? 0.25 : 1.1) * noise(S * 0.13 + 9, k * 2.1) * Math.min(1, H / 14))]; });
    if (!cut) { // cliffs and slopes that go their own ways
      let plain = 0; for (const [x, z, r] of PLAIN) plain = Math.max(plain, 1 - sm(r, r + 16, Math.hypot(c.x - x, c.z - z))); const wild = (1 - plain) * sm(0, 4, e), lean = 0.10 * D, [d1, h1] = P[1];
      const q = [0.62 + 1.5 * N(52, 1) + 0.4 * N(17, 2), 0.72 + 1.5 * N(66, 3) + 0.4 * N(19, 4), 0.62 + 1.1 * N(58, 5) + 0.3 * N(15, 6)].map((x) => Math.max(0.02, x)), sq = q[0] + q[1] + q[2], W = q.map((x) => (x / sq) * (D - d1 - lean)), up = W.map((x) => Math.min(0.17 * H, x * (0.34 + 0.16 * N(31, 7)))), f = [0.42 + 0.34 * N(47, 8), 0.36 + 0.34 * N(39, 9), 0.3 + 0.24 * N(43, 10)].map((x) => Math.max(0.07, x)), sf = f[0] + f[1] + f[2], F = f.map((x) => (x / sf) * (H - h1 - up[0] - up[1] - up[2]));
      const out = 2.4 * N(38, 11) + 1.0 * N(14, 12), jag = (k: number): number => 0.8 * N(9, k) + 0.5 * N(23, k + 1), Q: [number, number][] = [P[0], P[1]]; let d = d1 + lean * 0.3, h = h1 + F[0]; const add = (o: number, y: number): void => { Q.push([o, y]); };
      add(d - out * 0.6 + jag(13), h); d += W[0]; h += up[0]; add(d - out * 0.7 + jag(14), h); d += lean * 0.18; add(d - out + jag(15), h + F[1] * 0.5); d += lean * 0.17; h += F[1]; add(d - out + jag(16), h); d += W[1]; h += up[1]; add(d - out * 0.8 + jag(17), h); d += lean * 0.18; add(d - out * 0.7 + jag(18), h + F[2] * 0.5); d += lean * 0.17; h += F[2]; add(Math.min(D - 0.5, d - out * 0.4 + jag(19)), Math.min(H - 0.2, h)); Q.push(P[n - 1]);
      for (const g of gul) { const t = Math.max(0, 1 - Math.abs(S - g.s) / g.hw); if (t > 0) Q.forEach((p, k) => { if (k < 2 || k === n - 1) return; const v = p[1] / H, o = t ** 1.15 * sm(0.12, 0.34, v) * (1 - sm(0.82, 1.02, v)); p[0] = Math.min(D - 0.6, p[0] + o * g.deep); p[1] -= o * 1.6 * (k < n - 2 ? 1 : 0.3); }); }
      Q.forEach((p, k) => { if (k < 2) return; P[k] = [Math.max(0, mix(P[k][0], p[0], wild)), mix(P[k][1], p[1], wild)]; if (k > 2 && P[k][1] < P[k - 1][1]) P[k][1] = P[k - 1][1]; });
    }
    for (const [d, y] of P) row.push({ x: c.x + c.nx * d, y: Math.max(gate, y0 + y), z: c.z + c.nz * d });
    // the cap: back over the jump of the land and into the ground behind it
    const bx = c.x + c.nx * (D + (cut ? 5 : 8.5)), bz = c.z + c.nz * (D + (cut ? 5 : 8.5)); row.push({ x: bx, y: Math.min(c.rim + 0.5, G(bx, bz) - 0.12, taper < 1 ? y0 + H + 0.4 : 999), z: bz }); rows.push(row); calm.push(gate > -90 ? 0 : end * taper);
  }); return { C, rows, calm, cut };
}
export function buildRock(b: WorldBuilder): void {
  for (const w of WALLS) {
    const { C, rows, calm, cut } = wallShape(b, w), vi: V3[] = [], idx: number[] = [], m = rows[0].length; for (const r of rows) vi.push(...r);
    for (let i = 0; i + 1 < rows.length; i++) for (let k = 0; k + 1 < m; k++) { const p = i * m + k; idx.push(p, p + m, p + m + 1, p, p + m + 1, p + 1); }
    stones(b, C, rows, calm);
    // cold light along the foot and the rim: the moon stands behind the north side, so its faces need the glow of the ground opposite
    if (!cut) for (let i = 3; i < C.length - 2; i += 5) { const c = C[i], k = (i / 5) | 0, warm = k % 4 === 2; b.lamp({ x: c.x - c.nx * 5, y: rows[i][0].y + 6, z: c.z - c.nz * 5, color: warm ? 0xffb27c : 0xa9b8e4, intensity: warm ? 0.7 : w.id === 'north' ? 0.72 : 0.4, radius: warm ? 20 : 25, halo: 0 }); if (w.id === 'north' && i % 2) b.lamp({ x: c.x + c.nx * c.depth * 0.6, y: c.rim, z: c.z + c.nz * c.depth * 0.6, color: 0xa9b8e4, intensity: 0.5, radius: 22, halo: 0 }); }
    // colliders in runs, so no single mesh is huge
    const run = 24; for (let i = 0; i + 1 < rows.length; i += run) { const e = Math.min(rows.length - 1, i + run), v = vi.slice(i * m, (e + 1) * m); b.mesh(v, idx.slice(i * (m - 1) * 6, e * (m - 1) * 6).map((k) => k - i * m), 'wall'); }
  }
  // what you see of them is carved in Blender from the same shape, much finer: tools/blender/map_canyon.py
  for (const [name, x, y, z] of CANYON) b.model(name, x, y, z);
  company(b);
}
/** The great rocks on the skyline (giants() in redrock-build.ts) stand at even distances. These make groups of two and three out of some of them and leave gaps between the others. On the cliff that ends the map, where no car gets. */
const COMPANY: readonly (readonly [name: string, x: number, z: number, heading: number, scale: number])[] = [['rr_butte_b', -246, -914, 0.7, 0.85], ['rr_fins', -404, -906, 0.25, 1.05], ['rr_butte_b', 262, -908, 2.6, 0.6], ['rr_fins', 118, -902, -0.35, 0.8], ['rr_fins', 556, -900, 0.15, 1.1], ['rr_butte_b', -548, -912, 4.1, 1.05], ['rr_butte_b', 716, -905, 5.2, 0.7]];
function company(b: WorldBuilder): void {
  const Y = b.groundY; for (const [n, x, z, h, s] of COMPANY) { const [rx, rz] = n === 'rr_fins' ? [52, 16] : [34, 27]; let y = Y(x, z); /* its foot goes down to the lowest ground under its rim */ for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2, u = Math.cos(a) * rx * s, v = Math.sin(a) * rz * s; y = Math.min(y, Math.max(Y(x, z) - 26, Y(x + u * Math.cos(h) + v * Math.sin(h), z - u * Math.sin(h) + v * Math.cos(h)))); } b.model(n, x, y - 1, z, h, { scale: s }); }
}
/** Stones that have come down: at most knee high, never where a wheel could tell the difference. Gone from 60 m on. */
function stones(b: WorldBuilder, C: Col[], rows: V3[][], calm: number[]): void {
  const last = C[C.length - 1].s; let i = 0; for (let s = 2, k = 0; s < last - 2; s += 2 + hash(k, 61) * 6, k++) {
    while (i < C.length - 2 && C[i + 1].s < s) i++; if (calm[i] < 0.9) continue; const a = C[i], c = C[i + 1], t = (s - a.s) / (c.s - a.s || 1), out = 0.1 + 1.5 * hash(k, 62) ** 2, R = 0.13 + 0.3 * hash(k, 63) ** 3 + (out < 0.5 ? 0.08 : 0), x = mix(rows[i][0].x, rows[i + 1][0].x, t) - a.nx * out, z = mix(rows[i][0].z, rows[i + 1][0].z, t) - a.nz * out, y = b.groundY(x, z) - 0.17, h = R * (0.9 + 0.5 * hash(k, 64)) + 0.12, m = BEDS[(k * 5) % BEDS.length], n = 5, w0 = hash(k, 65) * 6.28; b.chunkAt(x, z); const sk = b['sink']('world'), n0 = sk.n;
    const ring = Array.from({ length: n }, (_, j) => { const w = w0 - (j / n) * Math.PI * 2, r = R * (0.75 + 0.5 * hash(k * 7 + j, 66)), cx = Math.cos(w), cz = Math.sin(w); return b.vert(sk, x + cx * r * 1.25, y, z + cz * r, cx * 0.9, 0.42, cz * 0.9, (x + cx * r) / 3, y / 3 + j * 0.1, m, 0.5); }), top = [0, 1].map((e) => { const w = w0 + 1.3 + e * 3.1, r = R * 0.4; return b.vert(sk, x + Math.cos(w) * r, y + h * (e ? 1 : 0.85), z + Math.sin(w) * r, Math.cos(w) * 0.5, 0.86, Math.sin(w) * 0.5, x / 3 + e * 0.2, z / 3, m, 1); });
    const near = (j: number): number => { const w = w0 - (j / n) * Math.PI * 2; return Math.cos(w - w0 - 1.3) > Math.cos(w - w0 - 4.4) ? 0 : 1; }; for (let j = 0; j < n; j++) { const q = (j + 1) % n, p = near(j), o = near(q); b.tri(sk, ring[j], ring[q], top[p]); if (p !== o) b.tri(sk, ring[q], top[o], top[p]); } sk.near.push(n0, sk.n - 1, 3);
  }
}
