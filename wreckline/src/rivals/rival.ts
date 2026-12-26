/**
 * RIVAL: one driver at the wheel. Eyes (what is around me), plan (where on the road, how fast), taste (drift, shortcuts, boost,
 * slipstream) and slips. The plan is made about twelve times a second; hands and feet (pilot.ts) work every step.
 */
import type { RivalInfo } from '../core/contracts';
import type { ActorId, Vehicle } from '../core/types';
import { Layer } from '../core/contracts';
import { clamp, headingOf, lerp, smooth, wrapPi } from '../core/math';
import { Line, Ruler, type Corner, type Strip, type Where } from './course';
import type { Driver, Level, Mistake, Say } from './drivers';
import { Fight } from './fight';
import { GrudgeBook } from './grudge';
import { Gear, Pilot } from './pilot';
import type { Field, Racer } from './field';
import { Bowl } from './bowl';
import { Cruise } from './cruise';
import type { Way } from './open';
import { SHOT, type Car } from '../vehicle/sim';

/** Another car, in road terms: how far ahead, how far across, how fast along and across. */
export interface Seen { v: Vehicle; racer: Racer | null; id: ActorId; ds: number; side: number; vs: number; vl: number; hl: number; hw: number; /** how bad it would be to hit it */ w: number; since: number; bulk: boolean }
const MAXSEEN = 22, seen = (): Seen => ({ v: null!, racer: null, id: 0, ds: 0, side: 0, vs: 0, vl: 0, hl: 0, hw: 0, w: 0, since: 0, bulk: false });
const near: Vehicle[] = [], RULER = new Ruler(), back = { x: 0, y: 0, z: 0 };

export class Rival implements RivalInfo, Racer {
  readonly key: string; readonly name: string; readonly tag: string; readonly color: number;
  vehicle!: Vehicle; at!: Where; place = 1; lap = 1; progress = 0; grudge = 0; finished = false; finishT = 0; /** the lap it is on, counted here (the race rules also write `lap`) */ round = 1;
  /** Open race: the way it has chosen. */ way: Way | null = null;
  /** Simulated unbanked chain and banked points, so rivals have something to lose too. */ pot = 0; mult = 1; potT = 0; score = 0;
  /** Seconds since it came back; nobody attacks it and it attacks nobody. */ fresh = 0; down = 0;
  /** How well this one drives today. In a race everybody has their own (Rivals.pace); else it is the field's. `gears` = the same, trying harder and harder; see Rivals.together. */ mine: Level | null = null; gears: Level[] | null = null; /** What `gears` are counted from, and how much of the player's sake is in `mine` (Rivals.sway). */ base = 0; leaned = 0; /** Seconds behind the best of the rivals it means to be. */ later = 0; effort = 0; /** In a duel: seconds in front of the player, - = behind. NaN = no duel. */ lead = NaN; get lv(): Level { return this.mine ?? this.f.level; }
  /** 0 for most of a race, then rising to 1 at the flag: nerves. The same for everybody, wherever the player is. */ get late(): number { const O = this.f.open, w = this.way; return O && w ? clamp((w.entry.total / O.length - 0.68) / 0.32, 0, 1) : 0; }
  readonly book: GrudgeBook; readonly pilot = new Pilot(); readonly fight: Fight; readonly bowl: Bowl; readonly cruise: Cruise;
  readonly stats = { mistakes: 0, kinds: {} as Partial<Record<Mistake, number>>, attacks: 0, landed: 0, revenge: 0, avenged: 0, wrecks: 0, wrecked: 0, resets: 0, stuck: 0, shortcuts: 0, laps: [] as number[] };
  // ---- eyes
  private A = Array.from({ length: MAXSEEN }, seen); private B = Array.from({ length: MAXSEEN }, seen); n = 0; get around(): readonly Seen[] { return this.A; }
  private riskT = 99; private riskBy: Seen | null = null; private wall = 0; private wallT = 0;
  // ---- plan
  /** Metres of road before the next braking zone, and to the next corner. */ straight = 0; toCorner = 999; /** which way the next corner goes, + = right, 0 = none near */ turnsTo = 0; wantBoost = false; /** the one the Accountant is after */ audit: ActorId = 0;
  private lines = new Map<Strip, Line>(); private corner: Corner | null = null; private out = 9; private slipNow: Mistake | null = null; private slipT = 0; private chosen = -1; private chosenLap = -9999; private cut0 = 0; private cut1 = 0; private boosting = 0; private noBoost = 0;
  private cutIn: unknown = null; private lostT = 0;
  private tow = 0; private sling = 0; private panic = 0; private launch = 0; private form = 1; private waited = 0; private rayI = 0; private lift = 0; private airPeak = 0; private spinT = 0; private lastPlace = 9;

  constructor(readonly f: Field, readonly d: Driver, readonly id: ActorId, readonly seat: number) {
    this.key = d.key; this.name = d.name; this.tag = d.tag; this.color = d.color; this.book = new GrudgeBook(d.grudge); this.fight = new Fight(this); this.bowl = new Bowl(this); this.cruise = new Cruise(this);
  }
  get v(): Vehicle { return this.vehicle; } get rival(): Rival { return this; }

  begin(v: Vehicle): void {
    const r = this.f.g.rng; this.vehicle = v; this.finished = false; this.finishT = 0; this.lead = NaN; this.round = this.lap = 1; this.pot = 0; this.mult = 1; this.score = 0; this.fresh = 0; this.down = 0; this.book.clear(); this.form = r.range(0.985, 1.012); this.launch = this.d.skill.react * this.lv.react * r.range(0.6, 1.6); this.lines.clear();
    const s = this.stats; s.mistakes = s.attacks = s.landed = s.revenge = s.avenged = s.wrecks = s.wrecked = s.resets = s.stuck = s.shortcuts = 0; s.kinds = {}; s.laps.length = 0; this.audit = 0; this.chosen = -1; this.chosenLap = -9999; this.waited = 0;
    this.pilot.reset(); this.pilot.phase(r.range(0, 40)); this.fight.reset(); this.calm(); this.bowl.reset(); this.cruise.reset(); this.way = null; this.cutIn = null; this.lostT = 0;
  }
  /** Forget the moment (after a respawn), keep the grudges. */
  calm(): void { this.chosen = -1; this.corner = null; this.slipNow = null; this.slipT = 0; this.panic = 0; this.sling = this.tow = 0; this.boosting = 0; this.noBoost = 0; this.wantBoost = false; this.out = 9; this.n = 0; this.wallT = 0; this.lift = 0; this.spinT = 0; this.skill(); }
  private skill(): void { const p = this.pilot, k = this.d.skill, t = this.lv, cross = this.fight?.on && this.fight.why !== 'sport' ? 1.08 : 1; /* nothing sharpens the mind like a grudge */ const duel = this.lead === this.lead; /* on the very limit they run wide, and a car in the ditch is nobody's duel: a little is kept in hand, and what is asked of them can change ten times a second */ p.grip = Math.min(duel ? 0.93 : 1.02, k.corner * t.corner * this.form * cross); p.brakes = Math.min(duel ? 0.95 : 1.06, k.brake * t.brake * cross); p.pace = Math.min(1, k.pace * t.pace); p.over = 0; p.shiftRate = 5.5; }
  /** Its own version of the racing line on this strip. Worked out once per strip. */
  lineOn(S: Strip): Line { let l = this.lines.get(S); if (!l) this.lines.set(S, (l = new Line(S, this.d.skill.line, this.d.skill.hug))); return l; }
  take(S: Strip): void { if (this.at.strip !== S) { this.at.strip = S; this.at.s = S.fromMain(this.at.d); } this.pilot.line = this.lineOn(S); this.pilot.at = this.at; }

  /** True when it was really said (somebody else may be talking). */
  speak(k: Say, to?: Vehicle): boolean { if (to && to.kind !== 'player' && k !== 'revenge') return false; return this.f.voices.say(this.d, k, this.f.near(this.vehicle)); }
  honk(): void { this.f.g.events.emit('honk', { v: this.vehicle }); }
  slip(m: Mistake): void { this.stats.mistakes++; this.stats.kinds[m] = (this.stats.kinds[m] ?? 0) + 1; this.slipNow = m; this.slipT = 0; }

  /** Writes ds and dx (metres ahead, metres across) of another car into out. */
  relative(o: Vehicle, out: { ds: number; dx: number }): void {
    const T = this.f.track ?? RULER, S = this.at.strip, s = this.at.s, along = (o.pos.x - this.vehicle.pos.x) * S.read(S.tx, s) + (o.pos.z - this.vehicle.pos.z) * S.read(S.tz, s); let p = T.project(S, o.pos.x, o.pos.z, s + along); if (p.err > 1.5) p = T.scan(S, o.pos.x, o.pos.z, s - 40, s + 90);
    out.ds = this.delta(p.s - s); out.dx = p.side;
  }
  private delta(d: number): number { const S = this.at.strip; if (!S.closed) return d; const L = S.len; return ((((d + L / 2) % L) + L) % L) - L / 2; }

  // ================================================================ every step
  step(dt: number, think: boolean): void {
    const v = this.vehicle, f = this.f; if (this.fresh > 0) this.fresh -= dt; this.book.tick(dt);
    if (v.wrecked || v.loose) { const I = v.input; I.throttle = 0; I.brake = 0; I.boost = false; I.drift = false; I.steer = 0; return; }
    if (!f.running) { const I = v.input; I.steer = 0; I.brake = f.waiting ? 1 : 0; I.throttle = 0; I.boost = I.drift = false; return; }
    if (this.launch > 0) { this.launch -= dt; v.input.throttle = 0; if (this.launch <= 0 && f.open && f.g.rng.chance(0.65 + 0.35 * this.lv.boost)) this.boosting = 2.8; /* off the line with the nitro burning, like the player */ return; }
    if (f.mode === 'arena') { this.bowl.step(dt, think); return; }
    if (f.mode === 'roam') { this.cruise.step(dt, think); return; } if (f.open) { this.across(dt, think); return; } if (!this.at || !f.track) return;
    this.along(dt, think);
  }
  /** For the chauffeur: no lights, no waiting, just drive. */ drive(dt: number, think: boolean): void { this.book.tick(dt); this.across(dt, think); }
  /** An open race: keep the way up to date, then drive it like any other strip. */
  private across(dt: number, think: boolean): void {
    const w = this.way, v = this.vehicle; if (this.finished || !w) { this.cruise.want = 24; this.cruise.step(dt, think); return; }
    if (w.update(v, dt, this.f.mayPlan)) this.onto(w); if (!w.strip || !w.at || !this.at) { v.input.throttle = 0.5; v.input.brake = 0; v.input.steer = 0; if ((this.lostT += dt) > 2.5) { this.lostT = 0; this.f.hopeless(this); } return; } this.lostT = 0;
    if (this.at !== w.at) this.onto(w); if (w.lost > 6) { this.f.hopeless(this); if (w.lost > 9) w.lost = 0; } this.byways(); this.along(dt, think);
  }
  /** The strip under the wheels was replaced. When it only grew, what the driver had in mind for the next corner stays. */
  onto(w: Way): void {
    const p = this.pilot, S = w.strip!, a = w.at!, keep = w.shifted >= 0 && this.at?.strip !== undefined, was = this.corner; this.at = a; this.lines.clear(); p.line = this.lineOn(S); p.at = a;
    if (!keep) { this.corner = null; p.slide = null; this.slipNow = null; this.skill(); p.shift = clamp(a.side - S.read(p.line.side, a.s), -14, 14); return; }
    if (was) { let near: Corner | null = null, bd = 14; for (const c of p.line.corners) { const d = Math.abs(c.apex - (was.apex - w.shifted)); if (d < bd && c.dir === was.dir) { bd = d; near = c; } } this.corner = near; if (p.slide) p.slide = near; }
  }
  /** Going down an alley or over a roof: now and then somebody gets the entrance wrong. */
  private byways(): void {
    const w = this.way!, s = w.at!.s, p = this.pilot; let next: Way['cuts'][number] | null = null; for (const c of w.cuts) if (c.s1 > s && c.s0 < s + 80) { next = c; break; }
    if (!next) { if (this.cutIn) { this.cutIn = null; if (this.slipNow === 'missShortcut') { this.slipNow = null; p.over = 0; this.skill(); } } return; }
    if (this.cutIn !== next.cut && s < next.s0) { this.cutIn = next.cut; this.stats.shortcuts++; this.speak('shortcut'); const m = this.d.slip.missShortcut, r = this.f.g.rng; if (m && r.chance(m * Math.min(1.3, this.lv.slip))) { this.slip('missShortcut'); this.lift = (r.chance(0.5) ? 1 : -1) * r.range(2.4, 3.8); p.brakes *= 1.25; } }
    if (this.slipNow === 'missShortcut') { const k = s - next.s0; p.over = k > -26 && k < 14 ? this.lift : 0; if (k > 34) { this.slipNow = null; p.over = 0; this.skill(); this.speak('oops'); } }
  }
  /** Driving along a strip: the race course, or a street in free roam. */
  along(dt: number, think: boolean, cap = 1e3): void {
    const v = this.vehicle, p = this.pilot; if (p.line?.strip !== this.at.strip) this.take(this.at.strip);
    if (this.at.off && this.at.offT > 0.2) { // thrown off the road: head back to it, a little further on
      const S = this.at.strip; S.place(this.at.s + 14, clamp(this.at.side, -S.read(S.half, this.at.s) + 3, S.read(S.half, this.at.s) - 3), back); if (this.fight.on) this.fight.stop(3); p.seek(v, dt, back.x, back.z, this.lead < -1 ? 22 : 16, 1); if (this.at.offT > 5 || p.tries > 2) this.f.hopeless(this); return;
    }
    if (think) { this.look(); this.corners(dt * 5); if (this.f.track && this.f.mode === 'race' && !this.finished) this.shortcut(); this.hunt(dt * 5); if (!this.fight.on) this.fight.choose(this.A, this.n, dt * 5); this.plan(dt * 5, cap); }
    if (this.fight.on) this.fight.run(dt); this.feel(dt);
    if (this.panic > 0) { this.panic -= dt; p.stamp = this.panic > 0.55; p.shiftT = Math.sin(this.panic * 14) * 3.2; p.shiftRate = 12; }
    this.air(dt); p.boost = this.wantBoost && this.panic <= 0 && this.noBoost <= 0; if (this.noBoost > 0) this.noBoost -= dt;
    p.drive(v, dt, this.d.skill.wander + (this.leaned < -0.3 ? 0.45 : 0) /* taking it easy: they are talking, and it shows */);
    if (this.d.show > 0.5 && this.straight > 70 && v.speed > 24 && !this.fight.on && !v.drifting) v.input.steer = clamp(v.input.steer + Math.sin(this.f.clock * 3.1) * 0.13, -1, 1); // cannot sit still
    if (p.tries > 3) { this.f.hopeless(this); }
  }

  // ================================================================ eyes
  private look(): void {
    const f = this.f, v = this.vehicle, T = f.track ?? RULER, S = this.at.strip, s0 = this.at.s, now = f.clock, old = this.A, was = this.n, buf = this.B, reach = clamp(45 + v.speed * 1.9, 60, 165), tx = S.read(S.tx, s0), tz = S.read(S.tz, s0), half0 = S.half; let n = 0;
    f.g.vehicles.nearby(v.pos, reach, near); const care = this.d.care;
    for (let i = 0; i < near.length && n < MAXSEEN; i++) {
      const o = near[i]; if (o === v || o.id === v.id) continue; const ox = o.pos.x - v.pos.x, oz = o.pos.z - v.pos.z, al = ox * tx + oz * tz; if (al < (o.kind === 'traffic' ? -8 : -45) || Math.abs(o.pos.y - v.pos.y) > 6 + al * 0.12) continue;
      let p = T.project(S, o.pos.x, o.pos.z, s0 + al); if (p.err > 1.5 || Math.abs(p.side) > 40) p = T.scan(S, o.pos.x, o.pos.z, s0 - 20, s0 + reach);
      if (Math.abs(p.side) > S.read(half0, p.s) + 5) continue; const ds = this.delta(p.s - s0); if (ds > reach) continue;
      const q = buf[n++], a = S.read(S.tx, p.s), b = S.read(S.tz, p.s), c = Math.min(1, Math.abs(o.fwd.x * a + o.fwd.z * b)), sn = Math.sqrt(1 - c * c), hz = o.def.half.z * o.mods.scale, hx = o.def.half.x * o.mods.scale;
      q.v = o; q.id = o.id; q.ds = ds; q.side = p.side; q.vs = o.vel.x * a + o.vel.z * b; q.vl = o.vel.z * a - o.vel.x * b; q.hl = c * hz + sn * hx; q.hw = sn * hz + c * hx; q.racer = o.kind === 'traffic' ? null : f.racerOf(o);
      const m = o.def.handling.mass * o.mods.mass; q.bulk = m > 3000 && o.kind === 'traffic'; q.w = q.bulk ? 5 : o.wrecked ? 2.2 * Math.max(0.5, care) : o.kind === 'traffic' ? 2.2 * care : 1.9; if (q.vs < -4 && !q.bulk) q.w = Math.max(q.w, 1.3) * 1.5;
      q.since = now; for (let k = 0; k < was; k++) if (old[k].id === o.id) { q.since = old[k].since; break; }
    }
    this.B = old; this.A = buf; this.n = n;
    // one short ray a time, left, right and straight on: things the map does not know about (set pieces, wreckage of buildings)
    if (v.speed > 9 && v.grounded > 1) {
      this.rayI = (this.rayI + 1) % 3; const a = (this.rayI - 1) * 0.16, c = Math.cos(a), sn = Math.sin(a), R = f.ray, l = v.speed || 1, vx = v.vel.x / l, vz = v.vel.z / l; R.o.x = v.pos.x; R.o.y = v.pos.y + 1.1; R.o.z = v.pos.z; R.d.x = vx * c - vz * sn; R.d.y = clamp(v.vel.y / l, -0.2, 0.3) + 0.01; R.d.z = vz * c + vx * sn;
      const h = f.g.physics.ray(R.o, R.d, clamp(v.speed * 0.75, 12, 42), Layer.WORLD | Layer.SETPIECE, v.body);
      if (h && h.normal.y < 0.45 && h.ref && (h.ref.kind === 'setpiece' || (h.ref.kind === 'world' && this.rayI === 1 && h.dist < v.speed * 0.35))) { const hs = T.project(S, h.point.x, h.point.z, s0 + h.dist).side; this.wall = hs > this.at.side ? -1 : 1; this.wallT = 0.45; }
    }
    if (this.wallT > 0) this.wallT -= 0.083;
  }

  /** How dangerous is it to drive `shift` metres beside my line for the next two and a half seconds? */
  private risk(shift: number): number {
    const v = this.vehicle, S = this.at.strip, L = this.pilot.line, sp = Math.max(4, v.speed), s0 = this.at.s, me = this.at.side, mh = v.def.half.z, mw = v.def.half.x, now = this.f.clock, react = this.d.skill.react * this.lv.react, roomy = this.d.room; let cost = 0; this.riskT = 99; this.riskBy = null;
    for (let i = 0; i < this.n; i++) {
      const q = this.A[i]; if (q.w <= 0 || (now - q.since < react && q.ds > 14) || (this.fight.on && q.v === this.fight.target && this.pilot.hold === this.pilot.hold)) continue;
      const hl = q.hl + mh + 0.6, gap = Math.abs(q.ds) - hl, rel = sp - q.vs; let t = 0;
      if (gap > 0) { if (q.ds > 0) { if (rel < 1) { if (gap > 4) continue; t = 1.1; } else t = gap / rel; if (t > 2.7) continue; } else { if (!q.racer || rel > -1.5) continue; t = gap / -rel; if (t > 0.9) continue; } }
      const s1 = s0 + sp * t, half = S.read(S.half, s1) - mw - 0.35, want = clamp(S.read(L.side, s1) + shift, -half, half), mine = me + clamp(want - me, -6 * (t + 0.12), 6 * (t + 0.12)), his = q.side + q.vl * Math.min(t, 1.3), clear = Math.abs(mine - his) - mw - q.hw, need = roomy + (q.vs < -4 ? 0.7 : 0.25);
      if (clear < need) { const x = Math.min(1.6, (need - clear) / (need + 0.9)); cost += q.w * x * (1.5 / (t + 0.35)); if (clear < 0.08 && t < this.riskT) { this.riskT = t; this.riskBy = q; } }
    }
    const H = this.f.hazards, T = this.f.track ?? RULER; for (let i = 0; i < H.length; i++) { const h = H[i]; if (h.t <= 0) continue; const ds = this.delta(T.project(S, h.x, h.z, s0 + (h.x - v.pos.x) * S.read(S.tx, s0) + (h.z - v.pos.z) * S.read(S.tz, s0)).s - s0); if (ds < -6 || ds > 90) continue; const hs = T.project(S, h.x, h.z, s0 + ds).side, c = Math.abs(S.read(L.side, s0 + ds) + shift - hs) - h.r - mw; if (c < 1.5) cost += (1.4 - this.d.bravery) * 3 * Math.min(1.5, (1.5 - c) / 3); }
    const B = this.f.debris; for (let i = 0; i < B.length; i++) { const h = B[i], al = (h.x - v.pos.x) * S.read(S.tx, s0) + (h.z - v.pos.z) * S.read(S.tz, s0); if (al < -6 || al > 110 || Math.abs((h.z - v.pos.z) * S.read(S.tx, s0) - (h.x - v.pos.x) * S.read(S.tz, s0)) > 60) continue; const q = T.project(S, h.x, h.z, s0 + al), c = Math.abs(clamp(S.read(L.side, q.s) + shift, -S.read(S.half, q.s) + mw, S.read(S.half, q.s) - mw) - q.side) - h.r - mw; if (q.err < 3 && c < 0.9) cost += 2.4 * Math.min(1.5, (0.9 - c) / 1.2); }
    return cost;
  }

  // ================================================================ plan
  private plan(dt: number, cap: number): void {
    const v = this.vehicle, p = this.pilot, S = this.at.strip, L = p.line, sp = v.speed, sL = this.at.s + sp * 0.9 + 4, base = S.read(L.side, sL), half = Math.max(0.5, S.read(S.half, sL) - v.def.half.x - 0.5), busy = this.toCorner < sp * 1.3 ? 1.8 : 1;
    // ---- towing: sit in somebody's slipstream, then pull out with the boost
    let towAt = NaN, towGap = 99, tq: Seen | null = null; const tw = this.d.tow; if (tw > 0 && this.sling <= 0 && sp > 20 && this.straight > 35) for (let i = 0; i < this.n; i++) { const q = this.A[i], gap = q.ds - q.hl - v.def.half.z; if (q.racer && !q.v.wrecked && gap > 1 && gap < 46 && q.vs > 17 && gap < towGap) { towGap = gap; towAt = q.side; tq = q; } }
    if (this.sling > 0) this.sling -= dt;
    let best = 1e9, bs = 0; const cur = p.shiftT, tests = Math.min(9, Math.ceil((half * 2) / 1.7) + 1);
    for (let i = -2; i < tests; i++) {
      const sh = i === -2 ? 0 : i === -1 ? cur : -half + (2 * half * i) / (tests - 1) - base; let c = this.risk(sh); c += (0.011 * sh * sh + 0.012 * Math.abs(sh)) * busy + 0.06 * Math.abs(sh - cur);
      if (towAt === towAt && this.riskT > 1.2) c -= tw * 0.5 * Math.max(0, 1 - Math.abs(base + sh - towAt) / 2.6) * smooth(46, 24, towGap) * (towGap > 2.5 ? 1 : 0.2);
      if (this.wallT > 0) c += this.wall * sh < 0 ? 1.5 : -Math.min(1.2, Math.abs(sh) * 0.3); if (c < best) { best = c; bs = sh; }
    }
    this.risk(bs); p.shiftT = bs; p.shiftRate = this.riskT < 1.1 ? 11 : 5.5;
    // ---- no way round: match speeds instead (unless going through it is the plan)
    p.cap = cap; const by = this.riskBy; let block = false;
    if (by && this.riskT < 2.2 && by.w > 0.5 && !(this.d.boost === 'ram' && !by.bulk)) { const gap = Math.max(0, by.ds - by.hl - v.def.half.z - 1.5 - by.w * 0.3), vs = Math.max(by.vs, by.vs < -3 ? 5 : 0); if (gap < 60) { p.cap = Math.min(p.cap, Math.max(5, Math.sqrt(vs * vs + 2 * v.def.handling.brake * 0.75 * gap))); block = p.cap < sp; } }
    // the tow itself
    if (tq && Math.abs(this.at.side - tq.side) < 1.9 && towGap < 24) { this.tow += dt; if ((towGap < 7 || this.tow > 1.7) && this.straight > 70 && (v.boost > 0.12 || sp > tq.vs + 5)) { this.sling = 2.2; this.tow = 0; const go = tq.side > 0 ? -1 : 1; p.shiftT = clamp(tq.side + go * 3.9, -half, half) - base; if (tw > 0.7) this.speak('pass', tq.v); } } else this.tow = Math.max(0, this.tow - dt * 0.5);
    if (this.audit) this.wait(dt);
    this.gas(dt, block);
  }

  /** When to press the button. Everybody has the same bar; they just spend it differently. */
  private gas(dt: number, blocked: boolean): void {
    const v = this.vehicle, d = this.d, tier = this.lv, str = this.straight, b = v.boost; if (this.fight.on) return; this.boosting -= dt; this.wantBoost = false; const clear = !blocked && this.riskT > 1.4; if ((v as Car).shotMode) { this.shoot(clear || (this.boosting > 0 && !blocked && this.riskT > 0.8) || (this.boosting > 0 && this.f.clock < 3.2 && this.riskT > 0.3) /* off the line everybody burns, bumper to bumper */); return; } /* once it burns it takes more to let go */
    if (this.finished || b < 0.04 || !clear || (str < 34 && d.boost !== 'now')) { this.boosting = 0; return; }
    if (this.boosting > 0) { this.wantBoost = true; return; } let go = false;
    switch (d.boost) {
      case 'exit': go = b > 0.28 && this.out < 1.4 && str > 80; break;
      case 'sling': go = (this.sling > 0 && b > 0.08) || (b > 0.85 * v.boostMax && str > 120); break;
      case 'ram': go = (b > 0.3 && str > 70) || (b > 0.2 && this.ahead(30)); break;
      case 'clear': go = b > 0.35 && str > 120 && this.n === 0; if (!go) go = b > 0.6 && str > 130 && this.riskT > 3; break;
      case 'now': go = b > 0.14 && str > 30; break;
      case 'hunt': go = b > 0.4 && str > 80; break;
    }
    if (go) { if (this.f.g.rng.chance(tier.boost)) this.boosting = d.boost === 'now' ? 1.1 : 2.4; else this.noBoost = 2; this.wantBoost = this.boosting > 0; }
  }
  /** Races: hold = burn, let go = stop, and the rest stays in the bar. So: hold it while the road is free, let go in front of a corner, a car, or when told to take it easy. */
  private shoot(clear: boolean): void {
    const v = this.vehicle as Car, d = this.d, b = v.boost, free = v.slipReady > 0, burning = v.shotT > 0, may = clear && !this.finished && !v.drifting && v.grounded > 1; let str = may ? this.pilot.runway(v) : 0;
    if (this.boosting > 0 && (burning || str > 30)) { if (may && str > 12 && this.pilot.ease < 0.18) this.wantBoost = true; else { this.boosting = 0; this.noBoost = 1; } return; } if (this.boosting > 0 && this.boosting < 2.2) this.noBoost = Math.max(this.noBoost, 0.6);
    this.boosting = 0; if (!may || this.noBoost > 0 || this.pilot.ease > 0.1 || v.grounded < 3 || (!free && b < 0.12)) return; let go = false; const full = b > 0.95, two = b > 2 * SHOT.cost - 0.01; str *= full ? 1.15 : two ? 1.05 : 1; /* a full bar only grows mouldy, but a burst of half a second is worth nothing */
    if (free) go = str > (this.sling > 0 ? 38 : 48); else switch (d.boost) {
      case 'exit': go = str > (full ? 58 : 70); break;
      case 'sling': go = (this.sling > 0 && str > 42) || (two && str > 66) || str > 115; break;
      case 'ram': go = str > 58 || (str > 38 && this.ahead(30)); break;
      case 'clear': go = str > 88 && this.riskT > 2.5; break;
      case 'now': go = str > 44; break;
      case 'hunt': go = str > 66 && (two || !!this.audit); break;
    }
    if (this.lead === this.lead && !free) { if (this.late > 0 || this.lead < -2) go ||= str > 44; else if (!full && this.lead > -1) go = false; } /* a duel: the bar is kept for the last third, unless it runs over or the other one is getting away */
    if (!go) return; if (free || full || this.f.g.rng.chance(this.lv.boost)) { this.boosting = d.boost === 'now' ? 3.6 : 2.4; this.wantBoost = true; } else this.noBoost = 2.5;
  }
  private ahead(m: number): boolean { for (let i = 0; i < this.n; i++) { const q = this.A[i]; if (q.ds > 5 && q.ds < m && Math.abs(q.side - this.at.side) < 2 && !q.bulk) return true; } return false; }

  // ================================================================ corners: braking points, sideways, and slips
  private corners(dt: number): void {
    const p = this.pilot, L = p.line, S = L.strip, s = this.at.s, v = this.vehicle, sp = v.speed, c = L.next(s), h = v.def.handling; this.out += dt; const go = c ? (S.closed ? (c.s0 - s + S.len) % S.len : c.s0 - s) : 999, inside = !!c && (go > S.len * 0.6 && S.closed ? true : go <= 0); this.toCorner = c ? (inside ? 0 : go) : 999; this.turnsTo = c && go < 220 ? c.dir : 0;
    const vc = c ? p.cornerSpeed(v, c.k, 1, false) : 99, need = Math.max(0, (sp * sp - vc * vc) / (2 * h.brake * 0.85)); this.straight = c ? (inside ? 0 : Math.max(0, go - need)) : S.closed ? 999 : S.len - s;
    if (c && inside && p.road > sp + 7 && (S.closed ? (s - c.apex + S.len) % S.len < S.len / 2 : s > c.apex)) { // past the apex with room to spare: the straight has begun
      const c2 = L.next(S.closed ? (c.s1 + 1) % S.len : c.s1 + 1), g2 = c2 && c2 !== c ? (S.closed ? (c2.s0 - s + S.len) % S.len : c2.s0 - s) : 300, v2 = c2 ? p.cornerSpeed(v, c2.k, 1, false) : 99; this.straight = Math.max(0, g2 - Math.max(0, (sp * sp - v2 * v2) / (2 * h.brake * 0.85))); this.out = 0;
    }
    if (c !== this.corner && this.corner && c !== null) { // left the last one
      this.out = 0; if (this.slipNow && this.slipNow !== 'missShortcut') { this.slipNow = null; } this.skill(); p.slide = null; this.corner = null;
    }
    if (this.slipNow) { this.slipT += dt; const off = Math.abs(this.at.side - S.read(L.side, s)); if (this.slipT > 0.6 && this.slipT < 0.6 + dt * 1.5 && off > 1.2) this.speak('oops'); if (this.slipT > 5) { this.slipNow = null; this.skill(); } }
    if (!c || c === this.corner || inside || go > 34 + sp * 1.15) return; this.corner = c; this.skill();
    const r = this.f.g.rng, late = this.late, k = this.lv.slip * (1 + late), sl = this.d.slip, brakes = (sl.lateBrake ?? 0) + (late > 0 ? 0.045 * (1.3 - this.d.patience) : 0) /* near the end even the careful ones leave it too late now and then */, hurry = this.fight.on ? 1.4 : 1, hard = need > 3 || c.angle > 1;
    if (hard && brakes && r.chance(brakes * k * hurry)) { p.brakes *= r.range(1.35, 1.75); p.grip *= 1.1; this.slip('lateBrake'); }
    else if (sl.clipKerb && r.chance(sl.clipKerb * k)) { p.over = c.dir * r.range(1.8, 2.8); this.slip('clipKerb'); }
    if (c.angle > 0.62 && c.k > 0.008 && this.d.drift > 0 && r.chance(this.d.drift * (this.fight.on ? 0.3 : 1)) && !this.slipNow) { p.slide = c; if (sl.overRotate && r.chance(sl.overRotate * k)) { p.overdo = 0.85; this.slip('overRotate'); } }
  }

  // ================================================================ shortcuts
  private shortcut(): void {
    const T = this.f.track!, W = this.at, cuts = T.cuts, r = this.f.g.rng, p = this.pilot; if (!cuts.length || W.off || this.fight.move === 'pit') return;
    if (this.chosen >= 0) { // on the way through one, or done with it. Measured in total metres, so a shortcut may start right after the line
      if (W.total > this.cut1 + 6 || W.strip.s0 < 0) { this.chosen = -1; this.take(T.strip(-1)); this.skill(); if (this.slipNow === 'missShortcut') this.slipNow = null; }
      else if (this.slipNow === 'missShortcut') { const k = W.total - this.cut0; p.over = k > -30 && k < 22 ? this.lift : 0; if (k > 40) { this.slipNow = null; this.skill(); this.speak('oops'); } }
      return;
    }
    const L = T.len, loop = T.course.closed;
    for (let i = 0; i < cuts.length; i++) {
      const c = cuts[i], to = loop ? (((c.d0 - W.d) % L) + L) % L : c.d0 - W.d; if (to > 190 || to < 45 || !T.open(i)) continue; const key = Math.round((W.total + to) / 10) * 16 + i; if (this.chosenLap === key || Math.abs(this.chosenLap - key) < 160) continue; this.chosenLap = key; if (W.total + to > T.distance - 30) continue; const def = T.course.shortcuts![i];
      if (c.own > c.d1 - c.d0 + 10 && def.kind !== 'jump') continue; const brave = this.d.bravery * (def.kind === 'jump' ? 0.75 + this.d.show * 0.6 : 1) + (this.audit ? -0.4 : 0), yes = clamp(0.5 + (brave - def.risk) * 2.2, 0, 1); if (brave < 0.15 || !r.chance(yes)) continue;
      this.chosen = i; this.cut0 = W.total + to; this.cut1 = this.cut0 + c.d1 - c.d0; this.stats.shortcuts++; this.take(T.strip(i)); this.speak('shortcut'); const m = this.d.slip.missShortcut; if (m && r.chance(m * Math.min(1.3, this.lv.slip))) { this.slip('missShortcut'); this.lift = (r.chance(0.5) ? 1 : -1) * r.range(3.2, 4.6); p.brakes *= 1.3; }
    }
  }

  // ================================================================ the Accountant's day job
  private hunt(dt: number): void {
    if (this.d.boost !== 'hunt') return; const f = this.f; let best = 0, id = 0; if (f.clock < 8) return;
    for (const c of f.racers) { if (c.rival === this || c.finished || c.v.wrecked) continue; const worth = f.worth(c), far = f.mode === 'race' && c.at ? Math.abs(c.at.total - this.at.total) : Math.hypot(c.v.pos.x - this.vehicle.pos.x, c.v.pos.z - this.vehicle.pos.z); if (worth < 2500 || far > 260) continue; const s = worth / (1 + far / 90) * (c.v.id === this.audit ? 1.4 : 1); if (s > best) { best = s; id = c.v.id; } }
    if (id && id !== this.audit) this.speak('grudge'); this.audit = id; if (!id) this.waited = Math.max(0, this.waited - dt * 0.12);
  }
  /** The target is behind: slow down and let it come. Only for so long; there is still a finish line. */
  private wait(dt: number): void {
    const c = this.f.racerOf(this.f.g.vehicles.byId(this.audit)!); if (!c || !c.at || this.f.mode !== 'race') return; const gap = this.at.total - c.at.total; if (gap > 9 && gap < 190 && this.waited < 9) { this.waited += dt; this.pilot.cap = Math.min(this.pilot.cap, Math.max(17, c.v.speed * (gap > 40 ? 0.72 : 0.9))); }
  }

  // ================================================================ body language
  private feel(_dt: number): void { const I = this.vehicle.rig; if (this.d.lawful && !this.fight.on && this.panic <= 0) { const m = this.pilot.shiftT - this.pilot.shift; I.indicator = m > 1.6 ? 1 : m < -1.6 ? -1 : 0; } }
  /** Somebody hit me. Returns true when that was the last straw. */
  hit(by: Racer | null, force: number, wreck: boolean): void {
    const id = by?.v.id ?? 0, sl = this.d.slip.panic; if (sl && !wreck && force > 0.25 && this.panic <= 0 && !this.fight.on && this.f.g.rng.chance(sl * Math.min(1.2, this.lv.slip))) { this.panic = 0.95; this.slip('panic'); }
    if (!id || id === this.id) return; const lost = this.d.boost === 'hunt' ? Math.min(0.5, force * this.vehicle.def.value / 9000 + (wreck ? this.pot * this.mult / 12000 : 0)) : 0, last = this.book.wronged(id, this.f.clock, force, wreck, lost);
    const player = by!.v.kind === 'player'; if (player && last) this.speak('grudge'); else if (player && !wreck) this.speak('gotHit'); if (last) this.fight.cool = Math.min(this.fight.cool, 0.6);
  }
  /** Points of its own: a chain it can lose. */
  earn(points: number): void { if (this.finished) return; this.pot += points; this.mult = Math.min(8, this.mult + 0.35); this.potT = 4.2; }
  bankTick(dt: number): void { if (this.pot <= 0) return; this.potT -= dt; const w = this.pot * this.mult; if (this.potT < 0.5 || w > 1500 + this.d.greed * 9000) { this.score += Math.round(w); this.pot = 0; this.mult = 1; } }

  // ================================================================ in the air
  private air(dt: number): void {
    const v = this.vehicle, p = this.pilot; if (v.airTime <= 0.05) { if (this.airPeak > 0.7 && this.spinT > 0) this.speak('trick'); this.airPeak = 0; this.spinT = 0; p.trick = 0; p.dropNose = 0; return; }
    this.airPeak = v.airTime; const y = this.f.g.world.groundY(v.pos.x, v.pos.z), h = Math.max(0, v.pos.y - (Number.isFinite(y) ? y : v.pos.y)), vy = v.vel.y, left = (vy + Math.sqrt(vy * vy + 38 * h)) / 19;
    if (this.d.show < 0.8) return; if (this.spinT === 0 && v.airTime > 0.2 && left > 1) { this.spinT = 0.01; this.lift = this.f.g.rng.chance(this.d.slip.badLanding ?? 0) ? (this.slip('badLanding'), 0.3) : 0.8; }
    if (this.spinT > 0) { this.spinT += dt; p.trick = left > this.lift ? (this.seat & 1 ? 1 : -1) : 0; }
  }
  /** Called by the system when the car touched down hard and crooked. */
  landed(clean: boolean): void { if (!clean) { if (this.d.show > 0.5) this.speak('oops'); } else if (this.d.show > 0.5) this.earn(300); }

  /** How far the car points away from the road, radians. */
  get skew(): number { const S = this.at.strip; return Math.abs(wrapPi(headingOf(this.vehicle.fwd.x, this.vehicle.fwd.z) - S.heading(this.at.s))); }
  get reversing(): boolean { return this.pilot.gear === Gear.Reverse; }
  /** Only for tests and the debug page. */ get mood(): string { return this.fight.on ? `${this.fight.move}${this.fight.phase}` : this.slipNow ?? (this.panic > 0 ? 'panic' : this.sling > 0 ? 'sling' : this.tow > 0.2 ? 'tow' : this.pilot.gear ? 'recover' : this.pilot.sliding ? 'drift' : 'race'); }
  gradeSpeed(): number { return lerp(0, 1, this.vehicle.speed / 60); }
}
