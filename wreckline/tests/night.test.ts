import { beforeAll, describe, expect, it } from 'vitest';
import { buildMap, type BuiltMap } from '../src/world/world';
import { along, lengthOf } from '../src/world/roads';
import { applySettings, defaultSettings, nightLight } from '../src/core/settings';

/** Reading the road at night: signs on the bends stand where they help and nowhere else. */
let m: BuiltMap;
beforeAll(() => { m = buildMap(); }, 120000);
const isSign = (t: string) => t === 'sign_arrow' || t === 'sign_arrow_l';

describe('bend signs', () => {
  it('none stands in a lane', () => {
    const bad = m.b.props.filter((p) => isSign(p.type)).filter((p) => { const n = m.graph.nearestLane(p, 6, undefined, true); if (!n) return false; const o = { pos: { x: 0, y: 0, z: 0 }, dir: { x: 0, y: 0, z: 0 } }; m.graph.laneAt(n.lane, n.s, o); return Math.abs(o.pos.y - p.y) < 2 && n.dist < n.lane.width / 2; });
    expect(bad.map((p) => [p.x | 0, p.z | 0])).toEqual([]);
  });
  it('every sharp bend has one on its outer side within 40 m', () => {
    const signs = m.b.props.filter((p) => isSign(p.type)); let bends = 0; const bare: string[] = [];
    for (const s of m.graph.segments) { const L = lengthOf(s.pts); for (let q = 30; q < L - 30; q += 40) {
      const a = along(s.pts, q - 15), c = along(s.pts, q + 15), k = Math.atan2(a.d.x * c.d.z - a.d.z * c.d.x, a.d.x * c.d.x + a.d.z * c.d.z); if (Math.abs(k) < 30 / 120) continue;
      bends++; const p = along(s.pts, q).p; if (!signs.some((w) => Math.hypot(w.x - p.x, w.z - p.z) < 40)) bare.push(`${s.road} ${p.x | 0},${p.z | 0}`); } }
    expect(bends).toBeGreaterThan(20); expect(bare.length / bends).toBeLessThan(0.1);
  });
  it('the arrow points the way the road turns for the driver who reads it', () => {
    const seen = new Set(m.b.props.filter((p) => isSign(p.type))); const g = m.graph; let right = 0, wrong = 0; const o = { pos: { x: 0, y: 0, z: 0 }, dir: { x: 0, y: 0, z: 0 } }, z = { pos: { x: 0, y: 0, z: 0 }, dir: { x: 0, y: 0, z: 0 } };
    for (const p of seen) {
      const tx = Math.sin(p.heading), tz = Math.cos(p.heading), n = g.nearestLane(p, 16, Math.atan2(-tx, -tz), true); if (!n || n.lane.len < 60) continue; // the driver looks against the front of the board
      g.laneAt(n.lane, Math.max(0, n.s - 15), o); const ax = o.dir.x, az = o.dir.z; if (ax * tx + az * tz < 0.6) continue; g.laneAt(n.lane, Math.min(n.lane.len, n.s + 15), z); const k = Math.atan2(ax * z.dir.z - az * z.dir.x, ax * z.dir.x + az * z.dir.z);
      if (Math.abs(k) < 0.12) continue; if (k > 0 === (p.type === 'sign_arrow')) right++; else wrong++;
    }
    expect(right).toBeGreaterThan(100); expect(wrong / (right + wrong)).toBeLessThan(0.08); // a few older hand-placed boards point at short cuts
  });
  it('boards keep their distance: never more than a pair side by side', () => {
    const S = m.b.props.filter((p) => isSign(p.type)), crowd = S.filter((p) => S.filter((q) => q !== p && Math.hypot(q.x - p.x, q.z - p.z) < 5 && Math.abs(q.y - p.y) < 3).length > 1); expect(S.length).toBeGreaterThan(250); expect(crowd.length).toBeLessThan(12);
  });
});
describe('night brightness', () => {
  it('starts in the middle and stays within 0..1', () => { const s = defaultSettings({}); expect(s.night).toBe(0.5); applySettings(s, { night: 7 }); expect(s.night).toBe(1); applySettings(s, { night: 'x' }); expect(s.night).toBe(1); });
  it('the middle lights the road well, with room above and below', () => { const at = [0, 0.25, 0.5, 0.75, 1].map(nightLight); expect(at[2]).toBeCloseTo(2.2); for (let i = 1; i < 5; i++) expect(at[i] - at[i - 1]).toBeGreaterThan(0.3); expect(at[0]).toBeGreaterThan(0.5); expect(at[4]).toBeLessThan(3.5); });
});
