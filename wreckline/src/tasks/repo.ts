import type { EventMap, V3, Vehicle } from '../core/types';
import { clamp, headingOf } from '../core/math';
import { Tint, type Gear } from './gear';
import { Job, onCar, roofOf, type Finish, type Kit } from './job';
import { has } from '../vehicle/talents';
import { laneFor, LaneDriver, roadPoint, Route, shove, steerTo, Trail } from './road';

const P: V3 = { x: 0, y: 0, z: 0 }, A: V3 = { x: 0, y: 0, z: 0 }, B: V3 = { x: 0, y: 0, z: 0 };
class Truck {
  hp = 1; charge = 0; hooked = false; snap = 0; rest = 0; far = 0; state: 'chase' | 'out' = 'chase'; crumb = -1; kill: 0 | 1 | 2 = 0; hitT = 0; private n = 0; private sep = 0; drv: LaneDriver | null = null;
  constructor(readonly v: Vehicle, readonly slot: number) {}
  /** Follow the player's own tracks until close, then go for the rear bumper. */
  chase(k: Kit, dt: number, skill: number, t: number): void {
    const g = k.g, v = this.v, p = g.vehicles.player, dx = p.pos.x - v.pos.x, dz = p.pos.z - v.pos.z, d = Math.hypot(dx, dz), T = k.trail; let want = 47 + 8 * skill, tx = p.pos.x, tz = p.pos.z;
    const line = clamp((v.fwd.x * p.fwd.x + v.fwd.z * p.fwd.z - 0.75) * 5, 0, 1), side = (this.slot === 1 ? -2.9 : this.slot === 2 ? 2.9 : 0) * line, behind = this.slot === 3 ? 13 : 5.2; // flank on the straights, single file through corners
    const away = (dx * p.fwd.x + dz * p.fwd.z) / (d || 1), onHim = T.count < 3 || d < 15 || (d < 42 && (away > 0.86 || away < -0.4)); let corner = 99;
    if (onHim) {
      this.crumb = -1; const lead = clamp(d / 40, 0, 0.6); tx += p.vel.x * lead - p.fwd.x * (d < 22 ? behind : 0) + p.right.x * side; tz += p.vel.z * lead - p.fwd.z * (d < 22 ? behind : 0) + p.right.z * side;
      want = Math.min(want + 8, Math.max(9, p.speed + clamp((d - behind - 1.5) * 0.7, -7, 15)));
    } else {
      if (this.crumb < T.oldest || (this.n & 15) === 0) this.crumb = Math.max(this.crumb, T.nearest(v.pos)); let hop = 0;
      while (this.crumb >= 0 && this.crumb < T.n - 1 && hop++ < 12) { T.get(this.crumb, P); if (Math.hypot(P.x - v.pos.x, P.z - v.pos.z) > 9 + v.speed * 0.3) break; this.crumb++; }
      if (this.crumb >= 0 && this.crumb < T.n) { T.get(this.crumb, P); tx = P.x; tz = P.z; }
      for (let i = 0; i < 9; i++) { const c = T.corner(this.crumb - 1 + i, v.def.handling.grip * 0.9); if (c < 90) corner = Math.min(corner, Math.sqrt(c * c + 2 * 17 * Math.max(0, i - 1) * Trail.GAP)); } // brake in time for the bend
      want = Math.min(want + (t < 9 ? 9 : 3), Math.max(26, p.speed + 14)); /* they arrive in a hurry */ want = Math.min(want, Math.max(13, corner));
    }
    if ((this.n++ & 7) === 0) { this.sep = 0; for (const o of g.vehicles.list) { if (o === v || o === p) continue; const ox = o.pos.x - v.pos.x, oz = o.pos.z - v.pos.z, al = ox * v.fwd.x + oz * v.fwd.z, la = ox * v.right.x + oz * v.right.z; if (al > -2 && al < 6 + v.speed * 0.6 && Math.abs(la) < 2.9) this.sep = la > 0 ? -0.45 : 0.45; } }
    const e = Math.abs(steerTo(v, tx, tz)); v.input.steer = clamp(v.input.steer + this.sep, -1, 1); if (e > 0.4) want = Math.min(want, e > 1.1 ? 13 : e > 0.7 ? 20 : 28);
    if (this.hooked) want = Math.max(5, p.speed - 9);
    v.input.throttle = v.speed < want ? 1 : 0; v.input.brake = v.speed > want + 3 ? clamp((v.speed - want) / 8, 0.2, 1) : 0; if (d > 13 && v.fwdSpeed > 6 && v.fwdSpeed < want - 1 && e < 0.5 && !this.hooked) shove(g, v, v.fwdSpeed > 48 ? 7 : 4.5 + 5 * skill, dt);
  }
}

/** The boom on the bed. Leaves its tip in B. */
function boom(K: Gear, v: Vehicle, alpha: number): void { const back = v.def.half.z; onCar(v, 0, 1.05, back * 0.15, alpha, A); onCar(v, 0, 2.5, back + 0.5, alpha, B); K.bar(A, B, 0.2, 0xffb21e); onCar(v, 0, 1.0, back * 0.8, alpha, A); onCar(v, 0, 1.95, back * 0.72, alpha, P); K.bar(A, P, 0.16, 0x15161f); }
/** A recovery truck on duty in a race (src/modes/pursuit.ts): boom, dangling hook, amber lights. */
export function drawTruck(K: Gear, v: Vehicle, alpha: number, flash: number, slot: number): void {
  boom(K, v, alpha); A.x = B.x; A.y = B.y - 0.9; A.z = B.z; K.bar(B, A, 0.05, 0xe8ecf5); if (v.wrecked) return; const f = Math.sin(flash * 11 + slot * 2) > 0; onCar(v, f ? 0.55 : -0.55, roofOf(v) + 0.15, 0, alpha, A); K.halo(A, Tint.tow, 3, 1.3);
}

/** REPO MEN: tow trucks want the car back. Outrun them, wreck them, or introduce them to a wall. */
export class Repo extends Job {
  readonly id = 'repo'; readonly title = 'Repo Men'; override readonly race = true;
  private trucks: Truck[] = []; private towed = 0; private limit = 6; private spots: { p: V3; h: number }[] = []; private shaken = 0; private broke = 0; private everHooked = false; private flash = 0; private sound = 0; private bye: V3 = { x: 0, y: 0, z: 0 };

  plan(force: boolean): boolean {
    const g = this.g, w = this.k.way(), T = this.k.trail; this.spots.length = 0; if (!force && (this.me.speed < 12 || has(this.me, 'repossessed'))) return false; /* they do not tow a colleague */ if ((g.modes?.view as { race?: { pursuit?: unknown[] } | null } | undefined)?.race?.pursuit?.length) return false; // the race already has its own
    for (let i = 0, d = 58; i < 7 && this.spots.length < 4; i++, d += 13) {
      const c = T.back(d); let h: number; if (c > 0 && T.back(d + 12) >= 0) { T.get(c, P); const e = T.back(d - 7); if (e < 0) continue; T.get(e, A); h = headingOf(A.x - P.x, A.z - P.z); }
      else { P.x = this.me.pos.x - w.x * d; P.y = this.me.pos.y; P.z = this.me.pos.z - w.z * d; const n = laneFor(g, P, w.x, w.z, 26); if (!n) continue; const r = roadPoint(); g.world.laneAt(n.lane, n.s, r); P.x = r.pos.x; P.y = r.pos.y; P.z = r.pos.z; h = headingOf(r.dir.x, r.dir.z); }
      if (this.near(P) > 36 && this.k.clear(P, 6)) this.spots.push({ p: { ...P }, h });
    }
    return this.spots.length >= 1;
  }
  begin(): void {
    const g = this.g, n = Math.min(this.spots.length, this.skill < 0.3 ? 2 : this.skill < 0.7 ? 3 : 4); this.view.timeLeft = 45; this.view.hint = 'Outrun the tow trucks, or slam them.'; this.towed = this.shaken = this.broke = this.flash = this.sound = 0; this.everHooked = false; this.limit = 6.5 - 1.5 * this.skill;
    for (let i = 0; i < n; i++) { const s = this.spots[i], v = this.k.spawn(['tusk', 'van', 'sedan'], 'rival', s.p, s.h, { paint: 0xffb21e, paint2: 0x15161f, glow: Tint.tow, speed: Math.min(44, this.me.speed + 8) }); if (v) this.trucks.push(new Truck(v, i)); }
    this.view.goal = Math.max(1, this.trucks.length); this.fleeT = this.preyT = 0; this.prey = null; this.aim(null, 0); g.audio?.play('horn', { pos: this.spots[0].p, rate: 0.7 });
  }
  step(dt: number): Finish | null {
    const g = this.g, me = this.me; this.flash += dt; let left = 0, close: Truck | null = null, cd = 1e9, hook: Truck | null = null;
    for (const t of this.trucks) {
      if (t.state === 'out') { t.drv?.step(dt, 20); continue; }
      const v = t.v; if (!this.k.mine(v)) { t.state = 'out'; this.shaken++; continue; }
      if (t.kill && !v.wrecked) g.vehicles.wreck(v, 1, t.kill === 2 ? 'wall' : 'ram', 1.7); t.kill = 0; t.hitT -= dt; t.rest -= dt;
      if (v.wrecked) { this.out(t, true); continue; }
      const d = this.near(v.pos); t.far = d > 125 ? t.far + dt : 0; if (t.far > 2) { this.out(t, false); continue; }
      left++; if (d < cd) { cd = d; close = t; } t.chase(this.k, dt, this.skill, this.t); if (t.hooked) hook = t;
    }
    if (hook) this.tow(hook, dt);
    else for (const t of this.trucks) {
      if (t.state === 'out' || t.rest > 0) continue; const d = this.near(t.v.pos), dv = Math.hypot(me.vel.x - t.v.vel.x, me.vel.z - t.v.vel.z);
      t.charge = d < 11 && dv < 14 && !me.wrecked && Math.abs(me.pos.y - t.v.pos.y) < 2.5 ? t.charge + dt / (1.2 - 0.45 * this.skill) : Math.max(0, t.charge - dt * 0.45);
      if (t.charge >= 1) { t.hooked = true; t.snap = 0; t.charge = 0; this.everHooked = true; g.audio?.play('hook', { pos: me.pos }); g.fx?.shake(0.3, me.pos); g.ui?.callout('HOOKED', 'Boost to snap the cable!', 'bad'); break; }
    }
    this.view.progress = this.shaken + this.broke; this.aim(close, dt);
    this.view.hint = hook ? 'HOOKED! Boost to snap the cable!' : cd < 16 ? 'Shake it, slam it, find it a wall.' : left < this.trucks.length ? `${left} to go. Keep going, or slam ${left > 1 ? 'them' : 'it'}.` : 'Outrun the tow trucks, or slam them.';
    if (this.towed > this.limit || (me.wrecked && hook)) return this.taken();
    if (!left) return this.broke > this.shaken ? { won: true, text: 'WHO TOWS THE TOW TRUCK', sub: `${this.broke} wrecked. Nobody came to collect them.`, quality: 1.1 + 0.25 * this.broke + (this.everHooked ? 0 : 0.15), at: this.bye } : { won: true, text: 'ADDRESS UNKNOWN', sub: 'They will send a letter.', quality: 1 + (this.everHooked ? 0 : 0.2), at: this.bye };
    return null;
  }
  private road = new Route(); private flee: V3 = { x: 0, y: 0, z: 0 }; private fleeT = 0; private spot = roadPoint(); /** The truck the arrow points at, and how long one has been right in front. */ private prey: Truck | null = null; private preyT = 0;
  /** Their distance has a rule of its own (125 m, two seconds): the way out may be as far away as it likes. */ protected override metres(): number { return 0; }
  /**
   * The arrow shows the way out: a place a good way down the road, the next one before it is reached. A truck that has been right in front of the bumper for a
   * moment is the better goal, until it is out of reach or behind.
   */
  private aim(t: Truck | null, dt: number): void {
    const me = this.me, w = this.k.way(), side = (q: V3): number => ((q.x - me.pos.x) * w.x + (q.z - me.pos.z) * w.z) / (this.near(q) || 1);
    const K = this.prey; if (K && (K.state === 'out' || K.hooked || !this.k.mine(K.v) || this.near(K.v.pos) > 70 || side(K.v.pos) < -0.2)) { this.prey = null; this.preyT = -2; }
    this.preyT = t && !t.hooked && this.near(t.v.pos) < 40 && side(t.v.pos) > 0.85 ? this.preyT + dt : Math.min(this.preyT + dt, 0); if (!this.prey && t && this.preyT > 0.6) this.prey = t; if (this.prey) { this.view.target = this.prey.v.pos; return; }
    const F = this.flee; this.fleeT -= dt; this.view.target = F; if (this.fleeT > 0 && (this.fleeT > 21 || (this.near(F) > 90 && side(F) > -0.2))) return;
    this.fleeT = 24; if (this.road.build(this.g, me.pos, w.x, w.z, 420, 'calm')) { this.road.at(this.g, Math.max(20, this.road.len - 8), this.spot); Object.assign(F, this.spot.pos); } else { F.x = me.pos.x + w.x * 250; F.y = me.pos.y; F.z = me.pos.z + w.z * 250; }
  }
  private out(t: Truck, wrecked: boolean): void {
    const g = this.g; t.state = 'out'; t.hooked = false; Object.assign(this.bye, t.v.pos); if (wrecked) { this.broke++; for (let i = 0; i < 5; i++) this.k.scrap.drop(t.v.pos, t.v.vel.x * 0.5, t.v.vel.z * 0.5, 7); } else { this.shaken++; t.drv = new LaneDriver(g, t.v); if (!t.drv.start('calm')) t.drv = null; }
    const n = this.trucks.length - this.shaken - this.broke; if (n > 0) g.events.emit('toast', { text: wrecked ? 'TOWED' : 'SHAKEN OFF', sub: n === 1 ? 'One to go' : `${n} to go`, tone: 'good' });
  }
  private tow(t: Truck, dt: number): void {
    const g = this.g, me = this.me, v = t.v, dx = v.pos.x - me.pos.x, dz = v.pos.z - me.pos.z, d = Math.hypot(dx, dz) || 1; this.towed += dt;
    if (d > 6.2) { const pull = me.def.handling.mass * me.mods.mass * Math.min(13, 6 + (d - 6) * 1.4) * dt; P.x = (dx / d) * pull; P.y = 0; P.z = (dz / d) * pull; g.vehicles.kick(me, P); }
    t.snap = me.boosting ? t.snap + dt : Math.max(0, t.snap - dt * 0.5); this.sound -= dt; if (this.sound <= 0) { this.sound = 0.35; g.fx?.burst('sparks', onCar(me, 0, 0.6, me.def.half.z, 1, A), { power: 0.7 }); }
    if (t.snap > 0.55 || d > 19) { t.hooked = false; t.rest = 3.6; t.charge = 0; this.towed = Math.max(0, this.towed - 0.8); g.fx?.burst('metal', me.pos, { power: 0.8 }); g.audio?.play('snap', { pos: me.pos }); g.ui?.callout('SNAPPED', 'Bill them for the cable', 'good'); g.score?.action('task', 'CUT LOOSE', 500, { pos: me.pos }); }
  }
  private taken(): Finish {
    const g = this.g, me = this.me; if (!me.wrecked) { onCar(me, 0, 0.6, me.def.half.z, 1, A); g.vehicles.damage(me, A, { x: me.fwd.x, y: 0, z: me.fwd.z }, 2.2); g.fx?.burst('metal', A, { power: 1 }); }
    return { won: false, text: 'REPOSSESSED', sub: 'They took one look and gave it back.' };
  }
  override impact(e: EventMap['impact']): void {
    for (const t of this.trucks) {
      const v = t.v; if (t.state === 'out' || (e.a !== v && e.b !== v) || t.hitT > 0) continue; let cut = 0, how: 1 | 2 = 1;
      if (this.byMe(e, v)) cut = e.a === this.me ? e.force * (0.62 - 0.2 * this.skill) : e.force * 0.16; else if (this.t < 2.5) continue; else if (!e.b) { cut = Math.max(0, e.force - 0.8) * 0.8; how = 2; } else if (e.force > 1.3) cut = 0.22;
      if (cut <= 0.02) continue; t.hitT = 0.3; t.hp -= cut; if (e.force > 0.8 && t.hooked) { t.hooked = false; t.rest = 3; } if (t.hp <= 0) t.kill = how;
    }
  }
  late(): Finish { return this.view.progress > 0 || !this.everHooked ? { won: true, text: 'CLOCKED OFF', sub: 'Their shift ended. Debt unchanged.', quality: 0.55, at: this.me.pos } : { won: false, text: 'SHIFT CHANGE', sub: 'You survived. The bumper has a new owner.' }; }
  override end(): void { for (const t of this.trucks) { t.hooked = false; this.k.retire(t.v, t.drv); } this.trucks.length = 0; }
  override draw(alpha: number): void {
    const K = this.k.gear, me = this.me;
    for (const t of this.trucks) {
      if (!this.k.mine(t.v)) continue; const v = t.v, back = v.def.half.z, on = !v.wrecked; boom(K, v, alpha);
      if (t.hooked) { onCar(me, 0, 0.6, me.def.half.z * 0.96, alpha, A); K.bar(B, A, 0.07, 0xe8ecf5); K.halo(A, Tint.danger, 0.9, 0.8); } else { A.x = B.x; A.y = B.y - 0.9; A.z = B.z; K.bar(B, A, 0.05, 0xe8ecf5); K.put('scrap', A, null, 0.5); }
      if (!on || t.state === 'out') continue; const f = Math.sin(this.flash * 11 + t.slot * 2) > 0 ? 1 : 0; onCar(v, f ? 0.55 : -0.55, roofOf(v) + 0.15, 0, alpha, A); K.halo(A, Tint.tow, 1.5, 0.9); if (t.charge > 0.15) { onCar(v, 0, 0.7, -back - 0.4, alpha, A); K.halo(A, Tint.danger, 1 + 2 * t.charge, t.charge); }
    }
  }
}
