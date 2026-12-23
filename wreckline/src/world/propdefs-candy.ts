/**
 * Breakable things that only the seaside has. Same rules as propdefs.ts; models: tools/blender/map_candy.py ('p_<id>' in map_candy.bin).
 *   beach_hut    painted hut on stilts, bursts into planks      guard_tower  lifeguard chair on four legs, falls over
 *   dodgem       fairground car, bounces off                    deck_chair   striped, light, flies
 *   swan         pedal boat in the shape of a swan, on the sand
 *   bonfire      logs, sparks, nobody around          sandcastle   entered for a prize, falls to nothing
 *   windbreak    striped cloth on four sticks, flies
 */
import { PROPS, PROP_LIGHTS, type PropInfo } from './propdefs';
import { v3 } from '../core/math';

type Row = Partial<PropInfo> & { h: [number, number, number] };
const T: Record<string, Row> = {
  beach_hut: { h: [1.25, 1.75, 1.3], mass: 150, breakSpeed: 4, value: 260, boost: 0.075, material: 'wood', bits: [['d_plank', 7]], tints: [0xff8fb4, 0x7fd8c0, 0xffd98a, 0x9fb8ff, 0xffa98a, 0xf2ecf6], cullDist: 300, reflect: true },
  guard_tower: { h: [1.1, 2.4, 1.1], mass: 210, breakSpeed: 5.5, value: 300, boost: 0.07, material: 'wood', bits: [['d_plank', 5]], topple: true, cullDist: 340, windTopple: 0.85 },
  dodgem: { h: [0.85, 0.5, 1.15], mass: 190, breakSpeed: 14, push: 2, value: 180, boost: 0.045, material: 'metal', effect: 'sparks', bits: [['d_metal', 2]], tints: [0xff3f7a, 0x2fc7ff, 0xffc02e, 0x59e07a, 0xa46bff], cullDist: 190, reflect: true, whole: 1.6 },
  deck_chair: { h: [0.36, 0.48, 0.5], mass: 7, breakSpeed: 1.8, value: 30, boost: 0.01, material: 'fabric', whole: 9, tints: [0xff5f7a, 0x3fa8e0, 0xffc24a, 0x4fd0a4], cullDist: 105, windTopple: 0.4 },
  bonfire: { h: [0.7, 0.65, 0.7], mass: 60, breakSpeed: 2.5, value: 280, boost: 0.08, material: 'wood', effect: 'sparks', bits: [['d_plank', 4]], cullDist: 300, reflect: true },
  sandcastle: { h: [0.8, 0.8, 0.8], mass: 28, breakSpeed: 1.6, value: 140, boost: 0.035, material: 'concrete', cullDist: 190 },
  windbreak: { h: [1.5, 0.6, 0.1], mass: 12, breakSpeed: 2, value: 70, boost: 0.02, material: 'fabric', whole: 6, tints: [0xff5f7a, 0x3fa8e0, 0xffc24a, 0x4fd0a4], cullDist: 170, windTopple: 0.45 },
  swan: { h: [0.95, 1, 1.5], mass: 130, breakSpeed: 5, push: 2.5, value: 240, boost: 0.06, material: 'plastic', whole: 2, cullDist: 260, windTopple: 0.95 },
};
for (const [id, { h, ...r }] of Object.entries(T)) PROPS[id] ??= {
  id, type: id, mesh: 'p_' + id, pieces: [], half: v3(h[0], h[1], h[2]), mass: 50, breakSpeed: 4, value: 50, boost: 0.02, material: 'wood', topple: false, whole: 1, push: r.breakSpeed ?? 4, bits: [], tints: [], shape: 'box', reflect: false, ...r,
};
(PROP_LIGHTS as Record<string, NonNullable<(typeof PROP_LIGHTS)['lamp']>>).beach_hut ??= [{ x: 0, y: 2.5, z: -1.7, color: 0xffc27a, intensity: 0.45, radius: 5.5, halo: 0.7 }];
(PROP_LIGHTS as Record<string, NonNullable<(typeof PROP_LIGHTS)['lamp']>>).bonfire ??= [{ x: 0, y: 1.3, z: 0, color: 0xff8a34, intensity: 1.35, radius: 13, halo: 1.8, mode: 'flicker' }];
