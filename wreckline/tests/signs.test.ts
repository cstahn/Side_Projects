/** Every direction sign on the island against the real roads: whoever follows the arrow is on a short way to the place it names, and the exit is open. */
import { beforeAll, expect, test } from 'vitest';
import { Events } from '../src/core/events';
import { Layer } from '../src/core/contracts';
import { initRapier, Physics } from '../src/physics/physics';
import { buildMap, type BuiltMap } from '../src/world/world';
import { HEART, type GuideSign } from '../src/world/districts/guide';

let map: BuiltMap, ph: Physics; beforeAll(async () => { await initRapier(); map = buildMap(); ph = new Physics(new Events()); map.terrain.colliders(ph); map.b.colliders(ph); ph.step(1 / 60); }, 120_000);
const wrap = (a: number) => { a = (a + Math.PI) % (Math.PI * 2); return (a < 0 ? a + Math.PI * 2 : a) - Math.PI; };
type P = { x: number; y: number; z: number };
/** Plain shortest way over single lanes, lane changes free, written without the code that makes the signs. */
function waysTo(town: keyof typeof HEART): number[] {
  const g = map.graph, [hx, hz] = HEART[town], cost = g.lanes.map(() => Infinity); let best = 1e9; g.lanes.forEach((l) => { if (l.kind === 'road') for (const p of l.pts) best = Math.min(best, Math.hypot(p.x - hx, p.z - hz)); });
  g.lanes.forEach((l, i) => { if (l.kind === 'road' && l.pts.some((p) => Math.hypot(p.x - hx, p.z - hz) < best + 25)) cost[i] = l.len / 2; });
  for (let again = true; again; ) { again = false; g.lanes.forEach((l, i) => { if (l.turn === 'uturn') return; let c = Infinity; for (const n of l.next) if (g.lanes[n].turn !== 'uturn') c = Math.min(c, l.len + cost[n]); for (const m of g.lanes) if (l.kind === 'road' && m.segment === l.segment && m.forward === l.forward && m.kind === 'road') c = Math.min(c, cost[m.id]); if (c < cost[i] - 0.01) { cost[i] = c; again = true; } }); } return cost;
}
/** Drive on from the sign and turn at the first real junction where the arrow says. */
function follow(s: GuideSign, cost: number[]): { by: number; best: number; at: P; road: string } | null {
  const g = map.graph, near = g.nearestLane({ x: s.x, y: s.y, z: s.z }, 24, s.travel, true); if (!near) return null; let same = g.lanes.filter((l) => l.kind === 'road' && l.segment === near.lane.segment && l.forward === near.lane.forward), gone = near.lane.len - near.s;
  for (let k = 0; k < 14; k++) {
    const turns = same.flatMap((l) => l.next).map((t) => g.lanes[t]).filter((t) => t.turn !== 'uturn' && t.next.length), roads = new Map<number, { t: (typeof turns)[number]; angle: number; c: number }>(); const end = same[0].pts, h0 = Math.atan2(-(end[end.length - 1].x - end[end.length - 2].x), -(end[end.length - 1].z - end[end.length - 2].z));
    for (const t of turns) { const o = g.lanes[t.next[0]], q = o.pts.find((p) => Math.hypot(p.x - o.pts[0].x, p.z - o.pts[0].z) >= 18) ?? o.pts[o.pts.length - 1], key = o.segment * 2 + (o.forward ? 1 : 0), c = gone + t.len + cost[o.id], had = roads.get(key); if (!had || c < had.c) roads.set(key, { t, angle: wrap(Math.atan2(-(q.x - o.pts[0].x), -(q.z - o.pts[0].z)) - h0), c }); }
    const E = [...roads.values()]; if (!E.length) return null; if (E.length === 1 || (gone > 450 && s.turn === 0)) { const e = E.length === 1 ? E[0] : [...E].sort((a, b) => a.c - b.c)[0]; const o = g.lanes[e.t.next[0]]; gone += e.t.len + o.len; same = g.lanes.filter((l) => l.kind === 'road' && l.segment === o.segment && l.forward === o.forward); if (cost[o.id] < o.len) return { by: gone, best: gone, at: o.pts[0], road: o.road }; continue; }
    const e = [...E].sort((a, b) => Math.abs(wrap(a.angle - s.turn)) - Math.abs(wrap(b.angle - s.turn)))[0]; return { by: e.c, best: Math.min(...E.map((q) => q.c)), at: e.t.pts[0], road: g.lanes[e.t.next[0]].road };
  } return null;
}
test('every arrow points at the exit that is on the shortest way', () => {
  const costs = Object.fromEntries((Object.keys(HEART) as (keyof typeof HEART)[]).map((t) => [t, waysTo(t)])), bad: string[] = [], lines: string[] = [];
  for (const s of map.b.guides) {
    const arrow = Math.abs(s.turn) < 0.4 ? 'ahead' : `${Math.abs(s.turn) < 1.1 ? 'half ' : ''}${s.turn > 0 ? 'left' : 'right'}`, name = `${s.town} ${arrow} at (${s.x.toFixed(0)}, ${s.z.toFixed(0)})`, [hx, hz] = HEART[s.town];
    if (s.loose) { const off = Math.abs(wrap(Math.atan2(-(hx - s.x), -(hz - s.z)) - s.travel - s.turn)); lines.push(`${name}: through the air`); if (off > 0.9) bad.push(`${name}: wrong side of the sky`); continue; }
    const f = follow(s, costs[s.town]); if (!f) { bad.push(`${name}: leads nowhere`); continue; } lines.push(`${name}: ${f.road}, ${f.by.toFixed(0)} m`);
    if (f.by > f.best + 60) bad.push(`${name}: takes ${f.by.toFixed(0)} m by ${f.road}, the other exit ${f.best.toFixed(0)} m`);
    const off = Math.abs(wrap(Math.atan2(-(hx - s.x), -(hz - s.z)) - s.travel - s.turn)); if (off > 1.75) bad.push(`${name}: points away from the place`);
    if (f.by > Math.hypot(hx - s.x, hz - s.z) * 2.2 + 300) bad.push(`${name}: a long way round, ${f.by.toFixed(0)} m`);
  }
  console.log(`${map.b.guides.length} signs\n${lines.join('\n')}`); expect(map.b.guides.length).toBeGreaterThan(30); expect(bad).toEqual([]);
});
test('no wall across any turn at a junction', () => {
  const bad = new Set<string>(); for (const l of map.graph.lanes) { if (l.kind === 'road' || l.turn === 'uturn') continue; for (let i = 0; i + 1 < l.pts.length; i++) { const a = l.pts[i], c = l.pts[i + 1], x = c.x - a.x, y = c.y - a.y, z = c.z - a.z, d = Math.hypot(x, y, z) || 1, h = ph.ray({ x: a.x, y: a.y + 0.75, z: a.z }, { x: x / d, y: y / d, z: z / d }, d, Layer.WORLD); if (h && h.dist < d - 0.02 && h.normal.y < 0.6) bad.add(`into ${l.road} at (${(a.x + (x / d) * h.dist).toFixed(0)}, ${(a.z + (z / d) * h.dist).toFixed(0)})`); } }
  if (bad.size) console.log([...bad].join('; ')); expect([...bad]).toEqual([]);
});
