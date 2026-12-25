/**
 * FIGHT: the five things a rival can do to another car, as small choreographies. Every one of them is only steering, pedals and boost.
 *
 *  pit    Nana's masterpiece. Tuck in beside the rear wheel, indicate, match speed, wait for the corner, one tap, drive on.
 *  slam   alongside: a little swing away, then hard over.
 *  check  in front of somebody: line up and stand on the brakes.
 *  shunt  behind somebody: line up, boost, bang.
 *  block  in front of somebody: be wherever they want to be.
 */
import type { Vehicle } from '../core/types';
import { clamp } from '../core/math';
import type { Move } from './drivers';
import type { Rival, Seen } from './rival';

export type Why = 'grudge' | 'audit' | 'sport';
/** Air between the two cars before the tap, metres. The tap needs a little run-up. */
const PIT_GAP = 0.95;
const ORDER: Move[] = ['pit', 'slam', 'check', 'shunt', 'block'];

export class Fight {
  move: Move | null = null; target: Vehicle | null = null; why: Why = 'sport'; phase = 0; /** seconds in this move, in this phase */ t = 0; pt = 0;
  side: 1 | -1 = 1; cool = 0; landed = false; ds = 0; dx = 0; private calm = 0; private quiet = 0; private startSide = 0;
  constructor(private r: Rival) {}
  get on(): boolean { return this.move !== null; }
  reset(): void { this.stop(2 + this.r.f.g.rng.range(0, 3)); this.quiet = 0; }
  stop(cool: number): void {
    const p = this.r.pilot; if (this.move === 'pit') this.r.vehicle.rig.indicator = 0;
    this.move = null; this.target = null; this.phase = 0; this.t = this.pt = 0; this.landed = false; this.calm = 0; p.hold = NaN; p.bite = 1; p.stamp = false; this.cool = cool;
    // glide back to the line from wherever the move ended
    if (p.line && this.r.at) { const S = p.line.strip; p.shift = clamp(this.r.at.side - S.read(p.line.side, this.r.at.s), -14, 14); }
  }
  private next(): void { this.phase++; this.pt = 0; }

  /** Look round for somebody worth hitting. Called about ten times a second. */
  choose(seen: readonly Seen[], n: number, dt: number): void {
    const r = this.r, d = r.d, f = r.f, v = r.vehicle; if (this.quiet > 0) this.quiet -= dt; if (this.cool > 0) { this.cool -= dt; return; }
    if (this.move || v.speed < 14 || v.health < 0.16 || v.stun > 0.05 || r.pilot.gear !== 0 || r.fresh > 0 || f.clock < f.truce) return;
    const eager = d.aggression * r.lv.aggression * (r.late > 0 ? 1.5 : 1) /* the last kilometre is worth a dent */; let best = 0, bm: Move | null = null, bs: Seen | null = null, bw: Why = 'sport';
    for (let i = 0; i < n; i++) {
      const q = seen[i], o = q.v; if (!q.racer || o.wrecked || q.racer.finished || q.racer.fresh > 0 || Math.abs(q.ds) > 48) continue;
      const anger = r.book.anger(o.id), audit = r.audit === o.id ? 0.85 : 0; let want = Math.max(anger, audit); const why: Why = anger >= audit && anger > 0 ? 'grudge' : audit ? 'audit' : 'sport';
      if (why === 'sport') { if (this.quiet > 0 || eager < 0.05) continue; want = eager * 0.55; }
      if (o.kind === 'player' && f.hunters(o, r) >= (why === 'sport' ? 1 : 2)) continue;
      const len = v.def.half.z + o.def.half.z, gap = q.ds > 0 ? q.ds - len : q.ds + len, lat = Math.abs(q.side - r.at.side), rel = v.speed - o.speed;
      for (const m of ORDER) {
        const like = d.moves[m]; if (!like) continue; let fit = 0;
        if (m === 'pit') fit = q.ds > -2 && gap < (rel > 2 ? 32 : 17) && rel > -5 ? 1 - Math.max(0, gap) * 0.012 : 0;
        else if (m === 'slam') fit = Math.abs(q.ds) < len * 0.95 && lat < 9 && Math.abs(rel) < 12 ? 1 : 0;
        else if (m === 'check') fit = gap < -2.5 && gap > -13 && lat < 3.5 && rel < 3 && o.speed > 15 && r.straight > 45 ? 1 : 0;
        else if (m === 'shunt') fit = q.ds > 0 && gap > 1.5 && gap < 38 && rel > -9 && r.straight > gap + 25 ? 0.95 - gap * 0.008 : 0;
        else fit = gap < -7 && gap > -34 && rel < -0.5 && r.straight > 60 ? 0.8 : 0;
        const score = want * like * fit; if (score > best) { best = score; bm = m; bs = q; bw = why; }
      }
    }
    if (!bm || !bs) return;
    if (bw === 'sport') { this.quiet = f.g.rng.range(1.2, 3); if (!f.g.rng.chance(best * 1.3)) return; } else if (best < 0.12) return;
    this.begin(bm, bs.v, bw, bs.side);
  }
  begin(m: Move, o: Vehicle, why: Why, side = NaN): void {
    const r = this.r, S = r.at.strip; this.move = m; this.target = o; this.why = why; this.phase = 0; this.t = this.pt = 0; this.landed = false; this.calm = 0; r.stats.attacks++; if (why === 'grudge') r.stats.revenge++;
    const os = side === side ? side : r.at.side; this.startSide = os;
    // work from the side that has more road
    const room = S.read(S.half, r.at.s) - 1, L = os + room, R = room - os, need = r.vehicle.def.half.x + o.def.half.x + 1; this.side = L < need + 0.5 ? 1 : R < need + 0.5 ? -1 : r.at.side >= os ? 1 : -1;
    if (why !== 'sport') r.speak('grudge'); if (m === 'pit') r.vehicle.rig.indicator = this.side > 0 ? -1 : 1; if (m === 'shunt' || m === 'slam') if (r.d.show > 0.05) r.honk();
  }

  /** A hit between this car and its target happened. */
  touched(force: number, wrecked: boolean): void {
    if (!this.move || this.landed || (this.move === 'pit' && this.phase < 1) || this.move === 'block') return; if (force < 0.12 && !wrecked) return; this.landed = true;
    const r = this.r; r.stats.landed++; if (this.why === 'grudge' && this.target) { r.stats.avenged++; r.book.paid(this.target.id, wrecked); } r.speak('revenge', this.target ?? undefined);
  }

  /** One step of the move in progress. */
  run(dt: number): void {
    const r = this.r, p = r.pilot, v = r.vehicle, o = this.target!, f = r.f; this.t += dt; this.pt += dt; p.stamp = false;
    const c = f.racerOf(o); if (!c || o.wrecked || c.finished || v.stun > 0.45) { this.stop(o.wrecked ? 4 : 2); return; }
    r.relative(o, this); const len = v.def.half.z + o.def.half.z, wide = v.def.half.x + o.def.half.x, S = r.at.strip, room = S.read(S.half, r.at.s) - v.def.half.x - 0.35, mine = r.at.side, his = this.dx, rel = v.speed - o.speed, hisOff = Math.abs(his) > S.read(S.half, r.at.s) + 2.5;
    if (hisOff || Math.abs(this.ds) > 62) { this.stop(1.5); return; }
    const angry = 1 / Math.max(0.35, r.d.aggression + 0.35);
    switch (this.move) {
      case 'pit': {
        const goalDs = len - 1.5, near = this.ds < len + 7; let goalX = his + this.side * (wide + PIT_GAP);
        if (this.phase === 0) { // the approach: patient, and always with the indicator on
          if (near && Math.abs(goalX) > room + 0.5) { this.side = this.side > 0 ? -1 : 1; goalX = his + this.side * (wide + PIT_GAP); }
          else if (!near) { const out = r.turnsTo; if (out && Math.abs(his - out * (wide + PIT_GAP)) < room) this.side = out > 0 ? -1 : 1; else if (Math.abs(goalX) > room) this.side = his > 0 ? -1 : 1; } // from the outside of the next bend, if there is road
          v.rig.indicator = this.side > 0 ? -1 : 1; const ex = goalX - mine, es = this.ds - goalDs;
          p.hold = near && (r.toCorner > 6 || this.calm > 0.12) ? goalX : NaN; p.bite = 1.6; p.cap = Math.max(8, o.speed + clamp(es * 1.15, -7, 13)); r.wantBoost = es > 4 && r.straight > 25;
          this.calm = Math.abs(es) < 1.35 && Math.abs(ex) < 0.7 ? this.calm + dt : Math.max(0, this.calm - dt);
          const corner = r.toCorner > 2 && r.toCorner < o.speed * 1.5, ready = this.calm > 0.3; if (ready && (corner || (this.pt > 2.4 + r.d.patience * 1.4 && r.toCorner > 40))) { this.next(); break; }
          if (this.t > 10 + r.d.patience * 14) this.stop(3);
        } else if (this.phase === 1) { // the tap: one clean diagonal through the back wheel, and stay in it for a breath
          p.hold = his - this.side * 2.4; p.bite = 3.4; p.cap = o.speed + 3; r.wantBoost = false; if (this.landed) this.calm += dt; else this.calm = 0; if (this.calm > 0.16 || this.pt > 0.9) this.next();
        } else { // and away, as if nothing had happened
          v.rig.indicator = 0; p.hold = clamp(mine + this.side * 2, -room, room); p.bite = 1.8; p.cap = 1e3; r.wantBoost = r.straight > 20; if (this.pt > 0.8) this.stop(this.landed ? 9 : 3);
        } break;
      }
      case 'slam': {
        if (this.phase === 0) {
          this.side = mine >= his ? 1 : -1; p.hold = clamp(his + this.side * (wide + 1.9), -room, room); p.bite = 1.6; p.cap = Math.max(8, o.speed + clamp((this.ds - 0.4) * 1.3, -8, 10)); r.wantBoost = this.ds > len;
          const lat = Math.abs(mine - his) - wide; if (this.pt > 0.28 && Math.abs(this.ds) < len * 0.55 && lat < 3.2) this.next(); else if (this.t > 5.5) this.stop(2 * angry);
        } else if (this.phase === 1) { p.hold = his - this.side * 3; p.bite = 3.4; p.cap = Math.max(12, o.speed + clamp(this.ds * 1.2, -4, 5) + 1); if (this.landed || this.pt > 0.8) this.next(); }
        else { p.hold = clamp(mine + this.side * 0.6, -room, room); p.bite = 1.5; p.cap = 1e3; if (this.pt > 0.35) this.stop((this.landed ? 6 : 2.5) * angry); }
        break;
      }
      case 'check': {
        p.bite = 2.2; if (this.phase === 0) { p.hold = his; if (this.ds > -len * 0.6 || this.ds < -24) { this.stop(2); return; } if (Math.abs(mine - his) < 1.1 && this.ds > -len - 9 && rel < 5) this.next(); else if (this.t > 3) this.stop(3); }
        else if (this.phase === 1) { p.hold = his; p.stamp = true; if (this.landed || this.pt > 0.55 || v.speed < 9) this.next(); }
        else { p.hold = mine; r.wantBoost = true; if (this.pt > 0.5) this.stop(8 * angry); }
        break;
      }
      case 'shunt': {
        const lead = clamp((o.vel.x * -S.read(S.tz, r.at.s) + o.vel.z * S.read(S.tx, r.at.s)) * 0.25, -2, 2); p.hold = this.ds - len < 26 ? his + lead : NaN; p.bite = 2; p.cap = 1e3; r.wantBoost = this.ds - len < 34 && Math.abs(mine - his) < 2.4;
        if (this.landed || this.ds < len * 0.4) { this.stop((this.landed ? 6 : 2) * angry); return; } if (this.t > 6 || r.straight < 14) this.stop(2.5);
        break;
      }
      case 'block': {
        // follows a beat late, so a feint beats it
        this.startSide += (his - this.startSide) * Math.min(1, dt / (0.25 + r.d.skill.react)); p.hold = clamp(this.startSide, -room, room); p.bite = 1.3; p.cap = 1e3;
        if (this.ds > -len * 0.8 || this.ds < -42 || this.t > 3.2 + r.d.aggression * 2 || r.straight < 25) this.stop(4 * angry);
        break;
      }
    }
  }
}
