/** The conductor (src/world/chain.ts): one bang after the other, in a rhythm, down the street, and never one lost. */
import { describe, expect, test } from 'vitest';
import type { V3 } from '../src/core/types';
import { v3 } from '../src/core/math';
import { CHAIN, Conductor, type Slot } from '../src/world/chain';
import { Rng } from '../src/core/rng';
import { kit } from './bangs-kit';

/** The conductor alone, with a clock and a camera at `eye`. */
function desk(o: { eye?: V3; beat?: number; sees?: (p: V3) => boolean; ahead?: (p: V3) => boolean; more?: (s: Slot, c: Conductor) => void } = {}) {
  const log: { t: number; s: Slot; n: number }[] = []; let t = 0; const c: Conductor = new Conductor({ eye: () => o.eye ?? v3(), beat: () => o.beat ?? CHAIN.beat, ahead: o.ahead ?? (() => false), sees: o.sees, fire: (s) => { s.then?.(); log.push({ t, s: { ...s, pos: { ...s.pos } }, n: c.heard(s.pos) }); o.more?.(s, c); } });
  return { c, log, run: (s: number) => { for (let i = 0; i < Math.round(s * 60); i++) { c.step(1 / 60); t += 1 / 60; } }, gaps: () => log.slice(1).map((e, i) => e.t - log[i].t) };
}
const drum = (x: number, z = 0, by = 1) => ({ pos: v3(x, 0, z), radius: 9, power: 10, by });

describe('the conductor', () => {
  test('thirty at once: one every 0.34 s, never two closer, none lost, down the street, each in the name of whoever lit it', () => {
    const d = desk(); for (let i = 0; i < 30; i++) d.c.add(drum(3 + ((i * 7) % 30) * 3.5, 0, 1 + (i % 3))); d.run(12);
    expect(d.log.length).toBe(30); expect(Math.min(...d.gaps())).toBeGreaterThanOrEqual(CHAIN.beat - 1e-6); expect(Math.max(...d.gaps())).toBeLessThan(CHAIN.beat + 0.04); expect(d.c.waiting).toBe(0);
    const x = d.log.map((e) => e.s.pos.x); expect(x).toEqual([...x].sort((a, b) => a - b)); for (const e of d.log) expect(e.s.by).toBe(1 + (Array.from({ length: 30 }, (_, i) => i).find((i) => Math.abs(3 + ((i * 7) % 30) * 3.5 - e.s.pos.x) < 0.01)! % 3)); expect(d.log.map((e) => e.n)).toEqual(Array.from({ length: 30 }, (_, i) => i + 1));
  });
  test('never more than three in any second', () => { const d = desk(); for (let i = 0; i < 40; i++) d.c.add({ ...drum(((i * 13) % 40) * 2.7), wait: (i % 9) * 0.2 }); d.run(16); for (const e of d.log) expect(d.log.filter((q) => q.t >= e.t && q.t < e.t + 1 - 1e-6).length).toBeLessThanOrEqual(3); expect(d.log.length).toBe(40); });
  test('what stands together goes up together: bigger, but at most 1.6 times, and everybody does what they had to do', () => {
    const d = desk(); let did = 0; for (let i = 0; i < 8; i++) d.c.add({ ...drum(20 + (i % 4) * 0.7, i > 3 ? 0.7 : 0, i === 5 ? 1 : 4), then: () => did++ }); d.c.add(drum(30)); d.run(2); expect(d.log.length).toBe(2); expect(d.log[0].s.radius).toBeCloseTo(9 * 1.6, 5); expect(d.log[0].s.by).toBe(1); expect(did).toBe(8); expect(d.log[1].s.radius).toBe(9);
    const e = desk(); e.c.add(drum(20)); e.c.add(drum(21)); e.run(1); expect(e.log.length).toBe(1); expect(e.log[0].s.radius).toBeCloseTo(9 * Math.cbrt(2), 5);
  });
  test('far away nobody waits, and it does not disturb the beat here', () => { const d = desk(); for (let i = 0; i < 9; i++) d.c.add(drum(300 + i * 5)); d.run(0.1); expect(d.log.length).toBe(9); expect(d.log.every((e) => e.n === 0)).toBe(true); d.c.add(drum(10)); d.run(0.05); expect(d.log.length).toBe(10); expect(d.log[9].n).toBe(1); });
  test('more than 96: the smallest go off at once, nothing is lost', () => { const d = desk(); for (let i = 0; i < 130; i++) d.c.add({ ...drum((i % 26) * 4, Math.floor(i / 26) * 4), radius: 5 + (i % 10) }); d.run(1 / 60); expect(d.log.length).toBeGreaterThanOrEqual(34); expect(Math.max(...d.log.slice(0, 34).map((e) => e.s.radius))).toBeLessThan(9); d.run(60); expect(d.log.length).toBe(130); expect(d.c.waiting).toBe(0); });
  test('nobody waits for ever, however much goes off near the last one', () => { const d = desk({ more: (s, c) => { if (s.pos.x < 40) c.add(drum(5 + ((s.pos.x * 3) % 20))); } }); d.c.add(drum(5)); d.c.add(drum(100)); d.run(8); expect(d.log.some((e) => e.s.pos.x === 100)).toBe(true); });
  test('right in front of the car it burns for 0.7 s first', () => { const d = desk({ ahead: (p) => p.x < 12 }); d.c.add(drum(8)); d.c.add(drum(30)); d.run(3); expect(d.log[0].s.pos.x).toBe(30); expect(d.log[1].t).toBeGreaterThanOrEqual(CHAIN.warn - 1 / 60); });
  test('what is in the picture goes before what is behind the back, and what has just been rammed before everything', () => {
    const d = desk({ sees: (p) => p.x > 0 }); d.c.add(drum(-9)); d.c.add(drum(40)); d.c.add(drum(55)); d.run(0.02); d.c.add({ ...drum(12), first: true, warn: 0 }); d.run(4); expect(d.log.map((e) => e.s.pos.x)).toEqual([40, 12, 55, -9]);
    const e = desk({ ahead: () => true }); e.c.add({ ...drum(8), warn: 0 }); e.c.add({ ...drum(20), warn: 0.35 }); e.c.add(drum(30)); e.run(0.03); expect(e.log.length, 'the one that was rammed needs no warning').toBe(1); e.run(2); expect(e.log.length).toBe(3);
  });
  test('behind the back things within 12 m go up as one; in the picture each has its turn; nobody is lost', () => { for (const [seen, n] of [[true, 4], [false, 2]] as const) { const d = desk({ sees: () => seen }); let did = 0; for (let i = 0; i < 4; i++) d.c.add({ ...drum(20 + i * 5), then: () => did++ }); d.run(3); expect(d.log.length).toBe(n); expect(did).toBe(4); } });
  test('Crash Mode has a fire of its own: nobody waits, nothing is joined', () => { const d = desk({ beat: 0 }); for (let i = 0; i < 6; i++) d.c.add(drum(i)); d.run(1 / 60); expect(d.log.length).toBe(6); });
  test('the same seed gives the same chain', () => { const go = () => { const d = desk(), r = new Rng(3); for (let i = 0; i < 25; i++) d.c.add({ ...drum(r.range(0, 90), r.range(-9, 9)), wait: r.range(0, 1) }); d.run(12); return d.log.map((e) => `${e.t.toFixed(3)} ${e.s.pos.x.toFixed(3)}`); }; expect(go()).toEqual(go()); });
});

describe('in the street', () => {
  test('five drums in a row: each burns until its turn, one after the other, all in the name of whoever hit the first', async () => {
    const k = await kit(), ids = [0, 1, 2, 3, 4].map((i) => k.props.add('barrel', v3(0, 0, -10 - i * 6), 0)); k.vs.place(k.me, v3(0, 0, 0), 0, 25, true); let lit = 0; k.run(3, () => { if (k.booms.length) { k.vs.place(k.me, v3(40, 0, 0), 0, 0, true); lit = Math.max(lit, k.harm.things.burning.size); } });
    expect(k.booms.length).toBe(5); expect(lit).toBeGreaterThan(0); expect(k.booms.every((b) => b.instigator === 1 && b.kind === 'prop')).toBe(true); expect(ids.some((i) => k.props.isStanding(i))).toBe(false); for (let i = 1; i < 5; i++) expect(k.booms[i].t - k.booms[i - 1].t).toBeGreaterThan(CHAIN.beat - 0.001); expect(k.said).toEqual([3, 4, 5]); expect(k.booms.map((b) => b.chain)).toEqual([1, 2, 3, 4, 5]);
  });
  test('a drum that burns already and is hit goes up at once, once', async () => { const k = await kit(); k.props.add('barrel', v3(0, 0, -30), 0); const i = k.props.add('barrel', v3(0, 0, -36), 0); k.vs.place(k.me, v3(60, 0, 0), 0, 0, true); k.harm.blast(v3(0, 0.5, -31), 3, 14, 1); k.run(0.1); k.props.smash(i, v3(0, 0, -20), 1, 1); k.run(2); expect(k.booms.filter((b) => b.kind === 'prop').length).toBe(2); });
  test('a power pole goes over: the arc runs along the line, every fourth pole bangs, and the street lamps round it go out until the next run', async () => {
    const k = await kit(), L = [0, 1, 2, 3, 4].map((i) => k.props.add('stringpole', v3(20, 0, -20 - i * 15), 0)); const lamps = [0, 1, 2].map((i) => k.props.add('lamp', v3(28, 0, -60 - i * 12), 0)); k.props.add('lamp', v3(200, 0, 0), 0); k.props.smash(L[2], v3(9, 0, 0), 1, 1); expect(k.fx.filter((f) => f === 'arc').length).toBe(0); k.run(3);
    expect(k.fx.filter((f) => f === 'arc').length).toBe(12); const box = k.booms.filter((b) => b.look === 'arc'); expect(box.length).toBeGreaterThan(0); expect(box.length).toBeLessThanOrEqual(2); expect(box.every((b) => b.radius <= 5 * CHAIN.grow && b.instigator === 1)).toBe(true); expect([...new Set(k.lamps)].filter((i) => lamps.includes(i)).length).toBe(3); expect(k.lamps).not.toContain(L.length + 3);
  });
  test('in Crash Mode the drums do what they always did', async () => { const k = await kit(); k.view.mode = 'pileup'; k.props.add('barrel', v3(0, 0, -30), 0); k.props.add('barrel', v3(3, 0, -30), 0); k.props.smash(0, v3(9, 0, 0), 1, 1); k.run(0.6); expect(k.booms.length).toBe(2); expect(k.booms[1].t - k.booms[0].t).toBeLessThan(0.25); expect(k.said).toEqual([]); });
});
test('everything stands again: nothing that waited goes up afterwards', async () => { const k = await kit(); for (let i = 0; i < 8; i++) k.props.add('barrel', v3(0, 0, -30 - i * 5), 0); k.vs.place(k.me, v3(40, 0, 0), 0, 0, true); k.harm.blast(v3(0, 0.5, -28), 9, 12, 1); k.run(0.5); expect(k.harm.waiting).toBeGreaterThan(0); k.props.restore(); const n = k.booms.length; k.run(3); expect(k.booms.length).toBe(n); expect(k.props.smashed).toBe(0); });
