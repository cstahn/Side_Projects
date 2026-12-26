import { describe, expect, it } from 'vitest';
import { DISTRICTS, joinGraphs } from '../src/world/districts/index';
import { covered, hillBefore, lidRows, tunnelOf } from '../src/world/districts/hillcut';
import { buildLaneGraph } from '../src/world/lanes';
import { Terrain } from '../src/world/terrain';
import { wheelTracks } from '../src/world/tracks';

describe('the hill over the Hillcut tunnel and the wheel tracks', () => {
  const graph = buildLaneGraph(joinGraphs(DISTRICTS.map((d) => d.graph()))), T = new Terrain([graph]); for (const d of DISTRICTS) d.land?.(T); T.compute(); const t = tunnelOf(graph)!, rows = lidRows(t.pts, t.a, t.z, t.hw);
  it('knows the hill as it was before the road was cut', () => { let worst = 0; for (const r of rows) for (const p of r) worst = Math.max(worst, Math.abs(hillBefore(p.x, p.z) - T.landY(p.x, p.z))); expect(worst).toBeLessThan(0.02); });
  it('covers the bore from portal to portal and nothing beyond the land', () => {
    const mid = (rows[0].length - 1) / 2; for (const [i, r] of rows.entries()) { expect(r[mid].y - T.groundY(r[mid].x, r[mid].z)).toBeGreaterThan(9); expect(r[mid].y).toBeLessThan(80); if (i) expect(Math.hypot(r[mid].x - rows[i - 1][mid].x, r[mid].z - rows[i - 1][mid].z)).toBeLessThan(4.2); }
    const g = T.cover(rows, (...p) => covered(T.groundY, ...p))!; expect(g.index!.count / 3).toBeGreaterThan(300); expect(g.index!.count / 3).toBeLessThan(2200); const N = g.attributes.normal; for (let i = 0; i < g.index!.count; i++) expect(N.getY(g.index!.getX(i))).toBeGreaterThan(0.1);
    // its rim lies on the land: whoever drives over the hill meets no step. Only behind the rail portal in the west (DEPOT, x 507) it closes the hole on purpose
    const step: string[] = []; for (const r of rows) for (const p of [r[0], r[r.length - 1]]) { const up = p.y - T.groundY(p.x, p.z); if (up > (Math.hypot(p.x - 605, p.z - 108) < 20 ? 0.8 : 0.35) && !(p.x < 512 && p.z > 185 && p.z < 226)) step.push(`${p.x.toFixed(0)},${p.z.toFixed(0)} ${up.toFixed(1)}`); } expect(step).toEqual([]);
    // the Fire Break comes out on top: no jump in height along its middle, and nothing over it
    let y = 0; for (let x = 612; x > 562; x -= 1.5) { const k = rows.flat().reduce((m, p) => (Math.hypot(p.x - x, p.z - (x > 594 ? 110 - (x - 594) * 0.27 : 110 + (594 - x) * 0.12)) < Math.hypot(m.x - x, m.z - (x > 594 ? 110 - (x - 594) * 0.27 : 110 + (594 - x) * 0.12)) ? p : m)); if (y) expect(Math.abs(k.y - y)).toBeLessThan(2.6); y = k.y; }
  });
  it('presses ruts into the fine mesh that lie on the land and never stand up from it', () => {
    const list = wheelTracks(T, []); expect(list.length).toBeGreaterThanOrEqual(22); for (const r of list) { for (let i = 1; i < r.x.length; i++) expect(Math.hypot(r.x[i] - r.x[i - 1], r.z[i] - r.z[i - 1])).toBeLessThan(2.6); expect(r.k[0]).toBeLessThan(0.1); }
    T.press(list); T.meshes({ material: () => ({}) } as never); let tris = 0, n = 0; const plain = new Terrain([graph]); void plain;
    for (const p of [{ x: 700, y: 20, z: 300 }, { x: 930, y: 60, z: 180 }]) T.update(p, true); for (const c of T.chunks) if (c.mesh) { const g = c.mesh.geometry, P = g.attributes.position; n++; tris += g.index!.count / 3; for (let i = 0; i < Math.min(300, g.index!.count); i++) { const v = g.index!.getX(i), up = P.getY(v) - T.groundY(P.getX(v), P.getZ(v)); expect(up).toBeLessThan(0.4); expect(up).toBeGreaterThan(-3); } } expect(n).toBeGreaterThan(4); expect(tris / n).toBeLessThan(9000);
  });
});
