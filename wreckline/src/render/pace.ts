/**
 * Decides how sharp the picture may be, from nothing but the time between frames.
 *
 * Two different things make frames slow. Too much work: fewer pixels help. A limit set by the phone (Low Power Mode shows web pages at
 * 30 pictures a second): fewer pixels do nothing. So at a steady 30 it makes ONE short trial with far fewer pixels. If that changes nothing,
 * the picture goes back to what it was and 30 is accepted as normal. Quality also climbs back step by step when there is room again.
 */
export type Quality = 'low' | 'medium' | 'high' | 'ultra';
const LIMIT = 1000 / 30, FULL = 1000 / 60, STEPS: readonly Quality[] = ['low', 'medium', 'high', 'ultra'];

/** Q = the steps this machine knows. Phones know three. */
export class Pace<Q extends Quality = 'low' | 'medium' | 'high'> {
  quality = 'high' as Q; scale = 1; /** The best step this machine may try: 'ultra' on computers only. */ top = 'high' as Q;
  /** Milliseconds per frame that count as "on time" now. */ target = FULL;
  private avg = FULL; private spread = 0; private slow = 0; private fast = 0; private wait = 12; private sinceUp = 1e9; private easy = 0;
  private trial: { t: number; quality: Q; scale: number } | null = null;

  /** ms = real time since the last frame. Returns true when quality or scale changed. */
  step(ms: number): boolean {
    if (!(ms > 0) || ms > 120) return false;                       // a pause or a loading hitch says nothing about speed
    const dt = ms / 1000, k = 1 - Math.exp(-3 * dt); this.avg += (ms - this.avg) * k; this.spread += (Math.abs(ms - this.avg) - this.spread) * k; this.sinceUp += dt;
    if (this.trial) {
      if ((this.trial.t += dt) < 1.6) return false; const was = this.trial; this.trial = null; this.slow = this.fast = 0;
      if (this.avg > LIMIT * .92) { this.target = LIMIT; this.quality = was.quality; this.scale = was.scale; } else this.scale = Math.max(.7, was.scale - .2); return true;
    }
    if (this.target > FULL) { this.easy = this.avg < LIMIT * .75 ? this.easy + dt : 0; if (this.easy > 1) { this.target = FULL; this.easy = this.slow = this.fast = 0; } } // the limit is gone
    this.slow = this.avg > this.target * 1.125 ? this.slow + dt : 0; this.fast = this.avg < this.target * 1.045 ? this.fast + dt : 0;
    if (this.slow > 1.5) {
      this.slow = 0; if (this.sinceUp < 10) this.wait = Math.min(120, this.wait * 2); this.sinceUp = 1e9; // the last step up was too much: wait longer before the next
      if (this.target < LIMIT && Math.abs(this.avg - LIMIT) < 1.7 && this.spread < 2.2) { this.trial = { t: 0, quality: this.quality, scale: this.scale }; if (this.scale > .61) { this.scale = .6; return true; } if (this.quality !== 'low') { this.quality = 'low' as Q; return true; } return false; }
      if (this.scale > .62) this.scale = Math.max(.6, this.scale - .1); else if (this.quality !== 'low') { this.quality = STEPS[STEPS.indexOf(this.quality) - 1] as Q; this.scale = .85; } else return false; return true;
    }
    if (this.fast > this.wait) {
      this.fast = 0; if (this.scale < 1) this.scale = Math.min(1, this.scale + .1); else if (STEPS.indexOf(this.quality) < STEPS.indexOf(this.top)) { this.quality = STEPS[STEPS.indexOf(this.quality) + 1] as Q; this.scale = .8; } else return false; this.sinceUp = 0; return true;
    }
    return false;
  }
}
