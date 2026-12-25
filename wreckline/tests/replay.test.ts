/** The tape of the replay (src/replay): small, cheap, changes nothing, and gives back what really happened. */
import { describe, expect, test } from 'vitest';
import { box, drive, lab, play, step, type Lab } from '../tools/telemetry/harness';
import type { Car } from '../src/vehicle/sim';
import { HZ, Tape } from '../src/replay/tape';
import { cut, pace, shotAt, frameOf, type Story } from '../src/replay/director';
import { Replay } from '../src/replay/replay';
import { Metal, shapeOf } from '../src/vehicle/metal';

/** A drive that ends in two sedans and a wall. */
async function crash(tape = true): Promise<{ L: Lab; r: Replay | null; real: { t: number; x: number; y: number; z: number; q: number[]; dents: number; parts: string }[] }> {
  const L = await lab({ car: 'rivet' }), g = L.g as any; play(L, 'race'); box(L, 0, 2, -190, 30, 2, 1); L.vs.place(L.car, { x: 0, y: 0, z: 0 }, 0, 30, true); L.vs.spawn('sedan', 'traffic', { x: .6, y: 0, z: -70 }, .5); L.vs.spawn('van', 'traffic', { x: -1, y: 0, z: -84 }, -.6);
  Object.assign(g, { view: {}, fx: {}, props: null, setpieces: null, gfx: { renderer: null, quality: 'high', lampsRestore() {}, lampsOff() {} } }); const r = tape ? new Replay(g) : null, real: Awaited<ReturnType<typeof crash>>['real'] = [];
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
});

describe('the bent body', () => {
  test('keep() brings back every corner', () => {
    const n = 40, rest = new Float32Array(n * n * 3), N = new Int8Array(n * n * 4), mat = new Uint8Array(n * n * 4), ix: number[] = []; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const o = i * n + j; rest.set([j / n * 1.8 - .9, .4 + i / n * .8, 2], o * 3); N[o * 4 + 2] = 127; if (i && j) ix.push(o, o - 1, o - n, o - 1, o - n - 1, o - n); }
    const M = new Metal(shapeOf({}, { rest, restN: N, stride: 4, mat, index: ix })); expect(M.keep()).toBeNull(); const hit = (x: number): void => { M.dent({ x, y: .8, z: 2, dx: 0, dy: 0, dz: -1, r: .6, depth: .3 }); M.settle(); }; hit(.2); const pos = M.pos.slice(), nrm = M.nrm.slice(), back = M.keep()!; expect(back).toBeTruthy(); M.restore(); hit(-.5); expect(Buffer.compare(Buffer.from(M.pos.buffer), Buffer.from(pos.buffer))).not.toBe(0); back(); expect(M.pos).toEqual(pos); expect(M.nrm).toEqual(nrm);
  });
});

describe('the director', () => {
  const story = (o: Partial<Story> = {}): Story => ({ start: 100, end: 600, hz: 30, hit: { f: 260, p: { x: 0, y: 0, z: -80 }, k: 30 }, blast: { f: 400, p: { x: 5, y: 1, z: -120 }, k: 300 }, giant: { from: 430, to: 500, p: { x: 20, y: 0, z: -130 } }, pile: { x: 2, y: 0, z: -118 }, spread: 9, car: (f, q) => { q.x = 0; q.y = 0; q.z = -Math.min(f - 100, 240) * .5; return q; }, way: () => Math.PI, open: () => 1, ...o });
  test('every moment has one shot, no shot is a flash', () => { for (const S of [story(), story({ hit: null }), story({ blast: null, giant: null }), story({ hit: null, blast: null, giant: null }), story({ hit: { f: 103, p: { x: 0, y: 0, z: 0 }, k: 9 } }), story({ hit: { f: 594, p: { x: 0, y: 0, z: 0 }, k: 40 }, blast: null, giant: null, more: [{ f: 200, p: { x: 0, y: 0, z: -40 }, k: 20 }] }), story({ blast: { f: 590, p: { x: 0, y: 0, z: 0 }, k: 9 } })]) { const L = cut(S); expect(L[0].from).toBe(S.start); expect(L[L.length - 1].to).toBeGreaterThanOrEqual(S.end); for (let i = 1; i < L.length; i++) expect(L[i].from).toBe(L[i - 1].to); for (const q of L.slice(0, -1)) expect(q.to - q.from).toBeGreaterThan(12); expect(L[L.length - 1].kind, 'round what is left').toBe('orbit'); } });
  test('the first hit from the side, the blast from above, both slow; then round the pile-up', () => { const S = story(), L = cut(S); expect(shotAt(L, 262)!.kind).toBe('hit'); expect(shotAt(L, 402)!.kind).toBe('blast'); expect(shotAt(L, 495)!.kind).toBe('giant'); expect(shotAt(L, 599)!.kind).toBe('orbit'); expect(shotAt(L, 200)!.kind).toBe('run'); expect(pace(S, 262)).toBeLessThan(.3); expect(pace(S, 405)).toBeLessThan(.3); expect(pace(S, 180)).toBe(1); });
  test('the same moment always gives the same picture', () => { const S = story(), L = cut(S), P = () => ({ p: { x: 0, y: 0, z: 0 }, at: { x: 0, y: 0, z: 0 }, fov: 0 }); for (const f of [120, 250, 300, 420, 590]) { const q = shotAt(L, f)!, a = frameOf(S, q, f, 0, P()); frameOf(S, shotAt(L, 599)!, 599, 0, P()); expect(frameOf(S, q, f, 0, P())).toEqual(a); expect(Math.hypot(a.p.x - a.at.x, a.p.y - a.at.y, a.p.z - a.at.z)).toBeGreaterThan(2); } });
});

