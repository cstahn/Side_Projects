/**
 * CANDY COAST, building kit: art-deco hotels in pastel paint, white old-town houses, arches, steps, bulbs on strings.
 * All builders work in the frame they are called in: y = 0 is the pavement they stand on.
 */
import type { V3 } from '../../core/types';
import type { Rng } from '../../core/rng';
import { ccw, glow, inset, mat, rect, roundCorners, type Mat, type P2, type WorldBuilder } from '../builder';
import { darken, lighten, type Kit } from './kit';
import { Look, Neon, Skin, Tube } from './looks';
import { Board, boat, fish, lemon, PAINT, rays, stripes, zigzag, type Art, type Paint } from './murals';

export const Candy = { pink: 0xff5fa8, mint: 0x4de8c2, bulb: 0xffd27a, cream: 0xffe6c4 } as const;
/** Thin tubes: a bright line, never a lamp. */
export const Neo = { pink: glow(Candy.pink, 0.8), mint: glow(Candy.mint, 0.62), bulb: glow(Candy.bulb, 0.75), cream: glow(Candy.cream, 0.5), coral: glow(0xff7a5c, 0.75), sky: glow(0x6fc4ff, 0.7) };
export type Hue = keyof typeof Neo;
export const Sweet = {
  plaster: (c = 0xcdc6d8) => mat(c, { layer: 14, m: 9, col2: darken(c, 0.2), gloss: 0.06 }),
  terracotta: mat(0xa8543c, { layer: 11, m: 3, col2: 0x6a3230, gloss: 0.12 }),
  sand: mat(0x9a8878, { layer: 14, m: 6, col2: 0x6e5f60, gloss: 0.05, variant: 'terrain' }),
  sandWet: mat(0x5c5668, { layer: 14, m: 6, col2: 0x3a3850, gloss: 0.5, variant: 'terrain' }),
  planks: mat(0x7c6252, { layer: 16, m: 4, col2: 0x5a4a48, gloss: 0.28, variant: 'road' }),
  planksDark: mat(0x4e4048, { layer: 16, m: 4, col2: 0x342c38, gloss: 0.2 }),
  timber: mat(0x54444a, { layer: 16, m: 3, col2: 0x3a3038, gloss: 0.1 }),
  promenade: mat(0x82707e, { layer: 2, m: 6, col2: 0x4e4258, gloss: 0.32, variant: 'road' }),
  cobbles: mat(0x6e6474, { layer: 2, m: 2.2, col2: 0x3c3446, gloss: 0.32, variant: 'road' }),
  turf: mat(0x2f7a58, { layer: 0, m: 4, col2: 0x1f5540, gloss: 0.08, variant: 'road' }),
  white: mat(0xd6d2e0, { gloss: 0.25 }), wallSea: mat(0x8a8496, { layer: 3, m: 5, col2: 0x4a4860, gloss: 0.2 }), dark: mat(0x1a1626, { gloss: 0.3 }), rock: mat(0x4a4656, { layer: 13, m: 7, col2: 0x6a6272, gloss: 0.25 }),
  pastel: [0xa8708a, 0x6c9690, 0x9c8468, 0x8078a4, 0xa06c60, 0x6c8aa6],
};
const V = (x: number, y: number, z: number): V3 => ({ x, y, z });
/** Round bulbs along a line: small bright boxes, near detail only. Every few of them throw a little light. */
export function bulbs(b: WorldBuilder, pts: V3[], step = 1.4, s = 0.16, m: Mat | Mat[] = Neo.bulb, lamp = 0): void {
  const M = Array.isArray(m) ? m : [m]; let k = 0, left = 0; b.det(() => { for (let i = 0; i + 1 < pts.length; i++) { const a = pts[i], c = pts[i + 1], l = Math.hypot(c.x - a.x, c.y - a.y, c.z - a.z); let q = left; for (; q < l; q += step) { const t = q / l, x = a.x + (c.x - a.x) * t, y = a.y + (c.y - a.y) * t, z = a.z + (c.z - a.z) * t; b.box(x, y - s / 2, z, s, s, s, M[k % M.length], { bottom: true }); if (lamp && k % lamp === 0) b.lamp({ x, y, z, color: M[k % M.length].col, intensity: 0.45, radius: 9, halo: 1.1 }); k++; } left = q - l; } });
}

// ------------------------------------------------------------------ hotels
export interface Hotel { name: string; floors: number; col: number; trim?: number; neon: Hue; neon2?: Hue; round?: number; fin?: number; lit?: number; seed?: number; sale?: string; low?: string; solid?: boolean }
/** Local frame: the front looks along -Z, w wide (x), d deep, the front wall at z = -d / 2. */
export function hotel(b: WorldBuilder, kit: Kit, w: number, d: number, o: Hotel): void {
  const X = w / 2, Z = d / 2, fh = 3.5, g = 4.6, H = g + o.floors * fh, trim = mat(lighten(o.trim ?? o.col, 0.35), { gloss: 0.2, layer: 3, m: 6, col2: o.col }), wall = mat(o.col, { layer: 3, m: 6, col2: darken(o.col, 0.2), gloss: 0.12 }), n1 = Neo[o.neon], n2 = Neo[o.neon2 ?? 'cream'], R = o.round ?? 5;
  const foot = roundCorners(ccw(rect(-X, -Z, X, Z)), [0, 0, R, R], 5), skin = Skin.deco(o.col, lighten(o.trim ?? o.col, 0.45), o.lit ?? 0.3, o.seed ?? 7), front = foot.filter(([, z]) => z < Z - 0.01);
  if (o.solid !== false) b.solidPoly(foot, -1, H, 'wall');
  // ground floor: recessed glass between round columns, a canopy with one thin tube
  b.extrude(inset(foot, 1.1), 0, g, wall, { top: null, aoBase: 0.45, aoRise: 2 }); b.wall(X - R, -Z + 1.05, -X + R, -Z + 1.05, 0.5, g - 0.7, Skin.ribbon(0x5a4a5c, 0xd0a878, 0.75, (o.seed ?? 3) + 5), 0, 0.8, 1, -1.4);
  for (const s of [-1, 1]) { const q = X - 1.05, a = -Z + R, c = Z - 2.5; s > 0 ? b.wall(q, c, q, a, 0.5, g - 0.7, Skin.ribbon(0x5a4a5c, 0xd0a878, 0.6, (o.seed ?? 3) + 9), 0, 0.8, 1, -1.4) : b.wall(-q, a, -q, c, 0.5, g - 0.7, Skin.ribbon(0x5a4a5c, 0xd0a878, 0.6, (o.seed ?? 3) + 2), 0, 0.8, 1, -1.4); b.lamp({ x: s * (X + 1.4), y: g - 1, z: 1, color: 0xffb877, intensity: 0.8, radius: 10, halo: 0 }); }
  for (let i = 0, n = Math.max(3, Math.round((w - R * 2) / 5)); i <= n; i++) b.cyl(X - R - ((w - R * 2) * i) / n, 0, -Z + 0.35, 0.3, g, trim, { seg: 8, cap: false, ao: 0.5 });
  const lip = front.length > 2 ? inset(foot, -1.1) : foot; b.extrude(lip, g - 0.5, g, trim, { top: trim }); b.flat(lip, g - 0.5, trim, { down: true, ao: 0.4 }); b.neonBand(lip, g - 0.24, n1, 0.12, 0.06);
  for (const x of w > 26 ? [-w * 0.3, 0, w * 0.3] : [-w * 0.22, w * 0.22]) b.lamp({ x, y: g - 1, z: -Z - 1.2, color: 0xffb877, intensity: 1.05, radius: 11, halo: 0 });
  // body with thin ledges over the windows
  b.extrude(foot, g, H, skin, { top: Look.roof, bay: 3, vZero: g }); for (let i = 1; i <= o.floors; i++) { const y = g + i * fh - 0.1, q = inset(foot, i === o.floors ? -0.7 : -0.42); b.extrude(q, y, y + (i === o.floors ? 0.5 : 0.16), trim, { top: trim, aoBase: 0.7 }); }
  b.neonBand(foot, H + 0.62, n1, 0.13, 0.72); if (o.floors > 4) b.neonBand(foot, g + Math.round(o.floors * 0.55) * fh + 0.28, n2, 0.1, 0.46); b.extrude(inset(foot, 0.5), H, H + 1.3, trim, { top: null });
  // the pylon in the middle, in three steps, with the name down its front
  const f = o.fin ?? 9, fw = 3.4; for (const [k, up, out] of [[2.6, 0.35, 0.5], [1.75, 0.65, 0.9], [1, 1, 1.4]] as const) b.box(0, g, -Z - out / 2 + 0.2, fw * k, H - g + f * up, out + 1.2, k === 1 ? wall : trim, { bevel: 0.12 });
  const z = -Z - 1.24, top = H + f - 0.8, len = [...o.name].length, h = Math.min(2.3, (top - g - 1.2) / (len * 1.24)); if (len <= 12 && h > 1.05) kit.letters(o.name, 0, top - h, z - 0.06, 0, h, n1, { align: 'v', thick: Math.max(0.1, h * 0.06) });
  for (const x of [-fw / 2 - 0.05, fw / 2 + 0.05]) b.beam(x, g + 0.6, z, x, H + f, z, 0.1, n2); b.beam(-fw / 2, H + f + 0.06, z, fw / 2, H + f + 0.06, z, 0.12, n1); b.lamp({ x: 0, y: g + 3, z: -Z - 5, color: n1.col, intensity: 0.7, radius: 17, halo: 0 });
  if (len > 12 || h <= 1.05) kit.letters(o.name, 0, H + 1.9, -Z + 1.4, 0, Math.min(2.6, (w * 0.9) / (len * 0.9)), n1, { frame: true, thick: 0.13 });
  // it comes down on Friday
  b.det(() => { if (o.sale) { const t = Math.min(0.95, (w * 0.42) / (o.sale.length * 0.88)), W = o.sale.length * t * 0.92 + 1, x = -X + R + W / 2 + 0.4, y = g + fh * 1.12; b.box(x, y, -Z - 0.36, W, t + 0.8, 0.12, mat(0xe8dcc8, { kind: 14, glow: 0.05 }), { bottom: true }); kit.letters(o.sale, x, y + 0.4, -Z - 0.5, 0, t, mat(0x7a1c40), { thick: t * 0.17 }); } if (o.low) kit.letters(o.low, X * 0.52, g + 0.35, -Z - 0.9, 0, 0.72, n2, { thick: 0.07 }); });
  b.box(-w * 0.3, H, Z * 0.3, 5, 3, 4.4, wall, {}); b.det(() => { b.box(w * 0.28, H, 0, 3, 1.6, 2.4, Look.metal); b.box(w * 0.16, H, 3, 1.6, 1.2, 1.6, Look.metalDark); });
}

// ------------------------------------------------------------------ the old town
export interface House { col?: number; shutter?: number; h?: number; dome?: boolean; tiles?: boolean; lampOn?: number[]; down?: number; seed: number; stairs?: boolean; balcony?: boolean; /** Stands in a row: nothing on the side walls. */ blind?: boolean }
/** What the owners painted, from house to house: band round the foot and under the roof, and a picture on some side walls. */
const BANDS: Paint[] = ['teal', 'coral', 'navy', 'sun', 'plum', 'leaf', 'sky', 'pink'];
const PICTURES: Art[] = [fish('sky', 'coral', 'sun'), rays('coral', 'cream', 'sun'), boat('sky', 'coral', 'cream'), lemon('teal'), stripes('cream', 'coral', 'sun', 'teal'), fish('sun', 'teal', 'navy'), zigzag('cream', 'teal', 'coral'), lemon('pink', 'leaf'), boat('pink', 'navy', 'sun'), rays('teal', 'cream', 'sun')];
const SHUT = [0x3f7fa8, 0x3f9a86, 0xb8506a, 0x8a6ab0, 0xc07a3c];
/** White house, front along -Z. `down` = how far its foot goes below the frame (for slopes). lampOn = faces with a door and a lamp: 0 front, 1 left (-X), 2 back, 3 right. */
export function house(b: WorldBuilder, w: number, d: number, r: Rng, o: House): void {
  const h = o.h ?? 6.4, X = w / 2, Z = d / 2, m = Sweet.plaster(o.col), sh = mat(o.shutter ?? SHUT[o.seed % SHUT.length], { gloss: 0.15 }), down = o.down ?? 1, foot = rect(-X, -Z, X, Z), nr = Math.round(o.seed / 7), band = PAINT[BANDS[nr % 8]];
  b.extrude(foot, -down, h, m, { top: Sweet.plaster(0x9a93a8), aoBase: 0.45, aoRise: down + 1.6 }); b.solid(0, (h - down) / 2, 0, X, (h + down) / 2, Z, 'wall');
  if (o.tiles) { const q = inset(foot, -0.5), c = inset(foot, Math.min(X, Z) * 0.96); for (let i = 0; i < 4; i++) { const k = (i + 1) % 4; b.quad(V(q[i][0], h, q[i][1]), V(q[k][0], h, q[k][1]), V(c[k][0], h + Math.min(X, Z) * 0.42, c[k][1]), V(c[i][0], h + Math.min(X, Z) * 0.42, c[i][1]), Sweet.terracotta, 0, 0, Math.hypot(q[k][0] - q[i][0], q[k][1] - q[i][1]) / 3, 1.2); } }
  else { const a = inset(foot, -0.12), c = inset(foot, 0.22); b.extrude(a, h, h + 0.7, m, { top: null }); b.extrude([...c].reverse(), h, h + 0.7, m, { top: null }); for (let i = 0; i < 4; i++) { const k = (i + 1) % 4; b.quad(V(a[i][0], h + 0.7, a[i][1]), V(a[k][0], h + 0.7, a[k][1]), V(c[k][0], h + 0.7, c[k][1]), V(c[i][0], h + 0.7, c[i][1]), Sweet.terracotta); } }
  if (o.dome) { const R = Math.min(X, Z) * 0.62, D = mat(0x4a8ab0, { gloss: 0.35 }); b.cyl(0, h, 0, R, 1.4, m, { seg: 12, cap: false }); for (let k = 0; k < 3; k++) { const a0 = (k / 3) * Math.PI / 2, a1 = ((k + 1) / 3) * Math.PI / 2; b.cyl(0, h + 1.4 + R * Math.sin(a0), 0, R * Math.cos(a0), R * (Math.sin(a1) - Math.sin(a0)), D, { seg: 12, r2: Math.max(0.03, R * Math.cos(a1)), cap: false }); } b.beam(0, h + 1.3 + R, 0, 0, h + 2.8 + R, 0, 0.12, Neo.cream); }
  // windows: warm ones with open shutters, dark ones closed
  const faces: [number, number, number][] = [[0, Z, w], [Math.PI / 2, X, d], [Math.PI, Z, w], [-Math.PI / 2, X, d]], lit = new Set(o.lampOn ?? [0]);
  faces.forEach(([a, off, len], fi) => (o.blind && fi % 2) || b.at(0, 0, 0, a, () => {
    const n = Math.max(1, Math.floor((len - 1.6) / 2.7)), z = -off - 0.02, picture = fi % 2 === 1 && !lit.has(fi) && (nr + fi) % 5 < 3; b.wall(len / 2, z, -len / 2, z, -down, 0.95, band, 0, 0.6); b.wall(len / 2, z, -len / 2, z, h - 0.62, h - 0.36, band);
    if (picture) { const pw = Math.min(len - 0.9, 8), ph = Math.min(h - 1.9, 4.6); b.at(0, 1.15, z - 0.02, 0, () => PICTURES[(nr * 3 + fi) % PICTURES.length](new Board(b, pw, ph))); b.lamp({ x: 0, y: 3, z: z - 2.6, color: 0xffc890, intensity: 0.6, radius: 8, halo: 0 }); }
    for (let fl = 0; fl * 3 + 2.6 < h; fl++) for (let i = 0; i < n; i++) {
      const x = ((i + 0.5) / n - 0.5) * (len - 1.2), y = fl * 3 + 1.1; if (fl === 0 && lit.has(fi) && i === (n >> 1)) { door(b, x, z, sh); if (nr % 3 !== 1) awning(b, x, z, band.col); continue; } if (r.chance(0.22)) continue; const on = r.chance(0.3); if (picture) { if (on && r.chance(0.6)) r.pick([0, 1, 2]); continue; } // same dice as with windows, or every house after this one would change
      b.wall(x + 0.95, z - 0.01, x - 0.95, z - 0.01, y - 0.06, y + 1.42, sh); // open shutters: one board behind the glass, seen from far
      b.wall(x + 0.42, z - 0.04, x - 0.42, z - 0.04, y, y + 1.35, on ? mat(0xffbf78, { kind: 7, glow: 0.13 }) : mat(0x1c1a30, { gloss: 0.7 }));
      b.det(() => { if (on && r.chance(0.6)) b.box(x, y - 0.2, z - 0.16, 1.1, 0.26, 0.3, mat(r.pick([0xb84a6a, 0x3f8a52, 0xb87a3c])), { skipBack: true }); });
    }
    if (lit.has(fi)) { const x = Math.min(len / 2 - 0.7, 1.7); b.box(x, 2.75, z - 0.2, 0.24, 0.36, 0.24, Neo.bulb, { bottom: true }); b.lamp({ x, y: 2.9, z: z - 1.1, color: 0xffa95e, intensity: 1.05, radius: 10.5, halo: 1.5 }); }
  }));
  if (o.balcony) { const k = Math.min(4, w * 0.6) / 2; b.box(0, 3.5, -Z - 0.6, k * 2, 0.2, 1.2, m, { bottom: true }); b.det(() => { b.beam(k, 4.6, -Z - 1.14, -k, 4.6, -Z - 1.14, 0.08, sh); for (let i = 0; i <= 5; i++) b.beam(k - (i * k * 2) / 5, 3.7, -Z - 1.14, k - (i * k * 2) / 5, 4.6, -Z - 1.14, 0.06, sh); }); }
  if (o.stairs) { const n = 8, L = Math.min(d - 1, 6.4); for (let i = 0; i < n; i++) b.box(X + 0.7, -down, Z - 0.8 - (i * L) / n, 1.4, down + ((i + 1) * 3) / n, L / n + 0.02, m, { skipBack: i > 0 }); b.solid(X + 0.7, 1.5 - down / 2, Z - 0.8 - L / 2, 0.7, 1.5 + down / 2, L / 2 + 0.3, 'wall'); }
}
/** Four stripes of cloth over a door. */
function awning(b: WorldBuilder, x: number, z: number, c: number): void { for (let i = 0; i < 4; i++) { const l = x + 1.3 - i * 0.65, r = l - 0.65, m = mat(i % 2 ? 0xf0e8dc : c, { kind: 14, gloss: 0.1 }); b.quad(V(l, 2.95, z - 1.25), V(r, 2.95, z - 1.25), V(r, 3.5, z), V(l, 3.5, z), m); b.quad(V(l, 2.68, z - 1.25), V(r, 2.68, z - 1.25), V(r, 2.95, z - 1.25), V(l, 2.95, z - 1.25), m); } }
function door(b: WorldBuilder, x: number, z: number, m: Mat): void { b.wall(x + 0.62, z - 0.02, x - 0.62, z - 0.02, 0, 2.1, m); const n = 5; for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI, c = ((i + 1) / n) * Math.PI; b.quad(V(x, 2.1, z - 0.02), V(x, 2.1, z - 0.02), V(x + Math.cos(c) * 0.62, 2.1 + Math.sin(c) * 0.62, z - 0.02), V(x + Math.cos(a) * 0.62, 2.1 + Math.sin(a) * 0.62, z - 0.02), m); } }

/** Archway across a lane: opening `span` wide, crown at `h`, walls `t` thick (z), `side` metres of wall on both sides. Drive through along Z. */
export function arch(b: WorldBuilder, span: number, h: number, t: number, o: { side?: number; over?: number; m?: Mat; room?: boolean; down?: number; neon?: Hue; /** Painted ring round the opening and band at the foot. */ paint?: Paint } = {}): void {
  const S = span / 2, side = o.side ?? 1.6, over = o.over ?? 1.6, m = o.m ?? Sweet.plaster(), W = S + side, T = h + over, Z = t / 2, spring = h - Math.min(S * 0.75, h - 2.6), n = 10, dn = o.down ?? 1, A: P2[] = Array.from({ length: n + 1 }, (_, i) => { const a = (i / n) * Math.PI; return [Math.cos(a) * S, spring + Math.sin(a) * (h - spring)]; });
  for (const [z, f] of [[-Z, 1], [Z, -1]] as const) { // f = 1: seen from -Z, where +X is on the viewer's left
    const Q = (x0: number, x1: number, a0: number, a1: number, c0: number, c1: number) => { const p = [V(x0 * f, a0, z), V(x1 * f, a1, z), V(x1 * f, c1, z), V(x0 * f, c0, z)]; b.quad(p[0], p[1], p[2], p[3], m, (x0 + W) / m.us, a0 / m.vs, (x1 + W) / m.us, c0 / m.vs, a0 < 1 ? 0.6 : 0.9, 1); };
    Q(W, S, -dn, -dn, T, T); Q(-S, -W, -dn, -dn, T, T); for (let i = 0; i < n; i++) Q(A[i][0], A[i + 1][0], A[i][1], A[i + 1][1], T, T);
  }
  if (o.paint) { const m2 = PAINT[o.paint], O = A.map(([x, y]): P2 => [x * (1 + 0.55 / S), spring + (y - spring) * (1 + 0.55 / (h - spring))]); for (const f of [1, -1]) { const zz = f * (-Z - 0.03); for (let i = 0; i < n; i++) { const p = [V(A[i][0] * f, A[i][1], zz), V(A[i + 1][0] * f, A[i + 1][1], zz), V(O[i + 1][0] * f, O[i + 1][1], zz), V(O[i][0] * f, O[i][1], zz)]; b.quad(p[0], p[1], p[2], p[3], m2, 0, 0, 0.3, 0.1); } for (const s of [-1, 1]) { const a = Math.max(s * S, s * W), c = Math.min(s * S, s * W); f > 0 ? b.wall(a, zz, c, zz, -dn, 1.1, m2) : b.wall(c, zz, a, zz, -dn, 1.1, m2); } } }
  const inner: P2[] = [[S, -dn], ...A, [-S, -dn]]; for (let i = 0; i + 1 < inner.length; i++) { const p = inner[i], q = inner[i + 1]; b.quad(V(p[0], p[1], Z), V(p[0], p[1], -Z), V(q[0], q[1], -Z), V(q[0], q[1], Z), m, 0, 0, t / m.us, 0.4, 0.6, 0.6); }
  for (const s of [-1, 1]) { s > 0 ? b.wall(W, Z, W, -Z, -dn, T, m) : b.wall(-W, -Z, -W, Z, -dn, T, m); b.solid(s * (S + side / 2), (T - dn) / 2, 0, side / 2, (T + dn) / 2, Z, 'wall'); }
  b.quad(V(-W, T, Z), V(W, T, Z), V(W, T, -Z), V(-W, T, -Z), Sweet.terracotta, 0, 0, W / 1.5, t / 3); b.solid(0, (T + h - 0.6) / 2, 0, S, (T - h + 0.6) / 2, Z, 'wall');
  if (o.room) { b.box(0, T, 0, W * 1.5, 3, t * 0.9, m, { top: Sweet.terracotta }); b.det(() => { for (const x of [-S * 0.6, 0, S * 0.6]) for (const s of [-1, 1]) b.wall(x + s * -0.45, s * (t * 0.45 + 0.02), x + s * 0.45, s * (t * 0.45 + 0.02), T + 0.9, T + 2.2, mat(0xffbf78, { kind: 7, glow: 0.12 })); }); }
  if (o.neon) for (const z of [-Z - 0.06, Z + 0.06]) b.tube(A.map(([x, y]) => V(x, y + 0.14, z)), 0.1, Neo[o.neon]);
  b.lamp({ x: 0, y: h - 0.8, z: 0, color: 0xffa95e, intensity: 1.2, radius: 13, halo: 1.4 }); b.box(0, h - 0.75, 0, 0.3, 0.5, 0.3, Neo.bulb, { bottom: true }); b.beam(0, h - 0.3, 0, 0, h, 0, 0.06, Look.metalDark);
}
/** Broad steps going down along +Z, with a smooth collider so that a car can take them. */
export function steps(b: WorldBuilder, w: number, l: number, drop: number, m: Mat = Look.concrete, o: { n?: number; edge?: Mat; surface?: 'concrete' | 'wood' } = {}): void {
  const n = o.n ?? Math.max(3, Math.round(drop / 0.42)), X = w / 2; for (let i = 0; i < n; i++) { const z0 = (i * l) / n, z1 = ((i + 1) * l) / n, y = -(i * drop) / n, y1 = -((i + 1) * drop) / n; b.quad(V(-X, y, z1), V(X, y, z1), V(X, y, z0), V(-X, y, z0), m, 0, z1 / m.vs, w / m.us, z0 / m.vs); b.wall(-X, z1, X, z1, y1, y, o.edge ?? m, 0, 0.55, 0.8); }
  b.hull([V(-X, 0.02, 0), V(X, 0.02, 0), V(-X, -drop + 0.02, l), V(X, -drop + 0.02, l), V(-X, -drop - 1, l), V(X, -drop - 1, l), V(-X, -drop - 1, 0), V(X, -drop - 1, 0)], o.surface ?? 'concrete');
}
/** Ramp body: rises along -Z from 0 to h over l, w wide. Top in `m`, sides in `side`. */
export function wedge(b: WorldBuilder, w: number, l: number, h: number, m: Mat, side: Mat, surface: 'wood' | 'sand' | 'concrete' | 'dirt' = 'wood', o: { back?: number; edge?: Mat } = {}): void {
  const X = w / 2, Z = l / 2, k = o.back ?? 0, p = [V(-X, 0, Z), V(X, 0, Z), V(X, h, -Z), V(-X, h, -Z), V(X, 0, -Z - k), V(-X, 0, -Z - k)];
  b.quad(p[0], p[1], p[2], p[3], m, 0, 0, w / m.us, l / m.vs); b.quad(p[4], p[5], p[3], p[2], side, 0, 0, w / side.us, h / side.vs, 0.5, 1); b.quad(p[1], p[4], p[2], p[2], side, 0, 0, l / side.us, h / side.vs, 0.5, 1); b.quad(p[5], p[0], p[3], p[3], side, 0, 0, l / side.us, h / side.vs, 0.5, 1);
  b.hull([...p, V(-X, -0.6, Z), V(X, -0.6, Z), V(X, -0.6, -Z - k), V(-X, -0.6, -Z - k)], surface);
  const e = o.edge; if (e) for (const s of [-1, 1]) b.beam(s * (X + 0.02), 0.04, Z, s * (X + 0.02), h - 0.04, -Z, 0.1, e);
}
/** Lamp post of the seafront: white, one warm ball. Not breakable, only for places cars cannot reach. */
export function pierLamp(b: WorldBuilder, x: number, y: number, z: number, hue: number = Candy.bulb): void { b.beam(x, y, z, x, y + 4.4, z, 0.14, Sweet.white); b.box(x, y + 4.4, z, 0.5, 0.5, 0.5, Neo.bulb, { bottom: true, bevel: 0.12 }); b.lamp({ x, y: y + 4.5, z, color: hue, intensity: 1.05, radius: 12, halo: 2 }); }
export { Look, Neon, Tube };
