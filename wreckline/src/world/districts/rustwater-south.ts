/**
 * RUSTWATER along and south of the canal: the frame of the lifting bridge, the ship in the dry dock, the breakers' yard, the fuel depot
 * (its tanks are a set piece), the salt works with their jump, the fishing harbour, the flare stack out in the water.
 */
import type { V3 } from '../../core/types';
import type { Rng } from '../../core/rng';
import { inset, mat, rect, rectAt, withMat, type Mat, type P2, type WorldBuilder } from '../builder';
import { deck } from '../roads';
import { line, put } from './furniture';
import type { Kit } from './kit';
import { Look, Neon, Pics, Screen, Tube } from './looks';
import { BRIDGE, DOCK, rampY, SEA, Y } from './rustwater-layout';
import { FLOODLIGHT, quayEdge, RW } from './rustwater-ground';
import { container, mast, shed, shipLine } from './rustwater-port';

/** Where the two horizontal gallons of trouble stand: see setpieces/rustwater.ts. */
export const TANKS: { x: number; z: number; r: number; h: number }[] = [{ x: -634, z: 512, r: 8.5, h: 11 }, { x: -611, z: 512, r: 8.5, h: 11 }, { x: -634, z: 536, r: 8.5, h: 11 }, { x: -611, z: 536, r: 8.5, h: 11 }];
/** The tank that gets away: middle of the axle. */
export const ROLLER = { x: -650, z: 465.5, y: Y + 3.1 } as const;
export const FLARE = { x: -978, z: 585, top: 49 } as const;
export const SALT = { x: -757, z0: 588, z1: 626, h: 4.6, hw: 6.5 } as const;
export const saltY = (z: number): number => { const s = z - SALT.z0; return s <= 0 ? Y : z <= SALT.z1 ? Y + SALT.h * (s / (SALT.z1 - SALT.z0)) ** 2 : Math.max(Y, Y + SALT.h * (1 - (z - SALT.z1) / 5)); };

// ================================================================== the lifting bridge: what never moves
export function bridgeFrame(b: WorldBuilder, kit: Kit): void {
  const B = BRIDGE, H = 39, steel = mat(0x3f6a62, { gloss: 0.35 }), dark = mat(0x27423e, { gloss: 0.3 });
  for (const s of [0, 1]) {
    const pts: V3[] = []; for (let q = 0; q <= 48; q += 4) pts.push({ x: B.x, y: rampY(q), z: s ? B.foot1 - q : B.foot0 + q });
    deck(b, { pts, halfWidth: B.hw, ground: Y, neon: Tube.green, columns: 9, lanes: 2, endCap: true, thick: 1 });
    // abutment on the quay edge, machinery house, traffic boom that gave up long ago
    const zh = s ? B.hinge1 : B.hinge0, o = s ? 1 : -1; b.chunkAt(B.x, zh); b.box(B.x, -5, zh + o * 1.6, 20, 9.6, 3.2, RW.quay, { aoBase: 0.5, solid: 'wall' });
    for (const k of [-1, 1]) {
      const tx = B.x + k * 11, tz = zh + o * 0.5, a = 1.7; for (const sx of [-a, a]) for (const sz of [-a, a]) b.beam(tx + sx, Y, tz + sz, tx + sx, H, tz + sz, 0.5, steel); b.at(tx, 0, tz, 0, () => b.solid(0, H / 2, 0, a + 0.3, H / 2, a + 0.3, 'wall'));
      for (let y = Y, i = 0; y < H - 4; y += 4.75, i++) { for (const sg of [-a, a]) { b.beam(tx - a, y, tz + sg, tx + a, y + 4.75, tz + sg, 0.22, i % 2 ? dark : steel); b.beam(tx + sg, y + 4.75, tz - a, tx + sg, y, tz + a, 0.22, i % 2 ? dark : steel); b.beam(tx - a, y + 4.75, tz + sg, tx + a, y + 4.75, tz + sg, 0.26, steel); b.beam(tx + sg, y + 4.75, tz - a, tx + sg, y + 4.75, tz + a, 0.26, steel); } }
      b.box(tx, H, tz, 5, 1.4, 5, dark, { bevel: 0.15 }); b.cyl(tx, H + 1.4, tz, 1.5, 0.5, steel, { seg: 10 }); b.lamp({ x: tx, y: H + 2.6, z: tz, color: Neon.red, intensity: 0.05, radius: 1, halo: 6, mode: 'blink', phase: s * 0.5 }); b.box(tx, H + 1.9, tz, 0.5, 0.6, 0.5, Tube.red);
      b.box(tx, Y, tz, 4.6, 2.6, 4.6, RW.quay, { bevel: 0.2, aoBase: 0.5 }); b.det(() => b.box(tx, Y + 1, tz, 4.7, 0.8, 4.7, Look.hazard, { skipTop: true })); b.box(tx - k * 1.9, 9, tz, 0.16, 18, 0.16, Tube.green); b.lamp({ x: tx - k * 3, y: 10, z: tz, color: Neon.green, intensity: 0.8, radius: 15, halo: 0 });
    }
    b.beam(B.x - 11, H - 1, zh + o * 0.5, B.x + 11, H - 1, zh + o * 0.5, 1.2, steel, 1.8); b.beam(B.x - 9, 15.6, zh + o * 2.4, B.x + 9, 15.6, zh + o * 2.4, 0.5, dark, 0.8);
    // the notice: bottom edge high above anybody who believes it
    b.box(B.x, 13.2, zh + o * 2.6, 17.5, 2.6, 0.4, Look.metalDark, { bottom: true }); kit.letters('BRIDGE OUT - SORRY', B.x, 13.75, zh + o * 2.85, s ? Math.PI : 0, 1.35, Tube.amber, { thick: 0.11 }); b.lamp({ x: B.x, y: 9, z: zh + o * 7, color: Neon.amber, intensity: 1.3, radius: 18, halo: 0 });
    // chevrons up the ramp, lamps both sides
    for (let q = 14; q < 44; q += 10) for (const k of [-1, 1]) { const P = (dx: number, d: number): V3 => ({ x: B.x + k * dx, y: rampY(q + d) + 0.03, z: s ? B.foot1 - q - d : B.foot0 + q + d }), m = withMat(Tube.amber, { variant: 'road', glow: 0.3 }); (k > 0) === (s > 0) ? b.quad(P(0, 2.4), P(0, 1.2), P(3, -1.2), P(3, 0), m) : b.quad(P(0, 1.2), P(0, 2.4), P(3, 0), P(3, -1.2), m); }
    for (const k of [-1, 1]) for (const q of [6, 28]) put(b, 'lamp', B.x + k * 8.2, s ? B.foot1 - q : B.foot0 + q, k * (Math.PI / 2), { y: Y });
  }
  for (const k of [-1, 1]) { b.beam(B.x + k * 11, H - 0.4, B.hinge0, B.x + k * 11, H - 0.4, B.hinge1, 1.1, steel, 2.4); for (let z = B.hinge0 + 4; z < B.hinge1; z += 8.5) b.beam(B.x - 11, H - 0.4, z, B.x + 11, H - 0.4, z, 0.35, dark); }
  const C = { x: B.x + 14.6, z: B.hinge0 - 5 }; b.box(C.x, Y, C.z, 0.8, 12, 0.8, steel, { solid: 'wall' }); b.box(C.x, Y + 12, C.z, 5.4, 3, 5.4, RW.white, { bevel: 0.15, bottom: true }); b.box(C.x, Y + 13, C.z, 5.5, 1.2, 5.5, mat(0xffd8a0, { kind: 7, glow: 0.2 }), { skipTop: true }); b.box(C.x, Y + 15, C.z, 6, 0.3, 6, Look.metalDark);
  // pier heads at the mouth of the canal: green to starboard, red to port
  for (const [x, z, t, c] of [[-895, 158, RW.green, Neon.green], [-895, 242, Tube.red, Neon.red]] as const) { b.chunkAt(x, z); b.cyl(x, Y, z, 1.9, 1, RW.quay, { seg: 10, solid: 'wall' }); b.cyl(x, Y + 1, z, 1.3, 8, c === Neon.red ? mat(0x9a2a22, { gloss: 0.3 }) : mat(0x2a7a56, { gloss: 0.3 }), { seg: 10, r2: 0.95 }); b.cyl(x, Y + 3.6, z, 1.22, 2, mat(0xd8d8cc, { gloss: 0.3 }), { seg: 10, r2: 1.12, cap: false }); b.cyl(x, Y + 9, z, 1.5, 0.25, Look.metalDark, { seg: 10 }); b.cyl(x, Y + 9.25, z, 0.8, 1.5, t, { seg: 8 }); b.cyl(x, Y + 10.75, z, 1.2, 0.8, Look.metalDark, { seg: 10, r2: 0.1 }); b.lamp({ x, y: Y + 10, z, color: c, intensity: 1.2, radius: 26, halo: 7 }); }
}

// ================================================================== dry dock and what stands around it
export function dryDockYard(b: WorldBuilder, kit: Kit, r: Rng): void {
  const D = DOCK, x0 = -826, x1 = -742, z0 = 360, z1 = 374, F = shipLine(x0, x1, z0, z1, 26), k0 = D.floor + 1.5, zc = (z0 + z1) / 2; b.chunkAt(-784, zc);
  // hull on blocks: red below, primer patches, a stern with a very large propeller
  b.extrude(inset(F, 2.2), k0, k0 + 1.4, mat(0x5a241c, { gloss: 0.3 }), { aoBase: 0.3 }); const under = inset(F, 2.2), low = inset(F, 0.01); F.forEach((_, i) => { const j = (i + 1) % F.length; b.quad({ x: under[i][0], y: k0 + 1.4, z: under[i][1] }, { x: under[j][0], y: k0 + 1.4, z: under[j][1] }, { x: low[j][0], y: k0 + 3.6, z: low[j][1] }, { x: low[i][0], y: k0 + 3.6, z: low[i][1] }, mat(0x7a2c20, { layer: 11, m: 6, col2: 0x4a2a20, gloss: 0.35 }), 0, 0, 6, 0.6, 0.6, 0.9); });
  b.extrude(F, k0 + 3.6, k0 + 6.4, mat(0x7a2c20, { layer: 11, m: 6, col2: 0x4a2a20, gloss: 0.35 }), { top: null }); b.extrude(F, k0 + 6.4, 9.2, mat(0x9a6a2a, { layer: 11, m: 6, col2: 0x6a4438, gloss: 0.3 }), { top: mat(0x4a3a34) }); b.solidPoly(F, k0, 9.2, 'metal');
  for (let x = x0 + 6; x < x1 - 14; x += 7) b.box(x, D.floor, zc, 1.6, 1.5, 6, Look.wood, { aoBase: 0.5, solid: 'wood' }); kit.letters('SLIGHTLY DAMP', -792, 5.6, z0 - 0.15, 0, 1.9, mat(0xe0d8c0), { thick: 0.26 });
  b.model('rw_prop', x0 - 1.2, D.floor + 4.4, zc, Math.PI / 2, {}); b.box(-808, 9.2, zc, 14, 6, 10, RW.white, { bevel: 0.3 }); b.box(-808, 15.2, zc, 10, 2.6, 11, mat(0xb8bcb4, { gloss: 0.3 }), { bevel: 0.2 }); b.box(-808, 16, zc, 10.1, 1.1, 11.1, mat(0xffd8a0, { kind: 7, glow: 0.14 }), { skipTop: true }); b.cyl(-814, 15, zc, 1.4, 5, mat(0xa84a20), { seg: 10 }); b.beam(-804, 17.8, zc, -804, 26, zc, 0.3, Look.metal); b.lamp({ x: -804, y: 26.4, z: zc, color: Neon.red, intensity: 0.05, radius: 1, halo: 5, mode: 'blink', phase: 0.2 });
  for (const [x, c] of [[-820, FLOODLIGHT], [-792, Neon.sodium], [-764, FLOODLIGHT]] as const) { b.lamp({ x, y: -1, z: 350, color: c, intensity: 1.25, radius: 21, halo: 0 }); b.box(x, 0, D.z0 + 0.2, 2.4, 0.5, 0.3, c === FLOODLIGHT ? RW.flood : Tube.sodium, { bottom: true }); }
  for (const [x, z, h] of [[-812, 358.4, 0], [-808.6, 358.4, 0], [-780, 358.4, 0], [-776.6, 358.4, 0]] as const) put(b, 'scaffold', x, z, h, { y: D.floor }); for (const [t, x, z] of [['barrel', -800, 355], ['barrel', -798.8, 355.4], ['crate', -790, 342], ['crate', -788.6, 342.3], ['pallet', -774, 342], ['generator', -806, 342.6], ['cone', -784, 349], ['cone', -780, 350], ['cone', -776, 349], ['tyre_stack', -770, 355.6], ['crate', -760, 372], ['pipe_stack', -735, 370]] as const) put(b, t, x, z, 0.3, { y: x > D.out && z < D.lane ? undefined : D.floor });
  // the edge: a fence that has met cars before, a gate over the entry, two dock cranes
  line(b, 'fence_metal', -848, 338.6, -732, 338.6, 3.1, 0, { skip: (i) => i % 6 > 2 }); line(b, 'fence_metal', -848, 378.6, -732, 378.6, 3.1, Math.PI, { skip: (i) => i % 6 > 1 }); line(b, 'fence_chain', -855, 343, -855, 355, 3.1, Math.PI / 2);
  b.at(-853, Y, 348.5, Math.PI / 2, () => { for (const s of [-1, 1]) b.box(s * 9.2, 0, 0, 0.7, 7.4, 0.7, Look.hazard, { solid: 'wall' }); b.box(0, 5.8, 0, 19, 1.8, 0.4, Look.metalDark, { bottom: true }); kit.letters('DRY DOCK - MOSTLY', 0, 6.15, -0.3, 0, 1.05, Tube.green, { thick: 0.09 }); b.lamp({ x: 0, y: 5.4, z: -3, color: Neon.green, intensity: 1.2, radius: 15, halo: 0 }); });
  b.at(-726.4, Y, 348.5, -Math.PI / 2, () => { for (const s of [-1, 1]) { b.box(s * 9.4, 0, 0, 0.6, 9.5, 0.6, RW.craneDark, { solid: 'wall' }); b.box(s * 9.4, 9.5, 0, 0.7, 0.5, 0.7, Tube.amber); } });
  for (const [x, z, h] of [[-838, 384, 0.6], [-756, 334, 2.6]] as const) { b.model('rw_dockcrane', x, Y, z, h); b.at(x, 0, z, 0, () => b.solid(0, 4, 0, 2.2, 4, 2.2, 'wall')); b.lamp({ x, y: 24, z, color: Neon.red, intensity: 0.05, radius: 1, halo: 4, mode: 'blink', phase: r.next() }); }
  shed(b, kit, r, -846, 392, -786, 428, { m: RW.steel, name: 'SPARE BOAT', west: [410], east: [410], h: 8, tube: 'sodium' }); for (const [x, z, k] of [[-770, 392, 1], [-770, 394.6, 4], [-756, 424, 6]] as const) container(b, x, Y, z, 0, k); container(b, -770, Y + 2.6, 393.2, 0.06, 3); container(b, -742, Y, 390, 1.2, 5);
  b.model('rw_boat', -748, Y + 1.4, 408, 0.7, { tint: 0x2f7f9a }); b.at(-748, 0, 408, 0.7, () => { b.solid(0, 2.2, 0, 1.7, 1.4, 5, 'wood'); for (const z of [-3, 2]) b.box(0, Y, z, 3, 1.5, 0.4, Look.wood); }); mast(b, -858 + 4, 330, { k: 0.9 }); mast(b, -720, 384); for (const [t, x, z] of [['crate', -760, 402], ['crate', -758.6, 402.4], ['tyre_stack', -730, 402], ['barrel', -728, 404], ['forklift', -778, 384], ['container_small', -734, 420], ['dumpster', -716, 420]] as const) put(b, t, x, z, 0.4);
}
/** Cone of loose stuff with a hull to climb. */
export function pile(b: WorldBuilder, x: number, z: number, s: number, h: number, m: Mat, surf: 'dirt' | 'sand' = 'dirt'): void {
  const n = 10, base = Array.from({ length: n }, (_, i) => { const a = (-i / n) * Math.PI * 2, q = s * (0.88 + 0.24 * Math.abs(Math.sin(i * 2.7 + x))); return { x: x + Math.cos(a) * q, y: Y, z: z + Math.sin(a) * q }; }), top = { x: x + s * 0.08, y: Y + h, z }; b.chunkAt(x, z);
  for (let i = 0; i < n; i++) b.quad(base[i], base[(i + 1) % n], top, top, m, 0, 0, 1.4, 1.4, 0.6, 1); b.hull([...base, top], surf); b.ground(base.map((p) => [p.x, p.z] as P2), (px, pz) => Y + Math.max(0, h * (1 - Math.hypot(px - x, pz - z) / s)), true);
}
/** Where ships go to become other things. The lane between z 340 and 357 is where the dry-dock jump comes down. */
export function breakers(b: WorldBuilder, kit: Kit, r: Rng): void {
  const T = (t: string, x: number, z: number, h = 0) => put(b, t, x, z, h);
  line(b, 'fence_wood', -687, 341, -687, 356, 2.7, Math.PI / 2); for (const [x, t, n, st] of [[-672, 'crate', 5, 1.5], [-660, 'glass_panel', 5, 2.8], [-646, 'pallet', 5, 2], [-632, 'barrel', 4, 1.6], [-618, 'glass_panel', 5, 2.8], [-606, 'fence_wood', 5, 2.7]] as const) line(b, t, x, 348.5 - ((n - 1) * st) / 2, x, 348.5 + ((n - 1) * st) / 2, st, Math.PI / 2);
  // half a ship: drive through her
  b.at(-624, 0, 396, 0, () => { b.chunkAt(-624, 396); const m = mat(0x6a3024, { layer: 11, m: 5, col2: 0x8a5230, gloss: 0.2 }), n = withMat(m, { col: 0x4a3a34 });
    for (const [x0, x1, lift] of [[-34, -13, 0], [-9, 12, 0.4], [16, 33, 0.1]] as const) { const xm = (x0 + x1) / 2, L = x1 - x0; for (const s of [-1, 1]) { const p = (x: number, y: number, o: number): V3 => ({ x, y: y + lift, z: s * o }), rows: [number, number][] = [[Y, 7.4], [4, 8.3], [9, 8.9], [13, 9.2]]; for (let i = 0; i < 3; i++) { const [ya, oa] = rows[i], [yb, ob] = rows[i + 1], j = i === 2 ? 1.6 : 0; s > 0 ? b.quad(p(x0 + j, ya, oa), p(x1 - j * 0.4, ya, oa), p(x1 - j, yb, ob), p(x0 + j * 0.3, yb, ob), m, 0, ya / 5, L / 5, yb / 5, i ? 1 : 0.5, 1) : b.quad(p(x1 - j * 0.4, ya, oa), p(x0 + j, ya, oa), p(x0 + j * 0.3, yb, ob), p(x1 - j, yb, ob), m, 0, ya / 5, L / 5, yb / 5, i ? 1 : 0.5, 1); s > 0 ? b.quad(p(x1 - j * 0.4, ya, oa - 0.35), p(x0 + j, ya, oa - 0.35), p(x0 + j * 0.3, yb, ob - 0.35), p(x1 - j, yb, ob - 0.35), n, 0, 0, L / 5, 1, 0.5, 0.8) : b.quad(p(x0 + j, ya, oa - 0.35), p(x1 - j * 0.4, ya, oa - 0.35), p(x1 - j, yb, ob - 0.35), p(x0 + j * 0.3, yb, ob - 0.35), n, 0, 0, L / 5, 1, 0.5, 0.8); } b.solid(xm, 6, s * 8.2, L / 2, 6, 0.7, 'wall'); for (let x = x0 + 1.5; x < x1; x += 3.4) b.det(() => { b.beam(x, Y, s * 7, x, 12.6, s * 8.6, 0.28, RW.craneDark); }); }
      for (let x = x0 + 3; x < x1 - 2; x += 6) b.beam(x, 11.4 + lift, -8.9, x, 11.4 + lift, 8.9, 0.4, RW.craneDark, 0.7); b.lamp({ x: xm, y: 7, z: 0, color: xm < 0 ? Neon.sodium : 0xffc890, intensity: 1.25, radius: 16, halo: 0 }); b.box(xm, 10.8 + lift, 0, 3.4, 0.18, 0.3, Tube.sodium, { bottom: true }); }
  }); kit.letters('SOLD AS SEEN', -659.4, 13.4, 396, Math.PI / 2, 2, Tube.amber, { frame: true });
  for (const [x, z, s, h] of [[-672, 420, 8, 4.2], [-652, 424, 6, 3], [-592, 422, 7, 3.6], [-572, 372, 7, 3.8], [-676, 374, 6, 3]] as const) pile(b, x, z, s, h, RW.rust);
  shed(b, kit, r, -668, 313, -612, 334, { m: RW.rust, name: 'BOLTS ONLY', west: [323.5], east: [323.5], h: 7.6, doorW: 8.4, dressing: false, tube: 'amber' }); for (const [t, x, z, h] of [['generator', -600, 326, 0.4], ['pipe_stack', -596, 318, 0.2], ['pipe_stack', -592, 318.4, 0.1], ['container_small', -580, 326, 0.5], ['tyre_stack', -606, 366, 0], ['tyre_stack', -604.8, 366.8, 0], ['barrel', -640, 368, 0], ['barrel', -638.8, 368.4, 0], ['barrel', -639.4, 369.6, 0], ['forklift', -628, 372, 1], ['crate', -658, 372, 0.2], ['crate', -656.4, 372.2, 0.5], ['floodlight', -566, 344, Math.PI / 2], ['floodlight', -566, 356, Math.PI / 2], ['sign_arrow', -570, 350, Math.PI / 2]] as const) T(t, x, z, h); mast(b, -686, 366); mast(b, -566, 400);
}

// ================================================================== the fuel depot, minus the tanks
export function depot(b: WorldBuilder, kit: Kit): void {
  const T = (t: string, x: number, z: number, h = 0) => put(b, t, x, z, h), red = mat(0xb03020, { gloss: 0.4 }), white = mat(0xc8ccc4, { gloss: 0.4 });
  // forecourt at the crossing: a wide roof, eight pumps, prices nobody agrees with
  b.chunkAt(-676, 468); for (const x of [-685.5, -667]) for (const z of [455.6, 475.6]) b.box(x, Y, z, 0.7, 5.6, 0.7, white, { solid: 'wall', bevel: 0.08 }); b.box(-676.2, Y + 5.6, 465.8, 25, 1.2, 22, red, { bottom: true, bevel: 0.15 }); b.quad({ x: -687, y: Y + 5.58, z: 456 }, { x: -665.5, y: Y + 5.58, z: 456 }, { x: -665.5, y: Y + 5.58, z: 475.6 }, { x: -687, y: Y + 5.58, z: 475.6 }, mat(0xe8f4ff, { kind: 7, glow: 0.07 })); for (const x of [-684, -676, -668]) for (const z of [460, 471]) { b.box(x, Y + 5.46, z, 3, 0.14, 1.2, RW.flood, { bottom: true }); b.lamp({ x, y: Y + 5, z, color: 0xe8f4ff, intensity: 0.85, radius: 11, halo: 0 }); }
  b.beam(-688.9, Y + 6.2, 454.6, -663.5, Y + 6.2, 454.6, 0.2, Tube.green); b.beam(-688.9, Y + 6.2, 454.6, -688.9, Y + 6.2, 477, 0.2, Tube.green); kit.letters('FLASHPOINT FUELS', -676.2, Y + 7.5, 455, 0, 1.6, Tube.red, { frame: true });
  for (const x of [-682, -676, -670]) for (const z of [458.8, 472.4]) T('gas_pump', x, z, Math.PI / 2); for (const [t, x, z, h] of [['vending_machine', -665, 477, Math.PI], ['bin', -688, 478, 0], ['tyre_stack', -688, 456, 0], ['cone', -690, 452, 0], ['cone', -688, 452, 0]] as const) T(t, x, z, h);
  // tank farm: a low wall, pipes on racks, valves, stairs, barrels exactly where barrels should not be
  b.at(-622.5, 0, 524, 0, () => { for (const [x, z, w, d] of [[0, -23.5, 47, 0.5], [0, 23.5, 47, 0.5], [23.5, 0, 0.5, 47]] as const) { b.box(x, Y, z, w, 0.9, d, RW.quay, { aoBase: 0.6, solid: 'wall' }); b.det(() => b.box(x, Y + 0.9, z, w, 0.1, d + 0.1, Look.hazard)); } });
  for (const [z, y] of [[492, 5.6], [493.4, 5.6], [494.8, 5.6]] as const) b.beam(-662, y, z, -566, y, z, 0.5, z === 493.4 ? red : white); for (let x = -660; x <= -566; x += 15.6) { b.chunkAt(x, 493); for (const z of [490.6, 496.2]) b.beam(x, Y, z, x, 6.4, z, 0.3, Look.metal); b.beam(x, 5.2, 490.6, x, 5.2, 496.2, 0.3, Look.metal); b.at(x, 0, 493.4, 0, () => { b.solid(0, 3.5, -2.8, 0.25, 2.8, 0.25, 'wall'); b.solid(0, 3.5, 2.8, 0.25, 2.8, 0.25, 'wall'); }); }
  for (const t of TANKS) { b.beam(t.x, 5.6, 494.8, t.x, 5.6, t.z - t.r + 0.4, 0.4, white); b.beam(t.x, 5.6, t.z - t.r + 0.4, t.x, Y + 1, t.z - t.r + 0.4, 0.4, white); b.det(() => { b.cyl(t.x, 5.2, 499, 0.5, 0.14, red, { seg: 8 }); }); b.lamp({ x: t.x, y: 5, z: t.z - t.r - 3, color: 0xffd8a0, intensity: 0.7, radius: 12, halo: 1.4 }); }
  for (const [x, z] of [[-657, 500], [-655.8, 500.5], [-650, 508], [-648.8, 508.4], [-650, 530], [-648.7, 530.3], [-622.5, 524], [-621.2, 524.2], [-622, 525.4], [-598, 524], [-597, 525], [-658, 487], [-645, 492]]) T('barrel', x, z); T('generator', -644, 522, 1.57); T('generator', -600, 502, 0); T('generator', -662, 512, 0.4); T('pipe_stack', -648, 548, 0); T('pipe_stack', -645, 548, 0); T('pipe_stack', -590, 556, 1.57);
  // lorry park and office
  kit.tower(rect(-592, 600, -566, 618), { skin: 'office', h: 12, fronts: [], ground: 'plain', roof: 'plant', neon: 'red', col: 0x6a6460, col2: 0x7a3a2c, lit: 0.5 }); kit.billboard(-690 + 1.4, Y + 5.5, 560, Math.PI / 2, 14, 7, Pics.billboards[5], { legs: 6.4 });
  for (const [x, z, k] of [[-680, 620, 1], [-664, 626, 4], [-640, 620, 2]] as const) container(b, x, Y, z, 0.1 * k, k); for (const [t, x, z, h] of [['crate', -650, 604, 0.2], ['crate', -648.6, 604.4, 0], ['pallet', -652, 600, 0], ['forklift', -640, 600, 2], ['portable_toilet', -598, 596, 0], ['dumpster', -562, 604, -1.57], ['container_small', -620, 630, 0.2], ['tyre_stack', -612, 580, 0], ['tyre_stack', -611, 581, 0]] as const) T(t, x, z, h);
  line(b, 'fence_chain', -688.6, 492, -688.6, 508, 3.15, Math.PI / 2); line(b, 'fence_chain', -688.6, 574, -688.6, 636, 3.15, Math.PI / 2, { skip: (i) => i % 8 > 2 }); line(b, 'fence_chain', -676, 638.4, -572, 638.4, 3.15, Math.PI, { skip: (i) => i % 9 > 2 }); line(b, 'fence_chain', -656, 451.6, -566, 451.6, 3.15, 0, { skip: (i) => i % 10 > 2 }); mast(b, -604, 566); mast(b, -656, 588);
  for (const x of [-600, -650]) b.sign(x + 2, 451.2, x - 2, 451.2, Y + 0.7, Y + 2.7, withMat(Screen.poster, { glow: 0.2 }), Pics.posters[2]);
}

// ================================================================== salt works
export function saltWorks(b: WorldBuilder, kit: Kit, r: Rng): void {
  const con = mat(0x7c8280, { layer: 3, m: 6, col2: 0x4a5250, gloss: 0.15 }), S = SALT;
  for (let i = 0; i < 6; i++) { const x = -843 + (i % 2) * 15.5, z = 470 + Math.floor(i / 2) * 15.5; b.chunkAt(x, z); b.cyl(x, Y, z, 7.2, 33, con, { seg: 16, ao: 0.5, cap: Look.roof }); b.at(x, 0, z, 0, () => b.solid(0, 16, 0, 6.2, 16, 6.2, 'wall')); for (const y of [11, 22, 33]) b.cyl(x, y, z, 7.35, 0.5, RW.quay, { seg: 16, cap: false }); }
  b.box(-835.2, Y + 33, 485.5, 5, 4, 48, RW.teal, { bottom: true, bevel: 0.2 }); b.det(() => { for (let i = 0; i < 9; i++) b.wall(-832.65, 465 + i * 5 + 2.4, -832.65, 465 + i * 5, Y + 34.4, Y + 36, mat(0xffd8a0, { kind: 7, glow: 0.2 })); }); b.beam(-835.2, Y + 35, 509, -820, Y + 12, 566, 3, RW.teal, 2.6); for (const [x, y, z] of [[-835, 38.6, 463], [-835, 38.6, 508]]) b.lamp({ x, y, z, color: Neon.red, intensity: 0.05, radius: 1, halo: 5.5, mode: 'blink', phase: z / 900 });
  b.box(-819.6, 15, 485.5, 0.5, 17, 7, Look.metalDark, { bottom: true }); kit.letters('SALT', -819.2, 28.4, 485.5, -Math.PI / 2, 3.1, Tube.white, { align: 'v', thick: 0.26 }); kit.letters('SALT', -851, 24, 485.5, Math.PI / 2, 5, Tube.white, { thick: 0.34 }); b.lamp({ x: -853, y: 9, z: 485, color: 0xe8f0ff, intensity: 0.9, radius: 22, halo: 0 });
  // the hall with the mountain in it, open to the south and the east
  const X0 = -850, X1 = -796, Z0 = 566, Z1 = 632; for (const x of [X0, X1]) for (let z = Z0; z <= Z1; z += 13.2) { b.box(x, Y, z, 0.8, 12, 0.8, RW.craneDark, { solid: 'wall' }); } for (let z = Z0; z <= Z1; z += 13.2) { b.chunkAt(-823, z); b.beam(X0, Y + 12, z, -823, Y + 19, z, 0.6, RW.craneDark); b.beam(X1, Y + 12, z, -823, Y + 19, z, 0.6, RW.craneDark); b.beam(X0, Y + 12, z, X1, Y + 12, z, 0.3, RW.craneDark); }
  for (const s of [-1, 1]) { const xe = s < 0 ? X0 - 1 : X1 + 1, a = { x: xe, y: Y + 11.8, z: s < 0 ? Z0 - 1 : Z1 + 1 }, c = { x: xe, y: Y + 11.8, z: s < 0 ? Z1 + 1 : Z0 - 1 }, d = { x: -823, y: Y + 19.4, z: c.z }, e = { x: -823, y: Y + 19.4, z: a.z }; b.quad(a, c, d, e, RW.steel, 0, 0, 16, 7); b.quad({ ...c, y: c.y - 0.1 }, { ...a, y: a.y - 0.1 }, { ...e, y: e.y - 0.1 }, { ...d, y: d.y - 0.1 }, withMat(RW.steel, { col: 0x2c3638 }), 0, 0, 16, 7, 0.6, 0.7); }
  pile(b, -828, 592, 17, 10.5, RW.salt, 'sand'); for (const [x, z] of [[-812, 578], [-812, 618], [-838, 622]]) { b.lamp({ x, y: Y + 9, z, color: x === -838 ? Neon.sodium : FLOODLIGHT, intensity: 1.2, radius: 20, halo: 2 }); b.box(x, Y + 11, z, 2, 0.2, 0.6, x === -838 ? Tube.sodium : RW.flood, { bottom: true }); }
  for (const [x, z, s, h] of [[-782, 552, 9, 5.4], [-732, 566, 7, 4], [-734, 604, 8, 4.8], [-786, 616, 6, 3.4]] as const) pile(b, x, z, s, h, RW.salt, 'sand');
  // SEASON TO TASTE: the ramp, smoothed by a hundred tyres, over Haddock Way and down on the south mole
  const zs = [S.z0, 600, 609, 618, S.z1, S.z1 + 5]; b.chunkAt(S.x, 610); for (let i = 0; i + 1 < zs.length; i++) { const a = zs[i], c = zs[i + 1], ya = saltY(a), yc = saltY(c), P = (x: number, z: number, y: number): V3 => ({ x: S.x + x, y, z }), w = S.hw, sk = (y: number) => w + (y - Y) * 1.1, m = withMat(RW.salt, i === 4 ? {} : { variant: 'road', gloss: 0.25 }); b.strip([P(w, a, ya + 0.02), P(w, c, yc + 0.02)], [P(-w, a, ya + 0.02), P(-w, c, yc + 0.02)], m, { aoL: 0.9, aoR: 0.9 }); for (const s of [-1, 1]) s > 0 ? b.quad(P(sk(yc), c, Y), P(sk(ya), a, Y), P(w, a, ya), P(w, c, yc), RW.salt, 0, 0, 2, 1, 0.6, 1) : b.quad(P(-sk(ya), a, Y), P(-sk(yc), c, Y), P(-w, c, yc), P(-w, a, ya), RW.salt, 0, 0, 2, 1, 0.6, 1); b.hull([-1, 1].flatMap((s) => [P(s * w, a, ya), P(s * w, c, yc), P(s * sk(ya), a, Y - 0.3), P(s * sk(yc), c, Y - 0.3)]), 'sand'); }
  b.ground(rect(S.x - S.hw, S.z0, S.x + S.hw, S.z1 + 5), (_x, z) => saltY(z), true); for (const s of [-1, 1]) for (let z = 572; z < 626; z += 17) { const y = saltY(z); put(b, 'cone', S.x + s * 5.9, z, 0, { y }); if (z > 580) { b.box(S.x + s * 7.4, y, z, 0.16, 1.5, 0.16, Tube.amber); b.lamp({ x: S.x + s * 6, y: y + 1.2, z, color: Neon.amber, intensity: 0.4, radius: 7, halo: 1 }); } }
  b.at(S.x, Y, 556, Math.PI, () => { for (const s of [-1, 1]) b.box(s * 9, 0, 0, 0.7, 8, 0.7, RW.craneDark, { solid: 'wall' }); b.box(0, 6.2, 0, 18.6, 2.1, 0.4, Look.metalDark, { bottom: true }); });
  kit.letters('SEASON TO TASTE', S.x, Y + 6.6, 555.7, 0, 1.3, Tube.white, { thick: 0.11 }); b.lamp({ x: S.x, y: Y + 5.8, z: 552, color: 0xe8f0ff, intensity: 1.1, radius: 16, halo: 0 });
  line(b, 'fence_metal', -763, 453, -751, 453, 3, 0); for (const [t, x, z, h] of [['crate', -760, 500, 0.2], ['crate', -754, 512, 0.4], ['pallet', -759, 526, 0], ['pallet', -755, 538, 0.3], ['forklift', -772, 500, 1.2], ['generator', -742, 480, 0.3], ['container_small', -730, 470, 1.4], ['container_small', -800, 540, 0.2], ['tyre_stack', -776, 470, 0], ['tyre_stack', -775, 471, 0], ['pipe_stack', -790, 470, 0.4], ['dumpster', -716, 520, -1.57], ['barrel', -738, 540, 0], ['barrel', -736.8, 540.4, 0]] as const) put(b, t, x, z, h);
  mast(b, -776, 520); mast(b, -724, 590); mast(b, -806, 456); void r;
}

// ================================================================== south mole and the fishing harbour
export function harbour(b: WorldBuilder, kit: Kit, r: Rng): void {
  quayEdge(b, [[-452, 700], [-612, 700]], { rail: false, lamps: 20, fender: true });
  const wood = withMat(Look.wood, { col: 0x5c4a3c, col2: 0x46524e }), cols = [0x8a4a3a, 0x3f6a6c, 0xa88a4a, 0x5a6a4a, 0x7a5a72, 0x9a9a8a, 0x44607a];
  for (let i = 0; i < 7; i++) { // net huts, each painted with whatever was left over from the boat
    const x = -602 + i * 22.5, z = 688, w = 9 + (i % 3) * 1.4, d = 7.4, h = 3.7 + (i % 2) * 0.8, m = mat(cols[i], { layer: 16, m: 3, col2: 0x3c3630, gloss: 0.1 }); b.at(x, Y, z, 0.06 * ((i % 3) - 1), () => {
      b.box(0, 0, 0, w, h, d, m, { aoBase: 0.45, solid: 'wood', skipTop: true }); const rr = 2.1; for (const s of [-1, 1]) { const e = d / 2 + 0.7, A = { x: s < 0 ? w / 2 + 0.5 : -w / 2 - 0.5, y: h - 0.2, z: s * e }, B = { x: -A.x, y: h - 0.2, z: s * e }; b.quad(A, B, { x: B.x, y: h + rr, z: 0 }, { x: A.x, y: h + rr, z: 0 }, withMat(RW.rust, { col: i % 2 ? 0x4a5254 : 0x6a3a2a }), 0, 0, w / 4, 1); } for (const s of [-1, 1]) { const A = { x: s * w / 2, y: h, z: s > 0 ? d / 2 : -d / 2 }, B = { x: s * w / 2, y: h, z: -A.z }, C = { x: s * w / 2, y: h + rr, z: 0 }; b.quad(A, B, C, C, m, 0, 0, 2, 0.6); }
      b.wall(1.9, -d / 2 - 0.03, 0.3, -d / 2 - 0.03, 0.1, 2.3, wood); for (const q of [-1.2, 3.2]) if (Math.abs(q) < w / 2 - 0.8) { b.wall(q + 0.7, -d / 2 - 0.04, q - 0.7, -d / 2 - 0.04, 1.2, 2.3, mat(0xffc27a, { kind: 7, glow: 0.24 })); b.wall(q - 0.7, d / 2 + 0.04, q + 0.7, d / 2 + 0.04, 1.2, 2.3, mat(0xffc27a, { kind: 7, glow: 0.24 })); }
      b.box(1.1, 2.75, -d / 2 - 0.3, 0.26, 0.3, 0.26, Tube.warm, { bottom: true }); b.lamp({ x: 1.1, y: 2.7, z: -d / 2 - 1.4, color: 0xffb870, intensity: 0.95, radius: 10, halo: 1.5 }); b.lamp({ x: 0, y: 2, z: d / 2 + 2, color: 0xffb870, intensity: 0.6, radius: 8, halo: 0 }); b.cyl(-w * 0.3, h + 1, 0.8, 0.22, 1.6, Look.metalDark, { seg: 6 }); });
    put(b, ['crate', 'barrel', 'bin', 'pallet'][i % 4], x + 7.4, z - 2.4, i); put(b, 'crate', x + 8.6, z - 3.2, i * 2); put(b, i % 2 ? 'bench' : 'fence_wood', x - 7.6, z - 5, 0); if (i % 2 === 0) kit.steam.push({ x: x - w * 0.3, y: Y + h + 2.6, z: z + 0.8 });
  }
  for (let i = 0; i < 6; i++) kit.cable({ x: -600 + i * 22.5, y: Y + 5.2, z: 683 }, { x: -580 + i * 22.5, y: Y + 5.2, z: 683 }, 0.9, { lanterns: 5, hues: ['warm', 'amber', 'warm'] });
  for (const [x, L, w] of [[-572, 46, 6], [-526, 58, 7], [-482, 40, 6]] as const) { // jetties
    b.chunkAt(x, 700 + L / 2); b.quad({ x: x - w / 2, y: Y, z: 700 + L }, { x: x + w / 2, y: Y, z: 700 + L }, { x: x + w / 2, y: Y, z: 700 }, { x: x - w / 2, y: Y, z: 700 }, mat(0x6a5848, { layer: 30, us: 4, vs: 4, col2: 0x4a4640, gloss: 0.3, variant: 'road' }), 0, 0.51, L / 4, 0.98); for (const s of [-1, 1]) { b.quad({ x: x + s * w / 2, y: Y - 0.5, z: s > 0 ? 700 + L : 700 }, { x: x + s * w / 2, y: Y - 0.5, z: s > 0 ? 700 : 700 + L }, { x: x + s * w / 2, y: Y, z: s > 0 ? 700 : 700 + L }, { x: x + s * w / 2, y: Y, z: s > 0 ? 700 + L : 700 }, wood); for (let z = 706; z < 700 + L; z += 7.5) b.box(x + s * (w / 2 + 0.1), -5, z, 0.45, 7.2, 0.45, wood); }
    b.wall(x - w / 2, 700 + L, x + w / 2, 700 + L, Y - 0.5, Y, wood); b.at(x, 0, 700 + L / 2, 0, () => b.solid(0, Y - 0.4, 0, w / 2, 0.4, L / 2, 'wood')); b.ground(rect(x - w / 2, 700, x + w / 2, 700 + L), Y, true); b.cyl(x, Y, 699 + L, 0.16, 3, Look.metalDark, { seg: 6 }); b.cyl(x, Y + 3, 699 + L, 0.24, 0.4, RW.green, { seg: 6 }); b.lamp({ x, y: Y + 3.2, z: 699 + L, color: Neon.green, intensity: 0.8, radius: 13, halo: 3 }); b.lamp({ x, y: Y + 3, z: 700 + L * 0.45, color: 0xffb870, intensity: 0.7, radius: 12, halo: 1.6 });
  }
  const tint = [0x2f7f9a, 0xb04a2a, 0x3f8a5a, 0xc89a3a, 0x7a4a8a, 0xc8ccc4]; [[-578, 716, 0], [-566, 722, Math.PI], [-578, 738, 0.05], [-533, 712, 0], [-519, 720, Math.PI], [-533, 744, 0.04], [-519, 748, Math.PI], [-488, 714, 0], [-476, 726, Math.PI], [-596, 706, Math.PI / 2], [-500, 706, Math.PI / 2]].forEach(([x, z, h], i) => { b.model('rw_boat', x, SEA + 0.1 + (i % 3) * 0.06, z, h, { tint: tint[i % 6] }); if (i % 2) b.lamp({ x, y: 3.4, z, color: 0xffd8a0, intensity: 0.4, radius: 7, halo: 1.4 }); });
  // fish auction on the mole, open on all sides
  shed(b, kit, r, -690, 668, -632, 698, { m: RW.teal, name: 'HADDOCK AND SEEK', west: [683], east: [683], h: 7.8, tube: 'green', doors: false }); for (let i = 0; i < 6; i++) put(b, i % 2 ? 'fruit_stall' : 'crate', -684 + i * 9, 676 + (i % 3) * 6, i); kit.letters('FISH', -661, Y + 9.6, 667.5, 0, 2.4, Tube.green, { frame: true });
  // the mole where the salt jump lands: long, clean, cones to say sorry with
  for (const [t, x, z, h] of [['cone', -764, 672, 0], ['cone', -750, 672, 0], ['cone', -764, 684, 0], ['cone', -750, 684, 0], ['crate', -790, 676, 0.3], ['crate', -788.4, 676.4, 0], ['container_small', -720, 690, 0.4], ['pallet', -800, 688, 0], ['barrel', -826, 676, 0], ['barrel', -824.8, 676.6, 0], ['pipe_stack', -840, 688, 0.6], ['forklift', -812, 690, 1], ['tyre_stack', -706, 672, 0]] as const) put(b, t, x, z, h); mast(b, -800, 668); mast(b, -716, 694); mast(b, -440, 690, { k: 0.7, color: 0xffd0a0 });
  // tug and barges in the canal
  b.model('rw_tug', -812, SEA + 0.1, 224, Math.PI / 2, { tint: 0xb0401f }); b.lamp({ x: -812, y: 6, z: 224, color: 0xffd8a0, intensity: 0.8, radius: 14, halo: 2.4 }); b.model('rw_boat', -620, SEA + 0.1, 225, Math.PI / 2 + 0.05, { tint: 0x3f8a5a }); b.model('rw_boat', -604, SEA + 0.1, 175, -Math.PI / 2, { tint: 0x2f7f9a });
  for (const [x, z, k] of [[-822, 177, 0], [-794, 176.5, 1]] as const) { b.chunkAt(x, z); b.box(x, SEA - 0.6, z, 24, 1.5, 9, RW.rust, { bevel: 0.2, solid: 'metal' }); for (let i = 0; i < 2; i++) container(b, x + (i ? 5.8 : -6.2), SEA + 0.9, z + (k ? 1.4 : -1.4), 0.03, i + k * 3, { solid: false, l: 11 }); }
}

// ================================================================== out in the water
export function flareStack(b: WorldBuilder): void {
  const { x, z, top } = FLARE, m = mat(0x6a4a3a, { gloss: 0.3 }); b.chunkAt(x, z); b.box(x, -6, z, 15, 8, 15, RW.quay, { bevel: 0.6, solid: 'wall' }); for (const s of [-1, 1]) for (const q of [-1, 1]) b.beam(x + s * 4.5, 2, z + q * 4.5, x + s * 0.8, top - 4, z + q * 0.8, 0.45, m);
  for (let i = 0; i < 6; i++) { const y0 = 2 + i * 7, w0 = 4.5 - (i * 7 * 3.7) / (top - 6), y1 = y0 + 7, w1 = 4.5 - ((i + 1) * 7 * 3.7) / (top - 6); for (const s of [-1, 1]) { b.beam(x - w0, y0, z + s * w0, x + w1, y1, z + s * w1, 0.2, m); b.beam(x + s * w0, y0, z + w0, x + s * w1, y1, z - w1, 0.2, m); b.beam(x - w1, y1, z + s * w1, x + w1, y1, z + s * w1, 0.24, m); b.beam(x + s * w1, y1, z - w1, x + s * w1, y1, z + w1, 0.24, m); } }
  b.cyl(x, 2, z, 0.9, top - 3, RW.rust, { seg: 8, cap: false }); b.cyl(x, top - 2, z, 1.2, 2, Look.metalDark, { seg: 8, r2: 1.7, cap: false }); b.beam(x + 7, 1.6, z - 3, EDGE0, 0.4, z - 3, 0.8, RW.rust); for (let q = x + 14; q < EDGE0; q += 14) b.box(q, -5, z - 3, 0.7, 6, 0.7, RW.quay);
  for (const y of [18, 34]) b.lamp({ x: x + 2, y, z, color: Neon.red, intensity: 0.05, radius: 1, halo: 4, mode: 'blink', phase: y / 50 }); b.lamp({ x, y: top, z, color: 0xff8424, intensity: 1.5, radius: 95, halo: 15, mode: 'flicker' }); b.lamp({ x: x + 5, y: 4, z: z + 5, color: Neon.sodium, intensity: 0.9, radius: 16, halo: 2 });
}
const EDGE0 = -899;
export { rectAt };
