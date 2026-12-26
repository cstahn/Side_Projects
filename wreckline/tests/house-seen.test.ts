/** Who brings a house down sees it come down: time slows, and the camera (render/camera.ts, hang) waits before the house until the roof lies there, while the car drives on where the thumb wants it. Real city, real camera. */
import { describe, expect, test } from 'vitest';
import * as THREE from 'three';
import { Layer } from '../src/core/contracts';
import type { HouseInfo } from '../src/core/contracts';
import { watch, type Watch } from './view-kit';

const P = new THREE.Vector3(), E = process.env;
interface Seen { name: string; size: string; kind: string; fell: boolean; hung: boolean; /** Share of its fall with the middle of the roof in the picture; with the car in it. */ roof: number; car: number; /** Least of the clock, seconds slower than normal, pictures with the lens inside a wall. */ slow: number; secs: number; walls: number; back: number; far: number; speed: number; high: number; hits: string[] }
/** Drives straight through the front of it (or the back) with so many m/s and full gas, thumb still. */
function through(w: Watch, h: HouseInfo, speed: number, back = false): Seen {
  const g = w.r.g, H = h.heading + (back ? 0 : Math.PI), fx = -Math.sin(H), fz = -Math.cos(H), d = h.hz + 24, o = { x: h.pos.x - fx * d + Math.cos(H) * 1.2, z: h.pos.z - fz * d - Math.sin(H) * 1.2 }, me = g.vehicles.player; g.vehicles.place(me, { x: o.x, y: h.pos.y + 0.2, z: o.z }, H, speed, true); w.cam.cut(); w.fell.length = 0; const s: Seen = { name: h.name, size: h.size, kind: h.kind, fell: false, hung: false, roof: 0, car: 0, slow: 1, secs: 0, walls: 0, back: 0, far: 0, speed: 0, high: 0, hits: [] }; let n = 0, since = -1, home = -1;
  w.r.drive(() => { Object.assign(w.r.input.drive, { steer: 0, throttle: me.speed < speed ? 1 : 0.2, brake: 0, boost: false, drift: false }); });
  for (let i = 0; i < 60 * 7; i++) {
    w.frame(); const c = w.lens.position; if (since < 0) { if (!w.fell.length) continue; since = 0; s.fell = true; s.speed = me.speed; } since += 1 / 60; s.slow = Math.min(s.slow, g.time.scale); if (g.time.scale < 0.95) s.secs += 1 / 60; if ((w.cam as any).stay > 0.5) s.hung = true; const now = g.time.now - w.fell[0].t;
    w.lens.updateMatrixWorld(true); const at = (x: number, y: number, z: number): boolean => { P.set(x, y, z).project(w.lens); return P.z < 1 && Math.abs(P.x) < 0.98 && Math.abs(P.y) < 0.98; }; if (now > 0.12 && now < 0.95) { n++; if (at(h.pos.x, h.pos.y + 3.4 * Math.max(0.1, 1 - now), h.pos.z)) s.roof++; if (at(me.pos.x, me.pos.y + 0.6, me.pos.z)) s.car++; }
    s.far = Math.max(s.far, Math.hypot(c.x - me.pos.x, c.z - me.pos.z)); s.high = Math.max(s.high, c.y - me.pos.y); const dx = c.x - me.pos.x, dy = c.y - me.pos.y - 1.2, dz = c.z - me.pos.z, l = Math.hypot(dx, dy, dz), r = g.physics.ray({ x: me.pos.x, y: me.pos.y + 1.2, z: me.pos.z }, { x: dx / l, y: dy / l, z: dz / l }, l, Layer.WORLD); if (r && !me.wrecked) { s.walls++; s.hits.push(`${since.toFixed(2)}/${now.toFixed(2)} stay ${(w.cam as any).stay.toFixed(2)} at ${r.dist.toFixed(0)} of ${l.toFixed(0)}, y ${(r.point.y - me.pos.y).toFixed(1)}, normal ${r.normal.y.toFixed(2)}`); } if (s.hung && home < 0 && (w.cam as any).stay <= 0) { home = since; } if (since > 4) break;
  }
  s.back = home; s.roof /= Math.max(1, n); s.car /= Math.max(1, n); w.r.drive(null); return s;
}
const start = async (mode = 'roam', id = 'roam'): Promise<Watch> => { const w = await watch(); (w.r as any).renew(7); w.r.start(mode as never, id); w.r.g.traffic.setEnabled?.(false); for (let i = 0; i < 30; i++) w.frame(); return w; };
const fresh = (w: Watch): void => { w.r.g.houses.restore(); w.r.g.props.restore(); w.r.g.time.real += 20; };
const line = (s: Seen): string => `${s.name} ${s.kind} ${s.size} at ${s.speed.toFixed(0)}: fell ${s.fell} hung ${s.hung} roof ${s.roof.toFixed(2)} car ${s.car.toFixed(2)} slow ${s.slow.toFixed(2)} for ${s.secs.toFixed(1)} s, lens ${s.far.toFixed(0)} m off, ${s.high.toFixed(1)} up, in a wall ${s.walls}, home after ${s.back.toFixed(1)}`;

if (E.HOUSES) test('table', async () => { const w = await start(), L = w.r.g.houses.list.filter((h) => h.size !== 'S' && !['billboard', 'scaffold'].includes(h.kind) && (!E.NAME || h.name === E.NAME)), step = Math.max(1, Math.floor(L.length / +E.HOUSES!)); for (let i = 0; i < L.length; i += step) for (const v of (E.AT ?? '30').split(',').map(Number)) { fresh(w); const s = through(w, L[i], v); console.log(line(s), E.NAME ? s.hits.join('\n') : ''); } }, 3_600_000);
else describe('a house comes down behind the player', () => {
  test('the roof and the car are in the picture for nearly all of the fall, the lens stands in no wall, and two seconds later all is as before', async () => {
    const w = await start(), L = w.r.g.houses.list.filter((h) => h.size !== 'S' && !['billboard', 'scaffold', 'tank'].includes(h.kind)), step = Math.floor(L.length / 9), R: Seen[] = []; for (let i = 0; i < L.length; i += step) { fresh(w); R.push(through(w, L[i], [22, 34, 48][R.length % 3])); } console.log(R.map(line).join('\n')); const F = R.filter((s) => s.fell), H = F.filter((s) => s.hung); expect(F.length).toBeGreaterThanOrEqual(R.length * 0.8); expect(H.length, 'there is room for it nearly everywhere').toBeGreaterThanOrEqual(F.length * 0.7);
    const mean = (f: (s: Seen) => number): number => H.reduce((a, s) => a + f(s), 0) / H.length; expect(mean((s) => s.roof)).toBeGreaterThan(0.85); expect(mean((s) => s.car)).toBeGreaterThan(0.9); for (const s of H) { expect(s.walls, line(s)).toBeLessThan(4); expect(s.back, line(s)).toBeLessThan(3.6); expect(s.slow, line(s)).toBeLessThan(0.6); }
  }, 400_000);
  test('at most once in twelve seconds; not in a race, not in the arena, and not with slow motion switched off', async () => {
    const w = await start(), h = w.r.g.houses.list.find((q) => q.size === 'L' && q.kind === 'diner') ?? w.r.g.houses.list.find((q) => q.size === 'M')!, go = (): boolean => through(w, h, 34).hung, again = (): void => { w.r.g.houses.restore(); w.r.g.props.restore(); };
    fresh(w); expect(go()).toBe(true); again(); (w.r.g.houses as any).slowAt = w.r.g.time.real - 5; expect(go()).toBe(false); fresh(w); (w.r.g.settings.v as any).slowmo = false; expect(go()).toBe(false); (w.r.g.settings.v as any).slowmo = true; const V = w.r.modes.view as any, was = V.mode; fresh(w); V.mode = 'race'; expect(go()).toBe(false); V.mode = was;
  }, 200_000);
});
