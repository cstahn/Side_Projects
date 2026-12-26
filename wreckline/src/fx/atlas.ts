/**
 * Pictures of the effects.
 *
 * 1. Flip-books (public/assets/fx/books.bin, made by tools/fx/books.py): real gas, solved in 3D, photographed at sixteen moments and lit from three sides. Four pages of 1024 x 1024 in one texture array:
 *      0 smoke: 4 x 4 cells       R lit from the right, G lit from above, B lit from the left, A how much it covers
 *      1 fireball in the air      R leans to the right (.5 = neither), G lit from above, B heat (square root), A how much it covers
 *      2 fireball on the road     the same
 *      3 top half: fire that keeps burning, 8 x 2 cells of 128 x 256 (like 1), bottom half: water thrown up, 4 x 2 cells of 256 x 256 (like 0)
 *    A second, small array says where the gas goes until the next cell (R to the right, G downwards, in cells): the shader slides from one cell to the next, so sixteen pictures move like sixty.
 *    24 MB on the graphics chip together with 2; at quality 'low' half the width, a quarter of that. On a phone the pages are packed (render/squeeze.ts): 7 MB, and 2 when budget.light says so.
 * 2. A cloudy noise that repeats without a seam, worked out at start-up: wisps, scorch marks, dust. It also stands in for the smoke until the books are there (tests, a missing file).
 */
import * as THREE from 'three';
import { budget } from '../core/tier';
import { grabPack } from '../render/assets';
import { Weaver } from '../render/weave';
import booksUrl from '../../public/assets/fx/books.bin?url';

export const PAGE = { smoke: 0, air: 1, road: 2, mixed: 3 } as const;
/** One dot, until the real ones are there. */
function dot(px: number[], n: number, format: THREE.PixelFormat, size: number): THREE.DataArrayTexture { const a = new Uint8Array(n * size); for (let i = 0; i < a.length; i++) a[i] = px[i % size]; const t = new THREE.DataArrayTexture(a, 1, 1, n); t.format = format; t.needsUpdate = true; return t; }
export const BOOKS = { /** The four pages. */ tBook: { value: dot([150, 170, 150, 0], 4, THREE.RGBAFormat, 4) as THREE.Texture }, /** Where the gas goes. */ tMove: { value: dot([128, 128], 4, THREE.RGFormat, 2) as THREE.Texture }, /** x = 1 when the books are there, y = how far the pictures of movement reach (in cells). */ uBook: { value: new THREE.Vector2(0, .25) } };

const VS = `#version 300 es
out vec2 v; void main(){ v=vec2(gl_VertexID&1,gl_VertexID>>1)*2.; gl_Position=vec4(v*2.-1.,0.,1.); }`;
const FS = `#version 300 es
precision highp float; uniform sampler2D t0,t1,t2,t3; in vec2 v; out vec4 o; void main(){ o=vec4(texture(t0,v).r,texture(t1,v).r,texture(t2,v).r,texture(t3,v).r); }`;
interface Head { size: number; move: number; reach: number; pages: [number, number][][] }
let loading: Promise<void> | null = null;
/** Fetches the books and puts them on the graphics chip. Harmless to call twice. Until it is done smoke is drawn from the noise. */
export function loadBooks(r: THREE.WebGLRenderer, half: boolean): Promise<void> { return (loading ??= bring(r, half).catch((e) => { console.warn('effects: no flip-books', e); })); }
async function bring(r: THREE.WebGLRenderer, half: boolean): Promise<void> {
  if (budget.phone) return bringSmall(r, half || budget.light > 0);
  const buf = await grabPack(booksUrl), dv = new DataView(buf), n = dv.getUint32(4, true), h = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, n))) as Head, base = 8 + n, gl = r.getContext() as WebGL2RenderingContext, N = h.pages.length, S = half ? h.size / 2 : h.size, M = h.move;
  const shader = (t: number, s: string): WebGLShader => { const q = gl.createShader(t)!; gl.shaderSource(q, s); gl.compileShader(q); return q; }, p = gl.createProgram()!; for (const q of [shader(gl.VERTEX_SHADER, VS), shader(gl.FRAGMENT_SHADER, FS)]) { gl.attachShader(p, q); gl.deleteShader(q); } gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) ?? 'program');
  const levels = half ? 5 : 6 /* a cell is 8 dots wide in the smallest one: they never run into each other */, make = (size: number, format: number, lv: number): WebGLTexture => { const t = gl.createTexture()!; gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D_ARRAY, t); gl.texStorage3D(gl.TEXTURE_2D_ARRAY, lv, format, size, size, N); for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_MIN_FILTER, lv > 1 ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D_ARRAY, k, v); return t; };
  const book = make(S, gl.RGBA8, levels), move = make(M, gl.RG8, 1), fb = gl.createFramebuffer()!, vao = gl.createVertexArray()!; r.resetState();
  for (let i = 0; i < N; i++) { // one page at a time, so that no step is long
    const pic = await Promise.all(h.pages[i].map(([at, len]) => picture(new Uint8Array(buf, base + at, len))));
    for (const [first, count, to, size] of [[0, 4, book, S], [4, 2, move, M]] as const) {
      for (const c of [gl.BLEND, gl.DEPTH_TEST, gl.CULL_FACE, gl.SCISSOR_TEST, gl.STENCIL_TEST]) gl.disable(c); gl.colorMask(true, true, true, true); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
      const src: WebGLTexture[] = []; gl.useProgram(p); for (let k = 0; k < 4; k++) { gl.activeTexture(gl.TEXTURE0 + k); gl.bindSampler(k, null); gl.uniform1i(gl.getUniformLocation(p, 't' + k), k); if (k >= count) { gl.bindTexture(gl.TEXTURE_2D, src[0]); continue; } const t = gl.createTexture()!; src.push(t); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, pic[first + k] as TexImageSource); for (const [q, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, q, v); }
      gl.bindVertexArray(vao); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, to, 0, i); gl.viewport(0, 0, size, size); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.bindVertexArray(null); for (const t of src) gl.deleteTexture(t);
    }
    if (i === N - 1) { gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D_ARRAY, book); gl.generateMipmap(gl.TEXTURE_2D_ARRAY); } r.resetState(); for (const b of pic) if ('close' in b) b.close(); await new Promise((go) => setTimeout(go));
  }
  gl.deleteFramebuffer(fb); gl.deleteVertexArray(vao); gl.deleteProgram(p); BOOKS.tBook.value = adopt(r, book, S, N, THREE.RGBAFormat, levels > 1); BOOKS.tMove.value = adopt(r, move, M, N, THREE.RGFormat, false); BOOKS.uBook.value.set(1, h.reach); r.resetState();
}
/** For a phone: one picture is unpacked at a time, and the pages are packed. Without that (a very old phone) they have half the width. */
async function bringSmall(r: THREE.WebGLRenderer, half: boolean): Promise<void> {
  const buf = await grabPack(booksUrl), dv = new DataView(buf), n = dv.getUint32(4, true), h = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, n))) as Head, base = 8 + n, gl = r.getContext() as WebGL2RenderingContext, N = h.pages.length, M = h.move, W = new Weaver(r), of = (p: [number, number][]): Uint8Array[] => p.map(([at, len]) => new Uint8Array(buf, base + at, len));
  const levels = (S: number): number => (S > 512 ? 6 : 5), copy = (from: WebGLTexture, to: WebGLTexture, size: number, lv: number, i: number): void => { const fb = gl.createFramebuffer()!; gl.bindFramebuffer(gl.READ_FRAMEBUFFER, fb); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D_ARRAY, to); for (let l = 0; l < lv; l++) { gl.framebufferTexture2D(gl.READ_FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, from, l); gl.copyTexSubImage3D(gl.TEXTURE_2D_ARRAY, l, 0, 0, i, 0, 0, size >> l, size >> l); } gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null); gl.deleteFramebuffer(fb); r.resetState(); };
  const plain = (size: number, format: number, lv: number): WebGLTexture => { const t = gl.createTexture()!; gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D_ARRAY, t); gl.texStorage3D(gl.TEXTURE_2D_ARRAY, lv, format, size, size, N); for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_MIN_FILTER, lv > 1 ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D_ARRAY, k, v); r.resetState(); return t; };
  const tight = !!W.tight, S = half || !tight ? h.size / 2 : h.size, lv = levels(S), book = tight ? W.room(S, S, lv, N, gl.CLAMP_TO_EDGE, gl.CLAMP_TO_EDGE) : plain(S, gl.RGBA8, lv), move = plain(M, gl.RG8, 1);
  try { for (let i = 0; i < N; i++) {
    const p = await W.plain(of(h.pages[i].slice(0, 4)), S, S, lv); if (!tight) copy(p, book, S, lv, i); else if (!(await W.pack(p, S, S, lv, book, i, [1, 1, 1, 1.2], !i))) { for (const t of [p, book, move]) gl.deleteTexture(t); return await bringSmall(r, half); /* plain ones now */ } gl.deleteTexture(p);
    const q = await W.plain(of(h.pages[i].slice(4, 6)), M, M, 1); copy(q, move, M, 1, i); gl.deleteTexture(q); await new Promise((go) => setTimeout(go));
  } } finally { W.dispose(); }
  BOOKS.tBook.value = adopt(r, book, S, N, THREE.RGBAFormat, true); BOOKS.tMove.value = adopt(r, move, M, N, THREE.RGFormat, false); BOOKS.uBook.value.set(1, h.reach); r.resetState();
}
/** three.js gets a texture that is already on the chip: it only binds it (as in render/textures.ts). */
function adopt(r: THREE.WebGLRenderer, tex: WebGLTexture, size: number, n: number, format: THREE.PixelFormat, mips: boolean): THREE.DataArrayTexture {
  const t = new THREE.DataArrayTexture(null, size, size, n), q = r.properties.get(t) as Record<string, unknown>; q.__webglTexture = tex; q.__webglInit = true; t.name = 'fx-book'; t.format = format; t.type = THREE.UnsignedByteType; t.colorSpace = THREE.NoColorSpace; t.magFilter = THREE.LinearFilter; t.minFilter = mips ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter; t.generateMipmaps = false; return t;
}
async function picture(bytes: Uint8Array): Promise<ImageBitmap | HTMLImageElement> {
  const blob = new Blob([bytes as BlobPart], { type: 'image/webp' }); if (typeof createImageBitmap === 'function') { try { return await createImageBitmap(blob, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }); } catch { /* a browser that does not know the options */ } try { return await createImageBitmap(blob); } catch { /* use an image element */ } }
  const url = URL.createObjectURL(blob), im = new Image(); im.src = url; try { await im.decode(); } finally { URL.revokeObjectURL(url); } return im;
}

// ------------------------------------------------------------------ noise
const N = 512, C = 256;
function table(seed: number): Float32Array { const t = new Float32Array(4096); let s = seed; for (let i = 0; i < 4096; i++) { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; t[i] = s / 4294967296; } return t; }
/** Value noise with a wrap at 64 cells. */
function noise(T: Float32Array, x: number, y: number): number {
  const i = Math.floor(x), j = Math.floor(y); let u = x - i, v = y - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v);
  const a = i & 63, b = (i + 1) & 63, c = (j & 63) << 6, d = ((j + 1) & 63) << 6; const p = T[a + c], q = T[b + c], r = T[a + d], w = T[b + d];
  return p + (q - p) * u + (r - p) * v + (p - q - r + w) * u * v;
}
const OCT = [13, 28, 60, 128, 256];
/** Value noise that repeats after w cells. */
function tiled(T: Float32Array, x: number, y: number, w: number, o: number): number {
  const i = Math.floor(x), j = Math.floor(y); let u = x - i, v = y - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); const m = (a: number, b: number): number => T[((a % w) * 131 + (b % w) * 1009 + o) & 4095];
  const p = m(i, j), q = m(i + 1, j), r = m(i, j + 1), t = m(i + 1, j + 1); return p + (q - p) * u + (r - p) * v + (p - q - r + t) * u * v;
}
/** 2 x 2 puffs: 0 and 1 fat, 2 and 3 wispy. RG = surface direction, A = thickness; B = fine detail without a seam over the whole picture. */
export function bakePuffs(): Uint8Array {
  const out = new Uint8Array(N * N * 4), T = table(77), H = new Float32Array(C * C), A = new Float32Array(C * C); let s = 5; const R = (): number => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
  for (let cell = 0; cell < 4; cell++) {
    const wispy = cell > 1, n = wispy ? 16 : 13, bx: number[] = [], by: number[] = [], br: number[] = [], off = cell * 17.3;
    for (let i = 0; i < n; i++) { const a = R() * 6.283, d = Math.sqrt(R()) * (wispy ? .52 : .46), r = wispy ? .14 + R() * .22 : .24 + R() * .22; bx.push(Math.cos(a) * d); by.push(Math.sin(a) * d * (wispy ? .7 : 1)); br.push(r); }
    for (let j = 0; j < C; j++) for (let i = 0; i < C; i++) {
      let x = (i + .5) / C * 2 - 1, y = (j + .5) / C * 2 - 1; const e = Math.max(0, 1 - Math.hypot(x, y));
      const wx = noise(T, x * 3 + off, y * 3) - .5, wy = noise(T, x * 3 + 31, y * 3 + off) - .5, w = wispy ? .55 : .24; x += wx * w; y += wy * w;
      let h = 0, m = 0; for (let k = 0; k < n; k++) { const dx = x - bx[k], dy = y - by[k], rr = br[k] * br[k], q = rr - dx * dx - dy * dy, z = q + rr * .7; if (z > 0) m += (z / (rr * 1.7)) ** 2; if (q > 0) { const t = Math.sqrt(q) + (wispy ? .02 : .05); h = h > t ? h + t * t * .16 : t + h * h * .16; } }
      const f = noise(T, x * 7 + off, y * 7) * .55 + noise(T, x * 15, y * 15 + off) * .3 + noise(T, x * 31 + off, y * 31) * .15;
      h = h * (.72 + f * .6); H[j * C + i] = h * Math.min(1, e * 6); const cover = 1 - Math.exp(-m * (wispy ? 1.15 : 1.7) * (.35 + f * 1.25)); A[j * C + i] = cover * Math.min(1, e * 3.2);
    }
    const ox = (cell & 1) * C, oy = (cell >> 1) * C;
    for (let j = 0; j < C; j++) for (let i = 0; i < C; i++) {
      const at = (a: number, b: number): number => H[Math.min(C - 1, Math.max(0, b)) * C + Math.min(C - 1, Math.max(0, a))];
      const gx = (at(i + 2, j) - at(i - 2, j)) * 22, gy = (at(i, j + 2) - at(i, j - 2)) * 22, l = Math.hypot(gx, gy, 1), o = ((oy + j) * N + ox + i) * 4;
      let d = 0, a = .52; for (let q = 0; q < OCT.length; q++) { const e = tiled(T, (ox + i) / N * OCT[q], (oy + j) / N * OCT[q], OCT[q], q * 577); d += a * (q < 2 ? e : Math.abs(e * 2 - 1)); a *= .52; } d = Math.min(1, Math.max(0, (d - .22) * 1.75)); // one seamless field over the whole picture, so it can scroll
      const t = Math.min(1, A[j * C + i] * 1.04), flat = Math.min(1, t * 1.6); out[o] = 128 - gx / l * 127 * flat; out[o + 1] = 128 - gy / l * 127 * flat; out[o + 2] = Math.min(255, d * 255); out[o + 3] = t * t * (3 - 2 * t) * 255;
    }
  }
  return out;
}
let tex: THREE.DataTexture | null = null;
export function puffTexture(): THREE.DataTexture {
  if (tex) return tex; tex = new THREE.DataTexture(bakePuffs(), N, N, THREE.RGBAFormat, THREE.UnsignedByteType);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.magFilter = THREE.LinearFilter; tex.generateMipmaps = true; tex.onUpdate = () => { (tex!.image as { data: unknown }).data = null; tex!.onUpdate = null as never; }; /* on the chip now */ tex.needsUpdate = true; return tex;
}
