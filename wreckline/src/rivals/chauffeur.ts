/**
 * CHAUFFEUR: a rival's brain at the wheel of the player's car, through the player's own controls. The lap of honour uses it, and the
 * test driver (src/debug/bot.ts, style 'racer'), which is how every race gets played from start to finish by a machine.
 *
 *   const c = new Chauffeur(g); c.race(open, entry) or c.stroll(speed); c.step(dt); c.out  -> DriveInput
 *
 * It reads the car like everybody else reads theirs and writes only `out`; whoever uses it decides where that goes.
 */
import type { Game } from '../core/contracts';
import type { DriveInput, Vehicle } from '../core/types';
import type { Car } from '../vehicle/sim';
import { DRIVERS, type Driver } from './drivers';
import type { Field } from './field';
import { Way, type Entry, type OpenRace } from './open';
import { Rival } from './rival';
import { SLOPPY, tasteOf } from './taste';

/** Good, tidy, never angry: should come home in the middle of the field. */
const HANDS: Driver = { ...DRIVERS.nana, name: 'Chauffeur', tag: 'BOT', skill: { corner: 0.88, brake: 0.86, line: 0.95, hug: 0, react: 0.14, wander: 0.08, pace: 1 }, aggression: 0, moves: { pit: 0, slam: 0, check: 0, shunt: 0, block: 0 }, drift: 0.12, room: 0.75, tow: 0.8, boost: 'exit', slip: { lateBrake: 0.01 }, show: 0, lawful: false, says: {} };

export class Chauffeur {
  readonly out: DriveInput = { steer: 0, throttle: 0, brake: 0, drift: false, boost: false, pitch: 0 };
  private foot = 0; r: Rival | null = null; private base: Vehicle | null = null; private open: OpenRace | null = null; private entry: Entry | null = null; private n = 0;
  /** It cannot get out of this alone: whoever uses it should press reset. */ helpless = false; private field: Field | null = null;
  constructor(private g: Game) {}
  /** The rivals' field, except that nobody but the player may put the player's car back on the road. */
  private get view(): Field { return (this.field ??= Object.create(this.g.rivals, { hopeless: { value: () => { this.helpless = true; } } }) as Field); }
  /** The brain sees the real car, but its own pedals. */
  private seat(): Rival { const v = this.g.vehicles.player; if (this.r && this.base === v) return this.r; this.base = v; const body = Object.create(v, { input: { value: this.out, writable: true, enumerable: true } }) as Vehicle, r = (this.r = new Rival(this.view, HANDS, v.id, 9)); r.begin(body); return r; }
  drop(): void { this.r = null; this.base = null; this.open = null; this.entry = null; }
  race(open: OpenRace, entry: Entry): void { this.drop(); this.open = open; this.entry = entry; const r = this.seat(); r.way = new Way(open, entry, tasteOf('bot', 5), false, SLOPPY.bot); if (r.way.begin(r.vehicle)) r.onto(r.way); }
  /** No goal: along the lanes at about this speed. */
  stroll(speed: number): void { this.drop(); this.seat().cruise.want = speed; }
  get way(): Way | null { return this.r?.way ?? null; }

  step(dt: number): void {
    const v = this.g.vehicles.player, o = this.out; if (this.base !== v) { const O = this.open, e = this.entry; if (O && e) this.race(O, e); else this.seat(); } const r = this.r!, think = this.n++ % 5 === 0; if (r.fresh > 0) r.fresh -= dt;
    if (v.wrecked) { o.steer = o.brake = 0; o.throttle = 1; o.boost = o.drift = false; return; }
    if (this.open && this.entry && !this.entry.finished) r.drive(dt, think); else { r.finished = !!this.entry?.finished; r.cruise.step(dt, think); }
    // a sudden stab at the brake with the wheel over starts a drift in the player's car (tryDrift in sim.ts): squeeze it instead
    this.foot = o.brake > 0.5 ? this.foot + 1 : 0; if (this.foot > 0 && this.foot < 9 && Math.abs(o.steer) > 0.3 && !o.drift && !v.drifting) { o.brake = 0.5; this.foot = 0; }
    if (o.boost && (v as Car).shotMode && ((v as Car).boostHeld || (v as Car).shotT > 0)) o.boost = false; // a shot wants a fresh press
  }
  /** The car was put somewhere else. */
  moved(): void { const r = this.r; this.helpless = false; if (!r) return; r.calm(); r.pilot.reset(); r.fresh = 1; r.cruise.stray(); if (r.way) { r.way.lost = 0; r.way.plan(r.vehicle, 'back'); if (r.way.strip) r.onto(r.way); } }
}
