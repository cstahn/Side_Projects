/** The one prop type that only Redrock has. Model: tools/blender/map_redrock.py (p_cactus, p_cactus_lo, p_cactus_k0..3). */
import { PROPS } from './propdefs';
PROPS.cactus ??= { id: 'cactus', type: 'cactus', mesh: 'p_cactus', pieces: [], half: { x: .42, y: 1.9, z: .42 }, mass: 240, breakSpeed: 6, value: 140, boost: .04, material: 'plant', effect: 'leaves', cullDist: 260, topple: false, whole: 1.25, push: 6, bits: [], tints: [], shape: 'cyl', reflect: false };
