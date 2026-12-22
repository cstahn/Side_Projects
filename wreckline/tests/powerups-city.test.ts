import { expect, test } from 'vitest';
import type { Lane, Vehicle } from '../src/core/types';
import { headingOf, wrapPi } from '../src/core/math';
import { IDS } from '../src/powerups/defs';
import { layout } from '../src/powerups/pickups';
import { census, rig, type Rig } from './powerups-rig';

/** A plain lane follower, enough to keep cars moving through the real streets. */
function driver(r: Rig, v: Vehicle, speed: number) {
  let lane: Lane | null = null, s = 0, stuck = 0, down = 0; const p = { pos: { x: 0, y: 0, z: 0 }, dir: { x: 0, y: 0, z: 0 } }, w = r.g.world;
  return () => {
    if (v.wrecked) { if ((down += 1) > 150) { down = 0; const q = w.resetPoint(v.pos, headingOf(v.fwd.x, v.fwd.z)); r.v.place(v, q.pos, q.heading, 12, true); lane = null; } return; }
    if (!lane || Math.hypot(p.pos.x - v.pos.x, p.pos.z - v.pos.z) > 45) { const n = w.nearestLane(v.pos, 80); if (!n) { v.input.throttle = 1; return; } lane = n.lane; s = n.s; w.laneAt(lane, s, p); }
    for (let k = 0; k < 40 && Math.hypot(p.pos.x - v.pos.x, p.pos.z - v.pos.z) < 9 + v.speed * 0.5; k++) { s += 2; if (s > lane.len) { lane = w.lanes[lane.next[r.g.rng.int(0, lane.next.length - 1)]]; s = 0; } w.laneAt(lane, s, p); }
    const e = wrapPi(headingOf(p.pos.x - v.pos.x, p.pos.z - v.pos.z) - headingOf(v.fwd.x, v.fwd.z)), sharp = Math.abs(e); v.input.steer = Math.max(-1, Math.min(1, -e * 2.4)); v.input.throttle = v.speed < speed * (sharp > 0.5 ? 0.4 : 1) ? 1 : 0; v.input.brake = v.speed > speed * (sharp > 0.5 ? 0.5 : 1.2) ? 0.7 : 0; v.input.boost = false;
    stuck = v.speed < 2 ? stuck + 1 : 0; if (stuck > 100) { stuck = 0; const q = w.resetPoint(v.pos); r.v.place(v, q.pos, q.heading, 10, true); lane = null; }
  };
}

test('the real city: capsules lie on real roads, spread out, never in a wall', async () => {
  const r = await rig({ city: true }), pts = layout(r.g.world); expect(pts.length).toBeGreaterThan(12); expect(pts.length).toBeLessThan(171);
  for (const p of pts) { expect(Math.abs(r.g.world.groundY(p.x, p.z) - p.y)).toBeLessThan(0.6); expect(r.g.world.nearestLane(p, 6)!.dist).toBeLessThan(0.8); const h = r.phys.ray({ x: p.x, y: p.y + 6, z: p.z }, { x: 0, y: -1, z: 0 }, 5, 1); expect(h === null || h.point.y < p.y + 0.5).toBe(true); }
}, 60000);

test('the real city: 100 seconds of everybody using everything, with real traffic', async () => {
  const r = await rig({ city: true, traffic: true }), start = r.g.world.spawn('start'); r.v.place(r.me, start.pos, start.heading, 15, true); r.p.autoRivals = true; r.p.pickups.enabled = true; r.g.modes.view.racers = 4;
  const cars = [r.me]; for (let i = 0; i < 3; i++) { const v = r.car(['rivet', 'vesper', 'tusk'][i], 'rival', start.pos.x + (i % 2 ? 4 : -4), start.pos.z + 8 + i * 7, start.heading, 15); cars.push(v); }
  const go = cars.map((v, i) => driver(r, v, 30 + i * 3)), used = new Set<string>(); let next = 0, bad = 0, low = 0; r.auto.set(r.me, () => go.forEach((f) => f())); const c0 = census(r);
  for (let i = 0; i < 100 * 60; i++) {
    if (i % 150 === 75) { const v = cars[(i / 150 | 0) % 4]; if (!v.wrecked) { r.p.give(v, IDS[next % 10]); if (v !== r.me) next++; else if (r.p.use(v)) next++; } } if (i % 40 === 0 && r.p.held(r.me)) r.p.use(r.me);
    r.step(); for (const v of r.v.list) { if (!Number.isFinite(v.pos.x + v.pos.y + v.pos.z + v.speed)) bad++; if (v.pos.y < -30) low++; }
  }
  for (const e of r.of('powerupUse')) used.add(e.id); const uses = r.of('powerupUse').length, got = r.of('powerupGet').length; console.log(`city soak: ${uses} uses, ${got} pick-ups and gifts, ${r.of('wreck').length} wrecks, kinds ${[...used].join(' ')}`);
  expect(bad).toBe(0); expect(low).toBe(0); expect(used.size).toBeGreaterThanOrEqual(8); expect(uses).toBeGreaterThan(20); r.p.reset!(); const c = census(r); expect(c.joints).toBe(0); expect(c.out).toBe(0); expect(c.lights).toBe(0); expect(c.bodies - c0.bodies).toBeLessThan(40);
}, 240000);
