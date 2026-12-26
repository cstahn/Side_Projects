import { describe, expect, test } from 'vitest';
import { rectGap, sweptGap, vehicleGap } from '../src/score/geometry';
import { PAY, WATCH } from '../src/score/tuning';
import { car, drive, DT, fake, type Fake } from './score-fake';

const box = (x: number, z: number, h: number, hx = 1, hz = 2) => [x, z, -Math.sin(h), -Math.cos(h), hx, hz] as const;
const gap = (a: readonly [number, number, number, number, number, number], b: typeof a) => rectGap(...a, ...b);

describe('near-miss geometry', () => {
  test('side by side, nose to tail, corner to corner', () => {
    expect(gap(box(0, 0, 0), box(3, 0, 0))).toBeCloseTo(1, 9); expect(gap(box(0, 0, 0), box(0, 7, 0))).toBeCloseTo(3, 9); expect(gap(box(0, 0, 0), box(5, 8, 0))).toBeCloseTo(5, 9);
  });
  test('touching and overlapping are 0, also a cross without any corner inside', () => { expect(gap(box(0, 0, 0), box(1.5, 1, 0.4))).toBe(0); expect(gap(box(0, 0, 0, 0.5, 5), box(0, 0, Math.PI / 2, 0.5, 5))).toBe(0); expect(gap(box(0, 0, 0, 5, 5), box(1, 1, 0.3, 0.2, 0.2))).toBe(0); });
  test('turned boxes: agrees with a brute-force search', () => {
    let s = 7; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
    const edge = (b: ReturnType<typeof box>, t: number) => { const [x, z, fx, fz, hx, hz] = b, k = Math.floor(t * 4), u = (t * 4 - k) * 2 - 1, [l, w] = k === 0 ? [hz, u * hx] : k === 1 ? [-hz, u * hx] : k === 2 ? [u * hz, hx] : [u * hz, -hx]; return [x + fx * l - fz * w, z + fz * l + fx * w]; };
    for (let n = 0; n < 60; n++) {
      const a = box(0, 0, r() * 6.3), b = box(3.5 + r() * 5, (r() - 0.5) * 8, r() * 6.3, 0.9, 2.3), g = gap(a, b); let m = 1e9;
      for (let i = 0; i < 160; i++) { const p = edge(a, i / 160); for (let j = 0; j < 160; j++) { const q = edge(b, j / 160); m = Math.min(m, Math.hypot(p[0] - q[0], p[1] - q[1])); } }
      if (g === 0) expect(m).toBeLessThan(0.1); else { expect(m).toBeGreaterThan(g - 1e-9); expect(m - g).toBeLessThan(0.09); }
      expect(gap(b, a)).toBeCloseTo(g, 9);
    }
  });
  test('the sweep catches what happens between two steps', () => {
    // crosses 12 m in one step; before and after it is far away, in the middle it passes 0.5 m in front
    const a = box(6, 0, Math.PI / 2, 1, 2), b = box(0, -3.5, 0, 1, 2);
    expect(rectGap(...a, ...b)).toBeGreaterThan(2.9); expect(sweptGap(...a, ...b, 12, 0)).toBeCloseTo(0.5, 2); expect(sweptGap(...a, ...box(0, 0, 0), 12, 0)).toBe(0);
  });
  test('height counts: a bridge is not a near miss, a hop over the roof is measured from the roof', () => {
    const a = car(1, 'player', 'rivet'), b = car(2, 'traffic', 'sedan'), out = { dist: 0, flat: 0, over: 0 }; a.pos.y = 8; expect(vehicleGap(a, b, DT, out).dist).toBeCloseTo(8 - 1.14, 5); a.pos.y = 1.5; expect(vehicleGap(a, b, DT, out)).toMatchObject({ flat: 0 }); expect(out.over).toBeCloseTo(0.36, 5); a.pos.y = 0; expect(vehicleGap(a, b, DT, out).dist).toBe(0);
  });
});

/** Player passes another car standing `side` metres of clear air away. */
function pass(side: number, o: { speed?: number; def?: string; other?: number; heading?: number; otherDef?: string; y?: number } = {}): Fake {
  const f = fake(o.def ?? 'rivet'), od = o.otherDef ?? 'sedan', x = car(9, 'traffic', od), w = f.me.def.half.x + x.def.half.x;
  f.add(drive(car(100, 'traffic', od, side + w, -30), o.other ?? 0, o.heading ?? 0)); drive(f.me, o.speed ?? 40); if (o.y) { f.me.pos.y = o.y; f.me.grounded = 0; }
  return f;
}
describe('near misses', () => {
  test('a close pass is announced 0.4 s later with the right gap, once', () => {
    const f = pass(0.8); f.secs(0.9); expect(f.of('nearMiss').length).toBe(0); f.secs(0.6); const n = f.of('nearMiss'); expect(n.length).toBe(1); expect(n[0].gap).toBeCloseTo(0.8, 3); expect(n[0].oncoming).toBe(false);
    expect(f.score.chain.last).toBe('NEAR MISS'); expect(f.me.boost).toBeGreaterThan(0.5); expect(f.score.mayhem).toBeGreaterThan(1); f.secs(2); expect(f.of('nearMiss').length).toBe(1);
  });
  test('too far, too slow, or touched: nothing', () => {
    for (const f of [pass(1.6), pass(0.5, { speed: 11 }), pass(0.5, { speed: 40, other: 30 })]) { f.secs(3); expect(f.of('nearMiss').length).toBe(0); }
    const f = pass(0.3); f.secs(0.8); f.hit(f.list[1], 0.5); f.secs(1); expect(f.of('nearMiss').length).toBe(0);
    const k = pass(0.3); k.secs(1.1); k.hit(k.list[1], 0.5); k.secs(1); expect(k.of('nearMiss').length).toBe(0); // touched just after
    const c = pass(-0.2); c.secs(2); expect(c.of('nearMiss').length).toBe(0); // boxes overlap
  });
  test('PICO threads gaps others cannot claim', () => { const a = pass(1.7), b = pass(1.7, { def: 'pico' }); a.secs(2); b.secs(2); expect(a.of('nearMiss').length).toBe(0); expect(b.of('nearMiss').length).toBe(1); });
  test('closer, oncoming and heavy pay more', () => {
    const pts = (f: Fake) => { f.secs(2); return f.of('chainAction')[0]; }, base = pts(pass(1)), close = pts(pass(0.1)), on = pts(pass(1, { other: 15, heading: Math.PI })), big = pts(pass(1, { otherDef: 'tanker' }));
    expect(close.points).toBeGreaterThan(base.points); expect(close.label).toBe('WHISKER'); expect(on.points).toBeGreaterThan(base.points * 1.4); expect(on.label).toBe('CLOSE CALL'); expect(big.points).toBeGreaterThan(base.points * 1.4); expect(big.label).toBe('BIG SQUEEZE');
  });
  test('between two cars at once: THREADED IT', () => { const f = pass(0.6), w = f.me.def.half.x + f.list[1].def.half.x; f.add(car(101, 'traffic', 'sedan', -0.6 - w, -31)); f.secs(2); expect(f.labels()).toEqual(['NEAR MISS', 'THREADED IT']); });
  test('jumping over a car: HURDLE. A car that is wrecked in the meantime is no miss', () => { const f = pass(-1.8, { y: 2 }); f.secs(2); expect(f.labels()).toContain('HURDLE'); const k = pass(0.5); k.secs(0.9); k.list[1].wrecked = true; k.secs(1); expect(k.of('nearMiss').length).toBe(0); });
  test('at 100 m/s of closing speed it still works', () => { const f = pass(0.4, { speed: 80, other: 20, heading: Math.PI }); f.secs(1.5); expect(f.of('nearMiss')[0]).toMatchObject({ oncoming: true }); expect(f.of('nearMiss')[0].gap).toBeCloseTo(0.4, 3); });
});

describe('drift', () => {
  const slide = (f: Fake, s: number, spin = 0) => { f.me.drifting = true; f.me.driftAngle = 0.45; f.me.ang.y = spin; f.secs(s); f.me.drifting = false; f.me.ang.y = 0; };
  test('points tick up while it lasts, it stays ONE action, the end tops it up', () => {
    const f = fake(); drive(f.me, 30); slide(f, 2); const mid = f.score.chain.pot; expect(mid).toBeGreaterThan(PAY.drift * 1.6); expect(f.score.chain.actions).toBe(1); f.secs(0.4);
    const e = f.of('driftEnd'); expect(e.length).toBe(1); expect(e[0].time).toBeCloseTo(2, 1); expect(f.score.chain.pot).toBeGreaterThan(mid); expect(f.score.chain).toMatchObject({ actions: 1, mult: 1 }); expect(f.score.chain.last).toBe('LONG DRIFT 2.0s');
    expect(f.of('chainAction').reduce((s, x) => s + x.points, 0)).toBe(f.score.chain.pot); expect(f.me.boost).toBeGreaterThan(0.7); expect(f.score.mayhem).toBeGreaterThan(1.09);
  });
  test('a twitch is not a drift, a short break does not end one', () => { const f = fake(); drive(f.me, 30); slide(f, 0.2); f.secs(1); expect(f.score.chain.active).toBe(false); slide(f, 1); f.secs(0.15); slide(f, 1); f.secs(0.5); expect(f.of('driftEnd').length).toBe(1); expect(f.score.chain.actions).toBe(1); });
  test('banking in the middle of a drift starts a new chain with it', () => { const f = fake(); drive(f.me, 30); f.me.drifting = true; f.me.driftAngle = 0.4; f.secs(1); f.score.bank(); expect(f.score.total).toBeGreaterThan(0); f.secs(0.5); expect(f.score.chain).toMatchObject({ active: true, actions: 1 }); });
  test('going round in circles: two donuts, then the clock runs out', () => { const f = fake(); drive(f.me, 12); f.me.vel.x = f.me.vel.z = 0; slide(f, 12, Math.PI); expect(f.labels().filter((l) => /DONUT/.test(l))).toEqual(['DONUT', 'DOUBLE DONUT']); expect(f.score.run.fumbles).toBeGreaterThan(0); });
  test('when the car sim announces its own drifts and jumps, they are not announced or paid twice', () => {
    const f = fake(); drive(f.me, 30); slide(f, 1); f.g.events.emit('driftEnd', { v: f.me, time: 1, angle: 0.4 }); f.secs(1); expect(f.of('driftEnd').length).toBe(1); expect(f.score.chain.actions).toBe(1);
    f.me.grounded = 0; f.step(10); f.g.events.emit('jumpStart', { v: f.me }); f.secs(1); f.me.grounded = 4; f.g.events.emit('land', { v: f.me, airTime: 1.1, height: 3, impact: 5, spin: 1, clean: true }); f.secs(0.5); expect(f.of('jumpStart').length).toBe(1); expect(f.of('land').length).toBe(1); expect(f.score.chain.actions).toBe(2);
  });
});

describe('air', () => {
  const jump = (f: Fake, s: number, o: { yaw?: number; roll?: number; land?: () => void } = {}) => { f.me.grounded = 0; f.me.vel.y = 9.5 * s; f.me.ang.y = o.yaw ?? 0; f.me.ang.z = -(o.roll ?? 0); for (let i = 0; i < Math.round(s / DT); i++) { f.me.vel.y -= 19 * DT; f.step(); } o.land?.(); f.me.grounded = 4; f.me.pos.y = 0; f.step(); Object.assign(f.me.ang, { x: 0, y: 0, z: 0 }); f.me.vel.y = 0; f.step(3); };
  test('jumpStart, then land with time, height and impact', () => { const f = fake(); drive(f.me, 40); jump(f, 1.5); expect(f.of('jumpStart').length).toBe(1); const l = f.of('land')[0]; expect(l.airTime).toBeCloseTo(1.5, 1); expect(l.height).toBeGreaterThan(4.5); expect(l.height).toBeLessThan(6); expect(l.impact).toBeGreaterThan(12); expect(l.clean).toBe(true); expect(f.score.chain.last).toBe('BIG AIR 1.5s'); expect(f.score.chain.actions).toBe(1); });
  test('a kerb is not a jump, a hop is not worth points', () => { const f = fake(); drive(f.me, 40); jump(f, 0.15); expect(f.of('jumpStart').length).toBe(0); jump(f, 0.3); expect(f.of('land').length).toBe(1); expect(f.score.chain.active).toBe(false); });
  test('spins and rolls pay when landed cleanly', () => { const f = fake(); drive(f.me, 40); jump(f, 2, { yaw: Math.PI }); expect(f.labels()).toContain('SPIN 360'); expect(f.of('land')[0].spin).toBeCloseTo(2 * Math.PI, 1); const k = fake(); drive(k.me, 40); jump(k, 2, { roll: Math.PI }); expect(k.labels()).toContain('BARREL ROLL'); });
  test('landing sideways or on the roof pays less and no trick', () => {
    const a = fake(), b = fake(), c = fake(); for (const f of [a, b, c]) drive(f.me, 40);
    jump(a, 1.5, { yaw: 2.2 }); jump(b, 1.5, { yaw: 2.2, land: () => { b.me.fwdSpeed = 5; } }); jump(c, 1.5, { land: () => { c.g.events.emit('impact', { a: c.me, b: null, point: c.me.pos, normal: { x: 0, y: 1, z: 0 }, speed: 12, force: 1, instigator: 0 }); } });
    expect(a.of('land')[0].clean).toBe(true); expect(b.of('land')[0].clean).toBe(false); expect(c.of('land')[0].clean).toBe(false); expect(b.labels().some((l) => /SPIN/.test(l))).toBe(false); expect(b.score.chain.last).toBe('LANDED, MOSTLY'); expect(b.score.chain.pot).toBeLessThan(a.score.chain.pot);
  });
  test('stuck on the roof is not endless air', () => { const f = fake(); f.me.grounded = 0; f.secs(20); expect(f.of('land').length).toBe(1); expect(f.of('land')[0].clean).toBe(false); expect(f.score.run.fumbles).toBeLessThanOrEqual(1); expect(f.score.chain.active).toBe(false); });
});

describe('slipstream, wrong side, walls', () => {
  test('close behind another fast car', () => {
    const f = fake(); drive(f.me, 40); f.add(drive(car(2, 'rival', 'rivet', 0.5, -14), 40)); f.secs(1.5); expect(f.score.chain.last).toBe('SLIPSTREAM'); expect(f.score.chain.pot).toBeGreaterThan(PAY.draft); expect(f.score.chain.actions).toBe(1);
    for (const [x, z, h, s] of [[3, -14, 0, 40], [0, -25, 0, 40], [0, -14, 0.6, 40], [0, 14, 0, 40], [0, -14, 0, 8]]) { const k = fake(); drive(k.me, s === 8 ? 15 : 40); const o = k.add(drive(car(2, 'rival', 'rivet', x, z), s, h)); Object.assign(o.vel, k.me.vel); k.secs(1); expect(k.score.chain.active).toBe(false); }
  });
  test('oncoming lane: only against the traffic, on the lane, at speed', () => {
    const go = (dir: number, dist = 1, speed = 40) => { const f = fake(); f.lane = { dir: { x: 0, y: 0, z: dir }, dist }; drive(f.me, speed); f.secs(2); return f; };
    expect(go(1).score.chain.last).toBe('ONCOMING'); expect(go(-1).score.chain.active).toBe(false); expect(go(1, 3.5).score.chain.active).toBe(false); expect(go(1, 1, 12).score.chain.active).toBe(false);
  });
  test('nobody can live in one held action forever', () => { const f = fake(); f.lane = { dir: { x: 0, y: 0, z: 1 }, dist: 1 }; drive(f.me, 40); f.secs(WATCH.stale.oncoming! + 6); expect(f.score.run.fumbles).toBe(1); });
  test('grinding along a wall', () => { const f = fake(); drive(f.me, 30); for (let i = 0; i < 60; i++) { f.g.events.emit('scrape', { v: f.me, point: f.me.pos, speed: 30 }); f.step(); } expect(f.score.chain.last).toBe('WALL RIDE'); });
  test('a wreck stops everything that was going on', () => { const f = fake(); drive(f.me, 30); f.me.drifting = true; f.me.driftAngle = 0.5; f.secs(1); f.crash(); f.me.drifting = false; const p = f.score.chain.pot; f.secs(2); expect(f.score.chain.pot).toBe(p); expect(f.of('driftEnd').length).toBe(0); });
});

describe('rivals', () => {
  test('earn boost by simple rules and never beyond their bar', () => {
    const f = fake(), r = f.add(drive(car(2, 'rival', 'rivet', 60, 0), 45)); f.secs(5); expect(r.boost).toBeGreaterThan(0.15); expect(r.boost).toBeLessThan(0.35); f.secs(60); expect(r.boost).toBe(1);
    const slow = f.add(car(3, 'rival', 'pico', -60, 0)); f.secs(5); expect(slow.boost).toBe(0); f.wreck(f.add(car(100, 'traffic')), { by: 3 }); expect(slow.boost).toBe(0.5); expect(f.score.chain.active).toBe(false);
  });
});
