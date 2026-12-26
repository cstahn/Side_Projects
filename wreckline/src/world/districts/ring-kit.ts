/**
 * MOTORWAY KIT: guard rails, central barrier, lamp masts, gantries, breaks, tunnels. Used by the Write-Off and the hill road.
 * Everything follows a centre line with height and lean. Distances `s` are metres along that line, `off` metres to its right.
 */
import type { V3 } from '../../core/types';
import { clamp, headingOf } from '../../core/math';
import { glow, mat, withMat, type Mat, type WorldBuilder } from '../builder';
import { offsetLine, type RoadPt } from '../lanes';
import { along, lengthOf, ribbon, stripe, verge, wear } from '../roads';
import { put } from './furniture';
import { guideBoard, guidePosts, isTown } from './guide';
import type { Kit } from './kit';
import { Look, Neon, Screen, Tube, type AtlasRect } from './looks';
import { LED } from './neon';

export type Range = [number, number];
export const within = (s: number, r?: readonly Range[]): boolean => !!r?.some(([a, z]) => s >= a && s <= z);
/** What is left of 0..L after taking out the ranges. */
export function rest(L: number, cut: readonly Range[]): Range[] { const o: Range[] = []; let a = 0; for (const [p, q] of [...cut].sort((x, y) => x[0] - y[0])) { if (p > a) o.push([a, Math.min(p, L)]); a = Math.max(a, q); } if (a < L) o.push([a, L]); return o.filter(([p, q]) => q - p > 0.05); }
/** Part of a line, resampled. */
export function piece(pts: readonly RoadPt[], a: number, z: number, step = 8): RoadPt[] { const n = Math.max(1, Math.ceil((z - a) / step)), o: RoadPt[] = []; for (let i = 0; i <= n; i++) { const { p, b } = along(pts, a + ((z - a) * i) / n); o.push(b ? { ...p, b } : p); } return o; }
export interface Spot { x: number; y: number; z: number; /** Looking along the line. */ h: number; /** Unit vector to the right. */ rx: number; rz: number }
export function spot(pts: readonly RoadPt[], s: number, off = 0): Spot { const { p, d, b } = along(pts, s), l = Math.hypot(d.x, d.z) || 1, rx = -d.z / l, rz = d.x / l; return { x: p.x + rx * off, y: p.y + b * off, z: p.z + rz * off, h: headingOf(d.x, d.z), rx, rz }; }
/** Breakable thing standing on the road surface. turn 0 = its front looks back at traffic that drives along the line. */
export function place(b: WorldBuilder, type: string, pts: readonly RoadPt[], s: number, off: number, turn = 0, o: { scale?: number; tint?: number } = {}): void { const q = spot(pts, s, off); put(b, type, q.x, q.z, q.h + Math.PI + turn, { y: q.y, ...o }); }

/** Galvanised steel, weathered and dull. Not Kind.METAL: that mirrors the sky, and a rail as black as the night sky does not show the bend. */
export const GALV = mat(0x969a9c, { layer: 32, m: 2.2, col2: 0x756c61, gloss: 0.55 }); const GALV_BACK = mat(0x7c8082, { layer: 32, m: 2.2, col2: 0x645c53, gloss: 0.45 }), POST = mat(0x74787a, { layer: 32, m: 1.5, col2: 0x57504a, gloss: 0.4 });
const EYE_A = glow(0xffa030, 0.5), EYE_W = glow(0xe8f0ff, 0.45), EYE_R = glow(0xff3b30, 0.5), /** The motorway has the cool white of new lamps, the old streets beside it the orange of the old ones. */ LEDW = LED;
const CONC = mat(0xa19e96, { layer: 3, m: 4, col2: 0x615e58, gloss: 0.14 }), CONC_FOOT = mat(0x757269, { layer: 3, m: 4, col2: 0x45433f, gloss: 0.14 }), CONC_TOP = mat(0xb0ada5, { layer: 3, m: 4, col2: 0x7a766f, gloss: 0.14 });
/** The rail itself, 31 cm high: two round folds with a groove between them. [metres towards the road, height, lean of the surface up or down]. */
const FOLD: readonly (readonly [number, number, number])[] = [[0, 0.55, -0.9], [0.085, 0.635, -0.12], [0.02, 0.715, 0], [0.085, 0.795, 0.12], [0, 0.88, 0.9]];
/** W-beam between two points on the ground, its face to the road. (sx, sz) = unit vector to the road, u0 = metres along the rail. Normals run round the folds, so four flat strips look rolled. */
export function wbeam(b: WorldBuilder, p: V3, q: V3, sx: number, sz: number, u0 = 0, back = true): void {
  const s = b['sink']('world'), len = Math.hypot(q.x - p.x, q.z - p.z) || 1, left = (q.x - p.x) * sz - (q.z - p.z) * sx < 0; let last = -1; // the road lies to the left of p -> q
  FOLD.forEach(([d, h, up], k) => {
    const n = Math.hypot(1, up), at = (e: V3, u: number): number => b.vert(s, e.x + sx * d, e.y + h, e.z + sz * d, sx / n, up / n, sz / n, u, k * 0.06, GALV, k === 2 ? 0.7 : 1), i = at(p, u0 / GALV.us); at(q, (u0 + len) / GALV.us);
    if (last >= 0) { if (left) { b.tri(s, last + 1, last, i); b.tri(s, last + 1, i, i + 1); } else { b.tri(s, last, last + 1, i + 1); b.tri(s, last, i + 1, i); } } last = i;
  });
  if (back) b.until(60, () => { const y = (e: V3, h: number): V3 => ({ x: e.x, y: e.y + h, z: e.z }); left ? b.quad(y(p, 0.55), y(q, 0.55), y(q, 0.88), y(p, 0.88), GALV_BACK, 0, 0, len / 3, 0.1) : b.quad(y(q, 0.55), y(p, 0.55), y(p, 0.88), y(q, 0.88), GALV_BACK, 0, 0, len / 3, 0.1); });
}

/** Steel crash barrier on posts beside the road. off = where its road side stands. Solid, except in the gaps. */
export function guardRail(b: WorldBuilder, pts: readonly RoadPt[], off: number, gaps: readonly Range[] = [], o: { ground?: (x: number, z: number) => number; eyes?: boolean } = {}): void {
  const sg = Math.sign(off);
  for (const [a, z] of rest(lengthOf(pts), gaps)) {
    if (z - a < 3) continue; const l = piece(pts, a, z, 9), L = offsetLine(l, off), O = offsetLine(l, off + sg * 0.12); let s = 0;
    for (let i = 0; i + 1 < L.length; i++) {
      const p = L[i], q = L[i + 1], op = O[i], oq = O[i + 1], d = Math.hypot(q.x - p.x, q.z - p.z); b.chunkAt((p.x + q.x) / 2, (p.z + q.z) / 2);
      const nl = Math.hypot(p.x - op.x, p.z - op.z) || 1; wbeam(b, op, oq, (p.x - op.x) / nl, (p.z - op.z) / nl, s);
      for (let k = 0; k < 2; k++) { const t = (k + 0.5) / 2, x = op.x + (oq.x - op.x) * t, zz = op.z + (oq.z - op.z) * t, y = op.y + (oq.y - op.y) * t; b.until(60, () => b.whole(() => b.at(x, y, zz, headingOf(q.x - p.x, q.z - p.z), () => b.box(sg * 0.1, -0.5, 0, 0.12, 1.34, 0.1, POST, { skipTop: true })))); }
      if (o.eyes !== false && i % 2 === 0) { const x = p.x - (op.x - p.x) * 0.3, zz = p.z - (op.z - p.z) * 0.3; b.box(x, p.y + 0.9, zz, 0.09, 0.11, 0.09, sg > 0 ? EYE_W : EYE_A); }
      box(b, op, oq, 0.35 * sg, 0.55, 0.42, 0.72); s += d;
    }
  }
}
/** Upright box collider along a piece of line. */
function box(b: WorldBuilder, p: V3, q: V3, side: number, y: number, hw: number, hh: number): void {
  const dx = q.x - p.x, dy = q.y - p.y, dz = q.z - p.z, len = Math.hypot(dx, dy, dz) || 1, h = headingOf(dx, dz), l = Math.hypot(dx, dz) || 1;
  b.at((p.x + q.x) / 2 - (dz / l) * side, (p.y + q.y) / 2, (p.z + q.z) / 2 + (dx / l) * side, h, () => b.solid(0, y, 0, hw, hh, len / 2 + 0.06, 'wall'), Math.asin(clamp(dy / len, -1, 1)));
}
/** Concrete barrier in the middle, both faces, sloped foot, reflectors on top. */
export function centreBarrier(b: WorldBuilder, pts: readonly RoadPt[], gaps: readonly Range[] = [], h = 0.95): void {
  for (const [a, z] of rest(lengthOf(pts), gaps)) {
    if (z - a < 4) continue; const l = piece(pts, a, z, 9), cols = [-0.44, -0.2, -0.13, 0.13, 0.2, 0.44].map((k) => offsetLine(l, k)), ys = [0, 0.3, h, h, 0.3, 0]; let s = 0;
    for (let i = 0; i + 1 < l.length; i++) {
      const p = l[i], q = l[i + 1], d = Math.hypot(q.x - p.x, q.z - p.z), P = (c: number, k: number): V3 => ({ x: cols[c][k].x, y: cols[c][k].y + ys[c], z: cols[c][k].z }); b.chunkAt((p.x + q.x) / 2, (p.z + q.z) / 2);
      for (let c = 0; c < 5; c++) b.quad(P(c, i), P(c + 1, i), P(c + 1, i + 1), P(c, i + 1), c === 0 || c === 4 ? CONC_FOOT : c === 2 ? CONC_TOP : CONC, ys[c] / 4, s / 4, ys[c + 1] / 4 + 0.05, (s + d) / 4, c === 0 ? 0.6 : 1, c === 0 ? 0.6 : 1);
      if (i % 2) { b.box(p.x, p.y + h, p.z, 0.1, 0.09, 0.1, EYE_A); } box(b, p, q, 0, h / 2, 0.36, h / 2 + 0.15); s += d;
    }
    for (const e of [0, l.length - 1]) { // crash cushion at both ends
      const p = l[e], q = spot(l, e ? lengthOf(l) : 0); b.at(p.x, p.y, p.z, q.h, () => { b.box(0, 0, 0, 1.15, 1.15, 0.5, Look.metalDark, { bevel: 0.08 }); stripes(b, 1.09, 0.06, 1.09, 0.262); b.whole(() => { b.box(0, 1.15, 0, 0.14, 0.75, 0.14, Look.metalDark); b.box(0, 1.8, 0, 1.34, 1.34, 0.1, Look.metalDark); }); stripes(b, 1.24, 1.85, 3.09, 0.056); b.box(0, 3.14, 0, 0.3, 0.3, 0.3, Tube.amber, {}); }); // tall enough to be read over the roof of your own car
    }
  }
}
/** Yellow and black stripes on both faces of a board, w wide, from y0 to y1, z0 in front of the middle. (The upper half of the hazard picture; a plain box shows its lower half, which is steel plate.) */
function stripes(b: WorldBuilder, w: number, y0: number, y1: number, z0: number): void { const r = [0, 0.515, w / 4, 0.515 + (y1 - y0) / 4]; b.sign(-w / 2, z0, w / 2, z0, y0, y1, Look.hazard, r); b.sign(w / 2, -z0, -w / 2, -z0, y0, y1, Look.hazard, r); }
/** Lines and reflecting studs of a road with a median. */
export function motorwayPaint(b: WorldBuilder, pts: readonly RoadPt[], o: { lanes: number; laneWidth: number; median: number; studs?: boolean }): void {
  const L = lengthOf(pts), e = o.median / 2 + o.lanes * o.laneWidth; if (L < 4) return;
  for (const k of [-1, 1]) { stripe(b, pts, k * (e + 0.2), 0, L, 0.3, Look.paintWhite); stripe(b, pts, k * (o.median / 2 - 0.12), 0, L, 0.18, Look.paintYellow); for (let i = 1; i < o.lanes; i++) for (let q = 2; q + 5 < L; q += 13) stripe(b, pts, k * (o.median / 2 + i * o.laneWidth), q, q + 5, 0.18, Look.paintWhite, 6); }
  if (o.studs !== false) for (let q = 9.5; q < L; q += 13) for (const k of [-1, 1]) { for (let i = 1; i <= o.lanes; i++) { const c = spot(pts, q, k * (o.median / 2 + i * o.laneWidth + (i === o.lanes ? 0.5 : 0))); stud(b, c, i === o.lanes ? LENS_R : LENS_W); } }
}
/** A road stud like the real ones: a flat body of cast iron, 14 cm wide and 2 cm high, with a small lens in each sloping face. By day a dark speck; at night the lens answers the headlights. */
const STUD = mat(0x3f4142, { gloss: 0.3 }), LENS_W = glow(0x949ca4, 0.57), LENS_R = glow(0xa8362e, 0.57);
function stud(b: WorldBuilder, c: Spot, m: Mat): void {
  b.at(c.x, c.y + 0.004, c.z, c.h, () => { const w = 0.07, h = 0.026, f = 0.065, t = 0.028, q = 0.045; b.quad({ x: -w, y: h, z: t }, { x: w, y: h, z: t }, { x: w, y: h, z: -t }, { x: -w, y: h, z: -t }, STUD);
    for (const s of [1, -1]) { b.quad({ x: -s * w, y: 0, z: s * f }, { x: s * w, y: 0, z: s * f }, { x: s * w, y: h, z: s * t }, { x: -s * w, y: h, z: s * t }, STUD); b.quad({ x: -s * q, y: h * 0.26 + 0.003, z: s * (f - (f - t) * 0.2 + 0.003) }, { x: s * q, y: h * 0.26 + 0.003, z: s * (f - (f - t) * 0.2 + 0.003) }, { x: s * q, y: h * 0.88 + 0.003, z: s * (f - (f - t) * 0.84 + 0.003) }, { x: -s * q, y: h * 0.88 + 0.003, z: s * (f - (f - t) * 0.84 + 0.003) }, m); } });
}

/** Tall twin lamp on the central barrier. */
export function mast(b: WorldBuilder, pts: readonly RoadPt[], s: number, o: { h?: number; col?: number; reach?: number; power?: number } = {}): void {
  const q = spot(pts, s), h = o.h ?? 11.5, r = o.reach ?? 3.6, col = o.col ?? LEDW;
  b.at(q.x, q.y, q.z, q.h, () => {
    b.cyl(0, 0.4, 0, 0.17, h - 0.4, GALV, { seg: 8, r2: 0.08, cap: false });
    for (const k of [-1, 1]) { b.beam(0, h - 0.45, 0, k * r * 0.8, h + 0.2, 0, 0.1, GALV); b.box(k * r, h + 0.13, 0, 1.15, 0.1, 0.36, HEAD); b.box(k * r, h + 0.09, 0, 0.95, 0.045, 0.28, glow(col, 1), { bottom: true, skipTop: true }); b.lamp({ x: k * r, y: h, z: 0, color: col, intensity: (o.power ?? 1.05) * 1.32, radius: 27, halo: 2.7 }); }
  });
}

/** Sign bridge over the whole road. ahead = pictures for traffic along the line (right half), back = for the other way. */
export function gantry(b: WorldBuilder, kit: Kit, pts: readonly RoadPt[], s: number, hw: number, ahead: (AtlasRect | string)[], back: (AtlasRect | string)[] = [], hue: Mat = Tube.sodium): void {
  const q = spot(pts, s), W = hw + 1.5, H = 7.3, m = GALV;
  b.at(q.x, q.y, q.z, q.h, () => {
    for (const k of [-1, 1]) { const y = spot(pts, s, k * W).y - q.y; b.box(k * W, y - 0.6, 0, 0.55, H + 2 - y, 0.75, m, { solid: 'wall' }); b.box(k * W, y - 0.6, 0, 1.3, 1.4, 1.5, CONC, { bevel: 0.15 }); }
    for (const y of [H, H + 1.5]) for (const z of [-0.45, 0.45]) b.beam(-W, y, z, W, y, z, 0.17, m); const n = Math.round(W * 0.8); for (let i = 0; i < n; i++) { const x0 = -W + (2 * W * i) / n, x1 = -W + (2 * W * (i + 1)) / n, u = i % 2; for (const z of [-0.45, 0.45]) b.beam(x0, u ? H + 1.5 : H, z, x1, u ? H : H + 1.5, z, 0.1, m); }
    void hue;
    const row = (say: (AtlasRect | string)[], side: number): void => { const towns = guidePosts(b, q.x, q.y, q.z, side > 0 ? q.h : q.h + Math.PI, say.filter((t): t is string => typeof t === 'string')), list = [...towns.map((t) => t.town), ...say.filter((t) => !isTown(String(t)))]; list.forEach((r, i) => { const w = Math.min(9.4, (W - 2) / list.length - 0.4), h = w / 4.148, x = side * (1.4 + (i + 0.5) * ((W - 2) / list.length)), z = side * 0.75, a = side > 0 ? -w / 2 : w / 2; b.box(x, H + 0.75 - h / 2 - 0.1, side * 0.6, w + 0.24, h + 0.2, 0.14, Look.boardBack, { bottom: true });
      const t = isTown(String(r)) ? towns.find((q) => q.town === r) : null; if (t) guideBoard(b, kit, t.town, t.turn, x + a, x - a, H + 0.75 - h / 2, H + 0.75 + h / 2, z, side > 0 ? 1 : -1); else if (typeof r === 'string') { b.box(x, H + 0.75 - h / 2, side * 0.62, w, h, 0.16, mat(0x123a5c, { gloss: 0.3 }), { bottom: true }); kit.letters(r, x, H + 0.75 - h * 0.27, z, side > 0 ? Math.PI : 0, Math.min(h * 0.55, (w * 0.92) / (r.length * 0.88)), withMat(Tube.white, { glow: 0.5 }), { thick: 0.1 }); } else b.sign(x + a, z, x - a, z, H + 0.75 - h / 2, H + 0.75 + h / 2, Screen.guide, r);
      b.lamp({ x, y: H, z: side * 2.5, color: 0xe8ecff, intensity: 0.4, radius: 9 }); }); };
    // traffic along the line keeps right and sees the side that faces back (+z)
    row(ahead, 1); row(back, -1);
  });
}
/** A stretch of barrier that gives way: breakable rail, chevrons, warning lamps. side 1 = right. Leaves the solid parts to the caller's gaps. */
export function weakSpot(b: WorldBuilder, pts: readonly RoadPt[], s: number, w: number, side: 1 | -1, hw: number): void {
  const n = Math.max(2, Math.round(w / 2.6)); for (let i = 0; i < n; i++) place(b, i % 3 === 1 ? 'barrier' : 'fence_metal', pts, s - w / 2 + ((i + 0.5) * w) / n, side * (hw - 0.45), side > 0 ? -Math.PI / 2 : Math.PI / 2);
  for (const k of [-1, 1]) { place(b, 'sign_arrow', pts, s + k * (w / 2 + 1.4), side * (hw - 1.3), side > 0 ? 0.5 : -0.5); const q = spot(pts, s + k * (w / 2 + 0.2), side * (hw - 0.3)); b.box(q.x, q.y, q.z, 0.4, 1.35, 0.4, Look.hazard, { bevel: 0.05 }); b.box(q.x, q.y + 1.35, q.z, 0.26, 0.3, 0.26, Tube.amber); b.lamp({ x: q.x, y: q.y + 1.6, z: q.z, color: Neon.amber, intensity: 0.5, radius: 7, halo: 1.6, mode: 'blink', phase: k > 0 ? 0.5 : 0 }); }
}

/** A road through open country: asphalt, lines, reflector posts, and rails wherever the land falls away. Returns its line. */
export function countryRoad(b: WorldBuilder, pts: readonly RoadPt[], hw: number, o: { gapsL?: Range[]; gapsR?: Range[]; rails?: boolean; posts?: number; drop?: number; divider?: boolean } = {}): void {
  const L = lengthOf(pts), X = { lanesFwd: 1, lanesBack: 1, laneWidth: hw - 1.1, median: 0, dust: 0x8d7c66 }, id = Math.round(Math.abs(pts[0].x * 3 + pts[0].z * 7)); ribbon(b, pts, hw, COUNTRY, 0, false, X); wear(b, pts, hw, X, id, { cracks: 1.4 }); for (const side of [1, -1] as const) verge(b, pts, hw, side, id, STONES);
  for (const k of [-1, 1]) stripe(b, pts, k * (hw - 1.1), 0, L, 0.24, Look.paintWhite); if (o.divider !== false) for (let q = 1; q + 4 < L; q += 9) stripe(b, pts, 0, q, q + 4, 0.17, Look.paintYellow, 5);
  for (const side of [1, -1] as const) {
    const gaps = [...(side > 0 ? o.gapsR ?? [] : o.gapsL ?? [])], safe: Range[] = []; let from = -1; const drop = o.drop ?? 3;
    // stretches with level ground or a bank beside them need no rail
    for (let s = 0; s <= L; s += 4) { const c = spot(pts, s, side * (hw + 12)), e = spot(pts, s, side * hw), flat = b.groundY(c.x, c.z) > e.y - drop; if (flat && from < 0) from = s; if ((!flat || s + 4 > L) && from >= 0) { if (s - from > 9 || from === 0) safe.push([from, s + (s + 4 > L ? 4 : 0)]); from = -1; } }
    if (o.rails !== false) guardRail(b, pts, side * (hw + 0.35), [...gaps, ...safe]);
    for (let s = 5; s < L; s += o.posts ?? 13) { if (!within(s, safe) || within(s, gaps)) continue; const c = spot(pts, s, side * (hw + 0.7)); b.at(c.x, b.groundY(c.x, c.z), c.z, c.h, () => { b.box(0, -0.2, 0, 0.14, 1.25, 0.1, WHITE, { skipTop: true }); b.box(0, 0.76, 0, 0.17, 0.17, 0.13, side > 0 ? EYE_R : EYE_W); }); }
  }
}
const WHITE = mat(0xcfcec8, { gloss: 0.2 }), HEAD = mat(0x55595b, { layer: 35, m: 2, col2: 0x2e3032, gloss: 0.4 }), COUNTRY = withMat(Look.asphalt, { col: 0x525250, col2: 0x292827 });
/** Roadside gravel in the colour the land itself has beside a road (LAND in midnight.ts). */
export const STONES = mat(0x978a7b, { layer: 37, m: 3, col2: 0x6f614f, gloss: 0.04 });
