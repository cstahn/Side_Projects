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
  for (const l of world.graph.lanes) for (let s = 1; s < l.len; s += 6) { world.laneAt(l, s, o); const h = physics.ray({ x: o.pos.x, y: o.pos.y + 1.6, z: o.pos.z }, { x: 0, y: -1, z: 0 }, 4, 1); expect(Math.abs((h?.dist ?? 9) - 1.6), `lane ${l.id} on ${l.road} at ${o.pos.x.toFixed(0)}, ${o.pos.z.toFixed(0)}`).toBeLessThan(0.35); } // floors, not groundY: that one knows nothing of bridges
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

test('the real city at 45 m/s: something to hit all the time, nobody appears in view, cheap', async () => {
  await initRapier(); const events = new Events(), physics = new Physics(events), time = { now: 0, real: 0, scale: 1, frame: 0 }, g: any = { events, rng: new Rng(Number(process.env.SEED ?? 9)), time, physics, sky: { w: { wet: 0.6 } } };
  const world = new World({ physics } as Partial<Game>); g.world = world; physics.step(1 / 60); const vehicles = (g.vehicles = createVehicles(g)), T = createTraffic(g as Game), G = world.graph, pl = vehicles.player; vehicles.autoReset = false;
  const at = world.spawn('start'); vehicles.place(pl, at.pos, at.heading, 25, true); pl.collider.setCollisionGroups(0); // a ghost that follows the streets
  const n0 = G.nearestLane(at.pos, 40, at.heading)!, o = { pos: { x: 0, y: 0, z: 0 }, dir: { x: 0, y: 0, z: 0 } }, rng = new Rng(Number(process.env.SEED ?? 4)), ms: number[] = [], near = new Set<number>(); let L = n0.lane, s = n0.s, last = 0, longest = 0, first = 0, met = 0, popIn = 1e9, prev = new Set<number>(), spawned = 0, cars = 0, fewest = 99, where = '', low = '';
  for (let i = 0; i < 120 * 60; i++) {
    const dt = 1 / 60, v = 45; s += v * dt; while (s > L.len) { s -= L.len; const ok = L.next.map((k) => G.lanes[k]).filter((l) => l.turn !== 'uturn' && !G.lanes[l.next[0]].next.every((k) => G.lanes[k].turn === 'uturn')); L = ok.length ? rng.pick(ok) : G.lanes[L.next[0]]; }
    world.fixedUpdate(dt); T.fixedUpdate(dt); if (i > 60) ms.push(T.ms); G.laneAt(L, s, o); const h = Math.atan2(-o.dir.x, -o.dir.z); pl.body.setTranslation(o.pos, true); pl.body.setRotation({ x: 0, y: Math.sin(h / 2), z: 0, w: Math.cos(h / 2) }, true); pl.body.setLinvel({ x: o.dir.x * v, y: 0, z: o.dir.z * v }, true);
    vehicles.fixedUpdate!(dt); physics.step(dt); vehicles.postPhysics!(dt); time.now += dt; const now = new Set<number>();
    for (const p of T.pods) {
      const q = p.v.pos, dx = q.x - pl.pos.x, dz = q.z - pl.pos.z, d = Math.hypot(dx, dz), id = p.v.id; now.add(id);
      if (i > 5 && !prev.has(id)) { spawned++; if ((dx * pl.fwd.x + dz * pl.fwd.z) / d > 0.55) { // could the chase camera see its bonnet, middle or boot?
        const eye = { x: pl.pos.x - pl.fwd.x * 6, y: pl.pos.y + 2.5, z: pl.pos.z - pl.fwd.z * 6 };
        for (const k of [-1, 0, 1]) { const ex = q.x + p.v.fwd.x * p.v.def.half.z * k - eye.x, ey = q.y + 1.2 - eye.y, ez = q.z + p.v.fwd.z * p.v.def.half.z * k - eye.z, e = Math.hypot(ex, ey, ez); if (!physics.ray(eye, { x: ex / e, y: ey / e, z: ez / e }, e - 2, 1) && d < popIn) { popIn = d; where = `${p.v.def.id} on ${p.lane.road} at ${q.x.toFixed(0)}, ${q.y.toFixed(1)}, ${q.z.toFixed(0)} seen from ${eye.x.toFixed(0)}, ${eye.y.toFixed(1)}, ${eye.z.toFixed(0)}`; } }
      } }
      if (d < 13.5 && Math.abs(dx * pl.fwd.x + dz * pl.fwd.z) < 4 && !near.has(id)) { near.add(id); met++; first ||= time.now; longest = Math.max(longest, time.now - last); last = time.now; } else if (d > 50) near.delete(id);
    }
    prev = now; cars += T.count; if (i > 60 && T.count < fewest) { fewest = T.count; low = `${time.now.toFixed(0)} s on ${L.road} at ${pl.pos.x.toFixed(0)}, ${pl.pos.z.toFixed(0)}`; }
  }
  ms.sort((a, b) => a - b); console.log(`real map, 45 m/s: first car after ${first.toFixed(1)} s, ${met} met in 2 min, longest gap ${longest.toFixed(1)} s, ${spawned} spawned, ${(cars / 7200).toFixed(0)} cars on average, never under ${fewest} (${low}), nearest in view ${popIn > 1e8 ? 'none' : popIn.toFixed(0) + ' m, ' + where}, ${ms[ms.length >> 1].toFixed(3)} ms median, ${ms[Math.floor(ms.length * 0.95)].toFixed(3)} ms 95%, ${ms[ms.length - 1].toFixed(1)} ms worst`);
  expect(longest).toBeLessThan(6); expect(cars / 7200).toBeGreaterThan(20); expect(fewest).toBeGreaterThan(4); expect(popIn).toBeGreaterThan(95); /* the hill has one road, downtown has gaps between houses */ expect(ms[ms.length >> 1]).toBeLessThan(0.4);
}, 120_000);
