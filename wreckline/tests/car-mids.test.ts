import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { Assets } from '../src/render/assets';
import { compare, FAR, MID, wrong } from '../tools/lib/body-view.mjs';

const load = (f: string): ArrayBuffer => { const b = fs.readFileSync(new URL('../public/assets/' + f, import.meta.url)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer; };

describe('middle versions of the car bodies (tools/car-mids.mjs)', () => {
  const A = new Assets(); A.addPack(load('cars.bin')); const cars = A.names().filter((n) => !n.endsWith('_lo')), crane = ['mast', 'top', 'jib', 'counter'].map((n) => 'sp_crane_' + n); A.addPack(load('props.bin')); A.addMids(load('cars_mid.bin'));
  const raw = load('cars_mid.bin'), table = JSON.parse(new TextDecoder().decode(new Uint8Array(raw, 8, new DataView(raw).getUint32(4, true)))) as Record<string, { n: number }>;
  const of = (n: string) => { const m = A.mesh(n), g = m.geometry.attributes; return { P: g.position.array, N: g.normal.array, C: g.aCol.array, M: g.aMat.array, full: m.geometry.index!.array, mid: m.mid! as ArrayLike<number>, far: m.far! as ArrayLike<number> }; };
  /** Square metres of the triangles that pass. */
  const area = (P: ArrayLike<number>, M: ArrayLike<number>, I: ArrayLike<number>, ok: (kind: number, part: number) => boolean): number => { let s = 0; for (let i = 0; i < I.length; i += 3) { if (!ok(M[I[i] * 4], M[I[i] * 4 + 3])) continue; const v = (k: number, c: number): number => P[I[i + k] * 3 + c] - P[I[i] * 3 + c], x = v(1, 1) * v(2, 2) - v(1, 2) * v(2, 1), y = v(1, 2) * v(2, 0) - v(1, 0) * v(2, 2), z = v(1, 0) * v(2, 1) - v(1, 1) * v(2, 0); s += Math.hypot(x, y, z) / 2; } return s; };
  it('fit every body of the pack. If this fails after a change to cars.bin or props.bin: node tools/car-mids.mjs', () => { expect(cars.length).toBe(22); for (const n of [...cars, ...crane]) { expect(table[n], n).toBeDefined(); expect(!!A.mesh(n).mid, n).toBe(table[n].n > 0); } expect(crane.filter((n) => !A.mesh(n).mid)).toEqual([]); });
  it('save triangles where it counts: every racer and every pod has both coarser lists, about 30 and 15 percent.', () => {
    expect(cars.filter((n) => !A.mesh(n).mid)).toEqual([]); expect(cars.filter((n) => !A.mesh(n).far)).toEqual([]);
    let a = 0, b = 0, c = 0; for (const n of cars) { const { full, mid, far } = of(n); if (!far) continue; expect(mid.length % 3 + far.length % 3, n).toBe(0); expect(mid.length / full.length, n).toBeLessThan(n === 'bus' ? 0.7 : 0.55); expect(far.length, n).toBeLessThan(mid.length); a += full.length; b += mid.length; c += far.length; } expect(b / a).toBeLessThan(0.36); expect(c / a).toBeLessThan(0.25); // was .24: number plates and open spokes of traffic stay whole at any distance
  });
  it('keep every lamp whole that somebody can see', () => {
    for (const n of cars) { const { P, M, full, mid, far } = of(n), lamp = (k: number): boolean => k >= 5 && k <= 7, all = area(P, M, full, lamp); expect(area(P, M, mid, lamp), n).toBeGreaterThan(all * (/bus$/.test(n) ? 0.25 /* its lit cabin is thinned like everything else */ : 0.55)); if (far && !/bus$/.test(n)) expect(area(P, M, far, lamp) / area(P, M, mid, lamp), n).toBeGreaterThan(0.85); }
  });
  it('look the same as the full body where they take over: outline, lamps, glass and colours, from sixteen sides', () => {
    for (const n of cars) { const { P, N, C, M, full, mid, far } = of(n), d = compare(P, N, C, M, full, mid, MID.dist, MID.ppm), e = far && compare(P, N, C, M, full, far, FAR.dist, FAR.ppm); expect(wrong(d), `${n} middle ${JSON.stringify(d)}`).toBe(''); if (e) expect(wrong(e, true), `${n} far ${JSON.stringify(e)}`).toBe(''); }
  }, 120000);
  it('that check sees a van without back doors and a bus without lamps', () => { // what the first middle versions looked like
    for (const [n, gone] of [['van', (_k: number, p: number) => p === 4], ['bus', (k: number) => k === 5 || k === 6]] as [string, (k: number, p: number) => boolean][]) { const { P, N, C, M, full } = of(n), I: number[] = []; for (let i = 0; i < full.length; i += 3) if (!gone(M[full[i] * 4], M[full[i] * 4 + 3])) I.push(full[i], full[i + 1], full[i + 2]); expect(wrong(compare(P, N, C, M, full, I, MID.dist, MID.ppm)), n).not.toBe(''); }
  });
  it('never join two parts, so that a door can still come off', () => {
    for (const n of cars) { const { M, full, mid } = of(n), seen = new Set<number>(), all = new Set<number>(); for (let i = 0; i < full.length; i++) all.add(M[full[i] * 4 + 3]); for (let i = 0; i < mid.length; i += 3) { const p = M[mid[i] * 4 + 3]; expect(M[mid[i + 1] * 4 + 3] === p && M[mid[i + 2] * 4 + 3] === p, n).toBe(true); seen.add(p); } expect(all.size - seen.size, n + ': parts that vanish').toBe(0); }
  });
  it('ignore a list that was made for another body', () => { const B = new Assets(); B.addPack(load('cars.bin')); const I = B.mesh('sedan').geometry.index!.array; const t = I[0]; I[0] = I[1]; I[1] = t; B.addMids(load('cars_mid.bin')); expect(B.mesh('sedan').mid).toBeUndefined(); expect(B.mesh('taxi').mid).toBeDefined(); });
});
