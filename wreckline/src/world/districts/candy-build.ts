/**
 * CANDY COAST, building kit: a holiday town that has stood in the sun for fifty years. Stucco hotels with balconies, arches, steps, festoon bulbs,
 * and signs in real letters. The houses of the old town are in candy-house.ts.
 * All builders work in the frame they are called in: y = 0 is the pavement they stand on.
 * Colliders and the order of the dice (r) belong to the game: change what one sees, never those.
 */
import type { V3 } from '../../core/types';
import type { Rng } from '../../core/rng';
import { ccw, glow, inset, mat, rect, roundCorners, withMat, type Mat, type P2, type WorldBuilder } from '../builder';
import { layerRect } from '../../render/layers';
import { C as NARROW, W as WIDE, type Face } from './candy-type';
import { darken, lighten, type Kit } from './kit';
import { Look, Neon, Shops, Skin, Tube } from './looks';

/** Colours of lamps (the pools they throw). Warm bulbs everywhere, colour beside a real neon sign. */
export const Candy = { pink: 0xff5c94, mint: 0x46e8bc, bulb: 0xffcf96, cream: 0xffe6c4 } as const;
/** Things that shine: real neon (pink, mint, coral, sky), bulbs, and white LED strips (cream). */
export const Neo = { pink: glow(0xff4a78, 0.78), mint: glow(0x4fe0b0, 0.6), bulb: glow(0xffcb8c, 0.72), cream: glow(0xffe2bd, 0.46), coral: glow(0xff5f38, 0.76), sky: glow(0x59b4ff, 0.7) };
export type Hue = keyof typeof Neo;
const PLASTER = (c = 0xd6cebf): Mat => mat(c, { layer: 32, m: 3, col2: darken(c, 0.34), gloss: 0.04 });
const TIMBER = (c: number, m = 4): Mat => mat(c, { layer: 16, m, col2: darken(c, 0.2), gloss: 0.12 });
export const Sweet = {
  plaster: PLASTER, timberIn: TIMBER,
  /** Pantiles: ribs of 20 cm, v runs down the slope. */
  terracotta: mat(0xa9623f, { layer: 11, m: 4, col2: 0x86765a, gloss: 0.08 }),
  sand: mat(0xc6ae86, { layer: 14, m: 7, col2: 0x94805f, gloss: 0.04, variant: 'terrain' }),
  sandWet: mat(0x7d6a50, { layer: 14, m: 6, col2: 0x5d4f3e, gloss: 0.62, variant: 'terrain' }),
  planks: mat(0x9a8b78, { layer: 16, m: 4, col2: 0x867a6b, gloss: 0.2, variant: 'road' }),
  planksDark: mat(0x57504a, { layer: 16, m: 4, col2: 0x45403c, gloss: 0.12 }),
  timber: mat(0x6e6256, { layer: 16, m: 3, col2: 0x574e46, gloss: 0.08 }),
  promenade: mat(0x9f9583, { layer: 2, m: 4, col2: 0x5e564a, gloss: 0.24, variant: 'road' }),
  cobbles: mat(0x9b8f7f, { layer: 2, m: 2.6, col2: 0x655c50, gloss: 0.25, variant: 'road' }),
  /** Artificial grass, sun-bleached. */
  turf: mat(0x5c6547, { layer: 33, m: 2.4, col2: 0x4b533a, gloss: 0.04, variant: 'road' }),
  white: mat(0xe2ddd2, { gloss: 0.42 }), wallSea: mat(0xa8a08f, { layer: 3, m: 4, col2: 0x6f685b, gloss: 0.12 }), dark: mat(0x23282b, { gloss: 0.45 }), rock: mat(0x8b8172, { layer: 13, m: 6, col2: 0xa89c88, gloss: 0.1 }),
  /** Round piles under the pier, black at the foot. */ pile: mat(0x6b6154, { layer: 38, m: 1.5, col2: 0x4e4a40, gloss: 0.06 }),
  /** Painted steel of rides and rails. */ steel: mat(0xd9d6cc, { gloss: 0.5 }), steelDark: mat(0x46535a, { gloss: 0.5 }),
  /** Sheet steel cladding, painted. */ sheet: (c: number): Mat => mat(c, { layer: 11, m: 4, col2: 0x7d6b58, gloss: 0.3 }),
  /** Small glazed tiles, 30 x 15 cm. */ tiles: (c: number, c2 = 0xd8d6cc, variant: 'world' | 'road' = 'road'): Mat => mat(c, { layer: 34, m: 0.9, col2: c2, gloss: 0.6, variant }),
  pastel: [0xcdab98, 0xc3c7bc, 0xccb996, 0xd2ccc0, 0xc6a882, 0xbdc6c8],
};
const V = (x: number, y: number, z: number): V3 => ({ x, y, z });

// ------------------------------------------------------------------ small things
/** Paint and cloth of the things on the beach after a few summers (the tints in propdefs-candy.ts are those of the catalogue). */
const FADED: Record<string, number[]> = { beach_hut: [0x9db8b2, 0xd2b670, 0x7f99a6, 0xb47d6a, 0xe0dacb, 0x74907d], deck_chair: [0xb5533f, 0x466a82, 0xcf9f4e, 0x7d9a86], windbreak: [0x466a82, 0xb5533f, 0xcf9f4e, 0x7d9a86], dodgem: [0xa8281f, 0x20527c, 0xd39a2a, 0x2f6f55, 0x3a3f44] };
export const faded = (type: string, x: number, z: number): { tint?: number } => { const c = FADED[type]; return c ? { tint: c[Math.abs(Math.round(x * 7.3 + z * 13.7)) % c.length] } : {}; };
/** Festoon bulbs along a line, near detail only. Every few of them throw a little light. */
export function bulbs(b: WorldBuilder, pts: V3[], step = 1.4, s = 0.12, m: Mat | Mat[] = Neo.bulb, lamp = 0): void {
  const M = Array.isArray(m) ? m : [m]; let k = 0, left = 0; b.det(() => { for (let i = 0; i + 1 < pts.length; i++) { const a = pts[i], c = pts[i + 1], l = Math.hypot(c.x - a.x, c.y - a.y, c.z - a.z); let q = left; for (; q < l; q += step) { const t = q / l, x = a.x + (c.x - a.x) * t, y = a.y + (c.y - a.y) * t, z = a.z + (c.z - a.z) * t; bulb(b, x, y, z, s, M[k % M.length]); if (lamp && k % lamp === 0) b.lamp({ x, y, z, color: M[k % M.length].col, intensity: 0.45, radius: 9, halo: 0.8 }); k++; } left = q - l; } });
}
/** A lamp of a garland: six sides, narrow at the socket, round below. Twelve triangles. */
function pear(b: WorldBuilder, x: number, y: number, z: number, s: number, m: Mat): void { const r = s / 2, S = b['sink'](m.variant), i = b.vert(S, x, y + r * 1.5, z, 0, 1, 0, 0, 0, m, 1); b.vert(S, x, y - r * 0.85, z, 0, -1, 0, 0, 0, m, 1); for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2, c = Math.cos(a), e = -Math.sin(a); b.vert(S, x + c * r, y - r * 0.05, z + e * r, c, 0, e, 0, 0, m, 1); } for (let k = 0; k < 6; k++) { const p = i + 2 + k, q = i + 2 + ((k + 1) % 6); b.tri(S, i, p, q); b.tri(S, i + 1, q, p); } }
/** One round bulb: two cones, eight triangles, s across. */
export function bulb(b: WorldBuilder, x: number, y: number, z: number, s: number, m: Mat): void { const r = s / 2, S = b['sink'](m.variant), i = b.vert(S, x, y + r * 1.15, z, 0, 1, 0, 0, 0, m, 1); b.vert(S, x, y - r * 1.15, z, 0, -1, 0, 0, 0, m, 1); for (const [c, k] of [[1, 0], [0, -1], [-1, 0], [0, 1]]) b.vert(S, x + c * r, y, z + k * r, c, 0, k, 0, 0, m, 1); for (let k = 0; k < 4; k++) { const p = i + 2 + k, q = i + 2 + ((k + 1) % 4); b.tri(S, i, p, q); b.tri(S, i + 1, q, p); } }

/** Cable from a to c with real bulbs on it. n = how many of them light the ground (every other one), as the lanterns of kit.cable() do. */
export function festoon(b: WorldBuilder, a: V3, c: V3, sag: number, n = 4, w = 0.035): void {
  const L = Math.hypot(c.x - a.x, c.z - a.z), k = Math.max(4, Math.min(10, Math.round(L / 4))), P = (t: number): V3 => V(a.x + (c.x - a.x) * t, a.y + (c.y - a.y) * t - sag * 4 * t * (1 - t), a.z + (c.z - a.z) * t); b.chunkAt((a.x + c.x) / 2, (a.z + c.z) / 2);
  b.whole(() => b.tube(Array.from({ length: k + 1 }, (_, i) => P(i / k)), w, Look.black)); const m = Math.max(n * 2 + 2, Math.round(L / 1.5)); for (let i = 1; i < m; i++) { const p = P(i / m), far = i % 4 === 1; far ? pear(b, p.x, p.y - 0.13, p.z, 0.16, Neo.bulb) : b.det(() => pear(b, p.x, p.y - 0.12, p.z, 0.13, Neo.bulb)); }
  for (let i = 1; i <= n; i += 2) { const p = P(i / (n + 1)); b.lamp({ x: p.x, y: p.y - 0.4, z: p.z, color: Tube.warm.col, intensity: 0.32, radius: 8, halo: 0.8 }); }
}
const cache = new Map<string, { w: number; p: P2[]; t: number[][] }>(), DIGIT = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';
const letter = (f: Face, ch: string): { w: number; p: P2[]; t: number[][] } | null => { const g = f[ch]; if (!g) return null; const id = (f === WIDE ? 'W' : 'C') + ch; let o = cache.get(id); if (!o) { const t: number[][] = []; for (let i = 0; i < g[2].length; i += 3) t.push([DIGIT.indexOf(g[2][i]), DIGIT.indexOf(g[2][i + 1]), DIGIT.indexOf(g[2][i + 2])]); cache.set(id, (o = { w: g[0], p: g[1].split(' ').map((q) => { const [x, y] = q.split(','); return [+x / 200, +y / 200] as P2; }), t })); } return o; };
const face = (o: { narrow?: boolean }): Face => (o.narrow ? NARROW : WIDE);
/** Width of a line of letters that are h high. */
export const sayW = (text: string, h: number, o: { narrow?: boolean; track?: number } = {}): number => [...text].reduce((s, c) => s + (letter(face(o), c)?.w ?? (o.narrow ? 0.26 : 0.36)) + (o.track ?? 0.02), 0) * h;
/**
 * A line of real letters, cut out of sheet metal, middle at x, foot at y, seen from -Z of `heading`. Returns the height it got.
 * max = widest it may be. down = one letter below the other. deep = a second, darker copy that far behind, which reads as the depth of a box letter.
 */
export function say(b: WorldBuilder, text: string, x: number, y: number, z: number, heading: number, h: number, m: Mat, o: { narrow?: boolean; max?: number; track?: number; down?: boolean; deep?: number; side?: Mat; plate?: Mat } = {}): number {
  const f = face(o), W0 = o.down ? 0 : sayW(text, h, o); if (o.max && W0 > o.max) h *= o.max / W0; const W = o.down ? 0 : sayW(text, h, o), gap = (o.track ?? 0.02) * h;
  // the frame lies on its back: x = viewer's left, z = up, y = towards the viewer
  const run = (off: number, M: Mat): void => b.at(x, y, z, heading, () => { let px = W / 2; [...text].forEach((ch, i) => { const g = letter(f, ch), w = (g?.w ?? (o.narrow ? 0.26 : 0.36)) * h; if (g) { const l = o.down ? w / 2 : px - gap / 2, y0 = o.down ? -i * h * 1.2 : 0; b.flat(g.p.map(([a, c]) => [l - a * h, y0 + c * h] as P2), off, M, { tris: g.t }); } px -= w + gap; }); }, -Math.PI / 2);
  const deep = o.deep; if (deep) b.whole(() => run(-deep, o.side ?? Sweet.steelDark)); b.whole(() => run(0, m)); // a name stays whole or goes
  if (o.plate) b.at(x, y, z, heading, () => { const w = (o.down ? h * 1.1 : W + h * 0.6) / 2, y0 = o.down ? -(text.length - 1) * h * 1.2 - h * 0.3 : -h * 0.3, y1 = h * 1.3, zz = (o.deep ?? 0) + 0.04; b.quad(V(w, y0, zz), V(-w, y0, zz), V(-w, y1, zz), V(w, y1, zz), o.plate!, 0, 0, (w * 2) / o.plate!.us, (y1 - y0) / o.plate!.vs); b.quad(V(-w, y0, zz + 0.05), V(w, y0, zz + 0.05), V(w, y1, zz + 0.05), V(-w, y1, zz + 0.05), Look.boardBack, 0, 0, w, h / 2); });
  return h;
}
/** Colours of modern sign letters, lit from inside at night and plain acrylic by day. */
export const Sign = { red: glow(0xd63a26, 0.4), amber: glow(0xe79a26, 0.36), teal: glow(0x2c9c90, 0.42), blue: glow(0x2f6fc4, 0.46), white: glow(0xf4eee2, 0.3), green: glow(0x2f8f55, 0.42) };
export const INK = mat(0x2b2f31, { gloss: 0.25 }), PAPER = mat(0xe9e3d6, { gloss: 0.2 });
/** Enamelled sign on two posts, words in one or two lines. Local frame, front -Z, foot on the ground. */
export function board(b: WorldBuilder, w: number, h: number, y: number, lines: string[], o: { bg?: number; ink?: Mat; posts?: boolean } = {}): void {
  if (o.posts !== false) for (const s of [-1, 1]) b.beam(s * (w / 2 - 0.25), -0.4, 0.1, s * (w / 2 - 0.25), y + h + 0.08, 0.1, 0.1, Sweet.steelDark);
  b.box(0, y, 0, w, h, 0.07, mat(o.bg ?? 0x2f5a6a, { gloss: 0.4 }), { bottom: true, skipBack: true }); b.quad(V(-w / 2, y, 0.036), V(w / 2, y, 0.036), V(w / 2, y + h, 0.036), V(-w / 2, y + h, 0.036), Look.boardBack, 0, 0, w / 2, h / 2);
  const n = lines.length, k = (h * 0.8) / n; lines.forEach((t, i) => say(b, t, 0, y + h * 0.1 + (n - 1 - i) * k + k * 0.16, -0.045, 0, k * 0.68, o.ink ?? withMat(Sign.white, { glow: 0.16 }), { max: w * 0.88, narrow: true }));
}

// ------------------------------------------------------------------ facades
/** Glass and curtains of one window out of the photographed facades: a sash window (deco) or a tall one with a rail (flats). Room, curtains and light come with it. */
const sash = (n: number): [number, number, number, number] => { const c = n & 3, r = (n >> 2) & 3; return [(c + 37 / 256) / 4, 1 - (r + 183 / 256) / 4, (c + 219 / 256) / 4, 1 - (r + 15 / 256) / 4]; };
/** Left edges (of 1024) of the tall windows, row by row from the top. */
const TALL = [[82, 272, 594, 784], [16, 338, 528, 850], [82, 272, 594, 784], [16, 338, 528, 850]];
const french = (n: number): [number, number, number, number] => { const c = n & 3, r = (n >> 2) & 3, u = TALL[r][c]; return [u / 1024, 1 - (r * 256 + 240) / 1024, (u + 158) / 1024, 1 - (r * 256 + 34) / 1024]; };
const pane = (frame: number, seed: number, layer = 9): Mat => mat(0xd8d2c6, { layer, m: 1, col2: frame, kind: 9, glow: 0.85, seed, gloss: 0.12 });
const LOUVRE = (c: number): Mat => mat(c, { layer: 18, m: 1, gloss: 0.18 });

export interface Hotel { name: string; floors: number; col: number; trim?: number; neon: Hue; neon2?: Hue; round?: number; fin?: number; lit?: number; seed?: number; sale?: string; low?: string; solid?: boolean; /** deco = curved corners with eyebrows over the windows, flats = balconies on every floor. */ style?: 'deco' | 'flats'; /** Balustrade: 0 = steel rail, 1 = plastered wall, 2 = tinted glass. */ rail?: 0 | 1 | 2; /** Box letters instead of neon tubes. */ sign?: keyof typeof Sign }
/** Local frame: the front looks along -Z, w wide (x), d deep, the front wall at z = -d / 2. */
export function hotel(b: WorldBuilder, kit: Kit, w: number, d: number, o: Hotel): void {
  const X = w / 2, Z = d / 2, fh = 3.5, g = 4.6, H = g + o.floors * fh, seed = o.seed ?? 7, trim = PLASTER(lighten(o.trim ?? o.col, 0.45)), wall = PLASTER(o.col), n1 = Neo[o.neon], R = o.round ?? 5, deco = (o.style ?? (R > 5 ? 'deco' : 'flats')) === 'deco';
  const foot = roundCorners(ccw(rect(-X, -Z, X, Z)), [0, 0, R, R], 5), skin = deco ? Skin.deco(o.col, 0x6a6d68, o.lit ?? 0.68, seed) : { ...Skin.flats(o.col, 0x5a6163, o.lit ?? 0.68, seed), us: 16.333, vs: 14 }, back = (p: readonly P2[]) => (i: number) => { const a = p[i], c = p[(i + 1) % p.length]; return a[1] > Z - 0.5 && c[1] > Z - 0.5; };
  if (o.solid !== false) b.solidPoly(foot, -1, H, 'wall');
  // ground floor: shops and a dining room behind columns, a flat canopy with downlights
  const nf = Math.max(2, Math.round((w - R * 2) / 6)), fw0 = (w - R * 2) / nf; b.extrude(inset(foot, 1.1), 0, g, wall, { top: null, aoBase: 0.42, aoRise: 1.6 });
  const front1 = (l: number, q: number, z: number, k: number) => { const m = Math.max(1, Math.round((l - q) / 6)), s = (l - q) / m; for (let i = 0; i < m; i++) { const shop = [0, 3, 0, 3, 1][(seed + k + i * 2) % 5]; b.sign(l - i * s - 0.12, z, l - (i + 1) * s + 0.12, z, 0.1, 3.28, Shops.mat(shop, lighten(o.col, 0.1), [0x4b5558, 0x5b4a3a, 0x39535c][(seed + i) % 3]), [0, 0.012, 1, 0.745]); } };
  for (let i = 0; i < nf; i++) front1(X - R - i * fw0, X - R - (i + 1) * fw0, -Z + 1.05, i);
  if (R > 4) for (let i = 1; i < foot.length - 1; i++) { const a = foot[i], c = foot[(i + 1) % foot.length]; if (a[1] > Z - 1 || c[1] > Z - 1 || Math.hypot(a[0] - c[0], a[1] - c[1]) > R) continue; const k = 1 - 0.97 / R, m = Math.sign(a[0]) * (X - R), P = (q: P2): P2 => [m + (q[0] - m) * k, -Z + R + (q[1] + Z - R) * k], p = P(a), q = P(c), n = (a[0] > 0 ? i - 2 : i - 8), u = (n % 5) / 5; b.sign(p[0], p[1], q[0], q[1], 0.1, 3.28, Shops.mat(a[0] > 0 ? 0 : 3, lighten(o.col, 0.1), 0x4b5558), [0.04 + u * 0.92, 0.012, 0.04 + (u + 0.2) * 0.92, 0.745]); } // the dining room goes round the corner
  for (const s of [-1, 1]) { b.at(0, 0, 0, s > 0 ? -Math.PI / 2 : Math.PI / 2, () => { const l = s > 0 ? Z - 2.5 : Z - R, q = s > 0 ? -Z + R : -Z + 2.5; front1(l, q, -(X - 1.05), s + 4); }); b.lamp({ x: s * (X + 1.4), y: g - 1, z: 1, color: 0xffb877, intensity: 0.8, radius: 10, halo: 0 }); }
  for (let i = 0, n = Math.max(3, Math.round((w - R * 2) / 5)); i <= n; i++) b.cyl(X - R - ((w - R * 2) * i) / n, 0, -Z + 0.35, 0.27, g - 0.4, trim, { seg: 7, cap: false, ao: 0.5 });
  const lip = inset(foot, -1.1), lb = back(lip); b.extrude(lip, g - 0.42, g, trim, { top: trim, skip: lb }); b.flat(lip, g - 0.42, trim, { down: true, ao: 0.5 });
  b.det(() => { for (let i = 0; i < nf * 2; i++) { const x = X - R - ((i + 0.5) * fw0) / 2, z = -Z - 0.35; ceiling(b, x - 0.13, x + 0.13, z - 0.13, z + 0.13, g - 0.43, Neo.cream); } });
  for (const x of w > 26 ? [-w * 0.3, 0, w * 0.3] : [-w * 0.22, w * 0.22]) b.lamp({ x, y: g - 1, z: -Z - 1.2, color: 0xffb877, intensity: 1.05, radius: 11, halo: 0 });
  b.at(0, 0, Z - 1.1, Math.PI, () => deliveries(b, w - 2.6, seed, lighten(o.col, 0.1)));
  // the floors above
  b.extrude(foot, g, H, skin, { top: Look.roof, bay: deco ? 3 : 4.083, vZero: g });
  if (deco) { // a thin concrete eyebrow over every row of windows: its shade is what makes the front
    const open = foot.slice(1).concat([foot[0]]);
    for (let i = 1; i <= o.floors; i++) brow(b, open, i === o.floors ? 0.75 : 0.5, g + i * fh - (i === o.floors ? 0.1 : 0.34), i === o.floors ? 0.42 : 0.14, trim, i === o.floors);
    for (const s of [-1, 1]) b.box(s * (X - R - 0.4), g, -Z - 0.1, 0.5, H - g, 0.5, trim, { skipBack: true, skipTop: true });
  } else { // balconies: slab, rail, a wall between every two rooms
    const L = X - R + 0.5, D = 1.45, rail = o.rail ?? ((seed % 3) as 0 | 1 | 2), n = Math.max(2, Math.round((L * 2) / 8.166)), bar = rail === 0 ? mat(0xf0ece2, { layer: 28, m: 1, kind: 11 }) : rail === 1 ? trim : mat(0x9db4b4, { kind: 3, gloss: 1 });
    for (let i = 0; i < o.floors; i++) { const y = g + i * fh; if (i) { b.wall(L, -Z - D, -L, -Z - D, y - 0.2, y + (rail === 1 ? 0 : 0.02), trim, 0, 0.9, 1); ceiling(b, -L, L, -Z - D, -Z, y - 0.2, trim, 0.42); }
      if (rail === 1) b.wall(L, -Z - D, -L, -Z - D, y, y + 0.92, trim, 3, 0.94, 1); else b.sign(L, -Z - D, -L, -Z - D, y + 0.03, y + 1.03, bar, rail === 0 ? [0, RAIL[0], (L * 2) / 8, RAIL[1]] : [0, 0, 1, 1]); if (rail) b.beam(L, y + (rail === 1 ? 0.97 : 1.06), -Z - D, -L, y + (rail === 1 ? 0.97 : 1.06), -Z - D, 0.07, Sweet.steel); }
    for (let i = 0; i <= n; i++) { const x = L - (L * 2 * i) / n; b.quad(V(x + 0.09, g, -Z - D - 0.05), V(x - 0.09, g, -Z - D - 0.05), V(x - 0.09, H, -Z - D - 0.05), V(x + 0.09, H, -Z - D - 0.05), trim, 0, 0, 0.06, (H - g) / 3); b.quad(V(x + 0.09, g, -Z), V(x + 0.09, g, -Z - D - 0.05), V(x + 0.09, H, -Z - D - 0.05), V(x + 0.09, H, -Z), trim, 0, 0, 0.5, (H - g) / 3, 0.75, 0.8); b.quad(V(x - 0.09, g, -Z - D - 0.05), V(x - 0.09, g, -Z), V(x - 0.09, H, -Z), V(x - 0.09, H, -Z - D - 0.05), trim, 0, 0, 0.5, (H - g) / 3, 0.75, 0.8); }
    b.box(0, H - 0.1, -Z - D / 2, L * 2 + 0.6, 0.3, D + 0.5, trim, { bottom: true, skipBack: true });
    // somebody's holiday: sunshades and towels over the rail
    b.det(() => { for (let i = 0; i < o.floors * 2; i++) { const q = (seed * 7 + i * 13) % 17, y = g + (i % o.floors) * fh, x = L - 1.2 - ((q + 0.5) / 17) * (L * 2 - 2.4), c = [0xc9c1b2, 0x8fa9b5, 0xc58a6c, 0xd9c27e, 0xa8b59a][q % 5]; if (q % 3) b.quad(V(x + 0.45, y + 0.3, -Z - D - 0.06), V(x - 0.45, y + 0.3, -Z - D - 0.06), V(x - 0.45, y + 1.06, -Z - D - 0.04), V(x + 0.45, y + 1.06, -Z - D - 0.04), mat(c, { gloss: 0.02 })); else b.quad(V(x + 1.7, y + 2.25, -Z - D - 0.35), V(x - 1.7, y + 2.25, -Z - D - 0.35), V(x - 1.7, y + 3.1, -Z), V(x + 1.7, y + 3.1, -Z), mat(c, { gloss: 0.04 })); } });
  }
  { const t = inset(foot, 0.25), k = back(t); b.extrude(t, H, H + 1.05, trim, { top: null, skip: k }); }
  // the fin in the middle with the name down its front
  const f = o.fin ?? 9, fw = 3.4, zf = deco ? -Z - 1.8 : -Z - 1.7, top = H + f - 0.8, len = [...o.name].length, hv = Math.min(2.2, (top - g - 1.4) / (len * 1.2)), down = len <= 12 && hv > 1.05;
  if (deco) for (const [k, up, out] of [[2.6, 0.35, 0.5], [1.75, 0.65, 0.9], [1, 1, 1.4]] as const) b.box(0, g, -Z - out / 2 + 0.2, fw * k, H - g + f * up, out + 1.2, k === 1 ? trim : wall, { bevel: 0.08 });
  else if (down) b.box(0, g, -Z - 0.6, 2.7, H - g + f, 2.2, wall, { bevel: 0.06 });
  const L1 = o.sign ? Sign[o.sign] : null; if (down) { if (L1) say(b, o.name, 0, top - hv, zf - 0.17, 0, hv, L1, { down: true }); else kit.letters(o.name, 0, top - hv, zf - 0.08, 0, hv, n1, { align: 'v', thick: 0.075, bare: true }); }
  b.lamp({ x: 0, y: g + 3, z: -Z - 5, color: 0xffd2a4, intensity: 0.7, radius: 17, halo: 0 });
  if (!down) { const h = Math.min(2.4, (w * 0.86) / (sayW(o.name, 1) || 1)); if (L1) say(b, o.name, 0, H + 1.7, -Z + 1.2, 0, h, L1); else kit.letters(o.name, 0, H + 1.7, -Z + 1.2, 0, Math.min(2.4, (w * 0.9) / (len * 0.9)), n1, { thick: 0.085, bare: true }); const W = w * 0.44, y = H + 1.7; for (const q of [-0.2, h * 0.98]) b.beam(W, y + q, -Z + 1.42, -W, y + q, -Z + 1.42, 0.1, Sweet.steelDark); b.whole(() => { for (let i = 0; i <= 6; i++) { const x = W - (W * 2 * i) / 6; b.beam(x, H, -Z + 1.45, x, y + h, -Z + 1.45, 0.1, Sweet.steelDark); } }); b.det(() => { for (let i = 0; i <= 6; i++) { const x = W - (W * 2 * i) / 6; b.beam(x, H, -Z + 3.4, x, y + h * 0.8, -Z + 1.5, 0.07, Sweet.steelDark); } }); }
  // it comes down on Friday
  b.det(() => { if (o.sale) { const t = 0.86, W = Math.min(w * 0.42, sayW(o.sale, t, { narrow: true }) + 1), x = -X + Math.min(R, 5) + W / 2 + 0.4, y = g + fh * 1.05, q = -Z - (deco ? 0.62 : 1.62); b.quad(V(x + W / 2, y, q), V(x - W / 2, y, q), V(x - W / 2, y + t + 0.7, q), V(x + W / 2, y + t + 0.7, q), mat(0xe6dfcf, { gloss: 0.05 })); say(b, o.sale, x, y + 0.36, q - 0.03, 0, t, mat(0x9b2a22), { narrow: true, max: W - 0.7 }); } if (o.low) say(b, o.low, X * 0.52, g + 0.12, -Z - 1.16, 0, 0.62, Sign.white); });
  b.box(-w * 0.3, H, Z * 0.3, 5, 3, 4.4, wall, {});
}
/** The side of a hotel that no guest sees: roller doors, kitchen windows, vents, a door for the staff, pipes. z = 0 is the wall, w wide, the yard towards -Z. */
function deliveries(b: WorldBuilder, w: number, seed: number, col: number): void {
  const n = Math.max(3, Math.round(w / 4.6)), s = w / n, trim = mat(0x6d7274, { gloss: 0.35 }), pale = PLASTER(lighten(col, 0.3)), door = [0x7d8d93, 0x8d8676, 0x6b7f86][seed % 3]; let word = 0;
  for (let i = 0; i < n; i++) { const x = w / 2 - s * (i + 0.5), k = (seed + i * 3) % 5; if (k === 0 || k === 3) { b.sign(x + 1.5, -0.03, x - 1.5, -0.03, 0, 2.95, mat(door, { layer: 18, m: 3, col2: 0x4d6a78, gloss: 0.3 }), [0, 0.02, 1, 0.98]); b.det(() => { b.wall(x + 1.68, -0.08, x - 1.68, -0.08, 2.95, 3.2, trim); for (const e of [1.59, -1.59]) b.wall(x + e + 0.09, -0.08, x + e - 0.09, -0.08, 0, 2.95, trim); }); }
    else if (k === 1) for (const e of [1, 0, -1]) { b.sign(x + e * 1.35 + 0.55, -0.02, x + e * 1.35 - 0.55, -0.02, 1.7, 2.95, pane(0xb9b4a8, (seed + i * 5 + e) & 31), sash((i * 3 + e + 5) & 15)); b.det(() => b.wall(x + e * 1.35 + 0.65, -0.05, x + e * 1.35 - 0.65, -0.05, 1.58, 1.7, pale)); }
    else if (k === 2) { b.wall(x + 1.4, -0.03, x + 0.45, -0.03, 0, 2.1, mat(0x5b676c, { gloss: 0.35 })); b.until(60, () => { lantern(b, x + 0.92, 2.35, -0.2); for (let j = 0; j < 4; j++) b.wall(x - 0.2, -0.05, x - 1.6, -0.05, 1.2 + j * 0.42, 1.52 + j * 0.42, mat(0x9aa09f, { layer: 18, m: 3, gloss: 0.3 })); }); b.lamp({ x: x + 0.9, y: 2.2, z: -1.2, color: Tube.warm.col, intensity: 0.7, radius: 9, halo: 0.8 }); }
    else if (word > 1) word++; else { b.until(60, () => { b.wall(x + 1.9, -0.02, x - 1.9, -0.02, 0, 1.5, PLASTER(darken(col, 0.3))); say(b, ['DELIVERIES', 'STAFF ONLY', 'LAUNDRY', 'NO GUESTS'][(seed + word++) % 4], x, 1.95, -0.03, 0, 0.62, mat(0x5a6468), { narrow: true, max: 3.6 }); }); }
    b.det(() => b.cyl(x - s / 2 + 0.3, 0, -0.1, 0.07, 4.5, mat(0x8f8a80, { gloss: 0.3 }), { seg: 5, cap: false })); }
}
/** Foot and top of the railing in the picture of fences. */
const RAIL = [0.001953, 0.123047] as const;
/** A flat piece that faces down. */
function ceiling(b: WorldBuilder, x0: number, x1: number, z0: number, z1: number, y: number, m: Mat, ao = 1): void { b.quad(V(x0, y, z0), V(x1, y, z0), V(x1, y, z1), V(x0, y, z1), m, 0, 0, (x1 - x0) / m.us, (z1 - z0) / m.vs, ao, ao); }
/** Concrete shade along an open line of corners (viewer's side = left of its direction, as in extrude), out metres deep. */
function brow(b: WorldBuilder, line: readonly P2[], out: number, y: number, h: number, m: Mat, lid = false): void {
  const q = inset(line, -out); for (let i = 0; i + 1 < line.length; i++) { const a = q[i], c = q[i + 1], d = line[i + 1], e = line[i], l = Math.hypot(c[0] - a[0], c[1] - a[1]); b.quad(V(a[0], y, a[1]), V(c[0], y, c[1]), V(c[0], y + h, c[1]), V(a[0], y + h, a[1]), m, 0, 0, l / m.us, h / m.vs, 0.92, 1); b.quad(V(e[0], y, e[1]), V(d[0], y, d[1]), V(c[0], y, c[1]), V(a[0], y, a[1]), m, 0, 0, l / m.us, out / m.vs, 0.45, 0.6); if (lid) b.quad(V(a[0], y + h, a[1]), V(c[0], y + h, c[1]), V(d[0], y + h, d[1]), V(e[0], y + h, e[1]), m, 0, 0, l / m.us, out / m.vs); }
}

// ------------------------------------------------------------------ the old town
/** Wall lantern: black iron, warm glass. y = foot of the glass. */
export function lantern(b: WorldBuilder, x: number, y: number, z: number): void { b.cyl(x, y, z, 0.09, 0.26, Neo.bulb, { seg: 4, r2: 0.13, cap: false }); b.cyl(x, y + 0.26, z, 0.17, 0.12, Look.black, { seg: 4, r2: 0.03, cap: false }); b.det(() => b.beam(x, y + 0.34, z, x, y + 0.34, z + 0.2, 0.04, Look.black)); }
/** Archway across a lane: opening `span` wide, crown at `h`, walls `t` thick (z), `side` metres of wall on both sides. Drive through along Z. */
export function arch(b: WorldBuilder, span: number, h: number, t: number, o: { side?: number; over?: number; m?: Mat; room?: boolean; down?: number; /** Colour of the plaster. */ col?: number; /** What is written over the crown, on the side towards -Z. */ text?: string; /** ... and on the other one. */ back?: boolean } = {}): void {
  const S = span / 2, side = o.side ?? 1.6, over = o.over ?? 1.6, m = o.m ?? PLASTER(o.col), W = S + side, T = h + over, Z = t / 2, spring = h - Math.min(S * 0.75, h - 2.6), n = 10, dn = o.down ?? 1, A: P2[] = Array.from({ length: n + 1 }, (_, i) => { const a = (i / n) * Math.PI; return [Math.cos(a) * S, spring + Math.sin(a) * (h - spring)]; }), stone = mat(0xb8ab95, { layer: 34, m: 3, col2: 0x7a705f });
  for (const [z, f] of [[-Z, 1], [Z, -1]] as const) { // f = 1: seen from -Z, where +X is on the viewer's left
    const Q = (x0: number, x1: number, a0: number, a1: number, c0: number, c1: number) => { const p = [V(x0 * f, a0, z), V(x1 * f, a1, z), V(x1 * f, c1, z), V(x0 * f, c0, z)]; b.quad(p[0], p[1], p[2], p[3], m, (W - x0) / m.us, a0 / m.vs, (W - x1) / m.us, c0 / m.vs, a0 < 1 ? 0.5 : 0.92, 1); };
    Q(W, S, -dn, -dn, T, T); Q(-S, -W, -dn, -dn, T, T); for (let i = 0; i < n; i++) Q(A[i][0], A[i + 1][0], A[i][1], A[i + 1][1], T, T);
  }
  { // cut stones round the opening, a stone foot
    const O = A.map(([x, y]): P2 => [x * (1 + 0.42 / S), spring + (y - spring) * (1 + 0.42 / (h - spring))]); for (const f of [1, -1]) { const zz = f * (-Z - 0.03); for (let i = 0; i < n; i++) { const p = [V(A[i][0] * f, A[i][1], zz), V(A[i + 1][0] * f, A[i + 1][1], zz), V(O[i + 1][0] * f, O[i + 1][1], zz), V(O[i][0] * f, O[i][1], zz)]; b.quad(p[0], p[1], p[2], p[3], stone, i * 0.44, 0.17, i * 0.44 + 0.44, 0.33, 0.85, 1); } for (const s of [-1, 1]) { const a = Math.max(s * S, s * (S + 0.42)), c = Math.min(s * S, s * (S + 0.42)), y1 = spring; f > 0 ? b.wall(a, zz, c, zz, -dn, y1, stone, 0, 0.5, 1) : b.wall(c, zz, a, zz, -dn, y1, stone, 0, 0.5, 1); } } }
  const inner: P2[] = [[S, -dn], ...A, [-S, -dn]]; for (let i = 0; i + 1 < inner.length; i++) { const p = inner[i], q = inner[i + 1]; b.quad(V(p[0], p[1], Z), V(p[0], p[1], -Z), V(q[0], q[1], -Z), V(q[0], q[1], Z), m, 0, 0, t / m.us, 0.4, 0.6, 0.6); }
  for (const s of [-1, 1]) { s > 0 ? b.wall(W, Z, W, -Z, -dn, T, m) : b.wall(-W, -Z, -W, Z, -dn, T, m); b.solid(s * (S + side / 2), (T - dn) / 2, 0, side / 2, (T + dn) / 2, Z, 'wall'); }
  b.solid(0, (T + h - 0.6) / 2, 0, S, (T - h + 0.6) / 2, Z, 'wall');
  for (const f of [1, -1]) b.at(0, 0, 0, f > 0 ? -Math.PI / 2 : Math.PI / 2, () => { const q = -W - 0.02, k = Math.round(span * 7 + h * 3 + f); b.wall(Z, q, -Z, q, -dn, 0.9, stone, 0, 0.5, 0.95); if (t > 4.6) for (const y of [1.3, 4.6]) { b.wall(0.74, q - 0.005, -0.74, q - 0.005, y - 0.1, y + 1.6, PLASTER(lighten(o.col ?? 0xd6cebf, 0.4))); b.sign(0.6, q - 0.02, -0.6, q - 0.02, y, y + 1.45, pane(0xc9c4b8, k & 31), sash((k + (y > 3 ? 5 : 0)) & 15)); for (const s of [-1, 1]) { const u = s * 0.62, e = s * 1.12; s > 0 ? b.sign(e, q - 0.12, u, q - 0.03, y - 0.03, y + 1.48, LOUVRE(0x7d95a3), [0.1, 0.1, 0.36, 0.82]) : b.sign(u, q - 0.03, e, q - 0.12, y - 0.03, y + 1.48, LOUVRE(0x7d95a3), [0.1, 0.1, 0.36, 0.82]); } } b.det(() => b.cyl(Z - 0.3, -dn, q - 0.04, 0.05, T + dn, mat(0x8f8a80, { gloss: 0.3 }), { seg: 5, cap: false })); });
  // tiled roof over it all, low pitched, with its eaves
  const y0 = o.room ? T + 2.7 : T, X = o.room ? W * 0.8 : W + 0.25, D = Z + 0.45, up = 1.1, l = (X * 2) / 4, s = Math.hypot(D, up) / 4; for (const f of [1, -1]) { b.quad(V(X * f, y0, -D * f), V(-X * f, y0, -D * f), V(-X * f, y0 + up, 0), V(X * f, y0 + up, 0), Sweet.terracotta, 0, 0, l, s); b.quad(V(X * f, y0 - 0.14, -D * f), V(-X * f, y0 - 0.14, -D * f), V(-X * f, y0, -D * f), V(X * f, y0, -D * f), Sweet.terracotta, 0, 0, l, 0.03, 0.7, 0.9); b.quad(V(X * f, y0 - 0.14, -Z * f * 0.9), V(-X * f, y0 - 0.14, -Z * f * 0.9), V(-X * f, y0 - 0.14, -D * f), V(X * f, y0 - 0.14, -D * f), Sweet.timber, 0, 0, l, 0.1, 0.4, 0.4); const e = V(X * f, y0 - 0.14, D * f), g = V(X * f, y0 - 0.14, -D * f), k = V(X * f, y0 + up, 0); b.quad(e, g, k, k, m, 0, 0, 1, 0.4); }
  if (o.room) { b.box(0, T, 0, W * 1.5, 2.6, t * 0.9, m, { skipTop: true }); if (W * 0.75 < W) for (const f of [1, -1]) b.quad(V(W * f, T, Z * f), V(W * f, T, -Z * f), V(W * 0.75 * f, T, -Z * f), V(W * 0.75 * f, T, Z * f), Sweet.terracotta, 0, 0, t / 4, 0.4); for (const x of [-S * 0.6, 0, S * 0.6]) for (const f of [-1, 1]) { const zz = f * (t * 0.45 + 0.02); b.sign(x - f * 0.5, zz, x + f * 0.5, zz, T + 0.8, T + 2.1, pane(0xc9c4b8, x ? 5 : 13), sash(Math.round(Math.abs(x * 3) + f * 2 + 5) & 15)); b.until(120, () => b.at(x, 0, f * t * 0.45, f > 0 ? Math.PI : 0, () => { for (const [l, q, z0, z1] of [[1.02, 0.52, -0.1, -0.04], [-0.52, -1.02, -0.04, -0.1]]) b.sign(l, z0, q, z1, T + 0.76, T + 2.14, LOUVRE(0x7d95a3), [0.1, 0.1, 0.36, 0.76]); b.wall(0.62, -0.09, -0.62, -0.09, T + 0.7, T + 0.8, PLASTER(lighten(m.col, 0.4))); })); } }
  // a band of plaster over the crown, dressed corners, and a lantern on each foot, on both sides
  for (const f of [0, Math.PI]) b.at(0, 0, 0, f, () => b.at(0, 0, -Z, 0, () => { const p = PLASTER(lighten(m.col, 0.35)); b.until(60, () => { b.wall(W + 0.08, -0.1, -W - 0.08, -0.1, T - 0.24, T - 0.02, p); ceiling(b, -W - 0.08, W + 0.08, -0.1, 0, T - 0.24, p, 0.45); b.quad(V(-W - 0.08, T - 0.02, 0), V(W + 0.08, T - 0.02, 0), V(W + 0.08, T - 0.02, -0.1), V(-W - 0.08, T - 0.02, -0.1), p); for (const e of [1, -1]) b.wall(e > 0 ? W + 0.01 : -W + 0.42, -0.03, e > 0 ? W - 0.42 : -W - 0.01, -0.03, 0.9, T - 0.24, stone); if (side > 1.2) for (const e of [1, -1]) lantern(b, e * (S + side / 2), 2.5, -0.2); }); }));
  if (o.text) for (const f of o.back ? [0, Math.PI] : [0]) say(b, o.text, 0, h + 0.55, f ? Z + 0.05 : -Z - 0.05, f, 0.7, glow(0xd8601c, 0.55), { max: span * 0.7 });
  b.lamp({ x: 0, y: h - 0.8, z: 0, color: 0xffa95e, intensity: 1.2, radius: 13, halo: 1.1 }); lantern(b, 0, h - 0.85, 0); b.beam(0, h - 0.5, 0, 0, h, 0, 0.04, Look.metalDark);
}
/** Broad steps going down along +Z, with a smooth collider so that a car can take them. */
export function steps(b: WorldBuilder, w: number, l: number, drop: number, m: Mat = Look.concrete, o: { n?: number; edge?: Mat; surface?: 'concrete' | 'wood' } = {}): void {
  const n = o.n ?? Math.max(3, Math.round(drop / 0.42)), X = w / 2; for (let i = 0; i < n; i++) { const z0 = (i * l) / n, z1 = ((i + 1) * l) / n, y = -(i * drop) / n, y1 = -((i + 1) * drop) / n; b.quad(V(-X, y, z1), V(X, y, z1), V(X, y, z0), V(-X, y, z0), m, 0, z1 / m.vs, w / m.us, z0 / m.vs); b.wall(-X, z1, X, z1, y1, y, o.edge ?? m, 0, 0.55, 0.8); }
  b.hull([V(-X, 0.02, 0), V(X, 0.02, 0), V(-X, -drop + 0.02, l), V(X, -drop + 0.02, l), V(-X, -drop - 1, l), V(X, -drop - 1, l), V(-X, -drop - 1, 0), V(X, -drop - 1, 0)], o.surface ?? 'concrete');
}
/** Ramp body: rises along -Z from 0 to h over l, w wide. Top in `m`, sides in `side`. edge = small lamps along both edges, on a painted board. */
export function wedge(b: WorldBuilder, w: number, l: number, h: number, m: Mat, side: Mat, surface: 'wood' | 'sand' | 'concrete' | 'dirt' = 'wood', o: { back?: number; edge?: Mat } = {}): void {
  const X = w / 2, Z = l / 2, k = o.back ?? 0, p = [V(-X, 0, Z), V(X, 0, Z), V(X, h, -Z), V(-X, h, -Z), V(X, 0, -Z - k), V(-X, 0, -Z - k)];
  b.quad(p[0], p[1], p[2], p[3], m, 0, 0, w / m.us, l / m.vs); b.quad(p[4], p[5], p[3], p[2], side, 0, 0, w / side.us, h / side.vs, 0.5, 1); b.quad(p[1], p[4], p[2], p[2], side, 0, 0, l / side.us, h / side.vs, 0.5, 1); b.quad(p[5], p[0], p[3], p[3], side, 0, 0, l / side.us, h / side.vs, 0.5, 1);
  b.hull([...p, V(-X, -0.6, Z), V(X, -0.6, Z), V(X, -0.6, -Z - k), V(-X, -0.6, -Z - k)], surface);
  const e = o.edge; if (e) for (const s of [-1, 1]) { b.beam(s * (X + 0.03), 0.02, Z, s * (X + 0.03), h, -Z, 0.1, Sweet.white, 0.16); marks(b, V(s * (X + 0.03), 0.12, Z), V(s * (X + 0.03), h + 0.1, -Z), 1.9, e); }
}
/** Small lamps in a row, seen from far: the edge of something to drive on. */
export function marks(b: WorldBuilder, a: V3, c: V3, step: number, m: Mat = Neo.bulb, s = 0.12): void { const L = Math.hypot(c.x - a.x, c.y - a.y, c.z - a.z), n = Math.max(1, Math.round(L / step)); for (let i = 0; i <= n; i++) { const t = i / n; bulb(b, a.x + (c.x - a.x) * t, a.y + (c.y - a.y) * t, a.z + (c.z - a.z) * t, s, m); } }
/** Arrow of two painted boards, flat on the ground, pointing along -Z of the caller's points: reflecting paint, wood underneath. y gives the height at (x, z). */
export function chevron(b: WorldBuilder, x: number, z: number, w: number, y: (x: number, z: number) => number, o: { rise?: number; wide?: number; m?: Mat } = {}): void { const r = o.rise ?? 1.8, t = o.wide ?? 1.1, m = o.m ?? ARROW; for (const k of [-1, 1]) { const p = [V(x, y(x, z - r), z - r), V(x + k * w, y(x + k * w, z), z), V(x + k * w, y(x + k * w, z - t), z - t), V(x, y(x, z - r - t), z - r - t)]; k > 0 ? b.quad(p[0], p[1], p[2], p[3], m, 0, 0, w / 4, t / 4) : b.quad(p[1], p[0], p[3], p[2], m, 0, 0, w / 4, t / 4); } }
export const ARROW = mat(0xe0a63a, { layer: 16, m: 4, col2: 0xb98a3c, kind: 7, glow: 0.24, variant: 'road' });
/** Lamp post of the seafront: painted steel with an opal globe. Not breakable, only for places cars cannot reach. */
export function pierLamp(b: WorldBuilder, x: number, y: number, z: number, hue: number = Candy.bulb): void { b.cyl(x, y, z, 0.1, 4.35, Sweet.steelDark, { seg: 6, r2: 0.055, cap: false }); b.det(() => b.cyl(x, y, z, 0.17, 0.7, Sweet.steelDark, { seg: 6, r2: 0.12, cap: false })); b.cyl(x, y + 4.35, z, 0.12, 0.2, Neo.bulb, { seg: 7, r2: 0.22, cap: false }); b.cyl(x, y + 4.55, z, 0.22, 0.22, Neo.bulb, { seg: 7, r2: 0.09 }); b.lamp({ x, y: y + 4.5, z, color: hue, intensity: 1.05, radius: 12, halo: 1.3 }); }
export { Look, Neon, Tube };
