/** Layer names by index. */
export const LAYER_NAMES = Object.keys(LAYERS) as LayerName[];
export const LAYER_COUNT = 32;
type WithRects = { [K in LayerName]: (typeof LAYERS)[K] extends { rects: unknown } ? K : never }[LayerName];
/** Named picture of an atlas layer, checked by the compiler: layerRect('neon', 'motel'). */
export function layerRect<L extends WithRects>(layer: L, name: keyof (typeof LAYERS)[L]['rects']): LayerRect {
  return (LAYERS[layer].rects as Readonly<Record<string, LayerRect>>)[name as string];
}
/** All picture names of an atlas layer, for picking one at random. */
export function rectNames<L extends WithRects>(layer: L): (keyof (typeof LAYERS)[L]['rects'])[] { return Object.keys(LAYERS[layer].rects) as (keyof (typeof LAYERS)[L]['rects'])[]; }
