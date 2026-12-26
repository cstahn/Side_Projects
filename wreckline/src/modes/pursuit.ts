/**
 * PURSUIT: City Recovery wants the wrecks, and preferably while they are still driving. Heat 0..3 grows with what gets broken; each level
 * is one more truck. They hunt racers, all racers: whoever made the most trouble first. Lose them with distance, jumps and alleys.
 */
import type { Game } from '../core/contracts';
import type { V3, Vehicle } from '../core/types';
import { clamp, headingOf } from '../core/math';
import { Line, Ruler, Strip } from '../rivals/course';
import type { Nav } from '../rivals/nav';
import { newWhere } from '../rivals/open';
import { Pilot } from '../rivals/pilot';
import { drawTruck } from '../tasks/repo';
import { shove, steerTo } from '../tasks/road';
import type { Gear } from '../tasks/gear';
import { has } from '../vehicle/talents';
import type { Modes } from './modes';

const RULE = new Ruler(), NEAR = 34, AWAY = 130, IDS = 60, at: V3 = { x: 0, y: 0, z: 0 };
class Hunter {
  prey: Vehicle | null = null; private pilot = new Pilot(); private planT = 0; private n = 0; private sep = 0; far = 0; dead = 0; /** Has been close to its prey: from now on, losing it is the prey's doing. */ met = false;
  constructor(readonly v: Vehicle, readonly slot: number) {}
  step(g: Game, nav: Nav, dt: number, heat: number): void {
    const all = g.vehicles.list, v = this.v, p = this.prey; if (!p) { v.input.throttle = 0; v.input.brake = v.fwdSpeed > 1 ? 1 : 0; return; } const dx = p.pos.x - v.pos.x, dz = p.pos.z - v.pos.z, d = Math.hypot(dx, dz), I = v.input; this.n++; this.planT -= dt;
    if (d < NEAR && Math.abs(p.pos.y - v.pos.y) < 4) { // eye to eye: get alongside the rear wheel, then lean on it
      this.pilot.line = null!; const al = dx * v.fwd.x + dz * v.fwd.z, la = dx * v.right.x + dz * v.right.z, lead = clamp(d / 45, 0, 0.5), side = al < 7 ? 0 : (this.slot & 1 ? 1.7 : -1.7), e = Math.abs(steerTo(v, p.pos.x + p.vel.x * lead + p.right.x * side, p.pos.z + p.vel.z * lead + p.right.z * side, 2.6)), want = clamp(p.speed + clamp((al - 2) * 0.8, -5, 13), 9, 56 + 5 * heat);
      I.throttle = v.speed < want ? 1 : 0; I.brake = v.speed > want + 4 ? 0.7 : 0; I.drift = false; I.boost = false; if (al > 0 && al < 9 && Math.abs(la) < 3 && e < 0.5 && this.n % 90 < 40) shove(g, v, 9, dt); else if (v.fwdSpeed > 8 && v.fwdSpeed < want - 1 && e < 0.4) shove(g, v, 5, dt); return;
    }
    const P = this.pilot; if (this.planT <= 0 || !P.line) { // through the streets, heading for where they will be
      this.planT = 1.1 + this.slot * 0.13; const s = nav.snap(v.pos, headingOf(v.fwd.x, v.fwd.z), 60), t = clamp(d / 60, 0, 2.5), to = nav.goal({ x: p.pos.x + p.vel.x * t, y: p.pos.y, z: p.pos.z + p.vel.z * t }, 13), r = s && nav.find(s, to, { cut: () => 1.3 }, v.speed);
      if (r) { r.s0 = Math.max(0, r.s0 - 12); const pts = nav.trace(r, []); if (pts.length > 2) { const S = new Strip(pts, false, null, 0, -30, true), w = newWhere(S), q = RULE.scan(S, v.pos.x, v.pos.z, 0, 70); w.s = q.s; w.side = q.side; P.line = new Line(S, 0); P.at = w; P.shift = clamp(q.side, -7, 7); P.shiftT = this.slot & 1 ? 2.5 : -2.5; } }
      if (!P.line) { steerTo(v, p.pos.x, p.pos.z); I.throttle = 0.8; I.brake = 0; return; }
    }
    const S = P.line.strip, q = RULE.project(S, v.pos.x, v.pos.z, P.at.s); P.at.s = q.s; P.at.side = q.side; if ((this.n & 7) === 0) { this.sep = 0; for (const o of all) { if (o === v || o === p) continue; const ox = o.pos.x - v.pos.x, oz = o.pos.z - v.pos.z, al = ox * v.fwd.x + oz * v.fwd.z, la = ox * v.right.x + oz * v.right.z; if (al > 0 && al < 8 + v.speed * 0.7 && Math.abs(la) < 2.8) this.sep = la > 0 ? -3.6 : 3.6; } } P.shiftT = clamp((this.slot & 1 ? 2.5 : -2.5) + this.sep, -6, 6); P.shiftRate = 9; P.cap = Math.min(56 + 5 * heat, p.speed + 26); P.grip = 1.1; P.brakes = 1.1; P.boost = false; P.drive(v, dt, 0);
    if (I.throttle > 0.9 && v.fwdSpeed > 8 && v.fwdSpeed < P.cap - 1 && Math.abs(P.err) < 0.3) shove(g, v, (d > 70 ? 9 : 5) + heat * 2, dt);
  }
}

export class Pursuit {
  /** 0..3, whole levels. */ heat = 0; /** 0..1 on the way to losing them. */ escape = 0; readonly trucks: Hunter[] = []; private cap = 0; private level = 0; private trouble = new Map<number, number>(); private spawnT = 0; private serial = 0; private t = 0; private flash = 0; private calmT = 0; private thinkT = 0;
  constructor(private m: Modes) {
    const e = m.g.events; e.on('wreck', (x) => { if (!this.cap || !m.live) return; const mine = this.trucks.some((t) => t.v === x.victim); if (x.by > 0 && x.by < 60) this.blame(x.by, mine ? 0.4 : x.victim.kind === 'rival' ? 0.24 : 0.15 + (x.victim.heavy ? 0.25 : 0)); });
    e.on('smash', (x) => { if (this.cap && x.instigator > 0 && x.instigator < 60) this.blame(x.instigator, x.big ? 0.05 : 0.008); }); e.on('impact', (x) => { if (this.cap && x.b && this.trucks.some((t) => t.v === x.b) && x.a.id < 60) this.blame(x.a.id, 0.05 * x.force); });
  }
  begin(cap: number): void { this.end(); this.cap = cap; this.level = 0; this.heat = 0; this.escape = 0; this.trouble.clear(); this.spawnT = 0; this.t = 0; this.calmT = 0; }
  end(): void { const V = this.m.g.vehicles; for (const t of this.trucks) if (V.byId(t.v.id) === t.v) V.despawn(t.v); this.trucks.length = 0; this.cap = 0; this.heat = 0; this.escape = 0; this.begun = false; }
  /** Somebody has just been put back on the road: no truck comes at them out of the next 150 metres, and none for a while. */
  hush(p: V3): void { const g = this.m.g; for (let i = this.trucks.length - 1; i >= 0; i--) { const v = this.trucks[i].v; if (Math.hypot(v.pos.x - p.x, v.pos.z - p.z) > 150) continue; if (g.vehicles.byId(v.id) === v) g.vehicles.despawn(v); this.trucks.splice(i, 1); } if (this.heat) this.spawnT = Math.max(this.spawnT, 5); }
  private begun = false; private guest = false;
  /** They only care about what happens near a truck; far from all of them it counts a third. */
  private blame(id: number, x: number): void {
    const v = this.m.g.vehicles.byId(id); if (!v || has(v, 'repossessed')) return; /* one of their own */ const near = this.trucks.some((t) => Math.hypot(t.v.pos.x - v.pos.x, t.v.pos.z - v.pos.z) < 90), k = x * (near ? 1.6 : 0.8); this.trouble.set(id, Math.min(3, (this.trouble.get(id) ?? 0) + k)); this.level = Math.min(this.cap + 0.95, this.level + k * (id === 1 ? 1 : 0.35)); this.calmT = 0;
  }

  step(dt: number): void {
    if (!this.cap) return; const g = this.m.g, me = g.vehicles.player, race = this.m.raceRules; this.t += dt; this.flash += dt; if (this.cap >= 2 && this.t > 9 && !this.begun) { this.begun = true; this.level = Math.max(this.level, 1.2); } // on their list already
    this.level = Math.max(0, this.level - dt * 0.006); const h = Math.min(this.cap, Math.floor(this.level)); if (h > this.heat) { this.heat = h; this.escape = 0; this.spawnT = 0; this.m.say(h === 1 ? 'heat' : 'heatUp', 'bad', 2, String(h)); g.audio.play('horn', { rate: 0.7 }); }
    for (let i = this.trucks.length - 1; i >= 0; i--) { const t = this.trucks[i], v = t.v; if (g.vehicles.byId(v.id) !== v) { this.trucks.splice(i, 1); continue; } if (v.wrecked) { if ((t.dead += dt) > 7) { g.vehicles.despawn(v); this.trucks.splice(i, 1); this.spawnT = Math.max(this.spawnT, 3); } } else if (v.speed < 1.5 && (t.dead += dt * 0.7) > 4) { g.vehicles.despawn(v); this.trucks.splice(i, 1); this.spawnT = 1; } else if (v.speed > 4) t.dead = 0; }
    if (!this.heat) return; if ((this.spawnT -= dt) <= 0 && this.trucks.length < this.heat) { this.spawnT = this.enter() ? 4 : 0.6; }
    if ((this.thinkT -= dt) <= 0) { this.thinkT = 1.5; this.choose(); } const nav = race.nav; let near = 1e9, onMe = false; for (const t of this.trucks) { if (t.v.wrecked) continue; if (nav) t.step(g, nav, dt, this.heat); const d = Math.hypot(t.v.pos.x - me.pos.x, t.v.pos.z - me.pos.z); if (t.prey === me) { near = Math.min(near, d); onMe = true; } const pd = t.prey ? Math.hypot(t.v.pos.x - t.prey.pos.x, t.v.pos.z - t.prey.pos.z) : 0; if (pd < 50) t.met = true; t.far = pd > (t.met ? AWAY + 60 : 120) ? t.far + dt : 0; }
    // getting away: nobody who wants YOU within sight for a while
    if (has(me, 'repossessed')) this.escape = 0; /* nobody is after a colleague, so there is nothing to shake off */ else if (this.trucks.length && (!onMe || near > AWAY)) this.escape = Math.min(1, this.escape + dt / 9); else this.escape = Math.max(0, this.escape - dt / 3); if (this.escape >= 1) { this.escape = 0; this.heat--; this.level = this.heat + 0.2; this.trouble.set(1, 0); for (let i = this.trucks.length - 1; i >= this.heat; i--) { const v = this.trucks[i].v; g.vehicles.despawn(v); this.trucks.splice(i, 1); } this.spawnT = 6; this.m.say('escaped', 'good', 1); g.score.action('task', 'SHOOK THEM OFF', 900, { pos: me.pos }); }
  }
  /** The worst offender first, then the leader, and nobody gets two while others have none. */
  private choose(): void {
    const g = this.m.g, R = this.m.raceRules.racers; for (const t of this.trucks) { let best: Vehicle | null = null, bs = -1e9; for (const r of R) { if (r.done || r.v.wrecked || has(r.v, 'repossessed')) continue; const others = this.trucks.filter((q) => q !== t && q.prey === r.v).length, d = Math.hypot(r.v.pos.x - t.v.pos.x, r.v.pos.z - t.v.pos.z), s = (this.trouble.get(r.id) ?? 0) * 1.6 + (r.you ? 0.5 : 0) + (r.place === 1 && this.heat > 1 ? 0.5 : 0) - others * 0.9 - d / 170 + (t.prey === r.v ? 0.35 : 0); if (s > bs) { bs = s; best = r.v; } } t.prey = best; if (t.far > (t.met ? (t.prey?.id === 1 ? 14 : 5) : 2.5)) { t.far = 0; g.vehicles.despawn(t.v); this.trucks.splice(this.trucks.indexOf(t), 1); this.spawnT = 0; return; } }
  }
  /** Out of a side street near where the player will be in two seconds: on a road, 75 m away or more, not in plain view. */
  private enter(): boolean {
    const g = this.m.g, me = g.vehicles.player, nav = this.m.raceRules.nav; if (!nav) return false; for (let k = 0; k < 10; k++) {
      const a = g.rng.range(0, Math.PI * 2), d = g.rng.range(70, 150), x = me.pos.x + me.vel.x * 2.2 + Math.cos(a) * d, z = me.pos.z + me.vel.z * 2.2 + Math.sin(a) * d, s = nav.snap({ x, y: me.pos.y, z }, undefined, 50, true); if (!s) continue; const e = nav.edges[s.edge]; nav.pointAt(e, s.s, at); const ox = at.x - me.pos.x, oz = at.z - me.pos.z, l = Math.hypot(ox, oz); if (l < 75 || l > 210 || Math.abs(at.y - me.pos.y) > 12 || (ox * me.fwd.x + oz * me.fwd.z > l * 0.75 && l < 150)) continue;
      if (g.vehicles.list.some((v) => Math.hypot(v.pos.x - at.x, v.pos.z - at.z) < 9)) continue; const h = nav.headingAt(e, s.s), toMe = Math.cos(h - headingOf(-ox, -oz)) > 0 ? h : h + Math.PI, id = IDS + (this.serial++ % 30); if (g.vehicles.byId(id)) return false;
      const v = g.vehicles.spawn('tusk', 'rival', { x: at.x, y: at.y + 0.1, z: at.z }, toMe, { id, paint: 0xd99a1c, paint2: 0x17191c, glow: 0, speed: 20 }); this.trucks.push(new Hunter(v, this.trucks.length)); this.choose(); return true;
    } return false;
  }
  show(out: { pos: V3; heading: number }[]): void { let n = 0; for (const t of this.trucks) { if (t.v.wrecked) continue; const o = (out[n] ??= { pos: { x: 0, y: 0, z: 0 }, heading: 0 }); o.pos.x = t.v.pos.x; o.pos.y = t.v.pos.y; o.pos.z = t.v.pos.z; o.heading = headingOf(t.v.fwd.x, t.v.fwd.z); n++; } out.length = n; }
  /** Boom, hook and amber lights come from the Repo Men job's toolbox, which draws once per frame and asks its guests. */
  draw(): void { if (this.guest) return; this.guest = true; (this.m.g.tasks as unknown as { guests?: ((G: Gear, alpha: number) => void)[] }).guests?.push((G, alpha) => { for (const t of this.trucks) drawTruck(G, t.v, alpha, this.flash, t.slot); }); }
}
