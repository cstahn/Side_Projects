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

/** Light that belongs to houses, streets and shops: LEDs. 3000 K, 4000 K, 5000 K. Colour comes from signs only. */
export const Led = { warm: 0xffd3a0, neutral: 0xffecd2, cool: 0xeaf1ff } as const;

export const Look = {
  // ground
  asphalt: mat(0x4a4a4b, { layer: 1, m: 8, col2: 0x232324, gloss: 0.35, variant: 'road' }),
  asphaltOld: mat(0x5a5956, { layer: 1, m: 8, col2: 0x2b2b2a, gloss: 0.3, variant: 'road' }),
  /** Laid last summer: nearly black, joints that do not show yet. */
  asphaltFresh: mat(0x3c3d3f, { layer: 1, m: 8, col2: 0x2c2d2e, gloss: 0.4, variant: 'road' }),
  /** Forty years of repairs: pale, dusty, with dark joints. */
  asphaltWorn: mat(0x615f5b, { layer: 1, m: 6.5, col2: 0x2d2c2a, gloss: 0.26, variant: 'road' }),
  /** Cast slabs for heavy lorries: docks, goods yards. The stones of the asphalt picture in the colour of cement, drawn out across the lane like the strokes of the broom (us across, vs along the road: slabs() in roads.ts). */
  concreteRoad: mat(0x7d7a73, { layer: 1, us: 8, vs: 3, col2: 0x5c5953, gloss: 0.22, variant: 'road' }),
  deckRoad: mat(0x505152, { layer: 1, m: 8, col2: 0x262728, gloss: 0.3, variant: 'road' }),
  paintWhite: mat(0xd6d6d2, { layer: 1, m: 8, col2: 0x77776f, gloss: 0.4, variant: 'road' }),
  paintYellow: mat(0xdc9f2a, { layer: 1, m: 8, col2: 0x7c5a24, gloss: 0.4, variant: 'road' }),
  marks: mat(0xffffff, { layer: 31, m: 1, kind: Kind.CUTOUT, gloss: 0.3, variant: 'road' }),
  pavement: mat(0x8a8882, { layer: 2, m: 3, col2: 0x4c4b47, gloss: 0.2, variant: 'road' }),
  plaza: mat(0x9a958c, { layer: 2, m: 4.5, col2: 0x5a564f, gloss: 0.35, variant: 'road' }),
  plazaDark: mat(0x5c5a58, { layer: 2, m: 2.25, col2: 0x343332, gloss: 0.45, variant: 'road' }),
  dirt: mat(0x86705a, { layer: 14, m: 6, col2: 0x58483a, gloss: 0.05 }),
  concreteFloor: mat(0x84827c, { layer: 3, m: 5, col2: 0x4a4946, gloss: 0.3, variant: 'road' }),
  kerb: mat(0xa19f98, { layer: 3, m: 4, col2: 0x66645f, gloss: 0.15 }),
  farGround: mat(0x26282a, { variant: 'terrain' }),
  // structure
  concrete: mat(0x96938b, { layer: 3, m: 5, col2: 0x5d5a55, gloss: 0.1 }),
  concreteDark: mat(0x6a6864, { layer: 3, m: 5, col2: 0x434240, gloss: 0.1 }),
  deckSide: mat(0x8c8a84, { layer: 3, m: 6, col2: 0x53514d, gloss: 0.12 }),
  barrier: mat(0xaeaca5, { layer: 3, m: 4, col2: 0x6b6963, gloss: 0.12 }),
  brick: mat(0x8c5442, { layer: 4, m: 2, col2: 0x54392f, gloss: 0.08 }),
  brickDark: mat(0x654239, { layer: 4, m: 2, col2: 0x3a2b26, gloss: 0.08 }),
  roof: mat(0x55534f, { layer: 17, m: 6, col2: 0x333230, gloss: 0.15 }),
  tile: mat(0xc4c0b2, { layer: 23, m: 4, col2: 0x7a766c, gloss: 0.6 }),
  hazard: mat(0xe2a11c, { layer: 27, us: 4, vs: 4, col2: 0x1b1b1c, gloss: 0.3 }),
  corrugated: mat(0x7f8688, { layer: 11, m: 3, col2: 0x53585a, gloss: 0.35 }),
  wood: mat(0x8c6f52, { layer: 16, m: 3, col2: 0x54422f, gloss: 0.1 }),
  shutter: mat(0x84888a, { layer: 18, m: 3, col2: 0x4e5254, gloss: 0.3 }),
  metal: mat(0x5e6264, { gloss: 0.45 }),
  metalDark: mat(0x303335, { gloss: 0.45 }),
  /** What people see who come from the wrong side: backs of boards and signs. Ribbed grey sheet, never plain black. */
  boardBack: mat(0x8f9496, { layer: 11, m: 2, col2: 0x5f6466, gloss: 0.25 }),
  chrome: mat(0xb9bcbe, { kind: Kind.METAL, gloss: 0.8 }),
  glass: mat(0x44545c, { kind: Kind.GLASS, gloss: 1 }),
  water: mat(0x2c5a66, { kind: Kind.WATER, gloss: 1 }),
  chain: mat(0xc2c6c7, { layer: 28, m: 1, kind: Kind.CUTOUT }),
  black: mat(0x101112, {}),
  // houses
  /** Honed limestone in slabs of 1.33 x 0.67 m. */
  stone: mat(0xb9ae9c, { layer: 34, m: 4, col2: 0x6d665b, gloss: 0.15 }),
  /** Dark polished granite: plinths, door surrounds. */
  granite: mat(0x4b4947, { layer: 34, m: 3, col2: 0x2b2a29, gloss: 0.6 }),
  /** Aluminium cassettes of 2 x 1 m: plant on roofs, spandrels, canopies. */
  cassette: mat(0x8f9496, { layer: 35, m: 4, col2: 0x2a2c2f, gloss: 0.4 }),
  plaster: mat(0xb8b0a2, { layer: 32, m: 3, col2: 0x8f867a, gloss: 0.06 }),
  /** Powder-coated window and shop frames. */
  frame: mat(0x25282a, { gloss: 0.5 }),
  /** What is behind the front of a shop. */
  gloom: mat(0x1c1b1a, { gloss: 0.1 }),
} satisfies Record<string, Mat>;

/** What a street is made of, by road id. Streets that are not in here have the ordinary asphalt. `worn` streets also get more tar and patches, `slabs` joints right across. */
export const ROAD_LOOK: Record<string, 'fresh' | 'worn' | 'slabs'> = {
  meridian: 'fresh', halogen: 'fresh', gh_fountain: 'fresh', gh_paperclip: 'fresh', tanner: 'worn', beacon: 'worn', canal: 'worn', gh_chimney: 'worn', gh_buffer: 'slabs',
  cblvd: 'fresh', cparade: 'fresh', cmarz: 'worn', csalt: 'worn', cnougat: 'worn', clinen: 'worn', haddock: 'slabs', slipway: 'slabs', coldstorage: 'slabs', demurrage: 'worn', flashpoint: 'worn', 'hill-hairpin': 'fresh', 'hill-dam': 'worn', 'hill-switch': 'worn',
};
export const roadLook = (road: string): Mat => { const k = ROAD_LOOK[road]; return k === 'fresh' ? Look.asphaltFresh : k === 'worn' ? Look.asphaltWorn : k === 'slabs' ? Look.concreteRoad : Look.asphalt; };

/** The shader picks lit windows with floor(red of colour 2 x 97). Nudge red away from whole numbers, or rounding makes the windows flicker with noise. */
const calm = (c: number): number => { for (let k = 0; k < 24; k++) for (const s of [k, -k]) { const r = ((c >> 16) & 255) + s; if (r < 0 || r > 255) continue; const v = r / 255, f = (v * (v * (v * 0.305306011 + 0.682171111) + 0.012522878) * 97) % 1; if (f > 0.25 && f < 0.75) return (r << 16) | (c & 0xffff); } return c; };
/** Window skins, each with a real scan of its material. office = pale stone or concrete, ribbon = metal bands, glass = curtain wall, fins = storey-high panes of 1.5 m with a fin between (the picture was drawn for 3 m: panes that wide made a tower look like a toy brick), flats = render with
 * balconies, deco = limestone with bronze, warehouse = brick. col is the wall (or the glass itself), col2 the frames. Colours: the REAL ones, see WALL in kit.ts. lit 0..1 = how many windows are on, seed changes which ones. */
export const Skin = {
  office: (col: number, col2: number, lit = 0.45, seed = 0) => mat(col, { layer: 5, us: 12, vs: 14, col2: calm(col2), kind: Kind.WINDOW, glow: lit, seed, gloss: 0.12 }),
  ribbon: (col: number, col2: number, lit = 0.45, seed = 0) => mat(col, { layer: 6, us: 12, vs: 14, col2: calm(col2), kind: Kind.WINDOW, glow: lit, seed, gloss: 0.3 }),
  glass: (col: number, col2: number, lit = 0.45, seed = 0) => mat(col, { layer: 7, us: 12, vs: 28, col2: calm(col2), kind: Kind.WINDOW, glow: lit, seed, gloss: 0.8 }),
  fins: (col: number, col2: number, lit = 0.45, seed = 0) => mat(col, { layer: 36, us: 6, vs: 14, col2: calm(col2), kind: Kind.WINDOW, glow: lit, seed, gloss: 0.8 }),
  flats: (col: number, col2: number, lit = 0.45, seed = 0) => mat(col, { layer: 8, us: 14, vs: 12, col2: calm(col2), kind: Kind.WINDOW, glow: lit, seed, gloss: 0.1 }),
  deco: (col: number, col2: number, lit = 0.45, seed = 0) => mat(col, { layer: 9, us: 12, vs: 14, col2: calm(col2), kind: Kind.WINDOW, glow: lit, seed, gloss: 0.15 }),
  warehouse: (col: number, col2: number, lit = 0.4, seed = 0) => mat(col, { layer: 10, us: 12, vs: 8, col2: calm(col2), kind: Kind.WINDOW, glow: lit, seed, gloss: 0.1 }),
};
export type SkinId = keyof typeof Skin;
/** Storey heights of the skins, so cornices and floors line up. */
export const Storey: Record<SkinId, number> = { office: 3.5, ribbon: 3.5, glass: 3.5, fins: 3.5, flats: 3, deco: 3.5, warehouse: 8 };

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
  /** Paint of the boards and frames; it also tints the light inside a little. */
  hues: [[0x9a3524, 0x27453a, 0x2b2d2f], [0x2a3350, 0x33302f, 0x7d2230], [0xb8791c, 0x2d3133, 0x8a4320], [0x1b5c68, 0x24503a, 0x2f3b46]],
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
