/**
 * THE END OF THE MAP. West and south the sea ends the world; north and east a wall of rock does: a cliff no car climbs, with fences, lamps and
 * notices in front of it. Whoever still gets out (moon boots, a very good crash) reads a line and is put back, see World.fixedUpdate.
 * The line runs from the north-west shore round to the south-east shore, land side on its right. Keep it 45 m away from every road.
 */
import type { V3 } from '../../core/types';
import type { Rng } from '../../core/rng';
import { headingOf } from '../../core/math';
import { mat, withMat, type WorldBuilder } from '../builder';
import { along, lengthOf } from '../roads';
import type { Terrain } from '../terrain';
import '../propdefs-wilds';
import { put } from './furniture';
import type { Kit } from './kit';
import { Look, Neon, Tube } from './looks';
import { SEA_Y } from './plan';

const LINE: readonly V3[] = [[-1012, -210], [-1010, -330], [-1024, -450], [-1002, -600], [-1016, -740], [-972, -846], [-880, -902], [-740, -914], [-600, -902], [-450, -888], [-250, -902], [0, -880], [250, -898], [500, -880], [700, -892], [880, -876], [984, -824], [1020, -700], [1004, -560], [1022, -400], [1008, -250], [1024, -100], [1030, 60], [1018, 200], [1004, 330], [1016, 460], [1000, 600], [1012, 720], [1002, 830], [1016, 945]].map(([x, z]) => ({ x, y: 0, z }));
const L = lengthOf(LINE), sm = (a: number, b: number, x: number): number => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const wob = (x: number, z: number): number => Math.sin(x * 0.047 + z * 0.031) * 0.6 + Math.sin(x * 0.113 - z * 0.097 + 1.3) * 0.4;
/** Metres outside the line, negative inside. Only exact within about 150 m of it. */
export function edgeOut(x: number, z: number): number {
  let d = Infinity, side = -1; for (let i = 0; i + 1 < LINE.length; i++) { const a = LINE[i], b = LINE[i + 1], dx = b.x - a.x, dz = b.z - a.z, t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz))), e = Math.hypot(x - a.x - dx * t, z - a.z - dz * t); if (e < d) { d = e; side = dx * (z - a.z) - dz * (x - a.x) < 0 ? 1 : -1; } }
  return d * side;
}
/** Where the point is beyond the end of the world: over the cliff, or off the grid. The open sea does not count. */
export const beyond = (x: number, z: number): boolean => { const out = Math.abs(x) > 900 || z < -800 ? edgeOut(x, z) : -1; return out > 22 && (z < -250 || x > 0); };
export function edgeLand(t: Terrain): void {
  // foot, face, shoulder, back: the face is steeper than any tyre holds
  const cliff = (x: number, z: number, y: number): number => { const d = edgeOut(x, z) + 6 * wob(x, z); if (d <= 0) return y; const k = 1 + 0.22 * wob(x * 1.7 + 40, z * 1.7), g = Math.max(y, SEA_Y - 5); return g + k * (24 * sm(0, 8, d) + 12 * sm(16, 34, d) + 18 * sm(48, 110, d)); };
  for (const r of [{ minX: -1120, maxX: -940, minZ: -900, maxZ: -200 }, { minX: -1120, maxX: 1120, minZ: -1120, maxZ: -800 }, { minX: 960, maxX: 1120, minZ: -796, maxZ: 960 }]) t.shape(r.minX < -1000 && r.maxX < 0 ? (x, z, y) => (z >= -800 ? cliff(x, z, y) : y) : cliff, r);
}

/** What the notices say. Two short lines each. */
const SAY: [string, string][] = [['END OF THE MAP', 'EVEN WE STOPPED'], ['ROCK', 'NOT A RAMP'], ['NOTHING BEHIND IT', 'WE CHECKED TWICE'], ['TURN ROUND', 'THE CITY MISSES YOU'], ['SCENERY ONLY', 'DO NOT LEAN'], ['BUDGET ENDS HERE', 'SORRY'], ['BEYOND HERE', 'ONLY FOG'], ['LAST FENCE', 'BE KIND TO IT'], ['WRONG WAY', 'IN EVERY SENSE'], ['MIND THE WORLD', 'IT STOPS']];
const DULL = withMat(Look.wood, { col: 0x4a3a34, col2: 0x2c2426 }), TIN = mat(0x35304a, { gloss: 0.25 });
export function edgeBuild(b: WorldBuilder, kit: Kit, r: Rng): void {
  let n = 0; const at = (s: number, inn: number): { x: number; y: number; z: number; h: number } => { const { p, d } = along(LINE, s), l = Math.hypot(d.x, d.z) || 1, x = p.x - (d.z / l) * inn, z = p.z + (d.x / l) * inn; return { x, z, y: b.groundY(x, z), h: headingOf(-d.z, d.x) }; }; // h looks inward
  for (let s = 70; s < L - 60; s += 196) {
    const q = at(s, 17), dry = q.y > SEA_Y + 1.5; if (!dry || !b.isClear(q.x, q.z, 4)) continue; const say = SAY[n++ % SAY.length], w = Math.max(say[0].length * 0.86, say[1].length * 0.62) + 1.4;
    b.at(q.x, q.y, q.z, q.h, () => { b.whole(() => { for (const x of [-w * 0.36, w * 0.36]) b.box(x, -0.8, 0.12, 0.26, 5.6, 0.26, DULL, { solid: 'wood' }); }); b.box(0, 1.9, 0, w, 2.7, 0.18, TIN, { bottom: true, bevel: 0.08 }); kit.letters(say[0], 0, 3.35, -0.2, 0, 0.95, n % 2 ? Tube.amber : Tube.cyan, { thick: 0.11 }); kit.letters(say[1], 0, 2.3, -0.2, 0, 0.68, Tube.warm, { thick: 0.085 }); b.lamp({ x: 0, y: 4, z: -4, color: 0xffc890, intensity: 1.1, radius: 18, halo: 0 }); });
    // a fence to both sides, and lamps that wash the rock behind it
    for (const k of [-1, 1]) { for (let i = 0; i < 4; i++) { const f = at(s + k * (w / 2 + 2 + i * 2.6), 16.5 + r.range(-0.3, 0.3)); put(b, 'fence_wood', f.x, f.z, f.h + r.range(-0.08, 0.08)); } const e = at(s + k * 24, 9), c = at(s + k * 24, 13); put(b, 'oldlamp', c.x, c.z, c.h); b.chunkAt(e.x, e.z); b.lamp({ x: e.x, y: e.y + 9, z: e.z, color: n % 2 ? 0x8ea6e8 : 0xffb070, intensity: 0.9, radius: 26, halo: 0 }); }
    void Neon;
  }
  // boulders at the foot
  for (let s = 20; s < L - 30; s += r.range(24, 46)) { const q = at(s, r.range(5, 12)); if (q.y < SEA_Y + 1) continue; const k = r.range(1.4, 3.4); b.model(r.chance(0.5) ? 'ri_rock_a' : 'ri_rock_b', q.x, q.y - 0.3 * k, q.z, r.range(0, 6), { scale: k }); b.solid(q.x, q.y + 0.3 * k, q.z, 1.1 * k, 0.9 * k, 0.9 * k, 'wall'); }
}
