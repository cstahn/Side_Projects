/** By hand nobody takes the car out of the driver's hands while it stands on its wheels: gas against a wall may slide and stop, the bank of the Bowl holds it or lets it roll. Only after eight seconds without getting anywhere it is put back, slowly and with a word. */
import { describe, expect, test } from 'vitest';
import type { Car } from '../src/vehicle/sim';
import { Layer } from '../src/core/contracts';
import { navOf } from '../src/rivals/nav';
import { BOWL } from '../src/world/districts/redrock-roads';
import { rig, type Rig } from './modes-kit';

const SLOW = 280_000, off = { steer: 0, throttle: 0, brake: 0, drift: false, boost: false, pitch: 0 }, P = (r: Rig) => r.g.vehicles.player as Car;
const alone = (r: Rig, set: () => object) => { Object.assign(r.g.settings.v, { autoDrive: false, steerHelp: true }); r.input.override = null; r.g.traffic.density = 0; r.g.rivals.clear(); (r.rivals as any).visitors = 0; for (const q of [...r.g.vehicles.list]) if (q.kind === 'traffic') r.g.vehicles.despawn(q); r.drive(() => Object.assign(r.input.drive, off, set())); };
/** Square in front of a house: beside the road, looking away from it. */
function facing(r: Rig): { x: number; y: number; z: number; h: number } | null {
  const nav = navOf(r.g.world as never)!; for (const e of nav.edges) { if (e.cut || e.len < 60 || e.wind > 0.1) continue; for (let s = 20; s < e.len - 20; s += 9) { const p = nav.pointAt(e, s, { x: 0, y: 0, z: 0 }), h = nav.headingAt(e, s) - Math.PI / 2, dx = -Math.sin(h), dz = -Math.cos(h), ray = (k: number, y: number) => r.g.physics.ray({ x: p.x - dz * k, y: p.y + y, z: p.z + dx * k }, { x: dx, y: 0, z: dz }, 30, Layer.WORLD | Layer.SETPIECE | Layer.PROP); const a = [ray(-1.4, 0.7), ray(0, 0.7), ray(1.4, 0.7), ray(0, 1.6)]; if (a.some((q) => !q || q.dist < 9 || Math.abs(q.normal.x * dx + q.normal.z * dz) < 0.98 || (q.ref as any)?.kind !== 'world')) continue; const d = a[1]!.dist; if (a.some((q) => Math.abs(q!.dist - d) > 0.3)) continue; const x = p.x + dx * (d - 7), z = p.z + dz * (d - 7); if (Math.abs(r.g.world.groundY(x, z) - p.y) > 0.4) continue; return { x, y: r.g.world.groundY(x, z), z, h }; } } return null;
}
describe('gas against a wall', () => {
  test('in town and in a race the car stays where it is for eight seconds; then it is back on the road, hardly rolling, and somebody says so', async () => {
    const r = await rig(5), out: string[] = []; let n = 0; r.g.events.on('playerReset', () => { n++; }); for (const mode of ['roam', 'race'] as const) {
      r.start(mode, mode === 'roam' ? 'free' : 'race-glass'); r.until(() => r.modes.view.phase === 'play', 14); alone(r, () => ({ throttle: 1 })); r.frame(3); const at = facing(r)!; expect(at).toBeTruthy(); r.g.vehicles.place(P(r), at, at.h, 5, true); n = 0; r.calls.length = 0; r.secs(1.5); const x = P(r).pos.x, z = P(r).pos.z; let far = 0; const t0 = r.g.time.now; expect(r.until(() => n > 0 || (far = Math.max(far, Math.hypot(P(r).pos.x - x, P(r).pos.z - z))) > 12, 12), mode).toBe(true); const t = r.g.time.now - t0 + 1.5; out.push(`${mode}: ${t.toFixed(1)} s, ${P(r).speed.toFixed(1)} m/s, ${r.calls.join(' ')}`);
      expect(far, `${mode}: nothing turned it out of there`).toBeLessThan(2); expect(t, mode).toBeGreaterThan(7.5); expect(t, mode).toBeLessThan(10.5); expect(P(r).speed, mode).toBeLessThan(6); expect(r.calls.join(' '), mode).toContain('BACK ON THE ROAD'); r.menu(); r.frame(2);
    } console.log(out.join(' | '));
  }, SLOW);
});
describe('the bank of the Bowl, thumb in the middle', () => {
  const over = (v: Car) => { const dx = v.pos.x - BOWL.x, dz = v.pos.z - BOWL.z, u = Math.hypot(dx / BOWL.rx, dz / BOWL.rz); return u > 1 ? (1 - 1 / u) * Math.hypot(dx, dz) : (u - 1) * 30; };
  test('gas held: it climbs once and stays there, nobody moves it for eight seconds; gas let go: it rolls down by itself; thumb over: off the bank in about two seconds, also from a standstill; and whoever is put back looks at open floor', async () => {
    const r = await rig(4), g = r.g, out: string[] = []; let n = 0; g.events.on('playerReset', () => { n++; }); for (const car of ['rivet', 'tusk']) {
      r.menu(); r.frame(2); (g.vehicles as any).setPlayerCar(car); Object.assign(g.settings.v, { autoDrive: false }); r.input.override = null; r.start('arena', 'arena-bowl'); r.until(() => r.modes.view.phase === 'play', 14); const v = P(r), I = r.input.drive, away = () => { for (const q of g.rivals.list) q.vehicle.body.setTranslation({ x: BOWL.x + 400, y: 200, z: BOWL.z }, true); };
      for (const how of ['held', 'let go', 'thumb'] as const) for (const w of [0.3, 1.9]) {
        const x = BOWL.x + Math.cos(w) * BOWL.rx * 0.6, z = BOWL.z + Math.sin(w) * BOWL.rz * 0.6; away(); g.vehicles.place(v, { x, y: g.world.groundY(x, z) + 0.2, z }, Math.atan2(-Math.cos(w), -Math.sin(w)), 28, true); Object.assign(I, off, { throttle: 1 }); n = 0; r.calls.length = 0; expect(r.until(() => { away(); return over(v) > 2; }, 4), `${car} ${how} ${w}`).toBe(true); let lo = 99, hi = -99, t = 0; r.until(() => { away(); t += 1 / 60; if (t > 2.5) { lo = Math.min(lo, over(v)); hi = Math.max(hi, over(v)); } return t > 4.5; }, 6); const say = `${car} ${how} ${w}: between ${lo.toFixed(1)} and ${hi.toFixed(1)} m up`; expect(n, say).toBe(0); expect(hi - lo, say).toBeLessThan(1.5);
        if (how === 'held') { expect(r.until(() => { away(); return n > 0; }, 6), `${say}, put back after eight`).toBe(true); expect(r.calls.join(' ')).toContain('BACK ON THE FLOOR'); expect(v.speed).toBeLessThan(6); for (const y of [0.35, 0.9]) expect(g.physics.ray({ x: v.pos.x + v.fwd.x * 3, y: v.pos.y + y, z: v.pos.z + v.fwd.z * 3 }, { x: v.fwd.x, y: 0, z: v.fwd.z }, 17, Layer.WORLD | Layer.SETPIECE | Layer.PROP), 'open floor in front').toBeNull(); out.push(say); }
        else { if (how === 'let go') I.throttle = 0; else I.steer = w > 1 ? 1 : -1; t = 0; const free = r.until(() => { away(); t += 1 / 60; return over(v) < (how === 'thumb' ? 0.3 : 2); }, 5); out.push(`${say}, down after ${t.toFixed(1)} s`); expect(free, out.at(-1)).toBe(true); expect(n, out.at(-1)).toBe(0); expect(t, out.at(-1)).toBeLessThan(how === 'thumb' ? 2.5 : 3); }
      } } console.log(out.join('\n')); r.menu();
  }, SLOW);
});
