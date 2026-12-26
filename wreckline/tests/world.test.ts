import { beforeAll, describe, expect, test, vi } from 'vitest';
import { Events } from '../src/core/events';
import { Layer } from '../src/core/contracts';
import { initRapier, Physics } from '../src/physics/physics';
import { buildMap, World, type BuiltMap } from '../src/world/world';
import { AREA, glasshouse, slipLine } from '../src/world/districts/glasshouse';
import { MINE } from '../src/world/districts/glasshouse-plan';
import { ring } from '../src/world/districts/ring';
import { along, lengthOf } from '../src/world/roads';
import type { V3 } from '../src/core/types';

vi.setConfig({ testTimeout: 60_000 });
let map: BuiltMap, ph: Physics;
beforeAll(async () => { await initRapier(); map = buildMap(1203, [glasshouse, ring]); ph = new Physics(new Events()); map.terrain.colliders(ph); map.b.colliders(ph); ph.step(1 / 60); }, 60_000);

const down = { x: 0, y: -1, z: 0 };
/** Does a car-sized box (2 x 1.3 x 4.4 m, floating 0.45 m above y) touch anything solid here? */
function blocked(p: V3, heading: number, half = { x: 1, y: 0.65, z: 2.2 }, lift = 0.45): string | null {
  const s = new ph.R.Cuboid(half.x, half.y, half.z), c = ph.world.intersectionWithShape({ x: p.x, y: p.y + lift + half.y, z: p.z }, { x: 0, y: Math.sin(heading / 2), z: 0, w: Math.cos(heading / 2) }, s);
  if (!c) return null; const r = ph.ref(c.handle), t = c.translation(); return `${r && 'surface' in r ? r.surface : r?.kind} at ${t.x.toFixed(1)}, ${t.y.toFixed(1)}, ${t.z.toFixed(1)}`;
}
/** Drive a box along points on the ground and list everything solid in the way. */
function sweep(pts: V3[], onGround = true): string[] {
  const out: string[] = [], L = lengthOf(pts); for (let s = 0; s <= L; s += 1.5) { const { p, d } = along(pts, s), y = onGround ? map.b.groundY(p.x, p.z) : p.y, hit = blocked({ x: p.x, y, z: p.z }, Math.atan2(-d.x, -d.z)); if (hit) out.push(`(${p.x.toFixed(0)}, ${p.z.toFixed(0)}): ${hit}`); } return out;
}

describe('ground', () => {
  test('no holes anywhere inside the map', () => {
    const holes: string[] = []; for (let x = AREA.minX + 1.31; x < AREA.maxX; x += 7.03) for (let z = AREA.minZ + 1.17; z < AREA.maxZ; z += 7.07) { const h = ph.ray({ x, y: 200, z }, down, 400, Layer.WORLD); if (!h || h.point.y < -0.05) holes.push(`${x},${z}`); } expect(holes).toEqual([]);
  });
  test('groundY matches what a car stands on', () => {
    const bad: string[] = []; let n = 0; for (let x = AREA.minX + 2; x < AREA.maxX - 2; x += 5.3) for (let z = AREA.minZ + 2; z < AREA.maxZ - 2; z += 5.3) {
      const y = map.b.groundY(x, z); if ([[1, 0], [-1, 0], [0, 1], [0, -1], [2, 0], [-2, 0], [0, 2], [0, -2]].some(([a, c]) => Math.abs(map.b.groundY(x + a, z + c) - y) > 0.1)) continue; // kerbs
      const h = ph.ray({ x, y: y + 0.6, z }, down, 3, Layer.WORLD); if (!h || h.dist < 0.01) continue; /* inside a wall */ n++; if (Math.abs(h.point.y - y) > 0.06) bad.push(`${x.toFixed(0)},${z.toFixed(0)}: ${y.toFixed(2)} vs ${h.point.y.toFixed(2)}`);
    } expect(n).toBeGreaterThan(3000); expect(bad).toEqual([]);
  });
  test('groundY is fast (processor time, a million calls)', () => { const c = process.cpuUsage(); let s = 0; for (let i = 0; i < 1e6; i++) s += map.b.groundY((i * 7.3) % 240, (i * 3.7) % 180); expect(s).toBeGreaterThan(0); expect(process.cpuUsage(c).user / 1000).toBeLessThan(400); });
  test('spawn points stand on something with room for a car', () => {
    for (const [n, s] of Object.entries(map.b.spawns)) { const h = ph.ray({ x: s.pos.x, y: s.pos.y + 1, z: s.pos.z }, down, 3, Layer.WORLD); expect(h, n).toBeTruthy(); expect(Math.abs(h!.point.y - s.pos.y), n).toBeLessThan(0.3); expect(blocked({ ...s.pos }, s.heading), n).toBeNull(); }
  });
});

describe('roads', () => {
  test('the lane graph has no problems', () => expect(map.graph.problems).toEqual([]));
  test('every lane is free of solid things and lies on the ground', () => {
    const bad: string[] = [], o = { pos: { x: 0, y: 0, z: 0 }, dir: { x: 0, y: 0, z: 0 } };
    for (const l of map.graph.lanes) if (MINE.has(l.road)) for (let s = 0; s <= l.len; s += 2) { map.graph.laneAt(l, s, o); const h = blocked(o.pos, Math.atan2(-o.dir.x, -o.dir.z)); if (h) bad.push(`${l.road} ${l.id} (${o.pos.x.toFixed(0)}, ${o.pos.z.toFixed(0)}): ${h}`); if (Math.abs(map.b.groundY(o.pos.x, o.pos.z) - o.pos.y) > 0.2) bad.push(`${l.road} ${l.id} off ground at ${o.pos.x.toFixed(0)}, ${o.pos.z.toFixed(0)}`); }
    expect(bad).toEqual([]);
  });
  test('breakable things stay out of the traffic lanes', () => {
    const bad: string[] = []; const size: Record<string, number> = { cone: 0.3, barrier: 0.8, barrel: 0.4, crate: 0.6, sign_arrow: 0.8 };
    for (const p of map.b.props) { if (Math.abs(p.y) > 1 || p.x < AREA.minX || p.x > AREA.maxX || p.z < AREA.minZ || p.z > AREA.maxZ) continue; const n = map.graph.nearestLane(p, 4, undefined, true); if (n && n.dist < 1.1 + (size[p.type] ?? 0.4)) bad.push(`${p.type} ${p.x.toFixed(1)}, ${p.z.toFixed(1)} is ${n.dist.toFixed(1)} m from ${n.lane.road}`); } expect(bad).toEqual([]);
  });
});

describe('ways through and jumps', () => {
  const P = (...a: [number, number][]) => a.map(([x, z]) => ({ x, y: 0, z }));
  test('alley', () => expect(sweep(P([0, 54], [-58, 54], [-80, 64], [-142, 64]))).toEqual([]));
  test('plaza diagonal', () => expect(sweep(P([-4, -4], [-19, -20], [-69, -94], [-74, -108]))).toEqual([]));
  test('car park at street level', () => expect(sweep(P([0, 54], [150, 54]))).toEqual([]));
  test('site, gate to gate and out to the north', () => { expect(sweep(P([0, -34], [80, -36], [100, -44]))).toEqual([]); expect(sweep(P([94, -10], [94, -110]))).toEqual([]); });
  test('car park ramp is a clean run', () => { const y = (z: number) => 0.14 + (8.55 - 0.14) * ((91 - z) / (91 - 17.2)); const pts: V3[] = [{ x: 94, y: 0.14, z: 104 }, { x: 94, y: 0.14, z: 93 }]; for (let z = 88; z >= 19; z -= 6) pts.push({ x: 94, y: y(z) + 0.25, z }); expect(sweep(pts, false)).toEqual([]); });
  test('ramp up to the Skyway and along to the broken end', () => { const s = slipLine().map((p) => ({ ...p, y: p.y + 0.2 })); expect(sweep(s, false)).toEqual([]); for (let q = 2; q < lengthOf(s) - 1; q += 3) { const { p } = along(s, q), h = ph.ray({ x: p.x, y: p.y + 1.5, z: p.z }, down, 3, Layer.WORLD); expect(h, `deck at ${p.x.toFixed(0)}, ${p.z.toFixed(0)}`).toBeTruthy(); expect(Math.abs(h!.point.y - (p.y - 0.2))).toBeLessThan(0.12); } });
  test('from the slip road onto the closed motorway and to both ends', () => { const y = 8.7; expect(sweep([{ x: -92, y, z: 211 }, { x: -80, y, z: 213 }, { x: -62, y, z: 222 }, { x: -30, y, z: 226 }, { x: 90, y, z: 228.2 }], false)).toEqual([]); expect(sweep([{ x: -80, y, z: 224 }, { x: -154, y, z: 226 }], false)).toEqual([]); });
  test('car park: from the ramp to both decks', () => { expect(sweep([{ x: 94, y: 4.0, z: 59.6 }, { x: 80, y: 4.0, z: 59.6 }, { x: 80, y: 4.0, z: 30 }], false)).toEqual([]); expect(sweep([{ x: 94, y: 7.75, z: 26.8 }, { x: 107, y: 7.75, z: 26.8 }, { x: 107, y: 7.75, z: 80 }], false)).toEqual([]); });
  /** Free flight of a point car. Returns where it lands. */
  const fly = (p: V3, dir: V3, v: number): V3 | string => { const q = { ...p }, w = { x: dir.x * v, y: dir.y * v, z: dir.z * v }; for (let i = 0; i < 400; i++) { w.y -= 19 / 60; q.x += w.x / 60; q.y += w.y / 60; q.z += w.z / 60; if (i > 3) { if (q.y - 0.3 <= map.b.groundY(q.x, q.z)) return q; const b = blocked({ x: q.x, y: q.y - 0.4, z: q.z }, Math.atan2(-w.x, -w.z)); if (b) return b; } } return 'never lands'; };
  test.each([18, 28, 38, 50, 62, 78])('Skyway jump at %i m/s lands on the avenue', (v) => { const s = slipLine(), e = s[s.length - 1], f = s[s.length - 3], l = Math.hypot(e.y - f.y, e.z - f.z), r = fly({ ...e, y: e.y + 0.5 }, { x: 0, y: (e.y - f.y) / l, z: (e.z - f.z) / l }, v); expect(typeof r, String(r)).toBe('object'); expect(Math.abs((r as V3).x)).toBeLessThan(12); });
  test.each([18, 28, 38, 50, 62])('car park jump at %i m/s lands in the open', (v) => { const a = Math.atan2(8.41, 73.8), r = fly({ x: 94, y: 9, z: 16.5 }, { x: 0, y: Math.sin(a), z: -Math.cos(a) }, v); expect(typeof r, String(r)).toBe('object'); });
  test('the crane has room to fall across the avenue', () => {
    const a = map.b.anchors.find((q) => q.id === 'crane')!; const fx = -Math.sin(a.heading), fz = -Math.cos(a.heading), bad: string[] = []; expect(a.length).toBeGreaterThanOrEqual(45); expect(a.pos.x + fx * a.length).toBeLessThan(-12);
    for (let d = 4; d < a.length; d += 3) for (let s = -a.halfWidth; s <= a.halfWidth; s += 3) { const p = { x: a.pos.x + fx * d - fz * s, y: 0.2, z: a.pos.z + fz * d + fx * s }, h = blocked(p, 0, { x: 1, y: 4, z: 1 }, 0.4); if (h) bad.push(`${p.x.toFixed(0)}, ${p.z.toFixed(0)}: ${h}`); } expect(bad).toEqual([]);
  });
  test('the start is lined up with cones and a stall inside two seconds', () => {
    const s = map.b.spawns.start, v = 25, hit = map.b.props.filter((p) => Math.abs(p.x - s.pos.x) < 2.4 && p.z < s.pos.z - 6 && p.z > s.pos.z - 2 * v); expect(hit.some((p) => p.type === 'noodle_stall')).toBe(true); expect(hit.filter((p) => p.type === 'cone').length).toBeGreaterThanOrEqual(4);
  });
});

describe('budgets', () => {
  test('triangles, chunks, props', () => { const f = map.b.finish(), tri = f.reduce((s, c) => s + c.fullCount / 3, 0); expect(tri).toBeLessThan(460_000); /* letters of glass tubes, trees and parked cars came with v0.2; roofs, ledges and corners (roofscape.ts, 17k) with v0.3 */ /* whole map at full detail. Measured 23 December: downtown and ring 282k, nine wild tracks 41k, notices at the end of the map 18k. What one view draws has its own limit, 200k: tools/draws.mjs */ expect(f.length).toBeLessThan(90); /* 84: the ring now reaches out to the end of the map; drawn within 340 m only */ expect(map.b.props.length).toBeGreaterThan(250); for (const c of f) { const p = c.geometry.getAttribute('position').array; let ok = true; for (let i = 0; i < p.length; i++) if (!Number.isFinite(p[i])) { ok = false; break; } expect(ok).toBe(true); } });
  test('builds the same map every time', () => { const m = buildMap(1203, [glasshouse, ring]); expect(m.b.triangles).toBe(map.b.triangles); expect(m.b.props).toEqual(map.b.props); });
  test('World answers without graphics or physics', () => { const w = new World({}); const s = w.spawn('start'); expect(w.nearestLane(s.pos)).toBeTruthy(); const r = w.resetPoint({ x: -40, y: 0.1, z: -50 }); expect(w.nearestLane(r.pos)!.dist).toBeLessThan(0.5); const k = w.resetPoint({ x: -20, y: 9, z: 195 }); expect(k.pos.y).toBeGreaterThan(7); expect(w.spawn('nowhere').pos).toEqual(s.pos); expect(['go', 'slow', 'stop']).toContain(w.signal(0, 0)); });
});

test('PLAY always starts downtown, whatever districts are added', () => { const { b } = buildMap(); expect(Math.hypot(b.spawns.start.pos.x - 8, b.spawns.start.pos.z - 178)).toBeLessThan(5); });
