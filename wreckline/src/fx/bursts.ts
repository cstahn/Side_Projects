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
const PLASTIC: Record<string, readonly number[]> = { cone: [0xff6a1e, 0xff8f3c, 0xff5a2a, 0xf4f0ea], barrier: [0xff5a10, 0xff7a3a, 0xf6f3ea], tyre_stack: [0x24242c, 0x1a1a20, 0x33323c], portable_toilet: [0x2a7fff, 0x5fa0ff, 0xe8eef8], swan: [0xffffff, 0xffd9ec, 0xff9ccb], pipe_stack: [0xff7a1c, 0x14a59b, 0xffc21a] }, PAPER = [0xefeee8, 0xe4dac2, 0xd6dadd], LEAF = [0x4c6b2c, 0x5f7a34, 0x3c5a2a, 0x7c6a34, 0x6d5230], CONF = [0xc4485a, 0x4a86a6, 0xd9a83e, 0x6f9650, 0xefeae0, 0xcf7440], FRUIT = [0xff6a1e, 0xffc62e, 0xe0342e, 0x8fd13a];

export class Bursts {
  constructor(private g: Game, readonly sp: Sprites, readonly ch: Chips, readonly de: Decals, private wet: () => number) {}
  private eye(p: V3): number { const c = this.g.gfx.camera.position; return Math.hypot(p.x - c.x, p.y - c.y, p.z - c.z); }
  private gy(p: V3): number { return this.g.world.groundY(p.x, p.z); }
  private n(x: number): number { const k = x * detail(this.g), f = Math.floor(k); return f + (Math.random() < k - f ? 1 : 0); }
  /** Short light on the road. */
  light(p: V3, up: number, col: number, k: number, r: number, s: number): void { L.x = p.x; L.y = p.y + up; L.z = p.z; const n = this.g.sky.night; this.g.gfx.light(L, col, k * (.28 + .72 * n), r * (.62 + .38 * n), s); /* the sun outshines a fire: by day its light is weak and stays close */ }

  /** Orange streaks that bounce. dir = main direction (unit), vel = speed they inherit. */
  sparks(p: V3, dir: V3, vel: V3, n: number, speed: number, spread: number, life: number, hot = 1, col?: number): void {
    if (dir.y > .99) dir = FAN; const f = this.gy(p); let r = 5.4, g = 1.75, b = .34; if (col !== undefined) { tc.set(col); r = tc.r * 5; g = tc.g * 5; b = tc.b * 5; }
    n *= 1.35 * clamp(1 - (this.sp.live / this.sp.cap - .55) * 2, .25, 1); // in a big pile-up fire and smoke go first
    for (let i = this.n(n); i > 0; i--) {
      const q = Math.random(), s = speed * (.25 + q * q * 1.15), k = rr(.6, 1.25) * hot, warm = col === undefined ? rr(.62, 1.15) : 1;
      const j = this.sp.add(T.STREAK, p.x + sgn() * .12, p.y + sgn() * .1, p.z + sgn() * .12, vel.x + (dir.x + sgn() * spread) * s, vel.y + (dir.y + Math.abs(sgn()) * spread * .9) * s, vel.z + (dir.z + sgn() * spread) * s, life * rr(.35, 1.25), rr(.0035, .0085), .0025, r * k * 1.7, g * k * warm * 1.7, b * k * warm * warm * 1.7, 1, .45, 13);
      this.sp.streak(j, rr(.020, .036), f);
    }
  }
  smoke(p: V3, n: number, size: number, life: number, r: number, g: number, b: number, a: number, vel: V3, spread: number, rise: number): void {
    for (let i = this.n(n); i > 0; i--) { const s = size * rr(.7, 1.3); this.sp.add(T.SMOKE, p.x + sgn() * spread * .3, p.y + rr(0, spread * .25), p.z + sgn() * spread * .3, vel.x * .35 + sgn() * spread, vel.y * .2 + rise * rr(.5, 1.4), vel.z * .35 + sgn() * spread, life * rr(.8, 1.5), s * .50, s * 1.65, r, g, b, Math.min(.95, a * rr(1.1, 1.6)), 1.9, -.25); }
  }
  /** Low skirt of dust running outwards over the ground. */
  skirt(p: V3, n: number, speed: number, size: number, r: number, g: number, b: number, a: number): void {
    const f = this.gy(p), k = this.n(n); for (let i = 0; i < k; i++) { const t = (i + Math.random()) / k * 6.283, s = speed * rr(.6, 1.15), c = Math.cos(t), d = Math.sin(t); this.sp.add(T.SMOKE, p.x + c * .8, f + size * .35, p.z + d * .8, c * s, rr(.2, 1.0), d * s, rr(1.0, 2.1), size * .6, size * 1.9, r, g, b, Math.min(.9, a * 1.5), 2.4, -.05); }
  }
  chips(kind: number, p: V3, dir: V3, vel: V3, n: number, speed: number, spread: number, s0: number, s1: number, life: number, cols: readonly number[], shade = 1): void {
    const f = this.gy(p); for (let i = this.n(n); i > 0; i--) { tc.set(cols[Math.floor(Math.random() * cols.length)]); const s = speed * rr(.25, 1.2), k = shade * rr(.65, 1.15); this.ch.add(kind, p.x + sgn() * .3, p.y + sgn() * .25, p.z + sgn() * .3, vel.x + (dir.x + sgn() * spread) * s, vel.y + (dir.y + Math.random() * spread) * s, vel.z + (dir.z + sgn() * spread) * s, rr(s0, s1), tc.r * k, tc.g * k, tc.b * k, life * rr(.6, 1.2), f); }
  }
  /** Broken plastic: many small shards in the colours of the thing itself, no dust. */
  plastic(type: string, p: V3, dir: V3, vel: V3, pow: number, sz: number): void { const q = Math.sqrt(pow); this.chips(C.PLASTIC, p, dir, vel, 9 + 13 * pow, 4 + 4 * q, .85, .05 * sz, .12 * sz, 2.6, PLASTIC[type] ?? PLASTIC.cone, 1.1); }
  /** Torn cloth: strips in the colour of the thing itself, a few threads of dust. */
  cloth(p: V3, vel: V3, pow: number, sz: number, col: number): void { this.chips(C.CLOTH, p, UP, vel, 10 + 12 * pow, 4 + 2.4 * Math.sqrt(pow), .9, .07 * sz, .17 * sz, 4.2, [col, col, 0xe2dccc], 1); this.smoke(p, 1 + pow, .7, .8, .52, .49, .44, .14, vel, 1.2, .6); }
  glassy(p: V3, vel: V3, n: number, pow: number): void {
    this.chips(C.GLASS, p, UP, vel, n * 1.9, 2.4 + pow * 3, .9, .007, .017, 3.4, [0xd6ece6, 0xe8f4f0, 0xc4ddd6]);
    for (let i = this.n(n * .35); i > 0; i--) { const j = this.sp.add(T.STREAK, p.x + sgn() * .3, p.y + sgn() * .25, p.z + sgn() * .3, vel.x + sgn() * 6 * pow, vel.y + rr(1, 5) * pow, vel.z + sgn() * 6 * pow, rr(.25, .6), .004, .003, 1.5, 1.7, 1.8, .8, .8, 15); this.sp.streak(j, .012, this.gy(p)); }
    this.sp.add(T.SMOKE, p.x, p.y, p.z, vel.x * .4, .4, vel.z * .4, .7, .4, 1.2 * pow, .82, .85, .86, .14, 3, .3);
  }
  /** The pressure wave of a blow: dust that jumps off the road. col > 0 = with a sweep of light, for things that have to be read at a glance (a banked chain, a power-up). */
  ring(p: V3, radius: number, life: number, col: number, k: number, dust = .5): void { const y = this.gy(p); if (col) { tc.set(col); this.de.mark(D.RING, p.x, y, p.z, radius, life, tc.r * 1.6 * k, tc.g * 1.6 * k, tc.b * 1.6 * k, 1); } dust *= 1 - smooth(.15, .5, this.wet()); if (dust > .03) this.de.mark(D.DUSTRING, p.x, y, p.z, radius * .85, life * 2.6, .50, .47, .44, dust); }

  /** A white flash, a ball of burning petrol that runs out over the road, glows from its folds while its skin turns to soot, climbs and goes black from the outside in. Three sizes that cannot be mistaken for each other:
   *  one or two great pictures, a handful of lumps a third as large, and many small tongues that tear off at the edge. Then dust that jumps off the ground, embers, burning pieces with a thin trail. radius = blast radius in metres. */
  explosion(p: V3, radius: number, power = 1): void {
    const R = clamp(radius, 2, 26), s = R / 9, q = Math.sqrt(s), gy = this.gy(p), y = Math.max(p.y, gy + .5), sp = this.sp, eye = this.eye(p); P.x = p.x; P.y = y; P.z = p.z; const near = y - gy < R * .6;
    const calm = .22 + .78 * clamp01((eye - 5) / 26); /* a blast right in front of the lens must not blind */ sp.add(T.FLASH, p.x, y + .9 * s, p.z, 0, 0, 0, .13, R * .62 * (.55 + .45 * calm), R * .95 * (.55 + .45 * calm), 12 * calm, 9.6 * calm, 6 * calm, 1, 0, 0, .8);
    sp.add(T.FLASH, p.x, y + 1.5 * s, p.z, 0, 1.6, 0, .62, R * .55, R * .78, 3.6 * calm, 2.5 * calm, .55 * calm, .9, 0, 0, 0); // the white-hot heart: it shines through everything for .4 s and closes the gaps between the lumps
    this.light(P, 1.6 * s + .5, 0xffe2ae, 8 * power * calm, R * 3.6, .22); this.light(P, 2.2 * s + .5, 0xffb254, 3.6 * power * (.4 + .6 * clamp01((eye - 6) / 16)), R * 2.9, 1.15);
    const ball = (n: number, out: number, v0: number, v1: number, u0: number, u1: number, t0: number, t1: number, a0: number, b0: number, b1: number, soot: number, k: number, drag: number, h0: number, h1: number, lift: number): void => { for (let i = this.n(n), a = Math.random() * 6.283; i > 0; i--) { a += 6.283 / Math.max(1, n) * rr(.7, 1.3); const v = rr(v0, v1) * s, c = Math.cos(a), d = Math.sin(a), o = out * s * rr(.4, 1); sp.add(T.BALL, p.x + c * o, y + (lift + rr(-.2, .5)) * s, p.z + d * o, c * v, rr(u0, u1) * s, d * v, rr(t0, t1) * q, a0 * s, rr(b0, b1) * s, soot, soot * .95, soot * .92, k, drag, -.9, rr(h0, h1)); } };
    if (near) { // the great picture, and a smaller one behind it at its own pace: together they are deep
      const H = Math.min(R, Math.max(3, eye * .42)), m = R / H; /* close to the lens one big picture would have to step aside: then several smaller ones stand side by side */ for (let i = 0, k = m > 1.12 ? 4 : 2, a = Math.random() * 6.283; i < k; i++) { a += 2.4; const d = i ? (m > 1.12 ? H * .75 : 3.2 * s) : 0, z = i ? rr(.52, .66) : 1; sp.add(T.BLAST, p.x + Math.cos(a) * d, gy - .1, p.z + Math.sin(a) * d, 0, 0, 0, (i ? rr(2.2, 2.7) : 3.4) * q, H * z * .60, H * z, .040, .038, .037, 1, 0, 0, rr(1.25, 1.45)); }
      ball(3, 1.2, 9, 15, 0, 2, 1.6, 2.2, .7, 1.8, 2.4, .045, .95, 3.0, 1.1, 1.4, .1); // what runs out over the ground
    } else ball(3, .8, 1, 4, 1, 5, 1.7, 2.5, 2.8, 4.6, 5.6, .042, 1, 2.2, 1.25, 1.45, .3);
    ball(3, 1.2, 4, 9, 6, 13, 1.8, 2.6, 1.0, 2.2, 3.2, .042, 1, 2.4, 1.1, 1.4, 1.2); // lumps that are thrown up: they go black together with the great picture, not in front of it while it still glows
    ball(10, 1.9, 9, 21, 3, 17, .38, .85, .32, .55, 1.15, .045, .95, 3.4, 2.05, 2.4, .8); // tongues that tear off: they are gone in half a second
    ball(4, 1.0, 1, 3, 3.4, 5.6, 3.6, 6.0, 1.7, 4.0, 6.4, .034, .86, .8, .26, .50, 3.6); // black smoke that climbs on, a little fire still inside
    this.sparks(P, UP, ZERO, 60 * q, 21 * q, .85, 1.25, 1.25); for (let i = this.n(34 * q); i > 0; i--) { const j = sp.add(T.STREAK, p.x + sgn() * R * .35, y + rr(0, R * .25), p.z + sgn() * R * .25, sgn() * 4, rr(3, 10), sgn() * 4, rr(1.4, 3.2), rr(.006, .014), .006, 8, 2.9, .4, 1, .9, 1.2); sp.streak(j, .024, gy); } // embers that drift
    for (let i = this.n(Math.min(5, 2 + 2.6 * q)); i > 0; i--) { const a = Math.random() * 6.283, v = rr(8, 17) * q; this.comet(p.x, y + .6, p.z, Math.cos(a) * v, rr(9, 16) * q, Math.sin(a) * v, rr(.8, 1.25) * q); } // burning pieces that draw arcs
    this.chips(C.METAL, P, UP, ZERO, 16 * q, 14 * q, .9, .05, .16, 2.8, [0x4a4a4e, 0x2a2826, 0x5a3a2c]); this.chips(C.METAL, P, UP, ZERO, 5 * q, 10 * q, .9, .18, .34, 3.4, [0x3c3c40, 0x26242a, 0x5a4a40]); this.chips(C.RUBBLE, P, UP, ZERO, 10 * q, 11 * q, .9, .05, .14, 2.6, [0x4a4744, 0x2c2a28]);
    if (near) { this.ring(P, R * 1.25, .42, 0, 1, .7); this.skirt(P, 10, 13 * s, 1.5 * s, .30, .285, .265, .32); this.de.mark(D.SCORCH, p.x, gy, p.z, R * .72, 45, 0, 0, 0, .95); if (this.wet() > .5) this.spray(P, 26 * q, 9 * q); }
  }
  private comets: { on: boolean; x: number; y: number; z: number; vx: number; vy: number; vz: number; k: number; acc: number; t: number }[] = Array.from({ length: 12 }, () => ({ on: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, k: 1, acc: 0, t: 0 }));
  private comet(x: number, y: number, z: number, vx: number, vy: number, vz: number, k: number): void { const c = this.comets.find((q) => !q.on); if (!c) return; c.on = true; c.x = x; c.y = y; c.z = z; c.vx = vx; c.vy = vy; c.vz = vz; c.k = k; c.acc = 0; c.t = 0; }
  /** Burning pieces in the air: a bright head, a short tongue of fire behind it, and a thin black thread of smoke that hangs in the air and slowly comes undone. */
  update(dt: number): void {
    if (dt <= 0) return; for (const c of this.comets) {
      if (!c.on) continue; c.t += dt; c.vy -= 15 * dt; const d = Math.exp(-.35 * dt); c.vx *= d; c.vz *= d; const x0 = c.x, y0 = c.y, z0 = c.z; c.x += c.vx * dt; c.y += c.vy * dt; c.z += c.vz * dt;
      const f = c.vy < 0 ? this.g.world.groundY(c.x, c.z) : -1e9, hit = c.y < f + .1, v = Math.hypot(c.vx, c.vy, c.vz) || 1, sp = this.sp, left = clamp01(1.25 - c.t * .42) * clamp01((this.eye(c) - 2.5) / 9) /* one that comes at the lens is no lamp in your face */, ux = c.vx / v, uy = c.vy / v, uz = c.vz / v;
      c.acc += dt * v / (.62 * c.k); while (c.acc > 1) { // pieces of thread, each as long as the way between two of them and a half: no beads
        c.acc--; const u = Math.random() * .3 + .35, h = .56 * c.k, i = sp.add(T.SMOKE, x0 + (c.x - x0) * u - ux * h, y0 + (c.y - y0) * u - uy * h, z0 + (c.z - z0) * u - uz * h, sgn() * .25, rr(.1, .6), sgn() * .25, rr(.9, 1.7) * (.5 + .5 * left), .085 * c.k, rr(.26, .40) * c.k, .075, .072, .070, .62 * left * Math.min(1, c.t * 7), 1.2, -.3); sp.axis(i, ux * h, uy * h, uz * h); }
      const w = (.10 + .05 * Math.random()) * c.k * (.5 + .5 * left), l = clamp(v * .032, .18, .75) * c.k * left, i = sp.add(T.JET, c.x - ux * l, c.y - uy * l, c.z - uz * l, 0, 0, 0, 1, w * 1.6, w, 3.4, 1.35, .16, .85 * left); sp.axis(i, -ux * l, -uy * l, -uz * l); sp.once(i, .3, c.k % 1); const j = sp.add(T.FLASH, c.x, c.y, c.z, 0, 0, 0, 1, .17 * c.k, .17 * c.k, 6 * left, 3.4 * left, .9 * left, .9, 0, 0, .3); sp.once(j, 0, .5);
      if (hit) { c.on = false; Q.x = c.x; Q.y = f + .1; Q.z = c.z; this.sparks(Q, UP, ZERO, 12 * c.k, 6, .9, .7); this.light(Q, .4, 0xffb060, 1.6, 5, .2); } else if (c.t > 4) c.on = false;
    }
  }
  clear(): void { for (const c of this.comets) c.on = false; }
  /** Tons of steel or concrete meet the street: a wall of dust that rolls away over the ground, rubble thrown up, a slow cloud that hangs there. k = 0.7..1.75 */
  landing(p: V3, k: number): void {
    const sp = this.sp, gy = this.gy(p), y = Math.max(gy, p.y - 1), wet = this.wet(), dry = 1 - .45 * smooth(.45, .9, wet), n = this.n(22 * k), B = 1 + .45 * this.g.sky.night /* at night dust has to catch what little light there is, or nobody sees it */; P.x = p.x; P.y = y + .4; P.z = p.z;
    for (let i = 0; i < n; i++) { const t = (i + Math.random()) / n * 6.283, v = rr(10, 27) * k, c = Math.cos(t), d = Math.sin(t), g = rr(.36, .50) * B; sp.add(T.SMOKE, p.x + c * 1.5, y + rr(.3, 1.4), p.z + d * 1.5, c * v, rr(.4, 2.6), d * v, rr(2.2, 4.2), 1.3 * k, rr(3.8, 6.0) * k, g * 1.05, g * .97, g * .89, .92 * dry, 1.9, -.05); }
    for (let i = this.n(9 * k); i > 0; i--) { const g = rr(.30, .42) * B; sp.add(T.SMOKE, p.x + sgn() * 5 * k, y + rr(.4, 3) * k, p.z + sgn() * 5 * k, sgn() * 2, rr(1.2, 3.6), sgn() * 2, rr(4.2, 7), 2.2 * k, rr(5, 7.4) * k, g * 1.05, g * .97, g * .90, .80 * dry, .7, -.02); }
    for (let i = this.n(12 * k); i > 0; i--) { const g = rr(.34, .46) * B; sp.add(T.SMOKE, p.x + sgn() * 2, y + .4, p.z + sgn() * 2, sgn() * 5 * k, rr(8, 17) * k, sgn() * 5 * k, rr(1.2, 2.2), .7, rr(1.8, 3) * k, g, g * .93, g * .88, .8 * dry, 1.3, 7); }
    this.chips(C.RUBBLE, P, UP, ZERO, 30 * k, 15 * k, .8, .05, .30, 3.6, [0x8a8680, 0x5e5a55, 0xa29e97, 0x6a5f55]); this.chips(C.METAL, P, UP, ZERO, 16 * k, 15 * k, .8, .12, .42, 3.4, [0x8a8a8e, 0x5a5a5e, 0xc8901e]);
    this.ring(P, 15 * k, .7, 0, 1, 1); this.sparks(P, UP, ZERO, 80, 17 * k, .9, 1.4, 1.2); this.light(P, 3, 0xffd09a, 6.5, 46 * k, .42); if (wet > .4) this.spray(P, 46, 12);
  }
  /** Water thrown up from a wet road. */
  spray(p: V3, n: number, speed: number, dir: V3 = UP, vel: V3 = ZERO, f = this.gy(p)): void {
    for (let i = this.n(n); i > 0; i--) { const a = Math.random() * 6.283, s = speed * rr(.3, 1.1), j = this.sp.add(T.DROP, p.x + Math.cos(a) * .3, f + .08, p.z + Math.sin(a) * .3, vel.x * .5 + Math.cos(a) * s * .6 + dir.x * s, rr(.5, 1) * s * .75, vel.z * .5 + Math.sin(a) * s * .6 + dir.z * s, rr(.35, .8), rr(.006, .017), .006, .95, .98, 1, .85, .5, 13); this.sp.streak(j, .024, f - .4); }
    for (let i = this.n(n * .22); i > 0; i--) this.sp.add(T.MIST, p.x + sgn() * .5, f + .3, p.z + sgn() * .5, vel.x * .4 + dir.x * speed * .3 + sgn() * speed * .3, speed * rr(.12, .3), vel.z * .4 + dir.z * speed * .3 + sgn() * speed * .3, rr(.5, 1.1), .4, 1.7, .86, .9, .92, .42, 2.4, 1.6);
  }
  /** A crown of water thrown up from the road or the sea, w = half its width when it is widest. */
  crown(x: number, y: number, z: number, w: number, life: number, a = .95): void { this.sp.add(T.SPLASH, x, y, z, 0, 0, 0, life, w * .96, w, .86, .89, .90, a); }

  burst(kind: FxKind, p: V3, o: BurstOpts = NONE): void {
    const pw = clamp(o.power ?? 1, .05, 4), dir = o.dir ?? UP, vel = o.vel ?? ZERO, sz = o.size ?? 1, q = Math.sqrt(pw), wet = this.wet();
    switch (kind) {
      case 'sparks': this.sparks(p, dir, vel, o.count ?? 12 + 46 * pw, 7 + 6 * q, .8, .55 + .25 * q, 1, o.color); this.sp.add(T.FLASH, p.x, p.y, p.z, 0, 0, 0, .08, .22 * q, .42 * q, 5, 3.2, 1.5, 1, 0, 0, 1); if (pw > .3) this.light(p, .4, o.color ?? 0xffa24a, 1.2 + 1.6 * pw, 6 + 3 * pw, .16); break;
      case 'metal': this.chips(C.METAL, p, dir, vel, o.count ?? 6 + 8 * pw, 5 + 4 * q, .8, .05 * sz, .16 * sz, 2.6, o.color !== undefined ? [o.color, 0x6a6a6e] : [0x9a9a9e, 0x5a5a5e, 0xc4c6ca]); this.sparks(p, dir, vel, 8 + 12 * pw, 8, .7, .5); break;
      case 'glass': this.glassy(p, vel, o.count ?? 14 + 26 * pw, q); break;
      case 'splinters': this.chips(C.SPLINTER, p, dir, vel, o.count ?? 10 + 16 * pw, 5 + 4 * q, .8, .07 * sz, .23 * sz, 2.4, o.color !== undefined ? [o.color] : [0xa98a62, 0x7a5c3e, 0xc8ac80]); this.smoke(p, 2 + pw, .8, .9, .46, .40, .33, .20, vel, 1.4, .8); break;
      case 'chunks': this.chips(C.RUBBLE, p, dir, vel, o.count ?? 10 + 14 * pw, 5 + 4 * q, .8, .025 * sz, .11 * sz, 2.8, o.color !== undefined ? [o.color, 0x5e5a55] : [0x8a8680, 0x5e5a55, 0xa29e97]); this.smoke(p, 3 + 3 * pw, 1.1 * q, 1.3, .40, .375, .34, .26, vel, 1.8, .9); break;
      case 'leaves': this.chips(C.LEAF, p, UP, vel, (o.count ?? 12 + 16 * pw) * 1.5, 5 + 2.6 * q, 1, .034 * sz, .070 * sz, 4.5, o.color !== undefined ? [o.color] : LEAF); break;
      case 'papers': this.chips(C.PAPER, p, UP, vel, o.count ?? 10 + 16 * pw, 6 + 4 * q, 1, .07 * sz, .14 * sz, 5.5, o.color !== undefined ? [o.color, 0xefeee8] : PAPER); break;
      case 'confetti': this.chips(C.CONFETTI, p, UP, vel, o.count ?? 26 + 30 * pw, 9 + 3 * q, .9, .032 * sz, .06 * sz, 4, CONF, 1.1); break;
      case 'fruit': this.chips(C.FRUIT, p, UP, vel, o.count ?? 12 + 14 * pw, 4 + 3 * q, .8, .08 * sz, .13 * sz, 4, o.color !== undefined ? [o.color] : FRUIT); break;
      case 'dust': tc.set(o.color ?? 0xb8a898); this.smoke(p, o.count ?? 4 + 5 * pw, 1.1 * q * sz, 1.2, tc.r, tc.g, tc.b, .36, vel, 1.6 * q, .7); break;
      case 'smoke': tc.set(o.color ?? 0x8a8890); this.smoke(p, o.count ?? 5 + 5 * pw, 1.4 * q * sz, 2.2, tc.r, tc.g, tc.b, .5, vel, 1.1 * q, 1.7); break;
      case 'skidsmoke': tc.set(o.color ?? 0xd8d8e4); this.smoke(p, o.count ?? 3 + 3 * pw, .9 * q * sz, 1.3, tc.r, tc.g, tc.b, .34, vel, .8, .6); break;
      case 'fire': for (let i = this.n(o.count ?? 3 + 4 * pw); i > 0; i--) this.sp.add(T.BALL, p.x + sgn() * .4 * sz, p.y + rr(0, .4), p.z + sgn() * .4 * sz, vel.x * .5 + sgn() * 1.6, rr(1.5, 4.5) * q, vel.z * .5 + sgn() * 1.6, rr(.7, 1.4), .5 * sz * q, 1.35 * sz * q, .065, .06, .056, .95, 2, -1.6, rr(.95, 1.3)); this.sparks(p, UP, vel, 6 * pw, 5, .6, .9); this.light(p, .8, 0xffb060, 1.6 + pw * 1.3, 7 + 2.5 * pw, .4); break;
      case 'water': case 'splash': { const top = kind === 'splash' ? Math.max(p.y - .1, this.gy(p)) : this.gy(p); /* a splash belongs on the water, not on the sea bed */ this.spray(p, o.count ?? 14 + 22 * pw, 4 + 4 * q, dir === UP ? UP : dir, vel, top);
        if (kind === 'splash' && pw > 1.3) { /* something heavy: a crown of white water that stands up and falls back */ for (let i = this.n(11 * q); i > 0; i--) { const a = Math.random() * 6.283, s = (4.5 + 2.6 * q) * rr(.6, 1.15), c = Math.cos(a), e = Math.sin(a); this.sp.add(T.MIST, p.x + c * .9, top + .3, p.z + e * .9, vel.x * .45 + c * s * .6, s * rr(.9, 1.7), vel.z * .45 + e * s * .6, rr(.8, 1.5), .7 * q, 2.6 * q, .88, .91, .93, .75, 1.4, 9); } for (let i = this.n(34 * q); i > 0; i--) { const a = Math.random() * 6.283, s = (6 + 3 * q) * rr(.5, 1.2), j = this.sp.add(T.DROP, p.x + Math.cos(a), top + .2, p.z + Math.sin(a), vel.x * .5 + Math.cos(a) * s * .5, s * rr(.7, 1.5), vel.z * .5 + Math.sin(a) * s * .5, rr(.7, 1.4), rr(.012, .035), .012, 1, 1, 1, .9, .5, 13); this.sp.streak(j, .03, top - .4); } this.crown(p.x, top - .15, p.z, 3.2 * q, .95 * Math.sqrt(q)); this.crown(p.x + sgn() * .6, top - .15, p.z + sgn() * .6, 2.3 * q, 1.15 * Math.sqrt(q), .8); this.de.mark(D.RIPPLE, p.x, top, p.z, 5 * q, 1.1, 0, 0, 0, .9); } else this.crown(p.x, top - .05, p.z, clamp(1.1 * q * sz, .5, 2.4), .7, .85); this.de.mark(D.RIPPLE, p.x, top, p.z, 1.6 * q * sz, .5, 0, 0, 0, .8 * clamp01(wet * 1.4 + .3)); break; }
      case 'boostflame': tc.set(o.color ?? 0xd6deff); this.sp.add(T.FLASH, p.x, p.y, p.z, vel.x, vel.y, vel.z, .12, .26 * q, .62 * q, tc.r * 1.6 + 1.2, tc.g * 1.6 + 1.1, tc.b * 1.6 + 1, .9, 0, 0, .8); this.sparks(p, dir, vel, 3 * pw, 5, .3, .25, .7); this.light(p, .3, o.color ?? 0xdce4ff, .8 * q, 4, .18); break;
      case 'shockwave': { const R = 9 * pw * sz, col = o.color ?? 0xffe8cc; tc.set(col); this.ring(p, R, .5, col, .45, .9); this.sp.add(T.RING, p.x, p.y + .8, p.z, 0, 0, 0, .4, R * .2, R * 1.05, tc.r * .8, tc.g * .8, tc.b * .8, 1); this.skirt(p, 14, R * 1.3, 1.4 * q, .42, .39, .35, .34); this.light(p, 1.2, col, 1.8, R * 1.3, .3); if (wet > .4) this.spray(p, 30, 8); break; }
      case 'explosion': this.explosion(p, 8 * pw * sz, Math.min(1.4, q)); break;
    }
  }
}
const L: V3 = { x: 0, y: 0, z: 0 }, P: V3 = { x: 0, y: 0, z: 0 }, Q: V3 = { x: 0, y: 0, z: 0 };
