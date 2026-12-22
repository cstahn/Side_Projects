/** Candy Coast: streets, ground, ways through, set pieces, data. Builds only this district. */
import { beforeAll, describe, expect, test, vi } from 'vitest';
import { Events } from '../src/core/events';
import { Layer } from '../src/core/contracts';
import { Rng } from '../src/core/rng';
import type { Game } from '../src/core/contracts';
import type { V3, Vehicle } from '../src/core/types';
import { createSave } from '../src/core/save';
import { initRapier, Physics } from '../src/physics/physics';
import { createProps } from '../src/world/props';
import { createSetPieces, type SetPieces } from '../src/world/setpieces';
import { createVehicles } from '../src/vehicle/vehicles';
import { buildMap, type BuiltMap } from '../src/world/world';
import { along, lengthOf } from '../src/world/roads';
import { LINKS } from '../src/world/districts/plan';
import { candy } from '../src/world/districts/candy';
import { DECK, DODGEMS, DRAIN, MINE, PLANK, TOWN } from '../src/world/districts/candy-plan';
import type { Boardwalk, FerrisWheel, GiantCone } from '../src/world/setpieces/candy';

vi.setConfig({ testTimeout: 120_000 });
let map: BuiltMap, g: Game, ev: Events, v: Vehicle, step: (n?: number) => void, ph: Physics, sp: SetPieces;
beforeAll(async () => {
  await initRapier(); ev = new Events(); map = buildMap(1203, [candy]); ph = new Physics(ev); const time = { now: 0, real: 0, scale: 1, frame: 0 }; map.terrain.colliders(ph); map.b.colliders(ph);
  const world = { lanes: map.graph.lanes, roads: map.graph.roads, groundY: map.b.groundY, terrain: map.terrain, anchors: map.b.anchors, nearestLane: (p: V3, m?: number) => map.graph.nearestLane(p, m), laneAt: () => {}, resetPoint: (p: V3) => map.graph.resetPoint(p), signal: () => 'go' };
  g = { events: ev, rng: new Rng(3), time, physics: ph, world, playing: true, paused: false, save: createSave(null as never), sky: { w: { wet: 0, rain: 0, storm: 0, wind: 0 } }, assets: { has: () => false, names: () => [] } } as unknown as Game;
  (g as any).props = createProps(g); (g as any).setpieces = sp = createSetPieces(g); map.b.placeProps(g); (g as any).vehicles = createVehicles(g); (g.vehicles as any).autoReset = false; if (!g.vehicles.player) g.vehicles.setPlayerCar('rivet'); v = g.vehicles.player; void sp.list;
  const S: any[] = [g.vehicles, g.props, g.setpieces]; step = (n = 1) => { for (let i = 0; i < n; i++) { for (const s of S) s.fixedUpdate?.(1 / 60); ph.step(1 / 60); for (const s of S) s.postPhysics?.(1 / 60); time.now += 1 / 60; time.frame++; } }; step(1);
}, 120_000);

const down = { x: 0, y: -1, z: 0 }, HARD = Layer.WORLD | Layer.SETPIECE;
function blocked(p: V3, heading: number, half = { x: 1, y: 0.6, z: 2.2 }, lift = 0.5): string | null {
  const s = new ph.R.Cuboid(half.x, half.y, half.z), c = ph.world.intersectionWithShape({ x: p.x, y: p.y + lift + half.y, z: p.z }, { x: 0, y: Math.sin(heading / 2), z: 0, w: Math.cos(heading / 2) }, s, undefined, ph.groups(0xffff, HARD)); if (!c) return null; const r = ph.ref(c.handle), t = c.translation(); return `${r && 'surface' in r ? r.surface : r?.kind} at ${t.x.toFixed(1)}, ${t.y.toFixed(1)}, ${t.z.toFixed(1)}`;
}
const P = (...a: [number, number, number?][]): V3[] => a.map(([x, z, y]) => ({ x, z, y: y ?? map.b.groundY(x, z) }));
interface Run { done: boolean; seconds: number; slow: number; top: number; air: number; end: V3; land: V3 | null; flipped: boolean; at: string }
/** Follow a line with the gas down. */
function drive(pts: V3[], v0: number, vmax: number | ((s: number) => number), limit = 30, boost = false): Run {
  g.props.restore(); const a = along(pts, 0.1), h = Math.atan2(-a.d.x, -a.d.z); g.vehicles.place(v, { ...pts[0], y: pts[0].y + 0.1 }, h, v0, true); v.wrecked = false; const L = lengthOf(pts), want = typeof vmax === 'number' ? () => vmax : vmax;
  let s = 0, t = 0, slow = 1e9, top = 0, air = 0, best = 0, flipped = false, done = false, land: V3 | null = null, at = ''; for (; t < limit * 60; t++) {
    let bd = 1e9, bs = s; for (let q = Math.max(0, s - 4); q < Math.min(L, s + 60); q += 1) { const p = along(pts, q).p, d = Math.hypot(p.x - v.pos.x, p.z - v.pos.z); if (d < bd) { bd = d; bs = q; } } s = bs; if (s > L - 5) { done = true; break; }
    const k = along(pts, Math.min(L, s + 6 + v.speed * 0.32)).p, dx = k.x - v.pos.x, dz = k.z - v.pos.z, ang = Math.atan2(dx * v.right.x + dz * v.right.z, dx * v.fwd.x + dz * v.fwd.z); v.input.steer = Math.max(-1, Math.min(1, ang * 2.6)); v.input.throttle = v.speed < want(s) ? 1 : 0; v.input.brake = v.speed > want(s) + 4 ? 1 : 0; v.input.boost = boost; if (boost) v.boost = v.boostMax; v.input.drift = false;
    step(); if (t > 40 && v.speed < slow) { slow = v.speed; at = `${v.pos.x.toFixed(0)}, ${v.pos.y.toFixed(1)}, ${v.pos.z.toFixed(0)}`; } top = Math.max(top, v.speed); if (v.up.y < 0.2) flipped = true; if (!v.grounded) { air += 1 / 60; best = Math.max(best, air); } else { if (air > 0.4 && !land) land = { ...v.pos }; air = 0; }
  } return { done, seconds: t / 60, slow, top, air: best, end: { ...v.pos }, land, flipped, at };
}

describe('streets', () => {
  test('graph is sound and reaches all neighbours', () => { expect(map.graph.problems).toEqual([]); const ids = new Set(map.graph.junctions.map((j) => j.node)); for (const n of LINKS.candy) expect(ids.has(n), n).toBe(true); });
  test('junctions are level, so that their plates meet the roads', () => { const bad: string[] = []; for (const j of map.graph.junctions) if (j.node.startsWith('c')) for (const a of j.arms) if (Math.abs(a.pos.y - j.pos.y) > 0.08) bad.push(`${j.node} ${map.graph.segments[a.segment].road}: ${a.pos.y.toFixed(2)} vs ${j.pos.y}`); expect(bad).toEqual([]); });
  test('no holes in the town, on the beach or on the pier', () => { const bad: string[] = []; for (let x = TOWN[0][0] - 30; x < 700; x += 7) for (let z = 520; z < 846; z += 7) { const h = ph.ray({ x: x + 0.37, y: 120, z: z + 0.41 }, down, 200, HARD); if (!h || h.point.y < -4) bad.push(`${x}, ${z}: ${h?.point.y}`); } expect(bad.slice(0, 25)).toEqual([]); });
  test('every lane is free of solid things and lies on something', () => {
    const bad: string[] = [], o = { pos: { x: 0, y: 0, z: 0 }, dir: { x: 0, y: 0, z: 0 } };
    for (const l of map.graph.lanes) for (let s = 0; s <= l.len; s += 3) { map.graph.laneAt(l, s, o); const h = blocked(o.pos, Math.atan2(-o.dir.x, -o.dir.z)); if (h) bad.push(`${l.road} (${o.pos.x.toFixed(0)}, ${o.pos.z.toFixed(0)}) hits ${h}`); const y = ph.ray({ x: o.pos.x, y: o.pos.y + 1.5, z: o.pos.z }, down, 6, HARD); if (!y || Math.abs(y.point.y - o.pos.y) > 0.25) bad.push(`${l.road} (${o.pos.x.toFixed(0)}, ${o.pos.z.toFixed(0)}) floor ${y?.point.y.toFixed(2)} lane ${o.pos.y.toFixed(2)}`); }
    expect([...new Set(bad)].slice(0, 30)).toEqual([]);
  });
  test('breakable things stay out of the lanes', () => { const bad: string[] = []; for (const p of map.b.props) { const n = map.graph.nearestLane(p, 4, undefined, true); if (n && n.dist < 1.5 && Math.abs(p.y - map.b.groundY(p.x, p.z)) < 1 && !['cone'].includes(p.type)) bad.push(`${p.type} ${p.x.toFixed(1)}, ${p.z.toFixed(1)} ${n.lane.road} ${n.dist.toFixed(1)}`); } expect(bad.slice(0, 30)).toEqual([]); });
  test('groundY is what a car stands on', () => { const bad: string[] = []; let n = 0; for (let x = -260; x < 556; x += 6.3) for (let z = 540; z < 774; z += 6.3) { const y = map.b.groundY(x, z); if ([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, c]) => Math.abs(map.b.groundY(x + a, z + c) - y) > 0.12)) continue; const h = ph.ray({ x, y: y + 0.7, z }, down, 3, HARD); if (!h || h.dist < 0.01) continue; n++; if (Math.abs(h.point.y - y) > 0.12) bad.push(`${x.toFixed(0)}, ${z.toFixed(0)}: ${y.toFixed(2)} vs ${h.point.y.toFixed(2)}`); } expect(n).toBeGreaterThan(2500); expect(bad.slice(0, 20)).toEqual([]); });
});

const report = (n: string, r: Run) => console.log(`${n}: ${r.done ? 'done' : 'STUCK'} ${r.seconds.toFixed(1)} s, slowest ${r.slow.toFixed(0)} at ${r.at}, top ${r.top.toFixed(0)}, air ${r.air.toFixed(2)}${r.land ? `, landed ${r.land.x.toFixed(0)}, ${r.land.y.toFixed(1)}, ${r.land.z.toFixed(0)}` : ''}${r.flipped ? ', FLIPPED' : ''}`);
/** Middle of a road, a lane's width to the right. */
function road(id: string, rev = false): V3[] { const out: V3[] = []; for (const s of map.graph.segments) if (s.road === id) out.push(...(out.length ? s.full.slice(1) : s.full)); const l = rev ? out.reverse() : out; return l.map((p, i) => { const a = l[Math.max(0, i - 1)], b = l[Math.min(l.length - 1, i + 1)], q = Math.hypot(b.x - a.x, b.z - a.z), w = id === 'cblvd' ? 4.6 : 2.6; return { x: p.x - ((b.z - a.z) / q) * w, y: p.y, z: p.z + ((b.x - a.x) / q) * w }; }); }
describe('driving', () => {
  for (const id of MINE) if (id !== 'cgate') for (const rev of [false, true]) test(`${id} ${rev ? 'back' : 'there'}`, () => { const r = drive(road(id, rev), 15, id === 'cblvd' ? 38 : 20, 60); report(id, r); expect(r.done, `stopped at ${r.end.x.toFixed(0)}, ${r.end.y.toFixed(1)}, ${r.end.z.toFixed(0)}`).toBe(true); expect(r.slow).toBeGreaterThan(5); expect(r.flipped).toBe(false); });
  const ways: [string, V3[] | (() => V3[]), number, number][] = [
    ['the Thread', () => P([-200, 620], [-150, 619], [-86, 621], [-57, 621], [40, 621], [80, 621], [130, 612], [170, 597], [200, 594], [271, 594], [299, 594], [340, 598], [370, 618], [430, 624], [492, 620]), 14, 20],
    ['Needle Alley', () => P([139, 552], [139, 600], [139, 674]), 14, 26], ['storm drain', () => [...P([214, 592], [214, 603]), { x: 214, y: 3, z: 630 }, { x: 214, y: 0.4, z: 652 }, { x: 214, y: 0.35, z: 700 }, { x: 214, y: 0.35, z: 762 }, { x: 214, y: 1, z: 784 }, ...P([216, 794], [226, 802])], 14, 24],
    ['dodgem hall', () => P([125.5, 668], [125.5, 690], [131, 712], [131, 748]), 10, 16], ['under the pier', () => [{ x: -40, y: 0, z: 822 }, { x: 0, y: 0, z: 824 }, { x: 60, y: 0, z: 824 }, { x: 122, y: 0, z: 824 }, { x: 140, y: 0, z: 826 }], 16, 24],
    ['beach run', () => P([-206, 784], [-200, 812], [-120, 822], [-40, 822]), 10, 26], ['lido steps up', () => P([246, 836], [262, 806], [262, 776], [262, 762]), 12, 18], ['drained pool', () => P([334, 672], [334, 684], [334, 698], [334, 712], [334, 740]), 10, 18],
    ['the Long Plank', () => [{ x: 18, y: DECK, z: 946 }, ...PLANK, ...P([-206, 820], [-206, 780], [-206, 764])], 14, 30], ['market to Marzipan', () => P([12, 656], [10, 640], [0, 624], [-10, 604], [-10, 582]), 8, 14],
  ];
  for (const [n, l, v0, vm] of ways) test(n, () => { const r = drive(typeof l === 'function' ? l() : l, v0, vm, 40); report(n, r); expect(r.done, `stopped at ${r.end.x.toFixed(0)}, ${r.end.y.toFixed(1)}, ${r.end.z.toFixed(0)}`).toBe(true); expect(r.slow).toBeGreaterThan(3.5); expect(r.flipped).toBe(false); });
});
describe('big jumps', () => {
  test('over the boulevard from the dodgem roof', () => { const pts = [...P([139, 556], [139, 620]), ...P([139, 672]), { x: 139, y: 7.7, z: 706 }, { x: 139, y: 11.3, z: 736 }, { x: 139, y: 10, z: 760 }, ...P([140, 800], [150, 822])]; const r = drive(pts, 24, 60, 20, true); report('roof', r); expect(r.air).toBeGreaterThan(0.8); expect(r.land!.z).toBeGreaterThan(770); expect(r.flipped).toBe(false); });
  test('minigolf', () => { const pts = [...P([-58, 773], [-84, 784], [-110, 791]), ...P([-146, 791], [-161, 791]), { x: -190, y: 5, z: 791 }, ...P([-206, 792], [-226, 798])]; const r = drive(pts, 24, 45, 20, true); report('golf', r); expect(r.air).toBeGreaterThan(0.6); expect(r.flipped).toBe(false); });
  test('boats', () => { const pts = P([470, 800], [520, 806], [541, 806], [555, 806], [600, 806], [640, 800]); const r = drive(pts, 24, 50, 20, true); report('boats', r); expect(r.air).toBeGreaterThan(0.6); expect(r.land!.x).toBeGreaterThan(583); expect(r.flipped).toBe(false); });
});
void DODGEMS; void DRAIN; type _ = Boardwalk | FerrisWheel | GiantCone;
