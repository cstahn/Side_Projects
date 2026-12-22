/** BURNOUT START: hold DRIFT while the lights count, keep the needle in the green, let go on GO. Shots and slipstream live in the car (src/vehicle/sim.ts). */
export type Start = 'none' | 'perfect' | 'good' | 'early';
/** lo..hi = green part of the rev counter. rise / fall per second. late = seconds after GO in which letting go still counts. */
export const REV = { lo: 0.7, hi: 0.92, rise: 1 / 1.5, fall: 1.4, late: 0.35, some: 0.3 } as const;
export class Burnout {
  rev = 0; private atGo = -1; private t = 0;
  reset(): void { this.rev = 0; this.atGo = -1; this.t = 0; }
  spin(dt: number, held: boolean): void { this.rev = Math.min(1, Math.max(0, this.rev + (held ? REV.rise : -REV.fall) * dt)); }
  /** Lights are green. Answers at once when the button is already up, otherwise ask late() every step. */
  go(held: boolean): Start | null { this.atGo = this.rev; this.t = 0; return held ? null : this.judge(); }
  late(dt: number, held: boolean): Start | null { this.t += dt; return !held ? this.judge() : this.t > REV.late ? 'early' : null; }
  private judge(): Start { const r = this.atGo; return r < REV.some ? 'none' : r >= REV.lo && r <= REV.hi ? 'perfect' : 'good'; }
}
/** m/s right after GO. */
export const LAUNCH: Record<Start, number> = { perfect: 24, good: 17, none: 11, early: 6 };
