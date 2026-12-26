/** The rules of the right thumb, on the real places of the buttons and with the real pedal machine (src/core/pedals.ts). */
import { describe, expect, test } from 'vitest';
import { GasPedal } from '../src/core/pedals';
import { PLACES, Thumbs, type Hold } from '../src/ui/hud/thumbs';

function hand(u = 1, lefty = false) {
  const W = 844 * u, H = 390 * u, G = new GasPedal(), log: string[] = [], drift: boolean[] = [], brake: boolean[] = []; let big = 0;
  const T = new Thumbs({ gas: (d, t, s) => { log.push(d ? 'gas' : 'off'); if (d) G.down(t, s); else G.up(t); }, hold: (id, d) => (id === 'drift' ? drift : brake).push(d), fire: (again) => log.push(again ? 'again' : 'fire'), big: () => { big++; }, pedal: () => G.state, felt: () => {} });
  const lay = (k = u) => { T.u = k; for (const id of Object.keys(PLACES) as Hold[]) { const [x, y, r] = PLACES[id], p = T.pads[id]; p.x = lefty ? x * k : W - x * k; p.y = H - 10 * k - y * k; p.r = r * k; } }; lay();
  let now = 1000; const at = (id: Hold, dx = 0, dy = 0): [number, number] => [T.pads[id].x + dx * u, T.pads[id].y + dy * u], wait = (s: number) => { for (let i = Math.round(s * 100); i > 0; i--) { now += 10; T.step(0.01); } };
  return { T, G, log, drift, brake, lay, at, wait, get big() { return big; }, down: (id: Hold, dx = 0, dy = 0, f = 1) => T.down(f, ...at(id, dx, dy), now), move: (id: Hold, dx = 0, dy = 0, f = 1) => T.move(f, ...at(id, dx, dy), now), up: (f = 1) => T.up(f, now), get now() { return now; } };
}
type H = ReturnType<typeof hand>;
/** A thumb rolls from one button to another in this many seconds. */ const roll = (h: H, a: Hold, b: Hold, s: number, f = 1): void => { const A = h.at(a), B = h.at(b); for (let i = 1; i <= 8; i++) { h.wait(s / 8); h.T.move(f, A[0] + ((B[0] - A[0]) * i) / 8, A[1] + ((B[1] - A[1]) * i) / 8, h.now); } };
const turbo = (h: H): void => { h.down('gas'); h.wait(0.1); h.up(); h.wait(0.1); h.down('gas'); };

for (const [u, lefty] of [[1, false], [1, true], [0.82, false], [2.1, true]] as const) describe(`units ${u}${lefty ? ', left-handed' : ''}`, () => {
  test('GAS is gas, two quick taps are turbo, pumping slowly is not', () => {
    const h = hand(u, lefty); h.down('gas'); expect(h.G.state).toBe('gas'); h.wait(1); h.up(); expect(h.G.state).toBe('up'); turbo(h); expect(h.G.state).toBe('turbo'); h.up(); expect(h.G.state).toBe('up');
    h.wait(1); h.down('gas'); h.wait(0.5); h.up(); h.wait(0.1); h.down('gas'); expect(h.G.state).toBe('gas');
  });
  test('GAS, FIRE, GAS within 0.2 s: the gas never drops, exactly one shot, no turbo', () => {
    const h = hand(u, lefty); h.down('gas'); h.wait(0.1); roll(h, 'gas', 'fire', 0.08); expect(h.T.pads.fire.n).toBe(1); expect(h.G.state).toBe('gas'); roll(h, 'fire', 'gas', 0.08); expect(h.log).toEqual(['gas', 'fire']); expect(h.G.state).toBe('gas'); h.wait(1); expect(h.log).toEqual(['gas', 'fire']);
  });
  test('a turbo that burns goes on while the thumb is on FIRE', () => { const h = hand(u, lefty); turbo(h); h.wait(0.5); roll(h, 'gas', 'fire', 0.08); expect(h.G.state).toBe('turbo'); roll(h, 'fire', 'gas', 0.08); expect(h.G.state).toBe('turbo'); expect(h.log.filter((x) => x === 'fire').length).toBe(1); });
  test('lifted from FIRE: gas for a quarter of a second, and coming back to GAS is no double tap', () => {
    const h = hand(u, lefty); h.down('gas'); h.wait(0.1); roll(h, 'gas', 'fire', 0.08); h.up(); h.wait(0.2); expect(h.G.state).toBe('gas'); h.down('gas'); h.wait(0.5); expect(h.G.state).toBe('gas'); expect(h.log).toEqual(['gas', 'fire']);
    roll(h, 'gas', 'fire', 0.08); h.up(); h.wait(0.3); expect(h.G.state).toBe('up'); h.down('gas'); expect(h.G.state, 'just after the quarter of a second').toBe('gas');
  });
  test('a finger that lands on FIRE gives no gas; sliding down onto GAS is gas only', () => { const h = hand(u, lefty); h.down('fire'); expect(h.G.state).toBe('up'); h.wait(0.1); h.up(); h.wait(0.1); h.down('fire'); expect(h.G.state).toBe('up'); roll(h, 'fire', 'gas', 0.1); expect(h.G.state).toBe('gas'); });
  test('FIRE held fires again every 0.35 s', () => { const h = hand(u, lefty); h.down('fire'); h.wait(1.1); expect(h.log).toEqual(['fire', 'again', 'again', 'again']); h.up(); h.wait(1); expect(h.log.length).toBe(4); });
  test('one thumb between GAS and DRIFT holds both, from either side', () => {
    const h = hand(u, lefty), s = lefty ? 1 : -1; h.down('gas'); h.wait(0.5); h.move('gas', s * 48, 6); expect([h.G.state, h.T.pads.drift.n]).toEqual(['gas', 1]); h.up(); expect(h.drift).toEqual([true, false]); h.wait(1);
    h.down('drift'); h.wait(0.1); h.move('gas', s * 48, 6); expect([h.G.state, h.T.pads.drift.n]).toEqual(['gas', 1]); h.move('gas'); expect([h.G.state, h.T.pads.drift.n]).toEqual(['gas', 0]);
  });
  test('sliding onto GAS never is half of a double tap', () => { const h = hand(u, lefty); h.down('gas'); h.wait(0.1); h.up(); h.wait(0.05); h.down('drift'); h.wait(0.05); h.move('gas'); expect(h.G.state).toBe('gas'); h.wait(0.05); h.up(); h.wait(0.1); h.down('gas'); expect(h.G.state, 'the slide was no first tap').toBe('gas'); });
  test('a turbo press on the seam with DRIFT is GAS alone for 0.25 s, then both', () => { const h = hand(u, lefty), s = lefty ? 1 : -1; h.down('gas'); h.wait(0.1); h.up(); h.wait(0.1); h.down('gas', s * 48, 6); expect([h.G.state, h.T.pads.drift.n]).toEqual(['turbo', 0]); h.wait(0.2); expect(h.T.pads.drift.n).toBe(0); h.wait(0.1); expect([h.G.state, h.T.pads.drift.n]).toEqual(['turbo', 1]); });
  test('BRAKE and GAS never together, FIRE and GAS never on one point', () => { const h = hand(u, lefty), P = h.T.pads; for (let i = 0; i <= 40; i++) for (const id of ['brake', 'fire'] as const) { const k = i / 40, s = h.T.hit(P.gas.x + (P[id].x - P.gas.x) * k, P.gas.y + (P[id].y - P.gas.y) * k); expect(s.has('gas') && s.has(id)).toBe(false); expect(s.size).toBe(1); } });
});

describe('RESET and BOOM', () => {
  test('deaf for half a second, then every press counts; what was held stays gas', () => {
    const h = hand(); h.down('gas'); h.wait(1); h.T.change(true); expect(h.G.state).toBe('gas'); h.up(); expect(h.G.state).toBe('up'); h.wait(0.2); h.down('gas'); expect([h.big, h.G.state]).toEqual([0, 'up']); h.up(); h.wait(0.4); h.down('gas'); expect([h.big, h.G.state]).toEqual([1, 'up']);
    h.T.change(false); expect(h.G.state, 'still held when the car is back').toBe('gas'); h.up(); h.wait(0.1); h.down('gas'); expect(h.G.state, 'that was no first tap').toBe('gas');
  });
  test('BOOM: one bang for each press', () => { const h = hand(); h.T.change(true); h.wait(0.6); for (let i = 0; i < 3; i++) { h.down('gas'); h.wait(0.05); h.up(); h.wait(0.05); } expect(h.big).toBe(3); expect(h.log).toEqual([]); });
});
describe('the phone', () => {
  test('a stage that changes its size takes nobody\'s thumb off the pedal', () => {
    const h = hand(); h.down('gas'); h.wait(0.5); const [x, y] = h.at('gas'); h.lay(0.82); h.T.moved(); h.T.move(1, x + 2, y, h.now); h.T.move(1, x + 6, y - 5, h.now); expect(h.G.state).toBe('gas'); expect(h.log).toEqual(['gas']); expect(h.T.pads.drift.n + h.T.pads.brake.n + h.T.pads.fire.n).toBe(0);
    h.move('brake'); h.move('brake', 0, 1); expect([h.G.state, h.T.pads.brake.n]).toEqual(['up', 1]);
  });
  test('a finger the phone takes away is no tap; letting go of everything lets go of everything', () => { const h = hand(); h.down('gas'); h.wait(0.1); h.T.up(1, 0); h.wait(0.05); h.down('gas'); expect(h.G.state).toBe('gas'); h.down('drift', 0, 0, 2); h.T.release(); expect([h.G.state, h.drift.at(-1), h.T.gasOn]).toEqual(['up', false, false]); h.wait(1); h.up(); expect(h.G.state).toBe('up'); });
  test('FIRE goes away under the thumb (a wreck): the thumb lies on GAS', () => { const h = hand(); h.down('gas'); roll(h, 'gas', 'fire', 0.1); h.T.show('fire', false); expect([h.T.pads.fire.n, h.T.pads.gas.n, h.G.state]).toEqual([0, 1, 'gas']); expect(h.log).toEqual(['gas', 'fire']); });
});
