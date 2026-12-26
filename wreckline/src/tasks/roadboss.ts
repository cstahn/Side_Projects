import type { RoadInfo } from '../core/types';
import type { EventMap, V3 } from '../core/types';
import { clamp } from '../core/math';
import { PAY, share } from '../score/tuning';
import { Tint } from './gear';
import { Job, type Finish } from './job';
import { Route, roadPoint } from './road';

const BOSSES = [['Nana Torque', 'She stopped for tea.'], ['Dex Overdraft', 'He had a run-up.'], ['Moose', 'He took the scenic wall.'], ['Prudence Vale', 'She used her indicators.'], ['Kid Static', 'Mostly sideways.']] as const;
const num = (n: number) => Math.round(n).toLocaleString('en-US');
/**
 * ROAD BOSS: this road has a record. Beat its time (a ghost light sets the pace) or its damage bill.
 * One number: the seconds on the card are the seconds to beat between the two lights, and the time that is told afterwards is the time between the same two
 * lights. Who is faster than the card has won. (The save keeps "seconds for the whole road", so that a run over another part of the road compares fairly.)
 */
export class RoadBoss extends Job {
  readonly id = 'roadboss'; readonly title = 'Road Boss'; protected override readonly farewell = 'The road will wait. It is a road.';
  /** The road of this job, for the road records: while it runs, and a moment after, one clock counts and not two. */ get where(): string { return this.road?.id ?? ''; }
  private r = new Route(); private road: RoadInfo | null = null; private kind: 'time' | 'damage' = 'time'; private a = 40; private b = 400; private d = 0; private run = false; private clock = 0; private pace = 34; private par = 10; private bill = 0; private boss = 0; private yours = false; private off = 0; private said = 0; private G = roadPoint(); private endP: V3 = { x: 0, y: 0, z: 0 }; private startP: V3 = { x: 0, y: 0, z: 0 }; private next: 'time' | 'damage' = 'time';

  plan(force: boolean): boolean {
    const g = this.g, w = this.k.way(); if (!this.r.build(g, this.me.pos, w.x, w.z, 760, 'road')) return false;
    const road = g.world.roads.find((x) => x.id === this.r.road); if (!road || this.r.len < (force ? 150 : 230)) return false;
    if (!this.k.open(this.r, 5, Math.min(this.r.len, 700))) return false; const rec = g.save.d.roads[road.id]; this.road = road; this.a = Math.min(60, this.r.len * 0.15); this.b = Math.min(this.r.len - 4, 700);
    // your own record can become too good to beat on a whim: then the damage bill is up for grabs instead
    const own = rec?.time ? road.length / rec.time : 0; this.kind = own > 52 ? 'damage' : this.next; return true;
  }
  begin(): void {
    const g = this.g, road = this.road!, rec = g.save.d.roads[road.id], s = this.skill, len = this.b - this.a; this.next = this.kind === 'time' ? 'damage' : 'time'; this.boss = (road.id.length * 7 + road.name.length) % BOSSES.length; this.run = false; this.clock = this.bill = this.off = this.said = 0; this.d = 0;
    // house pace: how fast this stretch can sensibly be driven, minus some mercy
    let bends = 0; for (let d = this.a; d < this.b; d += 20) bends += this.r.bend(g, d, d + 20); const house = clamp(40 - (bends / (len / 100)) * 13, 22, 40) * (0.84 + 0.24 * s), own = rec?.time ? road.length / rec.time : 0; this.yours = own > house && s > 0.45; this.pace = this.yours ? own : house; /* your own best is only thrown at you when things are going well */ this.par = len / this.pace;
    if (this.kind === 'time') { this.view.goal = 1; this.view.timeLeft = this.par + 9; } else { const base = 3500 + 4500 * s, mine = rec?.damage ?? 0; this.yours = mine > base && mine < base * 1.6 && s > 0.45; this.par = this.yours ? mine : base; this.view.goal = Math.round(this.par); this.view.timeLeft = 32; }
    this.r.at(g, this.b, this.G); Object.assign(this.endP, this.G.pos); this.r.at(g, this.a, this.G); Object.assign(this.startP, this.G.pos); this.view.target = this.endP; this.view.hint = this.kind === 'time' ? `Race to the light: ${this.par.toFixed(1)} s to beat.` : `Smash things for ${num(this.par)} on ${road.name}.`;
  }
  private get who(): string { return this.yours ? 'your record' : BOSSES[this.boss][0]; }
  step(dt: number): Finish | null {
    const g = this.g, me = this.me; this.d = this.r.project(g, me.pos, this.d); this.off = this.r.off(g, me.pos, this.d) > 26 ? this.off + dt : 0; if (this.off > 5) return this.quiet('That was a different road.');
    if (this.kind === 'damage') { /* up and down the road until the bill is long enough */ if (this.near(this.view.target === this.startP ? this.startP : this.endP) < 45) this.view.target = this.view.target === this.startP ? this.endP : this.startP; this.view.progress = Math.min(this.bill, this.par); if (this.t - this.said > 0.3) { this.said = this.t; this.view.hint = `${num(this.bill)} of ${num(this.par)}. Smash ${this.road!.name}`; } return this.bill >= this.par && this.view.timeLeft < 31 ? this.wonBill() : null; }
    if (!this.run) { if (this.d >= this.a) { this.run = true; this.clock = 0; this.view.timeLeft = this.par + 1.5; g.audio?.play('go'); g.events.emit('toast', { text: 'GO', sub: `Beat ${this.who}`, tone: 'info' }); } else if (this.t > 11) return this.quiet('Nobody crossed the start line. The road will wait.'); return null; }
    this.clock += dt; this.view.progress = clamp((this.d - this.a) / (this.b - this.a), 0, 1);
    if (this.t - this.said > 0.25) { this.said = this.t; const gap = (this.d - this.a) / this.pace - this.clock; this.view.hint = `Race to the light. ${gap >= 0 ? `${gap.toFixed(1)} s ahead of` : `${(-gap).toFixed(1)} s behind`} ${this.who}`; }
    // over the line, on that road: being about as far away in another street is not being there
    if (this.d >= this.b - 1 && Math.hypot(me.pos.x - this.endP.x, me.pos.z - this.endP.z) < 24 && Math.abs(me.pos.y - this.endP.y) < 6) return this.clock <= this.par ? this.wonTime() : this.late(); return null;
  }
  /** By road, not as the crow flies: a road with hairpins leads away from its end now and then. */ protected override metres(): number { return this.kind === 'time' ? this.b - this.d : 0; /* a street up and down: `off` knows when it was left */ }
  private wonTime(): Finish {
    const g = this.g, road = this.road!, part = (this.b - this.a) / road.length, whole = this.clock / part, old = g.save.d.roads[road.id]?.time ?? 0, ahead = this.par - this.clock;
    if (!old || whole < old) { g.save.d.roads[road.id] = { ...g.save.d.roads[road.id], time: Math.round(whole * 100) / 100 }; g.save.touch(); g.events.emit('record', { road: road.name, kind: 'time', value: this.clock, old: old * part }); }
    return { won: true, text: 'ROAD BOSS', sub: `${this.clock.toFixed(1)} s. ${this.yours ? `You needed ${this.par.toFixed(1)}. Awkward.` : `${this.who} needed ${this.par.toFixed(1)}. ${BOSSES[this.boss][1]}`}`, quality: 0.95 + clamp(ahead / 4, 0, 0.8), at: this.endP };
  }
  private wonBill(): Finish {
    const g = this.g, road = this.road!, old = g.save.d.roads[road.id]?.damage ?? 0, value = Math.round(this.bill); if (value > old) { g.save.d.roads[road.id] = { ...g.save.d.roads[road.id], damage: value }; g.save.touch(); g.events.emit('record', { road: road.name, kind: 'damage', value, old }); }
    return { won: true, text: 'ROAD BOSS', sub: `${road.name} is now mostly gravel.`, quality: 1 + this.view.timeLeft / 40, at: this.me.pos };
  }
  late(): Finish { return this.kind === 'time' ? { won: false, text: 'SECOND PLACE', sub: this.yours ? `Your own ${this.par.toFixed(1)} s stand.` : `${this.who}'s ${this.par.toFixed(1)} s stand. ${BOSSES[this.boss][1]}` } : { won: false, text: 'LIGHT DUSTING', sub: `${num(this.bill)} of damage. The road has had worse winters.` }; }
  private add(points: number): void { if (this.off <= 0) this.bill += points; }
  override smash(e: EventMap['smash']): void { if (e.instigator === 1) this.add(e.value * clamp(e.force, 0.5, 3) * share(this.g)); }
  override wreck(e: EventMap['wreck']): void { if (e.by === 1 && e.victim !== this.me) this.add(e.victim.def.value * clamp(e.force, 0.6, 3) * (e.cause === 'weapon' ? PAY.weapon : 1)); }
  override draw(): void {
    const K = this.k.gear; if (this.kind === 'damage') return; if (!this.run) K.beacon(this.startP, Tint.stunt, 1.1); K.beacon(this.endP, Tint.target, 1.2);
    if (!this.run) return; this.r.at(this.g, Math.min(this.b, this.a + this.clock * this.pace), this.G); const p = this.G.pos; K.beacon(p, Tint.ghost, 0.85, 'pin'); // the ghost: two lamps and a pool of light at record pace
    K.pool(p, 4, Tint.ghost, 0.3); const rx = -this.G.dir.z * 0.7, rz = this.G.dir.x * 0.7; p.y += 0.7; p.x += rx; p.z += rz; K.halo(p, Tint.ghost, 1.4, 0.8); p.x -= 2 * rx; p.z -= 2 * rz; K.halo(p, Tint.ghost, 1.4, 0.8);
  }
}
