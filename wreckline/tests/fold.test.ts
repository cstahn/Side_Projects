/** Cars nobody drives lie zipped in memory, and open again to the last bit. */
import fs from 'node:fs'; import zlib from 'node:zlib';
import { beforeAll, describe, expect, test } from 'vitest';
import { Assets } from '../src/render/assets';
import { fold, inflate, unfold, type Part } from '../src/render/fold';
import { DEFS, HEAVY_IDS, TRAFFIC_IDS } from '../src/vehicle/defs';

const read = (f: string): ArrayBuffer => { const b = fs.readFileSync('public/assets/' + f); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer; }, CARS = Object.values(DEFS).map((d) => d.model).filter((m) => ![...TRAFFIC_IDS, ...HEAVY_IDS].includes(m as never));
let plain: Assets, A: Assets; beforeAll(async () => { plain = new Assets(); A = new Assets(); for (const a of [plain, A]) { a.addPack(read('cars.bin')); a.addMids(read('cars_mid.bin')); } await A.fold(CARS); }, 60_000);
const size = (m: any): number => ['position', 'normal', 'aCol', 'aMat'].reduce((n, k) => n + m.geometry.attributes[k].array.byteLength, m.geometry.index.array.byteLength + (m.mid?.byteLength ?? 0) + (m.far?.byteLength ?? 0));

describe('folded cars', () => {
  test('unzips what others have zipped: stored, fixed and own tables, long runs', () => {
    const rnd = new Uint8Array(70000).map((_, i) => (i * 7919 + (i >> 3) * 31) & 255), text = new Uint8Array(200000).map((_, i) => (i % 1000 < 900 ? 7 : i & 15)), one = new Uint8Array([5]);
    for (const b of [rnd, text, one, new Uint8Array(40000)]) for (const level of [0, 1, 9]) for (const strategy of [zlib.constants.Z_DEFAULT_STRATEGY, zlib.constants.Z_FIXED]) expect(Buffer.compare(Buffer.from(inflate(new Uint8Array(zlib.deflateRawSync(b, { level, strategy })), b.length)), Buffer.from(b))).toBe(0);
    expect(() => inflate(new Uint8Array(zlib.deflateRawSync(rnd)), 100)).toThrow(); expect(() => inflate(new Uint8Array([7, 255, 255, 255, 255, 255, 255, 255]), 100)).toThrow();
  });
  test('any list comes back', async () => { const p: Part[] = [{ a: new Int16Array([-32768, 32767, 0, -1, 1, 5]), w: 2 }, { a: new Uint16Array([65535, 0, 65535]), w: 1 }, { a: new Uint8Array([255, 0, 128, 3]), w: 4 }, { a: new Uint16Array(0), w: 3 }], z = (await fold(p))!, o = p.map(({ a, w }) => ({ a: new (a.constructor as any)(a.length), w })); unfold(z, o); o.forEach((q, i) => expect([...q.a]).toEqual([...p[i].a])); });
  test('fourteen cars take a quarter of the room, and each opens again exactly as it was', () => {
    let open = 0, shut = 0, zip = 0, slow = 0; expect(CARS.length).toBe(14); const inner = A as any; for (const n of CARS) { open += size((plain as any).meshes.get(n)); shut += size(inner.meshes.get(n)); zip += inner.folded.get(n).z.byteLength; } console.log({ open: (open / 1048576).toFixed(1), zipped: (zip / 1048576).toFixed(1) }); expect(shut).toBe(0); expect(zip).toBeLessThan(open / 4); expect(A.opened).toEqual([]);
    for (const n of CARS) { const p = plain.mesh(n), t = performance.now(), m = A.mesh(n); slow = Math.max(slow, performance.now() - t); for (const k of ['position', 'normal', 'aCol', 'aMat']) expect(Buffer.compare(Buffer.from((m.geometry.attributes[k].array as Uint8Array).buffer), Buffer.from((p.geometry.attributes[k].array as Uint8Array).slice().buffer)), n + ' ' + k).toBe(0); expect(m.geometry.index!.array).toEqual(p.geometry.index!.array); expect(m.mid).toEqual(p.mid); expect(m.far).toEqual(p.far); expect(m.geometry.boundingSphere!.radius).toBe(p.geometry.boundingSphere!.radius); }
    console.log(`slowest to open ${slow.toFixed(1)} ms`); expect(A.opened).toHaveLength(14); A.close('rivet'); expect(size(inner.meshes.get('rivet'))).toBe(0); expect(size(A.mesh('rivet'))).toBeGreaterThan(1e6); expect(A.mesh('rivet')).toBe(inner.meshes.get('rivet'));
  });
  test('a car somebody asks for while it is being folded stays open, and traffic is never folded', async () => { const B = new Assets(); B.addPack(read('cars.bin')); const job = B.fold(['rivet', 'tusk', 'sedan_lo_not_there']); expect(size(B.mesh('rivet'))).toBeGreaterThan(1e6); await job; expect(B.opened).toEqual(['rivet']); expect(size((B as any).meshes.get('sedan'))).toBeGreaterThan(1e5); });
});
