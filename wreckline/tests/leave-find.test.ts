/** Free roam, steering help on, a place to go on the sign: full lock towards a find beside the road leaves the road for it, also when the corner on the sign lies on the same side (Max, 3 of 3: the car stayed on the road and passed the gate). */
import { expect, test } from 'vitest';
import type { Car } from '../src/vehicle/sim';
import { wrapPi } from '../src/core/math';
import { navOf } from '../src/rivals/nav';
import { rig, type Rig } from './modes-kit';

const SLOW = 600_000, thumb = (r: Rig, steer: number): void => { Object.assign(r.input.drive, { steer, throttle: 1, brake: 0, drift: false, boost: false, pitch: 0 }); };
test('finds beside roads, both sides, the sign points the same way: the car goes there after three quarters of a second', async () => {
  const r = await rig(5); await r.thumb(); r.input.override = null; r.start('roam', 'free'); const g = r.g; g.traffic.density = 0; (r.rivals as any).visitors = 0; g.rivals.clear(); (g.tasks as any).wait = 1e9; r.secs(0.4);
  const v = r.modes.view, nav = navOf(g.world as never)!, p = g.vehicles.player as Car, T = g.tasks as any, list = T.collect.list as { id: string; kind: string; pos: { x: number; y: number; z: number } }[], c = { x: 0, y: 0, z: 0 }, q = { x: 0, y: 0, z: 0 }, bad: string[] = []; const why = { road: 0, clear: 0 }; let n = 0, off = 0, near = 0, left = 0, hard = 0;
  // the sign: a right angle to the side of the find, 130 m ahead when the thumb goes over. Written after the modes, before the cars
  let sign: { x: number; z: number; to: number; angle: number } | null = null; const tasks = T.fixedUpdate.bind(T); T.fixedUpdate = (dt: number) => { tasks(dt); if (sign) { (v as any).turn = { ...sign, dist: Math.max(0, Math.hypot(sign.x - p.pos.x, sign.z - p.pos.z) - 16), half: 8.4, vc: 27 }; v.compass = v.around = false; } };
  for (const f of list) {
    if (n >= 60) break; for (const speed of [33, 26]) for (const s of nav.around(f.pos as never, 32)) {
      const e = nav.edges[s.edge]; if (e.cut || s.dist < e.half + 4 || s.dist > e.half + 22 || s.s < 44) continue; why.road++; const at = Math.max(5, s.s - 70), h = nav.headingAt(e, at); nav.pointAt(e, s.s, q); if (Math.abs(q.y - f.pos.y) > 2.5) continue; const side = Math.sign(-(f.pos.x - q.x) * Math.cos(h) + (f.pos.z - q.z) * Math.sin(h)); if (Math.abs(wrapPi(nav.headingAt(e, s.s) - h)) > 0.15) continue;
      // can one drive there at all, from 40 m before it? No house, no wall, no step
      nav.pointAt(e, s.s - 38, c); { const dx = f.pos.x - c.x, dz = f.pos.z - c.z, l = Math.hypot(dx, dz), w = g.physics.ray({ x: c.x, y: c.y + 1, z: c.z }, { x: dx / l, y: (f.pos.y - c.y) / l, z: dz / l }, l - 2, 17); if (w && w.normal.y < 0.6) continue; } why.clear++;
      nav.pointAt(e, at, c); sign = null; for (const o of [...g.vehicles.list]) if (o.kind === 'traffic') g.vehicles.despawn(o); r.modes.setGoal(null); r.drive(() => thumb(r, 0)); g.vehicles.place(p, { x: c.x, y: c.y + 0.3, z: c.z }, h, speed, true); { const l = s.s - at + 60; sign = { x: c.x - Math.sin(h) * l, z: c.z - Math.cos(h) * l, to: h + side * 1.57, angle: side * 1.57 }; } r.secs(0.4); if (T.collect.hunt.near?.item?.id !== f.id) continue;
      n++; if (side > 0) left++; let away = 99, wild = 9, t = 0, out = false; r.drive(() => thumb(r, -side)); r.until(() => { t += 1 / 60; const d = Math.hypot(p.pos.x - f.pos.x, p.pos.z - f.pos.z); away = Math.min(away, d); if ((p.corner as any).wild && wild > 8) wild = t; const w = nav.snap(p.pos, undefined, 60, true); if (!w || w.dist > nav.edges[w.edge].half + 1.5) out = true; return p.wrecked || (out && t > 1.6) || d > away + 25; }, 3);
      if (out) off++; if (away < 10) near++; if (p.wrecked) hard++; if (!out || wild > 0.85) bad.push(`${f.id} ${side > 0 ? 'left' : 'right'} wild ${wild.toFixed(2)} nearest ${away.toFixed(0)} m, find ${(s.dist - e.half).toFixed(0)} m beside`);
    }
  }
  sign = null; T.fixedUpdate = tasks; console.log(`${why.road} beside a road, ${why.clear} of them with nothing in between:`, `finds ${n} (${left} on the left), off the road ${off}, within 10 m ${near}, wrecked ${hard}`, bad.join(' | ')); expect(n).toBeGreaterThanOrEqual(30); expect(off / n).toBeGreaterThanOrEqual(0.9); r.drive(null); r.modes.setGoal(null); r.menu();
}, SLOW);
