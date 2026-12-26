/** What burns goes up (src/vehicle/cookoff.ts): after a fuse one can see, not too often, never the player's own car. */
import { describe, expect, test } from 'vitest';
import { v3 } from '../src/core/math';
import { BOTTLE_PAINT, COOK } from '../src/vehicle/cookoff';
import type { Car } from '../src/vehicle/sim';
import { LADDER } from '../src/score/tuning';
import { CHAIN } from '../src/world/chain';
import { PartState } from '../src/core/types';
import { kit, type Kit } from './bangs-kit';

const wreck = (k: Kit, v: any, by = 1, force = 2): void => k.vs.wreck(v, by, 'ram', force);
/** Chance is not what these are about. */
const sure = (k: Kit): void => { (k.g.rng as any).chance = () => true; };

describe('wrecks', () => {
  test('a hard wreck goes up after 0.9 to 1.8 s, in the name of whoever did it, and only once', async () => {
    for (const seed of [1, 2, 3, 4]) { const k = await kit(seed); sure(k); const c = k.car('sedan', 0, -40); wreck(k, c); k.run(0.8); expect(k.booms.length).toBe(0); expect(k.fx.filter((f) => f === 'fire').length).toBeGreaterThan(5); k.run(6); expect(k.booms.length).toBe(1); const b = k.booms[0]; expect(b.t).toBeGreaterThanOrEqual(COOK.fuse[0] - 0.02); expect(b.t).toBeLessThan(COOK.fuse[1] + COOK.think + 0.05); expect([b.radius, b.power, b.kind, b.size, b.instigator]).toEqual([7, COOK.power /* a little less than fells a giant */, 'car', 'M', 1]); }
  });
  test('the car hops and loses its bonnet, a door and two wheels; it hisses before', async () => {
    const k = await kit(); sure(k); const c = k.car('sedan', 0, -40); k.run(0.3); wreck(k, c); let up = 0; k.run(3, () => { if (k.booms.length) up = Math.max(up, c.body.linvel().y); }); const gone = (a: number, b: number): number => { let n = 0; for (let i = a; i <= b; i++) if (c.parts[i] === PartState.Gone) n++; return n; };
    expect(up).toBeGreaterThan(2); expect(up).toBeLessThan(5.5); expect(gone(3, 3)).toBe(1); expect(gone(5, 6)).toBeGreaterThanOrEqual(1); expect(gone(10, 13)).toBeGreaterThanOrEqual(2); expect(k.fx).toContain('snd fuse');
  });
  test('about six of ten wrecks, more of those that will be in the picture; a light one never', async () => {
    let seen = 0, past = 0, soft = 0; const N = 90; const k = await kit(); for (let i = 0; i < N; i++) for (const [z, f] of [[-40, 2], [40, 2], [-40, 0.5]] as const) { k.harm.reset(); const c = k.car('hatch', 0, z); k.vs.wreck(c, 1, 'ram', f); k.run(COOK.think + 0.05); if (k.harm.cook.fuses.length) { if (f < 1) soft++; else if (z < 0) seen++; else past++; } k.vs.despawn(c); }
    expect(soft).toBe(0); expect(seen / N).toBeGreaterThan(past / N + 0.2); expect((seen + past) / 2 / N).toBeGreaterThan(0.5); expect((seen + past) / 2 / N).toBeLessThan(0.7);
  });
  test('far away a wreck only burns: it would cost one of the fourteen and nobody would see it', async () => { const k = await kit(); sure(k); wreck(k, k.car('sedan', 0, -150)); k.run(3); expect(k.booms.length).toBe(0); wreck(k, k.car('sedan', 0, -100)); k.run(3); expect(k.booms.length).toBe(1); });
  test('one that a blast reaches always burns', async () => { const k = await kit(); (k.g.rng as any).chance = () => false; const c = k.car('sedan', 0, -40); wreck(k, c); k.run(0.3); expect(k.harm.cook.fuses.length).toBe(0); k.harm.blast(v3(0, 0.5, -50), 7, 9, 1); expect(k.harm.cook.fuses.length).toBe(1); k.run(3); expect(k.booms.length).toBe(2); });
  test('never the player: not wrecked, not next to a fire, not ever', async () => { const k = await kit(); sure(k); k.vs.wreck(k.me, 0, 'wall', 3); k.harm.blast(v3(2, 0.5, 0), 7, 9, 1); k.run(8); expect(k.booms.length).toBe(1); expect(k.harm.cook.fuses.length).toBe(0); });
  test('a rival that is wrecked burns too, and is spared when it drives again before', async () => { const k = await kit(); sure(k); const r = k.car('tusk', 0, -40, 0, 0, 'rival'); wreck(k, r); k.run(0.4); k.vs.place(r, v3(0, 0, -40), 0, 10, true); k.run(3); expect(k.booms.length).toBe(0); wreck(k, r); k.run(3); expect(k.booms.length).toBe(1); });
  test('a car that is taken away takes its fuse with it', async () => { const k = await kit(); sure(k); const c = k.car('sedan', 0, -40); wreck(k, c); k.run(0.3); k.vs.despawn(c); k.run(4); expect(k.booms.length).toBe(0); expect(k.harm.waiting).toBe(0); });
  test('at most four fuses at a time and fourteen a minute', async () => {
    const k = await kit(); sure(k); let most = 0; for (let i = 0; i < 28; i++) { const c = k.car('hatch', (i % 11) * 14 - 70, -30 - 14 * (i % 5)); wreck(k, c); k.run(2); most = Math.max(most, k.harm.cook.fuses.length); k.vs.despawn(c); } expect(k.booms.length, 'the rest of the fourteen is kept for what the player rams').toBe(COOK.others); expect(most).toBeLessThanOrEqual(COOK.most);
    const q = await kit(); sure(q); for (let i = 0; i < 12; i++) wreck(q, q.car('hatch', i * 15 - 80, -60)); q.run(0.3); expect(q.harm.cook.fuses.length).toBe(COOK.most);
  });
  test('nothing in Crash Mode, before GO or after the flag', async () => { for (const v of [{ mode: 'pileup', phase: 'play' }, { mode: 'race', phase: 'countdown' }, { mode: 'roam', phase: 'outro' }]) { const k = await kit(); sure(k); Object.assign(k.view, v); wreck(k, k.car('sedan', 0, -40)); wreck(k, k.car('tanker', 0, -90)); k.run(4); expect(k.booms.length, v.mode).toBe(0); } });
});

describe('what the player hits goes up where the player looks', () => {
  /** Drives at `speed` into a car that stands 24 m ahead, `x` metres beside the line. Where it is when it goes off, seen from the player, and how far beside when they pass it. */
  const ram = async (speed: number, x: number, id = 'sedan', his = 12, secs = 2.6, prep: (k: Kit, c: Car) => void = () => {}) => {
    const k = await kit(3), c = k.car(id, x, -30, 0, his); prep(k, c); const o = { hit: 0, t: 0, on: 0, side: 0, up: 0, pass: 99, k, c, least: 99 }; k.events.on('wreck', () => { o.hit ||= k.g.time.now; }); k.events.on('explosion', (e) => { if (o.t) return; o.t = k.g.time.now; o.on = k.me.pos.z - e.pos.z; o.side = e.pos.x - k.me.pos.x; o.up = e.pos.y - k.me.pos.y; }); k.vs.place(k.me, v3(0, 0, 0), 0, speed, true);
    k.run(secs, () => { const m = k.me; m.input.throttle = m.speed < speed ? 1 : 0; m.input.steer = Math.max(-1, Math.min(1, m.pos.x * 0.12 - (m.fwd.x) * 2)); if (!c.wrecked) { c.input.throttle = c.speed < his ? 0.5 : 0; } else { const on = m.pos.z - c.pos.z; o.least = Math.min(o.least, on); if (o.t && o.pass === 99 && on < 1) o.pass = Math.abs(c.pos.x - m.pos.x); } }); return o;
  };
  test('a rammed car flies up, forward and out of the lane, and goes off a third of a second later, ahead and beside, never in the way', async () => {
    for (const speed of [32, 40, 50, 62]) for (const x of [-1.1, 0.05, 0.8]) { const o = await ram(speed, x), n = `${speed} m/s, ${x} m beside: ${[o.t - o.hit, o.on, o.side, o.up, o.pass].map((q) => q.toFixed(2))}`; expect(o.t, n).toBeGreaterThan(0); expect(o.t - o.hit, n).toBeGreaterThan(0.2); expect(o.t - o.hit, 'a little longer when the blow has pushed the player the same way: it waits until it is beside them. ' + n).toBeLessThan(0.6); expect(o.on, n).toBeGreaterThan(7.5); expect(o.on, n).toBeLessThan(18); expect(Math.abs(o.side), n).toBeGreaterThan(2.7); expect(o.k.me.wrecked, n).toBe(false); expect(o.pass, n).toBeGreaterThan(2.7); }
  }, 60_000);
  test('dead ahead it goes to the right, to the kerb and not to those who come the other way', async () => { for (const speed of [30, 50]) expect((await ram(speed, 0.02)).side).toBeGreaterThan(2.7); });
  test('a player who stands or has only touched it: the long fuse', async () => { const k = await kit(); sure(k); wreck(k, k.car('sedan', 0, -8)); k.run(COOK.fuse[0] - 0.1); expect(k.booms.length).toBe(0); k.run(2); expect(k.booms.length).toBe(1); });
  test('there is always room for a ram, also when others have used up their share', async () => {
    const k = await kit(); sure(k); for (let i = 0; i < 24; i++) { const c = k.car('hatch', (i % 9) * 14 - 60, -40 - 14 * (i % 4)); wreck(k, c, 5); k.run(2); k.vs.despawn(c); } expect(k.booms.length).toBe(COOK.others); const c = k.car('sedan', 0, -20, 0, 12); void c; k.vs.place(k.me, v3(0, 0, 0), 0, 34, true); k.run(2, () => { k.me.input.throttle = 1; }); expect(k.booms.length).toBe(COOK.others + 1);
  });
  test('a tanker rammed with more than 18 m/s of difference burns at once, shoots away on its own jet and goes up a second later, well ahead; a gentle push does nothing', async () => {
    for (const x of [0.05, -0.9]) { const o = await ram(40, x, 'tanker', 16, 3), n = [o.t - o.hit, o.on, o.side].map((q) => q.toFixed(1)).join(' '); expect(o.c.wrecked).toBe(true); expect(o.t - o.hit, n).toBeGreaterThan(0.9); expect(o.t - o.hit, n).toBeLessThan(1.3); expect(o.k.booms[0].size).toBe('XL'); expect(o.on, n).toBeGreaterThan(13); expect(Math.abs(o.side), n).toBeGreaterThan(3); expect(o.k.me.wrecked, n).toBe(false); }
    const s = await ram(28, 0.05, 'tanker', 16, 3); expect(s.c.wrecked).toBe(false); expect(s.k.booms.length).toBe(0);
  }, 60_000);
  test('the lorry with bottles as well: it pops all the way down the street', async () => { const o = await ram(38, 0.3, 'boxtruck', 14, 5, (_k, c) => { c.paint = BOTTLE_PAINT; }); expect(o.c.wrecked).toBe(true); expect(o.k.booms.length).toBeGreaterThan(5); });
});

describe('special loads', () => {
  test('a tanker always: a jet of fire for a second, then the biggest of all', async () => { const k = await kit(); (k.g.rng as any).chance = () => false; const c = k.car('tanker', 0, -60); wreck(k, c, 1, 0.3); k.run(0.9); expect(k.booms.length).toBe(0); expect(k.fx.filter((f) => f === 'gasjet').length).toBeGreaterThan(10); k.run(0.6); expect(k.booms.map((b) => [b.radius, b.power, b.size, b.kind])).toEqual([[16, 20, 'XL', 'tanker']]); expect(c.rig.dentCount).toBeGreaterThan(6); });
  test('the lorry with gas bottles: five to seven small ones in the beat, then the lorry; bottles take off; any other box truck is only a car', async () => {
    const k = await kit(); (k.g.rng as any).chance = () => false; const c = k.car('boxtruck', 0, -60); c.paint = BOTTLE_PAINT; wreck(k, c); let flying = 0; k.run(6, () => { flying = Math.max(flying, (k.harm.things as any).rockets.length); }); const S = k.booms.filter((b) => b.size === 'S'), M = k.booms.filter((b) => b.size === 'M'); expect(S.length).toBeGreaterThanOrEqual(COOK.bottles.from); expect(S.length).toBeLessThanOrEqual(COOK.bottles.to); expect(M.length).toBe(1); expect(M[0].t).toBeGreaterThan(S.at(-1)!.t); for (let i = 1; i < k.booms.length; i++) expect(k.booms[i].t - k.booms[i - 1].t).toBeGreaterThan(CHAIN.beat - 0.001); expect(flying).toBeGreaterThan(1);
    const q = await kit(); (q.g.rng as any).chance = () => false; wreck(q, q.car('boxtruck', 0, -60)); q.run(3); expect(q.booms.length).toBe(0);
  });
  test('parked cars: hit hard they go up after a moment, pushed they sound the alarm; a row goes pop, pop, pop', async () => {
    const k = await kit(); k.props.add('parked_sedan', v3(0, 0, -20), 0); k.vs.place(k.me, v3(0, 0, 0), 0, 30, true); let hit = 0, on = 0; k.events.on('smash', () => { hit ||= k.g.time.now; }); k.events.on('explosion', (e) => { on = k.me.pos.z - e.pos.z; }); k.run(3); expect(k.booms.map((b) => b.radius)).toEqual([7]); expect(k.booms[0].t - hit).toBeGreaterThan(0.2); expect(k.booms[0].t - hit, 'while it is still in the picture').toBeLessThan(0.5); expect(on, 'ahead').toBeGreaterThan(6);
    const q = await kit(); q.props.add('parked_sedan', v3(0, 0, -9), 0); q.vs.place(q.me, v3(0, 0, 0), 0, 8, true); q.run(4); expect(q.booms.length).toBe(0); expect(q.props.smashed).toBe(1); expect(q.fx).toContain('snd alarm_a');
    const r = await kit(); for (let i = 0; i < 4; i++) r.props.add('parked_sedan', v3(5, 0, -30 - i * 6), 0); r.harm.blast(v3(5, 0.6, -27), 7, 9, 1); r.run(6); expect(r.booms.length).toBeGreaterThanOrEqual(4); expect(r.said[0]).toBe(3);
  });
});

describe('the score', () => {
  test('from the third bang on the line under the pot is called CHAIN x3, every one pays more than the one before, it is one trick and not ten, and the sum is called out once, when it is quiet', async () => {
    const { fake } = await import('./score-fake'); const f = fake() as any, said: string[] = [], calls: string[] = []; f.g.ui = { ...(f.g.ui ?? {}), callout: (t: string) => calls.push(t), tag() {} }; f.g.events.on('chainAction', (e: any) => said.push(e.label));
    let fresh = 0; f.g.events.on('chainAction', (e: any) => { if (e.fresh) fresh++; }); for (let n = 1; n <= 6; n++) { f.g.events.emit('explosion', { pos: v3(0, 0, -30), radius: 9, power: 10, instigator: 1, chain: n }); if (n > 2) f.g.events.emit('chainBang', { n, pos: v3(0, 0, -30), by: 1 }); f.secs(CHAIN.beat); }
    expect(said[0]).toBe('KABOOM'); expect(said.at(-1)).toBe('CHAIN x6'); expect(calls.filter((c) => /^CHAIN/.test(c)), 'nothing stands before the fire').toEqual([]); f.secs(LADDER.over); expect(calls.filter((c) => /^CHAIN/.test(c))).toEqual(['CHAIN x6']); expect(fresh).toBeLessThanOrEqual(2); f.secs(2); expect(calls.length).toBe(1);
  });
});
