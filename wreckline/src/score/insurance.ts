/**
 * TOTAL LOSS: in Midnight Rush the player's own wreck pays out like an insurance. The rule of the house stays: a wreck costs the multiplier, never the points. But whoever drives
 * into everything has earned something before it happens, and is paid for it: by the speed of the last hit, by what the car was worth, and for every car they have written off
 * since the last claim. So driving into the same wall again and again pays next to nothing, and one wild minute pays like a good chain.
 */
import type { Vehicle } from '../core/types';
import { clamp } from '../core/math';

export const CLAIM = { /** Points per (m/s) squared of the last hit, up to so many m/s. */ speed: 4.2, top: 72, /** ... and only this share of it when not one car has been written off since the last claim. */ idle: 0.3,
  /** For every car written off since the last claim, rivals and lorries more; every pane, bin and lamp. At most so many of each. */ car: 2800, rival: 5000, heavy: 6000, thing: 25, cars: 8, things: 120,
  /** Spectacular: in the air at the end, or three cars in the same breath. */ show: 1.25, air: 0.45, /** The car is worth this many points on the road when the sum is paid as it stands. */ price: 2400,
  /** Seconds of game time in which the next chain climbs `climb` times as fast. */ quick: 11, climb: 2 } as const;
/** What has been broken since the last claim. */
export interface Losses { cars: number; rivals: number; heavies: number; things: number }
export const claimOf = (speed: number, car: Pick<Vehicle, 'def'>, l: Losses, spectacular: boolean): number => {
  const v = clamp(speed, 0, CLAIM.top), plain = Math.max(0, l.cars - l.rivals - l.heavies), n = plain * CLAIM.car + l.rivals * CLAIM.rival + l.heavies * CLAIM.heavy, most = CLAIM.cars * CLAIM.car;
  const sum = v * v * CLAIM.speed * (l.cars ? 1 : CLAIM.idle) * clamp(Math.sqrt(car.def.value / CLAIM.price), 0.8, 1.25) + Math.min(most, n) + Math.min(CLAIM.things, l.things) * CLAIM.thing; return Math.round((sum * (spectacular ? CLAIM.show : 1)) / 50) * 50;
};
/** The word on the stamp. */
export const claimWord = (sum: number): string => (sum >= 45_000 ? 'CLAIM OF THE YEAR' : sum >= 28_000 ? 'BEYOND REPAIR' : sum >= 12_000 ? 'WRITTEN OFF' : 'MINOR DENTS');
