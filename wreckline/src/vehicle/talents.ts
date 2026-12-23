/**
 * TALENTS: one rule per vehicle that only that vehicle has. This file names them all and holds every number; the systems that do the work ask
 * `has(v, 'vault')` at the one place where it matters:
 *
 *   secondwind    score/score.ts (chain clock)               repossessed  score/score.ts (loot), modes/pursuit.ts, tasks/repo.ts
 *   sideways      score/score.ts (boost for drifting)        vault        vehicle/vehicles.ts hitWall
 *   bulldozer     vehicle/vehicles.ts hitCars                upstairs     vehicle/vehicles.ts hitCars + flatten, sim.ts (wheels on roofs)
 *   goat          vehicle/sim.ts (surface), score/score.ts   sprinkles    score/score.ts -> powerups, modes/crash/run.ts
 *   hotstart      vehicle/sim.ts, vehicles.ts, modes/modes.ts longvehicle  score/score.ts, modes/arena.ts, modes/crash/run.ts
 *   rightofway    tasks/tasks.ts                             scoop        vehicle/vehicles.ts hitCars
 *   slipstream    vehicle/vehicles.ts, score/score.ts        donotsmoke   vehicle/vehicles.ts, modes/crash/run.ts
 *
 * Only the player's own car has its talent: a rival in the same model drives by the ordinary rules, so nobody has to guess what hit them.
 * To switch one off (tests): `DEFS[id].talent = undefined`.
 */
import type { Vehicle, VehicleDef } from '../core/types';

export type TalentId = 'secondwind' | 'sideways' | 'bulldozer' | 'goat' | 'hotstart' | 'rightofway' | 'slipstream' | 'repossessed' | 'vault' | 'upstairs' | 'sprinkles' | 'longvehicle' | 'scoop' | 'donotsmoke';
const T = (id: TalentId, name: string, text: string): NonNullable<VehicleDef['talent']> => ({ id, name, text });
export const TALENTS: Record<TalentId, NonNullable<VehicleDef['talent']>> = {
  secondwind: T('secondwind', 'SECOND WIND', 'Chains last a second longer'),
  sideways: T('sideways', 'SIDEWAYS', 'Drifts fill the boost twice as fast'),
  bulldozer: T('bulldozer', 'BULLDOZER', 'Hardly slows down when it rams traffic'),
  goat: T('goat', 'MOUNTAIN GOAT', 'Dirt and sand cost no grip, jumps pay double'),
  hotstart: T('hotstart', 'HOT START', 'Perfect start: a free shot. Boost kicks hard, burns fast'),
  rightofway: T('rightofway', 'RIGHT OF WAY', 'Side tasks come more often and pay double'),
  slipstream: T('slipstream', 'SLIPSTREAM', 'Drafting charges twice as fast'),
  repossessed: T('repossessed', 'REPOSSESSED', 'Wrecked rivals hand over boost and item. No pursuit'),
  vault: T('vault', 'BANK VAULT', 'Walls never wreck it'),
  upstairs: T('upstairs', 'UPSTAIRS', 'Drives over cars and flattens them'),
  sprinkles: T('sprinkles', 'SPRINKLES', 'Every fifth wreck drops an item'),
  longvehicle: T('longvehicle', 'LONG VEHICLE', 'Cars you wreck in one sweep pay half as much again'),
  scoop: T('scoop', 'SCOOP', 'Traffic goes over the nose and does not stop you'),
  donotsmoke: T('donotsmoke', 'DO NOT SMOKE', 'Its own wreck blows up, twice the size, without waiting'),
};

/** Does the player drive the vehicle with this talent? Cheap enough for every contact and every step. */
export const has = (v: Vehicle | null | undefined, id: TalentId): boolean => !!v && v.kind === 'player' && v.def.talent?.id === id;

// ------------------------------------------------------------------ the numbers
/** Seconds added to the chain clock. */ export const CHAIN_EXTRA = 1;
/** Boost for drifting. */ export const DRIFT_BOOST = 2;
/** Share of the usual speed loss when ramming traffic: ordinary cars, and lorries and buses. */ export const DOZE = { car: 0.22, big: 0.45 } as const;
/** Points for time in the air, landings and big jumps. */ export const JUMP_PAY = 2;
/** Free nitro after a perfect start in a race (seconds), extra bar elsewhere, how much faster the boost burns, how much harder it kicks in. */
export const HOT = { shot: 2.4, bar: 1 / 3, burn: 1.25, kick: 1.75 } as const;
/** Waiting time between side tasks, and what they pay. */ export const FARE = { wait: 0.5, pay: 2 } as const;
/** Charging the slipstream, in races and out of them. */ export const DRAFT = 2;
/** Boost a wrecked rival hands over at least: one shot in a race. */ export const LOOT = 0.35;
/** The flattened car: how much lower it is, and how much speed driving over it costs. */ export const FLAT = { squash: 0.55, loss: 0.05 } as const;
/** Every nth wreck. */ export const SPRINKLE = 5;
/** Seconds between two wrecks of one sweep, and what each of them pays. */ export const SWEEP = { gap: 2.5, pay: 1.5 } as const;
/** Share of the usual loss, and how fast the scooped car goes up (m/s). */ export const OVER_NOSE = { loss: 0.1, big: 0.6, up: 8.5, seconds: 0.9 } as const;
/** Radius of the detonator in Crash Mode x this (twice the area), and the blast of a wreck everywhere else. */ export const TANK = { scale: 1.42, radius: 20, power: 27 } as const;

/**
 * Collision group of cars that lie under a monster truck or fly over a wedge. The car that put them there does not collide with this group;
 * everything else, the ground included, does.
 */
export const OVER = 64;

/** One sweep of the long vehicle: the second car inside the gap makes the first one count more too. */
export class Sweep {
  /** Cars in this sweep. */ n = 0; private at = -99; private first = 0;
  reset(): void { this.n = 0; this.at = -99; this.first = 0; }
  /** What a wreck that is normally worth `worth` pays now. */
  pay(now: number, worth: number): number {
    if (now - this.at > SWEEP.gap || now < this.at) this.n = 0; this.at = now; this.n++; if (this.n === 1) { this.first = worth; return worth; }
    return worth * SWEEP.pay + (this.n === 2 ? this.first * (SWEEP.pay - 1) : 0);
  }
}
