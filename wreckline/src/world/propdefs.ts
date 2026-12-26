/**
 * Every breakable thing in the city: how big, how heavy, how hard to break and what it does when it goes.
 * Models come from tools/blender/props.py ('p_<id>' and the broken pieces 'p_<id>_k0..').
 * A prop's FRONT faces -z, so its heading is the direction its front looks. A lamp reaches over whatever it faces.
 */
import type { LampDef } from '../core/contracts';
import type { PropDef, PropMaterial, V3 } from '../core/types';
import { v3 } from '../core/math';
import { AREAS } from './districts/plan';

export type PropType = keyof typeof T;
export type PropShape = 'box' | 'cyl' | 'cylx' | 'cylz' | 'ball';

/** What only the destruction module needs to know. */
export interface PropInfo extends PropDef {
  type: string;
  /** Falls over in one piece, hinged at the foot. */
  topple: boolean;
  /** Below breakSpeed x whole it flies off in one piece, above that it bursts into pieces. */
  whole: number;
  /** Closing speed that shoves it loose without breaking it (a dumpster nudged aside). */
  push: number;
  /** Extra loose bits: [mesh, count]. */
  bits: readonly (readonly [string, number])[];
  /** Paint colours picked from when the builder gives no tint. */
  tints: readonly number[];
  shape: PropShape;
  /** Shows up in the wet road. */
  reflect: boolean;
  /** Radius and power when it blows up. */
  blast?: readonly [number, number];
  /** Hangs on a baked house, high up (propdefs-fronts.ts): no collider and no fine mesh of its own, and what falls never touches a car. The number: how fast a car must hit the wall under it, m/s, to shake it off. */
  hung?: number;
  /** Belongs to a house that can fall, and what it does there (houseparts.ts): no collider and no fine mesh of its own, houses.ts looks after it. */
  part?: 'wall' | 'up' | 'hang' | 'in' | 'floor' | 'sag' | 'ruin';
}

interface Row {
  h: [number, number, number]; m: number; brk: number; v: number; b: number; mat: PropMaterial; fx?: PropDef['effect'];
  cull?: number; wind?: number; topple?: 1; whole?: number; push?: number; bits?: [string, number][]; tints?: number[]; shape?: PropShape; glow?: 1; blast?: [number, number];
}
/* h half size of the collider, m mass in kg (how much speed it steals), brk closing speed in m/s that breaks it, v points, b boost gift. */
const T = {
  cone:            { h: [.22, .47, .22], m: 6, brk: 1.6, v: 25, b: .010, mat: 'plastic', wind: .55, whole: 14, cull: 105 },
  barrier:         { h: [1.05, .5, .3], m: 120, brk: 6, v: 90, b: .025, mat: 'plastic', push: 3, tints: [0xd8430f, 0xd8430f, 0xe6e2d8], cull: 170, glow: 1 },
  barrel:          { h: [.37, .54, .37], m: 60, brk: 5, v: 220, b: .05, mat: 'metal', fx: 'explode', push: 2.5, bits: [['d_metal', 2]], cull: 160, blast: [9, 10], shape: 'cyl' },
  bin:             { h: [.34, .55, .34], m: 25, brk: 3, v: 50, b: .015, mat: 'metal', fx: 'papers', wind: .8, whole: 3.5, bits: [['d_paper', 4]], cull: 130, shape: 'cyl' },
  dumpster:        { h: [1.18, .78, .68], m: 420, brk: 12, v: 160, b: .035, mat: 'metal', fx: 'papers', push: 4.5, bits: [['d_paper', 4], ['d_metal', 1]], tints: [0x2f5d3a, 0x27456a, 0x5a5f60, 0x6a4026], cull: 190 },
  hydrant:         { h: [.22, .5, .22], m: 90, brk: 7, v: 150, b: .04, mat: 'metal', fx: 'hydrant', whole: 1.6, cull: 130, shape: 'cyl' },
  bench:           { h: [1, .48, .32], m: 60, brk: 4, v: 70, b: .02, mat: 'wood', bits: [['d_plank', 2]], cull: 150 },
  lamp:            { h: [.17, 4.1, .17], m: 210, brk: 8.5, v: 180, b: .05, mat: 'metal', fx: 'sparks', topple: 1, cull: 420, glow: 1 },
  lamp_double:     { h: [.17, 4.1, .17], m: 260, brk: 9, v: 220, b: .055, mat: 'metal', fx: 'sparks', topple: 1, cull: 420, glow: 1 },
  trafficlight:    { h: [.17, 3.2, .17], m: 220, brk: 8.5, v: 240, b: .055, mat: 'metal', fx: 'sparks', topple: 1, cull: 300, glow: 1 },
  sign_stop:       { h: [.1, 1.5, .1], m: 30, brk: 3.5, v: 60, b: .02, mat: 'metal', topple: 1, wind: .85, cull: 190, glow: 1 },
  sign_arrow:      { h: [1.1, .95, .12], m: 45, brk: 4, v: 80, b: .025, mat: 'metal', wind: .7, whole: 3, cull: 240, glow: 1 },
  parking_meter:   { h: [.14, .8, .12], m: 28, brk: 4, v: 60, b: .015, mat: 'metal', fx: 'sparks', topple: 1, cull: 95 },
  mailbox:         { h: [.34, .7, .32], m: 70, brk: 5, v: 90, b: .025, mat: 'metal', fx: 'papers', push: 3, whole: 1.7, bits: [['d_paper', 7]], cull: 150, glow: 1 },
  newsbox:         { h: [.31, .63, .27], m: 32, brk: 3, v: 60, b: .02, mat: 'metal', fx: 'papers', wind: .85, whole: 2.6, bits: [['d_paper', 6]], tints: [0xa3281e, 0xc79420, 0x22558a, 0x2f6b4e, 0x33373a], cull: 140, glow: 1 },
  phonebox:        { h: [.6, 1.38, .6], m: 180, brk: 8, v: 200, b: .05, mat: 'glass', fx: 'sparks', bits: [['d_glass', 5]], cull: 230, glow: 1 },
  noodle_stall:    { h: [1.42, 1.3, .95], m: 190, brk: 4.5, v: 320, b: .09, mat: 'wood', fx: 'sparks', bits: [['d_plank', 3], ['d_paper', 3]], cull: 230, glow: 1 },
  fruit_stall:     { h: [1.35, 1.2, .8], m: 170, brk: 4.5, v: 300, b: .09, mat: 'wood', fx: 'fruit', bits: [['d_fruit', 14], ['d_plank', 2]], cull: 220, glow: 1 },
  table_umbrella:  { h: [.55, 1.35, .55], m: 40, brk: 2.5, v: 90, b: .025, mat: 'fabric', wind: .45, whole: 3, cull: 190, glow: 1 },
  planter:         { h: [1, .45, .48], m: 330, brk: 9, v: 100, b: .025, mat: 'concrete', fx: 'leaves', bits: [['d_chunk_a', 2]], cull: 160 },
  tree:            { h: [.24, 2.9, .24], m: 380, brk: 10, v: 170, b: .04, mat: 'plant', fx: 'leaves', topple: 1, wind: .92, cull: 380, glow: 1 },
  palm:            { h: [.3, 3.9, .3], m: 360, brk: 10, v: 200, b: .045, mat: 'plant', fx: 'leaves', topple: 1, wind: .88, cull: 420, glow: 1 },
  bush:            { h: [.75, .55, .6], m: 20, brk: 2, v: 30, b: .01, mat: 'plant', fx: 'leaves', cull: 170 },
  fence_wood:      { h: [1.25, .72, .09], m: 45, brk: 3, v: 60, b: .02, mat: 'wood', wind: .8, bits: [['d_plank', 3]], cull: 190 },
  fence_chain:     { h: [1.5, 1.25, .06], m: 40, brk: 3.5, v: 70, b: .025, mat: 'metal', wind: .9, cull: 200 },
  fence_metal:     { h: [1.25, .7, .08], m: 85, brk: 5, v: 70, b: .02, mat: 'metal', cull: 180 },
  glass_panel:     { h: [1.3, 1.35, .06], m: 45, brk: 2.5, v: 110, b: .035, mat: 'glass', bits: [['d_glass', 8]], cull: 210, glow: 1 },
  shop_window:     { h: [1.7, 1.45, .4], m: 130, brk: 4, v: 190, b: .05, mat: 'glass', fx: 'sparks', bits: [['d_glass', 9]], cull: 260, glow: 1 },
  bollard:         { h: [.14, .5, .14], m: 70, brk: 7.5, v: 50, b: .015, mat: 'metal', cull: 115, whole: 2.2, shape: 'cyl', glow: 1 },
  crate:           { h: [.56, .57, .56], m: 40, brk: 3, v: 60, b: .02, mat: 'wood', wind: .97, bits: [['d_plank', 3]], cull: 140 },
  pallet:          { h: [.68, .34, .6], m: 55, brk: 3, v: 50, b: .015, mat: 'wood', bits: [['d_plank', 2]], cull: 150 },
  pipe_stack:      { h: [.95, .7, 1.55], m: 340, brk: 8, v: 210, b: .045, mat: 'plastic', cull: 210, shape: 'cylz' },
  tyre_stack:      { h: [.43, .62, .43], m: 45, brk: 2.5, v: 60, b: .02, mat: 'plastic', cull: 150, shape: 'cyl' },
  scaffold:        { h: [1.5, 2.2, .65], m: 210, brk: 5.5, v: 280, b: .06, mat: 'metal', wind: .72, bits: [['d_plank', 3], ['d_pipe', 4]], cull: 280, glow: 1 },
  billboard_small: { h: [1.75, 2.3, .22], m: 260, brk: 7, v: 260, b: .06, mat: 'metal', fx: 'sparks', topple: 1, wind: .75, cull: 380, glow: 1 },
  vending_machine: { h: [.56, 1.07, .43], m: 230, brk: 8, v: 220, b: .05, mat: 'metal', fx: 'sparks', push: 5, bits: [['d_can', 9], ['d_glass', 3]], cull: 220, glow: 1 },
  cafe_chair:      { h: [.27, .5, .29], m: 7, brk: 1.8, v: 25, b: .010, mat: 'metal', wind: .5, whole: 12, cull: 85 },
  bus_shelter:     { h: [1.95, 1.38, .72], m: 230, brk: 6, v: 280, b: .06, mat: 'glass', fx: 'sparks', bits: [['d_glass', 8]], cull: 270, glow: 1 },
  portable_toilet: { h: [.66, 1.3, .66], m: 90, brk: 5, v: 200, b: .05, mat: 'plastic', wind: .62, push: 2.5, whole: 1.8, bits: [['d_paper', 6]], tints: [0x1f5390, 0x2d6b4a, 0x7a7f82], cull: 200 },
  generator:       { h: [1.05, .7, .55], m: 320, brk: 9, v: 320, b: .07, mat: 'metal', fx: 'explode', push: 5, bits: [['d_metal', 3], ['d_wheel', 2]], cull: 200, blast: [11, 12], glow: 1 },
  floodlight:      { h: [.55, 2.3, .42], m: 160, brk: 6, v: 170, b: .045, mat: 'metal', fx: 'sparks', topple: 1, wind: .7, cull: 360, glow: 1 },
  neon_sign_post:  { h: [.5, 3.1, .3], m: 290, brk: 8.5, v: 380, b: .08, mat: 'metal', fx: 'sparks', topple: 1, wind: .96, cull: 420, glow: 1 },
  kiosk:           { h: [1.3, 1.6, 1.3], m: 380, brk: 8, v: 300, b: .07, mat: 'wood', fx: 'papers', bits: [['d_paper', 12], ['d_plank', 3], ['d_glass', 2]], cull: 260, glow: 1 },
  statue:          { h: [1, 1.7, 1], m: 900, brk: 15, v: 500, b: .10, mat: 'concrete', bits: [['d_chunk_b', 3], ['d_chunk_a', 3]], cull: 260, glow: 1 },
  container_small: { h: [1.7, 1.24, 1.2], m: 1400, brk: 19, v: 380, b: .08, mat: 'metal', push: 9, bits: [['d_metal', 3]], tints: [0x7d3222, 0x1f4f66, 0x9a7422, 0x2f5440, 0x74797b, 0x93502a], cull: 300 },
  gas_pump:        { h: [.55, 1.2, .38], m: 170, brk: 7, v: 420, b: .09, mat: 'metal', fx: 'explode', bits: [['d_metal', 4]], cull: 240, blast: [14, 14], glow: 1 },
} satisfies Record<string, Row>;

/** Tough things keep some whole even in a fast hit; everything without its own number bursts as soon as it breaks. */
export const PROP_TYPES = Object.keys(T) as PropType[];
export const PROPS: Record<string, PropInfo> = {};
for (const id of PROP_TYPES) {
  const r = T[id] as Row;
  PROPS[id] = {
    id, type: id, mesh: 'p_' + id, pieces: [], half: v3(r.h[0], r.h[1], r.h[2]), mass: r.m, breakSpeed: r.brk, value: r.v, boost: r.b, material: r.mat, effect: r.fx, cullDist: r.cull, windTopple: r.wind,
    topple: !!r.topple, whole: r.whole ?? 1, push: r.push ?? r.brk, bits: r.bits ?? [], tints: r.tints ?? [], shape: r.shape ?? 'box', reflect: !!r.glow, blast: r.blast,
  };
}
export const isPropType = (id: string): id is PropType => id in PROPS;

// ------------------------------------------------------------------ light that belongs to props
interface Head { x: number; y: number; z: number; color: number; intensity: number; radius: number; halo: number; mode?: LampDef['mode'] }
const H = (x: number, y: number, z: number, color: number, intensity: number, radius: number, halo: number, mode?: LampDef['mode']): Head => ({ x, y, z, color, intensity, radius, halo, mode });
/** Where each glowing prop throws light, in its own space. */
export const PROP_LIGHTS: Partial<Record<PropType, Head[]>> = {
  lamp: [H(0, 8.36, -2.5, 0xffd9b0, 1.0, 17, 1.7)],
  lamp_double: [H(0, 8.36, -2.5, 0xffd9b0, .95, 16, 1.7), H(0, 8.36, 2.5, 0xffd9b0, .95, 16, 1.7)],
  floodlight: [H(0, 4.9, -.4, 0xeef3ff, 1.6, 15, 2.4)],
  neon_sign_post: [H(.2, 3.9, 0, 0xff8066, .95, 11, 1.8), H(0, 3.1, 0, 0xffd9b0, .5, 8, 0)],
  billboard_small: [H(0, 4.9, -.7, 0xffe9cf, .85, 9, .8)],
  noodle_stall: [H(0, 2.2, -.9, 0xffb071, .55, 7, .9)],
  fruit_stall: [H(0, 2.1, -.7, 0xffd9a8, .5, 6.5, .8)],
  kiosk: [H(0, 2.7, -1.6, 0xffcf94, .55, 7.5, .9)],
  phonebox: [H(0, 2.4, -.8, 0xe4eeff, .5, 5.5, .7)],
  vending_machine: [H(0, 1.5, -.9, 0xe4eeff, .5, 5, .5)],
  bus_shelter: [H(0, 2.6, -.8, 0xeef2ff, .65, 7.5, .8)],
  shop_window: [H(0, 2, -1.3, 0xffd9b0, .65, 6.5, .8)],
  gas_pump: [H(0, 2.6, 0, 0xffefd8, .7, 7, 1)],
  table_umbrella: [H(0, 1.9, 0, 0xffd9a8, .4, 4.5, 0)],
  statue: [H(0, 1.4, 0, 0xffe2ba, .55, 6, 0)],
  tree: [H(0, 3.6, 0, 0xffcf96, .3, 6, 0)],
};
/** Street lamps come in two families (districts/neon.ts): old orange sodium in the port and out in the desert, white LEDs everywhere else. Glasshouse and Candy Coast sort theirs by street. */
const within = (r: { minX: number; maxX: number; minZ: number; maxZ: number }, x: number, z: number): boolean => x > r.minX && x < r.maxX && z > r.minZ && z < r.maxZ;
const lampColor = (x: number, z: number): number => (within(AREAS.rustwater, x, z) ? 0xff983a : within(AREAS.redrock, x, z) ? 0xffaa54 : 0x94c6ff);
/** Lamp entries for a placed prop. Set `prop` to the index that add() returned so the light dies with it. */
export function propLamps(type: string, pos: V3, heading: number, scale = 1, prop?: number): LampDef[] {
  const s = Math.sin(heading), c = Math.cos(heading);
  const led = type === 'lamp' || type === 'lamp_double';
  return (PROP_LIGHTS[type as PropType] ?? []).map((h) => ({
    x: pos.x + (h.x * c + h.z * s) * scale, y: pos.y + h.y * scale, z: pos.z + (-h.x * s + h.z * c) * scale,
    color: led ? lampColor(pos.x, pos.z) : h.color, intensity: h.intensity * (led ? 1.3 : 1), radius: h.radius * scale, halo: h.halo * scale, ...(h.mode ? { mode: h.mode } : {}), ...(prop === undefined ? {} : { prop }),
  }));
}
