import { beforeAll, describe, expect, test, vi } from 'vitest';
import { Events } from '../src/core/events';
import { Layer } from '../src/core/contracts';
import { initRapier, Physics } from '../src/physics/physics';
import { buildMap, type BuiltMap } from '../src/world/world';
import { ring } from '../src/world/districts/ring';
import { hill } from '../src/world/districts/hill';
import { hillData } from '../src/world/districts/hill-data';
import { DAM, RUNWAY, SPILL } from '../src/world/districts/hill-road';
import { LINKS } from '../src/world/districts/plan';
import type { V3 } from '../src/core/types';

vi.setConfig({ testTimeout: 90_000 });
let map: BuiltMap, ph: Physics; const down = { x: 0, y: -1, z: 0 };
beforeAll(async () => { await initRapier(); map = buildMap(1203, [ring, hill]); ph = new Physics(new Events()); map.terrain.colliders(ph); map.b.colliders(ph); ph.step(1 / 60); }, 90_000);
const blocked = (p: V3, h: number, lift = 0.6): string | null => { const c = ph.world.intersectionWithShape({ x: p.x, y: p.y + lift + 0.6, z: p.z }, { x: 0, y: Math.sin(h / 2), z: 0, w: Math.cos(h / 2) }, new ph.R.Cuboid(1, 0.6, 2.2)); if (!c) return null; const r = ph.ref(c.handle), t = c.translation(); return `${r && 'surface' in r ? r.surface : r?.kind} at ${t.x.toFixed(0)},${t.y.toFixed(1)},${t.z.toFixed(0)}`; };

describe('Reservoir Hill', () => {
  test('joins the map at its links', () => { const ids = hill.graph().nodes.map((n) => n.id); for (const l of LINKS.hill) expect(ids).toContain(l); expect(map.graph.problems.filter((p) => !p.includes('cannot be reached'))).toEqual([]); });
  test('every lane has a floor and nothing solid in the way', () => {
    const bad: string[] = [], o = { pos: { x: 0, y: 0, z: 0 }, dir: { x: 0, y: 0, z: 0 } }; for (const l of map.graph.lanes) { if (!l.road.startsWith('hill')) continue; for (let s = 1; s < l.len; s += 3) { map.graph.laneAt(l, s, o); const h = ph.ray({ x: o.pos.x, y: o.pos.y + 2, z: o.pos.z }, down, 6, Layer.WORLD); if (!h || Math.abs(h.point.y - o.pos.y) > 0.45) bad.push(`${l.road} ${o.pos.x.toFixed(0)},${o.pos.z.toFixed(0)} floor ${h ? (h.point.y - o.pos.y).toFixed(2) : 'none'}`); const k = blocked(o.pos, Math.atan2(-o.dir.x, -o.dir.z), 0.9); if (k) bad.push(`${l.road} ${o.pos.x.toFixed(0)},${o.pos.z.toFixed(0)} ${k}`); } } expect(bad.slice(0, 25)).toEqual([]);
  });
  test('spawns stand on the ground', () => { for (const [n, s] of Object.entries(map.b.spawns)) { const h = ph.ray({ x: s.pos.x, y: s.pos.y + 1.5, z: s.pos.z }, down, 4, Layer.WORLD); expect(h, n).toBeTruthy(); expect(Math.abs(h!.point.y - s.pos.y), n).toBeLessThan(0.35); expect(blocked(s.pos, s.heading), n).toBeNull(); } });
  test('the runway is clear all the way to the edge', () => { for (let i = 0; i + 1 < RUNWAY.length; i++) { const a = RUNWAY[i], b = RUNWAY[i + 1], n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 3); for (let k = 0; k < n; k++) { const t = k / n; for (const o of [-3, 0, 3]) expect(blocked({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t + o }, Math.atan2(-(b.x - a.x), -(b.z - a.z)), 0.9), `${i} ${t.toFixed(1)}`).toBeNull(); } } });
  test('the mega jump clears the ring and lands downtown', () => {
    const e = RUNWAY[RUNWAY.length - 1], p = RUNWAY[RUNWAY.length - 2], dx = e.x - p.x, dy = e.y - p.y, dz = e.z - p.z, l = Math.hypot(dx, dy, dz); for (const v of [62, 78]) { let x = e.x, y = e.y, z = e.z, vy = (dy / l) * v; const vx = (dx / l) * v, vz = (dz / l) * v; let over = 0; for (let i = 0; i < 600 && y > 0.5; i++) { x += vx / 60; z += vz / 60; vy -= 19 / 60; y += vy / 60; if (Math.abs(x - 560) < 16) over = Math.max(over, y - map.b.groundY(560, 0)); expect(y > map.b.groundY(x, z) - 0.5 || x < 545, `hits land at ${x.toFixed(0)},${y.toFixed(0)}`).toBe(true); if (x < 545 && y < map.b.groundY(x, z)) break; } expect(over).toBeGreaterThan(9); expect(x).toBeLessThan(530); expect(x).toBeGreaterThan(330); }
  });
  test('the lake holds water, the dam stands, the spillway runs downhill', () => { expect(map.b.groundY(873, -197)).toBeLessThan(DAM.water - 5); expect(map.b.waters.length).toBeGreaterThan(0); for (let a = 0; a < 24; a++) { const t = (a / 24) * Math.PI * 2, x = Math.max(DAM.x, 873 + Math.cos(t) * 86), z = -197 + Math.sin(t) * 102; expect(map.b.groundY(x, z), `${x.toFixed(0)},${z.toFixed(0)}`).toBeGreaterThan(DAM.water); } for (let i = 1; i < SPILL.length; i++) expect(SPILL[i].y).toBeLessThanOrEqual(SPILL[i - 1].y); });
  test('data and budgets', () => { const ids = [...hillData.races, ...hillData.collectibles, ...hillData.landmarks].map((q) => q.id); expect(new Set(ids).size).toBe(ids.length); for (const k of ['billboard', 'gate', 'jump']) expect(hillData.collectibles.filter((c) => c.kind === k).length).toBe(2); expect(map.b.triangles).toBeLessThan(260000); expect(map.b.models.filter((m) => m.name.startsWith('ri_pine')).length).toBeGreaterThan(250); });
});
