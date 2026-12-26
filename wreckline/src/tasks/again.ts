/**
 * ONE MORE TRY. In free roam a jump, a gate or a billboard that was tried and missed can be tried again with one tap. The car does not get its own old way in, because that one has just failed:
 * it stands where the find lies ahead of it, 60 to 150 m of open ground in a straight or gently bent line (RunUp). Gates from the side the car came from if there is one, else from the other.
 * A try is driving up to it and coming closer than REACH; for a gate and a jump also the way it faces. A road that only passes by is none. roam.ts shows the button for a few seconds and calls go().
 */
import type { Game } from '../core/contracts';
import { Layer } from '../core/contracts';
import { headingOf, wrapPi } from '../core/math';
import type { V3 } from '../core/types';
import type { Collect, Collectible } from './collect';

/** Metres: closer than that was a try; this far past it, it is decided. Seconds the button stays. Seconds until the same billboard asks again: a board stands beside a road one may only be passing on. */
const REACH = 14, PAST = 20, STAY = 7, QUIET = 60;
/** Metres of a run-up: as much as is wanted, enough to stop looking, the least that is a run-up, and what is still taken on a roof or a ledge where there is no more: the car rolls and faces the find already. Between two looks at the ground. Straight before the find, where the bend may begin. */
const RUN = 120, GOOD = 90, LEAST = 60, SHORT = 20, STEP = 2.5, STRAIGHT = 32;
/** Bends that are tried, as 1 / radius: none first, then the gentle ones. */ const BENDS = [0, 1 / 220, -1 / 220, 1 / 110, -1 / 110, 1 / 65, -1 / 65, 1 / 38, -1 / 38, 1 / 26, -1 / 26];
/** How many lines are looked at in one step of the game: a board may be driven at from any side, and that is no reason for a hitch. */ const LOOKS = 3;
export interface Place { pos: V3; heading: number; speed: number; /** Metres to the find. */ len: number; /** 1 / radius of its bend. */ bend: number }
const DOWN: V3 = { x: 0, y: -1, z: 0 };

/** Looks for the place, a few lines per step. */
export class RunUp {
  best: Place | null = null; done = false; private ways: number[] = []; private i = 0; private worth = 0; private o: V3 = { x: 0, y: 0, z: 0 }; private d: V3 = { x: 0, y: 0, z: 0 };
  /** `came`: the heading the car had when it missed. */
  constructor(private g: Game, readonly c: Collectible, came: number) {
    const h = c.heading, near = (a: number, b: number): number => Math.abs(wrapPi(a - came)) - Math.abs(wrapPi(b - came));
    this.ways = c.kind === 'jump' && h !== undefined ? [h] : c.kind === 'gate' && h !== undefined ? [h, h + Math.PI].sort(near) : Array.from({ length: 16 }, (_, k) => came + (k * Math.PI) / 8).sort(near);
  }
  step(looks = LOOKS): void {
    for (let n = 0; n < looks && !this.done; n++) {
      // every way straight first, then all of them with a bend
      const N = this.ways.length, w = this.ways[this.i % N], b = BENDS[(this.i / N) | 0], L = this.look(w, b); this.i++; if (L && this.better(L, this.i % N)) this.best = L; this.done = this.i >= N * BENDS.length || (!!this.best && this.best.len >= GOOD && this.i % N === 0);
    }
  }
  /** Long is good, straight is better, and the side one came from is the one one knows. */
  private better(L: Place, k: number): boolean { const w = Math.min(L.len, GOOD) - (L.len < LEAST ? 25 : 0) - Math.abs(L.bend) * 3000 - (this.ways.length === 2 ? (k === 1 ? 0 : 6) : 0); if (this.best && w <= this.worth) return false; this.worth = w; return true; }
  /** Backwards from the find: how far the ground goes on without a step, a hole, a wall or water. */
  private look(way: number, bend: number): Place | null {
    const { g, c, o, d } = this, P = g.physics; if (!P) return null; let h = way, x = c.pos.x, z = c.pos.z, len = 0, ok: Place | null = null, n = 0; const jump = c.kind === 'jump', from = c.pos.y + (jump ? 2.8 : 0.9); let y = this.floor(x, z, from, 5);
    while (y === null && jump && len < 20) { x += Math.sin(h) * STEP; z += Math.cos(h) * STEP; y = this.floor(x, z, from, 6); len += STEP; } /* the point itself may lie beyond the edge */ if (y === null) return null; this.high[0] = y;
    while (len < RUN) {
      const hx = Math.sin(h), hz = Math.cos(h), nx = x + hx * STEP, nz = z + hz * STEP, ny = this.floor(nx, nz, y + 1.7, 3.4); if (ny === null || this.wet(nx, nz, ny) || Math.abs(ny - y) > (jump && len < 40 ? 1.7 : 1.15)) break;
      // from the farther point to the nearer one, the way the car will go: on both sides of it and in the middle, at the height of the bumper and of the windows
      d.x = -hx * STEP; d.y = y - ny; d.z = -hz * STEP; const l = Math.hypot(d.x, d.y, d.z); d.x /= l; d.y /= l; d.z /= l; let shut = false; const gate = c.kind === 'gate' && len < 6;
      for (let k = 0; k < 4 && !shut; k++) { const s = k === 0 || k === 3 ? 0 : (k === 1 ? 1 : -1) * (gate ? 0.9 : 1.35); o.x = nx + hz * s; o.y = ny + (k === 3 ? 1.35 : jump && len < 10 ? 1.05 : 0.65) /* the lip of a ramp is no wall */; o.z = nz - hx * s; shut = !!P.ray(o, d, l + 0.1, Layer.WORLD | Layer.SETPIECE); } if (shut) break;
      if (len > 2 && this.floor(nx + hz * 1.4, nz - hx * 1.4, ny + 1.2, 2.6) === null || this.floor(nx - hz * 1.4, nz + hx * 1.4, ny + 1.2, 2.6) === null) break; /* not along an edge with two wheels over it */
      this.high[++n] = ny; x = nx; z = nz; y = ny; len += STEP; if (bend && len > (Math.abs(bend) > 0.02 ? STRAIGHT * 0.55 : STRAIGHT)) h += bend * STEP;
      if (len >= SHORT && Math.abs(d.y) < 0.35) { const speed = Math.min(jump ? 26 : Math.max(15, Math.min(24, len / 2.4)), bend ? Math.sqrt(9 / Math.abs(bend)) : 26); if (!this.flies(n, speed, jump)) ok = { pos: { x, y: y + 0.05, z }, heading: h, speed, len, bend }; }
    }
    return ok;
  }
  /** Ground heights of the line that is looked at, from the find outwards. */ private high = new Float32Array(64);
  /** With full gas over a crest and past the find in the air? A gate has to be met on the wheels, and so has the ramp of a jump. */
  private flies(n: number, v: number, jump: boolean): boolean {
    const H = this.high, G = this.g.physics.gravity; let y = H[n], vy = 0; for (let k = n - 1; k >= 0; k--) { const dt = STEP / v; v = Math.min(42, v + 5 * dt); vy -= G * dt; y += vy * dt; if (y <= H[k]) { y = H[k]; vy = (H[k] - H[k + 1]) / dt; } if (y - H[k] > (k > 5 ? 2.2 : jump && k < 3 ? 99 : 0.9)) return true; } return false;
  }
  /** Under water. A dry dock lies below the sea as well, and one can drive in it. */
  private wet(x: number, z: number, y: number): boolean { const w = (this.g.world as { horizon?: { waterAt(x: number, z: number): number | null } }).horizon?.waterAt(x, z) ?? null; return w !== null && y < w + 0.3; }
  /** The ground below that height, or null: a hole. */
  private floor(x: number, z: number, from: number, deep: number): number | null { const o = this.o; for (let k = 0; k < 2; k++) { o.x = x + k * 0.23; o.y = from; o.z = z + k * 0.17; const h = this.g.physics?.ray(o, DOWN, deep, Layer.WORLD | Layer.SETPIECE); if (h) return from - h.dist; } /* a second look beside it: a ray can fall through the joint of two slabs */ return null; }
}

export class Again {
  /** What was missed just now, and how long it is still on offer. */ miss: Collectible | null = null; private left = 0; private spot: Place | null = null; private seek: RunUp | null = null;
  private look = 0; private near = 1e9; private came = 0; private tried: Collectible | null = null; private asked = new Map<string, number>();
  constructor(private g: Game, private finds: () => Collect | undefined) { g.events.on('playerReset', () => this.clear()); g.events.on('runStart', () => { this.clear(); this.asked.clear(); }); }
  clear(): void { this.miss = this.tried = null; this.seek = null; this.near = 1e9; }
  step(dt: number): void {
    const v = this.g.vehicles.player, F = this.finds(); if (!v || !F) return; if (this.miss && ((this.left -= dt) <= 0 || F.found(this.miss.id))) this.miss = null; if (v.wrecked) return; const p = v.pos;
    const S = this.seek; if (S) { S.step(); if (F.found(S.c.id)) this.seek = null; else if (S.done) { this.seek = null; if (S.best) { this.spot = S.best; this.miss = S.c; this.left = STAY; this.asked.set(S.c.id, this.g.time.now); } } } // no place with a run-up: no button that leads into a wall
    if ((this.look -= dt) > 0) return; this.look = 0.05; const G = this.g.modes?.goal, goal = G?.kind === 'find' ? G.id : ''; if (goal && this.tried?.id !== goal) for (const c of F.list) if (c.id === goal && this.tries(c, F, true)) this.begin(c); /* what the player came for goes before what stands beside it */ const T = this.tried;
    if (T) { const d = Math.hypot(T.pos.x - p.x, T.pos.z - p.z); if (F.found(T.id)) this.tried = null; else if (d < this.near) this.near = d; else if (d > this.near + PAST && v.grounded >= 3) { this.tried = null; this.seek = new RunUp(this.g, T, this.came); } return; }
    for (const c of F.list) if (this.tries(c, F, false)) { this.begin(c); return; }
  }
  private begin(c: Collectible): void { const v = this.g.vehicles.player; this.tried = c; this.near = Math.hypot(c.pos.x - v.pos.x, c.pos.z - v.pos.z); this.came = headingOf(v.vel.x, v.vel.z); }
  /** Is the car driving up to this one right now? `goal`: it is what the player came for, then passing beside a billboard is a try as well. */
  private tries(c: Collectible, F: Collect, goal: boolean): boolean {
    const v = this.g.vehicles.player, x = c.pos.x - v.pos.x, z = c.pos.z - v.pos.z; if (v.speed < 8 || Math.abs(x) > REACH || Math.abs(z) > REACH || Math.abs(c.pos.y - v.pos.y) > 6 || F.found(c.id)) return false;
    if (c.kind === 'billboard') { const d = Math.hypot(x, z); return d <= REACH && (goal || ((x * v.vel.x + z * v.vel.z) / (d * v.speed || 1) >= 0.72 && this.g.time.now - (this.asked.get(c.id) ?? -QUIET) >= QUIET)); }
    if (c.heading === undefined) return true; const k = (-Math.sin(c.heading) * v.vel.x - Math.cos(c.heading) * v.vel.z) / v.speed; return (c.kind === 'gate' ? Math.abs(k) : k) >= 0.75;
  }
  /** Where to put the car, or null when the chance has gone. */
  go(): Place | null { const s = this.miss && this.spot; this.miss = null; return s || null; }
}
