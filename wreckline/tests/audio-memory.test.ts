import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import type { Game } from '../src/core/contracts';
import { Events } from '../src/core/events';
import { budget } from '../src/core/tier';
import { createAudio } from '../src/audio/audio';
import { Bank } from '../src/audio/bank';
import { FILES, type FileId } from '../src/audio/files';
import { CLIPS, ENGINES, LOOPS, MUSIC } from '../src/audio/manifest';
import { bytesOf, DRIVE, engineFiles, layers, MENU, MORE, rateOf, room, SECS, sides, tuneFiles } from '../src/audio/plan';

/**
 * The first tap on a real iPhone killed the page of v0.3: it held 60 MB of unpacked sound before anybody had touched the screen, and unpacked eight files at the same time (docs/PHONE-v0.3.1.md).
 * Here a pretend phone counts how much is held and how many files are being unpacked.
 */
const MB = 1048576, ALL = Object.keys(FILES) as FileId[];
class P { value = 0; constructor(v = 1) { this.value = v; } setTargetAtTime(v: number) { this.value = v; } setValueAtTime(v: number) { this.value = v; } cancelScheduledValues() {} }
const world = { busy: 0, most: 0, orders: [] as string[], fail: new Set<string>(), dead: false, contexts: 0 };
/** What decodeAudioData does on a phone: takes a while, and hands out sound of the rate it was asked for. */
const decode = (rate: number) => (raw: ArrayBuffer, ok: (b: unknown) => void, no: (e: Error) => void) => {
  const f = ALL[new Uint32Array(raw)[0]]; world.busy++; world.most = Math.max(world.most, world.busy); world.orders.push(`${f}@${rate}`);
  setTimeout(() => { world.busy--; if (world.dead) return; if (world.fail.has(f)) return no(new Error('broken')); const n = Math.floor(SECS[f] * rate); ok({ length: n, numberOfChannels: 1, sampleRate: rate, getChannelData: () => new Float32Array(8) }); }, 40);
};
const machines: any[] = [];
class Machine {
  state = 'suspended'; currentTime = 0; sampleRate = 48000; destination = {}; private h: (() => void)[] = []; constructor() { world.contexts++; machines.push(this); }
  private n(o: object = {}) { return { connect() {}, disconnect() {}, gain: new P(), frequency: new P(), Q: new P(), pan: new P(), delayTime: new P(), threshold: new P(), knee: new P(), ratio: new P(), attack: new P(), release: new P(), playbackRate: new P(), reduction: 0, start() {}, stop() {}, ...o }; }
  createGain() { return this.n(); } createBiquadFilter() { return this.n(); } createDynamicsCompressor() { return this.n(); } createWaveShaper() { return this.n(); } createAnalyser() { return this.n(); } createConvolver() { this.echo++; return this.n(); } createDelay() { return this.n(); } createStereoPanner() { return this.n(); } createChannelMerger() { return this.n(); }
  echo = 0; createBufferSource() { const s: any = this.n({ onended: null, stop: (t: number) => { this.ends.push([t, s]); } }); return s; } ends: [number, any][] = []; createBuffer(_c: number, n: number) { const d = new Float32Array(n); return { getChannelData: () => d }; }
  decodeAudioData = (raw: ArrayBuffer, ok: any, no: any) => decode(this.sampleRate)(raw, ok, no); addEventListener(_k: string, f: () => void) { this.h.push(f); } set(s: string) { if (this.state === s) return; this.state = s; for (const f of this.h) f(); }
  resume(): Promise<void> { this.set('running'); return Promise.resolve(); } suspend() { this.set('suspended'); return Promise.resolve(); }
  tick(dt: number) { this.currentTime += dt; for (const e of [...this.ends]) if (e[0] <= this.currentTime) { this.ends.splice(this.ends.indexOf(e), 1); e[1].onended?.(); } }
}
class Offline { decodeAudioData; constructor(_c: number, _n: number, rate: number) { this.decodeAudioData = decode(rate); } }
const L: Record<string, (() => void)[]> = {}, on = (k: string, f: () => void) => { (L[k] ??= []).push(f); }, touch = () => { for (const k of ['pointerup', 'touchend', 'click']) for (const f of L[k] ?? []) f(); };
const rig = (phone = true, light: 0 | 1 | 2 = 0) => {
  budget.phone = phone; budget.light = light; const g = { events: new Events(), time: { now: 0, real: 0, scale: 1, frame: 0 }, settings: { v: { music: 0.7, sfx: 0.9 } }, playing: false, paused: false, ui: { screen: 'menu' }, sky: { night: 1, w: { rain: 0, storm: 0, wind: 0, wet: 0 } }, vehicles: { player: null, list: [] } } as any, a = createAudio(g as Game), c = machines.at(-1) as Machine, bank = a.parts.bank; let top = 0;
  /** Seconds of the game, with a finished frame each time. */ const run = async (secs: number) => { for (let i = 0; i < secs * 20; i++) { g.time.real += 0.05; if (c.state === 'running') c.tick(0.05); a.update!(0.05, 0.05, 0); await vi.advanceTimersByTimeAsync(50); top = Math.max(top, bank.memory); } };
  return { g, a, c, bank, run, top: () => { const t = top; top = 0; return t / MB; }, held: () => bank.memory / MB };
};
beforeEach(() => {
  Object.assign(world, { busy: 0, most: 0, orders: [], fail: new Set(), dead: false, contexts: 0 }); machines.length = 0; for (const k in L) delete L[k]; vi.useFakeTimers(); vi.stubGlobal('AudioContext', Machine); vi.stubGlobal('OfflineAudioContext', Offline); vi.stubGlobal('window', { addEventListener: on }); vi.stubGlobal('document', { hidden: false, addEventListener: on });
  vi.stubGlobal('fetch', async (u: string) => ({ ok: true, status: 200, arrayBuffer: async () => new Uint32Array([ALL.findIndex((f) => u.includes(`/${f}.mp3`))]).buffer }));
});
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); budget.phone = false; budget.light = 0; });

describe('the plan', () => {
  test('every sound has a place in it, every tune and engine finds its files', () => {
    const has = new Set<FileId>([...MENU, ...DRIVE, ...MORE]); for (const T of [CLIPS, LOOPS]) for (const [k, s] of Object.entries(T)) expect(has.has(s[0]), k).toBe(true);
    for (const v of new Set(Object.keys(ENGINES).map((k) => k.split('_')[0]))) { expect(engineFiles(v, true).length, v).toBe(1); expect(engineFiles(v, false).length, v).toBeLessThanOrEqual(2); } for (const t of Object.keys(MUSIC)) expect(tuneFiles(t)).toHaveLength(6);
  });
  test('a phone has at least three variations of every crash without the extra files', () => { const first = new Set<FileId>(DRIVE); for (const k of ['crash_small', 'crash_med', 'crash_big', 'thud', 'crunch', 'glass']) { let n = 0; for (let i = 1; CLIPS[`${k}_${i}`]; i++) if (first.has(CLIPS[`${k}_${i}`][0])) n++; expect(n, k).toBeGreaterThanOrEqual(3); } });
  test('a computer unpacks everything at the rate it was made at, a phone never finer than that', () => { const all = () => Object.fromEntries(ALL.map((f) => [f, rateOf(f) || 48000])); budget.phone = false; const desk = all(); expect(desk).toMatchObject({ roam_bass: 24000, booms: 32000, engines: 24000, roam_chords: 24000, sfx: 48000 }); budget.phone = true; const phone = all(); for (const f of ALL) expect(phone[f], f).toBeLessThan(desk[f]); });
  test('each step down needs less: phone, after a crash of the page, after another one', () => {
    const need = () => [...MENU, ...DRIVE, ...engineFiles('muscle', false), ...tuneFiles('roam')].reduce((s, f) => s + bytesOf(f), 0) / MB; budget.phone = false; const desk = need(); budget.phone = true; const phone = need(); expect(rateOf('ui')).toBe(22050); budget.light = 1; const one = need(); expect(layers()).toHaveLength(2); expect(sides()).toEqual([]); budget.light = 2; const two = need(); expect(tuneFiles('race')).toEqual([]); expect(rateOf('ui')).toBe(22050);
    expect(phone).toBeLessThan(23); expect(phone).toBeLessThan(desk / 1.6); expect(one).toBeLessThan(16); expect(two).toBeLessThan(10); expect(room()[1] / MB).toBeLessThan(12);
  });
  test('no single file is long: a browser unpacks a file as a whole', () => { for (const f of ALL) if (!/_(drums|bass|chords|lead|side)/.test(f)) expect(SECS[f], f).toBeLessThan(17); });
});

describe('the first tap on a phone', () => {
  test('nothing is unpacked before it, and nothing inside it', async () => { const r = rig(); await r.run(5); expect(world.orders).toEqual([]); expect(r.bank.memory).toBe(0); touch(); expect(world.orders).toEqual([]); expect(r.c.state).toBe('running'); await r.run(0.3); expect(world.orders.length).toBeGreaterThan(0); });
  test('one file after the other, the menu first, at the rate a phone needs', async () => { const r = rig(); touch(); await r.run(3); expect(world.most).toBe(1); expect(world.orders.filter((o) => !o.startsWith('air'))).toEqual(['ui@22050', 'menu_drums@24000', 'menu_bass@12000', 'menu_chords@16000', 'menu_lead@16000', 'menu_chords_side@12000']); expect(r.a.parts.music!.playing).toBe('menu'); expect(r.held()).toBeLessThan(11); });
  test('in a race: engine, tyres and crashes before the music, everything under 25 MB', async () => {
    const r = rig(); r.g.playing = true; r.g.modes = { view: { mode: 'race' } }; touch(); await r.run(5); const at = (f: string) => world.orders.findIndex((o) => o.startsWith(f + '@')); expect(at('ui')).toBe(0); for (const f of ['car_muscle', 'loops', 'sfx', 'hit1', 'hit2', 'hit3', 'booms']) { expect(at(f), f).toBeGreaterThanOrEqual(0); expect(at(f), f).toBeLessThan(at('race_drums')); }
    expect(r.a.parts.music!.playing).toBe('race'); expect(r.top()).toBeLessThan(25); expect(r.a.ready).toBe(true);
  });
  test('three rounds of race, crash run, storm, garage and title: never more than 25 MB, no growth', async () => {
    const r = rig(), title: number[] = []; touch(); await r.run(3);
    for (let i = 0; i < 3; i++) {
      r.g.playing = true; r.g.modes = { view: { mode: 'race' } }; await r.run(8); r.g.modes.view.mode = 'pileup'; await r.run(8); r.g.modes.view.mode = 'roam'; r.g.sky.w.rain = r.g.sky.w.storm = 1; for (const n of ['magnet', 'bowl', 'alarm', 'finish_win', 'crane_groan', 'thunder_near']) r.a.play(n); await r.run(8); expect(r.bank.get('thunder')).toBeTruthy();
      r.g.playing = false; r.g.ui.screen = 'garage'; r.g.sky.w.rain = r.g.sky.w.storm = 0; await r.run(8); r.g.ui.screen = 'menu'; await r.run(50); title.push(r.held()); expect(r.a.parts.music!.playing).toBe('menu');
    }
    expect(r.top()).toBeLessThan(25); expect(title[2]).toBeCloseTo(title[0], 5); expect(title[0]).toBeLessThan(13);
  });
  test('the old tune is gone before the next one is unpacked', async () => { const r = rig(); touch(); await r.run(3); r.g.playing = true; r.g.modes = { view: { mode: 'race' } }; const both = () => r.bank.get('menu_drums') && r.bank.get('race_drums'); for (let i = 0; i < 100; i++) { await r.run(0.05); expect(both()).toBeFalsy(); } expect(r.a.parts.music!.playing).toBe('race'); });
  test('after the page was killed: two layers and no echo, then no music at all', async () => {
    const r = rig(true, 1); r.g.playing = true; r.g.modes = { view: { mode: 'race' } }; touch(); await r.run(5); expect(world.orders.filter((o) => o.startsWith('race_'))).toEqual(['race_drums@24000', 'race_chords@16000']); expect(r.top()).toBeLessThan(16); expect(r.c.echo).toBe(0);
    const q = rig(true, 2); q.g.playing = true; q.g.modes = { view: { mode: 'race' } }; world.orders.length = 0; for (const f of L.touchend) f(); await q.run(5); expect(world.orders.some((o) => /_(drums|bass|chords|lead)/.test(o))).toBe(false); expect(q.top()).toBeLessThan(10); expect(q.a.ready).toBe(true);
  });
  test('somebody who has the music off does not pay for it', async () => { const r = rig(); r.g.settings.v.music = 0; touch(); await r.run(3); expect(world.orders).toEqual(['ui@22050', 'air@16000']); r.g.settings.v.music = 0.5; await r.run(3); expect(r.a.parts.music!.playing).toBe('menu'); });
});

describe('when something goes wrong', () => {
  test('a context that is refused leaves the game quiet, not broken', async () => { vi.stubGlobal('AudioContext', class { constructor() { throw new Error('no'); } }); const w = vi.spyOn(console, 'warn').mockImplementation(() => {}); const g = { events: new Events(), time: { now: 0, real: 0, scale: 1, frame: 0 }, settings: { v: { music: 1, sfx: 1 } } } as unknown as Game, a = createAudio(g); expect(() => { touch(); a.unlock(); a.play('go'); a.update!(0.1, 0.1, 0); a.setMusic('race'); }).not.toThrow(); expect(a.state).toBe('off'); w.mockRestore(); });
  test('a phone that never lets the sound start: the taps go on, nothing is unpacked', async () => { const r = rig(); r.c.resume = () => Promise.reject(new Error('NotAllowedError')); touch(); await r.run(3); touch(); await r.run(1); expect(world.orders).toEqual([]); });
  test('a context that never comes back after a call: a later tap makes a new one, and the sound that is unpacked is kept', async () => {
    const r = rig(); touch(); await r.run(4); expect(world.contexts).toBe(1); const had = world.orders.length, never = () => new Promise<void>(() => {}); r.c.resume = never; r.c.set('interrupted'); await r.run(3); touch(); expect(world.contexts).toBe(1); await r.run(1); touch(); expect(world.contexts).toBe(1); await r.run(1); touch(); expect(world.contexts).toBe(2);
    const c = machines[1] as Machine; expect(c.state).toBe('running'); for (let i = 0; i < 80; i++) { r.g.time.real += 0.05; c.tick(0.05); r.a.update!(0.05, 0.05, 0); await vi.advanceTimersByTimeAsync(50); } expect(r.a.state).toBe('running'); expect(r.a.parts.music!.playing).toBe('menu'); expect(world.orders.slice(had).some((o) => o.startsWith('ui'))).toBe(false); touch(); await r.run(1); expect(world.contexts).toBe(2);
  });
  test('files that cannot be unpacked are tried twice, once without the special decoder, and stop nobody else', async () => { const r = rig(); world.fail = new Set(['ui', 'menu_lead']); touch(); await r.run(4); expect(world.orders.filter((o) => o.startsWith('ui'))).toEqual(['ui@22050', 'ui@48000']); expect(r.a.parts.music!.playing).toBe('menu'); expect(r.bank.failed.length).toBe(4); world.fail.clear(); await r.run(40); expect(r.bank.get('ui')).toBeTruthy(); });
  test('without drums there is no tune, and no storm of tries', async () => { const r = rig(); world.fail = new Set(['menu_drums']); touch(); await r.run(20); expect(r.a.parts.music!.playing).toBe('none'); expect(world.orders.filter((o) => o.startsWith('menu_drums')).length).toBeLessThanOrEqual(4); world.fail.clear(); await r.run(40); expect(r.a.parts.music!.playing).toBe('menu'); });
  test('a decoder that never answers does not hold up the rest for good', async () => { const r = rig(); world.dead = true; touch(); await r.run(5); world.dead = false; await r.run(30); expect(r.bank.get('ui')).toBeTruthy(); expect(r.a.parts.music!.playing).toBe('menu'); });
  test('a file that never comes over the net does not hold up the rest for good', async () => { const go = fetch; vi.stubGlobal('fetch', (u: string) => (u.includes('/ui.mp3') ? new Promise(() => {}) : go(u))); const r = rig(); touch(); await r.run(60); expect(r.a.parts.music!.playing).toBe('menu'); expect(r.bank.get('ui')).toBeFalsy(); });
  test('a page that stood still for half a minute does not unpack its sounds twice as finely afterwards', async () => { const r = rig(); world.dead = true; touch(); await r.run(13); world.dead = false; await r.run(5); expect(world.orders.filter((o) => o.startsWith('ui'))).toEqual(['ui@22050', 'ui@22050']); });
  test('a browser without other rates still plays, at its own', async () => { vi.stubGlobal('OfflineAudioContext', class { constructor() { throw new Error('NotSupportedError'); } }); const r = rig(); touch(); await r.run(3); expect(world.orders[0]).toBe('ui@48000'); expect(r.a.parts.music!.playing).toBe('menu'); });
  test('hidden in the middle of it, then back: it goes on', async () => { const r = rig(); touch(); await r.run(0.1); (document as any).hidden = true; for (const f of L.visibilitychange) f(); await r.run(2); expect(r.c.state).toBe('suspended'); (document as any).hidden = false; for (const f of L.visibilitychange) f(); await r.run(3); expect(r.c.state).toBe('running'); expect(r.a.parts.music!.playing).toBe('menu'); });
});

test('a sound that is asked for by name comes a moment late, a crash does not', async () => {
  const r = rig(); touch(); r.g.playing = false; await r.run(3); const v = r.a.parts.voices!, n = () => v.log.length; r.a.play('finish_win'); expect(n()).toBe(0); await r.run(0.3); expect(v.log).toEqual(['finish_win']);
  r.a.play('crash_big'); await r.run(0.05); r.a.play('explosion_big'); await r.run(1); expect(v.log.filter((x) => x === 'explosion_big')).toHaveLength(1); r.a.play('crash_big'); expect(v.log.at(-1)).toBe('crash_big');
});
test('two files that want the same room every frame take turns, they are not unpacked again and again', async () => {
  budget.phone = true; const c = new Machine(), b = new Bank(() => c as unknown as BaseAudioContext), full = [...MENU, ...DRIVE, ...engineFiles('muscle', false), ...tuneFiles('roam'), 'far_gt', 'far_van', 'far_rod', 'far_cab', 'far_rig', 'far_coach', 'far_tuner'] as FileId[]; b.plan(full); await vi.advanceTimersByTimeAsync(3000); const had = b.count; let top = 0;
  for (let i = 0; i < 20 * 60; i++) { for (const f of ['thunder', 'toys', 'rain', 'jobs', 'prize'] as FileId[]) b.ask(f); if (i % 30 === 0) b.plan(full); await vi.advanceTimersByTimeAsync(1000 / 60); top = Math.max(top, b.memory); } expect(top / MB).toBeLessThan(25); expect(b.count).toBeGreaterThan(had); expect(b.count - had).toBeLessThan(20);
});
test('one bank, one decoder for each rate: old browsers never let go of them', async () => { let made = 0; vi.stubGlobal('OfflineAudioContext', class extends Offline { constructor(a: number, b: number, c: number) { super(a, b, c); made++; } }); budget.phone = true; const c = new Machine(), b = new Bank(() => c as unknown as BaseAudioContext); b.plan(ALL); await vi.advanceTimersByTimeAsync(20000); expect(b.settled).toBe(true); expect(b.count).toBe(ALL.length); expect(made).toBeLessThanOrEqual(5); expect(world.most).toBe(1); });
