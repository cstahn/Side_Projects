/**
 * RUSTWATER, one last look at the lamps. Masts, wall lamps, shed doors and cranes each light their own pool; where four pools meet, a red car used to come out pink.
 * The lamp map adds them all up, and the paint mirrors it with roughly the third power, so the sum decides and not the single lamp.
 */
import { Color } from 'three';
import type { WorldBuilder } from '../builder';

/** Most light a place may get from all lamps together, red, green and blue. Green and blue are what bleaches: one street lamp gives 1.6, 0.5, 0.1. */
export const MOST = [1.45, 0.8, 0.9] as const;
const CELL = 2;
/** Sum of the lamps on a grid over a rectangle. */
export function lampField(b: WorldBuilder, box: { minX: number; maxX: number; minZ: number; maxZ: number }): { w: number; h: number; f: Float32Array; each(i: number, see: (cell: number, share: number) => void): void; rgb: number[][] } {
  const w = Math.ceil((box.maxX - box.minX) / CELL), h = Math.ceil((box.maxZ - box.minZ) / CELL), f = new Float32Array(w * h * 3), c = new Color(), rgb = b.lamps.map((l) => { c.set(l.color); return [c.r, c.g, c.b]; });
  const each = (n: number, see: (cell: number, share: number) => void): void => { // the same falloff as Gfx.setLamps
    const l = b.lamps[n], r = l.radius, k = l.intensity * (l.mode === 'blink' ? 0.5 : 1); for (let j = Math.max(0, Math.floor((l.z - r - box.minZ) / CELL)); j < Math.min(h, (l.z + r - box.minZ) / CELL); j++) for (let i = Math.max(0, Math.floor((l.x - r - box.minX) / CELL)); i < Math.min(w, (l.x + r - box.minX) / CELL); i++) { const dx = box.minX + (i + 0.5) * CELL - l.x, dz = box.minZ + (j + 0.5) * CELL - l.z, q = (dx * dx + dz * dz) / (r * r); if (q < 1) see((j * w + i) * 3, ((1 - q) * (1 - q) * k) / (1 + 2.2 * q)); }
  };
  for (let n = 0; n < b.lamps.length; n++) each(n, (o, a) => { for (let k = 0; k < 3; k++) f[o + k] += rgb[n][k] * a; }); return { w, h, f, each, rgb };
}
/** Turns our own lamps (from index `from` on) down until no place where a car can stand gets more than MOST. Lamps that stand alone, or only light water, keep their strength. */
export function calm(b: WorldBuilder, from: number, box: { minX: number; maxX: number; minZ: number; maxZ: number }, dry: (x: number, z: number) => boolean): void {
  let mask: Uint8Array | null = null;
  for (let round = 0; round < 14; round++) {
    const F = lampField(b, box); if (!mask) { mask = new Uint8Array(F.w * F.h); for (let j = 0; j < F.h; j++) for (let i = 0; i < F.w; i++) mask[j * F.w + i] = dry(box.minX + (i + 0.5) * CELL, box.minZ + (j + 0.5) * CELL) ? 1 : 0; }
    let worst = 1; const M = mask, turn = new Float32Array(b.lamps.length).fill(1); // whoever gives most of a bright spot gives up most: the wide, weak light of the masts stays
    for (let n = from; n < b.lamps.length; n++) F.each(n, (o, a) => { if (!M[o / 3]) return; for (let k = 0; k < 3; k++) { const s = F.f[o + k]; if (s <= MOST[k]) continue; const mine = (F.rgb[n][k] * a) / s; if (mine < 0.06) continue; worst = Math.max(worst, s / MOST[k]); turn[n] = Math.min(turn[n], (s / MOST[k]) ** (-1.15 * mine)); } });
    for (let n = from; n < b.lamps.length; n++) b.lamps[n].intensity *= turn[n]; if (worst < 1.04) break;
  }
}
