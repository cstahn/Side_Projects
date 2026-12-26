/** What things look like, as far as numbers can say it: lamps and signs, car wash brushes, window frames, parts of houses before the lens, smoke round a wreck. */
import { describe, expect, test } from 'vitest';
import * as THREE from 'three';
import { TINT, tint, pool } from '../src/render/gfx';
import { Stock } from '../src/world/stock';
import { partMesh, SHAPES } from '../src/world/houseparts';
import { Kind } from '../src/render/kinds';
import { Sprites, T } from '../src/fx/sprites';

const lum = (c: readonly number[]) => c[0] * 0.3 + c[1] * 0.55 + c[2] * 0.15, spread = (c: readonly number[]) => Math.max(...c) - Math.min(...c);
/** Light on the ground at `d` of the reach of a lamp, 0..1, as splat() in gfx.ts adds it up. */
const ground = (hex: number, d: number) => { const c = new THREE.Color(hex), [r, g, b, n, near] = tint(c), a = pool(d * d), k = pool(d * d * near); return [n * 1.04 * a + r * k, n * a + g * k, n * 0.94 * a + b * k]; };

describe('signs and lamps', () => {
  test('a sign keeps its brightness on the ground and loses at least half of its colour, all of it from half its reach on', () => {
    for (const hex of [0xff2f8a, 0x22d6c4, 0x27563a, 0x213a66, 0x742238, 0xff3b2f, 0x8dff4a]) { const c = new THREE.Color(hex), was = [c.r, c.g, c.b], name = hex.toString(16); for (const d of [0, 0.2, 0.4, 0.6, 0.9]) { const a = pool(d * d), now = ground(hex, d); expect(lum(now), `${name} ${d}`).toBeGreaterThan(lum(was) * a * 0.985); expect(Math.min(...now)).toBeGreaterThanOrEqual(0); expect(spread(now), `${name} ${d}`).toBeLessThan(spread(was) * a * 0.5 + 0.1 * lum(was) * a + 1e-6); } expect(spread(ground(hex, 0.55)) / lum(ground(hex, 0.55)), name).toBeLessThan(0.11); }
  });
  test('street lamps stay warm', () => { for (const hex of [0xffb468, 0xffd3a0, 0xffe6bf]) { const g = ground(hex, 0.7); expect(g[0]).toBeGreaterThan(g[2] * 1.2); expect(tint(new THREE.Color(hex))[4]).toBe(1); } expect(TINT.warm).toBeGreaterThan(TINT.sign); });
});

describe('parts of houses', () => {
  const at = (n: string) => partMesh('h_' + n)!, part = (n: string) => at(n).geometry.attributes.aMat.array as Uint8Array;
  test('the brush of a car wash is fringed, turns as a whole, and costs less than the old one', () => { const g = at('brush').geometry, m = part('brush'), p = g.attributes.position.array, r: number[] = []; let turning = 0; for (let i = 0; i < p.length / 3; i++) { if (m[i * 4 + 3] === 2) turning++; if (p[i * 3 + 1] < 0.5) r.push(Math.hypot(p[i * 3], p[i * 3 + 2])); } expect(turning / (p.length / 3)).toBeGreaterThan(0.8); expect(Math.max(...r)).toBeGreaterThan(0.5); expect(Math.max(...r)).toBeLessThan(0.72); expect(new Set(r.filter((x) => x > 0.5).map((x) => x.toFixed(2))).size).toBeGreaterThan(2); expect(at('brush').tris).toBeLessThan(230); });
  test('window frames: thin, in the colour of the house, and never a whole outline', () => { for (const k of [0, 1, 2]) { const m = at('glass_k' + k), b = m.geometry.boundingBox!, a = m.geometry.attributes.aMat.array as Uint8Array; expect(b.max.z - b.min.z).toBeLessThan(0.07); let dyed = 0; for (let i = 0; i < a.length; i += 4) if (a[i] === Kind.PAINT) dyed++; expect(dyed / (a.length / 4)).toBeGreaterThan(0.6); expect(m.tris).toBeLessThan(34); } });
  test('the table of props says how large a part of a house is, and keeps its colour', () => {
    const S = new Stock(new THREE.MeshBasicMaterial()), m = { geometry: at('brick').geometry }; S.shape(m); const M = new Float32Array(16); M[0] = 1; M[12] = 5; for (const b of [0, 0.37, 1]) { S.stand(0, m, M, 0, [0.2, 0.4, b], 0, { x: SHAPES.brick.h[0], y: SHAPES.brick.h[1], z: SHAPES.brick.h[2] }); const w = (S as unknown as { line: Float32Array }).line[7], g = Math.floor(w); expect((w - g) * 2).toBeCloseTo(b, 3); expect([(g % 16) * 0.2, (Math.floor(g / 16) % 16) * 0.2, Math.floor(g / 256) * 0.2].map((x) => +x.toFixed(1))).toEqual([1.6, 1.6, 0.2]); S.stand(0, m, M, 0, [0.2, 0.4, b], 0); expect((S as unknown as { line: Float32Array }).line[7]).toBeLessThan(1); }
  });
});

test('the last look of a crash: black smoke is thinner and rises faster, fire stays as it is', () => {
  const run = (airy: number) => { const s = new Sprites(8, () => 0), cam = new THREE.PerspectiveCamera(50, 2, 0.1, 500); cam.position.set(0, 3, 40); cam.lookAt(0, 3, 0); cam.updateMatrixWorld(); s.airy = airy; s.add(T.SMOKE, 0, 2, 0, 0, 2, 0, 6, 1, 3, 0.05, 0.05, 0.05, 0.6, 1); s.add(T.BLAST, 6, 0, 0, 0, 0, 0, 6, 3, 4, 0.1, 0.1, 0.1, 0.9, 1, 0, 1.4); s.add(T.SMOKE, -6, 2, 0, 0, 2, 0, 6, 1, 3, 0.8, 0.8, 0.8, 0.6, 1); for (let i = 0; i < 90; i++) s.sim(1 / 60, 0, 0); s.flush(cam, 400); const C = s.mesh.geometry.attributes.iC.array, K = s.mesh.geometry.attributes.iA.array, P = s.mesh.geometry.attributes.iP.array; const f = (x: number) => { for (let i = 0; i < 3; i++) if (Math.abs(P[i * 4] - x) < 1) return { a: C[i * 4 + 3], y: P[i * 4 + 1], k: K[i * 4 + 3] }; throw new Error('gone'); }; return [f(0), f(6), f(-6)]; };
  const [smoke, fire, white] = run(0), [smoke2, fire2, white2] = run(1); expect(smoke2.a).toBeLessThan(smoke.a * 0.5); expect(smoke2.y).toBeGreaterThan(smoke.y + 1); expect(fire2.a).toBeCloseTo(fire.a, 5); expect(fire2.y).toBeCloseTo(fire.y, 5); expect(white2.a).toBeCloseTo(white.a, 5);
});
