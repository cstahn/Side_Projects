/**
 * Finding your way for side tasks: routes ahead along the lane graph, a driver that follows one, and the player's trail for pursuers.
 * Works with plain Lane[] from IWorld, so it does not care which district or map it runs on.
 */
import type { Game } from '../core/contracts';
import type { Lane, V3, Vehicle } from '../core/types';
import { clamp, headingOf, wrapPi } from '../core/math';

export interface RoadPoint { pos: V3; dir: V3 }
export const roadPoint = (): RoadPoint => ({ pos: { x: 0, y: 0, z: 0 }, dir: { x: 0, y: 0, z: -1 } });
/** calm = straight on where possible, wander = any turn, road = stay on the named road and stop where it ends. */
export type Style = 'calm' | 'wander' | 'road';

const probe: V3 = { x: 0, y: 0, z: 0 }, T = roadPoint();
const SIDES = [0, 4, -4, 8, -8, 12, -12, 17, -17];

/** The lane under `pos` that runs the way (dx, dz) points. The nearest lane alone may be the oncoming one. */
export function laneFor(g: Game, pos: V3, dx: number, dz: number, maxDist = 34): { lane: Lane; s: number; dist: number } | null {
  const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l; let best: { lane: Lane; s: number; dist: number } | null = null, bd = 1e9;
  for (const side of SIDES) {
    probe.x = pos.x - dz * side; probe.y = pos.y; probe.z = pos.z + dx * side;
    const n = g.world.nearestLane(probe, maxDist); if (!n) continue;
    g.world.laneAt(n.lane, n.s, T);
    if (T.dir.x * dx + T.dir.z * dz < 0.4) continue;
    const d = Math.hypot(T.pos.x - pos.x, T.pos.z - pos.z) + Math.abs(T.pos.y - pos.y) * 2;
    if (d < bd && d < maxDist + 12) { bd = d; best = { lane: n.lane, s: n.s, dist: d }; }
    if (bd < 3) break;
  }
  return best;
}

/** Direction in which a lane leaves. */
const endDir = (l: Lane, out: V3): V3 => {
  const a = l.pts[l.pts.length - 2], b = l.pts[l.pts.length - 1], k = Math.hypot(b.x - a.x, b.z - a.z) || 1;
  out.x = (b.x - a.x) / k; out.y = 0; out.z = (b.z - a.z) / k; return out;
};
const E1: V3 = { x: 0, y: 0, z: 0 }, E2: V3 = { x: 0, y: 0, z: 0 }, E3: V3 = { x: 0, y: 0, z: 0 }, E4: V3 = { x: 0, y: 0, z: 0 };
/** Does the road behind this turn only lead back? Remembered per map. */
const dead = new WeakMap<Lane, boolean>();
function deadEnd(L: readonly Lane[], l: Lane): boolean {
  let d = dead.get(l); if (d !== undefined) return d; const road = l.next.length === 1 ? L[l.next[0]] : l; endDir(road, E3); d = road.next.every((n) => { const q = L[n]; if (!q) return true; endDir(q, E4); return E3.x * E4.x + E3.z * E4.z < -0.5; }); dead.set(l, d); return d;
}
function pickNext(g: Game, lane: Lane, how: Style, road: string): Lane | null {
  const L = g.world.lanes; let best: Lane | null = null, bw = -1; endDir(lane, E1);
  for (const id of lane.next) {
    const l = L[id]; if (!l) continue; endDir(l, E2);
    const straight = E1.x * E2.x + E1.z * E2.z;
    if (how === 'road') { const after = l.next.length ? L[l.next[0]] : null; if (l.road !== road || (l.len < 40 && after && after.road !== road) || straight < -0.6) continue; }
    let w = straight < -0.5 ? 0.0001 : how === 'wander' ? 0.4 + g.rng.next() * (straight > 0.8 ? 1.25 : 1) : (straight > 0.8 ? 3 : 1) + g.rng.next();
    if (how !== 'road' && w > 0.001 && deadEnd(L, l)) w *= 0.04;
    if (w > bw) { bw = w; best = l; }
  }
  return best;
}

/** A line of lanes, measured in metres from where it was started. */
export class Route {
  readonly lanes: Lane[] = []; private from: number[] = []; private i = 0;
  len = 0; road = ''; /** The road ran out before the wished length. */ ended = false;

  /** Start under `pos`, going the way (dx, dz) points. False when there is no such lane. */
  build(g: Game, pos: V3, dx: number, dz: number, length: number, how: Style = 'calm', maxDist = 34): boolean {
    const n = laneFor(g, pos, dx, dz, maxDist); if (!n) { this.clear(); return false; }
    this.begin(n.lane, n.s); this.extend(g, length, how); return true;
  }
  begin(lane: Lane, s: number): void { this.clear(); this.lanes.push(lane); this.from.push(-s); this.len = lane.len - s; this.road = lane.road; }
  clear(): void { this.lanes.length = this.from.length = 0; this.len = this.i = 0; this.ended = false; this.road = ''; }
  extend(g: Game, length: number, how: Style): void {
    for (let k = 0; k < 60 && this.len < length && !this.ended; k++) {
      const last = this.lanes[this.lanes.length - 1], n = last && pickNext(g, last, how, this.road); if (!n) { this.ended = true; break; }
      this.lanes.push(n); this.from.push(this.len); this.len += n.len;
    }
  }
  at(g: Game, d: number, out: RoadPoint): RoadPoint {
    const f = this.from, n = f.length; if (!n) return out;
    if (this.i >= n) this.i = n - 1;
    while (this.i + 1 < n && d >= f[this.i + 1]) this.i++;
    while (this.i > 0 && d < f[this.i]) this.i--;
    g.world.laneAt(this.lanes[this.i], d - f[this.i], out); return out;
  }
  laneAt(d: number): Lane { let i = 0; while (i + 1 < this.from.length && d >= this.from[i + 1]) i++; return this.lanes[i]; }
  /** Distance along the route of the point nearest to p, searched near `d`. */
  project(g: Game, p: V3, d: number): number {
    for (let k = 0; k < 3; k++) { this.at(g, d, T); d = clamp(d + (p.x - T.pos.x) * T.dir.x + (p.z - T.pos.z) * T.dir.z, 0, this.len); }
    return d;
  }
  /** Sideways distance from the route at d. */
  off(g: Game, p: V3, d: number): number { this.at(g, d, T); return Math.hypot(p.x - T.pos.x, p.z - T.pos.z); }
  /** How much the way bends between a and b, radians. */
  bend(g: Game, a: number, b: number): number { this.at(g, a, T); const x = T.dir.x, z = T.dir.z; this.at(g, b, T); return Math.acos(clamp(x * T.dir.x + z * T.dir.z, -1, 1)); }
  /** Forget lanes that lie well behind d. Returns how much was cut, so the caller can shift its own numbers. */
  trim(d: number): number {
    if (this.lanes.length < 4 || d < this.from[2] + 20) return 0;
    const cut = this.from[1]; this.lanes.shift(); this.from.shift(); for (let k = 0; k < this.from.length; k++) this.from[k] -= cut; this.len -= cut; this.i = Math.max(0, this.i - 1); return cut;
  }
}

/** Steer a car toward a point. Returns the angle still to turn. */
export function steerTo(v: Vehicle, x: number, z: number, gain = 2.3): number {
  const e = wrapPi(headingOf(x - v.pos.x, z - v.pos.z) - headingOf(v.fwd.x, v.fwd.z)); v.input.steer = clamp(-e * gain, -1, 1); return e;
}
const push: V3 = { x: 0, y: 0, z: 0 };
/** Extra shove along the car's nose, m/s^2, for cars whose own engine is too polite. Small enough never to count as a hit. */
export function shove(g: Game, v: Vehicle, acc: number, dt: number): void {
  if (v.grounded < 2) return; const m = v.def.handling.mass * v.mods.mass * acc * dt; push.x = v.fwd.x * m; push.y = 0; push.z = v.fwd.z * m; g.vehicles.kick(v, push);
}

/** Drives a car along a route that keeps growing. Used by runaways, convoys and tow trucks on their way home. */
export class LaneDriver {
  readonly route = new Route(); d = 0; how: Style = 'calm'; /** Metres right of the lane centre it wants to be. */ side = 0;
  private dodge = 0; private dodgeT = 0; private n = 0; private aim = roadPoint(); private lost = 0;
  constructor(private g: Game, readonly v: Vehicle) {}
  start(how: Style = 'calm'): boolean { this.how = how; this.d = 0; this.dodge = this.side = this.lost = 0; return this.route.build(this.g, this.v.pos, this.v.fwd.x, this.v.fwd.z, 120, how, 45); }

  /** want = speed in m/s it would like on a straight. brave > 1 takes corners faster. */
  step(dt: number, want: number, brave = 1, polite = true): void {
    const g = this.g, v = this.v, R = this.route, A = this.aim; if (v.wrecked) return;
    if (!R.lanes.length || this.lost > 1.5) { if (!this.start(this.how)) { v.input.throttle = 0; v.input.brake = 1; return; } }
    this.d = R.project(g, v.pos, this.d); this.d -= R.trim(this.d); R.extend(g, this.d + 130, this.how);
    this.lost = R.off(g, v.pos, this.d) > 22 ? this.lost + dt : 0;
    // corners: how fast may it go here, given what lies ahead
    const grip = v.def.handling.grip * 0.78 * brave, brake = v.def.handling.brake * 0.7; let lim = want;
    for (let k = 0; k < 6; k++) { const a = this.d + 3 + k * 11, b = R.bend(g, a, a + 9); if (b > 0.03) lim = Math.min(lim, Math.sqrt((grip * 9) / b + 2 * brake * Math.max(0, k * 11 - 4))); }
    if ((this.n++ & 7) === 0) this.look(want, polite);
    this.dodgeT -= dt; if (this.dodgeT <= 0) this.dodge = 0;
    R.at(g, this.d + 6 + v.speed * 0.42, A);
    const s = clamp(this.side + this.dodge, -9, 9), e = steerTo(v, A.pos.x - A.dir.z * s, A.pos.z + A.dir.x * s);
    if (this.slow < lim) lim = this.slow;
    if (Math.abs(e) > 1) lim = Math.min(lim, 9);
    const i = v.input; i.throttle = v.speed < lim ? 1 : 0; i.brake = v.speed > lim + 2.5 ? clamp((v.speed - lim) / 9, 0.2, 1) : 0; i.boost = i.drift = false;
    const top = v.def.handling.topSpeed; if (lim > top - 1 && v.fwdSpeed > top - 7 && v.fwdSpeed < lim) shove(g, v, 4.5 + Math.max(0, v.fwdSpeed - top) * 0.34, dt);
  }
  private slow = 1e3;
  /** Somebody in the way? Go round, or slow down behind them. */
  private look(want: number, polite: boolean): void {
    const v = this.v; this.slow = 1e3; let near = 12 + v.speed * 1.1;
    for (const o of this.g.vehicles.list) {
      if (o === v || o.kind === 'player') continue; const dx = o.pos.x - v.pos.x, dz = o.pos.z - v.pos.z, al = dx * v.fwd.x + dz * v.fwd.z; if (al < 1 || al > near) continue;
      const la = dx * v.right.x + dz * v.right.z, w = v.def.half.x + o.def.half.x + 0.5; if (Math.abs(la) > w) continue;
      const vo = o.vel.x * v.fwd.x + o.vel.z * v.fwd.z; if (vo > v.speed - 1 && al > 9) continue;
      near = al;
      if (polite) this.slow = Math.max(0, vo + (al - v.def.half.z - o.def.half.z - 3) * 0.8);
      else { this.dodge = clamp((la > 0 ? -1 : 1) * (w + 0.9 - Math.abs(la)) + this.dodge * 0.5, -5.5, 5.5); this.dodgeT = 0.5; }
    }
  }
}

/** Where the player has been: pursuers follow it, so they always have a drivable way. */
export class Trail {
  static readonly GAP = 6; private static readonly MAX = 160;
  private x = new Float32Array(Trail.MAX); private y = new Float32Array(Trail.MAX); private z = new Float32Array(Trail.MAX); /** Crumbs dropped so far. */ n = 0; private first = 0;
  clear(): void { this.first = this.n; }
  get count(): number { return Math.min(Trail.MAX, this.n - this.first); }
  drop(p: V3): void {
    if (this.count) { const k = (this.n - 1) % Trail.MAX, d = Math.hypot(p.x - this.x[k], p.z - this.z[k]); if (d < Trail.GAP) return; if (d > 30) this.clear(); }
    const k = this.n++ % Trail.MAX; this.x[k] = p.x; this.y[k] = p.y; this.z[k] = p.z;
  }
  /** Oldest crumb that still exists. */
  get oldest(): number { return this.n - this.count; }
  get(i: number, out: V3): V3 { const k = i % Trail.MAX; out.x = this.x[k]; out.y = this.y[k]; out.z = this.z[k]; return out; }
  /** Crumb about `d` metres back. -1 when the trail is too short. */
  back(d: number): number { const i = this.n - 1 - Math.round(d / Trail.GAP); return i >= this.oldest && this.count ? i : -1; }
/** The newest crumb close by, or else simply the nearest one: when the player doubles back, so does the pursuit. */
  nearest(p: V3): number { let best = -1, bd = 1e9; for (let i = this.n - 1; i >= this.oldest; i--) { const k = i % Trail.MAX, d = Math.hypot(this.x[k] - p.x, this.z[k] - p.z); if (d < bd) { bd = d; best = i; if (d < 9) break; } } return best; }
  /** Speed a car with `grip` can carry past crumb i, by how sharply the trail bends there. */
  corner(i: number, grip: number): number {
    if (i - 2 < this.oldest || i + 2 >= this.n) return 99; const M = Trail.MAX, a = (i - 2) % M, b = i % M, c = (i + 2) % M, ax = this.x[b] - this.x[a], az = this.z[b] - this.z[a], bx = this.x[c] - this.x[b], bz = this.z[c] - this.z[b], l = Math.hypot(ax, az) * Math.hypot(bx, bz) || 1;
    const turn = Math.acos(clamp((ax * bx + az * bz) / l, -1, 1)); return turn < 0.06 ? 99 : Math.sqrt((grip * 12) / turn);
  }
}
