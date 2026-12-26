import type { Game } from '../../core/contracts';
import type { V3 } from '../../core/types';

/** World point to CSS pixels with plain numbers (no three.js objects, nothing allocated). `behind` is true when it is not in front of the camera. */
export const scr = { x: 0, y: 0, depth: 0, behind: false };
export function project(g: Game, p: V3, w: number, h: number, lift = 0): typeof scr {
  const c = g.gfx.camera, m = c.matrixWorldInverse.elements, q = c.projectionMatrix.elements, py = p.y + lift;
  const x = m[0] * p.x + m[4] * py + m[8] * p.z + m[12], y = m[1] * p.x + m[5] * py + m[9] * p.z + m[13], z = m[2] * p.x + m[6] * py + m[10] * p.z + m[14];
  const d = -z, k = d > 0.1 ? d : 0.1;
  scr.depth = d; scr.behind = d < 0.5;
  scr.x = (0.5 + (0.5 * (q[0] * x + q[8] * z)) / k) * w;
  scr.y = (0.5 - (0.5 * (q[5] * y + q[9] * z)) / k) * h;
  return scr;
}
