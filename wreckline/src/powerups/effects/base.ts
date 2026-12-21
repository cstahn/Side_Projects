import type { ActorId, Vehicle } from '../../core/types';
import { POWER, type PowerId } from '../defs';
import type { Ctx, Effect, EndReason } from '../kit';

/** Clock and ownership, the same for every effect. */
export abstract class Base implements Effect {
  abstract readonly id: PowerId;
  readonly ownerId: ActorId; t = 0; left = 0; over: EndReason | null = null; readonly tied: boolean = true;
  constructor(readonly c: Ctx, readonly owner: Vehicle) { this.ownerId = owner.id; }
  protected clock(dt: number): void { this.t += dt; this.left = Math.max(0, POWER[this.id].seconds - this.t); }
  abstract fixed(dt: number): void;
  abstract end(why: EndReason): void;
}
