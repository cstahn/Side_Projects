/** The plants people see everywhere (props tree, palm, bush, pine_*) are drawn with the models of map_nature.bin: photographed leaves, real bark (tools/blender/map_nature.py). Size, mass and collider stay what they were. */
import { PROPS } from './propdefs';
import './propdefs-wilds';

for (const [id, mesh] of [['tree', 'na_tree'], ['palm', 'na_palm'], ['bush', 'na_bush'], ['pine_a', 'na_pine_a'], ['pine_b', 'na_pine_b'], ['pine_c', 'na_pine_c']] as const) if (PROPS[id]) { PROPS[id].mesh = mesh; PROPS[id].pieces = []; }
