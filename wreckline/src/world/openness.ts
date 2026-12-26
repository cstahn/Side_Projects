/**
 * HOW MUCH SKY a place sees: dark under bridges and in tunnels, dim between high walls, full light in the open. Worked out once when the map is baked (tools/bake-map.mjs), read by every surface (skyAt in render/midnight.ts).
 * One dot per STEP metres, four bytes: r = share of the sky seen from the ground (cosine-weighted), g = height above the ground at which the walls around end (metres x 4),
 * Where there is a floor to drive on below the street, with a ceiling over it (the station Lost Property), everything is measured from that floor: the street on top of it counts as the deck.
 * b = height of the deck overhead in world metres + 40, times a, a = 255 where there is a deck: whatever stands on top of it is in the open.
 */
import type { FinishedChunk } from './builder';

export interface Openness { w: number; h: number; minX: number; minZ: number; sizeX: number; sizeZ: number; data: Uint8Array }
export const STEP = 2.2; const RINGS = [2, 4.4, 7, 11, 16, 23, 33, 48, 68], TURNS = 12, BINS = 16;

export function openness(chunks: Iterable<FinishedChunk>, b: { minX: number; maxX: number; minZ: number; maxZ: number }, groundY: (x: number, z: number) => number, land: (x: number, z: number) => number): Openness {
  const W = Math.min(1024, Math.ceil((b.maxX - b.minX) / STEP)), H = Math.min(1024, Math.ceil((b.maxZ - b.minZ) / STEP)), sx = (b.maxX - b.minX) / W, sz = (b.maxZ - b.minZ) / H, n = W * H, G = new Float32Array(n), T = new Float32Array(n).fill(-1e9), U = new Float32Array(n).fill(1e9), O = new Uint8Array(n * 4);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const x = b.minX + (i + .5) * sx, z = b.minZ + (j + .5) * sz, g = groundY(x, z), l = land(x, z); G[j * W + i] = g - l > 2.6 ? l : g; } // on a bridge the ground is what lies below it
  const parts = [...chunks].filter((c) => !c.tile && !c.far);
  /** Every flat piece of every triangle: calls f(cell, height, looks up?) for each dot under it. `below` = only triangles that reach down to this height. */
  const each = (f: (k: number, y: number, up: boolean) => void, below = Infinity): void => { for (const c of parts) {
    const P = c.geometry.attributes.position.array, I = c.geometry.index!.array, m = c.massCount || c.fullCount;
    for (let t = 0; t < m; t += 3) {
      const p = I[t] * 3, q = I[t + 1] * 3, r = I[t + 2] * 3; if (P[p + 1] > below && P[q + 1] > below && P[r + 1] > below) continue; const ax = P[p], ay = P[p + 1], az = P[p + 2], ux = P[q] - ax, uy = P[q + 1] - ay, uz = P[q + 2] - az, vx = P[r] - ax, vy = P[r + 1] - ay, vz = P[r + 2] - az, nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, l = Math.hypot(nx, ny, nz); if (l < .3 || Math.abs(ny) < l * .35) continue;
      const x0 = Math.max(0, Math.ceil((Math.min(ax, P[q], P[r]) - b.minX) / sx - .5)), x1 = Math.min(W - 1, Math.floor((Math.max(ax, P[q], P[r]) - b.minX) / sx - .5)), z0 = Math.max(0, Math.ceil((Math.min(az, P[q + 2], P[r + 2]) - b.minZ) / sz - .5)), z1 = Math.min(H - 1, Math.floor((Math.max(az, P[q + 2], P[r + 2]) - b.minZ) / sz - .5));
      for (let j = z0; j <= z1; j++) for (let i = x0; i <= x1; i++) {
        const x = b.minX + (i + .5) * sx - ax, z = b.minZ + (j + .5) * sz - az, d = uz * vx - ux * vz, s = (z * vx - x * vz) / d, e = (x * uz - z * ux) / d; if (s < -.001 || e < -.001 || s + e > 1.001) continue; f(j * W + i, ay + s * uy + e * vy, ny > 0); } } } };
  { const floor = new Float32Array(n).fill(1e9), lid = new Uint8Array(n); each((k, y, up) => { if (up && y < G[k] - 2.4 && y < floor[k]) floor[k] = y; }, -2); each((k, y, up) => { if (!up && y > floor[k] + 2.6 && y < G[k] + 0.5) lid[k] = 1; }, 0.5); for (let k = 0; k < n; k++) if (lid[k]) G[k] = floor[k]; }
  // what stands on the ground (T = its top) and what hangs over it (U = its underside)
  each((k, y, up) => { const g = G[k]; if (up) { if (y > g + 1.6 && y > T[k]) T[k] = y; } else if (y > g + 2.6 && y < U[k]) U[k] = y; });
  for (let k = 0; k < n; k++) if (U[k] < 1e8 && T[k] < U[k]) T[k] = U[k] + .5;
  const busy = (i0: number, j0: number): boolean => { for (let j = Math.max(0, j0 - 32); j <= Math.min(H - 1, j0 + 32); j += 2) for (let i = Math.max(0, i0 - 32); i <= Math.min(W - 1, i0 + 32); i += 2) if (T[j * W + i] > -1e8) return true; return false; };
  const CELL = 8, near = new Uint8Array(Math.ceil(W / CELL) * Math.ceil(H / CELL)); for (let j = 0; j < H; j += CELL) for (let i = 0; i < W; i += CELL) near[(j / CELL) * Math.ceil(W / CELL) + i / CELL] = busy(i + 4, j + 4) ? 1 : 0;
  const dirs = Array.from({ length: TURNS }, (_, a) => [Math.cos((a + .5) / TURNS * 6.28318), Math.sin((a + .5) / TURNS * 6.28318)]), bin = (y: number, d: number): number => { if (y <= 0) return 0; const s = y * y / (y * y + d * d); return s * BINS; };
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const k = j * W + i, o = k * 4, deck = U[k] < 1e8; O[o] = 255; if (!deck && !near[Math.floor(j / CELL) * Math.ceil(W / CELL) + Math.floor(i / CELL)]) { continue; } if (!deck && T[k] > -1e8) { O[o] = 90; O[o + 1] = Math.min(255, (T[k] - G[k]) * 4); continue; } // inside a building nobody looks
    const g = G[k]; let open = 0, wall = 0, walls = 0; for (const [dx, dz] of dirs) {
      let hid = 0, inside = deck, last = 0; const hide = (from: number, to: number): void => { for (let e = Math.round(from), f = Math.min(BINS, Math.round(to)); e < f; e++) hid |= 1 << e; }; // one bit per slice of the sky, from the horizon up
      for (const d of RINGS) { const a = Math.round(i + dx * d / sx), c = Math.round(j + dz * d / sz); if (a < 0 || c < 0 || a >= W || c >= H) break; const q = c * W + a, t = T[q] - g, under = U[q] - g, roof = U[q] < 1e8 && under > 2; if (inside && !roof) { hide(bin(U[k] - g, (last + d) / 2), BINS); inside = false; }
        if (!inside && t > 1.2) { if (roof) hide(bin(under, d), bin(t, last || .5)); else { hide(0, bin(t, d)); wall += t; walls++; } } last = d; }
      if (inside) hide(bin(U[k] - g, last * 1.4), BINS); for (let e = 0; e < BINS; e++) if (!((hid >> e) & 1)) open += 1 / BINS; }
    O[o] = Math.round(Math.min(1, open / TURNS) * 63) * 4 + 3; O[o + 1] = walls ? Math.min(255, Math.round(wall / walls / 2) * 8) : 0; if (deck) { O[o + 3] = 255; O[o + 2] = Math.max(0, Math.min(255, Math.round((U[k] + Math.min(T[k], U[k] + 2)) / 2 + 40))); }
  }
  return { w: W, h: H, minX: b.minX, minZ: b.minZ, sizeX: W * sx, sizeZ: H * sz, data: O };
}
/** Four planes, each as the difference to the dot on its left: long runs of nothing. */
export const pack = (o: Openness): Uint8Array[] => [0, 1, 2, 3].map((c) => { const d = new Uint8Array(o.w * o.h); for (let i = 0; i < d.length; i++) d[i] = (o.data[i * 4 + c] - (i % o.w ? o.data[i * 4 - 4 + c] : 0)) & 255; return d; });
export const unpack = (w: number, h: number, planes: Uint8Array[]): Uint8Array => { const D = new Uint8Array(w * h * 4); planes.forEach((p, c) => { let v = 0; for (let i = 0; i < p.length; i++) { v = i % w ? (v + p[i]) & 255 : p[i]; D[i * 4 + c] = v; } }); return D; };
