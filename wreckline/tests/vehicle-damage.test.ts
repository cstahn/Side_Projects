import { describe, expect, test } from 'vitest';
import { DENT_RING, LID, lidOpen, PART, stepParts } from '../src/vehicle/damage';
import { PartState } from '../src/core/types';
import { count, drive, lab, step } from '../tools/telemetry/harness';
import type { Car } from '../src/vehicle/sim';

describe('damage on cars', () => {
  const front = { x: 0.2, y: 0.5, z: -2.3 }, back = { x: 0, y: 0, z: 1 };
  test('front hits hang the bumper, then drop it, open the hood, crack the glass, and record dents', async () => {
    const L = await lab(), v = L.car; L.vs.damage(v, front, back, 1.0); expect(v.rig.dentCount).toBe(1); const d = v.rig.dents[0]; expect(d.z).toBeLessThan(-2); expect(d.dz).toBeCloseTo(1); expect(d.depth).toBeGreaterThan(0.1); expect(v.parts[PART.bumperF]).toBe(PartState.Loose); expect(v.parts[PART.bumperR]).toBe(PartState.Solid);
    step(L, 30); expect(v.rig.hinge[PART.bumperF]).toBeGreaterThan(0.05); for (let i = 0; i < 3; i++) { L.vs.damage(v, front, back, 1.2); step(L, 20); } expect(v.parts[PART.bumperF]).toBe(PartState.Gone); expect(v.parts[PART.hood]).toBeGreaterThan(0); expect(count(L, 'partGone')).toBeGreaterThan(0); expect(count(L, 'glass')).toBeGreaterThan(0); const e = L.log.find((x) => x.k === 'partGone' && x.e.part === PART.bumperF)!.e; expect(e.pos.z).toBeLessThan(-1.5); expect(v.health).toBeGreaterThan(0.1); expect(v.wrecked).toBe(false);
  });
  test('side hits take the mirror and shake the door on that side only', async () => {
    const L = await lab(), v = L.car; L.vs.damage(v, { x: 0.95, y: 0.7, z: 0.1 }, { x: -1, y: 0, z: 0 }, 1.4); expect(v.parts[PART.mirrorR]).toBe(PartState.Gone); expect(v.parts[PART.doorR]).toBe(PartState.Loose); expect(v.parts[PART.mirrorL]).toBe(PartState.Solid); expect(v.parts[PART.doorL]).toBe(PartState.Solid);
  });
  test('the hood flies open at speed and then off', async () => {
    const L = await lab(), v = L.car; L.vs.place(v, { x: 0, y: 0, z: 0 }, 0, 50, true); v.wear[PART.hood] = 0.5; L.vs.damage(v, front, back, 0.5); expect(v.parts[PART.hood]).toBe(PartState.Loose); drive(v, { throttle: 1 }); let open = 0; step(L, 400, () => { open = Math.max(open, v.rig.hinge[PART.hood]); }); expect(open).toBeGreaterThan(0.7); expect(open).toBeLessThan(1); /* never upright in front of the player's eyes */ expect(v.parts[PART.hood]).toBe(PartState.Gone);
  });
  test('no loose lid hides the road from the driver, in any car; on a wreck both stand open', async () => {
    for (const id of ['rivet', 'vesper', 'switchblade', 'meter', 'tusk']) {
      const L = await lab({ car: id }), v = L.car, LIDS = [PART.hood, PART.trunk]; const flap = (n: number) => { let seen = 0, swing = 0; for (let i = 0; i < n; i++) { v.joltY = i % 40 < 6 ? 30 : 0; stepParts(v, 1 / 60, { events: L.g.events, rng: L.g.rng } as never); for (const p of LIDS) { seen = Math.max(seen, lidOpen(v, p)); swing = Math.max(swing, v.rig.hinge[p]); } } return { seen, swing }; };
      const loose = () => { for (const p of LIDS) { v.parts[p] = PartState.Loose; v.hingeVel[p] = 9; } }; loose(); const driving = flap(240); expect(driving.swing, id).toBeGreaterThan(LID * 1.5); expect(driving.seen, id).toBeLessThanOrEqual(LID); expect(driving.seen, `${id}: it still flaps`).toBeGreaterThan(LID * 0.5);
      loose(); v.wrecked = true; const wreck = flap(120); expect(wreck.seen, id).toBeGreaterThan(1); expect(wreck.seen).toBe(wreck.swing);
    }
  });
  test('wheels may wobble while driving but only wrecks lose them', async () => {
    const L = await lab(), v = L.car, hit = () => { for (let i = 0; i < 12; i++) L.vs.damage(v, { x: -0.95, y: 0.4, z: -1.5 }, { x: 1, y: 0, z: 0 }, 2); }; hit(); expect(v.parts[PART.wheelFL]).toBe(PartState.Loose); expect(v.wrecked).toBe(false); L.vs.wreck(v, 0, 'wall', 2); hit(); expect(v.parts[PART.wheelFL]).toBe(PartState.Gone); step(L, 60);
  });
  test('a battered car still goes: at most 12% slower, nearly straight, never dies from damage alone', async () => {
    const run = async (hurt: boolean) => { const L = await lab(), v = L.car; if (hurt) for (let i = 0; i < 40; i++) L.vs.damage(v, { x: 0.9, y: 0.5, z: -2.2 }, { x: -0.4, y: 0, z: 1 }, 2); drive(v, { throttle: 1 }); step(L, 900); return { sp: v.speed, h: v.health, x: Math.abs(v.pos.x), w: v.wrecked }; };
    const a = await run(false), b = await run(true); expect(b.w).toBe(false); expect(b.h).toBeLessThan(0.3); expect(b.sp / a.sp).toBeGreaterThan(0.875); expect(b.sp).toBeLessThan(a.sp);
  }, 30_000);
  test('the dent ring wraps, pods come back clean from the pool', async () => {
    const L = await lab(), v = L.car; for (let i = 0; i < DENT_RING + 5; i++) L.vs.damage(v, front, back, 0.6); expect(v.rig.dentCount).toBe(DENT_RING + 5); expect(v.rig.dents.length).toBe(DENT_RING);
    const c = L.vs.spawn('sedan', 'traffic', { x: 20, y: 0, z: 0 }, 0) as Car; L.vs.wreck(c, 1, 'ram', 2); step(L, 10); L.vs.despawn(c); expect(L.vs.list.includes(c)).toBe(false); const d = L.vs.spawn('sedan', 'traffic', { x: 25, y: 0, z: 0 }, 0) as Car; expect(d).toBe(c); expect([d.wrecked, d.loose, d.health, d.rig.dentCount, d.instigator]).toEqual([false, false, 1, 0, 0]); expect(d.parts.every((p) => p === 0)).toBe(true); step(L, 30); expect(d.up.y).toBeGreaterThan(0.99);
  });
  test('things a model does not have are never lost', async () => { const L = await lab(), b = L.vs.spawn('bus', 'traffic', { x: 20, y: 0, z: 0 }, 0) as Car; for (let i = 0; i < 20; i++) L.vs.damage(b, { x: 20.3, y: 1, z: -5 }, back, 3); expect(b.parts[PART.hood]).toBe(0); expect(b.parts[PART.doorL]).toBe(0); expect(b.parts[PART.bumperF]).toBe(PartState.Gone); });
});
