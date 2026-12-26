import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, test, vi } from 'vitest';
import { Assets } from '../src/render/assets';
import { CARVED } from '../src/world/districts/carved';
import { edgeOut } from '../src/world/districts/edge';
import { DISTRICTS } from '../src/world/districts/index';
import { hidden, RANGE, rangeStands } from '../src/world/range';
import { CELL, T0, type Terrain } from '../src/world/terrain';
import { buildMap } from '../src/world/world';

vi.setConfig({ testTimeout: 120_000 });
/** Highest and lowest place of some meshes over every metre of a box, from their triangles. */
class Over {
  private hi = new Map<number, number>(); private lo = new Map<number, number>();
  add(P: ArrayLike<number>, I: ArrayLike<number>, dx: number, dy: number, dz: number, box: readonly [number, number, number, number]): void {
    for (let k = 0; k < I.length; k += 3) {
      const [a, b, c] = [I[k] * 3, I[k + 1] * 3, I[k + 2] * 3], ax = P[a] + dx, az = P[a + 2] + dz, bx = P[b] + dx, bz = P[b + 2] + dz, cx = P[c] + dx, cz = P[c + 2] + dz, D = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz); if (Math.abs(D) < 1e-6) continue;
      const x0 = Math.max(box[0], Math.ceil(Math.min(ax, bx, cx))), x1 = Math.min(box[1], Math.max(ax, bx, cx)), z0 = Math.max(box[2], Math.ceil(Math.min(az, bz, cz))), z1 = Math.min(box[3], Math.max(az, bz, cz));
      for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) { const u = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / D, v = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / D; if (u < -1e-6 || v < -1e-6 || u + v > 1.000001) continue; const y = u * P[a + 1] + v * P[b + 1] + (1 - u - v) * P[c + 1] + dy, q = x * 8192 + z; this.hi.set(q, Math.max(this.hi.get(q) ?? -1e9, y)); this.lo.set(q, Math.min(this.lo.get(q) ?? 1e9, y)); }
    }
  }
  top(x: number, z: number): number | undefined { return this.hi.get(Math.round(x) * 8192 + Math.round(z)); }
}
let T: Terrain; const A = new Assets(); const pack = (n: string): void => { const b = readFileSync(new URL(`../public/assets/${n}.bin`, import.meta.url)); A.addPack(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer); };
beforeAll(() => { T = buildMap(1203, DISTRICTS).terrain; pack('map_range'); pack('map_carved'); }, 240_000);
const mesh = (n: string) => A.mesh(n).geometry;

describe('the range behind the map and the carved banks', () => {
  test('a slope shows as much bare rock from far away as from near by: nothing turns from sand to rock when the level of detail changes', () => {
    const share = (cx: number, cz: number, lod: number): number | null => { const q = T.chunkGeometry(cx, cz, lod, lod); if (!q) return null; const g = q.geometry, P = g.attributes.position.array, M = g.attributes.aMat.array, C = g.attributes.aCol2.array, I = g.index!.array; let s = 0, n = 0; for (let k = 0; k < I.length; k += 3) { const [a, b, c] = [I[k], I[k + 1], I[k + 2]], f = Math.abs((P[b * 3] - P[a * 3]) * (P[c * 3 + 2] - P[a * 3 + 2]) - (P[c * 3] - P[a * 3]) * (P[b * 3 + 2] - P[a * 3 + 2])); for (const v of [a, b, c]) s += f * (C[v * 4 + 3] === 13 ? 255 : M[v * 4 + 2] === 13 ? M[v * 4 + 3] : 0); n += f * 3 * 255; } return n ? s / n : null; };
    const far = [0, 0, 0]; let n = 0, worst = 0; for (let cz = 0; cz < 14; cz++) for (let cx = 0; cx < 14; cx++) { const f = share(cx, cz, 0); if (f === null || f < 0.03) continue; n++; for (const l of [1, 2, 3]) { const d = Math.abs(share(cx, cz, l)! - f); far[l - 1] += d; if (l < 3) worst = Math.max(worst, d); } }
    console.log('bare rock, mean difference to the fine level', far.map((d) => (d / n).toFixed(3)).join(' '), 'worst', worst.toFixed(2), 'of', n, 'squares'); expect(far[0] / n).toBeLessThan(0.05); expect(far[1] / n).toBeLessThan(0.08); expect(far[2] / n).toBeLessThan(0.13);
  });
  test('the range begins where the land stops being drawn, a few metres lower at most (one looks up at that edge), and nowhere a car can get', () => {
    const o = new Over(); let tris = 0; for (const n of RANGE) { const g = mesh(n); tris += g.index!.count / 3; o.add(g.attributes.position.array, g.index!.array, 0, 0, 0, [-1120, 1120, -1120, 600]); } expect(tris).toBeLessThan(9500);
    let n = 0, open = 0; const off: number[] = []; for (let z = -1118; z < -460; z += 6) for (let x = -1118; x < 1120; x += 6) { if (!rangeStands(x, z)) continue; const d = edgeOut(x, z); expect(d).toBeGreaterThan(29); if (d > 35) continue; n++; const y = o.top(x, z); if (y === undefined) { open++; continue; } off.push(T.groundY(x, z) - y); }
    off.sort((a, b) => a - b); console.log('seam', n, 'places, open', open, 'height off', off[off.length >> 1].toFixed(2), off[Math.floor(off.length * 0.95)].toFixed(2)); expect(open / n).toBeLessThan(0.04); expect(off[off.length >> 1]).toBeLessThan(8); expect(off[Math.floor(off.length * 0.95)]).toBeLessThan(13); expect(off[Math.floor(off.length * 0.02)]).toBeGreaterThan(-3);
  });
  test('carved rock stands on every piece of land that is not drawn under it', () => {
    const o = new Over(); for (const [n, x, y, z] of CARVED) for (const tail of ['', '_lo']) { expect(A.has(n + tail)).toBe(true); if (tail) continue; const g = mesh(n); o.add(g.attributes.position.array, g.index!.array, x, y, z, [-200, 900, -600, 200]); }
    let n = 0, bad = 0, most = 0; for (let cz = 0; cz < 14; cz++) for (let cx = 0; cx < 14; cx++) { const h = hidden(T0 + cx * 160, T0 + cz * 160, 40, CELL); if (!h) continue; for (let j = 0; j < 40; j++) for (let i = 0; i < 40; i++) if (h[j * 40 + i] === 2) { const x = T0 + cx * 160 + i * 4 + 2, z = T0 + cz * 160 + j * 4 + 2, y = o.top(x, z); n++; if (y === undefined) { bad++; continue; } most = Math.max(most, Math.abs(y - T.groundY(x, z))); } }
    console.log('carved', n, 'cells, open', bad, 'furthest from the land', most.toFixed(1)); expect(n).toBeGreaterThan(300); expect(bad).toBe(0); expect(most).toBeLessThan(9);
  });
});
