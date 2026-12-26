/** Candy Coast: streets, ground, ways through, set pieces, data. Builds only this district. */
import { statSync } from 'node:fs';
import { beforeAll, describe, expect, test, vi } from 'vitest';
import { Events } from '../src/core/events';
import { Layer } from '../src/core/contracts';
import { Rng } from '../src/core/rng';
import type { Game } from '../src/core/contracts';
import type { V3, Vehicle } from '../src/core/types';
import { createSave } from '../src/core/save';
import { initRapier, Physics } from '../src/physics/physics';
import { createProps } from '../src/world/props';
import { PROPS } from '../src/world/propdefs';
import { createSetPieces, type SetPieces } from '../src/world/setpieces';
import { createVehicles } from '../src/vehicle/vehicles';
import { buildMap, type BuiltMap } from '../src/world/world';
import { along, lengthOf } from '../src/world/roads';
import { LINKS } from '../src/world/districts/plan';
import { candy } from '../src/world/districts/candy';
import { beachY, candyWays, DECK, DRAIN, MINE, PLANK, shoreZ, SLOPES, TOWN } from '../src/world/districts/candy-plan';
import { DUNES } from '../src/world/districts/candy-beach';
import { navOf, type Nav } from '../src/rivals/nav';
import type { Boardwalk, FerrisWheel, GiantCone } from '../src/world/setpieces/candy';

vi.setConfig({ testTimeout: 120_000 });
let map: BuiltMap, g: Game, ev: Events, v: Vehicle, step: (n?: number) => void, ph: Physics, sp: SetPieces;
beforeAll(async () => {
  await initRapier(); ev = new Events(); map = buildMap(1203, [candy]); ph = new Physics(ev); const time = { now: 0, real: 0, scale: 1, frame: 0 }; map.terrain.colliders(ph); map.b.colliders(ph);
  const world = { graph: map.graph, skyway: map.skyway, lanes: map.graph.lanes, roads: map.graph.roads, groundY: map.b.groundY, terrain: map.terrain, anchors: map.b.anchors, nearestLane: (p: V3, m?: number) => map.graph.nearestLane(p, m), laneAt: () => {}, resetPoint: (p: V3) => map.graph.resetPoint(p), signal: () => 'go' };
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
    ['beach run', () => P([-234, 784], [-226, 808], [-120, 822], [-40, 822]), 10, 26], ['lido steps up', () => P([246, 836], [262, 806], [262, 776], [262, 762]), 12, 18], ['drained pool', () => P([334, 672], [334, 684], [334, 698], [334, 712], [334, 740]), 10, 18],
    ['the Long Plank', () => [{ x: 18, y: DECK, z: 946 }, ...PLANK, ...P([-218, 818], [-232, 800], [-234, 780], [-234, 762])], 14, 24], ['market to Marzipan', () => P([12, 656], [10, 640], [0, 624], [-10, 604], [-10, 582]), 8, 14],
  ];
  for (const [n, l, v0, vm] of ways) test(n, () => { const r = drive(typeof l === 'function' ? l() : l, v0, vm, 40); report(n, r); expect(r.done, `stopped at ${r.end.x.toFixed(0)}, ${r.end.y.toFixed(1)}, ${r.end.z.toFixed(0)}`).toBe(true); expect(r.slow).toBeGreaterThan(3.5); expect(r.flipped).toBe(false); });
});
/** Playtest 5: THE END, MIND THE SEA. The railing stopped a car dead; now everything there breaks. */
describe('the end of the pier', () => {
  test.each([[60, 30], [60, 48], [71.5, 24], [52.6, 30], [12, 16], [104, 26]])('x %i at %i m/s: through the rail and into the sea', (x, sp) => { g.props.restore(); let hits = 0; const off = ev.on('smash', () => { hits++; }); g.vehicles.place(v, { x, y: DECK + 0.1, z: 962 }, Math.PI, sp, true); v.wrecked = false; v.input.steer = 0; v.input.brake = 0; v.input.boost = false; v.input.throttle = 1; let out = 0, t = 0; for (; t < 240 && v.pos.y > -1.5; t++) { step(); if (!out && v.pos.z > 984) out = v.speed; } (off as unknown as (() => void) | undefined)?.(); expect(v.pos.z, 'over the edge').toBeGreaterThan(986); expect(v.wrecked).toBe(false); expect(out, 'speed behind the rail').toBeGreaterThan(sp * 0.9); expect(hits).toBeGreaterThan(0); g.props.restore(); });
});
describe('big jumps', () => {
  test('over the boulevard from the dodgem roof', () => { const pts = [...P([139, 556], [139, 620]), ...P([139, 672]), { x: 139, y: 7.7, z: 706 }, { x: 139, y: 11.3, z: 736 }, { x: 139, y: 10, z: 760 }, ...P([139, 800], [139, 830], [142, 850])]; const r = drive(pts, 24, 60, 20); report('roof', r); const q = drive(pts, 24, 60, 20, true); report('roof with boost', q); expect(q.air).toBeGreaterThan(1); expect(r.air).toBeGreaterThan(0.8); expect(r.land!.z).toBeGreaterThan(770); expect(r.flipped).toBe(false); });
  test('minigolf', () => { const L = (t: number): [number, number] => [-154 - 0.955 * t, 791 + 0.296 * t], pts = [...P([-20, 753], [-60, 763], L(-56), L(-20), L(-9), L(8)), { x: L(34)[0], y: 5, z: L(34)[1] }, ...P([-226, 812], [-262, 818], [-290, 814])]; const r = drive(pts, 20, 45, 20); report('golf', r); expect(r.air).toBeGreaterThan(0.6); expect(r.flipped).toBe(false); });
  test('boats', () => { const pts = P([470, 800], [520, 806], [541, 806], [555, 806], [600, 806], [640, 800]); const r = drive(pts, 24, 50, 20, true); report('boats', r); expect(r.air).toBeGreaterThan(0.6); expect(r.land!.x).toBeGreaterThan(583); expect(r.flipped).toBe(false); });
});

describe('nobody gets under the land', () => {
  /** What the car should be standing on at the very least. Beside a drop the lower side counts. */
  const floorAt = (x: number, z: number) => (z > 777 && x > 3 && x < 117 ? beachY(x, z) : Math.min(...[[0, 0], [1.6, 0], [-1.6, 0], [0, 1.6], [0, -1.6]].map(([a, c]) => (z + c > 777 && x + a > 3 && x + a < 117 ? beachY(x + a, z + c) : map.b.groundY(x + a, z + c)))));
  const AIM: [string, number, number, number][] = []; // what, where, and from which side (heading of the way out, radians: 0 = from the sea)
  for (let x = -264; x <= 560; x += 6) AIM.push(['sea wall', x, 779, 0]); for (const x of [-245, -223, 431, 449, -184, -60, 5, 115, 152, 167, 236, 288, DRAIN.x - 3.6, DRAIN.x + 3.6]) for (const z of [779, 785, 791, 797, 803, 809]) AIM.push(['corner', x, z, 0]);
  for (let x = 4; x <= 116; x += 8) AIM.push(['boards under the pier', x, 811, 0]); for (const x of [5, 115]) for (const z of [780, 788, 796, 804, 811]) AIM.push(['side of the pier', x, z, x < 60 ? -Math.PI / 2 : Math.PI / 2]);
  for (let z = 690; z <= 776; z += 10) AIM.push(['west end', -267, z, -Math.PI / 2], ['east end', 563, z, Math.PI / 2]); for (let x = -180; x <= -64; x += 12) AIM.push(['minigolf', x, 807, 0]);
  test('cars at 20 to 60 m/s against every ramp, wall and pier corner, from many angles', () => {
    const under: string[] = []; let n = 0; const count = new Map<string, number>(); AIM.forEach(([what, ax, az, side], i) => { for (let k = 0; k < 7; k++) {
      const speed = 20 + ((i * 11 + k * 17) % 41), a = side + (k - 3) * 0.44, d = 9 + speed * 0.12, x = ax + Math.sin(a) * d, z = az + Math.cos(a) * d; if (map.b.groundY(x, z) < -1.9 && !(x > 4 && x < 116)) continue; const y = z > 777 && x > 3 && x < 117 ? beachY(x, z) : map.b.groundY(x, z); if (blocked({ x, y, z }, a)) continue; n++; count.set(what, (count.get(what) ?? 0) + 1);
      g.vehicles.place(v, { x, y: y + 0.12, z }, a, speed, true); v.wrecked = false; Object.assign(v.input, { steer: 0, throttle: 1, brake: 0, drift: false, boost: false });
      for (let t = 0; t < 70; t++) { step(); const p = v.pos; if (p.y < Math.max(-6, floorAt(p.x, p.z)) - 0.9 && !(Math.abs(p.x - DRAIN.x) < 5.5 && p.z < 786 && p.y > -0.5)) { under.push(`${what} ${ax}, ${az}, ${((a * 180) / Math.PI).toFixed(0)} degrees, ${speed} m/s -> ${p.x.toFixed(1)}, ${p.y.toFixed(1)}, ${p.z.toFixed(1)}`); break; } }
    } }); g.props.restore(); console.log(`sweep: ${n} runs (${[...count].map(([k, c]) => `${k} ${c}`).join(', ')}), under the land ${under.length}\n${under.slice(0, 30).join('\n')}`); expect(n).toBeGreaterThan(900); expect(under).toEqual([]);
  });
  test('and hard landings from above stay on top', () => { const under: string[] = []; for (let i = 0; i < 40; i++) { const x = -250 + i * 20, z = 764 + (i % 5) * 9; if (x > 0 && x < 118) continue; g.vehicles.place(v, { x, y: 16, z }, i, 30, true); v.wrecked = false; for (let t = 0; t < 110; t++) { step(); if (v.pos.y < floorAt(v.pos.x, v.pos.z) - 0.9 && Math.abs(v.pos.x - DRAIN.x) > 5.5) { under.push(`${x}, ${z}`); break; } } } g.props.restore(); expect(under).toEqual([]); });
});
describe('the way out from under the pier', () => {
  const nav = (): Nav => navOf(g.world as never)!, start: [number, number][] = [[48, 824], [14, 831], [106, 818], [34, 845], [86, 843], [-90, 822], [200, 829], [400, 832], [560, 816], [-150, 818]];
  const route = (x: number, z: number, to: { x: number; y?: number; z: number }): V3[] => { const N = nav(), s = N.snap({ x, y: beachY(x, z), z }, undefined, 80); expect(s, `${x}, ${z} is near no way`).toBeTruthy(); const r = N.find(s!, N.goal(to, 12)); expect(r, `no way from ${x}, ${z}`).toBeTruthy(); return N.trace(r!, []).map((p) => ({ x: p.x, y: p.y ?? map.b.groundY(p.x, p.z), z: p.z })); };
  test('every way without traffic is joined to the streets at both ends', () => { const have = new Set(nav().edges.filter((e) => e.cut && nav().open(e.id)).map((e) => e.cut!.id.replace(/^sky-|-\d+$/g, ''))); expect(candyWays().roads.map((r) => r.id).filter((id) => !have.has(id))).toEqual([]); });
  test('ways lie on the ground, not in it, and the feelers of the race drivers find all of them open', () => {
    const bad: string[] = []; for (const r of candyWays().roads) { const seg = map.skyway.segments.filter((q) => q.road === r.id).flatMap((q) => q.full); for (let i = 0; i + 1 < seg.length; i++) { const a = seg[i], b = seg[i + 1], l = Math.hypot(b.x - a.x, b.z - a.z); for (let q = 0.3; q < l; q += 1.5) { const k = q / l, x = a.x + (b.x - a.x) * k + 0.13, z = a.z + (b.z - a.z) * k + 0.17, y = a.y + (b.y - a.y) * k, h = ph.ray({ x, y: y + 2.2, z }, down, 4, HARD); if (!h || Math.abs(h.point.y - y) > 0.45) bad.push(`${r.id} ${x.toFixed(0)}, ${z.toFixed(0)}: way ${y.toFixed(2)}, ground ${h?.point.y.toFixed(2)}`); } } }
    expect(bad.filter((q, i) => i % 3 === 0).slice(0, 40)).toEqual([]); const N = nav(); N.probe((a, b) => { const l = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) || 1, h = ph.ray(a, { x: (b.x - a.x) / l, y: (b.y - a.y) / l, z: (b.z - a.z) / l }, l, Layer.WORLD); return !!h && Math.abs(h.normal.y) < 0.6; }); expect(N.edges.filter((e) => e.cut && !N.open(e.id)).map((e) => e.name)).toEqual([]);
  });
  test('every part of the beach is close to a way that leads up', () => { const far: string[] = []; for (let x = -240; x < 690; x += 15) { const z = x > 570 ? 803 : 820, s = nav().snap({ x, y: beachY(x, z), z }, undefined, 80); if (!s || s.dist > 20) far.push(`${x}, ${z}: ${s?.dist.toFixed(0)}`); } expect(far).toEqual([]); });
  test('the route to The Pierless Pier goes up to the gates and onto the pier, never along the sand to a wall', () => {
    const gates = candy.data!.landmarks.find((l) => l.id === 'candy-pier-gates')!, end = candy.data!.landmarks.find((l) => l.id === 'candy-the-end')!;
    for (const [x, z] of start) for (const to of [gates, end]) { const t = route(x, z, to.at), last = t[t.length - 1]; expect(last.y, `${to.name} from ${x}, ${z}`).toBeGreaterThan(3.8); expect(Math.hypot(last.x - to.at.x, last.z - to.at.z)).toBeLessThan(14); let steep = 0, wall: string | null = null; for (let i = 0; i + 1 < t.length; i++) { const a = t[i], b = t[i + 1], l = Math.hypot(b.x - a.x, b.z - a.z); if (l < 0.5) continue; steep = Math.max(steep, Math.abs(b.y - a.y) / l); for (let q = 0; q < l; q += 3) { const k = q / l, X = a.x + (b.x - a.x) * k, Z = a.z + (b.z - a.z) * k, Y = a.y + (b.y - a.y) * k; const f = ph.ray({ x: X + 0.13, y: Y + 2.4, z: Z + 0.17 }, down, 5, HARD), y = f ? f.point.y : -9; if (Math.abs(y - Y) > 1.4) wall ??= `floor ${y.toFixed(1)} but way ${Y.toFixed(1)} at ${X.toFixed(0)}, ${Z.toFixed(0)}`; const hit = blocked({ x: X, y, z: Z }, Math.atan2(-(b.x - a.x), -(b.z - a.z)), { x: 1, y: 0.4, z: 1.2 }, 0.8); if (hit) wall ??= `${hit} from ${X.toFixed(0)}, ${y.toFixed(1)}, ${Z.toFixed(0)}`; } } expect(wall, `${to.name} from ${x}, ${z}`).toBeNull(); expect(steep, `${to.name} from ${x}, ${z}`).toBeLessThan(0.45); }
  });
  test('and a car that follows it arrives', () => { for (const [x, z] of start.slice(0, 7)) { const t = route(x, z, { x: 60, z: 757 }); const r = drive(t, 6, 17, 60); report(`out from ${x}, ${z}`, r); expect(r.done, `from ${x}, ${z}: stopped at ${r.end.x.toFixed(0)}, ${r.end.y.toFixed(1)}, ${r.end.z.toFixed(0)}`).toBe(true); expect(r.end.y).toBeGreaterThan(3.8); } });
  test('straight up both slopes, and room between the posts', () => { for (const s of SLOPES) { const x = (s.x0 + s.x1) / 2 + 4, r = drive(P([x, 818], [x, 806], [x, 780], [x, 768]), 8, 16, 20); report(`slope ${x}`, r); expect(r.done).toBe(true); expect(r.slow).toBeGreaterThan(4); } for (const z of [815, 820, 826, 832, 844]) for (let x = -4; x < 124; x += 2) expect(blocked({ x, y: beachY(x, z), z }, -Math.PI / 2, { x: 1.2, y: 0.5, z: 0.9 }, 0.4), `${x}, ${z}`).toBeNull(); });
});
describe('the eastern beach', () => {
  test('something to hit every few seconds', () => { const empty: string[] = [], hits = map.b.props.filter((p) => p.z > 782 && p.x > 288 && p.x < 700 && p.type !== 'lamp' && p.type !== 'palm'); for (let x = 296; x < 690; x += 8) { const n = hits.filter((p) => Math.abs(p.x - x) < 28).length; if (n < 3) empty.push(`${x}: ${n}`); } console.log(`east: ${hits.length} things to hit between x 288 and 700`); expect(empty).toEqual([]); expect(hits.length).toBeGreaterThan(70); });
  test('along the water from the lighthouse to the pier something breaks every 60 metres, and none of it lies on a way or before a find', () => {
    const near = map.b.props.filter((p) => p.z > shoreZ(p.x) - 21 && p.x > 120 && p.x < 670 && p.type !== 'lamp'), xs = near.map((p) => p.x).sort((a, c) => a - c); let gap = 0, at = 0; for (let i = 1; i < xs.length; i++) if (xs[i] - xs[i - 1] > gap) { gap = xs[i] - xs[i - 1]; at = xs[i]; } console.log(`water's edge: ${xs.length} things, longest gap ${gap.toFixed(0)} m before x ${at.toFixed(0)}`); expect(gap).toBeLessThan(62);
    const bad: string[] = []; for (const p of near) if (PROPS[p.type].mass > 60) for (const s of map.skyway.segments) for (let q = 0; q < s.len; q += 2) { const c = along(s.pts, q).p; if (Math.hypot(c.x - p.x, c.z - p.z) < 2.2) { bad.push(`${p.type} ${p.x.toFixed(0)}, ${p.z.toFixed(0)} on ${s.road}`); break; } }
    for (const c of candy.data!.collectibles) for (const p of near) if ((p.scale ?? 1) > 1.5 && Math.hypot(c.pos.x - p.x, c.pos.z - p.z) < 14) bad.push(`${p.type} in front of ${c.id}`); expect(bad).toEqual([]);
  });
  for (const [i, D] of DUNES.entries()) for (const way of [1, -1]) test(`dune ${i + 1} ${way > 0 ? 'east' : 'west'}`, () => { const dx = -Math.sin(D.heading) * way, dz = -Math.cos(D.heading) * way, at = (q: number): [number, number] => [D.x + dx * q, D.z + dz * q], r = drive(P(at(-46), at(-20), at(0), at(24), at(42)), 26, 38, 12); report(`dune ${i + 1}`, r); expect(r.flipped).toBe(false); expect(r.air).toBeGreaterThan(0.4); expect(r.done).toBe(true); });
});

describe('set pieces', () => {
  const find = <T>(id: string) => sp.find(id) as unknown as T & { phase: string; restore(): void }, count = () => { const c = { wrecks: 0, smashes: 0 }, a = ev.on('wreck', (e) => { if (e.by === 1) c.wrecks++; }), b = ev.on('smash', (e) => { if (e.instigator === 1) c.smashes++; }); return { c, off: () => { a(); b(); } }; };
  const park = (x: number, y: number, z: number, h: number, id = 'sedan') => { const q = g.vehicles.spawn(id, 'traffic', { x, y: y + 0.1, z }, h, { loose: true }); return q; };
  test('the wheel rolls off the pier, through the huts, up the steps and down the boulevard', () => {
    g.props.restore(); sp.restore(); g.vehicles.place(v, { x: 60, y: 7.2, z: 580 }, 0, 0, true); const W = find<FerrisWheel>('wheel-candy'), L = W.path, k = count(), cars = [[112, 0.6, 848], [300, 4, 765], [380, 4, 758], [450, 4, 754], [505, 4, 748]].map(([x, y, z]) => park(x, map.b.groundY(x, z) || y, z, 1.57)); step(30);
    expect(sp.fire('wheel-candy', 1)).toBe(true); const log: string[] = []; let maxGap = 0, t = 0; for (; t < 60 * 50 && W.phase !== 'landed'; t++) { step(); if (t % 90 === 0) log.push(`${(t / 60).toFixed(1)}s s=${W.state.s.toFixed(0)} v=${W.state.v.toFixed(1)} at ${W.state.pos.x.toFixed(0)}, ${W.state.pos.y.toFixed(1)}, ${W.state.pos.z.toFixed(0)}`); const n = W.path[Math.round(Math.min(W.state.s, L.length - 1))]; maxGap = Math.max(maxGap, n.env - W.state.pos.y); }
    k.off(); console.log(log.join('\n'), `\nwheel: ${(t / 60).toFixed(1)} s, ${L.length} m, wrecks ${k.c.wrecks}, smashes ${k.c.smashes}, gondolas left ${W.state.left}, ends ${JSON.stringify(W.state.pos)}`); expect(W.phase).toBe('landed'); expect(t / 60).toBeLessThan(40); expect(k.c.smashes).toBeGreaterThan(60); expect(k.c.wrecks).toBeGreaterThanOrEqual(3); W.restore(); for (const q of cars) g.vehicles.despawn(q); expect(W.state.left).toBe(20);
  });
  test('the cone falls on the crossing, the road gets slippery', () => {
    g.props.restore(); const Cn = find<GiantCone>('cone-brainfreeze'), k = count(), cars = [[290, 4, 752], [284, 4, 762], [270, 4, 750], [288, 4, 770]].map(([x, y, z]) => park(x, y, z, 0)); step(20); expect(sp.fire('cone-brainfreeze', 1)).toBe(true); let t = 0; for (; t < 600 && Cn.phase !== 'landed'; t++) step(); const down = t / 60; step(360); k.off(); console.log(`cone: down after ${down.toFixed(1)} s, wrecks ${k.c.wrecks}, smashes ${k.c.smashes}, puddles ${Cn.puddles.map((p) => `${p.x.toFixed(0)},${p.y.toFixed(1)},${p.z.toFixed(0)} r${p.r.toFixed(0)}`).join(' | ')}`);
    expect(Cn.phase).toBe('landed'); expect(Cn.puddles.length).toBe(4); expect(k.c.wrecks).toBeGreaterThanOrEqual(2); const q = Cn.puddles[0]; g.vehicles.place(v, { x: q.x, y: q.y + 0.1, z: q.z }, 0, 5, true); step(4); expect(v.wetGrip).toBeLessThan(0.3); Cn.restore(); expect(Cn.puddles.length).toBe(0); for (const c of cars) g.vehicles.despawn(c);
  });
  test('the Long Plank falls away behind a car that keeps going', () => {
    const B = find<Boardwalk>('boardwalk-plank'), pts = [{ x: 18, y: DECK, z: 946 }, ...PLANK, ...P([-218, 818], [-232, 800], [-234, 780])]; const a = B.standing; Object.assign(v.input, { steer: 0, throttle: 0, brake: 0, drift: false, boost: false }); let fired = false, low = 9; const h = Math.atan2(-(PLANK[1].x - 18), -(PLANK[1].z - 946)); g.vehicles.place(v, { x: 18, y: DECK + 0.1, z: 946 }, h, 26, true);
    const L = lengthOf(pts); let s = 0; for (let t = 0; t < 900 && s < L - 8; t++) { let bd = 1e9; for (let q = s; q < Math.min(L, s + 40); q++) { const p = along(pts, q).p, d = Math.hypot(p.x - v.pos.x, p.z - v.pos.z); if (d < bd) { bd = d; s = q; } } const k = along(pts, Math.min(L, s + 14)).p, dx = k.x - v.pos.x, dz = k.z - v.pos.z; v.input.steer = Math.max(-1, Math.min(1, 2.6 * Math.atan2(dx * v.right.x + dz * v.right.z, dx * v.fwd.x + dz * v.fwd.z))); v.input.throttle = v.speed < 27 ? 1 : 0; step(); if (!fired && s > 60) { fired = true; expect(sp.fire('boardwalk-plank', 1)).toBe(true); } if (v.pos.x > -150) low = Math.min(low, v.pos.y - along(pts, s).p.y); }
    console.log(`plank: ${a} sections, ${B.standing} left, car at ${v.pos.x.toFixed(0)}, ${v.pos.y.toFixed(1)}, ${v.pos.z.toFixed(0)}, lowest against the deck ${low.toFixed(2)}`); expect(s).toBeGreaterThan(L - 12); expect(low).toBeGreaterThan(-0.6); step(300); expect(B.standing).toBe(0); expect(B.phase).toBe('landed'); B.restore(); expect(B.standing).toBe(a);
  });
  test('the forecourts drop a queue of pods onto the sand, each side on its own', () => {
    const B = find<Boardwalk>('boardwalk-west'), E = find<Boardwalk>('boardwalk-east'), k = count(), cars = [[20, 790], [30, 798], [40, 790], [84, 792], [98, 800]].map(([x, z]) => park(x, DECK, z, 0.3)); step(40); expect(cars.every((c) => c.pos.y > DECK - 0.4)).toBe(true); expect(sp.fire('boardwalk-west', 1)).toBe(true); step(200); expect(k.c.wrecks).toBe(3); expect(E.standing).toBe(9); expect(sp.fire('boardwalk-east', 1)).toBe(true); step(330); k.off(); console.log(`forecourt: wrecks ${k.c.wrecks}, heights ${cars.map((c) => c.pos.y.toFixed(1)).join(' ')}`); expect(k.c.wrecks).toBe(5); B.restore(); E.restore(); for (const c of cars) g.vehicles.despawn(c);
  });
  test('an explosion or a hard hit sets them off too', () => { ph.explode({ x: 60, y: DECK + 1, z: 846 }, 14, 14, 1); step(3); expect(find('wheel-candy').phase).not.toBe('idle'); find('wheel-candy').restore(); });
});
describe('data and budgets', () => {
  const D = candy.data!, y = (p: { x: number; z: number; y?: number }) => p.y ?? map.b.groundY(p.x, p.z);
  test('static triangles, props, model pack', () => { console.log(`budget: ${map.b.triangles} triangles, ${map.b.props.length} props (${Object.entries(map.b.props.reduce((o: Record<string, number>, p) => ((o[p.type] = (o[p.type] ?? 0) + 1), o), {})).sort((a, c) => c[1] - a[1]).map(([k, n]) => `${k} ${n}`).join(', ')}), ${map.b.lamps.length} lamps, ${map.b.colliderDefs.length} colliders, pack ${(statSync('public/assets/map_candy.bin').size / 1024).toFixed(0)} KB`); expect(map.b.triangles).toBeLessThan(266_000); /* 160 until the old town got real houses, 262 until the coast road got a verge of sand and the median its frayed edge. What one view draws has its own limit: tools/draws.mjs */ expect(map.b.props.length).toBeGreaterThan(400); expect(map.b.props.filter((p) => !/^(awning|balcony)/.test(p.type)).length).toBeLessThanOrEqual(1200); /* and the awnings and loose balconies, which were baked until v0.4: no collider, no draw call */ expect(statSync('public/assets/map_candy.bin').size).toBeLessThan(900 * 1024); });
  test('numbers of everything, no id twice', () => { const n = (k: string) => D.collectibles.filter((c) => c.kind === k && !c.secret).length, ids = [...D.sites, ...D.races, ...D.collectibles, ...D.landmarks].map((q) => q.id); expect(new Set(ids).size).toBe(ids.length); expect([D.sites.length, D.races.length, n('billboard'), n('gate'), n('jump')]).toEqual([3, 4, 10, 10, 3]); expect(D.landmarks.length).toBeGreaterThanOrEqual(8); expect(new Set(D.races.map((r) => r.type)).size).toBeGreaterThanOrEqual(3); });
  test('spawns, race starts and checkpoints stand on something with room for a car', () => {
    const bad: string[] = [], spot = (n: string, p: { x: number; z: number; y?: number }, h = 0, room = true) => { const q = y(p), hit = ph.ray({ x: p.x, y: q + 1.2, z: p.z }, down, 4, HARD); if (!hit || Math.abs(hit.point.y - q) > 0.35) bad.push(`${n}: floor ${hit?.point.y.toFixed(2)} but y ${q.toFixed(2)}`); const b = room && blocked({ x: p.x, y: q, z: p.z }, h); if (b) bad.push(`${n}: ${b}`); };
    for (const [n, s] of Object.entries(map.b.spawns)) spot(n, s.pos, s.heading); for (const r of D.races) { spot(r.id, r.start, r.start.heading); r.checkpoints.forEach((c, i) => spot(`${r.id} ${i} ${c.name}`, c)); for (let k = 0; k < 4; k++) { const d = 6 + k * 9, p = { x: r.start.x + Math.sin(r.start.heading) * d, z: r.start.z + Math.cos(r.start.heading) * d }; spot(`${r.id} grid ${k}`, p, r.start.heading); } }
    for (const l of D.landmarks) spot(l.id, l.at); for (const s of D.sites) { spot(`${s.id} ring`, s.ring); spot(`${s.id} launch`, s.launch, s.launch.heading); } for (const c of D.collectibles) if (c.kind !== 'jump') spot(c.id, c.pos, c.heading ?? 0, false); expect(bad).toEqual([]);
  });
  test('every billboard and every gate is really there and can be broken', () => { const bad: string[] = []; for (const c of D.collectibles) if (c.kind !== 'jump' && !c.secret) { const want = c.kind === 'billboard' ? 'billboard_small' : 'fence_wood', n = map.b.props.filter((p) => p.type === want && Math.hypot(p.x - c.pos.x, p.z - c.pos.z) < 6 && Math.abs(p.y - c.pos.y) < 0.3).length; if (n < (c.kind === 'billboard' ? 1 : 2)) bad.push(`${c.id}: ${n} x ${want}`); } expect(bad).toEqual([]); });
  test('no prop on the three jump lines after the take-off', () => { const near = (x: number, z: number, r: number) => map.b.props.filter((p) => Math.hypot(p.x - x, p.z - z) < r).map((p) => p.type); expect(near(139, 800, 8).concat(near(-217, 811, 6))).toEqual([]); });
});
