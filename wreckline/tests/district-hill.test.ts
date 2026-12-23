import { beforeAll, describe, expect, test, vi } from 'vitest';
import { Events } from '../src/core/events';
import { Layer } from '../src/core/contracts';
import { initRapier, Physics } from '../src/physics/physics';
import { buildMap, type BuiltMap } from '../src/world/world';
import { ring } from '../src/world/districts/ring';
import { DISTRICTS } from '../src/world/districts/index';
import { hill } from '../src/world/districts/hill';
import { hillData } from '../src/world/districts/hill-data';
import { DAM, RUNWAY, SPILL } from '../src/world/districts/hill-road';
import { LINKS } from '../src/world/districts/plan';
import type { Game } from '../src/core/contracts';
import type { V3, Vehicle } from '../src/core/types';
import { Rng } from '../src/core/rng';
import { createSave } from '../src/core/save';
import { createProps } from '../src/world/props';
import { createSetPieces } from '../src/world/setpieces';
import { createVehicles } from '../src/vehicle/vehicles';
import { World } from '../src/world/world';
import { along, lengthOf } from '../src/world/roads';
import { spot } from '../src/world/districts/ring-kit';
import { PLAN, slipLine } from '../src/world/districts/ring';
import { LEGS } from '../src/world/districts/ring-road';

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
  test('data and budgets', () => { const ids = [...hillData.races, ...hillData.collectibles, ...hillData.landmarks].map((q) => q.id); expect(new Set(ids).size).toBe(ids.length); for (const k of ['billboard', 'gate', 'jump']) expect(hillData.collectibles.filter((c) => c.kind === k).length, k).toBeGreaterThanOrEqual(2); expect(map.b.triangles).toBeLessThan(260000); expect(map.b.props.filter((m) => m.type.startsWith('pine_')).length).toBeGreaterThan(250); });
});

/** The real car, real physics, real props on ring and hill. */
describe('driving ring and hill', () => {
  let g: Game, w: World, v: Vehicle, step: (n?: number) => void;
  beforeAll(async () => {
    await initRapier(); const ev = new Events(), physics = new Physics(ev), time = { now: 0, real: 0, scale: 1, frame: 0 };
    g = { events: ev, rng: new Rng(3), time, physics, playing: true, paused: false, save: createSave(null as never), sky: { w: { wet: 0, rain: 0, storm: 0, wind: 0 } }, assets: { has: () => false, names: () => [], mesh: () => { throw new Error('no meshes in tests'); } } } as unknown as Game;
    (g as any).props = createProps(g); (g as any).setpieces = createSetPieces(g); w = new World(g, true, process.env.ALONE ? [ring, hill] : DISTRICTS); (g as any).world = w; (g as any).vehicles = createVehicles(g); (g.vehicles as any).autoReset = false; if (!g.vehicles.player) g.vehicles.setPlayerCar('rivet'); v = g.vehicles.player;
    const S: any[] = [g.world, g.vehicles, g.props, g.setpieces]; step = (n = 1) => { for (let i = 0; i < n; i++) { for (const q of S) q.fixedUpdate?.(1 / 60); physics.step(1 / 60); for (const q of S) q.postPhysics?.(1 / 60); time.now += 1 / 60; } };
  }, 90_000);
  interface Run { done: boolean; slow: number; top: number; air: number; flipped: boolean; seconds: number; land: V3 | null; low: number; at: string }
  function drive(pts: V3[], v0: number, vmax: number, o: { limit?: number; boost?: boolean; stopOnLand?: boolean; corner?: number } = {}): Run {
    g.props.restore(); const a = along(pts, 0.1), L = lengthOf(pts); g.vehicles.place(v, { x: pts[0].x, y: pts[0].y + 0.1, z: pts[0].z }, Math.atan2(-a.d.x, -a.d.z), v0, true); v.wrecked = false; let s = 0, air = 0, best = 0, slow = 1e9, top = 0, done = false, flipped = false, land: V3 | null = null, low = 1e9, at = '', t = 0;
    for (; t < (o.limit ?? 60) * 60; t++) {
      let bd = 1e9, bs = s; for (let q = Math.max(0, s - 4); q < Math.min(L, s + 40); q += 1) { const p = along(pts, q).p, d = Math.hypot(p.x - v.pos.x, p.z - v.pos.z); if (d < bd) { bd = d; bs = q; } } s = bs; if (s > L - 6) { done = true; break; }
      const p0 = along(pts, s), look = along(pts, Math.min(L, s + 7 + v.speed * 0.34)), far = along(pts, Math.min(L, s + 10 + v.speed * 0.9)), ex = v.pos.x - p0.p.x, ez = v.pos.z - p0.p.z, wide = -p0.d.z * ex + p0.d.x * ez, soon = along(pts, Math.min(L, s + 5 + v.speed * 0.3)), kap = Math.atan2(p0.d.x * soon.d.z - p0.d.z * soon.d.x, p0.d.x * soon.d.x + p0.d.z * soon.d.z) / (5 + v.speed * 0.3), dx = look.p.x - v.pos.x, dz = look.p.z - v.pos.z, ang = Math.atan2(dx * v.right.x + dz * v.right.z, dx * v.fwd.x + dz * v.fwd.z), bend = Math.abs(Math.atan2(p0.d.x * far.d.z - p0.d.z * far.d.x, p0.d.x * far.d.x + p0.d.z * far.d.z)) / (10 + v.speed * 0.9), want = Math.min(vmax, Math.sqrt((o.corner ?? 16) / Math.max(1e-4, bend)));
      v.input.steer = Math.max(-1, Math.min(1, ang * 2.6 - wide * 0.05 + (kap * v.speed * v.speed) / 26)); v.input.throttle = v.speed < want ? 1 : 0; v.input.brake = v.speed > want + 5 ? 1 : 0; v.input.boost = !!o.boost && v.speed < want; v.input.drift = false; if (o.boost) v.boost = v.boostMax;
      step(); top = Math.max(top, v.speed); if (t > 60 && v.speed < slow) { slow = v.speed; at = `${v.pos.x.toFixed(0)},${v.pos.y.toFixed(1)},${v.pos.z.toFixed(0)}`; } if (v.up.y < 0.2) flipped = true; low = Math.min(low, v.pos.y - w.groundY(v.pos.x, v.pos.z));
      if (v.grounded === 0) air += 1 / 60; else { if (air > 0.5 && !land) { land = { ...v.pos }; if (o.stopOnLand) { step(90); if (v.up.y < 0.2) flipped = true; best = Math.max(best, air); done = true; break; } } best = Math.max(best, air); air = 0; }
    }
    return { done, slow, top, air: best, flipped, seconds: t / 60, land, low, at };
  }
  /** Line down the middle of the right (way 1) or left (way -1) carriageway of one road or a chain of them. */
  const lane = (ids: string[], way: 1 | -1, off = 5): V3[] => { const out: V3[] = []; for (const id of ids) { const segs = w.graph.segments.filter((q) => q.road === id); for (const q of way > 0 ? segs : [...segs].reverse()) { const L = lengthOf(q.pts), l: V3[] = []; for (let s = 1; s < L; s += 6) { const c = spot(q.pts, s, off * way); l.push({ x: c.x, y: c.y, z: c.z }); } out.push(...(way > 0 ? l : l.reverse())); } } return out; };
  test('a flying lap of the Wreckline, both ways', () => {
    const ids = LEGS.map((l) => l.id); let r = drive(lane(ids, 1, 6), 40, 72, { limit: 90, boost: true, corner: 13 }); console.log('lap', JSON.stringify(r)); expect(r.done, JSON.stringify(r)).toBe(true); expect(r.flipped).toBe(false); expect(r.slow, r.at).toBeGreaterThan(28); expect(r.top).toBeGreaterThan(55); expect(r.low).toBeGreaterThan(-1.2);
    step(660); // let the bits of the first lap fade away
    r = drive(lane([...ids].reverse(), -1, 6), 40, 72, { limit: 90, boost: true, corner: 13 }); console.log('lap back', JSON.stringify(r)); expect(r.done, JSON.stringify(r)).toBe(true); expect(r.flipped).toBe(false); expect(r.slow, r.at).toBeGreaterThan(28);
  });
  test.each(['hill-hairpin', 'hill-switch', 'hill-dam', 'hill-flood', 'hill-down'])('%s both ways', (id) => { for (const way of [1, -1] as const) { const r = drive(lane([id], way, 2.5), 14, 30, { limit: 70, corner: 11 }); expect(r.done, `${id} ${way} ${JSON.stringify(r)}`).toBe(true); expect(r.flipped, `${id} ${way}`).toBe(false); expect(r.slow, `${id} ${way} at ${r.at}`).toBeGreaterThan(4); } });
  test('the mega jump lands downtown on its wheels', () => { const e = RUNWAY[RUNWAY.length - 1], r = drive([...RUNWAY, { x: e.x - 120, y: 60, z: e.z - 10 }, { x: e.x - 480, y: 0, z: -4 }], 30, 76, { limit: 30, boost: true, stopOnLand: true, corner: 60 }); console.log('mega', JSON.stringify(r)); expect(r.land, JSON.stringify(r)).toBeTruthy(); expect(r.air).toBeGreaterThan(2.4); expect(r.land!.x).toBeLessThan(545); expect(r.flipped).toBe(false); });
  test('every kicker over the edge ends on the ground below', () => {
    for (const [id, p] of Object.entries(PLAN)) for (const k of p.weak.filter((q) => q.ramp)) { const q = w.graph.segments.find((c) => c.road === id)!, node = q.full[0], t0 = Math.hypot(q.pts[0].x - node.x, q.pts[0].z - node.z), s = k.s - t0, l = slipLine(q.pts, s, k.side, q.halfWidth), run: V3[] = []; for (let d = -130; d < -66; d += 8) { const c = spot(q.pts, Math.max(1, Math.min(lengthOf(q.pts) - 1, s + d * k.side)), k.side * 6); if (!run.length || Math.hypot(c.x - run[run.length - 1].x, c.z - run[run.length - 1].z) > 3) run.push({ x: c.x, y: c.y, z: c.z }); } const E = l[l.length - 1], F = l[l.length - 3], dx = E.x - F.x, dz = E.z - F.z, n = Math.hypot(dx, dz), pts = [...run, ...l.slice(2), { x: E.x + (dx / n) * 160, y: 0, z: E.z + (dz / n) * 160 }]; const r = drive(pts, 34, 56, { limit: 14, boost: true, stopOnLand: true, corner: 60 }); console.log(id, JSON.stringify(r)); expect(r.land, `${id} ${JSON.stringify(r)}`).toBeTruthy(); expect(r.flipped, `${id} ${JSON.stringify(r)}`).toBe(false); }
  });
  test('dirt tracks and the fire break', () => { const mine = new Set([ring, hill].flatMap((d) => d.skyways!().roads.map((r) => r.id))); for (const q of w.skyway.segments) { if (q.road === 'hill-runway' || q.road.startsWith('wild-') || !mine.has(q.road)) continue; const l = q.pts.map((p) => ({ x: p.x, y: w.groundY(p.x, p.z), z: p.z })), r = drive(l, 16, 26, { limit: 60, corner: 10 }); expect(r.done, `${q.road} ${JSON.stringify(r)}`).toBe(true); expect(r.flipped, q.road).toBe(false); } });
  test('the dam gate washes the ford clean', () => {
    g.props.restore(); const pod = g.vehicles.spawn('sedan', 'traffic', { x: 646, y: w.groundY(646, -213) + 0.5, z: -213 }, 0); g.vehicles.place(v, { x: 700, y: 60, z: 40 }, 0, 0, true); step(30); const x0 = pod.pos.x; expect(g.setpieces.list.some((p) => p.id === 'damgate')).toBe(true); expect(g.setpieces.fire('damgate', 1)).toBe(true); step(60 * 9); expect(pod.wrecked).toBe(true); expect(x0 - pod.pos.x, `moved from ${x0.toFixed(0)} to ${pod.pos.x.toFixed(0)},${pod.pos.y.toFixed(0)},${pod.pos.z.toFixed(0)}`).toBeGreaterThan(25); expect(Number.isFinite(pod.pos.y)).toBe(true);
  });
  test('the sea takes a car: spray all the way, a short glide, written off after two seconds', () => {
    const X = 330, n = { splash: 0 } as Record<string, number>; (g as any).fx = { burst: (k: string) => { n[k] = (n[k] ?? 0) + 1; }, shake() {}, slowmo() {}, impactFrame() {} }; let shore = 830; while (w.groundY(X, shore) > -1.7) shore += 1; g.vehicles.place(v, { x: X, y: w.groundY(X, shore - 12) + 0.2, z: shore - 12 }, Math.PI, 42, true); v.wrecked = false; const z0 = v.pos.z, log: string[] = []; let gone = 0;
    for (let i = 1; i <= 210; i++) { step(); if (i % 15 === 0) log.push(`${(i / 60).toFixed(2)} s: bed ${w.groundY(X, v.pos.z).toFixed(1)}, water ${w.horizon.waterAt(v.pos.x, v.pos.z)}, ${v.speed.toFixed(0)} m/s, ${(v.pos.z - z0).toFixed(0)} m, y ${v.pos.y.toFixed(1)}, ${n.splash} splashes`); if (i === 90) expect(Math.hypot(v.vel.x, v.vel.z)).toBeLessThan(16); if (v.wrecked && !gone) gone = i / 60; }
    console.log(log.join('\n'), 'written off after', gone); delete (g as any).fx; expect(n.splash).toBeGreaterThan(6); expect(gone).toBeGreaterThan(1.4); expect(gone).toBeLessThan(3.4); expect(v.pos.z - z0).toBeLessThan(62);
  });
  test('driving into the lake splashes, sinks and writes the car off', () => { g.vehicles.place(v, { x: 873, y: 51, z: -197 }, 0, 10, true); v.wrecked = false; step(220); expect(v.wrecked).toBe(true); expect(w.horizon.waterAt(873, -197)).toBe(DAM.water); expect(w.horizon.waterAt(0, 0)).toBeNull(); expect(w.horizon.waterAt(100, 1000)).toBe(-2); });
});
