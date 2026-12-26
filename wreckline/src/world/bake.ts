/**
 * BAKED MAP: everything buildMap() works out, packed into one file, so the game does not have to build the island on the phone.
 *
 *   node tools/bake-map.mjs             builds the map headless and writes public/assets/map.bin
 *   encodeMap(built, hash) => bytes     used by the tool
 *   decodeMap(bytes) => BuiltMap        same shape as buildMap() returns; decodeSteps() is the same in slices, and also from a stream (MapSource)
 *   b.baked.read(k)                     chunk geometry, unpacked one by one: from a stream only in the order of the file (b.finishSteps() does them all)
 *   mapHashOf(bytes) => string          the fingerprint of the sources it was made from (tools/lib/map-hash.mjs)
 *
 * Packing: numbers are fixed-point, stored as the difference to a guess (last vertex; for the fourth corner of a quad the parallelogram)
 * in 1 to 4 bytes. The file is a row of sections with their lengths in front, then the chunks: a phone reads it from front to back and never has more than one of them in memory. Materials are a palette, normals / occlusion / materials are runs. Collider corners are whole 1/1024 m already when the map is built, so physics is exactly the same.
 */
import * as THREE from 'three';
import type { LampDef, SurfaceKind } from '../core/contracts';
import type { V3 } from '../core/types';
import { WorldBuilder, type BakedChunks, type ColliderDef, type FinishedChunk, type VariantId } from './builder';
import { arcTable, LaneGraph, type GraphLane, type Junction, type RoadPt, type RoadSegment, type SignalTiming } from './lanes';
import { openSea, SEA_CELLS } from './horizon';
import { openness, pack, unpack } from './openness';
import { Terrain } from './terrain';
import type { BuiltMap } from './world';

export const roundColliders = (list: readonly ColliderDef[]): void => { for (const c of list) if (c.t !== 'box') for (let i = 0; i < c.pts.length; i++) c.pts[i] = Math.round(c.pts[i] * COLL) / COLL; };
const MAGIC = 0x314d4c57, VERSION = 9, POS = 512, /** Collider corners: the build rounds them to the same steps (world.ts), so physics is exactly the same. */ COLL = 1024, UV = 4096, LAND = 256, VARIANTS: VariantId[] = ['world', 'road', 'terrain'];
const SURFACES: SurfaceKind[] = ['asphalt', 'concrete', 'dirt', 'sand', 'grass', 'wood', 'metal', 'water', 'wall'], MODES: LampDef['mode'][] = [undefined, 'steady', 'flicker', 'blink', 'chase'];

// ------------------------------------------------------------------ bytes
class Out {
  b = new Uint8Array(1 << 20); n = 0; private f = new Float32Array(1); private fb = new Uint8Array(this.f.buffer);
  private room(k: number): void { if (this.n + k > this.b.length) { const c = new Uint8Array(Math.max(this.b.length * 2, this.n + k)); c.set(this.b); this.b = c; } }
  u8(v: number): void { this.room(1); this.b[this.n++] = v; }
  u32(v: number): void { this.room(4); for (let i = 0; i < 4; i++) this.b[this.n++] = (v >>> (i * 8)) & 255; }
  f32(v: number): void { this.room(4); this.f[0] = v; this.b.set(this.fb, this.n); this.n += 4; }
  /** Unsigned, 7 bits per byte. */ v(v: number): void { this.room(5); while (v > 127) { this.b[this.n++] = (v & 127) | 128; v = Math.floor(v / 128); } this.b[this.n++] = v; }
  /** Signed. */ z(v: number): void { this.v(v < 0 ? -v * 2 - 1 : v * 2); }
  bytes(a: Uint8Array): void { this.room(a.length); this.b.set(a, this.n); this.n += a.length; }
  json(o: unknown): void { const a = new TextEncoder().encode(JSON.stringify(o)); this.u32(a.length); this.bytes(a); }
  get done(): Uint8Array { return this.b.subarray(0, this.n); }
  /** Runs of equal bytes. */ runs(a: ArrayLike<number>): void { let i = 0; while (i < a.length) { let j = i + 1; while (j < a.length && a[j] === a[i]) j++; this.v(j - i); this.u8(a[i]); i = j; } }
}
class In {
  n = 0; private dv: DataView; constructor(readonly b: Uint8Array) { this.dv = new DataView(b.buffer, b.byteOffset, b.byteLength); }
  u8(): number { return this.b[this.n++]; }
  u32(): number { const v = this.dv.getUint32(this.n, true); this.n += 4; return v; }
  f32(): number { const v = this.dv.getFloat32(this.n, true); this.n += 4; return v; }
  v(): number { const b = this.b; let x = b[this.n++]; if (x < 128) return x; let v = x & 127, k = 128; do { x = b[this.n++]; v += (x & 127) * k; k *= 128; } while (x > 127); return v; }
  z(): number { const v = this.v(); return v & 1 ? -(v + 1) / 2 : v / 2; }
  json<T>(): T { const l = this.u32(), t = new TextDecoder().decode(this.b.subarray(this.n, this.n + l)); this.n += l; return JSON.parse(t) as T; }
  runs(out: Uint8Array): Uint8Array { let i = 0; while (i < out.length) { const c = this.v(), x = this.u8(); out.fill(x, i, i + c); i += c; } return out; }
}

// ------------------------------------------------------------------ lines and the lane graph
function putPts(o: Out, p: readonly RoadPt[]): void { const lean = p.some((q) => q.b); o.v(p.length * 2 + (lean ? 1 : 0)); let x = 0, y = 0, z = 0; for (const q of p) { const a = Math.round(q.x * 1000), b = Math.round(q.y * 1000), c = Math.round(q.z * 1000); o.z(a - x); o.z(b - y); o.z(c - z); x = a; y = b; z = c; if (lean) o.z(Math.round((q.b ?? 0) * 10000)); } }
function getPts(i: In): RoadPt[] { const h = i.v(), n = h >> 1, lean = h & 1, out: RoadPt[] = new Array(n); let x = 0, y = 0, z = 0; for (let k = 0; k < n; k++) { x += i.z(); y += i.z(); z += i.z(); const q: RoadPt = { x: x / 1000, y: y / 1000, z: z / 1000 }; if (lean) { const b = i.z(); if (b) q.b = b / 10000; } out[k] = q; } return out; }
const tidy = (_k: string, v: unknown): unknown => (typeof v === 'number' && !Number.isInteger(v) ? Math.round(v * 1e5) / 1e5 : v);
function putGraph(o: Out, g: LaneGraph): void {
  o.json(JSON.parse(JSON.stringify({ lanes: g.lanes.map(({ pts: _p, cum: _c, len: _l, ...r }) => r), roads: g.roads, segments: g.segments.map(({ pts: _p, full: _f, len: _l, ...r }) => r), junctions: g.junctions, timing: g.timing }, tidy)));
  for (const l of g.lanes) putPts(o, l.pts); for (const s of g.segments) { putPts(o, s.pts); putPts(o, s.full); }
}
function getGraph(i: In): LaneGraph {
  const j = i.json<{ lanes: GraphLane[]; roads: LaneGraph['roads']; segments: RoadSegment[]; junctions: Junction[]; timing: SignalTiming }>();
  for (const l of j.lanes) { l.pts = getPts(i); l.cum = arcTable(l.pts); l.len = l.cum[l.cum.length - 1]; } for (const s of j.segments) { s.pts = getPts(i); s.full = getPts(i); s.len = arcTable(s.pts)[s.pts.length - 1]; }
  return new LaneGraph(j.lanes, [...j.roads], j.segments, j.junctions, j.timing, [], true);
}

// ------------------------------------------------------------------ geometry
/** Vertices that close a quad (…, v, v+1, v+2, v, v+2, v+3): their guess is the parallelogram. */
interface Pal { ids: Map<string, number>; rows: number[] }
function putChunk(o: Out, c: FinishedChunk, pal: Pal): void {
  const g = c.geometry, P = g.attributes.position.array, N = g.attributes.normal.array, C = g.attributes.aCol.array, M = g.attributes.aMat.array, T = g.attributes.uv.array, D = g.attributes.aCol2.array, I = g.index!.array, n = P.length / 3;
  o.u8(VARIANTS.indexOf(c.variant) | (c.far ? 4 : 0) | (c.tile ? 8 : 0)); if (c.tile) { o.z(c.tile[0]); o.z(c.tile[1]); } o.v(n); o.v(I.length); o.v(c.massCount); for (const l of c.lods) o.v(l);
  // triangles: runs of fresh quads, or loose ones relative to the newest vertex
  const four = new Uint8Array(n); let next = 0, k = 0; const quadAt = (q: number, v: number) => q + 5 < I.length && I[q] === v && I[q + 1] === v + 1 && I[q + 2] === v + 2 && I[q + 3] === v && I[q + 4] === v + 2 && I[q + 5] === v + 3;
  while (k < I.length) { let m = 0; while (quadAt(k + m * 6, next + m * 4)) { four[next + m * 4 + 3] = 1; m++; } if (m) { o.v(m * 2 + 1); k += m * 6; next += m * 4; continue; } let e = k, nx = next; while (e < I.length && !quadAt(e, nx)) { for (let q = 0; q < 3; q++) nx = Math.max(nx, I[e + q] + 1); e += 3; } o.v(((e - k) / 3) * 2); for (; k < e; k++) { o.z(I[k] - next); if (I[k] >= next) next = I[k] + 1; } }
  for (const [A, w, s] of [[P, 3, POS], [T, 2, UV]] as const) for (let a = 0; a < w; a++) { const q = (i: number) => Math.round(A[i * w + a] * s); for (let i = 0; i < n; i++) o.z(q(i) - (four[i] ? q(i - 1) + q(i - 3) - q(i - 2) : i ? q(i - 1) : 0)); }
  const run = (same: (i: number, j: number) => boolean, put: (i: number) => void) => { let i = 0; while (i < n) { let j = i + 1; while (j < n && same(i, j)) j++; o.v(j - i); put(i); i = j; } };
  run((i, j) => N[i * 4] === N[j * 4] && N[i * 4 + 1] === N[j * 4 + 1] && N[i * 4 + 2] === N[j * 4 + 2], (i) => { o.u8(N[i * 4] & 255); o.u8(N[i * 4 + 1] & 255); o.u8(N[i * 4 + 2] & 255); });
  const row = (i: number) => [C[i * 4], C[i * 4 + 1], C[i * 4 + 2], D[i * 4], D[i * 4 + 1], D[i * 4 + 2], D[i * 4 + 3], M[i * 4], M[i * 4 + 1], M[i * 4 + 2]];
  run((i, j) => { for (let q = 0; q < 4; q++) if ((q < 3 && C[i * 4 + q] !== C[j * 4 + q]) || D[i * 4 + q] !== D[j * 4 + q] || M[i * 4 + q] !== M[j * 4 + q]) return false; return true; }, (i) => { const r = row(i), key = r.join(); let id = pal.ids.get(key); if (id === undefined) { id = pal.ids.size; pal.ids.set(key, id); pal.rows.push(...r); } o.v(id); });
  run((i, j) => C[i * 4 + 3] === C[j * 4 + 3], (i) => o.u8(C[i * 4 + 3]));
}
function getChunk(i: In, pal: Uint8Array): FinishedChunk {
  const f = i.u8(), tile: [number, number] | null = f & 8 ? [i.z(), i.z()] : null, n = i.v(), ni = i.v(), massCount = i.v(), lods: [number, number, number] = [i.v(), i.v(), i.v()], I = n > 65535 ? new Uint32Array(ni) : new Uint16Array(ni), four = new Uint8Array(n); let next = 0, k = 0;
  while (k < ni) { const h = i.v(); let m = h >> 1; if (h & 1) for (; m > 0; m--) { I[k++] = next; I[k++] = next + 1; I[k++] = next + 2; I[k++] = next; I[k++] = next + 2; I[k++] = next + 3; four[next + 3] = 1; next += 4; } else for (m *= 3; m > 0; m--) { const v = next + i.z(); I[k++] = v; if (v >= next) next = v + 1; } }
  const P = new Float32Array(n * 3), T = new Float32Array(n * 2), N = new Int8Array(n * 4), C = new Uint8Array(n * 4), D = new Uint8Array(n * 4), M = new Uint8Array(n * 4), lo = [0, 0, 0], hi = [0, 0, 0];
  for (const [A, w, s] of [[P, 3, POS], [T, 2, UV]] as const) for (let a = 0; a < w; a++) { let p1 = 0, p2 = 0, p3 = 0, mn = 1e12, mx = -1e12; const inv = 1 / s; for (let q = 0, o = a; q < n; q++, o += w) { const v = i.z() + (four[q] ? p1 + p3 - p2 : p1); p3 = p2; p2 = p1; p1 = v; A[o] = v * inv; if (v < mn) mn = v; if (v > mx) mx = v; } if (w === 3) { lo[a] = mn * inv; hi[a] = mx * inv; } }
  for (let q = 0; q < n; ) { const c = i.v(), x = i.u8(), y = i.u8(), z = i.u8(); for (const e = q + c; q < e; q++) { N[q * 4] = x; N[q * 4 + 1] = y; N[q * 4 + 2] = z; } }
  for (let q = 0; q < n; ) { const c = i.v(), r = i.v() * 10; for (const e = q + c; q < e; q++) { const o = q * 4; C[o] = pal[r]; C[o + 1] = pal[r + 1]; C[o + 2] = pal[r + 2]; D[o] = pal[r + 3]; D[o + 1] = pal[r + 4]; D[o + 2] = pal[r + 5]; D[o + 3] = pal[r + 6]; M[o] = pal[r + 7]; M[o + 1] = pal[r + 8]; M[o + 2] = pal[r + 9]; } }
  for (let q = 0; q < n; ) { const c = i.v(), a = i.u8(); for (const e = q + c; q < e; q++) C[q * 4 + 3] = a; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 4, true)); g.setAttribute('aCol', new THREE.BufferAttribute(C, 4, true)); g.setAttribute('aMat', new THREE.BufferAttribute(M, 4, false)); g.setAttribute('uv', new THREE.BufferAttribute(T, 2)); g.setAttribute('aCol2', new THREE.BufferAttribute(D, 4, false)); g.setIndex(new THREE.BufferAttribute(I, 1));
  g.boundingBox = new THREE.Box3(new THREE.Vector3(...(lo as [number, number, number])), new THREE.Vector3(...(hi as [number, number, number]))); const center = g.boundingBox.getCenter(new THREE.Vector3()); g.boundingSphere = new THREE.Sphere(center, center.distanceTo(g.boundingBox.max)); return { variant: VARIANTS[f & 3], geometry: g, massCount, fullCount: ni, lods, center, far: !!(f & 4), tile };
}

// ------------------------------------------------------------------ the whole map
/** Size of the coarse land mesh: builds it once to find out. */
const coarseSize = (t: Terrain): [number, number] => { if (!t.coarseSize[0]) t.meshes({ material: () => ({}) } as never); return t.coarseSize; };
export function encodeMap(m: BuiltMap, hash: string): Uint8Array {
  const b = m.b, t = m.terrain; let o = new Out(); const parts = [o], part = (): void => { parts.push((o = new Out())); }; const types = [...new Set(b.props.map((p) => p.type))], names = [...new Set(b.models.map((q) => q.name))], lampOf = new Map(b.lamps.map((l, i) => [l, i]));
  o.json({ bounds: b.bounds, spawns: b.spawns, anchors: b.anchors, waters: b.waters, panes: JSON.parse(JSON.stringify(b.panes, tidy)), looks: b.looks, steam: m.steam, types, names, triangles: b.triangles, dyes: t.dyes, dries: t.dryList(), coarse: coarseSize(t), counts: [b.lamps.length, b.props.length, b.models.length, b.colliderDefs.length] });
  putGraph(o, m.graph); putGraph(o, m.skyway); part();
  for (const l of b.lamps) { o.f32(l.x); o.f32(l.y); o.f32(l.z); o.u32(l.color); o.f32(l.intensity); o.f32(l.radius); o.f32(l.halo ?? -1); o.u8(MODES.indexOf(l.mode)); o.f32(l.phase ?? -1); }
  for (const p of b.props) { o.u8(types.indexOf(p.type)); o.f32(p.x); o.f32(p.y); o.f32(p.z); o.f32(p.heading); o.f32(p.scale ?? -1); o.u32(p.tint === undefined ? 0xffffffff : p.tint); o.v(p.lights?.length ?? 0); for (const l of p.lights ?? []) o.v(lampOf.get(l)! + 1); }
  for (const q of b.models) { o.v(names.indexOf(q.name)); for (const v of [q.x, q.y, q.z, q.heading, q.pitch, q.roll, q.scale]) o.f32(v); o.u32(q.tint === undefined ? 0xffffffff : q.tint); }
  part(); for (const c of b.colliderDefs) { const look = c.t === 'mesh' ? 0 : (c.look ?? 0); o.u8((c.t === 'box' ? 0 : c.t === 'hull' ? 16 : 32) | SURFACES.indexOf(c.surface) | (look ? 64 : 0)); if (look) o.u8(look); if (c.t === 'box') for (const v of [c.x, c.y, c.z, c.hx, c.hy, c.hz, ...c.q]) o.f32(v); else { o.v(c.pts.length); const l = [0, 0, 0]; c.pts.forEach((v, k) => { const q = Math.round(v * COLL); o.z(q - l[k % 3]); l[k % 3] = q; }); if (c.t === 'mesh') { o.v(c.idx.length); let p = 0; for (const v of c.idx) { o.z(v - p); p = v; } } } }
  // land
  part(); const { H, side: S } = t; for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) { const q = (a: number, c: number) => (a < 0 || c < 0 ? 0 : Math.round(H[c * S + a] * LAND)); o.z(q(i, j) - (i && j ? q(i - 1, j) + q(i, j - 1) - q(i - 1, j - 1) : i ? q(i - 1, j) : q(i, j - 1))); }
  o.runs(t.roadGap); o.runs(t.gone); o.runs(t.kind); o.runs(t.paintOf); o.runs(openSea(t));
  // declared ground
  part(); const tiles = b.groundTiles(); o.v(tiles.length); let last = 0; for (const [id, d] of tiles) { o.v(id - last); last = id; let i = 0, p = 0; while (i < d.length) { let j = i; while (j < d.length && d[j] === p) j++; o.v(j - i); if (j < d.length) { o.z(d[j] - p); p = d[j]; j++; } i = j; } }
  // geometry, palette first
  const pal: Pal = { ids: new Map(), rows: [] }, body = new Out(), list: { n: number; b: THREE.Box3; whole: boolean }[] = [], all: FinishedChunk[] = []; for (const c of b.finishSteps()) { all.push(c); const at = body.n; putChunk(body, c, pal); list.push({ n: body.n - at, b: c.geometry.boundingBox!, whole: c.far || !!c.tile }); }
  const sky = openness(all, b.bounds, b.groundY, (x, z) => t.groundY(x, z)); part(); o.v(sky.w); o.v(sky.h); for (const p of pack(sky)) o.runs(p);
  o.v(pal.ids.size); o.bytes(Uint8Array.from(pal.rows)); o.v(list.length); for (const c of list) { o.v(c.n); o.u8(c.whole ? 1 : 0); for (const v of [c.b.min.x, c.b.max.x, c.b.min.z, c.b.max.z]) o.z(Math.round(v)); }
  const file = new Out(); file.u32(MAGIC); file.u32(VERSION); file.json(hash); for (const p of parts) file.u32(p.n); for (const p of parts) file.bytes(p.done); file.bytes(body.done); return file.b.slice(0, file.n);
}
export function mapHashOf(bytes: Uint8Array): string | null { const i = new In(bytes); return bytes.length > 16 && i.u32() === MAGIC && i.u32() === VERSION ? i.json<string>() : null; }
/** Where a packed map comes from: the next n bytes, or, while a stream has not brought them yet, a promise to wait for before asking again (render/packs.ts, Feed). `all` = the whole file is in memory. */
export interface MapSource { next(n: number): Uint8Array | Promise<void>; all?: Uint8Array }
const inMemory = (all: Uint8Array): MapSource => { let at = 0; return { all, next: (n) => all.subarray(at, (at += n)) }; };
/** The next n bytes. Passes the promises of the stream on to whoever turns the crank. */
function* piece(s: MapSource, n: number): Generator<Promise<void>, In> { for (;;) { const b = s.next(n); if (b instanceof Uint8Array) return new In(b); yield b; } }
/** Reads the beginning: the fingerprint, or null when this is no baked map of this version. decodeSteps() goes on from there. */
export function* hashSteps(s: MapSource): Generator<Promise<void>, string | null> { const i = yield* piece(s, 12); if (i.u32() !== MAGIC || i.u32() !== VERSION) return null; return JSON.parse(new TextDecoder().decode((yield* piece(s, i.u32())).b)) as string; }
export function decodeMap(bytes: Uint8Array): BuiltMap { const s = inMemory(bytes); hashSteps(s).next(); const d = decodeSteps(s); for (;;) { const r = d.next(); if (r.done) return r.value; } }
/** Everything but the chunks. Call hashSteps() first: this goes on where that one stopped. */
export function* decodeSteps(s: MapSource): Generator<number | Promise<void>, BuiltMap> {
  let ms = 0, t0 = performance.now(); const lap = () => { ms += performance.now() - t0; }, go = () => { t0 = performance.now(); }, top = yield* piece(s, 24), long = [0, 1, 2, 3, 4, 5].map(() => top.u32()); let i = yield* piece(s, long[0]); go();
  const h = i.json<{ bounds: WorldBuilder['bounds']; spawns: WorldBuilder['spawns']; anchors: WorldBuilder['anchors']; waters: WorldBuilder['waters']; panes?: WorldBuilder['panes']; looks?: WorldBuilder['looks']; steam: V3[]; types: string[]; names: string[]; triangles: number; dyes: [number, number][]; dries: [number, number][][]; coarse: [number, number]; counts: number[] }>(), b = new WorldBuilder(), graph = getGraph(i), skyway = getGraph(i);
  lap(); yield 0.1; i = yield* piece(s, long[1]); go(); const opt = (v: number) => (v < 0 ? undefined : v), col = (v: number) => (v === 0xffffffff ? undefined : v);
  Object.assign(b.bounds, h.bounds); Object.assign(b.spawns, h.spawns); b.anchors.push(...h.anchors); b.waters.push(...h.waters); b.panes.push(...(h.panes ?? [])); b.looks.push(...(h.looks ?? []));
  for (let k = 0; k < h.counts[0]; k++) { const l: LampDef = { x: i.f32(), y: i.f32(), z: i.f32(), color: i.u32(), intensity: i.f32(), radius: i.f32() }, halo = opt(i.f32()), mode = MODES[i.u8()], phase = opt(i.f32()); if (halo !== undefined) l.halo = halo; if (mode) l.mode = mode; if (phase !== undefined) l.phase = phase; b.lamps.push(l); }
  for (let k = 0; k < h.counts[1]; k++) { const type = h.types[i.u8()], x = i.f32(), y = i.f32(), z = i.f32(), heading = i.f32(), scale = opt(i.f32()), tint = col(i.u32()), n = i.v(), p: WorldBuilder['props'][number] = { type, x, y, z, heading, scale, tint }; if (n) { p.lights = []; for (let q = 0; q < n; q++) { const l = b.lamps[i.v() - 1]; if (l) p.lights.push(l); } } b.props.push(p); }
  for (let k = 0; k < h.counts[2]; k++) { const name = h.names[i.v()], x = i.f32(), y = i.f32(), z = i.f32(), heading = i.f32(), pitch = i.f32(), roll = i.f32(), scale = i.f32(); b.models.push({ name, x, y, z, heading, pitch, roll, scale, tint: col(i.u32()) }); }
  i = yield* piece(s, long[2]); for (let k = 0; k < h.counts[3]; k++) {
    const g = i.u8(), look = g & 64 ? i.u8() : 0, f = g & 63, surface = SURFACES[f & 15]; let c: ColliderDef; if (f < 16) c = { t: 'box', x: i.f32(), y: i.f32(), z: i.f32(), hx: i.f32(), hy: i.f32(), hz: i.f32(), q: [i.f32(), i.f32(), i.f32(), i.f32()], surface };
    else { const pts = new Float32Array(i.v()); let x = 0, y = 0, z = 0; for (let q = 0; q < pts.length; q += 3) { pts[q] = (x += i.z()) / COLL; pts[q + 1] = (y += i.z()) / COLL; pts[q + 2] = (z += i.z()) / COLL; } if (f < 32) c = { t: 'hull', pts, surface }; else { const idx = new Uint32Array(i.v()); let p = 0; for (let q = 0; q < idx.length; q++) idx[q] = p += i.z(); c = { t: 'mesh', pts, idx, surface }; } } if (look && c.t !== 'mesh') c.look = look; b.colliderDefs.push(c);
  }
  lap(); yield 0.4; i = yield* piece(s, long[3]); go(); const t = new Terrain([graph]), H = t.H, S = t.side; for (let j = 0, o = 0; j < S; j++) { let left = 0, ul = 0; for (let k = 0; k < S; k++, o++) { const up = j ? H[o - S] : 0, v = i.z() + (k && j ? left + up - ul : k ? left : up); H[o] = v; left = v; ul = up; } } for (let o = 0; o < H.length; o++) H[o] /= LAND;
  i.runs(t.roadGap); i.runs(t.gone); i.runs(t.kind); i.runs(t.paintOf); t.seaCells = i.runs(new Uint8Array(SEA_CELLS)); t.coarseSize = h.coarse; t.dyes.push(...h.dyes); for (const d of h.dries) t.dry(d); t.ready = true; t.release(); b.terrain = t;
  lap(); yield 0.7; i = yield* piece(s, long[4]); go(); const heights = i, nt = heights.v(), d = new Int16Array(WorldBuilder.TILE_CELLS); b.setGroundTiles((function* (i: In): Generator<[number, Int16Array]> { let id = 0; for (let k = 0; k < nt; k++) { id += i.v(); d.fill(0); let q = 0, p = 0; while (q < d.length) { const c = i.v(); if (p) d.fill(p, q, q + c); q += c; if (q < d.length) { p += i.z(); d[q++] = p; } } yield [id, d]; } })(heights)); /* one tile at a time: all of them are 15 MB */
  i = yield* piece(s, long[5]); const ow = i.v(), oh = i.v(), planes = [0, 1, 2, 3].map(() => i.runs(new Uint8Array(ow * oh))); lap(); yield 0.85; go(); const sky = { w: ow, h: oh, minX: b.bounds.minX, minZ: b.bounds.minZ, sizeX: b.bounds.maxX - b.bounds.minX, sizeZ: b.bounds.maxZ - b.bounds.minZ, data: unpack(ow, oh, planes) };
  const np = i.v(), pal = i.b.slice(i.n, (i.n += np * 10)), nc = i.v(), parts: BakedChunks['parts'] = [], at: number[] = [], sizes: number[] = []; let from = 0; for (let k = 0; k < nc; k++) { sizes.push(i.v()); parts.push({ whole: !!i.u8(), x0: i.z(), x1: i.z(), z0: i.z(), z1: i.z() }); }
  if (s.all) { from = s.all.length - sizes.reduce((a, n) => a + n, 0); for (const n of sizes) { at.push(from); from += n; } }
  b.baked = { triangles: h.triangles, parts, *read(k) { return getChunk(s.all ? new In(s.all.subarray(at[k], at[k] + sizes[k])) : yield* piece(s, sizes[k]), pal); } };
  lap(); return { b, graph, skyway, terrain: t, steam: h.steam, ms, sky };
}
