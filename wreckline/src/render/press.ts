/**
 * PRESS: the corners of the city in 16 bytes instead of 36, and only on the graphics chip.
 *
 *   const p = new Press(renderer)
 *   const g = p.shape(geometry)      the same piece pressed and sent (null = it does not fit: draw the old one). Nothing of the old one is needed any more
 *   p.done()                         after the last piece: the table of materials goes too
 *   readBack(g)                      places and triangles fetched back from the graphics chip, for the few who want to know once (modes/crash/veil.ts)
 *
 * Nothing is rounded: the map file stores places in 1/512 m and texture places in 1/4096 (world/bake.ts), and so does this. Colour, material, second colour and normal belong together and there are few different ones:
 * they are lines in a table (uPal), and a corner only says which line. The shader (midnight.ts, PRESSED) takes it apart:
 *   word 0   x 21 bits, y low 11          word 2   u 22 bits, line 10
 *   word 1   z 21, y high 6, line low 5   word 3   v 22 bits, shade 8, line high 2
 * The words travel as two times four numbers of 16 bits: a float in the shader holds those exactly, and pieces that are not pressed can use the same program (their x is 0, which is outside the map).
 */
import * as THREE from 'three';
import { U } from './midnight';

/** Zero of the packed places: 2048 m west, 40 m below the street. The highest is 216 m above it. */ const X0 = 1 << 20, Y0 = 40 * 512, UV0 = 1 << 21, /** Texture places further out are written as steps of so many repeats, in the table. */ FAR = 512, ROWS = 1 << 17;
const round = Math.round;

export class Press {
  /** For the notes: pieces, corners, lines in the table. */ readonly stats = { pieces: 0, corners: 0, lines: 0 };
  private rows = new Uint32Array(1 << 16); /** Four words a line. */ private hash = new Int32Array(1 << 18); private n = 0;
  constructor(private r: THREE.WebGLRenderer | null) {}
  /** The number of this line, a new one if need be. -1 = the table is full. */
  private line(a: number, b: number, c: number, d: number): number {
    const R = this.rows, H = this.hash, m = H.length - 1; let h = Math.imul(Math.imul(Math.imul(a ^ 0x9e3779b1, 0x85ebca77) ^ b, 0xc2b2ae3d) ^ c, 0x27d4eb2f) ^ d; h ^= h >>> 15; for (let k = h & m; ; k = (k + 1) & m) { const i = H[k] - 1; if (i < 0) { if (this.n >= ROWS) return -1; const o = this.n * 4; if (o + 4 > R.length) { this.rows = new Uint32Array(R.length * 2); this.rows.set(R); } this.rows[o] = a; this.rows[o + 1] = b; this.rows[o + 2] = c; this.rows[o + 3] = d; H[k] = ++this.n; return this.n - 1; } const o = i * 4; if (R[o] === a && R[o + 1] === b && R[o + 2] === c && R[o + 3] === d) return i; }
  }
  /** The corners as words, or null when a number does not fit. */
  pack(g: THREE.BufferGeometry): Uint32Array | null {
    const A = g.attributes, P = A.position.array, N = A.normal.array, C = A.aCol.array, M = A.aMat.array, T = A.uv.array, D = A.aCol2.array, n = A.position.count, W = new Uint32Array(n * 4); let a = -1, b = 0, c = 0, d = 0, id = 0;
    for (let i = 0; i < n; i++) {
      const o = i * 4, t = i * 2, q = i * 3, x = round(P[q] * 512) + X0, y = round(P[q + 1] * 512) + Y0, z = round(P[q + 2] * 512) + X0; if (x <= 131072 || x >= 2 * X0 || z < 0 || z >= 2 * X0 || y < 0 || y >= 1 << 17 || M[o + 3]) return null;
      const u = round(T[t] * 4096), v = round(T[t + 1] * 4096), ku = Math.floor(u / (FAR * 4096) + 0.5), kv = Math.floor(v / (FAR * 4096) + 0.5); if (ku < -8 || ku > 7 || kv < -8 || kv > 7) return null;
      const e = (C[o] | (C[o + 1] << 8) | (C[o + 2] << 16) | ((N[o] + 128) << 24)) >>> 0, f = (D[o] | (D[o + 1] << 8) | (D[o + 2] << 16) | (D[o + 3] << 24)) >>> 0, h = (M[o] | (M[o + 1] << 8) | (M[o + 2] << 16) | ((N[o + 1] + 128) << 24)) >>> 0, k = (N[o + 2] + 128) | ((ku + 8) << 8) | ((kv + 8) << 12);
      if (e !== a || f !== b || h !== c || k !== d) { id = this.line((a = e), (b = f), (c = h), (d = k)); if (id < 0) return null; } const pu = u - ku * FAR * 4096 + UV0, pv = v - kv * FAR * 4096 + UV0;
      W[o] = x | ((y & 2047) << 21); W[o + 1] = z | ((y >> 11) << 21) | ((id & 31) << 27); W[o + 2] = pu | (((id >> 5) & 1023) << 22); W[o + 3] = pv | (C[o + 3] << 22) | ((id >> 15) << 30);
    } return W;
  }
  shape(g: THREE.BufferGeometry): THREE.BufferGeometry | null {
    const r = this.r; if (!r) return null; const W = this.pack(g); if (!W) return null; const gl = r.getContext() as WebGL2RenderingContext, I = g.index!.array, was = gl.getParameter(gl.VERTEX_ARRAY_BINDING) as WebGLVertexArrayObject | null, send = (to: number, a: ArrayBufferView): WebGLBuffer => { const b = gl.createBuffer()!; gl.bindBuffer(to, b); gl.bufferData(to, a, gl.STATIC_DRAW); return b; };
    gl.bindVertexArray(null); const vb = send(gl.ARRAY_BUFFER, W), ib = send(gl.ELEMENT_ARRAY_BUFFER, I); gl.bindVertexArray(was); // three.js keeps the list of triangles in the vertex array it has bound
    const out = new THREE.BufferGeometry(), data = Object.assign(new THREE.GLBufferAttribute(vb, gl.UNSIGNED_SHORT, 8, 2, W.length / 4), { array: new Uint16Array(0) }) /* three.js wants to see what kind of numbers they are */, wide = I.BYTES_PER_ELEMENT === 4; for (const [k, at] of [['aKeyA', 0], ['aKeyB', 4]] as const) out.setAttribute(k, new THREE.InterleavedBufferAttribute(data as unknown as THREE.InterleavedBuffer, 4, at));
    out.setIndex(new THREE.GLBufferAttribute(ib, wide ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT, 1, wide ? 4 : 2, I.length) as unknown as THREE.BufferAttribute); out.boundingBox = g.boundingBox; out.boundingSphere = g.boundingSphere; out.drawRange = { ...g.drawRange };
    out.userData.back = (): THREE.BufferGeometry => { const w = new Uint32Array(W0 * 4), i = wide ? new Uint32Array(I0) : new Uint16Array(I0), get = (b: WebGLBuffer, a: ArrayBufferView): void => { gl.bindBuffer(gl.COPY_READ_BUFFER, b); gl.getBufferSubData(gl.COPY_READ_BUFFER, 0, a); }; get(vb, w); get(ib, i); gl.bindBuffer(gl.COPY_READ_BUFFER, null); return open(w, i); }; const W0 = W.length / 4, I0 = I.length;
    this.stats.pieces++; this.stats.corners += W0; this.stats.lines = this.n; return out;
  }
  /** Every piece is there: the table goes to the graphics chip, before the first picture, and nothing of it stays here. */
  done(): void { if (!this.n) return; const h = Math.ceil(this.n / 256), t = new THREE.DataTexture(this.rows.slice(0, h * 1024), 256, h, THREE.RGBAIntegerFormat, THREE.UnsignedIntType); t.internalFormat = 'RGBA32UI'; t.minFilter = t.magFilter = THREE.NearestFilter; t.generateMipmaps = false; t.unpackAlignment = 4; t.needsUpdate = true; t.onUpdate = () => { t.onUpdate = null; t.image = { data: null as never, width: 256, height: h }; }; U.uPal.value.dispose(); U.uPal.value = t; this.rows = new Uint32Array(0); this.hash = new Int32Array(0); }
}
/** Places and triangles out of the words. */
export function open(w: Uint32Array, index: Uint16Array | Uint32Array): THREE.BufferGeometry { const n = w.length / 4, P = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const a = w[i * 4], b = w[i * 4 + 1]; P[i * 3] = ((a & 2097151) - X0) / 512; P[i * 3 + 1] = (((a >>> 21) | (((b >>> 21) & 63) << 11)) - Y0) / 512; P[i * 3 + 2] = ((b & 2097151) - X0) / 512; } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setIndex(new THREE.BufferAttribute(index, 1)); return g; }
/** This piece with places and triangles one can read: itself, or a copy from the graphics chip that nobody should keep. */
export const readBack = (g: THREE.BufferGeometry): THREE.BufferGeometry => (g.userData?.back as (() => THREE.BufferGeometry) | undefined)?.() ?? g;
