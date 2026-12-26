import { describe, expect, test } from 'vitest';
import { Steady } from '../src/modes/steady';

const view = (o: object = {}): any => ({ turn: { dist: 80, angle: 1.5 }, turn2: null, then: null, around: false, missed: null, left: 0, ...o }), car = (x: number, z: number, h: number): any => ({ pos: { x, y: 0, z }, fwd: { x: -Math.sin(h), y: 0, z: -Math.cos(h) }, wrecked: false }), T = 1 / 60;
const run = (s: Steady, v: any, mv: () => any, to: any, road: number, off: boolean, sec: number) => { let m: any; for (let t = 0; t < sec; t += T) { m = mv(); s.step(v, m, to, road, off, T); } return m; };
describe('the sign, last word', () => {
  test('on the way: the turns stay, the number is the straight distance', () => { const m = run(new Steady(), car(0, 0, 0), view, { x: 30, y: 0, z: -400 }, 900, false, 1); expect(m.turn).toBeTruthy(); expect(m.compass).toBe(false); expect(m.left).toBeCloseTo(Math.hypot(30, 400), 3); });
  test('off the roads: at once a needle to the place, no orders; back on the way they return after a moment', () => {
    const s = new Steady(), to = { x: 0, y: 0, z: -400 }, v = car(0, 0, 0); run(s, v, view, to, 500, false, 1); let m = run(s, v, view, to, 500, true, T); expect(m.compass).toBe(true); expect(m.turn).toBeNull(); expect(m.aim).toMatchObject(to); expect(m.around).toBe(false);
    m = run(s, v, view, to, 500, false, 0.4); expect(m.compass).toBe(true); m = run(s, v, view, to, 500, false, 0.5); expect(m.compass).toBe(false); expect(m.turn).toBeTruthy();
  });
  test('the way begins by turning round, but the place lies ahead: no TURN ROUND. It lies behind: TURN ROUND, until the car faces it', () => {
    const s = new Steady(), mv = () => view({ around: true }); expect(run(s, car(0, 0, 0), mv, { x: 100, y: 0, z: -300 }, 900, false, 1).around).toBe(false); const v = car(0, 0, Math.PI); expect(run(s, v, mv, { x: 0, y: 0, z: -300 }, 900, false, 1).around).toBe(true); v.fwd = { x: 0, y: 0, z: -1 }; const m = run(s, v, mv, { x: 0, y: 0, z: -300 }, 900, false, 0.1); expect(m.around).toBe(false); expect(m.turn).toBeNull();
  });
  test('right beside the place while the road goes a long way round: the needle. MISSED is never said', () => { const m = run(new Steady(), car(0, 0, 0), () => view({ missed: { t: 0, left: 700 } }), { x: 40, y: 0, z: -30 }, 640, false, 0.2); expect(m.compass).toBe(true); expect(m.missed).toBeNull(); expect(m.left).toBeCloseTo(50, 3); expect(run(new Steady(), car(0, 0, 0), view, { x: 100, y: 0, z: -100 }, 640, false, 0.2).compass).toBe(false); /* round 6b: a street further away the next corner is the better advice */ });
  test('put on the road by a reset: orders at once', () => { const s = new Steady(), to = { x: 0, y: 0, z: -400 }; run(s, car(0, 0, 0), view, to, 500, true, 1); s.clear(); expect(run(s, car(0, 0, 0), view, to, 500, false, T).turn).toBeTruthy(); });
});
