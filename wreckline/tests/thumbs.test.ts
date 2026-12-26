/** The rules of the right thumb, on the real places of the buttons and with the real pedal machine (src/core/pedals.ts). */
import { afterEach, describe, expect, test, vi } from 'vitest';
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
/** The real Touch (src/ui/hud/touch.ts) and the real Input on a pretend page: just enough of one for a finger. */
describe('the big button in the game', () => {
  const page = async () => {
    type On = Record<string, ((e: any) => void)[]>; const on: On = {}, listen = (n: string, f: (e: any) => void) => { (on[n] ??= []).push(f); };
    class El { on: On = {}; cls = new Set<string>(); style = { setProperty() {} }; dataset = {}; textContent = ''; className = ''; content: any; offsetWidth = 100; offsetHeight = 30; set innerHTML(_: string) { this.content = { firstElementChild: new El() }; } append() {} replaceChildren() {} replaceWith() {} setAttribute() {} getAttribute() { return ''; } remove() {} animate() { return null; } setPointerCapture() {} querySelector() { return new El(); } querySelectorAll() { return [0, 1, 2, 3].map(() => new El()); } getBoundingClientRect() { return { left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 }; }
      classList = { add: (...c: string[]) => c.forEach((x) => this.cls.add(x)), remove: (...c: string[]) => c.forEach((x) => this.cls.delete(x)), contains: (c: string) => this.cls.has(c), toggle: (c: string, v?: boolean) => { const q = v ?? !this.cls.has(c); if (q) this.cls.add(c); else this.cls.delete(c); return q; } };
      addEventListener(n: string, f: (e: any) => void) { (this.on[n] ??= []).push(f); } fire(n: string, e: object) { for (const f of this.on[n] ?? []) f({ preventDefault() {}, stopPropagation() {}, ...e }); } }
    vi.stubGlobal('document', { createElement: () => new El(), createElementNS: () => new El(), createTextNode: () => ({ nodeValue: '' }), addEventListener: listen, querySelector: () => null, hidden: false, documentElement: new El(), body: null }); vi.stubGlobal('window', { addEventListener: listen, removeEventListener() {} }); vi.stubGlobal('addEventListener', listen); vi.stubGlobal('matchMedia', () => ({ matches: true })); vi.stubGlobal('HTMLInputElement', class {}); vi.stubGlobal('navigator', { getGamepads: () => [], userAgent: 'iPhone', maxTouchPoints: 5 });
    const { Input } = await import('../src/core/input'), { Touch } = await import('../src/ui/hud/touch'), view: any = { phase: 'play', mode: 'race', race: null, crash: null }, g: any = { settings: { v: { autoDrive: false, steering: 'thumb', steerSense: 1, tiltSense: 1, leftHanded: false } }, vehicles: { player: { wrecked: false, wreckTime: 0, boost: 1, boostMax: 1, boosting: false, speed: 20, corner: null } }, modes: { view }, haptics: { pulse() {} }, audio: { play() {} }, powerups: { active: () => null, held: () => null }, weapons: null, save: { d: { words: [] }, touch() {} } };
    const I = (g.input = new Input(g)); for (const f of on.touchstart) f({}); const T: any = new Touch(g); T.layout({ w: 844, h: 390, l: 47, r: 47, t: 0, b: 21, rim: 0, off: 0, u: 1, touch: true, lefty: false, short: false }); T.setVisible(true); let now = 1000; const at = (id: Hold) => ({ pointerId: 1, timeStamp: now, clientX: T.thumbs.pads[id].x, clientY: T.thumbs.pads[id].y });
    /** One step of the game, then the picture. True = this step skips the opening shot (modes.ts). */ const step = (n = 1) => { let skip = false; for (let i = 0; i < n; i++) { I.fixedUpdate(); skip ||= I.fresh() || I.pressed('confirm'); I.update(1 / 60, 1 / 60); T.update(1 / 60); now += 1000 / 60; } return skip; }; step(2);
    return { I, view, step, down: (id: Hold) => T.area.fire('pointerdown', at(id)), move: (id: Hold) => T.area.fire('pointermove', at(id)), up: () => T.area.fire('pointerup', at('gas')) };
  };
  afterEach(() => { vi.unstubAllGlobals(); });
  test('GAS skips the opening shot of a race; a thumb that lies there already or slides over does not, and a new press does', async () => {
    const h = await page(), { view, step } = h; view.phase = 'intro'; expect(step(30)).toBe(false); h.down('gas'); expect(step(3), 'a press').toBe(true); expect(step(30), 'held on: said once').toBe(false); expect(h.I.pedal).toBe('gas'); h.up(); expect(step(5)).toBe(false);
    view.phase = 'play'; h.down('gas'); step(5); view.phase = 'intro'; expect(step(60), 'it lay there before').toBe(false); h.up(); step(2); h.down('gas'); expect(step(2)).toBe(true); h.up(); step(60); h.down('drift'); expect(step(5)).toBe(false); h.move('gas'); expect(step(5), 'slid over from DRIFT').toBe(false); h.up();
  });
  test('at the lights pumping is no double tap, and in play GAS presses nothing else', async () => {
    const h = await page(), { view, step, I } = h; view.phase = 'countdown'; for (let i = 0; i < 4; i++) { h.down('gas'); step(4); expect(I.pedal).toBe('gas'); h.up(); step(4); } view.phase = 'play'; step(60); h.down('gas'); let other = false; for (let i = 0; i < 10; i++) { step(); other ||= I.pressed('confirm'); } expect(other, 'or it would take every offer in free roam').toBe(false); h.up(); step(4); h.down('gas'); step(2); expect(I.pedal).toBe('turbo'); h.up();
  });
});
