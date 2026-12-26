/**
 * RUSTWATER beside and above the roads, so that something always rushes past: rows of stacked containers, wagons, pipes and a rack of
 * boats a few metres from the asphalt, things that cross overhead, lit corners, loose stuff on the racing line, a covered alley, a coaster
 * under the loader, lights out on the black water.
 *
 * Everything beside the road is laid out by rule. A plan of what already stands there (colliders, props, shortcuts, jump lines, crash
 * sites, camera moves of the guides) says no wherever something would be in the way, so nothing here needs to be moved when they do.
 */
import { headingOf } from '../../core/math';
import type { V3 } from '../../core/types';
import type { Rng } from '../../core/rng';
import { glow, inPoly, mat, segDist, withMat, type Mat, type P2, type WorldBuilder } from '../builder';
import type { LaneGraph, RoadSegment } from '../lanes';
import { along, lengthOf } from '../roads';
import { put } from './furniture';
import type { Kit } from './kit';
import { Look, Neon, Tube } from './looks';
import { BILLBOARDS, FUSES, rustwaterData } from './rustwater-data';
import { FLOODLIGHT, RW, roadShapes, type Own } from './rustwater-ground';
import { bays, canalPoly, dockPoly, FLOOR, rustwaterSkyways, SEA, SHEDS, SX, Y } from './rustwater-layout';
import { BOX, boxShort, boxTop, boxWall, mixHex } from './rustwater-boxes';
import { hColumn, luminaire, pipe, slat, streak, stripedPost, TONE, toward, type Tone } from './rustwater-kit';
import { flatWagon, LIT, mast, PANE, plating, shipLine, windowRow } from './rustwater-port';
import { ROLLER, SALT } from './rustwater-south';
import { board, PAINTED, PAINTED_LIT, words } from './rustwater-text';

// ================================================================== the plan: what is already there
interface Rect { x0: number; x1: number; z0: number; z1: number }
class Plan {
  private rects: Rect[] = []; private lines: { a: P2; b: P2; w: number }[] = []; private shapes: (Rect & { p: readonly P2[] })[]; private ring: { pts: readonly V3[]; w: number }[];
  constructor(private b: WorldBuilder, own: Own, g: LaneGraph) {
    const near = (x: number, z: number) => x > -930 && x < -380 && z > -260 && z < 760;
    for (const c of b.colliderDefs) {
      if (c.t === 'box') { if (!near(c.x, c.z)) continue; const [x, y, z, w] = c.q, yaw = Math.atan2(2 * (w * y + x * z), 1 - 2 * (y * y + x * x)), s = Math.abs(Math.sin(yaw)), k = Math.abs(Math.cos(yaw)), ex = c.hx * k + c.hz * s, ez = c.hx * s + c.hz * k; if (c.y + Math.max(c.hy, 0.2) > Y + 0.35) this.rects.push({ x0: c.x - ex, x1: c.x + ex, z0: c.z - ez, z1: c.z + ez }); }
      else { const P = c.pts; if (!near(P[0], P[2])) continue; const r = { x0: Infinity, x1: -Infinity, z0: Infinity, z1: -Infinity }; let top = -Infinity; for (let i = 0; i < P.length; i += 3) { r.x0 = Math.min(r.x0, P[i]); r.x1 = Math.max(r.x1, P[i]); r.z0 = Math.min(r.z0, P[i + 2]); r.z1 = Math.max(r.z1, P[i + 2]); top = Math.max(top, P[i + 1]); } if (top > Y + 0.35) this.rects.push(r); }
    }
    this.shapes = roadShapes(own).map((p) => { const X = p.map((q) => q[0]), Z = p.map((q) => q[1]); return { p, x0: Math.min(...X), x1: Math.max(...X), z0: Math.min(...Z), z1: Math.max(...Z) }; });
    this.ring = g.segments.filter((s) => s.district !== 'rustwater' && s.pts.some((p) => near(p.x, p.z))).map((s) => ({ pts: s.pts, w: s.halfWidth }));
    for (const p of b.props) if (near(p.x, p.z)) this.spot(p.x, p.z, 0.9); for (const m of b.models) if (near(m.x, m.z) && /mast|boat|crane/.test(m.name)) this.spot(m.x, m.z, 1.6);
    const path = (pts: readonly { x: number; z: number }[], w: number) => { for (let i = 0; i + 1 < pts.length; i++) this.lines.push({ a: [pts[i].x, pts[i].z], b: [pts[i + 1].x, pts[i + 1].z], w }); };
    for (const r of rustwaterSkyways().roads) { const L = r.path.filter((q): q is Exclude<typeof q, string> => typeof q !== 'string'); path(L, 7.5); }
    for (const s of rustwaterData.sites) { path(s.line, 6); for (const q of s.shots) if (Math.min(q.from.y, q.to.y) < 13) path([q.from, q.to], 3.5); for (const p of s.parked) this.spot(p.x, p.z, 6); for (const p of s.pickups) this.spot(p.at.x, p.at.z, 4); }
    for (const c of [...rustwaterData.collectibles.map((q) => q.pos), ...rustwaterData.landmarks.map((q) => q.at)]) this.spot(c.x, c.z, 5); for (const [x, z] of FUSES) this.spot(x, z, 3); for (const c of BILLBOARDS) this.spot(c.pos.x, c.pos.z, 4);
    // the salt jump from run-up to landing, the dock jump over Spreader Street, where tank 5 rolls
    path([{ x: SALT.x, z: 440 }, { x: SALT.x, z: 700 }], 11); path([{ x: -740, z: 348.5 }, { x: -600, z: 348.5 }], 10); path([ROLLER, { x: -705, z: 446 }], 8); path([{ x: -705, z: 578 }, { x: -520, z: 578 }], 6.5);
    // straight out of every shed you can drive through, on both sides
    for (const q of SHEDS) path([{ x: SX, z: q.z }, { x: -556, z: q.z }], 8.5); path([{ x: -870, z: 410 }, { x: -772, z: 410 }], 8); path([{ x: SX, z: 323.5 }, { x: -556, z: 323.5 }], 7); path([{ x: -720, z: 683 }, { x: -600, z: 683 }], 8);
  }
  spot(x: number, z: number, w: number): void { this.lines.push({ a: [x, z], b: [x, z], w }); }
  add(x: number, z: number, h: number, hl: number, hw: number): void { const s = Math.abs(Math.sin(h)), c = Math.abs(Math.cos(h)); this.rects.push({ x0: x - hl * c - hw * s, x1: x + hl * c + hw * s, z0: z - hl * s - hw * c, z1: z + hl * s + hw * c }); }
  /** Metres to the nearest asphalt, negative on it. */
  road(x: number, z: number): number {
    let d = 99; for (const s of this.shapes) { if (x < s.x0 - 14 || x > s.x1 + 14 || z < s.z0 - 14 || z > s.z1 + 14) continue; if (inPoly(s.p, x, z)) return -1; for (let i = 0, j = s.p.length - 1; i < s.p.length; j = i++) d = Math.min(d, segDist(s.p[j], s.p[i], x, z)); }
    for (const r of this.ring) for (let i = 0; i + 1 < r.pts.length; i++) d = Math.min(d, segDist([r.pts[i].x, r.pts[i].z], [r.pts[i + 1].x, r.pts[i + 1].z], x, z) - r.w); return d;
  }
  /** Is a rectangle free? hl along local X, hw along local Z; room = metres kept from asphalt. */
  free(x: number, z: number, h: number, hl: number, hw: number, room = 3.2, air = 0.5): boolean {
    const c = Math.cos(h), s = Math.sin(h), nx = Math.max(2, Math.ceil(hl / 1.5)), nz = Math.max(1, Math.ceil(hw / 1.5));
    for (let i = -nx; i <= nx; i++) for (let j = -nz; j <= nz; j++) {
      const lx = (i / nx) * hl, lz = (j / nz) * hw, X = x + lx * c + lz * s, Z = z - lx * s + lz * c;
      if (!inPoly(FLOOR, X, Z) || inPoly(canalPoly, X, Z) || inPoly(dockPoly, X, Z) || bays.some((p) => inPoly(p, X, Z)) || !this.b.isClear(X, Z) || Math.abs(this.b.groundY(X, Z) - Y) > 0.1) return false;
      for (const r of this.rects) if (X > r.x0 - air && X < r.x1 + air && Z > r.z0 - air && Z < r.z1 + air) return false; for (const l of this.lines) if (segDist(l.a, l.b, X, Z) < l.w) return false;
      if ((Math.abs(i) === nx || Math.abs(j) === nz) && this.road(X, Z) < room) return false;
    }
    return true;
  }
}

// ================================================================== things in a row. Local frame: X along the road, -Z towards it, y = 0 on the ground
const hash = (a: number, c: number): number => { const v = Math.abs(Math.sin(a * 12.99 + c * 78.23) * 43758.5); return v - Math.floor(v); };
const PITCH = 12.25;
const FRAME = mat(0x585d60, { gloss: 0.32 }), CREAM = mat(0xaaa898, { gloss: 0.35 }), OXIDE = mat(0x74392c, { gloss: 0.3 }), ZINC = mat(0x8b9194, { gloss: 0.45 }), LAGGED = mat(0x9b9e9e, { layer: 35, us: 4, vs: 4, col2: 0x63676a, gloss: 0.45 }), RUSTED = mat(0x5e4a3f, { layer: 11, m: 3, col2: 0x4b3428, gloss: 0.12 });
/** n containers long, one deep, each pile with its own height. The long side towards the road is -Z: only that one carries names and codes. */
function boxRow(b: WorldBuilder, H: readonly number[], seed: number): void {
  const n = H.length, L = BOX.l / 2, W = BOX.w / 2, h = (i: number) => H[i] ?? 0, top = Math.max(...H);
  for (let i = 0; i < n; i++) {
    const X = (i - (n - 1) / 2) * PITCH;
    for (let k = 0; k < H[i]; k++) {
      const c = Math.floor(hash(seed + i * 3.1, k * 7.7) * 97), y = k * BOX.h, j = (hash(seed + i, k + 5) - 0.5) * 0.06, o = { foot: !k, near: k < 3, fine: k < 2 }, e = { foot: !k, near: !k };
      boxWall(b, X - L, W + j, X + L, W + j, y, c, { foot: !k }); boxWall(b, X + L, -W + j, X - L, -W + j, y, c, o); if (h(i + 1) <= k) boxShort(b, X + L, W + j, X + L, -W + j, y, c, { ...e, door: c % 2 === 0 }); if (h(i - 1) <= k) boxShort(b, X - L, -W + j, X - L, W + j, y, c, { ...e, door: c % 2 === 1 });
      if (k === H[i] - 1) boxTop(b, X - L, X + L, -W + j, W + j, y + BOX.h, c);
    }
  }
  b.solid(0, (top * BOX.h) / 2, 0, (n * PITCH) / 2 - 0.15, (top * BOX.h) / 2, W + 0.1, 'metal');
}
/** Big steel pipes, three, two, one, with rusty ends you can look into. */
function pipePile(b: WorldBuilder, seed: number): void {
  const R = 0.72, m = [RUSTED, toward(ZINC, 0x5b4a3c, 0.35), mat(0x4a4c4c, { gloss: 0.35 })][Math.floor(seed * 7) % 3], rows = [[-2 * R, 0, 2 * R], [-R, R], [0]], dark = mat(0x1a1614), rim = mat(mixHex(m.col, 0xa08a78, 0.35), { gloss: 0.2 }), bore = mat(0x0a0908, { gloss: 0.2 });
  // skin only where it shows: what lies against the next pipe is never seen; a dark sheet closes the gaps between the ends. Eighths of a turn, as the lids
  const arc = [[[2, 7], null, [5, 10]], [[3, 7], [5, 9]], [[3, 9]]] as const;
  rows.forEach((zs, k) => zs.forEach((z, i) => { const A = arc[k][i], o = (hash(seed, k * 3 + i) - 0.5) * 0.16, y = R + k * R * 1.67; if (A) pipe(b, { x: -5.8 + o, y, z }, { x: 5.8 + o, y, z }, R, m, { seg: A[1] - A[0], arc: [A[0] / 8, A[1] / 8] }); b.det(() => { for (const s of [-1, 1]) disc(b, o + s * 5.79, y, z, R * 0.99, s, rim, bore); }); }));
  for (const s of [-1, 1]) b.quad({ x: s * 5.6, y: 0.2, z: -s * -2 * R }, { x: s * 5.6, y: 0.2, z: -s * 2 * R }, { x: s * 5.6, y: R * 4.3, z: 0 }, { x: s * 5.6, y: R * 4.3, z: 0 }, dark);
  for (const x of [-4, 4]) { b.box(x, 0, 0, 0.22, 0.14, 5.2, Look.wood); for (const s of [-1, 1]) b.box(x, 0, s * 2.45, 0.16, 1.7, 0.16, FRAME); } b.solid(0, 1.7, 0, 5.9, 1.7, 2.1, 'metal');
}
/** The open end of a pipe, looking along +X or -X: rim in its own colour, black inside. */
function disc(b: WorldBuilder, x: number, y: number, z: number, r: number, side: number, rim: Mat, bore: Mat): void { const n = 8, s = b['sink'](rim.variant), c = b.vert(s, x, y, z, side, 0, 0, 0, 0, bore, 0.4), i0 = s.n; for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; b.vert(s, x, y + Math.cos(a) * r, z + Math.sin(a) * r, side, 0, 0, 0, 0, rim, 0.9); } for (let i = 0; i < n; i++) { const p = i0 + i, q = i0 + ((i + 1) % n); side > 0 ? b.tri(s, c, p, q) : b.tri(s, c, q, p); } }
/** Two storeys of pipework on steel columns, with lagged pipes, a thin one in fire red and a cable tray. */
function rack(b: WorldBuilder, n: number): void {
  const L = (n * PITCH) / 2;
  for (let i = 0; i <= n; i++) { const x = -L + i * PITCH; for (const s of [-1, 1]) { hColumn(b, x, 0, s * 1.3, 6.3, 0.28, FRAME); b.solid(x, 3.1, s * 1.3, 0.2, 3.1, 0.2, 'wall'); } for (const y of [3.7, 6.1]) b.beam(x, y, -1.5, x, y, 1.5, 0.2, FRAME, 0.26); b.det(() => { stripedPost(b, x, -1.3, 0.34, 0.34, 0.05, 1.1, 0.9); if (i < n) b.beam(x, 3.7, 1.3, x + PITCH, 6.1, 1.3, 0.09, FRAME); }); }
  for (const [y, z, r, m] of [[4.15, -0.75, 0.31, LAGGED], [4.02, 0.02, 0.17, OXIDE], [4.0, 0.5, 0.15, ZINC], [6.55, -0.35, 0.36, LAGGED], [6.42, 0.62, 0.24, RUSTED]] as const) pipe(b, { x: -L - 0.6, y, z }, { x: L + 0.6, y, z }, r, m, { seg: r > 0.25 ? 6 : 5, caps: true });
  b.det(() => { for (let x = -L + 6; x < L; x += 12.25) for (const [y, z, r] of [[4.15, -0.75, 0.36], [6.55, -0.35, 0.41]]) pipe(b, { x: x - 0.05, y, z }, { x: x + 0.05, y, z }, r, ZINC, { seg: 6 }); }); b.beam(-L, 3.9, 1.1, L, 3.9, 1.1, 0.34, ZINC, 0.08);
}
/** Boats on a steel shelf, two high. */
function boatRack(b: WorldBuilder, n: number, seed: number, world: (lx: number, ly: number) => { x: number; y: number; z: number }, h: number): void {
  const L = (n * 6) / 2, tint = [0x3c6478, 0x8a4434, 0x4a6b58, 0xa9a79a, 0x2f3f52, 0xb4b6b0];
  for (let i = 0; i <= n; i++) for (const s of [-1, 1]) { const x = -L + i * 6; hColumn(b, x, 0, s * 2.6, 5.2, 0.24, FRAME); b.det(() => b.beam(x, 0.4, -2.6, x, 4.6, 2.6, 0.08, FRAME)); }
  for (const s of [-1, 1]) for (const y of [0.9, 4.7]) b.beam(-L, y, s * 2.6, L, y, s * 2.6, 0.12, FRAME, 0.24);
  for (let i = 0; i < n; i++) for (const y of [1.1, 4.9]) { if (hash(seed + i, y) < 0.2) continue; const p = world(-L + 3 + i * 6, y + 0.7); b.models.push({ name: 'rw_boat', x: p.x, y: p.y, z: p.z, heading: h, pitch: 0, roll: 0, scale: 0.86, tint: tint[Math.floor(hash(seed + i * 2.3, y) * 6)] }); }
  b.solid(0, 2.6, 0, L + 0.2, 2.6, 3, 'metal');
}
const WAGONS = ['tank', 'hopper', 'flat', 'tank', 'hopper'];

/** Loose stuff across the mouth of a gap: drive through it. */
const SMASH = [['crate', 'crate', 'crate', 'pallet'], ['barrel', 'barrel', 'pallet', 'barrel'], ['pallet', 'crate', 'crate', 'pallet'], ['cone', 'cone', 'barrier', 'cone'], ['tyre_stack', 'crate', 'tyre_stack'], ['pallet', 'pallet', 'barrel', 'crate']];

type RowKind = 'boxes' | 'wagons' | 'pipes' | 'rack' | 'boats';
/** What suits which road, right side then left side in the direction the road is drawn. */
const STYLE: Record<string, RowKind[]> = { slipway: ['boats', 'boxes', 'boats', 'pipes'], haddock: ['boxes', 'boats', 'boxes', 'pipes'], spreader_s: ['boxes', 'rack', 'pipes', 'boxes'], flashpoint: ['boxes', 'rack', 'boxes', 'wagons'], demurrage: ['boxes', 'wagons', 'boxes'], bilge: ['boxes', 'wagons', 'pipes', 'boxes'], customs: ['boxes', 'boxes', 'rack', 'boxes', 'pipes'] };
/** Here the black water or the lock should be seen from the road: rectangles without rows. */
const VIEW: Rect[] = [{ x0: -920, x1: -884, z0: -240, z1: 720 }, { x0: -578, x1: -556, z0: 160, z1: 240 }, { x0: -600, x1: -400, z0: 664, z1: 700 }];

function rows(b: WorldBuilder, own: Own, P: Plan): number {
  let count = 0, smash = 0;
  own.segments.forEach((s: RoadSegment, si) => { for (const side of [1, -1] as const) {
    const L = lengthOf(s.pts), style = STYLE[s.road] ?? ['boxes']; let q = 1, k = si * 2 + (side > 0 ? 0 : 1);
    while (q < L - 6) {
      const u = hash(si * 5.3 + side, q), kind = style[k % style.length], big = kind === 'boats' ? 6 : kind === 'wagons' ? 14.6 : PITCH, deep = kind === 'boats' ? 3.1 : kind === 'pipes' ? 2.5 : kind === 'wagons' ? 1.5 : kind === 'rack' ? 1.6 : 1.3;
      let done = 0; for (let n = kind === 'pipes' ? 1 : kind === 'boats' ? 4 : kind === 'wagons' ? 2 : 2 + Math.floor(u * 3); n > 0 && !done; n--) {
        const len = n * big; if (q + len > L - 1) continue; const A = along(s.pts, q).p, B = along(s.pts, q + len).p, M = along(s.pts, q + len / 2), dx = B.x - A.x, dz = B.z - A.z, l = Math.hypot(dx, dz) || 1, nx = (-dz / l) * side, nz = (dx / l) * side, off = s.halfWidth + 4.5 + deep, x = M.p.x + nx * off, z = M.p.z + nz * off, h = headingOf(-nx, -nz);
        if (VIEW.some((v) => x > v.x0 && x < v.x1 && z > v.z0 && z < v.z1) || !P.free(x, z, h, len / 2, deep)) continue;
        b.chunkAt(x, z); const at = (lx: number, ly: number, lz = 0) => ({ x: x + Math.cos(h) * lx + Math.sin(h) * lz, y: Y + ly, z: z - Math.sin(h) * lx + Math.cos(h) * lz });
        b.at(x, Y, z, h, () => {
          if (kind === 'boxes') { const H = Array.from({ length: n }, (_, i) => 2 + Math.floor(hash(k + i * 1.7, q + si) * 2.99)); boxRow(b, H, k * 13 + q); } else if (kind === 'pipes') pipePile(b, u); else if (kind === 'rack') rack(b, n); else if (kind === 'boats') boatRack(b, n, k + q, at, h);
          else { const rail = mat(0x86888a, { gloss: 0.65, variant: 'road' }); for (const e of [-1, 1]) b.box(0, 0, e * 0.78, len + 3, 0.05, 0.13, rail); }
          // a lamp on the wall and its pool on the ground in front of it, by turns warm and cold
          const cold = (k + count) % 3 === 0, y = kind === 'pipes' ? 3.9 : kind === 'wagons' ? 0 : 4.6; if (y) { if (kind === 'pipes') { b.box(0, y - 0.3, 0, 0.1, 1.2, 0.1, FRAME); b.beam(0, y + 0.86, 0, 0, y + 0.86, -0.75, 0.08, FRAME); } luminaire(b, 0, kind === 'pipes' ? y + 0.82 : y + 0.24, kind === 'pipes' ? -0.75 : kind === 'boats' ? -2.86 : -deep - 0.2, 1.3, 0.34, cold ? 'cold' : 'sodium', { face: true }); b.lamp({ x: 0, y, z: -deep - 2.4, color: cold ? FLOODLIGHT : TONE.sodium, intensity: s.halfWidth < 9 ? 0.75 : 1.3, radius: 17, halo: 1.3 }); }
          if (len > 30) for (const e of [-1, 1]) b.lamp({ x: e * len * 0.36, y: 5, z: -deep - 1.5, color: cold ? FLOODLIGHT : TONE.sodium, intensity: s.halfWidth < 9 ? 0.45 : 0.8, radius: 15, halo: 0 });
        });
        if (kind === 'wagons') for (let i = 0; i < n; i++) { const p = at((i - (n - 1) / 2) * 14.6, 0); const t = WAGONS[(k + i) % WAGONS.length]; if (t === 'flat') { flatWagon(b, p.x, p.z, h); b.at(p.x, Y, p.z, h, () => b.solid(0, 1.7, 0, 6.9, 1.7, 1.45, 'metal')); } else put(b, `wagon_${t}`, p.x, p.z, h, { y: p.y, tint: [0x6e3a2c, 0x5d6266, 0x7d6a4c, 0x3f5260][(k * 3 + i) % 4] }); }
        P.add(x, z, h, len / 2, deep); done = len; count++;
      }
      if (!done) { q += 5; k += u > 0.6 ? 1 : 0; continue; } q += done; k++;
      // the gap to the next one: wide enough for a car, usually with something in it
      const w = 11.5, G = along(s.pts, Math.min(L - 1, q + w / 2)), off = s.halfWidth + 5.2, gx = G.p.x - G.d.z * side * off, gz = G.p.z + G.d.x * side * off, gh = headingOf(G.d.z * side, -G.d.x * side);
      if (q + w < L && smash < 34 && hash(k, si) < 0.8 && P.free(gx, gz, gh, 3.4, 0.5, 2.4, 0.2)) { const set = SMASH[(k * 5 + si) % SMASH.length]; set.forEach((t, i) => { const e = (i - (set.length - 1) / 2) * 1.75; put(b, t, gx + Math.cos(gh) * e, gz - Math.sin(gh) * e, gh + (hash(k, i) - 0.5) * 0.7); }); smash++; } q += w;
    }
  } });
  return count;
}

// ================================================================== over the road
type Over = 'pipes' | 'gallery' | 'arch' | 'gantry';
/** Local frame: X across the road, Z along it. half = asphalt half width. legs: 0 both, 1 only at +X, -1 only at -X, 2 none (it rests on what stands there). */
function crossing(b: WorldBuilder, kit: Kit, x: number, z: number, h: number, half: number, kind: Over, text: string, warm: boolean, legs = 0, base = Y): void {
  b.chunkAt(x, z); const S = half + 3.7, tone: Tone = warm ? 'sodium' : 'cold', pool = TONE[tone], sides = ([-1, 1] as const).filter((s) => legs === 0 || legs === s);
  if (kind === 'gantry') { b.model('rw_rtg', x, Y, z, h); b.at(x, Y, z, h, () => { for (const s of [-1, 1]) { for (const q of [-4, 4]) b.solid(s * 15.2, 4, q, 0.7, 4, 0.9, 'wall'); b.lamp({ x: s * 8, y: 17, z: 0, color: FLOODLIGHT, intensity: 1.2, radius: 24, halo: 2.2 }); } b.lamp({ x: 0, y: 24.4, z: 0, color: Neon.red, intensity: 0.05, radius: 1, halo: 4, mode: 'blink' }); }); return; }
  b.at(x, base, z, h, () => {
    if (kind === 'arch') { // two piles of three, and three more laid across on steel beams
      for (const s of sides) b.at(s * (S + 1.3), 0, 0, Math.PI / 2, () => boxRow(b, [3], x + s)); const y = 3 * BOX.h + 0.7; for (const q of [-0.9, 0.9]) b.box(0, y - 0.7, q, 2 * S + 5.4, 0.66, 0.36, FRAME, { bottom: true });
      b.at(0, y, 0, 0, () => { for (let i = -1; i <= 1; i++) { const c = Math.floor(hash(x, i) * 90), X = i * 12.1, L = BOX.l / 2, W = BOX.w / 2, H = BOX.h - 0.05, o = { near: true, ao: 0.8 }; boxWall(b, X - L, W, X + L, W, 0, c, o); boxWall(b, X + L, -W, X - L, -W, 0, c, o); boxTop(b, X - L, X + L, -W, W, H, c); b.quad({ x: X - L, y: 0, z: -W }, { x: X + L, y: 0, z: -W }, { x: X + L, y: 0, z: W }, { x: X - L, y: 0, z: W }, UNDER, 0, 0, 3, 0.6, 0.45, 0.45); if (i) boxShort(b, X + i * L, i * W, X + i * L, -i * W, 0, c, { ...o, door: true }); } b.solid(0, 1.3, 0, 18.1, 1.3, 1.25, 'metal'); });
      for (const s of [-1, 1]) if (text) board(b, text, 0, y + BOX.h, s * 1.05, s < 0 ? 0 : Math.PI, 1.35, warm ? 'navy' : 'slate', { lamps: 3 });
    } else {
      const y = kind === 'pipes' ? 7.3 : legs ? 9.8 : 7.8, W = kind === 'pipes' ? 1.5 : 1.7;
      for (const s of sides) { for (const q of [-1, 1]) { const y0 = Y - base, h = y + base - Y; b.solid(s * S, y0 + h / 2, q * W, 0.25, h / 2, 0.25, 'wall'); hColumn(b, s * S, y0, q * W, h, 0.44, FRAME); b.det(() => { b.box(s * S, y0, q * W, 0.8, 0.35, 0.8, RW.quay, { aoBase: 0.5 }); stripedPost(b, s * S, q * W, 0.5, 0.5, y0 + 0.35, y0 + 1.5, 1.1); }); } b.det(() => { for (let k = 0; k < 3; k++) b.beam(s * S, 0.6 + k * 2.3, k % 2 ? W : -W, s * S, 2.9 + k * 2.3, k % 2 ? -W : W, 0.1, FRAME); }); b.beam(s * S, y, -W - 0.4, s * S, y, W + 0.4, 0.3, FRAME, 0.42, true); }
      const X = S + 1.4;
      if (kind === 'pipes') { // a truss carries them: two chords, diagonals, pipes inside
        for (const [q, up, r, m] of [[-0.95, 0.62, 0.36, LAGGED], [0, 0.46, 0.2, OXIDE], [0.9, 0.62, 0.38, RUSTED], [-0.2, 1.22, 0.2, ZINC]] as const) pipe(b, { x: -X, y: y + up, z: q }, { x: X, y: y + up, z: q }, r, m, { seg: r > 0.3 ? 6 : 5, caps: true }); for (const s of sides) for (const [q, r, m] of [[-0.95, 0.36, LAGGED], [0.9, 0.38, RUSTED]] as const) pipe(b, { x: s * X, y: 0, z: q }, { x: s * X, y: y + 0.95, z: q }, r, m, { seg: 6 }); b.solid(0, y + 0.8, 0, X, 0.7, 1.5, 'metal');
        for (const s of [-1, 1]) for (const up of [0.12, 1.72]) b.beam(-X, y + up, s * 1.45, X, y + up, s * 1.45, 0.14, FRAME, 0.2); b.det(() => { const n = Math.round(X / 2); for (let i = -n; i < n; i++) for (const s of [-1, 1]) slat(b, (i * X) / n, y + (i & 1 ? 1.72 : 0.12), ((i + 1) * X) / n, y + (i & 1 ? 0.12 : 1.72), s * 1.5, 0.1, FRAME, s); });
        if (text) for (const s of [-1, 1]) board(b, text, 0, y + 0.02, s * 1.62, s < 0 ? 0 : Math.PI, 1.15, warm ? 'navy' : 'white', { lamps: 3, deep: 0.1 });
      } else { // an enclosed conveyor: ribbed sheets, a few windows, the name painted on
        const hgt = 2.7, skin = warm ? RW.teal : GREYSHED, ext = 2 * X + (legs ? 4 : 0); b.box(0, y + 0.2, 0, ext, hgt, 2 * W, skin, { bottom: true, top: RW.steel }); b.solid(0, y + 1.5, 0, X, 1.4, W, 'metal'); for (const s of [-1, 1]) { b.beam(-ext / 2, y + 0.16, s * W, ext / 2, y + 0.16, s * W, 0.24, FRAME, 0.34); b.det(() => b.box(0, y + 0.2 + hgt, s * W, ext, 0.1, 0.3, ZINC)); }
        const tw = text.length * 1.0; for (const s of [0, Math.PI]) b.at(0, 0, 0, s, () => { for (const k of [-1, 1]) { const a = k * (tw / 2 + 1.1), e = k * (ext / 2 - 0.6); if (Math.abs(e) - Math.abs(a) > 1.4) windowRow(b, Math.max(a, e), Math.min(a, e), y + 1.35, -W, 1.1, 0.66, 3.1, x + k, 0.7); } words(b, text, 0, y + 0.92, -W - 0.03, 0, 1.3, PAINTED_LIT, { stretch: 1.3 }); b.det(() => { for (const [k, w, l] of [[-0.42, 0.4, 2.2], [-0.2, 0.26, 1.5], [0.13, 0.34, 2], [0.38, 0.3, 1.7]]) streak(b, k * ext, y + 2.88, -W, 0, w, l, skin, 0x6a4430, 0.55); }); for (const k of [-0.3, 0.3]) luminaire(b, k * tw, y + 3.2, -W - 0.7, 0.9, 0.24, tone); });
      }
      for (const q of [-0.5, 0.5]) luminaire(b, q * half * 1.1, y + 0.02, 0, 1.5, 0.4, tone);
    }
    // light on the road below: what crosses overhead also shows you the lanes
    for (const q of [-0.55, 0.55]) b.lamp({ x: q * half, y: 6.6, z: 0, color: pool, intensity: 0.6, radius: 17, halo: 0 });
  });
}
const UNDER = mat(0x4b463f, { layer: 11, m: 2.44, col2: 0x4a3426, gloss: 0.1 }), GREYSHED = mat(0x8b9091, { layer: 11, m: 4, col2: 0x72513b, gloss: 0.3 });
/** road, metres from its first node to the place, what, sign, warm light?, legs */
const OVER: [string, number, number, Over, string, boolean, number?][] = [
  ['spreader', SX, -161, 'gallery', 'THIS WAY UP', false, 2], ['spreader', SX, -56, 'gallery', 'MIND THE FORKS', true, 2], ['spreader', SX, 24, 'pipes', 'NO HOT WORK', true], ['spreader', SX, 78, 'arch', '', false],
  ['demurrage', -790, -8, 'pipes', 'HURRY SLOWLY', true], ['demurrage', -660, -8, 'gallery', 'LATE FEES APPLY', false],
  ['bilge', -808, 100, 'gallery', 'DO NOT DRINK', false], ['bilge', -652, 100, 'gallery', 'SOUP THIS WAY', true],
  ['customs', -559, -88, 'gantry', '', false], ['customs', -548, 142, 'gallery', 'DECLARE SOUP', false], ['customs', -548, 262, 'pipes', 'WET BOTH SIDES', true], ['customs', -548, 372, 'arch', 'STILL LOST', false],
  ['coldstorage', -664, -210, 'pipes', 'BRING A COAT', false], ['ballastrow', -800, 300, 'pipes', 'HEAVY STUFF', false], ['ballastrow', -586, 300, 'gallery', 'NEARLY A SHIP', true],
  ['spreader_s', -700, 404, 'arch', '', true], ['spreader_s', -700, 516, 'pipes', 'SMELLS FINE', true], ['spreader_s', -700, 596, 'gallery', 'SALT IN TRANSIT', false],
  ['longquay_s', -872, 497, 'gallery', 'MOSTLY DUST', true], ['longquay_s', -872, 566, 'gantry', '', false],
  ['flashpoint', -806, 440, 'gallery', 'SMOKE ELSEWHERE', false, 2], ['flashpoint', -492, 446, 'pipes', 'TROUBLE AHEAD', true],
  ['haddock', -806, 650, 'pipes', 'GRIT ALL YEAR', false], ['haddock', -574, 652, 'gallery', 'FISH ABOVE', true], ['haddock', -468, 652, 'arch', '', false], ['slipway', -537, 552, 'pipes', 'BOATS ASLEEP', true],
];
function overheads(b: WorldBuilder, kit: Kit, own: Own, P: Plan): string[] {
  const skipped: string[] = []; for (const [road, ax, az, kind, text, warm, legs] of OVER) {
    let best = 1e9, px = 0, pz = 0, dx = 0, dz = 0, half = 10; for (const s of own.segments) { if (s.road !== road) continue; const L = lengthOf(s.pts); for (let q = 0; q <= L; q += 2) { const { p, d } = along(s.pts, q), e = Math.hypot(p.x - ax, p.z - az); if (e < best) { best = e; px = p.x; pz = p.z; dx = d.x; dz = d.z; half = s.halfWidth; } } }
    // legs must find room: slide along the road until they do
    const h = headingOf(dx, dz), S = kind === 'gantry' ? 15.2 : half + 3.7, ok = (x: number, z: number): boolean => legs === 2 || [-1, 1].every((s) => P.free(x + Math.cos(h) * s * (kind === 'arch' ? S + 1.3 : S), z - Math.sin(h) * s * (kind === 'arch' ? S + 1.3 : S), h, kind === 'arch' ? 1.4 : 0.8, kind === 'arch' ? 6.1 : kind === 'gantry' ? 5 : 2.1, 1.6, 0.25));
    let off = 0; for (let i = 0; i < 19; i++) { off = (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 3; if (ok(px + dx * off, pz + dz * off)) break; off = NaN; } if (Number.isNaN(off)) { skipped.push(`${road} ${ax},${az} ${kind}`); continue; }
    const x = px + dx * off, z = pz + dz * off; crossing(b, kit, x, z, h, half, kind, text, warm, legs); if (legs !== 2) for (const s of [-1, 1]) P.add(x + Math.cos(h) * s * S, z - Math.sin(h) * s * S, h, 2.6, kind === 'arch' ? 6.2 : kind === 'gantry' ? 5 : 2.2);
  }
  return skipped;
}

// ================================================================== corners
/** Every crossing gets a tall warm light on one corner, a pile of something on another, and loose things on the inside line of all of them. */
function corners(b: WorldBuilder, own: Own, P: Plan): void {
  own.junctions.forEach((j, ji) => {
    if (j.arms.length < 2) return; b.lamp({ x: j.pos.x, y: 9, z: j.pos.z, color: TONE.sodium, intensity: 0.42, radius: 36, halo: 0 }); let lit = 0, smash = 0;
    j.arms.forEach((A, i) => { for (let k = i + 1; k < j.arms.length; k++) {
      const B = j.arms[k], dot = A.dir.x * B.dir.x + A.dir.z * B.dir.z; if (Math.abs(dot) > 0.45) continue; const at = (m: number): P2 => { let q = 9; for (; q < 34; q += 0.5) if (P.road(j.pos.x + (A.dir.x + B.dir.x) * q, j.pos.z + (A.dir.z + B.dir.z) * q) > m) break; return [j.pos.x + (A.dir.x + B.dir.x) * q, j.pos.z + (A.dir.z + B.dir.z) * q]; };
      const a = at(1.3), h = headingOf(-A.dir.x - B.dir.x, -A.dir.z - B.dir.z); if (smash < 2 && P.free(a[0], a[1], h, 2.4, 0.4, 0.9, 0.2)) { const set = [['barrel', 'cone', 'barrel', 'cone'], ['crate', 'pallet', 'crate'], ['cone', 'cone', 'cone', 'cone'], ['tyre_stack', 'barrel', 'tyre_stack']][(ji + i) % 4]; set.forEach((t, n) => { const e = (n - (set.length - 1) / 2) * 1.4; put(b, t, a[0] + Math.cos(h) * e, a[1] - Math.sin(h) * e, h); }); smash++; }
      if (lit < 1) { const m = at(5.5); if (P.free(m[0], m[1], 0, 0.7, 0.7, 4)) { mast(b, m[0], m[1], { h: 15, color: TONE.sodium, k: 0.55 }); P.add(m[0], m[1], 0, 1, 1); lit++; continue; } }
      const c = at(9), hh = headingOf(-A.dir.x, -A.dir.z) + Math.PI / 2; for (const q of [hh, hh + Math.PI / 2]) if (P.free(c[0], c[1], q, 6.1, 1.3, 5)) { b.chunkAt(c[0], c[1]); b.at(c[0], Y, c[1], q, () => { boxRow(b, [2 + ((ji + i) % 2)], ji * 7 + i); }); P.add(c[0], c[1], q, 6.1, 1.3); break; }
    } });
  });
}

// ================================================================== the covered alley, the coaster, lights on the water
/** From Spreader Street South to Slipway Lane under a roof of containers. */
function alley(b: WorldBuilder, kit: Kit): void {
  const z = 578, n = 9, x0 = -673 + 6.1; for (const s of [-1, 1]) for (const [a, m] of [[0, 4], [5, 4]] as const) { const x = x0 + (a + (m - 1) / 2) * PITCH; b.chunkAt(x, z); b.at(x, Y, z + s * 6, 0, () => boxRow(b, Array(m).fill(2), 300 + a + s)); }
  const y = Y + 2 * BOX.h; for (let i = 0; i < n * 5; i++) { if (i % 5 > 2 || (i > 20 && i < 25)) continue; const x = x0 - 6.1 + 1.3 + i * 2.46, c = 40 + i * 7, L = 7.2, W = BOX.w / 2, H = BOX.h - 0.05; b.chunkAt(x, z); b.at(x, y, z, Math.PI / 2, () => { if (i % 5 === 2) boxWall(b, -L, W, L, W, 0, c); if (i % 5 === 0) boxWall(b, L, -W, -L, -W, 0, c); boxShort(b, L, W, L, -W, 0, c, { near: true, door: i % 2 === 0 }); boxShort(b, -L, -W, -L, W, 0, c, { near: true, door: i % 2 === 1 }); boxTop(b, -L, L, -W, W, H, c); b.quad({ x: -L, y: 0, z: -W }, { x: L, y: 0, z: -W }, { x: L, y: 0, z: W }, { x: -L, y: 0, z: W }, UNDER, 0, 0, 3, 0.6, 0.55, 0.55); }); }
  for (const [a, m] of [[0, 4], [5, 4]] as const) b.solid(x0 + (a + (m - 1) / 2) * PITCH, y + 1.3, z, (m * PITCH) / 2, 1.3, 7.2, 'metal');
  for (let i = 0; i < 9; i++) { const x = x0 + i * PITCH, cold = i % 2; b.chunkAt(x, z); if (i !== 4) { b.at(x - 2.5, y - 0.02, z, Math.PI / 2, () => luminaire(b, 0, 0, 0, 1.5, 0.34, cold ? 'cold' : 'sodium')); b.chunkAt(x, z); } b.lamp({ x, y: 5.5, z, color: cold ? FLOODLIGHT : TONE.sodium, intensity: 0.5, radius: 15, halo: 0 }); if (i % 2) put(b, i % 4 === 1 ? 'crate' : 'pallet', x, z + (i % 4 === 1 ? 2.6 : -2.6), i); }
  for (const s of [-1, 1]) board(b, 'NOT A SHORTCUT', x0 + 4 * PITCH + s * (4.5 * PITCH + 0.2), y + BOX.h, z, s < 0 ? Math.PI / 2 : -Math.PI / 2, 1.1, 'white', { lamps: 3 });
}
/** Seventy metres of coaster under the loader on Long Quay South. */
function coaster(b: WorldBuilder, kit: Kit): void {
  b.chunkAt(-906, 497); b.at(-905.6, 0, 497, Math.PI / 2, () => { // bow to the north
    const F = shipLine(-34, 34, -6, 6, 15), top = 3.6, red = plating(0x6b3329, 0.25), hull = plating(0x3f5a55); b.extrude(F, SEA - 1.5, SEA + 1.3, red, { top: null }); b.extrude(F, SEA + 1.3, top, hull, { top: RW.steel }); b.solidPoly(F, SEA - 2, top, 'metal');
    for (const x of [-12, 1, 14]) { b.box(x, top, 0, 11, 1.4, 8.6, OXIDE, { bevel: 0.15 }); b.det(() => { for (let k = -2; k <= 2; k++) b.box(x + k * 2.4, top + 1.4, 0, 0.2, 0.14, 8.6, OXIDE); }); }
    const white = plating(0xb4b4ac); b.box(-26.5, top, 0, 11, 6.4, 9.6, white, { bevel: 0.12, solid: 'metal' }); b.box(-25.6, top + 6.4, 0, 8, 2.8, 8.4, white, { bevel: 0.12 }); for (const y of [1.2, 4]) for (const a of [0, Math.PI]) b.at(-26.5, 0, 0, a, () => windowRow(b, 5, -5, top + y, -4.8, 0.6, 0.7, 1.9, y + a, 0.5)); for (const a of [0, Math.PI]) b.at(-25.6, 0, 0, a, () => windowRow(b, 3.6, -3.6, top + 7.7, -4.2, 1, 0.95, 1.3, a, 0.2)); b.at(-21.6, 0, 0, -Math.PI / 2, () => windowRow(b, 3.9, -3.9, top + 7.7, 0, 1.1, 0.95, 1.35, 7, 0.2)); b.cyl(-29, top + 6.4, 0, 1.2, 4.4, mat(0x2f3f4c, { gloss: 0.3 }), { seg: 10 }); b.beam(27, top, 0, 27, top + 8, 0, 0.22, white); b.beam(-24, top + 9.2, 0, -24, top + 14, 0, 0.18, white);
    words(b, 'LOW EXPECTATIONS', 4, 1.1, 6.03, Math.PI, 1.6, PAINTED, { stretch: 1.25 }); b.at(0, 0, 6, Math.PI, () => { for (const [x, w, l] of [[-15, 0.4, 3.4], [-6, 0.3, 2.4], [6, 0.5, 4], [15, 0.3, 2.6]]) streak(b, x, top - 0.1, 0, 0, w, l, hull, 0x7a4a2c, 0.6); });
    for (const x of [-18, -5, 8, 21]) b.lamp({ x, y: top + 3, z: 6, color: x % 2 ? TONE.sodium : FLOODLIGHT, intensity: 1.5, radius: 14, halo: 1.8 }); b.lamp({ x: 27, y: top + 8.2, z: 0, color: Neon.white, intensity: 0.3, radius: 4, halo: 2.4 }); b.lamp({ x: -24, y: top + 14.2, z: 0, color: Neon.red, intensity: 0.05, radius: 1, halo: 3, mode: 'blink' });
  });
}
/** Mooring posts out in the channel, each with a strong little light. The water mirrors them as long streaks towards whoever looks. */
const POSTS: [number, number, number][] = [[-901, 92, 2], [-899, 342, 0], [-908, 368, 2], [-900, 398, 1], [-909, 424, 0], [-900, 448, 2], [-900, 592, 1], [-908, 612, 0], [-899, 632, 2], [-932, 96, 0], [-958, 122, 1], [-926, 150, 2], [-978, 176, 0], [-938, 204, 1], [-966, 236, 2], [-930, 262, 0], [-986, 288, 1], [-944, 316, 2], [-928, 350, 1], [-972, 372, 0], [-936, 404, 2], [-960, 436, 1], [-942, 548, 0], [-928, 578, 2], [-970, 606, 1], [-934, 636, 0], [-958, 672, 2], [-860, 200, 1], [-818, 182, 0], [-800, 219, 2], [-604, 186, 1], [-604, 214, 0], [-624, 770, 1], [-590, 786, 0], [-548, 778, 2], [-500, 766, 1], [-464, 748, 0], [-690, 726, 2], [-814, 730, 1], [-862, 748, 0]];
const POST = withMat(Look.wood, { col: 0x4f463b, col2: 0x463f35 }), WARMTOP = glow(0xffb469, 0.7);
function posts(b: WorldBuilder): void {
  const tone = [TONE.sodium, Neon.green, FLOODLIGHT]; for (const [x, z, c] of POSTS) { b.chunkAt(x, z); b.until(220, () => b.cyl(x, -3, z, 0.5, 3.9, POST, { seg: 5, r2: 0.38 })); b.cyl(x, 0.9, z, 0.09, 0.32, [WARMTOP, RW.green, RW.flood][c], { seg: 4, cap: false }); b.lamp({ x, y: 1.6, z, color: tone[c], intensity: 2.8, radius: 10, halo: 1.5 }); }
}
/** The two roads that come down from the hills go through a gate with our name on it. The ground slopes there, so they are placed by hand. */
function gates(b: WorldBuilder, kit: Kit, own: Own): void {
  for (const [road, ax, az, text, warm] of [['coldstorage', -524, -272, 'PORT OF RUSTWATER', true], ['riverroad', SX, -262, 'PORT OF RUSTWATER', false]] as const) {
    let best = 1e9, o = { x: 0, y: 0, z: 0, h: 0, w: 10 }; for (const s of own.segments) if (s.road === road) for (let q = 0, L = lengthOf(s.pts); q <= L; q += 2) { const { p, d } = along(s.pts, q), e = Math.hypot(p.x - ax, p.z - az); if (e < best) { best = e; o = { x: p.x, y: p.y, z: p.z, h: headingOf(d.x, d.z), w: s.halfWidth }; } }
    crossing(b, kit, o.x, o.z, o.h, o.w, 'gallery', text, warm, 0, o.y); for (const k of [-1, 1]) for (const f of [-30, 0, 30]) b.lamp({ x: o.x + Math.cos(o.h) * k * 24 - Math.sin(o.h) * f, y: o.y + 9, z: o.z - Math.sin(o.h) * k * 24 - Math.cos(o.h) * f, color: (f === 0) === warm ? TONE.sodium : FLOODLIGHT, intensity: 0.7, radius: 24, halo: 0 });
  }
}
/** The yards are lit from the masts, weakly but everywhere: black asphalt next to grey concrete is what makes the road readable. */
function pools(b: WorldBuilder): void {
  for (let x = -880, i = 0; x < -430; x += 38, i++) for (let z = -205, k = 0; z < 700; z += 38, k++) { if (!inPoly(FLOOR, x, z) || inPoly(canalPoly, x, z)) continue; const warm = hash(i, k) < 0.55; b.lamp({ x: x + (k % 2) * 19, y: 12, z, color: warm ? TONE.sodium : FLOODLIGHT, intensity: warm ? 0.42 : 0.34, radius: 34, halo: 0 }); }
}

/** Everything in this file. Call it when the rest of the district stands. Returns what found no room, for the tests. */
export function streetside(b: WorldBuilder, kit: Kit, own: Own, g: LaneGraph, _r: Rng): { rows: number; skipped: string[] } {
  alley(b, kit); const P = new Plan(b, own, g), skipped = overheads(b, kit, own, P); corners(b, own, P); const n = rows(b, own, P); coaster(b, kit); gates(b, kit, own); posts(b); pools(b); return { rows: n, skipped };
}
