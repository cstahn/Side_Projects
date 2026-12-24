/**
 * GLASSHOUSE, north: the theatre strip on Encore Street, the arcade, the Northgate, the office hill with the glass atrium on Paperclip Street,
 * and the head office of OVERKILL & SONS across the top of Fountain Avenue.
 */
import type { V3 } from '../../core/types';
import type { Rng } from '../../core/rng';
import { mat, rect, rectAt, roundCorners, withMat, type P2, type WorldBuilder } from '../builder';
import { along, deck, KERB, lengthOf } from '../roads';
import { line, put } from './furniture';
import { onLand, sheet } from './glasshouse-ground';
import type { CityKit } from './glasshouse-kit';
import { gasFor } from './kit';
import { GAS } from './neon';
import { ARCADE, ATRIUM, DOWNHILL, LONGDECK, onHill, OVERKILL, smooth, STEPS } from './glasshouse-plan';
import { Led, Look, Neon, Pics, Skin, Tube, type AtlasRect, type TubeId } from './looks';
import { Board, leaves, rays, zigzag } from './murals';

const PI = Math.PI, WHITE = mat(Led.warm, { kind: 7, glow: 0.5 }), STRIP = mat(Led.neutral, { kind: 7, glow: 0.45 });
/** Boards of the theatres: deep paint, and white or coloured letters on it. */
const BOARDS: Partial<Record<TubeId, number>> = { magenta: 0x6b1d2c, cyan: 0x1d3f52, amber: 0x2a2420, pink: 0x2f3a34 };
export function north(b: WorldBuilder, kit: CityKit): void {
  kit.lite = true; northgate(b, kit); arcade(b, kit); atrium(b, kit); strip(b, kit); offices(kit); headOffice(b, kit); longDeck(b, kit); steps(b, kit); kit.lite = false;
}

// ------------------------------------------------------------------ theatres
export interface House { name: string; tall?: string; film: string; w: number; h: number; d?: number; hue: TubeId; second: TubeId; col: number; col2: number; crown?: 'steps' | 'flat' | 'lantern'; pics?: [AtlasRect, AtlasRect] }
/** A picture palace. Front at (x, z) looking along `heading`; stands level with the pavement in front of it. */
export function theatre(b: WorldBuilder, kit: CityKit, x: number, z: number, heading: number, o: House): void {
  const W = o.w / 2, d = o.d ?? 26, foot = rectAt(x + Math.sin(heading) * (d / 2), z + Math.cos(heading) * (d / 2), o.w, d, heading), y = kit.level(foot, [2]).hi - KERB;
  kit.tower(foot, { skin: 'deco', h: o.h, col: o.col, col2: o.col2, fronts: [2], ground: 'shops', neon: o.hue, roof: 'none', crown: o.crown ?? 'steps', lit: 0.45, signs: false });
  b.at(x, y, z, heading, () => {
    // canopy with chasing bulbs, lit from below, the programme on its edge
    const C = Math.min(W - 1, 13); b.box(0, 4.8, -2.2, C * 2, 1.7, 4.4, Look.metalDark, { bottom: true, bevel: 0.12 }); b.quad({ x: C - 0.4, y: 4.79, z: -0.2 }, { x: -C + 0.4, y: 4.79, z: -0.2 }, { x: -C + 0.4, y: 4.79, z: -4.1 }, { x: C - 0.4, y: 4.79, z: -4.1 }, mat(Led.warm, { kind: 7, glow: 0.14 }));
    b.det(() => { const n = Math.round(C * 1.3); for (let i = 0; i <= n; i++) for (const yy of [5.0, 6.28]) b.box(C - 0.2 - (i * (C * 2 - 0.4)) / n, yy, -4.45, 0.13, 0.13, 0.1, Tube.warm, { skipBack: true, skipTop: true }); });
    b.wall(C - 1, -4.43, -C + 1, -4.43, 5.32, 6.2, mat(0xfff0d0, { kind: 7, glow: 0.16 })); kit.letters(o.film, 0, 5.44, -4.5, 0, Math.min(0.58, (C * 1.8) / (o.film.length * 0.86)), Look.black);
    for (const q of [-C * 0.62, 0, C * 0.62]) b.lamp({ x: q, y: 4.4, z: -4, color: Led.warm, intensity: 1.3, radius: 13, halo: 0 });
    // name across the front, its frame of bulbs, and the tall blade
    const size = Math.min(3.2, (o.w - 5) / (o.name.length * 0.84)), ny = Math.min(o.h - size - 1.4, 10.6), y0 = ny - 0.9, y1 = ny + size + 0.9; b.box(0, y0, -0.16, o.w - 2, y1 - y0, 0.5, withMat(Look.frame, { col: BOARDS[o.hue] ?? 0x2a2420 }), { bottom: true, skipBack: true }); kit.letters(o.name, 0, ny, -0.42, 0, size * 0.92, mat(GAS[gasFor(o.hue)].tube, { kind: 7, glow: 0.5 })); for (const yy of [y0 + 0.16, y1 - 0.24]) b.wall(W - 1.3, -0.42, -W + 1.3, -0.42, yy, yy + 0.08, Tube.warm);
    if (o.tall) { const h = 2.3, L = o.tall.length * h * 1.22; for (const s of [-1, 1]) b.at(W - 1.6, 0, -0.2, 0, () => { if (s > 0) b.box(0, 7.6, -1.6, 0.5, L + 1.2, 2.5, withMat(Look.frame, { col: BOARDS[o.hue] ?? 0x2a2420 }), { bottom: true }); b.at(s * 0.36, 0, -1.6, s > 0 ? -PI / 2 : PI / 2, () => kit.letters(o.tall!, 0, 7.4 + L - h * 0.95, 0, 0, h * 0.86, mat(GAS[gasFor(o.hue)].tube, { kind: 7, glow: 0.5 }), { align: 'v' })); }); b.box(W - 1.6, 7.7, -2.88, 0.1, L + 1, 0.06, STRIP, { skipTop: true }); b.lamp({ x: W - 1.6, y: 12, z: -4.5, color: Led.warm, intensity: 1, radius: 20, halo: 0 }); }
    if (o.pics) for (const s of [-1, 1]) kit.billboard(s * (W - 6.2), y1 + 1, -0.5, 0, 9, 4.6, o.pics[s < 0 ? 0 : 1], { power: 0.32 });
    b.lamp({ x: 0, y: 9, z: -6, color: GAS[gasFor(o.hue)].lamp, intensity: 1.4, radius: 25, halo: 0 });
  });
}
function strip(b: WorldBuilder, kit: CityKit): void {
  const B = Pics.billboards;
  // the grandest one closes the view up Tanner Street
  theatre(b, kit, -152, -285.6, PI, { name: 'THE GRAND PAUSE', tall: 'ENCORE', film: 'THE FLOOR IS LAVA 4', w: 44, h: 27, d: 30, hue: 'magenta', second: 'amber', col: 0xb39c7c, col2: 0x4a3524, pics: [B[1], B[6]] });
  theatre(b, kit, -86, -288, PI, { name: 'BIG SNORE', film: 'SEVEN HOURS OF RAIN', w: 34, h: 21, hue: 'cyan', second: 'magenta', col: 0xa7a39a, col2: 0x23282c, tall: 'SNORE' });
  theatre(b, kit, -231, -281.5, PI + 0.09, { name: 'UNDERSTUDY', film: 'NOBODY CAME BACK', w: 34, h: 20, hue: 'amber', second: 'red', col: 0x8c7a66, col2: 0x3a2c20, tall: 'STAGE' });
  const T = { hMin: 13, hMax: 27, wMin: 15, wMax: 24, kinds: ['brick', 'deco', 'flats', 'office'] as ('brick' | 'deco' | 'flats' | 'office')[], depth: 19 };
  // north side, west to east; a gap at x -205 lets the jump from the ring through
  kit.street('gh_encore', 1, [-66, -290], [-40, -290], T); kit.street('gh_encore', 1, [-128, -286], [-105, -288], T); kit.street('gh_encore', 1, [-196, -285], [-176, -286], T);
  kit.street('gh_encore', 1, [-318, -254], [-254, -278], { ...T, hMax: 40 }); kit.street('gh_encore', 1, [-341, -180], [-332, -226], T);
  // south side
  kit.street('gh_encore', -1, [-35, -256], [-54, -255], { ...T, hMax: 24, depth: 16 });
  theatre(b, kit, -213, -248.6, 0.03, { name: 'MATINEE', film: 'GOAT AT THE OPERA', w: 30, h: 18, d: 22, hue: 'pink', second: 'cyan', col: 0xc2baa8, col2: 0x2e3b36 });
  kit.street('gh_encore', -1, [-172, -252], [-194, -250], T); kit.street('gh_encore', -1, [-232, -250], [-260, -246], T); kit.street('gh_encore', -1, [-304, -208], [-306, -134], T);
  kit.street('tanner', 1, [-168, -228], [-166, -150], { ...T, hMax: 36, depth: 18 }); kit.street('tanner', -1, [-134, -250], [-132, -126], { ...T, hMax: 34, depth: 17 });
  // strings of bulbs over the street, high above the cars
  for (let i = 0; i < 9; i++) { const x = -40 - i * 25, zc = x > -160 ? -271 - x * 0.01 : -262 + (x + 250) * -0.06; if (Math.abs(x + 152) < 14) continue; const y = 13.5 + b.groundY(x, zc); kit.cable({ x, y, z: zc - 16 }, { x: x - 6, y: y + 0.8, z: zc + 16 }, 1.6, { lanterns: 8, hues: i % 2 ? ['warm', 'amber'] : ['pink', 'warm', 'cyan'] }); }
  // red carpets
  for (const [x, z] of [[-152, -283], [-86, -285.6], [-231, -279]] as const) { const y = b.groundY(x, z - 1) + 0.03; b.chunkAt(x, z); b.quad({ x: x - 2.4, y, z: z + 3 }, { x: x + 2.4, y, z: z + 3 }, { x: x + 2.4, y, z: z - 2.4 }, { x: x - 2.4, y, z: z - 2.4 }, mat(0x7a1a24, { variant: 'road', gloss: 0.05 })); for (const s of [-3, 3]) line(b, 'bollard', x + s, z + 2.8, x + s, z - 1.6, 4.4, 0); }
  // back lot behind the strip: scenery and crates where cars that come over the ring touch down
  for (let i = 0; i < 4; i++) put(b, 'crate', -212 + i * 3.4, -340, i * 0.3); line(b, 'fence_wood', -216, -322, -194, -322, 2.7, 0); line(b, 'glass_panel', -213, -352, -197, -352, 2.8, 0); put(b, 'statue', -205, -364, 0.4); put(b, 'fruit_stall', -199, -332, 1); put(b, 'noodle_stall', -211, -330, 2); for (const x of [-226, -184]) put(b, 'floodlight', x, -336, x < -205 ? -1.2 : 1.2); put(b, 'neon_sign_post', -195.6, -291, PI); put(b, 'sign_arrow', -214.6, -290, PI);
}

// ------------------------------------------------------------------ the arcade: a glass-roofed street of small shops
function arcade(b: WorldBuilder, kit: CityKit): void {
  const [ax, az] = ARCADE.a, [zx, zz] = ARCADE.z, L = Math.hypot(zx - ax, zz - az), dx = (zx - ax) / L, dz = (zz - az) / L, hw = ARCADE.hw, G = onLand(b), at = (s: number, o: number): P2 => [ax + dx * s - dz * o, az + dz * s + dx * o], heading = Math.atan2(-dx, -dz);
  // o > 0 = right of the way in (east). Two long houses with shops on the inside
  const cuts = [3, 28, 53, 78, 103, L - 3]; for (let i = 0; i + 1 < cuts.length; i++) for (const s of [-1, 1] as const) {
    const s0 = cuts[i], s1 = cuts[i + 1], depth = s > 0 ? 18 : 14, a = at(s0, s * hw), c = at(s1, s * hw), d = at(s1, s * (hw + depth)), e = at(s0, s * (hw + depth)); kit.tower(s > 0 ? [c, a, e, d] : [a, c, d, e], { skin: i % 2 ? 'deco' : 'flats', h: 13 + ((i * 3 + (s > 0 ? 2 : 0)) % 5) * 1.6, fronts: [0], neon: (['amber', 'cyan', 'magenta', 'green'] as const)[(i + (s > 0 ? 1 : 0)) % 4], roof: 'none', lit: 0.6 });
  }
  // floor, ribs, lattice of the vault, lanterns down the middle
  sheet(b, [at(-2, hw - 0.2), at(-2, -hw + 0.2), at(L + 2, -hw + 0.2), at(L + 2, hw - 0.2)].reverse() as P2[], (x, z) => G(x, z) + 0.03, Look.plazaDark);
  for (let i = 0; i <= 10; i++) { const s = (L * i) / 10, [x, z] = at(s, 0); b.at(x, G(x, z), z, heading, () => { const R: V3[] = []; for (let k = 0; k <= 8; k++) { const a = (k / 8) * PI; R.push({ x: Math.cos(a) * hw, y: 7.4 + Math.sin(a) * 3.6, z: 0 }); } b.tube(R, i % 10 === 0 ? 0.34 : 0.22, Look.metalDark); for (const k of [-1, 1]) b.box(k * (hw - 0.1), 0, 0, 0.5, 7.4, 0.5, Look.concrete, { skipTop: true }); }); }
  for (const k of [-0.8, -0.35, 0.35, 0.8]) for (let i = 0; i < 5; i++) { const y = 7.4 + Math.sqrt(1 - k * k) * 3.6, p = at((L * i) / 5, k * hw), q = at((L * (i + 1)) / 5, k * hw); b.chunkAt(p[0], p[1]); b.beam(p[0], y + G(p[0], p[1]), p[1], q[0], y + G(q[0], q[1]), q[1], 0.12, Look.metal); }
  for (let s = 9; s < L; s += 17) { const [x, z] = at(s, 0), y = G(x, z) + 8.8; b.chunkAt(x, z); b.cyl(x, y + 0.2, z, 0.3, 0.34, mat(Led.warm, { kind: 7, glow: 0.6 }), { seg: 10, r2: 0.34 }); b.cyl(x, y + 0.5, z, 0.42, 0.22, Look.metalDark, { seg: 10, r2: 0.12 }); b.beam(x, y + 0.9, z, x, y + 2.2, z, 0.06, Look.metalDark); b.lamp({ x, y: y - 1.5, z, color: Led.warm, intensity: 1.35, radius: 15, halo: 1.4 }); }
  for (const [s, dir, t] of [[-0.6, 1, 'ARCADE'], [L + 0.6, -1, 'WAY OUT']] as const) { const [x, z] = at(s, 0); b.at(x, G(x, z), z, heading + (dir > 0 ? PI : 0), () => { b.box(0, 6.5, -0.1, hw * 2 + 1, 1.7, 0.4, Look.metalDark, { bottom: true }); kit.letters(t, 0, 6.88, -0.32, 0, 0.95, WHITE); }); }
  // the bare ends of the four corner houses: paint, as high as the shops
  for (const [i, o, art] of [[0, hw + 9.6, rays('teal', 'cream', 'sun')], [0, -hw - 7.4, leaves('cream', 'teal', 'leaf')], [1, hw + 9.6, leaves('navy', 'leaf', 'sky')], [1, -hw - 7.4, zigzag('cream', 'coral', 'navy')]] as const) { const [x, z] = at(i ? L - 3 + 0.06 : 3 - 0.06, o); b.at(x, G(x, z) + 0.2, z, heading + (i ? 0 : PI), () => art(new Board(b, Math.abs(o) > 16 ? 14 : 10.6, 3.7, 'render'))); }
  // furniture on both sides, a clean line down the middle
  for (let s = 14, i = 0; s < L - 8; s += 12, i++) for (const k of [-1, 1] as const) { const [x, z] = at(s + (k > 0 ? 5 : 0), k * (hw - 1.6)), t = (['planter', 'vending_machine', 'table_umbrella', 'newsbox', 'fruit_stall', 'bench'] as const)[(i * 2 + (k > 0 ? 1 : 0)) % 6]; put(b, t, x, z, heading + (k > 0 ? PI / 2 : -PI / 2)); }
}

// ------------------------------------------------------------------ the Northgate: Meridian Avenue drives through the foot of the tallest tower
function northgate(b: WorldBuilder, kit: CityKit): void {
  const W = 13.4, H = 10.4, z0 = -180, z1 = -238, t = Look.tile;
  for (const s of [-1, 1]) kit.tower(s > 0 ? [[W, z0], [33, z0], [33, z1], [W, z1]] : [[-33, z0], [-W, z0], [-W, z1], [-33, z1]], { skin: 'ribbon', h: 34, fronts: [0, 2], ground: 'lobby', neon: 'cyan', roof: 'none', bands: 3, col: 0x8f9596, col2: 0x26292b });
  b.chunkAt(0, -209); b.extrude([[-W, z0], [W, z0], [W, z1], [-W, z1]], H, 34, Skin.ribbon(0x8f9596, 0x26292b, 0.5, 21), { top: Look.roof, bay: 6 }); b.quad({ x: -W, y: H, z: z1 }, { x: W, y: H, z: z1 }, { x: W, y: H, z: z0 }, { x: -W, y: H, z: z0 }, Look.concreteDark, 0, 0, 5, 11, 0.8, 0.8); b.solid(0, H + 1, (z0 + z1) / 2, W, 1, (z0 - z1) / 2, 'wall');
  // lit tiles, three rows of lamps, bright frames at both mouths
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { const a = z0 - 0.2 - i * 14.4, c = a - 14.4, x = s * (W - 0.05), p = { x, y: 0, z: s > 0 ? c : a }, q = { x, y: 0, z: s > 0 ? a : c }; b.quad(p, q, { ...q, y: H }, { ...p, y: H }, t, 0, 0, 3.6, H / 4, 0.8, 1); b.box(s * (W - 0.12), 5.5, (a + c) / 2, 0.14, 0.1, a - c, STRIP, { bottom: true }); }
  for (let i = 0; i < 5; i++) { const z = z0 - 6 - i * 11.6; for (const x of [-6.5, 6.5]) b.box(x, H - 0.2, z, 0.3, 0.14, 7, STRIP, { bottom: true, skipTop: true }); b.lamp({ x: 0, y: H - 1, z, color: Led.neutral, intensity: 1.7, radius: 19, halo: 0 }); }
  for (const s of [-1, 1]) for (let i = 0; i < 6; i++) { const z = z0 - 5 - i * 9.6; b.box(s * (W - 0.16), 3.3, z, 0.3, 0.34, 1.1, Look.metalDark, { bottom: true }); b.box(s * (W - 0.3), 3.38, z, 0.1, 0.16, 0.9, Tube.warm, { bottom: true }); b.lamp({ x: s * (W - 2.2), y: 3.2, z, color: 0xffc890, intensity: 0.55, radius: 8, halo: 0.7 }); if (i % 2) b.box(s * (W - 0.1), 1, z + 4.8, 0.14, 1.5, 1.1, i === 3 ? Look.hazard : Look.metal); } // wall lights and service doors: nothing stands on the pavement in here
  for (const [z, d] of [[z0 + 0.35, 1], [z1 - 0.35, -1]] as const) { b.tube([{ x: -W, y: 0.2, z }, { x: -W, y: H, z }, { x: W, y: H, z }, { x: W, y: 0.2, z }], 0.5, Look.cassette); kit.letters('NORTHGATE', 0, H + 1.5, z + d * 0.25, d > 0 ? PI : 0, 2.2, mat(0x4aa8ff, { kind: 7, glow: 0.5 })); }
  for (const s of [-1, 1]) kit.billboard(s * 23, 15, z0 + 0.5, PI, 15, 8.4, Pics.billboards[s > 0 ? 2 : 3], { power: 0.32 });
  b.at(0, 33, 0, 0, () => kit.tower(roundCorners(rect(-21, -230, 21, -188), 5, 2), { skin: 'glass', h: 125, fronts: [], ground: 'plain', neon: 'cyan', edges: true, setbacks: 3, crown: 'spire', roof: 'none', solid: false, lit: 0.55 }));
}

// ------------------------------------------------------------------ the atrium. The glass fronts and the mobile belong to setpieces/glasshouse.ts
function atrium(b: WorldBuilder, kit: CityKit): void {
  const { x: cx, hw, s: zs, n: zn, door } = ATRIUM, G = onLand(b), L = zs - zn, H = 25;
  // the two wings, then their insides: shops below, three galleries, lit offices up to the roof
  kit.lite = false; kit.tower([[cx - hw - 22, zs + 3.6], [cx - hw, zs + 3.6], [cx - hw, zn], [cx - hw - 22, zn]], { skin: 'glass', h: 74, fronts: [0, 2], ground: 'lobby', neon: 'cyan', edges: true, podium: 5, setbacks: 1, crown: 'slant', roof: 'none', lit: 0.55 });
  kit.tower([[cx + hw, zs + 3.6], [cx + hw + 20, zs + 3.6], [cx + hw + 20, zn], [cx + hw, zn]], { skin: 'ribbon', h: 46, col: 0xb6b2a8, col2: 0x26292b, fronts: [0, 1, 2], ground: 'lobby', neon: 'magenta', bands: 4, roof: 'none', lit: 0.55 }); kit.lite = true;
  for (const s of [-1, 1] as const) {
    const x = cx + s * (hw - 0.35), N = 4; for (let i = 0; i < N; i++) { const a = zs - (L * i) / N, c = zs - (L * (i + 1)) / N, y = Math.max(G(x, a), G(x, c)) - KERB; b.at(0, y, 0, 0, () => { b.chunkAt(x, (a + c) / 2); kit.shops(s > 0 ? [x, c] : [x, a], s > 0 ? [x, a] : [x, c], { h: 4.6, neon: s > 0 ? 'magenta' : 'cyan', signs: false }); b.wall(x, s > 0 ? c : a, x, s > 0 ? a : c, 4.6, H - y, Skin.office(0xb3a996, 0x2a2c2e, 0.75, 40 + i * 3 + (s > 0 ? 1 : 0))); }); }
    for (const [k, t] of [[9.6, 'cyan'], [14.4, 'warm'], [19.2, 'magenta']] as const) { b.chunkAt(cx, (zs + zn) / 2); b.box(cx + s * (hw - 1.7), k, (zs + zn) / 2, 2.8, 0.4, L - 1, Look.concrete, { bottom: true }); b.beam(cx + s * (hw - 3.12), k + 0.05, zs - 1, cx + s * (hw - 3.12), k + 0.05, zn + 1, 0.07, STRIP); void t; b.det(() => b.beam(cx + s * (hw - 3.1), k + 1.4, zs - 1, cx + s * (hw - 3.1), k + 1.4, zn + 1, 0.08, Look.chrome)); }
  }
  // polished floor, roof lattice
  sheet(b, rect(cx - hw, zn, cx + hw, zs + 3.4), (x, z) => G(x, z) + 0.035, withMat(Look.plazaDark, { col: 0x5c5a56, gloss: 0.7 })); b.chunkAt(cx, -190);
  for (let i = 0; i <= 8; i++) { const z = zs - (L * i) / 8; b.beam(cx - hw, H, z, cx, H + 4.2, z, 0.34, Look.metal); b.beam(cx, H + 4.2, z, cx + hw, H, z, 0.34, Look.metal); if (i % 2 === 0) b.beam(cx - hw, H, z, cx + hw, H, z, 0.2, Look.metal); } for (const [o, y] of [[-hw, H], [-hw / 2, H + 2.1], [0, H + 4.2], [hw / 2, H + 2.1], [hw, H]] as const) b.beam(cx + o, y, zs, cx + o, y, zn, 0.26, Look.metal);
  for (let i = 0; i < 5; i++) { const z = zs - 12 - i * 24; b.lamp({ x: cx - 9, y: 7, z, color: i % 2 ? Led.neutral : Led.warm, intensity: 1.5, radius: 21, halo: 0 }); b.lamp({ x: cx + 9, y: 7, z: z - 10, color: i % 2 ? Led.warm : Led.neutral, intensity: 1.5, radius: 21, halo: 0 }); }
  // both fronts: frame of the doorway. The ground floor glass is breakable, everything above it hangs on the set piece
  for (const [z, d] of [[zs + 3.6, 1], [zn, -1]] as const) {
    const y = G(cx, z) - KERB; b.at(cx, y, z, d > 0 ? PI : 0, () => { for (const x of [-door, door]) b.box(x, 0, 0, 1.1, 5.6, 1.1, Look.concrete, { solid: 'wall', bevel: 0.1 }); b.box(0, 5.2, 0, hw * 2, 0.9, 1.3, Look.metalDark, { bottom: true, solid: 'wall' }); b.box(0, 5.12, -0.4, hw * 1.9, 0.08, 0.12, STRIP, { bottom: true }); kit.letters(d > 0 ? 'WALK IN' : 'NO RUNNING', 0, 5.36, -0.67, 0, 0.56, STRIP); b.lamp({ x: 0, y: 5, z: -4, color: Led.neutral, intensity: 1.4, radius: 16, halo: 0 }); });
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) put(b, 'shop_window', cx + s * (door + 2.6 + i * 3.6), z - d * 0.4, d > 0 ? PI : 0); for (let i = 0; i < 6; i++) put(b, 'glass_panel', cx - door + 1.9 + i * 2.72, z, d > 0 ? PI : 0);
  }
  // green islands with benches, and a coffee cart: out of the straight line x 86 to 102
  for (const [t, x, z, h] of [['tree', 80, -156, 0], ['tree', 108, -170, 0], ['tree', 80, -206, 0], ['tree', 108, -222, 0], ['planter', 80, -152, 1.57], ['planter', 80, -160, 1.57], ['planter', 108, -166, 1.57], ['planter', 108, -174, 1.57], ['planter', 80, -210, 1.57], ['planter', 108, -218, 1.57], ['kiosk', 106.5, -194, PI / 2], ['noodle_stall', 81, -182, -PI / 2], ['statue', 107, -142, 0.3], ['vending_machine', 77, -230, -PI / 2], ['vending_machine', 77, -231.4, -PI / 2]] as const) put(b, t, x, z, h);
  line(b, 'cafe_chair', 104, -186, 108, -189, 1.7, 1); line(b, 'cafe_chair', 79, -176, 83, -177, 1.7, 2); put(b, 'table_umbrella', 105, -200, 0); put(b, 'table_umbrella', 82.5, -190, 1);
}

// ------------------------------------------------------------------ office hill
function offices(kit: CityKit): void {
  const O = { hMin: 18, hMax: 72, wMin: 18, wMax: 30, depth: 19, kinds: ['glass', 'office', 'ribbon', 'office', 'deco'] as ('glass' | 'office' | 'ribbon' | 'deco')[] };
  kit.street('gh_paperclip', -1, [40, -290], [158, -282], O); kit.street('gh_paperclip', -1, [198, -274], [338, -250], { ...O, hMax: 58 });
  kit.street('gh_paperclip', 1, [36, -256], [50, -254], { ...O, hMin: 30, hMax: 40 }); kit.street('gh_paperclip', 1, [204, -240], [251, -233], { ...O, hMax: 46 }); kit.street('gh_paperclip', 1, [273, -230], [334, -219], { ...O, hMax: 46 });
  kit.street('halogen', -1, [226, -133], [252, -133], { ...O, hMax: 30 }); kit.street('halogen', -1, [272, -133], [306, -134], { ...O, hMax: 30 }); kit.street('halogen', -1, [168, -133], [190, -133], { ...O, hMin: 34, hMax: 40 });
  kit.street('beacon', -1, [190, -232], [180, -172], { ...O, hMax: 40, depth: 17 }); kit.street('beacon', 1, [151, -222], [136, -160], { ...O, hMax: 30, depth: 12 });
  // Fountain Avenue, core side, then the outer side up to the ring
  const at = (s: number, off: number): P2 => { const p = onHill(s, off); return [p.x, p.z]; };
  kit.street('gh_fountain', 1, at(114, 17), at(130, 17), { ...O, hMin: 20, hMax: 26, wMin: 12 }); kit.street('gh_fountain', 1, at(231, 17), at(247, 17), { ...O, hMax: 34, depth: 14 }); kit.street('gh_fountain', 1, at(298, 17), at(352, 17), { ...O, hMax: 50 });
  kit.street('gh_fountain', -1, at(44, -17), at(76, -17), { ...O, hMax: 24 }); kit.street('gh_fountain', -1, at(114, -17), at(250, -17), { ...O, hMax: 62 }); kit.street('gh_fountain', -1, at(292, -17), at(346, -17), { ...O, hMax: 46 }); kit.street('gh_fountain', 1, at(44, 17), at(74, 17), { ...O, hMax: 24 });
  // Meridian Avenue climbs to the ring between terraces
  const T = { ...O, hMin: 13, hMax: 26, kinds: ['flats', 'brick', 'deco'] as ('flats' | 'brick' | 'deco')[] }; kit.street('meridian', 1, [18, -296], [18, -372], T); kit.street('meridian', -1, [-18, -296], [-18, -372], T);
}

// ------------------------------------------------------------------ OVERKILL & SONS, demolition: a house across the avenue
function headOffice(b: WorldBuilder, kit: CityKit): void {
  const c = onHill(OVERKILL.s), D = OVERKILL.half, y = b.groundY(c.x, c.z), W = 17.2, Y0 = OVERKILL.floor, Y1 = OVERKILL.roof;
  for (const s of [-1, 1]) { const o = onHill(OVERKILL.s, s * 25.6); kit.tower(rectAt(o.x, o.z, 17, D * 2, DOWNHILL), { skin: 'deco', h: 16, col: 0xa48f74, col2: 0x3c2c20, fronts: [0, 1, 2, 3], ground: 'lobby', neon: 'amber', roof: 'none', lit: 0.7, edges: true }); }
  b.at(c.x, y, c.z, DOWNHILL, () => {
    b.extrude([[-W, D - 2], [W, D - 2], [W, -D + 2], [-W, -D + 2]], Y0, Y1, Skin.deco(0xa48f74, 0x3c2c20, 0.8, 77), { top: Look.roof, bay: 3 }); b.quad({ x: -W, y: Y0, z: -D + 2 }, { x: W, y: Y0, z: -D + 2 }, { x: W, y: Y0, z: D - 2 }, { x: -W, y: Y0, z: D - 2 }, Look.concreteDark, 0, 0, 6, 3, 0.7, 0.7); b.solid(0, (Y0 + Y1) / 2, 0, W, (Y1 - Y0) / 2, D - 2, 'wall');
    for (const z of [-D + 1.9, D - 1.9]) { b.box(0, Y0 - 0.1, z, W * 2, 0.5, 0.5, Look.stone, { bottom: true }); b.box(0, Y1 - 0.1, z, W * 2, 0.8, 0.6, Look.stone, { bottom: true }); } b.box(0, Y0 + 1, D - 1.95, 31, 5.9, 0.4, Look.frame, { bottom: true }); kit.letters('OVERKILL & SONS', 0, Y0 + 3.7, D - 1.6, PI, 2.3, Tube.amber); kit.letters('YOU BUILD IT WE BREAK IT', 0, Y0 + 1.6, D - 1.6, PI, 1.05, WHITE);
    // frame that carries the sign; the letters themselves are the set piece
    for (let x = -20; x <= 20.1; x += 5) { b.beam(x, Y1, -D + 3.6, x, Y1 + 8.6, -D + 3.6, 0.2, Look.metalDark); b.beam(x, Y1, -D + 7, x, Y1 + 6, -D + 3.7, 0.15, Look.metalDark); } for (const k of [0.9, 4.2, 7.6]) b.beam(-20.6, Y1 + k, -D + 3.7, 20.6, Y1 + k, -D + 3.7, 0.2, Look.metalDark);
    for (const x of [-10, 0, 10]) b.lamp({ x, y: Y0 - 0.5, z: 0, color: Led.warm, intensity: 1.3, radius: 17, halo: 0 }); for (const s of [-1, 1]) kit.beacon(s * 21, Y1 + 10, -D + 3.7); b.lamp({ x: 0, y: 8, z: -26, color: Neon.amber, intensity: 0.9, radius: 24, halo: 0 });
  });
}
/** Steps for people with a lift pass: smooth enough for a car, dressed with nosings, rails and a sign. */
function steps(b: WorldBuilder, kit: CityKit): void {
  const { x, hw, line: l } = STEPS, G = onLand(b), top = l[1][0], end = l[2][0]; b.chunkAt(x, (top + end) / 2);
  for (let z = top; z <= end; z += 1.25) { const y = (q: number) => G(x, q) + 0.03; b.quad({ x: x - hw, y: y(z + 0.3), z: z + 0.3 }, { x: x + hw, y: y(z + 0.3), z: z + 0.3 }, { x: x + hw, y: y(z), z }, { x: x - hw, y: y(z), z }, Look.paintWhite, 0, 0, 3, 0.06, 0.7, 0.7); }
  for (const s of [-1, 1]) { const X = x + s * (hw + 0.4); for (let z = top - 14; z < end + 14; z += 7) { const y0 = G(X, z), y1 = G(X, z + 7); b.chunkAt(X, z); b.beam(X, y0 + 0.95, z, X, y1 + 0.95, z + 7, 0.14, Look.metal); b.box(X, Math.min(y0, y1) - 0.2, z + 3.5, 0.5, 0.95 + Math.abs(y0 - y1), 7, Look.concrete, { solid: 'wall' }); } }
  b.at(x, G(x, top - 18), top - 18, PI, () => { for (const s of [-1, 1]) b.box(s * (hw + 0.6), 0, 0, 0.6, 7, 0.6, Look.metal, { solid: 'wall' }); b.box(0, 5.3, 0, hw * 2 + 1.8, 1.8, 0.4, Look.metalDark, { bottom: true }); for (const s of [-1, 1]) b.at(0, 5.65, s * 0.27, s > 0 ? PI : 0, () => kit.letters('PLEASE TAKE THE LIFT', 0, 0, 0, 0, 0.82, STRIP)); });
  for (const z of [-222, -200, -184, -160, -142]) b.lamp({ x, y: G(x, z) + 5, z, color: z % 4 ? Led.warm : Led.neutral, intensity: 1.3, radius: 16, halo: 0 });
  for (const [t, dx, z] of [['planter', -5.6, -216], ['planter', 5.6, -216], ['kiosk', 5, -166], ['bench', -6, -168], ['cafe_chair', 3, -164], ['newsbox', -6, -146]] as const) put(b, t, x + dx, z, dx > 0 ? PI / 2 : -PI / 2);
}
/** Service road on stilts behind the avenue. Its low end is a drop, its high end a wall, until something leans against it. */
function longDeck(b: WorldBuilder, kit: CityKit): void {
  const n = 40, L0 = lengthOf(LONGDECK as V3[]), P: V3[] = []; for (let i = 0; i <= n; i++) P.push(smooth(LONGDECK, (L0 * i) / n));
  deck(b, { pts: P, halfWidth: 6.6, ground: b.groundY, columns: 24, lanes: 1, startCap: true, endCap: true, keep: (x) => Math.abs(x - STEPS.x) < STEPS.hw + 3 }); const a = P[0], q = along(P, 1).d, h = Math.atan2(-q.x, -q.z);
  for (let s = 14; s < L0 - 12; s += 26) { const p = along(P, s), nx = -p.d.z, nz = p.d.x; put(b, 'lamp', p.p.x + nx * 5.6, p.p.z + nz * 5.6, Math.atan2(nx, nz), { y: p.p.y }); }
  for (const [s, t] of [[24, 'crate'], [25.6, 'crate'], [58, 'barrel'], [59.4, 'barrel'], [92, 'tyre_stack'], [120, 'fence_metal']] as const) { const p = along(P, s), nx = -p.d.z, nz = p.d.x; put(b, t, p.p.x + nx * -3.4, p.p.z + nz * -3.4, h, { y: p.p.y }); }
  const e = P[P.length - 1], d = along(P, lengthOf(P) - 1).d; b.at(e.x, e.y, e.z, Math.atan2(-d.x, -d.z), () => { b.beam(-6.4, 0.05, 0, 6.4, 0.05, 0, 0.16, Tube.amber); b.lamp({ x: 0, y: 1.4, z: 2, color: Neon.amber, intensity: 0.8, radius: 13, halo: 0 }); });
  // the wall at the avenue, with a sign that is asking for it
  const low = b.groundY(a.x, a.z) - a.y - 0.4; b.at(a.x, a.y, a.z, h + PI, () => { b.box(0, low, 0.3, 13.2, -low - 0.05, 0.8, Look.concrete, { solid: 'wall', aoBase: 0.5 }); kit.letters('NO WAY UP', 0, -1.45, -0.22, 0, 1.1, Tube.red); b.lamp({ x: 0, y: -0.5, z: -3, color: Neon.red, intensity: 1, radius: 13, halo: 0 }); }); for (const o of [-3.8, 0, 3.8]) put(b, 'fence_metal', a.x + q.x * 1.2 - q.z * o, a.z + q.z * 1.2 + q.x * o, h, { y: a.y });
}
