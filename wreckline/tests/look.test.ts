/** Promises of the light that can be checked without a graphics card (v0.3): pools with dark between them, and a picture that is made of nothing the player's phone cannot do. */
import { describe, expect, test } from 'vitest';
import { flare, pool } from '../src/render/gfx';
import { HALL_EV, LIGHT } from '../src/render/hall';
import { FINISH, midnight, U } from '../src/render/midnight';

describe('street lamps', () => {
  test('a pool falls off without a step and is nil at its edge', () => { let last = 9; for (let q = 0; q <= 1.0001; q += 0.01) { const a = pool(q); expect(a).toBeLessThanOrEqual(last); if (q) expect(last - a).toBeLessThan(0.06); last = a; } expect(pool(1)).toBe(0); expect(pool(1.5)).toBe(0); });
  test('half way to its edge there is less than a third of the light, so the road between two lamps is dark', () => { expect(pool(0.25) / pool(0)).toBeLessThan(0.32); expect(pool(0.25) / pool(0)).toBeGreaterThan(0.15); /* but never a black hole */ expect(pool(0)).toBeGreaterThan(1); });
  test('point lights are still limited near the lens', () => { expect(flare(20, 0, 2)).toBeLessThan(7); expect(flare(3, 0, 20)).toBe(3); });
});
describe('paint and garage', () => {
  test('car paint is a clear coat over smooth metal: no rough base that lies on the colour like fog', () => { const [, metal, coat, rough] = FINISH.metallic; expect(coat).toBe(1); expect(rough).toBeLessThan(0.3); expect(metal).toBeGreaterThan(0.55); });
  test('light inside the cabins belongs to the garage alone', () => { expect(U.uInside.value).toBe(0); expect(LIGHT.uInside).toBeGreaterThan(0.5); expect(HALL_EV).toBeLessThan(1.3); });
  test('every number the shader of a surface asks for is there', () => { for (const v of ['world', 'road', 'terrain', 'prop', 'pod', 'car'] as const) { const m = midnight(v), src = (m.vertexShader + m.fragmentShader).replace(/\/\*[\s\S]*?\*\//g, ''), names = new Set<string>(); for (const d of src.matchAll(/uniform (?:highp |mediump |lowp )?\w+ ([^;]+);/g)) for (const n of d[1].split(',')) names.add(n.trim().replace(/\[.*$/, '')); expect(names.size).toBeGreaterThan(40); const own = v === 'car' || v === 'pod', missing = [...names].filter((n) => !(n in m.uniforms) && !(!own && /^u(Finish|Cab2?|Piv)$/.test(n)) && !(v !== 'car' && /^u(Part|PaintA|PaintB|State|Char|Rim)$/.test(n))); expect(missing, v).toEqual([]); } });
});
