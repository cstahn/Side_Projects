/** Free roam with steering help: a thumb that stays right over leaves the road where it points, and the usual thumb (hold until green, let go) keeps its corners. */
import { expect, test } from 'vitest';
import type { Car } from '../src/vehicle/sim';
import { headingOf, wrapPi } from '../src/core/math';
import { navOf } from '../src/rivals/nav';
import { rig, type Rig } from './modes-kit';

const SLOW = 600_000; type P3 = { x: number; y: number; z: number };
async function city(seed: number): Promise<Rig> { const r = await rig(seed); await r.thumb(); r.input.override = null; r.start('roam', 'free'); r.g.traffic.density = 0; (r.rivals as any).visitors = 0; r.g.rivals.clear(); (r.g.tasks as any).wait = 1e9; r.secs(0.4); return r; }
const thumb = (r: Rig, steer: number): void => { Object.assign(r.input.drive, { steer, throttle: 1, brake: 0, drift: false, boost: false, pitch: 0 }); };

test('full lock beside open ground, with a corner on the sign far ahead: off the road within a second and a half, no walls, and the help comes back on the road', async () => {
  const r = await city(5), v = r.modes.view, nav = navOf(r.g.world as never)!, p = r.g.vehicles.player as Car, c: P3 = { x: 0, y: 0, z: 0 }, q: P3 = { x: 0, y: 0, z: 0 }; let n = 0, gone = 0, hit = 0, back = 0, dead = 0; const bad: string[] = [];
  // places on open roads with 40 m of open ground on one side and a real corner on the way ahead
  for (const e of nav.edges) {
    if (n >= 60 || e.cut || e.len < 150) continue; for (const side of [1, -1]) for (const part of [0.15, 0.4, 0.65]) {
      const at = e.len * part, h = nav.headingAt(e, at); nav.pointAt(e, at, c); let open = true; for (const m of [e.half + 8, e.half + 16, e.half + 28]) for (const f of [15, 45]) { const x = c.x - Math.cos(h) * m * side - Math.sin(h) * f, z = c.z + Math.sin(h) * m * side - Math.cos(h) * f, y = r.g.world.groundY(x, z); if (!Number.isFinite(y) || Math.abs(y - c.y) > 2.5 || r.g.world.nearestLane({ x, y: c.y, z }, 4)) open = false; } { const d = { x: -Math.cos(h) * side * 0.7 - Math.sin(h) * 0.7, y: 0, z: Math.sin(h) * side * 0.7 - Math.cos(h) * 0.7 }; for (const f of [10, 25, 40]) { const w = r.g.physics.ray({ x: c.x - Math.sin(h) * f, y: c.y + 1, z: c.z - Math.cos(h) * f }, d, 32, 17); if (w && w.normal.y < 0.6 && w.ref?.kind !== 'vehicle') open = false; } } if (!open) continue;
      const next = nav.edges.find((b) => b.a === e.b && !b.cut && b.id !== e.back && wrapPi(b.h0 - e.h1) * side > 0.8 && b.len > 60); if (!next) continue; nav.pointAt(next, Math.min(next.len - 3, 110), q);
      for (const o of [...r.g.vehicles.list]) if (o.kind === 'traffic') r.g.vehicles.despawn(o); r.modes.setGoal(null); r.drive(() => thumb(r, 0)); r.g.vehicles.place(p, { x: c.x, y: c.y + 0.3, z: c.z }, h, 27, true); r.modes.setGoal({ kind: 'point', id: 'o' + n, name: 'T', pos: { ...q } } as never); r.secs(0.5); const T = v.turn as any; if (!T || T.angle * side < 0.5 || T.dist < 90) continue;
      n++; r.drive(() => thumb(r, -side)); const ok = r.until(() => { const s = nav.snap(p.pos, undefined, 60, true); return p.wrecked || !s || s.dist > nav.edges[s.edge].half + 1.5 /* on Cliff Road a rail stands two metres beside it */; }, 2.6); if (ok && !p.wrecked) gone++; else bad.push(`${c.x.toFixed(0)},${c.z.toFixed(0)} ${side} turn ${T.dist.toFixed(0)} wild ${!!(p.corner as any).wild} v ${p.speed.toFixed(0)}`); if (p.wrecked) dead++;
      r.until(() => !!(p.corner as any).wild === false && false, 0.5); if (p.stun > 0.15 || p.wrecked) { hit++; bad.push(`HARD ${p.pos.x.toFixed(0)},${p.pos.z.toFixed(0)}`); } const s = nav.snap(p.pos, undefined, 200, true)!; nav.pointAt(nav.edges[s.edge], s.s, q); r.g.vehicles.place(p, { x: q.x, y: q.y + 0.3, z: q.z }, nav.headingAt(nav.edges[s.edge], s.s), 20, true); r.drive(() => thumb(r, 0)); r.secs(1.2); if (!!!(p.corner as any).wild) back++;
    }
  }
  console.log(`off the road ${gone} of ${n}, into something hard ${hit}, wrecked ${dead}, help back ${back}`, bad.join(' | ')); expect(n).toBeGreaterThan(6); expect(hit).toBeLessThanOrEqual(1); expect(gone / n).toBeGreaterThanOrEqual(0.85); expect(back / n).toBeGreaterThanOrEqual(0.95); r.modes.setGoal(null); r.menu();
}, SLOW);

test('the usual thumb in the streets: hold until the sign is green and a moment longer, never off into the field, and the corners are clean', async () => {
  const r = await city(6), v = r.modes.view, nav = navOf(r.g.world as never)!, p = r.g.vehicles.player as Car, rnd = r.g.rng; let n = 0, ok = 0, wild = 0; const bad: string[] = [];
  for (let k = 0; k < 14; k++) {
    const N = nav.nodes[(k * 37) % nav.nodes.length], M = nav.nodes[(k * 61 + 20) % nav.nodes.length]; if (Math.hypot(N.x - M.x, N.z - M.z) < 250) continue; const s = nav.snap({ x: N.x, y: N.y, z: N.z }, undefined, 60, true)!; r.modes.setGoal(null); const c = nav.pointAt(nav.edges[s.edge], Math.min(nav.edges[s.edge].len / 2, s.s + 20), { x: 0, y: 0, z: 0 }); r.g.vehicles.place(p, { x: c.x, y: c.y + 0.3, z: c.z }, nav.headingAt(nav.edges[s.edge], s.s), 20, true); r.modes.setGoal({ kind: 'point', id: 'u' + k, name: 'U', pos: { x: M.x, y: M.y, z: M.z } } as never);
    let cur: any = null, green = 0, was = false, over = false, t = 0; const slack = rnd.range(0.1, 0.32);
    r.drive(() => {
      const T = v.turn as any, C = p.corner; if ((C as any).wild && !was) { wild++; bad.push(`WILD ${p.pos.x.toFixed(0)},${p.pos.z.toFixed(0)}`); } was = (C as any).wild; if (!T || p.wrecked) { thumb(r, 0); return; } if (!cur || Math.hypot(cur.x - T.x, cur.z - T.z) > 22) { if (!cur && Math.abs(T.angle) < 2.3 /* turning round at the end of a street is another matter */) { cur = { x: T.x, z: T.z, to: T.to, a: T.angle, r: T.r ?? 0, t: 0, best: 9, bd: 0 }; green = 0; over = false; } }
      if (!cur) { thumb(r, 0); return; } const mine = Math.hypot(cur.x - T.x, cur.z - T.z) < 22; if (C.booked && mine) green += 1 / 60; if (green > slack) over = true; thumb(r, mine && C.asks && !over ? -Math.sign(T.angle) : 0);
    });
    r.until(() => { t += 1 / 60; if (cur && cur.r > 40) { /* the road itself bends: on the way behind it is taken */ cur.t += 1 / 60; if (cur.t > 6) { if (over) { n++; if (v.compass) bad.push(`long ${cur.x.toFixed(0)},${cur.z.toFixed(0)}`); else ok++; } cur = null; } } else if (cur) { cur.t += 1 / 60; const d = Math.hypot(p.pos.x - cur.x, p.pos.z - cur.z), miss = Math.abs(wrapPi(headingOf(p.vel.x, p.vel.z) - cur.to)); if (over && d < 70 && cur.t > 0.5) { if (miss < cur.best) { cur.best = miss; cur.bd = d; } } if (over && d < 60 && d > 25 && Math.abs(wrapPi(headingOf(p.vel.x, p.vel.z) - cur.to)) < 0.4) { n++; ok++; cur = null; } else if (over && (d > 75 && cur.t > 5 && Math.abs(wrapPi(headingOf(p.vel.x, p.vel.z) - cur.to)) > 0.5 && (p.pos.x - cur.x) * p.vel.x + (p.pos.z - cur.z) * p.vel.z > 0)) { n++; bad.push(`${cur.x.toFixed(0)},${cur.z.toFixed(0)} a ${cur.a.toFixed(1)} best ${cur.best.toFixed(2)} at ${cur.bd.toFixed(0)} m, now ${d.toFixed(0)}`); cur = null; } else if (cur.t > 14) cur = null; } return !r.modes.goal; }, 45);
  }
  console.log(`usual thumb: corners ${n}, clean ${ok}, off into the field ${wild}`, bad.join(' | ')); expect(n).toBeGreaterThan(20); expect(wild).toBeLessThanOrEqual(1); expect(ok / n, 'v0.3 before this rule: 39 of 42').toBeGreaterThanOrEqual(0.9); r.modes.setGoal(null); r.menu();
}, SLOW);
