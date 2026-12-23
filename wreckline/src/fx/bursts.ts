/** Recipes: what each kind of hit throws into the air. Sizes in metres, speeds in m/s, colours linear light. */
import * as THREE from 'three';
import type { Game } from '../core/contracts';
import type { FxKind, V3 } from '../core/types';
import { clamp, clamp01, smooth } from '../core/math';
import { C, type Chips } from './chips';
import { D, type Decals } from './decals';
import { T, type Sprites } from './sprites';
import { detail, rr, sgn } from './shared';

export interface BurstOpts { dir?: V3; vel?: V3; power?: number; color?: number; count?: number; size?: number }
const ZERO: V3 = { x: 0, y: 0, z: 0 }, UP: V3 = { x: 0, y: 1, z: 0 }, FAN: V3 = { x: 0, y: .42, z: 0 }, NONE: BurstOpts = {}, tc = new THREE.Color();
const PLASTIC: Record<string, readonly number[]> = { cone: [0xff6a1e, 0xff8f3c, 0xff5a2a, 0xf4f0ea], barrier: [0xff5a10, 0xff7a3a, 0xf6f3ea], tyre_stack: [0x24242c, 0x1a1a20, 0x33323c], portable_toilet: [0x2a7fff, 0x5fa0ff, 0xe8eef8], swan: [0xffffff, 0xffd9ec, 0xff9ccb], pipe_stack: [0xff7a1c, 0x14a59b, 0xffc21a] }, PAPER = [0xf4f7ff, 0xffe9c4, 0xbfe9ff], LEAF = [0x5f8f3a, 0xb7832e, 0x3f7f4a, 0xc9562e], CONF = [0xff2e9a, 0x29e0ff, 0xffd23c, 0x7dff6a, 0xf4f7ff, 0xff7a2e], FRUIT = [0xff6a1e, 0xffc62e, 0xe0342e, 0x8fd13a];

export class Bursts {
  constructor(private g: Game, readonly sp: Sprites, readonly ch: Chips, readonly de: Decals, private wet: () => number) {}
  private eye(p: V3): number { const c = this.g.gfx.camera.position; return Math.hypot(p.x - c.x, p.y - c.y, p.z - c.z); }
  private gy(p: V3): number { return this.g.world.groundY(p.x, p.z); }
  private n(x: number): number { const k = x * detail(this.g), f = Math.floor(k); return f + (Math.random() < k - f ? 1 : 0); }
  /** Short light on the road. */
  light(p: V3, up: number, col: number, k: number, r: number, s: number): void { L.x = p.x; L.y = p.y + up; L.z = p.z; this.g.gfx.light(L, col, k, r, s); }

  /** Orange streaks that bounce. dir = main direction (unit), vel = speed they inherit. */
  sparks(p: V3, dir: V3, vel: V3, n: number, speed: number, spread: number, life: number, hot = 1, col?: number): void {
    if (dir.y > .99) dir = FAN; const f = this.gy(p); let r = 5.4, g = 1.75, b = .34; if (col !== undefined) { tc.set(col); r = tc.r * 5; g = tc.g * 5; b = tc.b * 5; }
    n *= clamp(1 - (this.sp.live / this.sp.cap - .55) * 2, .25, 1); // in a big pile-up fire and smoke go first
    for (let i = this.n(n); i > 0; i--) {
      const q = Math.random(), s = speed * (.25 + q * q * 1.15), k = rr(.6, 1.25) * hot, warm = col === undefined ? rr(.62, 1.15) : 1;
      const j = this.sp.add(T.STREAK, p.x + sgn() * .12, p.y + sgn() * .1, p.z + sgn() * .12, vel.x + (dir.x + sgn() * spread) * s, vel.y + (dir.y + Math.abs(sgn()) * spread * .9) * s, vel.z + (dir.z + sgn() * spread) * s, life * rr(.35, 1.25), rr(.013, .027), .009, r * k, g * k * warm, b * k * warm * warm, 1, .55, 15);
      this.sp.streak(j, rr(.024, .040), f);
    }
  }
  smoke(p: V3, n: number, size: number, life: number, r: number, g: number, b: number, a: number, vel: V3, spread: number, rise: number): void {
    for (let i = this.n(n); i > 0; i--) { const s = size * rr(.7, 1.3); this.sp.add(T.SMOKE, p.x + sgn() * spread * .3, p.y + rr(0, spread * .25), p.z + sgn() * spread * .3, vel.x * .35 + sgn() * spread, vel.y * .2 + rise * rr(.5, 1.4), vel.z * .35 + sgn() * spread, life * rr(.7, 1.35), s * .42, s * 1.5, r, g, b, a * rr(.7, 1), 1.9, -.25); }
  }
  /** Low skirt of dust running outwards over the ground. */
  skirt(p: V3, n: number, speed: number, size: number, r: number, g: number, b: number, a: number): void {
    const f = this.gy(p), k = this.n(n); for (let i = 0; i < k; i++) { const t = (i + Math.random()) / k * 6.283, s = speed * rr(.6, 1.15), c = Math.cos(t), d = Math.sin(t); this.sp.add(T.SMOKE, p.x + c * .8, f + size * .35, p.z + d * .8, c * s, rr(.2, 1.2), d * s, rr(.8, 1.6), size * .5, size * 1.7, r, g, b, a, 2.6, -.1); }
  }
  chips(kind: number, p: V3, dir: V3, vel: V3, n: number, speed: number, spread: number, s0: number, s1: number, life: number, cols: readonly number[], shade = 1): void {
    const f = this.gy(p); for (let i = this.n(n); i > 0; i--) { tc.set(cols[Math.floor(Math.random() * cols.length)]); const s = speed * rr(.25, 1.2), k = shade * rr(.65, 1.15); this.ch.add(kind, p.x + sgn() * .3, p.y + sgn() * .25, p.z + sgn() * .3, vel.x + (dir.x + sgn() * spread) * s, vel.y + (dir.y + Math.random() * spread) * s, vel.z + (dir.z + sgn() * spread) * s, rr(s0, s1), tc.r * k, tc.g * k, tc.b * k, life * rr(.6, 1.2), f); }
  }
  /** Broken plastic: many small shards in the colours of the thing itself, no dust. */
  plastic(type: string, p: V3, dir: V3, vel: V3, pow: number, sz: number): void { const q = Math.sqrt(pow); this.chips(C.PLASTIC, p, dir, vel, 9 + 13 * pow, 4 + 4 * q, .85, .05 * sz, .12 * sz, 2.6, PLASTIC[type] ?? PLASTIC.cone, 1.1); }
  glassy(p: V3, vel: V3, n: number, pow: number): void {
    this.chips(C.GLASS, p, UP, vel, n * 1.25, 3 + pow * 3, .9, .035, .11, 2.6, [0xbfeaff, 0xe8fbff, 0x9fd8f0]);
    for (let i = this.n(n * .35); i > 0; i--) { const j = this.sp.add(T.STREAK, p.x + sgn() * .3, p.y + sgn() * .25, p.z + sgn() * .3, vel.x + sgn() * 6 * pow, vel.y + rr(1, 5) * pow, vel.z + sgn() * 6 * pow, rr(.25, .6), .008, .006, 1.1, 1.9, 2.5, 1, .8, 15); this.sp.streak(j, .018, this.gy(p)); }
    this.sp.add(T.SMOKE, p.x, p.y, p.z, vel.x * .4, .4, vel.z * .4, .5, .3, 1.1 * pow, .75, .9, 1, .16, 3, 0);
  }
  ring(p: V3, radius: number, life: number, col: number, k: number, dust = .5): void { tc.set(col); const y = this.gy(p); this.de.mark(D.RING, p.x, y, p.z, radius, life, tc.r * 3 * k, tc.g * 3 * k, tc.b * 3 * k, 1); dust *= 1 - smooth(.15, .5, this.wet()); if (dust > .03) this.de.mark(D.DUSTRING, p.x, y, p.z, radius * .85, life * 2.1, .55, .5, .5, dust); }

  /** White core, orange body, black smoke lit from inside, ring on the road, embers. radius = blast radius in metres. */
  explosion(p: V3, radius: number, power = 1): void {
    const R = clamp(radius, 2, 26), s = R / 9, q = Math.sqrt(s), gy = this.gy(p), y = Math.max(p.y, gy + .5), sp = this.sp; P.x = p.x; P.y = y; P.z = p.z; const near = y - gy < R * .6;
    const calm = .22 + .78 * clamp01((this.eye(p) - 5) / 26); /* a blast right in front of the lens must not blind */ sp.add(T.FLASH, p.x, y + .6 * s, p.z, 0, 0, 0, .13, R * .75 * (.55 + .45 * calm), R * 1.15 * (.55 + .45 * calm), 11 * calm, 8 * calm, 5 * calm, 1, 0, 0, .8); sp.add(T.FLASH, p.x, y + s, p.z, 0, 1, 0, .55, R * .8, R * 1.1, 1.5, .52, .11, .8, 0, 0, 0);
    this.light(P, 1.6 * s + .5, 0xffdca8, 10 * power * calm, R * 5.2, .20); this.light(P, 2.4 * s + .5, 0xff8a34, 7.5 * power * (.4 + .6 * clamp01((this.eye(p) - 6) / 16)), R * 4.2, 1.5); // the whole street flares up, walls too
    const ball = (n: number, v0: number, v1: number, u0: number, u1: number, t0: number, t1: number, a0: number, b0: number, b1: number, soot: number, k: number, drag: number, h0: number, h1: number, lift = 0): void => { for (let i = this.n(n); i > 0; i--) { const a = Math.random() * 6.283, v = rr(v0, v1) * s, c = Math.cos(a), d = Math.sin(a), o = .5 * s; sp.add(T.BALL, p.x + c * o * Math.random(), y + (lift + rr(-.1, .7)) * s, p.z + d * o * Math.random(), c * v, rr(u0, u1) * s, d * v, rr(t0, t1) * q, a0 * s, rr(b0, b1) * s, soot, soot * .9, soot * .96, k, drag, -1.2, rr(h0, h1)); } };
    ball(8, 1, 6, 2, 8, .55, .95, 1.4, 3.2, 4.4, .035, 1, 3.0, 1.5, 1.85, .4);        // white heart
    ball(18, 9, 25, 1, 13, 1.1, 2.2, .85, 2.1, 3.7, .04, .97, 3.5, 1.05, 1.45, .2);    // rolling body
    ball(6, 2, 6, 9, 15, 1.9, 3.0, 1.3, 3.2, 4.6, .045, .95, 1.7, .85, 1.12, 1);       // head that climbs
    if (near) ball(9, 17, 28, 0, 1.2, .4, .8, .5, 1.3, 1.9, .05, .85, 3.1, .95, 1.25, -.1); // fire that runs out over the ground
    ball(9, 1, 5, 3.5, 8, 3.2, 5.5, 1.5, 4.2, 6.2, .06, .82, 1.0, .34, .62, 1.4);      // black smoke, still burning inside
    this.sparks(P, UP, ZERO, 70 * q, 21 * q, .85, 1.25, 1.25); for (let i = this.n(34 * q); i > 0; i--) { const j = sp.add(T.STREAK, p.x + sgn() * R * .35, y + rr(0, R * .25), p.z + sgn() * R * .25, sgn() * 4, rr(3, 9), sgn() * 4, rr(1.4, 3), .036, .02, 6.5, 1.7, .22, 1, .9, 1.2); sp.streak(j, .03, gy); } // flying embers
    for (let i = this.n(Math.min(6, 2 + 3.4 * q)); i > 0; i--) { const a = Math.random() * 6.283, v = rr(8, 17) * q; this.comet(p.x, y + .6, p.z, Math.cos(a) * v, rr(9, 16) * q, Math.sin(a) * v, rr(.8, 1.25) * q); } // burning pieces that draw arcs
    this.chips(C.METAL, P, UP, ZERO, 16 * q, 14 * q, .9, .06, .2, 2.8, [0x5a5a66, 0x3a3338, 0x8a4a32]); this.chips(C.METAL, P, UP, ZERO, 6 * q, 10 * q, .9, .24, .46, 3.4, [0x4a4a55, 0x33303a, 0x6e5a50]); this.chips(C.RUBBLE, P, UP, ZERO, 10 * q, 11 * q, .9, .05, .14, 2.6, [0x4a444a, 0x2f2a30]);
    if (near) { this.ring(P, R * 1.35, .42, 0xffa860, 1.1 * power, .8); this.skirt(P, 16, 13 * s, 1.5 * s, .30, .26, .26, .42); this.de.mark(D.SCORCH, p.x, gy, p.z, R * .72, 45, 0, 0, 0, .95); if (this.wet() > .5) this.spray(P, 26 * q, 9 * q); }
    sp.add(T.RING, p.x, y + s, p.z, 0, 0, 0, .30, R * .25, R * 1.3, .55, .34, .20, .5);
  }
  private comets: { on: boolean; x: number; y: number; z: number; vx: number; vy: number; vz: number; k: number; acc: number; t: number }[] = Array.from({ length: 12 }, () => ({ on: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, k: 1, acc: 0, t: 0 }));
  private comet(x: number, y: number, z: number, vx: number, vy: number, vz: number, k: number): void { const c = this.comets.find((q) => !q.on); if (!c) return; c.on = true; c.x = x; c.y = y; c.z = z; c.vx = vx; c.vy = vy; c.vz = vz; c.k = k; c.acc = 0; c.t = 0; }
  /** Burning pieces in the air: each one pulls a tail of fire and smoke behind it and breaks up in sparks on the road. */
  update(dt: number): void {
    if (dt <= 0) return; for (const c of this.comets) {
      if (!c.on) continue; c.t += dt; c.vy -= 15 * dt; const d = Math.exp(-.35 * dt); c.vx *= d; c.vz *= d; const x0 = c.x, y0 = c.y, z0 = c.z; c.x += c.vx * dt; c.y += c.vy * dt; c.z += c.vz * dt;
      const f = c.vy < 0 ? this.g.world.groundY(c.x, c.z) : -1e9, hit = c.y < f + .1; c.acc += dt * 50 * detail(this.g);
      while (c.acc > 1) { c.acc--; const u = Math.random(), a = Math.min(1, c.t * 6), z = rr(.6, 1.35) * c.k, w = .16 * c.k; this.sp.add(T.BALL, x0 + (c.x - x0) * u + sgn() * w, y0 + (c.y - y0) * u + sgn() * w, z0 + (c.z - z0) * u + sgn() * w, c.vx * .12 + sgn() * .9, c.vy * .12 + rr(.1, 1.3), c.vz * .12 + sgn() * .9, rr(.3, 1.0), .24 * z, .62 * z, .06, .055, .06, .50 * a, 1.8, -.8, rr(.80, 1.2)); }
      const j = this.sp.add(T.FLASH, c.x, c.y, c.z, 0, 0, 0, 1, .34 * c.k, .34 * c.k, 4.2, 1.9, .5, .8, 0, 0, .3); this.sp.once(j, 0, .5);
      if (hit) { c.on = false; Q.x = c.x; Q.y = f + .1; Q.z = c.z; this.sparks(Q, UP, ZERO, 12 * c.k, 6, .9, .7); this.light(Q, .4, 0xff9a40, 1.8, 7, .22); } else if (c.t > 4) c.on = false;
    }
  }
  clear(): void { for (const c of this.comets) c.on = false; }
  /** Tons of steel or concrete meet the street: a wall of dust that rolls away over the ground, rubble thrown up, a slow cloud that hangs there. k = 0.7..1.75 */
  landing(p: V3, k: number): void {
    const sp = this.sp, gy = this.gy(p), y = Math.max(gy, p.y - 1), wet = this.wet(), dry = 1 - .45 * smooth(.45, .9, wet), n = this.n(30 * k), B = 1 + 1.15 * this.g.sky.night /* at night dust has to catch what little light there is, or nobody sees it */; P.x = p.x; P.y = y + .4; P.z = p.z;
    for (let i = 0; i < n; i++) { const t = (i + Math.random()) / n * 6.283, v = rr(10, 27) * k, c = Math.cos(t), d = Math.sin(t), g = rr(.36, .50) * B; sp.add(T.SMOKE, p.x + c * 1.5, y + rr(.3, 1.4), p.z + d * 1.5, c * v, rr(.4, 2.6), d * v, rr(1.7, 3.6), 1.1 * k, rr(3.6, 5.6) * k, g * 1.06, g * .96, g * .90, .74 * dry, 1.9, -.05); }
    for (let i = this.n(14 * k); i > 0; i--) { const g = rr(.30, .42) * B; sp.add(T.SMOKE, p.x + sgn() * 5 * k, y + rr(.4, 3) * k, p.z + sgn() * 5 * k, sgn() * 2, rr(1.2, 3.6), sgn() * 2, rr(3.6, 6.5), 2 * k, rr(4.6, 7) * k, g * 1.06, g * .97, g * .92, .60 * dry, .7, -.02); }
    for (let i = this.n(12 * k); i > 0; i--) { const g = rr(.34, .46) * B; sp.add(T.SMOKE, p.x + sgn() * 2, y + .4, p.z + sgn() * 2, sgn() * 5 * k, rr(8, 17) * k, sgn() * 5 * k, rr(1.2, 2.2), .7, rr(1.8, 3) * k, g, g * .93, g * .88, .8 * dry, 1.3, 7); }
    this.chips(C.RUBBLE, P, UP, ZERO, 26 * k, 15 * k, .8, .10, .40, 3.6, [0x8a8690, 0x5a5560, 0xa8a4ac, 0x6a5f58]); this.chips(C.METAL, P, UP, ZERO, 16 * k, 15 * k, .8, .12, .42, 3.4, [0x8a8a96, 0x5a5a66, 0xffb52e]);
    this.ring(P, 15 * k, .7, 0xffc890, .7, 1); this.sparks(P, UP, ZERO, 80, 17 * k, .9, 1.4, 1.2); this.light(P, 3, 0xffc27a, 9, 46 * k, .42); if (wet > .4) this.spray(P, 46, 12);
  }
  /** Water thrown up from a wet road. */
  spray(p: V3, n: number, speed: number, dir: V3 = UP, vel: V3 = ZERO, f = this.gy(p)): void {
    for (let i = this.n(n); i > 0; i--) { const a = Math.random() * 6.283, s = speed * rr(.3, 1.1), j = this.sp.add(T.DROP, p.x + Math.cos(a) * .3, f + .08, p.z + Math.sin(a) * .3, vel.x * .5 + Math.cos(a) * s * .6 + dir.x * s, rr(.5, 1) * s * .75, vel.z * .5 + Math.sin(a) * s * .6 + dir.z * s, rr(.35, .8), rr(.014, .034), .012, .9, .96, 1, .85, .5, 15); this.sp.streak(j, .03, f - .4); }
    for (let i = this.n(n * .22); i > 0; i--) this.sp.add(T.MIST, p.x + sgn() * .5, f + .3, p.z + sgn() * .5, vel.x * .4 + dir.x * speed * .3 + sgn() * speed * .3, speed * rr(.12, .3), vel.z * .4 + dir.z * speed * .3 + sgn() * speed * .3, rr(.4, .9), .35, 1.5, .8, .88, 1, .34, 2.4, 2);
  }

  burst(kind: FxKind, p: V3, o: BurstOpts = NONE): void {
    const pw = clamp(o.power ?? 1, .05, 4), dir = o.dir ?? UP, vel = o.vel ?? ZERO, sz = o.size ?? 1, q = Math.sqrt(pw), wet = this.wet();
    switch (kind) {
      case 'sparks': this.sparks(p, dir, vel, o.count ?? 12 + 46 * pw, 7 + 6 * q, .8, .55 + .25 * q, 1, o.color); this.sp.add(T.FLASH, p.x, p.y, p.z, 0, 0, 0, .09, .35 * q, .6 * q, 4.5, 2.4, .9, 1, 0, 0, 1); if (pw > .3) this.light(p, .4, o.color ?? 0xffa24a, 1.2 + 1.6 * pw, 6 + 3 * pw, .16); break;
      case 'metal': this.chips(C.METAL, p, dir, vel, o.count ?? 6 + 8 * pw, 5 + 4 * q, .8, .05 * sz, .16 * sz, 2.6, o.color !== undefined ? [o.color, 0x6a6a76] : [0x9a9aa8, 0x5a5a66, 0xc8ccd8]); this.sparks(p, dir, vel, 8 + 12 * pw, 8, .7, .5); break;
      case 'glass': this.glassy(p, vel, o.count ?? 14 + 26 * pw, q); break;
      case 'splinters': this.chips(C.SPLINTER, p, dir, vel, o.count ?? 10 + 16 * pw, 5 + 4 * q, .8, .07 * sz, .23 * sz, 2.4, o.color !== undefined ? [o.color] : [0xb98850, 0x8a5c34, 0xd8b078]); this.smoke(p, 2 + pw, .8, .8, .5, .42, .34, .22, vel, 1.4, .8); break;
      case 'chunks': this.chips(C.RUBBLE, p, dir, vel, o.count ?? 10 + 14 * pw, 5 + 4 * q, .8, .05 * sz, .17 * sz, 2.8, o.color !== undefined ? [o.color, 0x5a5560] : [0x8a8690, 0x5a5560, 0xa8a4ac]); this.smoke(p, 3 + 3 * pw, 1.1 * q, 1.1, .52, .48, .46, .34, vel, 1.8, .9); break;
      case 'leaves': this.chips(C.LEAF, p, UP, vel, o.count ?? 12 + 16 * pw, 6 + 3 * q, 1, .09 * sz, .17 * sz, 4.5, o.color !== undefined ? [o.color] : LEAF); break;
      case 'papers': this.chips(C.PAPER, p, UP, vel, o.count ?? 10 + 16 * pw, 6 + 4 * q, 1, .12 * sz, .24 * sz, 5.5, o.color !== undefined ? [o.color, 0xf4f7ff] : PAPER); break;
      case 'confetti': this.chips(C.CONFETTI, p, UP, vel, o.count ?? 26 + 30 * pw, 10 + 4 * q, .9, .06 * sz, .11 * sz, 4.5, CONF, 1.8); break;
      case 'fruit': this.chips(C.FRUIT, p, UP, vel, o.count ?? 12 + 14 * pw, 4 + 3 * q, .8, .08 * sz, .13 * sz, 4, o.color !== undefined ? [o.color] : FRUIT); break;
      case 'dust': tc.set(o.color ?? 0xb8a898); this.smoke(p, o.count ?? 4 + 5 * pw, 1.1 * q * sz, 1.2, tc.r, tc.g, tc.b, .36, vel, 1.6 * q, .7); break;
      case 'smoke': tc.set(o.color ?? 0x8a8890); this.smoke(p, o.count ?? 5 + 5 * pw, 1.4 * q * sz, 2.2, tc.r, tc.g, tc.b, .5, vel, 1.1 * q, 1.7); break;
      case 'skidsmoke': tc.set(o.color ?? 0xd8d8e4); this.smoke(p, o.count ?? 3 + 3 * pw, .9 * q * sz, 1.3, tc.r, tc.g, tc.b, .34, vel, .8, .6); break;
      case 'fire': for (let i = this.n(o.count ?? 5 + 6 * pw); i > 0; i--) this.sp.add(T.BALL, p.x + sgn() * .4 * sz, p.y + rr(0, .4), p.z + sgn() * .4 * sz, vel.x * .5 + sgn() * 1.6, rr(1.5, 4.5) * q, vel.z * .5 + sgn() * 1.6, rr(.5, 1.0), .35 * sz * q, 1.0 * sz * q, .05, .045, .05, .9, 2, -2, rr(.9, 1.3)); this.sparks(p, UP, vel, 6 * pw, 5, .6, .9); this.light(p, .8, 0xff8a34, 2 + pw * 1.6, 9 + 3 * pw, .45); break;
      case 'water': case 'splash': { const top = kind === 'splash' ? Math.max(p.y - .1, this.gy(p)) : this.gy(p); /* a splash belongs on the water, not on the sea bed */ this.spray(p, o.count ?? 14 + 22 * pw, 4 + 4 * q, dir === UP ? UP : dir, vel, top);
        if (kind === 'splash' && pw > 1.3) { /* something heavy: a crown of white water that stands up and falls back */ for (let i = this.n(20 * q); i > 0; i--) { const a = Math.random() * 6.283, s = (4.5 + 2.6 * q) * rr(.6, 1.15), c = Math.cos(a), e = Math.sin(a); this.sp.add(T.MIST, p.x + c * .9, top + .3, p.z + e * .9, vel.x * .45 + c * s * .6, s * rr(.9, 1.7), vel.z * .45 + e * s * .6, rr(.7, 1.35), .55 * q, 2.3 * q, 1.9, 2, 2.1, .7, 1.4, 10); } for (let i = this.n(34 * q); i > 0; i--) { const a = Math.random() * 6.283, s = (6 + 3 * q) * rr(.5, 1.2), j = this.sp.add(T.DROP, p.x + Math.cos(a), top + .2, p.z + Math.sin(a), vel.x * .5 + Math.cos(a) * s * .5, s * rr(.7, 1.5), vel.z * .5 + Math.sin(a) * s * .5, rr(.7, 1.4), rr(.035, .08), .035, 1.2, 1.3, 1.4, .9, .5, 15); this.sp.streak(j, .04, top - .4); } this.de.mark(D.RIPPLE, p.x, top, p.z, 5 * q, 1.1, 0, 0, 0, .9); } this.de.mark(D.RIPPLE, p.x, top, p.z, 1.6 * q * sz, .5, 0, 0, 0, .8 * clamp01(wet * 1.4 + .3)); break; }
      case 'boostflame': tc.set(o.color ?? 0x29e0ff); this.sp.add(T.FLASH, p.x, p.y, p.z, vel.x, vel.y, vel.z, .16, .5 * q, 1.5 * q, tc.r * 4, tc.g * 4, tc.b * 4, 1, 0, 0, 1); this.sparks(p, dir, vel, 10 * pw, 9, .35, .4, .8, o.color ?? 0x29e0ff); this.light(p, .3, o.color ?? 0x29e0ff, 2.6 * q, 8, .25); break;
      case 'shockwave': { const R = 9 * pw * sz, col = o.color ?? 0x29e0ff; tc.set(col); this.ring(p, R, .5, col, 1.4, .7); this.sp.add(T.RING, p.x, p.y + .8, p.z, 0, 0, 0, .4, R * .2, R * 1.05, tc.r * 1.6, tc.g * 1.6, tc.b * 1.6, 1); this.skirt(p, 18, R * 1.3, 1.3 * q, .4, .38, .42, .36); this.light(p, 1.2, col, 3.4, R * 2, .35); if (wet > .4) this.spray(p, 30, 8); break; }
      case 'explosion': this.explosion(p, 8 * pw * sz, Math.min(1.4, q)); break;
    }
  }
}
const L: V3 = { x: 0, y: 0, z: 0 }, P: V3 = { x: 0, y: 0, z: 0 }, Q: V3 = { x: 0, y: 0, z: 0 };
