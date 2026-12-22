import { expect, test, vi } from 'vitest';
import { buildMap } from '../src/world/world';
import { GLASSHOUSE_FINDS } from '../src/tasks/finds';
import { headingFwd } from '../src/core/math';
vi.setConfig({ testTimeout: 60000 }); // the build machine is often busy

test('every built-in collectible is really there on the map', () => {
  const m = buildMap(), near = (x: number, z: number, r: number, t: RegExp) => m.b.props.some((p) => t.test(p.type) && Math.hypot(p.x - x, p.z - z) <= r);
  expect(new Set(GLASSHOUSE_FINDS.map((c) => c.id)).size).toBe(GLASSHOUSE_FINDS.length);
  for (const c of GLASSHOUSE_FINDS) {
    if (c.kind === 'billboard') expect(near(c.pos.x, c.pos.z, 2, /billboard/), c.id).toBe(true);
    if (c.kind === 'gate') expect(near(c.pos.x, c.pos.z, 6, /fence|gate|barrier/), c.id).toBe(true);
    if (c.kind === 'jump') { const l = m.skyway.lanes.find((q) => Math.hypot(q.pts.at(-1)!.x - c.pos.x, q.pts.at(-1)!.z - c.pos.z) < 4)!; expect(l, c.id).toBeTruthy(); const a = l.pts.at(-2)!, b = l.pts.at(-1)!, f = headingFwd({ x: 0, y: 0, z: 0 }, c.heading!); expect(((b.x - a.x) * f.x + (b.z - a.z) * f.z) / Math.hypot(b.x - a.x, b.z - a.z), 'faces off the end').toBeGreaterThan(0.95); }
  }
});
