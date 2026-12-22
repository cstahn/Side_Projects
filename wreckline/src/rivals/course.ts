/**
 * COURSES: where a race goes, how far along everybody is, and the line a good driver takes.
 *
 * A `Course` is plain data: a list of waypoints down the MIDDLE of the drivable strip, each with the distance to its edge.
 *   const course = courseFromGraph(graph, { id: 'loop', name: 'Neon Loop', laps: 3, via: ['n0_0', 'n0_3', 'n3_3', 'n3_0'] });
 *   const track  = new Track(course);
 *   const where  = track.start(pos);  track.follow(where, pos);  // where.lap (0-based), where.d (metres into the lap), where.total
 *   track.progress(pos)                                          // one-off: { lap: 0, distance, side }
 *
 *  - closed = laps. The start line is points[0]. Open = point to point, the finish is the last point.
 *  - Shortcuts leave the main strip at points[from] and rejoin at points[to] (from < to, never across the start line).
 *  - A route breaker is the same shape, but once its set piece fires it REPLACES that part of the course for everybody.
 *  - Distances along a shortcut are mapped onto the main strip, so places stay fair while somebody is inside one.
 * Everything here is pure maths: no three.js, no physics, nothing random, no allocation while racing.
 */
import type { SpawnPoint } from '../core/contracts';
import type { V3 } from '../core/types';
import { clamp, headingOf } from '../core/math';
import type { LaneGraph, RoadSegment } from '../world/lanes';

// ------------------------------------------------------------------ the data
export interface CoursePoint {
  x: number; y?: number; z: number;
  /** Metres from here to the edge of what can be driven on, both sides (kerb to kerb = 2 x half). */ half: number;
  /** Tyre grip of the surface, 1 = asphalt, about 0.8 dirt, 0.7 sand. */ grip?: number;
}
export interface Shortcut {
  id: string; name: string;
  /** Indexes into Course.points. */ from: number; to: number;
  /** The way between them, both ends left out. */ points: CoursePoint[];
  /** 0 = anybody would, 1 = only a fool. Drivers compare it with their bravery. */ risk: number;
  kind?: 'alley' | 'jump' | 'yard' | 'gap';
}
export interface RouteBreaker { id: string; name: string; /** SetPieceInfo.id that opens it. */ setPiece: string; from: number; to: number; points: CoursePoint[] }
export interface Course {
  id: string; name: string; laps: number; closed: boolean;
  points: CoursePoint[];
  shortcuts?: Shortcut[];
  routeBreaker?: RouteBreaker;
}

// ------------------------------------------------------------------ one drivable strip, sampled evenly
/** Sample spacing, metres. */
export const DS = 3;
/** Room a racing line leaves between the middle of the car and the edge. */
const EDGE = 1.95;

export class Strip {
  readonly n: number; readonly len: number;
  readonly x: Float32Array; readonly y: Float32Array; readonly z: Float32Array;
  /** Unit direction of travel. Right of it is (-tz, tx). */ readonly tx: Float32Array; readonly tz: Float32Array;
  readonly half: Float32Array; readonly grip: Float32Array;
  /** Bend of the middle line, 1/m, + = to the right. */ readonly bend: Float32Array;
  /** Distance on the main strip that belongs to each sample. */ readonly main: Float32Array;
  /** Racing line: metres right of the middle. */ readonly line: Float32Array;
  /** Where this strip leaves and rejoins the main one, in its own metres. -1 = it is the main one. */ s0 = -1; s1 = -1;
  /** Metres to each waypoint it was made from. */ readonly knots: number[];

  constructor(pts: readonly CoursePoint[], readonly closed: boolean, mainAt: readonly number[] | null, readonly mainLen: number, readonly key: number, /** Leave out the racing line (cheap, for ordinary driving). */ plain = false, /** Share of the usual polishing of the racing line. */ effort = 1) {
    const C = smoothPoints(pts, mainAt, closed, mainLen); this.knots = C.knots; const L = C.cum[C.cum.length - 1], n = Math.max(4, Math.round(L / DS)), cnt = closed ? n : n + 1;
    this.n = cnt; this.len = L; this.x = new Float32Array(cnt); this.y = new Float32Array(cnt); this.z = new Float32Array(cnt); this.tx = new Float32Array(cnt); this.tz = new Float32Array(cnt);
    this.half = new Float32Array(cnt); this.grip = new Float32Array(cnt); this.bend = new Float32Array(cnt); this.main = new Float32Array(cnt); this.line = new Float32Array(cnt);
    let k = 0;
    for (let i = 0; i < cnt; i++) {
      const s = (L * i) / n; while (k < C.cum.length - 2 && C.cum[k + 1] < s) k++;
      const t = clamp((s - C.cum[k]) / (C.cum[k + 1] - C.cum[k] || 1), 0, 1), m = (a: number[]) => a[k] + (a[k + 1] - a[k]) * t;
      this.x[i] = m(C.x); this.y[i] = m(C.y); this.z[i] = m(C.z); this.half[i] = m(C.h); this.grip[i] = m(C.g); this.main[i] = m(C.m);
    }
    for (let i = 0; i < cnt; i++) {
      const a = this.at(i - 1), b = this.at(i + 1), dx = this.x[b] - this.x[a], dz = this.z[b] - this.z[a], l = Math.hypot(dx, dz) || 1; this.tx[i] = dx / l; this.tz[i] = dz / l;
    }
    for (let i = 0; i < cnt; i++) { const a = this.at(i - 1), b = this.at(i + 1), h = Math.atan2(this.tx[a] * this.tz[b] - this.tz[a] * this.tx[b], this.tx[a] * this.tx[b] + this.tz[a] * this.tz[b]); this.bend[i] = h / (2 * this.step); }
    if (!plain) racingLine(this, effort);
  }
  /** Real spacing of the samples (DS, stretched a little so they fit exactly). */
  get step(): number { return this.closed ? this.len / this.n : this.len / (this.n - 1); }
  /** Index that wraps on a loop and stops at the ends of an open course. */
  at(i: number): number { const n = this.n; return this.closed ? ((i % n) + n) % n : i < 0 ? 0 : i >= n ? n - 1 : i; }
  wrap(s: number): number { return this.closed ? ((s % this.len) + this.len) % this.len : clamp(s, 0, this.len); }
  /** Value of a sampled field at s metres. */
  read(f: Float32Array, s: number): number { const q = this.wrap(s) / this.step, i = Math.floor(q), t = q - i, a = f[this.at(i)], b = f[this.at(i + 1)]; return a + (b - a) * t; }
  /** Main-course distance at s. Handles the seam at the start line. */
  mainAt(s: number): number { const q = this.wrap(s) / this.step, i = Math.floor(q), t = q - i, a = this.main[this.at(i)]; let b = this.main[this.at(i + 1)]; if (b < a - this.mainLen / 2) b += this.mainLen; const m = a + (b - a) * t; return m >= this.mainLen && this.closed ? m - this.mainLen : m; }
  /** The other way round: s on this strip for a main-course distance. */
  fromMain(d: number): number {
    let lo = 0, hi = this.n - 1; const M = this.main; if (d <= M[0]) return 0;
    while (lo < hi) { const m = (lo + hi + 1) >> 1; if (M[m] <= d) lo = m; else hi = m - 1; }
    const a = M[lo], b = lo + 1 < this.n ? M[lo + 1] : this.mainLen; return (lo + clamp((d - a) / (b - a || 1), 0, 1)) * this.step;
  }
  /** World position `side` metres right of the middle at s. */
  place(s: number, side: number, out: V3): V3 { const tx = this.read(this.tx, s), tz = this.read(this.tz, s), l = Math.hypot(tx, tz) || 1; out.x = this.read(this.x, s) - (tz / l) * side; out.y = this.read(this.y, s); out.z = this.read(this.z, s) + (tx / l) * side; return out; }
  heading(s: number): number { return headingOf(this.read(this.tx, s), this.read(this.tz, s)); }
}

/** Centripetal Catmull-Rom through the waypoints, as a dense polyline. Straight dense input comes out unchanged. */
function smoothPoints(p: readonly CoursePoint[], mainAt: readonly number[] | null, closed: boolean, mainLen: number) {
  const n = p.length, x: number[] = [], y: number[] = [], z: number[] = [], h: number[] = [], g: number[] = [], m: number[] = [], cum: number[] = [], knots: number[] = [], spans = closed ? n : n - 1;
  const at = (i: number) => (closed ? p[((i % n) + n) % n] : p[clamp(i, 0, n - 1)]), M = (i: number) => (mainAt ? (i >= n ? mainLen : mainAt[i]) : 0);
  const push = (X: number, Y: number, Z: number, H: number, G: number, m0: number) => { const k = x.length; cum.push(k ? cum[k - 1] + Math.hypot(X - x[k - 1], Z - z[k - 1]) : 0); x.push(X); y.push(Y); z.push(Z); h.push(H); g.push(G); m.push(m0); };
  for (let i = 0; i < spans; i++) {
    const a = at(i - 1), b = at(i), c = at(i + 1), d = at(i + 2), l = Math.hypot(c.x - b.x, c.z - b.z), k0 = x.length; knots.push(k0 ? cum[k0 - 1] + Math.hypot(b.x - x[k0 - 1], b.z - z[k0 - 1]) : 0); if (l < 1e-3) continue;
    const t1 = Math.sqrt(Math.hypot(b.x - a.x, b.z - a.z)), t2 = Math.sqrt(l), t3 = Math.sqrt(Math.hypot(d.x - c.x, d.z - c.z)), q = Math.max(1, Math.ceil(l / 1.5));
    const tan = (A: number, B: number, C: number, ta: number, tb: number, end: number) => (ta < 1e-3 ? end : ((B - A) / ta - (C - A) / (ta + tb) + (C - B) / tb) * t2);
    const mx0 = tan(a.x, b.x, c.x, t1, t2, c.x - b.x), mz0 = tan(a.z, b.z, c.z, t1, t2, c.z - b.z);
    const mx1 = t3 < 1e-3 ? c.x - b.x : ((c.x - b.x) / t2 - (d.x - b.x) / (t2 + t3) + (d.x - c.x) / t3) * t2, mz1 = t3 < 1e-3 ? c.z - b.z : ((c.z - b.z) / t2 - (d.z - b.z) / (t2 + t3) + (d.z - c.z) / t3) * t2;
    for (let j = 0; j < q; j++) {
      const t = j / q, tt = t * t, u = tt * t, A = 2 * u - 3 * tt + 1, B = u - 2 * tt + t, C2 = 3 * tt - 2 * u, D = u - tt;
      push(A * b.x + B * mx0 + C2 * c.x + D * mx1, (b.y ?? 0) + ((c.y ?? 0) - (b.y ?? 0)) * t, A * b.z + B * mz0 + C2 * c.z + D * mz1, b.half + (c.half - b.half) * t, (b.grip ?? 1) + ((c.grip ?? 1) - (b.grip ?? 1)) * t, M(i) + (M(i + 1) - M(i)) * t);
    }
  }
  const e = at(spans); push(e.x, e.y ?? 0, e.z, e.half, e.grip ?? 1, M(spans)); if (!closed) knots.push(cum[cum.length - 1]);
  if (!mainAt) for (let i = 0; i < m.length; i++) m[i] = cum[i];
  return { x, y, z, h, g, m, cum, knots };
}

// ------------------------------------------------------------------ the racing line
/**
 * Out, in, out. Every point slides sideways until the bend changes evenly from one neighbour to the next, first in big steps
 * and then in finer ones (the idea of Remi Coulom's K1999 path optimiser, written from scratch for strips of changing width).
 */
function racingLine(S: Strip, effort = 1): void {
  const n = S.n, e = new Float64Array(n), px = new Float64Array(n), pz = new Float64Array(n), lo = new Float64Array(n), hi = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const l = Math.max(0, S.half[i] - EDGE), b = S.bend[i]; lo[i] = -l; hi[i] = l;
    if (b > 1e-4) hi[i] = Math.min(l, 0.72 / b); else if (b < -1e-4) lo[i] = Math.max(-l, 0.72 / b); // never past the centre of a tight bend
    px[i] = S.x[i]; pz[i] = S.z[i];
  }
  if (!S.closed) { lo[0] = hi[0] = 0; lo[n - 1] = hi[n - 1] = 0; }
  const setE = (i: number, v: number) => { v = v < lo[i] ? lo[i] : v > hi[i] ? hi[i] : v; e[i] = v; px[i] = S.x[i] - S.tz[i] * v; pz[i] = S.z[i] + S.tx[i] * v; };
  /** Signed bend through three points, + = right. */
  const curv = (a: number, b: number, c: number, bx = px[b], bz = pz[b]) => {
    const x1 = bx - px[a], z1 = bz - pz[a], x2 = px[c] - bx, z2 = pz[c] - bz, x3 = px[c] - px[a], z3 = pz[c] - pz[a], d = Math.sqrt((x1 * x1 + z1 * z1) * (x2 * x2 + z2 * z2) * (x3 * x3 + z3 * z3));
    return d > 1e-9 ? (2 * (x1 * z2 - z1 * x2)) / d : 0;
  };
  const adjust = (a: number, i: number, b: number, want: number) => {
    // slide onto the straight between a and b, then out until the bend is the wanted one
    const nx = -S.tz[i], nz = S.tx[i], dx = px[b] - px[a], dz = pz[b] - pz[a], den = nx * dz - nz * dx; if (Math.abs(den) < 1e-6) return;
    const v = ((px[a] - S.x[i]) * dz - (pz[a] - S.z[i]) * dx) / den, del = 0.02, x = S.x[i] + nx * (v + del), z = S.z[i] + nz * (v + del), r = curv(a, i, b, x, z);
    setE(i, Math.abs(r) > 1e-9 ? v + (del / r) * want : v);
  };
  for (let st = 32; st >= 1; st >>= 1) {
    if (n / st < 6) continue; const m = Math.floor(n / st), I = (k: number) => (S.closed ? (((k % m) + m) % m) * st : clamp(k, 0, m - 1) * st), rounds = Math.round((30 * Math.sqrt(st) + 10) * effort);
    for (let r = 0; r < rounds; r++) for (let k = S.closed ? 0 : 1; k < (S.closed ? m : m - 1); k++) {
      const a = I(k - 1), i = I(k), b = I(k + 1), aa = I(k - 2), bb = I(k + 2), r0 = aa === a ? 0 : curv(aa, a, i), r1 = bb === b ? 0 : curv(i, b, bb);
      const l0 = Math.hypot(px[i] - px[a], pz[i] - pz[a]), l1 = Math.hypot(px[b] - px[i], pz[b] - pz[i]); adjust(a, i, b, (l1 * r0 + l0 * r1) / (l0 + l1 || 1));
    }
    if (st > 1) for (let k = 0; k < (S.closed ? m : m - 1); k++) { // fill in the points between
      const a = I(k), b = I(k + 1), last = S.closed && k === m - 1, span = last ? n - a : st, ra = curv(I(k - 1), a, b), rb = curv(a, b, I(k + 2));
      for (let j = 1; j < span; j++) { const i = a + j; if (i >= n) break; adjust(a, i, b, ra + ((rb - ra) * j) / span); }
    }
    if (!S.closed && st > 1) for (let i = (m - 1) * st + 1; i < n; i++) setE(i, e[(m - 1) * st] * (1 - (i - (m - 1) * st) / (n - (m - 1) * st)));
  }
  for (let i = 0; i < n; i++) S.line[i] = e[i];
}

/** One corner of a driver's line. Distances in metres along the strip. */
export interface Corner { s0: number; s1: number; apex: number; /** total turn, radians */ angle: number; /** +1 right, -1 left */ dir: 1 | -1; /** tightest bend, 1/m */ k: number }
/** A driver's own version of the racing line on one strip, with its bends. */
export class Line {
  readonly side: Float32Array; readonly k: Float32Array; readonly hx: Float32Array; readonly hz: Float32Array; readonly corners: Corner[] = [];
  /** quality 1 = the ideal line, 0 = middle of the road. hug > 0 turns in early, < 0 late (metres). */
  constructor(readonly strip: Strip, quality: number, hug = 0) {
    const S = strip, n = S.n, e = (this.side = new Float32Array(n)), K = (this.k = new Float32Array(n)), H = (this.hx = new Float32Array(n)), Z = (this.hz = new Float32Array(n)), sh = Math.round(hug / S.step);
    for (let i = 0; i < n; i++) e[i] = clamp(S.line[S.at(i + sh)] * quality, -Math.max(0, S.half[i] - EDGE), Math.max(0, S.half[i] - EDGE));
    const x = (i: number) => S.x[i] - S.tz[i] * e[i], z = (i: number) => S.z[i] + S.tx[i] * e[i], raw = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const a = S.at(i - 1), b = S.at(i + 1), dx = x(b) - x(a), dz = z(b) - z(a), l = Math.hypot(dx, dz) || 1; H[i] = dx / l; Z[i] = dz / l;
      const p = S.at(i - 2), q = S.at(i + 2), x1 = x(i) - x(p), z1 = z(i) - z(p), x2 = x(q) - x(i), z2 = z(q) - z(i), x3 = x(q) - x(p), z3 = z(q) - z(p), d = Math.sqrt((x1 * x1 + z1 * z1) * (x2 * x2 + z2 * z2) * (x3 * x3 + z3 * z3));
      raw[i] = d > 1e-6 ? (2 * (x1 * z2 - z1 * x2)) / d : 0;
    }
    for (let i = 0; i < n; i++) K[i] = (raw[S.at(i - 1)] + raw[i] * 2 + raw[S.at(i + 1)]) / 4;
    // corners: runs that bend the same way harder than a 170 m radius
    const T = 1 / 170; let i = 0; if (S.closed) while (i < n && Math.abs(K[i]) > T) i++;
    for (let c = 0; c < n; c++) {
      const a = S.at(i + c); if (Math.abs(K[a]) <= T || (!S.closed && i + c >= n)) continue;
      const dir = Math.sign(K[a]) as 1 | -1; let j = c, ang = 0, best = 0, ap = a;
      while (j < n && (S.closed || i + j < n)) { const q = S.at(i + j), k = K[q] * dir; if (k <= T) break; ang += k * S.step; if (k > best) { best = k; ap = q; } j++; }
      if (ang > 0.3) this.corners.push({ s0: a * S.step, s1: S.at(i + j) * S.step, apex: ap * S.step, angle: ang, dir, k: best }); c = j;
    }
    this.corners.sort((a, b) => a.s0 - b.s0);
  }
  /** The corner at or after s, or null. */
  next(s: number): Corner | null {
    const c = this.corners; if (!c.length) return null;
    for (let i = 0; i < c.length; i++) if (c[i].s1 > s && (c[i].s1 >= c[i].s0 || s >= c[i].s0 || i === c.length - 1)) return c[i];
    return this.strip.closed ? c[0] : null;
  }
}

// ------------------------------------------------------------------ where is everybody
export interface Where {
  strip: Strip; /** metres along strip */ s: number; /** metres right of its middle */ side: number;
  /** metres into the lap, on the main course */ d: number; /** laps finished, 0-based: the lap being driven */ lap: number;
  /** metres raced since the start line; negative on the grid */ total: number; /** the furthest it ever was */ best: number;
  /** not on any known way */ off: boolean; offT: number; ver: number; look: number;
}

/** Measures where a point is on a strip. Works for any strip, with or without a course. */
export class Ruler {
  private o = { s: 0, side: 0, err: 0 };
  // ---- projection
  /** Slide along the strip from s until (x, z) is straight to the side. */
  project(S: Strip, x: number, z: number, s: number): { s: number; side: number; err: number } {
    const o = this.o; let al = 0;
    for (let k = 0; k < 6; k++) {
      const q = S.wrap(s) / S.step, i = Math.floor(q), t = q - i, a = S.at(i), b = S.at(i + 1), px = S.x[a] + (S.x[b] - S.x[a]) * t, pz = S.z[a] + (S.z[b] - S.z[a]) * t;
      let tx = S.tx[a] + (S.tx[b] - S.tx[a]) * t, tz = S.tz[a] + (S.tz[b] - S.tz[a]) * t; const l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l;
      al = (x - px) * tx + (z - pz) * tz; o.side = (z - pz) * tx - (x - px) * tz; const kc = S.bend[a], den = clamp(1 - kc * o.side, 0.35, 2.5);
      if (Math.abs(al) < 0.03) break; s = S.wrap(s + clamp(al / den, -14, 14));
    }
    o.s = S.wrap(s); o.err = Math.abs(al); return o;
  }
  /** Best place on a strip between two distances (the whole strip by default). */
  scan(S: Strip, x: number, z: number, from = 0, to = S.len): { s: number; side: number; err: number } {
    let best = 1e18, bs = from; const st = S.step * 3;
    for (let s = from; s <= to; s += st) { const i = S.at(Math.round(S.wrap(s) / S.step)), dx = x - S.x[i], dz = z - S.z[i], d = dx * dx + dz * dz; if (d < best - 1e-6) { best = d; bs = s; } if (!S.closed && s >= S.len) break; }
    return this.project(S, x, z, S.wrap(bs));
  }
}

export class Track extends Ruler {
  readonly main: Strip; /** Lap length in metres. */ readonly len: number;
  broken = false; ver = 0;
  private cum: number[] = []; private strips = new Map<number, Strip>(); 
  /** Shortcut i leaves and rejoins the main strip at these distances. */ readonly cuts: { d0: number; d1: number; own: number }[] = []; readonly breaker: { d0: number; d1: number } | null = null;

  constructor(readonly course: Course) {
    super();
    const P = course.points; if (P.length < 2) throw new Error(`course ${course.id}: needs at least two points`);
    this.main = new Strip(P, course.closed, null, 0, -1); (this.main as { mainLen: number }).mainLen = this.len = this.main.len;
    this.cum = this.main.knots;
    for (const c of course.shortcuts ?? []) { const own = this.length(c.points, P[c.from], P[c.to]); this.cuts.push({ d0: this.cum[c.from], d1: this.cum[c.to], own }); }
    const b = course.routeBreaker; if (b) this.breaker = { d0: this.cum[b.from], d1: this.cum[b.to] };
  }
  private length(p: CoursePoint[], a: CoursePoint, b: CoursePoint): number { let l = 0, q = a; for (const r of [...p, b]) { l += Math.hypot(r.x - q.x, r.z - q.z); q = r; } return l; }

  /** The whole lap by way of shortcut i (-1 = none), as one continuous strip with its own racing line. Built once, then kept. */
  strip(i: number): Strip {
    const cut = this.course.shortcuts?.[i], usable = cut && this.open(i), brk = this.broken ? this.course.routeBreaker : undefined; if (!usable && !brk) return this.main;
    const key = (usable ? i : -1) + (brk ? 1000 : 0); let S = this.strips.get(key); if (S) return S;
    const P = this.course.points, pts: CoursePoint[] = [], at: number[] = [], parts = [usable ? cut : null, brk ?? null].filter((x): x is Shortcut | RouteBreaker => !!x).sort((a, b) => a.from - b.from);
    let k = 0; const marks: number[] = [];
    for (const c of parts) {
      for (; k <= c.from; k++) { pts.push(P[k]); at.push(this.cum[k]); }
      const a = P[c.from], b = P[c.to], L = this.length(c.points, a, b), d0 = this.cum[c.from], d1 = this.cum[c.to]; let l = 0, q = a; if (c === cut) marks.push(pts.length - 1);
      for (const r of c.points) { l += Math.hypot(r.x - q.x, r.z - q.z); q = r; pts.push(r); at.push(d0 + ((d1 - d0) * l) / L); }
      k = c.to; if (c === cut) marks.push(pts.length);
    }
    for (; k < P.length; k++) { pts.push(P[k]); at.push(this.cum[k]); }
    S = new Strip(pts, this.course.closed, at, this.len, key); if (usable) { S.s0 = S.fromMain(at[marks[0]]); S.s1 = S.fromMain(at[marks[1]]); }
    this.strips.set(key, S); return S;
  }
  /** False when the route breaker swallowed this shortcut. */
  open(i: number): boolean { const c = this.course.shortcuts?.[i], b = this.course.routeBreaker; return !!c && !(this.broken && b && c.from < b.to && c.to > b.from); }
  /** Build every strip now, so nothing is built in the middle of a race. */
  prepare(): void { for (const b of this.breaker ? [false, true] : [this.broken]) { const was = this.broken; this.broken = b; for (let i = -1; i < this.cuts.length; i++) this.strip(i); this.broken = was; } }
  /** The set piece came down: from now on everybody has to go the other way. Cars already past the turn-off carry on. */
  breakRoute(): void { if (this.broken || !this.course.routeBreaker) return; this.broken = true; this.ver++; }
  restore(): void { if (this.broken) { this.broken = false; this.ver++; } }

  /** One-off question: how far round the lap is this place? */
  progress(pos: V3): { lap: number; distance: number; side: number } { const p = this.scan(this.strip(-1), pos.x, pos.z); return { lap: 0, distance: this.strip(-1).mainAt(p.s), side: p.side }; }

  /** Begin following a car. Behind the line on a loop counts as "not there yet" (negative total). */
  start(pos: V3): Where {
    const S = this.strip(-1), p = this.scan(S, pos.x, pos.z), d = S.mainAt(p.s), total = this.course.closed && d > this.len * 0.5 ? d - this.len : d;
    return { strip: S, s: p.s, side: p.side, d, lap: 0, total, best: total, off: false, offT: 0, ver: this.ver, look: 0 };
  }
  /** Put a car (a respawn) at a known place without letting the lap count jump. */
  jump(w: Where, total: number, strip = this.strip(-1)): void { w.total = total; w.d = this.course.closed ? ((total % this.len) + this.len) % this.len : clamp(total, 0, this.len); w.strip = strip; w.s = strip.fromMain(w.d); w.off = false; w.offT = 0; w.lap = Math.max(0, Math.floor(total / this.len)); w.ver = this.ver; }

  /**
   * Call every few steps (or every step). Knows about shortcuts and the broken route, survives being thrown off the road,
   * and does not pay for driving straight across the map: a gap longer than an eighth of the lap (or 150 m) does not count.
   */
  follow(w: Where, pos: V3, dt = 1 / 60): void {
    const S = w.strip; let p = this.project(S, pos.x, pos.z, w.s), room = S.read(S.half, p.s) + 3;
    if (w.ver !== this.ver) { const b = this.breaker; if (!b || w.d < b.d0 - 5 || w.d > b.d1) { w.ver = this.ver; const T = this.strip(-1); w.strip = T; w.s = T.fromMain(w.d); p = this.project(T, pos.x, pos.z, w.s); room = T.read(T.half, p.s) + 3; } }
    if (Math.abs(p.side) > room || p.err > 2) {
      // maybe on another way round: try them all near the same distance
      let bs = p.err > 2 ? 1e9 : Math.abs(p.side) - room, bS: Strip | null = null, bp = p.s, bside = p.side; w.look -= dt;
      if (w.look <= 0) { w.look = 0.25; for (let i = -1; i < this.cuts.length; i++) { const T = this.strip(i); if (T === w.strip) continue; const q = this.project(T, pos.x, pos.z, T.fromMain(w.d)); const m = Math.abs(q.side) - T.read(T.half, q.s) - 3; if (q.err < 2 && m < bs - 0.5) { bs = m; bS = T; bp = q.s; bside = q.side; } } }
      if (bS) { w.strip = bS; w.s = bp; w.side = bside; this.gain(w, bS.mainAt(bp)); w.off = false; w.offT = 0; return; }
      if (bs > 9) {
        w.off = true; w.offT += dt;
        if (w.look === 0.25) { // look everywhere, but only believe it when nothing much was skipped
          const T = this.strip(-1), q = this.scan(T, pos.x, pos.z), d = T.mainAt(q.s);
          if (Math.abs(q.side) < T.read(T.half, q.s) + 6 && this.fair(this.near(d - w.d))) { w.strip = T; w.s = q.s; w.side = q.side; this.gain(w, d); w.off = false; w.offT = 0; }
        }
        return;
      }
      p = this.project(w.strip, pos.x, pos.z, w.s);
    }
    w.off = false; w.offT = 0; w.s = p.s; w.side = p.side; this.gain(w, w.strip.mainAt(p.s));
  }
  /** A car may join again a little further on or a little further back, but not somewhere else entirely. */
  private fair(dd: number): boolean { return dd < Math.max(150, this.len / 8) && dd > -260; }
  private near(dd: number): number { if (!this.course.closed) return dd; const L = this.len; return ((((dd + L / 2) % L) + L) % L) - L / 2; }
  private gain(w: Where, d: number): void { w.total += this.near(d - w.d); w.d = d; if (w.total > w.best) w.best = w.total; w.lap = Math.max(0, Math.floor(w.total / this.len)); }

  /** Metres to race in all. */
  get distance(): number { return this.course.closed ? this.len * this.course.laps : this.len - 4; }

  /** Starting places, best first: two columns, staggered, behind the line (on open courses: just before a line 9 m x rows in). */
  grid(count: number, gap = 8.5, spread = 3.4): SpawnPoint[] {
    const S = this.main, out: SpawnPoint[] = [];
    for (let i = 0; i < count; i++) { const back = 7 + i * gap * 0.5 + (i >> 1) * gap * 0.5, s = S.closed ? S.len - back : Math.max(3, count * gap * 0.75 + 8 - back), side = (i & 1 ? 1 : -1) * Math.min(spread, S.read(S.half, s) - 1.6), p = { x: 0, y: 0, z: 0 }; S.place(s, side, p); out.push({ pos: p, heading: S.heading(s) }); }
    return out;
  }
}

// ------------------------------------------------------------------ making a course from the streets
/** Where a shortcut or route breaker goes: junction ids to pass, or free points. The first and last are where it leaves and rejoins. */
export interface DetourSpec { id: string; name: string; via?: string[]; points?: (CoursePoint | (Omit<CoursePoint, 'half'> & { half?: number }))[]; half?: number }
export interface CourseSpec {
  id: string; name: string; /** default 3 */ laps?: number; /** default true */ closed?: boolean;
  /** Junction (node) ids to pass, in order. The streets between them are found. Loops: do not repeat the first. */ via?: string[];
  /** Or road ids in order: the course follows each until it meets the next. */ roads?: string[];
  /** Only use these roads between the nodes. */ only?: string[];
  /** Move the start line this many metres on from the first node. Default 60 on loops, so it is on a straight. */ start?: number;
  /** Kept free between the strip and the kerb. Default 0.6. */ margin?: number;
  shortcuts?: (DetourSpec & { risk: number; kind?: Shortcut['kind'] })[];
  routeBreaker?: DetourSpec & { setPiece: string };
}

export function courseFromGraph(graph: LaneGraph, spec: CourseSpec): Course {
  const closed = spec.closed ?? true, bad = (m: string): never => { throw new Error(`course ${spec.id}: ${m}`); };
  const J = new Map(graph.junctions.map((j) => [j.node, j])), via = spec.via ?? viaRoads(graph, spec.roads ?? bad('needs via or roads'), closed, bad);
  if (via.length < 2) bad('needs at least two nodes');
  const only = spec.only ? new Set(spec.only) : null, margin = spec.margin ?? 0.6;

  /** Shortest street route between two nodes (Dijkstra over road segments). No U-turn straight after `last`. */
  const route = (a: string, b: string, last: number): { seg: RoadSegment; fwd: boolean }[] => {
    const A = J.get(a) ?? bad(`unknown junction "${a}"`), B = J.get(b) ?? bad(`unknown junction "${b}"`), cost = new Map<number, number>([[A.index, 0]]), came = new Map<number, { seg: RoadSegment; fwd: boolean; from: number }>(), done = new Set<number>();
    for (;;) {
      let u = -1, best = Infinity; for (const [k, c] of cost) if (!done.has(k) && c < best) { best = c; u = k; } if (u < 0) bad(`no way from "${a}" to "${b}"`); if (u === B.index) break; done.add(u);
      for (const s of graph.segments) {
        if (only && !only.has(s.road)) continue; const fwd = s.fromJunction === u, back = s.toJunction === u && s.lanesBack > 0; if ((!fwd && !back) || s.fromJunction === s.toJunction) continue;
        if (u === A.index && s.index === last) continue; const v = fwd ? s.toJunction : s.fromJunction, c = best + s.len + 20; if (v < 0 || c >= (cost.get(v) ?? Infinity)) continue; cost.set(v, c); came.set(v, { seg: s, fwd, from: u });
      }
    }
    const out = []; for (let v = B.index; v !== A.index;) { const c = came.get(v)!; out.push({ seg: c.seg, fwd: c.fwd }); v = c.from; } return out.reverse();
  };
  /** Middle line and widths along a list of nodes, with the junctions rounded off. */
  const trace = (nodes: string[], loop: boolean): CoursePoint[] => {
    const legs: { seg: RoadSegment; fwd: boolean }[] = []; let last = -1; const m = loop ? nodes.length : nodes.length - 1;
    for (let i = 0; i < m; i++) { const r = route(nodes[i], nodes[(i + 1) % nodes.length], last); legs.push(...r); last = r[r.length - 1]?.seg.index ?? -1; }
    const out: CoursePoint[] = [];
    legs.forEach((l, i) => {
      const h = l.seg.halfWidth - margin, line = l.fwd ? l.seg.pts : [...l.seg.pts].reverse(), next = i + 1 < legs.length ? legs[i + 1] : loop ? legs[0] : null;
      line.forEach((p) => out.push({ x: p.x, y: p.y, z: p.z, half: h }));
      if (!next) return; const nl = next.fwd ? next.seg.pts : [...next.seg.pts].reverse(), a = line[line.length - 1], a0 = line[line.length - 2], b = nl[0], b1 = nl[1], h2 = next.seg.halfWidth - margin;
      join(out, a, a.x - a0.x, a.z - a0.z, b, b1.x - b.x, b1.z - b.z, h, h2);
    });
    return tidy(out, loop);
  };
  let pts = trace(via, closed);
  if (closed) pts = rotate(pts, spec.start ?? 60);
  const near = (p: { x: number; z: number }, from = 0) => { let b = from, bd = 1e18; for (let i = from; i < pts.length; i++) { const d = (pts[i].x - p.x) ** 2 + (pts[i].z - p.z) ** 2; if (d < bd) { bd = d; b = i; } } return { i: b, d: Math.sqrt(bd) }; };
  const detour = (d: DetourSpec): { from: number; to: number; points: CoursePoint[] } => {
    let P: CoursePoint[] = d.via ? trace(d.via, false) : (d.points ?? bad(`"${d.id}" needs via or points`)).map((p) => ({ ...p, half: p.half ?? d.half ?? 5 }));
    if (d.via) { // both ends run along the course for a while: cut off what is shared
      const on = (p: CoursePoint) => near(p).d < 3; let a = 0, b = P.length - 1; while (a < b && on(P[a])) a++; while (b > a && on(P[b])) b--; P = P.slice(a, b + 1);
      const f = near(J.get(d.via[0])!.pos), t = near(J.get(d.via[d.via.length - 1])!.pos); let i = f.i, k = t.i;
      // leave a little before the junction and come back a little after it, so the turn is round
      i = Math.max(0, stepBack(pts, i, 16)); k = Math.min(pts.length - 1, stepOn(pts, k, 16)); while (P.length > 2 && Math.hypot(P[0].x - pts[i].x, P[0].z - pts[i].z) < 9) P.shift(); while (P.length > 2 && Math.hypot(P[P.length - 1].x - pts[k].x, P[P.length - 1].z - pts[k].z) < 9) P.pop();
      if (i >= k) bad(`"${d.id}" must leave before it rejoins, and not cross the start line`); return { from: i, to: k, points: P };
    }
    const f = near(P[0]).i, t = near(P[P.length - 1]).i; if (f >= t) bad(`"${d.id}" must leave before it rejoins, and not cross the start line`);
    const inner = P.filter((p) => Math.hypot(p.x - pts[f].x, p.z - pts[f].z) > 6 && Math.hypot(p.x - pts[t].x, p.z - pts[t].z) > 6); return { from: f, to: t, points: inner };
  };
  const c: Course = { id: spec.id, name: spec.name, laps: closed ? spec.laps ?? 3 : 1, closed, points: pts };
  if (spec.shortcuts) c.shortcuts = spec.shortcuts.map((s) => ({ id: s.id, name: s.name, risk: s.risk, kind: s.kind, ...detour(s) }));
  if (spec.routeBreaker) c.routeBreaker = { id: spec.routeBreaker.id, name: spec.routeBreaker.name, setPiece: spec.routeBreaker.setPiece, ...detour(spec.routeBreaker) };
  return c;
}

function viaRoads(g: LaneGraph, roads: string[], closed: boolean, bad: (m: string) => never): string[] {
  const at = (r: string) => { const s = new Set<string>(); for (const q of g.segments) if (q.road === r) for (const j of [q.fromJunction, q.toJunction]) if (j >= 0) s.add(g.junctions[j].node); if (!s.size) bad(`unknown road "${r}"`); return s; };
  const out: string[] = [], n = roads.length;
  if (!closed) { const a = at(roads[0]), info = g.roads.find((r) => r.id === roads[0])!; let b = '', bd = 1e18; for (const k of a) { const j = g.junctions.find((q) => q.node === k)!, d = Math.hypot(j.pos.x - info.start.x, j.pos.z - info.start.z); if (d < bd) { bd = d; b = k; } } out.push(b); }
  for (let i = 0; i < (closed ? n : n - 1); i++) { const a = at(roads[i]), b = at(roads[(i + 1) % n]), hit = [...a].find((k) => b.has(k)); if (!hit) bad(`"${roads[i]}" never meets "${roads[(i + 1) % n]}"`); out.push(hit!); }
  if (!closed) { const a = at(roads[n - 1]), info = g.roads.find((r) => r.id === roads[n - 1])!, from = g.junctions.find((q) => q.node === out[out.length - 1])!; const far = Math.hypot(info.end.x - from.pos.x, info.end.z - from.pos.z) > Math.hypot(info.start.x - from.pos.x, info.start.z - from.pos.z) ? info.end : info.start; let b = '', bd = 1e18; for (const k of a) { const j = g.junctions.find((q) => q.node === k)!, d = Math.hypot(j.pos.x - far.x, j.pos.z - far.z); if (d < bd) { bd = d; b = k; } } if (b !== out[out.length - 1]) out.push(b); }
  return out;
}
/** Round curve across a junction from a (heading along ax, az) to b. */
export function join(out: CoursePoint[], a: V3, ax: number, az: number, b: V3, bx: number, bz: number, h0: number, h1: number): void {
  const la = Math.hypot(ax, az) || 1, lb = Math.hypot(bx, bz) || 1; ax /= la; az /= la; bx /= lb; bz /= lb; const d = Math.hypot(b.x - a.x, b.z - a.z); if (d < 3) return;
  const phi = Math.acos(clamp(ax * bx + az * bz, -1, 1)), k = phi < 0.1 ? d / 3 : ((4 / 3) * Math.tan(phi / 4) * d) / (2 * Math.sin(phi / 2)), n = Math.max(2, Math.round(d / 4));
  for (let i = 1; i < n; i++) { const t = i / n, u = 1 - t, A = u * u * u, B = 3 * u * u * t, C = 3 * u * t * t, D = t * t * t; out.push({ x: A * a.x + B * (a.x + ax * k) + C * (b.x - bx * k) + D * b.x, y: a.y + (b.y - a.y) * t, z: A * a.z + B * (a.z + az * k) + C * (b.z - bz * k) + D * b.z, half: h0 + (h1 - h0) * t }); }
}
/** Drops points that sit on top of each other. */
function tidy(p: CoursePoint[], loop: boolean): CoursePoint[] { const o: CoursePoint[] = []; for (const q of p) { const l = o[o.length - 1]; if (!l || Math.hypot(l.x - q.x, l.z - q.z) > 1) o.push(q); } if (loop && o.length > 2 && Math.hypot(o[0].x - o[o.length - 1].x, o[0].z - o[o.length - 1].z) < 1) o.pop(); return o; }
function rotate(p: CoursePoint[], by: number): CoursePoint[] {
  let i = 0, l = 0; for (; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length], d = Math.hypot(b.x - a.x, b.z - a.z); if (l + d >= by) { const t = (by - l) / d, q = { x: a.x + (b.x - a.x) * t, y: (a.y ?? 0) + ((b.y ?? 0) - (a.y ?? 0)) * t, z: a.z + (b.z - a.z) * t, half: a.half + (b.half - a.half) * t }; return tidy([q, ...p.slice(i + 1), ...p.slice(0, i + 1)], true); } l += d; }
  return p;
}
const stepBack = (p: CoursePoint[], i: number, l: number) => { while (i > 0 && l > 0) { l -= Math.hypot(p[i].x - p[i - 1].x, p[i].z - p[i - 1].z); i--; } return i; };
const stepOn = (p: CoursePoint[], i: number, l: number) => { while (i < p.length - 1 && l > 0) { l -= Math.hypot(p[i + 1].x - p[i].x, p[i + 1].z - p[i].z); i++; } return i; };

/** A course from a ready-made middle line, for example the ones in src/modes/courses.ts: { pts, closed, half, laps, detour }. */
export function courseFromLine(o: { id: string; name: string; pts: readonly V3[]; closed: boolean; half: number; laps: number; detour?: { a0: number; a1: number; pts: readonly V3[]; piece?: string; name?: string } | null }): Course {
  const half = Math.max(3, o.half - 0.6), P = (p: V3): CoursePoint => ({ x: p.x, y: p.y, z: p.z, half }), pts: CoursePoint[] = [], n = o.pts.length, d = o.detour; let s = 0, from = -1, to = -1;
  const cutAt = (at: number, a: V3, b: V3, l: number): number => { const t = clamp((at - s) / (l || 1), 0, 1); pts.push(P({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t })); return pts.length - 1; };
  for (let i = 0; i < n; i++) {
    const a = o.pts[i], b = o.pts[(i + 1) % n], l = !o.closed && i === n - 1 ? 0 : Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z); pts.push(P(a));
    if (d && l > 0) { if (from < 0 && d.a0 < s + l) from = d.a0 - s < 0.5 ? pts.length - 1 : cutAt(d.a0, a, b, l); if (to < 0 && from >= 0 && d.a1 < s + l) to = d.a1 - s < 0.5 ? pts.length - 1 : cutAt(d.a1, a, b, l); }
    s += l;
  }
  const c: Course = { id: o.id, name: o.name, laps: o.closed ? Math.max(1, o.laps) : 1, closed: o.closed, points: tidy(pts, false) };
  if (d && from >= 0 && to > from && c.points.length === pts.length) c.routeBreaker = { id: d.piece ?? 'detour', name: d.name ?? 'Detour', setPiece: d.piece ?? '', from, to, points: d.pts.filter((p) => Math.hypot(p.x - pts[from].x, p.z - pts[from].z) > 4 && Math.hypot(p.x - pts[to].x, p.z - pts[to].z) > 4).map((p) => P(p)) };
  return c;
}
