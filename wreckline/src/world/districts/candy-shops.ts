/**
 * CANDY COAST, ground floors: shop fronts, cafes, house doors, awnings and hanging signs of the old town.
 * All of it is drawn in the frame of a wall: z = 0 is the plaster, the street is towards -Z, +X is the viewer's left, y = 0 the doorstep.
 * Openings really go into the wall. Behind the glass stand the scanned rooms of the four shop pictures (looks.ts), and the glass breaks (b.pane).
 */
import type { V3 } from '../../core/types';
import type { Rng } from '../../core/rng';
import { mat, withMat, type Mat, type WorldBuilder } from '../builder';
import { bulbs, lantern, Neo, say } from './candy-build';
import { canvas, darken, lighten } from './kit';
import { textW, word } from './glasshouse-shops';
import { hangAwning } from '../propdefs-fronts';
import { Look, Pics, Screen, Shops } from './looks';
import { boxW, boxWord, canBend, GAS, gasOf, placeRng, shine, tubes, tubeW } from './neon';

const V = (x: number, y: number, z: number): V3 => ({ x, y, z });
/** The plain part of a painted board in the shop pictures. */
export const PLAIN = [1.25 / 6, 3.08 / 4, 1.45 / 6, 3.66 / 4] as const;
/** Wall colours of joinery and boards after a few summers: slate blue, bottle green, brick, sand, petrol, oxblood, charcoal, sage. */
const PAINTS = [0x4b6473, 0x2f4d42, 0x8a4a38, 0xb89a63, 0x2f5560, 0x6a2f2c, 0x33383a, 0x7d8d78, 0x5a7f8c] as const;
const CLOTHS = [0x7f98a3, 0xb5654a, 0xcdbf9f, 0x5f7d6c, 0xc79a4f, 0x44606f, 0xa2503f] as const;
type Look1 = 'cafe' | 'bakery' | 'store' | 'shelves' | 'surf' | 'gelato' | 'fruit' | 'arcade' | 'garage' | 'maps' | 'shut';
export interface Trade { name: string; does: string; look: Look1; pet?: number }
/** name | trade | window. No name comes twice in one street, see deal(). */
const TRADES: Trade[] = `SALTY DOUGH|BAKERY|bakery
SECOND SCOOP|GELATO|gelato
WET FEET|SANDALS|shelves
BOARD STIFF|SURF HIRE|surf
WIPE OUT|SURF SCHOOL|surf
SHELL SHOCKED|SHELLS|shelves
BURNT AGAIN|SUN CREAM|store
SHADY DEALS|PARASOLS|store
OVERCAST|SUNGLASSES|shelves
TIDE AND PREJUDICE|BOOKS|store
BITTER LEMON|CAFE|cafe
SLOW COFFEE|CAFE|cafe
KNOT MY PROBLEM|ROPES|store
JAM TODAY|PRESERVES|shelves
BUCKET LIST|SPADES|store
BAIT AND SWITCH|TACKLE|store
COD KNOWS|FISH|fruit
SEA SICK|CHEMIST|shelves
HALF BAKED|BREAD|bakery
DRIFTWOOD|GIFTS|shelves
GULL PROOF|SNACKS|bakery
MELTED|ICES|gelato
LOST AT SEA|MAPS|maps
WEATHER PERMITTING|TERRACE|cafe
HOT POTATO|CHIPS|bakery
SMALL CHANGE|ARCADE|arcade
TWO STROKES|SCOOTERS|garage
OLIVE IT|DELI|fruit
GOOD THYME|HERBS|fruit
PASTA BEDTIME|KITCHEN|cafe
TOWEL RAIL|LINEN|store
SOLE MATES|SHOES|shelves
OUT TO LUNCH|LUNCH|cafe
SANDY CLAWS|PETS|shelves
LAST PRUNES|FRUIT|fruit
FLOAT ON|SWIM RINGS|surf
GRAND EXIT|TRAVEL|maps
BACK IN JUNE||shut
GONE SWIMMING||shut
CLOSED FOR SUN||shut`.split('\n').map((l) => { const [name, does, look] = l.split('|'); return { name, does, look: look as Look1 }; });

/** Hands out trades so that the same name never stands within sight of itself. */
export class Trades {
  private given: { t: Trade; x: number; z: number }[] = [];
  deal(x: number, z: number, r: Rng, want?: (t: Trade) => boolean): Trade {
    let best = TRADES[0], top = -1e9; for (const t of TRADES) { if (want && !want(t)) continue; let s = r.next() * 60 - (t.look === 'shut' ? 45 : 0); for (const g of this.given) { const d = Math.hypot(g.x - x, g.z - z); if (g.t === t) s -= d < 170 ? 1e5 / (d + 1) : 60; else if (g.t.look === t.look && d < 32) s -= 40; } if (s > top) { top = s; best = t; } }
    this.given.push({ t: best, x, z }); return best;
  }
}
/** What is at the back of the shop once the glass is gone (shopglass.ts). */
const BEHIND: Record<Look1, number> = { cafe: 0, bakery: 0, gelato: 0, store: 3, shelves: 3, fruit: 3, surf: 2, garage: 2, arcade: 1, maps: 3, shut: 2 };

// ------------------------------------------------------------------ parts
/** The four inner faces of an opening: l = viewer's left. */
export function reveal(b: WorldBuilder, l: number, q: number, y0: number, y1: number, d: number, m: Mat, floor = true, roof = true): void {
  const h = y1 - y0; b.quad(V(l, y0, 0), V(l, y0, d), V(l, y1, d), V(l, y1, 0), m, 0, 0, d / m.us, h / m.vs, 0.75, 0.62); b.quad(V(q, y0, d), V(q, y0, 0), V(q, y1, 0), V(q, y1, d), m, 0, 0, d / m.us, h / m.vs, 0.75, 0.62);
  if (roof) b.quad(V(q, y1, 0), V(l, y1, 0), V(l, y1, d), V(q, y1, d), m, 0, 0, (l - q) / m.us, d / m.vs, 0.55, 0.4); if (floor) b.quad(V(q, y0, d), V(l, y0, d), V(l, y0, 0), V(q, y0, 0), m, 0, 0, (l - q) / m.us, d / m.vs, 0.7, 1);
}
/** Board that stands out from the wall: front, underside and both ends. */
export function plank(b: WorldBuilder, l: number, q: number, y0: number, y1: number, out: number, m: Mat, top = false): void {
  b.wall(l, -out, q, -out, y0, y1, m); b.quad(V(q, y0, -out), V(l, y0, -out), V(l, y0, 0), V(q, y0, 0), m, 0, 0, (l - q) / m.us, out / m.vs, 0.5, 0.35); if (top) b.quad(V(q, y1, 0), V(l, y1, 0), V(l, y1, -out), V(q, y1, -out), m, 0, 0, (l - q) / m.us, out / m.vs);
  b.wall(l, 0, l, -out, y0, y1, m, 0, 0.8); b.wall(q, -out, q, 0, y0, y1, m, 0, 0.8);
}
/** Canvas awning: sloping cloth with a hanging edge, both cheeks and its shaded underside. bands = number of stripes, 0 = plain. */
export function awning(b: WorldBuilder, l: number, q: number, top: number, out: number, c: number, bands: number, drop = 0.42): void {
  const A = canvas(c), B = canvas(0xd9d1be), n = bands ? Math.max(3, Math.round(((l - q) / bands) / 2) * 2 + 1) : 1, w = (l - q) / n, y = top - out * drop, f = y - 0.2;
  for (let i = 0; i < n; i++) { const a = l - i * w, e = a - w, m = i % 2 ? B : A; b.quad(V(a, y, -out), V(e, y, -out), V(e, top, -0.02), V(a, top, -0.02), m, 0, 0, w, 1); b.quad(V(a, f, -out - 0.02), V(e, f, -out - 0.02), V(e, y, -out), V(a, y, -out), m, 0, 0, w, 0.2, 0.92, 1); }
  b.quad(V(q, y - 0.02, -out), V(l, y - 0.02, -out), V(l, top - 0.03, -0.02), V(q, top - 0.03, -0.02), canvas(darken(c, 0.4)), 0, 0, 2, 1, 0.65, 0.4); b.quad(V(q, y, -out), V(l, y, -out), V(l, f, -out - 0.01), V(q, f, -out - 0.01), canvas(darken(c, 0.4)), 0, 0, 2, 0.2, 0.7, 0.7);
  for (const x of [l, q]) { const s = x === l ? 1 : -1, k = b['sink']('world'), i = b.vert(k, x, y, -out, s, 0, 0, 0, 0, A, 0.9); b.vert(k, x, y, 0, s, 0, 0, 1, 0, A, 0.7); b.vert(k, x, top, 0, s, 0, 0, 1, 1, A, 1); s > 0 ? b.tri(k, i + 1, i, i + 2) : b.tri(k, i, i + 1, i + 2); }
}
const flat = (b: WorldBuilder, l: number, q: number, y0: number, y1: number, z: number, m: Mat): void => b.wall(l, z, q, z, y0, y1, m);
/** Flat round thing facing the street. */
function disc(b: WorldBuilder, x: number, y: number, z: number, r: number, m: Mat, n = 10, hole = 0): void {
  for (let i = 0; i < n; i += hole ? 1 : 2) { const P = (k: number, R: number): V3 => V(x - Math.cos((k / n) * Math.PI * 2) * R, y + Math.sin((k / n) * Math.PI * 2) * R, z); hole ? b.quad(P(i, r - hole), P(i, r), P(i + 1, r), P(i + 1, r - hole), m) : b.quad(V(x, y, z), P(i, r), P(i + 1, r), P(i + 2, r), m); }
}
/** Painted front door in a deep stone frame, glass above it, a step before it. y = 0 is the threshold; foot = how far the ground lies below it. */
export function frontDoor(b: WorldBuilder, x: number, c: number, stone: Mat, foot: number, r: Rng, lit: boolean): void {
  const l = x + 0.52, q = x - 0.52, d = 0.24, m = mat(c, { layer: 30, m: 1, col2: darken(c, 0.35), gloss: 0.25 }); reveal(b, l, q, 0, 2.5, d, stone, false);
  b.sign(l, d, q, d, 0, 2.02, m, [0.02, 0.508, 0.3, 0.992]); b.sign(l, d - 0.01, q, d - 0.01, 2.06, 2.5, Look.glass); flat(b, l, q, 2.0, 2.08, d - 0.03, withMat(m, { col: darken(c, 0.15) }));
  b.det(() => { for (const s of [1, -1]) { const u = s > 0 ? l + 0.17 : q, e = s > 0 ? l : q - 0.17; flat(b, u, e, 0, 2.5, -0.045, stone); } plank(b, l + 0.22, q - 0.22, 2.5, 2.7, 0.09, stone); if (foot > 0.04) { b.wall(l + 0.25, -0.42, q - 0.25, -0.42, -foot - 0.02, 0, stone, 0, 0.6); b.wall(l + 0.25, 0, l + 0.25, -0.42, -foot - 0.02, 0, stone, 0, 0.6); b.wall(q - 0.25, -0.42, q - 0.25, 0, -foot - 0.02, 0, stone, 0, 0.6); } b.quad(V(q - 0.25, 0, d), V(l + 0.25, 0, d), V(l + 0.25, 0, -0.42), V(q - 0.25, 0, -0.42), stone, 0, 0, 0.4, 0.15, 0.6, 1); });
  b.det(() => { for (const y of [0.25, 1.15]) for (const s of [0.24, -0.24]) { const e = withMat(m, { col: darken(c, 0.18) }); flat(b, x + s + 0.17, x + s - 0.17, y, y + 0.68, d - 0.012, e); } b.box(x - 0.38, 0.98, d - 0.05, 0.05, 0.13, 0.05, BRASS, { skipBack: true }); });
  if (lit) { const s = r.chance(0.5) ? 1 : -1; b.until(60, () => lantern(b, x + s * 0.92, 1.95, -0.2)); b.lamp({ x: x + s * 0.92, y: 2.1, z: -1.1, color: 0xffa95e, intensity: 0.9, radius: 9.5, halo: 1 }); }
}
const BRASS = mat(0xb08d4a, { kind: 4, gloss: 0.7 }), STEEL = mat(0x9aa0a2, { kind: 4, gloss: 0.6 });

// ------------------------------------------------------------------ a shop
export interface FrontOpts { l: number; q: number; /** Top of the wall that is ours: the floor above. */ top: number; /** How far the ground lies below the doorstep at the viewer's left and right end. */ foot: [number, number]; stone: Mat; wall: number; seed: number; /** Bulbs along the board, chairs outside: a place people stay. */ terrace?: boolean }
/** A whole front from l to q. The wall around it is the caller's; the opening is l..q, 0..2.72. */
export const SHOP_TOP = 2.72;
export function shopFront(b: WorldBuilder, t: Trade, r: Rng, o: FrontOpts): void {
  const { l, q } = o, w = l - q, mid = (l + q) / 2, D = 0.26, hue = PAINTS[r.int(0, PAINTS.length - 1)], dark = t.look === 'shut', J = mat(hue, { gloss: 0.4 }), P = Shops.mat, Y = SHOP_TOP;
  /** Cut-out of a shop picture, in metres of that picture; swap x0 and x1 to mirror it. */
  const pic = (a: number, e: number, y0: number, y1: number, shop: number, x0: number, x1: number, v0: number, v1: number, z = D): void => b.sign(a, z, e, z, y0, y1, P(shop, lighten(o.wall, 0.1), hue), [x0 / 6, v0 / 4, x1 / 6, v1 / 4]);
  b.until(120, () => reveal(b, l, q, 0, Y, D, o.stone)); const side = r.chance(0.5) ? 1 : -1, dw = 1.06, posts: number[] = [];
  const F = (x0: number, x1: number): [number, number] => (side > 0 ? [x0, x1] : [x1, x0]);
  // where the door is, and the window beside it
  const door = !dark && t.look !== 'cafe' && t.look !== 'arcade' && t.look !== 'garage' && w > 3.6, a = door && side > 0 ? l - dw : l, e = door && side < 0 ? q + dw : q, dl = side > 0 ? l : q + dw;
  if (door) { pic(dl, dl - dw, 0.0, Y, 0, 1.46, 2.42, 0.12, 2.98); posts.push(side > 0 ? a : e); }
  const riser = (h: number): void => { flat(b, a, e, 0, h, D - 0.1, J); b.det( () => { b.quad(V(e, h, D), V(a, h, D), V(a, h, D - 0.1), V(e, h, D - 0.1), J, 0, 0, 1, 0.1); if (h > 0.4) flat(b, a - 0.1, e + 0.1, 0.09, h - 0.1, D - 0.112, withMat(J, { col: darken(hue, 0.18) })); }); };
  switch (t.look) {
    case 'cafe': pic(a, e, 0, Y, 0, 0.36, 5.64, 0.12, 2.98); break;
    case 'arcade': pic(a, e, 0, Y, 1, 0.36, 5.64, 0.14, 2.98); break;
    case 'garage': pic(a, e, 0, Y, 2, ...F(0.42, 5.66), 0.14, 2.98); break;
    case 'bakery': riser(0.72); pic(a, e, 0.72, Y, 0, ...F(2.55, 5.5), 0.93, 2.6); break;
    case 'gelato': {
      riser(1.0); pic(a, e, 1.0, Y, 0, 2.55, 5.5, 1.05, 2.5); const n = Math.max(4, Math.round((a - e - 0.3) / 0.44)), s = (a - e - 0.3) / n; b.det(() => { b.box((a + e) / 2, 0.98, -0.02, a - e - 0.1, 0.07, 0.62, STEEL, { bottom: true }); for (let i = 0; i < n; i++) b.cyl(a - 0.15 - s * (i + 0.5), 1.05, -0.04, 0.17, 0.09, mat([0xe3cfae, 0x7a3d34, 0xa9b58c, 0xd8b262, 0xc48a80, 0x59402f, 0xd9d3c4][(i * 3 + o.seed) % 7], { gloss: 0.35 }), { seg: 7, r2: 0.09 }); }); break; }
    case 'store': pic(a, e, 0, Y, 3, 0.37, 3.04, 0.14, 2.98); break;
    case 'shelves': riser(0.62); pic(a, e, 0.62, Y, 3, ...F(1.8, 4.24), 0.55, 2.88); break;
    case 'fruit': {
      pic(a, e, 0, Y, 3, 1.8, 4.24, 0.4, 2.88); const n = Math.max(3, Math.round((a - e) / 0.72)), s = (a - e - 0.1) / n, F = t.name === 'COD KNOWS' ? [0x9fa9ad, 0xb5b0a6, 0x8a979d, 0xc2917f] : [0xb5421f, 0xc98a1c, 0x6f8a2a, 0x8a2432, 0xc06a24, 0x3f6a2c];
      b.until(60, () => { for (let i = 0; i < n; i++) { const x = a - 0.05 - s * i, u = x - s + 0.05, c = F[(i * 5 + o.seed) % F.length]; b.quad(V(x, 0.62, -0.5), V(u, 0.62, -0.5), V(u, 1.12, 0.02), V(x, 1.12, 0.02), mat(c, { layer: 37, m: 4.6, col2: darken(c, 0.55), gloss: 0.35 }), i * 0.3, 0, i * 0.3 + 0.16, 0.17); } flat(b, a - 0.05, e + 0.05, 0, 0.66, -0.51, Look.wood); for (const x of [a - 0.05, e + 0.05]) x > e + 0.1 ? b.wall(x, 0, x, -0.51, 0, 0.66, Look.wood) : b.wall(x, -0.51, x, 0, 0, 0.66, Look.wood); }); break; }
    case 'surf': {
      pic(a, e, 0, Y, 2, 4.2, 5.4, 0.3, 2.3); flat(b, a, e, 0.0, 0.34, D - 0.08, J); const n = Math.max(3, Math.round((a - e) / 0.72)), s = (a - e) / n, C = [0xd8d0bc, 0xb5533f, 0x5b7f8c, 0xcf9c43, 0x2f4d5a, 0xc98f7a];
      b.until(60, () => { for (let i = 0; i < n; i++) { const x = a - s * (i + 0.5), H = 2.0 + ((i * 7 + o.seed) % 4) * 0.12, m = mat(C[(i * 2 + o.seed) % 6], { gloss: 0.7 }), k = mat(C[(i * 2 + o.seed + 3) % 6], { gloss: 0.7 }); if ((i + o.seed) % 4 === 3) { for (let j = 0; j < 3; j++) disc(b, x, 0.72 + j * 0.62, D - 0.09, 0.3, mat(C[(i + j) % 6], { gloss: 0.5 }), 10, 0.13); continue; }
        const L = [[0, 0.12], [0.17, 0.2], [0.25, 0.75], [0.25, 1.2], [0.17, 1.75], [0, H]] as const; for (let j = 0; j + 1 < L.length; j++) { const [w0, y0] = L[j], [w1, y1] = L[j + 1]; b.quad(V(x + w0, 0.34 + y0, D - 0.06), V(x - w0, 0.34 + y0, D - 0.06), V(x - w1, 0.34 + y1, D - 0.08), V(x + w1, 0.34 + y1, D - 0.08), m); } flat(b, x + 0.03, x - 0.03, 0.55, H + 0.2, D - 0.1, k); } }); break; }
    case 'maps': { pic(a, e, 0, Y, 3, 0.37, 3.04, 0.14, 2.98); flat(b, a, e, 0, 0.6, D - 0.08, J); const n = Math.max(2, Math.round((a - e) / 1.1)), s = (a - e) / n; b.until(60, () => { for (let i = 0; i < n; i++) { const x = a - s * (i + 0.5), y = 0.95 + (i % 2) * 0.08; b.sign(x + 0.36, D - 0.05, x - 0.36, D - 0.05, y, y + 0.98, withMat(Screen.poster, { glow: 0.12 }), Pics.posters[1 + ((i + o.seed) % 4)]); } }); break; }
    case 'shut': { const g = mat([0x8d9698, 0x6f8089, 0xa89c86][o.seed % 3], { layer: 18, m: 3, col2: [0x4d6a78, 0x8f9a9c, 0x6d4a3c][o.seed % 3], gloss: 0.25 }); b.sign(l, D - 0.04, q, D - 0.04, 0, Y, g, [0, 0.02, Math.max(1, Math.round(w / 3)), 0.98]); break; }
  }
  // joinery: posts, a rail above eye level, a dark line under the board
  if (!dark && t.look !== 'garage') b.det( () => { const n = Math.max(1, Math.round((a - e) / 1.7)); if (t.look !== 'arcade' && t.look !== 'cafe') for (let i = 1; i < n; i++) posts.push(a - ((a - e) * i) / n); for (const x of posts) { flat(b, x + 0.05, x - 0.05, 0, Y, D - 0.1, J); b.wall(x + 0.05, D, x + 0.05, D - 0.1, 0, Y, J, 0, 0.7); b.wall(x - 0.05, D - 0.1, x - 0.05, D, 0, Y, J, 0, 0.7); } if (t.look !== 'cafe' && t.look !== 'arcade') { flat(b, l, q, 2.24, 2.32, D - 0.09, J); } });
  if (!dark) b.pane(l - 0.04, q + 0.04, Y - 0.05, BEHIND[t.look], hue);
  // step: covers the slope of the street
  const [fl, fq] = o.foot; if (Math.max(fl, fq) > 0.03) { const y = -Math.max(fl, fq) - 0.05; b.until(120, () => { b.wall(l + 0.12, -0.32, q - 0.12, -0.32, y, 0, o.stone, 0, 0.55); b.quad(V(q - 0.12, 0, 0), V(l + 0.12, 0, 0), V(l + 0.12, 0, -0.32), V(q - 0.12, 0, -0.32), o.stone, 0, 0, w / 4, 0.08); b.wall(l + 0.12, 0, l + 0.12, -0.32, y, 0, o.stone, 0, 0.55); b.wall(q - 0.12, -0.32, q - 0.12, 0, y, 0, o.stone, 0, 0.55); }); }
  // the name: on a painted board, with letters out of the painted boards downtown (two triangles each), or straight on the plaster
  const spot = b.world(mid, 0, 0), night = placeRng(spot.x, spot.z, 5), gas = gasOf(undefined, night), glows = night.next(), lit = !dark && glows < 0.72; // seven in ten have a sign that shines: tubes, or letters with a lamp inside
  const painted = r.chance(0.16), y0 = Y + 0.02, y1 = Math.min(o.top - 0.12, y0 + 0.62), room = w - 0.6, ink = r.chance(0.5) ? hue : 0x2c3336;
  if (painted) { const h = Math.min(0.42, (y1 - y0) * 0.7); b.until(60, () => say(b, t.name, mid, y0 + (y1 - y0 - h) / 2, -0.015, 0, h, mat(darken(hue, 0.25), { gloss: 0.1 }), { narrow: true, max: room })); }
  else {
    const board = ink, h = Math.min((y1 - y0) * 0.66, room / textW(t.name)), W = textW(t.name) * h, dh = h * 0.42, dw = t.does ? textW(t.does) * dh : 0, one = t.does && W + dw + 0.6 < room, x = one ? mid + (dw + 0.45) / 2 : mid, m = mat(darken(board, 0.2), { gloss: 0.3 }), z = -0.12, a0 = l - 0.1, e0 = q + 0.1;
    b.sign(a0, z, e0, z, y0, y1, P(0, 0x8a8a88, board), PLAIN); b.until(60, () => { b.quad(V(e0, y0, z), V(a0, y0, z), V(a0, y0, 0), V(e0, y0, 0), m, 0, 0, 1, 1, 0.5, 0.3); b.quad(V(e0, y1, 0), V(a0, y1, 0), V(a0, y1, z), V(e0, y1, z), m); b.wall(a0, 0, a0, z, y0, y1, m); b.wall(e0, z, e0, 0, y0, y1, m); if (!lit) word(b, t.name, x, y0 + (y1 - y0 - h) / 2, z - 0.012, h, board); if (one) word(b, t.does, x - W / 2 - 0.45 - dw / 2, y0 + (y1 - y0 - h) / 2, z - 0.012, dh, board); });
    if (lit) {
      const tube = glows < 0.3 && canBend(t.name), each = tube ? tubeW(t.name) : boxW(t.name), k = Math.min(h * (tube ? 0.95 : 1.08), (room - (one ? dw + 0.6 : 0)) / each), W1 = each * k, c = GAS[gas].tube; shine(b, a0, e0, y0, y1, z - 0.004, c, darken(board, 0.35), 0.85, Math.max(0.1, a0 - x - W1 / 2 + 0.12), Math.max(0.1, x - W1 / 2 - e0 + 0.12));
      b.until(120, () => { if (tube) tubes(b, t.name, x, (y0 + y1 - k) / 2, z - 0.01, k, c); else boxWord(b, t.name, x, (y0 + y1 - k) / 2, z - 0.03, k, mat(c, { kind: 7, glow: 0.5, gloss: 0.5 })); });
    }
  }
  // shade, bulbs, light on the pavement
  const kind = dark ? 0 : r.next(), out = o.terrace ? 1.9 : 1.25, cloth = CLOTHS[r.int(0, CLOTHS.length - 1)]; if (kind > 0.24 && !o.terrace) hangAwning(b, l + 0.05, q - 0.05, y0 - 0.02 + (painted ? 0 : -0.02), -0.02, cloth, kind > 0.62 ? '_s' : ''); /* a prop that comes off; the wide one of a cafe stays */ else if (kind > 0.24) b.until(120, () => awning(b, l + 0.05, q - 0.05, y0 - 0.02 + (painted ? 0 : -0.02), out, cloth, kind > 0.62 ? 0.5 : 0, o.terrace ? 0.26 : 0.42));
  if (o.terrace && !dark) bulbs(b, [V(l + 0.1, y1 + 0.08, -0.16), V(q - 0.1, y1 + 0.08, -0.16)], 1.2, 0.11, Neo.bulb);
  if (!dark && kind <= 0.24) b.det(() => { for (const x of [mid + w * 0.28, mid - w * 0.28]) { b.beam(x, y1 + 0.04, 0, x, y1 + 0.24, -0.34, 0.03, Look.black); b.cyl(x, y1 + 0.08, -0.36, 0.1, 0.12, Look.black, { seg: 6, r2: 0.04, cap: false }); } });
  if (!dark) b.lamp({ x: mid, y: 2.2, z: -1.9, color: t.look === 'arcade' ? GAS.magenta.lamp : lit ? GAS[gas].lamp : 0xffcf98, intensity: lit ? (gas === 'red' || gas === 'magenta' ? 1.05 : 1.3) : 0.8, radius: lit ? 10.5 : 9.5, halo: 0 });
  // a sign that hangs over the pavement
  if (!dark && t.does && r.chance(0.34)) { const x = side > 0 ? q - 0.3 : l + 0.3, h = 0.22, n = Math.min(1.7, textW(t.does) * h + 0.3), y = o.top + 0.25; b.det(() => { b.beam(x, y + 0.46, 0, x, y + 0.46, -n - 0.25, 0.035, Look.black); for (const s of [1, -1]) b.at(x + s * 0.03, y, -0.18 - n / 2, s > 0 ? -Math.PI / 2 : Math.PI / 2, () => { b.sign(n / 2, 0, -n / 2, 0, 0, 0.4, P(0, 0x8a8a88, ink), PLAIN); word(b, t.does, 0, 0.09, -0.012, Math.min(h, (n - 0.2) / textW(t.does)), ink); }); }); }
}
