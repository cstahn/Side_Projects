/**
 * PILE-UP: one launch into a busy junction. The first real hit writes your car off; from then on you ARE the wreck: steer it with
 * aftertouch and fire the detonator to throw it at whatever is still standing. Pods keep coming, nobody brakes.
 *
 * The bill: everything that breaks from the launch onwards, in Bay dollars, times a multiplier. Heavies and set pieces raise the
 * multiplier, and it applies to the whole bill, so the last cement mixer is worth more than the first ten hatchbacks.
 * `bill`, `mult` and `charge` are public for the HUD; until it knows them the bill is shown through view.objective and view.standings.
 */
import type { RunResult } from '../core/contracts';
import type { V3, Vehicle } from '../core/types';
import { clamp, headingOf } from '../core/math';
import { buildJunction, type Junction } from './courses';
import type { EventDef } from './events';
import { aim } from './honour';
import { newAt, type Line } from './line';
import type { Modes, Rules, Spot } from './modes';
import { headline } from './voice';

/** Dollars per point of value, and what the clock and the detonator run on. */
export const BILL = { car: 5, prop: 6, dent: 500, blast: 1000, piece: 10000, heavyMult: 1, pieceMult: 1, multMax: 6 } as const;
export const RIG = { runUp: 13, after: 11, perWreck: 0.35, longest: 30, blastTime: 5, first: 0.5, need: 12000, grow: 7000, radius: 16, power: 17, hop: 10.5, throw: 13, live: 6, pods: 30 } as const;
const PODS = ['sedan', 'hatch', 'taxi', 'van', 'sedan', 'hatch', 'boxtruck', 'bus'] as const, PAINT = [0xc9ced8, 0x2a3a8c, 0x8c1226, 0x12646b, 0x5a2a86, 0xb8472a, 0x2f6b46, 0xd9b13b, 0x3f8fd2, 0xe8ecf5];
interface Pod { v: Vehicle; id: number; line: Line; s: number; want: number; side: number; t: number }

export class PileUp implements Rules {
  readonly grid = false; readonly outro = 2.6; readonly wreckShow = Infinity;
  /** Dollars, multiplier included. */ get bill(): number { return Math.round(this.raw * this.mult); }
  mult = 1; /** 0..1; at 1 the detonator can be fired. */ charge = 0; /** Times it has been fired. */ blasts = 0; /** The car has been written off. */ crashed = false;
  junction!: Junction; private raw = 0; private need = 1; private e!: EventDef; private src: unknown = null; private forId = ''; private n = 0; private star = 0; private feedT = 0; private sent = 0; private pods: Pod[] = []; private told = false; private boostWas = false; private still = 0; private last = false; private shown = -1; private boostFrame = -1;
  private j: V3 = { x: 0, y: 0, z: 0 }; private o = newAt(); private spot_: Spot = { pos: { x: 0, y: 0, z: 0 }, heading: 0, speed: 0 };
  constructor(private m: Modes) {
    const g = m.g, on = () => m.live && m.event.mode === 'pileup' && m.view.phase !== 'results';
    g.events.on('wreck', (e) => {
      if (!on() || e.victim.kind === 'player') return; const v = e.victim; this.add(v.def.value * BILL.car * (0.8 + 0.25 * clamp(e.force, 0, 3)));
      if (v.heavy) { this.raise(BILL.heavyMult, 'heavy'); g.fx.shake(0.6, v.pos); } if (this.crashed && m.view.timeLeft !== null) this.extend(m.view.timeLeft + RIG.perWreck);
    });
    g.events.on('smash', (e) => { if (on()) this.add(e.value * BILL.prop * clamp(e.force, 0.5, 2)); });
    g.events.on('impact', (e) => {
      if (!on()) return; const P = g.vehicles.player, mine = e.a === P || e.b === P; if (e.b && e.speed > 5) this.add(BILL.dent * clamp(e.force, 0, 3));
      if (mine && !this.crashed && m.view.phase === 'play' && (e.b ? e.speed > 9 : e.speed > 17 && Math.abs(e.normal.y) < 0.5)) this.hit = true;
    });
    g.events.on('explosion', (e) => { if (on()) this.add(BILL.blast * clamp(e.power / 12, 0.4, 2)); });
    g.events.on('setPieceLanded', () => { if (on()) { this.add(BILL.piece); this.raise(BILL.pieceMult, 'piece'); } });
  }
  private hit = false; private since = 0;
  /** More time on the clock, but never past the longest show. */
  private extend(to: number): void { const v = this.m.view; v.timeLeft = Math.max(v.timeLeft ?? 0, Math.min(to, RIG.longest - this.since)); }
  private add(d: number): void { this.raw += d; if (this.crashed && this.charge < 1 && (this.charge = Math.min(1, this.charge + d / this.need)) >= 1) this.ready(); }
  private raise(by: number, cue: 'heavy' | 'piece'): void { if (this.mult >= BILL.multMax) return; this.mult = Math.min(BILL.multMax, this.mult + by); this.m.say(cue, 'hot', 0, String(this.mult)); this.m.g.audio.play('chain_up', { rate: 1.2 }); }
  private ready(): void { const g = this.m.g; this.m.say('charged', 'hot', this.told ? 2 : 0); g.audio.play('mayhem_ready'); g.haptics.pulse(0.7, 40); if (!this.told) { this.told = true; if (g.input.device !== 'touch') g.ui.hint('DETONATE', g.input.device === 'keyboard' ? 'X' : 'X'); } }

  begin(e: EventDef): void {
    const g = this.m.g, view = this.m.view, P = g.vehicles.player; this.e = e; if (this.src !== g.world.lanes || this.forId !== e.id) { this.src = g.world.lanes; this.forId = e.id; this.junction = buildJunction(g.world, e.district, e.place ?? 'pileup'); }
    this.raw = 0; this.mult = 1; this.charge = 0; this.need = RIG.need; this.blasts = this.n = this.star = this.sent = 0; this.crashed = this.hit = this.last = false; this.still = 0; this.shown = -1; this.boostWas = true; this.feedT = 0;
    const J = this.junction; this.m.place(P, J.start, 31); P.boost = P.boostMax; (g.vehicles as { autoReset?: boolean }).autoReset = false; view.timeLeft = null; view.next = J.centre; view.objective = 'Hit the junction. Hard'; this.m.open('launch', 'hot');
    // cross traffic already on its way, timed to be in the middle when you are
    const eta = Math.max(2, (J.run - 6) / 44); J.feeders.forEach((_, i) => { for (const [lead, side] of [[0, 1], [0.75, 2], [1.7, 1], [-0.7, 2]] as const) this.send(i, eta + lead + i * 0.25, side); });
    this.board(true);
  }
  /** One pod towards the junction, `eta` seconds from its middle, on lane `side` (1 = inner). */
  private send(i: number, eta: number, side: number): boolean {
    const g = this.m.g, f = this.junction.feeders[i]; if (!f) return false; f.line.project(this.junction.centre); const mid = f.line.hit.s, rng = g.rng, want = rng.range(17, 22), s = mid - eta * want; if (s < 4) return false;
    const heavy = rng.chance(this.e.heavies ?? 0.12), id = heavy ? rng.pick(['mixer', 'tanker'] as const) : rng.pick(PODS), d = g.vehicles.defs[id]; if (!d) return false; const off = side === 1 ? 2 : 6; f.line.at(s, this.o); const p = this.o, x = p.pos.x - p.dir.z * off, z = p.pos.z + p.dir.x * off;
    for (const q of g.vehicles.list) if (Math.hypot(q.pos.x - x, q.pos.z - z) < q.def.half.z + d.half.z + 4) return false;
    const v = g.vehicles.spawn(id, 'traffic', { x, y: g.world.groundY(x, z), z }, headingOf(p.dir.x, p.dir.z), { speed: want, paint: id === 'taxi' ? 0xffb21e : heavy ? 0xe8ecf5 : rng.pick(PAINT), paint2: heavy ? 0xffb21e : 0xf4f7ff }); this.pods.push({ v, id: v.id, line: f.line, s, want, side: off, t: 0 }); this.sent++; return true;
  }

  step(dt: number): void {
    const g = this.m.g, view = this.m.view, P = g.vehicles.player; this.n++; this.drive(dt); if (this.n % 6 === 0) this.board(false); if (view.phase !== 'play') return;
    if (g.input.pressed('reset')) { this.again = true; return; } if (!this.crashed) this.approach(dt, P); else this.wreckage(dt, P); this.feed(dt);
    const G = this.e.goals!; while (this.star < 3 && this.bill >= G[this.star]) { this.star++; this.m.say('star', 'good', 1.2, String(this.star)); g.audio.play('ui_star'); }
  }
  private again = false;
  frame(): void { if (this.again) { this.again = false; this.m.g.startRun('pileup', this.e.id); } }

  private approach(_dt: number, P: Vehicle): void {
    const g = this.m.g, t = this.m.view.timeUsed; if (P.wrecked) this.hit = true;
    if (this.hit) { // write-off. A little hop makes the first second look like it costs money
      this.crashed = true; this.since = 0; this.charge = Math.max(this.charge, RIG.first); if (!P.wrecked) g.vehicles.wreck(P, 1, 'pileup', 2.2); const m = P.def.handling.mass; this.j.x = this.j.z = 0; this.j.y = m * 4.5; g.vehicles.kick(P, this.j); g.camera.addShake(0.7); this.m.view.timeLeft = RIG.after; this.m.view.next = undefined; this.m.say('impact', 'hot', 1); return;
    }
    if (t > RIG.runUp) { this.m.say('missed', 'bad'); this.missed = true; g.audio.play('finish_lose'); this.m.flag(); }
  }
  private missed = false;
  private wreckage(dt: number, P: Vehicle): void {
    this.since += dt; const g = this.m.g, view = this.m.view, press = this.fire(); if (press && this.charge >= 1) this.blast(P); else if (press) g.audio.play('ui_error');
    this.still = P.speed < 1.2 ? this.still + dt : 0; const was = view.timeLeft!; view.timeLeft = Math.max(0, was - dt * (this.still > 3 && this.charge < 1 ? 2.2 : 1)); // lying still with nothing to fire: get on with it
    if (view.timeLeft > 0) return; if (this.charge >= 1 && !this.last) { this.last = true; this.m.say('lastBang', 'hot'); this.blast(P); view.timeLeft = 3.5; return; }
    g.fx.slowmo(0.3, 0.9, 0.5); g.audio.play(this.star ? 'finish_win' : 'finish_lose'); this.m.say('time', 'cool'); this.m.flag();
  }
  /** Detonate button, or the boost button (it has nothing else to do in a wreck). */
  private fire(): boolean { const g = this.m.g, d = g.input.drive; let edge = false; if (g.time.frame !== this.boostFrame || g.input.override) { this.boostFrame = g.time.frame; edge = d.boost && !this.boostWas; this.boostWas = d.boost; } return edge || g.input.pressed('detonate') || g.input.pressed('confirm'); }
  private blast(P: Vehicle): void {
    const g = this.m.g, d = g.input.drive, m = P.def.handling.mass * P.mods.mass; this.charge = 0; this.need = RIG.need + RIG.grow * ++this.blasts; g.ui.hint(null);
    // away from the camera, bent by the stick: what you see is where you go
    const c = g.gfx?.camera?.position; let fx = c ? P.pos.x - c.x : P.fwd.x, fz = c ? P.pos.z - c.z : P.fwd.z, l = Math.hypot(fx, fz) || 1; fx /= l; fz /= l; const st = clamp(d.steer, -1, 1), fwd = 1 - 0.75 * Math.abs(st) - 1.5 * d.brake; let x = fx * fwd - fz * st, z = fz * fwd + fx * st; l = Math.hypot(x, z) || 1; x /= l; z /= l;
    Object.assign(this.j, P.pos); this.j.y += 0.3; const at = { ...this.j }; g.physics.explode(at, RIG.radius, RIG.power, 1); g.props.smashInRadius(at, RIG.radius * 0.7, 2, 1);
    P.body.setLinvel({ x: x * RIG.throw, y: RIG.hop, z: z * RIG.throw }, true); P.body.setAngvel({ x: z * 5, y: g.rng.range(-3, 3), z: -x * 5 }, true); P.wreckTime = 0; void m; // fresh aftertouch
    g.fx.burst('explosion', at, { power: 1.6 }); g.fx.burst('shockwave', at, { power: 1.4 }); g.fx.slowmo(0.3, 0.75, 0.45); g.fx.impactFrame(1); g.camera.addShake(0.9); g.gfx?.light?.(at, 0xffa040, 9, 34, 0.5); g.haptics.pulse(1, 120);
    this.extend(RIG.blastTime); if (!this.last) this.m.say('boom', 'hot', 0.8, String(this.mult));
  }

  // ---------------------------------------------------------------- pods that do not brake
  private feed(dt: number): void {
    if ((this.feedT -= dt) > 0 || !this.junction.feeders.length) return; const g = this.m.g; let live = 0; for (const p of this.pods) if (!p.v.wrecked && !p.v.loose && g.vehicles.byId(p.id) === p.v) live++; this.feedT = 1.1; if (live >= RIG.live || this.sent >= RIG.pods) return;
    this.send(g.rng.int(0, this.junction.feeders.length - 1), g.rng.range(3.6, 5), g.rng.chance(0.5) ? 1 : 2);
    if (this.pods.length > 22) for (let i = 0; i < this.pods.length; i++) { const p = this.pods[i], v = p.v, own = g.vehicles.byId(p.id) === v; if (own && !((v.wrecked || v.loose) && v.speed < 0.5 && Math.hypot(v.pos.x - g.vehicles.player.pos.x, v.pos.z - g.vehicles.player.pos.z) > 60)) continue; if (own) g.vehicles.despawn(v); this.pods.splice(i, 1); break; }
  }
  private drive(dt: number): void {
    const g = this.m.g; for (let i = this.pods.length - 1; i >= 0; i--) {
      const p = this.pods[i], v = p.v; if (g.vehicles.byId(p.id) !== v) { this.pods.splice(i, 1); continue; } if (v.wrecked || v.loose) continue; p.t += dt; if (p.line.project(v.pos, p.s - 10, p.s + 25)) p.s = p.line.hit.s; if (p.s > p.line.len - 8) { g.vehicles.despawn(v); this.pods.splice(i, 1); continue; }
      p.line.at(p.s + 7 + v.speed * 0.5, this.o); const e = aim(v, this.o.pos.x - this.o.dir.z * p.side, this.o.pos.z + this.o.dir.x * p.side), I = v.input; I.steer = clamp(-e * 2, -1, 1); I.throttle = v.speed < p.want ? 1 : 0.2; I.brake = 0;
    }
  }

  private board(first: boolean): void {
    const G = this.e.goals!, b = this.bill, view = this.m.view; if (!first && b === this.shown) return; this.shown = b; let i = 0, mine = false; const $ = (n: number) => '$' + n.toLocaleString('en-US');
    if (this.crashed) view.objective = `${$(b)}${this.mult > 1 ? `  (x${this.mult})` : ''}`;
    for (let k = 2; k >= -1; k--) { const at = k >= 0 ? G[k] : -1; if (!mine && b >= at) { mine = true; const r = this.m.row(i); r.id = 1; r.name = 'Your bill'; r.color = 0xf4f7ff; r.place = ++i; r.score = b; r.you = true; r.out = false; r.gap = undefined; } if (k < 0) break; const r = this.m.row(i); r.id = -1 - k; r.name = k === 2 ? '3 stars' : k === 1 ? '2 stars' : '1 star'; r.color = 0xffb719; r.place = ++i; r.score = at; r.you = false; r.out = false; r.gap = undefined; } view.standings.length = i;
  }
  /** Lost before the crash: back to the launch line. */ spot(): Spot { const o = this.spot_, s = this.junction.start; Object.assign(o.pos, s.pos); o.heading = s.heading; o.speed = 31; return o; }
  flag(): void { this.m.honour.stop(); }
  result(r: RunResult): void { r.score = this.bill; r.stars = this.e.goals!.filter((x) => r.score >= x).length; r.title = `${this.e.name}: $${r.score.toLocaleString('en-US')}`; r.headline = headline({ mode: 'pileup', place: 0, stars: r.stars, missed: this.missed }); }
  clear(): void { const V = this.m.g.vehicles; for (const p of this.pods) if (V.byId(p.id) === p.v) V.despawn(p.v); this.pods.length = 0; this.missed = this.again = false; }
}
