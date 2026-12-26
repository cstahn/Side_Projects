import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { grabPack } from '../src/render/assets';
import { magicOf, meshesOf, midsOf, plainMeshesOf, type Raw } from '../src/render/unpack';
// @ts-ignore plain script
import { shrink, zip } from '../tools/lib/shrink.mjs';

const dir = new URL('../public/assets/', import.meta.url), read = (f: string): Buffer => fs.readFileSync(new URL(f, dir)), cut = (b: Buffer): ArrayBuffer => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer;
const same = (a: ArrayLike<number> | null, b: ArrayLike<number> | null): boolean => { if (!a || !b) return a === b; if (a.length !== b.length || a.constructor !== b.constructor) return false; for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false; return true; };
/** Largest angle between two lists of directions, in degrees. The few corners without any direction (night bus, van) say nothing. */
const bend = (a: Raw['N'], b: Raw['N']): number => { let w = 1; for (let i = 0; i < a.length; i += 4) { if (!a[i] && !a[i + 1] && !a[i + 2]) continue; const l = Math.hypot(a[i], a[i + 1], a[i + 2]) * Math.hypot(b[i], b[i + 1], b[i + 2]); w = Math.min(w, (a[i] * b[i] + a[i + 1] * b[i + 1] + a[i + 2] * b[i + 2]) / l); } return Math.acos(Math.min(1, w)) * 180 / Math.PI; };
const packs = fs.readdirSync(dir).filter((f) => /^(cars|props|map_\w+)\.bin$/.test(f));

describe('model packs written small for a release (tools/lib/shrink.mjs, src/render/unpack.ts)', () => {
  it.each(packs)('%s comes back: corners, triangles, colours and texture places exactly, normals within a tenth of a degree', (f) => {
    const plain = read(f), small = shrink(plain, f) as Buffer; expect(magicOf(cut(plain))).toBe('WLP1'); expect(magicOf(cut(small))).toBe('WLP2');
    const a = [...plainMeshesOf(cut(plain))], b = [...meshesOf(cut(small))]; expect(b.map((x) => x[0])).toEqual(a.map((x) => x[0]));
    a.forEach(([name, e, A], i) => { const [, g, B] = b[i]; expect([g.vc, g.ic, g.meta ?? null], name).toEqual(JSON.parse(JSON.stringify([e.vc, e.ic, e.meta ?? null]))); for (const k of ['P', 'I', 'C', 'M', 'U', 'D'] as const) expect(same(A[k], B[k]), `${name} ${k}`).toBe(true); if (e.n16) expect(bend(A.N, B.N), name).toBeLessThan(.1); else expect(same(A.N, B.N), name).toBe(true); });
  }, 60000);
  it('the coarser lists of the cars come back exactly', () => { const plain = read('cars_mid.bin'), small = shrink(plain, 'cars_mid.bin') as Buffer, a = [...midsOf(cut(plain))], b = [...midsOf(cut(small))]; expect(magicOf(cut(small))).toBe('WLC2'); expect(small.length).toBeLessThan(plain.length); expect(a.length).toBeGreaterThan(20); a.forEach(([n, x], i) => { const [m, y] = b[i]; expect([m, y.vc, y.sum]).toEqual([n, x.vc, x.sum]); expect(same(x.mid, y.mid) && same(x.far, y.far), n).toBe(true); }); });
  it('leaves the map and everything it does not know alone', () => { for (const f of ['map.bin']) if (fs.existsSync(new URL(f, dir))) { const b = read(f); expect(shrink(b, f)).toBe(b); } const x = Buffer.from('something else'); expect(shrink(x, 'x.bin')).toBe(x); });
  it('a pack inside the page is read once, from an address or from the text beside the program, and then it is gone', async () => {
    const small = shrink(read('map_items.bin'), 'map_items.bin') as Buffer, text = (zip(small) as Buffer).toString('base64'), page = new Map([['pack-3', text]]), was = (globalThis as any).document;
    (globalThis as any).document = { getElementById: (id: string) => (page.has(id) ? { textContent: page.get(id), remove: () => page.delete(id) } : null) };
    try { expect(Buffer.from(await grabPack('data:application/gzip;base64,' + text)).equals(small)).toBe(true); expect(Buffer.from(await grabPack('#pack-3')).equals(small)).toBe(true); expect(page.size).toBe(0); await expect(grabPack('#pack-3')).rejects.toThrow('pack-3'); } finally { (globalThis as any).document = was; }
  });
});
