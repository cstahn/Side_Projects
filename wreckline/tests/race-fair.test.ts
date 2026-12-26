/** FAIR IN A RACE: how the others look at the player who is far behind or far in front, three safe seconds after coming back, TURN ROUND when that is the shorter way, the loud button, and the ring of a crash site that waits. */
import { describe, expect, test } from 'vitest';
import { headingOf, wrapPi } from '../src/core/math';
import { Arena, PAY } from '../src/modes/arena';
import { bandOf, HONEST } from '../src/modes/form';
import { BAND } from '../src/rivals/rivals';
import type { Car } from '../src/vehicle/sim';
import { rig, type Rig } from './modes-kit';

const SLOW = 280000;
const me = (r: Rig): Car => r.g.vehicles.player as Car;
const go = (r: Rig, id: string): any => { r.g.settings.v.autoDrive = false; r.drive(() => { r.input.override = { steer: 0, throttle: 0, brake: 0, drift: false, boost: false, pitch: 0 }; }); r.start('race', id); expect(r.until(() => r.modes.view.phase === 'play', 14)).toBe(true); r.g.traffic.density = 0; return r.modes.raceRules as any; };
/** Turned round on the spot by a crash: nobody has put the car anywhere, so nobody has been told. */
const spin = (r: Rig, h: number, speed = 0): void => { const v = me(r); v.body.setRotation({ x: 0, y: Math.sin(h / 2), z: 0, w: Math.cos(h / 2) }, true); v.body.setLinvel({ x: -Math.sin(h) * speed, y: 0, z: -Math.cos(h) * speed }, true); v.body.setAngvel({ x: 0, y: 0, z: 0 }, true); };

describe('close races', () => {
  test('all of it in the first three races, half later, none in a duel and in the last events', () => { expect([bandOf(0, 1), bandOf(2, 3), bandOf(3, 1), bandOf(12, 9), bandOf(0, 1, true), bandOf(9, HONEST)]).toEqual([1, 1, 0.5, 0.5, 0, 0]); });
  test('far behind the middle they take it easier, far in front they push, in the last 20 seconds and beside them nothing', async () => {
    const r = await rig(3), R = go(r, 'race-candy'), S = r.rivals as any, O = R.open, e = R.me.e, L = S.list; expect(S.band).toBe(1); r.until(() => r.modes.view.timeUsed > BAND.start + 1, 20); const T = (): number[] => L.map((q: any) => q.way.entry.total).sort((a: number, b: number) => b - a), V = 38;
    const lean = (total: number): number => { S.lean = 0; for (let i = 0; i < 100; i++) { e.total = total; S.sway(O, V); } return S.lean; }, half = O.length / 2; for (const q of L) q.way.entry.total = half - q.seat * 20; const mid = T()[L.length >> 1], first = T()[0];
    expect(lean(mid)).toBe(0); expect(lean(mid - 5 * V)).toBe(0); expect(lean(mid - 8 * V)).toBeLessThan(-0.3); expect(lean(mid - 14 * V)).toBeCloseTo(-BAND.ease, 5); expect(lean(first + 4 * V)).toBe(0); expect(lean(first + 7 * V)).toBeGreaterThan(0.4); expect(lean(first + 12 * V)).toBeCloseTo(BAND.push, 5);
    /* driving, not cheating: only the level moves */ S.lean = -1; for (let i = 0; i < 40; i++) { e.total = mid - 14 * V; S.together(O); } const slow = L.map((q: any) => q.mine.pace); for (let i = 0; i < 120; i++) { e.total = first + 14 * V; S.together(O); } for (const [i, q] of L.entries()) { expect(q.mine.pace).toBeGreaterThan(slow[i]); expect(q.mine.pace).toBeLessThanOrEqual(1); expect(q.mine.corner).toBeLessThanOrEqual(1.05); }
    for (const q of L) q.way.entry.total = O.length - 15 * V; expect(lean(O.length - 27 * V + 0)).toBeLessThan(0); expect(lean(O.length - 19 * V)).toBe(0); for (const q of L) q.way.entry.total = O.length - 60 * V; expect(lean(O.length - 19 * V)).toBe(0); S.band = 0; expect(lean(mid - 14 * V)).toBe(0); r.menu(); r.secs(0.2);
    go(r, 'duel-nana'); expect(S.band).toBe(0); r.menu(); r.secs(0.2);
  }, SLOW);
});
describe('put back on the road', () => {
  test('nobody can wreck the car for three seconds, its lamps blink, and falling still counts', async () => {
    const r = await rig(4), R = go(r, 'race-glass'), V = r.g.vehicles; r.secs(4); V.wreck(me(r), 0, 'wall', 2); expect(r.until(() => !me(r).wrecked, 6)).toBe(true); r.frame(2); expect(me(r).rig.indicator).toBe(2);
    for (const cause of ['ram', 'setpiece', 'wall'] as const) { V.wreck(me(r), 60, cause, 3); expect(me(r).wrecked, cause).toBe(false); expect(me(r).health).toBeGreaterThan(0.25); } r.secs(2.7); V.wreck(me(r), 60, 'ram', 3); expect(me(r).wrecked).toBe(false); r.secs(0.4); expect(me(r).rig.indicator).toBe(0); V.wreck(me(r), 60, 'ram', 3); expect(me(r).wrecked).toBe(true);
    expect(r.until(() => !me(r).wrecked, 6)).toBe(true); r.frame(3); V.wreck(me(r), 0, 'fall', 1); expect(me(r).wrecked).toBe(true); r.menu(); r.secs(0.2); expect(R).toBeTruthy();
    r.start('arena', 'arena'); r.until(() => r.modes.view.phase === 'play', 14); r.secs(1); V.wreck(me(r), 0, 'ram', 2); expect(r.until(() => !me(r).wrecked, 6)).toBe(true); r.secs(1.8); V.wreck(me(r), 3, 'ram', 2); expect(me(r).wrecked).toBe(false); r.secs(0.4); V.wreck(me(r), 3, 'ram', 2); expect(me(r).wrecked).toBe(true); r.menu(); r.secs(0.2);
  }, SLOW);
  test('no lorry comes the other way within 150 m, and no recovery truck is near', async () => {
    const r = await rig(5), R = go(r, 'race-tow'), V = r.g.vehicles; r.secs(3); const P = R.pursuit; P.level = 2.5; P.heat = 2; expect(r.until(() => P.trucks.length > 0, 14)).toBe(true); const s = { ...r.modes.spot }, at = { ...s.pos }, f = { x: -Math.sin(s.heading), z: -Math.cos(s.heading) };
    for (const q of [...V.list]) if (q.kind === 'traffic') V.despawn(q); const bus = V.spawn('tanker', 'traffic', { x: at.x + f.x * 90, y: at.y, z: at.z + f.z * 90 }, s.heading + Math.PI, { speed: 20 }), away = V.spawn('tanker', 'traffic', { x: at.x + f.x * 60 + f.z * 3, y: at.y, z: at.z + f.z * 60 - f.x * 3 }, s.heading, { speed: 20 }); r.frame(2);
    r.respawn.back(true, s as never); expect(V.byId(bus.id) === bus, 'the lorry that comes').toBe(false); expect(V.byId(away.id) === away, 'one that drives the same way').toBe(true); const near = (): number => Math.min(1e9, ...P.trucks.map((t: any) => Math.hypot(t.v.pos.x - me(r).pos.x, t.v.pos.z - me(r).pos.z))); expect(near()).toBeGreaterThan(150); r.until(() => { expect(near()).toBeGreaterThan(60); return false; }, 3); r.menu(); r.secs(0.2);
  }, SLOW);
});
describe('the wrong way', () => {
  test('a crash has turned the car round: TURN ROUND, not round the block; and whoever drives off all the same gets a loud BACK TO THE RACE after three seconds', async () => {
    const r = await rig(6), v = r.modes.view, bad: string[] = []; let loud = 0, tries = 0;
    for (const [id, secs] of [['race-candy', 3], ['race-glass', 2.5], ['race-rust', 3], ['race-lumen', 2.5]] as const) {
      const R = go(r, id), w = R.way, p = me(r); r.drive(() => { r.input.override = { steer: 0, throttle: 1, brake: 0, drift: false, boost: false, pitch: 0 }; }); r.secs(secs); const h = headingOf(p.fwd.x, p.fwd.z); spin(r, h + Math.PI); r.frame(2); const e = R.me.e, d0 = e.dist; let around = 0, first = -1, t = 0, far = 0; tries++;
      const O = { was: false }; r.until(() => { t += 1 / 60; if (v.around) { around += 1 / 60; if (first < 0) first = t; } if (R.view.loud && !O.was) { O.was = true; loud++; if (!v.lost) bad.push(`${id}: loud, but no button`); far = t; } return t > 7 || p.wrecked; }, 8); if (first < 0 || first > 2.5 /* in Sugar Coated somebody runs into the car first */) bad.push(`${id}: TURN ROUND after ${first.toFixed(1)} s, ${d0.toFixed(0)} m to go, why ${w.why}`); console.log(`${id}: TURN ROUND after ${first.toFixed(1)} s for ${around.toFixed(1)} s, loud after ${far.toFixed(1)} s, ${d0.toFixed(0)} > ${e.dist.toFixed(0)} m`);
      if (R.view.loud) { r.respawn.back(false); r.frame(8); expect(R.view.loud).toBe(false); expect(Math.abs(wrapPi(headingOf(p.fwd.x, p.fwd.z) - w.strip.heading(w.at.s)))).toBeLessThan(0.7); } r.menu(); r.secs(0.2);
    } expect(bad).toEqual([]); expect(loud).toBeGreaterThanOrEqual(tries - 1);
  }, SLOW);
});
test('the arena: a ram into the one on the needle pays more, tail first more still, and a shot pays less and is no part of a row', async () => {
  const r = await rig(8); r.start('arena', 'arena'); r.until(() => r.modes.view.phase === 'play', 14); const A = (r.modes as any).rules.arena as any, p = me(r), him = A.fighters[1], hit = (): number => { const s = A.me.score; r.g.events.emit('impact', { a: p, b: him.v, point: him.v.pos, normal: { x: 0, y: 0, z: 1 }, speed: 20, force: 1, instigator: 1 }); return A.me.score - s; }, roll = (k: number): void => { p.preVel.x = p.fwd.x * k; p.preVel.y = 0; p.preVel.z = p.fwd.z * k; };
  expect(A).toBeInstanceOf(Arena); A.foe = null; roll(20); expect(hit()).toBe(PAY.damage); A.foe = him; expect(hit()).toBe(Math.round(PAY.damage * PAY.marked)); roll(-12); expect(hit()).toBe(Math.round(PAY.damage * PAY.marked * PAY.tail));
  A.foe = null; roll(20); const wreck = (i: number, cause: string): number => { const f = A.fighters[i], s = A.me.score; f.v.wrecked = false; r.g.events.emit('wreck', { victim: f.v, by: 1, cause: cause as never, force: 1, pos: f.v.pos }); return A.me.score - s; }; const ram = wreck(1, 'ram'), row = A.me.row; expect(row).toBe(1); const shot = wreck(1, 'weapon'); expect(shot / ram).toBeCloseTo(PAY.shot, 1); expect(A.me.row).toBe(row); expect(wreck(1, 'ram') / ram).toBeCloseTo(1 + PAY.rowStep, 1); r.menu();
}, SLOW);
test('START at the ring of a crash site stays while the player brakes, rolls out and stands near it, and goes four seconds after driving off on the gas', async () => {
  const r = await rig(7), roam = r.modes.roam as any, p = me(r); r.g.settings.v.autoDrive = false; r.start('roam', 'free'); (r.rivals as any).visitors = 0; r.g.rivals.clear(); r.g.traffic.density = 0; r.g.save.d.level = 9; r.until(() => r.modes.view.timeUsed > 1, 4); const { allSites } = await import('../src/modes/crash/list'), s = allSites().find((q) => q.id === 'four-way')!, A = s.ring;
  let throttle = 0; r.drive(() => { r.input.override = { steer: 0, throttle, brake: 0, drift: false, boost: false, pitch: 0 }; }); const put = (d: number, speed: number): void => { r.g.vehicles.place(p, { x: A.x, y: A.y ?? 0, z: A.z - d }, 0, speed, false); r.frame(2); }; put(0, 0); r.until(() => r.modes.offer?.kind === 'crash', 3); expect(r.modes.offer?.id).toBe(s.id); expect(roam.ringX).toBe(A.x);
  put(60, 0); r.secs(9); expect(r.modes.offer?.id, 'standing 60 m further on').toBe(s.id); put(130, 5); r.secs(1); expect(r.modes.offer?.id, 'rolling').toBe(s.id); r.g.vehicles.place(p, { x: A.x, y: A.y ?? 0, z: A.z - 60 }, 0, 30, false); throttle = 1; r.until(() => !r.modes.offer, 12); const d = Math.hypot(p.pos.x - A.x, p.pos.z - A.z); expect(r.modes.offer).toBeNull(); expect(d).toBeGreaterThan(100); r.menu();
}, SLOW);
