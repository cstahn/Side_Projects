/**
 * COST: what a race was lost with. Whenever something goes wrong, the seconds until the car is back at its own usual speed are booked on that. The
 * results say the biggest of them in one short line: "8 wrecks: about 24 seconds".
 */
export type Blame = 'wreck' | 'wall' | 'car' | 'turn' | 'reset';
const WORDS: Record<Blame, [string, string]> = { wreck: ['wreck', 'wrecks'], wall: ['wall hit', 'wall hits'], car: ['car hit', 'cars hit'], turn: ['missed turn', 'missed turns'], reset: ['reset', 'resets'] };
const KINDS = Object.keys(WORDS) as Blame[];
/** A wreck explains the reset after it, and the bump into a wall explains nothing any more once the car is a wreck. */
const RANK: Record<Blame, number> = { wreck: 3, reset: 2, turn: 1, wall: 1, car: 1 };

export class Cost {
  readonly n: Record<Blame, number> = { wreck: 0, wall: 0, car: 0, turn: 0, reset: 0 }; readonly lost: Record<Blame, number> = { wreck: 0, wall: 0, car: 0, turn: 0, reset: 0 };
  /** The usual speed of this player, m/s. */ private usual = 30; private on: Blame | null = null; private t = 0; private calm = 9;
  clear(): void { for (const k of KINDS) this.n[k] = this.lost[k] = 0; this.usual = 30; this.on = null; this.t = 0; this.calm = 9; }
  /** This just happened. The same thing again within a moment is the same accident. */
  blame(k: Blame): void {
    if (this.on && RANK[k] < RANK[this.on]) return; if (k === 'reset' && this.on === 'wreck') return; if (k === this.on && this.t < 1.2) { this.t = 0; return; }
    if (this.on && RANK[k] > RANK[this.on] && this.t < 1.5 && this.on !== 'turn') this.n[this.on]--; /* the wall was already the wreck */ this.n[k]++; this.on = k; this.t = 0;
  }
  /** Another way, so many metres longer than the one that was missed. */
  longer(m: number): void { if (m < 40) return; this.n.turn++; this.lost.turn += Math.min(m, 700) / this.usual; }
  step(speed: number, wrecked: boolean, dt: number): void {
    if (!this.on) { this.calm += dt; if (this.calm > 1) this.usual += (Math.min(70, Math.max(18, speed)) - this.usual) * 0.25 * dt; return; }
    this.t += dt; this.lost[this.on] += Math.max(0, 1 - speed / this.usual) * dt; if (!wrecked && this.t > 0.5 && (speed > this.usual * 0.9 || this.t > (this.on === 'wreck' ? 12 : 6))) { this.on = null; this.calm = 0; }
  }
  /** One line, or undefined when nothing worth a line went wrong. */
  tip(won: boolean): string | undefined {
    let b: Blame | null = null; for (const k of KINDS) if (this.n[k] > 0 && this.lost[k] >= 1.5 && (!b || this.lost[k] > this.lost[b])) b = k;
    if (!b) return won ? undefined : 'Nothing big. Use the turbo on every straight'; const s = Math.round(this.lost[b]); return `${this.n[b]} ${WORDS[b][this.n[b] === 1 ? 0 : 1]}: about ${s} second${s === 1 ? '' : 's'}`;
  }
}
