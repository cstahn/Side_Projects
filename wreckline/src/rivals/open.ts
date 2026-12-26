/**
 * OPEN RACE: checkpoints spread over the city, any way between them. This is the one truth about who has taken what; the race rules
 * (src/modes/race.ts) feed it, rivals and the test driver read it, so they can never disagree about places.
 *
 *   const race = new OpenRace(nav, def, groundY);  const e = race.enter(id, pos);  race.follow(e, pos) -> index of a checkpoint just taken, or -1
 *
 *  circuit   checkpoints in order, `laps` times. The last one is the line (added at the start when the list does not end there).
 *  sprint    in order, once. scramble: any order, the last one of the list closes the race and opens when all others are taken.
 */
import type { V3, Vehicle } from '../core/types';
import type { RaceDef } from '../world/districts/data';
import { rounding } from '../vehicle/corner';
import { clamp, headingOf, wrapPi } from '../core/math';
import { Ruler, Strip, type CoursePoint, type Where } from './course';
import type { Cut, Goal, Nav, Route, Spot, Taste } from './nav';

export const RADIUS = 13;
/** Counted this much further out than the ring on the ground shows: whoever hugs the inside of the corner has been there too. */
const GRACE = 7;
/** At a crossing a checkpoint is wide: it counts as soon as the car has been as near as it gets, up to here, or anywhere on the crossing itself (metres). */
export const WIDE = 32;
/** Or in the right street behind it, for a car that cut the corner and came as near as this. */
const CORNER = 45;
export interface Checkpoint extends V3 { i: number; r: number; name?: string; goal: Goal; field: Float32Array; /** The crossing it lies on, -1 = somewhere along a road. */ node: number }
export interface Entry {
  readonly id: number; /** Taken in this lap (circuit) or in the race. */ readonly taken: boolean[]; /** All checkpoints taken so far. */ count: number; /** 1-based. */ lap: number;
  /** The one to go for: the only one, or in a scramble the best guess. */ next: number; /** Metres to it by road. */ dist: number; /** What places are decided by: the same, but in a scramble the metres through everything still open. */ left: number;
  /** Metres of race done, comparable between racers. Negative on the grid is fine. */ total: number; best: number;
  finished: boolean; time: number; x: number; y: number; z: number; wait: number;
  /** Where it was measured last, at which checkpoint, and how often in a row the car stood on a road since. */ mx: number; mz: number; mc: number; firm: number; /** The checkpoint `dist` was measured to. */ mn: number; /** Metres to it as the crow flies, then. */ air: number; /** Looks in a row at which it seemed to be much nearer or further all at once. */ leap: number;
  /** For every checkpoint how near the car has come on this visit, when that was (steps), and the road it came from. */ near: number[]; seen: number[]; from: number[]; step: number;
}

export class OpenRace {
  readonly cps: Checkpoint[]; readonly laps: number; /** Checkpoints to take in all. */ readonly need: number; /** Metres from the start to checkpoint i, and from each to the next. */ readonly leg: number[]; readonly length: number; readonly entries = new Map<number, Entry>();
  /** Metres by road between checkpoints. */ private M: number[][]; readonly scramble: boolean; private avg: number;
  constructor(readonly nav: Nav, readonly def: RaceDef, groundY: (x: number, z: number) => number) {
    const C = def.checkpoints.map((c) => ({ ...c })), last = C[C.length - 1]; this.scramble = def.type === 'scramble'; this.laps = def.type === 'circuit' ? Math.max(1, def.laps) : 1;
    if (def.type === 'circuit' && Math.hypot(last.x - def.start.x, last.z - def.start.z) > 110 /* else that one is the line: it may lie round the corner from the grid */) C.push({ x: def.start.x, z: def.start.z, y: def.start.y, name: 'Start' });
    this.cps = C.map((c, i) => { const goal = nav.goal(c, (c.radius ?? RADIUS) - 1) /* both halves of a divided road: passing on either counts (GRACE), so nobody is sent round for the right one */, g = groundY(c.x, c.z), y = c.y ?? (Number.isFinite(g) ? Math.abs(g - goal.y) < 3 || goal.off ? g : goal.y : goal.y); goal.y = y; return { i, x: c.x, y, z: c.z, r: c.radius ?? RADIUS, name: c.name, goal, field: nav.field(goal), node: this.crossing(c.x, y, c.z) }; });
    const n = this.cps.length, S: V3 = { x: def.start.x, y: def.start.y ?? groundY(def.start.x, def.start.z), z: def.start.z }; this.M = this.cps.map((a) => this.cps.map((b) => (a === b ? 0 : nav.distance(b.field, b.goal, a)))); this.need = n * this.laps;
    this.leg = this.cps.map((c, i) => (i ? this.M[i - 1][i] : nav.distance(c.field, c.goal, S)));
    if (this.scramble) { const t = this.tour(S, null, 0, 0); let l = nav.distance(this.cps[t[0]].field, this.cps[t[0]].goal, S); for (let i = 1; i < t.length; i++) l += this.M[t[i - 1]][t[i]]; this.length = l; } else { let lap = 0; for (let i = 1; i < n; i++) lap += this.leg[i]; this.length = this.leg[0] + lap + (this.laps - 1) * (lap + this.M[n - 1][0]); }
    this.avg = this.length / this.need; if (this.scramble) this.table();
  }
  enter(id: number, p: V3): Entry { const e: Entry = { id, taken: this.cps.map(() => false), count: 0, lap: 1, next: 0, dist: 0, left: 0, total: 0, best: -1e9, finished: false, time: 0, x: p.x, y: p.y, z: p.z, wait: 0, mx: p.x, mz: p.z, mc: -1, firm: 9, mn: -1, air: 0, leap: 0, near: this.cps.map(() => 1e9), seen: this.cps.map(() => 0), from: this.cps.map(() => -1), step: 0 }; if (this.scramble) e.next = this.tour(p, e, 0, 0)[0]; this.measure(e, p); e.best = e.total; this.entries.set(id, e); return e; }
  /** Metres by road from one checkpoint to another. */ between(a: number, b: number): number { return this.M[a][b]; }
  private ways = new Map<number, number>(); private waysV = -1;
  /** Metres of the player's way from checkpoint i, come into at this spot, to checkpoint j without turning round. Looked up once for each way in. */
  onward(i: number, j: number, at: Spot, taste: Taste): number {
    if (this.waysV !== this.nav.version) { this.waysV = this.nav.version; this.ways.clear(); } const key = (i * 64 + j) * 65536 + at.edge; let m = this.ways.get(key); if (m === undefined) this.ways.set(key, (m = guided(this.nav, { edge: at.edge, s: at.s, side: 0, dist: 0 }, this.cps[j].goal, taste, Infinity)?.len ?? 5000)); return m;
  }
  /** May this checkpoint be taken now? */
  open(e: Entry, i: number): boolean { return !e.finished && !e.taken[i] && (this.scramble ? i < this.cps.length - 1 || e.count === this.need - 1 : i === e.count % this.cps.length); }
  /** The crossing at this place, if there is one: three roads or more. */
  private crossing(x: number, y: number, z: number): number { let b = -1, bd = 22; this.nav.nodes.forEach((n, i) => { const d = Math.hypot(n.x - x, n.z - z); if (d < bd && Math.abs(n.y - y) < 6 && n.out.length > 2) { bd = d; b = i; } }); return b; }
  /** Does this count as having been there? `d` = how near the car came in this step. "Any way you like" has to be true at the corners as well. */
  private through(e: Entry, c: Checkpoint, p: V3, d: number): boolean {
    const i = c.i, N = this.nav; if (d < c.r + GRACE) return true; if (d < e.near[i]) { e.near[i] = d; e.seen[i] = e.step; } if (c.node < 0) return false; const node = N.nodes[c.node], away = d > e.near[i] + 1.5;
    if (away && e.near[i] < WIDE) return true; if (e.from[i] < 0 && d < 90) { const s = N.snap(p, undefined, 30); if (s) e.from[i] = Math.min(s.edge, N.edges[s.edge].back < 0 ? s.edge : N.edges[s.edge].back); }
    if (d < CORNER) for (const k of node.out) { const q = N.edges[k], t = q.pts[1], x = t.x - node.x, z = t.z - node.z, l = Math.hypot(x, z) || 1, a = ((p.x - node.x) * x + (p.z - node.z) * z) / l, b = Math.abs((p.x - node.x) * z - (p.z - node.z) * x) / l; if (!q.cut && a >= 0 && a < Math.min(q.len / 2, node.trim) && b < q.half) return true; }
    if (!away || e.near[i] > CORNER || e.step - e.seen[i] > 480 || (e.step + i) % 6) return false; const s = N.snap(p, undefined, 16); if (!s) return false; const q = N.edges[s.edge]; if (s.dist > q.half + 2 || Math.abs(N.pointAt(q, s.s, Q).y - p.y) > 4) return false;
    if (this.scramble) return (q.a === c.node || q.b === c.node) && !q.cut && Math.min(q.id, q.back < 0 ? q.id : q.back) !== e.from[i]; // which way it goes on from there is up to the driver
    if (e.count + 1 >= this.need) return false; const n = this.cps[(i + 1) % this.cps.length], leg = this.M[i][n.i]; return this.nav.distance(n.field, n.goal, p, s) < leg - 10;
  }
  /** Call every step with where the car is. */
  follow(e: Entry, p: V3): number {
    if (e.finished) return -1; const jump = Math.hypot(p.x - e.x, p.z - e.z) > 9, ax = jump ? p.x : e.x, az = jump ? p.z : e.z, dx = p.x - ax, dz = p.z - az, l2 = dx * dx + dz * dz || 1e-9; e.x = p.x; e.y = p.y; e.z = p.z; e.step++; let hit = -1;
    for (let i = 0; i < this.cps.length; i++) { if (!this.open(e, i)) continue; const c = this.cps[i], t = clamp(((c.x - ax) * dx + (c.z - az) * dz) / l2, 0, 1), d = Math.hypot(c.x - ax - dx * t, c.z - az - dz * t); if (d < 140 && p.y - c.y > -5 && p.y - c.y < 14 && this.through(e, c, p, d)) { hit = i; break; } if (d >= 140) { e.near[i] = 1e9; e.from[i] = -1; } }
    if (hit >= 0) { e.taken[hit] = true; e.near[hit] = 1e9; e.from[hit] = -1; e.count++; if (e.count >= this.need) { e.finished = true; e.dist = 0; e.total = e.best = this.length; return hit; } if (!this.scramble && e.count % this.cps.length === 0) { e.lap++; e.taken.fill(false); } e.next = this.scramble ? this.tour(p, e, 0, 0)[0] : e.count % this.cps.length; e.wait = 0; }
    if ((e.wait -= 1) <= 0) { e.wait = 7; this.measure(e, p); } return hit;
  }
  /** The best order when checkpoint i comes first. */
  tourFrom(i: number, e: Entry): number[] { if (!this.scramble || e.taken[i] || i === this.cps.length - 1) return this.tour(this.cps[i], e, 0, 0); e.taken[i] = true; const t = this.tour(this.cps[i], e, 0, 0); e.taken[i] = false; return [i, ...t]; }
  /** Metres to drive to checkpoint i for a car that stands there and points that way. Turning round first counts as metres too. */
  drive(p: V3, heading: number, speed: number, i: number): number {
    const c = this.cps[i], s = this.nav.snap(p, heading, 90), r = s && this.nav.find(s, c.goal, ANY, speed); if (!r) return this.nav.distance(c.field, c.goal, p) + (speed === Infinity ? 3000 : 60); return Math.max(Math.hypot(p.x - c.x, p.z - c.z), r.len + s.dist * 0.5) + (r.edges[0] === s.edge ? 0 : 60 + Math.min(80, speed) * 2 + r.len); // turning round for it: only when it is much nearer than anything ahead
  }
  /**
   * The order for the player's arrow: always the nearest open place, by road and from the way the car points, like a person reads the map. Of those that are
   * about equally near (15 %) it takes the one that leaves the better rest. `first` = that one is already decided.
   */
  nearest(e: Entry, p: V3, heading: number, speed: number, first = -1): number[] {
    const n = this.cps.length - 1, out: number[] = [], open: number[] = []; for (let i = 0; i < n; i++) if (!e.taken[i]) open.push(i); let at = -1;
    while (open.length) {
      let pick = -1; if (at < 0 && open.includes(first)) pick = first; else { const d = open.map((i) => (at < 0 ? this.drive(p, heading, speed, i) : this.M[at][i])), near = Math.min(...d); let bc = Infinity; open.forEach((i, k) => { if (d[k] > near * 1.15 + 15) return; let m = 0; for (const q of open) m |= 1 << q; const c = d[k] + (this.togo ? this.togo[m * n + i] : 0); if (c < bc) { bc = c; pick = i; } }); }
      out.push(pick); open.splice(open.indexOf(pick), 1); at = pick;
    } out.push(n); return out;
  }
  /** Scramble: metres still to go from checkpoint i when a set of them (bits) is open, taken in the best order. Worked out once per race. */
  private togo: Float32Array | null = null;
  private table(): void {
    const n = this.cps.length - 1, M = this.M; if (n < 1 || n > 11) return; const T = (this.togo = new Float32Array((1 << n) * n).fill(1e9));
    for (let m = 1; m < 1 << n; m++) for (let i = 0; i < n; i++) { if (!(m & (1 << i))) continue; const rest = m & ~(1 << i); if (!rest) { T[m * n + i] = M[i][n]; continue; } let b = 1e9; for (let k = 0; k < n; k++) if (rest & (1 << k)) { const d = M[i][k] + T[rest * n + k]; if (d < b) b = d; } T[m * n + i] = b; }
  }
  /** The whole way that is left. It does not depend on which place somebody happens to head for, so nobody gains by changing their mind. */
  private rest(e: Entry, p: V3, at?: Spot): number {
    const n = this.cps.length - 1, T = this.togo; if (!T) return (this.need - e.count - 1) * this.avg + e.dist; let m = 0; for (let i = 0; i < n; i++) if (!e.taken[i]) m |= 1 << i; if (!m) return e.dist;
    let b = 1e9; for (let i = 0; i < n; i++) if (m & (1 << i)) { const c = this.cps[i], d = this.nav.distance(c.field, c.goal, p, at) + T[m * n + i]; if (d < b) b = d; } return b;
  }
  /** After somebody has chosen another place: how far is that one? */ again(e: Entry, p: V3): void { if (!e.finished && e.mn !== e.next) this.measure(e, p); }
  private measure(e: Entry, p: V3): void {
    const same = e.mn === e.next; e.mn = e.next;
    const c = this.cps[e.next]; if (!c) return; const at = this.nav.snap(p, undefined, 90) ?? undefined, moved = Math.hypot(p.x - e.mx, p.z - e.mz), was = e.left; e.mx = p.x; e.mz = p.z; e.firm = at && at.dist < this.nav.edges[at.edge].half + 3 && Math.abs(this.nav.pointAt(this.nav.edges[at.edge], at.s, Q).y - p.y) < 4 ? e.firm + 1 : 0;
    // under a bridge or beside another road the nearest road is for a moment the wrong one, and the next place seems to be round the corner (Flash Flood: 900 m, 100 m, 900 m). A jump has to last for eight looks before it counts, and what it wins then
    // comes in over a few seconds: metres run, they do not jump
    const road = this.nav.distance(c.field, c.goal, p, at), on = same && e.mc === e.count, d = e.dist, far = on && Math.abs(road - d) > moved * 1.5 + 6; e.leap = far ? e.leap + 1 : 0; const hold = far && e.leap <= 8;
    e.dist = !far ? road : hold ? (road < d ? Math.max(road, d - moved) : d) : road < d ? Math.max(road, d - moved * 1.5 - 6) : road; let now = !this.scramble ? e.dist : hold ? (road < d ? was - moved : was) : this.rest(e, p, at);
    // in the sea or in the air another road may be the nearest one, half a lap further on: nobody gets ahead faster than they drive, until they really are on that road
    if (e.mc === e.count && e.firm < 8 && now < was - moved * 1.5 - 6) now = Math.max(now, was - moved);
    // far out on the grass or the sand no road leads on: there only those metres count that really bring the car nearer, and whoever cuts across in the wrong direction falls back while they do it
    const air = Math.hypot(p.x - c.x, p.z - c.z); if (same && e.mc === e.count && e.firm < 8 && (!at || at.dist > this.nav.edges[at.edge].half + 12)) now = Math.max(now, was + air - e.air); e.air = air; e.mc = e.count; e.left = now; let left = now; const n = this.cps.length;
    if (this.scramble) { e.total = this.length - e.left; } else { for (let k = e.count + 1; k < this.need; k++) left += this.M[(k - 1) % n][k % n]; e.total = this.length - left; }
    if (e.total > e.best) e.best = e.total;
  }
  /** Who is in front? Checkpoints first, then metres by road to the next one, in a scramble everybody's own. */
  ahead(a: Entry, b: Entry): boolean { return a.finished !== b.finished ? a.finished : a.finished ? a.time < b.time : a.count !== b.count ? a.count > b.count : this.scramble ? a.dist < b.dist : a.left < b.left; }

  /** A round trip through everything that is still open (exact, up to 11 of them), the closing one last. `noise` 0..1 = how badly the distances are guessed. */
  tour(p: V3, e: Entry | null, noise: number, seed: number): number[] {
    const last = this.cps.length - 1, todo: number[] = []; for (let i = 0; i < last; i++) if (!e || !e.taken[i]) todo.push(i); const n = todo.length; if (!n) return [last];
    const guess = (d: number, i: number, k: number) => { const h = Math.sin((i + 1) * 37.7 + (k + 2) * 91.3 + seed * 17.1) * 9643.31; return d * (1 + noise * ((h - Math.floor(h)) * 2 - 1)); }, from = todo.map((i) => guess(this.nav.distance(this.cps[i].field, this.cps[i].goal, p), -1, i));
    if (n > 11) { const out: number[] = [], left = new Set(todo); let at = -1; while (left.size) { let b = -1, bd = Infinity; for (const i of left) { const d = at < 0 ? from[todo.indexOf(i)] : guess(this.M[at][i], at, i); if (d < bd) { bd = d; b = i; } } out.push(b); left.delete(b); at = b; } return [...out, last]; }
    const full = (1 << n) - 1, best = new Float64Array((full + 1) * n).fill(Infinity), prev = new Int8Array((full + 1) * n).fill(-1); for (let i = 0; i < n; i++) best[(1 << i) * n + i] = from[i];
    for (let m = 1; m <= full; m++) for (let i = 0; i < n; i++) { const c = best[m * n + i]; if (c === Infinity) continue; for (let k = 0; k < n; k++) { if (m & (1 << k)) continue; const q = (m | (1 << k)) * n + k, d = c + guess(this.M[todo[i]][todo[k]], todo[i], todo[k]); if (d < best[q]) { best[q] = d; prev[q] = i; } } }
    let at = 0, bd = Infinity; for (let i = 0; i < n; i++) { const d = best[full * n + i] + this.M[todo[i]][last]; if (d < bd) { bd = d; at = i; } } const out = [last]; let m = full; while (at >= 0) { out.push(todo[at]); const q = prev[m * n + at]; m &= ~(1 << at); at = q; } return out.reverse();
  }
  /** Length of an order, for tests and for judging a tour. */
  lengthOf(order: readonly number[], p: V3): number { let l = this.nav.distance(this.cps[order[0]].field, this.cps[order[0]].goal, p); for (let i = 1; i < order.length; i++) l += this.M[order[i - 1]][order[i]]; return l; }
}

// ------------------------------------------------------------------ one driver's own way through it
/** Some checkpoints lie on a shortcut: then even the most careful driver has to take it. */
const ANY: Taste = { cut: () => 1.5 }, /** The same for the player's arrow: no U-turns on the way when half a kilometre more avoids them. */ OPEN: Taste = { ...ANY, flip: 16 };
const RULE = new Ruler(), /** Reasons for a new way that mean: a corner was not driven. */ MISSED = new Set(['past', 'off', 'missed', 'turned']);
export const newWhere = (strip: Strip): Where => ({ strip, s: 0, side: 0, d: 0, lap: 0, total: 0, best: 0, off: false, offT: 0, ver: 0, look: 0 });
/** The strip a driver is on: from a little behind the car, through the next checkpoint, to the one after. Grows as checkpoints fall; planned anew when thrown off it. */
export class Way {
  strip: Strip | null = null; at: Where | null = null; /** Checkpoints still to take, in this driver's order. */ order: number[] = []; /** Where the planned ones lie on the strip. */ marks: { cp: number; s: number }[] = []; /** Shortcuts on the strip. */ cuts: { cut: Cut; s0: number; s1: number }[] = [];
  /** How often it had to think again, and why the last time. */ plans = 0; why = ''; /** ms the last plan took. */ ms = 0; /** Seconds beside the road, over several plans: past about six it is not coming back by itself. */ lost = 0;
  /** The player's arrow: metres to the middle of the nearest road of all. */ near = 0;
  /** The player's arrow: the car is off the roads (yard, beach). The way then stays as it is until it is back on one. */ wild = false;
  /** Metres the last growth cut off at the back, so that a driver can carry over what it knew. -1 = everything is new. */ shifted = -1;
  /** Alleys the player drove past although the arrow pointed into them. */ private sour = new Set<Cut>();
  /** The roads on the strip. */ get roadsNow(): readonly number[] { return this.roads; }
  private roads: number[] = []; private s0 = 0; private s1 = 0; private tail: V3 | null = null; /** Standing off the road (beach, roof, yard): begin here. */ private head: V3 | null = null; private open = false; private count = -1; private ver = -1; private cool = 0; private backT = 0; private strayed = false; /** This way begins by turning round, so the car is allowed to point the wrong way. */ private flip = false;
  constructor(readonly race: OpenRace, readonly entry: Entry, public taste: Taste, /** This is the player's arrow, not a driver: no racing line, one leg more, the nearest place first. */ private plain = false, /** How badly it plans a scramble. */ private sloppy = 0) {}

  /** For the player's arrow: which road can be reached from here (src/modes/streets.ts). Rivals never leave the roads for long. */ foot: ((v: Vehicle, h: number) => Spot | null) | null = null;

  /** Scramble: this one next, whatever was planned before. */
  choose(i: number, v: Vehicle): boolean { this.order = this.plain ? this.race.nearest(this.entry, v.pos, points(v), v.speed, i) : this.race.tourFrom(i, this.entry); this.count = this.entry.count; return this.plan(v, 'choice'); }
  /** Chooses an order and the first stretch. False when no road is near. */
  begin(v: Vehicle): boolean { this.sort(v, this.plain ? Infinity : v.speed); this.count = this.entry.count; return this.plan(v, 'start', this.plain || v.speed < 3); /* the grid looks the right way: nobody begins by turning round, not even where the other way is shorter */ }
  private sort(v: Vehicle, speed = v.speed): void { const R = this.race, e = this.entry, n = R.cps.length; if (R.scramble && this.plain) this.order = R.nearest(e, v.pos, points(v), speed); else if (R.scramble) this.order = R.tour(v.pos, e, this.sloppy, (this.taste.seed ?? 0) + 1); else { this.order.length = 0; for (let k = e.count; k < R.need; k++) this.order.push(k % n); } }

  /** Every step. True when the strip changed: the driver must take the new line. `may` = there is time to plan in this step. */
  update(v: Vehicle, dt: number, may = true): boolean {
    const e = this.entry, N = this.race.nav; if (this.cool > 0) this.cool -= dt; if (!this.strip || !this.at) return may && this.cool <= 0 && this.plan(v, 'none'); this.project(v, dt); if (!may) return false; const a = this.at;
    if (e.count !== this.count) { // took one. As planned? Then only the far end grows
      const planned = !e.finished && e.count === this.count + 1 && (!this.race.scramble || !!e.taken[this.order[0]]); this.count = e.count; if (e.finished) { this.order.length = 0; this.marks.length = 0; return false; }
      if (planned) this.order.shift(); else this.sort(v); if (this.race.scramble && this.order.length) e.next = this.order[0]; if (planned && !a.off && this.marks.length > 1) { this.marks.shift(); this.grow(); return true; } return this.plan(v, planned ? 'next' : 'other');
    }
    if (this.plain && rounding(v, this.out)) { this.backT = a.offT = 0; return false; } /* the sign does not change its mind in the middle of a corner */ const last = this.plain && this.order.length <= 1 && !!this.marks[0] && this.marks[0].s - a.s < 150 && !a.off; /* nor right before the finish: there the direct way stays, also over wreckage */
    if (this.ver !== N.version && !last) return this.plan(v, 'map'); if (this.cool > 0 || e.finished || v.wrecked) return false; const m = this.marks[0];
    if (this.wild) { this.backT = a.offT = 0; this.strayed = true; return false; } if (this.strayed) { this.strayed = false; const S = this.strip, q = RULE.scan(S, v.pos.x, v.pos.z, Math.max(0, a.s - 60), Math.min(S.len, m ? m.s + 20 : S.len, a.s + 380)); a.s = a.d = q.s; a.side = q.side; } // back on the way, somewhere further along
    if (this.plain) { const S = this.strip, turned = v.speed > 7 && Math.abs(wrapPi(S.heading(a.s) - points(v))) > 1.9; this.backT = turned ? this.backT + dt : 0; if (!turned && v.speed > 7) this.flip = false; if (this.backT > 0.3 && !this.flip) return this.plan(v, 'turned'); } // the sign must not talk about a way the car has left
    if (a.off && a.offT > (this.plain ? 0.25 : 0.8) && v.grounded > 0) return this.plan(v, 'off'); if (m && a.s > m.s + 24) return this.plan(v, 'missed'); if (a.s > this.strip.len - 12) return this.plan(v, 'end'); return false;
  }
  private project(v: Vehicle, dt: number): void {
    const S = this.strip!, a = this.at!; let q = RULE.project(S, v.pos.x, v.pos.z, a.s); if (q.err > 2.5) q = RULE.scan(S, v.pos.x, v.pos.z, Math.max(0, a.s - 50), Math.min(S.len, a.s + 70)); a.s = a.d = q.s; a.side = q.side; a.total = this.entry.total; a.best = this.entry.best; a.lap = this.entry.lap - 1;
    const wide = Math.abs(q.side) - S.read(S.half, q.s); a.off = wide > 2.5 || q.err > 4; if (a.off && this.plain && q.err <= 4 && (this.near > Math.abs(q.side) - 4 || this.across(v, q.side, S.heading(q.s)))) a.off = false; /* beside the way, and no other road is nearer, or only the other half of the same divided road: still on the way */ a.offT = a.off ? a.offT + dt : 0; this.lost = a.off || Math.abs(q.side) > S.read(S.half, q.s) + 1 ? this.lost + dt : Math.max(0, this.lost - dt * 3);
  }
  /** Metres beyond the edge of the way. */ private get out(): number { const S = this.strip, a = this.at; return S && a ? Math.abs(a.side) - S.read(S.half, a.s) : 0; }
  /** On the other half of a divided road, going the same way as before. That is no reason for a U-turn at the next gap: just back over to the own half. */
  private across(v: Vehicle, side: number, h: number): boolean { return across(this.race.nav, v, side, h); }
  /** The corner is behind the car and it did not turn: another way, at once. */
  past(v: Vehicle): boolean { return this.cool <= 0 && !rounding(v, this.out) && !v.wrecked && !this.entry.finished && this.plan(v, 'past'); }
  /** From scratch, from where the car is. `straight`: it was just put on the road facing the right way, so the way must not begin with turning round. */
  plan(v: Vehicle, why: string, straight = false, /** No sensible way round: the way begins the other way, and the car has to turn. */ flip = false): boolean {
    if (this.plain && this.at && MISSED.has(why)) for (const c of this.cuts) if (Math.abs(c.s0 - this.at.s) < 70) this.sour.add(c.cut); // it did not get into that alley: next time another way, when there is one
    const t0 = performance.now(), N = this.race.nav, h = facing(v, 7) + (flip ? Math.PI : 0), t = (straight ? put(N, v.pos, h) : null) ?? this.foot?.(v, h) ?? N.snap(v.pos, h, 70) ?? N.snap(v.pos, h, 230), s = t && this.plain ? half(N, t, v.pos, h) : t; this.cool = this.plain ? 0.45 : 1.1; this.backT = 0; this.why = why; this.plans++; if (this.race.scramble && this.order.length && !this.entry.finished) this.entry.next = this.order[0]; if (!s || !this.order.length) return false;
    const roll = this.plain ? Math.max(0, v.vel.x * v.fwd.x + v.vel.z * v.fwd.z) : v.speed /* sliding backwards out of a crash is not being fast */, sp = straight || flip ? Infinity : roll; let r = this.plain ? timely(N, s, this.aimed(s, 0, sp), this.taste, sp, this.sour, true) : this.leg(s, 0, sp);
    if (this.plain && !straight && !flip) { /* the wrong way round on its own half of a divided road: there it can turn on the spot, too, and need not look for the next gap */ const o = N.snap(v.pos, undefined, 9, true), e = o && N.edges[o.edge]; if (o && e!.split && Math.abs(o.side) < e!.half + 1 && Math.cos(N.headingAt(e!, o.s) - h) < -0.3) { const q = guided(N, o, this.aimed(o, 0, Infinity), this.taste, Infinity, this.sour); if (q && (!r || q.len + detour(roll) < r.len)) r = q; } } if (!r) return false; this.flip = r.edges[0] !== s.edge; this.roads = r.edges; const away = s.dist > N.edges[s.edge].half + 6; this.head = away ? { ...v.pos } : null; this.s0 = away ? Math.min(N.edges[r.edges[0]].len - 4, r.s0 + s.dist * 0.7) : Math.max(0, r.s0 - 16); this.s1 = r.s1; this.tail = r.tail; this.open = !r.tail; this.marks = [{ cp: this.order[0], s: 0 }];
    this.further(); if (this.plain) this.further(); this.build(); this.at ??= newWhere(this.strip!); this.at.strip = this.strip!; this.at.s = RULE.scan(this.strip!, v.pos.x, v.pos.z, 0, Math.min(90, this.strip!.len)).s; this.at.offT = 0; this.at.off = false; this.ms = performance.now() - t0; return true;
  }
  /**
   * A rival's way to the k-th place from here, chosen with the leg after it in mind: nobody turns round on the spot at a checkpoint, so coming in from the wrong side can cost half a kilometre behind it
   * (Nana, 16 seconds in one go). Only when that is so are the other ways in looked at.
   */
  private leg(s: Spot, k: number, speed: number): Route | null {
    const R = this.race, N = R.nav, g = R.cps[this.order[k]].goal, r = own(N, s, g, this.taste, speed); if (!r || g.off || k + 1 >= this.order.length) return r; const n = R.cps[this.order[k + 1]].goal, on = (q: Route): number => N.find({ edge: q.edges[q.edges.length - 1], s: q.s1, side: 0, dist: 0 }, n, PLAIN, Infinity)?.len ?? 5000;
    const a = on(r); if (a < R.between(this.order[k], this.order[k + 1]) * 1.15 + 80) return r; let best = r, bl = r.len + a - 40; for (let i = 0; i < g.spots.length && i < 8; i++) { const p = g.spots[i]; if (p.edge === r.edges[r.edges.length - 1]) continue; const q = N.find(s, { ...g, spots: [p] }, PLAIN, speed); if (!q || q.len >= bl) continue; const l = q.len + on(q); if (l < bl) { bl = l; best = q; } } return best;
  }
  /**
   * The same foresight for the player's arrow: into a place from the side the next leg goes on from. Without it the sign sent people into Night Market by the wrong street and then 680 m round the block, where the others drove 306 (eleven of
   * twenty-six courses had such a place). The straight way in stays unless the other one really is worth it: a place in plain sight and an arrow that turns off before it must have a reason.
   */
  private aimed(s: Spot, k: number, speed: number): Goal {
    const R = this.race, N = R.nav, g = R.cps[this.order[k]].goal; if (R.scramble || g.off || k + 1 >= this.order.length) return g; const G = outside(N, g, this.taste), r = guided(N, s, G, this.taste, speed, this.sour); if (!r) return g; const i = this.order[k], j = this.order[k + 1], last = r.edges[r.edges.length - 1], at = G.spots.find((q) => q.edge === last && Math.abs(q.s - r.s1) < 1); if (!at) return g;
    const a = r.len + R.onward(i, j, at, this.taste); if (a - r.len < R.between(i, j) * 1.15 + SPARE) return g; let bl = a - SPARE, best: Spot | null = null; for (const p of G.spots.slice(0, 8)) { if (p === at || p.edge === at.edge) continue; const on = R.onward(i, j, p, this.taste); if (on >= bl) continue; const q = guided(N, s, { ...G, spots: [p] }, this.taste, speed, this.sour); if (q && q.len + on < bl) { bl = q.len + on; best = p; } }
    return best ? { ...G, spots: [best] } : g;
  }
  /** The leg after the ones on the strip, or a run-out behind the flag. */
  private further(): void {
    if (!this.open) return; const N = this.race.nav, k = this.marks.length, from = { edge: this.roads[this.roads.length - 1], s: this.s1, side: 0, dist: 0 }; const last = k >= this.order.length, r = last ? N.onward(from.edge, from.s, 170) : this.plain ? guided(N, from, this.aimed(from, k, Infinity), this.taste, Infinity, this.sour) : this.leg(from, k, Infinity); if (last) this.open = false; if (!r) { this.open = false; return; }
    for (let i = 1; i < r.edges.length; i++) this.roads.push(r.edges[i]); this.s1 = r.s1; if (!last) { this.marks.push({ cp: this.order[k], s: 0 }); this.tail = r.tail; if (r.tail) this.open = false; }
  }
  private grow(): void {
    const t0 = performance.now(), E = this.race.nav.edges, a = this.at!, was = this.marks[0].s;
    // roads that lie well behind are dropped
    let end = E[this.roads[0]].len - this.s0; if (this.head && a.s > 90) this.head = null; while (this.roads.length > 2 && end < a.s - 70) { this.head = null; this.roads.shift(); this.s0 = 0; end += E[this.roads[0]].len; }
    this.further(); this.build(); const off = was - this.marks[0].s; a.strip = this.strip!; a.s = clamp(a.s - off, 0, this.strip!.len); this.shifted = off; this.ms = performance.now() - t0;
  }
  /** Metres on the strip before the road begins: standing on a beach or in a yard, the way starts there. */ mouth = 0;
  private build(): void {
    const N = this.race.nav, E = N.edges, pts: CoursePoint[] = [], raw: { cut: Cut; i0: number; i1: number }[] = []; let s1 = this.s1; if (this.tail) s1 = Math.max(0, s1 - Math.hypot(this.tail.x - N.pointAt(E[this.roads[this.roads.length - 1]], s1, T).x, this.tail.z - T.z) * 1.6); // leave the road on a slant
    if (this.head) pts.push({ ...this.head, half: 7 }); N.trace({ edges: this.roads, s0: this.s0, s1, time: 0, len: 0, tail: this.tail }, pts, raw); const S = (this.strip = new Strip(pts, false, null, 0, -20, this.plain, 0.34)), K = S.knots, at = (i: number) => K[Math.min(i, K.length - 1)]; this.shifted = -1; this.ver = N.version; this.mouth = this.head && pts.length > 1 ? Math.hypot(pts[1].x - pts[0].x, pts[1].z - pts[0].z) : 0;
    let s = 0; for (const m of this.marks) s = m.s = nearest(S, this.race.cps[m.cp], s); this.cuts = raw.map((c) => ({ cut: c.cut, s0: at(c.i0), s1: at(c.i1) }));
  }
}
/** Metres that a way into a place from another side has to save in all before the player's arrow takes it. */ const SPARE = 90;
/** The quickest way for anybody, with the short cuts that everybody's metres are counted through. */ const PLAIN: Taste = { cut: (c) => (c.risk <= 0.55 ? 1 : 3) };
/**
 * A rival's own way: by taste, as long as it is not much longer than the quickest one. A taste for empty streets or for ramps may cost a moment, not the race:
 * Prudence lost a duel by 27 seconds without one mistake, only by going round the block.
 */
export function own(N: Nav, s: Spot, goal: Goal, taste: Taste, speed: number): Route | null {
  const r = N.find(s, goal, taste, speed), q = N.find(s, goal, PLAIN, speed); return r && q && r.len > q.len * 1.08 + 25 ? q : r ?? q ?? N.find(s, goal, ANY, speed);
}
/** Where a car is going. In reverse that is where its nose points, not where it rolls: nobody wants to be sent on backwards. */
export function facing(v: Vehicle, from = 7): number { return v.speed > from && v.vel.x * v.fwd.x + v.vel.z * v.fwd.z > 0 ? headingOf(v.vel.x, v.vel.z) : headingOf(v.fwd.x, v.fwd.z); }
const points = (v: Vehicle): number => facing(v);
/** On the other half of a divided road, going the same way as before: `side` = metres beside the way, h = its heading. */
export function across(N: Nav, v: Vehicle, side: number, h: number): boolean { if (Math.abs(side) > 28 || Math.abs(wrapPi(points(v) - h)) > 1.2) return false; const t = N.snap(v.pos, undefined, 14, true); return !!t && !!N.edges[t.edge].split && Math.cos(N.headingAt(N.edges[t.edge], t.s) - h) < -0.8; }
/** The road a car was just put on: a street, unless it stands well beside every street and on a track. */
function put(N: Nav, p: V3, h: number): Spot | null { const s = N.snap(p, h, 40, true); if (s && s.dist <= N.edges[s.edge].half + 6) return s; const c = N.snap(p, h, 12); return c && c.dist <= N.edges[c.edge].half ? c : s; }
/** On a divided road the half that runs the way the car is pointing, also when it has drifted over to the other one. */
export function half(N: Nav, s: Spot, p: V3, h: number): Spot {
  const e = N.edges[s.edge], against = (q: Spot): boolean => Math.cos(N.headingAt(N.edges[q.edge], q.s) - h) < 0.3; if (!e.split || !against(s)) return s;
  let best = s, d = 28; for (const q of N.around(p, d)) if (N.edges[q.edge].split && q.dist < d && !against(q)) { d = q.dist; best = q; } return best;
}
/** Where an alley begins at a checkpoint on a street, the arrow stays on the street: the way from there on must not begin in the alley. */
const doors = new WeakMap<Goal, { t: Taste; g: Goal }>();
function outside(N: Nav, g: Goal, t: Taste): Goal { let o = doors.get(g); if (o?.t !== t) { const S = g.spots.filter((q) => { const c = N.edges[q.edge].cut; return !c || t.cut?.(c) === 1; /* one that the sign knows in this race */ }); doors.set(g, (o = { t, g: S.length && S.length < g.spots.length ? { ...g, spots: S } : g })); } return o.g; }
/** Streets for the player's arrow, but not at any price: where a track, a river bed or the beach saves a good deal of the way, it is the way. */
export function guided(N: Nav, s: Spot, goal: Goal, taste: Taste, speed: number, /** Tracks and alleys whose mouth was missed before. */ sour?: ReadonlySet<Cut>): Route | null {
  goal = outside(N, goal, taste); const r = N.find(s, goal, taste, speed), q = N.find(s, goal, sour?.size ? { cut: (c) => (sour.has(c) ? 9 : 1.5), flip: 16 } : OPEN, speed); return r && q && r.len <= Math.max(q.len * 1.35 + 90, q.len + 400) ? r : q ?? r;
}
/** Metres on a route to the first corner of more than 35 degrees at a crossing. */
function firstTurn(N: Nav, r: Route): number { const E = N.edges; let d = E[r.edges[0]].len - r.s0; for (let i = 1; i < r.edges.length; i++) { const a = E[r.edges[i - 1]], b = E[r.edges[i]]; if (Math.abs(wrapPi(b.h0 - a.h1)) > 0.61) return d - 16; d += b.len; } return Infinity; }
const alleys = (N: Nav, r: Route): boolean => r.edges.some((e) => !!N.edges[e].cut);
/** Metres a way ahead may be longer before the arrow says TURN ROUND instead. In a race: about what braking, turning on the spot and getting going again costs in time. For a car that has just been turned round by a crash that is next to nothing, and a block of
 * 500 m would be ten seconds (the checkpoint lay 81 m away, and the sign sent it off to the other side). */
const detour = (speed: number, race = true): number => (!race ? (speed < 4 ? 250 : 500) : speed < 14 ? 130 : speed < 22 ? 280 : 500);
/**
 * A new way for a car that is moving. An order has to come 3.5 seconds before the corner, or 150 m: whatever comes sooner is not asked for any more, the way
 * goes straight on and takes the next one. And nobody is sent back while the way ahead is not much longer.
 */
export function timely(N: Nav, s: Spot, goal: Goal, taste: Taste, speed: number, sour?: ReadonlySet<Cut>, race = false): Route | null {
  const r = guided(N, s, goal, taste, speed, sour); if (!r || speed === Infinity) return r; const back = r.edges[0] !== s.edge, notice = speed < 3 ? 0 : speed < 9 ? 28 : clamp(speed * 3.5, 60, 300); if (!back && (r.len < 60 || firstTurn(N, r) >= Math.min(notice, 150 + speed))) return r;
  const on = N.onward(s.edge, s.s, Math.max(notice, 20)), q = on && guided(N, { edge: on.edges[on.edges.length - 1], s: on.s1, side: 0, dist: 0 }, goal, taste, Infinity, sour); if (!q || q.edges[0] !== on.edges[on.edges.length - 1] || (alleys(N, q) && !alleys(N, r))) return r; /* and nobody is sent into an alley for it */ const len = on.len + q.len;
  return len > r.len + (back ? detour(speed, race) : 500) ? r : { edges: [...on.edges, ...q.edges.slice(1)], s0: on.s0, s1: q.s1, time: on.time + q.time, len, tail: q.tail };
}
const T: V3 = { x: 0, y: 0, z: 0 }, Q: V3 = { x: 0, y: 0, z: 0 };
/** First place at or after s where the strip comes closest to p (a way may pass the same corner twice). */
function nearest(S: Strip, p: V3, from: number): number { let b = 1e18, bs = from; for (let i = Math.floor(from / S.step); i < S.n; i++) { const d = (S.x[i] - p.x) ** 2 + (S.z[i] - p.z) ** 2; if (d < b) { b = d; bs = i * S.step; } else if (b < 81 && d > b + 900) break; } return bs; }
