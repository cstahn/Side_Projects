import type { ISettings } from '../core/contracts';

/**
 * Slow motion. Anyone may ask for it; the slowest request wins and game.ts reads `scale` once per frame.
 * It runs on real time, drops in fast (a hit should feel like a hit) and eases back out.
 */
export class TimeWarp {
  /** Multiply game time by this. 1 = normal. */
  scale = 1;
  /** Seconds of real time spent below 1 since the last reset. */
  total = 0;
  private a = { to: 1, hold: 0, ease: 0, t: 0, from: 1, on: false };
  private fast = { scale: 1, left: 0 };
  constructor(private settings: Pick<ISettings, 'v'>) {}

  /** The other way round: time runs `scale` times as fast for so many seconds of real time (the rest of a crash after FINISH). Whoever asks for slow motion meanwhile does not get it. */
  rush(scale: number, seconds: number): void { this.fast.scale = Math.max(1, scale); this.fast.left = seconds; this.a.on = false; }

  request(scale: number, seconds: number, ease = 0.35): void {
    if (!this.settings.v.slowmo || seconds <= 0 || this.fast.left > 0) return;
    scale = Math.min(1, Math.max(0.05, scale)); const a = this.a, left = a.on ? a.hold - a.t : 0;
    if (a.on && left > 0 && a.to <= scale) { a.hold = Math.max(a.hold, a.t + seconds); a.ease = Math.max(a.ease, ease); return; } // already slower: only make it last
    a.on = true; a.to = scale; a.hold = seconds; a.ease = Math.max(0.01, ease); a.t = 0; a.from = this.scale;
  }
  cancel(): void { this.a.on = false; this.fast.left = 0; this.scale = 1; }
  update(realDt: number): number {
    const f = this.fast; if (f.left > 0) { f.left -= realDt; return (this.scale += (f.scale - this.scale) * Math.min(1, realDt * 9)); }
    const a = this.a; if (!this.settings.v.slowmo) { a.on = false; return (this.scale = 1); }
    if (!a.on) return (this.scale = 1);
    a.t += realDt; const IN = 0.05;
    if (a.t < IN) this.scale = a.from + (a.to - a.from) * (a.t / IN);
    else if (a.t < a.hold) this.scale = a.to;
    else { const k = (a.t - a.hold) / a.ease; if (k >= 1) { a.on = false; this.scale = 1; } else this.scale = a.to + (1 - a.to) * k * k * (3 - 2 * k); }
    if (this.scale < 0.98) this.total += realDt;
    return this.scale;
  }
}
