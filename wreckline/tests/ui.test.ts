import { describe, expect, it } from 'vitest';
import { PALETTES, type Palette } from '../src/ui/palette';
import { steerCurve } from '../src/ui/hud/touch';
import { screenRoll } from '../src/ui/hud/tilt';
import { capacitorHaptics } from '../src/core/haptics';
import { clock, commas, ordinal, short } from '../src/ui/dom';
import { step } from '../src/ui/hud/arrow';

// ------------------------------------------------------------------ colour blindness: Machado et al. 2009, full strength, linear RGB
type V = [number, number, number];
const SIM: Record<string, V[]> = {
  none: [[1, 0, 0], [0, 1, 0], [0, 0, 1]],
  protan: [[0.152286, 1.052583, -0.204868], [0.114503, 0.786281, 0.099216], [-0.003882, -0.048116, 1.051998]],
  deutan: [[0.367322, 0.860646, -0.227968], [0.280085, 0.672501, 0.047413], [-0.01182, 0.04294, 0.968881]],
  tritan: [[1.255528, -0.076749, -0.178779], [-0.078411, 0.930809, 0.147602], [0.004733, 0.691367, 0.3039]],
};
const lin = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)) as V;
const oklab = ([r, g, b]: V): V => {
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459078 * b), m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b), s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
};
const seen = (h: string, k: string): V => { const c = lin(h); return oklab(SIM[k].map((r) => Math.min(1, Math.max(0, r[0] * c[0] + r[1] * c[1] + r[2] * c[2]))) as V); };
const CUES = ['boost', 'mayhem', 'bank', 'heat', 'bad'] as const;
const closest = (p: Palette, k: string) => { let m = 9; for (const a of CUES) for (const b of CUES) if (a < b) { const x = seen(p[a], k), y = seen(p[b], k); m = Math.min(m, Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2])); } return m; };

describe('colour-blind palettes', () => {
  it('keep all five cues apart for the people they are made for', () => {
    for (const k of ['none', 'protan', 'deutan']) expect(closest(PALETTES.redgreen, k), k).toBeGreaterThan(0.17);
    for (const k of ['none', 'tritan']) expect(closest(PALETTES.blueyellow, k), k).toBeGreaterThan(0.19);
    for (const k of Object.keys(SIM)) expect(closest(PALETTES.highcontrast, k), k).toBeGreaterThan(0.15);
  });
  it('are a real improvement over the normal set', () => {
    expect(closest(PALETTES.redgreen, 'deutan')).toBeGreaterThan(closest(PALETTES.normal, 'deutan') * 1.4);
    expect(closest(PALETTES.blueyellow, 'tritan')).toBeGreaterThan(closest(PALETTES.normal, 'tritan') * 3);
  });
});

describe('thumb steering', () => {
  it('rests at zero, reaches full lock, and is gentle in the middle', () => {
    expect(steerCurve(0.02)).toBe(0); expect(steerCurve(1)).toBeCloseTo(1); expect(steerCurve(-1)).toBeCloseTo(-1); expect(steerCurve(3)).toBeCloseTo(1);
    expect(steerCurve(0.3)).toBeLessThan(0.2); expect(steerCurve(-0.3)).toBeCloseTo(-steerCurve(0.3));
    let last = 0; for (let x = 0.04; x <= 1; x += 0.02) { const v = steerCurve(x); expect(v).toBeGreaterThan(last); last = v; }
  });
});

describe('tilt steering', () => {
  /** What a phone reports (beta, gamma) when gravity points along d in device axes. */
  const report = (x: number, y: number, z: number): [number, number] => { const l = Math.hypot(x, y, z), b = Math.asin(Math.max(-1, Math.min(1, -y / l))), g = Math.atan2(x / l, -z / l); return [(b * 180) / Math.PI, (g * 180) / Math.PI]; };
  // landscape with angle 90: screen right = device -y, screen up = device +x
  const held = (roll: number, lean: number, angle: 90 | 270) => { const r = (roll * Math.PI) / 180, l = (lean * Math.PI) / 180, sx = Math.sin(r), sy = -Math.cos(r) * Math.cos(l), z = -Math.cos(r) * Math.sin(l); return angle === 90 ? report(sy, -sx, z) : report(-sy, sx, z); };
  it('reads the same turn both ways round and at any lean', () => {
    for (const angle of [90, 270] as const) for (const lean of [5, 30, 60, 80]) for (const roll of [-40, -15, 0, 15, 40]) {
      const [b, g] = held(roll, lean, angle); expect(screenRoll(b, g, angle), `${angle} ${lean} ${roll}`).toBeCloseTo(Math.sin((roll * Math.PI) / 180), 5);
    }
  });
});

describe('numbers on screen', () => {
  it('are written the way people read them', () => {
    expect(commas(0)).toBe('0'); expect(commas(999)).toBe('999'); expect(commas(1234567)).toBe('1,234,567'); expect(commas(-4200)).toBe('-4,200');
    expect(short(9999)).toBe('9,999'); expect(short(12400)).toBe('12.4K'); expect(short(1250000)).toBe('1.25M'); expect(short(20000)).toBe('20K');
    expect(clock(0)).toBe('0:00'); expect(clock(83.4)).toBe('1:23'); expect(clock(9.96, true)).toBe('0:09.9'); expect(clock(-3)).toBe('0:00');
    expect([1, 2, 3, 4, 11, 12, 13, 21, 22].map(ordinal)).toEqual(['ST', 'ND', 'RD', 'TH', 'TH', 'TH', 'TH', 'ST', 'ND']);
  });
});

describe('haptics', () => {
  it('finds the native plugin with and without @capacitor/core, and knows when there is none', async () => {
    const calls: string[] = [], p = { impact: async () => { calls.push('plugin'); } };
    expect(capacitorHaptics(undefined)).toBeNull(); expect(capacitorHaptics({ Plugins: {} })).toBeNull(); expect(capacitorHaptics({ PluginHeaders: [{ name: 'App' }], nativePromise: async () => 0 })).toBeNull();
    await capacitorHaptics({ Plugins: { Haptics: p } })!.impact({ style: 'HEAVY' });
    await capacitorHaptics({ PluginHeaders: [{ name: 'Haptics' }], nativePromise: async (a, b, o) => { calls.push(`${a}.${b}.${(o as { style: string }).style}`); } })!.impact({ style: 'LIGHT' });
    expect(calls).toEqual(['plugin', 'Haptics.impact.LIGHT']);
  });
});

// ------------------------------------------------------------------ races and crashes
import { bearing, distanceText } from '../src/ui/hud/arrow';
import type { Game } from '../src/core/contracts';

describe('the big arrow', () => {
  /** Camera looking along (fx, fz): the third column of its matrix points backwards. */
  const game = (fx: number, fz: number) => ({ gfx: { camera: { matrixWorld: { elements: [0, 0, 0, 0, 0, 1, 0, 0, -fx, 0, -fz, 0, 0, 0, 0, 1] } } }, vehicles: { player: { pos: { x: 100, y: 0, z: 50 } } } }) as unknown as Game;
  const at = (x: number, z: number) => ({ x: 100 + x, y: 0, z: 50 + z });
  it('points the way a compass needle would', () => {
    const north = game(0, -1); expect(bearing(north, at(0, -80))).toBeCloseTo(0); expect(bearing(north, at(80, 0))).toBeCloseTo(Math.PI / 2); expect(bearing(north, at(-80, 0))).toBeCloseTo(-Math.PI / 2); expect(Math.abs(bearing(north, at(0, 80)))).toBeCloseTo(Math.PI);
    const east = game(1, 0); expect(bearing(east, at(80, 0))).toBeCloseTo(0); expect(bearing(east, at(0, 80))).toBeCloseTo(Math.PI / 2); expect(bearing(east, at(0, -80))).toBeCloseTo(-Math.PI / 2);
  });
  it('says distances in steps that do not flicker, in the units of the player', () => {
    expect(distanceText(263, false)).toBe('260 M'); expect(distanceText(998, false)).toBe('1.0 KM'); expect(distanceText(1240, false)).toBe('1.2 KM'); expect(distanceText(100, true)).toBe('110 YD'); expect(distanceText(1609.34, true)).toBe('1.0 MI');
  });
});

// ------------------------------------------------------------------ the first tap counts
import { GUARD, Taps } from '../src/ui/taps';
describe('taps after a screen change', () => {
  it('count at once when the pause screen opens over the drive', () => {
    const t = new Taps(); t.press(1000); t.opened(5000, false); t.press(5050); expect(t.counts).toBe(true);
  });
  it('do not count when the finger was down before the screen opened', () => {
    const t = new Taps(); t.press(4990); t.opened(5000, false); expect(t.counts).toBe(false); t.press(5200); expect(t.counts).toBe(true);
  });
  it('ignore the second half of a double tap between two menus, and nothing later than a quarter of a second', () => {
    const t = new Taps(); t.press(4950); t.opened(5000, true); t.press(5060); expect(t.counts).toBe(false); t.press(5000 + GUARD); expect(t.counts).toBe(true); expect(GUARD).toBe(250);
  });
  it('count at once for a tap somewhere else: it cannot be the second half of the last one', () => {
    const t = new Taps(); t.press(4900, 100, 100); t.opened(5000, true); t.press(5060, 104, 98); expect(t.counts).toBe(false); t.press(5120, 600, 300); expect(t.counts).toBe(true);
    const r = new Taps(); r.press(3000, 700, 330); r.opened(5000, true); r.press(5080, 700, 330); expect(r.counts).toBe(true);   // nobody was hammering
  });
});

describe('the sign before a corner', () => {
  /** Drives at a corner, braking or not, and tells how long each step stood there. */
  const drive = (v: number, brakes: number, vc = 24) => { let d = 320, on = false; const t = [0, 0, 0], dt = 1 / 60, order: number[] = []; while (d > 0) { const s = step(d, v, vc, on); on = s === 1; if (order[order.length - 1] !== s) order.push(s); t[s] += dt; d -= v * dt; if (on) v = Math.max(vc, v - brakes * dt); } return { t, order }; };
  it('shows every step for 0.7 seconds or more at 40, 55 and 70 m/s, braking or not, and does not blink', () => {
    for (const v of [40, 55, 70]) for (const b of [0, 12, 18]) { const { t, order } = drive(v, b); expect(['0,1,2', '0,1,0,2'], `${v} ${b}`).toContain(order.join()); for (const k of t) expect(k, `${v} ${b} ${t.map((q) => q.toFixed(2))}`).toBeGreaterThanOrEqual(0.7); }
  });
  it('never flashes BRAKE for a moment, at any speed', () => {
    for (let v = 10; v < 90; v += 0.5) for (const b of [0, 6, 18]) for (const vc of [18, 24, 34]) { const { t } = drive(v, b, vc); if (t[1] > 0) expect(t[1], `${v} ${b} ${vc}`).toBeGreaterThan(0.24); if (v <= 26) expect(t[1]).toBe(0); }
  });
});
