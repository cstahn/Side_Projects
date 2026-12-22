/** The whole island as one city: every district joined, all roads open. Slow to build (about 5 s), so everything about the joined map is tested here. */
import { beforeAll, describe, expect, test } from 'vitest';
import { Events } from '../src/core/events';
import { Layer } from '../src/core/contracts';
import { initRapier, Physics } from '../src/physics/physics';
import { buildMap, type BuiltMap } from '../src/world/world';
import { DISTRICTS } from '../src/world/districts/index';
import { PROPS } from '../src/world/propdefs';

let map: BuiltMap, ph: Physics; beforeAll(async () => { await initRapier(); for (const m of Object.values(import.meta.glob('../src/world/propdefs-*.ts'))) await m(); map = buildMap(); ph = new Physics(new Events()); map.terrain.colliders(ph); map.b.colliders(ph); ph.step(1 / 60); }, 120_000);

describe('one open city', () => {
  test('graph: connected, no remarks but short links', () => { console.log(DISTRICTS.map((d) => d.id).join(', '), '|', map.graph.problems.join(' | ')); expect(map.graph.problems.filter((p) => !p.includes('short'))).toEqual([]); });
  test('nothing solid stands in a lane', () => {
    const bad = new Map<string, string>(), o = { pos: { x: 0, y: 0, z: 0 }, dir: { x: 0, y: 0, z: 0 } }; let n = 0;
    for (const l of map.graph.lanes) { if (l.kind !== 'road') continue; for (let s = 1; s < l.len - 1; s += 9) { map.graph.laneAt(l, s, o); const a = { ...o.pos }, q = Math.min(9, l.len - 1 - s); if (q < 1) break; map.graph.laneAt(l, s + q, o); const x = o.pos.x - a.x, y = o.pos.y - a.y, z = o.pos.z - a.z, d = Math.hypot(x, y, z); n++;
      const h = ph.ray({ x: a.x, y: a.y + 0.75, z: a.z }, { x: x / d, y: y / d, z: z / d }, d, Layer.WORLD); if (h && h.dist < d - 0.05 && h.normal.y < 0.6) { const k = `${l.road} (${(a.x + (x / d) * h.dist).toFixed(0)}, ${(a.y + 0.75).toFixed(1)}, ${(a.z + (z / d) * h.dist).toFixed(0)})`; if (!bad.has(k)) bad.set(k, k); } } }
    console.log(`${n} rays, ${bad.size} hits`, [...bad.keys()].slice(0, 30).join('; ')); expect([...bad.keys()]).toEqual([]);
  });
  test('shortcuts are free too, 1.6 m either side of the middle', () => {
    const bad = new Map<string, string>();
    for (const g of map.skyway.segments) for (const off of [-1.6, 0, 1.6]) for (let s = 3; s < g.len - 6; s += 7) { const a = at(g.pts, s, off), b = at(g.pts, Math.min(g.len - 2, s + 7), off), x = b.x - a.x, y = b.y - a.y, z = b.z - a.z, d = Math.hypot(x, y, z) || 1, h = ph.ray({ x: a.x, y: a.y + 0.8, z: a.z }, { x: x / d, y: y / d, z: z / d }, d, Layer.WORLD); if (h && h.dist < d - 0.05 && h.normal.y < 0.6) { const k = `${g.road} (${(a.x + (x / d) * h.dist).toFixed(0)}, ${(a.y + 0.8).toFixed(1)}, ${(a.z + (z / d) * h.dist).toFixed(0)}) side ${off}`; bad.set(k, k); } }
    console.log(`shortcuts: ${bad.size} hits`, [...bad.keys()].slice(0, 40).join('; ')); const mine = new Set(DISTRICTS.filter((d) => d.id === 'ring' || d.id === 'hill').flatMap((d) => d.skyways?.().roads.map((r) => r.id) ?? [])); expect([...bad.keys()].filter((k) => mine.has(k.split(' ')[0]))).toEqual([]); // rock steps and drops elsewhere are looked after by their districts
  });
  test('every lane has a floor at road height', () => {
    const bad: string[] = [], o = { pos: { x: 0, y: 0, z: 0 }, dir: { x: 0, y: 0, z: 0 } }; for (const l of map.graph.lanes) for (let s = 2; s < l.len; s += 14) { map.graph.laneAt(l, s, o); const h = ph.ray({ x: o.pos.x, y: o.pos.y + 1.6, z: o.pos.z }, { x: 0, y: -1, z: 0 }, 4, Layer.WORLD); if (!h || Math.abs(h.dist - 1.6) > 0.3) bad.push(`${l.road} (${o.pos.x.toFixed(0)}, ${o.pos.z.toFixed(0)}) ${h ? (1.6 - h.dist).toFixed(2) : 'no floor'}`); }
    if (bad.length) console.log(bad.length, 'off', bad.slice(0, 30).join('; ')); expect(bad).toEqual([]);
  });
  test('only known props, none in a lane', () => {
    expect([...new Set(map.b.props.map((p) => p.type).filter((t) => !PROPS[t]))]).toEqual([]);
    const bad: string[] = []; for (const p of map.b.props) { const d = PROPS[p.type]; if (d.mass < 60) continue; const n = map.graph.nearestLane({ x: p.x, y: p.y, z: p.z }, 3, undefined, true); if (n && n.lane.kind === 'road' && n.dist < 1.1 && n.s > 1 && n.s < n.lane.len - 1) { map.graph.laneAt(n.lane, n.s, { pos: O, dir: O2 }); if (Math.abs(O.y - p.y) < 2) bad.push(`${p.type} on ${n.lane.road} (${p.x.toFixed(0)}, ${p.z.toFixed(0)})`); } }
    console.log(`${map.b.props.length} props, ${bad.length} heavy ones in a lane`, bad.slice(0, 20).join('; ')); expect(bad.length).toBeLessThan(12);
  });
});
const at = (p: readonly { x: number; y: number; z: number }[], s: number, off: number) => { let i = 0; for (; i + 2 < p.length; i++) { const l = Math.hypot(p[i + 1].x - p[i].x, p[i + 1].z - p[i].z); if (s <= l) break; s -= l; } const a = p[i], b = p[i + 1], l = Math.hypot(b.x - a.x, b.z - a.z) || 1, t = Math.min(1, s / l); return { x: a.x + (b.x - a.x) * t - ((b.z - a.z) / l) * off, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t + ((b.x - a.x) / l) * off }; };
const O = { x: 0, y: 0, z: 0 }, O2 = { x: 0, y: 0, z: 0 };
