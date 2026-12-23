/**
 * Loads the 32-layer texture array (see layers.ts) from one compact file made by tools/textures/build.py.
 *
 * The file holds four greyscale WebP planes per layer. They are decoded with a 2D canvas (always opaque, so alpha cannot be damaged by
 * premultiplying) and woven together here. Works from a normal server, from Capacitor and from the single-file build (data: address).
 */
import * as THREE from 'three';
import packUrl from '../../public/assets/tex/layers.bin?url';
import { LAYERS, LAYER_COUNT, LAYER_NAMES, type LayerDef } from './layers';

/** Pixels below this coverage are thrown away by the shader (midnight.ts). Mipmaps keep the same share of pixels above it. */
const CUT = 0.42;
type Plane = number | [offset: number, length: number];
interface Head { size: number; layers: { n: string; /** 1 = picture stored as Y Cb Cr A */ c: 0 | 1; p: Plane[] }[] }
interface Mip { layer: number; level: number; size: number; data: Uint8Array }

export async function loadTextureArray(renderer: THREE.WebGLRenderer, onProgress?: (p: number) => void): Promise<THREE.DataArrayTexture> {
  const buf = await grab(packUrl, (p) => onProgress?.(p * 0.5)), dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  if (dv.getUint32(0) !== 0x574c5431) throw new Error('layers.bin is not a texture file of this game');
  const n = dv.getUint32(4, true), head = JSON.parse(new TextDecoder().decode(buf.subarray(8, 8 + n))) as Head, base = 8 + n, S = head.size, len = S * S;
  if (head.layers.length !== LAYER_COUNT || head.layers.some((l, i) => l.n !== LAYER_NAMES[i])) throw new Error('layers.bin and layers.ts do not match: run tools/textures/build.py');
  const out = new Uint8Array(len * 4 * LAYER_COUNT), read = reader(S), mips: Mip[] = []; let done = 0, next = 0;

  const one = async (i: number): Promise<void> => {
    const L = head.layers[i], at = i * len * 4, pic = await Promise.all(L.p.map((p) => (typeof p === 'number' ? null : bitmap(buf.subarray(base + p[0], base + p[0] + p[1])))));
    for (let k = 0; k < 4; k++) {
      const b = pic[k], v = L.p[k];
      if (b) { const s = read(b); for (let j = 0, o = at + k; j < len; j++, o += 4) out[o] = s[j * 4]; close(b); }
      else { const c = Math.round((v as number) * 255); for (let j = 0, o = at + k; j < len; j++, o += 4) out[o] = c; }
    }
    if (L.c) { const px = out.subarray(at, at + len * 4); unYcc(px); if (typeof L.p[3] !== 'number') cutoutMips(px, S, i, mips); }
    onProgress?.(0.5 + 0.48 * (++done / LAYER_COUNT));
  };
  // a few at a time: fast, and never more than a dozen decoded planes in memory
  await Promise.all([0, 1, 2].map(async () => { while (next < LAYER_COUNT) await one(next++); }));

  const t = new THREE.DataArrayTexture(out, S, S, LAYER_COUNT);
  t.name = 'layers'; t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.colorSpace = THREE.NoColorSpace; // the shader turns picture colours into linear itself
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true;
  t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  // Runs after the upload, while the texture is still bound. Then our own copy (34 MB) is dropped: if the graphics context is ever lost, main.ts starts the page again.
  t.onUpdate = () => { const gl = renderer.getContext() as WebGL2RenderingContext; for (const m of mips) gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, m.level, 0, 0, m.layer, m.size, m.size, 1, gl.RGBA, gl.UNSIGNED_BYTE, m.data); mips.length = 0; (t.image as { data: unknown }).data = null; t.onUpdate = null as never; };
  t.needsUpdate = true; renderer.initTexture(t); onProgress?.(1);
  return t;
}

// ------------------------------------------------------------------ reading
async function grab(url: string, progress: (p: number) => void): Promise<Uint8Array> {
  if (url.startsWith('data:')) { // inlined build: decode here, so a strict content policy on fetch() cannot stop us
    const s = atob(url.slice(url.indexOf(',') + 1)), b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i); progress(1); return b;
  }
  const r = await fetch(url); if (!r.ok && r.status !== 0) throw new Error(`Textures: ${r.status} ${url}`);
  const total = Number(r.headers.get('content-length')) || 0; if (!r.body || !total) { const b = new Uint8Array(await r.arrayBuffer()); progress(1); return b; }
  const rd = r.body.getReader(), parts: Uint8Array[] = []; let got = 0;
  for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); got += value.length; progress(Math.min(1, got / total)); }
  const b = new Uint8Array(got); let o = 0; for (const p of parts) { b.set(p, o); o += p.length; } return b;
}
type Pic = ImageBitmap | HTMLImageElement;
async function bitmap(bytes: Uint8Array): Promise<Pic> {
  const blob = new Blob([bytes as BlobPart], { type: 'image/webp' });
  if (typeof createImageBitmap === 'function') try { return await createImageBitmap(blob); } catch { /* older Safari: use an image element */ }
  const url = URL.createObjectURL(blob), im = new Image(); im.src = url; try { await im.decode(); } finally { URL.revokeObjectURL(url); } return im;
}
const close = (b: Pic): void => { if ('close' in b) b.close(); };
function reader(S: number): (b: Pic) => Uint8ClampedArray {
  const c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d', { willReadFrequently: true, alpha: false }) as CanvasRenderingContext2D;
  return (b) => { x.drawImage(b, 0, 0); return x.getImageData(0, 0, S, S).data; };
}
function unYcc(p: Uint8Array): void {
  const c = (v: number) => (v < 0 ? 0 : v > 255 ? 255 : v + 0.5);
  for (let i = 0; i < p.length; i += 4) { const y = p[i], cb = p[i + 1] - 127.5, cr = p[i + 2] - 127.5; p[i] = c(y + 1.4025 * cr); p[i + 1] = c(y - 0.3443 * cb - 0.7144 * cr); p[i + 2] = c(y + 1.773 * cb); }
}

// ------------------------------------------------------------------ mipmaps for cutouts
/**
 * Plain mipmaps average thin wires, leaves and neon tubes below the cutout threshold, so they vanish a few metres away. Here every smaller
 * picture is averaged with coverage as the weight (clean edges), then its coverage is scaled per atlas rect until as many pixels pass as in the original.
 */
function cutoutMips(src: Uint8Array, S: number, layer: number, out: Mip[]): void {
  const def = LAYERS[LAYER_NAMES[layer]] as LayerDef, rects = Object.values(def.rects ?? { all: { u0: 0, v0: 0, u1: 1, v1: 1 } }), cut = CUT * 255, bin = new Uint32Array(256);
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
}
