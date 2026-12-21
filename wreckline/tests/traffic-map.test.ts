import { expect, test } from 'vitest';
import type { Game } from '../src/core/contracts';
import { Events } from '../src/core/events';
import { Rng } from '../src/core/rng';
import { initRapier, Physics } from '../src/physics/physics';
import { createVehicles } from '../src/vehicle/vehicles';
import { createTraffic } from '../src/traffic/traffic';
import { World } from '../src/world/world';
import { overlap } from './traffic-bench';

/** The real map of the game, without pictures: real kerbs, buildings and lanes. */
test('the real city: lanes are sound and traffic lives there for 3 minutes', async () => {
  await initRapier(); const events = new Events(), physics = new Physics(events), time = { now: 0, real: 0, scale: 1, frame: 0 }, g: any = { events, rng: new Rng(5), time, physics, sky: { w: { wet: 0.6 } } };
  const world = new World({ physics } as Partial<Game>); g.world = world; physics.step(1 / 60); const vehicles = (g.vehicles = createVehicles(g)), T = createTraffic(g as Game);
  expect(world.graph.problems).toEqual([]);
  // every lane lies on the ground, clear of walls
  const o = { pos: { x: 0, y: 0, z: 0 }, dir: { x: 0, y: 0, z: 0 } };
  for (const l of world.graph.lanes) for (let s = 1; s < l.len; s += 6) { world.laneAt(l, s, o); expect(Math.abs(world.groundY(o.pos.x, o.pos.z) - o.pos.y), `lane ${l.id} on ${l.road} at ${o.pos.x.toFixed(0)}, ${o.pos.z.toFixed(0)}`).toBeLessThan(0.35); }
  const at = world.spawn('start'); vehicles.autoReset = false; vehicles.place(vehicles.player, { x: -60, y: 0.2, z: -55 }, at.heading, 0, true); // parked on the plaza
  let hits = 0, over = 0, stuck = 0, speed = 0, n = 0, crossings = 0; const log: string[] = [], lane = new Map<unknown, unknown>(); events.on('impact', (e) => { if (e.a.kind === 'traffic') { hits++; if (log.length < 12) log.push(`${time.now.toFixed(1)} ${e.a.def.id} ${e.b?.def.id ?? 'world'} ${e.speed.toFixed(1)} m/s at ${e.point.x.toFixed(0)}, ${e.point.z.toFixed(0)}`); } });
  for (let i = 0; i < 180 * 60; i++) {
    const dt = 1 / 60; world.fixedUpdate(dt); T.fixedUpdate(dt); vehicles.fixedUpdate!(dt); physics.step(dt); vehicles.postPhysics!(dt); T.update(); time.now += dt;
    for (const p of T.pods) { speed += p.v.speed; n++; if (p.stuck > stuck) { stuck = p.stuck; } if (lane.get(p) !== p.lane) { if (p.lane.kind === 'turn') crossings++; lane.set(p, p.lane); } }
    if (i % 6 === 0) for (let a = 0; a < T.pods.length; a++) for (let b = a + 1; b < T.pods.length; b++) if (overlap(T.pods[a].v, T.pods[b].v) > 0.05) { over++; if (log.length < 12) log.push(`${time.now.toFixed(1)} overlap ${T.pods[a].v.def.id} ${T.pods[b].v.def.id} at ${T.pods[a].v.pos.x.toFixed(0)}, ${T.pods[a].v.pos.z.toFixed(0)}`); }
  }
  console.log(`real map: ${T.count} cars, ${crossings} crossings, mean ${((speed / n) * 3.6).toFixed(0)} km/h, longest wait ${stuck.toFixed(0)} s, ${hits} hits, ${over} overlaps\n${log.join('\n')}`);
  expect(hits).toBe(0); expect(over).toBe(0); expect(crossings).toBeGreaterThan(80); expect(speed / n).toBeGreaterThan(3);
}, 120_000);
