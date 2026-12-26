/**
 * WHAT COMES OFF HOUSES: balconies and canvas awnings hang on the baked fronts (kit.ts puts them there) and are props at their height. Drawn here in code.
 *   balcony, balcony_g   slab with a wire rail, or with a glass one        awning, _s, _r   canvas over a shop in the colour of its placement: plain, striped, round. Pieces of about 3.2 m, a wide shop has two or three
 * They stand in the one table of all props, so they cost no draw call (hung: no collider and no fine mesh of their own either: 600 colliders would be 3 MB). They fall when a blast or a weapon reaches them, and when a car
 * hits the wall under them hard enough (props.shake, called by shopglass.ts). Nothing that has come off ever touches a car.
 * `_lo` is what one sees while they hang: no more triangles than the baked ones had. The full shape, with a top and a back, is for the way down.
 */
import { v3 } from '../core/math';
import { Kind } from '../render/kinds';
import { mat, withMat, WorldBuilder, type Mat } from './builder';
import { Look } from './districts/looks';
import { PROPS, type PropInfo } from './propdefs';

/** Metres: half width, depth and height of the rail of a balcony; width, depth, drop and hem of an awning at scale 1. */
export const BALCONY = { e: 1.3, d: 0.95, slab: 0.14, rail: 1 } as const, AWNING = { w: 3.2, out: 1.26, drop: 0.62, hem: 0.18 } as const;
export const HUNG = ['balcony', 'balcony_g', 'awning', 'awning_s', 'awning_r'] as const;
/** Canvas from l (viewer's left) to q over a shop, y = its upper edge, z = how far that stands out from the wall. Local frame of a wall. */
export function hangAwning(b: WorldBuilder, l: number, q: number, y: number, z: number, tint: number, kind: '' | '_s' | '_r' = ''): void { const n = Math.max(1, Math.round((l - q) / AWNING.w)), w = (l - q) / n, s = w / AWNING.w; for (let i = 0; i < n; i++) b.hang('awning' + kind, l - (i + 0.5) * w, y - (AWNING.drop + AWNING.hem) * s, z - (AWNING.out * s) / 2, { scale: s, tint }); }
const add = (id: string, o: Pick<PropInfo, 'half' | 'mass' | 'breakSpeed' | 'value' | 'boost' | 'material' | 'hung'> & Partial<PropInfo>): void => { PROPS[id] ??= { id, type: id, mesh: 'p_' + id, pieces: [], topple: false, whole: 2.4, push: o.breakSpeed, bits: [], tints: [], shape: 'box', reflect: false, cullDist: 260, ...o }; };
for (const [id, bit] of [['balcony', 'd_pipe'], ['balcony_g', 'd_glass']] as const) add(id, { half: v3(BALCONY.e, 0.6, BALCONY.d / 2), mass: 340, breakSpeed: 7, value: 150, boost: 0.04, material: 'concrete', hung: 16, bits: [[bit, id === 'balcony' ? 2 : 6], ['d_chunk_a', 2]] });
for (const id of ['awning', 'awning_s', 'awning_r']) add(id, { half: v3(AWNING.w / 2, (AWNING.drop + AWNING.hem) / 2, AWNING.out / 2), mass: 40, breakSpeed: 3.5, value: 60, boost: 0.015, material: 'fabric', hung: 9, whole: 9, cullDist: 150 });

const SLAB = mat(0x8f8b84, { layer: 3, m: 4, col2: 0x5d5a55 }), TORN = mat(0x9d958a, { layer: 37, m: 2.4, col2: 0x5f574c }), GLASS = mat(0x4a5452, { kind: Kind.GLASS, gloss: 1 }), WIRE = withMat(Look.chain, { col: 0x5c6062 }), TOP = mat(0x8e9294, { gloss: 0.5 }), RAIL = [0, 0.001953, 1, 0.123047] as const;
const CLOTH = mat(0xf2efe8, { kind: Kind.PAINT, layer: 32, m: 1, col2: 0x4a4843, gloss: 0.06 }), PALE = mat(0xd2ccbc, { layer: 32, m: 1, gloss: 0.06 }), SHADE = mat(0xb5b2ac, { kind: Kind.PAINT, layer: 32, m: 1, col2: 0x3a3833, gloss: 0.06 }), BAR = mat(0x55595b, { gloss: 0.4 });
type Draw = (b: WorldBuilder) => void;
/** y 0 = underside of the slab, z = middle of its depth, street along -z. */
const slab = (b: WorldBuilder, y: number, full: boolean): void => { const { e, d, slab: h } = BALCONY, D = d / 2; b.wall(e, -D, -e, -D, y, y + h, SLAB); b.quad(v3(-e, y, -D), v3(e, y, -D), v3(e, y, D), v3(-e, y, D), SLAB, 0, 0, 1, 0.3, 0.6, 0.4); if (!full) return;
  b.wall(e, D, e, -D, y, y + h, SLAB); b.wall(-e, -D, -e, D, y, y + h, SLAB); b.wall(-e, D, e, D, y, y + h, TORN); b.quad(v3(-e, y + h, D), v3(e, y + h, D), v3(e, y + h, -D), v3(-e, y + h, -D), SLAB, 0, 0, 1, 0.3); };
const rail = (b: WorldBuilder, y: number, glass: boolean, full: boolean, ends = true): void => {
  const { e, d, rail: h } = BALCONY, D = d / 2, m = glass ? GLASS : WIRE, both = (x0: number, z0: number, x1: number, z1: number, u: number): void => { b.sign(x0, z0, x1, z1, y, y + h, m, [0, RAIL[1], u, RAIL[3]]); if (full) b.sign(x1, z1, x0, z0, y, y + h, m, [0, RAIL[1], u, RAIL[3]]); };
  both(e, -D, -e, -D, (e * 2) / 8); if (ends) { both(e, D, e, -D, d / 8); both(-e, -D, -e, D, d / 8); } if (glass) { b.wall(e, -D - 0.02, -e, -D - 0.02, y + h - 0.02, y + h + 0.05, TOP); if (full) b.wall(-e, -D + 0.02, e, -D + 0.02, y + h - 0.02, y + h + 0.05, TOP); }
};
const awning = (b: WorldBuilder, full: boolean, kind: string): void => {
  const { w, out, drop, hem } = AWNING, X = w / 2, Z = out / 2, t = hem + drop, bow = [[hem, -Z], [hem + drop * 0.72, -Z * 0.42], [t, Z]] as const, N = kind === '_s' ? 6 : 1;
  for (let k = 0; k < (kind === '_r' ? 2 : 1); k++) { const [y0, z0] = bow[k], [y1, z1] = bow[kind === '_r' ? k + 1 : 2]; for (let i = 0; i < N; i++) { const l = X - (i * w) / N, r = l - w / N; b.quad(v3(l, y0, z0), v3(r, y0, z0), v3(r, y1, z1), v3(l, y1, z1), i % 2 ? PALE : CLOTH, 0, k * 0.7, w / N, 1.4, 0.9, 1); } }
  b.wall(X, -Z, -X, -Z, 0, hem, CLOTH); b.quad(v3(-X, hem - 0.02, -Z), v3(X, hem - 0.02, -Z), v3(X, t - 0.02, Z), v3(-X, t - 0.02, Z), SHADE, 0, 0, 2, 1, 0.5, 0.4);
  for (const x of [X, -X]) { const p = v3(x, hem, -Z), q = v3(x, hem, Z), r = v3(x, t, Z); x < 0 ? b.quad(p, q, r, r, CLOTH) : b.quad(q, p, r, r, CLOTH); if (full) x < 0 ? b.quad(q, p, r, r, SHADE) : b.quad(p, q, r, r, SHADE); }
  if (full) { b.wall(-X, -Z + 0.01, X, -Z + 0.01, 0, hem, SHADE); b.beam(X, hem - 0.04, -Z + 0.05, -X, hem - 0.04, -Z + 0.05, 0.05, BAR); }
};
const DRAW: Record<string, readonly [Draw, (readonly [number, number, number])?]> = {
  ...Object.fromEntries(['', '_s', '_r'].flatMap((k) => [[`p_awning${k}`, [(b: WorldBuilder) => awning(b, true, k)]], [`p_awning${k}_lo`, [(b: WorldBuilder) => awning(b, false, k)]]])),
  ...Object.fromEntries([['balcony', false], ['balcony_g', true]].flatMap(([id, g]) => [
    [`p_${id}`, [(b: WorldBuilder) => { slab(b, 0, true); rail(b, 0.12, g as boolean, true); }]], [`p_${id}_lo`, [(b: WorldBuilder) => { slab(b, 0, false); rail(b, 0.12, g as boolean, false); }]],
    // hit hard it breaks: two halves of the slab and the rail
    ...[1, -1].map((s, k) => [`p_${id}_k${k}`, [(b: WorldBuilder) => b.box(0, -0.07, 0, 1.24, 0.14, 0.92, SLAB, { bottom: true }), [s * 0.66, 0.07, 0]]]), [`p_${id}_k2`, [(b: WorldBuilder) => { b.at(0, -0.5, BALCONY.d / 2, 0, () => rail(b, 0, g as boolean, true, false)); }, [0, 0.62, -BALCONY.d / 2]]],
  ])),
};
const known = new Map<string, unknown>();
/** The shape of that name, drawn when somebody asks for the first time, or null. Same format as partMesh() in houseparts.ts. */
export function frontMesh(name: string): unknown {
  const d = DRAW[name]; if (!d) return null; let m = known.get(name); if (m) return m;
  const b = new WorldBuilder(); b.group(1, () => b.whole(() => d[0](b))); const c = b.finish()[0], box = c.geometry.boundingBox!; b.release(); m = { name, geometry: c.geometry, meta: { off: d[1], shape: 'box' }, lo: { x: box.min.x, y: box.min.y, z: box.min.z }, hi: { x: box.max.x, y: box.max.y, z: box.max.z }, tris: c.fullCount / 3 }; known.set(name, m); return m;
}
