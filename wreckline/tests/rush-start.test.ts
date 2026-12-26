/**
 * THE FIRST SECONDS. A tester held GAS, had the thumb in the middle and stood in a shop window after four seconds: the street bent and the car does not steer by itself any more.
 * So every start runs dead straight, in the middle of a lane, and a house that falls stands where the first rockets or a normal line reach it, in view.
 */
import { expect, test } from 'vitest';
import { RUSH_AT, ROAM_AT } from '../src/modes/roam';
import { straight, straightBy } from '../src/modes/streets';
import { AIM } from '../src/weapons/aim';
import { rig } from './modes-kit';

const wide = (l: unknown): number => (l as { width: number }).width;
test('each start: in the middle of a lane, along a street that is straight for 250 m, with a house that falls ahead on the right that rockets can reach', async () => {
  const r = await rig(4, true), g = r.g; for (const [k, S] of [...RUSH_AT, ROAM_AT].entries()) {
    const s = g.world.resetPoint({ ...S.pos }, S.heading), n = g.world.nearestLane(s.pos, 9)!, fx = -Math.sin(s.heading), fz = -Math.cos(s.heading), id = `start ${k} at ${s.pos.x.toFixed(0)}, ${s.pos.z.toFixed(0)}`; expect(Math.hypot(s.pos.x - S.pos.x, s.pos.z - S.pos.z), id).toBeLessThan(1); expect(n.dist, id).toBeLessThan(0.3); expect(straight(g.world, s, 400), id).toBeGreaterThanOrEqual(250); if (k === RUSH_AT.length) break;
    // ahead between two and six seconds from now, and at 70 m inside the cone in which the car aims
    const L = g.houses!.list.map((h) => ({ h, a: (h.pos.x - s.pos.x) * fx + (h.pos.z - s.pos.z) * fz, side: (h.pos.x - s.pos.x) * -fz + (h.pos.z - s.pos.z) * fx })).filter((q) => q.a > 60 && q.a < 240 && q.side > 0 && Math.atan2(q.side, 70) < AIM.cone); expect(L.length, id).toBeGreaterThan(0); console.log(id, `straight for ${straight(g.world, s, 700)} m`, L.map((q) => `${q.h.name} ${q.a.toFixed(0)} m ahead, ${q.side.toFixed(0)} m to the right`).join('; '));
  }
});
test('GAS held, no thumb: the car rolls 200 m on the street from every start of the rush and meets no wall', async () => {
  const r = await rig(4, true), g = r.g, P = g.vehicles.player, said: string[] = []; for (let k = 0; k < RUSH_AT.length; k++) {
    let walls = 0, broken = 0; r.menu(); r.modes.fromMenu = true; r.start('roam', 'rush'); r.drive(() => { r.input.drive.throttle = 1; r.input.drive.steer = 0; }); const at = { ...P.pos }, off = [g.events.on('impact', (e) => { if (!e.b && e.a === P) walls++; }), g.events.on('smash', (e) => { if (e.instigator === P.id) broken++; })]; g.traffic.setEnabled?.(!!process.env.TRAFFIC); let t = 0, side = 0; const ok = r.until(() => { t += 1 / 60; const n = g.world.nearestLane(P.pos, 30); side = Math.max(side, n ? n.dist - wide(n.lane) / 2 : 99); return Math.hypot(P.pos.x - at.x, P.pos.z - at.z) >= 200; }, 9); for (const f of off) f(); said.push(`${at.x.toFixed(0)}, ${at.z.toFixed(0)}: 200 m in ${t.toFixed(1)} s, ${walls} walls, ${broken} things broken, never more than ${side.toFixed(1)} m beside a lane (empty street; with traffic there are bangs from the first second)`); expect.soft(ok, said.at(-1)).toBe(true); expect.soft(walls, said.at(-1)).toBe(0); expect.soft(side, said.at(-1)).toBeLessThan(1);
  } console.log(said.join('\n')); r.drive(null);
}, 200_000);
test('a rush begun in free roam near a corner: up to 40 m along the street, to where it runs straight for longer', async () => {
  const r = await rig(4, true), g = r.g, gain: number[] = []; for (const [x, z] of [[153, 62], [-60, 111], [-149, -50], [300, 30], [70, 680], [-560, 430], [-62, -112], [420, 250], [-300, 340]]) { const q = g.world.resetPoint({ x, y: g.world.groundY(x, z), z }, 0.4), s0 = g.world.resetPoint(q.pos, q.heading), s = straightBy(g.world, { pos: s0.pos, heading: s0.heading }), a = straight(g.world, s0), b = straight(g.world, s); expect(b).toBeGreaterThanOrEqual(a); expect(Math.hypot(s.pos.x - s0.pos.x, s.pos.z - s0.pos.z)).toBeLessThan(43); if (a < 200) gain.push(b - a); console.log(`${x}, ${z}: straight for ${a} m, now ${b} m`); } expect(gain.filter((d) => d > 20).length).toBeGreaterThan(0);
});
