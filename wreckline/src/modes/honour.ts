/** LAP OF HONOUR: when the flag has dropped the car drives itself, sideways where it can, until the next run. In menus it stands still. */
import type { Vehicle } from '../core/types';
import type { Game } from '../core/contracts';
import type { Track, Where } from '../rivals/course';
import { clamp, headingOf, wrapPi } from '../core/math';

const p = { x: 0, y: 0, z: 0 };
export const aim = (v: Vehicle, x: number, z: number): number => wrapPi(headingOf(x - v.pos.x, z - v.pos.z) - headingOf(v.fwd.x, v.fwd.z));

export class Honour {
  mode: 'off' | 'lap' | 'donut' | 'park' = 'off'; private track: Track | null = null; private at: Where | null = null; private t = 0;
  constructor(private g: Game) {}
  lap(track: Track, at: Where): void { this.track = track; this.at = at; this.mode = 'lap'; this.t = 0; }
  donut(): void { this.mode = 'donut'; this.t = 0; }
  park(): void { if (this.mode !== 'off') this.mode = 'park'; }
  stop(): void { this.mode = 'off'; this.track = null; this.at = null; }
  step(dt: number): void {
    const g = this.g, v = g.vehicles.player; if (!v) return; this.t += dt; let steer = 0, throttle = 0, brake = 0, drift = false;
    if (this.mode === 'off' || this.mode === 'park' || v.wrecked) { brake = v.fwdSpeed > 1.5 ? 0.6 : 0; } // never brake at a standstill: that is reverse gear
    else if (this.mode === 'donut') { // a big smoky circle on the spot
      drift = v.speed > 4 && v.speed < 15; steer = 1; throttle = v.speed < 11 ? 1 : 0.2; brake = v.speed > 20 ? 0.8 : 0;
    } else {
      const T = this.track!, w = this.at!, S = w.strip; T.follow(w, v.pos, dt); S.place(w.s + 8 + v.speed * 0.55, 0, p); const e = aim(v, p.x, p.z), far = Math.abs(wrapPi(S.heading(w.s + 34) - S.heading(w.s + 4)));
      steer = clamp(-e * 2.2, -1, 1); drift = Math.abs(e) > 0.22 && v.speed > 16; const want = far > 0.5 ? 22 : 31; throttle = v.speed < want ? 1 : 0; brake = v.speed > want + 6 && !drift ? 0.7 : 0;
    }
    for (const d of [g.input.drive, v.input]) { d.steer = steer; d.throttle = throttle; d.brake = brake; d.drift = drift; d.boost = false; d.pitch = 0; }
  }
}
