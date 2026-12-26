/** One driverless pod: its temper, where it is on the lane graph, and what it is up to. No game logic, only state and path maths. */
import type { Vehicle } from '../core/types';
import type { IRng } from '../core/contracts';
import type { GraphLane } from '../world/lanes';

export interface Temper {
  name: 'easy' | 'timid' | 'rude' | 'dreamy';
  pace: number;      // times the speed limit
  headway: number;   // seconds kept to the car in front
  react: number;     // seconds before a sudden danger sinks in
  honk: number;      // 0..1 how quickly it leans on the horn
  change: number;    // lane changes per minute out of boredom
  nerve: number;     // seconds before a crash in which it finally does something
}
const TEMPERS: [number, Temper][] = [
  [0.46, { name: 'easy', pace: 0.96, headway: 1.0, react: 0.65, honk: 0.35, change: 1.6, nerve: 0.95 }],
  [0.20, { name: 'timid', pace: 0.84, headway: 1.5, react: 0.4, honk: 0.15, change: 0.5, nerve: 1.35 }],
  [0.22, { name: 'rude', pace: 1.17, headway: 0.68, react: 0.5, honk: 1, change: 4.5, nerve: 0.7 }],
  [0.12, { name: 'dreamy', pace: 0.88, headway: 1.15, react: 1.1, honk: 0.1, change: 1, nerve: 0.5 }],
];
export function rollTemper(rng: IRng): Temper {
  let r = rng.next(); for (const [w, t] of TEMPERS) { if (r < w) return t; r -= w; } return TEMPERS[0][1];
}

export type Mood = 'calm' | 'flee' | 'freeze' | 'swerve';
export const enum Lead { None, Pod, Static, Wall }

export class Pod {
  v!: Vehicle; /** Id of v when we got it. */ id = 0; temper!: Temper; slot = 0;
  hx = 1; hz = 2; wb = 2.6; aMax = 2.6; bMax = 8; bend = 4.6;
  // where
  lane!: GraphLane; i = 0; s = 0; lat = 0; next: GraphLane | null = null; tail: GraphLane | null = null;
  // sideways plan: `off` is where in the lane it drives now, `offT` where it wants to be, `sw` a short emergency jink
  off = 0; offT = 0; passD = 0; sw = 0; swT = 0;
  // what it sees
  gap = 1e3; leadV = 0; lead: Vehicle | null = null; leadIs = Lead.None; stopDist = 1e3; vCap = 1e3; wall = 1e3; /** Free metres straight ahead of the bumper when creeping. */ nose = 0;
  // what it does
  /** Speed it means to have; the real one follows unless something shoves it. */ cmd = 0; a = 0; bend0 = 0; bow = 0; halt = false; go = false; reckless = false; sudden = false; reactT = 0; rev = 0;
  mood: Mood = 'calm'; moodT = 0; weave = 0; calmT = 0;
  /** Why it is not allowed over the line, for debugging. */ why = '';
  // patience and manners
  queued = false; jam = false; wait = 0; greenT = 0; stuck = 0; planT = 0; honkT = 0; dodgeT = 0; lcSide: -1 | 0 | 1 = 0; lcT = 0; lcCool = 0; blinkT = 0; blink: -1 | 0 | 1 = 0;
  /** Pause between looking for a better lane. */ lostT = 0;
  // sent after somebody (power-up)
  prey: Vehicle | null = null; preyId = 0; huntT = 0;
  // after a crash
  loose = false; looseT = 0; restT = 0; mendT = 0; age = 0;

  start(v: Vehicle, lane: GraphLane, s: number, temper: Temper, rng: IRng, slot: number): void {
    const d = v.def, big = d.half.z > 3;
    this.v = v; this.id = v.id; this.temper = temper; this.slot = slot; this.hx = d.half.x; this.hz = d.half.z; this.wb = d.wheelbase;
    this.aMax = big ? 1.7 : temper.name === 'rude' ? 3.4 : 2.7; this.bMax = big ? 5.6 : 7.6; this.bend = Math.max(4.6, d.wheelbase * 1.25);
    this.lane = lane; this.s = s; this.i = 0; while (this.i < lane.pts.length - 2 && lane.cum[this.i + 1] < s) this.i++;
    this.lat = 0; this.next = null; this.tail = null; this.off = this.offT = this.passD = this.sw = this.swT = 0;
    this.gap = this.stopDist = this.vCap = this.wall = 1e3; this.leadV = 0; this.lead = null; this.leadIs = Lead.None;
    this.cmd = Math.max(0, v.fwdSpeed); this.a = this.bend0 = this.bow = this.reactT = this.rev = 0; this.queued = this.jam = this.halt = this.go = this.reckless = this.sudden = false; this.mood = 'calm'; this.moodT = 0; this.weave = rng.range(0, 6.28); this.calmT = 0;
    this.wait = this.greenT = this.stuck = this.planT = this.dodgeT = this.lcT = this.blinkT = 0; this.honkT = rng.range(0, 0.6); this.lcSide = 0; this.lcCool = rng.range(2, 9); this.blink = 0;
    this.prey = null; this.huntT = this.lostT = 0; this.loose = false; this.looseT = this.restT = this.age = 0; this.mendT = rng.range(3.5, 8);
  }
  /** Sideways position on the lane, `ds` metres ahead, if the current plan is carried out. */
  latAt(ds: number, u: number): number {
    if (ds <= 0) return this.lat; const side = this.offT - this.lat, reach = Math.max(u * 1.4, Math.sqrt(4 * this.bend * Math.abs(side))); // its turning circle sets how soon it can be over there
    if (ds >= reach) return this.offT; const t = ds / reach; return this.lat + side * t * t * (3 - 2 * t);
  }
}

/** Follows the pod's planned way: this lane, then the connector, then the road after it. */
export function hop(p: Pod, lanes: readonly GraphLane[], lane: GraphLane): GraphLane | null {
  if (lane === p.lane) return p.next;
  return lane.kind === 'turn' && lane.next.length ? lanes[lane.next[0]] : null;
}

export interface PathPoint { x: number; y: number; z: number; dx: number; dy: number; dz: number }
/** Point `d` metres ahead of the pod's middle on its way. Negative d looks back within the lane. */
export function ahead(p: Pod, lanes: readonly GraphLane[], d: number, out: PathPoint): PathPoint {
  let lane = p.lane, i = p.i, s = p.s + d;
  while (s < lane.cum[i] && i > 0) i--;
  for (;;) {
    const last = lane.pts.length - 2;
    while (i < last && s > lane.cum[i + 1]) i++;
    if (s > lane.len) { const n = hop(p, lanes, lane); if (n && n !== lane) { s -= lane.len; lane = n; i = 0; continue; } }
    const a = lane.pts[i], b = lane.pts[i + 1], l = lane.cum[i + 1] - lane.cum[i] || 1, t = (s - lane.cum[i]) / l; // may run past the end in a straight line
    out.dx = (b.x - a.x) / l; out.dy = (b.y - a.y) / l; out.dz = (b.z - a.z) / l;
    out.x = a.x + (b.x - a.x) * t; out.y = a.y + (b.y - a.y) * t; out.z = a.z + (b.z - a.z) * t;
    return out;
  }
}

/** What `probe` found: ds = metres ahead (middle to middle), lat = sideways place on the way, eL/eW = half length and width as seen along it. */
export interface Seen { ds: number; lat: number; eL: number; eW: number; v: number }
/**
 * Looks for car `o` along the pod's way up to H metres. With `wide` it reports the car wherever it is within that many metres sideways,
 * otherwise only when the two bodies would touch if the pod drives its plan.
 */
export function probe(p: Pod, lanes: readonly GraphLane[], o: Vehicle, H: number, u: number, out: Seen, wide = 0): boolean {
  const ox = o.pos.x, oz = o.pos.z, hx = o.def.half.x * o.mods.scale, hz = o.def.half.z * o.mods.scale;
  let lane: GraphLane | null = p.lane, i = p.i, base = -p.s;
  for (let hops = 0; lane && hops < 4; hops++) {
    const pts = lane.pts, cum = lane.cum;
    for (; i + 1 < pts.length; i++) {
      const start = base + cum[i]; if (start > H) return false;
      const a = pts[i], b = pts[i + 1], l = cum[i + 1] - cum[i] || 1, dx = (b.x - a.x) / l, dz = (b.z - a.z) / l;
      const rx = ox - a.x, rz = oz - a.z, al = rx * dx + rz * dz, la = rz * dx - rx * dz, r = hz + hx;
      if (al < -r || al > l + r || la > 9 || la < -9) continue;
      const c = Math.min(1, Math.abs(o.fwd.x * dx + o.fwd.z * dz)), sn = Math.sqrt(1 - c * c), eL = c * hz + sn * hx, eW = sn * hz + c * hx, ds = start + al;
      if (al < -eL || al > l + eL || ds <= 0 || Math.abs(o.pos.y - a.y - (b.y - a.y) * Math.min(1, Math.max(0, al / l))) > 3.5) continue;
      if (Math.abs(la - (wide ? 0 : p.latAt(ds - eL - p.hz, u))) > (wide || p.hx + eW + 0.32)) continue;
      out.ds = ds; out.lat = la; out.eL = eL; out.eW = eW; out.v = o.vel.x * dx + o.vel.z * dz;
      return true;
    }
    base += lane.len; i = 0; lane = hop(p, lanes, lane);
  }
  return false;
}
/** Place of a world point on a lane, searched around arc length `near`. */
export function onLane(lane: GraphLane, x: number, z: number, near: number, span: number, out: { s: number; lat: number }): void {
  let best = 1e18;
  for (let i = 0; i + 1 < lane.pts.length; i++) {
    if (lane.cum[i + 1] < near - span || lane.cum[i] > near + span) continue;
    const a = lane.pts[i], b = lane.pts[i + 1], dx = b.x - a.x, dz = b.z - a.z, l2 = dx * dx + dz * dz || 1e-9, l = Math.sqrt(l2);
    let t = ((x - a.x) * dx + (z - a.z) * dz) / l2;
    if (i > 0 && t < 0) t = 0; if (i + 2 < lane.pts.length && t > 1) t = 1; // the ends run on straight
    const ex = x - a.x - dx * t, ez = z - a.z - dz * t, d = ex * ex + ez * ez;
    if (d < best) { best = d; out.s = lane.cum[i] + t * (lane.cum[i + 1] - lane.cum[i]); out.lat = ((z - a.z) * dx - (x - a.x) * dz) / l; }
  }
}
