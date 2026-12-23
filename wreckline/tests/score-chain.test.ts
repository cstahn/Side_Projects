import { describe, expect, test } from 'vitest';
import { Chain, chainTime, varietyStep } from '../src/score/chain';
import { chainName, hasName, mixedSmash, propName, spinName, streakLabel } from '../src/score/labels';
import { BOOST, CHAIN, PAY } from '../src/score/tuning';
import { PROP_TYPES } from '../src/world/propdefs';
import { Rng } from '../src/core/rng';
import { car, drive, fake } from './score-fake';

describe('chain maths', () => {
  test('a new kind adds 1, repeats add 0.4, 0.15, then 0.05; chain reactions half of that', () => {
    expect([0, 1, 2, 3, 9].map((n) => varietyStep(n))).toEqual([1, 0.4, 0.15, 0.05, 0.05]); expect(varietyStep(0, 'chainreaction')).toBe(0.5);
    const c = new Chain(), m: number[] = [];
    for (let i = 0; i < 5; i++) { c.add('smash', 'X', 10); m.push(c.mult); }
    expect(m).toEqual([1, 1.4, 1.55, 1.6, 1.65]);
    c.add('drift', 'D', 10); expect(c.mult).toBeCloseTo(2.65, 5); expect(c.pot).toBe(60); expect(c.actions).toBe(6);
  });
  test('variety beats repetition', () => {
    const same = new Chain(), mix = new Chain();
    for (const k of ['smash', 'drift', 'air', 'nearmiss', 'shunt', 'wreck'] as const) { mix.add(k, k, 100); same.add('smash', 's', 100); }
    expect(mix.pot).toBe(same.pot); expect(mix.mult).toBe(6); expect(mix.worth()).toBeGreaterThan(same.worth() * 2.5);
  });
  test('the clock shrinks 0.12 s per step and never below 2.4 s', () => {
    expect(chainTime(1)).toBe(5); expect(chainTime(2)).toBeCloseTo(4.88); expect(chainTime(11)).toBeCloseTo(3.8); expect(chainTime(22)).toBeCloseTo(2.48); expect(chainTime(40)).toBe(2.4);
  });
  test('every action refills the clock, hold stops it', () => {
    const c = new Chain(); c.add('smash', 's', 1); c.tick(3); expect(c.timer).toBeCloseTo(2); c.add('smash', 's', 1); expect(c.timer).toBeCloseTo(chainTime(1.4));
    c.hold = 1; expect(c.tick(0.9)).toBe(false); expect(c.timer).toBe(c.timerMax); c.tick(0.2); expect(c.timer).toBe(c.timerMax); expect(c.tick(9)).toBe(true);
  });
  test('grow adds points but no multiplier', () => { const c = new Chain(); c.add('smash', 's', 10); c.grow('s x2', 10); expect([c.pot, c.mult, c.actions]).toEqual([20, 1, 1]); });
});

describe('labels', () => {
  test('streaks climb to ACT OF GOD and stay there', () => { expect([1, 2, 3, 4, 5, 6, 12].map(streakLabel)).toEqual(['WRECK', 'DOUBLE WRECK', 'TRIPLE WRECK', 'RAMPAGE', 'WRECKING CREW', 'ACT OF GOD', 'ACT OF GOD']); });
  test('prop names: exact, by word inside the id, and made from the id', () => {
    expect(propName('cone')).toEqual(['CONE', 'CONES']); expect(propName('trafficCone')[1]).toBe('CONES'); expect(propName('noodle_stall')[0]).toBe('NOODLES TO GO');
    expect(propName('lamp_double')[0]).toBe('LIGHTS OUT'); expect(propName('old-street-lamp2')[0]).toBe('LIGHTS OUT'); expect(propName('garden_gnome')).toEqual(['GARDEN GNOME', 'GARDEN GNOMES']); expect(propName('toolbox9')[1]).toBe('TOOLBOXES');
  });
  test('every prop in the city has a short name, nearly all of them written by hand', () => {
    for (const t of PROP_TYPES) for (const n of propName(t)) { expect(n.length, t).toBeLessThanOrEqual(20); expect(n).toBe(n.toUpperCase()); }
    expect(PROP_TYPES.filter((t) => !hasName(t)).length).toBeLessThan(PROP_TYPES.length * 0.15);
  });
  test('groups and tricks', () => { expect(mixedSmash(9)).toBe('REDECORATING x9'); expect(mixedSmash(16)).toBe('URBAN RENEWAL x16'); expect(chainName(12)).toBe('DOMINO EFFECT x12'); expect(spinName(6.4, 0, 0)).toBe('SPIN 360'); expect(spinName(0, 6, 1)).toBe('BACKFLIP'); expect(spinName(1, 0, -6)).toBe('BARREL ROLL'); });
});

describe('credit', () => {
  test('only the player\'s doing scores', () => {
    const f = fake(), o = f.add(car(100, 'traffic')), p = f.add(car(101, 'traffic'));
    f.step(); f.smash('cone', 20, { instigator: 3 }); f.smash('cone', 20, { instigator: 0 }); f.hit(o, 2, { instigator: 2 }); f.hit(o, 1, { a: o, b: p, instigator: 0 }); f.wreck(p, { by: 4 });
    f.g.events.emit('explosion', { pos: o.pos, radius: 9, power: 5, instigator: 4 });
    expect(f.score.chain.active).toBe(false); expect(f.score.run.wrecks).toBe(0);
    f.smash(); expect(f.score.chain.pot).toBe(20);
  });
  test('nothing scores outside a run', () => { const f = fake(); f.step(); (f.g as any).playing = false; f.smash(); f.score.action('task', 'X', 500); expect(f.score.chain.active).toBe(false); });
  test('points = force x value, force kept between 0.5 and 3', () => {
    for (const [force, want] of [[0.1, 100], [1, 200], [2.5, 500], [9, 600]]) { const f = fake(); f.step(); f.smash('stall', 200, { force, big: true }); expect(f.score.chain.pot).toBe(want); }
  });
  test('something far away that the player set off pays as a chain reaction', () => {
    const f = fake(), o = f.add(car(100, 'traffic', 'sedan', 0, -80)), p = f.add(car(101, 'traffic', 'sedan', 0, -83));
    f.step(); for (let i = 0; i < 4; i++) f.smash('barrel', 50, { pos: { x: 0, y: 0, z: -80 } });
    f.hit(o, 1, { a: o, b: p }); f.wreck(p, { cause: 'pileup' }); f.secs(0.3);
    const kinds = f.of('chainAction').map((e) => e.kind); expect(new Set(kinds)).toEqual(new Set(['chainreaction'])); expect(f.labels()).toContain('CHAIN REACTION x5'); expect(f.labels()).toContain('PILE-UP');
    const raw = 4 * 50 + Math.round(500 * PAY.knockOn) + Math.round(500 * PAY.wreck * PAY.wreckKnockOn); expect(f.score.chain.pot).toBeLessThan(raw); expect(f.score.chain.pot).toBeGreaterThan(raw * 0.5); // the more of it, the less it pays
    const c = new Chain(); expect(c.fair('smash', 5000)).toBe(5000); let sum = 0; for (let i = 0; i < 40; i++) sum += c.fair('chainreaction', 200); expect(sum).toBeGreaterThan(700); expect(sum).toBeLessThan(1300); c.clear(); expect(c.fair('chainreaction', 200)).toBe(200);
  });
});

describe('merging', () => {
  test('a row of cones is one action called CONES x6', () => {
    const f = fake(); f.step(); for (let i = 0; i < 6; i++) { f.smash(); f.step(5); } f.secs(0.3);
    const a = f.of('chainAction'); expect(a[0]).toMatchObject({ label: 'CONE', points: 20, fresh: true }); expect(a.at(-1)!.label).toBe('CONES x6'); expect(a.at(-1)!.fresh).toBe(false);
    expect(f.score.chain).toMatchObject({ pot: 120, mult: 1, actions: 1, last: 'CONES x6' });
    expect(a.reduce((s, e) => s + e.points, 0)).toBe(120); expect(a.length).toBeLessThan(6); // the HUD hears every point, but not six separate times
  });
  test('a mixed burst gets one name, a big thing gets its own line', () => {
    const f = fake(); f.step(); f.smash('cone'); f.smash('bin', 40); f.smash('bench', 60); f.smash('noodle_stall', 300, { big: true }); f.secs(0.3);
    expect(f.labels()).toContain('REDECORATING x3'); expect(f.labels()).toContain('NOODLES TO GO'); expect(f.score.chain.actions).toBe(2); expect(f.score.chain.pot).toBe(420);
  });
  test('after a pause, or after banking, a new action starts', () => {
    const f = fake(); f.step(); f.smash(); f.secs(1); f.smash(); expect(f.score.chain.actions).toBe(2); expect(f.score.chain.mult).toBe(1.4);
    f.score.bank(); f.smash(); expect(f.score.chain).toMatchObject({ actions: 1, pot: 20, mult: 1, last: 'CONE' });
  });
  test('points still owed to the HUD are told before the bank', () => { const f = fake(); f.step(); f.smash(); f.smash(); f.score.bank(); const k = f.log.map((x) => x.k).filter((x) => x.startsWith('chain')); expect(k).toEqual(['chainAction', 'chainAction', 'chainBank']); expect(f.of('chainBank')[0]).toMatchObject({ total: 40, pot: 40, mult: 1, auto: false }); });
});

describe('bank, fumble', () => {
  test('banking pays pot x multiplier, once, with a small boost gift', () => {
    const f = fake(); f.step(); f.smash('stall', 100, { big: true }); f.score.action('drift', 'DRIFT', 300); const b = f.me.boost;
    f.score.bank(); expect(f.score.total).toBe(800); expect(f.score.chain).toMatchObject({ active: false, pot: 0, mult: 1, actions: 0 }); expect(f.me.boost - b).toBeCloseTo(BOOST.bank + BOOST.bankPerMult * 2, 5);
    f.score.bank(); expect(f.score.total).toBe(800); expect(f.of('chainBank').length).toBe(1);
  });
  test('a bank in the last moment pays a quarter more, one too early does not, one too late loses half', () => {
    const go = (wait: (t: number) => number) => { const f = fake(); f.step(); f.score.action('task', 'X', 1000, { mult: 3 }); const c = f.score.chain, m = c.mult; f.secs(wait(c.timer)); f.score.bank(); return { share: f.score.total / (1000 * m), nice: f.of('chainBank')[0]?.nice }; };
    expect(go(() => 0.5)).toEqual({ share: 1, nice: undefined }); expect(go((t) => t - 0.6)).toEqual({ share: 1.25, nice: true }); expect(go((t) => t + 0.2).share).toBe(0.5);
  });
  test('after a good bank the next chain starts warm, for a few seconds', () => {
    const go = (mult: number, pause: number) => { const f = fake(); f.step(); f.score.action('task', 'X', 100, { mult }); f.score.bank(); f.secs(pause); f.score.action('task', 'Y', 100); return f.score.chain.mult; };
    const cold = go(0, 1); expect(go(6, 1)).toBeGreaterThan(cold + 0.8); expect(go(6, 6)).toBe(cold); expect(go(60, 1)).toBeLessThanOrEqual(cold + CHAIN.warmMax);
  });
  test('the pot says how much danger it is in', () => {
    const f = fake(); f.step(); expect(f.score.chain.risk).toBe(0); f.score.action('task', 'X', 1000, { mult: 3 }); f.step(); expect(f.score.chain.risk).toBe(0); f.secs(f.score.chain.timer - 0.3); expect(f.score.chain.risk).toBeGreaterThan(0.7);
  });
  test('the BANK button works', () => { const f = fake(); f.step(); f.smash(); f.pressed.add('bank'); f.step(); expect(f.score.total).toBe(20); });
  test('running out of time banks half and says so', () => {
    const f = fake(); f.step(); f.score.action('task', 'X', 1000); f.secs(4.9); expect(f.score.chain.active).toBe(true); f.secs(0.2);
    expect(f.score.total).toBe(500); expect(f.of('chainBank')[0]).toEqual({ total: 500, pot: 1000, mult: 1, auto: true }); expect(f.score.run.fumbles).toBe(1);
  });
  test('bigger chains really are shorter in play', () => {
    const f = fake(); f.step(); for (const k of ['task', 'gate', 'billboard', 'jump', 'spin', 'powerup', 'grind', 'air', 'draft', 'oncoming', 'heavy'] as const) f.score.action(k, k, 100);
    expect(f.score.chain.mult).toBe(8.5); f.secs(3.8); expect(f.score.chain.active).toBe(true); f.secs(0.4); expect(f.score.total).toBe(4675); // eleven kinds: full steps up to x6, half steps after that
  });
  test('bank(true) at the end of a run pays in full', () => { const f = fake(); f.step(); f.score.action('task', 'X', 100); f.score.bank(true); expect(f.score.total).toBe(100); });
});

describe('wrecks', () => {
  test('streak labels and pay climb within 10 s, then start over', () => {
    const f = fake(); f.step();
    for (let i = 0; i < 7; i++) { const o = f.add(car(100 + i, 'traffic')); f.hit(o); f.wreck(o); f.secs(1); }
    expect(f.of('streak').map((s) => s.label)).toEqual(['WRECK', 'DOUBLE WRECK', 'TRIPLE WRECK', 'RAMPAGE', 'WRECKING CREW', 'ACT OF GOD', 'ACT OF GOD']);
    const pay = f.of('chainAction').filter((e) => e.kind === 'wreck').map((e) => e.points); expect(pay).toEqual([500, 600, 700, 800, 900, 1000, 1000].map((x) => Math.round(x * PAY.wreck)));
    expect(f.score.streak.count).toBe(7); f.secs(8.9); expect(f.score.streak.count).toBe(7); f.secs(0.3); expect(f.score.streak.count).toBe(0);
    const o = f.add(car(200, 'traffic')); f.wreck(o); expect(f.of('streak').at(-1)).toMatchObject({ count: 1, label: 'WRECK' }); expect(f.score.run.bestStreak).toBe(7);
  });
  test('a shunt and then the wreck: two kinds, x2, and a jump in boost', () => {
    const f = fake(), o = f.add(drive(car(100, 'traffic', 'sedan', 0, -4.6), 15)); drive(f.me, 45); f.step(); const b = f.me.boost;
    f.hit(o, 1); f.wreck(o); expect(f.labels()).toEqual(['SHUNT', 'SPARE PARTS']); expect(f.score.chain.mult).toBe(2); expect(f.me.boost - b).toBeGreaterThan(0.4);
  });
  test('the car sim reports the wreck before the hit: it is still SHUNT first, then the wreck, and no scrap heap', () => {
    const f = fake(), o = f.add(drive(car(100, 'traffic', 'sedan', 0, -4.6), 15)); drive(f.me, 45); f.step();
    o.wrecked = true; f.g.events.emit('wreck', { victim: o, by: 1, cause: 'ram', force: 2, pos: o.pos }); f.hit(o, 2); f.step(); expect(f.labels()).toEqual(['SHUNT', 'SPARE PARTS']); expect(f.score.run.wrecks).toBe(1);
  });
  test('hits are named by how they happened', () => {
    const named = (heading: number, x: number, z: number, normal = { x: 0, y: 0, z: 1 }, force = 1) => { const f = fake(), o = f.add(drive(car(100, 'traffic', 'sedan', x, z), 15, heading)); drive(f.me, 40); f.step(); f.hit(o, force, { normal }); return f.labels()[0]; };
    expect(named(0, 0, -5)).toBe('SHUNT'); expect(named(Math.PI, 0, -5)).toBe('HEAD-ON'); expect(named(Math.PI / 2, 0, -5)).toBe('T-BONE'); expect(named(0, 2, 0, { x: -1, y: 0, z: 0 }, 0.6)).toBe('PAINT SWAP'); expect(named(0, 2, 0, { x: -1, y: 0, z: 0 }, 2)).toBe('SIDE SLAM');
  });
  test('many contacts with one car pay once, wrecks are worth little more', () => {
    const f = fake(), o = f.add(car(100, 'traffic')); f.step(); f.hit(o); f.step(3); f.hit(o); f.hit(o); expect(f.score.chain.pot).toBe(Math.round(500 * PAY.hit));
    f.wreck(o); f.secs(1); const p = f.score.chain.pot; f.hit(o); expect(f.score.chain.pot - p).toBe(500 * PAY.hitWreck);
  });
  test('a heavy adds +3, a rival is named and stretches the boost bar up to twice its length', () => {
    const f = fake(), h = f.add(car(100, 'traffic', 'mixer')); f.step(); f.hit(h); const m = f.score.chain.mult; f.wreck(h); expect(f.score.chain.mult).toBe(m + 1 + CHAIN.heavyMult); expect(f.of('chainAction').at(-1)!.kind).toBe('heavy');
    const r = f.add(car(2, 'rival', 'rivet')); f.hit(r); f.wreck(r); expect(f.score.chain.last).toBe('NANA TORQUE WRECKED');
    for (let i = 0; i < 20; i++) f.wreck(f.add(car(3, 'rival'))); expect(f.me.boostMax).toBe(2); expect(f.me.boost).toBeLessThanOrEqual(2);
  });
});

describe('being wrecked', () => {
  const start = () => { const f = fake(); f.step(); f.score.action('drift', 'DRIFT', 1000); f.score.action('air', 'AIR', 1000); return f; };
  test('the pot is at risk, the clock stands still, banking is refused, the reset costs the multiplier and no point', () => {
    const f = start(); f.crash(); f.step(); expect(f.score.chain.atRisk).toBe(true); f.secs(6); expect(f.score.chain.active).toBe(true);
    f.score.bank(); expect(f.score.total).toBe(0); f.back(); expect(f.of('chainLost')).toEqual([{ pot: 2000, mult: 2, kept: 2000 }]); expect(f.score.chain).toMatchObject({ active: false, atRisk: false, mult: 1 }); expect(f.score.total).toBe(2000); expect(f.score.run.lost).toBe(1);
  });
  test('what was banked before is never touched by a wreck', () => { const f = start(); f.score.bank(); const had = f.score.total; expect(had).toBe(4000); f.score.action('task', 'X', 300, { mult: 4 }); f.crash(); f.secs(3); f.back(); expect(f.score.total).toBe(had + 300); expect(f.score.chain.mult).toBe(1); });
  test('payback: steering the wreck into a rival saves the chain and makes it bigger', () => {
    const f = start(), r = f.add(car(2, 'rival', 'rivet')); f.crash(); f.secs(0.5); f.hit(r, 1);
    expect(f.score.chain).toMatchObject({ atRisk: false, active: true, last: 'PAYBACK' }); expect(f.score.chain.mult).toBe(2 + 1 + PAY.paybackMultBig); const pot = 2000 + 2000 * PAY.paybackTouch; expect(f.of('chainSaved')).toEqual([{ pot, mult: 5 }]);
    f.hit(r, 1); expect(f.score.run.paybacks).toBe(1); // one car, one payback
    f.back(); expect(f.of('chainLost')).toEqual([]); expect(f.score.chain.active).toBe(true); f.secs(5); expect(f.score.chain.active).toBe(true); expect(f.score.chain.late).toBe(true); f.score.bank(); expect(f.score.total).toBe(pot * 5 * (1 + CHAIN.lateBonus)); // five seconds later it is the last moment of the clock
  });
  test('any car saves the chain, ordinary traffic too, but it pays only once', () => {
    const f = start(), h = f.add(car(100, 'traffic', 'tanker')); f.crash(); f.secs(0.5); f.hit(h, 1); expect(f.score.chain.atRisk).toBe(false);
    const k = start(), t = k.add(car(101, 'traffic')); k.crash(); k.secs(0.5); k.hit(t, 1); expect(k.score.chain.atRisk).toBe(false); expect(k.score.chain.last).toBe('PAYBACK'); expect(k.of('chainSaved').length).toBe(1); const n = k.score.run.paybacks; k.hit(t, 1); expect(k.score.run.paybacks).toBe(n);
  });
  test('the car you crashed into does not save you by being there', () => {
    const f = start(), t = f.add(car(100, 'traffic')); f.hit(t, 2); f.crash(); f.wreck(t); expect(f.score.chain.atRisk).toBe(true); f.secs(0.3); f.hit(t, 1); expect(f.score.chain.atRisk).toBe(true);
    const k = start(), r = k.add(car(2, 'rival')); k.hit(r, 2, { instigator: 2 }); k.crash(2); k.step(2); k.hit(r); expect(k.score.chain.atRisk).toBe(true); k.secs(0.7); k.hit(r); expect(k.score.chain.atRisk).toBe(false); expect(k.score.chain.last).toBe('SWEET REVENGE');
  });
  test('leaning on a car is touching it, also without a bang, but not in the first moment', () => {
    const f = start(), t = f.add(car(100, 'traffic')); t.pos.x = f.me.pos.x + 1.9; t.pos.z = f.me.pos.z; f.crash(); f.secs(0.4); expect(f.score.chain.atRisk).toBe(true); expect((f.score as any).saver).toBe(t); f.secs(0.4); expect(f.score.chain.atRisk).toBe(false); expect(f.of('chainSaved').length).toBe(1);
  });
  test('too late is too late', () => { const f = start(), r = f.add(car(2, 'rival')); r.pos.x += 60; f.crash(); f.secs(6.2); f.hit(r); expect(f.score.chain.atRisk).toBe(true); });
  test('nothing in the pot means nothing at risk, and mayhem in the wreck still pays', () => { const f = fake(); f.step(); f.crash(); f.secs(0.3); f.smash('stall', 100, { big: true }); expect(f.score.chain.atRisk).toBe(false); f.back(); expect(f.of('chainLost')).toEqual([]); expect(f.score.chain.pot).toBe(100); });
  test('in Pile-Up the wreck is the point: never at risk', () => { const f = fake(); f.mode = 'pileup'; f.step(); f.smash(); f.crash(); f.secs(8); expect(f.score.chain).toMatchObject({ atRisk: false, active: true }); f.score.bank(true); expect(f.score.total).toBe(20); });
  test('the wrecked flag alone is enough, and a late flag does not wreck twice', () => {
    const f = start(); f.me.wrecked = true; f.step(); expect(f.score.chain.atRisk).toBe(true); f.me.wrecked = false; f.step(); expect(f.of('chainLost').length).toBe(1);
    const k = start(); k.crash(); k.step(2); k.g.events.emit('playerReset', { instant: false }); k.score.action('task', 'T', 10); k.step(3); expect(k.score.chain.atRisk).toBe(false); k.me.wrecked = false; k.step(2); expect(k.of('chainLost').length).toBe(1); expect(k.score.chain.active).toBe(true);
  });
  test('the run ending while at risk pays the points without the multiplier', () => { const f = start(); f.crash(); f.step(); f.g.events.emit('runEnd', { mode: 'race' }); expect(f.score.total).toBe(2000); });
});

describe('set pieces, mayhem, run', () => {
  test('firing and landing pay, and the clock waits for the fall', () => {
    const f = fake(); f.step(); f.g.events.emit('setPieceFired', { id: 'crane', name: 'Tower Crane', by: 1, pos: { x: 0, y: 0, z: -60 }, routeBreaker: false }); expect(f.score.chain.pot).toBe(PAY.setPieceFire);
    f.secs(4.5); expect(f.score.chain.timer).toBe(f.score.chain.timerMax); f.g.events.emit('setPieceLanded', { id: 'crane', pos: { x: 0, y: 0, z: -60 }, power: 2, by: 1 }); expect(f.score.chain.last).toBe('TOWER CRANE DOWN'); expect(f.score.chain.pot).toBe(PAY.setPieceFire + 2 * PAY.setPieceLand);
    f.g.events.emit('setPieceFired', { id: 'crane', name: 'Tower Crane', by: 3, pos: { x: 0, y: 0, z: 0 }, routeBreaker: false }); expect(f.score.chain.actions).toBe(2);
  });
  test('mayhem fills from style only, is capped at 3 and can be spent', () => {
    const f = fake(); f.step(); expect(f.score.mayhem).toBe(1); const o = f.add(car(100, 'traffic')); f.smash('stall', 500, { big: true }); f.hit(o); f.wreck(o); expect(f.score.mayhem).toBe(1);
    expect(f.score.spendMayhem(3)).toBe(false); f.score.addMayhem(9); expect(f.score.mayhem).toBe(3); expect(f.score.spendMayhem(3)).toBe(true); expect(f.score.mayhem).toBe(0); expect(f.of('mayhem').map((e) => e.cells)).toEqual([3, 0]);
  });
  test('reset forgets everything, runEnd banks and books lifetime numbers once', () => {
    const f = fake(); drive(f.me, 30); f.secs(10); f.smash(); f.g.events.emit('runEnd', { mode: 'race' }); f.g.events.emit('runEnd', { mode: 'race' }); expect(f.score.total).toBe(20); expect(f.g.save.d.stats.distance).toBe(300); expect(f.g.save.d.stats.seconds).toBe(10);
    f.smash(); f.score.addMayhem(2); f.score.reset!(); expect(f.score).toMatchObject({ total: 0, mayhem: 1 }); expect(f.score.chain.active).toBe(false); expect(f.score.run).toMatchObject({ smashes: 0, wrecks: 0, distance: 0 }); f.step(); expect(f.me.boost).toBe(BOOST.start);
  });
  test('restarting from a wreck: no CHAIN LOST over the new run, and the distance of the old one is kept', () => {
    const f = fake(); (f.g as any).time = { now: 9 }; drive(f.me, 30); f.secs(5); f.smash(); f.crash(); f.step(); (f.g as any).time.now = 0; f.back(); f.score.reset!(); expect(f.of('chainLost')).toEqual([]); expect(f.score.chain.active).toBe(false); expect(f.g.save.d.stats.distance).toBe(150);
  });
  test('smashing scenery feeds boost: the gift of the prop, less for knock-ons', () => {
    const f = fake(); (f.g.props.defs as any).barrel = { boost: 0.1 / BOOST.smash }; f.step(); const b = f.me.boost; f.smash('barrel'); expect(f.me.boost - b).toBeCloseTo(0.1); f.smash('barrel', 20, { pos: { x: 90, y: 0, z: 0 } }); expect(f.me.boost - b).toBeCloseTo(0.1 + 0.1 * BOOST.smashKnockOn);
  });
});

describe('three wild minutes', () => {
  /** Random events of every sort in random order. */
  const wild = (seed: number) => {
    const f = fake(), r = new Rng(seed); let told = 0, banked = 0, id = 100; const wrong: string[] = [];
    f.g.events.on('chainAction', (e) => { told += e.points; if (!(e.points >= 0) || !(e.mult >= 1) || e.pot < told) wrong.push(`${e.label} ${e.points} ${e.pot} ${told}`); });
    f.g.events.on('chainBank', (e) => { if (told !== e.pot || e.total !== Math.round(e.pot * e.mult * (e.auto ? 0.5 : 1))) wrong.push(`bank ${told} ${JSON.stringify(e)}`); told = 0; banked += e.total; });
    f.g.events.on('chainLost', (e) => { if (told !== e.pot || e.kept !== e.pot) wrong.push(`lost ${told} ${e.pot}`); told = 0; banked += e.kept; });
    for (let i = 0; i < 180 * 60; i++) {
      if (r.chance(0.01)) { drive(f.me, r.range(0, 80), r.range(-3, 3)); f.me.drifting = r.chance(0.4); f.me.driftAngle = r.range(-1, 1); f.me.grounded = r.chance(0.3) ? 0 : 4; f.me.fwdSpeed *= r.range(0.4, 1); f.lane = r.chance(0.5) ? { dir: { x: 0, y: 0, z: 1 }, dist: r.range(0, 4) } : null; f.me.boosting = r.chance(0.5); }
      if (f.list.length > 14) f.list.splice(1, 5); if (r.chance(0.02)) f.add(drive(car(id++, r.chance(0.2) ? 'rival' : 'traffic', r.pick(['sedan', 'bus', 'mixer', 'pico', 'van']), f.me.pos.x + r.range(-9, 9), f.me.pos.z + r.range(-40, 40)), r.range(0, 40), r.range(-3, 3)));
      const o = r.pick(f.list); if (r.chance(0.03)) f.smash(r.pick(['cone', 'bin', 'lamp', 'statue']), r.range(5, 300), { force: r.range(0, 4), big: r.chance(0.2), pos: { x: f.me.pos.x + r.range(-30, 30), y: 0, z: f.me.pos.z } });
      if (o !== f.me && r.chance(0.02)) f.hit(o, r.range(0, 3)); if (o !== f.me && !o.wrecked && r.chance(0.006)) f.wreck(o, { cause: r.pick(['ram', 'wall', 'pileup', 'setpiece', 'powerup', 'payback']), force: r.range(0, 3) });
      if (r.chance(0.002)) f.g.events.emit('explosion', { pos: f.me.pos, radius: r.range(2, 40), power: 9, instigator: 1 }); if (!f.me.wrecked && r.chance(0.002)) f.crash(r.int(0, 4)); else if (f.me.wrecked && r.chance(0.01)) f.back(); if (r.chance(0.003)) f.pressed.add('bank'); if (r.chance(0.002)) f.score.spendMayhem(r.int(1, 3));
      f.step(); const c = f.score.chain; if (!(f.me.boost >= 0 && f.me.boost <= f.me.boostMax && f.me.boostMax <= 2)) wrong.push('boost'); if (!(f.score.mayhem >= 0 && f.score.mayhem <= 3)) wrong.push('mayhem'); if (c.timer > c.timerMax || c.timer < 0 || c.timerMax < 2.4 || (c.atRisk && !f.me.wrecked)) wrong.push('clock'); if (wrong.length > 5) break;
    }
    f.g.events.emit('runEnd', { mode: 'race' }); return { wrong, banked, total: f.score.total, run: { ...f.score.run } };
  };
  test('every point shown is a point in the pot, every banked point is in the total, nothing leaves its range', () => { for (let s = 1; s <= 6; s++) { const w = wild(s); expect(w.wrong).toEqual([]); expect(w.total).toBe(w.banked); expect(w.run.wrecks).toBeGreaterThan(5); expect(w.run.nearMisses).toBeGreaterThan(0); } });
  test('the same seed gives the same score', () => { expect(wild(42)).toEqual(wild(42)); });
});
