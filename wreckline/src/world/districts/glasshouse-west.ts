/**
 * GLASSHOUSE, west: the low brick quarter. The subway you can drive, the night market, and the roof route: up the market hall, over Canal Row,
 * along two roofs and down to Fountain Avenue. The broken west end of the Skyway drops on to the second roof.
 */
import type { V3 } from '../../core/types';
import type { Rng } from '../../core/rng';
import { headingOf } from '../../core/math';
import { mat, rect, withMat, type P2, type WorldBuilder } from '../builder';
import { KERB, type Zone } from '../roads';
import { line, put } from './furniture';
import type { CityKit } from './glasshouse-kit';
import { ROOFS, SUB, subwayLine } from './glasshouse-plan';
import { Led, Look, Neon, Pics, Screen, Tube, type TubeId } from './looks';

const PI = Math.PI, WHITE = mat(Led.warm, { kind: 7, glow: 0.5 }), STRIP = mat(Led.neutral, { kind: 7, glow: 0.45 }), BLUE = withMat(Look.frame, { col: 0x1c4a86 });
/** Holes for the stairs of the subway, and the paving of the market. For groundwork(). */
export const westZones = (): { at: P2; zone: Zone }[] => {
  const { x, hw, n0, n1, s0, s1 } = SUB, w = hw + 0.6; return [
    { at: [x, -190], zone: { pts: rect(x - w, n0 + 3.4, x + w, n1).reverse(), mat: Look.asphalt, open: true } }, { at: [x, 70], zone: { pts: rect(x - w, s1, x + w, s0 - 3.4).reverse(), mat: Look.asphalt, open: true } },
    { at: [-236, 80], zone: { pts: [[-262, 61], [-166, 61], [-166, 104], [-262, 107]], mat: Look.plazaDark } }, { at: [-214, -40], zone: { pts: rect(-262, -66, -192, -6), mat: Look.asphaltOld, surface: 'asphalt' } },
    { at: [-214, 280], zone: { pts: [[-262, 262], [-26, 252], [-26, 288], [-262, 312]], mat: Look.asphaltOld, surface: 'asphalt' } },
  ];
};
export function west(b: WorldBuilder, kit: CityKit, r: Rng): void { kit.lite = true; subway(b, kit); market(b, kit, r); roofs(b, kit); streets(kit); backyards(b, kit); kit.lite = false; }

// ------------------------------------------------------------------ the subway
function subway(b: WorldBuilder, kit: CityKit): void {
  const { x, hw, y, h, n0, n1, s1, s0, st0, st1 } = SUB, T = withMat(Look.tile, { col: 0xc9c5b6, col2: 0x3a5f58 }), dark = withMat(Look.concreteDark, { col: 0x8b8882 }), road = withMat(Look.concreteFloor, { col: 0x5a5955 });
  /** Both walls between two places; q0, q1 = floor there; top = level of the wall head. */
  const walls = (za: number, zb: number, ya: number, yb: number, top: number, W: number, m = T): void => { b.chunkAt(x, (za + zb) / 2); const l = Math.abs(zb - za); for (const s of [-1, 1]) { const X = x + s * W, A = { x: X, y: ya - 0.05, z: za }, B = { x: X, y: yb - 0.05, z: zb }, flip = s > 0 !== zb > za, p = flip ? [B, A] : [A, B]; b.quad(p[0], p[1], { ...p[1], y: top }, { ...p[0], y: top }, m, 0, 0, l / m.us, (top - Math.min(ya, yb)) / m.vs, 0.7, 1); b.solid(X + s * 0.5, (top + y) / 2 - 1, (za + zb) / 2, 0.5, (top - y) / 2 + 1.2, l / 2, 'wall'); } };
  const floor = (za: number, ya: number, zb: number, yb: number, W: number): void => { // za > zb: walking north
    const l = Math.hypot(za - zb, ya - yb); b.chunkAt(x, (za + zb) / 2); b.strip([{ x: x - W, y: ya, z: za }, { x: x - W, y: yb, z: zb }], [{ x: x + W, y: ya, z: za }, { x: x + W, y: yb, z: zb }], road); b.at(x, (ya + yb) / 2, (za + zb) / 2, 0, () => b.solid(0, -0.3, 0, W + 0.4, 0.3, l / 2 + 0.15, 'concrete'), Math.atan2(yb - ya, za - zb));
  };
  const lid = (za: number, zb: number, W: number, yy = y + h): void => { b.chunkAt(x, (za + zb) / 2); b.quad({ x: x - W, y: yy, z: zb }, { x: x + W, y: yy, z: zb }, { x: x + W, y: yy, z: za }, { x: x - W, y: yy, z: za }, dark, 0, 0, W / 2, Math.abs(za - zb) / 5, 0.7, 0.7); b.solid(x, yy + 0.4, (za + zb) / 2, W, 0.4, Math.abs(za - zb) / 2, 'concrete'); };
  // two ramps dressed as stairs: pale nosings every metre and a half, brass strip lights in the walls
  for (const [mouth, foot, name] of [[n0, n1, 'SUBWAY'], [s0, s1, 'SUBWAY']] as const) {
    const up = Math.sign(mouth - foot), L = Math.abs(mouth - foot), Y = (z: number) => y + ((z - foot) / (mouth - foot)) * (KERB - y); if (up > 0) floor(mouth, KERB, foot, y, hw); else floor(foot, y, mouth, KERB, hw);
    walls(mouth - up * 3.4, foot, KERB - 0.7, y, KERB + 0.02, hw + 0.1); b.ground(rect(x - hw, Math.min(mouth, foot), x + hw, Math.max(mouth, foot)), (_x, z) => Math.min(KERB, Y(z)), true);
    b.chunkAt(x, (mouth + foot) / 2); for (let q = 2; q < L - 1; q += 1.5) { const z = mouth - up * q, yy = Y(z) + 0.02, zz = z - up * 0.22; b.quad({ x: x - hw, y: Y(Math.max(z, zz)) + 0.02, z: Math.max(z, zz) }, { x: x + hw, y: Y(Math.max(z, zz)) + 0.02, z: Math.max(z, zz) }, { x: x + hw, y: Y(Math.min(z, zz)) + 0.02, z: Math.min(z, zz) }, { x: x - hw, y: Y(Math.min(z, zz)) + 0.02, z: Math.min(z, zz) }, Look.paintWhite, 0, 0, 3, 0.05, 0.75, 0.75); void yy; }
    for (const s of [-1, 1]) { b.beam(x + s * hw, KERB + 1, mouth - up * 4, x + s * hw, y + 1.1, foot, 0.08, Tube.warm); b.box(x + s * (hw + 0.45), KERB, (mouth + foot) / 2 - up * 1.7, 0.5, 0.95, L - 3.4, Look.tile, { solid: 'wall' }); b.beam(x + s * (hw + 0.45), KERB + 1.02, mouth - up * 3.4, x + s * (hw + 0.45), KERB + 1.02, foot, 0.1, Look.metal); }
    b.box(x, KERB, foot + up * 0.3 - up * 0.3, hw * 2 + 1.4, 1.1, 0.5, Look.tile, { solid: 'wall' }); b.wall(x + (up > 0 ? -hw : hw), foot, x + (up > 0 ? hw : -hw), foot, y + h, KERB, T, 0, 0.8, 1);
    // the big sign over the way in
    b.at(x, KERB, mouth - up * 3.2, up > 0 ? PI : 0, () => { for (const s of [-1, 1]) b.box(s * (hw + 0.5), 0, 0, 0.7, 6.8, 0.7, Look.metalDark, { solid: 'wall' }); b.box(0, 5.4, 0, hw * 2 + 2, 1.8, 0.5, BLUE, { bottom: true }); kit.letters(name, 0, 5.8, -0.28, 0, 1.0, STRIP); b.lamp({ x: 0, y: 4.6, z: -2.5, color: Led.neutral, intensity: 1.4, radius: 16, halo: 0 }); });
    for (const q of [10, 26]) if (q < L) b.lamp({ x, y: Y(mouth - up * q) + 3, z: mouth - up * q, color: Led.warm, intensity: 1.1, radius: 13, halo: 0 });
  }
  // running tunnel, with light rings
  for (const [za, zb] of [[st0, n1], [s1, st1]] as const) { floor(za, y, zb, y, hw); walls(za, zb, y, y, y + h, hw + 0.1); lid(za, zb, hw + 0.1); const n = Math.max(2, Math.round((za - zb) / 13)); for (let i = 0; i < n; i++) { const z = za - ((i + 0.5) * (za - zb)) / n, X = hw - 0.05; b.chunkAt(x, z); b.tube([{ x: x - X, y: y + 0.3, z }, { x: x - X, y: y + h - 0.12, z }, { x: x + X, y: y + h - 0.12, z }, { x: x + X, y: y + 0.3, z }], 0.3, Look.concreteDark); b.box(x, y + h - 0.32, z + 3, 0.3, 0.1, 5, STRIP, { bottom: true, skipTop: true }); b.lamp({ x, y: y + h - 1, z, color: i % 2 ? Led.neutral : Led.warm, intensity: 1.5, radius: 15, halo: 0 }); } }
  // the station: a train that has given up on the left, a platform on the right that you can drive along
  const W = 13, len = st1 - st0; floor(st1, y, st0, y, W); lid(st1, st0, W, y + h + 0.6); b.chunkAt(x, (st0 + st1) / 2);
  for (const s of [-1, 1]) { const X = x + s * W, a = s > 0 ? st0 : st1, c = s > 0 ? st1 : st0; b.wall(X, a, X, c, y, y + h + 0.6, withMat(T, { col: s > 0 ? 0xc4c0b2 : 0xb4b6b0 }), 0, 0.7); b.solid(X + s * 0.5, y + 3, (st0 + st1) / 2, 0.5, 3.6, len / 2, 'wall'); b.beam(X - s * 0.1, y + 4.7, st0, X - s * 0.1, y + 4.7, st1, 0.08, STRIP); for (const z of [st0, st1]) { b.wall(z === st0 ? x + (s > 0 ? hw : -W) : x + (s > 0 ? W : -hw), z, z === st0 ? x + (s > 0 ? W : -hw) : x + (s > 0 ? hw : -W), z, y, y + h + 0.6, T, 0, 0.7); b.solid(x + (s * (hw + W)) / 2, y + 3, z + (z === st0 ? -0.5 : 0.5), (W - hw) / 2, 3.6, 0.5, 'wall'); } }
  const py = y + 0.55, px = x + 9.7; { const m = Look.plaza, a = st1 - 5, c = st0 + 5, X0 = px - 3.1, X1 = x + W; b.flat(rect(X0, c, X1, a), py, m); b.strip([{ x: X0, y: y + 0.01, z: st1 - 0.3 }, { x: X0, y: py, z: a }], [{ x: X1, y: y + 0.01, z: st1 - 0.3 }, { x: X1, y: py, z: a }], m); b.strip([{ x: X0, y: py, z: c }, { x: X0, y: y + 0.01, z: st0 + 0.3 }], [{ x: X1, y: py, z: c }, { x: X1, y: y + 0.01, z: st0 + 0.3 }], m); b.quad({ x: X0, y, z: c }, { x: X0, y, z: a }, { x: X0, y: py, z: a }, { x: X0, y: py, z: c }, Look.hazard, 0, 0, len / 4, 0.14); b.hull([[st1 - 0.3, y], [a, py], [c, py], [st0 + 0.3, y]].flatMap(([z, yy]) => [X0, X1].map((X) => ({ x: X, y: yy, z }))).concat([st1 - 0.3, st0 + 0.3].flatMap((z) => [X0, X1].map((X) => ({ x: X, y: y - 0.4, z })))), 'concrete'); }
  for (let i = 0; i < 4; i++) b.model('gh_subway', x - 10, y - 0.7, st0 + 9 + i * 16.6, i % 2 ? PI : 0); b.solid(x - 10, y + 1.6, (st0 + st1) / 2, 1.5, 1.9, len / 2 - 8, 'metal');
  for (let i = 0; i < 6; i++) { const z = st0 + 7 + i * ((len - 14) / 5); for (const s of [-1, 1]) { b.box(x + s * (hw + 0.15), y, z, 0.7, h + 0.6, 0.7, withMat(T, { col: 0x3f625c }), { solid: 'wall', skipTop: true }); b.det(() => b.box(x + s * (hw + 0.15), y, z, 0.76, 1, 0.76, Look.hazard, { skipTop: true })); } b.box(x, y + h + 0.4, z + 6, 0.24, 0.12, 7, STRIP, { bottom: true, skipTop: true }); b.lamp({ x: x + 3, y: y + 5, z: z + 5, color: i % 2 ? Led.neutral : Led.warm, intensity: 2.1, radius: 19, halo: 0 }); b.box(x + 9.6, y + h + 0.35, z + 6, 0.2, 0.12, 6, STRIP, { bottom: true, skipTop: true }); b.lamp({ x: x - 9, y: y + 4, z: z + 5, color: Led.cool, intensity: 1, radius: 12, halo: 0 }); }
  for (const z of [-74, -50, -26]) { b.at(x + W - 0.08, y + 2.6, z, PI / 2, () => { b.box(0, -0.2, 0.02, 11, 1.5, 0.12, BLUE); kit.letters('LOST PROPERTY', 0, 0.22, -0.06, 0, 0.66, STRIP); }); b.sign(x + W - 0.06, z - 9, x + W - 0.06, z - 11.4, y + 1.2, y + 4.2, Screen.poster, Pics.posters[Math.abs(z) % 5]); }
  for (const [t, dx, z, hd] of [['noodle_stall', 11.4, -38, PI / 2], ['vending_machine', 12.2, -62, PI / 2], ['vending_machine', 12.2, -63.3, PI / 2], ['bench', 12.1, -68, PI / 2], ['bench', 12.1, -32, PI / 2], ['newsbox', 12.2, -54, PI / 2], ['bin', 12, -45, 0], ['phonebox', 11.9, -80, PI / 2], ['crate', 8.6, -20, 0.3], ['crate', 9.8, -20.4, 0.1]] as const) put(b, t, x + dx, z, hd, { y: py }); line(b, 'cone', x - 5.4, -84, x - 5.4, -76, 4, 0, { y }); line(b, 'barrier', x - 5, 6, x + 5, 6, 3.3, 0, { y });
  b.det(() => { for (const s of [-2.2, 2.2]) for (const q of [-0.72, 0.72]) b.beam(x + s + q, y + 0.04, s1, x + s + q, y + 0.04, n1, 0.09, Look.chrome); }); b.spawn('subway', x, -110, PI, y); void subwayLine;
}

// ------------------------------------------------------------------ the night market
function market(b: WorldBuilder, kit: CityKit, r: Rng): void {
  const hues: TubeId[] = ['warm', 'red', 'warm', 'red'];
  // a roof of lanterns from house to house
  for (let i = 0; i < 9; i++) { const x = -258 + i * 11.4; if (Math.abs(x - ROOFS.x) < 9) continue; kit.cable({ x, y: 9.4, z: 61 }, { x: x + 3, y: 9, z: 106 }, 2, { lanterns: 7, hues: i % 2 ? hues : ['warm', 'warm', 'red', 'warm'] }); }
  // the gate of the market on Tanner Street, opposite the alley, and the one on Canal Row
  for (const [x, z, h, w] of [[-163.6, 65, PI / 2, 12.6], [-251, 107.4, 0.04, 17]] as const) b.at(x, KERB, z, h + (x > -200 ? -PI : PI), () => { const red = mat(0x662519, { layer: 32, m: 1.2, col2: 0x481a12, gloss: 0.4 }); for (const s of [-1, 1]) { b.box((s * w) / 2, 0, 0, 0.62, 7.4, 0.62, red, { bevel: 0.05 }); b.box((s * w) / 2, 0, 0, 0.9, 0.7, 0.9, Look.granite, { bevel: 0.05 }); b.solid((s * w) / 2, 3.7, 0, 0.45, 3.7, 0.45, 'wall'); b.box((s * w) / 2, 6.6, 0, 0.8, 0.14, 0.8, Look.metalDark, { bottom: true }); b.box((s * w) / 2, 7.4, 0, 1.5, 0.5, 1.5, Look.metalDark); } b.box(0, 5.4, 0, w + 0.6, 0.4, 0.7, red, { bottom: true }); b.box(0, 5.8, 0, w - 0.6, 1.3, 0.36, Look.frame); b.box(0, 7.1, 0, w + 3.4, 0.45, 1.2, red, { bottom: true }); for (const s of [-1, 1]) b.at(0, 5.98, s * 0.3, s > 0 ? PI : 0, () => kit.letters('NIGHT MARKET', 0, 0, 0, 0, 0.84, Tube.amber)); for (const s of [-1, 1]) { kit.lantern((s * w) / 2.9, 5.35, 0, 0.5); } b.lamp({ x: 0, y: 4.6, z: 0, color: Led.warm, intensity: 1.4, radius: 15, halo: 0 }); });
  // stalls in two crooked rows with a lane between them: along the alley line, then under the hall
  for (const [t, x, z, h] of [
    ['noodle_stall', -172, 74.4, 0.1], ['fruit_stall', -178, 75.6, 0], ['noodle_stall', -184.5, 80, -0.5], ['fruit_stall', -189, 85.6, -0.7], ['kiosk', -177, 98, PI], ['fruit_stall', -184, 101, PI], ['noodle_stall', -191.5, 102.6, PI + 0.2], ['fruit_stall', -171, 94, PI * 0.8],
    ['noodle_stall', -236, 88, 0], ['fruit_stall', -243, 87.6, 0.1], ['kiosk', -250, 88, 0.2], ['fruit_stall', -257.6, 92, -1.2], ['noodle_stall', -258, 98.6, -1.6], ['fruit_stall', -229, 105.4, PI], ['noodle_stall', -236.4, 105.6, PI], ['noodle_stall', -244, 72, PI], ['fruit_stall', -237, 71.4, PI], ['kiosk', -252, 71, 2.4],
  ] as const) put(b, t, x, z, h);
  for (let i = 0; i < 6; i++) { const x = -230 - (i % 3) * 8.6, z = 78.4 + Math.floor(i / 3) * 3.8 - (i % 2); put(b, 'table_umbrella', x, z, i); put(b, 'cafe_chair', x + 1.7, z + 0.4, 1.2 + i); } for (const [x, z] of [[-168, 72], [-198, 74], [-226, 70], [-261, 82], [-200, 104.6]]) put(b, 'crate', x, z, x); put(b, 'crate', -199, 75.4, 0.6); line(b, 'crate', -226, 101.6, -226, 104.6, 1.5, 0.2);
  put(b, 'neon_sign_post', -167.6, 71.6, PI / 2); put(b, 'neon_sign_post', -242, 106.4, 0); kit.steam.push({ x: -184, y: 0.2, z: 78 }, { x: -240, y: 0.2, z: 90 }, { x: -230, y: 0.2, z: 104 }); void r;
}

// ------------------------------------------------------------------ the roof route
function roofs(b: WorldBuilder, kit: CityKit): void {
  const { x, hw, z0, lip, yLip, r1, y1, r2, y2, foot } = ROOFS, fl = Look.concreteFloor, wall = Look.brick;
  /** Sloping slab between two heights, walking south. solid = down to the ground. */
  const slab = (za: number, ya: number, zb: number, yb: number, W: number, under = 0.45): void => { const l = Math.hypot(zb - za, yb - ya); b.chunkAt(x, (za + zb) / 2); b.strip([{ x: x + W, y: ya, z: za }, { x: x + W, y: yb, z: zb }], [{ x: x - W, y: ya, z: za }, { x: x - W, y: yb, z: zb }], fl); b.quad({ x: x - W, y: ya - under, z: za }, { x: x + W, y: ya - under, z: za }, { x: x + W, y: yb - under, z: zb }, { x: x - W, y: yb - under, z: zb }, Look.concreteDark, 0, 0, 3, l / 5, 0.5, 0.5); for (const s of [-1, 1]) { const X = x + s * W, a = { x: X, z: za }, c = { x: X, z: zb }, p = s > 0 ? [c, a, zb, za, yb, ya] : [a, c, za, zb, ya, yb]; b.quad({ x: X, y: (p[4] as number) - under, z: p[2] as number }, { x: X, y: (p[5] as number) - under, z: p[3] as number }, { x: X, y: p[5] as number, z: p[3] as number }, { x: X, y: p[4] as number, z: p[2] as number }, Look.deckSide, 0, 0, l / 5, 0.1); } b.at(x, (ya + yb) / 2, (za + zb) / 2, 0, () => b.solid(0, -0.2, 0, W, 0.2, l / 2 + 0.05, 'concrete'), Math.atan2(ya - yb, zb - za)); };
  // up through the market hall: an even climb, steeper over the last metres
  const kick = lip - 9, yk = 6.65; slab(z0, KERB, kick, yk, hw); slab(kick, yk, lip, yLip, hw); b.ground(rect(x - hw, z0, x + hw, 62), (_x, z) => KERB + ((z - z0) / (kick - z0)) * (yk - KERB), true);
  for (const s of [-1, 1]) { const X = x + s * (hw - 0.15); for (const [a, ya, c, yc] of [[z0 + 6, 0.9, kick, yk], [kick, yk, lip, yLip]] as const) { b.beam(X, ya + 0.85, a, X, yc + 0.85, c, 0.1, Look.metal); b.beam(X, ya + 0.42, a, X, yc + 0.42, c, 0.3, Look.hazard, 0.8); b.at(X, (ya + yc) / 2, (a + c) / 2, 0, () => b.solid(0, 0.5, 0, 0.1, 0.5, Math.hypot(c - a, yc - ya) / 2, 'wall'), Math.atan2(ya - yc, c - a)); } for (const z of [68, 80, 92, 105]) { const top = z < kick ? KERB + ((z - z0) / (kick - z0)) * (yk - KERB) : yk + ((z - kick) / 9) * (yLip - yk); b.box(x + s * (hw - 0.5), KERB, z, 0.7, top - 0.6, 0.7, Look.concrete, { solid: 'wall', skipTop: true }); } }
  for (let z = 58; z < 100; z += 9) for (const s of [-1, 1]) { const Y = (q: number) => 0.03 + (q < kick ? KERB + ((q - z0) / (kick - z0)) * (yk - KERB) : yk + ((q - kick) / 9) * (yLip - yk)); const A = { x, y: Y(z + 2.2), z: z + 2.2 }, B = { x: x + s * 2.4, y: Y(z), z }, C = { x: x + s * 2.4, y: Y(z + 1), z: z + 1 }, D = { x, y: Y(z + 3.2), z: z + 3.2 }, m = withMat(Tube.magenta, { variant: 'road', glow: 0.4 }); s < 0 ? b.quad(A, B, C, D, m) : b.quad(B, A, D, C, m); }
  b.beam(x - hw, yLip + 0.04, lip, x + hw, yLip + 0.04, lip, 0.16, Tube.amber); b.quad({ x: x - hw, y: yLip - 0.5, z: lip + 0.02 }, { x: x + hw, y: yLip - 0.5, z: lip + 0.02 }, { x: x + hw, y: yLip, z: lip + 0.02 }, { x: x - hw, y: yLip, z: lip + 0.02 }, Look.hazard, 0, 0, 4, 0.12); b.lamp({ x, y: yLip + 1, z: lip - 2, color: Neon.amber, intensity: 0.8, radius: 14, halo: 0 });
  b.at(x, KERB, z0 - 1, 0, () => { for (const s of [-1, 1]) b.box(s * (hw + 0.8), 0, 0, 0.6, 6.6, 0.6, Look.metal, { solid: 'wall' }); b.box(0, 5.2, 0, hw * 2 + 2, 1.6, 0.4, Look.metalDark, { bottom: true }); kit.letters('ROOF PARKING', 0, 5.5, -0.2, 0, 0.9, STRIP); });
  // the two houses: shops below, a flat roof you land on above. Their roofs are drawn and carried here
  const house = (X0: number, X1: number, za: number, zb: number, y: number, neon: TubeId, fronts: number[]): void => {
    // one storey of shops and a brick wall up to the deck: a second storey would stand in the way of whoever lands here
    const f: P2[] = [[X0, zb], [X1, zb], [X1, za], [X0, za]]; b.chunkAt((X0 + X1) / 2, (za + zb) / 2); kit.r.next(); kit.r.next(); /* drawn by the house that used to stand here */ b.extrude(f, 0, 4.3, wall, { top: null, aoBase: 0.45, aoRise: 2, skip: (i) => fronts.includes(i) }); for (const i of fronts) kit.shops(f[i], f[(i + 1) % 4], { h: 4.3, tone: wall, neon, signs: false }); kit.contact(f);
    b.extrude(f, 4.3, y - 0.02, wall, { top: null }); b.flat(rect(X0, za, X1, zb), y, fl); b.solidPoly(rect(X0, za, X1, zb), 0, y, 'concrete');
  };
  house(-230, -198, r1[0], r1[1], y1, 'magenta', [2]); house(-232, -181, r2[0], r2[1], y2, 'cyan', [1]);
  // edges with light, open where the route runs
  const edge = (ax: number, az: number, cx: number, cz: number, y: number, t: TubeId): void => { const l = Math.hypot(cx - ax, cz - az), h = headingOf(cx - ax, cz - az); b.at((ax + cx) / 2, y, (az + cz) / 2, h, () => { b.box(0, 0, 0, 0.35, 0.8, l, Look.concrete, { solid: 'wall' }); }); b.beam(ax, y + 0.86, az, cx, y + 0.86, cz, 0.06, STRIP); void t; };
  edge(-229.8, r1[0] + 12, -229.8, r1[1], y1, 'magenta'); edge(-198.2, r1[0] + 12, -198.2, r1[1], y1, 'magenta'); edge(-230, r1[1] - 0.2, x - hw, r1[1] - 0.2, y1, 'magenta'); edge(x + hw, r1[1] - 0.2, -198, r1[1] - 0.2, y1, 'magenta');
  edge(-231.8, r2[0], -231.8, r2[1], y2, 'cyan'); edge(-232, r2[0] + 0.2, x - hw, r2[0] + 0.2, y2, 'cyan'); edge(x + hw, r2[0] + 0.2, -181, r2[0] + 0.2, y2, 'cyan'); edge(-181.2, r2[0], -181.2, 214, y2, 'cyan'); edge(-181.2, 240, -181.2, r2[1], y2, 'cyan'); edge(-232, r2[1] - 0.2, x - hw, r2[1] - 0.2, y2, 'cyan'); edge(x + hw, r2[1] - 0.2, -181, r2[1] - 0.2, y2, 'cyan');
  b.beam(-230, y1 + 0.03, r1[0], -198, y1 + 0.03, r1[0], 0.14, Tube.amber); for (const z of [138, 146, 154, 162]) for (const s of [-1, 1]) { const Y = y1 + 0.03, A = { x, y: Y, z: z + 3 }, B = { x: x + s * 4, y: Y, z }, C = { x: x + s * 4, y: Y, z: z + 1.3 }, D = { x, y: Y, z: z + 4.3 }, m = withMat(Tube.green, { variant: 'road', glow: 0.5 }); s < 0 ? b.quad(A, B, C, D, m) : b.quad(B, A, D, C, m); } for (const s of [-1, 1]) for (let z = 134; z < 180; z += 9) b.box(x + s * 9, y1, z, 0.22, 0.14, 0.22, Tube.warm); b.quad({ x: -198, y: y1 - 0.5, z: r1[0] - 0.12 }, { x: -230, y: y1 - 0.5, z: r1[0] - 0.12 }, { x: -230, y: y1, z: r1[0] - 0.12 }, { x: -198, y: y1, z: r1[0] - 0.12 }, Look.hazard, 0, 0.53, 8, 0.655);
  // bridge between the roofs, ramp down to the back lane
  slab(r1[1], y1, r2[0], y2, hw); slab(r2[1], y2, foot, KERB + 0.01, hw); b.ground(rect(x - hw, 282, x + hw, foot), (_x, z) => KERB + ((foot - z) / (foot - r2[1])) * (y2 - KERB), true);
  for (const s of [-1, 1]) { const X = x + s * (hw - 0.15); for (const [a, ya, c, yc] of [[r1[1], y1, r2[0], y2], [r2[1], y2, foot - 9, 1.5]] as const) { b.beam(X, ya + 0.8, a, X, yc + 0.8, c, 0.1, Look.metal); b.beam(X, ya + 0.4, a, X, yc + 0.4, c, 0.24, Look.hazard, 0.7); b.at(X, (ya + yc) / 2, (a + c) / 2, 0, () => b.solid(0, 0.5, 0, 0.1, 0.5, Math.hypot(c - a, yc - ya) / 2, 'wall'), Math.atan2(ya - yc, c - a)); } for (const z of [260, 272]) b.box(x + s * (hw - 0.5), KERB, z, 0.7, KERB + ((foot - z) / (foot - r2[1])) * y2 - 0.8, 0.7, Look.concrete, { solid: 'wall', skipTop: true }); }
  // life on the roofs, beside the line: tanks, washing, chairs, a billboard that is in the way
  for (const [t, X, z, h, y] of [['crate', -226, 150, 0.2, y1], ['crate', -226.4, 151.6, 0, y1], ['table_umbrella', -202.5, 156, 0, y1], ['cafe_chair', -201.4, 157.4, 1, y1], ['cafe_chair', -203.6, 154.6, 4, y1], ['planter', -200, 168, 1.57, y1], ['tyre_stack', -227, 172, 0, y1], ['glass_panel', -217, 176, 0, y1], ['glass_panel', -211, 176, 0, y1], ['generator', -228, 204, 0.3, y2], ['table_umbrella', -198, 204, 0, y2], ['cafe_chair', -196.6, 205, 2, y2], ['crate', -186, 208, 0.4, y2], ['pallet', -188, 209, 0, y2], ['fence_wood', -217, 236, 0, y2], ['fence_wood', -211, 236, 0, y2], ['noodle_stall', -227, 240, -PI / 2, y2], ['floodlight', -229, 246, -0.8, y2], ['floodlight', -184.4, 199, 2.4, y2]] as const) put(b, t, X, z, h, { y });
  for (const [X, z, y] of [[-227, 136, y1], [-201, 178, y1], [-229, 222, y2], [-200, 246, y2]] as const) { b.cyl(X, y, z, 0.12, 5.2, Look.metal, { seg: 5, cap: false }); b.box(X, y + 5.16, z, 0.9, 0.08, 0.3, Look.metalDark, { bottom: true }); b.box(X, y + 5.1, z, 0.7, 0.06, 0.22, STRIP, { bottom: true }); b.lamp({ x: X, y: y + 5, z, color: Led.warm, intensity: 1.9, radius: 24, halo: 1.4 }); } kit.tank(-225, y1, 163, 2.2); b.solid(-225, y1 + 2.5, 163, 1.8, 2.5, 1.8, 'wall');
  kit.letters('MIND THE GAP', x, yLip + 0.0 - 1.5, lip + 0.12, PI, 0.7, Tube.red, { thick: 0.08 }); b.spawn('rooftop', x, 140, PI, y1);
}

// ------------------------------------------------------------------ rows of brick
function streets(kit: CityKit): void {
  const B = { hMin: 11, hMax: 25, wMin: 14, wMax: 24, depth: 18, kinds: ['brick', 'flats', 'brick', 'deco', 'office'] as ('brick' | 'flats' | 'deco' | 'office')[] }, T = { ...B, hMax: 44 };
  // Halogen Street west, both sides; Lumen Street west; gaps at x -214 for the line to the roofs, -274 for nothing at all: the subway is below
  kit.street('halogen', -1, [-190, -122], [-302, -126], T); kit.street('halogen', 1, [-190, -94], [-205, -94], { ...T, depth: 14 }); kit.street('halogen', 1, [-224, -94], [-302, -96], T);
  kit.street('lumen', -1, [-250, 9], [-302, 14], T); kit.street('lumen', 1, [-184, 36], [-203, 39], B); kit.street('lumen', 1, [-225, 41], [-262, 44], { ...B, depth: 13 });
  kit.street('gh_chimney', -1, [-307, -76], [-303, -8], T); kit.street('gh_chimney', 1, [-339, -132], [-339, -84], T); kit.street('gh_chimney', 1, [-339, -56], [-335, 10], B); kit.street('gh_chimney', 1, [-333, 58], [-322, 170], B); kit.street('gh_chimney', 1, [-318, 190], [-296, 330], B);
  // Canal Row west, south side, and the inner side of Chimney Row
  kit.street('canal', 1, [-168, 133], [-194, 134], B); kit.street('canal', 1, [-234, 135], [-284, 140], B); kit.street('gh_chimney', -1, [-288, 164], [-262, 318], { ...B, depth: 16 });
  // Fountain Avenue west: gap for the roof route
  kit.street('gh_fountain', 1, [-240, 338], [-226, 336], { ...B, wMin: 10 }); kit.street('gh_fountain', 1, [-202, 334], [-24, 304], { ...B, depth: 15 }); kit.street('gh_fountain', -1, [-290, 386], [-250, 378], B); kit.street('gh_fountain', -1, [-226, 372], [-10, 336], { ...B, hMax: 20 });
}
function backyards(b: WorldBuilder, kit: CityKit): void {
  // the court north of Lumen Street: a straight run at the market hall
  for (const [t, x, z, h] of [['tree', -200, -52, 0], ['tree', -200, -30, 0], ['tree', -232, -20, 0], ['tree', -232, -58, 0], ['bench', -202, -40, PI / 2], ['container_small', -244, -42, 0.2], ['container_small', -250, -30, 1.2], ['tyre_stack', -240, -14, 0], ['crate', -238, -34, 0.2], ['crate', -239.4, -33.4, 0], ['dumpster', -226, -66, 0], ['floodlight', -252, -58, -0.8], ['floodlight', -198, -12, 2.2], ['sign_arrow', -206, 10, 0.2], ['fence_wood', -215.4, -4, 0], ['fence_wood', -212.8, -4, 0]] as const) put(b, t, x, z, h);
  // Soup Lane behind the avenue, from Meridian Avenue to the foot of the roofs
  for (const [t, x, z, h] of [['dumpster', -60, 256.5, PI], ['dumpster', -120, 260, PI], ['crate', -90, 262, 0.2], ['noodle_stall', -140, 264, PI], ['fruit_stall', -48, 283, 0], ['tyre_stack', -170, 292, 0], ['container_small', -184, 272, 0.4], ['generator', -30, 258, 0], ['neon_sign_post', -22, 256, -PI / 2], ['crate', -206, 304, 0.3], ['crate', -222, 306, 0]] as const) put(b, t, x, z, h);
  for (const x of [-46, -84, -122, -160]) kit.cable({ x, y: 7, z: 254 }, { x: x - 6, y: 6.6, z: 290 }, 1.4, { lanterns: 6, hues: ['warm', 'sodium', 'red'] }); for (const [x, z] of [[-70, 288], [-130, 264], [-190, 296]]) put(b, 'lamp', x, z, z > 275 ? 0 : PI);
}
export const roofLine = (): V3[] => [{ x: ROOFS.x, y: KERB, z: -60 }, { x: ROOFS.x, y: 0, z: 30 }, { x: ROOFS.x, y: KERB, z: ROOFS.z0 }, { x: ROOFS.x, y: 6.65, z: ROOFS.lip - 9 }, { x: ROOFS.x, y: ROOFS.yLip, z: ROOFS.lip }];
