/**
 * Five test drivers for crash sites, through the player's own controls. Used by tests/crash-kit.ts to tune medals and by crash-dev.html.
 *   clumsy   follows the arrows a bit late, never boosts, hardly steers the wreck, forgets the detonator for a while
 *   decent   boosts now and then, tries the plan for a while, then steers at the nearest traffic, looks away a third of the time, fires a while after the light comes on
 *   great    full boost, takes the pickups, goes for the plan and the heavies, aims ahead of moving cars, goes for whatever big still stands, waits for a good moment to fire
 *   masher   full boost straight in, swings the stick about without looking and hammers BOOM: must never be worth gold as a rule
 *   careful  a first-time player who reads: does what the marker and the words say with left and right alone, half a second behind and twice a second, and presses BOOM a good second after it is asked for (tests/crash-chance.test.ts)
 */
import type { Game, InputAction } from '../../core/contracts';
import type { DriveInput, V3, Vehicle } from '../../core/types';
import { clamp, headingOf, wrapPi } from '../../core/math';
import type { CrashMode } from './run';

export type Skill = 'clumsy' | 'decent' | 'great' | 'masher' | 'careful';
export class CrashBot {
  on = false; skill: Skill = 'decent'; readonly out: DriveInput & { actions: InputAction[] } = { steer: 0, throttle: 1, brake: 0, drift: false, boost: false, pitch: 0, actions: [] };
  /** Only drives; leave the bill alone. */ stopAtBill = true; private t = 0; private readyT = 0; private seed = 7; private tgt: V3 | null = null; private thinkT = 0; private phase = ''; private wob = 0;
  constructor(private g: Game, private c: () => CrashMode) {}
  start(skill: Skill, seed = 7): void { this.on = true; this.skill = skill; this.seed = Math.max(1, seed); this.g.input.override = this.out; this.phase = ''; }
  stop(): void { this.on = false; this.g.input.override = null; }
  private r(): number { this.seed = (this.seed * 48271) % 2147483647; return this.seed / 2147483647; }
  fixedUpdate(dt: number): void {
    if (!this.on) return; const c = this.c(), g = this.g, o = this.out, P = g.vehicles.player; o.actions.length = 0; if (c.phase !== this.phase) { this.phase = c.phase; this.t = this.readyT = this.thinkT = 0; this.tgt = null; this.wob = this.r() * 6; } this.t += dt; o.steer = 0; o.throttle = 1; o.brake = 0; o.boost = o.drift = false;
    if (c.phase === 'guide' || c.phase === 'arrive') { if (this.t > 0.2) { o.actions.push('confirm'); this.t = 0; } return; } if (c.phase === 'cruise') this.cruise(P, dt); else if (c.phase === 'launch') this.drive(P, dt); else if (c.phase === 'crash') this.wreck(P, dt);
  }
  /** Through the city along the way on the map, to the suggested site. Backs out when stuck. */
  private stuck = 0; private back = 0;
  private cruise(P: Vehicle, dt: number): void {
    const o = this.out, V = this.c().m.view, L = V.route; if (!L || L.length < 2) { o.throttle = 0.4; return; } this.drive(P, dt, L); const n = V.next, d = n ? Math.hypot(n.x - P.pos.x, n.z - P.pos.z) : 99, top = d < 45 ? 14 : 30; o.boost = false; if (P.speed > top) { o.throttle = 0; o.brake = P.speed > top + 4 ? 0.7 : 0; }
    this.stuck = P.speed < 1.5 ? this.stuck + dt : 0; if (this.stuck > 1.2) { this.stuck = 0; this.back = 1.1; } if (this.back > 0) { this.back -= dt; o.throttle = 0; o.brake = 1; o.steer = -o.steer; }
  }
  private drive(P: Vehicle, _dt: number, L: readonly { x: number; z: number }[] = this.c().site!.line): void {
    const o = this.out, look = 9 + P.speed * 0.42, k = this.skill; let best = 1e9, bi = 0, bt = 0; for (let i = 0; i + 1 < L.length; i++) { const a = L[i], b = L[i + 1], dx = b.x - a.x, dz = b.z - a.z, t = clamp(((P.pos.x - a.x) * dx + (P.pos.z - a.z) * dz) / (dx * dx + dz * dz || 1), 0, 1), d = Math.hypot(a.x + dx * t - P.pos.x, a.z + dz * t - P.pos.z); if (d < best) { best = d; bi = i; bt = t; } }
    const ahead = (far: number): V3 => { let i = bi, t = bt, left = far; for (;;) { const a = L[i], b = L[i + 1], l = Math.hypot(b.x - a.x, b.z - a.z) || 1, rest = l * (1 - t); if (left <= rest || i + 2 >= L.length) { const q = t + left / l; return { x: a.x + (b.x - a.x) * q, y: 0, z: a.z + (b.z - a.z) * q }; } left -= rest; t = 0; i++; } };
    let to = ahead(look); if (k === 'great') for (const p of this.c().road.picks) { if (p.gone) continue; const dx = p.x - P.pos.x, dz = p.z - P.pos.z, f = dx * P.fwd.x + dz * P.fwd.z, side = dx * P.right.x + dz * P.right.z; if (f > 6 && f < 48 && Math.abs(side) < f * 0.22) { to = { x: p.x, y: 0, z: p.z }; break; } }
    const h = headingOf(P.fwd.x, P.fwd.z), e = wrapPi(headingOf(to.x - P.pos.x, to.z - P.pos.z) - h); o.steer = clamp(-e * (k === 'clumsy' ? 1.7 : 2.5) + (k === 'clumsy' ? Math.sin(this.t * 1.7 + this.wob) * 0.16 : 0), -1, 1);
    // slow down for bends that are too tight
    let lim = 99; const h0 = headingOf(ahead(1).x - P.pos.x, ahead(1).z - P.pos.z); void h0; for (let d = 6; d < 60; d += 6) { const a = ahead(d), b = ahead(d + 8), q = ahead(d + 16), turn = Math.abs(wrapPi(headingOf(q.x - b.x, q.z - b.z) - headingOf(b.x - a.x, b.z - a.z))) / 8; if (turn > 0.006) lim = Math.min(lim, Math.sqrt(19 / turn + 30 * d)); }
    o.throttle = P.speed < lim ? 1 : 0; o.brake = P.speed > lim + 3 ? 1 : 0; const free = lim > P.speed + 6 && Math.abs(e) < 0.2; o.boost = free && (k === 'great' || k === 'masher' || ((k === 'decent' || k === 'careful') && this.t > 0.8 && this.t % 2.2 < 1.3));
  }
  private wreck(P: Vehicle, dt: number): void {
    const c = this.c(), g = this.g, o = this.out, k = this.skill, D = c.crash.detonator, s = c.site!; this.readyT = D.ready ? this.readyT + dt : 0;
    if (k === 'masher') { if ((this.thinkT -= dt) <= 0) { this.thinkT = 0.3 + this.r() * 0.9; this.wob = this.r() * 2.4 - 1.2; } o.steer = clamp(this.wob, -1, 1); if (D.ready && this.readyT > 0.15) o.actions.push('detonate'); return; }
    if (k === 'careful') { this.reads(P); return; }
    if ((this.thinkT -= dt) <= 0) { this.thinkT = k === 'great' ? 0.12 : 0.45; this.tgt = k === 'clumsy' || (k === 'decent' && this.r() < 0.35) ? null : this.choose(P); }
    if (this.tgt) { const yaw = c.director.hand, dx = this.tgt.x - P.pos.x, dz = this.tgt.z - P.pos.z, l = Math.hypot(dx, dz) || 1, f = (dx * -Math.sin(yaw) + dz * -Math.cos(yaw)) / l, r = (dx * Math.cos(yaw) + dz * -Math.sin(yaw)) / l; o.steer = clamp(r * (k === 'great' ? 2.4 : 1.6), -1, 1); if (f < -0.35 && k === 'great') o.brake = 1; if (k === 'decent') o.steer *= 0.85; }
    if (!D.ready) return; if (k === 'clumsy') { if (this.readyT > 3.2) o.actions.push('detonate'); return; } if (k === 'decent') { if (this.readyT > 1.7) o.actions.push('detonate'); return; }
    let n = 0; for (const v of g.vehicles.list) if (v !== P && !v.wrecked && Math.hypot(v.pos.x - P.pos.x, v.pos.z - P.pos.z) < 17) n++; const next = s.plan.findIndex((_p, i) => !c.crash.plan[i].done), want = next >= 0 ? s.plan[next] : null, piece = want?.kind === 'setpiece' && want.ref ? g.setpieces.list.find((q) => q.id === want.ref && !q.fired) : next < 0 ? this.extra(P) : undefined; const foot = want?.kind === 'setpiece' && want.at ? want.at : piece?.pos, close = foot ? Math.hypot(foot.x - P.pos.x, foot.z - P.pos.z) < 35 || (!!want?.mark && Math.hypot(want.mark.x - P.pos.x, want.mark.z - P.pos.z) < 12) : false;
    if (close || n >= 3 || this.readyT > (piece ? 3.2 : 2)) o.actions.push('detonate');
  }
  /** Seconds of the player's own clock, a crash runs slower: when the thumb moves next and where to, when BOOM gets pressed (0 = not decided). */ private lookAt = 0; private thumb = 0; private then_ = 0; private pressAt = 0;
  private reads(P: Vehicle): void {
    const c = this.c(), C = c.crash, t = this.g.time.real, m = C.mark, b = C.boom; if (this.t < 0.03) { this.lookAt = t + 1.2; /* what was that? */ this.thumb = this.then_ = this.pressAt = 0; }
    if (t >= this.lookAt) { this.lookAt = t + 0.5; this.thumb = this.then_; this.then_ = 0; if (m) { const y = c.director.hand, x = m.pos.x - P.pos.x, z = m.pos.z - P.pos.z, a = Math.atan2(x * Math.cos(y) - z * Math.sin(y), -x * Math.sin(y) - z * Math.cos(y)); this.then_ = Math.abs(a) > 0.7 ? m.side ?? Math.sign(a) : Math.abs(a) > 0.15 ? Math.sign(a) * (0.6 + this.r() * 0.4) : 0; } } this.out.steer = this.thumb;
    if (b === 'now' || b === 'free') { if (!this.pressAt) this.pressAt = t + 0.9 + this.r() * 0.7; } else if (this.pressAt > t + 0.3) this.pressAt = 0; /* whoever has begun to press presses */ if (this.pressAt && t >= this.pressAt) { this.pressAt = 0; this.out.actions.push('detonate'); }
  }
  /** The plan is done and something big still stands near by: a good player sees that too. */
  private extra(P: Vehicle): { pos: V3 } | undefined { let best = this.c().bill.pieces ? 62 : 115, to: { pos: V3 } | undefined; /* nothing big has come down yet: worth a longer way */ for (const q of this.g.setpieces.list) { const d = Math.hypot(q.pos.x - P.pos.x, q.pos.z - P.pos.z); if (!q.fired && d < best) { best = d; to = q; } } return to; }
  /** Where to steer the wreck. */
  private choose(P: Vehicle): V3 | null {
    const c = this.c(), g = this.g, s = c.site!, great = this.skill === 'great', plan = great || c.since < 9; if (plan) for (let i = 0; i < s.plan.length; i++) {
      const p = s.plan[i]; if (c.crash.plan[i].done || p.kind === 'jump') continue; if (p.kind === 'setpiece') { const D = c.crash.detonator; if (!D.ready && D.need - D.have > (c.since > 7 ? 7 : 3)) break; const q = g.setpieces.list.find((x) => x.id === p.ref && !x.fired); if (q) return p.mark ? { x: p.mark.x, y: 0, z: p.mark.z } : q.pos; /* where the marker is */ continue; } const A = p.mark ?? p.at; if (A && !p.ref) return { x: A.x, y: 0, z: A.z }; if (p.at) return { x: p.at.x, y: 0, z: p.at.z };
      const v = g.vehicles.list.filter((x) => x.def.id === p.ref && !x.wrecked && (!p.queue || c.waits(x.id))).sort((a, b) => Math.hypot(a.pos.x - P.pos.x, a.pos.z - P.pos.z) - Math.hypot(b.pos.x - P.pos.x, b.pos.z - P.pos.z))[0]; if (v) return v.pos; const t = c.since < 6 ? s.targets.find((x) => x.ref === p.ref) : undefined; if (t) return { x: t.at.x, y: 0, z: t.at.z };
    }
    if (great) { const D = c.crash.detonator, x = D.ready || D.need - D.have <= 2 ? this.extra(P) : undefined; if (x) return x.pos; }
    const F = s.focus, gone = Math.hypot(P.pos.x - F.x, P.pos.z - F.z) > s.radius + 14; let best = gone ? 20 : 60, to: V3 | null = gone ? { x: F.x, y: 0, z: F.z } : null; // thrown far out: back to where it all is, unless something passes close by
    for (const v of g.vehicles.list) { if (v === P || v.wrecked) continue; const t = great ? clamp(Math.hypot(v.pos.x - P.pos.x, v.pos.z - P.pos.z) / 16, 0.15, 1.3) : 0.2, x = v.pos.x + v.vel.x * t, z = v.pos.z + v.vel.z * t, d = Math.hypot(x - P.pos.x, z - P.pos.z) * (great && v.heavy ? 0.7 : great && v.def.half.z > 3 ? 0.85 : 1); if (d < best) { best = d; to = { x, y: 0, z }; } } return to;
  }
}
