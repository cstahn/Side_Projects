/**
 * BOWL: how rivals fight when there is no road. Run up, aim where the target will be, hit the side, get out, breathe, again.
 * Hurt cars keep away for a while; the arena rules mend them when they do.
 */
import type { Vehicle } from '../core/types';
import { Layer } from '../core/contracts';
import { clamp } from '../core/math';
import type { Car } from '../vehicle/sim';
import type { Rival } from './rival';

type Plan = 'hunt' | 'runup' | 'flank' | 'flee' | 'circle';
export class Bowl {
  plan: Plan = 'circle'; target: Vehicle | null = null; private t = 0; private x = 0; private z = 0; private keep = 0; private side = 1; private want = 30; private dodge = 0; private boost = false; private spin = 1; private bored = 0; /** Seconds left of going backwards into somebody. */ private rear = 0;
  constructor(private r: Rival) {}
  reset(): void { this.plan = 'circle'; this.target = null; this.t = this.r.f.g.rng.range(0.2, 1); this.keep = 0; this.dodge = 0; this.side = this.r.seat & 1 ? 1 : -1; this.spin = this.side; this.bored = this.rear = 0; }

  step(dt: number, think: boolean): void {
    const r = this.r, v = r.vehicle, p = r.pilot; if (this.rear > 0 && this.backwards(dt)) return; this.t -= dt; this.keep -= dt; if (think) this.think(dt * 5);
    const c = Math.cos(this.dodge), s = Math.sin(this.dodge), dx = this.x - v.pos.x, dz = this.z - v.pos.z; p.boost = this.boost; p.trick = 0;
    p.seek(v, dt, v.pos.x + dx * c - dz * s, v.pos.z + dz * c + dx * s, this.want, this.plan === 'hunt' ? 1.25 : 1); if (p.tries > 3) r.f.hopeless(r);
    // the kid cannot drive in a straight line here either
    if (r.d.show > 0.8 && this.plan === 'circle' && v.speed > 18) v.input.drift = true;
  }

  private pick(): Vehicle | null {
    const r = this.r, f = r.f, v = r.vehicle, d = r.d; let best = 0.12, b: Vehicle | null = null;
    for (const c of f.racers) {
      const o = c.v; if (c.rival === r || o.wrecked || c.fresh > 0) continue; const far = Math.hypot(o.pos.x - v.pos.x, o.pos.z - v.pos.z), anger = r.book.anger(o.id);
      let s = (0.35 + d.aggression * 0.65) / (1 + far / 45) + anger * 1.3 + (1 - o.health) * 0.35 * d.aggression + (o === this.target ? 0.18 : 0); if (d.boost === 'hunt') { const w = f.worth(c); s = (w > 1200 ? 0.3 + Math.min(1.5, w / 5000) : 0) + anger + 0.09 / (1 + far / 60); }
      if (d.aggression < 0.05 && anger <= 0) s = 0; if (o.kind === 'player') s = f.hunters(o, r) >= 2 ? s * 0.35 : f.arena.lure && d.aggression >= 0.05 ? s * 1.4 + 0.5 : s * 1.05; if (s > best) { best = s; b = o; }
    }
    return b;
  }

  private think(dt: number): void {
    const r = this.r, f = r.f, v = r.vehicle, A = f.arena, d = r.d, rng = f.g.rng; this.boost = false;
    if (A.lure && this.plan !== 'hunt' && this.target?.kind !== 'player' && this.plan !== 'flee' && rng.chance(dt * 1.5)) this.keep = 0; // somebody out there is bored
    if (this.keep <= 0 || !this.target || this.target.wrecked) { this.target = this.pick(); this.keep = rng.range(2.5, 6) * (0.5 + d.patience); this.bored = 0; }
    const o = this.target, hurt = v.health < 0.3 + (1 - d.aggression) * 0.12;
    if (hurt && this.plan !== 'flee' && v.sinceHit < 2.5 && d.aggression < 0.95) { this.plan = 'flee'; this.t = rng.range(4, 7); }
    if (this.plan === 'flee' && this.t <= 0) { this.plan = 'circle'; this.t = 0.5; }
    if (!o && this.plan !== 'flee') { this.plan = 'circle'; }
    const cx = v.pos.x - A.x, cz = v.pos.z - A.z, cr = Math.hypot(cx, cz) || 1;
    if (this.plan === 'flee') { // furthest from everybody, but not in a corner: along the edge, away from the crowd
      let ax = 0, az = 0; for (const c of f.racers) { if (c.rival === r || c.v.wrecked) continue; const ex = v.pos.x - c.v.pos.x, ez = v.pos.z - c.v.pos.z, l = ex * ex + ez * ez + 30; ax += ex / l; az += ez / l; }
      const l = Math.hypot(ax, az) || 1; this.go(v.pos.x + (ax / l) * 34 - (cz / cr) * this.spin * 14, v.pos.z + (az / l) * 34 + (cx / cr) * this.spin * 14, 42); this.boost = v.boost > 0.2 && v.sinceHit < 2;
    } else if (this.plan === 'circle' || !o) {
      const a = Math.atan2(cz, cx) + this.spin * 0.7, rad = A.r * 0.62; this.go(A.x + Math.cos(a) * rad, A.z + Math.sin(a) * rad, d.show > 0.8 ? 34 : 27); if (o && this.t <= 0) this.aim(o);
    } else if (this.plan === 'runup') { if (this.t <= 0 || Math.hypot(this.x - v.pos.x, this.z - v.pos.z) < 9) this.aim(o); this.want = 36; } else this.attack(o, dt);
    if (A.streets) this.byRoad(o);
    this.wary(dt);
  }
  /** Fighting in the streets: a house in the way means going round by the junction, and nobody runs up through a shop. */
  private byRoad(o: Vehicle | null): void {
    const f = this.r.f, v = this.r.vehicle, A = f.arena, w = f.g.world;
    if (o && (this.plan === 'hunt' || this.plan === 'flank')) {
      const R = f.ray, dx = o.pos.x - v.pos.x, dy = o.pos.y - v.pos.y, dz = o.pos.z - v.pos.z, l = Math.hypot(dx, dy, dz) || 1; R.o.x = v.pos.x; R.o.y = v.pos.y + 1.2; R.o.z = v.pos.z; R.d.x = dx / l; R.d.y = dy / l; R.d.z = dz / l;
      if (!f.g.physics.ray(R.o, R.d, l - 2, Layer.WORLD, v.body)) return; this.boost = false; this.want = Math.min(this.want, 30);
      if (Math.hypot(v.pos.x - A.x, v.pos.z - A.z) > 14) { this.x = A.x; this.z = A.z; } else { this.keep = 0; this.target = null; } return;
    }
    P.x = this.x; P.y = v.pos.y; P.z = this.z; const n = w.nearestLane(P, 90); if (n && n.dist > 6) { w.laneAt(n.lane, n.s, AT); this.x = AT.pos.x; this.z = AT.pos.z; }
  }
  private aim(o: Vehicle): void { const r = this.r, v = r.vehicle, ex = v.pos.x - o.pos.x, ez = v.pos.z - o.pos.z, l = Math.hypot(ex, ez) || 1, facing = (o.fwd.x * ex + o.fwd.z * ez) / l; this.plan = facing > 0.6 && r.d.patience > 0.4 && l > 22 ? 'flank' : 'hunt'; this.side = o.fwd.x * ez - o.fwd.z * ex > 0 ? 1 : -1; this.t = 6; }

  private attack(o: Vehicle, dt: number): void {
    const r = this.r, v = r.vehicle, ex = o.pos.x - v.pos.x, ez = o.pos.z - v.pos.z, far = Math.hypot(ex, ez), close = Math.max(8, v.speed + 4), lead = Math.min(1.1, far / close), tx = o.pos.x + o.vel.x * lead, tz = o.pos.z + o.vel.z * lead;
    let ax = tx, az = tz; const nose = (v.fwd.x * ex + v.fwd.z * ez) / (far || 1), rel = ((v.vel.x - o.vel.x) * ex + (v.vel.z - o.vel.z) * ez) / (far || 1);
    if (this.plan === 'flank') { const w = clamp((far - 12) * 0.5, 0, 13); ax = tx + o.right.x * this.side * w - o.fwd.x * 4; az = tz + o.right.z * this.side * w - o.fwd.z * 4; if (far < 17) this.plan = 'hunt'; }
    else if (r.d.moves.pit > 0.5 && far < 22) { ax = tx - o.fwd.x * o.def.half.z * 0.75; az = tz - o.fwd.z * o.def.half.z * 0.75; } // she still goes for the back wheel
    this.go(ax, az, 60); this.boost = nose > 0.94 && far > 9 && far < 62 && v.boost > 0.15 && r.f.g.rng.chance(r.f.level.boost);
    // nose to nose or door to door without a run-up is just pushing: get some room and come back
    this.bored += far < 13 && rel < 5 ? dt : -dt * 0.5; this.bored = Math.max(0, this.bored);
    if (far < 20 && far > 6 && nose < -0.6 && v.fwdSpeed < 19 && r.d.aggression > 0.2 && (v as Car).feel.tailGive > 1) { this.rear = 2.4; return; } // right behind me: that is what a tail is for
    if ((far < 15 && nose < 0.1) || this.bored > 0.7 + r.d.patience * 0.5 || (v.sinceHit < 0.25 && far < 9)) this.away(o);
    if (this.t <= 0) { this.plan = 'circle'; this.t = 0.6; this.keep = 0; }
  }
  /** Full reverse, tail first. False = that is over. */
  private backwards(dt: number): boolean {
    const v = this.r.vehicle, o = this.target, I = v.input; this.rear -= dt; if (!o || o.wrecked || v.grounded < 2) { this.rear = 0; return false; } const ex = o.pos.x - v.pos.x, ez = o.pos.z - v.pos.z, l = Math.hypot(ex, ez) || 1, side = (ex * v.right.x + ez * v.right.z) / l;
    if (ex * v.fwd.x + ez * v.fwd.z > 0 || l > 28 || (v.sinceHit < 0.1 && v.fwdSpeed < 0)) { this.rear = 0; return false; }
    I.throttle = 0; I.brake = 1; I.boost = I.drift = false; I.pitch = 0; I.steer = clamp(side * 2.4, -1, 1) * (v.fwdSpeed > 0.3 ? -1 : 1); return true;
  }
  private away(o: Vehicle): void { // carry on past, towards open space
    const v = this.r.vehicle, A = this.r.f.arena, a = Math.atan2(v.fwd.z, v.fwd.x) + this.r.f.g.rng.range(-0.5, 0.5); this.bored = 0; this.plan = 'runup'; this.t = this.r.f.g.rng.range(1.3, 2.2); let x = v.pos.x + Math.cos(a) * 34, z = v.pos.z + Math.sin(a) * 34;
    if (Math.hypot(x - A.x, z - A.z) > A.r * 0.85) { x = A.x + (A.x - o.pos.x) * 0.5; z = A.z + (A.z - o.pos.z) * 0.5; } this.go(x, z, 36);
  }
  private go(x: number, z: number, want: number): void { const A = this.r.f.arena, l = Math.hypot(x - A.x, z - A.z), m = A.r * 0.9; if (l > m) { x = A.x + ((x - A.x) / l) * m; z = A.z + ((z - A.z) / l) * m; } this.x = x; this.z = z; this.want = want; }

  /** Got it. Returns true when this was the car it was after. */
  touched(o: Vehicle, force: number, wrecked: boolean): boolean {
    if (this.target !== o || (this.plan !== 'hunt' && this.plan !== 'flank') || force < 0.2) return false; const r = this.r; r.stats.attacks++; r.stats.landed++;
    if (r.book.anger(o.id) > 0) { r.stats.revenge++; r.stats.avenged++; r.book.paid(o.id, wrecked); r.speak('revenge', o); } else if (o.kind === 'player') r.speak('hitYou'); return true;
  }

  /** Walls: two whiskers and a nose. Faster cars look further, and nobody enters a wall flat out on purpose. */
  private wary(dt: number): void {
    const r = this.r, v = r.vehicle, f = r.f, sp = v.speed; this.dodge *= Math.max(0, 1 - dt * 5); if (sp < 7 || v.grounded < 2) return; const R = f.ray, len = clamp(sp * 1.15, 12, 52), o = this.target, tf = o ? Math.hypot(o.pos.x - v.pos.x, o.pos.z - v.pos.z) : 99; let L = len, Q = len, N = len;
    for (const a of WHISK) {
      const c = Math.cos(a), s = Math.sin(a); R.o.x = v.pos.x; R.o.y = v.pos.y + 1; R.o.z = v.pos.z; R.d.x = v.fwd.x * c - v.fwd.z * s; R.d.y = 0; R.d.z = v.fwd.z * c + v.fwd.x * s; const h = f.g.physics.ray(R.o, R.d, len, Layer.WORLD | Layer.SETPIECE, v.body);
      if (h && h.normal.y < 0.45) { if (a < 0) L = h.dist; else if (a > 0) Q = h.dist; else N = h.dist; }
    }
    const free = this.plan === 'hunt' && tf < N - 5; // the target is in between: it will do for a cushion
    if (N < len && !free) { this.want = Math.min(this.want, 9 + N * 0.85); if (N < sp * 0.75) this.boost = false; } const near = Math.min(L, Q, N); if (near < sp * 0.62 && !(free && near === N)) { this.dodge = (L < Q ? 1 : -1) * clamp(1.5 - near / (sp * 0.62), 0.35, 1.25); this.boost = false; }
  }
}
const P = { x: 0, y: 0, z: 0 }, AT = { pos: { x: 0, y: 0, z: 0 }, dir: { x: 0, y: 0, z: 0 } };
const WHISK = [-0.42, 0, 0.42];
