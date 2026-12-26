/**
 * CANDY COAST, life in the streets (v0.2): the cinema that closes the view down Sherbet Street, the terraces and palm beds of Market Square,
 * scooters and small cars at the kerb and in the bays behind the hotels. Everything that stands on the ground breaks (propdefs-candy.ts).
 * None of it touches the dice of the town, and nothing is put on a lane, a way of the rivals, a jump or a crash site: see room().
 */
import type { V3 } from '../../core/types';
import { Rng } from '../../core/rng';
import { ccw, inset, inPoly, mat, rect, roundCorners, segDist, type P2, type WorldBuilder } from '../builder';
import type { LaneGraph } from '../lanes';
import { bulbs, INK, Look, Neo, say, Sign, Sweet } from './candy-build';
import { candyWays, SEA_FRONT } from './candy-plan';
import { put } from './furniture';
import { KERB } from '../roads';
import { Kit } from './kit';
import { Pics, Screen, Shops } from './looks';
import { Board, boat, fish, rays } from './murals';

const V = (x: number, y: number, z: number): V3 => ({ x, y, z }), F = SEA_FRONT + KERB, PI = Math.PI;

// ------------------------------------------------------------------ the cinema
/** The windows of the bar upstairs, lit for whoever is still there. */
const LOBBY = mat(0x6b6a60, { layer: 36, m: 1, col2: 0x4a5a56, glow: 0.7, gloss: 0.7 });
/** Corner of Sherbet Street and Linen Lane, in the yard behind the parlour. Low enough that the cone still stands above it. */
export const CINEMA = { x0: 299, x1: 319, z0: 688, z1: 721 } as const;
export function cinema(b: WorldBuilder): void {
  const { x0, x1, z0, z1 } = CINEMA, X = (x1 - x0) / 2, Z = (z1 - z0) / 2, wall = Sweet.plaster(0xd8ccb3), pale = Sweet.plaster(0xe8dfcc), band = mat(0x587a7e, { layer: 32, m: 3, col2: 0x435e62, gloss: 0.12 }), stone = mat(0x3d5258, { gloss: 0.7 }), R = 5;
  b.at((x0 + x1) / 2, F, (z0 + z1) / 2, 0, () => {
    const foot = roundCorners(ccw(rect(-X, -Z, X, Z)), [0, 0, 0, R], 6), n = foot.length, g = 4.3, top = 8.4, foyer = inset(foot, 1.5); b.solidPoly(foot, -1, 9.4, 'wall');
    // which edges are the front: north side, round corner, the first eleven metres down Sherbet Street
    const cut = -Z + 14, line: P2[] = []; for (let i = 0; i < n; i++) { const p = foot[(i + 2) % n]; if (p[1] < cut) line.push(p); } line.push([-X, cut]);
    b.extrude(foyer, 0, g, wall, { top: null, aoBase: 0.45, aoRise: 1.4 }); b.extrude(foot, g - 0.05, top, wall, { top: Look.roof, aoBase: 0.85 });
    b.wall(-X, cut, -X, Z, -0.6, g, wall, 0, 0.5); b.wall(-X, Z, X, Z, -0.6, g, wall, 0, 0.5); b.wall(X, Z, X, -Z, -0.6, g, wall, 0, 0.5); b.wall(-X, cut, -X + 1.5, cut, 0, g, wall, 0, 0.5, 0.7); // the foyer is open to the street
    b.wall(X, -Z, X - 0.5, -Z, 0, g, pale, 0, 0.6); b.wall(-X, cut - 0.5, -X, cut, 0, g, pale, 0, 0.6);
    // foyer glass, doors, a floor of terrazzo, light from above
    const inner = inset(line.slice(0, -1).concat([[-X, cut]]), 1.46), q = line.map((p, i): P2 => (i === 0 ? [p[0], p[1] + 1.46] : i === line.length - 1 ? [p[0] + 1.46, p[1]] : inner[i]));
    for (let i = 0; i + 1 < q.length; i++) { const a = q[i], c = q[i + 1], L = Math.hypot(c[0] - a[0], c[1] - a[1]), m = Math.max(1, Math.round(L / 4.2)); for (let k = 0; k < m; k++) { const P = (t: number): P2 => [a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t], s = P((k + 0.015) / m), e = P((k + 0.985) / m), t = L < 2 ? (i % 4) * 0.2 : 0; b.sign(s[0], s[1], e[0], e[1], 0.08, 3.4, Shops.mat(0, 0xd8ccb3, 0x6d3129), L < 2 ? [0.1 + t, 0.03, 0.27 + t, 0.745] : [0.06, 0.03, 0.94, 0.745]); } }
    b.flat(line.concat([...q].reverse()), 0.02, mat(0x9c8f7e, { layer: 34, m: 3, col2: 0x5c5147, gloss: 0.6, variant: 'road' })); b.flat(line.concat([...q].reverse()), g - 0.04, pale, { down: true, ao: 0.55 });
    for (const [x, z] of [[X - 0.35, -Z + 0.35], [4.2, -Z + 0.35], [-1.6, -Z + 0.35], [-X + 0.35, -Z + 7], [-X + 0.35, cut - 0.35]]) b.cyl(x, 0, z, 0.24, g, stone, { seg: 9, cap: false, ao: 0.6 });
    // the marquee: a lit band of letters all along the front, bulbs under its edge
    const lip = inset([...line, [0, 0], [X, 0]], (i) => (i < line.length ? -1.5 : 0)).slice(0, line.length).map((p, i): P2 => (i === 0 ? [X, -Z - 1.5] : i === line.length - 1 ? [-X - 1.5, cut] : p)), y0 = g - 0.12, y1 = g + 1.08, panel = mat(0xf1e7d2, { kind: 7, glow: 0.2 });
    for (let i = 0; i + 1 < lip.length; i++) { const a = lip[i], c = lip[i + 1]; b.wall(a[0], a[1], c[0], c[1], y0 + 0.14, y1 - 0.14, panel); for (const [u, w] of [[y0, y0 + 0.14], [y1 - 0.14, y1]]) b.wall(a[0], a[1], c[0], c[1], u, w, band); const d = line[i + 1], e = line[i]; b.quad(V(e[0], y0, e[1]), V(d[0], y0, d[1]), V(c[0], y0, c[1]), V(a[0], y0, a[1]), pale, 0, 0, 1, 0.5, 0.75, 0.9); b.quad(V(a[0], y1, a[1]), V(c[0], y1, c[1]), V(d[0], y1, d[1]), V(e[0], y1, e[1]), Look.roof, 0, 0, 1, 0.3); }
    b.wall(X, -Z, X, -Z - 1.5, y0, y1, band); b.wall(-X - 1.5, cut, -X, cut, y0, y1, band);
    bulbs(b, inset(lip, 0.25).map(([x, z]) => V(x, y0 - 0.05, z)), 0.55, 0.12, Neo.bulb); for (const [x, z] of [[6, -Z - 2], [-1, -Z - 2], [-X - 1, -Z - 0.5], [-X - 2, -Z + 9]]) b.lamp({ x, y: 3.4, z, color: 0xffcf98, intensity: 1.15, radius: 11, halo: 0 });
    say(b, 'TONIGHT', 8.1, y0 + 0.4, -Z - 1.52, 0, 0.44, INK, { narrow: true, max: 2.2 }); say(b, 'LOW TIDE 2', 1.1, y0 + 0.24, -Z - 1.52, 0, 0.72, mat(0x9b2a22), { narrow: true }); b.at(-X - 1.52, 0, -Z + 9.6, PI / 2, () => { say(b, 'ENDS FRIDAY', 0, y0 + 0.62, 0, 0, 0.36, mat(0x9b2a22), { narrow: true }); say(b, 'SO DO WE', 0, y0 + 0.2, 0, 0, 0.32, INK, { narrow: true }); });
    // above it: speed lines round the corner, a window of glass bricks, a cornice
    for (const [y, h] of [[5.75, 0.16], [6.15, 0.16], [6.55, 0.16]] as const) b.until(120, () => { const o = inset([...line, [0, 0], [X, 0]], (i) => (i < line.length ? -0.09 : 0)).slice(0, line.length); o[0] = [X, -Z - 0.09]; o[o.length - 1] = [-X - 0.09, cut]; for (let i = 0; i + 1 < o.length; i++) { b.wall(o[i][0], o[i][1], o[i + 1][0], o[i + 1][1], y, y + h, band); b.quad(V(line[i][0], y, line[i][1]), V(line[i + 1][0], y, line[i + 1][1]), V(o[i + 1][0], y, o[i + 1][1]), V(o[i][0], y, o[i][1]), band, 0, 0, 1, 0.1, 0.5, 0.5); } });
    b.extrude(inset(foot, -0.2), top - 0.3, top + 0.1, pale, { top: pale }); b.extrude(inset(foot, 0.05), top, top + 0.9, wall, { top: null }); b.extrude(inset(foot, -0.04), top + 0.9, top + 1.04, pale, { top: null });
    for (let i = 1, k = 0; i + 1 < line.length - 1; i++) { const a = line[i], c = line[i + 1]; if (Math.hypot(c[0] - a[0], c[1] - a[1]) > 2) continue; const o = (p: P2): P2 => { const dx = p[0] + X - R, dz = p[1] + Z - R, l = Math.hypot(dx, dz) || 1; return [p[0] + (dx / l) * 0.02, p[1] + (dz / l) * 0.02]; }, A = o(a), C = o(c), u = (k++ % 4) / 4; b.sign(A[0], A[1], C[0], C[1], 6.85, 8.02, LOBBY, [u + 0.02, 0.27, u + 0.23, 0.49]); }
    // the fin with the name: read from both streets and from the ring
    const fx = 5.0, fw = 2.2, f0 = 5.4, f1 = 17.2; b.box(fx, f0 - 0.5, -Z - 0.7, fw, f1 - f0 + 0.5, 2.2, band, { bottom: true, bevel: 0.1 }); b.box(fx, f0 - 0.2, -Z - 0.75, fw + 0.5, 0.24, 2.5, pale, { bottom: true }); for (const y of [f1, f1 + 0.42]) b.box(fx, y, -Z - 0.7, fw - (y - f1) * 1.6, 0.34, 2.2 - (y - f1) * 1.6, pale, { bottom: true });
    const N = 'FLICKER', h = 1.28; say(b, N, fx, f1 - 0.5 - h, -Z - 1.84, 0, h, Sign.red, { down: true }); for (const s of [-1, 1]) b.at(fx + s * (fw / 2 + 0.03), 0, -Z - 0.72, s < 0 ? PI / 2 : -PI / 2, () => say(b, N, 0, f1 - 0.5 - h, 0, 0, h, Sign.red, { down: true })); for (const s of [-1, 1]) bulbs(b, [V(fx + s * (fw / 2 - 0.08), f0 + 0.2, -Z - 1.88), V(fx + s * (fw / 2 - 0.08), f1 - 0.2, -Z - 1.88)], 0.62, 0.12, Neo.bulb); b.lamp({ x: fx, y: 11, z: -Z - 6, color: 0xffc9a0, intensity: 0.6, radius: 15, halo: 0 });
    // the hall behind the foyer, higher than the front
    b.box(0.6, top, 4.2, X * 2 - 2.4, 1.9, Z * 2 - 10.5, wall, { top: Look.roof }); b.det(() => { b.cyl(-3, top + 1.9, 8, 0.7, 1.2, Look.metal, { seg: 9 }); b.box(4, top + 1.9, 9, 2.4, 1.1, 1.6, Look.metal, {}); });
    // Sherbet Street side: three film bills painted by hand, poster cases, a way out
    b.at(-X, 0, 0, PI / 2, () => { const films: [number, string, ReturnType<typeof fish>][] = [[-0.6, 'CODFATHER', fish('sky', 'coral', 'sun')], [-6.6, 'GONE WITH THE TIDE', boat('cream', 'coral', 'sky')], [-12.6, 'SUN DOWN', rays('sky', 'cream', 'sun')]]; for (const [u, t, art] of films) { const x = -(cut + Z) / 2 + 9.2 + u + 0.6; b.at(x, 1.35, -0.01, 0, () => art(new Board(b, 5.0, 3.3))); for (const y of [1.2, 4.65]) b.until(60, () => b.wall(x + 2.66, -0.07, x - 2.66, -0.07, y, y + 0.15, pale)); say(b, t, x, 4.95, -0.03, 0, 0.42, INK, { narrow: true, max: 4.8 }); } });
    // ... and above them the speed lines run on, with what this house is for in letters as high as a child
    b.at(-X, 0, 0, PI / 2, () => { const l = -cut, q = -Z; b.until(120, () => { for (const y of [5.75, 6.15, 6.55]) { b.wall(l, -0.09, q, -0.09, y, y + 0.16, band); b.quad(V(q, y, -0.09), V(l, y, -0.09), V(l, y, 0), V(q, y, 0), band, 0, 0, 4, 0.1, 0.5, 0.5); } }); say(b, 'PICTURES', (l + q) / 2, 7.0, -0.02, 0, 0.95, mat(0x587a7e, { layer: 32, m: 3, col2: 0x435e62 }), { track: 0.55 }); for (const u of [l - 6.4, l - 12.4]) b.until(60, () => { b.wall(u + 0.16, -0.12, u - 0.16, -0.12, -0.3, 5.75, pale); b.wall(u + 0.16, 0, u + 0.16, -0.12, -0.3, 5.75, pale, 0, 0.8); b.wall(u - 0.16, -0.12, u - 0.16, 0, -0.3, 5.75, pale, 0, 0.8); }); b.lamp({ x: (l + q) / 2, y: 4, z: -3, color: 0xffcf98, intensity: 0.8, radius: 12, halo: 0 }); });
    b.at(0, 0, -Z + 1.42, 0, () => { for (const x of [X - 0.9, 3.2]) b.sign(x + 0.42, 0, x - 0.42, 0, 1.0, 2.3, Screen.poster, Pics.posters[x > 5 ? 4 : 3]); });
  });
  // the back, towards the parlour and the pool: pipes, boxes, lamps, a name for those who got lost
  const kit = new Kit(b, new Rng(4711)); b.at(0, F, 0, 0, () => { b.chunkAt(309, 705); kit.serviceWall([x1 + 0.02, z1], [x1 + 0.02, z0 + 1], 7, 0.9); kit.serviceWall([x0, z1 + 0.02], [x1, z1 + 0.02], 7, 0.8); }); b.at(x1 + 0.04, F, 700, -PI / 2, () => say(b, 'STAGE DOOR', -6, 3.4, 0, 0, 0.5, INK, { narrow: true }));
}

// ------------------------------------------------------------------ room for things
/** Lines that must stay open, with half widths: the ways of the rivals, the run through the market, the crash sites. */
const OPEN: { l: P2[]; w: number }[] = [...candyWays().roads.filter((r) => ['cthread1', 'cthread2', 'cthread3', 'cthread4', 'cneedle', 'chall', 'cdrain'].includes(r.id)).map((r) => { const at = new Map(candyWays().nodes.map((q) => [q.id, q])); return { l: r.path.map((p): P2 => { const q = typeof p === 'string' ? at.get(p)! : p; return [q.x, q.z]; }), w: 5 }; }), { l: [[12, 660], [12, 649], [10, 640], [0, 624], [-10, 604], [-10, 576]], w: 3.6 }, { l: [[-20, 664], [-20, 750]], w: 5 }, { l: [[-118, 664], [-118, 750]], w: 5 }, { l: [[214, 664], [214, 756]], w: 5 }, { l: [[411, 664], [411, 756]], w: 5 }, { l: [[334, 664], [334, 756]], w: 8 }, { l: [[139, 540], [139, 760]], w: 6 }];
export class Room {
  constructor(private b: WorldBuilder, private g: LaneGraph) {}
  /** Is there space for something `r` metres round, clear of roads by `road`, of open lines, houses and what stands there already? */
  free(x: number, z: number, r: number, road = 0.9): boolean {
    const b = this.b; for (const o of OPEN) for (let i = 0; i + 1 < o.l.length; i++) if (segDist(o.l[i], o.l[i + 1], x, z) < o.w + r) return false;
    const n = this.g.nearestLane(V(x, b.groundExact(x, z), z), 20, undefined, true); if (n && n.dist < 1.75 + r + road) return false; for (const j of this.g.junctions) if (inPoly(inset(j.outline.map((q) => [q.x, q.z] as P2), -r - road), x, z)) return false;
    for (const p of b.props) if (Math.abs(p.x - x) < r + 1.6 && Math.abs(p.z - z) < r + 1.6 && Math.hypot(p.x - x, p.z - z) < r + (WIDE[p.type] ?? 0.55)) return false;
    for (const c of b.colliderDefs) if (c.t === 'box' && c.hy > 0.6 && c.surface === 'wall' && Math.abs(c.x - x) < 26 && Math.abs(c.z - z) < 26 && c.y - c.hy < 9) { const s = 2 * (c.q[3] * c.q[1] + c.q[0] * c.q[2]), k = 1 - 2 * (c.q[1] * c.q[1] + c.q[0] * c.q[0]), dx = x - c.x, dz = z - c.z; if (Math.abs(dx * k - dz * s) < c.hx + r && Math.abs(dx * s + dz * k) < c.hz + r) return false; } return true;
  }
  put(type: string, x: number, z: number, h: number, r: number, tint?: number, road?: number): boolean { if (!this.free(x, z, r, road)) return false; put(this.b, type, x, z, h, tint === undefined ? {} : { tint }); return true; }
}
const WIDE: Record<string, number> = { parked_car: 1.35, cafe_set: 1.25, palm_bed: 1.4, fruit_stall: 1.4, noodle_stall: 1.5, kiosk: 1.4, container_small: 1.8, scaffold: 1.5, bus_shelter: 1.8, dumpster: 1.2, planter: 1, bench: 1, billboard_small: 1.7, gelato_cart: 1, surf_rack: 1.1, pipe_stack: 1.5, vending_machine: 0.7, generator: 1.1, scooter: 0.45, flower_tub: 0.4, sign_arrow: 1.1, newsbox: 0.4 };
const CANVAS = [0xb5654a, 0x7f98a3, 0xcaa25a, 0x5f7d6c, 0xcdbf9f], LACK = [0x8fa9a6, 0xd8d3c6, 0x7a5a4c, 0x3f5f73, 0xbfa05c, 0x9a9f9f, 0x54705f, 0xb7a58c, 0x2f3437];

// ------------------------------------------------------------------ Market Square
export function squareLife(b: WorldBuilder, g: LaneGraph): void {
  const room = new Room(b, g), r = new Rng(9021); let n = 0;
  // stone beds round the palms, and three more palms where the floor was empty
  for (const [x, z, more] of [[-48, 602, 0], [34, 602, 0], [-48, 643, 0], [34, 643, 0], [-17, 611.4, 1], [17, 611.4, 1], [20.5, 631.4, 1], [-40, 629.6, 1], [-1.6, 602.4, 1], [-18.6, 601.8, 1]] as const) { if (more) { if (!room.free(x, z, 1.35)) continue; put(b, 'palm', x, z, r.next() * 6); } put(b, 'palm_bed', x, z, r.next() * 6); }
  // terraces: tables in loose rows before the shops on the north and south side
  for (const [x, z, rows, count] of [[-50, 594.4, 2, 9], [0, 594.4, 2, 10], [-46, 641.4, 1, 5], [-22, 641.6, 1, 4], [17, 641.2, 1, 4]] as const) for (let j = 0; j < rows; j++) for (let i = 0; i < count; i++) { const u = x + i * 3.5 + (j % 2) * 1.6 + (r.next() - 0.5) * 0.5, v = z + j * 3.2 + (r.next() - 0.5) * 0.5; if (r.next() < 0.3 + j * 0.2) continue; if (room.put('cafe_set', u, v, r.next() * 6, 1.25, CANVAS[(Math.round(x / 9) + 20 + (i >> 2)) % 5])) n++; }
  for (const [x, z] of [[-52.2, 599.4], [-19.5, 597.4], [-0.5, 598.2], [36.4, 598.6], [-29.4, 641], [-24.4, 641], [30.6, 640], [15.4, 638.6], [47.6, 620.8 - 7.2], [47.6, 628.2]] as const) room.put('flower_tub', x, z, r.next() * 6, 0.4, undefined, 0.3);
  room.put('gelato_cart', -25.6, 625.6 + 3.2, 0.3, 0.95, 0xa8c0bb); room.put('gelato_cart', 27, 612.4, -0.4, 0.95, 0xc98f74); room.put('surf_rack', 36.2, 612.6, PI / 2, 1);
  // troughs along the middle walk, benches that look at the fountain and at the palms
  for (const [x, z] of [[-28, 613], [-12.5, 613], [12, 613], [24, 613], [-29, 628.6], [-14, 628.4], [11.6, 628.4], [27, 628.4]] as const) room.put('planter', x, z, (r.next() - 0.5) * 0.1, 0.9);
  for (const [x, z, h] of [[-17, 609.2, 0], [17, 609.2, 0], [17, 613.7, PI], [-37.8, 634, -PI / 2], [-24.6, 636.6, 0.9], [20.5, 633.8, PI], [-48, 604.6, PI], [34, 604.6, PI]] as const) room.put('bench', x, z, h, 0.8);
  room.put('kiosk', 9.4, 609.6, PI, 1.5);
  // two more rows of tables where the sun stays longest
  for (const [x, z, k] of [[2.4, 601.6, 5], [-47, 606.4, 2], [22, 636.2, 3], [-12, 640.6, 2]] as const) for (let i = 0; i < k; i++) room.put('cafe_set', x + i * 3.6 + (r.next() - 0.5) * 0.5, z + (i % 2) * 0.9, r.next() * 6, 1.25, CANVAS[(k + (i >> 1)) % 5]);
  for (let i = 0; i < 6; i++) room.put('scooter', -52.4, 604.2 + i * 1.0, -PI / 2 + (r.next() - 0.5) * 0.3, 0.42, LACK[r.int(0, 7)]);
}

// ------------------------------------------------------------------ at the kerb
export function parked(b: WorldBuilder, g: LaneGraph, beside: (road: string, side: 1 | -1, off: number) => (v: number) => { x: number; z: number; h: number }): void {
  const room = new Room(b, g), r = new Rng(5150);
  // bays on Linen Lane: they always had their lines, now somebody uses them
  for (const [a, c, k] of [[-192, -128, 4], [30, 88, 3], [232, 256, 2], [270, 316, 5], [356, 400, 3], [424, 484, 4]] as const) { const m = Math.floor((c - a - 2) / 2.9); let left = k; for (let i = r.int(0, 2); i < m && left; i += 1 + r.int(0, Math.max(1, Math.round(m / k) - 1))) if (room.put('parked_car', a + 1 + 2.9 * (i + 0.5), 680.1, (r.next() < 0.7 ? 0 : PI) + (r.next() - 0.5) * 0.06, 1.2, LACK[r.int(0, 8)], 0.4)) left--; }
  // and on the pavements of the old town, two wheels up, as everywhere by the sea
  for (const [road, side, from, to, cars, bikes] of [['cmarz', 1, -190, 480, 4, 6], ['cmarz', -1, -186, 480, 3, 4], ['cnougat', 1, 582, 642, 1, 2], ['cnougat', -1, 582, 642, 1, 2], ['csherbet', 1, 584, 642, 1, 2], ['csherbet', -1, 584, 642, 1, 2], ['clinen', -1, -176, 490, 2, 4]] as const) {
    const L = beside(road, side, 1.12), K = beside(road, side, 1.0); let c = 0, m = 0; for (let t = 0; t < 60 && c < cars; t++) { const v = from + r.next() * (to - from), p = L(v), h = p.h + (r.chance(0.5) ? 1 : -1) * (PI / 2) + (r.next() - 0.5) * 0.05; if (room.free(p.x + Math.sin(h), p.z + Math.cos(h), 0.85, 0.2) && room.free(p.x - Math.sin(h), p.z - Math.cos(h), 0.85, 0.2)) { put(b, 'parked_car', p.x, p.z, h, { tint: LACK[r.int(0, 8)] }); c++; } }
    for (let t = 0; t < 60 && m < bikes; t++) { const v = from + r.next() * (to - from), k = r.int(1, 3); for (let i = 0; i < k && m < bikes; i++) { const p = K(v + i * 0.95 * Math.sign(to - from)); if (room.put('scooter', p.x, p.z, p.h + PI + (r.next() - 0.5) * 0.3, 0.5, LACK[r.int(0, 7)], 0.25)) m++; else break; } }
  }
}
