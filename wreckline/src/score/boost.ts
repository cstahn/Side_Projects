import type { Vehicle } from '../core/types';
import type { Game } from '../core/contracts';
import { BOOST, WATCH } from './tuning';

/** Who gets how much boost. Vehicles only spend it. */
export class BoostBank {
  /** Length of the bar at the start of a run. Nitro upgrades slow the drain instead (Car.up_nitro in src/vehicle/sim.ts). */
  readonly base = 1;
  private near: Vehicle[] = [];
  private turn = 0;
  constructor(private g: Game) {}

  /** Fresh bar for a new run or a new car. */
  begin(v: Vehicle, start: number = BOOST.start): void { if ((v as { shotMode?: boolean }).shotMode) start = 1; /* a race starts with all three shots */ v.boostMax = this.base; v.boost = Math.min(v.boostMax, start * this.base); }
  /** In races the bar is three nitro shots, and a shot is worth a lot more than two seconds of burning: they come back at less than half the speed. */
  give(v: Vehicle, amount: number): void { if ((v as { shotMode?: boolean }).shotMode) amount *= 0.42; if (amount > 0 && !v.wrecked) v.boost = Math.min(v.boostMax, v.boost + (v.boosting ? amount * BOOST.whileBoosting : amount)); }
  stretch(v: Vehicle, amount: number): void { v.boostMax = Math.min(this.base * BOOST.maxStretch, v.boostMax + amount); }

  /** One rival per step: with six rivals each is looked at ten times a second. */
  rivals(dt: number): void {
    const list = this.g.rivals?.list; if (!list || !list.length) return;
    this.turn = (this.turn + 1) % list.length;
    const v = list[this.turn].vehicle, t = dt * list.length;
    if (!v || v.wrecked || v.speed < 12) return;
    let rate: number = v.speed > 20 ? BOOST.rivalCruise : 0;
    if ((v.drifting && v.speed > WATCH.driftSpeed) || v.airTime > WATCH.airPay) rate += BOOST.rivalStyle;
    const near = this.g.vehicles.nearby(v.pos, 16, this.near);
    let draft = false, busy = false;
    for (let i = 0; i < near.length; i++) {
      const o = near[i]; if (o === v || o.wrecked) continue;
      if (!draft && isDrafting(v, o)) draft = true;
      if (!busy && o.kind === 'traffic' && Math.hypot(o.pos.x - v.pos.x, o.pos.z - v.pos.z) < 6 && Math.hypot(o.vel.x - v.vel.x, o.vel.z - v.vel.z) > WATCH.relSpeed) busy = true;
    }
    if (draft) rate += BOOST.rivalDraft;
    if (busy) rate += BOOST.rivalTraffic * 4; // it only lasts a moment
    this.give(v, rate * t);
  }
}

/** Is v close behind o, pointing the same way, both fast? */
export function isDrafting(v: Vehicle, o: Vehicle): boolean {
  if (v.speed < WATCH.draftSpeed || o.speed < WATCH.draftOther || v.grounded === 0) return false;
  const dx = o.pos.x - v.pos.x, dy = o.pos.y - v.pos.y, dz = o.pos.z - v.pos.z;
  const ahead = dx * v.fwd.x + dy * v.fwd.y + dz * v.fwd.z - v.def.half.z - o.def.half.z;
  if (ahead < 0 || ahead > WATCH.draftRange || Math.abs(dy) > 3) return false;
  if (Math.abs(dx * v.right.x + dy * v.right.y + dz * v.right.z) > WATCH.draftSide) return false;
  return v.fwd.x * o.fwd.x + v.fwd.y * o.fwd.y + v.fwd.z * o.fwd.z > WATCH.draftAlign;
}
