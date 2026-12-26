import { beforeEach, describe, expect, test } from 'vitest';
import { PLAYER, type Vehicle } from '../src/core/types';
import { IDS, POWER, type PowerId } from '../src/powerups/defs';
import { roll } from '../src/powerups/pickups';
import { Rng } from '../src/core/rng';
import { apart, census, DT, flat, rig, type Rig } from './powerups-rig';

let r: Rig; beforeEach(async () => { r = await rig(); });
const go = (id: PowerId, v: Vehicle = r.me) => { r.p.give(v, id); return r.p.use(v); };
const launch = (v: Vehicle, up: number) => { const q = v.vel; v.body.setLinvel({ x: q.x, y: up, z: q.z }, true); };

describe('holding and using', () => {
  test('all eleven exist, with a counter, a name and a clock', () => { expect(IDS.length).toBe(11); for (const i of IDS) { const p = POWER[i]; expect(p.counter.length).toBeGreaterThan(5); expect(p.seconds).toBeGreaterThan(0); expect(p.icon).toBe(i); } });
  test('one item per car, events, active() and held()', () => {
    r.p.give(r.me, 'snowplow'); expect(r.p.held(r.me)?.id).toBe('snowplow'); r.p.give(r.me); expect(r.p.held(r.me)?.id).toBe('snowplow'); expect(r.p.active(r.me)).toBeNull();
    expect(r.p.use(r.me)).toBe(true); expect(r.p.held(r.me)).toBeNull(); const a = r.p.active(r.me)!; expect(a.info.id).toBe('snowplow'); expect(a.left).toBeGreaterThan(8); expect(r.p.use(r.me)).toBe(false);
    r.secs(POWER.snowplow.seconds + 0.2); expect(r.p.active(r.me)).toBeNull(); expect(r.of('powerupGet').length).toBe(1); expect(r.of('powerupUse').length).toBe(1); expect(r.of('powerupEnd').length).toBe(1);
  });
  test('the button works through the input path', () => { r.p.give(r.me, 'pinball'); r.secs(0.2); r.g.input.press('powerup'); r.step(); expect(r.p.active(r.me), 'a row of quick taps does not waste what has just come').toBeNull(); expect(r.p.held(r.me)?.id).toBe('pinball'); r.secs(0.2); r.g.input.press('powerup'); r.step(); expect(r.p.active(r.me)?.info.id).toBe('pinball'); });
  test('unknown ids are ignored, a wreck cannot use anything', () => { r.p.give(r.me, 'nonsense'); expect(r.p.held(r.me)).toBeNull(); r.p.give(r.me, 'slammer'); r.v.wreck(r.me, 0, 'wall', 1); expect(r.p.use(r.me)).toBe(false); });
  test('rarity: common things are common', () => { const rng = new Rng(3), n = [0, 0, 0]; for (let i = 0; i < 3000; i++) n[POWER[roll(rng)].rarity]++; expect(n[0]).toBeGreaterThan(n[1]); expect(n[1]).toBeGreaterThan(n[2]); expect(n[2]).toBeGreaterThan(150); });
});

describe('SLAMMER', () => {
  test('flings everything around, wrecks near pods, credits the player', () => {
    const near = r.car('sedan', 'traffic', 6, -2), far = r.car('van', 'traffic', -4, 17), rival = r.car('rivet', 'rival', -7, 0); go('slammer'); r.secs(0.95);
    expect(near.wrecked).toBe(true); expect(near.instigator).toBe(PLAYER); expect(flat(far)).toBeGreaterThan(3); expect(far.loose).toBe(true); expect(rival.pos.x).toBeLessThan(-7.6); expect(rival.sinceHit).toBeGreaterThan(0); expect(r.labels().some((l) => l.startsWith('EVERYBODY BOUNCE'))).toBe(true); expect(r.calls).toContain('panic'); expect(r.sounds).toContain('shockwave');
  });
  test('counter: in the air it goes under you', () => { const a = r.car('rivet', 'rival', 8, 0), b = r.car('rivet', 'rival', -8, 0); go('slammer'); r.secs(0.2); launch(a, 10); a.pos.y = 0.1; const x = a.pos.x; r.secs(0.45); expect(Math.abs(a.pos.x - x)).toBeLessThan(0.3); expect(Math.abs(b.pos.x + 8)).toBeGreaterThan(0.6); });
  test('a slam from high up reaches further', () => { const p = r.car('sedan', 'traffic', 0, -28); r.me.body.setTranslation({ x: 0, y: 9, z: 0 }, true); r.step(2); go('slammer'); r.secs(1.6); expect(p.loose).toBe(true); });
});

describe('LOVE TRAP', () => {
  test('pods end up in orbit around you and are spat out forwards', () => {
    const pods = [r.car('sedan', 'traffic', 9, -10), r.car('hatch', 'traffic', -10, -6), r.car('van', 'traffic', 5, 14)]; go('lovetrap'); r.secs(3.2); for (const p of pods) { expect(apart(p, r.me)).toBeLessThan(13); expect(p.pos.y).toBeGreaterThan(2); }
    r.secs(2.6); for (const p of pods) { expect(p.pos.z).toBeLessThan(-8); expect(p.instigator).toBe(PLAYER); } expect(r.labels().some((l) => l.startsWith('LOVE BOMB'))).toBe(true); expect(r.p.effects.length).toBe(0);
  });
  test('works at speed', () => { r.v.place(r.me, { x: 0, y: 0, z: 300 }, 0, 45, true); r.cruise(r.me, 45); const pods = [r.car('sedan', 'traffic', 3, 270, 0, 12), r.car('hatch', 'traffic', -4, 262, 0, 12)]; go('lovetrap'); r.secs(3); for (const p of pods) expect(apart(p, r.me)).toBeLessThan(14); });
  test('pressing again spits early', () => { r.car('sedan', 'traffic', 6, -6); go('lovetrap'); r.secs(1.5); expect(r.p.use(r.me)).toBe(true); r.secs(0.5); expect(r.p.effects.length).toBe(0); });
  test('counter: a racer on boost feels nothing, one without gets caught', () => {
    const caught = r.car('rivet', 'rival', 11, 0), free = r.car('rivet', 'rival', -11, 0); r.auto.set(free, (v) => { v.boost = 1; v.input.boost = true; v.input.throttle = 1; }); go('lovetrap'); r.secs(2.4); expect(apart(caught, r.me)).toBeLessThan(11); expect(caught.pos.y).toBeGreaterThan(1); expect(apart(free, r.me)).toBeGreaterThan(30); expect(free.pos.y).toBeLessThan(1);
  });
  test('the player is told what to do', () => { const riv = r.car('rivet', 'rival', 10, 0); go('lovetrap', riv); r.secs(0.5); expect(r.hints.at(-1)).toBe('TURBO AWAY!'); expect(r.p.threat(r.me)?.id).toBe('lovetrap'); r.secs(6); expect(r.hints.at(-1)).toBeNull(); });
});

describe('SNOWPLOW', () => {
  test('nose first, nothing stops you', () => {
    r.v.place(r.me, { x: 0, y: 0, z: 100 }, 0, 40, true); r.cruise(r.me, 42); const c = r.auto.get(r.me)!; r.auto.set(r.me, (v) => { c(v); v.input.steer = Math.max(-1, Math.min(1, -v.pos.x * 0.15 - v.fwd.x * 3)); }); const pods = [0, 1, 2, 3].map((i) => r.car(i === 2 ? 'boxtruck' : 'sedan', 'traffic', 0.4, 60 - i * 26)); go('snowplow'); r.secs(3.4); for (const p of pods) expect(p.wrecked).toBe(true); expect(r.me.wrecked).toBe(false); expect(r.me.speed).toBeGreaterThan(33); expect(r.me.health).toBeGreaterThan(0.8); expect(r.p.active(r.me)?.info.id).toBe('snowplow');
  });
  test('the blade is wider than the car', () => { r.v.place(r.me, { x: 0, y: 0, z: 40 }, 0, 34, true); r.cruise(r.me, 34); const a = r.car('sedan', 'traffic', 2.5, 0), b = r.car('sedan', 'traffic', -4.4, 0); go('snowplow'); r.secs(1.6); expect(a.wrecked).toBe(true); expect(a.pos.x).toBeGreaterThan(4); expect(b.wrecked).toBe(false); });
  test('counter: a hit in the side knocks the blade off', () => {
    const a = r.car('tusk', 'rival', 26, 0, Math.PI / 2, 26); r.cruise(a, 26); go('snowplow'); r.secs(1.6); expect(r.of('impact').length).toBeGreaterThan(0); expect(r.p.active(r.me)).toBeNull(); expect(r.calls).toContain('say PLOW LOST'); expect(r.me.mods.ram).toBe(1);
  });
  test('counter: so does a hit in the rear', () => { const a = r.car('tusk', 'rival', 0, 30, 0, 30); r.cruise(a, 30); go('snowplow'); r.secs(1.6); expect(r.p.active(r.me)).toBeNull(); });
});

describe('BIG DEAL', () => {
  test('grows, gets heavy, flattens traffic and shrinks back', () => {
    r.v.place(r.me, { x: 0, y: 0, z: 100 }, 0, 25, true); r.cruise(r.me, 30); const pod = r.car('sedan', 'traffic', 1, 30); go('bigdeal'); r.secs(1.2); expect(r.me.mods.scale).toBeGreaterThan(2.4); expect(r.me.body.mass()).toBeGreaterThan(1400 * 4); r.secs(2.2); expect(pod.wrecked).toBe(true); expect(r.me.wrecked).toBe(false); expect(r.labels().some((l) => l.startsWith('STOMPED'))).toBe(true);
    r.secs(6); expect(r.me.mods.scale).toBe(1); expect(r.me.mods.mass).toBe(1); expect(r.me.body.mass()).toBeCloseTo(1400, 0); expect(r.me.pos.y).toBeLessThan(0.4); expect(r.me.up.y).toBeGreaterThan(0.95);
  });
  test('counter: it turns much less than a normal car', () => {
    const turn = (big: boolean) => { r.v.place(r.me, { x: 0, y: 0, z: 0 }, 0, 32, true); r.auto.set(r.me, (v) => { v.input.throttle = 1; v.input.steer = 1; }); if (big) { go('bigdeal'); } let a = 0; r.secs(1); const f0 = Math.atan2(r.me.fwd.x, -r.me.fwd.z); r.secs(1.2); a = Math.atan2(r.me.fwd.x, -r.me.fwd.z) - f0; if (a < 0) a += Math.PI * 2; r.p.reset!(); r.secs(0.2); return a; };
    const small = turn(false), big = turn(true); expect(big).toBeLessThan(small * 0.75); expect(big).toBeGreaterThan(0.1);
  });
  test('does not grow through a bridge', () => { r.phys.tag(r.phys.world.createCollider(r.phys.R.ColliderDesc.cuboid(20, 0.5, 20).setTranslation(0, 3.6, 0).setCollisionGroups(r.phys.groups(1, 0xffff))), { kind: 'world', surface: 'concrete' }); go('bigdeal'); r.secs(1.5); expect(r.me.mods.scale).toBeLessThan(2.2); });
});

describe('BALL & PAIN', () => {
  const ball = () => r.p.effects.find((e) => e.id === 'ballpain') as any;
  test('a real body on a rope: follows, never further than the rope', () => { r.v.place(r.me, { x: 0, y: 0, z: 200 }, 0, 40, true); r.cruise(r.me, 44); go('ballpain'); let max = 0; r.secs(4, () => { const p = ball().body.translation(); max = Math.max(max, Math.hypot(p.x - r.me.pos.x, p.z - r.me.pos.z)); return false; }); expect(max).toBeGreaterThan(5.2) /* beside the tail now, not behind it (tests/ball-view.test.ts) */; expect(max).toBeLessThan(7.6); expect(r.me.speed).toBeGreaterThan(35); expect(census(r).joints).toBe(1); });
  test('swings wide in a drift and hits a car in the next lane', () => {
    r.v.place(r.me, { x: 0, y: 0, z: 200 }, 0, 38, true); r.cruise(r.me, 38); go('ballpain'); r.secs(1.2); let side = 0; r.auto.set(r.me, (v) => { v.input.throttle = 1; v.input.steer = 1; v.input.drift = true; }); r.secs(1.3, () => { const p = ball().body.translation(), m = r.me; side = Math.max(side, Math.abs((p.x - m.pos.x) * m.right.x + (p.z - m.pos.z) * m.right.z)); return false; }); expect(side).toBeGreaterThan(3.5);
  });
  test('wrecks what it hits, for the owner', () => { r.v.place(r.me, { x: 0, y: 0, z: 100 }, 0, 34, true); r.cruise(r.me, 34); go('ballpain'); r.secs(1); const p = ball().body.translation(), pod = r.car('sedan', 'traffic', p.x, p.z - 7.5); r.secs(0.6); expect(pod.wrecked || flat(pod) > 8).toBe(true); });
  test('the ball is never against its owner: hard braking costs nothing, and it does not turn the car', () => { r.v.place(r.me, { x: 0, y: 0, z: 300 }, 0, 50, true); r.cruise(r.me, 50); go('ballpain'); r.secs(1.5); r.auto.set(r.me, (v) => { v.input.throttle = 0; v.input.brake = 1; }); r.secs(2); expect(r.calls).not.toContain('say OWN GOAL'); expect(r.me.health).toBe(1); expect(Math.abs(Math.atan2(r.me.fwd.x, -r.me.fwd.z))).toBeLessThan(0.1); });
  test('it costs its owner less than a tenth of the speed', () => { const run = (ball: boolean) => { r.v.place(r.me, { x: 0, y: 0, z: 300 }, 0, 20, true); r.auto.set(r.me, (v) => { v.input.throttle = 1; v.input.steer = 0; }); if (ball) go('ballpain'); r.secs(5); const s = r.me.speed; r.p.reset!(); return s; }; const free = run(false), with_ = run(true); expect(with_).toBeGreaterThan(free * 0.9); });
  test('counter: something solid between car and ball snaps the chain at speed', () => {
    r.v.place(r.me, { x: 0, y: 0, z: 200 }, 0, 34, true); r.cruise(r.me, 34); go('ballpain'); r.secs(1); const b = ball().body, m = r.me.pos; r.pole(m.x + 2.6, m.z - 6); r.secs(0.05); expect(ball().attached).toBe(true); b.setTranslation({ x: m.x + 5, y: 1, z: m.z + 5 }, true); b.setLinvel(r.me.vel, true); r.secs(0.4); expect(r.calls).toContain('say CHAIN SNAPPED'); expect(r.calls.some((c) => c.startsWith('smash'))).toBe(true); expect(census(r).joints).toBe(0); r.secs(4); expect(r.p.effects.length).toBe(0);
  });
  test('pressing again lets go of it', () => { r.cruise(r.me, 30); go('ballpain'); r.secs(1.5); expect(r.p.use(r.me)).toBe(true); expect(census(r).joints).toBe(0); r.secs(3.5); expect(r.p.effects.length).toBe(0); });
  test('comes along when its owner is put somewhere else', () => { go('ballpain'); r.secs(1); r.v.place(r.me, { x: 100, y: 0, z: 100 }, 1, 20, true); r.secs(0.5); const p = ball().body.translation(); expect(Math.hypot(p.x - r.me.pos.x, p.z - r.me.pos.z)).toBeLessThan(13); });
});

describe('HOT POTATO', () => {
  test('sticks to the rival ahead, ticks faster, and goes off', () => {
    const riv = r.car('rivet', 'rival', 0, -25); expect(go('hotpotato')).toBe(true); r.secs(3); const early = r.sounds.filter((s) => s === 'parcel_tick').length; r.secs(5); const late = r.sounds.filter((s) => s === 'parcel_tick').length - early; expect(late).toBeGreaterThan(early * 1.5); r.secs(2.2); expect(r.sounds).toContain('parcel_boom'); expect(riv.wrecked).toBe(true); expect(riv.pos.y).toBeGreaterThan(0.5); expect(r.of('explosion').at(-1)!.instigator).toBe(PLAYER); expect(r.p.effects.length).toBe(0); expect(r.me.wrecked).toBe(false);
  });
  test('counter: touching somebody passes it on', () => { const a = r.car('rivet', 'rival', 0, -25, -Math.PI / 2), b = r.car('rivet', 'rival', 12, -25); go('hotpotato'); r.secs(1); const e = r.p.effects[0] as any; expect(e.holder === a).toBe(true); r.auto.set(a, (v) => { v.input.throttle = v.pos.x < 7 ? 0.6 : 0; v.input.brake = v.pos.x < 7 ? 0 : 1; }); r.secs(2.5, () => e.holder === b); expect(e.holder === b).toBe(true); r.auto.delete(a); a.input.brake = 1; a.input.throttle = 0; r.v.place(a, { x: -30, y: 0, z: -25 }, 0, 0, true); r.secs(9.5); expect(b.wrecked).toBe(true); expect(a.wrecked).toBe(false); });
  test('the player can pass it on too, and gets paid', () => { const a = r.car('rivet', 'rival', 0, 20); go('hotpotato', a); r.secs(1); expect(r.hints.at(-1)).toMatch(/TOUCH/); const pod = r.car('sedan', 'traffic', 0, -14); r.auto.set(r.me, (v) => { v.input.throttle = 1; }); r.secs(1.6); expect((r.p.effects[0] as any).holder === r.me).toBe(false); expect(r.labels()).toContain('RETURN TO SENDER'); });
  test('nobody around: it stays in your pocket', () => { expect(go('hotpotato')).toBe(false); expect(r.p.held(r.me)?.id).toBe('hotpotato'); });
  test('its holder disappears: no crash, no leftovers', () => { const a = r.car('sedan', 'traffic', 0, -25); go('hotpotato'); r.secs(1); r.v.despawn(a); r.secs(0.3); expect(r.p.effects.length).toBe(0); expect(census(r).out).toBe(0); });
});

describe('MOON BOOTS', () => {
  test('traffic floats, and falls when the bubble is gone', () => { const pods = [r.car('sedan', 'traffic', 8, -8), r.car('hatch', 'traffic', -9, 4), r.car('boxtruck', 'traffic', 0, -15)]; go('moonboots'); r.secs(2.5); for (const p of pods) { expect(p.pos.y).toBeGreaterThan(1.6); expect(p.pos.y).toBeLessThan(12); } r.secs(8.5); for (const p of pods) { expect(p.pos.y).toBeLessThan(2); expect(p.mods.gravity).toBe(1); } });
  test('counter: fast and low is safe, slow is not', () => {
    const slow = r.car('rivet', 'rival', 10, 0), fast = r.car('vesper', 'rival', -9, 14, 0, 58); r.cruise(fast, 60); go('moonboots'); let hf = 0, hs = 0; r.secs(0.75, () => { hf = Math.max(hf, fast.pos.y); return false; }); r.secs(2, () => { hs = Math.max(hs, slow.pos.y); return false; }); expect(hf).toBeLessThan(0.45); expect(hs).toBeGreaterThan(1);
  });
  test('leaving the bubble gives gravity back', () => { const a = r.car('rivet', 'rival', 10, 0); go('moonboots'); r.secs(1.5); expect(a.mods.gravity).toBeLessThan(0.5); a.body.setTranslation({ x: 60, y: 1, z: 0 }, true); r.step(3); expect(a.mods.gravity).toBe(1); });
});

describe('PINBALL', () => {
  test('what you touch leaves at silly speed and the ladder pays more', () => { r.v.place(r.me, { x: 0, y: 0, z: 60 }, 0, 24, true); r.cruise(r.me, 26); const a = r.car('sedan', 'traffic', 0.3, 40), b = r.car('hatch', 'traffic', -0.4, 10); go('pinball'); let top = 0; r.secs(3, () => { top = Math.max(top, flat(a), flat(b)); return false; }); expect(top).toBeGreaterThan(33); expect(r.labels()).toContain('BUMPER x2'); expect(r.me.wrecked).toBe(false); });
  test('counter: slammed against a wall: TILT', () => { r.wall(-4.2, 0, 1, 30); r.v.place(r.me, { x: -1.6, y: 0, z: 0 }, 0, 0, true); const a = r.car('tusk', 'rival', 20, 0, Math.PI / 2, 24); r.cruise(a, 24); go('pinball'); r.secs(1.4); expect(r.calls).toContain('say TILT'); expect(r.p.active(r.me)).toBeNull(); expect(r.me.mods.bounce).toBe(1); });
  test('without the wall the hit just bounces', () => { const a = r.car('tusk', 'rival', 20, 0, Math.PI / 2, 24); r.cruise(a, 24); go('pinball'); r.secs(1.4); expect(r.p.active(r.me)?.info.id).toBe('pinball'); expect(a.pos.x).toBeGreaterThan(2); });
});

describe('SPIN CYCLE', () => {
  test('hunts the leader down a straight, lifts and spins them', () => { const a = r.car('rivet', 'rival', 0, -60, 0, 40); r.cruise(a, 42); go('spincycle'); let high = 0, spun = 0; r.secs(11, () => { high = Math.max(high, a.pos.y); spun = Math.max(spun, Math.abs(a.ang.y)); return a.wrecked; }); expect(high).toBeGreaterThan(1.5); expect(spun).toBeGreaterThan(4); expect(r.labels()).toContain('TUMBLE DRIED'); r.secs(4); expect(r.p.effects.length).toBe(0); });
  test('counter: turning sharply makes it miss', () => { const a = r.car('pico', 'rival', 0, -45, 0, 34); let t = 0; r.auto.set(a, (v) => { t += DT; const e = r.p.effects[0] as any, d = e ? Math.hypot(e.pos.x - v.pos.x, e.pos.z - v.pos.z) : 99; v.input.throttle = v.speed < 36 ? 1 : 0; v.input.steer = d < 34 ? 1 : 0; v.input.drift = false; }); go('spincycle'); let high = 0; r.secs(6.5, () => { high = Math.max(high, a.pos.y); return false; }); expect(high).toBeLessThan(1); });
  test('without rivals it does the traffic, and never its owner', () => { const pods = [0, 1, 2].map((i) => r.car('sedan', 'traffic', (i - 1) * 3, -35 - i * 22)); go('spincycle'); r.secs(6); expect(pods.filter((p) => p.wrecked).length).toBeGreaterThanOrEqual(2); expect(r.me.pos.y).toBeLessThan(0.5); expect(flat(r.me)).toBeLessThan(2); });
  test('shoves trucks but cannot lift them', () => { const t = r.car('mixer', 'traffic', 0, -30); go('spincycle'); let h = 0; r.secs(4, () => { h = Math.max(h, t.pos.y); return false; }); expect(h).toBeLessThan(1.2); });
});

describe('RUSH HOUR', () => {
  test('pods turn on the victim, put their sign up and give everything back', () => {
    const a = r.car('rivet', 'rival', 3, -60), pods = [r.car('sedan', 'traffic', 4, -10), r.car('hatch', 'traffic', -4, -110, Math.PI), r.car('taxi', 'traffic', 3, -100, Math.PI)]; for (const p of pods) p.loose = false; const d0 = pods.map((p) => apart(p, a)); expect(go('rushhour')).toBe(true); r.secs(0.3); const hired = (): Vehicle[] => (r.p.effects.find((e) => e.id === 'rushhour') as unknown as { pods: { v: Vehicle }[] } | undefined)?.pods.map((p) => p.v) ?? []; expect(pods.every((p) => hired().includes(p))).toBe(true); expect(pods.every((p) => p.glow === 0)).toBe(true); /* since v0.2 no red light under them: a lit sign on the roof */ expect(r.of('honk').length).toBeGreaterThan(0);
    r.secs(1.7); pods.forEach((p, i) => expect(apart(p, a)).toBeLessThan(d0[i] - 8)); r.secs(3); expect(r.of('impact').some((e) => e.a === a || e.b === a)).toBe(true); r.secs(6); expect(hired().length).toBe(0); expect(r.p.effects.length).toBe(0);
  });
  test('counter: off the road they give up', () => { const a = r.car('rivet', 'rival', 60, -60), pod = r.car('sedan', 'traffic', 3, -20); go('rushhour'); r.secs(3); expect(flat(pod)).toBeLessThan(4); expect(a.sinceHit).toBeGreaterThan(2); });
  test('needs traffic', () => { r.car('rivet', 'rival', 3, -60); expect(go('rushhour')).toBe(false); });
});

describe('with the real traffic module', () => {
  test('RUSH HOUR takes pods off their lanes and gives them back', async () => {
    r = await rig({ traffic: true }); const T = r.g.traffic as any, lane = r.g.world.lanes.find((l) => l.road === 'main' && l.pts[0].z > l.pts[l.pts.length - 1].z)!, back = r.g.world.lanes.find((l) => l.road === 'main' && l.pts[0].z < l.pts[l.pts.length - 1].z)!; r.v.place(r.me, { x: 30, y: 0, z: 60 }, 0, 0, true);
    const pods = [T.place('sedan', back.id, 330), T.place('hatch', back.id, 300), T.place('taxi', back.id, 270)].map((p: any) => p.v as Vehicle); r.secs(1); const x0 = pods.map((v) => v.pos.x), a = r.car('rivet', 'rival', 4, -5); expect(go('rushhour')).toBe(true); let hit = 0, moved = 0; r.secs(5, () => { pods.forEach((v, i) => { moved = Math.max(moved, Math.abs(v.pos.x - x0[i])); }); hit = r.of('impact').filter((e) => e.a === a || e.b === a).length; return false; });
    expect(moved).toBeGreaterThan(2.5); expect(hit).toBeGreaterThan(0); r.p.reset!(); r.secs(7); const live = pods.filter((v) => !v.loose && !v.wrecked); for (const v of live) { expect(r.g.world.nearestLane(v.pos, 20)!.dist).toBeLessThan(4.5); expect(v.glow).toBe(0); } expect(lane).toBeTruthy();
  });
  test('everything else works on live pods', async () => {
    for (const id of ['slammer', 'lovetrap', 'moonboots', 'spincycle'] as PowerId[]) { r = await rig({ traffic: true }); const T = r.g.traffic as any, l = r.g.world.lanes.find((q) => q.road === 'main' && q.pts[0].z > q.pts[q.pts.length - 1].z)!; r.v.place(r.me, { x: l.pts[0].x + 2, y: 0, z: 0 }, 0, 12, true); r.cruise(r.me, 14); const pods = [390, 408, 425].map((s) => T.place('sedan', l.id, s).v as Vehicle); go(id); r.secs(3.2); expect(pods.filter((v) => v.loose || v.wrecked).length, id).toBeGreaterThan(0); }
  });
});

describe('carried cars', () => {
  test('pass through each other while they are carried, and are solid again afterwards', () => { const all = r.phys.groups(2, 0xffff), a = r.car('sedan', 'traffic', 6, -5), b = r.car('rivet', 'rival', -7, -3); expect(a.collider.collisionGroups()).toBe(all >>> 0); go('lovetrap'); r.secs(2.2); expect(a.collider.collisionGroups()).not.toBe(all >>> 0); r.secs(4); for (const v of [a, b, r.me]) expect(v.collider.collisionGroups()).toBe(all >>> 0);
    const c = r.car('sedan', 'traffic', 5, -5); go('lovetrap'); r.secs(1.5); r.v.despawn(c); r.step(2); expect(c.collider.collisionGroups()).toBe(all >>> 0); r.p.reset!(); const d = r.car('sedan', 'traffic', r.me.pos.x + 1, r.me.pos.z - 24); go('spincycle'); r.secs(1); r.p.reset!(); expect(d.collider.collisionGroups()).toBe(all >>> 0); });
});

describe('cleaning up', () => {
  const crowd = () => { for (let i = 0; i < 6; i++) r.car(i % 2 ? 'sedan' : 'hatch', 'traffic', (i % 3) * 5 - 5, -12 - i * 9); return r.car('rivet', 'rival', 2, -22); };
  for (const id of IDS) {
    test(`${id}: reset in the middle leaves nothing`, () => { crowd(); const c0 = census(r); go(id); r.secs(0.8); r.p.reset!(); const c1 = census(r); expect(c1.bodies).toBe(c0.bodies); expect(c1.joints).toBe(0); expect(c1.out).toBe(0); expect(c1.lights).toBe(0); for (const v of r.v.list) expect(v.mods).toEqual({ mass: 1, scale: 1, ram: 1, bounce: 1, gravity: 1 }); expect(r.p.held(r.me)).toBeNull(); });
    test(`${id}: owner wrecked or removed in the middle`, () => { const a = crowd(), b = r.car('rivet', 'rival', -4, -30); go(id, a); r.secs(0.6); r.v.wreck(a, 1, 'ram', 2); r.secs(0.2); if (id !== 'slammer') { go(id, b); r.secs(0.5); } r.v.despawn(b); r.secs(16); expect(r.p.effects.length).toBe(0); const c = census(r); expect(c.joints).toBe(0); expect(c.out).toBe(0); expect(c.lights).toBe(0); }, 20000);
  }
  test('200 uses: no leaks, no NaN', () => {
    crowd(); r.cruise(r.me, 30); const c0 = census(r); let made = 0; const art = (r.p as any).art;
    for (let i = 0; i < 200; i++) { const id = IDS[i % 10]; if (r.v.list.filter((v) => v.kind === 'traffic' && !v.wrecked).length < 4) { for (const v of [...r.v.list]) if (v.kind === 'traffic') r.v.despawn(v); for (let k = 0; k < 6; k++) r.car('sedan', 'traffic', r.me.pos.x + k * 5 - 12, r.me.pos.z - 14 - k * 6); } if (r.me.wrecked || Math.abs(r.me.pos.z) > 500) { r.v.place(r.me, { x: 0, y: 0, z: 200 }, 0, 25, true); } for (const v of r.v.list) if (v.kind === 'rival' && v.wrecked) r.v.place(v, { x: r.me.pos.x + 5, y: 0, z: r.me.pos.z - 20 }, 0, 25, true); go(id); r.step(14); if (i === 40) made = art.stats.made; }
    for (const v of r.v.list) { expect(Number.isFinite(v.pos.x + v.pos.y + v.pos.z)).toBe(true); } r.p.reset!(); const c1 = census(r); expect(c1.joints).toBe(0); expect(c1.out).toBe(0); expect(c1.lights).toBe(0); expect(c1.bodies - c0.bodies).toBeLessThan(12); expect(art.stats.made).toBeLessThan(made + 30);
  }, 60000);
});

describe('pick-ups', () => {
  test('capsules lie on the lanes, fill an empty pocket once, and come back', () => {
    const P = r.p.pickups; P.enabled = true; r.step(); expect(P.pads.length).toBeGreaterThan(10); for (const p of P.pads) expect(r.g.world.nearestLane(p.pos, 5)!.dist).toBeLessThan(0.6);
    P.place([{ x: 0, y: 0, z: -20 }, { x: 0, y: 0, z: -45 }]); const id = P.pads[0].id; r.cruise(r.me, 20); r.secs(3.4); expect(r.p.held(r.me)?.id).toBe(id); expect(P.pads[0].up).toBe(false); expect(P.pads[1].up).toBe(true); r.auto.clear(); r.me.input.throttle = 0; r.secs(12.2); expect(P.pads[0].up).toBe(true);
  });
  test('arena: two rings around the starting field; Pile-Up: none', () => {
    const P = r.p.pickups; P.enabled = true; for (let i = 0; i < 5; i++) r.car('rivet', 'rival', Math.cos(i * 1.05 + 1.05) * 40, Math.sin(i * 1.05 + 1.05) * 40); r.v.place(r.me, { x: 40, y: 0, z: 0 }, 0, 0, true); r.g.modes.view.mode = 'arena'; r.p.reset!(); r.step(2); expect(P.pads.length).toBe(13); for (const p of P.pads) expect(Math.hypot(p.pos.x, p.pos.z)).toBeLessThan(45);
    r.g.modes.view.mode = 'race'; r.p.reset!(); r.step(2); expect(P.pads.length).toBeGreaterThan(13); r.g.modes.view.mode = 'pileup'; P.place([{ x: 40, y: 0, z: 0 }]); r.step(3); expect(r.p.held(r.me)).toBeNull();
  });
  test('fast cars do not jump over them', () => { const P = r.p.pickups; P.enabled = true; P.place([{ x: 1, y: 0, z: -40 }]); r.v.place(r.me, { x: 0, y: 0, z: 0 }, 0, 80, true); r.secs(1); expect(r.p.held(r.me)).not.toBeNull(); });
  test('big smashes and streaks sometimes send a gift', () => { let n = 0; for (let i = 0; i < 60; i++) { r.g.events.emit('smash', { type: 'x', value: 200, force: 1, pos: { x: 0, y: 0, z: 0 }, vel: { x: 0, y: 0, z: 0 }, material: 'wood', big: true, instigator: 1 }); if (r.p.held(r.me)) { n++; r.p.reset!(); } } expect(n).toBeGreaterThan(2); expect(n).toBeLessThan(20); });
});

describe('rivals', () => {
  test('give the player a break between two aimed attacks', () => { r.p.autoRivals = true; const a = r.car('rivet', 'rival', 6, 20), b = r.car('rivet', 'rival', -6, 20); r.p.give(a, 'hotpotato'); r.p.give(b, 'hotpotato'); r.secs(4); expect(r.of('powerupUse').length).toBe(1); r.secs(22); expect(r.of('powerupUse').length).toBe(2); });
  test('know most counters: some boost out of the magnet, some chase you with the parcel', async () => {
    let out = 0, stuck = 0; for (let i = 0; i < 6; i++) { r = await rig(); r.g.rng.seed(i * 77 + 3); r.p.autoRivals = true; const a = r.car('rivet', 'rival', 11, 0, 0, 0); r.auto.set(a, (v) => { v.boost = 1; v.input.boost = false; v.input.throttle = 0.3; }); go('lovetrap'); r.secs(2.6); if (apart(a, r.me) > 16) out++; else stuck++; } expect(out).toBeGreaterThan(1); expect(stuck).toBeGreaterThan(0);
    let passed = 0; for (let i = 0; i < 4; i++) { r = await rig(); r.g.rng.seed(i * 31 + 5); r.p.autoRivals = true; const a = r.car('rivet', 'rival', 0, -20, 0, 0), b = r.car('rivet', 'rival', 9, -48); r.auto.set(a, (v) => { v.input.steer = 0; v.input.throttle = 0; v.input.boost = false; }); go('hotpotato'); r.secs(5.5, () => (r.p.effects[0] as any)?.holder === b); if ((r.p.effects[0] as any)?.holder === b) passed++; } expect(passed).toBeGreaterThan(0);
  }, 40000);
  test('use things by themselves, at a sensible moment', () => { r.p.autoRivals = true; const a = r.car('rivet', 'rival', 0, -60); r.p.give(a, 'slammer'); r.secs(3); expect(r.p.held(a)?.id).toBe('slammer'); r.v.place(a, { x: 6, y: 0, z: -5 }, 0, 0, true); expect(r.p.wantsToUse(a)).toBe(true); r.secs(2.5); expect(r.p.held(a)).toBeNull(); expect(r.of('powerupUse').at(-1)!.id).toBe('slammer'); });
});

describe('who was that? (playtest round 4)', () => {
  const ears = () => { const S: string[] = []; (r.g.ui as any).callout = (t: string, s?: string) => { S.push(s ? `${t} | ${s}` : t); r.calls.push('say ' + t); }; return S; };
  test('every power-up that gets the player says what it was and whose', async () => {
    const got: string[] = [], at: Record<string, [number, number, number]> = { slammer: [7, 0, 0], lovetrap: [10, 0, 0], moonboots: [9, 0, 0], hotpotato: [0, 14, 0], spincycle: [0, 34, 0], bigdeal: [3, 26, 28], snowplow: [0, 26, 26], pinball: [0.4, 24, 24], ballpain: [0, 60, 0], rushhour: [0, 30, 0] };
    for (const id of Object.keys(at)) { r = await rig({ traffic: id === 'rushhour' }); const S = ears(), [x, z, v] = at[id], foe = r.car('rivet', 'rival', x, z, 0, v); if (v) r.cruise(foe, v); if (id === 'rushhour') for (let i = 0; i < 8; i++) r.car('sedan', 'traffic', 3.5, -20 - i * 9, Math.PI, 6); r.p.give(foe, id); r.step(2); expect(r.p.use(foe), id).toBe(true); if (id === 'ballpain') { r.secs(1); const b = (r.p.effects.find((e) => e.id === 'ballpain') as any).body, t = b.translation(); r.v.place(r.me, { x: t.x + 3.4, y: 0, z: t.z }, 0, 0, true); r.step(2); b.setLinvel({ x: 18, y: 0, z: 0 }, true); } r.secs(id === 'spincycle' ? 5 : 3, () => S.some((s) => s.includes('Rival 2'))); const hit = S.find((s) => s.includes('Rival 2')); got.push(`${id}: ${hit ?? '-'}`); }
    console.log('who ' + got.join('\n    ')); expect(got.filter((s) => s.endsWith('-')).length, got.join(', ')).toBe(0);
  });
  test('also a car that somebody pushed, once and not every frame; an ordinary bump in traffic has no name', () => {
    const S = ears(), foe = r.car('rivet', 'rival', 40, 0), pod = r.car('taxi', 'traffic', 0, 14); r.v.credit(pod, foe.id); pod.loose = true; pod.body.setLinvel({ x: 0, y: 0, z: -20 }, true); r.secs(1.2); expect(S.filter((s) => /CAB POD \| from Rival 2/.test(s)).length).toBe(1);
    S.length = 0; r.secs(6); const other = r.car('sedan', 'traffic', r.me.pos.x, r.me.pos.z + 14); other.loose = true; other.body.setLinvel({ x: 0, y: 0, z: -20 }, true); r.secs(1.2); expect(S.filter((s) => /from/.test(s)).length).toBe(0);
  });
  test('in a race a rival can throw the player about, but not take the car: no wreck, two seconds in the air at most, on its wheels again', async () => {
    const at: Record<string, [number, number, number]> = { slammer: [7, 0, 0], lovetrap: [10, 0, 0], moonboots: [9, 0, 0], hotpotato: [0, 14, 0], spincycle: [0, 34, 0], bigdeal: [0, 28, 34], snowplow: [0, 30, 34], pinball: [0.4, 24, 30], ballpain: [0, 60, 0] }, out: string[] = [];
    for (const id of Object.keys(at)) for (const speed of [0, 24]) { r = await rig(); (r.g.modes.view as any).timeUsed = 20; const [x, z, v] = at[id], foe = r.car('rivet', 'rival', x, z, 0, v || speed); r.v.place(r.me, { x: 0, y: 0, z: 0 }, 0, speed, true); if (speed) r.cruise(r.me, speed); if (v || speed) r.cruise(foe, v + speed); r.me.health = 0.4; r.p.give(foe, id); r.step(2); r.p.use(foe); let air = 0, most = 0, down = 0; r.secs(13, () => { air = r.me.grounded < 2 ? air + DT : 0; most = Math.max(most, air); if (r.me.wrecked) down++; return false; }); out.push(`${id} ${speed ? 'driving' : 'standing'} ${most.toFixed(1)} s${down ? ' WRECK' : ''}${r.me.up.y < 0.7 ? ' ON ITS SIDE' : ''}`); }
    console.log('gentle ' + out.join(', ')); expect(out.filter((s) => /WRECK|SIDE/.test(s))).toEqual([]); for (const s of out) expect(+/([\d.]+) s/.exec(s)![1], s).toBeLessThan(2.3); expect((r.me as any).up_armour).toBeCloseTo(1, 1);
    r = await rig(); (r.g.modes.view as any).timeUsed = 4; const foe = r.car('rivet', 'rival', 7, 0); r.p.give(foe, 'slammer'); expect(r.p.use(foe)).toBe(false); (r.g.modes.view as any).timeUsed = 12; expect(r.p.use(foe)).toBe(true); // the first ten seconds are for driving
  });
  test('whoever does what the warning says is rid of it, the first time, and is told so', async () => {
    const at: Record<string, [number, number, number]> = { lovetrap: [10, 0, 0], moonboots: [9, 0, 0], spincycle: [0, 34, 0], bigdeal: [0, 28, 34], snowplow: [0, 22, 30], pinball: [4, 8, 24], ballpain: [3, -18, 24] }, out: string[] = [];
    for (const id of Object.keys(at)) { r = await rig(); (r.g.modes.view as any).timeUsed = 20; const [x, z, v] = at[id], foe = r.car('rivet', 'rival', x, z, 0, v || 24); r.v.place(r.me, { x: 0, y: 0, z: 0 }, 0, 24, true); r.cruise(r.me, 24); r.cruise(foe, v || 24); r.p.give(foe, id); r.step(2); r.p.use(foe); expect(r.secs(9, () => r.hints.at(-1) === POWER[id as PowerId].warn), id + ' warns').toBe(true);
      const boost = /TURBO/.test(POWER[id as PowerId].warn), n = r.calls.length; r.auto.set(r.me, (q) => { q.input.throttle = 1; q.input.steer = boost ? 0 : 0.95; q.input.boost = boost; }); let t = 0; const ok = r.secs(1.2, () => { t += DT; return r.calls.slice(n).some((c) => /SHAKEN OFF|DODGED/.test(c)); }); out.push(`${id} ${ok ? t.toFixed(2) + ' s' : 'NO'}`); r.secs(0.4); expect(r.hints.at(-1) ?? null, id).toBeNull(); }
    console.log('obey ' + out.join(', ')); expect(out.filter((q) => /NO/.test(q))).toEqual([]);
  });
  test('after the finish nobody picks on the player any more: no throw, no text, no warning', () => {
    const S = ears(), foe = r.car('rivet', 'rival', 7, 0); r.p.give(foe, 'lovetrap'); r.p.use(foe); r.secs(0.4); (r.g.modes.view as any).phase = 'outro'; r.secs(0.4); expect(r.p.effects.length).toBe(0); expect(r.hints.at(-1) ?? null).toBeNull(); S.length = 0; const x = r.me.pos.x; r.p.give(foe, 'slammer'); expect(r.p.use(foe)).toBe(false); (r.g.modes.view as any).phase = 'play'; r.p.use(foe); (r.g.modes.view as any).phase = 'outro'; r.secs(1.5); expect(Math.abs(r.me.pos.x - x)).toBeLessThan(0.6); expect(S.length).toBe(0);
  });
});
