/** GRAND FINALE (src/powerups/effects/finale.ts): the ring, the eight shells, who feels them and what they set off. */
import { describe, expect, test } from 'vitest';
import type { Game } from '../src/core/contracts';
import type { Vehicle } from '../src/core/types';
import { IDS, POWER, RARITY_CHANCE, TUNE } from '../src/powerups/defs';
import { GrandFinale } from '../src/powerups/effects/finale';
import { roll } from '../src/powerups/pickups';
import { Rng } from '../src/core/rng';
import { Harm } from '../src/world/harm';
import { SetPiece, SetPieces } from '../src/world/setpieces';
import { census, DT, rig, type Rig } from './powerups-rig';

const T = TUNE.finale;
interface Show extends Rig { fire(v?: Vehicle): GrandFinale }
async function show(mode = 'roam'): Promise<Show> {
  const r = (await rig()) as Show, G = r.g as any; G.modes.view.mode = mode; G.assets ??= { has: () => false }; const harm = (G.harm = new Harm(r.g)), step = r.step; r.step = (n = 1) => { for (let i = 0; i < n; i++) { harm.fixedUpdate(DT); step(1); } }; r.secs = (s, until) => { for (let i = 0; i < Math.round(s / DT); i++) { r.step(); if (until?.()) return true; } return false; };
  r.fire = (v = r.me) => { r.p.give(v, 'finale'); expect(r.p.use(v)).toBe(true); return r.p.effects.find((e) => e.id === 'finale') as GrandFinale; }; r.v.place(r.me, { x: 0, y: 0, z: 350 }, 0, 25, true); r.cruise(r.me, 25); r.step(5); return r;
}
const from = (r: Rig, f: GrandFinale, v = r.me) => Math.hypot(f.at.x - v.pos.x, f.at.z - v.pos.z);

describe('where the ring lies', () => {
  test('beyond the three seconds of road the player needs next, and 25 metres more, whatever is marked and however fast one drives', async () => {
    const r = await show(); for (const speed of [0, 12, 30, 55, 80]) for (const d of [0, 25, 60, 160]) { r.v.place(r.me, { x: 0, y: 0, z: 350 }, 0, speed, true); const o = r.car('sedan', 'traffic', 2, d ? 350 - d : 390, 0, 0); (r.g as any).weapons = { target: d ? { pos: o.pos, v: o } : null }; r.p.give(r.me, 'finale'); r.p.use(r.me); const f = r.p.effects.find((e) => e.id === 'finale') as GrandFinale, m = from(r, f), need = Math.max(T.near, speed * T.need); expect(m).toBeGreaterThanOrEqual(need + T.keep - 0.01); expect(m).toBeLessThan(need + T.keep + 75); r.p.reset!(); r.v.despawn(o); }
  });
  test('the car that is marked gets its shells all the same, wherever the ring lies', async () => { const r = await show(), o = r.car('sedan', 'traffic', 0.5, 240, 0, 0); (r.g as any).weapons = { target: { pos: o.pos, v: o } }; const f = r.fire(); expect(Math.hypot(f.at.x - o.pos.x, f.at.z - o.pos.z)).toBeGreaterThan(8); r.secs(3.6); expect(o.wrecked).toBe(true); expect(Math.hypot(o.pos.x - 0.5, o.pos.z - 240)).toBeGreaterThan(3); expect(f.shells.filter((s) => s.on === o).length).toBeGreaterThan(0); });
  test('it leads a car that drives, and then lies still', async () => { const r = await show(), o = r.car('sedan', 'traffic', 0, 285, 0, 14); r.cruise(o, 14); (r.g as any).weapons = { target: { pos: o.pos, v: o } }; const f = r.fire(), z = f.at.z; expect(z).toBeLessThan(285 - 14); r.secs(2); expect(f.at.z).toBe(z); });
  test('follows the street round its corner', async () => { const r = await show(); r.v.place(r.me, { x: 0, y: 0, z: -350 }, 0, 25, true); r.cruise(r.me, 25); r.step(); const f = r.fire(); expect(from(r, f)).toBeGreaterThanOrEqual(T.near); expect(r.g.world.nearestLane(f.at, 14)).not.toBeNull(); });
});
describe('eight shells', () => {
  test('after 0.9 s, within 2.4 s, at least 0.3 s apart, inside the ring, never two in one step', async () => {
    const r = await show(); r.v.place(r.me, { x: 0, y: 0, z: 350 }, 0, 0, true); r.auto.clear(); const f = r.fire(), t0 = r.g.time.now, L: { t: number; p: any; e: any }[] = []; r.g.events.on('explosion', (e) => L.push({ t: r.g.time.now - t0, p: { ...e.pos }, e: { ...e } })); r.secs(4); const own = L.filter((q) => q.e.kind === 'finale'); expect(own.length).toBe(8); expect(own[0].t).toBeGreaterThan(0.85); expect(own[7].t).toBeLessThan(3.36);
    for (let i = 1; i < 8; i++) { expect(own[i].t - own[i - 1].t).toBeGreaterThan(0.3); expect(Math.hypot(own[i].p.x - own[i - 1].p.x, own[i].p.z - own[i - 1].p.z)).toBeGreaterThan(4.9); } for (const q of own) { expect(Math.hypot(q.p.x - f.at.x, q.p.z - f.at.z)).toBeLessThan(T.ring); expect(q.e.look).toBe('firework'); expect(q.e.radius).toBe(7); expect(q.e.power).toBe(14); expect(q.e.spare).toBe(r.me.id); }
    expect(r.calls.filter((c) => c === 'fx firework').length).toBe(8); expect(r.p.effects.length).toBe(0);
  });
  test('cars in the ring are wrecked and leave the lane; whoever lit it feels nothing, even standing in the ring', async () => {
    const r = await show(), cars = [r.car('sedan', 'traffic', 0.5, 282), r.car('hatch', 'traffic', -3, 279), r.car('van', 'traffic', 3, 285)]; (r.g as any).weapons = { target: { pos: { ...cars[0].pos }, v: cars[0] } }; r.fire(); r.auto.clear(); 
    r.secs(3.6, () => { r.me.body.setTranslation({ x: -1, y: 0.35, z: 283 + 40 }, true); r.me.body.setLinvel({ x: 0, y: 0, z: 0 }, true); return false; }); expect(cars.filter((c) => c.wrecked).length).toBeGreaterThanOrEqual(2); for (const c of cars.filter((q) => q.wrecked)) expect(Math.abs(c.pos.x)).toBeGreaterThan(2.5); expect(r.of('wreck').filter((w) => w.cause === 'weapon').length).toBeGreaterThanOrEqual(2);
    const q = await show(); const f = q.fire(); q.auto.clear(); const h = q.me.health; let most = 0; for (let i = 0; i < 240; i++) { q.me.body.setTranslation({ x: f.at.x + 1, y: 0.35, z: f.at.z + 1 }, true); q.me.body.setLinvel({ x: 0, y: 0, z: 0 }, true); q.step(); most = Math.max(most, Math.hypot(q.me.vel.x, q.me.vel.z)); } expect(most).toBeLessThan(0.6); expect(q.me.health).toBe(h); expect(q.me.wrecked).toBe(false);
  });
  test('driving into it at full speed: never one beside the car, all eight come down, the late ones further on, and nothing slows the car', async () => {
    const r = await show(); r.v.place(r.me, { x: 0, y: 0, z: 350 }, 0, 55, true); r.auto.set(r.me, (v) => { v.input.throttle = 1; v.input.steer = 0; }); const near: number[] = []; r.g.events.on('explosion', (e) => { if (e.kind === 'finale') { near.push(Math.hypot(e.pos.x - r.me.pos.x, e.pos.z - r.me.pos.z)); expect((e.pos.z - r.me.pos.z) * r.me.fwd.z).toBeGreaterThan(0); } }); const f = r.fire(); let most = 99; r.secs(3.6, () => { most = Math.min(most, Math.hypot(f.at.x - r.me.pos.x, f.at.z - r.me.pos.z)); return false; }); expect(most, 'the ring lies where one is only after the last shell').toBeLessThan(40); expect(near.length).toBe(8); expect(Math.min(...near)).toBeGreaterThan(T.clear - 3); expect(r.me.health).toBe(1); expect(r.me.speed).toBeGreaterThan(45);
  });
  test('a rival who lights one in a race never takes the car from the player, and a rival loses places, not the car', async () => {
    const r = await show('race'); r.g.modes.view.racers = 3; (r.g.modes.view as any).timeUsed = 60; const foe = r.car('rivet', 'rival', 0, 380, 0, 20), other = r.car('rivet', 'rival', 1, 300, 0, 0); r.fire(foe); const f = r.p.effects.find((e) => e.id === 'finale') as GrandFinale; r.auto.clear(); r.v.place(r.me, { ...f.at }, 0, 0, true); other.body.setTranslation({ x: f.at.x + 1.5, y: 0.4, z: f.at.z - 1 }, true); r.secs(3.6); expect(r.me.wrecked).toBe(false); expect(r.me.health).toBeGreaterThan(0.5); expect(other.wrecked).toBe(false); expect(Math.hypot(other.pos.x - f.at.x - 1.5, other.pos.z - f.at.z + 1)).toBeGreaterThan(1.5);
  });
  test('gone with the run, nothing left behind', async () => { const r = await show(), was = census(r); r.fire(); r.secs(1.5); r.g.events.emit('runEnd', { mode: 'roam' }); r.step(); expect(r.p.effects.length).toBe(0); expect(census(r).out).toBe(was.out); const n = r.of('explosion').length; r.secs(2); expect(r.of('explosion').filter((e) => e.kind === 'finale').length).toBe(r.of('explosion').slice(0, n).filter((e) => e.kind === 'finale').length); });
});
describe('what it sets off', () => {
  class Dummy extends SetPiece { hits = 0; constructor(g: Game, id: string, breaker: boolean) { super(g, { id, name: id, pos: { x: 0, y: 0, z: 280 }, radius: 100, cost: 1, armed: false, fired: false, routeBreaker: breaker }); } override boom(_p: unknown, _r: number, power: number, by: number): void { if (power >= 11) { this.hits++; this.fire(by); } } protected onWarn(): void {} protected onAction(): void {} protected move(): void {} protected onRestore(): void {} draw(): void {} }
  const with_ = async (mode: string) => { const r = await show(mode), S = new SetPieces(r.g), a = S.register((g) => new Dummy(g, 'crane-x', false)) as Dummy, b = S.register((g) => new Dummy(g, 'bridge-x', true)) as Dummy; (r.g as any).setpieces = S; if (mode === 'race') (r.g.modes.view as any).timeUsed = 60; r.fire(); r.secs(3.6); return { a, b }; };
  test('cranes come down; what closes the course stands in a race and only there', async () => { const race = await with_('race'); expect(race.a.info.fired).toBe(true); expect(race.b.hits).toBe(0); expect(race.b.info.fired).toBe(false); const roam = await with_('roam'); expect(roam.a.info.fired).toBe(true); expect(roam.b.info.fired).toBe(true); });
});
describe('how one gets it', () => {
  test('a tap in the third of a second in which it is not ready yet is kept, and the button says how far it is; whoever was firing rockets a moment before did not mean it', async () => {
    const r = await show(), P = r.p as unknown as { fresh(v: Vehicle): number }, tap = (): void => { (r.g.input as unknown as { press(a: string): void }).press('powerup'); r.step(); }, on = (): boolean => r.p.effects.some((e) => e.id === 'finale');
    r.p.give(r.me, 'finale'); r.step(); expect(P.fresh(r.me)).toBeLessThan(0.2); tap(); expect(on()).toBe(false); expect(r.p.held(r.me)?.id).toBe('finale'); r.secs(0.2); expect(P.fresh(r.me)).toBeGreaterThan(0.5); expect(on()).toBe(false); r.secs(0.2); expect(on()).toBe(true); expect(r.p.held(r.me)).toBeNull(); expect(P.fresh(r.me)).toBe(1);
    r.p.reset!(); r.step(); tap(); r.secs(0.2); r.p.give(r.me, 'finale'); r.step(3); tap(); r.secs(1); expect(on()).toBe(false); expect(r.p.held(r.me)?.id).toBe('finale'); tap(); expect(on()).toBe(true);
  });
  test('the rarest of all, never in the first two runs, and it has a place on the sheet of the coins', async () => { const rng = new Rng(5), n: Record<string, number> = {}; for (let i = 0; i < 20000; i++) { const k = roll(rng); n[k] = (n[k] ?? 0) + 1; } for (const id of IDS) if (id !== 'finale') expect(n.finale).toBeLessThan(n[id]); expect(n.finale).toBeGreaterThan(100); expect(IDS.length).toBeLessThanOrEqual(12); expect(POWER.finale.rarity).toBe(2); expect(RARITY_CHANCE[2]).toBeLessThan(0.2); });
  test('rivals wait for a good moment', async () => { const r = await show('race'); const foe = r.car('rivet', 'rival', 0, 380, 0, 20); r.p.give(foe, 'finale'); r.v.place(r.me, { x: 0, y: 0, z: -380 }, 0, 0, true); expect(r.p.wantsToUse(foe)).toBe(false); r.car('rivet', 'rival', 0, 330, 0, 0); expect(r.p.wantsToUse(foe)).toBe(true); });
});
