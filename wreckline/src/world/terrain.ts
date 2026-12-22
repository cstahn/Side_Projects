/**
 * TERRAIN: the land of Splinter Bay. baseHeight() from plan.ts, reshaped by districts, bent to meet every road.
 *
 * FOR DISTRICT BUILDERS ---------------------------------------------------------------------------------------------------
 * Give your DistrictModule the optional hook  `land?(t: Terrain): void`. All land() hooks run before any build(). In it:
 *
 *   t.shape((x, z, y) => newY, rect?)          free reshaping. In order, before pads and roads. rect limits where it is asked.
 *   t.pad(poly, y | (x, z) => y, { blend: 12, surf })   flat place that blends out over `blend` metres. Roads win over pads.
 *   t.path(points, halfWidth, { blend, surf }) land for a track that is not in the lane graph (dirt cuts, arroyos). Point y = its height, always lifted or cut to it.
 *   t.floor(poly, y?)                          "I draw AND collide this myself". Land is neither drawn nor collided inside.
 *                                              y (number or function) = the land around it meets that height. Left out = normal land height.
 *   t.hole(poly)                               the same, without touching heights (tunnel mouths). Cells are 4 m: hide the rim.
 *   t.dry(poly)                                no sea in here. The water sheet at y = -2 shows wherever land is lower than that and inside floors
 *                                              and holes; say dry for docks, cellars and subways. Other water: b.water(poly, y) in build() (cars splash).
 *   t.surf(poly | (x, z) => boolean, 'rock'|'sand'|'dirt'|'grass'|'concrete'|'asphalt', { col, col2, rect })   material by hand.
 *                                              Automatic otherwise: steeper than about 38 degrees = strata rock, the rest by region.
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
 * WHAT IT IS: 4 m grid over 2240 x 2240 m, 160 m chunks, 3 levels of detail (4, 8, 16 m) with skirts, one draw call per chunk,
 * one Rapier heightfield per chunk (a triangle mesh where there are holes). groundY() is a few array reads.
 */
import * as THREE from 'three';
import type { ColliderDesc } from '@dimforge/rapier3d-compat';
import type { Game, IPhysics, SurfaceKind } from '../core/contracts';
import type { V3 } from '../core/types';
import { Kind } from '../render/kinds';
import type { LaneGraph, RoadSegment } from './lanes';
import { baseHeight, coastZ, SEA_Y } from './districts/plan';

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
const LOD: readonly number[] = [170, 420, 1350];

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
const hard = { concrete: [0x787486, 0x444052] as Pair, asphalt: [0x444456, 0x20202c] as Pair };
/** Colours by region: [colour, second colour]. Dark enough for midnight, never plain grey. */
const TONES: Tone[] = [
  /* city  */ { rock: [0x5c5266, 0x7a6a78], sand: [0x7a6450, 0x483a3c], dirt: [0x5e5148, 0x3a3236], grass: [0x4e4840, 0x3e5a40], auto: 'grass', ...hard },
  /* west  */ { rock: [0x4c5058, 0x66686c], sand: [0x6a6456, 0x3a3c40], dirt: [0x585650, 0x30383a], grass: [0x4c4a42, 0x3a5648], auto: 'dirt', ...hard },
  /* north */ { rock: [0xa04c38, 0xc87c54], sand: [0xa05c42, 0x64343a], dirt: [0x8c5440, 0x54303a], grass: [0x8a5040, 0x6a6038], auto: 'sand', ...hard },
  /* south */ { rock: [0x70605c, 0x92806c], sand: [0xb0906c, 0x6e5a58], dirt: [0x7c6450, 0x4a3c40], grass: [0x5c5444, 0x4a6e48], auto: 'grass', ...hard },
  /* east  */ { rock: [0x4c4a58, 0x6c6876], sand: [0x6e6456, 0x443e44], dirt: [0x564a42, 0x342e34], grass: [0x463e38, 0x2e4e3c], auto: 'grass', ...hard },
];
const regW = [0, 0, 0, 0, 0];
/** How much of each region is here, sums to 1. The returned array is reused. */
function regions(x: number, z: number): number[] {
  const n = sm(-370, -450, z), s = sm(400, 470, z), e = sm(500, 580, x) * (1 - n) * (1 - sm(380, 460, z)), w = sm(-430, -510, x) * (1 - n) * (1 - s * sm(-420, -330, x)), so = s * (1 - w), c = (1 - e) * (1 - w) * (1 - s) * (1 - n), S = c + w + n + so + e || 1;
  regW[0] = c / S; regW[1] = w / S; regW[2] = n / S; regW[3] = so / S; regW[4] = e / S; return regW;
}

export interface TerrainChunk { mesh: THREE.Mesh; box: THREE.Box3; at: number[]; n: number[]; lod: number }

export class Terrain {
  /** Heights of the grid, road surfaces included. Valid after compute(). */
  readonly H = new Float32Array(N * N);
  /** Land without roads (after shapes and pads). */
  private L = new Float32Array(N * N);
  /** Metres outside the asphalt of the nearest road that lies on land, 255 = far. 0 = under a road. */
  readonly roadGap = new Uint8Array(N * N).fill(255);
  /** Per cell: 1 = not drawn, not collided. */
  readonly gone = new Uint8Array(M * M);
  private kind = new Uint8Array(M * M); private paintOf = new Uint8Array(M * M);
  private shapes: { f: (x: number, z: number, y: number) => number; r: Rect }[] = []; private pads: Pad[] = []; private lines: Line[] = []; private holes: { p: readonly P2[]; all: boolean }[] = []; private paints: Paint[] = []; private opts = new Map<string, RoadOpts>();
  readonly chunks: TerrainChunk[] = []; readonly root = new THREE.Group(); ready = false;
  readonly stats = { ms: 0, meshMs: 0, triangles: 0, chunks: 0, colliders: 0 };
  /** The joined roads of the whole map, ready to use inside land(). */
  get graph(): LaneGraph { return this.graphs[0]; }
  constructor(private graphs: readonly LaneGraph[] = []) { this.root.name = 'terrain'; }

  // ---------------------------------------------------------------- what districts may ask for
  shape(f: (x: number, z: number, y: number) => number, r: Rect = TERRAIN_BOUNDS): void { this.shapes.push({ f, r }); }
  pad(p: readonly P2[], y: number | ((x: number, z: number) => number), o: { blend?: number; surf?: Surf } = {}): void { this.pads.push({ p: [...p], y: typeof y === 'number' ? () => y : y, blend: o.blend ?? 12, floor: false }); if (o.surf) this.surf(p, o.surf); }
  path(pts: readonly V3[], halfWidth: number, o: RoadOpts & { surf?: Surf } = {}): void { this.lines.push({ pts: [...pts], hw: halfWidth, o: { flat: 1.5, raised: false, ...o }, road: false }); if (o.surf) this.paints.push({ hit: (x, z) => lineDist(pts, x, z) < halfWidth + 0.8, box: boxOf(pts.map((p) => [p.x, p.z] as const), halfWidth + 1), surf: SURFS.indexOf(o.surf) }); }
  floor(p: readonly P2[], y?: number | ((x: number, z: number) => number)): void { this.holes.push({ p: [...p], all: true }); if (y !== undefined) this.pads.push({ p: [...p], y: typeof y === 'number' ? () => y : y, blend: 16, floor: true }); }
  hole(p: readonly P2[]): void { this.holes.push({ p: [...p], all: false }); }
  private dries: { p: readonly P2[]; r: Rect }[] = [];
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
    this.markHoles(); lap(); yield 0.85; go(); this.markSurf(); lap(); this.ready = true; yield 1;
  }
  /** Every grid point inside a rectangle. */
  private each(r: Rect, f: (k: number, x: number, z: number) => void): void {
    const i0 = lim(Math.ceil((r.minX - T0) / CELL)), i1 = lim(Math.floor((r.maxX - T0) / CELL)), j0 = lim(Math.ceil((r.minZ - T0) / CELL)), j1 = lim(Math.floor((r.maxZ - T0) / CELL));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) f(j * N + i, T0 + i * CELL, T0 + j * CELL);
  }
  private *roads(lap: () => void, go: () => void): Generator<number> {
    const n = N * N, D = new Float32Array(n), Y = new Float32Array(n), K = new Float32Array(n), stamp = new Int32Array(n), SQ = new Float32Array(n), SY = new Float32Array(n), W = new Float32Array(n), core = new Float32Array(n).fill(1e9), touched = new Int32Array(n), { H, L, roadGap: gap } = this;
    const lines = [...this.lines]; for (const g of this.graphs) for (const s of g.segments) lines.push({ pts: s.full, hw: s.halfWidth, o: this.opts.get(s.road) ?? {}, road: true });
    for (let q = 0; q < lines.length; q++) {
      const { pts, hw, o, road } = lines[q], flat = o.flat ?? FLAT, reach = hw + flat + (o.blend ?? 40), up = this.lift(pts, o), id = q + 1; let nt = 0;
      for (let i = 0; i + 1 < pts.length; i++) {
        const a = pts[i], b = pts[i + 1], dx = b.x - a.x, dz = b.z - a.z, l2 = dx * dx + dz * dz; if (l2 < 1e-6) continue; const l = Math.sqrt(l2), m = hw + 1.5;
        const i0 = lim(Math.ceil((Math.min(a.x, b.x) - reach - T0) / CELL)), i1 = lim(Math.floor((Math.max(a.x, b.x) + reach - T0) / CELL)), j0 = lim(Math.ceil((Math.min(a.z, b.z) - reach - T0) / CELL)), j1 = lim(Math.floor((Math.max(a.z, b.z) + reach - T0) / CELL));
        for (let j = j0; j <= j1; j++) for (let k = j * N + i0, e = j * N + i1, uz = T0 + j * CELL - a.z, ux = T0 + i0 * CELL - a.x; k <= e; k++, ux += CELL) {
          let t = (ux * dx + uz * dz) / l2; t = t < 0 ? 0 : t > 1 ? 1 : t; const ex = ux - dx * t, ez = uz - dz * t, d = Math.sqrt(ex * ex + ez * ez); if (d > reach) continue;
          if (stamp[k] !== id) { stamp[k] = id; touched[nt++] = k; } else if (d >= D[k]) continue;
          let y = a.y + (b.y - a.y) * t; const bank = (a.b ?? 0) + ((b.b ?? 0) - (a.b ?? 0)) * t; if (bank) { const side = (uz * dx - ux * dz) / l; y += bank * (side < -m ? -m : side > m ? m : side); }
          D[k] = d; Y[k] = y; K[k] = up[i] + (up[i + 1] - up[i]) * t;
        }
      }
      for (let c = 0; c < nt; c++) {
        const k = touched[c], d = D[k], y = Y[k], e = Math.max(0, d - hw - flat), len = o.blend ?? Math.min(40, 12 + Math.abs(y - L[k]) * 1.15); if (road && K[k] > 0.5) { const g = Math.min(254, Math.max(0, Math.floor(d - hw))); if (g < gap[k]) gap[k] = g; }
        if (e >= len) continue; const f = (1 - sm(0, len, e)) * K[k]; if (f <= 0) continue;
        if (e === 0 && K[k] > 0.5) { // two roads over each other: the lower one shapes the land
          if (y > core[k] + 2.5) continue; if (y < core[k] - 2.5) SQ[k] = SY[k] = 0; if (y < core[k]) core[k] = y;
        }
        const w = ((road ? 8 : 1) * f) / ((e + 0.5) * (e + 0.5)); SQ[k] += w; SY[k] += w * y; if (f > W[k]) W[k] = f;
      }
      if (q % 6 === 5) { lap(); yield 0.35 + (0.45 * q) / lines.length; go(); }
    }
    for (let k = 0; k < n; k++) if (SQ[k] > 0) H[k] = L[k] + (SY[k] / SQ[k] - L[k]) * W[k];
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
        const w = regions(x, z), y = (a + d) / 2; void gap; let r = 0; for (let q = 1; q < 5; q++) if (w[q] > w[r]) r = q; s = TONES[r].auto;
        if (y < 5 && x > -420 && z > coastZ(x) - 75 - 12 * Math.sin(x * 0.03)) s = 'sand';
      }
      kind[j * M + i] = SURFS.indexOf(s);
    }
    this.paints.forEach((p, q) => this.cells(p.box, (c, x, z) => { if (p.hit(x + CELL / 2, z + CELL / 2)) { kind[c] = p.surf; paintOf[c] = p.col !== undefined && q < 254 ? q + 1 : 0; } }));
  }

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
  /** Metres along seg.pts where the road stands free above the land (build a deck there). `min` = gap that counts. */
  raisedRanges(seg: Pick<RoadSegment, 'pts' | 'halfWidth'>, min = 0.45): [number, number][] {
    const out: [number, number][] = [], p: readonly Pt[] = seg.pts, w = seg.halfWidth - 0.5; let s = 0, on = -1;
    const free = (x: number, y: number, z: number, nx: number, nz: number, b: number): boolean => y - this.groundY(x, z) > min || y + b * w - this.groundY(x + nx * w, z + nz * w) > min + 0.25 || y - b * w - this.groundY(x - nx * w, z - nz * w) > min + 0.25;
    for (let i = 0; i + 1 < p.length; i++) {
      const a = p[i], b = p[i + 1], l = Math.hypot(b.x - a.x, b.z - a.z) || 1e-6, n = Math.max(1, Math.ceil(l / 2));
      for (let k = 0; k < n; k++) { const t = k / n, f = free(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, a.z + (b.z - a.z) * t, -(b.z - a.z) / l, (b.x - a.x) / l, (a.b ?? 0) + ((b.b ?? 0) - (a.b ?? 0)) * t); if (f && on < 0) on = s + l * t; else if (!f && on >= 0) { out.push([on, s + l * t]); on = -1; } }
      s += l;
    }
    if (on >= 0) out.push([on, s]); for (let i = out.length - 1; i > 0; i--) if (out[i][0] - out[i - 1][1] < 12) { out[i - 1][1] = out[i][1]; out.splice(i, 1); } // little gaps are not worth two abutments
    return out;
  }

  // ---------------------------------------------------------------- physics
  /** One collider per chunk on a fixed body. */
  colliders(ph: IPhysics, layer = 1): number { let n = 0; for (const k of this.colliderSteps(ph, layer)) n = k; return n; }
  *colliderSteps(ph: IPhysics, layer = 1): Generator<number> {
    const R = ph.R, body = ph.world.createRigidBody(R.RigidBodyDesc.fixed()), G = ph.groups(layer, 0xffff), Q = CH + 1, S = CH * CELL, { H, gone, kind } = this; let n = 0;
    for (let cz = 0; cz < NC; cz++) for (let cx = 0; cx < NC; cx++) {
      let lost = 0; const cnt = [0, 0, 0, 0, 0, 0]; for (let j = 0; j < CH; j++) for (let i = 0; i < CH; i++) { const c = (cz * CH + j) * M + cx * CH + i; if (gone[c]) lost++; else cnt[kind[c]]++; } if (lost === CH * CH) continue;
      let d: ColliderDesc; const h = (i: number, j: number) => H[(cz * CH + j) * N + cx * CH + i];
      if (!lost) { const a = new Float32Array(Q * Q); for (let i = 0; i <= CH; i++) for (let j = 0; j <= CH; j++) a[i * Q + j] = h(i, j); d = R.ColliderDesc.heightfield(CH, CH, a, { x: S, y: 1, z: S }, R.HeightFieldFlags.FIX_INTERNAL_EDGES).setTranslation(T0 + (cx + 0.5) * S, 0, T0 + (cz + 0.5) * S); }
      else {
        const pts = new Float32Array(Q * Q * 3), ix: number[] = []; for (let j = 0; j <= CH; j++) for (let i = 0; i <= CH; i++) { const o = (j * Q + i) * 3; pts[o] = T0 + (cx * CH + i) * CELL; pts[o + 1] = h(i, j); pts[o + 2] = T0 + (cz * CH + j) * CELL; }
        for (let j = 0; j < CH; j++) for (let i = 0; i < CH; i++) if (!gone[(cz * CH + j) * M + cx * CH + i]) { const k = j * Q + i; ix.push(k, k + Q, k + 1, k + 1, k + Q, k + Q + 1); }
        d = R.ColliderDesc.trimesh(pts, Uint32Array.from(ix), R.TriMeshFlags.FIX_INTERNAL_EDGES);
      }
      ph.tag(ph.world.createCollider(d.setCollisionGroups(G).setFriction(0.7).setRestitution(0.05), body), { kind: 'world', surface: PHYS[SURFS[cnt.indexOf(Math.max(...cnt))]] }); n++; if (n % 6 === 0) yield n;
    }
    this.stats.colliders = n; yield n;
  }

  // ---------------------------------------------------------------- drawing
  meshes(gfx: Pick<Game['gfx'], 'material'>): THREE.Group { for (const _ of this.meshSteps(gfx)) void _; return this.root; }
  *meshSteps(gfx: Pick<Game['gfx'], 'material'>): Generator<number> {
    const m = gfx.material('terrain'); m.polygonOffset = true; m.polygonOffsetFactor = 1; m.polygonOffsetUnits = 6; let k = 0, t0 = performance.now(); this.stats.meshMs = 0;
    for (let cz = 0; cz < NC; cz++) for (let cx = 0; cx < NC; cx++) {
      const g = this.chunkGeometry(cx, cz); k++; if (!g) continue;
      const mesh = new THREE.Mesh(g.geometry, m); mesh.name = 'land'; mesh.matrixAutoUpdate = false; mesh.updateMatrix(); this.root.add(mesh); this.chunks.push({ mesh, box: g.geometry.boundingBox!, at: g.at, n: g.n, lod: 2 }); g.geometry.setDrawRange(g.at[2], g.n[2]);
      if (k % 5 === 0) { this.stats.meshMs += performance.now() - t0; yield k / (NC * NC); t0 = performance.now(); }
    }
    this.stats.chunks = this.chunks.length; this.stats.triangles = this.chunks.reduce((s, c) => s + c.n[0] / 3, 0); this.stats.meshMs += performance.now() - t0; yield 1;
  }
  /** Colour and second colour (six numbers 0..255) of the land at a grid point. */
  private tone(s: Surf, x: number, z: number, y: number, k: number, out: number[]): void {
    const w = regions(x, z); for (let i = 0; i < 6; i++) out[i] = 0;
    for (let r = 0; r < 5; r++) { if (w[r] < 0.01) continue; const [a, b] = TONES[r][s]; out[0] += (a >> 16) * w[r]; out[1] += ((a >> 8) & 255) * w[r]; out[2] += (a & 255) * w[r]; out[3] += (b >> 16) * w[r]; out[4] += ((b >> 8) & 255) * w[r]; out[5] += (b & 255) * w[r]; }
    // bare earth beside roads and on steep banks: grass fades out without an edge
    if (s === 'grass' || s === 'sand') { const steep = Math.max(Math.abs(this.H[lim(k + 1, N * N - 1)] - this.H[lim(k - 1, N * N - 1)]), Math.abs(this.H[lim(k + N, N * N - 1)] - this.H[lim(k - N, N * N - 1)])) / (2 * CELL), e = Math.max(1 - sm(1, 11, this.roadGap[k]), 0.85 * sm(0.42, 0.8, steep)); if (e > 0.01) for (let r = 0; r < 5; r++) { if (w[r] < 0.01) continue; const [a, b] = TONES[r].dirt, q = e * w[r]; out[0] += ((a >> 16) - out[0]) * q; out[1] += (((a >> 8) & 255) - out[1]) * q; out[2] += ((a & 255) - out[2]) * q; out[3] += ((b >> 16) - out[3]) * q; out[4] += (((b >> 8) & 255) - out[4]) * q; out[5] += ((b & 255) - out[5]) * q; } }
    // broad patches so big slopes do not look like one sheet; darker and damp at the water line and beside roads
    const n = 1 + 0.13 * Math.sin(x * 0.037 + Math.sin(z * 0.021) * 2) * Math.cos(z * 0.043 + 1.3) + 0.08 * Math.sin(x * 0.11 + z * 0.09), q = n * (0.62 + 0.38 * sm(SEA_Y - 0.5, SEA_Y + 2.2, y)) * (0.8 + 0.2 * sm(0, 9, this.roadGap[k])); for (let i = 0; i < 6; i++) out[i] = Math.min(255, out[i] * q);
  }
  private chunkGeometry(cx: number, cz: number): { geometry: THREE.BufferGeometry; at: number[]; n: number[] } | null {
    const { H, gone, kind, paintOf, roadGap: gap } = this, I0 = cx * CH, J0 = cz * CH, sea = SEA_Y - 0.4; let any = false;
    for (let j = J0; j < J0 + CH && !any; j++) for (let i = I0; i < I0 + CH; i++) { const k = j * N + i; if (!gone[j * M + i] && Math.max(H[k], H[k + 1], H[k + N], H[k + N + 1]) > sea) { any = true; break; } } if (!any) return null;
    const P: number[] = [], Nr: number[] = [], C: number[] = [], Mt: number[] = [], UV: number[] = [], C2: number[] = [], I: number[] = [], at = [0, 0, 0], cn = [0, 0, 0], col = [0, 0, 0, 0, 0, 0];
    for (let lod = 0; lod < 3; lod++) {
      const st = 1 << lod, at0 = I.length, seen = new Map<number, number>(), drop = [0.1, 0.35, 0.9][lod];
      /** Drawn height: under a road the land sinks out of sight, more so in the coarse meshes. */
      const Y = (i: number, j: number): number => {
        const k = j * N + i; let y = H[k], near = gap[k] < 3;
        if (lod) for (let b = 1 - st; b < st; b++) for (let a = 1 - st; a < st; a++) { const ii = i + a, jj = j + b; if (ii < 0 || jj < 0 || ii >= N || jj >= N) continue; const q = jj * N + ii; if (gap[q] < 3) { near = true; if (H[q] < y) y = H[q]; } }
        return near ? y - drop : y;
      };
      const vert = (i: number, j: number, s: number, axis: number, paint: number, down: number): number => {
        const key = ((j * N + i) * 2 + (down ? 1 : 0)) * 4096 + s * 512 + axis * 256 + paint, old = seen.get(key); if (old !== undefined) return old;
        const k = j * N + i, x = T0 + i * CELL, z = T0 + j * CELL, y = Y(i, j) - down, e = Math.max(1, st >> 1), xl = H[j * N + lim(i - e)], xr = H[j * N + lim(i + e)], zu = H[lim(j - e) * N + i], zd = H[lim(j + e) * N + i], ny = 2 * e * CELL, l = Math.hypot(xl - xr, ny, zu - zd), sf = SURFS[s], [layer, us, gloss] = TEX[sf];
        this.tone(sf, x, z, H[k], k, col); if (paint) { const p = this.paints[paint - 1], a = p.col!, b = p.col2 ?? a; col[0] = a >> 16; col[1] = (a >> 8) & 255; col[2] = a & 255; col[3] = b >> 16; col[4] = (b >> 8) & 255; col[5] = b & 255; }
        // hollows are darker
        const hollow = (H[j * N + lim(i - 3)] + H[j * N + lim(i + 3)] + H[lim(j - 3) * N + i] + H[lim(j + 3) * N + i]) / 4 - H[k], ao = Math.min(1, Math.max(0.45, 1 - hollow * 0.09));
        P.push(x, y, z); Nr.push(((xl - xr) / l) * 127, (ny / l) * 127, ((zu - zd) / l) * 127, 0); C.push(col[0], col[1], col[2], ao * 255); Mt.push(Kind.MATTE, gloss * 255, 0, 0); if (lod === 2) { const o = C.length - 4; for (let q = 0; q < 3; q++) C[o + q] = col[q] * 0.68 + col[q + 3] * 0.32; } C2.push(col[3], col[4], col[5], lod === 2 ? 0 : layer); // far away the pictures would only shimmer
        if (s === 0) UV.push((axis ? z : x) / us, (y + (axis ? x : z) * 0.12) / us); else UV.push(x / us, z / us); const v = P.length / 3 - 1; seen.set(key, v); return v;
      };
      const sk = 1.5 + st * 1.2;
      for (let j = J0; j < J0 + CH; j += st) for (let i = I0; i < I0 + CH; i += st) {
        let lost = 0; for (let b = 0; b < st; b++) for (let a = 0; a < st; a++) if (gone[(j + b) * M + i + a]) lost++; if (lost > (st * st) / 2) continue;
        const k = j * N + i, a = H[k], b = H[k + st], c = H[k + st * N], d = H[k + st * N + st]; if (Math.max(a, b, c, d) < sea) continue;
        const cell = (j + (st >> 1)) * M + i + (st >> 1), s = kind[cell], pt = paintOf[cell], axis = s === 0 && Math.abs(b + d - a - c) > Math.abs(c + d - a - b) ? 1 : 0;
        const v0 = vert(i, j, s, axis, pt, 0), v1 = vert(i + st, j, s, axis, pt, 0), v2 = vert(i, j + st, s, axis, pt, 0), v3 = vert(i + st, j + st, s, axis, pt, 0); I.push(v0, v2, v1, v1, v2, v3);
        // skirts hide the seam between two levels of detail
        const skirt = (p: number, q: number, x0: number, z0: number, x1: number, z1: number) => { const e = vert(x0, z0, s, axis, pt, sk), f = vert(x1, z1, s, axis, pt, sk); I.push(p, e, q, q, e, f); };
        if (i === I0) skirt(v0, v2, i, j, i, j + st); if (i === I0 + CH - st) skirt(v3, v1, i + st, j + st, i + st, j); if (j === J0) skirt(v1, v0, i + st, j, i, j); if (j === J0 + CH - st) skirt(v2, v3, i, j + st, i + st, j + st);
      }
      at[lod] = at0; cn[lod] = I.length - at0;
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(P), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(Nr), 4, true)); g.setAttribute('aCol', new THREE.BufferAttribute(new Uint8Array(C), 4, true)); g.setAttribute('aMat', new THREE.BufferAttribute(new Uint8Array(Mt), 4, false)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(UV), 2)); g.setAttribute('aCol2', new THREE.BufferAttribute(new Uint8Array(C2), 4, false));
    g.setIndex(new THREE.BufferAttribute(P.length / 3 > 65535 ? new Uint32Array(I) : new Uint16Array(I), 1)); g.computeBoundingBox(); g.boundingSphere = g.boundingBox!.getBoundingSphere(new THREE.Sphere()); return { geometry: g, at, n: cn };
  }
  /** Picks the level of detail for every chunk. Call once per frame, costs next to nothing. */
  update(cam: V3): void {
    for (const c of this.chunks) {
      const b = c.box, d = Math.hypot(Math.max(b.min.x - cam.x, 0, cam.x - b.max.x), Math.max(b.min.z - cam.z, 0, cam.z - b.max.z), Math.max(0, cam.y - b.max.y)); let l = d < LOD[0] ? 0 : d < LOD[1] ? 1 : 2; if (l > c.lod && d < LOD[c.lod] + 15) l = c.lod;
      c.mesh.visible = d < LOD[2]; if (l !== c.lod) { c.lod = l; c.mesh.geometry.setDrawRange(c.at[l], c.n[l]); }
    }
  }
  /** Forget the working copies that only the build needs. */
  release(): void { this.L = this.H; this.shapes.length = this.pads.length = this.lines.length = 0; }
}
