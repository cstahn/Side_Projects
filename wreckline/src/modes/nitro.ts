/** BURNOUT START: hold DRIFT while the lights count, the needle reaches the green exactly at GO, let go then. Holding from the first second is enough. Shots and slipstream live in the car (src/vehicle/sim.ts). */
export type Start = 'none' | 'perfect' | 'good' | 'early';
/** lo..hi = green part of the rev counter. rise / fall per second. late = seconds after GO in which letting go still counts. */
export const REV = { lo: 0.7, hi: 0.92, /** Where the needle stands at GO, and the seconds into the count within which one may begin. */ at: 0.79, grace: 1, fall: 1.4, late: 0.35, some: 0.3 } as const;
export class Burnout {
  rev = 0; /** Let go before GO, after revving: the start is spoilt. */ early = false; private atGo = -1; private t = 0;
  reset(): void { this.rev = 0; this.early = false; this.atGo = -1; this.t = 0; }
  /** `left` = seconds until GO, of `all`. */
  spin(dt: number, held: boolean, left: number, all: number): void {
    if (!held && this.rev > 0.2) this.early = true; const most = REV.at / Math.max(0.5, all - REV.grace); // whoever begins later than that does not get there any more
    this.rev = Math.min(REV.at, Math.max(0, this.rev + (held && !this.early ? Math.min(most, Math.max(0, REV.at - this.rev) / Math.max(dt, left)) : held ? most * 0.5 : -REV.fall) * dt)); if (this.early) this.rev = Math.min(this.rev, REV.lo - 0.12);
  }
  /** Lights are green. Answers at once when the button is already up, otherwise ask late() every step. */
  go(held: boolean): Start | null { this.atGo = this.rev; this.t = 0; return held ? null : this.judge(); }
  late(dt: number, held: boolean): Start | null { this.t += dt; return !held ? this.judge() : this.t > REV.late ? 'early' : null; }
  private judge(): Start { const r = this.atGo; return r < REV.some ? 'none' : r >= REV.lo && r <= REV.hi ? 'perfect' : 'good'; }
}
/** m/s right after GO. */
export const LAUNCH: Record<Start, number> = { perfect: 24, good: 17, none: 11, early: 6 };
