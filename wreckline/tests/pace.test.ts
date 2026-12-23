import { describe, expect, test } from 'vitest';
import { Pace } from '../src/render/pace';

/** Plays a phone: time of one frame from how many pixels it has to fill. cost = ms at full quality and scale. */
const COST = { low: .45, medium: .7, high: 1 } as const;
function phone(cost: number, cap = 16.67) { const p = new Pace(), log: string[] = []; let changes = 0; const run = (secs: number, c = cost, k = cap): void => { for (let t = 0; t < secs;) { const need = c * COST[p.quality] * (.25 + .75 * p.scale * p.scale), ms = Math.max(k, need); if (p.step(ms)) { changes++; log.push(`${t.toFixed(1)} ${p.quality} ${p.scale.toFixed(2)}`); } t += ms / 1000; } }; return { p, run, log, get changes() { return changes; } }; }

describe('picture sharpness', () => {
  test('a phone that keeps up is left alone', () => { const f = phone(9); f.run(120); expect(f.changes).toBe(0); });
  test('Low Power Mode (steady 30) ends at full quality after one short trial', () => { const f = phone(9, 33.33); f.run(20); expect(f.p.quality).toBe('high'); expect(f.p.scale).toBe(1); expect(f.p.target).toBeGreaterThan(30); expect(f.changes).toBe(2); f.run(120); expect(f.changes).toBe(2); });
  test('back from Low Power Mode, 60 is the goal again', () => { const f = phone(9, 33.33); f.run(20); f.run(20, 9, 16.67); expect(f.p.target).toBeLessThan(17); expect(f.p.quality).toBe('high'); f.run(10, 24, 16.67); expect(f.p.scale).toBeLessThan(1); });
  test('a slow phone gives up pixels until it keeps up', () => { const f = phone(29); f.run(60); expect(Math.max(16.67, 29 * COST[f.p.quality] * (.25 + .75 * f.p.scale ** 2))).toBeLessThan(18.8); });
  test('a phone that really needs 33 ms is helped, not mistaken for a limit', () => { const f = phone(33.33); f.run(40); expect(f.p.target).toBeLessThan(17); expect(f.p.scale * COST[f.p.quality]).toBeLessThan(1); });
  test('a hot minute does not cost the quality for ever', () => { const f = phone(9); f.run(30, 60); expect(f.p.quality).not.toBe('high'); f.run(200, 9); expect(f.p.quality).toBe('high'); expect(f.p.scale).toBe(1); });
  test('at the edge it does not swing up and down all the time', () => { const f = phone(21); f.run(60); const a = f.changes; f.run(300); expect(f.changes - a).toBeLessThan(14); });
  test('a hitch or a pause changes nothing', () => { const p = new Pace(); for (let i = 0; i < 600; i++) expect(p.step(i % 60 ? 16.67 : 900)).toBe(false); });
});
