/**
 * STREETS: two things that races and free roam both need from the road network. Where a car goes back on the road (on the way to where it is
 * going, facing it), and the line on the map from here to there.
 */
import type { Game } from '../core/contracts';
import type { V3, Vehicle } from '../core/types';
import { headingOf } from '../core/math';
import type { Goal, Nav, Spot as OnRoad, Taste } from '../rivals/nav';
import type { Spot } from './modes';

const TASTE: Taste = { cut: () => 1.4 }, P: V3 = { x: 0, y: 0, z: 0 };
/**
 * Puts `out` on a road near the car from where the goal is reached soonest without turning round first. A road that begins by leading away from
 * the goal has to be a good deal quicker to win: after a reset nobody wants to look at the wrong end of the street. False when there is no road.
 */
export function ontoWay(g: Game, nav: Nav, v: Vehicle, goal: Goal, out: Spot): boolean {
  let near = nav.around(v.pos, 45); if (!near.length) near = nav.around(v.pos, 110); if (!near.length) { const s = nav.snap(v.pos, undefined, 300, true); if (!s) return false; near = [s]; const b = nav.edges[s.edge]; if (b.back >= 0) near.push({ edge: b.back, s: b.len - s.s, side: 0, dist: s.dist }); }
  const gx = goal.x - v.pos.x, gz = goal.z - v.pos.z, gl = Math.hypot(gx, gz) || 1; let best: OnRoad | null = null, bc = Infinity;
  for (const s of near) {
    const r = nav.find(s, goal, TASTE, Infinity); if (!r) continue; const h = nav.headingAt(nav.edges[s.edge], s.s), face = (-Math.sin(h) * gx - Math.cos(h) * gz) / gl, c = r.time + s.dist * 0.12 + (face < 0.15 ? 2.5 + 5 * Math.max(0, -face) : 0); if (c < bc) { bc = c; best = s; }
  }
  if (!best) return false; const e = nav.edges[best.edge], at = Math.min(Math.max(best.s, 4), Math.max(4, e.len - 5)), h = nav.headingAt(e, at); nav.pointAt(e, at, P);
  // the emptiest part of the road
  let side = 0, room = -1; const half = Math.min(6, Math.max(0, e.half - 2.4)); for (const k of [Math.min(3, half), 0, -half * 0.6, half]) { const x = P.x + Math.cos(h) * k, z = P.z - Math.sin(h) * k; let d = 40; for (const q of g.vehicles.list) if (q !== v) d = Math.min(d, Math.hypot(q.pos.x - x, q.pos.z - z)); if (d > room + 1) { room = d; side = k; } if (d > 9) break; }
  out.pos.x = P.x + Math.cos(h) * side; out.pos.z = P.z - Math.sin(h) * side; const y = g.world.groundY(out.pos.x, out.pos.z); out.pos.y = (Number.isFinite(y) && Math.abs(y - P.y) < 3 ? y : P.y) + 0.05; out.heading = h; return true;
}
/** Points about every 14 m along the best way from the car to the goal, for the maps. Undefined when there is none. */
export function lineTo(nav: Nav, v: Vehicle, goal: Goal): V3[] | undefined {
  const h = v.speed > 5 ? headingOf(v.vel.x, v.vel.z) : headingOf(v.fwd.x, v.fwd.z), s = nav.snap(v.pos, h, 160), r = s && nav.find(s, goal, TASTE, v.speed); if (!r) return undefined;
  const pts = nav.trace(r, []), out: V3[] = [{ x: v.pos.x, y: v.pos.y, z: v.pos.z }]; for (const p of pts) { const l = out[out.length - 1]; if (Math.hypot(p.x - l.x, p.z - l.z) >= 14) out.push({ x: p.x, y: p.y ?? 0, z: p.z }); } out.push({ x: goal.x, y: goal.y, z: goal.z }); return out;
}
