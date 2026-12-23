import type { EventMap, V3, Vehicle } from '../core/types';
import { headingOf } from '../core/math';
import { Tint } from './gear';
import { Job, onCar, roofOf, type Finish } from './job';
import { LaneDriver, Route, roadPoint } from './road';

/** DOMINO: a convoy of tailgating pods. Wreck enough of anything inside ONE chain. */
export class Domino extends Job {
  readonly id = 'domino'; readonly title = 'Domino'; protected override readonly farewell = 'They parked. Beautifully.'; override readonly race = true;
  private pods: Vehicle[] = []; private drv: LaneDriver[] = []; private r = new Route(); private d0 = 0; private want = 6; private spot = roadPoint(); private count = 0; private best = 0; private over: V3 = { x: 0, y: 0, z: 0 }; private settle = 0; private p: V3 = { x: 0, y: 0, z: 0 }; private drops = 0;
  private static readonly GAP = 7.4;

  plan(force: boolean): boolean {
    const w = this.k.way(), g = this.g, G = Domino.GAP; if (!this.r.build(g, this.me.pos, w.x, w.z, 260, 'calm')) return false; const n = 5 + Math.round(2 * this.k.skill(this.id)), L = this.r.len;
    for (let d = force && L < 190 ? 70 : 120; d + n * G < Math.min(L, 235); d += 12) {
      let ok = true; for (let i = 0; i < n && ok; i++) { this.r.at(g, d + i * G, this.spot); ok = this.k.clear(this.spot.pos, 6.5) && this.k.onCourse(this.spot.pos); } if (!ok) continue;
      this.d0 = d; this.want = n; return true;
    }
    return false;
  }
  begin(): void {
    const g = this.g; this.count = this.best = this.settle = this.drops = 0; this.view.timeLeft = 38; this.view.hint = this.want_();
    for (let i = this.want - 1; i >= 0; i--) {
      this.r.at(g, this.d0 + i * Domino.GAP, this.spot); const s = this.spot, v = this.k.spawn(['hatch', 'sedan'], 'traffic', s.pos, headingOf(s.dir.x, s.dir.z), { paint: i & 1 ? 0xf4f7ff : 0x15161f, paint2: i & 1 ? 0x15161f : 0xf4f7ff, glow: Tint.target, speed: 11 }); if (!v) continue;
      v.health = 0.5; this.pods.push(v); const D = new LaneDriver(g, v); D.start('calm'); this.drv.push(D);
    }
    this.view.goal = Math.max(2, Math.min(this.pods.length, 3 + Math.round(2.2 * this.skill))); this.view.hint = this.want_(); const mid = this.pods[this.pods.length >> 1]; this.view.target = mid?.pos;
  }
  private want_(): string { return `Wreck ${this.view.goal > 1 ? this.view.goal : 'some'} of the tailgaters in one chain.`; }
  step(dt: number): Finish | null {
    if (!this.pods.length) return this.quiet('The dominoes stayed in the box.');
    let live: Vehicle | null = null, ld = 1e9; for (let i = 0; i < this.pods.length; i++) { const v = this.pods[i]; if (!this.k.mine(v) || v.wrecked) continue; if (!v.loose) this.drv[i].step(dt, 11.5, 1, true); const d = this.near(v.pos); if (d < ld) { ld = d; live = v; } }
    this.view.target = live?.pos ?? this.over; this.view.progress = Math.min(this.count, this.view.goal);
    const left = this.view.goal - this.count; this.view.hint = this.count ? (left > 0 ? this.me.wrecked ? `${left} more. They are still standing there` : `${left} more before the chain ends!` : 'Timber!') : this.drops ? 'Same chain, please. Again!' : this.want_();
    if (left <= 0) { this.settle += dt; this.view.timeLeft += dt; if (this.settle > 1.1) { const extra = this.count - this.view.goal; return { won: true, text: extra > 1 ? 'DOMINO CATHEDRAL' : 'DOMINO EFFECT', sub: `${this.count} down. Physics sends an invoice.`, quality: 1 + 0.2 * extra + this.view.timeLeft / 90, at: this.over }; } }
    return null;
  }
  override wreck(e: EventMap['wreck']): void {
    if (e.by !== 1 || e.victim === this.me) return; if (!this.pods.includes(e.victim) && !this.pods.some((v) => this.k.mine(v) && Math.hypot(v.pos.x - e.pos.x, v.pos.z - e.pos.z) < 45)) return; /* a crash three streets away is no domino */ this.count++; this.best = Math.max(this.best, this.count); Object.assign(this.over, e.pos); if (this.count <= this.view.goal) this.g.audio?.play('domino', { pos: e.pos, rate: 0.9 + this.count * 0.12 });
    for (const v of this.pods) if (!v.wrecked && this.k.mine(v)) { const d = Math.hypot(v.pos.x - e.pos.x, v.pos.z - e.pos.z); if (d < 22) v.health = Math.min(v.health, 0.22); } // a falling domino makes the next one wobble
  }
  /** Banking, or letting the clock run out, ends the row. Being wrecked does not: that is punishment enough, and the rest of them still stand there. */
  override bank(lost = false): void { if (!lost && this.count > 0 && this.count < this.view.goal) { this.count = 0; this.drops++; } }
  late(): Finish { return this.best ? { won: false, text: 'STANDING OVATION', sub: this.best === 1 ? 'You tipped one over and stopped. Monster.' : `${this.best} fell. The rest are applauding.` } : { won: false, text: 'STILL STANDING', sub: 'Tidiest traffic jam of the year.' }; }
  override draw(alpha: number): void { let first = true; for (const v of this.pods) { if (!this.k.mine(v) || v.wrecked) continue; if (first) { onCar(v, 0, 0, 0, alpha, this.p); this.k.gear.beacon(this.p, Tint.target, 0.8, 'spot'); first = false; } onCar(v, 0, roofOf(v) + 0.25, 0, alpha, this.p); this.k.gear.halo(this.p, Tint.target, 1, 0.6); } }
  override end(): void { for (let i = 0; i < this.pods.length; i++) this.k.retire(this.pods[i], this.drv[i]); this.pods.length = this.drv.length = 0; }
}
