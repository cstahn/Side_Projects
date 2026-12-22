import { describe, expect, test } from 'vitest';
import * as M from '../tools/telemetry/measure';
import { box, count, drive, lab, step } from '../tools/telemetry/harness';
import type { Car } from '../src/vehicle/sim';

const T = 60_000;

describe('walls', () => {
  test('shallow: scrape and slide along, never stick', async () => {
    for (const sp of [20, 40, 58]) for (const d of [10, 20]) {
      const w = await M.wallGlance('rivet', d, sp); expect(w.wrecked, `${d}@${sp}`).toBe(false); expect(w.keep).toBeGreaterThan(0.8); expect(w.end).toBeGreaterThan(0.85); expect(w.along).toBeLessThan(30); expect(w.up).toBeGreaterThan(0.98); expect(w.maxX).toBeLessThan(10); expect(w.impacts + w.scrapes).toBeGreaterThan(0);
    }
  }, T);
  test('medium: hurts but goes on. Steep and fast: wreck', async () => {
    const m = await M.wallGlance('rivet', 40, 40); expect(m.wrecked).toBe(false); expect(m.keep).toBeGreaterThan(0.45); expect(m.keep).toBeLessThan(0.9); expect(m.health).toBeLessThan(0.95);
    for (const [d, sp] of [[70, 40], [90, 40], [70, 58], [90, 80]]) { const w = await M.wallGlance('rivet', d, sp); expect(w.wrecked, `${d}@${sp}`).toBe(true); expect(w.maxX).toBeLessThan(10.2); }
    expect((await M.wallGlance('rivet', 90, 18)).wrecked).toBe(false); expect((await M.wallGlance('ballast', 70, 40)).wrecked).toBe(false); expect((await M.wallGlance('vesper', 45, 45)).wrecked).toBe(true);
  }, T);
  test('walls made of triangles count too', async () => {
    const L = await lab(), v = L.car, R = L.p.R; const c = L.p.world.createCollider(R.ColliderDesc.trimesh(new Float32Array([10, -1, 50, 10, 6, 50, 10, -1, -300, 10, 6, -300]), new Uint32Array([0, 1, 2, 2, 1, 3]), R.TriMeshFlags.FIX_INTERNAL_EDGES).setCollisionGroups(L.p.groups(1, 0xffff))); L.p.tag(c, { kind: 'world', surface: 'wall' }); L.p.step(1 / 60);
    L.vs.place(v, { x: 4, y: 0, z: 0 }, -0.35, 40, true); drive(v, { throttle: 1 }); step(L, 90); expect(count(L, 'impact')).toBeGreaterThan(0); expect(v.pos.x).toBeLessThan(10); expect(v.speed).toBeGreaterThan(30);
  }, T);
});

describe('traffic', () => {
  test('rear-ending a slower sedan at 40 m/s: it flies, you barely notice, you get the credit', async () => {
    const s = await M.shunt(); expect(s.hit).toBe(true); expect(s.me).toBe(false); expect(s.loss).toBeLessThan(4); expect(s.them).toBe(true); expect(s.by).toBe(1); expect(s.cause).toBe('ram'); expect(s.high).toBeGreaterThan(0.5); expect(s.spin).toBeGreaterThan(2); expect(s.force).toBeGreaterThan(1);
    const heavyHit = await M.shunt('tusk'), lightHit = await M.shunt('pico'); expect(heavyHit.loss).toBeLessThan(lightHit.loss);
  }, T);
  test('a gentle nudge does not wreck it', async () => { const s = await M.shunt('rivet', 12, 10); expect(s.them).toBe(false); expect(s.me).toBe(false); }, T);
  test('head-on with a sedan hurts, with a heavy it wrecks you', async () => {
    for (const sp of [36, 37, 38, 39, 41, 43]) expect((await M.shunt('rivet', sp, 15, 'sedan', true)).loss, `${sp} m/s`).toBeGreaterThan(9); // whatever way the noses meet
    const s = await M.shunt('rivet', 40, 15, 'sedan', true); expect(s.me).toBe(false); expect(s.loss).toBeGreaterThan(8); expect(s.them).toBe(true);
    for (const id of ['mixer', 'tanker', 'bus']) expect((await M.shunt('rivet', 40, 12, id, true)).me, id).toBe(true);
    expect((await M.shunt('ballast', 40, 12, 'mixer', true)).me).toBe(false);
  }, T);
  test('credit travels down a chain for 8 seconds', async () => {
    const L = await lab(), v = L.car; L.vs.place(v, { x: 0, y: 0, z: 0 }, 0, 55, true); const a = L.vs.spawn('sedan', 'traffic', { x: 0, y: 0, z: -12 }, 0, { speed: 8 }) as Car, more: Car[] = [];
    for (let i = 0; i < 9; i++) more.push(L.vs.spawn('hatch', 'traffic', { x: (i % 3 - 1) * 2.6, y: 0, z: -34 - Math.floor(i / 3) * 9 }, 1.57) as Car); drive(v, { brake: 1 }); step(L, 300);
    expect(a.wrecked).toBe(true); const second = L.log.filter((x) => x.k === 'impact' && x.e.b && x.e.a !== v && x.e.b !== v && x.e.instigator === 1); expect(second.length).toBeGreaterThan(0); const w = L.log.filter((x) => x.k === 'wreck' && x.e.by === 1); expect(w.length).toBeGreaterThan(1); expect(w.some((x) => x.e.cause === 'pileup')).toBe(true);
    const far = L.vs.spawn('sedan', 'traffic', { x: 200, y: 0, z: 0 }, 0) as Car; L.vs.credit(far, 1); expect(far.instigator).toBe(1); expect(far.instigatorUntil).toBeCloseTo(L.g.time.now + 8, 3);
  }, T);
  test('a live pod obeys its input, a loose one does not', async () => {
    const L = await lab(); L.vs.place(L.car, { x: 80, y: 0, z: 0 }, 0, 0, true); const c = L.vs.spawn('bus', 'traffic', { x: 0, y: 0, z: 0 }, 0, { speed: 10 }) as Car; drive(c, { throttle: 0.5 }); step(L, 120); expect(c.speed).toBeGreaterThan(8); expect(Math.abs(c.pos.x)).toBeLessThan(0.3); drive(c, { brake: 1 }); step(L, 90); expect(c.speed).toBeLessThan(1.5); drive(c, { throttle: 1 }); step(L, 60); expect(c.speed).toBeGreaterThan(1.5); c.loose = true; step(L, 240); expect(c.speed).toBeLessThan(0.5);
  }, T);
  test('25 loose cars settle and sleep', async () => { const p = await M.pile(); expect(p.ok).toBe(true); expect(p.asleep).toBe(25); expect(p.settled).toBeLessThan(9); expect(p.low).toBeGreaterThan(-0.6); }, T);
  test('wrecks falling from 60 and 150 m in every attitude never pass through a thin floor', async () => { for (const h of [60, 150]) { const d = await M.drops(h); expect(d.ok).toBe(true); expect(d.low).toBeGreaterThan(-0.8); expect(d.resting).toBeLessThan(6); } }, T);
});

describe('the player wreck', () => {
  test('aftertouch steers it a long way either side', async () => {
    const end = async (steer: number) => { const L = await lab(), v = L.car; L.vs.place(v, { x: 0, y: 0, z: 0 }, 0, 35, true); L.vs.wreck(v, 0, 'wall', 1.5); L.vs.kick(v, { x: 0, y: 7 * v.h.mass, z: 0 }); drive(v, { throttle: 1, steer }); step(L, 90); return v; };
    const l = await end(-1), n = await end(0), r = await end(1); expect(r.pos.x - n.pos.x).toBeGreaterThan(12); expect(n.pos.x - l.pos.x).toBeGreaterThan(12); expect(n.speed).toBeLessThan(40);
  }, T);
  test('wrecking a rival with your wreck is a payback', async () => {
    const L = await lab(), v = L.car; L.vs.place(v, { x: 0, y: 0, z: 0 }, 0, 40, true); L.vs.wreck(v, 0, 'wall', 1.5); const r = L.vs.spawn('rivet', 'rival', { x: 0.4, y: 0, z: -20 }, 0, { id: 2, speed: 12 }) as Car; drive(r, { throttle: 0.4 }); step(L, 150); const w = L.log.find((x) => x.k === 'wreck' && x.e.victim === r); expect(w?.e.cause).toBe('payback'); expect(w?.e.by).toBe(1);
  }, T);
  test('wreck() twice counts once', async () => { const L = await lab(); L.vs.wreck(L.car, 2, 'ram', 1); L.vs.wreck(L.car, 3, 'ram', 1); expect(count(L, 'wreck')).toBe(1); expect(L.car.wrecked).toBe(true); step(L, 30); }, T);
});

describe('set pieces and props', () => {
  test('driving into a standing one is a wall hit, reported once', async () => {
    for (const ref of [{ kind: 'setpiece', id: 'crane', instigator: 0 }, { kind: 'prop', index: 3 }] as const) {
      const L = await lab(), v = L.car, c = box(L, 0, 2, -30, 4, 2, 1); L.p.tag(c, { ...ref } as any); L.vs.place(v, { x: 0, y: 0, z: 0 }, 0, 18, true); drive(v, { throttle: 0.3 }); step(L, 95, () => count(L, 'impact') > 0); step(L, 3); expect(count(L, 'impact')).toBe(1); expect(v.wrecked).toBe(false);
    }
  }, T);
  test('being hit by a flying one wrecks you, credit to whoever dropped it', async () => {
    const L = await lab(), v = L.car, R = L.p.R; L.vs.place(v, { x: 0, y: 0, z: 0 }, 0, 0, true); const b = L.p.world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(-12, 1.2, 0).setLinvel(45, 0, 0)), c = L.p.world.createCollider(R.ColliderDesc.ball(1).setMass(4000).setCollisionGroups(L.p.groups(16, 0xffff)).setActiveEvents(R.ActiveEvents.COLLISION_EVENTS), b); L.p.tag(c, { kind: 'setpiece', id: 'ball', instigator: 2 });
    step(L, 40); expect(v.wrecked).toBe(true); const w = L.log.find((x) => x.k === 'wreck')!; expect(w.e.cause).toBe('setpiece'); expect(w.e.by).toBe(2);
  }, T);
});

describe('racers', () => {
  test('a side shove moves a rival sideways without spinning it, and slamming it into a wall wrecks it for you', async () => {
    const L = await lab(), v = L.car; box(L, 14, 4, -200, 1, 5, 600); L.vs.place(v, { x: 6, y: 0, z: 0 }, 0, 45, true); const r = L.vs.spawn('rivet', 'rival', { x: 9.4, y: 0, z: -0.5 }, 0, { id: 2, speed: 45 }) as Car; drive(r, { throttle: 0.8 }); drive(v, { throttle: 0.9, steer: 0.9 });
    step(L, 40); expect(count(L, 'impact')).toBeGreaterThan(0); expect(Math.abs(r.up.y)).toBeGreaterThan(0.9); expect(r.instigator).toBe(1);
  }, T);
  test('explosions throw and wreck, with credit', async () => {
    const L = await lab(), c = L.vs.spawn('sedan', 'traffic', { x: 5, y: 0, z: 0 }, 0) as Car; L.vs.place(L.car, { x: 90, y: 0, z: 0 }, 0, 0, true); L.p.explode({ x: 0, y: 0.5, z: 0 }, 18, 20, 1); step(L, 20); expect(c.wrecked).toBe(true); expect(c.pos.y).toBeGreaterThan(0.3); expect(L.log.find((x) => x.k === 'wreck')?.e.by).toBe(1);
  }, T);
  test('slipstream helps whoever is behind', async () => {
    const L = await lab(), v = L.car; L.vs.place(v, { x: 0, y: 0, z: 0 }, 0, 55, true); const r = L.vs.spawn('vesper', 'rival', { x: 0, y: 0, z: -14 }, 0, { id: 2, speed: 56 }) as Car; drive(r, { throttle: 0.88 }); drive(v, { throttle: 1 }); step(L, 240); expect(v.draft).toBeGreaterThan(0.2); expect(v.speed).toBeGreaterThan(57.5);
  }, T);
});
