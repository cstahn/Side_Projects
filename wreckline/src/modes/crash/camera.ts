/**
 * THE DIRECTOR: every picture of Crash Mode that is not plain driving. Guide shots from site data, the chase of the wreck (steering is
 * relative to it), cut-aways to the big moments, and the slow turn over the mess while the bill adds up.
 * Rules: never inside a wall, never closer than 6 m to somebody else's burning car, never a fast turn while the player is steering.
 */
import type { PerspectiveCamera } from 'three';
import type { Game } from '../../core/contracts';
import { Layer } from '../../core/contracts';
import type { V3, Vehicle } from '../../core/types';
import { clamp, damp, headingOf, lerp, wrapPi } from '../../core/math';
import type { At, CrashSite } from '../../world/districts/data';
import { Veil } from './veil';

type Shot = CrashSite['shots'][number];
const ease = (t: number) => t * t * (3 - 2 * t), noise = (t: number, s: number) => Math.sin(t + s) * 0.5 + Math.sin(t * 2.3 + s * 1.7) * 0.3 + Math.sin(t * 4.1 + s * 2.9) * 0.2;
const v3 = (): V3 => ({ x: 0, y: 0, z: 0 });
const SOLID = Layer.WORLD | Layer.SETPIECE;

export class Director {
  mode: 'off' | 'shot' | 'wreck' | 'orbit' = 'off'; /** Which way the picture looks, flat. The stick is read against this. */ yaw = 0;
  /** A cut-away is running. */ get away(): boolean { return this.cutT > 0; }
  private p = v3(); private look = v3(); private pitch = 0.34; private dist = 11; private fov = 52; private free = 1; private trauma = 0; private t = 0; private snap = true;
  private shot: Shot | null = null; private shotT = 0; private cutT = 0; private cutAge = 0; private subject = v3(); private cutYaw = 0; private cutPitch = 0; private cutDist = 0; private around = v3(); private spin = 0;
  private o = v3(); private d = v3(); private c = v3(); /** Something worth turning to: the next car that will hit. */ interest: V3 | null = null; /** Extra drama right after the first hit, 1 to 0. */ punch = 0;
  /** Knows the things without colliders. */ readonly veil: Veil;
  constructor(private g: Game) {
    this.veil = new Veil(g);
    const hit = (k: number, at: V3) => { if (this.mode === 'off') return; const d = Math.hypot(at.x - this.p.x, at.z - this.p.z), f = clamp(1.25 - d / 70, 0, 1); this.trauma = Math.min(1, this.trauma + k * f); };
    g.events.on('explosion', (e) => hit(clamp(e.radius / 22, 0.25, 0.8), e.pos)); g.events.on('setPieceLanded', (e) => hit(1, e.pos)); g.events.on('wreck', (e) => hit(0.1 + 0.08 * e.force, e.pos)); g.events.on('impact', (e) => { const me = e.a.kind === 'player' || e.b?.kind === 'player'; if (e.speed > 6) hit((me ? 0.5 : 0.16) * clamp(e.speed / 26, 0, 1), e.point); });
  }
  off(): void { if (this.mode === 'off') return; this.mode = 'off'; this.cutT = 0; this.shot = null; this.trauma = 0; if (this.g.playing) { this.g.camera.mode = 'chase'; this.g.camera.cut(); } }
  private cut(): void { this.snap = true; this.g.camera.cut(); }
  /** One move of the guide. */
  play(s: Shot): void { this.mode = 'shot'; this.shot = s; this.shotT = 0; this.cut(); }
  /** Follow the wreck, starting from where the driver was looking. */
  follow(): void { const P = this.g.vehicles.player, f = Math.hypot(P.preVel.x, P.preVel.z) > 4 ? P.preVel : P.fwd; if (this.mode !== 'wreck') { this.yaw = headingOf(f.x, f.z); this.pitch = 0.2; this.dist = 7.5 + Math.max(0, P.def.half.z - 3); this.free = 1; this.fov = 58; this.snap = true; } this.mode = 'wreck'; this.punch = 1; this.cutT = 0; }
  orbit(centre: V3): void { this.mode = 'orbit'; Object.assign(this.around, centre); this.spin = this.best(centre, 24, 0.42); this.dist = 24; this.cutT = 0; this.cut(); }
  /** Look at something big for a moment, from the best free spot. Only while chasing the wreck. */
  cutTo(at: V3, dist: number, secs: number, lift = 3): void { if (this.mode !== 'wreck') return; this.subject.x = at.x; this.subject.y = at.y + lift; this.subject.z = at.z; this.cutDist = dist; this.cutPitch = 0.3; this.cutYaw = this.best(this.subject, dist, 0.3); this.cutT = secs; this.cutAge = 0; this.cut(); }
  /** Heading of the picture with the clearest view of a point: no walls, no cars in front of the lens, player's wreck in the background if possible. */
  private best(at: V3, dist: number, pitch: number): number {
    const P = this.g.vehicles.player.pos; let yaw = this.yaw, top = -1e9;
    for (let i = 0; i < 12; i++) { const y = this.yaw + (i / 12) * Math.PI * 2, r = this.reach(at, y, pitch, dist); this.spot(at, y, pitch, dist * r, this.c); let s = r * 10 - this.clutter(this.c, at, 16) * 2.2 - this.hidden(this.c, at) * 4 - Math.abs(wrapPi(y - this.yaw)) * 0.5; for (const v of this.g.vehicles.list) if (v.kind !== 'player' && Math.hypot(v.pos.x - this.c.x, v.pos.y - this.c.y, v.pos.z - this.c.z) < 8) s -= 1.2; const dx = P.x - at.x, dz = P.z - at.z, d = Math.hypot(dx, dz) || 1; if (d > 4) s += (-(dx / d) * Math.sin(y) - (dz / d) * Math.cos(y)) * 0.6; if (s > top) { top = s; yaw = y; } }
    return yaw;
  }
  /** Camera place for a heading and pitch around a point. */
  private spot(at: V3, yaw: number, pitch: number, dist: number, o: V3): V3 { const c = Math.cos(pitch) * dist; o.x = at.x + Math.sin(yaw) * c; o.y = at.y + Math.sin(pitch) * dist; o.z = at.z + Math.cos(yaw) * c; return o; }
  /** 0..1 of the way that is free of walls. A wreck leaning on a shop front may have its middle inside the wall: then the way back counts. */
  private reach(at: V3, yaw: number, pitch: number, dist: number): number {
    const c = Math.cos(pitch), d = this.d; d.x = Math.sin(yaw) * c; d.y = Math.sin(pitch); d.z = Math.cos(yaw) * c; const h = this.g.physics.ray(at, d, dist + 0.8, SOLID); if (!h) return 1; const r = clamp((h.dist - 0.8) / dist, 0.12, 1); if (h.dist > 2.2 || this.under) return r;
    const e = this.e; e.x = at.x + d.x * dist; e.y = at.y + d.y * dist; e.z = at.z + d.z * dist; d.x = -d.x; d.y = -d.y; d.z = -d.z; const b = this.g.physics.ray(e, d, dist, SOLID); return !b || (b.dist > dist - 3.6 && b.dist > 1) ? 1 : r;
  }
  private e = v3(); private q = v3();
  /** 0..4: how much stands close to the lens all over the picture. One ray to the middle does not see a lattice of beams or the edge of a house. */
  private clutter(c: V3, at: V3, near: number): number {
    const x = at.x - c.x, y = at.y - c.y, z = at.z - c.z, l = Math.hypot(x, y, z); if (l < 2.5) return 0; const L = Math.min(near, l - 1.5), h = Math.hypot(x, z) || 1, rx = -z / h, rz = x / h, q = this.q; let n = 0;
    for (let k = 0; k < 6; k++) { const a = k < 4 ? (k - 1.5) * 0.24 : (k === 4 ? -0.1 : 0.1), u = k < 4 ? (k & 1 ? 0.08 : -0.08) : k === 4 ? 0.2 : -0.12; q.x = x / l + rx * a; q.y = y / l + u; q.z = z / l + rz * a; const m = Math.hypot(q.x, q.y, q.z); q.x /= m; q.y /= m; q.z /= m; const t = this.g.physics.ray(c, q, L, SOLID), w = this.veil.ray(c, q.x, q.y, q.z, L), d = Math.min(t && Math.abs(t.normal.y) < 0.75 ? t.dist : 1e9, w >= 0 ? w : 1e9); if (d < 1e9) n += 0.7 * (1.15 - d / L); }
    return Math.min(4, n);
  }
  /** Something without a collider stands between the lens and the subject, or the lens is inside it. */
  private hidden(c: V3, at: V3): number { // 0 = all of the wreck can be seen, 1 = nothing
    if (this.veil.inside(c)) return 1; const x0 = at.x - c.x, y0 = at.y - c.y, z0 = at.z - c.z, h = Math.hypot(x0, z0) || 1; let n = 0; for (let k = -1; k < 3; k++) { const s = k < 2 ? k * 1.3 : 0, x = x0 - (z0 / h) * s, y = y0 + (k === 2 ? 1 : 0), z = z0 + (x0 / h) * s, l = Math.hypot(x, y, z) || 1; if (this.veil.ray(c, x / l, y / l, z / l, l - 2) >= 0) n += k ? 0.2 : 0.4; } return n;
  }

  update(realDt: number, dt: number, alpha: number, steering: boolean): void {
    const cam = this.g.gfx?.camera as PerspectiveCamera | undefined; if (this.mode === 'off' || !cam) return; this.g.camera.mode = 'free'; this.t += realDt; const snap = this.snap; this.snap = false; this.g.gfx.post.wreck = 0;
    const cdt = Math.min(0.05, lerp(dt, realDt, 0.5)); let fov = 50, roll = 0;
    if (this.mode === 'shot' && this.shot) {
      const s = this.shot; this.shotT = Math.min(1, this.shotT + realDt / s.seconds); const k = ease(clamp(this.shotT * 0.9 + 0.05, 0, 1)), L = s.lookTo ?? s.look, y = (a: At & { y: number }) => a.y;
      this.p.x = lerp(s.from.x, s.to.x, k); this.p.y = lerp(y(s.from), y(s.to), k); this.p.z = lerp(s.from.z, s.to.z, k); this.look.x = lerp(s.look.x, L.x, k); this.look.y = lerp(s.look.y, L.y, k); this.look.z = lerp(s.look.z, L.z, k); fov = 46; this.fov = fov; roll = Math.sin(this.shotT * 3) * 0.012;
    } else if (this.mode === 'orbit') {
      this.spin += realDt * 0.13; const at = this.o; at.x = this.around.x; at.y = this.around.y + 2; at.z = this.around.z; const r = this.reach(at, this.spin, 0.42, this.dist); this.free = snap ? r : r < this.free ? damp(this.free, r, 6, realDt) : damp(this.free, r, 1.2, realDt);
      const K = Math.min(this.free, r + 0.02); this.spot(at, this.spin, 0.42 + (1 - K) * 0.45, this.dist * K, this.p); this.look.x = at.x; this.look.y = at.y - 0.8; this.look.z = at.z; fov = 44; this.yaw = this.spin; if (snap) this.fov = fov; this.tight = this.hidden(this.p, at) > 0.5 || r < 0.4 ? this.tight + realDt : 0; if (this.tight > 0.4) { this.tight = -2; this.spin = this.best(at, this.dist, 0.42); this.cut(); }
    } else if (this.cutT > 0) {
      this.cutT -= realDt; this.cutAge += realDt; const D = this.cutDist * (1.04 - this.cutAge * 0.05), y = this.cutYaw + this.cutAge * 0.07, r = this.reach(this.subject, y, this.cutPitch, D); this.spot(this.subject, y, this.cutPitch, D * r, this.p); Object.assign(this.look, this.subject); fov = 46; this.fov = fov; if (this.cutT <= 0) { this.snap = true; this.g.camera.cut(); }
    } else this.chase(cdt, realDt, alpha, steering, snap);
    if (this.mode === 'wreck' && this.cutT <= 0) fov = 52 + this.punch * 8; this.fov = snap ? fov : damp(this.fov, fov, 4, realDt);
    // out of the ground, out of cars
    const gy = this.g.world.groundY(this.p.x, this.p.z); if (!(this.under && this.mode === 'wreck' && this.cutT <= 0) && this.p.y < gy + 0.9 && this.p.y > gy - 5) this.p.y = gy + 0.9;
    cam.position.set(this.p.x, this.p.y, this.p.z); cam.up.set(0, 1, 0); cam.lookAt(this.look.x, this.look.y, this.look.z);
    this.trauma = Math.max(0, this.trauma - realDt * 1.5); const q = this.trauma * this.trauma * this.g.settings.v.shake, T = this.t * 22;
    if (q > 0.0005) { cam.position.x += noise(T, 1) * q * 0.35; cam.position.y += noise(T, 5) * q * 0.3; cam.position.z += noise(T, 9) * q * 0.35; cam.rotateX(noise(T, 13) * q * 0.03); cam.rotateY(noise(T, 17) * q * 0.03); roll += noise(T, 21) * q * 0.05; } if (roll) cam.rotateZ(roll);
    const f = this.fov * (cam.aspect > 1.9 ? 0.94 : 1); if (Math.abs(cam.fov - f) > 0.01) { cam.fov = f; cam.updateProjectionMatrix(); }
  }
  /** How good a place is: 2 = far enough away with nothing in between. Buses count as walls when they stand in front of the lens. */
  private view(at: V3, yaw: number, pitch: number, dist: number, me: Vehicle): number {
    const r = this.reach(at, yaw, pitch, dist), c = this.spot(at, yaw, pitch, dist * r, this.c); let s = r * 2 - this.clutter(c, at, 9) * 0.55 - this.hidden(c, at) * 1.6; for (const o of this.g.vehicles.list) {
      if (o === me) continue; const h = o.def.half, x = o.pos.x - c.x, y = o.pos.y + h.y - c.y, z = o.pos.z - c.z, d = Math.hypot(x, y, z); if (d < h.z + 2.2) s -= 0.8; else if (d < dist && h.y > 0.8) { const lx = at.x - c.x, ly = at.y - c.y, lz = at.z - c.z, l = Math.hypot(lx, ly, lz) || 1, t = (x * lx + y * ly + z * lz) / l; if (t > 0 && t < l - 2.5 && Math.hypot(x - (lx / l) * t, y - (ly / l) * t, z - (lz / l) * t) < h.y + 0.6) s -= 0.6; }
    } return s;
  }
  /** Step back at once, to see everything fly. */
  recoil(): void { this.punch = 0; this.wide = 1; if (this.mode !== 'wreck' || this.cutT > 0) return; this.dist = 17; this.pitch = 0.5; this.free = 1; this.g.camera.cut(); }
  private wide = 0; private tight = 0; /** The wreck is below a pier or a deck: stay down there with it. */ private under = false;
  private chase(cdt: number, realDt: number, alpha: number, steering: boolean, snap: boolean): void {
    const g = this.g, v: Vehicle = g.vehicles.player, at = this.o; at.x = lerp(v.prevPos.x, v.pos.x, alpha); at.y = lerp(v.prevPos.y, v.pos.y, alpha) + 1; at.z = lerp(v.prevPos.z, v.pos.z, alpha);
    const hs = Math.hypot(v.vel.x, v.vel.z); this.punch = Math.max(0, this.punch - realDt * 0.55);
    // turn: with the flight while it flies, towards the next trouble when it lies still
    let want = this.yaw, rate = 0; if (hs > 6) { want = headingOf(v.vel.x, v.vel.z); rate = steering ? 0.55 : 1.1; } else if (this.interest) { const dx = this.interest.x - at.x, dz = this.interest.z - at.z; if (Math.hypot(dx, dz) > 5) { want = headingOf(dx, dz); rate = steering ? 0.12 : 0.6; } }
    const dy = wrapPi(want - this.yaw); this.yaw += clamp(dy * 1.6, -rate, rate) * cdt;
    const calm = clamp(1 - hs / 9, 0, 1) * (1 - this.punch); this.wide = Math.max(0, this.wide - realDt * 0.7); // lying still: look down on the crossing and see who is coming
    this.under = at.y < g.world.groundY(at.x, at.z) - 1;
    const pitch0 = this.under ? 0.1 : 0.36 - this.punch * 0.12 + calm * 0.17 + this.wide * 0.14, dist = (11.5 + calm * 4 + clamp(hs * 0.1, 0, 3.4) - this.punch * 3.4 + this.wide * 6 + clamp(v.pos.y - g.world.groundY(v.pos.x, v.pos.z), 0, 8) * 0.35 + Math.max(0, v.def.half.z - 3) * 1.1);
    // a clear line: over what is in the way, and only if that does not help, round it
    let pitch = pitch0, top = -1e9, turn = 0, was = 0; for (let k = 0; k < 12; k++) { const up = k < 5 ? k * 0.2 : 0.25, dy2 = k < 5 ? 0 : k === 11 ? Math.PI : (k & 1 ? 1 : -1) * (0.6 + 0.65 * ((k - 5) >> 1)); if (k >= 5 && top > 1.1) break; const q = this.view(at, this.yaw + dy2, pitch0 + up, dist, v) - up * 0.7 - Math.abs(dy2) * 0.25; if (k === 5) was = top; if (q > top + 0.02) { top = q; pitch = pitch0 + up; turn = dy2; } }
    // squeezed against a wall for a while: change sides with a clean cut, otherwise swing round
    this.tight = turn && (this.free < 0.42 || top > was + 0.6) ? this.tight + realDt : 0; if (this.tight > (was < 0.4 ? 0.3 : 0.55)) { this.tight = 0; this.yaw += turn; this.pitch = pitch; this.dist = dist; this.free = 1; this.g.camera.cut(); } else if (turn) this.yaw += clamp(turn, -1.6, 1.6) * cdt * (steering ? 0.8 : 1.6);
    if (!snap) { this.pitch = damp(this.pitch, pitch, 3.6, cdt); this.dist = damp(this.dist, dist, 3, cdt); } else { this.pitch = pitch; this.dist = dist; this.free = this.reach(at, this.yaw, pitch, dist); }
    const now = this.reach(at, this.yaw, this.pitch, this.dist); this.free = now < this.free ? now : damp(this.free, now, 3, realDt); this.spot(at, this.yaw, this.pitch, this.dist * this.free, this.p);
    const lead = 1.5 + clamp(hs * 0.05, 0, 1.5); this.look.x = at.x - Math.sin(this.yaw) * lead; this.look.y = at.y + 0.2; this.look.z = at.z - Math.cos(this.yaw) * lead;
  }
}
