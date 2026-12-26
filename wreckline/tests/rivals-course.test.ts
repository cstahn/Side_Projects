import { describe, expect, test } from 'vitest';
import { buildLaneGraph } from '../src/world/lanes';
import { city, LOOP, SHORT } from '../src/rivals/bench';
import { courseFromGraph, courseFromLine, Line, Track, type Course } from '../src/rivals/course';

const graph = buildLaneGraph(city(4, 150)), course = courseFromGraph(graph, SHORT.course), T = new Track(course);
const at = (s: number, side = 0, strip = T.main) => strip.place(s, side, { x: 0, y: 0, z: 0 });

describe('course from the streets', () => {
  test('a loop through the named junctions, about the right length, no gaps', () => {
    expect(course.closed).toBe(true); expect(T.len).toBeGreaterThan(1600); expect(T.len).toBeLessThan(1850);
    const P = course.points; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeLessThan(25); expect(a.half).toBeGreaterThan(8); }
    for (const id of SHORT.course.via!) { const n = graph.junctions.find((j) => j.node === id)!.pos; expect(Math.min(...P.map((p) => Math.hypot(p.x - n.x, p.z - n.z)))).toBeLessThan(13); }
  });
  test('road names work as well as nodes, and nonsense is refused with a clear message', () => {
    const c = courseFromGraph(graph, { id: 'r', name: 'R', roads: ['av0', 'st3', 'av3', 'st0'] }); expect(new Track(c).len).toBeGreaterThan(1600);
    expect(() => courseFromGraph(graph, { id: 'x', name: 'X', via: ['n0_0', 'nowhere'] })).toThrow(/nowhere/); expect(() => courseFromGraph(graph, { id: 'x', name: 'X', roads: ['av0', 'av1'] })).toThrow(/never meets/);
  });
  test('point to point: starts at the start, ends at the end', () => {
    const t = new Track(courseFromGraph(graph, { id: 'p', name: 'P', closed: false, via: ['n0_0', 'n0_3', 'n3_3'] })); expect(t.course.laps).toBe(1); expect(t.len).toBeGreaterThan(800); expect(t.len).toBeLessThan(920);
    const w = t.start(at(5, 0, t.main)); expect(w.total).toBeLessThan(8); for (let s = 5; s < t.len; s += 2) t.follow(w, at(s, 3, t.main)); expect(w.total).toBeGreaterThan(t.distance); expect(t.grid(7).every((g) => t.progress(g.pos).distance < 56)).toBe(true);
  });
});

describe('progress', () => {
  test('three laps count once each, places on the grid are behind the line', () => {
    const w = T.start(T.grid(6)[5].pos); expect(w.total).toBeLessThan(-5); expect(w.total).toBeGreaterThan(-60); const laps: number[] = [];
    for (let s = w.total; s < T.len * 3 + 5; s += 0.9) { T.follow(w, at(s, Math.sin(s / 40) * 6)); if (w.lap > (laps.at(-1) ?? 0)) laps.push(w.lap); } expect(laps).toEqual([1, 2, 3]); expect(w.total).toBeGreaterThan(T.distance);
  });
  test('sideways distance and lap distance are right anywhere on the road', () => {
    for (let s = 3; s < T.len; s += 37) for (const side of [-7, 0, 7]) { const p = T.progress(at(s, side)); expect(Math.abs(p.side - side)).toBeLessThan(0.35); expect(Math.abs(p.distance - s)).toBeLessThan(1.5); }
  });
  test('going backwards over the line does not pay', () => { const w = T.start(at(20)); for (let s = 20; s > -40; s--) T.follow(w, at(s)); expect(w.total).toBeLessThan(-35); expect(w.best).toBeLessThan(21); for (let s = -40; s < 30; s++) T.follow(w, at(s)); expect(w.lap).toBe(0); expect(w.total).toBeLessThan(31); });
  test('driving straight across the map is not a shortcut, coming back where you left is fine', () => {
    const w = T.start(at(100)), a = at(100), far = at(T.len * 0.55); for (let k = 0; k <= 400; k++) T.follow(w, { x: a.x + ((far.x - a.x) * k) / 400, y: 0, z: a.z + ((far.z - a.z) * k) / 400 });
    for (let k = 0; k < 60; k++) T.follow(w, at(T.len * 0.55 + k)); expect(w.total).toBeLessThan(T.len * 0.3); for (let k = 0; k < 60; k++) T.follow(w, at(110 + k)); expect(w.off).toBe(false); expect(Math.abs(w.total - 169)).toBeLessThan(5);
  });
  test('thrown on to the pavement and back', () => { const w = T.start(at(300)); for (let s = 300; s < 380; s++) T.follow(w, at(s, s > 320 && s < 360 ? 16 : 2)); expect(w.off).toBe(false); expect(Math.abs(w.total - 379)).toBeLessThan(3); });
});

describe('shortcuts and the route breaker', () => {
  test('a shortcut is shorter, and distance through it runs smoothly on the main scale', () => {
    const S = T.strip(0), c = T.cuts[0]; expect(S.len).toBeLessThan(T.len - 25); expect(c.own).toBeLessThan(c.d1 - c.d0); const w = T.start(at(c.d0 - 60)); let last = w.total;
    for (let s = S.s0 - 60; s < S.s1 + 60; s += 0.8) { T.follow(w, at(s, 0, S)); expect(w.total - last).toBeGreaterThan(-1); expect(w.total - last).toBeLessThan(16); last = w.total; } expect(w.off).toBe(false); expect(Math.abs(w.total - (c.d1 + 60))).toBeLessThan(8);
  });
  test('the broken route replaces the road for those who come after, and keeps the lap length', () => {
    const c = courseFromGraph(graph, { ...SHORT.course, shortcuts: undefined, routeBreaker: { id: 'rb', name: 'Bridge', setPiece: 'crane', via: ['n1_3', 'n2_3', 'n2_2', 'n3_2'] } }), t = new Track(c); t.prepare(); expect(c.routeBreaker!.points.length).toBeGreaterThan(5);
    const late = t.start(at(100, 0, t.main)), early = t.start(at(t.breaker!.d0 + 60, 0, t.main)); t.breakRoute(); expect(t.strip(-1)).not.toBe(t.main); t.follow(early, at(t.breaker!.d0 + 61, 0, t.main)); expect(early.strip).toBe(t.main); expect(early.off).toBe(false);
    const S = t.strip(-1); for (let s = 100; s < S.len + 50; s++) t.follow(late, at(s, 0, S)); expect(late.lap).toBe(1); expect(Math.abs(late.total - t.len - 50)).toBeLessThan(4); t.restore(); expect(t.strip(-1)).toBe(t.main);
  });
  test('ready-made lines (src/modes) work, detour included', () => {
    const pts = Array.from({ length: 80 }, (_, i) => { const a = (i / 80) * Math.PI * 2; return { x: Math.cos(a) * 200, y: 0, z: Math.sin(a) * 200 }; }), c: Course = courseFromLine({ id: 'c', name: 'C', pts, closed: true, half: 10, laps: 2, detour: { a0: 300, a1: 500, pts: [{ x: 0, y: 0, z: 150 }, { x: -60, y: 0, z: 140 }], piece: 'tower' } }), t = new Track(c);
    expect(Math.abs(t.len - Math.PI * 400)).toBeLessThan(4); expect(c.routeBreaker!.setPiece).toBe('tower'); expect(Math.abs(t.breaker!.d0 - 300)).toBeLessThan(3); expect(Math.abs(t.breaker!.d1 - 500)).toBeLessThan(3);
  });
});

describe('the racing line', () => {
  /** Lap time of a simple car on this line: 21 m/s2 of grip, 22 of brakes, 8 of engine. */
  const speeds = (l: Line) => { const n = l.strip.n, d = l.strip.step, v = Array.from(l.k, (k) => Math.min(55, Math.sqrt(21 / Math.max(1e-4, Math.abs(k))))); for (let i = 2 * n; i-- > 0;) v[i % n] = Math.min(v[i % n], Math.sqrt(v[(i + 1) % n] ** 2 + 2 * 22 * d)); for (let i = 1; i < 2 * n; i++) v[i % n] = Math.min(v[i % n], Math.sqrt(v[(i - 1) % n] ** 2 + 2 * 8 * d)); return v.reduce((t, x) => t + d / x, 0); };
  test('stays on the road and is clearly faster than the middle', () => {
    const S = T.main; for (let i = 0; i < S.n; i++) expect(Math.abs(S.line[i])).toBeLessThanOrEqual(S.half[i] - 1.5); const fast = speeds(new Line(S, 1)), slow = speeds(new Line(S, 0)); expect(fast).toBeLessThan(slow * 0.95);
  });
  test('finds every corner once, with the right direction', () => { const L = new Line(T.main, 1); expect(L.corners.length).toBe(8); let sum = 0; for (const c of L.corners) sum += c.angle * c.dir; expect(Math.abs(Math.abs(sum) - Math.PI * 2)).toBeLessThan(0.9); });
  test('is worked out fast enough for a loading screen', () => { const big = courseFromGraph(buildLaneGraph(city(5, 170)), LOOP), t0 = performance.now(), t = new Track(big); t.prepare(); expect(performance.now() - t0).toBeLessThan(900); expect(t.len).toBeGreaterThan(2500); });
});
