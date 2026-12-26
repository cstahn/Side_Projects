import { describe, expect, test } from 'vitest';
import * as THREE from 'three';
import { open, Press, readBack } from '../src/render/press';
import { Rng } from '../src/core/rng';

/** A piece of a city with numbers in the steps of map.bin. */
function piece(n: number, rng: Rng, far = 0): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry(), P = new Float32Array(n * 3), N = new Int8Array(n * 4), C = new Uint8Array(n * 4), M = new Uint8Array(n * 4), D = new Uint8Array(n * 4), T = new Float32Array(n * 2), b = (k: number) => Math.floor(rng.next() * k);
  for (let i = 0; i < n; i++) { P[i * 3] = (b(1100 * 1024) - 1100 * 512) / 512; P[i * 3 + 1] = (b(230 * 512) - 20 * 512) / 512; P[i * 3 + 2] = (b(1100 * 1024) - 1100 * 512) / 512; T[i * 2] = (b(1700 * 4096) - 850 * 4096) / 4096 + far; T[i * 2 + 1] = (b(20 * 4096) - 10 * 4096) / 4096; const q = i >> 2; for (let e = 0; e < 3; e++) { N[i * 4 + e] = ((q * 37 + e * 91) % 255) - 127; C[i * 4 + e] = (q * 13 + e * 7) & 255; M[i * 4 + e] = (q * 5 + e) & 255; } C[i * 4 + 3] = b(256); for (let e = 0; e < 4; e++) D[i * 4 + e] = (q * 3 + e * 50) & 255; }
  const put = (k: string, a: any, w: number, norm = false) => g.setAttribute(k, new THREE.BufferAttribute(a, w, norm)); put('position', P, 3); put('normal', N, 4, true); put('aCol', C, 4, true); put('aMat', M, 4); put('uv', T, 2); put('aCol2', D, 4); g.setIndex([...Array(n).keys()]); g.computeBoundingBox(); g.computeBoundingSphere(); return g;
}
/** What the shader does (midnight.ts, PRESSED), in the same steps. */
function shader(W: Uint32Array, R: Uint32Array, i: number) {
  const [x, y, z, w] = W.subarray(i * 4, i * 4 + 4), id = (y >>> 27) | ((z >>> 22) << 5) | ((w >>> 30) << 15), r = R.subarray(id * 4, id * 4 + 4), by = (v: number, k: number) => (v >>> k) & 255; expect(x & 2097151, 'the shader knows a pressed corner by this').toBeGreaterThan(131072);
  return { p: [((x & 2097151) - 1048576) / 512, (((x >>> 21) | (((y >>> 21) & 63) << 11)) - 20480) / 512, ((y & 2097151) - 1048576) / 512], n: [by(r[0], 24) - 128, by(r[2], 24) - 128, by(r[3], 0) - 128], col: [by(r[0], 0), by(r[0], 8), by(r[0], 16), by(w, 22)], mat: [by(r[2], 0), by(r[2], 8), by(r[2], 16), 0], col2: [by(r[1], 0), by(r[1], 8), by(r[1], 16), by(r[1], 24)], uv: [((z & 4194303) - 2097152) / 4096 + (((r[3] >>> 8) & 15) - 8) * 512, ((w & 4194303) - 2097152) / 4096 + (((r[3] >>> 12) & 15) - 8) * 512] };
}
/** Just enough of a graphics chip. */
function chip() { const gl = { VERTEX_ARRAY_BINDING: 1, ARRAY_BUFFER: 2, ELEMENT_ARRAY_BUFFER: 3, STATIC_DRAW: 4, UNSIGNED_SHORT: 5, UNSIGNED_INT: 6, COPY_READ_BUFFER: 7, at: {} as Record<number, any>, vao: 'three' as unknown, sent: 0, getParameter: () => gl.vao, bindVertexArray: (v: unknown) => { gl.vao = v; }, createBuffer: () => ({ a: null }), bindBuffer: (t: number, b: unknown) => { if (t === 3) expect(gl.vao, 'the vertex array of three.js stays as it is').toBe(null); gl.at[t] = b; }, bufferData: (t: number, a: any) => { gl.at[t].a = a.slice(); gl.sent += a.byteLength; }, getBufferSubData: (t: number, _o: number, a: any) => { a.set(gl.at[t].a); } }; return { gl, r: { getContext: () => gl } as unknown as THREE.WebGLRenderer }; }

describe('the pressed city', () => {
  test('every number comes out of the 16 bytes as it went in', () => {
    const rng = new Rng(5), g = piece(4000, rng), p = new Press(null), W = p.pack(g)!, A = g.attributes, R = (p as any).rows as Uint32Array; expect(W.byteLength).toBe(4000 * 16);
    for (let i = 0; i < 4000; i++) { const s = shader(W, R, i), o = i * 4; expect(s.p).toEqual([...A.position.array.slice(i * 3, i * 3 + 3)]); expect(s.uv).toEqual([...A.uv.array.slice(i * 2, i * 2 + 2)]); expect(s.n).toEqual([...A.normal.array.slice(o, o + 3)]); expect(s.col).toEqual([...A.aCol.array.slice(o, o + 4)]); expect(s.mat).toEqual([...A.aMat.array.slice(o, o + 4)]); expect(s.col2).toEqual([...A.aCol2.array.slice(o, o + 4)]); }
    expect((p as any).n).toBeLessThan(4000);
  });
  test('it is sent at once, three.js finds its buffers, and the places can be read back', () => {
    const { gl, r } = chip(), g = piece(400, new Rng(6)), p = new Press(r), s = p.shape(g)!; expect(gl.vao).toBe('three'); expect(gl.sent).toBe(400 * 16 + 400 * 2); expect(Object.keys(s.attributes)).toEqual(['aKeyA', 'aKeyB']); expect((s.attributes.aKeyA as any).data.isGLBufferAttribute).toBe(true); expect(s.index!.count).toBe(400); expect(s.boundingSphere).toBe(g.boundingSphere);
    const b = readBack(s); expect(b).not.toBe(s); expect([...b.attributes.position.array]).toEqual([...g.attributes.position.array]); expect([...b.index!.array]).toEqual([...g.index!.array]); expect(readBack(g)).toBe(g);
  });
  test('what does not fit is left as it is', () => { const p = new Press(null), rng = new Rng(7), high = piece(8, rng), off = piece(8, rng), wide = piece(8, rng, 9000), part = piece(8, rng); high.attributes.position.array[4] = 230; off.attributes.position.array[0] = -2000; (part.attributes.aMat.array as Uint8Array)[3] = 5; for (const g of [high, off, wide, part]) expect(p.pack(g)).toBe(null); expect(open(p.pack(piece(8, rng))!, new Uint16Array(3)).attributes.position.count).toBe(8); });
});
