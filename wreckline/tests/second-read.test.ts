/** Mistakes that two fresh readers found in the repair round of v0.3, kept from coming back: the first task outside free roam, a car that is put back, TURN ROUND, RESET in the air, the way back into the first drive. */
import { describe, expect, test } from 'vitest';
import { rig, type Rig } from './modes-kit';
import { fake, drive } from './score-fake';
import { canReset } from '../src/modes/respawn';
import { navOf } from '../src/rivals/nav';
import type { Car } from '../src/vehicle/sim';

const SLOW = 300_000, board = (r: Rig, id: string): void => { const c = (r.g.tasks as any).collect.list.find((q: any) => q.id === id); r.g.events.emit('smash', { type: 'billboard_small', value: 100, force: 1, pos: { ...c.pos }, vel: { x: 0, y: 0, z: 0 }, material: 'metal', big: false, instigator: 1 } as never); };

describe('the task of the first free roam', () => {
  test('stays in free roam: in a race there is no order, and DROP IT and side jobs are allowed', async () => {
    const r = await rig(4), g = r.g, T = g.tasks as any; g.save.d.found = []; g.save.d.stats.runs = 9; r.modes.forget?.(); r.start('roam', 'roam'); r.secs(0.4); expect(r.modes.goal?.order).toBeTruthy(); expect(T.allowed()).toBe(false);
    r.start('race', 'race-glass'); r.until(() => r.modes.view.phase === 'play', 9); expect(r.modes.goal?.order).toBeUndefined(); expect(T.allowed()).toBe(true);
    // something found in that race: free roam is the ordinary city afterwards
    board(r, T.collect.list.find((q: any) => q.kind === 'billboard').id); r.frame(3); expect(g.save.d.found.length).toBe(1); (r.modes as any).driveOn(); r.secs(1); expect(r.modes.view.mode).toBe('roam'); expect(r.modes.goal?.order).toBeUndefined(); expect(T.allowed()).toBe(true); r.menu();
  }, SLOW);
  test('does not take the place of a find that was chosen on the map', async () => {
    const r = await rig(4), g = r.g; g.save.d.found = []; g.save.d.stats.runs = 9; r.modes.forget?.(); r.start('roam', 'roam'); r.modes.setGoal({ kind: 'find', id: 'gate-glass-01', name: 'Gate', pos: { x: 1, y: 0, z: 1 }, picked: true }); r.secs(0.5); expect(r.modes.goal).toMatchObject({ id: 'gate-glass-01' }); expect(r.modes.goal?.order).toBeUndefined(); r.menu();
  }, SLOW);
});

test('RESET is not for a car that tumbles through the air, only for one that lies there', () => { const v = drive(fake().me, 30); v.up.y = -0.8; expect(canReset(v)).toBe(false); v.speed = 6; expect(canReset(v)).toBe(true); });

test('a car that is put back has no corner left from where it was', async () => {
  const r = await rig(4), P = r.g.vehicles.player as Car; r.start('roam', 'free'); r.secs(0.3); Object.assign(P.corner, { on: true, booked: true, held: 40, side: 1, wild: true }); P.aboutH = 1; r.g.vehicles.place(P, { ...P.pos }, 0, 30, false); expect(P.corner).toMatchObject({ on: false, booked: false, held: 0 }); expect(!!(P.corner as any).wild).toBe(false); expect(P.aboutH).toBeNaN(); r.menu();
}, SLOW);

test('TURN ROUND with the thumb right over is finished, whatever open ground lies beside the road', async () => {
  const r = await rig(5), g = r.g, v = r.modes.view, nav = navOf(g.world as never)!, p = g.vehicles.player as Car, c = { x: 0, y: 0, z: 0 }; await r.thumb(); r.input.override = null; r.start('roam', 'free'); g.traffic.density = 0; (r.rivals as any).visitors = 0; g.rivals.clear(); (g.tasks as any).wait = 1e9; r.secs(0.4); const thumb = (steer: number): void => { Object.assign(r.input.drive, { steer, throttle: 1, brake: 0, drift: false, boost: false, pitch: 0 }); };
  let n = 0, wild = 0; for (const e of nav.edges) {
    if (n >= 10 || e.cut || e.len < 160) continue; for (const o of [...g.vehicles.list]) if (o.kind === 'traffic') g.vehicles.despawn(o); r.modes.setGoal(null); r.drive(() => thumb(0)); const h = nav.headingAt(e, e.len * 0.55); nav.pointAt(e, e.len * 0.55, c); g.vehicles.place(p, { x: c.x, y: c.y + 0.3, z: c.z }, h, 34, true); r.secs(0.1);
    r.modes.setGoal({ kind: 'point', id: 'b' + e.id, name: 'B', pos: { x: c.x + Math.sin(h) * 420, y: c.y, z: c.z + Math.cos(h) * 420 } } as never); if (!r.until(() => !!v.around, 4)) continue; let began = false, off = false; r.drive(() => thumb(e.id % 2 ? -1 : 1)); r.until(() => { if (Number.isFinite(p.aboutH)) began = true; if (began && (p.corner as any).wild) off = true; return off; }, 1.6); if (began) { n++; if (off) wild++; }
  }
  expect(n).toBeGreaterThanOrEqual(6); expect(wild).toBe(0); r.drive(null); r.modes.setGoal(null); r.menu();
}, SLOW);
