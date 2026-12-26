import { describe, expect, test, vi } from 'vitest';
import { Events } from '../src/core/events';
import { BUZZ, createHaptics, type Buzz } from '../src/core/haptics';
import type { Vehicle } from '../src/core/types';

/** A phone with a stopped clock that writes down every tap. */
const rig = (on = true) => {
  let t = 1000; const taps: [number, string][] = [], events = new Events(), w = { Capacitor: { Plugins: { Haptics: { impact: async (o: { style: string }) => { taps.push([Math.round(t - 1000), o.style[0]]); } } } } }; vi.stubGlobal('window', w);
  const h = createHaptics({ settings: { v: { haptics: on } }, events } as never, () => t), run = (ms: number, each?: () => void) => { for (let i = 0; i < ms / 16; i++) { t += 16; each?.(); h.update(0.016); } }; return { h, taps, run, events };
};
const me = { kind: 'player' } as Vehicle, other = { kind: 'traffic' } as Vehicle, O = { x: 0, y: 0, z: 0 };

describe('vibration', () => {
  test('a wreck is a blow with an aftershock that dies away, a knock is one tap', () => { const a = rig(); a.h.play('wreck'); a.run(600); expect(a.taps.map((x) => x[1]).join('')).toBe('HHML'); expect(a.taps[1][0]).toBeGreaterThanOrEqual(85); const b = rig(); b.h.play('knock'); b.run(300); expect(b.taps).toHaveLength(1); });
  test('harder hits feel harder', () => { const feel = (speed: number) => { const r = rig(); r.events.emit('impact', { a: me, b: other, point: O, normal: O, speed, force: 1, instigator: 1 }); r.run(500); return r.taps; }; expect(feel(1)).toHaveLength(0); expect(feel(5)).toHaveLength(1); expect(feel(14)).toHaveLength(2); expect(feel(40).length).toBeGreaterThan(3); });
  test('somebody else\'s accident is not felt', () => { const r = rig(); r.events.emit('impact', { a: other, b: other, point: O, normal: O, speed: 30, force: 1, instigator: 9 }); r.run(300); expect(r.taps).toHaveLength(0); });
  test('a pile-up does not rattle: ten seconds of small hits stay under eight taps a second, and a big one still gets through', () => { const r = rig(); let n = 0; r.run(10000, () => { if (n++ % 3 === 0) r.h.play('knock'); }); expect(r.taps.length).toBeLessThan(80); const before = r.taps.length; r.run(200); r.h.play('wreck'); expect(r.taps.length).toBe(before + 1); });
  test('a stronger rhythm takes over, a weaker one waits', () => { const r = rig(); r.h.play('first'); r.run(60); r.h.play('knock'); r.run(800); expect(r.taps).toHaveLength(BUZZ.first.length); });
  test('goes on with the rest when somebody already gave the first tap', () => { const r = rig(); r.h.pulse(1, 130); r.h.play('first'); r.run(900); expect(r.taps).toHaveLength(BUZZ.first.length); });
  test('a held drift ticks, and stops when nobody asks any more', () => { const r = rig(); r.run(1500, () => r.h.keep('drift', 1, 120)); const n = r.taps.length; expect(n).toBeGreaterThan(5); expect(n).toBeLessThan(14); r.run(1000); expect(r.taps.length).toBe(n); });
  test('off means off', () => { const r = rig(false); for (const k of Object.keys(BUZZ) as Buzz[]) r.h.play(k); r.h.pulse(1, 100); r.run(1000); expect(r.taps).toHaveLength(0); });
  test('browsers get the whole rhythm in one call', () => { vi.stubGlobal('window', {}); const got: unknown[] = []; vi.stubGlobal('navigator', { vibrate: (x: unknown) => { got.push(x); return true; } }); const h = createHaptics({ settings: { v: { haptics: true } } } as never, () => 5000); h.play('bank'); expect(got).toHaveLength(1); expect((got[0] as number[]).length).toBe(5); vi.unstubAllGlobals(); });
});
