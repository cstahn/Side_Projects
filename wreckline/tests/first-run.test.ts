/** The first minutes: one lesson at a time, one task in the open city, and what RESET does with the open chain. */
import { describe, expect, test, vi } from 'vitest';
import { fake, drive } from './score-fake';
import { fakeGame } from './tasks-fake';
import { rig } from './modes-kit';
import { canReset } from '../src/modes/respawn';
import { NEAR } from '../src/modes/firstfind';
import { Collect } from '../src/tasks/collect';
import { LOOT } from '../src/tasks/hunt';
import { Coach, FIRST_RUN, ORANGE, QUIET, THEMES } from '../src/ui/coach';
import { BOOM_TYPES } from '../src/world/propdefs-boom';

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
  const ALL = 0x7fffffff;
  /** The coach without a page: what it says, step by step, and when. `runs` = finished runs before this one. */
  function coach(autoDrive = true, words: string[] = [], runs = 0) {
    const said: string[] = [], at: number[] = [], off: number[] = [], clock = { t: 0 }, on: Record<string, ((e: any) => void)[]> = {}, P: any = { speed: 40, boost: 1, boostMax: 1, wrecked: false, boosting: false, drifting: false, health: 1, pos: { x: 0, y: 0, z: 0 }, fwd: { x: 0, y: 0, z: -1 }, input: { steer: 0, brake: 0 } }, save: any = { d: { words, tutorial: 0, stats: { runs } }, touch() {} };
    const g: any = { save, events: { on: (n: string, f: (e: any) => void) => (on[n] ??= []).push(f) }, settings: { v: { autoDrive, steerHelp: true, steering: 'thumb' } }, input: { device: 'touch', drive: { steer: 0, throttle: 0, brake: 0, boost: false }, pressed: () => false }, vehicles: { player: P, list: [] }, rivals: { list: [] }, tasks: {}, powerups: { held: () => null, active: () => null }, score: { mayhem: 0, chain: { active: false, pot: 0, mult: 1, timer: 5, actions: 0, atRisk: false } }, setpieces: { armed: null }, modes: { goal: null, view: { mode: 'roam', phase: 'play', timeLeft: 110, timeUsed: 0 } }, playing: true };
    const say = (t: string) => { said.push(t); at.push(clock.t); }, btn = { addEventListener() {}, classList: { add() {}, remove() {} } }, hud: any = { hint: (t: string | null) => { if (t) say(t); else if (hud.now) off.push(clock.t); hud.now = t; }, now: null, over: null, spot: '', pink: false, opening: false, novice: true, calling: false, marks: {}, pot: {}, flashBtn: btn, mapBtn: btn, root: { querySelector: () => null } }, touch: any = { root: { querySelector: () => null } };
    const c: any = Object.assign(Object.create(Coach.prototype), { g, hud, touch, teach: { update: () => false, reset() {}, settle() {}, get up() { return !!hud.over; }, point: (t: string | null, spot = '') => { if (t && t !== hud.over) say(t); else if (!t && hud.over) off.push(clock.t); hud.over = t; hud.spot = t ? spot : ''; } }, steered: 0, boosted: 0, drifted: 0, braked: 0, slowed: 0, banked: false, fired: false, used: false, flashed: false, mapped: false, held: false, gassed: 0, wait: 0, phase: '', nudged: false, cur: null, shown: 0, rest: 0, lit: null, seen: [], drops: 0 }); c.reset();
    g.events.on('explosion', () => { c.bang = 5; }); return { c, g, hud, P, said, at, off, clock, emit: (n: string, e: any = {}) => on[n]?.forEach((f) => f(e)), run: (s: number) => { for (let i = 0; i < s * 60; i++) { c.update(1 / 60); clock.t += 1 / 60; } } };
  }
  const chain = (o: object = {}) => ({ active: true, pot: 500, mult: 2, timer: 4, actions: 2, atRisk: false, ...o });
  test('the first run: gas, steer, turbo, fire, bank, the pink sign, in no more than six lines, and nothing else whatever happens; eight quiet seconds between two', () => {
    expect([...FIRST_RUN].sort((a, b) => a - b), 'and 25, which is help for somebody who is stuck; 2 and 9 are for Automatic driving').toEqual([0, 2, 3, 5, 9, 25, 33, 34]);
    const s = coach(false), D = s.g.input.drive; s.P.speed = 0; s.run(1); D.throttle = 1; s.P.speed = 40; s.g.weapons = { target: { v: {} }, look: () => ({ shots: 4 }) }; s.hud.pink = true; s.hud.marks.fresh_ = true; s.P.health = 0.4; s.g.score.mayhem = 2; s.c.lost = 1; s.g.score.chain = chain({ pot: 5000 });
    s.g.vehicles.list = [{ wrecked: false, id: 7, def: { id: 'tanker', half: { x: 1, y: 1.6, z: 5 } }, pos: { x: 3, y: 0, z: -70 }, fwd: { x: 0, y: 0, z: -1 }, kind: 'traffic' }]; for (let i = 0; i < 100; i++) { if (i % 9 === 8) { D.steer = 0.4; s.run(0.4); D.steer = 0; } s.run(1); }
    expect(s.said).toEqual(['HOLD GAS', 'TAP GAS TWICE AND HOLD: TURBO', 'A CAR IS MARKED: TAP FIRE', 'TAP THE PINK SIGN: BIG DROP', 'TAP BANK: THESE POINTS ARE SAFE'].sort((a, b) => s.said.indexOf(a) - s.said.indexOf(b))); /* it steered before anybody had to say so */ for (let i = 1; i < s.at.length; i++) expect(s.at[i] - s.off[i - 1], `${s.said[i - 1]} > ${s.said[i]}`).toBeGreaterThanOrEqual(QUIET - 0.05);
  });
  test('steering is told after eight quiet seconds, or at once when a wall comes', () => {
    const s = coach(false), D = s.g.input.drive; D.throttle = 1; s.run(6); expect(s.said).toEqual(['HOLD GAS']); s.run(8); expect(s.said[1]).toBe('SLIDE YOUR THUMB TO STEER'); expect(s.hud.spot).toBe('stick'); D.steer = 0.5; s.run(1); expect(s.hud.over).toBeNull(); const n = s.said.length; s.run(7); expect(s.said.length).toBe(n);
    const w = coach(false); w.g.input.drive.throttle = 1; w.g.physics = { ray: () => ({ dist: 30 }) }; w.run(2.2); expect(w.said).toEqual(['HOLD GAS', 'SLIDE YOUR THUMB TO STEER']);
  });
  test('one theme per run: the first thing that comes up decides, and the rest waits for another day', () => {
    const s = coach(false, ['gas', 'turbo', 'fire'], 3); s.g.save.d.tutorial = 1 | (1 << 3) | (1 << 5); s.g.input.drive.throttle = 1; s.hud.marks.fresh_ = true; s.run(9); expect(s.said).toEqual(['NEW MEANS A NEW TRICK. MULTIPLIER UP']); s.P.health = 0.4; s.c.lost = 1; s.hud.root.querySelector = () => ({}); s.g.powerups.held = () => ({ id: 'pinball' }); s.run(30); expect(s.said).toHaveLength(1); s.g.score.mayhem = 1; s.run(3); expect(s.said).toEqual(['NEW MEANS A NEW TRICK. MULTIPLIER UP', 'A CHARGE IS FULL: FOR A PINK SIGN']);
    s.c.reset(); s.g.score.mayhem = 0; s.run(20); expect(s.said[2]).toBe('TAP FIRE TO USE IT'); expect(s.said.join()).not.toMatch(/DAMAGE|WRECK/); expect(THEMES.length).toBeGreaterThan(8); expect(s.said.join()).not.toMatch(/DIAMOND/); // the pink ones are charges
  });
  test('stuck: help comes at once and goes with the wall, in the first run too, and only for a car that stands against a wall with gas', () => {
    const s = coach(false, ['gas', 'turbo']); s.g.save.d.tutorial = 1; s.g.input.drive.throttle = 1; s.run(0.2); s.g.input.drive.throttle = 0; s.P.speed = 0; s.run(4); expect(s.said).toEqual([]); s.g.input.drive.throttle = 1; s.run(3); expect(s.said).toEqual(['STUCK? HOLD BRAKE TO BACK UP']); s.P.speed = 10; s.run(0.05); expect(s.hud.now, 'put back on the road: free again').toBeNull(); s.run(3); expect(s.said).toHaveLength(1);
  });
  test('BANK: with two seconds left at least, and gone with the chain', () => {
    for (const how of ['gone', 'risk', 'out'] as const) { const s = coach(false, ['gas', 'turbo', 'fire'], 1); s.g.save.d.tutorial = 1; s.g.input.drive.throttle = 1; s.run(8); s.g.score.chain = chain({ timer: 1.9 }); s.run(1); expect(s.said).toEqual([]); s.g.score.chain = chain({ timer: 2.6 }); s.run(0.3); expect(s.hud.over).toBe('TAP BANK: THESE POINTS ARE SAFE'); expect(s.hud.spot).toBe('bank'); if (how === 'gone') s.g.score.chain.active = false; else if (how === 'risk') s.g.score.chain.atRisk = true; else s.g.score.chain.timer = 0.05; s.run(0.05); expect(s.hud.over, how).toBeNull(); }
    const l = coach(false, ['gas', 'turbo', 'fire'], 4); l.g.save.d.tutorial = 1 | (1 << 3) | (1 << 5); l.g.input.drive.throttle = 1; l.run(8); l.g.score.chain = chain({ timer: 1.8, pot: 900 }); l.run(1); expect(l.said).toEqual([]); l.g.score.chain.timer = 3; l.run(0.2); expect(l.said).toEqual(['BANK IN THE LAST SECOND: +25%']);
  });
  test('DRIFT: only with the turbo under half and a bend ahead or under the wheel; gone when either is over', () => {
    const s = coach(false, ['gas', 'turbo', 'fire', 'diamond', 'band'], 5); s.g.save.d.tutorial = ALL & ~(1 << 4); s.g.input.drive.throttle = 1; s.run(30); expect(s.said, 'a straight road').toEqual([]); s.g.modes.view.turn = { dist: 100, angle: 1.4 }; s.run(1); expect(s.said, 'a full bar').toEqual([]); s.P.boost = 0.3; s.run(0.2); expect(s.hud.over).toMatch(/DRIFT IN A TURN/); expect(s.hud.spot).toBe('drift'); s.P.boost = 0.7; s.run(0.05); expect(s.hud.over).toBeNull();
    s.run(9); s.P.boost = 0.2; s.g.modes.view.turn = { dist: 100, angle: 1.4 }; s.run(0.2); expect(s.hud.over).toMatch(/DRIFT/); s.g.modes.view.turn = null; s.run(2); expect(s.hud.over, 'the bend is behind the car').toBeNull();
  });
  test('Automatic driving has its own words, and no HOLD GAS', () => { const s = coach(true); s.run(3); expect(s.said[0]).toMatch(/STEER.*AUTOMATIC/); s.g.input.drive.steer = 0.5; s.run(1); s.g.input.drive.steer = 0; s.run(40); expect(s.said).toContain('HOLD TURBO'); expect(s.said.join()).not.toMatch(/HOLD GAS|TAP GAS/); });
  test('by hand, the first ten seconds: HOLD GAS until it is held; the turbo only on a straight', () => {
    const s = coach(false), D = s.g.input.drive; s.P.speed = 0; s.run(4); expect(s.said).toEqual(['HOLD GAS']); expect(s.hud.over).toBe('HOLD GAS'); D.throttle = 1; s.P.speed = 15; s.run(0.8); expect(s.hud.over, 'held for one second').toBe('HOLD GAS'); s.run(0.4); expect(s.hud.over).toBeNull(); expect(s.g.save.d.words).toContain('gas');
    D.steer = 0.5; s.run(1); D.steer = 0; s.P.speed = 30; s.g.modes.view.turn = { dist: 120, angle: 1.5 }; s.run(12); expect(s.said.join()).not.toMatch(/TURBO/); s.g.modes.view.turn = { dist: 400, angle: 1.5 }; s.run(3); expect(s.said).toContain('TAP GAS TWICE AND HOLD: TURBO'); s.P.boosting = true; s.run(1); expect(s.g.save.d.words).toContain('turbo'); expect(s.said.join()).not.toMatch(/AUTOMATIC|LET GO/);
  });
  test('by hand, later runs: HOLD GAS only for somebody who does not touch it for a second; an old player hears both new lines once', () => {
    const a = coach(false, ['gas', 'turbo'], 9); a.g.save.d.tutorial = ALL; a.g.input.drive.throttle = 1; a.run(3); expect(a.said).toEqual([]); a.c.reset(); a.g.input.drive.throttle = 0; a.run(0.9); expect(a.said).toEqual([]); a.run(0.3); expect(a.said).toEqual(['HOLD GAS']); a.g.input.drive.throttle = 1; a.run(0.1); expect(a.hud.over).toBeNull(); a.g.input.drive.throttle = 0; a.run(5); expect(a.said, 'whoever rolls on purpose is left alone').toEqual(['HOLD GAS']);
    const b = coach(false, [], 9); b.g.save.d.tutorial = ALL; b.run(0.5); expect(b.said).toEqual(['HOLD GAS']); b.g.input.drive.throttle = 1; b.run(20); expect(b.said).toEqual(['HOLD GAS', 'TAP GAS TWICE AND HOLD: TURBO']); b.run(40); expect(b.said.length).toBe(2); const c = coach(true, [], 9); c.g.save.d.tutorial = ALL; c.run(12); expect(c.said, 'Automatic driving').toEqual([]);
  });
  test('HOLD GAS: never while BRAKE is held, never within five seconds of a bang, never after ten seconds of driving in that run', () => {
    const s = coach(false), D = s.g.input.drive; s.P.speed = 0; D.brake = 1; s.run(3); expect(s.said, 'BRAKE').toEqual([]); D.brake = 0; s.emit('explosion'); s.run(4.8); expect(s.said, 'something burns').toEqual([]); s.run(0.4); expect(s.said).toEqual(['HOLD GAS']); D.brake = 1; s.run(0.05); expect(s.hud.over).toBeNull(); D.brake = 0; s.run(0.1); expect(s.hud.over).toBe('HOLD GAS'); s.emit('explosion'); s.run(0.05); expect(s.hud.over).toBeNull();
    const d = coach(false); d.P.speed = 20; d.g.input.drive.steer = 0.3; d.run(10.2); d.P.speed = 0; const n = d.said.length; d.run(20); expect(d.said.slice(n).join()).not.toMatch(/GAS/); expect(d.hud.over).toBeNull();
  });
  test('by hand, at the run-up of a crash: after 0.7 s, because the car rolls there; and nothing stays when START comes up', () => { const s = coach(false, ['gas', 'turbo'], 9); s.g.save.d.tutorial = ALL; s.g.modes.view.crash = { phase: 'launch', detonator: {} }; s.run(0.6); expect(s.said).toEqual([]); s.run(0.2); expect(s.said).toEqual(['HOLD GAS']); s.c.quiet(); expect(s.hud.over).toBeNull(); });
  test('FIRE: only while the button has the rockets on it and something is marked; gone with the mark, and never again after the first shot', () => {
    const s = coach(false, ['gas', 'turbo'], 1); s.g.save.d.tutorial = ALL; s.g.input.drive.throttle = 1; const W: any = (s.g.weapons = { target: null, look: () => ({ shots: 4 }) }); s.run(5); expect(s.said).toEqual([]); W.target = { v: {} }; s.g.powerups.held = () => ({ id: 'snowplow' }); s.run(2); expect(s.said, 'a plough is loaded').toEqual([]); s.g.powerups.held = () => null; s.g.powerups.active = () => ({ info: { id: 'ballpain' }, left: 9 }); s.run(2); expect(s.said, 'the next press lets go of the ball').toEqual([]); s.g.powerups.active = () => ({ info: { id: 'snowplow' }, left: 6 });
    s.run(0.2); expect(s.hud.over, 'a plough that runs takes no press').toBe('A CAR IS MARKED: TAP FIRE'); W.target = null; s.run(0.4); expect(s.hud.over, 'the mark has gone').toBeNull(); s.run(9); W.target = { house: 1 }; s.run(0.5); expect(s.hud.over).toBe('IT IS MARKED: TAP FIRE'); s.c.shot = true; s.run(1); expect(s.hud.over).toBeNull(); expect(s.g.save.d.words).toContain('fire'); s.run(20); expect(s.said.length).toBe(2);
  });
  test('the orange diamond and the yellow band: one line each, with a moment and a half of way to the thing, a frame round it, gone with it', () => {
    const old = () => { const s = coach(false, ['gas', 'turbo', 'fire'], 6); s.g.save.d.tutorial = ALL; s.g.input.drive.throttle = 1; return s; }, s = old(), T: any = { id: 5, wrecked: false, def: { id: 'tanker', half: { x: 1, y: 1.6, z: 5 } }, pos: { x: 3, y: 0, z: 40 }, paint: 0 }, H: any = { id: 1, stage: 0, pos: { x: -6, y: 0, z: 50 }, hx: 6, hz: 4.5 }; s.g.vehicles.list = [T]; s.g.houses = { list: [H] }; s.run(8); expect(s.said, 'behind the car').toEqual([]);
    let wall = false; s.g.physics = { ray: () => (wall ? { dist: 9 } : null) }; T.pos.z = -50; s.run(1); expect(s.said, '50 m at 40 m/s are 1.25 s').toEqual([]); T.pos.z = -70; s.g.modes.view.turn = { dist: 100, angle: 1.5 }; s.run(2); expect(s.said, 'a corner first').toEqual([]); wall = true; s.run(0.5); s.g.modes.view.turn = { dist: 300, angle: 1.5 }; s.run(2); expect(s.said, 'behind a wall').toEqual([]); wall = false; expect(s.c.frame).toBeNull(); s.run(1); expect(s.hud.now).toBe('ORANGE DIAMOND: IT BLOWS UP'); expect(s.c.frame.pos).toMatchObject({ x: 3, z: -70 }); T.pos.x = 4; s.run(0.05); expect(s.c.frame.pos.x, 'the frame drives with it').toBe(4); s.run(9); expect(s.said).toHaveLength(1); expect(s.g.save.d.words).toContain('diamond');
    s.run(8); H.pos.z = -70; s.run(1); expect(s.hud.now).toBe('YELLOW BAND: THIS HOUSE CAN FALL'); s.hud.calling = true; s.run(0.1); expect(s.c.frame, 'no frame without its words').toBeNull(); s.hud.calling = false; s.run(1); H.stage = 2; s.run(0.05); expect(s.hud.now, 'it fell').toBeNull(); expect(s.g.save.d.words).not.toContain('band'); H.stage = 0; s.run(30); expect(s.g.save.d.words).toContain('band');
    const n = old(); n.g.houses = { list: [{ ...H, pos: { x: -6, y: 0, z: -70 } }] }; n.g.vehicles.list = []; n.run(8); expect(n.hud.now).toMatch(/BAND/); n.g.modes.view.turn = { dist: 50, angle: 1.5 }; n.run(0.05); expect(n.hud.now, 'the corner').toBeNull(); const first = old(); first.g.save.d.stats.runs = 0; first.g.vehicles.list = [{ ...T, wrecked: false, pos: { x: 0, y: 0, z: -70 } }]; first.run(20); expect(first.said).toEqual([]);
    for (const how of ['arena', 'crash'] as const) { const q = old(); q.g.vehicles.list = [{ ...T, wrecked: false, pos: { x: 0, y: 0, z: -70 } }]; if (how === 'arena') q.g.modes.view.mode = 'arena'; else q.g.modes.view.crash = { phase: 'crash', detonator: { ready: true } }; q.run(12); expect(q.said.join(), how).not.toMatch(/DIAMOND/); }
  });
  test('everything that wears the orange diamond can start the line about it', () => { expect([...ORANGE].sort()).toEqual([...BOOM_TYPES].sort()); });
  test('a hint leaves with the thing it talks about, and stands still under a call-out', () => {
    const s = coach(true, [], 2); s.g.save.d.tutorial = ALL & ~(1 << 5) & ~(1 << 12); s.hud.pink = true; s.run(1); expect(s.hud.now).toMatch(/PINK/); s.hud.pink = false; s.run(0.05); expect(s.hud.now).toBeNull(); s.run(9);
    const v = { wrecked: false, pos: { x: 0, y: 0, z: -25 } }; s.g.rivals.list.push({ vehicle: v }); s.hud.calling = true; s.run(3); expect(s.hud.now, 'a call-out is up').toBeNull(); s.hud.calling = false; s.run(0.2); expect(s.hud.now).toMatch(/LIGHTS/); s.hud.calling = true; s.run(12); expect(s.hud.now, 'its time stands still').toMatch(/LIGHTS/); s.hud.calling = false; v.pos.z = -48; s.run(0.05); expect(s.hud.now).toMatch(/LIGHTS/); v.pos.z = -53; s.run(0.05); expect(s.hud.now).toBeNull();
  });
});
