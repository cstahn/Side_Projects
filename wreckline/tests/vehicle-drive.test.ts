/** How the cars drive. Numbers come from tools/telemetry/measure.ts; see `node tools/telemetry/run.mjs compare` for the full sheet. */
import { describe, expect, test } from 'vitest';
import { DEFS, HERO_IDS, HEAVY_IDS, TRAFFIC_IDS, GEOM } from '../src/vehicle/defs';
import * as M from '../tools/telemetry/measure';
import { count, drive, finite, lab, step, velHeading, wrap } from '../tools/telemetry/harness';
import type { Car } from '../src/vehicle/sim';

const T = 60_000;

describe('RIVET hits its targets', () => {
  test('0-100 in 2.3 s, top 64, boost 88, brakes, reverses, squats and dives', async () => {
    const s = await M.straight();
    expect(s.t100).toBeGreaterThan(2.05); expect(s.t100).toBeLessThan(2.6);
    expect(s.top).toBeGreaterThan(62); expect(s.top).toBeLessThan(65.5);
    expect(s.boost).toBeGreaterThan(85); expect(s.boost).toBeLessThan(90);
    expect(s.brakeDist).toBeLessThan(80); expect(s.rev).toBeLessThan(-8);
    expect(s.squat).toBeGreaterThan(1); expect(s.squat).toBeLessThan(6); expect(s.dive).toBeLessThan(-2); expect(s.dive).toBeGreaterThan(-9);
    expect(Math.abs(s.y)).toBeLessThan(0.05);
  }, T);
  test('turning circle grows with speed, the body leans, all wheels hold', async () => {
    const a = await M.turning('rivet', 60), b = await M.turning('rivet', 120), c = await M.turning('rivet', 200);
    expect(a.radius).toBeGreaterThan(9); expect(a.radius).toBeLessThan(16);
    expect(b.radius).toBeGreaterThan(33); expect(b.radius).toBeLessThan(54);
    expect(c.radius).toBeGreaterThan(84); expect(c.radius).toBeLessThan(138);
    for (const t of [a, b, c]) { expect(t.lean).toBeGreaterThan(2.5); expect(t.lean).toBeLessThan(9); expect(t.drifted).toBe(false); }
    const wet = await M.turning('rivet', 120, 0.6); expect(wet.radius).toBeGreaterThan(b.radius * 1.3);
  }, T);
  test('changes lanes at 200 km/h in about a second, without a swing', async () => { for (const c of ['rivet', 'vesper', 'tusk']) { const l = await M.laneChange(c), k = c === 'tusk' ? 1.75 : 1.45; expect(l.t, c).toBeGreaterThan(0.4); expect(l.t, c).toBeLessThan(k); expect(l.over, c).toBeLessThan(0.6); expect(l.drifted).toBe(false); } }, T);
  test('nitro in races: hold burns, let go stops and saves the rest, BRAKE stops it at once; a third lasts 2.4 s; the slipstream loads a free burst', async () => {
    const L = await lab(), v = L.car; L.vs.place(v, { x: 0, y: 0, z: 0 }, 0, 40, true); v.shotMode = true; v.boost = 1; drive(v, { throttle: 1, boost: true }); step(L, 60); expect(v.boosting).toBe(true); expect(v.boost).toBeCloseTo(1 - 1 / 7.2, 2); step(L, 84); expect(v.boost).toBeCloseTo(2 / 3, 2); expect(v.speed).toBeGreaterThan(70);
    drive(v, { throttle: 1 }); step(L, 4); expect(v.boosting).toBe(false); const left = v.boost; step(L, 60); expect(v.boost).toBe(left); expect(v.shotsFired).toBe(1); drive(v, { throttle: 1, boost: true }); step(L, 6); expect(v.boosting).toBe(true); drive(v, { brake: 1, boost: true }); step(L, 4); expect(v.boosting).toBe(false); drive(v, { throttle: 1 }); step(L, 90);
    drive(v, { throttle: 1, boost: true }); step(L, 200); drive(v, { throttle: 1 }); step(L, 2); const o = L.vs.spawn('rivet', 'rival', { x: v.pos.x, y: 0, z: v.pos.z - 14 }, 0, { id: 7, speed: 45 }); L.vs.place(v, { x: v.pos.x, y: 0, z: v.pos.z }, 0, 45, true); drive(o, { throttle: 0.6 }); let ready = 0; step(L, 260, (i) => { const gap = v.pos.z - o.pos.z; drive(v, { throttle: gap > 13 ? 1 : 0.4 }); if (!ready && (v as Car).slipReady > 0) ready = (i + 1) / 60; return ready > 0; }); expect(ready).toBeGreaterThan(1.3); expect(ready).toBeLessThan(3); const bar = v.boost; drive(v, { throttle: 1, boost: true }); step(L, 2); expect(v.boosting).toBe(true); expect(v.boost).toBe(bar); expect(v.slipsUsed).toBe(1);
  }, T);
  test('drift holds 30 to 45 degrees, loses under 8% speed per second, the stick sets the angle, straightening ends it with a kick', async () => {
    const soft = await M.drift('rivet', 35, 0.4), mid = await M.drift('rivet', 35, 0.75), hard = await M.drift('rivet', 35, 1);
    for (const d of [soft, mid, hard]) { expect(d.still).toBe(true); expect(d.avg).toBeGreaterThan(29); expect(d.avg).toBeLessThan(48); expect(d.lossPerSec).toBeLessThan(0.08); expect(d.t30).toBeLessThan(0.55); expect(d.exitT).toBeGreaterThan(0); expect(d.exitT).toBeLessThan(0.9); expect(d.ends).toBe(1); expect(d.straightAfter).toBeLessThan(3); }
    expect(hard.avg - soft.avg).toBeGreaterThan(8); expect(hard.radius).toBeLessThan(soft.radius); expect(mid.s2).toBeGreaterThan(mid.s1 + 3);
    for (const sp of [22, 50]) { const d = await M.drift('rivet', sp, 0.75); expect(d.still).toBe(true); expect(d.lossPerSec).toBeLessThan(0.08); }
  }, T);
  test('takes a 90 degree city corner at 35 m/s with one light drift and no contact', async () => {
    const c = await M.corner('rivet', 35, true, 26); expect(c.out).toBe(true); expect(c.hits).toBe(0); expect(c.minS).toBeGreaterThan(30); expect(c.maxD).toBeGreaterThan(20); expect(c.maxD).toBeLessThan(52);
  }, T);
});

describe('every hero car', () => {
  test('has sane data, traffic too', () => {
    expect([...HERO_IDS]).toEqual(['rivet', 'pico', 'tusk', 'vesper', 'dunerat', 'ballast', 'switchblade', 'lastsupper', 'oldflame', 'meter', 'towtruck', 'highchair', 'nightbus', 'premium']);
    for (const id of [...HERO_IDS, ...TRAFFIC_IDS, ...HEAVY_IDS]) {
      const d = DEFS[id]; expect(d.id).toBe(id); expect(d.model).toBe(id); expect(d.handling.boostSpeed).toBeGreaterThanOrEqual(d.handling.topSpeed); expect(d.wheelbase).toBeCloseTo(GEOM[id].zR - GEOM[id].zF);
      expect(d.role).toBe((HERO_IDS as readonly string[]).includes(id) ? 'hero' : (HEAVY_IDS as readonly string[]).includes(id) ? 'heavy' : 'traffic'); expect(!!d.stats).toBe(d.role === 'hero');
    }
  });
  test('drives, drifts, turns and lands without trouble, and they differ', async () => {
    const top: number[] = [], t100: number[] = [], r120: number[] = [];
    for (const c of HERO_IDS) {
      const s = await M.straight(c), t = await M.turning(c, 120), d = await M.drift(c, 35, 0.75), j = await M.jump(c, 1.5), h = DEFS[c].handling;
      expect(s.top, c).toBeGreaterThan(h.topSpeed * 0.97); expect(s.boost, c).toBeGreaterThan(h.boostSpeed * 0.96); expect(s.t100, c).toBeGreaterThan(1.7); expect(s.t100, c).toBeLessThan(4);
      expect(t.lean, c).toBeLessThan(12); expect(d.still, c).toBe(true); expect(d.lossPerSec, c).toBeLessThan(0.08); expect(d.avg, c).toBeGreaterThan(28); expect(d.avg, c).toBeLessThan(54);
      expect(j.clean, c).toBe(true); expect(j.wrecked, c).toBe(false); expect(j.bounce, c).toBeLessThan(0.6); expect(j.minUp, c).toBeGreaterThan(0.9); expect(j.keep, c).toBeGreaterThan(0.75);
      top.push(s.top); t100.push(s.t100); r120.push(t.radius);
    }
    const spread = (a: number[]) => Math.max(...a) / Math.min(...a); expect(spread(top)).toBeGreaterThan(1.2); expect(spread(t100)).toBeGreaterThan(1.5); expect(spread(r120)).toBeGreaterThan(1.4);
    const i = (id: string) => HERO_IDS.indexOf(id as any); expect(Math.max(...top)).toBe(top[i('vesper')]); expect(Math.min(...r120)).toBe(r120[i('pico')]); expect(Math.max(...t100)).toBe(t100[i('premium')]);
  }, 120_000);
});

describe('ground and air', () => {
  test('1.5 s of air: one jumpStart, one clean landing, body squashes and does not bounce', async () => {
    const j = await M.jump(); expect(j.air).toBeGreaterThan(1.3); expect(j.jumps).toBe(1); expect(j.lands).toBe(1); expect(j.clean).toBe(true); expect(j.squash).toBeLessThan(-0.08); expect(j.squash).toBeGreaterThan(-0.4); expect(j.bounce).toBeLessThan(0.4); expect(j.keep).toBeGreaterThan(0.9);
  }, T);
  test('air control: steering yaws, pitch input pitches', async () => {
    const y = await M.jump('dunerat', 1.0, 40, { steer: 1 }), n = await M.jump('dunerat', 1.0, 40), r = await M.jump('ballast', 1.0, 40, { steer: 1 }); expect(y.spin!).toBeGreaterThan(n.spin! + 1); expect(y.spin!).toBeGreaterThan(r.spin! * 1.5);
  }, T);
  test('kerbs of 0.16 m at 60 m/s do not upset it', async () => {
    for (const [c, sp, deg] of [['rivet', 60, 90], ['rivet', 60, 30], ['rivet', 30, 15], ['pico', 55, 45], ['switchblade', 60, 30]] as const) { const k = await M.kerb(c, sp, deg); expect(k.wrecked).toBe(false); expect(k.keep).toBeGreaterThan(0.93); expect(k.yaw).toBeLessThan(4); expect(k.roll).toBeLessThan(8); expect(k.pitch).toBeLessThan(6); expect(k.hop).toBeLessThan(0.45); }
  }, T);
  test('ramps launch it nose level enough to land well', async () => {
    for (const [d, s] of [[10, 40], [15, 50], [20, 60], [25, 35]]) { const r = await M.ramp('rivet', d, s); expect(r.air!).toBeGreaterThan(0.6); expect(r.takeoff).toBeGreaterThan(s * 0.85); expect(r.clean).toBe(true); expect(r.wrecked).toBe(false); expect(r.up).toBeGreaterThan(0.97); expect(r.impacts).toBe(0); }
  }, T);
  test('holds its line on banks and stays parked on a slope', async () => {
    for (const d of [10, 25, 35]) { const b = await M.bank('rivet', d); expect(Math.abs(b.side)).toBeLessThan(1.2); expect(b.wheels).toBe(4); } expect(Math.abs((await M.bank('rivet', 25, 0)).side)).toBeLessThan(1);
  }, T);
  test('rolling hills made of triangle meshes: no snags, nothing falls through', async () => {
    for (const [c, sp] of [['rivet', 60], ['ballast', 45], ['switchblade', 60]] as const) { const h = await M.hills(c, sp); expect(h.worstStepLoss, c).toBeLessThan(c === 'switchblade' ? 3.5 : 1.5); /* the wedge flies over every second crest now and may land hard */ expect(h.below).toBeGreaterThan(-0.45); expect(h.impacts, c).toBeLessThanOrEqual(c === 'switchblade' ? 2 : 0); expect(h.wrecked).toBe(false); }
    const w = await M.hills('rivet', 80, 2, 1); expect(w.below).toBeGreaterThan(-0.5); expect(w.off).toBeLessThan(21);
  }, T);
});

describe('player tools', () => {
  test('boost drains, stops when empty, and says so', async () => {
    const L = await lab(), v = L.car; L.vs.place(v, { x: 0, y: 0, z: 0 }, 0, 30, true); v.boost = 0.5; drive(v, { throttle: 1, boost: true }); step(L, 30); expect(v.boosting).toBe(true); step(L, 200); expect(v.boosting).toBe(false); expect(v.boost).toBe(0); expect(count(L, 'boostStart')).toBe(1); expect(count(L, 'boostEnd')).toBe(1);
  }, T);
  test('three ways to use the brake: tap while steering drifts, braking first does not, the drift button is no brake', async () => {
    const L = await lab(), v = L.car; const go = (d: object, n: number) => { drive(v, d); step(L, n); }; L.vs.place(v, { x: 0, y: 0, z: 0 }, 0, 40, true); go({ throttle: 1, steer: 1 }, 14); go({ brake: 1, steer: 1 }, 5); expect(v.drifting).toBe(true);
    L.vs.place(v, { x: 0, y: 0, z: 0 }, 0, 40, true); go({ brake: 1 }, 20); go({ brake: 1, steer: 1 }, 20); expect(v.drifting).toBe(false); expect(v.speed).toBeLessThan(28);
    L.vs.place(v, { x: 0, y: 0, z: 0 }, 0, 40, true); go({ throttle: 1, steer: 1, drift: true }, 60); expect(v.drifting).toBe(true); go({ throttle: 1, drift: true }, 70); expect(v.drifting).toBe(false); const s = v.speed; go({ throttle: 1, drift: true }, 30); expect(v.speed).toBeGreaterThan(s);
    L.vs.place(v, { x: 0, y: 0, z: 0 }, 0, 40, true); go({ throttle: 1, drift: true }, 60); expect(v.speed, 'the drift button alone, wheel straight: the car rolls, it does not brake').toBeGreaterThan(34); expect(v.speed).toBeLessThan(40); go({ throttle: 1, steer: 1, drift: true }, 30); expect(v.drifting, 'and slides as soon as the wheel goes over').toBe(true);
  }, T);
  test('handbrake turn at town speed spins it round', async () => {
    const L = await lab(), v = L.car; L.vs.place(v, { x: 0, y: 0, z: 0 }, 0, 13, true); let a = 0, last = Math.atan2(-v.fwd.x, -v.fwd.z); drive(v, { throttle: 1, steer: 1, drift: true }); step(L, 75, () => { const h = Math.atan2(-v.fwd.x, -v.fwd.z); a += wrap(h - last); last = h; }); expect(a).toBeLessThan(-1.8);
  }, T);
  test('wedged against a wall with the gas on: free within 3 s, brake reverses', async () => {
    for (const [st, deg] of [[0, 90], [0.6, 90], [0, 60]]) { const w = await M.wedged('rivet', st, deg); expect(w.free).toBeGreaterThan(0); expect(w.free).toBeLessThan(3); expect(w.reversed).toBeGreaterThan(1.5); expect(w.wrecked).toBe(false); }
  }, T);
  test('flipped for 1.2 s: put back on its wheels, once', async () => {
    const L = await lab(), v = L.car; v.body.setTranslation({ x: 0, y: 1.6, z: 0 }, true); v.body.setRotation({ x: 0, y: 0, z: 1, w: 0 }, true); drive(v, { throttle: 1 }); step(L, 45); expect(count(L, 'playerReset')).toBe(0); step(L, 150);
    const r = L.log.filter((x) => x.k === 'playerReset'); expect(r.length).toBe(1); expect(r[0].e.instant).toBe(false); expect(v.up.y).toBeGreaterThan(0.95);
  }, T);
  test('place is an instant clean slate', async () => {
    const L = await lab(), v = L.car; L.vs.damage(v, { x: 0.5, y: 0.6, z: -2.2 }, { x: 0, y: 0, z: 1 }, 3); L.vs.wreck(v, 0, 'wall', 2); step(L, 30); const rep = v.rig.repaired; L.vs.place(v, { x: 30, y: 0, z: -9 }, 1, 25, true);
    expect([v.wrecked, v.health, v.speed, v.stun, v.rig.glass]).toEqual([false, 1, 25, 0, 0]); expect(v.parts.every((p) => p === 0)).toBe(true); expect(v.rig.repaired).toBeGreaterThan(rep); expect(v.prevPos.x).toBe(30); expect(wrap(velHeading(v) - 1)).toBeCloseTo(0, 5); step(L, 10); expect(v.grounded).toBe(4);
    expect(L.log.some((x) => x.k === 'playerReset' && x.e.instant === true)).toBe(true);
  }, T);
  test('swapping the car gives a new vehicle with the same id and place', async () => {
    const L = await lab(), old = L.vs.player, p = { ...old.pos }; L.vs.setPlayerCar('tusk', { paint: 0x123456 }); const v = L.vs.player as Car; expect(v).not.toBe(old); expect(v.id).toBe(1); expect(v.def.id).toBe('tusk'); expect(v.paint).toBe(0x123456); expect(L.vs.byId(1)).toBe(v); expect(L.vs.list.length).toBe(1); expect(Math.hypot(v.pos.x - p.x, v.pos.z - p.z)).toBeLessThan(0.01); drive(v, { throttle: 1 }); step(L, 60); expect(v.speed).toBeGreaterThan(6);
  }, T);
  test('power-up modifiers: giant, heavy, floaty', async () => {
    const L = await lab(), v = L.car; L.vs.place(v, { x: 0, y: 0, z: 0 }, 0, 20, true); drive(v, { throttle: 1 }); v.mods.scale = 2.4; v.mods.mass = 6; step(L, 120); expect(v.body.mass()).toBeCloseTo(1400 * 6, -1); expect(v.up.y).toBeGreaterThan(0.98); expect(Math.abs(v.pos.y)).toBeLessThan(0.15); expect(v.grounded).toBe(4);
    v.mods.scale = v.mods.mass = 1; step(L, 60); expect(v.body.mass()).toBeCloseTo(1400, -1); expect(v.grounded).toBe(4); v.mods.gravity = 0.3; L.vs.kick(v, { x: 0, y: 1400 * 8, z: 0 }); let t = 0; step(L, 400, () => { if (!v.grounded) t++; return t > 20 && !!v.grounded; }); expect(t / 60).toBeGreaterThan(2);
  }, T);
});

test('one fully simulated car costs under 0.12 ms of JS per step', async () => { const c = await M.cost(); expect(c.full).toBeLessThan(0.12); }, T);

test('two minutes of random driving: no NaN, no tunnelling, no falling through, never stuck', async () => {
  for (const [car, seed] of [['rivet', 1], ['switchblade', 5]] as const) { const s = await M.soak(car, 120, seed); expect(s.bad).toBe(0); expect(s.falls).toBe(0); expect(s.sunk).toBeLessThanOrEqual(1); expect(s.bottom).toBeGreaterThan(-3); expect(s.maxV).toBeLessThan(100); expect(s.stuckLong).toBeLessThan(4); }
}, 180_000);
void finite;

/** Steering help (Settings > Controls): what a thumb needs. Same car, same speeds, help off and on. */
describe('steering help', () => {
  /** The help works through the settings and the nearest lane, like in the game. The road runs along -Z. */
  const helped = async (on: number) => { const L = await lab(), g = L.g as any, lane = { id: 0 }; g.settings = { v: { steerHelp: !!on } }; g.world.nearestLane = () => ({ lane, s: 0, dist: 1 }); g.world.laneAt = (_l: unknown, _s: number, o: any) => { o.dir.x = 0; o.dir.y = 0; o.dir.z = -1; }; return L; };
  const turn = async (help: number, speed: number, how: 'steer' | 'drift') => {
    const L = await helped(help), v = L.car; (L.g as any).world.nearestLane = () => null; L.vs.place(v, { x: 0, y: 0, z: 0 }, 0, speed, true); let t = 0;
    step(L, 400, () => { const nose = Math.abs(wrap(Math.atan2(-v.fwd.x, -v.fwd.z))); if (nose < 1.3) { drive(v, how === 'drift' ? { throttle: 1, steer: 1, drift: true } : { throttle: 0, brake: 0.45, steer: 1 }); t++; return false; } drive(v, { throttle: 1 }); return false; });
    return { t: t / 60, side: Math.abs(v.pos.x), path: Math.abs(wrap(Math.atan2(-v.vel.x, -v.vel.z))) * 57.3, forward: -v.pos.z, speed: v.speed, drifting: v.drifting };
  };
  test('a drift let go at the new street really goes down the new street', async () => {
    for (const sp of [30, 42]) { const a = await turn(0, sp, 'drift'), b = await turn(1, sp, 'drift'); expect(b.path, `${sp}`).toBeGreaterThan(68); expect(b.path).toBeLessThan(112); expect(b.forward).toBeLessThan(a.forward * 0.75); expect(b.drifting).toBe(false); expect(b.speed).toBeGreaterThan(sp); }
  }, T);
  test('full lock turns tighter in town and just the same at motorway speed', async () => {
    const r = async (help: number, sp: number) => { const L = await helped(help), v = L.car; L.vs.place(v, { x: 0, y: 0, z: 0 }, 0, sp, true); let w = 0; step(L, 60, () => { drive(v, { throttle: 0.6, steer: 1 }); w = Math.abs(v.yawRate); return false; }); return w; };
    expect(await r(1, 32)).toBeGreaterThan((await r(0, 32)) * 1.25); expect(await r(1, 72)).toBeCloseTo(await r(0, 72), 1);
  }, T);
  test('hands off: lines up with the street, any steering switches that off', async () => {
    const L = await helped(1), v = L.car; L.vs.place(v, { x: 0, y: 0, z: 0 }, 0.4, 30, true); step(L, 90, () => { drive(v, { throttle: 0.5 }); return false; }); expect(Math.abs(wrap(Math.atan2(-v.fwd.x, -v.fwd.z)))).toBeLessThan(0.26) /* it also comes back to its lane */;
    L.vs.place(v, { x: 0, y: 0, z: 0 }, 0, 30, true); step(L, 60, () => { drive(v, { throttle: 0.5, steer: 0.5 }); return false; }); expect(Math.abs(wrap(Math.atan2(-v.fwd.x, -v.fwd.z)))).toBeGreaterThan(0.3);
  }, T);
});

test('sliding on the roof: back on its wheels after a good second, still moving, nothing repaired', async () => {
  const L = await lab(), v = L.car; L.vs.place(v, { x: 0, y: 0, z: 0 }, 0, 24, true); v.health = 0.6; v.body.setRotation({ x: 0, y: 0, z: 1, w: 0 }, true); v.body.setTranslation({ x: 0, y: 1.6, z: 0 }, true); v.body.setLinvel({ x: 0, y: 0, z: -24 }, true); drive(v, { throttle: 1 });
  let t = 0, back = 0; step(L, 240, () => { t++; if (!back && v.up.y > 0.9) back = t; return false; }); expect(back).toBeGreaterThan(50); expect(back).toBeLessThan(200); expect(v.up.y).toBeGreaterThan(0.9); expect(v.speed).toBeGreaterThan(5); expect(v.health).toBeLessThan(0.7);
}, T);
