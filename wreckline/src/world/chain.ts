/**
 * THE CONDUCTOR: every coming bang waits here and gets its turn. A street that goes up one after the other is a story; the same bangs in one second are a noise.
 *
 *   beat     near the camera one bang every 0.34 s, never two closer: the eye can follow, the thumb feels it, and it is never more than three flashes a second
 *   order    the nearest to the last one goes first, so the fire walks down the street. Who has waited long gets nearer by the second, so nobody waits for ever
 *   groups   what is ripe within 2.5 m goes up together, as one bigger bang (cube root of the number, 1.6 times at most)
 *   far      beyond 120 m from the camera nobody waits
 *   room     96 places. When they are taken the smallest one goes off at once: nothing is ever lost
 *   fair     nothing goes off right in front of the car that is being driven before it has burned for 0.7 s (`warn` of the bang; what the driver has just rammed need not)
 *   seen     what is in the picture goes before what is behind the player's back, and what they have just rammed before everything. Out of the picture things go up together within 12 m: one deep one instead of three that nobody sees
 *
 * It knows no game: `Host` says where the camera is and what goes off. world/harm.ts is the host; everybody else asks g.harm.later().
 */
import type { ActorId, BlastSize, V3 } from '../core/types';
import type { Bang } from '../core/contracts';

export const CHAIN = {
  /** Seconds between two bangs. */ beat: 0.34, /** Metres from the camera within which the beat counts. */ near: 120, /** Metres within which ripe ones go up as one, in the picture and behind it. */ join: 2.5, blind: 12, /** So many metres further down the list for whatever is not in the picture. */ behind: 60, /** At most this much bigger. */ grow: 1.6, room: 96,
  /** A chain ends after so many quiet seconds, or when the next bang is further away than this. */ quiet: 2.5, reach: 45, /** The call-out begins with this one. */ say: 3,
  /** Bangs per step for those who need not wait (each costs the physics half a millisecond). */ rush: 3, /** Metres that a second of waiting is worth. */ patience: 20,
  /** Seconds of fire one must have been able to see before it goes off right ahead. */ warn: 0.7,
} as const;
/** Four sizes by radius: up to 5, 9, 15 metres, and beyond. */
export const sizeOf = (radius: number): BlastSize => (radius <= 5 ? 'S' : radius <= 9 ? 'M' : radius <= 15 ? 'L' : 'XL');

/** One that waits. `pos` belongs to it and may be moved along with a burning car; `on` = false takes it off the list, `left` = 0 makes it ripe. */
export interface Slot extends Bang { left: number; age: number; on: boolean; /** Room was needed: it goes off in the next step. */ now: boolean; /** Seconds of fire before it may go off right ahead, if not CHAIN.warn. */ warn?: number; /** Before all others. */ first?: boolean }
export interface Host {
  /** Where the camera is. */ eye(): V3;
  /** It goes off. */ fire(b: Slot): void;
  /** Right in front of a car that is being driven? */ ahead(p: V3): boolean;
  /** In the picture? */ sees?(p: V3): boolean;
  /** Seconds between two bangs; 0 = this mode has a fire of its own and nobody waits. */ beat(): number;
}
const dist = (a: V3, b: V3): number => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

export class Conductor {
  readonly list: Slot[] = []; private rest = 0; private last: V3 = { x: 0, y: 0, z: 0 }; private quiet = 99; private n = 0; private going = false;
  constructor(private h: Host) {}
  get waiting(): number { return this.list.length; }
  add(b: Bang & Pick<Partial<Slot>, 'warn' | 'first'>): Slot {
    const s: Slot = { ...b, pos: { x: b.pos.x, y: b.pos.y, z: b.pos.z }, left: b.wait ?? 0, age: 0, on: true, now: false }; this.list.push(s);
    let open = 0, small: Slot | null = null; for (const q of this.list) if (q.on && !q.now) { open++; if (!small || q.radius < small.radius) small = q; } if (open > CHAIN.room) small!.now = true; return s;
  }
  /** Something went off here, whoever let it: counts the chain and starts the beat again. Gives the number in the chain, 0 = too far away to count. */
  heard(p: V3): number {
    if (dist(p, this.h.eye()) > CHAIN.near) return 0; this.n = this.quiet < CHAIN.quiet && dist(p, this.last) < CHAIN.reach ? this.n + 1 : 1; this.quiet = 0; this.last.x = p.x; this.last.y = p.y; this.last.z = p.z; this.rest = this.h.beat(); return this.n;
  }
  /** A shot went off here: it is no link of a chain, but the next bang keeps its distance in time all the same. */
  hold(p: V3): number { if (dist(p, this.h.eye()) <= CHAIN.near) this.rest = this.h.beat(); return 0; }
  private seen(p: V3): boolean { return this.h.sees?.(p) ?? true; }
  private fire(s: Slot): void {
    s.on = false; let n = 1; const all = [s], join = this.seen(s.pos) ? CHAIN.join : CHAIN.blind; if (this.h.beat() > 0) for (const q of this.list) if (q.on && q !== s && (q.left <= 0 || q.now) && dist(q.pos, s.pos) < join) { q.on = false; all.push(q); n++; }
    if (n > 1) { // one bang for all of them: the biggest, bigger still, in the name of the player if they lit any of it. Whoever draws itself another way does not decide how the others look
      const big = all.reduce((a, q) => (q.radius > a.radius ? q : a)), radius = big.radius * Math.min(CHAIN.grow, Math.cbrt(n)); s = { ...big, pos: s.pos, radius, size: undefined, by: all.reduce<ActorId>((a, q) => (q.by === 1 ? 1 : a || q.by), 0), then: () => { for (const q of all) q.then?.(); } };
    }
    this.h.fire(s);
  }
  step(dt: number): void {
    const L = this.list; this.quiet += dt; this.rest -= dt; if (!L.length || this.going) return; this.going = true; const beat = this.h.beat(), eye = this.h.eye(); let rush = 0, best: Slot | null = null, low = 1e9; const fresh = this.quiet < CHAIN.quiet;
    for (let i = 0, n = L.length; i < n; i++) { // whatever is lit meanwhile gets its turn in the next step
      const s = L[i]; if (!s.on) continue; s.age += dt; s.left -= dt; if (s.now) { this.fire(s); continue; } if (s.left > 0) continue; const d = dist(s.pos, eye);
      if (!beat || d > CHAIN.near) { if (beat && rush >= CHAIN.rush) continue; rush++; this.fire(s); continue; }
      if (this.rest > 0 || (s.age < (s.warn ?? CHAIN.warn) && this.h.ahead(s.pos))) continue; const q = s.first ? s.left - 1e6 : (fresh ? dist(s.pos, this.last) : d) + (this.seen(s.pos) ? 0 : CHAIN.behind) + s.left * CHAIN.patience; if (q < low) { low = q; best = s; }
    }
    if (best?.on && this.rest <= 0) this.fire(best);
    let w = 0; for (const s of L) if (s.on) L[w++] = s; L.length = w; this.going = false;
  }
  reset(): void { for (const s of this.list) s.on = false; this.list.length = 0; this.rest = this.n = 0; this.quiet = 99; this.going = false; }
}
