/**
 * SKYLINE: cheap solid towers with lit windows between the finished blocks of Glasshouse and the Wreckline (the ring road).
 * Land, sea, far bridge and rim mountains are in terrain.ts and horizon.ts.
 */
import type { Rng } from '../../core/rng';
import { ccw, inPoly, inset, rectAt, roundCorners, type P2, type WorldBuilder } from '../builder';
import { RING } from './plan';
import { type Kit } from './kit';
import { Look, Neon, Skin, Tube, type SkinId } from './looks';

/** Stays this far inside the ring nodes, so nothing stands on the ring road. */
const CLEAR = 62;
const DISC = inset(ccw(RING.map((n) => [n.x, n.z] as P2)), CLEAR);
export function buildSkyline(b: WorldBuilder, kit: Kit, r: Rng, inner = { minX: -262, maxX: 268, minZ: -250, maxZ: 262 }, /** true = leave this spot open (roads). */ keep?: (x: number, z: number) => boolean): void {
  const pal: [number, number][] = [[0x2e3f6c, 0x5270b0], [0x3c3464, 0x7a5cb0], [0x26465e, 0x3f8ca0], [0x54425c, 0xa87a80], [0x40486a, 0x7c86b8]], cell = 52, items: { x: number; z: number; d: number }[] = [];
  for (let x = -820; x <= 820; x += cell) for (let z = -820; z <= 820; z += cell) {
    const px = x + r.range(-13, 13), pz = z + r.range(-13, 13); if (px > inner.minX - 14 && px < inner.maxX + 14 && pz > inner.minZ - 14 && pz < inner.maxZ + 14) continue; const d = Math.hypot(px, pz); if (!inPoly(DISC, px, pz)) continue;
    if (keep?.(px, pz) || r.chance(0.18)) continue; items.push({ x: px, z: pz, d });
  }
    for (const t of items) {
      const gy = Math.min(0, b.groundY(t.x, t.z)) - 1; b.chunkAt(t.x, t.z); const near = t.d < 420, w = r.range(20, near ? 34 : 40), d = r.range(18, 34), peak = r.chance(0.2), h = peak ? r.range(120, 215) : near ? r.range(28, 95) : r.range(45, 135), head = r.chance(0.7) ? 0 : r.range(-0.5, 0.5), sk = r.pick(['office', 'glass', 'glass', 'deco', 'ribbon'] as SkinId[]), [c, c2] = r.pick(pal), skin = Skin[sk](c, c2, r.range(0.4, 0.85), r.int(0, 250));
      let f: P2[] = rectAt(t.x, t.z, w, d, head); if (peak && r.chance(0.4)) f = roundCorners(f, 5, 1); const bay = sk === 'ribbon' ? 6 : 3;
      b.solidPoly(f, gy, 40, 'wall');
      if (h > 90 && r.chance(0.6)) { const k = r.range(0.45, 0.7) * h; b.extrude(f, gy, k, skin, { top: Look.roof, bay }); if (r.chance(0.5)) b.neonBand(f, k + 0.3, Tube[r.pick(['cyan', 'magenta', 'violet', 'sodium'] as const)], 0.8, 0.2); f = inset(f, 4); b.extrude(f, k, h, skin, { top: Look.roof, bay }); }
      else b.extrude(f, gy, h, skin, { top: Look.roof, bay });
      if (peak || r.chance(0.22)) { const tube = Tube[r.pick(['cyan', 'magenta', 'violet', 'red', 'blue', 'sodium', 'white'] as const)]; b.neonBand(f, h - 0.2, tube, 1, 0.2); if (r.chance(0.35)) for (const q of f) b.beam(q[0], h * 0.35, q[1], q[0], h, q[1], 0.7, tube); if (r.chance(0.3)) { b.neonBand(f, h - 5, tube, 0.7, 0.2); b.neonBand(f, h - 10, tube, 0.7, 0.2); } }
      if (peak) { const k = r.range(12, 40); b.beam(t.x, h, t.z, t.x, h + k, t.z, 1, Look.metalDark); b.lamp({ x: t.x, y: h + k + 1, z: t.z, color: Neon.red, intensity: 0.2, radius: 1, halo: 9, mode: 'blink', phase: r.next() }); }
    }
}
