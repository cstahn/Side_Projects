/** Every house that falls (src/world/houses-list.ts) stands where a house may stand: the rules of tools/lib/lots.ts, asked of the finished island. */
import { beforeAll, describe, expect, test, vi } from 'vitest';
import { Events } from '../src/core/events';
import { Layer } from '../src/core/contracts';
import { initRapier, Physics } from '../src/physics/physics';
import { buildMap, type BuiltMap } from '../src/world/world';
import { HOUSES } from '../src/world/houses-list';
import { footOf, RECIPES } from '../src/world/houses-kinds';
import { ABC } from '../src/world/houseparts';
import { byRoad, RULE, survey, type Survey } from '../tools/lib/lots';

vi.setConfig({ testTimeout: 240_000 }); let m: BuiltMap, S: Survey; beforeAll(() => { m = buildMap(); S = survey(m); }, 240_000); const id = (s: (typeof HOUSES)[number]): string => `${s.kind} ${s.name ?? ''} (${s.x}, ${s.z})`;
/** LAST GASP is part of its crash site and stands in the shadow of the water tower: it did so before. Its forecourt is deep, the road is 50 m away. */ const gasp = (s: (typeof HOUSES)[number]): boolean => s.kind === 'petrol' && s.z < -600, own = (s: (typeof HOUSES)[number], w: string): boolean => gasp(s) && / (checkout-time|watertower)$/.test(w);

describe('places', () => {
  test('clear of walls, lanes, tracks and shortcuts, crash sites, run-ups, starts, checkpoints, finds, giants and their fall', () => { const bad: string[] = []; for (const s of HOUSES) { const w = S.wrong(s, true).filter((q) => !own(s, q)); if (w.length) bad.push(`${id(s)}: ${w.join(', ')}`); } expect(bad).toEqual([]); });
  test('nothing drawn sticks in one either: no sign, no wire, no rock', () => { expect(HOUSES.map((s) => [id(s), S.drawn(s)]).filter(([, w]) => w)).toEqual([]); });
  test('no street furniture inside, no tree that grows into the roof', () => { const bad: string[] = []; for (const s of HOUSES) for (const p of S.near(s.x, s.z, 14)) if (S.inside(s, p.x, p.z, .25) && Math.abs(p.y - m.b.groundY(s.x, s.z)) < 4) bad.push(`${p.type} in ${id(s)}`); expect(bad).toEqual([]); });
  test('level ground: no house on a plinth, and the wheels stand where the ground says', async () => {
    await initRapier(); const ph = new Physics(new Events()); m.terrain.colliders(ph); m.b.colliders(ph); ph.step(1 / 60); const bad: string[] = []; for (const s of HOUSES) { const L = S.level(s); if (L.step > .16 /* a kerb along its edge */) bad.push(`${id(s)} ${L.step.toFixed(2)} m`); if (s.kind !== 'scaffold') for (const [x, z] of S.cover(s, .2, 2)) { const h = ph.ray({ x, y: L.y + 2, z }, { x: 0, y: -1, z: 0 }, 5, Layer.WORLD), d = h ? h.point.y - m.b.groundY(x, z) : 9; if (Math.abs(d) > .12) { bad.push(`${id(s)} floor ${d.toFixed(2)} at ${x.toFixed(0)}, ${z.toFixed(0)}`); break; } } } expect(bad).toEqual([]);
  });
  test('a car gets in: a straight way from a lane, no rail, no wall, no high kerb; and the front looks at a road', () => { expect(HOUSES.filter((s) => s.kind !== 'scaffold' && !S.reach(s, gasp(s) ? 70 : undefined)).map(id)).toEqual([]); expect(HOUSES.filter((s) => s.kind !== 'scaffold' && s.kind !== 'petrol' && !S.open(s)).map(id)).toEqual([]); });
  test('and out again: 18 m free behind it on the best way in and on at least half of all likely ways, no wall, rail, container, rock, water or deep drop; most have 25 m, and many lead back to a road', () => {
    const bad: string[] = []; let wide = 0, back = 0, n = 0; for (const s of HOUSES) { if (s.kind === 'scaffold' /* leans on a wall: that is what it is */) continue; const o = S.room(s, gasp(s) ? 70 : undefined); if (!o) { bad.push(id(s) + ': no way in'); continue; } n++; if (o.free >= 25) wide++; if (o.back >= .5) back++; if (o.free < RULE.out || (o.share < RULE.most && !gasp(s))) bad.push(`${id(s)}: ${o.free} m, then ${o.why}; ${Math.round(o.share * 100)} % of the ways are good`); }
    console.log(`${n} houses, ${wide} with 25 m and more behind them, ${back} lead back to a road`); expect(bad).toEqual([]); expect(wide).toBeGreaterThan(n * .85); expect(back).toBeGreaterThan(n * .2);
  });
  test('every road longer than 300 m has one, but for the one on stilts and the one through the hill: behind a house there is nothing but a fall or rock', () => { expect(byRoad(S, HOUSES).filter((r) => r.len > 300 && !r.n && !/^ring-(eastbank|hillcut)$/.test(r.road)).map((r) => r.name)).toEqual([]); });
  test('no copy next to a copy: the same kind not within 60 m, the same name not twice within 300, no two closer than 34', () => { const bad: string[] = []; HOUSES.forEach((a, i) => HOUSES.forEach((b, j) => { if (j <= i) return; const d = Math.hypot(a.x - b.x, a.z - b.z); if (d < RULE.apart || (a.kind === b.kind && d < 60) || (a.name && a.name === b.name && d < 300 && a.kind !== 'scaffold')) bad.push(`${id(a)} and ${id(b)}: ${d.toFixed(0)} m`); })); expect(bad).toEqual([]); });
  test('names can be written, every kind is there, and there are not too many for the table of props', () => { for (const s of HOUSES) expect([...(s.name ?? '')].every((c) => c === ' ' || ABC.includes(c)), s.name).toBe(true); for (const k of Object.keys(RECIPES)) expect(HOUSES.some((s) => s.kind === k), k).toBe(true); expect(HOUSES.length).toBeGreaterThanOrEqual(90); expect(HOUSES.length).toBeLessThanOrEqual(125); void footOf; });
});
