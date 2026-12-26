/**
 * The breakable gate that marks every GATE collectible: double doors between striped posts under a lit sign that says PULL.
 * 4.4 m wide; put two or three side by side. Model: tools/blender/map_glasshouse.py (p_gate in map_glasshouse.bin). Any district may use it:
 * the type contains 'gate', so smashing it counts as finding the gate (src/tasks/collect.ts).
 */
import { v3 } from '../core/math';
import { PROPS, PROP_LIGHTS } from './propdefs';

PROPS.gate ??= { id: 'gate', type: 'gate', mesh: 'p_gate', pieces: [], half: v3(2.2, 1.65, 0.12), mass: 95, breakSpeed: 4, value: 260, boost: 0.07, material: 'metal', effect: 'sparks', cullDist: 340, windTopple: 0.95, topple: false, whole: 1, push: 4, bits: [['d_metal', 2]], tints: [], shape: 'box', reflect: true };
(PROP_LIGHTS as Record<string, NonNullable<(typeof PROP_LIGHTS)['lamp']>>).gate ??= [{ x: 0, y: 2.9, z: -0.9, color: 0x8dff4a, intensity: 0.8, radius: 8, halo: 1.6 }, { x: 0, y: 2.9, z: 0.9, color: 0x8dff4a, intensity: 0.8, radius: 8, halo: 0 }];
/** Where the gates of a find stand side by side: offsets across the way for an opening of `width` metres. */
export const gateRow = (width: number): number[] => { const n = Math.max(1, Math.round(width / 4.5)); return Array.from({ length: n }, (_, i) => (i - (n - 1) / 2) * 4.5); };
