/**
 * TERRAIN: the land of Splinter Bay. baseHeight() from plan.ts, reshaped by districts, bent to meet every road.
 *
 * FOR DISTRICT BUILDERS ---------------------------------------------------------------------------------------------------
 * Give your DistrictModule the optional hook  `land?(t: Terrain): void`. All land() hooks run before any build(). In it:
 *
 *   t.shape((x, z, y) => newY, rect?)          free reshaping. In order, before pads and roads. rect limits where it is asked.
 *   t.pad(poly, y | (x, z) => y, { blend: 12, surf })   flat place that blends out over `blend` metres. Roads win over pads.
 *   t.path(points, halfWidth, { blend, surf }) land for a track (drawn as bare earth that frays out into the grass) that is not in the lane graph (dirt cuts, arroyos). Point y = its height, always lifted or cut to it.
 *   t.floor(poly, y?)                          "I draw AND collide this myself". Land is neither drawn nor collided inside.
 *                                              y (number or function) = the land around it meets that height. Left out = normal land height.
 *   t.hole(poly)                               the same, without touching heights (tunnel mouths). Cells are 4 m: hide the rim.
 *   t.dry(poly)                                no sea in here. The water sheet at y = -2 shows wherever land is lower than that and inside floors
 *                                              and holes; say dry for docks, cellars and subways. Other water: b.water(poly, y) in build() (cars splash).
 *   t.surf(poly | (x, z) => boolean, 'rock'|'sand'|'dirt'|'grass'|'concrete'|'asphalt', { col, col2, rect })   material by hand.
 *                                              Automatic otherwise: steeper than about 38 degrees = strata rock, the rest by region. Borders are blended when drawn (LAND in midnight.ts).
 *   t.road(roadId, { blend, raised, flat })    per road. raised: true = never lift the land to it (viaduct), false = always.
 *
 *   t.graph                                    the joined LaneGraph of the whole map (segments, junctions)
 *
 * In build(b, graph, r):
 *   b.groundY(x, z)                   land + roads + every b.ground() patch. Ready to use from the first line.
 *   b.terrain.raisedRanges(segment)   [[s0, s1], ...] metres along segment.pts where the road stands free above the land:
 *                                     build deck(...) there. Everywhere else just draw the ribbon.
 *   b.terrain.normal(x, z, out)       slope of the land.
 *
 * HOW LAND MEETS ROADS
 *  - Land equals the road height (with banking) over halfWidth + 6 m, then blends out over 12 to 40 m depending on the difference.
 *    Cuttings and embankments come by themselves. Where two roads are near each other the nearer one wins.
 *  - A road more than about 5 m above the land is a bridge: the land stays low.
 *  - THE LAND COLLIDER CARRIES THE ROAD SURFACE where land meets the road. Do not add colliders for those ribbons.
 *    The drawn land lies a little lower than the road, so ribbons at road height never flicker.
 *  - Tunnels: let the road cut the land, then put a lid on it (see the tunnel in districts/ring.ts).
 *
 * WHEEL TRACKS: the two dark lines on every dirt track are pressed into the fine mesh itself (tracks, press()): triangles that lie exactly on the land, with the land's own look, only darker and barer
 * towards their middle. So they have no edge, and cost no draw call. Which lines: tracks.ts.
 *
 * Where the mountains outside the map begin (range.ts) the land stays solid but is no longer drawn (veiled).
 *
 * WHAT IT IS: 4 m grid over 2240 x 2240 m, 160 m chunks, 3 levels of detail (4, 8, 16 m) with skirts, one draw call per chunk,
 * one Rapier heightfield per chunk (a triangle mesh where there are holes). groundY() is a few array reads.
 */
import * as THREE from 'three';
import type { ColliderDesc } from '@dimforge/rapier3d-compat';
import type { Game, IPhysics, SurfaceKind } from '../core/contracts';
import type { V3 } from '../core/types';
import { Gullies } from './gullies';
import { Kind } from '../render/kinds';
import type { LaneGraph, RoadSegment } from './lanes';
import { baseHeight, coastZ, SEA_Y } from './districts/plan';
import { hidden } from './range';
import { letGo, letGoSoon } from '../render/free';
import { ranges, type Cut } from '../render/cut';

type P2 = readonly [number, number];
type Rect = { minX: number; maxX: number; minZ: number; maxZ: number };
/** Points may carry banking: `b` = rise per metre to the right. */
type Pt = V3 & { b?: number };
export type Surf = 'rock' | 'sand' | 'dirt' | 'grass' | 'concrete' | 'asphalt';
export interface RoadOpts { /** Metres from the flat strip to untouched land. */ blend?: number; /** true = always a bridge, false = always on land. */ raised?: boolean; /** Flat strip outside the asphalt, default 6. */ flat?: number }

/** Grid: CELL metres, CH cells per chunk, NC chunks per side, N points per side. */
export const CELL = 4; const CH = 40, NC = 14, N = CH * NC + 1, M = N - 1; export const T0 = -(CH * NC * CELL) / 2;
const FLAT = 6, RAISE = 5.2;
export const TERRAIN_BOUNDS: Rect = { minX: T0, maxX: -T0, minZ: T0, maxZ: -T0 };
/** Distance to the chunk's box where the 4 m and the 8 m mesh end, and where chunks stop being drawn. */
const LOD: readonly number[] = [115, 270, 600, 1350]; /** But not those that reach higher than this: they are the skyline, and without them one looks into the hollow mountains behind (horizon.ts, rim). */ const PEAK = 32;

const sm = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const inside = (p: readonly P2[], x: number, z: number): boolean => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const a = p[i], b = p[j]; if (a[1] > z !== b[1] > z && x < ((b[0] - a[0]) * (z - a[1])) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
const pieceDist = (ax: number, az: number, bx: number, bz: number, x: number, z: number): number => { const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(x - ax - dx * t, z - az - dz * t); };
const edgeDist = (p: readonly P2[], x: number, z: number): number => { let m = Infinity; for (let i = 0, j = p.length - 1; i < p.length; j = i++) m = Math.min(m, pieceDist(p[j][0], p[j][1], p[i][0], p[i][1], x, z)); return m; };
const lineDist = (p: readonly V3[], x: number, z: number): number => { let m = Infinity; for (let i = 1; i < p.length; i++) m = Math.min(m, pieceDist(p[i - 1].x, p[i - 1].z, p[i].x, p[i].z, x, z)); return m; };
const boxOf = (p: readonly P2[], grow = 0): Rect => { const r = { minX: Infinity, maxX: -Infinity, minZ: Infinity, maxZ: -Infinity }; for (const [x, z] of p) { r.minX = Math.min(r.minX, x - grow); r.maxX = Math.max(r.maxX, x + grow); r.minZ = Math.min(r.minZ, z - grow); r.maxZ = Math.max(r.maxZ, z + grow); } return r; };
const lim = (v: number, m = M) => (v < 0 ? 0 : v > m ? m : v);
/** Cell column or row of a coordinate. */
const cellOf = (v: number) => lim(Math.floor((v - T0) / CELL), M - 1);

interface Pad { p: readonly P2[]; y: (x: number, z: number) => number; blend: number; floor: boolean }
interface Line { pts: readonly Pt[]; hw: number; o: RoadOpts; road: boolean }
interface Paint { hit: (x: number, z: number) => boolean; box: Rect; surf: number; col?: number; col2?: number }

// ------------------------------------------------------------------ how it looks
const SURFS: Surf[] = ['rock', 'sand', 'dirt', 'grass', 'concrete', 'asphalt'];
/** texture layer, metres per repeat, gloss */
const TEX: Record<Surf, [number, number, number]> = { rock: [13, 9, 0.1], sand: [14, 7, 0.06], dirt: [14, 7, 0.05], grass: [15, 7, 0.03], concrete: [3, 5, 0.25], asphalt: [1, 8, 0.3] };
const PHYS: Record<Surf, SurfaceKind> = { rock: 'dirt', sand: 'sand', dirt: 'dirt', grass: 'grass', concrete: 'concrete', asphalt: 'asphalt' };
type Pair = [number, number];
interface Tone { rock: Pair; sand: Pair; dirt: Pair; grass: Pair; concrete: Pair; asphalt: Pair; auto: Surf }
const hard = { concrete: [0x8e8c86, 0x5c5a56] as Pair, asphalt: [0x4c4c4d, 0x262627] as Pair };
/** Real colours of dry southern land, by region: [colour, second colour]. grass = [the earth between, the green]; how much of the green has turned to straw is decided in the shader (LAND in midnight.ts). */
const TONES: Tone[] = [
  /* city  */ { rock: [0x827562, 0x9e8e74], sand: [0xb39d7c, 0x84705a], dirt: [0x8a745a, 0x5e4e3e], grass: [0x86705a, 0x606a3c], auto: 'grass', ...hard },
  /* west  */ { rock: [0x7e7a72, 0x9c978c], sand: [0xa8977c, 0x786a58], dirt: [0x877863, 0x5a5044], grass: [0x82705a, 0x64693e], auto: 'dirt', ...hard },
  /* north */ { rock: [0x9b6248, 0xbc9271], sand: [0xa87b56, 0x7f5a42], dirt: [0x936949, 0x694734], grass: [0x9a7050, 0x7a7648], auto: 'sand', ...hard },
  /* south */ { rock: [0x93836a, 0xb3a080], sand: [0xbaa27c, 0x8c785a], dirt: [0x937a5a, 0x64523e], grass: [0x8c765a, 0x667040], auto: 'grass', ...hard },
  /* east  */ { rock: [0x84755f, 0xa08c70], sand: [0xb09a78, 0x82705a], dirt: [0x88705a, 0x5c4c3c], grass: [0x84705a, 0x5e6a3c], auto: 'grass', ...hard },
];
const regW = [0, 0, 0, 0, 0];
/** How much of each region is here, sums to 1. The returned array is reused. */
function regions(x: number, z: number): number[] {
  const n = sm(-370, -450, z), s = sm(400, 470, z), e = sm(500, 580, x) * (1 - n) * (1 - sm(380, 460, z)), w = sm(-430, -510, x) * (1 - n) * (1 - s * sm(-420, -330, x)), so = s * (1 - w), c = (1 - e) * (1 - w) * (1 - s) * (1 - n), S = c + w + n + so + e || 1;
  regW[0] = c / S; regW[1] = w / S; regW[2] = n / S; regW[3] = so / S; regW[4] = e / S; return regW;
}

/** coarse = 8 m and 16 m level (ranges at / n), fine = 4 m level, made on demand. */
/** `mesh` = the fine level, only made near the camera. The three coarse levels are index ranges in one mesh for the whole island. `state`: 0 not in view, 1 to 3 = level drawn from that mesh. */
export interface TerrainChunk { mesh: THREE.Mesh | null; box: THREE.Box3; at: number[]; n: number[]; used: number; lod: number; state: number; cx: number; cz: number }
/** A look = material << 8 | hand-picked colour (paintOf). NONE: there is no land. ROCK: the bare rock that lies over everything steep. */
const NONE = 0xffff, ROCK = 0x7ff; /** Flag in a hand-picked colour: draw bare earth, whatever the surface is for the wheels. */ const EARTHY = 0x1000000; /** Earth that cars have worn bare [farm land, red country]: colour, second colour. */ const WORN: readonly (readonly [number, number])[] = [[0x7d6549, 0x54432f], [0x8e6044, 0x603e2c]]; /** The eight cells round a cell in the working memory, sides first. */ const AROUND = [1, -1, CH + 2, -CH - 2, CH + 3, CH + 1, -CH - 1, -CH - 3];
const MEAN = { look: 0, rock: 0, list: [] as number[] };
/** Working memory for one chunk, shared by all. */
const VMAX = 24000, SCRATCH = { base: new Uint16Array((CH + 2) * (CH + 2)), rock: new Float32Array((CH + 2) * (CH + 2)), /** 1 = the edge of a worn track runs here. */ edge: new Uint8Array((CH + 2) * (CH + 2)), pos: new Float32Array(VMAX * 3), nrm: new Int8Array(VMAX * 4), col: new Uint8Array(VMAX * 4), mat: new Uint8Array(VMAX * 4), uv: new Float32Array(VMAX * 2), col2: new Uint8Array(VMAX * 4), idx: new Uint16Array(VMAX * 3), seen: new Int32Array(1681 * 64), look: new Int32Array(1681 * 64), at: new Int32Array(1681 * 64), /** Fine level: where the six indices of a cell begin, -1 = no land here. */ cell: new Int32Array(CH * CH), stamp: 0 };
/** One rut: a line with a point at least every two metres and wherever it crosses the triangles of the land. `k` = how deep, 0..1; `w` = half its width; `red` = red country. */
export interface Rut { x: Float32Array; z: Float32Array; /** To the right of the way. */ nx: Float32Array; nz: Float32Array; k: Float32Array; w: Float32Array; red: boolean }
/** Pressed earth, dark because it is damp: what the colours of the land turn into in the middle of a rut [farm land, red country] x [colour, second colour]. */
const PRESSED: readonly (readonly [readonly number[], readonly number[]])[] = [[[0x57, 0x45, 0x33], [0x3c, 0x30, 0x22]], [[0x68, 0x43, 0x2f], [0x48, 0x2d, 0x20]]];
/** Across a rut: place (in half widths) and how much of the pressed earth is there. */
const ACROSS: readonly (readonly [number, number])[] = [[-1, 0], [-0.42, 1], [0.42, 1], [1, 0]];

export class Terrain {
  /** Heights of the grid, road surfaces included. Valid after compute(). */
  readonly H = new Float32Array(N * N);
  /** Land without roads (after shapes and pads). */
  private L = new Float32Array(N * N);
  /** While computing: height of the nearest road where a cell touches its asphalt. */ private cap: Float32Array | null = null;
  /** Metres outside the asphalt of the nearest road that lies on land, 255 = far. 0 = under a road. */
  readonly roadGap = new Uint8Array(N * N).fill(255);
  /** Per cell: 1 = not drawn, not collided. */
  readonly gone = new Uint8Array(M * M);
  readonly kind = new Uint8Array(M * M); readonly paintOf = new Uint8Array(M * M);
  /** Hand-picked colours, see paintOf (index + 1). */ dyes: [number, number][] = [];
  private shapes: { f: (x: number, z: number, y: number) => number; r: Rect }[] = []; private pads: Pad[] = []; private lines: Line[] = []; private holes: { p: readonly P2[]; all: boolean }[] = []; private paints: Paint[] = []; private worn: { pts: readonly V3[]; hw: number }[] = []; private opts = new Map<string, RoadOpts>();
  /** Grid points per side. */ readonly side = N;
  readonly chunks: TerrainChunk[] = []; readonly root = new THREE.Group(); ready = false;
  readonly stats = { ms: 0, meshMs: 0, triangles: 0, chunks: 0, colliders: 0 };
  /** The joined roads of the whole map, ready to use inside land(). */
  get graph(): LaneGraph { return this.graphs[0]; }
  constructor(private graphs: readonly LaneGraph[] = []) { this.root.name = 'terrain'; }

  // ---------------------------------------------------------------- what districts may ask for
  shape(f: (x: number, z: number, y: number) => number, r: Rect = TERRAIN_BOUNDS): void { this.shapes.push({ f, r }); }
  pad(p: readonly P2[], y: number | ((x: number, z: number) => number), o: { blend?: number; surf?: Surf } = {}): void { this.pads.push({ p: [...p], y: typeof y === 'number' ? () => y : y, blend: o.blend ?? 12, floor: false }); if (o.surf) this.surf(p, o.surf); }
  path(pts: readonly V3[], halfWidth: number, o: RoadOpts & { surf?: Surf } = {}): void { this.lines.push({ pts: [...pts], hw: halfWidth, o: { flat: 1.5, raised: false, ...o }, road: false }); if (!o.surf || o.surf === 'dirt') this.worn.push({ pts: [...pts], hw: halfWidth + (o.surf ? 1.2 : 0) }); /* as wide as the dirt under the wheels where that was asked for: else three looks would meet at its edge, and a square can only blend two */ if (o.surf) this.paints.push({ hit: (x, z) => lineDist(pts, x, z) < halfWidth + 0.8, box: boxOf(pts.map((p) => [p.x, p.z] as const), halfWidth + 1), surf: SURFS.indexOf(o.surf) }); }
  floor(p: readonly P2[], y?: number | ((x: number, z: number) => number)): void { this.holes.push({ p: [...p], all: true }); if (y !== undefined) this.pads.push({ p: [...p], y: typeof y === 'number' ? () => y : y, blend: 16, floor: true }); }
  hole(p: readonly P2[]): void { this.holes.push({ p: [...p], all: false }); }
  private dries: { p: readonly P2[]; r: Rect }[] = [];
  dryList(): P2[][] { return this.dries.map((d) => [...d.p]); }
  dry(p: readonly P2[]): void { this.dries.push({ p: [...p], r: boxOf(p) }); }
  isDry(x: number, z: number): boolean { return this.dries.some((d) => x > d.r.minX && x < d.r.maxX && z > d.r.minZ && z < d.r.maxZ && inside(d.p, x, z)); }
  surf(where: readonly P2[] | ((x: number, z: number) => boolean), s: Surf, o: { col?: number; col2?: number; rect?: Rect } = {}): void { this.paints.push({ hit: typeof where === 'function' ? where : (x, z) => inside(where, x, z), box: o.rect ?? (typeof where === 'function' ? TERRAIN_BOUNDS : boxOf(where)), surf: SURFS.indexOf(s), col: o.col, col2: o.col2 }); }
  road(id: string, o: RoadOpts): void { this.opts.set(id, { ...this.opts.get(id), ...o }); }

  // ---------------------------------------------------------------- heights
  /** Runs everything at once. */
  compute(): this { for (const _ of this.steps()) void _; return this; }
  /** The same in slices: `for (const p of t.steps()) await breathe()`. Yields progress 0..1. */
  *steps(): Generator<number> {
    let t0 = performance.now(); const { H, L } = this, lap = () => { const t = performance.now(); this.stats.ms += t - t0; }, go = () => { t0 = performance.now(); }; this.stats.ms = 0;
    for (let j = 0; j < N; j++) { const z = T0 + j * CELL; for (let i = 0; i < N; i++) L[j * N + i] = baseHeight(T0 + i * CELL, z); if (j % 100 === 99) { lap(); yield (j / N) * 0.25; go(); } }
    for (const s of this.shapes) this.each(s.r, (k, x, z) => { L[k] = s.f(x, z, L[k]); });
    lap(); yield 0.3; go();
    for (const p of this.pads) this.each(boxOf(p.p, p.blend), (k, x, z) => { const d = inside(p.p, x, z) ? 0 : edgeDist(p.p, x, z); if (d < p.blend) L[k] += (p.y(x, z) - L[k]) * (1 - sm(0, p.blend, d)); });
    H.set(L); lap(); yield 0.35; go();
    yield* this.roads(lap, go);
    for (const p of this.pads) if (p.floor) this.each(boxOf(p.p), (k, x, z) => { if (inside(p.p, x, z)) H[k] = p.y(x, z); });
    { const c = this.cap!; for (let k = 0; k < H.length; k++) if (H[k] > c[k] + 0.03) H[k] = c[k] + 0.03; this.cap = null; } // whatever else was asked for: nothing stands above the asphalt
    this.markHoles(); lap(); yield 0.85; go(); this.markSurf(); lap(); this.ready = true; yield 1;
  }
  /** Every grid point inside a rectangle. */
  private each(r: Rect, f: (k: number, x: number, z: number) => void): void {
    const i0 = lim(Math.ceil((r.minX - T0) / CELL)), i1 = lim(Math.floor((r.maxX - T0) / CELL)), j0 = lim(Math.ceil((r.minZ - T0) / CELL)), j1 = lim(Math.floor((r.maxZ - T0) / CELL));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) f(j * N + i, T0 + i * CELL, T0 + j * CELL);
  }
  private *roads(lap: () => void, go: () => void): Generator<number> {
    const n = N * N, D = new Float32Array(n), Y = new Float32Array(n), K = new Float32Array(n), past = new Float32Array(n), stamp = new Int32Array(n), SQ = new Float32Array(n), SY = new Float32Array(n), PQ = new Float32Array(n), PY = new Float32Array(n), own = new Float32Array(n), rim = new Float32Array(n).fill(99), cap = (this.cap = new Float32Array(n).fill(1e9)), W = new Float32Array(n), core = new Float32Array(n).fill(1e9), touched = new Int32Array(n), { H, L, roadGap: gap } = this;
    const lines = [...this.lines]; for (const g of this.graphs) for (const s of g.segments) lines.push({ pts: s.full, hw: s.halfWidth, o: this.opts.get(s.road) ?? {}, road: true });
    for (let q = 0; q < lines.length; q++) {
      const { pts, hw, o, road } = lines[q], flat = o.flat ?? FLAT, reach = hw + flat + (o.blend ?? 40), up = this.lift(pts, o), id = q + 1; let nt = 0;
      for (let i = 0; i + 1 < pts.length; i++) {
        const a = pts[i], b = pts[i + 1], dx = b.x - a.x, dz = b.z - a.z, l2 = dx * dx + dz * dz; if (l2 < 1e-6) continue; const l = Math.sqrt(l2), m = hw + 1.5;
        const i0 = lim(Math.ceil((Math.min(a.x, b.x) - reach - T0) / CELL)), i1 = lim(Math.floor((Math.max(a.x, b.x) + reach - T0) / CELL)), j0 = lim(Math.ceil((Math.min(a.z, b.z) - reach - T0) / CELL)), j1 = lim(Math.floor((Math.max(a.z, b.z) + reach - T0) / CELL));
        for (let j = j0; j <= j1; j++) for (let k = j * N + i0, e = j * N + i1, uz = T0 + j * CELL - a.z, ux = T0 + i0 * CELL - a.x; k <= e; k++, ux += CELL) {
          const raw = (ux * dx + uz * dz) / l2, t = raw < 0 ? 0 : raw > 1 ? 1 : raw; const ex = ux - dx * t, ez = uz - dz * t, d = Math.sqrt(ex * ex + ez * ez); if (d > reach) continue;
          if (stamp[k] !== id) { stamp[k] = id; touched[nt++] = k; } else if (d >= D[k]) continue;
          let y = a.y + (b.y - a.y) * t; const bank = (a.b ?? 0) + ((b.b ?? 0) - (a.b ?? 0)) * t; if (bank) { const side = (uz * dx - ux * dz) / l; y += bank * (side < -m ? -m : side > m ? m : side); }
          D[k] = d; Y[k] = y; past[k] = raw < 0 && !i ? -raw * l : raw > 1 && i + 2 === pts.length ? (raw - 1) * l : 0; K[k] = up[i] + (up[i + 1] - up[i]) * t;
        }
      }
      for (let c = 0; c < nt; c++) {
        const k = touched[c], d = D[k], y = Y[k], e = Math.max(0, d - hw - flat), len = o.blend ?? Math.min(40, 12 + Math.abs(y - L[k]) * 1.15); if (road && K[k] > 0.5) { const g = Math.min(254, Math.max(0, Math.floor(d - hw))); if (g < gap[k]) gap[k] = g; }
        if (road && !past[k] && d < hw + (K[k] > 0.9 ? Math.min(flat, 5.7) + 0.01 : 5.7)) { const q = Math.max(0.5, d - hw); if (q < rim[k] || (q === rim[k] && y < cap[k])) { rim[k] = q; cap[k] = y; } }
        if (e >= len) continue; const f = (1 - sm(0, len, e)) * K[k]; if (f <= 0) continue;
        if (e === 0 && K[k] > 0.5) { // two roads over each other: the lower one shapes the land
          if (y > core[k] + 2.5) continue; if (y < core[k] - 2.5) SQ[k] = SY[k] = PQ[k] = PY[k] = 0; if (y < core[k]) core[k] = y;
        }
        const far = e + past[k] + 0.5, w = ((road ? 8 : 1) * f) / (far * far); /* past = beyond the end of this road: whoever carries on from there counts more */ if (road) { SQ[k] += w; SY[k] += w * y; const o = K[k] * (1 - sm(hw + 1.5, hw + flat + 1, d)); if (o > own[k]) own[k] = o; } else { PQ[k] += w; PY[k] += w * y; } if (f > W[k]) W[k] = f;
      }
      if (q % 6 === 5) { lap(); yield 0.35 + (0.45 * q) / lines.length; go(); }
    }
    // a track that meets or crosses a road has no say on the asphalt itself: else its earth would stand a hand high in the lanes
    for (let k = 0; k < n; k++) { const q = 1 - own[k], S = SQ[k] + PQ[k] * q; if (S > 0) H[k] = L[k] + ((SY[k] + PY[k] * q) / S - L[k]) * W[k]; }
  }
  /** Per point: 1 = land comes up to the road, 0 = bridge. Smoothed along the road so it does not flutter. */
  private lift(pts: readonly Pt[], o: RoadOpts): Float32Array {
    const n = pts.length, k = new Float32Array(n), g = new Float32Array(n), s = new Float32Array(n); if (o.raised === false) return k.fill(1);
    for (let i = 0; i < n; i++) { g[i] = pts[i].y - this.sample(this.L, pts[i].x, pts[i].z); if (i) s[i] = s[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z); }
    for (let i = 0; i < n; i++) { let S = 0, w = 0; for (let j = i; j >= 0 && s[i] - s[j] < 14; j--) { S += g[j]; w++; } for (let j = i + 1; j < n && s[j] - s[i] < 14; j++) { S += g[j]; w++; } const a = S / w; k[i] = o.raised ? 1 - sm(0.4, 1.6, a) : 1 - sm(RAISE - 1.6, RAISE + 0.8, a); }
    return k;
  }
  private cells(b: Rect, f: (c: number, x: number, z: number) => void): void { for (let j = cellOf(b.minZ), j1 = cellOf(b.maxZ); j <= j1; j++) for (let i = cellOf(b.minX), i1 = cellOf(b.maxX); i <= i1; i++) f(j * M + i, T0 + i * CELL, T0 + j * CELL); }
  private markHoles(): void {
    for (const h of this.holes) this.cells(boxOf(h.p), (c, x, z) => { if (h.all ? inside(h.p, x, z) && inside(h.p, x + CELL, z) && inside(h.p, x, z + CELL) && inside(h.p, x + CELL, z + CELL) : inside(h.p, x + CELL / 2, z + CELL / 2)) this.gone[c] = 1; });
  }
  private markSurf(): void {
    const { H, kind, paintOf, roadGap: gap } = this;
    for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) {
      const k = j * N + i, a = H[k], b = H[k + 1], c = H[k + N], d = H[k + N + 1], rise = Math.max(Math.abs(a - d), Math.abs(b - c)) / (CELL * 1.414), x = T0 + (i + 0.5) * CELL, z = T0 + (j + 0.5) * CELL; let s: Surf = 'rock';
      if (rise <= 0.78) {
        void gap; s = this.auto(x, z, (a + d) / 2);
      }
      kind[j * M + i] = SURFS.indexOf(s);
    }
    const dye = this.paints.map((p) => { if (p.col === undefined || this.dyes.length > 250) return 0; return this.dyes.push([p.col, p.col2 ?? p.col]); });
    this.paints.forEach((p, q) => this.cells(p.box, (c, x, z) => { if (p.hit(x + CELL / 2, z + CELL / 2)) { kind[c] = p.surf; paintOf[c] = dye[q]; } }));
    // what cars have worn bare: only the look, the surface under the wheels stays what it was. Two colours, farm land and red country, both darker than the grass and sand beside them, so that a track can be read at any hour
    const at = this.dyes.length; if (this.worn.length && at < 250) this.dyes.push(...WORN.map(([a, b]): [number, number] => [a | EARTHY, b]));
    for (const w of this.worn) this.cells(boxOf(w.pts.map((p) => [p.x, p.z] as const), w.hw), (c, x, z) => { if (at < 250 && !paintOf[c] && kind[c] > 0 && kind[c] < 4 && lineDist(w.pts, x + CELL / 2, z + CELL / 2) < w.hw - 0.4) paintOf[c] = at + (z < -430 ? 2 : 1); });
  }

  /** What lies here where nobody asked for anything. */
  private auto(x: number, z: number, y: number): Surf { const w = regions(x, z); let r = 0; for (let q = 1; q < 5; q++) if (w[q] > w[r]) r = q; return y < 5 && x > -420 && z > coastZ(x) - 75 - 12 * Math.sin(x * 0.03) ? 'sand' : TONES[r].auto; }
  /** Rise of a cell across its diagonals: 0.78 = 38 degrees = rock. */
  private rise(k: number): number { const H = this.H; return Math.max(Math.abs(H[k] - H[k + N + 1]), Math.abs(H[k + 1] - H[k + N])) / (CELL * 1.414); }

  // ---------------------------------------------------------------- questions
  private sample(A: Float32Array, x: number, z: number): number {
    let u = (x - T0) / CELL, v = (z - T0) / CELL; u = u < 0 ? 0 : u > M - 0.001 ? M - 0.001 : u; v = v < 0 ? 0 : v > M - 0.001 ? M - 0.001 : v; const i = u | 0, j = v | 0, k = j * N + i; u -= i; v -= j;
    // same triangles as the collider: the diagonal runs from (x, z + 1) to (x + 1, z)
    return u + v < 1 ? A[k] + u * (A[k + 1] - A[k]) + v * (A[k + N] - A[k]) : A[k + N + 1] + (1 - u) * (A[k + N] - A[k + N + 1]) + (1 - v) * (A[k + 1] - A[k + N + 1]);
  }
  readonly groundY = (x: number, z: number): number => this.sample(this.H, x, z);
  /** The land as it was before roads were cut into it (for lids over tunnels). Only while districts are being built. */
  landY(x: number, z: number): number { return this.sample(this.L, x, z); }
  normal(x: number, z: number, out: V3): V3 { const a = this.groundY(x - 2, z) - this.groundY(x + 2, z), b = this.groundY(x, z - 2) - this.groundY(x, z + 2), l = Math.hypot(a, 4, b); out.x = a / l; out.y = 4 / l; out.z = b / l; return out; }
  /** Is there land here, or has a district taken over? */
  solidAt(x: number, z: number): boolean { return x > T0 && z > T0 && x < -T0 && z < -T0 && !this.gone[cellOf(z) * M + cellOf(x)]; }
  surfaceAt(x: number, z: number): SurfaceKind { return PHYS[SURFS[this.kind[cellOf(z) * M + cellOf(x)]]]; }
  /** Metres along seg.pts where the road stands free above the land (build a deck there). `min` = gap that counts; the ends reach on to where the land is level with the road. */
  raisedRanges(seg: Pick<RoadSegment, 'pts' | 'halfWidth'>, min = 0.45): [number, number][] {
    const out: [number, number][] = [], p: readonly Pt[] = seg.pts, w = seg.halfWidth - 0.5; let s = 0, on = -1;
    const free = (x: number, y: number, z: number, nx: number, nz: number, b: number): boolean => y - this.groundY(x, z) > min || y + b * w - this.groundY(x + nx * w, z + nz * w) > min + 0.25 || y - b * w - this.groundY(x - nx * w, z - nz * w) > min + 0.25;
    for (let i = 0; i + 1 < p.length; i++) {
      const a = p[i], b = p[i + 1], l = Math.hypot(b.x - a.x, b.z - a.z) || 1e-6, n = Math.max(1, Math.ceil(l / 2));
      for (let k = 0; k < n; k++) { const t = k / n, f = free(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, a.z + (b.z - a.z) * t, -(b.z - a.z) / l, (b.x - a.x) / l, (a.b ?? 0) + ((b.b ?? 0) - (a.b ?? 0)) * t); if (f && on < 0) on = s + l * t; else if (!f && on >= 0) { out.push([on, s + l * t]); on = -1; } }
      s += l;
    }
    if (on >= 0) out.push([on, s]);
    const at = (q: number): number => { let i = 0, r = q; for (; i < p.length - 2; i++) { const l = Math.hypot(p[i + 1].x - p[i].x, p[i + 1].z - p[i].z); if (r <= l) break; r -= l; } const a = p[i], b = p[i + 1], l = Math.hypot(b.x - a.x, b.z - a.z) || 1, t = r / l, nx = -(b.z - a.z) / l, nz = (b.x - a.x) / l, k = (a.b ?? 0) + ((b.b ?? 0) - (a.b ?? 0)) * t, x = a.x + (b.x - a.x) * t, z = a.z + (b.z - a.z) * t, y = a.y + (b.y - a.y) * t; return Math.max(y - this.groundY(x, z), y + k * w * 0.8 - this.groundY(x + nx * w * 0.8, z + nz * w * 0.8), y - k * w * 0.8 - this.groundY(x - nx * w * 0.8, z - nz * w * 0.8)); };
    for (const r of out) { for (let k = 0; k < 40 && r[0] > 0 && at(r[0]) > 0.05; k++) r[0] = Math.max(0, r[0] - 1); for (let k = 0; k < 40 && r[1] < s && at(r[1]) > 0.05; k++) r[1] = Math.min(s, r[1] + 1); }
    for (let i = out.length - 1; i > 0; i--) if (out[i][0] - out[i - 1][1] < 12) { out[i - 1][1] = out[i][1]; out.splice(i, 1); } // little gaps are not worth two abutments
    return out;
  }

  // ---------------------------------------------------------------- physics
  /** One collider per chunk on a fixed body. */
  colliders(ph: IPhysics, layer = 1): number { let n = 0; for (const k of this.colliderSteps(ph, layer)) n = k; return n; }
  *colliderSteps(ph: IPhysics, layer = 1): Generator<number> {
    const R = ph.R, body = ph.world.createRigidBody(R.RigidBodyDesc.fixed()), G = ph.groups(layer, 0xffff), { H, gone, kind } = this; let n = 0;
    const add = (d: ColliderDesc, cnt: number[]): void => { ph.tag(ph.world.createCollider(d.setCollisionGroups(G).setFriction(0.7).setRestitution(0.05), body), { kind: 'world', surface: PHYS[SURFS[cnt.indexOf(Math.max(...cnt))]] }); n++; };
    // whole squares are height fields (cheap); a square with holes in it is cut into quarters, and only the last scraps at an edge are triangle meshes
    const square = (i0: number, j0: number, m: number): void => {
      let lost = 0; const cnt = [0, 0, 0, 0, 0, 0], Q = m + 1, S = m * CELL; for (let j = j0; j < j0 + m; j++) for (let i = i0; i < i0 + m; i++) { const c = j * M + i; if (gone[c]) lost++; else cnt[kind[c]]++; } if (lost === m * m) return;
      if (!lost) { const a = new Float32Array(Q * Q); for (let i = 0; i <= m; i++) for (let j = 0; j <= m; j++) a[i * Q + j] = H[(j0 + j) * N + i0 + i]; add(R.ColliderDesc.heightfield(m, m, a, { x: S, y: 1, z: S }, R.HeightFieldFlags.FIX_INTERNAL_EDGES).setTranslation(T0 + (i0 + m / 2) * CELL, 0, T0 + (j0 + m / 2) * CELL), cnt); return; }
      if (m > 5) { const h = m / 2; square(i0, j0, h); square(i0 + h, j0, h); square(i0, j0 + h, h); square(i0 + h, j0 + h, h); return; }
      const pts = new Float32Array(Q * Q * 3), ix: number[] = []; for (let j = 0; j <= m; j++) for (let i = 0; i <= m; i++) { const o = (j * Q + i) * 3; pts[o] = T0 + (i0 + i) * CELL; pts[o + 1] = H[(j0 + j) * N + i0 + i]; pts[o + 2] = T0 + (j0 + j) * CELL; }
      for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) if (!gone[(j0 + j) * M + i0 + i]) { const k = j * Q + i; ix.push(k, k + Q, k + 1, k + 1, k + Q, k + Q + 1); } add(R.ColliderDesc.trimesh(pts, Uint32Array.from(ix), R.TriMeshFlags.FIX_INTERNAL_EDGES), cnt);
    };
    for (let cz = 0; cz < NC; cz++) for (let cx = 0; cx < NC; cx++) { square(cx * CH, cz * CH, CH); if (cx % 5 === 4) yield n; }
    this.stats.colliders = n; yield n;
  }

  // ---------------------------------------------------------------- drawing
  meshes(gfx: Pick<Game['gfx'], 'material'>): THREE.Group { for (const _ of this.meshSteps(gfx)) void _; return this.root; }
  /**
   * The three coarse levels of every chunk, all in one mesh, those near `focus` first: yields the distance reached. You can start drawing
   * before it is finished. The fine level is made when the camera comes near (update), one chunk per frame.
   */
  *meshSteps(gfx: Pick<Game['gfx'], 'material'>, focus: { x: number; z: number } = { x: 0, z: 0 }): Generator<number> {
    const m = (this.look = gfx.material('terrain', { ifx: true })); for (const q of [m, gfx.material('terrain')]) { q.polygonOffset = true; q.polygonOffsetFactor = 1; q.polygonOffsetUnits = 6; } let k = 0, nv = 0, ni = 0; this.stats.meshMs = 0; const S = CH * CELL, far = (cx: number, cz: number) => Math.max(0, Math.hypot(T0 + (cx + 0.5) * S - focus.x, T0 + (cz + 0.5) * S - focus.z) - S * 0.7), todo: [number, number, number][] = [];
    for (let cz = 0; cz < NC; cz++) for (let cx = 0; cx < NC; cx++) todo.push([cx, cz, far(cx, cz)]); todo.sort((a, b) => a[2] - b[2]);
    const g = new THREE.BufferGeometry(), room = (v: number, i: number): void => { // [vertices, indices] of the whole island come with a baked map, so nothing has to grow there
      const P = g.attributes.position as THREE.BufferAttribute | undefined; if (P && v <= P.count && i <= this.index.length) return; const cap = P && v <= P.count ? P.count : Math.max(v, this.coarseSize[0] || 65000, P ? P.count * 1.6 | 0 : 0), ci = i <= this.index.length && P ? this.index.length : Math.max(i, this.coarseSize[1] || 200000, this.index.length * 1.6 | 0); if (P) g.dispose();
      for (const [name, w, A, norm] of [['position', 3, Float32Array, false], ['normal', 4, Int8Array, true], ['aCol', 4, Uint8Array, true], ['aMat', 4, Uint8Array, false], ['uv', 2, Float32Array, false], ['aCol2', 4, Uint8Array, false]] as const) { const d = new A(cap * w), o = g.attributes[name] as THREE.BufferAttribute | undefined; if (o) d.set(o.array as any); g.setAttribute(name, new THREE.BufferAttribute(d, w, norm)); }
      const I = new Uint32Array(ci); I.set(this.index); this.index = I; g.setIndex(new THREE.BufferAttribute(I, 1));
    };
    room(1, 1); g.setDrawRange(0, 0); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5); /* else three.js reads all hundred thousand corners in the first picture, half of them still missing */ const mesh = (this.coarse = new THREE.Mesh(g, m)); mesh.name = 'land'; mesh.onBeforeRender = (r, _s, cam, geo) => ranges(r, cam, geo, this.shown, 0, false); mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; mesh.updateMatrix(); this.root.add(mesh);
    /* What is new goes to the chip in a few big loads, not after every third chunk: on an iPhone each load is a copy of all six megabytes (render/apple.ts). A chunk is only drawn once its numbers are there. */
    const wait: TerrainChunk[] = [], load = (): void => { for (const a of Object.values(g.attributes)) (a as THREE.BufferAttribute).needsUpdate = true; g.index!.needsUpdate = true; this.chunks.push(...wait); wait.length = 0; };
    for (const [cx, cz, d] of todo) {
      const t0 = performance.now(), q = this.chunkGeometry(cx, cz, 1, 3); if (!q) continue; const c = q.geometry.attributes.position.count, I = q.geometry.index!.array; room(nv + c, ni + I.length);
      for (const [name, s] of Object.entries(q.geometry.attributes) as [string, THREE.BufferAttribute][]) { const a = g.attributes[name] as THREE.BufferAttribute; a.array.set(s.array, nv * s.itemSize); a.addUpdateRange(nv * s.itemSize, s.array.length); } for (let i = 0; i < I.length; i++) this.index[ni + i] = I[i] + nv; g.index!.addUpdateRange(ni, I.length);
      wait.push({ mesh: null, box: q.geometry.boundingBox!, at: q.at.map((a) => a + ni), n: q.n, used: 0, lod: 3, state: 0, cx, cz }); nv += c; ni += I.length; this.stats.meshMs += performance.now() - t0; if (++k % (k < 24 ? 12 : 36) === 0) load(); if (k % 3 === 0) yield d;
    }
    load();
    this.coarseSize = [nv, ni]; this.index = new Uint32Array(0); letGoSoon(g); /* the list itself lies on the graphics chip and never changes: only the ranges do */ this.stats.chunks = this.chunks.length; this.stats.triangles = this.chunks.reduce((s, c) => s + c.n[0] / 3, 0);
  }
  /** Vertices and indices of the coarse mesh. Known once it was built; bake.ts stores it. */
  coarseSize: [number, number] = [0, 0];
  /** The mountains outside the map and the carved banks are there (range.ts): the land under them is not drawn. Set before the first mesh is made. */
  veiled = false;
  /** Which 20 m cells need a piece of sea (horizon.ts). Comes with a baked map. */
  seaCells: Uint8Array | null = null;
  private ruts = new Map<number, [Rut, number][]>();
  /** Wheel tracks to press into the land from now on. Call before the first fine mesh is made (horizon.ts). */
  press(list: readonly Rut[]): void { for (const r of list) for (let i = 0; i + 1 < r.x.length; i++) { const k = cellOf((r.x[i] + r.x[i + 1]) / 2) / CH | 0, q = cellOf((r.z[i] + r.z[i + 1]) / 2) / CH | 0, id = q * NC + k, l = this.ruts.get(id); if (l) l.push([r, i]); else this.ruts.set(id, [[r, i]]); } }
  /** The fine mesh of a chunk with its wheel tracks. They come first in the index list, so the land under them is not drawn twice. */
  private withRuts(g: THREE.BufferGeometry, cx: number, cz: number): THREE.BufferGeometry {
    const list = this.ruts.get(cz * NC + cx); if (!list) return g; const A = g.attributes as Record<string, THREE.BufferAttribute>, I = g.index!.array, cell = SCRATCH.cell, n0 = A.position.count, room = n0 + list.length * 8, names = ['position', 'normal', 'aCol', 'aMat', 'uv', 'aCol2'], D = names.map((n) => { const a = A[n], T = a.array.constructor as new (n: number) => Float32Array, d = new T(room * a.itemSize); d.set(a.array); return d; }), [P, N, C, M, UV, C2] = D, ix: number[] = []; let nv = n0;
    const v = [0, 0, 0], w = [0, 0, 0], mixed = (B: ArrayLike<number>, size: number, c: number): number => B[v[0] * size + c] * w[0] + B[v[1] * size + c] * w[1] + B[v[2] * size + c] * w[2], tone = (x: number, to: number, k: number): number => Math.max(0, Math.min(255, x + (to - x) * k));
    const packed = (B: Float32Array, c: number, to: readonly number[], k: number): number => { let o = 0; for (let q = 16; q >= 0; q -= 8) o = o * 256 + Math.round(tone(((B[v[0] * 2 + c] >> q) & 255) * w[0] + ((B[v[1] * 2 + c] >> q) & 255) * w[1] + ((B[v[2] * 2 + c] >> q) & 255) * w[2], to[2 - q / 8], k)); return o; };
    for (const [r, i] of list) {
      if (r.k[i] + r.k[i + 1] < 0.02 || nv + 8 > 65535) continue; const mx = (r.x[i] + r.x[i + 1]) / 2, mz = (r.z[i] + r.z[i + 1]) / 2, a = cellOf(mx), b = cellOf(mz), at = cell[(b - cz * CH) * CH + a - cx * CH]; if (at < 0) continue;
      const low = (mx - T0) / CELL - a + (mz - T0) / CELL - b < 1, first = nv; [v[0], v[1], v[2]] = low ? [I[at], I[at + 2], I[at + 1]] : [I[at + 5], I[at + 4], I[at + 2]]; const [e, d] = PRESSED[r.red ? 1 : 0];
      for (const q of [i, i + 1]) for (const [o, deep] of ACROSS) {
        const x = r.x[q] + r.nx[q] * r.w[q] * o, z = r.z[q] + r.nz[q] * r.w[q] * o, s = (x - T0) / CELL - a, t = (z - T0) / CELL - b; if (low) { w[0] = 1 - s - t; w[1] = s; w[2] = t; } else { w[0] = s + t - 1; w[1] = 1 - s; w[2] = 1 - t; }
        const near = mixed(M, 4, 1), k = r.k[q] * deep * sm(1, 5, 32 - near / 7.97); /* they fade out in the gravel beside the asphalt */
        P[nv * 3] = x; P[nv * 3 + 1] = Math.max(mixed(P, 3, 1), this.groundY(x, z) - (near > 228 ? 0.14 : 0)) + 0.022; /* beside a road the drawn land lies lower */ P[nv * 3 + 2] = z; for (let c = 0; c < 3; c++) { N[nv * 4 + c] = mixed(N, 4, c); C[nv * 4 + c] = tone(mixed(C, 4, c), e[c], k); C2[nv * 4 + c] = tone(mixed(C2, 4, c), d[c], k); }
        C[nv * 4 + 3] = tone(mixed(C, 4, 3), 0, k * 0.16); C2[nv * 4 + 3] = C2[v[0] * 4 + 3]; M[nv * 4] = M[v[0] * 4]; M[nv * 4 + 1] = tone(near, 0, 0); M[nv * 4 + 2] = M[v[0] * 4 + 2]; M[nv * 4 + 3] = tone(mixed(M, 4, 3), 0, 0); UV[nv * 2] = packed(UV, 0, e, k); UV[nv * 2 + 1] = packed(UV, 1, d, k); nv++;
      }
      for (let c = 0; c < 3; c++) ix.push(first + c, first + 1 + c, first + 4 + c, first + 1 + c, first + 5 + c, first + 4 + c);
    }
    names.forEach((n, q) => { const a = A[n]; g.setAttribute(n, new THREE.BufferAttribute(D[q].subarray(0, nv * a.itemSize), a.itemSize, a.normalized)); }); const all = new Uint16Array(ix.length + I.length); all.set(ix); all.set(I, ix.length); g.setIndex(new THREE.BufferAttribute(all, 1)); return g;
  }
  /**
   * A sheet of land that a district lays over a cut (rows of points, left to right): the same grass and rock as round about, so it looks grown. null = the land is there already.
   * Only the picture: colliders are the district's business. `skip` = leave this square out. `bare` = 0..1, how much of the grass cars have worn off here.
   */
  cover(rows: readonly (readonly V3[])[], skip: (...p: V3[]) => boolean, bare: (x: number, z: number) => number = () => 0): THREE.BufferGeometry | null {
    const w = rows[0]?.length ?? 0, n = rows.length * w, I: number[] = []; if (!n) return null; for (let i = 0; i + 1 < rows.length; i++) for (let k = 0; k + 1 < w; k++) { const o = i * w + k; if (!skip(rows[i][k], rows[i][k + 1], rows[i + 1][k + 1], rows[i + 1][k])) I.push(o, o + 1, o + w + 1, o, o + w + 1, o + w); } if (!I.length) return null;
    const g = new THREE.BufferGeometry(), C = new Uint8Array(n * 4), C2 = new Uint8Array(n * 4), M = new Uint8Array(n * 4), UV = new Float32Array(n * 2), pos = rows.flatMap((r) => r.flatMap((p) => [p.x, p.y, p.z])), col = [0, 0, 0, 0, 0, 0], sec = [0, 0, 0, 0, 0, 0], pack = (a: number[], q: number): number => (Math.round(a[q]) << 16) | (Math.round(a[q + 1]) << 8) | Math.round(a[q + 2]);
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); { const all: number[] = []; for (let i = 0; i + 1 < rows.length; i++) for (let k = 0; k + 1 < w; k++) { const o = i * w + k; all.push(o, o + 1, o + w + 1, o, o + w + 1, o + w); } g.setIndex(all); g.computeVertexNormals(); g.setIndex(I); } const N = g.attributes.normal;
    rows.forEach((r, i) => r.forEach((p, k) => { const v = i * w + k, slope = Math.sqrt(Math.max(0, 1 - N.getY(v) ** 2)) / Math.max(0.05, N.getY(v)), at = (a: number, b: number): number => rows[Math.max(0, Math.min(rows.length - 1, i + a))][Math.max(0, Math.min(w - 1, k + b))].y, hollow = (at(-3, 0) + at(3, 0) + at(0, -3) + at(0, 3)) / 4 - p.y;
      this.tone('grass', p.x, p.z, p.y, slope, col); this.tone('rock', p.x, p.z, p.y, slope, sec); { const e = bare(p.x, p.z), [f, d] = WORN[p.z < -430 ? 1 : 0]; if (e > 0) for (let q = 0; q < 3; q++) { const s = 16 - q * 8; col[q] += (((f >> s) & 255) - col[q]) * e; col[q + 3] += (((d >> s) & 255) - col[q + 3]) * e; } } for (let q = 0; q < 3; q++) { C[v * 4 + q] = col[q]; C2[v * 4 + q] = col[q + 3]; } C[v * 4 + 3] = Math.min(1, Math.max(0.45, 1 - hollow * 0.09)) * 255; C2[v * 4 + 3] = TEX.grass[0]; M[v * 4] = Kind.MATTE; M[v * 4 + 2] = TEX.rock[0]; M[v * 4 + 3] = Math.round(sm(0.6, 0.96, slope) * 255); UV[v * 2] = pack(sec, 0); UV[v * 2 + 1] = pack(sec, 3); }));
    g.setAttribute('aCol', new THREE.BufferAttribute(C, 4, true)); g.setAttribute('aMat', new THREE.BufferAttribute(M, 4)); g.setAttribute('uv', new THREE.BufferAttribute(UV, 2)); g.setAttribute('aCol2', new THREE.BufferAttribute(C2, 4)); g.computeBoundingSphere(); return g;
  }
  private look!: THREE.Material; private coarse: THREE.Mesh | null = null; private index = new Uint32Array(0); /** The pieces of it to draw: one per chunk in view, each with the level it has now. */ private shown: Cut = { k: 0, levels: 1, box: new Float32Array(0), at: new Uint32Array(0), n: new Uint32Array(0), lod: new Uint8Array(0), dim: new Uint8Array(0) }; private bigger = new THREE.Box3();
  /** Slope of the drawn land at a grid point, 1 = 45 degrees. */
  private slope(k: number): number { const H = this.H, m = N * N - 1; return Math.max(Math.abs(H[lim(k + 1, m)] - H[lim(k - 1, m)]), Math.abs(H[lim(k + N, m)] - H[lim(k - N, m)])) / (2 * CELL); }
  /** Colour and second colour (six numbers 0..255) of the land at a grid point. */
  private tone(s: Surf, x: number, z: number, y: number, slope: number, out: number[]): void {
    const w = regions(x, z); for (let i = 0; i < 6; i++) out[i] = 0;
    for (let r = 0; r < 5; r++) { if (w[r] < 0.01) continue; const [a, b] = TONES[r][s]; out[0] += (a >> 16) * w[r]; out[1] += ((a >> 8) & 255) * w[r]; out[2] += (a & 255) * w[r]; out[3] += (b >> 16) * w[r]; out[4] += ((b >> 8) & 255) * w[r]; out[5] += (b & 255) * w[r]; }
    // bare earth on steep banks: grass fades out without an edge
    if (s === 'grass') { const e = 0.7 * sm(0.5, 0.85, slope); if (e > 0.01) for (let r = 0; r < 5; r++) { if (w[r] < 0.01) continue; const [a, b] = TONES[r].dirt, q = e * w[r]; out[0] += ((a >> 16) - out[0]) * q; out[1] += (((a >> 8) & 255) - out[1]) * q; out[2] += ((a & 255) - out[2]) * q; out[3] += ((b >> 16) - out[3]) * q; out[4] += (((b >> 8) & 255) - out[4]) * q; out[5] += ((b & 255) - out[5]) * q; } }
    // the slopes under the range (range.ts) are of its colours: browner and darker than the desert floor
    { const f = 0.8 * sm(-730, -860, z); if (f > 0.01) { out[0] *= 1 - 0.17 * f; out[1] *= 1 - 0.09 * f; out[2] *= 1 - 0.05 * f; out[3] *= 1 - 0.17 * f; out[4] *= 1 - 0.09 * f; out[5] *= 1 - 0.05 * f; } }
    // darker below the water line, deeper means darker
    const q = 0.5 + 0.5 * sm(SEA_Y - 3.5, SEA_Y + 0.4, y); if (q < 1) for (let i = 0; i < 6; i++) out[i] *= q;
  }
  /** What covers a coarse square and how much bare rock shows in it: the mean of up to 16 of its cells. One cell alone would turn a whole slope from sand to rock when the level of detail changes. Fills MEAN. */
  private mean(i0: number, j0: number, st: number): void {
    const { H, gone, kind, paintOf } = this, d = Math.max(1, st >> 2), L = MEAN.list; let rock = 0, n = 0; L.length = 0;
    for (let q = d >> 1; q < st; q += d) for (let p = d >> 1; p < st; p += d) {
      const i = lim(i0 + p, M - 1), j = lim(j0 + q, M - 1), c = j * M + i, k = j * N + i, s = kind[c], t = paintOf[c]; if (gone[c]) continue; const rise = this.rise(k); n++;
      L.push(t && this.dyes[t - 1][0] & EARTHY ? (2 << 8) | t : s || t ? (s << 8) | t : SURFS.indexOf(this.auto(T0 + (i + 0.5) * CELL, T0 + (j + 0.5) * CELL, (H[k] + H[k + N + 1]) / 2)) << 8); rock += t || (s && rise > 0.78) ? 0 : !s && rise <= 0.78 ? 1 : sm(0.6, 0.96, rise);
    }
    if (n * 2 <= (st / d) ** 2) { MEAN.look = NONE; MEAN.rock = -1; return; } let best = 0; MEAN.look = L[0]; for (const l of L) { let m = 0; for (const o of L) if (o === l) m++; if (m > best || (m === best && l < MEAN.look)) { best = m; MEAN.look = l; } } MEAN.rock = rock / n;
  }
  /**
   * Geometry of a chunk with the levels lod0..lod1 one after the other in its index. null = nothing above water.
   * Two materials never meet at the edge of a triangle: a cell at a border carries both looks and, in its corners, how much there is of the second one. The shader (LAND in midnight.ts)
   * blends them along a torn line. Steep cells carry bare rock over whatever would grow there. Always the same one of two looks comes first, so neighbours agree.
   * Attributes: aCol, aCol2 = first look and its picture; uv = the two colours of the second, packed; aMat = kind, 255 - 8 x metres to the nearest asphalt, picture of the second look, share of the second look.
   */
  private water: Gullies | null = null;
  chunkGeometry(cx: number, cz: number, lod0: number, lod1: number): { geometry: THREE.BufferGeometry; at: number[]; n: number[] } | null {
    const { H, gone, kind, paintOf, roadGap: gap } = this, I0 = cx * CH, J0 = cz * CH, sea = SEA_Y - 0.4, Q = CH + 1; let any = false;
    for (let j = J0; j < J0 + CH && !any; j++) for (let i = I0; i < I0 + CH; i++) { const k = j * N + i; if (!gone[j * M + i] && Math.max(H[k], H[k + 1], H[k + N], H[k + N + 1]) > sea) { any = true; break; } } if (!any) return null;
    const veil = this.veiled ? hidden(T0 + I0 * CELL, T0 + J0 * CELL, CH, CELL) : null; if (veil?.every((v) => v === 1)) return null;
    const water = (this.water ??= new Gullies(H, N, CELL, T0)), S = SCRATCH, B = S.base, R = S.rock, E = S.edge, W = CH + 2, trod = (i: number, j: number): boolean => { const p = paintOf[lim(j, M - 1) * M + lim(i, M - 1)]; return p > 0 && (this.dyes[p - 1][0] & EARTHY) > 0; }; let nv = 0, ni = 0; const at: number[] = [], cn: number[] = [], col = [0, 0, 0, 0, 0, 0], sec = [0, 0, 0, 0, 0, 0];
    for (let lod = lod0; lod <= lod1; lod++) {
      const st = 1 << lod, half = st >> 1, from = ni, drop = [0.14, 0.35, 0.9, 1.8][lod], looks: number[] = [], sk = 1.5 + st * 1.2, m = CH / st; S.stamp++;
      // every cell of this level and one more all round: what covers it, and how much bare rock shows
      for (let b = -1; b <= m; b++) for (let a = -1; a <= m; a++) {
        const i = lim(I0 + a * st + half, M - 1), j = lim(J0 + b * st + half, M - 1), c = j * M + i, k = j * N + i, o = (b + 1) * W + a + 1, s = kind[c], p = paintOf[c]; { const me = trod(i, j); let e = 0; for (let y = -1; y <= 1 && !e; y++) for (let x = -1; x <= 1; x++) if (trod(i + x * st, j + y * st) !== me) { e = 1; break; } E[o] = e; } if (gone[c]) { B[o] = NONE; R[o] = -1; continue; }
        if (lod) { this.mean(I0 + a * st, J0 + b * st, st); B[o] = MEAN.look; R[o] = MEAN.rock; continue; }
        const rise = this.rise(k); B[o] = p && this.dyes[p - 1][0] & EARTHY ? (2 << 8) | p : s || p ? (s << 8) | p : SURFS.indexOf(this.auto(T0 + (i + 0.5) * CELL, T0 + (j + 0.5) * CELL, (H[k] + H[k + N + 1]) / 2)) << 8; R[o] = p || (s && rise > 0.78) ? 0 : !s && rise <= 0.78 ? 1 : sm(0.6, 0.96, rise);
      }
      /** Share of bare rock at a corner of the grid: a narrow bank counts as much as a wide one. None where a track ends: a square can blend only two looks, and there they are earth and grass. */
      const bare = (a: number, b: number): number => { let S1 = 0, n = 0, hi = 0; for (let q = 0; q < 4; q++) { if (E[(b + (q >> 1)) * W + a + (q & 1)]) return 0; const r = R[(b + (q >> 1)) * W + a + (q & 1)]; if (r >= 0) { S1 += r; n++; if (r > hi) hi = r; } } return n ? (S1 / n + hi) / 2 : 0; };
      /** Share of the second look at a corner. Looks with the same picture count as one, and between two of the same picture all worn tracks count as one, so that the border runs on where three of them meet. */
      const share = (a: number, b: number, one: number, two: number): number => { let n = 0, t = 0; const worn = (l: number): number => (l & 255 && l !== ROCK && this.dyes[(l & 255) - 1][0] & EARTHY ? 1 : 0), apart = pic(one) !== pic(two), of = apart ? pic : worn, p1 = of(one), p2 = of(two), same = p1 === p2; for (let q = 0; q < 4; q++) { const l = B[(b + (q >> 1)) * W + a + (q & 1)]; if (l === NONE) continue; const p = same ? -1 : of(l); if (l === two || p === p2) { t++; n++; } else if (l === one || p === p1) n++; } return n ? t / n : 0.5; };
      const paint = (look: number, x: number, z: number, k: number, out: number[]): void => { const p = look & 255; if (!p || look === ROCK) { this.tone(look === ROCK ? 'rock' : SURFS[look >> 8], x, z, H[k], this.slope(k), out); return; } const [a, b] = this.dyes[p - 1]; out[0] = (a >> 16) & 255; out[1] = (a >> 8) & 255; out[2] = a & 255; out[3] = b >> 16; out[4] = (b >> 8) & 255; out[5] = b & 255; };
      const pic = (look: number): number => (look !== ROCK && look & 255 && this.dyes[(look & 255) - 1][0] & EARTHY ? TEX.dirt[0] : TEX[look === ROCK ? 'rock' : SURFS[look >> 8]][0]), pack = (r: number, g: number, b: number): number => (Math.round(r) << 16) | (Math.round(g) << 8) | Math.round(b);
      /** look = first | second << 11, second = 0x7fe: none. */
      const vert = (i: number, j: number, look: number, down: number): number => {
        const one = look & 0x7ff, two = look >> 11; let li = looks.indexOf(look); if (li < 0) { li = looks.length; looks.push(look); } const slot = (((j - J0) * Q + i - I0) * 2 + (down ? 1 : 0)) * 32 + Math.min(31, li); if (S.seen[slot] === S.stamp && S.look[slot] === look) return S.at[slot]; S.seen[slot] = S.stamp; S.look[slot] = look; S.at[slot] = nv;
        // drawn height: under a road the land sinks out of sight, more so in the coarse meshes
        const k = j * N + i; let y = H[k], near = gap[k] < 3; if (lod) for (let b = 1 - st; b < st; b++) for (let a = 1 - st; a < st; a++) { const ii = i + a, jj = j + b; if (ii < 0 || jj < 0 || ii >= N || jj >= N) continue; const q = jj * N + ii; if (gap[q] < 3) { near = true; if (H[q] < y) y = H[q]; } } if (near) y -= drop; y -= down;
        const x = T0 + i * CELL, z = T0 + j * CELL, e = Math.max(1, half); let xl = H[j * N + lim(i - e)], zu = H[lim(j - e) * N + i], furrow = 0; const xr = H[j * N + lim(i + e)], zd = H[lim(j + e) * N + i], ny = 2 * e * CELL;
        // furrows of old rain on steep ground, fading out towards roads, in the red country (rock walls of its own) and far away
        if (lod < 3 && z > -400 && gap[k] > 2) { const steep = Math.hypot(xl - xr, zu - zd) / ny, w = sm(0.20, 0.46, steep) * sm(2, 8, gap[k]) * sm(-400, -340, z) * (lod < 2 ? 1 : 0.55); if (w > 0.02) { water.cut(x, z, (xr - xl) / ny, (zd - zu) / ny, 5.5 * w); xl -= water.o.x * ny; zu -= water.o.z * ny; furrow = water.o.high * w; } }
        const l = Math.sqrt((xl - xr) * (xl - xr) + ny * ny + (zu - zd) * (zu - zd));
        paint(one, x, z, k, col);
        // hollows are darker
        const hollow = (H[j * N + lim(i - 3)] + H[j * N + lim(i + 3)] + H[lim(j - 3) * N + i] + H[lim(j + 3) * N + i]) / 4 - H[k], ao = Math.min(1, Math.max(0.45, 1 - hollow * 0.09 + (furrow < 0 ? furrow * 0.42 : 0))), p3 = nv * 3, p4 = nv * 4;
        S.pos[p3] = x; S.pos[p3 + 1] = y; S.pos[p3 + 2] = z; S.nrm[p4] = ((xl - xr) / l) * 127; S.nrm[p4 + 1] = (ny / l) * 127; S.nrm[p4 + 2] = ((zu - zd) / l) * 127; S.nrm[p4 + 3] = 0; for (let q = 0; q < 3; q++) { S.col[p4 + q] = col[q]; S.col2[p4 + q] = col[q + 3]; } S.col[p4 + 3] = ao * 255; S.col2[p4 + 3] = pic(one);
        S.mat[p4] = Kind.MATTE; S.mat[p4 + 1] = (1 - Math.min(32, gap[k]) / 32) * 255; S.uv[nv * 2] = S.uv[nv * 2 + 1] = S.mat[p4 + 2] = S.mat[p4 + 3] = 0;
        if (two !== 0x7fe) { const a = (i - I0) / st, b = (j - J0) / st; paint(two, x, z, k, sec); S.uv[nv * 2] = pack(sec[0], sec[1], sec[2]); S.uv[nv * 2 + 1] = pack(sec[3], sec[4], sec[5]); S.mat[p4 + 2] = pic(two); S.mat[p4 + 3] = Math.round((two === ROCK ? bare(a, b) : share(a, b, one, two)) * 255); } return nv++;
      };
      for (let b = 0; b < m; b++) for (let a = 0; a < m; a++) {
        const i = I0 + a * st, j = J0 + b * st; let lost = 0, rock = 0; if (!lod) S.cell[b * CH + a] = -1; for (let q = 0; q < st; q++) for (let p = 0; p < st; p++) { const v = veil ? veil[(b * st + q) * CH + a * st + p] : 0; if (v === 2) rock++; else if (v || gone[(j + q) * M + i + p]) lost++; } if (lost > (st * st) / 2 || lost + rock === st * st) continue; /* land beside carved rock is drawn even in a coarse level: better a corner of it too much than a hole */
        const k = j * N + i, o = (b + 1) * W + a + 1; if (Math.max(H[k], H[k + st], H[k + st * N], H[k + st * N + st]) < sea) continue;
        let one = B[o], two = 0x7fe; if (one === NONE) one = SURFS.indexOf('dirt') << 8;
        const rk = Math.max(bare(a, b), bare(a + 1, b), bare(a, b + 1), bare(a + 1, b + 1)); if (rk < 0.45) for (const d of AROUND) { const q = B[o + d]; if (q !== one && q !== NONE) { two = Math.max(one, q); one = Math.min(one, q); break; } } if (two === 0x7fe && rk > 0.04) two = ROCK; /* a little rock counts less than the border between two looks */
        if (!lod) S.cell[b * CH + a] = ni; const look = one | (two << 11), I = S.idx, v0 = vert(i, j, look, 0), v1 = vert(i + st, j, look, 0), v2 = vert(i, j + st, look, 0), v3 = vert(i + st, j + st, look, 0); I[ni++] = v0; I[ni++] = v2; I[ni++] = v1; I[ni++] = v1; I[ni++] = v2; I[ni++] = v3;
        // skirts hide the seam between two levels of detail
        const skirt = (p: number, q: number, x0: number, z0: number, x1: number, z1: number) => { const e = vert(x0, z0, look, sk), f = vert(x1, z1, look, sk); I[ni++] = p; I[ni++] = e; I[ni++] = q; I[ni++] = q; I[ni++] = e; I[ni++] = f; };
        if (a === 0) skirt(v0, v2, i, j, i, j + st); if (a === m - 1) skirt(v3, v1, i + st, j + st, i + st, j); if (b === 0) skirt(v1, v0, i + st, j, i, j); if (b === m - 1) skirt(v2, v3, i, j + st, i + st, j + st);
      }
      at.push(from); cn.push(ni - from);
    }
    const g = new THREE.BufferGeometry(), A = (n: string, d: Float32Array | Int8Array | Uint8Array, w: number, norm = false) => g.setAttribute(n, new THREE.BufferAttribute(d, w, norm));
    A('position', S.pos.slice(0, nv * 3), 3); A('normal', S.nrm.slice(0, nv * 4), 4, true); A('aCol', S.col.slice(0, nv * 4), 4, true); A('aMat', S.mat.slice(0, nv * 4), 4); A('uv', S.uv.slice(0, nv * 2), 2); A('aCol2', S.col2.slice(0, nv * 4), 4);
    if (!ni) return null; g.setIndex(new THREE.BufferAttribute(new Uint16Array(S.idx.subarray(0, ni)), 1)); g.computeBoundingBox(); g.boundingSphere = g.boundingBox!.getBoundingSphere(new THREE.Sphere()); return { geometry: g, at, n: cn };
  }
  private tick = 0;
  /** Picks the level of detail for every chunk and notes the ranges of the coarse ones in view. Call once per frame, costs next to nothing. `all` = make every fine mesh that is needed now. */
  update(cam: V3, all = false, view?: THREE.Frustum): void {
    this.tick++; let make = all ? 99 : 1, fine = 0, changed = false;
    for (const c of this.chunks) {
      const b = c.box, dx = Math.max(b.min.x - cam.x, 0, cam.x - b.max.x), dz = Math.max(b.min.z - cam.z, 0, cam.z - b.max.z), dy = Math.max(0, cam.y - b.max.y), d = Math.sqrt(dx * dx + dz * dz + dy * dy); let l = d < LOD[0] ? 0 : d < LOD[1] ? 1 : d < LOD[2] ? 2 : 3; if (l > c.lod && d < LOD[c.lod] + 15) l = c.lod; if (l === 3 && b.max.y - b.min.y > 52) l = 2; /* hills keep their shape */ c.lod = l;
      if (l === 0) { c.used = this.tick; if (!c.mesh && make > 0) { make--; const g = this.chunkGeometry(c.cx, c.cz, 0, 0); if (g) { const m = (c.mesh = new THREE.Mesh(letGo(this.withRuts(g.geometry, c.cx, c.cz)), this.look)); m.name = 'land-near'; m.matrixAutoUpdate = false; m.updateMatrix(); this.root.add(m); } } }
      if (c.mesh) { c.mesh.visible = l === 0; fine++; }
      const state = (l === 0 && c.mesh) || (d > LOD[3] && b.max.y < PEAK) || (view && !view.intersectsBox(this.bigger.copy(b).expandByScalar(10))) ? 0 : Math.max(1, l); if (state !== c.state) { c.state = state; changed = true; }
    }
    if (changed && this.coarse) {
      const S = this.shown; if (S.at.length < this.chunks.length) { const n = NC * NC; S.at = new Uint32Array(n); S.n = new Uint32Array(n); S.box = new Float32Array(n * 6); } let n = 0; for (const c of this.chunks) if (c.state && c.n[c.state - 1]) { S.at[n] = c.at[c.state - 1]; S.n[n] = c.n[c.state - 1]; const b = c.box, o = n++ * 6; S.box[o] = b.min.x; S.box[o + 1] = b.min.y; S.box[o + 2] = b.min.z; S.box[o + 3] = b.max.x; S.box[o + 4] = b.max.y; S.box[o + 5] = b.max.z; }
      S.k = n; this.coarse.visible = n > 0; // the list itself lies on the graphics chip and never changes: only the ranges do
    }
    if (fine > 26) { let old: TerrainChunk | null = null; for (const c of this.chunks) if (c.mesh && c.lod > 0 && (!old || c.used < old.used)) old = c; if (old) { this.root.remove(old.mesh!); old.mesh!.geometry.dispose(); old.mesh = null; } }
  }
  /** Forget the working copies that only the build needs. */
  release(): void { this.L = this.H; this.shapes.length = this.pads.length = this.lines.length = this.paints.length = this.worn.length = 0; }
}
