/**
 * Four grey pictures become one coloured one on the graphics chip, with all its smaller sizes, and on a phone that one is packed (squeeze.ts). For the sky and the smoke; the surfaces of the game have a loader of
 * their own (textures.ts). Only one picture is unpacked at any time, and it goes to the chip straight away: no canvas, no copy of the dots in the page. In v0.3 the sky alone kept 30 MB busy that way.
 */
import * as THREE from 'three';
import { ASTC, Squeeze } from './squeeze';

export type Pic = ImageBitmap | HTMLImageElement;
export const close = (b: Pic): void => { if ('close' in b) b.close(); };
/** A WebP as the browser unpacks it, nothing changed in its numbers. */
export async function picture(bytes: Uint8Array): Promise<Pic> {
  const blob = new Blob([bytes as BlobPart], { type: 'image/webp' }); if (typeof createImageBitmap === 'function') { try { return await createImageBitmap(blob, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }); } catch { /* a browser that does not know the options */ } try { return await createImageBitmap(blob); } catch { /* use an image element */ } }
  const url = URL.createObjectURL(blob), im = new Image(); im.src = url; try { await im.decode(); } finally { URL.revokeObjectURL(url); } return im;
}
/** Resolves when the graphics chip has finished everything it was given. */
export async function idle(gl: WebGL2RenderingContext): Promise<void> {
  const f = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); if (!f) return; gl.flush(); for (let k = 0; k < 500; k++) { if (gl.clientWaitSync(f, 0, 0) !== gl.TIMEOUT_EXPIRED) break; await new Promise((go) => setTimeout(go, 2)); } gl.deleteSync(f);
}
const VS = `#version 300 es
out vec2 v; void main(){ v=vec2(gl_VertexID&1,gl_VertexID>>1)*2.; gl_Position=vec4(v*2.-1.,0.,1.); }`;
const FS = `#version 300 es
precision highp float; uniform sampler2D t0,t1,t2,t3; in vec2 v; out vec4 o; void main(){ o=vec4(texture(t0,v).r,texture(t1,v).r,texture(t2,v).r,texture(t3,v).r); }`;

/** One per loading job; dispose() afterwards. */
export class Weaver {
  private gl: WebGL2RenderingContext; private prog: WebGLProgram; private fb: WebGLFramebuffer; private vao: WebGLVertexArrayObject; /** Packs what is woven; null when this device cannot read it. */ tight: Squeeze | null;
  constructor(private r: THREE.WebGLRenderer) {
    const gl = (this.gl = r.getContext() as WebGL2RenderingContext), p = (this.prog = gl.createProgram()!); for (const [t, s] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, FS]] as const) { const q = gl.createShader(t)!; gl.shaderSource(q, s); gl.compileShader(q); gl.attachShader(p, q); gl.deleteShader(q); }
    gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('weave: ' + gl.getProgramInfoLog(p)); this.fb = gl.createFramebuffer()!; this.vao = gl.createVertexArray()!; this.tight = Squeeze.make(gl); r.resetState();
  }
  private filter(k: number, min: number, u: number, v: number): void { const gl = this.gl; for (const [n, x] of [[gl.TEXTURE_MIN_FILTER, min], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, u], [gl.TEXTURE_WRAP_T, v]]) gl.texParameteri(k, n, x); }
  /** Four grey pictures the next ones are put into, always the same ones. */ private table: WebGLTexture[] = []; private tableOf = '';
  private desk(w: number, h: number): WebGLTexture[] {
    const gl = this.gl, of = w + 'x' + h; if (this.tableOf === of) return this.table; for (const t of this.table) gl.deleteTexture(t); this.tableOf = of; gl.activeTexture(gl.TEXTURE0);
    this.table = [0, 1, 2, 3].map(() => { const t = gl.createTexture()!; gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.R8, w, h); this.filter(gl.TEXTURE_2D, gl.LINEAR, gl.CLAMP_TO_EDGE, gl.CLAMP_TO_EDGE); return t; }); return this.table;
  }
  /** A plain picture of w x h dots with `levels` sizes. planes = up to four grey WebPs, for red, green, blue and alpha; with one or two the picture has only as many channels. */
  async plain(planes: Uint8Array[], w: number, h: number, levels: number): Promise<WebGLTexture> {
    const gl = this.gl, n = planes.length; let src: WebGLTexture[] = [];
    for (let k = 0; k < n; k++) { const pic = await picture(planes[k]); src = this.desk(pic.width, pic.height); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, src[k]); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RED, gl.UNSIGNED_BYTE, pic as TexImageSource); close(pic); this.r.resetState(); }
    const out = gl.createTexture()!; for (const c of [gl.BLEND, gl.DEPTH_TEST, gl.CULL_FACE, gl.SCISSOR_TEST, gl.STENCIL_TEST, gl.SAMPLE_ALPHA_TO_COVERAGE]) gl.disable(c); gl.colorMask(true, true, true, true); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, out); gl.texStorage2D(gl.TEXTURE_2D, levels, n === 1 ? gl.R8 : n === 2 ? gl.RG8 : gl.RGBA8, w, h);
    gl.bindVertexArray(this.vao); gl.bindFramebuffer(gl.FRAMEBUFFER, this.fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, out, 0); gl.useProgram(this.prog); for (let k = 0; k < 4; k++) { gl.activeTexture(gl.TEXTURE0 + k); gl.bindSampler(k, null); gl.bindTexture(gl.TEXTURE_2D, src[k] ?? src[0]); gl.uniform1i(gl.getUniformLocation(this.prog, 't' + k), k); }
    gl.viewport(0, 0, w, h); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.bindVertexArray(null); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, out); this.filter(gl.TEXTURE_2D, levels > 1 ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR, gl.CLAMP_TO_EDGE, gl.CLAMP_TO_EDGE); if (levels > 1) gl.generateMipmap(gl.TEXTURE_2D); this.r.resetState(); return out;
  }
  /** Packs a plain picture into `dst` (or one layer of it). False = this driver reads it wrong. The plain one is thrown away unless `keep`. */
  async pack(src: WebGLTexture, w: number, h: number, levels: number, dst: WebGLTexture, layer: number, weight: [number, number, number, number], look: boolean): Promise<boolean> {
    const q = this.tight!; q.give(src, w, h, levels, weight); this.r.resetState(); await idle(this.gl); q.take(src, w, h, levels, dst, layer); const ok = !look || q.right(src, w, h, dst, layer); this.r.resetState(); return ok;
  }
  /** Room for a packed picture, or for n of them behind each other. */
  room(w: number, h: number, levels: number, n: number, u: number, v: number): WebGLTexture { const gl = this.gl, t = gl.createTexture()!, k = n ? gl.TEXTURE_2D_ARRAY : gl.TEXTURE_2D; gl.activeTexture(gl.TEXTURE0); gl.bindTexture(k, t); if (n) gl.texStorage3D(k, levels, ASTC, w, h, n); else gl.texStorage2D(k, levels, ASTC, w, h); this.filter(k, levels > 1 ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR, u, v); this.r.resetState(); return t; }
  /** A whole picture. With `weight` it is packed if that is possible, else plain in half the size; with null it stays plain. `t` is what three.js knows it by. */
  async sheet(planes: Uint8Array[], w: number, h: number, weight: [number, number, number, number] | null, t: THREE.Texture): Promise<THREE.Texture> {
    const gl = this.gl, tight = !!this.tight && !!weight; if (!tight && weight) { w = Math.round(w / 8) * 4; h = Math.round(h / 8) * 4; } const levels = Math.floor(Math.log2(Math.max(w, h))) + 1; let tex = await this.plain(planes, w, h, levels);
    if (tight) { const room = this.room(w, h, levels, 0, gl.REPEAT, gl.CLAMP_TO_EDGE), ok = await this.pack(tex, w, h, levels, room, -1, weight!, true); gl.deleteTexture(tex); tex = room; if (!ok) { gl.deleteTexture(room); this.tight!.dispose(); this.tight = null; this.r.resetState(); return this.sheet(planes, w, h, weight, t); } }
    else { gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT); this.r.resetState(); }
    return adopt(this.r, tex, t);
  }
  dispose(): void { const gl = this.gl; this.tight?.dispose(); for (const t of this.table) gl.deleteTexture(t); gl.deleteProgram(this.prog); gl.deleteFramebuffer(this.fb); gl.deleteVertexArray(this.vao); this.r.resetState(); }
}
/** three.js gets a texture that is already on the chip: it only binds it. No copy stays in the memory of the page. */
export function adopt<T extends THREE.Texture>(r: THREE.WebGLRenderer, tex: WebGLTexture, t: T): T { const q = r.properties.get(t) as Record<string, unknown>; q.__webglTexture = tex; q.__webglInit = true; t.generateMipmaps = false; return t; }
/** A picture that was painted on a canvas and never changes: once it is on the chip the canvas gives its memory back (Safari keeps it for as long as anybody knows the canvas). */
export function freed(t: THREE.CanvasTexture): THREE.CanvasTexture { t.onUpdate = () => { t.onUpdate = null; const c = t.image as HTMLCanvasElement, [width, height] = [c.width, c.height]; c.width = c.height = 0; (t as THREE.Texture).image = { width, height }; }; return t; }
