/** The tape of the replay (src/replay): small, cheap, changes nothing, and gives back what really happened. */
import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { box, drive, lab, play, step, type Lab } from '../tools/telemetry/harness';
import type { Car } from '../src/vehicle/sim';
import { HZ, Tape } from '../src/replay/tape';
import { cut, pace, shotAt, frameOf, type Story } from '../src/replay/director';
import { Replay } from '../src/replay/replay';
import { WreckGame } from '../src/game';
import { Metal, shapeOf } from '../src/vehicle/metal';

/** A drive that ends in two sedans and a wall. */
async function crash(tape = true): Promise<{ L: Lab; r: Replay | null; real: { t: number; x: number; y: number; z: number; q: number[]; dents: number; parts: string }[] }> {
  const L = await lab({ car: 'rivet' }), g = L.g as any; play(L, 'race'); box(L, 0, 2, -190, 30, 2, 1); L.vs.place(L.car, { x: 0, y: 0, z: 0 }, 0, 30, true); L.vs.spawn('sedan', 'traffic', { x: .6, y: 0, z: -70 }, .5); L.vs.spawn('van', 'traffic', { x: -1, y: 0, z: -84 }, -.6);
  Object.assign(g, { view: {}, fx: {}, props: null, setpieces: null, gfx: { renderer: null, camera: { aspect: 2.16 }, quality: 'high', lampsOn() {}, lampsOff() {} } }); const r = tape ? new Replay(g) : null, real: Awaited<ReturnType<typeof crash>>['real'] = [];
  drive(L.car, { throttle: 1 }); step(L, 420, () => { const n = r?.tape.n ?? 0; r?.step(); if (r && r.tape.n > n) { const c = L.car; real.push({ t: L.g.time.now, x: c.pos.x, y: c.pos.y, z: c.pos.z, q: [c.rot.x, c.rot.y, c.rot.z, c.rot.w], dents: c.rig.dentCount, parts: [...c.parts].join() }); } });
  return { L, r, real };
}
const film = (r: Replay): any => { const q = r as any; q.g.props = { gone: [], glass: null }; q.load(); q.at = q.start; return q; };

describe('the tape', () => {
  test('is small and quick', async () => { const { r } = await crash(), t = r!.tape; expect(t.bytes / 1e6).toBeLessThan(4); expect(t.seconds).toBeGreaterThan(6); expect(t.ms / 2, 'ms per physics step').toBeLessThan(.3); });
  test('does not change what happens', async () => { const a = await crash(true), b = await crash(false), A = a.L.p.world.takeSnapshot(), B = b.L.p.world.takeSnapshot(); expect(A.length).toBe(B.length); expect(Buffer.compare(Buffer.from(A), Buffer.from(B))).toBe(0); expect((a.L.g.rng as any).s).toBe((b.L.g.rng as any).s); });
  test('a ghost stands where the car stood, with its dents and its parts', async () => {
    const { r, real, L } = await crash(), q = film(r!); expect(L.car.rig.dentCount).toBeGreaterThan(3); let parts = 0; q.at = q.start + 20; q.show(); expect(q.cast, 'with the two in its way').toHaveLength(3);
    for (let k = 0; k < real.length; k++) { q.at = r!.tape.first + k; q.show(); const v = q.hero as Car, w = real[k]; expect(Math.hypot(v.pos.x - w.x, v.pos.y - w.y, v.pos.z - w.z)).toBeLessThan(.002); expect(Math.abs(v.rot.x * w.q[0] + v.rot.y * w.q[1] + v.rot.z * w.q[2] + v.rot.w * w.q[3])).toBeGreaterThan(.99999); expect(v.rig.dentCount).toBe(w.dents); expect([...v.parts].join()).toBe(w.parts); if (/[12]/.test(w.parts)) parts++; }
    expect(parts, 'something came loose').toBeGreaterThan(10); expect(q.hero).not.toBe(L.car);
  });
  test('backwards it is the same, and between two notes nothing jumps', async () => {
    const { r } = await crash(), q = film(r!), v = (): number => q.hero.pos.z, at: number[] = []; for (let f = q.start; f <= q.end; f += .25) { q.at = f; q.show(); at.push(v()); } let i = at.length; for (let f = q.start + (at.length - 1) * .25; f >= q.start; f -= .25) { q.at = f; q.show(); expect(v()).toBeCloseTo(at[--i], 5); } for (let k = 1; k < at.length; k++) expect(Math.abs(at[k] - at[k - 1])).toBeLessThan(75 / HZ / 4 + .05);
  });
  test('the ring forgets the oldest, never the newest', async () => { const { L, r } = await crash(), t = r!.tape; drive(L.car, {}); step(L, 60 * 14, () => r!.step()); expect(t.seconds).toBeLessThan(18.01); expect(t.seconds).toBeGreaterThan(17.5); const q = film(r!); q.at = q.end; q.show(); expect(q.hero.pos.z).toBeCloseTo(L.car.pos.z, 1); expect(q.hero.rig.dentCount, 'bent before the tape begins, but bent').toBe(Math.min(L.car.rig.dentCount, 3000)); });
  test('a new run starts with an empty tape', async () => { const { r } = await crash(); expect(r!.ready).toBe(true); r!.tape.clear(); expect(r!.ready).toBe(false); expect(r!.open('replay')).toBe(false); expect(r!.on).toBe(false); });
  test('six hundred cars pass by, the player keeps their place', async () => {
    const L = await lab({ car: 'rivet' }), g = L.g as any; play(L, 'race'); Object.assign(g, { props: null, setpieces: null }); const t = new Tape(g), P = L.car as any, V = (id: number): any => Object.assign(Object.create(P), { _tape: undefined, id, kind: 'traffic', pos: { x: id % 7 * 4, y: 0, z: 20 } }); let id = 1000; const list = [P, ...Array.from({ length: 12 }, () => V(id++))]; Object.defineProperty(L.vs, 'list', { value: list });
    for (let k = 0; k < 600; k++) { list.splice(1, 1); list.push(V(id++)); t.step(); t.step(); const row = [...t.who.slice(((t.n - 1) % 540) * 40, ((t.n - 1) % 540) * 40 + 40)].filter((w) => w !== 0xffff); expect(new Set(row).size, 'everybody has a place of their own').toBe(row.length); expect(row.filter((w) => t.actors[w]!.kind === 'player')).toHaveLength(1); }
    const ghosts = new Set<unknown>(); for (let f = t.start; f < t.n; f++) for (let s = 0; s < 40; s++) { const w = t.who[(f % 540) * 40 + s]; if (w !== 0xffff && t.actors[w]!.kind === 'player') ghosts.add(t.actors[w]); } expect(ghosts.size).toBe(1);
  });
});

describe('the city in a replay', () => {
  /** Ten things in a street, 3 to 6 broken on the tape, 1 before it. */
  const town = () => {
    const state = new Uint8Array(10), solid = new Array(10).fill(true), lamp = new Array(10).fill(true), calls = { n: 0 }, gone: number[] = [], smash = (i: number): void => { state[i] = 1; solid[i] = false; lamp[i] = false; gone.push(i); }, restore = (): void => { for (const i of gone) { state[i] = 0; solid[i] = lamp[i] = true; } gone.length = 0; }; for (const i of [1, 3, 4, 5, 6]) smash(i);
    const g = { props: { gone, seem: (i: number, s: boolean) => { state[i] = s ? 0 : 1; }, glass: null }, gfx: { lampsOn(i: number) { calls.n++; lamp[i] = true; }, lampsOff(i: number) { calls.n++; lamp[i] = false; } } }, r = Object.assign(Object.create(Replay.prototype), { g, gone: [3, 4, 5, 6].map((i, k) => ({ i, f: 10 + k * 10 })), goneN: -1, glassN: -1, tape: { glassF: [], glassWas: 0 } });
    return { r, state, solid, lamp, restore, calls };
  };
  const stands = (t: ReturnType<typeof town>): string => [...t.state].map((s) => (s ? '.' : 'I')).join('');
  test('stands before its time and is broken after it, with its lamps, forwards and backwards', () => { const t = town(); for (const [f, want] of [[5, 'I.IIIIIIII'], [25, 'I.I..IIIII'], [45, 'I.I....III'], [32, 'I.I...IIII'], [0, 'I.IIIIIIII'], [99, 'I.I....III'], [20, 'I.I..IIIII']] as const) { t.r.city(f); expect(stands(t), `at ${f}`).toBe(want); expect([...t.lamp].map((l) => (l ? 'I' : '.')).join('')).toBe(want); } });
  test('a step back over one thing touches one thing', () => { const t = town(); t.r.city(45); t.calls.n = 0; t.r.city(35); expect(t.calls.n).toBe(1); });
  test('closing gives back what is really there, also when somebody has put the city in order meanwhile', () => { for (const tidy of [false, true]) { const t = town(); t.r.city(5); if (tidy) t.restore(); t.r.city(Infinity); expect(stands(t)).toBe(tidy ? 'IIIIIIIIII' : 'I.I....III'); expect([...t.state].map((s) => !s), 'what is seen is what is solid').toEqual(t.solid); expect(t.lamp).toEqual(t.solid); } });
});

describe('what covers the game', () => {
  const G = WreckGame.prototype as any; test('a call during a replay stops the tape and leaves the screen alone', () => { const said: string[] = [], g: any = { playing: true, paused: false, replay: { on: true, play: (on: boolean) => said.push('play ' + on) }, ui: { show: (s: string) => said.push(s) }, input: { flush() {} } }; G.setPaused.call(g, true); expect(said).toEqual(['play false']); expect(g.paused).toBe(false); g.replay.on = false; G.setPaused.call(g, true); expect(said).toEqual(['play false', 'pause']); expect(g.paused).toBe(true); });
  test('where the city is put in order for the garage or the menu, the tape is emptied', () => { for (const f of ['stage', 'toMenu', 'startRun']) { const code = String(G[f]); expect(code, f).toMatch(/props\.restore\(\)/); expect(code, f).toMatch(/tape\.clear\(\)/); } });
  test('the app may add a picture to Photos', () => { const p = readFileSync(new URL('../ios/App/App/Info.plist', import.meta.url), 'utf8'); expect(p).toMatch(/<key>NSPhotoLibraryAddUsageDescription<\/key>\s*<string>.{20,}<\/string>/); });
});

describe('the bent body', () => {
  test('keep() brings back every corner', () => {
    const n = 40, rest = new Float32Array(n * n * 3), N = new Int8Array(n * n * 4), mat = new Uint8Array(n * n * 4), ix: number[] = []; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const o = i * n + j; rest.set([j / n * 1.8 - .9, .4 + i / n * .8, 2], o * 3); N[o * 4 + 2] = 127; if (i && j) ix.push(o, o - 1, o - n, o - 1, o - n - 1, o - n); }
    const M = new Metal(shapeOf({}, { rest, restN: N, stride: 4, mat, index: ix })); expect(M.keep()).toBeNull(); const hit = (x: number): void => { M.dent({ x, y: .8, z: 2, dx: 0, dy: 0, dz: -1, r: .6, depth: .3 }); M.settle(); }; hit(.2); const pos = M.pos.slice(), nrm = M.nrm.slice(), back = M.keep()!; expect(back).toBeTruthy(); M.restore(); hit(-.5); expect(Buffer.compare(Buffer.from(M.pos.buffer), Buffer.from(pos.buffer))).not.toBe(0); back(); expect(M.pos).toEqual(pos); expect(M.nrm).toEqual(nrm);
  });
});

describe('the director', () => {
  const story = (o: Partial<Story> = {}): Story => ({ start: 100, end: 600, hz: 30, hit: { f: 260, p: { x: 0, y: 0, z: -80 }, k: 30 }, blast: { f: 400, p: { x: 5, y: 1, z: -120 }, k: 300 }, giant: { id: 'crane', from: 430, to: 500, p: { x: 20, y: 9, z: -130 }, r: 17 }, pile: { x: 2, y: 0, z: -118 }, spread: 9, car: (f, q) => { q.x = 0; q.y = 0; q.z = -Math.min(f - 100, 240) * .5; return q; }, way: () => Math.PI, open: () => 1, ...o });
  test('every moment has one shot, no shot is a flash', () => { for (const S of [story(), story({ hit: null }), story({ blast: null, giant: null }), story({ hit: null, blast: null, giant: null }), story({ hit: { f: 103, p: { x: 0, y: 0, z: 0 }, k: 9 } }), story({ hit: { f: 594, p: { x: 0, y: 0, z: 0 }, k: 40 }, blast: null, giant: null, more: [{ f: 200, p: { x: 0, y: 0, z: -40 }, k: 20 }] }), story({ blast: { f: 590, p: { x: 0, y: 0, z: 0 }, k: 9 } })]) { const L = cut(S); expect(L[0].from).toBe(S.start); expect(L[L.length - 1].to).toBeGreaterThanOrEqual(S.end); for (let i = 1; i < L.length; i++) expect(L[i].from).toBe(L[i - 1].to); for (const q of L.slice(0, -1)) expect(q.to - q.from).toBeGreaterThan(12); expect(L[L.length - 1].kind, 'round what is left').toBe('orbit'); } });
  test('the first hit from the side, the blast from above, both slow; then round the pile-up', () => { const S = story(), L = cut(S); expect(shotAt(L, 262)!.kind).toBe('hit'); expect(shotAt(L, 402)!.kind).toBe('blast'); expect(shotAt(L, 495)!.kind).toBe('giant'); expect(shotAt(L, 599)!.kind).toBe('orbit'); expect(shotAt(L, 200)!.kind).toBe('run'); expect(pace(S, 262)).toBeLessThan(.3); expect(pace(S, 405)).toBeLessThan(.3); expect(pace(S, 180)).toBe(1); });
  test('the same moment always gives the same picture', () => { const S = story(), L = cut(S), P = () => ({ p: { x: 0, y: 0, z: 0 }, at: { x: 0, y: 0, z: 0 }, fov: 0 }); for (const f of [120, 250, 300, 420, 590]) { const q = shotAt(L, f)!, a = frameOf(S, q, f, 0, P()); frameOf(S, shotAt(L, 599)!, 599, 0, P()); expect(frameOf(S, q, f, 0, P())).toEqual(a); expect(Math.hypot(a.p.x - a.at.x, a.p.y - a.at.y, a.p.z - a.at.z)).toBeGreaterThan(2); } });
  test('cars that are wrecked out of the picture get a camera of their own, the first hit keeps its one', () => {
    const P = [0, 1, 2, 3, 4].map((i) => ({ f: 440 + i * 6, p: { x: 90 + i * 4, y: 0, z: -40 }, k: 1 })), S = story({ giant: null, wrecks: P, sees: (q, _f, p) => { const o = frameOf(S, q, _f, 0, { p: { x: 0, y: 0, z: 0 }, at: { x: 0, y: 0, z: 0 }, fov: 0 }), a = [o.at.x - o.p.x, o.at.z - o.p.z], b = [p.x - o.p.x, p.z - o.p.z]; return (a[0] * b[0] + a[1] * b[1]) / (Math.hypot(...a) * Math.hypot(...b)) > .8 && Math.hypot(...b) < 60; } }), L = cut(S); expect(P.filter((w) => !cut({ ...S, wrecks: undefined }).some(() => S.sees!(shotAt(cut({ ...S, wrecks: undefined }), w.f)!, w.f, w.p)))).toHaveLength(5); for (const w of P) { const q = shotAt(L, w.f)!; expect(['pile', 'blast'] /* the blast before them may be filmed from a side that has them in the picture as well */).toContain(q.kind); expect(S.sees!(q, w.f, w.p)).toBe(true); } expect(L.some((q) => q.kind === 'pile')).toBe(true);
    const G = { ...S, giant: story().giant }, M = cut(G); expect(M.filter((q) => q.kind === 'giant').reduce((n, q) => n + q.to - q.from, 0), 'the crane keeps its two seconds, whatever is wrecked meanwhile').toBeGreaterThan(50);
    expect(shotAt(L, 262)!.kind).toBe('hit'); expect(L[0].from).toBe(S.start); for (let i = 1; i < L.length; i++) expect(L[i].from).toBe(L[i - 1].to); for (const q of L.slice(0, -1)) expect(q.to - q.from).toBeGreaterThan(26); expect(L[L.length - 1].kind).toBe('orbit');
  });
});

