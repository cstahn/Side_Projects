/**
 * CORNER HELP, part of "Steering help". Holding the wheel right over near a crossing means "I want that street". The car then drives the arc that
 * ends in the middle of it, slows to what the arc allows, and is caught when it points down the new street, because nobody lets go to the
 * tenth of a second. Away from crossings, or with a light touch on the wheel, nothing here does anything.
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
  /** Steps left in which hands off means: down that street. */ settle: number;
  /** Where the arc should end: a little past the middle of the new street. */ x: number; z: number;
  /** From there to the outer lane, for a car that turns in late. */ ox: number; oz: number;
}
export const noCorner = (): Corner => ({ on: false, side: 0, h: 0, r: 0, held: 0, caught: 0, spent: false, settle: 0, x: 0, z: 0, ox: 0, oz: 0 });

/** Tightest arc the help drives, and the widest it still calls a corner. */ const R_MIN = 8, R_MAX = 34;
/** Sideways pull in m/s2: what feels right, and the most the help will use when the wheel came over late. */ const EASY = 28, HARD = 44;
/** The speed that goes with a radius. */ export const cornerSpeed = (r: number): number => Math.sqrt(HARD * 0.8 * r);

/** The arc from the car (at p, moving along heading h) to the line through (x, z) with heading to. Infinity when the line is not ahead. */
export function arcTo(p: V3, h: number, x: number, z: number, to: number): number {
  const dx = -Math.sin(h), dz = -Math.cos(h), ux = -Math.sin(to), uz = -Math.cos(to), c = dx * uz - dz * ux; if (Math.abs(c) < 0.05) return Infinity;
  const t = ((x - p.x) * uz - (z - p.z) * ux) / c; return t <= 0 ? 0 : t / Math.tan(Math.abs(wrapPi(to - h)) / 2);
}

/** The radius to drive now: an easy one where the street has room for it. 0 = too late for this street. */
export function arcNow(c: Corner, p: V3, h: number, speed: number): number {
  const near = arcTo(p, h, c.x, c.z, c.h), far = arcTo(p, h, c.x + c.ox, c.z + c.oz, c.h); if (far < 5 || near > 1e6) return 0; return clamp(clamp((speed * speed) / EASY, near, far), R_MIN, R_MAX);
}

/**
 * Which street does the driver mean? Fills c and says true when there is one within reach. `wish` = the turn the race or the arrow asks for
 * (left positive), when it is known: of two streets on the same side that one wins.
 */
export function findCorner(g: LaneGraph, p: V3, h: number, speed: number, side: number, c: Corner, wish = NaN): boolean {
  const dx = -Math.sin(h), dz = -Math.cos(h); let best = Infinity, J: Junction | null = null;
  for (const j of g.junctions) {
    if (j.kind !== 'junction' || Math.abs(j.pos.y - p.y) > 5) continue; const x = j.pos.x - p.x, z = j.pos.z - p.z, f = x * dx + z * dz; if (f < -j.radius * 0.5 || f > 48 + j.radius || f >= best) continue;
    if (Math.abs(x * dz - z * dx) > j.radius + 6) continue; best = f; J = j;
  }
  if (!J) return false; const free = (speed * speed) / EASY; let cost = Infinity;
  for (const a of J.arms) {
    const to = Math.atan2(-a.dir.x, -a.dir.z), d = wrapPi(to - h) * side; if (d < 0.55 || d > 2.3) continue;
    const k = Math.abs(d - (Number.isFinite(wish) && wish * side > 0 ? Math.abs(wish) : Math.PI / 2)); if (k >= cost) continue;
    // the outer half of the street: a wider arc, and room on the inside where the shop stands
    const off = a.halfWidth * 0.15, more = a.halfWidth * 0.5; T.h = to; T.x = a.pos.x + dx * off; T.z = a.pos.z + dz * off; T.ox = dx * more; T.oz = dz * more;
    const r = arcNow(T, p, h, speed); if (r <= 0 || arcTo(p, h, T.x, T.z, to) > Math.max(R_MAX, free + 6)) continue; cost = k; c.h = to; c.x = T.x; c.z = T.z; c.ox = T.ox; c.oz = T.oz; c.r = r;
  }
  if (cost === Infinity) return false; c.side = side; return true;
}
const T = noCorner();
