/** Glasshouse alone: finds stand where the data says (more to come with the outer streets). */
import { beforeAll, describe, expect, test, vi } from 'vitest';
import { headingFwd } from '../src/core/math';
import { glasshouse } from '../src/world/districts/glasshouse';
import { buildMap, type BuiltMap } from '../src/world/world';

vi.setConfig({ testTimeout: 120_000, hookTimeout: 120_000 });
let m: BuiltMap; beforeAll(() => { m = buildMap(1203, [glasshouse]); });
const near = (x: number, z: number, r: number, t: RegExp) => m.b.props.some((p) => t.test(p.type) && Math.hypot(p.x - x, p.z - z) <= r);

describe('data', () => {
  /** These are in saves. Taking one away or renaming it robs somebody of a find. */
  const SAVED = ['bb-glass-01', 'bb-glass-02', 'bb-glass-03', 'bb-glass-04', 'gate-glass-01', 'gate-glass-02', 'gate-glass-03', 'gate-glass-04', 'gate-glass-05', 'jump-glass-01'];
  test('ids: none twice, none of the saved ones lost', () => { const ids = glasshouse.data!.collectibles.map((c) => c.id); expect(new Set(ids).size).toBe(ids.length); expect(ids).toEqual(expect.arrayContaining(SAVED)); });
  test('every find is really there on the map', () => {
    for (const c of glasshouse.data!.collectibles) {
      if (c.kind === 'billboard') expect(near(c.pos.x, c.pos.z, 2, /billboard/), c.id).toBe(true);
      if (c.kind === 'gate') expect(near(c.pos.x, c.pos.z, 6, /gate|fence|barrier/), c.id).toBe(true);
      if (c.id === 'jump-glass-01') { const l = m.skyway.lanes.find((q) => Math.hypot(q.pts.at(-1)!.x - c.pos.x, q.pts.at(-1)!.z - c.pos.z) < 14)!; expect(l, c.id).toBeTruthy(); const a = l.pts.at(-2)!, b = l.pts.at(-1)!, f = headingFwd({ x: 0, y: 0, z: 0 }, c.heading!); expect(((b.x - a.x) * f.x + (b.z - a.z) * f.z) / Math.hypot(b.x - a.x, b.z - a.z)).toBeGreaterThan(0.95); }
    }
  });
});
