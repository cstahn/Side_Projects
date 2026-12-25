/**
 * ONE MORE TRY. In free roam a jump or a gate that was tried and missed can be tried again with one tap: the car is back on its own way in, about 150 m before the find, at a fair speed.
 * A try is driving up to it the way it faces and coming closer than REACH. A road that only passes by is none. roam.ts shows the button for a few seconds and calls go().
 */
import type { Game } from '../core/contracts';
import { headingOf } from '../core/math';
import type { V3 } from '../core/types';
import type { Collect, Collectible } from './collect';

/** Metres: closer than that was a try; this far past it, it is decided; the run-up that is given back, and the least that is worth it. Seconds the button stays. */
const REACH = 14, PAST = 20, RUN = 150, LEAST = 45, STAY = 7;
/** Every so many metres the way of the car is noted, and how many notes are kept. */ const EVERY = 5, NOTES = 56;
interface Mark { x: number; y: number; z: number; h: number; v: number; /** Metres driven up to here. */ d: number }

export class Again {
  /** What was missed just now, and how long it is still on offer. */ miss: Collectible | null = null; private left = 0;
  private way: Mark[] = Array.from({ length: NOTES }, () => ({ x: 0, y: 0, z: 0, h: 0, v: 0, d: -1 })); private n = 0; private d = 0; private at: V3 = { x: 0, y: 0, z: 0 }; private look = 0; private near = 1e9; private tried: Collectible | null = null; private triedAt = 0;
  constructor(private g: Game, private finds: () => Collect | undefined) { g.events.on('playerReset', () => this.clear()); g.events.on('runStart', () => this.clear()); }
  clear(): void { this.miss = this.tried = null; this.n = 0; this.d = 0; this.near = 1e9; }
  step(dt: number): void {
    const v = this.g.vehicles.player, F = this.finds(); if (!v || !F) return; if (this.miss && ((this.left -= dt) <= 0 || F.found(this.miss.id))) this.miss = null; if (v.wrecked) return; const p = v.pos, at = this.at;
    const m = this.n ? Math.hypot(p.x - at.x, p.z - at.z) : EVERY; if (m >= EVERY && v.grounded >= 3 && v.up.y > 0.7 && v.fwdSpeed > 3) { this.d += m; const w = this.way.shift()!; w.x = at.x = p.x; w.y = at.y = p.y; w.z = at.z = p.z; w.h = headingOf(v.fwd.x, v.fwd.z); w.v = v.speed; w.d = this.d; this.way.push(w); this.n = Math.min(NOTES, this.n + 1); }
    if ((this.look -= dt) > 0) return; this.look = 0.05; const T = this.tried;
    if (T) { const d = Math.hypot(T.pos.x - p.x, T.pos.z - p.z); if (F.found(T.id)) this.tried = null; else if (d < this.near) { this.near = d; this.triedAt = this.d; } else if (d > this.near + PAST && v.grounded >= 3) { this.tried = null; if (this.from()) { this.miss = T; this.left = STAY; } } return; }
    if (v.speed < 8) return; for (const c of F.list) { if (c.kind === 'billboard' || Math.abs(c.pos.x - p.x) > REACH || Math.abs(c.pos.z - p.z) > REACH || Math.abs(c.pos.y - p.y) > 6 || F.found(c.id)) continue; if (c.heading !== undefined) { const k = (-Math.sin(c.heading) * v.vel.x - Math.cos(c.heading) * v.vel.z) / v.speed; if ((c.kind === 'gate' ? Math.abs(k) : k) < 0.75) continue; } this.tried = c; this.near = Math.hypot(c.pos.x - p.x, c.pos.z - p.z); this.triedAt = this.d; return; }
  }
  /** The place on the way in, RUN metres before the find, or as far back as it is known. */
  private from(): Mark | null { let b: Mark | null = null; for (let i = NOTES - this.n; i < NOTES; i++) { const w = this.way[i], back = this.triedAt - w.d; if (back < LEAST) break; if (!b || back >= RUN) b = w; } return b; }
  /** Where to put the car, or null when the chance has gone. */
  go(): { pos: V3; heading: number; speed: number } | null { const w = this.miss && this.from(); this.miss = null; return w ? { pos: { x: w.x, y: w.y + 0.05, z: w.z }, heading: w.h, speed: Math.min(32, Math.max(18, w.v)) } : null; }
}
