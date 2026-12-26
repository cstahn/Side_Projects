/**
 * THE WRITE-OFF: the closed ring motorway, 3.3 km, flat out. Line and heights: ring-road.ts. Parts: ring-kit.ts. Places, races and
 * the crash site: ring-data.ts.
 *
 *   rW  -- Dockview Stretch -- rNW -- North Viaduct -- rN -- Skyline Viaduct -- rNE -- Eastbank Descent -- rE
 *   rE  -- Hillcut Tunnel   -- rSE -- Southbank Flyover -- rS -- Rush Hour Mile (8 lanes) -- rSW -- Tollgate Straight -- rW
 *
 * Land carries the road except on viaducts (deck). Ring nodes stand on pads of land at node height, so every district can join
 * them from the ground. This file draws the ring nodes' junctions; everybody else starts at the stop lines.
 */
import type { V3 } from '../../core/types';
import { Rng } from '../../core/rng';
import { headingOf } from '../../core/math';
import { mat, withMat, type Mat, type P2, type WorldBuilder } from '../builder';
import { offsetLine, type LaneGraph, type RoadPt, type RoadSegment } from '../lanes';
import { along, corners, decal, deck, EDGE_LED, lengthOf, ribbon, sheet, stripe, verge, wear } from '../roads';
import type { Terrain } from '../terrain';
import { line, put } from './furniture';
import type { DistrictModule } from './index';
import { Kit } from './kit';
import { Look, Marks, Neon, Pics, Screen, Tube } from './looks';
import { RING } from './plan';
import { centreBarrier, GALV, gantry, guardRail, mast, motorwayPaint, piece, place, rest, spot, STONES, weakSpot, within, type Range } from './ring-kit';
import { CARVED } from './carved';
import { circle, covered, hillBefore, lidRows, NODE_BLEND, NODE_R, onWayOut, spur, SPUR_BOX, TUNNEL } from './hillcut';
import { LEGS, legLines, ringGraph, type Leg } from './ring-road';
import { RAMP, ringData } from './ring-data';
import { joinData } from './data';
import { edgeBuild } from './edge';
import { wilds } from './wilds';
import { penthouse, underReview } from './secrets';
import { DEN } from './secrets-data';
import { wildsData } from './wilds-data';
import { wildsLand, wildsSkyways } from './wilds-road';

const NODES = new Set(RING.map((n) => n.id)), ROADS = new Set(LEGS.map((l) => l.id));
/** Metres from the leg's first node. The tunnel, breaks in the barriers, gaps in the middle, roadworks. */
interface Plan { tunnel?: Range; weak: { s: number; w: number; side: 1 | -1; ramp?: boolean }[]; open: Range[]; works: { s: number; side: 1 | -1 }[]; signs: { s: number; ahead: string[]; back: string[] }[]; neon: 'cyan' | 'magenta' | 'sodium' | 'violet' | 'green' }
export const PLAN: Record<string, Plan> = {
  'ring-dockview': { weak: [{ s: 262, w: 18, side: 1 }], open: [[150, 178]], works: [{ s: 96, side: -1 }], signs: [{ s: 282, ahead: ['REDROCK'], back: ['RUSTWATER'] }], neon: 'green' },
  'ring-north': { weak: [{ s: 292, w: 20, side: 1, ramp: true }], open: [[120, 145], [230, 258]], works: [{ s: 300, side: -1 }], signs: [{ s: 90, ahead: ['GLASSHOUSE'], back: ['RUSTWATER'] }, { s: 210, ahead: ['GLASSHOUSE', 'REDROCK'], back: ['KEEP UP'] }], neon: 'cyan' },
  'ring-skyline': { weak: [{ s: 112, w: 20, side: 1, ramp: true }], open: [[318, 346]], works: [{ s: 236, side: 1 }], signs: [{ s: 372, ahead: ['HILL ROAD', 'GLASSHOUSE'], back: ['REDROCK'] }], neon: 'magenta' },
  'ring-eastbank': { weak: [{ s: 196, w: 20, side: 1, ramp: true }], open: [[96, 124]], works: [{ s: 250, side: -1 }], signs: [{ s: 40, ahead: ['DOWN WE GO'], back: ['REDROCK'] }, { s: 318, ahead: ['HILL ROAD', 'CANDY'], back: ['GLASSHOUSE'] }], neon: 'cyan' },
  'ring-hillcut': { tunnel: [...TUNNEL], weak: [], open: [[232, 256]], works: [{ s: 285, side: 1 }], signs: [{ s: 300, ahead: ['CANDY'], back: ['LIGHTS ON'] }], neon: 'sodium' },
  'ring-south': { weak: [{ s: 244, w: 20, side: 1, ramp: true }, { s: 170, w: 16, side: -1 }], open: [[110, 138], [300, 328]], works: [{ s: 330, side: -1 }], signs: [{ s: 98, ahead: ['CANDY', 'GLASSHOUSE'], back: ['HILL ROAD'] }, { s: 366, ahead: ['GLASSHOUSE'], back: ['MIND THE GAP'] }], neon: 'magenta' },
  'ring-rush': { weak: [{ s: 330, w: 16, side: -1 }], open: [[196, 262]], works: [{ s: 120, side: -1 }], signs: [{ s: 66, ahead: ['RUSTWATER', 'NO STOPPING'], back: ['CANDY', 'GLASSHOUSE'] }, { s: 318, ahead: ['RUSTWATER'], back: ['CANDY'] }], neon: 'violet' },
  'ring-toll': { weak: [{ s: 80, w: 16, side: -1 }, { s: 300, w: 16, side: 1 }], open: [[60, 84], [246, 270]], works: [], signs: [{ s: 70, ahead: ['HAVE CHANGE'], back: ['GLASSHOUSE', 'CANDY'] }, { s: 318, ahead: ['RUSTWATER', 'GLASSHOUSE'], back: ['HAVE CHANGE'] }], neon: 'green' },
};
const TOLL_S = 168;

// ------------------------------------------------------------------ land
function land(t: Terrain): void {
  // a spur of the hill for the tunnel to go through
  t.shape(spur, SPUR_BOX);
  for (const n of RING) t.pad(circle(n.x, n.z, NODE_R(n.id)), n.y, { blend: NODE_BLEND(n.y) });
  t.road('ring-hillcut', { blend: 15 }); t.road('lumen', { raised: false }); // downtown's road up to rE comes on an embankment
  { const g = t.graph.segments.find((s) => s.road === 'ring-hillcut'), leg = LEGS.find((l) => l.id === 'ring-hillcut'), r = PLAN['ring-hillcut'].tunnel; if (g && leg && r) { const t0 = trimOf(g, leg), l = piece(g.pts, r[0] - t0 + 3, r[1] - t0 - 3, 8), w = g.halfWidth + 1.4; t.surf([...offsetLine(l, -w), ...offsetLine(l, w).reverse()].map((p) => [p.x, p.z] as P2), 'grass', { col: 0x625f58, col2: 0x4a4742 }); } } // same ground as before, but nothing grows in a tunnel or in a room
  t.surf([[DEN.x - DEN.w / 2 - 1, DEN.z - DEN.l / 2 - 1], [DEN.x + DEN.w / 2 + 1, DEN.z - DEN.l / 2 - 1], [DEN.x + DEN.w / 2 + 1, DEN.z + DEN.l / 2 + 1], [DEN.x - DEN.w / 2 - 1, DEN.z + DEN.l / 2 + 1]], 'grass', { col: 0x625f58, col2: 0x4a4742 });
  for (const p of tracks()) t.path(p.pts, p.hw, { surf: 'dirt', blend: 9 });
  wildsLand(t);
}
/** Dirt service roads beside and under the viaducts, for the brave: [leg, from s, to s, offset]. Inside of the ring = shorter. */
const TRACKS: { id: string; name: string; leg: string; a: number; z: number; off: number }[] = [
  { id: 'track-north', name: 'Underpass Lane', leg: 'ring-north', a: 46, z: 416, off: 34 },
  { id: 'track-toll', name: 'Exact Change Lane', leg: 'ring-toll', a: 92, z: 262, off: -34 },
  { id: 'track-south', name: 'Drainpipe Dash', leg: 'ring-south', a: 40, z: 372, off: 34 },
];
interface Track { id: string; name: string; pts: V3[]; hw: number }
let trackCache: Track[] | null = null;
function tracks(): Track[] {
  if (trackCache) return trackCache; const L = legLines(9), sm = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  return (trackCache = TRACKS.map((t) => {
    const l = L[LEGS.findIndex((q) => q.id === t.leg)], hw = 13, pts: V3[] = []; let low = Infinity; for (const p of l) low = Math.min(low, p.y);
    for (let s = t.a; s <= t.z; s += 8) { const k = Math.min(sm(t.a, t.a + 70, s), sm(t.z, t.z - 70, s)), side = Math.sign(t.off), q = spot(l, s, side * (hw - 3) + (t.off - side * (hw - 3)) * k), ground = Math.max(0.6, Math.min(q.y, q.z < -380 ? 6 : 0.8)), dy = sm(0.25, 0.95, k); pts.push({ x: q.x, y: q.y + (ground - q.y) * dy, z: q.z }); }
    return { id: t.id, name: t.name, pts, hw: 5.5 };
  }));
}
const skyways = () => { const own = serviceWays(), w = wildsSkyways(); return { nodes: [...own.nodes, ...w.nodes], roads: [...own.roads, ...w.roads] }; };
const serviceWays = () => ({ nodes: tracks().flatMap((t) => [{ id: t.id + '-a', ...t.pts[0] }, { id: t.id + '-z', ...t.pts[t.pts.length - 1] }]), roads: tracks().map((t) => ({ id: t.id, name: t.name, district: 'glasshouse' as const, path: [t.id + '-a', ...t.pts.slice(1, -1), t.id + '-z'], lanes: 1, lanesBack: 1, laneWidth: 5, shoulder: 0.5, speed: 24 })) });

// ------------------------------------------------------------------ building
function build(b: WorldBuilder, g: LaneGraph, r: Rng): { steam: V3[] } {
  const kit = new Kit(b, r);
  for (const s of g.segments) { const leg = LEGS.find((l) => l.id === s.road); if (leg) buildLeg(b, kit, g, s, leg, r); }
  junctions(b, g, kit); service(b, kit, g, r); underReview(b, kit); penthouse(b, kit); wilds(b, kit, g, r); edgeBuild(b, kit, r);
  for (const [n, x, y, z] of CARVED) if (n.startsWith('rg_cut_skyline')) b.model(n, x, y, z); // the cutting beside the Skyline Viaduct in real rock: tools/blender/map_carved.py
  const s0 = g.segments.find((s) => s.road === 'ring-rush'); if (s0) { const q = spot(s0.pts, 40, 8); b.spawn('ring', q.x, q.z, q.h, q.y); }
  const t0 = g.segments.find((s) => s.road === 'ring-hillcut'); if (t0) { const q = spot(t0.pts, 14, 5); b.spawn('tunnel', q.x, q.z, q.h, q.y); }
  return { steam: kit.steam };
}
function buildLeg(b: WorldBuilder, kit: Kit, g: LaneGraph, s: RoadSegment, leg: Leg, r: Rng): void {
  const pts = s.pts as RoadPt[], L = lengthOf(pts), hw = s.halfWidth, t0 = trimOf(s, leg), P = shifted(PLAN[leg.id], t0), T = b.terrain, raised: Range[] = (T?.raisedRanges(s) ?? []).filter(([a, z]) => z - a > 6).map(([a, z]) => [Math.max(0, a - 3), Math.min(L, z + 3)]), track = TRACKS.filter((t) => t.leg === leg.id).map((t) => ({ ...t, a: t.a - t0, z: t.z - t0 }));
  const breaks = (side: 1 | -1): Range[] => [...P.weak.filter((w) => w.side === side).map((w): Range => (w.ramp ? (w.side > 0 ? [w.s + SLIP[0] + 5, w.s + SLIP[1] - 7] : [w.s - SLIP[1] + 7, w.s - SLIP[0] - 5]) : [w.s - w.w / 2, w.s + w.w / 2])), ...track.filter((t) => Math.sign(t.off) === side).flatMap((t): Range[] => [[t.a - 26, t.a + 34], [t.z - 34, t.z + 26]])];
  // surface: ribbon on land, deck in the air
  const X = { lanesFwd: leg.lanes, lanesBack: leg.lanes, laneWidth: leg.laneWidth, median: leg.median }, id = LEGS.indexOf(leg) * 100;
  rest(L, raised).forEach(([a, z], i) => { const l = piece(pts, a, z, 8); ribbon(b, l, hw, Look.asphalt, 0, true, X); wear(b, l, hw, X, id + i, { cracks: 0.7, patches: 0.6 }); if (!P.tunnel) for (const side of [1, -1] as const) verge(b, l, hw, side, id + i, STONES, { out: 1.1 }); else for (const side of [1, -1] as const) verge(b, l, hw, side, id + i, STONES, { out: 1.1, skip: [[P.tunnel[0] - a - 3, P.tunnel[1] - a + 3]] }); });
  for (const [a, z] of raised) {
    const line = piece(pts, a, z, 8), cut = (side: 1 | -1) => breaks(side).map(([p, q]): Range => [p - a, q - a]);
    deck(b, { pts: line, halfWidth: hw, ground: b.groundY, thick: 1.5, columns: 36, neon: EDGE_LED, cross: X, gapsL: cut(-1), gapsR: cut(1), paint: false, keep: (x, zz) => tracks().some((t) => t.pts.some((p) => Math.hypot(p.x - x, p.z - zz) < 11)) || busy(g, s.road, x, zz) });
    // no lamps under the bridge: the light map has one layer, they would light the road on top
  }
  motorwayPaint(b, pts, leg);
  if (P.tunnel) tunnel(b, kit, pts, P.tunnel, hw);
  // edges
  const taken = [...raised, ...(P.tunnel ? [[P.tunnel[0] - 2, P.tunnel[1] + 2] as Range] : [])];
  guardRail(b, pts, hw + 0.25, [...taken, ...breaks(1), ...overlaps(g, s, pts, hw + 0.25)]); guardRail(b, pts, -hw - 0.25, [...taken, ...breaks(-1), ...overlaps(g, s, pts, -hw - 0.25)]);
  const exits = [s.fromJunction, s.toJunction].map((k) => (k >= 0 && g.junctions[k].arms.length > 2 ? 48 : 5)), ends: Range[] = [[0, exits[0]], [L - exits[1], L]]; // no wall in the middle where you may turn off to the other side
  centreBarrier(b, pts, [ends[0], ...P.open, ends[1]]);
  for (const w of P.weak) w.ramp ? brokenSlip(b, pts, w.s, w.side, hw, Tube[P.neon]) : weakSpot(b, pts, w.s, w.w, w.side, hw);
  // light
  for (let q = 22, i = 0; q < L - 8; q += 43, i++) if (!within(q, [...P.open, ...ends]) && !(P.tunnel && q > P.tunnel[0] - 8 && q < P.tunnel[1] + 8) && !(leg.id === 'ring-toll' && Math.abs(q - TOLL_S + t0) < 22)) mast(b, pts, q, leg.lanes > 2 ? { reach: 8, h: 13, power: 1.4 } : {});
  for (const [a, z] of P.open) { place(b, 'barrier', pts, a + 1.6, 0, 0); place(b, 'barrier', pts, z - 1.6, 0, Math.PI); for (let q = a + 4; q < z - 3; q += 3.4) place(b, 'cone', pts, q, 0); }
  for (const w of P.works) roadworks(b, pts, w.s, w.side, hw, leg, r);
  for (const q of P.signs) gantry(b, kit, pts, q.s, hw, q.ahead, q.back, Tube[P.neon]);
  if (leg.id === 'ring-toll') tollgate(b, kit, pts, TOLL_S - t0, hw, r);
  if (leg.id === RAMP.leg) shoulderRamp(b, pts, RAMP.s - t0);
  roadside(b, kit, g, s, pts, L, hw, r, [...raised, ...(P.tunnel ? [P.tunnel] : [])], breaks, P.tunnel);
}
/** Where the edge of this road runs through another one: two arms that leave a junction side by side. No rail there. */
function overlaps(g: LaneGraph, own: RoadSegment, pts: readonly RoadPt[], off: number): Range[] {
  const L = lengthOf(pts), out: Range[] = []; for (let q = 0; q <= L; q += 3) {
    if (q > 170 && q < L - 170) continue; const e = spot(pts, q, off); let hit = false; for (const o of g.segments) { if (o === own || ![own.fromJunction, own.toJunction].some((k) => k >= 0 && (k === o.fromJunction || k === o.toJunction))) continue; for (let i = 0; i + 1 < o.pts.length && !hit; i++) { const a = o.pts[i], c = o.pts[i + 1], x = c.x - a.x, z = c.z - a.z, l2 = x * x + z * z || 1, t = Math.min(1, Math.max(0, ((e.x - a.x) * x + (e.z - a.z) * z) / l2)); hit = Math.hypot(a.x + x * t - e.x, a.z + z * t - e.z) < o.halfWidth + 0.6 && Math.abs(a.y + (c.y - a.y) * t - e.y) < 3; } if (hit) break; }
    if (!hit) continue; const last = out[out.length - 1]; if (last && last[1] >= q - 4) last[1] = q + 3; else out.push([Math.max(0, q - 3), q + 3]);
  }
  return out;
}
/** How much of the leg the first junction takes. */
const trimOf = (s: RoadSegment, leg: Leg): number => { const n = RING.find((q) => q.id === leg.from)!; return Math.hypot(s.pts[0].x - n.x, s.pts[0].z - n.z); };
const shifted = (p: Plan, t: number): Plan => ({ ...p, tunnel: p.tunnel && [p.tunnel[0] - t, p.tunnel[1] - t], weak: p.weak.map((w) => ({ ...w, s: w.s - t })), open: p.open.map(([a, z]) => [a - t, z - t]), works: p.works.map((w) => ({ ...w, s: w.s - t })), signs: p.signs.map((q) => ({ ...q, s: q.s - t })) });
/** The recovery ramp on the hard shoulder of Rush Hour. */
function shoulderRamp(b: WorldBuilder, pts: readonly RoadPt[], s: number): void {
  const q = spot(pts, s, RAMP.off), y = q.y, W = 1.5, l = 9, h = 1.45; b.at(q.x, y, q.z, q.h + 0.05, () => {
    const p: V3[] = [{ x: -W, y: 0.01, z: l / 2 }, { x: W, y: 0.01, z: l / 2 }, { x: W, y: h, z: -l / 2 }, { x: -W, y: h, z: -l / 2 }, { x: -W, y: -0.4, z: -l / 2 }, { x: W, y: -0.4, z: -l / 2 }, { x: -W, y: -0.4, z: l / 2 }, { x: W, y: -0.4, z: l / 2 }]; b.quad(p[0], p[1], p[2], p[3], withMat(Look.metal, { layer: 27, col: 0x868a8c, col2: 0x6a4a36 }), 0, 0.02, 0.75, 0.48); b.quad(p[1], p[7], p[5], p[2], Look.hazard, 0, 0.52, 2, 0.75); b.quad(p[6], p[0], p[3], p[4], Look.hazard, 0, 0.52, 2, 0.75); b.quad(p[5], p[4], p[3], p[2], Look.hazard, 0, 0.52, 0.75, 0.98); b.hull(p, 'metal');
    b.beam(-W, h + 0.04, -l / 2, W, h + 0.04, -l / 2, 0.12, Tube.amber); for (const k of [-1, 1]) b.beam(k * W, 0.05, l / 2, k * W, h + 0.04, -l / 2, 0.09, Tube.amber);
  });
}
/** Is another road under this spot? */
const N = { x: 0, y: 0, z: 0 };
function busy(g: LaneGraph, own: string, x: number, z: number): boolean { N.x = x; N.z = z; N.y = 0; const n = g.nearestLane(N, 11, undefined, true); return !!n && n.lane.road !== own; }

/** A slip road that was never finished: it leaves the ring to the right of the traffic, rises a little and ends in the air. Metres before and after its middle: */
const SLIP: Range = [-62, 48];
export function slipLine(pts: readonly RoadPt[], s: number, side: 1 | -1, hw: number): V3[] {
  const o: V3[] = [], [a, z] = SLIP; for (let d = a; d <= z + 0.01; d += (z - a) / 22) { const t = (d - a) / (z - a), off = hw - 5.2 + 17 * t * t, q = spot(pts, s + d * side, side * off), edge = spot(pts, s + d * side, side * Math.min(off, hw)), up = Math.max(0, d - (z - 15)) / 15; o.push({ x: q.x, y: edge.y + 0.02 + up * up * 1.55, z: q.z }); } return o;
}
function brokenSlip(b: WorldBuilder, pts: readonly RoadPt[], s: number, side: 1 | -1, hw: number, neon: typeof Tube.cyan): void {
  const l = slipLine(pts, s, side, hw), L = lengthOf(l), near: Range = [0, L * 0.81], far: Range = [0, L * 0.1], e = l[l.length - 1], h = b.groundY(e.x, e.z);
  deck(b, { pts: l, halfWidth: 5, thick: 1.1, ground: b.groundY, columns: 0, neon: EDGE_LED, gapsL: [near], gapsR: [far], endCap: true, lanes: 1, paint: false }); for (const o of [-4, 4]) stripe(b, l, o, L * 0.2, L - 1, 0.16, Look.paintWhite, 5);
  for (const t of [0.6, 0.86]) { const q = spot(l, L * t), g = b.groundY(q.x, q.z); if (q.y - g > 4.5 && !nearTrack(q.x, q.z, 5)) b.box(q.x, g - 1, q.z, 1.8, q.y - g - 0.2, 1.8, Look.deckSide, { bevel: 0.2, solid: 'wall', skipTop: true }); }
  for (let q = L * 0.34; q < L - 16; q += 6.5) decalArrow(b, spot(l, q)); const end = spot(l, L - 0.3); // torn steel at the end
  for (let i = -4; i <= 4; i++) b.beam(end.x + end.rx * i, end.y - 0.5, end.z + end.rz * i, end.x + end.rx * (i + 0.2) - Math.sin(end.h) * (0.8 + (Math.abs(i * 7) % 3) * 0.5), end.y - 0.5 - (Math.abs(i * 5) % 4) * 0.12, end.z + end.rz * (i + 0.2) - Math.cos(end.h) * (0.8 + (Math.abs(i * 7) % 3) * 0.5), 0.09, RUST);
  for (const o of [-3.6, -1.2, 1.2, 3.6]) place(b, o > 0 ? 'fence_metal' : 'barrier', l, L * 0.62, o); for (const o of [-4.4, 4.4]) { const q = spot(l, L - 1.4, o); b.box(q.x, q.y, q.z, 0.3, 1.5, 0.3, Look.hazard); b.box(q.x, q.y + 1.5, q.z, 0.3, 0.26, 0.3, Tube.red); b.lamp({ x: q.x, y: q.y + 1.8, z: q.z, color: Neon.red, intensity: 0.6, radius: 10, halo: 1.8, mode: 'blink', phase: o > 0 ? 0.5 : 0 }); } void h; void neon;
}
const RUST = mat(0x7a4a30, { layer: 32, m: 2, col2: 0x4a2c1c, gloss: 0.15 }), /** Amber road lights laid into the tarmac. */ CHEVRON = mat(0xffbe62, { kind: 7, glow: 0.5 });
/** Bright chevron lying on the road, pointing along the line. */
function decalArrow(b: WorldBuilder, q: { x: number; y: number; z: number; h: number }): void { b.at(q.x, q.y + 0.05, q.z, q.h, () => { for (const s of [-1, 1]) { const A = { x: s * 2, y: 0, z: 1.4 }, B = { x: s * 2, y: 0, z: 0.7 }, C = { x: 0, y: 0, z: -1.1 }, D = { x: 0, y: 0, z: -0.4 }; s > 0 ? b.quad(D, A, B, C, CHEVRON) : b.quad(A, D, C, B, CHEVRON); } }); }

/** Closed shoulder: taper of cones, barrels, machines, work light. */
function roadworks(b: WorldBuilder, pts: readonly RoadPt[], s: number, side: 1 | -1, hw: number, leg: Leg, r: Rng): void {
  const e = leg.median / 2 + leg.lanes * leg.laneWidth, a = side > 0 ? 0 : Math.PI, L = lengthOf(pts), ok = (q: number) => q > 4 && q < L - 4, P = (t: string, q: number, off: number, turn = 0) => { if (ok(q)) place(b, t, pts, q, side * off, a + turn); };
  const f = side > 0 ? 1 : -1; for (let i = 0; i < 9; i++) P('cone', s - f * (26 - i * 2.6), hw - 0.5 - i * ((hw - e - 1.1) / 9)); for (let i = 0; i < 12; i++) P('cone', s + f * i * 2.6, e + 0.95);
  P('sign_arrow', s - f * 2, hw - 1.5); P('barrier', s + f * 1.5, hw - 1.4); for (const [t, q, off, h] of [['barrel', 5, 1.1, 0], ['barrel', 6, 1.9, 0], ['pipe_stack', 10, 1.4, Math.PI / 2], ['generator', 15, 1.2, Math.PI / 2], ['floodlight', 18, 0.7, 0.4], ['portable_toilet', 21, 1.1, Math.PI / 2 * side], ['pallet', 24, 1.5, 0.2], ['barrel', 27, 1.2, 0], ['barrel', 28.2, 1.7, 0]] as const) P(t, s + f * q, hw - off, h);
  P('barrier', s + f * 31, hw - 1.4, Math.PI); void r;
}

/** Things beside the road on land: adverts, bushes, machines, fences to crash through. */
function roadside(b: WorldBuilder, kit: Kit, g: LaneGraph, seg: RoadSegment, pts: readonly RoadPt[], L: number, hw: number, r: Rng, skip: readonly Range[], breaks: (side: 1 | -1) => Range[], bore?: Range): void {
  let n = 0; for (const side of [1, -1] as const) for (let q = 34 + (side > 0 ? 0 : 40); q < L - 30; q += 86) {
    if (within(q, breaks(side))) continue; const up = within(q, skip), off = side * (hw + 5.5); let c = spot(pts, q, off); if (busyWide(g, seg.road, c.x, c.z, 17) || nearTrack(c.x, c.z, 9)) continue;
    let y = up ? spot(pts, q, side * hw).y : b.groundY(c.x, c.z), facing = side > 0 ? c.h + Math.PI + 0.42 : c.h + 0.42; if (bore && within(q, [bore])) continue;
    if (n++ % 2) { kit.r.next(); continue; } // every second place stays empty: a wall of adverts is a stage set. adverts.ts sees to it that none comes back within 400 m
    // no board stands with one half in a hillside: it moves along the road until the ground under all of it is lower than its lower edge
    for (let k = 1; k <= 24 && inRock(b, c.x, c.z, facing, y + 3.2); k++) { const s1 = q + (k % 2 ? 1 : -1) * ((k + 1) >> 1) * 5, d = spot(pts, s1, off); if (s1 < 12 || s1 > L - 12 || within(s1, breaks(side)) || within(s1, skip) !== up || (bore && within(s1, [bore])) || busyWide(g, seg.road, d.x, d.z, 17) || nearTrack(d.x, d.z, 9)) continue; const h1 = side > 0 ? d.h + Math.PI + 0.42 : d.h + 0.42, y1 = up ? spot(pts, s1, side * hw).y : b.groundY(d.x, d.z); if (inRock(b, d.x, d.z, h1, y1 + 3.2)) continue; c = d; y = y1; facing = h1; break; }
    kit.billboard(c.x, y + 5.2, c.z, facing, 13, 6.5, Pics.billboards[(n * 3 + 5 + LEGS.findIndex((l) => l.id === seg.road)) % 8], { power: 0.3 }); b.chunkAt(c.x, c.z);
    const gy = b.groundY(c.x, c.z); for (const k of [-4, 4]) { const x = c.x + Math.cos(facing) * k, z = c.z - Math.sin(facing) * k; b.beam(x, Math.min(gy, b.groundY(x, z)) - 1, z, x, y + 5.2, z, 0.34, GALV); if (!up) b.solid(x, gy + 3, z, 0.25, 3, 0.25, 'wall'); }
  }
  // shoulders are never empty: something light to flick away every now and then
  for (let q = 16; q < L - 12; q += r.range(17, 31)) { const side = r.chance(0.5) ? 1 : -1; if (bore && within(q, [bore])) continue; const off = side * (hw - 0.75), t = r.pick(['cone', 'cone', 'barrel', 'tyre_stack', 'crate', 'bin'] as const); place(b, t, pts, q, off, r.range(0, 6)); if (t === 'cone') { place(b, 'cone', pts, q + 1.2, off + side * 0.1); place(b, 'cone', pts, q + 2.5, off); } }
  // scrub on the slopes
  for (let q = 10; q < L - 10; q += 9) for (const side of [1, -1]) { if (r.chance(0.45)) continue; const c = spot(pts, q, side * (hw + r.range(4, 15))); if (!b.terrain?.solidAt(c.x, c.z) || busyWide(g, seg.road, c.x, c.z, 9) || nearTrack(c.x, c.z, 8) || (bore && within(q, [bore]))) continue; const turn = r.range(0, 6), scale = r.range(0.9, 1.5); if (!cliff(b, c.x, c.z)) put(b, 'bush', c.x, c.z, turn, { scale }); }
}
/** Steeper than 34 degrees: no soil, no bush. One that stood there grew out of the rock sideways. */
const cliff = (b: WorldBuilder, x: number, z: number): boolean => { const Y = b.groundY; return Math.hypot(Y(x + 2, z) - Y(x - 2, z), Y(x, z + 2) - Y(x, z - 2)) > 4 * 0.67; };
/** Does the ground anywhere under a board of 13 m, or a step before and behind it, reach higher than `y`? */
const inRock = (b: WorldBuilder, x: number, z: number, h: number, y: number): boolean => { for (const k of [-7.5, -4, 0, 4, 7.5]) for (const e of [-3, 0, 3]) if (b.groundY(x + Math.cos(h) * k + Math.sin(h) * e, z - Math.sin(h) * k + Math.cos(h) * e) > y) return true; return false; };
const busyWide = (g: LaneGraph, own: string, x: number, z: number, d: number): boolean => { N.x = x; N.z = z; N.y = 0; const n = g.nearestLane(N, d + 14, undefined, true); return !!n && n.lane.road !== own && n.dist < d; };
const nearTrack = (x: number, z: number, d: number): boolean => tracks().some((t) => t.pts.some((p) => Math.hypot(p.x - x, p.z - z) < d + 4));

/** Dirt tracks: ruts, smashables, low lamps. */
/** Signed metres to the right of the nearest piece of a road. */
function beside(lines: readonly RoadSegment[], x: number, z: number): number { let best = 1e9, o = 0; for (const { pts: l } of lines) for (let i = 0; i + 1 < l.length; i++) { const a = l[i], dx = l[i + 1].x - a.x, dz = l[i + 1].z - a.z, n = dx * dx + dz * dz || 1, t = Math.min(1, Math.max(0, ((x - a.x) * dx + (z - a.z) * dz) / n)), d = Math.hypot(x - a.x - dx * t, z - a.z - dz * t); if (d < best) { best = d; o = ((z - a.z) * dx - (x - a.x) * dz > 0 ? 1 : -1) * d; } } return o; }
/** Dirt track as it is seen: it lies on the land and ends at the edge of the motorway it leaves, instead of hanging over its lanes. `e` = metres to the right of its middle, from .. to. */
function dirtBand(b: WorldBuilder, line: readonly RoadPt[], main: readonly RoadSegment[], e0: number, e1: number, m: Mat, up: number): void {
  const y = (x: number, z: number, top: number): number => Math.min(top, b.groundY(x, z)) + up; let L: V3[] = [], R: V3[] = []; const flush = (): void => { if (L.length > 1) sheet(b, [L, R], [m, m], [1, 1]); L = []; R = []; };
  line.forEach((p, i) => {
    const a = line[Math.max(0, i - 1)], c = line[Math.min(line.length - 1, i + 1)], l = Math.hypot(c.x - a.x, c.z - a.z) || 1, rx = -(c.z - a.z) / l, rz = (c.x - a.x) / l, at = (e: number): V3 => ({ x: p.x + rx * e, y: y(p.x + rx * e, p.z + rz * e, p.y), z: p.z + rz * e }); let u = e0, v = e1;
    if (main.length) { const w = main[0].halfWidth - 0.15, d0 = beside(main, p.x + rx * e0, p.z + rz * e0), d1 = beside(main, p.x + rx * e1, p.z + rz * e1), g = Math.sign(d0 + d1) || 1, A = d0 * g, B = d1 * g; if (Math.max(A, B) < w + 0.3) return flush(); if (A < w) u = e0 + ((e1 - e0) * (w - A)) / (B - A); else if (B < w) v = e1 - ((e1 - e0) * (w - B)) / (A - B); }
    L.push(at(u)); R.push(at(v));
  }); flush();
}
function service(b: WorldBuilder, kit: Kit, g: LaneGraph, r: Rng): void {
  for (const t of tracks()) {
    const L = lengthOf(t.pts), dirt = withMat(Look.dirt, { col: 0x8a7760, col2: 0x5c4c3c, variant: 'road' });
    const l = piece(t.pts, 6, L - 6, 6), main = g.segments.filter((s) => s.road === TRACKS.find((q) => q.id === t.id)!.leg), rut = withMat(dirt, { col: 0x6a5946, col2: 0x4a3d30 }); dirtBand(b, l, main, 0.8 - t.hw, t.hw - 0.8, dirt, 0.03); for (const o of [-1.5, 1.5]) dirtBand(b, l, main, o - 0.28, o + 0.28, rut, 0.045);
    for (let q = 42; q < L - 36; q += 30) { const c = spot(t.pts, q, (r.chance(0.5) ? 1 : -1) * (t.hw + 1.2)); if (b.groundY(c.x, c.z) < c.y + 2) put(b, r.chance(0.5) ? 'floodlight' : 'lamp', c.x, c.z, headingOf(spot(t.pts, q).x - c.x, spot(t.pts, q).z - c.z)); }
    for (let q = 52; q < L - 50; q += 37) { const c = spot(t.pts, q), k = r.int(0, 3); if (k === 0) line(b, 'crate', c.x - c.rx * 2.4, c.z - c.rz * 2.4, c.x + c.rx * 2.4, c.z + c.rz * 2.4, 1.5, c.h); else if (k === 1) line(b, 'fence_wood', c.x - c.rx * 4, c.z - c.rz * 4, c.x + c.rx * 4, c.z + c.rz * 4, 2.6, c.h); else if (k === 2) for (const o of [-2.4, 0, 2.4]) place(b, 'pallet', t.pts, q + o, o, o); else for (const o of [-1.2, 0, 1.2]) place(b, 'barrel', t.pts, q, o * 1.6); }
  }
  void kit;
}

/** Tollgate: a lit canopy over five islands with glass booths. Go through a lane, or through a booth. */
function tollgate(b: WorldBuilder, kit: Kit, pts: readonly RoadPt[], s: number, hw: number, r: Rng): void {
  const q = spot(pts, s), W = hw + 4, H = 6.6;
  b.at(q.x, q.y, q.z, q.h, () => {
    b.box(0, H, 0, W * 2, 1.5, 11, CANOPY, { bevel: 0.2 }); b.quad({ x: W - 0.05, y: H, z: 5.45 }, { x: -W + 0.05, y: H, z: 5.45 }, { x: -W + 0.05, y: H, z: -5.45 }, { x: W - 0.05, y: H, z: -5.45 }, CEILING, 0, 0, W / 2, 2.7); for (const x of [-10, -5.6, -3, 3, 5.6, 10]) for (const z of [-2.8, 2.8]) b.quad({ x: x + 0.7, y: H - 0.03, z: z + 0.3 }, { x: x - 0.7, y: H - 0.03, z: z + 0.3 }, { x: x - 0.7, y: H - 0.03, z: z - 0.3 }, { x: x + 0.7, y: H - 0.03, z: z - 0.3 }, LED);
    b.neonBand([[-W, 5.5], [W, 5.5], [W, -5.5], [-W, -5.5]], H + 0.12, EDGE_LED, 0.07, 0.03);
    for (const z of [1, -1]) { kit.letters('TOLLGATE', 0, H + 1.72, z * 4.9, z > 0 ? Math.PI : 0, 1.9, LETTER, { frame: true }); }
    for (const x of [-W + 0.9, W - 0.9]) for (const z of [-3.6, 3.6]) b.box(x, -0.4, z, 0.8, H + 0.4, 0.8, Look.concrete, { bevel: 0.1, solid: 'wall' });
    b.box(0, 0, -3, 0.7, H, 0.7, Look.concrete, { solid: 'wall' }); b.box(0, 0, 3, 0.7, H, 0.7, Look.concrete, { solid: 'wall' });
    // lane signals: green arrow, red cross, and one that cannot make up its mind
    [-7.8, -3.2, 3.2, 7.8].forEach((x, i) => { for (const z of [1, -1]) { b.box(x, H - 1.25, z * 5.7, 1.3, 1.1, 0.2, Look.black, { bottom: true }); const t = (x > 0) === z > 0 ? (i % 2 ? Tube.green : Tube.amber) : Tube.red, y = H - 0.7, zz = z * 5.83; if (t === Tube.red) { b.beam(x - 0.35, y - 0.35, zz, x + 0.35, y + 0.35, zz, 0.12, t); b.beam(x - 0.35, y + 0.35, zz, x + 0.35, y - 0.35, zz, 0.12, t); } else { b.beam(x, y + 0.4, zz, x, y - 0.4, zz, 0.12, t); b.beam(x - 0.3, y - 0.05, zz, x, y - 0.42, zz, 0.12, t); b.beam(x + 0.3, y - 0.05, zz, x, y - 0.42, zz, 0.12, t); } } });
    for (const x of [-10, -3.5, 3.5, 10]) b.lamp({ x, y: H - 0.4, z: 0, color: 0xffeacc, intensity: 1.35, radius: 15 }); b.lamp({ x: 0, y: H, z: 9, color: 0xffeacc, intensity: 0.6, radius: 18 }); b.lamp({ x: 0, y: H, z: -9, color: 0xffeacc, intensity: 0.6, radius: 18 });
  });
  for (const x of [-10.9, -5.5, 5.5, 10.9]) for (const k of [-2.1, 2.1]) place(b, 'bus_shelter', pts, s + k, x, Math.PI / 2 + (x > 0 ? Math.PI : 0));
  for (const x of [-5.5, 5.5]) { const e = Math.sign(x); for (const k of [-6.4, 6.4]) { place(b, 'barrier', pts, s + k, x, k > 0 ? 0 : Math.PI); } place(b, 'bollard', pts, s + e * 8, x); place(b, 'bollard', pts, s - e * 8, x); const c = spot(pts, s, x); decal(b, c.x, c.z, c.y, 1.3, 9, c.h, Look.marks, Marks.hatch); }
  for (const x of [-10.9, 10.9]) for (const k of [-6.6, 6.6]) { place(b, 'barrel', pts, s + k, x - 0.5); place(b, 'barrel', pts, s + k, x + 0.5); }
  for (const side of [-1, 1]) { const c = spot(pts, s + side * 16, side * (hw + 6)); put(b, 'kiosk', c.x, c.z, c.h - (side * Math.PI) / 2); put(b, 'vending_machine', c.x + 3, c.z + 3, c.h - (side * Math.PI) / 2); } void r;
}

/** The bore: tiled walls, orange lamps, portals, and the hill put back on top. */
function tunnel(b: WorldBuilder, kit: Kit, pts: readonly RoadPt[], [a, z]: Range, hw: number): void {
  const T = b.terrain, W = hw + 0.5, line = piece(pts, a, z, 7.5), n = line.length, /* enamelled steel panels, 3 x 1.5 m, soot above and tyre dirt below */ panel = mat(0xc6c4ba, { layer: 35, m: 6, col2: 0x45484a, gloss: 0.62 }), sooty = withMat(panel, { col: 0x8f8d86 }), low = withMat(Look.concreteDark, { col: 0x66635d, col2: 0x33312e }), roof = withMat(Look.concreteDark, { col: 0x4b4a47, col2: 0x2c2b29 });
  const prof: [number, number][] = [[W, 0], [W, 1], [W, 5], [W * 0.93, 6.4], [W * 0.74, 7.4], [W * 0.4, 7.95], [0, 8.1]], ring = line.map((p, i) => { const q = spot(line, (lengthOf(line) * i) / (n - 1)); return prof.flatMap(([x, y], k) => (k === 6 ? [{ x: p.x, y: p.y + y, z: p.z }] : [-1, 1].map((sg) => ({ x: p.x + q.rx * x * sg, y: p.y + y + (y < 1.1 ? (p.b ?? 0) * x * sg : 0), z: p.z + q.rz * x * sg })))); });
  const kerb = [-1, 1].map((sg) => [offsetLine(line, sg * (hw - 0.22)), offsetLine(line, sg * W)]), at = (i: number, k: number, sg: number): V3 => (k === 6 ? ring[i][12] : ring[i][k * 2 + (sg > 0 ? 1 : 0)]); let s = 0;
  for (let i = 0; i + 1 < n; i++) {
    const p = line[i], q = line[i + 1], l = Math.hypot(q.x - p.x, q.z - p.z), h = headingOf(q.x - p.x, q.z - p.z); b.chunkAt((p.x + q.x) / 2, (p.z + q.z) / 2);
    kerb.forEach(([I, O], e) => { const y = (v: V3, h: number): V3 => ({ x: v.x, y: v.y + h, z: v.z }), A = y(I[i], 0.013), B = y(I[i + 1], 0.013), C = y(O[i + 1], 0.07), D = y(O[i], 0.07); e ? b.quad(A, D, C, B, EDGE, s / 4, 0, (s + l) / 4, 0.18, 1, 0.6) : b.quad(B, C, D, A, EDGE, (s + l) / 4, 0, s / 4, 0.18, 1, 0.6); });
    for (let k = 0; k < 6; k++) for (const sg of [-1, 1]) { const A = at(i, k, sg), B = at(i + 1, k, sg), C = at(i + 1, k + 1, sg), D = at(i, k + 1, sg), m = k === 0 ? low : k === 1 ? panel : k === 2 ? sooty : roof, us = m.us, u0 = s / us, u1 = (s + l) / us, v0 = k === 1 ? 0 : k === 2 ? 0.75 : k * 0.3, v1 = v0 + (k === 1 ? 0.75 : k === 2 ? 0.25 : 0.3), ao0 = k === 0 ? 0.55 : 0.95; sg > 0 ? b.quad(B, A, D, C, m, u1, v0, u0, v1, ao0, 1) : b.quad(A, B, C, D, m, u0, v0, u1, v1, ao0, 1); }
    b.at((p.x + q.x) / 2, (p.y + q.y) / 2, (p.z + q.z) / 2, h, () => {
      for (const sg of [-1, 1]) {
        b.solid(sg * (W + 0.6), 3.5, 0, 0.6, 4.5, l / 2 + 0.15, 'wall'); b.box(sg * W * 0.5, 7.2, 0, 0.46, 0.14, 3.6, GALV, { skipTop: true, bottom: true }); { const x = sg * W * 0.5, w = 0.17, y = 7.18; b.quad({ x: x + w, y, z: 1.7 }, { x: x - w, y, z: 1.7 }, { x: x - w, y, z: -1.7 }, { x: x + w, y, z: -1.7 }, LED); } /* cable tray with two thick cables, held under the haunch */ b.beam(sg * (W * 0.93 - 0.25), 5.95, -l / 2, sg * (W * 0.93 - 0.25), 5.95, l / 2, 0.5, GALV, 0.09); b.beam(sg * (W * 0.93 - 0.2), 6.06, -l / 2, sg * (W * 0.93 - 0.2), 6.06, l / 2, 0.11, CABLE); if (i % 3 === 1) b.det(() => b.box(sg * (W - 0.09), 1.3, 0, 0.16, 1.5, 0.95, i % 2 ? SOS : GREY, { bottom: true })); if (i % 3 === 1 && i % 2) b.box(sg * (W - 0.12), 2.95, 0, 0.2, 0.42, 0.95, EXIT, { bottom: true });
        b.lamp({ x: sg * W * 0.5, y: 7.2, z: 0, color: 0xfff0d8, intensity: 0.95, radius: 13, halo: 1.1 }); { const x = sg * (W - 0.04), p0 = { x, y: 1.03, z: -l / 2 }, p1 = { x, y: 1.03, z: l / 2 }, up = (v: V3): V3 => ({ ...v, y: 1.1 }); sg > 0 ? b.quad(p0, p1, up(p1), up(p0), EDGE_LED) : b.quad(p1, p0, up(p0), up(p1), EDGE_LED); }
      }
      b.solid(0, 8.7, 0, W, 0.55, l / 2 + 0.1, 'wall'); if (i % 5 === 2) for (const sg of [-1, 1]) { b.at(sg * W * 0.2, 7.0, 1.5, 0, () => { b.cyl(0, 0, 0, 0.62, 3, GALV, { seg: 12, cap: FAN }); }, -Math.PI / 2); b.at(sg * W * 0.2, 7.0, -1.5, 0, () => { b.cyl(0, 2.96, 0, 0.6, 0.04, GALV, { seg: 12, cap: FAN }); }, Math.PI / 2); b.whole(() => { for (const z of [-1, 1]) b.box(sg * W * 0.2, 7.5, z, 0.5, 0.6, 0.12, GALV, { skipTop: true }); }); }
    }, Math.atan2(q.y - p.y, l)); s += l;
  }
  // the hill on top: only its collider and what grows on it. The picture is a piece of land like all the rest (hillcut.ts, drawn by horizon.ts)
  const rows = lidRows(pts, a, z, hw), top = (x: number, zz: number): number => Math.max(hillBefore(x, zz), 0), V: V3[] = rows.flat(), I: number[] = [], w = rows[0].length;
  for (let i = 0; i + 1 < rows.length; i++) for (let k = 0; k + 1 < w; k++) { if (covered(b.groundY, rows[i][k], rows[i][k + 1], rows[i + 1][k + 1], rows[i + 1][k])) continue; const o = i * w + k; I.push(o, o + 1, o + w + 1, o, o + w + 1, o + w); } b.mesh(V, I, 'grass'); lidPlants(b, rows, new Rng(5021));
  // portals
  for (const e of [0, 1]) {
    const p = e ? line[n - 1] : line[0], q = spot(line, e ? lengthOf(line) : 0), sg = e ? 1 : -1; // outside looks along sg * line
    b.at(p.x, p.y, p.z, q.h + (e ? 0 : Math.PI), () => { // -z = out of the tunnel
      const face = withMat(Look.concrete, { col: 0x8d8a83 }), Z = -0.6, arch = (x: number): number => { const u = Math.abs(x); if (u >= W) return -1.5; for (let k = 0; k + 1 < prof.length; k++) if (u <= prof[k][0] && u >= prof[k + 1][0]) { const t = (prof[k][0] - u) / (prof[k][0] - prof[k + 1][0] || 1); return prof[k][1] + (prof[k + 1][1] - prof[k][1]) * t; } return 8.1; }, H = (x: number): number => { const c = b.world(x, 0, 0); const u = Math.abs(x), low = top(c.x, c.z) - p.y, k = Math.min(1, Math.max(0, (W + 11 - u) / 9)); return Math.max(low + Math.max(0, 9.6 - low) * k * k * (3 - 2 * k) + 1.1, u < W + 4 ? 11 : -3); };
      const xs = [-44, -38, -32, -26, -21, -W - 0.01, -W, -W * 0.93, -W * 0.74, -W * 0.4, 0, W * 0.4, W * 0.74, W * 0.93, W, W + 0.01, 21, 26, 32, 38, 44]; for (let i = 0; i + 1 < xs.length; i++) { const x0 = xs[i], x1 = xs[i + 1], b0 = x0 <= -W - 0.005 || x1 >= W + 0.005 ? -2 : arch(x0), b1 = x0 <= -W - 0.005 || x1 >= W + 0.005 ? -2 : arch(x1), h0 = H(x0), h1 = H(x1); if (h0 <= b0 + 0.2 && h1 <= b1 + 0.2) continue; if (x1 - x0 < 0.02) continue;
        b.quad({ x: x1, y: b1, z: Z }, { x: x0, y: b0, z: Z }, { x: x0, y: h0, z: Z }, { x: x1, y: h1, z: Z }, face, -x1 / 5, b1 / 5, -x0 / 5, h0 / 5, 0.75, 1); b.quad({ x: x1, y: h1, z: Z }, { x: x0, y: h0, z: Z }, { x: x0, y: h0, z: 0.5 }, { x: x1, y: h1, z: 0.5 }, Look.barrier, 0, 0, 1, 0.2); }
      for (let i = 0; i + 1 < prof.length; i++) for (const k of [-1, 1]) { const [xa, ya] = prof[i], [xc, yc] = prof[i + 1], A = { x: k * xa, y: ya, z: 0.3 }, C = { x: k * xc, y: yc, z: 0.3 }, D = { ...C, z: Z }, E = { ...A, z: Z }; k > 0 ? b.quad(E, A, C, D, face, 0, 0, 0.2, 0.4, 0.5, 0.5) : b.quad(A, E, D, C, face, 0, 0, 0.2, 0.4, 0.5, 0.5); } // the thickness of the arch
      for (const k of [-1, 1]) { b.solid(k * (W + 16), 8, 0, 15.6, 12, 0.6, 'wall'); b.box(k * (W + 1), -1, -1.1, 2.2, 10.4, 1.6, Look.concrete, { bevel: 0.2 }); b.box(k * (W + 1), 1.2, -1.96, 1.5, 2.4, 0.12, Look.hazard); } b.solid(0, 10.2, 0, W + 1, 1.8, 0.6, 'wall');
      b.box(0, 9.3, -1.1, W * 2 + 4.2, 2.1, 1.6, Look.concrete, { bevel: 0.2, bottom: true }); const P = prof.map(([x, y]) => [x + 0.12, y + 0.12]); b.tube([...P.map(([x, y]) => ({ x: -x, y, z: -0.8 })), ...[...P].reverse().slice(1).map(([x, y]) => ({ x, y, z: -0.8 }))], 0.09, EDGE_LED);
      kit.letters('HILLCUT', 0, 11.75, -1.75, 0, 1.7, LETTER, { frame: true }); b.lamp({ x: 0, y: 7, z: -5, color: 0xfff0d8, intensity: 1.4, radius: 22, halo: 0 });
    });
    void sg;
  }
}
/** Bushes, a few young pines and loose rock on the hill over the tunnel. Nothing within reach of the road below. */
function lidPlants(b: WorldBuilder, rows: readonly (readonly V3[])[], r: Rng): void {
  const n = rows.length, w = rows[0].length, mid = (w - 1) / 2; for (let q = 0; q < 46; q++) {
    const u = r.range(1.2, n - 2.2), v = r.range(1, w - 2), i = Math.floor(u), k = Math.floor(v), s = u - i, t = v - k, A = rows[i][k], B = rows[i][k + 1], C = rows[i + 1][k + 1], D = rows[i + 1][k], e = (f: 'x' | 'y' | 'z'): number => (t > s ? A[f] + (B[f] - A[f]) * t + (C[f] - B[f]) * s : A[f] + (C[f] - D[f]) * t + (D[f] - A[f]) * s), x = e('x'), y = e('y'), z = e('z'), steep = Math.max(Math.abs(A.y - C.y), Math.abs(B.y - D.y)) / 5.66, what = r.next(), size = r.range(0.7, 1.25), turn = r.range(0, 6.28);
    if (covered(b.groundY, A, B, C, D) || b.groundY(x, z) > y - 0.5 || onWayOut(x, z)) continue; if (what < 0.14 && steep < 0.45 && Math.abs(v - mid) > 1) put(b, r.chance(0.5) ? 'pine_a' : 'pine_b', x, z, turn, { y: y - 0.3, scale: size * 0.8 }); else if (what < 0.72 && steep < 0.8) put(b, 'bush', x, z, turn, { y: y - 0.1, scale: size }); else b.model(what < 0.86 ? 'na_rock_a' : 'na_rock_b', x, y - 0.25 * size, z, turn, { scale: size * (steep > 0.6 ? 1.3 : 0.8) });
  }
}
/** Lamps of the 2020s: neutral white, flat, and only as bright as they need to be. */
const EDGE = mat(0x86837b, { layer: 3, m: 4, col2: 0x4c4a45, gloss: 0.14, variant: 'road' }), LED = mat(0xfff0d8, { kind: 7, glow: 0.8 }), LETTER = mat(0xf4efe4, { kind: 7, glow: 0.42 }), EXIT = mat(0x2fbf6a, { kind: 7, glow: 0.4 }), SOS = mat(0xb8571f, { layer: 32, m: 2, gloss: 0.4 }), GREY = mat(0x6e7274, { layer: 32, m: 2, gloss: 0.35 }), CABLE = mat(0x1c1d1e, { gloss: 0.3 }), FAN = mat(0x26282a, { gloss: 0.3 }), CANOPY = mat(0x5d6265, { layer: 35, m: 4, col2: 0x2c2f31, gloss: 0.45 }), CEILING = mat(0x8b8f91, { layer: 35, m: 4, col2: 0x4c5052, gloss: 0.4 });

/** Parts of a corner that turning traffic drives over. */
function crossed(g: LaneGraph, j: LaneGraph['junctions'][number], pts: readonly V3[]): Range[] {
  const L = lengthOf(pts), out: Range[] = []; for (let q = 0; q <= L; q += 1.5) { const e = spot(pts, q, 0.35); if (!j.turns.some((t) => g.lanes[t].pts.some((p, i, a) => { const c = a[i + 1]; if (!c) return false; const x = c.x - p.x, z = c.z - p.z, t = Math.min(1, Math.max(0, ((e.x - p.x) * x + (e.z - p.z) * z) / (x * x + z * z || 1))); return Math.hypot(p.x + x * t - e.x, p.z + z * t - e.z) < 2.2; }))) continue; const last = out[out.length - 1]; if (last && last[1] >= q - 3) last[1] = q + 1.5; else out.push([Math.max(0, q - 1.5), q + 1.5]); }
  return out;
}
/** Level plates where the districts join, with rails round the corners. */
function junctions(b: WorldBuilder, g: LaneGraph, kit: Kit): void {
  for (const j of g.junctions) {
    if (!NODES.has(j.node)) continue; b.chunkAt(j.pos.x, j.pos.z); const hy = new Map(j.outline.map((q) => [q.x * 7919 + q.z, q.y])); b.flat(j.outline.map((q) => [q.x, q.z] as P2), (x, z) => hy.get(x * 7919 + z) ?? j.pos.y, Look.asphalt, { ao: 0.85 });
    if (j.arms.length < 3) continue;
    for (const a of j.arms) { const own = ROADS.has(g.segments[a.segment].road); if (own) continue; // side roads stop here
      const rx = -a.dir.z, rz = a.dir.x, w = a.halfWidth * 0.94, P = (o: number, d: number): V3 => ({ x: a.pos.x + rx * o + a.dir.x * d, y: a.pos.y + 0.018, z: a.pos.z + rz * o + a.dir.z * d }), k = Marks.stop, n = Math.max(1, Math.round(w / 4)); for (let i = 0; i < n; i++) b.quad(P(-(i * w) / n, -0.7), P(-((i + 1) * w) / n, -0.7), P(-((i + 1) * w) / n, 0), P(-(i * w) / n, 0), Look.marks, k[0], k[1], k[2], k[3]); }
    // guide lines carry the ring straight on
    const ring = j.arms.filter((a) => ROADS.has(g.segments[a.segment].road)); if (ring.length === 2) { const [p, q] = ring, l = Math.hypot(q.pos.x - p.pos.x, q.pos.z - p.pos.z), N1 = Math.max(4, Math.round(l / 5)); const c: RoadPt[] = []; for (let i = 0; i <= N1; i++) { const t = i / N1, u = 1 - t, cx = j.pos.x, cz = j.pos.z; c.push({ x: u * u * p.pos.x + 2 * u * t * cx + t * t * q.pos.x, y: j.pos.y, z: u * u * p.pos.z + 2 * u * t * cz + t * t * q.pos.z }); } const T = lengthOf(c); for (const o of [-5.5, 0, 5.5]) for (let s = 1; s + 2 < T; s += 6) stripe(b, c, o, s, s + 2.4, 0.18, o ? Look.paintWhite : Look.paintYellow, 6); }
    // corners
    corners(j).forEach((c) => { const pts: V3[] = c.map(([x, z]) => ({ x, y: j.pos.y, z })); const D = (p: V3) => Math.hypot(p.x - j.pos.x, p.z - j.pos.z); if (lengthOf(pts) < 6 || D(pts[pts.length >> 1]) > Math.min(D(pts[0]), D(pts[pts.length - 1]))) return; /* two mouths that overlap: a rail there would stand across both roads */ const open = crossed(g, j, pts); guardRail(b, pts, 0.35, open, {}); if (open.length) return; const m = pts[pts.length >> 1], o = offsetLine(pts, 2.2)[pts.length >> 1], d = headingOf(j.pos.x - m.x, j.pos.z - m.z); b.at(o.x, b.groundY(o.x, o.z), o.z, d, () => { for (const x of [-1.6, 1.6]) b.box(x, 0, 0, 0.12, 2.8, 0.12, GALV); b.sign(2.4, -0.12, -2.4, -0.12, 1.4, 2.6, Screen.poster, Pics.chevrons); b.box(0, 1.3, 0, 5, 1.4, 0.14, Look.metalDark, { bottom: true }); b.lamp({ x: 0, y: 9, z: -4, color: 0xffe6c6, intensity: 1.4, radius: 24, halo: 2.4 }); b.cyl(0, 0, 0.4, 0.15, 9.2, GALV, { seg: 8, r2: 0.08, cap: false }); b.beam(0, 9.1, 0.4, 0, 9.35, -3.4, 0.09, GALV); b.box(0, 9.3, -4, 0.36, 0.1, 1.15, Look.metalDark, {}); b.box(0, 9.26, -4, 0.28, 0.05, 0.95, LED, { bottom: true, skipTop: true }); }); });
  }
  void kit; void along;
}

export const ring: DistrictModule = { id: 'ring', home: 'glasshouse', name: 'The Write-Off', area: { minX: -520, maxX: 600, minZ: -480, maxZ: 500 }, graph: ringGraph, skyways, land, build, data: joinData([ringData, wildsData]) };
