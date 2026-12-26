/** The rules round the new things of v0.4: club orders (src/tasks/garage.ts counts), and houses, holes and balconies on the bill of a crash. */
import { describe, expect, test } from 'vitest';
import type { Game } from '../src/core/contracts';
import { Events } from '../src/core/events';
import { createSave } from '../src/core/save';
import type { HarmKind, Vehicle } from '../src/core/types';
import { Bill } from '../src/modes/crash/bill';
import { medalOf, siteById } from '../src/modes/crash/list';
import { BILL } from '../src/modes/crash/prices';
import { Garage } from '../src/tasks/garage';
import { ORDERS } from '../src/tasks/club';
import { crashRig } from './crash-kit';
import { car } from './score-fake';

describe('orders of the club', () => {
  const desk = (id: string) => {
    const ev = new Events(), save = createSave(null), me = car(1, 'player', 'rivet'), list: Vehicle[] = [me], time = { now: 10 }, view: any = { mode: 'roam', phase: 'play', timeLeft: 60 }; const g = { events: ev, save, playing: true, modes: { view, event: { id: 'rush' }, result: null }, time, vehicles: { player: me, list }, score: { total: 0 }, world: { lanes: [], data: { races: [] } } } as unknown as Game; new Garage(g); save.d.club = { open: [id], done: ORDERS.filter((o) => o.id !== id).map((o) => o.id), have: {} }; ev.emit('runStart', { mode: 'roam' });
    const at = (x: number) => ({ x, y: 0, z: 0 }); return { ev, time, view, list, have: () => save.d.club!.have[id] ?? 0, done: () => save.d.club!.done.includes(id), bang: (kind: HarmKind, x: number, by = 1, radius = 6) => ev.emit('explosion', { pos: at(x), radius, power: 9, instigator: by, kind }), wreck: (x: number, by = 1) => ev.emit('wreck', { victim: car(200 + x, 'traffic', 'sedan', x), by, cause: 'blast', force: 1, pos: at(x) }) };
  };
  test('ten rockets that hit: a car beside the bang, not a wall, not somebody else\'s', () => { const d = desk('rockets'); d.list.push(car(100, 'traffic', 'sedan', 50)); d.bang('rocket', 0); d.bang('rocket', 90); d.bang('rocket', 51, 3); d.bang('finale', 50); expect(d.have()).toBe(0); for (let i = 0; i < 9; i++) d.bang('rocket', 51); expect(d.have()).toBe(9); expect(d.done()).toBe(false); d.bang('rocket', 48); expect(d.done()).toBe(true); });
  test('three houses in one Rush: a new run starts again, a rival\'s house is his', () => { const d = desk('houses'), down = (by = 1) => d.ev.emit('houseDown', { id: 1, kind: 'diner', name: 'X', size: 'L', pos: { x: 0, y: 0, z: 0 }, power: 1, by }); down(); down(); down(3); d.ev.emit('runStart', { mode: 'roam' }); down(); expect(d.done()).toBe(false); down(); down(); expect(d.done()).toBe(true); });
  test('a chain of five', () => { const d = desk('bangs'), n = (n: number, by = 1) => d.ev.emit('chainBang', { n, pos: { x: 0, y: 0, z: 0 }, by }); n(3); n(4); n(5, 0); expect(d.have()).toBe(4); n(5); expect(d.done()).toBe(true); });
  test('five cars with one tanker, whether they are told before the bang or after it; two tankers are not one', () => {
    const d = desk('one-tanker'); for (const x of [4, 8]) d.wreck(x); d.bang('tanker', 0, 1, 14); expect(d.have()).toBe(2); d.time.now += .5; d.wreck(12); d.wreck(300); expect(d.have()).toBe(3); d.time.now += 3; d.wreck(3); d.bang('tanker', 0, 1, 14); for (const x of [2, 3, 4]) d.wreck(x); expect(d.done()).toBe(false); d.wreck(5); expect(d.done()).toBe(true);
  });
  test('in the middle of a crash none of it counts', () => { const d = desk('one-tanker'); d.view.mode = 'pileup'; d.view.crash = { phase: 'crash' }; d.bang('tanker', 0, 1, 14); for (const x of [2, 3, 4, 5, 6]) d.wreck(x); expect(d.have()).toBe(0); });
});

describe('the bill', () => {
  test('a house by size on one line, next to nothing when the fire took it; holes and balconies cost the same however hard they are hit; it all adds up', () => {
    const b = new Bill(); expect(b.house('S')).toBe(500_000); expect(b.house('M')).toBe(1_200_000); expect(b.house('L')).toBe(2_500_000); expect(b.house('XL')).toBe(3_000_000); expect(b.house('L', false)).toBe(275_000); expect(b.lines()[0]).toEqual({ text: '5 x Small business, closed for good', amount: 7_475_000 });
    expect(b.prop(60, .6, 'wall')).toBe(60 * BILL.prop); expect(b.prop(60, 2, 'wall')).toBe(60 * BILL.prop); expect(b.prop(150, 2, 'front')).toBe(22_500); expect(b.prop(150, 2, 'front', false)).toBeLessThan(2_000); b.raise(3); const L = b.lines(99); expect(L.map((l) => l.text)).toContain('2 x Walls, now with a door'); expect(L.reduce((s, l) => s + l.amount, 0)).toBe(b.total); b.clear(); expect(b.houses).toBe(0);
  });
  test('LAST GASP stands in Checkout Time: its lines have moved up with it, and a gold won under the old line stays gold', async () => {
    await crashRig(); expect(siteById('checkout-time')!.medals).toEqual([80_000_000, 200_000_000, 430_000_000]); const d = createSave(null).d; d.events['crash-checkout-time'] = { stars: 3, best: 380_000_000 }; expect(medalOf(d, 'checkout-time')).toBe(3); d.events['crash-checkout-time'] = { stars: 0, best: 380_000_000 }; expect(medalOf(d, 'checkout-time')).toBe(2);
  }, 120_000);
  test('in the real crash: the first two raise the multiplier, the third does not, and the call-out says the price', async () => {
    const r = await crashRig(), C = r.crash, P = r.g.vehicles.player, said: string[] = [], ui = r.g.ui as any, was = ui.callout; r.start('four-way', 1, true); r.bot.start('great', 5); expect(r.until(() => C.phase === 'crash', 30)).toBe(true); (C as any).work.lead(5); (C as any).bill.lit = true; ui.callout = (a: string, b = '') => said.push(`${a}: ${b}`);
    const m = [C.bill.mult], down = (size: 'M' | 'L', by = 1) => { (C as any).work.lead(5); r.g.events.emit('houseDown', { id: 9, kind: 'diner', name: 'X', size, pos: { x: P.pos.x + 12, y: P.pos.y, z: P.pos.z }, power: 1, by }); m.push(C.bill.mult); }; down('L'); down('M'); down('M'); down('L', 0); expect(m.map((x) => x - m[0])).toEqual([0, 1, 2, 2, 2]); expect(said[0]).toBe(`CLOSED FOR GOOD: $2.5 MILLION, Bill x${m[1]}`); expect(said[2]).toBe('UNDER NEW MANAGEMENT: $1.2 MILLION'); expect(said).toHaveLength(3); ui.callout = was; r.bot.stop();
  }, 120_000);
});
