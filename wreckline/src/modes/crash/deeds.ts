/**
 * WHO DID IT. The plan ticks and the bill pays in full only for the player's own work: the car, the wreck while somebody steers it (or while it
 * still flies from the first hit or a blast), the BOOM, and whatever one of those three threw. What such a thing runs into counts as well, once:
 * a cab you threw into the tanker is your doing, what that tanker lands on is not. Fuses burn on in the name of whoever lit them (drums that light
 * drums), as long as the player has done something in the last seconds. Everything else is luck: it breaks just as nicely and pays next to nothing.
 *
 * The engine says "who" with `by` / `instigator` (1 = the player, 0 = nobody) and hands that credit on without end. Here it is taken away again
 * from everybody the player had nothing to do with.
 */
import type { V3, Vehicle } from '../../core/types';

/** Something the player's own work has just touched or broken: what the plan listens to. */
export interface Deed { /** Kind of car or prop. */ def: string; id: number; at: V3; /** Done by the car or the wreck itself, not by a blast or something thrown. */ self: boolean; /** A thing that a BOOM of the player's has just broken. */ boom?: boolean }
/** Seconds of game time: how long a thrown car counts as thrown, and how long after the last touch of a control a chain is still the player's. */
const THROWN = 1.6, CHAIN = 2.5;

export class Deeds {
  /** Seconds for which what the wreck does is still the player's doing. */ led = 0; readonly list: Deed[] = [];
  private t = 0; private last = 0; private thrown = new Map<number, number>(); private struck = new Set<number>();
  reset(): void { this.led = this.t = this.last = 0; this.thrown.clear(); this.struck.clear(); this.list.length = 0; }
  step(dt: number): void { this.t += dt; this.led -= dt; if (this.led > 0) this.last = this.t; }
  /** The player steers, or has just set the wreck flying. */
  lead(secs: number): void { this.led = Math.max(this.led, secs); this.last = this.t; }
  get hand(): boolean { return this.led > 0; }
  /** Whatever still burns or falls may be the player's work: they did something a moment ago. */ get warm(): boolean { return this.t - this.last < CHAIN; }
  /** Thrown by the car, the wreck or a blast. */
  threw(v: Vehicle): void { this.thrown.set(v.id, this.t + THROWN); }
  /** In the air (or rolling) because of the player, or run into by something that is. */
  owns(v: Vehicle): boolean { return this.flung(v) || this.struck.has(v.id); }
  /** The first of the two only. */ flung(v: Vehicle): boolean { return (this.thrown.get(v.id) ?? -1) > this.t; }
  /** Two others have met. If one of them was thrown by the player the other one is their doing too, but it hands nothing on. Returns the one that was struck. */
  met(a: Vehicle, b: Vehicle): Vehicle | null {
    const A = this.flung(a), B = this.flung(b); if (A && B) return null; if (!A && !B) { Deeds.clear(a); Deeds.clear(b); return null; }
    const v = A ? b : a; this.struck.add(v.id); Deeds.clear(v); return v;
  }
  /** Nobody's work from here on. */ static clear(v: Vehicle): void { if (v.kind !== 'player') { v.instigator = 0; v.instigatorUntil = 0; } }
  /** After the plan and the bill have heard of everything. */ settled(): void { this.struck.clear(); this.list.length = 0; }
}
