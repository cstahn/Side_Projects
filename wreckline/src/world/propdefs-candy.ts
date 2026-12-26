/**
 * Breakable things that only the seaside has. Same rules as propdefs.ts; models: tools/blender/map_candy.py ('p_<id>' in map_candy.bin).
 *   beach_hut    painted hut on stilts, bursts into planks      guard_tower  lifeguard chair on four legs, falls over
 *   dodgem       fairground car, bounces off                    deck_chair   striped, light, flies
 *   swan         pedal boat in the shape of a swan, on the sand          rowboat      pulled up on the sand, goes to planks
 *   bonfire      logs, sparks, nobody around          sandcastle   entered for a prize, falls to nothing
 *   windbreak    striped cloth on four sticks, flies
 * and what stands before the cafes and shops of the old town (models: tools/blender/map_candytown.py, map_candytown.bin):
 *   cafe_set     table, three chairs, parasol       scooter      falls over, slides      parked_car   small town car, shoved aside, bursts at speed
 *   palm_bed     round stone bed, heavy             flower_tub   clay, bursts            gelato_cart  surf_rack
 */
import { PROPS, PROP_LIGHTS, type PropInfo } from './propdefs';
import { v3 } from '../core/math';

type Row = Partial<PropInfo> & { h: [number, number, number] };
const T: Record<string, Row> = {
  beach_hut: { h: [1.25, 1.75, 1.3], mass: 150, breakSpeed: 4, value: 260, boost: 0.075, material: 'wood', bits: [['d_plank', 7]], tints: [0xb9c9c4, 0xd9c58f, 0x8fa7b8, 0xc48f7d, 0xdcd8cc, 0x7f9a86], cullDist: 300, reflect: true },
  guard_tower: { h: [1.1, 2.4, 1.1], mass: 210, breakSpeed: 5.5, value: 300, boost: 0.07, material: 'wood', bits: [['d_plank', 5]], topple: true, cullDist: 340, windTopple: 0.85 },
  dodgem: { h: [0.85, 0.5, 1.15], mass: 190, breakSpeed: 14, push: 2, value: 180, boost: 0.045, material: 'metal', effect: 'sparks', bits: [['d_metal', 2]], tints: [0xb3202c, 0x1f5f9a, 0xd08a1c, 0x2f6f4a, 0x2a2d30], cullDist: 190, reflect: true, whole: 1.6 },
  deck_chair: { h: [0.36, 0.48, 0.5], mass: 7, breakSpeed: 1.8, value: 30, boost: 0.01, material: 'fabric', whole: 9, tints: [0xb5463f, 0x3c6f92, 0xd0a648, 0xd8d0be], cullDist: 105, windTopple: 0.4 },
  bonfire: { h: [0.7, 0.65, 0.7], mass: 60, breakSpeed: 2.5, value: 280, boost: 0.08, material: 'wood', effect: 'sparks', bits: [['d_plank', 4]], cullDist: 300, reflect: true },
  sandcastle: { h: [0.8, 0.8, 0.8], mass: 28, breakSpeed: 1.6, value: 140, boost: 0.035, material: 'concrete', cullDist: 190 },
  windbreak: { h: [1.5, 0.6, 0.1], mass: 12, breakSpeed: 2, value: 70, boost: 0.02, material: 'fabric', whole: 6, tints: [0xb5463f, 0x3c6f92, 0xd0a648, 0xd8d0be], cullDist: 170, windTopple: 0.45 },
  cafe_set: { h: [0.62, 1.3, 0.62], mass: 48, breakSpeed: 2.2, value: 140, boost: 0.035, material: 'fabric', whole: 2.4, bits: [['d_paper', 3]], tints: [0xb5654a, 0x7f98a3, 0xcaa25a, 0x5f7d6c], cullDist: 230, windTopple: 0.6 },
  scooter: { h: [0.3, 0.6, 0.86], mass: 98, breakSpeed: 5, push: 1.6, value: 170, boost: 0.04, material: 'metal', effect: 'sparks', whole: 3, bits: [['d_metal', 2]], tints: [0x8fa9a6, 0xd8d3c6, 0x7a5a4c, 0x3f5f73, 0xbfa05c], cullDist: 170, reflect: true },
  parked_car: { h: [0.76, 0.74, 1.6], mass: 640, breakSpeed: 11, push: 3, value: 420, boost: 0.09, material: 'metal', effect: 'sparks', whole: 1.7, bits: [['d_metal', 4], ['d_glass', 6], ['d_wheel', 2]], tints: [0x8fa9a6, 0xd8d3c6, 0x7a5a4c, 0x3f5f73, 0xbfa05c, 0x9a9f9f], cullDist: 280, reflect: true },
  palm_bed: { h: [1.28, 0.25, 1.28], mass: 520, breakSpeed: 9, value: 120, boost: 0.03, material: 'concrete', effect: 'leaves', shape: 'cyl', bits: [['d_chunk_a', 3]], cullDist: 210 },
  flower_tub: { h: [0.35, 0.5, 0.35], mass: 46, breakSpeed: 2.6, value: 50, boost: 0.015, material: 'concrete', effect: 'leaves', shape: 'cyl', cullDist: 130 },
  gelato_cart: { h: [0.86, 1.05, 0.55], mass: 120, breakSpeed: 4, push: 2.2, value: 280, boost: 0.075, material: 'wood', effect: 'fruit', bits: [['d_plank', 3], ['d_fruit', 8]], tints: [0xa8c0bb, 0xc98f74], cullDist: 210, reflect: true },
  surf_rack: { h: [1.1, 1.1, 0.35], mass: 40, breakSpeed: 2.5, value: 150, boost: 0.04, material: 'wood', bits: [['d_plank', 3]], tints: [0x7f98a3, 0xb5654a], cullDist: 200, windTopple: 0.6 },
  rowboat: { mesh: 'cc_boat', h: [0.92, 0.42, 2.2], mass: 110, breakSpeed: 5, push: 2.5, value: 220, boost: 0.055, material: 'wood', bits: [['d_plank', 5]], tints: [0xa8483a, 0x5f8f8a, 0xc9a25c, 0x4f6f94, 0xdcd6c8], cullDist: 300 },
  swan: { h: [0.95, 1, 1.5], mass: 130, breakSpeed: 5, push: 2.5, value: 240, boost: 0.06, material: 'plastic', whole: 2, cullDist: 260, windTopple: 0.95 },
};
for (const [id, { h, ...r }] of Object.entries(T)) PROPS[id] ??= {
  id, type: id, mesh: 'p_' + id, pieces: [], half: v3(h[0], h[1], h[2]), mass: 50, breakSpeed: 4, value: 50, boost: 0.02, material: 'wood', topple: false, whole: 1, push: r.breakSpeed ?? 4, bits: [], tints: [], shape: 'box', reflect: false, ...r,
};
(PROP_LIGHTS as Record<string, NonNullable<(typeof PROP_LIGHTS)['lamp']>>).beach_hut ??= [{ x: 0, y: 2.5, z: -1.7, color: 0xffc27a, intensity: 0.45, radius: 5.5, halo: 0.7 }];
(PROP_LIGHTS as Record<string, NonNullable<(typeof PROP_LIGHTS)['lamp']>>).cafe_set ??= [{ x: 0, y: 1.9, z: 0, color: 0xffc98e, intensity: 0.35, radius: 4.5, halo: 0 }];
(PROP_LIGHTS as Record<string, NonNullable<(typeof PROP_LIGHTS)['lamp']>>).bonfire ??= [{ x: 0, y: 1.3, z: 0, color: 0xff8a34, intensity: 1.35, radius: 13, halo: 1.8, mode: 'flicker' }];
