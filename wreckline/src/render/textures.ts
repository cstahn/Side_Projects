/**
 * Loads the surfaces of the game (made by tools/textures/build.py, table in layers.ts) into three texture arrays with the same layer numbers.
 *
 *   tex  mask     R tone (.5 neutral), G amount of the second colour, B glow, A gloss or wetness. Picture layers: colour (sRGB) + coverage
 *   alb  photo    RGB x 2 multiplies the colour (linear light, .5 = unchanged), A height (0 low .. 1 high; how many metres that is: LAYERS[..].relief)
 *   nrm  relief   RG normal (.5 flat; R leans to +u, G leans to +v), B roughness (0 mirror .. 1 matt), A shade in the cracks (1 = open)
 *
 * Pictures travel as grey or colour WebP without alpha (nothing can be premultiplied or dropped on the way), are decoded by the browser beside the main
 * thread and woven together by the graphics chip, one layer at a time: no step takes longer than one picture. Works from a server, from Capacitor and
 * from the single-file build (data: address). On a phone the chip also packs every layer (squeeze.ts), so 40 layers take 28 MB there and not 113, and only one picture is unpacked at any time.
 */
import * as THREE from 'three';
import maskUrl from '../../public/assets/tex/layers.bin?url';
import photoUrl from '../../public/assets/tex/surface.bin?url';
import { budget } from '../core/tier';
import { ASTC, HALF, Squeeze, packed } from './squeeze';
import { LAYERS, LAYER_COUNT, LAYER_NAMES, type LayerDef } from './layers';
import { whole } from './packs';

/** Pixels below this coverage are thrown away by the shader (midnight.ts). Mipmaps keep the same share of pixels above it. */
const CUT = 0.42;
/** A plane of a layer: a constant, or where its WebP lies in the file. */
type Plane = number | [offset: number, length: number];
/** How the planes make a pixel: 'x' four grey ones, 'c' colour + grey, 'y' brightness and two colour differences (sharp signs) + coverage. */
type Weave = 'x' | 'c' | 'y';
interface Pack { size: number; sets: Record<string, { w: Weave; p: Plane[] }[]>; bytes: Uint8Array; base: number }

export interface Surface { tex: THREE.DataArrayTexture; alb: THREE.DataArrayTexture; nrm: THREE.DataArrayTexture; /** Graphics memory in MB. */ readonly mb: number; dispose(): void }
export interface SurfaceOpts { /** Pixels per layer of alb and nrm: 512, 384 or 256. tex keeps 512 (at 256: 384), so signs stay sharp. Default: 512 on computers, on phones what `dots` says. Quality 'low' should ask for 256. */ size?: 512 | 384 | 256; onProgress?: (p: number) => void }

/** Longest single step on the main thread in ms, for the tests. */
export const loadStats = { longest: 0, total: 0 };
/** Pixels per layer of tex, alb and nrm. tight = the chip can pack them: then a phone gets the same as in v0.3 in a quarter of the memory. light: see core/tier.ts. */
export function dots(phone: boolean, light: 0 | 1 | 2, tight: boolean, most = 512): [number, number, number] {
  const want: [number, number, number] = !phone ? [512, 512, 512] : tight || HALF ? ([[512, 384, 384], [384, 256, 256], [256, 256, 128]] as [number, number, number][])[light] : ([[384, 256, 256], [256, 256, 128], [256, 128, 128]] as [number, number, number][])[light];
  const k = phone && HALF ? .5 : 1; return [Math.min(want[0], most <= 256 ? 384 : 512) * k, Math.min(want[1], most) * k, Math.min(want[2], most) * k];
}
/** How much each channel matters when a layer is packed. */ const WEIGHT: Record<string, [number, number, number, number]> = { tex: [1, .9, .9, .7], alb: [1, 1.2, .8, .7], nrm: [1, 1, .6, .6] };

/** All three arrays. */
export async function loadSurface(renderer: THREE.WebGLRenderer, opts: SurfaceOpts = {}): Promise<Surface> {
  const t0 = performance.now(), say = opts.onProgress ?? (() => {}), loom = new Loom(renderer, budget.phone), n = LAYER_COUNT, size = (): [number, number, number] => dots(budget.phone, budget.light, !!loom.tight, opts.size); let done = 0; const step = (): void => say(Math.min(1, .4 + .6 * (++done / (n * 3))));
  try { let tex: THREE.DataArrayTexture, alb: THREE.DataArrayTexture, nrm: THREE.DataArrayTexture;
    if (budget.phone) { // one file after the other, and each is gone before the next one comes
      { const f = open(await grab(maskUrl, (p) => say(p * .1))); tex = await loom.array(f, 'tex', () => size()[0], true, step); } const f = open(await grab(photoUrl, () => {})); alb = await loom.array(f, 'alb', () => size()[1], false, step); nrm = await loom.array(f, 'nrm', () => size()[2], false, step);
    } else {
      let a = 0, b = 0; const [mask, photo] = await Promise.all([grab(maskUrl, (p) => say((a = p) * .15 + b * .25)), grab(photoUrl, (p) => say(a * .15 + (b = p) * .25))]).then((f) => f.map(open));
      tex = await loom.array(mask, 'tex', () => size()[0], true, step); alb = await loom.array(photo, 'alb', () => size()[1], false, step); nrm = await loom.array(photo, 'nrm', () => size()[2], false, step);
    }
    loadStats.total = performance.now() - t0; const S = size(), all = S.reduce((q, s) => q + (loom.tight ? packed(s, s, Math.floor(Math.log2(s)) + 1, n) : s * s * 4 * n * 4 / 3), 0); return { tex, alb, nrm, mb: all / 1048576, dispose: letGo(tex, alb, nrm) };
  } finally { loom.dispose(); }
}
const letGo = (...t: THREE.Texture[]) => (): void => { for (const x of t) x.dispose(); };
/** The masks alone: small test pages, and everything written before v0.2. */
export async function loadTextureArray(renderer: THREE.WebGLRenderer, onProgress?: (p: number) => void): Promise<THREE.DataArrayTexture> {
  const pack = open(await grab(maskUrl, (p) => onProgress?.(p * .4))), loom = new Loom(renderer); let done = 0;
  try { return await loom.array(pack, 'tex', () => 512, true, () => onProgress?.(.4 + .6 * (++done / LAYER_COUNT))); } finally { loom.dispose(); }
}

// ------------------------------------------------------------------ weaving
const WEAVE: Record<Weave, number> = { x: 0, c: 1, y: 2 };
const VS = `#version 300 es
out vec2 v; void main(){ v=vec2(gl_VertexID&1,gl_VertexID>>1)*2.; gl_Position=vec4(v*2.-1.,0.,1.); }`;
const FS = `#version 300 es
precision highp float; precision highp int; uniform sampler2D t0,t1,t2,t3; uniform vec4 k; uniform int mode; uniform float lod; in vec2 v; out vec4 o;
void main(){ ivec2 p=ivec2(gl_FragCoord.xy);
  if(mode==3){ o=textureLod(t0,v,lod); return; }
  vec4 a=texelFetch(t0,p,0);
  if(mode==1){ o=vec4(k.x<0.?a.rgb:k.xxx,k.y<0.?texelFetch(t1,p,0).r:k.y); return; }
  o=vec4(k.x<0.?a.r:k.x,k.y<0.?texelFetch(t1,p,0).r:k.y,k.z<0.?texelFetch(t2,p,0).r:k.z,k.w<0.?texelFetch(t3,p,0).r:k.w);
  if(mode==2){ float cb=o.g-.5,cr=o.b-.5; o.rgb=clamp(vec3(o.r+1.4025*cr,o.r-.3443*cb-.7144*cr,o.r+1.773*cb),0.,1.); } }`;

/** Puts decoded pictures into layers of a texture array, on the graphics chip. */
class Loom {
  private gl: WebGL2RenderingContext; private prog: WebGLProgram; private fb: WebGLFramebuffer; private vao: WebGLVertexArrayObject; private src: WebGLTexture[] = []; private mid: WebGLTexture | null = null; private S = 0; private u: Record<string, WebGLUniformLocation | null> = {};
  /** Packs the layers, if this device can read such pictures. */ tight: Squeeze | null = null; /** The finished layer in all its sizes, before it is packed. */ private plain: WebGLTexture | null = null; private plainS = 0;
  constructor(private r: THREE.WebGLRenderer, tight = false) {
    const gl = (this.gl = r.getContext() as WebGL2RenderingContext), p = (this.prog = gl.createProgram()!);
    for (const [t, s] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, FS]] as const) { const sh = gl.createShader(t)!; gl.shaderSource(sh, s); gl.compileShader(sh); gl.attachShader(p, sh); gl.deleteShader(sh); }
    gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error('Textures: ' + gl.getProgramInfoLog(p));
    for (const n of ['t0', 't1', 't2', 't3', 'k', 'mode', 'lod']) this.u[n] = gl.getUniformLocation(p, n); this.fb = gl.createFramebuffer()!; this.vao = gl.createVertexArray()!; if (tight) { this.tight = Squeeze.make(gl); r.resetState(); }
  }
  private flat(S: number, mips: boolean): WebGLTexture {
    const gl = this.gl, t = gl.createTexture()!; gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, mips ? Math.floor(Math.log2(S)) + 1 : 1, gl.RGBA8, S, S); const f = mips ? gl.LINEAR_MIPMAP_LINEAR : gl.NEAREST;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, f); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, mips ? gl.LINEAR : f); return t;
  }
  /** Sets everything the drawing needs; end() hands the state back to three.js. Between the two nothing waits. */
  private begin(S: number): void {
    const gl = this.gl; for (const c of [gl.BLEND, gl.DEPTH_TEST, gl.CULL_FACE, gl.SCISSOR_TEST, gl.STENCIL_TEST, gl.SAMPLE_ALPHA_TO_COVERAGE, gl.POLYGON_OFFSET_FILL]) gl.disable(c); gl.colorMask(true, true, true, true);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4); gl.bindBuffer(gl.PIXEL_UNPACK_BUFFER, null);
    if (this.S !== S) { for (const t of this.src) gl.deleteTexture(t); gl.deleteTexture(this.mid); this.S = S; gl.activeTexture(gl.TEXTURE0); this.src = [0, 1, 2, 3].map(() => this.flat(S, false)); this.mid = this.flat(S, true); }
    gl.useProgram(this.prog); for (let i = 0; i < 4; i++) { gl.uniform1i(this.u['t' + i], i); gl.bindSampler(i, null); } gl.bindVertexArray(this.vao); gl.bindFramebuffer(gl.FRAMEBUFFER, this.fb);
  }
  private end(): void { const gl = this.gl; gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.bindVertexArray(null); this.r.resetState(); }

  /** Resolves when the graphics chip has finished everything it was given. */
  private async idle(): Promise<void> {
    const gl = this.gl, f = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); if (!f) return; gl.flush();
    for (let k = 0; k < 500; k++) { const r = gl.clientWaitSync(f, 0, 0); if (r !== gl.TIMEOUT_EXPIRED) break; await new Promise((go) => setTimeout(go, 2)); } gl.deleteSync(f);
  }
  async array(f: Pack, set: string, dots: () => number, cutouts: boolean, step: () => void): Promise<THREE.DataArrayTexture> {
    const gl = this.gl, L = f.sets[set], n = L.length, S = f.size, size = dots(), tex = gl.createTexture()!, levels = Math.floor(Math.log2(size)) + 1, tight = this.tight, one2D = !!tight; let next = 0, bad = false;
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D_ARRAY, tex); gl.texStorage3D(gl.TEXTURE_2D_ARRAY, levels, tight ? ASTC : gl.RGBA8, size, size, n);
    if (tight && this.plainS !== size) { gl.deleteTexture(this.plain); this.plain = this.flat(size, true); this.plainS = size; } this.r.resetState(); const plain = this.plain;
    /** Draw into this size of the finished layer. */ const into = (i: number, l: number): void => { if (one2D) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, plain, l); else gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, tex, l, i); };
    const put = (k: number, b: Pic | null): void => { gl.activeTexture(gl.TEXTURE0 + k); gl.bindTexture(gl.TEXTURE_2D, this.src[k]); if (b) { gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, b as TexImageSource); close(b); } };
    const one = async (i: number): Promise<void> => {
      const { p, w } = L[i], get = (q: Plane): Promise<Pic> | null => (typeof q === 'number' ? null : bitmap(f.bytes.subarray(f.base + q[0], f.base + q[0] + q[1]))); let pic: (Pic | null)[] = []; const cut = cutouts && w === 'y' && typeof p[3] !== 'number', give = (): void => { if (tight && plain) { tight.give(plain, size, size, levels, WEIGHT[set]); this.r.resetState(); } };
      if (budget.phone) for (let k = 0; k < p.length; k++) { const b = await get(p[k]); if (b) clocked(() => { this.begin(S); put(k, b); this.end(); }); } else pic = await Promise.all(p.map(get));
      clocked(() => {
        this.begin(S); for (let k = 0; k < p.length; k++) put(k, pic[k] ?? null);
        const k = [0, 1, 2, 3].map((j) => (typeof p[j] === 'number' ? (p[j] as number) : -1)); gl.uniform4f(this.u.k, k[0], k[1], k[2], k[3]); gl.uniform1i(this.u.mode, WEAVE[w]);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.mid, 0); gl.viewport(0, 0, S, S); gl.drawArrays(gl.TRIANGLES, 0, 3);
        // every size of this layer from the woven picture and its mipmaps. The edges wrap round, so tiles still meet; and there is no big step for the whole array at the end
        into(i, 0); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.mid); gl.generateMipmap(gl.TEXTURE_2D); gl.uniform1i(this.u.mode, 3);
        for (let l = levels - 1; l >= 0; l--) { const q = Math.max(1, size >> l); into(i, l); gl.uniform1f(this.u.lod, Math.log2(S / q)); gl.viewport(0, 0, q, q); gl.drawArrays(gl.TRIANGLES, 0, 3); }
        this.end(); if (!cut) give();
      });
      await this.idle(); // the page never waits for the chip: not in the next upload, and not in readPixels
      if (cut) {
        const px = new Uint8Array(size * size * 4); let small: Mip[] = [];
        clocked(() => { this.begin(S); into(i, 0); gl.readPixels(0, 0, size, size, gl.RGBA, gl.UNSIGNED_BYTE, px); this.end(); }); clocked(() => { small = cutoutMips(px, size, i); });
        clocked(() => { this.begin(S); gl.activeTexture(gl.TEXTURE0); if (one2D) { gl.bindTexture(gl.TEXTURE_2D, plain); for (const m of small) gl.texSubImage2D(gl.TEXTURE_2D, m.level, 0, 0, m.size, m.size, gl.RGBA, gl.UNSIGNED_BYTE, m.data); } else { gl.bindTexture(gl.TEXTURE_2D_ARRAY, tex); for (const m of small) gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, m.level, 0, 0, m.layer, m.size, m.size, 1, gl.RGBA, gl.UNSIGNED_BYTE, m.data); } this.end(); });
      }
      if (tight && plain) {
        if (cut) { clocked(give); await this.idle(); }
        clocked(() => { tight.take(plain, size, size, levels, tex, i); /* does this driver read them as they were meant? The first real picture tells */ if (i === 1) bad = !tight.right(plain, size, size, tex, i); this.r.resetState(); });
      }
      step();
    };
    await Promise.all((budget.phone ? [0] : [0, 1, 2]).map(async () => { while (next < n && !bad) await one(next++); })); // a few at a time: fast, and never more than a dozen decoded pictures in memory. On a phone one picture at a time
    if (bad) { gl.deleteTexture(tex); this.tight?.dispose(); this.tight = null; this.r.resetState(); return this.array(f, set, dots, cutouts, step); }
    clocked(() => {
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D_ARRAY, tex); const ext = gl.getExtension('EXT_texture_filter_anisotropic'); if (ext) gl.texParameterf(gl.TEXTURE_2D_ARRAY, ext.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(typeof navigator !== 'undefined' && navigator.maxTouchPoints > 2 ? (set === 'nrm' ? 2 : 4) : 8, this.r.capabilities.getMaxAnisotropy())); /* half a racing picture is road seen flat, the dearest case there is; on a phone nobody sees more than four */
      for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.REPEAT], [gl.TEXTURE_WRAP_T, gl.REPEAT], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR]]) gl.texParameteri(gl.TEXTURE_2D_ARRAY, k, v);
      this.r.resetState();
    });
    return this.wrap(tex, set, size, n);
  }
  /** three.js gets a texture that is already on the chip: it only binds it. No copy stays in the memory of the page; if the graphics context is ever lost, main.ts starts the page again. A function of its own, so that the one that throws the texture away does not hold on to the file it came from. */
  private wrap(tex: WebGLTexture, set: string, size: number, n: number): THREE.DataArrayTexture {
    const gl = this.gl, r = this.r, t = new THREE.DataArrayTexture(null, size, size, n), q = r.properties.get(t) as Record<string, unknown>; q.__webglTexture = tex; q.__webglInit = true;
    t.name = set; t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.colorSpace = THREE.NoColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = false;
    t.dispose = () => { if (q.__webglTexture) { gl.deleteTexture(tex); r.properties.remove(t); } }; return t;
  }
  dispose(): void { const gl = this.gl; for (const t of this.src) gl.deleteTexture(t); gl.deleteTexture(this.mid); gl.deleteTexture(this.plain); this.tight?.dispose(); gl.deleteProgram(this.prog); gl.deleteFramebuffer(this.fb); gl.deleteVertexArray(this.vao); this.r.resetState(); }
}
function clocked(f: () => void): void { const t = performance.now(); f(); loadStats.longest = Math.max(loadStats.longest, performance.now() - t); }

// ------------------------------------------------------------------ reading
function open(bytes: Uint8Array): Pack {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength); if (dv.getUint32(0) !== 0x574c5432) throw new Error('This is not a texture file of this game');
  const n = dv.getUint32(4, true), h = JSON.parse(new TextDecoder().decode(bytes.subarray(8, 8 + n))) as { size: number; names: string[]; sets: Pack['sets'] };
  if (h.names.join() !== LAYER_NAMES.join()) throw new Error('The texture files and layers.ts do not match: run tools/textures/build.py'); return { size: h.size, sets: h.sets, bytes, base: 8 + n };
}
/** A piece at a time into one array of the right size. */
const grab = whole;
type Pic = ImageBitmap | HTMLImageElement;
async function bitmap(bytes: Uint8Array): Promise<Pic> {
  const blob = new Blob([bytes as BlobPart], { type: 'image/webp' });
  if (typeof createImageBitmap === 'function') { try { return await createImageBitmap(blob, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }); } catch { /* a browser that does not know the options */ } try { return await createImageBitmap(blob); } catch { /* use an image element */ } }
  const url = URL.createObjectURL(blob), im = new Image(); im.src = url; try { await im.decode(); } finally { URL.revokeObjectURL(url); } return im;
}
const close = (b: Pic): void => { if ('close' in b) b.close(); };

// ------------------------------------------------------------------ mipmaps for cutouts
interface Mip { layer: number; level: number; size: number; data: Uint8Array }
/**
 * Plain mipmaps average thin wires, leaves and neon tubes below the cutout threshold, so they vanish a few metres away. Here every smaller
 * picture is averaged with coverage as the weight (clean edges), then its coverage is scaled per atlas rect until as many pixels pass as in the original.
 */
function cutoutMips(src: Uint8Array, S: number, layer: number): Mip[] {
  const out: Mip[] = [], def = LAYERS[LAYER_NAMES[layer]] as LayerDef, rects = Object.values(def.rects ?? { all: { u0: 0, v0: 0, u1: 1, v1: 1 } }), cut = CUT * 255, bin = new Uint32Array(256);
  const count = (d: Uint8Array, n: number, r: { u0: number; v0: number; u1: number; v1: number }): number => {
    bin.fill(0); const x0 = Math.floor(r.u0 * n), x1 = Math.max(x0 + 1, Math.ceil(r.u1 * n)), y0 = Math.floor(r.v0 * n), y1 = Math.max(y0 + 1, Math.ceil(r.v1 * n));
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) bin[d[(y * n + x) * 4 + 3]]++; return (x1 - x0) * (y1 - y0);
  };
  const share = rects.map((r) => { const t = count(src, S, r); let c = 0; for (let v = Math.ceil(cut); v < 256; v++) c += bin[v]; return c / t; });
  let prev = src, n = S;
  for (let level = 1; n > 1; level++) {
    const m = n >> 1, raw = new Uint8Array(m * m * 4);
    for (let y = 0; y < m; y++) for (let x = 0; x < m; x++) {
      const a = (y * 2 * n + x * 2) * 4, b = a + 4, c = a + n * 4, d = c + 4, o = (y * m + x) * 4, wa = prev[a + 3] + 1, wb = prev[b + 3] + 1, wc = prev[c + 3] + 1, wd = prev[d + 3] + 1, w = wa + wb + wc + wd;
      for (let k = 0; k < 3; k++) raw[o + k] = (prev[a + k] * wa + prev[b + k] * wb + prev[c + k] * wc + prev[d + k] * wd) / w + 0.5; raw[o + 3] = (w - 4) / 4 + 0.5;
    }
    const fin = raw.slice();
    rects.forEach((r, i) => {
      const t = count(raw, m, r); let need = share[i] * t, v = 255; for (; v > 1 && need > 0; v--) need -= bin[v]; const k = Math.min(6, Math.max(1, cut / Math.max(1, v))); if (k === 1) return;
      const x0 = Math.floor(r.u0 * m), x1 = Math.max(x0 + 1, Math.ceil(r.u1 * m)), y0 = Math.floor(r.v0 * m), y1 = Math.max(y0 + 1, Math.ceil(r.v1 * m));
      for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const o = (y * m + x) * 4 + 3; fin[o] = Math.min(255, raw[o] * k); }
    });
    out.push({ layer, level, size: m, data: fin }); prev = raw; n = m;
  }
  return out;
}
