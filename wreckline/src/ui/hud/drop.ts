/**
 * The big thing ahead that could come down if there were enough charges (the pink ones in the dash): the same rule as the pink button (world/setpieces.ts choose()), only the price is not paid yet.
 * Then the button is there all the same, grey, and says what is missing. Never a sign without a button and without a reason.
 */
import { Layer, type Game } from '../../core/contracts';
import type { SetPieceInfo } from '../../core/types';

export function tooDear(g: Game): SetPieceInfo | null {
  const v = g.vehicles.player, have = g.score.mayhem; if (!g.playing || !v || v.wrecked || v.speed < 3) return null; let best: SetPieceInfo | null = null, bd = 1e9; const near = Math.max(30, v.speed * 2);
  for (const i of g.setpieces.list) {
    if (i.fired || have >= i.cost) continue; const x = i.pos.x - v.pos.x, z = i.pos.z - v.pos.z, d = Math.hypot(x, z); if (d < near || d >= bd || d > Math.max(i.radius, Math.min(230, v.speed * 4.2)) || (x * v.fwd.x + z * v.fwd.z) / d < 0.72) continue;
    const y = i.pos.y + 20 - v.pos.y - 2, l = Math.hypot(d, y); if (g.physics?.ray({ x: v.pos.x, y: v.pos.y + 2, z: v.pos.z }, { x: x / l, y: y / l, z: z / l }, l - 14, Layer.WORLD)) continue; bd = d; best = i;
  }
  return best;
}
