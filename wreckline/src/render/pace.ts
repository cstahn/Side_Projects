/**
 * Decides how sharp the picture may be, from nothing but the time between frames.
 *
 * Two different things make frames slow. Too much work: fewer pixels help. A limit set by the phone (Low Power Mode shows web pages at
 * 30 pictures a second): fewer pixels do nothing. So at a steady 30 it makes ONE short trial with far fewer pixels. If that changes nothing,
 * the picture goes back to what it was and 30 is accepted as normal. The trial keeps the quality step: the picture gets softer for a second and nothing in it changes.
 * Quality also climbs back step by step when there is room again.
 */
export type Quality = 'low' | 'medium' | 'high' | 'ultra';
const LIMIT = 1000 / 30, FULL = 1000 / 60, STEPS: readonly Quality[] = ['low', 'medium', 'high', 'ultra'];
/**
 * How sharp the trial is: so soft that it costs about 40 % of the picture before it, because only then a phone that needs 33 ms gets below 16.7 and the answer is clear, but no softer
 * (at the first step of a phone, high .80, that is .40). FIXED = what a step costs without any dots, compared with what all the dots cost at scale 1 (counted for v0.2).
 */
export const TRIAL_SECS = 1.2, FIXED: Record<Quality, number> = { low: .53, medium: .29, high: .18, ultra: .18 };
export const trialScale = (q: Quality, s: number): number => Math.min(.45, Math.max(.25, Math.sqrt(Math.max(0, .415 * s * s - .585 * FIXED[q]))));

/** Q = the steps this machine knows. Phones know three. */
export class Pace<Q extends Quality = 'low' | 'medium' | 'high'> {
  quality = 'high' as Q; scale = 1; /** The best step this machine may try: 'ultra' on computers only. */ top = 'high' as Q;
  /** Milliseconds per frame that count as "on time" now. */ target = FULL; /** Seconds since the last change. After a minute it is worth remembering for the next start (gfx.ts). */ held = 0;
  private avg = FULL; private spread = 0; private slow = 0; private fast = 0; private sinceUp = 1e9; private easy = 0; private hangs = 0; /** For so many seconds it is known that fewer pixels do help: no more trials. */ private helps = 0;
  /** The lowest step that was too much, for how long nobody tries it again, and how long next time. */ private lid = { rung: 1e9, left: 0, next: 45 };
  private trial: { t: number; quality: Q; scale: number } | null = null; /** Is this picture softer only to find something out? */ get trying(): boolean { return !!this.trial; }
  private rung(q = this.quality, s = this.scale): number { return STEPS.indexOf(q) * 10 + s; }
  /** One step down. False = this is the bottom. */
  private down(): boolean {
    const r = this.rung(); if (this.lid.left <= 0 || r <= this.lid.rung + .01) { this.lid.next = this.sinceUp < 20 ? Math.min(900, this.lid.next * 2) : this.lid.next; this.lid.rung = r; this.lid.left = this.lid.next; } this.sinceUp = 1e9;
    if (this.scale > .72) this.scale = Math.max(.6, this.scale - .1); else if (this.quality !== 'low') { this.quality = STEPS[STEPS.indexOf(this.quality) - 1] as Q; this.scale = this.quality === 'low' ? .9 : .75; } else if (this.scale > .62) this.scale = Math.max(.6, this.scale - .1); else return false; return true;
  }

  /** ms = real time since the last frame. Returns true when quality or scale changed. */
  step(ms: number): boolean {
    if (!(ms > 0)) return false; if (ms > 120) { if (++this.hangs < 4) return false; /* a pause or a loading hitch says nothing about speed; four in a row do */ ms = 120; } else this.hangs = 0;
    const dt = ms / 1000, k = 1 - Math.exp(-3 * dt); this.avg += (ms - this.avg) * k; this.spread += (Math.abs(ms - this.avg) - this.spread) * k; this.sinceUp += dt; this.held += dt; this.helps -= dt; if (this.lid.left > 0 && (this.lid.left -= dt) <= 0) this.lid.rung = 1e9;
    const done = (): true => { this.slow = this.fast = 0; this.held = 0; return true; };
    if (this.trial) {
      if ((this.trial.t += dt) < TRIAL_SECS) return false; const was = this.trial; this.trial = null; this.quality = was.quality; this.scale = was.scale;
      if (this.avg > LIMIT * .92) this.target = LIMIT; else { this.helps = 120; this.down(); this.down(); } return done();
    }
    if (this.target > FULL) { this.easy = this.avg < LIMIT * .75 ? this.easy + dt : 0; if (this.easy > 1) { this.target = FULL; this.easy = this.slow = this.fast = 0; } } // the limit is gone
    this.slow = this.avg > this.target * 1.125 ? this.slow + dt : 0; this.fast = this.avg < this.target * 1.045 ? this.fast + dt : 0;
    if (this.slow > 1.5) {
      this.slow = 0; if (this.helps <= 0 && this.target < LIMIT && Math.abs(this.avg - LIMIT) < 1.7 && this.spread < 2.2 && this.rung() > .61) { this.trial = { t: 0, quality: this.quality, scale: this.scale }; this.scale = trialScale(this.quality, this.scale); return done(); }
      return this.down() ? done() : false;
    }
    if (this.fast > 12) {
      this.fast = 0; let q = this.quality, s = this.scale; if (s < 1) s = Math.min(1, s + .1); else if (STEPS.indexOf(q) < STEPS.indexOf(this.top)) { q = STEPS[STEPS.indexOf(q) + 1] as Q; s = .8; } else return false;
      if (this.rung(q, s) > this.lid.rung - .01) return false; this.quality = q; this.scale = s; this.sinceUp = 0; return done();
    }
    return false;
  }
}
