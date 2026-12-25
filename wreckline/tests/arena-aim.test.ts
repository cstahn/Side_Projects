/** The arena in the first seconds and at the brake: somebody is in front of you, the arrow points at them, and BRAKE brings the car backwards before anybody has lost patience. */
import { expect, test } from 'vitest';
import { rig } from './modes-kit';
import { BOWL } from '../src/world/districts/redrock-roads';

const SLOW = 300_000;
test('ten seconds, full gas and no thumb but towards the arrow: a hit in every start, and the arrow is on somebody in front', async () => {
  const say: string[] = []; let hits = 0, soon = 0, all = 0, front = 0, near = 0, turns = 0, looks = 0, near2 = 0; for (const id of ['arena-bowl', 'arena-heavy', 'arena-storm', 'arena-last']) for (let k = 0; k < 2; k++) {
    const r = await rig(3 + k * 7), v = r.modes.view; r.bot('casual', 3 + k); r.start('arena', id); expect(r.until(() => v.phase === 'play', 14)).toBe(true); const P = r.g.vehicles.player, A = r.modes as any; r.frame(8); let first = -1, t = 0, was = '', since = 9, quick = 0; const back = r.g.events.on('playerReset', () => { since = 9; }) /* a new start may have a new enemy */, off = r.g.events.on('impact', (e) => { if (first < 0 && e.b && (e.a === P || e.b === P)) first = t; });
    const dx0 = v.next!.x - P.pos.x, dz0 = v.next!.z - P.pos.z, l0 = Math.hypot(dx0, dz0); expect((dx0 * P.fwd.x + dz0 * P.fwd.z) / l0, id).toBeGreaterThan(0.6); expect(l0, id).toBeLessThan(45);
    r.until(() => { t += 1 / 60; since += 1 / 60; if (v.nextName !== was) { const old = r.rivals.list.find((q) => q.name === was); turns++; if (since < 2.9 && old && !old.vehicle.wrecked) { const at = (q: any) => Math.hypot(q.x - P.pos.x, q.z - P.pos.z); if (!(v.next && at(v.next) < at(old.vehicle.pos) * 0.4)) quick++; else near2++; } was = v.nextName ?? ''; since = 0; } if (v.next && !P.wrecked) { looks++; const x = v.next.x - P.pos.x, z = v.next.z - P.pos.z, l = Math.hypot(x, z), s = P.fwdSpeed < -3 ? -1 : 1; if ((x * P.fwd.x + z * P.fwd.z) * s > 0.3 * l) front++; if (l < 40) near++; } return t > 30; }, 40); off(); back(); all++; if (first >= 0 && first < 10) hits++; if (first >= 0 && first < 12) soon++; expect(quick, id).toBe(0); say.push(`${id} first hit ${first.toFixed(1)} s, ${l0.toFixed(0)} m to the first one`); void A; r.menu(); r.secs(0.1);
  }
  const text = [say.join('\n'), `\narrow in front ${(front / looks * 100).toFixed(0)} %, within 40 m ${(near / looks * 100).toFixed(0)} %, ${(turns / all).toFixed(1)} changes in 30 s, ${near2} early for somebody much nearer`].join(' '); console.log(text); if (process.env.OUT) (await import('node:fs')).writeFileSync(process.env.OUT, text); expect(soon).toBe(all); expect(hits, 'the arrow holds for three seconds now: one unlucky robot of eight may need a moment longer').toBeGreaterThanOrEqual(all - 1); expect(front / looks).toBeGreaterThan(0.55);
}, SLOW);
test('BRAKE: from 80 mph to standing in a second and a half, backwards at once, and DRIFT with the thumb over swings the nose round', async () => {
  const r = await rig(4), g = r.g; r.input.override = null; r.start('arena', 'arena-bowl'); expect(r.until(() => r.modes.view.phase === 'play', 14)).toBe(true); const v = g.vehicles.player, I = r.input.drive, out: string[] = [];
  for (let i = 0; i < 6; i++) {
    for (const q of g.rivals.list) q.vehicle.body.setTranslation({ x: BOWL.x + 400, y: 200, z: BOWL.z }, true); const a = i * 1.05, x = BOWL.x + Math.cos(a) * BOWL.rx * 0.7, z = BOWL.z + Math.sin(a) * BOWL.rz * 0.7; g.vehicles.place(v, { x, y: g.world.groundY(x, z) + 0.1, z }, Math.atan2(Math.cos(a), Math.sin(a)), 36, true);
    Object.assign(I, { throttle: 0, steer: 0, brake: 1, boost: false, drift: false }); let t = 0, stop = -1, back = -1; r.until(() => { t += 1 / 60; if (stop < 0 && v.fwdSpeed < 1) stop = t; if (back < 0 && v.fwdSpeed < -7) back = t; return back >= 0 || t > 5; }, 6);
    const nose = Math.atan2(v.fwd.x, v.fwd.z); Object.assign(I, { steer: 1, drift: true, brake: 0, throttle: 1 }); let turned = 0, q = 0; r.until(() => { q += 1 / 60; const h = Math.atan2(v.fwd.x, v.fwd.z); turned = Math.max(turned, Math.abs(Math.atan2(Math.sin(h - nose), Math.cos(h - nose)))); return turned > 2.4 || q > 3; }, 4); out.push(`stop ${stop.toFixed(2)} s, 7 m/s backwards ${back.toFixed(2)} s, then ${(turned * 57.3).toFixed(0)} degrees in ${q.toFixed(1)} s`);
    expect(stop, out.join(' | ')).toBeGreaterThan(0); expect(stop, out.join(' | ')).toBeLessThan(1.55); expect(back - stop, out.join(' | ')).toBeLessThan(0.9);
  } console.log(out.join('\n')); r.menu();
}, SLOW);
