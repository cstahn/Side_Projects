/**
 * Vertex format shared by every mesh in the game (packs from tools/blender/wl.py and the world builder).
 *
 *  position  float32 x3   metres
 *  normal    int8 x4 (normalised), int16 x4 (normalised; cars, `n16` in the pack header) or float32 x3
 *  aCol      uint8 x4 normalised      rgb = sRGB colour, a = baked occlusion (1 = open)
 *  aMat      uint8 x4 NOT normalised  x = kind (below), y = gloss 0..255, z = glow 0..255, w = part index (cars) else 0
 *  -- world and prop variants also have --
 *  uv        float32 x2               in tiles of the texture layer (1.0 = one repeat); atlas layers use 0..1 rects
 *  aCol2     uint8 x4 NOT normalised  rgb = second sRGB colour 0..255, a = texture layer index (src/render/layers.ts)
 *
 * Texture layers are masks: R tone (0.5 = neutral, doubles as brightness), G mix toward aCol2, B glow, A gloss/wetness.
 * SCREEN and CUTOUT layers are real colour pictures instead: RGB colour, A coverage.
 */
export const Kind = {
  MATTE: 0,    // plain lit surface, gloss from aMat.y
  PAINT: 1,    // car paint: colour = aCol * paint A (uniform or instance colour)
  PAINT2: 2,   // car paint: colour = aCol * paint B
  GLASS: 3,    // dark, very reflective; car glass can crack
  METAL: 4,    // coloured mirror-ish metal
  HEAD: 5,     // head lamp: glows when lights are on
  TAIL: 6,     // tail lamp: dim glow, bright when braking
  GLOW: 7,     // always emits aCol * glow * 4 (neon tubes, bulbs)
  RUBBER: 8,   // tyres: glow byte 0 = tread, 255 = side wall
  WINDOW: 9,   // facade: lit windows switched on and off per cell, warm or cool, fades with daylight
  SCREEN: 10,  // full colour texture that emits light * glow (adverts, signs)
  CUTOUT: 11,  // full colour texture with holes (foliage, chain link), lit
  WATER: 12,   // sea and puddles
  FOLIAGE: 13, // vertex colour leaves that sway
  FLAG: 14,    // cloth that flaps (awnings, banners)
  CARBON: 15,  // cars: woven carbon fibre under clear coat
  GRILLE: 16,  // cars: black honeycomb, glow byte = cell size in mm
  LENS: 17,    // cars: clear lamp cover, drawn with the glass
  DISC: 18,    // cars: turned metal, rings round the wheel axis
  CABIN: 19,   // cars: inside, rough, little light
} as const;
export type KindId = (typeof Kind)[keyof typeof Kind];
