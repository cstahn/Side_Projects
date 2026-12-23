import { clamp, clamp01, lerp } from '../core/math';
import type { V3 } from '../core/types';

/** name, place, volume, rate, delay, tone (0 dull .. 1 open) */
export type Shot = (name: string, pos: V3 | null, vol: number, rate: number, delay?: number, tone?: number) => void;

/** One collision, however many reports the game sent about it. */
export interface Blow { x: number; y: number; z: number; /** 0 a tap .. 1 the end of a car */ force: number; /** The player is in it. */ me: boolean; /** The player set it off, or it is the show of a crash run. */ his: boolean; /** Wall or ground instead of a car. */ wall: boolean; /** Heaviest mass in kg. */ mass: number; wreck: boolean; glass: number; metal: number; /** The player is at the wheel of a car that still runs. */ drives: boolean; /** How much of it the ears notice, 0 = too far away. */ near: number }

/** Loudness of a blow: a tap is up to 20 dB under the worst crash. Without that distance nothing is ever big. The middle is lifted a little, because that is where most honest crashes are. */
export const loudness = (force: number): number => { const f = clamp01(force); return Math.pow(10, -1 + f + 0.9 * f * f * (1 - f)); };
/** Closing speed in m/s to force. Traffic taps at 5, a head-on at motorway speed is 60 and more. */
export const forceOf = (speed: number): number => clamp01(Math.pow(clamp01((speed - 1.2) / 46), 0.62));

const NEAR = 9, SAME = 0.15, LISTS = 14;

/**
 * Builds every crash out of layers: a thud you feel, a body, crumpling metal, glass, a second slam, bits landing. How many of them there are, how loud,
 * how open and how low depends on the force and the weight; which recording, how it is tuned and when it comes in changes every time.
 * The game often reports one collision five times in the same step (impact, wreck, glass, two loose parts): that is one blow.
 */
export class Hits {
  private now: Blow[] = []; private n = 0; private past: { x: number; z: number; t: number; force: number; /** Did the player hear his own car in it? */ me: boolean }[] = []; private k = 0; private t = 0; /** How much has been crashing in the last second: ears get used to a pile-up. */ private din = 0; private dinT = 0;
  /** Smashed things started in this step, so that a kiosk is not eleven sounds at the same instant. */ private smashed = 0; private smashT = -1; private litter = 0; private litterT = 0;
  constructor(private shot: Shot, private rnd: () => number = Math.random) { for (let i = 0; i < LISTS; i++) { this.now.push({ x: 0, y: 0, z: 0, force: 0, me: false, his: false, wall: false, mass: 0, wreck: false, glass: 0, metal: 0, drives: false, near: 0 }); this.past.push({ x: 0, z: 0, t: -9, force: 0, me: false }); } }

  /** Report a blow (or more about one already reported in this step). */
  add(pos: V3, force: number, o: { me?: boolean; his?: boolean; wall?: boolean; mass?: number; wreck?: boolean; glass?: number; metal?: number; drives?: boolean; near?: number } = {}): void {
    let b: Blow | null = null; for (let i = 0; i < this.n; i++) { const q = this.now[i]; if (Math.abs(q.x - pos.x) + Math.abs(q.z - pos.z) < NEAR) { b = q; break; } }
    if (!b) { if (this.n >= LISTS) return; b = this.now[this.n++]; b.x = pos.x; b.y = pos.y; b.z = pos.z; b.force = 0; b.me = b.his = b.wall = b.wreck = b.drives = false; b.mass = b.glass = b.metal = b.near = 0; }
    if (force > b.force) { b.force = force; b.x = pos.x; b.y = pos.y; b.z = pos.z; if (!b.me) b.wall = !!o.wall; }
    b.me ||= !!o.me; b.drives ||= !!o.drives; b.near = Math.max(b.near, o.near ?? 1); b.his ||= !!o.his; b.wreck ||= !!o.wreck; b.mass = Math.max(b.mass, o.mass ?? 0); b.glass = Math.max(b.glass, o.glass ?? 0); b.metal = Math.max(b.metal, o.metal ?? 0);
  }
  /** Things breaking in the same instant come one after another within an eighth of a second, each a little quieter. Somebody who ploughs through a whole street hears less of every lamp post, and some not at all (vol 0). near = 0: too far away to count. */
  spread(near = 1): { delay: number; vol: number } {
    if (near <= 0) return { delay: 0, vol: 1 };
    this.litter *= Math.exp(-(this.t - this.litterT) / 0.9); this.litterT = this.t; const busy = clamp01((this.litter - 1) / 6); this.litter += near; if (this.t !== this.smashT) { this.smashT = this.t; this.smashed = 0; } const i = this.smashed++;
    return { delay: i === 0 ? 0 : Math.min(0.16, i * 0.028 + this.rnd() * 0.025), vol: this.rnd() < busy * 0.5 ? 0 : Math.max(0.35, 1 - i * 0.14) * (1 - 0.5 * busy) };
  }

  /** Once per frame: play what was collected. time in real seconds. */
  flush(time: number): void { this.t = time; for (let i = 0; i < this.n; i++) this.play(this.now[i], time); this.n = 0; }

  private play(b: Blow, t: number): void {
    const { shot, rnd } = this, f = b.force, p: V3 = { x: b.x, y: b.y, z: b.z }; let echo = 0; // a car grinding along another one hits it ten times a second: only the first one is a crash. But what a rival did beside you is no reason to swallow your own hit
    for (const q of this.past) if ((q.me || !b.drives) && t - q.t < SAME && Math.abs(q.x - b.x) + Math.abs(q.z - b.z) < NEAR * 1.4) echo = Math.max(echo, q.force);
    const again = echo > 0 && f < echo * 1.12 && !b.wreck, q = this.past[this.k]; if (!again) { q.x = b.x; q.z = b.z; q.t = t; q.force = f; q.me = b.me; this.k = (this.k + 1) % LISTS; }
    const loud = loudness(f) * (b.me ? 1 : b.his ? 0.85 : 0.5), /* eight rivals ramming each other are the backdrop, your own crashes are the play */ heavy = clamp01((b.mass - 1200) / 9000), low = lerp(1.1, 0.72, Math.sqrt(heavy)), v = (x: number): number => x * (0.92 + rnd() * 0.16), tune = (a: number): number => low * (1 - a + rnd() * 2 * a), tone = clamp(0.35 + f * 1.1, 0.35, 1);
    // In the middle of a pile-up only a really hard blow still counts as one. The rest is grit, and most of it is dropped: silence between the big ones is what makes them big.
    this.din *= Math.exp(-(t - this.dinT) / 0.9); this.dinT = t; const din = clamp01(this.din / 2) * (b.drives ? 0.4 : 1) /* what you steer into something is always heard */, small = f < 0.16 + 0.55 * din && !(b.wreck && b.me); this.din += f * f * b.near;
    if (small && din > 0.25) { if (f > 0.1 + 0.35 * din && !again) shot(f > 0.34 ? 'crunch' : 'crash_small', p, v(loud * (0.75 - 0.4 * din)), tune(0.16), rnd() * 0.06, tone * 0.8); return; }
    if (again) { if (f > 0.12) shot(f > 0.4 ? 'crunch' : 'crash_small', p, v(loud * 0.5), tune(0.16), rnd() * 0.03, tone); if (b.glass > 0.3) shot('glass', p, loud * 0.4, tune(0.1), 0.03); return; }
    // the body: which recording depends on the force, with a soft edge, so that two similar hits may be different sounds
    const e = f + (rnd() - 0.5) * 0.08; shot(e < 0.28 ? 'crash_small' : e < 0.62 ? 'crash_med' : 'crash_big', p, v(loud), tune(0.07), 0, tone);
    if (f > 0.1) shot('thud', p, v(loud * lerp(0.75, 1.1, f) * (b.me ? 1 : 0.7)), lerp(1.3, 0.86, f) * tune(0.08), 0, 1);
    const room = (k: number): boolean => rnd() >= din * k; // and it is built from fewer parts
    if (f > 0.22 && room(0.6)) shot('crunch', p, v(loud * 0.7), tune(0.14), 0.006 + rnd() * 0.03, tone);
    if (b.wall && f > 0.15) shot('concrete', p, v(loud * 0.55), tune(0.1), rnd() * 0.02, tone);
    const g = Math.max(b.glass, f > 0.5 ? (f - 0.35) * 0.9 : 0); if (g > 0.12 && room(0.4)) shot(g > 0.55 ? 'glass_big' : 'glass', p, v(Math.max(loud, 0.25) * lerp(0.5, 0.95, g)), tune(0.08), 0.015 + rnd() * 0.05);
    if (f > 0.6 && room(0.9)) shot('crash_med', p, v(loud * 0.42), tune(0.14) * 0.9, 0.14 + rnd() * 0.12, 0.8);                                     // it does not stop at the first touch
    if ((b.metal > 0 || f > 0.35) && room(0.8)) shot('sign_clang', p, v(Math.max(loud, 0.2) * 0.4), tune(0.2) * 0.95, 0.07 + rnd() * 0.12);
    if (f > 0.4 && room(0.7)) shot('debris', p, v(loud * 0.62), tune(0.12), 0.3 + rnd() * 0.35);
    if (b.wreck) { if (rnd() < 0.35) shot('tyre_pop', p, v(0.7), tune(0.05), 0.1 + rnd() * 0.15); if (f > 0.7 && room(0.9)) shot('debris', p, v(loud * 0.45), tune(0.18) * 0.85, 0.85 + rnd() * 0.5); if (heavy > 0.3) shot('collapse', p, v(0.55 * loud), 1.25, 0.05); }
    if (f > 0.12 && rnd() < 0.7) shot('spark', p, clamp01(f + 0.2), 0.85 + rnd() * 0.3, rnd() * 0.05);
  }
  reset(): void { this.n = 0; this.din = this.litter = 0; for (const q of this.past) q.t = -9; }
}
