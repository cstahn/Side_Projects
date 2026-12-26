/** The rivals' rockets (src/weapons/foes.ts): truce, warning, swerving, peace, and what a hit costs. */
import { describe, expect, test } from 'vitest';
import { FOE } from '../src/weapons/foes';
import { flat } from './powerups-rig';
import { arms, type Arms } from './weapons-kit';

/** A race: the player at 45 m/s, a rival 40 m behind at the same speed. */
async function chase(mode = 'race'): Promise<Arms & { him: any }> { const r = (await arms(45)) as Arms & { him: any }; Object.assign(r.view, { mode, timeUsed: 0, race: mode === 'race' ? { type: 'sprint', left: 5, checkpoints: [{ pos: { x: 0, y: 0, z: -90000 } }] } : null }); r.him = r.car('rivet', 'rival', 0, 340, 0, 45); r.cruise(r.him, 45); r.w.reset(); return r; }
/** The road is endless: everybody is put back together. */
const on = (r: Arms & { him: any }, s: number, each?: () => unknown): boolean => r.run(s, () => { r.view.timeUsed += 1 / 60; if (r.me.pos.z < -300) { const back = (v: any): void => { const t = v.body.translation(); v.body.setTranslation({ x: t.x, y: t.y, z: t.z + 600 }, true); }; if (!r.w.rockets.air.length) { back(r.me); back(r.him); } } const d = r.him.pos.z - r.me.pos.z; if (d > 60 || d < 25) { const t = r.me.body.translation(); r.him.body.setTranslation({ x: 0, y: t.y, z: t.z + 40 }, true); r.him.body.setLinvel(r.me.body.linvel(), true); } return each?.(); });
const warned = (r: Arms) => r.hints.filter(Boolean) as string[];

describe('fair play', () => {
  test('ten seconds of truce, then a warning 0.8 s before the shot; hit: a quarter of the speed, never the car, never the wheel', async () => {
    const r = await chase(); on(r, FOE.truce - 0.1); expect(r.w.foes.log.length).toBe(0); expect(warned(r)).toEqual([]); expect(on(r, 12, () => r.w.foes.warning)).toBe(true); const t0 = r.g.time.now; expect(r.w.rockets.air.length).toBe(0); on(r, 0.2); expect(warned(r)).toContain('ROCKET! SWERVE'); expect(r.w.from, 'the arrow of the alarm knows where it comes from').toBe(r.him.pos); on(r, 2, () => r.w.rockets.air.length); expect(r.g.time.now - t0).toBeGreaterThan(0.75);
    const v = flat(r.me), h = r.me.fwd.x; let low = 99; on(r, 1.6, () => { low = Math.min(low, flat(r.me)); return r.w.foes.log[0].end; }); expect(r.w.foes.log[0].end).toBe('hit'); expect(low / v).toBeGreaterThan(0.7); expect(low / v).toBeLessThan(0.82); expect(r.me.health).toBeGreaterThan(0.8); expect(Math.abs(r.me.fwd.x - h)).toBeLessThan(0.03); expect(r.calls).toContain('say NOISE COMPLAINT'); expect(r.of('explosion').at(-1)!.look, 'no wall of stars before the lens').toBe('none'); on(r, 1); expect(r.hints.at(-1)).toBeNull();
  });
  for (const [how, lock, drift] of [['full lock', 1, false], ['DRIFT', 0, true]] as const) test(`half a second of ${how} shakes it off`, async () => {
    const r = await chase(); on(r, 30, () => r.w.foes.warning); const was = r.auto.get(r.me)!; r.auto.set(r.me, (v) => { was(v); v.input.steer = lock; v.input.drift = drift; }); r.run(0.65); expect(r.w.foes.log[0].end).toBe('shaken'); expect(r.calls).toContain('relief SHAKEN OFF'); const h = r.me.health; r.run(2.5); expect(r.me.health).toBe(h); expect(r.w.foes.log.length).toBe(1);
  });
  test('a short tug at the wheel is not enough', async () => { const r = await chase(); on(r, 30, () => r.w.foes.warning); const was = r.auto.get(r.me)!; r.auto.set(r.me, (v) => { was(v); v.input.steer = 0.6; }); r.run(0.3); r.auto.set(r.me, was); r.run(0.3); expect(r.w.foes.log[0].end).toBe(''); });
  test('at least eleven seconds between two attacks, whoever has the next one ready; a hundred seconds never wreck the player', async () => { const r = await chase(); for (let i = 0; i < 3; i++) r.cruise(r.car('rivet', 'rival', 3 * i - 3, 360 + i * 8, 0, 45), 45); on(r, 100, () => { r.me.health = Math.min(r.me.health, 0.3); return false; }); const L = r.w.foes.log; expect(L.length).toBeGreaterThan(2); for (let i = 1; i < L.length; i++) expect(L[i].t - L[i - 1].t).toBeGreaterThanOrEqual(FOE.peace); expect(r.me.wrecked).toBe(false); });
  test('peace is shared with the power-ups: after a rocket no parcel, after a parcel no rocket', async () => { const r = await chase(); on(r, 30, () => r.w.foes.warning); expect((r.p as any).peace).toBe(false); const q = await chase(); on(q, 10); (q.p as any).picked(); on(q, 10.5); expect(q.w.foes.log.length).toBe(0); });
  test('nobody shoots at the player in the last 150 metres', async () => { const r = await chase(); r.view.race.left = 1; on(r, 40, () => { r.view.race.checkpoints[0].pos = { x: 0, y: 0, z: r.me.pos.z - 120 }; return false; }); expect(r.w.foes.log.length).toBe(0); r.view.race.left = 4; expect(on(r, 20, () => r.w.foes.log.length)).toBe(true); });
  test('the switch in the settings, duels, free roam: no rockets of theirs', async () => { const r = await chase(); (r.g as any).settings.v.rivalsShoot = false; on(r, 40); expect(r.w.foes.log.length).toBe(0); const d = await chase(); d.view.race.type = 'duel'; on(d, 30); expect(d.w.foes.log.length).toBe(0); const f = await chase('roam'); on(f, 30); expect(f.w.foes.log.length).toBe(0); });
  test('the arena has the same rules', async () => { const r = await chase('arena'); expect(on(r, 40, () => r.w.foes.log.length)).toBe(true); expect(r.view.timeUsed).toBeGreaterThan(FOE.truce); });
});
