/**
 * CANDY COAST, the houses of the old town: sun-bleached plaster, windows a hand deep in the wall, louvred shutters, balconies with plants,
 * pantiles or a cornice, shops and cafes wherever a wall looks at a street, a lane or the square (candy-shops.ts), and on the walls that look at nothing
 * small windows, creepers, washing, or something somebody painted.
 *
 *   plot(...)        stands a house: collider and the dice of the town, exactly as in v0.1, because everything built later hangs on them
 *   drawPlots(...)   draws them all, once every neighbour is known: a wall against a wall costs nothing, a wall in the open is never blank
 */
import type { V3 } from '../../core/types';
import { Rng } from '../../core/rng';
import { inset, mat, rect, segDist, withMat, type Mat, type P2, type WorldBuilder } from '../builder';
import { layerRect } from '../../render/layers';
import type { LaneGraph } from '../lanes';
import { KERB } from '../roads';
import { Sweet } from './candy-build';
import { awning, frontDoor, PLAIN, reveal, shopFront, SHOP_TOP, Trades, type Trade } from './candy-shops';
import { darken, lighten } from './kit';
import { textW, word } from './glasshouse-shops';
import { Look, Shops } from './looks';
import { BALCONY } from '../propdefs-fronts';
import { Board, boat, fish, leaves, lemon, rays, stripes, type Art } from './murals';
import { townY } from './candy-plan';

export interface House { col?: number; h?: number; dome?: boolean; tiles?: boolean; lampOn?: number[]; /** How far its foot goes below the frame. */ down?: number; seed: number; balcony?: boolean; /** Stands in a row: nothing on the side walls. */ blind?: boolean; /** Always a shop where it looks at a street: 'cafe', 'gelato'... */ trade?: string; /** Built in v0.2, throws no dice of the town. */ quiet?: boolean }
export interface Plot { x: number; y: number; z: number; h: number; w: number; d: number; o: House; top: number }
/** Anything else that stands against a house: archways, the clock tower. */
export interface Block { x: number; z: number; h: number; hx: number; hz: number; top: number }

const V = (x: number, y: number, z: number): V3 => ({ x, y, z }), PI = Math.PI;
/** The four walls: heading, number. 0 = front. */
const FACES = [0, PI / 2, PI, -PI / 2] as const;

/** Stands one house: its collider, and the numbers the old one drew (which of its windows were lit, which had flowers). */
export function plot(b: WorldBuilder, x: number, y: number, z: number, h: number, w: number, d: number, r: Rng, o: House): Plot {
  const top = o.h ?? 6.4, down = o.down ?? 1; b.at(x, y, z, h, () => b.solid(0, (top - down) / 2, 0, w / 2, (top + down) / 2, d / 2, 'wall'));
  if (!o.quiet) [w, d, w, d].forEach((len, fi) => { if (o.blind && fi % 2) return; const n = Math.max(1, Math.floor((len - 1.6) / 2.7)), lit = (o.lampOn ?? [0]).includes(fi); for (let fl = 0; fl * 3 + 2.6 < top; fl++) for (let i = 0; i < n; i++) { if (fl === 0 && lit && i === n >> 1) continue; if (!r.chance(0.22) && r.chance(0.3) && r.chance(0.6)) r.pick([0, 1, 2]); } });
  return { x, y, z, h, w, d, o, top };
}

/** Where a cable can be fixed near (x, z): on the wall of the nearest house within `reach`, under its eaves. */
export function hook(plots: readonly Plot[], x: number, z: number, high: number, reach = 9): V3 | null {
  let best: V3 | null = null, bd = reach; for (const p of plots) { const dx = x - p.x, dz = z - p.z, c = Math.cos(p.h), s = Math.sin(p.h), u = dx * c - dz * s, v = dx * s + dz * c, X = p.w / 2, Z = p.d / 2, a = Math.max(-X, Math.min(X, u)), e = Math.max(-Z, Math.min(Z, v)), d = Math.hypot(u - a, v - e); if (d < 0.01 || d > bd) continue; const U = a + ((u - a) / d) * 0.08, W = e + ((v - e) / d) * 0.08; bd = d; best = V(p.x + U * c + W * s, p.y + Math.min(p.top - 0.55, high), p.z - U * s + W * c); } return best;
}

// ------------------------------------------------------------------ colours
/** Lime wash after thirty summers. Two in five are some white, nobody is loud. */
const WALLS = [0xd8d0c0, 0xccb287, 0xb58667, 0xddd5c6, 0xc9c5b6, 0xd3bf9d, 0xb7bfc0, 0xc79f70, 0xd9d0bf, 0xc49a7c, 0xc8c2a8, 0xd2c8b8] as const;
const SHUTTERS = [0x7d95a3, 0x6d8792, 0x5f7f78, 0x8fa3a8, 0x4f6f80, 0x7a5b44, 0x93a08e, 0x6b4a3c] as const;
const JOINERY = [0xd8d2c4, 0x5b6f78, 0xcfc7b6, 0x4a5a56] as const, CLOTH = [0xe3ddd0, 0x8ea6b2, 0xc98f74, 0xd8c288, 0xa9b89c, 0xb5655a, 0x6f8797] as const;
const DOORS = [0x3f6a78, 0x6a3a30, 0x4a6b58, 0x7d5a3a, 0x2f4d5e, 0x8a7a5c] as const;
const louvre = (c: number): Mat => mat(c, { layer: 18, m: 1, col2: darken(c, 0.1), gloss: 0.16 });
/** Four windows in ten have a warm lamp behind the curtains (the picture alone, lit from inside, kind 0). The others are WINDOWs, where the shader builds a room and lights one in seven. */
const awake = (seed: number, id: number, x: number): boolean => { const v = Math.sin(seed * 12.9898 + id * 78.233 + x * 37.719) * 43758.5453; return v - Math.floor(v) < 0.4; };
/** The colour of a frame also colours the light of its window. */ const warmed = (c: number): number => { const f = (s: number, t: number): number => Math.round(((c >> s) & 255) * 0.6 + t * 0.4) << s; return f(16, 0xd4) | f(8, 0x84) | f(0, 0x3a); };
const glassOf = (frame: number, seed: number, lit: boolean, layer = 9): Mat => (lit ? mat(0xd8d2c6, { layer, m: 1, col2: warmed(frame), glow: 0.62 + 0.3 * ((seed * 0.37) % 1), gloss: 0.12 }) : mat(0xd8d2c6, { layer, m: 1, col2: frame, kind: 9, glow: 0.02, seed, gloss: 0.12 }));
/** A window out of the scanned facades: an ordinary one, and a tall one that opens to the floor. */
const sash = (n: number): readonly number[] => { const c = n & 3, r = (n >> 2) & 3; return [(c + 37 / 256) / 4, 1 - (r + 183 / 256) / 4, (c + 219 / 256) / 4, 1 - (r + 15 / 256) / 4]; };
const TALL = [[82, 272, 594, 784], [16, 338, 528, 850], [82, 272, 594, 784], [16, 338, 528, 850]], french = (n: number): readonly number[] => { const c = n & 3, r = (n >> 2) & 3, u = TALL[r][c]; return [u / 1024, 1 - (r * 256 + 240) / 1024, (u + 158) / 1024, 1 - (r * 256 + 34) / 1024]; };
const at = (l: 'foliage' | 'leafAtlas', n: string): readonly number[] => { const q = layerRect(l, n as never); return [q.u0, q.v0, q.u1, q.v1]; };
const LEAF = mat(0xffffff, { layer: 29, m: 1, kind: 11 }), TWIG = mat(0xffffff, { layer: 39, m: 1, kind: 11 }), IVY = at('foliage', 'ivy'), BLOOM = at('foliage', 'bush'), FERN = at('leafAtlas', 'fern'), FLOWER = at('leafAtlas', 'branch_flower'), AGAVE = at('foliage', 'agave');
const CLAY = mat(0xa0603f, { gloss: 0.04 }), ZINC = mat(0x8d9493, { gloss: 0.4 }), IRON = mat(0x2f3436, { layer: 28, m: 1, kind: 11 }), RAILBAR = mat(0x2f3436, { gloss: 0.4 }), TILE = Sweet.terracotta;
/** Foot and top of the railing in the picture of fences. */ const RAIL = [0.001953, 0.123047] as const;

// ------------------------------------------------------------------ small things on walls (z = 0 is the plaster, the street is towards -Z)
/** A creeper: leaf cards that start narrow at the foot and spread. bloom = pink bracts on top. */
export function creeper(b: WorldBuilder, x: number, foot: number, top: number, w: number, r: Rng, bloom: boolean): void {
  b.until(120, () => { const n = Math.max(2, Math.round((top - foot) / 1.15)); for (let i = 0; i < n; i++) { const t = i / Math.max(1, n - 1), y = foot + (top - foot - 0.9) * t, W = w * (0.45 + 0.65 * t), k = W > 2.2 ? 2 : 1; for (let j = 0; j < k; j++) { const s = 1.35 + r.next() * 0.4, u = x + (j - (k - 1) / 2) * W * 0.46 + (r.next() - 0.5) * 0.4, z = -0.05 - 0.03 * ((i * 2 + j) % 4), m = r.next() > 0.5, c = IVY; b.sign(u + s * 0.62, z, u - s * 0.62, z - 0.06, y - 0.15, y + s, LEAF, m ? c : [c[2], c[1], c[0], c[3]]); } }
    if (bloom) for (let i = 0; i < 3; i++) { const s = 1.1 + r.next() * 0.5, u = x + (i - 1) * w * 0.36, y = top - 0.9 - r.next() * 0.7; b.sign(u + s * 0.9, -0.22, u - s * 0.9, -0.16, y, y + s, LEAF, BLOOM); } });
}
/** Washing on a line from a to c: nobody's size, everybody's sheets. Both sides are drawn. */
export function washing(b: WorldBuilder, a: V3, c: V3, r: Rng, sag = 0.35): void {
  const L = Math.hypot(c.x - a.x, c.z - a.z), P = (t: number): V3 => V(a.x + (c.x - a.x) * t, a.y + (c.y - a.y) * t - sag * 4 * t * (1 - t), a.z + (c.z - a.z) * t);
  const d = V((c.x - a.x) / L, 0, (c.z - a.z) / L), both = (t: number, w0: number, w1: number, o0: number, o1: number, y0: number, y1: number, m: Mat): void => { const p = P(t), q = (o: number, y: number): V3 => V(p.x + d.x * o, p.y - y, p.z + d.z * o), A = q(o1 - w1 / 2, y1), B = q(o1 + w1 / 2, y1), C = q(o0 + w0 / 2, y0), D = q(o0 - w0 / 2, y0); b.quad(A, B, C, D, m, 0, 0, w0, 0.4, 0.8, 1); b.quad(B, A, D, C, m, 0, 0, w0, 0.4, 0.8, 1); };
  b.det(() => { b.tube([a, P(0.5), c], 0.022, Look.black); for (let q = 0.7; q < L - 0.8; ) {
    const k = r.next(), m = mat(CLOTH[r.int(0, 6)], { kind: 14, gloss: 0.3, layer: 32, m: 2 }), t = q / L; let w = 0.5;
    if (k < 0.42) { both(t, 0.5, 0.46, 0, 0.01, 0, 0.66, m); both(t, 0.2, 0.17, -0.3, -0.38, 0.01, 0.26, m); both(t, 0.2, 0.17, 0.3, 0.38, 0.01, 0.26, m); w = 0.86; } // a shirt
    else if (k < 0.6) { both(t, 0.46, 0.24, 0, -0.14, 0, 0.8, m); both(t, 0.3, 0.2, 0.08, 0.16, 0.02, 0.78, m); w = 0.5; } // trousers
    else if (k < 0.86) { w = 0.45 + r.next() * 0.25; both(t, w, w * 0.96, 0, 0.02, 0, 0.55 + r.next() * 0.3, m); } // a towel
    else { w = 1.25; both(t, w, w * 0.97, 0, 0.03, 0, 1.0, mat(0xe3ddd0, { kind: 14, gloss: 0.3, layer: 32, m: 2 })); } // a sheet
    q += w / 2 + 0.5 + r.next() * 0.5; } });
}

interface Hole { l: number; q: number; y0: number; y1: number }
/** Everything one wall needs to know. l, q = its ends (viewer's left = +X), free = the stretches nobody stands in front of. */
interface Side { P: Plot; fi: number; H: number; len: number; free: [number, number][]; role: 'street' | 'lane' | 'square' | 'yard' | 'gap'; hidden: boolean }
interface Style { r: Rng; col: number; wall: Mat; pale: Mat; base: Mat; shut: number; frame: number; floors: number; k: number }

// ------------------------------------------------------------------ all of them
export function drawPlots(b: WorldBuilder, g: LaneGraph, plots: Plot[], others: Block[], ways: readonly (readonly P2[])[], square: { x0: number; x1: number; z0: number; z1: number }): void {
  painted = signs = 0; const trades = new Trades(), solid: Block[] = [...plots.map((p) => ({ x: p.x, z: p.z, h: p.h, hx: p.w / 2, hz: p.d / 2, top: p.y + p.top })), ...others];
  const near = plots.map((p) => solid.filter((q, i) => plots[i] !== p && Math.hypot(q.x - p.x, q.z - p.z) < 22)), inside = (l: Block[], x: number, z: number): Block | null => { for (const q of l) { const dx = x - q.x, dz = z - q.z, c = Math.cos(q.h), s = Math.sin(q.h); if (Math.abs(dx * c - dz * s) < q.hx && Math.abs(dx * s + dz * c) < q.hz) return q; } return null; };
  plots.forEach((P, i) => {
    const N = near[i], houses = N.filter((q) => !others.includes(q)), sides = FACES.map((a, fi): Side => {
      const H = P.h + a, len = fi % 2 ? P.d : P.w, off = (fi % 2 ? P.w : P.d) / 2, at = (u: number, out: number): P2 => [P.x + u * Math.cos(H) - (off + out) * Math.sin(H), P.z - u * Math.sin(H) - (off + out) * Math.cos(H)], T = P.y + P.top;
      const free: [number, number][] = []; let start: number | null = null, lowest = 1e9; const n = Math.max(6, Math.round(len / 0.4)); for (let k = 0; k <= n; k++) { const u = len / 2 - 0.05 - ((len - 0.1) * k) / n, q = inside(N, ...at(u, 0.4)) ?? inside(N, ...at(u, 1.1)); if (q) { lowest = Math.min(lowest, q.top); if (start !== null) { if (start - u > 1.2) free.push([start, u + 0.1]); start = null; } } else { lowest = Math.min(lowest, -9); start ??= u + (k ? -0.1 : 0.05); } } if (start !== null && start + len / 2 > 1.2) free.push([start, -len / 2]);
      let role: Side['role'] = 'yard'; const m = free.length ? (free[0][0] + free[free.length - 1][1]) / 2 : 0, p1 = at(m, 1), p2 = at(m, 3.4), shut = inside(houses, ...at(m, 2.6)) || inside(houses, ...at(m, 4));
      if (!shut) { const d1 = g.nearestLane(V(p1[0], P.y, p1[1]), 15, undefined, true)?.dist ?? 99, d2 = g.nearestLane(V(p2[0], P.y, p2[1]), 15, undefined, true)?.dist ?? 99; if (d2 < 11 && d2 < d1 - 1.4) role = 'street'; else if (p2[0] > square.x0 && p2[0] < square.x1 && p2[1] > square.z0 - 6 && p2[1] < square.z1) role = 'square'; else for (const w of ways) for (let k = 0; k + 1 < w.length; k++) { const e1 = segDist(w[k], w[k + 1], p1[0], p1[1]), e2 = segDist(w[k], w[k + 1], p2[0], p2[1]); if (e2 < 7.5 && e2 < e1 - 1) role = 'lane'; } }
      if (role === 'yard' && [3, 5, 7, 9].some((o) => inside(N, ...at(m, o)))) role = 'gap'; // looks at the back of the next house
      return { P, fi, H, len, free, role, hidden: !free.length && lowest > T - 0.3 };
    });
    house(b, P, sides, trades);
  });
}

const STREET_SHOPS: Record<Side['role'], number> = { street: 0.5, lane: 0.3, square: 0.8, yard: 0, gap: 0 };
function house(b: WorldBuilder, P: Plot, sides: Side[], trades: Trades): void {
  const r = new Rng(Math.round(P.x * 31) * 7919 + Math.round(P.z * 37) * 104729 + 5); r.next(); const n = Math.round(P.o.seed / 7), col = P.o.col ?? WALLS[(n * 5 + (n >> 2)) % WALLS.length], floors = P.top > 7.6 ? 3 : 2;
  const wall = mat(col, { layer: 32, m: 3, col2: darken(col, 0.3), gloss: 0.04 }), S: Style = { r, col, wall, pale: mat(lighten(col, 0.42), { layer: 32, m: 3, col2: darken(col, 0.05), gloss: 0.06 }), base: r.chance(0.45) ? mat(0xa89d8a, { layer: 34, m: 3, col2: 0x6f6556, gloss: 0.12 }) : mat(darken(col, 0.24), { layer: 32, m: 3, col2: darken(col, 0.5), gloss: 0.05 }), shut: SHUTTERS[r.int(0, SHUTTERS.length - 1)], frame: JOINERY[r.int(0, 3)], floors, k: n };
  b.at(P.x, P.y, P.z, P.h, () => {
    roof(b, P, sides, S); let shops = 0;
    for (const s of sides) if (!s.hidden) b.at(0, 0, 0, FACES[s.fi], () => b.at(0, 0, -(s.fi % 2 ? P.w : P.d) / 2, 0, () => { b.facing(0, 0, 0, s.len * 3, S.wall); shops += face(b, s, S, trades, shops) ? 1 : 0; }));
  });
}

// ------------------------------------------------------------------ one wall
function face(b: WorldBuilder, s: Side, S: Style, trades: Trades, before: number): boolean {
  const { P, len } = s, { r } = S, X = len / 2, down = P.o.down ?? 1, top = P.top, gap = s.role === 'gap', main = !gap && s.role !== 'yard', off = (s.fi % 2 ? P.w : P.d) / 2;
  /** Street level at u, against the frame of the house. */
  const G = (u: number): number => townY(P.z - u * Math.sin(s.H) - (off + 0.4) * Math.cos(s.H)) + KERB - P.y;
  const holes: Hole[] = [], later: (() => void)[] = [], panes: (() => void)[] = []; let shop = false;
  const wide = [...s.free].sort((a, c) => c[0] - c[1] - a[0] + a[1])[0], L = wide ? wide[0] - wide[1] : 0;

  // ground floor: a shop or a cafe, the door of the house, windows
  const taken: [number, number][] = []; let t: Trade | null = null;
  const want = s.fi === 0 ? P.o.trade : undefined, w0 = b.world(wide ? (wide[0] + wide[1]) / 2 : 0, 0, 0); if (main && L > 4.6 && (want || r.next() < STREET_SHOPS[s.role] / (1 + before * 2))) t = trades.deal(w0.x, w0.z, r, want ? (q) => q.look === want : s.role === 'square' ? (q) => q.look !== 'shut' && q.look !== 'garage' : undefined);
  if (t) {
    shop = true; const room = L - 0.9, both = room > 6.9, W = Math.min(both ? room - 1.9 : room, t.look === 'arcade' || t.look === 'cafe' ? 6.6 : 5.8), left = r.chance(0.5), l = both ? (left ? wide[0] - 0.5 : wide[1] + 0.5 + W) : (wide[0] + wide[1] + W) / 2, q = l - W, gl = G(l), gq = G(q), y = Math.max(gl, gq) + 0.05, T = t;
    holes.push({ l, q, y0: y, y1: y + SHOP_TOP }); taken.push([l + 0.3, q - 0.3]); later.push(() => b.at(0, y, 0, 0, () => shopFront(b, T, r, { l, q, top: 3.5 - y, foot: [y - gl, y - gq], stone: S.pale, wall: S.col, seed: S.k, terrace: s.role === 'square' || T.look === 'cafe' })));
    if (both) doorAt(left ? wide[1] + 0.5 + 0.62 : wide[0] - 0.5 - 0.62);
  } else if (L > 2.6 && !gap && (main || r.chance(0.25))) { const n = Math.max(1, Math.round((L - 0.4) / 2.5)), i = main ? n >> 1 : r.int(0, n - 1); doorAt(wide[0] - (L * (i + 0.5)) / n); }
  function doorAt(x: number): void { const y = Math.max(G(x + 0.6), G(x - 0.6)) + 0.1, c = DOORS[(S.k + s.fi) % DOORS.length]; holes.push({ l: x + 0.52, q: x - 0.52, y0: y, y1: y + 2.5 }); taken.push([x + 1.05, x - 1.05]); later.push(() => b.at(0, y, 0, 0, () => { frontDoor(b, x, c, S.pale, y - Math.min(G(x + 0.6), G(x - 0.6)), r, r.chance(main ? 0.7 : 0.3)); if (main && !t && r.chance(0.45)) b.until(120, () => awning(b, x + 1.0, x - 1.0, 3.08, 1.0, [0x7f98a3, 0xb5654a, 0xcdbf9f, 0x5f7d6c][S.k % 4], r.chance(0.5) ? 0.4 : 0)); })); }
  const clear = (x: number, w: number): boolean => taken.every(([l, q]) => x - w > l || x + w < q);

  // a wall that looks at nothing: sometimes it is a picture
  const art = s.role === 'yard' && !shop && L > 5.2 && top > 6 && r.next() < 0.3 ? wide : null;
  // windows, floor by floor
  for (let fl = 0; fl < S.floors; fl++) for (const [a, c] of s.free) {
    const w = a - c, n = Math.floor((w + 0.5) / (main ? 2.62 : 3.3)), y = fl * 3 + 0.98; if (n < 1 || (art && fl < 2)) continue; const bal = fl > 0 && main && w > 4 && top > 6 && r.chance(P.o.balcony ? 0.75 : 0.4), long = bal && n > 2 && r.chance(0.35), first = bal ? (long ? 0 : r.int(0, n - 1)) : -1, last = long ? n - 1 : first;
    for (let i = 0; i < n; i++) {
      const x = a - (w * (i + 0.5)) / n, id = (S.k * 5 + s.fi * 3 + fl * 7 + i * 2) & 15, seed = (S.k * 3 + i + fl * 5) % 40, dice = r.next();
      if (i >= first && i <= last) { tall(x, fl * 3 + 0.62, id, seed, i === first, (long ? w - 0.7 : 2.05) / 2, long ? (a + c) / 2 : x); continue; }
      if (fl === 0 && !clear(x, 0.75)) continue; const small = !main && dice < 0.3, hw = small ? 0.36 : 0.55, hh = small ? 0.85 : 1.42, y0 = small ? y + 0.5 : y; if (y0 + hh > top - 0.3) continue; window_(x, y0, hw, hh, id, seed, !main && !small && dice > 0.66, small);
    }
  }
  function window_(x: number, y0: number, hw: number, hh: number, id: number, seed: number, closed: boolean, small: boolean): void {
    const l = x + hw, q = x - hw, y1 = y0 + hh, D = 0.17, up = y0 > 2.4; // seen from below: no need to draw the sill of the reveal, but the underside of what stands out
    if (closed) { later.push(() => { const m = louvre(darken(S.shut, 0.12)), e = Look.metalDark; b.until(120, () => { if (!gap) b.wall(l + 0.1, -0.02, q - 0.1, -0.02, y0 - 0.08, y1 + 0.1, S.pale); b.wall(x + 0.012, -0.03, x - 0.012, -0.03, y0, y1, e); for (const s of [1, -1]) b.sign(s > 0 ? l : x - 0.012, -0.05, s > 0 ? x + 0.012 : q, -0.05, y0, y1, m, [0.1, 0.1, 0.36, 0.1 + hh * 0.5]); }); if (!gap) sill(x, y0, hw + 0.12, up); }); return; }
    if (gap) { later.push(() => b.until(120, () => b.sign(l, -0.01, q, -0.01, y0, y1, glassOf(S.frame, seed, !closed && awake(seed, id, x)), sash(id)))); return; }
    holes.push({ l, q, y0, y1 }); panes.push(() => b.sign(l + 0.02, D, q - 0.02, D, y0, y1, glassOf(S.frame, seed, !closed && awake(seed, id, x)), sash(id)));
    later.push(() => {
      b.until(60, () => reveal(b, l, q, y0, y1, D, S.pale, !up, up)); if (!small && (S.k + id) % 5 < 3) shutters(l, q, y0, y1); if (main || fl0(y0)) sill(x, y0, hw + 0.12, up);
      if (S.k % 3 === 0 && main) b.det(() => { b.wall(l + 0.12, -0.035, q - 0.12, -0.035, y1, y1 + 0.2, S.pale); b.quad(V(q - 0.12, y1, -0.035), V(l + 0.12, y1, -0.035), V(l + 0.12, y1, 0), V(q - 0.12, y1, 0), S.pale, 0, 0, 0.4, 0.02, 0.5, 0.4); });
      if (main && !small && r.chance(0.36)) box(x, y0 - 0.02, 0.5, r.chance(0.6));
    });
  }
  function fl0(y: number): boolean { return y < 2.4; }
  function shutters(l: number, q: number, y0: number, y1: number): void {
    const w = Math.min(0.56, (l - q) / 2 + 0.02), m = louvre(S.shut), v: readonly number[] = [0.1, 0.1, 0.36, 0.1 + (y1 - y0) * 0.5];
    b.until(120, () => { b.sign(l + w, -0.1, l + 0.01, -0.045, y0 - 0.02, y1 + 0.02, m, v); b.sign(q - 0.01, -0.045, q - w, -0.1, y0 - 0.02, y1 + 0.02, m, v); }); b.det(() => { const e = withMat(m, { layer: 0, col: darken(S.shut, 0.2) }); b.wall(l + w, 0, l + w, -0.1, y0 - 0.02, y1 + 0.02, e, 0, 0.8); b.wall(q - w, -0.1, q - w, 0, y0 - 0.02, y1 + 0.02, e, 0, 0.8); });
  }
  function sill(x: number, y: number, h: number, up: boolean): void { b.det(() => { b.wall(x + h, -0.1, x - h, -0.1, y - 0.09, y, S.pale); up ? b.quad(V(x - h, y - 0.09, -0.1), V(x + h, y - 0.09, -0.1), V(x + h, y - 0.09, 0), V(x - h, y - 0.09, 0), S.pale, 0, 0, 0.3, 0.05, 0.5, 0.4) : b.quad(V(x - h, y, 0.02), V(x + h, y, 0.02), V(x + h, y, -0.1), V(x - h, y, -0.1), S.pale, 0, 0, 0.3, 0.05); }); }
  /** Clay trough with something green, or something in flower, hanging over it. */
  function box(x: number, y: number, h: number, bloom: boolean): void { b.det(() => { b.wall(x + h, -0.3, x - h, -0.3, y, y + 0.17, CLAY); b.wall(x + h, 0, x + h, -0.3, y, y + 0.17, CLAY, 0, 0.8); b.wall(x - h, -0.3, x - h, 0, y, y + 0.17, CLAY, 0, 0.8); b.sign(x + h * 1.2, -0.33, x - h * 1.2, -0.31, y - 0.14, y + 0.52, bloom ? LEAF : TWIG, bloom ? BLOOM : FERN); }); }
  /** Glass door to a balcony; the first one of a row brings slab, iron rail and plants. */
  function tall(x: number, y0: number, id: number, seed: number, first: boolean, hb: number, xb: number): void {
    const hw = 0.62, hh = Math.min(2.02, top - y0 - 0.25), l = x + hw, q = x - hw, y1 = y0 + hh; holes.push({ l, q, y0, y1 }); panes.push(() => b.sign(l + 0.02, 0.17, q - 0.02, 0.17, y0, y1, glassOf(0x5d6462, seed, awake(seed, id, x + 3), 8), french(id)));
    later.push(() => {
      b.until(60, () => reveal(b, l, q, y0, y1, 0.17, S.pale, false)); if (S.k % 2) shutters(l, q, y0, y1); if (!first) return; const d = 0.92, z = -d, y = y0 - 0.02, a = xb + hb, c = xb - hb, m = Math.max(1, Math.round(hb / 0.8));
      // along the streets the ones on the first floor are props that come off (propdefs-fronts.ts), as downtown: a wide one is two or three side by side, and only every third of those, so that it stays at some 100 pieces. No plants on those, they would stay in the air
      if (s.role === 'street' && y0 < 4 && (hb < 1.1 || S.k % 3 === 0)) { const n = Math.max(1, Math.round((hb * 2) / 2.5)), k = n > 1 ? (hb * 2) / n / (BALCONY.e * 2) : 0.9; for (let i = 0; i < n; i++) b.hang('balcony', a - (hb * 2 * (i + 0.5)) / n, y - BALCONY.slab * k, (-BALCONY.d * k) / 2, { scale: k }); for (let i = 0; i < m; i++) if (r.next() < 0.8) { r.next(); r.next(); } return; } /* the dice of the house go on as before */
      b.until(60, () => { b.wall(a, z, c, z, y - 0.15, y, S.pale); b.quad(V(c, y - 0.15, z), V(a, y - 0.15, z), V(a, y - 0.15, 0), V(c, y - 0.15, 0), S.pale, 0, 0, hb, 0.3, 0.45, 0.35); b.wall(a, 0, a, z, y - 0.15, y, S.pale, 0, 0.8); b.wall(c, z, c, 0, y - 0.15, y, S.pale, 0, 0.8); b.quad(V(c, y, 0), V(a, y, 0), V(a, y, z), V(c, y, z), S.base, 0, 0, hb, 0.4);
        b.sign(a, z + 0.03, c, z + 0.03, y + 0.02, y + 0.98, IRON, [0, RAIL[0], hb / 4, RAIL[1]]); for (const [u, m, e] of [[a, 0, z], [c, z, 0]] as const) { b.sign(u, m, u, e, y + 0.02, y + 0.98, IRON, [0, RAIL[0], 0.12, RAIL[1]]); b.sign(u, e, u, m, y + 0.02, y + 0.98, IRON, [0, RAIL[0], 0.12, RAIL[1]]); } });
      b.det(() => { b.beam(a, y + 1, z, c, y + 1, z, 0.05, RAILBAR); for (const u of [a - 0.18, c + 0.18]) { b.quad(V(u + 0.07, y - 0.5, -0.02), V(u - 0.07, y - 0.5, -0.02), V(u - 0.07, y - 0.15, z * 0.7), V(u + 0.07, y - 0.15, z * 0.7), S.pale, 0, 0, 0.1, 0.2, 0.6, 0.8); } });
      for (let i = 0; i < m; i++) if (r.next() < 0.8) { const u = a - ((a - c) * (i + 0.5)) / m, bl = r.next() < 0.6, s = 0.42 + r.next() * 0.16; b.det(() => { b.wall(u + 0.34, z - 0.06, u - 0.34, z - 0.06, y + 0.66, y + 0.86, CLAY); b.sign(u + s, z - 0.09, u - s, z - 0.07, y + 0.4, y + 1.24, bl ? LEAF : TWIG, bl ? BLOOM : FERN); }); }
    });
  }

  // the wall itself, in one piece with its glass, so that neither is ever there without the other
  const bands: [number, number, Mat][] = gap ? [[-down, top, S.wall]] : [[-down, 0.6, S.base], [0.6, 3.32, S.wall]]; for (let fl = 1; !gap && fl < S.floors; fl++) bands.push([fl * 3 + 0.32, fl === S.floors - 1 ? top : fl * 3 + 3.32, S.wall]);
  const foot = Math.min(G(X), G(-X)), ao = (y: number): number => (y <= foot + 0.02 ? 0.42 : y < foot + 1.6 ? 0.42 + (0.58 * (y - foot)) / 1.6 : y > top - 0.05 ? 0.86 : 1);
  b.whole(() => {
    for (const [y0, y1, m] of bands) {
      const piece = (l: number, q: number, a: number, c: number): void => { if (l - q < 0.01 || c - a < 0.01) return; b.quad(V(l, a, 0), V(q, a, 0), V(q, c, 0), V(l, c, 0), m, (X - l) / m.us, a / m.vs, (X - q) / m.us, c / m.vs, ao(a), ao(c)); };
      const H = holes.filter((h) => h.y1 > y0 && h.y0 < y1).sort((p, q) => q.l - p.l); let u = X; const lo = Math.max(y0, H[0]?.y0 ?? 0), hi = Math.min(y1, H[0]?.y1 ?? 0); if (H.length > 1 && H.every((h) => Math.max(y0, h.y0) === lo && Math.min(y1, h.y1) === hi)) { piece(X, -X, y0, lo); piece(X, -X, hi, y1); for (const h of H) { piece(u, h.l, lo - 0.004, hi + 0.004); u = h.q; } piece(u, -X, lo - 0.004, hi + 0.004); continue; }
      for (const h of H) { piece(u, h.l, y0, y1); piece(h.l, h.q, y0, Math.max(y0, Math.min(y1, h.y0))); piece(h.l, h.q, Math.min(y1, h.y1), y1); u = h.q; } piece(u, -X, y0, y1);
    }
    for (const p of panes) p();
  });
  for (const f of later) f();

  // bands of plaster between the floors, dressed corners, pipes
  const free = s.free.length === 1 && L > len - 0.4;
  if (main || free) b.until(60, () => { for (const [a, c] of s.free) { const y = 3.42; if (shop) continue; b.wall(a, -0.07, c, -0.07, y, y + 0.14, S.pale); b.quad(V(c, y, -0.07), V(a, y, -0.07), V(a, y, 0), V(c, y, 0), S.pale, 0, 0, (a - c) / 3, 0.03, 0.5, 0.4); } });
  if (S.k % 3 !== 1 && free) b.until(60, () => { for (const e of [1, -1]) { const l = e > 0 ? X + 0.02 : -X + 0.4, q = e > 0 ? X - 0.4 : -X - 0.02, m = S.k % 3 ? QUOIN : S.pale; b.wall(l, -0.03, q, -0.03, 0.6, top - 0.3, m, 0, 0.75); } });
  if (s.fi % 2 === 0 && s.free.length && !gap) b.det(() => b.cyl(wide[1] + 0.16, -down, -0.07, 0.045, top + down - 0.1, ZINC, { seg: 4, cap: false }));
  // what grows, hangs, or was painted here
  if (art) mural(b, art[0], art[1], S, s.fi, Math.max(G(art[0]), G(art[1])) + 0.75, Math.min(top - 0.6, 6.2));
  else if (s.free.length && r.next() < (main ? 0.3 : gap ? 0.2 : 0.55)) { const e = r.chance(0.5), u = e ? wide[0] - 0.75 : wide[1] + 0.75; if (clear(u, 0.5)) creeper(b, u, G(u) - 0.1, top - r.next() * 1.4, L > 5 ? 2 + r.next() * 1.4 : 1.4, r, r.chance(0.55)); }
  if (!main && !art && L > 4 && S.floors > 1 && !gap && r.next() < 0.45) { const y = 3.55 + (S.floors > 2 && r.chance(0.5) ? 3 : 0); for (const u of [wide[0] - 0.7, wide[1] + 0.7]) b.det(() => b.beam(u, y, 0, u, y, -0.62, 0.035, RAILBAR)); washing(b, V(wide[0] - 0.7, y, -0.55), V(wide[1] + 0.7, y, -0.55), r, 0.05); }
  if (s.role === 'yard' && r.next() < 0.3 && s.free.length) b.det(() => { const u = (wide[0] + wide[1]) / 2 + 1.25; b.box(u, 2.86, -0.22, 0.82, 0.56, 0.32, mat(0xc9c8c0, { gloss: 0.3 }), { bottom: true, skipBack: true }); b.quad(V(u + 0.26, 2.92, -0.385), V(u - 0.26, 2.92, -0.385), V(u - 0.26, 3.36, -0.385), V(u + 0.26, 3.36, -0.385), Look.metalDark); });
  if (!main && L > 3) b.lamp({ x: (wide[0] + wide[1]) / 2, y: 3, z: -2.6, color: 0xffc890, intensity: 0.45, radius: 8, halo: 0 });
  return shop;
}
const QUOIN = mat(0xbdb19c, { layer: 34, us: 1.33, vs: 1.33, col2: 0x7a705f, gloss: 0.12 });

/** What somebody painted on a wall long ago, for a shop that closed long ago; or what the council paid for last year. */
const GHOSTS: [number, string, string][] = [[0x3a5560, 'FISH', 'FRESH SINCE FRIDAY'], [0x8a4234, 'ICE CREAM', 'EVEN IN WINTER'], [0x3d5a73, 'BOAT HIRE', 'MOST COME BACK'], [0x9a6a3c, 'POSTCARDS', 'WISH YOU WERE PAYING'], [0x7c3a2c, 'ROOMS', 'SOME WITH WINDOWS'], [0x4f6a5e, 'BUCKETS', 'SPADES SOLD SEPARATELY']];
const ART: Art[] = [fish('sky', 'coral', 'sun'), lemon('teal'), boat('cream', 'coral', 'sky'), rays('sky', 'cream', 'sun'), stripes('cream', 'sky', 'teal', 'coral'), leaves('cream', 'leaf', 'teal'), fish('cream', 'teal', 'coral'), boat('sky', 'navy', 'cream')];
let painted = 0, signs = 0;
function mural(b: WorldBuilder, l: number, q: number, S: Style, fi: number, y0: number, y1: number): void {
  const w = l - q - 0.7, h = y1 - y0, m = (l + q) / 2, k = S.k * 3 + fi; if (h < 2) return;
  if (k % 5 < 2) { const [bg, t, u] = GHOSTS[signs++ % GHOSTS.length], W = Math.min(w, 8.4), H = Math.min(h, 3.6), h1 = Math.min(H * 0.42, (W * 0.84) / textW(t)), h2 = Math.min(H * 0.17, (W * 0.84) / textW(u)); b.sign(m + W / 2, -0.014, m - W / 2, -0.014, y0, y0 + H, Shops.mat(0, 0x8a8a88, bg), PLAIN); b.until(60, () => word(b, t, m, y0 + H * 0.42, -0.03, h1, bg)); b.det(() => word(b, u, m, y0 + H * 0.16, -0.03, h2, bg)); return; }
  const a = ART[painted++ % ART.length]; b.at(m, y0, -0.004, 0, () => a(new Board(b, w, h)));
}

// ------------------------------------------------------------------ roofs
function roof(b: WorldBuilder, P: Plot, sides: Side[], S: Style): void {
  const { r } = S, X = P.w / 2, Z = P.d / 2, h = P.top, foot = rect(-X, -Z, X, Z), joined = [1, 3].filter((i) => sides[i].hidden || sides[i].free.length === 0).length, tiled = !P.o.dome && r.next() < 0.66;
  const gutter = (l: number, q: number, z: number, f: number, y: number): void => b.det(() => { b.quad(V(l * f, y - 0.14, z), V(q * f, y - 0.14, z), V(q * f, y - 0.02, z - 0.12 * f), V(l * f, y - 0.02, z - 0.12 * f), ZINC, 0, 0, 1, 1, 0.6, 0.8); b.quad(V(l * f, y - 0.02, z - 0.12 * f), V(q * f, y - 0.02, z - 0.12 * f), V(q * f, y + 0.04, z - 0.12 * f), V(l * f, y + 0.04, z - 0.12 * f), ZINC); });
  let ridge = h;
  if (tiled && (joined || r.chance(0.35))) { // ridge along the street
    const o = 0.42, t = 0.44 + r.next() * 0.1, e = h - 0.02, up = e + (Z + o) * t, s = Math.hypot(Z + o, up - e) / 4; ridge = up; const U = X + 0.15, w = (U * 2) / 4;
    for (const f of [1, -1]) { const z = -(Z + o) * f; b.quad(V(U * f, e, z), V(-U * f, e, z), V(-U * f, up, 0), V(U * f, up, 0), TILE, 0, 0, w, s); b.until(120, () => { b.quad(V(U * f, e - 0.14, z), V(-U * f, e - 0.14, z), V(-U * f, e, z), V(U * f, e, z), TILE, 0, 0, w, 0.03, 0.7, 0.9); b.quad(V(-U * f, e - 0.14, z), V(U * f, e - 0.14, z), V(U * f, e - 0.14, -Z * f), V(-U * f, e - 0.14, -Z * f), Sweet.timber, 0, 0, w, 0.1, 0.42, 0.3); }); gutter(U, -U, z, f, e - 0.02); }
    for (const i of [1, 3]) if (!sides[i].hidden) b.at(0, 0, 0, FACES[i], () => { const q = -X; b.quad(V(Z, h, q), V(-Z, h, q), V(0, up - 0.03, q), V(0, up - 0.03, q), S.wall, 0, 0, (Z * 2) / 3, (up - h) / 3); b.det(() => { for (const f of [1, -1]) { const a = V((Z + o) * f, e - 0.1, q - 0.14), c = V(0, up - 0.1, q - 0.14); f > 0 ? b.quad(a, c, V(0, up + 0.02, q - 0.14), V((Z + o) * f, e + 0.02, q - 0.14), TILE, 0, 0, s, 0.05) : b.quad(c, a, V((Z + o) * f, e + 0.02, q - 0.14), V(0, up + 0.02, q - 0.14), TILE, 0, 0, s, 0.05); } }); });
  } else if (tiled) { // hipped, eaves all round
    const q = inset(foot, -0.5), k0 = Math.min(X, Z), hip = k0 * 0.96, c = inset(foot, hip), up = k0 * 0.5, e = h + 0.12; ridge = h + up; for (let i = 0; i < 4; i++) { const k = (i + 1) % 4, l = Math.hypot(q[k][0] - q[i][0], q[k][1] - q[i][1]), sl = Math.hypot(hip + 0.5, up), cl = Math.hypot(c[k][0] - c[i][0], c[k][1] - c[i][1]);
      slope(b, [V(q[i][0], e, q[i][1]), V(q[k][0], e, q[k][1]), V(c[k][0], h + up, c[k][1]), V(c[i][0], h + up, c[i][1])], TILE, [[0, 0], [l / 4, 0], [(l + cl) / 8, sl / 4], [(l - cl) / 8, sl / 4]]);
      b.until(120, () => { b.quad(V(q[i][0], h - 0.03, q[i][1]), V(q[k][0], h - 0.03, q[k][1]), V(q[k][0], e, q[k][1]), V(q[i][0], e, q[i][1]), TILE, 0, 0, l / 4, 0.03, 0.7, 0.9); b.quad(V(foot[i][0], h - 0.03, foot[i][1]), V(foot[k][0], h - 0.03, foot[k][1]), V(q[k][0], h - 0.03, q[k][1]), V(q[i][0], h - 0.03, q[i][1]), Sweet.timber, 0, 0, l / 3, 0.2, 0.4, 0.3); }); }
    for (const [f, z] of [[1, -Z - 0.5], [-1, Z + 0.5]]) gutter(X + 0.5, -X - 0.5, z, f, h + 0.06);
  } else { // a moulded cornice, a parapet with tiles on it, and a terrace
    const p1 = inset(foot, -0.26), pa = inset(foot, 0.04), pi = inset(foot, 0.24), hp = h + 0.72; ridge = hp;
    b.flat(foot, h, mat(0xa58f7c, { layer: 2, m: 3, col2: 0x7a6b5c, gloss: 0.1 }));
    for (let i = 0; i < 4; i++) { const k = (i + 1) % 4, fi = [2, 3, 0, 1][i], l = Math.hypot(foot[k][0] - foot[i][0], foot[k][1] - foot[i][1]) / 3, seen = !sides[fi].hidden, Q = (a: readonly P2[], ya: number, c: readonly P2[], yc: number, m: Mat, lo = 1, hi = 1): void => b.quad(V(a[i][0], ya, a[i][1]), V(a[k][0], ya, a[k][1]), V(c[k][0], yc, c[k][1]), V(c[i][0], yc, c[i][1]), m, 0, 0, l, 0.1, lo, hi);
      if (seen) { b.until(120, () => { Q(foot, h - 0.36, p1, h - 0.1, S.pale, 0.55, 0.75); Q(p1, h - 0.1, p1, h + 0.06, S.pale); Q(p1, h + 0.06, pa, h + 0.1, TILE); }); }
      Q(pa, h + 0.08, pa, hp, S.wall); Q(pa, hp, pi, hp, TILE); b.quad(V(pi[k][0], h, pi[k][1]), V(pi[i][0], h, pi[i][1]), V(pi[i][0], hp, pi[i][1]), V(pi[k][0], hp, pi[k][1]), S.wall, 0, 0, l, 0.2, 0.6, 1); }
    if (!P.o.dome) b.det(() => { const k = r.int(0, 3); if (k === 0) { b.cyl(X * 0.4, h + 0.4, Z * 0.2, 0.55, 1.3, mat(0xb8b4a8, { gloss: 0.3 }), { seg: 9 }); for (const s of [-1, 1]) b.box(X * 0.4 + s * 0.4, h, Z * 0.2, 0.1, 0.4, 0.9, Look.metal, { skipTop: true }); } else { b.box(-X * 0.35, h, Z * 0.3, 1.5, 2.1, 2.1, S.wall, { top: TILE }); if (k === 1) { for (const [x, z] of [[X - 0.6, -Z + 0.6], [0.4, -Z + 0.6], [X - 0.6, Z * 0.2], [0.4, Z * 0.2]]) b.beam(x, h, z, x, h + 2.3, z, 0.09, Sweet.timber); for (let i = 0; i < 5; i++) { const x = 0.3 + ((X - 0.8) * i) / 4; b.beam(x, h + 2.3, -Z + 0.35, x, h + 2.3, Z * 0.2 + 0.25, 0.06, Sweet.timber); } b.sign(X - 0.4, -Z + 0.52, 0.3, -Z + 0.5, h + 1.5, h + 2.75, LEAF, BLOOM); } if (k === 2) washing(b, V(X - 0.5, h + 2.1, -Z + 1.2), V(-X * 0.3, h + 2.1, -Z + 1.6), r, 0.1); } for (const x of [X * 0.7, -X * 0.6]) b.sign(x + 0.5, -Z + 0.34, x - 0.5, -Z + 0.36, h + 0.4, h + 1.3, LEAF, r.chance(0.5) ? AGAVE : BLOOM); });
    if (P.o.dome) { const R = Math.min(X, Z) * 0.62, D = mat(0x567f92, { layer: 23, m: 3, col2: 0x46697a, gloss: 0.5 }); b.cyl(0, h, 0, R, 1.4, S.wall, { seg: 12, cap: false }); for (let k = 0; k < 5; k++) { const a0 = (k / 5) * PI / 2, a1 = ((k + 1) / 5) * PI / 2; b.cyl(0, h + 1.4 + R * Math.sin(a0), 0, R * Math.cos(a0), R * (Math.sin(a1) - Math.sin(a0)), D, { seg: 14, r2: Math.max(0.03, R * Math.cos(a1)), cap: false }); } b.beam(0, h + 1.3 + R, 0, 0, h + 2.6 + R, 0, 0.07, Look.metalDark); }
  }
  if (tiled) b.until(60, () => { const c = r.chance(0.6), x = X * (0.3 + r.next() * 0.4) * (r.chance(0.5) ? 1 : -1), z = Z * 0.35; if (c) { b.box(x, h + 0.3, z, 0.62, ridge - h + 0.45, 0.5, S.wall, { skipTop: true }); b.box(x, ridge + 0.75, z, 0.78, 0.1, 0.66, TILE, { bottom: true }); } });
  if (r.chance(0.2)) b.det(() => { const x = -X * 0.5, z = Z * 0.3, y = ridge + 1.7; b.beam(x, h, z, x, y, z, 0.04, ZINC); for (const [k, l] of [[0, 0.5], [-0.16, 0.4], [-0.32, 0.32]]) b.beam(x - l, y + k, z, x + l, y + k, z, 0.02, ZINC); b.beam(x, y, z - 0.02, x, y - 0.4, z - 0.02, 0.02, ZINC); });
}
/** Four corners with a place in the picture for each. */
function slope(b: WorldBuilder, p: V3[], m: Mat, uv: [number, number][]): void { const s = b['sink'](m.variant), [a, B, c, d] = p; let nx = (c.y - a.y) * (d.z - B.z) - (c.z - a.z) * (d.y - B.y), ny = (c.z - a.z) * (d.x - B.x) - (c.x - a.x) * (d.z - B.z), nz = (c.x - a.x) * (d.y - B.y) - (c.y - a.y) * (d.x - B.x); const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l; const i = s.n; p.forEach((q, k) => b.vert(s, q.x, q.y, q.z, nx, ny, nz, uv[k][0], uv[k][1], m, 1)); b.tri(s, i, i + 1, i + 2); b.tri(s, i, i + 2, i + 3); }
