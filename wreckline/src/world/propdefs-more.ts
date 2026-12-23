/**
 * Breakable things that several districts share. Models: tools/blender/map_more.py ('p_<id>' in map_more.bin).
 *   pier_rail    4.5 m of white railing with two bulbs: goes to pieces, the car does not even slow down
 *   end_t .. d   the letters of THE END, each on its own mast, 10 m high: they go over like street lamps       end_board   MIND THE SEA
 *   brickwall    2.6 m of wall in front of a secret place (secrets.ts): bricks, a crack and a chalk arrow
 *   stringpole   the pole that carries strings of lights: tint brown on the dirt tracks, white on the beach     tarpcar     a car under a cover
 */
import { v3 } from '../core/math';
import { PROPS, type PropInfo } from './propdefs';

const add = (id: string, o: Pick<PropInfo, 'half' | 'mass' | 'breakSpeed' | 'value' | 'boost' | 'material'> & Partial<PropInfo>): void => { PROPS[id] ??= { id, type: id, mesh: 'p_' + id, pieces: [], topple: false, whole: 1, push: o.breakSpeed, bits: [], tints: [], shape: 'box', reflect: false, cullDist: 240, ...o }; };
add('pier_rail', { half: v3(2.25, 0.65, 0.09), mass: 36, breakSpeed: 2.2, value: 60, boost: 0.025, material: 'wood', effect: 'sparks', bits: [['d_plank', 1]], cullDist: 260 });
for (const c of 'thend') add('end_' + c, { half: v3(0.16, 4.9, 0.2), mass: 90, breakSpeed: 4, value: 250, boost: 0.06, material: 'metal', effect: 'sparks', topple: true, cullDist: 620, reflect: true });
add('end_board', { half: v3(2.3, 1.75, 0.12), mass: 45, breakSpeed: 3, value: 300, boost: 0.08, material: 'wood', effect: 'sparks', bits: [['d_plank', 3]], cullDist: 420 });
add('stringpole', { half: v3(0.11, 3.2, 0.11), mass: 40, breakSpeed: 2.6, value: 90, boost: 0.03, material: 'wood', effect: 'sparks', topple: true, bits: [['d_plank', 1]], tints: [0x86603e], cullDist: 340 });
add('tarpcar', { half: v3(0.9, 0.72, 2.0), mass: 300, breakSpeed: 7, push: 4, value: 320, boost: 0.07, material: 'metal', effect: 'sparks', bits: [['d_glass', 4], ['d_metal', 1]], tints: [0x5a86c0, 0xc8553d, 0x4fa089, 0xd9a441, 0x8a6ab0, 0xb8b2c4], cullDist: 260 });
add('brickwall', { half: v3(1.3, 1.7, 0.17), mass: 150, breakSpeed: 5.5, push: 3, value: 220, boost: 0.06, material: 'concrete', bits: [['d_chunk', 4]], cullDist: 260 });
