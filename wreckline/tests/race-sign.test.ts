/** What the race and the challenge feed the sign: the way along the roads. A straight line to the place only when it is in sight. */
import { expect, test } from 'vitest';
import type { Car } from '../src/vehicle/sim';
import { navOf } from '../src/rivals/nav';
import { inSight } from '../src/modes/streets';
import { stake } from '../src/modes/duel';
import { rig, type Rig } from './modes-kit';

const SLOW = 280000, P = (r: Rig) => r.g.vehicles.player as Car, still = (r: Rig) => r.drive(() => { r.input.override = { steer: 0, throttle: 0, brake: 1, drift: false, boost: false, pitch: 0 }; });
test('off the road the needle leads back to it, and to the place itself only when that is in sight', async () => {
  const r = await rig(4), v = r.modes.view; let far = 0, near = 0, blind = 0, open_ = 0; for (const id of ['race-glass', 'race-rust', 'race-red', 'race-candy']) {
    still(r); r.start('race', id); r.until(() => v.phase === 'play', 12); r.g.traffic.density = 0; const R = r.modes.raceRules, nav = R.nav!, c = R.open!.cps[R.me.e.next], rnd = r.g.rng;
    for (let k = 0; k < 60; k++) {
      const x = c.x + rnd.range(-260, 260), z = c.z + rnd.range(-260, 260), y = r.g.world.groundY(x, z), s = nav.snap({ x, y, z }, undefined, 90); if (!Number.isFinite(y) || Math.abs(y - c.y) > 9 || !s || s.dist < nav.edges[s.edge].half + 14 || Math.hypot(x - c.x, z - c.z) < 40) continue;
      r.g.vehicles.place(P(r), { x, y: y + 0.5, z }, rnd.range(-3, 3), 0, true); r.secs(0.9); if (!v.compass || R.me.e.next !== c.i || P(r).wrecked) continue; const p = P(r).pos, l = Math.hypot(v.aim!.x - p.x, v.aim!.z - p.z); expect(Math.abs(v.left! - l)).toBeLessThan(5); expect(v.turn).toBeNull();
      if (v.via) { far++; const q = nav.snap(v.aim!, undefined, 40)!; expect(q.dist, `${id} ${x.toFixed(0)},${z.toFixed(0)}`).toBeLessThan(nav.edges[q.edge].half + 3); } else { near++; expect(Math.hypot(v.aim!.x - c.x, v.aim!.z - c.z)).toBeLessThan(1); if (!inSight(r.g, P(r), c, 240)) { /* then no road can be reached in a straight line: something stands before every one of them */ blind++; for (const q of nav.around(p, 60)) { const e = nav.edges[q.edge]; if (e.back >= 0 && e.back < e.id) continue; /* the same road the other way round is no second one */ const o = nav.pointAt(e, q.s, { x: 0, y: 0, z: 0 }), dx = o.x - p.x, dz = o.z - p.z, k = Math.hypot(dx, dz), w = r.g.physics.ray({ x: p.x, y: p.y + 1.1, z: p.z }, { x: dx / k, y: (o.y - p.y) / k, z: dz / k }, k - 3, 17, P(r).body), step = Math.abs(o.y - p.y) > 5; if (!step && !(w && w.normal.y < 0.6) && Math.cos(Math.atan2(-dx, -dz) - Math.atan2(-P(r).fwd.x, -P(r).fwd.z)) > 0) open_++; } } }
    } r.menu(); r.secs(0.2);
  } console.log(`needle to the road ${far} times, to the place ${near} times, ${blind} of them out of sight with ${open_} open roads in front`); expect(open_).toBeLessThanOrEqual(1); expect(far).toBeGreaterThan(8);
}, SLOW);
test('a challenge: the sign shows the way the rival takes and what one can win, they wait, and say so when they have had enough', async () => {
  const r = await rig(9), v = r.modes.view, C = r.modes.challenge; still(r); r.start('roam', 'free'); expect(r.until(() => r.rivals.list.length > 0, 20)).toBe(true); r.g.traffic.density = 0;
  let who = r.rivals.list[0]; for (let k = 0; k < 60 && C.state !== 'follow'; k++) { if (C.state === 'here') (C as any).over(); who = r.rivals.list[k % r.rivals.list.length]; if (!who.vehicle.wrecked) (C as any).take(who); r.secs(0.05); } expect(C.state).toBe('follow'); expect(r.calls.some((c) => c.includes(stake(r.g.save.d, who.key as never)))).toBe(true);
  r.g.vehicles.place(P(r), { x: who.vehicle.pos.x - who.vehicle.fwd.x * 14, y: who.vehicle.pos.y + 0.2, z: who.vehicle.pos.z - who.vehicle.fwd.z * 14 }, Math.atan2(-who.vehicle.fwd.x, -who.vehicle.fwd.z), 0, true); r.secs(1); expect(v.nextName).toBe(`Follow ${who.name}`); expect(v.next).toMatchObject((C as any).to); expect(v.route!.length).toBeGreaterThan(2);
  const nav = navOf(r.g.world as never)!; if (!v.compass) { const q = nav.snap(v.aim!, undefined, 40)!; expect(q.dist).toBeLessThan(nav.edges[q.edge].half + 12); }
  let slow = 99, most = 0; r.until(() => { const d = Math.hypot(who.vehicle.pos.x - P(r).pos.x, who.vehicle.pos.z - P(r).pos.z); most = Math.max(most, d); if (d > 135) slow = Math.min(slow, who.vehicle.speed); return who.cruise.arrived || slow < 4; }, 60); console.log(`they are ${most.toFixed(0)} m away at most, waiting at ${slow === 99 ? 'the line' : slow.toFixed(1) + ' m/s'}`); expect(who.cruise.arrived || slow < 4).toBe(true); expect(most).toBeLessThan(260); expect(C.state).toBe('follow');
  expect(r.until(() => C.state === 'none', 160)).toBe(true); expect(r.calls.some((c) => /GAVE UP/.test(c))).toBe(true); r.menu(); r.secs(0.2);
}, SLOW);
