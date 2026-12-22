/** Breakable things of the open country. Models: tools/blender/map_wilds.py ('p_<id>' in map_wilds.bin). */
import { v3 } from '../core/math';
import { PROP_LIGHTS, PROPS, type PropInfo } from './propdefs';

const add = (id: string, o: Omit<PropInfo, 'id' | 'type' | 'mesh' | 'pieces' | 'shape' | 'reflect'>): void => { PROPS[id] ??= { id, type: id, mesh: 'p_' + id, pieces: [], shape: 'box', reflect: false, ...o }; };
add('haybale', { half: v3(0.65, 0.74, 0.74), mass: 70, breakSpeed: 5, value: 60, boost: 0.03, material: 'plant', cullDist: 260, topple: false, whole: 1.7, push: 2.4, bits: [], tints: [0xffffff, 0xf2e2bc, 0xffe9b0] });
add('scarecrow', { half: v3(0.42, 1.25, 0.24), mass: 30, breakSpeed: 3, value: 180, boost: 0.06, material: 'fabric', effect: 'papers', cullDist: 240, topple: true, whole: 1.4, push: 3, bits: [['d_plank', 1]], tints: [] });
add('caravan', { half: v3(1.05, 1.25, 2.45), mass: 300, breakSpeed: 7, value: 900, boost: 0.14, material: 'wood', effect: 'sparks', cullDist: 320, topple: false, whole: 1, push: 7, bits: [['d_plank', 4], ['d_glass', 4], ['d_can', 5]], tints: [] });
add('wreck', { half: v3(0.86, 0.65, 2.15), mass: 330, breakSpeed: 9, value: 350, boost: 0.07, material: 'metal', effect: 'sparks', cullDist: 260, topple: false, whole: 1.6, push: 4.5, bits: [['d_metal', 3], ['d_wheel', 2]], tints: [] });
add('tractor', { half: v3(1.05, 0.95, 1.5), mass: 420, breakSpeed: 10, value: 600, boost: 0.1, material: 'metal', effect: 'sparks', cullDist: 280, topple: false, whole: 1.4, push: 6, bits: [['d_metal', 3]], tints: [] });
add('tent', { half: v3(1.1, 0.7, 1.5), mass: 12, breakSpeed: 2, value: 120, boost: 0.04, material: 'fabric', cullDist: 240, topple: false, whole: 5, push: 2, bits: [], tints: [] });
add('logpile', { half: v3(1.35, 0.6, 0.62), mass: 160, breakSpeed: 5, value: 110, boost: 0.04, material: 'wood', cullDist: 260, topple: false, whole: 1, push: 4, bits: [['d_plank', 2]], tints: [] });
add('oldbus', { half: v3(1.2, 1.35, 4.7), mass: 650, breakSpeed: 11, value: 1500, boost: 0.2, material: 'metal', effect: 'sparks', cullDist: 360, topple: false, whole: 1, push: 9, bits: [['d_glass', 7], ['d_metal', 3], ['d_wheel', 2]], tints: [] });
// the pines of Reservoir Hill (models in map_ring.bin): they fall over like the street lamps do
for (const [k, h, r] of [['a', 5.4, 0.3], ['b', 3.9, 0.28], ['c', 7, 0.34]] as const) add(`pine_${k}`, { half: v3(r, h, r), mass: 260, breakSpeed: 8, value: 140, boost: 0.04, material: 'plant', effect: 'leaves', cullDist: 760, topple: true, whole: 1, push: 8, bits: [], tints: [] });
for (const k of ['a', 'b', 'c']) PROPS[`pine_${k}`].mesh = `ri_pine_${k}`;
add('oldlamp', { half: v3(0.14, 2.3, 0.14), mass: 45, breakSpeed: 3, value: 90, boost: 0.03, material: 'wood', effect: 'sparks', cullDist: 340, topple: true, whole: 1, push: 3, bits: [['d_plank', 1]], tints: [] });
(PROP_LIGHTS as Record<string, NonNullable<(typeof PROP_LIGHTS)['lamp']>>).oldlamp ??= [{ x: 0, y: 4.2, z: -1.6, color: 0xffb468, intensity: 1.15, radius: 17, halo: 1.8 }];
