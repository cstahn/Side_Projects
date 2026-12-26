/**
 * Kerbside things that go up, drawn in code from a few boxes and pipes (no pack needed): where they stand is decided by districts/kerbside.ts, what they do beside the bang by propboom.ts.
 *   transformer   grey-green cabinet: a blue arc, a small bang, and the street lamps round it go out          gas_cage    six bottles behind bars: a bang, and three of them take off
 *   gas_main      yellow pipe in an open hole: a big bang, then a flame out of the ground for twelve seconds   fireworks   a stand full of rockets: a bang, and five seconds of colours over the street
 *   d_bottle      one gas bottle, also for the lorry (vehicle/cookoff.ts)
 * One sign for everything that goes boom: an orange diamond, and at night a small amber lamp that blinks once a second (world/harm.ts lights it).
 */
import type { IAssets } from '../core/contracts';
import type { BlastLook, V3 } from '../core/types';
import { v3 } from '../core/math';
import { PROPS, type PropInfo } from './propdefs';
import { glow, mat, WorldBuilder, type Mat } from './builder';

/** What a bang of this thing brings besides: look of the blast, street lamps go out, bottles that take off, seconds of flame out of the ground, seconds of rockets, hydrants in the neighbourhood burst. */
export interface Beside { look?: BlastLook; dark?: true; rockets?: number; flame?: number; show?: number; wets?: number }
export const BOOM: Record<string, Beside | undefined> = { transformer: { look: 'arc', dark: true }, gas_cage: { rockets: 3 }, gas_main: { flame: 12, wets: 12 }, fireworks: { look: 'firework', show: 5 } };
export const BOOM_TYPES = ['transformer', 'gas_cage', 'gas_main', 'fireworks'] as const;
export type BoomType = (typeof BOOM_TYPES)[number];

const add = (id: BoomType, o: Pick<PropInfo, 'half' | 'mass' | 'breakSpeed' | 'value' | 'boost' | 'material' | 'blast'> & Partial<PropInfo>): void => { PROPS[id] ??= { id, type: id, mesh: 'p_' + id, pieces: [], topple: false, whole: 1, push: o.breakSpeed, bits: [], tints: [], shape: 'box', reflect: true, cullDist: 240, effect: 'explode', ...o }; };
add('transformer', { half: v3(0.6, 0.8, 0.42), mass: 260, breakSpeed: 8, push: 5, value: 260, boost: 0.06, material: 'metal', bits: [['d_metal', 3]], blast: [4.5, 6] });
add('gas_cage', { half: v3(0.85, 0.85, 0.5), mass: 190, breakSpeed: 6, push: 4, value: 320, boost: 0.07, material: 'metal', bits: [['d_pipe', 3]], blast: [8, 9.5] });
add('gas_main', { half: v3(0.95, 0.5, 0.6), mass: 150, breakSpeed: 5, value: 360, boost: 0.08, material: 'metal', bits: [['d_pipe', 2], ['d_metal', 2]], blast: [13, 13] });
add('fireworks', { half: v3(1.2, 1.15, 0.75), mass: 150, breakSpeed: 4.5, value: 420, boost: 0.1, material: 'wood', bits: [['d_plank', 3], ['d_paper', 6]], blast: [8.5, 9] });

const ORANGE = mat(0xe8650c, { gloss: 0.4 }), BLACK = mat(0x17181a), GREY = mat(0x6c7a70, { gloss: 0.25 }), DARK = mat(0x3a4246, { gloss: 0.2 }), STEEL = mat(0x8d9499, { gloss: 0.5 }), YELLOW = mat(0xe2b41a, { gloss: 0.4 }), WOOD = mat(0x9a7448), RED = mat(0xb8332c), CREAM = mat(0xe9e0cc), AMBER = glow(0xffa01e, 0.9), EARTH = mat(0x4b4038);
/** The sign: an orange diamond with a black rim and an exclamation mark. `at` = a point of it: metres to the right as one looks at it, up, and out towards the eye. */
const plate = (b: WorldBuilder, r: number, at: (u: number, v: number, d: number) => V3): void => {
  const q = (k: number, d: number, m: Mat): void => b.quad(at(0, -k, d), at(k, 0, d), at(0, k, d), at(-k, 0, d), m), bar = (w0: number, y0: number, w1: number, y1: number): void => b.quad(at(-w0 * r, y0 * r, 0.028), at(w0 * r, y0 * r, 0.028), at(w1 * r, y1 * r, 0.028), at(-w1 * r, y1 * r, 0.028), BLACK); q(r, 0.012, BLACK); q(r * 0.8, 0.02, ORANGE); bar(0.07, -0.12, 0.12, 0.4); bar(0.08, -0.36, 0.08, -0.2);
};
/** On a side that looks along -z, or along +z. */
export function diamond(b: WorldBuilder, x: number, y: number, z: number, r: number, back = false): void { const s = back ? -1 : 1; plate(b, r, (u, v, d) => v3(x - u * s, y + v, z - d * s)); }
const bottle = (b: WorldBuilder, x: number, y: number, z: number, h = 0.72): void => { b.cyl(x, y, z, 0.14, h, ORANGE, { seg: 8, cap: false }); b.cyl(x, y + h, z, 0.14, 0.09, ORANGE, { seg: 8, r2: 0.06 }); b.cyl(x, y + h + 0.09, z, 0.045, 0.08, STEEL, { seg: 6 }); b.cyl(x, y + h * 0.45, z, 0.144, 0.1, CREAM, { seg: 8, cap: false }); };
type Draw = (b: WorldBuilder) => void;
/** Sides and backs of the two bodies, metres from their middle (cars.bin). */ const LORRY = { x: 1.215, z: 3.4 }, TANKER = { x: 1.2, z: 4.88 };
const WHOLE: Record<BoomType, Draw> = {
  transformer: (b) => { b.box(0, 0, 0, 1.24, 0.1, 0.88, DARK); b.box(0, 0.1, 0, 1.16, 1.36, 0.8, GREY, { bevel: 0.04 }); b.box(0, 1.46, 0, 1.26, 0.08, 0.9, DARK); for (let i = 0; i < 5; i++) for (const s of [-1, 1]) b.box(s * 0.59, 0.32 + i * 0.12, 0, 0.03, 0.04, 0.56, DARK); b.box(0, 0.12, -0.41, 0.02, 1.3, 0.02, DARK); b.box(0.09, 0.7, -0.42, 0.04, 0.18, 0.04, STEEL); diamond(b, -0.28, 0.98, -0.41, 0.24); diamond(b, 0, 0.92, 0.41, 0.24, true); b.cyl(0.42, 1.54, 0, 0.06, 0.1, AMBER, { seg: 6 }); },
  gas_cage: (b) => { b.box(0, 0, 0, 1.7, 0.08, 1, DARK); for (const x of [-0.5, 0, 0.5]) for (const z of [-0.22, 0.22]) bottle(b, x, 0.08, z, 0.98); for (const x of [-0.82, 0.82]) for (const z of [-0.46, 0.46]) b.beam(x, 0.08, z, x, 1.62, z, 0.05, STEEL); for (const y of [0.5, 1.05, 1.6]) for (const z of [-0.46, 0.46]) b.beam(-0.82, y, z, 0.82, y, z, 0.035, STEEL); for (const y of [0.5, 1.05, 1.6]) for (const x of [-0.82, 0.82]) b.beam(x, y, -0.46, x, y, 0.46, 0.035, STEEL); b.box(0, 1.62, 0, 1.76, 0.05, 1.04, DARK); diamond(b, 0, 0.78, -0.49, 0.27); diamond(b, 0, 0.78, 0.49, 0.27, true); b.cyl(0.7, 1.67, 0, 0.06, 0.1, AMBER, { seg: 6 }); },
  gas_main: (b) => { b.box(0, 0, 0, 1.9, 0.12, 1.2, EARTH); b.beam(-0.95, 0.24, 0, 0.95, 0.24, 0, 0.26, YELLOW, 0.26, true); b.cyl(0, 0.2, 0, 0.13, 0.52, YELLOW, { seg: 8 }); b.cyl(0, 0.72, 0, 0.24, 0.05, RED, { seg: 10 }); for (const s of [-1, 1]) { b.beam(s * 0.9, 0.1, -0.55, s * 0.9, 1, -0.55, 0.05, STEEL); b.beam(s * 0.9, 0.1, 0.55, s * 0.9, 1, 0.55, 0.05, STEEL); } for (const z of [-0.55, 0.55]) { b.box(0, 0.78, z, 1.8, 0.2, 0.03, ORANGE); for (const x of [-0.6, 0, 0.6]) b.box(x, 0.78, z, 0.26, 0.202, 0.034, CREAM); } diamond(b, 0, 0.5, -0.58, 0.2); diamond(b, 0, 0.5, 0.58, 0.2, true); b.cyl(0.9, 1, -0.55, 0.06, 0.1, AMBER, { seg: 6 }); },
  fireworks: (b) => { b.box(0, 0, 0, 2.3, 0.85, 0.9, RED); b.box(0, 0.85, 0, 2.4, 0.06, 1, WOOD); for (const x of [-1.12, 1.12]) for (const z of [-0.42, 0.42]) b.beam(x, 0.9, z, x, 2.05, z, 0.06, WOOD); for (let i = 0; i < 6; i++) { const m = i % 2 ? CREAM : RED, x0 = -1.26 + i * 0.42; b.quad(v3(x0 + 0.42, 1.98, -0.78), v3(x0, 1.98, -0.78), v3(x0, 2.26, 0), v3(x0 + 0.42, 2.26, 0), m); b.quad(v3(x0, 1.98, 0.62), v3(x0 + 0.42, 1.98, 0.62), v3(x0 + 0.42, 2.26, 0), v3(x0, 2.26, 0), m); } const C = [ORANGE, YELLOW, mat(0x2f7fc4), mat(0x3f9a57), mat(0x8a4fb8)]; for (let i = 0; i < 10; i++) { const x = -0.95 + i * 0.21, z = i % 2 ? 0.12 : -0.14; b.cyl(x, 0.91, z, 0.06, 0.34, C[i % 5], { seg: 6, cap: false }); b.cyl(x, 1.25, z, 0.07, 0.12, C[(i + 2) % 5], { seg: 6, r2: 0.01 }); } diamond(b, 0, 0.44, -0.46, 0.27); diamond(b, 0, 0.44, 0.46, 0.27, true); b.cyl(1.12, 2.06, 0, 0.06, 0.1, AMBER, { seg: 6 }); },
};
/** What is left of them: a few plain pieces, each about its own middle. */
const PIECES: Record<BoomType, readonly (readonly [V3, Draw])[]> = {
  transformer: [[v3(0, 0.75, -0.38), (b) => b.box(0, -0.6, 0, 1.1, 1.2, 0.06, GREY)], [v3(0, 0.75, 0.3), (b) => b.box(0, -0.55, 0, 1.05, 1.1, 0.08, DARK)], [v3(0.1, 0.5, 0), (b) => { b.box(0, -0.35, 0, 0.6, 0.6, 0.4, DARK); b.cyl(0, 0.25, 0, 0.1, 0.2, STEEL, { seg: 6 }); }]],
  gas_cage: [[v3(0, 0.8, -0.46), (b) => { for (const x of [-0.8, 0.8]) b.beam(x, -0.7, 0, x, 0.7, 0, 0.05, STEEL); for (const y of [-0.3, 0.3, 0.7]) b.beam(-0.8, y, 0, 0.8, y, 0, 0.04, STEEL); }], [v3(0, 1.6, 0), (b) => b.box(0, -0.03, 0, 1.6, 0.06, 0.9, DARK)], [v3(0.5, 0.6, 0.2), (b) => bottle(b, 0, -0.5, 0, 0.9)]],
  gas_main: [[v3(0, 0.25, 0), (b) => b.beam(-0.7, 0, 0, 0.7, 0, 0, 0.26, YELLOW, 0.26, true)], [v3(0, 0.85, -0.55), (b) => b.box(0, -0.1, 0, 1.8, 0.2, 0.04, ORANGE)], [v3(0, 0.85, 0.55), (b) => b.box(0, -0.1, 0, 1.8, 0.2, 0.04, ORANGE)]],
  fireworks: [[v3(0, 0.45, -0.4), (b) => b.box(0, -0.4, 0, 2.1, 0.8, 0.06, RED)], [v3(0, 2.1, 0), (b) => b.box(0, -0.03, 0, 2.2, 0.05, 1.1, CREAM)], [v3(0.3, 0.9, 0.2), (b) => b.box(0, -0.03, 0, 1.6, 0.06, 0.7, WOOD)]],
};
/** The sign on wheels, in the space of the car (front along -z): boards on both sides and at the back. The lorry with the bottles also wears a broad orange band: its box is white on every other one. */
const side = (b: WorldBuilder, x: number, y0: number, y1: number, z0: number, z1: number, m: Mat): void => { for (const s of [-1, 1]) b.quad(v3(x * s, y0, s > 0 ? z1 : z0), v3(x * s, y0, s > 0 ? z0 : z1), v3(x * s, y1, s > 0 ? z0 : z1), v3(x * s, y1, s > 0 ? z1 : z0), m); };
/** A diamond that looks to the side (+x and -x). */
const flank = (b: WorldBuilder, x: number, y: number, z: number, r: number): void => { for (const s of [-1, 1]) plate(b, r, (u, v, d) => v3((x + d) * s, y + v, z - u * s)); };
const WHEELS: Record<string, Draw> = {
  sign_lorry: (b) => { side(b, LORRY.x, 1.1, 1.75, -0.9, LORRY.z - 0.1, ORANGE); b.quad(v3(-1.05, 1.1, LORRY.z), v3(1.05, 1.1, LORRY.z), v3(1.05, 1.75, LORRY.z), v3(-1.05, 1.75, LORRY.z), ORANGE); flank(b, LORRY.x + 0.01, 2.05, 1.2, 0.62); diamond(b, 0, 2.05, LORRY.z + 0.01, 0.6, true); },
  sign_tanker: (b) => { flank(b, TANKER.x, 1.95, 1.2, 0.5); diamond(b, 0, 1.95, TANKER.z, 0.55, true); },
};
/** Puts the shapes among the models of the packs, once. Together about 60 KB. */
export function drawBoom(A: IAssets | undefined): void {
  const put = (A as { add?(name: string, g: unknown, meta?: Record<string, unknown>): void } | undefined)?.add?.bind(A); if (!put || A!.has('d_bottle')) return; const shape = (name: string, f: Draw, meta?: Record<string, unknown>): void => { const b = new WorldBuilder(); b.group(0, () => f(b)); const c = b.finish()[0]; b.release(); if (c) put(name, c.geometry, meta); };
  for (const n in WHEELS) shape(n, WHEELS[n]); shape('d_bottle', (b) => bottle(b, 0, -0.45, 0), { off: [0, 0, 0], shape: 'cyl' }); for (const t of BOOM_TYPES) { shape('p_' + t, WHOLE[t]); PIECES[t].forEach(([o, f], k) => shape(`p_${t}_k${k}`, f, { off: [o.x, o.y, o.z] })); }
}
