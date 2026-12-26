/** What v0.4 put on the tape: how a blast looked, houses that fell, the bowling ball. And the camera that goes and looks at the house. */
import { describe, expect, test } from 'vitest';
import { build, yard, type Yard } from './houses-kit';
import { drive, lab, play, step } from '../tools/telemetry/harness';
import { Events } from '../src/core/events';
import type { EventMap } from '../src/core/types';
import { BALLS, HZ, Tape } from '../src/replay/tape';
import { cut, frameOf, pace, shotAt, type Story } from '../src/replay/director';
import { Replay } from '../src/replay/replay';
import { Sight } from '../src/replay/sight';

/** A replay of what is on this yard's tape, without a screen: it hears into `said`. */
const cinema = (L: Yard, tape: Tape): { r: any; said: [string, any][]; sounds: string[] } => {
  const g = L.g as any, said: [string, any][] = [], sounds: string[] = [], echo = new Events(); for (const k of ['explosion', 'houseDown', 'smash', 'wreck'] as (keyof EventMap)[]) echo.on(k, (e) => { said.push([k, { ...(e as object) }]); });
  const G = Object.create(g); Object.assign(G, { fx: { echo, burst() {} }, audio: { play: (s: string) => { sounds.push(s); } }, gfx: { camera: { aspect: 2.16 }, lampsOn() {}, lampsOff() {}, scene: null }, setpieces: { list: [] } }); const r = new Replay(G) as any; r.tape = tape; r.sight = new Sight(G, tape, () => {}, () => false); return { r, said, sounds };
};

describe('blasts', () => {
  test('size, look, kind and number in the chain are written down and heard again just so; what was never said stays unsaid', async () => {
    const L = await yard(), g = L.g as any; g.view = {}; const tape = new Tape(L.g), c = cinema(L, tape), all: EventMap['explosion'][] = [{ pos: { x: 3, y: 0, z: -20 }, radius: 6.5, power: 8.5, instigator: 1, size: 'M', look: 'firework', kind: 'rocket', chain: 4 }, { pos: { x: 9, y: 0, z: -20 }, radius: 9, power: 10, instigator: 0 }, { pos: { x: 9, y: 4, z: -30 }, radius: 4, power: 3, instigator: 1, size: 'S', look: 'arc', kind: 'prop', chain: 1 }];
    L.run(.2, () => tape.step()); for (const e of all) { L.ev.emit('explosion', e); L.run(.1, () => tape.step()); } c.r.load(); c.r.hero = L.car; c.r.heard = 0; c.r.hear(c.r.end, true);
    const heard = c.said.filter(([k]) => k === 'explosion').map(([, e]) => e); expect(heard).toHaveLength(3); heard.forEach((e, i) => { for (const k of ['size', 'look', 'kind', 'chain'] as const) expect(e[k], `${i} ${k}`).toBe(all[i][k]); expect(e.radius).toBe(all[i].radius); expect(e.pos).toEqual(all[i].pos); }); expect(c.sounds).toEqual(['firework', 'explosion', 'arc']);
  });
  test('a shower of sparks never pushes a wreck or a blast off the tape, and the order stays', async () => {
    const L = await yard(), g = L.g as any; g.view = {}; const tape = new Tape(L.g), boom = (x: number) => L.ev.emit('explosion', { pos: { x, y: 0, z: -9 }, radius: 7, power: 9, instigator: 1, kind: 'car' }); L.run(.2, () => tape.step()); boom(1); for (let i = 0; i < 3000; i++) { tape.burst('sparks', { x: 0, y: 0, z: -5 }); if (i === 2990) boom(2); } boom(3);
    const all = tape.heard, B = all.filter((n) => n.kind === 'explosion'); expect(B.map((n) => n.p.x)).toEqual([1, 2, 3]); expect(all.length).toBe(1103); expect(all[0]).toBe(B[0]); expect(all.indexOf(B[1])).toBe(all.length - 2 - 9); tape.clear(); expect(tape.heard).toEqual([]); L.run(.1, () => tape.step()); boom(4); expect(tape.heard).toHaveLength(1);
  });
});

describe('a falling house', () => {
  const fallen = async (kind: 'diner' | 'noodle' = 'diner') => {
    const L = await yard(), g = L.g as any, H = build(L, kind); g.view = {}; g.gfx = { ...(g.gfx ?? {}), camera: { aspect: 2.16 } }; const tape = new Tape(L.g); tape.clear(); L.vs.place(L.car, { x: 1.7, y: 0, z: -110 }, Math.PI, 40, true); let at = 0; L.ev.on('houseDown', () => { at = tape.n; }); L.run(5.6, () => { drive(L.car, { throttle: 1 }); tape.step(); if (L.car.pos.z > 60 || L.car.wrecked) drive(L.car, { brake: 1, throttle: 0 }); }); expect(H.info.stage).toBe(3); return { L, H, tape, at, c: cinema(L, tape) };
  };
  test('is heard again once, with its name, and the rumble comes when it lands', async () => {
    const { c, at, H } = await fallen(); c.r.load(); c.r.hero = null; const n = c.r.notes.find((q: any) => q.kind === 'houseDown'); expect(n.f).toBe(at); c.r.stranger = () => ({}); c.r.heard = 0; c.r.hear(at + 10, true); expect(c.said.filter(([k]) => k === 'houseDown')).toEqual([['houseDown', { id: H.info.id, kind: 'diner', name: H.info.name, size: 'L', pos: H.info.pos, power: 1.35, by: 1 }]]); expect(c.sounds).toContain('groan'); expect(c.sounds).not.toContain('collapse'); c.r.hear(at + 20, true); expect(c.sounds).toContain('collapse');
  });
  test('gets a shot of its own: the whole house in the picture, its own walls hide nothing, a little slower than life', async () => {
    const { c, at, H } = await fallen(); c.r.load(); const S = c.r.story as Story, G = S.giant!; expect(G).toMatchObject({ id: 'house:' + H.info.id, house: true, from: at }); const L = c.r.shots, q = shotAt(L, at + 20)!; expect(q.kind).toBe('giant'); expect(q.to - q.from).toBeGreaterThan(HZ * 1.3);
    const o = frameOf(S, q, at + 20, 0, { p: { x: 0, y: 0, z: 0 }, at: { x: 0, y: 0, z: 0 }, fov: 0 }), d = Math.hypot(o.p.x - H.info.pos.x, o.p.z - H.info.pos.z); expect(d).toBeGreaterThan(H.info.hx + 3); expect(d).toBeLessThan(34); for (const f of [at + 3, at + 20, at + 40]) expect(S.sees!(q, f, G.p, true), `note ${f - at}`).toBe(true);
    expect(pace(S, at + 15)).toBeLessThan(.6); expect(pace(S, at - 12)).toBe(1); expect(c.r.marks.length).toBeGreaterThan(0);
  });
  test('two of them get a shot each, and the marks on the time bar say where', () => { const F = (id: string, from: number, x: number) => ({ id, from, to: from + 45, p: { x, y: 2, z: 0 }, r: 8, house: true }), S = { start: 0, end: 500, hz: 30, hit: null, blast: null, giant: F('house:1', 120, 20), falls: [F('house:2', 300, 80)], pile: { x: 0, y: 0, z: 0 }, spread: 6, car: (f: number, o: any) => Object.assign(o, { x: f / 4, y: 0, z: 9 }), way: () => 1.57, open: () => 1 } as Story, L = cut(S), a = shotAt(L, 140)!, b = shotAt(L, 320)!; expect([a.kind, b.kind]).toEqual(['giant', 'giant']); expect(a.on!.id).toBe('house:1'); expect(b.on!.id).toBe('house:2'); expect(b.at.x).toBe(80); expect(pace(S, 320)).toBeLessThan(.6); expect(pace(S, 220)).toBe(1); for (let i = 1; i < L.length; i++) expect(L[i].from).toBe(L[i - 1].to); });
  test('something dearer goes first', () => { const base = { start: 0, end: 400, hz: 30, hit: null, blast: null, pile: { x: 0, y: 0, z: 0 }, spread: 6, car: (_f: number, o: any) => Object.assign(o, { x: 0, y: 0, z: 0 }), way: () => 0, open: () => 1 } satisfies Partial<Story>, S = { ...base, giant: { id: 'house:3', from: 200, to: 245, p: { x: 20, y: 2, z: 0 }, r: 8, house: true } } as Story; const near = cut(S).find((q) => q.kind === 'giant')!, far = cut({ ...S, giant: { ...S.giant!, id: 'crane', house: undefined } }).find((q) => q.kind === 'giant')!; expect(near.dist).toBeLessThan(20); expect(far.dist).toBeGreaterThanOrEqual(26); });
});

describe('what the film is about', () => {
  const told = async (bangs: number, radius = 9, bump = 11): Promise<{ S: Story; best: number; first: number; shots: any[] }> => {
    const L = await yard(), g = L.g as any; g.view = {}; const tape = new Tape(L.g), c = cinema(L, tape); g.gfx = { ...(g.gfx ?? {}), camera: { aspect: 2.16 } }; const run = (s: number): void => L.run(s, () => { drive(L.car, { throttle: .4 }); tape.step(); }); L.vs.place(L.car, { x: 0, y: 0, z: 0 }, 0, 9, true); tape.clear(); run(2.5); const first = tape.n;
    for (let i = 0; i < bangs; i++) { L.ev.emit('explosion', { pos: { x: 12 + i * 4, y: .5, z: -45 }, radius, power: 8.9, instigator: 1, kind: radius > 15 ? 'tanker' : 'prop', chain: i + 1 }); run(.34); } run(2.4); L.ev.emit('impact', { a: L.car, b: null, point: { ...L.car.pos }, normal: { x: 0, y: 0, z: 1 }, speed: bump, force: 1, instigator: 1 }); run(1.6); c.r.load(); return { S: c.r.story, best: c.r.best, first, shots: c.r.shots };
  };
  test('a slow bump of the own car is the story only when there is nothing better: a tanker or a chain of bangs ranks far above it', async () => {
    const quiet = await told(0); expect(quiet.S.hit).not.toBeNull(); const chain = await told(6); expect(chain.S.hit).toBeNull(); expect(chain.S.blast!.f).toBe(chain.first); expect(chain.S.blast!.last! - chain.first).toBeGreaterThan(HZ * 1.5); expect(chain.best).toBeLessThan(chain.first); expect(chain.best).toBeGreaterThan(chain.first - HZ * 2.2); const q = shotAt(chain.shots, chain.S.blast!.last!)!; expect(q.kind, 'the whole chain is one shot').toBe('blast'); for (let f = chain.S.blast!.last! + 40; f < chain.S.end; f += 5) expect(pace(chain.S, f)).toBe(1);
    const tank = await told(1, 16); expect(tank.S.hit).toBeNull(); const b = tank.shots.find((x) => x.kind === 'blast'); expect(b.dist, 'not inside the ball').toBeGreaterThan(30); expect((await told(6, 9, 38)).S.hit, 'a real crash still is one').not.toBeNull();
  });
});

describe('the bowling ball', () => {
  test('cracked is a size below nothing: the halves are shown again where they were, and go when the film is over', async () => {
    const { GutterBall, BALL_TAPE } = await import('../src/weapons/ball'), THREE = await import('three'), scene = new THREE.Scene(), G = { gfx: { scene, material: () => new THREE.MeshBasicMaterial(), castShadow() {}, reflect() {} }, physics: { onContact() {} }, events: { on() {} }, world: { groundY: () => 0 }, vehicles: { list: [] } } as any, B = new GutterBall(G) as any, o = new Float32Array(BALL_TAPE * 4); o.set([4, .9, -20, -.4, 0, 0, 0, 1], 0); o.set([4, .9, -20, -.4333, 0, 0, 0, 1], BALL_TAPE * 2); B.show(o, 0, BALL_TAPE * 2, .5);
    const H = B.halves.filter((m: any) => m.visible); expect(H.length).toBe(2); expect(H[0].position.x).toBeLessThan(3.6); expect(H[1].position.x).toBeGreaterThan(4.4); for (const m of H) { expect(m.position.z, 'back from the wall').toBeGreaterThan(-19.6); expect(m.position.y).toBeGreaterThan(.8); expect(m.geometry.index.count / 3).toBeLessThan(900); } o[3] = -2.6; o[BALL_TAPE * 2 + 3] = -2.6333; B.show(o, 0, BALL_TAPE * 2, 0); for (const [i, m] of H.entries()) { const up = new THREE.Vector3(i ? -1 : 1, 0, 0).applyQuaternion(m.quaternion); expect(up.y, 'they lie like bowls, the broken side up').toBeGreaterThan(.95); } B.show(null); expect(B.halves.some((m: any) => m.visible)).toBe(false);
  });
  test('its place is written down 30 times a second and shown again; closing the film gives the balls back', async () => {
    const L = await lab({ car: 'rivet' }), g = L.g as any; play(L, 'race'); let z = 0; const shown: any[] = []; Object.assign(g, { view: {}, fx: {}, props: null, setpieces: null, gfx: { renderer: null, camera: { aspect: 2.16 }, quality: 'high', lampsOn() {}, lampsOff() {} }, weapons: { ball: { note: (o: Float32Array, at: number) => { o[at] = 2; o[at + 1] = .9; o[at + 2] = z; o[at + 3] = .9; o[at + 11] = 0; }, show: (...a: unknown[]) => shown.push(a) } } });
    const r = new Replay(g) as any; drive(L.car, { throttle: 1 }); step(L, 300, () => { z -= 1; r.step(); }); g.props = { gone: [], glass: null }; r.load(); r.at = r.start + 40.5; r.show(); const [o, a, b, t] = shown.at(-1); expect(b - a).toBe(BALLS); expect(t).toBeCloseTo(.5); expect(o[b + 2] - o[a + 2]).toBeCloseTo(-2, 1); expect(o[a]).toBeCloseTo(2, 1); expect(o[a + 3]).toBeCloseTo(.9, 3); expect(o[a + 11], 'no second ball').toBe(0); expect(r.tape.balls.byteLength).toBeLessThan(18_000); expect(r.tape.bytes / 1e6).toBeLessThan(4);
  });
});
