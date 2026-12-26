import { describe, expect, test } from 'vitest';
import type { IWorld } from '../src/core/contracts';
import { buildLaneGraph, type RoadGraphDef } from '../src/world/lanes';
import { buildBowl, network } from '../src/modes/courses';
import { Line, newAt, smoothLine } from '../src/modes/line';
import { EVENTS } from '../src/modes/events';
import { EVENTS as MENU } from '../src/tasks/economy';
import { glasshouseGraph } from '../src/world/districts/glasshouse';
import { flatWorld, grid } from './modes-kit';

const o = newAt();

test('metres along a line come back from project()', () => {
  const l = new Line(smoothLine([{ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: -300 }, { x: 300, y: 0, z: -300 }, { x: 300, y: 0, z: 0 }], true), true);
  for (let s = 0; s < l.len; s += 13) { l.at(s, o); expect(l.project(o.pos, s - 50, s + 50)).toBe(true); expect(Math.min(Math.abs(l.hit.s - s), l.len - Math.abs(l.hit.s - s))).toBeLessThan(0.6); expect(l.hit.dist).toBeLessThan(0.1); }
});

test('the event list agrees with the menu and is complete', () => {
  for (const m of MENU) { const e = EVENTS.find((x) => x.id === m.id); expect(e, m.id).toBeTruthy(); expect([e!.mode, e!.name, e!.district, e!.level, e!.blurb]).toEqual([m.mode, m.name, m.district, m.level, m.blurb]); }
  expect(new Set(EVENTS.map((e) => e.id)).size).toBe(EVENTS.length);
  for (const e of EVENTS) { if (e.mode === 'race' || e.mode === 'arena') { expect(e.rivals!.length).toBeGreaterThanOrEqual(5); expect(new Set(e.rivals).size).toBe(e.rivals!.length); } if (e.goals) expect(e.goals[0] < e.goals[1] && e.goals[1] < e.goals[2]).toBe(true); expect(e.name.length).toBeLessThan(24); }
});

const maps: [string, RoadGraphDef][] = [['3x3 streets', grid(4, 150)], ['2x2 streets', grid(3, 170)], ['wide city', grid(7, 160)], ['Glasshouse', glasshouseGraph()]];
for (const [name, def] of maps) describe(`streets of ${name}`, () => {
  const world: IWorld = flatWorld(buildLaneGraph(def));
  test('segments know their middle line and their exits', () => { for (const s of network(world).segs) { if (s.len > 60 && name !== 'Glasshouse') expect(s.next.length).toBeGreaterThan(0); expect(s.half).toBeGreaterThan(name === 'Glasshouse' ? 6 : 9.5); expect(s.half).toBeLessThan(13); } });
  test('an arena exists without named spawns', () => {
    const b = buildBowl(world, 'glasshouse'); expect(b.spawns.length).toBeGreaterThanOrEqual(7); for (const s of b.spawns) expect(Math.hypot(s.pos.x - b.centre.x, s.pos.z - b.centre.z)).toBeLessThan(b.radius + 5);
  });
});
