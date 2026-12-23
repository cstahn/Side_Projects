/**
 * LOOKS: every surface the world builder uses, in one place. Texture layers and atlas rects come from src/render/layers.ts.
 * Metres per repeat (us, vs) match the drawings in tools/textures/*.py.
 */
import { Kind } from '../../render/kinds';
import { LAYERS } from '../../render/layers';
import { glow, mat, type Mat } from '../builder';

/** u0, v0, u1, v1 with v up. */
export type AtlasRect = readonly [number, number, number, number];

// ---------------------------------------------------------------- colours of the district
export const Neon = { cyan: 0x29e0ff, magenta: 0xff2e9a, sodium: 0xff9a3c, red: 0xff3b3b, green: 0x4dffa6, violet: 0x9a5cff, blue: 0x3f7bff, warm: 0xffd9a0, white: 0xe8f0ff, amber: 0xffb52e, pink: 0xff7ac0, lime: 0xb6ff3c } as const;

export const Look = {
  // ground
  asphalt: mat(0x3a3a48, { layer: 1, m: 8, col2: 0x1a1a24, gloss: 0.35, variant: 'road' }),
  asphaltOld: mat(0x47465a, { layer: 1, m: 8, col2: 0x20202c, gloss: 0.3, variant: 'road' }),
  deckRoad: mat(0x44445a, { layer: 1, m: 8, col2: 0x1c1c28, gloss: 0.3, variant: 'road' }),
  paintWhite: mat(0xc9cbdc, { layer: 1, m: 8, col2: 0x6c6c7c, gloss: 0.4, variant: 'road' }),
  paintYellow: mat(0xe09a2c, { layer: 1, m: 8, col2: 0x7a5420, gloss: 0.4, variant: 'road' }),
  marks: mat(0xffffff, { layer: 31, m: 1, kind: Kind.CUTOUT, gloss: 0.3, variant: 'road' }),
  pavement: mat(0x6d6880, { layer: 2, m: 3, col2: 0x3a3648, gloss: 0.2, variant: 'road' }),
  plaza: mat(0x7d7488, { layer: 2, m: 4.5, col2: 0x4a4058, gloss: 0.35, variant: 'road' }),
  plazaDark: mat(0x4a4660, { layer: 2, m: 2.25, col2: 0x2a2638, gloss: 0.45, variant: 'road' }),
  dirt: mat(0x8a6a50, { layer: 14, m: 6, col2: 0x5a4438, gloss: 0.05 }),
  concreteFloor: mat(0x6a6876, { layer: 3, m: 5, col2: 0x3c3a48, gloss: 0.3, variant: 'road' }),
  kerb: mat(0x8d8a9c, { layer: 3, m: 4, col2: 0x5a5668, gloss: 0.15 }),
  farGround: mat(0x15142a, { variant: 'terrain' }),
  // structure
  concrete: mat(0x7c7888, { layer: 3, m: 5, col2: 0x4c4858, gloss: 0.1 }),
  concreteDark: mat(0x55516a, { layer: 3, m: 5, col2: 0x35324a, gloss: 0.1 }),
  deckSide: mat(0x6e6a7e, { layer: 3, m: 6, col2: 0x413d52, gloss: 0.12 }),
  barrier: mat(0x9a97a8, { layer: 3, m: 4, col2: 0x5c586c, gloss: 0.12 }),
  brick: mat(0x8a4a3c, { layer: 4, m: 3, col2: 0x4a3034, gloss: 0.08 }),
  brickDark: mat(0x5e3840, { layer: 4, m: 3, col2: 0x33222e, gloss: 0.08 }),
  roof: mat(0x3c3a4c, { layer: 17, m: 6, col2: 0x24222f, gloss: 0.15 }),
  tile: mat(0xb9b4a0, { layer: 23, m: 4, col2: 0x6a6478, gloss: 0.6 }),
  hazard: mat(0xf2a516, { layer: 27, us: 4, vs: 4, col2: 0x15151c, gloss: 0.3 }),
  corrugated: mat(0x5c6478, { layer: 11, m: 3, col2: 0x38384c, gloss: 0.35 }),
  wood: mat(0x86603e, { layer: 16, m: 3, col2: 0x4a3428, gloss: 0.1 }),
  shutter: mat(0x70748a, { layer: 18, m: 3, col2: Neon.magenta, gloss: 0.3 }),
  metal: mat(0x4a4c60, { gloss: 0.45 }),
  metalDark: mat(0x26283a, { gloss: 0.45 }),
  /** What people see who come from the wrong side: backs of boards and signs. Ribbed grey sheet, never plain black. */
  boardBack: mat(0x868ca2, { layer: 11, m: 2, col2: 0x565c72, gloss: 0.25 }),
  chrome: mat(0xa9b0c8, { kind: Kind.METAL, gloss: 0.8 }),
  glass: mat(0x3c5a78, { kind: Kind.GLASS, gloss: 1 }),
  water: mat(0x2a6a8c, { kind: Kind.WATER, gloss: 1 }),
  chain: mat(0xc8cee0, { layer: 28, m: 1, kind: Kind.CUTOUT }),
  black: mat(0x0c0b18, {}),
} satisfies Record<string, Mat>;

/** The shader picks lit windows with floor(red of colour 2 x 97). Nudge red away from whole numbers, or rounding makes the windows flicker with noise. */
const calm = (c: number): number => { for (let k = 0; k < 24; k++) for (const s of [k, -k]) { const r = ((c >> 16) & 255) + s; if (r < 0 || r > 255) continue; const v = r / 255, f = (v * (v * (v * 0.305306011 + 0.682171111) + 0.012522878) * 97) % 1; if (f > 0.25 && f < 0.75) return (r << 16) | (c & 0xffff); } return c; };
/** Window skins. lit 0..1 = how many windows are on, seed changes which ones. */
export const Skin = {
  office: (col: number, col2: number, lit = 0.45, seed = 0) => mat(col, { layer: 5, us: 12, vs: 14, col2: calm(col2), kind: Kind.WINDOW, glow: lit, seed, gloss: 0.12 }),
  ribbon: (col: number, col2: number, lit = 0.45, seed = 0) => mat(col, { layer: 6, us: 12, vs: 14, col2: calm(col2), kind: Kind.WINDOW, glow: lit, seed, gloss: 0.3 }),
  glass: (col: number, col2: number, lit = 0.45, seed = 0) => mat(col, { layer: 7, us: 12, vs: 28, col2: calm(col2), kind: Kind.WINDOW, glow: lit, seed, gloss: 0.8 }),
  flats: (col: number, col2: number, lit = 0.45, seed = 0) => mat(col, { layer: 8, us: 14, vs: 12, col2: calm(col2), kind: Kind.WINDOW, glow: lit, seed, gloss: 0.1 }),
  deco: (col: number, col2: number, lit = 0.45, seed = 0) => mat(col, { layer: 9, us: 12, vs: 14, col2: calm(col2), kind: Kind.WINDOW, glow: lit, seed, gloss: 0.15 }),
  warehouse: (col: number, col2: number, lit = 0.4, seed = 0) => mat(col, { layer: 10, us: 12, vs: 8, col2: calm(col2), kind: Kind.WINDOW, glow: lit, seed, gloss: 0.1 }),
};
export type SkinId = keyof typeof Skin;
/** Storey heights of the skins, so cornices and floors line up. */
export const Storey: Record<SkinId, number> = { office: 3.5, ribbon: 3.5, glass: 3.5, flats: 3, deco: 3.5, warehouse: 8 };

// ---------------------------------------------------------------- pictures
type AnyRect = { u0: number; v0: number; u1: number; v1: number; aspect: number };
const R = (layer: keyof typeof LAYERS, name: string): AtlasRect => { const r = (LAYERS[layer] as { rects?: Record<string, AnyRect> }).rects?.[name]; if (!r) throw new Error(`looks: no picture ${layer}/${name}`); return [r.u0, r.v0, r.u1, r.v1]; };
const all = (layer: keyof typeof LAYERS, names: string): AtlasRect[] => names.split(' ').map((n) => R(layer, n));
export const Marks = { manhole: R('markings', 'manhole'), drain: R('markings', 'drain'), arrowUp: R('markings', 'arrow_ahead'), arrowLeft: R('markings', 'arrow_left'), arrowRight: R('markings', 'arrow_right'), slow: R('markings', 'slow'), zebra: R('markings', 'zebra'), stop: R('markings', 'stop'), hatch: R('markings', 'hatch'), checker: R('markings', 'checker') };
export const Pics = {
  /** 2 : 1 adverts: overkill, show, tyres, noodles, goat, insurance, radio, tourism */
  billboards: all('billboards', 'overkill wreckline grumbl noodles voltgoat nope static visit'),
  /** name boards by width : height */
  wide: all('neon', 'noodles arcade midnight allnight wreckline'), half: all('neon', 'motel open tyres diner garage nitro'),
  /** square pictures and upright signs (1 : 2) */
  icons: all('neon', 'palm wheel bowl cat'), blades: all('neon', 'hotel slurp drift flamingo cone'), tinted: all('neon', 'arrow bolt star'),
  posters: all('posters', 'poster_show poster_bumper poster_notice poster_crew poster_ices'), chevrons: R('posters', 'chevrons'), detour: R('posters', 'detour'),
  guide: { glasshouse: R('posters', 'guide_glasshouse'), rustwater: R('posters', 'guide_rustwater'), redrock: R('posters', 'guide_redrock'), candy: R('posters', 'guide_candy') },
};
/** Complete 6 x 4 m shop units: noodle bar, arcade, tyre shop, night store. */
export const Shops = {
  count: 4, w: 6, h: 4,
  hues: [[0xff4a30, 0xff7a30, 0xffb040], [0xff2e9a, 0x9a4cff, 0x29e0ff], [0xffb020, 0xff6a2c, 0xb6e03c], [0x29e0ff, 0x4dffa6, 0xffd070]],
  mat: (i: number, col: number, col2: number): Mat => mat(col, { layer: 19 + (i % 4), m: 1, col2, glow: 0.8, gloss: 0.25 }),
};
export const Screen = {
  board: mat(0xffffff, { layer: 24, m: 1, kind: Kind.SCREEN, glow: 0.32 }),
  sign: mat(0xffffff, { layer: 25, m: 1, kind: Kind.SCREEN, glow: 0.95 }),
  poster: mat(0xffffff, { layer: 26, m: 1, kind: Kind.SCREEN, glow: 0.14 }),
  guide: mat(0xffffff, { layer: 26, m: 1, kind: Kind.SCREEN, glow: 0.38 }),
};
/** Brightness is tuned for uBloom about 0.26 in post.ts. If bloom goes up, bring these down together. */
export const Tube = { cyan: glow(Neon.cyan, 0.85), magenta: glow(Neon.magenta, 0.95), sodium: glow(Neon.sodium, 0.85), red: glow(Neon.red, 1), green: glow(Neon.green, 0.7), violet: glow(Neon.violet, 1), blue: glow(Neon.blue, 1), warm: glow(Neon.warm, 0.7), white: glow(Neon.white, 0.6), amber: glow(Neon.amber, 0.8), pink: glow(Neon.pink, 0.8), lime: glow(Neon.lime, 0.65) };
export type TubeId = keyof typeof Tube;
