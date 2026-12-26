/** The map that turns with the car (ui/hud/gps*.ts, modes/path.ts), without a page: the lines of the real city, the way they are looked at, what turns the map, and where the marks stand. */
import { beforeAll, describe, expect, test } from 'vitest';
import { pathFrom, thin } from '../src/modes/path';
import { Along, Cam, Heading, Pins, Way, gpsOf, reach, type GpsData } from '../src/ui/hud/gps-data';
import { BOWL } from '../src/world/districts/redrock-roads';
import type { LaneGraph } from '../src/world/lanes';
import { rig, type Rig } from './modes-kit';

const DEG = Math.PI / 180, SLOW = 280000, wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a)), W = 126, H = 102;
let r: Rig, D: GpsData; beforeAll(async () => { r = await rig(4); D = gpsOf(r.g.world); }, SLOW);
const inside = (d: GpsData, x: number, z: number): boolean => { let on = false; const L = d.water; for (let i = 0; i < L.n; i++) for (let a = L.at[i], b = L.at[i + 1] - 1; a < L.at[i + 1]; b = a++) { const ax = L.pts[a * 2], az = L.pts[a * 2 + 1], bx = L.pts[b * 2], bz = L.pts[b * 2 + 1]; if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) on = !on; } return on; };

describe('the lines of the city', () => {
  test('every street of the city is there, reaches the middle of its crossing, and is as true as 0.8 m', () => {
    const G = (r.g.world as unknown as { graph: LaneGraph }).graph, R = D.roads, streets = [...R.kind].filter((k) => k !== Way.dirt).length; expect(streets).toBe(G.segments.length); expect(new Set(G.segments.map((s) => s.road)).size).toBe(r.g.world.roads.length);
    let gap = 0, off = 0; G.segments.forEach((s, i) => { const a = R.at[i], b = R.at[i + 1] - 1; for (const [j, k] of [[s.fromJunction, a], [s.toJunction, b]]) if (j >= 0) gap = Math.max(gap, Math.hypot(G.junctions[j].pos.x - R.pts[k * 2], G.junctions[j].pos.z - R.pts[k * 2 + 1])); for (const p of s.full) { let d = 1e9; for (let k = a; k < b; k++) { const x = R.pts[k * 2], z = R.pts[k * 2 + 1], dx = R.pts[k * 2 + 2] - x, dz = R.pts[k * 2 + 3] - z, t = Math.min(1, Math.max(0, ((p.x - x) * dx + (p.z - z) * dz) / (dx * dx + dz * dz || 1))); d = Math.min(d, Math.hypot(x + dx * t - p.x, z + dz * t - p.z)); } off = Math.max(off, d); } });
    expect(gap).toBeLessThan(0.51); expect(off).toBeLessThan(0.81); expect([...R.kind].filter((k) => k === Way.dirt).length).toBeGreaterThan(5);
  });
  test('few points, and no secret ways', () => { expect(D.roads.pts.length / 2 + D.water.pts.length / 2).toBeLessThan(1500); const names = (r.g.world as unknown as { skyway: LaneGraph }).skyway.segments.filter((s) => !s.road.startsWith('wild-')).length; expect(names).toBeGreaterThan(10); expect(D.roads.n).toBe((r.g.world as unknown as { graph: LaneGraph }).graph.segments.length + (r.g.world as unknown as { skyway: LaneGraph }).skyway.segments.filter((s) => s.road.startsWith('wild-')).length); });
  test('water where water is: the sea and the harbour, not the bowl, not the canyon, not a street of the beach town', () => {
    expect(inside(D, 0, 1000)).toBe(true); expect(inside(D, -900, 100)).toBe(true); expect(inside(D, -1500, 300)).toBe(true); for (let a = 0; a < 6.28; a += 0.4) for (const k of [0, 0.5, 1]) expect(inside(D, BOWL.x + Math.cos(a) * BOWL.rx * k, BOWL.z + Math.sin(a) * BOWL.rz * k)).toBe(false); expect(D.bowl).toMatchObject({ x: BOWL.x, rx: BOWL.rx });
    const wet: string[] = []; const G = (r.g.world as unknown as { graph: LaneGraph }).graph; let all = 0; for (const s of G.segments) for (const p of s.pts) { all++; if (p.y < 6 && inside(D, p.x, p.z)) wet.push(`${s.name} ${Math.round(p.x)},${Math.round(p.z)}`); } expect(wet.length / all, [...new Set(wet.map((w) => w.split(' ').slice(0, 2).join(' ')))].join('; ')).toBeLessThan(0.03); // bridges do cross it
  });
  test('it is made quickly, and a world without a graph gets its streets from the lanes', () => {
    const w = { ...r.g.world, lanes: [...r.g.world.lanes], roads: r.g.world.roads, bounds: r.g.world.bounds, groundY: r.g.world.groundY }; const f = gpsOf({ ...w, graph: undefined, terrain: undefined, skyway: undefined, horizon: undefined } as never); expect(f.roads.n).toBeGreaterThan(200); expect(f.water.n).toBe(0); expect(f.bowl).toBeNull(); const t = performance.now(); gpsOf({ ...r.g.world, lanes: [...r.g.world.lanes], graph: (r.g.world as never as { graph: 0 }).graph, terrain: (r.g.world as never as { terrain: 0 }).terrain } as never); expect(performance.now() - t).toBeLessThan(200);
  });
});

describe('the look from behind and above', () => {
  test('the car stands at the half and at 70 %; what lies straight ahead at the chosen distance is at the upper edge', () => {
    const c = new Cam(); c.size(W, H, 38, 0.7); for (const ahead of [130, 200, 330]) for (const turn of [0, 1, -2.5]) { c.zoom(ahead, 6); c.at(300, -200, turn); c.to(300, -200); expect(c.px).toBeCloseTo(W / 2, 4); expect(c.py).toBeCloseTo(H * 0.7, 4); expect(c.f).toBeCloseTo(1, 5); c.to(300 + Math.sin(turn) * ahead, -200 - Math.cos(turn) * ahead); expect(c.px).toBeCloseTo(W / 2, 3); expect(c.py).toBeCloseTo(6, 3); }
    c.zoom(200, 6); c.at(0, 0, 0); c.to(20, -40); const a = c.px; c.to(20, -160); expect(c.px).toBeLessThan(a); expect(a).toBeGreaterThan(W / 2); // further away is smaller
  });
  test('no point of the city gives nonsense, also far behind the car', () => { const c = new Cam(); c.size(W, H, 38, 0.7); c.zoom(130, 6); for (let x = -2000; x <= 2000; x += 100) for (let z = -2000; z <= 2000; z += 100) { c.at(37, 12, x / 300); c.to(x, z); expect(Number.isFinite(c.px) && Number.isFinite(c.py) && c.f > 0).toBe(true); if (c.Y > c.cut) expect(c.py).toBeGreaterThan(H); } });
  test('flat, north up: the same all over, and up is north', () => { const c = new Cam(); c.size(W, H, 0, 0.52); c.zoom(130, 6); c.at(10, 10, 0); c.to(10, -120); expect(c.py).toBeCloseTo(6, 3); c.to(500, 400); expect(c.f).toBe(1); expect(c.px).toBeGreaterThan(W); });
  test('how far it looks: with speed, nearer when a bend comes', () => { expect(reach(0, null)).toBe(130); expect(reach(39, null)).toBeCloseTo(253.8, 1); expect(reach(90, null)).toBe(330); expect(reach(60, 100)).toBe(170); expect(reach(60, 10)).toBe(130); expect(reach(10, 290)).toBe(132); });
});

describe('what turns the map', () => {
  const run = (T: number, f: (t: number) => { nose: number; going?: number; speed?: number; wrecked?: boolean; air?: number }, h = new Heading(), fps = 60): number[] => { const o: number[] = []; let x = 0, z = 0; for (let t = 0; t < T; t += 1 / fps) { const q = f(t), v = q.speed ?? 30, a = q.going ?? q.nose; x += (Math.sin(a) * Math.abs(v)) / fps; z -= (Math.cos(a) * Math.abs(v)) / fps; h.step(1 / fps, x, z, q.nose * 1, a, v, !!q.wrecked, q.air ?? 0); o.push(h.turn / DEG); } return o; };
  test('a corner of 90 degrees in 1.3 seconds: 0.4 s later the map is there, without swinging over', () => { for (const fps of [30, 60, 120]) { const o = run(4, (t) => ({ nose: Math.min(1, Math.max(0, t - 1) / 1.3) * 90 * DEG }), new Heading(), fps); expect(Math.abs(o[Math.round(2.7 * fps)] - 90)).toBeLessThan(3); expect(Math.max(...o)).toBeLessThan(95); let j = 0; for (let i = 1; i < o.length; i++) j = Math.max(j, (o[i] - o[i - 1]) * fps); expect(j).toBeLessThan(241); } });
  test('a drift shows as a slanted car: the map follows the way it goes, 35 degrees from the nose at most', () => { const o = run(3, () => ({ nose: 30 * DEG, going: 0 })); expect(Math.abs(o.at(-1)!)).toBeLessThan(2); const q = run(3, () => ({ nose: 80 * DEG, going: 0 })); expect(q.at(-1)!).toBeCloseTo(45, 0); });
  test('changing lanes does not make it wobble', () => { const o = run(4, (t) => ({ nose: Math.sin(t * 5) * 5 * DEG })); expect(Math.max(...o.slice(60)) - Math.min(...o.slice(60))).toBeLessThan(8); });
  test('a full spin, a wreck and a flight do not turn it round', () => {
    const spin = run(3, (t) => ({ nose: Math.min(1, Math.max(0, t - 0.5) / 1.1) * 360 * DEG, going: 0 })); expect(Math.max(...spin.map(Math.abs))).toBeLessThan(45); expect(Math.abs(spin.at(-1)!)).toBeLessThan(4);
    const wreck = run(2, (t) => ({ nose: t * 90 * DEG, going: 0, wrecked: t > 0.1 })); expect(Math.max(...wreck.map(Math.abs))).toBeLessThan(8); const air = run(2, (t) => ({ nose: t * 80 * DEG, going: 0, air: t })); expect(Math.max(...air.map(Math.abs))).toBeLessThan(40);
  });
  test('in reverse the nose counts; put down somewhere else it is right at once and comes in softly; two turns the long way round stay short', () => {
    const o = run(2, () => ({ nose: 0, going: Math.PI, speed: -9 })); expect(Math.abs(o.at(-1)!)).toBeLessThan(1); const h = new Heading(); h.step(0.016, 0, 0, 0, 0, 20, false, 0); expect(h.fade).toBe(1); h.step(0.016, 300, 0, 2, 2, 0, false, 0); expect(h.turn).toBeCloseTo(2, 5); expect(h.fade).toBe(0); h.step(0.1, 300, 0, 2, 2, 0, false, 0); expect(h.fade).toBeCloseTo(0.5, 5);
    const over = run(2, (t) => ({ nose: (170 + Math.min(20, t * 40)) * DEG })); expect(Math.abs(wrap(over.at(-1)! * DEG - 190 * DEG)) / DEG).toBeLessThan(2); expect(over.every((a) => Math.abs(a) > 165)).toBe(true);
  });
});

describe('the marks', () => {
  const cam = new Cam(); cam.size(W, H, 38, 0.7);
  /** Seven rivals at the given places, as gps.ts puts them down. */
  const put = (P: Pins, at: readonly { x: number; z: number }[], dt: number) => { P.begin(W, H, 9); P.add(-1, cam.cx, cam.cy, 7.4, 7.4, 0, cam.cx, cam.cy, 0, -1); at.forEach((p, i) => { cam.to(p.x, p.z); P.add(i + 2, cam.px, cam.py, 6.2, 5.3, 4, cam.cx, cam.cy, cam.dirX(), cam.dirY(), cam.Y > cam.cut); }); P.spread(dt); };
  test('seven rivals anywhere in the city: all on the plate, those outside at the edge in their direction, no number covered', () => {
    let seed = 5; const rnd = (): number => ((seed = (seed * 16807) % 2147483647) / 2147483647); let hidden = 0, all = 0, wide = 0, edge = 0;
    for (let n = 0; n < 600; n++) {
      cam.zoom(130 + rnd() * 200, 6); const x = rnd() * 1800 - 900, z = rnd() * 1800 - 900; cam.at(x, z, rnd() * 6.28); const spread = [25, 120, 1800][n % 3], at = Array.from({ length: 7 }, () => ({ x: x + (rnd() - 0.5) * spread, z: z + (rnd() - 0.5) * spread })), P = new Pins(); put(P, at, 0);
      for (let i = 0; i < P.n; i++) { const p = P.list[i]; expect(p.x).toBeGreaterThanOrEqual(8.9); expect(p.x).toBeLessThanOrEqual(W - 8.9); expect(p.y).toBeGreaterThanOrEqual(8.9); expect(p.y).toBeLessThanOrEqual(H - 8.9); if (p.edge) { edge++; expect(Math.min(p.x - 9, W - 9 - p.x, p.y - 9, H - 9 - p.y)).toBeLessThan(0.01); if (Math.abs(wrap(Math.atan2(p.x - cam.cx, -(p.y - cam.cy)) - p.dir)) > 75 * DEG) wide++; } for (let j = 0; j < i; j++) { all++; if (Math.hypot(p.x - P.list[j].x, p.y - P.list[j].y) < 5.5) hidden++; } }
    }
    expect(edge).toBeGreaterThan(1000); expect(hidden / all).toBeLessThan(0.0005); expect(wide / edge).toBeLessThan(0.02);
  });
  test('one behind the car, further and further: never jumps over the plate', () => { const P = new Pins(); cam.zoom(200, 6); cam.at(0, 0, 0); let was: [number, number] | null = null; for (let z = 5; z < 900; z += 2) { put(P, [{ x: 3, z }], 1 / 60); const p = P.list[1]; if (was) expect(Math.hypot(p.x - was[0], p.y - was[1])).toBeLessThan(6); was = [p.x, p.y]; } expect(P.list[1].edge).toBe(true); });
  test('two far cars in nearly the same direction do not change places in every picture', () => { const P = new Pins(); cam.zoom(200, 6); cam.at(0, 0, 0); let hops = 0, side = 0; for (let i = 0; i < 300; i++) { put(P, [{ x: Math.sin(i) * 8, z: 600 }, { x: Math.cos(i * 1.3) * 8, z: 640 }], 1 / 60); const s = Math.sign(P.list[1].x - P.list[2].x); if (side && s !== side) hops++; side = s; } expect(hops).toBe(0); });
});

describe('the way', () => {
  test('thin() keeps the shape and the far end of a way that turns round', () => { expect(thin([0, 0, 0, 10, 0, 20, 10, 20], 0.8)).toEqual([0, 0, 0, 20, 10, 20]); expect(thin([0, 0, 0, 50, 0, 100, 1, 50, 1, 0], 2)).toEqual([0, 0, 0, 100, 1, 0]); });
  test('the car is found on it, also when the way comes past the same place twice', () => { const p = pathFrom([0, 0, 0, -100, 100, -100], [100, -100, 100, 0, 0, 0, 0, -100]), A = new Along(); expect(p.next).toBe(2); A.find(1, p.line, p.next, 2, -5); expect(A.i).toBe(0); expect(A.t).toBeCloseTo(0.05, 3); expect(A.off).toBeCloseTo(2, 3); for (let z = -5; z > -100; z -= 5) A.find(1, p.line, p.next, 1, z); A.find(1, p.line, p.next, 60, -98); expect(A.i).toBe(1); expect(A.t).toBeCloseTo(0.6, 3); });
  test('on every race it is there from the countdown to the flag, leads to the next checkpoint and on to the one after, also with route help off', () => {
    const v = r.modes.view, C = new Cam(); C.size(W, H, 38, 0.7); (r.g.settings.v as unknown as { routeHelp: string }).routeHelp = 'off'; const L = r.g.world.data.races.map((q) => q.id); expect(L.length).toBeGreaterThan(8); let looks = 0;
    for (const id of [...L, 'duel-nana']) { r.start('race', id); r.bot('racer', 4); r.until(() => v.phase === 'play', 14); expect(v.path, id).toBeTruthy(); expect(v.route, id).toBeUndefined(); let gone = 0; for (let i = 0; i < 24 && v.phase === 'play'; i++) { r.secs(0.5); if (v.phase !== 'play') break; looks++; const q = v.path, n = v.race!.checkpoints.find((c) => c.state === 'next'); if (!q || !n) { gone++; continue; } const x = q.line[q.next * 2], z = q.line[q.next * 2 + 1]; expect(Math.hypot(x - n.pos.x, z - n.pos.z), `${id} ${i}`).toBeLessThan(30); expect([...q.line].every(Number.isFinite)).toBe(true); if (v.race!.type === 'scramble') expect(q.next).toBe(q.line.length / 2 - 1); const a = v.race!.checkpoints.find((c) => c.state === 'after'); if (a) expect(Math.hypot(q.line.at(-2)! - a.pos.x, q.line.at(-1)! - a.pos.z), `${id} after`).toBeLessThan(30); } expect(gone, id).toBe(0); }
    expect(looks).toBeGreaterThan(150); (r.g.settings.v as unknown as { routeHelp?: string }).routeHelp = undefined; r.bot(null); r.menu();
  }, SLOW);
  test('in free roam it leads to the goal, stays the same while one follows it, and goes with it', () => {
    r.modes.forget(); r.start('roam', 'roam'); r.g.traffic.density = 0; const v = r.modes.view; r.secs(0.5); expect(v.path).toBeUndefined(); r.modes.setGoal({ kind: 'point', id: 'x', name: 'There', pos: { x: -300, y: 0, z: 700 } }); r.secs(0.5); const p = v.path!; expect(p).toBeTruthy(); expect(p.next).toBe(p.line.length / 2 - 1); expect(Math.hypot(p.line.at(-2)! + 300, p.line.at(-1)! - 700)).toBeLessThan(4); const k = p.key; r.secs(2); expect(v.path!.key).toBe(k); r.modes.setGoal(null); r.frame(3); expect(v.path).toBeUndefined(); r.menu();
  }, SLOW);
  test('in Crash Mode it leads to the chosen place', () => { r.start('pileup', 'crash'); const v = r.modes.view; r.secs(2); if (v.crash?.phase === 'cruise') { expect(v.path).toBeTruthy(); const s = v.crash.sites.find((q) => q.id === v.crash!.suggest)!; expect(Math.hypot(v.path!.line.at(-2)! - s.pos.x, v.path!.line.at(-1)! - s.pos.z)).toBeLessThan(12); } else expect(v.crash?.phase).toBe('cruise'); r.menu(); }, SLOW);
});
