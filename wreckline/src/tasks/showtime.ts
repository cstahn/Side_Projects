import type { EventMap, V3 } from '../core/types';
import { clamp } from '../core/math';
import type { Collectible, CollectEvent } from './collect';
import { Tint } from './gear';
import { Job, type Finish } from './job';
import { Route, roadPoint } from './road';

type Act = 'jump' | 'billboard' | 'drift' | 'near';
/** SHOWTIME: a stunt marked by a beam of light. The cameras are on, for once on purpose. */
export class Showtime extends Job {
  readonly id = 'showtime'; readonly title = 'Showtime'; override readonly race = true;
  private act: Act = 'near'; private last: Act | '' = ''; private r = new Route(); private T = roadPoint(); private spot: V3 = { x: 0, y: 0, z: 0 }; private item: Collectible | null = null; private done = false; /** Metres to the light at the start. */ private from = 0; private sum = 0; private seconds = 0; private inside = false; private passed = false; private fly = 0;

  plan(force: boolean): boolean {
    const w = this.k.way(), g = this.g, m = this.me.pos, acts: Act[] = []; const ok = this.r.build(g, m, w.x, w.z, 520, 'calm');
    const jump = this.k.collect.nearest(m, { kind: 'jump', min: 60, max: 420, dir: w, any: true }), sign = this.k.collect.nearest(m, { kind: 'billboard', min: 60, max: 380, dir: w });
    if (jump && this.k.onCourse(jump.pos)) acts.push('jump'); if (sign && this.k.onCourse(sign.pos)) acts.push('billboard');
    const corner = ok && !this.k.race ? this.corner() : -1; if (corner > 0) acts.push('drift'); if (ok && this.r.len > 240 && (force || g.traffic?.count > 5)) acts.push('near');
    if (acts.length > 1) { const i = acts.indexOf(this.last as Act); if (i >= 0) acts.splice(i, 1); } if (!acts.length) return false; this.act = g.rng.pick(acts); this.item = null;
    if (this.act === 'jump') { this.item = jump; Object.assign(this.spot, jump!.pos); } else if (this.act === 'billboard') { this.item = sign; Object.assign(this.spot, sign!.pos); }
    else { this.r.at(g, this.act === 'drift' ? corner : Math.min(this.r.len - 6, 430), this.T); Object.assign(this.spot, this.T.pos); }
    return this.act === 'jump' || this.act === 'billboard' || (this.k.onCourse(this.spot) && this.k.open(this.r, 5, this.act === 'drift' ? corner : Math.min(this.r.len - 6, 430)));
  }
  /** Middle of a proper corner ahead. Any junction will do: there is always a way to turn. */
  private corner(): number {
    const R = this.r, g = this.g; for (let d = 80; d < Math.min(R.len - 40, 360); d += 10) if (R.bend(g, d, d + 34) > 0.75) return d + 17;
    for (const l of R.lanes) { const e = l.pts[l.pts.length - 1], d = this.near(e); if (l.next.length > 1 && d > 90 && d < 340) return R.project(g, e, d) + 9; } return -1;
  }
  begin(): void {
    this.last = this.act; this.sum = this.seconds = this.fly = 0; this.done = this.inside = this.passed = false; const V = this.view, s = this.skill; V.target = this.spot; const d = (this.from = this.near(this.spot));
    if (this.act === 'drift') { V.goal = 1.2 + 1.3 * s; V.timeLeft = d / 20 + 13; } else if (this.act === 'near') { V.goal = 4 + Math.round(3 * s); V.timeLeft = 32; } else { V.goal = 1; V.timeLeft = d / 20 + 14; }
    V.hint = this.line();
  }
  private line(): string { return this.act === 'jump' ? `Take ${this.item?.name ?? 'the jump'}. Land on something.` : this.act === 'billboard' ? 'Go through the billboard. The art, not the legs.' : this.act === 'drift' ? (this.inside ? 'Sideways! Hold it!' : 'Drift the lit corner. Style counts.') : 'Near misses before the light. No touching.'; }
  step(dt: number): Finish | null {
    const V = this.view, me = this.me, d = this.near(this.spot);
    if (this.act === 'drift') { this.inside = d < 48; if (this.inside && me.drifting && !me.wrecked) this.sum += dt; V.progress = Math.min(V.goal, this.sum); if (this.sum >= V.goal) this.done = true; if (this.done && (!me.drifting || !this.inside)) return this.applause(clamp(0.8 + this.sum / V.goal / 3, 1, 2)); }
    else if (this.act === 'near') { V.progress = Math.min(V.goal, this.sum); if (this.sum >= V.goal) return this.applause(1 + V.timeLeft / 40); if (d < 13) this.passed = true; if (this.passed && this.t > 4) return this.late(); }
    else if (this.done) return this.applause(1 + this.fly * 0.25);
    V.hint = this.line(); return this.leaving(this.spot, Math.max(300, this.act === 'near' ? 480 : 0), dt) ? this.quiet('The cameras cut to the weather.') : null;
  }
  private applause(q: number): Finish {
    const g = this.g; g.fx?.burst('confetti', this.me.pos, { power: 1.4 }); g.audio?.play('crowd', { vol: 0.8 }); const sub = { jump: 'Air traffic control would like a word.', billboard: 'Critics call it "a breakthrough".', drift: 'The tyres are now a rumour.', near: 'The pods have filed a group complaint.' }[this.act];
    return { won: true, text: { jump: 'NAILED IT', billboard: 'BREAKTHROUGH', drift: 'SIDEWAYS SHOW', near: 'UNTOUCHABLE' }[this.act], sub, quality: q, at: this.spot };
  }
  override nearMiss(e: EventMap['nearMiss']): void { if (this.act === 'near' && e.v === this.me && this.near(this.spot) < this.from + 40) this.sum++; } // on the way to the light, not on the way home
  override impact(e: EventMap['impact']): void { if (this.act === 'near' && e.b && (e.a === this.me || e.b === this.me) && e.speed > 5 && this.sum > 0) { this.sum = Math.max(0, this.sum - 1); this.g.ui?.tag('TOUCHED IT', this.me.pos); } }
  override hitThing(e: CollectEvent): void { if (e.item === this.item) { this.done = true; this.fly = e.seconds ?? 0; } }
  late(): Finish { return { won: false, text: { jump: 'GROUNDED', billboard: 'AD CONTINUES', drift: 'STRAIGHT PAST', near: 'TOO POLITE' }[this.act], sub: { jump: 'The ramp waited. The ramp remembers.', billboard: 'Thank you for watching this message.', drift: 'Corners are just sideways opportunities.', near: 'You gave way. On television.' }[this.act] }; }
  override draw(): void { this.k.gear.beacon(this.spot, Tint.stunt, this.inside ? 1.4 : 1.15); this.k.gear.pool(this.spot, this.act === 'drift' ? 16 : 9, Tint.stunt, 0.18); }
}
