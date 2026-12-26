/** Every mode has its own physics (src/vehicle/feel.ts): the same car, the same hit, the same corner, measured in each. And nothing of a mode is left when it is over. */
import { afterAll, describe, expect, test } from 'vitest';
import * as M from '../tools/telemetry/measure';
import * as T from '../tools/telemetry/modes';
import { count, drive, lab, play, step } from '../tools/telemetry/harness';
import { DEFS } from '../src/vehicle/defs';
import { FEEL, type Feel } from '../src/vehicle/feel';
import type { Car } from '../src/vehicle/sim';
import { rig, type Rig } from './modes-kit';

const SLOW = 170_000, KMH = 3.6, { under } = T;

describe('crash: what gets hit flies', () => {
  test('higher, longer, further than in any other mode', async () => {
    const of = async (m: T.ModeKey, side: boolean) => under(m, () => T.launch('rivet', 40, side)); for (const side of [false, true]) {
      const c = await of('crash', side); for (const m of ['roam', 'race', 'arena'] as const) { const o = await of(m, side); expect(c.high, `${m} height`).toBeGreaterThan(o.high * 1.4); expect(c.time, `${m} tumbling`).toBeGreaterThan(o.time * 1.2); expect(c.turns, m).toBeGreaterThan(o.turns * 1.3); expect(c.far, m).toBeGreaterThan(o.far * 1.25); expect(o.high, m).toBeGreaterThan(2); }
      expect(c.high).toBeLessThan(16); expect(c.time).toBeLessThan(11);                                       // still a car crash, not a space programme
    }
  }, SLOW);
  test('Midnight Rush lies in between: more fun to hit things than in the open city, but the show is at the crash sites', async () => { const [o, r, c] = [await under('roam', () => T.launch('rivet', 40)), await under('rush', () => T.launch('rivet', 40)), await under('crash', () => T.launch('rivet', 40))]; expect(r.high).toBeGreaterThan(o.high * 1.2); expect(c.high).toBeGreaterThan(r.high * 1.15); expect(c.time).toBeGreaterThan(r.time * 1.1); }, SLOW);
  test('the run-up is the plain car, so the sites drive as they were built', async () => { expect(FEEL.crash.car).toEqual({}); const a = await under('plain', () => M.straight()), b = await under('crash', () => M.straight()); expect(b.t100).toBe(a.t100); expect(b.top).toBe(a.top); const j = await under('plain', () => T.leap()), k = await under('crash', () => T.leap()); expect(k.far).toBeCloseTo(j.far, 3); }, SLOW);
});

describe('race: grip, speed, and knocks that cost a moment', () => {
  test('fastest and tightest of all', async () => {
    const R = await under('race', async () => ({ s: await M.straight(), t: await M.turning('rivet', 150), d: await M.drift('rivet', 40, 0.75, 2.5) })); for (const m of ['roam', 'arena', 'crash'] as const) {
      const o = await under(m, async () => ({ s: await M.straight(), t: await M.turning('rivet', 150), d: await M.drift('rivet', 40, 0.75, 2.5) })); expect(R.s.top, m).toBeGreaterThan(o.s.top * 1.03); expect(R.s.boost, m).toBeGreaterThan(o.s.boost * 1.03); expect(R.t.radius, m).toBeLessThan(o.t.radius * 0.9); expect(R.d.s2, `${m}: out of a drift`).toBeGreaterThan(o.d.s2 * 1.05); expect(R.d.radius, m).toBeLessThan(o.d.radius * 0.93);
    }
  }, SLOW);
  test('a street corner at racing speed, with good technique: 160 km/h in a drift, clearly more than by grip alone', async () => { const g = await under('race', () => T.street('rivet')), d = await under('race', () => T.street('rivet', true)); expect(d.entry * KMH).toBeGreaterThan(160); expect(d.exit * KMH).toBeGreaterThan(180); expect(g.entry * KMH).toBeGreaterThan(130); expect(d.entry).toBeGreaterThan(g.entry * 1.1); }, SLOW);
  test('every racer\'s car gets round a street corner', async () => { for (const car of ['pico', 'tusk', 'vesper', 'dunerat', 'ballast']) expect((await under('race', () => T.street(car, true))).entry * KMH, car).toBeGreaterThan(135); }, SLOW);
  test('small hits: less speed lost, less damage', async () => {
    const f = async () => ({ w: await M.wallGlance('rivet', 25, 45), s: await M.shunt('rivet', 55, 15) }), r = await under('race', f), o = await under('roam', f); expect(r.w.keep).toBeGreaterThan(o.w.keep); expect(r.w.health).toBeGreaterThan(o.w.health); expect(r.s.loss).toBeLessThan(o.s.loss * 0.9); expect(r.s.health).toBeGreaterThan(o.s.health);
  }, SLOW);
  test('it lands straight', async () => { const r = await under('race', () => T.leap()), p = await under('plain', () => T.leap()); expect(r.yaw).toBeLessThan(p.yaw * 0.75); expect(r.wrecked).toBe(false); }, SLOW);
});

test('duel: a hot rod. Off the line and out of a drift like nothing else, and still a car for a thumb', async () => {
  const f = async () => ({ s: await M.straight(), t: await M.turning('rivet', 150), d: await M.drift('rivet', 40, 0.75, 2.5), g: await T.street('rivet') }), d = await under('duel', f), r = await under('race', f), o = await under('roam', f);
  expect(d.s.t100).toBeLessThan(r.s.t100 * 0.88); expect(d.s.squat).toBeGreaterThan(r.s.squat * 1.3); expect(d.d.s2).toBeGreaterThan(r.d.s2 * 1.05); expect(d.t.radius).toBeLessThan(o.t.radius * 0.9); expect(d.g.entry).toBeGreaterThan(o.g.entry * 1.05); expect(d.s.dive).toBeGreaterThan(-10);
}, SLOW);
test('Midnight Rush: hardly slowed by what it hits, and the tail comes sooner', async () => { const f = async () => ({ s: await M.shunt('rivet', 55, 15), d: await M.drift('rivet', 32, 0.75, 1.2) }), r = await under('rush', f), o = await under('roam', f); expect(r.s.loss).toBeLessThan(o.s.loss * 0.75); expect(r.d.t30).toBeLessThan(o.d.t30 * 0.9); expect(r.d.s2).toBeGreaterThan(o.d.s2 * 1.05); }, SLOW);

describe('arena: a demolition derby', () => {
  test('heavier, slower, stronger, more sideways, and quick in reverse', async () => {
    const f = async () => ({ s: await M.straight(), t: await M.turning('rivet', 150), d: await M.drift('rivet', 40, 0.75, 2.5) }), a = await under('arena', f), o = await under('roam', f); expect(a.s.top).toBeLessThan(o.s.top * 0.8); expect(a.s.t100).toBeLessThan(o.s.t100 * 0.9); expect(a.t.radius).toBeGreaterThan(o.t.radius * 1.1); expect(a.d.avg).toBeGreaterThan(o.d.avg + 4); expect(-a.s.rev).toBeGreaterThan(-o.s.rev * 1.4);
    const L = await lab(); play(L, 'arena'); step(L, 2); expect(L.car.body.mass()).toBeCloseTo(DEFS.rivet.handling.mass * 1.35, 0);
  }, SLOW);
  test('damage adds up: three to six good hits, where elsewhere the same hits never wreck anybody', async () => {
    const hits = async (m: T.ModeKey, v: number) => (await under(m, () => T.hitsToWreck(v))).n; for (const [v, lo, hi] of [[16, 4, 6], [22, 2, 4]]) { const n = await hits('arena', v); expect(n, `${v} m/s`).toBeGreaterThanOrEqual(lo); expect(n, `${v} m/s`).toBeLessThanOrEqual(hi); } for (const m of ['roam', 'race'] as const) expect(await hits(m, 16), m).toBe(Infinity);
    expect(await hits('arena', 7), 'nudges').toBeGreaterThan(8);
  }, SLOW);
  test('tail first is the clever way: fewer hits, and they cost less', async () => {
    const nose = await under('arena', () => T.hitsToWreck(16)), tail = await under('arena', () => T.hitsToWreck(16, true)); expect(tail.n).toBeLessThan(nose.n); expect(1 - tail.me).toBeLessThan((1 - nose.me) * 0.4); const back = await under('arena', () => T.hitsToWreck(16, false, 'rivet', 'tail')), front = await under('arena', () => T.hitsToWreck(16, false, 'rivet', 'nose')); expect(back.n).toBeGreaterThan(front.n);
  }, SLOW);
  test('nose first with a run-up is no suicide: whole, you survive ramming anybody, at any speed, and it costs less than a slow shove would', async () => {
    const ram = async (victim: string, speed: number, head: number) => under('arena', async () => { const L = await lab(), v = L.car, o = L.vs.spawn(victim, 'rival', { x: 0, y: 0, z: -12 }, head, { id: 2 }) as Car; L.vs.place(v, { x: 0, y: 0, z: 0 }, 0, speed, true); drive(v, { throttle: 1 }); step(L, 50); expect(count(L, 'impact'), `${victim} hit`).toBeGreaterThan(0); return { me: v.wrecked ? 0 : v.health, them: o.wrecked ? 0 : o.health }; });
    for (const victim of ['rivet', 'tusk', 'ballast']) for (const head of [Math.PI / 2, 0, Math.PI]) { const r = await ram(victim, 38, head); expect(r.me, `${victim} at 137 km/h, ${head}`).toBeGreaterThan(0.6); expect(r.them, victim).toBeLessThan(r.me); }
    const slow = await ram('rivet', 9, Math.PI / 2), fast = await ram('rivet', 24, Math.PI / 2); expect((1 - fast.me) / 24).toBeLessThan((1 - slow.me) / 9); expect(fast.them).toBeLessThan(slow.them - 0.1);
  }, SLOW);
  test('among racers a bank van is a big car and not a wall: a few hits with a full run-up wreck it too', async () => { const n = (await under('arena', () => T.hitsToWreck(33, false, 'ballast'))).n; expect(n).toBeGreaterThan(2); expect(n).toBeLessThan(8); expect((await under('race', () => T.hitsToWreck(33, false, 'ballast'))).n).toBe(Infinity); }, SLOW);
  test('a broken nose costs speed, loose wheels cost grip; in a race they do not', async () => {
    const top = async (m: T.ModeKey, broken: boolean) => under(m, async () => { const L = await lab(), v = L.car; if (broken) for (let i = 0; i < 4; i++) L.vs.damage(v, { x: 0.2, y: 0.5, z: -2.3 }, { x: 0, y: 0, z: 1 }, 2); v.health = 1; drive(v, { throttle: 1 }); step(L, 600); return v.speed; });
    expect((await top('arena', true)) / (await top('arena', false))).toBeLessThan(0.85); expect((await top('race', true)) / (await top('race', false))).toBeGreaterThan(0.98);
  }, SLOW);
});

describe('the arena by thumb', () => {
  const fight = async (seed: number) => { const r = await rig(seed), g = r.g; r.input.override = null; r.start('arena', 'arena-bowl'); expect(r.until(() => r.modes.view.phase === 'play', 14)).toBe(true); (g.vehicles as unknown as { autoReset: boolean }).autoReset = false; const O = (r.modes as any).rules.arena.bowl.oval as { x: number; z: number; rx: number; rz: number }, y = g.vehicles.player.pos.y; for (const [i, q] of g.rivals.list.entries()) { g.vehicles.place(q.vehicle, { x: O.x + (i % 2 ? 1 : -1) * O.rx * 0.8, y, z: O.z + (i - 2.5) * 9 }, 0, 0, true); (q as any).step = () => { Object.assign(q.vehicle.input, { steer: 0, throttle: 0, brake: 0, drift: false, boost: false }); }; } return { r, g, O, y, v: g.vehicles.player as Car }; };
  test('aim once: with the thumb held over, brakes, standstill and reverse all turn the car the same way', async () => {
    const { r, g, O, y, v } = await fight(4); for (const side of [1, -1]) {
      g.vehicles.place(v, { x: O.x, y, z: O.z - 26 }, 0, 15, true); const I = r.input.drive; r.drive(() => Object.assign(I, { steer: side * 0.9, throttle: 0, brake: 1, drift: false, boost: false, pitch: 0 })); let back = 0, last = Math.atan2(-v.fwd.x, -v.fwd.z), sum = 0, against = 0; const w: number[] = [];
      r.until(() => { const h = Math.atan2(-v.fwd.x, -v.fwd.z), d = Math.atan2(Math.sin(h - last), Math.cos(h - last)); last = h; sum += d; if (d * side > 0 && v.grounded) /* in the air behind the bank, which it backs into at the end, nobody steers */ against += Math.abs(d); if (v.fwdSpeed < -5) back++; w.push(d); return w.length > 200; }, 4);
      expect(back, 'it does reverse').toBeGreaterThan(40); expect(-sum * side, 'right is clockwise, left is the other way').toBeGreaterThan(0.5); expect(against, 'and never the other way in between').toBeLessThan(0.02);
    } r.drive(null);
  }, SLOW);
  test('thumb in the middle, with Automatic driving: the tail finds whoever is behind (by hand nothing does, see hands-on.test.ts)', async () => {
    const { r, g, O, y, v } = await fight(5); r.g.settings.v.autoDrive = true; const o = g.rivals.list[0].vehicle; for (const x of [-4.5, 0, 4.5]) { g.vehicles.place(o, { x: O.x + x, y, z: O.z - 9 }, Math.PI / 2, 0, true); g.vehicles.place(v, { x: O.x, y, z: O.z - 29 }, 0, 5, true); let hit = 0; const off = g.events.on('impact', (e) => { if (e.a === v && e.b === o) hit = e.speed; }) as unknown as () => void; r.drive(() => Object.assign(r.input.drive, { steer: 0, throttle: 0, brake: 1, drift: false, boost: false, pitch: 0 })); r.until(() => hit > 0, 3.5); off?.(); expect(hit, `${x} m to the side`).toBeGreaterThan(8); } r.drive(null);
  }, SLOW);
  test('a beginner is told once what the brake is for, when somebody sits right behind, and never again after doing it', async () => {
    const { r, g, O, y, v } = await fight(8), o = g.rivals.list[0].vehicle, tip = 'HOLD BRAKE: RAM THEM TAIL FIRST', I = r.input.drive; (r.modes as any).rules.arena.knows = false; r.modes.view.timeUsed = 9; g.vehicles.place(o, { x: O.x, y, z: O.z - 12 }, Math.PI / 2, 0, true); g.vehicles.place(v, { x: O.x, y, z: O.z - 26 }, 0, 0, true); r.drive(() => Object.assign(I, { steer: 0, throttle: 0, brake: 0, drift: false, boost: false, pitch: 0 }));
    r.secs(0.4); expect(r.hints).toContain(tip); r.drive(() => Object.assign(I, { steer: 0, throttle: 0, brake: 1, drift: false, boost: false, pitch: 0 })); r.secs(1.2); expect(r.hints.at(-1)).toBe(null); const n = r.hints.length; r.secs(3); expect(r.hints.slice(n)).not.toContain(tip); r.drive(null);
  }, SLOW);
  test('the bank is a wall for heavy cars, not a ramp: flat out against it nobody flies over the stands or lands on the roof', async () => {
    const { r, g, O, y, v } = await fight(6); for (const h of [0, 0.7, 1.57, 2.4]) { g.vehicles.place(v, { x: O.x, y, z: O.z }, h, 38, true); v.boost = 1; r.drive(() => Object.assign(r.input.drive, { steer: 0, throttle: 1, brake: 0, drift: false, boost: true, pitch: 0 })); let high = 0; r.until(() => { high = Math.max(high, v.pos.y - y); return false; }, 5); expect(v.wrecked).toBe(false); expect(high, `heading ${h}`).toBeLessThan(10); expect(v.up.y, `heading ${h}: on its wheels, on the floor or on the slope`).toBeGreaterThan(0.35); } r.drive(null);
  }, SLOW);
});

test('no two modes feel alike: the same car, the same five seconds', async () => {
  const five = async () => { const s = await M.straight(), t = await M.turning('rivet', 100), l = await M.laneChange('rivet', 45), d = await M.drift('rivet', 32, 0.75, 1.2), p = await T.leap(), h = await T.launch('rivet', 34, true, [1, 2, 3, 4]); return [s.t100 / 0.25, (s.boost * KMH) / 14, s.squat / 0.5, t.lean / 0.8, t.radius / 4, l.t / 0.15, d.t30 / 0.05, (d.s2 * KMH) / 12, p.air / 0.2, h.high / 0.8]; }; // each number in steps a player notices
  const all: [T.ModeKey, number[]][] = []; for (const m of ['roam', 'rush', 'race', 'duel', 'arena', 'crash'] as const) all.push([m, await under(m, five)]); for (let i = 0; i < all.length; i++) for (let k = i + 1; k < all.length; k++) { const n = all[i][1].filter((x, q) => Math.abs(x - all[k][1][q]) >= 1).length; expect(n, `${all[i][0]} and ${all[k][0]}: ${all[i][1].map((x) => x.toFixed(1))} / ${all[k][1].map((x) => x.toFixed(1))}`).toBeGreaterThanOrEqual(3); }
}, SLOW);

describe('open world: big floaty jumps that can be steered', () => {
  test('longer in the air, nose back on the flight path', async () => { const r = await under('roam', () => T.leap()), p = await under('plain', () => T.leap()), q = await under('race', () => T.leap()); expect(r.air).toBeGreaterThan(p.air * 1.12); expect(r.air).toBeGreaterThan(q.air * 1.1); expect(r.over).toBeGreaterThan(p.over * 1.12); expect(r.yaw).toBeLessThan(p.yaw * 0.85); expect(r.wrecked).toBe(false); }, SLOW);
  test('the stick moves the landing by several metres', async () => {
    const land = async (steer: number) => under('roam', async () => { const L = await lab(), v = L.car; L.vs.autoReset = false; L.vs.place(v, { x: 0, y: 0, z: 0 }, 0, 45, true); v.body.setLinvel({ x: 0, y: 14, z: -45 }, true); drive(v, { throttle: 1 }); let air = 0, x = 0; step(L, 200, (i) => { drive(v, { throttle: 1, steer: i < 45 ? steer : 0 }); if (i > 5 && !v.grounded) air = i; const down = i > 20 && v.grounded > 0; if (down) x = v.pos.x; return down; }); return { x, air, up: v.up.y, slip: Math.abs(v.driftAngle) }; });
    const l = await land(-1), r = await land(1), n = await land(0); expect(Math.abs(n.x)).toBeLessThan(0.5); expect(r.x).toBeGreaterThan(3); expect(l.x).toBeCloseTo(-r.x, 0); expect(r.up).toBeGreaterThan(0.9);
  }, SLOW);
});

test('power-ups multiply on top, whichever comes first, and neither spoils the other', async () => {
  const L = await lab(), v = L.car, kg = DEFS.rivet.handling.mass; play(L, 'arena'); v.mods.mass = 3; v.mods.gravity = 0.5; v.mods.scale = 2; step(L, 3); expect(v.body.mass()).toBeCloseTo(kg * 1.35 * 3, 0); expect(v.body.gravityScale()).toBeCloseTo(0.5, 4); expect(v.scaleNow).toBe(2);
  play(L, 'roam'); step(L, 3); expect(v.body.mass()).toBeCloseTo(kg * 3, 0); expect(v.scaleNow).toBe(2); v.body.setTranslation({ x: 0, y: 30, z: 0 }, true); step(L, 8); expect(v.body.gravityScale()).toBeCloseTo(0.5 * FEEL.roam.float, 4);
  v.mods.mass = v.mods.gravity = v.mods.scale = 1; step(L, 2); expect(v.body.mass()).toBeCloseTo(kg, 0); expect(v.body.gravityScale()).toBeCloseTo(FEEL.roam.float, 4); play(L, 'crash'); step(L, 2); expect(v.body.gravityScale()).toBe(1); L.vs.wreck(v, 0, 'wall', 1); v.mods.gravity = 0.5; step(L, 2); expect(v.body.gravityScale()).toBeCloseTo(0.5 * FEEL.crash.gravity, 4);
});

describe('in the real modes', () => {
  const car = (r: Rig) => r.g.vehicles.player as Car, before = { ...DEFS.rivet.handling };
  /** Every racer on the road drives under this profile, sheet and body; traffic keeps its own sheet. */
  const holds = (r: Rig, f: Feel, why: string) => { r.frame(2); for (const v of r.g.vehicles.list as readonly Car[]) { expect(v.feel.name, `${why}: ${v.kind} ${v.def.id}`).toBe(f.name); if (v.kind === 'traffic') { expect(v.def, why).toBe(DEFS[v.def.id]); continue; } const s = DEFS[v.def.id].handling; for (const k of Object.keys(s) as (keyof typeof s)[]) { expect(v.def.handling[k], `${why}: ${k}`).toBeCloseTo(s[k] * (f.car[k] ?? 1) * (v.kind === 'rival' ? f.rival[k] ?? 1 : 1), 6); expect(v.h[k]).toBe(v.def.handling[k]); } expect(v.body.mass()).toBeCloseTo(s.mass * (f.car.mass ?? 1), 0); } };
  const go = (r: Rig) => { expect(r.until(() => r.modes.view.phase === 'play', 14)).toBe(true); };
  afterAll(async () => { (await rig(1)).menu(); });
  test('started, restarted, quit, finished: each mode has its own, and the open city is the open city again', async () => {
    const r = await rig(3); r.input.override = { steer: 0, throttle: 0, brake: 0, drift: false, boost: false, pitch: 0 } as never; r.menu(); holds(r, FEEL.roam, 'menu');
    r.start('race', 'race-glass'); holds(r, FEEL.race, 'grid'); go(r); r.secs(1); holds(r, FEEL.race, 'race'); r.start('race', 'race-glass'); holds(r, FEEL.race, 'restarted'); r.menu(); holds(r, FEEL.roam, 'quit');
    r.start('arena', 'arena-bowl'); go(r); r.secs(1); holds(r, FEEL.arena, 'arena'); r.modes.driveOn(); holds(r, FEEL.roam, 'out of the arena into the city'); r.start('roam', 'rush'); holds(r, FEEL.rush, 'midnight rush'); r.start('arena', 'arena-bowl'); go(r); r.modes.flag(); holds(r, FEEL.arena, 'waving'); expect(r.until(() => !r.g.playing, 12)).toBe(true); holds(r, FEEL.roam, 'results');
    r.start('race', 'duel-nana'); go(r); holds(r, FEEL.duel, 'duel'); r.modes.driveOn(); holds(r, FEEL.roam, 'back from the duel'); expect({ ...car(r).def, handling: 0 }).toEqual({ ...DEFS.rivet, handling: 0 }); expect(DEFS.rivet.handling, 'the original is never touched').toEqual(before);
  }, SLOW);
  test('a crash site entered from the open city: crash rules there, open world on the way in and out, and after a retry, a restart and a quit', async () => {
    const r = await rig(5), C = () => r.modes.view.crash!; r.input.override = { steer: 0, throttle: 0, brake: 0, drift: false, boost: false, pitch: 0 } as never; r.start('roam', 'free'); r.secs(0.5); holds(r, FEEL.roam, 'free roam'); r.start('pileup', 'crash'); holds(r, FEEL.roam, 'looking for a site'); expect(C().phase).toBe('cruise');
    const s = C().sites.find((q) => q.id === 'four-way')!; r.g.vehicles.place(car(r), s.pos, 0, 3, true); r.frame(4); expect(C().phase).toBe('arrive'); holds(r, FEEL.roam, 'at the ring'); r.input.press('confirm'); r.frame(3); expect(C().phase).toBe('guide'); holds(r, FEEL.crash, 'guide'); r.secs(0.5); r.input.press('confirm'); r.frame(3); expect(C().phase).toBe('launch'); holds(r, FEEL.crash, 'run-up');
    r.input.override = { steer: 0, throttle: 1, brake: 0, drift: false, boost: true, pitch: 0 } as never; expect(r.until(() => C().phase === 'crash', 14)).toBe(true); r.frame(3); expect(car(r).body.gravityScale()).toBeCloseTo(FEEL.crash.gravity, 4); r.secs(1.6); r.input.press('confirm'); expect(r.until(() => C().phase === 'bill', 20), 'ENTER in a crash is FINISH: the rest runs by, then the bill').toBe(true); holds(r, FEEL.crash, 'bill'); expect(r.until(() => C().phase === 'done', 16)).toBe(true); r.input.press('reset'); r.frame(30); expect(C().phase).toBe('launch'); expect(car(r).body.gravityScale()).toBe(1); holds(r, FEEL.crash, 'again');
    r.input.press('back'); r.frame(30); expect(C()?.phase ?? 'none').not.toBe('launch'); holds(r, FEEL.roam, 'driving on'); r.start('pileup', 'crash-four-way'); r.frame(3); holds(r, FEEL.crash, 'straight to the site'); r.menu(); holds(r, FEEL.roam, 'quit in the middle'); r.start('race', 'race-glass'); holds(r, FEEL.race, 'and a race after that');
  }, SLOW);
  test('30, 60 or 120 pictures a second: the same drive ends in the same place, crash included', async () => {
    const r = await rig(9), go60 = (mode: 'roam' | 'race' | 'arena', id: string, hz: number) => {
      r.input.override = null; r.start(mode, id); go(r); r.g.rivals.clear(); (r.rivals as any).visitors = 0; r.g.traffic.density = 0; r.modes.live = false; r.g.traffic.setEnabled(false); const V = r.g.vehicles; for (const v of [...V.list]) if (v !== V.player) V.despawn(v); r.g.settings.v.slowmo = false; r.warp.cancel(); r.frame(4); V.player.boost = 1;
      const S = { x: -161.85, z: 12.13, dx: -0.99248, dz: 0.12237 }, H = Math.atan2(-S.dx, -S.dz); let k = 0; V.place(V.player, { x: S.x, y: 0.1, z: S.z }, H, 20, true); const q = V.spawn('sedan', 'traffic', { x: S.x + S.dx * 90, y: 0.1, z: S.z + S.dz * 90 }, H, { speed: 0 }); r.g.rng.seed(5); const at: number[] = [];
      r.drive(() => { const s = k / 60; if (k === 150 || k === 300) at.push(V.player.pos.x, V.player.pos.z, V.player.speed, q.pos.x, q.pos.y); k++; Object.assign(r.input.drive, { steer: s > 1.6 && s < 1.9 ? 0.4 : s >= 1.9 && s < 2.1 ? -0.4 : s > 3 && s < 3.6 ? 1 : 0, throttle: 1, brake: 0, drift: s > 3 && s < 3.3, boost: s < 1, pitch: 0 }); }); for (let i = 0; i < 2000 && at.length < 10; i++) r.frame(1, 1 / hz); r.drive(null); return at.map((x) => +x.toFixed(4));
    };
    for (const [m, id] of [['roam', 'free'], ['race', 'race-glass'], ['arena', 'arena-bowl']] as const) { const a = go60(m, id, 60); expect(a.length).toBe(10); expect(go60(m, id, 30), `${m} at 30`).toEqual(a); expect(go60(m, id, 120), `${m} at 120`).toEqual(a); }
  }, SLOW);
  test('a car that is spawned, swapped or taken from the pool gets the profile of the moment', async () => {
    const r = await rig(7), V = r.g.vehicles; r.start('arena', 'arena-bowl'); go(r); const a = V.spawn('tusk', 'rival', { x: 0, y: 60, z: 0 }, 0, { id: 77 }) as Car; expect(a.feel).toBe(FEEL.arena); V.despawn(a); r.start('roam', 'free'); r.frame(2); const b = V.spawn('tusk', 'rival', { x: 0, y: 60, z: 0 }, 0, { id: 78 }) as Car; expect(b.feel).toBe(FEEL.roam); expect(b.body.mass()).toBeCloseTo(DEFS.tusk.handling.mass, 0); V.despawn(b); V.setPlayerCar('pico'); holds(r, FEEL.roam, 'another car'); V.setPlayerCar('rivet');
  }, SLOW);
});
