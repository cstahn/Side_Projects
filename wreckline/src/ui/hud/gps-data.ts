/**
 * What the maps know about the city, as plain lines and outlines: made once, in a few milliseconds, instead of a baked picture of 6 MB. No page needed, so tests can read it.
 *   gpsOf(world)   streets (their middle, crossing to crossing), dirt tracks, the sea and the lake as outlines, the bowl of the arena
 */
import type { IWorld } from '../../core/contracts';
import type { Lane, V3 } from '../../core/types';
import { thin } from '../../modes/path';
import { openSea } from '../../world/horizon';
import { T0, type Terrain } from '../../world/terrain';
import { SEA_Y } from '../../world/districts/plan';
import { BOWL } from '../../world/districts/redrock-roads';
import type { LaneGraph, RoadSegment } from '../../world/lanes';

export const enum Way { small, big, dirt }
/** Lines one after the other in one list. Line i has the points at[i] .. at[i + 1], x and z in turn. box = least x, most x, least z, most z of each. */
export interface Lines { n: number; at: Uint16Array; pts: Float32Array; kind: Uint8Array; box: Float32Array }
export interface GpsData { roads: Lines; /** Closed outlines. The inside is water; one inside another is land again. */ water: Lines; /** The floor of the arena, when this world has one. */ bowl: { x: number; z: number; rx: number; rz: number } | null }

interface Made { graph?: LaneGraph; skyway?: { segments?: RoadSegment[]; lanes: Lane[] }; terrain?: Terrain & { seaCells?: Uint8Array | null }; horizon?: object }
const BIG = /write-off|motorway|highway|ring road/i;

function pack(L: { p: number[]; k: Way }[]): Lines {
  const n = L.length, at = new Uint16Array(n + 1), kind = new Uint8Array(n), box = new Float32Array(n * 4); let c = 0; L.forEach((l, i) => { at[i] = c; c += l.p.length >> 1; kind[i] = l.k; }); at[n] = c; const pts = new Float32Array(c * 2); L.forEach((l, i) => pts.set(l.p, at[i] * 2));
  L.forEach((l, i) => { let a = 1e9, b = -1e9, d = 1e9, e = -1e9; for (let k = 0; k < l.p.length; k += 2) { a = Math.min(a, l.p[k]); b = Math.max(b, l.p[k]); d = Math.min(d, l.p[k + 1]); e = Math.max(e, l.p[k + 1]); } box.set([a, b, d, e], i * 4); }); return { n, at, pts, kind, box };
}
const flat = (pts: readonly V3[]): number[] => pts.flatMap((p) => [p.x, p.z]);
/** The roads of the ring have names of their own ("Tollgate Straight"), so the width says it as well. */
const isBig = (s: RoadSegment): boolean => BIG.test(s.name) || s.halfWidth * 2 >= 25;

function roadsOf(w: IWorld & Made): Lines {
  const L: { p: number[]; k: Way }[] = [], g = w.graph, wild = (id: string): boolean => id.startsWith('wild-');
  if (g?.segments) for (const s of g.segments) { const p = flat(s.full); for (const [j, i] of [[s.fromJunction, 0], [s.toJunction, p.length - 2]] as const) { const q = j >= 0 ? g.junctions[j]?.pos : null; if (q && dist(q.x - p[i], q.z - p[i + 1]) > 0.5) p.splice(i ? p.length : 0, 0, q.x, q.z); } /* every street reaches the middle of its crossing: no gaps */ L.push({ p: thin(p, 0.8), k: isBig(s) ? Way.big : Way.small }); }
  else { const name = new Map(w.roads.map((r) => [r.id, r.name])); for (const l of w.lanes) if (l.pts.length > 1) L.push({ p: thin(flat(l.pts), 0.8), k: BIG.test(name.get(l.road) ?? '') ? Way.big : Way.small }); } // a workbench or a small test world without a graph
  for (const s of w.skyway?.segments ?? []) if (wild(s.road)) L.push({ p: thin(flat(s.full), 1.5), k: Way.dirt });
  return pack(L);
}

const S = 20, /** Cells of open sea or land added all round, so that the map has no edge. */ PAD = 30;
/** Is there really water? Where the land is cut out for something built (the bowl, the canyon, the town at the beach) there is a floor of its own, and that is no sea. Past the edge: as the real water is laid (horizon.ts). */
function wetCells(w: IWorld & Made): { n: number; wet: (i: number, j: number) => boolean } | null {
  const T = w.terrain; if (!T || !w.groundY) return null; let c: Uint8Array; try { c = T.seaCells ?? openSea(T); } catch { return null; } const n = Math.round(Math.sqrt(c.length)), out = new Uint8Array(n * n);
  for (let j = 1; j < n - 1; j++) for (let i = 1; i < n - 1; i++) if (c[j * n + i] && !(w.groundY(T0 + (i + 0.5) * S, T0 + (j + 0.5) * S) > SEA_Y + 2.5)) out[j * n + i] = 1;
  const far = (i: number, j: number): boolean => { const x = T0 + (i + 0.5) * S, z = T0 + (j + 0.5) * S; return z > -T0 - S || (x < 0 ? z > -560 : z > 620); }; return { n, wet: (i, j) => (i < 1 || j < 1 || i >= n - 1 || j >= n - 1 ? far(i, j) : out[j * n + i] > 0) };
}
/** The line between wet and dry cells as closed loops with round corners. */
function shores(w: IWorld & Made): { p: number[]; k: Way }[] {
  const C = wetCells(w); if (!C) return []; const { n, wet } = C, a = -PAD, b = n + PAD, at = (i: number, j: number): boolean => i > a && j > a && i < b && j < b && wet(i, j) /* dry all round, so that every loop closes */, N = b - a + 2, id = (x: number, z: number): number => (z - 2 * a) * N * 2 + x - 2 * a, next = new Map<number, number[]>(), xy = new Map<number, [number, number]>();
  for (let j = a; j < b; j++) for (let i = a; i < b; i++) { // marching squares between the middles of the cells, water on the left hand
    const v = (at(i, j) ? 1 : 0) | (at(i + 1, j) ? 2 : 0) | (at(i + 1, j + 1) ? 4 : 0) | (at(i, j + 1) ? 8 : 0); if (!v || v === 15) continue; const X = 2 * i, Z = 2 * j, M: [number, number][] = [[X + 1, Z], [X + 2, Z + 1], [X + 1, Z + 2], [X, Z + 1]];
    for (let e = 0; e < 4; e++) { const f = (e + 1) % 4; if (!((v >> e) & 1) || (v >> f) & 1) continue; let k = f; while (!(!((v >> k) & 1) && (v >> ((k + 1) % 4)) & 1)) k = (k + 1) % 4; const p = M[e], q = M[k], ip = id(...p), iq = id(...q); xy.set(ip, p); xy.set(iq, q); const l = next.get(ip); if (l) l.push(iq); else next.set(ip, [iq]); }
  }
  const out: { p: number[]; k: Way }[] = []; for (const from of next.keys()) {
    const p: number[] = []; let k = from; for (let l = next.get(k); l?.length; l = next.get(k)) { const q = xy.get(k)!; p.push(T0 + (q[0] / 2 + 0.5) * S, T0 + (q[1] / 2 + 0.5) * S); k = l.pop()!; } if (p.length < 6) continue;
    let area = 0; for (let i = 0; i < p.length; i += 2) { const o = (i + 2) % p.length; area += p[i] * p[o + 1] - p[o] * p[i + 1]; } if (Math.abs(area) < 2 * 5 * S * S) continue; /* a pillar in the water, a puddle: nobody misses them */
    const c = thin([...p, p[0], p[1]], 7), r: number[] = []; for (let i = 0; i + 3 < c.length; i += 2) { const dx = c[i + 2] - c[i], dz = c[i + 3] - c[i + 1], t = Math.min(0.3, 18 / dist(dx, dz)); r.push(c[i] + dx * t, c[i + 1] + dz * t, c[i + 2] - dx * t, c[i + 3] - dz * t); } out.push({ p: r, k: Way.small }); // corners cut once: a coast, not a staircase
  }
  for (const q of ((w.horizon as { pools?: { p: readonly (readonly [number, number])[] }[] } | undefined)?.pools ?? [])) out.push({ p: thin(q.p.flat(), 1.5), k: Way.small }); return out; // the lake behind the dam
}
let had: { lanes: unknown; d: GpsData } | null = null;
export function gpsOf(w: IWorld): GpsData {
  if (had?.lanes === w.lanes) return had.d; const m = w as IWorld & Made, roads = roadsOf(m), bowl = m.graph?.segments && m.terrain ? { x: BOWL.x, z: BOWL.z, rx: BOWL.rx, rz: BOWL.rz } : null; had = { lanes: w.lanes, d: { roads, water: pack(shores(m)), bowl } }; return had.d;
}

// ------------------------------------------------------------------ maths of the map
/** Not Math.hypot: that one leaves a number behind on the heap with every call, and the marks ask some hundred times per picture. */ export const dist = (x: number, y: number): number => Math.sqrt(x * x + y * y);
const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a)), DEG = Math.PI / 180;
/** Looks at the flat city from behind and above. The car stands at cx, cy; `ahead` metres in front of it are at the upper edge. Metres that lie behind the lens are cut off (`cut`), never turned over. */
export class Cam {
  w = 1; h = 1; cx = 0; cy = 0; /** Pixels per metre at the car. */ k = 1; ahead = 100; /** What to() found: the place on the map, and how big things are there (1 at the car). */ px = 0; py = 0; f = 1; /** ... and before the tilt. */ X = 0; Y = 0; /** Lower than this nothing is drawn, pixels before the tilt. */ cut = Infinity;
  private s = 0; private c = 1; private p = 1; private x = 0; private z = 0; private cs = 1; private sn = 0;
  size(w: number, h: number, tilt: number, cy: number): void { this.w = w; this.h = h; this.cx = w / 2; this.cy = h * cy; this.s = Math.sin(tilt * DEG); this.c = Math.cos(tilt * DEG); this.p = h * 1.9; this.cut = this.s > 0 ? (0.7 * this.p) / this.s : Infinity; }
  /** `lip` = pixels left free above the furthest metre. */
  zoom(ahead: number, lip: number): void { const Y = this.cy - lip; this.ahead = ahead; this.k = (Y * this.p) / (this.c * this.p - Y * this.s) / ahead; }
  at(x: number, z: number, turn: number): void { this.x = x; this.z = z; this.cs = Math.cos(turn); this.sn = Math.sin(turn); }
  /** Turned and scaled, not yet tilted. */ flat(x: number, z: number): void { const a = (x - this.x) * this.k, b = (z - this.z) * this.k; this.X = a * this.cs + b * this.sn; this.Y = b * this.cs - a * this.sn; }
  tilt(X: number, Y: number): void { const f = (this.f = this.p / (this.p - Math.min(Y, this.cut) * this.s)); this.px = this.cx + X * f; this.py = this.cy + Y * this.c * f; }
  to(x: number, z: number): void { this.flat(x, z); this.tilt(this.X, this.Y); }
  /** Which way it lies on the map as seen from the car, also far behind the lens. */ dirX(): number { return this.X; } dirY(): number { return this.Y * this.c; }
}

/** What turns the map: the way the car goes at speed, its nose when it is slow. Small weaving is smoothed away, a spin, a wreck and a long flight do not turn it at all. All angles: 0 = north, clockwise. */
export class Heading {
  turn = 0; /** 0..1 after a jump to another place: how much of the new picture is there. */ fade = 1; private nose = 0; private fast = 0; private calm = 0; private back = 0; private x = NaN; private z = NaN;
  /** Look there at once. */ set(a: number): void { this.turn = this.nose = a; this.fast = this.calm = this.back = 0; }
  step(dt: number, x: number, z: number, nose: number, /** Direction of travel. */ going: number, /** m/s along the nose; less than 0 in reverse. */ speed: number, wrecked: boolean, air: number): void {
    if (!(dist(x - this.x, z - this.z) < 40)) { this.fade = isNaN(this.x) ? 1 : 0; this.x = x; this.z = z; this.set(nose); return; } this.x = x; this.z = z; if (dt <= 0) return; this.fade = Math.min(1, this.fade + dt / 0.2);
    const rate = Math.abs(wrap(nose - this.nose)) / dt; this.nose = nose; this.fast = rate > 200 * DEG ? this.fast + dt : 0; if (this.fast > 0.25) this.calm = 0.25; else if (rate < 120 * DEG) this.calm -= dt; if (wrecked || air > 0.5 || this.calm > 0) { this.back = 1; return; }
    const by = Math.min(1, Math.max(0, (speed - 3) / 5)), side = Math.max(-35 * DEG, Math.min(35 * DEG, wrap(going - nose))), d = wrap(nose + side * by - this.turn), a = Math.abs(d) / DEG; if (a < 4) this.back = 0;
    const r = this.back ? 3 : 4 + 5 * Math.min(1, Math.max(0, (a - 4) / 4)), most = 240 * DEG * dt; this.turn = wrap(this.turn + Math.max(-most, Math.min(most, d * (1 - Math.exp(-dt * r)))));
  }
}
/** Metres from the car to the upper edge: further at speed, nearer when a bend comes. */
export const reach = (speed: number, bend: number | null): number => { const v = Math.min(330, Math.max(130, 90 + 4.2 * speed)); return bend === null ? v : Math.min(v, Math.max(130, bend + 70)); };

/** The car on its route: which part is driven, which is ahead. The line is ModeView.path.line. */
export class Along {
  /** The piece of the line the car is beside, how far along that piece (0..1), the spot, and how far the car is from it. */ i = 0; t = 0; x = 0; z = 0; off = 0; private key = -1;
  find(key: number, L: Float32Array, next: number, x: number, z: number): void {
    const n = L.length >> 1, all = key !== this.key; this.key = key; let a = all ? 0 : Math.max(0, this.i - 1), run = 0, best = Infinity; if (n < 2) { this.i = this.t = 0; this.x = L[0] ?? x; this.z = L[1] ?? z; return; }
    for (const last = Math.max(1, next); a < last && a + 1 < n; a++) { // never beyond the next goal: the way may come past here again after it
      const ax = L[a * 2], az = L[a * 2 + 1], dx = L[a * 2 + 2] - ax, dz = L[a * 2 + 3] - az, l2 = dx * dx + dz * dz || 1e-6, t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / l2)), d = dist(ax + dx * t - x, az + dz * t - z), q = d + run * (all ? 0.04 : 0.02); if (q < best) { best = q; this.i = a; this.t = t; this.x = ax + dx * t; this.z = az + dz * t; this.off = d; } run += Math.sqrt(l2); if (!all && run > 260) break;
    }
  }
}

/** One mark on the plate. rank: the lower one stays where it is and the other moves over. edge: it sits at the edge, because its place is outside. */
export interface Pin { id: number; x: number; y: number; r: number; edge: boolean; rank: number; /** Direction from the car, for the nose of those at the edge. */ dir: number; /** How far it stood beside its place in the last picture; at the edge only ox, along the edge. */ ox: number; oy: number; was: boolean }
/** Keeps marks readable: nobody covers a number, everybody stays on the plate. No new objects while driving. */
export class Pins {
  readonly list: Pin[] = []; n = 0; private was = new Map<number, Pin>(); /** The box marks may stand in. */ private x0 = 0; private y0 = 0; private x1 = 0; private y1 = 0;
  begin(w: number, h: number, m: number): void { this.n = 0; this.x0 = this.y0 = m; this.x1 = w - m; this.y1 = h - m; }
  /** px, py = its place on the map; dx, dy = the direction it lies in, seen from cx, cy. Off the plate it goes to the edge in that direction. */
  add(id: number, px: number, py: number, r: number, small: number, rank: number, cx: number, cy: number, dx: number, dy: number, behind = false): Pin {
    let p = this.was.get(id); if (!p) { p = { id, x: 0, y: 0, r, edge: false, rank, dir: 0, ox: 0, oy: 0, was: false }; if (this.was.size > 90) this.was.clear(); this.was.set(id, p); } this.list[this.n++] = p; p.rank = rank; p.dir = Math.atan2(dx, -dy); p.edge = behind || px < this.x0 || px > this.x1 || py < this.y0 || py > this.y1; p.r = p.edge ? small : r; p.x = px; p.y = py; if (p.edge) this.rim(p, cx, cy, dx, dy); return p;
  }
  private rim(p: Pin, cx: number, cy: number, dx: number, dy: number): void { const l = dist(dx, dy) || 1, a = dx / l || 0, b = l > 0 && (dx || dy) ? dy / l : -1, tx = a ? ((a > 0 ? this.x1 : this.x0) - cx) / a : 1e9, ty = b ? ((b > 0 ? this.y1 : this.y0) - cy) / b : 1e9, t = Math.min(tx, ty); p.x = cx + a * t; p.y = cy + b * t; }
  /** Metres of edge from the upper left corner, clockwise, and back. */
  private on(p: Pin): number { const W = this.x1 - this.x0, H = this.y1 - this.y0, a = p.y - this.y0, b = this.x1 - p.x, c = this.y1 - p.y, d = p.x - this.x0, m = Math.min(a, b, c, d); return m === a ? d : m === b ? W + a : m === c ? W + H + b : 2 * W + H + c; }
  private off(p: Pin, s: number): void { const W = this.x1 - this.x0, H = this.y1 - this.y0, L = 2 * (W + H); s = ((s % L) + L) % L; if (s < W) { p.x = this.x0 + s; p.y = this.y0; } else if (s < W + H) { p.x = this.x1; p.y = this.y0 + s - W; } else if (s < 2 * W + H) { p.x = this.x1 - (s - W - H); p.y = this.y1; } else { p.x = this.x0; p.y = this.y1 - (s - 2 * W - H); } }
  /** Moves apart what lies on each other. Everybody begins where he stood beside his place a moment ago and drifts back to it, so two cars side by side do not change places in every picture. dt = 0: from scratch. */
  spread(dt: number): void {
    const D = this.list, n = this.n, L = 2 * (this.x1 - this.x0 + this.y1 - this.y0), k = dt > 0 ? Math.exp(-dt * 3) : 0;
    for (let i = 0; i < n; i++) { const d = D[i]; if (d.edge !== d.was) { d.was = d.edge; d.ox = d.oy = 0; } if (d.edge) { X[i] = this.on(d); this.off(d, X[i] + d.ox * k); } else { X[i] = d.x; Y[i] = d.y; if (d.rank) { d.x = Math.min(this.x1, Math.max(this.x0, d.x + d.ox * k)); d.y = Math.min(this.y1, Math.max(this.y0, d.y + d.oy * k)); } } }
    for (let it = 0; it < 40; it++) {
      let moved = false; for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
        const a = D[i], b = D[j], want = (a.r + b.r) * 1.04; let dx = b.x - a.x, dy = b.y - a.y, l = dist(dx, dy); if (l >= want - 0.05) continue; moved = true; const wa = a.rank === b.rank ? 0.5 : a.rank < b.rank ? 0 : 1, m = want - l + 0.1;
        if (a.edge && b.edge) { const sa = this.on(a), sb = this.on(b); let q = sb - sa; if (q > L / 2) q -= L; if (q < -L / 2) q += L; const g = q > 0 || (q === 0 && a.id < b.id) ? 1 : -1; this.off(a, sa - g * m * wa); this.off(b, sb + g * m * (1 - wa)); continue; }
        if (l < 0.5) { const q = (a.id * 2.4 + b.id) * 1.3; dx = Math.cos(q); dy = Math.sin(q); l = 1; } dx /= l; dy /= l;
        // somebody at the edge stays at the edge: he slides along it, and who is inside gives the rest
        this.push(a, -dx * m * wa, -dy * m * wa); this.push(b, dx * m * (1 - wa), dy * m * (1 - wa));
      }
      if (!moved) break;
    }
    for (let i = 0; i < n; i++) { const d = D[i]; if (d.edge) { let q = this.on(d) - X[i]; if (q > L / 2) q -= L; else if (q < -L / 2) q += L; d.ox = q; } else { d.ox = d.x - X[i]; d.oy = d.y - Y[i]; } }
  }
  private push(p: Pin, dx: number, dy: number): void {
    if (p.edge) { const s = this.on(p), x = p.x, y = p.y; this.off(p, s + 0.5); const tx = (p.x - x) * 2, ty = (p.y - y) * 2, q = dx * tx + dy * ty; this.off(p, s + (Math.abs(q) > 0.2 ? q : (dx + dy >= 0 ? 0.5 : -0.5) * dist(dx, dy))); return; }
    p.x = Math.min(this.x1, Math.max(this.x0, p.x + dx)); p.y = Math.min(this.y1, Math.max(this.y0, p.y + dy));
  }
}
const X = new Float32Array(128), Y = new Float32Array(128);
