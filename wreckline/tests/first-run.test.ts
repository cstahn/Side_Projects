/** The first minutes: one lesson at a time, one task in the open city, and what RESET does with the open chain. */
import { describe, expect, test, vi } from 'vitest';
import { fake, drive } from './score-fake';
import { fakeGame } from './tasks-fake';
import { rig } from './modes-kit';
import { canReset } from '../src/modes/respawn';
import { NEAR } from '../src/modes/firstfind';
import { Collect } from '../src/tasks/collect';
import { LOOT } from '../src/tasks/hunt';
import { Coach } from '../src/ui/coach';

describe('RESET', () => {
  test('a car that stands gets its chain banked in full, one at speed keeps the points and loses the multiplier, a wreck is not decided by it', () => {
    const pay = (still: boolean) => { const f = fake(); f.step(); f.score.action('task', 'X', 1000, { mult: 4 }); const m = f.score.chain.mult, n = (f.score as any).fumble(still); expect(n).toBe(f.score.total); return { n, m, lost: f.of('chainLost').length, bank: f.of('chainBank').length }; };
    const a = pay(true), b = pay(false); expect(a).toMatchObject({ n: 1000 * a.m, lost: 0, bank: 1 }); expect(b).toMatchObject({ n: 1000, lost: 1, bank: 0 });
    const f = fake(); f.step(); f.score.action('task', 'X', 1000, { mult: 4 }); f.crash(); f.step(); expect(f.score.chain.atRisk).toBe(true); expect((f.score as any).fumble(true)).toBe(0); expect(f.score.chain.active).toBe(true);
  });
  test('works for a car that stands, lies, is a wreck or has lost the race, and for no other', () => {
    const v = drive(fake().me, 30); expect(canReset(v)).toBe(false); expect(canReset(v, true)).toBe(true); v.up.y = 0.2; v.speed = 6; expect(canReset(v)).toBe(true); v.up.y = 1; v.speed = 1; expect(canReset(v)).toBe(true); v.speed = 30; v.wrecked = true; expect(canReset(v)).toBe(true);
  });
  test('in the real game: standing with an open chain, the points are in and the dents stay', async () => {
    const r = await rig(4), g = r.g, P = g.vehicles.player; r.start('roam', 'roam'); r.g.traffic.density = 0; r.secs(1); g.vehicles.place(P, { ...P.pos }, 0, 0, false); P.health = 0.6; r.input.override = { steer: 0, throttle: 0, brake: 1, drift: false, boost: false, pitch: 0 } as never; r.frame(5);
    g.score.action('task', 'X', 1000, { mult: 4 }); const was = g.score.total, worth = Math.round(g.score.chain.pot * g.score.chain.mult); r.input.press('reset'); r.frame(2); expect(g.score.total).toBe(was + worth); expect(g.score.chain.active).toBe(false); expect(P.health).toBeLessThan(0.7); r.menu();
  }, 200000);
});

describe('the first free roam', () => {
  test('one near billboard with its reward, nothing else on offer until it is found, then the ordinary city', async () => {
    const r = await rig(4), g = r.g, P = g.vehicles.player, T = g.tasks as any; g.save.d.found = []; g.save.d.stats.runs = 9; r.modes.forget?.(); r.start('roam', 'roam'); r.modes.setGoal({ kind: 'find', id: 'bb-glass-07', name: 'A billboard', pos: { x: 1, y: 0, z: 1 } }); r.secs(0.4);
    const G = r.modes.goal!; expect(G.order).toMatch(/^Smash 1 of \d+ billboards: \+50 scrap$/); expect(Math.hypot(G.pos.x - P.pos.x, G.pos.z - P.pos.z)).toBeLessThan(NEAR); expect(r.modes.view.left ?? 999).toBeLessThan(NEAR + 25);
    T.wait = 0; r.bot('casual', 4); r.secs(6); expect(r.modes.offer).toBeNull(); expect(T.proposal).toBeNull();
    const scrap = g.save.d.scrap, c = T.collect.list.find((q: any) => q.id === G.id); g.events.emit('smash', { type: 'billboard_small', value: 100, force: 1, pos: { ...c.pos }, vel: { x: 0, y: 0, z: 0 }, material: 'metal', big: false, instigator: 1 } as never); r.frame(3); expect(g.save.d.found).toEqual([G.id]); expect(g.save.d.scrap - scrap).toBeGreaterThanOrEqual(50); expect(r.modes.goal).toBeNull(); expect(r.calls.join(' ')).toMatch(/50 scrap/);
    r.menu(); r.modes.forget?.(); r.start('roam', 'roam'); r.secs(0.4); expect(r.modes.goal?.order).toBeUndefined(); r.menu();
  }, 200000);
  test('whoever picks another goal, or drives away, has left it', async () => {
    const r = await rig(4), g = r.g; g.save.d.found = []; r.modes.forget?.(); r.start('roam', 'roam'); r.secs(0.4); expect(r.modes.goal?.order).toBeTruthy(); r.modes.setGoal({ kind: 'point', id: 'p', name: 'Pier', pos: { x: 400, y: 0, z: 400 } }); r.secs(1); expect(r.modes.goal?.name).toBe('Pier'); r.menu();
    r.modes.forget?.(); r.start('roam', 'roam'); r.secs(0.4); const s = g.world.resetPoint({ x: 100, y: 0, z: 760 }, 0); g.vehicles.place(g.vehicles.player, s.pos, s.heading, 5, true); r.secs(0.3); expect(r.modes.goal).toBeNull(); r.menu();
  }, 200000);
});

describe('one more try', () => {
  test('a gate just missed: TRY AGAIN puts the car back on its own way in, facing the gate, and the open chain is safe', async () => {
    const r = await rig(4), g = r.g, P = g.vehicles.player, F = (g.tasks as any).collect as Collect; (g as any).respawn = r.respawn; g.save.d.found = ['x']; r.start('roam', 'roam'); g.traffic.density = 0; (r.rivals as any).visitors = 0; g.rivals.clear(); (g.tasks as any).enabled = false; r.secs(0.2); g.traffic.reset?.();
    const s = g.world.resetPoint({ x: -290, y: 0, z: 31 }, -Math.PI / 2); g.vehicles.place(P, s.pos, s.heading, 25, true); const F0 = { x: P.fwd.x, z: P.fwd.z }, gate = { x: s.pos.x + F0.x * 190 - F0.z * 8, y: 0, z: s.pos.z + F0.z * 190 + F0.x * 8 }, along = () => (gate.x - P.pos.x) * F0.x + (gate.z - P.pos.z) * F0.z; F.register([{ id: 'try-gate', kind: 'gate', pos: gate, heading: s.heading, width: 3, name: 'Test Gate' }]);
    r.drive(() => { r.input.override = { steer: 0, throttle: 0.6, brake: 0, drift: false, boost: false, pitch: 0 } as never; }); expect(r.until(() => r.modes.offer?.kind === 'again', 12), `${along().toFixed(0)} m to go`).toBe(true); expect(along()).toBeLessThan(-10); expect(along()).toBeGreaterThan(-60);
    if (!g.score.chain.active) g.score.action('task', 'X', 500, { mult: 3 }); const was = g.score.total, worth = Math.round(g.score.chain.pot * g.score.chain.mult); r.input.press('confirm'); r.frame(3); expect(g.score.total).toBeGreaterThanOrEqual(was + worth); expect(along()).toBeGreaterThan(100); expect(along()).toBeLessThan(175); expect(P.fwd.x * F0.x + P.fwd.z * F0.z).toBeGreaterThan(0.95); expect(P.speed).toBeGreaterThan(15); expect(r.modes.offer).toBeNull(); r.drive(null); r.menu();
  }, 200000);
});

describe('the hunt speaks at the right time', () => {
  const setup = (n: number) => { const f = fakeGame(), c = new Collect(f.g), tones: any[] = [], sounds: string[] = []; c.register(Array.from({ length: n }, (_, i) => ({ id: 'g' + i, kind: 'gate' as const, pos: { x: i * 40, y: 0, z: 0 }, district: 'candy' as const }))); (f.g.ui as any).callout = (text: string, sub: string, tone: string) => tones.push({ text, sub, tone }); (f.g.audio as any).play = (s: string) => sounds.push(s); f.g.modes.view.phase = 'play'; return { ...f, c, tones, sounds }; };
  test('in a menu a won horn plays at once and leaves nothing behind', () => {
    vi.useFakeTimers(); try { const s = setup(1); s.g.save.d.tally.horn = 4; (s.g as any).paused = true; s.g.events.emit('honk', { v: s.me }); vi.advanceTimersByTime(700); expect(s.sounds.length).toBe(LOOT.candy.horn.tune.length); (s.g as any).paused = false; for (let i = 0; i < 90; i++) s.c.step(); expect(s.sounds.length).toBe(LOOT.candy.horn.tune.length); } finally { vi.useRealTimers(); }
  });
  test('a big prize has the call-out to itself, in gold; the set bonus is said in the line below the map', () => {
    const s = setup(22); for (let i = 0; i < 22; i++) { s.tones.length = 0; s.g.events.emit('smash', { type: 'gate', value: 1, force: 1, pos: { x: i * 40, y: 0, z: 0 }, vel: { x: 0, y: 0, z: 0 }, material: 'wood', big: false, instigator: 1 } as never); (s.g.time as any).now += 5; if (i === 9 || i === 19 || i === 21) { expect(s.tones.length, String(i)).toBe(1); expect(s.tones[0].tone).toBe('gold'); expect(s.toasts.filter((t) => /scrap/.test(t.sub ?? '')).length).toBe(i === 9 ? 1 : i === 19 ? 2 : 3); } }
  });
});

describe('lessons', () => {
  /** The coach without a page: what it says, step by step. */
  function coach(autoDrive = true, words: string[] = []) {
    const said: string[] = [], P: any = { speed: 40, boost: 1, wrecked: false, boosting: false, drifting: false, health: 1, pos: { x: 0, y: 0, z: 0 }, fwd: { x: 0, y: 0, z: -1 }, input: { steer: 0, brake: 0 } }, save: any = { d: { words, tutorial: 0, stats: { runs: 0 } }, touch() {} };
    const g: any = { save, settings: { v: { autoDrive, steerHelp: true, steering: 'thumb' } }, input: { device: 'touch', drive: { steer: 0, throttle: 0, brake: 0, boost: false }, pressed: () => false }, vehicles: { player: P, list: [] }, rivals: { list: [] }, tasks: {}, powerups: { held: () => null }, score: { mayhem: 0, chain: { active: false, pot: 0, mult: 1, timer: 5, actions: 0, atRisk: false } }, setpieces: { armed: null }, modes: { goal: null, view: { mode: 'roam', phase: 'play', timeLeft: 110, timeUsed: 0 } } };
    const hud: any = { hint: (t: string | null) => { if (t) said.push(t); hud.now = t; }, now: null, pink: false, opening: false, novice: true, marks: {}, pot: {}, root: { querySelector: () => null } }, touch: any = { root: { querySelector: () => null } };
    const c: any = Object.assign(Object.create(Coach.prototype), { g, hud, touch, teach: { update: () => false, reset() {}, point: (t: string | null) => { if (t && t !== hud.over) said.push(t); hud.over = t; } }, steered: 0, boosted: 0, drifted: 0, braked: 0, smashed: false, slowed: 0, banked: false, fired: false, used: false, flashed: false, mapped: false, held: false, gassed: 0, wait: 0, phase: '', nudged: false, cur: null, shown: 0, rest: 0, lit: null, seen: [], drops: 0 }); c.reset();
    return { c, g, hud, P, said, run: (s: number) => { for (let i = 0; i < s * 60; i++) c.update(1 / 60); } };
  }
  test('steer, smash, BANK, then the pink sign; the brake only for a car that stands against a wall', () => {
    const s = coach(); s.hud.pink = true; s.run(8); expect(s.said[0]).toMatch(/STEER/); s.run(8); expect(s.said[1]).toMatch(/SMASH/); s.g.score.chain = { active: true, pot: 500, mult: 2, timer: 4, actions: 2, atRisk: false }; s.run(9); const b = s.said.findIndex((t) => /BANK/.test(t)), p = s.said.findIndex((t) => /PINK/.test(t));
    expect(s.said.some((t) => /BRAKE/.test(t))).toBe(false); s.run(12); const pink = s.said.findIndex((t) => /PINK/.test(t)); expect(b).toBeGreaterThan(1); expect(pink).toBeGreaterThan(b); expect(p === -1 || p > b).toBe(true); s.run(12); s.P.speed = 0; s.run(4); expect(s.said.some((t) => /HOLD BRAKE TO BACK UP/.test(t))).toBe(true);
  });
  test('by hand, the first ten seconds: HOLD GAS until it is held, then steer, then the turbo on a straight; nothing about automatic gas', () => {
    const s = coach(false), D = s.g.input.drive; s.P.speed = 0; s.run(4); expect(s.said).toEqual(['HOLD GAS']); expect(s.hud.over).toBe('HOLD GAS'); D.throttle = 1; s.P.speed = 15; s.run(0.8); expect(s.hud.over, 'held for one second').toBe('HOLD GAS'); s.run(0.4); expect(s.hud.over).toBeNull(); expect(s.g.save.d.words).toContain('gas');
    s.run(1); expect(s.said[1]).toBe('SLIDE YOUR THUMB TO STEER'); D.steer = 0.5; s.run(1.5); D.steer = 0; s.P.speed = 30; s.g.modes.view.turn = { dist: 120, angle: 1.5 }; s.run(4); expect(s.said.join()).not.toMatch(/TURBO/); s.g.modes.view.turn = { dist: 400, angle: 1.5 }; s.run(9); expect(s.said).toContain('TAP GAS TWICE AND HOLD: TURBO'); s.P.boosting = true; s.run(1); expect(s.g.save.d.words).toContain('turbo'); expect(s.said.join()).not.toMatch(/AUTOMATIC|LET GO/);
  });
  test('by hand, later runs: HOLD GAS only for somebody who does not touch it for a second; an old player hears both new lines once', () => {
    const a = coach(false, ['gas', 'turbo']); a.g.save.d.tutorial = 0x7fffffff; a.g.input.drive.throttle = 1; a.run(3); expect(a.said).toEqual([]); a.c.reset(); a.g.input.drive.throttle = 0; a.run(0.9); expect(a.said).toEqual([]); a.run(0.3); expect(a.said).toEqual(['HOLD GAS']); a.g.input.drive.throttle = 1; a.run(0.1); expect(a.hud.over).toBeNull(); a.g.input.drive.throttle = 0; a.run(5); expect(a.said, 'whoever rolls on purpose is left alone').toEqual(['HOLD GAS']);
    const b = coach(false); b.g.save.d.tutorial = 0x7fffffff; b.run(0.5); expect(b.said).toEqual(['HOLD GAS']); b.g.input.drive.throttle = 1; b.run(12); expect(b.said).toEqual(['HOLD GAS', 'TAP GAS TWICE AND HOLD: TURBO']); b.run(40); expect(b.said.length).toBe(2); const c = coach(true); c.g.save.d.tutorial = 0x7fffffff; c.run(12); expect(c.said, 'Automatic driving').toEqual([]);
  });
  test('by hand, at the run-up of a crash: after 0.7 s, because the car rolls there', () => { const s = coach(false, ['gas', 'turbo']); s.g.save.d.tutorial = 0x7fffffff; s.g.modes.view.crash = { phase: 'launch', detonator: {} }; s.run(0.6); expect(s.said).toEqual([]); s.run(0.2); expect(s.said).toEqual(['HOLD GAS']); });
  test('FIRE: one line at the first car that is marked, and never again after the first shot; a house or a drum is no car', () => {
    const s = coach(false, ['gas', 'turbo']); s.g.save.d.tutorial = 0x7fffffff; s.g.input.drive.throttle = 1; const W: any = (s.g.weapons = { target: null, look: () => ({ shots: 4 }) }); s.run(5); expect(s.said).toEqual([]); W.target = { house: 1 }; s.run(2); expect(s.said).toEqual([]); W.target = { v: {} }; s.run(1); expect(s.hud.over).toBe('A CAR IS MARKED: TAP FIRE'); W.target = null; s.run(1.2); expect(s.hud.over, 'the mark has gone').toBeNull();
    W.target = { v: {} }; s.run(3); expect(s.hud.over).toBe('A CAR IS MARKED: TAP FIRE'); s.c.shot = true; s.run(0.2); expect(s.hud.over).toBeNull(); expect(s.g.save.d.words).toContain('fire'); s.run(20); expect(s.said.length).toBe(2);
  });
  test('the orange diamond and the yellow band: one line each, at the first one in plain sight ahead, once', () => {
    const old = () => { const s = coach(false, ['gas', 'turbo', 'fire']); s.g.save.d.tutorial = 0x7fffffff; s.g.input.drive.throttle = 1; return s; }, s = old(), T: any = { wrecked: false, def: { id: 'tanker', half: { x: 1, y: 1.6, z: 5 } }, pos: { x: 3, y: 0, z: 40 }, paint: 0 }, H: any = { id: 1, stage: 0, pos: { x: -6, y: 0, z: 50 }, hx: 6, hz: 4.5 }; s.g.vehicles.list = [T]; s.g.houses = { list: [H] }; s.run(8); expect(s.said, 'behind the car').toEqual([]);
    let wall = false; s.g.physics = { ray: () => (wall ? { dist: 9 } : null) }; T.pos.z = -50; s.g.modes.view.turn = { dist: 60, angle: 1.5 }; s.run(2); expect(s.said, 'a corner first').toEqual([]); wall = true; s.run(0.5); s.g.modes.view.turn = { dist: 300, angle: 1.5 }; s.run(2); expect(s.said, 'behind a wall').toEqual([]); wall = false; s.run(1); expect(s.hud.now).toBe('ORANGE DIAMOND: IT BLOWS UP'); s.run(9); expect(s.said).toHaveLength(1); expect(s.g.save.d.words).toContain('diamond');
    H.pos.z = -50; s.run(1); expect(s.hud.now).toBe('YELLOW BAND: THIS HOUSE CAN FALL'); s.run(30); expect(s.said).toHaveLength(2); expect(s.g.save.d.words).toContain('band');
    for (const how of ['arena', 'crash'] as const) { const q = old(); q.g.vehicles.list = [{ ...T, pos: { x: 0, y: 0, z: -40 } }]; if (how === 'arena') q.g.modes.view.mode = 'arena'; else q.g.modes.view.crash = { phase: 'crash', detonator: { ready: true } }; q.run(12); expect(q.said.join(), how).not.toMatch(/DIAMOND/); }
  });
  test('a car that rolls out without gas is not stuck', () => { const s = coach(false, ['gas', 'turbo']); s.g.save.d.tutorial = -1 & ~(1 << 25); s.g.input.drive.throttle = 1; s.run(0.2); s.g.input.drive.throttle = 0; s.P.speed = 0; s.run(4); expect(s.said).toEqual([]); s.g.input.drive.throttle = 1; s.run(3); expect(s.said).toEqual(['STUCK? HOLD BRAKE TO BACK UP']); });
  test('a hint leaves with the thing it talks about', () => {
    const s = coach(); s.g.save.d.tutorial = -1 & ~(1 << 5) & ~(1 << 12); s.hud.pink = true; s.run(1); expect(s.hud.now).toMatch(/PINK/); s.hud.pink = false; s.run(0.05); expect(s.hud.now).toBeNull(); s.run(2);
    const v = { wrecked: false, pos: { x: 0, y: 0, z: -25 } }; s.g.rivals.list.push({ vehicle: v }); s.run(1.2); expect(s.hud.now).toMatch(/LIGHTS/); v.pos.z = -48; s.run(0.05); expect(s.hud.now).toMatch(/LIGHTS/); v.pos.z = -53; s.run(0.05); expect(s.hud.now).toBeNull();
  });
});
