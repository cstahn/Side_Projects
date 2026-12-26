/** Where the things that go up will stand (src/world/districts/kerbside.ts): the rule, checked over the whole island, on the finished map. */
import { beforeAll, describe, expect, test } from 'vitest';
import { Assets } from '../src/render/assets';
import { BOOM, BOOM_TYPES, drawBoom } from '../src/world/propdefs-boom';
import { PROPS } from '../src/world/propdefs';
import { hasName } from '../src/score/labels';
import { sizeOf } from '../src/world/chain';
import { KERB, SHARE, type KerbPlace } from '../src/world/districts/kerbside';
import { along, lengthOf } from '../src/world/roads';
import { buildMap, sitesClear, type BuiltMap } from '../src/world/world';
import { HOUSES } from '../src/world/houses-list';
import { footOf } from '../src/world/houses-kinds';
import { DISTRICTS } from '../src/world/districts';

let m: BuiltMap, P: KerbPlace[], keep: { x: number; z: number; r: number }[];
beforeAll(() => { m = buildMap(); keep = sitesClear(DISTRICTS); P = m.kerb!; }, 240_000);

describe('the rule', () => {
  test('about 150 of them, every kind, and all of them are in the map', () => { const want = Object.values(SHARE).flatMap((s) => Object.values(s)).reduce((a, n) => a + n, 0); expect(want).toBeGreaterThanOrEqual(140); expect(P.length).toBeGreaterThanOrEqual(120); expect(P.length).toBeLessThanOrEqual(want + 6); for (const t of [...BOOM_TYPES, 'barrel']) expect(P.filter((p) => p.type === t).length, t).toBeGreaterThan(2); for (const p of P) expect(m.b.props.some((q) => q.type === p.type && q.x === p.x && q.z === p.z), `${p.type} ${p.x} ${p.z}`).toBe(true); });
  test('none in the lot of a house that falls', () => { for (const p of P) for (const s of HOUSES) { const [hx, hz] = footOf(s.kind), dx = p.x - s.x, dz = p.z - s.z, u = Math.abs(Math.cos(s.h) * dx - Math.sin(s.h) * dz) - hx, v = Math.abs(Math.sin(s.h) * dx + Math.cos(s.h) * dz) - hz; expect(Math.max(u, v), `${p.type} at ${s.kind} ${s.x} ${s.z}`).toBeGreaterThan(.2); } });
  test('18 m from junctions, 2 m from everything else, out of the lanes, on the ground', () => {
    const L = m.b.props.filter((p) => !PROPS[p.type].hung /* balconies and awnings hang above */).map((p) => ({ ...p, r: Math.max(PROPS[p.type].half.x, PROPS[p.type].half.z) * (p.scale ?? 1) }));
    for (const p of P) { const s = m.graph.segments[p.segment], h = PROPS[p.type].half, n = m.graph.nearestLane({ x: p.x, y: p.y, z: p.z }, 14, undefined, true)!; expect(p.q).toBeGreaterThanOrEqual(KERB.junction); expect(p.q).toBeLessThanOrEqual(lengthOf(s.pts) - KERB.junction); for (const j of m.graph.junctions) if (j.arms.length > 2) expect(Math.hypot(j.pos.x - p.x, j.pos.z - p.z)).toBeGreaterThanOrEqual(KERB.junction);
      if (n) expect(n.dist, `${p.type} ${p.x | 0} ${p.z | 0}`).toBeGreaterThan(n.lane.width / 2 + h.z); expect(Math.abs(p.y - m.b.groundY(p.x, p.z))).toBeLessThan(0.05); for (const o of L) if (Math.abs(o.y - p.y) < 4 && Math.hypot(o.x - p.x, o.z - p.z) > 0.01) expect(Math.hypot(o.x - p.x, o.z - p.z) - o.r, `${p.type} by ${o.type}`).toBeGreaterThan(KERB.room); for (const k of keep) expect(Math.hypot(k.x - p.x, k.z - p.z)).toBeGreaterThan(k.r); }
  });
  test('never on the inside of a corner', () => { for (const p of P) { const s = m.graph.segments[p.segment], L = lengthOf(s.pts), a = along(s.pts, Math.max(0, p.q - 15)).d, c = along(s.pts, Math.min(L, p.q + 15)).d, k = Math.atan2(a.x * c.z - a.z * c.x, a.x * c.x + a.z * c.z); if (30 / Math.max(1e-4, Math.abs(k)) < KERB.bend) expect(Math.sign(k)).toBe(-p.side); } });
  test('its front looks at the road, 1.2 m from its edge', () => { for (const p of P) { const s = m.graph.segments[p.segment], { p: c } = along(s.pts, p.q), x = c.x - p.x, z = c.z - p.z, l = Math.hypot(x, z); expect((-Math.sin(p.heading) * x - Math.cos(p.heading) * z) / l).toBeGreaterThan(0.98); expect(l).toBeGreaterThanOrEqual(s.halfWidth + KERB.out - 0.02); expect(l).toBeLessThan(s.halfWidth + KERB.out + 0.4); } });
  test('one every 90 to 140 m on its own, and fifteen groups of three, 8 to 12 m apart, one blast from each other', () => {
    for (let i = 0; i < P.length; i++) for (let j = 0; j < i; j++) if (P[i].segment === P[j].segment && !(P[i].group && P[i].group === P[j].group)) expect(Math.abs(P[i].q - P[j].q)).toBeGreaterThan(KERB.step[0] * 0.75); const G = new Map<number, KerbPlace[]>(); for (const p of P) if (p.group) G.set(p.group, [...(G.get(p.group) ?? []), p]); expect(G.size).toBe(KERB.groups);
    for (const g of G.values()) { expect(g.length).toBe(3); g.sort((a, b) => a.q - b.q); for (let i = 1; i < 3; i++) { const d = Math.hypot(g[i].x - g[i - 1].x, g[i].z - g[i - 1].z); expect(d).toBeGreaterThan(7.5); expect(d).toBeLessThan(12.5); } }
  });
  test('the same every time', () => { expect(buildMap().kerb).toEqual(P); }, 240_000);
});

describe('the things', () => {
  test('shapes drawn in code: whole, pieces, small, standing on the ground, each with a name', () => {
    const A = new Assets(); drawBoom(A); expect(A.has('d_bottle')).toBe(true); let tris = 0, bytes = 0; for (const t of BOOM_TYPES) { const w = A.mesh('p_' + t), d = PROPS[t]; expect(w.tris, t).toBeLessThan(700); expect(Math.abs(w.lo.y), t).toBeLessThan(0.05); expect(w.hi.y, t).toBeGreaterThan(d.half.y * 1.6); expect(Math.max(-w.lo.x, w.hi.x), t).toBeLessThan(d.half.x + 0.25); expect(A.names(`p_${t}_k`).length, t).toBeGreaterThanOrEqual(2); expect(hasName(t), t).toBe(true); expect(d.effect).toBe('explode'); }
    for (const n of A.names()) { const g = A.mesh(n).geometry; tris += A.mesh(n).tris; bytes += g.attributes.position.count * 32 + g.index!.count * 2; } expect(bytes).toBeLessThan(200_000); void tris;
  });
  test('sizes as planned', () => { expect(BOOM_TYPES.map((t) => sizeOf(PROPS[t].blast![0]))).toEqual(['S', 'M', 'L', 'M']); expect(BOOM.gas_cage!.rockets).toBe(3); expect(BOOM.gas_main!.flame).toBe(12); expect(BOOM.fireworks!.show).toBe(5); expect(BOOM.transformer!.dark).toBe(true); });
});
