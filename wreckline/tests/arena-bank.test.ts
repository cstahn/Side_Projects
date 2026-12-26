/** The arena: the bank turns a car back to the middle with its speed, by itself with Automatic driving, by hand as soon as the thumb is over; every night in the Bowl has its own light, rule and things standing about. */
import { describe, expect, test } from 'vitest';
import { rig } from './modes-kit';
import { EVENTS } from '../src/modes/events';
import { BOWL } from '../src/world/districts/redrock-roads';

const SLOW = 300_000;
describe('the bank', () => {
  // since v0.4 the thumb alone is the wheel, here too: the turntable is for Automatic driving, for the others in the Bowl, and for a thumb that is over
  for (const how of ['automatic', 'by hand, the thumb a little over'] as const) test(`${how}, full gas, from every side: back towards the middle within three seconds, never slow, never on its tail`, async () => {
    const thumb = how === 'automatic' ? 0 : 0.35, r = await rig(4), g = r.g; Object.assign(g.settings.v, { autoDrive: !thumb }); r.input.override = null; r.start('arena', 'arena-bowl'); expect(r.until(() => r.modes.view.phase === 'play', 14)).toBe(true); const v = g.vehicles.player, I = r.input.drive, say: string[] = []; for (const q of g.rivals.list) g.vehicles.place(q.vehicle, { x: BOWL.x, y: BOWL.floor + 60, z: BOWL.z }, 0, 0, true);
    for (let i = 0; i < (thumb ? 32 : 16); i++) { // by hand from every side with the thumb to either side: along the slant, and against it, which is the long way round
      const a = (i / 16) * Math.PI * 2, x = BOWL.x + Math.cos(a) * BOWL.rx * 0.6, z = BOWL.z + Math.sin(a) * BOWL.rz * 0.6, off = ((i % 3) - 1) * 0.5, dx = Math.cos(a + off), dz = Math.sin(a + off); for (const q of g.rivals.list) q.vehicle.body.setTranslation({ x: BOWL.x + 400, y: 200, z: BOWL.z }, true);
      g.vehicles.place(v, { x, y: g.world.groundY(x, z) + 0.2, z }, Math.atan2(-dx, -dz), 30, true); I.throttle = 1; I.steer = (i & 1) !== i >> 4 ? thumb : -thumb; I.brake = 0; I.boost = false; let up = 0, high = 0, slow = 99, t = 0, back = -1; const n = (): [number, number] => { const X = (v.pos.x - BOWL.x) / BOWL.rx ** 2, Z = (v.pos.z - BOWL.z) / BOWL.rz ** 2, l = Math.hypot(X, Z) || 1; return [X / l, Z / l]; };
      r.until(() => { t += 1 / 60; const [nx, nz] = n(), u = Math.hypot((v.pos.x - BOWL.x) / BOWL.rx, (v.pos.z - BOWL.z) / BOWL.rz); if (u > 1) up = up || t; if (up) { slow = Math.min(slow, v.speed); high = Math.max(high, v.fwd.y); if (back < 0 && v.vel.x * nx + v.vel.z * nz < -0.4 * v.speed) back = t - up; } return back >= 0 || t > 6; }, 8);
      say.push(`${i}: back ${back.toFixed(2)} slow ${slow.toFixed(0)} tail ${high.toFixed(2)}`); expect(back, say.join(' | ')).toBeGreaterThanOrEqual(0); expect(back, say.join(' | ')).toBeLessThan(3); expect(slow, say.join(' | ')).toBeGreaterThan(12); expect(high, say.join(' | ')).toBeLessThan(0.75);
    } console.log(say.join('\n'));
  }, SLOW);
  test('by hand with the thumb in the middle: nothing turns the car at the rim. The bank stops it and it rolls back, and nobody is put anywhere before a second and a half of hanging there', async () => {
    const r = await rig(4), g = r.g; Object.assign(g.settings.v, { autoDrive: false }); r.input.override = null; r.start('arena', 'arena-bowl'); expect(r.until(() => r.modes.view.phase === 'play', 14)).toBe(true); const v = g.vehicles.player, I = r.input.drive, say: string[] = [];
    for (let i = 0; i < 8; i++) {
      for (const q of g.rivals.list) q.vehicle.body.setTranslation({ x: BOWL.x + 400, y: 200, z: BOWL.z }, true); const a = (i / 8) * Math.PI * 2, x = BOWL.x + Math.cos(a) * BOWL.rx * 0.6, z = BOWL.z + Math.sin(a) * BOWL.rz * 0.6, h0 = Math.atan2(-Math.cos(a), -Math.sin(a)); g.vehicles.place(v, { x, y: g.world.groundY(x, z) + 0.2, z }, h0, 30, true); Object.assign(I, { throttle: 1, steer: 0, brake: 0, boost: false });
      let up = 0, t = 0, turned = 0, high = 0, top = 0; r.until(() => { t += 1 / 60; for (const q of g.rivals.list) q.vehicle.body.setTranslation({ x: BOWL.x + 400, y: 200, z: BOWL.z }, true); const u = Math.hypot((v.pos.x - BOWL.x) / BOWL.rx, (v.pos.z - BOWL.z) / BOWL.rz); if (u > 1 && !up) up = t; if (up) { I.throttle = 0; /* the driver lets go when it goes uphill */ top = Math.max(top, u); high = Math.max(high, v.fwd.y); if (t - up < 1.8) turned = Math.max(turned, Math.abs(Math.atan2(Math.sin(Math.atan2(-v.fwd.x, -v.fwd.z) - h0), Math.cos(Math.atan2(-v.fwd.x, -v.fwd.z) - h0)))); } return up > 0 && t - up > 1.8; }, 9);
      say.push(`${i}: turned ${turned.toFixed(2)} rad, tail ${high.toFixed(2)}, up to ${top.toFixed(2)}, ${v.speed.toFixed(0)} m/s after 1.8 s`); expect(up, say.join(' | ')).toBeGreaterThan(0); expect(turned, say.join(' | ')).toBeLessThan(0.5) /* the slope itself is not square to every car */; expect(high, say.join(' | ')).toBeLessThan(0.9);
    } console.log(say.join('\n')); r.menu();
  }, SLOW);
});
describe('the thumb on the bank', () => {
  // a reader found the turntable taking its side from the car's sideways speed: slanting left with the thumb to the right the car whipped round to the left, in 16 of 28 climbs
  test('by hand the car turns to the side of the thumb, however it slants up the bank, also when the thumb changes its mind up there', async () => {
    const r = await rig(4), g = r.g; Object.assign(g.settings.v, { autoDrive: false }); r.input.override = null; r.start('arena', 'arena-bowl'); expect(r.until(() => r.modes.view.phase === 'play', 14)).toBe(true); const v = g.vehicles.player, I = r.input.drive, say: string[] = [], head = () => Math.atan2(-v.fwd.x, -v.fwd.z); let n = 0;
    for (let i = 0; i < 6; i++) for (const slant of [0.35, -0.35]) for (const swap of [false, true]) {
      const a = (i / 6) * Math.PI * 2 + 0.2, x = BOWL.x + Math.cos(a) * BOWL.rx * 0.86, z = BOWL.z + Math.sin(a) * BOWL.rz * 0.86, thumb = slant > 0 ? 0.6 : -0.6 /* + = right, and a positive slant is left: always the other way */, away = () => { for (const q of g.rivals.list) q.vehicle.body.setTranslation({ x: BOWL.x + 400, y: 200, z: BOWL.z }, true); }; away();
      g.vehicles.place(v, { x, y: g.world.groundY(x, z) + 0.1, z }, Math.atan2(-Math.cos(a) / BOWL.rx, -Math.sin(a) / BOWL.rz) + slant, 18, true); Object.assign(I, { throttle: 1, steer: 0, brake: 0, boost: false }); let up = false, was = 0, sum = 0, t = 0; const turn = (s: number, st: number) => { sum = t = 0; was = head(); I.steer = st; r.until(() => { away(); const h = head(); sum -= Math.atan2(Math.sin(h - was), Math.cos(h - was)); was = h; t += 1 / 60; return t > s; }, 3); return sum; };
      r.until(() => { away(); const u = Math.hypot((v.pos.x - BOWL.x) / BOWL.rx, (v.pos.z - BOWL.z) / BOWL.rz); return (up = u > 1.01); }, 3); if (!up) continue; const one = turn(swap ? 0.25 : 0.6, thumb), two = swap ? turn(0.5, -thumb) : 0; if (v.sinceHit < 0.6) continue; n++; say.push(`${i} ${slant > 0 ? 'slanting left, thumb right' : 'slanting right, thumb left'}: ${one.toFixed(2)}${swap ? `, then the other way: ${two.toFixed(2)}` : ''}`);
      expect(one * thumb, say.join(' | ')).toBeGreaterThan(-0.02); if (swap) expect(two * -thumb, say.join(' | ')).toBeGreaterThan(-0.02); else expect(one * thumb, say.join(' | ')).toBeGreaterThan(0.1);
    } console.log(say.join('\n')); expect(n).toBeGreaterThan(12); r.menu();
  }, SLOW);
});
describe('four nights', () => {
  test('each arena has a light and a rule of its own on the card', () => {
    const A = EVENTS.filter((e) => e.mode === 'arena'); expect(A.length).toBe(4); expect(new Set(A.map((e) => `${e.hour} ${e.weather}`)).size).toBe(4); expect(new Set(A.map((e) => e.blurb)).size).toBe(4); for (const e of A) expect(e.blurb.length, e.id).toBeLessThan(100);
  });
  test('... and in the place: other things stand about, the rule counts, and in the plain Bowl nothing of it is left', async () => {
    const r = await rig(6), P = r.g.props as any, near = () => { const c: Record<string, number> = {}; for (let i = 0; i < P.n; i++) if (P.state[i] === 0 && Math.hypot(P.pos[i * 4] - BOWL.x, P.pos[i * 4 + 2] - BOWL.z) < 34) { const k = P.kinds[P.type[i]].def.id; c[k] = (c[k] ?? 0) + 1; } return c; }, seen: string[] = [];
    for (const id of ['arena-heavy', 'arena-storm', 'arena-last', 'arena-bowl']) { r.start('arena', id); r.until(() => r.modes.view.phase === 'play', 14); const c = near(); seen.push(`${id} ${JSON.stringify(c)} ${r.modes.view.objective}`); if (id === 'arena-heavy') expect(c.barrel ?? 0, seen.join()).toBeGreaterThan(15); if (id === 'arena-storm') expect(c.tyre_stack ?? 0, seen.join()).toBeGreaterThan(10); if (id === 'arena-last') expect(c.gas_pump ?? 0, seen.join()).toBeGreaterThan(2); if (id === 'arena-bowl') { expect((c.tyre_stack ?? 0) + (c.gas_pump ?? 0), seen.join()).toBe(0); expect(c.barrel ?? 0, 'the five that always stand there').toBeLessThan(8); } }
    console.log(seen.join('\n')); r.menu();
  }, SLOW);
});
