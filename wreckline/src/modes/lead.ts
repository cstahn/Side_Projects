/**
 * LEAD: what a player is told about the way ahead.
 *   Bends  finds the next bend on a strip of road (ModeView.turn and .then) and points the arrow round it. Races, duels and free roam use the same one; game.ts lifts the gas for it.
 *   Metres is the steady number under the arrow (ModeView.left).
 *   Lead   leads to ONE place in free roam, a job or a goal of the player's own: line for the maps, arrow, metres left, corners.
 * Races have a Way (src/rivals/open.ts) instead of a Lead, because they lead to more than one place.
 */
import { pathOf } from './path';
import { Layer, type Game, type IWorld, type ModeView } from '../core/contracts';
import type { V3, Vehicle } from '../core/types';
import { clamp, headingOf, wrapPi } from '../core/math';
import { Ruler, Strip, type CoursePoint } from '../rivals/course';
import type { Goal, Nav, Taste } from '../rivals/nav';
import { across, facing, guided, half, timely } from '../rivals/open';
import { rounding } from '../vehicle/corner';
import { footing, inSight, straightOn } from './streets';

/** A bend counts from this curve on (1/m), and is told from this angle on (35 degrees). TURN = how far ahead view.turn tells it; REACH = how far we look. */
const CURVE = 1 / 75, BEND = 0.61, TURN = 330, REACH = 340, /** Sideways pull in m/s2 a car on the limit has in a sweep, and the smallest angle that counts there. */ PULL = 26, /** From this angle on a long bend is told, unless it is gentle: whoever stays on the gas ends up on the bank. SLIGHT = where such a bend begins, SWEEP = the widest one that needs a word. Neither hangs on the speed of now: a bend that came onto the sign in the middle of it, because the car had just got fast enough, broke the countdown to the real corner behind it. */ LONG = 0.3, SLIGHT = 1 / 150, SWEEP = 1 / 122, /** A normal car turns in so many metres before the middle of a crossing: about at the stop line. */ LINE = 16;
export interface Bend { dist: number; angle: number; /** Where the two streets cross, the heading of the new one, and half its width: enough to drive the arc, also where the road just bends and no crossing is on the map. */ x: number; z: number; to: number; half: number; /** The speed it can be driven at, m/s. */ vc: number; /** The radius of the road itself where it is tightest: a long bend is driven round, not cut. */ r?: number }
const bend = (): Bend => ({ dist: 0, angle: 0, x: 0, z: 0, to: 0, half: 8, vc: 25, r: 0 });
interface Found { /** Metres on the strip: where the curve begins, where it ends, and where a normal car turns in. -1 = none. */ s0: number; s1: number; at: number; angle: number; /** Where the two streets cross, the way on from there, half its width. */ x: number; z: number; to: number; half: number; vc: number; r: number }
const none = (): Found => ({ s0: -1, s1: -1, at: -1, angle: 0, x: 0, z: 0, to: 0, half: 8, vc: 25, r: 0 }), A: V3 = { x: 0, y: 0, z: 0 }, E: V3 = { x: 0, y: 0, z: 0 };
const B1 = { sum: 0, last: 0, peak: 0 };
/** The bend that begins at point i: its whole angle, its last point and its tightest curve, as far as the road stays more curved than `from`. Straight bits under nine metres belong to it. */
function run(S: Strip, i: number, from: number): void { const sg = S.bend[i] > 0 ? 1 : -1, st = S.step; let sum = 0, last = i, peak = 0; for (let k = i; k < S.n && (k - last) * st < 9; k++) { const c = S.bend[k] * sg; if (c > from) { sum += c * st; last = k; if (c > peak) peak = c; } else if (c < -from) break; } B1.sum = sum; B1.last = last; B1.peak = peak; }
const PATH = new Ruler(), GH: V3 = { x: 0, y: 0, z: 0 }, LP = { pos: { x: 0, y: 0, z: 0 }, dir: { x: 0, y: 0, z: 0 } };
/**
 * Metres over the edge of the road for a car whose driver does nothing from before the bend until behind it: the steering help follows the nearest lane, by the same rules as in
 * vehicles.ts guide() and sim.ts. Below 0 = it stays on the road. Compared with the real car on 131 bends in tests/sign-bends.test.ts.
 */
function hands(W: IWorld, S: Strip, a: number, b: number, v: number, /** Nothing counts before here. */ from = 0): number {
  let s = a; for (; s > 0 && s > a - 30 && (s > a - 6 || Math.abs(S.read(S.bend, s)) < 1 / 200); s -= S.step); /* from behind the last corner on */ s = Math.max(0, s); let wide = -99, yaw = 0, nose = S.heading(s), path = nose; S.place(s, Math.min(2.2, S.read(S.half, s) * 0.4), GH); let x = GH.x, z = GH.z; const dt = 0.05, end = Math.min(S.len - 4, b + 25);
  for (let t = 0; t < 8 && s < end && wide < 3; t += dt) {
    const px = -Math.sin(path) * v, pz = -Math.cos(path) * v; GH.x = x + px * 0.35; GH.z = z + pz * 0.35; GH.y = S.read(S.y, s); const n = W.nearestLane(GH, 9); let want = 0;
    if (n) { W.laneAt(n.lane, n.s, LP); const k = LP.dir.x * Math.sin(nose) + LP.dir.z * Math.cos(nose) > 0 ? -1 : 1, off = ((GH.x - LP.pos.x) * LP.dir.z - (GH.z - LP.pos.z) * LP.dir.x) * k, d = wrapPi(Math.atan2(-LP.dir.x * k, -LP.dir.z * k) - (Math.abs(off) > 1.5 ? clamp((off - Math.sign(off) * 1.5) * 0.06, -0.24, 0.24) : 0) - nose); if (Math.abs(d) < 0.62) want = clamp(d * 2.6, -0.75, 0.75); }
    yaw += (want - yaw) * 0.45; nose += yaw * dt; path += clamp(wrapPi(nose - path), (-34 / v) * dt, (34 / v) * dt); x -= Math.sin(path) * v * dt; z -= Math.cos(path) * v * dt; const q = PATH.project(S, x, z, s); s = q.s; if (s > from) wide = Math.max(wide, Math.abs(q.side) - S.read(S.half, s));
  } return wide;
}
/** By hand no road takes the car round a bend, so every bend is on the sign. With Automatic driving, and for robots, those that the car follows by itself are left out. modes.ts says so at every step. */ let byHand = true; export const drivenByHand = (on: boolean): void => { byHand = on; };
/** What has been found out about bends, by place: once is enough. */
const EASY = new Map<string, boolean>();
/** The road takes this bend by itself, with the thumb at rest, at any speed from 110 to 180 mph. Such a bend needs no order and is not on the sign.
 * `step`: 18 m further on nothing is left of it. Where a divided road ends, its middle only steps to one side; the lanes lead across. The first sign of Last Train Home said RIGHT there, on a road that goes to the left. */
function gentle(W: IWorld | null, S: Strip, a: number, b: number, sum: number, peak: number): boolean {
  if (byHand || !W?.nearestLane) return false; const step = Math.abs(wrapPi(S.heading(Math.min(S.len, b + 18)) - S.heading(Math.max(0, a - 18)))) < 0.35 && sum > 0.45, from = step ? b + 6 : 0; if (!step && (sum > 0.72 || peak > (sum > 0.45 ? 1 / 60 : 1 / 45))) return false; S.place((a + b) / 2, 0, GH); const key = `${W.id} ${Math.round(GH.x / 6)},${Math.round(GH.z / 6)},${Math.round(S.heading(a) * 2)}`; let e = EASY.get(key);
  if (e === undefined) { if (EASY.size > 400) EASY.clear(); EASY.set(key, (e = hands(W, S, a, b, 80, from) < -0.5 && hands(W, S, a, b, 65, from) < -0.5 && hands(W, S, a, b, 50, from) < -0.5)); } return e;
}
/** The first bend of more than 35 degrees that begins at or after s. Short straight bits belong to it. `sweeps`: long ones that turn less count as well, when they throw a car out that goes on as it is. */
function find(S: Strip, s: number, end: number, until: number, o: Found, sweeps = false, W: IWorld | null = null): boolean {
  const st = S.step, n = Math.min(S.n - 1, Math.ceil(end / st)); o.s0 = o.s1 = o.at = -1; let i = Math.max(0, Math.floor(s / st));
  { let k = i; while (k > 0 && (i - k) * st < 90 && Math.abs(S.bend[k]) >= SLIGHT && S.bend[k - 1] * S.bend[i] > 0 && Math.abs(S.bend[k - 1]) >= SLIGHT) k--; if (k < i) { run(S, k, SLIGHT); if (B1.sum >= LONG && B1.sum < 1.2 && gentle(W, S, k * st, B1.last * st, B1.sum, B1.peak)) i = Math.min(n, B1.last + 1); } } // the car is in a gentle bend: what is left of it is no new one
  while (i < n) {
    if (Math.abs(S.bend[i]) < SLIGHT) { i++; continue; } if (i * st > until) return false; run(S, i, SLIGHT); const end = B1.last; if (B1.sum >= LONG && B1.sum < 1.2 && gentle(W, S, i * st, end * st, B1.sum, B1.peak)) { i = Math.max(i + 1, end); continue; } const sweep = sweeps && B1.sum >= LONG && B1.peak >= SWEEP; let from = i;
    // where a corner begins and ends hangs on the road alone, never on the car: otherwise the metres on the sign would jump
    while (from <= end && Math.abs(S.bend[from]) < CURVE) from++; if (from <= end) { run(S, from, CURVE); if (B1.sum <= BEND) from = end + 1; }
    if (from > end) { if (!sweep) { i = Math.max(i + 1, end - 4); continue; } from = i; run(S, i, SLIGHT); }
    const { sum, last, peak } = B1, sg = S.bend[from] > 0 ? 1 : -1; if (from * st > until) return false;
    o.r = 1 / peak; o.vc = Math.max(Math.sqrt(PULL / peak), 34 - 11 * clamp((sum - 0.9) / 1.1, 0, 1)); o.s0 = from * st; o.s1 = Math.min(S.len, (last + 1) * st); o.angle = -sum * sg;
    // where the line of this street meets the line of the next one: the middle of the crossing. In a long sweep of the road the wheel goes over where it begins
    S.place(Math.max(0, o.s0 - 3), 0, A); S.place(Math.min(S.len, o.s1 + 3), 0, E); const h0 = S.heading(Math.max(0, o.s0 - 3)), h1 = S.heading(Math.min(S.len, o.s1 + 3)), dx = -Math.sin(h0), dz = -Math.cos(h0), ux = -Math.sin(h1), uz = -Math.cos(h1), c = dx * uz - dz * ux, t = Math.abs(c) < 0.2 ? -1 : ((E.x - A.x) * uz - (E.z - A.z) * ux) / c;
    o.to = h1; o.half = S.read(S.half, Math.min(S.len, o.s1 + 3)); if (t > 0 && t < o.s1 - o.s0 + 20) { o.x = A.x + dx * t; o.z = A.z + dz * t; o.at = o.s1 - o.s0 > 48 ? o.s0 : clamp(o.s0 - 3 + t - LINE, o.s0 - LINE, o.s1); } else { S.place((o.s0 + o.s1) / 2, 0, A); o.x = A.x; o.z = A.z; o.at = o.s0; } return true;
  }
  return false;
}
/** Metres from s to the first place where the wheel goes over, Infinity = none within `reach`. For laying out grids. */
export function firstBend(S: Strip, s = 0, reach = 300): number { const o = none(); return find(S, s, s + reach, Infinity, o) ? Math.max(0, o.at - s) : Infinity; }
/**
 * The next bend on a strip, also when it comes right after a checkpoint, and the one after that. From 100 m before it, or 2.5 seconds, the arrow points
 * round it (`round`), and from then on until the car is through: braking makes the 2.5 seconds shorter, but the arrow does not flip back for that.
 */
export class Bends {
  private a = none(); private b = none(); private S: Strip | null = null; private out = bend(); private out2 = bend(); private out3 = bend(); private end: V3 = { x: 0, y: 0, z: 0 }; private told: V3 = { x: 1e9, y: 0, z: 0 }; private on = false; private passed = -1; /** There was time to see it coming. */ private fair = false;
  constructor(/** The lanes the steering help follows: a bend it takes alone is not told. */ private readonly world: () => IWorld | null = () => null) {}
  clear(): void { this.S = null; this.a.s0 = this.a.s1 = this.b.s0 = -1; this.on = false; this.told.x = 1e9; this.passed = -1; }
  /** Metres on the strip where the bend begins and ends. -1 = there is none. */ get from(): number { return this.a.s0; } get to(): number { return this.a.s1; }
  /** Looks for the next ones, from s metres on. Ten times a second is plenty. Nothing behind `until` counts: that is the run-out behind the flag. */
  look(S: Strip, s: number, until = Infinity): void {
    const W = this.world();
    const a = this.a; if (S !== this.S) this.passed = -1; else if (a.s0 >= 0 && s > Math.min(a.at, a.s0) && s < a.s1 && this.passed < a.s1) return; /* in the middle of it: it stays the one it is */ this.S = S; const wx = a.x, wz = a.z, old = this.fair; if (!find(S, Math.max(s, this.passed), s + REACH + 10, until, a, true, W)) { this.b.s0 = -1; return; } this.fair = s < a.at - 8 || (old && Math.hypot(a.x - wx, a.z - wz) < 6); /* the same corner, also when the way has just grown and is counted from another place */
    find(S, a.s1 + 1, s + REACH + 90, until, this.b, true, W); S.place(a.s1, 0, this.end); if (Math.hypot(this.end.x - this.told.x, this.end.z - this.told.z) > 16) this.on = false;
  }
  /** Every step: metres to where the wheel goes over (0 in the bend itself) and what is left of the angle. Null = none, or the car is not on that way. */
  read(S: Strip, s: number, v: Vehicle, until = Infinity, reach = TURN): Bend | null {
    if (S !== this.S) this.look(S, s, until); const o = this.out, a = this.a; if (a.s0 < 0 || s > a.s1 + 2 || a.at - s > reach) return null; const h = facing(v, 7), off = (at: number) => Math.abs(wrapPi(S.heading(at) - h)), in_ = Math.max(0, Math.min(a.s0, a.at) - 4);
    if (off(s) > 1.05 && (s < a.at || off(in_) > 1.05) && off(Math.min(S.len, a.s1 + 3)) > 1.05) return null; // running wide in the bend itself still counts as being on the way
    o.x = a.x; o.z = a.z; o.to = a.to; o.half = a.half; o.vc = a.vc; o.r = a.r; if (s <= a.at) { o.dist = a.at - s; o.angle = a.angle; return o; } const rest = wrapPi(S.heading(Math.min(S.len, a.s1 + 3)) - h);
    if (Math.abs(rest) < Math.min(0.4, Math.abs(a.angle) * 0.5) || rest * a.angle < 0) { if (this.passed >= a.s1) return null; this.passed = a.s1; this.look(S, s, until); return this.read(S, s, v, until, reach); } /* round: on to the next one */ o.dist = 0; o.angle = rest; return o;
  }
  /** The bend after the one read() told, metres from the car as well. For THEN LEFT / THEN RIGHT. */
  second(s: number): Bend | null { if (this.a.s0 < 0 || this.b.s0 < 0) return null; const o = this.out3; const b = this.b; o.dist = Math.max(0, b.at - s); o.angle = b.angle; o.x = b.x; o.z = b.z; o.to = b.to; o.half = b.half; o.vc = b.vc; o.r = b.r; return o; }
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
 * Is the car on the road network at all? On the beach, in a yard, on the slope beside the road there are no corners to announce, only one way back. More than half
 * a lane beside every road or track for 0.3 seconds is off. On pavements, quays and forecourts there is more room, most of all along the road. In the air
 * nothing changes: a car that hops down a slope is not on the road each time its wheels leave the grass.
 */
export class Net {
  /** Seconds off the roads, 0 = on one. */ t = 0; /** Metres to the middle of the nearest road of all. */ dist = 0; private tick = 0; private out = false;
  clear(): void { this.t = this.tick = 0; this.out = false; }
  /** `corner` = metres to the corner on the sign: cutting one over the pavement is still driving it. */
  step(nav: Nav | null, v: Vehicle, dt: number, corner = 99): boolean {
    if ((this.tick -= dt) <= 0) {
      this.tick = 0.1; if (v.airTime < 0.25) {
        const s = nav?.snap(v.pos, undefined, 60) ?? null, e = s && nav!.edges[s.edge]; this.dist = s ? s.dist : 99; if (!s || !e) this.out = true; else {
          const wide = s.dist - e.half, a = Math.abs(wrapPi(nav!.headingAt(e, s.s) - facing(v, 4))), along = Math.min(a, Math.PI - a) < 0.35, f = (v as { surf?: string[] }).surf, soft = !!f && (f[0] === 'grass' || f[0] === 'sand' || f[0] === 'dirt') && (f[1] === 'grass' || f[1] === 'sand' || f[1] === 'dirt');
          this.out = wide > (this.out ? 0.3 : soft ? 1.8 : along ? 8 : 5) || Math.abs(nav!.pointAt(e, s.s, A).y - v.pos.y) > 4;
        }
      }
    }
    this.t = this.out ? this.t + dt : 0; return this.t > (corner < 38 && v.speed > 8 ? 1.1 : 0.3);
  }
}
/**
 * The one point a car that has left the roads is sent to: the nearest road it can drive to in a straight line, of the way that lies ahead or any other (the way is planned again from there). There is none:
 * straight at the goal. It stays until it is reached, clearly passed, or a much nearer road has come up. While the goal lies ahead nobody is sent backwards.
 */
export class Rejoin {
  readonly p: V3 = { x: 0, y: 0, z: 0 }; private on = false; private near = 0; private away = 0; private tick = 0; private more = 0; private free = false; private h = 0; private front = false; private readonly q: V3 = { x: 0, y: 0, z: 0 };
  clear(): void { this.on = false; }
  /** What it takes to get to E: metres, and turning round for it. `most` = whatever costs more is not looked at any closer. */
  private cost(g: Game, v: Vehicle, E: V3, more: number, most: number): number {
    const dx = E.x - v.pos.x, dz = E.z - v.pos.z, l = Math.hypot(dx, dz), turn = l < 6 ? 0 : Math.abs(wrapPi(headingOf(dx, dz) - this.h)), c = l + more + (turn > 1.2 ? (turn - 1.2) * 45 : 0); this.free = false; if (c >= most || (turn > 1.7 && this.front)) return Infinity; this.free = open(g, v, E, l); return this.free ? c : c + 140;
  }
  /** Metres in a straight line to it. `from` = where on the way the car was last, `end` = where the way ends, `goal` = where it leads. */
  step(g: Game, S: Strip, v: Vehicle, from: number, end: number, dt: number, nav: Nav | null = null, goal: V3 | null = null): number {
    let d = Math.hypot(this.p.x - v.pos.x, this.p.z - v.pos.z); if (this.on) { this.near = Math.min(this.near, d); const b = Math.abs(wrapPi(headingOf(this.p.x - v.pos.x, this.p.z - v.pos.z) - facing(v, 5))); this.away = d > this.near + 3 && b > 1.7 ? this.away + dt : 0; if (d < 9 || this.away > (v.speed > 8 ? 0.35 : 1.5)) this.on = false; /* passed, and it lies behind: then the next one ahead */ }
    if (this.on && (this.tick -= dt) > 0) return d; this.tick = 0.5; const h = (this.h = facing(v, 5)), Q = this.q; this.front = !!goal && Math.abs(wrapPi(headingOf(goal.x - v.pos.x, goal.z - v.pos.z) - h)) < 1.3;
    let best = 1e9, more = 0, found = false; const take = (m: number): void => { const c = this.cost(g, v, E, m, best); if (c < best) { best = c; more = m; found = this.free; Object.assign(Q, E); } };
    let b = 1e18, at = from; const last = Math.min(end, S.len); for (let q = Math.max(0, from - 40); q <= Math.min(last, from + 360); q += S.step * 2) { const e = (S.read(S.x, q) - v.pos.x) ** 2 + (S.read(S.z, q) - v.pos.z) ** 2; if (e < b) { b = e; at = q; } }
    for (let q = Math.min(last, at + Math.max(8, v.speed * 0.9)); q <= Math.min(last, at + 230); q += 14) { S.place(q, 0, E); take((q - at) * 0.3); if (q >= last) break; }
    if (nav && best > 25) {
      const road = (edge: number, s: number, m: number): void => { const e = nav.edges[edge]; if (e.cut) return; nav.pointAt(e, s, E); const y = g.world.groundY(E.x, E.z); if (Math.abs(E.y - v.pos.y) < 6 && Number.isFinite(y) && Math.abs(y - E.y) < 2.5 /* not a bridge overhead */) take(m); };
      for (let f = 12, fx = -Math.sin(h), fz = -Math.cos(h); f < Math.min(90, best); f += 8) { E.x = v.pos.x + fx * f; E.y = v.pos.y; E.z = v.pos.z + fz * f; const q = nav.snap(E, undefined, 9); if (q && !nav.edges[q.edge].cut) { road(q.edge, q.s, 0); break; } } // right in front
      for (const q of nav.around(v.pos, Math.min(110, best))) road(q.edge, q.s, 10);
    }
    if (!found && goal) { Object.assign(Q, goal); best = Math.hypot(goal.x - v.pos.x, goal.z - v.pos.z); more = 0; } else if (best > 1e8) S.place(last, 0, Q);
    // what was said stays, unless the new one is a good deal better, or the old one has got out of reach
    if (this.on && Math.hypot(Q.x - this.p.x, Q.z - this.p.z) > 6 && found) { const c = this.cost(g, v, this.p, this.more, 1e9); if (best > c - 25) return d; } else if (this.on && !found) return d;
    Object.assign(this.p, Q); this.more = more; this.on = true; this.away = 0; return (this.near = d = Math.hypot(this.p.x - v.pos.x, this.p.z - v.pos.z));
  }
}
/** Can one simply drive there? No wall at bumper height, no step in the ground. */
function open(g: Game, v: Vehicle, p: V3, l: number): boolean {
  if (l < 6) return true; const o: V3 = { x: v.pos.x, y: v.pos.y + 1.1, z: v.pos.z }, d: V3 = { x: (p.x - o.x) / l, y: (p.y + 1.1 - o.y) / l, z: (p.z - o.z) / l }, n = Math.hypot(d.x, d.y, d.z); d.x /= n; d.y /= n; d.z /= n; const h = g.physics.ray(o, d, l - 3, Layer.WORLD | Layer.SETPIECE, v.body); if (h && h.normal.y < 0.6) return false;
  let y = v.pos.y; for (let q = 8; q < l; q += 8) { const w = g.world.groundY(v.pos.x + ((p.x - v.pos.x) * q) / l, v.pos.z + ((p.z - v.pos.z) * q) / l); if (!Number.isFinite(w)) return false; if (Math.abs(w - y) > 7) return false; y = w; } return true;
}
/** What the rays felt on a road that something fell on, one row every eleven metres, one ray every two: is there a way through for a car? It may weave from side to side, but it does not jump. */
export function slalom(rows: readonly (readonly boolean[])[]): boolean {
  let at: boolean[] = []; for (let i = 0; i < rows.length; i++) { const hit = rows[i], was = at; at = []; for (let k = 0; k + 1 < hit.length; k++) at.push(!hit[k] && !hit[k + 1] && (i === 0 || was.some((b, j) => b && Math.abs(j - k) <= 2))); if (!at.some(Boolean)) return false; } return true;
}
/** An arrow never points backwards on its own: for that there is one sign, TURN ROUND. Unless that is up, the target stays in front of the doors. */
export function forward(v: Vehicle, around: boolean, aim: V3): void { if (around) return; const h = headingOf(v.fwd.x, v.fwd.z), dx = aim.x - v.pos.x, dz = aim.z - v.pos.z, b = wrapPi(headingOf(dx, dz) - h); if (Math.abs(b) < 1.5) return; const l = Math.max(30, Math.hypot(dx, dz)), a = h + Math.sign(b) * 1.5; aim.x = v.pos.x - Math.sin(a) * l; aim.z = v.pos.z - Math.cos(a) * l; }
/**
 * SIGN: what the player is told, and for how long. The way is planned again whenever the car leaves it, and right after a spin or a bump that can happen
 * twice a second; a sign that follows every plan cannot be read. So: TURN ROUND only when the way has really begun by turning round for a second, never in a
 * corner or right after one, and whatever has been said stays for 0.8 seconds, unless the player has already done it.
 */
export class Sign {
  /** TURN ROUND. Nothing else may show it. */ around = false; turn: Bend | null = null; turn2: Bend | null = null;
  private backT = 0; private calm = 9; private h = 0; private shown = bend(); private on = false; private age = 0; private aroundT = 0; /** Seconds since the car last stood. */ private crept = 9;
  clear(): void { this.around = this.on = false; this.turn = this.turn2 = null; this.backT = this.age = this.aroundT = 0; this.calm = 9; }
  /** The way begins behind the car, whether it has been said yet or not. */ get back(): boolean { return this.backT > 0.3; }
  /** In a corner, or just out of one. */ get busy(): boolean { return this.calm < 0.5; }
  /** `S` null = no way, or the car is off the roads: then there is only the arrow to `back`, and TURN ROUND when that lies behind the car. */
  step(S: Strip | null, s: number, v: Vehicle, raw: Bend | null, second: Bend | null, dt: number, back: V3 | null = null): void {
    const h = facing(v, 7), apart = S && !v.wrecked ? Math.abs(wrapPi(S.heading(Math.min(S.len, s + 6)) - headingOf(v.fwd.x, v.fwd.z))) : 0, w = dt > 0 ? Math.abs(wrapPi(h - this.h)) / dt : 0; this.h = h; this.crept = v.speed < 4 ? 0 : this.crept + dt; const C = (v as { corner?: { on: boolean; wait?: boolean } }).corner; if ((w > 0.45 && w < 9 && v.speed > 4) || (raw && raw.dist <= 0 && apart < 2.1 /* nobody is in a corner of a way that begins behind them */) || (C?.on && !C.wait)) this.calm = 0; else this.calm += dt;
    if (!S && back && !v.wrecked) { const b = Math.abs(wrapPi(headingOf(back.x - v.pos.x, back.z - v.pos.z) - headingOf(v.fwd.x, v.fwd.z))); this.backT = b > 1.9 ? this.backT + dt : 0; if (this.around) { this.aroundT += dt; if (b < 1.2 || (b < 1.6 && this.aroundT > 0.8)) this.around = false; } else if (this.backT > 0.35) { this.around = true; this.aroundT = 0; } this.turn = this.turn2 = null; this.on = false; return; }
    this.backT = apart > 2.1 ? this.backT + dt : 0;
    if (this.around) { this.aroundT += dt; if (!S || v.wrecked || apart < 1.3 || (apart < 1.9 && this.aroundT > 0.8)) this.around = false; } else if (this.backT >= 1 && this.calm >= (this.crept < 2.5 ? 0.7 : 1.5) /* it stood a moment ago: that was a crash and no corner */) { this.around = true; this.aroundT = 0; this.on = false; }
    if (this.around || v.wrecked || !S) { this.turn = this.turn2 = null; this.on = false; return; }
    const K = this.shown, same = !!raw && this.on && Math.hypot(raw.x - K.x, raw.z - K.z) < 22 && raw.angle * K.angle > 0; if (this.on) this.age += dt;
    if (this.on && !same && this.age < 0.8 && Math.abs(wrapPi(K.to - h)) > 0.5) { K.dist = Math.min(K.dist, Math.max(0, Math.hypot(K.x - v.pos.x, K.z - v.pos.z) - LINE)); this.turn = K; this.turn2 = null; return; } // said a moment ago, not done yet: it stays
    if (!raw) { this.on = false; this.turn = this.turn2 = null; return; } if (!same) this.age = 0; this.on = raw.dist < 300; Object.assign(K, raw); this.turn = K; this.turn2 = second;
  }
}

/**
 * Where the arrow points: a place on the road 60 to 90 m ahead. Round a long curve it comes closer, so that the straight line to it stays on the road
 * and does not cross the inner barrier. Corners are another matter: see Bends.round().
 */
/** The way under the car, for the steering help: ModeView.road. Null when the car is not on it, or looks the other way. */
export function under(S: Strip | null, s: number, v: Vehicle, turn: { dist: number } | null | undefined, out: { h: number; side: number; half: number }): { h: number; side: number; half: number } | null {
  if (!S || v.wrecked) return null; const look = Math.min(Math.max(4, v.speed * 0.35), Math.max(0, (turn?.dist ?? 99) - 7)), h0 = S.heading(s); S.place(s, 0, UN); out.side = (v.pos.x - UN.x) * Math.cos(h0) - (v.pos.z - UN.z) * Math.sin(h0); out.half = S.read(S.half, s); out.h = S.heading(Math.min(S.len, s + look));
  return Math.abs(out.side) > out.half + 14 || Math.abs(wrapPi(h0 - facing(v, 7))) > 1.4 ? null : out;
}
const UN: V3 = { x: 0, y: 0, z: 0 };
export function ahead(S: Strip, s: number, v: Vehicle, out: V3): number {
  const far = clamp(48 + v.speed * 0.9, 60, 90); let d = far; for (; d > 26; d -= 8) { S.place(s + d, 0, out); const dx = out.x - v.pos.x, dz = out.z - v.pos.z, l = Math.hypot(dx, dz) || 1; let ok = true; for (let k = 1; ok && k < 4; k++) { const q = s + (d * k) / 4; ok = Math.abs((S.read(S.x, q) - v.pos.x) * dz - (S.read(S.z, q) - v.pos.z) * dx) / l < S.read(S.half, q) * 0.45; } if (ok) break; }
  S.place(s + d, 0, out); return s + d;
}
const TASTE: Taste = { cut: () => 4, turn: 1.4 }, RULE = new Ruler();
export class Lead {
  /** From the car to the place, laid again twice a second. */ route: V3[] | undefined; /** The same for the map in the corner (ModeView.path): only new when the way is. */ path: ModeView['path']; /** Where the arrow points. */ readonly aim: V3 = { x: 0, y: 0, z: 0 }; /** Metres left by road. */ left = 0; then: Bend | null = null; readonly sign = new Sign(); /** Off the roads: only an arrow back to the way. */ wild = false; private net = new Net();
  /** ModeView.road. */ get road(): { h: number; side: number; half: number } | null { return this.wild || !this.me ? null : under(this.S, this.s, this.me, this.sign.turn, this.un); } private un = { h: 0, side: 0, half: 0 }; private me: Vehicle | null = null;
  private S: Strip | null = null; private s = 0; private goal: Goal | null = null; private at: V3 = { x: 0, y: 0, z: 0 }; private world: IWorld | null = null; private bends = new Bends(() => this.world); private metres = new Metres(); private straight = false; private planT = 0; private age = 0; private lineT = 0; private tick = 0; private offT = 0; private seen = false; private pts: CoursePoint[] = []; private plans = 0; private rejoin = new Rejoin(); private metre = 0; /** This way begins by turning round, so the car is allowed to point the wrong way. */ private flip = false; /** The goal is right there. */ private close = false;
  /** Forget the way: the place is another one. `straight` = the car was just put on the road facing the right way, so do not begin with turning round. */
  clear(straight = false): void { this.straight = straight; this.S = null; this.goal = null; this.route = this.path = undefined; this.then = null; this.sign.clear(); this.net.clear(); this.rejoin.clear(); this.close = this.wild = false; this.bends.clear(); this.metres.clear(); this.planT = this.lineT = this.offT = 0; this.tick = 0; this.seen = false; }
  /** Every step while there is somewhere to go. The place may move. */
  step(g: Game, nav: Nav | null, v: Vehicle, to: V3, dt: number): void {
    this.me = v; this.world = g.world;
    const air = Math.hypot(to.x - v.pos.x, to.z - v.pos.z), moved = !this.goal || Math.hypot(to.x - this.at.x, to.z - this.at.z) > 12; this.planT -= dt; this.lineT -= dt; this.age += dt; const S = this.S;
    const been = this.wild, wild = (this.wild = this.net.step(nav, v, dt, this.sign.turn ? Math.hypot(this.sign.turn.x - v.pos.x, this.sign.turn.z - v.pos.z) : 99) && !v.wrecked); // off the roads nothing is planned again and again: the way stays, and the arrow leads back to it
    let out = 0; if (S && !wild) { let q = RULE.project(S, v.pos.x, v.pos.z, this.s); if (q.err > 2.5 || been) q = RULE.scan(S, v.pos.x, v.pos.z, Math.max(0, this.s - 60), Math.min(S.len, this.s + (been ? 380 : 70))); this.s = q.s; const wide = (out = Math.abs(q.side) - S.read(S.half, q.s)), turn = v.speed > 7 ? Math.abs(wrapPi(S.heading(q.s) - headingOf(v.vel.x, v.vel.z))) : 0; if (turn < 1.1) this.flip = false; const lost = q.err > 4 || (turn > 1.9 && !this.flip) || (wide > 3 && this.net.dist < Math.abs(q.side) - 4 && !(nav && across(nav, v, q.side, S.heading(q.s)))); /* beside the way is still on the way, unless there is another road nearer */ this.offT = lost && !rounding(v, out) ? this.offT + dt : 0; } else this.offT = 0;
    const past = !!S && !wild && !v.wrecked && !rounding(v, out) && this.bends.past(S, this.s, v); if (nav && this.planT <= 0 && !(wild && S && !moved) && (!S || moved || past || this.offT > 0.25)) { this.planT = 0.45; this.plan(g, nav, v, to, !!S && !past && this.offT <= 0.25); }
    const R = this.S, ok = !!R && !wild, look = (this.tick -= dt) <= 0; if (look) { this.tick = 0.1; this.seen = (!R || straightOn(air, R.len - this.s)) && air < 220 && inSight(g, v, to); if (R) this.bends.look(R, this.s); }
    // right beside the place the way by road may be half a mile, because of a fence or a one-way street: then the place itself is what counts
    this.close = air < (this.close ? 175 : 150) && (wild || !R || R.len - this.s > air * 1.7 + 50); const raw = ok && !this.close ? this.bends.read(R!, this.s, v) : null, there = wild && R && !this.close; if (there) this.metre = this.rejoin.step(g, R!, v, this.s, R!.len, dt, nav, to); else this.rejoin.clear();
    this.sign.step(ok && !this.close ? R : null, this.s, v, raw, raw ? this.bends.second(this.s) : null, dt, there ? this.rejoin.p : to); this.then = ok && !this.close && !this.sign.around ? this.bends.then(R!, this.s, v) : null;
    this.left = there ? this.metre : this.close ? air : this.metres.tell(this.plans, R ? Math.max(air, R.len - this.s) : air, v.speed, dt); if (there || this.close) this.metres.clear();
    if (there) Object.assign(this.aim, this.rejoin.p); else if (this.close) Object.assign(this.aim, to); else if (this.then) this.bends.round(this.then.dist, this.aim); else if (look && (this.seen || !R || ahead(R, this.s, v, this.aim) >= R.len)) Object.assign(this.aim, to); forward(v, this.sign.around, this.aim);
    if (this.lineT <= 0) { this.lineT = 0.5; this.line(v, to); }
  }
  /** `same` = the car is on its way, only the place has moved: then what has been said stays. */
  private plan(g: Game, nav: Nav, v: Vehicle, to: V3, same: boolean): void {
    this.age = 0; if (this.offT > 0 || !this.S || this.bends.past(this.S, this.s, v)) this.plans++; /* another way: the number may jump. The same one, looked at again: it may not */ if (!this.goal || Math.hypot(to.x - this.at.x, to.z - this.at.z) > 12) { Object.assign(this.at, to); this.goal = onRoads(nav, to); } const h = facing(v, 5), t = (this.straight ? nav.snap(v.pos, h, 40, true) : null) ?? footing(g, nav, v, h), s = t && half(nav, t, v.pos, h) /* over on the oncoming side of a divided road: the way is still the one ahead, no U-turn at the next gap */, r = s && (same ? guided : timely)(nav, s, this.goal, TASTE, this.straight ? Infinity : v.speed); this.straight = false; this.flip = !!r && !!s && r.edges[0] !== s.edge; this.bends.clear(); this.offT = 0; if (!r) { this.S = null; this.path = undefined; return; }
    this.pts.length = 0; nav.trace({ ...r, s0: Math.max(0, r.s0 - 16) }, this.pts); if (this.pts.length < 2) { this.S = null; this.path = undefined; return; } this.S = new Strip(this.pts, false, null, 0, -30, true); this.s = RULE.scan(this.S, v.pos.x, v.pos.z, 0, Math.min(90, this.S.len)).s; this.path = pathOf(this.S, 0, this.S.len, 0, to); this.lineT = 0; this.tick = 0;
  }
  private line(v: Vehicle, to: V3): void { const S = this.S; if (!S) { this.route = undefined; return; } const out: V3[] = [{ x: v.pos.x, y: v.pos.y, z: v.pos.z }]; for (let s = this.s + 14; s < S.len - 6; s += 14) out.push(S.place(s, 0, { x: 0, y: 0, z: 0 })); out.push({ x: to.x, y: to.y, z: to.z }); this.route = out; }
}
/** A place on the map as a goal on the roads. Its height may be unknown (a tap on the map). */
export function onRoads(nav: Nav, p: V3): Goal { const g = nav.goal(p, 14); return g.off ? nav.goal({ x: p.x, z: p.z }, 14) : g; }
