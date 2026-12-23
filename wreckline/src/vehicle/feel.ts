/**
 * FEEL: how each mode drives and breaks. One small table; the rest of src/vehicle only reads it.
 *
 *  - `car` multiplies the data sheet (defs.ts) of every racer's car, yours and the rivals' alike. The result IS `v.def.handling`, so drivers,
 *    sounds and tasks that read the sheet see the car as it drives right now. Traffic keeps its own sheet in every mode.
 *  - Everything below `car` is a rule of driving or crashing. 1 (or 0 where it says so) = the plain model in sim.ts and vehicles.ts.
 *  - Nothing is switched on and off. The vehicles ask feelNow() before every physics step, so a restart, a quit, a crash site entered from the
 *    open city or a retry can never leave anything behind.
 *  - Power-ups live in `vehicle.mods` and garage upgrades in `up_*`. Both multiply on top of this and know nothing about it.
 */
import type { Game } from '../core/contracts';
import type { HandlingDef, VehicleDef } from '../core/types';

export interface Feel {
  readonly name: string;
  /** Racers' cars: factors on the data sheet. */ readonly car: Partial<Record<keyof HandlingDef, number>>;

  // ---- driving
  /** Extra grip that comes with speed, and how hard the air presses the car onto the road; how quickly the nose follows the wheel. */ readonly downforce: number; readonly turnIn: number;
  /** How much more the nose turns than the tyres can follow: over 1 the tail comes round by itself. */ readonly oversteer: number;
  /** Extra angle in a drift, radians (0 = none), and how quickly a drift bites. */ readonly tail: number; readonly snap: number;
  /** Speed a drift costs, and the push for straightening it. */ readonly scrub: number; readonly kick: number;
  /** Speed and power in reverse. */ readonly reverse: number;
  /** Body roll and dive. */ readonly lean: number;
  /** Gravity for a driven car while it is in the air. */ readonly float: number;
  /** Let go of the stick in the air: how firmly the car stops turning, and (over 1) swings its nose back to where it is flying. */ readonly steady: number;
  /** With the stick over it also flies a little that way, m/s2 (0 = not at all): where you land is up to you. */ readonly glide: number;

  // ---- taking knocks (racers)
  /** Speed and control lost to a knock that does not wreck you. */ readonly shock: number;
  /** What lost health costs in speed (1 = 12% at the very most). */ readonly limp: number;
  /** Bumper, bonnet and lights hold the engine, wheels hold the road: what losing them costs (0 = nothing). */ readonly parts: number;
  /** How much easier a battered car is to wreck (0 = not at all, 1 = a dead one falls over). */ readonly frail: number;
  /** Damage to whoever is hit on, or rams with, the nose; the same for the tail; and how hard a tail hits. */ readonly noseTake: number; readonly tailTake: number; readonly tailGive: number;

  // ---- cars that were hit: everybody's, traffic too
  /** How high a hit throws them; the same for pods running into pods. */ readonly lift: number; readonly pile: number;
  /** How fast they tumble, and how soon that dies down on the ground. */ readonly spin: number; readonly settle: number;
  /** Gravity while thrown about, grip of bodywork on the road, and how much they bounce. */ readonly gravity: number; readonly drag: number; readonly bounce: number;
}

const PLAIN: Feel = {
  name: 'plain', car: {}, downforce: 1, turnIn: 1, oversteer: 1, tail: 0, snap: 1, scrub: 1, kick: 1, reverse: 1, lean: 1, float: 1, steady: 1, glide: 0,
  shock: 1, limp: 1, parts: 0, frail: 0, noseTake: 1, tailTake: 1, tailGive: 1,
  lift: 1, pile: 1, spin: 1, settle: 1, gravity: 1, drag: 1, bounce: 1,
};

export const FEEL = {
  /** No mode at all (tests, workshop pages): the cars as defs.ts describes them. */
  plain: PLAIN,
  /** Open world: the car as it is, soft on mistakes, and every hill is a jump you can steer. */
  roam: { ...PLAIN, name: 'roam', car: { armour: 1.15, airControl: 1.25, brake: 1.05, suspStiff: 0.9 }, lean: 1.15, float: 0.82, steady: 3, glide: 7, shock: 0.8 },
  /** Race: glued down, quick out of corners, drifts that pay. A knock costs a moment, not the race. */
  race: {
    ...PLAIN, name: 'race', car: { topSpeed: 1.05, boostSpeed: 1.04, accel: 1.18, boostAccel: 1.1, brake: 1.15, grip: 1.22, driftGrip: 1.32, steerHigh: 1.15, suspStiff: 1.15, armour: 1.3, shunt: 1.4 },
    downforce: 2, turnIn: 1.3, snap: 1.35, scrub: 0.75, kick: 1.35, lean: 0.8, steady: 2, shock: 0.55,
  },
  /** Arena: a ton and a half of temper. Slow, strong, sideways. The nose holds the engine, so hit them with the tail. */
  arena: {
    ...PLAIN, name: 'arena', car: { mass: 1.35, topSpeed: 0.74, boostSpeed: 0.7, accel: 1.25, boostAccel: 1.2, armour: 1.35, grip: 0.82, driftGrip: 0.9, steerRate: 1.2, steerHigh: 1.2 },
    oversteer: 1.2, tail: 0.1, reverse: 1.6, lean: 1.25, limp: 2, parts: 1, frail: 0.7, noseTake: 1.5, tailTake: 0.5, tailGive: 1.35, lift: 0.8,
  },
  /** Crash site, from the run-up on. The run-up is the plain car; what gets hit flies higher, tumbles longer and slides further. */
  crash: { ...PLAIN, name: 'crash', lift: 1.2, pile: 1.6, spin: 1.25, settle: 0.55, gravity: 0.75, drag: 0.75, bounce: 1.6 },
} satisfies Record<string, Feel>;

/** The profile in force right now. Driving about between crash sites is open world; so are the menus. */
export function feelNow(g: Game): Feel {
  const v = g.modes?.view; if (!v) return FEEL.plain; if (!g.playing) return FEEL.roam;
  if (v.mode === 'race') return FEEL.race; if (v.mode === 'arena') return FEEL.arena;
  const c = v.mode === 'pileup' ? v.crash?.phase : undefined; return c && c !== 'cruise' && c !== 'arrive' ? FEEL.crash : FEEL.roam;
}

const sheets = new Map<Feel, Map<VehicleDef, VehicleDef>>();
/** A car's data sheet under a profile. Made once per car and profile; its talent is always the one in DEFS. `stock` must come from DEFS. */
export function sheetOf(stock: VehicleDef, f: Feel): VehicleDef {
  let m = sheets.get(f); if (!m) sheets.set(f, (m = new Map())); let d = m.get(stock);
  if (!d) { const h = { ...stock.handling }; for (const k of Object.keys(f.car) as (keyof HandlingDef)[]) h[k] *= f.car[k]!; m.set(stock, (d = { ...stock, handling: h, get talent() { return stock.talent; } })); }
  return d;
}
