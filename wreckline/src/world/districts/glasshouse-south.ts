/**
 * GLASSHOUSE, south and east: Fountain Avenue with its water, the rail yard with the jump over the wagons and the underpass, the landing
 * strip of the mega jump, the open links to the ring, and lamps and small things for all outer streets.
 */
import type { V3 } from '../../core/types';
import type { Rng } from '../../core/rng';
import { inPoly, mat, rect, withMat, type Mat, type P2, type WorldBuilder } from '../builder';
import type { LaneGraph } from '../lanes';
import { along, curbside, deck, KERB, lengthOf } from '../roads';
import type { Terrain } from '../terrain';
import '../propdefs-rustwater'; // the forklift on the loading dock
import { line, put } from './furniture';
import type { CityKit } from './glasshouse-kit';
import { CORE_NODES, onHill } from './glasshouse-plan';
import { Led, Look, Neon, Pics, Tube } from './looks';
import { spot } from './ring-kit';

const PI = Math.PI, WHITE = mat(Led.warm, { kind: 7, glow: 0.5 }), STRIP = mat(Led.neutral, { kind: 7, glow: 0.45 });
export function south(b: WorldBuilder, kit: CityKit, map: LaneGraph, r: Rng): void { kit.lite = true; blocks(b, kit); fountains(b, kit, map); yard(b, kit); landing(b, kit); ringSide(b, kit); kit.lite = false; void r; }

// ------------------------------------------------------------------ houses
function blocks(b: WorldBuilder, kit: CityKit): void {
  type K = ('brick' | 'flats' | 'deco' | 'office' | 'glass' | 'ribbon')[]; const E = { hMin: 13, hMax: 48, wMin: 16, wMax: 26, depth: 18, kinds: ['office', 'glass', 'deco', 'ribbon', 'brick'] as K }, L = { hMin: 9, hMax: 20, wMin: 16, wMax: 28, depth: 16, kinds: ['brick', 'office', 'flats', 'brick'] as K };
  // between Beacon Street and Fountain Avenue
  kit.street('lumen', 1, [188, 4], [262, 1], E); kit.street('lumen', -1, [186, -28], [262, -30], E); kit.street('canal', -1, [186, 86], [226, 80], E); kit.street('gh_fountain', 1, [268, 18], [246, 62], { ...E, depth: 15 }); kit.street('halogen', 1, [188, -101], [298, -101], { ...E, hMax: 34 });
  // the Doorstop: a flat iron in the point between Beacon Street, Canal Row and the avenue
  kit.tower([[166, 178], [169.6, 180], [217, 124], [216, 113.6], [165, 119.6]], { skin: 'deco', h: 58, col: 0xbfae8e, col2: 0x3c3a34, fronts: [0, 1, 2, 3, 4], neon: 'sodium', podium: 2, setbacks: 0, crown: 'lantern', roof: 'none', edges: true, lit: 0.62 });
  // south of Canal Row, down to the avenue
  kit.street('beacon', 1, [133, 134], [140, 176], L); kit.street('gh_fountain', 1, [84, 262], [52, 285], L); kit.street('meridian', 1, [17, 250], [20, 276], { ...L, depth: 14 }); 
  // the far side of the avenue, from the hill to the ring road
  kit.street('gh_fountain', -1, [308, 22], [284, 66], { ...E, hMax: 30 }); kit.street('gh_fountain', -1, [130, 262], [44, 322], { ...L, hMax: 26, wMax: 34 }); kit.street('gh_buffer', -1, [196, 292], [300, 346], { ...L, wMax: 34 }); kit.street('meridian', 1, [44, 352], [54, 392], L); kit.street('meridian', -1, [2, 350], [14, 392], L);
}

// ------------------------------------------------------------------ Fountain Avenue: low basins in the middle, twin lamps, light in the water
function fountains(b: WorldBuilder, kit: CityKit, map: LaneGraph): void {
  const water = withMat(Look.water, { col: 0x15292a }); let k = 0;
  for (const s of map.segments) {
    if (s.road !== 'gh_fountain') continue; const L = lengthOf(s.pts);
    for (let q = 18; q < L - 12; q += 36) { const c = spot(s.pts, q); put(b, 'lamp_double', c.x, c.z, c.h + PI / 2, { y: c.y }); }
    for (let q = 24; q + 24 < L - 6; q += 36) {
      k++; // 0.1 m high: seen well, felt hardly
      for (let i = 0; i < 2; i++) { const a = spot(s.pts, q + i * 12), z = spot(s.pts, q + (i + 1) * 12), P = (c: typeof a, o: number, y: number): V3 => ({ x: c.x + c.rx * o, y: c.y + y, z: c.z + c.rz * o }); b.chunkAt(a.x, a.z); b.quad(P(a, -0.95, 0.1), P(a, 0.95, 0.1), P(z, 0.95, 0.1), P(z, -0.95, 0.1), water, 0, 0, 1, 3); for (const o of [-1.05, 1.05]) { const p = P(a, o, 0.08), u = P(z, o, 0.08); b.beam(p.x, p.y, p.z, u.x, u.y, u.z, 0.34, Look.stone, 0.22); if (i === 0) b.beam(p.x + (u.x - p.x) * 0.3, p.y + 0.115, p.z + (u.z - p.z) * 0.3, p.x + (u.x - p.x) * 0.7, p.y + 0.115, p.z + (u.z - p.z) * 0.7, 0.05, withMat(STRIP, { glow: 0.3 }), 0.02); } }
      const c = spot(s.pts, q + 12); if (k % 2) kit.steam.push({ x: c.x, y: c.y + 0.1, z: c.z }); b.lamp({ x: c.x, y: c.y + 0.8, z: c.z, color: Led.neutral, intensity: 0.5, radius: 9, halo: 0 });
    }
  }
  // one proper fountain on the corner everybody passes, across from the Doorstop
  b.at(272, 0, 121, 0, () => { b.cyl(0, 0, 0, 10, KERB, Look.plaza, { seg: 20 }); b.solid(0, KERB / 2, 0, 7.4, KERB / 2, 7.4, 'concrete'); b.cyl(0, 0, 0, 5, 0.7, Look.stone, { seg: 24, solid: 'wall' }); b.cyl(0, 0.7, 0, 4.4, 0.04, water, { seg: 24 }); b.cyl(0, 0.6, 0, 1, 1.6, Look.stone, { seg: 14, r2: 0.6 }); b.cyl(0, 2.2, 0, 0.5, 0.5, Look.stone, { seg: 16, r2: 2 }); b.cyl(0, 2.66, 0, 1.9, 0.05, water, { seg: 16 }); const S: V3[] = []; for (let i = 0; i <= 18; i++) { const a = (i / 18) * PI * 4; S.push({ x: Math.cos(a) * (1.1 - i * 0.045), y: 2.8 + i * 0.22, z: Math.sin(a) * (1.1 - i * 0.045) }); } b.tube(S, 0.12, Look.chrome); b.lamp({ x: 0, y: 2.4, z: 0, color: Led.cool, intensity: 1.2, radius: 16, halo: 0 }); }); kit.steam.push({ x: 272, y: 3, z: 121 });
}

// ------------------------------------------------------------------ the rail yard
export const YARD = { x: 330, ramp: [178, 195], h: 3.1, over: 205 } as const;
const TRACKS: readonly (readonly [number, number, number])[] = [[128, 262, 418], [134, 256, 424], [150, 246, 430], [156, 242, 432], [202, 232, 506], [208, 236, 506], [236, 208, 430], [242, 212, 426]];
export function southLand(t: Terrain): void { t.path([{ x: 474, y: 0, z: 205 }, { x: 512, y: 0, z: 205 }], 8, { surf: 'dirt', blend: 7 }); }
function yard(b: WorldBuilder, kit: CityKit): void {
  const rail = mat(0x9a9a98, { kind: 4, gloss: 0.7 }), sleeper = mat(0x5a4c40, { layer: 16, m: 3, col2: 0x43382f, gloss: 0.06 });
  for (const [z, x0, x1] of TRACKS) for (let x = x0; x < x1; x += 28) { const e = Math.min(x1, x + 28), c = (x + e) / 2, y = 0.03; b.chunkAt(c, z); b.quad({ x, y, z: z + 1.3 }, { x: e, y, z: z + 1.3 }, { x: e, y, z: z - 1.3 }, { x, y, z: z - 1.3 }, mat(0x857e74, { layer: 37, us: 3, vs: 3, col2: 0x5a5148 }), 0, 0, (e - x) / 3, 0.87); for (const o of [-0.72, 0.72]) b.beam(x, 0.13, z + o, e, 0.13, z + o, 0.1, rail, 0.16); b.det(() => { for (let q = x + 0.5; q < e; q += 1.5) b.quad({ x: q - 0.17, y: 0.06, z: z + 1.25 }, { x: q + 0.17, y: 0.06, z: z + 1.25 }, { x: q + 0.17, y: 0.06, z: z - 1.25 }, { x: q - 0.17, y: 0.06, z: z - 1.25 }, sleeper, 0, 0, 0.09, 0.8); }); }
  // wagons: [x, z, kind]. Every row leaves a gap at x 330, the line of the jump
  const W: [number, number, 'h' | 't' | 'f'][] = []; const row = (z: number, xs: number[], kinds: string) => xs.forEach((x, i) => W.push([x, z, kinds[i % kinds.length] as 'h'])); row(128, [272, 286.4, 300.8, 356, 370.4, 384.8], 'hht'); row(134, [264, 278.4, 292.8, 307.2, 372, 386.4, 400.8], 'thh'); row(150, [262, 276.4, 366, 380.4, 394.8, 409.2], 'tth'); row(156, [254, 290, 304.4, 352, 366.4, 402], 'hfh'); row(202, [252, 266.4, 280.8, 322.6, 337, 380, 394.4, 408.8], 'hthffhtt'); row(208, [246, 274, 288.4, 323, 337.4, 372, 386.4, 500], 'thhffthh'); row(236, [228, 242.4, 256.8, 290, 360, 374.4, 388.8], 'htthhf'); row(242, [222, 268, 282.4, 296.8, 352, 398], 'hht');
  const tint = [0x47606c, 0x74452f, 0x5a5854, 0x3f5648, 0x85663a]; W.forEach(([x, z, k], i) => { const o = { tint: tint[(i * 7) % 5] }, h = i % 3 ? 0 : PI; if (k === 'f') { b.model('rw_wagon_flat', x, 0.12, z, h, o); b.solid(x, 0.75, z, 6.6, 0.6, 1.35, 'metal'); } else put(b, k === 'h' ? 'wagon_hopper' : 'wagon_tank', x, z, h, { y: 0.12, ...o }); }); // the flat ones carry the jump, the others go over
  // the jump: planks up, over two tracks of flat wagons loaded with crates, down into the south lane
  const { x, h } = YARD, [za, zb] = YARD.ramp; b.chunkAt(x, za); { const w = 5, p = (X: number, y: number, z: number): V3 => ({ x: X, y, z }); b.quad(p(x + w, 0.03, za), p(x - w, 0.03, za), p(x - w, h, zb), p(x + w, h, zb), withMat(Look.wood, { m: 3 } as never), 0, 0, 3.4, 5.6); for (const s of [-1, 1]) { const X = x + s * w, q = [p(X, 0, za), p(X, 0, zb), p(X, h, zb), p(X, 0.03, za)]; s > 0 ? b.quad(q[1], q[0], q[3], q[2], Look.hazard) : b.quad(q[0], q[1], q[2], q[3], Look.hazard); b.beam(X, 0.1, za, X, h + 0.06, zb, 0.14, Tube.amber); } b.quad(p(x - w, 0, zb), p(x + w, 0, zb), p(x + w, h, zb), p(x - w, h, zb), Look.hazard, 0, 0, 3, 0.8); b.hull([p(x - w, 0, za), p(x + w, 0, za), p(x - w, h, zb), p(x + w, h, zb), p(x - w, -0.3, zb), p(x + w, -0.3, zb), p(x - w, -0.3, za), p(x + w, -0.3, za)], 'wood'); b.ground(rect(x - w, za, x + w, zb), (_x, z) => ((z - za) / (zb - za)) * h, true); }
  for (const [X, z] of [[319, 202], [324, 202], [333, 202], [340, 202], [320, 208], [327, 208], [335, 208], [341, 208]] as const) put(b, 'crate', X, z, X, { y: 1.36 });
  // masts with cold light, signals, a goods shed you can drive through
  for (const [X, z] of [[250, 142], [318, 142], [392, 142], [262, 176], [398, 176], [300, 222], [404, 222], [240, 262], [370, 262]] as const) { b.chunkAt(X, z); b.cyl(X, 0, z, 0.3, 13, Look.metal, { seg: 6, r2: 0.18, cap: false }); b.box(X, 13, z, 2.6, 0.3, 0.9, Look.metalDark); b.box(X, 12.9, z, 2.2, 0.1, 0.6, STRIP, { bottom: true, skipTop: true }); b.solid(X, 3, z, 0.3, 3, 0.3, 'wall'); b.lamp({ x: X, y: 12.6, z, color: X % 4 ? Led.cool : Led.warm, intensity: 2.3, radius: 42, halo: 3 }); }
  for (const [X, z, c] of [[348, 139, 'red'], [348, 161, 'green'], [416, 198, 'red'], [416, 212, 'green'], [312, 246, 'red']] as const) { b.chunkAt(X, z); b.beam(X, 0, z, X, 4.6, z, 0.16, Look.metal); b.box(X, 4.2, z, 0.5, 1.3, 0.4, Look.metalDark); b.box(X - 0.27, 4.9, z, 0.08, 0.3, 0.3, Tube[c]); b.box(X + 0.27, 4.9, z, 0.08, 0.3, 0.3, Tube[c]); b.lamp({ x: X, y: 4.9, z, color: Neon[c], intensity: 0.5, radius: 9, halo: 1.8 }); }
  const S = { x0: 252, x1: 312, z0: 254, z1: 276, h: 7.4 }; b.chunkAt(282, 265); for (const z of [S.z0, S.z1]) { b.box((S.x0 + S.x1) / 2, 0, z, S.x1 - S.x0, S.h, 0.5, Look.corrugated, { solid: 'wall', aoBase: 0.5 }); b.box((S.x0 + S.x1) / 2, S.h - 0.05, z, S.x1 - S.x0 + 0.2, 0.3, 0.62, Look.metalDark); }
  for (let i = 0; i < 6; i++) { const a = S.x0 + i * 10, c = a + 10, m = Look.corrugated, zc = (S.z0 + S.z1) / 2; b.quad({ x: a, y: S.h, z: S.z1 }, { x: c, y: S.h, z: S.z1 }, { x: c, y: S.h + 3, z: zc }, { x: a, y: S.h + 3, z: zc }, m, 0, 0, 3.3, 3.8); b.quad({ x: c, y: S.h, z: S.z0 }, { x: a, y: S.h, z: S.z0 }, { x: a, y: S.h + 3, z: zc }, { x: c, y: S.h + 3, z: zc }, m, 0, 0, 3.3, 3.8); b.quad({ x: a, y: S.h - 0.1, z: S.z0 }, { x: c, y: S.h - 0.1, z: S.z0 }, { x: c, y: S.h - 0.1, z: S.z1 }, { x: a, y: S.h - 0.1, z: S.z1 }, Look.metalDark, 0, 0, 1, 1, 0.6, 0.6); b.box((a + c) / 2, S.h - 0.4, zc, 5, 0.12, 0.2, STRIP, { bottom: true, skipTop: true }); b.lamp({ x: (a + c) / 2, y: 5.4, z: zc, color: i % 2 ? Led.neutral : Led.warm, intensity: 1.4, radius: 15, halo: 0 }); }
  for (const X of [S.x0, S.x1]) b.at(X, 0, 265, X < 280 ? PI / 2 : -PI / 2, () => { b.box(0, 5.6, 0, 22, 1.9, 0.5, Look.metalDark, { bottom: true }); kit.letters('GOODS IN BADS OUT', 0, 6, -0.36, 0, 1, Tube.amber); });
  for (const [t, X, z, hd] of [['crate', 266, 257, 0], ['crate', 267.6, 257, 0.2], ['pallet', 280, 272.6, 0], ['forklift', 300, 258, 0.8], ['container_small', 288, 257.4, 0], ['barrel', 296, 273, 0], ['barrel', 297.2, 273.2, 0], ['crate', 274, 273, 0.4], ['fence_wood', 262, 265, PI / 2], ['fence_wood', 262, 262.4, PI / 2], ['fence_wood', 262, 267.6, PI / 2], ['container_small', 236, 168, 0.3], ['container_small', 420, 172, 1.2], ['pipe_stack', 270, 186, 1.5], ['pipe_stack', 274, 184, 1.5], ['generator', 352, 186, 0], ['tyre_stack', 316, 176, 0], ['tyre_stack', 344, 176, 0], ['sign_arrow', 323, 175, PI], ['sign_arrow', 337, 175, PI], ['portable_toilet', 244, 188, 0.4], ['crate', 296, 218, 0], ['crate', 360, 220, 0.3], ['barrel', 412, 188, 0], ['barrel', 413.4, 188.2, 0], ['barrel', 412.6, 189.4, 0], ['cone', 321, 100, 0], ['cone', 339, 100, 0], ['cone', 321, 112, 0], ['cone', 339, 112, 0], ['neon_sign_post', 318, 97.6, 0], ['dumpster', 318, 252, 0], ['floodlight', 430, 262, 0.7]] as const) put(b, t, X, z, hd);
  // the underpass: Buffer Street dives below the through tracks
  deck(b, { pts: [{ x: 427, y: 0.02, z: 205 }, { x: 439, y: 0.02, z: 205 }, { x: 451, y: 0.02, z: 205 }, { x: 463, y: 0.02, z: 205 }, { x: 475, y: 0.02, z: 205 }], halfWidth: 7.6, thick: 0.9, ground: b.groundY, paint: false, solidBelow: 0.9, columns: 0 });
  trough(b, kit);
  for (const s of [-1, 1]) b.at(451, 0, 205 + s * 7.7, s > 0 ? PI : 0, () => { b.box(0, -0.9, 0, 26, 1.7, 0.3, Look.hazard, { bottom: true }); kit.letters('LOW BRIDGE  LOWER STANDARDS', 0, 1.1, -0.1, 0, 0.8, Tube.amber); b.lamp({ x: 0, y: -1.4, z: -2, color: Led.warm, intensity: 1.6, radius: 18, halo: 0 }); }); b.lamp({ x: 451, y: -1.4, z: 205, color: Led.neutral, intensity: 1.2, radius: 15, halo: 0 });
  // where the tracks go: a portal in the hill, with a train already in it
  b.chunkAt(507, 205); for (const s of [-1, 1]) b.box(507, -0.5, 205 + s * 9.4, 4, 9, 4.4, Look.concrete, { bevel: 0.2, solid: 'wall', aoBase: 0.5 }); b.box(507, 6.6, 205, 4, 2.4, 15, Look.concrete, { bottom: true, bevel: 0.15, solid: 'wall' }); b.wall(508.6, 198, 508.6, 212, 0, 6.7, Look.black); b.solid(509, 3.4, 205, 0.4, 3.4, 7.4, 'wall'); b.at(504.8, 0, 205, PI / 2, () => kit.letters('DEPOT', 0, 7.1, 0, 0, 1.3, Tube.green)); b.lamp({ x: 501, y: 5, z: 205, color: Neon.green, intensity: 1, radius: 16, halo: 0 });
  b.spawn('yard', 330, 112, PI);
}

/** Concrete sides of the cutting: land below the sea is not drawn by the terrain. */
function trough(b: WorldBuilder, kit: CityKit): void {
  const l = kit.middle('gh_buffer').filter((p) => p.x > 415 && p.z > 116 && p.z < 300), m = withMat(Look.concrete, { col: 0x807d77 });
  for (const s of [-1, 1]) for (let i = 0; i + 1 < l.length; i++) { const row = (k: number): V3[] => { const a = l[Math.max(0, k - 1)], c = l[Math.min(l.length - 1, k + 1)], d = Math.hypot(c.x - a.x, c.z - a.z), nx = -(c.z - a.z) / d, nz = (c.x - a.x) / d; return [9.4, 12.2, 15.2, 18.4, 21.8].map((o, j) => { const x = l[k].x + nx * o * s, z = l[k].z + nz * o * s; return { x, y: j ? b.groundY(x, z) + (j < 4 ? 0.06 : 0) : l[k].y - 0.03, z }; }); }; const P = row(i), R = row(i + 1); b.chunkAt(l[i].x, l[i].z); for (let j = 0; j + 1 < P.length; j++) {
      if (j && Math.min(P[j].y, P[j + 1].y, R[j].y, R[j + 1].y) > -1.9) continue; // the land is drawn here, in the same concrete (back-lots.ts); it is only missing below the sea
      s > 0 ? b.strip([P[j], R[j]], [P[j + 1], R[j + 1]], m) : b.strip([P[j + 1], R[j + 1]], [P[j], R[j]], m);
    } }
}

// ------------------------------------------------------------------ the landing strip
/** Edge lamp of a runway: a cast foot bolted to the ground, a short neck, a small glass dome. By day a dark thing with dull glass, at night a point of colour. */
const RUN = { white: mat(0xdfe6ee, { kind: 7, glow: 0.56, gloss: 0.6 }), green: mat(0x3fae7c, { kind: 7, glow: 0.56, gloss: 0.6 }), red: mat(0xb8362c, { kind: 7, glow: 0.56, gloss: 0.6 }) };
function runwayLamp(b: WorldBuilder, m: Mat): void {
  b.cyl(0, -0.02, 0, 0.135, 0.055, Look.metalDark, { seg: 10, r2: 0.11 }); b.cyl(0, 0.035, 0, 0.062, 0.04, Look.metal, { seg: 8, cap: false }); b.cyl(0, 0.075, 0, 0.058, 0.045, m, { seg: 8, r2: 0.05, cap: false }); b.cyl(0, 0.12, 0, 0.05, 0.022, m, { seg: 8, r2: 0.022 });
}
function landing(b: WorldBuilder, kit: CityKit): void {
  const l = kit.middle('lumen').filter((p) => p.x > 320 && p.x < 536); const L = lengthOf(l), m = withMat(Tube.green, { variant: 'road', glow: 0.55 });
  for (let q = 4; q < L; q += 12) for (const s of [-1, 1]) { const c = spot(l, q, s * 12.4); b.at(c.x, b.groundY(c.x, c.z), c.z, c.h, () => runwayLamp(b, q > L - 60 ? RUN.red : q % 24 < 12 ? RUN.white : RUN.green)); }
  for (let q = 30; q < L - 40; q += 46) { const at = (u: number, o: number): V3 => { const c = spot(l, u, o); return { x: c.x, y: c.y + 0.03, z: c.z }; }; for (const s of [-1, 1]) { b.chunkAt(at(q, 0).x, at(q, 0).z); const A = at(q, 0), B = at(q + 4, s * 5), C = at(q + 5.2, s * 5), D = at(q + 1.2, 0); s > 0 ? b.quad(B, A, D, C, m) : b.quad(A, B, C, D, m); } }
  const c = spot(l, 16, 0); b.at(c.x, b.groundY(c.x, c.z), c.z, -PI / 2, () => { for (const s of [-1, 1]) b.box(s * 15, -0.4, 0, 0.6, 9, 0.6, Look.metal, { solid: 'wall' }); b.box(0, 7, 0, 31, 1.9, 0.5, Look.metalDark, { bottom: true }); kit.letters('THANK YOU FOR LANDING', 0, 7.45, -0.27, 0, 1.0, Tube.green); kit.letters('ARRIVALS UP THERE', 0, 7.45, 0.27, PI, 1.0, WHITE); });
  for (const [t, x, z, h] of [['bus_shelter', 336, -34, 0], ['crate', 356, 14, 0.2], ['crate', 357.5, 14.3, 0], ['fruit_stall', 372, 22, 0.6], ['fence_wood', 420, 26, 0.3], ['fence_wood', 422.6, 26.8, 0.3], ['noodle_stall', 398, -44, 2], ['floodlight', 350, 40, 2.4], ['floodlight', 350, -58, 0.6]] as const) put(b, t, x, z, h);
}

// ------------------------------------------------------------------ between the last houses and the ring: things to land on
function ringSide(b: WorldBuilder, kit: CityKit): void {
  const B = Pics.billboards;
  // under the Dockview kicker: a row of mattresses that turned out to be crates
  for (let i = 0; i < 3; i++) { put(b, 'crate', -420, -78 + i * 7, i); put(b, 'pallet', -404, -76 + i * 6, i); } line(b, 'fence_wood', -388, -84, -388, -56, 2.7, PI / 2); put(b, 'floodlight', -398, -96, -0.6); put(b, 'floodlight', -398, -44, -2.4); line(b, 'glass_panel', -374, -76, -374, -64, 2.9, PI / 2);
  // Skyline kicker, Eastbank kicker, Southbank kicker
  line(b, 'fence_chain', 231, -352, 249, -352, 3.1, 0); put(b, 'container_small', 232, -368, 0.4); put(b, 'crate', 240, -372, 0); put(b, 'crate', 241.6, -372, 0.4); put(b, 'fruit_stall', 246, -340, 0); put(b, 'floodlight', 218, -358, -1);
  line(b, 'fence_wood', 452, -278, 452, -250, 2.7, PI / 2); put(b, 'tyre_stack', 462, -264, 0); put(b, 'tyre_stack', 462, -260, 0); put(b, 'crate', 440, -268, 0.2); put(b, 'floodlight', 446, -288, -0.8);
  line(b, 'barrel', 308, 376, 322, 376, 4.6, 0); line(b, 'fence_metal', 308, 362, 322, 362, 2.8, 0); put(b, 'container_small', 296, 372, 0.8); put(b, 'floodlight', 334, 370, 0.8); put(b, 'pipe_stack', 315, 356, 1.57);
  // adverts along the two flat links, read from the ring as well
  for (const [x, z, h, i] of [[-372, 10, PI - 0.5, 4], [-404, 70, 0.4, 5], [-20, 398, 0.9, 7], [-300, 408, 0.3, 2], [356, -52, 2.6, 0]] as const) { const y = b.groundY(x, z); kit.billboard(x, y + 5, z, h, 15, 7.5, B[i], { legs: 5.6 }); b.at(x, y, z, h, () => { for (const s of [-1, 1]) b.solid(s * 5.2, 2.4, 0.8, 0.4, 2.6, 1.4, 'wall'); }); }
}

// ------------------------------------------------------------------ lamps, lights and small things along the outer streets
export function furnish(b: WorldBuilder, g: LaneGraph, r: Rng): void {
  const core = (i: number) => CORE_NODES.has(g.junctions[i]?.node ?? '');
  for (const s of g.segments) {
    if (core(s.fromJunction) && core(s.toJunction)) continue; const link = s.road === 'lumen' && (s.pts[0].x < -330 || s.pts[0].x > 300), buf = s.road === 'gh_buffer', L = lengthOf(s.pts);
    for (const side of [1, -1] as const) {
      const P = (o: number, f: (x: number, z: number, h: number, q: number) => void, step: number, start: number) => curbside(s, side, step, o, (x, z, h, q) => { if (b.isClear(x, z, 1.4)) f(x, z, h, q); }, start, 4);
      if (s.road !== 'gh_fountain') P(link || buf ? 1.4 : 1.05, (x, z, h) => { if (link && x > 338) return; put(b, 'lamp', x, z, h); }, buf ? 62 : 46, side > 0 ? 10 : 29);
      if (link || buf) continue;
      let k = r.int(0, 9); P(1.2, (x, z, h, q) => { const w = k++ % 9; if (q < 14 || q > L - 14) return; put(b, (['bin', 'parking_meter', 'parking_meter', 'hydrant', 'newsbox', 'planter', 'mailbox', 'bench', 'phonebox'] as const)[w], x, z, h); }, 52, side > 0 ? 18 : 38);
    }
  }
  // a lamp on wires over the middle of every outer crossing, far above any jump
  for (const j of g.junctions) if (j.kind === 'junction' && !CORE_NODES.has(j.node) && j.node.startsWith('gh_')) { const { x, y, z } = j.pos; b.chunkAt(x, z); b.box(x, y + 11, z, 1.1, 0.16, 0.5, Look.metalDark, {}); b.box(x, y + 10.92, z, 0.9, 0.08, 0.36, STRIP, { bottom: true, skipTop: true }); for (const a of j.arms.slice(0, 2)) { const o = a.left, q = j.arms[(j.arms.indexOf(a) + 2) % j.arms.length].left; b.whole(() => { for (const c of [o, q]) b.beam(c.x + (c.x - x) * 0.25, y + 12.6, c.z + (c.z - z) * 0.25, x, y + 11.3, z, 0.06, Look.black); }); } b.lamp({ x, y: y + 10.6, z, color: Led.warm, intensity: 2.1, radius: 31, halo: 2 }); }
  for (const j of g.junctions) if (j.signal >= 0 && !CORE_NODES.has(j.node)) for (const a of j.arms) { if (!a.lanesIn.length) continue; const rx = a.left.x - a.pos.x, rz = a.left.z - a.pos.z, l = Math.hypot(rx, rz), x = a.left.x + (rx / l) * 0.9 - a.dir.x * 0.2, z = a.left.z + (rz / l) * 0.9 - a.dir.z * 0.2; if (b.isClear(x, z)) put(b, 'trafficlight', x, z, Math.atan2(-a.dir.x, -a.dir.z)); }
}
void inPoly; void along; void onHill; type _P = P2;
