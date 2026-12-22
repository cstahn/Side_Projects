/**
 * BEND SIGNS: chevron boards on the outer side of every bend, and a pair of them where a street ends at a junction. They light up in your headlights
 * (faint glow = reflector, see midnight.ts), so at night the next bend is there two to three seconds early. They are ordinary breakable props.
 * Runs once over the finished map and only looks at the lane graph, so new roads get their signs by themselves.
 */
import type { LaneGraph, RoadSegment } from './lanes';
import type { WorldBuilder } from './builder';
import { headingOf } from '../core/math';
import { along, lengthOf } from './roads';
import './propdefs-night';

/** Bends wider than this need no sign, even flat out. */
const WIDEST = 330, LOOK = 15, turn = (ax: number, az: number, bx: number, bz: number): number => Math.atan2(ax * bz - az * bx, ax * bx + az * bz);

/** `ways` = tracks, short cuts and ramps (no traffic): nothing may stand in them either. */
export function bendSigns(b: WorldBuilder, g: LaneGraph, ways?: LaneGraph): number {
  const taken: { x: number; y: number; z: number }[] = b.props.filter((p) => p.type.startsWith('sign_arrow')); let n = 0; // boards somebody put there by hand count
  const O = { pos: { x: 0, y: 0, z: 0 }, dir: { x: 0, y: 0, z: 0 } }, open = (x: number, z: number, y: number, room: number): boolean => { // clear of planned squares, tracks, lanes and other things
    if (!b.isClear(x, z)) return false; const w = ways?.lanes.length ? ways.nearestLane({ x, y, z }, 12) : null; if (w) { ways!.laneAt(w.lane, w.s, O); if (w.dist < w.lane.width / 2 + 2 && Math.abs(O.pos.y - y) < 3) return false; }
    for (const p of b.props) if (Math.abs(p.x - x) < room && Math.abs(p.z - z) < room && Math.hypot(p.x - x, p.z - z) < room && Math.abs(p.y - y) < 3) return false;
    const l = g.nearestLane({ x, y, z }, 8, undefined, true); return !l || l.dist > l.lane.width / 2 + 1.3;
  };
  const free = (x: number, z: number, y: number): boolean => { for (const p of taken) if (Math.hypot(p.x - x, p.z - z) < 6.5 && Math.abs(p.y - y) < 3) return false; return open(x, z, y, 2.1); };
  const put = (x: number, y: number, z: number, h: number, right: boolean): void => { taken.push(b.prop(right ? 'sign_arrow' : 'sign_arrow_l', x, z, h, { y })); n++; };
  /** One board at q metres, on the outer side, for the traffic that drives along (way 1) or against the line (-1). */
  const board = (s: RoadSegment, q: number, right: boolean, way: 1 | -1): boolean => {
    const side = right ? -1 : 1, { p, d, b: lean } = along(s.pts, q), l = Math.hypot(d.x, d.z) || 1, dx = d.x / l, dz = d.z / l, at = (off: number) => ({ x: p.x - dz * off * side, z: p.z + dx * off * side }), edge = p.y + lean * s.halfWidth * side;
    // it looks at the cars that come, turned a little toward the road
    const fx = -dx * way + dz * side * .42, fz = -dz * way - dx * side * .42, h = headingOf(fx, fz), arrow = way > 0 ? right : !right;
    for (const off of [1.25, 2.1]) { const c = at(s.halfWidth + off), y = b.groundY(c.x, c.z); if (Math.abs(y - edge) < .55 && free(c.x, c.z, y)) { put(c.x, y, c.z, h, arrow); return true; } }
    const c = at(s.halfWidth + .1), y = b.groundY(at(s.halfWidth + 2).x, at(s.halfWidth + 2).z); // the land falls away: up on the barrier
    if (y < edge - .55 && free(c.x, c.z, edge)) { put(c.x, edge + .82, c.z, h, arrow); return true; } return false;
  };
  /** The same on a wide planted median: for the half of the road whose outer edge it is. */
  const middle = (s: RoadSegment, q: number, right: boolean): void => {
    const way = right ? 1 : -1, { p, d, b: lean } = along(s.pts, q), l = Math.hypot(d.x, d.z) || 1, dx = d.x / l, dz = d.z / l, x = p.x - dz * s.divider, z = p.z + dx * s.divider, y = b.groundY(x, z);
    if (Math.abs(y - p.y - lean * s.divider) < .6 && free(x, z, y)) put(x, y, z, headingOf((-dx - dz * .3) * way, (-dz + dx * .3) * way), true); // whoever has the median on the outside turns right
  };
  for (const s of g.segments) {
    const L = lengthOf(s.pts); let next = 12, i = 0; for (let q = 12; q < L - 10; q += 3) {
      if (q < next) continue; const a = along(s.pts, Math.max(0, q - LOOK)), c = along(s.pts, Math.min(L, q + LOOK)), k = turn(a.d.x, a.d.z, c.d.x, c.d.z), R = (Math.min(L, q + LOOK) - Math.max(0, q - LOOK)) / Math.max(1e-4, Math.abs(k)); if (R > WIDEST) continue;
      const right = k > 0, way: 1 | -1 = s.median > .5 ? (right ? -1 : 1) : !s.lanesBack || i % 2 === 0 ? 1 : -1; // with a barrier in the middle only one half of the road drives along the outer edge
      if (s.median >= 2.5) middle(s, q + 4, right); // half a step on, so it never stands level with the one at the edge
      if (board(s, q, right, way)) { i++; next = q + Math.min(34, Math.max(11, R * .13)) * (s.median > .5 || !s.lanesBack ? 1 : .62); }
    }
  }
  // streets that end: two boards on the far side, one each way
  for (const j of g.junctions) if (j.arms.length >= 3) for (const a of j.arms) {
    const tx = -a.dir.x, tz = -a.dir.z; if (j.arms.some((o) => o !== a && o.dir.x * tx + o.dir.z * tz > .72)) continue;
    let far = 0; const O = j.outline; for (let i = 0; i < O.length; i++) { const p = O[i], q = O[(i + 1) % O.length], ex = q.x - p.x, ez = q.z - p.z, det = tx * -ez + tz * ex; if (Math.abs(det) < 1e-6) continue; const u = ((p.x - a.pos.x) * -ez + (p.z - a.pos.z) * ex) / det, v = (tx * (p.z - a.pos.z) - tz * (p.x - a.pos.x)) / det; if (v >= 0 && v <= 1 && u > far) far = u; }
    if (far < 6) continue; for (const k of [-1, 1]) for (const off of [1.4, 2.4]) { const x = a.pos.x + tx * (far + off) - tz * k * 1.5, z = a.pos.z + tz * (far + off) + tx * k * 1.5, y = b.groundY(x, z); if (Math.abs(y - j.pos.y) > .6 || !open(x, z, y, 1.6)) continue; put(x, y, z, headingOf(-tx, -tz), k > 0); break; }
  }
  return n;
}
