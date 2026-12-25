/** Breakable things of the docks and rail yards: a roller door that bursts, a forklift, and railway wagons. Models are in public/assets/map_rustwater.bin. */
import { v3 } from '../core/math';
import { PROPS, type PropInfo } from './propdefs';

const add = (p: Pick<PropInfo, 'id' | 'half' | 'mass' | 'breakSpeed' | 'value' | 'boost' | 'material'> & Partial<PropInfo>): void => { PROPS[p.id] = { type: p.id, mesh: `p_${p.id}`, pieces: [], topple: false, whole: 1, push: p.breakSpeed, bits: [], tints: [], shape: 'box', reflect: false, cullDist: 240, ...p }; };
// half width stays under props.ts REACH (2.5 m), so three panels make one 12.6 m door
add({ id: 'roller_door', half: v3(2.05, 2.9, 0.09), mass: 85, breakSpeed: 4.5, value: 120, boost: 0.035, material: 'metal', effect: 'sparks', bits: [['d_metal', 2]], tints: [0x6f7c84, 0x7c4a34, 0x2f6a66, 0x8a7a4a] });
add({ id: 'forklift', half: v3(0.68, 1.12, 1.35), mass: 900, breakSpeed: 12, value: 340, boost: 0.07, material: 'metal', effect: 'sparks', push: 5, bits: [['d_metal', 2], ['d_wheel', 2]], tints: [0xc58a1c, 0xb8501f, 0x3f6f5a], reflect: true });
// wagons: at walking pace they are a wall, from about 30 mph they go over. The tank bursts (it is only water: a jet for eight seconds, props.ts), the hopper loses its load. Lying about for a while they are in everybody's way
add({ id: 'wagon_tank', mesh: 'rw_wagon_tank', half: v3(6.7, 2.45, 1.42), mass: 4200, breakSpeed: 13, value: 1200, boost: 0.2, material: 'metal', effect: 'hydrant', bits: [['d_metal', 5], ['d_pipe', 2]], reflect: true, cullDist: 620 });
add({ id: 'wagon_hopper', mesh: 'rw_wagon_hopper', half: v3(6.7, 2.2, 1.42), mass: 4600, breakSpeed: 14, value: 900, boost: 0.16, material: 'metal', effect: 'sparks', bits: [['d_metal', 4], ['d_chunk', 6]], reflect: true, cullDist: 620 });
