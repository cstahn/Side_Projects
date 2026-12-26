import { describe, expect, test } from 'vitest';
import type { Vehicle } from '../src/core/types';
import { Layer } from '../src/core/contracts';
import type { Pod } from '../src/traffic/pod';
import type { RoadGraphDef } from '../src/world/lanes';
import { bench, blocksOf, cityGrid, overlap, type Bench } from './traffic-bench';

/** One straight street, 900 m towards -Z. */
const street = (lanes: number, speed = 16): RoadGraphDef => ({ nodes: [{ id: 'a', x: 0, z: 0 }, { id: 'b', x: 0, z: -900 }], roads: [{ id: 'r', name: 'Long Street', district: 'candy', path: ['a', 'b'], lanes, speed }] });
const roadLanes = (b: Bench, forward = true) => b.graph.lanes.filter((l) => l.kind === 'road' && l.forward === forward);
const wreckAt = (b: Bench, def: string, x: number, z: number, heading = 0.5): Vehicle => { const w = b.g.vehicles.spawn(def, 'traffic', { x, y: 0, z }, heading, { speed: 0 }); b.g.vehicles.wreck(w, 1, 'ram', 1); return w; };

/** Runs a city without a player in it and writes down everything that goes wrong. */
async function watch(def: RoadGraphDef, minutes: number, seed: number) {
  const b = await bench(def, { blocks: blocksOf(), seed }), P = b.traffic.pods, r = { overlaps: 0, crashes: 0, lateRed: 0, crossings: 0, speed: 0, n: 0, ms: 0, steps: 0, offLane: 0, stuck: 0, flow: new Map<number, number>(), late: new Map<number, number>(), pods: 0 };
  b.events.on('impact', () => r.crashes++);
  const T = b.graph.timing, was = new Map<Pod, { lane: Pod['lane']; since: number }>(); let i = 0; const total = Math.round(minutes * 3600);
  b.step(total, () => {
    i++; r.ms += b.traffic.ms; r.steps++; r.pods = Math.max(r.pods, P.length);
    for (const p of P) {
      const w = was.get(p); if (!w) { was.set(p, { lane: p.lane, since: i }); continue; }
      if (w.lane !== p.lane) {
        if (p.lane.kind === 'turn' && w.lane.kind === 'road' && p.age > 0.5) {
          r.crossings++; const j = p.lane.junction; r.flow.set(j, (r.flow.get(j) ?? 0) + 1); if (i > total / 2) r.late.set(j, (r.late.get(j) ?? 0) + 1);
          // red began this long ago (the lights have an all-red gap for the last car through)
          if (w.lane.signal >= 0 && b.graph.signal(w.lane.signal, w.lane.signalPhase) === 'stop') { const cycle = 2 * (T.go + T.slow + T.clear), red = cycle - T.go - T.slow - b.graph.untilGreen(w.lane.signal, w.lane.signalPhase); if (red > T.clear) r.lateRed++; }
        }
        if (w.lane.left === p.lane.id || w.lane.right === p.lane.id) w.since = i; w.lane = p.lane;
      }
      r.speed += p.v.speed; r.n++; r.stuck = Math.max(r.stuck, p.stuck); if (i - w.since > 480 && p.offT === 0 && p.sw === 0 && !p.loose && p.v.speed > 3) r.offLane = Math.max(r.offLane, Math.abs(p.lat)); // settled in its lane
    }
    if (i % 6 === 0) for (let a = 0; a < P.length; a++) for (let c = a + 1; c < P.length; c++) if (overlap(P[a].v, P[c].v) > 0.05) r.overlaps++;
  });
  return { ...r, speed: r.speed / r.n, ms: r.ms / r.steps, bench: b };
}

describe('a city without a player', () => {
  test('5 minutes with lights: nobody touches, lights are obeyed, everything keeps flowing', async () => {
    const r = await watch(cityGrid(), 5, 3);
    expect(r.overlaps).toBe(0); expect(r.crashes).toBe(0); expect(r.lateRed).toBe(0);
    expect(r.pods).toBe(26); expect(r.crossings).toBeGreaterThan(200); expect(r.speed).toBeGreaterThan(5); expect(r.stuck).toBeLessThan(25); expect(r.offLane).toBeLessThan(1.2);
    for (const [j, n] of r.flow) if (n > 30) expect(r.late.get(j) ?? 0, `junction ${j} dried up`).toBeGreaterThan(8);
    console.log(`lights: ${r.crossings} crossings, mean ${(r.speed * 3.6).toFixed(0)} km/h, traffic ${r.ms.toFixed(3)} ms per step`);
  }, 120_000);
  test('3 minutes without lights: they take turns', async () => {
    const r = await watch(cityGrid(4, 150, 2, false), 3, 8); expect(r.overlaps).toBe(0); expect(r.crashes).toBe(0); expect(r.crossings).toBeGreaterThan(180); expect(r.speed).toBeGreaterThan(6);
  }, 120_000);
  test('3 minutes on narrow one-lane streets', async () => {
    const r = await watch(cityGrid(4, 150, 1), 3, 5); expect(r.overlaps).toBe(0); expect(r.crashes).toBe(0); expect(r.lateRed).toBe(0); expect(r.crossings).toBeGreaterThan(100);
  }, 120_000);
});

describe('hills', () => {
  test('2 minutes in a hilly town with grades up to 14 percent: on the road, in the lane, at speed', async () => {
    const height = (x: number, z: number) => 9 * Math.sin(x / 66) + 7 * Math.cos(z / 58), def = { ...cityGrid(4, 150), height }, b = await bench(def, { seed: 5, player: { x: 75, y: height(75, 75), z: 75 } }), P = b.traffic.pods; expect(b.graph.problems).toEqual([]);
    let hits = 0, off = 0, air = 0, speed = 0, n = 0, i = 0; b.events.on('impact', () => hits++);
    b.step(120 * 60, () => { if (i++ % 5) return; for (const p of P) { if (p.age < 1) continue; const q = p.v.pos; off = Math.max(off, Math.abs(q.y - b.g.world.groundY(q.x, q.z))); if (!p.v.grounded) air++; speed += p.v.speed; n++; } });
    console.log(`hills: mean ${((speed / n) * 3.6).toFixed(0)} km/h, worst height error ${off.toFixed(2)} m, airborne ${((air / n) * 100).toFixed(1)}%, hits ${hits}`); expect(hits).toBe(0); expect(off).toBeLessThan(0.82); /* steeper than any street in the real city: junction plates here stand up to 0.7 m off the smooth hill, and cars follow the plate. A bus on such a plate is 0.77 to 0.80 m off (six seeds, with the old mix of cars and with that of v0.4); which vehicle meets which plate is a matter of the seed. The real map is held to 0.25 m in the district tests */ expect(air / n).toBeLessThan(0.02); expect(speed / n).toBeGreaterThan(5);
  }, 120_000);
});

describe('crashes', () => {
  test('a wreck across a fast lane makes a pile-up, more so in the wet', async () => {
    let dry = 0, wet = 0, chains = 0; const runs = 8;
    for (let seed = 1; seed <= runs; seed++) for (const w of [0, 1]) {
      const b = await bench(street(1, 22), { seed, player: { x: 60, y: 0, z: -200 }, wet: w }), T = b.traffic; T.streaming = false; const L = roadLanes(b)[0];
      const ps = ['sedan', 'hatch', 'van', 'taxi', 'sedan', 'bus'].map((d, i) => T.place(d, L.id, 170 - i * 24)); b.step(150); wreckAt(b, 'boxtruck', ps[0].v.pos.x, ps[0].v.pos.z - 24, 1.2); b.step(420);
      const n = ps.filter((p) => p.loose).length; if (w) wet += n; else dry += n; if (n > 1) chains++;
    }
    expect(dry / runs).toBeGreaterThan(1.4); expect(wet).toBeGreaterThan(dry); expect(chains).toBeGreaterThan(runs * 0.9);
  }, 60_000);
  test('one lane blocked: everybody finds the other lane, no new crash', async () => {
    const b = await bench(street(2), { seed: 4, player: { x: 60, y: 0, z: -400 } }), T = b.traffic; T.streaming = false; const L = roadLanes(b); wreckAt(b, 'van', L[0].pts[0].x, -400);
    const ps: Pod[] = [], done = new Set<Pod>(); let hits = 0; b.events.on('impact', (e) => { if (e.point.z < -300 && e.point.z > -500) hits++; });
    b.step(95 * 60, () => { if (Math.round(b.now() * 60) % 150 === 0 && ps.length < 12) ps.push(T.place(['sedan', 'van', 'hatch', 'bus', 'taxi'][ps.length % 5], L[ps.length % 2].id, 20)); for (const p of ps) if (p.v.pos.z < -425) done.add(p); });
    expect(done.size).toBe(12); expect(hits).toBe(0);
  }, 60_000);
  test('the only lane blocked: they squeeze past when the other side is clear', async () => {
    const b = await bench(street(1), { seed: 4, player: { x: 60, y: 0, z: -400 } }), T = b.traffic; T.streaming = false; wreckAt(b, 'van', 2, -400); b.step(30);
    const ps = ['sedan', 'van', 'hatch', 'taxi'].map((d, i) => T.place(d, roadLanes(b)[0].id, 330 - i * 26)); b.step(35 * 60); expect(ps.filter((p) => p.v.pos.z < -420).length).toBeGreaterThanOrEqual(3);
  }, 60_000);
  test('a fallen set piece is seen and not driven into', async () => {
    const b = await bench(street(2), { seed: 4, player: { x: 60, y: 0, z: -400 } }), T = b.traffic, ph = b.g.physics; T.streaming = false; let hits = 0; b.events.on('impact', () => hits++);
    const c = ph.world.createCollider(ph.R.ColliderDesc.cuboid(12, 2, 1.5).setTranslation(0, 1, -400).setCollisionGroups(ph.groups(Layer.SETPIECE, Layer.ALL))); ph.tag(c, { kind: 'setpiece', id: 'crane', instigator: 1 });
    const ps = [0, 1, 2, 3].map((i) => T.place('sedan', roadLanes(b)[i % 2].id, 250 - i * 22)); b.step(20 * 60); expect(hits).toBe(0); for (const p of ps) { expect(p.v.pos.z).toBeGreaterThan(-399); expect(p.v.pos.z).toBeLessThan(-330); }
  }, 60_000);
  test('only knocked about: it puts its hazards on, then drives on', async () => {
    const b = await bench(street(2), { seed: 9, player: { x: 60, y: 0, z: -400 } }), T = b.traffic; T.streaming = false; const p = T.place('sedan', roadLanes(b)[0].id, 200); b.step(120);
    b.g.vehicles.kick(p.v, { x: 1300 * 5, y: 0, z: 0 }); b.step(20); expect(p.v.loose).toBe(true); expect(p.v.rig.indicator).toBe(2); b.step(16 * 60); expect(p.v.loose).toBe(false); expect(p.v.speed).toBeGreaterThan(8); expect(Math.abs(p.lat)).toBeLessThan(0.5);
  }, 60_000);
  test('panic: an explosion upsets drivers in different ways, then they calm down', async () => {
    const b = await bench(street(2), { seed: 2, player: { x: 60, y: 0, z: -400 } }), T = b.traffic; T.streaming = false; const all = b.graph.lanes.filter((l) => l.kind === 'road'); let honks = 0; b.events.on('honk', () => honks++);
    for (let i = 0; i < 24; i++) T.place(['sedan', 'hatch', 'taxi', 'van'][i % 4], all[i % 4].id, all[i % 4].forward ? 330 + (i >> 2) * 22 : 400 + (i >> 2) * 22); b.step(60); const calm = T.pods.map((p) => p.v.speed);
    b.g.physics.explode({ x: 0, y: 0, z: -430 }, 12, 14, 1); b.step(20); const moods = new Set(T.pods.map((p) => (p.loose ? 'loose' : p.mood))); expect(moods.size).toBeGreaterThanOrEqual(3); expect(honks).toBeGreaterThan(0);
    b.step(90); expect(T.pods.some((p, i) => p.v.speed > calm[i] + 2)).toBe(true); expect(T.pods.some((p, i) => p.v.speed < calm[i] - 5)).toBe(true); b.step(9 * 60); expect(T.pods.every((p) => p.mood === 'calm' || p.loose)).toBe(true);
  }, 60_000);
  test('hunt: pods leave their lane to ram somebody, then go back to normal driving', async () => {
    const b = await bench(street(2), { seed: 3, player: { x: 14, y: 0, z: -420 } }), T = b.traffic; T.streaming = false; const L = roadLanes(b), ps = [0, 1, 2, 3].map((i) => T.place('sedan', L[i % 2].id, 330 - i * 20)); b.step(30); let rams = 0; b.events.on('impact', (e) => { if (e.a.kind === 'player' || e.b?.kind === 'player') rams++; });
    for (const p of ps.slice(0, 3)) expect(T.hunt(p.v, b.player, 6)).toBe(true); expect(T.hunt(b.player, ps[0].v, 5)).toBe(false); b.step(8 * 60); expect(rams).toBeGreaterThan(0); expect(ps[3].v.pos.z).toBeLessThan(-300);
    b.step(25 * 60); expect(ps.filter((p) => !p.loose).every((p) => Math.abs(p.lat) < 1 || p.offT !== 0)).toBe(true); expect(ps.some((p) => !p.loose && p.v.speed > 5)).toBe(true);
  }, 60_000);
  test('a parked player gets honked at and passed', async () => {
    const b = await bench(street(1), { seed: 9, player: { x: 2, y: 0, z: -400 } }), T = b.traffic; T.streaming = false; let honks = 0; b.events.on('honk', () => honks++); const L = roadLanes(b), back = roadLanes(b, false);
    const ps = [0, 1, 2].map((i) => T.place('sedan', L[0].id, 330 - i * 20)); for (let i = 0; i < 6; i++) T.place('taxi', back[0].id, 440 - i * 24); b.step(50 * 60); expect(honks).toBeGreaterThan(0); expect(ps.filter((p) => p.v.pos.z < -410).length).toBeGreaterThanOrEqual(2);
  }, 60_000);
});

describe('around the player', () => {
  /** The player as a ghost that follows the streets at a steady speed, so nothing gets in its way. */
  async function tour(speed: number, seconds: number, seed: number) {
    const b = await bench(cityGrid(9), { blocks: blocksOf(9), seed, player: { x: 602, y: 0, z: 560 } }), G = b.graph, pl = b.player, P = b.traffic.pods; pl.collider.setCollisionGroups(0);
    let L = G.nearestLane({ x: 602, y: 0, z: 560 })!.lane, s = 20, r = seed; const rnd = () => ((r = (r * 16807) % 2147483647) / 2147483647), o = { pos: { x: 0, y: 0, z: 0 }, dir: { x: 0, y: 0, z: 0 } };
    b.onDrive = () => {
      s += speed / 60; while (s > L.len) { s -= L.len; const nx = L.next.map((i) => G.lanes[i]), st = nx.find((l) => l.turn === 'straight'), at = L.pts.at(-1)!, border = Math.min(at.x, at.z) < 100 || Math.max(at.x, at.z) > 1100; L = st && !(border && nx.length > 1) && rnd() < 0.8 ? st : nx[Math.floor(rnd() * nx.length)]; }
      G.laneAt(L, s, o); const h = Math.atan2(-o.dir.x, -o.dir.z); pl.body.setTranslation(o.pos, true); pl.body.setLinvel({ x: o.dir.x * speed, y: 0, z: o.dir.z * speed }, true); pl.body.setRotation({ x: 0, y: Math.sin(h / 2), z: 0, w: Math.cos(h / 2) }, true);
    };
    /** How far away the chase camera would see this spot, 1e9 = it does not. */
    const seen = (x: number, z: number) => { const cx = pl.pos.x - pl.fwd.x * 6, cz = pl.pos.z - pl.fwd.z * 6, dx = x - cx, dz = z - cz, d = Math.hypot(dx, dz) || 1; if ((dx * pl.fwd.x + dz * pl.fwd.z) / d < 0.55) return 1e9; return b.g.physics.ray({ x: cx, y: 2, z: cz }, { x: dx / d, y: 0, z: dz / d }, d - 3, Layer.WORLD) ? 1e9 : d; };
    const out = { longest: 0, passed: 0, popIn: 1e9, popOut: 1e9, nearest: 1e9, spawned: 0, most: 0, walls: 0 }; let last = 0, prev = new Map<number, { x: number; z: number }>(); const near = new Set<number>();
    b.step(seconds * 60, () => {
      const cur = new Map<number, { x: number; z: number }>(); out.most = Math.max(out.most, P.length);
      for (const p of P) {
        const q = p.v.pos, dx = q.x - pl.pos.x, dz = q.z - pl.pos.z, d = Math.hypot(dx, dz), id = p.v.id; cur.set(id, { x: q.x, z: q.z });
        if (!prev.has(id) && b.now() > 0.2) { out.spawned++; out.nearest = Math.min(out.nearest, d); out.popIn = Math.min(out.popIn, seen(q.x, q.z)); }
        if (d < 10 && Math.abs(dx * pl.fwd.x + dz * pl.fwd.z) < 4 && !near.has(id)) { near.add(id); out.passed++; out.longest = Math.max(out.longest, b.now() - last); last = b.now(); } else if (d > 60) near.delete(id);
      }
      for (const [id, q] of prev) if (!cur.has(id)) out.popOut = Math.min(out.popOut, seen(q.x, q.z)); prev = cur;
    });
    return { ...out, bench: b };
  }
  test('45 m/s for 2 minutes: always something to hit within 6 s, nothing pops in or out in view', async () => {
    const r = await tour(45, 120, 11); console.log(`45 m/s: ${r.passed} cars met in 2 min, longest gap ${r.longest.toFixed(1)} s, ${r.spawned} spawned, nearest ${r.nearest.toFixed(0)} m`);
    expect(r.longest).toBeLessThan(6); expect(r.passed).toBeLessThan(320); expect(r.nearest).toBeGreaterThan(70); expect(r.popIn).toBeGreaterThan(140); expect(r.popOut).toBeGreaterThan(210); expect(r.most).toBeLessThanOrEqual(26);
  }, 120_000);
  test('wrecks are cleared away behind the player and the streets fill up again', async () => {
    const b = await bench(cityGrid(5), { blocks: blocksOf(5), seed: 6, player: { x: 302, y: 0, z: 300 } }), P = b.traffic.pods; b.step(120); const old = [...P].slice(0, 14).map((p) => p.v.id); for (const p of [...P].slice(0, 14)) b.g.vehicles.wreck(p.v, 1, 'ram', 1);
    b.step(60); expect(P.filter((p) => p.loose).length).toBeGreaterThan(8); b.g.vehicles.place(b.player, { x: 2, y: 0, z: 20 }, 0, 0, true); b.step(30 * 60);
    expect(P.filter((p) => old.includes(p.v.id) && Math.hypot(p.v.pos.x - 2, p.v.pos.z - 20) > 310).length).toBe(0); expect(P.filter((p) => !p.loose).length).toBeGreaterThan(14); expect(b.g.vehicles.list.length).toBeLessThanOrEqual(28);
  }, 60_000);
  test('reset, switching off and density', async () => {
    const b = await bench(cityGrid(5), { blocks: blocksOf(5), seed: 6, player: { x: 302, y: 0, z: 330 } }), T = b.traffic; b.step(60); expect(T.count).toBeGreaterThan(20);
    const t = performance.now(); T.reset(); expect(T.count).toBe(0); expect(b.g.vehicles.list.length).toBe(1); b.step(1); expect(performance.now() - t).toBeLessThan(100); expect(T.count).toBeGreaterThan(20);
    T.setEnabled(false); b.step(5); expect(T.count).toBe(0); T.setEnabled(true); b.step(2); expect(T.count).toBeGreaterThan(20); T.density = 0.3; b.g.vehicles.place(b.player, { x: 2, y: 0, z: 330 }, 0, 0, true); b.step(20 * 60); expect(T.count).toBeLessThanOrEqual(10);
    T.density = 1.5; b.step(20 * 60); expect(T.count).toBeGreaterThan(28); expect(T.count).toBeLessThanOrEqual(39);
  }, 60_000);
  test('hands off when somebody else removes a pod and the car is used again', async () => {
    const b = await bench(cityGrid(5), { blocks: blocksOf(5), seed: 6, player: { x: 302, y: 0, z: 330 } }), T = b.traffic; b.step(30); T.streaming = false; const n = T.count, car = T.pods[3].v; b.g.vehicles.despawn(car);
    const r = b.g.vehicles.spawn(car.def.id, 'rival', { x: 75, y: 0, z: 75 }, 1, { speed: 0 }); expect(r).toBe(car); b.step(2); expect(T.count).toBe(n - 1); b.step(120); expect(r.speed).toBeLessThan(0.5); expect(Math.hypot(r.pos.x - 75, r.pos.z - 75)).toBeLessThan(1); T.reset(); expect(b.g.vehicles.byId(r.id)).toBe(r);
  }, 60_000);
  test('26 cars cost under 0.4 ms per step', async () => {
    const b = await bench(cityGrid(), { blocks: blocksOf(), seed: 3 }); b.step(600); const all: number[] = []; b.step(1800, () => all.push(b.traffic.ms)); all.sort((x, y) => x - y); expect(b.traffic.count).toBeGreaterThan(22);
    console.log(`26 cars: median ${all[900].toFixed(3)} ms, 95% under ${all[1710].toFixed(3)} ms`); expect(all[900]).toBeLessThan(0.4);
  }, 60_000);
  test('the same seed gives the same traffic', async () => {
    const run = async () => { const b = await bench(cityGrid(), { blocks: blocksOf(), seed: 21 }); b.step(600); return b.traffic.pods.map((p) => p.v.pos.x.toFixed(3)).join(); }; expect(await run()).toBe(await run());
  }, 60_000);
});
