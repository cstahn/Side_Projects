/**
 * PEDALS: what a thumb does to a button, turned into what a foot does to a pedal. Pure and without a clock of its own, so that every number can be tested (tests/pedals.test.ts).
 *
 *  GAS    one big button. Held = gas, let go = the car rolls. A short press, then quickly a second one that is held = TURBO, until it is let go or the bar is empty.
 *         An empty bar turns the held button back into gas, and it stays gas: a new turbo needs a new double tap, also when the bar fills up meanwhile.
 *  BRAKE  a pedal, not a wall: soft at first, then firmer, and never all of the brakes. So a tap takes a little speed and a held button stops the car in three seconds. The trigger of a gamepad is direct and goes all the way.
 *  ARROWS steering buttons go over in a fifth of a second instead of at once: full lock at a tap is too much for somebody who takes the corners himself.
 *
 * Times of the double tap are those of the touch events, never game time: in slow motion a thumb is as quick as ever.
 */
import { approach, clamp } from './math';

/** The double tap, seconds: the first press is at most `press` long, the second begins at most `gap` after it. More of either and quick pumping of the gas starts the turbo by accident (8 % of quick presses with these, 14 % with 0.3 and 0.3). */
export const TAP = { press: 0.25, gap: 0.28 } as const;
export type Pedal = 'up' | 'gas' | 'turbo';

export class GasPedal {
  state: Pedal = 'up'; private from = -1e9; private tapped = -1e9; private slid = false;
  /** `t` = time stamp of the event in ms. `slid` = the thumb came over from another button: that is gas and never half of a double tap. */
  down(t: number, slid = false): void { if (this.state !== 'up') return; this.state = !slid && t - this.tapped <= TAP.gap * 1000 + 0.5 ? 'turbo' : 'gas'; this.from = t; this.slid = slid; this.tapped = -1e9; }
  up(t: number): void { if (this.state === 'up') return; this.tapped = !this.slid && t >= this.from && t - this.from <= TAP.press * 1000 + 0.5 ? t : -1e9; /* no time, or one from before the press: the phone took the finger away, that is no tap */ this.state = 'up'; }
  /** The window has gone to the back: nothing of it counts as a tap. */
  cancel(): void { this.state = 'up'; this.tapped = -1e9; }
  /** The bar is empty, or BRAKE was pressed: what is held is gas. */
  spent(): void { if (this.state === 'turbo') this.state = 'gas'; }
}

/** How BRAKE comes on: `low` for `from` seconds, then smoothly up to `top` at `to` seconds. `bite` = how the pedal turns into brakes (sim.ts): 2 = half pressed is a quarter of them. `rest` = seconds the car stands before the held button means reverse, `free` = the same with something in front of the nose that it has just run into. Letting go once while it stands is reverse at once. */
export interface BrakeFeel { readonly low: number; readonly from: number; readonly to: number; readonly top: number; readonly bite: number; readonly rest: number; readonly free: number }
export const BRAKE: Record<'road' | 'arena', BrakeFeel> = {
  /** 100 mph to zero in a good three seconds, a tap of a fifth of a second takes 5 mph. Before (0.35, 0.8 s, 0.85) it was 2.0 s: a wall. */ road: { low: 0.42, from: 0.2, to: 1.1, top: 0.6, bite: 2, rest: 1, free: 0.35 },
  /** There BRAKE is the button for ramming tail first: quick, and hardly a pause. */ arena: { low: 0.35, from: 0, to: 0.35, top: 1, bite: 1, rest: 0.1, free: 0.1 },
};
/** Seconds held -> how much brake, 0..1. */
export const ramp = (t: number, F: BrakeFeel = BRAKE.road): number => { const k = clamp((t - F.from) / (F.to - F.from), 0, 1); return F.low + (F.top - F.low) * k * k * (3 - 2 * k); };
export class BrakePedal { private t = -1; /** Once per picture. */ step(down: boolean, dt: number, F: BrakeFeel = BRAKE.road): number { if (!down) { this.t = -1; return 0; } this.t = this.t < 0 ? 0 : this.t + dt; return ramp(this.t, F); } }

/** A button for steering, 0 to full in a fifth of a second; quicker back, quickest across. */
export const lever = (now: number, want: number, dt: number, rise = 5): number => approach(now, want, dt * (want === 0 ? 7 : Math.sign(want) !== Math.sign(now) && now !== 0 ? 11 : rise));
/** SHIFT, X and the like: held is on, but an empty bar puts it out until it has been let go. */
export class Latch { private out = false; read(down: boolean): boolean { if (!down) this.out = false; return down && !this.out; } spent(): void { this.out = true; } }
/** Hands on: turbo is held and there is nothing in the bar (three hundredths left do not light it again), or the car is a wreck: a turbo ends with the car. Then the held button is gas, and turbo waits for a new double tap, also when the bar fills up meanwhile or the car is back on the road. game.ts asks in every step. */
export const dry = (p: { boosting: boolean; wrecked: boolean; stun: number; boost: number; shotMode: boolean; slipReady: number; freeShot: number }, i: { readonly drive: { boost: boolean }; readonly override: unknown }): boolean => i.drive.boost && !i.override && (p.wrecked || (!p.boosting && p.stun < 0.3 && p.boost <= (p.shotMode ? 0.03 : 0.05) && !(p.slipReady > 0 || p.freeShot > 0)));
