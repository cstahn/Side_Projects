import { afterEach, describe, expect, test, vi } from 'vitest';
import type { Game } from '../src/core/contracts';
import { Events } from '../src/core/events';
import { createHaptics, BUZZ } from '../src/core/haptics';
import { budget } from '../src/core/tier';
import { TAP, BrakePedal } from '../src/core/pedals';
import type { EventMap, V3, Vehicle } from '../src/core/types';
import { DEFS, HERO_IDS } from '../src/vehicle/defs';
import { CLIPS, LOOPS } from '../src/audio/manifest';
import { Engines } from '../src/audio/engine';
import { CAR_VOICE, Gearbox } from '../src/audio/gearbox';
import { bytesOf, DRIVE, engineFiles, MENU, MORE, tuneFiles } from '../src/audio/plan';
import { SOUNDS } from '../src/audio/sounds';
import { Roof, Voices, type Ear } from '../src/audio/voices';
import { Wiring } from '../src/audio/wiring';
import type { Bank } from '../src/audio/bank';

/** What v0.4 says and what the hand feels: blasts by size and distance, chains, houses, FIRE, and the pedals. */
type Said = { n: string; p: V3 | null; v: number; r: number; d: number; tone: number };
const rig = (o: object = {}) => {
  const said: Said[] = [], soon: string[] = [], aside: number[] = [], felt: string[] = [], player = { id: 1, kind: 'player', def: DEFS.rivet, pos: { x: 0, y: 0, z: 0 }, vel: { x: 0, y: 0, z: 0 }, fwd: { x: 0, y: 0, z: -1 }, speed: 20, fwdSpeed: 20, latSpeed: 0, grounded: 4, airTime: 0, health: 1, boost: 0.5, input: { throttle: 0, brake: 0 }, boosting: false, drifting: false, wrecked: false } as unknown as Vehicle;
  const g = { events: new Events(), time: { now: 0, real: 5, scale: 1, frame: 0 }, playing: true, paused: false, modes: { view: { mode: 'roam', phase: 'play' } }, haptics: { play: (n: string) => felt.push(n), update() {} }, vehicles: { player, list: [player] }, ...o } as any;
  const w = new Wiring(g as Game, { shot: (n, p, v, r, d = 0, tone = 1) => said.push({ n, p, v, r, d, tone }), beat: () => 0, listener() {}, scale() {}, engine() {}, others() {}, music() {}, energy() {}, soon: (f) => soon.push(f), aside: (k) => aside.push(k) }, () => null);
  return { g, w, said, soon, aside, felt, player, step: (n = 1) => { for (let i = 0; i < n; i++) { g.time.real += 1 / 60; w.update(1 / 60, 1 / 60); } }, bang: (z: number, radius: number, more: Partial<EventMap['explosion']> = {}) => { said.length = 0; g.events.emit('explosion', { pos: { x: 0, y: 0, z }, radius, power: radius * 1.2, instigator: 1, ...more }); return said.map((s) => s.n); }, find: (n: string) => said.find((s) => s.n === n) };
};
const rest = (r: ReturnType<typeof rig>, s = 9) => { r.g.time.real += s; };
afterEach(() => { budget.phone = false; budget.light = 0; vi.unstubAllGlobals(); });

describe('blasts', () => {
  test('small ones pop, bigger ones bang, the biggest rolls away', () => { const r = rig(); expect(r.bang(-20, 4)).toContain('pop'); expect(r.find('explosion')).toBeUndefined(); rest(r); expect(r.bang(-20, 7)).toContain('explosion'); rest(r); const xl = r.bang(-20, 18); expect(xl).toContain('explosion_big'); expect(xl).toContain('roll'); expect(r.find('roll')!.d).toBeGreaterThan(0.3); });
  test('a near one tears first, one down the street does not, one far away is only a dull thud', () => { const r = rig(); expect(r.bang(-18, 7)).toContain('crack'); rest(r); const mid = r.bang(-110, 7); expect(mid).toContain('explosion'); expect(mid).not.toContain('crack'); rest(r); expect(r.bang(-260, 7)).toEqual(['boom_far']); rest(r); expect(r.bang(-260, 18)).toEqual(['boom_far', 'roll']); });
  test('the far thud never beats the near bang', () => { const r = rig(), at = (n: string, d: number, v: number) => { const S = SOUNDS[n]; return v * S.vol * (S.near! / (S.near! + Math.max(0, d - S.near!) * 1.15)); }; r.bang(-169, 7); const near = at('explosion', 169, r.find('explosion')!.v); rest(r); r.bang(-171, 7); expect(at('boom_far', 171, r.find('boom_far')!.v)).toBeLessThan(near * 1.6); expect(at('boom_far', 171, r.find('boom_far')!.v)).toBeGreaterThan(near * 0.6); });
  test('fireworks, arcs and burning petrol each have a sound of their own', () => { const r = rig(); expect(r.bang(-20, 7, { look: 'firework' })).toEqual(['crack', 'firework']); rest(r); expect(r.bang(-4, 6.5, { look: 'none', kind: 'rocket' }), 'one that hits you has no picture, but a bang').toContain('firework'); rest(r); expect(r.bang(-20, 4.5, { look: 'arc' })).toEqual(['arc', 'pop']); rest(r); const car = r.bang(-20, 7, { kind: 'car' }); expect(car.indexOf('whoomp')).toBeLessThan(car.indexOf('explosion')); expect(r.find('explosion')!.d).toBeGreaterThan(0.03); });
  test('every bang of a chain is higher and more open than the last, none of them fades away, and the street makes room', () => {
    const r = rig(); let last: Said | null = null; const v: number[] = []; for (let n = 1; n <= 10; n++) { r.bang(-25, 7, { chain: n }); const e = r.find(n > 1 ? 'bang_beat' : 'explosion')!; if (last && n > 2) { expect(e.r).toBeGreaterThan(last.r); expect(e.tone).toBeGreaterThanOrEqual(last.tone); } last = e; v.push(e.v); for (let i = 0; i < 20; i++) r.step(); }
    expect(last!.r).toBeCloseTo(2 ** (4.5 / 12), 2); expect(Math.min(...v)).toBeGreaterThan(v[0] * 0.75); expect(r.aside).toEqual([...r.aside].sort((a, b) => a - b)); expect(r.aside.at(-1)).toBeGreaterThan(1);
    const R = new Roof(); R.hush = 1; R.update(1 / 60); expect(R.bed).toBeGreaterThan(4); expect(R.music).toBeGreaterThan(3); for (let i = 0; i < 130; i++) R.update(1 / 60); expect(R.bed).toBe(0);
  });
  test('Crash Mode keeps its own fire: no climbing, and in the thick of it no tears', () => { const r = rig({ modes: { view: { mode: 'pileup', phase: 'play' } } }); let cracks = 0; for (let n = 1; n < 20; n++) { r.bang(-20, 7, { chain: n }); if (n > 12 && r.find('crack')) cracks++; expect(r.find('explosion')!.r).toBeLessThan(1.2); r.step(9); } expect(cracks).toBe(0); expect(r.find('bang_beat')).toBeUndefined(); expect(r.aside).toEqual([]); });
});

describe('parked cars, houses, FIRE', () => {
  test('two alarms, never more, each a loop that ends by itself', () => { for (const n of ['alarm_a', 'alarm_b']) { expect(SOUNDS[n].loop).toBe(true); expect(LOOPS[n]).toBeTruthy(); } expect(LOOPS.alarm_a[2]).not.toBe(LOOPS.alarm_b[2]); });
  test('a house in sight has its sounds unpacked before anybody reaches it', () => { const r = rig({ houses: { list: [{ pos: { x: 0, y: 0, z: -600 }, stage: 0 }] } }); r.step(120); expect(r.soon).not.toContain('fall'); r.player.pos.z = -520; r.step(40); expect(r.soon).toContain('fall'); });
  test('a wall that goes is heard, a whole row of them is not a drum roll', () => { const r = rig(); for (let i = 0; i < 12; i++) r.g.events.emit('houseHit', { id: 1, kind: 'x', name: '', pos: { x: i, y: 0, z: 0 }, by: 1, left: 1 - i / 12 }); const b = r.said.filter((s) => s.n === 'breach'); expect(b.length).toBeGreaterThan(1); expect(b.at(-1)!.v).toBeLessThan(b[0].v); });
  test('a rocket whistles, a new shot clicks, and the hand feels when there is one again', () => {
    let L: { id: string; shots: number } | null = { id: 'rockets', shots: 4 }; const r = rig({ weapons: { look: () => L } }); r.step(2); expect(r.find('loaded')).toBeUndefined(); r.g.events.emit('shot', { v: r.player, id: 'rockets', pos: { x: 0, y: 1, z: 0 }, dir: { x: 0, y: 0, z: -1 } }); expect(r.find('whistle')).toBeTruthy();
    L = { id: 'rockets', shots: 0 }; r.step(); L = { id: 'rockets', shots: 1 }; r.step(); expect(r.said.filter((s) => s.n === 'loaded')).toHaveLength(1); expect(r.felt).toEqual(['loaded']); const first = r.find('loaded')!.v; r.said.length = 0; L = { id: 'rockets', shots: 2 }; r.step(); expect(r.find('loaded')!.v).toBeLessThan(first); expect(r.felt).toEqual(['loaded']); r.said.length = 0; L = null; r.step(); L = { id: 'ball', shots: 2 }; r.step(); expect(r.find('loaded')).toBeUndefined();
  });
  test('what the first rocket and the first blast need is there from the start, and a phone has room for a house and the powers beside the longest tune', () => {
    const must = new Set(DRIVE); for (const c of ['pop_1', 'crack_1', 'whistle', 'firework_1', 'firework_2', 'loaded', 'fuse', 'arc_1', 'boom_far', 'roll', 'slump', 'turbo_end', 'turbo_dry', 'crackle_1']) expect(must.has(CLIPS[c][0]), c).toBe(true); expect(must.has(LOOPS.brake[0])).toBe(true); expect(MORE[0]).toBe('fall');
    budget.phone = true; for (const t of ['roam', 'race', 'arena']) { const mb = [...MENU, ...DRIVE, ...engineFiles('muscle', false), ...tuneFiles(t), 'fall', 'parked', 'toys'].reduce((s, f) => s + bytesOf(f as never), 0) / 1048576; expect(mb, t).toBeLessThan(24.9); }
  });
});

describe('the car is governed by ear', () => {
  const drive = (id: string, v0: number) => { const box = new Gearbox(), v = { def: DEFS[id], input: { throttle: 1, brake: 0 }, fwdSpeed: v0, latSpeed: 0, speed: v0, grounded: 4, airTime: 0, drifting: false, boosting: false, wrecked: false, health: 1 } as unknown as Vehicle; return { box, v, step: (n = 1) => { let s = box.state; for (let i = 0; i < n; i++) s = box.update(v, CAR_VOICE[id], 1 / 60, 0, 0); return s; } }; };
  class P { value = 0; constructor(v = 0) { this.value = v; } setTargetAtTime(v: number) { this.value = v; } setValueAtTime(v: number) { this.value = v; } cancelScheduledValues() {} }
  const engines = () => { const n = (o = {}) => ({ connect() {}, disconnect() {}, ...o }), c = { currentTime: 0, createGain: () => n({ gain: new P(1) }), createBiquadFilter: () => n({ frequency: new P(), Q: new P() }), createStereoPanner: () => n({ pan: new P() }), createBufferSource: () => n({ playbackRate: new P(1), start() {}, stop() {} }) }, bank = { has: () => true, cut: (s: [string, number, number, number?]) => ({ buf: {}, at: s[1], len: s[2], rpm: s[3] ?? 0 }) } as unknown as Bank, ear: Ear = { pos: { x: 0, y: 0, z: 0 }, fwd: { x: 0, y: 0, z: -1 }, vel: { x: 0, y: 0, z: 0 } }, e = new Engines(c as unknown as BaseAudioContext, bank, ear, n() as never, n() as never, n() as never), said: string[] = []; e.onShot = (k) => said.push(k); return { c, e, said }; };
  test('gas away at speed: every car spits a little while it rolls, and falls silent when it is slow', () => {
    for (const id of HERO_IDS) { const d = drive(id, DEFS[id].handling.topSpeed * 0.8), E = engines(), go = (n: number) => { for (let i = 0; i < n; i++) { E.c.currentTime += 1 / 60; E.e.own_(d.step(), CAR_VOICE[id], 1 / 60); } }; go(90); expect(E.said.filter((k) => k === 'crackle'), id).toHaveLength(0); d.v.input.throttle = 0; go(180); const n = E.said.filter((k) => k === 'crackle').length; expect(n, id).toBeGreaterThan(0); expect(n, id).toBeLessThan(6); d.v.fwdSpeed = d.v.speed = 3; go(30); E.said.length = 0; go(240); expect(E.said.filter((k) => k === 'crackle'), id).toHaveLength(0); }
  });
  test('BRAKE: the discs come in softly with the button, the tyres only sing when it is held', () => {
    const d = drive('rivet', 35), p = new BrakePedal(); d.v.input.throttle = 0; d.step(30); const disc: number[] = [], tyre: number[] = []; for (let i = 0; i < 72; i++) { d.v.input.brake = p.step(true, 1 / 60); const s = d.step(); disc.push(s.brake!); tyre.push(s.skid); }
    for (let i = 1; i < disc.length; i++) { expect(disc[i]).toBeGreaterThanOrEqual(disc[i - 1] - 1e-9); expect(disc[i] - disc[i - 1]).toBeLessThan(0.07); expect(Math.abs(tyre[i] - tyre[i - 1])).toBeLessThan(0.06); } expect(tyre[14]).toBe(0); expect(tyre.at(-1)).toBeGreaterThan(0.25); d.v.input.brake = 0; expect(d.step(30).brake).toBeLessThan(0.02); d.v.input.brake = 0.85; d.v.fwdSpeed = d.v.speed = 0; expect(d.step(60).brake).toBeLessThan(0.05);
  });
  test('TURBO ends with a breath of air, an empty one coughs, and a double tap too short to be one says nothing', () => {
    const r = rig(), go = (secs: number, left: number) => { r.said.length = 0; r.player.boost = 0.5; r.g.events.emit('boostStart', { v: r.player }); r.g.time.real += secs; r.player.boost = left; r.g.events.emit('boostEnd', { v: r.player }); return r.said.map((s) => s.n).slice(1); }; rest(r); expect(go(1.2, 0.3)).toEqual(['turbo_end']); rest(r); expect(go(2, 0)).toEqual(['turbo_dry']); expect(r.felt).toContain('dry'); rest(r); expect(go(0.05, 0.4)).toEqual([]); expect(TAP.gap).toBeLessThan(0.5); (r.player as unknown as { shotMode: boolean }).shotMode = true; rest(r); expect(go(2, 0)).toEqual(['turbo_end']);
  });
});

describe('the hand', () => {
  const hand = () => { let t = 1000; const taps: [number, string][] = [], events = new Events(); vi.stubGlobal('window', { Capacitor: { Plugins: { Haptics: { impact: async (o: { style: string }) => { taps.push([Math.round(t - 1000), o.style[0]]); } } } } }); const h = createHaptics({ settings: { v: { haptics: true } }, events } as never, () => t); return { h, taps, events, run: (ms: number) => { for (let i = 0; i < ms / 16; i++) { t += 16; h.update(0.016); } } }; };
  const me = { kind: 'player' } as Vehicle, foe = { kind: 'rival' } as Vehicle, O = { x: 0, y: 0, z: 0 };
  test('a shot of your own is one tap, somebody else\'s is none', () => { const r = hand(); r.events.emit('shot', { v: foe, id: 'rockets', pos: O, dir: O }); r.run(200); expect(r.taps).toHaveLength(0); r.events.emit('shot', { v: me, id: 'rockets', pos: O, dir: O }); r.run(300); expect(r.taps).toHaveLength(1); });
  test('a chain is one tap for each bang, on the beat', () => { const r = hand(); for (let n = 2; n < 10; n++) { r.events.emit('explosion', { pos: O, radius: 7, power: 9, instigator: 1, size: 'M', chain: n }); r.run(340); } expect(r.taps).toHaveLength(8); });
  test('a falling house: it cracks, walls go, and the hand is still awake for the last thump', () => { const r = hand(); r.events.emit('houseDown', { id: 1, kind: 'x', name: '', size: 'L', pos: O, power: 1, by: 1 }); r.run(1450); expect(r.taps).toHaveLength(BUZZ.fall.length); r.h.pulse(0.92, 140); expect(r.taps).toHaveLength(BUZZ.fall.length + 1); expect(r.taps.at(-1)![1]).toBe('H'); expect(BUZZ.loaded).toHaveLength(2); });
});

test('ten blasts in three seconds: no kind has more voices than it may, and every blast is heard', () => {
  const n = (o = {}) => ({ connect() {}, disconnect() {}, ...o }); class P { value = 0; setTargetAtTime() {} setValueAtTime() {} cancelScheduledValues() {} }
  const c = { currentTime: 0, createGain: () => n({ gain: new P() }), createBiquadFilter: () => n({ frequency: new P(), Q: new P() }), createStereoPanner: () => n({ pan: new P() }), createBufferSource: () => n({ playbackRate: new P(), start() {}, stop() {} }) }, bank = { get: () => ({}), cut: (s: [string, number, number]) => ({ buf: {}, at: s[1], len: s[2], rpm: 0 }) } as unknown as Bank, ear: Ear = { pos: { x: 0, y: 0, z: 0 }, fwd: { x: 0, y: 0, z: -1 }, vel: { x: 0, y: 0, z: 0 } }, v = new Voices(c as unknown as BaseAudioContext, bank, ear, n() as never, n() as never, n() as never), r = rig(); let most = 0;
  for (let i = 0; i < 10; i++) { r.bang(-22 - i * 4, i === 6 ? 16 : 7, { chain: i + 1, kind: 'car' }); for (const s of r.said) v.play(s.n, s.p, s.v, s.r, s.d, s.tone); c.currentTime += 0.34; v.update(); r.g.time.real += 0.34; for (const k of new Set(v.log)) most = Math.max(most, (v as any).strips.filter((s: any) => s.src && s.name === k).length - SOUNDS[k].max!); } expect(most).toBeLessThanOrEqual(0); expect(v.log.filter((k) => k.startsWith('explosion') || k === 'bang_beat')).toHaveLength(10);
});
