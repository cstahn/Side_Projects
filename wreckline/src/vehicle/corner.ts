/**
 * CORNER HELP, part of "Steering help". Holding the wheel right over near a crossing means "I want that street". The car then drives the arc that
 * ends in the middle of it, slows to what the arc allows, and is caught when it points down the new street, because nobody lets go to the
 * tenth of a second. Away from crossings, or with a light touch on the wheel, nothing here does anything.
 *
 * Turning the wheel too early is the other half of the problem: the sign says LEFT, the thumb goes left, and the shop on the inside of the corner is in
 * the way. When the arrow asks for that turn, the car waits on its street, slows down, and turns in when the arc fits.
 *
 * Headings as everywhere: 0 = -Z, positive = left.
 */
import type { V3 } from '../core/types';
import type { Junction, LaneGraph } from '../world/lanes';
import { clamp, wrapPi } from '../core/math';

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
  /** From there to the outer lane, for a car that turns in late. */ ox: number; oz: number;
}
export const noCorner = (): Corner => ({ on: false, side: 0, h: 0, r: 0, held: 0, caught: 0, spent: false, wait: false, go: R_MAX, waited: 0, base: 0, ahead: 0, bx: 0, bz: 0, bw: 0, settle: 0, order: 0, x: 0, z: 0, ox: 0, oz: 0 });

/** Tightest arc the help drives, and the widest it still calls a corner. */ const R_MIN = 8, R_MAX = 34;
/** Sideways pull in m/s2: what feels right, and the most the help will use when the wheel came over late. */ const EASY = 28, HARD = 44;
/** From here on the thumb counts as an order for the corner on the sign, however early. The sign turns yellow at the same moment (ui/hud/arrow.ts). */ export const reachOf = (speed: number): number => 110 + speed * 1.4;
/** How far the wheel has to be over for that: a bit less than half of a thumb's way. */ export const ENOUGH = 0.26;
/** The speed that goes with a radius. `grip` is what the mode adds to the tyres: the square of `corner` in feel.ts, about 1.35 in a race. */ export const cornerSpeed = (r: number, grip = 1): number => Math.sqrt(HARD * 0.8 * r * grip);

/** The arc from the car (at p, moving along heading h) to the line through (x, z) with heading to. Infinity when the line is not ahead. */
export function arcTo(p: V3, h: number, x: number, z: number, to: number): number {
  const dx = -Math.sin(h), dz = -Math.cos(h), ux = -Math.sin(to), uz = -Math.cos(to), c = dx * uz - dz * ux; if (Math.abs(c) < 0.05) return Infinity;
  const t = ((x - p.x) * uz - (z - p.z) * ux) / c; return t <= 0 ? 0 : t / Math.tan(Math.abs(wrapPi(to - h)) / 2);
}

/** The radius to drive now: an easy one where the street has room for it. 0 = too late for this street. */
export function arcNow(c: Corner, p: V3, h: number, speed: number): number {
  const near = arcTo(p, h, c.x, c.z, c.h), far = arcTo(p, h, c.x + c.ox, c.z + c.oz, c.h); if (far < 5 || near > 1e6) return 0; return clamp(clamp((speed * speed) / EASY, near, far), R_MIN, c.go);
}

/** No crossing, but the road itself turns sharply: a corner all the same. */
const elbow = (j: Junction): boolean => j.kind === 'joint' && j.arms.length === 2 && j.arms[0].dir.x * j.arms[1].dir.x + j.arms[0].dir.z * j.arms[1].dir.z > -0.82;

/**
 * Which street does the driver mean? Fills c and says true when there is one within reach. `wish` = the turn the race or the arrow asks for
 * (left positive) and `far` the metres to it, when they are known: that crossing and that street win, and the wheel may come over early.
 */
export function findCorner(g: LaneGraph, p: V3, h: number, speed: number, side: number, c: Corner, wish = NaN, far = NaN): boolean {
  const asked = Number.isFinite(wish) && wish * side > 0.5 && far < reachOf(speed);
  const dx = -Math.sin(h), dz = -Math.cos(h); let best = Infinity, J: Junction | null = null;
  for (const j of g.junctions) {
    if (!(j.kind === 'junction' || elbow(j)) || Math.abs(j.pos.y - p.y) > 5) continue; const x = j.pos.x - p.x, z = j.pos.z - p.z, f = x * dx + z * dz; if (f < -j.radius * 0.5 || f > (asked ? reachOf(speed) + 12 : 48) + j.radius) continue; const rank = asked ? Math.abs(f - far - 16) : f; if (rank >= best) continue;
    if (Math.abs(x * dz - z * dx) > j.radius + 6) continue; best = rank; J = j;
  }
  if (!J || (asked && best > 26)) return false; /* the one on the sign is behind a bend: not the next one instead */ const free = (speed * speed) / EASY; let cost = Infinity, own = 10, face = -2; for (const a of J.arms) { const q = -(a.dir.x * dx + a.dir.z * dz); if (q > face) { face = q; own = c.bw = a.halfWidth; c.bx = a.pos.x; c.bz = a.pos.z; c.base = Math.atan2(a.dir.x, a.dir.z); } }
  for (const a of J.arms) {
    const to = Math.atan2(-a.dir.x, -a.dir.z), d = wrapPi(to - h) * side; if (d < 0.55 || d > 2.3) continue;
    const k = Math.abs(d - (asked ? Math.abs(wish) : Math.PI / 2)); if (k >= cost) continue;
    // the outer half of the street: a wider arc, and room on the inside where the shop stands
    const off = a.halfWidth * 0.15, more = a.halfWidth * 0.5; T.h = to; T.x = a.pos.x + dx * off; T.z = a.pos.z + dz * off; T.ox = dx * more; T.oz = dz * more;
    T.go = clamp(1.7 * (own + a.halfWidth) - 2.5, 14, R_MAX); const r = arcNow(T, p, h, speed), need = arcTo(p, h, T.x, T.z, to); if (r <= 0 || (!asked && need > Math.max(R_MAX, free + 6))) continue; cost = k; c.go = T.go; c.wait = asked && need > T.go * 1.04; c.h = to; c.x = T.x; c.z = T.z; c.ox = T.ox; c.oz = T.oz; c.r = r;
  }
  if (cost === Infinity) return false; c.side = side; c.waited = 0; return true;
}
/** A bend on the way that is no crossing at all (a point inside one road): the race knows where the two lines meet and how wide the new one is. */
export interface Bend { dist: number; angle: number; x?: number; z?: number; to?: number; half?: number }
export function fromBend(b: Bend | null | undefined, p: V3, h: number, speed: number, side: number, c: Corner): boolean {
  if (!b || b.to === undefined || b.x === undefined || b.z === undefined || b.dist > reachOf(speed) || b.angle * side < 0.5) return false; const half = b.half ?? 8, dx = -Math.sin(h), dz = -Math.cos(h), d = wrapPi(b.to - h) * side; if (d < 0.4 || d > 2.3) return false;
  c.h = b.to; c.x = b.x + dx * half * 0.15; c.z = b.z + dz * half * 0.15; c.ox = dx * half * 0.5; c.oz = dz * half * 0.5; c.go = clamp(3.4 * half - 2.5, 14, R_MAX); c.base = wrapPi(b.to - b.angle); /* the street, not the car: that one may still be on its way out of the last corner */ c.bw = 0; const r = arcNow(c, p, h, speed); if (r <= 0) return false; c.r = r; c.wait = arcTo(p, h, c.x, c.z, c.h) > c.go * 1.04; c.side = side; c.waited = 0; return true;
}
/** Radians to lean while it waits: towards the inside until just past the middle of the street, back again from further over. */
export function lean(c: Corner, p: V3, free: number, speed = 30): number {
  if (c.bw <= 0 || c.ahead > 70) return free; const ux = -Math.sin(c.base), uz = -Math.cos(c.base), inner = ((p.x - c.bx) * uz - (p.z - c.bz) * ux) * c.side; return Math.abs(inner) > c.bw + 14 ? free : clamp(((0.1 * c.bw - inner) * 0.9) / Math.max(12, speed), -6 / Math.max(25, speed), 5 / Math.max(25, speed));
}
/** While waiting: is it time? Keeps count of the metres left, for the brakes. */
export function ready(c: Corner, p: V3, h: number): boolean { const need = arcTo(p, h, c.x, c.z, c.h); c.ahead = Math.max(0, (need - c.go) * Math.tan(Math.abs(wrapPi(c.h - h)) / 2)); return need <= c.go * 1.04; }
const T = noCorner();
