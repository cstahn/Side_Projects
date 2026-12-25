/** The fourteen vehicles: data, talents (each one proven on and off), unlock tasks, goals, the garage book and old saves. Plan: docs/VEHICLES-v0.1.md. */
import { afterEach, describe, expect, test } from 'vitest';
import { Events } from '../src/core/events';
import { createSave, parseSave, SAVE_VERSION } from '../src/core/save';
import type { Game, SaveData } from '../src/core/contracts';
import type { Vehicle } from '../src/core/types';
import { orderById } from '../src/tasks/club';
import { CARS, carHint, checkUnlocks, DIRT_GATES, levelAt, paintNumbers, reward, STOCK } from '../src/tasks/economy';
import { GOAL_PAY, GOALS, PRIZE_PAINT, prizeWon, type Count } from '../src/tasks/goals';
import { Garage } from '../src/tasks/garage';
import { DEFS, GEOM, HERO_IDS } from '../src/vehicle/defs';
import { HOT, Sweep, TALENTS } from '../src/vehicle/talents';
import { wildsData } from '../src/world/districts/wilds-data';
import { box, drive, lab, step, type Lab } from '../tools/telemetry/harness';
import type { Car } from '../src/vehicle/sim';
import { car, DT, fake } from './score-fake';
import { rig as powers } from './powerups-rig';
import { rig as jobs } from './tasks-rig';

/** Runs f with the talent of this vehicle and then without it. */
const kept = new Map(HERO_IDS.map((id) => [id as string, DEFS[id].talent]));
afterEach(() => { for (const [id, t] of kept) DEFS[id].talent = t; });
async function both<T>(id: string, f: () => T | Promise<T>): Promise<[T, T]> { const on = await f(); DEFS[id].talent = undefined; const off = await f(); DEFS[id].talent = kept.get(id); return [on, off]; }

describe('data', () => {
  test('fourteen vehicles, sizes and levels as planned, short plain texts', () => {
    const size: Record<string, number[]> = { oldflame: [0.92, 0.55, 2.05, -1.35, 1.30, 1050, 0.26, 1.44, 0.40], meter: [0.92, 0.60, 2.35, -1.36, 1.36, 1500, 0.28, 1.58, 0.37], towtruck: [1.06, 0.95, 2.95, -1.80, 1.55, 3100, 0.40, 1.76, 0.46], highchair: [1.25, 1.05, 2.45, -1.55, 1.55, 4200, 0.75, 1.90, 0.85], nightbus: [1.25, 1.35, 5.20, -3.55, 2.80, 8500, 0.32, 2.02, 0.48], premium: [1.22, 1.40, 4.60, -3.30, 2.60, 9000, 0.36, 2.02, 0.54] };
    for (const [id, a] of Object.entries(size)) { const d = DEFS[id], g = GEOM[id]; expect([d.half.x, d.half.y, d.half.z, g.zF, g.zR, d.handling.mass, g.clear, d.track, d.wheelRadius], id).toEqual(a); }
    expect(CARS.map((c) => [c.id, c.level])).toEqual([['rivet', 1], ['pico', 2], ['tusk', 6], ['dunerat', 10], ['oldflame', 14], ['meter', 18], ['vesper', 22], ['towtruck', 27], ['ballast', 32], ['highchair', 37], ['lastsupper', 42], ['nightbus', 47], ['switchblade', 53], ['premium', 60]]);
    expect(CARS.map((c) => c.id).sort()).toEqual([...HERO_IDS].sort()); expect(new Set(HERO_IDS.map((id) => DEFS[id].talent!.id)).size).toBe(14); expect(Object.keys(TALENTS).length).toBe(14);
    const texts = [...CARS.flatMap((c) => [DEFS[c.id].blurb!, DEFS[c.id].best!, DEFS[c.id].talent!.name, DEFS[c.id].talent!.text, c.task?.text ?? '']), ...Object.values(GOALS).flat().map((g) => g.text), ...Object.values(PRIZE_PAINT).map((p) => p.name)];
    for (const t of texts) { expect(t.length, t).toBeLessThan(61); expect(t).not.toMatch(/[\u2014\u2013]/); }
  });
  test('three goals each, 42 in all, and a paint nobody can buy', () => {
    expect(Object.keys(GOALS).sort()).toEqual([...HERO_IDS].sort()); expect(Object.values(GOALS).flat().length).toBe(42); expect(new Set(Object.values(GOALS).flat().map((g) => g.text)).size).toBe(42);
    const looks = new Set<string>(); for (const id of HERO_IDS) { for (const g of GOALS[id]) expect(g.need).toBeGreaterThan(0); const p = PRIZE_PAINT[id], s = STOCK[id]; for (const c of [p.a, p.b, p.glow, s.a, s.b, s.glow]) expect(c).toMatch(/^#[0-9a-f]{6}$/); looks.add(p.a + p.b); expect(p.a + p.b).not.toBe(s.a + s.b); } expect(looks.size).toBe(14);
  });
  test('the gates of the dirt tracks and enough big jumps really stand in the world', async () => {
    const ids = wildsData.collectibles.filter((c) => c.kind === 'gate').map((c) => c.id).sort(); expect([...DIRT_GATES].sort()).toEqual(ids);
    const r = await jobs({ traffic: 0 }), J = r.g.world.data.collectibles.filter((c: { kind: string }) => c.kind === 'jump'); expect(J.length).toBeGreaterThanOrEqual(8 + 2); const s = createSave(null), jumps = CARS.find((c) => c.id === 'dunerat')!.task!, none = r.g.world.data.collectibles.filter((c: { kind: string }) => c.kind !== 'jump'); s.d.found = none.map((c: { id: string }) => c.id); expect(jumps.have(s.d)).toBe(0); s.d.found = J.map((c: { id: string }) => c.id); expect(jumps.have(s.d), 'every big jump counts, whatever its district calls it').toBe(J.length);
  }, 60_000);
});

// ------------------------------------------------------------------ talents
/** The biggest loss of speed within three steps: what the hit itself cost. */
const dropOf = (s: number[]): number => s.reduce((m, x, i) => Math.max(m, i > 2 ? s[i - 3] - x : 0), 0);
/** Rams a car that drives ahead; returns what the hit cost and what became of the other one. */
async function ram(id: string, victim = 'sedan', mine = 40, theirs = 10): Promise<{ L: Lab; v: Car; o: Car; loss: number; z: number }> {
  const L = await lab({ car: id }), v = L.car; L.vs.place(v, { x: 0, y: 0, z: 0 }, 0, mine, true); const o = L.vs.spawn(victim, 'traffic', { x: 0.25, y: 0, z: -(v.def.half.z + DEFS[victim].half.z + 9) }, 0, { speed: theirs }) as Car; drive(v, { throttle: 1 }); const s: number[] = [];
  step(L, 100, () => { s.push(v.fwdSpeed); }); return { L, v, o, loss: dropOf(s), z: o.pos.z - v.pos.z };
}
describe('talents, on and off', () => {
  test('SECOND WIND: a chain gets six seconds instead of five', () => {
    for (const [on, sec] of [[true, 6], [false, 5]] as const) { const f = fake('rivet', on); f.step(); f.score.action('task', 'X', 100); expect(f.score.chain.timerMax).toBeCloseTo(sec, 5); f.secs(5.4); expect(f.score.chain.active).toBe(on); }
  });
  test('SIDEWAYS: the same drift fills the bar twice as much', () => {
    const gain = (on: boolean) => { const f = fake('pico', on), v = f.me as any; f.step(); v.boost = 0; Object.assign(v, { drifting: true, driftAngle: 0.5, speed: 30, fwdSpeed: 30 }); v.vel.z = -30; f.secs(1.5); v.drifting = false; f.g.events.emit('driftEnd', { v, time: 1.5, angle: 0.5 }); return v.boost as number; };
    const on = gain(true), off = gain(false); expect(off).toBeGreaterThan(0.1); expect(on / off).toBeCloseTo(2, 1);
  });
  test('BULLDOZER: ramming traffic costs a fraction of the speed', async () => {
    const [on, off] = await both('tusk', () => ram('tusk')); expect(on.loss).toBeLessThan(off.loss * 0.5); expect(on.o.loose || on.o.wrecked).toBe(true); const [a, b] = await both('tusk', () => ram('tusk', 'boxtruck')); expect(a.loss).toBeLessThan(b.loss * 0.75);
  }, 60_000);
  test('MOUNTAIN GOAT: dirt grips like a road, and landings pay double', async () => {
    const grip = async (surface: 'dirt' | 'sand') => { const L = await lab({ car: 'dunerat', floor: false }); box(L, 0, -1, 0, 2000, 1, 2000, surface); L.vs.place(L.car, { x: 0, y: 0, z: 0 }, 0, 30, true); step(L, 20); return { g: L.car.surfGrip, d: L.car.surfDrag }; };
    for (const s of ['dirt', 'sand'] as const) { const [on, off] = await both('dunerat', () => grip(s)); expect(on).toEqual({ g: 1, d: 0 }); expect(off.g).toBeLessThan(0.85); expect(off.d).toBeGreaterThan(0.5); }
    const pay = (on: boolean) => { const f = fake('dunerat', on); f.step(); f.g.events.emit('land', { v: f.me, airTime: 1.6, height: 4, impact: 5, spin: 0, clean: true }); return f.score.chain.pot; }; expect(pay(true)).toBeCloseTo(pay(false) * 2, -1);
    const jump = (on: boolean) => { const f = fake('dunerat', on); f.step(); f.score.action('jump', 'BIG', 1200); return f.score.chain.pot; }; expect(jump(true)).toBe(2400); expect(jump(false)).toBe(1200);
  }, 60_000);
  test('HOT START: harder kick, faster burn, and the free shot leaves the bar alone', async () => {
    const run = async (free: number) => { const L = await lab({ car: 'oldflame' }), v = L.car; L.vs.place(v, { x: 0, y: 0, z: 0 }, 0, 30, true); v.shotMode = true; v.boost = 1; v.freeShot = free; step(L, 80); const s = v.fwdSpeed; drive(v, { throttle: 1, boost: true }); step(L, 2); const kick = v.fwdSpeed - s; step(L, 58); return { kick, left: v.boost }; };
    const [on, off] = await both('oldflame', () => run(0)); expect(on.kick).toBeGreaterThan(off.kick * 1.4); expect((1 - on.left) / (1 - off.left)).toBeCloseTo(HOT.burn, 1); expect((await run(HOT.shot)).left).toBe(1);
    const roam = async () => { const L = await lab({ car: 'oldflame' }), v = L.car; v.boost = 1; drive(v, { throttle: 1, boost: true }); step(L, 60); return 1 - v.boost; }; const [a, b] = await both('oldflame', roam); expect(a / b).toBeCloseTo(HOT.burn, 2);
  }, 60_000);
  test('RIGHT OF WAY: the next job comes in half the time and pays double', async () => {
    const one = async () => { const r = await jobs({ traffic: 0.5, seed: 9, car: 'meter' }), wait = r.tasks.debug.wait; r.secs(2); r.tasks.offer('showtime'); r.tasks.offer(); expect(r.tasks.current).toBeTruthy(); const scrap = r.g.save.d.scrap; r.tasks.debug.finish(true); return { wait, pay: r.ends[0].reward, scrap: r.g.save.d.scrap - scrap }; };
    const [on, off] = await both('meter', one); expect(on.wait / off.wait).toBeCloseTo(0.5, 5); expect(on.pay / off.pay).toBeCloseTo(2, 1); expect(on.scrap / off.scrap).toBeGreaterThan(1.7);
  }, 90_000);
  test('SLIPSTREAM: the free turbo loads in half the time, and drafting pays the bar double', async () => {
    const load = async () => { const L = await lab({ car: 'vesper' }), v = L.car; v.shotMode = true; v.boost = 1; const o = L.vs.spawn('rivet', 'rival', { x: 0, y: 0, z: -14 }, 0, { id: 7, speed: 45 }); L.vs.place(v, { x: 0, y: 0, z: 0 }, 0, 45, true); drive(o, { throttle: 0.6 }); let t = 0; step(L, 400, (i) => { drive(v, { throttle: v.pos.z - o.pos.z > 13 ? 1 : 0.4 }); if (v.slipReady > 0) t = (i + 1) / 60; return t > 0; }); return t; };
    const [on, off] = await both('vesper', load); expect(on).toBeGreaterThan(0.4); expect(on / off).toBeLessThan(0.6);
  }, 60_000);
  test('REPOSSESSED: boost and item change hands', async () => {
    const take = async (item: string | undefined) => { const r = await powers(); r.v.setPlayerCar('towtruck'); const me = r.v.player as Car; r.step(2); const foe = r.car('pico', 'rival', 0, -30); if (item) r.p.give(foe, item); foe.boost = 0.6; me.boost = 0.1; r.v.wreck(foe, 1, 'ram', 2); r.step(2); return { boost: me.boost, item: r.p.held(me)?.id, his: r.p.held(foe)?.id, n: me.did.loot, foe: foe.boost }; };
    const [on, off] = await both('towtruck', () => take('snowplow')); expect(on).toMatchObject({ item: 'snowplow', his: undefined, n: 1, foe: 0 }); expect(on.boost).toBeGreaterThan(off.boost + 0.1); expect(off).toMatchObject({ item: undefined, his: 'snowplow', n: 0 }); expect((await take(undefined)).item).toBeTruthy();
  }, 60_000);
  test('BANK VAULT: a wall at full speed is an inconvenience', async () => {
    const wall = async () => { const L = await lab({ car: 'ballast' }), v = L.car; v.h.armour = 1; box(L, 0, 4, -41, 40, 4, 1); L.vs.place(v, { x: 0, y: 0, z: 0 }, 0, 75, true); drive(v, { throttle: 1 }); step(L, 90); return v.wrecked; };
    const [on, off] = await both('ballast', wall); expect(on).toBe(false); expect(off).toBe(true);
  }, 60_000);
  test('UPSTAIRS: over the car, not into it, and the car stays flat', async () => {
    const [on, off] = await both('highchair', () => ram('highchair')); expect(on.o.wrecked).toBe(true); expect(on.o.rig.flat).toBe(1); expect(on.v.did.flat).toBe(1); expect(on.loss).toBeLessThan(2.5); expect(on.z, 'the car lies behind').toBeGreaterThan(5); expect(on.v.wrecked).toBe(false); expect(on.v.up.y).toBeGreaterThan(0.95);
    expect(off.o.rig.flat).toBe(0); expect(off.loss).toBeGreaterThan(on.loss * 1.5);
    // it climbs: the wheels stand on what is left of the car
    const L = await lab({ car: 'highchair' }), v = L.car, o = L.vs.spawn('sedan', 'traffic', { x: 0, y: 0, z: -12 }, 0) as Car; L.vs.place(v, { x: 0, y: 0, z: 0 }, 0, 9, true); let top = 0; drive(v, { throttle: 0.5 }); step(L, 120, () => { top = Math.max(top, v.pos.y); }); expect(top).toBeGreaterThan(0.25); expect(o.wrecked).toBe(true);
    // a bus is still a bus, and a pooled car is a whole car again
    expect((await ram('highchair', 'bus', 30, 10)).o.rig.flat).toBe(0); L.vs.despawn(o); const again = L.vs.spawn('sedan', 'traffic', { x: 20, y: 0, z: 0 }, 0) as Car; step(L, 5); expect(again.rig.flat).toBe(0); expect(again.collider.collisionGroups() >>> 16).toBe(2);
  }, 60_000);
  test('SPRINKLES: every fifth wreck drops an item on the road ahead, once, for the player only', async () => {
    const five = async (n: number) => { const r = await powers(); r.v.setPlayerCar('lastsupper'); r.p.pickups.enabled = true; const me = r.v.player as Car; r.v.place(me, { x: 0, y: 0, z: 300 }, 0, 20, true); r.step(2); const had = r.p.pickups.pads.length; for (let i = 0; i < n; i++) { const o = r.car('sedan', 'traffic', 60 + i * 9, 0); r.v.wreck(o, 1, 'ram', 1); r.step(); } return { r, me, pads: r.p.pickups.pads.filter((p) => p.once), had }; };
    expect((await five(4)).pads.length).toBe(0); const { r, me, pads } = await five(5); expect(pads.length).toBe(1); expect(me.pos.z - pads[0].pos.z).toBeGreaterThan(8); expect(r.p.pickups.nearest(me.pos, 200)?.once).toBeUndefined();
    r.v.place(me, { x: pads[0].pos.x, y: 0, z: pads[0].pos.z + 6 }, 0, 20, true); r.secs(1); expect(me.did.treat).toBe(1); expect(r.p.held(me)).toBeTruthy(); expect(r.p.pickups.pads.some((p) => p.once)).toBe(false); DEFS.lastsupper.talent = undefined; expect((await five(5)).pads.length).toBe(0);
  }, 90_000);
  test('LONG VEHICLE: two cars in one sweep pay as three', () => {
    const pot = (on: boolean, gap: number) => { const f = fake('nightbus', on); f.step(); const a = f.add(car(101, 'traffic', 'sedan', 0, -3)), b = f.add(car(102, 'traffic', 'sedan', 1, -3)); f.wreck(a); const first = f.score.chain.pot; f.secs(gap); f.wreck(b); return { all: f.score.chain.pot, first, labels: f.labels() }; };
    const on = pot(true, 1), off = pot(false, 1), late = pot(true, 3); expect(on.first).toBe(off.first); expect(on.all / off.all).toBeCloseTo(1.5, 1); expect(on.labels.some((l) => l === 'SWEEP x2')).toBe(true); expect(late.all).toBeLessThan(on.all * 0.8);
    const s = new Sweep(); expect([s.pay(0, 100), s.pay(1, 100), s.pay(2, 100), s.pay(9, 100)]).toEqual([100, 200, 150, 100]);
  });
  test('SCOOP: the car flies over the roof and lands behind, the wedge drives on', async () => {
    const run = async () => { const L = await lab({ car: 'switchblade' }), v = L.car; L.vs.place(v, { x: 0, y: 0, z: 0 }, 0, 42, true); const o = L.vs.spawn('sedan', 'traffic', { x: 0.3, y: 0, z: -14 }, 0, { speed: 9 }) as Car; drive(v, { throttle: 1 }); const s: number[] = []; let top = 0, over = false; step(L, 90, () => { s.push(v.fwdSpeed); top = Math.max(top, o.pos.y); over ||= Math.abs(o.pos.z - v.pos.z) < 1.5 && o.pos.y > 0.9; }); return { loss: dropOf(s), top, over, behind: o.pos.z - v.pos.z, v, o }; };
    const [on, off] = await both('switchblade', run); expect(on.loss).toBeLessThan(0.6); expect(on.loss).toBeLessThan(off.loss * 0.6); expect(on.over).toBe(true); expect(on.behind).toBeGreaterThan(5); expect(on.v.did.nose).toBe(1); expect(on.v.wrecked).toBe(false); expect(on.o.collider.collisionGroups() >>> 16, 'solid again').toBe(2);
  }, 60_000);
  test('DO NOT SMOKE: its own wreck takes the street with it', async () => {
    const run = async () => { const L = await lab({ car: 'premium' }), v = L.car, near = [L.vs.spawn('sedan', 'traffic', { x: 9, y: 0, z: 0 }, 0) as Car, L.vs.spawn('hatch', 'traffic', { x: -8, y: 0, z: 8 }, 0) as Car]; let bang = 0; L.ev.on('explosion', (e) => { if (e.instigator === 1) bang = e.radius; }); L.vs.wreck(v, 0, 'wall', 2); step(L, 20); return { bang, gone: near.filter((o) => o.wrecked).length, by: near[0].instigator }; };
    const [on, off] = await both('premium', run); expect(on.bang).toBeGreaterThan(18); expect(on.gone).toBe(2); expect(off).toMatchObject({ bang: 0, gone: 0 });
  }, 60_000);
});

// ------------------------------------------------------------------ the garage book
interface Mini { g: Game; b: Garage; d: SaveData; ev: Events; me: Car; mode(m: string, event?: object): void; hit(kind?: 'traffic' | 'rival', o?: object): void; end(r: object): void; go(id: string): void }
function mini(id = 'rivet'): Mini {
  const ev = new Events(), save = createSave(null), modes: any = { view: { mode: 'roam', phase: 'play' }, event: { id: 'roam' }, result: null }, time = { now: 0 }, mk = (c: string) => ({ ...car(1, 'player', c), did: { flat: 0, nose: 0, loot: 0, treat: 0 }, slipsUsed: 0 }) as unknown as Car, vehicles: any = { player: mk(id) };
  const g = { events: ev, save, playing: true, modes, time, vehicles, score: { total: 0 }, world: { lanes: [], data: { races: [] } } } as unknown as Game, b = new Garage(g);
  return { g, b, d: save.d, ev, get me() { return vehicles.player; }, mode(m, event) { modes.view.mode = m; modes.view.phase = 'play'; modes.view.crash = m === 'pileup' ? { phase: 'crash' } : null; modes.event = event ?? { id: m }; ev.emit('runStart', { mode: m as any }); }, hit(kind = 'traffic', o = {}) { ev.emit('wreck', { victim: car(kind === 'rival' ? 4 : 120, kind) as Vehicle, by: 1, cause: 'ram', force: 1, pos: { x: 0, y: 0, z: 0 }, ...o }); }, end(r) { modes.result = { mode: modes.view.mode, place: 0, stars: 0, unlocked: [], ...r }; (g as any).playing = false; ev.emit('runEnd', { mode: modes.view.mode }); (g as any).playing = true; }, go(c) { vehicles.player = mk(c); b.step(); } };
}
const finish = (m: Mini, place: number) => m.ev.emit('raceFinish', { v: m.me, place });
describe('unlock tasks', () => {
  const owns = (m: Mini, id: string) => m.d.owned.includes(id);
  test('counted tasks: the last step wins the car at that very moment', () => {
    const m = mini(); for (let i = 0; i < 59; i++) m.hit(); expect(owns(m, 'tusk')).toBe(false); m.mode('pileup'); m.hit(); expect(m.d.tally.traffic).toBe(59); m.mode('race', { id: 'race-glass', race: { type: 'circuit' } }); m.hit(); expect(owns(m, 'tusk')).toBe(true); m.end({}); expect((m.g.modes.result as any).unlocked).toEqual(['NEW CAR: TUSK']);
    m.mode('race', { id: 'race-glass', race: { type: 'circuit' } }); for (let i = 0; i < 4; i++) finish(m, 1); finish(m, 2); expect(owns(m, 'vesper')).toBe(false); finish(m, 1); expect(owns(m, 'vesper')).toBe(true);
    m.mode('race', { id: 'duel-nana', duel: 'nana', race: { type: 'sprint' } }); for (let i = 0; i < 5; i++) { expect(owns(m, 'oldflame')).toBe(false); finish(m, 1); } expect(owns(m, 'oldflame')).toBe(true); expect(m.d.tally.wins).toBe(5);
    m.b.take(); m.mode('roam', { id: 'roam' }); const job = (id: string, won = true) => m.ev.emit('taskEnd', { id, title: '', won, reward: 0 }); job('repo'); job('repo', false); job('repo'); expect(owns(m, 'towtruck')).toBe(false); job('repo'); expect(owns(m, 'towtruck')).toBe(true); for (let i = 0; i < 6; i++) job('cargo'); expect(owns(m, 'meter')).toBe(false); job('cargo'); expect(owns(m, 'meter')).toBe(true); expect(m.b.take()).toEqual(['NEW CAR: FINAL NOTICE', 'NEW CAR: FARE ENOUGH']);
  });
  test('tasks read from what the save knows already', () => {
    const s = createSave(null), d = s.d, now = () => checkUnlocks(s).filter((u) => u.kind === 'car').map((u) => u.id), ev = (id: string, stars: number) => { d.events[id] = { stars, best: 1 }; };
    for (let i = 0; i < 7; i++) d.found.push(`jump-x-${i}`); d.found.push('gate-hill-01', 'bb-1'); expect(now()).toEqual([]); d.found.push('jump-x-7'); expect(now()).toEqual(['dunerat']);
    d.found.push(...DIRT_GATES.slice(4)); expect(now()).toEqual([]); d.found.push(DIRT_GATES[0]); expect(now()).toEqual(['highchair']);
    ev('arena-bowl', 2); ev('arena-heavy', 1); expect(now()).toEqual([]); ev('arena-heavy', 2); expect(now()).toEqual(['ballast']);
    for (const c of ['a', 'b', 'c']) ev('crash-' + c, 2); expect(now()).toEqual([]); ev('crash-d', 2); expect(now()).toEqual(['nightbus']); for (const c of ['a', 'b', 'c', 'd']) ev('crash-' + c, 3); expect(now()).toEqual([]); ev('crash-e', 3); expect(now()).toEqual(['premium']);
    while (d.found.length < 44) d.found.push('bb-n' + d.found.length); expect(now()).toEqual([]); d.found.push('bb-last'); expect(now()).toEqual(['lastsupper']);
    for (let i = 0; i < 6; i++) ev('race-' + i, 3); expect(now()).toEqual([]); ev('race-6', 3); expect(now()).toEqual(['switchblade']);
  });
  test('the level is always the second way', () => { for (const c of CARS) { const s = createSave(null); reward(s, 0, levelAt(c.level)); expect(s.d.owned, c.id).toContain(c.id); const t = createSave(null); if (c.level > 1) { reward(t, 0, levelAt(c.level) - 1); expect(t.d.owned, c.id).not.toContain(c.id); expect(carHint(t.d, c.id)).toMatch(new RegExp(`each level ${c.level}$`)); } } });
});

describe('goals', () => {
  test('only for the vehicle being driven, paid once, kept in the save', () => {
    const m = mini('tusk'), scrap = m.d.scrap; for (let i = 0; i < 29; i++) m.hit(); expect(m.d.goals.tusk).toEqual([29, 0, 0]); m.go('pico'); m.hit(); expect(m.d.goals.tusk[0]).toBe(29); m.go('tusk'); expect(m.d.scrap).toBe(scrap); m.hit(); m.hit(); expect(m.d.goals.tusk[0]).toBe(30); expect(m.d.scrap).toBe(scrap + GOAL_PAY[0]);
    m.mode('roam', { id: 'rush' }); (m.g.score as any).total = 120000; m.ev.emit('chainBank', { total: 120000, pot: 1, mult: 1, auto: false }); expect(m.d.goals.tusk[1]).toBe(120000); (m.g.score as any).total = 90000; m.ev.emit('chainBank', { total: 1, pot: 1, mult: 1, auto: false }); expect(m.d.goals.tusk[1], 'the best one counts').toBe(120000);
    (m.g.score as any).total = 360000; m.ev.emit('chainBank', { total: 5, pot: 1, mult: 1, auto: false }); expect(prizeWon(m.d.goals, 'tusk')).toBe(true); const club = (m.d.club?.done ?? []).reduce((n, o) => n + (orderById(o)?.pay.scrap ?? 0), 0); expect(m.d.scrap - club, 'orders of the club pay on top').toBe(scrap + 550); expect(m.b.take()).toContain('NEW PAINT: DIPLOMATIC DENT');
  });
  /** What a player does for each kind of goal. Every one of the 42 is played to the end. */
  const play: Record<Count, (m: Mini) => void> = {
    bank: (m) => m.ev.emit('chainBank', { total: 160000, pot: 1, mult: 1, auto: false }), drift: (m) => m.ev.emit('driftEnd', { v: m.me, time: 8, angle: 0.5 }), traffic: (m) => m.hit(), rival: (m) => m.hit('rival'),
    land: (m) => land(m, 1), air: (m) => land(m, 1.5), jump: (m) => land(m, 2.7), sweep: (m) => { for (let i = 0; i < 5; i++) m.hit(); }, blast: (m) => { m.ev.emit('explosion', { pos: { x: 0, y: 0, z: 0 }, radius: 20, power: 20, instigator: 1 }); m.hit(); },
    flat: (m) => { m.me.did.flat++; m.b.step(); }, flatrow: (m) => { for (let i = 0; i < 4; i++) { m.me.did.flat++; m.b.step(); } }, nose: (m) => { m.me.did.nose++; m.b.step(); }, loot: (m) => { m.me.did.loot++; m.b.step(); }, treat: (m) => { m.me.did.treat++; m.b.step(); }, slip: (m) => { m.me.slipsUsed++; m.b.step(); },
    podium: (m) => race(m, 'circuit', 3), circuit: (m) => race(m, 'circuit', 1), cleancircuit: (m) => race(m, 'circuit', 1), start: (m) => m.ev.emit('raceStart', { how: 'perfect' }), hotsprint: (m) => { m.mode('race', { id: 's', race: { type: 'sprint' } }); m.ev.emit('raceStart', { how: 'perfect' }); finish(m, 1); },
    duel: (m) => { m.mode('race', { id: 'duel-dex', duel: 'dex', race: { type: 'sprint' } }); finish(m, 1); }, ringpodium: (m) => race(m, 'circuit', 2, 'wreckline-lap'), ringwin: (m) => race(m, 'circuit', 1, 'race-ring'), racerivals: (m) => { m.mode('race', { id: 'x', race: { type: 'circuit' } }); for (let i = 0; i < 4; i++) m.hit('rival'); }, star3: (m) => race(m, 'scramble', 1),
    arenawreck: (m) => { m.mode('arena'); m.hit('rival'); }, arenatop: (m) => { m.mode('arena'); m.end({ place: 3 }); }, arenawin: (m) => { m.mode('arena'); m.end({ place: 1 }); }, arenaclean: (m) => { m.mode('arena'); m.end({ place: 1 }); },
    silver: (m) => m.ev.emit('crashBill', { site: 'four-way', medal: 2, bill: 1 }), gold: (m) => m.ev.emit('crashBill', { site: 'four-way', medal: 3, bill: 1 }), task: (m) => m.ev.emit('taskEnd', { id: 'cargo', title: '', won: true, reward: 1 }), taskrow: (m) => m.ev.emit('taskEnd', { id: 'cargo', title: '', won: true, reward: 1 }),
    roamsmash: (m) => m.ev.emit('smash', { type: 'cone', value: 1, force: 1, pos: { x: 0, y: 0, z: 0 }, vel: { x: 0, y: 0, z: 0 }, material: 'plastic', big: false, instigator: 1 }), roamchain: (m) => { m.mode('roam', { id: 'roam' }); m.ev.emit('chainBank', { total: 90000, pot: 1, mult: 1, auto: false }); }, rush: (m) => { m.mode('roam', { id: 'rush' }); (m.g.score as any).total = 400000; m.ev.emit('chainBank', { total: 9, pot: 1, mult: 1, auto: false }); },
  };
  const land = (m: Mini, airTime: number) => m.ev.emit('land', { v: m.me, airTime, height: 2, impact: 3, spin: 0, clean: true }), race = (m: Mini, type: string, place: number, id = 'race-x') => { m.mode('race', { id, race: { type } }); finish(m, place); };
  test.each([...HERO_IDS])('%s: all three can be done, and they win the paint', (id) => {
    const m = mini(id), scrap = m.d.scrap; m.b.step(); for (const [i, q] of GOALS[id].entries()) for (let n = 0; n < 200 && m.d.goals[id]?.[i] !== q.need; n++) play[q.on](m); expect(m.d.goals[id]).toEqual(GOALS[id].map((q) => q.need)); const club = (m.d.club?.done ?? []).reduce((n, o) => n + (orderById(o)?.pay.scrap ?? 0), 0); expect(m.d.scrap - club).toBe(scrap + 550); const c = m.b.list().find((x) => x.id === id)!; expect(c.goals.every((q) => q.done)).toBe(true); expect(c.paint!.earned).toBe(true);
  });
  test('points kept after a wreck count like a bank: into the sum, as a try for one big chain, and for the Rush', () => {
    const m = mini('rivet'), lost = (kept: number) => m.ev.emit('chainLost', { pot: kept, mult: 4, kept }); lost(30000); m.ev.emit('chainBank', { total: 50000, pot: 1, mult: 1, auto: false }); expect(m.d.goals.rivet).toEqual([80000, 0, 50000]); lost(0); expect(m.d.goals.rivet[0]).toBe(80000);
    const t = mini('tusk'); t.mode('roam', { id: 'rush' }); (t.g.score as any).total = 70000; t.ev.emit('chainLost', { pot: 9000, mult: 2, kept: 9000 }); expect(t.d.goals.tusk[1]).toBe(70000); const s = mini('lastsupper'); s.ev.emit('chainLost', { pot: 81000, mult: 2, kept: 81000 }); expect(s.d.goals.lastsupper[2]).toBe(80000);
  });
  test('what must not count: a wreck spoils the clean circuit, driving off does not end a row, a flag after the flag is nothing', () => {
    const m = mini('pico'); m.mode('race', { id: 'c', race: { type: 'circuit' } }); m.ev.emit('wreck', { victim: m.me, by: 0, cause: 'wall', force: 1, pos: { x: 0, y: 0, z: 0 } }); finish(m, 1); expect(m.d.goals.pico).toEqual([0, 1, 0]);
    m.mode('race', { id: 'c', race: { type: 'circuit' } }); (m.g.modes.view as any).phase = 'outro'; finish(m, 1); expect(m.d.goals.pico[1]).toBe(1);
    const t = mini('meter'), job = (won: boolean, quiet?: boolean) => t.ev.emit('taskEnd', { id: 'cargo', title: '', won, reward: 0, quiet }); job(true); job(true); job(false, true); job(true); expect(t.d.goals.meter[1]).toBe(3); job(false); job(true); expect(t.d.goals.meter[1]).toBe(3); expect(t.d.goals.meter[0]).toBe(4);
  });
});

describe('what the interface sees', () => {
  test('one card each, in order, with task, level, goals and paint; the same objects every time', () => {
    const m = mini(), L = m.b.list(); expect(L.map((c) => c.id)).toEqual(CARS.map((c) => c.id)); expect(m.b.list()).toBe(L); const [rivet, pico, tusk] = L; expect(rivet).toMatchObject({ owned: true, unlock: null, best: 'Anything', talent: { name: 'SECOND WIND', line: 'Chains last a second longer' } });
    expect(pico).toMatchObject({ owned: false, level: 2, unlock: { text: 'Reach level 2', have: 1, need: 2 } }); expect(tusk.unlock).toEqual({ text: 'Wreck 60 cars in traffic', have: 0, need: 60 }); m.hit(); m.b.list(); expect(tusk.unlock!.have).toBe(1); m.d.owned.push('tusk'); m.b.list(); expect(tusk).toMatchObject({ owned: true, unlock: null });
    expect(rivet.goals.map((q) => [q.id, q.scrap])).toEqual([['g0', 150], ['g1', 400], ['g2', 0]]); expect(rivet.paint).toMatchObject({ id: 'goal-rivet', name: 'Second Coat', earned: false }); m.d.paint.rivet = { a: rivet.paint!.a, b: rivet.paint!.b, glow: rivet.paint!.glow }; expect(paintNumbers(m.d, 'rivet').paint).toBe(0x8a0c1c);
  });
  test('recommends only what is in the garage', () => { const m = mini(); for (const e of ['duel-nana', 'crash-four-way', 'arena-bowl', 'rush', 'roam', 'race-ring', 'nonsense']) expect(m.b.bestFor(e)).toBeNull(); m.d.owned.push('nightbus', 'highchair', 'oldflame', 'tusk', 'vesper'); expect(['duel-nana', 'crash-four-way', 'arena-bowl', 'rush', 'race-ring'].map((e) => m.b.bestFor(e))).toEqual(['oldflame', 'nightbus', 'highchair', 'tusk', 'vesper']); });
});

describe('old saves', () => {
  const V1 = JSON.stringify({ version: 1, notoriety: 70000, level: 14, scrap: 640, car: 'switchblade', owned: ['rivet', 'pico', 'switchblade', 'ballast'], paint: {}, upgrades: { pico: { engine: 2, armour: 0, nitro: 0 } }, roads: {}, found: ['jump-rust-01', 'gate-goat'], events: { 'race-glass': { stars: 3, best: 9, place: 1 }, 'race-rust': { stars: 2, best: 9, place: 2 }, 'duel-dex': { stars: 3, best: 1, place: 1 }, 'duel-kid': { stars: 1, best: 1, place: 1 }, 'arena-bowl': { stars: 3, best: 5000, place: 1 } }, stats: { wrecks: 41, smashes: 900, bestChain: 1, distance: 1, airTime: 1, runs: 9, seconds: 9 }, tutorial: 3 });
  test('keep every vehicle, the scrap and the upgrades, and get credit for what they can prove', () => {
    const d = parseSave(V1)!; expect(d).toMatchObject({ version: SAVE_VERSION, car: 'switchblade', owned: ['rivet', 'pico', 'switchblade', 'ballast'], scrap: 640, upgrades: { pico: { engine: 2 } }, tally: { traffic: 41, duels: 4, wins: 1 }, goals: {} });
    const s = createSave(null); Object.assign(s.d, d); const got = checkUnlocks(s).filter((u) => u.kind === 'car').map((u) => u.id); expect(got).toEqual(expect.arrayContaining(['tusk', 'dunerat', 'oldflame'])); /* level 14 of then, and what the ladder of v0.3 has for the same fame */ expect(s.d.level).toBeGreaterThan(25); expect(s.d.owned).toEqual(expect.arrayContaining(['ballast', 'switchblade']));
  });
  test('new fields survive a round trip, nonsense in them does not', () => { const d = parseSave(JSON.stringify({ version: 2, notoriety: 1, owned: ['rivet'], stats: {}, tally: { traffic: 12, wins: -4, x: 'y', __proto__: 3 }, goals: { tusk: [30, 7, 'x'], pico: 9 } }))!; expect(d.tally).toEqual({ traffic: 12, wins: 0, x: 0 }); expect(d.goals).toEqual({ tusk: [30, 7, 0] }); expect(parseSave(JSON.stringify(d))).toEqual(d); });
});
void DT;
