/** TOTAL LOSS (src/score/insurance.ts) and the car that is sent when nobody is near (rescue.ts), in the real city: a wreck in Midnight Rush costs the multiplier, never the points, and pays for what was broken. */
import { describe, expect, test } from 'vitest';
import { rig } from './modes-kit';
import { CLAIM, claimOf, claimWord } from '../src/score/insurance';

const SLOW = 300_000, none = { cars: 0, rivals: 0, heavies: 0, things: 0 }, car = (value: number = CLAIM.price) => ({ def: { value } }) as never;
describe('what it pays', () => {
  test('faster, dearer, more broken, more spectacular: more. The same wall again: next to nothing', () => {
    const fast = claimOf(65, car(), { ...none, cars: 4 }, false); expect(claimOf(30, car(), { ...none, cars: 4 }, false)).toBeLessThan(fast); expect(claimOf(65, car(4000), { ...none, cars: 4 }, false)).toBeGreaterThan(fast); expect(claimOf(65, car(), { ...none, cars: 7 }, false)).toBeGreaterThan(fast); expect(claimOf(65, car(), { ...none, cars: 4 }, true)).toBeCloseTo(fast * CLAIM.show, -3); expect(claimOf(65, car(), none, false)).toBeLessThan(fast * 0.25);
    expect(claimOf(900, car(9e9), { cars: 99, rivals: 40, heavies: 40, things: 9999 }, true), 'one wreck is never the whole run').toBeLessThan(110_000); expect(new Set([5000, 20_000, 40_000, 80_000].map(claimWord)).size).toBe(4);
  });
});
describe('in the city', () => {
  const rush = async (seed: number) => { const r = await rig(seed); r.bot(null); r.start('roam', 'rush'); r.secs(1); const said: { sum: number }[] = [], off = r.g.events.on('insured', (e) => said.push(e)) as unknown as () => void; return { r, g: r.g, S: r.g.score as any, v: r.g.vehicles.player, said, off }; };
  test('the pot is kept, the multiplier is gone, the sum is paid once, on the road again within two seconds, and the next chain climbs faster', async () => {
    const { r, g, S, v, said, off } = await rush(3); for (const o of [...g.vehicles.list]) if (o !== v) g.vehicles.despawn(o); g.traffic.density = 0; S.action('air', 'TEST', 1000); S.action('smash', 'TEST', 1000); S.action('drift', 'TEST', 1000); const pot = Math.round(S.chain.pot), had = S.total; v.body.setLinvel({ x: 30, y: 0, z: 0 }, true); r.frame(1); let saved = false; const o1 = g.events.on('chainSaved', () => { saved = true; }) as unknown as () => void; g.vehicles.wreck(v, 0, 'wall', 2); let t = 0; expect(r.until(() => { t += 1 / 60; return !v.wrecked; }, 6)).toBe(true); r.frame(3); off?.(); o1?.();
    expect(t).toBeLessThan(3.1); expect(said.length).toBe(1); if (!saved) { /* a car that was sent may have saved it: then the multiplier is still there */ expect(S.total).toBe(had + said[0].sum + pot); expect(S.chain.active).toBe(false); } else expect(S.chain.mult).toBeGreaterThan(1); expect((S as any).c.quick).toBeGreaterThan(3); r.menu();
  }, SLOW);
  test('no car anywhere: one is sent, and it gets there', async () => {
    let sent = 0, got = 0; for (const seed of [2, 5, 9, 12]) { const { r, g, S, v, off } = await rush(seed); r.secs(1.5); for (const o of [...g.vehicles.list]) if (o !== v) g.vehicles.despawn(o); g.traffic.density = 0; for (const k of ['air', 'smash', 'drift', 'spin']) S.action(k, 'TEST', 500); v.body.setLinvel({ x: v.fwd.x * 12, y: 0, z: v.fwd.z * 12 }, true); r.frame(1); g.vehicles.wreck(v, 0, 'wall', 2); r.frame(4); if (S.offered) { sent++; expect(S.rescue.car, `seed ${seed}`).toBeTruthy(); let ok = false; const o2 = g.events.on('chainSaved', () => { ok = true; }) as unknown as () => void; r.until(() => !v.wrecked, 5); o2?.(); if (ok) got++; } off?.(); r.menu(); }
    console.log({ sent, got }); expect(sent).toBeGreaterThanOrEqual(3); expect(got / sent).toBeGreaterThanOrEqual(0.5);
  }, SLOW);
  test('DROP IT at 155 mph: it is down before the car has gone by, and pays what a charge is worth', async () => {
    const { r, g, S, v, off } = await rush(4), P = g.setpieces as any; off?.(); const c = P.find('crane'), at = c.info.pos; let gone = -1, d0 = 0, pay = 0; const o = g.events.on('setPieceLanded', (e) => { if (e.id === 'crane') gone = Math.hypot(v.pos.x - at.x, v.pos.z - at.z) * ((at.x - v.pos.x) * v.fwd.x + (at.z - v.pos.z) * v.fwd.z > 0 ? 1 : -1); }) as unknown as () => void, o2 = g.events.on('chainAction', (e) => { if (e.kind === 'setpiece') pay += e.points; }) as unknown as () => void;
    for (const far of [230, 180, 150, 125]) { P.restore(); for (const q of [...g.vehicles.list]) if (q !== v) g.vehicles.despawn(q); g.traffic.density = 0; g.vehicles.place(v, { x: at.x, y: at.y + 0.3, z: at.z + far }, 0, 69, true); S.addMayhem(3); gone = -99; pay = 0; let t = 0; const seen = r.until(() => { v.body.setLinvel({ x: 0, y: 0, z: -69 }, true); v.body.setTranslation({ x: at.x, y: at.y + 0.8, z: v.pos.z }, true); t += 1 / 60; if (P.armed?.id === 'crane') { d0 = v.pos.z - at.z; r.input.press('mayhem'); r.frame(2); return true; } return v.pos.z < at.z; }, 4); if (!P.find('crane').info.fired) { console.log(far, 'no sign', seen); continue; } r.until(() => { v.body.setLinvel({ x: 0, y: 0, z: -69 }, true); v.body.setTranslation({ x: at.x, y: at.y + 0.8, z: v.pos.z }, true); return gone > -99 || v.pos.z < at.z - 80; }, 6); console.log(far, 'pressed at', d0.toFixed(0), 'lands with', gone.toFixed(0), 'm to go, haste', c.haste.toFixed(2)); expect(gone, `from ${far} m`).toBeGreaterThan(-6); expect(pay).toBeGreaterThan(2500); } o?.(); o2?.(); r.menu();
  }, SLOW);
});
