/**
 * PILOT: hands and feet. Turns "be on this line, no faster than this" into DriveInput, using only what a player has.
 * It knows the car's own data sheet (grip, brakes, steering) and nothing hidden. The brain gives the orders.
 */
import type { DriveInput, Vehicle } from '../core/types';
import { approach, clamp } from '../core/math';
import { downforce } from '../vehicle/sim';
import type { Corner, Line, Where } from './course';

/** Hands lag behind the eyes a little: steer for the road this many seconds ahead. */
const LAG = 0.1, LOOK = 0.03;
const RUN = new Float32Array(40);
/** Bends gentler than this (1/m) can be taken flat out by anybody. */
const BEND = 0.0026;
export const enum Gear { Drive, Reverse, Turn }

export class Pilot {
  line!: Line; at!: Where;
  // ---- orders, written by the brain
  /** Metres right of its own line it should be, and where it is on the way there. */ shiftT = 0; shift = 0; shiftRate = 5;
  /** Exact place across the road (metres right of the middle), for attacks. NaN = follow the line. */ hold = NaN;
  /** How hard it goes for `hold`. 1 = tidy, 3 = violent. */ bite = 1;
  /** Speed limit from the brain (traffic, tactics). */ cap = 1e3;
  /** 0..0.7: takes it easy, waiting for somebody. */ ease = 0; /** But never slower than this, m/s. */ idle = 17;
  /** Share of grip and brakes in use. */ grip = 0.9; brakes = 0.9; pace = 1; wander = 0;
  /** Cuts a corner by this many metres beyond the edge, + = right. A mistake, on purpose. */ over = 0;
  boost = false; stamp = false;
  /** The corner it means to take sideways. */ slide: Corner | null = null; overdo = 0;
  /** Spin in the air: -1, 0, 1. */ trick = 0; dropNose = 0;
  // ---- what the brain may read
  gear = Gear.Drive; /** the speed the road allows right now */ road = 60; /** angle to where it wants to point, + = to the right */ err = 0; stuck = 0; tries = 0; lost = 0; sliding = false;
  private gearT = 0; private t = 0; private flick = 0; private tw = 0; private bend = 0;

  reset(): void { this.shift = this.shiftT = 0; this.hold = NaN; this.bite = 1; this.cap = 1e3; this.over = 0; this.boost = this.stamp = false; this.slide = null; this.overdo = 0; this.trick = this.dropNose = 0; this.gear = Gear.Drive; this.stuck = this.tries = this.lost = this.gearT = this.flick = 0; this.sliding = false; this.wander = 0; }
  phase(x: number): void { this.t = x; }

  /** Yaw rate the front tyres can give at this speed (the same limits the sim uses). */
  private yaw(v: Vehicle, sp: number, wet: number): number { const h = v.def.handling; return Math.max(0.05, Math.min(h.steerRate, sp / (v.def.wheelbase * 1.9 * v.mods.scale), Math.max(h.steerHigh * 0.8 * wet, (1.04 * h.grip * wet) / Math.max(6, sp)))); }
  /** Best speed through a bend k (1/m) on this surface. */
  cornerSpeed(v: Vehicle, k: number, surface: number, sideways: boolean): number { const h = v.def.handling, lat = (sideways ? h.driftGrip * 1.18 : h.grip) * v.wetGrip * surface * this.grip; const c = Math.sqrt(lat / Math.max(1e-4, Math.abs(k))); return c > 50 ? c * Math.sqrt(downforce(Math.min(c, v.def.handling.boostSpeed))) : c; }

  /** Metres one could go flat out with the boost burning before having to brake for something. Looks up to 230 m ahead. */
  runway(v: Vehicle, push = 24): number {
    const L = this.line, S = L.strip, st = 6, n = 38, dec = v.def.handling.brake * (0.45 + 0.55 * v.wetGrip) * this.brakes, C = RUN; let m = 0;
    for (; m < n; m++) { const q = this.at.s + m * st; if (!S.closed && q >= S.len) break; const i = S.at(Math.round(S.wrap(q) / S.step)), k = Math.max(Math.abs(L.k[i]), Math.abs(L.k[S.at(i + 1)])); C[m] = k < BEND ? 999 : this.cornerSpeed(v, k, S.grip[i], false); }
    for (let i = m - 2; i >= 0; i--) C[i] = Math.min(C[i], Math.sqrt(C[i + 1] * C[i + 1] + 2 * dec * st)); let u = v.speed; for (let i = 0; i < m; i++) { if (u > C[i]) return i * st; u = Math.min(v.def.handling.boostSpeed, Math.sqrt(u * u + 2 * push * st)); } return m * st;
  }

  /** One step along the course. `wob` = the driver's own slow wandering in metres. */
  drive(v: Vehicle, dt: number, wob: number): void {
    const I = v.input, L = this.line, S = L.strip, W = this.at, sp = v.speed, wet = v.wetGrip; this.t += dt; I.pitch = 0; I.drift = false; I.boost = false;
    if (v.grounded === 0 && v.airTime > 0.12) { this.fly(v, I); return; }
    // ---- where to be
    if (wob > 0) this.wander = wob * (Math.sin(this.t * 0.53) + 0.6 * Math.sin(this.t * 1.31 + 2)); else this.wander = 0;
    this.shift = approach(this.shift, this.shiftT, this.shiftRate * dt);
    const s = W.s + sp * LAG, s1 = W.s + sp * LOOK, held = this.hold === this.hold, half = S.read(S.half, s), lim = Math.max(0.3, half - v.def.half.x - 0.35);
    // An exact place is still driven as "my line, moved over": whoever is being chased is on something like it too.
    const base = S.read(L.side, W.s), move = held ? clamp(this.hold, -lim, lim) - base : this.shift + this.wander, want = clamp(base + move, -lim, lim) + this.over;
    let hx = S.read(L.hx, s1), hz = S.read(L.hz, s1), k = S.read(L.k, s); if (move) k /= clamp(1 - k * move, 0.5, 2);
    const hl = Math.hypot(hx, hz) || 1; hx /= hl; hz /= hl; this.bend = k;
    const off = want - W.side, gain = held ? 1.5 * this.bite : 1.25, most = held ? 5 + 4 * this.bite : 6.5, drift = clamp(off * gain, -most, most);
    const a = Math.asin(clamp(drift / Math.max(9, sp), -0.62, 0.62)), ca = Math.cos(a), sa = Math.sin(a), dx = hx * ca - hz * sa, dz = hz * ca + hx * sa;
    const err = (this.err = Math.atan2(v.fwd.x * dz - v.fwd.z * dx, v.fwd.x * dx + v.fwd.z * dz)), fwd = v.fwdSpeed;

    // ---- how fast: look down the line, brake in time for the tightest thing in reach
    const h = v.def.handling, dec = h.brake * (0.45 + 0.55 * wet) * this.brakes, far = (sp * sp) / (2 * dec) + 12, st = S.step * 2; let vt = Math.min(this.cap, h.boostSpeed * 1.2);
    const sl = this.slide;
    for (let d = 0; d < far; d += st) {
      const q = W.s + d; if (!S.closed && q >= S.len) break; const i = S.at(Math.round(S.wrap(q) / S.step)); let kk = Math.abs(L.k[i]); if (kk < BEND) continue; if (move) kk /= clamp(1 - L.k[i] * move, 0.6, 1.6);
      const c = this.cornerSpeed(v, kk, S.grip[i], !!sl && v.drifting), vb = Math.sqrt(c * c + 2 * dec * Math.max(0, d - sp * 0.05)); if (vb < vt) vt = vb;
    }
    if (this.ease > 0) vt = Math.min(vt, Math.max(this.idle, Math.min(vt, h.topSpeed) * (1 - this.ease))); // in no hurry, but no Sunday driver either
    this.road = vt; const ae = Math.abs(err); if (ae > 0.55 && !v.drifting) vt = Math.min(vt, Math.max(7, 13 / ae));

    // ---- stuck, backwards, wedged
    if (this.unstick(v, I, dt, err, held)) return;

    // ---- sideways through a corner, on purpose
    if (sl && this.drift(v, I, dt, sl, hx, hz, k, off, sp)) { this.pedals(v, I, sp, Math.max(vt, sp - 4), dt); return; }
    this.sliding = false;
    if (v.drifting) { // an accident or a leftover: let it straighten
      I.steer = clamp(this.yawWant(v, sp, k, err, 5) / this.yaw(v, sp, wet) - v.driftAngle * 1.2, -1, 1);
    } else I.steer = clamp(this.yawWant(v, sp, k, err, held ? 5.5 : 4.4) / this.yaw(v, sp, wet), -1, 1) * (fwd < -1 ? -1 : 1);
    this.pedals(v, I, sp, vt, dt);
  }
  private yawWant(_v: Vehicle, sp: number, k: number, err: number, gain: number): number { return sp * k + gain * err; }

  private pedals(v: Vehicle, I: DriveInput, sp: number, vt: number, _dt: number): void {
    const top = v.def.handling.topSpeed; vt = Math.min(vt, v.boosting || this.boost ? 1e3 : top * this.pace + 2);
    if (this.stamp) { I.throttle = 0; I.brake = 1; return; }
    const d = sp - vt; I.brake = d > 0.7 ? clamp(0.25 + d * 0.3, 0, 1) : 0; I.throttle = d > 0.7 ? 0 : clamp(0.55 - d * 0.6, 0, 1) * this.pace;
    if (this.boost && d < (v.boosting ? -0.5 : -2.5) && Math.abs(this.err) < 0.3) I.boost = true;
  }

  /** Scandinavian manners: flick it in, hold the angle, let the tyres pay. True while it is in charge of the steering. */
  private drift(v: Vehicle, I: DriveInput, dt: number, c: Corner, hx: number, hz: number, k: number, off: number, sp: number): boolean {
    const S = this.line.strip, into = S.closed ? ((this.at.s - c.s0 + S.len * 1.5) % S.len) - S.len / 2 : this.at.s - c.s0, run = S.closed ? (c.s1 - c.s0 + S.len) % S.len : c.s1 - c.s0;
    if (into > run + 12 || into < -120) { if (into > run + 12) this.slide = null; return false; }
    if (!v.drifting) {
      if (into < -sp * 0.22 || into > run * 0.55 || sp < 15.5 || v.grounded < 3 || v.stun > 0.15) { this.flick = 0; return false; }
      this.flick += dt; if (this.flick > 0.7) { this.slide = null; return false; }
      I.drift = true; I.steer = c.dir * 0.85; this.sliding = true; return true;
    }
    this.flick = 0; this.sliding = true; const dir = c.dir, h = v.def.handling, beta = Math.abs(v.driftAngle);
    // angle between where the car is going and where the line goes
    const vx = v.vel.x / (sp || 1), vz = v.vel.z / (sp || 1), hv = Math.atan2(vx * hz - vz * hx, vx * hx + vz * hz), turn = (sp * k + 3.2 * hv + clamp(off * 0.16, -0.5, 0.5)) * dir;
    const base = h.driftGrip * (0.35 + 0.65 * v.wetGrip) * clamp(beta / 0.55, 0.25, 1.12); let st = ((turn * sp) / base - 0.8) / 0.34;
    if (this.overdo > 0) { this.overdo -= dt; st = 1; I.drift = true; } // held it a beat too long
    I.steer = clamp(st, -1, 1) * dir; if (into > run * 0.9 && turn < 0.12) this.slide = null; return true;
  }

  /** Reverse out, turn round on the handbrake, or give up. */
  private unstick(v: Vehicle, I: DriveInput, dt: number, err: number, held: boolean): boolean {
    const sp = v.speed, ae = Math.abs(err);
    if (this.gear === Gear.Drive) {
      this.stuck = sp < 2.2 && this.cap > 4 && !this.stamp && v.stun <= 0 ? this.stuck + dt : Math.max(0, this.stuck - dt * 2);
      if (sp > 9) this.tries = Math.max(0, this.tries - dt * 0.4); this.lost = ae > 1.9 ? this.lost + dt : Math.max(0, this.lost - dt * 3);
      if (this.stuck > 0.9) { this.gear = Gear.Reverse; this.gearT = 0; this.stuck = 0; this.tries++; }
      else if (this.lost > 0.25 && ae > 1.7 && !held) { this.gear = Gear.Turn; this.gearT = 0; this.lost = 0; }
      else return false;
    }
    this.gearT += dt; I.boost = false;
    if (this.gear === Gear.Reverse) {
      I.throttle = 0; I.brake = 1; I.steer = this.tries % 3 === 0 ? 0 : -Math.sign(err || 1) * (ae > 0.15 ? 1 : 0.4);
      if (this.gearT > 0.8 + Math.min(1, this.tries * 0.25) || (this.gearT > 0.45 && sp > 9)) { this.gear = Gear.Drive; this.stuck = 0; } return true;
    }
    // facing the wrong way: slow down, then swing round on the handbrake
    I.steer = Math.sign(err || 1); if (v.fwdSpeed > 13.5) { I.brake = 1; I.throttle = 0; } else { I.brake = 0; I.throttle = 1; I.drift = v.fwdSpeed > 4; }
    if (ae < 0.7 || this.gearT > 3.2) { this.gear = Gear.Drive; this.lost = 0; if (this.gearT > 3.2) this.tries++; } return true;
  }

  private fly(v: Vehicle, I: DriveInput): void {
    I.throttle = 1; I.brake = 0; I.boost = this.boost && Math.abs(v.driftAngle) < 0.3; I.steer = 0;
    if (this.trick) { I.steer = this.trick; I.drift = true; }
    if (this.dropNose) I.pitch = this.dropNose;
  }

  /** Free driving, no course: point at (x, z) and get there at about `want` m/s. For the arena and for coming back onto the road. */
  seek(v: Vehicle, dt: number, x: number, z: number, want: number, hard: number): void {
    const I = v.input, sp = v.speed, dx = x - v.pos.x, dz = z - v.pos.z; I.pitch = 0; I.drift = false; I.boost = false; this.t += dt;
    const err = (this.err = Math.atan2(v.fwd.x * dz - v.fwd.z * dx, v.fwd.x * dx + v.fwd.z * dz)), ae = Math.abs(err); this.cap = want; this.road = want;
    if (v.grounded === 0 && v.airTime > 0.12) { this.fly(v, I); return; }
    if (this.unstick(v, I, dt, err, false)) return;
    I.steer = clamp((3.6 * hard * err) / this.yaw(v, sp, v.wetGrip), -1, 1);
    if (ae > 0.6 && sp > 17 && ae < 2.2) I.drift = v.drifting ? ae > 1.1 : true;
    this.pedals(v, I, sp, ae > 0.7 ? Math.min(want, Math.max(12, 26 / ae)) : want, dt);
  }
}
