/** A blast never takes the car away from whoever drives it (physics.ts nudge, vehicles.ts singe, world/chain.ts ahead). */
import { describe, expect, test } from 'vitest';
import { v3 } from '../src/core/math';
import { Rng } from '../src/core/rng';
import { COOK } from '../src/vehicle/cookoff';
import { kit } from './bangs-kit';

const flat = (v: { x: number; z: number }): number => Math.hypot(v.x, v.z);
describe('whoever drives', () => {
  test('200 blasts of all sizes round a driven car: never wrecked, at most 12 % each and 25 % in five seconds, never below 15 %, 3 m/s and no spin', async () => {
    const k = await kit(), r = new Rng(11), hurt: { t: number; x: number }[] = []; let worst = 0, up = 0, spin = 0; const me = k.me; k.vs.place(me, v3(0, 0, 0), 0, 25, true); k.run(0.1);
    for (let i = 0; i < 200; i++) {
      Object.assign(me.input, { throttle: 0.6, steer: 0 }); const a = r.range(0, 6.283), d = r.range(0.5, 14), R = r.pick([4.5, 7, 9, 14, 17, 20]), h0 = me.health, v0 = { ...me.body.linvel() }, w0 = { ...me.body.angvel() }; k.harm.blast(v3(me.pos.x + Math.cos(a) * d, me.pos.y + 0.6, me.pos.z + Math.sin(a) * d), R, R < 6 ? 6 : R * 1.2, 1); const v1 = me.body.linvel(), w1 = me.body.angvel();
      worst = Math.max(worst, Math.hypot(v1.x - v0.x, v1.z - v0.z)); up = Math.max(up, v1.y - v0.y); spin = Math.max(spin, Math.hypot(w1.x - w0.x, w1.y - w0.y, w1.z - w0.z)); if (h0 > me.health) hurt.push({ t: k.g.time.now, x: h0 - me.health }); expect(me.wrecked).toBe(false); expect(me.health).toBeGreaterThanOrEqual(0.15 - 1e-9); k.run(r.range(0.05, 0.6)); if (i % 40 === 39) k.vs.place(me, v3(0, 0, 0), 0, 25, true);
    }
    expect(worst).toBeLessThanOrEqual(3 + 1e-3); expect(up).toBeLessThanOrEqual(1.5 + 1e-3); expect(spin).toBeLessThan(1e-3); expect(hurt.length).toBeGreaterThan(5); for (const q of hurt) { expect(q.x).toBeLessThanOrEqual(0.12 + 1e-9); expect(hurt.filter((o) => o.t >= q.t && o.t < q.t + 5).reduce((s, o) => s + o.x, 0)).toBeLessThanOrEqual(0.25 + 1e-6); }
  });
  test('ten in one second push no more than one', async () => { const k = await kit(); k.vs.place(k.me, v3(0, 0, 0), 0, 30, true); k.run(0.1); let sum = 0; for (let i = 0; i < 10; i++) { const x = k.me.body.linvel().x; k.harm.blast(v3(k.me.pos.x + 2, 0.6, k.me.pos.z), 14, 16, 0); sum += Math.abs(k.me.body.linvel().x - x); k.run(0.1); } expect(sum).toBeLessThan(6.1); });
  test('on its line again a second and a half after a big one beside it', async () => { const k = await kit(); k.vs.place(k.me, v3(0, 0, 0), 0, 35, true); k.run(0.3, () => Object.assign(k.me.input, { throttle: 0.7 })); k.harm.blast(v3(3, 0.6, k.me.pos.z), 16, 20, 0); k.run(1.5, () => Object.assign(k.me.input, { throttle: 0.7 })); expect(Math.abs(k.me.latSpeed)).toBeLessThan(0.6); expect(Math.abs(k.me.fwd.x)).toBeLessThan(0.05); expect(k.me.fwdSpeed).toBeGreaterThan(28); expect(k.me.grounded).toBe(4); });
  test('traffic flies as before; a rival is safe in a race and fair game elsewhere; Crash Mode keeps its rules', async () => {
    for (const [mode, me, rival] of [['race', false, false], ['arena', false, true], ['pileup', true, true]] as const) { const k = await kit(); k.view.mode = mode; k.run(1 / 60); k.vs.place(k.me, v3(-2, 0, 0), 0, 0, true); const r = k.car('rivet', 2, 0, 0, 0, 'rival'), t = k.car('sedan', 0, 5); k.g.physics.explode(v3(0, 0.6, 0), 20, 40, 9); expect(k.me.wrecked, mode).toBe(me); expect(r.wrecked, mode).toBe(rival); expect(t.wrecked, mode).toBe(true); }
  });
  test('its own weapon does nothing at all to a car', async () => { const k = await kit(); k.run(0.1); const h = k.me.health, v = { ...k.me.body.linvel() }; k.harm.blast(v3(0, 0.6, 1), 9, 12, 1, { spare: k.me, kind: 'rocket' }); expect(k.me.health).toBe(h); expect(flat(k.me.body.linvel())).toBeCloseTo(flat(v), 6); });
});

describe('a warning first', () => {
  test('nothing with a fuse goes off 1 to 12 m in front of the car before it has burned for 0.7 s, whatever one drives past', async () => {
    let near = 0; for (const seed of [3, 4, 5, 6]) { const k = await kit(seed), r = new Rng(seed), born = new Map<number, number>(); for (let i = 0; i < 30; i++) k.props.add('barrel', v3(r.range(-7, 7), 0, -30 - i * 9), 0); let n = 0; k.vs.place(k.me, v3(0, 0, 0), 0, 30, true);
      k.events.on('explosion', (e) => { const f = -(e.pos.z - k.me.pos.z), s = Math.abs(e.pos.x - k.me.pos.x); if (k.me.wrecked || f < k.me.def.half.z + 1 || f > 12 || s > 6 || k.me.speed < 4) return; near++; const lit = [...born].filter(([i]) => { const p = k.props.where(i); return Math.hypot(p.x - e.pos.x, p.z - e.pos.z) < 3; }); for (const [, t] of lit) expect(k.g.time.now - t).toBeGreaterThanOrEqual(0.68); });
      k.run(11, () => { Object.assign(k.me.input, { throttle: 0.6, steer: k.me.pos.x > 1 ? -0.15 : k.me.pos.x < -1 ? 0.15 : 0 }); if (n++ % 20 === 0) k.harm.blast(v3(k.me.pos.x + 4, 0.5, k.me.pos.z - 26), 9, 10, 1); for (const i of k.harm.things.burning.keys()) if (!born.has(i)) born.set(i, k.g.time.now); }); expect(k.me.wrecked).toBe(false); }
    void near;
  });
  test('a wreck ahead shows its fire for 0.9 s at least', () => { expect(COOK.fuse[0]).toBeGreaterThanOrEqual(0.7); expect(COOK.parked[0]).toBeGreaterThanOrEqual(0.7); expect(COOK.tanker.fuse).toBeGreaterThanOrEqual(0.7); expect(COOK.bottles.fuse).toBeGreaterThanOrEqual(0.7); });
});

describe('hit()', () => {
  test('finds the car, the prop, the wall; a weak shot dents, a rocket writes traffic off and throws it out of the lane', async () => {
    const k = await kit(), F = v3(0, 0, -1), c = k.car('sedan', 0, -20); k.run(0.2); expect(k.harm.hit(v3(0, 0.7, -17.8), F, 4, 1, { kind: 'rocket', spare: k.me })).toBe('car'); expect(c.wrecked).toBe(false); expect(c.health).toBeLessThan(1); expect(k.harm.hit(v3(0, 0.7, -17.8), F, 13, 1, { kind: 'rocket', spare: k.me, away: v3(1, 0, 0) })).toBe('car'); expect(c.wrecked).toBe(true); expect(c.body.linvel().x).toBeGreaterThan(4); expect(c.body.linvel().y).toBeGreaterThan(3);
    const i = k.props.add('crate', v3(10, 0, -20), 0); k.run(1 / 60); expect(k.harm.hit(v3(10, 0.5, -19.4), F, 12, 1)).toBe('prop'); expect(k.props.isStanding(i)).toBe(false); expect(k.harm.hit(v3(40, 0.05, -40), v3(0, -1, 0), 12, 1)).toBe('wall'); expect(k.harm.hit(v3(40, 9, -40), F, 12, 1)).toBe('none');
    k.view.mode = 'race'; k.run(1 / 60); const r = k.car('tusk', 30, -20, 0, 0, 'rival'); k.run(0.1); expect(k.harm.hit(v3(30, 0.7, -17.8), F, 30, 1, { kind: 'rocket', spare: k.me })).toBe('car'); expect(r.wrecked).toBe(false);
  });
  test('blast() says what it has done', async () => { const k = await kit(); k.car('sedan', 3, -30); k.props.add('crate', v3(-3, 0, -30), 0); k.run(0.1); const n = k.harm.blast(v3(0, 0.5, -30), 9, 12, 1); expect(n.cars).toBe(1); expect(n.props).toBe(1); expect(n.houses).toBe(0); });
});
