import { describe, expect, test } from 'vitest';
import { buildLaneGraph, graphLanes, minRadius, type RoadGraphDef } from '../src/world/lanes';

/** 3x3 city blocks, 4x4 nodes, 150 m apart, all with lights, plus awkward extras used only here. */
export function cityGrid(n = 4, gap = 150, lanes = 2): RoadGraphDef {
  const nodes = [], roads = [];
  for (let i = 0; i < n; i++) for (let k = 0; k < n; k++) nodes.push({ id: `n${i}_${k}`, x: i * gap, z: k * gap, signal: true });
  for (let i = 0; i < n; i++) {
    roads.push({ id: `av${i}`, name: `Avenue ${i}`, district: 'glasshouse' as const, lanes, path: Array.from({ length: n }, (_, k) => `n${i}_${k}`) });
    roads.push({ id: `st${i}`, name: `Street ${i}`, district: 'glasshouse' as const, lanes, path: Array.from({ length: n }, (_, k) => `n${k}_${i}`) });
  }
  return { nodes, roads };
}
export const awkward: RoadGraphDef = {
  nodes: [
    { id: 'a', x: 0, z: 0, signal: true }, { id: 'b', x: 200, z: 0, signal: true }, { id: 'c', x: 200, z: 200 }, { id: 'd', x: 0, z: 200, signal: 7 },
    { id: 'e', x: 100, z: -150 }, { id: 'end', x: -160, z: 40 }, { id: 'j', x: 340, z: 60 },
  ],
  roads: [
    { id: 'ring', name: 'Ring', district: 'candy', lanes: 2, loop: true, path: ['a', 'b', { x: 230, z: 100, y: 4 }, 'c', 'd'], speed: 22 },
    { id: 'diag', name: 'Diagonal', district: 'candy', lanes: 1, path: ['a', 'c'], laneWidth: 4.5 },
    { id: 'peak', name: 'Peak Way', district: 'redrock', lanes: 2, path: ['a', { x: 20, z: -120 }, 'e'] },
    { id: 'peak2', name: 'Peak Drop', district: 'redrock', lanes: 1, path: ['e', { x: 190, z: -110 }, 'b'] },
    { id: 'stub', name: 'Dead End', district: 'rustwater', lanes: 1, path: ['d', { x: -90, z: 150 }, 'end'] },
    { id: 'one', name: 'One Way', district: 'rustwater', lanes: 2, oneWay: true, curve: 'arc', radius: 30, path: ['b', { x: 340, z: 0 }, 'j'] },
    { id: 'two', name: 'One Way Back', district: 'rustwater', lanes: 2, oneWay: true, curve: 'arc', path: ['j', { x: 340, z: 200 }, 'c'] },
  ],
};

describe('lane graph', () => {
  for (const [name, def] of [['city grid', cityGrid()], ['awkward map', awkward]] as const) {
    const g = buildLaneGraph(def), L = g.lanes;
    test(`${name}: no problems, everything connected both ways`, () => {
      expect(g.problems).toEqual([]);
      for (const l of L) expect(l.next.length).toBeGreaterThan(0);
      expect(g.reachable(0).every((x) => x === 1)).toBe(true); expect(g.reachable(0, true).every((x) => x === 1)).toBe(true);
    });
    test(`${name}: lanes join without a gap or a kink`, () => {
      const p = { pos: { x: 0, y: 0, z: 0 }, dir: { x: 0, y: 0, z: 0 } }, q = { pos: { x: 0, y: 0, z: 0 }, dir: { x: 0, y: 0, z: 0 } };
      for (const l of L) for (const n of l.next) {
        g.laneAt(l, l.len, p); g.laneAt(L[n], 0, q);
        expect(Math.hypot(p.pos.x - q.pos.x, p.pos.y - q.pos.y, p.pos.z - q.pos.z)).toBeLessThan(0.05);
        expect((p.dir.x * q.dir.x + p.dir.z * q.dir.z)).toBeGreaterThan(0.93);
      }
      for (const l of L) if (l.kind === 'turn' && l.turn !== 'uturn') expect(minRadius(l.pts), `${l.road} ${l.turn}`).toBeGreaterThan(4.5);
    });
    test(`${name}: the arc table is right`, () => {
      for (const l of L) { expect(l.cum.length).toBe(l.pts.length); expect(l.len).toBeCloseTo(l.cum.at(-1)!, 6); for (let i = 1; i < l.cum.length; i++) expect(l.cum[i]).toBeGreaterThan(l.cum[i - 1]); }
    });
    test(`${name}: nearestLane agrees with brute force`, () => {
      const o = { pos: { x: 0, y: 0, z: 0 }, dir: { x: 0, y: 0, z: 0 } }; let seed = 1; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
      for (let k = 0; k < 60; k++) {
        const b = g.bounds, p = { x: b.minX - 20 + rnd() * (b.maxX - b.minX + 40), y: 0, z: b.minZ - 20 + rnd() * (b.maxZ - b.minZ + 40) };
        let best = 1e9; for (const l of L) for (let s = 0; s <= l.len; s += 0.5) { g.laneAt(l, s, o); best = Math.min(best, Math.hypot(o.pos.x - p.x, (o.pos.y - p.y) * 0.7, o.pos.z - p.z)); }
        const n = g.nearestLane(p, 60);
        if (best > 60) expect(n).toBeNull(); else { g.laneAt(n!.lane, n!.s, o); expect(Math.abs(Math.hypot(o.pos.x - p.x, (o.pos.y - p.y) * 0.7, o.pos.z - p.z) - best)).toBeLessThan(0.3); }
      }
    }, 30_000);
  }
  const g = buildLaneGraph(cityGrid());
  test('traffic keeps right and neighbours are mutual', () => {
    for (const l of g.lanes) {
      if (l.right >= 0) { expect(g.lanes[l.right].left).toBe(l.id); const a = l.pts[0], b = l.pts[1], r = g.lanes[l.right].pts[0]; const dx = b.x - a.x, dz = b.z - a.z; expect(-dz * (r.x - a.x) + dx * (r.z - a.z)).toBeGreaterThan(0); }
    }
    const up = g.nearestLane({ x: 150 + 2, y: 0, z: 225 })!, down = g.nearestLane({ x: 150 - 2, y: 0, z: 225 })!; // right of the middle of an avenue
    expect(up.lane.pts[0].z).toBeGreaterThan(up.lane.pts.at(-1)!.z); expect(down.lane.pts[0].z).toBeLessThan(down.lane.pts.at(-1)!.z);
  });
  test('each junction: only one phase moves, every phase gets its turn, conflicts are mutual', () => {
    const j = g.junctions.find((x) => x.arms.length === 4)!; expect(j.phases).toBe(2); const seen = new Set<string>();
    for (let t = 0; t < 60; t += 0.1) { g.tick(0.1); const s = [0, 1].map((p) => g.signal(j.signal, p)); expect(s.filter((x) => x !== 'stop').length).toBeLessThan(2); s.forEach((x, i) => seen.add(i + x)); }
    expect(seen.size).toBe(6);
    for (const t of j.turns) for (const c of g.lanes[t].conflicts) expect(g.lanes[c.lane].conflicts.some((x) => x.lane === t)).toBe(true);
    expect(j.turns.length).toBe(16); // 2 straight + 1 left + 1 right from each of 4 arms
  });
  test('path: found, connected, and turned into a smooth line', () => {
    const a = g.nearestLane({ x: 2, y: 0, z: 60 })!, b = g.nearestLane({ x: 450 - 6, y: 0, z: 380 })!, p = g.path(a.lane.id, b.lane.id)!;
    expect(p.ids[0]).toBe(a.lane.id); expect(p.ids.at(-1)).toBe(b.lane.id); expect(p.length).toBeLessThan(1500);
    for (let i = 1; i < p.ids.length; i++) { const l = g.lanes[p.ids[i - 1]]; expect([...l.next, l.left, l.right]).toContain(p.ids[i]); }
    const line = g.pathPoints(p.ids, 6); for (let i = 1; i < line.length; i++) expect(Math.hypot(line[i].x - line[i - 1].x, line[i].z - line[i - 1].z)).toBeLessThan(11);
  });
  test('resetPoint picks the lane that matches the heading', () => {
    const p = { x: 151, y: 0, z: 225 }; expect(Math.abs(g.resetPoint(p, 0).heading)).toBeLessThan(0.1); expect(Math.abs(g.resetPoint(p, Math.PI).heading)).toBeGreaterThan(3);
  });
  test('plain lanes without the extra fields still work', () => {
    const plain = g.lanes.map((l) => ({ id: l.id, road: l.road, pts: l.pts, len: l.len, cum: l.cum, speed: l.speed, next: l.next, left: l.left, right: l.right, signal: l.signal, signalPhase: l.signalPhase }));
    const x = graphLanes(plain); expect(x.filter((l) => l.kind === 'turn').length).toBe(g.lanes.filter((l) => l.kind === 'turn').length); expect(x.some((l) => l.conflicts.length)).toBe(true);
  });
  test('a 2 km map with 144 junctions builds fast', () => { let best = 1e9; for (let i = 0; i < 3; i++) { const t = performance.now(); buildLaneGraph(cityGrid(12, 170)); best = Math.min(best, performance.now() - t); } console.log(`2 km map: ${best.toFixed(0)} ms`); expect(best).toBeLessThan(2500); }, 30_000);
});
