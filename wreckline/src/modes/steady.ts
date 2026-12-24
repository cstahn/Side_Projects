import type { ModeView } from '../core/contracts';
import type { V3, Vehicle } from '../core/types';
import { headingOf, wrapPi } from '../core/math';

/** Nearer than this, and the way by road is a long way round: go for the place itself. In a street the next corner is the better advice until much later. */ const CLOSE = 70;
/** Seconds the car has to be back on its way before the sign gives orders again. */ const CALM = 0.6;
/**
 * STEADY: the last word on what the sign says. It knows two states and nothing in between.
 *
 *   on the way    the turns of the planned way: LEFT 120 YD, LEFT NOW, THEN RIGHT
 *   off course    a compass needle straight to the place, and how far it is. No turn orders, no MISSED, no numbers of some way round. It cannot
 *                 contradict itself, because where a place is does not change. TURN ROUND only when the place really lies behind the car.
 *
 * Off course is: off the roads, facing away from the planned way, or right beside the place while the road to it goes a long way round. The needle comes at
 * once, the orders only when the car has been on its way for a moment. The number under a name is always the straight distance, in both states.
 */
export class Steady {
  /** The needle is up. */ needle = false; private calm = 9; private fresh = 0; private back = false; private backT = 0; private readonly to: V3 = { x: 0, y: 0, z: 0 };
  /** The car was put on the road facing the right way, or there is a new place: orders at once. */
  clear(): void { this.fresh = 5; this.needle = this.back = false; this.calm = 9; this.backT = 0; }
  /** `road` = metres by road, `off` = off the roads. */
  step(v: Vehicle, mv: ModeView, to: V3, road: number, off: boolean, dt: number): void {
    const dx = to.x - v.pos.x, dz = to.z - v.pos.z, air = Math.hypot(dx, dz), wide = Math.abs(wrapPi(headingOf(dx, dz) - headingOf(v.fwd.x, v.fwd.z))); mv.left = air; mv.missed = null; this.fresh -= dt;
    const late = this.fresh > 4.2 && !!mv.turn && mv.turn.dist < v.speed * 0.9 && Math.abs(mv.turn.angle) > 0.6; /* a job taken right on top of a crossing: too late for an order */ if (late) mv.turn = mv.turn2 = mv.then = null; const odd = off || !!mv.around || (this.fresh <= 0 && air < (this.needle ? CLOSE + 15 : CLOSE) && road > air * 2.5 + 90); if (odd) { this.calm = 0; if (!v.wrecked) this.needle = true; } else if ((this.calm += dt) > CALM) this.needle = false;
    if (!this.needle) { this.back = false; this.backT = 0; mv.compass = false; mv.around = false; return; }
    this.backT = wide > 2.1 && air > 14 ? this.backT + dt : 0; if (this.back ? wide < 1.4 : this.backT > 0.3) this.back = !this.back;
    mv.compass = true; mv.around = this.back; mv.turn = mv.turn2 = mv.then = null; Object.assign(this.to, to); mv.aim = this.to;
  }
}
