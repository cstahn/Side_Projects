/**
 * GLASSHOUSE, the ground between the blocks: courts, back lots and the space under the closed motorway. Racers who miss a corner end up here, so every
 * place has something to smash, something to jump, painted walls instead of blank ones, and arrows on ground and walls that show the way back to a street.
 *
 *   Long Stay      south-west, under the motorway: a car park for covered cars, a flea market between the columns, a two-way ramp
 *   Loading Bay    south-east, behind the warehouses: three gaps lead out of it, each with arrows
 *   Brick Court    west, north of Lumen Street       Stage Lot   behind the theatres       Gate Courts   left and right of the Northgate
 *
 * Everything flat, everything cheap: a mural is about 20 to 60 triangles, a ramp 50, a ground arrow 12. Walls are looked up in the colliders
 * (wallAt), so paint always lands on a wall, also if the rows of houses move. Lanes stay free: 8 m and more, straight from gap to gap.
 */
import type { V3 } from '../../core/types';
import { headingOf } from '../../core/math';
import { mat, withMat, type Mat, type P2, type WorldBuilder } from '../builder';
import '../propdefs-more';
import '../propdefs-wilds';
import { KERB } from '../roads';
import { line, put } from './furniture';
import type { CityKit } from './glasshouse-kit';
import { strokes, strokeW } from './glasshouse-shops';
import { Look, Neon, Tube, type TubeId } from './looks';

const PI = Math.PI, Q = PI / 2, N = 0, S = PI, W = Q, E = -Q;
const V = (x: number, y: number, z: number): V3 => ({ x, y, z });
const wash = (c: number, c2 = c): Mat => mat(c, { layer: 3, m: 5, col2: c2, gloss: 0.08 });
/** Wall paint: strong colours that still read as paint under sodium light. */
const C = { coral: wash(0xe0614a, 0xb84a3c), teal: wash(0x2f9c96, 0x23757a), cream: wash(0xeadfc4, 0xc8b898), sun: wash(0xf0b23a, 0xcf8c28), navy: wash(0x2c3566, 0x20264a), pink: wash(0xe58ab0, 0xc06a92), sky: wash(0x7fb8d8, 0x5f94b8), plum: wash(0x6a3f78, 0x4c2c5a), leaf: wash(0x5fa562, 0x447c4a) };
type Paint = keyof typeof C;
const GO = withMat(Tube.amber, { variant: 'road', glow: 0.4 }), LINE = Look.paintWhite, DECK = withMat(Look.wood, { col: 0xa07a50, col2: 0x5a4030 });

// ------------------------------------------------------------------ walls
interface Spot { x: number; z: number; /** Heading of somebody who looks out of the wall. */ h: number; d: number }
/** The first wall at least 3 m high that somebody at (x, z) sees in the direction (dx, dz). */
export function wallAt(b: WorldBuilder, x: number, z: number, dx: number, dz: number, max = 60): Spot | null {
  let best: Spot | null = null; const l = Math.hypot(dx, dz); dx /= l; dz /= l;
  for (const c of b.colliderDefs) {
    if (c.t !== 'box' || c.surface === 'concrete' || c.y + c.hy < 3 || c.y - c.hy > 1 || Math.abs(c.q[0]) + Math.abs(c.q[2]) > 0.01) continue; const ox = x - c.x, oz = z - c.z, r = Math.hypot(c.hx, c.hz) + max; if (ox * ox + oz * oz > r * r) continue;
    const a = 2 * Math.atan2(c.q[1], c.q[3]), co = Math.cos(a), si = Math.sin(a), px = ox * co - oz * si, pz = ox * si + oz * co, vx = dx * co - dz * si, vz = dx * si + dz * co; let t0 = -1e9, t1 = 1e9, ax = 0, s = 1;
    for (const [p, v, h, k] of [[px, vx, c.hx, 0], [pz, vz, c.hz, 1]] as const) { if (Math.abs(v) < 1e-6) { if (Math.abs(p) > h) t0 = 1e9; continue; } const u = (-Math.sign(v) * h - p) / v, w = (Math.sign(v) * h - p) / v; if (u > t0) { t0 = u; ax = k; s = -Math.sign(v); } t1 = Math.min(t1, w); }
    if (t0 > t1 || t0 < 0 || t0 > max || (best && t0 >= best.d)) continue; const nx = ax ? s * si : s * co, nz = ax ? s * co : -s * si; best = { x: x + dx * t0, z: z + dz * t0, h: headingOf(nx, nz), d: t0 };
  } return best;
}
type Art = (p: Board) => void;
/** A painted piece of wall: u runs from the viewer's left to right, v up, both in metres. */
class Board {
  constructor(readonly b: WorldBuilder, readonly w: number, readonly h: number) {}
  /** Flat convex shape, corners counter-clockwise. k = layer, higher ones lie on top. */
  shape(p: readonly P2[], m: Mat, k = 1): void { const b = this.b, q = p.map(([u, v]) => V(this.w / 2 - u, v, -0.012 * k)); for (let i = 1; i + 1 < q.length; i += 2) { const d = q[i + 2] ?? q[i + 1]; b.quad(q[0], q[i], q[i + 1], d, m, p[0][0] / m.us, p[0][1] / m.vs, p[i + 1][0] / m.us, p[i + 1][1] / m.vs); } }
  rect(u0: number, v0: number, u1: number, v1: number, m: Mat, k = 1): void { this.shape([[u0, v0], [u1, v0], [u1, v1], [u0, v1]], m, k); }
  /** Bar from one point to another, t thick. */
  bar(u0: number, v0: number, u1: number, v1: number, t: number, m: Mat, k = 1): void { const l = Math.hypot(u1 - u0, v1 - v0) || 1, x = (-(v1 - v0) / l) * (t / 2), y = ((u1 - u0) / l) * (t / 2); this.shape([[u0 - x, v0 - y], [u1 - x, v1 - y], [u1 + x, v1 + y], [u0 + x, v0 + y]], m, k); }
  disc(u: number, v: number, r: number, m: Mat, k = 1, n = 8, a0 = 0, a1 = PI * 2): void { this.shape(Array.from({ length: a1 - a0 > 6 ? n : n + 1 }, (_, i) => [u + Math.cos(a0 + ((a1 - a0) * i) / n) * r, v + Math.sin(a0 + ((a1 - a0) * i) / n) * r] as P2), m, k); }
  /** Words in the middle of u0..u1, foot at v. Returns the height they got. */
  say(t: string, u0: number, u1: number, v: number, h: number, m: Mat): number { const s = Math.min(h, (h * (u1 - u0)) / strokeW(t, h)); strokes(this.b, t, this.w / 2 - (u0 + u1) / 2, v, -0.05, s, s * 0.17, m); return s; }
}
/** Paint the wall that (x, z) looks at in the direction (dx, dz): at most w wide, less where the wall ends or steps. */
function paint(b: WorldBuilder, x: number, z: number, dx: number, dz: number, w: number, art: Art, o: { h?: number; lamp?: number } = {}): void {
  const s = wallAt(b, x, z, dx, dz); if (!s) return; const fx = -Math.sin(s.h), fz = -Math.cos(s.h), flush = (off: number): boolean => { const t = wallAt(b, s.x + fx - fz * off, s.z + fz + fx * off, -fx, -fz, 3); return !!t && Math.abs(t.d - 1) < 0.12; };
  // slide and shrink until both ends lie on the same wall
  let l = -w / 2, r = w / 2; while (l < -1 && !flush(l + 0.1)) l += 0.5; while (r > 1 && !flush(r - 0.1)) r -= 0.5; const W2 = r - l; if (W2 < 3.5) return; const m = (l + r) / 2, X = s.x - fz * m, Z = s.z + fx * m, h = o.h ?? 3.7;
  b.at(X + fx * 0.05, KERB + 0.12, Z + fz * 0.05, s.h, () => { art(new Board(b, W2, h)); b.lamp({ x: 0, y: 3.4, z: -3.2, color: o.lamp ?? 0xffc890, intensity: 0.95, radius: Math.min(15, 6 + W2 / 2), halo: 0 }); });
}

// ------------------------------------------------------------------ what is painted
/** Half a sun and its rays. */
const rays = (bg: Paint, ray: Paint, sun: Paint): Art => (p) => { const { w, h } = p, c = w / 2, n = 7; p.rect(0, 0, w, h, C[bg]); for (let i = 0; i < n; i++) { const a = (PI * (i + 0.25)) / n, e = (PI * (i + 0.75)) / n, f = (t: number): P2 => { const x = Math.cos(t), y = Math.sin(t), k = Math.min(c / Math.max(0.001, Math.abs(x)), h / Math.max(0.001, y)); return [c + x * k, y * k]; }; p.shape([[c, 0], f(a), f(e)], C[ray], 2); } p.disc(c, 0, h * 0.52, C[sun], 3, 8, 0, PI); };
/** Four stripes that climb a step, as on an old van. */
const stripes = (bg: Paint, ...s: Paint[]): Art => (p) => { const { w, h } = p, t = h / (s.length * 2 + 1), a = w * 0.38, e = a + h * 0.45; p.rect(0, 0, w, h, C[bg]); s.forEach((c, i) => { const y = t * (0.7 + i), y1 = y + h * 0.42; p.rect(0, y, a, y + t * 0.86, C[c], 2); p.shape([[a, y], [e, y1], [e, y1 + t * 0.86], [a, y + t * 0.86]], C[c], 2); p.rect(e, y1, w, y1 + t * 0.86, C[c], 2); }); };
const zigzag = (bg: Paint, c1: Paint, c2: Paint): Art => (p) => { const { w, h } = p, n = Math.max(3, Math.round(w / 3)), d = w / n; p.rect(0, 0, w, h, C[bg]); for (let i = 0; i < n; i++) for (const [c, y] of [[c1, 0.12], [c2, 0.42]] as const) { const a = i % 2 ? h * (y + 0.32) : h * y, e = i % 2 ? h * y : h * (y + 0.32), t = h * 0.17; p.shape([[i * d, a], [i * d + d, e], [i * d + d, e + t], [i * d, a + t]], C[c], 2); } };
/** Two eyes that look where the way out is: -1 = the viewer's left, 1 = right. */
const eyes = (bg: Paint, dir: number, brow: Paint = 'navy'): Art => (p) => { const { w, h } = p, r = h * 0.36; p.rect(0, 0, w, h, C[bg]); for (const s of [-1, 1]) { const u = w / 2 + s * r * 1.25, v = h * 0.44; p.disc(u, v, r, C.cream, 2, 10); p.disc(u + dir * r * 0.42, v - r * 0.1, r * 0.5, C.navy, 3); p.disc(u + dir * r * 0.42 + r * 0.16, v + r * 0.12, r * 0.14, C.cream, 4, 6); p.bar(u - r * 0.9, v + r * (s > 0 ? 1.12 : 1.36), u + r * 0.9, v + r * (s > 0 ? 1.36 : 1.12), r * 0.26, C[brow], 3); } };
/** Chevrons and words: the way back to a street. dir: -1 = to the viewer's left, 1 = right. */
const wayOut = (t: string, dir: number, bg: Paint = 'navy', fg: Paint = 'sun'): Art => (p) => { const { w, h } = p, k = h * 0.62, n = w > 13 ? 3 : 2, a = n * k * 0.62 + k * 0.5; p.rect(0, 0, w, h, C[bg]); p.rect(0, 0, w, h * 0.07, C[fg], 2); p.rect(0, h * 0.93, w, h, C[fg], 2); for (let i = 0; i < n; i++) { const u = dir > 0 ? w - 0.6 - k * 0.5 - i * k * 0.62 : 0.6 + k * 0.5 + i * k * 0.62; for (const s of [-1, 1]) p.bar(u - dir * k * 0.42, h / 2 + s * k * 0.52, u + dir * 0.06, h / 2 + s * 0.02, k * 0.27, C[fg], 2); } const u0 = dir > 0 ? 0.6 : a + 0.4, s = Math.min(h * 0.44, (h * 0.44 * (w - a - 1)) / strokeW(t, h * 0.44)); p.say(t, u0, u0 + w - a - 1, h / 2 - s / 2, h * 0.44, C.cream); };
/** One or two lines of somebody's opinion. */
const words = (bg: Paint, fg: Paint, ...t: string[]): Art => (p) => { const { w, h } = p, n = t.length, k = (h * 0.72) / n; p.rect(0, 0, w, h, C[bg]); p.rect(0, 0, w, h * 0.08, C[fg], 2); t.forEach((s, i) => { const v = h * 0.15 + (n - 1 - i) * k + k * 0.08; p.say(s, 0.6, w - 0.6, v, k * 0.76, C[fg]); }); };

// ------------------------------------------------------------------ on the ground
const step = (x: number, z: number, h: number, f: number, r = 0): P2 => [x - Math.sin(h) * f + Math.cos(h) * r, z - Math.cos(h) * f - Math.sin(h) * r];
/** Chevrons on the paving in the direction h, 2.6 m apart. */
function arrow(b: WorldBuilder, x: number, z: number, h: number, n = 3): void {
  for (let i = 0; i < n; i++) for (const s of [-1, 1]) { const P = (f: number, r: number): V3 => { const [px, pz] = step(x, z, h, i * 2.6 + f, r * s); return V(px, b.groundY(px, pz) + 0.022, pz); }, a = P(1.7, 0), c = P(0, 2.1), d = P(-0.85, 2.1), e = P(0.85, 0); b.chunkAt(x, z); s > 0 ? b.quad(d, c, a, e, GO) : b.quad(c, d, e, a, GO); }
}
/** Two-way ramp: up, flat, down, w wide, along h. Small enough to land from, steep enough to fly. */
function ramp(b: WorldBuilder, x: number, z: number, h: number, w: number, o: { rise?: number; up?: number; top?: number; neon?: TubeId } = {}): void {
  const H = o.rise ?? 1.1, up = o.up ?? 6, T = (o.top ?? 3) / 2, L = up + T, X = w / 2, y = b.groundY(x, z), row = [[L, 0.01], [T, H], [-T, H], [-L, 0.01]] as const, t = Tube[o.neon ?? 'magenta'];
  b.at(x, y, z, h, () => {
    for (let i = 0; i < 3; i++) { const [za, ya] = row[i], [zc, yc] = row[i + 1]; b.quad(V(-X, ya, za), V(X, ya, za), V(X, yc, zc), V(-X, yc, zc), i === 1 ? Look.wood : DECK, 0, 0, w / 3, Math.hypot(zc - za, yc - ya) / 3); for (const s of [-1, 1]) { const p = V(s * X, 0, za), q = V(s * X, 0, zc), u = V(s * X, yc, zc), v = V(s * X, ya, za); s > 0 ? b.quad(p, q, u, v, Look.hazard, 0, 0.52, 1, 0.74) : b.quad(q, p, v, u, Look.hazard, 0, 0.52, 1, 0.74); } }
    for (const s of [-1, 1]) { b.beam(-X, H + 0.03, s * T, X, H + 0.03, s * T, 0.1, t); for (const k of [-1, 1]) { const Y = (q: number): number => 0.03 + (H * (L - q)) / up, A = V(0, Y(T + 1.2), s * (T + 1.2)), B = V(k * X * 0.62, Y(T + 3), s * (T + 3)), D = V(k * X * 0.62, Y(T + 3.9), s * (T + 3.9)), F = V(0, Y(T + 2.1), s * (T + 2.1)); (k > 0) === (s > 0) ? b.quad(D, B, A, F, Tube.warm) : b.quad(B, D, F, A, Tube.warm); } }
    b.hull(row.flatMap(([q, v]) => [V(-X, v, q), V(X, v, q)]).concat([V(-X, -0.3, L), V(X, -0.3, L), V(-X, -0.3, -L), V(X, -0.3, -L)]), 'wood'); b.lamp({ x: 0, y: H + 2, z: 0, color: t.col, intensity: 0.7, radius: 12, halo: 0 });
  });
  const poly = [step(x, z, h, -L, -X), step(x, z, h, -L, X), step(x, z, h, L, X), step(x, z, h, L, -X)], fx = -Math.sin(h), fz = -Math.cos(h); b.ground(poly, (px, pz) => { const q = Math.abs((px - x) * fx + (pz - z) * fz); return y + H * Math.min(1, Math.max(0, (L - q) / up)); }, true);
}
/** Parking bays side by side along `along`, noses towards h. cars = which of them hold a covered car. */
function bays(b: WorldBuilder, x: number, z: number, h: number, n: number, cars: string): void { for (let i = 0; i <= n; i++) { const [px, pz] = step(x, z, h, 0, (i - n / 2) * 3.4), P = (f: number, r: number): V3 => { const [ax, az] = step(px, pz, h, f, r); return V(ax, KERB + 0.02, az); }; b.chunkAt(px, pz); b.quad(P(-2.7, -0.07), P(-2.7, 0.07), P(2.7, 0.07), P(2.7, -0.07), LINE, 0, 0, 0.02, 0.7); if (i < n && cars[i] === '#') { const [cx, cz] = step(x, z, h, ((i * 7) % 3) * 0.25 - 0.2, (i + 0.5 - n / 2) * 3.4); put(b, 'tarpcar', cx, cz, h + (i % 4 === 1 ? PI : 0) + ((i * 5) % 3 - 1) * 0.05); } } }
type Thing = readonly [type: string, x: number, z: number, heading: number];
const things = (b: WorldBuilder, l: readonly Thing[]): void => { for (const [t, x, z, h] of l) put(b, t, x, z, h); };
/** String of lights between two breakable poles. */
function string(b: WorldBuilder, kit: CityKit, ax: number, az: number, cx: number, cz: number, n: number, hues: TubeId[]): void { const h = headingOf(cx - ax, cz - az) + Q; for (const [x, z] of [[ax, az], [cx, cz]]) put(b, 'stringpole', x, z, h, { tint: 0x5a5470 }); kit.cable(V(ax, KERB + 6.45, az), V(cx, KERB + 6.45, cz), 0.9, { lanterns: n, hues }); }

// ------------------------------------------------------------------ the places
const WARM: TubeId[] = ['warm', 'pink', 'warm', 'cyan'];
export function lots(b: WorldBuilder, kit: CityKit): void { longStay(b, kit); loadingBay(b, kit); brickCourt(b, kit); stageLot(b, kit); gateCourts(b, kit); understudyAlley(b, kit); shut(b, kit); }

/** South-west, x -178..-18, z 203..293. Ways out: east to Meridian Avenue, north to Canal Row, south-west past the foot of the roofs. */
function longStay(b: WorldBuilder, kit: CityKit): void {
  ramp(b, -76, 245, W, 9); arrow(b, -46, 245, E, 4); arrow(b, -132, 244, W, 3); arrow(b, -164, 214, N, 4); arrow(b, -160, 170, N, 3); arrow(b, -180, 296, 2.2, 3); line(b, 'crate', -106, 240.6, -106, 250.4, 1.63, 0.1); line(b, 'fence_wood', -160, 188, -168, 188, 2.6, 0);
  bays(b, -140, 279.5, N, 9, '##.#.##.#'); bays(b, -88, 277.5, S, 8, '#.##.#.#');
  // a flea market between the columns, open on both sides
  for (const [x0, x1] of [[-117, -84], [-82, -51], [-49, -17]]) kit.cable(V(x0, 5.4, 225), V(x1, 5.4, 225), 0.8, { lanterns: 5, hues: WARM });
  things(b, [['fruit_stall', -109, 225, N], ['noodle_stall', -104, 225.4, S], ['fruit_stall', -98.6, 224.8, N], ['table_umbrella', -93, 226, 0], ['cafe_chair', -91.4, 226.4, 1], ['cafe_chair', -94.6, 225.2, 4], ['noodle_stall', -74, 225, N], ['kiosk', -67.6, 225.4, S], ['fruit_stall', -61.4, 225, S], ['crate', -64, 228.6, 0.3], ['crate', -62.7, 228.8, 0.1], ['vending_machine', -40, 225.6, S], ['vending_machine', -38.5, 225.6, S], ['table_umbrella', -33, 224.6, 1], ['cafe_chair', -31.4, 225, 2], ['bin', -36, 226.2, 0], ['tyre_stack', -126, 222, 0], ['tyre_stack', -127.2, 223, 0], ['barrel', -138, 230, 0], ['barrel', -139.2, 230.4, 0], ['caravan', -152, 262, 0.5]]);
  paint(b, -80, 212, 0, -1, 30, words('navy', 'sun', 'BEHIND THIS WALL', 'ANOTHER WALL'), { h: 3 }); paint(b, -112, 212, 0, -1, 24, zigzag('teal', 'cream', 'coral'), { h: 3 });
  paint(b, -140, 184, 1, 0, 20, wayOut('CANAL ROW', -1), { h: 3 });
  paint(b, -39, 285, 0, 1, 22, wayOut('MERIDIAN AVENUE', -1)); paint(b, -57, 285, 0, 1, 14, eyes('pink', -1)); paint(b, -76, 285, 0, 1, 20, words('coral', 'cream', 'LONG STAY', 'LONGER THAN PLANNED')); paint(b, -96, 285, 0, 1, 20, stripes('cream', 'coral', 'sun', 'teal')); paint(b, -117, 285, 0, 1, 20, rays('sky', 'cream', 'sun')); paint(b, -138, 288, 0, 1, 20, words('teal', 'cream', 'NO PARKING', 'EVERYBODY DOES')); paint(b, -157, 288, 0, 1, 16, zigzag('plum', 'pink', 'sun')); paint(b, -174, 292, 0, 1, 16, wayOut('OUT', 1));
}
/** South-east, x 17..135, z 148..250. The yard behind the warehouses has three gaps to the south; from there west to Meridian Avenue, east to Beacon Street. */
function loadingBay(b: WorldBuilder, kit: CityKit): void {
  ramp(b, 72, 213.4, E, 8, { neon: 'cyan' }); arrow(b, 100, 206, E - 0.16, 4); arrow(b, 42, 217, W, 3); paint(b, 28, 216, 0, -1, 20, eyes('sky', -1, 'coral')); for (const x of [42.4, 87.6, 117.2]) arrow(b, x, 169, S, 3); arrow(b, 66, 157, W, 2); arrow(b, 98, 155, E, 2); arrow(b, 96, 243, -2, 2);
  bays(b, 65, 195, N, 10, '#.##.##.##'); line(b, 'crate', 97, 209.6, 97, 218, 1.68, 0.1);
  for (const [x0, x1] of [[20, 52], [54, 86]]) kit.cable(V(x0, 5.4, 226.5), V(x1, 5.4, 226.8), 0.8, { lanterns: 5, hues: ['warm', 'cyan', 'warm', 'amber'] });
  things(b, [['noodle_stall', 28, 226.4, N], ['fruit_stall', 33.6, 226, S], ['table_umbrella', 39, 227.4, 0], ['cafe_chair', 40.6, 227, 1], ['cafe_chair', 37.6, 228, 3], ['fruit_stall', 61, 227, N], ['kiosk', 67, 226.6, N], ['noodle_stall', 73, 227.2, S], ['crate', 79, 228, 0.2], ['crate', 80.4, 228.3, 0], ['pallet', 78, 230.2, 0.6], ['tyre_stack', 24, 242, 0], ['tyre_stack', 25.2, 242.5, 0], ['caravan', 104, 233, 1.1], ['fence_wood', 112, 196, Q], ['fence_wood', 112, 193.4, Q]]);
  // behind the warehouses
  things(b, [['container_small', 58, 162.4, 0.05], ['crate', 63, 162.8, 0.2], ['crate', 64.4, 163, 0], ['pallet', 71, 163, 0.4], ['fruit_stall', 76, 150, S], ['noodle_stall', 53, 150.2, S], ['tarpcar', 100, 148.6, Q], ['tarpcar', 107, 149, Q], ['dumpster', 80, 163.4, 0], ['tyre_stack', 45, 149.6, 0], ['crate', 90, 149, 0.4], ['crate', 91.4, 149.4, 0.1], ['generator', 112, 157, 1.4]]); for (const x of [50, 74, 98]) string(b, kit, x, 149.2, x + 3, 164, 4, WARM);
  paint(b, 60, 156, 0, -1, 24, wayOut('MERIDIAN AVENUE', -1)); paint(b, 80, 156, 0, -1, 14, eyes('sun', 1)); paint(b, 101, 156, 0, -1, 20, wayOut('BEACON STREET', 1)); paint(b, 65, 157, 0, 1, 34, stripes('cream', 'teal', 'sun', 'coral')); paint(b, 102, 155, 0, 1, 20, words('coral', 'cream', 'DELIVERIES', 'NOT TODAY')); paint(b, 46, 157, -1, 0, 14, wayOut('OUT', -1)); paint(b, 116, 171, 1, 0, 12, wayOut('OUT', 1, 'teal'));
  paint(b, 65, 200, 0, -1, 34, words('teal', 'cream', 'THIS WALL IS NOT FOR SALE', 'NEITHER ARE THE CARS')); paint(b, 102, 200, 0, -1, 20, rays('plum', 'pink', 'sun')); paint(b, 50, 197, -1, 0, 22, zigzag('navy', 'sun', 'coral')); paint(b, 57, 240, 0.6, 1, 18, stripes('sky', 'navy', 'cream', 'coral')); paint(b, 40, 240, 0.5, 1, 14, eyes('leaf', -1)); paint(b, 27, 240, 0.1, 1, 13, zigzag('cream', 'teal', 'coral'));
}
/** West, x -262..-190, z -84..-8, in line with the market hall. Ways out: north to Halogen Street, south to Lumen Street, both on x -214. */
function brickCourt(b: WorldBuilder, kit: CityKit): void {
  ramp(b, -214, -44, N, 8, { rise: 0.9, neon: 'amber' }); arrow(b, -214, -60, N, 3); arrow(b, -214, -26, S, 3); arrow(b, -246, -50, E, 2); bays(b, -196.6, -45, W, 7, '#.##.##'); string(b, kit, -226, -72, -202, -68, 5, WARM); string(b, kit, -228, -18, -203, -20, 5, WARM);
  things(b, [['fruit_stall', -236, -70, S], ['noodle_stall', -243, -70, S], ['crate', -230, -72, 0.2], ['crate', -231.4, -72.2, 0], ['tarpcar', -246, -14, 1.5], ['tyre_stack', -236, -12.4, 0]]);
  paint(b, -235, -60, 0, -1, 18, wayOut('HALOGEN STREET', 1)); paint(b, -254, -60, 0, -1, 18, rays('coral', 'sun', 'cream')); paint(b, -198, -65, 0, -1, 13, wayOut('HALOGEN', -1)); paint(b, -200, -53, 1, 0, 18, stripes('cream', 'plum', 'coral', 'sun')); paint(b, -200, -72, 1, 0, 14, zigzag('sky', 'navy', 'cream')); paint(b, -200, -30, 1, -0.2, 18, words('navy', 'sun', 'BALL GAMES', 'WITH CARS ONLY'));
  paint(b, -237, -20, 0, 1, 18, wayOut('LUMEN STREET', -1, 'teal')); paint(b, -258, -20, 0, 1, 14, eyes('coral', -1)); paint(b, -198, -20, 0, 1, 13, wayOut('LUMEN', 1, 'teal')); paint(b, -262, -66, -1, 0, 16, zigzag('leaf', 'cream', 'sun')); paint(b, -262, -36, -1, 0, 14, stripes('navy', 'pink', 'sun', 'teal'));
}
/** Behind the theatres, x -264..-184, z -226..-144: scenery that never made it to the stage. Ways out: north-west beside the subway, east through two gaps to Tanner Street. */
function stageLot(b: WorldBuilder, kit: CityKit): void {
  ramp(b, -222, -186, N + 0.55, 8, { neon: 'pink' }); arrow(b, -256, -214, 0.25, 3); arrow(b, -190, -231, E, 3); arrow(b, -192, -147.8, E, 3); bays(b, -190.4, -190, W, 9, '##.#.##.#'); string(b, kit, -250, -206, -232, -178, 6, WARM); string(b, kit, -214, -214, -200, -190, 5, WARM);
  things(b, [['glass_panel', -240, -170, 0.4], ['glass_panel', -237.4, -171.1, 0.4], ['statue', -246, -160, 0.8], ['statue', -252, -178, 2], ['container_small', -232, -152, 0.1], ['container_small', -228, -152.4, -0.1], ['crate', -222, -152, 0.3], ['crate', -220.6, -152.3, 0], ['portable_toilet', -262, -152, 0], ['portable_toilet', -260.4, -152, 0], ['noodle_stall', -208, -160, 2.4], ['fruit_stall', -214, -168, 0.4], ['table_umbrella', -206, -168, 0], ['cafe_chair', -204.4, -168.6, 1], ['cafe_chair', -207.4, -167.2, 3], ['floodlight', -258, -196, -1.2], ['floodlight', -196, -156, 2], ['swan', -238, -190, 0.6], ['caravan', -214, -221, 1.6]]); line(b, 'fence_wood', -206, -198, -200, -204, 2.6, 0.8);
  paint(b, -212, -210, 0, -1, 26, words('plum', 'sun', 'STAGE DOOR', 'NO AUTOGRAPHS')); paint(b, -244, -214, -0.26, -1, 22, rays('navy', 'pink', 'sun')); paint(b, -192, -216, 1, 0, 20, wayOut('TANNER STREET', -1)); paint(b, -192, -194, 1, 0, 18, zigzag('coral', 'cream', 'navy')); paint(b, -192, -174, 1, 0, 18, stripes('sun', 'coral', 'plum', 'teal')); paint(b, -192, -157, 1, 0, 14, wayOut('TANNER STREET', 1));
  paint(b, -199, -156, 0, 1, 18, eyes('teal', -1)); paint(b, -219, -156, 0, 1, 20, words('cream', 'coral', 'ALL SCENERY MUST GO')); paint(b, -240, -156, 0, 1, 20, zigzag('sky', 'plum', 'cream')); paint(b, -259, -156, 0, 1, 16, stripes('teal', 'cream', 'sun', 'coral'));
}
/** Left and right of the Northgate, z -180..-148: a way round the tunnel on either side. */
function gateCourts(b: WorldBuilder, kit: CityKit): void {
  arrow(b, 30, -166, W, 2); arrow(b, 42, -178, N, 3); arrow(b, 42, -152, N, 2); arrow(b, -30, -166, E, 2); arrow(b, -46, -178, N, 3);
  things(b, [['tarpcar', 47.6, -154, 0], ['tarpcar', 24, -176.4, Q], ['fruit_stall', 22, -150.6, 0], ['noodle_stall', 29, -150.4, 0], ['crate', 47.6, -166, 0.2], ['crate', 48, -167.6, 0], ['crate', 47.4, -169, 0.4], ['tarpcar', -52, -164, 0.05], ['tarpcar', -52.4, -158, -0.05], ['fruit_stall', -26, -146.6, 0], ['crate', -35, -146.8, 0.3], ['crate', -36.4, -147, 0], ['noodle_stall', -24, -177.4, S], ['tyre_stack', -30, -178, 0], ['tyre_stack', -31.2, -178, 0]]); string(b, kit, 21, -152.4, 49, -156, 6, WARM); string(b, kit, -22, -149, -54, -153, 6, WARM);
  paint(b, 40, -160, 1, 0, 26, wayOut('PAPERCLIP STREET', -1)); paint(b, 32, -160, 0, 1, 28, stripes('navy', 'sun', 'coral', 'cream')); paint(b, 42, -208, 1, 0, 30, zigzag('teal', 'cream', 'sun')); paint(b, 42, -208, -1, 0, 26, words('coral', 'cream', 'THE TUNNEL IS PRETTIER', 'SO THEY SAY'));
  paint(b, -46, -166, -1, 0, 22, wayOut('ENCORE STREET', 1)); paint(b, -36, -160, 0, 1, 28, words('teal', 'cream', 'YOU ARE NOT LOST', 'THE STREET IS')); paint(b, -46, -208, 1, 0, 28, rays('pink', 'cream', 'coral')); paint(b, -46, -200, -1, 0, 22, stripes('cream', 'navy', 'teal', 'sun'));
}
/** The alley between Tanner Street and the arcade, x -117..-106, z -250..-136: straight through from Encore Street to Halogen Street. */
function understudyAlley(b: WorldBuilder, kit: CityKit): void {
  arrow(b, -114.6, -148, S, 3); arrow(b, -112, -232, N, 3); for (const z of [-160, -186, -212, -238]) kit.cable(V(-117.6, 7, z), V(-106.4, 6.8, z + 3), 0.7, { lanterns: 3, hues: WARM });
  things(b, [['dumpster', -116.4, -170, E], ['crate', -108.6, -176, 0.2], ['crate', -109, -177.4, 0], ['bin', -116.8, -192, 0], ['vending_machine', -116.9, -200, E], ['crate', -115.8, -218, 0.3], ['pallet', -110, -222, 0.5]]); line(b, 'fence_wood', -115.6, -204, -109.4, -204, 2.6, 0);
  paint(b, -112, -155, -1, 0, 18, wayOut('HALOGEN STREET', -1)); paint(b, -112, -178, 1, 0, 20, stripes('cream', 'plum', 'pink', 'sun')); paint(b, -112, -196, -1, 0, 18, words('coral', 'cream', 'SHORTCUT', 'IN THEORY')); paint(b, -112, -236, -1, 0, 18, wayOut('ENCORE STREET', 1, 'teal')); paint(b, -112, -216, 1, 0, 20, zigzag('navy', 'coral', 'cream'));
}
/** Four metres between the Halcyon and the offices behind it: too narrow to turn, too tempting to leave open. Now there is a wall with a view on it. */
function shut(b: WorldBuilder, kit: CityKit): void {
  for (const [ax, az, cx, cz, say] of [[-137.6, -82.4, -140.8, -77.6, 'NOT A WAY'], [-97.2, -77.6, -92.8, -82.4, 'NOR THIS']] as const) { const l = Math.hypot(cx - ax, cz - az); b.at((ax + cx) / 2, 0, (az + cz) / 2, headingOf(-(cz - az), cx - ax), () => { b.box(0, 0, 0.3, l, 4.4, 0.6, Look.brick, { solid: 'wall', aoBase: 0.5 }); const h = Math.min(0.8, (l * 0.8) / strokeW(say, 1)); b.wall(l / 2 - 0.3, -0.02, -l / 2 + 0.3, -0.02, 1, 3.4, C.sun); strokes(b, say, 0, 1.9, -0.05, h, h * 0.18, C.navy); b.lamp({ x: 0, y: 3.6, z: -2, color: Neon.amber, intensity: 0.8, radius: 8, halo: 0 }); }); } void kit;
}
