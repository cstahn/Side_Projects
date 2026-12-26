/**
 * RESERVOIR HILL: a dark pine hill with the whole glowing city at its feet. Plan and land: hill-road.ts. Rules data: hill-data.ts.
 * Hairpins up from rE, a plateau with look-out, observatory and the Stargazer runway (mega jump over the ring into downtown),
 * the dam crest road over the reservoir to the canyon, Floodgate Lane with a ford in the spillway, and the Long Way Down to the coast.
 */
import type { V3 } from '../../core/types';
import { Rng } from '../../core/rng';
import { glow, mat, rect, withMat, type Mat, type P2, type WorldBuilder } from '../builder';
import type { LaneGraph, RoadPt } from '../lanes';
import { lengthOf, ribbon, stripe } from '../roads';
import '../setpieces/hill';
import '../propdefs-wilds';
import '../propdefs-nature';
import { CARVED } from './carved';
import { line, put } from './furniture';
import { hillData } from './hill-data';
import { DAM, FIRE, hillGraph, hillLand, hillSkyways, LAKE, LOOKOUT, OBSERVATORY, PLATEAU, RUNWAY, SPILL, SPILL_W, TOP_Y, TRAIL } from './hill-road';
import { wayTo } from './guide';
import type { DistrictModule } from './index';
import { Kit } from './kit';
import { Look, Neon, Pics, Screen, Tube } from './looks';
import { inPoly } from '../builder';
import { countryRoad, gantry, piece, place, spot, weakSpot, type Range } from './ring-kit';
import { headingOf } from '../../core/math';
import { CLEARINGS, wild, WILDS } from './wilds-road';

const GOAT = wild('wild-goat').pts, OWL = wild('wild-owl').pts;

const W90 = Math.PI / 2; // heading that looks west
/** Reflectors and road paint with glass beads: they answer the headlights and hardly shine by themselves (GLOW below .58). */
const EYE = glow(0xffa028, 0.5), EYE2 = glow(0xf2f2ee, 0.46), PAINT = glow(0xf2efe4, 0.36), PAINT_Y = glow(0xf0b53a, 0.38);
const POST = mat(0x7f7262, { layer: 38, m: 1.5, col2: 0x6d6a58, gloss: 0.04 }), BUOY = mat(0xd2601c, { layer: 32, m: 3, col2: 0x8a4a22, gloss: 0.35 }), BOARD = mat(0x5b4634, { layer: 16, m: 4, col2: 0x4c3a2b, gloss: 0.1 });
/** Places where the rail gives way: [road, s, width, side]. */
const WEAK: [string, number, number, 1 | -1][] = [['hill-switch', 158, 12, 1], ['hill-switch', 292, 14, -1], ['hill-down', 150, 14, 1], ['hill-hairpin', 70, 12, -1]];

function build(b: WorldBuilder, g: LaneGraph, r: Rng): { steam: V3[] } {
  const kit = new Kit(b, r), mine = g.segments.filter((s) => s.road.startsWith('hill-'));
  for (const s of mine) {
    const L = lengthOf(s.pts), weak = WEAK.filter((w) => w[0] === s.road), gap = (side: 1 | -1): Range[] => weak.filter((w) => w[3] === side).map((w) => [w[1] - w[2] / 2, w[1] + w[2] / 2]); if (s.road === 'hill-dam' && s.pts[0].z > -100) { gap(1); }
    countryRoad(b, s.pts, s.halfWidth, { gapsL: [...gap(-1), ...openings(s.pts, s.halfWidth, -1)], gapsR: [...gap(1), ...openings(s.pts, s.halfWidth, 1)] }); for (const w of weak) if (w[1] < L) weakSpot(b, s.pts, w[1], w[2], w[3], s.halfWidth);
    lamps(b, s.pts, s.halfWidth, L, r);
  }
  junctions(b, g); dam(b, kit, r); spillway(b, r); lookout(b, kit, r); runway(b, kit); trail(b, kit, r); pointers(b, kit, g); fire(b, r); observatory(b, kit); sign(b, kit); forest(b, g, r); roadside(b, kit, g, r);
  for (const [n, x, y, z] of CARVED) if (n.startsWith('rg_cut_hairpin')) b.model(n, x, y, z); // the wall over the hairpin in real rock: tools/blender/map_carved.py
  b.spawn('lookout', LOOKOUT.x + 34, LOOKOUT.z - 6, W90 + 0.1, b.groundY(LOOKOUT.x + 34, LOOKOUT.z - 6)); b.spawn('runway', RUNWAY[0].x - 6, RUNWAY[0].z - 1, headingOf(RUNWAY[2].x - RUNWAY[0].x, RUNWAY[2].z - RUNWAY[0].z), RUNWAY[0].y); b.spawn('dam', 800, -150, 0, 54);
  b.anchor('damgate', 785, -197, W90, 230, 13);
  return { steam: kit.steam };
}
/** No rail where a dirt track leaves the road, nor where the flood crosses it. */
function openings(pts: readonly RoadPt[], hw: number, side: 1 | -1): Range[] {
  const L = lengthOf(pts), out: Range[] = [], ends = [...WILDS.flatMap((w) => [w.pts[0], w.pts[w.pts.length - 1]].map((p) => ({ p, r: 8 }))), ...[SPILL[2], SPILL[4]].map((p) => ({ p, r: SPILL_W + 2 }))];
  for (const { p, r } of ends) { let best = 1e9, at = 0; for (let s = 0; s <= L; s += 1.5) { const c = spot(pts, s, side * hw), d = Math.hypot(c.x - p.x, c.z - p.z); if (d < best) { best = d; at = s; } } const o = spot(pts, at, -side * hw); if (best < (r > 10 ? 24 : 12) && best < Math.hypot(o.x - p.x, o.z - p.z)) out.push([at - r, at + r]); } return out;
}
/** One lamp on the outside of every bend and now and then on the straights: islands of light in the dark. */
function lamps(b: WorldBuilder, pts: readonly RoadPt[], hw: number, L: number, r: Rng): void {
  for (let q = 24; q < L - 10; q += 46) { const c = spot(pts, q), d = spot(pts, Math.min(L, q + 14)); let t = d.h - c.h; t = Math.atan2(Math.sin(t), Math.cos(t)); const side = Math.abs(t) > 0.06 ? (t > 0 ? 1 : -1) : r.chance(0.5) ? 1 : -1, p = spot(pts, q, side * (hw + 1.1)); if (b.groundY(p.x, p.z) < c.y - 2.5) continue; put(b, 'lamp', p.x, p.z, p.h + (side > 0 ? Math.PI / 2 : -Math.PI / 2)); }
}
function junctions(b: WorldBuilder, g: LaneGraph): void {
  for (const j of g.junctions) {
    if (!(j.node.startsWith('h') || j.node === 'bRockHill' || j.node === 'bHillCoast')) continue; const hy = new Map(j.outline.map((q) => [q.x * 7919 + q.z, q.y])); b.chunkAt(j.pos.x, j.pos.z); b.flat(j.outline.map((q) => [q.x, q.z] as P2), (x, z) => hy.get(x * 7919 + z) ?? j.pos.y, Look.asphalt, { ao: 0.85 });
    if (j.arms.length < 3) continue; const o = j.arms.map((a) => a.dir), m = o.reduce((s, d) => ({ x: s.x - d.x, z: s.z - d.z }), { x: 0, z: 0 }), l = Math.hypot(m.x, m.z) || 1, x = j.pos.x + (m.x / l) * (j.radius + 3), z = j.pos.z + (m.z / l) * (j.radius + 3); put(b, 'lamp', x, z, headingOf(j.pos.x - x, j.pos.z - z)); put(b, 'sign_arrow', x + 3, z + 2, headingOf(j.pos.x - x, j.pos.z - z));
  }
}

// ------------------------------------------------------------------ the dam
function dam(b: WorldBuilder, kit: Kit, r: Rng): void {
  const { x, z0, z1, y, water } = DAM, C = withMat(Look.concrete, { col: 0x99958b, col2: 0x635e55, us: 5, vs: 5 }), top = 786, foot = 771.5, n = 16; b.chunkAt(782, -197);
  // downstream face with buttresses, cut into bays; each bay stands on the valley floor
  const G = (zz: number, xx: number) => b.groundY(xx, zz) - 1.2;
  for (let i = 0; i < n; i++) {
    const a = z1 - ((z1 - z0) * i) / n, c = z1 - ((z1 - z0) * (i + 1)) / n, ga = Math.min(y - 1, G(a, foot)), gc = Math.min(y - 1, G(c, foot)), k = (g: number) => top - ((y - g) / (y - 30)) * (top - foot);
    b.quad({ x: k(gc), y: gc, z: c }, { x: k(ga), y: ga, z: a }, { x: top, y, z: a }, { x: top, y, z: c }, C, 0, 0, (a - c) / 5, 5, 0.55, 1);
    if (i % 2 === 0) b.at(top - 0.4, 0, (a + c) / 2, 0, () => { const gg = G((a + c) / 2, foot); if (gg > y - 5) return; b.beam(k(gg) - top - 0.2, gg, 0, -0.2, y - 0.3, 0, 1.3, withMat(C, { col: 0xa6a298 }), 1.1); });
  }
  b.mesh([{ x: foot, y: 29, z: z1 }, { x: foot, y: 29, z: z0 }, { x: top, y, z: z0 }, { x: top, y, z: z1 }], [0, 2, 1, 0, 3, 2], 'concrete');
  // crest: kerb walls, lamps, upstream wall down into the water
  b.quad({ x: x + 9.6, y: water - 4, z: z1 - 1 }, { x: x + 9.6, y: water - 4, z: z0 + 1 }, { x: x + 9.6, y: y + 0.05, z: z0 + 1 }, { x: x + 9.6, y: y + 0.05, z: z1 - 1 }, C, 0, 0, 24, 1.3, 0.5, 1);
  for (const [xx, side] of [[top + 0.4, -1], [x + 9.2, 1]] as const) for (let i = 0; i < n; i++) {
    const a = z1 - ((z1 - z0) * i) / n, c = z1 - ((z1 - z0) * (i + 1)) / n, mid = (a + c) / 2, gate = side < 0 && Math.abs(mid + 197) < 11; b.at(xx, y - 0.1, mid, 0, () => { b.box(0, 0, 0, 0.5, gate ? 0.45 : 1.05, Math.abs(a - c) - 0.05, Look.barrier, { bevel: 0.06 }); if (!gate) b.solid(-side * -0.2, 0.7, 0, 0.35, 0.8, Math.abs(a - c) / 2, 'wall'); if (i % 2) b.box(-side * 0.27, 0.72, 0, 0.05, 0.12, 0.34, side < 0 ? EYE : EYE2, { skipTop: true }); });
    if (i % 4 === 1) { b.at(xx, y, mid, 0, () => { b.cyl(0, 0.9, 0, 0.16, 6.2, Look.metal, { seg: 6, r2: 0.09, cap: false }); b.box(-side * 0.9, 7, 0, 2, 0.16, 0.44, Look.metalDark, { bottom: true }); b.box(-side * 1.1, 6.93, 0, 1.3, 0.08, 0.34, Tube.sodium, { bottom: true, skipTop: true }); b.lamp({ x: -side * 1.4, y: 6.8, z: 0, color: Neon.sodium, intensity: 1.35, radius: 17, halo: 2.2 }); }); }
  }
  // gate towers and the machine house
  for (const s of [-1, 1]) b.at(top - 0.6, y - 9, -197 + s * 12, 0, () => { b.box(0, 0, 0, 3.4, 15.5, 2.6, C, { bevel: 0.2, solid: 'wall' }); b.box(0, 15.5, 0, 4, 0.7, 3.2, Look.metalDark, { bevel: 0.1 }); b.box(-1.76, 11, 0, 0.12, 3, 1.4, Tube.warm); b.box(0, 16.2, 0, 0.5, 0.5, 0.5, Tube.red); b.lamp({ x: 0, y: 16.8, z: 0, color: Neon.red, intensity: 0.3, radius: 8, halo: 5, mode: 'blink', phase: s * 0.2 + 0.3 }); });
  b.at(top - 0.6, y + 5.6, -197, 0, () => { b.box(0, 0, 0, 2.2, 1.1, 24, Look.metal, { bottom: true, bevel: 0.1 }); kit.letters('WET FLOOR', -1.25, 1.35, 0, W90, 1.9, Tube.white, { frame: true }); b.box(-1.15, 0.3, 0, 0.1, 0.4, 22, Look.hazard); });
  { const gx = 779, gz = z0 - 13, gy = b.groundY(gx, gz); b.model('ri_gatehouse', gx, gy - 0.3, gz, -Math.PI / 2 + 0.2); b.solidPoly(rect(gx - 3.4, gz - 3.6, gx + 3.4, gz + 3.6), gy - 1, gy + 5.6, 'wall'); b.lamp({ x: gx + 6, y: gy + 5, z: gz, color: 0xffc27a, intensity: 1, radius: 14 }); }
  for (const [xx, zz, s] of [[776, -178, 1], [776, -216, 1.2], [790, -240, 1]] as const) b.lamp({ x: xx, y: b.groundY(xx, zz) + 6, z: zz, color: 0xffb060, intensity: 1.1 * s, radius: 26 });
  // the lake: still, dark, with the lamps in it
  const N = 40, P: P2[] = Array.from({ length: N }, (_, i) => { const a = (-i / N) * Math.PI * 2; return [LAKE.x + Math.cos(a) * LAKE.rx * 1.1, LAKE.z + Math.sin(a) * LAKE.rz * 1.1] as P2; }).map(([px, pz]) => [Math.max(px, x + 9.4), pz] as P2); b.water(P, water); b.chunkAt(LAKE.x, LAKE.z); b.flat(P, water, mat(0x0e2a3c, { kind: 12, gloss: 1, variant: 'terrain' }), { tris: Array.from({ length: N - 2 }, (_, i) => [0, i + 1, i + 2]) });
  // a jetty, a rowing boat nobody signed out, buoys along the intake
  b.at(905, water, -128, 0.35, () => { for (let i = 0; i < 9; i++) b.box(0, 0.35, i * 2.1 - 16, 3, 0.18, 1.9, Look.wood); for (let i = 0; i < 5; i++) for (const s of [-1.3, 1.3]) b.cyl(s, -4, i * 4 - 16, 0.16, 5, Look.wood, { seg: 5 }); b.lamp({ x: 0, y: 3, z: -15, color: 0xffc070, intensity: 1, radius: 14, halo: 2 }); b.beam(1.2, 0, -16, 1.2, 3, -16, 0.12, Look.metalDark); b.box(1.2, 3, -16, 0.2, 0.28, 0.2, Tube.warm); b.box(1.2, 3.28, -16, 0.28, 0.05, 0.28, Look.metalDark); });
  for (let i = 0; i < 9; i++) { const zz = -238 + i * 10, xx = 826 + Math.sin(i) * 1.5; b.cyl(xx, water - 0.25, zz, 0.36, 0.6, i % 2 ? BUOY : withMat(BUOY, { col: 0xd9d4c8 }), { seg: 8, r2: 0.28 }); } void r;
}
/** Concrete chute from the foot of the dam to the ford and on under the ring. The water of the set piece runs here. */
function spillway(b: WorldBuilder, r: Rng): void {
  const L = lengthOf(SPILL), C = withMat(Look.concreteFloor, { col: 0x8a877e, col2: 0x55514a }), line_ = piece(SPILL, 0, L, 6); ribbon(b, line_, SPILL_W - 0.4, C, 0.05, true);
  for (const s of [-1, 1]) for (let q = 0; q + 7 < L; q += 7) { const a = spot(SPILL, q, s * SPILL_W), c = spot(SPILL, q + 7, s * SPILL_W); if (Math.abs(q - 128) < 14 || a.x < 600) continue; b.beam(a.x, a.y + 0.4, a.z, c.x, c.y + 0.4, c.z, 0.8, Look.barrier, 1.6); b.at((a.x + c.x) / 2, (a.y + c.y) / 2, (a.z + c.z) / 2, a.h, () => b.solid(0, 0.5, 0, 0.4, 0.8, 3.6, 'wall'), Math.atan2(c.y - a.y, 7)); }
  for (let q = 12; q < L - 30; q += 26) for (const s of [-1, 1]) { const c = spot(SPILL, q, s * (SPILL_W + 1.6)); put(b, q % 52 < 26 ? 'floodlight' : 'bush', c.x, c.z, c.h + (s > 0 ? W90 : -W90)); }
  for (const [q, o, t] of [[30, -4, 'crate'], [31.5, -4.5, 'crate'], [52, 5, 'barrel'], [53, 5.8, 'barrel'], [76, -6, 'pallet'], [96, 3, 'portable_toilet'], [100, -6, 'tyre_stack'], [160, 4, 'crate'], [165, -5, 'barrel']] as const) place(b, t, SPILL, q, o, r.range(0, 6));
  // depth gauge and warning at the ford
  for (const s of [-1, 1]) { const c = spot(SPILL, 128 + s * 15, s * (SPILL_W + 2)); b.at(c.x, b.groundY(c.x, c.z), c.z, 0, () => { b.box(0, 0, 0, 0.3, 3.4, 0.3, Look.hazard); b.box(0, 3.4, 0, 0.24, 0.3, 0.24, Tube.white); b.lamp({ x: 0, y: 3.6, z: 0, color: 0xf2f0e6, intensity: 0.8, radius: 12, halo: 2 }); }); }
}

// ------------------------------------------------------------------ the top
function lookout(b: WorldBuilder, kit: Kit, r: Rng): void {
  const { x, z } = LOOKOUT, Y = (px: number, pz: number) => b.groundY(px, pz), park: P2[] = [[719, 14], [716, 56], [760, 66], [772, 40], [762, 14], [743, -4]]; b.chunkAt(x, z);
  b.flat(park, (px, pz) => Y(px, pz) + 0.05, Look.plaza); for (let i = 0; i < 6; i++) { const p = [716 + i * 7, 56 + i * 1.4]; stripe(b, [{ x: p[0], y: Y(p[0], p[1]) + 0.05, z: p[1] - 6 }, { x: p[0] - 1, y: Y(p[0], p[1]) + 0.05, z: p[1] }], 0, 0, 6, 0.14, Look.paintWhite); }
  // the edge: a low wall with lamps, open in the middle where the runway leaves
  const edge: [number, number][] = [[714.5, 60], [715.5, 47], [716.5, 35.5]], north: [number, number][] = [[720.5, 14.5], [728, 4], [737, -6]];
  for (const e of [edge, north]) for (let i = 0; i + 1 < e.length; i++) { const [ax, az] = e[i], [cx, cz] = e[i + 1], l = Math.hypot(cx - ax, cz - az), h = headingOf(cx - ax, cz - az); b.at((ax + cx) / 2, Y((ax + cx) / 2, (az + cz) / 2), (az + cz) / 2, h, () => { b.box(0, -0.6, 0, 0.7, 1.5, l, Look.concrete, { bevel: 0.08, solid: 'wall' }); b.box(0, 0.9, 0, 0.78, 0.09, l, Look.kerb, { bevel: 0.02 }); b.box(0.36, 0.78, 0, 0.03, 0.05, l - 0.4, Tube.warm, { skipTop: true }); }); b.lamp({ x: (ax + cx) / 2 + 2, y: Y(ax + 4, az) + 1.6, z: (az + cz) / 2, color: 0xffd09a, intensity: 0.7, radius: 9 }); }
  for (const [px, pz] of [[719, 51], [719.5, 42], [727, 9.5], [734, 0.5]]) b.at(px, Y(px, pz), pz, W90, () => { b.cyl(0, 0, 0, 0.16, 1.1, Look.metal, { seg: 6 }); b.box(0, 1.1, 0, 0.7, 0.42, 1.1, withMat(Look.metal, { col: 0x4c5a60 }), { bevel: 0.1, rx: -0.12 }); }); // coin telescopes
  put(b, 'kiosk', 752, 58, 0.5); put(b, 'noodle_stall', 741, 60, 0.3); put(b, 'vending_machine', 746.5, 62, 0.2); put(b, 'vending_machine', 748, 62.3, 0.2); put(b, 'phonebox', 764, 50, W90);
  for (const [px, pz] of [[723, 47], [723, 39.5], [730, 11], [738, 1]]) put(b, 'bench', px, pz, -W90); for (const [px, pz] of [[728, 57], [734, 55], [731, 51]]) { put(b, 'table_umbrella', px, pz, r.range(0, 6)); for (let k = 0; k < 3; k++) put(b, 'cafe_chair', px + Math.cos(k * 2.1) * 1.7, pz + Math.sin(k * 2.1) * 1.7, k); }
  for (const [px, pz, h] of [[741, -4, 2.8], [750, 66, 0.2], [766, 30, 1.5]]) put(b, 'lamp', px, pz, h); put(b, 'neon_sign_post', 758, 22, 1.2); line(b, 'planter', 719, 61, 728, 63, 3, 0.2);
  for (const [a, c] of [[[741, 6.5, -4], [750, 6.5, 66]], [[766, 6.5, 30], [728, 5, 57]]] as const) kit.cable({ x: a[0], y: Y(a[0], a[2]) + a[1], z: a[2] }, { x: c[0], y: Y(c[0], c[2]) + c[1], z: c[2] }, 1.6, { lanterns: 9, hues: ['warm', 'white', 'warm', 'sodium'] });
}
/** Airfield lights lead to the edge. The ramp throws you over the ring, all the way into downtown. */
function runway(b: WorldBuilder, kit: Kit): void {
  const L = lengthOf(RUNWAY), end = 7, flat = RUNWAY.slice(0, end), hw = 7; ribbon(b, piece(flat, 0, lengthOf(flat), 6), hw, Look.asphaltOld, 0.05, true); const F = lengthOf(flat);
  for (const k of [-1, 1]) { stripe(b, flat, k * (hw - 0.5), 0, F, 0.3, Look.paintWhite); for (let q = 4; q < F; q += 9) { const c = spot(flat, q, k * (hw + 0.5)); b.box(c.x, b.groundY(c.x, c.z), c.z, 0.2, 0.34, 0.2, q > F * 0.6 ? Tube.amber : Tube.white); if (Math.round(q / 9) % 3 === 0) b.lamp({ x: c.x, y: c.y + 0.6, z: c.z, color: q > F * 0.6 ? Neon.amber : 0xf0f0f0, intensity: 0.5, radius: 9, halo: 1.2 }); } }
  for (let q = 40; q < F - 14; q += 22) for (let i = 0; i < 2; i++) { const c = spot(flat, q + i * 3.4); b.at(c.x, b.groundY(c.x, c.z) + 0.09, c.z, c.h, () => { for (const s of [-1, 1]) { const A = { x: s * 2.6, y: 0, z: 1.8 }, B = { x: s * 2.6, y: 0, z: 0.7 }, C = { x: 0, y: 0, z: -1.6 }, D = { x: 0, y: 0, z: -0.5 }; s > 0 ? b.quad(D, A, B, C, PAINT_Y) : b.quad(A, D, C, B, PAINT_Y); } }); }
  // the ramp: steel deck on trestles, solid
  const a = spot(RUNWAY, F - 1), z = spot(RUNWAY, L), mid = RUNWAY[end], W = 6.4, m = withMat(Look.metal, { layer: 27, us: 4, vs: 4, col: 0x8f9293, col2: 0x6e5646 }), P = (p: { x: number; y: number; z: number }, s: number): V3 => ({ x: p.x + a.rx * W * s, y: p.y + 0.06, z: p.z + a.rz * W * s }), rows = [a, mid, z]; b.chunkAt(a.x, a.z);
  for (let i = 0; i < 2; i++) { b.quad(P(rows[i], -1), P(rows[i], 1), P(rows[i + 1], 1), P(rows[i + 1], -1), m, 0, 0.02, 3, 0.48); b.hull([rows[i], rows[i + 1]].flatMap((p) => [-1, 1].flatMap((s) => { const c = P(p, s); return [c, { x: c.x, y: c.y - 1.4, z: c.z }]; })), 'metal'); for (const s of [-1, 1]) { const p = P(rows[i], s), q = P(rows[i + 1], s); b.beam(p.x, p.y - 0.3, p.z, q.x, q.y - 0.3, q.z, 0.5, Look.hazard, 0.6); b.beam(p.x, p.y + 0.12, p.z, q.x, q.y + 0.12, q.z, 0.08, Tube.amber); } }
  const e0 = P(z, -1), e1 = P(z, 1); b.beam(e0.x, e0.y, e0.z, e1.x, e1.y, e1.z, 0.12, Tube.red); for (const s of [-1, 0, 1]) { const q = P(z, s * 0.9), h = b.groundY(q.x, q.z); b.beam(q.x, h - 1, q.z, q.x, q.y - 0.3, q.z, 0.5, Look.metal); b.beam(q.x + 7, b.groundY(q.x + 7, q.z) - 1, q.z, q.x, q.y - 0.5, q.z, 0.35, Look.metal); }
  b.quad({ x: e1.x, y: e1.y - 1.6, z: e1.z }, { x: e0.x, y: e0.y - 1.6, z: e0.z }, e0, e1, Look.hazard, 0, 0.52, 3, 0.98); b.lamp({ x: z.x + 3, y: z.y + 2, z: z.z, color: Neon.amber, intensity: 0.5, radius: 15, halo: 0 });
  gantry(b, kit, flat, 96, hw + 1.5, ['THIS IS FINE'], ['NICE VIEW'], Tube.white); const s0 = spot(flat, 12); for (const o of [-9.5, 9.5]) put(b, 'floodlight', s0.x + s0.rx * o, s0.z + s0.rz * o, s0.h + Math.PI);
  for (const o of [-3.4, -1.2, 1.2, 3.4]) place(b, 'fence_wood', RUNWAY, F - 26, o); for (const o of [-4, -2, 0, 2, 4]) place(b, 'crate', RUNWAY, 62, o, o);
  b.ground([P(rows[0], -1), P(rows[0], 1), P(rows[1], 1), P(rows[1], -1)].map((p) => [p.x, p.z] as P2), (x) => rows[0].y + ((rows[0].x - x) / (rows[0].x - rows[1].x)) * (rows[1].y - rows[0].y), true);
}
/** Neon arrow in the frame of a sign that looks along -z. turn: 0 = up, + = left for the reader. */
function arrow(b: WorldBuilder, x: number, y: number, s: number, turn: number, tube: Mat): void {
  const D = (a: number, l: number) => ({ x: x + Math.sin(a) * l, y: y + Math.cos(a) * l, z: -0.2 }), tip = D(turn, s), tail = D(turn, -s); b.beam(tail.x, tail.y, tail.z, tip.x, tip.y, tip.z, 0.16, tube); for (const k of [-1, 1]) { const a = turn + Math.PI - k * 0.75; b.beam(tip.x, tip.y, tip.z, tip.x + Math.sin(a) * s, tip.y + Math.cos(a) * s, tip.z, 0.16, tube); }
}
/** Lit boards at every road up here: which way to the view, which way to the jump. */
function pointers(b: WorldBuilder, kit: Kit, g: LaneGraph): void {
  const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)), VIEW = { x: 744, z: 40 }, JUMP = { x: 872, z: 84 }, wood = BOARD;
  for (const [id, q, way] of [['hill-hairpin', 22, 1], ['hill-hairpin', 112, 1], ['hill-switch', 96, 1], ['hill-switch', 236, 1], ['hill-switch', -34, 1], ['hill-dam', 44, -1], ['hill-dam', -40, -1], ['hill-flood', 60, -1], ['hill-down', 30, 1], ['hill-down', 128, -1], ['hill-down', -60, -1]] as const) {
    const S = g.segments.filter((s) => s.road === id), s = q < 0 ? S[S.length - 1] : S[0]; if (!s) continue; const L = lengthOf(s.pts), at = q < 0 ? L + q : q; if (at < 8 || at > L - 8) continue; const c = spot(s.pts, at), free = (o: number) => { const e = spot(s.pts, at, o); return [RUNWAY, TRAIL].every((l) => { for (let k = 0; k <= lengthOf(l); k += 4) { const f = spot(l, k); if (Math.hypot(f.x - e.x, f.z - e.z) < 15) return false; } return true; }) && !inPoly([[716, 10], [712, 60], [770, 70], [776, 36], [764, 8]], e.x, e.z); }, off = [1, -1].map((k) => k * way * (s.halfWidth + 5.6)).find(free); if (!off) continue; const p = spot(s.pts, at, off), travel = way > 0 ? c.h : c.h + Math.PI, y = b.groundY(p.x, p.z); if (Math.abs(y - c.y) > 5) continue;
    const up = wayTo(g, c.x, c.y, c.z, travel, 'HILL ROAD')?.turn ?? 0, close = Math.hypot(c.x - 768, c.z + 8) < 100, turn = (t: { x: number; z: number }) => (close ? wrap(headingOf(t.x - c.x, t.z - c.z) - travel) : up), base = Math.max(y, c.y - 0.5);
    b.at(p.x, base, p.z, travel + Math.PI - Math.sign(off * way) * 0.16, () => {
      for (const x of [-3.4, 3.4]) b.box(x, y - base - 0.8, 0, 0.34, 6.6 + base - y, 0.34, Look.wood, { solid: 'wood' }); b.box(0, 2.3, 0, 8.6, 3.4, 0.24, wood, { bottom: true, bevel: 0.05 }); b.wall(-4.2, 0.14, 4.2, 0.14, 2.4, 5.6, Look.wood); for (const u of [2.9, 4.9]) b.box(0, u, 0.2, 8, 0.24, 0.12, wood); // planks and battens for those who come from behind
     
      kit.letters('VIEW POINT', 1.1, 4.35, -0.2, 0, 0.92, PAINT, { thick: 0.12 }); arrow(b, -3.35, 4.8, 0.52, turn(VIEW), PAINT); kit.letters('BIG JUMP', 1.1, 2.75, -0.2, 0, 0.92, PAINT_Y, { thick: 0.12 }); arrow(b, -3.35, 3.2, 0.52, turn(JUMP), PAINT_Y); b.lamp({ x: 0, y: 4, z: -3, color: Neon.amber, intensity: 0.8, radius: 12, halo: 0 });
    });
  }
}
/** The way from the view to the jump: a lit track along the rim, with things in it that nobody will miss. */
function trail(b: WorldBuilder, kit: Kit, r: Rng): void {
  const L = lengthOf(TRAIL), road = (q: number): boolean => { const c = spot(TRAIL, q); return c.x > 792 && c.x < 820; };
  // the bare earth and its ruts are part of the land (terrain.ts, tracks.ts)
  for (let q = 5, i = 0; q < L - 4; q += 12, i++) { if (road(q)) continue; const s = i % 2 ? 1 : -1, c = spot(TRAIL, q, s * 4.9), y = b.groundY(c.x, c.z), warm = i % 4 < 2; b.box(c.x, y - 0.3, c.z, 0.14, 1.36, 0.14, POST); b.box(c.x, y + 1.06, c.z, 0.17, 0.2, 0.17, warm ? Tube.warm : Tube.amber); b.box(c.x, y + 1.26, c.z, 0.24, 0.05, 0.24, Look.metalDark); b.lamp({ x: c.x, y: y + 1.5, z: c.z, color: warm ? 0xffc27a : Neon.amber, intensity: 0.8, radius: 12, halo: 1.3 }); }
  for (const [q, n] of [[92, 8], [122, 8], [152, 8], [184, 8]] as const) { const p = spot(TRAIL, q, -6.2), c = spot(TRAIL, q + 9, 6.2), py = b.groundY(p.x, p.z), cy = b.groundY(c.x, c.z); for (const [e, y] of [[p, py], [c, cy]] as const) b.beam(e.x, y - 0.5, e.z, e.x, y + 6.3, e.z, 0.16, POST); kit.cable({ x: p.x, y: py + 6.2, z: p.z }, { x: c.x, y: cy + 6.2, z: c.z }, 1.1, { lanterns: n, hues: ['warm', 'white', 'warm', 'sodium'] }); }
  // in the way, on purpose
  for (const o of [-2.6, 0, 2.6]) { place(b, 'fence_wood', TRAIL, 14, o); place(b, 'fence_wood', TRAIL, L - 34, o); } for (const [q, o] of [[84, -1.4], [84, 0.2], [84, 1.8], [85.4, -0.6], [85.4, 1]] as const) place(b, 'crate', TRAIL, q, o, r.range(-0.3, 0.3)); place(b, 'portable_toilet', TRAIL, 104, 3); place(b, 'portable_toilet', TRAIL, 106, 3.1);
  for (const [q, o] of [[128, 3.6], [129.6, 3.2], [131, 3.8], [160, -3.4], [161.2, -2.9]] as const) place(b, 'barrel', TRAIL, q, o); for (const q of [140, 146]) { place(b, 'table_umbrella', TRAIL, q, -7.4); for (let k = 0; k < 3; k++) { const c = spot(TRAIL, q + Math.cos(k * 2.1) * 1.7, -7.4 + Math.sin(k * 2.1) * 1.7); put(b, 'cafe_chair', c.x, c.z, k); } } place(b, 'noodle_stall', TRAIL, 168, 8.4, -W90);
  { const c = spot(TRAIL, 118, -7.6); put(b, 'billboard_small', c.x, c.z, c.h + Math.PI + 0.35); } { const c = spot(TRAIL, L - 58, 7.6); put(b, 'billboard_small', c.x, c.z, c.h + Math.PI - 0.35); } for (const q of [44, 64]) for (const s of [-1, 1]) place(b, 'sign_arrow', TRAIL, q, s * 5.4, 0);
  // the start of the runway says what it is for
  const c = spot(RUNWAY, 16), y = b.groundY(c.x, c.z); b.at(c.x, y, c.z, c.h + Math.PI, () => { for (const x of [-9.6, 9.6]) { b.box(x, -0.6, 0, 0.6, 9.4, 0.6, Look.metal, { solid: 'wall' }); b.box(x, 8.8, 0, 0.7, 0.12, 0.7, Look.metalDark); } for (const k of [6.6, 8.5]) b.beam(-9.6, k, 0, 9.6, k, 0, 0.24, Look.metal); kit.letters('STARGAZER', 0, 6.95, -0.35, 0, 1.35, Tube.white); kit.letters('FLAT OUT PLEASE', 0, 5.5, -0.2, 0, 0.7, Tube.amber); b.lamp({ x: 0, y: 6, z: -3, color: 0xf6efe0, intensity: 0.9, radius: 18, halo: 0 }); });
  // a mast full of lights over the car park, to be seen from the whole town, and a name for the place
  const mx = 757, mz = 60, my = b.groundY(mx, mz); b.at(mx, my, mz, W90, () => { for (const s of [-1, 1]) for (const k of [-1, 1]) b.beam(s * 1.1, -0.5, k * 1.1, s * 0.35, 17, k * 0.35, 0.2, Look.metal); for (let i = 0; i < 5; i++) for (const s of [-1, 1]) b.beam(s * (1.1 - i * 0.15), i * 3.4, -1 + i * 0.13, -s * (1 - i * 0.15), i * 3.4 + 3.4, -1 + i * 0.13, 0.1, Look.metal); b.cyl(0, 17, 0, 2.4, 0.5, Look.metalDark, { seg: 10 }); b.cyl(0, 17.5, 0, 2.44, 0.09, Tube.white, { seg: 12, cap: false }); b.box(0, 17.6, 0, 0.7, 1.3, 0.7, Tube.warm, { bevel: 0.08 }); b.cyl(0, 18.9, 0, 0.7, 0.4, Look.metalDark, { seg: 8, r2: 0.1 }); b.solid(0, 3, 0, 1.2, 3.4, 1.2, 'wall'); b.lamp({ x: 0, y: 19, z: 0, color: 0xffd9a0, intensity: 1.5, radius: 34, halo: 6 }); });
  kit.letters('THE EDGE', 741, b.groundY(741, 10) + 4.6, 9, Math.PI + 0.55, 2, Tube.white, { frame: true }); for (const s of [-5, 5]) { const x = 741 - Math.cos(0.55) * s, z = 9 + Math.sin(0.55) * s; b.beam(x, b.groundY(x, z) - 0.5, z, x, b.groundY(x, z) + 6, z, 0.3, Look.metal); } b.lamp({ x: 740, y: b.groundY(740, 14) + 4, z: 14, color: 0xf0f2f4, intensity: 0.8, radius: 18, halo: 0 });
}
function observatory(b: WorldBuilder, kit: Kit): void {
  const { x, z } = OBSERVATORY, y = b.groundY(x, z); b.model('ri_dome', x, y - 0.15, z, 0.25); b.solidPoly(Array.from({ length: 10 }, (_, i) => [x + Math.cos((-i / 10) * Math.PI * 2) * 9.6, z + Math.sin((-i / 10) * Math.PI * 2) * 9.6] as P2), y - 1, y + 16, 'wall');
  b.lamp({ x, y: y + 9, z, color: 0xe6eefa, intensity: 1.1, radius: 24 }); for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; b.lamp({ x: x + Math.cos(a) * 11, y: y + 3.5, z: z + Math.sin(a) * 11, color: 0xffc27a, intensity: 0.8, radius: 9 }); put(b, 'planter', x + Math.cos(a) * 14, z + Math.sin(a) * 14, a); }
  const ring = Array.from({ length: 24 }, (_, i) => [x + Math.cos((-i / 24) * Math.PI * 2) * 17, z + Math.sin((-i / 24) * Math.PI * 2) * 17] as P2); b.chunkAt(x, z); b.flat(ring, (px, pz) => b.groundY(px, pz) + 0.05, Look.plaza);
  kit.letters('STARS: OPEN LATE', x - 2, y + 1.2, z + 15.5, Math.PI, 1.3, Tube.white, { frame: true });
  // radio mast with beacons, seen from everywhere
  b.at(894, b.groundY(894, 8), 8, 0, () => { const H = 58; for (const s of [-1, 1]) for (const q of [-1, 1]) b.beam(s * 2.4, 0, q * 2.4, s * 0.3, H, q * 0.3, 0.3, Look.metal); for (let i = 0; i < 9; i++) { const t = i / 9, w = 2.4 - 2.1 * t; for (const s of [-1, 1]) { b.beam(-w, H * t, s * w, w, H * (t + 0.1), s * (w - 0.2), 0.14, Look.metal); b.beam(s * w, H * t, w, s * (w - 0.2), H * (t + 0.1), -w, 0.14, Look.metal); } } b.solid(0, 6, 0, 2.6, 6, 2.6, 'wall'); for (const h of [20, 40, 58]) { b.box(0, h, 0, 1.2, 0.8, 1.2, Tube.red); b.lamp({ x: 0, y: h + 0.4, z: 0, color: Neon.red, intensity: 0.6, radius: h > 50 ? 1 : 1, halo: 9, mode: 'blink', phase: h * 0.004 }); } });
}
/** The name of the town in letters taller than a bus, on the slope that faces downtown. One of them has given up. */
function sign(b: WorldBuilder, kit: Kit): void {
  const text = 'SPLINTER BAY', h = 9, SAY: Record<number, string> = { 10: 'THE', 7: 'BUDGET', 4: 'ENDED', 1: 'HERE' }; let q = 0; for (let i = 0; i < text.length; i++) { const ch = text[i]; if (ch === ' ') { q += 6; continue; } const x = 652 - q * 0.12, z = 120 + q, y = b.groundY(x, z), dead = i === 4; // reading from the west: left is north
    b.at(x, y + 2.2, z, W90 + 0.12, () => { kit.letters(ch, 0, 0, 0, 0, h, dead ? withMat(Tube.warm, { glow: 0.05 }) : Tube.warm, { thick: 0.62, bare: true }); for (const s of [-2.2, 2.2]) { b.beam(s, -4, 1, s, h * 0.9, 0.7, 0.4, BACK.post); b.beam(s, -5, 5, s, h * 0.7, 0.8, 0.3, BACK.post); } b.solid(0, h / 2, 0.4, 3.2, h / 2 + 1, 0.5, 'wall'); ch === 'I' ? b.at(1.35, 0, 0, 0, () => behind(b, kit, 2.8, h, i)) : behind(b, kit, 4.17, h, i, SAY[i]); }); if (!dead) b.lamp({ x: x - 3, y: y + 5, z, color: 0xffd8a0, intensity: 0.8, radius: 13, halo: 0 }); q += ch === 'I' ? 5.6 : 8.4; }
}
const BACK = { ink: mat(0x24262a, { gloss: 0.1 }), cream: mat(0xd6cebd, { layer: 32, m: 3, col2: 0x9b9384, gloss: 0.12 }), post: mat(0x76685a, { layer: 16, m: 4, col2: 0x5b4f43, gloss: 0.06 }), rail: mat(0x8a7862, { layer: 16, m: 4, col2: 0x6d5f4e, gloss: 0.06 }), planks: [0x9a876e, 0x8d7d69, 0xa08c70, 0x887c6e].map((c) => mat(c, { layer: 16, m: 4, col2: [0x6f7f78, 0x7a6a58, 0x86745c, 0x6c7278][c & 3], gloss: 0.1 })) };
/** What people see who come down the hill: the sign from behind, in planks, with work lamps on top and one word on every third board. Local frame of the letter, back = +Z. */
function behind(b: WorldBuilder, kit: Kit, w: number, h: number, i: number, word?: string): void {
  const y0 = -0.15 * h, y1 = 1.15 * h, z = 0.4, m = BACK.planks[(i * 3) % 4], step = i % 2 ? 0.35 : 0; b.quad({ x: -w, y: y0 + step, z }, { x: w, y: y0 + step, z }, { x: w, y: y1 + step, z }, { x: -w, y: y1 + step, z }, m, i * 0.37, 0, i * 0.37 + (w * 2) / m.us, (y1 - y0) / m.vs, 0.7, 1);
  for (const k of [0.02, 0.98]) { const y = y0 + step + (y1 - y0) * k; b.beam(-w, y, z + 0.1, w, y, z + 0.1, 0.22, BACK.rail, 0.3); } if (!word) { const a = y0 + step + 0.6, c = y1 + step - 0.6; b.beam(-w + 0.3, a, z + 0.12, w - 0.3, c, z + 0.12, 0.2, BACK.rail, 0.26); b.beam(-w + 0.3, c, z + 0.1, w - 0.3, a, z + 0.1, 0.2, BACK.rail, 0.26); }
  else { const t = Math.min(1.9, (w * 1.8) / (word.length * 0.9)), y = y0 + (y1 - y0) * 0.56 + step; b.box(0, y - 0.55, 1.5, Math.min(w * 2 - 0.4, word.length * 0.9 * t + 1), t + 1.1, 0.1, BACK.cream, { bottom: true }); kit.letters(word, 0, y, 1.62, Math.PI, t, BACK.ink, { thick: t * 0.13, bare: true }); }
  if (i % 3 !== 2) { const y = y1 + step + 0.1; b.whole(() => { b.beam(0, y - 0.3, z + 0.1, 0, y + 0.5, z + 1.3, 0.1, Look.metalDark); b.box(0, y + 0.3, z + 1.4, 1.5, 0.2, 0.5, Look.metalDark); }); b.box(0, y + 0.2, z + 1.4, 1.2, 0.1, 0.36, Tube.warm, { bottom: true, skipTop: true }); b.lamp({ x: 0, y: y - 2, z: z + 2.6, color: 0xffc890, intensity: 1, radius: 11, halo: 1.5 }); }
}
function fire(b: WorldBuilder, r: Rng): void {
  const L = lengthOf(FIRE); // its ruts: tracks.ts
  for (const o of [-2.6, 0, 2.6]) place(b, 'fence_wood', FIRE, 5, o); for (const q of [42, 78, 112]) { const c = spot(FIRE, q, q % 4 ? 6.5 : -6.5); put(b, 'pipe_stack', c.x, c.z, c.h + 0.3); } for (const o of [-1.6, 0, 1.6]) { place(b, 'crate', FIRE, 60, o); place(b, 'barrel', FIRE, 96, o * 1.4); } for (let q = 18; q < L; q += 34) { const c = spot(FIRE, q, r.chance(0.5) ? 7 : -7); b.lamp({ x: c.x, y: c.y + 3, z: c.z, color: 0xffa040, intensity: 0.7, radius: 13, halo: 1 }); b.at(c.x, b.groundY(c.x, c.z), c.z, 0, () => { b.box(0, 0, 0, 0.13, 3, 0.13, POST); b.box(0, 3, 0, 0.17, 0.22, 0.17, Tube.amber); b.box(0, 3.22, 0, 0.24, 0.05, 0.24, Look.metalDark); }); }
}

// ------------------------------------------------------------------ trees and roadside
function forest(b: WorldBuilder, g: LaneGraph, r: Rng): void {
  const T = b.terrain, N = { x: 0, y: 0, z: 0 }, kinds = ['pine_a', 'pine_a', 'pine_b', 'pine_c'], far = (p: readonly V3[], x: number, z: number, d: number) => p.every((q, i) => { if (!i) return true; const a = p[i - 1], dx = q.x - a.x, dz = q.z - a.z, t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz))); return Math.hypot(x - a.x - dx * t, z - a.z - dz * t) > d; }); let n = 0;
  /** Steeper than 33 degrees, or a drop within arm's reach of the roots: only rock there, nothing has soil enough to stand. */ const cliff = (x: number, z: number): boolean => { if (!T) return false; const y = T.groundY(x, z); for (let k = 0; k < 8; k++) { const a = k * 0.785, d = k % 2 ? 2.2 : 4.4; if (Math.abs(T.groundY(x + Math.cos(a) * d, z + Math.sin(a) * d) - y) > d * 0.65) return true; } return false; };
  // Woods, not pins: every tree moves towards the middle of its group (26 m apart, some groups large, some only three trees), the old ones stand inside, the young ones at the edge, with bushes at their feet. South of the crest, towards Candy Coast,
  // grow holm oaks and cypresses. Dice of its own, so that the rocks below and all that comes later stay where they were
  const own = new Rng(5521), open = (x: number, z: number): boolean => { if (Math.hypot((x - LAKE.x) / LAKE.rx, (z - LAKE.z) / LAKE.rz) < 1.16 || inPoly(PLATEAU, x, z) || !far(SPILL, x, z, SPILL_W + 6) || !far(FIRE, x, z, 9) || !far(TRAIL, x, z, 8.5) || !far(RUNWAY, x, z, 12) || !far(GOAT, x, z, 8.5) || !far(OWL, x, z, 8.5) || CLEARINGS.some((c) => Math.hypot(c.x - x, c.z - z) < c.r) || cliff(x, z) || (T && !T.solidAt(x, z))) return false; const l = g.nearestLane({ x, y: b.groundY(x, z), z }, 30, undefined, true); return !l || l.dist >= 13.5; };
  const plant = (k: string, px: number, pz: number, turn: number, s: number): void => {
    const G = 26, i = Math.round(px / G), j = Math.round(pz / G), q = Math.abs(Math.sin(i * 12.9898 + j * 78.233) * 43758.5453) % 1, cx = i * G + (q - 0.5) * 9, cz = j * G + (((q * 7.13) % 1) - 0.5) * 9, d = Math.hypot(px - cx, pz - cz), pull = own.range(0.4, 0.7); let x = px + (cx - px) * pull, z = pz + (cz - pz) * pull; if (!open(x, z)) { x = px; z = pz; }
    const south = pz > 100 + 40 * Math.sin(px * 0.021), size = (d < 7 ? 1.12 : d < 12 ? 0.92 : 0.66) * (0.55 + s * 0.42), kind = !south ? k : q < 0.62 ? 'tree_oak' : 'tree_cypress'; put(b, kind, x, z, turn, { y: b.groundY(x, z) - 0.35, scale: Math.min(1.45, Math.max(0.6, size * (kind === 'tree_oak' ? 1.08 : 1))) });
    for (let n = own.int(0, 2); n > 0; n--) { const a = own.range(0, 6.28), e = own.range(1.7, 3.6), u = x + Math.cos(a) * e, w = z + Math.sin(a) * e, big = own.range(0.7, 1.3); if (open(u, w)) put(b, 'bush', u, w, a, { y: b.groundY(u, w) - 0.12, scale: big }); }
  };
  for (let z = -412; z < 372; z += 13) for (let x = 590; x < 1000; x += 13) {
    const px = x + r.range(-6, 6), pz = z + r.range(-6, 6), wood = 0.5 + 0.5 * Math.sin(px * 0.019 + 1.7) * Math.cos(pz * 0.023) + 0.25 * Math.sin(px * 0.051 + pz * 0.037); if (r.next() > 0.22 + wood * 0.62) continue;
    if (pz > 300 && px > 700 && r.chance(0.6)) continue; if (Math.hypot((px - LAKE.x) / LAKE.rx, (pz - LAKE.z) / LAKE.rz) < 1.16 || inPoly(PLATEAU, px, pz) || Math.hypot(px - OBSERVATORY.x, pz - OBSERVATORY.z) < 24) continue; if (px < 660 && pz > 104 && pz < 218) continue; // the big sign
    if (px < 636 && pz > -20 && pz < 262) continue; if (!far(SPILL, px, pz, SPILL_W + 6) || !far(FIRE, px, pz, 9) || !far(TRAIL, px, pz, 8.5) || !far(RUNWAY, px, pz, 12) || (pz < -120 && pz > -274 && px > 762 && px < 814)) continue; N.x = px; N.z = pz; N.y = b.groundY(px, pz); const l = g.nearestLane(N, 30, undefined, true); if (l && l.dist < 13.5) continue; if (T && !T.solidAt(px, pz)) continue;
    const s = r.range(0.8, 1.35), k = r.pick(kinds), turn = r.range(0, 6.28); if (!far(GOAT, px, pz, 8.5) || !far(OWL, px, pz, 8.5) || CLEARINGS.some((c) => Math.hypot(c.x - px, c.z - pz) < c.r) || cliff(px, pz)) continue; plant(k, px, pz, turn, s); n++;
  }
  for (let i = 0; i < 70; i++) { const px = r.range(600, 960), pz = r.range(-400, 330); N.x = px; N.z = pz; N.y = b.groundY(px, pz); const l = g.nearestLane(N, 30, undefined, true); if ((l && l.dist < 12.5) || !far(RUNWAY, px, pz, 13) || !far(TRAIL, px, pz, 9) || !far(FIRE, px, pz, 9) || !far(SPILL, px, pz, 16) || inPoly(PLATEAU, px, pz) || (px < 636 && pz > -20 && pz < 262)) continue; const s = r.range(0.9, 2.6), rock = r.chance(0.5) ? 'na_rock_a' : 'na_rock_b', turn = r.range(0, 6); if (!far(GOAT, px, pz, 9.5) || !far(OWL, px, pz, 9.5) || CLEARINGS.some((c) => Math.hypot(c.x - px, c.z - pz) < c.r)) continue; b.model(rock, px, N.y - 0.3 * s, pz, turn, { scale: s }); b.solid(px, N.y + 0.3 * s, pz, 1.1 * s, 0.9 * s, 0.9 * s, 'wall'); } void n;
}
function roadside(b: WorldBuilder, kit: Kit, g: LaneGraph, r: Rng): void {
  const seg = (id: string, i = 0) => g.segments.filter((s) => s.road === id)[i], put2 = (id: string, t: string, q: number, off: number, turn = 0) => { const s = seg(id); if (s && q < lengthOf(s.pts)) place(b, t, s.pts, q, off, turn); };
  for (const [id, q, off] of [['hill-switch', 60, 8.6], ['hill-switch', 200, -8.6], ['hill-down', 90, -10.4], ['hill-down', 250, 10.4], ['hill-dam', 90, 8.8], ['hill-flood', 170, 8.8]] as const) { const s = seg(id), c = spot(s.pts, q, off); if (Math.abs(b.groundY(c.x, c.z) - c.y) < 1.6) put(b, 'billboard_small', c.x, c.z, c.h + Math.PI + (off > 0 ? 0.4 : -0.4)); }
  const dn = seg('hill-down'); if (dn) { for (const q of [120, 230, 320]) if (q < lengthOf(dn.pts) - 30) gantry(b, kit, dn.pts, q, dn.halfWidth, [q === 120 ? 'TEST BRAKES' : q === 230 ? 'TOLD YOU' : 'CANDY'], ['GLASSHOUSE'], Tube.sodium); for (let q = 40; q < lengthOf(dn.pts) - 20; q += 27) { place(b, 'cone', dn.pts, q, dn.halfWidth - 0.7); if (r.chance(0.5)) place(b, 'cone', dn.pts, q + 1.3, dn.halfWidth - 0.7); } }
  for (const [t, q, o] of [['pipe_stack', 40, -6.3], ['barrel', 44, -6.4], ['barrel', 45.2, -6.2], ['crate', 118, 6.3], ['crate', 119.4, 6.4], ['tyre_stack', 216, -6.3], ['bin', 300, 6.4]] as const) put2('hill-switch', t, q, o, r.range(0, 6));
  for (const [t, q, o] of [['portable_toilet', 24, 6.4], ['generator', 30, 6.3], ['cone', 130, -6.4], ['cone', 133, -6.4], ['cone', 136, -6.4], ['barrel', 184, 6.4]] as const) put2('hill-flood', t, q, o, r.range(0, 6)); void Screen; void TOP_Y;
}

export const hill: DistrictModule = { id: 'hill', home: 'redrock', name: 'Reservoir Hill', area: { minX: 580, maxX: 1000, minZ: -420, maxZ: 420 }, graph: hillGraph, skyways: hillSkyways, land: hillLand, build, data: hillData };
