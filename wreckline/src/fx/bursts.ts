/** Recipes: what each kind of hit throws into the air. Sizes in metres, speeds in m/s, colours linear light. */
import * as THREE from 'three';
import type { Game } from '../core/contracts';
import type { LightHandle } from '../core/contracts';
import type { BlastSize, FxKind, HarmKind, V3 } from '../core/types';
import { clamp, clamp01, smooth } from '../core/math';
import { C, type Chips } from './chips';
import { D, type Decals } from './decals';
import { T, type Sprites } from './sprites';
import { detail, flashBudget, rich, rr, seaAt, sgn, sizeOf, sparkle } from './shared';

export interface BurstOpts { dir?: V3; vel?: V3; power?: number; color?: number; count?: number; size?: number }
/** More about a blast than its place and radius. white = has already been asked for; paint = of the car that goes up. */
export interface BlastOpts { size?: BlastSize; kind?: HarmKind; chain?: number; white?: boolean; paint?: number }
interface Later { on: boolean; what: 'second' | 'bolt' | 'glitter' | 'crumble'; t: number; x: number; y: number; z: number; /** Where to; for a second bang dx = 1: beside a car. */ dx: number; dy: number; dz: number; R: number; /** A bolt: 0 along a wire, 1 into the air. */ col: number }
interface Blaze { h: LightHandle | null; t: number; life: number; k: number; r: number; up: number; x: number; y: number; z: number; white: boolean; col: number }
/** What a size is made of. fire = how long it burns, light and reach (times the radius), how strong the shell is, how many of each thing, second bangs. Sprites: S about 45, M 110, L 180, XL 260. */
const SIZES: Record<BlastSize, { fire: number; light: number; reach: number; shell: number; pics: number; low: number; high: number; spear: number; smoke: number; skirt: number; spark: number; ember: number; comet: number; chip: number; after: number }> = {
  S: { fire: .62, light: 3.2, reach: 3.6, shell: .5, pics: 1, low: 1, high: 1, spear: 5, smoke: 0, skirt: 5, spark: 14, ember: 4, comet: .6, chip: 7, after: 0 },
  M: { fire: 1, light: 6.4, reach: 5.2, shell: .8, pics: 2, low: 3, high: 3, spear: 11, smoke: 4, skirt: 9, spark: 34, ember: 12, comet: 2.6, chip: 13, after: 1 },
  L: { fire: 1.15, light: 5.6, reach: 4.5, shell: 1, pics: 2, low: 4, high: 5, spear: 15, smoke: 5, skirt: 13, spark: 52, ember: 24, comet: 5, chip: 20, after: 2 },
  XL: { fire: 1.3, light: 6.6, reach: 4.5, shell: 1.2, pics: 3, low: 5, high: 5, spear: 20, smoke: 4, skirt: 16, spark: 64, ember: 32, comet: 7, chip: 26, after: 2 },
};
/** Firework stars. */ const STARS = [0xff4a3c, 0x46c8ff, 0xffc43a, 0x7ae05a, 0xff6ab8, 0xb48cff];
const PLAIN: BlastOpts = {}; const ZERO: V3 = { x: 0, y: 0, z: 0 }, UP: V3 = { x: 0, y: 1, z: 0 }, FAN: V3 = { x: 0, y: .42, z: 0 }, FALL: V3 = { x: 0, y: -.3, z: 0 }, NONE: BurstOpts = {}, tc = new THREE.Color();
const PLASTIC: Record<string, readonly number[]> = { cone: [0xff6a1e, 0xff8f3c, 0xff5a2a, 0xf4f0ea], barrier: [0xff5a10, 0xff7a3a, 0xf6f3ea], tyre_stack: [0x24242c, 0x1a1a20, 0x33323c], portable_toilet: [0x2a7fff, 0x5fa0ff, 0xe8eef8], swan: [0xffffff, 0xffd9ec, 0xff9ccb], pipe_stack: [0xff7a1c, 0x14a59b, 0xffc21a] }, PAPER = [0xefeee8, 0xe4dac2, 0xd6dadd], LEAF = [0x4c6b2c, 0x5f7a34, 0x3c5a2a, 0x7c6a34, 0x6d5230], CONF = [0xc4485a, 0x4a86a6, 0xd9a83e, 0x6f9650, 0xefeae0, 0xcf7440], FRUIT = [0xff6a1e, 0xffc62e, 0xe0342e, 0x8fd13a];

export class Bursts {
  /** Set by fx.ts: a flame of burning gas that goes on (emitters.ts). */ torch: ((p: V3, dir: V3, vel: V3, metres: number, seconds: number) => void) | null = null;
  constructor(private g: Game, readonly sp: Sprites, readonly ch: Chips, readonly de: Decals, private wet: () => number) {}
  private eye(p: V3): number { const c = this.g.gfx.camera.position; return Math.hypot(p.x - c.x, p.y - c.y, p.z - c.z); }
  private gy(p: V3): number { return this.g.world.groundY(p.x, p.z); }
  private n(x: number): number { const k = x * detail(this.g), f = Math.floor(k); return f + (Math.random() < k - f ? 1 : 0); }
  /** Short light on the road. */
  light(p: V3, up: number, col: number, k: number, r: number, s: number): void { L.x = p.x; L.y = p.y + up; L.z = p.z; const n = this.g.sky.night; this.g.gfx.light(L, col, k * (.28 + .72 * n), r * (.62 + .38 * n), s); /* the sun outshines a fire: by day its light is weak and stays close */ }

  /** Orange streaks that bounce. dir = main direction (unit), vel = speed they inherit. */
  sparks(p: V3, dir: V3, vel: V3, n: number, speed: number, spread: number, life: number, hot = 1, col?: number): void {
    if (dir.y > .99) dir = FAN; const f = this.gy(p); let r = 5.4, g = 1.75, b = .34; if (col !== undefined) { tc.set(col); r = tc.r * 5; g = tc.g * 5; b = tc.b * 5; }
    n *= 1.35 * sparkle(this.eye(p)) * clamp(1 - (this.sp.live / this.sp.cap - .55) * 2, .25, 1); // in a big pile-up fire and smoke go first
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
    if (pow > .9) this.chips(C.GLASS, p, UP, vel, n * .5, 2 + pow * 2.2, .9, .05, .125, 2.8, [0xd6ece6, 0xe8f4f0, 0xc4ddd6]); /* long splinters that turn: each side that passes the sun or a lamp flashes */
    for (let i = this.n(n * .35); i > 0; i--) { const j = this.sp.add(T.STREAK, p.x + sgn() * .3, p.y + sgn() * .25, p.z + sgn() * .3, vel.x + sgn() * 6 * pow, vel.y + rr(1, 5) * pow, vel.z + sgn() * 6 * pow, rr(.25, .6), .004, .003, 1.5, 1.7, 1.8, .8, .8, 15); this.sp.streak(j, .012, this.gy(p)); }
    this.sp.add(T.SMOKE, p.x, p.y, p.z, vel.x * .4, .4, vel.z * .4, .7, .4, 1.2 * pow, .82, .85, .86, .14, 3, .3);
  }
  /** The pressure wave of a blow: dust that jumps off the road. col > 0 = with a sweep of light, for things that have to be read at a glance (a banked chain, a power-up). */
  ring(p: V3, radius: number, life: number, col: number, k: number, dust = .5): void { const y = this.gy(p); if (col) { tc.set(col); this.de.mark(D.RING, p.x, y, p.z, radius, life, tc.r * 1.6 * k, tc.g * 1.6 * k, tc.b * 1.6 * k, 1); } dust *= 1 - smooth(.15, .5, this.wet()); if (dust > .03) this.de.mark(D.DUSTRING, p.x, y, p.z, radius * .85, life * 2.6, .50, .47, .44, dust); }

  /** What was planned for a moment later: a second bang beside the first, a crackle that runs along a wire. */
  private plan: Later[] = Array.from({ length: 14 }, () => ({ on: false, what: 'second', t: 0, x: 0, y: 0, z: 0, dx: 0, dy: 0, dz: 0, R: 1, col: 0 }));
  private later(what: Later['what'], t: number, x: number, y: number, z: number, R: number, dx = 0, dy = 0, dz = 0, col = 0): void { const q = this.plan.find((e) => !e.on); if (!q) return; q.on = true; q.what = what; q.t = t; q.x = x; q.y = y; q.z = z; q.R = R; q.dx = dx; q.dy = dy; q.dz = dz; q.col = col; }
  /** The lights of blasts: three at most, whatever goes off. They live here and not in gfx.ts, because each one changes: white, golden, red, and it rises with its ball. */
  private blazes: Blaze[] = Array.from({ length: 3 }, () => ({ h: null, t: 0, life: 1, k: 0, r: 1, up: 0, x: 0, y: 0, z: 0, white: false, col: 0 }));
  /** Blasts within 12 m and 0.3 s of each other share one; when all three burn, the one that is nearly out gives way. */
  private blaze(x: number, y: number, z: number, up: number, k: number, r: number, life: number, white: boolean, col = 0): void {
    const n = this.g.sky.night; k *= .42 + .58 * n; r *= .72 + .28 * n; /* the sun outshines a fire, but a blast is seen on a wall in the shade */ let b: Blaze | null = null;
    for (const q of this.blazes) if (q.h?.alive && (life < .7 ? q.t < 1.2 : q.t < .3) && Math.hypot(q.x - x, q.y - y, q.z - z) < 12) { q.x = (q.x + x) / 2; q.y = (q.y + y) / 2; q.z = (q.z + z) / 2; q.k = Math.max(q.k * (1 - q.t / q.life), k) + .35 * Math.min(q.k, k); q.r = Math.max(q.r, r); q.life = Math.max(q.life - q.t, life); q.t = 0; q.white ||= white; return; }
    for (const q of this.blazes) { if (!q.h?.alive) { b = q; break; } if (!b || q.k * (1 - q.t / q.life) < b.k * (1 - b.t / b.life)) b = q; } if (!b) return; if (b.h?.alive && b.k * (1 - b.t / b.life) > k) return;
    L.x = x; L.y = y; L.z = z; if (!b.h?.alive) b.h = this.g.gfx.light(L, 0xffb254, k, r); b.t = 0; b.life = life; b.k = k; b.r = r; b.up = up; b.x = x; b.y = y; b.z = z; b.white = white; b.col = col;
  }
  private burnBlazes(dt: number, real: number): void {
    for (const b of this.blazes) { const h = b.h; if (!h) continue; if (!h.alive) { b.h = null; continue; } b.t += b.t < .16 ? Math.max(dt, real * .75) : dt; const u = b.t / b.life; if (u >= 1) { h.kill(); b.h = null; continue; }
      const v = 1 - u, w = Math.max(0, 1 - b.t / .14), f = .9 + .1 * Math.sin(b.t * 41 + b.x) * Math.sin(b.t * 23.7 + b.z); h.pos.x = b.x; h.pos.y = b.y + b.up * Math.min(1, b.t * 1.4); h.pos.z = b.z; h.radius = b.r; h.intensity = b.k * f * (v * Math.sqrt(v) + (b.white ? 1.3 : .35) * w);
      if (b.col) h.color.set(b.col); else h.color.setRGB(1, .18 + .34 * v + (b.white ? .32 : .06) * w, .03 + .09 * v + (b.white ? .36 : 0) * w); }
  }
  /** May this one begin white? Three times in any second at most, over everything that flashes in the game, and never with the setting off. Otherwise it begins golden. */
  private pale(d: number): boolean { return d < 160 && this.g.settings.v.flashes && flashBudget.ask(this.g.time.real); }

  /** A blast. Four sizes that cannot be mistaken for each other, and the same stages in all of them: a flash; a thin shell in the air and dust (or spray) that runs out over the ground; a ball of burning petrol that is thrown open at once, glows from its folds
   *  while its skin turns to soot, climbs and goes black from the outside in; spears of fire and burning pieces with a trail; then one or two smaller bangs beside it, fire and soot on the ground. The biggest one stands on a stem and leaves a column of smoke (emitters.ts).
   *  radius = blast radius in metres. Returns whether it began white. */
  explosion(p: V3, radius: number, power = 1, o: BlastOpts = PLAIN): boolean {
    const g = this.g, R = clamp(radius, 2, 26), size = o.size ?? sizeOf(R), S = SIZES[size], s = R / 9, q = Math.sqrt(s), gy = this.gy(p), y = Math.max(p.y, gy + .5), sp = this.sp, eye = this.eye(p), fine = rich(g), car = o.kind === 'car'; P.x = p.x; P.y = y; P.z = p.z;
    const near = y - gy < R * .6, sea = seaAt(g, p), white = o.white ?? this.pale(eye), hot = white ? 1.5 : 1.02, dark = g.sky.night, soot = .036 + .040 * dark /* black on a black sky is nothing at all */, far = eye > 130 ? .5 : 1;
    const calm = .22 + .78 * clamp01((eye - 5) / 26); /* a blast right in front of the lens must not blind */
    // 1. the flash, and the hot heart that closes the gaps between the lumps
    if (white) sp.add(T.FLASH, p.x, y + .9 * s, p.z, 0, 0, 0, .13, R * .7 * (.55 + .45 * calm), R * 1.1 * (.55 + .45 * calm), 5.6 * calm, 4.5 * calm, 2.8 * calm, 1, 0, 0, .8); else sp.add(T.FLASH, p.x, y + .9 * s, p.z, 0, 0, 0, .16, R * .5, R * .8, 2.2 * calm, 1.0 * calm, .16 * calm, 1, 0, 0, 0);
    sp.add(T.FLASH, p.x, y + 1.5 * s, p.z, 0, 1.6, 0, .55 * S.fire, R * .5, R * .8, 1.3 * calm, .62 * calm, .08 * calm, .9, 0, 0, 0);
    this.blaze(p.x, Math.max(y, gy + R * .35), p.z, R * .3, S.light * power * calm, R * S.reach, .55 + .75 * S.fire, white);
    // 2. the shell in the air, and what it lifts off the ground
    if (fine) sp.add(T.RING, p.x, y + .3 * s, p.z, 0, 0, 0, .13 + .009 * R, R * .3, R * 1.8, 2.4, 1.9, 1.3, 1, 0, 0, (8 - 6.7 * dark) * S.shell);
    if (near && sea === null) { this.ring(P, R * 1.5, .36, 0, 1, .85); const wet = this.wet(); if (wet < .55) this.skirt(P, S.skirt, 24 * q, 1.25 * q, .34, .32, .29, .40); else { this.spray(P, 22 * q, 11 * q); for (let i = this.n(S.skirt), k = i, a = Math.random() * 6.283; i > 0; i--) { a += 6.283 / k; const v = 23 * q * rr(.7, 1.1), c = Math.cos(a), d = Math.sin(a); sp.add(T.MIST, p.x + c * .8, gy + .35, p.z + d * .8, c * v, rr(.8, 2.4), d * v, rr(.6, 1.1), .6 * q, 2.3 * q, .86, .89, .91, .6, 2.3, 2.2); } } }
    // 3. the ball. n lumps on a circle: how far out, speed out and up, life, where they begin, size, how hot, drag, height
    const ball = (n: number, out: number, v0: number, v1: number, u0: number, u1: number, t0: number, t1: number, a0: number, b0: number, b1: number, k: number, drag: number, h0: number, h1: number, lift: number, grav = -.9): void => { for (let i = this.n(n * far), a = Math.random() * 6.283; i > 0; i--) { a += 6.283 / Math.max(1, n) * rr(.7, 1.3); const v = rr(v0, v1) * s, c = Math.cos(a), d = Math.sin(a), e = out * s * rr(.4, 1); sp.add(T.BALL, p.x + c * e, y + (lift + rr(-.2, .5)) * s, p.z + d * e, c * v, rr(u0, u1) * s, d * v, rr(t0, t1) * q * S.fire, a0 * s, rr(b0, b1) * s, soot, soot * .95, soot * .91, k, drag, grav, rr(h0, h1)); } };
    if (near) { // the great picture, and smaller ones beside it at their own pace: together they are deep
      const H = Math.min(R, Math.max(3, eye * .42)), m = R / H; /* close to the lens one big picture would have to step aside: then several smaller ones stand side by side */ for (let i = 0, k = m > 1.12 ? 4 : size === 'S' ? 1 : S.pics, a = Math.random() * 6.283; i < k; i++) { a += 2.4; const d = i ? (m > 1.12 ? H * .75 : 3.6 * s) : 0, z = i ? rr(.50, .68) : 1; sp.add(T.BLAST, p.x + Math.cos(a) * d, gy - .1, p.z + Math.sin(a) * d, 0, 0, 0, (i ? rr(2.0, 2.6) : 3.2) * q * S.fire, H * z * .22, H * z * 1.06, soot, soot * .95, soot * .92, 1, 0, 0, hot * rr(.92, 1.04)); }
      ball(S.low, 1.2, 9, 15, 0, 2, 1.3, 1.9, .5, 1.7, 2.4, .95, 3.0, hot * .92, hot, .1); // what runs out over the ground
    } else ball(4, .8, 1, 4, 1, 5, 1.7, 2.5, 1.2, 4.2, 5.4, 1, 2.2, hot * .95, hot, .3);
    ball(S.high, 1.2, 4, 9, 7, 14, 1.7, 2.5, .6, 2.0, 3.2, 1, 2.4, hot * .9, hot, 1.2); // lumps that are thrown up: they go black together with the great picture, not in front of it while it still glows
    for (let i = this.n(S.spear * far); i > 0; i--) { // spears of burning petrol: long while they are fast, a tongue when they slow down, gone in half a second
      const a = Math.random() * 6.283, e = car && i % 2 ? rr(.02, .3) /* out of the windows */ : rr(.12, 1.2), v = rr(34, 62) * q, c = Math.cos(a) * Math.cos(e), d = Math.sin(a) * Math.cos(e), j = sp.add(T.BALL, p.x + c * .7 * s, y + (car ? .5 : .2 + .9 * Math.sin(e) * s), p.z + d * .7 * s, c * v, Math.sin(e) * v, d * v, rr(.36, .74) * S.fire, .20 * q, rr(.55, .95) * q, soot, soot, soot, 1, 4.6, 3, 2.05 + (white ? .32 : 0)); sp.streak(j, rr(.06, .10), -1e9); }
    if (size !== 'S') ball(S.smoke, 1.0, 1, 3, 3.4, 5.6, 3.4, 5.4, 1.7, 4.0, 6.2, .84, .8, .26, .50, 3.4); else this.smoke(P, 2, 1.1, 1.8, soot * 2, soot * 1.9, soot * 1.8, .5, ZERO, 1, 2.2); // black smoke that climbs on, a little fire still inside
    if (size === 'XL') { ball(6, 3.0, 4, 7, 10, 13, 2.6, 3.4, 1.6, 5.2, 7, 1, .95, hot * .95, hot * 1.05, 3.5, -.2); ball(3, .8, .2, 1, 11.5, 14, 2.6, 3.2, 1.6, 5.5, 7, 1, .95, hot, hot * 1.05, 4, -.2); ball(5, .7, .2, .8, 4, 10, 2.2, 3, 1.4, 2.8, 3.6, 1, .95, hot * .85, hot, 1.6, -.2); } // the head that rises and spreads, and the stem under it
    // 4. sparks, embers that drift, burning pieces and the big ones one can name
    this.sparks(P, UP, ZERO, S.spark, 22 * q, .85, 1.15, 1.2); for (let i = this.n(S.ember * sparkle(eye)); i > 0; i--) { const j = sp.add(T.STREAK, p.x + sgn() * R * .35, y + rr(0, R * .25), p.z + sgn() * R * .25, sgn() * 5, rr(3, 11), sgn() * 5, rr(1.2, 2.8), rr(.006, .014), .006, 8, 2.9, .4, 1, .9, 1.4); sp.streak(j, .024, gy); }
    for (let i = this.n(S.comet); i > 0; i--) { const a = Math.random() * 6.283, v = rr(8, 17) * q; this.comet(p.x, y + .6, p.z, Math.cos(a) * v, rr(9, 17) * q, Math.sin(a) * v, rr(1.0, 1.55) * q); }
    if (eye < 150 && size !== 'S') this.big(p, y, o.kind, o.paint, size);
    const nn = eye > 90 ? .5 : 1; this.chips(C.METAL, P, UP, ZERO, S.chip * nn, 15 * q, .9, .05, .16, 2.6, car && o.paint !== undefined ? [o.paint, 0x2a2826, 0x3a3a3e] : [0x4a4a4e, 0x2a2826, 0x5a3a2c]); this.chips(C.METAL, P, UP, ZERO, S.chip * .35 * nn, 11 * q, .9, .20, .38, 3.2, car && o.paint !== undefined ? [o.paint, o.paint, 0x26242a] : [0x3c3c40, 0x26242a, 0x5a4a40]);
    if (car) { this.chips(C.PLASTIC, P, UP, ZERO, 10 * nn, 12, .9, .05, .17, 3, [0x141416, 0x1c1c1e, 0x2a2a2e]); this.glassy(P, ZERO, 16 * nn, 1.8); } else if (near) this.chips(C.RUBBLE, P, UP, ZERO, S.chip * .6 * nn, 12 * q, .9, .05, .14, 2.4, [0x4a4744, 0x2c2a28]);
    // 5. what stays on the ground, and what is still to come
    if (sea !== null) { P.y = sea; this.crown(p.x, sea - .15, p.z, 3.4 * q, 1.3 * q); this.spray(P, 30 * q, 11 * q, UP, ZERO, sea); this.de.mark(D.RIPPLE, p.x, sea, p.z, 6 * q, 1.2, 0, 0, 0, .9); P.y = y; } else if (near) this.de.mark(D.SCORCH, p.x, gy, p.z, R * (size === 'S' ? .55 : .72), 120, 0, 0, 0, .95);
    if (fine === 2 && S.after && !(o.chain && o.chain > 1) && eye < 160) for (let i = 0, a = Math.random() * 6.283, t = rr(.42, .62); i < (car ? 1 : S.after); i++) { a += rr(1.8, 3.4); const d = R * rr(.4, .75); for (let k = 0; k < 6 && sp.before(p.x + Math.cos(a) * d, p.z + Math.sin(a) * d) > .1; k++) a += .9; /* beside the way of whoever drives there */ this.later('second', t, p.x + Math.cos(a) * d, y, p.z + Math.sin(a) * d, R * rr(.34, .46), car ? 1 : 0); t += rr(.24, .42); }
    return white;
  }
  /** The replay runs up to a moment: pictures only. */ quiet = false;
  /** The smaller bang beside it: a picture and a sound, nobody is hurt. It never begins white. */
  private second(e: Later): void {
    if (this.sp.before(e.x, e.z) > .3) return; /* by now somebody drives there */
    const R = Math.max(2, e.R), s = R / 9, q = Math.sqrt(s), sp = this.sp, d = this.g.sky.night, soot = .036 + .040 * d; Q.x = e.x; Q.y = e.y; Q.z = e.z; const gy = this.gy(Q); if (!this.quiet) this.g.audio?.play?.('bang_second', { pos: Q, vol: clamp(.6 + R / 12, .7, 1.1) });
    sp.add(T.FLASH, e.x, e.y + R * .3, e.z, 0, 0, 0, .14, R * .5, R * .85, 2.6, 1.2, .2, 1, 0, 0, 0); sp.add(T.BLAST, e.x, gy - .1, e.z, 0, 0, 0, 2.6 * q, R * .25, R * 1.1, soot, soot * .95, soot * .92, 1, 0, 0, 1.04);
    for (let i = this.n(5); i > 0; i--) { const a = Math.random() * 6.283, u = rr(.3, 1.3), v = rr(17, 30) * q, j = sp.add(T.BALL, e.x, e.y + .3, e.z, Math.cos(a) * Math.cos(u) * v, Math.sin(u) * v, Math.sin(a) * Math.cos(u) * v, rr(.3, .55), .2 * q, rr(.6, 1.1) * q, soot, soot, soot, .95, 4.2, 2, 2.05); sp.streak(j, .06, -1e9); }
    this.sparks(Q, UP, ZERO, 16, 13, .9, .9, 1.2); this.blaze(e.x, e.y + R * .4, e.z, 1, 3.2, R * 5, .5, false); const a = Math.random() * 6.283; if (e.dx) this.part(C.WHEEL, .33, 0x141414, e.x, e.y + .6, e.z, Math.cos(a) * 6, rr(11, 14), Math.sin(a) * 6, .8); else this.comet(e.x, e.y + .5, e.z, Math.cos(a) * 8, rr(9, 13), Math.sin(a) * 8, .8);
  }
  /** Pieces one can name, thrown high enough to be seen over the traffic, each with fire behind it for a while. */
  private big(p: V3, y: number, kind: HarmKind | undefined, paint = 0x8a8d92, size: BlastSize): void {
    const go = (k: number, r: number, col: number, up: number, out: number): void => { const a = Math.random() * 6.283; this.part(k, r, col, p.x + Math.cos(a) * .8, y + .8, p.z + Math.sin(a) * .8, Math.cos(a) * out * rr(.7, 1.2), up * rr(.9, 1.15), Math.sin(a) * out * rr(.7, 1.2), 1); }, L2 = size !== 'M';
    if (kind === 'car' || kind === 'crash') { go(C.PANEL, .78, paint, 15, 4); go(C.WHEEL, .34, 0x141414, 12.5, 7); } else if (kind === 'tanker') { for (let i = 0; i < 3; i++) go(C.PANEL, 1.25, 0xc9cbc8, 17, 8); go(C.WHEEL, .5, 0x141414, 14, 9); }
    else if (kind === 'prop' || kind === 'setpiece') { go(C.DRUM, .30, 0xc4501a, L2 ? 19 : 15, 5); go(C.PANEL, L2 ? .8 : .55, 0x7a4a34, 14, 7); if (L2) go(C.DRUM, .30, 0x5a5a5e, 14, 8); } else { go(C.PANEL, .6, 0x5a5a5e, 14, 7); if (L2) go(C.PANEL, .8, 0x3c3c40, 16, 8); }
  }
  private part(kind: number, r: number, col: number, x: number, y: number, z: number, vx: number, vy: number, vz: number, k: number): void { tc.set(col); this.ch.add(kind, x, y, z, vx, vy, vz, r, tc.r, tc.g, tc.b, 5.5, -1e9); this.comet(x, y, z, vx, vy, vz, k * 1.05, true); }

  /** A rocket for the eyes. By night thin coloured stars that hang and sink; by day, when stars are pale, a white puff, paper and a few stars. No fire on the road, no black smoke, no soot. */
  firework(p: V3, radius: number, color?: number): void {
    const R = clamp(radius, 3, 16) * 1.15, n = this.g.sky.night, sp = this.sp, h = Math.abs(Math.round(p.x * 3.1 + p.z * 5.7)) % STARS.length, A = color ?? STARS[h], B = STARS[(h + 2) % STARS.length], v = R * 2.6, eye = this.eye(p), k = Math.max(.35, sparkle(eye * .6)), y = Math.max(p.y, this.gy(p) + .6); P.x = p.x; P.y = y; P.z = p.z; tc.set(A); const r = tc.r, g = tc.g, b = tc.b;
    sp.add(T.FLASH, p.x, y, p.z, 0, 0, 0, .16, R * .28, R * .5, r * 2.4 + .5, g * 2.4 + .5, b * 2.4 + .5, .8, 0, 0, .8); this.blaze(p.x, y, p.z, 0, 2.6, R * 3.2, .6, false, A);
    const N = this.n((n > .3 ? 52 : 24) * k), turn = Math.random() * 6.283; for (let i = 0; i < N; i++) { // even over the whole ball, so that it stands there round
      const u = 1 - 2 * (i + .5) / N, f = turn + i * 2.399963, w = Math.sqrt(1 - u * u), q = v * (i % 4 ? 1 : .55) * rr(.92, 1.06); tc.set(i % 4 ? A : B); const m = 1.7 + 1.0 * n, j = sp.add(T.STREAK, p.x, y, p.z, Math.cos(f) * w * q, u * q + 1.5, Math.sin(f) * w * q, rr(1.0, 1.7), rr(.05, .075), .03, tc.r * m + .05, tc.g * m + .05, tc.b * m + .05, 1, 2.0, 3.2, 1); sp.streak(j, .11, this.gy(p)); }
    const low = y - this.gy(p) < 3; /* down on the street the puff lifts off at once and is thin: the road behind it stays in sight */ for (let i = this.n(n > .3 ? 2 : low ? 4 : 6); i > 0; i--) { const c = .74 - .40 * n, t = .30 * Math.random(); /* a breath of the star's colour in it */ sp.add(T.SMOKE, p.x + sgn() * R * .12, y + sgn() * R * .1, p.z + sgn() * R * .12, sgn() * 3, low ? rr(4, 9) : rr(.3, 1.6), sgn() * 3, low ? rr(.6, 1.0) : rr(1.0, 1.9), R * .14, R * (low ? rr(.24, .36) : rr(.32, .48)), c + (r - c) * t, c + (g - c) * t, c + (b - c) * t, n > .3 ? .25 : low ? .5 : .85, low ? 1.2 : 2.2, -.1); }
    this.chips(C.PAPER, P, UP, ZERO, n > .3 ? 5 : 14, 6 + R * .4, 1, .06, .12, 4.5, [A, B, 0xf4f1ea]); this.chips(C.CONFETTI, P, UP, ZERO, n > .3 ? 6 : 20, 7 + R * .5, 1, .04, .07, 4, [A, B, 0xf4f1ea], 1.1); if (n > .3) this.later('glitter', .75, p.x, y, p.z, R * .8);
  }
  /** Electricity. Blue light that jumps out of a cabinet in all directions, or runs along a wire (see `arc` in burst()). */
  zap(p: V3, radius: number): void {
    const y = Math.max(p.y, this.gy(p) + .8), eye = this.eye(p), sp = this.sp; P.x = p.x; P.y = y; P.z = p.z; const w = this.pale(eye); sp.add(T.FLASH, p.x, y, p.z, 0, 0, 0, .11, radius * .25, radius * .5, w ? 2.4 : .8, w ? 4 : 1.7, w ? 7 : 4, 1, 0, 0, 1);
    for (let i = 0; i < 5; i++) { const a = i * 1.257 + Math.random(), u = rr(-.1, 1.1), l = radius * rr(.45, .8); this.later('bolt', 0, p.x, y, p.z, l, Math.cos(a) * Math.cos(u), Math.sin(u), Math.sin(a) * Math.cos(u), 1); }
    this.sparks(P, UP, ZERO, 34, 11, .9, .9, 1, 0xa8d0ff); this.smoke(P, 3, .9, 1.8, .50, .52, .56, .35, ZERO, .9, 1.8); this.blaze(p.x, y, p.z, 0, 5, radius * 3.4, .5, false, 0xa8d4ff);
  }
  /** One picture of a bolt from a to b that has come as far as `head` (0..1): a broken line, new in every picture. */
  private bolt(e: Later, head: number, k: number): void {
    const sp = this.sp, n = Math.max(3, Math.min(14, Math.round(e.R * head / 1.3))); let x = e.x, y = e.y, z = e.z; const l = e.R * head, sag = e.col ? 0 : e.R * .03, j = Math.min(.42, e.R * .05);
    for (let i = 1; i <= n; i++) { const u = i / n, hang = sag * 4 * (u * head) * (1 - u * head), t = i === n ? 0 : j, X = e.x + e.dx * l * u + sgn() * t, Y = e.y + e.dy * l * u - hang + sgn() * t, Z = e.z + e.dz * l * u + sgn() * t, a = sp.add(T.STREAK, (x + X) / 2, (y + Y) / 2, (z + Z) / 2, 0, 0, 0, 1, .045, .045, .45, 1.15, 3.6, k * rr(.5, 1), 0, 0, 1); sp.axis(a, (X - x) / 2, (Y - y) / 2, (Z - z) / 2); sp.once(a, 0); x = X; y = Y; z = Z; }
    const f = sp.add(T.FLASH, x, y, z, 0, 0, 0, 1, e.col ? .16 : .34, e.col ? .16 : .34, 1.2, 2.2, 5, .8 * k, 0, 0, .5); sp.once(f, 0, .5); if (!e.col && Math.random() < .55) { Q.x = x; Q.y = y; Q.z = z; this.sparks(Q, FALL, ZERO, 5, 4, .9, .8, 1, 0xa8d0ff); }
  }
  /** The moments that were planned. */
  private due(dt: number): void {
    for (const e of this.plan) { if (!e.on) continue; e.t -= dt; if (e.t > 0) continue;
      if (e.what === 'bolt') { const t = -e.t, run = .07; if (t > run + (e.col ? .16 : .30)) { e.on = false; continue; } this.bolt(e, Math.min(1, (t + .03) / run), t < run ? 1 : 1 - (t - run) / (e.col ? .16 : .30)); continue; }
      e.on = false; if (e.what === 'second') this.second(e); else if (e.what === 'crumble') { Q.x = e.x; Q.y = e.y; Q.z = e.z; this.collapse(Q, e.R, e.dy, undefined, e.col); } else for (let i = this.n(12); i > 0; i--) { const a = Math.random() * 6.283, u = sgn(), w = Math.sqrt(1 - u * u) * e.R; this.sp.add(T.FLASH, e.x + Math.cos(a) * w, e.y + u * e.R - 1, e.z + Math.sin(a) * w, 0, -2, 0, rr(.12, .5), .10, .22, 2.4, 2.2, 1.7, 1, 0, 0, 1); } }
  }

  private comets: { on: boolean; x: number; y: number; z: number; vx: number; vy: number; vz: number; k: number; acc: number; t: number; big: boolean }[] = Array.from({ length: 16 }, () => ({ on: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, k: 1, acc: 0, t: 0, big: false }));
  private comet(x: number, y: number, z: number, vx: number, vy: number, vz: number, k: number, big = false): void { const c = this.comets.find((q) => !q.on) ?? (big ? this.comets.find((q) => !q.big) : undefined); if (!c) return; c.on = true; c.big = big; c.x = x; c.y = y; c.z = z; c.vx = vx; c.vy = vy; c.vz = vz; c.k = k; c.acc = 0; c.t = 0; }
  /** Burning pieces in the air: a bright head, a short tongue of fire behind it, and a thin black thread of smoke that hangs in the air and slowly comes undone. */
  update(dt: number, real = dt): void {
    this.burnBlazes(dt, real); if (dt <= 0) return; this.due(dt); for (const c of this.comets) {
      if (!c.on) continue; c.t += dt; c.vy -= 15 * dt; const d = Math.exp(-.35 * dt); c.vx *= d; c.vz *= d; const x0 = c.x, y0 = c.y, z0 = c.z; c.x += c.vx * dt; c.y += c.vy * dt; c.z += c.vz * dt;
      const f = c.vy < 0 ? this.g.world.groundY(c.x, c.z) : -1e9, hit = c.y < f + .1, v = Math.hypot(c.vx, c.vy, c.vz) || 1, sp = this.sp, left = clamp01(1.25 - c.t * .42) * clamp01((this.eye(c) - 2.5) / 9) /* one that comes at the lens is no lamp in your face */, ux = c.vx / v, uy = c.vy / v, uz = c.vz / v;
      c.acc += dt * v / (.62 * c.k); while (c.acc > 1) { // pieces of thread, each as long as the way between two of them and a half: no beads
        c.acc--; const u = Math.random() * .3 + .35, h = .56 * c.k, i = sp.add(T.SMOKE, x0 + (c.x - x0) * u - ux * h, y0 + (c.y - y0) * u - uy * h, z0 + (c.z - z0) * u - uz * h, sgn() * .25, rr(.1, .6), sgn() * .25, rr(.9, 1.7) * (.5 + .5 * left), .085 * c.k, rr(.26, .40) * c.k, .075, .072, .070, .62 * left * Math.min(1, c.t * 7), 1.2, -.3); sp.axis(i, ux * h, uy * h, uz * h); }
      const w = (.10 + .05 * Math.random()) * c.k * (.5 + .5 * left), l = clamp(v * .032, .18, .75) * c.k * left, i = sp.add(T.JET, c.x - ux * l, c.y - uy * l, c.z - uz * l, 0, 0, 0, 1, w * 1.6, w, 3.4, 1.35, .16, .85 * left); sp.axis(i, -ux * l, -uy * l, -uz * l); sp.once(i, .3, c.k % 1); const j = sp.add(T.FLASH, c.x, c.y, c.z, 0, 0, 0, 1, .17 * c.k, .17 * c.k, 6 * left, 3.4 * left, .9 * left, .9, 0, 0, .3); sp.once(j, 0, .5);
      if (hit) { c.on = false; Q.x = c.x; Q.y = f + .1; Q.z = c.z; this.sparks(Q, UP, ZERO, 12 * c.k, 6, .9, .7); this.light(Q, .4, 0xffb060, 1.6, 5, .2); } else if (c.t > 4) c.on = false;
    }
  }
  clear(): void { for (const c of this.comets) c.on = false; for (const e of this.plan) e.on = false; for (const b of this.blazes) { b.h?.kill(); b.h = null; } }
  /** Tons of steel or concrete meet the street: a wall of dust that rolls away over the ground, rubble thrown up, a slow cloud that hangs there. k = 0.7..1.75 */
  landing(p: V3, k: number): void {
    const sp = this.sp, gy = this.gy(p), y = Math.max(gy, p.y - 1), wet = this.wet(), dry = 1 - .45 * smooth(.45, .9, wet), n = this.n(22 * k), B = 1 + .45 * this.g.sky.night /* at night dust has to catch what little light there is, or nobody sees it */; P.x = p.x; P.y = y + .4; P.z = p.z;
    for (let i = 0; i < n; i++) { const t = (i + Math.random()) / n * 6.283, v = rr(10, 27) * k, c = Math.cos(t), d = Math.sin(t), g = rr(.36, .50) * B; sp.add(T.SMOKE, p.x + c * 1.5, y + rr(.3, 1.4), p.z + d * 1.5, c * v, rr(.4, 2.6), d * v, rr(2.2, 4.2), 1.3 * k, rr(3.8, 6.0) * k, g * 1.05, g * .97, g * .89, .92 * dry, 1.9, -.05); }
    for (let i = this.n(9 * k); i > 0; i--) { const g = rr(.30, .42) * B; sp.add(T.SMOKE, p.x + sgn() * 5 * k, y + rr(.4, 3) * k, p.z + sgn() * 5 * k, sgn() * 2, rr(1.2, 3.6), sgn() * 2, rr(4.2, 7), 2.2 * k, rr(5, 7.4) * k, g * 1.05, g * .97, g * .90, .80 * dry, .7, -.02); }
    for (let i = this.n(12 * k); i > 0; i--) { const g = rr(.34, .46) * B; sp.add(T.SMOKE, p.x + sgn() * 2, y + .4, p.z + sgn() * 2, sgn() * 5 * k, rr(8, 17) * k, sgn() * 5 * k, rr(1.2, 2.2), .7, rr(1.8, 3) * k, g, g * .93, g * .88, .8 * dry, 1.3, 7); }
    this.chips(C.RUBBLE, P, UP, ZERO, 30 * k, 15 * k, .8, .05, .30, 3.6, [0x8a8680, 0x5e5a55, 0xa29e97, 0x6a5f55]); this.chips(C.METAL, P, UP, ZERO, 16 * k, 15 * k, .8, .12, .42, 3.4, [0x8a8a8e, 0x5a5a5e, 0xc8901e]);
    this.ring(P, 15 * k, .7, 0, 1, 1); this.sparks(P, UP, ZERO, 80, 17 * k, .9, 1.4, 1.2); this.light(P, 3, 0xffd09a, 6.5, 46 * k, .42); if (wet > .4) this.spray(P, 46, 12);
  }
  /** A house comes down (world/houses.ts, event 'houseDown'): dust from its joints, more when the first side goes, and the great cloud when the rest lands. w = half its width in metres. */
  house(p: V3, w: number, k: number, col?: number): void { this.collapse(p, w, .22 * k, undefined, col); this.later('crumble', .45, p.x, p.y, p.z, w, 0, .45 * k, 0, col); this.later('crumble', .95, p.x, p.y, p.z, w, 0, k, 0, col); }
  /** Dust of a wall or a whole house. It rolls along the houses and away from the road: what would roll towards the lane stays low and stops at the kerb. away = that way by hand, otherwise straight away from the nearest lane. k = 0.2 (a trickle) to 1.4. */
  collapse(p: V3, w: number, k: number, away?: V3, col = 0xb9ad9c): void {
    const sp = this.sp, W = this.g.world, gy = this.gy(p), wet = this.wet(), dry = 1 - .5 * smooth(.45, .9, wet), B = 1 + .5 * this.g.sky.night; w = clamp(w, 1.5, 16); let ax = 0, az = 0, room = 99; tc.set(col || 0xb9ad9c); const r = tc.r * B, g = tc.g * B, b = tc.b * B; P.x = p.x; P.y = gy + .5; P.z = p.z;
    const l = W.nearestLane?.(p, w + 24); if (l) { W.laneAt(l.lane, l.s, AT); const x = p.x - AT.pos.x, z = p.z - AT.pos.z, d = Math.hypot(x, z) || 1; ax = x / d; az = z / d; room = Math.max(0, d - w - ((l.lane as { width?: number }).width ?? 3.4) / 2 - .6); } if (away) { const d = Math.hypot(away.x, away.z) || 1; ax = away.x / d; az = away.z / d; room = Math.min(room, 4); }
    const n = this.n(30 * Math.sqrt(k)); for (let i = 0; i < n; i++) { // the skirt that runs out over the ground
      const t = (i + Math.random()) / n * 6.283, c = Math.cos(t), d = Math.sin(t), to = Math.max(0, -(c * ax + d * az)), v = Math.min(rr(8, 20) * Math.sqrt(k), 99 * (1 - to) + room * 1.7 * to), m = rr(.8, 1.1), s = Math.min(rr(2.6, 4.6) * Math.sqrt(k) + w * .06, 9 * (1 - to) + (.9 + room * .3) * to); sp.add(T.SMOKE, p.x + c * w * .75, gy + rr(.2, 1.2), p.z + d * w * .75, c * v, rr(.3, 1.6) * (1 - .7 * to), d * v, rr(1.9, 3.6) * (1 - .35 * to), s * .3, s, r * m, g * m, b * m, .88 * dry, 1.8, -.04); }
    if (k > .3) for (let i = this.n(15 * k); i > 0; i--) { const m = rr(.66, 1), u = i / (15 * k), s = clamp(w * .6, 2.4, 5.8) * rr(.8, 1.25) * (1 - .3 * u); sp.add(T.SMOKE, p.x + ax * w * .25 + sgn() * w * .6, gy + 1 + u * w * 1.1, p.z + az * w * .25 + sgn() * w * .6, ax * rr(.5, 2.8) + sgn() * 1.4, rr(.6, 3.4), az * rr(.5, 2.8) + sgn() * 1.4, rr(3.0, 5.6), s * .42, s * 1.3, r * m, g * m, b * m, .86 * dry, .75, -.02); } // the slow cloud that stands over it, leaning away from the road
    this.chips(C.RUBBLE, P, UP, ZERO, 26 * k, 8 + 5 * k, .8, .05, .16, 3.2, [col || 0xb9ad9c, 0x8a8680, 0x7a5c4a, 0xa29e97]); if (k > .3) { this.chips(C.RUBBLE, P, UP, ZERO, 9 * k, 7 + 4 * k, .7, .2, .42, 3.8, [col || 0xb9ad9c, 0x8a8680, 0x6a5f55]); this.chips(C.SPLINTER, P, UP, ZERO, 12 * k, 11, .8, .12, .34, 3, [0xa98a62, 0x7a5c3e]); }
    if (k > .6) { this.ring(P, w * 1.6, .7, 0, 1, .9); if (wet > .4) this.spray(P, 24, 9); }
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
      case 'dust': if (o.dir && o.dir !== UP && sz >= 2.5) { this.collapse(p, sz, clamp(pw, .2, 1.6), dir, o.color); break; } /* with a way to roll and more than 2.5 m wide: a wall comes down */ tc.set(o.color ?? 0xb8a898); this.smoke(p, o.count ?? 4 + 5 * pw, 1.1 * q * sz, 1.2, tc.r, tc.g, tc.b, .36, vel, 1.6 * q, .7); break;
      case 'smoke': tc.set(o.color ?? 0x8a8890); this.smoke(p, o.count ?? 5 + 5 * pw, 1.4 * q * sz, 2.2, tc.r, tc.g, tc.b, .5, vel, 1.1 * q, 1.7); break;
      case 'skidsmoke': tc.set(o.color ?? 0xd8d8e4); this.smoke(p, o.count ?? 3 + 3 * pw, .9 * q * sz, 1.3, tc.r, tc.g, tc.b, .34, vel, .8, .6); break;
      case 'fire': for (let i = this.n(o.count ?? 3 + 4 * pw); i > 0; i--) this.sp.add(T.BALL, p.x + sgn() * .4 * sz, p.y + rr(0, .4), p.z + sgn() * .4 * sz, vel.x * .5 + sgn() * 1.6, rr(1.5, 4.5) * q, vel.z * .5 + sgn() * 1.6, rr(.7, 1.4), .5 * sz * q, 1.35 * sz * q, .065, .06, .056, .95, 2, -1.6, rr(.95, 1.3)); this.sparks(p, UP, vel, 6 * pw, 5, .6, .9); this.light(p, .8, 0xffb060, 1.6 + pw * 1.3, 7 + 2.5 * pw, .4); break;
      case 'water': case 'splash': { const top = kind === 'splash' ? Math.max(p.y - .1, this.gy(p)) : this.gy(p); /* a splash belongs on the water, not on the sea bed */ this.spray(p, o.count ?? 14 + 22 * pw, 4 + 4 * q, dir === UP ? UP : dir, vel, top);
        if (kind === 'splash' && pw > 1.3) { /* something heavy: a crown of white water that stands up and falls back */ for (let i = this.n(11 * q); i > 0; i--) { const a = Math.random() * 6.283, s = (4.5 + 2.6 * q) * rr(.6, 1.15), c = Math.cos(a), e = Math.sin(a); this.sp.add(T.MIST, p.x + c * .9, top + .3, p.z + e * .9, vel.x * .45 + c * s * .6, s * rr(.9, 1.7), vel.z * .45 + e * s * .6, rr(.8, 1.5), .7 * q, 2.6 * q, .88, .91, .93, .75, 1.4, 9); } for (let i = this.n(34 * q); i > 0; i--) { const a = Math.random() * 6.283, s = (6 + 3 * q) * rr(.5, 1.2), j = this.sp.add(T.DROP, p.x + Math.cos(a), top + .2, p.z + Math.sin(a), vel.x * .5 + Math.cos(a) * s * .5, s * rr(.7, 1.5), vel.z * .5 + Math.sin(a) * s * .5, rr(.7, 1.4), rr(.012, .035), .012, 1, 1, 1, .9, .5, 13); this.sp.streak(j, .03, top - .4); } this.crown(p.x, top - .15, p.z, 3.2 * q, .95 * Math.sqrt(q)); this.crown(p.x + sgn() * .6, top - .15, p.z + sgn() * .6, 2.3 * q, 1.15 * Math.sqrt(q), .8); this.de.mark(D.RIPPLE, p.x, top, p.z, 5 * q, 1.1, 0, 0, 0, .9); } else this.crown(p.x, top - .05, p.z, clamp(1.1 * q * sz, .5, 2.4), .7, .85); this.de.mark(D.RIPPLE, p.x, top, p.z, 1.6 * q * sz, .5, 0, 0, 0, .8 * clamp01(wet * 1.4 + .3)); break; }
      case 'boostflame': tc.set(o.color ?? 0xd6deff); this.sp.add(T.FLASH, p.x, p.y, p.z, vel.x, vel.y, vel.z, .12, .26 * q, .62 * q, tc.r * 1.6 + 1.2, tc.g * 1.6 + 1.1, tc.b * 1.6 + 1, .9, 0, 0, .8); this.sparks(p, dir, vel, 3 * pw, 5, .3, .25, .7); this.light(p, .3, o.color ?? 0xdce4ff, .8 * q, 4, .18); break;
      case 'shockwave': { const R = 9 * pw * sz, col = o.color ?? 0xffe8cc; tc.set(col); this.ring(p, R, .5, col, .45, .9); this.sp.add(T.RING, p.x, p.y + .8, p.z, 0, 0, 0, .4, R * .2, R * 1.05, tc.r * .8, tc.g * .8, tc.b * .8, 1); this.skirt(p, 14, R * 1.3, 1.4 * q, .42, .39, .35, .34); this.light(p, 1.2, col, 1.8, R * 1.3, .3); if (wet > .4) this.spray(p, 30, 8); break; }
      case 'explosion': this.explosion(p, 8 * pw * sz, Math.min(1.4, q)); break;
      case 'firework': this.firework(p, 7 * q * sz, o.color); break;
      case 'gasjet': this.torch?.(p, dir, vel, 3 * pw * sz, o.count ?? .22); break; // for as long as somebody asks for it; count = seconds, for one call alone
      case 'arc': if (o.dir && o.dir !== UP) { /* a piece of wire: dir is as long as the piece and ends here */ const l = Math.hypot(dir.x, dir.y, dir.z) || 1; this.later('bolt', 0, p.x - dir.x, p.y - dir.y, p.z - dir.z, l, dir.x / l, dir.y / l, dir.z / l); this.blaze(p.x, p.y, p.z, 0, 1.6 + 1.4 * pw, 13, .4, false, 0xa8d4ff); if (pw > 1) { this.sparks(p, FALL, ZERO, 26, 6, .9, 1.1, 1, 0xa8d0ff); this.sp.add(T.FLASH, p.x, p.y, p.z, 0, 0, 0, .1, .5, 1.1, 2, 2.9, 5, 1, 0, 0, 1); } } else this.zap(p, 3.2 * q * sz); break;
    }
  }
}
const AT = { pos: { x: 0, y: 0, z: 0 } as V3, dir: { x: 0, y: 0, z: 0 } as V3 }, L: V3 = { x: 0, y: 0, z: 0 }, P: V3 = { x: 0, y: 0, z: 0 }, Q: V3 = { x: 0, y: 0, z: 0 };
