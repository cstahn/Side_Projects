/**
 * STOCK: the standing props of the whole city without one buffer of corners.
 *
 * There are 11,500 props but only about a hundred simple shapes. Up to v0.3 every prop had its own corners in one big buffer: 1.7 million of them, 60 MB on the graphics chip and for a while 60 MB more in the page.
 * Now every shape is there once and every prop is one line in a table, both as pictures of plain numbers (about 2 MB). A list of triangles says "prop 4711, corner 12", as one number: prop * per + corner,
 * and the shader looks both up (midnight.ts, STOCK). It is still one draw call for all of them, and a prop that is new or turns up later costs one line.
 */
import * as THREE from 'three';

interface Shape { geometry: THREE.BufferGeometry }
/** Corners and props per row of the two pictures. The shader has the same numbers. */ const ROW = 512;
/** Three bytes in one number: a float holds 24 bits exactly. */ const three = (a: number, b: number, c: number): number => a + b * 256 + c * 65536;
const picture = (data: Float32Array, w: number, h: number): THREE.DataTexture => { const t = new THREE.DataTexture(data, w, h, THREE.RGBAFormat, THREE.FloatType); t.minFilter = t.magFilter = THREE.NearestFilter; t.generateMipmaps = false; t.needsUpdate = true; return t; };
/** Half a box in fifths of a metre, 1 to 15 each way: the shader takes a part of a house out as a whole when it stands between the lens and the car (midnight.ts, vHide). 0 = not such a part. */
const size = (h: { x: number; y: number; z: number }): number => { const f = (v: number): number => Math.min(15, Math.max(1, Math.round(v * 5))); return f(h.x) + f(h.y) * 16 + f(h.z) * 256; };
/** One corner: place and normal | place in the texture, colour, material | shade, part and layer, second colour. */
export function corners(shapes: readonly Shape[], out: Float32Array): void {
  let o = 0; for (const m of shapes) {
    const A = m.geometry.attributes, P = A.position.array, N = A.normal.array, k = N instanceof Int16Array ? 1 / 258 : 1, C = A.aCol.array, M = A.aMat.array, U = A.uv.array, D = A.aCol2.array;
    for (let i = 0, n = A.position.count; i < n; i++, o += 12) {
      const q = i * 4; out[o] = P[i * 3]; out[o + 1] = P[i * 3 + 1]; out[o + 2] = P[i * 3 + 2]; out[o + 3] = three(Math.round(N[q] * k) + 128, Math.round(N[q + 1] * k) + 128, Math.round(N[q + 2] * k) + 128);
      out[o + 4] = U[i * 2]; out[o + 5] = U[i * 2 + 1]; out[o + 6] = three(C[q], C[q + 1], C[q + 2]); out[o + 7] = three(M[q], M[q + 1], M[q + 2]); out[o + 8] = three(C[q + 3], M[q + 3], D[q + 3]); out[o + 9] = three(D[q], D[q + 1], D[q + 2]);
    }
  }
}

export class Stock {
  /** The city's prop material once more: same program, but it reads the two pictures. */ readonly mat: THREE.Material;
  /** Numbers one prop takes up in the lists of triangles: at least as many as its shape has corners. */ per = 0;
  private at = new Map<Shape, number>(); private shapes: Shape[] = []; private nv = 0; private stale = false; private line = new Float32Array(0); private book: THREE.DataTexture | null = null; private table: THREE.DataTexture | null = null; private own: Record<string, THREE.IUniform> = { uStock: { value: null }, uStand: { value: null }, uStockN: { value: 0 } };
  constructor(flat: THREE.Material) { this.mat = this.twin(flat); }
  private twin(m: THREE.Material): THREE.Material {
    if (!(m instanceof THREE.ShaderMaterial)) return m; const b = new THREE.ShaderMaterial({ name: m.name, vertexShader: m.vertexShader, fragmentShader: m.fragmentShader, uniforms: { ...m.uniforms, ...this.own }, defines: m.defines, side: m.side, colorWrite: m.colorWrite, blending: m.blending, blendSrc: m.blendSrc, blendDst: m.blendDst, blendSrcAlpha: m.blendSrcAlpha, blendDstAlpha: m.blendDstAlpha, polygonOffset: m.polygonOffset, polygonOffsetFactor: m.polygonOffsetFactor, polygonOffsetUnits: m.polygonOffsetUnits, alphaToCoverage: m.alphaToCoverage });
    b.userData = { ...m.userData }; if (m.userData.depth) b.userData.depth = this.twin(m.userData.depth as THREE.Material); return b;
  }
  /** Makes sure this shape is known. true = the numbers in all lists change (a shape with more corners than any before). */
  shape(m: Shape): boolean {
    if (this.at.has(m)) return false; const n = m.geometry.attributes.position.count; this.at.set(m, this.nv); this.shapes.push(m); this.nv += n; this.stale = true; if (n <= this.per) return false; this.per = Math.ceil(n / 64) * 64; return true;
  }
  /** Where prop i stands. `M` = its matrix (turned about the upright axis and scaled evenly, nothing else) from place a on, `T` = its colour from place t on, `box` = half its size when it is a part of a house. */
  stand(i: number, m: Shape, M: ArrayLike<number>, a: number, T: ArrayLike<number>, t: number, box?: { x: number; y: number; z: number }): void {
    if (i * 8 + 8 > this.line.length) { const L = new Float32Array(Math.ceil((i + 1) * 1.1 / ROW) * ROW * 8); L.set(this.line); this.line = L; this.table?.dispose(); this.table = null; }
    const L = this.line, o = i * 8, q = (c: number): number => Math.round(Math.min(1, Math.max(0, c)) * 4095); L[o] = M[a + 12]; L[o + 1] = M[a + 13]; L[o + 2] = M[a + 14]; L[o + 3] = this.at.get(m)!; L[o + 4] = M[a]; L[o + 5] = M[a + 8]; L[o + 6] = q(T[t]) * 4096 + q(T[t + 1]); L[o + 7] = Math.min(1, Math.max(0, T[t + 2])) * .5 + (box ? size(box) : 0); if (this.table) this.table.needsUpdate = true;
  }
  /** Before drawing: what is new goes to the graphics chip. The corners are not kept in the page, they can be read from the pack again. */
  flush(): void {
    if (this.stale) { this.stale = false; this.book?.dispose(); const h = Math.ceil(this.nv / ROW), data = new Float32Array(ROW * 12 * h); corners(this.shapes, data); const t = (this.book = picture(data, ROW * 3, h)); t.onUpdate = () => { t.onUpdate = null; t.image = { data: null as never, width: ROW * 3, height: h }; }; this.own.uStock.value = t; }
    if (!this.table && this.line.length) { this.table = picture(this.line, ROW * 2, this.line.length / (ROW * 8)); this.own.uStand.value = this.table; } this.own.uStockN.value = this.per;
  }
}
