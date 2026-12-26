/** Redrock alone: the map joins up, nothing stands in a lane, every way can be driven, every jump lands, the set pieces do what they promise. */
import { statSync } from 'node:fs';
import { beforeAll, describe, expect, test, vi } from 'vitest';
import type { Game } from '../src/core/contracts';
import { Layer } from '../src/core/contracts';
import type { V3, Vehicle } from '../src/core/types';
import { Events } from '../src/core/events';
import { Rng } from '../src/core/rng';
import { createSave } from '../src/core/save';
import { initRapier, Physics } from '../src/physics/physics';
import { createProps } from '../src/world/props';
import { createSetPieces } from '../src/world/setpieces';
import { buildMap, World } from '../src/world/world';
import { DISTRICTS } from '../src/world/districts/index';
import { redrock } from '../src/world/districts/redrock';
import { ARROYO, BOWL, BOWLWAY, HAUL, MINE, MINE_IN, RIVER, roadLine } from '../src/world/districts/redrock-roads';
import { arc, at } from '../src/world/districts/redrock-land';
import { AREAS, LINKS, NODE } from '../src/world/districts/plan';
import { offsetLine } from '../src/world/lanes';
import { createVehicles } from '../src/vehicle/vehicles';

vi.setConfig({ testTimeout: 240_000, hookTimeout: 240_000 });
let g: Game, v: Vehicle, w: World, step: (n?: number) => void; const smashed: string[] = [], fired: string[] = [];
beforeAll(async () => {
  DISTRICTS.splice(0, DISTRICTS.length, redrock); await initRapier(); const ev = new Events(), physics = new Physics(ev), time = { now: 0, real: 0, scale: 1, frame: 0 };
  g = { events: ev, rng: new Rng(3), time, physics, playing: true, paused: false, save: createSave(null as never), sky: { w: { wet: 0, rain: 0, storm: 0, wind: 0 } }, assets: { has: () => false, names: () => [], mesh: () => { throw new Error('no meshes in tests'); } } } as unknown as Game;
  (g as any).props = createProps(g); (g as any).setpieces = createSetPieces(g); w = new World(g); (g as any).world = w; (g as any).vehicles = createVehicles(g); (g.vehicles as any).autoReset = false; if (!g.vehicles.player) g.vehicles.setPlayerCar('rivet'); v = g.vehicles.player; ev.on('smash', (e) => smashed.push(e.type)); ev.on('setPieceLanded', (e) => fired.push(e.id));
  const S: any[] = [w, g.vehicles, g.props, g.setpieces]; step = (n = 1) => { for (let i = 0; i < n; i++) { for (const s of S) s.fixedUpdate?.(1 / 60); physics.step(1 / 60); for (const s of S) s.postPhysics?.(1 / 60); time.now += 1 / 60; } }; step(2);
});

interface Run { done: boolean; s: number; air: number; low: number; slow: number; seconds: number; land: V3 | null; flipped: boolean; end: V3 }
/** Follow a line with the gas down. Speeds in m/s. */
function drive(pts: readonly V3[], v0: number, vmax: number, o: { boost?: boolean; limit?: number; until?: (r: { s: number }) => boolean } = {}): Run {
  g.props.restore(); smashed.length = 0; const L = arc(pts).at(-1)!, a = at(pts, 0.5); g.vehicles.place(v, { x: a.x, y: a.y + 0.2, z: a.z }, Math.atan2(-a.dx, -a.dz), v0, true); v.wrecked = false;
  let s = 0, air = 0, best = 0, low = 99, slow = 99, t = 0, done = false, flipped = false, flying = false; let land: V3 | null = null;
  for (; t < (o.limit ?? 90) * 60; t++) {
    let bd = 1e9, bs = s; for (let q = Math.max(0, s - 4); q < Math.min(L, s + 40); q += 1) { const p = at(pts, q), d = Math.hypot(p.x - v.pos.x, p.z - v.pos.z); if (d < bd) { bd = d; bs = q; } } s = bs; if (s > L - 8 || o.until?.({ s })) { done = true; break; }
    const k = at(pts, Math.min(L, s + 7 + v.speed * 0.42)), dx = k.x - v.pos.x, dz = k.z - v.pos.z, ang = Math.atan2(dx * v.right.x + dz * v.right.z, dx * v.fwd.x + dz * v.fwd.z), bend = Math.abs(ang), want = bend > 0.5 ? Math.min(vmax, 24) : vmax;
    v.input.steer = Math.max(-1, Math.min(1, ang * 2.6)); v.input.throttle = v.speed < want ? 1 : 0; v.input.brake = v.speed > want + 5 ? 1 : 0; v.input.drift = false; v.input.boost = !!o.boost && v.speed < want; if (o.boost) v.boost = v.boostMax;
    step(); if (t > 60) slow = Math.min(slow, v.speed); low = Math.min(low, v.pos.y - at(pts, s).y); if (v.up.y < 0.1) flipped = true;
    if (v.grounded === 0) { air += 1 / 60; if (air > 0.4) flying = true; } else { if (flying && !land) land = { ...v.pos }; best = Math.max(best, air); air = 0; }
  }
  return { done, s, air: Math.max(best, air), low, slow, seconds: t / 60, land, flipped, end: { ...v.pos } };
}
const back = (l: readonly V3[]): V3[] => [...l].reverse(), show = (r: Run) => JSON.stringify({ ...r, land: r.land && [r.land.x | 0, r.land.y | 0, r.land.z | 0], end: [r.end.x | 0, r.end.y | 0, r.end.z | 0] });

describe('the map', () => {
  test('one connected network that reaches every link', () => {
    expect(w.graph.problems).toEqual([]); for (const id of LINKS.redrock) { const n = NODE[id], j = w.graph.junctions.find((q) => q.node === id); expect(j, id).toBeTruthy(); expect([j!.pos.x, j!.pos.y, j!.pos.z]).toEqual([n.x, n.y, n.z]); }
    const f = w.graph.reachable(0); expect(f.every((x) => x === 1)).toBe(true); const ys = w.graph.segments.flatMap((s) => s.pts.map((p) => p.y)); expect(Math.min(...ys)).toBeLessThan(9); expect(Math.max(...ys)).toBeGreaterThan(69);
  });
  test('roads lie on the land and stay in the area', () => { const A = AREAS.redrock; for (const s of w.graph.segments) for (const p of s.pts) { expect(Math.abs(w.groundY(p.x, p.z) - p.y), `${s.road} ${p.x | 0},${p.z | 0}`).toBeLessThan(0.5); expect(p.x >= A.minX && p.x <= A.maxX + 1 && p.z >= A.minZ && p.z <= A.maxZ + 13).toBe(true); } });
  test('spawns stand on the ground, seven of them in the Bowl', () => { for (const [n, s] of Object.entries(w.spawns)) { const h = g.physics.ray({ x: s.pos.x + 0.037, y: s.pos.y + 1.5, z: s.pos.z + 0.041 }, { x: 0, y: -1, z: 0 }, 4, Layer.WORLD); expect(h, n).toBeTruthy(); expect(Math.abs(h!.dist - 1.5), n).toBeLessThan(0.45); } for (let i = 0; i < 7; i++) { const s = w.spawns[`arena_${i}`]; expect(Math.hypot((s.pos.x - BOWL.x) / BOWL.rx, (s.pos.z - BOWL.z) / BOWL.rz)).toBeLessThan(0.95); } });
  test('nothing solid in any lane', () => {
    const bad: string[] = []; for (const l of w.graph.lanes) for (let i = 0; i + 1 < l.pts.length; i++) { const a = l.pts[i], b = l.pts[i + 1], d = Math.hypot(b.x - a.x, b.z - a.z); if (d < 0.1) continue; for (const h of [0.8, 2.6]) for (const o of [-1.1, 1.1]) { const nx = -(b.z - a.z) / d * o, nz = (b.x - a.x) / d * o, q = g.physics.ray({ x: a.x + nx, y: a.y + h, z: a.z + nz }, { x: (b.x - a.x) / d, y: (b.y - a.y) / d, z: (b.z - a.z) / d }, d, Layer.WORLD | Layer.SETPIECE); if (q) bad.push(`${l.road} ${q.point.x.toFixed(0)},${q.point.y.toFixed(1)},${q.point.z.toFixed(0)}`); } }
    expect([...new Set(bad)].slice(0, 12)).toEqual([]);
  });
  test('budgets', () => {
    const s = w.stats; console.log('stats', JSON.stringify(s)); expect(s.triangles).toBeLessThan(160_000); expect(s.props).toBeGreaterThan(400); expect(s.props).toBeLessThan(900); expect(statSync('public/assets/map_redrock.bin').size).toBeLessThan(900 * 1024);
  });
  test('the mine can be seen from inside: walls, roof and floor face the driver', () => {
    const { b } = buildMap(1203, [redrock]), T: number[][] = []; for (const c of b.finishSteps()) { if (c.far) continue; const p = c.geometry.getAttribute('position').array, ix = c.geometry.index!.array; for (let i = 0; i < c.fullCount; i += 3) { const q: number[] = []; for (let k = 0; k < 3; k++) q.push(p[ix[i + k] * 3], p[ix[i + k] * 3 + 1], p[ix[i + k] * 3 + 2]); if (q[0] > -345 && q[0] < -30 && q[2] < -590 && q[2] > -810) T.push(q); } }
    /** Distance to the nearest face that is drawn. 0 = nothing, or the back of something (not drawn) comes clearly before it. */
    const hit = (o: V3, d: V3): number => { let front = 14, rear = 14; for (const [ax, ay, az, bx, by, bz, cx, cy, cz] of T) { const e1x = bx - ax, e1y = by - ay, e1z = bz - az, e2x = cx - ax, e2y = cy - ay, e2z = cz - az, px = d.y * e2z - d.z * e2y, py = d.z * e2x - d.x * e2z, pz = d.x * e2y - d.y * e2x, det = e1x * px + e1y * py + e1z * pz; if (Math.abs(det) < 1e-9) continue; const tx = o.x - ax, ty = o.y - ay, tz = o.z - az, u = (tx * px + ty * py + tz * pz) / det; if (u < 0 || u > 1) continue; const qx = ty * e1z - tz * e1y, qy = tz * e1x - tx * e1z, qz = tx * e1y - ty * e1x, k = (d.x * qx + d.y * qy + d.z * qz) / det; if (k < 0 || u + k > 1) continue; const r = (e2x * qx + e2y * qy + e2z * qz) / det; if (r > 0.02) { if (det > 0) front = Math.min(front, r); else rear = Math.min(rear, r); } } return front < 14 && rear > front - 0.6 ? front : 0; };
    const bad: string[] = []; for (let s = MINE_IN.from + 4; s < MINE_IN.to - 4; s += 7) { const a = at(MINE, s), o = { x: a.x + 0.013, y: a.y + 1.4, z: a.z + 0.017 }; for (const [n, d] of [['left', { x: a.dz, y: 0, z: -a.dx }], ['right', { x: -a.dz, y: 0, z: a.dx }], ['roof', { x: 0, y: 1, z: 0 }], ['floor', { x: 0, y: -1, z: 0 }]] as const) if (!hit(o, d)) bad.push(`${n} at ${s}`); } expect(bad).toEqual([]);
  });
  test('data: enough of everything, no id twice, everything on the ground', () => {
    const d = redrock.data!; expect(d.sites.map((s) => s.id)).toEqual(['checkout-time', 'off-the-rails', 'gravel-business']); expect(d.races.length).toBe(4); expect(new Set(d.races.map((r) => r.type)).size).toBe(3); const n = (k: string) => d.collectibles.filter((c) => c.kind === k && !c.secret).length; expect([n('billboard'), n('gate'), n('jump')]).toEqual([10, 10, 3]); expect(d.landmarks.length).toBeGreaterThanOrEqual(8);
    const ids = [...d.sites, ...d.races, ...d.collectibles, ...d.landmarks].map((q) => q.id); expect(new Set(ids).size).toBe(ids.length); for (const c of d.collectibles) { expect(Number.isFinite(c.pos.y), c.id).toBe(true); }
    for (const r of d.races) for (const c of [{ ...r.start, name: 'start' }, ...r.checkpoints]) { const y = c.y ?? w.groundY(c.x, c.z), sky = w.skyway.nearestLane({ x: c.x, y, z: c.z }, 12), road = w.graph.nearestLane({ x: c.x, y, z: c.z }, 60); expect(!!sky || !!road, `${r.id} ${c.name}`).toBe(true); }
  });
});

describe('driving', () => {
  for (const [id, speed] of [['rk_canyon', 52], ['rk_cliff', 44], ['rk_arroyo', 40], ['rk_notch', 44], ['rk_quarry', 36]] as const) test(`${id} both ways`, () => {
    for (const s of w.graph.segments.filter((q) => q.road === id)) void s; const l = roadLine(w.graph, id).slice(4, -4); for (const line of [offsetLine(l, 3), offsetLine(back(l), 3)]) { const r = drive(line, 25, speed, { limit: 80 }); expect(r.done, show(r)).toBe(true); expect(r.low, show(r)).toBeGreaterThan(-1.2); expect(r.slow, show(r)).toBeGreaterThan(9); }
  });
  test('the dry river, the haul ramp and the mine, both ways', () => { for (const [n, l] of [['river', RIVER], ['haul', HAUL], ['mine', MINE]] as const) for (const line of [l, back(l)]) { const r = drive(line, 22, n === 'haul' ? 34 : 26, { limit: 80 }); expect(r.done, n + show(r)).toBe(true); expect(r.slow, n + show(r)).toBeGreaterThan(4); } });
  test('the ground of the Bowl is where the wheels find it, bank included', () => { for (let i = 0; i < 40; i++) { const a = (i / 40) * Math.PI * 2 + 0.03; for (const [o, most] of [[-3, 0.2], [2, 0.2], [5, 0.3], [8, 0.45], [11, 0.7]] as const) { // groundY is a table of 0.5 m cells: the steeper the bank, the more one cell spans
      const x = BOWL.x + Math.cos(a) * (BOWL.rx + o), z = BOWL.z + Math.sin(a) * (BOWL.rz + o), h = g.physics.ray({ x, y: 60, z }, { x: 0, y: -1, z: 0 }, 60, Layer.WORLD); if (!h || 60 - h.dist > BOWL.rim + 0.3 || (o < 0 && 60 - h.dist > BOWL.floor + 0.3)) continue; expect(Math.abs(60 - h.dist - w.groundY(x, z)), `${x | 0},${z | 0} o=${o}`).toBeLessThan(most); } } });
  test('through the Bowl, in by one gate and out by the other, both ways', () => { for (const p of BOWLWAY) expect(Math.abs(w.groundY(p.x, p.z) - p.y), `${p.x},${p.z}`).toBeLessThan(0.7); for (const line of [BOWLWAY, back(BOWLWAY)]) { const r = drive(line, 20, 24, { limit: 60 }); expect(r.done, show(r)).toBe(true); expect(r.flipped, show(r)).toBe(false); } });
  test('the arroyo jump clears the river from both sides', () => {
    const a = ARROYO, A: V3[] = [a.a, a.lipA, a.lipB, a.b], run = (p: V3[], sp: number) => drive(p, 36, sp, { boost: true, limit: 20 }); for (const p of [A, back(A)]) for (const sp of [44, 60]) { const r = run(p, sp); expect(r.air, show(r)).toBeGreaterThan(0.9); expect(r.done, show(r)).toBe(true); const lip = p[2], d = r.land ? (r.land.x - lip.x) * (p[3].x - p[2].x) + (r.land.z - lip.z) * (p[3].z - p[2].z) : -1; expect(d, show(r)).toBeGreaterThan(-60); }
  });
  test('leaving the cliff road on purpose: down the scree onto the canyon floor, still rolling', () => {
    for (const [x, z0, z1, n] of [[-6, -716, -612, 'motel'], [-350, -689, -580, 'west']] as const) for (const speed of [18, 34, 48]) { const y = w.groundY(x, z0), r = drive([{ x, y, z: z0 }, { x, y: y - 20, z: (z0 + z1) / 2 }, { x, y: w.groundY(x, z1), z: z1 }], speed, speed, { limit: 14 }); expect(r.done, `${n} ${speed} ${show(r)}`).toBe(true); expect(v.wrecked, `${n} ${speed}`).toBe(false); }
  });
  test('the quarry gap: off the cliff road onto the steps and into the yard', () => { const z0 = -696, x = 586, y = w.groundY(x, z0), r = drive([{ x, y, z: z0 }, { x, y: 50, z: -640 }, { x, y: 38, z: -590 }], 36, 40, { limit: 14 }); expect(r.done, show(r)).toBe(true); expect(r.air, show(r)).toBeGreaterThan(1); });
  test('the Bowl holds a car that is trying to leave, and lets it in through the gate', () => {
    for (const h of [0.4, 2, 3.6, 5.2]) { const s = w.spawns.arena_0; g.vehicles.place(v, { x: BOWL.x, y: BOWL.floor + 2, z: BOWL.z }, h, 40, true); void s; for (let i = 0; i < 300; i++) { v.input.throttle = 1; v.input.steer = 0; v.input.boost = true; v.boost = v.boostMax; step(); } expect(v.pos.y).toBeGreaterThan(BOWL.floor - 1); const q = Math.hypot((v.pos.x - BOWL.x) / (BOWL.rx + BOWL.bank + 6), (v.pos.z - BOWL.z) / (BOWL.rz + BOWL.bank + 6)); expect(q, `heading ${h} at ${v.pos.x | 0},${v.pos.y | 0},${v.pos.z | 0}`).toBeLessThan(1.02); }
    const r = drive([{ x: 598, y: w.groundY(598, -562), z: -562 }, { x: 596, y: 36, z: -540 }, { x: 593, y: 28, z: -505 }, { x: BOWL.x, y: 28, z: -478 }], 20, 26, { limit: 12, until: ({ s }) => s > 62 }); expect(r.done, show(r)).toBe(true);
  });
});

describe('set pieces', () => {
  const car = (def: string, x: number, z: number, h = 0) => g.vehicles.spawn(def, 'traffic', { x, y: w.groundY(x, z) + 0.1, z }, h, { speed: 0, loose: true });
  test('water tower: flattens what is under it and washes the forecourt', () => {
    g.setpieces.restore(); g.props.restore(); g.vehicles.place(v, { x: 20, y: w.groundY(20, -486), z: -486 }, 0, 0, true); const a = [car('sedan', 108, -640), car('taxi', 92, -632), car('hatch', 84, -628), car('van', 112, -622)], p0 = a.map((q) => ({ ...q.pos })); step(30); expect(g.setpieces.fire('watertower', 1)).toBe(true); step(60 * 7); expect(fired).toContain('watertower');
    expect(a.filter((q) => q.wrecked).length).toBeGreaterThanOrEqual(3); expect(Math.max(...a.map((q, i) => Math.hypot(q.pos.x - p0[i].x, q.pos.z - p0[i].z)))).toBeGreaterThan(8); expect(g.props.smashed).toBeGreaterThan(5); for (const q of a) { expect(q.pos.y).toBeGreaterThan(w.groundY(q.pos.x, q.pos.z) - 1.5); g.vehicles.despawn(q); }
  });
  test('chimney: comes down along the quarry road', () => { const a = [car('boxtruck', 552, -575, 1), car('sedan', 566, -573, 1)]; step(20); expect(g.setpieces.fire('chimney', 1)).toBe(true); step(60 * 6); expect(fired).toContain('chimney'); expect(a.some((q) => q.wrecked)).toBe(true); for (const q of a) g.vehicles.despawn(q); });
  test('trestle: shuts the road, opens a ramp both ways', () => {
    const p = g.setpieces.list.find((q) => q.id === 'trestle')!; expect(p.cost).toBe(3); expect(p.routeBreaker).toBe(true); expect(g.setpieces.fire('trestle', 1)).toBe(true); step(60 * 5); expect(fired).toContain('trestle');
    const l = roadLine(w.graph, 'rk_canyon'), S = arc(l); let s0 = 0, best = 1e9; for (let q = 700; q < 900; q++) { const d = Math.abs(at(l, q).x + 120); if (d < best) { best = d; s0 = q; } } const part = l.filter((_, i) => S[i] > s0 - 110 && S[i] < s0 + 110);
    for (const line of [part, back(part)]) { const r = drive(line, 34, 46, { limit: 14 }); expect(r.done, show(r)).toBe(true); expect(r.air, show(r)).toBeGreaterThan(0.35); }
    for (const o of [-8, 8]) { const r = drive(offsetLine(part, o), 25, 30, { limit: 7 }); expect(r.done, `side ${o} is shut ${show(r)}`).toBe(false); }
    g.setpieces.restore(); step(5); const r = drive(part, 30, 40, { limit: 14 }); expect(r.done, show(r)).toBe(true); expect(r.air).toBeLessThan(0.3);
  });
});
