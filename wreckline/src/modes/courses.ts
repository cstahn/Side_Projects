/**
 * STREETS: reads directed road stretches with their middle line back from the lanes (road records use them), and finds a place for the arena.
 * Races find their way with src/rivals/nav.ts.
 */
import { BOWL } from '../world/districts/redrock-roads';
import type { DistrictId, Lane, V3 } from '../core/types';
import type { IWorld, SpawnPoint } from '../core/contracts';
import { headingOf, wrapPi } from '../core/math';
import { graphLanes, offsetLine, type GraphLane } from '../world/lanes';
import { Line, newAt } from './line';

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

// ------------------------------------------------------------------ named places
/** world.spawn() answers an unknown name with the start point. Here that counts as "missing". */
export function named(world: IWorld, name: string): SpawnPoint | null {
  const all = (world as { spawns?: Record<string, SpawnPoint> }).spawns; if (all && !all[name]) return null;
  try {
    const s = world.spawn(name); if (!s || !Number.isFinite(s.pos.x)) return null; if (all || name === 'start') return s;
    const d = world.spawn('start'); return flat(d.pos, s.pos) < 0.5 && Math.abs(wrapPi(d.heading - s.heading)) < 0.01 ? null : s;
  } catch { return null; }
}
const middle = (net: Net): V3 => { let x = 0, z = 0, w = 0; for (const s of net.segs) { const m = s.pts[s.pts.length >> 1]; x += m.x * s.len; z += m.z * s.len; w += s.len; } return { x: x / (w || 1), y: 0, z: z / (w || 1) }; };

// ------------------------------------------------------------------ arena
export interface Bowl { centre: V3; radius: number; spawns: SpawnPoint[]; walled: boolean; /** The flat floor, an oval. Round it the bank rises for 12 m. */ oval?: { x: number; z: number; rx: number; rz: number } }
/** The Bowl if the map has one, otherwise the streets round the busiest junction. */
export function buildBowl(world: IWorld, district: DistrictId, count = 8): Bowl {
  const spawns: SpawnPoint[] = []; for (let i = 0; i < 12; i++) { const p = named(world, `arena_${i}`); if (p) spawns.push(p); }
  if (spawns.length >= 4) { const c = { x: 0, y: 0, z: 0 }; for (const s of spawns) { c.x += s.pos.x / spawns.length; c.y += s.pos.y / spawns.length; c.z += s.pos.z / spawns.length; } return { centre: c, radius: Math.max(...spawns.map((s) => flat(s.pos, c))) + 12, spawns, walled: true, oval: Math.hypot(c.x - BOWL.x, c.z - BOWL.z) < 30 ? BOWL : undefined }; }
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
