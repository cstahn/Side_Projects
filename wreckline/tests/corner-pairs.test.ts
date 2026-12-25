/**
 * Two corners close together: the thumb is held for the SECOND one (the small arrow on the sign) while the car is still going round the first, for less than half a second, and never again.
 */
import { expect, test } from 'vitest';
import type { Car } from '../src/vehicle/sim';
import { headingOf, wrapPi } from '../src/core/math';
import { noSay, signOf } from '../src/vehicle/corner';
import { navOf } from '../src/rivals/nav';
import { rig, type Rig } from './modes-kit';

const SLOW = 900_000, HOLD = 27 /* 0.45 s */, CLOSE = 120;
/** Drives the sign. Every corner that comes within CLOSE metres after another one is ordered during that one: `when` = seconds after the car has begun to turn in. */
function thumbs(r: Rig, when: number) {
  const v = r.modes.view, P = () => r.g.vehicles.player as Car, I = r.input.drive, S = noSay(), O = { pairs: 0, booked: 0, taken: 0, bad: [] as string[] };
  let pair: { x: number; z: number; to: number; side: number; got: boolean; turned: boolean; seen: boolean; first: { x: number; z: number } } | null = null, t = 0, hold = 0, wait = 0, dead = 0, key = '', let_ = false;
  const done = (why: string) => { const q = pair!; O.pairs++; if (q.got) O.booked++; if (q.turned) O.taken++; if (!q.got || !q.turned) O.bad.push(`${q.x.toFixed(0)},${q.z.toFixed(0)} ${q.side > 0 ? 'L' : 'R'} ${q.got ? 'booked' : 'NOT BOOKED'} ${q.turned ? 'taken' : 'missed'} ${why}`); pair = null; };
  r.drive(() => {
    const p = P(), T = v.turn as any, N = v.turn2 as any; Object.assign(I, { steer: 0, throttle: 1, brake: 0, drift: v.phase === 'countdown', boost: false, pitch: 0 }); if (v.phase !== 'play') return;
    if (p.wrecked) { pair = null; if (++dead > 40) { dead = 0; r.input.press('reset'); } return; } dead = 0; const s = signOf(p.corner, T, p.speed, true, S);
    if (T && s.turning && T.dist < 3 && !pair && N && N.dist < CLOSE && Math.hypot(N.x - T.x, N.z - T.z) < CLOSE + 25 && Math.abs(N.angle) > 0.6) { pair = { x: N.x, z: N.z, to: N.to, side: Math.sign(N.angle), got: false, turned: false, seen: false, first: { x: T.x, z: T.z } }; t = 0; hold = HOLD; } // from here on the thumb is for the next one only
    if (pair) {
      t += 1 / 60; const d = Math.hypot(p.pos.x - pair.x, p.pos.z - pair.z), on = !!T && Math.hypot(T.x - pair.x, T.z - pair.z) < 22; if (t > when && hold > 0) { hold--; I.steer = -pair.side; } if (on) pair.seen = true; if (on && s.got) pair.got = true;
      if (Math.abs(wrapPi(headingOf(p.vel.x, p.vel.z) - pair.to)) < 0.35 && d < 45 && pair.seen && (pair.got || !on)) { pair.turned = true; done(''); } else if (p.stun > 0.15) pair = null; else if (t > 9 || d > 170) done(`${d.toFixed(0)} m away`); if (pair) return;
    }
    if (!T) return; const k = `${Math.round(T.x / 8)},${Math.round(T.z / 8)}`; if (k !== key) { key = k; wait = 0; let_ = false; } if (s.lost) let_ = false; if (s.got) let_ = true; if (s.armed && !let_ && ++wait > 12) I.steer = -Math.sign(T.angle);
  });
  return O;
}
const say = (n: string, O: ReturnType<typeof thumbs>): void => console.log(`${n}: pairs ${O.pairs}, booked ${((O.booked / Math.max(1, O.pairs)) * 100).toFixed(1)} %, taken ${((O.taken / Math.max(1, O.pairs)) * 100).toFixed(1)} %`, O.bad.slice(0, 40).join(' | '));

test('Lumen Dash and Curtain Call: the second corner of a pair is booked during the first', async () => {
  const r = await rig(4), v = r.modes.view; let n = 0, b = 0, k = 0; for (const id of ['race-lumen', 'glass-curtain']) for (const when of [0.05, 0.3, 0.6]) {
    await r.thumb(); r.input.override = null; const O = thumbs(r, when); r.start('race', id); r.until(() => v.phase === 'play', 14); r.g.traffic.density = 0; r.g.rivals.clear(); for (const q of [...r.g.vehicles.list]) if (q.kind === 'traffic') r.g.vehicles.despawn(q);
    r.until(() => v.phase !== 'play' || !!r.modes.raceRules.me.e.finished, 150); say(`${id} +${when}`, O); n += O.pairs; b += O.booked; k += O.taken; r.menu(); r.secs(0.2);
  } expect(n).toBeGreaterThan(8); expect(b / n).toBeGreaterThanOrEqual(0.95); expect(k / n).toBeGreaterThanOrEqual(0.95);
}, SLOW);

test('every pair of corners in the city that lies closer than 120 m', async () => {
  const r = await rig(5), v = r.modes.view, nav = navOf(r.g.world as never)!, E = nav.edges, p = r.g.vehicles.player; await r.thumb(); r.input.override = null; const O = { pairs: 0, booked: 0, taken: 0, bad: [] as string[] };
  const sharp = (a: number, b: number): number => { const d = Math.abs(wrapPi(b - a)); return d > 0.75 && d < 2 ? 1 : 0; }, L: [number, number, number][] = [];
  for (const m of E) { if (m.cut || m.len > CLOSE || m.len < 40 || m.wind > 0.3) continue; for (const a of E) { if (a.b !== m.a || a.cut || a.id === m.back || a.len < 60 || !sharp(a.h1, m.h0)) continue; for (const b of E) if (b.a === m.b && !b.cut && b.id !== m.back && b.len > 50 && sharp(m.h1, b.h0)) L.push([a.id, m.id, b.id]); } }
  r.start('roam', 'free'); r.g.traffic.density = 0; (r.rivals as any).visitors = 0; r.g.rivals.clear(); (r.g.tasks as any).wait = 1e9; r.secs(0.5); let no = 0;
  for (let i = 0; i < L.length; i++) {
    const [a, m, b] = L[i].map((k) => E[k]), at = Math.max(4, a.len - 165), q = nav.pointAt(a, at, { x: 0, y: 0, z: 0 }), G = nav.pointAt(b, Math.min(b.len - 4, 75), { x: 0, y: 0, z: 0 }); for (const c of [...r.g.vehicles.list]) if (c.kind === 'traffic') r.g.vehicles.despawn(c); (r.g.traffic as any).density = 0;
    r.modes.setGoal(null); r.frame(2); const h = nav.headingAt(a, at); r.g.vehicles.place(p, { x: q.x + Math.cos(h) * 2, y: q.y + 0.3, z: q.z - Math.sin(h) * 2 }, h, 26, true); r.modes.setGoal({ kind: 'place', id: 't' + i, name: 'T', pos: G } as never); const o = thumbs(r, [0.05, 0.3, 0.6][i % 3]);
    r.until(() => o.pairs > 0 || Math.hypot(p.pos.x - G.x, p.pos.z - G.z) < 30, 13); if (!o.pairs) { no++; continue; } O.pairs++; O.booked += o.booked; O.taken += o.taken; if (o.bad.length) O.bad.push(`#${i} ${m.len.toFixed(0)} m ` + o.bad[0]);
  } say(`city, ${L.length} pairs, ${no} by another way`, O); r.modes.setGoal(null); r.menu(); expect(O.pairs).toBeGreaterThan(20); expect(O.booked / O.pairs).toBeGreaterThanOrEqual(0.95); expect(O.taken / O.pairs).toBeGreaterThanOrEqual(0.95);
}, SLOW);
