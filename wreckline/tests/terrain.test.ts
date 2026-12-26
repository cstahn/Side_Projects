import { beforeAll, describe, expect, test, vi } from 'vitest';
import { Events } from '../src/core/events';
import { Layer } from '../src/core/contracts';
import { initRapier, Physics } from '../src/physics/physics';
import { buildLaneGraph, type LaneGraph } from '../src/world/lanes';
import { rect, WorldBuilder } from '../src/world/builder';
import { Terrain } from '../src/world/terrain';
import { baseHeight } from '../src/world/districts/plan';

vi.setConfig({ testTimeout: 60_000 });
const district = 'redrock' as const;
let g: LaneGraph, t: Terrain, ph: Physics;
const up = (x: number, z: number, d: number) => baseHeight(x, z) + d;
const down = { x: 0, y: -1, z: 0 };
beforeAll(async () => {
  await initRapier();
  g = buildLaneGraph({ nodes: [{ id: 'a', x: -300, z: -600, y: up(-300, -600, 1) }, { id: 'b', x: 0, z: -600, y: up(0, -600, 1.5) }, { id: 'c', x: 300, z: -560, y: up(300, -560, -4) }, { id: 'd', x: 0, z: -400, y: up(0, -400, 1) }, { id: 'h0', x: 100, z: 100, y: 12 }, { id: 'h1', x: 340, z: 100, y: 12 }], roads: [
    { id: 'canyon', name: 'c', district, path: ['a', { x: -150, z: -640, y: up(-150, -640, -7) }, 'b', { x: 150, z: -620, y: up(150, -620, -3) }, 'c'], lanes: 2, bank: 0.1 }, { id: 'down', name: 'd', district, path: ['b', 'd'], lanes: 1 },
    { id: 'high', name: 'h', district, path: ['h0', 'h1'], lanes: 1 },
  ] });
  t = new Terrain([g]); t.floor(rect(-100, 200, 100, 300), 3); t.pad(rect(-400, 0, -300, 60), 9); t.shape((x, z, y) => (Math.hypot(x + 600, z - 100) < 60 ? y - 9 : y)); t.path([{ x: 400, y: 5, z: 200 }, { x: 500, y: 9, z: 260 }], 5, { surf: 'dirt' }); t.compute();
  ph = new Physics(new Events()); t.colliders(ph); ph.step(1 / 60);
}, 60_000);

describe('terrain', () => {
  test('land carries every road over its full width, banking included', () => {
    const bad: string[] = []; for (const s of g.segments) { if (s.road === 'high') continue; for (const p of s.pts) { const y = t.groundY(p.x, p.z); if (Math.abs(y - p.y) > 0.25) bad.push(`${s.road} ${p.x.toFixed(0)},${p.z.toFixed(0)} road ${p.y.toFixed(2)} land ${y.toFixed(2)}`); } }
    for (const l of g.lanes) if (l.road !== 'high' && l.kind === 'road') for (const p of l.pts) { const y = t.groundY(p.x, p.z); if (Math.abs(y - p.y) > 0.3) bad.push(`lane ${l.road} ${p.x.toFixed(0)},${p.z.toFixed(0)} ${(y - p.y).toFixed(2)}`); } expect(bad).toEqual([]);
  });
  test('a road high above the land is a bridge', () => { expect(t.groundY(220, 100)).toBeLessThan(2); const s = g.segments.find((q) => q.road === 'high')!, r = t.raisedRanges(s); expect(r.length).toBe(1); expect(r[0][1] - r[0][0]).toBeGreaterThan(s.len * 0.9); expect(t.raisedRanges(g.segments[0])).toEqual([]); });
  test('banked bends lean outward side up', () => { let most = 0; for (const s of g.segments) for (const p of s.pts as { b?: number }[]) most = Math.max(most, Math.abs(p.b ?? 0)); expect(most).toBeGreaterThan(0.03); expect(most).toBeLessThanOrEqual(0.1001); });
  test('land far from roads is the base height', () => { for (const [x, z] of [[800, 0], [-700, -500], [600, 700]]) expect(Math.abs(t.groundY(x, z) - baseHeight(x, z))).toBeLessThan(0.6); });
  test('pads, shapes, tracks and floors', () => { expect(t.groundY(-350, 30)).toBeCloseTo(9, 1); expect(t.groundY(-600, 100)).toBeCloseTo(baseHeight(-600, 100) - 9, 1); expect(t.groundY(450, 230)).toBeCloseTo(7, 0); expect(t.surfaceAt(450, 230)).toBe('dirt'); expect(t.groundY(0, 250)).toBeCloseTo(3, 1); expect(t.solidAt(0, 250)).toBe(false); expect(ph.ray({ x: 0, y: 50, z: 250 }, down, 200, Layer.WORLD)).toBeNull(); });
  test('the collider is exactly what groundY says', () => { let worst = 0, n = 0; for (let x = -1100; x < 1100; x += 23.7) for (let z = -1100; z < 1100; z += 19.3) { if (!t.solidAt(x, z)) continue; const h = ph.ray({ x, y: 400, z }, down, 900, Layer.WORLD); expect(h, `${x},${z}`).toBeTruthy(); worst = Math.max(worst, Math.abs(h!.point.y - t.groundY(x, z))); n++; } expect(n).toBeGreaterThan(8000); expect(worst).toBeLessThan(0.02); });
  test('no steps between chunks or levels: the drawn land follows groundY', () => {
    t.meshes({ material: () => ({}) } as any); let worst = 0, tris = 0; for (const c of t.chunks) { const f = t.chunkGeometry(c.cx, c.cz, 0, 0)!.geometry, p = f.attributes.position, ix = f.index!; tris += ix.count / 3; for (let i = 0; i < ix.count; i++) { const k = ix.getX(i), d = t.groundY(p.getX(k), p.getZ(k)) - p.getY(k); if (d < 1) worst = Math.max(worst, Math.abs(d)); } } expect(worst).toBeLessThan(0.15); expect(t.chunks.length).toBeLessThan(200); expect(tris).toBeGreaterThan(100000);
  });
  test('fast enough', () => { let s = 0; const c = process.cpuUsage(); for (let i = 0; i < 1e6; i++) s += t.groundY((i * 7.3) % 900, (i * 3.7) % 900); expect(s).not.toBe(0); expect(process.cpuUsage(c).user / 1000).toBeLessThan(400); console.log('terrain', JSON.stringify(t.stats)); expect(t.stats.ms).toBeLessThan(3000); });
  test('builder: ground falls through to the land, patches win where declared', () => { const b = new WorldBuilder(); b.terrain = t; b.ground(rect(-20, -20, 20, 20), 1.5); b.ground(rect(-820, -600, -800, -580), -3, true); expect(b.groundY(0, 0)).toBe(1.5); expect(b.groundY(100, 300)).toBeCloseTo(t.groundY(100, 300)); b.bakeGround(); expect(b.groundY(0, 0)).toBe(1.5); expect(b.groundY(-810, -590)).toBe(-3); expect(b.groundY(300, 300)).toBeCloseTo(t.groundY(300, 300)); });
});
