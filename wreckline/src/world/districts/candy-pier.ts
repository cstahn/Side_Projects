/**
 * CANDY COAST, the pier: a wooden deck 200 m out to sea with a road loop, a fairground in the middle, room to drive underneath,
 * and the Long Plank, a boardwalk that leads from its far end back to the beach in the west.
 * The forecourts left and right of the entrance and the whole Long Plank are set pieces (setpieces/candy.ts): here are only holes and posts.
 */
import type { V3 } from '../../core/types';
import { mat, rect, withMat, type WorldBuilder } from '../builder';
import { offsetLine, type LaneGraph } from '../lanes';
import { along, lengthOf, stripe } from '../roads';
import '../propdefs-more';
import { line, put } from './furniture';
import type { Kit } from './kit';
import { ARROW, board as signboard, bulbs, Candy, faded, festoon, INK, lantern, Look, marks, Neo, Neon, pierLamp, say, Sign, Sweet, wedge } from './candy-build';
import { Pics, Screen, Shops } from './looks';
import { beachY, DECK, FORECOURT, PIER, PLANK, PLANK_W, SEA_FRONT, WALL_Z, WHEEL } from './candy-plan';
import { floor } from './candy-ground';

const V = (x: number, y: number, z: number): V3 => ({ x, y, z });
const { x0, x1, z1 } = PIER, F = SEA_FRONT + 0.14, Y = DECK;
/** Height of the pier: it lifts a little off the promenade. */
export const pierY = (z: number): number => (z < WALL_Z ? F : z > 789 ? Y : F + ((Y - F) * (z - WALL_Z)) / (789 - WALL_Z));

/** Where the posts stand along x. */
const DENSE = [9, 26, 43, 60, 77, 94, 111], WIDE = [8, 34, 60, 86, 112];
/** The landward third of the pier has no underside: it is boarded up and solid, all of it. What looks open is open, and what is closed says so and
 *  points to the nearer way out. Inside, behind the boards, are the two pits that the forecourts fall into. */
function underside(b: WorldBuilder, kit: Kit, under: number): void {
  const a = x0 - 1, c = x1 + 1, z = 811.2, low = -6, box = (p0: number, p1: number, q0: number, q1: number, top: number) => b.solid((p0 + p1) / 2, (low + top) / 2, (q0 + q1) / 2, (p1 - p0) / 2, (top - low) / 2, (q1 - q0) / 2, 'wood'), lip = F + 0.005;
  box(47.4, 72.6, WALL_Z - 1, 806.4, under); box(a, c, 806.3, z, under); box(a, c, WALL_Z - 1.5, 781.2, under); for (const [p, q] of [[a, x0 + 0.5], [x1 - 0.5, c]] as const) box(p, q, WALL_Z - 1.5, z, F - 0.02);
  const board = withMat(Sweet.planks, { col: 0x8a7a66, col2: 0x776a5a, gloss: 0.08, variant: 'world' }), y = (x: number) => beachY(x, z) - 0.4; for (let x = a; x < c - 1; x += 22) { b.chunkAt(x + 11, z); b.wall(x, z, x + 22, z, y(x + 11), under, board, x / 4, 0.5, 0.9); }
  for (const [x, s] of [[a, -1], [c, 1]] as const) { b.chunkAt(x, 795); const l = s < 0 ? [x, WALL_Z, x, z] : [x, z, x, WALL_Z]; b.wall(l[0], l[1], l[2], l[3], -0.6, lip, board, 0, 0.6, 1); b.quad(V(Math.min(x, x - s), lip, z), V(Math.max(x, x - s), lip, z), V(Math.max(x, x - s), lip, WALL_Z), V(Math.min(x, x - s), lip, WALL_Z), Sweet.planks, 0, 0, 0.3, 8); marks(b, V(x + s * 0.06, F + 0.7, WALL_Z + 1), V(x + s * 0.06, 0.95, z - 1), 2.4, Neo.bulb, 0.18); }
  // green boards with an arrow, each to the nearer end, and what the seaside has to say about it
  for (const [cx, k] of [[33, 1], [87, -1]] as const) b.at(cx, 1.55, z + 0.1, Math.PI, () => { const A = (p: number, q: number) => V(k * p, q, -0.05), tri = (p: V3[]) => (k < 0 ? b.quad(p[0], p[1], p[2], p[2], GO) : b.quad(p[1], p[0], p[2], p[2], GO)); for (const o of [-9, 0, 9]) { b.box(o * k, -0.75, 0, 5.2, 1.5, 0.08, mat(0x1f6a48, { gloss: 0.3 }), { skipBack: true }); const l = A(o - 2.1, 0), r = A(o + 0.9, 0), L = k > 0 ? r : l, R = k > 0 ? l : r; b.quad(V(L.x, -0.17, -0.05), V(R.x, -0.17, -0.05), V(R.x, 0.17, -0.05), V(L.x, 0.17, -0.05), GO); tri([A(o + 0.7, -0.52), A(o + 0.7, 0.52), A(o + 2.1, 0)]); } b.lamp({ x: 0, y: 1, z: -4, color: 0xe8f4e0, intensity: 1, radius: 17, halo: 0 }); });
  b.at(60, 0.65, z + 0.08, Math.PI, () => signboard(b, 9.4, 1.5, 0, ['NO WAY UP HERE'], { bg: 0xd9a63c, ink: INK, posts: false })); b.lamp({ x: 60, y: 2.4, z: z + 4, color: Candy.bulb, intensity: 1.1, radius: 15, halo: 0 });
}

/** The name over the gate: opal glass letters. */
const MARQUEE = mat(0xfff0d8, { kind: 7, glow: 0.42 });
/** White arrow on a green board, lit a little. */
const GO = mat(0xf2efe4, { kind: 7, glow: 0.34 });

export function pier(b: WorldBuilder, g: LaneGraph, kit: Kit): void {
  // ------------------------------------------------------------ the deck
  const holes = [{ x0: 8, x1: 47, z0: 781.5, z1: 805.5 }, { x0: 73, x1: 112, z0: 781.5, z1: 805.5 }], area = rect(x0, WALL_Z, x1, z1);
  floor(b, area, (_x, z) => pierY(z), withMat(Sweet.planks, {}), { cell: 24, holes, surface: 'wood' }); b.ground(area, (_x, z) => pierY(z), true);
  // its edge and what holds it up
  const under = Y - 0.7; for (const [ax, az, cx, cz] of [[x0, WALL_Z, x0, z1], [x0, z1, x1, z1], [x1, z1, x1, WALL_Z]] as const) { const L = Math.hypot(cx - ax, cz - az), n = Math.ceil(L / 24); for (let i = 0; i < n; i++) { const t = i / n, u = (i + 1) / n, p = [ax + (cx - ax) * t, az + (cz - az) * t, ax + (cx - ax) * u, az + (cz - az) * u]; b.chunkAt(p[0], p[1]); b.wall(p[0], p[1], p[2], p[3], under - 0.2, Y + 0.02, Sweet.timber, 0, 0.5, 1); } }
  for (let z = WALL_Z; z < z1 - 1; z += 24) { const c = Math.min(z1, z + 24); b.chunkAt(60, z + 12); if (z > 800) b.quad(V(x0, under, z), V(x1, under, z), V(x1, under, c), V(x0, under, c), Sweet.planksDark, 0, 0, 26, 6, 0.45, 0.45); }
  for (let z = 790; z <= 978; z += 12) { if (z > 812 && z < 836) continue; const gy = Math.max(-5.5, beachY(60, z)) - 0.5; b.chunkAt(60, z); b.beam(x0, under - 0.2, z, x1, under - 0.2, z, 0.4, Sweet.timber); for (const x of z > 836 && z < 880 ? WIDE : DENSE) { b.cyl(x, gy, z, 0.42, under - gy, Sweet.pile, { seg: 5, cap: false, ao: 0.4 }); b.solid(x, (gy + under) / 2, z, 0.4, (under - gy) / 2, 0.4, 'wall'); if (z > 836 && z < 862) b.cyl(x, gy + 1.5, z, 0.46, 0.9, mat(0xd2ccbe, { gloss: 0.1 }), { seg: 5, cap: false }); } }
  // cross-bracing round the forecourts: what falls down there stays in view and does not slide under the deck or the approach road
  for (const [ax, az, cx, cz] of [[x0, 806.4, 47.6, 806.4], [72.4, 806.4, x1, 806.4], [47.6, 780.8, 47.6, 806.4], [72.4, 780.8, 72.4, 806.4], [x0, 780.8, 47.6, 780.8], [72.4, 780.8, x1, 780.8], [x0 + 0.2, 780.8, x0 + 0.2, 806.4], [x1 - 0.2, 780.8, x1 - 0.2, 806.4]] as const) {
    const L = Math.hypot(cx - ax, cz - az), n = Math.round(L / 6.9), P = (t: number): [number, number] => [ax + (cx - ax) * t, az + (cz - az) * t], gy = beachY(60, Math.max(az, cz)) - 0.4; b.chunkAt((ax + cx) / 2, (az + cz) / 2);
    for (let i = 0; i < n; i++) { const [x, z] = P(i / n), [u, w] = P((i + 1) / n); b.beam(x, gy, z, u, under, w, 0.22, Sweet.timber); b.beam(x, under, z, u, gy, w, 0.22, Sweet.timber); b.beam(x, gy, z, x, under, z, 0.34, Sweet.timber); }
    b.beam(ax, (gy + under) / 2, az, cx, (gy + under) / 2, cz, 0.24, Sweet.timber);
  }
  underside(b, kit, under);
  // the lane under the pier: braces, lamps that somebody forgot, two tubes that show the way
  for (const z of [812, 836]) { b.beam(x0, under - 0.3, z, x1, under - 0.3, z, 0.5, Sweet.timber); marks(b, V(x0 + 2, under - 0.66, z), V(x1 - 2, under - 0.66, z), 3.5, Neo.bulb, 0.15); }
  for (let x = x0 + 12; x < x1; x += 21) { lantern(b, x, under - 0.62, 824); b.lamp({ x, y: under - 0.8, z: 824, color: Neon.sodium, intensity: 1, radius: 14, halo: 1.3 }); }

  // ------------------------------------------------------------ road marks on the boards
  for (const s of g.segments) if (s.road === 'cpierw' || s.road === 'cpiere') {
    const L = offsetLine(s.pts, -s.halfWidth + 0.2), R = offsetLine(s.pts, s.halfWidth - 0.2), m = withMat(Sweet.planks, { col: 0x5c554c, col2: 0x4d473f, gloss: 0.3 });
    for (let i = 0; i + 1 < L.length; i += 6) { const k = Math.min(L.length - 1, i + 6), up = (p: V3): V3 => V(p.x, p.y + 0.018, p.z); b.chunkAt(L[i].x, L[i].z); b.strip(L.slice(i, k + 1).map(up), R.slice(i, k + 1).map(up), m); }
    const T = lengthOf(s.pts); for (const k of [-1, 1]) stripe(b, s.pts.map((p) => V(p.x, p.y + 0.012, p.z)), k * (s.halfWidth - 0.5), 0, T, 0.16, Look.paintWhite); for (let q = 4; q + 3 < T; q += 8) stripe(b, s.pts.map((p) => V(p.x, p.y + 0.012, p.z)), 0, q, q + 3, 0.14, Look.paintYellow);
  }
  // ------------------------------------------------------------ railings with bulbs, open where the Long Plank begins and at the wheel's way out
  const rail = (ax: number, az: number, cx: number, cz: number) => {
    const L = Math.hypot(cx - ax, cz - az), n = Math.max(1, Math.round(L / 24)), h = Math.atan2(-(cx - ax), -(cz - az)); for (let i = 0; i < n; i++) { const t = (i + 0.5) / n, l = L / n; b.at(ax + (cx - ax) * t, pierY(az + (cz - az) * t), az + (cz - az) * t, h, () => { for (const y of [0.55, 1.1]) b.beam(0, y, -l / 2, 0, y, l / 2, y > 1 ? 0.14 : 0.09, Sweet.white); for (const [k, f] of [[1, (g: () => void) => b.until(120, () => b.whole(g))], [3.4, (g: () => void) => b.det(g)]] as const) f(() => { for (let z = -l / 2 + k; z < l / 2; z += 4.8) b.box(0, 0, z, 0.13, 1.1, 0.13, Sweet.white, { skipTop: true }); }); /* every second post holds the rails up from afar */ bulbs(b, [V(0, 1.34, -l / 2 + 0.6), V(0, 1.34, l / 2)], 2.4, 0.13); b.solid(0, 0.7, 0, 0.15, 0.7, l / 2, 'wall'); }); }
  };
  rail(x0, 789, x0, 936); rail(x0, 952, x0, z1); rail(x1, z1, x1, 858); rail(x1, 842, x1, 789); line(b, 'fence_wood', x1, 844, x1, 856, 2.6, Math.PI / 2, { y: Y });
  for (const [x, z] of [[x0 + 0.6, 830], [x0 + 0.6, 870], [x0 + 0.6, 910], [x0 + 0.6, 966], [x1 - 0.6, 826], [x1 - 0.6, 876], [x1 - 0.6, 916], [x1 - 0.6, 960], [38, z1 - 0.6], [82, z1 - 0.6]] as const) pierLamp(b, x, Y, z);
  for (const x of [51.2, 68.8]) for (const z of [779, 792, 804]) pierLamp(b, x, pierY(z), z);

  // ------------------------------------------------------------ entrance
  const gy = pierY(780); b.model('cc_gate', 60, gy, 780, 0); for (const s of [-1, 1]) b.solid(60 + s * 10.2, gy + 5, 780, 1.5, 5, 1.5, 'wall'); say(b, 'THE PIERLESS PIER', 60, gy + 8.35, 779.62, 0, 1.12, MARQUEE, { deep: 0.08, max: 14.2 }); say(b, 'SORRY YOU LEFT', 60, gy + 8.35, 780.38, Math.PI, 1.12, MARQUEE, { deep: 0.08, max: 14.2 });
  for (const x of [54, 66]) b.lamp({ x, y: gy + 7, z: 779, color: Candy.bulb, intensity: 1.2, radius: 15, halo: 0 });

  // ------------------------------------------------------------ the fairground, inside the loop
  b.anchor('wheel-candy', WHEEL.x, WHEEL.z, -Math.PI / 2, 60, 8); b.anchors[b.anchors.length - 1].pos.y = Y;
  b.model('cc_legs', WHEEL.x, Y, WHEEL.z, Math.PI / 2); for (const [x, c] of [[-9, Candy.pink], [9, Candy.mint]] as const) b.lamp({ x: WHEEL.x + x, y: Y + 6, z: WHEEL.z - 8, color: c, intensity: 0.9, radius: 17, halo: 0 });
  const ride = (name: string, x: number, z: number, rad: number, c: number, h = 0) => { b.model(name, x, Y, z, h); b.solid(x, Y + 3, z, rad * 0.72, 3.4, rad * 0.72, 'wall'); b.at(x, Y + 3, z, Math.PI / 4, () => b.solid(0, 0, 0, rad * 0.72, 3.4, rad * 0.72, 'wall')); b.lamp({ x, y: Y + 4, z: z - rad, color: c, intensity: 1.1, radius: rad + 11, halo: 0 }); b.lamp({ x, y: Y + 4, z: z + rad, color: c, intensity: 0.8, radius: rad + 9, halo: 0 }); };
  ride('cc_helter', 42, 890, 4.2, 0xffb070); ride('cc_carousel', 78, 894, 6.4, Candy.bulb); ride('cc_swing', 48, 922, 2.6, Candy.mint);
  // arcade: two rows of open fronts, back to back, with a lane through the middle of the island
  for (const [x, z, h, name, sign, hue] of [[76, 922, Math.PI / 2, 'TILT', Sign.red, 0x8a4a40], [76, 940, Math.PI / 2, 'HOOK A DUCT', Sign.white, 0x3f6a72], [40, 942, -Math.PI / 2, 'CLAW AND ORDER', Sign.amber, 0x54606a]] as const) b.at(x, Y, z, h, () => {
    const w = 15, d = 9; b.box(0, 0, 0, w, 4.6, d, Sweet.sheet(0xc9c0ae), { top: Look.roof, solid: 'wall', aoBase: 0.5 }); for (const s of [0, 1]) b.sign(w / 2 - 0.3 - s * 7.2, -d / 2 - 0.03, w / 2 - 7.5 - s * 7.2, -d / 2 - 0.03, 0.1, 3.3, Shops.mat(1, 0xb9b0a0, hue), [0, 0.012, 1, 0.745]);
    // the other walls: a service door, old posters, what the management thinks
    for (const f of [-1, 1]) b.at(0, 0, 0, f > 0 ? -Math.PI / 2 : Math.PI / 2, () => { const q = -w / 2 - 0.03; b.wall(3.2, q, 2.1, q, 0.05, 2.15, mat(0x5b676c, { gloss: 0.35 })); b.sign(0.9, q, -0.3, q, 0.9, 2.45, Screen.poster, Pics.posters[(z + f + 3) % 5]); b.sign(-0.5, q, -1.7, q, 0.8, 2.35, Screen.poster, Pics.posters[(z + f + 6) % 5]); b.det(() => say(b, f > 0 ? 'NO REFUNDS' : 'NO PRIZES', 0, 3.3, q, 0, 0.62, INK, { narrow: true })); });
    b.at(0, 0, 0, Math.PI, () => { if (name !== 'TILT') b.det(() => say(b, 'TOKENS ARE NOT MONEY', 0, 2.5, -d / 2 - 0.03, 0, 0.8, INK, { narrow: true })); for (const x of [-5.4, 5.2]) b.wall(x + 0.55, -d / 2 - 0.03, x - 0.55, -d / 2 - 0.03, 0.05, 2.15, mat(0x5b676c, { gloss: 0.35 })); });
    b.box(0, 3.3, -d / 2 - 0.9, w + 0.6, 1.5, 1.8, Sweet.steelDark, { bottom: true }); say(b, name, 0, 3.66, -d / 2 - 1.88, 0, 0.92, sign, { deep: 0.07, max: 13 }); bulbs(b, [V(w / 2 + 0.2, 3.42, -d / 2 - 1.85), V(-w / 2 - 0.2, 3.42, -d / 2 - 1.85), V(-w / 2 - 0.2, 4.7, -d / 2 - 1.85), V(w / 2 + 0.2, 4.7, -d / 2 - 1.85), V(w / 2 + 0.2, 3.42, -d / 2 - 1.85)], 0.7, 0.13, Neo.bulb, 11); b.lamp({ x: 0, y: 2.6, z: -d / 2 - 3, color: 0xffc090, intensity: 1.1, radius: 12, halo: 0 });
  });
  // the last word, readable from the ring road. All of it breaks, and so does the rail behind it: who reads it at speed is in the sea a moment later
  for (let x = x0 + 2.25; x < x1; x += 4.5) put(b, 'pier_rail', x, z1, 0, { y: Y });
  [...'THEEND'].forEach((c, i) => put(b, `end_${c.toLowerCase()}`, 60 + [11.5, 7.36, 3.22, -3.22, -7.36, -11.5][i], z1 - 0.62, 0, { y: Y })); put(b, 'end_board', 60, z1 - 0.62, 0, { y: Y }); b.lamp({ x: 60, y: Y + 5, z: z1 - 6.4, color: Candy.pink, intensity: 0.9, radius: 20, halo: 0 });
  { const w = 11, l = 6, h = 0.95, e = z1 - 1.15; b.at(60, Y, e - l / 2, Math.PI, () => { wedge(b, w, l, h, Sweet.planks, Look.hazard, 'wood', { edge: Neo.bulb }); for (let i = 0; i < 2; i++) for (const s of [-1, 1]) { const P = (x: number, t: number): V3 => V(x, 0.03 + h * t, l / 2 - l * t), t = 0.12 + i * 0.4; s > 0 ? b.quad(P(0, t + 0.22), P(3.4, t), P(3.4, t + 0.14), P(0, t + 0.36), ARROW) : b.quad(P(-3.4, t), P(0, t + 0.22), P(0, t + 0.36), P(-3.4, t + 0.14), ARROW); } b.beam(-w / 2, h + 0.02, -l / 2, w / 2, h + 0.02, -l / 2, 0.1, Sweet.white); marks(b, V(-w / 2, h + 0.1, -l / 2), V(w / 2, h + 0.1, -l / 2), 1.4); }); b.ground(rect(60 - w / 2, e - l, 60 + w / 2, e), (_x, z) => Y + (h * (z - e + l)) / l, true); }
  // Garlands hang from something: the towers of the gate, the frame of the wheel, the helter-skelter, the roof of the carousel, the mast of the swings, and iron masts on the roofs of the arcades.
  const mast = (x: number, z: number, h: number): V3 => { b.beam(x, Y + 4.6, z, x, Y + h, z, 0.12, Sweet.steelDark); b.beam(x, Y + 5.2, z, x + (x < 60 ? -1.2 : 1.2), Y + 4.6, z, 0.06, Sweet.steelDark); return V(x, Y + h - 0.12, z); }, leg = (x: number, z: number, t: number): V3 => V(WHEEL.x + x * (9.5 - 9 * t), Y + 23.4 * t, WHEEL.z + z * (5.4 - 1.8 * t));
  for (const s of [-1, 1]) { festoon(b, V(60 + s * 10.2, gy + 10.6, 781.3), leg(s, -1, 0.42), 3.4, 9); festoon(b, V(60 + s * 10.2, gy + 10.6, 781.3), V(60 + s * 8.8, Y + 4.7, 804), 0.9, 3); }
  festoon(b, V(43.4, Y + 11.4, 888.2), V(77.4, Y + 8.5, 893.6), 2.6, 8); festoon(b, leg(-1, 1, 0.36), V(42.4, Y + 12, 887.4), 2.2, 6); festoon(b, leg(1, 1, 0.36), V(78, Y + 8.5, 893.2), 1.8, 6);
  festoon(b, V(48.6, Y + 12.6, 921.4), mast(72.4, 916, 7.4), 2.4, 7); festoon(b, mast(43.6, 936, 7.4), mast(72.4, 928.4, 7.4), 1.7, 7); festoon(b, mast(43.6, 948, 7.4), mast(72.4, 946.4, 7.4), 1.7, 7);
  // things to drive through
  const T: [string, number, number, number][] = [['kiosk', 52, 826, 0.3], ['kiosk', 68, 826, -0.3], ['noodle_stall', 36, 868, Math.PI / 2], ['fruit_stall', 36, 876, Math.PI / 2], ['noodle_stall', 86, 868, -Math.PI / 2], ['fruit_stall', 86, 876, -Math.PI / 2], ['fruit_stall', 62, 906, 0.1], ['noodle_stall', 58, 936, 0], ['table_umbrella', 58, 878, 0], ['table_umbrella', 64, 880, 1], ['cafe_chair', 59.6, 878, 1.6], ['cafe_chair', 56.4, 878.4, 4.6], ['cafe_chair', 65.6, 880.5, 1.8], ['dodgem', 56, 916, 0.4], ['dodgem', 60, 919, 2.2], ['dodgem', 64, 914, 4.1], ['vending_machine', 50, 906, 0], ['bin', 47, 868, 0], ['bin', 73, 868, 0], ['bench', 47, 872, -1.57], ['bench', 73, 872, 1.57], ['swan', 52, 948, 0.8], ['swan', 56, 951, 1.2], ['swan', 61, 949, 0.5], ['generator', 84, 930, 0.2], ['crate', 60, 956, 0.2], ['crate', 61.4, 956.3, 0.4], ['crate', 60.6, 954.7, 0], ['neon_sign_post', 52, 860, 0.2], ['neon_sign_post', 68, 860, -0.2], ['barrel', 88, 934, 0], ['barrel', 89, 935, 0], ['planter', 44, 834, 0], ['planter', 76, 834, 0], /* balloon gas: a fuse from the gates to the wheel */ ['barrel', 66, 820, 0], ['barrel', 67, 821.4, 0], ['barrel', 64.4, 828, 0], ['barrel', 65.6, 829, 0], ['barrel', 67, 836, 0], ['barrel', 68.2, 837, 0], ['barrel', 66, 843, 0], ['generator', 69.5, 843.5, 0.3], ['barrel', 49, 780, 0], ['barrel', 48, 781, 0], ['barrel', 71, 780, 0], ['barrel', 72, 781, 0], ['barrel', 50, 788, 0], ['barrel', 70, 789, 0], ['barrel', 49.6, 797, 0], ['barrel', 70.4, 798, 0]];
  for (const [t, x, z, h] of T) put(b, t, x, z, h, { y: Y, ...faded(t, x, z) }); for (const z of [846, 902]) { put(b, 'bench', 9.4, z, -Math.PI / 2, { y: Y }); put(b, 'bench', 110.6, z + 4, Math.PI / 2, { y: Y }); }

  // ------------------------------------------------------------ set pieces: forecourts and the Long Plank (sections stand in setpieces/candy.ts)
  for (const [n, x] of [['west', 27.5], ['east', 92.5]] as const) { b.anchor(`boardwalk-${n}`, x, 793.5, Math.PI, 24, 20); b.anchors[b.anchors.length - 1].pos.y = Y; } b.anchor('boardwalk-plank', PLANK[3].x, PLANK[3].z, 0, 200, 8); b.anchors[b.anchors.length - 1].pos.y = Y;
  for (const [x, z] of FORECOURT) if (z > 790 && z < 800) for (const s of [-5, 5]) { const y = beachY(x, z); b.cyl(x + s, y - 0.5, z, 0.3, Y - y - 0.6, Sweet.pile, { seg: 5, cap: false }); }
  const L = lengthOf(PLANK); for (let q = 4; q < L - 20; q += 16) { const { p, d } = along(PLANK, q), y = Math.max(-6, beachY(p.x, p.z)) - 0.5; b.chunkAt(p.x, p.z); if (p.y - y < 1.4) continue; for (const s of [-1, 1]) b.cyl(p.x - d.z * s * (PLANK_W - 1), y, p.z + d.x * s * (PLANK_W - 1), 0.32, p.y - 0.95 - y, Sweet.pile, { seg: 5, cap: false }); b.beam(p.x - d.z * PLANK_W, p.y - 1.1, p.z + d.x * PLANK_W, p.x + d.z * PLANK_W, p.y - 1.1, p.z - d.x * PLANK_W, 0.3, Sweet.timber); }
  { const l = PLANK.map((p) => p), A = offsetLine(l, -PLANK_W), C = offsetLine(l, PLANK_W); for (let i = 0; i + 1 < l.length; i++) { const a = l[i], c = l[i + 1], dx = c.x - a.x, dz = c.z - a.z, q = dx * dx + dz * dz; b.ground([[A[i].x, A[i].z], [C[i].x, C[i].z], [C[i + 1].x, C[i + 1].z], [A[i + 1].x, A[i + 1].z]], (x, z) => a.y + (c.y - a.y) * Math.min(1, Math.max(0, ((x - a.x) * dx + (z - a.z) * dz) / q)), true); } }
  b.at(2, Y, 944.5, Math.PI / 2 - 0.3, () => { for (const x of [-7.4, 7.4]) b.box(x, 0, 0, 0.5, 5.4, 0.5, Sweet.white, { solid: 'wall' }); b.box(0, 4.6, 0, 15.3, 1.5, 0.4, mat(0x35566a, { layer: 16, m: 4, col2: 0x2c4858, gloss: 0.15 }), { bottom: true }); say(b, 'THE LONG PLANK', 0, 4.95, -0.23, 0, 0.82, withMat(Sign.white, { glow: 0.2 })); say(b, 'YOU MADE IT', 0, 4.95, 0.23, Math.PI, 0.82, withMat(Sign.white, { glow: 0.2 })); b.lamp({ x: 0, y: 4.2, z: -2, color: Candy.mint, intensity: 1, radius: 13, halo: 0 }); });
  // boats at the moorings
  for (const [x, z, h] of [[-18, 978, 0.7], [142, 934, 2.4], [176, 958, 1.2], [134, 976, -0.5], [-60, 962, 2], [230, 930, 0.3], [-130, 930, 1.1]] as const) { b.model('cc_trawler', x, -2.05, z, h, { roll: 0.03 }); b.lamp({ x, y: 4.8, z, color: Candy.bulb, intensity: 0.5, radius: 10, halo: 2.2 }); }
}
