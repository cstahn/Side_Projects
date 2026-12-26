/**
 * FEEL: how each mode drives and breaks. One small table; the rest of src/vehicle only reads it.
 *
 *  - `car` multiplies the data sheet (defs.ts) of every racer's car, yours and the rivals' alike; `rival` comes on top for theirs. The result IS `v.def.handling`, so drivers,
 *    sounds and tasks that read the sheet see the car as it drives right now. Traffic keeps its own sheet in every mode.
 *  - Everything below `car` is a rule of driving or crashing. 1 (or 0 where it says so) = the plain model in sim.ts and vehicles.ts.
 *  - Nothing is switched on and off. The vehicles ask feelNow() before every physics step, so a restart, a quit, a crash site entered from the
 *    open city or a retry can never leave anything behind.
 *  - Power-ups live in `vehicle.mods` and garage upgrades in `up_*`. Both multiply on top of this and know nothing about it.
 */
import type { Game } from '../core/contracts';
import type { HandlingDef, VehicleDef } from '../core/types';
import { BRAKE, type BrakeFeel } from '../core/pedals';

export interface Feel {
  readonly name: string;
  /** Racers' cars: factors on the data sheet. */ readonly car: Partial<Record<keyof HandlingDef, number>>;
  /** On top of that for the other drivers only: they plan every corner with the sheet, a thumb does not. */ readonly rival: Partial<Record<keyof HandlingDef, number>>;

  // ---- driving
  /** Extra grip that comes with speed, and how hard the air presses the car onto the road; how quickly the nose follows the wheel. */ readonly downforce: number; readonly turnIn: number;
  /** How much more the nose turns than the tyres can follow: over 1 the tail comes round by itself. */ readonly oversteer: number;
  /** How fast the corner help takes a street corner. */ readonly corner: number;
  /** Extra angle in a drift, radians (0 = none), and how quickly a drift bites. */ readonly tail: number; readonly snap: number;
  /** Speed a drift costs, and the push for straightening it. */ readonly scrub: number; readonly kick: number;
  /** Speed and power in reverse. */ readonly reverse: number;
  /** Hands on: the engine brake as a factor (HAND in corner.ts), and how BRAKE comes on (core/pedals.ts). */ readonly roll: number; readonly brakes: BrakeFeel;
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
  /** Speed is armour: damage to the nose of a racer who rams with a real run-up (from 36 km/h of his own, in full from 72). */ readonly runUp: number;
  /** How much more it takes to wreck YOU than another racer when somebody runs into you. */ readonly thick: number;
  /** How much harder a wall has to be hit to wreck a racer. */ readonly wall: number;
  /** Racers against racers: how much a heavier, better armoured car counts for (1 = all of it, 0 = they are all RIVETs). */ readonly even: number;

  // ---- cars that were hit: everybody's, traffic too
  /** How high a hit throws them; the same for pods running into pods. */ readonly lift: number; readonly pile: number;
  /** How fast they tumble, and how soon that dies down on the ground. */ readonly spin: number; readonly settle: number;
  /** Gravity while thrown about, grip of bodywork on the road, and how much they bounce. */ readonly gravity: number; readonly drag: number; readonly bounce: number;
}

const PLAIN: Feel = {
  name: 'plain', car: {}, rival: {}, downforce: 1, turnIn: 1, oversteer: 1, corner: 1, tail: 0, snap: 1, scrub: 1, kick: 1, reverse: 1, roll: 1, brakes: BRAKE.road, lean: 1, float: 1, steady: 1, glide: 0,
  shock: 1, limp: 1, parts: 0, frail: 0, noseTake: 1, tailTake: 1, tailGive: 1, runUp: 1, thick: 1.4, wall: 1, even: 1,
  lift: 1, pile: 1, spin: 1, settle: 1, gravity: 1, drag: 1, bounce: 1,
};

export const FEEL = {
  /** No mode at all (tests, workshop pages): the cars as defs.ts describes them. */
  plain: PLAIN,
  /** Open world: the car as it is, soft on mistakes, and every hill is a jump you can steer. */
  roam: { ...PLAIN, name: 'roam', car: { armour: 1.15, airControl: 1.25, brake: 1.05, suspStiff: 0.9 }, lean: 1.15, float: 0.82, steady: 3, glide: 7, shock: 0.8 },
  /** Midnight Rush: a pinball. Hardly slowed by what it hits, what it hits goes up (half way to a crash site), the tail comes at a touch and the boost kicks. */
  rush: {
    ...PLAIN, name: 'rush', car: { accel: 1.15, boostAccel: 1.3, armour: 1.4, airControl: 1.4, brake: 1.05, driftGrip: 1.15, shunt: 2.2 },
    snap: 1.4, scrub: 0.7, kick: 1.6, lean: 1.1, float: 0.75, steady: 3, glide: 9, shock: 0.55, lift: 1.2, spin: 1.15, gravity: 0.92, bounce: 1.2,
  },
  /** Race: glued down, quick out of corners, drifts that pay. A knock costs a moment, not the race. */
  race: {
    ...PLAIN, name: 'race', car: { topSpeed: 1.05, boostSpeed: 1.04, accel: 1.18, boostAccel: 1.1, brake: 1.15, grip: 1.22, driftGrip: 1.32, steerHigh: 1.15, suspStiff: 1.15, armour: 1.3, shunt: 1.4 },
    rival: { topSpeed: 0.985, accel: 0.95, boostAccel: 0.97, grip: 0.94, driftGrip: 0.94 },
    downforce: 2, turnIn: 1.3, corner: 1.16, snap: 1.35, scrub: 0.75, kick: 1.35, lean: 0.8, steady: 2, shock: 0.55,
  },
  /** Duel: a race with a hot rod. Leaps off the line with its nose up, longer tail, a mighty push out of a drift, and door to door hardly hurts. */
  duel: {
    ...PLAIN, name: 'duel', car: { topSpeed: 1.05, boostSpeed: 1.06, accel: 1.4, boostAccel: 1.1, brake: 1.15, grip: 1.22, driftGrip: 1.32, steerHigh: 1.15, suspStiff: 1.15, armour: 1.6, shunt: 1.6 },
    rival: {} /* one against one the cars are really equal: how much of it they use is up to them (Rivals.duel) */,
    downforce: 2, turnIn: 1.3, corner: 1.16, tail: 0.05, snap: 1.6, scrub: 0.65, kick: 2, lean: 1, steady: 2, shock: 0.4,
  },
  /** Arena: a ton and a half of temper. Slow, strong, sideways. The nose holds the engine, so hit them with the tail. */
  arena: {
    ...PLAIN, name: 'arena', car: { mass: 1.35, topSpeed: 0.74, boostSpeed: 0.7, accel: 1.25, boostAccel: 1.2, armour: 1.35, grip: 0.82, driftGrip: 0.9, steerRate: 1.2, steerHigh: 1.2, airControl: 0.5, brake: 1.6 /* the nose holds the engine: BRAKE is the button for ramming tail first, so it has to get you there */ },
    oversteer: 1.2, tail: 0.1, reverse: 1.6, brakes: BRAKE.arena, lean: 1.25, float: 1.7, steady: 2, limp: 2, parts: 1, frail: 0.7, noseTake: 1.25, tailTake: 0.5, tailGive: 1.35, runUp: 0.6, thick: 1.7, wall: 1.5, even: 0.5, lift: 0.8,
  },
  /** Crash site, from the run-up on. The run-up is the plain car; what gets hit flies higher, tumbles longer and slides further. */
  crash: { ...PLAIN, name: 'crash', roll: 0.5 /* letting go before the crossing must not end the run */, wall: 9 /* a rail in the run-up scrapes: what counts as the first hit says modes/crash/run.ts */, lift: 1.2, pile: 1.6, spin: 1.25, settle: 0.55, gravity: 0.75, drag: 0.75, bounce: 1.6 },
} satisfies Record<string, Feel>;

/** The profile in force right now. Driving about between crash sites is open world; so are the menus. */
export function feelNow(g: Game): Feel {
  const v = g.modes?.view; if (!v) return FEEL.plain; if (!g.playing) return FEEL.roam;
  if (v.mode === 'race') return v.race?.type === 'duel' ? FEEL.duel : FEEL.race; if (v.mode === 'arena') return FEEL.arena;
  const c = v.mode === 'pileup' ? v.crash?.phase : undefined; return c && c !== 'cruise' && c !== 'arrive' ? FEEL.crash : v.mode === 'roam' && v.timeLeft !== null && v.timeLeft !== undefined ? FEEL.rush : FEEL.roam;
}

const sheets = new Map<Feel, [Map<VehicleDef, VehicleDef>, Map<VehicleDef, VehicleDef>]>();
/** A car's data sheet under a profile, `other` = driven by somebody else than the player. Made once per car and profile; its talent is always the one in DEFS. `stock` must come from DEFS. */
export function sheetOf(stock: VehicleDef, f: Feel, other = false): VehicleDef {
  let p = sheets.get(f); if (!p) sheets.set(f, (p = [new Map(), new Map()])); const m = p[other ? 1 : 0]; let d = m.get(stock);
  if (!d) { const h = { ...stock.handling }; for (const s of other ? [f.car, f.rival] : [f.car]) for (const k of Object.keys(s) as (keyof HandlingDef)[]) h[k] *= s[k]!; m.set(stock, (d = { ...stock, handling: h, get talent() { return stock.talent; } })); }
  return d;
}
