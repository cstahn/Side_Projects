/**
 * TRAFFIC: driverless pods that fill the streets around the player.
 *
 * Every pod follows the lane graph (src/world/lanes.ts) and thinks 20 times a second: who is in front, is the light green,
 * is the junction free, can I get round that wreck, is somebody about to hit me. In between it only follows its plan, which is cheap.
 * Live pods are driven through `v.input` plus exact speed and yaw on their body. The moment the vehicles module marks one `loose` or `wrecked`,
 * physics owns it: here it becomes an obstacle, and is mended or recycled later.
 *
 * Streaming: pods appear 110 m or more away (72 m behind a building), and only where the camera cannot see them pop in. A scout looks at every street
 * the player could be in within a few seconds and keeps each of them stocked.
 *
 * Extra things beyond ITraffic: hunt(v, victim, seconds) sends one pod after somebody (RUSH HOUR); pods (state of every driver, `why` says what it
 * waits for); ms (cost of the last step); place(def, laneId, s) and streaming = false for tests and staged scenes.
 * Who does what after a crash: vehicles sets `loose` / `wrecked`, traffic mends lightly bumped pods after 4 to 8 s at rest and recycles wrecks unseen.
 */
import type { Game, ITraffic } from '../core/contracts';
import { Layer } from '../core/contracts';
import type { V3, Vehicle, VehicleDef } from '../core/types';
import { approach, clamp, headingOf, wrapPi } from '../core/math';
import { graphLanes, type GraphLane } from '../world/lanes';
import { BOTTLE_PAINT, isBottles } from '../vehicle/cookoff';
import { ahead, Lead, onLane, Pod, probe, rollTemper, type PathPoint, type Seen } from './pod';

// ---- population
/** NEAR: new cars keep this distance (CLOSE when a building hides them for sure). SEEN: in plain view they must be this far. FAR: beyond it they are taken away. */
const MAX = 26, CLOSE = 72, NEAR = 110, SEEN = 170, FAR = 220, THINK = 3, /** At full boost both move out by this much, so that oncoming cars are there three seconds ahead instead of popping up in front of you. */ REACH = 100;
/** Chance of each vehicle type. Types that the vehicles module does not know are skipped. */
const MIX: Record<string, number> = { sedan: 32, hatch: 25, taxi: 15, van: 13, boxtruck: 8, bus: 5 };
const HEAVY_EVERY = 26, HEAVY_MORE = 16; // seconds between heavies: at least, and at most so many more. Two of three are fuel tankers
/** Seconds between lorries with gas bottles (vehicle/cookoff.ts knows them by their paint): the next box truck after that is one. */ const BOTTLES_EVERY = 34, BOTTLES_MORE = 24;
/** Paint for ordinary cars: glossy night colours, a few loud ones. */
const PAINT = [0xc4c7ca, 0x15171a, 0x22355c, 0x741420, 0x2c4a4d, 0x4a4d52, 0x8a4328, 0x33483a, 0x7a7f85, 0xb7a27c, 0x4b7391, 0xe4e4e0, 0x9a9da0, 0x1d2126, 0xe4e4e0];
const VAN = [0xe6e6e2, 0xd6d7d6, 0x2b4a68, 0x8f4527, 0x3a3e42], TRUCK = [0xe6e6e2, 0x30465f, 0x6e2b26, 0x38524a], GLOW = [0, 0xdfe8ff, 0, 0];

const RANK = { straight: 0, right: 1, left: 2, uturn: 3 } as const;
const pt = (): PathPoint => ({ x: 0, y: 0, z: 0, dx: 0, dy: 0, dz: -1 });

export function createTraffic(g: Game): Traffic { return new Traffic(g); }

export class Traffic implements ITraffic {
  readonly id = 'traffic';
  density = 1;
  readonly pods: Pod[] = [];
  /** ms of the last step, for budgets. */ ms = 0;
  private free: Pod[] = [];
  private L: GraphLane[] = []; private src: unknown = null; private sideBySide: number[][] = []; /** Road lanes that only lead to a dead end. */ private blind: boolean[] = [];
  private held: Pod[][] = [];                 // connector lane id -> pods that may drive through it now
  private byVehicle = new Map<Vehicle, Pod>();
  private on = true; private frame = 0; private fill = true; private slot = 0;
  private spawnT = 0; private heavyT = 6; private bottleT = 12; private checkT = 0; private honkT = 0; private turnOf = 0; private clock = 0;
  private T = pt(); private see: Seen = { ds: 0, lat: 0, eL: 0, eW: 0, v: 0 }; private ol = { s: 0, lat: 0 };
  private lv = { x: 0, y: 0, z: 0 }; private av = { x: 0, y: 0, z: 0 }; private o1: V3 = { x: 0, y: 0, z: 0 }; private o2: V3 = { x: 0, y: 0, z: 0 };
  private cars: { def: VehicleDef; w: number }[] = []; private heavies: VehicleDef[] = [];
  private at = { pos: { x: 0, y: 0, z: 0 }, dir: { x: 0, y: 0, z: 0 } };

  constructor(private g: Game) {
    const e = g.events;
    e.on('explosion', (x) => this.panic(x.pos, 28 + x.radius * 2.6));
    e.on('setPieceLanded', (x) => this.panic(x.pos, 75));
    e.on('wreck', (x) => { if (x.victim.kind !== 'traffic' || x.force > 0.5) this.panic(x.pos, 24 + 9 * x.force); });
    e.on('impact', (x) => {
      if (x.speed > 11) this.panic(x.point, 24);
      for (const v of [x.a, x.b]) { const p = v && this.byVehicle.get(v); if (p && !p.loose && !v.loose) this.bumped(p); }
    });
  }
  get count(): number { return this.pods.length; }
  setEnabled(on: boolean): void { if (on === this.on) return; this.on = on; if (on) this.fill = true; else this.clear(); }
  reset(): void { this.clear(); this.fill = true; this.heavyT = 6; this.bottleT = 12; this.spawnT = this.checkT = this.honkT = this.clock = 0; this.needy.length = 0; }

  /** Frighten drivers nearby. Some floor it, some freeze, some swerve. */
  panic(pos: V3, radius: number): void {
    for (const p of this.pods) {
      if (p.loose || p.calmT > 0) continue;
      const v = p.v, dx = pos.x - v.pos.x, dz = pos.z - v.pos.z, d = Math.hypot(dx, dz); if (d > radius) continue;
      const rng = this.g.rng, front = (dx * v.fwd.x + dz * v.fwd.z) / (d || 1), side = dx * v.right.x + dz * v.right.z, r = rng.next(), t = p.temper.name;
      if (rng.chance(0.15 + 0.5 * (d / radius))) { p.calmT = 1.5; if (rng.chance(p.temper.honk)) this.honk(p); continue; } // far away: most only look
      const run = front > 0.5 && d < 45 ? 0.12 : t === 'rude' ? 0.75 : t === 'timid' ? 0.35 : 0.5;
      if (r < run) { p.mood = 'flee'; p.moodT = rng.range(2.5, 5.5); p.reckless = rng.chance(t === 'rude' ? 0.7 : 0.4); p.weave = rng.range(0, 6.28); }
      else if (r < run + (t === 'timid' ? 0.45 : 0.25)) { p.mood = 'freeze'; p.moodT = rng.range(1.8, 4); }
      else { p.mood = 'swerve'; p.moodT = rng.range(1.2, 2.4); p.sw = (side > 0 ? -1 : 1) * rng.range(1.4, 3); p.swT = p.moodT; }
      p.reactT = Math.max(p.reactT, p.temper.react * rng.range(0.2, 0.9)); p.calmT = p.moodT + 4;
      if (rng.chance(0.55)) this.honk(p);
    }
  }
  /** Send one live pod after somebody, roads or no roads. It drives normally again afterwards. False if v is not a pod that can drive. */
  /** Horn or lights behind them: pods in front that go the same way move over for a moment. */
  makeWay(from: Vehicle): void {
    const f = from.fwd, r = from.right, rng = this.g.rng; for (const p of this.pods) {
      const v = p.v; if (v.loose || v.wrecked || p.huntT > 0) continue; const dx = v.pos.x - from.pos.x, dz = v.pos.z - from.pos.z, al = dx * f.x + dz * f.z, la = dx * r.x + dz * r.z; if (al < 3 || al > 75 || Math.abs(la) > 5.5 || v.fwd.x * f.x + v.fwd.z * f.z < 0.6) continue;
      p.sw = (la >= -0.3 ? 1 : -1) * rng.range(1.3, 2.1) * (p.hz > 3 ? 0.6 : 1); p.swT = rng.range(1.7, 2.8); p.dodgeT = Math.max(p.dodgeT, 1.5); if (rng.chance(0.3 * p.temper.honk)) this.honk(p);
    }
  }
  hunt(v: Vehicle, victim: Vehicle, seconds: number): boolean {
    const p = this.byVehicle.get(v); if (!p || v.id !== p.id || p.loose || v.loose || v.wrecked || v === victim) return false;
    this.release(p); p.go = false; p.prey = victim; p.preyId = victim.id; p.huntT = seconds; p.mood = 'calm'; p.sw = p.swT = p.offT = p.passD = p.rev = 0; p.gap = p.stopDist = 1e3; return true;
  }
  /** Point it at where the victim is going to be, and floor it. */
  private charge(p: Pod, dt: number): void {
    const v = p.v, t = p.prey!, big = p.hz > 3; p.huntT -= dt; if (!t || t.id !== p.preyId || t.wrecked) p.huntT = 0;
    if (p.huntT <= 0) { p.huntT = 0; p.prey = null; p.cmd = Math.max(0, v.fwdSpeed); this.relocate(p); return; }
    const dx = t.pos.x - v.pos.x, dz = t.pos.z - v.pos.z, d = Math.hypot(dx, dz), u = Math.max(0, Math.abs(v.fwdSpeed - p.cmd) < 1 ? p.cmd : v.fwdSpeed), lead = clamp(d / (u + 8), 0, 1.5), tx = dx + t.vel.x * lead, tz = dz + t.vel.z * lead;
    const e = wrapPi(headingOf(tx, tz) - headingOf(v.fwd.x, v.fwd.z)), want = Math.abs(e) > 0.8 ? 8 : big ? 18 : 25, u1 = approach(u, want, (want > u ? (big ? 5 : 9) : 13) * dt);
    p.a = (u1 - u) / dt; p.cmd = u1; this.move(p, u1, clamp((e * 2.6) / Math.max(u1, 4), -1 / (p.bend * 0.8), 1 / (p.bend * 0.8)), dt);
  }
  private bumped(p: Pod): void { if (p.mood === 'calm') { p.mood = 'freeze'; p.moodT = this.g.rng.range(0.8, 1.8); p.calmT = 3; } this.honk(p); }
  private honk(p: Pod): void { if (p.honkT > 0 || this.honkT > 0 || p.loose) return; p.honkT = this.g.rng.range(2.5, 6); this.honkT = 0.09; this.g.events.emit('honk', { v: p.v }); }

  // ================================================================ every step
  fixedUpdate(dt: number): void {
    if (!this.on || !this.g.vehicles) return;
    const t0 = performance.now(); if (this.src !== this.g.world.lanes) this.learn(); if (!this.L.length) return;
    this.frame++; this.clock += dt; this.honkT -= dt;
    if (this.fill) this.populate();
    for (let i = this.pods.length - 1; i >= 0; i--) {
      const p = this.pods[i], v = p.v; p.age += dt;
      // Somebody else removed it? Car objects are pooled, so by now this one may be a rival. Hands off.
      if (v.id !== p.id || ((this.frame + p.slot) % THINK === 0 && this.g.vehicles.byId(p.id) !== v)) { this.drop(i, false); continue; }
      if (v.loose || v.wrecked) { this.afterCrash(p, dt); continue; }
      if (p.loose) p.loose = false;
      if (p.huntT > 0) { this.charge(p, dt); continue; }
      this.track(p);
      if ((this.frame + p.slot) % THINK === 0) this.think(p, dt * THINK);
      this.drive(p, dt);
    }
    this.stream(dt);
    this.ms = performance.now() - t0;
  }

  /** A new map: look at its lanes once. */
  private learn(): void {
    this.src = this.g.world.lanes; this.L = graphLanes(this.g.world.lanes); this.held = this.L.map(() => []); this.pods.length = 0; this.byVehicle.clear();
    this.blind = this.L.map((l) => l.kind === 'road' && l.next.length > 0 && l.next.every((n) => this.L[n].turn === 'uturn'));
    const bySeg = new Map<number, number[]>(); for (const l of this.L) if (l.kind === 'road' && l.segment >= 0) { const a = bySeg.get(l.segment); if (a) a.push(l.id); else bySeg.set(l.segment, [l.id]); }
    this.sideBySide = this.L.map((l) => bySeg.get(l.segment) ?? [l.id]);
  }

  /** Where am I on my lane? Moves on to the next lane at the end. */
  private track(p: Pod): void {
    const P = p.v.pos; let moved = 0;
    for (let n = 0; n < 12; n++) {
      const l = p.lane, a = l.pts[p.i], b = l.pts[p.i + 1], dx = b.x - a.x, dz = b.z - a.z, L2 = dx * dx + dz * dz || 1e-9, t = ((P.x - a.x) * dx + (P.z - a.z) * dz) / L2;
      if (t > 1 && moved >= 0) {
        if (p.i + 2 < l.pts.length) { p.i++; moved = 1; continue; }
        if (p.next) { this.enter(p, p.next); moved = 1; continue; }
      } else if (t < 0 && p.i > 0 && moved <= 0) { p.i--; moved = -1; continue; }
      const f = clamp(t, 0, 1), sl = l.cum[p.i + 1] - l.cum[p.i], len = Math.sqrt(L2);
      p.s = l.cum[p.i] + f * sl; p.lat = ((P.z - a.z) * dx - (P.x - a.x) * dz) / len; break;
    }
    if (p.tail && p.tail !== p.lane && p.tail !== p.next && p.s - p.hz > 0.5) this.release(p); // the rear bumper has cleared the junction
  }
  private enter(p: Pod, l: GraphLane): void {
    if (l.kind === 'turn' && !p.go) this.hold(p, l); // rolled over the line without permission (pushed, or fleeing): others must still see it
    p.lane = l; p.i = 0; p.s = 0; p.go = false; p.wait = 0; p.stopDist = 1e3; p.next = null; this.choose(p);
  }
  private hold(p: Pod, l: GraphLane): void { if (p.tail) this.release(p); p.tail = l; this.held[l.id].push(p); }
  private release(p: Pod): void { if (!p.tail) return; const h = this.held[p.tail.id], i = h.indexOf(p); if (i >= 0) h.splice(i, 1); p.tail = null; }
  /** Which way next. Not the way that just failed, and seldom into a dead end. */
  private choose(p: Pod, not: GraphLane | null = null): void {
    const n = p.lane.next; if (!n.length) { p.next = null; return; }
    let best = this.L[n[0]], bw = -1;
    for (const id of n) { const l = this.L[id]; if (l === not && n.length > 1) continue; const w = this.g.rng.next() * (l.turn === 'straight' ? 1.5 : 1) * (this.blind[l.next[0] ?? 0] ? (p.hz > 3 ? 0.02 : 0.3) : 1); if (w > bw) { bw = w; best = l; } }
    p.next = best;
  }

  // ================================================================ 20 times a second
  private think(p: Pod, dt: number): void {
    const v = p.v, u = Math.max(0, v.fwdSpeed), rng = this.g.rng, all = this.g.vehicles.list, L = this.L, see = this.see;
    if (Math.abs(p.lat - p.off) > 4.5 && p.lostT <= 0) { p.lostT = 0.5; this.relocate(p); } p.lostT -= dt;
    // timers
    p.honkT -= dt; p.calmT -= dt; p.dodgeT -= dt; p.planT -= dt; p.lcCool -= dt; p.reactT -= dt; if (p.blinkT > 0 && (p.blinkT -= dt) <= 0) p.blink = 0;
    if (p.mood !== 'calm' && (p.moodT -= dt) <= 0) { p.mood = 'calm'; p.reckless = false; }

    // ---- who is in front, and who is about to hit me
    const H = 16 + u * 1.7 + (u * u) / 7; let gap = 1e3, lead: Vehicle | null = null, leadV = 0, leadIs = Lead.None, lat = 0, eW = 0, eL = 0, ds = 0, fast: Vehicle | null = null;
    for (let i = 0; i < all.length; i++) {
      const o = all[i]; if (o === v) continue;
      const dx = o.pos.x - v.pos.x, dz = o.pos.z - v.pos.z, d2 = dx * dx + dz * dz; if (d2 > 14400) continue;
      if (o.speed > 13 && (o.kind !== 'traffic' || o.loose) && p.dodgeT <= 0) { // racers and flying wrecks
        const wx = o.vel.x - v.vel.x, wz = o.vel.z - v.vel.z, w2 = wx * wx + wz * wz, t = -(dx * wx + dz * wz) / (w2 || 1);
        if (t > 0 && t < p.temper.nerve * 1.25 && Math.hypot(dx + wx * t, dz + wz * t) < p.hx + o.def.half.x + 1.3) fast = o;
      }
      const R = H + o.def.half.z; if (d2 > R * R || dx * v.fwd.x + dz * v.fwd.z < -2) continue;
      const op = this.byVehicle.get(o), live = !!op && !op.loose && !o.loose;
      if (!probe(p, L, o, H, u, see)) { // not in the way yet, but it may be moving over into my lane: let it in
        if (!live || op!.lane !== p.lane || op!.offT !== 0 || p.offT !== 0 || p.passD > 0 || op!.s <= p.s) continue;
        see.ds = op!.s - p.s; see.eL = op!.hz; see.eW = op!.hx; see.lat = op!.lat; see.v = Math.max(0, o.fwdSpeed);
      }
      const q = see.ds - p.hz - see.eL; if (q >= gap) continue;
      if (live && op!.lane !== p.lane && p.stuck > 2.5 && u < 0.6 && (v.id < o.id || op!.lead !== v) && op!.stuck > 1.5) continue; // two pods politely blocking each other: one goes
      gap = q; lead = o; leadV = see.v; lat = see.lat; eW = see.eW; eL = see.eL; ds = see.ds;
      leadIs = live ? (op!.mood === 'freeze' && u < 3 ? Lead.Static : Lead.Pod) : o.speed < 2.5 ? Lead.Static : Lead.Pod;
    }
    // something big lying across the road (a fallen crane does not show up in the vehicle list)
    if ((this.frame + p.slot) % (THINK * 5) < THINK) p.wall = this.feel(p, Math.min(52, H));
    if (p.wall < gap) { gap = p.wall; lead = null; leadV = 0; leadIs = Lead.Wall; ds = gap + p.hz; }
    // a danger that was not there a moment ago takes a while to sink in
    const need = leadV < u ? ((u - leadV) * (u - leadV)) / (2 * Math.max(0.5, gap - 1)) : 0, ahead1 = lead ? this.byVehicle.get(lead) : undefined, odd = leadIs === Lead.Static || leadIs === Lead.Wall || (lead !== null && (lead.kind !== 'traffic' || lead.loose || !ahead1 || (ahead1.a < -5.5 && lead.speed > 3)));
    if (need > 2.4 && odd && !p.sudden) { p.sudden = true; p.reactT = p.temper.react * rng.range(0.6, 1.5); if (rng.chance(0.5)) this.honk(p); } else if (need < 1.5) p.sudden = false;
    p.nose = lead && u < 2.5 ? this.noseGap(p, lead) : 0; p.gap = gap; p.lead = lead; p.leadV = leadV; p.leadIs = leadIs;

    // ---- the junction ahead
    const line = p.lane.len - p.s - p.hz, turn = p.next;
    p.vCap = p.lane.kind === 'turn' ? p.lane.speed * (p.mood === 'flee' ? 1.25 : 1) : 1e3;
    if (turn) {
      const real = turn.kind === 'turn' && turn.conflicts.length > 0, vt = turn.kind === 'road' ? turn.speed * 1.2 : p.lane.signal < 0 && real ? Math.min(turn.speed, 8.5) : turn.speed;
      p.vCap = Math.min(p.vCap, Math.sqrt(vt * vt + 5 * Math.max(0, line + p.hz - 1)));
    }
    if (p.go && p.lane.signal >= 0 && line > (u * u) / 8 + 0.8 && !p.reckless && this.g.world.signal(p.lane.signal, p.lane.signalPhase) !== 'go') { p.go = false; this.release(p); } // got held up and lost the green
    if (turn && turn.kind === 'turn' && !p.go && p.lane.kind === 'road') {
      if (line > 70) p.stopDist = 1e3;
      else {
        const ok = this.mayEnter(p, turn, line, u, dt);
        if (ok && line < (u * u) / 9 + u * 0.25 + 2.5) { p.go = true; this.hold(p, turn); }
        p.stopDist = ok ? 1e3 : line;
        if (!ok && p.wait > 7 && p.lane.next.length > 1 && line > -1) { this.choose(p, turn); p.wait = 3; } // this way does not work out, take another
      }
    } else p.stopDist = 1e3;

    // ---- stuck behind something that will not move
    const still = u < 0.5, lp = leadIs === Lead.Pod ? ahead1 : undefined;
    p.queued = p.lane.signal >= 0 && p.stopDist < 900 && this.g.world.signal(p.lane.signal, p.lane.signalPhase) !== 'go' ? line < 12 : !!lp && lp.queued && gap < 6; // waiting for a light is not being stuck
    p.jam = !!lp && !lp.queued && (lp.stuck > 0.8 || (lp.leadIs >= Lead.Static && u < 7));
    p.stuck = !still || p.queued ? 0 : p.mood === 'freeze' ? p.stuck : p.stuck + dt;
    if (p.passD <= 0 && p.offT !== 0) p.offT = 0;
    const dead = leadIs === Lead.Static || leadIs === Lead.Wall;
    if (dead && gap < 10 + u * 2.4 && p.planT <= 0 && p.reactT <= 0 && p.mood !== 'freeze') { p.planT = 0.35; this.goRound(p, lead, ds, lat, eL, eW, u); }
    if (p.jam && gap > 3.6 && p.stuck > 2 && p.planT <= 0 && !p.go && p.lane.kind === 'road' && line > 14) { p.planT = 0.7; const a = rng.chance(0.5) ? 1 : -1; for (const side of [a, -a]) { const to = side < 0 ? p.lane.left : p.lane.right; if (to >= 0 && this.laneFree(p, L[to], u, 0.4)) { this.changeLane(p, L[to]); break; } } }
    if (leadIs === Lead.Static && gap < 3.2 && p.stuck > 2.2 && p.rev <= 0 && this.roomBehind(p, 3.2)) p.rev = this.roomBehind(p, 6) ? 1.7 : 1.1; // back up to get an angle
    else if (p.rev > 0 && !this.roomBehind(p, 1)) p.rev = 0.01;
    if (dead && !p.go && p.stuck > 5 && turn && p.lane.next.length > 1 && gap > line) { this.choose(p, turn); p.stuck = 2; }
    if (p.stuck > 1.6 && rng.chance(dt * (0.12 + 0.45 * p.temper.honk))) this.honk(p);
    // the light is green and the one in front is dreaming
    if (leadIs === Lead.Pod && still && lead && gap < 5) { const q = this.byVehicle.get(lead); if (q && q.wait > 1.2 && q.greenT > 0 && rng.chance(dt * p.temper.honk)) this.honk(p); }

    // ---- change lane: bored, or the one in front is slow
    if (p.lcSide) { if ((p.lcT -= dt) <= 0) { const to = p.lcSide < 0 ? p.lane.left : p.lane.right; if (to >= 0 && !p.go && line > 24 && this.laneFree(p, L[to], u, 0.8)) this.changeLane(p, L[to]); p.lcSide = 0; } }
    else if (p.mood !== 'freeze' && p.lcCool <= 0 && p.offT === 0 && !p.go && p.lane.kind === 'road' && line > 42 && u > 5) {
      const slow = leadIs === Lead.Pod && gap < 26 && leadV < p.lane.speed * p.temper.pace - 3, bored = rng.chance((p.temper.change / 60) * dt);
      if ((slow && rng.chance(dt * (0.25 + p.temper.honk * 0.6))) || bored) {
        const a = rng.chance(0.62) ? -1 : 1; for (const side of [a, -a] as (-1 | 1)[]) { const to = side < 0 ? p.lane.left : p.lane.right; if (to >= 0 && this.laneFree(p, L[to], u, 1.1)) { p.lcSide = p.blink = side; p.lcT = 0.9; p.blinkT = 3; p.lcCool = rng.range(5, 12); break; } }
      }
    }
    if (fast) this.dodge(p, fast);
  }

  /** Permission to cross the stop line: light, give way, and room on the far side. */
  private mayEnter(p: Pod, turn: GraphLane, line: number, u: number, dt: number): boolean {
    const L = this.L, g = this.g, lane = p.lane, light = lane.signal >= 0 ? g.world.signal(lane.signal, lane.signalPhase) : 'go';
    const waiting = u < 1 && line < 9;
    if (p.mood === 'flee' && p.reckless) return true;
    p.why = '';
    if (light === 'stop') { p.why = 'light'; p.halt = true; p.greenT = p.temper.react * (p.temper.name === 'dreamy' ? 1.8 : 0.7); return line < -2.5; }
    if (light === 'slow') { // too late to stop: go on, if nobody is crossing. Decided once, no second thoughts
      if (line < -2.5) return true; if (!p.halt && line > (u * u) / 9 + 0.5) p.halt = true; if (p.halt) { p.why = 'light'; return false; }
    } else p.halt = false;
    if (waiting) { p.wait += dt; if (p.greenT > 0) { p.greenT -= dt; return false; } }
    // cars already in the way keep it
    const mine = RANK[turn.turn], cs = turn.conflicts;
    for (let i = 0; i < cs.length; i++) {
      const c = cs[i], other = L[c.lane], h = this.held[c.lane], tight = c.gap < 2.9 || p.hz > 3; // long vehicles sweep wider than their lane
      for (let k = 0; k < h.length; k++) { const q = h[k]; if (q === p || (!tight && q.hz < 3)) continue; const at = q.lane === other ? q.s : q.lane === L[other.prev[0]] ? q.s - q.lane.len : q.s + other.len; if (at - q.hz < c.o1 + 0.5) { p.why = 'crossing'; return false; } }
      if (tight && lane.signal >= 0 && mine > RANK[other.turn] && p.wait < 9) { // left turns let oncoming traffic pass, until patience runs out
        const from = other.prev[0];
        for (const q of this.pods) if (!q.loose && !q.go && q.next === other && q.lane.id === from && q.v.fwdSpeed > 2.5 && (q.lane.len - q.s) / q.v.fwdSpeed < 4.6 && g.world.signal(q.lane.signal, q.lane.signalPhase) === 'go') { p.why = 'yield'; return false; }
      }
    }
    // do not block the box: the car must fit behind whatever stands on the other side
    const out = L[turn.next[0]]; if (!out) return true;
    const a = out.pts[0], b = out.pts[1], l = Math.hypot(b.x - a.x, b.z - a.z) || 1, dx = (b.x - a.x) / l, dz = (b.z - a.z) / l, all = g.vehicles.list, room = 2 * p.hz + 2.5;
    for (let i = 0; i < all.length; i++) {
      const o = all[i]; if (o === p.v || o.speed > 2.5) continue;
      const rx = o.pos.x - a.x, rz = o.pos.z - a.z; if (rx * rx + rz * rz > 900) continue;
      const al = rx * dx + rz * dz, la = rz * dx - rx * dz; if (al > -2 && al - o.def.half.z < room && Math.abs(la) < p.hx + o.def.half.x + 0.3) { p.why = 'exit full'; return false; }
    }
    return true;
  }

  /** Distance to a fallen set piece in front, or 1000. */
  private feel(p: Pod, far: number): number {
    const T = ahead(p, this.L, far, this.T), dx = T.x - p.v.pos.x, dz = T.z - p.v.pos.z, l = Math.hypot(dx, dz) || 1;
    if ((dx * T.dx + dz * T.dz) / l < 0.985) { far = 17; ahead(p, this.L, far, T); } // the road bends: a long look would only find things beside it
    return this.block(p, T.x - T.dz * p.off, T.y, T.z + T.dx * p.off);
  }
  /** Distance from the bumper to a set piece on the straight line to a point, or 1000. */
  private block(p: Pod, x: number, y: number, z: number): number {
    const v = p.v, o = this.o1, d = this.o2; o.x = v.pos.x + v.fwd.x * p.hz; o.y = v.pos.y + 0.9; o.z = v.pos.z + v.fwd.z * p.hz; const dx = x - o.x, dz = z - o.z, l = Math.hypot(dx, dz); if (l < 2) return 1e3;
    d.x = dx / l; d.y = clamp((y + 0.9 - o.y) / l, -0.4, 0.4); d.z = dz / l; const h = this.g.physics.ray(o, d, l, Layer.SETPIECE); return h ? h.dist : 1e3;
  }

  /** Room in the neighbour lane? `care` scales the gaps a driver wants. */
  private laneFree(p: Pod, to: GraphLane, u: number, care: number): boolean {
    const near = p.s * (to.len / p.lane.len), all = this.g.vehicles.list, ol = this.ol; onLane(to, p.v.pos.x, p.v.pos.z, near, 40, ol); const s = ol.s;
    if (p.temper.name === 'rude') care *= 0.6;
    for (let i = 0; i < all.length; i++) {
      const o = all[i]; if (o === p.v) continue; const dx = o.pos.x - p.v.pos.x, dz = o.pos.z - p.v.pos.z; if (dx * dx + dz * dz > 4900) continue;
      onLane(to, o.pos.x, o.pos.z, s, 60, ol); const op = this.byVehicle.get(o);
      const joining = op && !op.loose && op.lcSide && (op.lcSide < 0 ? op.lane.left : op.lane.right) === to.id; // somebody else is about to take it
      if (!joining && Math.abs(ol.lat) > p.hx + o.def.half.x + 0.45) continue;
      const d = ol.s - s, body = p.hz + o.def.half.z, vo = o.vel.x * p.v.fwd.x + o.vel.z * p.v.fwd.z;
      if (u < 3.5 && (d >= 0 ? d < body + (vo > 3 ? 3 : 6) : -d < body + 2.5 + vo * 3.2)) return false; // pulling out from standstill is slow
      if (d >= 0 ? d < body + (3 + u * 0.45 + Math.max(0, u - vo) * 1.8) * care + (o.loose && o.speed < 3 ? 14 : 0) : -d < body + 2 + 1.5 * care + (vo > u ? ((vo - u) * (vo - u)) / (care < 0.6 ? 8 : 5) + vo * 0.3 : 0)) return false; // could the one behind still brake?
    }
    return true;
  }
  private changeLane(p: Pod, to: GraphLane): void {
    const side = p.lane.left === to.id ? -1 : 1, near = p.s * (to.len / p.lane.len), ol = this.ol; onLane(to, p.v.pos.x, p.v.pos.z, near, 40, ol);
    const w = side * (p.lane.width + to.width) / 2; p.off -= w; p.lat -= w; p.offT = 0; p.passD = 0; p.lane = to; p.s = clamp(ol.s, 0, to.len); p.i = 0; while (p.i < to.pts.length - 2 && to.cum[p.i + 1] < p.s) p.i++;
    p.go = false; p.wait = 0; p.blink = side; p.blinkT = 1.8; p.lcSide = 0; this.choose(p);
  }

  /** A wreck in the way: take the next lane, or squeeze past inside the road, or queue. */
  private goRound(p: Pod, lead: Vehicle | null, ds: number, lat: number, eL: number, eW: number, u: number): void {
    const L = this.L, l = p.lane, line = l.len - p.s - p.hz, all = this.g.vehicles.list, see = this.see;
    if (l.kind === 'road' && !p.go && line > 14 && p.offT === 0) {
      const a = lat > 0 ? -1 : 1; for (const side of [a, -a]) { const to = side < 0 ? l.left : l.right; if (to < 0 || !this.laneFree(p, L[to], u, u < 4 ? 0.35 : 0.7)) continue; if (!lead) { this.g.world.laneAt(L[to], (p.s + ds + 9) * (L[to].len / l.len), this.at); const q = this.at.pos; if (this.block(p, q.x, q.y, q.z) < 900) continue; } this.changeLane(p, L[to]); return; }
    }
    if (!lead) { p.lcCool = 0; return; }
    // squeeze: possible sideways places are just left and right of every wreck nearby
    let nl = 0, nr = 0; for (let k = l.left; k >= 0 && nl < 4; k = L[k].left) nl++; for (let k = l.right; k >= 0 && nr < 4; k = L[k].right) nr++;
    const w = l.width, oncoming = this.sideBySide[l.id].some((x) => L[x].forward !== l.forward), turnRoom = l.kind === 'turn' ? 3 : 0;
    const lo = -(nl * w + w / 2 + (oncoming ? w * 0.9 : 0.9) + turnRoom) + p.hx, hi = nr * w + w / 2 + 1.7 + turnRoom - p.hx, margin = p.hx + 0.55;
    let best = 1e3, bestOff = 0; const far = ds + eL + p.hz + 8, T = (1.2 + far / Math.max(5, u)) * (1 - Math.min(0.5, p.stuck * 0.045)), cand = this.cand; cand.length = 0; cand.push(lat - eW - margin, lat + eW + margin);
    for (let i = 0; i < all.length && cand.length < 10; i++) { const o = all[i]; if (o === p.v || o === lead || o.speed > 2.5) continue; if (Math.hypot(o.pos.x - p.v.pos.x, o.pos.z - p.v.pos.z) < far + 3 && probe(p, L, o, far, u, see, 9)) cand.push(see.lat - see.eW - margin, see.lat + see.eW + margin); }
    for (const c of cand) {
      if (c < lo || c > hi || Math.abs(c - p.off) >= best) continue; let ok = true;
      for (let i = 0; i < all.length; i++) {
        const o = all[i]; if (o === p.v) continue; const dx = o.pos.x - p.v.pos.x, dz = o.pos.z - p.v.pos.z; if (dx * dx + dz * dz > 22500) continue;
        const al = dx * p.v.fwd.x + dz * p.v.fwd.z;
        if (al < 2) { // beside or behind: could it still brake for us?
          const vo = o.vel.x * p.v.fwd.x + o.vel.z * p.v.fwd.z, slow = Math.min(u, 7), body = p.hz + o.def.half.z; if (Math.abs(p.lat + dx * p.v.right.x + dz * p.v.right.z - c) < p.hx + o.def.half.x + 0.4 && -al < body + 2 + (vo > slow ? ((vo - slow) * (vo - slow)) / 6 + vo * 0.5 : 0)) { ok = false; break; }
          continue;
        }
        if (!probe(p, L, o, 150, u, see, 12) || Math.abs(see.lat - c) > p.hx + see.eW + 0.4) continue;
        if (see.ds - see.eL < far || (see.v < -2 && see.ds + see.v * T < far)) { ok = false; break; } // in the way, or coming at us
      }
      if (ok) { best = Math.abs(c - p.off); bestOff = c; }
    }
    if (best < 1e3) { p.offT = bestOff; p.passD = ds + eL + p.hz + 2; p.blink = bestOff < p.off ? -1 : 1; p.blinkT = 1.5; }
  }
  /** Free metres in front of the bumper, the way the car points right now (not along the lane). */
  private noseGap(p: Pod, o: Vehicle): number {
    const f = p.v.fwd, r = p.v.right, dx = o.pos.x - p.v.pos.x, dz = o.pos.z - p.v.pos.z, c = Math.min(1, Math.abs(f.x * o.fwd.x + f.z * o.fwd.z)), sn = Math.sqrt(1 - c * c), h = o.def.half;
    return Math.abs(dx * r.x + dz * r.z) > p.hx + sn * h.z + c * h.x + 0.1 ? 99 : dx * f.x + dz * f.z - (c * h.z + sn * h.x) - p.hz;
  }
  private cand: number[] = [];
  private roomBehind(p: Pod, d: number): boolean {
    for (const o of this.g.vehicles.list) { if (o === p.v) continue; const dx = o.pos.x - p.v.pos.x, dz = o.pos.z - p.v.pos.z, al = -(dx * p.v.fwd.x + dz * p.v.fwd.z), la = Math.abs(dx * p.v.right.x + dz * p.v.right.z); if (al > 0 && al < p.hz + o.def.half.z + d && la < p.hx + o.def.half.z) return false; }
    return true;
  }

  /** Somebody is about to hit us. Late, human, not always clever. */
  private dodge(p: Pod, o: Vehicle): void {
    const v = p.v, rng = this.g.rng, dx = o.pos.x - v.pos.x, dz = o.pos.z - v.pos.z, wx = o.vel.x - v.vel.x, wz = o.vel.z - v.vel.z, w2 = wx * wx + wz * wz || 1, t = -(dx * wx + dz * wz) / w2;
    if (t > p.temper.nerve) return; p.dodgeT = 2.2 + rng.next();
    if (rng.chance(0.35 + 0.5 * p.temper.honk)) this.honk(p);
    const r = rng.next(), miss = (dx + wx * t) * v.right.x + (dz + wz * t) * v.right.z; // where it will pass, + = on my right
    if (r < 0.52) { const away = Math.abs(miss) < 0.25 ? (rng.chance(0.65) ? 1 : -1) : miss > 0 ? -1 : 1; p.sw = away * (rng.chance(0.12) ? -1 : 1) * rng.range(1.1, 2.3); p.swT = rng.range(0.8, 1.5); }
    if (r > 0.3 && r < 0.85 && dx * v.fwd.x + dz * v.fwd.z > 0) { p.mood = 'freeze'; p.moodT = rng.range(0.7, 1.4); }
    else if (r > 0.9) { p.mood = 'flee'; p.reckless = false; p.moodT = 1.6; }
  }
  /** Pushed off its lane but still alive: find the lane that fits its place AND its heading best. */
  private relocate(p: Pod): void {
    const P = p.v.pos, f = p.v.fwd, ol = this.ol, at = this.at; let best: GraphLane | null = null, bs = 0, bc = 260;
    for (const l of this.L) {
      const m = l.pts[l.pts.length >> 1], r = l.len * 0.5 + 16; if (Math.abs(m.x - P.x) > r || Math.abs(m.z - P.z) > r) continue;
      onLane(l, P.x, P.z, l.len / 2, l.len, ol); if (ol.s < -2 || ol.s > l.len + 2 || ol.lat * ol.lat > bc) continue; const s = clamp(ol.s, 0, l.len); this.g.world.laneAt(l, s, at);
      if (Math.abs(at.pos.y - P.y) > 3) continue; const c = ol.lat * ol.lat + (1 - at.dir.x * f.x - at.dir.z * f.z) * 45 + (l === p.lane ? -3 : 0); if (c < bc) { bc = c; best = l; bs = s; }
    }
    if (!best || best === p.lane) { p.off = clamp(p.lat, -9, 9); return; } // its own lane is still the best: just steer back
    this.release(p); p.lane = best; p.s = bs; p.i = 0; while (p.i < best.pts.length - 2 && best.cum[p.i + 1] < bs) p.i++;
    p.go = false; p.offT = p.passD = 0; this.choose(p); if (best.kind === 'turn') this.hold(p, best); this.track(p); p.off = clamp(p.lat, -9, 9);
  }

  // ================================================================ gas, brake, wheel
  private drive(p: Pod, dt: number): void {
    const v = p.v, u0 = Math.abs(v.fwdSpeed - p.cmd) < 0.7 ? p.cmd : v.fwdSpeed, u = Math.max(0, u0), t = p.temper, wet = 1 - 0.3 * (this.g.sky?.w.wet ?? 0);
    // carry the last look forward in time
    p.gap -= (u - p.leadV) * dt; p.stopDist -= u * dt; if (p.wall < 900) p.wall -= u * dt; if (p.passD > 0) p.passD -= Math.max(u, 0.2) * dt;

    // ---- how fast (intelligent driver model, plus stop lines, bends and moods)
    const flee = p.mood === 'flee', v0 = Math.max(1.5, Math.min(p.lane.speed * t.pace * (flee ? 1.55 : 1) * (0.9 + 0.1 * wet), p.vCap, p.passD > 0 ? (Math.abs(p.lat - p.offT) > 0.6 ? 7.5 : 10.5) : 1e3)), T = flee ? 0.45 : t.headway, A = p.aMax * (flee ? 1.5 : 1), B = 3, root = 2 * Math.sqrt(p.aMax * B);
    const r = u / v0, base = Math.max(-3.5 / A, 1 - r * r * r * r); let a = A * base;
    if (p.gap < 900) { const s0 = p.leadV < -0.8 ? 9 : p.leadIs === Lead.Static ? 2.4 + p.wb * 0.85 : p.leadIs === Lead.Wall ? 6 : p.jam ? 4.6 : 2.1, want = s0 + Math.max(0, u * T + (u * (u - p.leadV)) / root), q = want / Math.max(0.15, p.gap); a = Math.min(a, A * (base - q * q)); if (p.nose > 0.8 && u < Math.min(2, p.nose * 0.7) && p.leadV < 1 && p.leadV > -1 && (p.passD > 0 || Math.abs(p.lat - p.offT) > 0.4)) a = Math.max(a, 0.8); /* steering out: keep creeping */ }
    if (p.stopDist < 900) { const want = 0.9 + u * 0.3 + (u * u) / root, q = want / Math.max(0.1, p.stopDist + 0.5); a = Math.min(a, A * (base - q * q)); }
    if (p.mood === 'freeze') a = -p.bMax * 0.85; else if (p.mood === 'swerve') a = Math.min(a, -2.5);
    if (p.reactT > 0 && u > 4 && a < p.a) a = Math.max(a, clamp(p.a, -0.8, 0.4)); // has not noticed yet
    a = clamp(a, -p.bMax * wet, A); p.a = approach(p.a, a, (a < -4 ? 70 : 14) * dt);
    let u1 = u0 < -0.3 ? approach(u0, 0, 6 * dt) : Math.max(0, u + p.a * dt); if (u1 < 0.06 && p.a <= 0.05) u1 = 0;
    if (p.rev > 0) { p.rev -= dt; u1 = approach(u0, -2.4, 3 * dt); if (p.rev <= 0) { p.planT = 0; p.stuck = 1; } }

    // ---- where to (pure pursuit: aim at a point a little ahead on the way)
    if (p.swT > 0) { p.swT -= dt; if (p.swT <= 0) p.sw = 0; }
    p.bow += ((clamp(p.bend0, -0.12, 0.12) * p.hz * p.hz) / 4 - p.bow) * Math.min(1, 3 * dt); // long ones keep to the inside of a bend, so nose and tail stay in lane
    const aim = p.offT + p.sw + (flee && p.reckless && p.lane.kind === 'road' ? Math.sin(p.weave + this.clock * 2.1) * 0.9 : 0); const off0 = p.off; p.off = approach(p.off, aim, (p.swT > 0 ? Math.min(5, u * 0.45) : p.passD > 0 && u < 4 ? 4.5 : p.passD > 0 || u < 3 ? clamp(0.5 + u * 0.5, 0.5, 2.6) : clamp(u * 0.24, 0.35, 2.3)) * dt);
    if (Math.abs(p.off - p.lat) > 2.6 && Math.abs(p.off - p.lat) > Math.abs(off0 - p.lat)) p.off = off0; // the plan waits for the car
    const T1 = ahead(p, this.L, clamp(p.wb * 0.7 + u * 0.4, 3.2, 13), this.T), fx = v.fwd.x, fz = v.fwd.z;
    const side = p.off - p.bow, tx = T1.x - T1.dz * side - v.pos.x, tz = T1.z + T1.dx * side - v.pos.z, d = Math.hypot(tx, tz) || 1, along = tx * fx + tz * fz;
    let k = (2 * (tx * fz - tz * fx)) / (d * d); if (along < 0) k = Math.sign(k || 1); k = clamp(k, -1 / p.bend, 1 / p.bend); if (p.rev > 0) k = -k * 0.5; p.bend0 = k;
    p.cmd = u1; this.move(p, u1, k, dt);

  }

  /**
   * Puts the car on its way: forward speed u, path curvature k (+ = left).
   * The vehicles module runs its light driving model on every pod right after this: springs, side grip, lean, wheels and lamps come from `input`.
   * Speed and yaw are also written straight to the body, so pods hit their marks exactly however that model is tuned.
   * Just after a knock (`stun`) hands off: the hit must be felt. Parked pods are left asleep.
   */
  private move(p: Pod, u: number, k: number, dt: number): void {
    const v = p.v, inp = v.input, h = v.def.handling, av = Math.abs(u), w = u * k, room = Math.min(h.steerRate, Math.max(0.6, av) / (p.wb * 1.9), (1.04 * h.grip) / Math.max(6, av));
    inp.steer = clamp(-(av < 0.6 ? 0.6 * k : w * Math.sign(u || 1)) / room, -1, 1); inp.pitch = 0; inp.boost = inp.drift = false;
    const go = p.a > 0.05 || (u > 0.05 && p.a > -0.5); inp.throttle = go ? clamp(u / h.topSpeed + 0.04 + Math.max(0, p.a) * 0.08, 0.05, 1) : 0; inp.brake = p.a < -1.6 && u > 1.6 ? clamp(-p.a / h.brake, 0.12, 0.85) : 0;
    if (v.stun > 0.05 || v.grounded === 0) return;
    if (u === 0 && v.speed < 0.05) return; // let it sleep
    const V = v.vel, f = v.fwd, max = (3 + Math.abs(p.a) * 1.3) * dt + 0.12, d = clamp(u - v.fwdSpeed, -max, max), lv = this.lv; lv.x = V.x + f.x * d; lv.y = V.y + f.y * d; lv.z = V.z + f.z * d; v.body.setLinvel(lv, true);
    const N = v.ang, U = v.up, now = N.x * U.x + N.y * U.y + N.z * U.z, dw = clamp(w - now, -14 * dt, 14 * dt), q = this.av; q.x = N.x + U.x * dw; q.y = N.y + U.y * dw; q.z = N.z + U.z * dw; v.body.setAngvel(q, true);
  }
  /** Lamps, once per picture (the vehicles module writes its own idea of them every step). */
  update(): void {
    for (const p of this.pods) {
      if (p.loose || p.v.loose || p.v.wrecked) continue; const rig = p.v.rig, u = p.v.fwdSpeed, near = p.lane.kind === 'turn' ? p.lane : p.next && p.lane.len - p.s < 38 ? p.next : null;
      rig.brakeLight = p.a < -0.9 || (u < 0.4 && p.rev <= 0); rig.reverse = p.rev > 0;
      rig.indicator = p.huntT > 0 || p.mood === 'freeze' || p.mood === 'swerve' ? 2 : p.blink ? p.blink : near && near.turn !== 'straight' ? (near.turn === 'right' ? 1 : -1) : 0;
    }
  }

  // ================================================================ crashed pods
  private afterCrash(p: Pod, dt: number): void {
    const v = p.v; if (!p.loose) { p.loose = true; p.looseT = p.restT = 0; this.release(p); p.go = false; }
    p.looseT += dt; p.restT = v.speed < 0.6 ? p.restT + dt : 0;
    // only shaken, still on its wheels: hazards for a while, then on with the day
    if (!v.wrecked && p.restT > p.mendT && v.up.y > 0.94 && v.health > 0.3) {
      const n = this.g.world.nearestLane(v.pos, 7); p.restT = 0;
      if (n) { v.loose = false; p.loose = false; const l = this.L[n.lane.id], t = p.temper; p.start(v, l, n.s, t, this.g.rng, p.slot); this.track(p); this.choose(p); p.off = clamp(p.lat, -7, 7); if (l.kind === 'turn') this.hold(p, l); }
    }
  }

  // ================================================================ streaming
  private view = { x: 0, y: 0, z: 0, fx: 0, fz: -1 };
  private look(): void {
    const w = this.view, c = this.g.gfx?.camera, pl = this.g.vehicles.player;
    if (c?.matrixWorld) { const e = c.matrixWorld.elements; w.x = e[12]; w.y = e[13]; w.z = e[14]; const l = Math.hypot(e[8], e[10]) || 1; w.fx = -e[8] / l; w.fz = -e[10] / l; if (pl && Math.hypot(w.x - pl.pos.x, w.z - pl.pos.z) < 60) return; }
    if (pl) { w.x = pl.pos.x - pl.fwd.x * 6; w.y = pl.pos.y + 2.5; w.z = pl.pos.z - pl.fwd.z * 6; w.fx = pl.fwd.x; w.fz = pl.fwd.z; }
  }
  /** Could the player notice something appear or vanish here? Further than `sure` metres: no. */
  private visible(P: V3, sure: number, tall = 1.5, half = 2.3): boolean {
    const { x, y, z } = P;
    const w = this.view, dx = x - w.x, dz = z - w.z, d = Math.hypot(dx, dz); if (d > sure) return false;
    if (d > 12 && (dx * w.fx + dz * w.fz) / d < 0.45) return false; // outside a generous 126 degree cone
    return !this.hidden(P, tall, half);
  }
  /** Behind a building, seen from the camera: the middle and both ends of its roof must be covered, and its doors (think of a low bridge). */
  private hidden(P: V3, tall: number, half: number): boolean {
    const { x, y, z } = P;
    const w = this.view, dx = x - w.x, dz = z - w.z, d = Math.hypot(dx, dz) || 1, o = this.o1, r = this.o2, ex = (-dz / d) * (half + 0.8), ez = (dx / d) * (half + 0.8); o.x = w.x; o.y = w.y; o.z = w.z;
    for (let k = -1; k <= 2; k++) {
      const q = k === 2 ? 0 : k, rx = dx + ex * q, rz = dz + ez * q, ry = y + (k === 2 ? 0.7 : tall) - w.y, l = Math.hypot(rx, ry, rz) || 1; r.x = rx / l; r.y = ry / l; r.z = rz / l; if (!this.g.physics.ray(o, r, l - 4, Layer.WORLD)) return false;
    }
    return true;
  }
  private get cap(): number { return Math.round(MAX * clamp(this.density, 0, 1.5)); }

  private far = 0;
  private stream(dt: number): void {
    const pl = this.g.vehicles.player; if (!pl) return; this.look(); this.far = REACH * clamp((pl.speed - 48) / 27, 0, 1); // nothing changes up to 170 km/h
    this.heavyT -= dt; this.bottleT -= dt; this.spawnT -= dt; this.checkT -= dt;
    // one pod per step is checked for retirement
    if (this.pods.length) { this.turnOf = (this.turnOf + 1) % this.pods.length; if (this.retire(this.pods[this.turnOf], pl)) this.drop(this.turnOf, true); }
    if (this.checkT <= 0) {
      this.checkT = 0.3; this.scout(pl);
      // all cars are out, but in the wrong streets: fetch the ones that are missed least
      if (pl.speed > 8) for (let k = Math.min(3, this.needy.length, this.pods.length + 3 - this.cap); k > 0; k--) {
        let w = -1, wd = 60; for (let i = 0; i < this.pods.length; i++) { const p = this.pods[i], P = p.v.pos; if (this.wanted.has(p.lane.segment)) continue; const dx = P.x - pl.pos.x, dz = P.z - pl.pos.z, d = Math.hypot(dx, dz) * (dx * pl.vel.x + dz * pl.vel.z < 0 ? 1.5 : 1); if (d > wd && !this.visible(P, 400, 1.5, p.hz)) { wd = d; w = i; } }
        if (w < 0) break; this.drop(w, true);
      }
    }
    if (this.spawnT <= 0 && this.pods.length < this.cap) { const front = this.g.rng.chance(pl.speed > 25 ? 0.6 : pl.speed > 10 ? 0.45 : 0); if (this.spawnOne(pl, front, NEAR + this.far, FAR + this.far - 8)) this.spawnT = 0.07; }
  }
  private retire(p: Pod, pl: Vehicle): boolean {
    if (p.v.pos.y < this.g.world.groundY(p.v.pos.x, p.v.pos.z) - 5) return true; // sunk in the harbour: gone
    const v = p.v, P = v.pos, dx = P.x - pl.pos.x, dz = P.z - pl.pos.z, d = Math.hypot(dx, dz);
    if (!(d < 1e6) || P.y < this.L[p.lane.id].pts[0].y - 60) return true;
    if (d > FAR + this.far + 80) return true;
    if (d > FAR + this.far) return !this.visible(P, 1e4, 1.5, p.hz);
    if (p.loose) { let n = 0; for (const q of this.pods) if (q.loose) n++; const old = p.looseT > 20 || n > this.cap * 0.42; return old && d > (n > this.cap * 0.42 ? 45 : 80) && !this.visible(P, 400, 1.5, p.hz); }
    if (this.pods.length > this.cap && d > 60) return !this.visible(P, 400, 1.5, p.hz);
    if (this.blind[p.lane.id] && d > 70) return !this.visible(P, 400, 1.5, p.hz); // no need to watch it turn round
    if (p.stuck > 18 && d > 50) return !this.visible(P, 400, 1.5, p.hz);
    return false; // cars left behind stay until a street ahead needs them (see stream)
  }
  /** A new run: the streets are already busy when the picture comes up. */
  private populate(): void {
    const pl = this.g.vehicles.player; if (!pl) return; this.fill = false; this.look(); const want = this.cap;
    for (let n = 0; n < want * 5 && this.pods.length < want; n++) this.spawnOne(pl, n % 5 < 3, n % 5 === 0 ? 48 : 70, 200, true);
  }

  /** The lane the player is driving along (its opposite twin when he is on the wrong side), or null when he is off the road. */
  private playerLane(pl: Vehicle): GraphLane | null {
    const L = this.L, n = this.g.world.nearestLane(pl.pos, 40); if (!n) return null; const s0 = pl.speed || 1, vx = pl.speed > 5 ? pl.vel.x / s0 : pl.fwd.x, vz = pl.speed > 5 ? pl.vel.z / s0 : pl.fwd.z;
    let l = L[n.lane.id]; this.plS = n.s; this.g.world.laneAt(l, n.s, this.at);
    if (l.kind === 'road' && this.at.dir.x * vx + this.at.dir.z * vz < 0) for (const x of this.sideBySide[l.id]) if (L[x].forward !== l.forward) { this.plS = L[x].len * (1 - n.s / l.len); l = L[x]; break; }
    return l;
  }
  private plS = 0; private needy: number[] = []; private wanted = new Set<number>();
  /** Looks at every street the player could be in within the next few seconds and notes the ones that are too empty. */
  private scout(pl: Vehicle): void {
    const L = this.L; this.needy.length = 0; this.wanted.clear(); let l = this.playerLane(pl); if (!l) return;
    if (l.kind === 'turn') { l = L[l.next[0]]; if (!l) return; this.plS = 0; } if (l.segment < 0) return;
    this.consider(l, this.plS, 1); this.exits(l, true);
  }
  private exits(l: GraphLane, deeper: boolean): void {
    for (const m of this.sideBySide[l.id]) if (this.L[m].forward === l.forward) for (const t of this.L[m].next) { const out = this.L[this.L[t].next[0]]; if (this.L[t].kind !== 'turn' || !out || this.L[t].turn === 'uturn') continue; this.consider(out, 0, deeper ? 1 : 0.6); if (deeper) this.exits(out, false); }
  }
  private consider(l: GraphLane, from: number, k: number): void {
    if (this.wanted.has(l.segment) || this.blind[l.id]) return; this.wanted.add(l.segment); let n = 0;
    for (const p of this.pods) if (p.lane.segment === l.segment && (from === 0 || (p.lane.forward === l.forward ? p.s > from : p.lane.len - p.s > from))) n++;
    if (n < Math.round(clamp((l.len - from) / 42, 1, 4) * k * Math.min(1.2, this.density))) this.needy.push(l.id);
  }

  private spawnOne(pl: Vehicle, front: boolean, min: number, max: number, start = false): boolean {
    const rng = this.g.rng, L = this.L; let lane: GraphLane | null = null, s = 0;
    if (!start && this.needy.length && rng.chance(0.8)) { const l = L[rng.pick(this.needy)]; lane = L[rng.pick(this.sideBySide[l.id])]; s = rng.range(0, lane.len); } // a street that needs somebody
    else if (front) { // walk along the road the player is on, mostly straight on
      let l = this.playerLane(pl); if (!l) return false; s = this.plS;
      s += rng.range(min + 4, max + 10); for (let k = 0; k < 24 && s > l.len; k++) { s -= l.len; let nx: number = l.next[0]; for (const c of l.next) if (L[c].turn === 'straight') nx = c; if (l.next.length > 1 && rng.chance(0.18)) nx = rng.pick(l.next); if (nx === undefined) return false; l = L[nx]; }
      if (l.kind !== 'road') return false; const mates = this.sideBySide[l.id], m = L[rng.pick(mates)]; if (m.forward !== l.forward) s = m.len * (1 - s / l.len); else s *= m.len / l.len; lane = m;
    } else {
      const a = rng.range(0, Math.PI * 2), r = Math.sqrt(rng.range(min * min, max * max)); const q = this.o1; q.x = pl.pos.x + Math.cos(a) * r; q.y = pl.pos.y; q.z = pl.pos.z + Math.sin(a) * r;
      const n = this.g.world.nearestLane(q, 45); if (!n) return false; lane = L[n.lane.id]; s = n.s; if (lane.kind !== 'road') return false; const mates = this.sideBySide[lane.id], m = L[rng.pick(mates)]; s = m.forward === lane.forward ? (s * m.len) / lane.len : m.len * (1 - s / lane.len); lane = m;
    }
    const def = this.pickDef(); if (!def) return false; const long = def.half.z > 3; if (long && this.blind[lane.id]) return false; if (long && rng.chance(0.75)) while (lane.right >= 0) { s *= L[lane.right].len / lane.len; lane = L[lane.right]; }
    if (s < def.half.z + 5 || lane.len - s < def.half.z + 16) return false;
    this.g.world.laneAt(lane, s, this.at); const P = this.at.pos, D = this.at.dir, dp = Math.hypot(P.x - pl.pos.x, P.z - pl.pos.z); if (dp < (start ? min : CLOSE) || dp > max) return false;
    let queue = 0; for (const q of this.pods) if (q.lane === lane && !q.loose && q.v.speed < 3) queue++; if (queue > 2) return false; // enough waiting here already
    const tall = def.half.y * 2 + 0.4;
    for (const o of this.g.vehicles.list) { // never a wall of cars: nothing beside it, and a fair gap in its own lane
      const dx = P.x - o.pos.x, dz = P.z - o.pos.z, d = Math.hypot(dx, dz), r = def.half.z + o.def.half.z; if (d < r + 9) return false;
      if (d < r + 24 && Math.abs(dz * D.x - dx * D.z) < 2.6) return false;
    }
    if (!start && (dp < min ? !this.hidden(P, tall, def.half.z) : this.visible(P, SEEN + this.far, tall, def.half.z))) return false;
    this.make(def, lane, s, P, D); return true;
  }
  private pickDef(): VehicleDef | null {
    if (!this.cars.length) for (const d of Object.values(this.g.vehicles.defs)) { if (d.role === 'heavy') this.heavies.push(d); else if (d.role === 'traffic') this.cars.push({ def: d, w: MIX[d.id] ?? 6 }); }
    const rng = this.g.rng; /* long ones find no room in many a street: every other try goes to an ordinary car, or the streets run empty meanwhile */ if (this.heavies.length && this.heavyT <= 0 && rng.chance(0.4) && !this.pods.some((p) => p.v.def.role === 'heavy')) return this.heavies.find((d) => d.id === (rng.chance(2 / 3) ? 'tanker' : 'mixer')) ?? rng.pick(this.heavies);
    if (this.bottleT <= 0 && rng.chance(0.4) && !this.pods.some((p) => isBottles(p.v))) { const t = this.cars.find((c) => c.def.id === 'boxtruck'); if (t) return t.def; }
    let sum = 0; for (const c of this.cars) sum += c.w; let r = rng.next() * sum; for (const c of this.cars) if ((r -= c.w) <= 0) return c.def; return this.cars[0]?.def ?? null;
  }
  private make(def: VehicleDef, lane: GraphLane, s: number, P: V3, D: V3): Pod {
    const rng = this.g.rng, temper = rollTemper(rng), speed = lane.speed * temper.pace * rng.range(0.75, 0.95); let paint = rng.pick(PAINT), paint2 = 0xdfe0df, glow = 0;
    if (def.id === 'taxi') { paint = 0xe0a012; paint2 = 0x16171a; } else if (def.id === 'van') paint = rng.pick(VAN); else if (def.id === 'boxtruck') { paint = rng.pick(TRUCK); if (this.bottleT <= 0) { paint = BOTTLE_PAINT; paint2 = 0x17181a; this.bottleT = BOTTLES_EVERY + rng.range(0, BOTTLES_MORE); } } else if (def.id === 'bus') { paint = 0x24505a; paint2 = 0xd99a1c; }
    else if (def.role === 'heavy') { paint = 0xe2e3e0; paint2 = 0xd99a1c; this.heavyT = HEAVY_EVERY + rng.range(0, HEAVY_MORE); } else if (rng.chance(0.14)) glow = rng.pick(GLOW); // night cruisers with underglow
    const gy = this.g.world.groundY(P.x, P.z); if (Math.abs(gy - P.y) < 0.6) P.y = gy; // the ground knows best, but it knows nothing of bridges: where a ramp leaves the land the lane is right
    const v = this.g.vehicles.spawn(def.id, 'traffic', P, headingOf(D.x, D.z), { paint, paint2, glow, speed }); v.loose = false;
    const p = this.free.pop() ?? new Pod(); p.start(v, lane, s, temper, rng, this.slot++); this.choose(p); this.pods.push(p); this.byVehicle.set(v, p); return p;
  }
  private drop(i: number, despawn: boolean): void {
    const p = this.pods[i]; this.release(p); if (this.byVehicle.get(p.v) === p) this.byVehicle.delete(p.v); this.pods[i] = this.pods[this.pods.length - 1]; this.pods.pop(); if (despawn) this.g.vehicles.despawn(p.v); p.lead = null; this.free.push(p);
  }
  private clear(): void { for (let i = this.pods.length - 1; i >= 0; i--) this.drop(i, this.pods[i].v.id === this.pods[i].id && this.g.vehicles.byId(this.pods[i].id) === this.pods[i].v); for (const h of this.held) h.length = 0; }

  // ================================================================ for tests and tools
  /** Put one pod on a lane by hand. */
  place(defId: string, laneId: number, s: number): Pod { if (this.src !== this.g.world.lanes) this.learn(); const l = this.L[laneId]; this.g.world.laneAt(l, s, this.at); return this.make(this.g.vehicles.defs[defId], l, s, this.at.pos, this.at.dir); }
  /** No automatic coming and going. */
  set streaming(on: boolean) { this.stream = on ? Traffic.prototype['stream'] : () => {}; if (!on) this.fill = false; }
}
