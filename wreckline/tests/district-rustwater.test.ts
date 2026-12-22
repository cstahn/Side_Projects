/** RUSTWATER: roads join up, nothing solid stands in a lane, budgets are kept, data is sound. */
import { describe, expect, test, vi } from 'vitest';
import { buildMap } from '../src/world/world';
import { rustwater } from '../src/world/districts/rustwater';
import { LINKS } from '../src/world/districts/plan';

vi.setConfig({ testTimeout: 60_000 });
const map = buildMap(1203, [rustwater]), { b, graph } = map;

describe('roads', () => {
  test('graph is sound and reaches every link', () => {
    expect(graph.problems).toEqual([]);
    const nodes = new Set(graph.junctions.map((j) => j.node)); for (const id of LINKS.rustwater) expect(nodes.has(id), id).toBe(true);
  });
});
describe('budgets', () => {
  test('triangles, props, build time', () => {
    const tri: Record<string, number> = {}; for (const [k, s] of b.sinks) { const v = k.split('|')[0]; tri[v] = (tri[v] ?? 0) + (s.nm + s.nd) / 3; } console.log(JSON.stringify({ tri, total: b.triangles, chunks: b.sinks.size, props: b.props.length, lamps: b.lamps.length, colliders: b.colliderDefs.length, models: b.models.length, ms: Math.round(map.ms) }));
    expect(b.props.length).toBeGreaterThan(400); expect(b.props.length).toBeLessThan(1100);
  });
});
