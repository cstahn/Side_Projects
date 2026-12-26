import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, test, vi } from 'vitest';
import type { Game } from '../src/core/contracts';
import type { V3, Vehicle } from '../src/core/types';
import { Events } from '../src/core/events';
import { DEFS, HERO_IDS } from '../src/vehicle/defs';
import { createAudio } from '../src/audio/audio';
import { findShift, type Bank } from '../src/audio/bank';
import { blend, Engines } from '../src/audio/engine';
import { CAR_VOICE, Gearbox } from '../src/audio/gearbox';
import { CLIPS, ENGINES, LOOPS, MUSIC, PULSE } from '../src/audio/manifest';
import { arrange, glide, Music, Sag, stemMix } from '../src/audio/music';
import { forceOf, Hits, loudness } from '../src/audio/hits';
import { ALIAS, SOUNDS } from '../src/audio/sounds';
import { MAX_VOICES, place, Roof, scale, UI_VOICES, Voices, type Ear } from '../src/audio/voices';
import { propSound, Wiring, type Desk } from '../src/audio/wiring';

const root = path.resolve(__dirname, '..'), dir = path.join(root, 'public/assets/audio');

// ------------------------------------------------------------------ a pretend audio context, just enough to count things
class P { value = 0; constructor(v = 0) { this.value = v; } setTargetAtTime(v: number) { this.value = v; } setValueAtTime(v: number) { this.value = v; } cancelScheduledValues() {} linearRampToValueAtTime(v: number) { this.value = v; } }
const node = (o: object = {}) => ({ connect() {}, disconnect() {}, ...o });
class Fake {
  currentTime = 0; sampleRate = 48000; state = 'running'; live: any[] = [];
  createGain() { return node({ gain: new P(1) }); } createBiquadFilter() { return node({ type: '', frequency: new P(350), Q: new P(1) }); } createStereoPanner() { return node({ pan: new P(0) }); }
  createBufferSource() { const c = this, s: any = node({ buffer: null, playbackRate: new P(1), loop: false, onended: null, start(t: number, at: number, d?: number) { s.at = at; s.end = d === undefined ? Infinity : t + d / s.playbackRate.value; c.live.push(s); }, stop(t: number) { s.end = Math.min(s.end, t); } }); return s; }
  tick(dt: number) { this.currentTime += dt; for (const s of [...this.live]) if (s.end <= this.currentTime) { this.live.splice(this.live.indexOf(s), 1); s.onended?.(); } }
}
const cutAll = { get: () => ({}), cut: (s: [string, number, number]) => ({ buf: { file: s[0] }, at: s[1], len: s[2], rpm: 0 }) } as unknown as Bank;
const ear = (): Ear => ({ pos: { x: 0, y: 0, z: 0 }, fwd: { x: 0, y: 0, z: -1 }, vel: { x: 0, y: 0, z: 0 } });
const desk = () => { const c = new Fake(), e = ear(); return { c, e, v: new Voices(c as unknown as BaseAudioContext, cutAll, e, node() as any, node() as any, node() as any) }; };

describe('sound files and tables', () => {
  test('every effect has its recording, every alias leads somewhere, at least 3 variations for crashes and props', () => {
    const count = (c: string) => { let n = CLIPS[c] ? 1 : 0; for (let i = 1; CLIPS[`${c}_${i}`]; i++) n++; return n; };
    for (const [k, d] of Object.entries(SOUNDS)) if (d.loop) expect(LOOPS[d.clip], k).toBeTruthy(); else expect(count(d.clip), k).toBeGreaterThan(0);
    for (const [k, [to]] of Object.entries(ALIAS)) { expect(SOUNDS[to], k).toBeTruthy(); expect(SOUNDS[k], `${k} is both a sound and an alias`).toBeUndefined(); }
    for (const k of ['crash_small', 'crash_med', 'crash_big', 'glass', 'wood', 'plastic', 'sign_clang', 'pole', 'bin', 'concrete', 'explosion']) expect(count(k), k).toBeGreaterThanOrEqual(3);
  });
  test('every name the game asks for exists', () => {
    const names = new Set<string>(); const walk = (d: string) => { for (const f of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, f.name); if (f.isDirectory()) { if (f.name !== 'dev' && p !== path.join(root, 'src/audio')) walk(p); } else if (/\.ts$/.test(f.name)) { const src = fs.readFileSync(p, 'utf8'); for (const m of src.matchAll(/audio\??\.play\(([^{]*?)(?:, \{|\))/g)) for (const q of m[1].matchAll(/[?:(]?\s*'([a-z_0-9]+)'/g)) if (!m[1].includes(`=== '${q[1]}'`)) names.add(q[1]); if (/setpieces/.test(p)) for (const m of src.matchAll(/\bsay\('([a-z_0-9]+)'/g)) names.add(m[1]); } } }; walk(path.join(root, 'src'));
    expect([...names].filter((n) => !Voices.resolve(n))).toEqual([]);
  });
  test('the whole folder stays under 5 MB and the slices lie inside their files', () => {
    const files = fs.readdirSync(dir), size = files.reduce((s, f) => s + fs.statSync(path.join(dir, f)).size, 0); expect(size).toBeLessThan(5e6);
    let probe = true; try { execFileSync('ffprobe', ['-version'], { stdio: 'ignore' }); } catch { probe = false; } if (!probe) return;
    const len: Record<string, number> = {}; for (const f of files) len[f.replace('.mp3', '')] = +execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', path.join(dir, f)]).toString();
    for (const T of [CLIPS, LOOPS, ENGINES, ...Object.values(MUSIC).map((m) => m.stems as any)]) for (const [k, s] of Object.entries(T) as [string, [string, number, number]][]) expect(s[1] + s[2] + PULSE, k).toBeLessThanOrEqual(len[s[0]] + 0.001);
  });
  test('music: stems of a track share one loop length, 16 bars long, a whole number of samples at 44.1 and 48 kHz', () => {
    expect(Object.keys(MUSIC).sort()).toEqual(['arena', 'menu', 'race', 'roam', 'roam_day']);
    for (const [k, m] of Object.entries(MUSIC)) { const L = m.stems.drums[2]; expect(L).toBeCloseTo((m.bars * 240) / m.bpm, 3); expect(m.bpm).toBeGreaterThanOrEqual(120); expect(m.bpm).toBeLessThanOrEqual(140.01); for (const s of Object.values(m.stems)) expect(Math.round((s[2] / L) * 1000) % 1000, k).toBe(0); for (const r of [44100, 48000]) expect(Math.abs(L * r - Math.round(L * r))).toBeLessThan(0.02); }
  });
});

describe('decoder differences', () => {
  test('finds the click wherever the decoder put it', () => {
    for (const late of [0, 1105 / 44100, 0.05]) { const d = new Float32Array(20000), at = Math.round((PULSE + late) * 48000); for (let i = -3; i <= 3; i++) d[at + i] = 0.8 * (1 - Math.abs(i) / 4); expect(findShift(d, 48000)).toBeCloseTo(late, 3); }
    expect(findShift(new Float32Array(20000), 48000)).toBe(0);
  });
});

describe('voices', () => {
  test('never more than 24, important sounds push out small ones, not the other way round', () => {
    const { v, c } = desk(); let n = 0; for (const k of ['wood', 'plastic', 'bin', 'pole', 'concrete', 'cardboard', 'foliage', 'spark', 'debris', 'splash']) for (let i = 0; i < 4; i++) v.play(k, { x: n++ * 9 % 50, y: 0, z: (n % 5) * 9 }, 1, 1);
    for (const k of ['ui_tap', 'chain_up', 'score_tick', 'go', 'lap', 'countdown', 'task_win', 'chain_bank']) v.play(k, null, 1, 1);
    c.tick(0.02); expect(v.active).toBeLessThanOrEqual(MAX_VOICES); expect(c.live.length).toBeLessThanOrEqual(MAX_VOICES); expect(v.stats.refused + v.stats.stolen).toBeGreaterThan(0);
    const before = v.log.length; v.play('explosion_big', { x: 5, y: 0, z: 0 }, 1, 1); expect(v.log.at(-1)).toBe('explosion_big'); expect(v.log.length).toBeGreaterThan(before - 1);
    // fill the world with big things, then a spark must not get in
    const d2 = desk(); const big = ['explosion', 'explosion_big', 'collapse', 'crash_big', 'crane_groan', 'cable_snap', 'shockwave', 'ball_hit', 'giant', 'parcel_boom']; for (const [j, k] of big.entries()) for (let i = 0; i < 3; i++) d2.v.play(k, { x: (i - 1) * 70, y: 0, z: j * 4 }, 1.4, 1); expect(d2.v.active).toBe(MAX_VOICES - UI_VOICES); d2.v.play('spark', { x: 1, y: 0, z: 0 }, 1, 1); expect(d2.v.log.at(-1)).not.toBe('spark');
  });
  test('score and menu sounds always have room during a pile-up', () => { const { v } = desk(); for (let i = 0; i < 60; i++) v.play(['crash_big', 'explosion', 'collapse', 'glass_big'][i % 4], { x: (i * 13) % 60, y: 0, z: (i * 7) % 40 }, 1, 1); v.play('chain_bank', null, 1, 1); expect(v.log.at(-1)).toBe('chain_bank'); });
  test('the same hit reported twice is one sound, two different hits are two', () => { const { v, c } = desk(), p = { x: 3, y: 0, z: 0 }; v.play('crash_med', p, 0.5, 1); c.tick(0.01); v.play('crash_med', { x: 3.5, y: 0, z: 0 }, 1, 1); expect(v.stats).toMatchObject({ played: 1, merged: 1 }); v.play('crash_med', { x: 40, y: 0, z: 0 }, 1, 1); expect(v.stats.played).toBe(2); });
  test('no variation is heard twice running', () => { const { v } = desk(); for (const n of [2, 3, 5]) { let last = -1; const seen = new Set<number>(); for (let i = 0; i < 200; i++) { const k = v.pick('x' + n, n); expect(k).not.toBe(last); expect(k).toBeLessThan(n); seen.add(k); last = k; } expect(seen.size).toBe(n); } });
  test('voices are freed when sounds end, loops when nobody asks any more', () => { const { v, c } = desk(); v.play('wood', { x: 0, y: 0, z: -3 }, 1, 1); v.play('siren', { x: 9, y: 0, z: 0 }, 1, 1); for (let i = 0; i < 100; i++) { c.tick(1 / 30); v.play('siren', { x: 9, y: 0, z: 0 }, 1, 1); v.update(); } expect(v.active).toBe(1); for (let i = 0; i < 200; i++) { c.tick(1 / 30); v.update(); } expect(v.active).toBe(0); expect(c.live.length).toBe(0); });
  test('a gas main and a burning tanker share one flame of sound: it stays with the louder one, moves along with it, and goes over when that one is out', () => {
    const { v, c } = desk(), near = { x: 9, y: 0, z: 0 }, far = { x: -60, y: 0, z: 0 }, where = (): number => { const s = (v as any).strips.find((q: any) => q.src); return s.pos.x; }, both = (n: number, a: typeof near | null): Set<number> => { const at = new Set<number>(); for (let i = 0; i < n; i++) { c.tick(1 / 20); if (a) v.play('gasjet', a, 1, 1); v.play('gasjet', far, 1, 1); v.update(); at.add(Math.round(where())); } return at; };
    v.play('gasjet', far, 1, 1); v.update(); expect([...both(30, near)]).toEqual([9]); near.x = 12; expect([...both(5, near)]).toEqual([12]); expect([...both(30, null)].at(-1)).toBe(-60);
  });
  test('distance, sides and front', () => {
    const e = ear(), o = { gain: 0, pan: 0, cut: 0, dist: 0 }, at = (x: number, z: number) => ({ ...place({ x, y: 0, z }, e, 10, 150, o) });
    expect(at(20, 0).pan).toBeGreaterThan(0.5); expect(at(-20, 0).pan).toBeLessThan(-0.5); expect(Math.abs(at(0, -20).pan)).toBeLessThan(0.01);
    expect(at(0, -5).gain).toBeCloseTo(1); expect(at(0, -30).gain).toBeLessThan(at(0, -15).gain); expect(at(0, -151).gain).toBe(0); expect(at(0, -100).cut).toBeLessThan(at(0, -10).cut); expect(at(0, 30).gain).toBeLessThan(at(0, -30).gain);
  });
  test('ticks climb a scale when they come fast', () => { for (let i = 1; i < 9; i++) expect(scale(i)).toBeGreaterThan(scale(i - 1)); expect(scale(4)).toBeCloseTo(2); });
});

describe('engine', () => {
  test('the loops always add up to a steady level', () => { for (const v of ['muscle', 'tuner', 'diesel', 'buggy', 'gt', 'wedge', 'hauler', 'van', 'rod', 'cab', 'wrecker', 'monster', 'coach', 'rig']) { const r: number[] = []; for (let i = 0; ENGINES[`${v}_on${i}`]; i++) r.push(ENGINES[`${v}_on${i}`][3]!); expect(r.length).toBeGreaterThanOrEqual(4); for (let x = r[0] * 0.8; x < r.at(-1)! * 1.15; x *= 1.02) { let p = 0; for (let i = 0; i < r.length; i++) p += blend(r, x, i) ** 2; expect(p).toBeCloseTo(1, 5); } } });
  test('four rivals around the car are together as loud as one', () => {
    const power = (n: number) => { const c = new Fake(), bank = { get: () => ({}), has: () => true, cut: (s: [string, number, number, number]) => ({ buf: {}, at: s[1], len: s[2], rpm: s[3] ?? 1000 }) } as unknown as Bank, e = new Engines(c as unknown as BaseAudioContext, bank, ear(), node() as any, node() as any, node() as any), cars = Array.from({ length: n }, (_, i) => ({ id: 200 + i, pos: { x: i % 2 ? 4 : -4, y: 0, z: i * 3 - 6 }, vel: { x: 0, y: 0, z: 0 }, rpm: 0.7, load: 1, big: false, voice: 'muscle' })); for (let i = 0; i < 30; i++) { c.tick(1 / 60); e.crowd(cars, 1 / 60); } return (e as any).others.reduce((s: number, o: any) => s + o.vol.target ** 2, 0); };
    expect(power(1)).toBeGreaterThan(0.9); expect(power(4)).toBeLessThan(1.1); expect(power(4)).toBeGreaterThan(0.9);
  });
  test('every hero car has an engine of its own', () => { const own = Object.values(CAR_VOICE).map((v) => v.split('@')[0]); expect(Object.keys(CAR_VOICE).sort()).toEqual([...HERO_IDS].sort()); expect(new Set(own).size).toBe(own.length); for (const v of own) { expect(ENGINES[`${v}_on3`], v).toBeTruthy(); expect(ENGINES[`${v}_off1`], v).toBeTruthy(); } });
  test('every car runs up through the gears and back down', () => {
    for (const id of Object.keys(CAR_VOICE)) {
      const b = new Gearbox(), d = DEFS[id]; expect(d, id).toBeTruthy(); const v = { def: d, input: { throttle: 1, brake: 0 }, fwdSpeed: 0, latSpeed: 0, speed: 0, grounded: 4, airTime: 0, drifting: false, boosting: false, wrecked: false } as unknown as Vehicle; let top = 0, flips = 0, last = 1;
      for (let i = 0; i < 60 * 14; i++) { v.boosting = i > 600; const lim = v.boosting ? d.handling.boostSpeed : d.handling.topSpeed; v.fwdSpeed = Math.min(lim, v.fwdSpeed + (d.handling.accel * (1 - v.fwdSpeed / lim / 1.05)) / 60 * 1.4); v.speed = v.fwdSpeed; const s = b.update(v, CAR_VOICE[id], 1 / 60, 0, 0); expect(s.rpm).toBeGreaterThanOrEqual(0); expect(s.rpm).toBeLessThanOrEqual(1.05); if (s.gear !== last) flips++; last = s.gear; top = Math.max(top, s.gear); }
      expect(top, id).toBeGreaterThanOrEqual(4); expect(flips, `${id} hunts between gears`).toBeLessThanOrEqual(top + 1);
      v.input.throttle = 0; v.input.brake = 1; v.boosting = false; for (let i = 0; i < 300; i++) { v.fwdSpeed = Math.max(0, v.fwdSpeed - 0.4); v.speed = v.fwdSpeed; b.update(v, CAR_VOICE[id], 1 / 60, 0, 0); } expect(b.gear, id).toBe(1); expect(b.rpm).toBeLessThan(0.2);
    }
  });
});

describe('music mix', () => { test('more energy never makes a stem of the groove quieter, and the lead waits', () => { const a = stemMix(0, {} as any), d0 = a.drums, l0 = a.lead; const b = stemMix(1, {} as any); expect(b.drums).toBeGreaterThan(d0); expect(l0).toBe(0); expect(b.lead).toBe(1); }); });

describe('game events', () => {
  const setup = () => { const said: string[] = [], events = new Events(), g = { events, time: { now: 0, real: 1, scale: 1, frame: 0 }, playing: true, paused: false } as unknown as Game, d: Desk = { shot: (n) => said.push(n), beat: () => 0.1, listener() {}, scale() {}, engine() {}, others() {}, music: (t) => said.push('music:' + t), energy() {} }; return { said, events, d, w: new Wiring(g, d, () => null), g }; };
  const car = (kind = 'player', def = 'rivet') => ({ id: kind === 'player' ? 1 : 105, kind, def: DEFS[def], pos: { x: 0, y: 0, z: 0 }, speed: 30, heavy: DEFS[def].role === 'heavy' }) as unknown as Vehicle; const O: V3 = { x: 0, y: 0, z: 0 }, N: V3 = { x: 1, y: 0, z: 0 };
  test('harder hits make bigger sounds', () => { const { said, events, w, g } = setup(), hit = (speed: number) => { said.length = 0; (g.time as any).real += 1; events.emit('impact', { a: car(), b: car('traffic', 'sedan'), point: O, normal: N, speed, force: 1, instigator: 1 }); w.update(1 / 60, 1 / 60); return said.find((n) => !n.startsWith('music')); }; expect(hit(1)).toBeUndefined(); expect(hit(4)).toBe('crash_small'); expect(hit(12)).toBe('crash_med'); expect(hit(30)).toBe('crash_big'); });
  test('every prop material has a sound', () => { for (const m of ['wood', 'metal', 'glass', 'plastic', 'concrete', 'fabric', 'plant', 'water', 'cardboard'] as const) expect(SOUNDS[propSound('thing', m, false)], m).toBeTruthy(); expect(propSound('hydrant', 'metal', false)).toBe('water_hydrant'); expect(propSound('streetlamp', 'metal', false)).toBe('pole'); expect(propSound('sign_stop', 'metal', false)).toBe('sign_clang'); });
  test('mayhem, chain, race and truck horn', () => { const { said, events } = setup(); events.emit('mayhem', { cells: 1 }); events.emit('mayhem', { cells: 1 }); events.emit('mayhem', { cells: 3 }); events.emit('chainBank', { total: 5000, pot: 1000, mult: 5, auto: false }); events.emit('raceFinish', { v: car(), place: 5 }); events.emit('honk', { v: car('traffic', 'bus') }); expect(said).toEqual(['mayhem_cell', 'mayhem_ready', 'chain_bank', 'finish_lose', 'horn_truck']); });
  test('set pieces speak for themselves', () => { const { said, events } = setup(), go = (id: string) => { said.length = 0; events.emit('setPieceFired', { id, name: id, by: 1, pos: O, routeBreaker: false }); const f = [...said]; said.length = 0; events.emit('setPieceLanded', { id, pos: O, power: 20, by: 1 }); return [f, [...said]]; }; expect(go('crane-2')[0]).toContain('crane_groan'); expect(go('water_tower')[1]).toContain('water_hydrant'); expect(go('glass_atrium')[1]).toContain('glass_big'); expect(go('something_new')[1]).toContain('collapse'); for (const id of ['crane', 'water_tower', 'glass_atrium', 'fuel_depot', 'rockslide', 'bridge', 'ice_cone']) for (const l of go(id)) for (const n of l) expect(SOUNDS[n], n).toBeTruthy(); });
  test('the garage lets you hear a car once, then goes quiet', () => { const { events } = setup(); let on = 0; const g = { events, time: { now: 0, real: 1, scale: 1, frame: 0 }, playing: false, paused: false, ui: { screen: 'garage' }, vehicles: { player: car(), list: [] } } as unknown as Game, w = new Wiring(g, { shot() {}, beat: () => 0, listener() {}, scale() {}, engine: (s) => { if (s) on++; }, others() {}, music() {}, energy() {} }, () => null); for (let i = 0; i < 600; i++) { (g.time as any).real += 1 / 60; w.update(1 / 60, 1 / 60); } expect(on).toBeGreaterThan(100); expect(on).toBeLessThan(200); });
  test('a chain that ends with its points kept does not sound like a loss', () => { const { said, events } = setup(); events.emit('chainLost', { pot: 500, mult: 4 } as any); expect(said).toEqual(['chain_lost']); said.length = 0; events.emit('chainLost', { pot: 500, mult: 4, kept: 500 } as any); expect(said).toEqual(['chain_lost', 'chain_bank']); });
  test('the arena shows no chain, so it does not play one', () => { const { said, events, g } = setup(); (g as any).modes = { view: { mode: 'arena' } }; events.emit('chainLost', { pot: 500, mult: 4, kept: 500 } as any); events.emit('chainBank', { total: 5000, pot: 1000, mult: 5, auto: false }); events.emit('chainSaved', { pot: 1, mult: 1 }); expect(said).toEqual([]); });
  test('a job you just drive away from does not play the sad tune, a perfect start is heard', () => { const { said, events } = setup(), j = { id: 'x', title: '', reward: 0 }; events.emit('taskEnd', { ...j, won: false, quiet: true }); expect(said).toEqual([]); events.emit('taskEnd', { ...j, won: false }); expect(said).toEqual(['task_fail']); said.length = 0; events.emit('raceStart', { how: 'none' }); expect(said).toEqual([]); events.emit('raceStart', { how: 'perfect' }); expect(said).toContain('backfire'); });
  test('a broken event never reaches the game', () => { const { events } = setup(); const w = console.warn; console.warn = () => {}; try { expect(() => events.emit('impact', {} as any)).not.toThrow(); } finally { console.warn = w; } });
  test('music follows the mode', () => { const { said, w, g } = setup(); w.update(1 / 60, 1 / 60); (g as any).modes = { view: { mode: 'race' } }; w.update(1 / 60, 1 / 60); (g as any).playing = false; w.update(1 / 60, 1 / 60); expect(said).toEqual(['music:roam', 'music:race', 'music:menu']); });
});

test('without audio hardware everything is quiet and nothing throws', () => {
  for (const g of [{}, { events: new Events(), time: { now: 0, real: 0, scale: 1, frame: 0 }, settings: { v: { music: 1, sfx: 1 } } }] as unknown as Game[]) {
    const a = createAudio(g); expect(a.ready).toBe(false);
    expect(() => { a.unlock(); a.play('crash_big', { pos: { x: 0, y: 0, z: 0 } }); a.setMusic('race'); a.setMusicEnergy(1); a.setEngine({ rpm: 1, load: 1, gear: 1, speed: 9, boost: 0, skid: 0, scrape: 0, air: false, wet: 0 }, 'muscle'); a.setOthers([]); a.setListener({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: -1 }, { x: 0, y: 0, z: 0 }); a.setTimeScale(0.3); a.duck(1, 1); a.update!(0.016, 0.016, 0); a.reset!(); }).not.toThrow();
  }
});

describe('crashes are built, not played back', () => {
  type Said = [name: string, vol: number, rate: number, delay: number]; const P: V3 = { x: 0, y: 0, z: 0 };
  const rig = (seed = 1) => { const out: Said[] = []; let s = seed; const h = new Hits((n, _p, v, r, d = 0) => { out.push([n, v, r, d]); }, () => (s = (s * 48271) % 2147483647) / 2147483647); return { h, out }; };
  test('a tap is at least 16 dB under the worst crash, and it never goes down with more force', () => { expect(20 * Math.log10(loudness(1) / loudness(forceOf(4)))).toBeGreaterThan(16); let last = 0; for (let v = 1; v < 70; v += 1) { const l = loudness(forceOf(v)); expect(l).toBeGreaterThanOrEqual(last); last = l; } });
  test('more force, more layers', () => { const n = (speed: number) => { const { h, out } = rig(); h.add(P, forceOf(speed), { me: true, mass: 1400 }); h.flush(1); return out.length; }; expect(n(3)).toBeLessThanOrEqual(3); expect(n(14)).toBeGreaterThan(n(3)); expect(n(45)).toBeGreaterThan(n(14)); });
  test('five reports of one collision are one crash', () => { const { h, out } = rig(); h.add(P, 0.4, { me: true }); h.add({ x: 1, y: 0, z: 1 }, 0.7, { wreck: true, glass: 0.7 }); h.add({ x: 2, y: 0, z: 0 }, 0.06, { metal: 1 }); h.add({ x: 0, y: 1, z: 2 }, 0.1, { metal: 1 }); h.add(P, 0.08, { glass: 0.9 }); h.flush(1); expect(out.filter(([n]) => n === 'crash_big')).toHaveLength(1); expect(out.filter(([n]) => n === 'thud')).toHaveLength(1); });
  test('grinding along a car is not a machine gun', () => { const { h, out } = rig(); for (let i = 0; i < 12; i++) { h.add({ x: i * 0.4, y: 0, z: 0 }, 0.5 - i * 0.01, { me: true }); h.flush(1 + i / 60); } expect(out.filter(([n]) => n === 'crash_med' || n === 'crash_big').length).toBeLessThanOrEqual(4); });
  test('the same hit a hundred times is never the same twice', () => { const { h, out } = rig(7), seen = new Set<string>(); for (let i = 0; i < 100; i++) { out.length = 0; h.add(P, 0.7, { me: true, mass: 1400 }); h.flush(10 + i); seen.add(out.map(([n, v, r, d]) => `${n} ${v.toFixed(2)} ${r.toFixed(2)} ${d.toFixed(2)}`).join('|')); } expect(seen.size).toBe(100); });
  test('your own crash is louder than one you caused, and both than one that has nothing to do with you', () => { const l = (o: object) => { const { h, out } = rig(3); h.add(P, 0.7, { mass: 1400, ...o }); h.flush(1); return out[0][1]; }; const mine = l({ me: true }), his = l({ his: true }), other = l({}); expect(mine).toBeGreaterThan(his * 1.1); expect(his).toBeGreaterThan(other * 1.5); });
  test('a whole street of lamp posts is not one hundred equal crashes', () => { const { h } = rig(5), v: number[] = []; for (let i = 0; i < 60; i++) { h.flush(1 + i * 0.1); v.push(h.spread().vol); } expect(v[0]).toBe(1); expect(v.filter((x) => x === 0).length).toBeGreaterThan(8); expect(Math.max(...v.slice(20))).toBeLessThan(0.75); h.flush(20); expect(h.spread().vol).toBe(1); });
  test('what you steer into something is heard, however much is crashing around you or far away', () => {
    const body = (near: number, drives: boolean) => { const { h, out } = rig(9); let heard = 0, body = 0; for (let i = 0; i < 1200; i++) { if (i % 8 === 0) h.add({ x: 300 + (i % 7) * 20, y: 0, z: 0 }, forceOf(25), { near }); const mine = i % 60 === 59; if (mine) h.add(P, forceOf(12), { me: true, drives, mass: 1400 }); out.length = 0; h.flush(1 + i / 60); if (mine) { const l = out.filter(([, , , d]) => d < 0.1); if (l.length) heard++; if (l.some(([n]) => n === 'crash_med')) body++; } } return [heard, body]; };
    expect(body(1, true)).toEqual([20, 20]); expect(body(0, false)).toEqual([20, 20]); expect(body(1, false)[1]).toBeLessThan(6); // the last one is a wreck being pushed about in a pile-up: grit
  });
  test('a rival who crashes beside you does not swallow your own crash a moment later', () => { const own = (first: boolean) => { const { h, out } = rig(4); h.add(P, 0.75, { me: first, drives: first }); h.flush(1); out.length = 0; h.add(P, 0.73, { me: true, drives: true, wall: true }); h.flush(1.05); return out.map(([n]) => n); }; expect(own(false)).toContain('crash_big'); expect(own(true)).not.toContain('crash_big'); });
  test('lamp posts falling at the other end of town do not count', () => { const { h } = rig(5); for (let i = 0; i < 60; i++) { h.flush(1 + i * 0.1); h.spread(0); } expect(h.spread().vol).toBe(1); });
  test('heavy things sound lower', () => { const r = (mass: number) => { const { h, out } = rig(3); h.add(P, 0.8, { mass }); h.flush(1); return out[0][2]; }; expect(r(14000)).toBeLessThan(r(1200) * 0.8); });
});

describe('the roof', () => {
  const run = (r: Roof, s: number) => { for (let i = 0; i < s * 60; i++) r.update(1 / 60); };
  test('a big crash pushes engine and music down and lets them back up', () => { const r = new Roof(); r.push(1.1, 0.18); r.update(1 / 60); expect(r.bed).toBeGreaterThan(8); expect(r.music).toBeGreaterThan(5); expect(r.under(0.06)).toBeLessThan(0.6); expect(r.under(0.9)).toBe(1); run(r, 1.5); expect(r.bed).toBe(0); expect(r.under(0.06)).toBe(1); });
  test('small sounds leave the rest alone', () => { const r = new Roof(); r.push(0.2, 0.05); r.update(1 / 60); expect(r.bed).toBe(0); expect(r.music).toBe(0); });
  test('a long pile-up does not switch the car and the music off for good', () => { const r = new Roof(); let worst = 0; for (let i = 0; i < 60 * 8; i++) { if (i % 12 === 0) r.push(1.2, 0.18); r.update(1 / 60); if (i > 60 * 4) worst = Math.max(worst, r.bed); } expect(worst).toBeLessThan(7); });
});

describe('music clock', () => {
  test('knows the beat after slow motion', () => {
    let rate = 1, pos = 0, exact = 0, r2 = 1; const N = 4000, dt = 1 / 60; for (let i = 0; i < 600; i++) { const to = i > 100 && i < 160 ? 0.5 : i > 300 && i < 420 ? 0.62 : 1; const q = glide(rate, to, dt); pos += q.played; rate = q.rate; for (let k = 0; k < N / 100; k++) { const h = dt / (N / 100); r2 += (to - r2) * (1 - Math.exp(-h / 0.045)); exact += r2 * h; } }
    expect(pos).toBeCloseTo(exact, 1); expect(pos).toBeLessThan(10 - 0.45);
  });
  test('day and night share a beat: the change keeps the place in the bar', async () => {
    const c = new Fake(), loaded = { load: async () => ({ buf: {}, shift: 0 }), get: () => ({}), cut: (s: [string, number, number]) => ({ buf: { file: s[0] }, at: s[1], len: s[2], rpm: 0 }) } as unknown as Bank, m = new Music(c as unknown as BaseAudioContext, loaded, node() as any); m.set('roam'); await new Promise((r) => setTimeout(r, 5));
    for (let i = 0; i < 60 * 9; i++) { c.tick(1 / 60); m.update(1 / 60, 1, 1, 0); } const wait = m.untilBeat(4); m.set('roam_day'); await new Promise((r) => setTimeout(r, 5)); const news = c.live.slice(-4); expect(m.playing).toBe('roam_day'); expect(news[0].at - 0.19).toBeGreaterThan(8.5); expect(news[0].at - 0.19).toBeLessThan(9.2); for (let i = 0; i < 12; i++) { c.tick(1 / 60); m.update(1 / 60, 1, 1, 0); } expect(Math.abs(m.untilBeat(4) - (wait - 0.2))).toBeLessThan(0.02);
  });
  test('the tune plays in stereo from middle and side: both start at the same place in the bar', async () => {
    const c = new Fake() as any; c.createChannelMerger = () => node(); const bank = { load: async () => ({ buf: {}, shift: 0 }), get: () => ({}), cut: (s: [string, number, number]) => ({ buf: { file: s[0] }, at: s[1], len: s[2], rpm: 0 }) } as unknown as Bank, m = new Music(c, bank, node() as any); m.set('race'); await new Promise((r) => setTimeout(r, 5));
    expect(c.live.map((s: any) => s.buffer.file)).toEqual(['race_drums', 'race_bass', 'race_chords', 'race_chords_side', 'race_lead', 'race_lead_side']); expect(new Set(c.live.map((s: any) => s.at)).size).toBe(1);
  });
});

describe('music in slow motion', () => {
  const run = (scales: [number, number][]) => { const s = new Sag(), out: number[] = []; for (const [k, secs] of scales) for (let i = 0; i < secs * 60; i++) out.push(s.speed(k, Math.min(1, Math.max(0, (Math.sqrt(k) - 0.42) / 0.58)), 1 / 60)); return out; };
  const dips = (l: number[]) => { let n = 0, down = false; for (const x of l) { if (!down && x < 0.9) { down = true; n++; } if (down && x > 0.97) down = false; } return n; };
  test('it goes down with the first blow, comes back and stays: a crash show does not make it sag seven times', () => { const l = run([[1, 1], [0.24, 1], [0.51, 0.5], [0.7, 1], [0.35, 1], [0.2, 0.5], [0.64, 1], [0.3, 1], [0.64, 1.5], [0.3, 1.5], [0.66, 0.5], [0.27, 1]]); expect(Math.min(...l)).toBeLessThan(0.6); expect(dips(l)).toBe(1); expect(l.at(-1)).toBe(1); });
  test('the next slow motion pulls it down again, a slight one does not', () => { expect(dips(run([[1, 1], [0.24, 4], [1, 1], [0.24, 1]]))).toBe(2); expect(dips(run([[1, 1], [0.6, 2], [1, 1]]))).toBe(0); });
});

describe('the mood of the music', () => {
  const O: V3 = { x: 0, y: 0, z: 0 }, player = { kind: 'player', def: DEFS.rivet, pos: O, vel: O, fwd: { x: 0, y: 0, z: 1 }, speed: 0, fwdSpeed: 0, latSpeed: 0, grounded: 4, airTime: 0, input: { throttle: 0, brake: 0 }, boosting: false, drifting: false, wrecked: false } as unknown as Vehicle;
  const rig = (view: object, sky = {}) => { const e: number[] = [], snaps: number[] = [], said: string[] = [], g = { events: new Events(), time: { now: 0, real: 5, scale: 1, frame: 0 }, playing: true, paused: false, modes: { view }, sky, vehicles: { player, list: [] } } as unknown as Game; const w = new Wiring(g, { shot: (n) => said.push(n), beat: () => 0, listener() {}, scale() {}, engine() {}, others() {}, music: (t) => said.push('music:' + t), energy: (x) => e.push(x), snap: (x) => snaps.push(x) }, () => null); return { g, w, e, snaps, said, step: () => { (g.time as any).real += 1 / 60; w.update(1 / 60, 1 / 60); return e.at(-1)!; } }; };
  test('a crash run builds with the money', () => { const C = { phase: 'crash', bill: 0, medal: 0, medals: [1e6, 3e6, 9e6], detonator: { ready: false } }, r = rig({ mode: 'pileup', phase: 'play', crash: C }); const a = r.step(); C.bill = 2e6; const b = r.step(); C.bill = 9e6; const c = r.step(); C.detonator.ready = true; const d = r.step(); expect(b).toBeGreaterThan(a + 0.1); expect(c).toBeGreaterThan(b + 0.1); expect(d).toBeGreaterThan(c); });
  test('the first hit of a crash run has a sound of its own, the medal its stamp', () => { const C = { phase: 'launch', bill: 0, medal: 0, medals: [1e6, 3e6, 9e6], detonator: { ready: false } }, r = rig({ mode: 'pileup', phase: 'play', crash: C }); r.step(); expect(r.said).not.toContain('first_hit'); C.phase = 'crash'; r.step(); expect(r.said.filter((n) => n === 'first_hit')).toHaveLength(1); r.step(); C.phase = 'bill'; r.step(); C.phase = 'done'; C.medal = 2; r.step(); r.step(); expect(r.said.filter((n) => n === 'first_hit')).toHaveLength(1); expect(r.said.filter((n) => n === 'stamp')).toHaveLength(1); });
  test('it holds its breath on the grid and drops on GO', () => { const V = { mode: 'race', phase: 'countdown', lap: 1, laps: 3, place: 4 }, r = rig(V); expect(r.step()).toBeLessThan(0.1); V.phase = 'play'; r.step(); expect(r.snaps).toHaveLength(1); expect(r.snaps[0]).toBeGreaterThan(0.5); });
  test('sunrise changes the instruments, a cloud does not', () => { const sky = { night: 1, w: {} }, r = rig({ mode: 'roam', phase: 'play' }, sky); r.step(); sky.night = 0.5; r.step(); sky.night = 0.2; r.step(); sky.night = 0.5; r.step(); sky.night = 0.8; r.step(); expect(r.said.filter((n) => n.startsWith('music'))).toEqual(['music:roam', 'music:roam', 'music:roam_day', 'music:roam_day', 'music:roam']); });
});

describe('what a busy scene must not do', () => {
  const O: V3 = { x: 0, y: 0, z: 0 };
  const rig = (list: Vehicle[] = []) => {
    const said: [string, number][] = [], player = { id: 1, kind: 'player', def: DEFS.rivet, pos: { ...O }, vel: { x: 0, y: 0, z: 40 }, fwd: { x: 0, y: 0, z: 1 }, speed: 40, fwdSpeed: 40, latSpeed: 0, grounded: 4, airTime: 0, health: 1, input: { throttle: 0, brake: 0 }, boosting: false, drifting: false, wrecked: false } as unknown as Vehicle;
    const g = { events: new Events(), time: { now: 0, real: 5, scale: 1, frame: 0 }, playing: true, paused: false, modes: { view: { mode: 'roam', phase: 'play' } }, vehicles: { player, list: [player, ...list] } } as unknown as Game, w = new Wiring(g, { shot: (n, _p, v) => said.push([n, v]), beat: () => 0, listener() {}, scale() {}, engine() {}, others() {}, music() {}, energy() {} }, () => null);
    return { said, g, w, player, step: (dt = 1 / 60) => { (g.time as any).real += dt; w.update(dt, dt); }, count: (n: string) => said.filter(([k]) => k === n).length };
  };
  test('a crash show that drifts between a third and two thirds of full speed is one slow motion', () => { const r = rig(), at = (s: number, k = 30) => { (r.g.time as any).scale = s; for (let i = 0; i < k; i++) r.step(); }; at(1); for (const s of [0.24, 0.65, 0.3, 0.64, 0.36, 0.55]) at(s); expect(r.count('whoosh_slow')).toBe(1); expect(r.count('slowmo_out')).toBe(0); at(1); expect(r.count('slowmo_out')).toBe(1); at(0.5); at(1); expect(r.count('whoosh_slow')).toBe(1); });
  test('a near miss is heard when the car goes by, and only once', () => {
    const o = { id: 105, kind: 'traffic', def: DEFS.sedan, pos: { x: DEFS.sedan.half.x + DEFS.rivet.half.x + 0.6, y: 0, z: 12 }, vel: { x: 0, y: 0, z: -20 }, speed: 20, heavy: false } as unknown as Vehicle, r = rig([o]); let gone = 0;
    for (let i = 0; i < 60; i++) { o.pos.z -= 1; r.step(); if (o.pos.z < 0 && !gone) { gone = i; expect(r.count('whoosh_near')).toBe(1); expect(r.said.find(([k]) => k === 'whoosh_near')![1]).toBeGreaterThan(0.7); } if (gone && i === gone + 9) r.g.events.emit('nearMiss', { v: r.player, other: o, gap: 0.6, oncoming: true }); } expect(gone).toBeGreaterThan(0); expect(r.count('whoosh_near')).toBe(1);
  });
  test('a fire running through a pile crackles, its first bangs stand out', () => { const r = rig(); for (let i = 0; i < 20; i++) { r.g.events.emit('explosion', { pos: { x: i, y: 0, z: 0 }, radius: 7, power: 9, instigator: 1 } as any); for (let k = 0; k < 12; k++) r.step(); } const v = r.said.filter(([k]) => k === 'explosion').map(([, x]) => x); expect(v).toHaveLength(20); expect(v[0]).toBeGreaterThan(v[10] * 1.4); expect(r.count('debris')).toBeLessThan(14); });
  test('coming back after a wreck has a sound, the start of a run does not begin with it', () => { const r = rig(); r.step(); r.g.events.emit('playerReset', { instant: false } as any); r.step(); expect(r.count('slowmo_out')).toBe(1); r.g.events.emit('playerReset', { instant: true } as any); r.g.events.emit('runStart', { mode: 'race' } as any); r.step(); expect(r.count('slowmo_out')).toBe(1); });
  test('your own horn answers even in a street full of horns, a horn out of earshot blocks nobody', () => { const r = rig(), honk = (id: number, kind: string, z: number) => r.g.events.emit('honk', { v: { id, kind, def: DEFS[kind === 'player' ? 'rivet' : 'sedan'], pos: { x: 0, y: 0, z }, heavy: false } as unknown as Vehicle }); honk(106, 'traffic', 900); expect(r.said).toHaveLength(0); honk(107, 'traffic', 20); honk(108, 'traffic', 20); expect(r.said).toHaveLength(1); honk(1, 'player', 0); expect(r.said).toHaveLength(2); });
  test('eight rivals lighting their boost are not eight rockets', () => { const r = rig(); for (let i = 0; i < 60; i++) { r.g.events.emit('boostStart', { v: { id: 200 + (i % 8), kind: 'rival', def: DEFS.pico, pos: { x: 12, y: 0, z: 0 } } as unknown as Vehicle }); for (let k = 0; k < 6; k++) r.step(); } expect(r.count('boost_start')).toBeLessThanOrEqual(6); });
  test('a new bang pushes the tail of the last one out of its way', () => { const { v, c } = desk(); v.play('explosion_big', { x: 0, y: 0, z: -9 }, 1, 1); c.tick(0.5); v.roof.reset(); v.update(); const s = (v as any).strips.find((x: any) => x.name === 'explosion_big'), before = s.gain.gain.value; v.play('crash_big', { x: 30, y: 0, z: -9 }, 1.4, 1); v.roof.reset(); v.update(); expect(s.gain.gain.value).toBeLessThan(before * 0.75); });
});

describe('phone calls, the home screen and the sliders', () => {
  /** A whole pretend machine: every node is the same node. */
  const machine = () => {
    const made: any[] = [], L: Record<string, (() => void)[]> = {}, on = (k: string, f: () => void) => { (L[k] ??= []).push(f); }, fire = (k: string) => { for (const f of L[k] ?? []) f(); }; const doc = { hidden: false, addEventListener: on };
    class Machine { state = 'suspended'; currentTime = 0; sampleRate = 8000; destination = {}; woke = 0; private h: (() => void)[] = []; constructor() { made.push(this); }
      private n() { const p = () => new P(1); return node({ gain: p(), frequency: p(), Q: p(), pan: p(), delayTime: p(), threshold: p(), knee: p(), ratio: p(), attack: p(), release: p(), playbackRate: p(), reduction: 0, start() {}, stop() {} }); }
      createGain() { return this.n(); } createBiquadFilter() { return this.n(); } createDynamicsCompressor() { return this.n(); } createWaveShaper() { return this.n(); } createAnalyser() { return this.n(); } createConvolver() { return this.n(); } createDelay() { return this.n(); } createStereoPanner() { return this.n(); } createBufferSource() { return this.n(); }
      createBuffer(_c: number, n: number) { const d = new Float32Array(n); return { getChannelData: () => d }; } decodeAudioData() { return new Promise(() => {}); } addEventListener(_k: string, f: () => void) { this.h.push(f); }
      set(s: string) { if (this.state === s) return; this.state = s; for (const f of this.h) f(); } resume() { this.woke++; this.set('running'); return Promise.resolve(); } suspend() { this.set('suspended'); return Promise.resolve(); } }
    vi.stubGlobal('AudioContext', Machine); vi.stubGlobal('window', { addEventListener: on }); vi.stubGlobal('document', doc); vi.stubGlobal('fetch', () => new Promise(() => {}));
    const v = { music: 0.7, sfx: 0.9 }, g = { events: new Events(), time: { now: 0, real: 0, scale: 1, frame: 0 }, settings: { v }, playing: false, paused: false } as unknown as Game, a = createAudio(g), c = made[0]; return { a, c, v, doc, fire, frame: () => { c.currentTime += 0.016; a.update!(0.016, 0.016, 0); } };
  };
  afterEach(() => vi.unstubAllGlobals());
  test('silent until the first tap, asleep in the background, back by itself', () => { const m = machine(); m.frame(); expect(m.c.state).toBe('suspended'); m.fire('pointerup'); expect(m.c.state).toBe('running'); m.doc.hidden = true; m.fire('visibilitychange'); expect(m.c.state).toBe('suspended'); m.fire('pointerup'); expect(m.c.state).toBe('suspended'); m.doc.hidden = false; m.fire('visibilitychange'); expect(m.c.state).toBe('running'); });
  test('after a call the sound returns without a tap', () => { const m = machine(); m.fire('touchend'); m.c.set('interrupted'); expect(m.c.state).toBe('running'); });
  test('a call that ends with a clock standing still is noticed', () => { const m = machine(); m.fire('touchend'); m.frame(); const n = m.c.woke, t = m.c.currentTime; for (let i = 0; i < 70; i++) { m.c.currentTime = t; m.a.update!(0.016, 0.016, 0); } return Promise.resolve().then(() => { expect(m.c.woke).toBeGreaterThan(n); }); });
  test('both sliders at zero stop the machine, one of them starts it again', () => { const m = machine(); m.fire('touchend'); m.v.music = m.v.sfx = 0; m.frame(); expect(m.c.state).toBe('suspended'); m.fire('pointerup'); expect(m.c.state).toBe('suspended'); m.v.music = 0.5; m.frame(); expect(m.c.state).toBe('running'); });
});

describe('two minutes instead of half a one', () => {
  const at = (bar: number, e: number) => arrange(bar, e, { drums: 1, bass: 1, chords: 1, lead: 1 });
  test('on a calm drive no two neighbouring phrases are played by the same band', () => { for (let p = 0; p < 7; p++) { const a = at(p * 8 + 2, 0.3), b = at(p * 8 + 10, 0.3); expect(Math.max(...(['drums', 'bass', 'chords', 'lead'] as const).map((k) => Math.abs(a[k] - b[k])))).toBeGreaterThan(0.08); } });
  test('when it gets exciting nobody takes the drums away', () => { for (let b = 0; b < 64; b += 0.5) { const m = at(b, 0.9); expect(m.drums).toBe(1); expect(m.chords).toBeGreaterThan(0.7); if (b % 8 < 7) expect(m.bass).toBe(1); } });
  test('GO starts the music at bar one', async () => {
    const c = new Fake(), bank = { load: async () => ({ buf: {}, shift: 0 }), get: () => ({}), cut: (s: [string, number, number]) => ({ buf: { file: s[0] }, at: s[1], len: s[2], rpm: 0 }) } as unknown as Bank, m = new Music(c as unknown as BaseAudioContext, bank, node() as any); m.set('race'); await new Promise((r) => setTimeout(r, 5));
    for (let i = 0; i < 200; i++) { c.tick(1 / 60); m.update(1 / 60, 1, 1, 0); } m.snap(0.66); const s = c.live.slice(-4); for (const x of s) expect(x.at).toBeCloseTo(MUSIC.race.stems.drums[1], 3); expect(m.level).toBe(0.66); for (let i = 0; i < 30; i++) { c.tick(1 / 60); m.update(1 / 60, 1, 1, 0); } expect(c.live.length).toBe(4); expect(m.playing).toBe('race');
  });
});
