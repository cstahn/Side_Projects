import type { EventMap, V3, Vehicle } from '../core/types';
import { clamp, headingOf } from '../core/math';
import { Tint } from './gear';
import { Job, onCar, roofOf, type Finish } from './job';
import { LaneDriver, Route, roadPoint } from './road';

/** RUNAWAY: a golden loot pod bolts through traffic, dropping scrap. Hit it until it stops being a pod. */
export class Runaway extends Job {
  readonly id = 'runaway'; readonly title = 'Runaway'; protected override readonly farewell = 'It sends its regards.'; override readonly race = true;
  private pod: Vehicle | null = null; private drv: LaneDriver | null = null; private spot = roadPoint(); private r = new Route(); private hp = 1; private leak = 0; private kill = false; private hitT = 0; private juke = 0; private side = 1; private p: V3 = { x: 0, y: 0, z: 0 }; private gone = false; private dead = false; private byYou = false; private got = 0; private at: V3 = { x: 0, y: 0, z: 0 };

  plan(force: boolean): boolean {
    const w = this.k.way(), g = this.g; if (!this.r.build(g, this.me.pos, w.x, w.z, 220, 'calm') || this.r.len < 70) return false;
    for (let d = force && this.r.len < 130 ? 60 : 112; d < Math.min(this.r.len - 8, 190); d += 9) { this.r.at(g, d, this.spot); if (this.k.clear(this.spot.pos, 9) && this.k.onCourse(this.spot.pos)) return true; }
    return false;
  }
  begin(): void {
    const s = this.spot, g = this.g; this.view.timeLeft = 42; this.view.hint = 'Catch the golden car and wreck it.'; this.hp = 1; this.leak = 1; this.kill = this.gone = this.dead = this.byYou = false; this.hitT = this.juke = 0; this.got = this.k.scrap.taken;
    this.pod = this.k.spawn(['van', 'sedan'], 'rival', s.pos, headingOf(s.dir.x, s.dir.z), { paint: 0xd99a1c, paint2: 0x17191c, glow: Tint.scrap, speed: 22 });
    if (!this.pod) { this.gone = true; return; } this.drv = new LaneDriver(g, this.pod); this.drv.start('wander'); this.view.target = this.pod.pos;
    g.fx?.burst('sparks', s.pos, { power: 1.2, color: Tint.scrap }); g.audio?.play('horn', { pos: s.pos, rate: 1.25 });
  }
  step(dt: number): Finish | null {
    const v = this.pod, g = this.g; if (this.gone || !this.k.mine(v)) return this.quiet('It fell off the map. Impressive.');
    this.hitT -= dt;
    if (this.kill && !v.wrecked) { this.kill = false; this.byYou = true; g.vehicles.wreck(v, 1, 'ram', 1.8); }
    if (v.wrecked || this.dead) return this.jackpot(v);
    const d = this.near(v.pos), s = this.skill, scared = d < 26;
    // It panics when you are close, and gets smug when it thinks it is safe.
    let want = scared ? 36 + 7 * s : d > 170 ? 19 : d > 95 ? 26 + 4 * s : 32 + 6 * s; want -= (1 - this.hp) * 5;
    this.juke -= dt; if (scared && this.juke <= 0) { this.juke = 1.5 + (1 - s) * 1.2; this.side = -this.side; } this.drv!.side = scared ? this.side * (1.6 + 1.6 * s) : 0;
    this.drv!.step(dt, want, 1.05 + 0.2 * s, false);
    this.leak -= dt * (scared ? 1.5 : 1); if (this.leak <= 0 && v.speed > 8) { this.leak = 0.85; onCar(v, 0, 0.6, v.def.half.z, 1, this.p); this.k.scrap.drop(this.p, v.vel.x * 0.35, v.vel.z * 0.35, 3); }
    this.view.progress = clamp(1 - this.hp, 0, 1); this.view.hint = this.hp < 0.45 ? 'Nearly broken. Ram it again.' : scared ? 'Ram the golden car until it breaks.' : 'Catch the golden car and wreck it.';
    return null;
  }
  override impact(e: EventMap['impact']): void {
    const v = this.pod; if (!v || (e.a !== v && e.b !== v) || this.hitT > 0) return; const mine = this.byMe(e, v) || e.instigator === 1; if (!mine && e.force < 1) return;
    this.hitT = 0.35; this.hp -= Math.min(1, e.force * (mine ? 0.72 - 0.3 * this.skill : 0.25)); if (mine) for (let i = 0; i < 2 + Math.min(5, e.force * 4); i++) this.k.scrap.drop(e.point, v.vel.x * 0.6, v.vel.z * 0.6, 6);
    if (this.hp <= 0.02) this.kill = true;
  }
  override wreck(e: EventMap['wreck']): void { if (e.victim === this.pod) { this.dead = true; this.byYou ||= e.by === 1; } }
  private jackpot(v: Vehicle): Finish {
    const g = this.g; Object.assign(this.at, v.pos); for (let i = 0; i < 12; i++) this.k.scrap.drop(v.pos, v.vel.x * 0.5 + g.rng.range(-7, 7), v.vel.z * 0.5 + g.rng.range(-7, 7), 9);
    g.fx?.burst('confetti', v.pos, { power: 1.6, color: Tint.scrap }); g.fx?.burst('metal', v.pos, { power: 1.4 }); g.fx?.slowmo(0.35, 0.7); g.fx?.shake(0.6, v.pos);
    if (!this.byYou && this.near(v.pos) > 90 && this.view.progress < 0.05) return this.quiet('It found a wall without you.'); // nobody is paid for being somewhere else
    return this.byYou ? { won: true, text: 'JACKPOD', sub: 'It was only insured for walking pace.', quality: 0.9 + this.view.timeLeft / 60, at: this.at } : { won: true, text: 'IT PANICKED', sub: 'It hit something else. You get the credit.', quality: 0.6, at: this.at };
  }
  late(): Finish { return { won: false, text: 'IT GOT AWAY', sub: 'It is already telling its friends.' }; }
  override draw(alpha: number): void {
    const v = this.pod; if (!v || v.wrecked) return; onCar(v, 0, 0, 0, alpha, this.p); this.k.gear.beacon(this.p, Tint.scrap, 0.8, 'spot'); onCar(v, 0, roofOf(v) + 0.3, 0, alpha, this.p); this.k.gear.halo(this.p, Tint.scrap, 1.5, 0.7);
  }
  override end(): void { if (this.pod) this.k.retire(this.pod, this.drv); this.pod = null; this.drv = null; }
}
