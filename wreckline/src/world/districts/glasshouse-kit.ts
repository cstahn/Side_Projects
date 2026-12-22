/**
 * GLASSHOUSE, building kit: the shared Kit plus what the outer quarters need. Buildings that stand on a slope (plinth, level shop floor),
 * rows along any street by name, and `lite`: plainer shop fronts and roofs, about a third of the triangles, for streets you pass at speed.
 */
import type { V3 } from '../../core/types';
import type { Rng } from '../../core/rng';
import { headingOf } from '../../core/math';
import { ccw, inset, mat, withMat, type Mat, type P2, type WorldBuilder } from '../builder';
import { offsetLine, type LaneGraph } from '../lanes';
import { KERB, lengthOf } from '../roads';
import { darken, Kit, mixCol, type GroundOpts, type TowerOpts, HOT, WARM } from './kit';
import { Look, Neon, Pics, Screen, Shops, Tube } from './looks';

export interface RowOpts { hMin: number; hMax: number; wMin?: number; wMax?: number; depth?: number; kinds?: ('brick' | 'office' | 'ribbon' | 'glass' | 'deco' | 'flats')[]; startSide?: boolean; endSide?: boolean; flatBack?: boolean; signs?: boolean; skip?: (x: number, z: number) => boolean }

export class CityKit extends Kit {
  lite = false; private lines = new Map<string, V3[]>();
  constructor(b: WorldBuilder, r: Rng, readonly g: LaneGraph) { super(b, r); }

  // ---------------------------------------------------------------- streets by name
  /** Whole middle line of a road, in the direction of its path. */
  middle(id: string): V3[] { let l = this.lines.get(id); if (!l) { l = []; for (const s of this.g.segments) if (s.road === id) l.push(...(l.length ? s.full.slice(1) : s.full)); this.lines.set(id, l); } return l; }
  width(id: string): number { return this.g.segments.find((s) => s.road === id)!.halfWidth; }
  /**
   * Building line of a street between two places near it, ordered the way Kit.row() wants it (left to right for somebody in the street).
   * side: 1 = right of the road's path. back = metres from the kerb.
   */
  front(id: string, side: 1 | -1, a: P2, z: P2, back = 5.4): P2[] {
    const l = offsetLine(this.middle(id), side * (this.width(id) + back)), cum = [0]; for (let i = 1; i < l.length; i++) cum.push(cum[i - 1] + Math.hypot(l[i].x - l[i - 1].x, l[i].z - l[i - 1].z));
    const near = (p: P2): number => { let best = 0, d = 1e9; for (let i = 0; i + 1 < l.length; i++) { const dx = l[i + 1].x - l[i].x, dz = l[i + 1].z - l[i].z, t = Math.max(0, Math.min(1, ((p[0] - l[i].x) * dx + (p[1] - l[i].z) * dz) / (dx * dx + dz * dz || 1))), q = Math.hypot(l[i].x + dx * t - p[0], l[i].z + dz * t - p[1]); if (q < d) { d = q; best = cum[i] + (cum[i + 1] - cum[i]) * t; } } return best; };
    const at = (s: number): P2 => { let i = 0; while (i < l.length - 2 && cum[i + 1] < s) i++; const t = (s - cum[i]) / (cum[i + 1] - cum[i] || 1); return [l[i].x + (l[i + 1].x - l[i].x) * t, l[i].z + (l[i + 1].z - l[i].z) * t]; };
    const s0 = Math.min(near(a), near(z)), s1 = Math.max(near(a), near(z)), out: P2[] = [at(s0)]; for (let i = 0; i < l.length; i++) if (cum[i] > s0 + 2 && cum[i] < s1 - 2) { const p = out[out.length - 1]; if (Math.hypot(l[i].x - p[0], l[i].z - p[1]) > 7) out.push([l[i].x, l[i].z]); } out.push(at(s1)); return side > 0 ? out.reverse() : out;
  }
  street(id: string, side: 1 | -1, a: P2, z: P2, o: RowOpts): void { this.row(this.front(id, side, a, z), o.depth ?? 20, o); }
  length(p: P2[]): number { return lengthOf(p.map(([x, z]) => ({ x, y: 0, z }))); }

  // ---------------------------------------------------------------- slopes
  /** Ground under a footprint: the highest of the front edges (= shop floor) and the lowest anywhere. */
  level(f: readonly P2[], fronts: readonly number[]): { hi: number; lo: number } {
    let hi = -1e9, lo = 1e9; const g = this.b.groundY, n = f.length; for (const i of fronts.length ? fronts : f.map((_, k) => k)) for (const t of [0, 0.5, 1]) { const p = f[i % n], q = f[(i + 1) % n]; hi = Math.max(hi, g(p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t)); } for (const [x, z] of f) lo = Math.min(lo, g(x, z)); return { hi, lo: Math.min(lo, hi) };
  }
  override tower(foot: P2[], o: TowerOpts): void {
    const f = ccw(foot), { hi, lo } = this.level(f, o.fronts ?? [0]), y = hi - KERB; if (hi - lo < 0.3 && Math.abs(y) < 0.1) { super.tower(f, o); return; }
    this.b.at(0, y, 0, 0, () => { super.tower(f, o); const d = hi - lo + 0.8; this.b.extrude(inset(f, -0.04), -d, 0.16, PLINTH, { top: null, aoBase: 0.5 }); if (o.solid !== false) this.b.solidPoly(f, -d, 0.2, 'wall'); });
  }
  override contact(p: P2[], y = 0.155): void { if (Math.abs(this.b.world(0, 0, 0).y) < 0.1) super.contact(p, y); }

  /** Tubes a little thicker than in the shared kit: the city leaves out what is thinner than a pixel, and names should be read from far. */
  override letters(text: string, x: number, y: number, z: number, heading: number, h: number, tube: Mat, o: { thick?: number; frame?: boolean; flicker?: boolean; align?: 'c' | 'v' } = {}): number { return super.letters(text, x, y, z, heading, h, tube, { ...o, thick: o.thick ?? Math.max(0.1, h * 0.075) }); }

  // ---------------------------------------------------------------- plainer
  override shops(a: P2, c: P2, o: GroundOpts = {}): void {
    if (!this.lite) { super.shops(a, c, o); return; }
    const b = this.b, r = this.r, L = Math.hypot(c[0] - a[0], c[1] - a[1]), h = o.h ?? 4.3, n = Math.max(1, Math.round(L / Shops.w)), w = L / n, head = headingOf(-(c[1] - a[1]) / L, (c[0] - a[0]) / L), tone = o.tone ?? Look.concrete;
    b.at((a[0] + c[0]) / 2, 0, (a[1] + c[1]) / 2, head, () => {
      let last = -1, dark = false;
      for (let i = 0; i < n; i++) {
        const l = L / 2 - i * w, q = l - w, mid = (l + q) / 2, k = r.next(); let s = r.int(0, Shops.count - 1); if (s === last) s = (s + 1) % Shops.count; last = s;
        // every now and then a unit is dark: a poster wall or a shutter, so the lit ones count
        if (!dark && k < 0.2) { dark = true; b.wall(l, 0, q, 0, 0, h, withMat(tone, { col: darken(tone.col, 0.25) }), 0, 0.4); b.sign(l - 0.8, -0.03, q + 0.8, -0.03, 0.2, 3.1, withMat(Look.shutter, { col2: Tube[this.r.pick(HOT)].col }), [0, 0, 1, 1]); if (k < 0.12) b.det(() => b.sign(mid + 0.7, -0.06, mid - 0.7, -0.06, 0.9, 2.6, Screen.poster, r.pick(Pics.posters))); b.beam(l - 0.6, 3.35, -0.12, q + 0.6, 3.35, -0.12, 0.1, Tube[r.pick(WARM)]); if (i % 2) b.lamp({ x: mid, y: 3, z: -1.4, color: Neon.sodium, intensity: 0.5, radius: 7 }); continue; }
        dark = false; const col2 = r.pick(Shops.hues[s]); b.wall(l, 0.06, q, 0.06, 0, 0.16, Look.metalDark); b.sign(l, 0.06, q, 0.06, 0.16, h, Shops.mat(s, tone.col, col2)); if (i % 2 === 0) b.lamp({ x: mid, y: 2.4, z: -1.8, color: mixCol(col2, 0xffc890, 0.5), intensity: 0.75, radius: 9.5 });
        if (k < 0.5) { const wide = r.chance(0.5), sh = 1.1, sw = sh * (wide ? 4 : 2); b.wall(l - 0.4, -0.12, q + 0.4, -0.12, 3, 4.12, Look.metalDark); b.sign(mid + sw / 2, -0.15, mid - sw / 2, -0.15, 3.01, 3.01 + sh, Screen.sign, r.pick(wide ? Pics.wide : Pics.half)); }
        else if (k < 0.78) { const m = mat(darken(col2, 0.15), { kind: 14, gloss: 0.1 }), out = 1.4; b.quad({ x: l - 0.4, y: 2.45, z: -out }, { x: q + 0.4, y: 2.45, z: -out }, { x: q + 0.4, y: 3, z: -0.05 }, { x: l - 0.4, y: 3, z: -0.05 }, m); b.quad({ x: l - 0.4, y: 2.15, z: -out }, { x: q + 0.4, y: 2.15, z: -out }, { x: q + 0.4, y: 2.45, z: -out }, { x: l - 0.4, y: 2.45, z: -out }, withMat(m, { glow: 0.12 })); }
        if (o.signs !== false && r.chance(0.13)) this.blade(l, 5, -0.2, r.range(2.8, 4), this.r.pick(HOT));
      }
      b.beam(L / 2, h - 0.04, -0.2, -L / 2, h - 0.04, -0.2, 0.12, o.neon ? Tube[o.neon] : Tube[r.pick(r.chance(0.5) ? WARM : HOT)]);
    });
  }
  override roofKit(p: P2[], y: number, kind: 'tank' | 'plant' | 'mast', crowded = false): void {
    if (!this.lite) { super.roofKit(p, y, kind, crowded); return; } if (crowded) return; const b = this.b, r = this.r, n = p.length, c: P2 = [p.reduce((s, q) => s + q[0], 0) / n, p.reduce((s, q) => s + q[1], 0) / n], k = r.range(0.2, 0.55), a = p[r.int(0, n - 1)], s = r.range(3, 5.5);
    b.box(c[0] + (a[0] - c[0]) * k, y - 1, c[1] + (a[1] - c[1]) * k, s, r.range(1.6, 3.4), s * 0.8, Look.concreteDark); if (kind === 'mast' && r.chance(0.6)) { b.beam(c[0], y - 1, c[1], c[0], y + 9, c[1], 0.26, Look.metal); this.beacon(c[0], y + 9.3, c[1]); } else if (kind === 'tank' && r.chance(0.7)) this.tank(c[0], y - 1, c[1], 1.9);
  }
}
const PLINTH = mat(0x5c5868, { layer: 3, m: 5, col2: 0x3a3646, gloss: 0.12 });
