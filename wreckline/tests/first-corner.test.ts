import fs from 'node:fs';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { Assets } from '../src/render/assets';
import { plainLists } from '../src/render/gfx';
import { Kind } from '../src/render/kinds';

/**
 * Safari on Apple devices turns the triangle list of every draw with a `flat` varying round, into a buffer of its own each time, unless WebGL is told to take flat values from the first corner (render/gfx.ts plainLists, docs/PHONE-v0.3.1.md).
 * That is only allowed as long as the three corners of a triangle agree on what the shader reads flat: kind of surface, picture, seed.
 */
describe('flat values may come from the first corner', () => {
  it('Safari is told so before anything is drawn, and a browser without the extension is left alone', () => {
    const said: number[] = [], gl = { getExtension: (n: string) => (n === 'WEBGL_provoking_vertex' ? { provokingVertexWEBGL: (m: number) => said.push(m) } : null) }; expect(plainLists(gl as never)).toBe(true); expect(said).toEqual([0x8e4d]); expect(plainLists({ getExtension: () => null } as never)).toBe(false);
    const src = fs.readFileSync(new URL('../src/render/gfx.ts', import.meta.url), 'utf8'); expect(src.indexOf('= plainLists(r.getContext()')).toBeGreaterThan(0); expect(src.indexOf('= plainLists(r.getContext()')).toBeLessThan(src.indexOf('new Post(r)'));
  });
  const files = fs.readdirSync(new URL('../public/assets', import.meta.url)).filter((f) => /^(cars|props|map_\w+)\.bin$/.test(f) && f !== 'map_range.bin' /* the mountains on the horizon have colours of their own in these places, and a shader without flat values */);
  it.each(files)('%s: the corners of a triangle agree', (f) => {
    const b = fs.readFileSync(new URL('../public/assets/' + f, import.meta.url)), A = new Assets(); A.addPack(b.buffer.slice(b.byteOffset, b.byteOffset + b.length) as ArrayBuffer); let all = 0; const off: Record<string, number> = {};
    for (const n of A.names()) {
      const g = A.mesh(n).geometry as THREE.BufferGeometry, I = g.index, at = g.attributes, M = at.aMat, C = at.aCol2, T = (I ? I.count : at.position.count) / 3, raw = (a: THREE.BufferAttribute | THREE.InterleavedBufferAttribute, i: number, k: number): number => { const q = a as THREE.BufferAttribute & { data?: { array: ArrayLike<number>; stride: number }; offset?: number }; return q.data ? q.data.array[i * q.data.stride + (q.offset ?? 0) + k] : q.array[i * q.itemSize + k]; };
      for (let t = 0; t < T; t++) { all++; const v = [0, 1, 2].map((e) => (I ? I.getX(t * 3 + e) : t * 3 + e)), same = (a: typeof M, k: number): boolean => raw(a, v[0], k) === raw(a, v[1], k) && raw(a, v[1], k) === raw(a, v[2], k); if (!same(M, 0)) off[n + ' kind'] = (off[n + ' kind'] ?? 0) + 1; if (C && !same(C, 3)) off[n + ' picture'] = (off[n + ' picture'] ?? 0) + 1; if (C && raw(M, v[0], 0) === Kind.WINDOW && (!same(M, 3) || !same(C, 0))) off[n + ' seed'] = (off[n + ' seed'] ?? 0) + 1; /* only windows ask for it: who lives behind them */ }
    }
    expect(all).toBeGreaterThan(0); expect(off).toEqual({});
  });
});
