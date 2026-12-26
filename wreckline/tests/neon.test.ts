/** NEON: letters of glass and light face the street, and lamps keep to their two families. */
import { expect, test } from 'vitest';
import { WorldBuilder } from '../src/world/builder';
import { atNight, boxW, boxWord, canBend, GAS, gasOf, inside, LED, lampFamilies, pipe, placeRng, rimOf, shine, SODIUM, tubes, tubeW } from '../src/world/districts/neon';
import { LETTER } from '../src/world/districts/glasshouse-letters';
import { put } from '../src/world/districts/furniture';

const builder = (): WorldBuilder => { const b = new WorldBuilder(); b.chunkAt(0, 0); return b; };
/** Every triangle built so far looks along -Z, towards somebody in front of the sign. */
const allFront = (b: WorldBuilder): { n: number; bad: number } => {
  const s = (b as any).sink('world'); let bad = 0; const I = [...s.mass.slice(0, s.nm), ...s.det.slice(0, s.nd)] as number[];
  for (let k = 0; k < I.length; k += 3) { const [x0, y0, x1, y1, x2, y2] = [0, 1, 2].flatMap((e) => [s.pos[I[k + e] * 3], s.pos[I[k + e] * 3 + 1]]); if ((x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0) > 1e-9) bad++; } return { n: I.length / 3, bad };
};
test('tubes, box letters, rims and lit boards can be seen from the street', () => {
  for (const draw of [(b: WorldBuilder) => tubes(b, 'THE QUICK BROWN FOX JUMPS, 24 & 7!'.replace(',', ''), 0, 0, 0, 1, GAS.teal.tube), (b: WorldBuilder) => tubes(b, 'NOODLES', 0, 0, 0, 0.5, GAS.red.tube, { up: true }), (b: WorldBuilder) => boxWord(b, 'WE MISSED YOU', 0, 0, 0, 0.5, { ...({} as any), col: 1, col2: 1, layer: 0, kind: 7, gloss: 0, glow: 0.5, seed: 0, us: 1, vs: 1, variant: 'world' }), (b: WorldBuilder) => shine(b, 3, -3, 0, 1, 0, 0xff0000, 0x101010), (b: WorldBuilder) => { for (const l of rimOf(LETTER.B)) pipe(b, inside(l, 0.034).map(([u, v]) => [-u, v] as const), 0, 0.02, 0xff0000); }]) { const b = builder(); draw(b); const q = allFront(b); expect(q.n).toBeGreaterThan(5); expect(q.bad / q.n).toBeLessThan(0.02); /* a very sharp bend may fold one corner over */ }
});
test('a rim runs all the way round, holes too', () => { expect(rimOf(LETTER.I).length).toBe(1); expect(rimOf(LETTER.O).length).toBe(2); expect(rimOf(LETTER.B).length).toBe(3); for (const l of rimOf(LETTER.B)) expect(l[0]).toEqual(l[l.length - 1]); });
test('words have a width, unknown letters are found out', () => { expect(tubeW('NOODLES')).toBeGreaterThan(5); expect(boxW('NOODLES')).toBeGreaterThan(4); expect(canBend('CAKE & PIE')).toBe(true); expect(canBend('5 %')).toBe(false); });
test('white light turns blue or amber at night, strong colours stay', () => { expect(atNight(GAS.magenta.lamp)).toBe(GAS.magenta.lamp); expect(atNight(0xffecd2)).toBe(0xd2e2ff); const w = atNight(0xffd3a0); expect(w >> 16).toBe(255); expect(w & 255).toBeLessThan(0x70); });
test('street lamps follow their street, the same place always gives the same sign', () => {
  const b = builder(); put(b, 'lamp', 0, 0); put(b, 'lamp', 50, 0); put(b, 'vending_machine', 20, 0); lampFamilies(b, 0, 0, (x) => ({ old: x > 25, road: 'meridian' }));
  expect(b.props.map((p) => p.lights?.[0].color)).toEqual([LED, SODIUM, b.props[2].lights![0].color]); expect(b.lamps.length).toBe(3); for (let i = 0; i < 40; i++) expect(gasOf('lumen', placeRng(i * 7, 3))).toBe(gasOf('lumen', placeRng(i * 7, 3)));
});
