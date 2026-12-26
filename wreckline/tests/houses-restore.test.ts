import { describe, expect, test } from 'vitest';
import { build, yard, type Yard } from './houses-kit';
import { HOUSE_KINDS } from '../src/world/houses-kinds';
import { HOUSES as LOTS } from '../src/world/houses-list';
import { RULES } from '../src/world/houses';

/** Everything that says how the city stands: states, colliders that are switched on, stages. */
const print = (L: Yard): string => { const P = L.props as any; let on = 0; L.p.world.colliders.forEach((c) => { if (c.isEnabled()) on++; }); return JSON.stringify([Array.from(P.state.slice(0, P.n)).join(''), P.standing, on, L.houses.all.map((h) => [h.info.stage, h.parts.every((p) => p.up)])]); };
const finish = (L: Yard, n: number): void => { const H = L.houses.all[n].info; for (let i = 0; i < 2; i++) L.houses.strike({ x: H.pos.x, y: H.pos.y + 1, z: H.pos.z }, { x: 0, y: 0, z: 0 }, 9, 30, 1, 'blast'); L.houses.strike(H.pos, { x: 0, y: 0, z: 0 }, 9, 30, 1, 'blast'); };

describe('standing up again', () => {
  test('30 houses down, 10 wounded: one restore puts back every part and every collider, in no time', async () => {
    const L = await yard(); for (const s of LOTS.slice(0, 40)) L.houses.place({ ...s, y: 0 }); L.run(.1); L.vs.place(L.car, { x: 0, y: 0, z: 900 }, 0, 0, true); const was = print(L); for (let i = 0; i < 30; i++) { finish(L, i); if (i % 5 === 0) L.run(.3); }
    for (let i = 30; i < 40; i++) { const h = L.houses.all[i]; L.props.smash(L.houses.open(h).parts.find((p) => p.role === 'wall')!.i, { x: 5, y: 0, z: 0 }, 2, 1); } L.run(3); expect(L.houses.all.filter((h) => h.info.stage === 3).length).toBe(30); expect(L.houses.all.filter((h) => h.info.stage === 1).length).toBe(10); expect(L.houses.downs.length).toBe(30);
    const t = performance.now(); L.props.restore(); L.houses.restore(); expect(performance.now() - t).toBeLessThan(25); L.run(1 / 60); expect(print(L)).toBe(was); expect(L.houses.downs.length).toBe(0);
    finish(L, 0); L.run(.5); L.props.restore(); L.run(1 / 60); expect(print(L)).toBe(was); // in the middle of the fall
  }, 60_000);
  test('after an event what lay in ruins still does, and holes are holes, without a sound or a point', async () => {
    const L = await yard(); HOUSE_KINDS.forEach((k, i) => build(L, k, i * 30, 0)); L.vs.place(L.car, { x: 0, y: 0, z: 60 }, 0, 0, true); finish(L, 0); finish(L, 5); L.props.smash(L.houses.open(L.houses.all[7]).parts.find((p) => p.role === 'wall')!.i, { x: 5, y: 0, z: 0 }, 2, 1); L.run(3); const list = L.props.broken.slice(), stages = L.houses.all.map((h) => h.info.stage), P = L.props as any, there = Array.from(P.state.slice(0, P.n)).join(''); expect(stages[0]).toBe(3); expect(stages[5]).toBe(3); expect(stages[7]).toBe(1);
    L.props.restore(); L.houses.restore(); L.run(.1); const n = L.said.length, f = L.fx.length; L.props.clear(list); L.run(.2); expect(L.houses.all.map((h) => h.info.stage)).toEqual(stages); expect(L.said.length).toBe(n); expect(L.fx.length).toBe(f); expect(Array.from(P.state.slice(0, P.n)).join('')).toBe(there);
    const hit = L.p.ray({ x: 0, y: 5, z: 0 }, { x: 0, y: -1, z: 0 }, 8, 16)!; expect(hit.point.y).toBeGreaterThan(.2); expect(L.props.broken.slice().sort((a, b) => a - b)).toEqual(list.slice().sort((a, b) => a - b));
  }, 60_000);
  test('free roam: an old ruin far away stands again, a near one, a young one and one in the picture do not', async () => {
    const L = await yard(), g = L.g as any; build(L, 'diner', 0, 0); build(L, 'cabin', 600, 0); build(L, 'garage', 0, 700); L.run(.1); const was = print(L); L.vs.place(L.car, { x: 40, y: 0, z: 0 }, 0, 0, true); for (let i = 0; i < 3; i++) finish(L, i); L.run(3); const S = (): number[] => L.houses.all.map((h) => h.info.stage); expect(S()).toEqual([3, 3, 3]);
    const wait = (s: number): void => { for (let i = 0; i < s; i++) { for (let k = 0; k < 61; k++) L.houses.fixedUpdate(1 / 60); } }; wait(RULES.old - 20); expect(S()).toEqual([3, 3, 3]);
    g.gfx = { camera: { position: { x: 40, y: 3, z: 0 }, matrixWorld: { elements: [0, 0, 1, 0, 0, 1, 0, 0, -1, 0, 0, 0, 0, 0, 0, 1] } }, lampsOn() {}, lampsOff() {} }; /* looks along +x, at the cabin */ wait(30); expect(S()).toEqual([3, 3, 0]);
    g.gfx.camera.matrixWorld.elements[8] = 1; wait(3); expect(S()).toEqual([3, 0, 0]); g.modes.view.mode = 'race'; L.vs.place(L.car, { x: 900, y: 0, z: 900 }, 0, 0, true); g.gfx.camera.position.x = 900; g.gfx.camera.matrixWorld.elements[8] = -1; wait(3); expect(S()).toEqual([3, 0, 0]); g.modes.view.mode = 'roam'; wait(3); expect(S()).toEqual([0, 0, 0]); L.run(13); /* the last loose pieces are gone too */ expect(print(L)).toBe(was);
    for (const h of L.houses.all) expect(h.info.stage).toBe(0); finish(L, 1); L.run(3); expect(S()).toEqual([0, 3, 0]);
  }, 60_000);
});
