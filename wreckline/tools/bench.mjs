#!/usr/bin/env node
/* Processor time (not wall time, so a busy machine does not matter) of the physics step in the real map with n parked and moving cars.
   node tools/bench.mjs [cars=30] */
import { createServer } from 'vite';
const n = +(process.argv[2] ?? 30), srv = await createServer({ logLevel: 'error', server: { middlewareMode: true, hmr: false, watch: null }, appType: 'custom' }), L = (m) => srv.ssrLoadModule(m);
const { Events } = await L('/src/core/events.ts'), { Rng } = await L('/src/core/rng.ts'), P = await L('/src/physics/physics.ts'), { createWorld } = await L('/src/world/world.ts'), { createVehicles } = await L('/src/vehicle/vehicles.ts');
await P.initRapier(); const events = new Events(), physics = new P.Physics(events), g = { events, physics, rng: new Rng(3), time: { now: 0, real: 0, scale: 1, frame: 0 }, playing: true, sky: { w: { wet: 0, storm: 0, wind: 0 } }, settings: { v: {} } };
const cpu = (f) => { const a = process.cpuUsage(); f(); const b = process.cpuUsage(a); return (b.user + b.system) / 1000; };
let w; console.log('map build', cpu(() => { w = createWorld(g); }).toFixed(0), 'ms;', JSON.stringify(w.stats)); g.world = w; const V = (g.vehicles = createVehicles(g)); const o = { pos: { x: 0, y: 0, z: 0 }, dir: { x: 0, y: 0, z: 0 } };
const step = (k) => { let js = 0, ph = 0; for (let i = 0; i < k; i++) { js += cpu(() => V.fixedUpdate(1 / 60)); ph += cpu(() => physics.step(1 / 60)); js += cpu(() => V.postPhysics?.(1 / 60)); g.time.now += 1 / 60; } return `physics ${(ph / k).toFixed(3)} ms, vehicle code ${(js / k).toFixed(3)} ms per step, ${physics.stats.bodies} active bodies, ${physics.stats.colliders} colliders`; };
V.setPlayerCar('rivet'); const s = w.spawn('start'); V.place(V.player, s.pos, s.heading, 30, true); console.log('1 car:   ', step(200));
const R = w.lanes.filter((l) => l.len > 60); for (let i = 0; i < n; i++) { w.laneAt(R[(i * 7) % R.length], 20 + (i % 3) * 12, o); const c = V.spawn(['sedan', 'van', 'hatch'][i % 3], 'traffic', o.pos, Math.atan2(-o.dir.x, -o.dir.z), { speed: 10 }); c.input.throttle = 0.4; }
console.log(n + ' cars:', step(300)); for (const v of V.list) v.input.throttle = 1; console.log('flat out:', step(300)); for (const v of V.list) V.kick(v, { x: 9000, y: 9000, z: 4000 }); console.log('tumbling:', step(200));
await srv.close(); process.exit(0);
