/**
 * THE WILDS: dirt tracks through the open land between the districts (plan: wilds-road.ts, finds: wilds-data.ts). Lit by old lamps and string lights, and beside and across them something to do
 * every forty metres: jump it, smash it, or find it. Everything in the way breaks; only trees, posts of the big things and mounds do not.
 */
import type { V3 } from '../../core/types';
import type { Rng } from '../../core/rng';
import { Kind } from '../../render/kinds';
import { glow, mat, withMat, type WorldBuilder } from '../builder';
import type { LaneGraph } from '../lanes';
import { lengthOf, stripe } from '../roads';
import '../propdefs-more';
import '../propdefs-wilds';
import '../propdefs-nature';
import { put } from './furniture';
import type { Kit } from './kit';
import { Look, Neon, Tube, type TubeId } from './looks';
import { piece, spot, type Range } from './ring-kit';
import { wild, type Wild } from './wilds-road';

const TAU = Math.PI * 2, W90 = Math.PI / 2;
/** Same earth as the land wears along a track (terrain.ts), so that mounds grow out of the ground instead of lying on it. */
const EARTH = withMat(Look.dirt, { col: 0x8f775a, col2: 0x62503c, us: 5, vs: 5 }), DIRT = withMat(EARTH, { col: 0x99815f, col2: 0x6a5842 }), RUT = withMat(EARTH, { col: 0x554430, col2: 0x3a2e20, variant: 'road' }), CONC = mat(0x98958d, { layer: 3, m: 4, col2: 0x5f5b54, gloss: 0.1 });
const RED = mat(0x7d4032, { layer: 16, m: 4, col2: 0x8a7460, gloss: 0.06 }), CREAM = mat(0xc9c2b2, { layer: 32, m: 3, col2: 0x8f8778, gloss: 0.12 }), STONE = mat(0x8d867b, { layer: 13, m: 3, col2: 0xa39a8a, gloss: 0.06 }), PLANK = mat(0x9b8468, { layer: 16, m: 4, col2: 0x8a765e, gloss: 0.08 }), POST = mat(0x7f7262, { layer: 38, m: 1.5, col2: 0x6d6a58, gloss: 0.04 }), BARK = mat(0x7a6a58, { layer: 38, m: 1.5, col2: 0x666650, gloss: 0.04 }), BARK2 = withMat(BARK, { col: 0x63564a });
/** Reflectors: they glow only faintly by themselves and shine in the headlights. Painted letters and arrows with glass beads in the paint. */
const EYE = glow(0xffa028, 0.5), EYE2 = glow(0xf2f2ee, 0.46), SIGNPAINT = glow(0xf0ebdc, 0.34), LAMP = glow(0xffd9a4, 0.72), EMBER = glow(0xff5a18, 0.62), BOARD = mat(0x5b4634, { layer: 16, m: 4, col2: 0x4c3a2b, gloss: 0.1 }), CLOTH = mat(0xc4452e, { kind: Kind.FLAG, glow: 0.3, gloss: 0.1 });

/** One track with everything placed in metres along it and to its right. */
class Way {
  readonly L: number; readonly pts: readonly V3[]; /** Stretches without stakes and lamps. */ readonly keep: Range[] = [];
  constructor(readonly b: WorldBuilder, readonly kit: Kit, readonly r: Rng, readonly w: Wild) { this.pts = w.pts; this.L = lengthOf(w.pts); }
  at(s: number, off = 0): { x: number; y: number; z: number; h: number; rx: number; rz: number } { const c = spot(this.pts, s, off); c.y = this.b.groundY(c.x, c.z); return c; }
  /** Prop. turn 0 = its front looks at who comes along the track. */
  put(type: string, s: number, off: number, turn = 0, o: { scale?: number; tint?: number; up?: number } = {}): void { const c = this.at(s, off); put(this.b, type, c.x, c.z, c.h + Math.PI + turn, { scale: o.scale, tint: o.tint, y: c.y + (o.up ?? 0.03) }); }
  /** Things side by side right across the way. */
  across(type: string, s: number, half: number, step: number, turn = 0, jit = 0, scale?: () => number): void { const n = Math.max(1, Math.round((half * 2) / step)); for (let i = 0; i <= n; i++) this.put(type, s + this.r.range(-jit, jit), -half + (2 * half * i) / n, turn + (jit ? this.r.range(-0.4, 0.4) : 0), { scale: scale?.() }); }
  local(s: number, off: number, f: () => void, turn = 0): void { const c = this.at(s, off), a = this.at(s - 3, off), d = this.at(s + 3, off); this.b.at(c.x, c.y, c.z, c.h + turn, f, turn ? 0 : Math.atan2(d.y - a.y, 6)); }

  // ------------------------------------------------------------------ surface and light
  surface(): void {
    const { b, L, w } = this, g = (l: V3[]): V3[] => l.map((p) => ({ x: p.x, y: b.groundY(p.x, p.z), z: p.z })), a = w.id === 'wild-goat' ? 2 : 5, z = L - (w.id === 'wild-goat' ? 7 : 5);
    const line = g(piece(this.pts, a, z, 4)); /* the bare earth itself is painted into the land (terrain.ts, path) and frays out into the grass; here only the two ruts */ for (const o of [-0.95, 0.95]) stripe(b, line.map((p) => ({ ...p, y: p.y + 0.03 })), o, 3, lengthOf(line) - 3, 0.36, RUT, 6);
  }
  /** Stakes with reflectors on both sides, lamps every 24 m on changing sides: on old posts, or as a string across the way. */
  light(strings: readonly number[], hues: TubeId[]): void {
    const { b, L, w, kit } = this, hw = w.hw + 0.7, no = (s: number) => this.keep.some(([a, z]) => s > a && s < z);
    for (let s = 9; s < L - 6; s += 14) for (const k of [-1, 1]) { if (no(s)) continue; const c = this.at(s, k * (hw - 0.3)); b.at(c.x, c.y, c.z, c.h, () => { b.box(0, -0.2, 0, 0.1, 1.15, 0.1, POST); b.box(0, 0.68, 0, 0.115, 0.13, 0.115, k > 0 ? EYE : EYE2, { skipTop: true }); }); }
    let side = 1; for (let q0 = 16; q0 < L - 12; q0 += 26) { const s = [0, 9, -9].map((d) => q0 + d).find((q) => !no(q)); /* beside a ramp, not on it */ if (s === undefined || strings.some((q) => Math.abs(q - s) < 15)) continue; this.put('oldlamp', s, side * (hw + 0.9), side > 0 ? -W90 : W90); side = -side; }
    for (const s of strings) { const p = this.at(s - 5, -hw - 2.4), c = this.at(s + 5, hw + 2.4); for (const e of [p, c]) b.prop('stringpole', e.x, e.z, e.h, { y: e.y, tint: 0x86603e }); /* they snap: nothing thin beside a track may stop a car */ kit.cable({ x: p.x, y: p.y + 6.4, z: p.z }, { x: c.x, y: c.y + 6.4, z: c.z }, 0.9, { lanterns: 7, hues }); const m = this.at(s); b.lamp({ x: m.x, y: m.y + 5.2, z: m.z, color: 0xffc27a, intensity: 0.75, radius: 15 }); }
  }
  /** Name board with an arrow into the track, at either end. */
  board(s: number, off: number, out: 1 | -1): void { const { b, kit, w } = this; this.local(s, off, () => { for (const x of [-2.1, 2.1]) b.box(x, -0.4, 0.1, 0.2, 3.9, 0.2, POST); b.box(0, 1.35, 0, 4.9, 2.1, 0.12, BOARD, { bottom: true, bevel: 0.03 }); w.say.forEach((t, i) => kit.letters(t, 0, 2.72 - i * 0.85, -0.16, 0, Math.min(0.62, 4.2 / (t.length * 0.88)), SIGNPAINT, { thick: 0.085 })); b.lamp({ x: 0, y: 2.6, z: -2.2, color: 0xffc27a, intensity: 0.7, radius: 9 }); }, out > 0 ? Math.PI : 0); }

  // ------------------------------------------------------------------ things to jump
  /** Tells the map how high a slope is between two edges a-b and c-d (left, right), so cars and things put down here stand on it. */
  private slope(a: V3, b: V3, c: V3, d: V3): void { const x0 = (a.x + b.x) / 2, z0 = (a.z + b.z) / 2, x = (c.x + d.x) / 2 - x0, z = (c.z + d.z) / 2 - z0, l2 = x * x + z * z || 1, y0 = (a.y + b.y) / 2, y1 = (c.y + d.y) / 2; this.b.ground([[a.x, a.z], [b.x, b.z], [d.x, d.z], [c.x, c.z]], (px, pz) => y0 + (y1 - y0) * Math.min(1, Math.max(0, ((px - x0) * x + (pz - z0) * z) / l2))); }
  /** Earth mound right across the way: a jump in both directions. */
  mound(s: number, h = 1.5, up = 7.5, top = 2.2, flags = true): void {
    const { b } = this, hw = this.w.hw - 0.2, W = up + top / 2, prof: [number, number][] = [[-W, 0], [-W + up * 0.35, h * 0.3], [-W + up * 0.7, h * 0.69], [-top / 2, h], [top / 2, h], [W - up * 0.7, h * 0.69], [W - up * 0.35, h * 0.3], [W, 0]], cols: [number, number][] = [[-hw - 1.5, -0.35], [-hw, 1], [0, 1.02], [hw, 1], [hw + 1.5, -0.35]], V: V3[] = [], I: number[] = [];
    for (const [d, y] of prof) for (const [o, k] of cols) { const c = this.at(s + d, o); V.push({ x: c.x, y: c.y + 0.1 + (k > 0 ? y * k : -0.5), z: c.z }); }
    const n = cols.length, m = this.at(s); b.chunkAt(m.x, m.z); for (let i = 0; i + 1 < prof.length; i++) for (let k = 0; k + 1 < n; k++) { const o = i * n + k, A = V[o], B = V[o + 1], C = V[o + n + 1], D = V[o + n], mid = i === 3; b.quad(A, B, C, D, mid ? DIRT : EARTH, k / 1.5, prof[i][0] / 6, (k + 1) / 1.5, prof[i + 1][0] / 6, k === 0 || k === 3 ? 0.7 : 1, 1); I.push(o, o + 1, o + n + 1, o, o + n + 1, o + n); }
    b.mesh(V, I, 'dirt'); for (const d of [-top / 2, top / 2]) for (const [p, q] of [[-hw + 0.3, -0.4], [0.4, hw - 0.3]]) { const A = this.at(s + d, p), B = this.at(s + d, q); b.beam(A.x, A.y + h + 0.13, A.z, B.x, B.y + h + 0.13, B.z, 0.07, d < 0 ? EYE : EYE2); }
    if (flags) for (const k of [-1, 1]) { const c = this.at(s, k * (hw + 0.5)); b.at(c.x, c.y, c.z, c.h, () => { b.beam(0, 0, 0, 0, h + 2.4, 0, 0.07, CREAM); b.quad({ x: 0, y: h + 1.7, z: 0 }, { x: 0, y: h + 1.95, z: 0.95 }, { x: 0, y: h + 2.4, z: 0 }, { x: 0, y: h + 2.4, z: 0 }, CLOTH); b.quad({ x: 0, y: h + 2.4, z: 0 }, { x: 0, y: h + 2.4, z: 0 }, { x: 0, y: h + 1.95, z: 0.95 }, { x: 0, y: h + 1.7, z: 0 }, CLOTH); b.lamp({ x: 0, y: h + 1.4, z: 0, color: Neon.amber, intensity: 0.6, radius: 11, halo: 1 }); }); }
    for (let i = 0; i + 1 < prof.length; i++) this.slope(V[i * n + 1], V[i * n + 3], V[i * n + n + 1], V[i * n + n + 3]);
    this.keep.push([s - W, s + W]);
  }
  /** Three low humps in a row. */
  rollers(s: number): void { for (const d of [-8, 0, 8]) this.mound(s + d, 0.5, 2.8, 0.8, d === 0); }
  /** Tree trunks laid across an earth bank, bark up. */
  logs(s: number, h = 1.3): void {
    this.mound(s, h, 5.6, 2.6, false); const b = this.b, W = this.w.hw - 0.1; for (let d = -7.4; d <= 7.4; d += 0.74) { const u = Math.max(0, 1 - Math.max(0, Math.abs(d) - 1.3) / 5.6), A = this.at(s + d, -W), B = this.at(s + d, W); if (u <= 0.02) continue; b.chunkAt(A.x, A.z); const y = 0.02 + (Math.round(d / 0.74) % 2 ? 0.05 : 0); b.beam(A.x, A.y + y, A.z, B.x, B.y + y, B.z, 0.42, Math.round(d / 0.74) % 3 ? BARK : BARK2, 0.3, true); }
    for (const k of [-1, 1]) { const c = this.at(s, k * (W + 0.8)), y = c.y; b.at(c.x, y, c.z, c.h, () => { b.beam(0, -0.4, 0, 0, h + 1.6, 0, 0.26, BARK); b.box(0, h + 1.6, 0, 0.2, 0.26, 0.2, LAMP); b.box(0, h + 1.86, 0, 0.26, 0.05, 0.26, Look.metalDark); b.lamp({ x: 0, y: h + 2.1, z: 0, color: Neon.amber, intensity: 0.6, radius: 11, halo: 1.1 }); }); }
  }
  /** The same in planks, steeper and shorter: up, a flat top, down again. Works from both ends. */
  ramp(s: number, h = 1.6, up = 6.2, top = 3): void {
    const b = this.b, W = this.w.hw - 0.35, e = up + top / 2, prof: [number, number][] = [[-e, 0.03], [-top / 2, h], [top / 2, h], [e, 0.03]], P = (d: number, o: number, y: number): V3 => { const c = this.at(s + d, o); return { x: c.x, y: c.y + 0.08 + y, z: c.z }; }, m = this.at(s); b.chunkAt(m.x, m.z); const V: V3[] = [], I: number[] = [];
    prof.forEach(([d, y], i) => { V.push(P(d, -W, y), P(d, W, y)); if (!i) return; const [d0, y0] = prof[i - 1], o = i * 2; I.push(o - 2, o - 1, o + 1, o - 2, o + 1, o); b.quad(V[o - 2], V[o - 1], V[o + 1], V[o], i === 2 ? Look.wood : PLANK, 0, 0, (W * 2) / 1.5, Math.abs(d - d0) / 1.5); for (const k of [-1, 1]) { const A = P(d0, k * W, y0), B = P(d, k * W, y), A0 = P(d0, k * W, -0.6), B0 = P(d, k * W, -0.6); k > 0 ? b.quad(A0, B0, B, A, Look.wood, 0, 0, 2, 0.6, 0.5, 1) : b.quad(B0, A0, A, B, Look.wood, 0, 0, 2, 0.6, 0.5, 1); b.beam(A.x, A.y + 0.05, A.z, B.x, B.y + 0.05, B.z, 0.08, i === 2 ? EYE2 : EYE); } });
    b.mesh(V, I, 'wood'); for (const k of [-1, 1]) { const n = [P(-e, k * W, 0), P(-top / 2, k * W, h), P(top / 2, k * W, h), P(e, k * W, 0), P(-e, k * W, -0.6), P(e, k * W, -0.6)], o = this.at(s, 0); b.hull(n.flatMap((q) => [q, { x: q.x - m.rx * k * 0.3, y: q.y - 0.02, z: q.z - m.rz * k * 0.3 }]), 'wood'); void o; const c = this.at(s, k * (W + 0.35)); b.beam(c.x, c.y - 0.3, c.z, c.x, c.y + h + 1.1, c.z, 0.12, POST); b.box(c.x, c.y + h + 1.1, c.z, 0.18, 0.2, 0.18, Tube.amber); }
    for (const dir of [1, -1]) for (let i = 0; i < 2; i++) { const f = (t: number) => dir * (-e + up * t), y = (t: number) => 0.05 + h * t; for (const k of [-1, 1]) { const t0 = 0.2 + i * 0.36, A = P(f(t0), k * W * 0.42, y(t0)), B = P(f(t0 + 0.09), k * W * 0.42, y(t0 + 0.09)), C = P(f(t0 + 0.3), 0, y(t0 + 0.3)), D = P(f(t0 + 0.21), 0, y(t0 + 0.21)); (k > 0) === (dir > 0) ? b.quad(D, A, B, C, SIGNPAINT) : b.quad(A, D, C, B, SIGNPAINT); } }
    b.lamp({ x: m.x, y: m.y + h + 2, z: m.z, color: Neon.amber, intensity: 0.8, radius: 13 });
    for (let i = 0; i < 3; i++) this.slope(V[i * 2], V[i * 2 + 1], V[i * 2 + 2], V[i * 2 + 3]);
    this.keep.push([s - e, s + e]);
  }

  // ------------------------------------------------------------------ things to smash
  fence(s: number, half = this.w.hw + 1.4): void { this.across('fence_wood', s, half, 2.55); }
  /** Barrels go off when they are hit, so they stand alone beside the way: an offer, not a trap. Keep breakable things 12 m away, their bits set barrels off too. */
  boom(s: number): void { const o = this.w.hw + 1.6; for (const k of [-1, 1]) { this.put('barrel', s, k * o); this.put('barrel', s + 0.9, k * (o + 0.5)); } }
  bales(s: number, half = this.w.hw - 0.6, step = 1.75): void { this.across('haybale', s, half, step, W90, 0.35, () => this.r.range(0.95, 1.25)); }
  heap(s: number, off: number, n: number, type = 'haybale'): void { for (let i = 0; i < n; i++) { const a = (i / n) * TAU + s; this.put(type, s + Math.cos(a) * (i ? 1.5 + (i % 3) * 0.5 : 0), off + Math.sin(a) * (i ? 1.4 + (i % 2) * 0.7 : 0), this.r.range(0, 6), { scale: this.r.range(0.95, 1.2) }); } }
  /** A pitch with a tent or two and a fire that somebody left burning. */
  camp(s: number, off: number, o: { tents?: number; caravan?: boolean } = {}): void {
    const { b, kit } = this, sg = Math.sign(off), c = this.at(s, off);
    b.at(c.x, c.y, c.z, c.h, () => { for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; b.box(Math.cos(a) * 0.85, -0.1, Math.sin(a) * 0.85, 0.42, 0.36, 0.34, STONE); } for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI; b.beam(Math.cos(a) * 0.6, 0.12, Math.sin(a) * 0.6, -Math.cos(a) * 0.6, 0.3, -Math.sin(a) * 0.6, 0.17, Look.wood); } b.cyl(0, 0.08, 0, 0.5, 0.12, EMBER, { seg: 7, r2: 0.36 }); b.cyl(0.06, 0.18, 0.05, 0.2, 0.62, Tube.sodium, { seg: 5, r2: 0.02, cap: false }); b.cyl(-0.14, 0.18, -0.06, 0.15, 0.42, Tube.amber, { seg: 5, r2: 0.02, cap: false }); b.lamp({ x: 0, y: 1.5, z: 0, color: 0xff8a3a, intensity: 1.7, radius: 17, halo: 2.4, mode: 'flicker', phase: this.r.next() }); });
    kit.steam.push({ x: c.x, y: c.y + 1, z: c.z }); for (let i = 0; i < 4; i++) { const a = 0.7 + i * 1.25; this.put('cafe_chair', s + Math.cos(a) * 2.3, off + Math.sin(a) * 2.3, -a); }
    for (let i = 0; i < (o.tents ?? 1); i++) this.put('tent', s - 4.2 + i * 8.6, off + sg * 2.6, sg * (0.5 - i) + (sg > 0 ? W90 : -W90)); if (o.caravan) this.caravan(s + 1, off + sg * 6.4); this.put('crate', s + 2.9, off - sg * 0.4, 0.4); this.put('barrel', s - 2.7, off + sg * 0.3);
  }
  /** Lengthwise beside the way, awning towards it, a string of lights to the next post. */
  caravan(s: number, off: number): void { const { b } = this, sg = Math.sign(off) || 1, c = this.at(s, off - sg * 3); this.put('caravan', s, off, sg > 0 ? Math.PI : 0); this.put('table_umbrella', s + 1.4, off - sg * 4.2); this.put('cafe_chair', s + 0.2, off - sg * 4, 1); this.put('cafe_chair', s + 2.6, off - sg * 4.3, -1); b.lamp({ x: c.x, y: c.y + 2.3, z: c.z, color: 0xffc98a, intensity: 1.1, radius: 12, halo: 1.6 }); }
  /** Rows of something low that asks to be mown. */
  crop(s0: number, s1: number, off0: number, off1: number, row = 2.6, step = 2.7, type = 'bush'): void { for (let o = off0; (off1 - o) * Math.sign(off1 - off0) >= 0; o += row * Math.sign(off1 - off0)) for (let s = s0; s <= s1; s += step) { if (this.r.chance(0.1)) continue; const c = this.at(s, o); if (Math.abs(c.y - this.at(s).y) < 1.5) this.put(type, s, o, 0, { scale: this.r.range(0.75, 1) }); } }
  /** Fireflies: a cloud of small winking lights near the ground. They light nothing. */
  flies(s: number, off: number, n: number, r = 9): void { const c = this.at(s, off); flies(this.b, this.r, c.x, c.z, n, r); }
  find(s: number, off: number, turn = 0): void { this.put('billboard_small', s, off, turn); }
}

function flies(b: WorldBuilder, r: Rng, x: number, z: number, n: number, R: number): void { for (let i = 0; i < n; i++) { const a = r.range(0, TAU), q = R * Math.sqrt(r.next()), px = x + Math.cos(a) * q, pz = z + Math.sin(a) * q; b.lamps.push({ x: px, y: b.groundY(px, pz) + r.range(0.5, 2.8), z: pz, color: r.chance(0.7) ? 0xd8ff5a : 0xffe08a, intensity: 0.02, radius: 1, halo: r.range(0.34, 0.55), mode: 'blink', phase: r.next() }); } }
/**
 * Moonlight: broad pale pools without a lamp in them, where the land would be black. Only on open ground, away from the roads.
 * [x0, z0, x1, z1] of the dark places: the woods of Reservoir Hill, the meadows behind the lighthouse, the fields.
 */
const DARK: readonly (readonly [number, number, number, number])[] = [[690, 100, 1000, 420], [604, 262, 700, 420], [820, 420, 1004, 830], [850, -120, 1010, 100], [640, -400, 960, -130], [560, 380, 700, 620]];
function moonlight(b: WorldBuilder, g: LaneGraph, r: Rng): void {
  for (const [x0, z0, x1, z1] of DARK) for (let z = z0 + 20; z < z1; z += 46) for (let x = x0 + 20; x < x1; x += 46) { const px = x + r.range(-13, 13), pz = z + r.range(-13, 13), y = b.groundY(px, pz), n = g.nearestLane({ x: px, y, z: pz }, 20, undefined, true); if (y < 0 || (n && n.dist < 13)) continue; b.lamps.push({ x: px, y: y + 7, z: pz, color: 0x9aaee0, intensity: r.range(0.34, 0.6), radius: r.range(27, 38) }); if (r.chance(0.14)) flies(b, r, px, pz, 6, 10); }
}

// ------------------------------------------------------------------ the big things
/** A barn with both doors open: the way goes straight through. */
function barn(w: Way, s: number): void {
  const { b, kit } = w, W = 5.7, D = 9, E = 5, R = 8.2, IN = withMat(RED, { col: 0x6b5848, col2: 0x54453a }), roof = withMat(Look.corrugated, { col: 0x7d7f7c, col2: 0x7a5236 });
  w.local(s, 0, () => {
    for (const k of [-1, 1]) {
      b.box(k * W, -0.6, 0, 0.3, E + 0.6, D * 2, RED); b.box(k * (W - 0.17), -0.6, 0, 0.06, E + 0.6, D * 2 - 0.5, IN); b.solid(k * W, E / 2, 0, 0.25, E / 2 + 0.5, D, 'wood');
      const e = { x: k * (W + 0.7), y: E - 0.5 }, A = { ...e, z: D + 0.6 }, B = { ...e, z: -D - 0.6 }, C = { x: 0, y: R, z: -D - 0.6 }, F = { x: 0, y: R, z: D + 0.6 }; k > 0 ? b.quad(A, B, C, F, roof, 0, 0, 6, 2) : b.quad(B, A, F, C, roof, 0, 0, 6, 2); k > 0 ? b.quad(B, A, F, C, IN, 0, 0, 6, 2) : b.quad(A, B, C, F, IN, 0, 0, 6, 2);
      b.hull([A, B, C, F].flatMap((q) => [q, { ...q, y: q.y + 0.25 }]), 'wood'); for (const z of [-D, D]) { b.box(k * (W - 0.55), -0.6, z, 1.4, E + 0.6, 0.35, RED, { solid: 'wood' }); b.box(k * (W - 1.2), -0.2, z, 0.26, E - 0.1, 0.5, CREAM); }
      for (const z of [-D * 0.5, 0, D * 0.5]) b.beam(k * (W - 0.3), E - 1.2, z, k * 1.2, R - 1.5, z, 0.2, Look.wood);
    }
    for (const z of [-1, 1]) { // gable, door frame, name, lamp
      const Z = z * D, P = (x: number, y: number): V3 => ({ x, y, z: Z + z * 0.05 }), g = (m: typeof RED, q: number): void => { const o = { z: Z + q }, a = { ...P(-W, E - 0.35), ...o }, c = { ...P(W, E - 0.35), ...o }, d = { ...P(0, R - 0.1), ...o }, up = (q > 0); up ? b.quad(a, c, d, d, m, 0, 0, 3, 1) : b.quad(c, a, d, d, m, 0, 0, 3, 1); }; g(RED, z * 0.18); g(IN, -z * 0.02); b.box(0, E - 0.55, Z, W * 2 - 2, 0.32, 0.5, CREAM, { bottom: true });
      for (const k of [-1, 1]) b.beam(k * (W + 0.7), E - 0.45, Z + z * 0.62, 0, R + 0.05, Z + z * 0.62, 0.24, CREAM); kit.letters('HAY', 0, E + 0.25, Z + z * 0.36, z > 0 ? Math.PI : 0, 1.35, SIGNPAINT); b.lamp({ x: 0, y: E + 0.6, z: Z + z * 3, color: 0xffb050, intensity: 1.2, radius: 15, halo: 0 });
    }
    b.beam(0, R - 0.5, -D, 0, R - 0.5, D, 0.28, Look.wood); for (const z of [-4.5, 4.5]) { b.box(0, R - 1.75, z, 0.5, 0.18, 0.5, Look.metalDark); b.box(0, R - 1.9, z, 0.34, 0.12, 0.34, LAMP, { bottom: true }); b.beam(0, R - 1.6, z, 0, R - 0.5, z, 0.05, Look.black); b.lamp({ x: 0, y: 5, z, color: 0xffb060, intensity: 1.1, radius: 12, halo: 1.6 }); }
  });
  w.keep.push([s - D - 2, s + D + 2]); for (const d of [-6.4, -4.7, 4.2, 6]) for (const k of [-1, 1]) w.put('haybale', s + d, k * 4.55, 0, { scale: 1 }); for (const o of [-1.2, 0, 1.2]) w.put('crate', s, o, o * 0.2);
}
/** A storm drain you can drive through, with a ring of light every few metres. */
function pipe(w: Way, a: number, z: number): void {
  const { b, kit } = w, prof: [number, number][] = [[4.7, -0.3], [5.5, 1.5], [5.45, 3], [4.6, 4.7], [2.7, 5.9], [0, 6.3]], out = prof.map(([x, y]): [number, number] => [x * 1.1 + 0.15, y + 0.45]), n = Math.round((z - a) / 5), S = Array.from({ length: n + 1 }, (_, i) => { const s = a + ((z - a) * i) / n, c = spot(w.pts, s); return { ...c, y: w.at(s).y }; }), P = (i: number, q: [number, number], k: number): V3 => ({ x: S[i].x + S[i].rx * q[0] * k, y: S[i].y + q[1], z: S[i].z + S[i].rz * q[0] * k });
  for (let i = 0; i < n; i++) {
    b.chunkAt((S[i].x + S[i + 1].x) / 2, (S[i].z + S[i + 1].z) / 2); for (const k of [-1, 1]) for (let j = 0; j + 1 < prof.length; j++) { const A = P(i, prof[j], k), B = P(i + 1, prof[j], k), C = P(i + 1, prof[j + 1], k), D = P(i, prof[j + 1], k), A2 = P(i, out[j], k), B2 = P(i + 1, out[j], k), C2 = P(i + 1, out[j + 1], k), D2 = P(i, out[j + 1], k), v = j / 2; k > 0 ? b.quad(B, A, D, C, CONC, 1, v, 0, v + 0.5, j ? 1 : 0.6, 1) : b.quad(A, B, C, D, CONC, 0, v, 1, v + 0.5, j ? 1 : 0.6, 1); k > 0 ? b.quad(A2, B2, C2, D2, CONC, 0, v, 1, v + 0.5) : b.quad(B2, A2, D2, C2, CONC, 1, v, 0, v + 0.5); }
    const l = Math.hypot(S[i + 1].x - S[i].x, S[i + 1].z - S[i].z), m = spot(w.pts, a + ((z - a) * (i + 0.5)) / n); b.at((S[i].x + S[i + 1].x) / 2, (S[i].y + S[i + 1].y) / 2, (S[i].z + S[i + 1].z) / 2, m.h, () => { for (const k of [-1, 1]) { b.solid(k * 5.85, 2.2, 0, 0.45, 2.7, l / 2 + 0.2, 'concrete'); b.hull([[4.5, 4.6], [2.6, 5.85], [3, 6.9], [5.6, 5.4]].flatMap(([x, y]) => [{ x: x * k, y, z: l / 2 + 0.2 }, { x: x * k, y, z: -l / 2 - 0.2 }]), 'concrete'); } b.solid(0, 6.6, 0, 3, 0.35, l / 2 + 0.2, 'concrete'); }, Math.atan2(S[i + 1].y - S[i].y, l));
  }
  for (let i = 0; i <= n; i++) { const end = i === 0 || i === n; if (!end && i % 2) continue; b.chunkAt(S[i].x, S[i].z); const e = end ? 0.05 : 0.14, ring: V3[] = [...prof.map((q) => P(i, [q[0] - e, q[1] - (q[1] > 3 ? e : 0)], -1)), ...[...prof].reverse().slice(1).map((q) => P(i, [q[0] - e, q[1] - (q[1] > 3 ? e : 0)], 1))]; b.tube(ring, end ? 0.16 : 0.08, end ? Tube.amber : Tube.white); b.lamp({ x: S[i].x, y: S[i].y + 4.6, z: S[i].z, color: end ? Neon.amber : 0xf2f0e6, intensity: 0.8, radius: 12, halo: 0 }); if (end) for (const k of [-1, 1]) for (let j = 0; j + 1 < prof.length; j++) { const A = P(i, prof[j], k), B = P(i, out[j], k), C = P(i, out[j + 1], k), D = P(i, prof[j + 1], k); (k > 0) === (i === 0) ? b.quad(A, B, C, D, Look.hazard, 0, 0.55, 1, 0.75) : b.quad(B, A, D, C, Look.hazard, 0, 0.55, 1, 0.75); } }
  for (const i of [0, n]) { const c = S[i], sg = i ? 0 : Math.PI; b.at(c.x, c.y, c.z, c.h + sg, () => kit.letters('DRAIN', 0, 7.1, -0.1, 0, 1.3, SIGNPAINT, { frame: false })); } w.keep.push([a - 2, z + 2]);
}
/** Iron tower with a wheel, seen from far away. */
function pump(w: Way, s: number, off: number): void { const { b } = w, c = w.at(s, off); b.model('rr_windpump', c.x, c.y - 0.1, c.z, c.h + W90); b.solid(c.x, c.y + 3, c.z, 1.1, 3, 1.1, 'metal'); b.lamp({ x: c.x, y: c.y + 9, z: c.z, color: 0xffc27a, intensity: 0.9, radius: 18, halo: 2.6 }); b.at(c.x, c.y + 12.4, c.z, 0, () => b.box(0, 0, 0, 0.4, 0.5, 0.4, Tube.red)); }

// ------------------------------------------------------------------ the tracks
const HUES: TubeId[] = ['warm', 'white', 'warm', 'sodium'];
export function wilds(b: WorldBuilder, kit: Kit, g: LaneGraph, r: Rng): void {
  const go = (id: string, strings: readonly number[], f: (w: Way) => void, hues = HUES): void => { const w = new Way(b, kit, r, wild(id)), o = w.w.hw + 3.6; w.surface(); w.board(13, o, 1); w.board(w.L - 13, -o, -1); f(w); w.light(strings, hues); };

  go('wild-scarecrow', [38, 96, 158, 214], (w) => {
    w.fence(24); w.crop(40, 98, 8.4, 19); w.crop(44, 92, -8.4, -16.5); for (const [s, o] of [[48, 13.5], [60, -11], [72, 11], [84, -14], [92, 16], [50, -15.5]] as const) w.put('scarecrow', s, o, r.range(-0.6, 0.6)); w.put('scarecrow', 44, 0); w.mound(66); w.bales(86);
    w.put('tractor', 108, 3, 0.5); w.heap(114, -8, 5); pump(w, 126, 20); w.across('crate', 112, 3.2, 1.4, 0, 0.2); w.ramp(130); for (const o of [-2.8, 0, 2.8]) w.put('scarecrow', 150, o); w.find(118, 12.5, -0.4);
    w.camp(178, -11.5, { tents: 1, caravan: true }); w.boom(172); w.bales(194); w.crop(188, 212, 8.4, 14); w.rollers(216); w.fence(240);
  });
  go('wild-smugglers', [34, 92, 146, 204, 256], (w) => {
    const boat = (s: number, o: number, turn: number, tint: number, big = true): void => { const c = w.at(s, o); if (big) { b.model('rw_boat', c.x, c.y + 0.5, c.z, c.h + turn, { tint, roll: 0.3 }); b.at(c.x, c.y, c.z, c.h + turn, () => b.solid(0, 1, 0, 1.7, 1.5, 4.7, 'wood')); b.lamp({ x: c.x, y: c.y + 5.6, z: c.z, color: 0xffc27a, intensity: 1, radius: 14, halo: 2 }); } else { b.model('cc_boat', c.x, c.y, c.z, c.h + turn, { tint }); } };
    w.across('crate', 24, 3.4, 1.5, 0, 0.3); w.mound(52); boat(74, 12, 0.5, 0xb04a2a); w.heap(66, -7.5, 4, 'crate'); w.put('scarecrow', 70, -1.5); w.across('pallet', 84, 2.8, 1.7, 0, 0.3); w.boom(98); boat(88, 9, 1.9, 0x58b09c, false); boat(96, 8.6, 1.2, 0xd8a858, false);
    w.camp(118, -11.5, { tents: 2 }); w.across('deck_chair', 114, 3, 1.3, 0, 0.5); w.across('crate', 130, 3.4, 1.5, 0, 0.5); boat(142, 13, -0.4, 0x3f8a5a); w.find(134, 10.4, -0.3); w.across('haybale', 152, 3.2, 1.7, W90, 0.3); for (const [s, o] of [[176, 7.5], [180, 8.4], [184, 7.4]] as const) { w.put('table_umbrella', s, o); w.put('deck_chair', s + 1, o + 0.9, 2); } w.across('table_umbrella', 174, 2.6, 2.6);
    w.put('caravan', 192, 2.4, 0.2); w.across('crate', 206, 3.2, 1.5, 0, 0.3); w.ramp(224); w.boom(241); boat(226, 9.6, 1.4, 0xd86a8c, false); w.fence(258);
  });
  go('wild-drain', [58, 122, 184], (w) => {
    w.across('barrier', 22, 3.4, 2.2); w.ramp(40, 1.35); w.across('cone', 56, 3.4, 1.1); w.put('generator', 60, 7.4, W90); pipe(w, 72, 106); w.across('crate', 88, 2.6, 1.3, 0, 0.4); w.put('portable_toilet', 112, -6.4); w.put('portable_toilet', 113.6, -6.6);
    w.heap(118, 7.4, 3, 'pipe_stack'); w.across('tyre_stack', 114, 3.2, 1.3, 0, 0.2); w.mound(136); w.across('crate', 154, 3, 1.4, 0, 0.4); w.find(150, 9, -0.3); w.put('wreck', 168, -2.4, 0.5); w.boom(180); w.put('floodlight', 190, 7, W90); w.fence(200);
  });
  go('wild-derby', [54, 112, 166, 216, 292, 346], (w) => {
    w.fence(20); w.ramp(36, 1.2); w.bales(56); w.mound(76); w.heap(94, -8, 6); w.bales(96, 4.4, 1.7); w.across('crate', 122, 3.6, 1.5, 0, 0.4); w.camp(142, 13, { tents: 1, caravan: true }); w.boom(140); w.fence(158);
    w.across('haybale', 176, 3.8, 1.8, W90, 0.3); w.put('tractor', 192, -2.6, 0.6); w.heap(196, 9, 7); w.crop(186, 216, -9, -20, 2.6, 2.7); for (const [s, o] of [[192, -13], [200, -17], [212, -11]] as const) w.put('scarecrow', s, o, r.range(-0.5, 0.5)); w.fence(208); barn(w, 236); w.find(238, 13, -W90); w.mound(266);
    w.bales(286); w.bales(289, 3, 1.8); for (const o of [-3, 0, 3]) w.put('scarecrow', 306, o); w.put('caravan', 324, -2.6, 0.15); w.across('crate', 340, 3.4, 1.4, 0, 0.4); w.fence(358); w.ramp(378, 1.4); w.across('cone', 396, 3.4, 1.1); pump(w, 160, 26);
  });
  go('wild-goat', [34, 104, 184, 262, 334], (w) => {
    w.fence(20); w.across('crate', 36, 3.2, 1.4, 0, 0.3); w.ramp(50); w.across('haybale', 64, 3, 1.8, W90, 0.2); w.mound(78, 1.3); w.put('wreck', 96, 2.3, 0.4); w.bales(110); w.camp(128, -12, { tents: 2 }); w.across('table_umbrella', 126, 2.4, 2.4); w.fence(142); w.ramp(161, 1.3); w.across('crate', 180, 3, 1.4, 0, 0.4); w.put('scarecrow', 198, 0); w.boom(214);
    w.fence(234); w.across('haybale', 250, 3, 1.8, W90, 0.3); w.find(262, 7.6, -0.3); w.across('crate', 268, 3, 1.4, 0, 0.4); w.boom(282); w.ramp(305, 1.2); w.across('haybale', 328, 2.8, 1.8, W90, 0.2); w.put('caravan', 342, 1.9, 0.1); w.ramp(364, 1.2); w.fence(382); w.put('scarecrow', 394, -1.8);
  });
  go('wild-back', [38, 110, 190, 268, 350, 412, 492], (w) => {
    w.across('pallet', 26, 3.4, 1.7, 0, 0.3); w.mound(56); w.put('wreck', 74, 2.4, 0.5); w.put('wreck', 84, -2.4, -0.4); w.across('tyre_stack', 98, 3.6, 1.2, 0, 0.2); w.across('crate', 118, 3.4, 1.4, 0, 0.3); w.boom(134); w.across('fence_chain', 150, 4.6, 3.05); w.ramp(172); w.camp(190, -12.5, { tents: 1 }); w.across('crate', 188, 3.6, 1.5, 0, 0.4); w.across('crate', 189.6, 2.8, 1.5, 0, 0.3);
    w.put('caravan', 208, 2.4, 0.2); w.across('cone', 222, 3.6, 0.9); w.put('caravan', 234, -2.6, -0.2); w.mound(252); w.find(284, -9.4, 0.3); w.across('portable_toilet', 272, 3.4, 1.7, 0, 0.2); w.heap(288, 7.6, 4, 'tyre_stack'); w.across('haybale', 292, 3.4, 1.8, W90, 0.3); w.put('scarecrow', 310, 0); w.ramp(330); w.boom(347); w.fence(364);
    w.mound(384); w.across('barrier', 402, 3.4, 2.2); w.put('wreck', 420, -2.3, 0.6); w.camp(442, -11.5, { tents: 1, caravan: true }); w.across('crate', 432, 3.4, 1.5, 0, 0.5); w.ramp(456); w.across('pallet', 474, 3.4, 1.7, 0, 0.3); w.put('scarecrow', 488, -1.5); w.across('tyre_stack', 504, 3.4, 1.3, 0, 0.3); w.fence(526);
  });
  go('wild-owl', [40, 118, 196, 262, 340, 404, 470], (w) => {
    w.fence(20); w.across('logpile', 44, 2.9, 2.9); w.put('oldbus', 72, -7.4, 0.12); { const c = w.at(72, -4); b.lamp({ x: c.x, y: c.y + 2.2, z: c.z, color: 0xffcf8a, intensity: 1.2, radius: 14, halo: 1.6 }); } w.flies(70, -9, 16); w.across('crate', 74, 3, 1.4, 0, 0.4); w.boom(94); w.camp(112, 11.5, { tents: 2 }); w.across('logpile', 124, 2.9, 2.9); w.put('scarecrow', 144, 0); w.across('haybale', 164, 3, 1.8, W90, 0.3);
    w.fence(182); w.logs(205); w.flies(214, 12, 18, 12); w.across('crate', 226, 3, 1.4, 0, 0.3); w.put('caravan', 246, 7, Math.PI); { const c = w.at(246, 4.4); b.lamp({ x: c.x, y: c.y + 2.3, z: c.z, color: 0xffc98a, intensity: 1, radius: 12, halo: 1.5 }); } w.across('logpile', 266, 2.9, 2.9); w.find(280, 8, -0.4); w.across('tyre_stack', 290, 2.8, 1.3, 0, 0.2); w.across('crate', 304, 3, 1.4, 0, 0.3); w.logs(323, 1.2); w.across('haybale', 342, 3, 1.8, W90, 0.3);
    w.put('wreck', 360, 3.4, 0.4); w.flies(372, -11, 16, 10); w.across('crate', 380, 3, 1.4, 0, 0.4); w.across('logpile', 398, 2.9, 2.9); w.ramp(423, 1.2); { const c = w.at(440, 17); b.model('rr_mast', c.x, c.y - 0.4, c.z, c.h); b.solid(c.x, c.y + 6, c.z, 1.6, 6, 1.6, 'metal'); kit.beacon(c.x, c.y + 50.4, c.z); kit.beacon(c.x, c.y + 28.6, c.z); for (const [dx, dz] of [[14, 7], [-15, 8], [-2, -17]]) kit.cable({ x: c.x, y: c.y + 38, z: c.z }, { x: c.x + dx, y: b.groundY(c.x + dx, c.z + dz), z: c.z + dz }, 0.6, { w: 0.08 }); b.at(c.x, c.y, c.z, c.h, () => { for (const k of [-1, 1]) kit.letters('103.7', k * 1.9, 5.2, 0, -k * W90, 1.6, Tube.red, { thick: 0.12 }); b.lamp({ x: 0, y: 5, z: -5, color: 0xff8a6a, intensity: 1, radius: 20, halo: 0 }); }); } w.put('scarecrow', 444, 0); w.across('fence_chain', 460, 4, 3.05); w.across('crate', 484, 3, 1.4, 0, 0.3); w.fence(w.L - 22);
  });
  go('wild-firefly', [34, 96, 232, 306], (w) => {
    w.fence(20); w.across('logpile', 38, 2.9, 2.9); w.ramp(64, 1.4); w.flies(80, 12, 22, 12); w.across('haybale', 86, 3.2, 1.8, W90, 0.3); w.put('oldbus', 110, 7.6, -0.1); { const c = w.at(110, 4.2); b.lamp({ x: c.x, y: c.y + 2.2, z: c.z, color: 0xffcf8a, intensity: 1.2, radius: 14, halo: 1.6 }); } w.across('crate', 118, 3.2, 1.4, 0, 0.3); w.across('pallet', 140, 3, 1.7, 0, 0.3); w.flies(146, -13, 22, 12); w.camp(158, -12, { tents: 1, caravan: true }); w.across('logpile', 164, 2.9, 2.9); w.put('scarecrow', 184, 0); w.fence(200);
    w.find(212, -9, 0.4); w.across('tyre_stack', 220, 3.2, 1.3, 0, 0.2); w.put('haybale', 234, 2.6); w.put('haybale', 235, -2.4, 0.6); w.logs(250, 1.4); w.flies(262, 13, 24, 13); w.across('haybale', 272, 3.2, 1.8, W90, 0.3); w.put('wreck', 292, -3.5, 0.5); w.crop(296, 330, 8.6, 17); w.put('scarecrow', 312, 12, 0.4); w.across('crate', 316, 3.2, 1.4, 0, 0.3); w.across('logpile', 338, 2.9, 2.9); w.fence(w.L - 14);
  });
  go('wild-keeper', [40, 90, 130, 268, 306, 372], (w) => {
    w.fence(20); w.across('barrier', 38, 3.4, 2.2); w.ramp(62, 1.5); w.across('crate', 82, 3.4, 1.5, 0, 0.3); w.mound(106); w.flies(118, -12, 18, 11); w.across('haybale', 126, 3.4, 1.8, W90, 0.3); w.put('caravan', 146, 2.4, 0.2); w.across('logpile', 178, 3.1, 3.1); w.camp(196, 12.5, { tents: 2 }); w.across('crate', 206, 3.4, 1.5, 0, 0.4); w.flies(214, -13, 22, 12);
    w.across('deck_chair', 224, 3, 1.3, 0, 0.4); w.rollers(244); w.find(262, 10, -0.3); w.across('table_umbrella', 268, 2.6, 2.6); w.put('tractor', 288, -3.7, 0.5); w.across('pallet', 304, 3.4, 1.7, 0, 0.3); w.put('haybale', 317, 2.6); w.logs(334, 1.4); { const c = w.at(320, -12); b.model('rw_boat', c.x, c.y + 0.5, c.z, c.h + 0.6, { tint: 0x58b09c, roll: 0.3 }); b.at(c.x, c.y, c.z, c.h + 0.6, () => b.solid(0, 1, 0, 1.7, 1.5, 4.7, 'wood')); b.lamp({ x: c.x, y: c.y + 5.6, z: c.z, color: 0xffc27a, intensity: 1, radius: 14, halo: 2 }); } w.across('haybale', 356, 3.4, 1.8, W90, 0.3); w.fence(w.L - 20);
  });
  moonlight(b, g, r);
}
