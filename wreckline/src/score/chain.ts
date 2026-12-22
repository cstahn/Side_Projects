import type { ActionKind } from '../core/types';
import type { ChainView } from '../core/contracts';
import { CHAIN } from './tuning';

/** Seconds you get to find the next action. Bigger chains are harder to hold. */
export const chainTime = (mult: number) => Math.max(CHAIN.timeMin, CHAIN.time - CHAIN.timePerStep * Math.max(0, mult - 1));
/** Multiplier gained by the nth (0-based) action of one kind in one chain. */
export const varietyStep = (n: number) => CHAIN.repeat[Math.min(n, CHAIN.repeat.length - 1)];

/** Every step counts fully up to x8, half up to x12, and a fifth beyond: a lucky pile-up must not be worth an evening of good driving. */
export const softMult = (steps: number) => (steps <= 8 ? steps : steps <= 16 ? 8 + (steps - 8) * 0.5 : 12 + (steps - 16) * 0.2);

/** The pot, the multiplier and the clock. Pure maths: no game, no events. */
export class Chain implements ChainView {
  active = false; pot = 0; mult = 1; timer = 0; timerMax: number = CHAIN.time; actions = 0; last = ''; atRisk = false;
  /** Goes up whenever a chain ends, so held and merged actions know theirs is over. */
  serial = 0;
  /** Seconds the clock still stands still. */
  hold = 0;
  private steps = 0;
  private seen = new Map<ActionKind, number>();

  /** A new action. Returns true if this kind is new to the chain. */
  add(kind: ActionKind, label: string, points: number, extra = 0): boolean {
    const n = this.seen.get(kind) ?? 0;
    this.seen.set(kind, n + 1);
    this.steps += varietyStep(n) + extra;
    this.mult = Math.max(1, Math.round(softMult(this.steps) * 100) / 100);
    this.active = true; this.actions++; this.last = label; this.pot += points;
    this.refill();
    return n === 0;
  }
  /** More of the action already counted: points only, no multiplier. */
  grow(label: string, points: number, refill = true): void {
    if (!this.active) return;
    this.pot += points; this.last = label;
    if (refill) this.refill();
  }
  refill(): void { this.timerMax = chainTime(this.mult); this.timer = this.timerMax; }
  /** Returns true at the moment the time runs out. */
  tick(dt: number): boolean {
    if (!this.active) return false;
    if (this.hold > 0) { this.hold = Math.max(0, this.hold - dt); return false; }
    this.timer = Math.max(0, this.timer - dt);
    return this.timer <= 0;
  }
  worth(share = 1): number { return Math.round(this.pot * this.mult * share); }
  clear(): void {
    this.active = false; this.pot = 0; this.mult = 1; this.steps = 0; this.timer = 0; this.timerMax = CHAIN.time;
    this.actions = 0; this.last = ''; this.atRisk = false; this.hold = 0; this.seen.clear(); this.serial++;
  }
}
