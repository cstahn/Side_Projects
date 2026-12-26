/**
 * WORLD BUILDER: collects geometry into one merged mesh per 160 m chunk and variant, plus static colliders, lamps,
 * prop placements, set-piece anchors, spawn points and the ground-height lookup. Nothing here touches the GPU or Rapier
 * until `finish()` / `colliders()` is called, so tests can build the world headless.
 *
 * Conventions: metres, +Y up, heading 0 looks along -Z, footprints run COUNTER-CLOCKWISE seen from above (north up).
 * A wall from a to b shows its outside to somebody who sees a on the left and b on the right.
 */
import * as THREE from 'three';
import type { Game, IPhysics, LampDef, SpawnPoint, SurfaceKind } from '../core/contracts';
import type { V3 } from '../core/types';
import { Kind } from '../render/kinds';
import type { GuideSign } from './districts/guide';
import type { LaneGraph } from './lanes';
import type { Terrain } from './terrain';
import type { Pane } from './shopglass';

export type P2 = readonly [number, number];
export type VariantId = 'world' | 'road' | 'terrain';
const VARIANTS: VariantId[] = ['world', 'road', 'terrain'];
export const CHUNK = 160;
/** From these distances on, shapes are left out that would cover less than about 20, 40, 66 pixels or be thinner than 0.6 of one (glowing ones stay much longer, or neon letters would lose their short strokes). */
export const SIZE_AT = [60, 120, 220] as const;
/** Is a shape with this surface and this length worth drawing from d metres away? One pixel is about d / 600 metres wide. */
export const worth = (area: number, length: number, d: number, glows = false): boolean => { const p = d / 600, k = glows ? 9 : 1; return area * k >= Math.min(66, d * 0.36) * p * p && area * k >= 0.6 * p * length; };
/** Beyond a few hundred metres everything in a square this big is drawn as one silhouette. */
export const FAR_TILE = 480;

/** Surface look. `us`/`vs` = metres per texture repeat (or 1 for atlas rects given explicitly). */
export interface Mat {
  col: number; col2: number; layer: number; kind: number; gloss: number; glow: number; seed: number; us: number; vs: number; variant: VariantId;
}
export function mat(col: number, o: Partial<Mat> & { m?: number } = {}): Mat {
  const s = o.m ?? 4;
  return { col, col2: o.col2 ?? col, layer: o.layer ?? 0, kind: o.kind ?? Kind.MATTE, gloss: o.gloss ?? 0, glow: o.glow ?? 0, seed: o.seed ?? 0, us: o.us ?? s, vs: o.vs ?? s, variant: o.variant ?? 'world' };
}
export const glow = (col: number, power = 0.8): Mat => mat(col, { kind: Kind.GLOW, glow: power });
export const withMat = (m: Mat, o: Partial<Mat>): Mat => ({ ...m, ...o });

// ------------------------------------------------------------------ geometry sink
type Buf = Float32Array | Int8Array | Uint8Array | Uint32Array;
/** Outgrown buffers go back on the shelf for the next chunk that grows, which saves most of the garbage of a build. */
const shelf = new Map<string, Buf[]>();
const take = <T extends Buf>(C: new (n: number) => T, n: number): T => (shelf.get(C.name + n)?.pop() as T | undefined) ?? new C(n);
const give = (a: Buf): void => { const k = a.constructor.name + a.length, l = shelf.get(k); l ? l.push(a) : shelf.set(k, [a]); };
class Sink {
  cap = 2048; n = 0;
  pos = take(Float32Array, 6144); nrm = take(Int8Array, 8192); col = take(Uint8Array, 8192); mat = take(Uint8Array, 8192); uv = take(Float32Array, 4096); col2 = take(Uint8Array, 8192);
  mass: Uint32Array = take(Uint32Array, 4096); nm = 0; det: Uint32Array = take(Uint32Array, 4096); nd = 0; /** First and last vertex of things that count as one shape, see WorldBuilder.whole(). */ one: number[] = []; /** First vertex, last vertex, level: see WorldBuilder.until(). */ near: number[] = [];
  constructor(readonly variant: VariantId, readonly cx: number, readonly cz: number) {}
  append(o: Sink): void {
    while (this.n + o.n > this.cap) this.grow(); const b = this.n; this.pos.set(o.pos.subarray(0, o.n * 3), b * 3); this.nrm.set(o.nrm.subarray(0, o.n * 4), b * 4); this.col.set(o.col.subarray(0, o.n * 4), b * 4); this.mat.set(o.mat.subarray(0, o.n * 4), b * 4); this.uv.set(o.uv.subarray(0, o.n * 2), b * 2); this.col2.set(o.col2.subarray(0, o.n * 4), b * 4); this.n += o.n;
    const add = (dst: Uint32Array, n: number, src: Uint32Array, m: number): Uint32Array => { if (n + m > dst.length) { const q = new Uint32Array((n + m) * 2); q.set(dst.subarray(0, n)); dst = q; } for (let i = 0; i < m; i++) dst[n + i] = src[i] + b; return dst; };
    this.mass = add(this.mass, this.nm, o.mass, o.nm); this.nm += o.nm; this.det = add(this.det, this.nd, o.det, o.nd); this.nd += o.nd; for (const i of o.one) this.one.push(i + b); for (let i = 0; i < o.near.length; i += 3) this.near.push(o.near[i] + b, o.near[i + 1] + b, o.near[i + 2]);
  }
  /**
   * Order for drawing: shapes that matter from far away first, small ones later, `detail` last, so one draw range is one level of detail.
   * A shape = triangles that share corners (a wall, a kerb, a pipe); what counts is its whole surface. Writes the new index list and
   * returns the old number of every vertex. Vertices move along with their shapes, which also keeps the baked file small.
   */
  sorted(idx: Uint16Array | Uint32Array): { from: Uint32Array; lods: [number, number, number]; big: number } {
    const n = this.n, up = new Uint32Array(n), P = this.pos, M = this.mat, { mass, det, nm, nd } = this; for (let i = 0; i < n; i++) up[i] = i;
    const root = (i: number): number => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; }, join = (a: number, b: number): void => { a = root(a); b = root(b); if (a < b) up[b] = a; else if (b < a) up[a] = b; };
    for (const [I, c] of [[mass, nm], [det, nd]] as const) for (let k = 0; k < c; k += 3) { join(I[k], I[k + 1]); join(I[k], I[k + 2]); }
    for (let k = 0; k < this.one.length; k += 2) for (let i = this.one[k] + 1; i <= this.one[k + 1]; i++) join(this.one[k], i);
    const size = new Float32Array(n), lo = new Float32Array(n * 3).fill(1e9), hi = new Float32Array(n * 3).fill(-1e9), last = new Uint8Array(n); for (let i = 0; i < n; i++) { const r = root(i) * 3; for (let e = 0; e < 3; e++) { const x = P[i * 3 + e]; if (x < lo[r + e]) lo[r + e] = x; if (x > hi[r + e]) hi[r + e] = x; } } for (let k = 0; k < nd; k += 3) last[root(det[k])] = 1;
    for (let k = 0; k < nm; k += 3) { const a = mass[k] * 3, b = mass[k + 1] * 3, c = mass[k + 2] * 3, ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2]; size[root(mass[k])] += Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2; }
    // level 0 = seen from anywhere ... 3 = only up close, 4 = detail
    const least = new Uint8Array(n); for (let k = 0; k < this.near.length; k += 3) for (let i = this.near[k]; i <= this.near[k + 1]; i++) { const r = root(i); if (least[r] < this.near[k + 2]) least[r] = this.near[k + 2]; }
    const level = new Uint8Array(n), count = [0, 0, 0, 0, 0]; for (let i = 0; i < n; i++) { const r = root(i); if (r === i) { const g = M[i * 4] === Kind.GLOW, a = size[i] * (M[i * 4] === Kind.WINDOW ? 2 : 1), l = Math.hypot(hi[i * 3] - lo[i * 3], hi[i * 3 + 1] - lo[i * 3 + 1], hi[i * 3 + 2] - lo[i * 3 + 2]); level[i] = last[i] ? 4 : worth(a, l, SIZE_AT[2], g) ? 0 : worth(a, l, SIZE_AT[1], g) ? 1 : worth(a, l, SIZE_AT[0], g) ? 2 : 3; if (level[i] < least[i]) level[i] = least[i]; } else level[i] = level[r]; count[level[i]]++; }
    const at = [0, 0, 0, 0, 0], to = new Uint32Array(n), from = new Uint32Array(n); for (let l = 1; l < 5; l++) at[l] = at[l - 1] + count[l - 1]; for (let i = 0; i < n; i++) { const j = at[level[i]]++; to[i] = j; from[j] = i; }
    let w = 0, big = 0; const lods: [number, number, number] = [0, 0, 0]; for (let l = 0; l < 5; l++) { for (const [I, c] of [[mass, nm], [det, nd]] as const) for (let k = 0; k < c; k += 3) if (level[I[k]] === l) { idx[w++] = to[I[k]]; idx[w++] = to[I[k + 1]]; idx[w++] = to[I[k + 2]]; } if (l < 3) lods[2 - l] = w; else if (l === 3) big = w; }
    return { from, lods, big };
  }
  grow(): void {
    this.cap *= 2; const c = this.cap;
    const f = <T extends Buf>(a: T, k: number): T => { const b = take(a.constructor as new (n: number) => T, c * k); b.set(a as any); give(a); return b; };
    this.pos = f(this.pos, 3); this.nrm = f(this.nrm, 4); this.col = f(this.col, 4); this.mat = f(this.mat, 4); this.uv = f(this.uv, 2); this.col2 = f(this.col2, 4);
  }
}

// ------------------------------------------------------------------ colliders, ground, placements
/** What a house wall is made of, for the holes in it (shopglass.ts): 0 brick, 1 plaster, 2 stone or concrete, 3 metal and glass, and its two colours. */
export interface WallLook { k: 0 | 1 | 2 | 3; col: number; col2: number }
export type ColliderDef =
  | { t: 'box'; x: number; y: number; z: number; hx: number; hy: number; hz: number; q: [number, number, number, number]; surface: SurfaceKind; /** A house: 1 + number in WorldBuilder.looks. */ look?: number }
  | { t: 'hull'; pts: Float32Array; surface: SurfaceKind; look?: number }
  | { t: 'mesh'; pts: Float32Array; idx: Uint32Array; surface: SurfaceKind };
export interface PropPlacement { type: string; x: number; y: number; z: number; heading: number; scale?: number; tint?: number; /** Lamps that die with this prop. */ lights?: LampDef[] }
/** One pack mesh standing in the static world, see WorldBuilder.model(). */
export interface ModelPlacement { name: string; x: number; y: number; z: number; heading: number; pitch: number; roll: number; scale: number; tint?: number }
export interface SetPieceAnchor {
  id: string; pos: V3;
  /** Direction it should fall or act in. */ heading: number;
  /** Free space kept clear: length along the heading and half width. */ length: number; halfWidth: number;
}
interface GroundPatch { pts: P2[]; minX: number; maxX: number; minZ: number; maxZ: number; h: (x: number, z: number) => number; /** Height when it is the same everywhere. */ flat: number | null; over: boolean }

const GCELL = 20;
/** Baked ground: tiles of TILE x TILE cells of 0.5 m, only where somebody declared ground. */
const TILE = 128, TCELL = 0.5, TOFF = 64, EMPTY = -32768;
export const inPoly = (p: readonly P2[], x: number, z: number): boolean => {
  let c = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const a = p[i], b = p[j]; if (a[1] > z !== b[1] > z && x < ((b[0] - a[0]) * (z - a[1])) / (b[1] - a[1]) + a[0]) c = !c; }
  return c;
};
/** Signed area in (x, z); negative = counter-clockwise seen from above. */
export const area2 = (p: readonly P2[]): number => { let s = 0; for (let i = 0, j = p.length - 1; i < p.length; j = i++) s += p[j][0] * p[i][1] - p[i][0] * p[j][1]; return s / 2; };
export const ccw = (p: readonly P2[]): P2[] => (area2(p) > 0 ? [...p].reverse() : [...p]);
export const rect = (x0: number, z0: number, x1: number, z1: number): P2[] => [[x0, z1], [x1, z1], [x1, z0], [x0, z0]];
/** Rectangle around a centre, front along `heading`. */
export const rectAt = (x: number, z: number, w: number, d: number, heading = 0): P2[] => {
  const c = Math.cos(heading), s = Math.sin(heading);
  return ([[-w / 2, d / 2], [w / 2, d / 2], [w / 2, -d / 2], [-w / 2, -d / 2]] as P2[]).map(([a, b]) => [x + a * c + b * s, z - a * s + b * c] as P2);
};
/** Move every edge inward (positive) or outward with mitred corners. */
export function inset(p: readonly P2[], d: number | ((i: number) => number)): P2[] {
  const n = p.length, out: P2[] = [];
  for (let i = 0; i < n; i++) {
    const a = p[(i + n - 1) % n], b = p[i], c = p[(i + 1) % n], k = typeof d === 'number' ? d : d(i);
    let ux = b[0] - a[0], uz = b[1] - a[1], vx = c[0] - b[0], vz = c[1] - b[1]; const lu = Math.hypot(ux, uz) || 1, lv = Math.hypot(vx, vz) || 1; ux /= lu; uz /= lu; vx /= lv; vz /= lv;
    // outward normal of an edge = (-dz, dx); inward is the opposite
    let nx = uz + vz, nz = -ux - vx; const l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l;
    const cos = Math.max(0.35, nx * uz - nz * ux);
    out.push([b[0] + (nx * k) / cos, b[1] + (nz * k) / cos]);
  }
  return out;
}
/** inset() for shrinking towers: edges that would turn inside out (small round corners) collapse to a point. */
export function shrink(p: readonly P2[], d: number): P2[] {
  let src = [...p], out = inset(src, d);
  for (let guard = 0; guard < 12; guard++) {
    const n = src.length, i = src.findIndex((a, k) => { const c = src[(k + 1) % n], b = out[k], e = out[(k + 1) % n]; return (c[0] - a[0]) * (e[0] - b[0]) + (c[1] - a[1]) * (e[1] - b[1]) <= 1e-4; }); if (i < 0 || n <= 3) break;
    // replace the edge by the corner where its neighbours meet
    const j = (i + 1) % n, a = src[(i + n - 1) % n], b = src[i], c = src[j], e = src[(j + 1) % n], ux = b[0] - a[0], uz = b[1] - a[1], vx = c[0] - e[0], vz = c[1] - e[1], det = ux * vz - uz * vx, t = Math.abs(det) < 1e-6 ? 0 : ((e[0] - a[0]) * vz - (e[1] - a[1]) * vx) / det;
    const q: P2 = Math.abs(det) < 1e-6 ? [(b[0] + c[0]) / 2, (b[1] + c[1]) / 2] : [a[0] + ux * t, a[1] + uz * t]; src = src.map((v, k) => (k === i ? q : v)).filter((_, k) => k !== j); out = inset(src, d);
  }
  return out;
}
/** Round or cut the corners of a footprint. */
export function roundCorners(p: readonly P2[], r: number | number[], seg = 5): P2[] {
  const n = p.length, out: P2[] = [];
  for (let i = 0; i < n; i++) {
    const a = p[(i + n - 1) % n], b = p[i], c = p[(i + 1) % n], rr = typeof r === 'number' ? r : (r[i] ?? 0);
    if (rr <= 0) { out.push(b); continue; }
    const la = Math.hypot(a[0] - b[0], a[1] - b[1]), lc = Math.hypot(c[0] - b[0], c[1] - b[1]), k = Math.min(rr, la * 0.48, lc * 0.48);
    const s: P2 = [b[0] + ((a[0] - b[0]) / la) * k, b[1] + ((a[1] - b[1]) / la) * k], e: P2 = [b[0] + ((c[0] - b[0]) / lc) * k, b[1] + ((c[1] - b[1]) / lc) * k];
    for (let j = 0; j <= seg; j++) { const t = j / seg, u = 1 - t; out.push([u * u * s[0] + 2 * u * t * b[0] + t * t * e[0], u * u * s[1] + 2 * u * t * b[1] + t * t * e[1]]); }
  }
  return out;
}

const DEPTH = 12;

export interface BoxOpts { bevel?: number; top?: Mat; bottom?: boolean; aoBase?: number; solid?: SurfaceKind; rx?: number; rz?: number; skipTop?: boolean; skipBack?: boolean }
export interface ExtrudeOpts { top?: Mat | null; aoBase?: number; aoTop?: number; smooth?: number; uOff?: number; solid?: SurfaceKind; vZero?: number; skip?: (i: number) => boolean; aoRise?: number; /** Window bay width in metres: every long wall gets a whole number of bays. */ bay?: number; /** Surface of the silhouette that stands for this wall beyond a few hundred metres (brick with window quads on it: a window skin). */ far?: Mat }

export interface FinishedChunk { variant: VariantId; geometry: THREE.BufferGeometry; massCount: number; fullCount: number; /** Number of indices that still matter from SIZE_AT[0], [1], [2] metres away. */ lods: [number, number, number]; center: THREE.Vector3; far: boolean; /** Silhouette of this 480 m tile, shown instead of its chunks when far away. */ tile: [number, number] | null }
/** Chunks of a baked map, unpacked one by one: read(0), read(1) .. in this order when they come from a stream, then a step may be a promise to wait for. `whole` = silhouettes and skylines: needed from everywhere. */
export interface BakedChunks { triangles: number; parts: { x0: number; x1: number; z0: number; z1: number; whole: boolean }[]; read(k: number): Generator<Promise<void>, FinishedChunk> }
export class WorldBuilder {
  readonly sinks = new Map<string, Sink>();
  readonly lamps: LampDef[] = [];
  readonly props: PropPlacement[] = [];
  readonly models: ModelPlacement[] = [];
  /** Lakes, pools, canals that are not the sea: cars that fall in splash and are written off. Only the rule, you draw the surface. */
  readonly waters: { p: readonly P2[]; y: number }[] = [];
  water(p: readonly P2[], y: number): void { this.waters.push({ p: [...p], y }); }
  /** The roads of the whole map, for signs that point somewhere (districts/guide.ts). */
  graph?: LaneGraph;
  readonly guides: GuideSign[] = [];
  /** The land under everything (terrain.ts). Missing in tests that build one flat district: then the ground is y = 0. */
  terrain?: Terrain;
  readonly colliderDefs: ColliderDef[] = [];
  readonly anchors: SetPieceAnchor[] = [];
  readonly spawns: Record<string, SpawnPoint> = {};
  readonly bounds = { minX: Infinity, maxX: -Infinity, minZ: Infinity, maxZ: -Infinity };
  /** Areas where the automatic street furniture must not be placed (driveways, jump lines, alleys). */
  readonly keepClear: P2[][] = [];
  /** Geometry added while true is only drawn up close. */
  detail = false;
  /** Nested frames, never reallocated: columns x, y, z, then translation. M is the current one, sp its depth (0 = world space). */
  private frames = Array.from({ length: DEPTH }, () => { const m = new Float64Array(12); m[0] = m[4] = m[8] = 1; return m; }); private sp = 0; private M = this.frames[0];
  private cur: (Sink | null)[] = [null, null, null];
  private cx = 0; private cz = 0;
  private patches: GroundPatch[] = [];
  private grid = new Map<number, GroundPatch[]>();

  // ---------------------------------------------------------------- chunk and transform
  chunkAt(x: number, z: number): void {
    if (this.locked) return;
    const cx = Math.floor(x / CHUNK), cz = Math.floor(z / CHUNK);
    if (cx !== this.cx || cz !== this.cz) { this.cx = cx; this.cz = cz; this.cur[0] = this.cur[1] = this.cur[2] = null; }
  }
  private locked = false;
  /** Collect everything `f` adds into one named mesh, wherever it stands (skylines, far decks). */
  group(name: number, f: () => void): void { const cx = this.cx, cz = this.cz; this.cx = 100000 + name; this.cz = 0; this.cur[0] = this.cur[1] = this.cur[2] = null; this.locked = true; f(); this.locked = false; this.cx = cx; this.cz = cz; this.cur[0] = this.cur[1] = this.cur[2] = null; }
  private sink(v: VariantId): Sink {
    const i = v === 'world' ? 0 : v === 'road' ? 1 : 2; let s = this.cur[i];
    if (!s) { const far = this.cx >= 100000, big = v !== 'world' && !far, cx = big ? Math.floor((this.cx + 1) / 2) : this.cx, cz = big ? Math.floor((this.cz + 1) / 2) : this.cz, k = `${v}|${cx}|${cz}`; s = this.sinks.get(k) ?? null; if (!s) this.sinks.set(k, (s = new Sink(v, cx, cz))); this.cur[i] = s; }
    return s;
  }
  /** Run `f` in a local frame. The outermost frame also picks the chunk. */
  at(x: number, y: number, z: number, heading: number, f: () => void, pitch = 0, roll = 0): void {
    if (this.sp + 1 >= DEPTH) throw new Error('builder: frames nested too deep'); const p = this.M, o = this.frames[this.sp + 1];
    const ch = Math.cos(heading), sh = Math.sin(heading), cp = Math.cos(pitch), sp = Math.sin(pitch), cr = Math.cos(roll), sr = Math.sin(roll);
    // R = Ry(heading) * Rx(pitch) * Rz(roll), column-major
    this.col(o, 0, p, ch * cr + sh * sp * sr, cp * sr, -sh * cr + ch * sp * sr); this.col(o, 3, p, -ch * sr + sh * sp * cr, cp * cr, sh * sr + ch * sp * cr); this.col(o, 6, p, sh * cp, -sp, ch * cp);
    for (let i = 0; i < 3; i++) o[9 + i] = p[i] * x + p[3 + i] * y + p[6 + i] * z + p[9 + i];
    if (this.sp === 0) this.chunkAt(o[9], o[11]);
    this.sp++; this.M = o; f(); this.sp--; this.M = p;
  }
  private col(o: Float64Array, c: number, p: Float64Array, a: number, b: number, d: number): void { o[c] = p[0] * a + p[3] * b + p[6] * d; o[c + 1] = p[1] * a + p[4] * b + p[7] * d; o[c + 2] = p[2] * a + p[5] * b + p[8] * d; }
  det(f: () => void): void { const d = this.detail; this.detail = true; f(); this.detail = d; }
  /** Everything `f` adds to the 'world' variant is left out from about `metres` on (60, 120 or 220), however large it is: fins, piers, undersides. */
  until(metres: 60 | 120 | 220, f: () => void): void { const s = this.sink('world'), a = s.n; f(); if (this.sink('world') === s && s.n > a) s.near.push(a, s.n - 1, metres === 60 ? 3 : metres === 120 ? 2 : 1); }
  /** Everything `f` adds to the variant counts as one shape when the builder decides what is worth drawing from far away: the windows of one storey, the letters of a word, a wire or the legs under a sign stay or go together. (det() is for things nobody misses: never for what holds something up, see tools/thin.mjs.) */
  whole(f: () => void, v: VariantId = 'world'): void { const s = this.sink(v), a = s.n; f(); if (this.sink(v) === s && s.n > a + 1) s.one.push(a, s.n - 1); }
  /** Local point to world. */
  world(x: number, y: number, z: number): V3 {
    const m = this.M;
    return { x: m[0] * x + m[3] * y + m[6] * z + m[9], y: m[1] * x + m[4] * y + m[7] * z + m[10], z: m[2] * x + m[5] * y + m[8] * z + m[11] };
  }
  headingWorld(h: number): number { const m = this.M; return Math.atan2(m[6], m[8]) + h; }

  // ---------------------------------------------------------------- raw geometry
  vert(s: Sink, x: number, y: number, z: number, nx: number, ny: number, nz: number, u: number, v: number, m: Mat, ao: number): number {
    if (s.n >= s.cap) s.grow();
    const i = s.n++, j = i * 4;
    if (this.sp > 0) { const t = this.M, X = t[0] * x + t[3] * y + t[6] * z + t[9], Y = t[1] * x + t[4] * y + t[7] * z + t[10], Z = t[2] * x + t[5] * y + t[8] * z + t[11], NX = t[0] * nx + t[3] * ny + t[6] * nz, NY = t[1] * nx + t[4] * ny + t[7] * nz; nz = t[2] * nx + t[5] * ny + t[8] * nz; nx = NX; ny = NY; x = X; y = Y; z = Z; }
    s.pos[i * 3] = x; s.pos[i * 3 + 1] = y; s.pos[i * 3 + 2] = z;
    s.nrm[j] = Math.round(nx * 127); s.nrm[j + 1] = Math.round(ny * 127); s.nrm[j + 2] = Math.round(nz * 127);
    s.col[j] = m.col >> 16; s.col[j + 1] = (m.col >> 8) & 255; s.col[j + 2] = m.col & 255; s.col[j + 3] = ao < 0 ? 0 : ao > 1 ? 255 : ao * 255;
    s.mat[j] = m.kind; s.mat[j + 1] = Math.min(255, m.gloss * 255); s.mat[j + 2] = Math.min(255, m.glow * 255); s.mat[j + 3] = 0;
    // the seed moves the picture by whole tiles: same drawing, other windows lit
    s.uv[i * 2] = u + (m.seed % 13); s.uv[i * 2 + 1] = v + Math.floor(m.seed / 13);
    s.col2[j] = m.col2 >> 16; s.col2[j + 1] = (m.col2 >> 8) & 255; s.col2[j + 2] = m.col2 & 255; s.col2[j + 3] = m.layer;
    return i;
  }
  tri(s: Sink, a: number, b: number, c: number): void {
    if (this.detail) { if (s.nd + 3 > s.det.length) { const n = take(Uint32Array, s.det.length * 2); n.set(s.det); give(s.det); s.det = n; } s.det[s.nd++] = a; s.det[s.nd++] = b; s.det[s.nd++] = c; }
    else { if (s.nm + 3 > s.mass.length) { const n = take(Uint32Array, s.mass.length * 2); n.set(s.mass); give(s.mass); s.mass = n; } s.mass[s.nm++] = a; s.mass[s.nm++] = b; s.mass[s.nm++] = c; }
  }
  /** Four corners counter-clockwise seen from the lit side; a = lower left, b = lower right, c = upper right, d = upper left. */
  quad(a: V3, b: V3, c: V3, d: V3, m: Mat, u0 = 0, v0 = 0, u1 = 1, v1 = 1, aoLow = 1, aoHigh = 1): void {
    const s = this.sink(m.variant), ux = c.x - a.x, uy = c.y - a.y, uz = c.z - a.z, vx = d.x - b.x, vy = d.y - b.y, vz = d.z - b.z; // diagonals: also right when one side has no length
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    const i = this.vert(s, a.x, a.y, a.z, nx, ny, nz, u0, v0, m, aoLow); this.vert(s, b.x, b.y, b.z, nx, ny, nz, u1, v0, m, aoLow);
    this.vert(s, c.x, c.y, c.z, nx, ny, nz, u1, v1, m, aoHigh); this.vert(s, d.x, d.y, d.z, nx, ny, nz, u0, v1, m, aoHigh);
    this.tri(s, i, i + 1, i + 2); this.tri(s, i, i + 2, i + 3);
  }
  /** Vertical wall from a (viewer's left) to b (viewer's right). UV in metres, starting at uOff. */
  wall(ax: number, az: number, bx: number, bz: number, y0: number, y1: number, m: Mat, uOff = 0, aoLow = 1, aoHigh = 1, vZero = y0): void {
    const w = Math.hypot(bx - ax, bz - az); if (w > 0.8 && y1 - y0 > 0.6 && y0 < 3 && !this.detail) this.facing((ax + bx) / 2, y0, (az + bz) / 2, w * (y1 - y0), m);
    this.quad({ x: ax, y: y0, z: az }, { x: bx, y: y0, z: bz }, { x: bx, y: y1, z: bz }, { x: ax, y: y1, z: az }, m, uOff / m.us, (y0 - vZero) / m.vs, (uOff + w) / m.us, (y1 - vZero) / m.vs, aoLow, aoHigh);
  }
  /** Picture on a wall: whole atlas rect, seen upright from outside. rect = [u0, v0, u1, v1] with v up. */
  sign(ax: number, az: number, bx: number, bz: number, y0: number, y1: number, m: Mat, r: readonly number[] = [0, 0, 1, 1]): void {
    this.quad({ x: ax, y: y0, z: az }, { x: bx, y: y0, z: bz }, { x: bx, y: y1, z: bz }, { x: ax, y: y1, z: az }, m, r[0], r[1], r[2], r[3]);
  }
  /** Flat polygon facing up (or down), UV from world position so neighbours line up. ao may depend on the point. */
  flat(p: readonly P2[], y: number | ((x: number, z: number) => number), m: Mat, o: { holes?: P2[][]; ao?: number | ((x: number, z: number) => number); down?: boolean; tris?: number[][] } = {}): void {
    const s = this.sink(m.variant), all = o.holes ? p.concat(...o.holes) : p, tris = o.tris ?? triangulate(p, o.holes), base = s.n;
    for (const [x, z] of all) {
      const w = this.sp > 0 ? this.world(x, 0, z) : { x, z };
      this.vert(s, x, typeof y === 'number' ? y : y(x, z), z, 0, o.down ? -1 : 1, 0, w.x / m.us, w.z / m.vs, m, typeof o.ao === 'function' ? o.ao(x, z) : (o.ao ?? 1));
    }
    for (const t of tris) o.down ? this.tri(s, base + t[0], base + t[2], base + t[1]) : this.tri(s, base + t[0], base + t[1], base + t[2]);
  }
  /** Strip between two lines of the same length, facing up. left/right as seen walking along the line. */
  strip(left: readonly V3[], right: readonly V3[], m: Mat, o: { aoL?: number; aoR?: number; vScale?: number } = {}): void {
    const s = this.sink(m.variant); let base = 0;
    for (let i = 0; i < left.length; i++) {
      const a = left[i], b = right[i], p = left[Math.max(0, i - 1)], q = left[Math.min(left.length - 1, i + 1)];
      let ux = b.x - a.x, uy = b.y - a.y, uz = b.z - a.z; const vx = q.x - p.x, vy = q.y - p.y, vz = q.z - p.z;
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1, k = ny < 0 ? -1 / l : 1 / l; nx *= k; ny *= k; nz *= k;
      const i0 = this.vert(s, a.x, a.y, a.z, nx, ny, nz, a.x / m.us, a.z / m.vs, m, o.aoL ?? 1); this.vert(s, b.x, b.y, b.z, nx, ny, nz, b.x / m.us, b.z / m.vs, m, o.aoR ?? 1);
      if (i) { this.tri(s, base, base + 1, i0 + 1); this.tri(s, base, i0 + 1, i0); } base = i0;
    }
  }

  // ---------------------------------------------------------------- solids
  /** Box with its base at y, centred on x, z. Bevelled boxes round the four upright edges and the top rim. */
  box(x: number, y: number, z: number, w: number, h: number, d: number, m: Mat, o: BoxOpts = {}): void {
    const body = () => {
      const X = w / 2, Z = d / 2, b = Math.min(o.bevel ?? 0, X * 0.45, Z * 0.45, h * 0.45), top = o.top ?? m, ao = o.aoBase ?? 1;
      if (b <= 0) {
        if (!o.skipBack) this.wall(-X, Z, X, Z, 0, h, m, 0, ao); this.wall(X, Z, X, -Z, 0, h, m, w, ao); this.wall(X, -Z, -X, -Z, 0, h, m, w + d, ao); this.wall(-X, -Z, -X, Z, 0, h, m, w * 2 + d, ao);
        if (!o.skipTop) this.quad({ x: -X, y: h, z: Z }, { x: X, y: h, z: Z }, { x: X, y: h, z: -Z }, { x: -X, y: h, z: -Z }, top, 0, 0, w / top.us, d / top.vs);
      } else {
        const p: P2[] = [[-X + b, Z], [X - b, Z], [X, Z - b], [X, -Z + b], [X - b, -Z], [-X + b, -Z], [-X, -Z + b], [-X, Z - b]], q = inset(p, b);
        let u = 0; for (let i = 0; i < 8; i++) {
          const a = p[i], c = p[(i + 1) % 8], e = q[i], f = q[(i + 1) % 8], l = Math.hypot(c[0] - a[0], c[1] - a[1]);
          this.wall(a[0], a[1], c[0], c[1], 0, h - b, m, u, ao); this.quad({ x: a[0], y: h - b, z: a[1] }, { x: c[0], y: h - b, z: c[1] }, { x: f[0], y: h, z: f[1] }, { x: e[0], y: h, z: e[1] }, top, u / m.us, 0, (u + l) / m.us, b / m.vs); u += l;
        }
        if (!o.skipTop) this.flat(q, h, top, { tris: OCT });
      }
      if (o.bottom) this.quad({ x: -X, y: 0, z: -Z }, { x: X, y: 0, z: -Z }, { x: X, y: 0, z: Z }, { x: -X, y: 0, z: Z }, m, 0, 0, w / m.us, d / m.vs);
      if (o.solid) this.solid(0, h / 2, 0, w / 2, h / 2, d / 2, o.solid);
    };
    this.at(x, y, z, 0, body, o.rx ?? 0, o.rz ?? 0);
  }
  /** Prism over a footprint. Walls are smooth where the corner angle is small, so round towers look round. */
  extrude(p: readonly P2[], y0: number, y1: number, m: Mat, o: ExtrudeOpts = {}): void {
    const n = p.length, s = this.sink(m.variant), cosS = Math.cos(o.smooth ?? 0.6), N: P2[] = [];
    for (let i = 0; i < n; i++) { const a = p[i], b = p[(i + 1) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; N.push([-(b[1] - a[1]) / l, (b[0] - a[0]) / l]); }
    let u = o.uOff ?? 0; const vz = o.vZero ?? y0, rise = o.aoRise ?? 0;
    for (let i = 0; i < n; i++) {
      const a = p[i], b = p[(i + 1) % n], nn = N[i], prev = N[(i + n - 1) % n], next = N[(i + 1) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (o.skip?.(i)) { u += l; continue; } if (l > 0.8 && y1 - y0 > 0.6 && y0 < 3 && !this.detail) this.facing((a[0] + b[0]) / 2, y0, (a[1] + b[1]) / 2, l * (y1 - y0), m);
      let ul = l; if (o.bay && l > o.bay * 0.8) { ul = Math.max(1, Math.round(l / o.bay)) * o.bay; u = Math.round(u / o.bay) * o.bay; }
      const na = nn[0] * prev[0] + nn[1] * prev[1] > cosS ? norm2(nn[0] + prev[0], nn[1] + prev[1]) : nn, nb = nn[0] * next[0] + nn[1] * next[1] > cosS ? norm2(nn[0] + next[0], nn[1] + next[1]) : nn;
      const row = (y: number, ao: number) => { const j = this.vert(s, a[0], y, a[1], na[0], 0, na[1], u / m.us, (y - vz) / m.vs, m, ao); this.vert(s, b[0], y, b[1], nb[0], 0, nb[1], (u + ul) / m.us, (y - vz) / m.vs, m, ao); return j; };
      const j0 = row(y0, o.aoBase ?? 1); let j1 = j0;
      if (rise > 0 && y1 - y0 > rise * 1.5) { const k = row(y0 + rise, 1); this.tri(s, j0, j0 + 1, k + 1); this.tri(s, j0, k + 1, k); j1 = k; }
      const k = row(y1, o.aoTop ?? 1); this.tri(s, j1, j1 + 1, k + 1); this.tri(s, j1, k + 1, k); u += ul;
    }
    if (o.top !== null) this.flat(p, y1, o.top ?? m);
    if (o.solid) this.solidPoly(p, y0, y1, o.solid);
    if (!this.locked && !this.detail && m.variant === 'world' && ((o.far ?? m).kind === Kind.WINDOW ? y1 - y0 > 5 : m.kind === Kind.GLOW ? y0 > 14 : y1 - y0 > 14)) this.silhouette(p, y0, y1, o.far ?? m, vz);
  }
  /** Walls only, once more, for the view from far away. */
  private silhouette(p: readonly P2[], y0: number, y1: number, m: Mat, vz: number): void {
    const w = this.world(p[0][0], 0, p[0][1]), tx = Math.floor(w.x / FAR_TILE), tz = Math.floor(w.z / FAR_TILE), k = `far|${tx}|${tz}`; let s = this.sinks.get(k); if (!s) this.sinks.set(k, (s = new Sink('world', 200064 + tx, tz)));
    const n = p.length, thin = m.kind === Kind.GLOW ? Math.max(0, 0.5 - (y1 - y0) / 2) : 0; let u = 0;
    for (let i = 0; i < n; i++) { const a = p[i], b = p[(i + 1) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < 0.4) continue; const nx = -(b[1] - a[1]) / l, nz = (b[0] - a[0]) / l, v0 = (y0 - vz) / m.vs, v1 = (y1 - vz) / m.vs, u1 = u + l / m.us;
      const j = this.vert(s, a[0], y0 - thin, a[1], nx, 0, nz, u, v0, m, 0.8); this.vert(s, b[0], y0 - thin, b[1], nx, 0, nz, u1, v0, m, 0.8); this.vert(s, b[0], y1 + thin, b[1], nx, 0, nz, u1, v1, m, 1); this.vert(s, a[0], y1 + thin, a[1], nx, 0, nz, u, v1, m, 1); this.tri(s, j, j + 1, j + 2); this.tri(s, j, j + 2, j + 3); u = u1; }
  }
  cyl(x: number, y: number, z: number, r: number, h: number, m: Mat, o: { seg?: number; r2?: number; cap?: Mat | false; ao?: number; solid?: SurfaceKind } = {}): void {
    const seg = o.seg ?? 10, r2 = o.r2 ?? r, s = this.sink(m.variant), sl = (r - r2) / Math.max(0.01, h), nl = Math.hypot(1, sl), base = s.n, per = (Math.PI * 2 * r) / m.us, reps = Math.max(1, Math.round(per));
    for (let i = 0; i <= seg; i++) {
      const a = (-i / seg) * Math.PI * 2, c = Math.cos(a), k = Math.sin(a); // clockwise in (x,z) = CCW from above
      this.vert(s, x + c * r, y, z + k * r, c / nl, sl / nl, k / nl, (i / seg) * reps, 0, m, o.ao ?? 1); this.vert(s, x + c * r2, y + h, z + k * r2, c / nl, sl / nl, k / nl, (i / seg) * reps, h / m.vs, m, 1);
      if (i) { const q = base + i * 2; this.tri(s, q - 2, q, q + 1); this.tri(s, q - 2, q + 1, q - 1); }
    }
    if (o.cap !== false && r2 > 0.02) { const p: P2[] = []; for (let i = 0; i < seg; i++) { const a = (-i / seg) * Math.PI * 2; p.push([x + Math.cos(a) * r2, z + Math.sin(a) * r2]); } this.flat(p, y + h, o.cap || m, { tris: fan(seg) }); }
    if (o.solid) this.solid(x, y + h / 2, z, Math.max(r, r2) * 0.92, h / 2, Math.max(r, r2) * 0.92, o.solid);
  }
  /** Square bar between two points (four long sides, optional end caps). */
  beam(ax: number, ay: number, az: number, bx: number, by: number, bz: number, w: number, m: Mat, h = w, ends = false): void {
    const s = this.sink(m.variant); let dx = bx - ax, dy = by - ay, dz = bz - az; const L = Math.hypot(dx, dy, dz) || 1; dx /= L; dy /= L; dz /= L;
    let rx = -dz, rz = dx; const rl = Math.hypot(rx, rz); if (rl < 1e-3) { rx = 1; rz = 0; } else { rx /= rl; rz /= rl; } // side
    let ux = -dy * rz, uy = dx * rz - dz * rx, uz = dy * rx, flip = true; if (uy < 0) { ux = -ux; uy = -uy; uz = -uz; flip = false; } // up = side x dir, or the other way round
    const W = w / 2, H = h / 2, us = L / m.us, X = rx * W, Z = rz * W, U = ux * H, V = uy * H, T = uz * H;
    for (let f = 0; f < 4; f++) {
      const a = f === 0 || f === 3 ? -1 : 1, b = f < 2 ? -1 : 1, c = f === 0 || f === 1 ? 1 : -1, d = f === 0 || f === 3 ? -1 : 1; // corner f and corner f + 1
      const nx = f === 1 ? rx : f === 3 ? -rx : f === 0 ? -ux : ux, ny = f === 1 || f === 3 ? 0 : f === 0 ? -uy : uy, nz = f === 1 ? rz : f === 3 ? -rz : f === 0 ? -uz : uz, cw = (f & 1 ? h : w) / m.us;
      const x0 = X * a + U * b, y0 = V * b, z0 = Z * a + T * b, x1 = X * c + U * d, y1 = V * d, z1 = Z * c + T * d;
      const i = this.vert(s, ax + x0, ay + y0, az + z0, nx, ny, nz, 0, 0, m, 1); this.vert(s, ax + x1, ay + y1, az + z1, nx, ny, nz, 0, cw, m, 1); this.vert(s, bx + x1, by + y1, bz + z1, nx, ny, nz, us, cw, m, 1); this.vert(s, bx + x0, by + y0, bz + z0, nx, ny, nz, us, 0, m, 1);
      if (flip) { this.tri(s, i, i + 2, i + 1); this.tri(s, i, i + 3, i + 2); } else { this.tri(s, i, i + 1, i + 2); this.tri(s, i, i + 2, i + 3); }
    }
    if (ends) for (const e of [0, 1]) {
      const x = e ? bx : ax, y = e ? by : ay, z = e ? bz : az, sg = e ? 1 : -1, i = s.n; for (let f = 0; f < 4; f++) { const a = f === 0 || f === 3 ? -1 : 1, b = f < 2 ? -1 : 1; this.vert(s, x + X * a + U * b, y + V * b, z + Z * a + T * b, dx * sg, dy * sg, dz * sg, 0, 0, m, 1); }
      if ((e === 1) !== flip) { this.tri(s, i, i + 1, i + 2); this.tri(s, i, i + 2, i + 3); } else { this.tri(s, i, i + 2, i + 1); this.tri(s, i, i + 3, i + 2); }
    }
  }
  /** Bar along many points: neon tubes, cables, rails. */
  tube(p: readonly V3[], w: number, m: Mat, closed = false): void { for (let i = 0; i + 1 < p.length + (closed ? 1 : 0); i++) { const a = p[i], b = p[(i + 1) % p.length]; this.beam(a.x, a.y, a.z, b.x, b.y, b.z, w, m); } }
  /** Neon line around a footprint at height y, pushed out from the wall. */
  neonRing(p: readonly P2[], y: number, m: Mat, w = 0.14, out = 0.1): void { this.tube(inset(p, -out).map(([x, z]) => ({ x, y, z })), w, m, true); }

  /** The same line as a flat band that only shows outward: a quarter of the triangles, for bands high up and far away. */
  neonBand(p: readonly P2[], y: number, m: Mat, h = 0.16, out = 0.08): void { this.extrude(inset(p, -out), y - h / 2, y + h / 2, m, { top: null }); }

  // ---------------------------------------------------------------- what walls are made of
  readonly looks: WallLook[] = []; private faces: { x: number; y: number; z: number; w: number; m: Mat }[] = [];
  /** A piece of wall that reaches down to the street: remembered until the end of the build. w = how much of it, m2. Who draws walls in another way than extrude() and wall() calls it. */
  facing(x: number, y: number, z: number, w: number, m: Mat): void { if (this.locked || m.variant !== 'world' || m.kind === Kind.GLOW || m.kind === Kind.SCREEN || m.kind === Kind.CUTOUT) return; const p = this.world(x, y, z); this.faces.push({ x: p.x, y: p.y, z: p.z, w, m }); }
  /** Tells every tall wall one can run into what was drawn on it: the holes torn in it (shopglass.ts) show brick in brick and plaster in plaster. A wall on which nothing was drawn (cliffs, rails, tunnels) gets no look, and never a hole. */
  private dress(): void {
    const C = 12, grid = new Map<number, typeof this.faces>(), key = (i: number, j: number): number => (i + 4096) * 8192 + j + 4096, ids = new Map<string, number>(); for (const f of this.faces) { const k = key(Math.floor(f.x / C), Math.floor(f.z / C)), l = grid.get(k); if (l) l.push(f); else grid.set(k, [f]); } this.faces = [];
    for (const c of this.colliderDefs) {
      if (c.surface !== 'wall' || c.t === 'mesh') continue; let x = 0, z = 0, a = 1, b = 0, hx = 0, hz = 0, lo = 1e9, hi = -1e9;
      if (c.t === 'box') { if (Math.abs(c.q[0]) + Math.abs(c.q[2]) > 0.02) continue; const h = 2 * Math.atan2(c.q[1], c.q[3]); x = c.x; z = c.z; a = Math.cos(h); b = Math.sin(h); hx = c.hx; hz = c.hz; lo = c.y - c.hy; hi = c.y + c.hy; }
      else { let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let i = 0; i < c.pts.length; i += 3) { x0 = Math.min(x0, c.pts[i]); x1 = Math.max(x1, c.pts[i]); lo = Math.min(lo, c.pts[i + 1]); hi = Math.max(hi, c.pts[i + 1]); z0 = Math.min(z0, c.pts[i + 2]); z1 = Math.max(z1, c.pts[i + 2]); } x = (x0 + x1) / 2; z = (z0 + z1) / 2; hx = (x1 - x0) / 2; hz = (z1 - z0) / 2; }
      if (hi - lo < 3.2 || Math.min(hx, hz) < 1.2) continue; const votes = new Map<Mat, number>(), R = Math.hypot(hx, hz) + 0.6; let best: Mat | null = null, most = 0;
      for (let i = Math.floor((x - R) / C); i <= Math.floor((x + R) / C); i++) for (let j = Math.floor((z - R) / C); j <= Math.floor((z + R) / C); j++) for (const f of grid.get(key(i, j)) ?? []) {
        const dx = f.x - x, dz = f.z - z, u = Math.abs(a * dx - b * dz) - hx, v = Math.abs(b * dx + a * dz) - hz; if (u > 0.5 || v > 0.5 || Math.max(u, v) < -0.6 || f.y > hi || f.y < lo - 1.5) continue; const n = (votes.get(f.m) ?? 0) + f.w; votes.set(f.m, n); if (n > most) { most = n; best = f.m; } }
      if (!best) continue; const L = best.layer, k: WallLook['k'] = L === 4 ? 0 : L === 32 ? 1 : L === 11 || L === 18 || L === 35 || (L > 4 && L < 11) || L === 36 || best.kind === Kind.GLASS || best.kind === Kind.METAL ? 3 : 2, few = (q: number): number => (q & 0xf0f0f0) | 0x080808, col = few(best.col), col2 = few(best.col2), id = `${k}|${col}|${col2}`; let n = ids.get(id);
      if (n === undefined) { if (this.looks.length > 250) continue; n = this.looks.push({ k, col, col2 }); ids.set(id, n); } c.look = n;
    }
  }

  // ---------------------------------------------------------------- physics
  solid(x: number, y: number, z: number, hx: number, hy: number, hz: number, surface: SurfaceKind): void {
    const m = this.M, p = this.world(x, y, z);
    // rotation matrix to quaternion
    const m00 = m[0], m10 = m[1], m20 = m[2], m01 = m[3], m11 = m[4], m21 = m[5], m02 = m[6], m12 = m[7], m22 = m[8], tr = m00 + m11 + m22; let q: [number, number, number, number];
    if (tr > 0) { const s = Math.sqrt(tr + 1) * 2; q = [(m21 - m12) / s, (m02 - m20) / s, (m10 - m01) / s, s / 4]; }
    else if (m00 > m11 && m00 > m22) { const s = Math.sqrt(1 + m00 - m11 - m22) * 2; q = [s / 4, (m01 + m10) / s, (m02 + m20) / s, (m21 - m12) / s]; }
    else if (m11 > m22) { const s = Math.sqrt(1 + m11 - m00 - m22) * 2; q = [(m01 + m10) / s, s / 4, (m12 + m21) / s, (m02 - m20) / s]; }
    else { const s = Math.sqrt(1 + m22 - m00 - m11) * 2; q = [(m02 + m20) / s, (m12 + m21) / s, s / 4, (m10 - m01) / s]; }
    this.colliderDefs.push({ t: 'box', x: p.x, y: p.y, z: p.z, hx, hy, hz, q, surface });
  }
  hull(pts: readonly V3[], surface: SurfaceKind): void { const a = new Float32Array(pts.length * 3); pts.forEach((p, i) => { const w = this.world(p.x, p.y, p.z); a[i * 3] = w.x; a[i * 3 + 1] = w.y; a[i * 3 + 2] = w.z; }); this.colliderDefs.push({ t: 'hull', pts: a, surface }); }
  mesh(pts: readonly V3[], idx: readonly number[], surface: SurfaceKind): void { const a = new Float32Array(pts.length * 3); pts.forEach((p, i) => { const w = this.world(p.x, p.y, p.z); a[i * 3] = w.x; a[i * 3 + 1] = w.y; a[i * 3 + 2] = w.z; }); this.colliderDefs.push({ t: 'mesh', pts: a, idx: Uint32Array.from(idx), surface }); }
  /** Collider for a prism. Convex footprints become one hull, others are cut into triangles' hulls. */
  solidPoly(p: readonly P2[], y0: number, y1: number, surface: SurfaceKind): void {
    if (p.length === 4) { // rectangle?
      const e = (i: number) => [p[(i + 1) % 4][0] - p[i][0], p[(i + 1) % 4][1] - p[i][1]], a = e(0), b = e(1), la = Math.hypot(a[0], a[1]), lb = Math.hypot(b[0], b[1]);
      if (Math.abs(a[0] * b[0] + a[1] * b[1]) < 1e-3 * la * lb && Math.abs(Math.hypot(e(2)[0], e(2)[1]) - la) < 1e-3) {
        const cx = (p[0][0] + p[2][0]) / 2, cz = (p[0][1] + p[2][1]) / 2; this.at2(cx, 0, cz, Math.atan2(-a[1], a[0]), () => this.solid(0, (y0 + y1) / 2, 0, la / 2, (y1 - y0) / 2, lb / 2, surface)); return;
      }
    }
    const conv = isConvex(p), parts = conv ? [p] : triangulate(p).map((t) => t.map((i) => p[i]));
    for (const q of parts) this.hull(q.flatMap(([x, z]) => [{ x, y: y0, z }, { x, y: y1, z }]), surface);
  }
  /** Like at(), but never changes the chunk. */
  private at2(x: number, y: number, z: number, h: number, f: () => void): void { const cx = this.cx, cz = this.cz; this.at(x, y, z, h, f); if (this.cx !== cx || this.cz !== cz) { this.cx = cx; this.cz = cz; this.cur[0] = this.cur[1] = this.cur[2] = null; } }

  // ---------------------------------------------------------------- ground height
  /** Declares walkable ground: `over` patches win over plain ones (ramps, terraces); otherwise the highest wins. World space. */
  ground(p: readonly P2[], h: number | ((x: number, z: number) => number), over = false): void {
    let a = Infinity, b = -Infinity, c = Infinity, d = -Infinity; for (const [x, z] of p) { a = Math.min(a, x); b = Math.max(b, x); c = Math.min(c, z); d = Math.max(d, z); }
    const g: GroundPatch = { pts: [...p], minX: a, maxX: b, minZ: c, maxZ: d, h: typeof h === 'number' ? () => h : h, flat: typeof h === 'number' ? h : null, over }; this.patches.push(g);
    for (let i = Math.floor(a / GCELL); i <= Math.floor(b / GCELL); i++) for (let j = Math.floor(c / GCELL); j <= Math.floor(d / GCELL); j++) { const k = (i + 4096) * 8192 + (j + 4096); const l = this.grid.get(k); l ? l.push(g) : this.grid.set(k, [g]); }
  }
  /** Exact height from the declared patches. Slow; use groundY after bakeGround(). */
  readonly groundExact = (x: number, z: number): number => {
    const l = this.grid.get((Math.floor(x / GCELL) + 4096) * 8192 + (Math.floor(z / GCELL) + 4096)); let y = this.terrain ? this.terrain.groundY(x, z) : 0, over = false; if (!l) return y;
    for (let i = 0; i < l.length; i++) { const g = l[i]; if (x < g.minX || x > g.maxX || z < g.minZ || z > g.maxZ || (over && !g.over) || !inPoly(g.pts, x, z)) continue; const h = g.h(x, z); if (g.over && !over) { over = true; y = h; } else if (h > y) y = h; }
    return y;
  };
  private tiles: (Int16Array | null)[] | null = null; /** The same out of a baked map, in a sixth of the room: every tile is 16 x 16 blocks of 8 x 8 heights. A block that is level is one number, most are. blocks: tile by tile, >= 0 = where its heights begin in `rough`, else -1 - height + EMPTY. */ private plan: Int32Array | null = null; private blocks = new Int32Array(0); private rough = new Int16Array(0);
  static readonly TILE_CELLS = TILE * TILE;
  /** Baked ground tiles [index, heights in 1/128 m, EMPTY = nobody declared ground here]. */
  groundTiles(): [number, Int16Array][] { const o: [number, Int16Array][] = []; if (this.plan) this.plan.forEach((_, i) => { if (this.plan![i] < 0) return; const t = new Int16Array(TILE * TILE); for (let j = 0; j < TILE; j++) for (let k = 0; k < TILE; k++) t[j * TILE + k] = this.level(i, k, j); o.push([i, t]); }); else this.tiles?.forEach((t, i) => { if (t) o.push([i, t]); }); return o; }
  /** Height number of a cell of a baked tile. */ private level(tile: number, i: number, j: number): number { const p = this.plan![tile]; if (p < 0) return EMPTY; const b = this.blocks[p + (j >> 3) * 16 + (i >> 3)]; return b < 0 ? EMPTY - 1 - b : this.rough[b + (j & 7) * 8 + (i & 7)]; }
  /** Takes the tiles of a baked map one by one, so they are never all there at full size. */
  setGroundTiles(l: Iterable<readonly [number, Int16Array]>): void {
    const plan = (this.plan = new Int32Array(4 * TOFF * TOFF).fill(-1)), B: number[] = []; let R = new Int16Array(1 << 18), n = 0;
    for (const [id, t] of l) { plan[id] = B.length; for (let j = 0; j < TILE; j += 8) for (let i = 0; i < TILE; i += 8) { const o = j * TILE + i, h = t[o]; let same = true; for (let y = 0; y < 8 && same; y++) for (let x = 0; x < 8; x++) if (t[o + y * TILE + x] !== h) { same = false; break; } if (same) { B.push(EMPTY - 1 - h); continue; } if (n + 64 > R.length) { const c = new Int16Array(R.length * 2); c.set(R); R = c; } B.push(n); for (let y = 0; y < 8; y++) { R.set(t.subarray(o + y * TILE, o + y * TILE + 8), n); n += 8; } } }
    this.blocks = Int32Array.from(B); this.rough = R.slice(0, n);
  }
  /** Set by bake.ts: the finished geometry comes from the file. */
  baked: BakedChunks | null = null;
  /** Top of the drivable ground at street level (decks and roofs do not count): land, roads and declared patches. Two array reads once baked. */
  readonly groundY = (x: number, z: number): number => {
    const T = this.tiles; if (this.plan) { const i = Math.floor(x / TCELL) + TOFF * TILE, j = Math.floor(z / TCELL) + TOFF * TILE, a = i >> 7, b = j >> 7, v = a >= 0 && b >= 0 && a < 2 * TOFF && b < 2 * TOFF ? this.level(b * 2 * TOFF + a, i & 127, j & 127) : EMPTY; return v !== EMPTY ? v / 128 : this.terrain ? this.terrain.groundY(x, z) : 0; } if (!T) return this.groundExact(x, z);
    const i = Math.floor(x / TCELL) + TOFF * TILE, j = Math.floor(z / TCELL) + TOFF * TILE, a = i >> 7, b = j >> 7, t = a >= 0 && b >= 0 && a < 2 * TOFF && b < 2 * TOFF ? T[b * 2 * TOFF + a] : null;
    if (t) { const v = t[(j & 127) * TILE + (i & 127)]; if (v !== EMPTY) return v / 128; } return this.terrain ? this.terrain.groundY(x, z) : 0;
  };
  /** Paint all patches into 0.5 m height tiles. Cells nobody declared stay EMPTY and fall through to the land. */
  bakeGround(_bounds?: unknown): void {
    this.dress(); this.props.push(...this.hung); this.hung.length = 0; // the last step of every build
    const T: (Int16Array | null)[] = new Array(4 * TOFF * TOFF).fill(null), won = new Map<number, Uint8Array>(), xs: number[] = [], land = this.terrain;
    for (const over of [false, true]) for (const g of this.patches) {
      if (g.over !== over) continue; const p = g.pts;
      for (let j = Math.floor(g.minZ / TCELL), j1 = Math.floor(g.maxZ / TCELL); j <= j1; j++) {
        const z = (j + 0.5) * TCELL; xs.length = 0;
        for (let i = 0, k = p.length - 1; i < p.length; k = i++) { const A = p[i], B = p[k]; if (A[1] > z !== B[1] > z) xs.push(((B[0] - A[0]) * (z - A[1])) / (B[1] - A[1]) + A[0]); }
        xs.sort((m, n) => m - n); const J = j + TOFF * TILE, tb = J >> 7; if (tb < 0 || tb >= 2 * TOFF) continue;
        for (let q = 0; q + 1 < xs.length; q += 2) {
          let i = Math.ceil(xs[q] / TCELL - 0.5); const e = Math.floor(xs[q + 1] / TCELL - 0.5);
          while (i <= e) { // one run per tile
            const I = i + TOFF * TILE, ta = I >> 7, stop = Math.min(e, i + (TILE - 1 - (I & 127))); if (ta < 0 || ta >= 2 * TOFF) { i = stop + 1; continue; }
            const id = tb * 2 * TOFF + ta; let t = T[id]; if (!t) T[id] = t = new Int16Array(TILE * TILE).fill(EMPTY); let w = over ? won.get(id) : undefined; if (over && !w) won.set(id, (w = new Uint8Array(TILE * TILE)));
            for (let o = (J & 127) * TILE + (I & 127); i <= stop; i++, o++) {
              const x = (i + 0.5) * TCELL, y = Math.round((g.flat ?? g.h(x, z)) * 128);
              if (w) { if (!w[o]) { w[o] = 1; t[o] = y; } else if (y > t[o]) t[o] = y; }
              else { const old = t[o], low = old !== EMPTY ? old : land ? Math.round(land.groundY(x, z) * 128) : 0; t[o] = y > low ? y : low; }
            }
          }
        }
      }
    }
    this.tiles = T;
  }

  // ---------------------------------------------------------------- things
  lamp(l: LampDef): void { const w = this.world(l.x, l.y, l.z); this.lamps.push({ ...l, x: w.x, y: w.y, z: w.z }); }
  /** Shop windows that can break (shopglass.ts): from x0 (viewer's left) to x1, up to y1, front along -Z like b.wall(). shop = picture behind it (Shops), hue = colour of its light. */
  readonly panes: Pane[] = [];
  pane(x0: number, x1: number, y1: number, shop: number, hue: number): void { const w = this.world((x0 + x1) / 2, 0, 0); this.panes.push({ ...w, heading: this.headingWorld(0), w: x0 - x1, h: y1, shop, hue }); }
  /** Local coordinates; y is taken from the ground when left out. Returns the placement so callers can attach a lamp. */
  prop(type: string, x: number, z: number, heading = 0, o: { y?: number; scale?: number; tint?: number } = {}): PropPlacement {
    const w = this.world(x, o.y ?? 0, z), p: PropPlacement = { type, x: w.x, y: o.y === undefined ? this.groundY(w.x, w.z) : w.y, z: w.z, heading: this.headingWorld(heading), scale: o.scale, tint: o.tint };
    this.props.push(p); return p;
  }
  /** What hangs on a house, high up: balconies, awnings (propdefs-fronts.ts). They join the props at the end of the build, so nobody who looks for a free place on the pavement meanwhile sees them, and the city stays as it is. y = foot, local. */
  readonly hung: PropPlacement[] = [];
  hang(type: string, x: number, y: number, z: number, o: { scale?: number; tint?: number } = {}): void { const w = this.world(x, y, z); this.hung.push({ type, x: w.x, y: w.y, z: w.z, heading: this.headingWorld(0), ...o }); }
  /**
   * A mesh from a model pack (public/assets/map_*.bin, props.bin) as part of the static world. Local coordinates like prop(), y is exact.
   * Drawn instanced: one draw call per name. `<name>_lo` takes over past about 120 m if the pack has it. Near ones cast shadows and show in
   * wet roads. tint colours the PAINT parts. No collider: add your own with solid() / hull() / mesh().
   */
  model(name: string, x: number, y: number, z: number, heading = 0, o: { scale?: number; tint?: number; roll?: number; pitch?: number } = {}): void {
    const w = this.world(x, y, z); this.models.push({ name, x: w.x, y: w.y, z: w.z, heading: this.headingWorld(heading), pitch: o.pitch ?? 0, roll: o.roll ?? 0, scale: o.scale ?? 1, tint: o.tint });
  }
  anchor(id: string, x: number, z: number, heading: number, length: number, halfWidth: number): void { const w = this.world(x, 0, z); this.anchors.push({ id, pos: { x: w.x, y: this.groundY(w.x, w.z), z: w.z }, heading: this.headingWorld(heading), length, halfWidth }); }
  spawn(name: string, x: number, z: number, heading: number, y?: number): void { const w = this.world(x, 0, z); this.spawns[name] = { pos: { x: w.x, y: y ?? this.groundY(w.x, w.z), z: w.z }, heading: this.headingWorld(heading) }; }
  clearZone(p: P2[]): void { this.keepClear.push(p); }
  isClear(x: number, z: number, margin = 0): boolean { for (const p of this.keepClear) { if (inPoly(p, x, z)) return false; if (margin > 0) for (let i = 0, j = p.length - 1; i < p.length; j = i++) if (segDist(p[j], p[i], x, z) < margin) return false; } return true; }

  // ---------------------------------------------------------------- output
  get triangles(): number { if (this.baked) return this.baked.triangles; let n = 0; for (const s of this.sinks.values()) n += (s.nm + s.nd) / 3; return n; }
  /** Pour chunks with little in them into a neighbour of the same variant, so they do not cost a draw call each. */
  private tidy(): void {
    const min = { world: 1500, road: 900, terrain: 1 };
    for (;;) {
      const all = [...this.sinks.entries()].filter(([, s]) => s.cx < 100000), small = all.filter(([, s]) => (s.nm + s.nd) / 3 < min[s.variant]).sort((p, q) => p[1].nm + p[1].nd - q[1].nm - q[1].nd); let done = true;
      for (const [k, s] of small) {
        let best: Sink | null = null, bd = 1e9; for (const [, t] of all) if (t !== s && t.variant === s.variant) { const d = Math.max(Math.abs(t.cx - s.cx), Math.abs(t.cz - s.cz)) * 1e6 + (t.nm + t.nd); if (d < bd && d < 2e6) { bd = d; best = t; } }
        if (!best) continue; best.append(s); this.sinks.delete(k); done = false; break;
      }
      if (done) return;
    }
  }
  /** Geometry per chunk. `massCount` = number of indices to draw when far away (big shapes only). */
  finish(): FinishedChunk[] { return [...this.finishSteps()]; }
  *finishSteps(): Generator<FinishedChunk> {
    if (this.baked) { for (let k = 0; k < this.baked.parts.length; k++) yield this.baked.read(k).next().value as FinishedChunk; return; }
    this.tidy();
    for (const s of this.sinks.values()) {
      if (!s.nm && !s.nd) continue;
      const g = new THREE.BufferGeometry(), n = s.n, idx = n > 65535 ? new Uint32Array(s.nm + s.nd) : new Uint16Array(s.nm + s.nd), { from, lods, big } = s.sorted(idx);
      const pick = <T extends Buf>(a: T, w: number): T => { const o = new (a.constructor as new (k: number) => T)(n * w); for (let i = 0, k = 0; i < n; i++) { const q = from[i] * w; for (let e = 0; e < w; e++) o[k++] = a[q + e]; } return o; }, pos = pick(s.pos, 3);
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(pick(s.nrm, 4), 4, true));
      g.setAttribute('aCol', new THREE.BufferAttribute(pick(s.col, 4), 4, true)); g.setAttribute('aMat', new THREE.BufferAttribute(pick(s.mat, 4), 4, false));
      g.setAttribute('uv', new THREE.BufferAttribute(pick(s.uv, 2), 2)); g.setAttribute('aCol2', new THREE.BufferAttribute(pick(s.col2, 4), 4, false));
      g.setIndex(new THREE.BufferAttribute(idx, 1));
      let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity; for (let i = 0; i < pos.length; i += 3) { const x = pos[i], y = pos[i + 1], z = pos[i + 2]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (z < z0) z0 = z; if (z > z1) z1 = z; }
      g.boundingBox = new THREE.Box3(new THREE.Vector3(x0, y0, z0), new THREE.Vector3(x1, y1, z1)); const c = g.boundingBox.getCenter(new THREE.Vector3()); g.boundingSphere = new THREE.Sphere(c, c.distanceTo(g.boundingBox.max));
      yield { variant: s.variant, geometry: g, massCount: big, fullCount: s.nm + s.nd, lods, center: c, far: s.cx >= 100000, tile: s.cx >= 200000 ? [s.cx - 200064, s.cz] : null };
    }
  }
  /** Free the working memory. The builder still answers groundY afterwards. */
  release(): void { this.sinks.clear(); shelf.clear(); this.cur = [null, null, null]; }
  /** Create all static colliders on one fixed body. */
  colliders(ph: IPhysics, layer = 1): number { let n = 0; for (const k of this.colliderSteps(ph, layer)) n = k; return n; }
  *colliderSteps(ph: IPhysics, layer = 1): Generator<number> {
    let n = 0; const R = ph.R, body = ph.world.createRigidBody(R.RigidBodyDesc.fixed()), G = ph.groups(layer, 0xffff);
    for (const c of this.colliderDefs) {
      let d = null;
      if (c.t === 'box') d = R.ColliderDesc.cuboid(c.hx, c.hy, c.hz).setTranslation(c.x, c.y, c.z).setRotation({ x: c.q[0], y: c.q[1], z: c.q[2], w: c.q[3] });
      else if (c.t === 'hull') d = R.ColliderDesc.convexHull(c.pts);
      else d = R.ColliderDesc.trimesh(c.pts, c.idx, R.TriMeshFlags.FIX_INTERNAL_EDGES);
      if (!d) continue;
      ph.tag(ph.world.createCollider(d.setCollisionGroups(G).setFriction(c.surface === 'wall' ? 0.25 : 0.7).setRestitution(0.05), body), c.t !== 'mesh' && c.look ? { kind: 'world', surface: c.surface, look: c.look } : { kind: 'world', surface: c.surface }); if (++n % 60 === 0) yield n;
    }
    yield this.colliderDefs.length;
  }
  /** Hand the recorded props to the destruction module and link lamps to them. */
  placeProps(g: Pick<Game, 'props'>): void { for (const _ of this.propSteps(g)) void _; }
  *propSteps(g: Pick<Game, 'props'>): Generator<number> { let n = 0; for (const p of this.props) { const i = g.props.add(p.type, { x: p.x, y: p.y, z: p.z }, p.heading, p.scale, p.tint); if (p.lights) for (const l of p.lights) l.prop = i; if (++n % 300 === 0) yield n; } }
}

// ------------------------------------------------------------------ small maths
const OCT = [[0, 1, 2], [0, 2, 3], [0, 3, 4], [0, 4, 5], [0, 5, 6], [0, 6, 7]];
const fan = (n: number): number[][] => Array.from({ length: n - 2 }, (_, i) => [0, i + 1, i + 2]);
const norm2 = (x: number, z: number): P2 => { const l = Math.hypot(x, z) || 1; return [x / l, z / l]; };
export const segDist = (a: P2, b: P2, x: number, z: number): number => { const dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t); };
export function isConvex(p: readonly P2[]): boolean {
  const n = p.length; for (let i = 0; i < n; i++) { const a = p[i], b = p[(i + 1) % n], c = p[(i + 2) % n]; if ((b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]) > 1e-3) return false; } return true;
}
/** Triangles (indices into outline then holes), counter-clockwise seen from above. */
export function triangulate(p: readonly P2[], holes?: readonly P2[][]): number[][] {
  if (!holes?.length && p.length === 3) return [[0, 1, 2]];
  if (!holes?.length && isConvex(p)) return fan(p.length);
  const t = THREE.ShapeUtils.triangulateShape(p.map(([x, z]) => new THREE.Vector2(x, z)), (holes ?? []).map((h) => h.map(([x, z]) => new THREE.Vector2(x, z)))), all = holes ? p.concat(...holes) : p;
  return t.map((f) => { const [a, b, c] = f.map((i) => all[i]); return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) > 0 ? [f[0], f[2], f[1]] : f; });
}
