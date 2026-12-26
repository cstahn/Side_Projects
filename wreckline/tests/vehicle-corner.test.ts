/** Corner help: full lock near a crossing takes the car into that street. Flat ground, real lane graph, real car. */
import { describe, expect, test } from 'vitest';
import { drive, lab, step, wrap } from '../tools/telemetry/harness';
import { buildLaneGraph } from '../src/world/lanes';
import { arcTo, cornerSpeed, noCorner, noSay, signOf, WINDOW } from '../src/vehicle/corner';
import { grid } from './modes-kit';

const T = 60_000, G = buildLaneGraph(grid(3, 150));
/** Drives south to north (-Z) toward the middle crossing at (150, 150) and pulls the wheel over `early` metres before its stop line. */
const corner = async (o: { speed: number; early: number; side: 1 | -1; help?: number; off?: number; drift?: boolean; hold?: number; asked?: boolean; boost?: boolean }) => {
  const L = await lab(), g = L.g as any, v = L.car; g.settings = { v: { steerHelp: o.help !== 0 } }; g.world.graph = G; g.world.nearestLane = (p: any, m?: number) => G.nearestLane(p, m); g.world.laneAt = (l: any, s: number, out: any) => G.laneAt(l, s, out);
  const J = G.junctions.find((j) => Math.hypot(j.pos.x - 150, j.pos.z - 150) < 1)!, A = J.arms.find((a) => a.dir.z > 0.9)!; L.vs.place(v, { x: 150 + (o.off ?? 3), y: 0, z: A.pos.z + Math.max(45, o.early + 12) }, 0, o.speed, true); g.modes = { view: { get turn() { const d = v.pos.z - A.pos.z; return o.asked && d > -6 ? { dist: Math.max(0, d), angle: o.side * Math.PI / 2 } : null; } } };
  let t = 0, there = 0; step(L, 400, () => {
    const h = Math.atan2(-v.fwd.x, -v.fwd.z), go = v.pos.z < A.pos.z + o.early; if (go) t++; if (Math.abs(wrap(h - o.side * Math.PI / 2)) < 0.3) there++;
    const on = go && (o.hold ? t < o.hold : there < 14); drive(v, { throttle: go ? 1 : 0.4, steer: on ? -o.side : 0, drift: on && !!o.drift, boost: !!o.boost && v.pos.z < A.pos.z + 200 }); if (o.boost) v.boost = 1; return there > 60;
  });
  return { across: Math.abs(v.pos.z - 150), path: wrap(Math.atan2(-v.vel.x, -v.vel.z) - o.side * Math.PI / 2), half: A.halfWidth, along: (v.pos.x - 150) * -o.side, speed: v.speed };
};
const inStreet = (r: Awaited<ReturnType<typeof corner>>) => r.across < r.half + 0.5 && Math.abs(r.path) < 0.25 && r.along > 8;

describe('the sign says what the car knows', () => {
  const C = (o: object = {}) => Object.assign(noCorner(), o), t = (x: number, dist = 60, angle = 1.5) => ({ dist, angle, x, z: 0 }), say = (c: ReturnType<typeof C>, T: any, speed = 40, helps = true) => ({ ...signOf(c, T, speed, helps, noSay()) });
  test('green only for the very turn that is booked: the next one, also to the same side, begins dark or yellow', () => {
    const c = C({ side: 1, tx: 0, tz: 0, held: 60, on: true, wait: true, booked: true, asks: true, ax: 0, az: 0 }); expect(say(c, t(0)).got).toBe(true); expect(say(c, t(90)).got).toBe(false); expect(say(c, t(90)).armed).toBe(true); expect(say(c, t(90)).fill).toBe(0); expect(say(c, t(400, 290)).armed).toBe(false); expect(say(c, t(0, 60, -1.5)).got).toBe(false); expect(say(C({ ...c, booked: false }), t(0)).got).toBe(false);
  });
  test('the hold fills it, a lost order is said, and without steering help there is neither yellow nor green', () => {
    expect(say(C({ side: 1, tx: 0, tz: 0, held: 12 }), t(0))).toMatchObject({ got: false, armed: true, fill: 0.5 }); expect(say(C({ side: 1, tx: 0, tz: 0, lost: 30 }), t(0)).lost).toBe(true); expect(say(C({ side: 1, tx: 0, tz: 0, lost: 0 }), t(0))).toMatchObject({ lost: false, armed: true });
    expect(say(C({ side: 1, tx: 0, tz: 0, held: 60, on: true, wait: true, booked: true, tau: 0.5 }), t(0), 40, false)).toMatchObject({ got: false, armed: false, fill: 0, lost: false });
  });
  test('the ring closes on the window, and only on a corner that can be driven like that', () => {
    const c = (tau: number) => say(C({ side: 1, tx: 0, tz: 0, held: 60, on: true, wait: true, booked: true, tau }), t(0)); expect(c(2.5).ring).toBe(-1); expect(c(1.5).ring).toBeGreaterThan(c(1.0).ring); expect(c(1.0).hot).toBe(false); expect(c((WINDOW.from + WINDOW.to) / 2)).toMatchObject({ ring: 0, hot: true }); expect(c(0.05).hot).toBe(false); expect(say(C({}), t(0, 20), 40, false).hot).toBe(true);
  });
});

describe('corner help', () => {
  test('the arc: a right angle needs as much radius as there is road left', () => { expect(arcTo({ x: 0, y: 0, z: 0 }, 0, 0, -20, Math.PI / 2)).toBeCloseTo(20, 3); expect(arcTo({ x: 0, y: 0, z: -25 }, 0, 0, -20, Math.PI / 2)).toBe(0); expect(cornerSpeed(20)).toBeGreaterThan(cornerSpeed(10)); });
  test('full lock near a crossing goes into the street, both ways, early and late, slow and fast', async () => {
    for (const side of [1, -1] as const) for (const speed of [18, 27, 36]) for (const early of [12, 6, 1]) { const r = await corner({ speed, early, side }); expect(inStreet(r), `${side} ${speed} m/s ${early} m: ${JSON.stringify(r)}`).toBe(true); expect(r.speed).toBeGreaterThan(14); }
  }, T);
  test('without the help the same hands miss it', async () => { let hit = 0; for (const speed of [27, 36]) for (const early of [6, 1]) if (inStreet(await corner({ speed, early, side: 1, help: 0 }))) hit++; expect(hit).toBeLessThan(2); }, T);
  test('drifting round works too', async () => { for (const speed of [24, 34]) expect(inStreet(await corner({ speed, early: 6, side: -1, drift: true })), `${speed}`).toBe(true); }, T);
  test('letting go half way round still ends in the street', async () => { for (const hold of [40, 55, 90]) { const r = await corner({ speed: 27, early: 8, side: 1, hold }); expect(inStreet(r), `${hold}: ${JSON.stringify(r)}`).toBe(true); } }, T);
  test('much too early, but the arrow asks for that turn: the car waits and goes into the street all the same', async () => {
    for (const early of [58, 40, 25]) for (const speed of [22, 34]) for (const drift of [false, true]) { const r = await corner({ speed, early, side: 1, asked: true, drift }); expect(inStreet(r), `${early} m early at ${speed}${drift ? ' drifting' : ''}: ${JSON.stringify(r)}`).toBe(true); }
  }, T);
  test('a thumb that goes before the sign is green has ordered nothing: the turn is off', async () => { const r = await corner({ speed: 27, early: 58, side: 1, asked: true, hold: 14 }); expect(Math.abs(wrap(r.path + Math.PI / 2))).toBeLessThan(0.3); }, T);
  test('the arrow points back and the wheel is right over: turned round within three seconds, in the same street', async () => {
    for (const drift of [false, true]) { const L = await lab(), g = L.g as any, v = L.car; g.settings = { v: { steerHelp: true } }; g.world.graph = G; g.world.nearestLane = (p: any, m?: number) => G.nearestLane(p, m); g.world.laneAt = (l: any, s: number, out: any) => G.laneAt(l, s, out); L.vs.place(v, { x: 153, y: 0, z: 90 }, 0, 30, true); g.modes = { view: { phase: 'play', turn: null, aim: { x: 150, y: 0, z: 200 } } };
      let t = 0; step(L, 200, () => { t++; const back = Math.abs(wrap(Math.atan2(-v.fwd.x, -v.fwd.z) - Math.PI)) < 0.4; drive(v, { throttle: 1, steer: back ? 0 : 1, drift: drift && !back }); return back && v.speed > 8 && v.vel.z > 0; }); expect(t).toBeLessThan(180); expect(Math.abs(v.pos.x - 150)).toBeLessThan(11); expect(v.vel.z).toBeGreaterThan(4); }
  }, T);
  test('once it is ordered nothing takes it back: hands off, or BOOST held all the way', async () => {
    for (const boost of [false, true]) for (const early of [58, 90]) { const r = await corner({ speed: 34, early, side: 1, asked: true, hold: 30, boost }); expect(inStreet(r), `${boost ? 'BOOST ' : ''}${early}: ${JSON.stringify(r)}`).toBe(true); }
  }, T);
  test('a short tug or a light touch is not a corner', async () => {
    const r = await corner({ speed: 27, early: 6, side: 1, hold: 7 }); expect(Math.abs(wrap(r.path + Math.PI / 2))).toBeLessThan(0.3); // still going north
  }, T);
});
