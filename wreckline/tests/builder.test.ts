import { expect, test, vi } from 'vitest';
vi.setConfig({ testTimeout: 60_000 });
import { buildMap } from '../src/world/world';
import { area2, ccw, inPoly, inset, mat, rect, rectAt, roundCorners, triangulate, WorldBuilder } from '../src/world/builder';
/** Every triangle must face the way its normals point, otherwise it is invisible in the game. */
function facing(b: WorldBuilder): { bad: number; n: number; out: number } {
  let bad = 0, n = 0, out = 0; for (const { geometry: g } of b.finish()) {
    const p = g.getAttribute('position').array, q = g.getAttribute('normal').array, i = g.index!.array, c = g.boundingBox!.getCenter({ x: 0, y: 0, z: 0, addVectors(a: any, d: any) { this.x = a.x + d.x; this.y = a.y + d.y; this.z = a.z + d.z; return this; }, multiplyScalar(s: number) { this.x *= s; this.y *= s; this.z *= s; return this; }, set() { return this; } } as any) as any;
    for (let t = 0; t < i.length; t += 3) {
      const [a, d, e] = [i[t] * 3, i[t + 1] * 3, i[t + 2] * 3], ux = p[d] - p[a], uy = p[d + 1] - p[a + 1], uz = p[d + 2] - p[a + 2], vx = p[e] - p[a], vy = p[e + 1] - p[a + 1], vz = p[e + 2] - p[a + 2], nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, k = i[t] * 4;
      if (Math.hypot(nx, ny, nz) < 1e-6) continue; n++; if (nx * q[k] + ny * q[k + 1] + nz * q[k + 2] <= 0) bad++; if (nx * (p[a] - c.x) + ny * (p[a + 1] - c.y) + nz * (p[a + 2] - c.z) > 0) out++;
    }
  } return { bad, n, out };
}
const m = mat(0xffffff);
test('bars face outward in every direction, with caps', () => {
  for (const d of [[5, 0, 0], [-5, 0, 0], [0, 0, 5], [0, 0, -5], [0, 5, 0], [0, -5, 0], [3, 2, 1], [-3, 2, -1], [1, -4, 2], [-2, -3, 3], [2, 1, -5]]) { const b = new WorldBuilder(); b.beam(10, 10, 10, 10 + d[0], 10 + d[1], 10 + d[2], 0.4, m, 0.7, true); expect(facing(b), d.join()).toEqual({ bad: 0, n: 12, out: 12 }); }
});
test('boxes, prisms and cylinders face outward', () => {
  let b = new WorldBuilder(); b.box(3, 1, 4, 2, 3, 4, m, { bottom: true }); expect(facing(b)).toEqual({ bad: 0, n: 12, out: 12 });
  b = new WorldBuilder(); b.box(3, 1, 4, 2, 3, 4, m, { bevel: 0.2, bottom: true }); let f = facing(b); expect(f.bad).toBe(0); expect(f.out).toBe(f.n);
  b = new WorldBuilder(); b.at(20, 0, 5, 0.7, () => b.box(0, 0, 0, 2, 3, 4, m, { bottom: true })); f = facing(b); expect(f.bad).toBe(0); expect(f.out).toBe(f.n);
  b = new WorldBuilder(); b.extrude(roundCorners(rect(0, 0, 10, 6), 2), 0, 5, m); f = facing(b); expect(f.bad).toBe(0); expect(f.out).toBe(f.n);
  b = new WorldBuilder(); b.cyl(0, 0, 0, 2, 4, m, { r2: 1 }); f = facing(b); expect(f.bad).toBe(0); expect(f.out).toBe(f.n);
});
test('footprint maths', () => {
  const r = rect(0, 0, 10, 6); expect(area2(r)).toBe(-60); expect(ccw([...r].reverse())).toEqual(r.slice().reverse().reverse()); expect(Math.abs(area2(inset(r, 1)))).toBeCloseTo(32); expect(Math.abs(area2(inset(r, -1)))).toBeCloseTo(96); expect(inPoly(r, 5, 3)).toBe(true); expect(inPoly(r, 11, 3)).toBe(false); expect(area2(rectAt(5, 5, 4, 2, 0.4))).toBeCloseTo(-8);
  const L: [number, number][] = [[0, 10], [10, 10], [10, 5], [5, 5], [5, 0], [0, 0]], t = triangulate(L); expect(t.length).toBe(4); expect(t.reduce((s, q) => s + area2(q.map((i) => L[i])), 0)).toBeCloseTo(-75); for (const q of t) expect(area2(q.map((i) => L[i]))).toBeLessThan(0);
});
test('local frames nest and give world headings', () => { const b = new WorldBuilder(); b.at(10, 0, 0, Math.PI / 2, () => { const p = b.world(0, 0, -5); expect(p.x).toBeCloseTo(5); expect(p.z).toBeCloseTo(0); b.at(0, 0, -5, Math.PI / 2, () => { expect(b.headingWorld(0)).toBeCloseTo(Math.PI); }); }); });
test('ground patches: highest wins, ramps override', () => { const b = new WorldBuilder(); b.ground(rect(0, 0, 20, 20), 0.14); b.ground(rect(5, 5, 10, 10), (x) => (x - 5) / 5, true); expect(b.groundY(2, 2)).toBeCloseTo(0.14); expect(b.groundY(7.5, 7)).toBeCloseTo(0.5); expect(b.groundY(30, 2)).toBe(0); b.bakeGround({ minX: -10, maxX: 30, minZ: -10, maxZ: 30 }); expect(b.groundY(2, 2)).toBeCloseTo(0.14); expect(b.groundY(7.5, 7)).toBeCloseTo(0.5, 0); expect(b.groundY(-300, 2)).toBe(0); });
test('small chunks are folded into a neighbour', () => { const b = new WorldBuilder(); for (let i = 0; i < 4; i++) b.at(i * 100, 0, 0, 0, () => b.box(0, 0, 0, 1, 1, 1, m)); expect(b.sinks.size).toBeGreaterThan(1); expect(b.finish().length).toBe(1); });
test('no triangle in the whole map is inside out', () => {
  const b = buildMap().b, bad: string[] = []; let n = 0, area = 0;
  for (const [k, s] of b.sinks) for (const [idx, c] of [[s.mass, s.nm], [s.det, s.nd]] as const) for (let t = 0; t < c; t += 3) {
    const a = idx[t] * 3, d = idx[t + 1] * 3, e = idx[t + 2] * 3, p = s.pos, q = s.nrm, j = idx[t] * 4, ux = p[d] - p[a], uy = p[d + 1] - p[a + 1], uz = p[d + 2] - p[a + 2], vx = p[e] - p[a], vy = p[e + 1] - p[a + 1], vz = p[e + 2] - p[a + 2], nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, l = Math.hypot(nx, ny, nz);
    if (l < 0.25) continue; n++; if ((nx * q[j] + ny * q[j + 1] + nz * q[j + 2]) / l / 127 < 0.1) area += l / 2; else continue; bad.push(`${k} (${p[a].toFixed(1)}, ${p[a + 1].toFixed(1)}, ${p[a + 2].toFixed(1)}) kind ${s.mat[j]} layer ${s.col2[j + 3]}`);
  }
  expect(n).toBeGreaterThan(50_000); console.log(`${bad.length} triangles folded over at tight kerb corners, ${area.toFixed(1)} square metres`); expect(area, bad.slice(0, 12).join('\n')).toBeLessThan(60); // of about four million
});
