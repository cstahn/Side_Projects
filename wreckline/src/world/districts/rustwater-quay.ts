/**
 * RUSTWATER, the two long quays on either side of the freighter: what turns three hundred metres of pale concrete into a place of work.
 * A dark driving lane with yellow edges and arrows, crane rails along the water, numbered bays with single boxes and forklifts, a yard gantry you drive
 * under, and puddles. The strips are paint and lie flat; only boxes and gantry legs are solid, and those stand outside the lane.
 */
import { mat, withMat, type Mat, type P2, type WorldBuilder } from '../builder';
import { decal } from '../roads';
import { put } from './furniture';
import { Look, Marks, Tube } from './looks';
import { Y } from './rustwater-layout';
import { FLOODLIGHT, RW } from './rustwater-ground';
import { skid, stain, TONE } from './rustwater-kit';
import { container } from './rustwater-port';
import { onFloor } from './secrets';

const LANE = withMat(RW.oily, { col: 0x4b4a48 }), RAILS = mat(0x7f7a74, { gloss: 0.6, variant: 'road' }), BED = withMat(RW.yard, { col: 0x575450 }), YEL = Look.paintYellow, WHT = Look.paintWhite, WET = mat(0x23231f, { gloss: 0.95 });
const W90 = Math.PI / 2;
/** Flat rectangle on the ground, cut to pieces of 36 m so that each lands in its own chunk. */
function flat(b: WorldBuilder, x0: number, x1: number, z0: number, z1: number, m: Mat, up: number): void { const n = Math.max(1, Math.ceil((x1 - x0) / 36)); for (let i = 0; i < n; i++) { const a = x0 + ((x1 - x0) * i) / n, c = x0 + ((x1 - x0) * (i + 1)) / n; b.chunkAt((a + c) / 2, (z0 + z1) / 2); b.flat([[a, z1], [c, z1], [c, z0], [a, z0]], Y + up, m, { tris: [[0, 1, 2], [0, 2, 3]] }); } }
function frame(b: WorldBuilder, x: number, z: number, w: number, d: number, m: Mat): void { const t = 0.16; for (const s of [-1, 1]) { flat(b, x - w / 2, x + w / 2, z + (s * d) / 2 - t, z + (s * d) / 2 + t, m, 0.02); flat(b, x + (s * w) / 2 - t, x + (s * w) / 2 + t, z - d / 2, z + d / 2, m, 0.02); } }
/** Rain that never left: still water in a dip, damp ground round it that dries off towards its edge. m = the floor it lies on. */
export function puddle(b: WorldBuilder, x: number, z: number, r: number, seed: number, y = Y, m: Mat = RW.apron): void {
  stain(b, x, z, r * 2.2, r * 1.35, 0, m, 0x24221f, 0.6, { y: y + 0.014, core: 0.62, seed, n: 10, gloss: 0.6 }); const n = 12;
  b.det(() => b.flat(Array.from({ length: n }, (_, i): P2 => { const a = (-i / n) * Math.PI * 2, q = r * (0.74 + 0.2 * Math.sin(a * 2 + seed) + 0.13 * Math.sin(a * 3 + seed * 2.1) + 0.07 * Math.sin(a * 5 + seed * 3)); return [x + Math.cos(a) * q * 1.6, z + Math.sin(a) * q * 0.86]; }), y + 0.026, WET));
}

export function quayLife(b: WorldBuilder): void {
  // [middle of the lane, side where the water is, where the numbers start]
  for (const [lane, sea, no] of [[150.5, 1, 1], [250.5, -1, 11]] as const) {
    const west = sea > 0 ? -846 : -824, runs = [[west, -717], [-683, -566]] as const;
    for (const [a, c] of runs) {
      flat(b, a, c, lane - 4.8, lane + 4.8, LANE, 0.01); for (const s of [-1, 1]) flat(b, a, c, lane + s * 4.55 - 0.14, lane + s * 4.55 + 0.14, YEL, 0.02);
      for (let x = a + 4; x < c - 4; x += 8) flat(b, x, x + 3.4, lane - 0.1, lane + 0.1, WHT, 0.02); for (let x = a + 14; x < c - 8; x += 34) for (const s of [-1, 1]) decal(b, x + (s > 0 ? 0 : 9), lane + s * 2.4, Y, 1.7, 5, s > 0 ? -W90 : W90, Look.marks, Marks.arrowUp);
      // crane rails in a dark bed, beside the water
      const r0 = lane + sea * 9.6; flat(b, a, c, r0 - 2.1, r0 + 2.1, BED, 0.008); for (const s of [-1.45, 1.45]) flat(b, a, c, r0 + s - 0.13, r0 + s + 0.13, RAILS, 0.024);
      for (const x of [a + 1.6, c - 1.6]) decal(b, x, lane - sea * 0, Y, 3, 8.4, 0, Look.marks, Marks.hatch);
    }
    // bays on the land side: single boxes, forklifts at work, empty ones to slide through
    let k = no; const bz = lane - sea * 9.6, stock = (x: number, what: number): void => {
      frame(b, x, bz, 13.6, 6, WHT); onFloor(b, String(k), x + 5, Y + 0.02, bz + 0.8, sea > 0 ? 0 : Math.PI, 1.7, WHT); if (what === 0) container(b, x - 0.4, Y, bz - sea * 0.6, 0.03 * ((k % 3) - 1), k, {}); if (what === 1) { container(b, x - 3, Y, bz - sea * 0.6, 0, k + 3, { l: 6 }); put(b, 'pallet', x + 2.4, bz, 0.2); }
      if (what === 2) { put(b, 'forklift', x - 2.6, bz + 0.4, k % 2 ? 1.2 : -1.9); put(b, 'pallet', x + 0.4, bz - 1, 0.1); put(b, 'crate', x + 0.4, bz - 1, 0.3, { y: Y + 0.18 }); put(b, 'crate', x + 2, bz + 1, 0); } if (what === 3) { put(b, 'container_small', x - 2.8, bz, 0.1); put(b, 'container_small', x + 0.6, bz - 0.4, 1.6); } if (what === 4) for (let i = 0; i < 4; i++) put(b, 'barrel', x - 3 + (i % 2) * 0.95, bz - 0.5 + (i >> 1) * 0.95, i); k++;
    };
    for (const [x, w] of (sea > 0 ? [[-812, 0], [-796, 2], [-772, 1], [-756, 5], [-740, 3], [-668, 2], [-652, 0], [-624, 4], [-608, 1], [-592, 5]] : [[-806, 2], [-790, 0], [-764, 3], [-748, 1], [-732, 5], [-664, 0], [-648, 2], [-620, 1], [-604, 5], [-588, 3]]) as [number, number][]) stock(x, w);
    // a yard gantry astride the lane, rolled along its rails and forgotten
    const gx = sea > 0 ? -640 : -776; b.model('rw_rtg', gx, Y, lane + sea * 0.2, W90); for (const s of [-1, 1]) b.solid(gx, Y + 1.8, lane + sea * 0.2 + s * 14.6, 5.4, 1.8, 0.6, 'metal'); b.lamp({ x: gx, y: 18, z: lane, color: FLOODLIGHT, intensity: 1, radius: 22, halo: 2.4 }); b.cyl(gx, Y + 21.2, lane, 0.16, 0.34, Tube.red, { seg: 6 }); b.lamp({ x: gx + 0.1, y: 6, z: lane, color: TONE.sodium, intensity: 0.7, radius: 14, halo: 0 });
    for (const [i, x] of [-838, -786, -761, -728, -676, -631, -612, -574].entries()) if (sea > 0 || x > -820) { const o = [6.6, -2.2, 3, -6.4, 2, -3.2, 6.8, 0.6][i]; puddle(b, x, lane + o * sea, Math.abs(o) < 4 ? 1.2 : 1.6 + (i % 3) * 0.5, i * 1.7 + no, Y, Math.abs(o) < 4 ? LANE : RW.apron); }
    for (const [i, x] of [-826, -748, -646, -598].entries()) skid(b, Array.from({ length: 5 }, (_, k): P2 => { const t = (k / 4 - 0.5) * 17; return [x + t, lane - 1.6 + Math.sin(k * 0.8 + i) * 1.4 * (i % 2 ? 1 : -1)]; }), LANE, Y + 0.0145);
    onFloor(b, sea > 0 ? 'NO SWIMMING' : 'MIND THE WATER', sea > 0 ? -830 : -640, Y + 0.022, lane, sea > 0 ? -W90 : W90, 1.4, WHT);
  }
}
