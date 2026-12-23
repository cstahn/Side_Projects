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
const PAPER = [0xf4f7ff, 0xffe9c4, 0xbfe9ff], LEAF = [0x5f8f3a, 0xb7832e, 0x3f7f4a, 0xc9562e], CONF = [0xff2e9a, 0x29e0ff, 0xffd23c, 0x7dff6a, 0xf4f7ff, 0xff7a2e], FRUIT = [0xff6a1e, 0xffc62e, 0xe0342e, 0x8fd13a];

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
    this.light(P, 1.6 * s + .5, 0xffd9a0, 9 * power * calm, R * 3.6, .16); this.light(P, 2.2 * s + .5, 0xff8a34, 6.5 * power * (.4 + .6 * clamp01((this.eye(p) - 6) / 16)), R * 3.1, 1.15);
    for (let i = this.n(11); i > 0; i--) { const a = Math.random() * 6.283, v = rr(3, 13) * s; sp.add(T.BALL, p.x + sgn() * .8 * s, y + rr(0, 1.2) * s, p.z + sgn() * .8 * s, Math.cos(a) * v, rr(2, 11) * s, Math.sin(a) * v, rr(.75, 1.25) * q, 1.2 * s, rr(2.6, 3.8) * s, .035, .03, .034, 1, 3.4, -1.2, rr(1.35, 1.7)); }                 // hot heart
    for (let i = this.n(17); i > 0; i--) { const a = Math.random() * 6.283, v = rr(9, 25) * s, e = Math.random(); sp.add(T.BALL, p.x, y + .5 * s, p.z, Math.cos(a) * v * (1 - e * .6), rr(1, 7) * s + e * 16 * s, Math.sin(a) * v * (1 - e * .6), rr(1.2, 2.3) * q, .9 * s, rr(1.9, 3.4) * s, .04, .035, .04, .96, 3.5, -1.5, rr(1.0, 1.4)); } // rolling body
    for (let i = this.n(8); i > 0; i--) sp.add(T.BALL, p.x + sgn() * 1.6 * s, y + rr(1, 3.4) * s, p.z + sgn() * 1.6 * s, sgn() * 2 * s, rr(5, 10) * s, sgn() * 2 * s, rr(2.1, 3.4) * q, 1.5 * s, rr(3.6, 5.2) * s, .045, .04, .046, .84, 1.6, -.5, rr(.6, .95));                                              // black column
    this.sparks(P, UP, ZERO, 70 * q, 21 * q, .85, 1.25, 1.25); for (let i = this.n(34 * q); i > 0; i--) { const j = sp.add(T.STREAK, p.x + sgn() * R * .35, y + rr(0, R * .25), p.z + sgn() * R * .25, sgn() * 4, rr(3, 9), sgn() * 4, rr(1.4, 3), .036, .02, 6.5, 1.7, .22, 1, .9, 1.2); sp.streak(j, .03, gy); } // flying embers
    for (let i = this.n(5); i > 0; i--) { const a = Math.random() * 6.283, v = rr(9, 17) * q; sp.add(T.BALL, p.x, y + .4, p.z, Math.cos(a) * v, rr(7, 13) * q, Math.sin(a) * v, rr(.7, 1.1), .28 * q, .75 * q, .05, .045, .05, .9, .7, 15, 1.2); }                                             // burning lumps with arcs
    this.chips(C.METAL, P, UP, ZERO, 16 * q, 14 * q, .9, .06, .2, 2.8, [0x5a5a66, 0x3a3338, 0x8a4a32]); this.chips(C.RUBBLE, P, UP, ZERO, 10 * q, 11 * q, .9, .05, .14, 2.6, [0x4a444a, 0x2f2a30]);
    if (near) { this.ring(P, R * 1.35, .42, 0xffa860, 1.1 * power, .8); this.skirt(P, 16, 13 * s, 1.5 * s, .30, .26, .26, .42); this.de.mark(D.SCORCH, p.x, gy, p.z, R * .5, 24, 0, 0, 0, .95); if (this.wet() > .5) this.spray(P, 26 * q, 9 * q); }
    sp.add(T.RING, p.x, y + s, p.z, 0, 0, 0, .30, R * .25, R * 1.3, .55, .34, .20, .5);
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
const L: V3 = { x: 0, y: 0, z: 0 }, P: V3 = { x: 0, y: 0, z: 0 };
