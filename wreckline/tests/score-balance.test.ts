/** Plays out 60 seconds of typical events and checks that the numbers stay in the bands the design asks for. */
import { describe, expect, test } from 'vitest';
import { PAY } from '../src/score/tuning';
import { car, drive, DT, fake, type Fake } from './score-fake';

interface Style { smash: number; near: number; oncoming: number; hits: number; wrecks: number; rival?: number; drift: [every: number, long: number, angle: number]; air: number; bankAt: number; force: number }
/** Times are "every n seconds". bankAt = seconds between banks. */
function play(st: Style, secs = 60): { f: Fake; total: number; duty: number; mayhem: number } {
  const f = fake(); drive(f.me, 45); f.step(); let duty = 0, mayhem = 0, id = 100, was = f.score.mayhem;
  const due = (t: number, every: number, off = 0) => every > 0 && Math.floor((t - off) / every) > Math.floor((t - off - DT) / every);
  const other = (def = 'sedan', kind: 'traffic' | 'rival' = 'traffic') => { const o = drive(car(id++, kind, def, f.me.pos.x, f.me.pos.z - 4.6), 15); return o; };
  for (let i = 0; i < secs / DT; i++) {
    const t = i * DT, [every, long, angle] = st.drift;
    if (due(t, st.smash)) f.smash(['cone', 'bin', 'bench', 'newsbox', 'crate'][i % 5], 55 * PAY.smash, { force: st.force }); if (due(t, st.smash * 4, 1)) f.smash('noodle_stall', 320 * PAY.smash, { force: st.force, big: true });
    if (due(t, st.near, 2)) { const o = other(); f.g.events.emit('nearMiss', { v: f.me, other: o, gap: 0.7, oncoming: false }); } if (due(t, st.oncoming, 5)) { const o = drive(other(), 15, Math.PI); f.g.events.emit('nearMiss', { v: f.me, other: o, gap: 0.5, oncoming: true }); }
    if (due(t, st.hits, 3)) f.hit(other('hatch'), st.force); if (due(t, st.wrecks, 4)) { const o = other(); f.hit(o, st.force); f.wreck(o, { force: st.force }); } if (st.rival && due(t, st.rival, 9)) { const o = other('rivet', 'rival'); f.hit(o, 2); f.wreck(o, { force: 2 }); }
    f.me.drifting = every > 0 && t % every < long; f.me.driftAngle = f.me.drifting ? angle : 0;
    if (due(t, st.air, 7)) { f.g.events.emit('jumpStart', { v: f.me }); f.score.action('air', 'BIG AIR', 250); }
    if (due(t, st.bankAt)) f.score.bank();
    // boost whenever there is a decent amount, the way people do
    f.me.boosting = f.me.boost > (f.me.boosting ? 0 : 0.35); if (f.me.boosting) { duty += DT; f.me.boost = Math.max(0, f.me.boost - DT / 3.4); }
    f.step(); mayhem += Math.max(0, f.score.mayhem - was); if (f.score.mayhem > 2) f.score.spendMayhem(1); was = f.score.mayhem;
  }
  f.score.bank(true); return { f, total: f.score.total, duty: duty / secs, mayhem };
}
const careful: Style = { smash: 7, near: 20, oncoming: 0, hits: 14, wrecks: 30, drift: [15, 1, 0.3], air: 0, bankAt: 9, force: 1.5 };
const good: Style = { smash: 4, near: 9, oncoming: 20, hits: 10, wrecks: 15, drift: [9, 1.6, 0.4], air: 25, bankAt: 14, force: 2.5 };
const great: Style = { smash: 2.2, near: 5, oncoming: 9, hits: 8, wrecks: 7, rival: 25, drift: [7, 2.5, 0.5], air: 15, bankAt: 40, force: 3 };

describe('a minute of play', () => {
  test('careful, good and great', () => {
    const a = play(careful), b = play(good), c = play(great); if (process.env.SHOW) console.log({ careful: [a.total, a.duty, a.mayhem], good: [b.total, b.duty, b.mayhem], great: [c.total, c.duty, c.mayhem] });
    expect(a.total).toBeGreaterThan(2500); expect(a.total).toBeLessThan(20000);
    expect(b.total).toBeGreaterThan(20000); expect(b.total).toBeLessThan(80000);
    expect(c.total).toBeGreaterThan(250000); expect(c.total).toBeLessThan(900000);
  });
  test('risk keeps the boost burning about half of the time, care does not', () => { const b = play(good), c = play(great), a = play(careful); expect(a.duty).toBeLessThan(0.25); expect(b.duty).toBeGreaterThan(0.3); expect(b.duty).toBeLessThan(0.6); expect(c.duty).toBeGreaterThan(0.45); });
  test('a good minute earns 1 to 3 mayhem cells', () => { const m = play(good).mayhem; expect(m).toBeGreaterThan(1); expect(m).toBeLessThan(3); });
  test('pushing on beats banking at once, and repeating one thing is the worst way to play', () => {
    const quick = play({ ...good, bankAt: 4 }), slow = play({ ...good, bankAt: 20 }); expect(slow.total).toBeGreaterThan(quick.total * 1.8);
    const cones = play({ smash: 1, near: 0, oncoming: 0, hits: 0, wrecks: 0, drift: [0, 0, 0], air: 0, bankAt: 14, force: 2.5 }); expect(cones.total).toBeLessThan(play(good).total);
  });
});
