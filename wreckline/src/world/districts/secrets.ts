/**
 * SIX SECRET PLACES, one of a kind each. They lead somewhere, carry their own name on the floor, and nobody tells you about them.
 *   sec-arch      ARCH 13             Glasshouse     under the dead Skyway, behind a wall that was put up in one night
 *   sec-captain   CAPTAINS GARAGE     Rustwater      in the stern of MV Roughly Seaworthy, behind the boxes at the west end of the hold
 *   sec-echo      ECHO                Redrock        a gorge behind a barricade on Cliff Road
 *   sec-barge     SECOND THOUGHTS     Candy Coast    a barge off the end of the pier. You get there one way: fast
 *   sec-review    UNDER REVIEW        hidden         a den between the legs of Southbank Flyover
 *   sec-pent      PENTHOUSE           hidden         an unfinished house without stairs in the fields north of Candy Coast. There is a ramp next door
 * The finds are gates (tasks/collect.ts) with `secret`, the names on the map are secret landmarks. Data: secrets-data.ts. Built from the files of their districts.
 */
import type { V3 } from '../../core/types';
import { mat, rect, withMat, type Mat, type P2, type WorldBuilder } from '../builder';
import type { Terrain } from '../terrain';
import '../propdefs-more';
import { put } from './furniture';
import { wedge } from './candy-build';
import { GLYPHS, type Kit } from './kit';
import { Look, Neon, Tube, type TubeId } from './looks';
import { Board, rays, stripes, words, zigzag, type Art } from './murals';
import { place, spot } from './ring-kit';
import { ARCH, BARGE, CHAMBER, DEN, GORGE, HOUSE } from './secrets-data';
import { SHIP } from './rustwater-layout';

const PI = Math.PI, Q = PI / 2, V = (x: number, y: number, z: number): V3 => ({ x, y, z });

// ------------------------------------------------------------------ tools
const WHITE = withMat(Look.paintWhite, { col: 0xe8e2d2 }), SUN = withMat(Look.paintYellow, { col: 0xf0b23a });
/** Letters painted on the floor, h metres tall. x, z = middle of their foot in world metres, read by whoever drives along `heading`. */
export function onFloor(b: WorldBuilder, text: string, x: number, y: number, z: number, heading: number, h: number, m: Mat): void {
  const u = h / 6, t = h * 0.075, adv = (c: string): number => (c === ' ' ? 3 : c === 'I' || c === '1' ? 2.2 : 5.4) * u, W = [...text].reduce((s, c) => s + adv(c), 0) - 1.4 * u, fx = -Math.sin(heading), fz = -Math.cos(heading), rx = -fz, rz = fx; let p = -W / 2; b.chunkAt(x, z);
  const P = (a: number, c: number): V3 => V(x + rx * a + fx * c, y, z + rz * a + fz * c);
  b.whole(() => { for (const ch of text) { for (const line of GLYPHS[ch] ?? []) for (let i = 0; i + 1 < line.length; i++) { const [a0, c0] = line[i], [a1, c1] = line[i + 1], ax = p + a0 * u, az = c0 * u, dx = (a1 - a0) * u, dz = (c1 - c0) * u, l = Math.hypot(dx, dz) || 1, ex = (dx / l) * t * 0.6, ez = (dz / l) * t * 0.6, nx = (-dz / l) * t, nz = (dx / l) * t; b.quad(P(ax - ex + nx, az - ez + nz), P(ax - ex - nx, az - ez - nz), P(ax + dx + ex - nx, az + dz + ez - nz), P(ax + dx + ex + nx, az + dz + ez + nz), m); } p += adv(ch); } }, m.variant);
}
type Thing = readonly [type: string, x: number, z: number, turn: number, tint?: number];
interface Room { x: number; y: number; z: number; /** Way out of the door. */ h: number; w: number; l: number; ht: number; wall: Mat; floor: Mat; roof?: Mat; name: string; size: number; tube: TubeId; door: number; /** Outside, beside the door. */ say: Art; art: readonly Art[]; things: readonly Thing[]; glow: number }
/** Four walls, a door that is bricked up, two paintings, the name on the floor and in neon at the back. Looks along -Z, like everything here. */
function room(b: WorldBuilder, kit: Kit, o: Room): void {
  const { w, l, ht } = o, X = w / 2, Z = l / 2, D = o.door / 2; b.at(o.x, o.y, o.z, o.h, () => {
    b.quad(V(-X, 0.03, Z), V(X, 0.03, Z), V(X, 0.03, -Z), V(-X, 0.03, -Z), o.floor, 0, 0, w / o.floor.us, l / o.floor.vs); for (const s of [-1, 1]) { b.box(s * (X + 0.2), -0.3, 0, 0.4, ht + 0.3, l + 0.8, o.wall, { solid: 'wall', aoBase: 0.6 }); b.box(s * (D + (X - D) / 2), -0.3, -Z - 0.2, X - D, ht + 0.3, 0.4, o.wall, { solid: 'wall', aoBase: 0.6 }); }
    b.box(0, -0.3, Z + 0.2, w + 0.8, ht + 0.3, 0.4, o.wall, { solid: 'wall', aoBase: 0.6 }); b.box(0, 3.4, -Z - 0.2, D * 2, ht - 3.4, 0.4, o.wall, { solid: 'wall', bottom: true }); if (o.roof) b.box(0, ht, 0, w + 1, 0.35, l + 1, o.roof, { bottom: true, solid: 'concrete' });
    b.at(D + (X - D) / 2, 0.9, -Z - 0.42, 0, () => o.say(new Board(b, X - D - 0.6, 1.7))); o.art.forEach((a, i) => b.at((i ? -1 : 1) * (X - 0.03), 0.8, 0, i ? -Q : Q, () => a(new Board(b, l - 3, Math.min(3.4, ht - 1.6)))));
    onFloor(b, o.name, 0, 0.05, -Z * 0.55, PI, o.size, SUN); kit.letters(o.name, 0, ht * 0.52, Z - 0.12, 0, Math.min(1.5, (w - 3) / (o.name.length * 0.9)), Tube[o.tube]);
    for (const [x, c] of [[-X * 0.45, o.glow], [X * 0.45, Neon.warm]] as const) { b.box(x, ht - 0.7, 0, 0.3, 0.16, l * 0.5, x < 0 ? Tube[o.tube] : Tube.warm, { bottom: true }); b.lamp({ x, y: ht - 1.4, z: 0, color: c, intensity: 1.1, radius: 14, halo: 0 }); }
  });
  const n = Math.round(o.door / 2.6), wall = Array.from({ length: n }, (_, i): Thing => ['brickwall', -D + (i + 0.5) * (o.door / n), -Z - 0.2, 0]);
  for (const [t, x, z, turn, tint] of [...wall, ...o.things]) { const c = Math.cos(o.h), s = Math.sin(o.h); put(b, t, o.x + x * c + z * s, o.z - x * s + z * c, o.h + turn, { y: o.y + 0.03, tint }); }
}

// ------------------------------------------------------------------ Glasshouse: behind the wall under the dead Skyway
export function arch13(b: WorldBuilder, kit: Kit): void {
  room(b, kit, { x: ARCH.x, y: b.groundY(ARCH.x, ARCH.z), z: ARCH.z, h: PI, w: ARCH.w, l: ARCH.l, ht: 7, wall: Look.brickDark, floor: withMat(Look.tile, { col: 0x6a655b, col2: 0x3d3a35, variant: 'road' }), name: 'ARCH 13', size: 2.4, tube: 'amber', glow: Neon.amber, door: 7.8, say: words('navy', 'cream', 'NOTHING', 'TO SEE'), art: [rays('navy', 'coral', 'sun'), stripes('cream', 'coral', 'sun', 'teal')], things: [['tarpcar', -8, 4, 0.2, 0xc8553d], ['tarpcar', 8, 4, -0.2, 0x4fa089], ['vending_machine', 0.8, 6, 0], ['vending_machine', -0.8, 6, 0], ['crate', 9.6, -4, 0.3], ['crate', 8.4, -4.4, 0.7], ['tyre_stack', -9.8, -3.6, 0]] });
}
// ------------------------------------------------------------------ Rustwater: the stern of the freighter
export const CABIN = { x0: -769, x1: SHIP.hold0, z0: 191.5, z1: 208.5, top: SHIP.deck + 6, door0: 195, door1: 205 } as const;
export function captainsGarage(b: WorldBuilder, kit: Kit): void {
  const C = CABIN, y = SHIP.deck, zc = (C.z0 + C.z1) / 2, xc = (C.x0 + C.x1) / 2, W = withMat(Look.corrugated, { col: 0x566a6c, col2: 0x6b4a38 }), F = withMat(Look.hazard, { col: 0x8a7a5a, col2: 0x4a3a30, variant: 'road' }), T = mat(0x2c3038, { gloss: 0.2 }); b.chunkAt(xc, zc);
  b.quad(V(C.x0, y + 0.02, C.z1), V(C.x1, y + 0.02, C.z1), V(C.x1, y + 0.02, C.z0), V(C.x0, y + 0.02, C.z0), F, 0, 0.02, 5, 0.48); b.quad(V(C.x0, C.top, C.z0), V(C.x1, C.top, C.z0), V(C.x1, C.top, C.z1), V(C.x0, C.top, C.z1), T);
  b.wall(C.x0, C.z0, C.x1, C.z0, y, C.top, W, 0, 0.5, 0.9); b.wall(C.x1, C.z1, C.x0, C.z1, y, C.top, W, 0, 0.5, 0.9); b.wall(C.x0, C.z1, C.x0, C.z0, y, C.top, W, 0, 0.5, 0.9);
  for (const z of [C.door0, C.door1]) b.box(C.x1 - 0.4, y, z, 1, 4.4, 0.6, Look.hazard); b.box(C.x1 - 0.4, y + 4.4, zc, 1, 0.5, C.door1 - C.door0 + 0.6, Look.hazard, { bottom: true });
  onFloor(b, 'GARAGE', C.x1 - 7.5, y + 0.04, zc, Q, 2.1, WHITE); onFloor(b, 'CAPTAINS', C.x1 - 10.6, y + 0.04, zc, Q, 2.1, WHITE); kit.letters('DRY LAND', C.x0 + 0.15, y + 2.6, zc, -Q, 1.4, Tube.amber); for (const [x, c, t] of [[C.x0 + 6, Neon.warm, Tube.warm], [C.x1 - 6, Neon.warm, Tube.warm]] as const) { b.box(x, C.top - 0.3, zc, 0.3, 0.16, 9, t, { bottom: true }); b.lamp({ x, y: C.top - 1, z: zc, color: c, intensity: 1.2, radius: 14, halo: 0 }); }
  for (let i = 0; i < 4; i++) { put(b, 'crate', C.x1 + 1.5, C.door0 + 1.6 + i * 2.3, 0.1 * i, { y }); if (i < 3) put(b, 'crate', C.x1 + 1.6, C.door0 + 2.7 + i * 2.3, 0.2 * i, { y: y + 1.05 }); } // the pile in front of the opening
  for (const [t, x, z, h, tint] of [['tarpcar', C.x0 + 4, 195.6, Q, 0x5a86c0], ['tarpcar', C.x0 + 4, 204.4, Q, 0xd9a441], ['deck_chair', C.x0 + 9, 206.6, 2.4], ['table_umbrella', C.x0 + 10.6, 206.8, 0], ['tyre_stack', C.x1 - 3, 193, 0], ['tyre_stack', C.x1 - 4.3, 192.8, 0]] as readonly [string, number, number, number, number?][]) put(b, t, x, z, h, { y, tint });
}
// ------------------------------------------------------------------ Redrock: the gorge
export function gorgeLand(t: Terrain): void { t.path(GORGE, 5.6, { surf: 'dirt', blend: 6 }); t.pad(Array.from({ length: 16 }, (_, i): P2 => [CHAMBER.x + Math.cos((-i / 16) * PI * 2) * CHAMBER.r, CHAMBER.z + Math.sin((-i / 16) * PI * 2) * CHAMBER.r]), CHAMBER.y, { blend: 6, surf: 'sand' }); }
export function gorge(b: WorldBuilder, kit: Kit): void {
  const y = (x: number, z: number): number => b.groundY(x, z), S = { ...spot(GORGE, 5) }; for (const o of [-4.2, -1.4, 1.4, 4.2]) place(b, 'fence_wood', GORGE, 4, o, PI); b.at(S.x + S.rx * 8.6, y(S.x + S.rx * 8.6, S.z + S.rz * 8.6), S.z + S.rz * 8.6, S.h + PI, () => { for (const x of [-1.9, 1.9]) b.box(x, -1.5, 0.1, 0.2, 4.6, 0.2, Look.wood); b.box(0, 1.2, 0, 4.6, 1.9, 0.14, withMat(Look.wood, { col: 0x8a3428, col2: 0x4c2420 }), { bottom: true }); kit.letters('CLOSED', 0, 2.2, -0.16, 0, 0.62, Tube.warm, { thick: 0.09 }); kit.letters('NEVER OPEN', 0, 1.4, -0.16, 0, 0.44, Tube.warm, { thick: 0.07 }); });
  const c = CHAMBER; onFloor(b, 'ECHO', c.x - 5, c.y + 0.06, c.z + 7, -0.95, 3, WHITE); onFloor(b, 'ECHO', c.x - 1.6, c.y + 0.06, c.z + 4.4, -0.95, 2, WHITE); onFloor(b, 'ECHO', c.x + 1, c.y + 0.06, c.z + 2.4, -0.95, 1.2, WHITE);
  b.at(c.x + 6, c.y, c.z - 4, 0, () => { for (let i = 0; i < 8; i++) { const a = (i / 8) * PI * 2; b.box(Math.cos(a) * 0.9, -0.1, Math.sin(a) * 0.9, 0.42, 0.36, 0.34, mat(0x6b655d, { gloss: 0.1 })); } b.cyl(0, 0.1, 0, 0.42, 1.1, Tube.sodium, { seg: 6, r2: 0.02, cap: false }); b.lamp({ x: 0, y: 1.6, z: 0, color: 0xff8a3a, intensity: 1.8, radius: 18, halo: 2.4, mode: 'flicker', phase: 0.4 }); });
  for (const [t, x, z, h] of [['tent', 7, -9, 0.6], ['caravan', -6.5, -7, 1.1], ['cafe_chair', 3.6, -3, 1.5], ['cafe_chair', 6, -1.2, 0.2], ['crate', 9.6, 0, 0.3], ['cactus', 10.4, 3.4, 0], ['cactus', -9.6, 2, 0]] as const) put(b, t, c.x + x, c.z + z, h);
  for (const s of [22, 46]) { const p = spot(GORGE, s, -6.6), q = spot(GORGE, s, 6.6), Y = Math.max(y(p.x, p.z), y(q.x, q.z), y((p.x + q.x) / 2, (p.z + q.z) / 2) + 5); for (const e of [p, q]) b.beam(e.x, y(e.x, e.z) - 0.4, e.z, e.x, Y + 0.7, e.z, 0.14, Look.wood); kit.cable(V(p.x, Y + 0.6, p.z), V(q.x, Y + 0.6, q.z), 0.8, { lanterns: 5, hues: ['warm', 'sodium', 'warm'] }); b.lamp({ x: (p.x + q.x) / 2, y: Y - 0.8, z: (p.z + q.z) / 2, color: 0xffb060, intensity: 1, radius: 15, halo: 0 }); }
}
// ------------------------------------------------------------------ Candy Coast: the barge
export function barge(b: WorldBuilder, kit: Kit): void {
  const { x, w, z0, z1, y } = BARGE, X = w / 2, hull = withMat(Look.corrugated, { col: 0x7c4438, col2: 0x48302a }), deck = withMat(Look.wood, { col: 0x9a7850, col2: 0x5a4030, variant: 'road' }), L = z1 - z0;
  for (let i = 0; i < 3; i++) { const a = z0 + (L * i) / 3, c = z0 + (L * (i + 1)) / 3; b.chunkAt(x, (a + c) / 2); b.quad(V(x - X, y, c), V(x + X, y, c), V(x + X, y, a), V(x - X, y, a), deck, 0, a / 3, w / 3, c / 3); b.wall(x + X, c, x + X, a, -3.2, y, hull, 0, 0.5, 1); b.wall(x - X, a, x - X, c, -3.2, y, hull, 0, 0.5, 1); for (const s of [-1, 1]) b.box(x + s * (X - 0.2), y, (a + c) / 2, 0.4, 0.32, c - a, Look.hazard); }
  b.wall(x + X, z0, x - X, z0, -3.2, y, hull, 0, 0.5, 1); b.wall(x - X, z1, x + X, z1, -3.2, y, hull, 0, 0.5, 1); b.solid(x, y - 1.6, (z0 + z1) / 2, X, 1.6, L / 2, 'wood'); b.ground(rect(x - X, z0, x + X, z1), y, true); for (const s of [-1, 1]) b.solid(x + s * (X - 0.2), y + 0.2, (z0 + z1) / 2, 0.2, 0.3, L / 2, 'wall');
  onFloor(b, 'THOUGHTS', x, y + 0.03, z0 + 16, PI, 3, WHITE); onFloor(b, 'SECOND', x, y + 0.03, z0 + 21, PI, 3.6, WHITE); onFloor(b, 'TOO LATE', x, y + 0.03, z0 + 50, PI, 2.6, SUN);
  b.at(x, y, z1 - 1, 0, () => { for (const s of [-7.6, 7.6]) b.box(s, 0, 0, 0.8, 6.4, 0.8, Look.hazard, { solid: 'wall' }); b.box(0, 3.4, 0.1, 14.6, 2.8, 0.16, Look.boardBack, { bottom: true }); b.box(0, 3.5, 0, 14.2, 2.6, 0.06, Look.metalDark); kit.letters('SWIM BACK', 0, 4, -0.1, 0, 1.5, Tube.warm); b.lamp({ x: 0, y: 4, z: -5, color: Neon.warm, intensity: 1.1, radius: 16, halo: 0 }); }); // the far end has a sign and nothing else to hold on to
  for (const [t, u, z, h] of [['tyre_stack', -6, 66, 0], ['tyre_stack', -4.6, 66.4, 0], ['tyre_stack', 4.6, 66.4, 0], ['tyre_stack', 6, 66, 0], ['deck_chair', -7, 36, 1.2], ['table_umbrella', -6.8, 38, 0]] as const) put(b, t, x + u, z0 + z, h, { y });
  for (const z of [6, 34, 62]) for (const s of [-1, 1]) { b.beam(x + s * (X - 0.5), y, z0 + z, x + s * (X - 0.5), y + 2.6, z0 + z, 0.12, Look.wood); b.box(x + s * (X - 0.5), y + 2.6, z0 + z, 0.36, 0.4, 0.36, s > 0 ? Tube.green : Tube.red); b.lamp({ x: x + s * (X - 0.5), y: y + 2.9, z: z0 + z, color: s > 0 ? Neon.green : Neon.red, intensity: 0.9, radius: 13, halo: 1.8 }); }
}
// ------------------------------------------------------------------ hidden: under the flyover, and the house without stairs
export function underReview(b: WorldBuilder, kit: Kit): void {
  room(b, kit, { x: DEN.x, y: 0, z: DEN.z, h: 0, w: DEN.w, l: DEN.l, ht: 6.6, wall: withMat(Look.concrete, { col: 0x87847b }), floor: withMat(Look.asphaltOld, { col: 0x3b3a38 }), roof: Look.concreteDark, name: 'UNDER REVIEW', size: 1.7, tube: 'warm', glow: Neon.warm, door: 7.8, say: words('teal', 'cream', 'STILL', 'PENDING'), art: [zigzag('navy', 'coral', 'sun'), rays('teal', 'cream', 'coral')], things: [['neon_sign_post', -7.4, 5, 0.3], ['tarpcar', 6.6, 4.6, 0.4, 0x8a6ab0], ['kiosk', -1, 5.8, 0], ['bench', 3, 6, 0], ['crate', -8.6, -4.4, 0.2], ['barrel', -8.4, -2.6, 0], ['tyre_stack', 8.8, -5, 0]] });
}
export function penthouse(b: WorldBuilder, kit: Kit): void {
  const H = HOUSE, X0 = H.x0, X1 = H.x1, L = X1 - X0, xc = (X0 + X1) / 2, Z = H.w / 2, C = withMat(Look.concrete, { col: 0x908d85 }), y0 = b.groundY(xc, H.z); b.clearZone(rect(150, H.z - 7, X0, H.z + 7)); b.clearZone(rect(X0 - 2, H.z - Z - 2, X1 + 26, H.z + Z + 2));
  // the ramp next door
  b.at(H.lip - H.l / 2, y0, H.z, -Q, () => { wedge(b, 9, H.l, H.h, withMat(Look.wood, { col: 0xa07a50, col2: 0x5a4030 }), Look.wood, 'wood', { edge: Tube.amber, back: 1.2 }); for (let i = 0; i < 3; i++) for (const s of [-1, 1]) { const f = (t: number): V3 => V(0, 0.04 + H.h * t, H.l / 2 - H.l * t), t = 0.15 + i * 0.26, a = f(t), c = f(t + 0.07), d = f(t + 0.17), e = f(t + 0.24); s > 0 ? b.quad(d, { ...a, x: 2.6 }, { ...c, x: 2.6 }, e, Tube.warm) : b.quad({ ...a, x: -2.6 }, d, e, { ...c, x: -2.6 }, Tube.warm); } b.lamp({ x: 0, y: 5, z: 0, color: Neon.amber, intensity: 0.9, radius: 15 }); });
  b.ground(rect(H.lip - H.l, H.z - 4.5, H.lip, H.z + 4.5), (x) => y0 + (H.h * (x - H.lip + H.l)) / H.l, true);
  // the house: a floor on legs, a stair that was never delivered
  for (let i = 0; i < 2; i++) { const a = X0 + (L * i) / 2; b.at(a + L / 4, y0, H.z, 0, () => { b.box(0, H.y - 0.5 - y0, 0, L / 2, 0.5, H.w, C, { bottom: true }); for (const s of [-1, 1]) for (const k of [-1, 1]) b.box(k * (L / 4 - 1.6), -0.3, s * (Z - 1.4), 0.8, H.y - y0, 0.8, C, { solid: 'wall', aoBase: 0.6 }); }); } b.solid(xc, H.y - 0.25, H.z, L / 2, 0.25, Z, 'concrete'); b.ground(rect(X0, H.z - Z, X1, H.z + Z), H.y, true);
  b.at(xc, H.y, H.z, -Q, () => { for (const s of [-1, 1]) b.whole(() => { for (let i = 0; i < 9; i++) b.box(s * (Z - 0.25), 0, -L / 2 + 0.6 + i * 4.8, 0.12, 1.3, 0.12, Look.metal); }); for (const s of [-1, 1]) b.beam(s * (Z - 0.25), 0.6, -L / 2, s * (Z - 0.25), 0.6, L / 2, 0.1, Look.hazard); kit.letters('NO STAIRS', 0, 1.4, -L / 2 + 0.2, PI, 1.2, Tube.warm); for (const z of [-12, 6]) b.lamp({ x: 0, y: 5, z, color: Neon.warm, intensity: 1.1, radius: 18, halo: 0 }); });
  onFloor(b, 'PENTHOUSE', X0 + 15, H.y + 0.03, H.z, -Q, 2.6, WHITE); for (const [t, x, z, h] of [['fence_wood', X1 - 0.4, -5.2, Q], ['fence_wood', X1 - 0.4, -2.6, Q], ['fence_wood', X1 - 0.4, 0, Q], ['fence_wood', X1 - 0.4, 2.6, Q], ['fence_wood', X1 - 0.4, 5.2, Q], ['table_umbrella', X0 + 24, -6.4, 0], ['deck_chair', X0 + 22, -6.6, 0.6], ['deck_chair', X0 + 26, -6.4, -0.5], ['planter', X0 + 10, 7, 0], ['planter', X0 + 30, 7, 0]] as const) put(b, t, x, H.z + z, h, { y: H.y });
  for (const [t, x, z, h] of [['pallet', X0 + 8, 2, 0.3], ['pipe_stack', X0 + 16, -3, 0.2], ['generator', X0 + 26, 4, 1], ['crate', X0 + 30, -4, 0]] as const) put(b, t, x, H.z + z, h, { y: y0 });
}
