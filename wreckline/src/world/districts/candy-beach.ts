/**
 * CANDY COAST, the seafront: promenade, sea wall with its ramps, the lido steps, minigolf, beach huts, boats, the lighthouse,
 * and lamps, palms and small things along all our streets.
 */
import type { V3 } from '../../core/types';
import type { Rng } from '../../core/rng';
import { layerRect } from '../../render/layers';
import { mat, rect, rectAt, withMat, type Mat, type P2, type WorldBuilder } from '../builder';
import type { LaneGraph } from '../lanes';
import { along, curbside, lengthOf } from '../roads';
import type { Terrain } from '../terrain';
import { line, put } from './furniture';
import type { Kit } from './kit';
import { ARROW, board, bulbs, Candy, chevron, faded, festoon, Look, marks, Neo, pierLamp, say, Sign, steps, Sweet, wedge } from './candy-build';
import { Pics } from './looks';
import { beachY, DRAIN, LIDO, LIGHTHOUSE, MINE, OLD_TOWN, PIER, RAMPS, SEA_FRONT, shoreZ, SLOPE_L, SLOPES, slopeY, TOWN, WALL_Z } from './candy-plan';
import { floor, middle } from './candy-ground';

const V = (x: number, y: number, z: number): V3 => ({ x, y, z }), F = SEA_FRONT + 0.14, X0 = TOWN[0][0], X1 = TOWN[1][0];
export const GOLF = { x0: -184, x1: -60, z1: 806 } as const;
/** Points a little out to sea, so that you land on open sand. The run-up starts on the boulevard. */
export const GOLF_RAMP = { x: -154, z: 791, heading: Math.PI / 2 + 0.3 } as const;
/** Big jump over the boats, on the beach in the east. */
export const BOAT_JUMP = { x: 548, z: 806, l: 15, w: 9, h: 2.7, heading: -Math.PI / 2 } as const;

export interface Dune { x: number; z: number; /** width */ w: number; /** length of each slope, of the flat top */ up: number; top: number; h: number; heading: number }
/** Jumps on the eastern beach, both ways. */
export const DUNES: Dune[] = [{ x: 372, z: 834, w: 11, up: 10, top: 5, h: 1.9, heading: -Math.PI / 2 }, { x: 500, z: 826, w: 10, up: 9.5, top: 5, h: 1.8, heading: -Math.PI / 2 }, { x: 622, z: 795, w: 8, up: 9, top: 4, h: 1.7, heading: -Math.PI / 2 + 0.06 }];

/** The land around the lighthouse and the track that leads to it. */
export function beachLand(t: Terrain): void {
  const ring = (r: number): P2[] => Array.from({ length: 12 }, (_, i) => [LIGHTHOUSE.x + Math.cos((-i / 12) * Math.PI * 2) * r, LIGHTHOUSE.z + Math.sin((-i / 12) * Math.PI * 2) * r] as P2);
  t.pad(ring(25), 3.4, { blend: 13 }); t.pad(ring(13), 3.8, { blend: 5 });
  // Dunes from the coast road down to the sea, all one material. The land is painted in 4 m cells, so a border between two materials shows as
  // teeth: this one runs along the middle of the road, where the asphalt covers it.
  const R: [number, number][] = [[556, 738], [640, 702], [734, 612], [786, 512], [796, 470]], seaSide = (x: number, z: number) => { for (let i = 0; i + 1 < R.length; i++) { const [ax, az] = R[i], [cx, cz] = R[i + 1]; if (x >= ax && x <= cx) return z > az + ((cz - az) * (x - ax)) / (cx - ax); } return x > R[R.length - 1][0] && z > R[R.length - 1][1]; };
  t.surf((x, z) => seaSide(x, z) && z < shoreZ(x) + 40, 'sand', { rect: { minX: 556, maxX: 1000, minZ: 470, maxZ: 930 } });
  t.path([V(640, 4.2, 718), V(656, 3.7, 742), V(676, 3.4, 770), V(696, 3.5, 792), V(706, 3.8, 802)], 5, { blend: 14 }); t.path([V(596, 0.1, 806), V(640, 0.6, 800), V(676, 2.2, 798), V(698, 3.6, 800)], 5, { blend: 12 });
}

export function beach(b: WorldBuilder, g: LaneGraph, kit: Kit, r: Rng): void {
  bedrock(b); seaWall(b, kit); slopes(b, kit); golf(b, kit); sands(b, kit, r); lighthouse(b, kit); streets(b, g, r); seaSide(b, kit, r);
}

// ------------------------------------------------------------------ what is under the pavement
/** The town stands on thin floors with nothing below. Solid ground under all of it, right up to the sea wall, so that no corner, gap or hard
 *  landing lets a car in there. Left open: the storm drain and the pool. */
function bedrock(b: WorldBuilder): void {
  const low = -8, top = SEA_FRONT - 0.45, box = (x0: number, x1: number, z0: number, z1: number, y = top) => b.solid((x0 + x1) / 2, (low + y) / 2, (z0 + z1) / 2, (x1 - x0) / 2, (y - low) / 2, (z1 - z0) / 2, 'dirt'), Z0 = TOWN[2][1], d0 = DRAIN.x - DRAIN.hw - 0.7, d1 = DRAIN.x + DRAIN.hw + 0.7;
  for (const [a, c] of [[X0, d0], [d1, X1]] as const) { box(a, c, Z0, 590, OLD_TOWN - 0.45); b.hull([a, c].flatMap((x) => [V(x, OLD_TOWN - 1.3, 590), V(x, top - 0.2, 640), V(x, low, 590), V(x, low, 640)]), 'dirt'); }
  box(d0, d1, Z0, DRAIN.z0 - 1, OLD_TOWN - 1.1); box(X0, d0, 643, WALL_Z); box(d1, 325, 643, WALL_Z); box(343, X1, 643, WALL_Z); box(325, 343, 643, 683); box(325, 343, 707, WALL_Z);
  box(GOLF.x0, GOLF.x1, WALL_Z - 1, GOLF.z1); // the minigolf deck is a block, not a table
}
// ------------------------------------------------------------------ wall, ramps, steps
function seaWall(b: WorldBuilder, kit: Kit): void {
  const gaps: [number, number][] = [...RAMPS.map(([x, w]) => [x - w, x + w] as [number, number]), ...SLOPES.map((s) => [s.x0, s.x1] as [number, number]), [LIDO.x - LIDO.hw, LIDO.x + LIDO.hw], [DRAIN.x - DRAIN.hw, DRAIN.x + DRAIN.hw], [PIER.x0, PIER.x1], [GOLF.x0, GOLF.x1]];
  floor(b, rect(X0, WALL_Z, X1, 790), beachY, Sweet.sand, { cell: 14, surface: 'sand', holes: [] }); b.ground(rect(X0, WALL_Z, X1, 789.5), beachY, true);
  let x = X0; for (const [a, c] of [...gaps, [X1, X1] as [number, number]].sort((p, q) => p[0] - q[0])) {
    while (x < a - 0.1) { const e = Math.min(a, x + 26); b.chunkAt((x + e) / 2, 770); b.wall(x, WALL_Z, e, WALL_Z, -0.6, F + 0.02, Sweet.wallSea, x, 0.4, 1); b.beam(x, F + 0.1, WALL_Z - 0.3, e, F + 0.1, WALL_Z - 0.3, 0.6, Sweet.white, 0.22); if (e - x > 9) marks(b, V(x + 3, F - 0.35, WALL_Z + 0.06), V(e - 3, F - 0.35, WALL_Z + 0.06), 10, Neo.bulb, 0.15); b.solid((x + e) / 2, F - 2.55, WALL_Z - 1, (e - x) / 2 + 0.3, 2.5, 1, 'concrete'); x = e; }
    x = Math.max(x, c);
  }
  for (const [c, w] of RAMPS) { const l = 27, drop = F - beachY(c, WALL_Z + l) + 0.05; b.at(c, F - drop, WALL_Z + l / 2, 0, () => wedge(b, w * 2, l, drop, Look.concreteFloor, Sweet.wallSea, 'concrete')); b.ground(rect(c - w, WALL_Z, c + w, WALL_Z + l), (_x, z) => F - (drop * (z - WALL_Z)) / l, true); for (const s of [-1, 1]) { b.beam(c + s * w, F + 0.02, WALL_Z, c + s * w, F - drop + 0.04, WALL_Z + l, 0.14, Sweet.white); marks(b, V(c + s * w, F + 0.14, WALL_Z), V(c + s * w, F - drop + 0.16, WALL_Z + l), 2.7); pierLamp(b, c + s * (w + 0.8), F, WALL_Z - 1.2); } }
  { const { x: c, hw, l } = LIDO, drop = F - beachY(c, WALL_Z + l) + 0.05; b.at(c, F, WALL_Z, 0, () => steps(b, hw * 2, l, drop, withMat(Look.concreteFloor, { col: 0xa39b8c, col2: 0x6d675c }), { n: 9, edge: Sweet.white })); b.ground(rect(c - hw, WALL_Z, c + hw, WALL_Z + l), (_x, z) => F - (drop * (z - WALL_Z)) / l, true); for (const s of [-1, 1]) { b.beam(c + s * hw, F + 0.02, WALL_Z, c + s * hw, F - drop + 0.06, WALL_Z + l, 0.16, Sweet.white); marks(b, V(c + s * hw, F + 0.16, WALL_Z), V(c + s * hw, F - drop + 0.2, WALL_Z + l), 2.8); } for (const x of [-24, -8, 8, 24]) pierLamp(b, c + x, F, WALL_Z - 1); }
  for (const [x, z, t, m] of [[262, 777, 'LIDO', Sign.blue], [-234, 776.6, 'SLIPWAY', Sign.white]] as const) b.at(x, F, z, Math.PI, () => { const w = t.length * 0.95 + 0.6; for (const s of [-1, 1]) b.cyl(s * w, 0, 0, 0.14, 8.6, Sweet.steel, { seg: 6, r2: 0.1, cap: false }); for (const y of [6.55, 8.4]) b.beam(-w, y, 0, w, y, 0, 0.12, Sweet.steel); say(b, t, 0, 6.72, -0.1, 0, 1.55, m, { max: w * 1.86, side: Sweet.steel }); say(b, t, 0, 6.72, 0.1, Math.PI, 1.55, m, { max: w * 1.86 }); });
}
/** White on a green board, lit a little. */
const GO = mat(0xf2efe4, { kind: 7, glow: 0.34 });
/** Sand banked up to the promenade on both sides of the pier. Wide, lit at the edges, with chevrons that point up. */
function slopes(b: WorldBuilder, kit: Kit): void {
  const z1 = WALL_Z + SLOPE_L, sand = Sweet.sand;
  for (const s of SLOPES) {
    const Y = (x: number, z: number) => slopeY(s, x, z), foot = Y(s.x1, z1), n = Math.round((s.x1 - s.x0) / 13), X = (i: number) => s.x0 + ((s.x1 - s.x0) * i) / n;
    for (let i = 0; i < n; i++) for (const [a, c] of [[WALL_Z, WALL_Z + 14], [WALL_Z + 14, z1]]) { b.chunkAt((X(i) + X(i + 1)) / 2, (a + c) / 2); b.flat([[X(i), c], [X(i + 1), c], [X(i + 1), a], [X(i), a]], Y, sand); }
    b.hull([V(s.x0, F, WALL_Z - 0.5), V(s.x1, F, WALL_Z - 0.5), V(s.x0, F, WALL_Z), V(s.x1, F, WALL_Z), V(s.x0, foot, z1), V(s.x1, foot, z1), V(s.x0, -3, WALL_Z - 0.5), V(s.x1, -3, WALL_Z - 0.5), V(s.x0, -3, z1), V(s.x1, -3, z1)], 'sand'); b.ground(rect(s.x0, WALL_Z, s.x1, z1), Y, true);
    if (s.hip) { const e = s.x1 + s.hip, T: P2[] = [[s.x1, z1], [e, WALL_Z], [s.x1, WALL_Z]], h = Y(e, WALL_Z); b.chunkAt(s.x1 + 4, WALL_Z + 8); b.flat(T, Y, sand); b.hull([V(s.x1, F, WALL_Z), V(s.x1, foot, z1), V(e, h, WALL_Z), V(s.x1, -3, WALL_Z), V(s.x1, -3, z1), V(e, -3, WALL_Z)], 'sand'); b.ground(T, Y, true); }
    // chevrons up the middle of the lane that everybody takes, a strip of light where the sand meets the promenade
    const west = s.x1 < 60, lanes = west ? [-14, -41] : [127, 146]; for (const x of lanes) for (let i = 0; i < 4; i++) { const z = z1 - 4 - i * 5.6; b.chunkAt(x, z); chevron(b, x, z, 2.6, (_x, q) => Y(x, q) + 0.05); }
    b.beam(s.x0 + 0.3, F + 0.02, WALL_Z - 0.1, s.x1 - 0.3, F + 0.02, WALL_Z - 0.1, 0.3, Sweet.white, 0.06); marks(b, V(s.x0 + 0.5, F + 0.1, WALL_Z - 0.1), V(s.x1 - 0.5, F + 0.1, WALL_Z - 0.1), 4); for (let i = 0; i <= n; i += 2) { const x = X(i); if (x > s.x0 + 1 && x < s.x1 - 1) continue; pierLamp(b, x + (x < 60 ? 1.4 : -1.4) * (west ? (i ? -1 : 1) : i ? 1 : -1), F, WALL_Z - 1.4); }
    for (const [x, z] of west ? [[-14, 806], [-41, 806], [-14, 790]] : [[127, 806], [146, 804], [136, 790]]) b.lamp({ x, y: Y(x, Math.min(z, z1)) + 3.2, z, color: Candy.bulb, intensity: 1.15, radius: 16, halo: 0 });
  }
  // boards just outside the pier, read from the dark: an arrow the size of a car and two dry words
  for (const [x, z, h, k] of [[-9, 838, -Math.PI / 2, 1], [129, 838, Math.PI / 2, -1]] as const) { const y = beachY(x, z); b.at(x, y, z, h, () => {
    board(b, 8.4, 3.3, 1.5, [], { bg: 0x1f6a48 }); say(b, 'UP AND OUT', 0, 3.75, -0.06, 0, 0.78, GO, { max: 7.4 });
    { const l = k > 0 ? 2.5 : -1.2, r = k > 0 ? -1.2 : 2.5; b.quad(V(Math.max(l, r), 2.38, -0.06), V(Math.min(l, r) , 2.38, -0.06), V(Math.min(l, r), 2.82, -0.06), V(Math.max(l, r), 2.82, -0.06), GO); const p = [V(-k * 1.1, 1.85, -0.06), V(-k * 1.1, 3.35, -0.06), V(-k * 2.8, 2.6, -0.06)]; k > 0 ? b.quad(p[0], p[2], p[1], p[1], GO) : b.quad(p[2], p[0], p[1], p[1], GO); } b.lamp({ x: 0, y: 2.6, z: -3, color: 0xe8f4e0, intensity: 1.1, radius: 15, halo: 0 }); }); b.solid(x, y + 2, z, 0.3, 2.6, 3.7, 'wood'); }
}
const REFLECT = mat(0xf0b050, { kind: 7, glow: 0.5 }), BOARDS = mat(0xd9d3c4, { layer: 16, m: 4, col2: 0xb9b2a2, gloss: 0.15 }), FLAGRED = mat(0xb23a2c, { gloss: 0.05 });
/** Eighteen holes, one of them deliberate. A turf deck level with the promenade, with the seaside's best ramp at its end. */
function golf(b: WorldBuilder, kit: Kit): void {
  const { x0, x1, z1 } = GOLF; b.chunkAt((x0 + x1) / 2, 790); floor(b, rect(x0, WALL_Z, x1, z1), () => F, Sweet.turf, { cell: 26, surface: 'grass' }); b.ground(rect(x0, WALL_Z, x1, z1), F, true);
  b.wall(x0, z1, x1, z1, -2, F, Sweet.wallSea, 0, 0.4, 1); b.wall(x1, z1, x1, WALL_Z, -2, F, Sweet.wallSea, 0, 0.4, 1); b.wall(x0, WALL_Z, x0, z1, -2, F, Sweet.wallSea, 0, 0.4, 1); b.beam(x0, F + 0.05, z1 - 0.1, x1, F + 0.05, z1 - 0.1, 0.24, Sweet.white, 0.12); marks(b, V(x0 + 2, F + 0.18, z1 - 0.1), V(x1 - 2, F + 0.18, z1 - 0.1), 6);
  // the big one: up the curved lip and off the end of the deck, over the slipway
  b.at(GOLF_RAMP.x, F, GOLF_RAMP.z, GOLF_RAMP.heading, () => { wedge(b, 9, 17, 2.7, withMat(Sweet.turf, { col: 0x6e7753, col2: 0x5f6846 }), BOARDS, 'wood', { back: 0.6, edge: Neo.bulb }); for (let i = 0; i < 4; i++) chevron(b, 0, 6 - i * 4, 2.4, (_x, q) => (2.7 * (8.5 - q)) / 17 + 0.03, { wide: 1, m: withMat(ARROW, { col: 0xe9e2cf, col2: 0xcfc6b0 }) }); });
  { const { x: gx, z: gz, heading: h } = GOLF_RAMP, dx = -Math.sin(h), dz = -Math.cos(h); b.ground(rectAt(gx, gz, 9, 17, h), (x, z) => F + (2.7 * ((x - gx) * dx + (z - gz) * dz + 8.5)) / 17, true); }
  // small ramps and lanes with white kerbs that break nothing
  for (const [x, z, w, l, h, a] of [[-100, 800, 5, 6, 1, 1.2], [-78, 792, 5, 6, 1, 1.7], [-172, 801, 4.5, 5, 0.9, -1.4]] as const) { b.at(x, F, z, a, () => wedge(b, w, l, h, withMat(Sweet.turf, { col: 0x80875f, col2: 0x6f7550 }), Sweet.timber, 'wood', { back: 3, edge: Neo.bulb })); }
  for (const [x, z, a] of [[-92, 793, 0.3], [-109, 798, -0.4], [-130, 800.5, 0.2], [-168, 797, 0.5]] as const) b.at(x, F + 0.02, z, a, () => { b.det(() => { b.flat([[-1.1, 4], [1.1, 4], [1.1, -4], [-1.1, -4]], 0, withMat(Sweet.turf, { col: 0x7d875c, col2: 0x6f784f })); b.cyl(0, 0, -3.2, 0.2, 0.02, Look.black, { seg: 6 }); b.beam(0, 0, -3.2, 0, 2.4, -3.2, 0.05, Sweet.white); b.quad(V(0, 2.4, -3.2), V(0.9, 2.1, -3.2), V(0.9, 2.1, -3.2), V(0, 1.8, -3.2), FLAGRED); b.quad(V(0.9, 2.1, -3.2), V(0, 2.4, -3.2), V(0, 1.8, -3.2), V(0.9, 2.1, -3.2), FLAGRED); }); });
  for (const [n, x, z, h, rad] of [['cc_windmill', -119, 801, 0.5, 2.2], ['cc_flamingo', -172, 783.4, 0.7, 1.4], ['cc_golfball', -91, 802.6, 0, 1.6], ['cc_flamingo', -143, 802, -0.6, 1.4]] as const) { b.model(n, x, F, z, h); b.solid(x, F + 2.4, z, rad, 2.4, rad, 'wall'); b.lamp({ x, y: F + 3.5, z: z - rad - 1, color: n === 'cc_flamingo' ? Candy.pink : Candy.bulb, intensity: 1.1, radius: 12, halo: 0 }); }
  b.at(-162, F, 779.2, 0, () => { for (const s of [-13, 13]) b.beam(s, 0, 0, s, 5.4, 0, 0.2, Sweet.steelDark); b.box(0, 5, 0, 27, 2.3, 0.3, mat(0x2f5140, { layer: 16, m: 4, col2: 0x28463a, gloss: 0.2 }), { bottom: true }); say(b, 'PAR FOR THE COARSE', 0, 5.5, -0.18, 0, 1.3, withMat(Sign.white, { glow: 0.26 }), { deep: 0 }); say(b, 'MINI GOLF', 0, 5.5, 0.18, Math.PI, 1.3, withMat(Sign.white, { glow: 0.26 })); bulbs(b, [V(13.3, 5.1, -0.2), V(-13.3, 5.1, -0.2), V(-13.3, 7.2, -0.2), V(13.3, 7.2, -0.2), V(13.3, 5.1, -0.2)], 1.1, 0.13, Neo.bulb, 9); });
  for (const [x, z] of [[-76, 780], [-151, 803.6], [-106, 804.4], [-182, 804]] as const) put(b, 'palm', x, z, x, { y: F }); for (const [t, x, z, h] of [['sign_arrow', -72, 799, 0.9], ['bush', -66, 803, 0], ['kiosk', -98, 803, 0.3], ['bench', -84, 781, Math.PI], ['bin', -81, 781, 0], ['table_umbrella', -106, 802, 0], ['cafe_chair', -104.4, 802, 1.6], ['bush', -150, 802, 0], ['bush', -156, 803, 1], ['bush', -166, 804, 0], ['bush', -120, 804, 2], ['fence_wood', -165, 785, 1.57], ['fence_wood', -165, 798, 1.57]] as const) put(b, t, x, z, h, { y: F });
  for (const x of [-70, -96, -122, -148, -174]) pierLamp(b, x, F, 805);
}

// ------------------------------------------------------------------ on the sand
function sands(b: WorldBuilder, kit: Kit, r: Rng): void {
  const T = (t: string, x: number, z: number, h: number) => put(b, t, x, z, h, faded(t, x, z));
  // beach huts: the wheel comes straight through the big colony
  for (const z of [808, 822, 836]) for (let x = 154; x < 238; x += 7.4) { if (z === 808 && x > 226) continue; if (Math.abs(x - DRAIN.x) < 5 && z < 820) continue; T('beach_hut', x, z + Math.sin(x) * 0.6, r.range(-0.08, 0.08) + (z === 822 ? Math.PI : 0)); }
  for (let x = 316; x < 420; x += 12.4) T('beach_hut', x, 800 + Math.sin(x * 0.4) * 1.4, Math.PI + r.range(-0.08, 0.08)); for (let i = 0; i < 6; i++) T('beach_hut', -216 + i * 6.4, 787, r.range(-0.08, 0.08));
  for (const [x, z] of [[-256, 802], [-72, 832], [300, 822], [388, 826], [470, 806], [566, 824], [646, 790]] as const) T('guard_tower', x, z, r.range(-0.3, 0.3));
  for (const [x0, z0, n] of [[-84, 826, 4], [246, 822, 4], [330, 814, 3], [400, 812, 4]] as const) for (let i = 0; i < n; i++) { const h = Math.PI + r.range(-0.4, 0.4); if ((i < 3 || x0 === 246) && !(x0 === 400 && i === 2)) T('deck_chair', x0 + i * 1.7, z0 + (i % 2) * 1.6, h); if (i % 3 === 1) T('table_umbrella', x0 + i * 1.7, z0 + 3.4, 0); }
  for (const [x, z, h] of [[290, 838, 0.4], [294, 840, 0.7], [298, 838, 0.2], [302, 841, 0.6], [-74, 830, 2], [-70, 832, 2.3], [462, 846, -0.4], [467, 848, -0.7]] as const) T('swan', x, z, h);
  // giant sandcastle, upturned boats, a ramp of planks over them
  { const x = 452, z = 818, y = beachY(x, z); b.model('cc_castle', x, y - 0.3, z, 0.3); b.solid(x, y + 1.6, z, 3.6, 1.8, 3.6, 'sand'); b.lamp({ x, y: y + 5, z: z - 7, color: Candy.bulb, intensity: 1, radius: 14, halo: 0 }); put(b, 'floodlight', x + 8, z - 7, 2.2); b.at(x - 9, y, z - 6, Math.PI + 0.3, () => board(b, 4, 1.3, 1.1, ['1ST OF 1'], { bg: 0x35566a })); }
  const J = BOAT_JUMP, y = beachY(J.x, J.z); b.at(J.x, y - 0.05, J.z, J.heading, () => wedge(b, J.w, J.l, J.h, withMat(Sweet.planks, { col: 0xa8977f }), Sweet.timber, 'wood', { back: 0.5, edge: Neo.bulb })); b.ground(rect(J.x - J.l / 2, J.z - J.w / 2, J.x + J.l / 2, J.z + J.w / 2), (x) => y + (J.h * (x - J.x + J.l / 2)) / J.l, true); for (const s of [-1, 1]) pierLamp(b, J.x - J.l / 2, y, J.z + s * (J.w / 2 + 1.4));
  for (const [x, z, h, c] of [[563, 806, 1.5, 0xa8483a], [567.5, 807, 1.6, 0x5f8f8a], [572, 805.6, 1.5, 0xc9a25c], [576.5, 806.6, 1.7, 0x4f6f94], [581, 806, 1.5, 0xdcd6c8], [-254, 783, 0.4, 0x5f8f8a], [-250, 782, 0.6, 0xa8483a], [-258, 784, 0.3, 0xc9a25c], [176, 798, 1.2, 0x4f6f94], [-92, 833, 2, 0xdcd6c8], [430, 806, 0.8, 0xa8483a]] as const) { put(b, 'rowboat', x, z, h, { y: b.groundY(x, z), tint: c }); }
  tide(b);
  mile(b, kit, r); traces(b);
  // the run along the water: posts with a glow stripe every so often, so that the dark sand has edges
  for (let x = -240; x < 690; x += 36) { if (x > PIER.x0 - 8 && x < PIER.x1 + 8) continue; const z = shoreZ(x) - 21, q = b.groundY(x, z); if (Math.abs(x - LIGHTHOUSE.x) < 40) continue; b.beam(x, q - 0.3, z, x, q + 1.5, z, 0.2, Sweet.timber); b.box(x, q + 1.12, z, 0.23, 0.2, 0.23, REFLECT); b.lamp({ x, y: q + 1.6, z, color: x % 72 ? Candy.pink : Candy.mint, intensity: 0.7, radius: 13, halo: 1 }); }
}
/** The long way from the lighthouse to the pier, close to the water, where one can go flat out: every 60 metres somebody has left something that has to go. Only things that break, none of them on a way of the rivals. */
function tide(b: WorldBuilder): void {
  const T = (t: string, x: number, off: number, h = 0, scale = 1) => { const z = shoreZ(x) - off, y = t === 'caravan' ? Math.min(...[-2, 0, 2].flatMap((i) => [-1.2, 1.2].map((k) => b.groundY(x + i, z + k)))) : b.groundY(x, z); /* on a slope its wheels dig in rather than hang */ put(b, t, x, z, h, { y, scale, ...faded(t, x, z) }); }, Q = Math.PI / 2;
  // a net across the way with a game on, two umpires' chairs and no players
  const net = (x: number, off: number): void => { for (const k of [-1, 0, 1]) T('fence_chain', x, off + k * 3.1, Q); for (const k of [-5, 5]) T('stringpole', x, off + k, 0, 0.55); T('deck_chair', x + 3, off + 6.4, Q); T('deck_chair', x - 3, off + 6.4, -Q); };
  // a castle nobody asked for, 5 metres high, with its village
  const castle = (x: number, off: number, s: number): void => { T('sandcastle', x, off, x, s); for (let i = 0; i < 5; i++) { const a = i * 1.257 + x; T('sandcastle', x + Math.sin(a) * s * 1.9, off + Math.cos(a) * s * 1.7, a, 0.9 + (i % 3) * 0.35); } };
  // a fence of driftwood with gaps, and the wood it was made of
  const drift = (x: number, off: number): void => { for (let i = 0; i < 4; i++) T('fence_wood', x + (i % 2) * 5.5, off + 5 - i * 3.3, Q + 0.2 * (i % 2 ? 1 : -1)); T('logpile', x + 12, off + 3, 0.5); T('logpile', x - 7, off - 3, 1.2); };
  T('caravan', 650, 13, 1.1); T('table_umbrella', 645, 14); T('surf_rack', 641, 12, 0.4);
  castle(612, 14, 2.4); drift(560, 9); castle(507, 9, 3.2);
  T('surf_rack', 484, 9, 1.4); T('surf_rack', 481, 13, 1.7); T('surf_rack', 487, 6, 1.2); T('gelato_cart', 477, 7, 0.6);
  net(440, 9); T('caravan', 388, 8, 1.9); T('tent', 381, 6, 0.4); T('tent', 383, 12, 1); T('bonfire', 376.5, 9); castle(358, 9, 2.8);
  drift(316, 11); net(268, 11); T('rowboat', 256, 8, 1.2); T('rowboat', 252, 11, 1.5); T('rowboat', 214, 10, 1.4); T('rowboat', 209, 8, 1.7); T('swan', 204, 11, 1.2); drift(176, 10); castle(136, 11, 2.2);
  // lanterns' light, or nobody sees it coming at night
  for (const x of [612, 507, 440, 380, 268]) { const z = shoreZ(x) - 9; b.lamp({ x: x + 4, y: beachY(x, z) + 3.2, z, color: Candy.bulb, intensity: 1, radius: 14, halo: 0 }); }
}
/** What a summer leaves behind: tyre tracks where everybody drives, a line of weed and sticks where the tide stopped, towels. Flat, nothing to hit. */
function traces(b: WorldBuilder): void {
  const rut = mat(0xb39b75, { layer: 14, m: 2.3, col2: 0x8f7c5d, gloss: 0.03, variant: 'terrain' }), Y = (x: number, z: number) => beachY(x, z) + 0.03;
  for (const [p, off] of [[[[-30, 808], [-56, 818], [-120, 821], [-186, 819], [-226, 808]], 0], [[[-226, 812], [-150, 829], [-90, 824], [-40, 813]], 0], [[[286, 812], [320, 818], [380, 817], [432, 808]], 0], [[[290, 824], [352, 820], [398, 822], [450, 812], [500, 813], [536, 818], [600, 808]], 0], [[[146, 814], [156, 829], [200, 829], [240, 811]], 0]] as [[number, number][], number][]) {
    const P: V3[] = []; for (let i = 0; i + 1 < p.length; i++) { const at = (k: number) => p[Math.max(0, Math.min(p.length - 1, k))], [a, c, d, e] = [at(i - 1), at(i), at(i + 1), at(i + 2)], n = Math.ceil(Math.hypot(d[0] - c[0], d[1] - c[1]) / 6); for (let k = 0; k < n; k++) { const s = k / n, f = (j: 0 | 1) => 0.5 * (2 * c[j] + (d[j] - a[j]) * s + (2 * a[j] - 5 * c[j] + 4 * d[j] - e[j]) * s * s + (3 * c[j] - a[j] - 3 * d[j] + e[j]) * s * s * s); P.push(V(f(0) + off, 0, f(1))); } }
    for (const g of [-0.78, 0.78]) for (let i = 0; i + 1 < P.length; i += 8) { const q = P.slice(i, i + 9), side = (o: number) => q.map((c, k) => { const a = q[Math.max(0, k - 1)], d = q[Math.min(q.length - 1, k + 1)], l = Math.hypot(d.x - a.x, d.z - a.z) || 1, x = c.x - ((d.z - a.z) / l) * o, z = c.z + ((d.x - a.x) / l) * o; return V(x, Y(x, z), z); }); b.chunkAt(q[0].x, q[0].x < 160 ? 799 : q[0].z); /* into the piece of land behind the huts, which is there anyway: no draw call of its own */ b.strip(side(g - 0.13), side(g + 0.13), rut, { aoL: 0.72, aoR: 0.96 }); }
  }
  const weed = mat(0x8d8064, { layer: 39, m: 1, kind: 11 }), R = layerRect('leafAtlas', 'twig_dry'), flat = (x: number, z: number, w: number, d: number, a: number, m: Mat, y: number, r: readonly number[] = [0, 0, 1, 1]) => { const c = Math.cos(a), s = Math.sin(a), q = (i: number, k: number) => { const px = x + (i * w * c) / 2 + (k * d * s) / 2, pz = z - (i * w * s) / 2 + (k * d * c) / 2; return V(px, Y(px, pz) + y, pz); }; b.chunkAt(x, z); b.quad(q(-1, 1), q(1, 1), q(1, -1), q(-1, -1), m, r[0], r[1], r[2], r[3]); };
  for (let i = 0, x = -240; x < 690; x += 8 + ((i * 37) % 11), i++) { if (x > PIER.x0 - 4 && x < PIER.x1 + 4) continue; const z = shoreZ(x) - 14 - 1.8 * Math.sin(x * 0.13) - (i % 3), s = 1 + ((i * 13) % 7) / 6; flat(x, z, s * 1.7, s, i * 1.9, weed, 0.01, [R.u0, R.v0, R.u1, R.v1]); }
  for (const [x, z, a, c] of [[-79, 829.5, 0.3, 0x8fa9b5], [-81.5, 830, 0.1, 0xb5533f], [247.6, 826.4, -0.2, 0xd9c27e], [250.4, 827, 0.2, 0x3f5f78], [331, 818.6, 0.1, 0xc9c1b2], [334.4, 819, -0.3, 0x7d9a86], [402, 816.6, 0.2, 0xb5533f], [405.4, 817, 0, 0xd9d3c4], [130, 847.4, 0.5, 0x3f5f78], [141, 846.5, -0.4, 0xd9c27e], [521, 831, 0.7, 0x8fa9b5], [589.5, 822.5, 0.2, 0xb5533f]] as const) flat(x, z, 1, 1.9, a, mat(c, { gloss: 0 }), 0.02);
}
/** The eastern beach, 350 metres of it: something to hit or to jump over every couple of seconds, on the line that people really drive. */
function mile(b: WorldBuilder, kit: Kit, r: Rng): void {
  const T = (t: string, x: number, z: number, h = 0) => put(b, t, x, z, h, faded(t, x, z));
  // dunes that work from both sides
  for (const D of DUNES) dune(b, D);
  // where the wheel comes down from the pier: somebody's holiday
  for (const [t, x, z, h] of [['windbreak', 124, 843, 0.2], ['sandcastle', 134, 845, 0], ['sandcastle', 146, 842, 1], ['deck_chair', 127, 846, 2.8], ['table_umbrella', 138, 848, 0]] as const) T(t, x, z, h);
  // three fires, chairs all round, nobody in them
  for (const [x, z, n] of [[338, 838, 6], [548, 827, 5], [672, 806, 4]] as const) { T('bonfire', x, z, x); for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2 + x, q = 4.2, h = a + r.range(-0.3, 0.3); if (i < n - 1) T('deck_chair', x + Math.sin(a) * q, z + Math.cos(a) * q, h); } T('crate', x + 6, z - 2.4, 0.4); if (n > 4) T('crate', x - 5.6, z - 3.2, 1); }
  // the sandcastle contest, in two rows across the way
  for (let i = 0; i < 10; i++) if (i % 5 < 4) T('sandcastle', 404 + (i % 5) * 6.4 + (i > 4 ? 3 : 0), (i > 4 ? 840 : 830) + Math.sin(i * 2.3) * 1.6, i * 1.3); for (const [x, z] of [[398, 822.6], [406, 822.2], [434, 847], [426, 847.6]] as const) T('windbreak', x, z, r.range(-0.15, 0.15));
  for (const [x, z] of [[478, 826], [484, 819], [602, 812], [610, 809], [640, 806]] as const) T('sandcastle', x, z, x); for (const [x, z, h] of [[516, 830, 1.3], [519, 823, 1.5], [588, 818, 1.7], [594, 814, 1.2]] as const) T('windbreak', x, z, h); for (const [x, z] of [[523, 827], [591, 820]] as const) T('table_umbrella', x, z);
  // the moon stands behind them, so they need light of their own: lanterns over the contest, a warm glow by the others
  for (const x of [409, 425]) { const P = [823.5, 850].map((z) => V(x, beachY(x, z), z)); for (const p of P) b.prop('stringpole', p.x, p.z, Math.PI / 2, { y: p.y, scale: 0.83, tint: 0xd9d4c8 }); festoon(b, V(x, P[0].y + 5.3, P[0].z), V(x, P[1].y + 5.3, P[1].z), 0.7, 7); for (const z of [832, 842]) b.lamp({ x: x - 5, y: beachY(x, z) + 3.4, z, color: Candy.bulb, intensity: 1.15, radius: 14, halo: 0 }); }
  for (const [x, z] of [[475, 822], [600, 814], [634, 809], [135, 849]] as const) b.lamp({ x, y: beachY(x, z) + 3.2, z, color: Candy.bulb, intensity: 1.05, radius: 14, halo: 0 });
  // huts at the far end, and boards where the beach bends away from the sea
  for (let i = 0; i < 6; i++) T('beach_hut', 598 + i * 6.6, 786.5 + Math.sin(i) * 0.5, Math.PI + r.range(-0.08, 0.08)); for (const [x, z, h] of [[652, 812, 1.35], [660, 809.4, 1.1], [668, 806, 0.85]] as const) T('sign_arrow', x, z, h);
}
/** A flat-topped heap of sand: up, over, down, the same from both ends. */
function dune(b: WorldBuilder, D: Dune): void {
  const { x, z, w, up, top, h, heading } = D, L = up + top / 2, W = w / 2, m = withMat(Sweet.sand, { col: 0xccb58e }), side = Sweet.sand, y = beachY(x, z), at = (q: number) => (q > top / 2 ? h * (1 - (q - top / 2) / up) : q < -top / 2 ? h * (1 - (-q - top / 2) / up) : h), foot = -1.2;
  b.at(x, y, z, heading, () => {
    const Q = [L, top / 2, -top / 2, -L]; for (let i = 0; i < 3; i++) { const a = Q[i], c = Q[i + 1]; b.quad(V(-W, at(a), a), V(W, at(a), a), V(W, at(c), c), V(-W, at(c), c), m, 0, 0, w / m.us, (a - c) / m.vs); }
    for (const s of [-1, 1]) { const o = 3.2, A = V(s * W, h, top / 2), B = V(s * W, h, -top / 2), C = V(s * (W + o), foot, -top / 2), E = V(s * (W + o), foot, top / 2), F0 = V(s * W, 0, L), G = V(s * W, 0, -L), q = (p: V3[]) => (s > 0 ? b.quad(p[0], p[1], p[2], p[3], side, 0, 0, 1.5, 0.6) : b.quad(p[1], p[0], p[3], p[2], side, 0, 0, 1.5, 0.6)); q([E, C, B, A]); q([F0, E, A, A]); q([C, G, B, B]); marks(b, V(s * (W - 0.1), 0.12, L), V(s * (W - 0.1), h + 0.12, top / 2), 3.4); marks(b, V(s * (W - 0.1), h + 0.12, -top / 2), V(s * (W - 0.1), 0.12, -L), 3.4); }
    b.hull([L, -L].flatMap((q) => [-W, W].flatMap((s) => [V(s, 0, q), V(s, -1.5, q)])).concat([top / 2, -top / 2].flatMap((q) => [V(-W, h, q), V(W, h, q), V(-W - 3.2, foot, q), V(W + 3.2, foot, q)])), 'sand');
  });
  const dx = -Math.sin(heading), dz = -Math.cos(heading); b.ground(rectAt(x, z, w, L * 2, heading), (px, pz) => Math.max(beachY(px, pz), y + at((px - x) * dx + (pz - z) * dz)), true); for (const s of [-1, 1]) b.lamp({ x: x + dx * s * (L + 2), y: y + 2.6, z: z + dz * s * (L + 2), color: Candy.bulb, intensity: 0.8, radius: 12, halo: 0 });
}
function lighthouse(b: WorldBuilder, kit: Kit): void {
  const { x, z } = LIGHTHOUSE, y = b.groundY(x, z); b.model('cc_lighthouse', x, y, z, Math.PI); b.solid(x, y + 6, z, 3.4, 7, 3.4, 'wall'); b.at(x, y, z, Math.PI, () => b.solid(6.6, 1.6, 1.5, 3, 2, 2.5, 'wall')); b.lamp({ x, y: y + 28, z, color: 0xffe6b0, intensity: 0.3, radius: 2, halo: 9 }); b.lamp({ x: x - 6, y: y + 3, z: z - 7, color: Candy.bulb, intensity: 1.4, radius: 18, halo: 0 });
  // boulders round the foot of the mound
  for (let i = 0; i < 15; i++) { const a = (i / 15) * Math.PI * 2 + 0.2; if (a > 3.4 && a < 4.9) continue; const q = 25 + 4 * Math.sin(i * 2.3), px = x + Math.cos(a) * q, pz = z + Math.sin(a) * q, s = 1.7 + 1.3 * Math.abs(Math.sin(i * 1.7)), g = b.groundY(px, pz), n = 6, ring = (rr: number, h: number, o: number) => Array.from({ length: n }, (_, k) => V(px + Math.cos((-k / n) * Math.PI * 2 + o) * rr * (1 + 0.2 * Math.sin(k * 2.1 + i)), g + h, pz + Math.sin((-k / n) * Math.PI * 2 + o) * rr * (1 + 0.2 * Math.cos(k * 1.7 + i)))), A = ring(s, -0.6, i), B = ring(s * 0.72, s * 0.75, i + 0.3); { const k = s * 0.66; b.model('ri_rock_a', px, g + s * 0.78 - k * 2, pz, i * 1.7, { scale: k }); } b.hull([...A, ...B], 'dirt'); }
  b.at(686, b.groundY(686, 778), 778, -2.5, () => { board(b, 4.4, 1.5, 1.4, ['NO LOITERING', 'KEEPER GONE'], { bg: 0x35566a }); });
  for (const [t, px, pz, h] of [['bench', 700, 822, 1.2], ['crate', 706, 795, 0.2], ['crate', 707.4, 795.6, 0.5], ['barrel', 709, 794, 0], ['pallet', 728, 800, 0.3], ['crate', 660, 756, 0.1], ['fence_wood', 668, 752, 2.4], ['fence_wood', 670.4, 754.2, 2.4]] as const) put(b, t, px, pz, h); for (const [px, pz] of [[652, 736], [664, 762], [682, 782]] as const) put(b, 'lamp', px + 7, pz - 3, 2.2);
}
/** East and west of the town: palms, hoardings, a filling station that chains nicely. */
function seaSide(b: WorldBuilder, kit: Kit, r: Rng): void {
  // SALTY FUEL, by the west end of the boulevard
  b.at(-243, F, 694, -2.2, () => { b.box(0, 5, 0, 15, 0.8, 9, Sweet.white, { bottom: true, bevel: 0.15 }); for (const s of [-1, 1]) b.box(s * 5.4, 0, 0, 0.5, 5, 0.5, Sweet.white, { solid: 'wall' }); b.neonBand(rect(-7.5, -4.5, 7.5, 4.5), 5.4, mat(0xb03a2c, { gloss: 0.5 }), 0.34, 0.02); say(b, 'LAST GAS', 0, 6.1, -4.3, 0, 1.4, Sign.red, { deep: 0.16 }); for (const x of [-3.4, 3.4]) b.beam(x, 5.8, -4.12, x, 7.4, -4.12, 0.08, Sweet.steelDark); for (const x of [-4.5, 0, 4.5]) { b.box(x, 4.86, 0, 2.4, 0.14, 1, Neo.cream, { bottom: true }); b.lamp({ x, y: 4.4, z: 0, color: 0xfff0d8, intensity: 1.1, radius: 12, halo: 0 }); } for (const x of [-3, 0, 3]) put(b, 'gas_pump', x, 0, 0, { y: 0 }); put(b, 'barrel', 6.6, 2.4, 0, { y: 0 }); put(b, 'barrel', 6.9, 1.2, 0, { y: 0 }); put(b, 'vending_machine', -7, 5.4, 0, { y: 0 }); });
  for (const [x, z, h, i] of [[-300, 654, -0.7, 7], [596, 700, 2.6, 0], [740, 575, 2.4, 1], [796, 470, 2.9, 7], [36, 498, Math.PI, 1], [-300, 520, -2.2, 0]] as const) { const y = b.groundY(x, z); kit.billboard(x, y + 4.6, z, h, 13, 6.6, Pics.billboards[i], { legs: 4.6, power: 0.3 }); }
  for (let i = 0; i < 16; i++) { const x = 566 + i * 14 + r.range(-3, 3), z = 684 - i * 11.4 + r.range(-6, 6); put(b, i % 4 === 3 ? 'bush' : 'palm', x - 14, z - 22, i); }
  for (const [x, z] of [[-300, 690], [-286, 706], [-276, 730], [-250, 760], [-316, 700], [600, 746], [622, 738], [676, 700], [700, 676]] as const) put(b, 'palm', x, z, x);
}

// ------------------------------------------------------------------ along the kerbs
function streets(b: WorldBuilder, g: LaneGraph, r: Rng): void {
  for (const s of g.segments) {
    if (!MINE.has(s.road) || s.road.startsWith('cpier')) continue; const wide = s.road === 'cblvd', L = lengthOf(s.pts), small = s.road === 'cmarz' || s.road === 'cnougat';
    const inTown = (x: number, z: number) => x > X0 + 2 && x < X1 - 2 && z > 540 && z < 776, open = (x: number, z: number) => b.isClear(x, z, 1.4) && !(z > 768 && x > PIER.x0 + 30 && x < PIER.x1 - 30);
    // the palm line in the middle of the boulevard, with double lamps between
    if (wide || s.road === 'cparade') { const step = wide ? 16 : 0; if (wide) middle(b, s.pts); if (wide) for (let q = 7, i = 0; q < L - 6; q += step, i++) { const { p, d } = along(s.pts, q); put(b, i % 3 === 1 ? 'lamp_double' : 'palm', p.x, p.z, i % 3 === 1 ? Math.atan2(-d.x, -d.z) + Math.PI / 2 : i * 1.7, { y: p.y + 0.02 }); if (i % 3 !== 2 && q + 9 < L) { const m = along(s.pts, q + 7 + (i % 2) * 2).p; put(b, 'bush', m.x, m.z, i * 2.3, { y: m.y + 0.02 }); } } }
    for (const side of [1, -1] as const) {
      const y = (x: number, z: number, q: number) => (inTown(x, z) ? undefined : along(s.pts, q).p.y); const at = (t: string, x: number, z: number, h: number, q: number) => { const v = y(x, z, q); put(b, t, x, z, h, v === undefined ? {} : { y: Math.min(v, b.groundY(x, z) + 0.05) }); };
      if (!small) curbside(s, side, wide ? 39 : 30, inTown(s.pts[s.pts.length >> 1].x, s.pts[s.pts.length >> 1].z) ? 1.05 : 1.5, (x, z, h, q) => { if (open(x, z)) at('lamp', x, z, h, q); }, side > 0 ? 9 : 24, 4);
      else curbside(s, side, 44, 0.8, (x, z, h, q) => { if (open(x, z)) at('lamp', x, z, h, q); }, side > 0 ? 12 : 34, 6);
      let k = r.int(0, 9); curbside(s, side, wide ? 26 : 36, 1.2, (x, z, h, q) => {
        k++; if (!inTown(x, z) || !open(x, z) || r.chance(0.48)) return; if (q < 9 || q > L - 9) return; const w = k % 10;
        at(small ? (w < 4 ? 'planter' : w < 6 ? 'crate' : w < 8 ? 'bin' : 'bench') : w < 2 ? 'parking_meter' : w === 2 ? 'hydrant' : w === 3 ? 'bin' : w === 4 ? 'bench' : w === 5 ? 'newsbox' : w === 6 ? 'planter' : w === 7 ? 'mailbox' : w === 8 ? 'phonebox' : 'parking_meter', x, z, h, q);
      }, 5, 4);
      if (wide && side > 0) curbside(s, side, 21, 5.6, (x, z, h, q) => { if (inTown(x, z) && open(x, z) && z < 775) at(['palm', 'bench', 'fruit_stall', 'palm', 'table_umbrella', 'noodle_stall', 'palm', 'kiosk'][Math.round(q / 21) % 8], x, z, h, q); }, 16, 10);
    }
  }
  // roads outside the town have no kerbs: low posts with a light strip mark their edges, warm on the right, cool on the left
  for (const s of g.segments) if (MINE.has(s.road) && !s.road.startsWith('cp') && s.road !== 'cgate') for (const side of [1, -1] as const) curbside(s, side, 15, 0.9, (x, z, h, q) => { if (x > X0 - 3 && x < X1 + 3 && z > 533) return; const y = along(s.pts, q).p.y; b.chunkAt(x, z); b.beam(x, y - 0.6, z, x, y + 0.85, z, 0.16, Sweet.white); b.box(x, y + 0.6, z, 0.2, 0.2, 0.2, side > 0 ? REFLECT : withMat(REFLECT, { col: 0xf2efe6 })); void h; }, 7, 5);
  for (const j of g.junctions) if (j.signal >= 0 && j.node.startsWith('c')) for (const a of j.arms) { if (!a.lanesIn.length) continue; const rx = a.left.x - a.pos.x, rz = a.left.z - a.pos.z, l = Math.hypot(rx, rz), x = a.left.x + (rx / l) * 0.9 - a.dir.x * 0.2, z = a.left.z + (rz / l) * 0.9 - a.dir.z * 0.2; if (b.isClear(x, z)) put(b, 'trafficlight', x, z, Math.atan2(-a.dir.x, -a.dir.z)); }
  // the racing line: something loose on the inside of every fast corner
  const T = (t: string, x: number, z: number, h = 0) => put(b, t, x, z, h); line(b, 'cone', 52.6, 716, 52.6, 736, 5, 0, { y: SEA_FRONT }); line(b, 'cone', 296, 766, 330, 766, 6.8, 0, { y: SEA_FRONT }); line(b, 'cone', -150, 757.5, -178, 754, 7, 0, { y: SEA_FRONT });
  for (const [x, z] of [[-56, 742], [44, 742], [77, 770.5], [272, 741], [-84, 742], [276, 771]] as const) if (b.isClear(x, z)) { T('sign_arrow', x, z, x); T('barrier', x + 2.2, z, 0); T('barrier', x - 2.2, z, 0); }
  for (const [t, x, z, h] of [['billboard_small', -120, 768.5, Math.PI], ['billboard_small', 300, 770, Math.PI], ['billboard_small', 420, 769, Math.PI], ['bus_shelter', -110, 738.6, Math.PI], ['bus_shelter', 398, 741, Math.PI], ['bus_shelter', 172, 773.6, 0], ['barrel', 296.6, 744, 0], ['barrel', 297.8, 744.8, 0], ['barrel', 302, 743.6, 0], ['barrel', 303.2, 744.2, 0], ['barrel', 307, 743.4, 0], ['noodle_stall', 40, 773, 0], ['fruit_stall', 180, 774, 0], ['neon_sign_post', 47, 771.4, 0], ['neon_sign_post', 73, 771.4, 0], ['neon_sign_post', -84, 768, 0.2]] as const) if (t === 'barrel' || b.isClear(x, z)) T(t, x, z, h);
}
