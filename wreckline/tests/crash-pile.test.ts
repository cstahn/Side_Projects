/** v0.3: the pile-up is the score. Cars are counted, raise the bill in steps, have a line and a record of their own; a BOOM wants good timing; the last metres of the run-up; what SLOW does; the wreck stays in the free middle. */
import { describe, expect, test } from 'vitest';
import * as THREE from 'three';
import { crashRig, type CrashRig } from './crash-kit';
import { glasshouse } from '../src/world/districts/glasshouse';
import { Bill } from '../src/modes/crash/bill';
import { allSites } from '../src/modes/crash/list';
import { BILL, PILE, pileWorth } from '../src/modes/crash/prices';
import { thick } from '../src/modes/crash/frame';

const SLOW = 300_000, GAS = { steer: 0, throttle: 1, brake: 0, drift: false, boost: true, pitch: 0 }, REST = { ...GAS, throttle: 0, boost: false }, town = () => crashRig({ districts: [glasshouse] }), v = new THREE.Vector3();
async function crash(r: CrashRig, id: string, at: { x: number; y?: number; z: number }): Promise<void> {
  r.bot.stop(); r.start('crash-' + id, 1, true); r.pad.override = { ...REST }; r.frame(20); r.crash.feed.clear(); r.crash.feed.on = false; r.g.vehicles.place(r.g.vehicles.player, { x: at.x, y: at.y ?? r.g.world.groundY(at.x, at.z) + 0.3, z: at.z }, 0, 1, true); r.frame(2); (r.crash as any).hit = true; r.frame(2); expect(r.crash.phase).toBe('crash');
}
const steps = (r: CrashRig, n = 3) => { const to = r.steps + n; for (let i = 0; i < 400 && r.steps < to; i++) r.frame(); };

describe('the pile-up', () => {
  test('ten burning cars that nobody planned are no medal any more; two dozen, half by hand, are bronze at the easy sites and never gold', async () => {
    await crashRig(); const b = new Bill(); for (let i = 0; i < 10; i++) { b.car('sedan', false, false); if (b.grown) b.raise(1); } expect(b.mult).toBe(3); expect(b.pile).toBe(pileWorth(10)); const c = new Bill(); for (let i = 0; i < 24; i++) { c.car('sedan', false, i % 2 === 0); if (c.grown) c.raise(1); } c.raise(5); /* ten hits by hand */ let easy = 0; for (const s of allSites()) { expect(b.total, s.id).toBeLessThan(s.medals[0]); expect(c.total, s.id).toBeLessThan(s.medals[2]); if (c.total >= s.medals[0]) easy++; expect(s.medals[0] / s.medals[1], `${s.id}: room between bronze and silver`).toBeLessThan(0.86); expect(s.medals[0], s.id).toBeGreaterThanOrEqual(70e6); } expect(easy).toBeGreaterThan(0);
  }, SLOW); // the first test of the file builds the whole map, and that took 44 s on a busy computer
  test('5, 10, 15 ... cars: one step each, up to the last one; the bill adds up and has one line for the pile', () => {
    const b = new Bill(); let n = 0; for (let i = 1; i <= 60; i++) { b.car('hatch', false, i % 3 === 0); if (b.grown) { n++; expect(i % PILE.step).toBe(0); b.raise(1); } } expect(n).toBe(PILE.top); expect(b.mult).toBe(1 + PILE.top); const L = b.lines(); expect(L.length).toBeLessThanOrEqual(8); expect(L.reduce((s, l) => s + l.amount, 0)).toBe(b.total); expect(L.find((l) => l.text === 'Pile-up, 60 cars')!.amount).toBe(b.pile); expect(new Bill().lines()).toEqual([]);
  });
  test('counted on the screen while it grows, called out at every step, and kept as a record of the site', async () => {
    const r = await town(), C = r.crash.crash, d = r.g.save.d; delete d.events['crash-four-way']; await crash(r, 'four-way', { x: 0, z: 60 }); expect(C.cars).toBe(0); expect(C.most).toBe(0); const L = r.g.vehicles.list.filter((q) => q.kind === 'traffic' && q.def.id !== 'tanker').slice(0, 5); expect(L.length).toBe(5); const m = C.mult; for (const q of L) r.g.vehicles.wreck(q, 0, 'pileup', 2); steps(r, 3);
    expect(C.cars).toBeGreaterThanOrEqual(5); expect(C.mult).toBeGreaterThanOrEqual(m + 1); expect(r.calls.some((q) => /^5 CARS \| Bill x\d+, the pile-up pays \$2.5 MILLION/.test(q)), r.calls.join(' / ')).toBe(true); expect(r.until(() => C.phase === 'done', 60)).toBe(true); const most = d.events['crash-four-way'].pile!; expect(most).toBe(C.cars); expect(C.most, 'the old record stays on the view for the bill').toBe(0);
    await crash(r, 'four-way', { x: 0, z: 60 }); expect(C.most).toBe(most); r.crash.clear(); r.pad.override = null;
  }, SLOW);
  test('a BOOM raises the bill when it catches three cars that still stand, not with one', async () => {
    const r = await town(), c = r.crash as any, P = r.g.vehicles.player, go = async (n: number) => { await crash(r, 'four-way', { x: 0, z: 90 }); c.sure = true; const at = P.pos, W = r.g.vehicles.list.filter((q) => q.kind === 'traffic' && !q.heavy); W.forEach((q, i) => r.g.vehicles.place(q, i < n ? { x: at.x + (i - 1) * 4, y: 0.4, z: at.z - 8 } : { x: 60 + i * 9, y: 0.4, z: -60 }, 0, 0, true)); const m = c.bill.mult; r.calls.length = 0; c.blast(P); return c.bill.mult - m; };
    expect(await go(3)).toBe(BILL.boomMult); expect(r.calls.at(-1)).toMatch(/3 cars in it/); expect(await go(1)).toBe(0); expect(r.calls.at(-1)).toMatch(/Catch 3 cars/); r.pad.override = null;
  }, SLOW);
  test('the thickest place is found, and a few wrecks far apart are none', () => {
    const car = (x: number, z: number, wrecked = true) => ({ wrecked, kind: 'traffic', pos: { x, y: 0, z } }), o = { x: 0, y: 0, z: 0 }, out = { x: 0, y: 0, z: 0 }; expect(thick([car(0, 0), car(30, 0), car(0, 30)], o, 40, out)).toBeNull(); const L = [car(0, 0), car(3, 0), car(20, 20), car(24, 20), car(22, 24), car(20, 26), car(22, 21, false)]; expect(thick(L, o, 40, out)).toBe(out); expect(out.x).toBeCloseTo(21.5, 1); expect(out.z).toBeCloseTo(22.5, 1); expect(thick(L, { x: -60, y: 0, z: 0 }, 40, out)).toBeNull();
  });
});

describe('the last metres of the run-up', () => {
  test('missing a parked car by a hair becomes a hit; wide of it, or with the thumb the other way, the car goes where it is steered', async () => {
    const r = await town(), P = r.g.vehicles.player, go = async (off: number, steer: number, help = true) => {
      r.bot.stop(); (r.g.settings.v as any).steerHelp = help; r.start('crash-four-way', 1, true); r.pad.override = { ...REST, throttle: 1 }; r.frame(5); r.crash.feed.clear(); r.crash.feed.on = false; const T = r.g.vehicles.list.filter((q) => q.kind === 'traffic'); T.slice(1).forEach((q) => r.g.vehicles.despawn(q)); r.g.vehicles.place(T[0], { x: 0, y: 0.4, z: 60 }, 0, 0, true); r.g.vehicles.place(P, { x: off, y: 0.3, z: 118 }, 0, 58, true); r.pad.override = { ...REST, throttle: 1, steer }; r.frame(2); let hit = false; const o = r.g.events.on('impact', (e) => { if ((e.a === P || e.b === P) && (e.a === T[0] || e.b === T[0])) hit = true; }) as unknown as () => void; r.until(() => hit || P.pos.z < 50, 4); o?.(); return hit;
    };
    expect(await go(2.9, 0)).toBe(true); expect(await go(2.9, 0, false), 'without steering help').toBe(false); expect(await go(9, 0), 'nine metres beside it').toBe(false); expect(await go(2.9, 0.4), 'steering away').toBe(false); (r.g.settings.v as any).steerHelp = true; r.pad.override = null;
  }, SLOW);
});

describe('the picture', () => {
  test('while somebody steers, the wreck is clear of the steering pad and the buttons, right- and left-handed, and most of the time the thickest pile-up near by is in the picture', async () => {
    const r = await town(), c = r.crash, D = c.director as any; let n = 0, thumb = 0, heap = 0, seen = 0, away = 0; for (let round = 0; round < 5; round++) for (const [id, first, k, hand] of [['four-way', 1, 'decent', false], ['window-shopping', 2, 'great', true], ['level-five', 3, 'masher', false], ['off-ramp', 4, 'decent', true], ['four-way', 5, 'great', true], ['level-five', 6, 'decent', false], ['window-shopping', 7, 'masher', false], ['off-ramp', 8, 'great', false]] as const /* Five rounds of eight. Measured over 168 runs each, v0.3.1 and v0.4 both have the pile-up in the picture for 68 % of the time; but one run differs so much from the next that eight of them fall below 60 % one time in five, forty one time in twenty-five */) {
      const seed = first + round * 8, left = hand !== (round % 2 > 0); (r.g.settings.v as any).leftHanded = left; r.pad.override = null; r.start('crash-' + id, seed, true); r.bot.start(k, seed * 31 + 5); expect(r.until(() => c.phase === 'crash', 20)).toBe(true); const P = r.g.vehicles.player.pos, at = (x: number, y: number, z: number) => v.set(x, y, z).applyMatrix4(r.camera.matrixWorldInverse).applyMatrix4(r.camera.projectionMatrix);
      r.until(() => { if (c.phase !== 'crash' || c.crash.last) return true; if (!D.tight || c.since < 0.4) return false; n++; at(P.x, P.y + 0.7, P.z); const x = left ? -v.x : v.x; if (v.y < -0.4 && (x < -0.38 || x > 0.5)) thumb++; if (D.heap && Math.hypot(D.heap.x - P.x, D.heap.z - P.z) < 26) { heap++; at(D.heap.x, D.heap.y + 1, D.heap.z); if (v.z < 1 && Math.abs(v.x) < 0.95 && v.y < 0.7 && v.y > -0.98) seen++; } return false; }, 40);
    } r.bot.stop(); (r.g.settings.v as any).leftHanded = false; r.pad.override = null; console.log({ n, thumb, heap, seen, away }); expect(thumb / n, 'under a thumb').toBeLessThan(0.02); expect(seen / Math.max(1, heap), 'pile-up in the picture').toBeGreaterThan(0.6);
  }, SLOW * 3);
  test('SLOW: time crawls, the wreck answers better, the picture comes nearer; let go and all of it is gone', async () => {
    const r = await town(), D = r.crash.director as any, P = r.g.vehicles.player; const go = async (slow: boolean) => { await crash(r, 'four-way', { x: 0, z: 30 }); r.pad.override = { ...REST, steer: 1, drift: slow }; r.secs(0.6); r.g.vehicles.place(P, { x: 0, y: 0.6, z: 30 }, 0, 0, false); P.body.setLinvel({ x: 0, y: 0, z: -8 }, true); const a = r.steps, b = P.body.linvel(), x0 = b.x, z0 = b.z; r.secs(0.5); const q = P.body.linvel(), dt = (r.steps - a) / 60; return { push: Math.hypot(q.x - x0, q.z - z0) / dt, scale: r.g.time.scale, calm: D.calm, most: D.most }; };
    const off = await go(false), on = await go(true); expect(on.scale).toBeLessThan(0.35); expect(on.push, `${off.push.toFixed(1)} without`).toBeGreaterThan(off.push * 1.1); expect(off.calm).toBeLessThan(0.05); expect(on.calm).toBeGreaterThan(0.8); r.pad.override = { ...REST }; r.secs(1.6); expect(D.calm).toBeLessThan(0.05); r.pad.override = null;
  }, SLOW);
});
