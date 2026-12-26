/**
 * TURF: grass, dry weeds and low scrub that really stand on the land, only round the camera. One draw call.
 *
 * The land round the camera is cut into squares of 16 m. Every square that comes near gets a place in one fixed vertex buffer (nothing grows, nothing is thrown away), and an index list says which
 * squares lie ahead. A plant is one card seen from both sides (4 triangles). Far ones sink into the ground one after the other (vertex shader, U.uTurf), so nothing pops.
 * Thick along the verges where the mower does not reach, thinner over the meadows, a few tussocks on sand and earth, single weeds in the cracks of downtown's back lots. Never on roads, tracks, anything a district has laid over the land (groundY),
 * steep rock or wet sand. Always the same plants in the same place.
 */
import * as THREE from 'three';
import type { Game } from '../core/contracts';
import type { V3 } from '../core/types';
import { Kind } from '../render/kinds';
import { LAYERS, layerRect } from '../render/layers';
import { U } from '../render/midnight';
import { CELL, T0, type Terrain } from './terrain';

const SQ = 16, K = SQ / CELL, /** Plants in one square at most. */ MANY = 104;
/** Reach in metres and share of the plants, by quality level. */
const LEVEL: Record<string, readonly [number, number]> = { low: [30, 0.4], medium: [42, 0.65], high: [56, 0.85], ultra: [92, 1] };
interface Look { layer: number; r: readonly [number, number, number, number]; /** Width and height in metres. */ w: readonly [number, number]; h: readonly [number, number] }
const pic = (layer: 'foliage' | 'leafAtlas', name: string): Pick<Look, 'layer' | 'r'> => { const r = layerRect(layer as 'foliage', name as 'bush'); return { layer: LAYERS[layer].index, r: [r.u0, r.v0, r.u1, r.v1] }; };
const TUFT: Look = { ...pic('foliage', 'grass_tuft'), w: [0.6, 1.3], h: [0.26, 0.62] }, LOW: Look = { ...pic('foliage', 'grass_tuft'), w: [0.9, 1.7], h: [0.16, 0.36] }, SCRUB: Look = { ...pic('foliage', 'scrub'), w: [0.9, 1.9], h: [0.55, 1.15] }, TWIG: Look = { ...pic('leafAtlas', 'twig_dry'), w: [0.8, 1.6], h: [0.5, 1] }, AGAVE: Look = { ...pic('foliage', 'agave'), w: [0.9, 1.5], h: [0.6, 1] };
/** Colours are doubled in the shader. [red, green, blue] 0..255 sRGB: straw, dry green, green, sage. */
const STRAW = [236, 206, 222], DRY = [220, 208, 200], GREEN = [204, 212, 182], SAGE = [224, 214, 218];
/** Whole meadows green, others dry: the same waves as in the land's shader (n3 in LAND, midnight.ts). */
const meadow = (x: number, z: number): number => 0.5 + 0.5 * Math.sin(x * 0.0117 + 1.9 * Math.sin(z * 0.0093 + 0.4)) * Math.cos(z * 0.0131 + 1.1 * Math.sin(x * 0.0079));

export class Turf {
  readonly mesh: THREE.Mesh; private pos: Float32Array; private nrm: Int8Array; private col: Uint8Array; private uv: Float32Array; private col2: Uint8Array; private index: Uint16Array;
  private slot = new Map<number, number>(); private key: Int32Array; private count: Uint8Array; private used: Int32Array; private tick = 0; private at = { x: 1e9, z: 0, fx: 0, fz: 0 }; private todo = true; private slots = 0; private quality = '';
  constructor(private g: Pick<Game, 'gfx'>, private T: Terrain, private groundY: (x: number, z: number) => number) {
    this.slots = 150; /* 150 x 104 x 4 corners fit into 16 bits */ const n = this.slots * MANY * 4; this.pos = new Float32Array(n * 3); this.nrm = new Int8Array(n * 4); this.col = new Uint8Array(n * 4); this.uv = new Float32Array(n * 2); this.col2 = new Uint8Array(n * 4); this.index = new Uint16Array(this.slots * MANY * 12); this.key = new Int32Array(this.slots).fill(-1); this.count = new Uint8Array(this.slots); this.used = new Int32Array(this.slots);
    const G = new THREE.BufferGeometry(), mat = new Uint8Array(n * 4); for (let i = 0; i < n; i++) { mat[i * 4] = Kind.CUTOUT; mat[i * 4 + 1] = 40; mat[i * 4 + 2] = i % 4 > 1 ? 26 : 6; } // the foot stands still, the tips sway
    const put = (name: string, a: THREE.TypedArray, w: number, norm: boolean): void => { G.setAttribute(name, new THREE.BufferAttribute(a, w, norm).setUsage(name === 'aMat' ? THREE.StaticDrawUsage : THREE.DynamicDrawUsage)); };
    put('position', this.pos, 3, false); put('normal', this.nrm, 4, true); put('aCol', this.col, 4, true); put('aMat', mat, 4, false); put('uv', this.uv, 2, false); put('aCol2', this.col2, 4, false); G.setIndex(new THREE.BufferAttribute(this.index, 1).setUsage(THREE.DynamicDrawUsage)); G.setDrawRange(0, 0);
    this.mesh = new THREE.Mesh(G, g.gfx.material('terrain')); this.mesh.name = 'turf'; this.mesh.frustumCulled = false; this.mesh.matrixAutoUpdate = false;
  }
  /** Once per frame. Makes at most two squares, writes a new index list when the camera has moved 3 m or turned 6 degrees. */
  update(cam: V3, fx: number, fz: number, high: number): void {
    const G = this.g.gfx as { level?: string; quality?: string }, q = G.level ?? G.quality ?? 'high', [reach] = LEVEL[q] ?? LEVEL.high; if (q !== this.quality) { this.quality = q; this.slot.clear(); this.key.fill(-1); this.todo = true; U.uTurf.value = reach; }
    if (high > 70) { this.mesh.visible = false; return; } const a = this.at; if (!this.todo && Math.hypot(cam.x - a.x, cam.z - a.z) < 3 && fx * a.fx + fz * a.fz > 0.9945) return;
    const l = Math.hypot(fx, fz) || 1; fx /= l; fz /= l; a.x = cam.x; a.z = cam.z; a.fx = fx; a.fz = fz; this.tick++; let make = this.todo && this.slot.size < 4 ? 99 : 2, n = 0, late = false; const I = this.index, cx = Math.floor(cam.x / SQ), cz = Math.floor(cam.z / SQ), R = Math.ceil(reach / SQ);
    for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) {
      const x = (cx + i + 0.5) * SQ - cam.x, z = (cz + j + 0.5) * SQ - cam.z, d = Math.hypot(x, z); if (d > reach + 11) continue; const ahead = x * fx + z * fz, side = Math.abs(x * fz - z * fx); if (ahead < -11 || side > Math.max(0, ahead) * 1.35 + 16) continue;
      const k = (cx + i + 512) * 1024 + cz + j + 512; let s = this.slot.get(k); if (s === undefined) { if (make <= 0) { late = true; continue; } make--; s = this.square(k, (cx + i) * SQ, (cz + j) * SQ); }
      this.used[s] = this.tick; for (let c = 0, v = s * MANY * 4; c < this.count[s]; c++, v += 4) { I[n++] = v; I[n++] = v + 1; I[n++] = v + 2; I[n++] = v; I[n++] = v + 2; I[n++] = v + 3; I[n++] = v + 2; I[n++] = v + 1; I[n++] = v; I[n++] = v + 3; I[n++] = v + 2; I[n++] = v; }
    }
    this.todo = late; const ix = this.mesh.geometry.index!; this.mesh.geometry.setDrawRange(0, n); this.mesh.visible = n > 0; if (n) { ix.clearUpdateRanges(); ix.addUpdateRange(0, n); ix.needsUpdate = true; }
  }
  /** Plants one square: into a free place of the buffer, or over the one that was not needed for longest. */
  private square(k: number, x0: number, z0: number): number {
    let s = this.key.indexOf(-1); if (s < 0) { s = 0; for (let i = 1; i < this.slots; i++) if (this.used[i] < this.used[s]) s = i; this.slot.delete(this.key[s]); } this.key[s] = k; this.slot.set(k, s);
    const { T } = this, side = T.side, M = side - 1, share = (LEVEL[this.quality] ?? LEVEL.high)[1]; let h = (k * 2654435761) >>> 0, n = 0; const rnd = (): number => { h = (Math.imul(h, 1664525) + 1013904223) >>> 0; return h / 4294967296; }; rnd(); rnd();
    const i0 = Math.round((x0 - T0) / CELL), j0 = Math.round((z0 - T0) / CELL), first = s * MANY * 4;
    for (let j = j0; j < j0 + K; j++) for (let i = i0; i < i0 + K; i++) {
      if (i < 0 || j < 0 || i >= M || j >= M) continue; const c = j * M + i; if (T.gone[c]) continue; const kind = T.kind[c], v = j * side + i, gap = Math.min(T.roadGap[v], T.roadGap[v + 1], T.roadGap[v + side], T.roadGap[v + side + 1]), y0 = T.H[v], steep = Math.max(Math.abs(y0 - T.H[v + side + 1]), Math.abs(T.H[v + 1] - T.H[v + side])) / 5.66;
      const lot = kind === 5 && T.paintOf[c] > 0; if (((kind < 1 || kind > 3) && !lot) || steep > 0.85 || y0 < -0.6) continue; const x = x0 + (i - i0) * CELL, z = z0 + (j - j0) * CELL, sand = kind === 1, shore = sand && y0 < 5 && z > 430, trodden = T.paintOf[c] > 0, green = 1 - meadow(x, z);
      let want = lot ? (gap < 9 ? 0 : green > 0.45 ? 0.5 : 0.22) : kind === 3 ? (gap < 10 ? 7.2 : 4.2) : shore ? (y0 > 1.1 ? 0.35 : 0) : gap < 10 ? 2.2 : 1.1; if (trodden && !lot) want *= 0.12; /* on an old lot weeds come up through the cracks */ want *= share * (0.45 + 1.1 * rnd());
      for (let q = Math.floor(want + rnd()); q > 0 && n < MANY; q--) {
        const px = x + rnd() * CELL, pz = z + rnd() * CELL, py = T.groundY(px, pz); const u = (px - x) / CELL, e = (pz - z) / CELL, corner = T.roadGap[(e > 0.5 ? v + side : v) + (u > 0.5 ? 1 : 0)], clear = corner === 254 ? 0 : gap > 30 ? 99 : (T.roadGap[v] * (1 - u) + T.roadGap[v + 1] * u) * (1 - e) + (T.roadGap[v + side] * (1 - u) + T.roadGap[v + side + 1] * u) * e; if (clear < 2.4 || (clear < 4 && rnd() < 0.5)) continue; /* nothing hangs over the asphalt, nothing grows out of a square (254, meadows.ts) */ const top = this.groundY(px, pz); if (top > py + 0.05 || top < py - 0.3) continue;
        const r = rnd(), bush = kind === 3 ? 0.10 : sand ? 0.42 : 0.34, L = r < bush * 0.55 && gap > 4 ? SCRUB : r < bush && gap > 3 ? TWIG : !shore && gap > 7 && r > 0.992 ? AGAVE : r > 0.5 ? LOW : TUFT, size = rnd(), w = L.w[0] + (L.w[1] - L.w[0]) * size, hh = (L.h[0] + (L.h[1] - L.h[0]) * (size * 0.6 + rnd() * 0.4)) * (gap < 5 ? 0.8 : 1), a = rnd() * Math.PI, dx = (Math.cos(a) * w) / 2, dz = (Math.sin(a) * w) / 2, lx = (rnd() - 0.5) * 0.3 * hh, lz = (rnd() - 0.5) * 0.3 * hh;
        const dry = L === SCRUB || L === TWIG || L === AGAVE ? SAGE : rnd() < (green - 0.4) * 1.5 ? GREEN : rnd() < green ? DRY : STRAW, tone = 0.82 + 0.18 * rnd(), flip = rnd() < 0.5; const y1 = T.groundY(px - dx, pz - dz) - 0.05, y2 = T.groundY(px + dx, pz + dz) - 0.05, o = first + n * 4, luck = Math.floor(rnd() * 255), nx = (rnd() - 0.5) * 50, nz = (rnd() - 0.5) * 50;
        const put = (e: number, X: number, Y: number, Z: number, tip: boolean, u: number, vv: number): void => {
          const p = o + e; this.pos[p * 3] = X; this.pos[p * 3 + 1] = Y; this.pos[p * 3 + 2] = Z; this.nrm[p * 4] = nx; this.nrm[p * 4 + 1] = 116; this.nrm[p * 4 + 2] = nz; for (let m = 0; m < 3; m++) this.col[p * 4 + m] = dry[m] * tone; this.col[p * 4 + 3] = tip ? 255 : 150; this.uv[p * 2] = u; this.uv[p * 2 + 1] = vv;
          /* red = how far away this one still stands, green = how high the corner is (cm / 1.2) */ this.col2[p * 4] = luck; this.col2[p * 4 + 1] = tip ? Math.min(255, (hh * 100) / 1.2) : 0; this.col2[p * 4 + 2] = 0; this.col2[p * 4 + 3] = L.layer;
        }, [u0, v0, u1, v1] = L.r, ua = flip ? u1 : u0, ub = flip ? u0 : u1; put(0, px - dx, y1, pz - dz, false, ua, v0); put(1, px + dx, y2, pz + dz, false, ub, v0); put(2, px + dx + lx, y2 + hh, pz + dz + lz, true, ub, v1); put(3, px - dx + lx, y1 + hh, pz - dz + lz, true, ua, v1); n++;
      }
    }
    this.count[s] = n; const G = this.mesh.geometry; if (n) for (const [name, w] of [['position', 3], ['normal', 4], ['aCol', 4], ['uv', 2], ['aCol2', 4]] as const) { const A = G.attributes[name] as THREE.BufferAttribute; A.addUpdateRange(first * w, n * 4 * w); A.needsUpdate = true; }
    return s;
  }
  get triangles(): number { return this.mesh.visible ? this.mesh.geometry.drawRange.count / 3 : 0; }
}
