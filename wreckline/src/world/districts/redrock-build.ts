/** REDROCK, everything that stands on the land: rails, motel, petrol, quarry, the Bowl, the mine, giants, rocks, things to hit. */
import { gorge } from './secrets';
import type { V3 } from '../../core/types';
import { Rng } from '../../core/rng';
import { inset, mat, rect, rectAt, roundCorners, withMat, type Mat, type P2, type WorldBuilder } from '../builder';
import type { LaneGraph, RoadSegment } from '../lanes';
import { curbside, EDGE_LED, verge } from '../roads';
import { line, put } from './furniture';
import { Kit } from './kit';
import { Look, Neon, Pics, Screen, Shops, Skin, Tube } from './looks';
import { BILLBOARDS, GATES } from './redrock-data';
import { arc, at, bed, columns, ellipse, GAPS, GULLIES, MOTEL, noise, padY, WALLS, wallShape } from './redrock-land';
import { ARROYO, BOWL, HAUL, MINE, MINE_IN, RIVER, RK, roadLine, TRACKS, TRESTLE } from './redrock-roads';
import { guideRow } from './guide';
import { GALV, wbeam } from './ring-kit';

const PI = Math.PI;
/** Heading that looks along (dx, dz). */
const look = (dx: number, dz: number): number => Math.atan2(-dx, -dz);
const CREAM = mat(0xc9bfa8, { layer: 32, m: 3, col2: 0x8a7a64, gloss: 0.08 }), TEAL = mat(0x6d827c, { layer: 32, m: 3, col2: 0x4e5a54, gloss: 0.15 }), CORAL = mat(0x9c5140, { layer: 32, m: 3, col2: 0x6a3a2c, gloss: 0.2 }), DOORS = [0x7a3b30, 0x40605e, 0x8f7440, 0x4e4a4c].map((c) => mat(c, { layer: 32, m: 2, col2: 0x3a3430, gloss: 0.35 })), LIT = mat(0xffc27a, { kind: 7, glow: 0.2 });
const SWEPT = mat(0xb48a60, { layer: 37, m: 3, col2: 0x86603f, gloss: 0.04 }), FORE = withMat(Look.asphaltOld, { col: 0x64605a, col2: 0x34312d }), REFLECT = mat(0xffb052, { kind: 7, glow: 0.3 }), REFLECT_R = mat(0xff5040, { kind: 7, glow: 0.3 }), /** The lens on a post: amber on the right, white on the left. It answers the headlights; far away the eye that sits on it does (world/eyes.ts). */ LENS_A = mat(0xffa838, { kind: 7, glow: 0.52 }), LENS_W = mat(0xe6edf6, { kind: 7, glow: 0.5 }), DELIN = mat(0xc9c8c2, { gloss: 0.3 }), STEEL = mat(0xb4b6b6, { layer: 35, m: 4, col2: 0x54585a, kind: 4, gloss: 0.66 });
/** Weathered timber, the grain runs along u. */
const TIMBER = mat(0x8a7763, { layer: 16, m: 4, col2: 0x6f5f50, gloss: 0.08 }), TIMBERD = mat(0x6b5a4a, { layer: 16, m: 4, col2: 0x54463a, gloss: 0.08 }), PLATE = mat(0x5f564e, { kind: 4, gloss: 0.38 });
/** Fallen stone, two sizes of it in the picture. */
const RUBBLE = mat(0xa87b56, { layer: 37, m: 3.4, col2: 0x7a5c42, gloss: 0.04 });
/** Square timber: base at y, w along x, h up, d along z, grain along its longest side. */
function log(b: WorldBuilder, x: number, y: number, z: number, w: number, h: number, d: number, m: Mat = TIMBER, solid = false): void {
  if (h >= w && h >= d) b.beam(x, y, z, x, y + h, z, w, m, d); else if (w >= d) b.beam(x - w / 2, y + h / 2, z, x + w / 2, y + h / 2, z, d, m, h, true); else b.beam(x, y + h / 2, z - d / 2, x, y + h / 2, z + d / 2, w, m, h, true);
  if (solid) b.solid(x, y + h / 2, z, w / 2, h / 2, d / 2, 'wall');
}
/** Board of upright planks, seen from both sides, with a frame. */
function planks(b: WorldBuilder, x: number, y: number, z: number, w: number, h: number, d: number): void { b.box(x, y, z, w, h, d, TIMBERD, { bottom: true }); for (const k of [-1, 1]) log(b, x + k * (w / 2), y - 0.12, z, 0.16, h + 0.24, d + 0.1); }

export function furnish(b: WorldBuilder, g: LaneGraph, kit: Kit, r: Rng): void {
  const slopes = GAPS.filter((q) => q.id !== 'quarry').map((q) => ({ x: q.x0, wide: q.id === 'west' ? [15, 5] as const : [15, 15] as const, rows: scree(b, q.x0, q.x1, g) })); // slopes of rubble under the gaps catch a car and roll it onto the canyon floor
  roadsides(b, g, kit, r); motel(b, kit, r); petrol(b, kit); railway(b, kit); quarry(b, kit, r); bowl(b, kit, r); gorge(b, kit); mine(b, kit); giants(b, kit); rocks(b, g, r); arroyo(b, kit); lookout(b, kit); racing(b, g, r); for (const q of slopes) flanks(b, q.rows, q.x, q.wide); fallen(b, g);
}

// ================================================================== beside the roads
/** Steel guard rail along a line at `off` metres to the right, between two distances. */
function rail(b: WorldBuilder, l: readonly V3[], off: number, s0: number, s1: number): void {
  const n = Math.max(1, Math.round((s1 - s0) / 7)), P: V3[] = []; for (let i = 0; i <= n; i++) { const a = at(l, s0 + ((s1 - s0) * i) / n), x = a.x - a.dz * off, z = a.z + a.dx * off; P.push({ x, y: Math.max(a.y - 0.05, b.groundY(x, z)), z }); }
  for (let i = 0; i < n; i++) {
    const a = P[i], c = P[i + 1], len = Math.hypot(c.x - a.x, c.z - a.z) || 1, h = look(c.x - a.x, c.z - a.z), k = off > 0 ? 1 : -1, sx = (k * (c.z - a.z)) / len, sz = (-k * (c.x - a.x)) / len; b.chunkAt((a.x + c.x) / 2, (a.z + c.z) / 2); wbeam(b, a, c, sx, sz, i * 7); // (sx, sz) points at the road
    b.det(() => { for (const t of [0, 0.5]) b.at(a.x + (c.x - a.x) * t - sx * 0.09, a.y + (c.y - a.y) * t, a.z + (c.z - a.z) * t - sz * 0.09, h, () => b.box(0, -0.4, 0, 0.13, 1.24, 0.1, GALV, { skipTop: true })); });
    if (i % 2 === 0) b.at(a.x + sx * 0.03, a.y, a.z + sz * 0.03, h, () => { const m = off > 0 ? REFLECT : REFLECT_R; b.wall(0.05, -0.03, -0.05, -0.03, 0.9, 1.0, m); b.wall(-0.05, 0.03, 0.05, 0.03, 0.9, 1.0, m); });
    b.at((a.x + c.x) / 2, (a.y + c.y) / 2, (a.z + c.z) / 2, h, () => b.solid(0, 0.55, 0, 0.12, 0.6, len / 2 + 0.05, 'metal'), Math.asin(Math.max(-1, Math.min(1, (c.y - a.y) / (len || 1)))));
  }
}
function roadsides(b: WorldBuilder, g: LaneGraph, kit: Kit, r: Rng): void {
  // reflectors on both edges of every road: at speed they draw the bends before the headlights do
  for (const s of g.segments) if (s.road.startsWith('rk_')) for (const side of [1, -1] as const) curbside(s, side, 14, 0.7, (x, z, h) => { const y = b.groundY(x, z); b.at(x, y, z, h + PI / 2, () => { const m = side > 0 ? LENS_A : LENS_W; b.box(0, -0.2, 0, 0.1, 1.05, 0.06, DELIN, { skipTop: true }); b.wall(0.045, -0.035, -0.045, -0.035, 0.6, 0.78, m); b.wall(-0.045, 0.035, 0.045, 0.035, 0.6, 0.78, m); }); }, 5, 3);
  const seg = (id: string): RoadSegment[] => g.segments.filter((s) => s.road === id), clear = (x: number, z: number) => b.isClear(x, z, 2);
  for (const [x, z, w, d] of [[84, -640, 70, 70], [62, -600, 40, 30], [-120, -626, 40, 40], [-388, -580, 30, 60], [560, -575, 40, 30], [-306, -596, 24, 30], [494, -553, 30, 20]] as const) b.clearZone(rect(x - w / 2, z - d / 2, x + w / 2, z + d / 2));
  // lonely lamps: close together at junctions, far apart in between
  for (const [id, gap, start] of [['rk_canyon', 58, 14], ['rk_cliff', 84, 20], ['rk_arroyo', 62, 20], ['rk_notch', 44, 16], ['rk_quarry', 52, 14]] as const) { let k = 0; for (const s of seg(id)) for (const side of [1, -1] as const) curbside(s, side, gap * 2, 2.1, (x, z, h) => { if (clear(x, z)) put(b, 'lamp', x, z, h); k++; }, side > 0 ? start : start + gap, 8); void k; }
  // cliff road: rail on the canyon side, open at the gaps
  const c = roadLine(g, 'rk_cliff'), S = arc(c), total = S[S.length - 1], sx = (x: number): number => { let q = 0; for (let i = 1; i < c.length; i++) if ((c[i - 1].x - x) * (c[i].x - x) <= 0 && c[i].x > -640 && c[i].x < 690) { q = S[i - 1] + (S[i] - S[i - 1]) * Math.abs((x - c[i - 1].x) / (c[i].x - c[i - 1].x || 1)); break; } return q; };
  const open = GAPS.map((q) => [sx(q.x0), sx(q.x1)] as const); let from = 34; for (const [a, d] of [...open, [sx(398), sx(424)] as const].sort((p, q) => p[0] - q[0])) { rail(b, c, 9.6, from, a); from = d; } const qs = total - 212; rail(b, c, 9.6, from, qs + 22); rail(b, c, 9.6, qs + 116, total - 16); rail(b, c, -9.6, total - 170, total - 16); rail(b, c, -9.6, 34, 352);
  // rails and arrows on the outside of the two fastest bends of Canyon Road
  { const k = roadLine(g, 'rk_canyon'); for (const [s0, s1] of [[318, 424], [1262, 1384]] as const) { rail(b, k, -12.4, s0, s1); for (let q = s0 + 12; q < s1 - 6; q += 18) { const a = at(k, q), x = a.x + a.dz * 14, z = a.z - a.dx * 14; put(b, 'sign_arrow', x, z, look(a.dx, a.dz) + PI); } } }
  open.forEach(([a, d], i) => { // the gap says what it is
    const m = at(c, (a + d) / 2), h = look(m.dx, m.dz), nx = -m.dz, nz = m.dx; for (const [q, sg] of [[a, 1], [d, -1]] as const) { const p = at(c, q + sg * 1.4); put(b, 'sign_arrow', p.x + nx * 9.8, p.z + nz * 9.8, h + (sg > 0 ? PI : 0)); const e = at(c, q - sg * 2); b.at(e.x + nx * 9.8, e.y, e.z + nz * 9.8, h, () => { b.beam(0, 0.7, 0, 1.3, 0.12, sg * -2.4, 0.09, GALV, 0.3); b.lamp({ x: 0, y: 1.4, z: 0, color: Neon.red, intensity: 0.5, radius: 9, halo: 1.6, mode: 'blink', phase: i * 0.3 }); }); }
    for (let k = 0; k < 7; k++) { const p = at(c, a + 4 + ((d - a - 8) * k) / 6); put(b, k % 3 === 1 ? 'fence_wood' : 'barrier', p.x + nx * 10.2, p.z + nz * 10.2, h + PI / 2); }
    const w = at(c, a - 26); b.at(w.x + nx * 12.5, b.groundY(w.x + nx * 12.5, w.z + nz * 12.5), w.z + nz * 12.5, look(w.dx, w.dz) + PI, () => { for (const x of [-3.4, 3.4]) { log(b, x, 0, 0, 0.3, 5.4, 0.3); b.solid(x, 2.7, 0, 0.15, 2.7, 0.15, 'metal'); } b.box(0, 2.6, 0, 8.4, 2.8, 0.2, TIMBERD, { bottom: true }); kit.letters(['SHORT CUT', 'NO RAIL', 'QUARRY'][i], 0, 4.15, -0.2, 0, 0.9, Tube.amber); kit.letters(['VERY SHORT', 'NO REFUNDS', 'DOWN THERE'][i], 0, 2.95, -0.2, 0, 0.62, Tube.warm); b.lamp({ x: 0, y: 3, z: -2, color: Neon.amber, intensity: 0.7, radius: 9, halo: 0 }); });
  });
  // guide signs where districts meet
  for (const [id, s, pics] of [['rk_canyon', 70, ['REDROCK']], ['rk_canyon', 1470, ['GLASSHOUSE', 'CANDY']], ['rk_notch', 40, ['REDROCK']], ['rk_cliff', 1850, ['REDROCK']]] as const) { const l = roadLine(g, id), p = at(l, s), hw = id === 'rk_cliff' ? 8.5 : 11; gantry(b, kit, p.x, p.y, p.z, hw * 2 + 4, look(p.dx, p.dz) + (id === 'rk_cliff' ? 0 : PI), pics); }
  void r;
}
function gantry(b: WorldBuilder, kit: Kit, x: number, y: number, z: number, w: number, heading: number, names: readonly string[]): void {
  b.at(x, y, z, heading, () => { for (const s of [-1, 1]) { b.box(s * w / 2, -0.6, 0, 0.36, 8, 0.36, GALV, {}); b.solid(s * w / 2, 3.4, 0, 0.25, 4, 0.25, 'wall'); } for (const k of [6.4, 7.3]) b.beam(-w / 2, k, 0, w / 2, k, 0, 0.18, GALV); guideRow(b, kit, x, y, z, heading, w, names, 6.9, 9); b.lamp({ x: 0, y: 6, z: -2, color: 0xdfe8ff, intensity: 0.5, radius: 13, halo: 0 }); });
}

// ================================================================== the Tumbledown Motel and the diner
/** Upper half of the big windows in the picture of flats (layer 8): left edge and top in its 512 dots. Curtains, blinds, a lamp here and there. */
const PANES: readonly (readonly [number, number])[] = [[41, 23], [138, 23], [297, 23], [392, 23], [8, 152], [170, 152], [266, 152], [426, 152], [41, 280], [138, 280], [392, 280], [266, 408]];
const PLINTH = mat(0x7d7364, { layer: 3, m: 4, col2: 0x4e473d, gloss: 0.1 }), EAVES = mat(0x5a5148, { layer: 32, m: 3, col2: 0x3a342e, gloss: 0.1 }), AIRCON = mat(0x9a9a92, { layer: 32, m: 1.5, col2: 0x6a6660, gloss: 0.3 });
/** Block of `n` rooms on two floors, doors towards -Z of `heading`. */
function rooms(b: WorldBuilder, x: number, z: number, heading: number, n: number, seed: number): void {
  const W = 4.4, L = n * W, y0 = Math.min(...[-1, 1].map((s) => b.groundY(x + Math.cos(heading) * s * L / 2, z - Math.sin(heading) * s * L / 2))) - 0.1;
  b.at(x, y0, z, heading, () => {
    b.box(0, -0.6, 4, L, 7.2, 8, CREAM, { skipTop: true, aoBase: 0.6, solid: 'wall' }); b.wall(L / 2, -0.012, -L / 2, -0.012, 0, 0.5, PLINTH, 0, 0.5, 0.8); b.box(0, 6.6, 2.4, L + 1.6, 0.3, 13, EAVES, { bottom: true }); b.box(0, 6.9, 2.4, L + 1.2, 0.28, 12.6, CORAL, { top: Look.roof }); b.box(0, 3.25, -1.1, L, 0.22, 2.2, Look.concrete, { bottom: true }); b.solid(0, 3.3, -1.1, L / 2, 0.15, 1.1, 'concrete');
    b.wall(L / 2 + 0.8, -4.13, -L / 2 - 0.8, -4.13, 6.6, 6.68, Tube.red);
    for (let i = 0; i <= n; i += 2) b.box(L / 2 - i * W, 0, -2.0, 0.12, 6.6, 0.12, Look.metal, { skipTop: true });
    for (let f = 0; f < 2; f++) for (let i = 0; i < n; i++) {
      const c = L / 2 - (i + 0.5) * W, y = f * 3.35 + 0.05, k = (i * 7 + f * 5 + seed) % 11, [px, py] = PANES[(i * 5 + f * 3 + seed) % PANES.length]; b.wall(c + 1.75, -0.03, c + 0.85, -0.03, y, y + 2.15, DOORS[(i + f + seed) % 4]);
      b.sign(c + 0.4, -0.05, c - 1.75, -0.05, y + 0.75, y + 2.15, Skin.flats(0xb0a698, 0x3a3f42, 0.62, k), [px / 512, 1 - (py + 53) / 512, (px + 79) / 512, 1 - py / 512]);
      b.det(() => { b.wall(c + 1.83, -0.02, c + 0.77, -0.02, y, y + 2.23, Look.frame); b.box(c - 0.7, y + 0.12, -0.2, 0.9, 0.46, 0.4, AIRCON, { bottom: true }); b.box(c + 0.62, y + 1.9, -0.1, 0.14, 0.2, 0.14, Tube.warm, { bottom: true }); });
      if (f === 0 && i % 3 === 1) b.lamp({ x: c, y: 2.4, z: -1.6, color: 0xffc890, intensity: 0.8, radius: 8.5 });
    }
    b.det(() => { for (const k of [0.6, 1.1]) b.beam(-L / 2, 3.35 + k, -2.15, L / 2, 3.35 + k, -2.15, 0.05, Look.metal); for (let i = 0; i <= n * 2; i++) b.beam(-L / 2 + (i * W) / 2, 3.35, -2.15, -L / 2 + (i * W) / 2, 4.45, -2.15, 0.04, Look.metal); });
    for (const s of [-1, 1]) for (let i = 0; i < 9; i++) b.box(s * (L / 2 + 0.9), i * 0.37, -2.4 + i * 0.36, 1.5, 0.14, 0.4, Look.concrete, { bottom: true });
  });
}
function motel(b: WorldBuilder, kit: Kit, r: Rng): void {
  rooms(b, 178, -673, PI, 15, 2); rooms(b, 241, -640, PI / 2 + 0.12, 8, 5); const G = (x: number, z: number) => b.groundY(x, z);
  // name on the roof, and the big sign by the road
  b.at(178, G(178, -670) + 7.4, -667.2, PI, () => { kit.letters('TUMBLEDOWN MOTEL', 0, 1.0, 0, 0, 2.5, Tube.red, { frame: true, thick: 0.17 }); b.lamp({ x: 0, y: 1, z: -5, color: Neon.red, intensity: 1.3, radius: 26, halo: 0 }); });
  { const x = 116, z = -603, y = G(x, z), h = PI / 2 + 0.12; b.model('rr_motelsign', x, y, z, h); b.at(x, y, z, h, () => { for (const s of [0, PI]) { b.at(0, 0, 0, s, () => { kit.letters('TUMBLEDOWN', 0.1, 7.55, -0.5, 0, 1.25, Tube.warm, { thick: 0.13 }); kit.letters('MOTEL', 0.1, 5.95, -0.5, 0, 1.15, Tube.amber, { thick: 0.13 }); kit.letters('VACANCY', s ? -1.2 : 1.2, 3.75, -0.42, 0, 0.72, Tube.green, { thick: 0.09 }); }); kit.letters('SLEEP HARD', s ? 0.2 : -0.2, 11.3, s ? 0.45 : -0.45, s, 1.1, Tube.warm, { thick: 0.12 }); } b.solid(-3.2, 4, 0, 0.35, 4.6, 0.35, 'wall'); b.solid(2.6, 6, 0, 0.35, 7, 0.35, 'wall'); b.lamp({ x: 0, y: 5, z: -3, color: Neon.red, intensity: 0.95, radius: 22, halo: 0 }); b.lamp({ x: 0, y: 5, z: 3, color: Neon.amber, intensity: 0.95, radius: 22, halo: 0 }); }); }
  // the court: bays, an empty pool, palms that gave up
  b.at(178, 0, -640, 0, () => { const y = (x: number, z: number) => b.groundY(178 + x, -640 + z) + 0.05; for (let i = 0; i < 14; i++) { const x = -28 + i * 4.3; b.quad({ x: x + 0.07, y: y(x, -14), z: -14 }, { x: x - 0.07, y: y(x, -14), z: -14 }, { x: x - 0.07, y: y(x, -19), z: -19 }, { x: x + 0.07, y: y(x, -19), z: -19 }, Look.paintWhite, 0, 0, 0.02, 0.6); } });
  pool(b, 182, -634); for (const [t, x, z, h] of [['vending_machine', 142, -667.4, PI], ['vending_machine', 143.6, -667.4, PI], ['kiosk', 132, -664, PI - 0.4], ['planter', 214, -664, 0], ['planter', 206, -664, 0], ['table_umbrella', 170, -628, 0], ['table_umbrella', 194, -627, 1], ['table_umbrella', 197, -640, 2], ['cafe_chair', 171.8, -628, 1], ['cafe_chair', 168.4, -627, 4], ['cafe_chair', 195.6, -625.6, 2], ['cafe_chair', 198.6, -638.6, 0.4], ['neon_sign_post', 134, -618, 0.4], ['neon_sign_post', 226, -606, -0.6], ['phonebox', 130, -667, PI], ['bench', 160, -664.5, PI], ['bench', 190, -664.5, PI], ['palm', 156, -634, 0], ['palm', 207, -632, 1], ['palm', 130, -628, 2], ['palm', 224, -616, 3], ['statue', 212, -616, 0.4]] as const) put(b, t, x, z, h);
  line(b, 'planter', 150, -602, 214, -600, 9, PI, { skip: (i) => i === 3 || i === 4 }); line(b, 'fence_wood', 224, -604, 244, -612, 2.6, -0.4);
  diner(b, kit, 150, -613); void r;
}
/** The pool was emptied in the name of safety. Now it is a jump. */
function pool(b: WorldBuilder, x: number, z: number): void {
  const y = Math.max(...[[-9, 0], [9, 0]].map(([a, c]) => b.groundY(x + a, z + c))) + 0.06, h = 0.75, f = roundCorners(rect(x - 9, z - 5, x + 9, z + 5), 2.5, 3), o = inset(f, -1.6), n = f.length; b.chunkAt(x, z);
  for (let i = 0; i < n; i++) { const k = (i + 1) % n; b.quad({ x: o[i][0], y: y - 0.3, z: o[i][1] }, { x: o[k][0], y: y - 0.3, z: o[k][1] }, { x: f[k][0], y: y + h, z: f[k][1] }, { x: f[i][0], y: y + h, z: f[i][1] }, Look.concrete, 0, 0, 1, 0.4, 0.7, 1); } b.flat(f, y + h, mat(0x7fa3a2, { layer: 23, m: 4, col2: 0x4f7476, gloss: 0.4 })); b.neonBand(f, y + h - 0.1, mat(0xc9c4b6, { layer: 34, m: 2, col2: 0x7a7468, gloss: 0.3 }), 0.24, 0.03);
  b.hull([...o.map(([a, c]) => ({ x: a, y: y - 0.4, z: c })), ...f.map(([a, c]) => ({ x: a, y: y + h, z: c }))], 'concrete'); b.ground(f, y + h, true); b.lamp({ x, y: y + 1.6, z, color: 0xffe2bd, intensity: 0.7, radius: 15, halo: 0 });
}
function diner(b: WorldBuilder, kit: Kit, x: number, z: number): void {
  const y = b.groundY(x, z) - 0.1, chrome = Look.chrome; b.at(x, y, z, PI - 0.02, () => { // front (-Z) looks south at the road
    const f = roundCorners(rect(-13, -4.4, 13, 4.4), 3.2, 5), inn = inset(f, 0.08); b.extrude(f, -0.5, 1.1, withMat(CORAL, { gloss: 0.55 }), { top: null, aoBase: 0.5 }); b.extrude(inn, 1.1, 2.9, withMat(Look.glass, { col: 0x2a3238 }), { top: null }); b.extrude(f, 2.9, 4.1, STEEL, { top: Look.roof }); for (const h of [0.1, 0.22, 0.34, 1.04]) b.neonBand(f, h, chrome, 0.06, 0.04); b.neonBand(f, 3.02, Tube.red, 0.07, 0.1); b.neonBand(f, 4.02, chrome, 0.12, 0.08);
    for (const z of [-4.42, 4.42]) for (let i = 0; i < 5; i++) { const l = 9.7 - i * 3.88, q = l - 3.88, k = z < 0 ? 1 : -1; b.sign(k * l, z, k * q, z, 1.12, 2.88, Shops.mat(0, 0x8a8d8e, 0x8c4a34), [0.07, 0.1, 0.93, 0.7]); } // the noodle bar next door sold them its interior
    b.det(() => { for (let i = 0; i < 6; i++) for (const z of [-4.44, 4.44]) b.box(-9.7 + i * 3.88, 1.1, z, 0.12, 1.8, 0.1, chrome); b.box(0, 0, -4.7, 1.8, 2.8, 0.5, chrome); b.wall(0.7, -4.97, -0.7, -4.97, 0.2, 2.5, LIT); for (let i = -4; i <= 4; i++) if (i) b.cyl(i * 2.6, 0.1, -3, 0.34, 0.75, CORAL, { seg: 8 }); });
    kit.letters('EGGS & REGRETS', 0, 5.1, -3.2, 0, 1.7, Tube.red, { frame: true }); b.box(9.4, 4.1, 0, 0.3, 5.4, 2.6, Look.metalDark); b.sign(9.62, 1.2, 9.62, -1.2, 4.7, 5.9, Screen.sign, Pics.half[4 - 1]); b.sign(9.18, -1.2, 9.18, 1.2, 4.7, 5.9, Screen.sign, Pics.half[1]);
    b.lamp({ x: 0, y: 3, z: -7, color: 0xffc090, intensity: 1.3, radius: 17, halo: 0 }); b.lamp({ x: -9, y: 3, z: -6, color: Neon.amber, intensity: 1, radius: 12, halo: 0 }); b.lamp({ x: 0, y: 3, z: 7, color: 0xffb870, intensity: 0.9, radius: 13, halo: 0 }); b.solidPoly(rect(-13, -4.4, 13, 4.4), -0.4, 4.2, 'wall');
  });
  line(b, 'shop_window', x - 10, z + 5.3, x + 10, z + 5.3, 5, PI, { skip: (i) => i === 2 }); for (const [t, a, c, h] of [['table_umbrella', -9, 8.6, 0], ['table_umbrella', 9, 8.8, 0], ['cafe_chair', -7.4, 8.8, 1], ['cafe_chair', 7.4, 9, 2], ['newsbox', 3.4, 6.4, PI], ['bin', -3.4, 6.4, PI], ['dumpster', -8, -6.4, 0], ['dumpster', 6, -6.6, 0.2], ['generator', 11, -6.8, 0]] as const) put(b, t, x + a, z + c, h);
}

// ================================================================== Last Gasp, the petrol station. In line with the Notch, so you see it from the ring
export const GASP = { x: 82, z: -641, h: -0.36 } as const;
const CANOPY = mat(0xc4c0b4, { layer: 35, m: 4, col2: 0x8a857a, gloss: 0.4 }), SOFFIT = mat(0xb0ada4, { layer: 35, m: 4, col2: 0x6f6c65, gloss: 0.35 });
function petrol(b: WorldBuilder, kit: Kit): void {
  const { x, z, h } = GASP, y = b.groundY(x, z), G = (a: number, c: number): V3 => { const w = { x: x + Math.cos(h) * a + Math.sin(h) * c, z: z - Math.sin(h) * a + Math.cos(h) * c }; return { x: w.x, y: b.groundY(w.x, w.z), z: w.z }; };
  // forecourt slab: drawn just above the land, which stays the thing you drive on
  { const cs: P2[] = ([[-19, 22], [21, 22], [24, -13], [-17, -13]] as const).map(([a, c]) => { const p = G(a, c); return [p.x, p.z] as P2; }); b.chunkAt(x, z); const n = 8; for (let i = 0; i < n; i++) { const L: V3[] = [], R: V3[] = []; for (let k = 0; k <= n; k++) for (const [arr, q] of [[L, i / n], [R, (i + 1) / n]] as const) { const s = k / n, u = q, a: P2 = [(cs[0][0] * (1 - u) + cs[1][0] * u) * (1 - s) + (cs[3][0] * (1 - u) + cs[2][0] * u) * s, (cs[0][1] * (1 - u) + cs[1][1] * u) * (1 - s) + (cs[3][1] * (1 - u) + cs[2][1] * u) * s]; arr.push({ x: a[0], y: b.groundY(a[0], a[1]) + 0.05, z: a[1] }); } b.strip(L, R, FORE); }
    cs.forEach((p, i) => { const q = cs[(i + 1) % 4], m = Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / 5), l = Array.from({ length: m + 1 }, (_, k) => { const a = p[0] + ((q[0] - p[0]) * k) / m, c = p[1] + ((q[1] - p[1]) * k) / m; return { x: a, y: b.groundY(a, c) + 0.05, z: c }; }), out = (q[0] - p[0]) * (z - p[1]) - (q[1] - p[1]) * (x - p[0]) > 0 ? -1 : 1; verge(b, l, 0.1, out, 40 + i, SWEPT, { out: 1.5, drop: 0.08 }); }); } // sand has blown over its edges
  b.at(x, y, z, h, () => {
    b.box(0, 5.3, 0, 25, 1.1, 13.6, CANOPY, { top: Look.roof }); b.quad({ x: 12.45, y: 5.3, z: 6.75 }, { x: -12.45, y: 5.3, z: 6.75 }, { x: -12.45, y: 5.3, z: -6.75 }, { x: 12.45, y: 5.3, z: -6.75 }, SOFFIT, 0, 0, 6.2, 3.4); b.box(0, 5.62, 0, 25.12, 0.34, 13.72, CORAL, { skipTop: true }); b.neonBand([[-12.5, 6.8], [12.5, 6.8], [12.5, -6.8], [-12.5, -6.8]], 5.36, Tube.warm, 0.05, 0.07);
    for (const a of [-8, 8]) for (const c of [-3.6, 3.6]) { b.box(a, -0.4, c, 0.42, 5.8, 0.42, CANOPY, { skipTop: true }); b.solid(a, 2.5, c, 0.275, 2.9, 0.275, 'wall'); b.det(() => b.box(a, 0, c, 0.5, 1, 0.5, GALV, { skipTop: true })); }
    for (const a of [-9.5, -3.2, 3.2, 9.5]) for (const c of [-3.4, 3.4]) b.quad({ x: a + 0.8, y: 5.27, z: c + 0.35 }, { x: a - 0.8, y: 5.27, z: c + 0.35 }, { x: a - 0.8, y: 5.27, z: c - 0.35 }, { x: a + 0.8, y: 5.27, z: c - 0.35 }, Tube.white); for (const a of [-8, 8]) b.lamp({ x: a, y: 4.6, z: 0, color: 0xfff0dc, intensity: 0.85, radius: 13, halo: 0 });
    kit.letters('LAST GASP', -5.4, 6.8, 6.9, PI, 2, Tube.amber, { frame: true, thick: 0.15 }); kit.letters('FUEL', 8, 6.8, 6.9, PI, 1.5, Tube.red, { thick: 0.13 }); b.lamp({ x: 0, y: 5, z: 10, color: Neon.amber, intensity: 1.4, radius: 18, halo: 0 });
    for (const a of [-8, 8]) b.box(a, -0.3, 0, 1.6, 0.46, 9.4, Look.kerb, { bevel: 0.1 });
  });
  for (const a of [-8, 8]) for (const c of [-1.9, 1.9]) { const p = G(a, c); put(b, 'gas_pump', p.x, p.z, h + PI / 2, { y: p.y + 0.16 }); }
  // the shop behind it
  { const s = G(3, -20), sy = s.y - 0.1; b.at(s.x, sy, s.z, h + PI, () => { b.box(0, -0.5, 3, 20, 4.6, 7, TEAL, { solid: 'wall', top: Look.roof, aoBase: 0.5 }); kit.shops([10, -0.62], [-10, -0.62], { h: 3.9, tone: TEAL, neon: 'red', signs: false }); b.box(0, 4.1, -0.4, 20.6, 0.5, 1.2, CREAM, { bottom: true }); kit.letters('FUEL & FRIENDSHIP', 0, 4.9, -0.6, 0, 1.2, Tube.warm, { thick: 0.1, frame: true }); }); }
  towerLight(b, 126, -652);
  for (const [t, a, c, q] of [['vending_machine', 11.5, -15.2, PI], ['tyre_stack', -12.5, -8, 0], ['tyre_stack', -13.6, -7.2, 0], ['barrel', -13, -4.6, 0], ['barrel', -13.6, -3.2, 0], ['barrel', -12.4, -2.4, 0], ['barrel', 13.8, -6, 0], ['barrel', 14.4, -4.6, 0], ['crate', 13.5, -9, 0.3], ['bin', -3.2, -3, 0], ['bin', 3.2, 3, 0], ['newsbox', 6, -15, PI], ['generator', -14.5, -11, 0.4], ['billboard_small', 21, 14, -2.6], ['neon_sign_post', -17, 16, 0.4], ['cone', -4, 13, 0], ['cone', 4, 13, 0], ['barrel', 17, 0, 0], ['barrel', 18, 1.4, 0], ['generator', 21, -3, 1]] as const) { const p = G(a, c); put(b, t, p.x, p.z, h + q); }
}

/** Light on the water tower: it has to be seen from the ring. */
function towerLight(b: WorldBuilder, x: number, z: number): void { for (const [dx, dz, c] of [[-9, 6, 0xffb070], [9, 6, 0xff5a48], [0, -9, 0xffb070]] as const) { b.lamp({ x: x + dx, y: b.groundY(x, z) + 4, z: z + dz, color: c, intensity: 1.15, radius: 17, halo: 0 }); } put(b, 'floodlight', x - 10, z + 9, 2.3); put(b, 'floodlight', x + 10, z + 8, -2.3); }

const DARKROCK = mat(0x5a4434, { layer: 13, m: 8, col2: 0x7a5c44, gloss: 0.05 });
// ================================================================== the railway: portals in both cliffs. Bridge and train belong to the set piece
function railway(b: WorldBuilder, kit: Kit): void {
  const { x, y } = TRESTLE, far: [number, number, number, number, number][] = []; for (const [z, h] of [[-566, 0], [-662, PI]] as const) b.at(x, y, z, h, () => { // front = -Z, looks at the canyon
    b.solid(0, 0.8, 6, 7.5, 4.2, 6.5, 'wall'); b.solid(0, 7, 6.4, 8.5, 2.4, 7, 'wall'); for (const [mx, my, mz, h, k] of [[-10.2, -5.4, 5.6, 0.4, 1.75], [10.4, -5.6, 5.2, 2.7, 1.7], [0.6, 6.4, 6.4, 1.5, 1.55], [-6.5, 5.4, 8.4, 3.9, 1.3], [7, 5.2, 8.2, 5.1, 1.35], [0, -9.4, 7.5, 0.9, 1.7]] as const) { const p = b.world(mx, my, mz); far.push([p.x, p.y, p.z, h + (z > -600 ? 0 : PI), k]); } // living rock round the bore: boulders grown into the cliff
    b.box(0, -0.6, 3.4, 10.4, 7, 5.6, DARKROCK, { skipBack: true, skipTop: true }); b.wall(5.2, -0.53, -5.2, -0.53, -0.6, 6.4, Look.black); for (const s of [-1, 1]) { log(b, s * 5.7, -1, -0.7, 1.0, 8, 0.8); b.beam(s * 5.3, 4.2, -0.7, s * 3, 6.5, -0.7, 0.5, TIMBERD); b.det(() => b.box(s * 5.7, 6.0, -1.12, 1.1, 0.8, 0.06, PLATE, {})); } log(b, 0, 6.4, -0.7, 13, 1.1, 0.9); b.box(0, -1.9, -2.5, 9.4, 0.7, 5, TIMBERD, { bottom: true }); for (const s of [-3.6, 0, 3.6]) b.beam(s, -1.9, -4.6, s * 0.9, -7.5, 1.5, 0.45, TIMBERD);
    b.box(0, 7.0, -1.2, 0.5, 0.5, 0.3, Tube.red, { bottom: true }); b.lamp({ x: 0, y: 6, z: -3, color: Neon.red, intensity: 0.6, radius: 12, halo: 3 });
  }); for (const [px, py, pz, h, k] of far) b.model('rr_boulder_c', px, py, pz, h, { scale: k });
  { const p = { x: -92, z: -648 }, gy = b.groundY(p.x, p.z); b.at(p.x, gy, p.z, look(0.98, 0.1) + PI, () => { for (const s of [-2.6, 2.6]) log(b, s, 0, 0, 0.3, 4.6, 0.3); b.box(0, 2.2, 0, 7, 2.6, 0.2, TIMBERD, { bottom: true }); kit.letters('REDROCK & BACK', 0, 3.7, -0.2, 0, 0.72, Tube.amber, { thick: 0.08 }); kit.letters('LOW BRIDGE SOON', 0, 2.55, -0.2, 0, 0.62, Tube.red, { thick: 0.08 }); b.lamp({ x: 0, y: 3, z: -2, color: Neon.amber, intensity: 0.6, radius: 9, halo: 0 }); }); }
  // floodlights on the legs, so the bridge reads from both ends of the canyon
  for (const [dx, z] of [[-17, -607], [17, -607], [-17, -645], [17, -645]] as const) { put(b, 'floodlight', x + dx, z, look(-dx, 0)); b.lamp({ x: x + dx * 0.5, y: b.groundY(x, z) + 14, z, color: 0xffc890, intensity: 0.5, radius: 22, halo: 0 }); }
}

// ================================================================== quarry
function quarry(b: WorldBuilder, kit: Kit, r: Rng): void {
  const Y = (x: number, z: number) => b.groundY(x, z);
  b.model('rr_crusher', 480, Y(480, -500) - 0.1, -500, -PI / 2); b.solid(480, Y(480, -500) + 5, -500, 3.4, 5, 3.2, 'wall'); b.at(480, Y(480, -475), -475, 0, () => b.hull([...Array.from({ length: 8 }, (_, i) => ({ x: Math.cos(i * PI / 4) * 8.4, y: -0.2, z: Math.sin(i * PI / 4) * 8.4 })), { x: 0, y: 8, z: 0 }], 'dirt'));
  b.model('rr_digger', 606, Y(606, -617), -617, PI - 0.5); b.at(606, Y(606, -617), -617, PI - 0.5, () => b.solid(0, 3, 1, 3.4, 3, 4.2, 'metal'));
  // the kiln at the foot of the chimney
  b.at(511, Y(511, -591) - 0.3, -591, -0.75 + PI, () => { b.box(0, 0, 0, 13, 6, 9, Look.brickDark, { solid: 'wall', top: Look.roof, aoBase: 0.4 }); for (const x of [-3.6, 0, 3.6]) { b.wall(x - 0.9, 4.53, x + 0.9, 4.53, 0.4, 2.8, mat(0xff7a30, { kind: 7, glow: 0.3 })); } b.lamp({ x: 0, y: 2.4, z: 7, color: 0xff7a30, intensity: 1.3, radius: 14, halo: 0, mode: 'flicker' }); kit.letters('GRAVITAS GRAVEL', 0, 6.8, 4.2, PI, 1.35, Tube.amber, { frame: true, thick: 0.11 }); });
  for (const [dx, dz] of [[-5, 5], [5, 4]] as const) b.lamp({ x: 528 + dx, y: Y(528, -579) + 3, z: -579 + dz, color: 0xffa060, intensity: 1.2, radius: 17, halo: 0 });
  // yard: pipes on the slope, barrels, a weighbridge nobody reads
  for (const [t, x, z, h] of [['generator', 552, -598, 0.4], ['generator', 541, -586, 0.9], ['generator', 612, -596, 1.2], ['barrel', 545, -590, 0], ['barrel', 546.6, -589, 0], ['barrel', 548, -590.4, 0], ['barrel', 588, -598, 0], ['barrel', 589.6, -597, 0], ['barrel', 604, -590, 0], ['barrel', 605.4, -591, 0], ['container_small', 624, -598, 0.1], ['container_small', 632, -597, -0.2], ['container_small', 512, -532, 1.2], ['crate', 604, -599, 0.2], ['crate', 605.4, -599.6, 0.6], ['pallet', 601, -599, 0], ['floodlight', 534, -593, PI], ['floodlight', 616, -588, PI + 0.4], ['floodlight', 560, -548, 0.2], ['portable_toilet', 500, -578, 0.4], ['portable_toilet', 501.8, -579, 0.2], ['scaffold', 640, -590, 0], ['tyre_stack', 566, -552, 0], ['tyre_stack', 567.4, -552.4, 0], ['tyre_stack', 556, -553, 0], ['tyre_stack', 618, -556, 0]] as const) put(b, t, x, z, h);
  const H = HAUL, len = arc(H)[H.length - 1]; for (let s = 30, i = 0; s < len - 14; s += 15, i++) { const a = at(H, s), o = i % 2 ? 6.4 : -6.4; put(b, i % 3 === 2 ? 'barrel' : 'pipe_stack', a.x - a.dz * o, a.z + a.dx * o, look(a.dx, a.dz) + PI / 2); } for (const s of [10, len - 6]) { const a = at(H, s); for (const o of [-9.4, 9.4]) put(b, 'sign_arrow', a.x - a.dz * o, a.z + a.dx * o, look(a.dx, a.dz) + PI); }
  { const a = at(H, 40), h = look(a.dx, a.dz); b.at(a.x, a.y, a.z, h, () => { for (const s of [-1, 1]) log(b, s * 9.6, -0.5, 0, 0.6, 7.6, 0.6, TIMBER, true); b.box(0, 6, 0, 20.4, 1.7, 0.4, TIMBERD, { bottom: true }); kit.letters('GRAVEL BUSINESS', 0, 6.35, 0.36, PI, 1, Tube.amber, { thick: 0.1 }); b.lamp({ x: 0, y: 5.6, z: 2, color: Neon.amber, intensity: 1.2, radius: 15, halo: 0 }); }); }
  // benches: things to land on, spill lights that show the steps
  for (const [x, z] of [[566, -616], [640, -614], [560, -637], [624, -636]] as const) { put(b, 'pipe_stack', x, z, r.range(0, 3)); put(b, 'barrel', x + 5, z + 1, 0); put(b, 'crate', x - 5, z, 0.3); } for (const [x, z, h] of [[580, -613, 0], [628, -611, 0], [544, -634, 0], [604, -634.4, 0], [656, -622, 0]] as const) put(b, 'floodlight', x, z, h + PI);
}

// ================================================================== THE BOWL
const SEATS = new Map<number, Mat>(), /** Where bumpers and tyres have been. */ SMEARED = mat(0x6b6761, { layer: 3, m: 4, col2: 0x3a3835, gloss: 0.12 }), STEELRAMP = mat(0x6c7072, { layer: 17, m: 3.2, col2: 0x54483e, gloss: 0.42 }), STEELTOP = mat(0x8f7a44, { layer: 32, m: 2.4, col2: 0x5e4c38, gloss: 0.35 });
function bowl(b: WorldBuilder, kit: Kit, r: Rng): void {
  const { x, z, rx, rz, floor: f, rim, bank } = BOWL, N = 48, prof: [number, number][] = [[0, 0], [3.4, 0.55], [6.6, 2.1], [9.6, 4.7], [bank, rim - f]], P = (i: number, o: number, y: number): V3 => { const a = (-i / N) * PI * 2; return { x: x + Math.cos(a) * (rx + o), y, z: z + Math.sin(a) * (rz + o) }; }, gate = (i: number) => { const k = ((i % N) + N) % N; return (k >= 10 && k < 13) || (k >= 22 && k < 25); }; // north and west
  b.chunkAt(x, z); const E = ellipse(x, z, rx, rz, N), dirt = withMat(Look.dirt, { col: 0xa57a56, col2: 0x7a5640 }); b.flat(E, f, dirt); const v: V3[] = E.map(([a, c]) => ({ x: a, y: f, z: c })); v.push({ x, y: f, z }); const idx: number[] = []; for (let i = 0; i < N; i++) idx.push(i, (i + 1) % N, N); b.mesh(v, idx, 'dirt'); b.ground(E, f, true);
  const V: V3[] = [], I: number[] = [], m = prof.length; for (let i = 0; i < N; i++) prof.forEach(([o, y]) => V.push(P(i, o, f + y)));
  for (let i = 0; i < N; i++) for (let k = 0; k + 1 < m; k++) { const [o0, y0] = prof[k], [o1, y1] = prof[k + 1], a = P(i, o0, f + y0), c = P(i + 1, o0, f + y0), d = P(i + 1, o1, f + y1), e = P(i, o1, f + y1); b.quad(c, a, e, d, k === 3 ? SMEARED : Look.concrete, k === 3 ? i * 0.75 : i, k, k === 3 ? i * 0.75 + 0.75 : i + 1, k === 3 ? k + 0.45 : k + 1, 0.8, 1); const j = ((i + 1) % N) * m; I.push(i * m + k, i * m + k + 1, j + k + 1, i * m + k, j + k + 1, j + k); }
  b.mesh(V, I, 'concrete'); b.ground(ellipse(x, z, rx + bank, rz + bank, N), (a, c) => { let o = 0, hi: number = bank; if (Math.hypot((a - x) / rx, (c - z) / rz) > 1) { for (let k = 0; k < 12; k++) { const t = (o + hi) / 2; if (Math.hypot((a - x) / (rx + t), (c - z) / (rz + t)) > 1) o = t; else hi = t; } } let y = f; /* o = metres up the bank, as the mesh has it */ for (let k = 0; k + 1 < m; k++) if (o > prof[k][0]) y = f + prof[k][1] + (prof[k + 1][1] - prof[k][1]) * Math.min(1, (o - prof[k][0]) / (prof[k + 1][0] - prof[k][0])); return y; }, true);
  // walkway, rim wall (open at two gates), skirt down to the land outside
  const W: V3[] = [], J: number[] = []; for (let i = 0; i < N; i++) { const a = P(i, bank, rim), e = P(i, bank + 5, rim); W.push(a, e, { ...P(i, bank + 9, 0), y: Math.min(rim - 0.3, b.groundY(P(i, bank + 9, 0).x, P(i, bank + 9, 0).z) - 0.3) }); const k = i * 3, n = ((i + 1) % N) * 3; J.push(k, k + 1, n + 1, k, n + 1, n, k + 1, k + 2, n + 2, k + 1, n + 2, n + 1); }
  for (let i = 0; i < N; i++) { const a = W[i * 3], e = W[i * 3 + 1], s = W[i * 3 + 2], j = ((i + 1) % N) * 3, a2 = W[j], e2 = W[j + 1], s2 = W[j + 2]; b.quad(a2, a, e, e2, Look.concreteFloor, 0, 0, 1.4, 1); b.quad(e2, e, s, s2, bed(30), 0, 0, 0.8, 0.5, 1, 0.6);
    if (!gate(i)) { const q = P(i, bank + 0.3, rim), q2 = P(i + 1, bank + 0.3, rim), l = Math.hypot(q2.x - q.x, q2.z - q.z), h = look(q2.x - q.x, q2.z - q.z); b.at((q.x + q2.x) / 2, rim, (q.z + q2.z) / 2, h, () => { b.box(0, -0.2, 0, 0.5, 1.5, l + 0.05, i % 6 === 1 ? CORAL : Look.barrier, {}); b.quad({ x: -0.255, y: 1.16, z: -l / 2 }, { x: -0.255, y: 1.16, z: l / 2 }, { x: -0.255, y: 1.23, z: l / 2 }, { x: -0.255, y: 1.23, z: -l / 2 }, EDGE_LED); b.solid(1.3, 26, 0, 1.6, 27, l / 2 + 0.2, 'wall'); }); }
  }
  b.mesh(W, J, 'concrete');
  // floor furniture: a table top in the middle, two kickers, tyre walls
  table(b, x, z, 0.5, 6, 11, 1.7, f); for (const [a, c, h] of [[-27, -7, 0.25], [28, -3.5, 0.12]] as const) table(b, x + a, z + c, h, 4.6, 6, 1.35, f);
  for (let i = 0; i < 26; i++) { const a = (i / 26) * PI * 2, k = i % 13; if (k === 3 || k === 6 || k === 7 || k === 10) continue; const q = 0.9; put(b, 'tyre_stack', x + Math.cos(a) * rx * q, z + Math.sin(a) * rz * q, 0, { y: f }); if (i % 2) put(b, 'tyre_stack', x + Math.cos(a + 0.03) * rx * q, z + Math.sin(a + 0.03) * rz * q, 0, { y: f }); } for (const [a, c] of [[-14, -20], [15, 21], [-34, -8], [34, 9]] as const) { put(b, 'barrel', x + a, z + c, 0, { y: f }); put(b, 'barrel', x + a + 1.4, z + c + 0.6, 0, { y: f }); put(b, 'crate', x + a - 2, z + c, 0.3, { y: f }); }
  // light: six towers and a floor you can read
  for (let i = 0; i < 6; i++) { const a = (i / 6) * PI * 2 + 0.42, p = { x: x + Math.cos(a) * (rx + bank + 7), z: z + Math.sin(a) * (rz + bank + 7) }, y = Math.min(rim, b.groundY(p.x, p.z)); b.model('rr_floodtower', p.x, y, p.z, look(x - p.x, z - p.z)); b.solid(p.x, y + 4, p.z, 1, 4, 1, 'metal'); b.lamp({ x: p.x + (x - p.x) * 0.06, y: y + 18.4, z: p.z + (z - p.z) * 0.06, color: 0xdcecff, intensity: 0.05, radius: 2, halo: 7 }); }
  for (const [a, c] of [[-30, 0], [30, 0], [0, -20], [0, 20], [-16, 16], [16, -16], [0, 0]] as const) b.lamp({ x: x + a, y: f + 9, z: z + c, color: 0xd6e4ff, intensity: 1.05, radius: 26, halo: 0 });
  // stands in the south, the board in the east. Plastic seats for an audience that never complains
  b.at(x, rim, z + rz + bank + 6, 0, () => { for (let k = 0; k < 6; k++) { b.box(0, k * 0.9, 1 + k * 1.7, 58 - k * 2, 0.95, 1.8, k % 2 ? Look.concrete : Look.concreteDark, { skipBack: k < 5 }); if (k) b.det(() => { for (let i = 0; i < 26; i++) if ((i * 7 + k * 5) % 9 < 6) { const px = -25 + i * 2, c = [0x8a4a3a, 0x3f5c62, 0x8f8a7c][(k + (i > 12 ? 1 : 0)) % 3], q = SEATS.get(c) ?? mat(c, { gloss: 0.35 }); SEATS.set(c, q); b.box(px, k * 0.9 + 0.95, 1 + k * 1.7, 0.9, 0.12, 0.5, q); b.box(px, k * 0.9 + 1.05, 1.25 + k * 1.7, 0.9, 0.5, 0.1, q); } }); } b.solid(0, 2.6, 6, 29, 2.8, 6, 'wall'); b.box(0, 7.4, 8, 60, 0.4, 9, Look.corrugated, { bottom: true }); for (const s of [-28, -9, 9, 28]) b.box(s, 4, 11, 0.4, 3.6, 0.4, Look.metal, {}); b.wall(30, 3.49, -30, 3.49, 7.44, 7.52, EDGE_LED); kit.letters('THE BOWL', 0, 8.4, 3.6, 0, 3.1, Tube.amber, { frame: true }); });
  b.at(x + rx + bank + 9, rim, z, PI / 2, () => { for (const s of [-8, 8]) b.box(s, -4, 0, 0.7, 14, 0.7, Look.metal, { solid: 'wall' }); b.box(0, 4, 0, 21, 8.4, 0.9, Look.metalDark, { bottom: true, bevel: 0.15 }); kit.letters('DAMAGES', 0, 9.8, -0.56, 0, 1.7, Tube.red); for (const [i, t] of ['HOME 88', 'AWAY 88'].entries()) kit.letters(t, 0, 7.3 - i * 2.2, -0.56, 0, 1.5, Tube.amber);  b.lamp({ x: 0, y: 6, z: -6, color: Neon.amber, intensity: 0.7, radius: 22, halo: 0 }); });
  for (const [i, a] of [[11.5, 0], [23.5, 1]] as const) { const p = P(i, bank + 1.4, rim), h = look(x - p.x, z - p.z); b.at(p.x, rim, p.z, h, () => { for (const s of [-1, 1]) { b.box(s * 9.6, -0.5, 0, 0.9, 7.8, 0.9, Look.hazard, { solid: 'wall' }); } b.box(0, 6.4, 0, 20, 1.6, 0.7, Look.metalDark, { bottom: true }); kit.letters(a ? 'NO WAY OUT' : 'MIND THE STEP', 0, 6.75, 0.44, PI, 1, Tube.amber, { thick: 0.1 }); b.lamp({ x: 0, y: 5.6, z: 1.5, color: Neon.amber, intensity: 1.1, radius: 14, halo: 0 }); }); }
  for (let i = 0; i < 7; i++) { const a = (i / 7) * PI * 2 + 0.3, sx = x + Math.cos(a) * rx * 0.7, sz = z + Math.sin(a) * rz * 0.7; b.spawn(`arena_${i}`, sx, sz, look(x - sx, z - sz), f); } void r;
}
/** Steel table with a ramp at each end along `h`. w = half width, l = half length, t = height. */
function table(b: WorldBuilder, x: number, z: number, h: number, w: number, l: number, t: number, y: number): void {
  b.at(x, y, z, h, () => { const c = l * 0.3, R: [number, number][] = [[l, 0.02], [c, t], [-c, t], [-l, 0.02]]; for (let i = 0; i < 3; i++) { const [za, ya] = R[i], [zb, yb] = R[i + 1]; b.strip([{ x: -w, y: ya, z: za }, { x: -w, y: yb, z: zb }], [{ x: w, y: ya, z: za }, { x: w, y: yb, z: zb }], i === 1 ? STEELTOP : STEELRAMP); for (const s of [-1, 1]) { const p = { x: s * w, y: 0, z: za }, q = { x: s * w, y: 0, z: zb }, u = { x: s * w, y: yb, z: zb }, v = { x: s * w, y: ya, z: za }; s > 0 ? b.quad(p, q, u, v, Look.concreteDark) : b.quad(q, p, v, u, Look.concreteDark); b.beam(s * (w + 0.03), ya - 0.05, za, s * (w + 0.03), yb - 0.05, zb, 0.1, Tube.amber); } } b.hull(R.flatMap(([q, e]) => [-w, w].map((a) => ({ x: a, y: e, z: q }))).concat([-l, l].flatMap((q) => [-w, w].map((a) => ({ x: a, y: -0.4, z: q })))), 'metal'); });
}

// ================================================================== Nobody's Business Mine
function mine(b: WorldBuilder, kit: Kit): void {
  const { from, to } = MINE_IN, hw = 6.6, H = 6.7, n = Math.round((to - from) / 6), V: V3[] = [], I: number[] = [], rows: V3[][] = [];
  for (let i = 0; i <= n; i++) { const a = at(MINE, from + ((to - from) * i) / n), nx = -a.dz, nz = a.dx, j = (k: number) => 0.55 * noise(i * 0.9, k * 3.3); const q = (o: number, y: number): V3 => ({ x: a.x + nx * o, y: a.y + y, z: a.z + nz * o }); rows.push([q(-hw, 0), q(-hw - 0.5 + j(1), 3), q(-hw * 0.72, H - 0.7 + j(2)), q(0, H + 0.2 + j(3) * 0.5), q(hw * 0.72, H - 0.7 + j(4)), q(hw + 0.5 + j(5), 3), q(hw, 0)]); }
  const m = 7, ROCKY = withMat(bed(20), { col: 0x8a6448, col2: 0xa88462 }), TRACK = withMat(Look.dirt, { col: 0x86684c, col2: 0x54402e });
  for (const q of rows) V.push(...q); for (let i = 0; i < n; i++) { const A = rows[i], B = rows[i + 1]; b.chunkAt(A[3].x, A[3].z); for (let k = 0; k < m; k++) { const k2 = (k + 1) % m, fl = k === m - 1; b.quad(A[k], B[k], B[k2], A[k2], fl ? TRACK : withMat(ROCKY, k === 2 || k === 3 ? { col: 0x6a4c38 } : {}), fl ? 0 : i * 0.67, k * 0.4, fl ? 1 : (i + 1) * 0.67, k * 0.4 + 0.4, 1, 1); if (!fl && (i < 5 || i >= n - 5)) b.quad(B[k], A[k], A[k2], B[k2], ROCKY, (i + 1) * 0.67, k * 0.4, i * 0.67, k * 0.4 + 0.4, 0.5, 0.5); /* the ends also show their outside */ const p = i * m; I.push(p + k, p + k2, p + m + k2, p + k, p + m + k2, p + m + k); } }
  b.mesh(V, I, 'dirt');
  for (let i = 1; i < n; i++) { const a = at(MINE, from + ((to - from) * i) / n), h = look(a.dx, a.dz); if (i % 2) b.at(a.x, a.y, a.z, h, () => { for (const s of [-1, 1]) log(b, s * (hw - 0.25), -0.2, 0, 0.45, 5.9, 0.45); log(b, 0, 5.5, 0, hw * 2 + 0.2, 0.55, 0.5, TIMBERD); if (i % 4 === 1) { b.box(0, 5.28, 0.1, 0.9, 0.1, 0.16, Tube.warm, { bottom: true }); } }); if (i % 4 === 1) b.lamp({ x: a.x, y: a.y + 4.8, z: a.z, color: 0xffb870, intensity: 1.35, radius: 24, halo: 1.2 }); }
  b.det(() => { for (const o of [-0.8, 0.8]) for (let i = 0; i < n; i++) { const p = at(MINE, from + ((to - from) * i) / n), q = at(MINE, from + ((to - from) * (i + 1)) / n); b.beam(p.x - p.dz * o, p.y + 0.05, p.z + p.dx * o, q.x - q.dz * o, q.y + 0.05, q.z + q.dx * o, 0.1, Look.chrome); } });
  // mouths
  for (const [s, dir, t1, t2] of [[from, 1, 'NOBODY\'S', 'BUSINESS'], [to, -1, 'WAY IN', 'NOT REALLY']] as const) { const a = at(MINE, s), h = look(a.dx * dir, a.dz * dir) + PI; const rock: [number, number, number, number, number][] = []; b.model('rr_portal', a.x, a.y, a.z, h); b.at(a.x, a.y, a.z, h, () => { for (const q of [-1, 1]) { b.solid(q * 7.6, 4, 1, 1, 4.6, 2, 'wall'); b.solid(q * 12, 5.5, 3.2, 4, 6.5, 3, 'wall'); b.box(q * 11.8, -1.5, 3.6, 8, 11, 5, DARKROCK, {}); { const p = b.world(q * 12.4, 2.4, 3.6); rock.push([p.x, p.y, p.z, h + q * 0.6, 1.3], [p.x, p.y + 5, p.z, h + q * 2.1, 1.15]); } } { const p = b.world(0, 9.8, 4.6); rock.push([p.x, p.y, p.z, h + 0.2, 1.75]); } b.box(0, 8.4, 3.2, 17, 3.4, 5, DARKROCK, { bottom: true }); b.solid(0, 11.9, 4.2, 13, 3.5, 3.5, 'wall'); kit.letters(t1.replace("'", ''), 0, 9.95, -0.55, 0, 0.72, Tube.amber, { thick: 0.08 }); kit.letters(t2, 0, 9.05, -0.55, 0, 0.66, Tube.amber, { thick: 0.08 }); b.lamp({ x: 0, y: 5.4, z: -2, color: 0xffb060, intensity: 1.4, radius: 16, halo: 2 }); for (const q of [-1, 1]) b.lamp({ x: q * 5.4, y: 6.4, z: -0.8, color: Neon.amber, intensity: 0.3, radius: 6, halo: 1.6 }); }); for (const [x, y, z, k, q] of rock) b.model('rr_boulder_c', x, y, z, k, { scale: q }); }
  { const a = at(MINE, from - 15), h = look(a.dx, a.dz); b.model('rr_headframe', a.x, b.groundY(a.x, a.z) - 0.4, a.z, h, { scale: 1.55 }); b.at(a.x, a.y, a.z, h, () => { for (const s of [-1, 1]) for (const q of [3.2, -10.6]) b.solid(s * 6.9, 2, q, 0.55, 3, 1, 'wall'); }); kit.beacon(a.x, a.y + 28.6, a.z); }
  line(b, 'crate', -318, -598, -322, -592, 1.7, 0.2); for (const [t, x, z, h] of [['tyre_stack', -291, -600, 0], ['tyre_stack', -290, -601.4, 0], ['crate', -322, -601, 0.4], ['pallet', -290, -596, 0.4], ['floodlight', -326, -596, -0.6]] as const) put(b, t, x, z, h);
}

// ================================================================== roadside giants, the mast, the wind pump
function giants(b: WorldBuilder, kit: Kit): void {
  const Y = (x: number, z: number) => b.groundY(x, z);
  { const x = -579, z = -551.5, h = 2.18, y = Y(x, z) - 0.1; b.model('rr_lizard', x, y, z, h); b.at(x, y, z, h, () => { for (const s of [-1, 1]) for (const q of [-7.6, 4.4]) b.solid(s * 7.6, 2.4, q, 1.4, 2.6, 1.8, 'wall'); b.solid(0, 8, 0, 4.4, 2.2, 9, 'wall'); b.solid(0, 8, -14, 3, 2.2, 5, 'wall'); b.solid(1, 4, 14, 1.6, 2, 5, 'wall'); b.at(0, 0, -23, 0, () => { for (const s of [-5, 5]) { log(b, s, -0.4, 0, 0.35, 6, 0.35); b.solid(s, 2.6, 0, 0.2, 3, 0.2, 'metal'); } b.box(0, 2.6, 0, 11.4, 3.2, 0.3, TIMBERD, { bottom: true }); kit.letters('SEE THE LIZARD', 0, 4.35, -0.3, 0, 1.0, Tube.green, { thick: 0.11 }); kit.letters('HE HAS SEEN YOU', 0, 2.95, -0.3, 0, 0.8, Tube.amber, { thick: 0.09 }); b.lamp({ x: 0, y: 3, z: -3, color: Neon.green, intensity: 0.8, radius: 13, halo: 0 }); }); for (const s of [-1, 1]) { b.lamp({ x: s * 2.9, y: 9.4, z: -15.4, color: Neon.amber, intensity: 0.3, radius: 8, halo: 2.6 }); b.lamp({ x: s * 12, y: 1.4, z: -2, color: Neon.green, intensity: 1.1, radius: 14, halo: 0 }); } }); }
  { const x = 404, z = -546, y = Y(x, z), h = look(-0.5, -0.86); b.model('rr_spanner', x, y, z, h); b.solid(x, y + 6, z, 1.6, 6.4, 1.2, 'wall'); b.at(x, y, z, h, () => { b.box(0, 0.6, -2.4, 9, 1.8, 0.3, Look.metalDark, { bottom: true }); kit.letters('TIGHTEN UP', 0, 0.95, -2.62, 0, 1.0, Tube.red, { thick: 0.1 }); for (const s of [-1, 1]) b.lamp({ x: 0, y: 2, z: s * 4, color: 0xffd8c0, intensity: 0.9, radius: 13, halo: 0 }); }); }
  { const x = -62, z = -514, y = Y(x, z) - 0.4; b.model('rr_mast', x, y, z, 0.4); b.solid(x, y + 6, z, 1.6, 6, 1.6, 'metal'); kit.beacon(x, y + 50.4, z); kit.beacon(x, y + 28.6, z); for (const [dx, dz] of [[18, 6], [-16, 9], [-3, -19]]) kit.cable({ x, y: y + 38, z }, { x: x + dx, y: Y(x + dx, z + dz), z: z + dz }, 0.6, { w: 0.08 }); }
  { const x = -352, z = -553, y = Y(x, z) - 0.1; b.model('rr_windpump', x, y, z, 0.7); b.solid(x, y + 3, z, 1.1, 3, 1.1, 'metal'); }
  // far skyline: buttes and mesas on the high plain, a few in front of the city
  for (const [n, x, z, h, s] of [['butte', -330, -872, 0.4, 1], ['mesa', -80, -905, 0.1, 1], ['butte', 190, -905, 1.4, 1.1], ['mesa', 420, -900, -0.3, 0.9], ['butte', 640, -870, 2.3, 0.8], ['mesa', -640, -900, 0.5, 1], ['butte', -860, -720, 0.9, 0.85], ['mesa', -900, -520, 1.3, 0.7], ['spire_c', -470, -842, 0.2, 1.5], ['spire_c', 60, -838, 1.8, 1.25], ['spire_c', 330, -826, 0.7, 1.1]] as const) {
    let y = Y(x, z) - 3; const [rx, rz] = n === 'butte' ? [58, 41] : n === 'mesa' ? [88, 48] : [14, 10]; // the foot goes down as far as the lowest ground under its rim, or it would hang over the slope
    for (let i = 0; i < 16; i++) { const a = (i / 16) * PI * 2, u = Math.cos(a) * rx * s, v = Math.sin(a) * rz * s; y = Math.min(y, Math.max(Y(x, z) - 30, Y(x + u * Math.cos(h) + v * Math.sin(h), z - u * Math.sin(h) + v * Math.cos(h)) - 1)); }
    b.model('rr_' + n, x, y, z, h, { scale: s });
  }
}

// ================================================================== rocks
function rocks(b: WorldBuilder, g: LaneGraph, r: Rng): void {
  const Y = (x: number, z: number) => b.groundY(x, z), ball = (n: 'a' | 'b' | 'c', x: number, z: number, s: number, h: number) => { const R = { a: [2.4, 1.6, 2], b: [1.5, 1.1, 1.2], c: [4.2, 2.8, 3.6] }[n]; b.model('rr_boulder_' + n, x, Y(x, z) - 0.25 * s, z, h, { scale: s }); b.at(x, Y(x, z), z, h, () => b.hull([[-1, 0], [1, 0], [0, -1], [0, 1], [0.7, 0.7], [-0.7, 0.7], [0.7, -0.7], [-0.7, -0.7]].flatMap(([a, c]) => [{ x: a * R[0] * s * 0.95, y: -0.4, z: c * R[2] * s * 0.95 }, { x: a * R[0] * s * 0.6, y: R[1] * s, z: c * R[2] * s * 0.6 }]), 'wall')); };
  b.model('rr_boulder_c', -24.3, Y(-24, -642) - 2.3, -642.2, 1.1, { scale: 0.6 }); // the stone the one at -24, -642 lies on: the slope runs lower there than the ground function says
  // the arch over Canyon Road
  { const a = at(roadLine(g, 'rk_canyon'), 672), h = look(a.dx, a.dz), y = a.y - 0.8; b.model('rr_arch', a.x, y, a.z, h); b.at(a.x, y, a.z, h, () => { for (const s of [-1, 1]) { b.solid(s * 25.5, 7, 1.5 * -s, 5.6, 9, 6.6, 'wall'); b.solid(s * 15, 18.6, 0, 6.5, 3.4, 4, 'wall'); b.lamp({ x: s * 17, y: 3, z: 9, color: 0xffb070, intensity: 0.8, radius: 17, halo: 0 }); b.lamp({ x: s * 17, y: 3, z: -9, color: 0xffb070, intensity: 0.8, radius: 17, halo: 0 }); } b.solid(0, 21.5, 0, 10, 3, 4.6, 'wall'); }); }
  const spire = (n: string, x: number, z: number, h: number, s: number, rad: number, ht: number) => { b.model('rr_spire_' + n, x, Y(x, z) - 0.6, z, h, { scale: s }); b.solid(x, Y(x, z) + ht * s / 2, z, rad * s, ht * s / 2, rad * s, 'wall'); };
  for (const [n, x, z, h, s] of [['a', -632, -470, 0.3, 1.1], ['b', -528, -556, 1.2, 1.1], ['a', -500, -574, 2.2, 0.8], ['b', -662, -442, 0.4, 1.3], ['c', -600, -384, 0.6, 0.8], ['a', -484, -372, 1.7, 1], ['b', 20, -640, 0.8, 0.9], ['a', 296, -628, 2.8, 0.7], ['b', 348, -556, 1.9, 0.75], ['b', -230, -556, 0.4, 0.75], ['a', -466, -642, 0.9, 0.9], ['a', 730, -690, 0.5, 1.2], ['b', 40, -708, 0.2, 0.9], ['a', -560, -700, 0.2, 1.2], ['b', 660, -470, 1, 0.9]] as const) spire(n, x, z, h, s, n === 'c' ? 9 : 3.4, n === 'c' ? 40 : n === 'a' ? 22 : 13);
  for (const [n, x, z, s] of [['c', -640, -520, 1], ['a', -628, -512, 1.2], ['c', -540, -430, 1.1], ['a', -470, -460, 1], ['c', -36, -646, 0.9], ['a', -24, -642, 1], ['a', -206, -632, 0.9], ['c', -218, -636, 0.8], ['c', 36, -654, 1], ['a', 30, -644, 1], ['a', 270, -640, 1.2], ['c', 314, -622, 0.8], ['b', 306, -618, 1], ['a', 392, -624, 1], ['c', 412, -606, 0.9], ['c', -430, -626, 0.8], ['a', 700, -470, 1.1], ['c', 690, -520, 0.7], ['a', 640, -545, 0.9], ['b', -6, -462, 1.2], ['a', 740, -600, 1.4], ['c', 748, -560, 1], ['a', -780, -600, 1.4], ['c', -788, -660, 1.2], ['a', -734, -786, 1.2], ['a', -468, -748, 0.8], ['a', 60, -752, 0.9], ['c', 460, -752, 0.8], ['a', 340, -762, 0.8], ['a', -240, -712, 0.8], ['b', -180, -720, 1.2]] as const) ball(n, x, z, s, r.range(0, 6));
}
/**
 * A heap of rubble: drawn, solid, and part of the ground. rows[i][k]: i runs to the right for somebody who looks up at it, k from the top down. Drawn twice as fine as it is solid, with streaks
 * of darker stuff that has come down lately; `edge` = share of the outer columns that fade into the colour of the land.
 */
function heap(b: WorldBuilder, rows: readonly (readonly V3[])[], seed: number, o: { solid?: boolean; ground?: boolean } = {}): void {
  const nx = rows.length - 1, nz = rows[0].length - 1, f = 2, mixc = (a: number, c: number, t: number): number => [16, 8, 0].reduce((q, h) => q | (Math.round(((a >> h) & 255) + (((c >> h) & 255) - ((a >> h) & 255)) * Math.max(0, Math.min(1, t))) << h), 0);
  const P = (i: number, k: number): V3 => { const a = Math.min(nx - 1, Math.floor(i)), c = Math.min(nz - 1, Math.floor(k)), u = i - a, v = k - c, A = rows[a][c], B = rows[a + 1][c], C = rows[a][c + 1], D = rows[a + 1][c + 1], m = (q: 'x' | 'y' | 'z') => (A[q] * (1 - u) + B[q] * u) * (1 - v) + (C[q] * (1 - u) + D[q] * u) * v; return { x: m('x'), y: m('y'), z: m('z') }; };
  const mid = rows[nx >> 1][nz >> 1]; b.chunkAt(mid.x, mid.z); const s = b['sink']('world'), W = nz * f + 1, at0 = s.n; for (let i = 0; i <= nx * f; i++) for (let k = 0; k <= nz * f; k++) {
    const p = P(i / f, k / f), l = P(Math.max(0, i / f - 0.6), k / f), r = P(Math.min(nx, i / f + 0.6), k / f), u = P(i / f, Math.max(0, k / f - 0.6)), d = P(i / f, Math.min(nz, k / f + 0.6)), ax = r.x - l.x, ay = r.y - l.y, az = r.z - l.z, cx = u.x - d.x, cy = u.y - d.y, cz = u.z - d.z; let x = ay * cz - az * cy, y = az * cx - ax * cz, z = ax * cy - ay * cx; const q = Math.hypot(x, y, z) || 1; x /= q; y /= q; z /= q;
    const t = 0.45 + 0.75 * noise(i * 0.7 + seed, k * 0.13) + 0.45 * noise(i * 1.9 + seed, k * 0.4), out = Math.min(1, Math.max(0, k / (nz * f) - 0.62) * 2.4), col = mixc(mixc(0xa9744f, 0x86583d, t), 0xb8845f, out); b.vert(s, p.x, p.y, p.z, x, y, z, p.x / 3.4, p.z / 3.4, { ...RUBBLE, col, col2: mixc(0x7a5239, 0x9a6d4c, t) }, 0.82 + 0.18 * out);
  }
  for (let i = 0; i < nx * f; i++) for (let k = 0; k < nz * f; k++) { const a = at0 + i * W + k; b.tri(s, a, a + 1, a + W + 1); b.tri(s, a, a + W + 1, a + W); }
  const V = rows.flat(), I: number[] = [], m = nz + 1; for (let i = 0; i < nx; i++) for (let k = 0; k < nz; k++) { const p = i * m + k; I.push(p, p + 1, p + m + 1, p, p + m + 1, p + m); } if (o.solid !== false) b.mesh(V, I, 'dirt');
  if (o.ground) for (let i = 0; i < nx; i++) for (let k = 0; k < nz; k++) for (const [A, B, C] of [[rows[i][k], rows[i][k + 1], rows[i + 1][k + 1]], [rows[i][k], rows[i + 1][k + 1], rows[i + 1][k]]] as const) { const det = (B.x - A.x) * (C.z - A.z) - (C.x - A.x) * (B.z - A.z); if (Math.abs(det) < 0.02) continue; const gx = ((B.y - A.y) * (C.z - A.z) - (C.y - A.y) * (B.z - A.z)) / det, gz = ((C.y - A.y) * (B.x - A.x) - (B.y - A.y) * (C.x - A.x)) / det; b.ground([[A.x, A.z], [B.x, B.z], [C.x, C.z]], (x, z) => A.y + gx * (x - A.x) + gz * (z - A.z)); }
}
/** Returns its rows, for the flanks. */
function scree(b: WorldBuilder, x0: number, x1: number, g: LaneGraph): V3[][] {
  // from the rim of the north wall straight down to the verge of Canyon Road, a little hollow so that landings are soft
  const wall = columns(WALLS[0]).map((c) => ({ x: c.x + c.nx * c.depth, z: c.z + c.nz * c.depth })), road = roadLine(g, 'rk_canyon'), cross = (l: readonly { x: number; z: number }[], x: number): number => { for (let i = 1; i < l.length; i++) if ((l[i - 1].x - x) * (l[i].x - x) <= 0) return l[i - 1].z + (l[i].z - l[i - 1].z) * ((x - l[i - 1].x) / (l[i].x - l[i - 1].x || 1)); return l[0].z; };
  const nx = 6, nz = 10, rows: V3[][] = []; for (let i = 0; i <= nx; i++) { const t = i / nx, xt = x0 + (x1 - x0) * t, flare = (t - 0.5) * 14, z0 = cross(wall, xt) - 5, z1 = cross(road, xt + flare) - 16.5, yt = b.groundY(xt, z0) - 0.12, yb = b.groundY(xt + flare, z1) - 0.3, side = i === 0 || i === nx ? 1 : 0, row: V3[] = [];
    for (let k = 0; k <= nz; k++) { const s = k / nz, u = Math.max(0, (s - 0.05) / 0.95), f = u < 0.72 ? u * 1.13 : 0.8136 + (1 - 0.8136) * (1 - (1 - (u - 0.72) / 0.28) ** 1.65), x = xt + flare * s; row.push({ x, y: yt + (yb - yt) * Math.min(1, f) + (k > 1 && k < nz && !side ? noise(x * 0.16, s * 11) * 0.35 : 0) - side * 2.6 * Math.sin(s * PI), z: z0 + (z1 - z0) * s }); } rows.push(row); }
  heap(b, rows, x0); const mid = rows[nx >> 1]; b.ground([[rows[0][0].x, rows[0][0].z], [rows[0][nz].x, rows[0][nz].z], [rows[nx][nz].x, rows[nx][nz].z], [rows[nx][0].x, rows[nx][0].z]], (_x, z) => { for (let k = 0; k < nz; k++) if (z <= mid[k + 1].z) { const t = Math.max(0, (z - mid[k].z) / (mid[k + 1].z - mid[k].z)); return mid[k].y + (mid[k + 1].y - mid[k].y) * t; } return mid[nz].y; }, true);
  // rocks half buried along both edges, big ones above, small ones where the slope runs out
  for (const i of [0, nx]) for (let j = 0; j < 6; j++) { const k = 2 + j * 1.2, a = rows[i][Math.floor(k)], c = rows[i][Math.floor(k) + 1], t = k % 1, sg = i ? 1 : -1, low = j > 3, s = low ? 1.1 : 0.5 + 0.12 * ((j * 7 + i) % 3); b.model(low ? 'rr_boulder_b' : j % 2 ? 'rr_boulder_a' : 'rr_boulder_c', a.x + (c.x - a.x) * t + sg * (low ? 0 : 1.1), a.y + (c.y - a.y) * t - (low ? 0.2 : 0.9), a.z + (c.z - a.z) * t, j * 1.7 + i, { scale: low ? s : j % 2 ? s * 1.5 : s }); }
  return rows;
}
/** The flanks of such a slope run out into the rock on both sides and under the sand below, at the angle at which rubble comes to rest. wide = metres to the left and to the right. */
function flanks(b: WorldBuilder, rows: readonly (readonly V3[])[], seed: number, wide: readonly [number, number]): void {
  const nx = rows.length - 1; for (const e of [0, nx]) { const sg = e ? 1 : -1, w = wide[e ? 1 : 0], L = [0, 0.3, 0.62, 1].map((q) => rows[e].map((p, k): V3 => { const r = 1 + 0.35 * noise(k * 0.55 + e, seed * 0.1 + q * 0.7), o = q * w * r; return { x: p.x + sg * o, y: p.y - o * 0.66 - (q ? 0.5 * Math.max(0, noise(k * 0.8, q * 5 + e)) : 0), z: p.z + q * 1.5 * noise(k * 0.4, e + 9) }; })); heap(b, sg > 0 ? L : [...L].reverse(), seed + e, { ground: true }); }
  const d = new Rng(977 + Math.round(seed)), nz = rows[0].length - 1; for (let k = 0; k < 26; k++) { const i = d.int(0, nx - 1), j = Math.min(nz - 1, Math.floor(d.range(0.12, 0.98) ** 0.7 * nz)), a = rows[i][j], c = rows[i + 1][j + 1], t = d.next(), s = d.range(0.12, 0.34); b.model('rr_boulder_b', a.x + (c.x - a.x) * t, a.y + (c.y - a.y) * t - 0.12, a.z + (c.z - a.z) * t, d.range(0, 6), { scale: s }); } // small stuff all over it, nothing a wheel would notice
}
/** What has come down from the walls: a cone of rubble under every gully, blocks along the foot, more of them on the terraces. Built last and without the random numbers of the others, so nothing else moves. One kind of stone for all of it: every kind costs draw calls. */
function fallen(b: WorldBuilder, g: LaneGraph): void {
  const d = new Rng(4711), near = (x: number, z: number, r: number): boolean => b.props.some((p) => Math.abs(p.x - x) < r && Math.abs(p.z - z) < r && Math.hypot(p.x - x, p.z - z) < r) || !b.isClear(x, z, r), ways = [...TRACKS.map((t) => [t.pts, t.hw] as const), ...g.segments.map((s) => [s.pts, s.halfWidth] as const)], off = (x: number, z: number, m: number): boolean => ways.every(([l, hw]) => { for (const p of l) if (Math.hypot(p.x - x, p.z - z) < hw + m + 2) return false; return true; }), big = b.models.filter((m) => /^rr_(boulder|spire|portal|arch|water|leg|bent)/.test(m.name)).map((m) => [m.x, m.z] as const);
  // stone where the cliff bends up to the mine gate: the slanting sheets beside it are no sight
  { const m = at(MINE, MINE_IN.from); for (const [o, f, y, k, h] of [[12.6, 0.2, 1.4, 1.15, 0.7], [-12.8, 0.4, 1.2, 1.1, 2.9], [11.2, 2.6, 6.6, 0.9, 4.1], [-11.4, 2.8, 6.4, 0.95, 5.2], [15.4, -0.8, 0.2, 0.6, 1.9]] as const) { const x = m.x - m.dz * o + m.dx * f, z = m.z + m.dx * o + m.dz * f; b.model('rr_boulder_c', x, m.y + y - 1.2, z, h, { scale: k }); } }
  for (const w of WALLS) if (w.cut) {
    const { C, rows } = wallShape(b, w);
    for (const u of GULLIES) if (u.wall === w.id) { // half a cone, its top in the gully
      let i = 0; C.forEach((c, k) => { if (Math.abs(c.x - u.x) < Math.abs(C[i].x - u.x)) i = k; }); const c = C[i], R = 8 + u.hw * 0.4, H = 3.4 + u.deep * 0.36, ax = c.x + c.nx * 3.4, az = c.z + c.nz * 3.4, L: V3[][] = [], n = 10; for (let k = 0; k <= n; k++) { const a = (k / n - 0.5) * 2.9, r1 = R * (0.84 + 0.34 * noise(k * 0.62 + u.x, 3)), dx = -c.nx * Math.cos(a) - c.nz * Math.sin(a), dz = -c.nz * Math.cos(a) + c.nx * Math.sin(a); L.push([0, 0.16, 0.34, 0.54, 0.77, 1].map((q) => { const x = ax + dx * r1 * q, z = az + dz * r1 * q, y = b.groundY(x, z), t = Math.max(0, 1 - q * 1.02); return { x, y: y + H * (t * t * 0.72 + t * 0.28) * (1 + 0.3 * noise(k * 0.8 + u.x, 11) * Math.min(1, q * 4)) - 0.45 * q ** 3 + (q > 0.1 && q < 0.9 ? 0.4 * noise(k * 1.1 + u.x, q * 4) : 0), z }; })); }
      heap(b, L, u.x, { ground: true }); for (let k = 0; k < 9; k++) { const p = L[d.int(1, n - 1)][d.int(2, 5)], s = d.range(0.2, 0.62); b.model('rr_boulder_b', p.x + d.range(-0.7, 0.7), p.y - 0.25 * s, p.z + d.range(-0.7, 0.7), d.range(0, 6), { scale: s }); }
    }
    // blocks at the foot, close to the wall; whatever is knee high is only drawn
    const last = C[C.length - 1].s; let i = 0; for (let s = 9; s < last - 9; s += d.range(7, 26)) {
      while (i < C.length - 2 && C[i + 1].s < s) i++; const c = C[i], k = d.range(0.2, 0.8) ** 2 * 1.9 + 0.18, R = [1.5, 1.1, 1.2], o = 0.4 + R[0] * k * 0.8 + d.range(0, 1.1), t = d.next(), h = d.range(0, 6), x = rows[i][0].x + (rows[i + 1][0].x - rows[i][0].x) * t - c.nx * o, z = rows[i][0].z + (rows[i + 1][0].z - rows[i][0].z) * t - c.nz * o; if (near(x, z, R[0] * k + 1.6) || !off(x, z, R[0] * k + 1) || big.some((p) => Math.hypot(p[0] - x, p[1] - z) < 9)) continue;
      const y = b.groundY(x, z); if (Math.abs(b.groundY(x - c.nx, z - c.nz) - y) > 0.7) continue; b.model('rr_boulder_b', x, y - 0.22 * k, z, h, { scale: k }); if (R[1] * k > 0.55) b.at(x, y, z, h, () => b.hull([[-1, 0], [1, 0], [0, -1], [0, 1], [0.7, 0.7], [-0.7, 0.7], [0.7, -0.7], [-0.7, -0.7]].flatMap(([a, e]) => [{ x: a * R[0] * k * 0.95, y: -0.4, z: e * R[2] * k * 0.95 }, { x: a * R[0] * k * 0.6, y: R[1] * k, z: e * R[2] * k * 0.6 }]), 'wall'));
    }
    // and on the terraces
    for (let q = 4; q < rows.length - 4; q += 1 + d.int(0, 4)) for (const f of [2, 5, 8]) { const a = rows[q][f], e = rows[q][f + 1], l = Math.hypot(e.x - a.x, e.z - a.z); if (l < 5 || d.chance(0.45)) continue; const t = d.range(0.3, 0.85), k = d.range(0.3, 1.15), x = a.x + (e.x - a.x) * t, z = a.z + (e.z - a.z) * t; if (big.some((p) => Math.hypot(p[0] - x, p[1] - z) < 12)) continue; b.model('rr_boulder_b', x, a.y + (e.y - a.y) * t - 0.2 * k, z, d.range(0, 6), { scale: k }); }
  }
}

// ================================================================== the arroyo jump
function arroyo(b: WorldBuilder, kit: Kit): void {
  for (const [L, sg] of [[ARROYO.lipA, 1], [ARROYO.lipB, -1]] as const) { const O = sg > 0 ? ARROYO.lipB : ARROYO.lipA, l = Math.hypot(O.x - L.x, O.z - L.z), dx = (O.x - L.x) / l, dz = (O.z - L.z) / l, h = look(dx, dz), k = ARROYO.kick, len = 11, w = 6.6, y = Math.min(L.y, b.groundY(L.x, L.z)) - 0.05;
    b.at(L.x - dx * 1, y, L.z - dz * 1, h, () => { const m = Look.dirt, p: V3[] = [{ x: -w, y: -0.1, z: len }, { x: w, y: -0.1, z: len }, { x: w * 0.92, y: k, z: 0 }, { x: -w * 0.92, y: k, z: 0 }, { x: -w, y: -4, z: -2.4 }, { x: w, y: -4, z: -2.4 }], q = { x: -w, y: k * 0.36, z: len * 0.45 }, u = { x: w, y: k * 0.36, z: len * 0.45 }; b.quad(p[0], p[1], u, q, m, 0, 0, 2, 1); b.quad(q, u, p[2], p[3], m, 0, 1, 2, 2); b.quad(p[5], p[4], p[3], p[2], bed(8), 0, 0, 1.4, 0.4, 0.6, 1); for (const s of [-1, 1]) { const A = { x: s * w, y: -1, z: len }, B = { x: s * w, y: -4, z: -2.4 }, T = s > 0 ? p[2] : p[3], Mm = s > 0 ? u : q, F = s > 0 ? p[1] : p[0]; if (s > 0) { b.quad(A, B, T, Mm, m); b.quad(A, A, Mm, F, m); } else { b.quad(B, A, Mm, T, m); b.quad(A, A, F, Mm, m); } } b.hull([...p.slice(0, 2), u, q, { x: -w, y: -3, z: len }, { x: w, y: -3, z: len }], 'dirt'); b.hull([q, u, ...p.slice(2), { x: -w, y: -4, z: len * 0.45 }, { x: w, y: -4, z: len * 0.45 }], 'dirt'); for (const s of [-1, 1]) b.beam(s * w * 0.95, 0.3, len * 0.5, s * w * 0.9, k + 0.1, 0.1, 0.12, Tube.amber); b.lamp({ x: 0, y: k + 1, z: 2, color: Neon.amber, intensity: 0.9, radius: 13, halo: 0 }); });
    const c = Math.cos(h), s = Math.sin(h), G = (a: number, d: number): P2 => [L.x - dx + a * c + d * s, L.z - dz - a * s + d * c]; b.ground([G(-w, len), G(w, len), G(w, 0), G(-w, 0)], (x, z) => { const d = (x - L.x + dx) * s + (z - L.z + dz) * c, t = Math.max(0, Math.min(1, 1 - d / len)); return y + (t < 0.55 ? t * k * 0.655 : k * 0.36 + (t - 0.55) * k * 1.42); }, true);
    for (const o of [-8, 8]) { const a = { x: L.x - dx * 9 - dz * o, z: L.z - dz * 9 + dx * o }; put(b, 'sign_arrow', a.x, a.z, h + PI); } }
  { const x = -466, z = -397, y = b.groundY(x, z); b.at(x, y, z, look(0.4, 0.9), () => { for (const s of [-2.8, 2.8]) log(b, s, 0, 0, 0.26, 4.6, 0.26); b.box(0, 2.1, 0, 7.6, 2.5, 0.2, TIMBERD, { bottom: true }); kit.letters('BRIDGE', 0, 3.6, -0.2, 0, 0.75, Tube.amber, { thick: 0.09 }); kit.letters('IS A STRONG WORD', 0, 2.5, -0.2, 0, 0.6, Tube.warm, { thick: 0.07 }); b.lamp({ x: 0, y: 3, z: -2, color: Neon.amber, intensity: 0.6, radius: 9, halo: 0 }); }); }
}

// ================================================================== the look-out at the top of the cliff road
function lookout(b: WorldBuilder, kit: Kit): void {
  const x = 222, z = -729, y = b.groundY(x, z); for (const [t, a, c, h] of [['bench', -8, 3, PI], ['bench', 2, 3.4, PI], ['bench', 12, 3, PI], ['kiosk', -16, 0, PI], ['table_umbrella', 18, 1, 0], ['bin', 7, 3, 0], ['neon_sign_post', 24, -2, 0.6], ['noodle_stall', -26, 0, PI], ['fence_wood', -3, 5.4, 0], ['fence_wood', 7, 5.6, 0], ['fence_wood', 16, 5.2, 0]] as const) put(b, t, x + a, z + c, h);
  b.at(x + 4, y, z + 1, PI, () => { for (const s of [-5, 5]) log(b, s, 0, 0, 0.3, 5.6, 0.3); b.box(0, 3.2, 0, 11, 2, 0.2, TIMBERD, { bottom: true }); kit.letters('SCENIC DROP', 0, 3.75, 0.2, PI, 1, Tube.amber, { thick: 0.1 }); b.lamp({ x: 0, y: 3.4, z: 3, color: Neon.amber, intensity: 1, radius: 14, halo: 0 }); });
}

// ================================================================== things that break, where a fast driver puts his wheels
function racing(b: WorldBuilder, g: LaneGraph, r: Rng): void {
  const T = (t: string, x: number, z: number, h = 0) => { if (b.isClear(x, z)) put(b, t, x, z, h); }, sets = [['cone', 'cone', 'cone', 'barrier'], ['crate', 'crate', 'pallet'], ['tyre_stack', 'tyre_stack', 'crate'], ['cactus', 'cactus', 'bush'], ['fence_wood', 'fence_wood', 'fence_wood'], ['cactus', 'crate', 'bush']];
  for (const id of ['rk_canyon', 'rk_cliff', 'rk_arroyo', 'rk_notch', 'rk_quarry']) for (const s of g.segments) if (s.road === id) { let k = r.int(0, 5); // groups on the hard shoulder and just off it
    for (const side of [1, -1] as const) curbside(s, side, id === 'rk_cliff' ? 80 : 62, id === 'rk_cliff' && side > 0 ? -1.4 : k % 2 ? -1.2 : 2.6, (x, z, h) => { const S = sets[k++ % sets.length], dx = Math.cos(h), dz = -Math.sin(h); S.forEach((t, i) => T(t, x + dx * i * (t === 'fence_wood' ? 2.6 : 1.9), z + dz * i * (t === 'fence_wood' ? 2.6 : 1.9), t === 'fence_wood' ? h : r.range(-0.4, 0.4))); }, side > 0 ? 26 : 48, 14); }
  // cactus and scrub in the wild, thickest along the river
  const away = (x: number, z: number, m: number) => { for (const s of g.segments) for (let i = 0; i < s.pts.length; i++) if (Math.hypot(s.pts[i].x - x, s.pts[i].z - z) < s.halfWidth + m) return false; return b.isClear(x, z, 3); };
  let n = 0; for (let i = 0; i < 900 && n < 85; i++) { const s = r.range(20, 1120), a = at(RIVER, s), o = r.range(11, 26) * (r.chance(0.5) ? 1 : -1), x = a.x - a.dz * o, z = a.z + a.dx * o; if (!away(x, z, 3)) continue; const y = b.groundY(x, z); if (Math.abs(b.groundY(x + 3, z) - y) > 1.6 || Math.abs(b.groundY(x, z + 3) - y) > 1.6) continue; put(b, r.chance(0.45) ? 'cactus' : 'bush', x, z, r.range(0, 6), { scale: r.range(0.8, 1.25) }); n++; }
  for (let i = 0; i < 500 && n < 132; i++) { const x = r.range(-730, -462), z = r.range(-590, -350), y = b.groundY(x, z); if (!away(x, z, 3) || y > 20 || y < 7) continue; put(b, r.chance(0.5) ? 'cactus' : 'bush', x, z, r.range(0, 6), { scale: r.range(0.8, 1.3) }); n++; }
  for (let s = 40, i = 0; s < 1100; s += 58, i++) { const a = at(RIVER, s), o = i % 2 ? 4 : -4, x = a.x - a.dz * o, z = a.z + a.dx * o; for (const k of [0, 1.7]) put(b, i % 3 ? 'crate' : 'pallet', x + k, z, k); if (i % 4 === 1) put(b, 'fence_wood', x + 3.4, z + 1, look(a.dx, a.dz)); }
  // things to find: billboards stand alone, gates are two panels across the way
  for (const s of BILLBOARDS) put(b, 'billboard_small', s.x, s.z, s.h, s.y === undefined ? {} : { y: s.y }); for (const s of GATES) for (const o of [-1.5, 1.5]) put(b, s.t, s.x + Math.cos(s.h) * o * 1.02, s.z - Math.sin(s.h) * o * 1.02, s.h, s.y === undefined ? {} : { y: s.y });
  // barrels and boards round the legs of the bridge
  for (const [x, z] of [[-133, -635], [-131.6, -635.6], [-132.4, -637], [-113, -612.6], [-111.4, -612.2], [-112, -610.8], [-126, -611.5], [-127.4, -611], [-106, -638.4], [-104.6, -638.8]] as const) put(b, 'barrel', x, z, 0); for (const [x, z, h] of [[-150, -609, -1.3], [-93, -640, 1.7]] as const) put(b, 'sign_arrow', x, z, h);
  // fuses: pairs of barrels, five metres apart, from where a wreck ends up to the thing worth hitting
  for (const F of [[[92, -622], [97, -635], [102, -639], [107, -643], [112, -646.5], [117, -650], [121, -655]], [[-118, -614.5], [-122, -613.2], [-128, -614], [-114, -637], [-119, -638.4], [-124, -637.6]], [[556, -585], [551, -583.6], [546, -582.6], [541, -582], [536, -581.4], [532, -582]]] as const) for (const [x, z] of F) { put(b, 'barrel', x, z, 0); put(b, 'barrel', x + 1.1, z + 0.7, 0); }
  // roadworks that force a choice before the trestle and at the west gate
  for (const [x, z, h] of [[-660, -548, -0.6], [-646, -563, -0.7]] as const) { T('sign_arrow', x, z, h + PI); T('cone', x + 2, z - 2); T('cone', x + 3.4, z - 3.6); }
}
void rectAt; void MOTEL; void padY; void RK; void planks;
