/** BACK TO THE RACE from far away puts the car back onto the course; RESET in free roam does not put it in front of the wreck it hit, and works for a car that is trapped although it rocks. */
import { expect, test } from 'vitest';
import { canReset } from '../src/modes/respawn';
import { headingOf, wrapPi } from '../src/core/math';
import { BOWL } from '../src/world/districts/redrock-roads';
import { rig, type Rig } from './modes-kit';
import { toCorner } from './back-kit';

const SLOW = 400000, P = (r: Rig) => r.g.vehicles.player as any;
test('half a mile off the course: back onto it, 80 to 150 m before the furthest place of this leg nearly always, facing the way, with time for the next corner', async () => {
  const r = await rig(4), v = r.modes.view, rnd = r.g.rng, say: string[] = [], L: number[] = [], odd: string[] = []; let soon = 0, turned = 0;
  for (const [k, id] of ['rw-night-shift', 'race-glass', 'glass-humps', 'race-candy', 'race-red', 'race-rust', 'city-1', 'race-lumen'].entries()) {
    r.bot('racer', k + 3); r.start('race', id); if (!r.until(() => v.phase === 'play', 14)) throw new Error(id); const R = r.modes.raceRules, O = R.open!, e = R.me.e, N = R.nav!, own = (r.robot as any).inp, top = new Map<number, number>(), step = R.step.bind(R); R.step = (dt: number) => { step(dt); const k = e.count * 100 + e.next; top.set(k, Math.max(top.get(k) ?? -1e9, e.total)); }; r.secs(6);
    for (let i = 0; i < 4 && v.phase === 'play'; i++) {
      r.secs(rnd.range(3, 7)); if (v.phase !== 'play' || P(r).wrecked) continue; const p = P(r), before = Math.max(e.total, top.get(e.count * 100 + e.next) ?? -1e9) /* the furthest place of this leg, noted here and not asked of the game: after a try that was called off the car still stands far away */, n = e.count, c = O.cps[e.next], from = { ...p.pos }; let q = null as { x: number; y: number; z: number } | null;
      for (let t = 0; t < 400 && !q; t++) { const x = N.edges[Math.floor(rnd.next() * N.edges.length)]; if (x.cut || x.len < 60) continue; const y = N.pointAt(x, x.len / 2, { x: 0, y: 0, z: 0 }), d = Math.hypot(y.x - from.x, y.z - from.z); if (d > 300 && d < 900 && N.distance(c.field, c.goal, y) > e.dist + 250 && Math.hypot(y.x - c.x, y.z - c.z) > 150) q = y; } if (!q) continue;
      r.input.override = { steer: 0, throttle: 0, brake: 1, drift: false, boost: false, pitch: 0 }; p.body.setLinvel({ x: 0, y: 0, z: 0 }, true); p.body.setTranslation({ x: q.x, y: q.y + 1, z: q.z }, true); r.secs(2.5); { const K = (R as any).peak, real = N.distance(c.field, c.goal, K.pos); if (e.count === n && !O.scramble && Math.abs(real - K.left) > 100) odd.push(`${id}: the furthest place has ${K.left.toFixed(0)} m to go in the book, and ${real.toFixed(0)} by road`); } if (e.count !== n || p.wrecked || v.phase !== 'play') { r.input.override = own; continue; }
      let resets = 0; const off = r.g.events.on('playerReset', () => { resets++; }); r.input.press('reset'); r.until(() => resets > 0, 1); (off as unknown as () => void)?.(); r.input.override = own; expect(resets, id).toBeGreaterThan(0); (O as any).measure(e, p.pos); const S = R.way!.strip!, face = Math.abs(wrapPi(S.heading(R.way!.at!.s) - headingOf(p.fwd.x, p.fwd.z))), t = toCorner(R) / Math.max(1, p.speed), back = before - e.total; if (!O.scramble) L.push(back); if (t < 2.6) soon++; if (face > 0.6) turned++;
      say.push(`${id}: ${Math.hypot(q.x - from.x, q.z - from.z).toFixed(0)} m away, back ${back.toFixed(0)} m before where it had been (${Math.hypot(p.pos.x - from.x, p.pos.z - from.z).toFixed(0)} m by air), next corner in ${t.toFixed(1)} s, ${(face * 57).toFixed(0)} deg off`);
    } R.step = step; delete (R as any).step; r.menu(); r.secs(0.1);
  }
  L.sort((a, b) => a - b); console.log(say.join('\n') + `\n${L.length}: middle ${L[L.length >> 1]?.toFixed(0)}, least ${L[0]?.toFixed(0)}, most ${L[L.length - 1]?.toFixed(0)}, corner too soon ${soon}, turned ${turned}`); expect(odd, 'the metres of one place with the position of another').toEqual([]); expect(L.length).toBeGreaterThan(12); expect(L[Math.floor(L.length * 0.1)]).toBeGreaterThan(60); expect(L[0]).toBeGreaterThan(-5); expect(L[Math.floor(L.length * 0.9)]).toBeLessThan(190); expect(L[L.length - 1]).toBeLessThan(400); /* once in thirty the best place cannot be stood on: then the last checkpoint */ expect(turned).toBe(0); expect(soon).toBeLessThanOrEqual(L.length * 0.15);
}, SLOW);
test('through the ground in one piece: the mode says where to, not the nearest road. In a race never a metre won, in the arena back inside the Bowl', async () => {
  const r = await rig(5), v = r.modes.view, sink = (x: number, z: number, y: number): number => { let n = 0; const off = r.g.events.on('playerReset', () => { n++; }) as unknown as () => void; P(r).body.setLinvel({ x: 0, y: -2, z: 0 }, true); P(r).body.setTranslation({ x, y: y - 16, z }, true); r.until(() => n > 0, 3); off(); return n; }; let n = 0;
  for (const id of ['race-glass', 'race-red', 'race-rust']) {
    r.bot('racer', 5); r.start('race', id); expect(r.until(() => v.phase === 'play', 14)).toBe(true); r.secs(4); const R = r.modes.raceRules!, e = R.me.e, S = R.way!.strip!, best = e.best, count = e.count, s = Math.min(S.len - 20, R.way!.at!.s + 90), q = S.place(s, S.read(S.half, s) + 24, { x: 0, y: 0, z: 0 }), y = r.g.world.groundY(q.x, q.z); if (!Number.isFinite(y)) continue;
    expect(sink(q.x, q.z, y), id).toBe(1); expect(e.count, id).toBe(count); (R.open as any).measure(e, P(r).pos); console.log(`${id}: best ${best.toFixed(0)}, sunk ${e.total > best ? '' : 'and '}back at ${e.total.toFixed(0)}, ${P(r).speed.toFixed(0)} m/s`); expect(e.total, `${id}: metres won`).toBeLessThan(best + 3); expect(Math.abs(wrapPi(R.way!.strip!.heading(R.way!.at!.s) - headingOf(P(r).fwd.x, P(r).fwd.z))), id).toBeLessThan(0.6); n++; r.bot(null); r.menu(); r.frame(3);
  } expect(n).toBeGreaterThan(1);
  r.start('arena', 'arena-bowl'); expect(r.until(() => v.phase === 'play', 14)).toBe(true); const x = BOWL.x + BOWL.rx * 1.35, y = r.g.world.groundY(x, BOWL.z); expect(sink(x, BOWL.z, Number.isFinite(y) ? y : BOWL.floor)).toBe(1); expect(Math.hypot((P(r).pos.x - BOWL.x) / BOWL.rx, (P(r).pos.z - BOWL.z) / BOWL.rz)).toBeLessThan(1); r.menu(); r.frame(3);
}, SLOW);
test('free roam: the burning bus is gone when the car comes back, and a trapped car may be reset although it rocks', async () => {
  const r = await rig(6); r.start('roam'); r.secs(1); r.input.override = { steer: 0, throttle: 0, brake: 0, drift: false, boost: false, pitch: 0 }; const g = r.g, V = g.vehicles; let met = 0, gone = 0;
  for (let i = 0; i < 6; i++) {
    r.until(() => !P(r).wrecked && P(r).speed > 12, 3); const p = P(r), at = (d: number) => ({ x: p.pos.x + p.fwd.x * d, y: p.pos.y + 0.3, z: p.pos.z + p.fwd.z * d }), bus = V.spawn('bus', 'traffic', at(24), headingOf(p.fwd.x, p.fwd.z) + Math.PI / 2, { speed: 0, loose: true }); if (i & 1) V.wreck(bus, 1, 'player' as never, 1); /* the others only stand across the road */ V.wreck(p, 0, 'traffic' as never, 1); r.secs(0.5); r.input.press('reset'); r.until(() => !P(r).wrecked, 4); met++;
    const q = P(r); if (!V.list.some((o) => { const x = o.pos.x - q.pos.x, z = o.pos.z - q.pos.z, on = x * q.fwd.x + z * q.fwd.z; return o.kind === 'traffic' && (o.wrecked || o === bus) && on > 0 && on < 100 && Math.abs(x * q.fwd.z - z * q.fwd.x) < 6; })) gone++; r.secs(1);
  } expect(gone).toBe(met);
  const p = P(r); r.secs(1); const c = { ...p.pos }; let t = 0, no = 0, yes = 0; r.until(() => { t += 1 / 60; const s = Math.sin(t * 5) > 0 ? 1 : -1; p.body.setLinvel({ x: p.fwd.x * 6.5 * s, y: 0, z: p.fwd.z * 6.5 * s }, true); if (p.speed > 5.5) { if (t < 1.8) { if (canReset(p)) no++; } else if (t > 2.4 && canReset(p)) yes++; } return t > 4; }, 5); expect(no).toBe(0); expect(yes).toBeGreaterThan(20); void c;
  r.input.press('reset'); r.frame(3); expect(canReset(p) && p.speed > 5).toBe(false); r.menu();
}, SLOW);
