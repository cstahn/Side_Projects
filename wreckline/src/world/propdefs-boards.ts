/**
 * The small boards one can drive through: as big, as heavy and worth as much as billboard_small (propdefs.ts), but with other pictures. Models: board() and trail_board() in tools/blender/props.py.
 *   billboard_small, _b .. _h     steel boards beside roads, one per photograph of the picture atlas
 *   billboard_trail_a .. _d       planks painted by hand, beside dirt tracks and on the beach: no adverts out there
 * Builders only ever ask for a billboard_small; hangBoards() (districts/adverts.ts) decides which one it is when the whole map stands.
 */
import { PROPS } from './propdefs';

/** Type of the board -> its photograph (number in Pics.billboards). */
export const BOARDS: readonly (readonly [string, number])[] = [['billboard_small', 2], ['billboard_b', 4], ['billboard_c', 3], ['billboard_d', 7], ['billboard_e', 6], ['billboard_f', 5], ['billboard_g', 0], ['billboard_h', 1]];
export const TRAILS = ['billboard_trail_a', 'billboard_trail_b', 'billboard_trail_c', 'billboard_trail_d'] as const;
for (const id of [...BOARDS.slice(1).map((q) => q[0]), ...TRAILS]) PROPS[id] ??= { ...PROPS.billboard_small, id, type: id, mesh: 'p_' + id, pieces: [], ...(id.includes('trail') ? { material: 'wood' as const, bits: [['d_plank', 3]] as const } : {}) };
