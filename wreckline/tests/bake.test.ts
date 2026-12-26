/** A baked map must be the same island as the one built live. */
import { beforeAll, describe, expect, test, vi } from 'vitest';
import { Events } from '../src/core/events';
import { initRapier, Physics } from '../src/physics/physics';
import { decodeMap, encodeMap, mapHashOf } from '../src/world/bake';
import type { FinishedChunk } from '../src/world/builder';
import { buildMap, type BuiltMap } from '../src/world/world';
import { ring } from '../src/world/districts/ring';
import { hill } from '../src/world/districts/hill';

vi.setConfig({ testTimeout: 120_000 });
let live: BuiltMap, baked: BuiltMap, size = 0, a: FinishedChunk[], b: FinishedChunk[];
beforeAll(async () => { await initRapier(); live = buildMap(1203, [ring, hill]); const bytes = encodeMap(live, 'abc'); size = bytes.length; expect(mapHashOf(bytes)).toBe('abc'); baked = decodeMap(bytes); live = buildMap(1203, [ring, hill]); a = live.b.finish(); b = baked.b.finish(); }, 120_000);

describe('baked map', () => {
  test('geometry: same chunks, triangles, colours, positions to 1 mm', () => {
    expect(b.length).toBe(a.length); expect(baked.b.triangles).toBeCloseTo(a.reduce((s, c) => s + c.fullCount / 3, 0), 0);
    a.forEach((p, i) => {
      const q = b[i], P = p.geometry.attributes, Q = q.geometry.attributes; expect([q.variant, q.far, q.tile, q.massCount, q.fullCount, ...q.lods]).toEqual([p.variant, p.far, p.tile, p.massCount, p.fullCount, ...p.lods]); expect(Q.position.count).toBe(P.position.count); let worst = 0, uv = 0, bad = 0;
      for (let k = 0; k < P.position.array.length; k++) worst = Math.max(worst, Math.abs(P.position.array[k] - Q.position.array[k])); for (let k = 0; k < P.uv.array.length; k++) uv = Math.max(uv, Math.abs(P.uv.array[k] - Q.uv.array[k])); for (const n of ['normal', 'aCol', 'aMat', 'aCol2']) { const x = P[n].array, y = Q[n].array; for (let k = 0; k < x.length; k++) if (x[k] !== y[k] && !(n === 'normal' && k % 4 === 3)) bad++; } const I = p.geometry.index!.array, J = q.geometry.index!.array; for (let k = 0; k < I.length; k++) if (I[k] !== J[k]) bad++;
      expect(worst, `chunk ${i}`).toBeLessThan(0.0011); expect(uv, `chunk ${i}`).toBeLessThan(0.0002); expect(bad, `chunk ${i}`).toBe(0); expect(q.center.distanceTo(p.center)).toBeLessThan(0.01);
    });
  });
  test('things: colliders to the last bit, props, lamps, models, places', () => {
    const f = Math.fround; expect(baked.b.colliderDefs.length).toBe(live.b.colliderDefs.length); live.b.colliderDefs.forEach((p, i) => { const q = baked.b.colliderDefs[i]; expect(q.t).toBe(p.t); expect(q.surface).toBe(p.surface); if (p.t === 'box' && q.t === 'box') expect([q.x, q.y, q.z, q.hx, q.hy, q.hz, ...q.q]).toEqual([p.x, p.y, p.z, p.hx, p.hy, p.hz, ...p.q].map(f)); else if (p.t !== 'box' && q.t !== 'box') { expect(q.pts).toEqual(p.pts); if (p.t === 'mesh' && q.t === 'mesh') expect(q.idx).toEqual(p.idx); } });
    expect(baked.b.props.length).toBe(live.b.props.length); live.b.props.forEach((p, i) => { const q = baked.b.props[i]; expect([q.type, q.x, q.y, q.z, q.heading, q.tint, q.lights?.length ?? 0]).toEqual([p.type, f(p.x), f(p.y), f(p.z), f(p.heading), p.tint, p.lights?.length ?? 0]); }); const k = baked.b.props.findIndex((p) => p.lights?.length); expect(baked.b.lamps).toContain(baked.b.props[k].lights![0]);
    expect(baked.b.lamps.length).toBe(live.b.lamps.length); expect(baked.b.models.map((m) => m.name)).toEqual(live.b.models.map((m) => m.name)); expect(Object.keys(baked.b.spawns)).toEqual(Object.keys(live.b.spawns)); expect(baked.b.anchors.map((q) => q.id)).toEqual(live.b.anchors.map((q) => q.id)); expect(baked.b.waters.length).toBe(live.b.waters.length); expect(baked.b.bounds).toEqual(live.b.bounds);
  });
  test('ground heights and surfaces', () => { let worst = 0; for (let x = -1100; x < 1100; x += 9.7) for (let z = -1100; z < 1100; z += 11.3) { worst = Math.max(worst, Math.abs(live.b.groundY(x, z) - baked.b.groundY(x, z))); if (live.terrain.solidAt(x, z) !== baked.terrain.solidAt(x, z) || live.terrain.surfaceAt(x, z) !== baked.terrain.surfaceAt(x, z)) worst = 99; } expect(worst).toBeLessThan(0.006); });
  test('lanes: same ids, links, lengths', () => { for (const k of ['graph', 'skyway'] as const) { const p = live[k], q = baked[k]; expect(q.lanes.length).toBe(p.lanes.length); expect(q.junctions.length).toBe(p.junctions.length); p.lanes.forEach((l, i) => { const m = q.lanes[i]; expect([m.id, m.road, m.next, m.prev, m.left, m.right, m.kind, m.signal, m.signalPhase, m.conflicts.length]).toEqual([l.id, l.road, l.next, l.prev, l.left, l.right, l.kind, l.signal, l.signalPhase, l.conflicts.length]); expect(m.len).toBeCloseTo(l.len, 1); }); const n = q.nearestLane({ x: -400, y: 5, z: 350 }, 80); expect(!!n).toBe(!!p.nearestLane({ x: -400, y: 5, z: 350 }, 80)); } });
  test('physics takes it: same number of colliders, same floor', () => { const A = new Physics(new Events()), B = new Physics(new Events()); live.terrain.colliders(A); live.b.colliders(A); baked.terrain.colliders(B); baked.b.colliders(B); A.step(1 / 60); B.step(1 / 60); expect(B.world.colliders.len()).toBe(A.world.colliders.len()); let worst = 0; for (let x = -500; x < 900; x += 37) for (let z = -400; z < 470; z += 41) { const o = { x, y: 200, z }, d = { x: 0, y: -1, z: 0 }, p = A.ray(o, d, 400, 0xffff)?.point.y ?? -999, q = B.ray(o, d, 400, 0xffff)?.point.y ?? -999; worst = Math.max(worst, Math.abs(p - q)); } expect(worst).toBeLessThan(0.02); });
  test('small', () => { console.log(`baked ring + hill: ${(size / 1e6).toFixed(2)} MB for ${Math.round(baked.b.triangles)} triangles, unpacked in ${baked.ms.toFixed(0)} ms + geometry`); expect(size / baked.b.triangles).toBeLessThan(28); });
});
