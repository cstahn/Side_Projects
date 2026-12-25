/**
 * BUILDING KIT: footprints in, finished city buildings out. Real materials (limestone, brick, concrete, metal, glass), windows that sit in the
 * wall, piers and fins that throw shadows, cornices, a lit ground floor, and roofs with tanks, plant and beacons. Everything is seeded, nothing
 * is hand-placed here. Light comes from windows, shops and lamps: there are no light tubes along houses.
 *
 * Footprints run counter-clockwise seen from above. Edge i goes from point i to point i + 1.
 * `r` decides sizes, places and props of everything that is built after it: draw exactly as many numbers as before, or the city moves.
 * Looks that need chance take it from local(), which hangs on the place alone.
 */
import type { V3 } from '../../core/types';
import { headingOf } from '../../core/math';
import { Rng } from '../../core/rng';
import { ccw, inset, mat, shrink, rectAt, roundCorners, withMat, type Mat, type P2, type WorldBuilder } from '../builder';
import { advertFor, advertsOf, showAdvert } from './adverts';
import { GAP, LETTER, PAINTED } from './glasshouse-letters';
import { corners, ledges, roofscape } from './roofscape';
import { GAS, inside, LED, pipe, rimOf, SODIUM, type Gas } from './neon';
import { Led, Look, Neon, Pics, Screen, Shops, Skin, Storey, Tube, type AtlasRect, type SkinId, type TubeId } from './looks';

const BAY: Record<SkinId, number> = { office: 3, ribbon: 6, glass: 1.5, fins: 1.5, flats: 3.5, deco: 3, warehouse: 3 };
export const HOT: TubeId[] = ['cyan', 'magenta', 'cyan', 'amber', 'violet', 'red', 'cyan', 'green'];
export const WARM: TubeId[] = ['sodium', 'amber', 'warm'];
/** What houses are made of: wall and frames, by skin. Limestone, precast, granite, aluminium, bronze, render. sRGB of the real thing. */
export const WALL: Record<SkinId, readonly (readonly [number, number])[]> = {
  office: [[0xa49985, 0x2a2c2e], [0x8c8880, 0x26282a], [0xada699, 0x33302c], [0x7a7671, 0x1f2123], [0x665043, 0x232425], [0x988264, 0x2b2a28], [0x4a4946, 0x191b1c]],
  ribbon: [[0x909597, 0x26292b], [0xb9b6af, 0x2a2c2e], [0x4f4b47, 0x1c1d1e], [0x76716a, 0x222425], [0xa49985, 0x2b2a28]],
  glass: [[0x4f5c63, 0x2a2e31], [0x454e4c, 0x33322f], [0x63686a, 0x8b8e8f], [0x48423c, 0x2a2622], [0x3f4a54, 0x1f2224]],
  fins: [[0x545f63, 0x2a2e31], [0x56544d, 0x4a4138], [0x475457, 0x90938f], [0x3b4347, 0x1d1f21]],
  flats: [[0x9d927f, 0x33383a], [0x857e74, 0x26292b], [0xaba392, 0x3c3a35], [0x766a5c, 0x222425], [0x5f5d58, 0x1c1e1f], [0x8f775d, 0x2e2b27], [0x7c5241, 0x2a2827]],
  deco: [[0xa6997d, 0x6a5232], [0x908675, 0x2c312e], [0xaca18c, 0x3a3530], [0x837461, 0x55442e], [0x6e5245, 0x2a2826], [0x95918a, 0x25282a]],
  warehouse: [[0x744536, 0x33403c], [0x634034, 0x2a2e30], [0x856549, 0x2c3432], [0x553d36, 0x23282a]],
};
/** Brick and its mortar: red, dark red, brown, buff, painted white, grey. */
export const BRICKS: readonly (readonly [number, number])[] = [[0x773d2e, 0x7f7365], [0x63352a, 0x6a6058], [0x5d4335, 0x74685b], [0x957752, 0x857a69], [0x6e372c, 0x4c443e], [0xa9a397, 0x8d877b], [0x4c3f39, 0x5c554e]];
export const brickOf = (k: number): Mat => mat(BRICKS[k % BRICKS.length][0], { layer: 4, m: 2, col2: BRICKS[k % BRICKS.length][1], gloss: 0.08 });
/** Older name of the wall colours. */
export const WALLS = WALL.office as readonly (readonly [number, number])[];

/** A colour as a wall can have it: no violet, pink or mint, and never strong. Callers from older days hand over all sorts. */
export function sober(c: number): number {
  const R = ((c >> 16) & 255) / 255, G = ((c >> 8) & 255) / 255, B = (c & 255) / 255, m = Math.max(R, G, B), n = Math.min(R, G, B), d = m - n; if (d < 0.02) return c;
  const h = (m === R ? ((G - B) / d + 6) % 6 : m === G ? (B - R) / d + 2 : (R - G) / d + 4) * 60, warm = h < 52 || h > 345, l = (m + n) / 2, q = Math.min(d, (warm ? 0.62 : h < 200 ? 0.12 : 0.1) * l), f = (v: number): number => Math.round(Math.max(0, Math.min(1, l + ((v - l) / d) * q)) * 255); return (f(R) << 16) | (f(G) << 8) | f(B);
}

/** Height of the shop floor. */
export const GROUND = 4.3;
export interface GroundOpts { /** Height of the house over it. */ top?: number; h?: number; seed?: number; tone?: Mat; neon?: TubeId; signs?: boolean; awnings?: boolean; busy?: number }
export interface TowerOpts {
  skin: SkinId; h: number; col?: number; col2?: number; lit?: number; seed?: number;
  /** Which edges face a street and get shops (others are plain). */ fronts?: number[];
  /** neon, edges, bands: from the days of light tubes. Nothing glows along a house any more; neon still tells the shops which colour they like. */
  ground?: 'shops' | 'lobby' | 'plain'; neon?: TubeId; podium?: number; setbacks?: number; crown?: 'flat' | 'steps' | 'spire' | 'slant' | 'lantern';
  roof?: 'tank' | 'plant' | 'mast' | 'none'; edges?: boolean; bands?: number; solid?: boolean; signs?: boolean;
  /** Skin of the walls that face no street. */ back?: Mat;
  /** Brick walls with separate windows in them, in place of `skin`. */ walls?: Mat;
}
/** Windows for brick walls, cut out of the scanned facades: layer, how wide and high in metres, cells of that layer, the piece of a cell, metres from one to the next, foot above the floor. */
interface Pane { layer: number; w: number; h: number; cu: number; cv: number; u0: number; u1: number; v0: number; v1: number; pitch: number; foot: number }
const PANES: readonly Pane[] = [
  { layer: 9, w: 1.16, h: 1.98, cu: 4, cv: 4, u0: 0.142, u1: 0.5, v0: 0.283, v1: 0.94, pitch: 2.75, foot: 0.62 }, { layer: 5, w: 1.95, h: 2.02, cu: 4, cv: 4, u0: 0.106, u1: 0.894, v0: 0.184, v1: 0.902, pitch: 3.2, foot: 0.6 },
  { layer: 10, w: 2.05, h: 2.1, cu: 4, cv: 1, u0: 0.187, u1: 0.813, v0: 0.61, v1: 0.87, pitch: 3.15, foot: 0.55 }, { layer: 9, w: 1.7, h: 1.96, cu: 4, cv: 4, u0: 0.142, u1: 0.858, v0: 0.283, v1: 0.94, pitch: 3, foot: 0.62 },
];
const FRAMES = [0xc9c5ba, 0x232628, 0x2c3a34, 0x4a4138, 0x1c1f21];

export class Kit {
  /** Places where warm steam should rise (for the effects module). */
  readonly steam: V3[] = [];
  /** Brick walls without a street in front of them, for big paintings: middle of the foot, heading out of the wall, half length, top. */
  readonly blank: { x: number; z: number; h: number; half: number; top: number }[] = [];
  /** Storeys of a brick front with openings that go into the wall. */ protected openings = 2;
  constructor(readonly b: WorldBuilder, readonly r: Rng) {}
  private pick<T>(a: readonly T[]): T { return this.r.pick(a); }
  /** Chance for looks only: the same place always gives the same numbers, and `r` stays untouched. */
  protected local(x: number, z: number): Rng { const w = this.b.world(x, 0, z), q = new Rng(Math.round(w.x * 37) * 7907 + Math.round(w.z * 41) * 104729); q.next(); return q; }

  // ---------------------------------------------------------------- whole buildings
  /** The workhorse: optional podium, one or more tiers, crown, roof kit. */
  tower(foot: P2[], o: TowerOpts): void {
    const b = this.b, r = this.r, f = ccw(foot), [cx, cz] = centre(f); b.chunkAt(cx, cz); const q = this.local(cx, cz), k = r.next();
    // half of the curtain walls are of the newest kind
    const sk: SkinId = o.skin === 'glass' && q.chance(0.5) ? 'fins' : o.skin, list = WALL[sk], pal = list[Math.floor((k * 7.13 + q.next()) * list.length) % list.length], glassy = sk === 'glass' || sk === 'fins', st = Storey[sk], seed = o.seed ?? r.int(0, 250);
    const col = o.col === undefined || glassy ? pal[0] : sober(o.col), col2 = o.col2 === undefined || glassy ? pal[1] : sober(o.col2), /* people live behind brick and stucco, and at midnight half of them are still up */ skin = Skin[sk](col, col2, Math.min(0.95, (o.lit ?? r.range(0.3, 0.6)) + (o.walls || sk === 'flats' || sk === 'deco' ? 0.22 : 0.06)), seed), wall = o.walls; if (!o.neon) r.next();
    const metal = glassy || sk === 'ribbon', trim = wall ? (q.chance(0.55) ? mat(q.pick([0xb8ad9a, 0xa39c90, 0xc6bfb0]), { layer: 34, m: 4, col2: 0x6d665b, gloss: 0.12 }) : mat(q.pick([0x2b3330, 0x2a2c2e, 0x4a3f36]), { gloss: 0.35 })) : metal ? mat(sk === 'ribbon' ? darken(col, 0.25) : 0x3a3e41, { layer: 35, m: 4, col2: 0x1f2123, gloss: 0.45 }) : sk === 'warehouse' ? mat(col, { layer: 4, m: 2, col2: 0x8a8176, gloss: 0.08 }) : mat(lighten(col, 0.06), { layer: sk === 'flats' ? 32 : 34, m: 4, col2: darken(col, 0.4), gloss: 0.12 });
    const gh = GROUND, fronts = new Set(o.fronts ?? [0]), long = (p: P2[], i: number) => edgeLen(p, i) > 5;
    if (o.solid !== false) b.solidPoly(f, 0, Math.min(o.h, 60), 'wall');
    // ground floor
    if (o.ground === 'plain') { b.extrude(f, 0, gh, wall ?? withMat(trim, { col: darken(trim.col, 0.1) }), { top: null, aoBase: 0.35, aoRise: 2 }); b.extrude(inset(f, -0.05), 0, 0.62, Look.granite, { top: null, aoBase: 0.4 }); }
    else {
      b.extrude(f, 0, f.length === 4 ? gh + 0.5 : gh, o.back ?? wall ?? withMat(trim, { col: darken(col, 0.1) }), { top: null, aoBase: 0.45, aoRise: this.openings > 1 ? 2 : 0, skip: (i) => fronts.has(i) && long(f, i) });
      f.forEach((a, i) => { const c = f[(i + 1) % f.length]; if (fronts.has(i) && long(f, i)) { if (o.ground === 'lobby') this.lobby(a, c, gh, o.neon ?? 'cyan', trim); else this.shops(a, c, { h: gh, tone: metal ? withMat(trim, { gloss: 0.5 }) : wall && q.chance(0.5) ? wall : trim, neon: o.neon, signs: o.signs, top: o.h }); } });
    }
    this.contact(f);
    this.rim(f, gh, 0.5, trim, metal ? 0.2 : 0.3, fronts, o.ground === 'plain' ? wall ?? trim : null, false);
    // tiers
    let y = gh + 0.5, cur = f; const total = Math.max(1, Math.round((o.h - y) / st)), tiers = (o.setbacks ?? 0) + 1; let left = total;
    const body = (p: P2[], y0: number, n: number): void => { const y1 = y0 + n * st; if (wall) this.brickBody(p, y0, n, st, wall, skin, trim, fronts, q); else { b.extrude(p, y0, y1, skin, { top: Look.roof, bay: BAY[sk], aoBase: 0.8, vZero: y0 }); b.until(sk === 'office' || sk === 'deco' ? 120 : 60, () => this.relief(p, y0, y1, sk, col, col2, trim, fronts)); if (glassy) this.floors(p, y0, n, st, col2, fronts, q); else if (n > 2) { b.until(220, () => corners(b, p, y0, y1, trim)); ledges(b, p, y0, y1, st * (n > 14 ? 6 : 4), trim, 0.3); } } };
    if (o.podium) { const n = Math.min(left - 1, o.podium); body(cur, y, n); y += n * st; left -= n; this.rim(cur, y, 0.6, trim, 0.3, fronts, wall ?? trim, false); const w = this.minSide(cur); cur = shrink(cur, Math.min(w * 0.16, 4.5)); y += 0.02; }
    for (let t = 0; t < tiers; t++) {
      const n = t === tiers - 1 ? left : Math.max(1, Math.round(left * (t === 0 ? 0.55 : 0.5))), y1 = y + n * st; left -= n; body(cur, y, n);
      y = y1; if (t < tiers - 1) { this.rim(cur, y, 0.6, trim, 0.25, fronts, wall ?? trim, false); cur = shrink(cur, Math.min(3, this.minSide(cur) * 0.13)); if (left <= 0) break; }
    }
    this.rim(cur, y - 0.1, 1, trim, wall ? 0.4 : 0.26, fronts, wall ?? trim); this.crown(cur, y, o.crown ?? 'flat', trim, trim, skin, true);
    const crest = metal && (o.crown ?? 'flat') === 'flat' && o.h > 28 && this.minSide(cur) > 9 && q.chance(0.75) ? q.range(2.4, 4.2) : 0; if (crest) this.crest(cur, y + 0.9, crest, trim); // the machines on the roof stand behind a screen
    if (o.roof !== 'none') this.roofKit(cur, y + crest + (o.crown === 'steps' ? 6 : 0.9), o.roof ?? this.pick(['tank', 'plant', 'plant', 'mast'] as const), o.crown !== undefined && o.crown !== 'flat');
    if (o.roof !== 'none' && !crest && (o.crown ?? 'flat') === 'flat') roofscape(b, inset(cur, 0.5), y, true);
  }
  /** Five to eight storeys of brick with a fire escape on the street side and a tank on the roof. */
  brick(foot: P2[], h: number, fronts: number[], o: { col?: number; col2?: number; lit?: number; escape?: number; neon?: TubeId; mural?: AtlasRect; ground?: 'shops' | 'plain'; signs?: boolean; back?: Mat } = {}): void {
    const f = ccw(foot); const k = this.r.next(), [cx, cz] = centre(f), q = this.local(cx + 1, cz), walls = brickOf(Math.floor(k * 4.999) + (q.chance(0.3) ? 2 : 0));
    this.tower(f, { skin: 'flats', h, col: 0x8a7a68, col2: q.pick(FRAMES), lit: o.lit ?? 0.5, fronts, neon: o.neon, roof: 'tank', ground: o.ground ?? 'shops', signs: o.signs, back: o.back ?? walls, walls });
    const e = o.escape ?? fronts[0]; if (e !== undefined && e >= 0) { const a = f[e], c = f[(e + 1) % f.length], l = Math.hypot(c[0] - a[0], c[1] - a[1]); if (l > 9) this.fireEscape(a, c, l * this.r.range(0.3, 0.6), 5.4, Math.max(2, Math.floor((h - 6) / 3))); }
  }
  private minSide(p: P2[]): number { let a = Infinity, x = -Infinity, c = Infinity, d = -Infinity; for (const q of p) { a = Math.min(a, q[0]); x = Math.max(x, q[0]); c = Math.min(c, q[1]); d = Math.max(d, q[1]); } return Math.min(x - a, d - c); }
  /** Local frame of a wall from a to c: x 0 = its middle, the viewer's left is +X, the street is -Z. f gets half its length. */
  protected face(a: P2, c: P2, y: number, f: (half: number) => void): void { const L = Math.hypot(c[0] - a[0], c[1] - a[1]); this.b.at((a[0] + c[0]) / 2, y, (a[1] + c[1]) / 2, headingOf(-(c[1] - a[1]) / L, (c[0] - a[0]) / L), () => f(L / 2)); }
  /** Upright bar on a wall, three faces: a pier, a fin, a pilaster. Frame of face(). */
  protected rib(x: number, w: number, d: number, y0: number, y1: number, m: Mat, z = 0): void { const b = this.b, h = w / 2; b.wall(x + h, z, x + h, z - d, y0, y1, m, 0, 0.8); b.wall(x + h, z - d, x - h, z - d, y0, y1, m, d); b.wall(x - h, z - d, x - h, z, y0, y1, m, d + w, 0.8); }

  /** What stands out from the scanned facades: stone piers, aluminium fins. Only on street sides, only as high as somebody in a car looks. */
  private relief(p: P2[], y0: number, y1: number, sk: SkinId, col: number, col2: number, trim: Mat, fronts: Set<number>): void {
    if (y0 > 40 || sk === 'warehouse') return; const b = this.b, top = Math.min(y1, 46), stone = sk === 'office' || sk === 'deco';
    p.forEach((a, i) => {
      const c = p[(i + 1) % p.length], l = edgeLen(p, i); if (!fronts.has(i) || l < 8) return; const bay = BAY[sk], n = Math.max(1, Math.round(l / bay)), w = l / n, q = this.local((a[0] + c[0]) / 2, (a[1] + c[1]) / 2 + i);
      this.face(a, c, 0, (X) => {
        if (stone) { const every = n % 2 === 0 ? 2 : n % 3 === 0 ? 3 : n, m = withMat(trim, { col: lighten(col, 0.03) }); b.whole(() => { for (let k = 0; k <= n; k += every) this.rib(X - k * w + (k === 0 ? -0.28 : k === n ? 0.28 : 0), sk === 'deco' ? 0.62 : 0.5, 0.24, y0, y1, m); }); }
        else if (sk === 'glass' || sk === 'fins') { const deep = sk === 'glass' ? 0.15 : 0.3, m = mat(col2, { gloss: 0.55 }); b.whole(() => { for (let k = 1; k < n; k++) { const x = X - k * w; b.wall(x + 0.035, 0, x, -deep, y0, top, m); b.wall(x, -deep, x - 0.035, 0, y0, top, m); } }); }
        else if (sk === 'flats' && y0 < 9) { // balconies on the first floors: a slab and a rail
          const m = mat(0x8f8b84, { layer: 3, m: 4, col2: 0x5d5a55 }), glass = seedOf(this.b.world(p[0][0], 0, p[0][1])) % 2 === 0, rail = glass ? mat(0x4a5452, { kind: 3, gloss: 1 }) : withMat(Look.chain, { col: 0x5c6062 }), e = 1.3, d = 0.95; for (let k = 0; k < n; k++) if ((k + i) % 2 === 0) for (let j = 0; j < 2 && y0 + j * 3 + 1 < y1; j++) {
            const x = X - (k + 0.5) * w, y = y0 + j * 3 + 0.05; b.wall(x + e, -d, x - e, -d, y - 0.14, y, m); b.quad({ x: x - e, y: y - 0.14, z: -d }, { x: x + e, y: y - 0.14, z: -d }, { x: x + e, y: y - 0.14, z: 0 }, { x: x - e, y: y - 0.14, z: 0 }, m, 0, 0, 1, 0.3, 0.6, 0.4); b.sign(x + e, -d, x - e, -d, y - 0.02, y + 1, rail, [0, RAIL[1], (e * 2) / 8, RAIL[3]]); if (glass) b.wall(x + e, -d - 0.02, x - e, -d - 0.02, y + 0.98, y + 1.05, RAILTOP);
            for (const [q, a, c] of [[x + e, 0, -d], [x - e, -d, 0]] as const) b.sign(q, a, q, c, y - 0.02, y + 1, rail, [0, RAIL[1], d / 8, RAIL[3]]);
          }
        }
      });
    });
  }
  /**
   * What makes a glass tower read as storeys and panes from any distance: a metal band at the edge of every floor (one leaning face, so it catches another light than
   * the glass), frames between the panes on the sides and heights that relief() leaves out, and in tall ones a floor of machines behind dark louvres.
   */
  private floors(p: P2[], y0: number, n: number, st: number, col2: number, fronts: Set<number>, q: Rng): void {
    const b = this.b, y1 = y0 + n * st, band = mat(lighten(col2, 0.22), { layer: 35, m: 4, col2: darken(col2, 0.3), gloss: 0.5 }), bar = mat(lighten(col2, 0.08), { gloss: 0.5 }), plant = n > 13 ? Math.round(n * q.range(0.45, 0.6)) : -1;
    p.forEach((a, i) => {
      const c = p[(i + 1) % p.length], l = edgeLen(p, i); if (l < 5) return; this.face(a, c, 0, (X) => {
        b.until(220, () => b.whole(() => { for (let k = 1; k <= n; k++) { const y = y0 + k * st, z = -0.13; b.quad({ x: X, y: y - 0.34, z: -0.015 }, { x: -X, y: y - 0.34, z: -0.015 }, { x: -X, y: y + 0.2, z }, { x: X, y: y + 0.2, z }, band, 0, 0.02, l / 4, 0.16, 0.7, 1); } }));
        const from = fronts.has(i) && l >= 8 ? 46 : y0, k = Math.max(1, Math.round(l / 3)), w = l / k; if (l >= 8 && y1 > from + 1) b.until(120, () => b.whole(() => { for (let j = 1; j < k; j++) { const x = X - j * w; b.wall(x + 0.06, -0.1, x - 0.06, -0.1, Math.max(y0, from), y1, bar); } }));
      });
    });
    if (plant > 0) { const y = y0 + plant * st; b.extrude(inset(p, -0.16), y + 0.2, y + st - 0.3, LOUVRE, { top: null, aoBase: 0.8 }); }
  }
  /** Brick walls with windows in them. The first storeys over the shops (`openings`) have real openings, higher up the windows lie on the wall. Walls that face no street are mostly blank, as they are between neighbours. */
  private brickBody(p: P2[], y: number, n: number, fh: number, m: Mat, far: Mat, stone: Mat, fronts: Set<number>, q: Rng): void {
    const b = this.b, y1 = y + n * fh, s = PANES[Math.floor(q.next() * PANES.length) % PANES.length], near = Math.min(n, y < 9 ? this.openings : 0), yn = y + near * fh, seed = q.int(0, 250), lit = far.glow, glass = mat(0x8a7a68, { layer: s.layer, m: 1, kind: 9, col2: far.col2, glow: lit, gloss: 0.3 }), out = (i: number): boolean => fronts.has(i) && edgeLen(p, i) > 5, E = 0.2, d = Math.floor(seed / 4);
    // rect of window number i on floor j: always another room
    const cut = (i: number, j: number): [number, number, number, number] => { const a = (i * 3 + j * 5 + d) % 16, e = (j + (i * i) % 3 + d) % 12; return [(a + s.u0) / s.cu, (e + s.v0) / s.cv, (a + s.u1) / s.cu, (e + s.v1) / s.cv]; };
    if (near) b.extrude(p, y, yn, m, { top: null, aoBase: 0.8, skip: out }); if (n > near) b.extrude(p, yn, y1, m, { top: null, vZero: y, far }); b.flat(p, y1, Look.roof);
    p.forEach((a, i) => {
      const c = p[(i + 1) % p.length], l = edgeLen(p, i); if (l < 4) return; const front = out(i); if (!front && y < 9) { const w = b.world((a[0] + c[0]) / 2, y1, (a[1] + c[1]) / 2); this.blank.push({ x: w.x, z: w.z, h: b.headingWorld(headingOf(-(c[1] - a[1]) / l, (c[0] - a[0]) / l)), half: l / 2, top: w.y }); } const k = Math.max(1, Math.round((l - 0.6) / s.pitch)), w = l / k, W = s.w / 2; if (!front && (l < 7 || y > 30)) return;
      this.face(a, c, y, (X) => {
        for (let j = 0; j < n; j++) {
          const y0 = j * fh, f0 = y0 + s.foot, f1 = f0 + s.h, x = (t: number): number => X - (t + 0.5) * w;
          if (!front) { b.whole(() => { for (let t = 1; t < k; t += 3) if ((t + seed + j * (seed % 2)) % 4) { const e = x(t); b.sign(e + W * 0.8, -0.02, e - W * 0.8, -0.02, f0 + 0.2, f1, glass, cut(t, j)); } }); continue; }
          if (j >= near) { const row = (): void => { for (let t = 0; t < k; t++) b.sign(x(t) + W, -0.02, x(t) - W, -0.02, f0, f1, glass, cut(t, j)); }; (j - near) % 2 ? b.until(220, row) : b.whole(row); b.wall(X, -0.05, -X, -0.05, f0 - 0.14, f0, stone); continue; }
          const u = (v: number): number => v / m.us; b.wall(X, 0, -X, 0, j ? y0 - fh + s.foot + s.h : 0, f0, m, 0, 1, 1, 0); if (j === near - 1) b.wall(X, 0, -X, 0, f1, near * fh, m, 0, 1, 1, 0);
          for (let t = 0; t <= k; t++) { const l0 = t ? x(t - 1) - W : X, q0 = t < k ? x(t) + W : -X; b.wall(l0, 0, q0, 0, f0, f1, m, X - l0, 1, 1, 0); }
          if (this.openings < 2) { b.wall(X, -0.07, -X, -0.07, f0 - 0.15, f0 + 0.02, stone); b.wall(X, -0.03, -X, -0.03, f1, f1 + 0.25, stone); }
          for (let t = 0; t < k; t++) {
            const L = x(t) + W, R = x(t) - W; const [cu0, cv0, cu1, cv1] = cut(t, j), g = 0.14, gu = ((cu1 - cu0) * g) / s.w; b.quad({ x: L + g, y: f0, z: E }, { x: R - g, y: f0, z: E }, { x: R - g, y: f1, z: E }, { x: L + g, y: f1, z: E }, glass, cu0 - gu, cv0, cu1 + gu, cv1, 0.9, 0.5);
            b.until(60, () => { b.wall(L, 0, L, E, f0, f1, m, 0, 0.7, 0.55); b.wall(R, E, R, 0, f0, f1, m, 0, 0.7, 0.55); }); b.quad({ x: R, y: f1, z: 0 }, { x: L, y: f1, z: 0 }, { x: L, y: f1, z: E }, { x: R, y: f1, z: E }, m, 0, 0, u(s.w), 0.1, 0.45, 0.35);
            if (this.openings > 1) { b.wall(L + 0.12, -0.09, R - 0.12, -0.09, f0 - 0.15, f0 + 0.02, stone); b.wall(L + 0.16, -0.03, R - 0.16, -0.03, f1, f1 + 0.27, stone); }
          }
        }
        if (front && y < 9) b.det(() => { for (const e of [X - 0.18]) this.rib(e, 0.12, 0.12, -y + 4.9, Math.min(n * fh, 16), Look.frame); for (let t = 0; t < k; t++) if ((t * 7 + seed) % 5 === 0) { const j = near + ((t + seed) % 2); if (j < n) b.box(x0(X, w, t), j * fh + s.foot, -0.24, 0.66, 0.44, 0.44, Look.metal, { bottom: true, skipBack: true }); } });
      });
    });
  }
  /** Projecting ledge that catches the light: a thin band and a wider one on top of it. */
  cornice(p: P2[], y: number, h: number, m: Mat, out: number): void {
    const b = this.b, n = p.length; let lo = p; for (const [y0, y1, d, ao] of [[y, y + h * 0.42, out * 0.4, 0.7], [y + h * 0.42, y + h, out, 0.85]] as const) {
      const q = inset(p, -d); b.extrude(q, y0, y1, m, { top: null, aoBase: ao }); for (let i = 0; i < n; i++) { const k = (i + 1) % n; b.quad({ x: lo[i][0], y: y0, z: lo[i][1] }, { x: lo[k][0], y: y0, z: lo[k][1] }, { x: q[k][0], y: y0, z: q[k][1] }, { x: q[i][0], y: y0, z: q[i][1] }, m, 0, 0, 1, 0.1, 0.35, 0.45); } lo = q;
    }
    for (let i = 0; i < n; i++) { const k = (i + 1) % n; b.quad({ x: lo[i][0], y: y + h, z: lo[i][1] }, { x: lo[k][0], y: y + h, z: lo[k][1] }, { x: p[k][0], y: y + h, z: p[k][1] }, { x: p[i][0], y: y + h, z: p[i][1] }, m, 0, 0, 1, 0.1, 1, 0.7); }
  }
  /** Ledge, cornice or parapet of a house: a stepped profile where people look at it, a plain piece of wall with a coping on the other sides. `step` = two steps, otherwise one band. */
  private rim(p: P2[], y: number, h: number, m: Mat, out: number, fronts: Set<number>, /** null = this wall is there already. */ side: Mat | null, step = true): void {
    const b = this.b, n = p.length; if (n !== 4) { this.cornice(p, y, h, m, out); return; }
    p.forEach((a, i) => {
      const c = p[(i + 1) % n]; if (!fronts.has(i) || edgeLen(p, i) <= 5) { if (side || fronts.has(i)) b.wall(a[0], a[1], c[0], c[1], y, y + h, side ?? m); return; }
      const l = fronts.has((i + n - 1) % n), r = fronts.has((i + 1) % n);
      this.face(a, c, y, (X) => {
        const band = (y0: number, y1: number, d: number, inner: number, ao: number, top: boolean): void => { // front, underside, open ends, top
          const L = X + (l ? d : 0), Q = -X - (r ? d : 0); b.wall(L, -d, Q, -d, y0, y1, m, 0, ao); if (top) b.until(120, () => b.quad({ x: Q, y: y0, z: -d }, { x: L, y: y0, z: -d }, { x: L, y: y0, z: -inner }, { x: Q, y: y0, z: -inner }, m, 0, 0, X / 2, 0.1, 0.45, 0.35));
          b.until(120, () => { if (!l) b.wall(L, 0, L, -d, y0, y1, m, 0, ao); if (!r) b.wall(Q, -d, Q, 0, y0, y1, m, 0, ao); }); if (top) b.quad({ x: L, y: y1, z: -d }, { x: Q, y: y1, z: -d }, { x: Q, y: y1, z: 0.1 }, { x: L, y: y1, z: 0.1 }, m, 0, 0, X / 2, 0.1, 1, 0.8);
        };
        if (step) { const d = out * 0.62, k = h * 0.42, L = X + (l ? d : 0), Q = -X - (r ? d : 0); b.quad({ x: X, y: 0, z: 0 }, { x: -X, y: 0, z: 0 }, { x: Q, y: k, z: -d }, { x: L, y: k, z: -d }, m, 0, 0, X / 2, 0.12, 0.8, 0.55); band(k, h, out, d, 0.85, true); } else band(0, h, out, 0, 0.85, true);
      });
    });
  }
  /** Slim lights up the corners of a tier. Nothing in the kit asks for them any more. */
  edgeLights(p: P2[], y0: number, y1: number, m: Mat): void {
    const q = inset(p, -0.12); q.forEach((c, i) => { const a = q[(i + q.length - 1) % q.length], d = q[(i + 1) % q.length], t = Math.atan2(d[1] - c[1], d[0] - c[0]) - Math.atan2(c[1] - a[1], c[0] - a[0]); if (Math.abs(Math.sin(t)) > 0.6) this.b.beam(c[0], y0, c[1], c[0], y1, c[1], 0.16, m); });
  }
  crown(p: P2[], y: number, kind: NonNullable<TowerOpts['crown']>, trim: Mat, rim: Mat, skin: Mat, /** The parapet is there already. */ done: boolean): void {
    const b = this.b; const c = centre(p), w = this.minSide(p);
    if (!done) this.cornice(p, y - 0.1, 1, trim, 0.26);
    if (kind === 'steps') { let q = p, h = y; for (let i = 0; i < 3; i++) { q = shrink(q, w * 0.1); b.extrude(q, h, h + 3 - i * 0.6, trim, { top: Look.roof, aoBase: 0.6 }); h += 3 - i * 0.6; } b.beam(c[0], h, c[1], c[0], h + w * 0.7, c[1], 0.5, Look.metal); b.beam(c[0], h + w * 0.7, c[1], c[0], h + w * 1.1, c[1], 0.2, Look.metal); this.beacon(c[0], h + w * 1.12, c[1]); }
    else if (kind === 'spire') { b.at(c[0], y, c[1], 0, () => b.cyl(0, 0.8, 0, w * 0.3, w * 0.9, Look.cassette, { seg: 8, r2: w * 0.04 })); b.beam(c[0], y + w * 0.85, c[1], c[0], y + w * 1.5, c[1], 0.25, Look.metal); this.beacon(c[0], y + w * 1.52, c[1]); }
    else if (kind === 'lantern') { const q = shrink(p, w * 0.14); b.extrude(q, y, y + 7, withMat(skin, { glow: 1 }), { top: Look.roof }); this.cornice(q, y + 7, 0.5, trim, 0.4); b.neonBand(q, y + 7.8, LEDLINE, 0.1, 0.42); this.beacon(c[0], y + 8.4, c[1]); }
    else if (kind === 'slant') { // wedge roof with a metal rim
      const q = inset(p, 0.3), z0 = Math.min(...q.map((a) => a[1])), z1 = Math.max(...q.map((a) => a[1])), H = (z: number) => y + 0.6 + ((z - z0) / (z1 - z0)) * w * 0.55, n = q.length;
      for (let i = 0; i < n; i++) { const a = q[i], d = q[(i + 1) % n], l = Math.hypot(d[0] - a[0], d[1] - a[1]); b.quad({ x: a[0], y, z: a[1] }, { x: d[0], y, z: d[1] }, { x: d[0], y: H(d[1]), z: d[1] }, { x: a[0], y: H(a[1]), z: a[1] }, skin, 0, 0, l / skin.us, 0.35); b.beam(a[0], H(a[1]), a[1], d[0], H(d[1]), d[1], 0.4, rim); }
      b.flat(q, (_x, z) => H(z), Look.roof); this.beacon(c[0], H(z1) + 1, z1 - 1);
    }
  }
  /** Screen of louvres round the roof of a glass or metal tower, set back a little, with posts and a coping: a tower should not simply stop. */
  private crest(p: P2[], y: number, h: number, trim: Mat): void {
    const b = this.b, f = shrink(p, 0.8); b.extrude(f, y - 0.1, y + h - 0.25, LOUVRE, { top: null, aoBase: 0.75 }); b.extrude(inset(f, -0.14), y + h - 0.25, y + h, trim, { top: Look.roof });
    b.until(220, () => f.forEach((a, i) => { const c = f[(i + 1) % f.length], l = edgeLen(f, i); if (l < 5) return; const n = Math.max(1, Math.round(l / 3)); this.face(a, c, 0, (X) => b.whole(() => { for (let k = 0; k <= n; k++) { const x = X - (k * l) / n; b.wall(x + 0.09, -0.12, x - 0.09, -0.12, y, y + h - 0.2, trim); } })); }));
  }
  /** Red aircraft light: only a halo and a small bulb, no light on the ground. */
  beacon(x: number, y: number, z: number, col: number = Neon.red): void { this.b.box(x, y - 0.25, z, 0.35, 0.5, 0.35, Tube.red); this.b.lamp({ x, y, z, color: col, intensity: 0.02, radius: 1, halo: 4, mode: 'blink', phase: this.r.next() }); }

  roofKit(p: P2[], y: number, kind: 'tank' | 'plant' | 'mast', crowded = false): void {
    const b = this.b, r = this.r, c = centre(p), w = this.minSide(p); if (w < 7) return; const q = shrink(p, w * 0.2), at = (i: number, t: number): P2 => { const a = q[i % q.length]; return [a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t]; };
    if (!crowded) { const [x, z] = at(0, 0.25), s = Math.min(6, w * 0.3); b.box(x, y - 1, z, s, 3.6, s * 0.8, Look.concreteDark); b.det(() => { b.box(x, y + 2.6, z, s * 0.5, 0.5, s * 0.4, Look.cassette); }); }
    b.det(() => {
      for (let i = 0, n = 1 + Math.floor(w / 11); i < n; i++) { const [x, z] = at(1 + i, r.range(0.1, 0.8)), s = r.range(1.4, 2.6), t = r.range(1, 1.7); b.box(x, y - 0.8, z, s, t, s * 0.8, Look.cassette); b.cyl(x, y - 0.8 + t, z, s * 0.3, 0.22, Look.metalDark, { seg: 8 }); }
      const [vx, vz] = at(3, 0.5); b.cyl(vx, y - 1, vz, 0.35, 2.4, Look.metal, { seg: 7, cap: false }); b.cyl(vx, y + 1.4, vz, 0.6, 0.4, Look.metal, { seg: 7, r2: 0.2 });
    });
    if (kind === 'tank') { const [x, z] = at(2, 0.2); this.tank(x, y - 1, z, Math.min(2.6, w * 0.14)); }
    if (kind === 'mast') { const [x, z] = at(2, 0.4), h = r.range(9, 16); b.beam(x, y - 1, z, x, y + h, z, 0.24, Look.metal); b.det(() => { for (const k of [0.35, 0.6, 0.8]) { b.beam(x - 1.6 * (1 - k), y + h * k, z, x + 1.6 * (1 - k), y + h * k, z, 0.1, Look.metal); b.beam(x, y + h * k, z - 1.2 * (1 - k), x, y + h * k, z + 1.2 * (1 - k), 0.1, Look.metal); } }); this.beacon(x, y + h + 0.3, z); }
  }
  /** Water tank of cedar staves on a steel frame. */
  tank(x: number, y: number, z: number, r: number): void {
    const b = this.b, l = r * 0.72, N = r > 2 ? 10 : 8; b.until(220, () => b.whole(() => { for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const X = x + sx * l, Z = z + sz * l, w = 0.12; b.wall(X - w, Z + w, X + w, Z + w, y, y + 2.6, Look.metalDark); b.wall(X + w, Z - w, X - w, Z - w, y, y + 2.6, Look.metalDark); b.wall(X + w, Z + w, X + w, Z - w, y, y + 2.6, Look.metalDark); b.wall(X - w, Z - w, X - w, Z + w, y, y + 2.6, Look.metalDark); } }));
    b.cyl(x, y + 2.5, z, r, r * 1.7, TANK, { seg: N, r2: r * 0.95, cap: false }); { const t = b['sink']('world'), n = t.n, Y = y + 2.5 + r * 1.7; for (let i = 0; i < N; i++) { const a = (-i / N) * Math.PI * 2, c = Math.cos(a), k = Math.sin(a); b.vert(t, x + c * r * 1.08, Y, z + k * r * 1.08, c * 0.5, 0.86, k * 0.5, 0, 0, TANKTOP, 1); } b.vert(t, x, Y + r * 0.6, z, 0, 1, 0, 0, 0, TANKTOP, 1); for (let i = 0; i < N; i++) b.tri(t, n + i, n + ((i + 1) % N), n + N); } b.det(() => b.cyl(x, y + 2.5 + r * 0.5, z, r * 1.02, 0.08, Look.metalDark, { seg: N, cap: false }));
  }
  /** Soft dark edge where a building meets the pavement: rain splash and dirt. */
  contact(p: P2[], y = 0.155): void {
    const b = this.b, q = inset(p, -1.7), n = p.length; for (let i = 0; i < n; i++) { const k = (i + 1) % n, base = [q[i], q[k], p[k], p[i]]; b.until(120, () => b.flat(base, y, Look.pavement, { ao: (x, z) => (base.findIndex((v) => v[0] === x && v[1] === z) < 2 ? 1 : 0.3) })); }
  }

  // ---------------------------------------------------------------- the ground floor
  /** Row of shop units from a (viewer's left) to c (viewer's right). The glass stands back behind the piers, the boards stand out. */
  shops(a: P2, c: P2, o: GroundOpts = {}): void {
    const b = this.b, r = this.r, L = Math.hypot(c[0] - a[0], c[1] - a[1]), h = o.h ?? GROUND, n = Math.max(1, Math.round(L / Shops.w)), w = L / n, tone = o.tone ?? Look.concrete, z = 0.16;
    this.face(a, c, 0, (X) => {
      let last = -1;
      for (let i = 0; i <= n; i++) { const x = X - i * w + (i === 0 ? -0.3 : i === n ? 0.3 : 0); this.rib(x, 0.62, 0.26, 0, h, tone, z); this.rib(x, 0.7, 0.3, 0, 0.55, Look.granite, z); }
      for (let i = 0; i < n; i++) {
        const l = X - i * w, q = l - w, mid = (l + q) / 2, closed = r.chance(0.1); let s = r.int(0, Shops.count - 1); if (s === last) s = (s + 1 + r.int(0, 2)) % Shops.count; last = s;
        const col2 = r.chance(0.55) ? Shops.hues[s][0] : this.pick(Shops.hues[s]), hue = o.neon && r.chance(0.3) ? o.neon : this.pick(HOT);
        b.wall(l, z, q, z, 0, 0.16, Look.granite);
        if (closed) { b.sign(l - 0.3, z, q + 0.3, z, 0.16, 3.1, withMat(Look.shutter, { col2: SPRAY[i % SPRAY.length] }), [0, 0, Math.max(1, Math.round((w - 0.6) / 3)), 1]); b.wall(l, z, q, z, 3.1, h, withMat(tone, { col: darken(tone.col, 0.3) })); b.det(() => { if (r.chance(0.6)) b.sign(mid + 0.6, z - 0.03, mid - 0.6, z - 0.03, 1, 2.55, Screen.poster, this.pick(Pics.posters)); }); this.pick(WARM); b.lamp({ x: mid, y: 3, z: -1.5, color: Led.warm, intensity: 0.5, radius: 7 }); continue; }
        b.sign(l, z, q, z, 0.16, h - 0.1, Shops.mat(s, tone.col, col2)); b.pane(l - 0.33, q + 0.33, 2.95, s, col2); b.lamp({ x: mid, y: 2.4, z: -1.8, color: mixCol(col2, 0xffb468, 0.6), intensity: 0.65, radius: 8.5 });
        // half of them hide the painted name behind a lit sign, so no two streets read the same
        const k = r.next(); if (k < 0.5) { const wide = r.chance(0.5), pic = this.pick(wide ? Pics.wide : Pics.half), sh = 1.0, sw = sh * (wide ? 4 : 2); const e = (w - 0.7 - sw) / 2; b.box(mid + sw / 2 + e / 2, 2.98, -0.02, e, 1.14, 0.3, Look.frame, { bottom: true, skipBack: true }); b.box(mid - sw / 2 - e / 2, 2.98, -0.02, e, 1.14, 0.3, Look.frame, { bottom: true, skipBack: true }); this.lightbox(mid + sw / 2, mid - sw / 2, 3.05, 3.05 + sh, -0.17, 0.13, 0.07, Look.frame); b.sign(mid + sw / 2, -0.17, mid - sw / 2, -0.17, 3.05, 3.05 + sh, Screen.sign, pic); }
        b.det(() => { if (r.chance(0.42)) this.awning(l - 0.4, q + 0.4, 2.98, 1.35, col2); else r.chance(0.4); });
        if (o.signs !== false && r.chance(0.36)) this.blade(l, 4.9, -0.2, r.range(2.8, 4.2), hue);
      }
      if (!o.neon) this.pick(r.chance(0.5) ? WARM : HOT); b.wall(X, -0.14, -X, -0.14, h - 0.14, h, Look.frame);
    });
  }
  /** Tall glazed entrance hall with a canopy, for the big towers: stone piers, lit room behind the glass, lights in the canopy. */
  lobby(a: P2, c: P2, h: number, neon: TubeId, tone: Mat): void {
    const b = this.b, L = Math.hypot(c[0] - a[0], c[1] - a[1]), n = Math.max(2, Math.round(L / 4)), w = L / n;
    this.face(a, c, 0, (X) => {
      for (let i = 0; i < n; i++) { const l = X - i * w, q = l - w; b.sign(l, 0.5, q, 0.5, 0.06, h, withMat(Skin.fins(0x55605f, 0x1f2224, 1, 9), { kind: 0, glow: 0.85, seed: 0, gloss: 0.6 }), [((i * 3) % 4) / 4, (i % 3) / 4 + 0.022, ((i * 3) % 4) / 4 + 0.25, (i % 3) / 4 + 0.25]); b.pane(l - 0.21, q + 0.21, 3.6, 3, Led.warm); }
      for (let i = 0; i <= n; i++) { const x = X - i * w; this.rib(x, 0.5, 0.9, 0, h, tone, 0.55); this.rib(x, 0.58, 0.96, 0, 0.5, Look.granite, 0.55); }
      const k = Math.min(4.5, L * 0.25); b.box(0, 3.7, -1.3, k * 2, 0.22, 3, Look.frame, { bottom: true, bevel: 0.03 }); b.quad({ x: -k + 0.3, y: 3.69, z: -0.2 }, { x: k - 0.3, y: 3.69, z: -0.2 }, { x: k - 0.3, y: 3.69, z: -2.6 }, { x: -k + 0.3, y: 3.69, z: -2.6 }, mat(Led.warm, { kind: 7, glow: 0.12 }));
      b.det(() => { for (const x of [-k * 0.9, k * 0.9]) b.beam(x, 3.9, -2.6, x, h + 0.6, 0, 0.05, Look.metal); });
      b.lamp({ x: 0, y: 3.4, z: -1.6, color: Led.warm, intensity: 1.2, radius: 10 }); for (const s of [1, -1]) b.lamp({ x: s * L * 0.32, y: 3, z: -3.2, color: GAS[gasFor(neon)].lamp, intensity: 1.5, radius: 12 });
    });
  }
  /** Canvas awning in one colour, now and then with fine stripes, and a short straight valance. Local frame of shops(). */
  awning(x0: number, x1: number, y: number, out: number, col: number, striped = false): void {
    const b = this.b, A = canvas(col), B = mat(0xd8d2c2, { kind: 14, gloss: 0.06, layer: 32, m: 1 }), n = striped ? Math.max(5, Math.round((x0 - x1) / 0.42) | 1) : 1, w = (x0 - x1) / n, drop = out * 0.5;
    for (let i = 0; i < n; i++) { const l = x0 - i * w, r = l - w; b.quad({ x: l, y: y - drop, z: -out }, { x: r, y: y - drop, z: -out }, { x: r, y, z: -0.16 }, { x: l, y, z: -0.16 }, i % 2 ? B : A, 0, 0, w, 1.4, 0.9, 1); }
    b.wall(x0, -out, x1, -out, y - drop - 0.2, y - drop, A); b.quad({ x: x1, y: y - drop - 0.02, z: -out }, { x: x0, y: y - drop - 0.02, z: -out }, { x: x0, y: y - 0.02, z: -0.16 }, { x: x1, y: y - 0.02, z: -0.16 }, withMat(A, { col: darken(col, 0.25) }), 0, 0, 2, 1, 0.5, 0.4);
    for (const s of [0, 1]) { const x = s ? x1 : x0, p = { x, y: y - drop, z: -out }, q = { x, y: y - drop, z: -0.16 }, t = { x, y, z: -0.16 }; s ? b.quad(p, q, t, t, A) : b.quad(q, p, t, t, A); }
  }
  /** Sign that sticks out from the wall on two thin arms, readable from both ways along the street. Local frame, front = -Z. */
  blade(x: number, y: number, z: number, h: number, hue: TubeId): void {
    const b = this.b, s = this.pick(Pics.blades), w = h * 0.5, zc = z - w / 2 - 0.35; void hue;
    b.at(x, y, zc, -Math.PI / 2, () => { this.lightbox(w / 2, -w / 2, 0, h, -0.08, 0.08, 0.05, Look.frame, { back: true }); for (const t of [0, Math.PI]) b.at(0, 0, 0, t, () => b.sign(w / 2, -0.08, -w / 2, -0.08, 0, h, withMat(Screen.sign, { glow: 0.6 }), s)); });
    b.det(() => { b.beam(x, y + h * 0.85, z, x, y + h * 0.85, zc + w / 2, 0.06, Look.metal); b.beam(x, y + h * 0.15, z, x, y + h * 0.15, zc + w / 2, 0.06, Look.metal); });
    b.lamp({ x, y: y + h / 2, z: zc, color: GAS[BLADE[Math.max(0, Pics.blades.indexOf(s))]].lamp, intensity: 0.8, radius: 10, halo: 0 });
  }
  /** Metal stairs down the front of a brick building. s = metres from a. */
  fireEscape(a: P2, c: P2, s: number, y0: number, floors: number, fh = 3): void {
    const b = this.b, L = Math.hypot(c[0] - a[0], c[1] - a[1]), head = headingOf(-(c[1] - a[1]) / L, (c[0] - a[0]) / L), W = 4.6, D = 1.25, m = Look.metalDark;
    b.at(a[0] + ((c[0] - a[0]) * s) / L, y0, a[1] + ((c[1] - a[1]) * s) / L, head, () => {
      for (let i = 0; i < floors; i++) {
        const y = i * fh; b.box(0, y, -D / 2 - 0.05, W, 0.1, D, m, { bottom: true });
        b.det(() => {
          for (const k of [0.55, 1.05]) { b.beam(W / 2, y + k, -D, -W / 2, y + k, -D, 0.06, m); if (k > 1) { b.beam(W / 2, y + k, -D, W / 2, y + k, 0, 0.05, m); b.beam(-W / 2, y + k, -D, -W / 2, y + k, 0, 0.05, m); } }
          for (let k = 0; k <= 2; k++) b.beam(W / 2 - (k * W) / 2, y, -D, W / 2 - (k * W) / 2, y + 1.05, -D, 0.05, m);
          if (i + 1 < floors) { const d = i % 2 ? 1 : -1; b.beam(d * W * 0.36, y + 0.1, -D * 0.45, -d * W * 0.22, y + fh, -D * 0.45, 0.55, m, 0.08); }
        });
      }
      b.det(() => b.beam(W * 0.4, -2.2, -D * 0.6, W * 0.4, 0, -D * 0.6, 0.4, m, 0.06));
    });
  }

  // ---------------------------------------------------------------- signs
  /**
   * Flat box whose front IS the picture (or the drawing `f` makes): a frame of `e` metres round it, four edges, and nothing behind it. A picture that
   * lies on top of a box flickers from 150 m on, because the depth picture cannot tell two surfaces apart that are only centimetres from each other.
   * x0 > x1 (viewer's left and right), front = -Z at z0, back at z1.
   */
  protected lightbox(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, e: number, m: Mat, o: { back?: boolean } = {}): void {
    const b = this.b, L = x0 + e, R = x1 - e, B = y0 - e, T = y1 + e; for (const s of o.back ? [1, -1] : [1]) { const z = s > 0 ? z0 : z1, w = (a: number, c: number, p: number, q: number): void => (s > 0 ? b.wall(a, z, c, z, p, q, m) : b.wall(c, z, a, z, p, q, m)); b.whole(() => { w(L, R, B, y0); w(L, R, y1, T); w(L, x0, y0, y1); w(x1, R, y0, y1); }); }
    b.whole(() => { b.wall(L, z1, L, z0, B, T, m); b.wall(R, z0, R, z1, B, T, m); b.quad({ x: L, y: T, z: z0 }, { x: R, y: T, z: z0 }, { x: R, y: T, z: z1 }, { x: L, y: T, z: z1 }, m); b.quad({ x: R, y: B, z: z0 }, { x: L, y: B, z: z0 }, { x: L, y: B, z: z1 }, { x: R, y: B, z: z1 }, m, 0, 0, 1, 1, 0.6, 0.6); });
  }
  /** Big advert on legs. Faces `heading`. y is the bottom edge of the picture. The other side carries another advert (back: false = it stands against a wall). `pic` is a wish: whoever has the same one within 400 m gets another (adverts.ts). */
  billboard(x: number, y: number, z: number, heading: number, w: number, h: number, pic: AtlasRect, o: { legs?: number; back?: boolean; lampY?: number; power?: number; /** Ribbed sheet on the other side instead of an advert: boards on roofs. */ bare?: boolean } = {}): void {
    const b = this.b; b.at(x, y, z, heading, () => {
      const at = b.world(0, 0, 0), power = o.power ?? 0.34, two = o.back !== false; this.lightbox(w / 2, -w / 2, 0, h, 0.05, 0.45, 0.12, Look.frame, { back: two }); showAdvert(b, advertFor(b, at.x, at.z, pic), w, h, 0.05, power);
      if (o.bare) b.sign(-w / 2, 0.45, w / 2, 0.45, 0, h, Look.boardBack, [0, 0, w / 2, h / 2]);
      else if (two) { const all = Pics.billboards, i = all.indexOf(pic); b.at(0, 0, 0.5, Math.PI, () => showAdvert(b, advertFor(b, at.x, at.z, all[(i + 3) % all.length]), w, h, 0.05, power * 0.8)); }
      this.r.next(); // the frame used to be a light tube of one of two colours
      if (o.legs) { b.det(() => { b.box(0, -0.42, -0.35, w, 0.06, 0.8, Look.metal, { bottom: true }); }); const legs = o.legs; b.whole(() => { for (const k of [-0.3, 0.3]) { b.beam(k * w, -legs, 0.5, k * w, 0, 0.3, 0.26, Look.metal); if (k > 0) b.beam(k * w, -legs, 2.6, k * w, h * 0.6, 0.45, 0.16, Look.metal); } }); }
      b.lamp({ x: 0, y: h * 0.4, z: -4, color: Led.neutral, intensity: 0.45, radius: Math.max(12, w * 1.2) });
    });
  }
  /** An advert on cloth, without a box: for scaffolding and bare walls. Faces `heading`, y = its foot. */
  poster(x: number, y: number, z: number, heading: number, w: number, h: number, pic: AtlasRect, power = 0.3): void { this.b.at(x, y, z, heading, () => { const at = this.b.world(0, 0, 0); showAdvert(this.b, advertFor(this.b, at.x, at.z, pic), w, h, 0, power); }); }
  /** Name in lit letters. Each is h high. Faces `heading`. Returns the width. `thick` is no longer needed: the letters bring their own weight. */
  letters(text: string, x: number, y: number, z: number, heading: number, h: number, tube: Mat, o: { thick?: number; frame?: boolean; flicker?: boolean; align?: 'c' | 'v'; /** No dark plate behind: the caller builds the back. */ bare?: boolean } = {}): number {
    const b = this.b, W = typeW(text, h), v = o.align === 'v';
    b.at(x, y, z, heading, () => {
      if (tube.kind === 7 && h >= 1.25) boxed(b, text, -0.1, h, tube, v); else type(b, text, 0, 0, -0.1, h, tube.kind === 7 && tube.glow > 0.55 ? withMat(tube, { glow: 0.55 }) : tube, v, h < 1.15);
      // nobody reads a sign from behind: a plate that only exists for people behind it (one-sided, so nothing changes from the front)
      if (!o.bare) { const w = v ? 0.5 * h : W / 2 + 0.2 * h, y0 = v ? -(text.length - 1) * h * 1.22 - 0.15 * h : -0.15 * h, y1 = 1.15 * h; b.quad({ x: -w, y: y0, z: 0 }, { x: w, y: y0, z: 0 }, { x: w, y: y1, z: 0 }, { x: -w, y: y1, z: 0 }, Look.boardBack, 0, 0, w, h / 2); }
      if (o.frame) { b.beam(W / 2 + 0.3, -0.25, 0.25, -W / 2 - 0.3, -0.25, 0.25, 0.14, Look.metalDark); b.beam(W / 2 + 0.3, h * 0.55, 0.3, -W / 2 - 0.3, h * 0.55, 0.3, 0.1, Look.metalDark); const n = Math.max(2, Math.round(W / 4)); for (let i = 0; i <= n; i++) { const q = W / 2 - (W * i) / n; b.beam(q, -2.4, 0.4, q, h, 0.4, 0.12, Look.metalDark); b.beam(q, -2.4, 2.4, q, h * 0.6, 0.4, 0.08, Look.metalDark); } }
    });
    return W;
  }
  /** Sagging cable, optionally with lights: small warm bulbs, two for every lantern of the older days. Paper lanterns where the hue is 'red'. */
  cable(a: V3, c: V3, sag: number, o: { lanterns?: number; hues?: TubeId[]; w?: number } = {}): void {
    const b = this.b, n = Math.max(4, Math.min(8, Math.round(Math.hypot(c.x - a.x, c.z - a.z) / 4))), P = (t: number): V3 => ({ x: a.x + (c.x - a.x) * t, y: a.y + (c.y - a.y) * t - sag * 4 * t * (1 - t), z: a.z + (c.z - a.z) * t }), pts = Array.from({ length: n + 1 }, (_, i) => P(i / n));
    b.chunkAt((a.x + c.x) / 2, (a.z + c.z) / 2); b.whole(() => b.tube(pts, o.w ?? 0.05, Look.black)); /* not det(): lamps hang on it */ this.bulbs(P, o.lanterns ?? 0, o.hues);
  }
  /** Round paper lantern, y = its top. */
  lantern(x: number, y: number, z: number, r: number): void { const b = this.b, n = 7, k = r * 0.6; b.cyl(x, y - r * 1.7, z, k, r * 0.8, PAPER, { seg: n, r2: r, cap: false }); b.cyl(x, y - r * 0.9, z, r, r * 0.8, PAPER, { seg: n, r2: k, cap: false }); b.flat(Array.from({ length: n }, (_, i) => [x + Math.cos((-i / n) * Math.PI * 2) * k, z + Math.sin((-i / n) * Math.PI * 2) * k] as P2), y - r * 1.7, PAPER, { down: true }); }
  protected bulbs(P: (t: number) => V3, k: number, hues: TubeId[] = ['warm']): void {
    const b = this.b; for (let i = 1; i <= k; i++) {
      const p = P(i / (k + 1)); if (hues[i % hues.length] === 'red') this.lantern(p.x, p.y - 0.1, p.z, 0.3);
      else for (const e of [-0.25, 0.25]) { const q = P((i + e) / (k + 1)), s = b['sink']('world'), n = s.n, r = 0.09; for (const [u, w] of [[0, -r], [r * 0.87, r * 0.5], [-r * 0.87, r * 0.5]]) b.vert(s, q.x + u, q.y - 0.06, q.z + w, 0, 0, -1, 0, 0, BULB, 1); b.vert(s, q.x, q.y - 0.24, q.z, 0, -1, 0, 0, 0, BULB, 1); for (const [a, c, d] of [[0, 1, 3], [1, 2, 3], [2, 0, 3], [0, 2, 1]]) b.tri(s, n + a, n + c, n + d); }
      if (i % 2) b.lamp({ x: p.x, y: p.y - 0.4, z: p.z, color: 0xffb066, intensity: 0.38, radius: 8, halo: 0.9 });
    }
  }
  /** Pipes, air conditioners, posters, meters on a blank wall, and a bulkhead lamp every eight metres or so. */
  serviceWall(a: P2, c: P2, h: number, density = 1, hues: TubeId[] = ['sodium']): void {
    const b = this.b, r = this.r, L = Math.hypot(c[0] - a[0], c[1] - a[1]); void hues;
    this.face(a, c, 0, () => {
      let i = r.int(0, 5); for (let x = L / 2 - 3.5; x > -L / 2 + 1; x -= 8.5) { const t = i++ % 3 ? SODIUM : LED; b.box(x, 3.42, -0.22, 0.5, 0.1, 0.44, Look.metalDark, { bottom: true, skipBack: true }); b.box(x, 3.32, -0.2, 0.36, 0.1, 0.26, mat(t, { kind: 7, glow: 0.7 }), { bottom: true, skipBack: true }); b.lamp({ x, y: 3.2, z: -1.2, color: t, intensity: 0.95, radius: 9.5, halo: 1.1 }); }
      for (let x = L / 2 - 1.4; x > -L / 2 + 1; x -= r.range(2.6, 5) / density) {
        const k = r.next();
        if (k < 0.36) b.det(() => { const y = r.range(4.6, Math.max(5, Math.min(9, h - 2))); b.box(x, y, -0.35, 1.0, 0.72, 0.6, Look.metal, { bottom: true }); b.cyl(x, y + 0.2, -0.655, 0.02, 0.01, Look.metalDark, { seg: 3, cap: false }); b.cyl(x - 0.2, y - 1.2, -0.12, 0.04, 1.3, Look.metal, { seg: 5, cap: false }); });
        else if (k < 0.62) b.det(() => { b.cyl(x, 0, -0.12, 0.08, Math.min(h, 12), Look.metalDark, { seg: 6, cap: false }); b.box(x + 0.5, 1.1, -0.12, 0.5, 0.7, 0.24, Look.metal, { skipBack: true }); });
        else b.det(() => { const s = this.pick(Pics.posters); for (let i = 0; i < 2; i++) b.sign(x + 0.6 - i * 1.3, -0.03, x - 0.6 - i * 1.3, -0.03, 0.9, 2.5, withMat(Screen.poster, { glow: 0.04 }), s); });
      }
    });
  }
  /** Roller door with frame and lamp, on a wall from a to c, s metres along. */
  door(a: P2, c: P2, s: number, w = 3.4, h = 3.3): void {
    const b = this.b, L = Math.hypot(c[0] - a[0], c[1] - a[1]), head = headingOf(-(c[1] - a[1]) / L, (c[0] - a[0]) / L), k = Math.floor(this.r.next() * SPRAY.length);
    b.at(a[0] + ((c[0] - a[0]) * s) / L, 0, a[1] + ((c[1] - a[1]) * s) / L, head, () => { b.sign(w / 2, -0.05, -w / 2, -0.05, 0.1, h, withMat(Look.shutter, { col2: SPRAY[k] }), [0, 0, 1, 1]); for (const k of [-1, 1]) b.box(k * (w / 2 + 0.12), 0, -0.1, 0.2, h + 0.2, 0.24, k < 0 ? Look.metalDark : Look.metalDark, { skipBack: true }); b.box(0, h, -0.15, w + 0.5, 0.35, 0.36, Look.metalDark, { bottom: true }); b.box(0, h + 0.5, -0.22, 0.5, 0.1, 0.3, mat(SODIUM, { kind: 7, glow: 0.7 }), { bottom: true }); b.lamp({ x: 0, y: h, z: -1, color: SODIUM, intensity: 1.15, radius: 9 }); });
  }

  // ---------------------------------------------------------------- filling a street
  /** Build a closed row of varied buildings along a line (viewer in the street sees `pts` run left to right). */
  row(pts: P2[], depth: number, o: { hMin: number; hMax: number; wMin?: number; wMax?: number; skip?: (x: number, z: number) => boolean; kinds?: ('brick' | 'office' | 'ribbon' | 'glass' | 'deco' | 'flats')[]; startSide?: boolean; endSide?: boolean; signs?: boolean; /** Same depth for all, so the back is one wall. */ flatBack?: boolean }): void {
    const r = this.r; const seg: { a: P2; d: P2; l: number }[] = []; let T = 0; for (let i = 0; i + 1 < pts.length; i++) { const a = pts[i], c = pts[i + 1], l = Math.hypot(c[0] - a[0], c[1] - a[1]); if (l > 0.05) seg.push({ a, d: [(c[0] - a[0]) / l, (c[1] - a[1]) / l], l }); T += l; }
    const at = (s: number): P2 => { for (const g of seg) { if (s <= g.l || g === seg[seg.length - 1]) return [g.a[0] + g.d[0] * s, g.a[1] + g.d[1] * s]; s -= g.l; } return pts[0]; };
    let s = 0; const kinds = o.kinds ?? ['brick', 'office', 'ribbon', 'glass', 'deco', 'brick', 'flats']; let last = '';
    while (s < T - 4) {
      let w = Math.round(r.range(o.wMin ?? 15, o.wMax ?? 27) / 3) * 3; if (T - s - w < (o.wMin ?? 15) * 0.8) w = T - s; if (w > (o.wMax ?? 27) * 1.35) w = (T - s) / 2;
      const a = at(s), c = at(s + w), L = Math.hypot(c[0] - a[0], c[1] - a[1]), nx = -(c[1] - a[1]) / L, nz = (c[0] - a[0]) / L, first = s < 0.01; s += w; const mx = (a[0] + c[0]) / 2, mz = (a[1] + c[1]) / 2; if (o.skip?.(mx, mz)) continue;
      const D = o.flatBack ? depth : depth * r.range(0.85, 1.1), f: P2[] = [a, c, [c[0] - nx * D, c[1] - nz * D], [a[0] - nx * D, a[1] - nz * D]]; let k = this.pick(kinds); if (k === last) k = this.pick(kinds); last = k;
      const tall = r.chance(0.35), h = tall ? r.range((o.hMin + o.hMax) / 2, o.hMax) : r.range(o.hMin, (o.hMin + o.hMax) / 2), fronts = [0]; if (first && o.startSide) fronts.push(3); if (s >= T - 0.1 && o.endSide) fronts.push(1);
      if (k === 'brick') this.brick(f, Math.min(h, 30), fronts, { signs: o.signs });
      else this.tower(f, { skin: k, h, fronts, ground: h > 45 && w > 18 && r.chance(0.5) ? 'lobby' : 'shops', podium: h > 40 ? r.int(2, 4) : 0, setbacks: h > 60 ? r.int(0, 2) : 0, edges: r.chance(k === 'glass' ? 0.7 : 0.25), crown: h > 50 ? this.pick(['flat', 'steps', 'lantern', 'slant'] as const) : 'flat', bands: k === 'ribbon' && r.chance(0.3) ? 6 : 0, signs: o.signs });
      // something big on the roof or the wall
      if (h < 34 && r.chance(0.4)) { // not on every second roof any more: within 90 m of another board the place stays empty (and the dice are thrown all the same)
        const hd = headingOf(nx, nz), pic = this.pick(Pics.billboards), X = mx - nx * 2.4, Z = mz - nz * 2.4, at = this.b.world(X, 0, Z); if (advertsOf(this.b).some((q) => Math.hypot(q.x - at.x, q.z - at.z) < 90)) r.next(); else this.billboard(X, h + 4.2, Z, hd, Math.min(12, w * 0.7), Math.min(6, w * 0.35), pic, { legs: 3.4, bare: true });
      }
    }
  }
}

// ------------------------------------------------------------------ letters
export const typeW = (t: string, h: number): number => [...t].reduce((s, c) => s + (LETTER[c]?.w ?? GAP), 0) * h;
/** Flat letters of a real typeface facing the street (front = -Z): about 17 triangles each. A word is one shape, or it loses its thin letters first. x = middle, y = foot, h = height of a capital. up: one above the other. painted: fewer corners. */
export function type(b: WorldBuilder, text: string, x: number, y: number, z: number, h: number, m: Mat, up = false, painted = false): void {
  const s = b['sink'](m.variant), T = painted ? PAINTED : LETTER; let px = x + typeW(text, h) / 2; b.whole(() => [...text].forEach((ch, i) => {
    const g = T[ch]; if (!g) { px -= GAP * h; return; } const ox = up ? x + (g.w * h) / 2 : px, oy = up ? y - i * h * 1.22 : y, n = s.n; px -= g.w * h;
    for (const [u, v] of g.p) b.vert(s, ox - u * h, oy + v * h, z, 0, 0, -1, (ox - u * h) / m.us, (oy + v * h) / m.vs, m, 1); for (let k = 0; k < g.t.length; k += 3) b.tri(s, n + g.t[k], n + g.t[k + 1], n + g.t[k + 2]);
  }), m.variant);
}
/** Big letters over a roof or down a wall: a box of deep coloured acrylic with a lamp in it, and a bent tube along its edge. */
function boxed(b: WorldBuilder, text: string, z: number, h: number, m: Mat, up: boolean): void {
  type(b, text, 0, 0, z, h, withMat(m, { col: darken(m.col, 0.45), glow: 0.42 }), up); const r = h * 0.026; let px = typeW(text, h) / 2;
  b.until(220, () => b.whole(() => [...text].forEach((ch, i) => { const g = LETTER[ch]; if (!g) { px -= GAP * h; return; } const ox = up ? (g.w * h) / 2 : px, oy = up ? -i * h * 1.22 : 0; px -= g.w * h; for (const l of rimOf(g)) pipe(b, inside(l, 0.034).map(([u, v]) => [ox - u * h, oy + v * h] as const), z - 0.04, r, m.col, true); })));
}
export const canvas = (col: number): Mat => mat(col, { kind: 14, gloss: 0.06, layer: 32, m: 1, col2: darken(col, 0.2) });

// ------------------------------------------------------------------ helpers
/** What the pictures on the hanging signs shine with: hotel, slurp, drift, flamingo, cone. */
const BLADE: readonly Gas[] = ['red', 'teal', 'violet', 'magenta', 'amber'];
export const gasFor = (t: TubeId): Gas => (t === 'cyan' || t === 'blue' ? 'teal' : t === 'magenta' || t === 'pink' ? 'magenta' : t === 'violet' ? 'violet' : t === 'red' ? 'red' : t === 'green' || t === 'lime' ? 'green' : 'amber');
/** Colours of spray cans that fade. */
const SPRAY = [0x3b4a56, 0x6a3a34, 0x46503c, 0x5a5650, 0x2f3338], PAPER = mat(0xd8402a, { kind: 7, glow: 0.28 }), BULB = mat(Led.warm, { kind: 7, glow: 0.62 });
const RAIL = [0, 0.001953, 1, 0.123047] as const, LEDLINE = mat(Led.neutral, { kind: 7, glow: 0.35 }), TANK = mat(0x7a6048, { us: 2, vs: 2, layer: 16, col2: 0x5a4636, gloss: 0.08 }), TANKTOP = mat(0x5c5e5e, { gloss: 0.25 });
/** Dark ribbed sheet in front of machines. */
export const LOUVRE = mat(0x34383a, { us: 1.6, vs: 1.6, layer: 11, col2: 0x1f2223, gloss: 0.3 });
const RAILTOP = mat(0x8e9294, { gloss: 0.5 }), seedOf = (p: V3): number => Math.abs(Math.round(p.x * 13) + Math.round(p.z * 7));
const x0 = (X: number, w: number, t: number): number => X - (t + 0.5) * w;
const edgeLen = (p: P2[], i: number) => Math.hypot(p[(i + 1) % p.length][0] - p[i][0], p[(i + 1) % p.length][1] - p[i][1]);
const centre = (p: P2[]): P2 => [p.reduce((s, q) => s + q[0], 0) / p.length, p.reduce((s, q) => s + q[1], 0) / p.length];
export const lighten = (c: number, k: number): number => { const f = (s: number) => { const v = (c >> s) & 255; return Math.round(v + (255 - v) * k) << s; }; return f(16) | f(8) | f(0); };
export const darken = (c: number, k: number): number => { const f = (s: number) => Math.round(((c >> s) & 255) * (1 - k)) << s; return f(16) | f(8) | f(0); };
export const mixCol = (a: number, b: number, t: number): number => { const f = (s: number) => Math.round(((a >> s) & 255) * (1 - t) + ((b >> s) & 255) * t) << s; return f(16) | f(8) | f(0); };
export { rectAt, roundCorners };

/** Single-stroke letters on a 4 x 6 grid, bent like glass tubes. */
const G = (s: string): [number, number][][] => s.split('|').map((l) => l.trim().split(' ').map((q) => [+q[0], +q[1]] as [number, number]));
export const GLYPHS: Record<string, [number, number][][]> = {
  A: G('00 03 26 43 40|02 42'), B: G('00 06 36 45 44 33 03|33 42 41 30 00'), C: G('45 36 16 05 01 10 30 41'), D: G('00 06 26 44 42 20 00'), E: G('46 06 00 40|03 33'), F: G('46 06 00|03 33'), G: G('45 36 16 05 01 10 30 41 43 23'), H: G('00 06|40 46|03 43'), I: G('10 16'), J: G('46 41 30 10 01'), K: G('00 06|46 03 40'), L: G('06 00 40'), M: G('00 06 23 46 40'), N: G('00 06 40 46'), O: G('10 01 05 16 36 45 41 30 10'), P: G('00 06 36 45 44 33 03'), Q: G('10 01 05 16 36 45 41 30 10|22 40'), R: G('00 06 36 45 44 33 03|23 40'), S: G('45 36 16 05 04 13 33 42 41 30 10 01'), T: G('06 46|26 20'), U: G('06 01 10 30 41 46'), V: G('06 20 46'), W: G('06 10 24 30 46'), X: G('00 46|06 40'), Y: G('06 23 46|23 20'), Z: G('06 46 00 40'),
  0: G('10 01 05 16 36 45 41 30 10'), 1: G('05 16 10'), 2: G('05 16 36 45 44 00 40'), 3: G('05 16 36 45 44 33 13|33 42 41 30 10 01'), 4: G('30 36 02 42'), 5: G('46 06 03 33 42 41 30 10 01'), 6: G('46 16 04 01 10 30 41 42 33 03'), 7: G('06 46 20'), 8: G('13 04 05 16 36 45 44 33 13 02 01 10 30 41 42 33'), 9: G('00 30 42 45 36 16 05 04 13 43'), '-': G('13 33'), '&': G('40 04 05 16 25 24 02 01 10 20 42'), '+': G('13 33|22 24'),
};
