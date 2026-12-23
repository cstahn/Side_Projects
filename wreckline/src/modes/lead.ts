/**
 * LEAD: what a player is told about the way ahead.
 *   Bends  finds the next bend on a strip of road (ModeView.turn and .then) and points the arrow round it. Races, duels and free roam use the same one; game.ts lifts the gas for it.
 *   Metres is the steady number under the arrow (ModeView.left).
 *   Lead   leads to ONE place in free roam, a job or a goal of the player's own: line for the maps, arrow, metres left, corners.
 * Races have a Way (src/rivals/open.ts) instead of a Lead, because they lead to more than one place.
 */
import type { Game } from '../core/contracts';
import type { V3, Vehicle } from '../core/types';
import { clamp, headingOf, wrapPi } from '../core/math';
import { Ruler, Strip, type CoursePoint } from '../rivals/course';
import type { Goal, Nav, Taste } from '../rivals/nav';
import { footing, inSight, straightOn } from './streets';

/** A bend counts from this curve on (1/m), and is told from this angle on (35 degrees). TURN = how far ahead view.turn tells it; REACH = how far we look. */
const CURVE = 1 / 75, BEND = 0.61, TURN = 250, REACH = 260, /** A normal car turns in so many metres before the middle of a crossing: about at the stop line. */ LINE = 16;
export interface Bend { dist: number; angle: number; /** Where the two streets cross, the heading of the new one, and half its width: enough to drive the arc, also where the road just bends and no crossing is on the map. */ x: number; z: number; to: number; half: number }
const bend = (): Bend => ({ dist: 0, angle: 0, x: 0, z: 0, to: 0, half: 8 });
interface Found { /** Metres on the strip: where the curve begins, where it ends, and where a normal car turns in. -1 = none. */ s0: number; s1: number; at: number; angle: number; /** Where the two streets cross, the way on from there, half its width. */ x: number; z: number; to: number; half: number }
const none = (): Found => ({ s0: -1, s1: -1, at: -1, angle: 0, x: 0, z: 0, to: 0, half: 8 }), A: V3 = { x: 0, y: 0, z: 0 }, E: V3 = { x: 0, y: 0, z: 0 };
/** The first bend of more than 35 degrees that begins at or after s. Short straight bits belong to it. */
function find(S: Strip, s: number, end: number, until: number, o: Found): boolean {
  const st = S.step, n = Math.min(S.n - 1, Math.ceil(end / st)); o.s0 = o.s1 = o.at = -1; let i = Math.max(0, Math.floor(s / st));
  while (i < n) {
    const b = S.bend[i]; if (Math.abs(b) < CURVE) { i++; continue; } if (i * st > until) return false; const sg = b > 0 ? 1 : -1; let sum = 0, last = i; for (let k = i; k < S.n && (k - last) * st < 9; k++) { const c = S.bend[k] * sg; if (c > CURVE) { sum += c * st; last = k; } else if (c < -CURVE) break; }
    if (sum <= BEND) { i = last + 1; continue; } o.s0 = i * st; o.s1 = Math.min(S.len, (last + 1) * st); o.angle = -sum * sg;
    // where the line of this street meets the line of the next one: the middle of the crossing. In a long sweep of the road the wheel goes over where it begins
    S.place(Math.max(0, o.s0 - 3), 0, A); S.place(Math.min(S.len, o.s1 + 3), 0, E); const h0 = S.heading(Math.max(0, o.s0 - 3)), h1 = S.heading(Math.min(S.len, o.s1 + 3)), dx = -Math.sin(h0), dz = -Math.cos(h0), ux = -Math.sin(h1), uz = -Math.cos(h1), c = dx * uz - dz * ux, t = Math.abs(c) < 0.2 ? -1 : ((E.x - A.x) * uz - (E.z - A.z) * ux) / c;
    o.to = h1; o.half = S.read(S.half, Math.min(S.len, o.s1 + 3)); if (t > 0 && t < o.s1 - o.s0 + 20) { o.x = A.x + dx * t; o.z = A.z + dz * t; o.at = o.s1 - o.s0 > 48 ? o.s0 : clamp(o.s0 - 3 + t - LINE, o.s0 - LINE, o.s1); } else { S.place((o.s0 + o.s1) / 2, 0, A); o.x = A.x; o.z = A.z; o.at = o.s0; } return true;
  }
  return false;
}
/**
 * The next bend on a strip, also when it comes right after a checkpoint, and the one after that. From 100 m before it, or 2.5 seconds, the arrow points
 * round it (`round`), and from then on until the car is through: braking makes the 2.5 seconds shorter, but the arrow does not flip back for that.
 */
export class Bends {
  private a = none(); private b = none(); private S: Strip | null = null; private out = bend(); private out2 = bend(); private out3 = bend(); private end: V3 = { x: 0, y: 0, z: 0 }; private told: V3 = { x: 1e9, y: 0, z: 0 }; private on = false; private passed = -1; /** There was time to see it coming. */ private fair = false;
  clear(): void { this.S = null; this.a.s0 = this.a.s1 = this.b.s0 = -1; this.on = false; this.told.x = 1e9; this.passed = -1; }
  /** Metres on the strip where the bend begins and ends. -1 = there is none. */ get from(): number { return this.a.s0; } get to(): number { return this.a.s1; }
  /** Looks for the next ones, from s metres on. Ten times a second is plenty. Nothing behind `until` counts: that is the run-out behind the flag. */
  look(S: Strip, s: number, until = Infinity): void {
    const a = this.a; if (S !== this.S) this.passed = -1; else if (a.s0 >= 0 && s > Math.min(a.at, a.s0) && s < a.s1 && this.passed < a.s1) return; /* in the middle of it: it stays the one it is */ this.S = S; const was = a.at, old = this.fair; if (!find(S, Math.max(s, this.passed), s + REACH + 10, until, a)) { this.b.s0 = -1; return; } this.fair = s < a.at - 8 || (old && Math.abs(was - a.at) < 6);
    find(S, a.s1 + 1, s + REACH + 90, until, this.b); S.place(a.s1, 0, this.end); if (Math.hypot(this.end.x - this.told.x, this.end.z - this.told.z) > 16) this.on = false;
  }
  /** Every step: metres to where the wheel goes over (0 in the bend itself) and what is left of the angle. Null = none, or the car is not on that way. */
  read(S: Strip, s: number, v: Vehicle, until = Infinity, reach = TURN): Bend | null {
    if (S !== this.S) this.look(S, s, until); const o = this.out, a = this.a; if (a.s0 < 0 || s > a.s1 + 2 || a.at - s > reach) return null; const h = v.speed > 7 ? headingOf(v.vel.x, v.vel.z) : headingOf(v.fwd.x, v.fwd.z), off = (at: number) => Math.abs(wrapPi(S.heading(at) - h)), in_ = Math.max(0, Math.min(a.s0, a.at) - 4);
    if (off(s) > 1.05 && (s < a.at || off(in_) > 1.05) && off(Math.min(S.len, a.s1 + 3)) > 1.05) return null; // running wide in the bend itself still counts as being on the way
    o.x = a.x; o.z = a.z; o.to = a.to; o.half = a.half; if (s <= a.at) { o.dist = a.at - s; o.angle = a.angle; return o; } const rest = wrapPi(S.heading(Math.min(S.len, a.s1 + 3)) - h);
    if (Math.abs(rest) < 0.4 || rest * a.angle < 0) { if (this.passed >= a.s1) return null; this.passed = a.s1; this.look(S, s, until); return this.read(S, s, v, until, reach); } /* round: on to the next one */ o.dist = 0; o.angle = rest; return o;
  }
  /** The bend after the one read() told, metres from the car as well. For THEN LEFT / THEN RIGHT. */
  second(s: number): Bend | null { if (this.a.s0 < 0 || this.b.s0 < 0) return null; const o = this.out3; const b = this.b; o.dist = Math.max(0, b.at - s); o.angle = b.angle; o.x = b.x; o.z = b.z; o.to = b.to; o.half = b.half; return o; }
  /** Straight on over the crossing, and not turning: this corner is history. `half` = half the width of the street it should have taken. */
  past(S: Strip, s: number, v: Vehicle): boolean {
    const a = this.a; if (S !== this.S || a.s0 < 0 || !this.fair || s < a.at - 6 || v.speed < 5) return false; const h0 = S.heading(Math.max(0, a.s0 - 3)), h = headingOf(v.vel.x, v.vel.z), b = -(v.pos.x - a.x) * Math.sin(h0) - (v.pos.z - a.z) * Math.cos(h0), turned = wrapPi(h - h0) * Math.sign(a.angle);
    return b > S.read(S.half, a.s1) + 3 && b < 90 && turned < 0.6 && turned < Math.abs(a.angle) * 0.6;
  }
  /** The same bend as long as the arrow points round it. */
  then(S: Strip, s: number, v: Vehicle, until = Infinity): Bend | null {
    const b = this.read(S, s, v, until, REACH); if (!b) return null; if (!this.on) { if (b.dist > Math.max(100, v.speed * 2.5)) return null; this.on = true; this.told.x = this.end.x; this.told.z = this.end.z; } return Object.assign(this.out2, b);
  }
  /**
   * Where the arrow points then: round the corner and down the street behind it. For a right angle that is a lean of about 28 degrees from 100 m, 45 from 50 m
   * and 60 at the corner. Not more from afar: a hard LEFT one block too early sends people into the wrong street.
   */
  round(dist: number, out: V3): void { const S = this.S!, q = Math.min(S.len, this.a.s1 + 3), x = S.read(S.tx, q), z = S.read(S.tz, q), l = Math.hypot(x, z) || 1, d = clamp(36 + dist * 0.45, 36, 64); out.x = this.end.x + (x / l) * d; out.y = this.end.y; out.z = this.end.z + (z / l) * d; }
}
/**
 * The number under the arrow, metres to the place by road. It moves with the car, never faster than one can read, up as well as down. Only a new way (another
 * key) sets it at once: a jump is better than a lie.
 */
export class Metres {
  private key = -1; private n = 0;
  clear(): void { this.key = -1; }
  tell(key: number, now: number, speed: number, dt: number): number {
    if (key !== this.key) { this.key = key; return (this.n = now); } const by = this.n - now, most = speed * 1.15 + 4;
    if (by >= 0) this.n -= Math.min(by, (most + Math.min(50, by * 0.4)) * dt); else if (by < -5) this.n += Math.min(-by, most * dt); return this.n;
  }
}

/**
 * Where the arrow points: a place on the road 60 to 90 m ahead. Round a long curve it comes closer, so that the straight line to it stays on the road
 * and does not cross the inner barrier. Corners are another matter: see Bends.round().
 */
export function ahead(S: Strip, s: number, v: Vehicle, out: V3): number {
  const far = clamp(48 + v.speed * 0.9, 60, 90); let d = far; for (; d > 26; d -= 8) { S.place(s + d, 0, out); const dx = out.x - v.pos.x, dz = out.z - v.pos.z, l = Math.hypot(dx, dz) || 1; let ok = true; for (let k = 1; ok && k < 4; k++) { const q = s + (d * k) / 4; ok = Math.abs((S.read(S.x, q) - v.pos.x) * dz - (S.read(S.z, q) - v.pos.z) * dx) / l < S.read(S.half, q) * 0.45; } if (ok) break; }
  S.place(s + d, 0, out); return s + d;
}
const TASTE: Taste = { cut: () => 4, turn: 1.4 }, RULE = new Ruler();
export class Lead {
  /** For the maps, from the car to the place. */ route: V3[] | undefined; /** Where the arrow points. */ readonly aim: V3 = { x: 0, y: 0, z: 0 }; /** Metres left by road. */ left = 0; turn: Bend | null = null; turn2: Bend | null = null; then: Bend | null = null;
  private S: Strip | null = null; private s = 0; private goal: Goal | null = null; private at: V3 = { x: 0, y: 0, z: 0 }; private bends = new Bends(); private metres = new Metres(); private straight = false; private planT = 0; private age = 0; private lineT = 0; private tick = 0; private offT = 0; private seen = false; private pts: CoursePoint[] = []; private plans = 0;
  /** Forget the way: the place is another one. `straight` = the car was just put on the road facing the right way, so do not begin with turning round. */
  clear(straight = false): void { this.straight = straight; this.S = null; this.goal = null; this.route = undefined; this.turn = this.turn2 = this.then = null; this.bends.clear(); this.metres.clear(); this.planT = this.lineT = this.offT = 0; this.tick = 0; this.seen = false; }
  /** Every step while there is somewhere to go. The place may move. */
  step(g: Game, nav: Nav | null, v: Vehicle, to: V3, dt: number): void {
    const air = Math.hypot(to.x - v.pos.x, to.z - v.pos.z), moved = !this.goal || Math.hypot(to.x - this.at.x, to.z - this.at.z) > 12; this.planT -= dt; this.lineT -= dt; this.age += dt; const S = this.S;
    if (S) { let q = RULE.project(S, v.pos.x, v.pos.z, this.s); if (q.err > 2.5) q = RULE.scan(S, v.pos.x, v.pos.z, Math.max(0, this.s - 50), Math.min(S.len, this.s + 70)); this.s = q.s; const lost = Math.abs(q.side) > S.read(S.half, q.s) + 3 || q.err > 4 || (v.speed > 7 && Math.abs(wrapPi(S.heading(q.s) - headingOf(v.vel.x, v.vel.z))) > 1.9); this.offT = lost ? this.offT + dt : 0; }
    const busy = !!this.turn && this.turn.dist < 15; // nobody changes the plan in the middle of a corner
    const past = !!S && !v.wrecked && this.bends.past(S, this.s, v); if (nav && this.planT <= 0 && (!S || moved || past || this.offT > 0.25 || (this.age > 6 && !busy))) { this.planT = S && !moved && !past && this.offT <= 0.25 ? 1 : 0.45; this.plan(g, nav, v, to); }
    const R = this.S, ok = !!R && this.offT <= 0, look = (this.tick -= dt) <= 0; if (look) { this.tick = 0.1; this.seen = (!R || straightOn(air, R.len - this.s)) && air < 220 && inSight(g, v, to); if (R) this.bends.look(R, this.s); }
    this.turn = ok ? this.bends.read(R!, this.s, v) : null; this.turn2 = this.turn ? this.bends.second(this.s) : null; this.then = ok ? this.bends.then(R!, this.s, v) : null; this.left = this.metres.tell(this.plans, R ? Math.max(air, R.len - this.s) : air, v.speed, dt);
    if (this.then) this.bends.round(this.then.dist, this.aim); else if (look && (this.seen || !R || ahead(R, this.s, v, this.aim) >= R.len)) Object.assign(this.aim, to);
    if (this.lineT <= 0) { this.lineT = 1; this.line(v, to); }
  }
  private plan(g: Game, nav: Nav, v: Vehicle, to: V3): void {
    this.age = 0; if (this.offT > 0 || !this.S || this.bends.past(this.S, this.s, v)) this.plans++; /* another way: the number may jump. The same one, looked at again: it may not */ if (!this.goal || Math.hypot(to.x - this.at.x, to.z - this.at.z) > 12) { Object.assign(this.at, to); this.goal = onRoads(nav, to); } const h = v.speed > 5 ? headingOf(v.vel.x, v.vel.z) : headingOf(v.fwd.x, v.fwd.z), s = (this.straight ? nav.snap(v.pos, h, 40, true) : null) ?? footing(g, nav, v, h), r = s && nav.find(s, this.goal, TASTE, this.straight ? Infinity : v.speed); this.straight = false; this.bends.clear(); this.offT = 0; if (!r) { this.S = null; return; }
    this.pts.length = 0; nav.trace({ ...r, s0: Math.max(0, r.s0 - 16) }, this.pts); if (this.pts.length < 2) { this.S = null; return; } this.S = new Strip(this.pts, false, null, 0, -30, true); this.s = RULE.scan(this.S, v.pos.x, v.pos.z, 0, Math.min(90, this.S.len)).s; this.lineT = 0; this.tick = 0;
  }
  private line(v: Vehicle, to: V3): void { const S = this.S; if (!S) { this.route = undefined; return; } const out: V3[] = [{ x: v.pos.x, y: v.pos.y, z: v.pos.z }]; for (let s = this.s + 14; s < S.len - 6; s += 14) out.push(S.place(s, 0, { x: 0, y: 0, z: 0 })); out.push({ x: to.x, y: to.y, z: to.z }); this.route = out; }
}
/** A place on the map as a goal on the roads. Its height may be unknown (a tap on the map). */
export function onRoads(nav: Nav, p: V3): Goal { const g = nav.goal(p, 14); return g.off ? nav.goal({ x: p.x, z: p.z }, 14) : g; }
