import { clamp, clamp01, damp, lerp, smooth } from '../core/math';
import type { EngineState } from '../core/contracts';
import type { Vehicle } from '../core/types';

/** Which engine each car has: every hero car its own. "@1.2" plays the same engine that much higher. */
export const CAR_VOICE: Record<string, string> = {
  rivet: 'muscle', pico: 'tuner', tusk: 'diesel@1.12', vesper: 'gt', dunerat: 'buggy', ballast: 'hauler', switchblade: 'wedge', lastsupper: 'van',
  oldflame: 'rod', meter: 'cab', towtruck: 'wrecker', highchair: 'monster', nightbus: 'coach', premium: 'rig',
};
interface Box { gears: number[]; idle: number; shift: number; up: number; down: number }
/** gears = speed in each gear at full revs, as a share of boost speed. Short first gears give that quick run up through the box. */
const BOX: Record<string, Box> = {
  muscle: { gears: [0.17, 0.31, 0.47, 0.67, 1.04], idle: 0.09, shift: 0.24, up: 0.93, down: 0.42 },
  tuner: { gears: [0.14, 0.25, 0.38, 0.53, 0.72, 1.04], idle: 0.09, shift: 0.15, up: 0.95, down: 0.48 },
  diesel: { gears: [0.13, 0.24, 0.38, 0.57, 0.79, 1.06], idle: 0.12, shift: 0.32, up: 0.88, down: 0.44 },
  buggy: { gears: [0.2, 0.38, 0.62, 1.04], idle: 0.1, shift: 0.2, up: 0.94, down: 0.42 },
  gt: { gears: [0.17, 0.3, 0.44, 0.6, 0.79, 1.05], idle: 0.08, shift: 0.13, up: 0.95, down: 0.46 },
  wedge: { gears: [0.15, 0.26, 0.39, 0.54, 0.73, 1.04], idle: 0.1, shift: 0.09, up: 0.96, down: 0.5 },
  hauler: { gears: [0.11, 0.21, 0.34, 0.52, 0.76, 1.06], idle: 0.12, shift: 0.38, up: 0.86, down: 0.44 },
  van: { gears: [0.18, 0.35, 0.6, 1.05], idle: 0.11, shift: 0.3, up: 0.92, down: 0.42 },
  rod: { gears: [0.22, 0.41, 0.67, 1.03], idle: 0.09, shift: 0.26, up: 0.94, down: 0.4 },
  cab: { gears: [0.16, 0.3, 0.47, 0.7, 1.05], idle: 0.11, shift: 0.22, up: 0.9, down: 0.44 },
  wrecker: { gears: [0.12, 0.21, 0.33, 0.49, 0.72, 1.05], idle: 0.14, shift: 0.3, up: 0.93, down: 0.5 },
  monster: { gears: [0.21, 0.39, 0.65, 1.05], idle: 0.1, shift: 0.28, up: 0.96, down: 0.42 },
  coach: { gears: [0.15, 0.29, 0.5, 0.76, 1.08], idle: 0.12, shift: 0.42, up: 0.84, down: 0.46 },
  rig: { gears: [0.1, 0.17, 0.27, 0.41, 0.6, 0.82, 1.06], idle: 0.11, shift: 0.36, up: 0.88, down: 0.5 },
  electric: { gears: [1.1], idle: 0, shift: 0, up: 2, down: -1 },
};

/** What the car does; how hard the discs are held, 0..1; and whether the driver has let go of the gas (between two gears the load drops too, but that is no rolling). */
export interface Drive extends EngineState { brake?: number; coast?: boolean }
/**
 * The game's cars have no gears. This pretends they do: from speed, throttle, sliding and air time it works out what a
 * believable engine would be doing. Used for the sound and useful for the rev counter.
 */
export class Gearbox {
  gear = 1; rpm = 0.1; load = 0;
  /** Seconds left of the current shift. */ shifting = 0;
  readonly state: Drive = { rpm: 0, load: 0, gear: 1, speed: 0, boost: 0, skid: 0, scrape: 0, air: false, wet: 0, brake: 0 };
  private hold = 0; private launch = 0; private boost = 0; /** Seconds left of the blip of gas between two gears on the way down. */ private blip = 0; private surge = 0; /** A beaten-up engine drops out for a moment now and then. */ private miss = 0;
  reset(): void { this.gear = 1; this.rpm = 0.12; this.load = 0; this.shifting = 0; this.hold = 0; this.boost = 0; this.blip = this.surge = 0; }

  update(v: Vehicle, voice: string, dt: number, wet: number, scrape: number): EngineState {
    const b = BOX[voice.split('@')[0]] ?? BOX.muscle, top = Math.max(20, v.def.handling.boostSpeed), fwd = Math.abs(v.fwdSpeed), back = v.fwdSpeed < -1.5, k = fwd / top, s = this.state, air = v.grounded === 0 && v.airTime > 0.12;
    const gas = v.wrecked ? 0 : back ? clamp01(v.input.brake) : clamp01(v.input.throttle), want = v.boosting ? 1 : gas * (v.input.brake > 0.3 && !back ? 0.15 : 1);
    if (dt > 0) {
      this.hold = Math.max(0, this.hold - dt); this.shifting = Math.max(0, this.shifting - dt);
      if (back) this.gear = 1;
      else if (!air && this.hold === 0) {
        const r = k / b.gears[this.gear - 1];
        if (r > b.up && this.gear < b.gears.length && want > 0.2) { this.gear++; this.shifting = b.shift; this.hold = 0.45; }
        else if (this.gear > 1 && k / b.gears[this.gear - 2] < (want > 0.6 ? b.down + 0.24 : b.down)) { this.gear--; this.shifting = b.shift * 0.4; this.hold = 0.28; if (b.shift) this.blip = 0.15; }
      }
      const slide = clamp01(Math.abs(v.latSpeed) / 14) * (v.grounded > 0 ? 1 : 0), wheel = k / b.gears[Math.min(this.gear, b.gears.length) - 1];
      let target = Math.max(b.idle, wheel);
      this.launch = k < b.gears[0] * 0.5 && want > 0.5 ? 1 : damp(this.launch, 0, 5, dt); // clutch slip off the line
      target = Math.max(target, this.launch * want * 0.5); if (v.drifting) target += (0.1 + slide * 0.14) * want; if (air) target = Math.max(target, lerp(0.35, 0.99, want)); if (v.boosting && this.boost < 0.3) this.surge = 0.13; this.surge = damp(this.surge, 0, 2.6, dt); if (v.boosting) target += 0.04 + this.surge; if (this.blip > 0) { this.blip -= dt; target += 0.12; }
      if (v.wrecked) target = 0;
      const rate = this.shifting > 0 ? 16 : air ? 6 : target > this.rpm ? 11 : 8; this.rpm = damp(this.rpm, clamp(target, 0, 1.03), rate, dt);
      if (want > 0.5 && this.rpm > 0.985 && !v.wrecked) this.rpm -= 0.035 * Math.random();                       // the limiter stutters
      this.load = damp(this.load, this.blip > 0 ? 0.75 : this.shifting > 0 ? 0.05 : want, want > this.load ? 14 : 18, dt); this.boost = damp(this.boost, v.boosting && !v.wrecked ? 1 : 0, v.boosting ? 12 : 6, dt);
    }
    if (dt > 0 && !v.wrecked && v.health < 0.35) { if (this.miss > 0) { this.miss -= dt; this.load *= 0.45; this.rpm *= 0.985; } else if (Math.random() < dt * (1.5 + 8 * (0.35 - v.health))) this.miss = 0.05 + Math.random() * 0.07; }
    // sideways slip in degrees-ish: grip driving is quiet, a held drift sings, a spin screams
    const slip = v.grounded > 0 && v.speed > 4 ? clamp01((Math.abs(v.latSpeed) - 1.6) / 9) : 0, on = !back && !v.wrecked && v.grounded > 1 ? clamp01(v.input.brake) : 0, lock = smooth(0.45, 0.65, on) * smooth(6, 14, fwd) * 0.44; // BRAKE comes on softly (core/pedals.ts), so the tyres begin to sing by and by and not at once
    s.rpm = this.rpm; s.load = this.load; s.gear = back ? -1 : this.gear; s.speed = v.speed; s.boost = this.boost; s.skid = v.wrecked ? slip * 0.6 : Math.max(slip, lock, v.drifting ? 0.45 : 0, this.launch > 0.8 && want > 0.8 && fwd > 1 && k < 0.05 ? 0.5 : 0);
    s.coast = want < 0.1 && !back && !v.wrecked; s.brake = damp(s.brake ?? 0, on * smooth(1.5, 9, fwd), on > (s.brake ?? 0) ? 9 : 14, Math.max(0, dt)); s.scrape = scrape; s.air = air; s.wet = wet;
    return s;
  }
}
