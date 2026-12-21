/**
 * SKYLINE: everything beyond the drivable area. Cheap towers with lit windows in a ring of sectors (one mesh each),
 * dark ground, street lights that shrink into the haze, a bridge of lights across the harbour. No colliders.
 */
import type { Rng } from '../../core/rng';
import { inset, mat, rectAt, roundCorners, withMat, type P2, type WorldBuilder } from '../builder';
import { type Kit } from './kit';
import { Look, Neon, Skin, Tube, type SkinId } from './looks';

const SECTORS = 6;
export function buildSkyline(b: WorldBuilder, kit: Kit, r: Rng, inner = { minX: -262, maxX: 268, minZ: -250, maxZ: 262 }): void {
  const pal: [number, number][] = [[0x2e3f6c, 0x5270b0], [0x3c3464, 0x7a5cb0], [0x26465e, 0x3f8ca0], [0x54425c, 0xa87a80], [0x40486a, 0x7c86b8]], cell = 52, items: { x: number; z: number; d: number; s: number }[] = [];
  for (let x = -820; x <= 820; x += cell) for (let z = -820; z <= 820; z += cell) {
    const px = x + r.range(-13, 13), pz = z + r.range(-13, 13); if (px > inner.minX - 14 && px < inner.maxX + 14 && pz > inner.minZ - 14 && pz < inner.maxZ + 14) continue; const d = Math.hypot(px, pz); if (d > 830) continue;
    if (px > 330 && pz > 170) continue; // the harbour
    if (Math.abs(pz - 225 - 0.00012 * (px + 74) ** 2) < 40) continue; // the motorway runs on
    if (r.chance(d > 500 ? 0.42 : 0.18)) continue; items.push({ x: px, z: pz, d, s: Math.floor(((Math.atan2(pz, px) + Math.PI) / (Math.PI * 2)) * SECTORS) % SECTORS });
  }
  for (let s = 0; s < SECTORS; s++) b.group(s, () => {
    for (const t of items) {
      if (t.s !== s) continue; const near = t.d < 420, w = r.range(20, near ? 34 : 40), d = r.range(18, 34), peak = r.chance(0.2), h = peak ? r.range(120, 215) : near ? r.range(28, 95) : r.range(45, 135), head = r.chance(0.7) ? 0 : r.range(-0.5, 0.5), sk = r.pick(['office', 'glass', 'glass', 'deco', 'ribbon'] as SkinId[]), [c, c2] = r.pick(pal), skin = Skin[sk](c, c2, r.range(0.4, 0.85), r.int(0, 250));
      let f: P2[] = rectAt(t.x, t.z, w, d, head); if (peak && r.chance(0.4)) f = roundCorners(f, 5, 1); const bay = sk === 'ribbon' ? 6 : 3;
      if (h > 90 && r.chance(0.6)) { const k = r.range(0.45, 0.7) * h; b.extrude(f, -0.5, k, skin, { top: Look.roof, bay }); if (r.chance(0.5)) b.neonBand(f, k + 0.3, Tube[r.pick(['cyan', 'magenta', 'violet', 'sodium'] as const)], 0.8, 0.2); f = inset(f, 4); b.extrude(f, k, h, skin, { top: Look.roof, bay }); }
      else b.extrude(f, -0.5, h, skin, { top: Look.roof, bay });
      if (peak || r.chance(0.22)) { const tube = Tube[r.pick(['cyan', 'magenta', 'violet', 'red', 'blue', 'sodium', 'white'] as const)]; b.neonBand(f, h - 0.2, tube, 1, 0.2); if (r.chance(0.35)) for (const q of f) b.beam(q[0], h * 0.35, q[1], q[0], h, q[1], 0.7, tube); if (r.chance(0.3)) { b.neonBand(f, h - 5, tube, 0.7, 0.2); b.neonBand(f, h - 10, tube, 0.7, 0.2); } }
      if (peak) { const k = r.range(12, 40); b.beam(t.x, h, t.z, t.x, h + k, t.z, 1, Look.metalDark); b.lamp({ x: t.x, y: h + k + 1, z: t.z, color: Neon.red, intensity: 0.2, radius: 1, halo: 9, mode: 'blink', phase: r.next() }); }
    }
  });
  b.group(20, () => {
    // ground far below the haze, darker than the streets
    const m = withMat(Look.farGround, {}), R = 1500, y = -0.35, I = inner; for (const [x0, z0, x1, z1] of [[-R, -R, R, I.minZ + 60], [-R, I.maxZ - 15, R, R], [-R, I.minZ + 60, I.minX + 15, I.maxZ - 15], [I.maxX - 15, I.minZ + 60, R, I.maxZ - 15]]) b.quad({ x: x0, y, z: z1 }, { x: x1, y, z: z1 }, { x: x1, y, z: z0 }, { x: x0, y, z: z0 }, m);
    // harbour water with the bridge over it
    b.quad({ x: 330, y: 0, z: 1200 }, { x: 1300, y: 0, z: 1200 }, { x: 1300, y: 0, z: 175 }, { x: 330, y: 0, z: 175 }, mat(0x123048, { kind: 12, gloss: 1, variant: 'terrain' }));
    bridge(b, 350, 420, 860, 300);
    // the motorway on both sides
    for (const [x0, x1] of [[-820, -250], [254, 700]]) { const n = 12, Z = (x: number) => 225 + 0.00012 * (x + 74) ** 2; for (let i = 0; i < n; i++) { const a = x0 + ((x1 - x0) * i) / n, c = x0 + ((x1 - x0) * (i + 1)) / n; b.beam(a, 8, Z(a), c, 8, Z(c), 18, Look.deckSide, 1.4); b.beam(a, 8.4, Z(a) - 9.1, c, 8.4, Z(c) - 9.1, 0.4, Tube.magenta); b.box(a, -0.5, Z(a), 2, 8, 2, Look.deckSide, { skipTop: true }); for (const s of [-1, 1]) { const q = (a + c) / 2 + s * 9; b.beam(q, 8.6, Z(q) + s * 8, q, 16.4, Z(q) + s * 8, 0.3, Look.metalDark); b.lamp({ x: q, y: 16.4, z: Z(q) + s * 6, color: Neon.sodium, intensity: 0.8, radius: 2, halo: 4.6 }); } } }
  });
  // street lights of the city beyond, in lines that lead away
  for (const [x, z, dx, dz] of [[-300, -300, -30, -6], [-300, -200, -28, 4], [-330, 120, -30, 3], [300, -280, 27, -12], [300, -170, 30, -2], [-120, -290, -4, -30], [130, -290, 7, -30], [-160, 300, -6, 30], [120, 300, 3, 30]]) for (let i = 0; i < 13; i++) b.lamps.push({ x: x + dx * i, y: 8.5, z: z + dz * i, color: Neon.sodium, intensity: 0.8, radius: 2, halo: 4.4 });
}
function bridge(b: WorldBuilder, x0: number, z0: number, x1: number, z1: number): void {
  const n = 30, L = Math.hypot(x1 - x0, z1 - z0), P = (t: number) => [x0 + (x1 - x0) * t, z0 + (z1 - z0) * t], deckY = 26, H = 104, T = [0.24, 0.76], m = Look.metalDark, sag = (t: number): number => { const f = (a: number, c: number, ya: number, yc: number, low: number) => { const u = (t - a) / (c - a); return ya + (yc - ya) * u - 4 * u * (1 - u) * low; }; return t < T[0] ? f(0, T[0], deckY, H, 12) : t < T[1] ? f(T[0], T[1], H, H, H - deckY - 7) : f(T[1], 1, H, deckY, 12); };
  b.beam(x0, deckY, z0, x1, deckY, z1, 16, m, 3); b.beam(x0, deckY + 1.8, z0 - 7, x1, deckY + 1.8, z1 - 7, 0.5, Tube.cyan);
  const nx = -(z1 - z0) / L, nz = (x1 - x0) / L; for (const t of T) { const [x, z] = P(t); for (const s of [-8, 8]) { b.beam(x + nx * s, -2, z + nz * s, x + nx * s, H + 4, z + nz * s, 4, m); b.beam(x + nx * s * 1.3, deckY + 6, z + nz * s * 1.3, x + nx * s * 1.3, H + 4, z + nz * s * 1.3, 0.7, Tube.sodium); b.lamps.push({ x: x + nx * s, y: H + 8, z: z + nz * s, color: Neon.red, intensity: 0.4, radius: 1, halo: 11, mode: 'blink', phase: t }); } for (const y of [deckY + 30, H]) b.beam(x + nx * 8, y, z + nz * 8, x - nx * 8, y, z - nz * 8, 3, m); }
  for (const s of [-8, 8]) for (let i = 0; i < n; i++) { const a = i / n, c = (i + 1) / n, [ax, az] = P(a), [cx, cz] = P(c); b.beam(ax + nx * s, sag(a), az + nz * s, cx + nx * s, sag(c), cz + nz * s, 0.9, m); if (s > 0) b.lamps.push({ x: ax + nx * s, y: sag(a) + 1, z: az + nz * s, color: i % 2 ? Neon.warm : Neon.cyan, intensity: 0.5, radius: 1, halo: 5.5 }); if (i % 2) b.beam(ax + nx * s, deckY, az + nz * s, ax + nx * s, sag(a), az + nz * s, 0.3, m); }
  for (let i = 0; i < 26; i++) { const [x, z] = P((i + 0.5) / 26); b.lamps.push({ x, y: deckY + 9, z, color: Neon.sodium, intensity: 0.7, radius: 1, halo: 4.8 }); }
}
