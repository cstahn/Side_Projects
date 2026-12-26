/** BACK TO THE RACE: only for whoever is really lost, back where the car is, multiplier and all. And what the list says while the car is off the roads is what is really left. */
import { expect, test } from 'vitest';
import { headingOf } from '../src/core/math';
import { rig, type Rig } from './modes-kit';

const SLOW = 280000, P = (r: Rig) => r.g.vehicles.player;
test('beside the road, at speed, straight at the next place: never offered. Away from it over open ground: offered within five seconds, and pressing it keeps place, metres and multiplier', async () => {
  const r = await rig(7), v = r.modes.view, say: string[] = []; let beside = 0, away = 0, asked = 0;
  for (const id of ['race-glass', 'race-candy', 'race-rust', 'race-red']) {
    r.start('race', id); r.g.traffic.density = 0; expect(r.until(() => v.phase === 'play', 14)).toBe(true); r.input.override = { steer: 0, throttle: 0, brake: 0, drift: false, boost: false, pitch: 0 }; r.secs(1); const R = r.modes.raceRules, N = R.nav!, c = R.open!.cps[R.me.e.next], o = r.input.override!;
    // on the pavement of a straight road that leads there: 4 m beyond the kerb
    for (const e of N.edges) {
      if (beside >= 14 || e.cut || e.len < 90) continue; const a = N.pointAt(e, e.len * 0.2, { x: 0, y: 0, z: 0 }), b = N.pointAt(e, e.len * 0.2 + 60, { x: 0, y: 0, z: 0 }), h = N.headingAt(e, e.len * 0.2), d0 = Math.hypot(a.x - c.x, a.z - c.z), d1 = Math.hypot(b.x - c.x, b.z - c.z); if (d0 > 320 || d0 - d1 < 45 || d1 < 60) continue;
      const x = a.x + Math.cos(h) * (e.half + 4), z = a.z - Math.sin(h) * (e.half + 4), y = r.g.world.groundY(x, z); if (Math.abs(y - a.y) > 1) continue; r.g.vehicles.place(P(r), { x, y: y + 0.1, z }, h, 38, true); o.throttle = 1; let on = 0, near = 0, was = 1e9; r.until(() => { near += 1 / 60; const d = Math.hypot(P(r).pos.x - c.x, P(r).pos.z - c.z); if (P(r).wrecked || P(r).speed < 25 || d > was) return true; was = d; if (v.lost) on++; return near > 1.6; }, 2); if (near < 0.8) continue; beside++; if (on) say.push(`${id}: offered on the pavement ${on} steps`);
    }
    // off into the open, away from the place
    r.g.vehicles.place(P(r), { ...N.pointAt(N.edges[R.way!.at ? (R.way as any).roads[0] : 0], 5, { x: 0, y: 0, z: 0 }) }, 0, 0, true); r.secs(0.3); let t = 0; const dx = P(r).pos.x - c.x, dz = P(r).pos.z - c.z; r.g.vehicles.place(P(r), { ...P(r).pos }, headingOf(dx, dz), 15, true); o.throttle = 0.5; r.g.score.action('smash', 'X', 900); r.until(() => { t += 1 / 60; o.throttle = P(r).speed > 16 ? 0 : 0.6; return !!v.lost || P(r).wrecked; }, 5.5); if (P(r).wrecked || !v.lost) { say.push(`${id}: driving away for ${t.toFixed(1)} s, not offered${P(r).wrecked ? ' (wreck)' : ''}`); continue; } away++;
    r.g.score.action('smash', 'Y', 900); r.g.score.action('smash', 'Z', 900); const e = R.me.e, total = e.total, place = R.me.place, m = r.g.score.chain.mult, at = { ...P(r).pos }, far = (R as any).peak.top - total; expect(r.g.score.chain.active).toBe(true); r.input.press('reset'); r.frame(2); (R.open as any).measure(e, P(r).pos); asked++; const back = total - e.total; say.push(`${id}: offered after ${t.toFixed(1)} s, ${back.toFixed(0)} m further back, ${Math.hypot(at.x - P(r).pos.x, at.z - P(r).pos.z).toFixed(0)} m from where it was`);
    expect(back, id).toBeLessThan(80); /* far off the course it goes back onto it, behind the furthest place it has been to; else not one metre is won */ if (far > 115) expect(back, id).toBeGreaterThan(-far + 60); else { expect(back, id).toBeGreaterThan(-4); expect(Math.abs(R.me.place - place), id).toBeLessThan(2); } expect(v.lost).toBe(false); expect(r.g.score.chain.active, id).toBe(true); expect(r.g.score.chain.mult, id).toBeGreaterThanOrEqual(m); r.menu(); r.secs(0.1);
  }
  console.log(`${beside} times beside the road, ${away} times away, ${asked} asked\n` + say.join('\n')); expect(beside).toBeGreaterThan(5); expect(away).toBeGreaterThan(1); expect(say.filter((q) => /pavement/.test(q))).toEqual([]);
}, SLOW);
test('far out on the grass the lead shrinks with every metre in the wrong direction, whatever road happens to be nearest', async () => {
  const r = await rig(3), v = r.modes.view; r.start('race', 'race-red'); expect(r.until(() => v.phase === 'play', 14)).toBe(true); const O = r.modes.raceRules.open!, N = r.modes.raceRules.nav!; let tried = 0, wrong = 0;
  for (let k = 0; k < 400 && tried < 30; k++) {
    const a = k * 2.399, d = 60 + (k * 37) % 420, c = O.cps[0], p = { x: c.x + Math.cos(a) * d, y: 0, z: c.z + Math.sin(a) * d }; p.y = r.g.world.groundY(p.x, p.z); const s = N.snap(p, undefined, 90); if (s && s.dist < N.edges[s.edge].half + 40) continue; const e = O.enter(90, p); for (let i = 0; i < 8; i++) O.follow(e, p); const total = e.total, ux = Math.cos(a), uz = Math.sin(a); let q = { ...p }, far = 0; // 1 m a step, straight away from the place
    for (; far < 60; far += 1) { q = { x: q.x + ux, y: q.y, z: q.z + uz }; const n = N.snap(q, undefined, 90); if (n && n.dist < N.edges[n.edge].half + 13) break; O.follow(e, q); } if (far < 25) continue; tried++; if (e.total > total - (far - 8)) wrong++;
  } O.entries.delete(90); console.log(`${tried} walks over open ground, ${wrong} where the lead did not shrink`); expect(tried).toBeGreaterThan(5); expect(wrong).toBe(0); r.menu();
}, SLOW);
