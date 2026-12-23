/** The bend sign that points left. Its mesh is the right-pointing one in a mirror (src/render/assets.ts makes it when the pack is read). */
import { PROPS } from './propdefs';
PROPS.sign_arrow_l ??= { ...PROPS.sign_arrow, id: 'sign_arrow_l', type: 'sign_arrow_l', mesh: 'p_sign_arrow_l', pieces: [] };
