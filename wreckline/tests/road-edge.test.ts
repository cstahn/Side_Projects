/** The line where asphalt meets open ground, all over the map: nothing stands above the road, every road has a shoulder or a rail, and what the land is made of never changes along the edge of a triangle. */
import { beforeAll, describe, expect, test } from 'vitest';
import { Physics, initRapier } from '../src/physics/physics';
import { Events } from '../src/core/events';
import { Layer } from '../src/core/contracts';
import { offsetLine, type RoadPt } from '../src/world/lanes';
import { lean } from '../src/world/roads';
import { buildMap, type BuiltMap } from '../src/world/world';
import { GORGE } from '../src/world/districts/secrets-data';

let m: BuiltMap, ph: Physics;
beforeAll(async () => { await initRapier(); m = buildMap(); ph = new Physics(new Events()); m.terrain.colliders(ph); m.b.colliders(ph); ph.step(1 / 60); }, 120_000);
/** Every road of the map in steps of two metres: middle, unit vector to the right, height and lean. */
function* walk(): Generator<{ road: string; x: number; y: number; z: number; rx: number; rz: number; k: number; hw: number }> {
  for (const s of m.graph.segments) for (let i = 0; i + 1 < s.pts.length; i++) { const a = s.pts[i] as RoadPt, b = s.pts[i + 1] as RoadPt, dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz), n = Math.max(1, Math.floor(l / 2)); if (l < 0.01) continue; for (let q = 0; q < n; q++) { const t = q / n; yield { road: s.road, x: a.x + dx * t, y: a.y + (b.y - a.y) * t, z: a.z + dz * t, rx: -dz / l, rz: dx / l, k: (a.b ?? 0) + ((b.b ?? 0) - (a.b ?? 0)) * t, hw: s.halfWidth }; } }
}
const few = (l: string[]): string[] => l.slice(0, 12);

describe('where the road ends', () => {
  test('no land stands above the asphalt, in the lanes or beside them', () => {
    const bad: string[] = [], T = m.terrain; for (const c of walk()) for (const off of [-c.hw - 1.2, -c.hw, -c.hw / 2, 0, c.hw / 2, c.hw, c.hw + 1.2]) {
      const x = c.x + c.rx * off, z = c.z + c.rz * off; if (!T.solidAt(x, z)) continue; const over = T.groundY(x, z) - (c.y + c.k * off), beside = Math.abs(off) > c.hw; /* drawn land lies 0.14 lower next to a road, see chunkGeometry() */ if (over > (beside ? 0.3 : 0.139)) bad.push(`${c.road} ${x.toFixed(0)},${z.toFixed(0)} +${over.toFixed(2)}`);
    }
    expect(few(bad)).toEqual([]);
  });
  test('beside every edge is a shoulder, a pavement or a rail: nobody falls off by accident', () => {
    const bad: string[] = []; let n = 0; for (const c of walk()) for (const s of [-1, 1]) {
      const off = s * (c.hw + 1.6), x = c.x + c.rx * off, z = c.z + c.rz * off, edge = c.y + c.k * c.hw * s; n++; if (edge - Math.max(m.b.groundY(x, z), m.terrain.groundY(x, z)) < 1.1) continue;
      const o = { x: c.x + c.rx * s * (c.hw - 2), y: edge + 0.45, z: c.z + c.rz * s * (c.hw - 2) }; if (ph.ray(o, { x: c.rx * s, y: 0, z: c.rz * s }, 5, Layer.WORLD)) continue; if (m.b.props.some((p) => Math.hypot(p.x - x, p.z - z) < 4.5 && Math.abs(p.y - edge) < 2)) continue; bad.push(`${c.road} ${x.toFixed(0)},${z.toFixed(0)}`);
    }
    console.log(`edges: ${n} points, ${bad.length} open drops`, few(bad).join('; ')); expect(bad.length / n).toBeLessThan(0.02);
  });
  test('land is blended: at every border both cells know both looks, and the shares agree in the corners they have in common', () => {
    let mixed = 0, all = 0; for (const [cx, cz] of [[11, 8], [8, 8], [12, 9], [4, 2]]) { const g = m.terrain.chunkGeometry(cx, cz, 0, 0); if (!g) continue; const P = g.geometry.attributes.position.array, M = g.geometry.attributes.aMat.array, C = g.geometry.attributes.aCol2.array, seen = new Map<string, number>(); all += P.length / 3;
      for (let i = 0; i < P.length / 3; i++) { if (!M[i * 4 + 2]) continue; mixed++; const k = [P[i * 3], P[i * 3 + 1].toFixed(2), P[i * 3 + 2], C[i * 4 + 3], M[i * 4 + 2]].join(), was = seen.get(k); if (was !== undefined) expect(Math.abs(was - M[i * 4 + 3])).toBeLessThan(2); seen.set(k, M[i * 4 + 3]); } }
    console.log(`land: ${mixed} of ${all} corners blended`); expect(mixed).toBeGreaterThan(500);
  });
  test('lean() keeps curves and crests, and drops what lies on a straight line', () => {
    const line = Array.from({ length: 21 }, (_, i) => ({ x: i * 5, y: 0, z: 0 })), arc = Array.from({ length: 21 }, (_, i) => ({ x: Math.sin(i * 0.1) * 60, y: 0, z: Math.cos(i * 0.1) * 60 })), hill = line.map((p, i) => ({ ...p, y: Math.sin(i * 0.5) * 2 }));
    expect(lean(line)[0]).toBe(0); expect(lean(line).pop()).toBe(20); expect(lean(line).length).toBeLessThan(6); expect(lean(arc).length).toBe(21); expect(lean(hill).length).toBeGreaterThan(15);
    for (const s of m.graph.segments.slice(0, 60)) { const L = offsetLine(s.pts, s.halfWidth), k = lean(L); expect(k[0]).toBe(0); expect(k[k.length - 1]).toBe(L.length - 1); }
  });
});
describe('the secret places', () => {
  test('the way into the gorge is open and smooth, and its end cannot be seen from the road', () => {
    for (let i = 0; i + 1 < GORGE.length; i++) for (let t = 0; t < 1; t += 0.1) { const a = GORGE[i], b = GORGE[i + 1], x = a.x + (b.x - a.x) * t, z = a.z + (b.z - a.z) * t; expect(Math.abs(m.terrain.groundY(x, z) - a.y - (b.y - a.y) * t), `${x | 0},${z | 0}`).toBeLessThan(0.8); }
    const a = GORGE[0], e = GORGE[GORGE.length - 1], d = { x: e.x - a.x, y: e.y - a.y, z: e.z - a.z }, l = Math.hypot(d.x, d.y, d.z); expect(ph.ray({ x: a.x, y: a.y + 1.5, z: a.z }, { x: d.x / l, y: d.y / l, z: d.z / l }, l - 4, Layer.WORLD)).toBeTruthy();
  });
  test('all six are on the list, with a name, a wall of their own or a jump, and room to stand in', () => {
    const at: [string, number, number, number][] = [['arch', -134, 0.1, 226], ['captain', -757, 2.6, 200], ['echo', 250, 75, -829], ['barge', 60, -0.2, 1040], ['review', 302, 0, 439], ['penthouse', 350, 4.6, 496]];
    for (const [n, x, y, z] of at) { const h = ph.ray({ x, y: y + 1.6, z }, { x: 0, y: -1, z: 0 }, 3, Layer.WORLD); expect(h, n).toBeTruthy(); expect(Math.abs(h!.point.y - y), `${n} floor ${h!.point.y}`).toBeLessThan(0.5); for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) expect(ph.ray({ x, y: y + 1, z }, { x: dx, y: 0, z: dz }, 3, Layer.WORLD), `${n} ${dx},${dz}`).toBeFalsy(); }
  });
});
