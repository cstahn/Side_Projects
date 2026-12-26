/** Balconies and awnings (src/world/propdefs-fronts.ts): they hang where they were baked before, come off, pay, and never touch a car on the way down. */
import { beforeAll, describe, expect, test, vi } from 'vitest';
import type { Game } from '../src/core/contracts';
import { Layer } from '../src/core/contracts';
import type { SmashEvent, Vehicle } from '../src/core/types';
import { Events } from '../src/core/events';
import { Rng } from '../src/core/rng';
import { createSave } from '../src/core/save';
import { initRapier, Physics } from '../src/physics/physics';
import { hasName } from '../src/score/labels';
import { WorldBuilder } from '../src/world/builder';
import { decodeMap, encodeMap } from '../src/world/bake';
import { Kit } from '../src/world/districts/kit';
import { createHarm } from '../src/world/harm';
import { createProps, type Props } from '../src/world/props';
import { frontMesh, HUNG } from '../src/world/propdefs-fronts';
import { PROPS } from '../src/world/propdefs';
import { buildMap, World } from '../src/world/world';
import { glasshouse } from '../src/world/districts/glasshouse';
import { ring } from '../src/world/districts/ring';
import { survey } from '../tools/lib/lots';
import { createVehicles } from '../src/vehicle/vehicles';

vi.setConfig({ testTimeout: 120_000, hookTimeout: 120_000 });
interface Hung { i: number; type: string; x: number; y: number; z: number; nx: number; nz: number; foot: number }
let g: Game, v: Vehicle, w: World, P: Props, step: (n?: number) => void, all: Hung[] = [], bal: Hung[] = [], awn: Hung[] = []; const smashed: SmashEvent[] = [];
beforeAll(async () => {
  await initRapier(); const ev = new Events(), physics = new Physics(ev), time = { now: 0, real: 0, scale: 1, frame: 0 };
  g = { events: ev, rng: new Rng(3), time, physics, playing: true, paused: false, save: createSave(null as never), sky: { w: { wet: 0, rain: 0, storm: 0, wind: 0 } }, assets: { has: () => false, names: () => [], mesh: () => { throw new Error('no meshes in tests'); } } } as unknown as Game;
  P = createProps(g) as Props; (g as any).props = P; w = new World(g, true, [ring, glasshouse]); (g as any).world = w; (g as any).vehicles = createVehicles(g); (g.vehicles as any).autoReset = false; if (!g.vehicles.player) g.vehicles.setPlayerCar('rivet'); v = g.vehicles.player; (g as any).harm = createHarm(g); ev.on('smash', (e) => { if ((HUNG as readonly string[]).includes(e.type)) smashed.push(e); });
  const S: any[] = [w, g.vehicles, P, g.harm]; step = (n = 1) => { for (let i = 0; i < n; i++) { for (const s of S) s.fixedUpdate?.(1 / 60); physics.step(1 / 60); for (const s of S) s.postPhysics?.(1 / 60); time.now += 1 / 60; } }; step(2);
  const Q = P as any; for (let i = 0; i < P.total; i++) { const type = P.idOf(i); if (!(HUNG as readonly string[]).includes(type)) continue; const p = P.where(i), h = Q.pos[i * 4 + 3]; all.push({ i, type, ...p, nx: -Math.sin(h), nz: -Math.cos(h), foot: w.groundY(p.x - Math.sin(h) * 1.5, p.z - Math.cos(h) * 1.5) }); } bal = all.filter((q) => q.type.startsWith('balcony')); awn = all.filter((q) => q.type.startsWith('awning'));
});
const fresh = (): void => { P.restore(); smashed.length = 0; g.vehicles.place(v, { x: 0, y: 400, z: 0 }, 0, 0, true); v.wrecked = false; v.health = 1; step(1); };
/** Those over a wall a car can reach: nothing solid on the last nine metres before it. */
const free = (L: Hung[]): Hung[] => L.filter((q) => { const x = q.x + q.nx * 9, z = q.z + q.nz * 9; if (Math.abs(w.groundY(x, z) - q.foot) > 0.4 || q.y - q.foot > 6) return false; return [-0.9, 0, 0.9].every((u) => { const r = g.physics.ray({ x: x + q.nz * u, y: q.foot + 0.9, z: z - q.nx * u }, { x: -q.nx, y: 0, z: -q.nz }, 14, Layer.WORLD | Layer.PROP); return r?.ref?.kind === 'world' && r.dist > 7.5 && r.dist < 10.5; }); });
const ram = (q: Hung, speed: number, frames = 90): void => { const x = q.x + q.nx * 8, z = q.z + q.nz * 8; g.vehicles.place(v, { x, y: w.groundY(x, z) + 0.1, z }, Math.atan2(q.nx, q.nz), speed, true); v.wrecked = false; v.health = 1; for (let i = 0; i < frames; i++) { v.input.throttle = 0; v.input.steer = 0; step(); } };

describe('on the houses', () => {
  test('336 balconies downtown and some hundred pieces along the streets of the beach town, and the canvas of the shops, all with a wall behind them and over the pavement', () => {
    const m = buildMap(), n: Record<string, number> = {}; for (const p of m.b.props) if ((HUNG as readonly string[]).includes(p.type)) n[p.type] = (n[p.type] ?? 0) + 1; console.log(n); const beach = m.b.props.filter((p) => p.type.startsWith('balcony') && p.z > 480), S = survey(m); expect(n.balcony + n.balcony_g - beach.length).toBe(336);
    // a tester rammed the pink corner house in the beach town and nothing came down: there were none
    expect(beach.length).toBeGreaterThan(60); expect(beach.length).toBeLessThan(125); for (const p of beach) { const nx = -Math.sin(p.heading), nz = -Math.cos(p.heading), id = `${p.x.toFixed(0)}, ${p.z.toFixed(0)}`; expect(S.solid(p.x - nx * 0.75, p.y - 0.2, p.z - nz * 0.75, 0.1), id).toBe(true); expect(S.solid(p.x + nx * 1.1, p.y - 0.2, p.z + nz * 1.1, 0.1), id).toBe(false); expect(p.y - m.b.groundY(p.x + nx * 1.5, p.z + nz * 1.5), id).toBeGreaterThan(2.6); expect(m.graph.nearestLane({ x: p.x, y: p.y - 3.5, z: p.z }, 20, undefined, true), id).toBeTruthy(); } expect(n.awning + n.awning_s + n.awning_r).toBeGreaterThan(600); expect(m.b.hung).toHaveLength(0);
    let wall = 0; for (const q of bal) { const r = g.physics.ray({ x: q.x + q.nx * 1.5, y: q.y + 0.5, z: q.z + q.nz * 1.5 }, { x: -q.nx, y: 0, z: -q.nz }, 4, Layer.WORLD); if (r && Math.abs(r.dist - 1.5 - 0.475) < 0.06) wall++; expect(q.y - q.foot).toBeGreaterThan(3.5); expect(q.y - q.foot).toBeLessThan(13); } expect(wall / bal.length).toBeGreaterThan(0.97); const up = m.b.props.filter((p) => p.type.startsWith('awning')).map((p) => p.y - m.b.groundY(p.x - Math.sin(p.heading) * 1.5, p.z - Math.cos(p.heading) * 1.5)); expect(Math.min(...up)).toBeGreaterThan(1.5); expect(Math.max(...up)).toBeLessThan(5.2); expect(up.filter((y) => y > 4).length).toBeLessThan(12); /* houses along a steep street, measured in the whole island: a district alone has other hills */
    // the packed map of a release build has them too, and knows what the walls are made of
    const d = decodeMap(encodeMap(m, 'x')).b; expect(d.props.filter((p) => (HUNG as readonly string[]).includes(p.type)).length).toBe(Object.values(n).reduce((a, c) => a + c, 0)); expect(d.looks).toEqual(m.b.looks); expect(d.colliderDefs.map((c) => (c.t === 'mesh' ? 0 : (c.look ?? 0)))).toEqual(m.b.colliderDefs.map((c) => (c.t === 'mesh' ? 0 : (c.look ?? 0))));
  });
  test('the city throws the same dice as if nobody hung them there, and nobody who looks for a free place sees them', () => {
    const run = (hang: boolean): unknown => { const r = new Rng(77), b = new WorldBuilder(), k = new Kit(b, r); if (!hang) b.hang = () => {}; for (let i = 0; i < 8; i++) k.row([[-120, i * 60], [120, i * 60 + 5]], 18, { hMin: 11, hMax: 44, startSide: true, endSide: true }); expect(b.props.some((p) => (HUNG as readonly string[]).includes(p.type))).toBe(false); expect(b.hung.length > 20).toBe(hang); return [r.next(), b.props.length, b.panes.length, b.lamps.length, b.triangles]; }; expect(run(true)).toEqual(run(false));
  });
  test('they cost no draw call, no collider and no more triangles than the baked ones: 12 a balcony, 10 a plain awning', () => {
    for (const t of HUNG) { const d = PROPS[t], lo = frontMesh(`p_${t}_lo`) as { tris: number; geometry: { attributes: { position: { count: number } } } }, full = frontMesh(`p_${t}`) as typeof lo; expect(d.hung).toBeGreaterThan(5); expect(lo.tris, t).toBeLessThanOrEqual(t === 'awning_s' ? 20 : 14); expect(full.geometry.attributes.position.count).toBeLessThan(200); expect(hasName(t), t).toBe(true); } for (const q of all) expect((P as any).cols[q.i]).toBeNull();
  });
});
describe('coming off', () => {
  test('a car that hits the wall under a balcony at 16 m/s or more shakes it off, a slower one does not', () => {
    const L = free(bal).filter((_, i, a) => i % Math.max(1, Math.floor(a.length / 8)) === 0).slice(0, 8), log: string[] = []; expect(L.length).toBeGreaterThan(3); let down = 0; for (const q of L) { fresh(); ram(q, 13); expect(P.isStanding(q.i), 'too slow').toBe(true); fresh(); ram(q, 27); if (!P.isStanding(q.i)) { down++; expect(smashed.some((e) => e.type === q.type && e.instigator === 1 && e.value === PROPS[q.type].value)).toBe(true); } expect(v.wrecked).toBe(false); log.push(`${q.x | 0},${q.z | 0}: ${P.isStanding(q.i) ? 'stands' : 'down'}`); } console.log(log.join(' | ')); expect(down).toBeGreaterThan(L.length * 0.6);
  });
  test('a blast and a weapon take them, and a new run hangs them up again', () => {
    let b = 0, s = 0, a = 0; const L = bal.filter((_, i) => i % 40 === 0), A = awn.filter((_, i) => i % 60 === 0); for (const q of L) { fresh(); g.physics.explode({ x: q.x + q.nx * 3, y: q.foot + 1, z: q.z + q.nz * 3 }, 9, 11, 1); step(40); if (!P.isStanding(q.i)) b++; fresh(); expect(P.isStanding(q.i)).toBe(true); g.harm.hit({ x: q.x, y: q.y + 0.4, z: q.z }, { x: -q.nx, y: 0, z: -q.nz }, 14, 1, { kind: 'rocket' }); step(20); if (!P.isStanding(q.i)) s++; } for (const q of A) { fresh(); g.physics.explode({ x: q.x + q.nx * 3, y: q.foot + 1, z: q.z + q.nz * 3 }, 6.5, 9, 1); step(40); if (!P.isStanding(q.i)) a++; }
    console.log(`blast ${b} and weapon ${s} of ${L.length} balconies, ${a} of ${A.length} awnings`); expect(b).toBeGreaterThan(L.length * 0.7); expect(s).toBe(L.length); expect(a).toBeGreaterThan(A.length * 0.8);
  });
  test('one that comes down on a car does nothing to it', () => {
    let hits = 0; const bump = g.events.on('impact', () => hits++); for (const q of free(bal).slice(0, 6)) { fresh(); const x = q.x + q.nx * 2.2, z = q.z + q.nz * 2.2; g.vehicles.place(v, { x, y: w.groundY(x, z) + 0.1, z }, Math.atan2(q.nz, -q.nx), 0, true); v.health = 1; step(40); hits = 0; const p = { ...v.pos }, h = v.health; P.smash(q.i, { x: q.nx * 4, y: 0, z: q.nz * 4 }, 0.4, 1); let near = 9; for (let i = 0; i < 120; i++) { step(); for (const r of P.loose) if (r.on) near = Math.min(near, Math.hypot(r.p.x - v.pos.x, r.p.y - v.pos.y - 0.7, r.p.z - v.pos.z)); } expect(near).toBeLessThan(3.5); expect(v.health).toBe(h); expect(v.wrecked).toBe(false); expect(hits).toBe(0); expect(Math.hypot(v.pos.x - p.x, v.pos.z - p.z)).toBeLessThan(0.1); } bump();
  });
  test('from the road nobody drives into one: they hang over everything that drives', () => { for (const q of bal) expect(q.y - q.foot).toBeGreaterThan(3.5); const n = awn.filter((q) => { const l = w.nearestLane({ x: q.x + q.nx * 0.7, y: q.foot, z: q.z + q.nz * 0.7 }, 12); return l && l.dist < (l.lane as unknown as { width: number }).width / 2 + 0.4; }); expect(n.map((q) => `${q.x | 0},${q.z | 0}`)).toEqual([]); });
});
