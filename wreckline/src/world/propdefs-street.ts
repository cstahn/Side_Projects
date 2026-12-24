/**
 * Breakable things of the city streets. Models: tools/blender/map_street.py ('p_<id>' in map_street.bin).
 *   bikes          three hoops of steel tube with three bicycles
 *   scaffold_open   3 m of scaffold without adverts: a row of the ordinary ones would say the same thing four times
 *   parked_sedan, _hatch, _van, _taxi    a car at the kerb: the coarse body of the traffic, lamps off. It is a prop, so it costs nothing until it is hit: then the
 *                                        whole car goes flying, with its glass
 * The bend signs also get their boards from there: arrows that are part of the board do not flicker in the distance.
 */
import { v3 } from '../core/math';
import { PROPS, type PropInfo } from './propdefs';
import './propdefs-night';

const add = (id: string, o: Pick<PropInfo, 'half' | 'mass' | 'breakSpeed' | 'value' | 'boost' | 'material'> & Partial<PropInfo>): void => { PROPS[id] ??= { id, type: id, mesh: 'p_' + id, pieces: [], topple: false, whole: 1, push: o.breakSpeed, bits: [], tints: [], shape: 'box', reflect: false, cullDist: 240, ...o }; };
add('bikes', { half: v3(1.3, 0.5, 0.75), mass: 46, breakSpeed: 3, value: 120, boost: 0.03, material: 'metal', effect: 'sparks', bits: [['d_pipe', 2]], cullDist: 130 });
add('scaffold_open', { half: v3(1.5, 2.2, 0.6), mass: 190, breakSpeed: 5.5, value: 260, boost: 0.05, material: 'metal', bits: [['d_plank', 3], ['d_pipe', 4]], cullDist: 240, tints: [0x34463d, 0x3c454c] });
/** What people really drive: greys, black, white, dark blue and red. */
const COLOURS = [0xc4c7ca, 0x15171a, 0x22355c, 0x741420, 0x4a4d52, 0xe4e4e0, 0x7a7f85, 0x33483a, 0x9a9da0, 0xb7a27c, 0x2c4a4d, 0x1d2126, 0x8a4328, 0xe4e4e0];
const car = (id: string, x: number, y: number, z: number, mass: number, value: number, tints: number[]): void => add('parked_' + id, { half: v3(x, y, z), mass, breakSpeed: 6.5, push: 3, value, boost: 0.08, material: 'metal', effect: 'sparks', bits: [['d_glass', 6], ['d_metal', 3]], tints, cullDist: 280, reflect: true });
car('sedan', 0.93, 0.74, 2.18, 520, 420, COLOURS); car('hatch', 0.86, 0.8, 1.76, 430, 380, COLOURS); car('van', 0.98, 1.08, 2.45, 680, 480, [0xe6e6e2, 0xd6d7d6, 0x2b4a68, 0x8f4527, 0x3a3e42]); car('taxi', 0.93, 0.78, 2.18, 520, 420, [0xf0a818]);
/** All parked cars, for whoever wants to count or avoid them. */
export const isParked = (type: string): boolean => type.startsWith('parked_');

for (const [id, mesh] of [['sign_arrow', 'p_sign_arrow_flat'], ['sign_arrow_l', 'p_sign_arrow_l_flat']] as const) { PROPS[id].mesh = mesh; PROPS[id].pieces = []; }
