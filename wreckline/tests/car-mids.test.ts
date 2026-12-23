import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { Assets } from '../src/render/assets';

const load = (f: string): ArrayBuffer => { const b = fs.readFileSync(new URL('../public/assets/' + f, import.meta.url)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer; };

describe('middle versions of the car bodies (tools/car-mids.mjs)', () => {
  const A = new Assets(); A.addPack(load('cars.bin')); const cars = A.names().filter((n) => !n.endsWith('_lo')), crane = ['mast', 'top', 'jib', 'counter'].map((n) => 'sp_crane_' + n); A.addPack(load('props.bin')); A.addMids(load('cars_mid.bin'));
  it('fit every body of the pack. If this fails after a change to cars.bin or props.bin: node tools/car-mids.mjs', () => { expect(cars.length).toBeGreaterThan(15); expect([...cars, ...crane].filter((n) => !A.mesh(n).mid)).toEqual([]); });
  it('leave out at least half of the triangles and never join two parts, so that a door can still come off', () => {
    for (const n of cars) { const m = A.mesh(n), I = m.mid!, part = m.geometry.attributes.aMat.array, seen = new Set<number>(), all = new Set<number>(), full = m.geometry.index!.array; expect(I.length % 3, n).toBe(0); expect(I.length / full.length, n).toBeLessThan(0.5); expect(I.length / full.length, n).toBeGreaterThan(0.15);
      for (let i = 0; i < full.length; i++) all.add(part[full[i] * 4 + 3]); for (let i = 0; i < I.length; i += 3) { const p = part[I[i] * 4 + 3]; expect(part[I[i + 1] * 4 + 3] === p && part[I[i + 2] * 4 + 3] === p, n).toBe(true); seen.add(p); } expect(all.size - seen.size, n + ': parts that vanish').toBeLessThanOrEqual(1); }
  });
  it('ignore a list that was made for another body', () => { const B = new Assets(); B.addPack(load('cars.bin')); const I = B.mesh('sedan').geometry.index!.array; const t = I[0]; I[0] = I[1]; I[1] = t; B.addMids(load('cars_mid.bin')); expect(B.mesh('sedan').mid).toBeUndefined(); expect(B.mesh('taxi').mid).toBeDefined(); });
});
