/** Two breakable things only the docks have: a roller door that bursts, and a forklift. Models are in public/assets/map_rustwater.bin. */
import { v3 } from '../core/math';
import { PROPS, type PropInfo } from './propdefs';

const add = (p: Pick<PropInfo, 'id' | 'half' | 'mass' | 'breakSpeed' | 'value' | 'boost' | 'material'> & Partial<PropInfo>): void => { PROPS[p.id] = { type: p.id, mesh: `p_${p.id}`, pieces: [], topple: false, whole: 1, push: p.breakSpeed, bits: [], tints: [], shape: 'box', reflect: false, cullDist: 240, ...p }; };
// half width stays under props.ts REACH (2.5 m), so three panels make one 12.6 m door
add({ id: 'roller_door', half: v3(2.05, 2.9, 0.09), mass: 85, breakSpeed: 4.5, value: 120, boost: 0.035, material: 'metal', effect: 'sparks', bits: [['d_metal', 2]], tints: [0x6f7c84, 0x7c4a34, 0x2f6a66, 0x8a7a4a] });
add({ id: 'forklift', half: v3(0.68, 1.12, 1.35), mass: 900, breakSpeed: 12, value: 340, boost: 0.07, material: 'metal', effect: 'sparks', push: 5, bits: [['d_metal', 2], ['d_wheel', 2]], tints: [0xffb01f, 0xff6a2a, 0x3fae7a], reflect: true });
