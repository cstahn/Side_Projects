/** The FIRE button from the finger to the rocket: the real thumb rules, the real pedal machine, the real launcher; keys and gamepad through the real core/input.ts. */
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { GasPedal } from '../src/core/pedals';
import { PLACES, Thumbs, type Hold } from '../src/ui/hud/thumbs';
import { arms } from './weapons-kit';

describe('thumb', () => {
  /** What touch.ts does with the fingers, without a page. */
  async function hand(lefty = false) {
    const r = await arms(30), G = new GasPedal(), W = 844; let low = true; const T: Thumbs = new Thumbs({ gas: (d, t, s) => { if (d) G.down(t, s); else G.up(t); }, hold() {}, big() {}, felt() {}, pedal: () => G.state, fire: (again) => { if (again && !r.w.repeats) return; r.g.input.press('powerup'); } });
    for (const id of Object.keys(PLACES) as Hold[]) { const [x, y, q] = PLACES[id], p = T.pads[id]; p.x = lefty ? x : W - x; p.y = 380 - y; p.r = q; } let now = 1000; const wait = (s: number): void => { r.run(s, () => { now += 1000 / 60; T.step(1 / 60); if (G.state === 'up') low = false; return false; }); }, P = T.pads;
    return { r, G, T, wait, down: (id: Hold) => T.down(1, P[id].x, P[id].y, now), up: () => T.up(1, now), roll: (a: Hold, b: Hold, s: number) => { for (let i = 1; i <= 6; i++) { wait(s / 6); T.move(1, P[a].x + ((P[b].x - P[a].x) * i) / 6, P[a].y + ((P[b].y - P[a].y) * i) / 6, now); } }, get steady() { return low; }, count: () => r.w.rack(r.me)!.n };
  }
  for (const lefty of [false, true]) test(`GAS, FIRE, GAS in a fifth of a second${lefty ? ', left-handed' : ''}: the gas never drops, exactly one rocket, no turbo`, async () => { const h = await hand(lefty); h.down('gas'); h.wait(0.3); h.roll('gas', 'fire', 0.1); h.roll('fire', 'gas', 0.1); h.wait(0.5); expect(h.count()).toBe(3); expect(h.steady).toBe(true); expect(h.G.state).toBe('gas'); });
  test('FIRE held goes on shooting every 0.35 s until the box is empty, then with every new rocket', async () => { const h = await hand(); h.down('fire'); h.wait(0.05); expect(h.count()).toBe(3); expect(h.G.state).toBe('up'); h.wait(0.35); expect(h.count()).toBe(2); h.wait(0.75); expect(h.count()).toBe(0); h.wait(4.4); expect(h.r.of('shot' as never).length).toBe(0); expect(h.count()).toBe(0); h.wait(0.6); expect(h.r.w.rockets.air.length).toBe(1); });
  test('an item from the road is used once per press, and what is picked up while the thumb lies there waits', async () => {
    const h = await hand(); h.r.p.give(h.r.me, 'lovetrap'); h.wait(0.5); h.down('fire'); h.wait(1.2); expect(h.r.p.active(h.r.me)?.info.id).toBe('lovetrap'); expect(h.count(), 'and no rocket behind it').toBe(4); h.up();
    const q = await hand(); q.down('fire'); q.wait(0.05); q.r.p.give(q.r.me, 'pinball'); q.wait(1.5); expect(q.r.p.held(q.r.me)?.id).toBe('pinball'); q.up(); q.wait(0.1); q.down('fire'); q.wait(0.05); expect(q.r.p.active(q.r.me)?.info.id).toBe('pinball');
  });
});

describe('keys and pad', () => {
  const F = 1 / 60; let keys: Record<string, ((e: any) => void)[]> = {}, pads: any[] = [];
  beforeEach(() => { keys = {}; pads = []; const on = (k: string, f: (e: any) => void) => { (keys[k] ??= []).push(f); }; vi.stubGlobal('window', { addEventListener: on }); vi.stubGlobal('addEventListener', on); vi.stubGlobal('matchMedia', () => ({ matches: false })); vi.stubGlobal('navigator', { getGamepads: () => pads, userAgent: '', maxTouchPoints: 0 }); vi.stubGlobal('HTMLInputElement', class {}); });
  const make = async (repeats: boolean) => { const { Input } = await import('../src/core/input'), I = new Input({ settings: { v: { autoDrive: false } }, weapons: { repeats } } as never); return { I, shots: (s: number) => { let n = 0; for (let i = 0; i < s * 60; i++) { I.update(F, F); I.fixedUpdate(); if (I.pressed('powerup')) n++; } return n; }, key: (c: string, d: boolean) => { for (const f of keys[d ? 'keydown' : 'keyup'] ?? []) f({ code: c, preventDefault() {} }); } }; };
  for (const c of ['KeyF', 'KeyJ']) test(`${c}: a tap is one shot, held it repeats, and not with an item`, async () => { const a = await make(true); a.key(c, true); expect(a.shots(0.1)).toBe(1); a.key(c, false); expect(a.shots(1)).toBe(0); a.key(c, true); expect(a.shots(1.1)).toBe(4); a.key(c, false); keys = {}; const b = await make(false); b.key(c, true); expect(b.shots(1.1)).toBe(1); });
  test('gamepad LB the same', async () => { const a = await make(true), b = Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })); pads = [{ connected: true, mapping: 'standard', axes: [0, 0], buttons: b }]; a.shots(0.1); b[4] = { pressed: true, value: 1 }; expect(a.shots(1.1)).toBe(4); b[4] = { pressed: false, value: 0 }; expect(a.shots(1)).toBe(0); });
});
