/**
 * CORNER HELP, part of "Steering help". Holding the wheel right over near a crossing means "I want that street". The car then drives the arc that
 * ends in the middle of it, slows to what the arc allows, and is caught when it points down the new street, because nobody lets go to the
 * tenth of a second. Away from crossings, or with a light touch on the wheel, nothing here does anything.
 *
 * Turning the wheel too early is the other half of the problem: the sign says LEFT, the thumb goes left, and the shop on the inside of the corner is in
 * the way. When the arrow asks for that turn, the car waits on its street, slows down, and turns in when the arc fits.
 *
 * BOOKED. Half a second of thumb towards the turn on the sign is an order for exactly that turn (tx, tz). From then on the car does it alone, whatever the
 * thumb and BOOST do. The sign at the top asks this record what to show (signOf), so it cannot say more than the car knows.
 *
 * THE PERFECT DRIFT. DRIFT pressed in the window before the turn-in (WINDOW, the ring on the sign closes on it) makes the car slide through the arc at the speed
 * the tyres can only just hold. Anywhere else it is an ordinary drift: hardly faster than the help, and just as safe.
 *
 * THE NEXT ONE. Two corners close together: while the car goes round the first, a thumb held for the second one counts from its first moment (nx, nz, ns, nheld) and is
 * carried over when the first is done. To the same side it has to come back once in between, otherwise nobody could tell which of the two it means.
 *
 * OFF THE ROAD. In free roam a thumb that stays right over, on and on, means the field, not the corner far ahead: `wild`. Then nothing helps and nothing is on order until the car is
 * back on a road and the thumb is quiet (vehicles.ts leaves).
 *
 * STILL DRIVING. In the arc of a booked corner the thumb moves the line: towards the inside or the outside of the new street, never off it. In to the apex and out again is
 * the good line and gives a push at the end (`good`). Hands off is the safe middle. BOOST burns again from the apex on. The perfect drift stays the fastest way.
 *
 * HANDS ON. All of the above is the setting "Automatic driving". Without it (Car.hand = 1) the thumb alone is the wheel. In the middle = straight on, also on a bent street: nothing lines the car up, leans it, holds
 * a lane, waits or pulls. A steady thumb = a steady turn. One help is left, in races and duels and behind HAND.races: near the mouth of a street the turn a thumb is holding becomes the arc of that street, as far as the
 * tyres hold (vehicles.ts follow). With the thumb back it is gone in the same step. Nothing of this touches the pedals.
 *
 * Headings as everywhere: 0 = -Z, positive = left.
 */
import type { V3, Vehicle } from '../core/types';
import type { Junction, LaneGraph } from '../world/lanes';
import { clamp, wrapPi } from '../core/math';
import { BRAKE, ramp } from '../core/pedals';

export interface Corner {
  /** The car is being taken round. */ on: boolean;
  /** +1 left, -1 right. */ side: number;
  /** Heading of the new street. */ h: number;
  /** Metres of radius that end in the middle of the new street. */ r: number;
  /** Steps the wheel has been right over. */ held: number;
  /** Steps since the car first pointed down the new street. */ caught: number;
  /** It has had its corner: the wheel has to come back before the next one. */ spent: boolean;
  /** Too early for the arc: stay on this street until it fits. */ wait: boolean; /** The widest arc that still clears the kerb on the inside. */ go: number; /** Steps it has been waiting. */ waited: number; /** The way the street runs into the crossing. */ base: number; /** Metres to the point where the arc begins. */ ahead: number;
  /** The mouth of the street the car is on, and half its width (0 = not known): while it waits it does not creep over to the inside. */ bx: number; bz: number; bw: number;
  /** Steps left in which hands off means: down that street. */ settle: number; /** Steps for which an order is kept while the corner cannot be found yet: a bend before it, or too far. */ order: number;
  /** Where the arc should end: a little past the middle of the new street. */ x: number; z: number;
  /** The turn on the sign this order is for: where its two streets cross. Infinity = a street of the driver's own choice. */ tx: number; tz: number;
  /** The order stands: this turn is taken with hands off. */ booked: boolean; /** The sign asks for a turn now: yellow, and it stays yellow while the car brakes. Which one. */ asks: boolean; ax: number; az: number; /** Steps for which the sign says that the order was lost. */ lost: number; /** Steps without any turn on the sign while an order stands. */ blind: number;
  /** How the corner is driven: 0 the help alone, 1 an ordinary drift, 2 the perfect one. */ slide: 0 | 1 | 2; /** DRIFT was down in the last step. */ press: boolean; /** Seconds to the turn-in at the speed of now, below 0 = since then. */ tau: number; /** What automatic gas would drive this corner at, 0 = nobody brakes for the driver. */ calm: number; /** BOOST is held, but the corner needs the brakes first. */ lift: boolean; /** BOOST is held and there is something in the bar. */ push: boolean; /** Automatic gas has taken BOOST away for a corner that nobody has ordered (game.ts easeCorner). */ cut: boolean;
  /** At the press: speed, metres to the turn-in, seconds since. For the time won. */ v0: number; d0: number; t0: number;
  /** Steps left in which the sign says that DRIFT came too early, and the corner it has been said about: once for each. */ early: number; ex: number; ez: number;
  /** The new street, or its own half of it, has two lanes: no room for BOOST before the car is nearly round. */ slim: boolean;
  /** The driver has left the road on purpose: no help. */ wild: boolean; /** Steps of full lock to one side. */ lock: number; /** Seconds the car has been back on a road with the thumb quiet. */ calmT: number;
  /** The corner after this one: the thumb is held for it already. */ nx: number; nz: number; ns: number; nheld: number;
  /** The thumb has been back in the middle since the order was given. */ fresh: boolean; /** Where in the new street the driver wants to come out: 1 inside, -1 outside. */ line: number; /** The radius without that. */ r0: number; /** Thumb to the inside before the apex and after it, summed up, and the steps of each half. */ inA: number; inB: number; nA: number; nB: number; /** Steps since the thumb let go of an order that was not full yet. */ slack: number;
  /** From there to the outer lane, for a car that turns in late. */ ox: number; oz: number;
  /** HANDS ON: nothing is ever booked. The arc is there only while the thumb is over, and the ring is counted to the place where one turns in. */ free: boolean;
}
export const noCorner = (): Corner => ({ on: false, side: 0, h: 0, r: 0, held: 0, caught: 0, spent: false, wait: false, go: R_MAX, waited: 0, base: 0, ahead: 0, bx: 0, bz: 0, bw: 0, settle: 0, order: 0, tx: Infinity, tz: Infinity, booked: false, asks: false, ax: Infinity, az: Infinity, lost: 0, blind: 0, slide: 0, press: false, tau: 9, calm: 0, lift: false, push: false, cut: false, v0: 0, d0: 0, t0: 0, early: 0, ex: Infinity, ez: Infinity, slim: false, wild: false, lock: 0, calmT: 0, nx: Infinity, nz: Infinity, ns: 0, nheld: 0, fresh: false, line: 0, r0: 0, inA: 0, inB: 0, nA: 0, nB: 0, slack: 0, x: 0, z: 0, ox: 0, oz: 0, free: false });

/** Tightest arc the help drives, and the widest it still calls a corner. */ const R_MIN = 8, R_MAX = 34;
/** Sideways pull in m/s2: what feels right, and the most the help will use when the wheel came over late. */ const EASY = 28, HARD = 44;
/** From here on the thumb counts as an order for the corner on the sign, however early. The sign turns yellow at the same moment (ui/hud/arrow.ts). */ export const reachOf = (speed: number): number => 110 + speed * 1.4;
/** How far the wheel has to be over for that: a bit less than half of a thumb's way. */ export const ENOUGH = 0.26;
/** Steps of thumb that make an order: 0.4 s. A tug is none. */ export const BOOK = 24;
/** Seconds before the turn-in in which DRIFT is perfect, and from where on the ring is on the sign. Its middle leaves the car half a second to swing its tail out. */ export const WINDOW = { from: 0.74, to: 0.26, ring: 1.7 } as const;
/** Is that the turn the order is for? A turn without a place (older rules, tests) is told by its side alone. */
export const isTurn = (x: number, z: number, side: number, T: { angle: number; x?: number; z?: number }): boolean => T.angle * side > 0 && (T.x === undefined || T.z === undefined || Math.hypot(T.x - x, T.z - z) < 22);
/** What the sign may say about the turn on it. */
export interface SignSay { /** Booked: the thumb may go. */ got: boolean; /** Holding counts from here on. */ armed: boolean; /** How much of the order is there, 0..1. */ fill: number; /** The order is gone: hold again. */ lost: boolean; /** The car is turning in. */ turning: boolean; /** The ring, 1 = just appeared, 0 = closed: the middle of the window. -1 = none. */ ring: number; /** Press now. */ hot: boolean; /** DRIFT was pressed: 1 ordinary, 2 perfect. */ slide: 0 | 1 | 2; /** ... before the ring was shut: say so. */ early: boolean }
export const noSay = (): SignSay => ({ got: false, armed: false, fill: 0, lost: false, turning: false, ring: -1, hot: false, slide: 0, early: false });
/** The words of the sign come from here and from nowhere else: the record of the car, compared with the turn that is on the sign. */
export function signOf(C: Corner | undefined, T: { dist: number; angle: number; x?: number; z?: number } | null | undefined, speed: number, helps: boolean, o: SignSay): SignSay {
  o.got = o.armed = o.lost = o.turning = o.hot = o.early = false; o.fill = 0; o.ring = -1; o.slide = 0; if (!T || C?.wild) return o; if (C?.free) helps = false; const side = T.angle > 0 ? 1 : -1;
  if (C) {
    const mine = C.side === side && isTurn(C.tx, C.tz, side, T); o.got = helps && mine && C.booked; o.turning = mine && C.on && !C.wait; o.lost = helps && mine && !o.got && C.lost > 0; o.fill = o.got ? 1 : helps && mine && !C.spent ? Math.min(1, C.held / BOOK) : 0; o.slide = o.got || !helps ? C.slide : 0; o.early = o.got && C.early > 0;
    const t = helps ? (o.got && C.on && C.wait ? C.tau : 9) : Math.abs(T.angle) > 0.8 && T.dist > 0 ? T.dist / Math.max(1, speed) : 9; /* without the help the same ring, counted to the place where one turns in */ if (!C.slide && t < WINDOW.ring && t > WINDOW.to - 0.1 && speed > 17) { o.ring = clamp((t - (WINDOW.from + WINDOW.to) / 2) / (WINDOW.ring - (WINDOW.from + WINDOW.to) / 2), 0, 1); o.hot = t <= WINDOW.from && t >= WINDOW.to; }
  }
  o.armed = helps && !o.got && T.dist >= 0 && Math.abs(T.angle) > LEAST && (o.fill > 0 || T.dist < reachOf(speed) || !!C?.asks && isTurn(C.ax, C.az, side, T)); return o;
}
// ------------------------------------------------------------------ HANDS ON (Automatic driving off): the numbers of the help, and what the sign says about the speed
/** `roll` = engine brake, m/s2 = c0 + c1 v + c2 v2. `races` = "Steering help" in races and duels, the only help there is by hand: a turn that the thumb is holding already follows the arc of the street. `arc` = the sideways grip it may use, `slide` = the same in a drift, both as a share of the tyres. */
export const HAND = { c0: 2.6, c1: 0.045, c2: 0.0017, races: true, arc: 1.6, slide: 1.75 } as const;
export const rolls = (v: number): number => HAND.c0 + v * HAND.c1 + v * v * HAND.c2;
/** How hard the car slows down by hand, m/s2: `foot` = the pedal, 0..1, `bite` as in core/pedals.ts, `brakes` = all the brakes it has on this ground. The engine goes on braking and gives way as the pedal goes down, so BRAKE is always more than letting go, in a night bus too. */
export const slows = (v: number, foot: number, bite: number, brakes: number, roll = 1): number => { const k = Math.pow(foot, bite); return k * brakes + (1 - k) * rolls(v) * roll; };
/** far = nothing to do yet, fits = go on like this, ease = let go of GAS, brake = letting go is not enough. */
export type Fit = 'far' | 'fits' | 'ease' | 'brake';
/** What a turn can be taken at by hand, m/s. `vc` on the sign is for careful hands in a normal car; this adds the tyres of the mode, the weight, the rain and the ground under the wheels: Flash Flood runs on dirt. */
export function handSpeed(vc: number, v: Vehicle): number { const h = v.def.handling, race = ((v as { feel?: { corner: number } }).feel?.corner ?? 1) > 1.05; return vc * (race ? 1.2 : 1.1) * Math.sqrt((0.5 + 0.5 * v.wetGrip) * clamp((v as { surfGrip?: number }).surfGrip ?? 1, 0.5, 1)) * (1 - clamp((1.5 - h.steerRate) * 0.8, 0, 0.25)); }
/**
 * The same for the turn itself. Three kinds do not go by `vc` alone. A corner between narrow streets: the widest arc there is room for is what counts (R), and on the boardwalks that is a third of the one downtown. A hairpin: no corner to cut there, the car has to go round the middle of the road (Switchback Road and the U-turns behind the beach: whoever came at what the
 * sign called fitting ran 10 m wide). And a long fast sweep: at 140 mph the tyres hold a sixth less than at 90, and what is left has to last for a hundred metres.
 */
export function turnSpeed(T: { angle?: number; vc?: number; r?: number; half?: number }, v: Vehicle): number {
  const vc = T.vc ?? 25, h = handSpeed(vc, v), a = Math.abs(T.angle ?? 0), sweep = h * (1 - 0.09 * clamp((vc - 40) / 12, 0, 1)); if (!T.r || a < 0.5) return sweep; const c = Math.cos(Math.min(3.1, a) / 2), R = Math.max(6, T.r) + (Math.max(0, (T.half ?? 8) - 2.4) * c) / (1 - c);
  return Math.min(sweep, Math.sqrt((28 - 2 * clamp((a - 1.7) / 0.4, 0, 1)) * R) * (h / vc));
}
/** What the plate reckons with: seconds until a thumb has done what it says, and the part of engine brake and brakes it counts on. `sure` = green for a thumb that is up: with GAS from now on nothing is asked of it for so long, `ease` included. */
export const TRUST = { ease: 0.5, roll: 0.9, brake: 0.45, foot: 0.85, sure: 1.5, /** m/s over the speed of the turn that a corner forgives: below that it never says BRAKE to somebody who has let go. */ spare: 2, /** Seconds of rolling that may be asked for. From 125 mph into an alley it would be eight, a quarter of a kilometre: there the plate stays dark, and then it is BRAKE. */ long: 5 } as const;
/** Sand and gravel hold the wheels, with GAS and without: sim.ts. */ const drags = (v: Vehicle, s: number): number => ((v as { surfDrag?: number }).surfDrag ?? 0) * Math.min(1, s / 18);
/** What the engine would do with the gas down, m/s2. */
const pulls = (v: Vehicle, turbo = false): number => { const h = v.def.handling, k = v.speed / (turbo ? h.boostSpeed : h.topSpeed); return (turbo ? h.boostAccel : h.accel) * Math.max(0, 1 - k * k) - drags(v, v.speed); };
/** What the pedals do right now, m/s2. */
const now = (v: Vehicle): number => (v.input.brake > 0.1 ? -foot(v, v.speed, v.input.brake) : v.boosting ? pulls(v, true) : v.input.throttle > 0.1 ? pulls(v) * v.input.throttle : -foot(v, v.speed, 0));
/** Slowing down with the pedal at `p`; downhill it is less. */
function foot(v: Vehicle, s: number, p: number): number { const F = (v as { feel?: { roll?: number; brakes?: { bite: number } } }).feel; return slows(s, p, F?.brakes?.bite ?? 2, v.def.handling.brake * Math.min(1, ((v as { surfGrip?: number }).surfGrip ?? 1) * (0.45 + 0.55 * v.wetGrip) + 0.05), F?.roll ?? 1) + drags(v, s) - clamp(-v.fwd.y * 9.5, 0, 4); }
/** The speed at which the car gets to the turn, `dist` metres on, when the thumb acts after `react` seconds: until then it goes on with `a` m/s2, then it rolls out, or brakes with the ramp of the button. `part` = how much of that one may count on. */
export function arrives(v: Vehicle, dist: number, a: number, react: number, brakes: boolean, part: number, /** Slow enough: no need to look any further. */ enough = 0): number {
  const dt = 0.05; let s = v.speed, d = dist; for (let t = 0; t < 9 && d > 0 && s > 2; t += dt) { if (t < react) s += a * dt; else { s -= foot(v, s, brakes ? ramp(t - react, BRAKE.road) : 0) * part * dt; if (s < enough) return s; } d -= s * dt; } return s;
}
type Ahead = { dist: number; angle?: number; vc?: number; r?: number; half?: number; x?: number; z?: number; to?: number };
/** Seconds of GAS that have to be all right before a thumb that is up is told to press. Slower than need be: less of it, rolling on to a crawl is worse than a short press. */ const quiet = (s: number, h: number): number => (s < h - 3 ? 1 : TRUST.sure);
/** GAS from the place where the wheel goes over, or from here when the car is in the corner already, and the thumb over all the way round: does it end up in the new street? In a wide one always when the speed fits; a narrow one, a boardwalk, is missed by ten metres. The turn is driven with 38 m/s2 sideways, what a thumb gets out of the tyres in a race. */
function holds(T: Ahead, v: Vehicle, s: number): boolean {
  const a = Math.abs(T.angle ?? 0), half = T.half ?? 8; if (T.to === undefined || T.x === undefined || T.z === undefined || !v.pos || a > 1.9 || (T.r ?? 0) > 30) return true; const side = Math.sign(T.angle!), grip = 38 * (handSpeed(1, v) / 1.2) ** 2, dt = 0.05;
  let y = T.dist > 0 ? 16 : ((T.x - v.pos.x) * Math.cos(T.to) - (T.z - v.pos.z) * Math.sin(T.to)) * side, rest = a, k = s; for (let t = 0; t < 3 && rest > 0.04; t += dt) { y -= k * Math.sin(rest) * dt; rest -= Math.min(k / Math.max(10, T.r ?? 10), grip / k) * dt; const q = k / v.def.handling.topSpeed; k += v.def.handling.accel * Math.max(0, 1 - q * q) * dt; } return -y < half - 1.5;
}
/**
 * Does the speed fit the turn that is on the sign? `was` = the last answer. Every colour is a promise, worked out by driving the metres that are left:
 *   ease   letting go of GAS half a second from now is needed, and it is enough. Never for more than five seconds of rolling
 *   brake  it is not enough any more, and it is time. Never to somebody who has let go in time
 *   fits   GAS all the way to the turn is all right (for a thumb that has let go: a second of it), and in the corner: GAS again. Between the two the plate stays dark, or yellow for a thumb that has just let go, until it could press again: a green that is taken back is worse than none
 */
export function fitOf(T: Ahead | null | undefined, v: Vehicle, was: Fit = 'far'): Fit {
  if (!T) return 'far'; const h = turnSpeed(T, v), d = T.dist, s = v.speed; if (d <= 0) return s > h + TRUST.spare ? 'brake' : s <= h + 0.5 && holds(T, v, s) ? 'fits' : 'ease'; const a = now(v), lifted = was === 'ease' || was === 'brake';
  if (was === 'brake') { if (arrives(v, d, Math.min(0, a), 0.3, false, 1, h) > h + TRUST.spare * 0.5) return 'brake'; } /* the thumb comes off the brake a moment after the word has gone */ else if (arrives(v, d, a, TRUST.brake, true, TRUST.foot, h) > h && arrives(v, d, -foot(v, s, 0), 0, false, 1, h) > h + TRUST.spare) return 'brake';
  if (arrives(v, d, a, TRUST.ease, false, TRUST.roll, h) > h + 0.3) return lifted || ((2 * d) / (s + h) < TRUST.long && arrives(v, d, a, TRUST.ease, false, 1, h) < h + TRUST.spare) ? 'ease' : 'far'; if (was !== 'fits' && d < TRUST.ease * s && !holds(T, v, s + Math.max(0, a) * (d / s))) return 'ease'; const near = d < 20 + s * 2.5 + (was === 'fits' ? 15 : 0); if (!near && !lifted) return 'far';
  const at = arrives(v, d, lifted ? pulls(v) : a, lifted ? quiet(s, h) : 9, false, TRUST.roll, h); return at <= h + (was === 'fits' ? 1.5 : 0.3) && (was === 'fits' || d > (TRUST.ease + TRUST.sure) * s || holds(T, v, at)) ? (near ? 'fits' : 'far') : lifted ? 'ease' : 'far';
}
/** GAS now, and that turn asks for the thumb within a second: then there is no green for the turn before it either. */ const soon = (T: Ahead, v: Vehicle): boolean => { const h = turnSpeed(T, v); return arrives(v, T.dist, pulls(v), quiet(v.speed, h), false, TRUST.roll, h) > h + 0.3; };
const RANK: Record<Fit, number> = { far: 0, fits: 0, ease: 1, brake: 2 };
/** The same for a plate people have to read: a word stays for half a second, and only a worse one may come at once. One per sign; `of` changes with the turn and starts it afresh. */
export class Fitting {
  now: Fit = 'far'; private t = 9; private x = Infinity; private z = Infinity; /** What the first turn alone says. */ private mine: Fit = 'far';
  /** `N` = the turn after it: one that comes right behind and needs less speed counts as well, or a hairpin behind a gentle bend is told when it is too late. `inside` = the car is in the first one already: about that one the plate only gets better from there, so whoever brakes on red has his green as soon as the speed fits and never stops in the crossing. */
  step(dt: number, T: (Ahead & { angle: number; x?: number; z?: number }) | null | undefined, v: Vehicle, N: (Ahead & { angle: number }) | null = null, inside = false): Fit {
    if (T && Math.hypot((T.x ?? 0) - this.x, (T.z ?? 0) - this.z) > 22 || !T) { this.x = T?.x ?? (T ? 0 : Infinity); this.z = T?.z ?? (T ? 0 : Infinity); this.now = this.mine = 'far'; this.t = 9; }
    const f = inside ? fitOf({ ...T!, dist: 0 }, v, this.mine) : fitOf(T, v, this.now), a = (this.mine = inside && RANK[f] > RANK[this.mine] ? this.mine : f), b = T && N && N.vc !== undefined ? fitOf(N, v, this.now) : 'far', n = a === 'brake' || b === 'brake' ? 'brake' : a === 'ease' || b === 'ease' ? 'ease' : a === 'fits' && this.now !== 'fits' && N && N.vc !== undefined && soon(N, v) ? (RANK[this.now] ? 'ease' : 'far') : a;
    this.t += dt; if (n !== this.now && (this.t >= 0.5 || inside || RANK[n] > RANK[this.now])) { this.now = n; this.t = 0; } return this.now;
  }
}
/** The car is just going round the corner that was on the sign, or straightening out behind it: nobody plans another way now (modes/lead.ts, rivals/open.ts). `out` = metres it is beyond the edge of that way: by hand nobody knows which corner the thumb means, and whoever is that far beside the way has taken another one, however long the thumb stays over. */
export const rounding = (v: unknown, out = 0): boolean => {
  const c = v as { corner?: Corner; hand?: number; yawRate?: number; speed?: number; input?: { steer: number } }, C = c.corner; if (C && c.hand) return out < 12 && ((C.on && !C.wait) || (Math.abs(c.input?.steer ?? 0) > 0.3 && Math.abs(c.yawRate ?? 0) > 0.35 && (c.speed ?? 0) > 8)); /* by hand nothing books a corner: the thumb and the car say it */
  return !!C && C.tx !== Infinity && ((C.on && !C.wait) || C.settle > 0);
};
/** Bends gentler than this are no turns: the road goes round, and the car with it. */ export const LEAST = 0.28;
/** The speed that goes with a radius. `grip` is what the mode adds to the tyres: the square of `corner` in feel.ts, about 1.35 in a race. */ export const cornerSpeed = (r: number, grip = 1): number => Math.sqrt(HARD * 0.8 * r * grip);

/** The arc from the car (at p, moving along heading h) to the line through (x, z) with heading to. Infinity when the line is not ahead. */
export function arcTo(p: V3, h: number, x: number, z: number, to: number): number {
  const dx = -Math.sin(h), dz = -Math.cos(h), ux = -Math.sin(to), uz = -Math.cos(to), c = dx * uz - dz * ux; if (Math.abs(c) < 0.05) return Infinity;
  const t = ((x - p.x) * uz - (z - p.z) * ux) / c; return t <= 0 ? 0 : t / Math.tan(Math.abs(wrapPi(to - h)) / 2);
}

/** The radius to drive now: an easy one where the street has room for it. 0 = too late for this street. */
export function arcNow(c: Corner, p: V3, h: number, speed: number, /** 1 = towards the inside of the new street, -1 = towards the outside. */ line = 0): number {
  const k = -line * 0.9, near = arcTo(p, h, c.x + c.ox * k, c.z + c.oz * k, c.h), far = arcTo(p, h, c.x + c.ox, c.z + c.oz, c.h); if (far < 5 || near > 1e6) return 0; return clamp(clamp((speed * speed) / EASY, near, far), R_MIN, c.go);
}

/** No crossing, but the road itself turns sharply: a corner all the same. */
const elbow = (j: Junction): boolean => j.kind === 'joint' && j.arms.length === 2 && j.arms[0].dir.x * j.arms[1].dir.x + j.arms[0].dir.z * j.arms[1].dir.z > -0.82;

/**
 * Which street does the driver mean? Fills c and says true when there is one within reach. `wish` = the turn the race or the arrow asks for
 * (left positive) and `far` the metres to it, when they are known: that crossing and that street win, and the wheel may come over early.
 */
export function findCorner(g: LaneGraph, p: V3, h: number, speed: number, side: number, c: Corner, wish = NaN, far = NaN, /** Where the turn on the sign is and which way it leads. Then only that crossing and that street will do. */ at: Bend | null = null): boolean {
  const known = !!at && at.x !== undefined && at.z !== undefined && at.to !== undefined, asked = Number.isFinite(wish) && wish * side > (known ? LEAST : 0.5) && (known || far < reachOf(speed)), reach = asked ? Math.max(reachOf(speed), far + 30) : 0;
  const dx = -Math.sin(h), dz = -Math.cos(h); let best = Infinity, J: Junction | null = null;
  for (const j of g.junctions) {
    if (!(j.kind === 'junction' || elbow(j)) || Math.abs(j.pos.y - p.y) > 5) continue; const x = j.pos.x - p.x, z = j.pos.z - p.z, f = x * dx + z * dz; if (f < -j.radius * 0.5 || f > (asked ? reach + 12 : 48) + j.radius) continue; const rank = asked && known ? Math.max(0, Math.hypot(j.pos.x - at!.x!, j.pos.z - at!.z!) - j.radius) : asked ? Math.abs(f - far - 16) : f; if (rank >= best) continue;
    if (Math.abs(x * dz - z * dx) > j.radius + 6) continue; best = rank; J = j;
  }
  if (!J || (asked && best > (known ? 12 : 26))) return false; /* the one on the sign is behind a bend: not the next one instead */ const free = (speed * speed) / EASY; let cost = Infinity, own = 10, face = -2; for (const a of J.arms) { const q = -(a.dir.x * dx + a.dir.z * dz); if (q > face) { face = q; own = c.bw = a.halfWidth; c.bx = a.pos.x; c.bz = a.pos.z; c.base = Math.atan2(a.dir.x, a.dir.z); } }
  for (const a of J.arms) {
    const to = Math.atan2(-a.dir.x, -a.dir.z), d = wrapPi(to - h) * side; if (d < (known && asked ? 0.4 : 0.55) || d > 2.3) continue;
    const k = asked && known ? Math.abs(wrapPi(to - at!.to!)) : Math.abs(d - (asked ? Math.abs(wish) : Math.PI / 2)); if (k >= cost || (asked && known && k > 0.6)) continue;
    // the outer half of the street: a wider arc, and room on the inside where the shop stands
    const off = a.halfWidth * 0.15, more = a.halfWidth * 0.5; T.h = to; T.x = a.pos.x + dx * off; T.z = a.pos.z + dz * off; T.ox = dx * more; T.oz = dz * more;
    T.go = clamp(1.7 * (own + a.halfWidth) - 2.5, 14, R_MAX); const r = arcNow(T, p, h, speed), need = arcTo(p, h, T.x, T.z, to); if (r <= 0 || (!asked && need > Math.max(R_MAX, free + 6))) continue; cost = k; c.go = T.go; c.wait = asked && need > T.go * 1.04; c.h = to; c.x = T.x; c.z = T.z; c.ox = T.ox; c.oz = T.oz; c.r = r;
  }
  if (cost === Infinity) return false; if (c.free && known && Math.abs((c.x - at!.x!) * Math.cos(at!.to!) - (c.z - at!.z!) * Math.sin(at!.to!)) > (at!.half ?? 8)) return fromBend(at, p, h, speed, side, c); /* a street with palms down the middle: the arm is all of it, the way is one side of it, and the arc ended among the palms */ c.slim = known && (at!.half ?? 8) < 5; c.side = side; c.waited = 0; return true;
}
/** A bend on the way that is no crossing at all (a point inside one road): the race knows where the two lines meet and how wide the new one is. */
export interface Bend { dist: number; angle: number; x?: number; z?: number; to?: number; half?: number; /** Radius of the road where it is tightest. */ r?: number }
export function fromBend(b: Bend | null | undefined, p: V3, h: number, speed: number, side: number, c: Corner): boolean {
  if (!b || b.to === undefined || b.x === undefined || b.z === undefined || b.dist > 330 || b.angle * side < LEAST) return false; const half = b.half ?? 8, dx = -Math.sin(h), dz = -Math.cos(h), d = wrapPi(b.to - h) * side; if (d < 0.25 || d > 2.3) return false;
  c.h = b.to; c.x = b.x + dx * half * 0.15; c.z = b.z + dz * half * 0.15; c.ox = dx * half * 0.5; c.oz = dz * half * 0.5; c.go = Math.max(clamp(3.4 * half - 2.5, 14, R_MAX), Math.min(110, (b.r ?? 0) * 0.95)); /* a long bend: round it with the road, never straight on and then hard over */ c.base = wrapPi(b.to - b.angle); /* the street, not the car: that one may still be on its way out of the last corner */ c.bw = 0; const r = arcNow(c, p, h, speed); if (r <= 0) return false; c.r = r; c.wait = arcTo(p, h, c.x, c.z, c.h) > c.go * 1.04; c.slim = half < 5; c.side = side; c.waited = 0; return true;
}
/** Radians to lean while it waits: towards the inside until just past the middle of the street, back again from further over. */
export function lean(c: Corner, p: V3, free: number, speed = 30): number {
  if (c.bw <= 0 || c.ahead > 70) return free; const ux = -Math.sin(c.base), uz = -Math.cos(c.base), inner = ((p.x - c.bx) * uz - (p.z - c.bz) * ux) * c.side; return Math.abs(inner) > c.bw + 14 ? free : clamp(((0.1 * c.bw - inner) * 0.9) / Math.max(12, speed), -6 / Math.max(25, speed), 5 / Math.max(25, speed));
}
/** Radians to turn from the place where the arc begins to its apex, seen from the end: less than that is left = the way out. */ export const apexOf = (c: Corner): number => (c.slim ? 0.3 : Math.max(0.3, Math.abs(wrapPi(c.h - c.base)) / 2));
/** How good the line was, 0..1: in to the apex, and out again. */ export const good = (c: Corner): number => (c.nA < 2 ? 0 : clamp((c.inA / c.nA) * 1.6, 0, 1) * (1 - clamp((c.inB / Math.max(1, c.nB)) * 1.2, 0, 1)));
/** While waiting: is it time? Keeps count of the metres left, for the brakes. */
export function ready(c: Corner, p: V3, h: number): boolean { const need = arcTo(p, h, c.x, c.z, c.h); c.ahead = Math.max(0, (need - c.go) * Math.tan(Math.abs(wrapPi(c.h - h)) / 2)); return need <= c.go * 1.04; }
/** Too late for this street: also the outer edge of it is nearer than the tightest arc. After a hop over the crossing the car must not turn into the wall behind it. */
export const gone = (c: Corner, p: V3, h: number): boolean => arcTo(p, h, c.x + c.ox, c.z + c.oz, c.h) < 6;
/**
 * Seconds a drift has won over the help alone: the same metres driven both ways, from the press until 60 m after the corner. `v0` and `d0` = speed and metres to the
 * turn-in at the press, `arc` = metres of arc, `t` = seconds the drift took until now, `now` = its speed, `help` = what the help drives into the arc at, `lim` = what it may reach in it, `pull` = the engine, m/s2.
 */
export function timeWon(v0: number, d0: number, arc: number, t: number, now: number, help: number, pull: number, top = 85, kick = 0, lim = help): number {
  const dt = 1 / 30, on = (v: number, a: number): number => v + a * Math.max(0, 1 - (v / top) ** 2) * dt; let s = 0, v = v0, a = 0; for (; s < d0 + arc && a < 9; a += dt) { const ok = s < d0 ? Math.sqrt(help * help + 34 * (d0 - s)) : (help + lim) / 2; v = v > ok ? Math.max(ok, v - 22 * dt) : Math.min(ok, on(v, pull)); s += v * dt; }
  let b = t; for (let q = 0; q < 60 && a < 20; a += dt) { v = on(v, pull); q += v * dt; } let w = now; for (let q = 0, k = 0; q < 60 && b < 20; b += dt, k += dt) { w = on(w, pull + (k < 0.5 ? kick : 0)); q += w * dt; } return a - b;
}
/** The perfect drift: how much faster than the help's own limit the car goes through the arc, how hard it is pushed out of it, and how much faster an ordinary drift and BOOST are than automatic gas alone; the push at the end of an ordinary one, so that a press too late costs nothing. */
export const PERFECT = { speed: 1.06, kick: 20, plain: 1.12, after: 14, /** The push after a good line, and how much faster than the help BOOST may go on the way out. */ line: 11, burn: 1.1 } as const;
const T = noCorner();
