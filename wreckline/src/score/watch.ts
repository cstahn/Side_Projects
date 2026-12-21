import type { ActionKind, EventMap, Vehicle } from '../core/types';
import type { Game } from '../core/contracts';
import { clamp, dot } from '../core/math';
import { isDrafting } from './boost';
import { relSpeed, vehicleGap } from './geometry';
import { airName, draftName, driftName, onName } from './labels';
import { WATCH } from './tuning';

/** Where held actions go. amount = seconds x quality; live = false once the hold has gone stale. */
export interface HeldSink {
  held(kind: ActionKind, label: string, amount: number, live: boolean): void;
  /** A hold that counted is over. Comes after driftEnd / land, so their bonus still belongs to it. */ ended(kind: ActionKind): void;
  donut(turns: number): void;
}

/** Something you keep doing: it must last `min` seconds to count and survives gaps shorter than `grace`. */
class Hold {
  t = 0; last = 0;
  private gap = 0; private pend = 0; private due = 0;
  constructor(readonly kind: ActionKind, private min: number, private grace: number, private name: (t: number) => string) {}
  /** True in the step in which a hold that counted comes to an end; `last` is then its length. */
  step(dt: number, on: boolean, quality: number, sink: HeldSink, stale = this.t > (WATCH.stale[this.kind] ?? 99)): boolean {
    if (on) {
      this.t += dt; this.gap = 0; this.due += dt; this.pend += dt * quality * (stale ? WATCH.staleShare : 1);
      if (this.t >= this.min && this.due >= WATCH.tick - 1e-6) this.pay(sink, !stale);
      return false;
    }
    if (this.t === 0) return false;
    this.gap += dt;
    if (this.gap < this.grace) return false;
    const counted = this.t >= this.min;
    if (counted && this.pend > 0) this.pay(sink, !stale);
    this.last = this.t; this.drop();
    return counted;
  }
  private pay(sink: HeldSink, live: boolean): void { const a = this.pend; this.pend = this.due = 0; sink.held(this.kind, this.name(this.t), a, live); }
  drop(): void { this.t = this.gap = this.pend = this.due = 0; }
}

const enum Pass { Free = 0, Inside = 1, Settling = 2, Quiet = 3 }
interface Slot { o: Vehicle | null; state: Pass; gap: number; t: number; oncoming: boolean; over: boolean; side: number; seen: boolean }

/** Watches the player's car after each physics step, notices stylish driving and announces it on the event bus. */
export class PlayerWatch {
  /** Extra facts about the newest near miss and jump, for the scorer. Valid while the event is being handled. */
  readonly near = { over: false, threaded: false };
  readonly air = { yaw: 0, pitch: 0, roll: 0 };
  /** The car sim may announce its own jumps and drifts. As soon as one is heard, the watcher stops announcing that sort. */
  readonly foreign = { air: false, drift: false };
  /** True while an event sent from here is being handled. */
  mine = false;
  private peak = 0;
  readonly stats = { distance: 0, airTime: 0, driftTime: 0, seconds: 0 };
  private slots: Slot[] = Array.from({ length: 20 }, () => ({ o: null, state: Pass.Free, gap: 0, t: 0, oncoming: false, over: false, side: 0, seen: false }));
  private list: Vehicle[] = [];
  private gap = { dist: 0, flat: 0, over: 0 };
  private lane = { pos: { x: 0, y: 0, z: 0 }, dir: { x: 0, y: 0, z: 0 } };
  private drift = new Hold('drift', WATCH.driftMin, WATCH.driftGrace, driftName);
  private fly = new Hold('air', WATCH.airPay, 0, airName);
  private draft = new Hold('draft', WATCH.draftMin, WATCH.draftGrace, draftName);
  private onc = new Hold('oncoming', WATCH.onMin, WATCH.onGrace, onName);
  private grind = new Hold('grind', WATCH.grindMin, WATCH.grindGrace, () => 'WALL RIDE');
  private airT = 0; private apex = 0; private bad = false; private told = false;
  private donutYaw = 0; private donuts = 0;
  private scrape = 0; private wrongWay = false; private count = 0;
  private lastPass = -9; private lastSide = 0; private clock = 0;

  constructor(private g: Game, private sink: HeldSink) {}

  /** Forget everything under way (wreck, reset, teleport). Statistics stay. */
  drop(): void {
    this.drift.drop(); this.fly.drop(); this.draft.drop(); this.onc.drop(); this.grind.drop();
    for (const s of this.slots) { s.o = null; s.state = Pass.Free; }
    this.airT = 0; this.bad = this.told = false; this.donutYaw = this.donuts = 0; this.peak = 0;
    this.scrape = 0; this.wrongWay = false; this.lastPass = -9;
  }
  reset(): void { this.drop(); this.clock = 0; const s = this.stats; s.distance = s.airTime = s.driftTime = s.seconds = 0; }
  get airborne(): boolean { return this.airT > 0; }
  private say<K extends keyof EventMap>(k: K, e: EventMap[K]): void { this.mine = true; try { this.g.events.emit(k, e); } finally { this.mine = false; } }

  /** The player and this car made contact: whatever happened between them was not a near miss. */
  touched(o: Vehicle): void {
    const s = this.slot(o, true);
    if (s) { s.state = Pass.Quiet; s.t = WATCH.again; }
  }
  scraped(): void { this.scrape = 0.12; }
  /** The body (not the wheels) hit something while flying. */
  bodyHit(): void { if (this.airT > 0) this.bad = true; }

  step(v: Vehicle, dt: number): void {
    this.clock += dt; this.count++;
    this.stats.seconds += dt; this.stats.distance += v.speed * dt;
    this.stepAir(v, dt);
    this.stepDrift(v, dt);
    const r = this.g.vehicles.nearby(v.pos, 22, this.list);
    this.stepNear(v, r, dt);
    let d = false;
    if (v.speed >= WATCH.draftSpeed && v.grounded > 0) for (let i = 0; i < r.length && !d; i++) d = r[i] !== v && !r[i].wrecked && isDrafting(v, r[i]);
    if (this.draft.step(dt, d, 1, this.sink)) this.sink.ended('draft');
    if (this.count % WATCH.onEvery === 0) this.wrongWay = this.checkLane(v);
    if (this.onc.step(dt, this.wrongWay && v.speed >= WATCH.onSpeed && v.grounded > 0, clamp(v.speed / 35, 0.5, 1.7), this.sink)) this.sink.ended('oncoming');
    this.scrape = Math.max(0, this.scrape - dt);
    if (this.grind.step(dt, this.scrape > 0 && v.speed >= WATCH.grindSpeed && this.airT === 0, clamp(v.speed / 30, 0.5, 1.6), this.sink)) this.sink.ended('grind');
  }

  // ---------------------------------------------------------------- air
  private stepAir(v: Vehicle, dt: number): void {
    const flying = v.grounded === 0 && !this.bad && !(this.airT > 0.5 && v.speed < 2.5 && Math.abs(v.vel.y) < 0.6);
    if (flying) {
      if (this.airT === 0) { this.apex = v.pos.y; this.air.yaw = this.air.pitch = this.air.roll = 0; this.told = false; }
      this.airT += dt; this.stats.airTime += dt;
      this.apex = Math.max(this.apex, v.pos.y);
      this.air.yaw += dot(v.ang, v.up) * dt; this.air.pitch += dot(v.ang, v.right) * dt; this.air.roll += dot(v.ang, v.fwd) * dt;
      if (!this.told && this.airT >= WATCH.airMin) { this.told = true; if (!this.foreign.air) this.say('jumpStart', { v }); }
      this.fly.step(dt, true, 1, this.sink);
      return;
    }
    if (this.airT > 0) {
      const t = this.airT, a = this.air, big = Math.max(Math.abs(a.yaw), Math.abs(a.pitch), Math.abs(a.roll));
      const straight = v.speed < 4 || Math.abs(v.fwdSpeed) / v.speed > WATCH.cleanSlip;
      const clean = !this.bad && v.grounded > 0 && v.up.y > WATCH.cleanUp && straight;
      this.fly.step(dt, false, 0, this.sink); this.fly.drop();
      this.airT = 0;
      if (this.told && !this.foreign.air) this.say('land', { v, airTime: t, height: Math.max(0, this.apex - v.pos.y), impact: Math.max(0, -v.preVel.y), spin: big, clean });
      this.sink.ended('air');
      this.told = false;
    }
    this.bad = v.grounded === 0; // lying on the roof is not a new jump: wheels first
  }

  // ---------------------------------------------------------------- drift
  private stepDrift(v: Vehicle, dt: number): void {
    const on = v.drifting && v.speed >= WATCH.driftSpeed && v.grounded > 0, a = Math.abs(v.driftAngle);
    if (on) {
      this.stats.driftTime += dt; this.peak = Math.max(this.peak, a);
      this.donutYaw += dot(v.ang, v.up) * dt;
      if (Math.abs(this.donutYaw) >= Math.PI * 2) { this.donutYaw = 0; this.donuts++; this.sink.donut(this.donuts); }
    }
    const q = clamp(a / WATCH.driftAngle, 0.35, 1.4) * clamp(v.speed / 30, 0.35, 1.6);
    const spinning = this.donuts >= 2 || undefined; // going round in circles is fun twice
    const was = this.drift.t;
    if (this.drift.step(dt, on, q, this.sink, spinning) && !this.foreign.drift) this.say('driftEnd', { v, time: this.drift.last, angle: this.peak });
    if (was > 0 && this.drift.t === 0) { this.peak = 0; this.donutYaw = this.donuts = 0; this.sink.ended('drift'); }
  }

  // ---------------------------------------------------------------- near misses
  private slot(o: Vehicle, make: boolean): Slot | null {
    let free: Slot | null = null;
    for (const s of this.slots) { if (s.o === o) return s; if (!free && !s.o) free = s; }
    if (make && free) { free.o = o; free.state = Pass.Free; free.gap = 99; free.t = 0; return free; }
    return null;
  }
  private stepNear(v: Vehicle, list: Vehicle[], dt: number): void {
    const range = v.def.id === 'pico' ? WATCH.rangePico : WATCH.range, G = this.gap;
    for (const s of this.slots) s.seen = false;
    if (v.speed >= WATCH.ownSpeed) for (let i = 0; i < list.length; i++) {
      const o = list[i]; if (o === v || o.wrecked) continue;
      const rel = relSpeed(v.vel, o.vel); if (rel < WATCH.relSpeed) continue;
      const dx = o.pos.x - v.pos.x, dz = o.pos.z - v.pos.z, ho = o.def.half, hv = v.def.half, so = o.mods.scale || 1, sv = v.mods.scale || 1;
      const reach = Math.hypot(hv.x, hv.z) * sv + Math.hypot(ho.x, ho.z) * so + range + rel * dt;
      if (dx * dx + dz * dz > reach * reach) continue;
      vehicleGap(v, o, dt, G);
      if (G.dist <= WATCH.touch) { this.touched(o); continue; }
      const over = G.over > 0 && G.flat < 0.01 && v.grounded === 0 && v.pos.y > o.pos.y;
      const gap = over ? G.dist * 0.5 : G.dist; // clearing a car by two metres is still a thrill
      if (gap >= range) continue;
      const s = this.slot(o, true); if (!s || s.state === Pass.Quiet) continue;
      s.seen = true; s.state = Pass.Inside; s.t = 0;
      if (gap < s.gap) {
        s.gap = gap; s.over = over;
        s.side = Math.sign(dx * v.right.x + dz * v.right.z) || 1;
        s.oncoming = o.speed > 4 && (v.vel.x * o.vel.x + v.vel.z * o.vel.z) < -0.5 * v.speed * o.speed;
      }
    }
    for (const s of this.slots) {
      if (!s.o) continue;
      if (s.state === Pass.Quiet) { if ((s.t -= dt) <= 0) s.o = null; continue; }
      if (s.seen) continue;
      if (s.state === Pass.Inside) { s.state = Pass.Settling; s.t = 0; }
      if ((s.t += dt) < WATCH.settle) continue;
      const other = s.o;
      if (other.wrecked) { s.o = null; continue; } // it crashed because of something else: not a miss
      s.state = Pass.Quiet; s.t = WATCH.again;
      this.near.over = s.over;
      this.near.threaded = !s.over && this.clock - this.lastPass < 0.6 && s.side === -this.lastSide;
      this.lastPass = this.clock; this.lastSide = s.over ? 0 : s.side;
      this.say('nearMiss', { v, other, gap: s.gap, oncoming: s.oncoming });
    }
  }

  // ---------------------------------------------------------------- oncoming lane
  private checkLane(v: Vehicle): boolean {
    if (v.speed < WATCH.onSpeed) return false;
    const n = this.g.world.nearestLane(v.pos, WATCH.onDist + 1);
    if (!n || n.dist > WATCH.onDist) return false;
    this.g.world.laneAt(n.lane, n.s, this.lane);
    const d = this.lane.dir;
    return (d.x * v.vel.x + d.z * v.vel.z) < WATCH.onDot * v.speed;
  }
}
