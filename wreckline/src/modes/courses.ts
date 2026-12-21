/**
 * COURSES: turns "a loop of about 1500 m through downtown" into a real line on whatever road network exists.
 * The map is still growing, so events never contain coordinates. Named places (spawn points, roads, districts) are used
 * when the world knows them, and every place has a fallback worked out from the lane graph.
 */
import type { DistrictId, Lane, SetPieceInfo, V3 } from '../core/types';
import type { IWorld, SpawnPoint } from '../core/contracts';
import { Rng } from '../core/rng';
import { headingOf, wrapPi } from '../core/math';
import { graphLanes, offsetLine, type GraphLane, type LaneGraph } from '../world/lanes';
import { courseFromGraph, Track, type Course, type CoursePoint, type CourseSpec } from '../rivals/course';
import { Line, newAt, smoothLine } from './line';

/** A course described by what it should be like, for streets that nobody has drawn yet. */
export interface AutoCourse {
  /** Laps, or 0 for point to point. */ laps: number;
  /** Wanted length in metres of one lap (or of the whole sprint). */ length: number;
  /** Changes which loop is picked when several fit. */ seed: number;
  /** Places to pass, in order: spawn names, road ids or district ids. Unknown ones are skipped. */ via?: string[];
}
/** Hand-made course when the map has those junctions, otherwise something alike. */
export interface CoursePlan { made?: Omit<CourseSpec, 'id' | 'name'>; auto: AutoCourse }

// ------------------------------------------------------------------ the road network, one entry per driving direction
export interface Seg { id: number; lanes: number[]; pts: V3[]; len: number; half: number; road: string; district: DistrictId; next: number[]; back: number; h0: number; h1: number; endSignal: boolean; exits: number }
export interface Net { segs: Seg[]; ofLane: Int32Array }
const nets = new WeakMap<object, Net>();
const hd = (a: V3, b: V3) => headingOf(b.x - a.x, b.z - a.z);
const flat = (a: V3, b: V3) => Math.hypot(a.x - b.x, a.z - b.z);

/** Reads directed road stretches with their middle line back from the lanes. */
export function network(world: Pick<IWorld, 'lanes' | 'roads'>): Net {
  const src = world.lanes as Lane[], had = nets.get(src); if (had) return had;
  const L = graphLanes(src), key = new Map<string, number>(), segs: Seg[] = [], ofLane = new Int32Array(L.length).fill(-1), districts = new Map(world.roads.map((r) => [r.id, r.district]));
  for (const l of L) {
    if (l.kind !== 'road') continue;
    const k = l.segment >= 0 ? `${l.segment}${l.forward ? 'f' : 'b'}` : `lane${l.left < 0 ? l.id : l.left}`; let i = key.get(k);
    if (i === undefined) { i = segs.length; key.set(k, i); segs.push({ id: i, lanes: [], pts: [], len: 0, half: 10, road: l.road, district: districts.get(l.road) ?? 'glasshouse', next: [], back: -1, h0: 0, h1: 0, endSignal: false, exits: 0 }); }
    segs[i].lanes.push(l.id); ofLane[l.id] = i;
  }
  for (const s of segs) {
    const a = L[s.lanes.slice().sort((p, q) => L[p].index - L[q].index)[0]], n = s.lanes.length;
    // middle of the asphalt: half way to the oncoming inner lane, or the middle of a one-way road
    const twin = a.segment >= 0 ? key.get(`${a.segment}${a.forward ? 'b' : 'f'}`) : undefined; let off = (a.index + 0.5) * a.width;
    if (twin !== undefined) { s.back = twin; const o = L[segs[twin].lanes.slice().sort((p, q) => L[p].index - L[q].index)[0]], m = a.pts[a.pts.length >> 1]; let d = Infinity; for (let i = 0; i + 1 < o.pts.length; i++) d = Math.min(d, segDist(m, o.pts[i], o.pts[i + 1])); off = d / 2; s.half = off + (n - 0.5) * a.width + 2; }
    else { off = -((n - 1) / 2) * a.width; s.half = (n * a.width) / 2 + 2; }
    s.pts = offsetLine(a.pts, -off); s.len = new Line(s.pts, false).len; s.endSignal = a.signal >= 0;
    s.h0 = hd(s.pts[0], s.pts[1]); s.h1 = hd(s.pts[s.pts.length - 2], s.pts[s.pts.length - 1]);
  }
  for (const s of segs) {
    const to = new Set<number>(); for (const id of s.lanes) for (const t of L[id].next) { const g: GraphLane = L[t]; if (g.kind === 'road') { to.add(ofLane[t]); continue; } if (g.turn === 'uturn') continue; for (const r of g.next) if (ofLane[r] >= 0) to.add(ofLane[r]); }
    to.delete(s.back); to.delete(s.id); s.next = [...to]; s.exits = s.next.length;
  }
  const net = { segs, ofLane }; nets.set(src, net); return net;
}
function segDist(p: V3, a: V3, b: V3): number { const dx = b.x - a.x, dz = b.z - a.z, l2 = dx * dx + dz * dz || 1e-9, t = Math.min(1, Math.max(0, ((p.x - a.x) * dx + (p.z - a.z) * dz) / l2)); return Math.hypot(p.x - a.x - dx * t, p.z - a.z - dz * t); }

// ------------------------------------------------------------------ finding a way
const same = (net: Net, a: number, b: number) => a === b || net.segs[a].back === b;
/** Shortest way from the end of `from` to the start of `to`. Returns the segments in between. Never uses banned roads. */
export function route(net: Net, from: number, to: number, ban: (s: number) => boolean = () => false): number[] | null {
  const S = net.segs, cost = new Map<number, number>([[from, 0]]), came = new Map<number, number>(), open = [from], done = new Set<number>();
  while (open.length) {
    let bi = 0; for (let i = 1; i < open.length; i++) if (cost.get(open[i])! < cost.get(open[bi])!) bi = i;
    const u = open.splice(bi, 1)[0]; if (done.has(u)) continue; done.add(u);
    if (S[u].next.includes(to) && (u !== from || to !== from)) { const out: number[] = []; for (let v = u; v !== from; v = came.get(v)!) out.push(v); return out.reverse(); }
    for (const v of S[u].next) { if (done.has(v) || ban(v)) continue; const c = cost.get(u)! + S[v].len + 30; if (c < (cost.get(v) ?? Infinity)) { cost.set(v, c); came.set(v, u); open.push(v); } }
  }
  return null;
}
/** A round trip that starts and ends with `start`, about `want` metres long, using no road twice. */
function loop(net: Net, start: number, want: number, rng: Rng): number[] | null {
  const S = net.segs, home = S[start].pts[0], used = new Set<number>([start]), path = [start]; let best: number[] | null = null, bestScore = Infinity, budget = 26000;
  const walk = (u: number, len: number, turns: number) => {
    if (budget-- <= 0) return;
    const order = S[u].next.map((v) => ({ v, r: rng.next() })).sort((a, b) => a.r - b.r);
    for (const { v } of order) {
      if (v === start) { const err = Math.abs(len - want) / want, score = err * 3 - Math.min(turns, 9) * 0.06 + rng.next() * 0.12; if (path.length > 2 && score < bestScore) { bestScore = score; best = [...path]; } continue; }
      if (used.has(v) || (S[v].back >= 0 && used.has(S[v].back))) continue;
      // crossing its own path would send the field into itself: only allowed at a price, so skip junctions already used
      const end = S[v].pts[S[v].pts.length - 1]; if (path.some((p) => flat(S[p].pts[S[p].pts.length - 1], end) < 32 && p !== path[path.length - 1] && !S[v].next.includes(start))) continue;
      const l = len + S[v].len + 34; if (l + flat(end, home) * 0.9 > want * 1.35) continue;
      const turn = Math.abs(wrapPi(S[v].h0 - S[u].h1)) > 0.6 ? 1 : 0;
      used.add(v); path.push(v); walk(v, l, turns + turn); path.pop(); used.delete(v);
    }
  };
  walk(start, S[start].len + 34, 0); return best;
}
/** A one-way run of about `want` metres that ends as far from its start as it can. */
function sprint(net: Net, start: number, want: number, rng: Rng): number[] {
  const S = net.segs; let best = [start], bestScore = -Infinity;
  for (let k = 0; k < 220; k++) {
    const path = [start], used = new Set([start]); let len = S[start].len;
    while (len < want) { const o = S[path[path.length - 1]].next.filter((v) => !used.has(v) && !used.has(S[v].back)); if (!o.length) break; const v = o[Math.floor(rng.next() * o.length)]; path.push(v); used.add(v); len += S[v].len + 34; }
    const e = S[path[path.length - 1]].pts, far = flat(e[e.length - 1], S[start].pts[0]), score = -Math.abs(len - want) / want * 3 + far / want; if (score > bestScore) { bestScore = score; best = path; }
  }
  return best;
}

/** Middle line along a list of segments, with a corner point in every junction it turns through. */
export function lineOf(net: Net, ids: readonly number[], closed: boolean): { pts: V3[]; from: number[] } {
  const S = net.segs, raw: V3[] = [], tmp = newAt(), marks: V3[] = [];
  ids.forEach((id, i) => {
    const s = S[id], l = new Line(s.pts, false), n = Math.max(2, Math.round(l.len / 22)); marks.push({ ...s.pts[0] });
    for (let k = 0; k <= n; k++) raw.push({ ...l.at((l.len * k) / n, tmp).pos });
    const j = i + 1 < ids.length ? ids[i + 1] : closed ? ids[0] : -1; if (j < 0) return;
    const a = s.pts[s.pts.length - 1], b = S[j].pts[0], ax = -Math.sin(s.h1), az = -Math.cos(s.h1), bx = -Math.sin(S[j].h0), bz = -Math.cos(S[j].h0), det = ax * bz - az * bx;
    if (Math.abs(det) > 0.25) { const t = ((b.x - a.x) * bz - (b.z - a.z) * bx) / det; if (t > 2 && t < 70) raw.push({ x: a.x + ax * t, y: (a.y + b.y) / 2, z: a.z + az * t }); }
  });
  const pts = smoothLine(raw, closed), l = new Line(pts, closed), from = marks.map((m) => { l.project(m); return l.hit.s; });
  return { pts, from };
}

// ------------------------------------------------------------------ named places
/** world.spawn() answers an unknown name with the start point. Here that counts as "missing". */
export function named(world: IWorld, name: string): SpawnPoint | null {
  const all = (world as { spawns?: Record<string, SpawnPoint> }).spawns; if (all && !all[name]) return null;
  try {
    const s = world.spawn(name); if (!s || !Number.isFinite(s.pos.x)) return null; if (all || name === 'start') return s;
    const d = world.spawn('start'); return flat(d.pos, s.pos) < 0.5 && Math.abs(wrapPi(d.heading - s.heading)) < 0.01 ? null : s;
  } catch { return null; }
}
function segNear(net: Net, p: V3, heading?: number, minLen = 0): number {
  let best = -1, bd = Infinity;
  for (const s of net.segs) { if (s.len < minLen) continue; let d = Infinity, h = s.h0; for (let i = 0; i + 1 < s.pts.length; i++) { const q = segDist(p, s.pts[i], s.pts[i + 1]); if (q < d) { d = q; h = hd(s.pts[i], s.pts[i + 1]); } } if (heading !== undefined) d += Math.abs(wrapPi(h - heading)) * 30; if (d < bd) { bd = d; best = s.id; } }
  return best;
}
function place(world: IWorld, net: Net, name: string): number {
  const s = named(world, name); if (s) return segNear(net, s.pos, s.heading);
  let best = -1, len = 0; for (const q of net.segs) if ((q.road === name || q.district === name) && q.len > len && q.next.length) { len = q.len; best = q.id; }
  return best;
}
const middle = (net: Net): V3 => { let x = 0, z = 0, w = 0; for (const s of net.segs) { const m = s.pts[s.pts.length >> 1]; x += m.x * s.len; z += m.z * s.len; w += s.len; } return { x: x / (w || 1), y: 0, z: z / (w || 1) }; };

// ------------------------------------------------------------------ races
const EDGE = 0.6;
/** Same map, same plan: same course. Never throws; null only when there are no streets at all. */
export function buildCourse(world: IWorld, id: string, name: string, district: DistrictId, plan: CoursePlan, breakers: readonly SetPieceInfo[] = []): Course | null {
  const graph = (world as { graph?: LaneGraph }).graph;
  if (graph && plan.made) {
    const m = plan.made, known = m.routeBreaker && breakers.some((b) => b.id === m.routeBreaker!.setPiece);
    // a detour nobody can open is left out, and one bad detour must not cost the whole course
    for (const spec of [{ ...m, routeBreaker: known ? m.routeBreaker : undefined }, { ...m, shortcuts: undefined, routeBreaker: undefined }]) try { return courseFromGraph(graph, { id, name, ...spec }); } catch (e) { console.warn(String(e)); }
  }
  return autoCourse(world, id, name, district, plan.auto, breakers);
}

export function autoCourse(world: IWorld, id: string, name: string, district: DistrictId, spec: AutoCourse, breakers: readonly SetPieceInfo[] = []): Course | null {
  const net = network(world), S = net.segs; if (!S.length) return null;
  const rng = new Rng(spec.seed * 7919 + 13), closed = spec.laps > 0, there = S.some((s) => s.district === district), local = there ? (s: Seg) => s.district === district : () => true;
  const starts = S.filter((s) => local(s) && s.next.length && s.len > 60).sort((a, b) => b.len - a.len || a.id - b.id), start = (starts.length ? starts[Math.floor(rng.next() * Math.min(6, starts.length))] : S[0]).id;
  const via = (spec.via ?? []).map((n) => place(world, net, n)).filter((i) => i >= 0); let ids: number[] | null = null;
  if (via.length) { // stitch the named places together, without driving the same road twice if that can be helped
    const all = [start]; let ok = true; const seen = new Set<number>([start]);
    for (const v of closed ? [...via, start] : via) { if (same(net, all[all.length - 1], v)) continue; const ban = (x: number) => seen.has(x) || seen.has(S[x].back), r = route(net, all[all.length - 1], v, ban) ?? route(net, all[all.length - 1], v); if (!r) { ok = false; break; } for (const x of r) { all.push(x); seen.add(x); } if (v !== start) { all.push(v); seen.add(v); } }
    if (ok && all.length > 2) ids = all;
  }
  if (!ids && closed) for (const s of [start, ...starts.slice(0, 12).map((q) => q.id)]) if ((ids = loop(net, s, spec.length, rng))) break;
  ids ??= sprint(net, start, closed ? spec.length * 2 : spec.length, rng);
  const ring = closed && ids.length > 2 && S[ids[ids.length - 1]].next.includes(ids[0]), l = new Line(lineOf(net, ids, ring).pts, ring), half = Math.min(...ids.map((i) => S[i].half)) - EDGE;
  const pts = smoothFrom(l, ring ? Math.min(S[ids[0]].len * 0.42, 48) : 2), run = new Line(pts, ring), way = breakers.length ? findDetour(net, ids, run, breakers) : null, wide = (p: V3): CoursePoint => ({ x: p.x, y: p.y, z: p.z, half });
  const c: Course = { id, name, laps: ring ? spec.laps : 1, closed: ring, points: pts.map(wide) };
  if (way) { const at = (s: number) => { let i = 0; while (i + 1 < pts.length && run.cum[i + 1] <= s) i++; return i; }, from = at(way.a0), to = Math.min(pts.length - 1, at(way.a1) + 1); if (to > from + 2) c.routeBreaker = { id: `${id}-way`, name: way.name, setPiece: way.piece, from, to, points: way.pts.map(wide) }; }
  return c;
}
/** The same line, but starting at metre s (an open line loses what came before). */
function smoothFrom(l: Line, s: number): V3[] {
  const out: V3[] = [], o = newAt(), len = l.closed ? l.len : l.len - s, n = Math.max(4, Math.round(len / 6)); for (let i = 0; i < (l.closed ? n : n + 1); i++) out.push({ ...l.at(s + (len * i) / n, o).pos }); return out;
}
/** Which part of the course falls out when this set piece comes down, and the way round it. */
function findDetour(net: Net, ids: number[], line: Line, breakers: readonly SetPieceInfo[]): { a0: number; a1: number; pts: V3[]; piece: string; name: string } | null {
  const S = net.segs, on = new Set<number>(); for (const i of ids) { on.add(i); if (S[i].back >= 0) on.add(S[i].back); }
  let best: ReturnType<typeof findDetour> = null, bs = Infinity;
  for (const b of breakers) for (let i = 1; i < ids.length; i++) for (let j = i; j < Math.min(ids.length - 1, i + 3); j++) {
    let d = Infinity; for (let k = i; k <= j; k++) for (let q = 0; q + 1 < S[ids[k]].pts.length; q++) d = Math.min(d, segDist(b.pos, S[ids[k]].pts[q], S[ids[k]].pts[q + 1])); if (d > 130) continue;
    const way = route(net, ids[i - 1], ids[j + 1], (x) => on.has(x)); if (!way || !way.length) continue;
    const old = ids.slice(i, j + 1).reduce((n, x) => n + S[x].len + 34, 0), now = way.reduce((n, x) => n + S[x].len + 34, 0), score = d / 40 + Math.abs(now / old - 0.9) * 2 + (j - i) * 0.1; if (score >= bs) continue;
    const A = S[ids[i - 1]], Z = S[ids[j + 1]]; line.project(A.pts[A.pts.length - 1]); const a0 = line.hit.s - 10; line.project(Z.pts[0]); const a1 = line.hit.s + 10; if (a1 - a0 < 40 || a0 < 5) continue;
    const f = new Line(lineOf(net, [ids[i - 1], ...way, ids[j + 1]], false).pts, false), p0 = line.at(a0, newAt()).pos, p1 = line.at(a1, newAt()).pos; f.project(p0); const s0 = f.hit.s + 6; f.project(p1); const s1 = f.hit.s - 6, pts: V3[] = [], o = newAt(), n = Math.max(3, Math.round((s1 - s0) / 6));
    for (let k = 0; k <= n; k++) pts.push({ ...f.at(s0 + ((s1 - s0) * k) / n, o).pos }); bs = score; best = { a0, a1, pts, piece: b.id, name: b.name };
  }
  return best;
}
/** Starting places, best first: painted ones when the map has them on this course, else worked out from the course. */
export function gridFor(world: IWorld, track: Track, count: number): SpawnPoint[] {
  const g = track.grid(count, 9, 3.6), out: SpawnPoint[] = [];
  for (let i = 0; i < count; i++) { const p = named(world, `grid_${i}`), s = p ?? g[i], q = track.progress(s.pos); out.push(p && Math.abs(q.side) < 14 && (q.distance > track.len - 90 || q.distance < 6) ? p : g[i]); }
  for (const s of out) s.pos.y = world.groundY(s.pos.x, s.pos.z); return out;
}

// ------------------------------------------------------------------ arena and pile-up
export interface Bowl { centre: V3; radius: number; spawns: SpawnPoint[]; walled: boolean }
/** The Bowl if the map has one, otherwise the streets round the busiest junction. */
export function buildBowl(world: IWorld, district: DistrictId, count = 8): Bowl {
  const spawns: SpawnPoint[] = []; for (let i = 0; i < 12; i++) { const p = named(world, `arena_${i}`); if (p) spawns.push(p); }
  if (spawns.length >= 4) { const c = { x: 0, y: 0, z: 0 }; for (const s of spawns) { c.x += s.pos.x / spawns.length; c.y += s.pos.y / spawns.length; c.z += s.pos.z / spawns.length; } return { centre: c, radius: Math.max(...spawns.map((s) => flat(s.pos, c))) + 12, spawns, walled: true }; }
  const net = network(world), j = busiest(net, district, middle(net)), o = newAt(); spawns.length = 0; const ways = j ? j.arms : [];
  // two rows on every road that leads in, everybody facing the middle
  for (let row = 0; row < 3 && spawns.length < Math.max(count, 8); row++) for (const a of ways) { const s = net.segs[a], l = new Line(s.pts, false), d = l.len - 14 - row * 24; if (d < 8) continue; l.at(d, o); const side = (row & 1 ? 1 : -1) * 3; const x = o.pos.x - o.dir.z * side, z = o.pos.z + o.dir.x * side; spawns.push({ pos: { x, y: world.groundY(x, z), z }, heading: headingOf(o.dir.x, o.dir.z) }); }
  if (!spawns.length) { const s = world.spawn('start'); for (let i = 0; i < count; i++) { const h = (i / count) * Math.PI * 2; spawns.push(world.resetPoint({ x: s.pos.x + Math.sin(h) * 40, y: s.pos.y, z: s.pos.z + Math.cos(h) * 40 })); } }
  return { centre: j ? j.pos : spawns[0].pos, radius: 88, spawns, walled: false };
}
/** The junction with the most road leading in, preferring lights, the right district and the middle of it. */
function busiest(net: Net, district: DistrictId, near: V3): { pos: V3; arms: number[] } | null {
  const S = net.segs, groups: { pos: V3; arms: number[]; score: number }[] = [];
  for (const s of S) { const e = s.pts[s.pts.length - 1], g = groups.find((q) => q.arms.some((a) => S[a].next.some((n) => s.next.includes(n))) && flat(q.pos, e) < 60); if (g) { g.arms.push(s.id); g.pos.x += (e.x - g.pos.x) / g.arms.length; g.pos.z += (e.z - g.pos.z) / g.arms.length; } else groups.push({ pos: { ...e }, arms: [s.id], score: 0 }); }
  const some = S.some((s) => s.district === district); let best: (typeof groups)[0] | null = null;
  for (const g of groups) { g.score = g.arms.length * 2 + (S[g.arms[0]].endSignal ? 1 : 0) + (some && !g.arms.some((a) => S[a].district === district) ? -9 : 0) - flat(g.pos, near) / 400 + Math.min(...g.arms.map((a) => S[a].len)) / 200; if (!best || g.score > best.score) best = g; }
  return best;
}

export interface Junction { start: SpawnPoint; centre: V3; /** Metres from the start to the middle of the junction. */ run: number; feeders: { seg: Seg; line: Line }[] }
/** Where to launch from and which roads feed the junction in front of it. */
export function buildJunction(world: IWorld, district: DistrictId, spawnName: string, run = 190): Junction {
  const net = network(world), S = net.segs, s = named(world, spawnName); let into = -1, start: SpawnPoint | null = s;
  if (s) { // follow the road ahead to the first junction with cross traffic
    into = segNear(net, s.pos, s.heading, 20);
    for (let k = 0; k < 3 && into >= 0; k++) { const e = S[into].pts[S[into].pts.length - 1]; if (S[into].exits > 1 && flat(e, s.pos) > 55) break; const n = S[into].next.slice().sort((a, b) => Math.abs(wrapPi(S[a].h0 - S[into].h1)) - Math.abs(wrapPi(S[b].h0 - S[into].h1)))[0]; if (n === undefined) break; into = n; }
  } else { const j = busiest(net, district, middle(net)); if (j) into = j.arms.slice().sort((a, b) => straightRun(net, b) - straightRun(net, a))[0]; }
  if (into < 0) { const p = start ?? world.spawn('start'); return { start: p, centre: { x: p.pos.x - Math.sin(p.heading) * run, y: p.pos.y, z: p.pos.z - Math.cos(p.heading) * run }, run, feeders: [] }; }
  const end = S[into].pts[S[into].pts.length - 1], ax = -Math.sin(S[into].h1), az = -Math.cos(S[into].h1); let cx = 0, cz = 0, n = 0;
  const arms = S.filter((q) => q.id !== into && q.id !== S[into].back && S[into].next.some((x) => q.next.includes(x) || S[x].back === q.id) && flat(q.pts[q.pts.length - 1], end) < 75);
  for (const q of [S[into], ...arms]) { const e = q.pts[q.pts.length - 1]; cx += e.x; cz += e.z; n++; } const centre = n > 1 ? { x: cx / n, y: end.y, z: cz / n } : { x: end.x + ax * 17, y: end.y, z: end.z + az * 17 };
  if (!start) { // go back along the straightest roads until the run-up is long enough
    const chain = [into]; let len = S[into].len + flat(end, centre);
    while (len < run && chain.length < 4) { const u = chain[0], b = S.filter((q) => q.next.includes(u) && !chain.includes(q.id) && Math.abs(wrapPi(q.h1 - S[u].h0)) < 0.5)[0]; if (!b) break; chain.unshift(b.id); len += b.len + 34; }
    const l = new Line(lineOf(net, chain, false).pts, false), o = newAt(); l.at(Math.max(4, l.len + flat(end, centre) - run), o); start = { pos: { x: o.pos.x, y: world.groundY(o.pos.x, o.pos.z), z: o.pos.z }, heading: headingOf(o.dir.x, o.dir.z) };
  }
  // cross traffic: the side roads, extended backwards for a longer run
  const feeders = arms.map((q) => { const chain = [q.id]; for (let k = 0; k < 2; k++) { const u = chain[0], b = S.filter((p) => p.next.includes(u) && !chain.includes(p.id) && p.id !== into && Math.abs(wrapPi(p.h1 - S[u].h0)) < 0.5)[0]; if (!b) break; chain.unshift(b.id); } const thru = S[q.id].next.slice().sort((a, b) => Math.abs(wrapPi(S[a].h0 - q.h1)) - Math.abs(wrapPi(S[b].h0 - q.h1)))[0]; if (thru !== undefined) chain.push(thru); return { seg: q, line: new Line(lineOf(net, chain, false).pts, false) }; });
  return { start, centre, run: flat(start.pos, centre), feeders };
}
function straightRun(net: Net, id: number): number { let len = net.segs[id].len, u = id; for (let k = 0; k < 3; k++) { const b = net.segs.find((q) => q.next.includes(u) && Math.abs(wrapPi(q.h1 - net.segs[u].h0)) < 0.35 && q.id !== id); if (!b) break; len += b.len + 34; u = b.id; } return len; }
