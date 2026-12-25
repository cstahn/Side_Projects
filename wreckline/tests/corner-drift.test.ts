/** The perfect drift on one crossing, flat ground, race tyres: what it wins with and without steering help, and what a press too early or too late does. */
import { describe, expect, test } from 'vitest';
import { drive, lab, step, wrap } from '../tools/telemetry/harness';
import { buildLaneGraph } from '../src/world/lanes';
import { arcTo, noSay, signOf, WINDOW } from '../src/vehicle/corner';
import { grid } from './modes-kit';

const T = 90_000, G = buildLaneGraph(grid(3, 150)), HALF = Math.PI / 2;
type Way = { help: boolean; /** Seconds before the turn-in at which DRIFT goes down, NaN = never. */ press: number; side: 1 | -1; speed?: number; /** Without help: the speed a careful driver brakes to. */ brakeTo?: number; /** ... and the radius at which they begin to turn in. */ from?: number; boost?: boolean; hold?: boolean; /** Thumb in the arc: to the inside, to the outside, or in to the apex and out again. */ line?: 'in' | 'out' | 'good'; /** BOOST from the apex on. */ burn?: boolean };
/** North toward the middle crossing at (150, 150). Seconds from 60 m before its middle to 60 m behind it. */
async function round(o: Way) {
  const L = await lab(), g = L.g as any, v = L.car; g.settings = { v: { steerHelp: o.help } }; g.playing = true; g.world.graph = G; g.world.nearestLane = (p: any, m?: number) => G.nearestLane(p, m); g.world.laneAt = (l: any, s: number, out: any) => G.laneAt(l, s, out); v.shotMode = false;
  const J = G.junctions.find((j) => Math.hypot(j.pos.x - 150, j.pos.z - 150) < 1)!, A = J.arms.find((a) => a.dir.z > 0.9)!, to = o.side * HALF, turn = { dist: 0, angle: to, x: 150, z: 150, to, half: A.halfWidth, vc: 27.4 }; L.vs.place(v, { x: 153, y: 0, z: 285 }, 0, o.speed ?? 50, true); v.boost = o.boost ? 1 : 0;
  const view = { mode: 'race', phase: 'play', race: { type: 'circuit' }, get turn() { return this.done ? null : turn; }, done: false }; g.modes = { view }; let won = NaN; L.ev.on('perfectDrift', (e) => { won = e.won; });
  let t2 = NaN, across = 99, t = 0, t0 = NaN, t1 = NaN, apex = 99, slide = 0, over = false, tap = 0, pressed = false, turned = false, green = 0, lit = 0, at = 0, early = 0; const S = noSay(); step(L, 720, () => {
    t += 1 / 60; const h = Math.atan2(-v.vel.x, -v.vel.z), left = wrap(to - h) * o.side; turn.dist = Math.max(0, v.pos.z - 150 - 16); turn.angle = turn.dist > 0 ? to : left * o.side; if (left < 0.4) view.done = true;
    const say = signOf(v.corner, view.turn as any, v.speed, o.help, S); if (say.early) early++; if (say.got) { over = true; green++; } let steer = 0, brake = 0, throttle = 1;
    if (o.help) { steer = !over || (o.hold && !view.done) ? -o.side : 0; if (say.turning && o.line) steer = (o.line === 'in' || (o.line === 'good' && left > HALF / 2) ? -1 : o.line === 'out' ? 1 : 0) * o.side; const ok = Math.sqrt(27.4 ** 2 + 2 * 17 * 1.15 * Math.max(0, turn.dist - 14)); if (over && v.corner.slide === 0 && !v.corner.push && turn.dist > 0 && v.speed > ok) { brake = 0.85; throttle = 0; } v.corner.calm = 27.4; }
    else { // two hands that know the street: along it, then the arc that ends in the new one
      const need = arcTo(v.pos, h, 150, 150, to); if (!turned && turn.dist < 30 && need < (o.from ?? 22)) turned = true; const want = turned ? to : 0, r = Math.max(9, need || 9), rate = turned ? (left > 0.35 ? v.speed / r : 0) : 0, yaw = (v.ang.y) * o.side;
      steer = turned ? (left > 0.35 ? -o.side * Math.max(0.35, Math.min(1, 0.6 + (rate - yaw) * 0.8)) : Math.max(-1, Math.min(1, -wrap(want - Math.atan2(-v.fwd.x, -v.fwd.z)) * 2))) : Math.max(-0.3, Math.min(0.3, (150 + 4 * o.side - v.pos.x) * 0.02 + wrap(0 - h) * -1.5)); const cap = o.brakeTo ?? 30, ok = Math.sqrt(cap * cap + 2 * 20 * Math.max(0, turn.dist)); if (!turned && v.speed > ok) { brake = 1; throttle = 0; } if (turned && left > 0.5 && !(o.press > 0)) throttle = v.speed > cap ? 0 : 0.5;
    }
    const tau = o.help ? (v.corner.on && v.corner.wait ? v.corner.tau : say.turning ? -1 : 9) : turn.dist / v.speed; if (!pressed && tau <= o.press && (o.press > 0 || say.turning || (!o.help && turn.dist <= 0))) { pressed = true; tap = o.help ? 10 : 45; } if (tap > 0) { tap--; if (!o.help) { steer = -o.side; brake = 0; } }
    drive(v, { steer, brake: tap > 0 ? 0 : brake, throttle, drift: tap > 0, boost: !!o.boost || (!!o.burn && say.turning && left < HALF / 2) }); if (o.burn) v.boost = 1; if (v.boosting && left > 0.1 && left < HALF / 2 && say.turning) lit++; const on = (v.pos.x - 150) * -o.side; if (Number.isNaN(t0) && v.pos.z < 210) t0 = t; if (Math.hypot(v.pos.x - 150, v.pos.z - 150) < 30) apex = Math.min(apex, v.speed); if (v.drifting) slide = Math.max(slide, Math.abs(v.driftAngle)); if (on > 60 && Number.isNaN(t1)) { t1 = t; across = Math.abs(v.pos.z - 150); } if (on > 26 && !at) at = (v.pos.z - 150); if (on > 120) { t2 = t; return true; } return v.pos.z < 40;
  });
  return { t: t1 - t0, far: t2 - t0, across, ok: across < A.halfWidth + 1.5 && Number.isFinite(t1), apex, slide, won, out: v.speed, green, lit, /** Seconds the sign says TOO EARLY. */ early: early / 60, /** Metres short of the middle of the new street when the arc is over: + = the inside. */ at };
}
const say = (n: string, r: Awaited<ReturnType<typeof round>>) => console.log(n.padEnd(26), JSON.stringify(r, (_, x) => (typeof x === 'number' ? Math.round(x * 100) / 100 : x)));
const MID = (WINDOW.from + WINDOW.to) / 2;

describe('the perfect drift', () => {
  test('with steering help: about 0.6 s over the help alone at 60 m behind it, more after that, 25 to 55 % faster at the apex (in the city, where the streets are narrower, about a third: corner-robots), sideways, and into the street every time', async () => {
    for (const side of [1, -1] as const) for (const speed of [42, 55, 68]) {
      const plain = await round({ help: true, press: NaN, side, speed }), best = await round({ help: true, press: MID, side, speed }); if (side > 0) { say(`help ${speed}`, plain); say(`perfect ${speed}`, best); }
      expect(plain.ok).toBe(true); expect(best.ok).toBe(true); expect(plain.t - best.t).toBeGreaterThan(0.5); expect(best.far, 'and still ahead 120 m on').toBeLessThan(plain.far - 0.55); expect(best.apex / plain.apex).toBeGreaterThan(1.25); expect(best.apex / plain.apex).toBeLessThan(1.55); expect(best.slide).toBeGreaterThan(0.4); expect(Math.abs(best.won - (plain.far - best.far)), 'the word tells the truth').toBeLessThan(0.3);
    }
  }, T);
  test('any moment in the window is perfect; before it and after it an ordinary drift, as fast as the help within a tenth, never off the street', async () => {
    const plain = await round({ help: true, press: NaN, side: 1 }); for (const press of [WINDOW.from - 0.02, MID, WINDOW.to + 0.04]) { const r = await round({ help: true, press, side: 1 }); say(`press ${press.toFixed(2)}`, r); expect(r.ok).toBe(true); expect(r.won).toBeGreaterThan(0.3); expect(r.early).toBe(0); }
    for (const press of [1.6, 1.0, 0.12, -0.1]) { const r = await round({ help: true, press, side: 1 }); say(`press ${press.toFixed(2)}`, r); expect(r.ok).toBe(true); expect(r.won).toBeNaN(); expect(r.t).toBeLessThan(plain.t + 0.12); if (press > WINDOW.from) { expect(r.early, 'and the sign says why').toBeGreaterThan(0.5); expect(r.early).toBeLessThan(1.2); } else expect(r.early, 'too late is not too early').toBe(0); }
  }, T);
  test('a booked corner is still driving: the thumb moves the line, never off the street, a good line comes out faster, BOOST burns from the apex on, and the perfect drift stays the fastest way', async () => {
    for (const side of [1, -1] as const) { const P = { help: true, press: NaN, side }, plain = await round(P), held = await round({ ...P, hold: true }), inn = await round({ ...P, line: 'in' }), out = await round({ ...P, line: 'out' }), nice = await round({ ...P, line: 'good' }), burn = await round({ ...P, burn: true }), both = await round({ ...P, line: 'good', burn: true }), best = await round({ help: true, press: MID, side }); if (side > 0) for (const [n, q] of Object.entries({ plain, held, inn, out, nice, burn, both, best })) say(n, q);
      for (const q of [plain, held, inn, out, nice, burn, both]) expect(q.ok).toBe(true); expect(inn.at - out.at, 'metres between the two lines').toBeGreaterThan(2); expect(Math.abs(held.at - plain.at), 'whoever never lets go gets the safe one').toBeLessThan(0.8); expect(nice.far).toBeLessThan(plain.far - 0.05); expect(inn.far, 'only in is no gift').toBeGreaterThan(nice.far); expect(burn.lit).toBeGreaterThan(5); expect(burn.far).toBeLessThan(plain.far - 0.03); expect(best.far).toBeLessThan(both.far - 0.05); }
  }, T);
  test('without steering help it is the fastest way round for the same two hands', async () => {
    let said = NaN; const fastest = async (n: string, L: Way[]): Promise<number> => { said = NaN; let best = 99, at: Way | null = null, won = NaN; for (const o of L) { const r = await round(o); if (r.ok && r.t < best) { best = r.t; at = o; won = r.won; } } console.log(`without help, ${n}: ${best.toFixed(2)} s`, JSON.stringify(at), won.toFixed(2)); said = won; return best; }, P = { help: false, side: 1 as const };
    const grip = await fastest('grip', [22, 26, 30, 34].flatMap((brakeTo) => [22, 28, 36, 44, 54].map((from) => ({ ...P, press: NaN, brakeTo, from })))), early = await fastest('a drift outside the window', [28, 32, 36, 42].flatMap((brakeTo) => [0.85, 1, 1.2, 1.5].map((press) => ({ ...P, press, brakeTo })))), best = await fastest('perfect', [30, 34, 38, 42].flatMap((brakeTo) => [0.35, 0.5, 0.65].map((press) => ({ ...P, press, brakeTo }))));
    expect(best).toBeLessThan(grip - 0.2); expect(best).toBeLessThan(early); expect(said).toBeGreaterThan(0.2);
  }, T);
});
