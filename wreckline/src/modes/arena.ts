/**
 * DEMOLITION ARENA: three minutes, no road. Damage pays, wrecks pay a lot, wrecks in a row pay more, being wrecked costs.
 * Bodywork grows back when you keep out of trouble for a few seconds, or at once with any power-up.
 * Whoever leads has a price on his head (wrecking him pays half as much again), and small cars earn more for wrecking big ones.
 * Last half minute: double damage. Never wrecked at all: a bonus worth a wreck and a half.
 */
import { Layer, type RunResult } from '../core/contracts';
import type { V3, Vehicle } from '../core/types';
import { clamp, headingOf } from '../core/math';
import { buildBowl, type Bowl } from './courses';
import { tierFor, type EventDef } from './events';
import type { Modes, Rules, Spot } from './modes';
import { headline } from './voice';

export interface Fighter { id: number; name: string; color: number; v: Vehicle; score: number; wrecks: number; downs: number; row: number; rowT: number; you: boolean; downT: number; calm: number; place_: number }
/** Arena points. Damage is paid per unit of scoring force (0..3 per hit). */
export const PAY = { damage: 90, pod: 60, wreck: 500, heavy: 900, rowStep: 0.5, rowMax: 2.5, bounty: 1.5, rowTime: 10, downed: 250, whole: 750, double: 30 } as const;
const HEAL = { wait: 4.5, rate: 0.07, power: 0.35 } as const;

export class Arena implements Rules {
  readonly grid = true; readonly outro = 3; readonly wreckShow = 2.6;
  bowl!: Bowl; readonly fighters: Fighter[] = []; private order: Fighter[] = []; private byId = new Map<number, Fighter>(); private me!: Fighter;
  double = false; private e!: EventDef; private n = 0; private lead = 0; private outT = 0; private told = false; private src: unknown = null; private spot_: Spot = { pos: { x: 0, y: 0, z: 0 }, heading: 0, speed: 0 }; private heavyT = 0; private guests: Vehicle[] = []; private kingT = 0; private scoldT = -99; private tv: V3 = { x: 0, y: 0, z: 0 };
  constructor(private m: Modes) {
    const g = m.g, on = () => m.live && m.event.mode === 'arena' && m.view.phase === 'play';
    g.events.on('impact', (e) => {
      if (!on() || !e.b) return; const by = this.byId.get(e.instigator); if (!by) return; const hit = e.a.id === by.id ? e.b : e.b.id === by.id ? e.a : e.b; if (hit.id === by.id || hit.wrecked) return; const f = this.byId.get(hit.id);
      this.pay(by, (f ? PAY.damage : PAY.pod * 0.5) * clamp(e.force, 0, 3));
    });
    g.events.on('wreck', (e) => {
      if (!on()) return; const f = this.byId.get(e.victim.id), by = this.byId.get(e.by);
      if (by && by !== f) {
        by.wrecks++; by.row = by.rowT > 0 ? by.row + 1 : 1; by.rowT = PAY.rowTime; const k = Math.min(PAY.rowMax, 1 + (by.row - 1) * PAY.rowStep), top = !!f && this.order[0] === f && f.score > 1000; this.pay(by, (f ? PAY.wreck * this.pluck(by.v, f.v) * (top ? PAY.bounty : 1) : e.victim.heavy ? PAY.heavy : PAY.pod) * k); if (by.you && top) this.m.say('bounty', 'hot', 1);
        if (by.you && f && by.row >= 2) this.m.say('hatTrick', 'hot', 2, String(by.row));
      }
      if (f) { f.downs++; f.row = 0; f.rowT = 0; f.downT = 0; f.score = Math.max(0, f.score - PAY.downed); if (f.you) g.ui.tag(`-${PAY.downed}`, f.v.pos); }
    });
    g.events.on('powerupGet', (e) => { if (!on()) return; const f = this.byId.get(e.v.id); if (!f || e.v.wrecked) return; g.vehicles.repair(e.v, HEAL.power); if (f.you && e.v.health < 0.9) this.m.say('patched', 'good', 4); });
  }
  /** Picking on somebody your own size: an armoured van gets less for squashing a hatchback than the other way round. */
  private pluck(a: Vehicle, b: Vehicle): number { return clamp(Math.pow(b.def.handling.mass / a.def.handling.mass, 0.4), 0.55, 1.6); }
  private pay(f: Fighter, p: number): void { const n = Math.round(p * (this.double ? 2 : 1)); f.score += n; if (f.you && n >= 40) this.m.g.ui.tag(`+${n}`, f.v.pos); }

  begin(e: EventDef): void {
    const g = this.m.g, view = this.m.view, P = g.vehicles.player; this.e = e; if (this.src !== g.world.lanes) { this.src = g.world.lanes; this.bowl = buildBowl(g.world, e.district, 8); this.sweep(this.bowl); }
    const B = this.bowl, keys = (e.rivals ?? []).slice(0, Math.min(7, B.spawns.length - 1)); g.traffic.density = B.walled ? e.traffic : Math.max(e.traffic, 0.3);
    this.m.place(P, B.spawns[0], 0); (g.rivals as { tier?: string }).tier = tierFor(e, g.save.d.level); g.rivals.spawnGrid(keys, B.spawns.slice(1, keys.length + 1));
    const F = this.fighters; F.length = 0; this.byId.clear(); this.guests.length = 0; const add = (id: number, name: string, color: number, v: Vehicle, you: boolean) => { const f: Fighter = { id, name, color, v, score: 0, wrecks: 0, downs: 0, row: 0, rowT: 0, you, downT: 0, calm: 0, place_: 1 }; F.push(f); this.byId.set(id, f); this.m.hold(v, v.pos.x, v.pos.z); return f; };
    this.me = add(P.id, 'You', P.paint, P, true); for (const r of g.rivals.list) add(r.id, r.name, r.color, r.vehicle, false);
    const R = g.rivals as { setArena?: (centre: V3, radius: number, walled?: boolean) => void }; R.setArena?.(B.centre, B.radius, B.walled);
    this.order = [...F]; this.n = 0; this.double = this.told = false; this.lead = 0; this.outT = 0; this.heavyT = 20; this.kingT = 0; this.scoldT = -99; view.racers = F.length; view.objective = 'Wrecks pay. Being wrecked costs'; this.publish();
  }
  /** Nobody starts on top of a crate: a starting place with something on it moves along the ring until it is free. */
  private sweep(B: Bowl): void {
    const g = this.m.g, o: V3 = { x: 0, y: 0, z: 0 }, d: V3 = { x: 0, y: 0, z: 0 }, free = (x: number, y: number, z: number): boolean => { for (let i = 0; i < 12; i++) for (const h of [0.35, 0.9]) { o.x = x; o.y = y + h; o.z = z; d.x = Math.sin((i / 6) * Math.PI); d.z = Math.cos((i / 6) * Math.PI); if (g.physics.ray(o, d, 3.6, Layer.PROP | Layer.WORLD | Layer.SETPIECE)) return false; } return true; };
    for (const s of B.spawns) {
      if (free(s.pos.x, s.pos.y, s.pos.z)) continue; const dx = s.pos.x - B.centre.x, dz = s.pos.z - B.centre.z, turn = s.heading - headingOf(-dx, -dz);
      search: for (let k = 1; k <= 16; k++) for (const w of [1, -1]) for (const f of [1, 0.88, 0.76]) { const a = (w * k * Math.PI) / 36, x = B.centre.x + (dx * Math.cos(a) - dz * Math.sin(a)) * f, z = B.centre.z + (dx * Math.sin(a) + dz * Math.cos(a)) * f, y = g.world.groundY(x, z); if (Math.abs(y - s.pos.y) > 1.5 || B.spawns.some((q) => q !== s && Math.hypot(q.pos.x - x, q.pos.z - z) < 9) || !free(x, y, z)) continue; s.pos = { x, y, z }; s.heading = headingOf(B.centre.x - x, B.centre.z - z) + turn; break search; }
    }
  }
  go(): void { this.m.open('bowlIn', 'hot'); }

  step(dt: number): void {
    const g = this.m.g, view = this.m.view; if (view.phase !== 'play') return; this.n++;
    for (const f of this.fighters) {
      if (f.rowT > 0 && (f.rowT -= dt) <= 0) f.row = 0; const v = f.v; if (v.wrecked) { f.calm = 0; f.downT += dt; if (!f.you && f.downT > 2.6) { const s = this.quiet(v); this.m.place(v, s, 16); f.downT = 0; } continue; }
      f.calm = v.sinceHit < 0.3 ? 0 : f.calm + dt; if (f.calm > HEAL.wait && v.health < 1 && (this.n + f.id) % 12 === 0) g.vehicles.repair(v, HEAL.rate * dt * 12);
    }
    if (this.n % 6 === 0) this.publish(); this.leash(dt); this.visitors(dt);
    if (!this.double && view.timeLeft! <= PAY.double) { this.double = true; view.objective = 'DOUBLE DAMAGE'; this.m.say('double', 'hot'); g.audio.play('mayhem_ready'); g.audio.setMusicEnergy(1); }
    if (this.m.clock(dt)) {
      if (this.me.downs === 0 && this.me.score > 0) this.me.score += PAY.whole; this.publish(); const n = this.me.place_; g.fx.slowmo(0.25, 1.2, 0.5); g.audio.play(n <= 3 ? 'finish_win' : 'finish_lose');
      if (this.me.downs === 0) this.m.say('whole', 'good'); else if (n === 1) this.m.say('king', 'good'); else this.m.say('time', 'cool'); this.m.flag();
    }
  }
  /** Without a wall round it, the Bowl is a place you may leave, but nobody will pay you out there. */
  private leash(dt: number): void {
    const p = this.me.v, B = this.bowl, d = Math.hypot(p.pos.x - B.centre.x, p.pos.z - B.centre.z), out = d > B.radius + (B.walled ? 18 : 30); this.m.view.next = d > B.radius * 0.8 ? B.centre : undefined; if (!out) { if (this.told) { this.told = false; this.m.g.ui.hint(null); } this.outT = 0; return; }
    this.outT += dt; if (!this.told && this.outT > 1) { this.told = true; if (this.m.view.timeUsed - this.scoldT > 20) { this.scoldT = this.m.view.timeUsed; this.m.say('outside', 'bad', 2); } this.m.g.ui.hint('BACK TO THE BOWL'); } if (this.outT > 7 && !p.wrecked) { const s = this.quiet(p); this.m.place(p, s, 16); this.m.g.camera.cut(); this.outT = 0; }
  }
  /** Heavy events: every so often a gold-striped lorry drives in and wonders where it is. */
  private visitors(dt: number): void {
    if (!this.e.heavies || (this.heavyT -= dt) > 0) return; this.heavyT = 26; const g = this.m.g, old = this.guests[0]; if (this.guests.length >= 2 && old) { if (g.vehicles.byId(old.id) === old) g.vehicles.despawn(old); this.guests.shift(); }
    const s = this.quiet(null), v = g.vehicles.spawn(g.rng.chance(0.5) ? 'mixer' : 'tanker', 'traffic', s.pos, s.heading, { speed: 14, paint: 0xe8ecf5, paint2: 0xffb21e }); v.input.throttle = 0.7; this.guests.push(v);
  }
  /** The starting place with the most room round it, facing the middle. */
  private quiet(me: Vehicle | null): Spot {
    const B = this.bowl, o = this.spot_, g = this.m.g; let best = B.spawns[0], room = -1; for (const s of B.spawns) { let d = 80; for (const f of g.vehicles.list) if (f !== me) d = Math.min(d, Math.hypot(f.pos.x - s.pos.x, f.pos.z - s.pos.z)); if (d > room) { room = d; best = s; } }
    Object.assign(o.pos, best.pos); o.heading = B.walled ? best.heading : headingOf(B.centre.x - best.pos.x, B.centre.z - best.pos.z); o.speed = 18; return o;
  }
  spot(): Spot { return this.quiet(this.me.v); }
  private publish(): void {
    const a = this.order; for (let i = 1; i < a.length; i++) { const f = a[i]; let k = i - 1; while (k >= 0 && a[k].score < f.score) { a[k + 1] = a[k]; k--; } a[k + 1] = f; }
    a.forEach((f, i) => { const s = this.m.row(i); s.id = f.id; s.name = f.name; s.color = f.color; s.place = i + 1; s.score = f.score; s.you = f.you; s.out = f.v.wrecked; s.gap = undefined; f.place_ = i + 1; if (f.you) this.m.view.place = i + 1; }); this.m.view.standings.length = a.length;
    for (const q of this.m.g.rivals.list) { const f = this.byId.get(q.id); if (f) { q.place = f.place_; q.progress = f.score; } }
    if (a[0].score > 0 && a[0].id !== this.lead) { this.lead = a[0].id; if (a[0].you && this.m.view.timeUsed - this.kingT > 12) { this.kingT = this.m.view.timeUsed; this.m.say('king', 'good', 2.5); } }
  }
  flag(): void { this.m.honour.donut(); }
  result(r: RunResult): void {
    const n = this.me.place_, s = this.me.score, g = this.e.goals!; r.place = n; r.score = s; // arena points, the number everybody saw. Bests from before that were chain points, far beyond them: they start again
    const old = this.m.g.save.d.events[this.e.id]; if (old && old.best > 40000) old.best = 0; const byScore = g.filter((x) => s >= x).length;
    // the star line may be crossed by points, or by simply being better than everybody else in there
    r.stars = Math.min(3, Math.max(byScore, s > 0 ? (n === 1 ? 2 : n <= 4 ? 1 : 0) : 0) + (n === 1 && this.me.downs === 0 ? 1 : 0)); r.headline = headline({ mode: 'arena', place: n, stars: r.stars, whole: this.me.downs === 0 && s > 0 }); r.title = `${this.e.name}: ${s.toLocaleString('en-US')} arena points`;
  }
  clear(): void { const V = this.m.g.vehicles; for (const v of this.guests) if (V.byId(v.id) === v) V.despawn(v); this.guests.length = 0; this.fighters.length = 0; this.order.length = 0; this.byId.clear(); void this.tv; }
}
