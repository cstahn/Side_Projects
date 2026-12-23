/**
 * EYES: where the reflectors stand that lead you through the dark country: on the posts of the hill and canyon roads, and on the stakes of the dirt tracks.
 * The posts themselves are built by countryRoad() (ring-kit.ts) and Way.light() (wilds.ts) and fade out after 60 m; these points carry on to 330 m.
 * Drawn by render/studs.ts. Four numbers each: x, y, z, colour (0 white, 10 amber).
 */
import { spot } from './districts/ring-kit';
import { WILDS } from './districts/wilds-road';
import type { LaneGraph } from './lanes';
import { lengthOf } from './roads';

export function countryEyes(g: LaneGraph, groundY: (x: number, z: number) => number): number[] {
  const out: number[] = [], put = (x: number, y: number, z: number, amber: boolean): void => { out.push(x, y, z, amber ? 10 : 0); };
  for (const s of g.segments) if (/^(hill-|rk_)/.test(s.road)) for (let q = 5, L = lengthOf(s.pts); q < L; q += 13) for (const k of [-1, 1]) { const c = spot(s.pts, q, k * (s.halfWidth + 0.7)), y = groundY(c.x, c.z); put(c.x, (y > c.y - 0.8 && y < c.y + 1 ? y : c.y) + 0.9, c.z, false); } // where the land falls away they sit on the rail
  for (const w of WILDS) for (let q = 9, L = lengthOf(w.pts); q < L - 6; q += 14) for (const k of [-1, 1]) { const c = spot(w.pts, q, k * (w.hw + 0.4)); put(c.x, groundY(c.x, c.z) + 0.97, c.z, k > 0); }
  return out;
}
