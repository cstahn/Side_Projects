import type { ActionKind } from '../core/types';
import type { ChainView } from '../core/contracts';
import { CHAIN } from './tuning';

/** Seconds you get to find the next action. Bigger chains are harder to hold. */
export const chainTime = (mult: number) => Math.max(CHAIN.timeMin, CHAIN.time - CHAIN.timePerStep * Math.max(0, mult - 1));
/** Multiplier gained by the nth (0-based) action of one kind in one chain. */
export const varietyStep = (n: number, kind?: ActionKind) => CHAIN.repeat[Math.min(n, CHAIN.repeat.length - 1)] * (kind === 'chainreaction' ? CHAIN.luckStep : 1);

/** Every step counts fully up to x6, half up to x10, and a fifth beyond: a lucky pile-up must not be worth an evening of good driving. */
export const softMult = (steps: number) => (steps <= 6 ? steps : steps <= 14 ? 6 + (steps - 6) * 0.5 : 10 + (steps - 14) * 0.2);

/** The pot, the multiplier and the clock. Pure maths: no game, no events. */
export class Chain implements ChainView {
  active = false; pot = 0; mult = 1; timer = 0; timerMax: number = CHAIN.time; actions = 0; last = ''; atRisk = false;
  /** Goes up whenever a chain ends, so held and merged actions know theirs is over. */
  serial = 0;
  /** Seconds the clock still stands still. */
  hold = 0;
  /** 0 = safe, 1 = about to be lost: the clock, and how close the car is to a wreck. For the BANK button. */ risk = 0;
  /** The last moments on the clock: a bank now pays extra. */ get late(): boolean { return this.active && !this.atRisk && this.hold <= 0 && this.mult >= CHAIN.lateMult && this.timer < CHAIN.late; }
  /** Multiplier steps the next chain starts with, because the last one was banked in time, and how long that offer stands. */ private warm = 0; private warmT = 0;
  warmUp(mult: number): void { this.warm = mult < 3 ? 0 : Math.min(CHAIN.warmMax, Math.max(0, mult - 1) * CHAIN.warm); this.warmT = CHAIN.warmFor; }
  /** Seconds every chain gets on top (SECOND WIND). */ extra = 0;
  /** Seconds in which every step counts more (after a TOTAL LOSS), and how much more. */ quick = 0; climb = 1;
  private steps = 0; private luck = 0;
  private seen = new Map<ActionKind, number>();

  /** What happened by itself (one thing falls on the next) pays less and less within one chain: the first bang is yours, the fortieth is physics. */
  fair(kind: ActionKind, points: number): number { if (kind !== 'chainreaction') return points; const p = Math.round(points / (1 + this.luck / CHAIN.luck) ** 2); this.luck += p; return p; }
  /** A new action. Returns true if this kind is new to the chain. */
  add(kind: ActionKind, label: string, points: number, extra = 0): boolean {
    const n = this.seen.get(kind) ?? 0; if (!this.active && this.warmT > 0) this.steps += this.warm; if (!this.active) this.warm = 0;
    this.seen.set(kind, n + 1);
    this.steps += (varietyStep(n, kind) + extra) * (this.quick > 0 ? this.climb : 1);
    this.mult = Math.max(1, Math.round(softMult(this.steps) * 100) / 100);
    this.active = true; this.actions++; this.last = label; this.pot += points;
    this.refill();
    return n === 0;
  }
  /** Something on top for the multiplier: a long chain of bangs at its third, sixth and tenth. */
  push(steps: number): void { this.steps += steps * (this.quick > 0 ? this.climb : 1); this.mult = Math.max(1, Math.round(softMult(this.steps) * 100) / 100); }
  /** More of the action already counted: points only, no multiplier. */
  grow(label: string, points: number, refill = true): void {
    if (!this.active) return;
    this.pot += points; this.last = label;
    if (refill) this.refill();
  }
  refill(): void { this.timerMax = chainTime(this.mult) + this.extra; this.timer = this.timerMax; }
  /** Returns true at the moment the time runs out. */
  tick(dt: number): boolean {
    if (this.quick > 0) this.quick -= dt;
    if (!this.active) { this.risk = 0; if (this.warmT > 0) this.warmT -= dt; return false; }
    if (this.hold > 0) { this.hold = Math.max(0, this.hold - dt); return false; }
    this.timer = Math.max(0, this.timer - dt);
    return this.timer <= 0;
  }
  worth(share = 1): number { return Math.round(this.pot * this.mult * share); }
  clear(): void {
    this.active = false; this.pot = 0; this.mult = 1; this.steps = this.luck = 0; this.timer = 0; this.timerMax = CHAIN.time;
    this.actions = 0; this.last = ''; this.atRisk = false; this.hold = 0; this.seen.clear(); this.serial++;
  }
}
