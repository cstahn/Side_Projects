/**
 * BUILDING KIT: footprints in, finished city buildings out. Big volumes with window skins, a busy lit ground floor,
 * neon edges, and rooftops with tanks, vents, masts, beacons and signs. Everything is seeded, nothing is hand-placed here.
 *
 * Footprints run counter-clockwise seen from above. Edge i goes from point i to point i + 1.
 */
import type { V3 } from '../../core/types';
import { headingOf } from '../../core/math';
import type { Rng } from '../../core/rng';
import { ccw, inset, mat, shrink, rectAt, roundCorners, withMat, type Mat, type P2, type WorldBuilder } from '../builder';
import { Look, Neon, Pics, Screen, Shops, Skin, Storey, Tube, type AtlasRect, type SkinId, type TubeId } from './looks';

const BAY: Record<SkinId, number> = { office: 3, ribbon: 6, glass: 1.5, flats: 3.5, deco: 3, warehouse: 3 };
export const HOT: TubeId[] = ['cyan', 'magenta', 'cyan', 'amber', 'violet', 'red', 'cyan', 'green'];
export const WARM: TubeId[] = ['sodium', 'amber', 'warm'];
/** Wall colour pairs that sit well under sodium and neon light. */
export const WALLS: [number, number][] = [[0x8a6f72, 0xc78a4a], [0x5c5a78, 0x8c7cb8], [0x7a4a44, 0x3f7a78], [0x4c566e, 0x9a86c0], [0x9a7a5c, 0xe0a24a], [0x6a4a6c, 0xd06a8c], [0x3e4a66, 0x5ca8c0], [0x7c7488, 0xb0a0c8]];
const GLASSES: [number, number][] = [[0x22406e, 0x3a62a4], [0x1e4a60, 0x2f8494], [0x3a3060, 0x6e4aa2], [0x24365a, 0x4a5a98]];

/** Height of the shop floor. */
export const GROUND = 4.3;
export interface GroundOpts { h?: number; seed?: number; tone?: Mat; neon?: TubeId; signs?: boolean; awnings?: boolean; busy?: number }
export interface TowerOpts {
  skin: SkinId; h: number; col?: number; col2?: number; lit?: number; seed?: number;
  /** Which edges face a street and get shops (others are plain). */ fronts?: number[];
  ground?: 'shops' | 'lobby' | 'plain'; neon?: TubeId; podium?: number; setbacks?: number; crown?: 'flat' | 'steps' | 'spire' | 'slant' | 'lantern';
  roof?: 'tank' | 'plant' | 'mast' | 'none'; edges?: boolean; bands?: number; solid?: boolean; signs?: boolean;
  /** Skin of the walls that face no street. */ back?: Mat;
}

export class Kit {
  /** Places where warm steam should rise (for the effects module). */
  readonly steam: V3[] = [];
  constructor(readonly b: WorldBuilder, readonly r: Rng) {}
  private pick<T>(a: readonly T[]): T { return this.r.pick(a); }

  // ---------------------------------------------------------------- whole buildings
  /** The workhorse: optional podium, one or more tiers, crown, roof kit. */
  tower(foot: P2[], o: TowerOpts): void {
    const b = this.b, r = this.r, f = ccw(foot), cx = f.reduce((s, p) => s + p[0], 0) / f.length, cz = f.reduce((s, p) => s + p[1], 0) / f.length; b.chunkAt(cx, cz);
    const glassy = o.skin === 'glass' || o.skin === 'ribbon', pal = glassy ? this.pick(GLASSES) : this.pick(WALLS), col = o.col ?? pal[0], col2 = o.col2 ?? pal[1], st = Storey[o.skin], seed = o.seed ?? r.int(0, 250), skin = Skin[o.skin](col, col2, o.lit ?? r.range(0.3, 0.6), seed);
    const trim = mat(lighten(col, 0.18), { layer: 3, m: 5, col2: darken(col, 0.4), gloss: 0.15 }), neon = Tube[o.neon ?? this.pick(HOT)], gh = GROUND, fronts = new Set(o.fronts ?? [0]);
    if (o.solid !== false) b.solidPoly(f, 0, Math.min(o.h, 60), 'wall');
    // ground floor
    if (o.ground === 'plain') b.extrude(f, 0, gh, withMat(trim, { col: darken(col, 0.15) }), { top: null, aoBase: 0.35, aoRise: 2 });
    else {
      b.extrude(inset(f, 0.12), 0, gh, o.back ?? withMat(trim, { col: darken(col, 0.1) }), { top: null, aoBase: 0.45, aoRise: 2, skip: (i) => fronts.has(i) && edgeLen(f, i) > 5 });
      f.forEach((a, i) => { const c = f[(i + 1) % f.length]; if (fronts.has(i) && edgeLen(f, i) > 5) { if (o.ground === 'lobby') this.lobby(a, c, gh, o.neon ?? 'cyan', trim); else this.shops(a, c, { h: gh, tone: trim, neon: o.neon, signs: o.signs }); } });
    }
    this.contact(f);
    this.cornice(f, gh, 0.5, trim, 0.35);
    // tiers
    let y = gh + 0.5, cur = f; const total = Math.max(1, Math.round((o.h - y) / st)), tiers = (o.setbacks ?? 0) + 1; let left = total;
    if (o.podium) { const n = Math.min(left - 1, o.podium); b.extrude(cur, y, y + n * st, skin, { top: Look.roof, bay: BAY[o.skin], aoBase: 0.8 }); y += n * st; left -= n; this.cornice(cur, y, 0.7, trim, 0.3); if (o.edges) b.neonRing(cur, y + 0.45, neon, 0.16, 0.36); const w = this.minSide(cur); cur = shrink(cur, Math.min(w * 0.16, 4.5)); y += 0.02; }
    for (let t = 0; t < tiers; t++) {
      const n = t === tiers - 1 ? left : Math.max(1, Math.round(left * (t === 0 ? 0.55 : 0.5))), y1 = y + n * st; left -= n;
      b.extrude(cur, y, y1, skin, { top: Look.roof, bay: BAY[o.skin], vZero: y });
      if (o.bands) for (let q = y + o.bands * st; q < y1 - 1; q += o.bands * st) b.neonBand(cur, q, neon, 0.17, 0.1);
      if (o.edges) this.edgeLights(cur, y, y1, neon);
      y = y1; if (t < tiers - 1) { this.cornice(cur, y, 0.6, trim, 0.25); if (o.edges) b.neonRing(cur, y + 0.35, neon, 0.14, 0.3); cur = shrink(cur, Math.min(3, this.minSide(cur) * 0.13)); if (left <= 0) break; }
    }
    this.crown(cur, y, o.crown ?? 'flat', trim, neon, skin, o.edges ?? false);
    if (o.roof !== 'none') this.roofKit(cur, y + (o.crown === 'steps' ? 6 : 0.9), o.roof ?? this.pick(['tank', 'plant', 'plant', 'mast'] as const), o.crown !== undefined && o.crown !== 'flat');
  }
  /** Five to eight storeys of brick with a fire escape on the street side and a tank on the roof. */
  brick(foot: P2[], h: number, fronts: number[], o: { col?: number; col2?: number; lit?: number; escape?: number; neon?: TubeId; mural?: AtlasRect; ground?: 'shops' | 'plain'; signs?: boolean; back?: Mat } = {}): void {
    const f = ccw(foot), b = this.b; const pal = this.pick([[0x7c3f38, 0x3a6a70], [0x6a4038, 0x9a7a4c], [0x80504a, 0x4a5a80], [0x5c3a48, 0xa0705c]] as [number, number][]);
    this.tower(f, { skin: 'flats', h, col: o.col ?? pal[0], col2: o.col2 ?? pal[1], lit: o.lit ?? 0.5, fronts, neon: o.neon, roof: 'tank', ground: o.ground ?? 'shops', signs: o.signs, back: o.back ?? Look.brick });
    const e = o.escape ?? fronts[0]; if (e !== undefined && e >= 0) { const a = f[e], c = f[(e + 1) % f.length], l = Math.hypot(c[0] - a[0], c[1] - a[1]); if (l > 9) this.fireEscape(a, c, l * this.r.range(0.3, 0.6), 5.4, Math.max(2, Math.floor((h - 6) / 3))); }
    void b;
  }
  private minSide(p: P2[]): number { let a = Infinity, x = -Infinity, c = Infinity, d = -Infinity; for (const q of p) { a = Math.min(a, q[0]); x = Math.max(x, q[0]); c = Math.min(c, q[1]); d = Math.max(d, q[1]); } return Math.min(x - a, d - c); }
  /** Projecting ledge that catches the light. */
  cornice(p: P2[], y: number, h: number, m: Mat, out: number): void {
    const b = this.b, q = inset(p, -out), n = p.length; b.extrude(q, y, y + h, m, { top: null, aoBase: 0.8 });
    for (let i = 0; i < n; i++) { const k = (i + 1) % n; b.quad({ x: q[i][0], y: y + h, z: q[i][1] }, { x: q[k][0], y: y + h, z: q[k][1] }, { x: p[k][0], y: y + h, z: p[k][1] }, { x: p[i][0], y: y + h, z: p[i][1] }, m, 0, 0, 1, 0.1, 1, 0.7); b.quad({ x: p[i][0], y, z: p[i][1] }, { x: p[k][0], y, z: p[k][1] }, { x: q[k][0], y, z: q[k][1] }, { x: q[i][0], y, z: q[i][1] }, m, 0, 0, 1, 0.1, 0.4, 0.5); }
  }
  /** Neon tubes up the corners of a tier. */
  edgeLights(p: P2[], y0: number, y1: number, m: Mat): void {
    const q = inset(p, -0.12); q.forEach((c, i) => { const a = q[(i + q.length - 1) % q.length], d = q[(i + 1) % q.length], t = Math.atan2(d[1] - c[1], d[0] - c[0]) - Math.atan2(c[1] - a[1], c[0] - a[0]); if (Math.abs(Math.sin(t)) > 0.6) this.b.beam(c[0], y0, c[1], c[0], y1, c[1], 0.16, m); });
  }
  crown(p: P2[], y: number, kind: NonNullable<TowerOpts['crown']>, trim: Mat, neon: Mat, skin: Mat, edges: boolean): void {
    const b = this.b; const c = centre(p), w = this.minSide(p);
    // parapet
    this.cornice(p, y - 0.1, 1, trim, 0.22); if (edges) b.neonRing(p, y + 0.7, neon, 0.2, 0.3);
    if (kind === 'steps') { let q = p, h = y; for (let i = 0; i < 3; i++) { q = shrink(q, w * 0.1); b.extrude(q, h, h + 3 - i * 0.6, trim, { top: Look.roof, aoBase: 0.6 }); h += 3 - i * 0.6; b.neonRing(q, h - 0.2, neon, 0.16, 0.06); } b.beam(c[0], h, c[1], c[0], h + w * 0.7, c[1], 0.5, Look.metal); b.beam(c[0], h + w * 0.7, c[1], c[0], h + w * 1.1, c[1], 0.2, neon); this.beacon(c[0], h + w * 1.12, c[1]); }
    else if (kind === 'spire') { b.at(c[0], y, c[1], 0, () => b.cyl(0, 0.8, 0, w * 0.3, w * 0.9, trim, { seg: 8, r2: w * 0.04 })); b.beam(c[0], y + w * 0.85, c[1], c[0], y + w * 1.5, c[1], 0.25, neon); this.beacon(c[0], y + w * 1.52, c[1]); }
    else if (kind === 'lantern') { const q = shrink(p, w * 0.14); b.extrude(q, y, y + 7, withMat(skin, { glow: 1 }), { top: Look.roof }); for (const k of [0.4, 2.6, 4.8, 7]) b.neonRing(q, y + k, neon, 0.22, 0.1); this.beacon(c[0], y + 8.4, c[1]); }
    else if (kind === 'slant') { // wedge roof with bright rim
      const q = inset(p, 0.3), z0 = Math.min(...q.map((a) => a[1])), z1 = Math.max(...q.map((a) => a[1])), H = (z: number) => y + 0.6 + ((z - z0) / (z1 - z0)) * w * 0.55, n = q.length;
      for (let i = 0; i < n; i++) { const a = q[i], d = q[(i + 1) % n], l = Math.hypot(d[0] - a[0], d[1] - a[1]); b.quad({ x: a[0], y, z: a[1] }, { x: d[0], y, z: d[1] }, { x: d[0], y: H(d[1]), z: d[1] }, { x: a[0], y: H(a[1]), z: a[1] }, skin, 0, 0, l / skin.us, 0.35); b.beam(a[0], H(a[1]), a[1], d[0], H(d[1]), d[1], 0.24, neon); }
      b.flat(q, (_x, z) => H(z), Look.roof); this.beacon(c[0], H(z1) + 1, z1 - 1);
    }
  }
  /** Red aircraft light: only a halo and a small bulb, no light on the ground. */
  beacon(x: number, y: number, z: number, col: number = Neon.red): void { this.b.box(x, y - 0.25, z, 0.45, 0.5, 0.45, Tube.red); this.b.lamp({ x, y, z, color: col, intensity: 0.02, radius: 1, halo: 5, mode: 'blink', phase: this.r.next() }); }

  roofKit(p: P2[], y: number, kind: 'tank' | 'plant' | 'mast', crowded = false): void {
    const b = this.b, r = this.r, c = centre(p), w = this.minSide(p); if (w < 7) return; const q = shrink(p, w * 0.2), at = (i: number, t: number): P2 => { const a = q[i % q.length]; return [a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t]; };
    if (!crowded) { const [x, z] = at(0, 0.25), s = Math.min(6, w * 0.3); b.box(x, y - 1, z, s, 3.6, s * 0.8, Look.concreteDark); b.det(() => { b.box(x, y + 2.6, z, s * 0.5, 0.5, s * 0.4, Look.metal); }); }
    b.det(() => {
      for (let i = 0, n = 1 + Math.floor(w / 11); i < n; i++) { const [x, z] = at(1 + i, r.range(0.1, 0.8)), s = r.range(1.4, 2.6), t = r.range(1, 1.7); b.box(x, y - 1, z, s, t, s * 0.8, Look.metal); b.box(x, y - 1 + t, z, s * 0.6, 0.3, s * 0.5, Look.metalDark); }
      const [vx, vz] = at(3, 0.5); b.cyl(vx, y - 1, vz, 0.35, 2.4, Look.metal, { seg: 6, cap: false }); b.cyl(vx, y + 1.4, vz, 0.6, 0.4, Look.metal, { seg: 6, r2: 0.2 });
    });
    if (kind === 'tank') { const [x, z] = at(2, 0.2); this.tank(x, y - 1, z, Math.min(2.6, w * 0.14)); }
    if (kind === 'mast') { const [x, z] = at(2, 0.4), h = r.range(9, 16); b.beam(x, y - 1, z, x, y + h, z, 0.28, Look.metal); b.det(() => { for (const k of [0.35, 0.6, 0.8]) { b.beam(x - 1.6 * (1 - k), y + h * k, z, x + 1.6 * (1 - k), y + h * k, z, 0.12, Look.metal); b.beam(x, y + h * k, z - 1.2 * (1 - k), x, y + h * k, z + 1.2 * (1 - k), 0.12, Look.metal); } }); this.beacon(x, y + h + 0.3, z); }
  }
  tank(x: number, y: number, z: number, r: number): void {
    const b = this.b, l = r * 0.72; for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.beam(x + sx * l, y, z + sz * l, x + sx * l * 0.9, y + 2.6, z + sz * l * 0.9, 0.22, Look.metalDark);
    b.cyl(x, y + 2.5, z, r, r * 1.7, Look.wood, { seg: 8, r2: r * 0.95, cap: false }); b.cyl(x, y + 2.5 + r * 1.7, z, r * 1.08, r * 0.7, Look.metal, { seg: 8, r2: 0.05, cap: false }); b.det(() => { for (const k of [0.3, 1.3]) b.cyl(x, y + 2.5 + r * k, z, r * 1.03, 0.12, Look.metalDark, { seg: 8, cap: false }); });
  }
  /** Soft dark edge where a building meets the pavement. */
  contact(p: P2[], y = 0.155): void {
    const b = this.b, q = inset(p, -1.7), n = p.length; for (let i = 0; i < n; i++) { const k = (i + 1) % n, a = q[i], c = q[k], d = p[k], e = p[i], m = Look.pavement, U = (v: P2) => v[0] / m.us, V = (v: P2) => v[1] / m.vs; const base = [a, c, d, e]; b.flat(base, y, m, { ao: (x, z) => (base.findIndex((v) => v[0] === x && v[1] === z) < 2 ? 1 : 0.3) }); void U; void V; }
  }

  // ---------------------------------------------------------------- the ground floor
  /** Row of shop units from a (viewer's left) to c (viewer's right). */
  shops(a: P2, c: P2, o: GroundOpts = {}): void {
    const b = this.b, r = this.r, L = Math.hypot(c[0] - a[0], c[1] - a[1]), h = o.h ?? GROUND, n = Math.max(1, Math.round(L / Shops.w)), w = L / n, head = headingOf(-(c[1] - a[1]) / L, (c[0] - a[0]) / L), tone = o.tone ?? Look.concrete, z = 0.14;
    // local frame: front looks along -Z, the viewer's left is +X
    b.at((a[0] + c[0]) / 2, 0, (a[1] + c[1]) / 2, head, () => {
      let last = -1;
      for (let i = 0; i <= n; i++) b.box(L / 2 - i * w + (i === 0 ? -0.3 : i === n ? 0.3 : 0), 0, -0.02, 0.66, h, 0.5, tone, { aoBase: 0.4, skipBack: true, skipTop: true });
      for (let i = 0; i < n; i++) {
        const l = L / 2 - i * w, q = l - w, mid = (l + q) / 2, closed = r.chance(0.1); let s = r.int(0, Shops.count - 1); if (s === last) s = (s + 1 + r.int(0, 2)) % Shops.count; last = s;
        const col2 = r.chance(0.55) ? Shops.hues[s][0] : this.pick(Shops.hues[s]), hue = o.neon && r.chance(0.3) ? o.neon : this.pick(HOT), tube = Tube[hue];
        b.wall(l, z, q, z, 0, 0.16, Look.metalDark);
        if (closed) { b.sign(l - 0.3, z, q + 0.3, z, 0.16, 3.1, withMat(Look.shutter, { col2: tube.col }), [0, 0, Math.max(1, Math.round((w - 0.6) / 3)), 1]); b.wall(l, z, q, z, 3.1, h, withMat(tone, { col: darken(tone.col, 0.3) })); b.det(() => { if (r.chance(0.6)) b.sign(mid + 0.6, z - 0.03, mid - 0.6, z - 0.03, 1, 2.55, Screen.poster, this.pick(Pics.posters)); }); b.beam(l - 0.3, 3.3, -0.05, q + 0.3, 3.3, -0.05, 0.08, Tube[this.pick(WARM)]); b.lamp({ x: mid, y: 3, z: -1.5, color: Neon.sodium, intensity: 0.5, radius: 7 }); continue; }
        b.sign(l, z, q, z, 0.16, h - 0.1, Shops.mat(s, tone.col, col2)); b.pane(l - 0.33, q + 0.33, 2.95, s, col2); b.lamp({ x: mid, y: 2.4, z: -1.8, color: mixCol(col2, 0xffc890, 0.5), intensity: 0.55, radius: 7.5 });
        // half of them hide the painted name behind a neon board, so no two streets read the same
        const k = r.next(); if (k < 0.5) { const wide = r.chance(0.5), pic = this.pick(wide ? Pics.wide : Pics.half), sh = 1.12, sw = sh * (wide ? 4 : 2); b.box(mid, 3.0, -0.02, w - 0.75, 1.14, 0.3, Look.metalDark, { bottom: true, skipBack: true }); b.sign(mid + sw / 2, -0.19, mid - sw / 2, -0.19, 3.01, 3.01 + sh, Screen.sign, pic); if (!wide) for (const e of [-1, 1]) b.beam(mid + e * (sw / 2 + 0.12), 3.55, -0.2, mid + e * (w / 2 - 0.6), 3.55, -0.2, 0.08, tube); }
        b.det(() => {
          if (r.chance(0.42)) this.awning(l - 0.4, q + 0.4, 2.98, 1.45, col2);
          else if (r.chance(0.4)) b.tube([{ x: l - 0.4, y: 0.4, z: 0.02 }, { x: l - 0.4, y: 2.9, z: 0.02 }, { x: q + 0.4, y: 2.9, z: 0.02 }, { x: q + 0.4, y: 0.4, z: 0.02 }], 0.07, tube);
        });
        if (o.signs !== false && r.chance(0.36)) this.blade(l, 4.9, -0.2, r.range(2.8, 4.2), hue);
      }
      b.beam(L / 2, h - 0.04, -0.3, -L / 2, h - 0.04, -0.3, 0.1, o.neon ? Tube[o.neon] : Tube[this.pick(r.chance(0.5) ? WARM : HOT)]);
    });
  }
  /** Tall glazed entrance with a canopy, for the big towers. */
  lobby(a: P2, c: P2, h: number, neon: TubeId, tone: Mat): void {
    const b = this.b, L = Math.hypot(c[0] - a[0], c[1] - a[1]), head = headingOf(-(c[1] - a[1]) / L, (c[0] - a[0]) / L), n = Math.max(2, Math.round(L / 4)), w = L / n;
    b.at((a[0] + c[0]) / 2, 0, (a[1] + c[1]) / 2, head, () => {
      b.wall(L / 2, 0.5, -L / 2, 0.5, 0, h, Skin.ribbon(0x6a5a70, 0xc89a60, 1, 9), 0, 0.9, 1, -1.55);
      for (let i = 0; i <= n; i++) b.box(L / 2 - i * w, 0, 0.1, 0.42, h, 0.9, tone, { aoBase: 0.4 });
      for (let i = 0; i < n; i++) b.pane(L / 2 - i * w - 0.21, L / 2 - (i + 1) * w + 0.21, 3.6, 3, 0xffc890);
      b.box(0, 3.7, -1.3, Math.min(9, L * 0.5), 0.35, 3, Look.metalDark, { bottom: true, bevel: 0.05 }); const k = Math.min(4.5, L * 0.25); b.tube([{ x: k, y: 3.9, z: -2.86 }, { x: -k, y: 3.9, z: -2.86 }], 0.14, Tube[neon]);
      for (const x of [-k * 0.6, 0, k * 0.6]) b.box(x, 3.62, -1.4, 0.5, 0.08, 0.5, Tube.warm, { bottom: true });
      b.lamp({ x: 0, y: 3.4, z: -1.6, color: 0xffc27a, intensity: 1.2, radius: 10 }); b.lamp({ x: L * 0.32, y: 3, z: -1.2, color: Tube[neon].col, intensity: 0.7, radius: 8 }); b.lamp({ x: -L * 0.32, y: 3, z: -1.2, color: Tube[neon].col, intensity: 0.7, radius: 8 });
    });
  }
  /** Striped cloth awning, local frame of shops(). */
  awning(x0: number, x1: number, y: number, out: number, col: number): void {
    const b = this.b, n = Math.max(3, Math.round((x0 - x1) / 0.75)), w = (x0 - x1) / n, A = mat(darken(col, 0.15), { kind: 14, glow: 0.0, gloss: 0.1 }), B = mat(0xe8e2f0, { kind: 14, glow: 0.0, gloss: 0.1 });
    for (let i = 0; i < n; i++) { const l = x0 - i * w, r = l - w, m = i % 2 ? B : A; b.quad({ x: l, y: y - 0.55, z: -out }, { x: r, y: y - 0.55, z: -out }, { x: r, y, z: -0.18 }, { x: l, y, z: -0.18 }, m); b.quad({ x: l, y: y - 0.85, z: -out }, { x: r, y: y - 0.85, z: -out }, { x: r, y: y - 0.55, z: -out }, { x: l, y: y - 0.55, z: -out }, withMat(m, { glow: 0.12 })); }
  }
  /** Sign that sticks out from the wall, readable from both ways along the street. Local frame, front = -Z. */
  blade(x: number, y: number, z: number, h: number, hue: TubeId): void {
    const b = this.b, s = this.pick(Pics.blades), w = h * 0.5, zc = z - w / 2 - 0.35;
    b.box(x, y, zc, 0.24, h, w, Look.metalDark, { bottom: true });
    b.sign(x + 0.13, zc + w / 2, x + 0.13, zc - w / 2, y + 0.05, y + h - 0.05, Screen.sign, s); b.sign(x - 0.13, zc - w / 2, x - 0.13, zc + w / 2, y + 0.05, y + h - 0.05, Screen.sign, s);
    b.tube([{ x, y: y - 0.05, z: zc - w / 2 - 0.05 }, { x, y: y + h + 0.05, z: zc - w / 2 - 0.05 }], 0.12, Tube[hue]); b.det(() => { b.beam(x, y + h * 0.8, z, x, y + h * 0.8, zc + w / 2, 0.08, Look.metal); b.beam(x, y + h * 0.2, z, x, y + h * 0.2, zc + w / 2, 0.08, Look.metal); });
    b.lamp({ x, y: y + h / 2, z: zc, color: Tube[hue].col, intensity: 0.45, radius: 9, halo: 1.6 });
  }
  /** Metal stairs down the front of a brick building. s = metres from a. */
  fireEscape(a: P2, c: P2, s: number, y0: number, floors: number, fh = 3): void {
    const b = this.b, L = Math.hypot(c[0] - a[0], c[1] - a[1]), head = headingOf(-(c[1] - a[1]) / L, (c[0] - a[0]) / L), W = 4.6, D = 1.25, m = Look.metalDark;
    b.at(a[0] + ((c[0] - a[0]) * s) / L, y0, a[1] + ((c[1] - a[1]) * s) / L, head, () => {
      for (let i = 0; i < floors; i++) {
        const y = i * fh; b.box(0, y, -D / 2 - 0.05, W, 0.1, D, m, { bottom: true });
        b.det(() => {
          for (const k of [0.55, 1.05]) { b.beam(W / 2, y + k, -D, -W / 2, y + k, -D, 0.06, m); if (k > 1) { b.beam(W / 2, y + k, -D, W / 2, y + k, 0, 0.05, m); b.beam(-W / 2, y + k, -D, -W / 2, y + k, 0, 0.05, m); } }
          for (let k = 0; k <= 2; k++) b.beam(W / 2 - (k * W) / 2, y, -D, W / 2 - (k * W) / 2, y + 1.05, -D, 0.05, m);
          if (i + 1 < floors) { const d = i % 2 ? 1 : -1; b.beam(d * W * 0.36, y + 0.1, -D * 0.45, -d * W * 0.22, y + fh, -D * 0.45, 0.55, m, 0.08); }
        });
      }
      b.det(() => b.beam(W * 0.4, -2.2, -D * 0.6, W * 0.4, 0, -D * 0.6, 0.4, m, 0.06));
    });
  }

  // ---------------------------------------------------------------- signs
  /** Big advert on legs. Faces `heading`. y is the bottom edge of the picture. The other side carries another advert (back: false = it stands against a wall). */
  billboard(x: number, y: number, z: number, heading: number, w: number, h: number, pic: AtlasRect, o: { legs?: number; back?: boolean; lampY?: number; power?: number } = {}): void {
    const b = this.b; b.at(x, y, z, heading, () => {
      b.box(0, -0.25, 0.25, w + 0.6, h + 0.5, 0.4, Look.metalDark, { bottom: true }); b.sign(w / 2, 0.03, -w / 2, 0.03, 0, h, withMat(Screen.board, { glow: o.power ?? 0.34 }), pic);
      if (o.back !== false) { const all = Pics.billboards, i = all.indexOf(pic); b.sign(-w / 2, 0.47, w / 2, 0.47, 0, h, withMat(Screen.board, { glow: (o.power ?? 0.34) * 0.8 }), all[(i + 3) % all.length]); }
      { const t = this.r.chance(0.5) ? Tube.cyan : Tube.magenta, X = w / 2 + 0.22, z = -0.06; for (const y of [-0.22, h + 0.08]) b.wall(X, z, -X, z, y, y + 0.14, t); for (const x of [X, -X + 0.14]) b.wall(x, z, x - 0.14, z, -0.08, h + 0.08, t); } // a tube, seen from the front: nobody sees its sides
      if (o.legs) for (const k of [-0.35, 0, 0.35]) { b.beam(k * w, -o.legs, 0.5, k * w, 0, 0.3, 0.3, Look.metal); b.beam(k * w, -o.legs, 2.6, k * w, h * 0.6, 0.45, 0.2, Look.metal); }
      b.lamp({ x: 0, y: h * 0.4, z: -4, color: 0xc8b0ff, intensity: 0.45, radius: Math.max(12, w * 1.2) });
    });
  }
  /** Name in real neon tubes. Each letter is h high. Faces `heading`. Returns the width. */
  letters(text: string, x: number, y: number, z: number, heading: number, h: number, tube: Mat, o: { thick?: number; frame?: boolean; flicker?: boolean; align?: 'c' | 'v'; /** No dark plate behind: the caller builds the back. */ bare?: boolean } = {}): number {
    const b = this.b, u = h / 6, adv = (ch: string) => (ch === ' ' ? 3 : ch === 'I' || ch === '1' ? 2.2 : 5.4) * u, W = [...text].reduce((s, c) => s + adv(c), 0) - 1.4 * u, t = o.thick ?? Math.max(0.09, h * 0.045);
    b.at(x, y, z, heading, () => {
      let px = W / 2;
      [...text].forEach((ch, i) => { const g = GLYPHS[ch], ox = o.align === 'v' ? 2 * u : px, oy = o.align === 'v' ? -i * h * 1.22 : 0; if (g) for (const line of g) b.tube(line.map(([a, c]) => ({ x: ox - a * u, y: oy + c * u, z: 0 })), t, tube); px -= adv(ch); });
      // nobody reads a sign from behind: a dark plate that only exists for people behind it (one-sided, so nothing changes from the front)
      if (!o.bare) { const v = o.align === 'v', w = v ? 2.6 * u : W / 2 + 0.2 * h, y0 = v ? -(text.length - 1) * h * 1.22 - 0.15 * h : -0.15 * h, y1 = 1.15 * h, z = t / 2 + 0.03; b.quad({ x: -w, y: y0, z }, { x: w, y: y0, z }, { x: w, y: y1, z }, { x: -w, y: y1, z }, Look.boardBack, 0, 0, w, h / 2); }
      if (o.frame) { b.beam(W / 2 + 0.3, -0.25, 0.25, -W / 2 - 0.3, -0.25, 0.25, 0.18, Look.metalDark); b.beam(W / 2 + 0.3, h * 0.55, 0.3, -W / 2 - 0.3, h * 0.55, 0.3, 0.14, Look.metalDark); const n = Math.max(2, Math.round(W / 4)); for (let i = 0; i <= n; i++) { const q = W / 2 - (W * i) / n; b.beam(q, -2.4, 0.4, q, h, 0.4, 0.14, Look.metalDark); b.beam(q, -2.4, 2.4, q, h * 0.6, 0.4, 0.1, Look.metalDark); } }
    });
    return W;
  }
  /** Sagging cable, optionally with lanterns. */
  cable(a: V3, c: V3, sag: number, o: { lanterns?: number; hues?: TubeId[]; w?: number } = {}): void {
    const b = this.b, n = Math.max(4, Math.min(8, Math.round(Math.hypot(c.x - a.x, c.z - a.z) / 4))), P = (t: number): V3 => ({ x: a.x + (c.x - a.x) * t, y: a.y + (c.y - a.y) * t - sag * 4 * t * (1 - t), z: a.z + (c.z - a.z) * t }), pts = Array.from({ length: n + 1 }, (_, i) => P(i / n));
    b.chunkAt((a.x + c.x) / 2, (a.z + c.z) / 2); b.det(() => b.tube(pts, o.w ?? 0.05, Look.black));
    const k = o.lanterns ?? 0; for (let i = 1; i <= k; i++) { const p = P(i / (k + 1)), hue = (o.hues ?? ['warm', 'sodium', 'red'])[i % (o.hues?.length ?? 3)]; b.cyl(p.x, p.y - 0.62, p.z, 0.16, 0.26, Tube[hue], { seg: 5, r2: 0.3, cap: false }); b.cyl(p.x, p.y - 0.36, p.z, 0.3, 0.26, Tube[hue], { seg: 5, r2: 0.16, cap: false }); if (i % 2) b.lamp({ x: p.x, y: p.y - 0.4, z: p.z, color: Tube[hue].col, intensity: 0.32, radius: 8, halo: 1.1 }); }
  }
  /** Pipes, air conditioners, posters, meters on a blank wall, and a caged lamp every eight metres or so. */
  serviceWall(a: P2, c: P2, h: number, density = 1, hues: TubeId[] = ['sodium', 'sodium', 'amber', 'cyan', 'sodium', 'magenta']): void {
    const b = this.b, r = this.r, L = Math.hypot(c[0] - a[0], c[1] - a[1]), head = headingOf(-(c[1] - a[1]) / L, (c[0] - a[0]) / L);
    b.at((a[0] + c[0]) / 2, 0, (a[1] + c[1]) / 2, head, () => {
      let i = r.int(0, 5); for (let x = L / 2 - 3.5; x > -L / 2 + 1; x -= 8.5) { const t = Tube[hues[i++ % hues.length]]; b.box(x, 3.5, -0.32, 0.8, 0.16, 0.6, Look.metalDark, { bottom: true }); b.box(x, 3.34, -0.32, 0.6, 0.16, 0.4, t, { bottom: true }); b.lamp({ x, y: 3.2, z: -1.2, color: t.col, intensity: 0.95, radius: 9.5, halo: 1.3 }); }
      for (let x = L / 2 - 1.4; x > -L / 2 + 1; x -= r.range(2.6, 5) / density) {
        const k = r.next();
        if (k < 0.36) b.det(() => { const y = r.range(4.6, Math.max(5, Math.min(9, h - 2))); b.box(x, y, -0.35, 1.1, 0.8, 0.7, Look.metal, { bottom: true }); b.cyl(x - 0.2, y - 1.2, -0.12, 0.05, 1.3, Look.metal, { seg: 5 }); });
        else if (k < 0.62) b.det(() => { b.cyl(x, 0, -0.14, 0.13, Math.min(h, 12), Look.metal, { seg: 6, cap: false }); b.box(x, 1.1, -0.2, 0.5, 0.7, 0.36, Look.metalDark); });
        else b.det(() => { const s = this.pick(Pics.posters); for (let i = 0; i < 2; i++) b.sign(x + 0.6 - i * 1.3, -0.03, x - 0.6 - i * 1.3, -0.03, 0.9, 2.5, Screen.poster, s); });
      }
    });
  }
  /** Roller door with frame and lamp, on a wall from a to c, s metres along. */
  door(a: P2, c: P2, s: number, w = 3.4, h = 3.3): void {
    const b = this.b, L = Math.hypot(c[0] - a[0], c[1] - a[1]), head = headingOf(-(c[1] - a[1]) / L, (c[0] - a[0]) / L);
    b.at(a[0] + ((c[0] - a[0]) * s) / L, 0, a[1] + ((c[1] - a[1]) * s) / L, head, () => { b.sign(w / 2, -0.05, -w / 2, -0.05, 0.1, h, withMat(Look.shutter, { col2: Tube[this.pick(HOT)].col }), [0, 0, 1, 1]); for (const k of [-1, 1]) b.box(k * (w / 2 + 0.12), 0, -0.1, 0.24, h + 0.2, 0.26, Look.hazard); b.box(0, h, -0.15, w + 0.5, 0.35, 0.36, Look.metalDark, { bottom: true }); b.box(0, h + 0.5, -0.3, 0.6, 0.14, 0.4, Tube.sodium, { bottom: true }); b.lamp({ x: 0, y: h, z: -1, color: Neon.sodium, intensity: 1, radius: 9 }); });
  }

  // ---------------------------------------------------------------- filling a street
  /** Build a closed row of varied buildings along a line (viewer in the street sees `pts` run left to right). */
  row(pts: P2[], depth: number, o: { hMin: number; hMax: number; wMin?: number; wMax?: number; skip?: (x: number, z: number) => boolean; kinds?: ('brick' | 'office' | 'ribbon' | 'glass' | 'deco' | 'flats')[]; startSide?: boolean; endSide?: boolean; signs?: boolean; /** Same depth for all, so the back is one wall. */ flatBack?: boolean }): void {
    const r = this.r; const seg: { a: P2; d: P2; l: number }[] = []; let T = 0; for (let i = 0; i + 1 < pts.length; i++) { const a = pts[i], c = pts[i + 1], l = Math.hypot(c[0] - a[0], c[1] - a[1]); if (l > 0.05) seg.push({ a, d: [(c[0] - a[0]) / l, (c[1] - a[1]) / l], l }); T += l; }
    const at = (s: number): P2 => { for (const g of seg) { if (s <= g.l || g === seg[seg.length - 1]) return [g.a[0] + g.d[0] * s, g.a[1] + g.d[1] * s]; s -= g.l; } return pts[0]; };
    let s = 0; const kinds = o.kinds ?? ['brick', 'office', 'ribbon', 'glass', 'deco', 'brick', 'flats']; let last = '';
    while (s < T - 4) {
      let w = Math.round(r.range(o.wMin ?? 15, o.wMax ?? 27) / 3) * 3; if (T - s - w < (o.wMin ?? 15) * 0.8) w = T - s; if (w > (o.wMax ?? 27) * 1.35) w = (T - s) / 2;
      const a = at(s), c = at(s + w), L = Math.hypot(c[0] - a[0], c[1] - a[1]), nx = -(c[1] - a[1]) / L, nz = (c[0] - a[0]) / L, first = s < 0.01; s += w; const mx = (a[0] + c[0]) / 2, mz = (a[1] + c[1]) / 2; if (o.skip?.(mx, mz)) continue;
      const D = o.flatBack ? depth : depth * r.range(0.85, 1.1), f: P2[] = [a, c, [c[0] - nx * D, c[1] - nz * D], [a[0] - nx * D, a[1] - nz * D]]; let k = this.pick(kinds); if (k === last) k = this.pick(kinds); last = k;
      const tall = r.chance(0.35), h = tall ? r.range((o.hMin + o.hMax) / 2, o.hMax) : r.range(o.hMin, (o.hMin + o.hMax) / 2), fronts = [0]; if (first && o.startSide) fronts.push(3); if (s >= T - 0.1 && o.endSide) fronts.push(1);
      if (k === 'brick') this.brick(f, Math.min(h, 30), fronts, { signs: o.signs });
      else this.tower(f, { skin: k, h, fronts, ground: h > 45 && w > 18 && r.chance(0.5) ? 'lobby' : 'shops', podium: h > 40 ? r.int(2, 4) : 0, setbacks: h > 60 ? r.int(0, 2) : 0, edges: r.chance(k === 'glass' ? 0.7 : 0.25), crown: h > 50 ? this.pick(['flat', 'steps', 'lantern', 'slant'] as const) : 'flat', bands: k === 'ribbon' && r.chance(0.3) ? 6 : 0, signs: o.signs });
      // something big on the roof or the wall
      if (h < 34 && r.chance(0.4)) { const hd = headingOf(nx, nz); this.billboard(mx - nx * 2.4, h + 4.2, mz - nz * 2.4, hd, Math.min(12, w * 0.7), Math.min(6, w * 0.35), this.pick(Pics.billboards), { legs: 3.4 }); }
    }
  }
}

// ------------------------------------------------------------------ helpers
const edgeLen = (p: P2[], i: number) => Math.hypot(p[(i + 1) % p.length][0] - p[i][0], p[(i + 1) % p.length][1] - p[i][1]);
const centre = (p: P2[]): P2 => [p.reduce((s, q) => s + q[0], 0) / p.length, p.reduce((s, q) => s + q[1], 0) / p.length];
export const lighten = (c: number, k: number): number => { const f = (s: number) => { const v = (c >> s) & 255; return Math.round(v + (255 - v) * k) << s; }; return f(16) | f(8) | f(0); };
export const darken = (c: number, k: number): number => { const f = (s: number) => Math.round(((c >> s) & 255) * (1 - k)) << s; return f(16) | f(8) | f(0); };
export const mixCol = (a: number, b: number, t: number): number => { const f = (s: number) => Math.round(((a >> s) & 255) * (1 - t) + ((b >> s) & 255) * t) << s; return f(16) | f(8) | f(0); };
export { rectAt, roundCorners };

/** Single-stroke letters on a 4 x 6 grid, bent like glass tubes. */
const G = (s: string): [number, number][][] => s.split('|').map((l) => l.trim().split(' ').map((q) => [+q[0], +q[1]] as [number, number]));
export const GLYPHS: Record<string, [number, number][][]> = {
  A: G('00 03 26 43 40|02 42'), B: G('00 06 36 45 44 33 03|33 42 41 30 00'), C: G('45 36 16 05 01 10 30 41'), D: G('00 06 26 44 42 20 00'), E: G('46 06 00 40|03 33'), F: G('46 06 00|03 33'), G: G('45 36 16 05 01 10 30 41 43 23'), H: G('00 06|40 46|03 43'), I: G('10 16'), J: G('46 41 30 10 01'), K: G('00 06|46 03 40'), L: G('06 00 40'), M: G('00 06 23 46 40'), N: G('00 06 40 46'), O: G('10 01 05 16 36 45 41 30 10'), P: G('00 06 36 45 44 33 03'), Q: G('10 01 05 16 36 45 41 30 10|22 40'), R: G('00 06 36 45 44 33 03|23 40'), S: G('45 36 16 05 04 13 33 42 41 30 10 01'), T: G('06 46|26 20'), U: G('06 01 10 30 41 46'), V: G('06 20 46'), W: G('06 10 24 30 46'), X: G('00 46|06 40'), Y: G('06 23 46|23 20'), Z: G('06 46 00 40'),
  0: G('10 01 05 16 36 45 41 30 10'), 1: G('05 16 10'), 2: G('05 16 36 45 44 00 40'), 3: G('05 16 36 45 44 33 13|33 42 41 30 10 01'), 4: G('30 36 02 42'), 5: G('46 06 03 33 42 41 30 10 01'), 6: G('46 16 04 01 10 30 41 42 33 03'), 7: G('06 46 20'), 8: G('13 04 05 16 36 45 44 33 13 02 01 10 30 41 42 33'), 9: G('00 30 42 45 36 16 05 04 13 43'), '-': G('13 33'), '&': G('40 04 05 16 25 24 02 01 10 20 42'), '+': G('13 33|22 24'),
};
