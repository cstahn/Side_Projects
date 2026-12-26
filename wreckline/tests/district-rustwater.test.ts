/** RUSTWATER: roads join up, nothing solid stands in a lane, budgets are kept, data is sound, and everything that looks drivable is. */
import { beforeAll, describe, expect, test, vi } from 'vitest';
import { buildMap } from '../src/world/world';
import { Layer } from '../src/core/contracts';
import { graphLanes } from '../src/world/lanes';
import { along, lengthOf } from '../src/world/roads';
import { PROPS } from '../src/world/propdefs';
import { rustwater } from '../src/world/districts/rustwater';
import { BRIDGE, DOCK, FLOOR, LEAF_TIP, QX, SHEDS, SX } from '../src/world/districts/rustwater-layout';
import { inPoly } from '../src/world/builder';
import { carve } from '../src/world/districts/rustwater-ground';
import { cellAt, mazeOpen, SHUTTLES } from '../src/world/districts/rustwater-port';
import { SALT } from '../src/world/districts/rustwater-south';
import { AREAS, LINKS } from '../src/world/districts/plan';
import type { FuelDepot, GantryCrane, LiftingBridge } from '../src/world/setpieces/rustwater';
import { rustwaterRig, type Rig } from './rustwater-rig';

vi.setConfig({ testTimeout: 120_000, hookTimeout: 120_000 }); // the build machine is often busy
const map = buildMap(1203, [rustwater]), { b, graph } = map, data = rustwater.data!;
const P = (...a: number[]) => { const o: { x: number; z: number }[] = []; for (let i = 0; i < a.length; i += 2) o.push({ x: a[i], z: a[i + 1] }); return o; };

describe('roads', () => {
  test('graph is sound, reaches every link, and all of it hangs together', () => {
    expect(graph.problems).toEqual([]); const nodes = new Set(graph.junctions.map((j) => j.node)); for (const id of LINKS.rustwater) expect(nodes.has(id), id).toBe(true);
    const seen = new Set<number>([0]), q = [0]; while (q.length) for (const s of graph.segments) { const j = q[0]; for (const [a, c] of [[s.fromJunction, s.toJunction], [s.toJunction, s.fromJunction]]) if (a === j && !seen.has(c)) { seen.add(c); q.push(c); } if (s === graph.segments[graph.segments.length - 1]) q.shift(); } expect(seen.size).toBe(graph.junctions.length);
  });
  test('own ids are prefixed, so no other district can pull our roads across the bay', () => { for (const n of rustwater.graph().nodes) expect(/^rw_/.test(n.id) || LINKS.rustwater.includes(n.id), n.id).toBe(true); });
  test('no dead ends except where the ring and the neighbours take over', () => { for (const j of graph.junctions) if (j.arms.length < 2) expect(LINKS.rustwater, j.node).toContain(j.node); });
  test('traffic lanes are at road height and inside our area', () => {
    const A = AREAS.rustwater; for (const l of graphLanes(graph.lanes)) for (const p of l.pts) { expect(Math.abs(b.groundY(p.x, p.z) - p.y), `${l.road} at ${p.x.toFixed(0)},${p.z.toFixed(0)}`).toBeLessThan(0.35); expect(p.x > A.minX && p.x < -320 && p.z > A.minZ - 15 && p.z < A.maxZ).toBe(true); }
  });
});
describe('budgets', () => {
  test('triangles, props and models', () => { expect(b.triangles).toBeLessThan(160_000); expect(b.props.length).toBeGreaterThan(400); expect(b.props.length).toBeLessThan(1100); expect(new Set(b.models.map((m) => m.name)).size).toBeLessThan(16); });
  test('every prop type exists', () => { for (const t of new Set(b.props.map((p) => p.type))) expect(PROPS[t], t).toBeTruthy(); });
});
describe('carve', () => {
  test('area of a square with a hole, cut into boxes', () => {
    const sq = (x: number, z: number, w: number): [number, number][] => [[x, z + w], [x + w, z + w], [x + w, z], [x, z]], area = (t: readonly (readonly [number, number])[]) => (((t[1][0] - t[0][0]) + (t[2][0] - t[3][0])) / 2) * (t[0][1] - t[3][1]);
    let sum = 0; for (let x = -20; x < 120; x += 35) for (let z = -20; z < 120; z += 35) for (const t of carve([sq(0, 0, 100)], [sq(20, 30, 40), [[60, 90], [80, 70], [60, 50], [40, 70]]], { minX: x, maxX: x + 35, minZ: z, maxZ: z + 35 })) sum += area(t); expect(sum).toBeCloseTo(100 * 100 - 1600 - 800 + 200 /* where the diamond overlaps the square */, -2);
  });
});
describe('data', () => {
  test('ids are unique and nothing is missing', () => {
    const ids = [...data.sites, ...data.races, ...data.collectibles, ...data.landmarks].map((d) => d.id); expect(new Set(ids).size).toBe(ids.length); const n = (k: string) => data.collectibles.filter((c) => c.kind === k && !c.secret).length; expect([n('billboard'), n('gate'), n('jump')]).toEqual([10, 10, 3]);
    expect(data.sites.map((s) => s.id).sort()).toEqual(['mind-the-gap', 'return-to-sender', 'tanker-tuesday']); expect(data.races.length).toBe(4); expect(new Set(data.races.map((r) => r.type)).size).toBe(3); expect(data.landmarks.filter((l) => !l.secret).length).toBeGreaterThanOrEqual(8);
  });
  test('every billboard has a board, every gate something to break', () => {
    const near = (x: number, z: number, d: number, re: RegExp) => b.props.some((p) => re.test(p.type) && Math.hypot(p.x - x, p.z - z) < d); for (const c of data.collectibles) { if (c.kind === 'billboard') expect(near(c.pos.x, c.pos.z, 0.5, /billboard/), c.id).toBe(true); if (c.kind === 'gate') expect(near(c.pos.x, c.pos.z, 9, c.secret ? /crate/ : /gate|fence|barrier|door/), c.id).toBe(true); if (c.kind !== 'jump') expect(Math.abs(b.groundY(c.pos.x, c.pos.z) - c.pos.y), c.id).toBeLessThan(0.2); }
  });
  test('races start on straight road with room for the grid, checkpoints are reachable', () => {
    for (const r of data.races) { const y = b.groundY(r.start.x, r.start.z), n = graph.nearestLane({ x: r.start.x, y, z: r.start.z }, 12); expect(n && n.dist < 9, `${r.id} start`).toBeTruthy(); for (const c of r.checkpoints) { const p = { x: c.x, y: c.y ?? b.groundY(c.x, c.z), z: c.z }, a = graph.nearestLane(p, 40), s = map.skyway.nearestLane(p, 40); expect(Math.min(a?.dist ?? 99, s?.dist ?? 99), `${r.id} ${c.name ?? c.x}`).toBeLessThan(r.type === 'scramble' && c.radius ? 60 : 12); } }
  });
  test('landmarks stand on or near a road', () => { for (const l of data.landmarks) if (!l.secret) { const n = graph.nearestLane({ x: l.at.x, y: 1, z: l.at.z }, 30); expect(n && n.dist < 13, l.id).toBeTruthy(); } });
  test('the maze has a way through on every side, and shuttles only slide over free cells', () => { for (const s of SHUTTLES) for (const c of [s.open, s.shut]) expect(mazeOpen(...cellAt(...c)), String(c)).toBe(true); });
});

describe('driving', () => {
  let R: Rig; beforeAll(async () => { R = await rustwaterRig(); });
  test('something big stands within 16 m of the asphalt on most of the way, and something crosses overhead every 150 m or so', () => {
    const ph = R.g.physics; let all = 0, near = 0, over = 0, long = 0; for (const g of graph.segments) { if (/river/.test(g.road)) continue; const L = lengthOf(g.pts); let last = 0;
      for (let q = 4; q < L; q += 4) { const { p, d } = along(g.pts, q); if (!inPoly(FLOOR, p.x, p.z)) continue; all++; if ([1, -1].some((k) => [1.6, 5].some((y) => { const o = { x: p.x - d.z * k * g.halfWidth, y: p.y + y, z: p.z + d.x * k * g.halfWidth }; return !!ph.ray(o, { x: -d.z * k, y: 0, z: d.x * k }, 16, Layer.WORLD); }))) near++; if (ph.ray({ x: p.x, y: p.y + 2.5, z: p.z }, { x: 0, y: 1, z: 0 }, 34, Layer.WORLD)) { over++; last = q; } if (g.road !== 'longquay_n') long = Math.max(long, q - last); } } // Long Quay has the big cranes, their beams are only drawn
    console.log('beside', near / all, 'longest stretch without anything overhead', long, over); expect(near / all).toBeGreaterThan(0.7); expect(long).toBeLessThan(190);
  });
  test('nothing solid in any lane', () => {
    const ph = R.g.physics, o = { x: 0, y: 0, z: 0 }, d = { x: 0, y: 0, z: 0 }, bad: string[] = [];
    for (const l of graphLanes(graph.lanes)) for (let i = 0; i + 1 < l.pts.length; i++) { const p = l.pts[i], q = l.pts[i + 1], len = Math.hypot(q.x - p.x, q.y - p.y, q.z - p.z); if (len < 0.05) continue; d.x = (q.x - p.x) / len; d.y = (q.y - p.y) / len; d.z = (q.z - p.z) / len; for (const s of [-1.3, 0, 1.3]) { o.x = p.x - d.z * s; o.y = p.y + 1; o.z = p.z + d.x * s; const h = ph.ray(o, d, len, Layer.WORLD | Layer.SETPIECE); if (h && h.normal.y < 0.7) bad.push(`${l.road} ${h.point.x.toFixed(0)},${h.point.y.toFixed(1)},${h.point.z.toFixed(0)}`); } } expect(bad).toEqual([]);
  });
  test('spawn points are on the ground', () => { for (const [n, s] of Object.entries(R.g.world ? (R.g.world as unknown as { spawns: Record<string, { pos: { x: number; y: number; z: number } }> }).spawns : {})) { const h = R.g.physics.ray({ x: s.pos.x, y: s.pos.y + 2, z: s.pos.z }, { x: 0, y: -1, z: 0 }, 4, Layer.WORLD); expect(h && Math.abs(h.point.y - s.pos.y) < 0.15, n).toBeTruthy(); } });
  test.each([['north to south', [20, 100, 180, 300, 420, 520], 1], ['south to north', [420, 300, 200, 90, -30, -120], -1]] as const)('the lifting bridge is a huge jump, %s', (_n, zs, dir) => {
    const r = R.drive(P(...zs.flatMap((z) => [QX, z])), { speed: 34 }); expect(r.done).toBe(true); expect(r.wrecked).toBe(false); expect(r.air).toBeGreaterThan(1.6); expect(dir * r.land!.z).toBeGreaterThan(dir > 0 ? BRIDGE.hinge1 - LEAF_TIP.d : -(BRIDGE.hinge0 + LEAF_TIP.d)); R.reset();
  });
  test('too slow and you get wet', () => { const r = R.drive(P(QX, 20, QX, 100, QX, 180, QX, 300), { speed: 18, cruise: 19 }); expect(r.done).toBe(false); expect(r.end.y).toBeLessThan(0); R.reset(); });
  test('dry dock: in, along, out over the street, down in the breakers yard', () => { for (const boost of [false, true]) { const r = R.drive(P(-866, 348.5, -830, 348.5, -790, 348.5, -740, 348.5, -650, 348.5, -600, 349, -556, 352), { speed: 24, boost }); expect(r.done, String(boost)).toBe(true); expect(r.wrecked).toBe(false); expect(r.air).toBeGreaterThan(0.8); expect(r.land!.x).toBeGreaterThan(SX + 10); expect(r.minY).toBeGreaterThan(DOCK.floor - 0.5); expect(r.smashed).toBeGreaterThan(5); R.reset(); } });
  test('salt ramp: over Haddock Way and onto the mole', () => { const r = R.drive(P(-757, 446, -757, 500, -757, 560, -757, 620, -757, 690, -757, 730), { speed: 24 }); expect(r.done).toBe(true); expect(r.air).toBeGreaterThan(0.9); expect(r.land!.z).toBeGreaterThan(SALT.z1 + 35); R.reset(); });
  test('ship, sheds, market, half ship and the maze can be driven through', () => {
    const W: [string, { x: number; z: number }[]][] = [['ship south', P(SX, 60, SX, 150, SX, 200, SX, 250, SX, 340)], ['ship north', P(SX, 340, SX, 250, SX, 200, SX, 150, SX, 60)], ...SHEDS.map((s, i): [string, { x: number; z: number }[]] => [`shed ${i}`, P(-712, s.z, -688, s.z, -640, s.z, s.x1 + 6, s.z)]), ['market', P(-712, 50, -680, 50, -620, 50, -560, 50)], ['half a ship', P(-712, 396, -660, 396, -600, 396, -575, 394)], ['maze', P(-868, -151, -800, -151, -750, -151, -704, -151)], ['maze, winding', P(-803, -206, -803, -156, -809, -150, -815.5, -142, -815.5, -112, -809, -105, -803, -98, -803, -62, -797, -57, -791, -50, -791, -12)]];
    for (const [n, p] of W) { const r = R.drive(p, { speed: 16, cruise: 28, near: 7 }); expect(r.done, `${n}: ${JSON.stringify(r.stuckAt)} ${r.hits}`).toBe(true); R.reset(); }
  });
  test('every road, both ways, without touching a wall', () => {
    const bad: string[] = []; for (const s of graph.segments) for (const dir of [1, -1]) { const src = dir > 0 ? s.pts : [...s.pts].reverse(), pts = src.map((p, i) => { const q = src[Math.min(src.length - 1, i + 1)], r = src[Math.max(0, i - 1)], dx = q.x - r.x, dz = q.z - r.z, l = Math.hypot(dx, dz) || 1; return { x: p.x - (dz / l) * 4, z: p.z + (dx / l) * 4 }; }); const r = R.drive(pts, { speed: 20, cruise: 38, near: 8 }); if (!r.done || r.hits.length) bad.push(`${s.road} ${dir} ${JSON.stringify(r.stuckAt)} ${r.hits}`); R.reset(); } expect(bad).toEqual([]);
  });

  describe('set pieces', () => {
    const find = <T>(id: string): T => (R.g.setpieces as unknown as { find(id: string): T }).find(id);
    test('they are the ones the world announces', () => { expect(R.g.setpieces.list.map((p) => p.id).sort()).toEqual(['rwbridge', 'rwdepot', 'rwgantry']); expect(R.g.setpieces.list.filter((p) => p.routeBreaker).map((p) => p.id)).toEqual(['rwbridge']); });
    test('the bridge closes flat and then carries slow cars; restore opens it again', () => {
      const br = find<LiftingBridge>('rwbridge'), landed: string[] = [], off = R.g.events.on('setPieceLanded', (e) => landed.push(e.id)); expect(R.g.setpieces.fire('rwbridge', 1)).toBe(true); expect(R.g.setpieces.fire('rwbridge', 1)).toBe(false); R.step(60 * 6); off(); expect(landed).toEqual(['rwbridge']); expect(br.state.angle).toBe(0); expect(br.state.spanY).toBe(BRIDGE.deckY);
      const r = R.drive(P(QX, 60, QX, 100, QX, 180, QX, 300, QX, 340), { speed: 14, cruise: 15 }); expect(r.done).toBe(true); expect(r.minY).toBeGreaterThan(0.5); R.reset(); expect(br.state.angle).toBeCloseTo(BRIDGE.raised); expect(br.state.spanY).toBe(BRIDGE.spanY);
    });
    test('the crane folds, its boxes come down, cars still get through', () => {
      const c = find<GantryCrane>('rwgantry'); R.g.setpieces.fire('rwgantry', 1); R.step(60 * 7); expect(c.state.fold).toBeGreaterThan(0.5); for (const p of c.state.boxes) { expect(p.p.y).toBeLessThan(12); expect(p.p.y).toBeGreaterThan(0.5); }
      const free = [-882, -879, -876, -873, -870, -867, -864, -861].filter((x) => !c.state.boxes.some((p) => p.p.y < 5 && Math.abs(p.p.x - x) < 2.6)); expect(free.length, 'a lane past the boxes').toBeGreaterThan(0); R.reset(); R.step(30); expect(c.state.fold).toBe(0);
    });
    test('the depot goes up tank by tank and one tank gets away', () => { const d = find<FuelDepot>('rwdepot'), x0 = d.state.roller.x; let booms = 0; const off = R.g.events.on('explosion', () => booms++); R.g.setpieces.fire('rwdepot', 1); R.step(60 * 5); off(); expect(d.state.gone).toBe(4); expect(booms).toBeGreaterThanOrEqual(5); expect(x0 - d.state.roller.x).toBeGreaterThan(20); R.reset(); expect(d.state.gone).toBe(0); });
    test('a hard knock on a leg is enough for the crane, a gentle one is not', () => {
      const v = R.v, hit = (speed: number) => { R.g.vehicles.place(v, { x: -893, y: 1.1, z: -18 }, 0, speed, true); Object.assign(v.input, { throttle: 0, brake: 0, steer: 0, boost: false }); R.step(60 * 2); return R.g.setpieces.list.find((p) => p.id === 'rwgantry')!.fired; }; expect(hit(12)).toBe(false); R.reset(); expect(hit(45)).toBe(true); R.reset();
    });
  });
});
