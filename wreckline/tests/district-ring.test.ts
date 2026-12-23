import { beforeAll, describe, expect, test, vi } from 'vitest';
import { Events } from '../src/core/events';
import { Layer } from '../src/core/contracts';
import { initRapier, Physics } from '../src/physics/physics';
import { buildMap, type BuiltMap } from '../src/world/world';
import { ring, PLAN } from '../src/world/districts/ring';
import { LEGS, legLines, ringGraph } from '../src/world/districts/ring-road';
import { RAMP, ringData } from '../src/world/districts/ring-data';
import { RING } from '../src/world/districts/plan';
import { along, lengthOf } from '../src/world/roads';
import { spot } from '../src/world/districts/ring-kit';
import type { V3 } from '../src/core/types';

vi.setConfig({ testTimeout: 90_000 });
let map: BuiltMap, ph: Physics; const down = { x: 0, y: -1, z: 0 };
beforeAll(async () => { await initRapier(); map = buildMap(1203, [ring]); ph = new Physics(new Events()); map.terrain.colliders(ph); map.b.colliders(ph); ph.step(1 / 60); }, 90_000);
/** Anything solid where a car would be? */
const blocked = (p: V3, h: number, lift = 0.5, half = { x: 1, y: 0.6, z: 2.2 }): string | null => { const c = ph.world.intersectionWithShape({ x: p.x, y: p.y + lift + half.y, z: p.z }, { x: 0, y: Math.sin(h / 2), z: 0, w: Math.cos(h / 2) }, new ph.R.Cuboid(half.x, half.y, half.z)); if (!c) return null; const r = ph.ref(c.handle), t = c.translation(); return `${r && 'surface' in r ? r.surface : r?.kind} at ${t.x.toFixed(0)},${t.y.toFixed(1)},${t.z.toFixed(0)}`; };

describe('the Wreckline', () => {
  test('one closed smooth loop through the eight nodes, no bend tighter than 200 m', () => {
    const P = legLines(5).flatMap((l) => l.slice(0, -1)), n = P.length; let L = 0, tight = Infinity; for (let i = 0; i < n; i++) { const a = P[(i + n - 6) % n], b = P[i], c = P[(i + 6) % n]; L += Math.hypot(P[(i + 1) % n].x - b.x, P[(i + 1) % n].z - b.z); const t = Math.abs(Math.atan2((b.x - a.x) * (c.z - b.z) - (b.z - a.z) * (c.x - b.x), (b.x - a.x) * (c.x - b.x) + (b.z - a.z) * (c.z - b.z))); tight = Math.min(tight, 30 / Math.max(t, 1e-6)); }
    expect(L).toBeGreaterThan(3000); expect(L).toBeLessThan(3800); expect(tight).toBeGreaterThan(200); for (const q of RING) expect(P.some((p) => Math.hypot(p.x - q.x, p.z - q.z) < 1 && Math.abs(p.y - q.y) < 0.1), q.id).toBe(true);
  });
  test('no slope steeper than 8.5 %', () => { for (const l of legLines(6)) for (let i = 1; i < l.length; i++) expect(Math.abs(l[i].y - l[i - 1].y) / Math.hypot(l[i].x - l[i - 1].x, l[i].z - l[i - 1].z)).toBeLessThan(0.085); });
  test('graph: every leg between its nodes, only the expected remark', () => { expect(ringGraph().roads.length).toBe(8); expect(map.graph.problems.filter((p) => !p.includes('cannot be reached'))).toEqual([]); });
  test('every lane has a floor at road height and nothing solid in the way', () => {
    const bad: string[] = [], o = { pos: { x: 0, y: 0, z: 0 }, dir: { x: 0, y: 0, z: 0 } };
    for (const l of map.graph.lanes) for (let s = 1; s < l.len; s += 5) { map.graph.laneAt(l, s, o); const h = ph.ray({ x: o.pos.x, y: o.pos.y + 2, z: o.pos.z }, down, 6, Layer.WORLD); if (!h || Math.abs(h.point.y - o.pos.y) > 0.36) bad.push(`${l.road} ${o.pos.x.toFixed(0)},${o.pos.z.toFixed(0)} floor ${h ? (h.point.y - o.pos.y).toFixed(2) : 'none'}`); const k = blocked(o.pos, Math.atan2(-o.dir.x, -o.dir.z)); if (k) bad.push(`${l.road} ${o.pos.x.toFixed(0)},${o.pos.z.toFixed(0)} ${k}`); }
    expect(bad.slice(0, 20)).toEqual([]);
  });
  test('breakable things stay out of the lanes', () => { const bad: string[] = []; for (const p of map.b.props) { const n = map.graph.nearestLane(p, 3, undefined, true); if (n && n.dist < 1.5 && Math.abs(n.lane.pts[0].y - p.y) < 30) { const y = map.b.groundY(p.x, p.z); void y; bad.push(`${p.type} ${p.x.toFixed(0)},${p.z.toFixed(0)} ${n.dist.toFixed(1)} from ${n.lane.road}`); } } expect(bad.filter((b) => !/bus_shelter|bollard/.test(b))).toEqual([]); });
  test('sides are closed except at the marked breaks', () => {
    let open = 0, all = 0; for (const s of map.graph.segments) { const L = lengthOf(s.pts), t = PLAN[s.road].tunnel; for (let q = 40; q < L - 20; q += 4) for (const k of [-1, 1]) { if (t && q > t[0] - 6 && q < t[1] + 6) continue; const a = spot(s.pts, q, k * (s.halfWidth - 2)), h = ph.ray({ x: a.x, y: a.y + 0.7, z: a.z }, { x: a.rx * k, y: 0, z: a.rz * k }, 4, Layer.WORLD); all++; if (!h) open++; } } expect(open / all).toBeLessThan(0.24); expect(open / all).toBeGreaterThan(0.04);
  });
  test('the tunnel is open from end to end, has a roof and a hill on top', () => {
    const s = map.graph.segments.find((q) => q.road === 'ring-hillcut')!, [a, z] = PLAN['ring-hillcut'].tunnel!; for (let q = a - 10; q < z + 10; q += 3) for (const o of [-11, -4, 4, 11]) { const c = spot(s.pts, q, o); expect(blocked(c, c.h, 0.6, { x: 1.2, y: 1.6, z: 2 }), `${q} ${o}`).toBeNull(); }
    for (let q = a + 6; q < z - 6; q += 12) { const c = spot(s.pts, q), up = ph.ray({ x: c.x, y: c.y + 2, z: c.z }, { x: 0, y: 1, z: 0 }, 30, Layer.WORLD); expect(up && up.dist > 5 && up.dist < 8).toBeTruthy(); const top = ph.ray({ x: c.x, y: c.y + 60, z: c.z }, down, 80, Layer.WORLD); expect(top!.point.y - c.y, `${q}`).toBeGreaterThan(8.5); }
  });
  test('service roads can be driven', () => { for (const r of map.skyway.segments) if (!r.road.startsWith('wild-')) for (let q = 2; q < r.len - 2; q += 4) { const { p, d } = along(r.pts, q), y = map.b.groundY(p.x, p.z), h = ph.ray({ x: p.x, y: y + 3, z: p.z }, down, 6, Layer.WORLD); expect(h, `${r.road} ${q}`).toBeTruthy(); expect(Math.abs(y - p.y), `${r.road} ${q.toFixed(0)} at ${p.x.toFixed(0)},${p.z.toFixed(0)}`).toBeLessThan(1.6); expect(blocked({ x: p.x, y: h!.point.y, z: p.z }, Math.atan2(-d.x, -d.z), 0.7), `${r.road} ${q.toFixed(0)}`).toBeNull(); } });
  test('budgets', () => { const st = map.b.triangles; expect(st).toBeLessThan(160000); expect(map.b.props.length).toBeGreaterThan(400); expect(map.b.props.length).toBeLessThan(2600); /* 9 wild tracks with 100 to 260 things each: 2411 measured, all drawn in one call per pass */ expect(map.b.lamps.length).toBeLessThan(1500); /* lamps cost memory only: most are fireflies and moonlight */ });
});
describe('data', () => {
  test('ids are unique and places are on the road', () => { const d = ringData, ids = [...d.sites, ...d.races, ...d.collectibles, ...d.landmarks].map((q) => q.id); expect(new Set(ids).size).toBe(ids.length); for (const r of d.races) for (const c of r.checkpoints) expect(map.graph.nearestLane({ x: c.x, y: c.y ?? map.b.groundY(c.x, c.z), z: c.z }, 16), `${r.id} ${c.name}`).toBeTruthy(); expect(d.landmarks.length).toBeGreaterThanOrEqual(4); });
  test('Rush Hour: the line is free of walls', () => { const s = ringData.sites[0]; for (let i = 0; i + 1 < s.line.length; i++) { const a = s.line[i], b = s.line[i + 1], n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 3); for (let k = 0; k < n; k++) { const t = k / n, x = a.x + (b.x - a.x) * t, z = a.z + (b.z - a.z) * t, ya = a.y ?? map.b.groundY(a.x, a.z), yb = b.y ?? map.b.groundY(b.x, b.z); expect(blocked({ x, y: Math.max(ya + (yb - ya) * t, map.b.groundY(x, z)), z }, Math.atan2(-(b.x - a.x), -(b.z - a.z)), 0.9), `${i} ${t}`).toBeNull(); } } expect(RAMP.leg).toBe(LEGS[6].id); });
});
