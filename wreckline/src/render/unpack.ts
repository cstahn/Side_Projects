/**
 * The other half of tools/lib/shrink.mjs: opens model packs that were written small for a release. Numbers that hardly change from corner to corner are stored as
 * differences, low bytes and high bytes apart, because that zips about twice as well. The Blender tools and dev mode use the plain packs (magic WLP1 and WLM1); a build
 * turns them into WLP2 and WLC2 (vite.config.ts). Triangles and corners come back exactly; 16-bit normals are rounded to two numbers of 12 bits (less than .04 degrees).
 *
 *   file     magic, length of the head, head (JSON), then every mesh in the order of the head, its streams one after the other:
 *   lists    one byte per triangle: 0 = three new numbers, else which side of which of the 28 triangles before it touches, and how it is turned; then the numbers that are left (nr of them), as differences
 *   corners  how many places ago the same place was seen (0 = a new one), then the new places (nu), as differences
 *   normals  two 12-bit numbers (octahedron), as differences; 8-bit ones are a byte stream
 *   bytes    colour, material, uv, second colour: 0 as they are, 1 every channel by itself, 2 the same as differences (one digit each in `m`)
 */
export interface Entry { vc: number; ic: number; lo: number[]; ext: number[]; i32?: boolean; n16?: boolean; meta?: Record<string, unknown>; /** Numbers left over in the triangle list, and different places. */ nr: number; nu: number; /** How each byte stream is written: [normal, if 8 bits], colour, material, [uv], [second colour]. */ m: string; uv?: number; col2?: number }
export interface Raw { P: Float32Array; N: Int8Array | Int16Array; C: Uint8Array; M: Uint8Array; U: Float32Array | null; D: Uint8Array | null; I: Uint16Array | Uint32Array }
/** Places in the past a triangle may look for its neighbour. */ export const LOOK = 28;
/** Steps of a 12-bit normal on each side of zero. */ export const OCT = 2047;

export const magicOf = (b: ArrayBuffer | Uint8Array): string => String.fromCharCode(...(b instanceof Uint8Array ? b.subarray(0, 4) : new Uint8Array(b, 0, 4)));
export function headOf(b: ArrayBuffer): { head: any; base: number } { const n = new DataView(b).getUint32(4, true); return { head: JSON.parse(new TextDecoder().decode(new Uint8Array(b, 8, n))), base: 8 + n }; }

/** Reads one stream after the other. */
export class Reader {
  private b: Uint8Array; constructor(buf: ArrayBuffer | Uint8Array, public at: number) { this.b = buf instanceof Uint8Array ? buf : new Uint8Array(buf); }
  /** Triangles: n corners, `left` numbers that no neighbour gives away. wide = more than 65535 corners. */
  list(n: number, left: number, wide: boolean): Uint16Array | Uint32Array {
    const b = this.b, I = wide ? new Uint32Array(n) : new Uint16Array(n), T = n / 3, A = this.at + T, B = A + left, C = wide ? B + left : 0, mask = wide ? 0xffffff : 0xffff; let r = 0, p = 0;
    const next = (): number => { const z = b[A + r] | (b[B + r] << 8) | (C ? b[C + r] << 16 : 0); r++; return (p = (p + ((z >>> 1) ^ -(z & 1))) & mask); };
    for (let t = 0; t < T; t++) {
      const c = b[this.at + t], o = t * 3; if (!c) { I[o] = next(); I[o + 1] = next(); I[o + 2] = next(); continue; }
      const k = c - 1, turn = k % 3, e = ((k - turn) / 3) % 3, s = o - 3 - ((k - turn) / 3 - e); I[o + turn] = I[s + ((e + 1) % 3)]; I[o + ((turn + 1) % 3)] = I[s + e]; I[o + ((turn + 2) % 3)] = next();
    }
    this.at = A + left * (wide ? 3 : 2); return I;
  }
  places(n: number, own: number, lo: number[], ext: number[]): Float32Array {
    const b = this.b, P = new Float32Array(n * 3), A = this.at, V = A + n * 3, first = new Uint32Array(own), q = [0, 0, 0]; let u = 0; // first: the corner that brought each place
    for (let i = 0; i < n; i++) { const back = b[A + i] | (b[A + n + i] << 8) | (b[A + n * 2 + i] << 16); if (back) { const o = first[u - back] * 3; P[i * 3] = P[o]; P[i * 3 + 1] = P[o + 1]; P[i * 3 + 2] = P[o + 2]; continue; }
      for (let k = 0; k < 3; k++) { const s = V + k * 2 * own + u, z = b[s] | (b[s + own] << 8); q[k] = (q[k] + ((z >>> 1) ^ -(z & 1))) & 0xffff; P[i * 3 + k] = (q[k] / 65535) * ext[k] + lo[k]; } first[u++] = i; }
    this.at = V + own * 6; return P;
  }
  normals(n: number): Int16Array {
    const b = this.b, N = new Int16Array(n * 4), A = this.at; let u = 0, v = 0;
    for (let i = 0; i < n; i++) { let z = b[A + i] | (b[A + n + i] << 8); u += (z >>> 1) ^ -(z & 1); z = b[A + n * 2 + i] | (b[A + n * 3 + i] << 8); v += (z >>> 1) ^ -(z & 1); unfold(u, v, N, i * 4); }
    this.at = A + n * 4; return N;
  }
  bytes(n: number, w: number, how: string): Uint8Array<ArrayBuffer> {
    const b = this.b, O = new Uint8Array(n * w), A = this.at; this.at += n * w; if (how === '0') { O.set(b.subarray(A, A + n * w)); return O; }
    const d = how === '2'; for (let k = 0; k < w; k++) { let p = 0; for (let i = 0, s = A + k * n; i < n; i++) { const x = b[s + i]; p = d ? (p + x) & 255 : x; O[i * w + k] = p; } } return O;
  }
}
/** Two numbers on an unfolded octahedron, back to a direction of length 1 as 16-bit numbers. */
export function unfold(u: number, v: number, N: Int16Array | number[], o: number): void {
  let x = u / OCT, y = v / OCT; const z = 1 - Math.abs(x) - Math.abs(y); if (z < 0) { const q = (1 - Math.abs(y)) * (x < 0 ? -1 : 1); y = (1 - Math.abs(x)) * (y < 0 ? -1 : 1); x = q; }
  const k = 32767 / Math.sqrt(x * x + y * y + z * z); N[o] = Math.round(x * k); N[o + 1] = Math.round(y * k); N[o + 2] = Math.round(z * k);
}

/** One mesh, and how many bytes it takes in the file. */
function meshOf(r: Reader, e: Entry): Raw {
  const n = e.vc; let k = 0; const I = r.list(e.ic, e.nr, !!e.i32), P = r.places(n, e.nu, e.lo, e.ext), N = e.n16 ? r.normals(n) : new Int8Array(r.bytes(n, 4, e.m[k++]).buffer), C = r.bytes(n, 4, e.m[k++]), M = r.bytes(n, 4, e.m[k++]);
  return { P, N, C, M, U: e.uv !== undefined ? new Float32Array(r.bytes(n, 8, e.m[k++]).buffer) : null, D: e.col2 !== undefined ? r.bytes(n, 4, e.m[k++]) : null, I };
}
const listSize = (n: number, left: number, wide = false): number => n / 3 + left * (wide ? 3 : 2), meshSize = (e: Entry): number => listSize(e.ic, e.nr, e.i32) + e.nu * 6 + e.vc * (3 + 4 + 4 + 4 + (e.uv !== undefined ? 8 : 0) + (e.col2 !== undefined ? 4 : 0));
/** Every mesh of a pack (WLP2), one at a time. */
export function* meshesOf(buf: ArrayBuffer): Generator<[string, Entry, Raw]> { const { head, base } = headOf(buf), r = new Reader(buf, base); for (const [name, e] of Object.entries<Entry>(head.meshes)) yield [name, e, meshOf(r, e)]; }
/** What a stream must be able to do (packs.ts): hand over the next n bytes. */ export interface Source { take(n: number): Promise<Uint8Array<ArrayBuffer>> }
const u32 = (b: Uint8Array, at: number): number => new DataView(b.buffer, b.byteOffset).getUint32(at, true), headFrom = async (s: Source, top: Uint8Array): Promise<any> => JSON.parse(new TextDecoder().decode(await s.take(u32(top, 4))));
/** The same from a stream, of which only one mesh is in memory at a time. `top` = the first eight bytes, which the reader needs to know what it is. */
export async function* meshesFrom(s: Source, top: Uint8Array): AsyncGenerator<[string, Entry, Raw]> { const head = await headFrom(s, top); for (const [name, e] of Object.entries<Entry>(head.meshes)) yield [name, e, meshOf(new Reader(await s.take(meshSize(e)), 0), e)]; }
/** The same for a plain pack (WLP1): views into the file where that is possible. */
export function* plainMeshesOf(buf: ArrayBuffer): Generator<[string, Entry, Raw]> {
  const { head, base } = headOf(buf);
  for (const [name, e] of Object.entries<any>(head.meshes)) {
    const n = e.vc as number, q = new Uint16Array(buf, base + e.pos, n * 4), P = new Float32Array(n * 3); for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) P[i * 3 + k] = (q[i * 4 + k] / 65535) * e.ext[k] + e.lo[k];
    yield [name, e, { P, N: e.n16 ? new Int16Array(buf, base + e.nrm, n * 4) : new Int8Array(buf, base + e.nrm, n * 4), C: new Uint8Array(buf, base + e.col, n * 4), M: new Uint8Array(buf, base + e.mat, n * 4), U: e.uv !== undefined ? new Float32Array(buf, base + e.uv, n * 2) : null, D: e.col2 !== undefined ? new Uint8Array(buf, base + e.col2, n * 4) : null, I: e.i32 ? new Uint32Array(buf, base + e.idx, e.ic) : new Uint16Array(buf, base + e.idx, e.ic) }];
  }
}

export interface Mid { vc: number; sum: number; /** Middle and far list. */ mid: Uint16Array | null; far: Uint16Array | null }
/** The coarser lists of tools/car-mids.mjs, small (WLC2) or plain (WLM1). */
export function* midsOf(buf: ArrayBuffer): Generator<[string, Mid]> {
  const { head, base } = headOf(buf), small = magicOf(buf) === 'WLC2', r = new Reader(buf, base);
  for (const [name, e] of Object.entries<{ vc: number; sum: number; at: number; n: number; at2?: number; n2?: number; nr?: number; nr2?: number }>(head)) {
    const one = (at: number | undefined, n: number | undefined, left: number | undefined): Uint16Array | null => (!n ? null : small ? (r.list(n, left!, false) as Uint16Array) : new Uint16Array(buf, base + at!, n)); yield [name, { vc: e.vc, sum: e.sum, mid: one(e.at, e.n, e.nr), far: one(e.at2, e.n2, e.nr2) }];
  }
}
/** The small ones (WLC2) from a stream. */
export async function* midsFrom(s: Source, top: Uint8Array): AsyncGenerator<[string, Mid]> {
  const head = await headFrom(s, top); for (const [name, e] of Object.entries<{ vc: number; sum: number; n: number; n2?: number; nr?: number; nr2?: number }>(head)) { const one = async (n = 0, left = 0): Promise<Uint16Array | null> => (n ? (new Reader(await s.take(listSize(n, left)), 0).list(n, left, false) as Uint16Array) : null); yield [name, { vc: e.vc, sum: e.sum, mid: await one(e.n, e.nr), far: await one(e.n2, e.nr2) }]; }
}
