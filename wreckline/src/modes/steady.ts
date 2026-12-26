import type { ModeView } from '../core/contracts';
import type { V3, Vehicle } from '../core/types';
import { headingOf, wrapPi } from '../core/math';

/** Nearer than this, and the way by road is a long way round: go for the place itself. In a street the next corner is the better advice until much later. */ const CLOSE = 70;
/** Seconds the car has to be back on its way before the sign gives orders again. */ const CALM = 0.6;
/**
 * STEADY: the last word on what the sign says. It knows two states and nothing in between.
 *
 *   on the way    the turns of the planned way: LEFT 120 YD, LEFT NOW, THEN RIGHT
 *   off course    a compass needle and how far it is. No turn orders, no MISSED, no numbers of some way round. When the place is in sight it points at the
 *                 place. When it is not, a needle to it leads into walls and across the desert: then it points at the nearest bit of the way one can drive
 *                 to (`by`), and the sign says BACK TO THE ROAD (`via`). Nothing to drive to: the place itself. TURN ROUND only when that point really lies behind the car, and off the roads only when the place does as well.
 *
 * Off course is: off the roads, facing away from the planned way, or right beside the place while the road to it goes a long way round. The needle comes at
 * once, the orders only when the car has been on its way for a moment. The number is always the straight distance to what the needle or the name means.
 */
export class Steady {
  /** The needle is up. */ needle = false; private calm = 9; private fresh = 0; private back = false; private backT = 0; private readonly to: V3 = { x: 0, y: 0, z: 0 };
  /** The car was put on the road facing the right way, or there is a new place: orders at once. `put` = it was put there: then no corner is too near to be told, the first picture shows the next one. */
  clear(put = false): void { this.fresh = put ? 4.2 : 5; this.needle = this.back = false; this.calm = 9; this.backT = 0; }
  /** `road` = metres by road, `off` = off the roads. */
  step(v: Vehicle, mv: ModeView, to: V3, road: number, off: boolean, dt: number, /** The way back when the place itself is not in sight. Null = it is. */ by: V3 | null = null): void {
    mv.via = false;
    const dx = to.x - v.pos.x, dz = to.z - v.pos.z, air = Math.hypot(dx, dz), wide = Math.abs(wrapPi(headingOf(dx, dz) - headingOf(v.fwd.x, v.fwd.z))); mv.left = air; mv.missed = null; this.fresh -= dt;
    const late = this.fresh > 4.2 && !!mv.turn && mv.turn.dist < v.speed * 0.9 && Math.abs(mv.turn.angle) > 0.6; /* a job taken right on top of a crossing: too late for an order */ if (late) mv.turn = mv.turn2 = mv.then = null; const odd = off || !!mv.around || (this.fresh <= 0 && air < (this.needle ? CLOSE + 15 : CLOSE) && road > air * 2.5 + 90); if (odd) { this.calm = 0; if (!v.wrecked) this.needle = true; } else if ((this.calm += dt) > CALM) this.needle = false;
    if (by && Math.hypot(by.x - to.x, by.z - to.z) < 1) by = null; if (by && off && wide < 1.3 && Math.abs(wrapPi(headingOf(by.x - v.pos.x, by.z - v.pos.z) - headingOf(v.fwd.x, v.fwd.z))) > 2.1) by = null; /* the road lies behind, the place ahead: on to the place */ const P = by ?? to; if (!this.needle) { this.back = false; this.backT = 0; mv.compass = false; mv.around = false; return; }
    const px = P.x - v.pos.x, pz = P.z - v.pos.z, l = by ? Math.hypot(px, pz) : air, turn = by ? Math.abs(wrapPi(headingOf(px, pz) - headingOf(v.fwd.x, v.fwd.z))) : wide; if (by && off) { mv.via = true; mv.left = l; }
    this.backT = turn > 2.1 && l > 14 ? this.backT + dt : 0; if (this.back ? turn < 1.4 : this.backT > 0.3) this.back = !this.back;
    mv.compass = true; mv.around = this.back; mv.turn = mv.turn2 = mv.then = null; Object.assign(this.to, P); mv.aim = this.to;
  }
}
