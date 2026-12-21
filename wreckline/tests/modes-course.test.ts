import { describe, expect, test } from 'vitest';
import type { IWorld } from '../src/core/contracts';
import type { SetPieceInfo } from '../src/core/types';
import { buildLaneGraph, type RoadGraphDef } from '../src/world/lanes';
import { autoCourse, buildBowl, buildCourse, buildJunction, gridFor, network } from '../src/modes/courses';
import { Line, newAt, smoothLine } from '../src/modes/line';
import { EVENTS } from '../src/modes/events';
import { EVENTS as MENU } from '../src/tasks/economy';
import { Track } from '../src/rivals/course';
import { glasshouseGraph } from '../src/world/districts/glasshouse';
import { flatWorld, grid } from './modes-kit';

const o = newAt(), at = { x: 0, y: 0, z: 0 };
const crane = (pos = { x: 31, y: 0, z: -58 }): SetPieceInfo => ({ id: 'crane', name: 'Tower Crane', pos, radius: 60, cost: 3, armed: false, fired: false, routeBreaker: true });

test('metres along a line come back from project()', () => {
  const l = new Line(smoothLine([{ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: -300 }, { x: 300, y: 0, z: -300 }, { x: 300, y: 0, z: 0 }], true), true);
  for (let s = 0; s < l.len; s += 13) { l.at(s, o); expect(l.project(o.pos, s - 50, s + 50)).toBe(true); expect(Math.min(Math.abs(l.hit.s - s), l.len - Math.abs(l.hit.s - s))).toBeLessThan(0.6); expect(l.hit.dist).toBeLessThan(0.1); }
});

test('the event list agrees with the menu and is complete', () => {
  for (const m of MENU) { const e = EVENTS.find((x) => x.id === m.id); expect(e, m.id).toBeTruthy(); expect([e!.mode, e!.name, e!.district, e!.level, e!.blurb]).toEqual([m.mode, m.name, m.district, m.level, m.blurb]); }
  expect(new Set(EVENTS.map((e) => e.id)).size).toBe(EVENTS.length);
  for (const e of EVENTS) { if (e.mode === 'race') expect(e.course, e.id).toBeTruthy(); if (e.mode === 'race' || e.mode === 'arena') { expect(e.rivals!.length).toBeGreaterThanOrEqual(5); expect(new Set(e.rivals).size).toBe(e.rivals!.length); } if (e.goals) expect(e.goals[0] < e.goals[1] && e.goals[1] < e.goals[2]).toBe(true); expect(e.name.length).toBeLessThan(24); }
});

const real = buildLaneGraph(glasshouseGraph());
const maps: [string, RoadGraphDef, number][] = [['3x3 streets', grid(4, 150), 1500], ['2x2 streets', grid(3, 170), 900], ['wide city', grid(7, 160), 1500], ['Glasshouse', glasshouseGraph(), 900]];
for (const [name, def, want] of maps) describe(`courses on ${name}`, () => {
  const world: IWorld = flatWorld(buildLaneGraph(def)), auto = (laps: number, length: number, seed: number, b: SetPieceInfo[] = []) => autoCourse(world, 'x', 'X', 'glasshouse', { laps, length, seed }, b)!;
  test('segments know their middle line and their exits', () => { for (const s of network(world).segs) { if (s.len > 60 && name !== 'Glasshouse') expect(s.next.length).toBeGreaterThan(0); expect(s.half).toBeGreaterThan(9.5); expect(s.half).toBeLessThan(13); } });
  for (const seed of [1, 2, 3, 4]) test(`loop ${seed}: right length, on the road, room for the grid`, () => {
    const c = auto(3, want, seed), t = new Track(c); expect(c.closed).toBe(true); expect(c.laps).toBe(3); expect(t.len).toBeGreaterThan(want * 0.55); expect(t.len).toBeLessThan(want * 1.35);
    for (let s = 0; s < t.len; s += 7) { t.main.place(s, 0, at); expect(world.nearestLane(at, 24)?.dist ?? 99, `metre ${s}`).toBeLessThan(6.5); }
    const g = gridFor(world, t, 7); for (let i = 0; i < 7; i++) for (let k = 0; k < i; k++) expect(Math.hypot(g[i].pos.x - g[k].pos.x, g[i].pos.z - g[k].pos.z)).toBeGreaterThan(5.5);
    for (const s of g) expect(t.start(s.pos).total).toBeLessThan(0); expect(JSON.stringify(auto(3, want, seed))).toBe(JSON.stringify(c));
  });
  test('a sprint goes somewhere', () => { const c = auto(0, 700, 5); expect(c.closed).toBe(false); expect(new Track(c).len).toBeGreaterThan(380); expect(c.laps).toBe(1); });
  if (name !== 'Glasshouse') test('a route breaker next to the course opens a real way round', () => {
    const t0 = new Track(auto(3, want, 1)); let found = 0;
    for (let s = 0; s < t0.len; s += 60) {
      const c = auto(3, want, 1, [crane({ ...t0.main.place(s, 0, at) })]); if (!c.routeBreaker) continue; found++; const t = new Track(c), len = t.strip(-1).len; t.breakRoute(); const S = t.strip(-1); expect(S.len).not.toBe(len);
      for (let u = 0; u < S.len; u += 7) { S.place(u, 0, at); expect(world.nearestLane(at, 24)?.dist ?? 99).toBeLessThan(9); }
    }
    expect(found).toBeGreaterThan(2);
  });
  test('arena and pile-up places exist without named spawns', () => {
    const b = buildBowl(world, 'glasshouse'); expect(b.spawns.length).toBeGreaterThanOrEqual(7); for (const s of b.spawns) expect(Math.hypot(s.pos.x - b.centre.x, s.pos.z - b.centre.z)).toBeLessThan(b.radius + 5);
    const j = buildJunction(world, 'glasshouse', 'pileup_glasshouse'); expect(j.run).toBeGreaterThan(110); expect(j.feeders.length).toBeGreaterThanOrEqual(2);
    const dx = j.centre.x - j.start.pos.x, dz = j.centre.z - j.start.pos.z, d = Math.hypot(dx, dz); expect((-Math.sin(j.start.heading) * dx - Math.cos(j.start.heading) * dz) / d).toBeGreaterThan(0.97);
    for (const f of j.feeders) { f.line.project(j.centre); expect(f.line.hit.dist).toBeLessThan(12); expect(f.line.hit.s).toBeGreaterThan(60); }
  });
});

describe('the drawn courses of Glasshouse', () => {
  const world = Object.assign(flatWorld(real), { graph: real });
  for (const e of EVENTS.filter((x) => x.course?.made)) test(e.name, () => {
    const c = buildCourse(world, e.id, e.name, e.district, e.course!, [crane()])!; expect(c.points.length).toBeGreaterThan(20); expect(c.closed).toBe(true); expect(c.routeBreaker?.setPiece).toBe('crane');
    const t = new Track(c); console.log(`${e.id}: ${t.len.toFixed(0)} m, shortcuts ${c.shortcuts?.map((s, i) => `${s.name} ${(t.cuts[i].d1 - t.cuts[i].d0).toFixed(0)} -> ${t.cuts[i].own.toFixed(0)}`)}, breaker ${t.breaker!.d0.toFixed(0)}..${t.breaker!.d1.toFixed(0)}`); expect(t.len).toBeGreaterThan(500);
    const n = buildCourse(world, e.id, e.name, e.district, e.course!, [])!; expect(n.routeBreaker).toBeUndefined(); expect(gridFor(world, t, 7).length).toBe(7);
  });
});
