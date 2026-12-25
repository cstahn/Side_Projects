import { beforeEach, describe, expect, test } from 'vitest';
import type { RunResult } from '../src/core/contracts';
import type { ModeId } from '../src/core/types';
import { createSave, parseSave } from '../src/core/save';
import { DEFS, HERO_IDS } from '../src/vehicle/defs';
import {
  applyRun, buyPaint, buyUpgrade, CARS, carHint, checkUnlocks, deal, EVENTS, eventOpen, newRules, nextRung, opensAt, paintOpen, rungOf, GLOWS, levelAt, levelFor, levelProgress, MAX_LEVEL, MAX_UPGRADE, PAINTS, paintNumbers, paintPrice,
  reward, rewardFor, SCORE_SCALE, selectCar, STOCK, upgradeEffect, UPGRADE_PRICES, upgradePrice,
} from '../src/tasks/economy';

const result = (o: Partial<RunResult> = {}): RunResult => ({ mode: 'race', title: 'T', place: 0, score: 0, bestChain: 0, wrecks: 0, smashes: 0, scrap: 0, notoriety: 0, stars: 0, records: [], unlocked: [], headline: '', ...o });
const MAP = EVENTS.filter((e) => e.mode === 'race'); beforeEach(() => deal(MAP));
/** Plays event after event the way a person would. Returns wall-clock minutes at which each car arrived. */
function career(ppm: (hours: number) => number, stars: (n: number) => number, menu = 0.75): { car: Record<string, number>; any: number; scrap: number; runs: number } {
  const save = createSave(null), car: Record<string, number> = { rivet: 0 }; let min = 0, any = 0, runs = 0, spent = 0;
  while (save.d.owned.length < CARS.length && min < 60 * 40) {
    const open = EVENTS.filter((e) => e.id !== 'roam' && eventOpen(save.d, e.id)), e = open[runs % open.length], len = ({ race: 2.5, arena: 3, pileup: 0.8, roam: 5 } as Record<ModeId, number>)[e.mode], score = Math.round((ppm(min / 60) * len) / SCORE_SCALE[e.mode]);
    const got = applyRun(save, result({ mode: e.mode, score, bestChain: score * SCORE_SCALE[e.mode] * 0.4, wrecks: 3 * len, smashes: 22 * len, stars: e.mode === 'race' ? Math.max(1, stars(runs)) : stars(runs), place: e.mode === 'race' ? 4 - stars(runs) : 0 }), { eventId: e.id, seconds: len * 60 });
    min += len + menu; runs++;
    for (const u of got) { if (u.kind === 'car') car[u.id] = min; if (!any && u.kind !== 'level') any = min; }
    for (const line of ['engine', 'armour', 'nitro'] as const) { const was = save.d.scrap; if (buyUpgrade(save, save.d.car, line)) spent += was - save.d.scrap; }
  }
  return { car, any, scrap: save.d.scrap + spent, runs };
}

describe('levels', () => {
  test('the curve only goes up, each step a little longer, and both directions agree', () => {
    let last = 0; for (let l = 2; l <= MAX_LEVEL; l++) { const step = levelAt(l) - levelAt(l - 1); expect(step).toBeGreaterThan(last); last = step; expect(levelFor(levelAt(l))).toBe(l); expect(levelFor(levelAt(l) - 1)).toBe(l - 1); }
    expect(levelAt(1)).toBe(0); expect(levelFor(1e12)).toBe(MAX_LEVEL); expect(levelProgress(1e12).share).toBe(1); expect(levelProgress(levelAt(5) + 10)).toMatchObject({ level: 5, into: 10 });
  });
  /** As many races as the map has, more of them, fewer of them, renamed: `deal` never needs to know. */
  const races = (n: number, first = 4) => Array.from({ length: n }, (_, i) => ({ id: 'r' + i, name: 'Race ' + i, level: i < first ? 1 : 1 + Math.ceil((i * 27) / n) }));
  const seen = () => { const ids = new Set<string>(); for (let l = 2; l <= MAX_LEVEL; l++) { const r = rungOf(l); if (r) { expect(ids.has(r.kind + r.id), `${l} ${r.id}`).toBe(false); ids.add(r.kind + r.id); } } return ids; };
  test('every level brings exactly one new thing, however many races the map has', () => {
    for (const n of [31, 33, 28, 40]) { deal(races(n)); const ids = seen(); for (const c of CARS) if (c.level > 1) expect(ids.has('car' + c.id)).toBe(true); for (const p of [...PAINTS, ...GLOWS]) if (p.was > 1) expect(p.level).toBeGreaterThan(1); if (n >= 30) expect(ids.size).toBe(MAX_LEVEL - 1); let last = 0; for (let i = 0; i < n; i++) { expect(opensAt('r' + i)).toBeGreaterThanOrEqual(last); last = opensAt('r' + i); } }
    deal(races(31)); expect(rungOf(2)).toMatchObject({ kind: 'car', id: 'pico' }); expect(rungOf(3)).toMatchObject({ kind: 'arena', id: 'arena-bowl' }); expect(rungOf(60)).toMatchObject({ id: 'premium' });
  });
  test('a level whose thing is already yours brings the next one early, and nothing twice', () => {
    deal(races(31)); const s = createSave(null); s.d.owned.push('tusk', 'dunerat'); const names = new Set<string>(); for (let l = 2; l <= MAX_LEVEL; l++) { const next = nextRung(s.d); s.d.notoriety = levelAt(l); const got = checkUnlocks(s).filter((u) => u.kind !== 'level'); if (next) { expect(got.length, `level ${l}`).toBe(1); expect(got[0].name).toBe(next.name); } for (const u of got) { expect(names.has(u.text), u.text).toBe(false); names.add(u.text); } }
    expect(names.size).toBe(MAX_LEVEL - 1 - 2); expect(s.d.owned.length).toBe(CARS.length); for (const e of races(31)) expect(eventOpen(s.d, e.id)).toBe(true); for (const p of PAINTS) expect(paintOpen(s.d, p)).toBe(true);
  });
  test('a save from v0.2 keeps cars, events and paints, never drops a level, and hears about it once', () => {
    deal(races(31)); const old = parseSave(JSON.stringify({ version: 2, notoriety: 33480, level: 10, scrap: 50, car: 'tusk', owned: ['rivet', 'pico', 'tusk'], events: { r30: { stars: 1, best: 5 } }, stats: { runs: 20 } }))!, s = { d: old, touch() {}, flush() {}, reset() {} };
    expect(old).toMatchObject({ was: 10, level: 10, rules: 1 }); const open = races(31).filter((e) => e.level <= 10); for (const e of open) expect(eventOpen(old, e.id), e.id).toBe(true); expect(eventOpen(old, 'r30')).toBe(true); for (const p of PAINTS) if (p.was <= 10) expect(paintOpen(old, p)).toBe(true); expect(eventOpen(old, 'arena-heavy')).toBe(true);
    const n = newRules(s)!; expect(n.level).toBeGreaterThan(12); expect(n.level).toBe(levelFor(33480)); expect(n.scrap).toBeGreaterThan(500); expect(n.events + n.paints + n.cars.length).toBeGreaterThan(4); expect(old.owned).toEqual(expect.arrayContaining(['rivet', 'pico', 'tusk', 'dunerat'])); expect(newRules(s)).toBeNull(); expect(checkUnlocks(s)).toEqual([]);
    const low = parseSave('{"version":2,"notoriety":1000,"level":2}')!; expect(levelFor(low.notoriety)).toBe(2); const top = parseSave('{"version":2,"notoriety":600000,"level":40}')!; expect(levelFor(top.notoriety)).toBe(MAX_LEVEL); expect(parseSave('{"version":2,"notoriety":10,"level":1}')!.rules).toBeUndefined();
  });
  test('a short sprint and a race in the rain come early, each level still opens one thing, and who had the other two open keeps them', () => {
    const L = [...races(29, 5), { id: 'race-lumen', name: 'LUMEN DASH', level: 8 }, { id: 'glass-curtain', name: 'CURTAIN CALL', level: 12, weather: 'rain' }]; deal(L); const ids = seen(); expect(ids.size).toBe(MAX_LEVEL - 1); expect(opensAt('race-lumen')).toBe(4); expect(opensAt('glass-curtain')).toBe(5); expect(rungOf(4)).toMatchObject({ id: 'race-lumen' });
    const gone = L.filter((e) => /^r\d/.test(e.id) && opensAt(e.id) > 5).filter((e) => { const plain = L.map((q) => ({ ...q, id: 'x' + q.id })); deal(plain); const was = opensAt('x' + e.id); deal(L); return was <= 5 && was > 1; }); expect(gone.length).toBe(2);
    const old = createSave(null); old.d.level = 6; old.d.notoriety = levelAt(6) + 5; for (const e of gone) expect(eventOpen(old.d, e.id)).toBe(false); expect(newRules(old)).toBeNull(); for (const e of gone) expect(eventOpen(old.d, e.id), e.id).toBe(true);
    const fresh = createSave(null); newRules(fresh); fresh.d.notoriety = levelAt(6); checkUnlocks(fresh); newRules(fresh); expect(eventOpen(fresh.d, 'race-lumen')).toBe(true); for (const e of gone) expect(eventOpen(fresh.d, e.id), e.id).toBe(false);
  });
  test('a run that was left for another one: the level counts at once, and the next results tell it, once', () => {
    const s = createSave(null), a = result({ mode: 'roam', notoriety: levelAt(2) + 10, scrap: 1 }); expect(applyRun(s, a, { later: true })).toEqual([]); expect(a.unlocked).toEqual([]); expect(s.d.level).toBe(2); expect(s.d.owned).toContain('pico');
    const b = result({ mode: 'roam', notoriety: 10, scrap: 1 }); applyRun(s, b); expect(b.unlocked).toEqual(expect.arrayContaining(['LEVEL 2', 'NEW CAR: PICO'])); const c = result({ mode: 'roam', notoriety: 10, scrap: 1 }); applyRun(s, c); expect(c.unlocked).toEqual([]);
  });
  test('the Bowl shows no chain: what ran there unseen is no record', () => { const s = createSave(null); s.d.stats.bestChain = 100; const r = result({ mode: 'arena', bestChain: 150_000, score: 900 }); applyRun(s, r, { eventId: 'arena-bowl' }); expect(r.records).not.toContain('BEST CHAIN'); expect(s.d.stats.bestChain).toBe(100); });
  test('tables fit the rest of the game', () => { expect(CARS.map((c) => c.id).sort()).toEqual([...HERO_IDS].sort()); for (const c of CARS) { expect(DEFS[c.id].name).toBe(c.name); expect(STOCK[c.id]).toBeTruthy(); } expect(new Set(EVENTS.map((e) => e.id)).size).toBe(EVENTS.length); for (const m of ['race', 'arena', 'pileup', 'roam']) expect(EVENTS.some((e) => e.mode === m && e.level <= 2)).toBe(true); });
});

describe('how long it takes', () => {
  test('newcomer: something new within minutes, the first car within ten', () => { const c = career(() => 7000, () => 0); expect(c.any).toBeLessThan(6); expect(c.car.pico).toBeLessThan(10); });
  test('typical player: all fourteen after two and a half to five hours by levels alone, never more than 45 minutes between two', () => {
    const c = career((h) => 15000 + 9000 * Math.min(h, 4), (n) => (n < 8 ? 1 : 2)); const t = Object.values(c.car).sort((a, b) => a - b); if (process.env.SHOW) console.log(c);
    expect(t.length).toBe(14); expect(t[13] / 60).toBeGreaterThan(2.5); expect(t[13] / 60).toBeLessThan(5); for (let i = 1; i < 14; i++) expect(t[i] - t[i - 1]).toBeLessThan(45);
  });
  test('an expert is faster but does not finish in an hour, a beginner still gets there', () => { const pro = Math.max(...Object.values(career(() => 250000, () => 3).car)), slow = Math.max(...Object.values(career(() => 8000, () => 1).car)); expect(pro).toBeGreaterThan(75); expect(slow / 60).toBeLessThan(12); });
});

describe('a finished run', () => {
  test('pays, records and unlocks, and says so', () => {
    const s = createSave(null), r = result({ score: 90000, bestChain: 40000, wrecks: 9, smashes: 50, stars: 2, place: 1 }), before = s.d.scrap, got = applyRun(s, r, { eventId: 'race-glass', seconds: 150 });
    expect(r.scrap).toBeGreaterThan(200); expect(r.notoriety).toBeGreaterThan(2000); expect(s.d.notoriety).toBe(r.notoriety); expect(s.d.level).toBe(levelFor(r.notoriety)); expect(s.d.level).toBeGreaterThan(1);
    expect(got[0]).toMatchObject({ kind: 'level' }); expect(r.unlocked.filter((u) => /^NEW /.test(u)).length, 'one thing for every level').toBe(s.d.level - 1); expect(r.unlocked).toContain('NEW CAR: PICO'); expect(s.d.scrap).toBeGreaterThan(before + r.scrap); // plus the level gift
    expect(s.d.events['race-glass']).toEqual({ stars: 2, best: 90000, place: 1, time: 150 }); expect(r).toMatchObject({ time: 150, newBest: false }); expect(s.d.stats).toMatchObject({ wrecks: 9, smashes: 50, bestChain: 40000, runs: 1 }); expect(s.d.scrap).toBeGreaterThanOrEqual(UPGRADE_PRICES[0] * 2);
    const r2 = result({ score: 95000, bestChain: 50000, stars: 1, place: 3 }); applyRun(s, r2, { eventId: 'race-glass', seconds: 148.4 }); expect(s.d.events['race-glass']).toEqual({ stars: 2, best: 95000, place: 1, time: 148.4 }); expect(r2).toMatchObject({ time: 148.4, bestTime: 150, newBest: true }); expect(r2.records).toEqual(['BEST CHAIN']); // a race has a best time, not a best score
    const r3 = result({ mode: 'roam', score: 5000 }), r4 = result({ mode: 'roam', score: 6000 }); applyRun(s, r3, { eventId: 'rush' }); applyRun(s, r4, { eventId: 'rush' }); expect(r4.records).toEqual(['BEST SCORE']);
  });
  test('numbers the mode already filled in are kept', () => { const s = createSave(null), r = result({ score: 100, scrap: 7, notoriety: 11 }); applyRun(s, r); expect(r).toMatchObject({ scrap: 7, notoriety: 11 }); expect(s.d.notoriety).toBe(11); });
  test('four times the score pays about twice the notoriety; a long run pays like several short ones', () => {
    const n = (score: number, sec: number) => rewardFor(result({ mode: 'roam', score }), sec).notoriety - 100; expect(n(160000, 150) / n(40000, 150)).toBeCloseTo(2, 2); expect(n(400000, 1500) / n(40000, 150)).toBeCloseTo(10, 1); expect(rewardFor(result({ mode: 'roam' }), 100).notoriety).toBe(0);
  });
  test('in a race the place pays: a clean win beats a wild fourth place by about three to one', () => {
    const pay = (place: number, wrecks: number, score: number) => rewardFor(result({ place, wrecks, score, smashes: wrecks * 5, stars: place === 1 ? 3 : place < 4 ? 2 : 1 }), 90), win = pay(1, 1, 8000), wild = pay(4, 9, 60000), fourth = pay(4, 1, 8000);
    expect(win.scrap / fourth.scrap).toBeGreaterThan(2.7); expect(win.scrap / fourth.scrap).toBeLessThan(3.6); expect(win.scrap).toBeGreaterThan(wild.scrap * 2); expect(win.notoriety, 'coming home pays everybody the same bit').toBeGreaterThan(wild.notoriety * 1.6); for (let p = 2; p < 7; p++) expect(pay(p, 3, 20000).scrap).toBeLessThan(pay(p - 1, 3, 20000).scrap);
  });
  test('a two-star result pays about the same per minute in every mode', () => {
    // a duel: the stars are the wins against this rival and say nothing about coming home
    const lost = rewardFor(result({ place: 2, stars: 0 }), 75), late = rewardFor(result({ place: 2, stars: 1, dnf: true }), 127), race2 = rewardFor(result({ place: 2, stars: 2 }), 75); expect(lost).toEqual(race2); expect(late.scrap).toBe(40); expect(late.notoriety).toBe(250);
    const per = (mode: ModeId, score: number, sec: number) => (rewardFor(result({ mode, score, stars: 2, ...(mode === 'race' ? { place: 2 } : {}) }), sec).notoriety - 100) / (sec / 60), race = per('race', 60000, 150); // goals from src/modes/events.ts
    for (const x of [per('arena', 6000, 180), per('pileup', 180000, 48), per('roam', 180000, 120)]) { expect(x / race).toBeGreaterThan(0.7); expect(x / race).toBeLessThan(1.5); }
  });
  test('odd numbers do no harm', () => { const s = createSave(null); applyRun(s, result({ score: NaN, bestChain: NaN, stars: 9 }), { eventId: 'x' }); expect(Number.isFinite(s.d.notoriety)).toBe(true); expect(Number.isFinite(s.d.scrap)).toBe(true); expect(s.d.events.x).toMatchObject({ stars: 3, best: 0 }); });
});

describe('cars, paint, upgrades', () => {
  test('secret cars open early for explorers and perfectionists', () => {
    const s = createSave(null); expect(carHint(s.d, 'pico')).toBe('Reach level 2'); expect(carHint(s.d, 'rivet')).toBe(''); expect(carHint(s.d, 'lastsupper')).toContain('0 so far');
    for (let i = 0; i < 45; i++) s.d.found.push('b' + i); expect(checkUnlocks(s).map((u) => u.text)).toEqual(['NEW CAR: LAST SUPPER']); for (let i = 0; i < 12; i++) s.d.events['e' + i] = { stars: 3, best: 1 }; expect(checkUnlocks(s).map((u) => u.id)).toEqual(['switchblade']); expect(checkUnlocks(s)).toEqual([]);
  });
  test('rewards outside runs unlock too', () => { const s = createSave(null); expect(reward(s, 50, levelAt(3)).some((u) => u.id === 'pico')).toBe(true); expect(selectCar(s, 'pico')).toBe(true); expect(selectCar(s, 'vesper')).toBe(false); expect(s.d.car).toBe('pico'); });
  test('upgrades cost more each time, stop at the top, and stay modest', () => {
    const s = createSave(null); s.d.scrap = 1e5; let paid = 0; for (let i = 0; i < 9; i++) { const was = s.d.scrap; if (buyUpgrade(s, 'rivet', 'engine')) paid += was - s.d.scrap; } expect(paid).toBe(UPGRADE_PRICES.reduce((a, b) => a + b)); expect(s.d.upgrades.rivet).toEqual({ engine: MAX_UPGRADE, armour: 0, nitro: 0 }); expect(upgradePrice(MAX_UPGRADE)).toBeNull();
    expect(upgradeEffect()).toEqual({ engine: 1, armour: 1, nitro: 1 }); expect(upgradeEffect(s.d.upgrades.rivet).engine).toBeCloseTo(1.1); expect(buyUpgrade(s, 'vesper', 'engine')).toBe(false); s.d.scrap = 10; expect(buyUpgrade(s, 'rivet', 'nitro')).toBe(false); expect(s.d.scrap).toBe(10);
  });
  test('paint: stock is free, others cost once, locked and unaffordable ones are refused', () => {
    const s = createSave(null); s.d.scrap = 70; expect(paintPrice(s.d, 'rivet', 'a', 'exit')).toBe(0); expect(buyPaint(s, 'rivet', 'a', 'pool')).toBe(true); expect(s.d.scrap).toBe(10); expect(paintPrice(s.d, 'rivet', 'a', 'pool')).toBe(0); expect(buyPaint(s, 'rivet', 'a', 'stop')).toBe(false);
    s.d.scrap = 9999; expect(buyPaint(s, 'rivet', 'a', 'trophy')).toBe(false); expect(buyPaint(s, 'pico', 'a', 'stop')).toBe(false); expect(buyPaint(s, 'rivet', 'glow', 'none')).toBe(true); expect(paintNumbers(s.d, 'rivet')).toEqual({ paint: 0x13688f, paint2: 0xd9d5cb, glow: 0 });
  });
});

test('a car sprayed in v0.1 wears today\'s colour of the same name, prizes and rivals\' colours too, and no neon it never asked for', () => {
  const old = (car: string, a: string, b: string, glow: string) => paintNumbers({ paint: { [car]: { a, b, glow } } } as never, car);
  expect(old('rivet', '#c8102a', '#f2d7a0', '#29e0ff')).toEqual({ paint: 0x8a0c1c, paint2: 0xcdb98c, glow: 0 });
  expect(old('tusk', '#6a3fb0', '#f4e9ff', '#b07bff')).toEqual({ paint: 0x3b2a5c, paint2: 0xcfcad2, glow: 0xb07bff });
  expect(old('rivet', '#a8200f', '#d9d5cb', '#29e0ff').glow, 'bought today: it stays').toBe(0x29e0ff);
});
