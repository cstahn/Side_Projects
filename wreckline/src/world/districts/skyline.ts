/**
 * SKYLINE: cheap solid towers with lit windows between the finished blocks of Glasshouse and the Write-Off (the ring road).
 * Land, sea, far bridge and rim mountains are in terrain.ts and horizon.ts.
 */
import type { Rng } from '../../core/rng';
import { ccw, inPoly, inset, mat, rectAt, roundCorners, type P2, type WorldBuilder } from '../builder';
import { RING } from './plan';
import { darken, lighten, LOUVRE, WALL, type Kit } from './kit';
import { Led, Look, Neon, Skin, type SkinId } from './looks';
import { GAS } from './neon';
import { corners, ledges, roofscape } from './roofscape';

/** Light under the crown of a few of the tall ones, each house in its own colour. */
const CROWNS = [GAS.teal.tube, Led.neutral, GAS.violet.tube, 0xffb060, GAS.magenta.tube, 0x5c98ff].map((c) => mat(c, { kind: 7, glow: 0.34 }));
/** Stays this far inside the ring nodes, so nothing stands on the ring road. */
const CLEAR = 62;
const DISC = inset(ccw(RING.map((n) => [n.x, n.z] as P2)), CLEAR);
export function buildSkyline(b: WorldBuilder, kit: Kit, r: Rng, inner = { minX: -262, maxX: 268, minZ: -250, maxZ: 262 }, /** true = leave this spot open (roads). */ keep?: (x: number, z: number) => boolean): void {
  const cell = 52, items: { x: number; z: number; d: number }[] = [];
  for (let x = -820; x <= 820; x += cell) for (let z = -820; z <= 820; z += cell) {
    const px = x + r.range(-13, 13), pz = z + r.range(-13, 13); if (px > inner.minX - 14 && px < inner.maxX + 14 && pz > inner.minZ - 14 && pz < inner.maxZ + 14) continue; const d = Math.hypot(px, pz); if (!inPoly(DISC, px, pz)) continue;
    if (keep?.(px, pz) || r.chance(0.18)) continue; items.push({ x: px, z: pz, d });
  }
    for (const t of items) {
      const gy = Math.min(0, b.groundY(t.x, t.z)) - 1; b.chunkAt(t.x, t.z); const near = t.d < 420, w = r.range(20, near ? 34 : 40), d = r.range(18, 34), peak = r.chance(0.2), h = peak ? r.range(120, 215) : near ? r.range(28, 95) : r.range(45, 135), head = r.chance(0.7) ? 0 : r.range(-0.5, 0.5), sk0 = r.pick(['office', 'glass', 'glass', 'deco', 'ribbon'] as SkinId[]), k0 = r.next(), sk: SkinId = sk0 === 'glass' && k0 > 0.75 ? 'fins' : sk0, W = WALL[sk], [c, c2] = W[Math.floor(((k0 * 7.7) % 1) * W.length)], skin = Skin[sk](c, c2, r.range(0.4, 0.85) * (sk === 'fins' ? 0.45 : 0.75), r.int(0, 250)), rim = mat(sk === 'office' || sk === 'deco' ? lighten(c, 0.05) : 0x3a3e41, { layer: sk === 'office' || sk === 'deco' ? 34 : 35, m: 4, col2: 0x2a2c2e, gloss: 0.3 });
      let f: P2[] = rectAt(t.x, t.z, w, d, head); if (peak && r.chance(0.4)) f = roundCorners(f, 5, 1); const bay = sk === 'ribbon' ? 6 : 3;
      b.solidPoly(f, gy, 40, 'wall');
      // a step half way up, a parapet or a taller crown, plant on the roof: the outline is all one sees of them. The numbers from r are those of the first version
      const roof = (p: P2[], y: number, o: number): void => b.extrude(inset(p, -o), y - 0.2, y + 1.3, rim, { top: Look.roof });
      const wide = f; let step = 0; if (h > 90 && r.chance(0.6)) { const k = r.range(0.45, 0.7) * h; step = k; b.extrude(f, gy, k, skin, { top: null, bay }); if (r.chance(0.5)) r.next(); roof(f, k, 0.3); f = inset(f, 4); b.extrude(f, k, h, skin, { top: null, bay }); }
      else b.extrude(f, gy, h, skin, { top: null, bay });
      // floors of machines behind louvres, a metal band under and over them: at this distance they give a tower its storeys and its scale. Every fourth ends in a dark top floor under a thin roof
      { const metal = sk !== 'office' && sk !== 'deco', edge = mat(metal ? lighten(c2, 0.25) : darken(c, 0.12), { layer: metal ? 35 : 34, m: 4, col2: 0x2a2c2e, gloss: 0.4 }), ring = (y: number): void => { const g = y < step ? wide : f; b.extrude(inset(g, -0.18), y, y + 3, LOUVRE, { top: null }); for (const e of [y - 0.5, y + 3]) b.extrude(inset(g, -0.4), e, e + 0.5, edge, { top: null }); };
        if (h > 62) for (let y = Math.round((h * (0.4 + 0.2 * ((k0 * 3.1) % 1))) / 3.5) * 3.5, i = 0; y < h - 14 && i < 2; y += 45.5, i++) if (y > gy + 24 && (!step || Math.abs(y + 1.5 - step) > 6)) ring(y); if ((k0 * 23.7) % 1 < 0.45) ring(h - 4.2); }
      roof(f, h, 0.35); { const s = 0.24 + 0.2 * ((k0 * 13.7) % 1), g = inset(f, Math.min(w, d) * s); b.extrude(g, h + 1.3, h + 4.6 + 3 * ((k0 * 5.3) % 1), rim, { top: Look.roof }); if (near && h < 75) roofscape(b, inset(f, 0.4), h + 1.3, true); }
      // a ledge every four to six storeys and closed corners: seen from the ring and from the air a tower is stacked and has edges, and is no box with a picture on it
      { const metal = sk !== 'office' && sk !== 'deco', every = 3.5 * (4 + Math.floor(((k0 * 41.3) % 1) * 3)), post = metal ? mat(darken(c2, 0.1), { layer: 35, m: 4, col2: 0x2a2c2e, gloss: 0.4 }) : rim; if (step) { ledges(b, wide, gy, step, every * 1.5, rim); corners(b, wide, gy, step, post, 0.8); ledges(b, f, step, h, every, rim); corners(b, f, step + 1.3, h, post, 0.8); } else { ledges(b, f, gy, h, every, rim); corners(b, f, gy, h, post, 0.8); } }
      if (peak || r.chance(0.22)) { const lit = r.next() < 0.45; if (lit) b.neonBand(f, h - 0.9, CROWNS[Math.floor(k0 * 997) % CROWNS.length], 0.5, 0.4); if (!r.chance(0.35)) void 0; r.chance(0.3); }
      if (peak) { const k = r.range(12, 40); b.beam(t.x, h, t.z, t.x, h + k, t.z, 1, Look.metalDark); b.lamp({ x: t.x, y: h + k + 1, z: t.z, color: Neon.red, intensity: 0.2, radius: 1, halo: 9, mode: 'blink', phase: r.next() }); }
    }
}
