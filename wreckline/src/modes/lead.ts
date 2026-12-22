/**
 * LEAD: what a player is told about the way ahead.
 *   Bends  finds the next sharp corner on a strip of road (ModeView.turn). Races, duels and free roam use the same one, and game.ts lifts the gas for it.
 *   Lead   leads to ONE place in free roam, a job or a goal of the player's own: line for the maps, arrow, metres left, corners.
 * Races have a Way (src/rivals/open.ts) instead of a Lead, because they lead to more than one place.
 */
import type { Game } from '../core/contracts';
import type { V3, Vehicle } from '../core/types';
import { clamp, headingOf, wrapPi } from '../core/math';
import { Ruler, Strip, type CoursePoint } from '../rivals/course';
import type { Goal, Nav, Taste } from '../rivals/nav';
import { inSight, straightOn } from './streets';

/** A bend counts from this curve on (1/m), and is sharp from this angle on (50 degrees). REACH = how far ahead it is told. */
const CURVE = 1 / 75, SHARP = 0.87, REACH = 160;
export class Bends {
  private s0 = -1; private s1 = -1; private angle = 0; private S: Strip | null = null; private out = { dist: 0, angle: 0 };
  clear(): void { this.S = null; this.s0 = this.s1 = -1; }
  /** Looks for the next one, from s metres on. Ten times a second is plenty. */
  look(S: Strip, s: number): void {
    if (S === this.S && this.s0 >= 0 && s > this.s0 && s < this.s1) return; /* in the middle of it: it stays the one it is */ this.S = S; this.s0 = this.s1 = -1; const st = S.step, end = Math.min(S.n - 1, Math.ceil((s + REACH + 10) / st)); let i = Math.max(0, Math.floor(s / st));
    while (i < end) {
      const b = S.bend[i]; if (Math.abs(b) < CURVE) { i++; continue; } const sg = b > 0 ? 1 : -1; let sum = 0, last = i; for (let k = i; k < S.n && (k - last) * st < 9; k++) { const c = S.bend[k] * sg; if (c > CURVE) { sum += c * st; last = k; } else if (c < -CURVE) break; } // short straight bits belong to it
      if (sum > SHARP) { this.s0 = i * st; this.s1 = (last + 1) * st; this.angle = -sum * sg; return; } i = last + 1;
    }
  }
  /** Every step: metres to where it starts and what is left of the angle. Null = none, or the car is not on that way. */
  read(S: Strip, s: number, v: Vehicle): { dist: number; angle: number } | null {
    if (S !== this.S) this.look(S, s); const o = this.out; if ( this.s0 < 0 || s > this.s1 + 2 || this.s0 - s > REACH) return null; const h = v.speed > 7 ? headingOf(v.vel.x, v.vel.z) : headingOf(v.fwd.x, v.fwd.z), off = (at: number) => Math.abs(wrapPi(S.heading(at) - h));
    if (off(s) > 1.05 && (s < this.s0 || off(Math.max(0, this.s0 - 4)) > 1.05)) return null; // running wide in the bend itself still counts as being on the way
    if (s <= this.s0) { o.dist = this.s0 - s; o.angle = this.angle; return o; } const rest = wrapPi(S.heading(Math.min(S.len, this.s1 + 3)) - h); if (Math.abs(rest) < 0.45 || rest * this.angle < 0) return null; o.dist = 0; o.angle = rest; return o;
  }
}

/**
 * Where the arrow points: a place on the road 60 to 90 m ahead. Round a long curve it comes closer, so that the straight line to it stays on the road
 * and does not cross the inner barrier. A sharp corner is another matter: that one it announces from afar, by pointing round it.
 */
export function ahead(S: Strip, s: number, v: Vehicle, sharp: boolean, out: V3): number {
  const far = clamp(48 + v.speed * 0.9, 60, 90); let d = far; if (!sharp) for (; d > 26; d -= 8) { S.place(s + d, 0, out); const dx = out.x - v.pos.x, dz = out.z - v.pos.z, l = Math.hypot(dx, dz) || 1; let ok = true; for (let k = 1; ok && k < 4; k++) { const q = s + (d * k) / 4; ok = Math.abs((S.read(S.x, q) - v.pos.x) * dz - (S.read(S.z, q) - v.pos.z) * dx) / l < S.read(S.half, q) * 0.45; } if (ok) break; }
  S.place(s + d, 0, out); return s + d;
}
const TASTE: Taste = { cut: () => 1.4 }, RULE = new Ruler();
export class Lead {
  /** For the maps, from the car to the place. */ route: V3[] | undefined; /** Where the arrow points. */ readonly aim: V3 = { x: 0, y: 0, z: 0 }; /** Metres left by road. */ left = 0; turn: { dist: number; angle: number } | null = null;
  private S: Strip | null = null; private s = 0; private goal: Goal | null = null; private at: V3 = { x: 0, y: 0, z: 0 }; private bends = new Bends(); private planT = 0; private age = 0; private lineT = 0; private tick = 0; private offT = 0; private seen = false; private pts: CoursePoint[] = [];
  /** Forget the way: the place is another one. */
  clear(): void { this.S = null; this.goal = null; this.route = undefined; this.turn = null; this.bends.clear(); this.planT = this.lineT = this.offT = 0; this.tick = 0; this.seen = false; }
  /** Every step while there is somewhere to go. The place may move. */
  step(g: Game, nav: Nav | null, v: Vehicle, to: V3, dt: number): void {
    const air = Math.hypot(to.x - v.pos.x, to.z - v.pos.z), moved = !this.goal || Math.hypot(to.x - this.at.x, to.z - this.at.z) > 12; this.planT -= dt; this.lineT -= dt; this.age += dt; const S = this.S;
    if (S) { let q = RULE.project(S, v.pos.x, v.pos.z, this.s); if (q.err > 2.5) q = RULE.scan(S, v.pos.x, v.pos.z, Math.max(0, this.s - 50), Math.min(S.len, this.s + 70)); this.s = q.s; const lost = Math.abs(q.side) > S.read(S.half, q.s) + 3 || q.err > 4 || (v.speed > 7 && Math.abs(wrapPi(S.heading(q.s) - headingOf(v.vel.x, v.vel.z))) > 1.9); this.offT = lost ? this.offT + dt : 0; }
    const busy = !!this.turn && this.turn.dist < 15; // nobody changes the plan in the middle of a corner
    if (nav && this.planT <= 0 && (!S || moved || this.offT > 0.8 || (this.age > 6 && !busy))) { this.planT = 1; this.plan(nav, v, to); }
    if ((this.tick -= dt) <= 0) { this.tick = 0.1; this.seen = (!this.S || straightOn(air, this.S.len - this.s)) && air < 220 && inSight(g, v, to); if (this.S) this.bends.look(this.S, this.s); const R = this.S; if (this.seen || !R || ahead(R, this.s, v, !!this.turn && this.turn.dist < 90, this.aim) >= R.len) Object.assign(this.aim, to); }
    this.turn = this.S && this.offT <= 0 ? this.bends.read(this.S, this.s, v) : null; this.left = this.S ? Math.max(air, this.S.len - this.s) : air;
    if (this.lineT <= 0) { this.lineT = 1; this.line(v, to); }
  }
  private plan(nav: Nav, v: Vehicle, to: V3): void {
    this.age = 0; if (!this.goal || Math.hypot(to.x - this.at.x, to.z - this.at.z) > 12) { Object.assign(this.at, to); this.goal = onRoads(nav, to); } const h = v.speed > 5 ? headingOf(v.vel.x, v.vel.z) : headingOf(v.fwd.x, v.fwd.z), s = nav.snap(v.pos, h, 160), r = s && nav.find(s, this.goal, TASTE, v.speed); this.bends.clear(); this.offT = 0; if (!r) { this.S = null; return; }
    this.pts.length = 0; nav.trace({ ...r, s0: Math.max(0, r.s0 - 16) }, this.pts); if (this.pts.length < 2) { this.S = null; return; } this.S = new Strip(this.pts, false, null, 0, -30, true); this.s = RULE.scan(this.S, v.pos.x, v.pos.z, 0, Math.min(90, this.S.len)).s; this.lineT = 0; this.tick = 0;
  }
  private line(v: Vehicle, to: V3): void { const S = this.S; if (!S) { this.route = undefined; return; } const out: V3[] = [{ x: v.pos.x, y: v.pos.y, z: v.pos.z }]; for (let s = this.s + 14; s < S.len - 6; s += 14) out.push(S.place(s, 0, { x: 0, y: 0, z: 0 })); out.push({ x: to.x, y: to.y, z: to.z }); this.route = out; }
}
/** A place on the map as a goal on the roads. Its height may be unknown (a tap on the map). */
export function onRoads(nav: Nav, p: V3): Goal { const g = nav.goal(p, 14); return g.off ? nav.goal({ x: p.x, z: p.z }, 14) : g; }
