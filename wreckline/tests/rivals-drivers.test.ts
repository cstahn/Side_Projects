import { describe, expect, test } from 'vitest';
import { Events } from '../src/core/events';
import { Rng } from '../src/core/rng';
import type { Game } from '../src/core/contracts';
import { DEFS } from '../src/vehicle/defs';
import { DRIVERS, driverOf, RIVAL_KEYS, type RivalKey } from '../src/rivals/drivers';
import { GrudgeBook } from '../src/rivals/grudge';
import { Voices } from '../src/rivals/voice';

const book = (k: RivalKey) => new GrudgeBook(DRIVERS[k].grudge), wait = (b: GrudgeBook, s: number) => { for (let i = 0; i < s * 60; i++) b.tick(1 / 60); };
describe('grudges follow the design sheet', () => {
  test('Nana is polite once, then merciless until it is paid back', () => { const b = book('nana'); expect(b.wronged(1, 0, 0.8, false)).toBe(false); expect(b.anger(1)).toBe(0); expect(b.wronged(1, 5, 0.8, false)).toBe(true); expect(b.anger(1)).toBe(1); wait(b, 120); expect(b.anger(1)).toBe(1); b.paid(1, false); expect(b.anger(1)).toBe(0); });
  test('Dex forgets within half a minute', () => { const b = book('dex'); b.wronged(1, 0, 1.5, false); expect(b.anger(1)).toBeGreaterThan(0.5); wait(b, 25); expect(b.anger(1)).toBe(0); });
  test('Moose remembers for the whole event, even after getting even once', () => { const b = book('moose'); b.wronged(1, 0, 1.2, false); const h = b.heat(1); wait(b, 300); expect(b.heat(1)).toBe(h); b.paid(1, false); expect(b.heat(1)).toBeCloseTo(h / 2, 5); });
  test('Prudence needs three hits, and one long shove is one hit', () => { const b = book('prudence'); for (let i = 0; i < 8; i++) b.wronged(1, i * 0.1, 0.6, false); expect(b.anger(1)).toBe(0); b.wronged(1, 5, 0.6, false); expect(b.anger(1)).toBe(0); expect(b.wronged(1, 9, 0.6, false)).toBe(true); expect(b.anger(1)).toBe(1); });
  test('Kid Static forgets at once', () => { const b = book('kid'); b.wronged(1, 0, 2, false); wait(b, 3); expect(b.anger(1)).toBe(0); expect(b.heat(1)).toBeLessThan(0.25); });
  test('The Accountant charges by the amount', () => { const a = book('accountant'), b = book('accountant'); a.wronged(1, 0, 0.5, false, 0.05); b.wronged(1, 0, 0.5, false, 0.45); expect(b.heat(1)).toBeGreaterThan(a.heat(1) * 2); expect(a.anger(1)).toBe(0); expect(b.anger(1)).toBeGreaterThan(0.4); });
  test('grudges are per victim', () => { const b = book('moose'); b.wronged(3, 0, 2, false); expect(b.anger(1)).toBe(0); expect(b.worst()!.id).toBe(3); });
});

describe('the cast', () => {
  test('six drivers with their own car, colour and tag', () => { const D = RIVAL_KEYS.map((k) => DRIVERS[k]); expect(D.length).toBe(6); for (const f of ['car', 'color', 'tag', 'name'] as const) expect(new Set(D.map((d) => d[f])).size).toBe(6); for (const d of D) { expect(DEFS[d.car]).toBeTruthy(); expect(driverOf(d.name)).toBe(d); } });
  test('every line is short, clean and theirs alone', () => {
    const all: string[] = []; for (const k of RIVAL_KEYS) for (const L of Object.values(DRIVERS[k].says)) for (const s of L!) { all.push(s); expect(s.length, s).toBeLessThanOrEqual(58); expect(s, s).not.toMatch(/\b(damn|hell|kill|die|dead|blood|idiot|stupid|beer|drunk|bet \$|gun)\b/i); } expect(new Set(all).size).toBe(all.length); expect(all.length).toBeGreaterThan(110);
    for (const k of RIVAL_KEYS) for (const s of ['start', 'gotHit', 'grudge', 'revenge', 'oops', 'wrecked', 'win', 'lose', 'challenge', 'beaten', 'unbeaten'] as const) expect(DRIVERS[k].says[s]?.length, `${k} ${s}`).toBeGreaterThan(0);
  });
  test('voices take turns, never repeat straight away, and do not shout from the other side of town', () => {
    const events = new Events(), said: string[] = []; events.on('toast', (t) => said.push(t.sub!)); const v = new Voices({ events, rng: new Rng(3) } as unknown as Game), tick = (s: number) => { for (let i = 0; i < s * 60; i++) v.tick(1 / 60); };
    expect(v.say(DRIVERS.moose, 'gotHit', 10)).toBe(true); expect(v.say(DRIVERS.dex, 'gotHit', 10)).toBe(false); tick(4); expect(v.say(DRIVERS.dex, 'gotHit', 400)).toBe(false); expect(v.say(DRIVERS.dex, 'gotHit', 10)).toBe(true);
    said.length = 0; for (let i = 0; i < 30; i++) { tick(12); v.say(DRIVERS.kid, 'trick', 5); } /* round 5: no line twice in one event, so somebody who has said everything is quiet */ expect(said.length).toBeGreaterThan(3); expect(new Set(said).size).toBe(said.length); expect(v.feed.length).toBeLessThanOrEqual(12);
  });
});
