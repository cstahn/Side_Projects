/**
 * Smoke pictures, made once at start-up (nothing to download).
 * 2 x 2 cells: 0 and 1 are fat rolling puffs, 2 and 3 are wispy. RG = surface direction, A = thickness.
 * B = fine detail that repeats without a seam over the whole picture: flames, beams, rings and scorch marks scroll through it.
 */
import * as THREE from 'three';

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
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.magFilter = THREE.LinearFilter; tex.generateMipmaps = true; tex.needsUpdate = true; return tex;
}
