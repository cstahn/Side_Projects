/** The club list (src/tasks/club.ts) and the one clear next step after every run (src/ui/next.ts). */
import { beforeEach, describe, expect, test } from 'vitest';
import { createSave } from '../src/core/save';
import type { Game, RunResult } from '../src/core/contracts';
import { Club, CLUB_PAINTS, clubOf, clubPaints, clubPlates, ORDERS, orders, swapOrder } from '../src/tasks/club';
import { CARS, deal, EVENTS as MENU, levelAt } from '../src/tasks/economy';
import { asEvent, DOWNTOWN } from '../src/modes/races';
import { after, crashAgain, Mark, nextStep, shop, station } from '../src/ui/next';
import { explain } from '../src/ui/words';

beforeEach(() => deal(MENU.filter((e) => e.mode === 'race')));
const result = (o: Partial<RunResult> = {}): RunResult => ({ mode: 'race', title: 'T', place: 4, score: 0, bestChain: 0, wrecks: 0, smashes: 0, scrap: 0, notoriety: 0, stars: 1, records: [], unlocked: [], headline: '', ...o });
/** Just enough of a game for rules that only read. */
function game(event = 'race-glass', standings: object[] = []) {
  const save = createSave(null), toasts: string[] = [], defs = Object.fromEntries(['rivet', 'pico', 'tusk', 'vesper', 'dunerat', 'oldflame', 'meter', 'towtruck', 'ballast', 'highchair', 'lastsupper', 'nightbus', 'switchblade', 'premium'].map((id) => [id, { id, model: id }]));
  const g = { save, settings: { v: { units: 'kmh' } }, vehicles: { player: { def: { id: 'rivet' }, pos: { x: 0, y: 0, z: 0 } }, defs }, sky: { preset: 'clear', w: { hour: 23 } }, events: { emit: (_: string, e: { text: string }) => toasts.push(e.text) }, world: { lanes: [], roads: [], data: { sites: [], races: [], landmarks: [] }, groundY: () => 0 }, tasks: {}, garage: { list: () => CARS.map((c) => ({ id: c.id, name: c.name, level: c.level, owned: save.d.owned.includes(c.id), goals: [], paint: null, unlock: save.d.owned.includes(c.id) || c.level < 2 ? null : { text: c.task?.text ?? `Reach level ${c.level}`, need: c.task?.need ?? c.level, have: c.task ? Math.min(c.task.need, c.task.have(save.d)) : save.d.level } })) },
    modes: { view: { mode: 'race', timeLeft: null, standings }, event: { id: event, hour: 23 }, races: DOWNTOWN.map((d) => asEvent(d)), nextRace: 'race-post', siteCards: () => [{ id: 'four-way', event: 'crash-four-way', name: 'FOUR-WAY STOP', open: true, ready: true, visited: !!save.d.events['crash-four-way'], medal: save.d.events['crash-four-way']?.stars ?? 0 }] } };
  return { g: g as unknown as Game, d: save.d, raw: g, toasts };
}

describe('the club list', () => {
  test('forty orders, each with a stamp, a pay and a run; short enough for a phone', () => {
    expect(ORDERS.length).toBe(40); expect(new Set(ORDERS.map((o) => o.id)).size).toBe(40); for (const o of ORDERS) { expect(o.text.length, o.text).toBeLessThanOrEqual(42); expect(Object.keys(o.pay).length).toBe(1); expect(o.need).toBeGreaterThan(0); }
    for (const p of CLUB_PAINTS) expect(ORDERS.filter((o) => o.pay.paint === p.id).length, p.id).toBe(1); expect(new Set(ORDERS.slice(0, 3).map((o) => o.go.mode + (o.go.event ?? ''))).size, 'the first three give a choice').toBeGreaterThan(1);
  });
  test('three are open, a new one comes for one that is done, and the whole list can be finished once', () => {
    const { g, d, raw, toasts } = game('rush'), lines: string[] = [], c = new Club(g, (t) => lines.push(t)); raw.modes.view.mode = 'roam'; raw.modes.view.timeLeft = 60 as never; expect(orders(d).map((o) => o.order.id)).toEqual(['warm-up', 'podium', 'crane']); const scrap = d.scrap;
    for (let i = 0; i < 11; i++) c.count('traffic', 1, 'sedan'); expect(orders(d)[0].have).toBe(11); c.reset(); c.count('traffic', 1, 'sedan'); expect(orders(d)[0].have, 'all in one run: a new run starts again, the best one is remembered').toBe(11); for (let i = 0; i < 11; i++) c.count('traffic', 1, 'sedan');
    expect(clubOf(d).done).toEqual(['warm-up']); expect(d.scrap).toBe(scrap + 120); expect(toasts).toEqual(['CLUB ORDER DONE']); expect(lines[0]).toMatch(/^NEW STAMP: /); expect(clubOf(d).open.length).toBe(3);
    raw.sky.preset = 'rain'; d.owned.push('ballast'); for (let k = 0; k < 200 && clubOf(d).open.length; k++) { const o = orders(d)[0].order; raw.sky.w.hour = o.light === 'day' ? 12 : 23; raw.modes.event.id = o.in === 'rush' ? 'rush' : 'race-glass'; raw.modes.view.mode = o.in ?? 'race'; raw.vehicles.player.def.id = o.car ? 'ballast' : 'rivet'; c.count(o.on, o.need, o.what ?? ''); }
    expect(clubOf(d).done.length).toBe(40); expect(orders(d)).toEqual([]); expect(clubPaints(d).length).toBe(6); expect(clubPlates(d).length).toBe(ORDERS.filter((o) => o.pay.plate).length);
  });
  test('weather, light, car and rival count', () => {
    const { g, d, raw } = game(), c = new Club(g, () => {}); d.club = { open: ['van-rain', 'dex', 'night-win'], done: [], have: {} }; c.count('win', 1); expect(d.club.done).toEqual(['night-win']); raw.sky.preset = 'rain'; c.count('win', 1); expect(d.club.done).not.toContain('van-rain'); raw.vehicles.player.def.id = 'lastsupper'; c.count('win', 1); expect(d.club.done).toContain('van-rain'); c.count('pieceon', 1, 'nana'); expect(d.club.done).not.toContain('dex'); c.count('pieceon', 1, 'dex'); expect(d.club.done).toContain('dex');
  });
  test('one that does not suit can be swapped, keeps its count and comes back last', () => {
    const { d } = game(); orders(d); d.club!.have.crane = 1; expect(swapOrder(d, 'crane')).toBe(true); expect(d.club!.open).toHaveLength(3); expect(d.club!.open).not.toContain('crane'); expect(d.club!.have.crane).toBe(1); expect(swapOrder(d, 'nonsense')).toBe(false); d.club!.done = ORDERS.filter((o) => o.id !== 'crane').map((o) => o.id); expect(orders(d).map((o) => o.order.id)).toEqual(['crane']);
  });
  test('an order that nothing open can bring waits: the Bowl opens at level 3, the first race in the rain later', () => {
    deal([...MENU.filter((e) => e.mode === 'race'), { id: 'wet', name: 'WET', level: 9, weather: 'rain' }]); const { d } = game(), of = (id: string) => { d.club = { open: [], done: ORDERS.filter((o) => ![id, 'half', 'daylight', 'kid', 'air'].includes(o.id)).map((o) => o.id), have: {} }; return orders(d).map((o) => o.order.id).includes(id); };
    expect(of('nana')).toBe(false); expect(of('arena-win')).toBe(false); expect(of('rain-win')).toBe(false); d.level = 3; expect(of('nana')).toBe(true); expect(of('rain-win')).toBe(false); d.level = 60; expect(of('rain-win')).toBe(true);
  });
  test('an order for a van waits until there is one', () => { const { d } = game(); d.club = { open: [], done: ORDERS.filter((o) => !['van-rain', 'half', 'daylight', 'kid', 'air'].includes(o.id)).map((o) => o.id), have: {} }; deal([...MENU.filter((e) => e.mode === 'race'), { id: 'wet', name: 'WET', level: 1, weather: 'rain' }]); expect(orders(d).map((o) => o.order.id)).not.toContain('van-rain'); d.owned.push('lastsupper'); d.club.open = []; expect(orders(d).map((o) => o.order.id)).toContain('van-rain'); });
});

describe('what now', () => {
  test('the first session is one line: rush, race, crash, arena or duel, and then the city is yours', () => {
    const { g, d } = game('rush'), m = new Mark(), at = () => nextStep(g, null, m); expect(at()).toMatchObject({ mode: 'roam', event: 'rush', label: 'Sundown Rush' }); d.stats.runs = 1; d.events.rush = { stars: 1, best: 1 }; expect(at()).toMatchObject({ mode: 'race', label: 'First Race', event: 'race-post' });
    d.events['race-post'] = { stars: 1, best: 1, place: 5 }; expect(at()).toMatchObject({ mode: 'pileup', label: 'First Crash', event: 'crash-four-way' }); d.events['crash-four-way'] = { stars: 0, best: 1 }; expect(at()).toMatchObject({ mode: 'race', label: 'First Duel' }); d.level = 3; expect(at()).toMatchObject({ mode: 'arena', label: 'First Arena', event: 'arena-bowl' });
    d.events['arena-bowl'] = { stars: 1, best: 1 }; expect(at()).toMatchObject({ event: 'roam', line: 'The city is yours. All of it' }); d.words = ['city']; expect(station(d)).toBe(0); expect(at().kind).not.toBe('line');
  });
  test('the line ends for whoever goes their own way: free roam from the menu, or eight runs', () => { const { d } = game(); d.stats.runs = 5; for (const k of ['rush', 'race-post', 'crash-four-way', 'arena-bowl']) d.events[k] = { stars: 1, best: 1 }; expect(station(d)).toBe(5); d.events.roam = { stars: 0, best: 1 }; expect(station(d)).toBe(0); const b = game().d; b.stats.runs = 7; b.events['race-post'] = { stars: 1, best: 1 }; expect(station(b)).toBe(3); b.stats.runs = 8; expect(station(b)).toBe(0); });
  test('a star that was nearly won does not hold up the first session', () => { const { g, d } = game('rush'); d.stats.runs = 1; d.events.rush = { stars: 2, best: 1 }; const m = new Mark(); m.take(g); expect(nextStep(g, result({ mode: 'roam', place: 0, stars: 2, score: 340_000 }), m).label).toBe('First Race'); });
  test('the big button of a result stays in the mode, the small one leads on, and they are never the same run', () => {
    const play = (id: string, r: Partial<RunResult>, runs = 20, S: object[] = [], first = false) => { const { g, d } = game(id, S), m = new Mark(); if (!first) d.was = 5; d.stats.runs = runs; d.events.rush = { stars: 1, best: 1 }; if (id.startsWith('duel-')) d.events[id] = { stars: r.stars ?? 0, best: 0 }; m.take(g); const A = after(g, result(r), m); expect(`${A.big.mode} ${A.big.event}` === `${A.small.mode} ${A.small.event}` && A.big.kind === A.small.kind, id).toBe(false); expect(A.big.line.length, A.big.line).toBeLessThan(34); return A; };
    expect(play('race-glass', { place: 4 }).big).toMatchObject({ kind: 'retry', label: 'Retry', event: 'race-glass' }); expect(play('race-glass', { place: 1, stars: 3 }).big).toMatchObject({ label: 'Next Race', event: 'race-post', line: 'Paper Round' }); expect(play('race-glass', { place: 1, stars: 3, unlocked: ['LEVEL 9', 'NEW EVENT: LUMEN DASH'] }).big).toMatchObject({ event: 'race-lumen', line: 'Just opened: Lumen Dash' });
    expect(play('duel-moose', { place: 1, stars: 1 }).big).toMatchObject({ label: 'Next Duel', event: 'duel-moose', line: 'Moose, 1 of 3 wins' }); expect(play('duel-moose', { place: 2, stars: 1 }).big).toMatchObject({ kind: 'retry', line: 'Win 2 of 3: 400 scrap' }); expect(play('duel-moose', { place: 1, stars: 3 }).big).toMatchObject({ label: 'Next Duel', line: 'Now Nana' });
    expect(play('arena-bowl', { mode: 'arena', place: 3, stars: 1 }).big.kind).toBe('retry'); expect(play('rush', { mode: 'roam', place: 0, stars: 1, score: 90_000 }).big).toMatchObject({ kind: 'retry', line: 'Two stars at 200,000' }); expect(play('roam', { mode: 'roam', place: 0, left: true }).big).toMatchObject({ kind: 'keep', label: 'Keep driving' });
    // the first session: after the very first run straight on, later its step is the small button and its line stays
    expect(play('rush', { mode: 'roam', place: 0 }, 1, [], true)).toMatchObject({ big: { label: 'First Race' }, small: { kind: 'retry' } }); const A = play('race-glass', { place: 5 }, 2, [], true); expect(A.big.kind).toBe('retry'); expect(A.small.kind).toBe('line'); expect(A.near.line).toMatch(/^Step \d of 5/);
  });
  test('while the first session runs a good result leads on with the big button, a poor one offers RETRY', () => {
    const play = (id: string, r: Partial<RunResult>, done: string[]) => { const { g, d } = game(id), m = new Mark(); d.level = 3; d.stats.runs = 3; for (const k of ['rush', ...done]) d.events[k] = { stars: 1, best: 1 }; m.take(g); return after(g, result(r), m); };
    expect(play('race-glass', { place: 2, stars: 2 }, ['race-glass'])).toMatchObject({ big: { label: 'First Crash' }, near: { label: 'First Crash' }, small: { kind: 'retry', event: 'race-glass' } }); expect(play('race-glass', { place: 5, stars: 1 }, ['race-glass'])).toMatchObject({ big: { kind: 'retry' }, small: { label: 'First Crash' } }); expect(play('race-glass', { place: 1, stars: 1, dnf: true }, ['race-glass']).big.kind).toBe('retry');
    const two = ['race-glass', 'crash-four-way']; expect(play('arena-bowl', { mode: 'arena', place: 2, stars: 2 }, [...two, 'arena-bowl'])).toMatchObject({ big: { label: 'Free Roam', event: 'roam' }, small: { kind: 'retry' } }); expect(play('arena-bowl', { mode: 'arena', place: 5, stars: 1 }, [...two, 'arena-bowl'])).toMatchObject({ big: { kind: 'retry' }, small: { label: 'Free Roam' } });
    expect(play('duel-moose', { place: 1, stars: 1 }, two).big.label).toBe('First Arena'); expect(play('duel-moose', { place: 2, stars: 2 }, two).big.kind).toBe('retry'); expect(play('roam', { mode: 'roam', place: 0, stars: 0, left: true }, ['race-glass']).big).toMatchObject({ kind: 'keep' });
  });
  test('one next goal: the same on the result, the title and the menu, until it is done or something new has opened', () => {
    const { g, d, raw } = game('race-glass'), m = new Mark(); d.was = 9; d.stats.runs = 20; d.level = 10; d.notoriety = levelAt(10) + 1500; d.owned = CARS.filter((c) => c.level <= 10).map((c) => c.id); d.club = { open: [], done: ORDERS.map((o) => o.id), have: {} }; m.take(g);
    const r = result({ place: 1, stars: 3, unlocked: ['LEVEL 10', 'NEW EVENT: LUMEN DASH'] }), A = after(g, r, m); expect(A.near).toMatchObject({ kind: 'new', event: 'race-lumen' }); expect(A.big.event).toBe('race-lumen'); raw.modes.nextRace = undefined as never; raw.modes.event.id = 'roam';
    for (let i = 0; i < 4; i++) expect(nextStep(g, null, m), 'title, menu, menu again').toMatchObject({ event: 'race-lumen', line: 'Just opened: Lumen Dash' }); expect(after(g, r, m).near.event).toBe('race-lumen');
    d.events['race-lumen'] = { stars: 1, best: 1 }; d.stats.runs++; const n = nextStep(g, null, m); expect(n).toMatchObject({ kind: 'level' }); expect(n.event).not.toBe('race-lumen');
    for (let i = 0; i < 5; i++) { d.stats.runs++; raw.modes.event.id = i % 2 ? 'arena-bowl' : 'race-glass'; raw.modes.nextRace = i % 2 ? 'race-glass2' : 'race-post'; const q = nextStep(g, i % 2 ? null : result(), m); expect(q.event, 'another run was driven, the goal stays').toBe(n.event); expect(q.label).toBe(n.label); }
    expect(nextStep(g, result({ unlocked: ['NEW EVENT: OVERDUE PAYMENT'] }), m)).toMatchObject({ kind: 'new', event: 'race-tow' }); d.events['race-tow'] = { stars: 1, best: 1 }; expect(nextStep(g, null, m).kind).toBe('level');
    const k = game('rush'), M = new Mark(); k.d.was = 9; k.d.stats.runs = 20; k.d.level = 5; k.d.notoriety = levelAt(5) + 10; k.d.owned.push('pico'); k.d.tally.traffic = 50; expect(nextStep(k.g, null, M).line).toBe('10 more wrecks: Tusk is yours'); k.d.tally.traffic = 55; k.d.events.rush = { stars: 1, best: 1 }; expect(nextStep(k.g, null, M).line, 'the same goal with the numbers of today').toBe('5 more wrecks: Tusk is yours'); k.d.owned.push('tusk'); expect(nextStep(k.g, null, M).about).not.toBe('car tusk');
  });
  test('the bill of a crash: RETRY twice in a row while the gold is open, then the next site', () => { expect([0, 1, 2, 3].map((n) => crashAgain({ medal: 1 }, n))).toEqual([true, true, false, false]); expect(crashAgain({ medal: 3 }, 0)).toBe(false); expect(crashAgain({ medal: 1, won: 3 }, 0)).toBe(false); });
  test('what the scrap is good for: the cheapest step of the tuning, else a paint, else nothing', () => { const { d } = game(); d.scrap = 10; expect(shop(d)).toBeNull(); d.scrap = 150; expect(shop(d)).toMatchObject({ tab: 'tune', button: 'Engine' }); d.upgrades.rivet = { engine: 1, armour: 0, nitro: 0 }; expect(shop(d)!.button).toBe('Armour'); d.scrap = 100; expect(shop(d)).toMatchObject({ tab: 'a' }); });
  test('nearly: it says by how much', () => {
    const S = [{ id: 2, place: 1, gap: 0, you: false, score: 0 }, { id: 1, place: 2, gap: 0.8, you: true, score: 0 }], { g, d } = game('race-glass', S), m = new Mark(); d.was = 5; d.stats.runs = 20; m.take(g); expect(after(g, result({ place: 2, stars: 2 }), m).big).toMatchObject({ kind: 'retry', line: '0.8 s from the win', event: 'race-glass' }); (S[1] as { gap: number }).gap = 9; expect(after(g, result({ place: 2 }), m).big.line).not.toMatch(/from the win/);
    const r = game('rush'); r.d.was = 5; r.d.stats.runs = 20; expect(after(r.g, result({ mode: 'roam', place: 0, stars: 1, score: 171_000 }), new Mark()).big).toMatchObject({ kind: 'retry', line: '29,000 points from two stars' });
  });
  test('the nearest thing, with what this run brought, and the run that gets it', () => {
    const { g, d } = game('rush'), m = new Mark(); d.was = 9; d.stats.runs = 20; d.level = 9; d.notoriety = levelAt(9) + 50; d.owned.push('pico'); d.tally.traffic = 30; m.take(g); d.tally.traffic = 44; const s = nextStep(g, result({ mode: 'roam', place: 0, stars: 3, score: 1 }), m);
    expect(s).toMatchObject({ kind: 'car', event: 'rush', line: '16 more wrecks: Tusk is yours' }); expect(s.was).toBeCloseTo(0.5); expect(s.now).toBeCloseTo(44 / 60); const n = nextStep(g, result({ unlocked: ['LEVEL 9', 'NEW EVENT: LUMEN DASH'] }), m); expect(n).toMatchObject({ kind: 'new', event: 'race-lumen', label: 'Lumen Dash' });
  });
  test('every step can be started, whatever the save looks like', () => { for (let i = 0; i < 60; i++) { const { g, d } = game('race-glass'); d.stats.runs = i; d.level = 1 + i; d.notoriety = levelAt(1 + i); d.was = i % 3; for (let k = 0; k < i % 14; k++) d.tally[['traffic', 'duels', 'tasks', 'wins', 'repo'][k % 5]] = k * 3; const s = nextStep(g, i % 2 ? result() : null, new Mark()); expect(s.label.length).toBeGreaterThan(2); expect(s.line.length, s.line).toBeLessThan(60); expect(s.event).toBeTruthy(); } });
  test('a word is explained once', () => { const { g } = game(); expect(explain(g, false, 'scrap', 'level')).toMatch(/^Scrap/); expect(explain(g, 'scrap', 'level')).toMatch(/^Fame/); expect(explain(g, 'scrap', 'level')).toBe(''); });
});
