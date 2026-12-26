/**
 * STREETS: two things that races and free roam both need from the road network. Where a car goes back on the road (on the way to where it is
 * going, facing it), and the line on the map from here to there.
 */
import { Layer, type Game } from '../core/contracts';
import type { V3, Vehicle } from '../core/types';
import { headingOf, wrapPi } from '../core/math';
import type { Goal, Nav, Spot as OnRoad, Taste } from '../rivals/nav';
import { facing } from '../rivals/open';
import type { Spot } from './modes';

const TASTE: Taste = { cut: () => 4, turn: 1.4 }, P: V3 = { x: 0, y: 0, z: 0 };
/**
 * Puts `out` on a road near the car from where the goal is reached soonest without turning round first. A road that begins by leading away from
 * the goal has to be a good deal quicker to win: after a reset nobody wants to look at the wrong end of the street. False when there is no road.
 */
export function ontoWay(g: Game, nav: Nav, v: Vehicle, goal: Goal, out: Spot, /** Look for a road here instead of where the car is now. */ at: V3 = v.pos, /** At least so many metres must still be left: a reset is no lift. */ least = 0, /** And where it goes from there: nobody should reach the goal from the side that leads the long way round afterwards. */ after?: Goal): boolean {
  let near = nav.around(at, 45); /* real roads only, not the track along the water */ if (!near.some((q) => q.dist < 20)) { const l = nav.around(at, 75); if (l.length) near = l; } /* well beside the road: the other half of a divided one is as good */ if (!near.length) near = nav.around(at, 110); if (!near.length) { const s = nav.snap(at, undefined, 300, true); if (!s) return false; near = [s]; const b = nav.edges[s.edge]; if (b.back >= 0) near.push({ edge: b.back, s: b.len - s.s, side: 0, dist: s.dist }); }
  const gx = goal.x - at.x, gz = goal.z - at.z, gl = Math.hypot(gx, gz) || 1; let best: OnRoad | null = null, bc = Infinity;
  for (let s of near) {
    const r = nav.find(s, goal, TASTE, Infinity); if (!r) continue; let back = 0; if (r.len < least) { const to = Math.max(4, s.s - (least - r.len)); back = Math.max(0, least - r.len - (s.s - to)); s = { ...s, s: to }; } /* back along the road until nothing is won */
    const on = after && nav.find({ edge: r.edges[r.edges.length - 1], s: r.s1, side: 0, dist: 0 }, after, TASTE, Infinity), h = nav.headingAt(nav.edges[s.edge], s.s), face = (-Math.sin(h) * gx - Math.cos(h) * gz) / gl, c = r.time + (on ? on.time : 0) + s.dist * 0.12 + back * 0.4 + (face < 0.15 ? 2.5 + 5 * Math.max(0, -face) : 0); if (c < bc) { bc = c; best = s; }
  }
  if (!best) return false; let e = nav.edges[best.edge]; let where = Math.min(Math.max(best.s, 4), Math.max(4, e.len - 5));
  // The way turns off at the end of this road, and the car is close to that corner: then just behind it, in the new street. Whoever has lost a wreck or a
  // reset there is not sent at the same wall again. Only when the goal itself is in the corner it is well before it.
  const r = nav.find(best, goal, TASTE, Infinity), n = r && r.edges.length > 1 ? nav.edges[r.edges[1]] : null; if (n && Math.abs(wrapPi(n.h0 - e.h1)) > 0.6) {
    const m = nav.nodes[n.a].trim + 9, last = r!.edges.length === 2 ? r!.s1 - 12 : n.len - 5; if (!least && !n.cut && e.len - where < nav.nodes[e.b].trim + 48 && m < last) { const h = nav.headingAt(n, m); nav.pointAt(n, m, P); settle(g, v, P, h, n.half, out); return true; }
    let end = e.len - nav.nodes[e.b].trim - BEFORE; for (let k = 0; k < 3 && end < 4; k++) { const a: number = e.a, h0 = e.h0, id = e.back, p = nav.edges.find((q) => q.b === a && !q.cut && q.id !== id && nav.open(q.id) && Math.abs(wrapPi(q.h1 - h0)) < 0.4); if (!p) break; e = p; end += p.len; where = Math.min(end, p.len - 5); } // a short piece between two junctions: further back on the road that leads into it
    where = Math.max(4, Math.min(where, end)); }
  const h = nav.headingAt(e, where); nav.pointAt(e, where, P); settle(g, v, P, h, e.half, out); return true;
}
/** Metres a car stays on the street from here if nobody steers, `most` at the most. */
export function straight(w: Game['world'], s: { pos: V3; heading: number }, most = 260): number { const dx = -Math.sin(s.heading), dz = -Math.cos(s.heading); for (let q = 0; q < most; q += 5) { P.x = s.pos.x + dx * q; P.z = s.pos.z + dz * q; P.y = w.groundY(P.x, P.z); const n = w.nearestLane(P, 30); if (!n || n.dist > ((n.lane as { width?: number }).width ?? 4) / 2 + 0.6) return q; } return most; }
/** The place on the road next to `at`, or, when the street bends there, one a few car lengths up or down the street from where it runs straight for longer: nobody should begin a run with a corner in the first second. Still the same corner of the city: 40 m at most. */
export function straightBy(w: Game['world'], at: { pos: V3; heading: number }, reach = 40): { pos: V3; heading: number } {
  let best = w.resetPoint(at.pos, at.heading), far = straight(w, best); const dx = -Math.sin(best.heading), dz = -Math.cos(best.heading), o = best.pos; for (let q = 10; q <= reach && far < 200; q += 10) for (const e of [-q, q]) { const x = o.x + dx * e, z = o.z + dz * e, s = w.resetPoint({ x, y: w.groundY(x, z), z }, best.heading), l = straight(w, s); if (l > far + 20 && Math.hypot(s.pos.x - o.x, s.pos.z - o.z) <= reach + 2) { far = l; best = s; } }
  return best;
}
const Q: V3 = { x: 0, y: 0, z: 0 };
/**
 * The road a car can drive to from where it stands: the nearest one, unless that one lies above or below it behind a wall (the promenade seen from the
 * beach, a street under a bridge). Then the nearest one with nothing in between and no cliff, or at least the one closest in height.
 */
export function footing(g: Game, nav: Nav, v: Vehicle, h: number, reach = 160): OnRoad | null {
  const s = nav.snap(v.pos, h, reach); if (!s) return null; const e = nav.edges[s.edge]; if (Math.abs(nav.pointAt(e, s.s, Q).y - v.pos.y) < 1.8 || v.airTime > 0.1) return s; let best: OnRoad | null = null, bc = Infinity, low: OnRoad | null = null, lc = Infinity;
  for (const q of nav.around(v.pos, reach, true)) {
    const f = nav.edges[q.edge], p = nav.pointAt(f, q.s, Q), dy = p.y - v.pos.y, d = Math.hypot(p.x - v.pos.x, p.z - v.pos.z), turn = Math.abs(wrapPi(nav.headingAt(f, q.s) - h)) > 1.7 ? 12 : 0; if (Math.abs(dy) * 25 + d < lc) { lc = Math.abs(dy) * 25 + d; low = q; } const c = d + Math.abs(dy) * 5 + turn; if (c >= bc || Math.abs(dy) > 1.5 + d * 0.28) continue;
    // along the ground from the lower of the two: a ramp is no wall, but a quay is, even when one can see over it
    if (d > 3) { const up = dy > 0, a = up ? v.pos : p; E.x = a.x; E.y = a.y + 0.7; E.z = a.z; D.x = ((p.x - v.pos.x) / d) * (up ? 1 : -1); D.y = 0; D.z = ((p.z - v.pos.z) / d) * (up ? 1 : -1); const hit = g.physics.ray(E, D, d - 1.5, Layer.WORLD, v.body); if (hit && hit.normal.y < 0.7) continue; } bc = c; best = q;
  }
  return best ?? low ?? s;
}
/** A place so many metres back along the road that leads to p in direction h, over straight crossings, as far as the street goes. False when p is on no street. */
export function backUp(nav: Nav, p: V3, h: number, metres: number, out: { pos: V3; h: number; half: number }): boolean {
  const s = nav.snap(p, h, 14, true); if (!s) return false; let e = nav.edges[s.edge], at = s.s - metres; if (e.cut) return false;
  for (let k = 0; k < 5 && at < 3; k++) { const a: number = e.a, h0 = e.h0, id = e.back, q = nav.edges.find((x) => x.b === a && !x.cut && x.id !== id && nav.open(x.id) && Math.abs(wrapPi(x.h1 - h0)) < 0.45); if (!q) break; e = q; at += q.len; }
  at = Math.min(e.len - 2, Math.max(3, at)); nav.pointAt(e, at, out.pos); out.h = nav.headingAt(e, at); out.half = e.half; return true;
}
/** A road that ends in a T a few metres on is no place to start again: round the corner then, into the longer arm. Null = straight on is fine. */
export function past(nav: Nav, edge: number, s: number): { edge: number; s: number } | null {
  const e = nav.edges[edge]; if (e.len - s > nav.nodes[e.b].trim + 50) return null; const L = nav.edges.filter((q) => q.a === e.b && q.id !== e.back && !q.cut && nav.open(q.id)); if (!L.length || L.some((q) => Math.abs(wrapPi(q.h0 - e.h1)) < 0.5)) return null;
  const n = L.reduce((a, b) => (b.len > a.len ? b : a)), m = nav.nodes[n.a].trim + 9; return m < n.len - 6 ? { edge: n.id, s: m } : null;
}
/** Metres before a corner at which a car is put back. */
export const BEFORE = 30;
/** Puts `out` on the emptiest part of the road at that place, facing along it. */
export function settle(g: Game, v: Vehicle, P: V3, h: number, wide: number, out: Spot): void {
  let side = 0, room = -1; const half = Math.min(6, Math.max(0, wide - 2.4)); for (const k of [Math.min(3, half), 0, -half * 0.6, half]) { const x = P.x + Math.cos(h) * k, z = P.z - Math.sin(h) * k; let d = 40; for (const q of g.vehicles.list) if (q !== v) d = Math.min(d, Math.hypot(q.pos.x - x, q.pos.z - z)); if (d > room + 1) { room = d; side = k; } if (d > 9) break; }
  out.pos.x = P.x + Math.cos(h) * side; out.pos.z = P.z - Math.sin(h) * side; const y = g.world.groundY(out.pos.x, out.pos.z); out.pos.y = (Number.isFinite(y) && Math.abs(y - P.y) < 3 ? y : P.y) + 0.05; out.heading = h;
}
/** Points about every 14 m along the best way from the car to the goal, for the maps. Undefined when there is none. */
export function lineTo(nav: Nav, v: Vehicle, goal: Goal): V3[] | undefined {
  const h = facing(v, 5), s = nav.snap(v.pos, h, 160), r = s && nav.find(s, goal, TASTE, v.speed); if (!r) return undefined;
  const pts = nav.trace(r, []), out: V3[] = [{ x: v.pos.x, y: v.pos.y, z: v.pos.z }]; for (const p of pts) { const l = out[out.length - 1]; if (Math.hypot(p.x - l.x, p.z - l.z) >= 14) out.push({ x: p.x, y: p.y ?? 0, z: p.z }); } out.push({ x: goal.x, y: goal.y, z: goal.z }); return out;
}
/** The arrow's target: `metres` ahead on a line of points, seen from p. The end of the line when that is nearer. False without a line. */
export function alongLine(L: readonly V3[], p: V3, metres: number, out: V3): boolean {
  if (L.length < 2) return false; let b = 1e18, bi = 0, bt = 0; for (let i = 0; i + 1 < L.length; i++) { const a = L[i], c = L[i + 1], dx = c.x - a.x, dz = c.z - a.z, t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz || 1))), d = (p.x - a.x - dx * t) ** 2 + (p.z - a.z - dz * t) ** 2; if (d < b) { b = d; bi = i; bt = t; } }
  let left = metres; for (let i = bi; i + 1 < L.length; i++) { const a = L[i], c = L[i + 1], l = Math.hypot(c.x - a.x, c.z - a.z), t0 = i === bi ? bt : 0, rest = l * (1 - t0); if (rest >= left) { const t = t0 + left / (l || 1); out.x = a.x + (c.x - a.x) * t; out.y = a.y + (c.y - a.y) * t; out.z = a.z + (c.z - a.z) * t; return true; } left -= rest; } const e = L[L.length - 1]; out.x = e.x; out.y = e.y; out.z = e.z; return true;
}
const D: V3 = { x: 0, y: 0, z: 0 }, E: V3 = { x: 0, y: 0, z: 0 };
/** The road leads there about as directly as the eye does. Seen across a beach, a plaza or the water is not the same as being able to drive there. */
export const straightOn = (air: number, road: number): boolean => road < air * 1.12 + 8;
/** Nothing solid between the car and that place: then the arrow may simply point at it. */
export function inSight(g: Game, v: Vehicle, c: V3, reach = 220): boolean {
  E.x = v.pos.x; E.y = v.pos.y + 1.6; E.z = v.pos.z; D.x = c.x - E.x; D.y = c.y + 2.2 - E.y; D.z = c.z - E.z; const l = Math.hypot(D.x, D.y, D.z); if (l > reach) return false; if (l < 8) return true; D.x /= l; D.y /= l; D.z /= l; return !g.physics.ray(E, D, l - 4, Layer.WORLD, v.body);
}
