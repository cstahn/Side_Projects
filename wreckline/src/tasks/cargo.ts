import { Layer } from '../core/contracts';
import type { EventMap, V3, Vehicle } from '../core/types';
import { clamp } from '../core/math';
import { Tint } from './gear';
import { blast, Job, lerpV, onCar, roofOf, type Finish } from './job';
import { Route, roadPoint } from './road';

const REACH = 64, UP: V3 = { x: 0, y: 0, z: 0 }, SIDE: V3 = { x: 0, y: 0, z: 0 };
/** HOT CARGO: a fizzing crate lands on your roof. Boost it through the marked doors before it decides for itself. */
export class Cargo extends Job {
  readonly id = 'cargo'; readonly title = 'Hot Cargo';
  private r = new Route(); private T = roadPoint(); private door: V3 = { x: 0, y: 0, z: 0 }; private n: V3 = { x: 0, y: 0, z: 1 }; private wall = false; private dist = 400;
  private phase: 'drop' | 'carry' | 'fly' | 'done' = 'drop'; private u = 0; private flight = 1; private from: V3 = { x: 0, y: 0, z: 0 }; private pos: V3 = { x: 0, y: 0, z: 0 }; private hot = false; private fizz = 0; private tickT = 0; private fuse = 30; private hits = 0; private burst = false; private p: V3 = { x: 0, y: 0, z: 0 }; private spin = 0; private swayX = 0; private swayZ = 0; private q = { x: 0, y: 0, z: 0, w: 1 };

  /** A wall beside the road, seen from the road at distance d. Falls back to a skip at the kerb. */
  private findDoor(d: number, wallOnly: boolean): boolean {
    const g = this.g, T = this.T; this.r.at(g, d, T);
    for (const s of [1, -1]) {
      SIDE.x = -T.dir.z * s; SIDE.y = 0; SIDE.z = T.dir.x * s; UP.x = T.pos.x; UP.y = T.pos.y + 1.8; UP.z = T.pos.z;
      const a = g.physics.ray(UP, SIDE, 44, Layer.WORLD); if (!a || a.dist < 8 || Math.abs(a.normal.y) > 0.3) continue;
      const near = a.dist, nx = a.normal.x, nz = a.normal.z, x = a.point.x, z = a.point.z; if (nx * SIDE.x + nz * SIDE.z > -0.55) continue;
      UP.y = T.pos.y + 5; const b = g.physics.ray(UP, SIDE, 46, Layer.WORLD); if (!b || Math.abs(b.dist - near) > 3.5) continue; // a fence is not a building
      this.set(x, z, nx, nz, true); return true;
    }
    if (wallOnly) return false;
    this.set(T.pos.x - T.dir.z * 10, T.pos.z + T.dir.x * 10, T.dir.z, -T.dir.x, false); return true;
  }
  private set(x: number, z: number, nx: number, nz: number, wall: boolean): void { const l = Math.hypot(nx, nz) || 1; this.n.x = nx / l; this.n.z = nz / l; this.door.x = x + this.n.x * 0.6; this.door.z = z + this.n.z * 0.6; this.door.y = this.g.world.groundY(x + this.n.x * 2.5, z + this.n.z * 2.5); this.wall = wall; }

  plan(force: boolean): boolean {
    const w = this.k.way(), g = this.g, want = 400 + 140 * this.k.skill(this.id);
    // a few different ways through town; the last tries also accept one that passes a crash-site ring, as long as the doors are clear of it
    for (let go = 0; go < 4; go++) {
      if (!this.r.build(g, this.me.pos, w.x, w.z, want + 260, 'wander')) return false; const L = this.r.len, fine = () => (this.near(this.door) > 90 || this.dist < 200) && this.k.open(this.r, go < 2 ? 12 : Math.max(12, this.dist - 30), this.dist);
      for (let d = Math.min(want, L - 60); d < L - 6; d += 21) if (d > 60 && this.findDoor(d, true)) { this.dist = d; if (fine()) return true; }
      this.dist = Math.min(want, L - 10); if (go > 1 && this.dist > (force ? 50 : 200) && this.findDoor(this.dist, false) && fine()) return true;
    }
    return false;
  }
  begin(): void {
    this.fuse = this.dist / (25 + 8 * this.skill) + 7.5; this.view.timeLeft = this.fuse; this.view.goal = Math.max(60, this.near(this.door)); this.view.hint = 'Roof delivery. Do not shake it.'; this.view.target = this.door;
    this.phase = 'drop'; this.u = 0; this.hits = 0; this.burst = this.hot = false; this.fizz = this.tickT = this.spin = 0;
  }
  step(dt: number): Finish | null {
    const g = this.g, v = this.me, V = this.view;
    if (this.phase === 'drop') { this.u += dt / 0.55; if (this.u >= 1) { this.phase = 'carry'; g.fx?.shake(0.35, v.pos); g.fx?.burst('dust', onCar(v, 0, roofOf(v), 0, 1, this.p), { power: 0.6 }); g.audio?.play('crate', { pos: v.pos }); } return null; }
    if (this.phase === 'fly') {
      this.u += dt / this.flight; lerpV(this.pos, this.from, this.door, Math.min(1, this.u)); this.pos.y += Math.sin(Math.min(1, this.u) * Math.PI) * (1.5 + this.flight * 5) + 1.2; this.spin += dt * 9; V.timeLeft += dt;
      return this.u >= 1 ? this.boom() : null;
    }
    const d = this.near(this.door); V.progress = clamp(V.goal - d, 0, V.goal);
    if (this.burst) { this.burst = false; V.timeLeft = 0; return this.late(); }
    // the crate gets nervous: fizz and ticks follow the fuse
    const k = clamp(V.timeLeft / this.fuse, 0, 1); this.fizz -= dt; if (this.fizz <= 0) { this.fizz = 0.05 + k * 0.2; g.fx?.burst('sparks', onCar(v, 0, roofOf(v) + 1.05, 0, 1, this.p), { power: 0.25 + (1 - k) * 0.5, count: 4 }); }
    this.tickT -= dt; if (this.tickT <= 0) { this.tickT = 0.16 + k * 0.7; g.audio?.play('tick', { rate: 1.5 - k * 0.6, vol: 0.5 }); }
    const near = d < REACH; if (near && !this.hot) { this.hot = true; if (v.boost < 0.3) v.boost = Math.min(v.boostMax, 0.35); }
    if (d > REACH + 25) this.hot = false;
    if (near) {
      const dx = (this.door.x - v.pos.x) / (d || 1), dz = (this.door.z - v.pos.z) / (d || 1), aim = dx * v.fwd.x + dz * v.fwd.z;
      if (v.boosting && aim > 0.2) return this.toss(v, d, true); if (d < 17) return this.toss(v, d, false);
      V.hint = aim > 0.2 ? 'BOOST to throw it at the doors!' : 'Doors are behind you. So is the clock.';
    } else V.hint = this.hits ? 'Gently! Bumps burn the fuse.' : 'Roof delivery. Do not shake it.';
    if (d > V.goal + 170 && this.leaving(this.door, V.goal + 170, dt)) return this.quiet('Returned to sender. Eventually.');
    return null;
  }
  private boosted = false;
  private toss(v: Vehicle, d: number, boosted: boolean): null {
    onCar(v, 0, roofOf(v), 0, 1, this.from); this.phase = 'fly'; this.u = 0; this.flight = clamp(d / 95, 0.28, 0.7); /* it must land while the doors are still in front of you */ this.boosted = boosted; this.view.hint = boosted ? 'Express delivery!' : 'Close enough.'; this.g.audio?.play('whoosh', { pos: v.pos }); return null;
  }
  private boom(): Finish {
    const g = this.g, D = this.door, n = this.n, big = this.boosted, p = this.p; this.phase = 'done'; p.x = D.x + n.x * 2; p.y = D.y + 1.4; p.z = D.z + n.z * 2;
    blast(g, p, big ? 22 : 15, big ? 19 : 12); g.fx?.slowmo(0.28, big ? 1 : 0.6);
    for (const [kind, k] of [['fire', 1.4], ['glass', 1.8], ['chunks', 1.8], ['papers', 1.5], ['smoke', 1.6]] as const) g.fx?.burst(kind, p, { dir: n, power: k });
    if (this.wall) for (let i = 0; i < (big ? 12 : 6); i++) { const r = g.rng, a = r.range(5, 17), s = r.range(-6, 6); g.props?.debris(r.pick(['d_brick', 'd_chunk_a', 'd_chunk_b', 'd_glass', 'd_plank']), { x: p.x - n.z * s * 0.4, y: p.y + r.range(0, 3), z: p.z + n.x * s * 0.4 }, { x: 0, y: 0, z: 0, w: 1 }, { x: n.x * a - n.z * s, y: r.range(4, 11), z: n.z * a + n.x * s }, { x: r.range(-8, 8), y: r.range(-8, 8), z: r.range(-8, 8) }, 1, { life: 5 }); }
    const early = this.view.timeLeft / this.fuse;
    return big ? { won: true, text: 'SIGNED FOR', sub: 'By the whole ground floor.', quality: 1.05 + early * 0.8, at: D } : { won: true, text: 'LEFT WITH NEIGHBOUR', sub: 'There is no neighbour now. Boost for the full bang.', quality: 0.7, at: D };
  }
  late(): Finish {
    if (this.phase === 'fly') return this.boom(); const g = this.g, v = this.me, p = this.p, m = v.def.handling.mass; this.phase = 'done'; p.x = v.pos.x; p.y = v.pos.y - 0.4; p.z = v.pos.z;
    blast(g, p, 10, 7); if (!v.wrecked) { g.vehicles.damage(v, onCar(v, 0, roofOf(v), 0.4, 1, this.pos), { x: 0, y: -1, z: 0 }, 1.4); g.vehicles.kick(v, { x: v.right.x * m, y: m * 5, z: v.right.z * m }); }
    g.fx?.slowmo(0.4, 1); return { won: false, text: 'DELIVERED TO YOURSELF', sub: 'Left in a safe place: the sky.' };
  }
  override impact(e: EventMap['impact']): void {
    if (this.phase !== 'carry' || (e.a !== this.me && e.b !== this.me) || e.speed < 8) return; const cut = clamp((e.speed - 6) * (0.11 + 0.05 * this.skill), 0.3, 3.2); this.view.timeLeft = Math.max(0.05, this.view.timeLeft - cut); this.hits++;
    this.g.ui?.tag(`-${cut.toFixed(1)} s`, this.me.pos); this.g.fx?.burst('sparks', onCar(this.me, 0, roofOf(this.me) + 0.9, 0, 1, this.p), { power: 1.2 });
  }
  override crashed(): void { if (this.phase === 'carry' || this.phase === 'drop') this.burst = true; if (this.phase === 'drop') this.phase = 'carry'; }
  override draw(alpha: number, dt: number): void {
    const v = this.me, K = this.k.gear, pulse = 0.5 + 0.5 * Math.sin(this.t * (6 + 16 * (1 - clamp(this.view.timeLeft / this.fuse, 0, 1)))); if (this.phase === 'done') return;
    K.beacon(this.door, Tint.target, this.hot ? 1.25 : 1); K.pool(this.door, 8, Tint.target, 0.22 + 0.15 * pulse);
    if (this.phase === 'fly') { this.q.y = Math.sin(this.spin / 2); this.q.w = Math.cos(this.spin / 2); K.put('crate', this.pos, this.q, 0.9); K.halo(this.pos, Tint.danger, 2, 1, 0.6); return; }
    const drop = this.phase === 'drop' ? (1 - Math.min(1, this.u)) ** 2 * 13 : 0; this.swayX += (clamp(-v.latSpeed * 0.03, -0.12, 0.12) - this.swayX) * Math.min(1, dt * 7); this.swayZ += (clamp(v.input.brake * 0.1 - v.input.throttle * 0.04, -0.1, 0.1) - this.swayZ) * Math.min(1, dt * 7);
    onCar(v, this.swayX, roofOf(v) + drop, 0.15 - this.swayZ, alpha, this.p); K.put('crate', this.p, v.rot, 0.78 + 0.03 * pulse); K.halo(this.p, Tint.danger, 1.1 + pulse * 0.7, 0.35 + 0.5 * pulse, 0.95);
  }
}
