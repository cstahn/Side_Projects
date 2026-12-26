/** Things that stand by themselves in the picture: a reflector needs a post, two boards with the same advert need distance, a road needs an edge without a gap. Builds the whole map once. */
import { beforeAll, describe, expect, test } from 'vitest';
import { advertsOf, APART } from '../src/world/districts/adverts';
import { DISTRICTS } from '../src/world/districts';
import { countryEyes } from '../src/world/eyes';
import { PROPS } from '../src/world/propdefs';
import { BOARDS, TRAILS } from '../src/world/propdefs-boards';
import { openness } from '../src/world/openness';
import { SUB } from '../src/world/districts/glasshouse-plan';
import { buildMap, type BuiltMap } from '../src/world/world';

let m: BuiltMap; beforeAll(() => { m = buildMap(); }, 240000);

describe('beside the road', () => {
  test('every reflector sits on a post, a stake or a rail', () => {
    const E = countryEyes(m.graph, m.b.groundY), C = 0.5, H = new Map<number, number[]>(), key = (a: number, c: number): number => (a + 8192) * 16384 + c + 8192, want = new Set<number>();
    for (let i = 0; i < E.length; i += 4) for (let a = -1; a < 2; a++) for (let c = -1; c < 2; c++) want.add(key(Math.floor(E[i] / C) + a, Math.floor(E[i + 2] / C) + c));
    for (const s of m.b.sinks.values()) if (s.cx < 100000) for (let i = 0; i < s.n; i++) { const k = key(Math.floor(s.pos[i * 3] / C), Math.floor(s.pos[i * 3 + 2] / C)); if (!want.has(k)) continue; const l = H.get(k), p = [s.pos[i * 3], s.pos[i * 3 + 1], s.pos[i * 3 + 2]]; l ? l.push(...p) : H.set(k, p); }
    const alone: string[] = []; for (let i = 0; i < E.length; i += 4) { let d = 9; for (let a = -1; a < 2; a++) for (let c = -1; c < 2; c++) { const l = H.get(key(Math.floor(E[i] / C) + a, Math.floor(E[i + 2] / C) + c)); if (l) for (let q = 0; q < l.length; q += 3) d = Math.min(d, Math.hypot(l[q] - E[i], l[q + 1] - E[i + 1], l[q + 2] - E[i + 2])); } if (d > 0.2) alone.push(E.slice(i, i + 3).map((v) => v.toFixed(1)).join(' ')); }
    expect(alone).toEqual([]); expect(E.length / 4).toBeGreaterThan(900);
  });
  test('no two boards with the same picture near each other, and every find still has its board', () => {
    const L = m.b.props.filter((p) => p.type.startsWith('billboard')), kinds = new Set(L.map((p) => p.type)); expect(kinds.size).toBe(BOARDS.length + TRAILS.length); expect(L.length).toBeGreaterThan(50);
    const twins: string[] = []; L.forEach((p, i) => { for (const q of L.slice(i + 1)) if (q.type === p.type && Math.hypot(q.x - p.x, q.z - p.z) < APART) twins.push(`${p.type} ${p.x.toFixed(0)},${p.z.toFixed(0)} and ${q.x.toFixed(0)},${q.z.toFixed(0)}`); }); expect(twins).toEqual([]);
    for (const p of L) { const d = PROPS[p.type]; expect([d.mass, d.breakSpeed, d.value, d.half]).toEqual([PROPS.billboard_small.mass, PROPS.billboard_small.breakSpeed, PROPS.billboard_small.value, PROPS.billboard_small.half]); }
    for (const c of DISTRICTS.flatMap((d) => d.data?.collectibles ?? [])) if (c.kind === 'billboard' && !c.id.startsWith('bb-hill-0')) expect(L.some((p) => Math.hypot(p.x - c.pos.x, p.z - c.pos.z) < 6), c.id).toBe(true); void advertsOf;
  });
  test('the station under the street is dark: the sky is measured from its floor', () => {
    const o = openness(m.b.finishSteps(), m.b.bounds, m.b.groundY, (x, z) => m.terrain.groundY(x, z)), at = (x: number, z: number): number[] => { const i = Math.floor(((x - o.minX) / o.sizeX) * o.w), j = Math.floor(((z - o.minZ) / o.sizeZ) * o.h), k = (j * o.w + i) * 4; return [...o.data.slice(k, k + 4)]; };
    for (const z of [-80, -60, -40, -20]) { const [sky, , deck, roof] = at(SUB.x, z); expect(sky / 255).toBeLessThan(0.2); expect(roof).toBe(255); expect(deck - 40).toBeGreaterThan(-3); expect(deck - 40).toBeLessThan(2); }
    expect(at(13, 60)[0] / 255).toBeGreaterThan(0.3);
  });
});
