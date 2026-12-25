/**
 * GLASSHOUSE, building kit: the shared Kit plus what the outer quarters need. Buildings that stand on a slope (plinth, level shop floor),
 * rows along any street by name, and `lite`: plainer roofs and fewer lamps and signs at the shops, for streets you pass at speed.
 */
import type { V3 } from '../../core/types';
import type { Rng } from '../../core/rng';
import { headingOf } from '../../core/math';
import { ccw, inset, mat, withMat, type P2, type WorldBuilder } from '../builder';
import { offsetLine, type LaneGraph } from '../lanes';
import { KERB, lengthOf } from '../roads';
import { Shopfronts } from './glasshouse-shops';
import { Kit, type GroundOpts, type TowerOpts } from './kit';
import { Look, Shops, type TubeId } from './looks';

export interface RowOpts { hMin: number; hMax: number; wMin?: number; wMax?: number; depth?: number; kinds?: ('brick' | 'office' | 'ribbon' | 'glass' | 'deco' | 'flats')[]; startSide?: boolean; endSide?: boolean; flatBack?: boolean; signs?: boolean; skip?: (x: number, z: number) => boolean }

export class CityKit extends Kit {
  private plain = false; get lite(): boolean { return this.plain; } set lite(v: boolean) { this.plain = v; this.openings = v ? 1 : 2; } /** Set by the first row of shops. */ fronts?: Shopfronts; private lines = new Map<string, V3[]>();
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

  /** Wires as flat ribbons with a face on both sides, half the triangles of a round one. Bulbs as in the shared kit. */
  override cable(a: V3, c: V3, sag: number, o: { lanterns?: number; hues?: TubeId[]; w?: number } = {}): void {
    const b = this.b, n = Math.max(4, Math.min(8, Math.round(Math.hypot(c.x - a.x, c.z - a.z) / 4))), t = (o.w ?? 0.05) * 0.6, P = (k: number, up: number): V3 => ({ x: a.x + (c.x - a.x) * k, y: a.y + (c.y - a.y) * k - sag * 4 * k * (1 - k) + up, z: a.z + (c.z - a.z) * k });
    b.chunkAt((a.x + c.x) / 2, (a.z + c.z) / 2); b.whole(() => { for (let i = 0; i < n; i++) { const p = i / n, q = (i + 1) / n; b.quad(P(p, -t), P(q, -t), P(q, t), P(p, t), Look.black); b.quad(P(q, -t), P(p, -t), P(p, t), P(q, t), Look.black); } });
    this.bulbs((t) => P(t, 0), o.lanterns ?? 0, o.hues);
  }

  /** Metal stairs as in the shared kit, but the thin rails only have the faces that somebody in the street can see: half the triangles. */
  override fireEscape(a: P2, c: P2, s: number, y0: number, floors: number, fh = 3): void {
    const b = this.b, L = Math.hypot(c[0] - a[0], c[1] - a[1]), head = headingOf(-(c[1] - a[1]) / L, (c[0] - a[0]) / L), W = 2.3, D = 1.25, m = Look.metalDark, t = 0.03;
    b.at(a[0] + ((c[0] - a[0]) * s) / L, y0, a[1] + ((c[1] - a[1]) * s) / L, head, () => {
      const rail = withMat(Look.chain, { col: 0x63676a }), R = (ax: number, az: number, cx: number, cz: number, y: number): void => b.sign(ax, az, cx, cz, y, y + 1.05, rail, [0, 0.001953, Math.hypot(cx - ax, cz - az) / 6, 0.123047]);
      for (let i = 0; i < floors; i++) { // floor plate, rails cut out of one picture, the flight up to the next one
        const y = i * fh; b.wall(W, -D, -W, -D, y - 0.05, y + 0.05, m); b.quad({ x: -W, y: y - 0.05, z: -D }, { x: W, y: y - 0.05, z: -D }, { x: W, y: y - 0.05, z: 0 }, { x: -W, y: y - 0.05, z: 0 }, m, 0, 0, 1, 1, 0.6, 0.4); void t;
        b.det(() => { R(W, -D, -W, -D, y); R(W, 0, W, -D, y); R(-W, -D, -W, 0, y); if (i + 1 < floors) { const d = i % 2 ? 1.7 : -1.7, z = -D * 0.8; for (const q of [0, 0.62]) { const A = { x: d, y: y + 0.05, z: z + q }, C = { x: -d, y: y + fh, z: z + q }, lo = (v: V3): V3 => ({ ...v, y: v.y + 0.02 }), hi = (v: V3): V3 => ({ ...v, y: v.y + 0.24 }); d > 0 ? b.quad(lo(A), lo(C), hi(C), hi(A), m) : b.quad(lo(C), lo(A), hi(A), hi(C), m); } const p = (x: number, yy: number, q: number): V3 => ({ x, y: yy, z: q }), y1 = y + fh; d > 0 ? b.quad(p(-d, y1, z), p(d, y, z), p(d, y, z + 0.62), p(-d, y1, z + 0.62), m, 0, 0, 1, 1, 0.5, 0.5) : b.quad(p(d, y, z), p(-d, y1, z), p(-d, y1, z + 0.62), p(d, y, z + 0.62), m, 0, 0, 1, 1, 0.5, 0.5); } });
      }
      b.det(() => b.beam(W * 0.8, -2.2, -D * 0.6, W * 0.8, 0, -D * 0.6, 0.4, m, 0.06));
    });
  }

  // ---------------------------------------------------------------- shop fronts
  /** Rows of shops: glasshouse-shops.ts deals the fronts. */
  override shops(a: P2, c: P2, o: GroundOpts = {}): void { this.spend(Math.max(1, Math.round(Math.hypot(c[0] - a[0], c[1] - a[1]) / Shops.w)), o); (this.fronts ??= new Shopfronts(this.b)).row(a, c, o, !this.lite); }
  /** Uses up exactly the random numbers the first version of the shops drew. They come from the same row that decides every building, roof and prop after them, so the rest of the city stays as it was. */
  private spend(n: number, o: GroundOpts): void {
    const r = this.r, skip = (k: number): void => { while (k-- > 0) r.next(); }; let last = -1, dark = false;
    for (let i = 0; i < n; i++) {
      if (this.lite) { const k = r.next(); skip(1); if (!dark && k < 0.2) { dark = true; skip(k < 0.12 ? 3 : 2); continue; } dark = false; skip(k < 0.5 ? 3 : 1); if (o.signs !== false && r.chance(0.13)) skip(3); continue; }
      const closed = r.chance(0.1); let s = r.int(0, Shops.count - 1); if (s === last) s = (s + 1 + r.int(0, 2)) % Shops.count; last = s; if (!r.chance(0.55)) skip(1); if (!(o.neon && r.chance(0.3))) skip(1);
      if (closed) { if (r.chance(0.6)) skip(1); skip(1); continue; } if (r.next() < 0.5) skip(2); if (!r.chance(0.42)) skip(1); if (o.signs !== false && r.chance(0.36)) skip(2);
    }
    if (!o.neon) skip(2);
  }
  override roofKit(p: P2[], y: number, kind: 'tank' | 'plant' | 'mast', crowded = false): void {
    if (!this.lite) { super.roofKit(p, y, kind, crowded); return; } if (crowded) return; const b = this.b, r = this.r, n = p.length, c: P2 = [p.reduce((s, q) => s + q[0], 0) / n, p.reduce((s, q) => s + q[1], 0) / n], k = r.range(0.2, 0.55), a = p[r.int(0, n - 1)], s = r.range(3, 5.5);
    b.box(c[0] + (a[0] - c[0]) * k, y - 1, c[1] + (a[1] - c[1]) * k, s, r.range(1.6, 3.4), s * 0.8, s > 4.2 ? Look.cassette : Look.concreteDark); if (kind === 'mast' && r.chance(0.6)) { b.beam(c[0], y - 1, c[1], c[0], y + 9, c[1], 0.26, Look.metal); this.beacon(c[0], y + 9.3, c[1]); } else if (kind === 'tank' && r.chance(0.7) && this.local(c[0], c[1]).chance(0.5)) this.tank(c[0], y - 1, c[1], 1.9);
  }
}
const PLINTH = mat(0x6e6b66, { layer: 3, m: 5, col2: 0x45433f, gloss: 0.12 });
