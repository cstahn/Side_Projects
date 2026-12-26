import { describe, expect, test } from 'vitest';
import { build, ram, yard, type Yard } from './houses-kit';
import { drive } from '../tools/telemetry/harness';
import { ABC, partMesh, SHAPES } from '../src/world/houseparts';
import { HOUSE_KINDS, RECIPES, plan, type HouseKind } from '../src/world/houses-kinds';
import { HOUSES as LOTS } from '../src/world/houses-list';
import { RULES, type House } from '../src/world/houses';
import { HOUSE, RIGID } from '../src/world/props';

const T = 120_000, KMH = 1 / 3.6;
/** Things that hang in the air: standing parts of which fewer than half of the carriers stand. */
const floating = (H: House): string[] => H.parts.filter((p) => p.up && p.on.length && p.on.filter((k) => H.parts[k].up).length * 2 < p.on.length).map((p) => p.s);
const shown = (L: Yard, H: House): number => H.parts.filter((p) => L.props.isStanding(p.i) || (p.sag !== -1 && L.props.isStanding(p.sag < -1 ? -2 - p.sag : p.sag))).length;

describe('shapes', () => {
  test('small enough for the table of the stock and for the sweep, and every letter of every name exists', () => {
    let corners = 0; for (const S of Object.values(SHAPES)) { const m = partMesh('h_' + S.name)!; expect(m, S.name).toBeTruthy(); const n = m.geometry.attributes.position.count; corners += n; expect(n, S.name).toBeLessThanOrEqual(1088); if (S.role === 'wall' || S.role === 'up') { expect(Math.max(S.h[0], S.h[2]), S.name).toBeLessThanOrEqual(2.5); expect(m.hi.x - m.lo.x, S.name).toBeLessThan(S.h[0] * 2 + (S.role === 'wall' ? .3 : 1.3)); } }
    expect((corners * (48 + 36)) / 1e6, 'MB of corners, chip and page').toBeLessThan(1.4); for (const r of Object.values(RECIPES)) for (const n of r.names) for (const c of n) expect(c === ' ' || ABC.includes(c), n).toBe(true);
  });
  test('broken walls have pieces, and those have no photograph of a room on them', () => { for (const S of Object.values(SHAPES)) if (S.role === 'wall') expect(partMesh(`h_${S.name}_k0`), S.name).toBeTruthy(); const a = partMesh('h_dinera')!.geometry.attributes, M = a.aMat.array, D = a.aCol2.array; for (let i = 0; i < M.length; i += 4) if (D[i + 3] >= 19 && D[i + 3] <= 22) expect(M[i + 3]).toBe(1); });
  test('whatever lies on something knows what it lies on', async () => { const L = await yard(); for (const k of HOUSE_KINDS) { const H = build(L, k, 300); expect(H.parts.filter((p) => !p.on.length && p.role !== 'wall' && p.role !== 'in').map((p) => p.s), k).toEqual(['notice']); } }, T);
  test('every kind has the band and the notice, and at most so many triangles', () => { for (const k of HOUSE_KINDS) { const p = plan(k, RECIPES[k].names[0]); expect(p.some((q) => q.s === 'notice'), k).toBe(true); const n = p.filter((q) => !/ruin/.test(q.s) && SHAPES[q.s].role !== 'in').reduce((s, q) => s + partMesh('h_' + q.s)!.tris, 0); expect(n, k).toBeLessThan(3000); } });
});

/** Stage after one pass right through the front (or along the tunnel), and three seconds. A blast stands 3 m in front of the wall. */
const WANT: Record<HouseKind, [number, number, number]> = { diner: [1, 1, 3], garage: [1, 1, 3], warehouse: [3, 3, 3], carwash: [1, 3, 3], cabin: [3, 3, 3], greenhouse: [3, 3, 3], billboard: [1, 3, 3], tank: [3, 3, 3], noodle: [3, 3, 3], ticket: [3, 3, 3], petrol: [3, 3, 3], scaffold: [3, 3, 3] };
describe('one car, one house', () => {
  for (const k of HOUSE_KINDS) test(`${k}: 45, 80, 115 km/h, a second pass, a blast`, async () => {
    const free = await yard(), own = [45, 80, 115].map((s) => ram(free, null as never, s * KMH).keep); const got: number[] = []; const px = k === 'petrol' ? 2.5 : 1.7;
    for (let i = 0; i < 3; i++) {
      const L = await yard(), H = build(L, k), r = ram(L, H, [45, 80, 115][i] * KMH, { px }); let air: string[] = floating(H); L.run(3, () => { if (!air.length && H.info.stage !== 2) air = floating(H); }); expect(air, `${k} hangs in the air`).toEqual([]); got.push(H.info.stage);
      expect(L.car.wrecked, `${k} ${i}`).toBe(false); if (k !== 'petrol') { expect(r.through, `${k} ${i} gets through`).toBe(true); expect(r.keep / own[i], `${k} ${i} keeps its speed`).toBeGreaterThan(.77); }
      expect(r.said.some((s) => s.k === 'houseHit')).toBe(true); if (H.info.stage === 1) { ram(L, H, 45 * KMH, { px: -4.4, from: Math.PI }); L.run(3); expect(H.info.stage, `${k}: a second pass finishes it`).toBe(3); }
      expect(L.said.filter((s) => s.k === 'houseDown').length).toBe(1); if (H.info.stage === 3) { expect(shown(L, H), 'nothing of it stands').toBe(0); if (H.ruin >= 0) expect(L.props.isStanding(H.ruin)).toBe(true); }
    }
    expect(got, k).toEqual(WANT[k]);
    const L = await yard(), H = build(L, k); L.vs.place(L.car, { x: 60, y: 0, z: 60 }, 0, 0, true); L.p.explode({ x: 1, y: 1, z: -H.info.hz - 3 }, 12, 14, 1); L.run(3); expect(H.info.stage, k + ' after a big blast').toBeGreaterThanOrEqual(1); if (H.info.stage === 1) { L.p.explode({ x: 0, y: 1, z: -H.info.hz - 3 }, 12, 14, 1); L.run(3); } expect(H.info.stage).toBe(3); expect(floating(H)).toEqual([]);
  }, T);
  test('the wall gives way before the car touches it: just over the limit it drives in, just under it is a wall', async () => {
    const L = await yard(), H = build(L, 'garage', 0, 0, Math.PI); const r = ram(L, H, 13.5, { px: -4.4, gas: true, s: 3 }); expect(r.keep).toBeGreaterThan(.8); expect(L.log.some((x) => x.k === 'impact')).toBe(false);
    const L2 = await yard(), H2 = build(L2, 'garage', 0, 0, Math.PI); ram(L2, H2, 9.5, { px: -4.4, gas: false, s: 4 }); expect(H2.info.stage).toBe(0); expect(L2.car.pos.z).toBeLessThan(-4.4); expect(L2.car.wrecked).toBe(false);
  }, T);
  test('it begins while the car is still inside, so that they see it, and what falls touches nobody', async () => {
    const L = await yard(), H = build(L, 'diner'); let first = -1, at = 0, worst = 0; L.vs.place(L.car, { x: 1.7, y: 0, z: -24 }, Math.PI, 38, true); L.run(4, () => { drive(L.car, { throttle: 1 }); if (H.info.stage === 2 && first < 0 && H.t > RULES.first + .02) { first = L.g.time.now; at = L.car.pos.z; } worst = Math.max(worst, Math.abs(L.car.vel.y)); });
    expect(at, 'under its roof, or just out').toBeGreaterThan(-H.info.hz); expect(at).toBeLessThan(H.info.hz + 4); expect(L.car.wrecked).toBe(false); expect(worst).toBeLessThan(2.5); expect(L.log.filter((x) => x.k === 'impact').length).toBe(0); expect(L.car.health).toBeGreaterThan(.95);
  }, T);
  test('whoever stands in there while it falls is lifted gently, not wrecked, and gets out again', async () => {
    for (const k of ['diner', 'cabin', 'warehouse'] as HouseKind[]) { const L = await yard(), H = build(L, k); ram(L, H, 16, { s: 1.2 }); L.vs.place(L.car, { x: 1, y: .1, z: 0 }, Math.PI / 2, 0, true); L.p.explode({ x: -H.info.hx - 2, y: 1, z: 0 }, 9, 12, 5); expect(H.info.stage).toBe(2); let up = 0; L.run(3.5, () => { drive(L.car, {}); up = Math.max(up, L.car.vel.y); }); expect(H.info.stage).toBe(3); expect(L.car.wrecked, k).toBe(false); expect(up, k).toBeLessThan(3.5); expect(L.car.pos.y).toBeGreaterThan(.1); expect(L.car.pos.y).toBeLessThan(1);
      const x = L.car.pos.x; L.run(3, () => { drive(L.car, { throttle: 1 }); }); expect(Math.abs(L.car.pos.x - x), k).toBeGreaterThan(12); }
  }, T);
  test('stuck inside a wounded house: from standing still one drives out through the wall', async () => { for (const k of ['garage', 'diner', 'tank'] as HouseKind[]) { const L = await yard(), H = build(L, k); L.props.smash(H.parts.find((p) => p.role === 'wall' && p.z > 1)!.i, { x: 0, y: 0, z: 5 }, 1, 1); expect(H.info.stage).toBe(1); L.vs.place(L.car, { x: 1, y: .1, z: 0 }, 0, 0, true); L.run(4, () => { drive(L.car, { throttle: 1 }); }); expect(L.car.pos.z, k).toBeLessThan(-H.info.hz - 2); expect(L.car.wrecked).toBe(false); } }, T);
  test('over a ruin at speed: a hop, no wreck', async () => { const L = await yard(), H = build(L, 'garage'); ram(L, H, 40); L.run(12); expect(H.info.stage).toBe(3); const r = ram(L, H, 45, { px: 0 }); let high = 0; expect(r.wrecked).toBe(false); expect(r.keep).toBeGreaterThan(.75); L.vs.place(L.car, { x: 0, y: 0, z: -20 }, Math.PI, 45, true); L.run(2, () => { high = Math.max(high, L.car.pos.y); }); expect(high).toBeGreaterThan(.2); expect(high).toBeLessThan(2.2); expect(L.car.wrecked).toBe(false); }, T);
  test('a heavy car does more than a light one', async () => { const left: number[] = []; for (const car of ['pico', 'ballast']) { const L = await yard({ car }), H = build(L, 'diner'); ram(L, H, 21); left.push(H.shock); } expect(left[1]).toBeGreaterThan(left[0]); }, T);
});

describe('who may bring it down', () => {
  test('a rival breaks walls, no more; nobody does in the arena', async () => {
    const L = await yard({ mode: 'race' }), H = build(L, 'cabin'); L.vs.place(L.car, { x: 80, y: 0, z: 80 }, 0, 0, true); const v = L.vs.spawn('rivet', 'rival', { x: 1.7, y: 0, z: -24 }, Math.PI, { id: 3, speed: 40 }); L.run(2.5, () => { drive(v, { throttle: 1 }); }); expect(H.info.stage).toBe(1); expect(floating(H)).toEqual([]); expect(v.wrecked).toBe(false);
    const A = await yard({ mode: 'arena' }), G = build(A, 'cabin'); ram(A, G, 45); expect(G.info.stage).toBe(1);
  }, T);
  test('one point: a light shot breaks a pane, a heavy one a brick wall; a second one finishes the house', async () => { const L = await yard(), H = build(L, 'garage'); L.vs.place(L.car, { x: 60, y: 0, z: 0 }, 0, 0, true); const s = (x: number, z: number, p: number): boolean => L.houses.strike({ x, y: 1.4, z }, { x: 0, y: 0, z: 1 }, 1.2, p, 1, 'shot'); expect(s(4.5, -9, 20)).toBe(false); expect(s(4.5, -4.5, 8)).toBe(true); expect(H.info.stage).toBe(1); L.run(1); expect(s(-4.5, -4.5, 20)).toBe(true); L.run(3); expect(H.info.stage).toBe(3); expect(L.said.find((e) => e.k === 'houseDown')!.e).toMatchObject({ by: 1, kind: 'garage', size: 'L' }); }, T);
  test('traffic beside it is written off in the player\'s name, the player beside it is not', async () => { const L = await yard(), H = build(L, 'diner'), c = L.vs.spawn('sedan', 'traffic', { x: -7.4, y: 0, z: 0 }, 0); L.vs.place(L.car, { x: 7.4, y: 0, z: 0 }, 0, 0, true); L.p.explode({ x: 0, y: 1, z: 6 }, 10, 14, 1); expect(H.info.stage).toBeGreaterThan(0); if (H.info.stage === 1) L.p.explode({ x: 0, y: 1, z: 6 }, 10, 14, 1); const w = c.wrecked; L.run(3); expect(H.info.stage).toBe(3); expect(c.wrecked).toBe(true); if (!w) expect(L.said.find((e) => e.k === 'wreck' && e.e.victim === c)!.e.by).toBe(1); expect(L.car.wrecked).toBe(false); }, T);
});

test('the board with the permit falls over by itself and leaves the house alone', async () => { const L = await yard(), H = build(L, 'diner'), n = H.parts.find((p) => p.s === 'notice')!; ram(L, H, 15, { px: n.x - .7, s: 2.2 }); expect(L.props.isStanding(n.i)).toBe(false); expect(H.info.stage).toBe(0); const list = L.props.broken.slice(); expect(list).toContain(n.i); L.props.restore(); expect(L.props.isStanding(n.i)).toBe(true); L.props.clear(list); expect(H.info.stage).toBe(0); expect(L.props.isStanding(n.i)).toBe(false); });

describe('budgets', () => {
  test('two big houses at once: houses never have more than their share of the bodies, and a pile of other things keeps its own', async () => { const L = await yard(); const A = build(L, 'diner'), B = build(L, 'garage', 30, 0); for (let i = 0; i < 40; i++) L.props.debris('d_metal', { x: -30 + i * .4, y: 2, z: 30 }, { x: 0, y: 0, z: 0, w: 1 }, { x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0 }, 1); const mine = (): number => (L.props.loose as unknown as { on: boolean; house: boolean }[]).filter((r) => r.on && r.house).length, rest = (): number => L.props.loose.filter((r) => r.on).length; L.vs.place(L.car, { x: 60, y: 0, z: 60 }, 0, 0, true); let most = 0; for (const H of [A, B]) L.houses.strike({ x: H.info.pos.x, y: 1, z: -5 }, { x: 0, y: 0, z: 0 }, 9, 30, 1, 'blast'), L.houses.strike({ x: H.info.pos.x + 9, y: 1, z: -5 }, { x: 0, y: 0, z: 0 }, 9, 30, 1, 'blast'); L.run(3, () => { most = Math.max(most, mine()); }); expect(A.info.stage + B.info.stage).toBe(6); expect(most).toBeGreaterThan(3); expect(most).toBeLessThanOrEqual(HOUSE); expect(rest() - mine()).toBe(40); expect(RIGID).toBe(84); }, T);
  test('all houses at rest: one box each, no colliders per wall, nothing to do per step', async () => { const L = await yard(), n = L.p.world.colliders.len(), t0 = performance.now(); for (const s of LOTS) L.houses.place({ ...s, y: 0 }); const ms = performance.now() - t0, parts = L.houses.all.reduce((a, h) => a + h.to - h.from, 0); expect(LOTS.length).toBeGreaterThan(100); expect(L.p.world.colliders.len() - n).toBeLessThan(150); expect(parts).toBeLessThan(7500); expect(ms).toBeLessThan(600); L.vs.place(L.car, { x: 0, y: 0, z: 900 }, 0, 0, true); let sum = 0; for (let i = 0; i < 300; i++) { const a = performance.now(); L.houses.fixedUpdate(1 / 60); sum += performance.now() - a; } expect(sum / 300).toBeLessThan(.05); }, T);
});
