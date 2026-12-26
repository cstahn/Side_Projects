/** LAP OF HONOUR: when the flag has dropped the car drives itself, sideways where it can, until the next run. In menus it stands still. */
import type { Vehicle } from '../core/types';
import type { Game } from '../core/contracts';
import { Chauffeur } from '../rivals/chauffeur';
import { headingOf, wrapPi } from '../core/math';

export const aim = (v: Vehicle, x: number, z: number): number => wrapPi(headingOf(x - v.pos.x, z - v.pos.z) - headingOf(v.fwd.x, v.fwd.z));

export class Honour {
  mode: 'off' | 'lap' | 'donut' | 'park' = 'off'; private t = 0; private hands: Chauffeur;
  constructor(private g: Game) { this.hands = new Chauffeur(g); }
  /** On through the city, nicely. */ lap(): void { this.mode = 'lap'; this.t = 0; this.hands.stroll(29); }
  donut(): void { this.mode = 'donut'; this.t = 0; }
  park(): void { if (this.mode !== 'off') this.mode = 'park'; }
  stop(): void { this.mode = 'off'; this.hands.drop(); }
  step(dt: number): void {
    const g = this.g, v = g.vehicles.player; if (!v) return; this.t += dt; let steer = 0, throttle = 0, brake = 0, drift = false;
    if (this.mode === 'off' || this.mode === 'park' || v.wrecked) { brake = v.fwdSpeed > 1.5 ? 0.6 : 0; } // never brake at a standstill: that is reverse gear
    else if (this.mode === 'donut') { // a big smoky circle on the spot
      drift = v.speed > 4 && v.speed < 15; steer = 1; throttle = v.speed < 11 ? 1 : 0.2; brake = v.speed > 20 ? 0.8 : 0;
    } else { this.hands.step(dt); const o = this.hands.out; steer = o.steer; throttle = o.throttle; brake = o.brake; drift = o.drift; }
    for (const d of [g.input.drive, v.input]) { d.steer = steer; d.throttle = throttle; d.brake = brake; d.drift = drift; d.boost = false; d.pitch = 0; }
  }
}
