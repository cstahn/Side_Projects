/**
 * EYES: where the reflectors stand that lead you through the dark country: on the posts and rails of the hill and canyon roads, and on the stakes of the dirt tracks.
 * The posts themselves fade out after 60 m; these points carry on to 330 m. Drawn by render/studs.ts. Four numbers each: x, y, z, colour (0 white, 5 red, 10 amber).
 *
 * An eye without a post is a white ball in the air. So this file counts exactly like the builders do: roadsides() in redrock-build.ts, countryRoad() and guardRail() in ring-kit.ts
 * with the gaps of hill.ts, Way.light() in wilds.ts. tests/eyes.test.ts looks for the post behind every single one.
 */
import { within, rest, piece, spot, type Range } from './districts/ring-kit';
import { SPILL, SPILL_W } from './districts/hill-road';
import { WILDS } from './districts/wilds-road';
import { offsetLine, type LaneGraph, type RoadPt } from './lanes';
import { inYard } from './lots';
import { curbside, lengthOf } from './roads';

const RED = 5, AMBER = 10, WHITE = 0;
/** Where the rail of the hill roads gives way (WEAK in hill.ts): [road, metres along, width, side]. */
const WEAK: readonly (readonly [string, number, number, 1 | -1])[] = [['hill-switch', 158, 12, 1], ['hill-switch', 292, 14, -1], ['hill-down', 150, 14, 1], ['hill-hairpin', 70, 12, -1]];
/** Where things stand across a dirt track there are no stakes (Way.keep in wilds.ts): [middle, half length]. m = mound, r = ramp, l = logs, three of 3 m = rollers. */
const m = 8.6, r = 7.7, l = 6.9, TRACK: Record<string, readonly (readonly [number, number])[]> = {
  'wild-scarecrow': [[66, m], [130, r], [208, 3.2], [216, 3.2], [224, 3.2]], 'wild-smugglers': [[52, m], [224, r]], 'wild-drain': [[40, r], [89, 19], [136, m]], 'wild-derby': [[36, r], [76, m], [236, 11], [266, m], [378, r]],
  'wild-goat': [[50, r], [78, m], [161, r], [305, r], [364, r]], 'wild-back': [[56, m], [172, r], [252, m], [330, r], [384, m], [456, r]], 'wild-owl': [[205, l], [323, l], [423, r]], 'wild-firefly': [[64, r], [250, l]], 'wild-keeper': [[62, r], [106, m], [236, 3.2], [244, 3.2], [252, 3.2], [334, l]],
};
/** Where a dirt track or the flood crosses the edge of a hill road (openings() in hill.ts). */
function openings(pts: readonly RoadPt[], hw: number, side: 1 | -1): Range[] {
  const L = lengthOf(pts), out: Range[] = [], ends = [...WILDS.flatMap((w) => [w.pts[0], w.pts[w.pts.length - 1]].map((p) => ({ p, r: 8 }))), ...[SPILL[2], SPILL[4]].map((p) => ({ p, r: SPILL_W + 2 }))];
  for (const e of ends) { let best = 1e9, at = 0; for (let s = 0; s <= L; s += 1.5) { const c = spot(pts, s, side * hw), d = Math.hypot(c.x - e.p.x, c.z - e.p.z); if (d < best) { best = d; at = s; } } const o = spot(pts, at, -side * hw); if (best < (e.r > 10 ? 24 : 12) && best < Math.hypot(o.x - e.p.x, o.z - e.p.z)) out.push([at - e.r, at + e.r]); } return out;
}
export function countryEyes(g: LaneGraph, groundY: (x: number, z: number) => number): number[] {
  const out: number[] = [], put = (x: number, y: number, z: number, c: number): void => { if (!inYard(x, z)) out.push(x, y, z, c); }; /* no eye where the yard of a house has raised the ground after the post was built (lots.ts) */
  for (const s of g.segments) {
    if (s.road.startsWith('rk_')) for (const side of [1, -1] as const) curbside(s, side, 14, 0.7, (x, z) => put(x, groundY(x, z) + 0.69, z, side > 0 ? AMBER : WHITE), 5, 3);
    if (s.road.startsWith('hill-')) for (const side of [1, -1] as const) {
      const hw = s.halfWidth, L = lengthOf(s.pts), gaps: Range[] = [...WEAK.filter((w) => w[0] === s.road && w[3] === side).map((w): Range => [w[1] - w[2] / 2, w[1] + w[2] / 2]), ...openings(s.pts, hw, side)];
      /** Level ground beside the road: posts. Anywhere else: a rail. `drop` is 3 there; close calls get no eye at all, the land is stored a little coarser than it was built. */
      const level = (drop: number): Range[] => { const o: Range[] = []; let from = -1; for (let q = 0; q <= L; q += 4) { const c = spot(s.pts, q, side * (hw + 12)), e = spot(s.pts, q, side * hw), flat = groundY(c.x, c.z) > e.y - drop; if (flat && from < 0) from = q; if ((!flat || q + 4 > L) && from >= 0) { if (q - from > 9 || from === 0) o.push([from, q + (q + 4 > L ? 4 : 0)]); from = -1; } } return o; };
      const safe = level(3), less = level(2.8), more = level(3.2); for (let q = 5; q < L; q += 13) { if (!within(q, safe) || !within(q, less) || !within(q, more) || within(q, gaps)) continue; const c = spot(s.pts, q, side * (hw + 0.7)); put(c.x, groundY(c.x, c.z) + 0.845, c.z, side > 0 ? RED : WHITE); }
      for (const [a, z] of rest(L, [...gaps, ...safe])) { if (z - a < 3) continue; const p = piece(s.pts, a, z, 9), E = offsetLine(p, side * (hw + 0.35)), O = offsetLine(p, side * (hw + 0.47)); for (let i = 0; i + 1 < E.length; i += 2) put(E[i].x - (O[i].x - E[i].x) * 0.3, E[i].y + 0.955, E[i].z - (O[i].z - E[i].z) * 0.3, side > 0 ? WHITE : AMBER); }
    }
  }
  for (const w of WILDS) { const keep = TRACK[w.id] ?? []; for (let q = 9, L = lengthOf(w.pts); q < L - 6; q += 14) { if (keep.some(([a, h]) => Math.abs(q - a) < h)) continue; for (const k of [-1, 1]) { const c = spot(w.pts, q, k * (w.hw + 0.4)); put(c.x, groundY(c.x, c.z) + 0.745, c.z, k > 0 ? AMBER : WHITE); } } }
  return out;
}
