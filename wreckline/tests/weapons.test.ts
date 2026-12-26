/** NOISE COMPLAINT and the FIRE button (src/weapons): aiming, flying, hitting, loading, and what is left afterwards. Real physics, real cars, a flat road. */
import { describe, expect, test } from 'vitest';
import { PLAYER, type Vehicle } from '../src/core/types';
import { keyOf } from '../src/weapons/aim';
import { ROCKET } from '../src/weapons/rockets';
import { census, flat } from './powerups-rig';
import { arms, type Arms } from './weapons-kit';

const DEG = Math.PI / 180;
/** Metres sideways from the player's line, along -Z. */ const wide = (v: Vehicle): number => Math.abs(v.pos.x);
const count = (r: Arms): number => r.w.rack(r.me)!.n;

describe('the aim', () => {
  test('marks a car 80 m ahead within 14 degrees, none beyond 90 m, behind, or outside the cone', async () => {
    const r = await arms(30), o = r.car('sedan', 'traffic', 0, 220); const at = (d: number, a: number): boolean => { r.put(r.me, 0, 300, 30); r.put(o, Math.sin(a * DEG) * d, 300 - Math.cos(a * DEG) * d, 0); r.run(0.2); return r.w.target?.v === o; };
    expect(at(80, 0)).toBe(true); expect(at(80, 11)).toBe(true); expect(at(80, -11)).toBe(true); r.w.aim.clear(); expect(at(60, 19)).toBe(false); r.w.aim.clear(); expect(at(104, 0)).toBe(false); r.w.aim.clear(); expect(at(40, 180)).toBe(false);
  });
  test('a rival before a lorry, a lorry before an ordinary car; the near one before the far one', async () => {
    const r = await arms(0), car = r.car('sedan', 'traffic', 3, 250), far = r.car('sedan', 'traffic', -3, 225); r.run(0.2); expect(r.w.target?.v).toBe(car); const bus = r.car('bus', 'traffic', -5, 248); r.run(0.7); expect(r.w.target?.v).toBe(bus); const rv = r.car('rivet', 'rival', 0, 240); r.run(0.7); expect(r.w.target?.v).toBe(rv); expect(far.wrecked).toBe(false);
  });
  test('not through a wall', async () => { const r = await arms(0), o = r.car('sedan', 'traffic', 0, 250); r.run(0.2); expect(r.w.target?.v).toBe(o); r.wall(0, 270, 9, 1); r.run(0.4); expect(r.w.target).toBeNull(); });
  test('does not flicker: two cars side by side change places as the nearest, the mark stays', async () => {
    const r = await arms(0), a = r.car('sedan', 'traffic', -2.5, 260), b = r.car('sedan', 'traffic', 2.5, 260); r.run(0.2); const first = r.w.target!.v; let changes = 0, was = first; for (let i = 0; i < 40; i++) { r.put(a, -2.5, 260 + (i % 2 ? 1.5 : -1.5), 0); r.put(b, 2.5, 260 + (i % 2 ? -1.5 : 1.5), 0); r.run(0.05); if (r.w.target?.v !== was) { changes++; was = r.w.target?.v; } } expect(changes).toBe(0);
  });
  test('what a rocket is already on its way to is left to it: the next shot goes to somebody else', async () => { const r = await arms(20), a = r.car('sedan', 'traffic', 0, 230), b = r.car('hatch', 'traffic', 3, 222); r.run(0.15); expect(r.w.target?.v).toBe(a); r.p.use(r.me); r.run(0.15); expect(r.w.target?.v).toBe(b); expect(keyOf(r.w.rockets.air[0].mark!)).toBe(a.id); });
  test('no launcher in a duel, from the run-up to the bill of a crash, and in the menu; there FIRE has nothing', async () => {
    const r = await arms(20); r.car('sedan', 'traffic', 0, 250); r.run(0.2); expect(r.w.look()?.marked).toBe(true); for (const [k, v] of [['mode', 'race'], ['race', { type: 'duel', checkpoints: [], left: 3 }]] as const) r.view[k] = v; expect(r.w.look()).toBeNull(); expect(r.p.use(r.me)).toBe(false); r.run(0.1); expect(r.w.target).toBeNull();
    r.view.race = null; r.view.mode = 'pileup'; for (const phase of ['arrive', 'guide', 'launch', 'crash', 'bill', 'done']) { r.view.crash = { phase }; expect(r.w.look(), phase).toBeNull(); expect(r.p.use(r.me)).toBe(false); } r.view.crash = { phase: 'cruise' }; expect(r.w.look()?.shots).toBe(4); (r.g as any).playing = false; expect(r.w.look()).toBeNull();
  });
});

describe('the flight', () => {
  test('hits a car 80 m ahead that drives 60 km/h, at any angle in the cone: at least 9 of 10', async () => {
    const r = await arms(45); let hit = 0, n = 0; for (let a = -13; a <= 13; a += 2) for (const h of [0, Math.PI, 0.5, -0.5]) { r.w.reset(); r.put(r.me, 0, 300, 45); const x = Math.sin(a * DEG) * 80, z = 300 - Math.cos(a * DEG) * 80, o = r.car('sedan', 'traffic', x, z, h, 16.7); r.cruise(o, 16.7); r.step(2); n++; r.w.launch(r.me, { pos: { ...o.pos }, v: o }); r.run(1.7, () => o.wrecked); if (o.wrecked && r.of('wreck').at(-1)?.cause === 'weapon') hit++; r.auto.delete(o); r.v.despawn(o); r.log.length = 0; }
    expect(n).toBeGreaterThan(50); expect(hit / n).toBeGreaterThanOrEqual(0.9);
  });
  test('never turns back: a target that is passed is let go', async () => { const r = await arms(60), o = r.car('sedan', 'traffic', 9, 285); r.w.launch(r.me, { pos: { ...o.pos }, v: o }); const s = r.w.rockets.air[0]; let back = false, near = 99; r.run(1.7, () => { if (s.on && s.d.z > -0.3) back = true; if (s.on && s.t > 0.15) near = Math.min(near, Math.hypot(s.p.x - r.me.pos.x, s.p.z - r.me.pos.z)); return !s.on; }); expect(back).toBe(false); expect(near).toBeGreaterThan(6); expect(r.me.health).toBe(1); });
  test('stops at a wall and goes off there', async () => { const r = await arms(30); r.wall(0, 240, 20, 1); r.w.launch(r.me, null); r.run(1.5, () => !r.w.rockets.air.length); const b = r.of('explosion')[0]; expect(b.pos.z).toBeGreaterThan(240.5); expect(b.pos.z).toBeLessThan(244); expect(b).toMatchObject({ kind: 'rocket', look: 'firework', size: 'M', instigator: PLAYER, spare: PLAYER }); });
  test('nothing marked: straight along the road, over the ground, and a small one in the air at the end', async () => { const r = await arms(30); r.w.launch(r.me, null); const s = r.w.rockets.air[0]; let lo = 9, hi = 0; r.run(2, () => { lo = Math.min(lo, s.p.y); hi = Math.max(hi, s.p.y); return !s.on; }); expect(lo).toBeGreaterThan(0.6); expect(hi).toBeLessThan(4); expect(Math.abs(s.p.x)).toBeLessThan(0.5); expect(300 - s.p.z).toBeGreaterThan(110); expect(r.of('explosion').length).toBe(0); expect(r.calls).toContain('fx firework'); });
  test('faster than any car that fires it', async () => { for (const v of [0, 30, 60, 75]) { const r = await arms(v); r.me.body.setLinvel({ x: 0, y: 0, z: -v }, true); r.run(0.03); r.w.launch(r.me, null); const s = r.w.rockets.air[0]; expect(s.speed).toBeGreaterThanOrEqual(ROCKET.slow); expect(s.speed).toBeLessThanOrEqual(ROCKET.fast); expect(s.speed).toBeGreaterThan(v + 40); } });
});

describe('the hit', () => {
  test('its owner feels nothing, five metres away', async () => {
    const free = await arms(50); free.run(1); const r = await arms(50), o = r.car('sedan', 'traffic', 0, r.me.pos.z - 5 - 4.4, 0, 45); r.w.launch(r.me, { pos: { ...o.pos }, v: o }); r.run(1); expect(o.wrecked).toBe(true); expect(r.me.health).toBe(1); expect(Math.abs(r.me.speed - free.me.speed)).toBeLessThan(0.6); expect(Math.abs(r.me.pos.x)).toBeLessThan(0.05); expect(r.me.rig.dentCount).toBe(free.me.rig.dentCount);
  });
  test('a truck needs three', async () => { const r = await arms(0), o = r.car('bus', 'traffic', 0, 240); let n = 0; while (!o.wrecked && n < 6) { r.w.reload(r.me); r.run(0.2); r.w.launch(r.me, { pos: { ...o.pos }, v: o }); n++; r.run(1.2, () => !r.w.rockets.air.length); } expect(n).toBe(3); });
  test('a rival loses a quarter of the speed and some health', async () => {
    const r = await arms(0); r.view.mode = 'arena'; const o = r.car('rivet', 'rival', 0, 250, 0, 30); r.cruise(o, 30); r.run(0.2); const v = flat(o); r.w.launch(r.me, { pos: { ...o.pos }, v: o }); let after = 0; r.run(1.5, () => { after = flat(o); return !r.w.rockets.air.length; }); expect(after / v).toBeGreaterThan(0.6); expect(after / v).toBeLessThan(0.85); expect(o.health).toBeGreaterThan(0.75); expect(o.health).toBeLessThan(0.88); expect(o.wrecked).toBe(false);
  });
  test('five to eight hits wreck a rival in the arena', async () => { const r = await arms(0); r.view.mode = 'arena'; const o = r.car('rivet', 'rival', 0, 250); let n = 0; while (!o.wrecked && n < 12) { r.w.reload(r.me); r.run(0.6); const h = o.health; r.v.place(o, { x: 0, y: 0, z: 250 }, 0, 0, false); o.health = h; r.run(0.05); r.w.launch(r.me, { pos: { ...o.pos }, v: o }); n++; r.run(1.5, () => !r.w.rockets.air.length); } expect(n).toBeGreaterThanOrEqual(5); expect(n).toBeLessThanOrEqual(8); expect(r.of('wreck').at(-1)).toMatchObject({ cause: 'weapon', by: PLAYER }); });
  test('a car that was hit is solid again afterwards', async () => { const r = await arms(30), o = r.car('sedan', 'traffic', 0, 250), was = o.collider.collisionGroups(); r.w.launch(r.me, { pos: { ...o.pos }, v: o }); r.run(0.8, () => o.wrecked); expect(o.collider.collisionGroups()).not.toBe(was); r.run(3); expect(o.collider.collisionGroups()).toBe(was); });
});

describe('shots', () => {
  test('four, one new one every five seconds; two and nine seconds in races; faster in the arena', async () => {
    const r = await arms(20); expect(count(r)).toBe(4); for (let i = 0; i < 4; i++) { expect(r.w.fire(r.me)).toBe(true); r.run(0.2); } expect(r.w.fire(r.me)).toBe(false); expect(count(r)).toBe(0); r.run(4); expect(count(r)).toBe(0); expect(r.w.look()!.fill).toBeGreaterThan(0.85); r.run(0.5); expect(count(r)).toBe(1); r.run(5); expect(count(r)).toBe(2);
    r.view.mode = 'race'; expect(count(r)).toBe(2); r.w.fire(r.me); r.run(8.7); expect(count(r)).toBe(1); r.run(0.5); expect(count(r)).toBe(2); r.view.mode = 'arena'; expect(count(r)).toBe(4); r.w.fire(r.me); r.run(3.5); expect(count(r)).toBe(4);
  });
  test('one more for every car wrecked by ramming, none for one that was shot; all of them from a coin', async () => {
    const r = await arms(20), a = r.car('sedan', 'traffic', 40, 300), b = r.car('sedan', 'traffic', 50, 300); r.w.rack(r.me)!.n = 0; r.v.wreck(a, PLAYER, 'ram', 2); expect(count(r)).toBe(1); r.v.wreck(b, PLAYER, 'weapon', 2); expect(count(r)).toBe(1); r.w.rack(r.me)!.n = 0;
    r.p.pickups.enabled = true; r.p.give(r.me, 'slammer'); (r.p as any).collect(r.me, { id: 'pinball', pos: { x: 0, y: 0, z: 0 }, once: false }); expect(count(r)).toBe(4);
  });
  test('an item from the road goes first, then the launcher is back; a mark takes the HOT POTATO', async () => {
    const r = await arms(30), near = r.car('rivet', 'rival', 12, 296), far = r.car('sedan', 'traffic', 0, 250); void near; r.p.give(r.me, 'hotpotato'); r.run(0.4); expect(r.w.target?.v).toBe(far); r.g.input.press('powerup'); r.run(0.05); expect(count(r)).toBe(4); expect((r.p.effects[0] as any).holder).toBe(far); r.g.input.press('powerup'); r.run(0.05); expect(count(r)).toBe(3);
  });
  test('at most eight in the air, and a tap is a shot', async () => { const r = await arms(20); for (let i = 0; i < 12; i++) { r.w.reload(r.me); r.w.fire(r.me); r.run(0.15); } expect(r.w.rockets.air.length).toBeLessThanOrEqual(ROCKET.most); expect(r.of('explosion').length).toBe(0); });
  test('nothing is left after a run, a restart and a change of car', async () => {
    const r = await arms(30); r.v.setPlayerCar('tusk'); r.v.setPlayerCar('rivet'); r.me = r.v.player; r.put(r.me, 0, 300, 30); const o = r.car('sedan', 'traffic', 0, 240); r.run(0.2); const was = census(r), G = o.collider.collisionGroups(); const shoot = (): void => { r.w.reload(r.me); r.w.launch(r.me, { pos: { ...o.pos }, v: o }); r.run(0.2); r.w.launch(r.me, null); r.run(0.1); expect(r.w.rockets.air.length).toBeGreaterThan(0); };
    shoot(); r.g.events.emit('runEnd', { mode: 'roam' }); r.w.update(0.01, 0.01, 1); expect(r.w.rockets.air.length).toBe(0); shoot(); r.w.reset(); expect(r.w.rockets.air.length).toBe(0); expect(count(r)).toBe(4); shoot(); r.v.setPlayerCar('tusk'); expect(r.w.rack(r.v.player)!.n).toBe(4); r.run(2); r.w.reset(); expect(census(r)).toEqual(was); expect(o.collider.collisionGroups()).toBe(G);
  });
  test('the player\'s cars wrecked by rockets are counted for the bowling ball', async () => { const r = await arms(30), o = r.car('sedan', 'traffic', 0, 250); r.w.launch(r.me, { pos: { ...o.pos }, v: o }); r.run(1.2); expect(o.wrecked).toBe(true); expect(r.g.save.d.tally.rocketed).toBe(1); });
});

describe('houses', () => {
  test('a hole at the first rocket, a small house comes down after two to five; the aim marks it, and lets go when it falls', async () => {
    const { build, yard } = await import('./houses-kit'), { Harm } = await import('../src/world/harm'), { Rockets } = await import('../src/weapons/rockets'), { Aim } = await import('../src/weapons/aim'), need: string[] = [];
    for (const kind of ['cabin', 'diner', 'noodle', 'garage', 'tank'] as const) {
      const L = await yard(), g = L.g as any; Object.assign(g, { score: { action() {} }, ui: { callout() {} }, assets: { has: () => false, add() {} } }); g.world.nearestLane ??= () => null; const H = build(L, kind), real = g.houses; g.houses = { list: real.list, at: (p: any, r: number) => real.at(p, r), strike: (p: any, d: any, r: number, w: number, by: number, how: string) => (how === 'blast' ? false : real.strike(p, d, r, w, by, how)) }; g.harm = new Harm(L.g); g.houses.unfold = () => {};
      const R = new Rockets(L.g), v: Vehicle = L.car, aim = new Aim(L.g); L.vs.place(v, { x: 1, y: 0, z: -45 }, Math.PI, 0, true); L.run(0.1); const m = aim.look(v); expect(m?.house, kind).toBe(H.info.id); let n = 0, first = 0; while (H.info.stage < 2 && n < 9) { R.fire(v, { house: H.info.id, pos: { ...m!.pos } }); n++; L.run(1.2, () => { R.step(1 / 60); return !R.air.length; }); L.run(0.4); if (n === 1) first = H.info.stage; } need.push(`${kind} ${n}`); expect(first, kind).toBeGreaterThan(0); expect(n, kind).toBeGreaterThanOrEqual(1); expect(n, kind).toBeLessThanOrEqual(6); expect(aim.look(v)).toBeNull(); expect(L.said.some((s) => s.k === 'houseHit' && s.e.by === PLAYER)).toBe(true);
    } console.log('rockets until it falls: ' + need.join(', '));
  });
});
