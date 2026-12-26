/**
 * LINE: a path as one polyline with metres along it. Pure maths, no allocation while running.
 * Races use `Track` from src/rivals/course.ts (so rivals and rules agree about places); this is for everything else:
 * building courses out of streets, and pods that are sent into a pile-up.
 */
import type { V3 } from '../core/types';

export interface At { pos: V3; dir: V3 }
export const newAt = (): At => ({ pos: { x: 0, y: 0, z: 0 }, dir: { x: 0, y: 0, z: -1 } });

export class Line {
  readonly cum: Float64Array;
  readonly len: number;
  constructor(readonly pts: V3[], readonly closed: boolean) {
    const n = pts.length, m = closed ? n : n - 1; this.cum = new Float64Array(m + 1);
    for (let i = 0; i < m; i++) { const a = pts[i], b = pts[(i + 1) % n]; this.cum[i + 1] = this.cum[i] + Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z); }
    this.len = this.cum[m];
  }
  /** Brings s into 0..len (closed) or clamps it (open). */
  wrap(s: number): number { if (!this.closed) return s < 0 ? 0 : s > this.len ? this.len : s; s %= this.len; return s < 0 ? s + this.len : s; }
  private seek(s: number): number { const c = this.cum; let lo = 0, hi = c.length - 2; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (c[m] <= s) lo = m; else hi = m - 1; } return lo; }
  /** Position and direction at metre s. On an open line it carries straight on past both ends. */
  at(s: number, out: At): At {
    const over = this.closed ? 0 : s < 0 ? s : s > this.len ? s - this.len : 0; s = this.wrap(s);
    const i = this.seek(s), a = this.pts[i], b = this.pts[(i + 1) % this.pts.length], l = this.cum[i + 1] - this.cum[i] || 1, t = (s - this.cum[i]) / l;
    out.dir.x = (b.x - a.x) / l; out.dir.y = (b.y - a.y) / l; out.dir.z = (b.z - a.z) / l;
    out.pos.x = a.x + (b.x - a.x) * t + out.dir.x * over; out.pos.y = a.y + (b.y - a.y) * t + out.dir.y * over; out.pos.z = a.z + (b.z - a.z) * t + out.dir.z * over;
    return out;
  }
  /** Result of the last project(): metres along, sideways distance (+ = right of the line), direction there. */
  readonly hit = { s: 0, lat: 0, dist: Infinity, dx: 0, dz: -1 };
  /** Nearest point of the line to p, only between s0 and s1 (which may run past the ends of a closed line). */
  project(p: V3, s0 = 0, s1 = this.len): boolean {
    const c = this.cum, n = this.pts.length, m = c.length - 1, h = this.hit; h.dist = Infinity; let best = Infinity;
    if (s1 - s0 >= this.len) { s0 = 0; s1 = this.len; } if (!this.closed) { s0 = Math.max(0, s0); s1 = Math.min(this.len, s1); if (s1 < s0) return false; }
    const from = this.wrap(s0); let i = this.seek(from), left = s1 - s0 + (from - c[i]);
    for (let k = 0; k <= m && left > 0; k++) {
      const a = this.pts[i], b = this.pts[(i + 1) % n], dx = b.x - a.x, dz = b.z - a.z, l2 = dx * dx + dz * dz || 1e-9;
      let t = ((p.x - a.x) * dx + (p.z - a.z) * dz) / l2; t = t < 0 ? 0 : t > 1 ? 1 : t;
      const ex = p.x - a.x - dx * t, ez = p.z - a.z - dz * t, ey = (p.y - a.y - (b.y - a.y) * t) * 0.5, d = ex * ex + ez * ez + ey * ey;
      if (d < best) { best = d; const l = Math.sqrt(l2); h.s = c[i] + (c[i + 1] - c[i]) * t; h.dx = dx / l; h.dz = dz / l; h.dist = Math.sqrt(ex * ex + ez * ez); h.lat = ex * -h.dz + ez * h.dx; }
      left -= c[i + 1] - c[i]; if (++i >= m) { if (!this.closed) break; i = 0; }
    }
    return best < Infinity;
  }
}

/** Rounds the corners of a rough line (Chaikin), keeps the ends of an open one, and spaces the points evenly. */
export function smoothLine(pts: V3[], closed: boolean, step = 6, rounds = 2): V3[] {
  let p = pts;
  for (let r = 0; r < rounds; r++) {
    const q: V3[] = [], n = p.length, m = closed ? n : n - 1; if (!closed) q.push(p[0]);
    for (let i = 0; i < m; i++) { const a = p[i], b = p[(i + 1) % n], mix = (t: number): V3 => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t }); q.push(mix(0.25), mix(0.75)); }
    if (!closed) q.push(p[n - 1]); p = q;
  }
  const l = new Line(p, closed), k = Math.max(4, Math.round(l.len / step)), out: V3[] = [], o = newAt();
  for (let i = 0; i < (closed ? k : k + 1); i++) out.push({ ...l.at((l.len * i) / k, o).pos });
  return out;
}
