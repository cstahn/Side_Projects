/**
 * FOLD: the bodies of the cars nobody drives lie zipped in memory. All fourteen open are 18 MB, folded 4.
 *
 *   const z = await fold(parts)      zips lists of numbers (in the background, behind the loading bar). null = this browser cannot, they stay open
 *   unfold(z, parts)                 opens them again at once, the same numbers to the last bit: a car is needed in the very moment somebody picks it, that cannot wait for a promise
 *
 * Neighbours in these lists are nearly alike, so what is zipped is the difference to the number before, low bytes and high bytes apart.
 */
export type Numbers = Uint16Array | Int16Array | Uint8Array;
/** A list and how many numbers belong together (3 for a place). */ export interface Part { a: Numbers; w: number }
const bytes = (p: readonly Part[]): number => p.reduce((n, { a }) => n + a.byteLength, 0);

export async function fold(parts: readonly Part[]): Promise<Uint8Array | null> {
  if (typeof CompressionStream === 'undefined') return null; const B = new Uint8Array(bytes(parts)); let at = 0;
  for (const { a, w } of parts) { const n = a.length / w, two = a.BYTES_PER_ELEMENT === 2; for (let k = 0; k < w; k++) { let p = 0; for (let i = 0; i < n; i++) { const v = a[i * w + k], d = v - p; p = v; if (two) { const z = ((d << 1) ^ ((d << 16) >> 31)) & 0xffff; B[at + i] = z & 255; B[at + n + i] = z >> 8; } else B[at + i] = d; } at += two ? n * 2 : n; } }
  try { return new Uint8Array(await new Response(new Blob([B]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer()); } catch { return null; }
}
/** Fills the lists of `parts` with what fold() took from lists of the same size. */
export function unfold(z: Uint8Array, parts: readonly Part[]): void {
  const B = inflate(z, bytes(parts)); let at = 0;
  for (const { a, w } of parts) { const n = a.length / w, two = a.BYTES_PER_ELEMENT === 2; for (let k = 0; k < w; k++) { let p = 0; for (let i = 0; i < n; i++) { if (two) { const q = B[at + i] | (B[at + n + i] << 8); p = (p + ((q >>> 1) ^ -(q & 1))) & 0xffff; } else p = (p + B[at + i]) & 255; a[i * w + k] = p; } at += two ? n * 2 : n; } }
}

// ------------------------------------------------------------------ unzipping without waiting (RFC 1951)
const LEN = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258], LEX = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0];
const DIS = [1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577], DEX = [0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13], ORDER = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15];
/** For every 15 bits that may come next: the sign they begin with, and how many bits it has. */
function table(L: Uint8Array, T: Uint16Array): Uint16Array {
  const count = new Uint16Array(16), next = new Uint16Array(16); for (const l of L) count[l]++; count[0] = 0; for (let l = 1, c = 0; l < 16; l++) next[l] = c = (c + count[l - 1]) << 1; T.fill(0);
  for (let s = 0; s < L.length; s++) { const l = L[s]; if (!l) continue; let c = next[l]++, r = 0; for (let i = 0; i < l; i++) { r = (r << 1) | (c & 1); c >>= 1; } for (; r < 32768; r += 1 << l) T[r] = (s << 4) | l; } return T;
}
export function inflate(z: Uint8Array, size: number): Uint8Array {
  const O = new Uint8Array(size), A = new Uint16Array(32768), D = new Uint16Array(32768); let o = 0, i = 0, buf = 0, n = 0, last = 0;
  const bits = (k: number): number => { while (n < k) { buf |= z[i++] << n; n += 8; } const v = buf & ((1 << k) - 1); buf >>>= k; n -= k; return v; }, sign = (T: Uint16Array): number => { while (n < 15) { buf |= (z[i++] ?? 0) << n; n += 8; } const e = T[buf & 32767], l = e & 15; if (!l) throw new Error('fold: these are no zipped numbers'); buf >>>= l; n -= l; return e >> 4; };
  while (!last) {
    last = bits(1); const kind = bits(2); if (!kind) { const back = n >> 3; i -= back; buf = n = 0; const len = z[i] | (z[i + 1] << 8); i += 4; O.set(z.subarray(i, i + len), o); o += len; i += len; continue; }
    if (kind === 1) { const L = new Uint8Array(288).fill(8); L.fill(9, 144, 256); L.fill(7, 256, 280); table(L, A); table(new Uint8Array(30).fill(5), D); }
    else { const a = bits(5) + 257, d = bits(5) + 1, c = bits(4) + 4, H = new Uint8Array(19), L = new Uint8Array(a + d); for (let k = 0; k < c; k++) H[ORDER[k]] = bits(3); table(H, A); for (let k = 0; k < a + d; ) { const s = sign(A); if (s < 16) { L[k++] = s; continue; } const v = s === 16 ? L[k - 1] : 0, m = s === 16 ? 3 + bits(2) : s === 17 ? 3 + bits(3) : 11 + bits(7); L.fill(v, k, k + m); k += m; } table(L.subarray(0, a), A); table(L.subarray(a), D); }
    for (;;) { const s = sign(A); if (s < 256) { O[o++] = s; continue; } if (s === 256) break; const len = LEN[s - 257] + bits(LEX[s - 257]), e = sign(D), from = o - DIS[e] - bits(DEX[e]); for (let k = 0; k < len; k++) O[o + k] = O[from + k]; o += len; }
  }
  if (o !== size) throw new Error('fold: ' + o + ' bytes instead of ' + size); return O;
}
